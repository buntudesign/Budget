import { validate } from '../domain/validation.js'
import { key, state } from './state.js'
import { uid } from './format.js'

const unpack = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0))
async function openKey(s) {
  const raw = unpack(s.trim().replace(/-/g, '+').replace(/_/g, '/'))
  if (raw.length !== 32) throw Error('Clé invalide')
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt'])
}
async function seal(k, db) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const cipher = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, new TextEncoder().encode(JSON.stringify(db))),
  )
  let str = ''
  for (const part of [iv, cipher])
    for (let i = 0; i < part.length; i += 8192) str += String.fromCharCode(...part.subarray(i, i + 8192))
  return btoa(str)
}
async function unseal(k, s) {
  const bytes = unpack(s)
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes.slice(0, 12) }, k, bytes.slice(12))
  return validate(JSON.parse(new TextDecoder().decode(plain)))
}
async function persist(db) {
  validate(db)
  if (state.blank) return
  const encrypted = await seal(state.vaultKey, db)
  if (localStorage.getItem(key) !== state.previous) throw Error('Budget modifié ailleurs')
  localStorage.setItem(key, encrypted)
  if (localStorage.getItem(key) !== encrypted)
    throw Error('Écriture non confirmée. Vérifiez le stockage de cet appareil.')
  state.previous = encrypted
}
const temporary = new Map()
async function protect(bytes) {
  if (state.blank) return bytes
  const iv = crypto.getRandomValues(new Uint8Array(12))
  return { iv, body: await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, state.vaultKey, bytes) }
}
async function recover(box) {
  return state.blank ? box : crypto.subtle.decrypt({ name: 'AES-GCM', iv: box.iv }, state.vaultKey, box.body)
}
function storePaper(action, id, value) {
  if (state.blank) {
    if (action === 'put') temporary.set(id, value)
    if (action === 'delete') temporary.delete(id)
    return action === 'getAllKeys' ? [...temporary.keys()] : temporary.get(id)
  }
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('clair-pieces-v1', 1)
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
async function addPaper(f, type, month) {
  const ext = f.name.split('.').pop().toLowerCase()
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
const formats = {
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

async function initialBudget(k) {
  const res = await fetch('./budget.enc')
  if (!res.ok) throw Error('Budget indisponible')
  return unseal(k, await res.text())
}
// A check must never create a new local copy or silently switch sources.
function budgetSource() {
  if (state.blank) return 'temporary'
  try {
    const current = localStorage.getItem(key)
    if (current !== state.previous) return 'changed'
    return current === null ? 'initial' : 'local'
  } catch {
    return 'unavailable'
  }
}

async function loadBudget(k) {
  const saved = localStorage.getItem(key)
  const db = saved === null ? await initialBudget(k) : await unseal(k, saved)
  let missingTickets = false
  // A budget saved before ticket support has no receipts field. Never replace an empty list.
  if (saved !== null && db.receipts === undefined && db.entries.some((x) => x.cat === 'Courses')) {
    try {
      const initial = await initialBudget(k)
      const ids = new Set(db.entries.filter((x) => x.cat === 'Courses').map((x) => x.id))
      const matching = initial.entries.some((e) => e.cat === 'Courses' && ids.has(e.id))
      if (matching && initial.receipts) db.receipts = initial.receipts
    } catch {
      missingTickets = true
    }
  }
  state.previous = saved
  return { db, missingTickets }
}

export {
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
