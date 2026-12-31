import { createHash } from 'node:crypto'
import { copyFileSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
const read = (p) => readFileSync(p)
const files = [
  './',
  './index.html',
  ...readdirSync('dist/assets')
    .sort()
    .map((f) => './assets/' + f),
]
for (const name of ['manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'LICENCE-icones.txt']) {
  copyFileSync(name, 'dist/' + name)
  files.push('./' + name)
}
mkdirSync('dist/lecture', { recursive: true })
const readers = [
  'xlsx.full.min.js',
  'xlsx-LICENCE.txt',
  'fra.traineddata.gz',
  'heic2any-LICENCE.txt',
  'heic2any.min.js',
  'pdf.min.mjs',
  'pdf.worker.min.mjs',
  'pdfjs-dist-LICENCE.txt',
  'tesseract-core-lstm.wasm.js',
  'tesseract-core-simd-lstm.wasm.js',
  'tesseract.js-LICENCE.txt',
  'tesseract.js-core-LICENCE.txt',
  'tesseract.min.js',
  'tesseract.min.js.LICENSE.txt',
  'worker.min.js',
  'worker.min.js.LICENSE.txt',
]
const hash = createHash('sha256')
for (const name of readers) {
  const asset = read('.readers/' + name)
  hash.update(asset)
  writeFileSync('dist/lecture/' + name, asset)
}
const html = read('dist/index.html').toString()
assert.match(html, /href="\.\/manifest.webmanifest"/)
assert.match(html, /Content-Security-Policy/)
for (const f of files.slice(1)) hash.update(read('dist/' + f))
const sw = read('sw.js')
const version = hash.update(sw).digest('hex').slice(0, 20)
writeFileSync(
  'dist/sw.js',
  'const version=' + JSON.stringify(version) + '\nconst files=' + JSON.stringify(files) + '\n' + sw,
)
for (const name of readdirSync('dist', { recursive: true }))
  assert.doesNotMatch(name, /\.(enc|json|map|xlsx|pdf|zip|csv)$/i)
console.log('Version locale', version)
