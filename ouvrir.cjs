const http = require('node:http')
const fs = require('node:fs')
const path = require('node:path')
const host = '127.0.0.1'
const port = 8805
const root = path.join(__dirname, 'dist')
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.txt': 'text/plain',
  '.css': 'text/css',
  '.png': 'image/png',
  '.webmanifest': 'application/manifest+json',
  '.gz': 'application/gzip',
}
const files = new Map()
for (const name of fs.readdirSync(root, { recursive: true })) {
  if (Object.hasOwn(types, path.extname(name)))
    files.set('/' + name.split(path.sep).join('/'), path.join(root, name))
}
files.set('/', files.get('/index.html'))
http
  .createServer((req, res) => {
    const file = files.get(req.url.split('?')[0])
    if (req.headers.host !== host + ':' + port || !file || !['GET', 'HEAD'].includes(req.method))
      return res.writeHead(404).end()
    res.writeHead(200, {
      'Content-Type': types[path.extname(file)],
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-cache',
      'Referrer-Policy': 'no-referrer',
      'X-Frame-Options': 'DENY',
    })
    fs.createReadStream(file)
      .on('error', () => res.destroy())
      .pipe(res)
  })
  .listen(port, host, () =>
    console.log('Ouvre http://' + host + ':' + port + '/ dans ton navigateur. Ctrl+C pour arrêter.'),
  )
