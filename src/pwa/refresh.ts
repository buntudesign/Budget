import { $, btn, dialog, modal, toast } from '../ui/components.js'
import { hasTemporaryChanges } from '../core/storage.js'
import { state } from '../core/state.js'
import { render } from '../ui/navigation.js'

function waitForVersion(reg: ServiceWorkerRegistration) {
  const worker = reg.installing || reg.waiting || reg.active
  if (!worker) return Promise.reject(Error('Installation indisponible'))
  return new Promise<void>((resolve, reject) => {
    const check = () => {
      if (worker.state === 'activated' || worker.state === 'redundant') {
        worker.removeEventListener('statechange', check)
        if (worker.state === 'activated') resolve()
        else reject(Error('Installation interrompue'))
      }
    }
    worker.addEventListener('statechange', check)
    check()
  })
}
async function checkVersion(sw: ServiceWorkerContainer) {
  if (!sw) return
  const reg = await sw.getRegistration()
  if (reg) {
    await reg.update()
    await waitForVersion(reg)
  } else await waitForVersion(await sw.register('./sw.js', { updateViaCache: 'none' }))
}
const loadedController = navigator.serviceWorker?.controller
async function refreshMap() {
  const current = loadedController
  if (navigator.onLine === false)
    return modal(
      'Hors connexion',
      '<p>Reconnecte-toi pour rafraîchir MAP. La version actuelle reste disponible.</p>' +
        btn('refresh', 'Réessayer', '', 'primary'),
    )
  modal(
    'Actualisation',
    '<p role="status" id="checkingMap">Recherche de la dernière version de MAP…</p>' +
      btn('close', 'Annuler', '', 'soft'),
  )
  const status = $('#checkingMap')
  let limit
  try {
    await Promise.race([
      checkVersion(navigator.serviceWorker),
      new Promise((_, fail) => {
        limit = setTimeout(() => fail(Error()), 20000)
      }),
    ])
    if (!dialog.open || !status.isConnected) return
    const temporaryChanges = hasTemporaryChanges()
    if (temporaryChanges || state.vaultKey) {
      dialog.close()
      if (!current || current === navigator.serviceWorker?.controller) {
        render()
        toast('Application rafraîchie')
        return
      }
      if (
        !confirm(
          temporaryChanges
            ? 'Mise à jour disponible. Recharger effacera cet essai temporaire. Continuer ?'
            : 'Mise à jour disponible. Il faudra rouvrir ton budget avec ta clé. Continuer ?',
        )
      )
        return
    }
    try {
      sessionStorage.setItem('map-refresh', '1')
    } catch {}
    location.reload()
  } catch {
    if (dialog.open && status.isConnected)
      modal(
        'Actualisation impossible',
        '<p>Vérifie ta connexion et réessaie. Tes données sont conservées.</p>' +
          btn('refresh', 'Réessayer', '', 'primary'),
      )
  } finally {
    clearTimeout(limit)
  }
}
function installPull() {
  let origin: { x: number; y: number } | null = null,
    dy = 0,
    indicator: HTMLDivElement | null = null
  const reset = () => {
    origin = null
    dy = 0
    indicator?.remove()
    indicator = null
  }
  document.addEventListener(
    'touchstart',
    (e) => {
      reset()
      if (
        dialog.open ||
        window.scrollY > 0 ||
        e.touches.length !== 1 ||
        (window.visualViewport?.scale ?? 1) > 1 ||
        (e.target as HTMLInputElement).closest('input,textarea,select,[contenteditable=true],iframe')
      )
        return
      for (
        let n = e.target as HTMLInputElement as HTMLElement | null;
        n && n !== document.body;
        n = n.parentElement
      )
        if (n.scrollTop > 0) return
      origin = { x: e.touches[0]!.clientX, y: e.touches[0]!.clientY }
    },
    { passive: true },
  )
  document.addEventListener(
    'touchmove',
    (e) => {
      if (!origin) return
      if (e.touches.length !== 1 || dialog.open || window.scrollY > 0) return reset()
      const t = e.touches[0]!,
        distance = t.clientY - origin.y
      if (distance <= 0 || Math.abs(t.clientX - origin.x) > distance) return reset()
      if (e.cancelable) e.preventDefault()
      dy = distance
      if (!indicator) {
        indicator = document.createElement('div')
        indicator.id = 'pullMap'
        indicator.setAttribute('role', 'status')
        document.body.append(indicator)
      }
      indicator.style.transform = 'translate(-50%,' + Math.min(72, dy * 0.72) + 'px)'
      indicator.textContent = dy >= 90 ? '↑ Relâcher pour rafraîchir' : '↓ Tirer pour rafraîchir'
    },
    { passive: false },
  )
  document.addEventListener('touchcancel', reset, { passive: true })
  document.addEventListener(
    'touchend',
    () => {
      const ready = dy >= 90 && !dialog.open
      reset()
      if (ready) refreshMap()
    },
    { passive: true },
  )
}
function installPwa() {
  if (import.meta.env.PROD && 'serviceWorker' in navigator && location.protocol !== 'file:')
    navigator.serviceWorker
      .register('./sw.js', { updateViaCache: 'none' })
      .catch(() => toast('Mode hors connexion indisponible'))
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) location.reload()
  })
  try {
    if (sessionStorage.getItem('map-refresh')) {
      sessionStorage.removeItem('map-refresh')
      toast('Application rafraîchie')
    }
  } catch {}

  installPull()
}
export { checkVersion, installPwa, refreshMap, waitForVersion }
