import type { Budget, Paper } from '../domain/model.js'
type Bytes = ArrayBuffer | Uint8Array<ArrayBuffer>
type Protected = Bytes | { iv: Uint8Array<ArrayBuffer>; body: ArrayBuffer }
interface StoredPaper {
  info: Protected
  file: Protected
}
function localKey() {
  if (!state.vaultKey) throw Error('Budget verrouillé')
  return state.vaultKey
}
import { validate } from '../domain/validation.js'
import { key, state, fresh } from './state.js'
import { uid } from './format.js'

const unpack = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
async function openKey(s: string) {
  const raw = unpack(s.trim().replace(/-/g, '+').replace(/_/g, '/'))
  if (raw.length !== 32) throw Error('Clé invalide')
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt'])
}
async function seal(k: CryptoKey, db: Budget) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const cipher = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(JSON.stringify(db))),
  )
  let str = ''
  for (const part of [iv, cipher])
    for (let i = 0; i < part.length; i += 8192) str += String.fromCharCode(...part.subarray(i, i + 8192))
  return btoa(str)
}
async function unseal(k: CryptoKey, s: string) {
  const bytes = unpack(s)
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, k, bytes.slice(12))
  return validate(JSON.parse(new TextDecoder().decode(plain)))
}
async function persist(db: Budget) {
  validate(db)
  if (state.blank) return
  const encrypted = await seal(localKey(), db)
  if (localStorage.getItem(key) !== state.previous) throw Error('Budget modifié ailleurs')
  localStorage.setItem(key, encrypted)
  if (localStorage.getItem(key) !== encrypted)
    throw Error('Écriture non confirmée. Vérifiez le stockage de cet appareil.')
  state.previous = encrypted
}
const temporary = new Map<string, StoredPaper>()
async function protect(bytes: Bytes): Promise<Protected> {
  if (state.blank) return bytes
  const iv = crypto.getRandomValues(new Uint8Array(12))
  return { iv, body: await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, localKey(), bytes) }
}
async function recover(box: Protected): Promise<Bytes> {
  if (!('iv' in box)) {
    if (!state.blank) throw Error('Document invalide')
    return box
  }
  return crypto.subtle.decrypt({ name: 'AES-GCM', iv: box.iv }, localKey(), box.body)
}
function storePaper(action: 'getAllKeys'): Promise<string[]>
function storePaper(action: 'get', id: string): Promise<StoredPaper | undefined>
function storePaper(action: 'put', id: string, value: StoredPaper): Promise<unknown>
function storePaper(action: 'delete', id: string): Promise<unknown>
async function storePaper(
  action: 'get' | 'getAllKeys' | 'put' | 'delete',
  id = '',
  value?: StoredPaper,
): Promise<unknown> {
  if (state.blank) {
    if (action === 'put') temporary.set(id, value!)
    if (action === 'delete') temporary.delete(id)
    return action === 'getAllKeys' ? [...temporary.keys()] : temporary.get(id)
  }
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('map-migration-documents-v1', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('files')
    req.onerror = () => reject(req.error)
    req.onsuccess = () => {
      const db = req.result
      try {
        const tx = db.transaction('files', action.startsWith('get') ? 'readonly' : 'readwrite'),
          os = tx.objectStore('files')
        const r =
          action === 'put' ? os.put(value, id) : action === 'getAllKeys' ? os.getAllKeys() : os[action](id)
        tx.oncomplete = () => resolve(r.result)
        tx.onabort = () => reject(tx.error)
      } catch (err) {
        reject(err)
      } finally {
        db.close()
      }
    }
  })
}
async function addPaper(f: File, type: string, month: string): Promise<Paper> {
  const ext = f.name.split('.').pop()!.toLowerCase()
  if (!Object.hasOwn(formats, ext) || !f.size || f.size > 20 * 1024 * 1024) throw Error('format ou taille')
  const meta = { name: f.name, type, month, ext, time: Date.now() }
  const info = await protect(new TextEncoder().encode(JSON.stringify(meta)))
  const file = await protect(await f.arrayBuffer())
  const id = uid()
  await storePaper('put', id, { info, file })
  return { ...meta, id }
}
function hasTemporaryChanges() {
  return (
    state.blank &&
    Boolean(
      state.data.openings ||
      state.data.cards ||
      temporary.size ||
      state.data.entries.length ||
      state.data.goals.length ||
      state.data.log.length ||
      state.data.receipts?.length ||
      state.data.baskets ||
      state.data.scenarios?.length,
    )
  )
}
const formats: Record<string, string> = {
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xls: 'application/vnd.ms-excel',
  pdf: 'application/pdf',
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  heic: 'image/heic',
  heif: 'image/heif',
  csv: 'text/plain',
  txt: 'text/plain',
  tsv: 'text/plain',
  bmp: 'image/bmp',
  avif: 'image/avif',
}

// A check must never create a new local copy or silently switch sources.
function budgetSource() {
  if (state.blank) return 'temporary'
  try {
    const current = localStorage.getItem(key)
    if (current !== state.previous) return 'changed'
    return current === null ? 'empty' : 'local'
  } catch {
    return 'unavailable'
  }
}

async function loadBudget(k: CryptoKey) {
  const saved = localStorage.getItem(key)
  const db = saved === null ? fresh() : await unseal(k, saved)
  state.previous = saved
  return { db }
}

// The preview has its own origin-local vault. Never replace a missing key for an existing budget.
async function deviceKey(): Promise<CryptoKey> {
  const candidate = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, [
    'encrypt',
    'decrypt',
  ])
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('map-migration-keys-v1', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('vault')
    req.onerror = () => reject(req.error)
    req.onblocked = () => reject(Error('Stockage bloqué'))
    req.onsuccess = () => {
      const db = req.result
      try {
        const tx = db.transaction('vault', 'readwrite')
        const store = tx.objectStore('vault')
        const read = store.get('device')
        let selected: CryptoKey
        read.onsuccess = () => {
          if (read.result instanceof CryptoKey) selected = read.result
          else if (read.result !== undefined || localStorage.getItem(key) !== null) tx.abort()
          else {
            selected = candidate
            store.add(candidate, 'device')
          }
        }
        tx.oncomplete = () => resolve(selected)
        tx.onabort = () => reject(tx.error ?? Error('Clé indisponible'))
      } catch (error) {
        reject(error)
      } finally {
        db.close()
      }
    }
  })
}
export {
  deviceKey,
  addPaper,
  budgetSource,
  formats,
  hasTemporaryChanges,
  loadBudget,
  openKey,
  persist,
  protect,
  recover,
  seal,
  storePaper,
  temporary,
  unseal,
}
