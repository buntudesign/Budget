// Run from the repository root with Node 24, before packaging the PWA.
import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { strict as assert } from 'node:assert'

const read = (path) => readFileSync(path, 'utf8')
const index = read('index.html')
const worker = read('sw.js')
const files = readdirSync('src', { recursive: true, withFileTypes: true })
  .filter((f) => f.isFile())
  .map((f) => relative('.', join(f.parentPath, f.name)).replaceAll('\\', '/'))
const graph = new Map()
const css = new Set([...index.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].map((m) => m[1]))
const cached = new Set([...worker.matchAll(/['"]\.\/(src\/[^'"]+)['"]/g)].map((m) => m[1]))
assert.deepEqual(cached, new Set(files), 'Cache incomplet ou fichier obsolète')
assert.deepEqual(
  css,
  new Set(files.filter((f) => f.endsWith('.css'))),
  'Feuilles de style manquantes ou inutilisées',
)
assert.match(index, /<script type="module" src="src\/main.js"/)
for (const file of files) {
  assert.match(file, /^src\/[\w/-]+\.(js|css)$/)
  assert.doesNotMatch(file, /(^|[\/_.-])(patch|fix|override|hotfix|legacy|tweak|workaround)s?([\/_.-]|$)/i)
  const source = read(file)
  if (file.endsWith('.css')) continue
  const deps = [...source.matchAll(/^import\s+[^'"]*?['"]([^'"]+)['"]/gm)].map((m) =>
    join(dirname(file), m[1]).replaceAll('\\', '/'),
  )
  graph.set(file, deps)
  if (file.startsWith('src/domain/')) {
    assert.doesNotMatch(source, /\b(document|window|indexedDB|localStorage|fetch)\s*[.(]/, file)
    for (const dep of deps) assert.match(dep, /^src\/(domain\/|core\/format\.js$)/, file)
  }
  if (file.startsWith('src/core/')) for (const dep of deps) assert.match(dep, /^src\/(domain|core)\//, file)
  if (!['src/core/state.js', 'src/core/storage.js'].includes(file))
    assert.doesNotMatch(source, /\b(localStorage|indexedDB)\b/, file)
  if (file !== 'src/pwa/refresh.js') assert.doesNotMatch(source, /navigator\.serviceWorker/, file)
}
const visited = new Set()
function visit(file, stack = []) {
  assert(!stack.includes(file), [...stack, file].join(' → '))
  if (visited.has(file)) return
  assert(graph.has(file), 'Module introuvable ' + file)
  visited.add(file)
  for (const dep of graph.get(file)) visit(dep, [...stack, file])
}
visit('src/main.js')
assert.deepEqual(visited, new Set(graph.keys()), 'Modules sans point d’entrée')
console.log('Architecture vérifiée · ' + visited.size + ' modules et ' + css.size + ' feuilles de style')
