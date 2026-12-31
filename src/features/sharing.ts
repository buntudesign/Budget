import type { Budget } from '../domain/model.js'
import { fresh, state } from '../core/state.js'
import { items, monthOK, totals } from '../domain/budget.js'
import { validate } from '../domain/validation.js'
import { openKey, seal, unseal } from '../core/storage.js'
import { $, btn, dialog, esc, modal, scene, types } from '../ui/components.js'
import { label, money } from '../core/format.js'

function snapshot(source: Budget, month: string, full: boolean) {
  const copy = fresh()
  copy.month = month
  copy.reserve = source.reserve
  copy.reserveStart = source.reserveStart
  copy.reserveEnd = source.reserveEnd
  if (full) {
    copy.entries = source.entries.map((e) => {
      const { id, kind, cat, name, plan, actual, day, flex, step, start, end, deleted, single } = e
      return { id, kind, cat, name, plan, actual, day, flex, step, start, end, deleted, single }
    })
    copy.goals = source.goals.map(({ id, name, cost, saved, due, start }) => ({
      id,
      name,
      cost,
      saved,
      due,
      start,
    }))
    copy.cards = source.cards
    copy.openings = source.openings
  } else {
    copy.entries = items(source, month).map(({ id, kind, cat, name, plan, actual, day, flex }) => ({
      id,
      kind,
      cat,
      name,
      plan,
      actual,
      day,
      flex,
      start: month,
      end: month,
      step: 1,
    }))
    if (source.openings?.[month] != null) copy.openings = { [month]: source.openings[month] }
  }
  return validate(copy)
}
const randomCode = () =>
  btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '')
async function makeCopy(db: Budget) {
  const code = randomCode()
  const payload = await seal(await openKey(code), db)
  return { code, payload }
}
function invite() {
  modal(
    'Inviter une personne',
    `<div class="invite"><b>Copie en lecture seule</b>
 <p>La personne pourra consulter les montants, les libellés, les catégories et les paiements. Les documents, notes, comptes et l’historique restent privés.</p>
 <label>Contenu<select id="scopeShare"><option value="month">${label(state.month)} seulement</option><option value="full">Tous les mois et projets</option></select></label>
 <small>La copie ne se met pas à jour. Une fois transmise, elle ne peut pas être retirée. Toute personne ayant le fichier et son code peut la lire.</small>
 <button class="primary" id="createCopy">Créer l’invitation</button><div id="copyStatus" role="status"></div></div>`,
  )
  $('#createCopy').onclick = async (e) => {
    const full = $('#scopeShare').value === 'full',
      status = $('#copyStatus')
    ;(e.target as HTMLInputElement).disabled = true
    try {
      const { code, payload } = await makeCopy(snapshot(state.data, state.month, full))
      if (!dialog.open || !status.isConnected) return
      const url = location.origin + location.pathname + '?invitation'
      const file = new File(['MAP1.' + payload], 'MAP-' + (full ? 'budget' : state.month) + '.map', {
        type: 'application/octet-stream',
      })
      const fileUrl = URL.createObjectURL(file)
      modal(
        'Invitation prête',
        `<div class="invite"><b>${full ? 'Tous les mois et projets' : label(state.month)} · Lecture seule</b>
   <p>1. Transmets le fichier chiffré et l’adresse d’ouverture à ton invité.</p>
   <a class="primary" id="saveMap" download="${file.name}" href="${fileUrl}">Télécharger le fichier .map</a>
   <button id="copyURL" class="soft">Copier l’adresse d’ouverture</button>
   <small style="overflow-wrap:anywhere">${esc(url)}</small>
   <p>2. Communique ce code séparément, par exemple par téléphone ou dans une autre messagerie.</p>
   <code>${code}</code><button id="copyCode" class="primary">Copier le code invité</button>
   <small>Conserve le code avant de fermer cette fenêtre. Ta clé personnelle reste privée.</small><span role="status" id="copyMsg"></span></div>`,
      )
      dialog.addEventListener(
        'close',
        () => {
          URL.revokeObjectURL(fileUrl)
          if (dialog.querySelector('#copyCode')) dialog.innerHTML = ''
        },
        { once: true },
      )
      for (const [id, value] of [
        ['copyCode', code],
        ['copyURL', url],
      ] as const) {
        $('#' + id).onclick = async () => {
          try {
            await navigator.clipboard.writeText(value)
            $('#copyMsg').textContent = id === 'copyCode' ? 'Code copié' : 'Adresse copiée'
          } catch {
            $('#copyMsg').textContent = 'Sélectionne le texte pour le copier manuellement.'
          }
        }
      }
      if (navigator.canShare?.({ files: [file] })) {
        const send = document.createElement('button')
        send.textContent = 'Partager le fichier'
        send.className = 'soft'
        $('#saveMap').after(send)
        send.onclick = () =>
          navigator.share({ files: [file], text: 'Ouvre ce budget sur ' + url }).catch(() => {})
      }
    } catch {
      status.textContent = 'Impossible de créer la copie. Vérifie ton navigateur.'
      ;(e.target as HTMLInputElement).disabled = false
    }
  }
}
async function readMap(text: string, code: string) {
  if (!text.startsWith('MAP1.')) throw Error()
  return unseal(await openKey(code), text.slice(5))
}
function join() {
  modal(
    'Ouvrir une invitation',
    `<form id="acceptMap" class="invite"><p>Choisis le fichier .map et colle le code reçu séparément. Ton budget personnel restera intact.</p>
 <label>Invitation<input type="file" id="mapFile" required accept=".map,application/octet-stream"></label>
 <label>Code invité<input type="password" id="mapCode" required autocomplete="off"></label>
 <button class="primary">Consulter le budget</button><span class="neg" id="mapError" role="alert"></span></form>`,
  )
  $('#acceptMap').onsubmit = async (e) => {
    e.preventDefault()
    const file = $('#mapFile').files?.[0],
      msg = $('#mapError')
    try {
      if (!file || file.size > 32 * 1024 * 1024) throw Error()
      const db = await readMap(await file.text(), $('#mapCode').value)
      if (!msg.isConnected || !dialog.open) return
      $('#mapCode').value = ''
      dialog.close()
      dialog.innerHTML = ''
      viewCopy(db, db.month)
    } catch {
      msg.textContent = 'Ouverture impossible. Vérifie le fichier .map et le code invité.'
    }
  }
}
function viewCopy(db: Budget, month: string) {
  const t = totals(db, month)
  $('header').innerHTML =
    `<div class="bar"><div class="brand"><img src="icon-192.png" alt=""><strong>MAP<small>by Buntu</small></strong></div>${btn('exitCopy', 'Quitter', 'X', 'soft')}</div>`
  $('main').innerHTML =
    `<div class="pair title"><h1>Budget partagé</h1><span class="tag">Copie · Lecture seule</span></div>
 <div class="grid"><div class="stack"><section class="hero">${scene}<small>Reste estimé · ${label(month)}</small><div class="amount">${money(t.balance)}</div><div>Revenus · ${money(t.income)}<br>Dépenses · ${money(t.expense)}</div></section>
 <section class="card"><label>Mois consulté<input type="month" id="guestMonth" value="${month}"></label><p>Cette copie ne se synchronise pas avec le budget d’origine.</p>
 ${db.goals.map((g) => `<p>${esc(g.name)} · ${money(g.saved)} sur ${money(g.cost)}</p>`).join('')}</section></div>
 <section class="card"><h2>Opérations</h2>${t.rows.map((e) => `<div class="line"><span class="grow">${esc(e.name)}<small>${esc(e.cat)} · ${esc(types[e.kind])}</small></span><span class="end"><b>${money(e.value)}</b><small>${e.actual == null ? 'Prévu' : 'Réel'}</small></span></div>`).join('') || '<p>Aucune opération dans cette copie pour ce mois.</p>'}</section></div>`
  $('#guestMonth').onchange = (e) => {
    if (monthOK((e.target as HTMLInputElement).value)) viewCopy(db, (e.target as HTMLInputElement).value)
  }
}

export { invite, join, makeCopy, randomCode, readMap, snapshot, viewCopy }
