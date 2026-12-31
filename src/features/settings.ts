import type { Budget } from '../domain/model.js'
import { questions, suggestions, sectionName } from '../domain/categories.js'
import { change } from '../ui/changes.js'
import { field } from '../ui/components.js'
import { cents, label } from '../core/format.js'
import { $, btn, dialog, esc, modal } from '../ui/components.js'
import { state } from '../core/state.js'
import { validate } from '../domain/validation.js'
import { budgetSource, deviceKey, loadBudget, persist } from '../core/storage.js'
import { go, render } from '../ui/navigation.js'

function diagnostic() {
  const source = budgetSource()
  const db = state.data
  const heading = {
    temporary: 'Essai temporaire',
    local: 'Sauvegarde locale ouverte',
    empty: 'Nouveau budget vide',
    changed: 'Le stockage a changé depuis l’ouverture',
    unavailable: 'Stockage inaccessible',
  }[source]
  const help = {
    temporary: 'Cette version ne conserve pas les changements après fermeture.',
    local: 'Vérifie le mois, l’historique et les simulations avant de remplacer cette copie.',
    empty: 'La première saisie sera enregistrée sur cet appareil.',
    changed: 'Sauvegarde la copie affichée avant de quitter. Une autre fenêtre a pu modifier les données.',
    unavailable: 'Sauvegarde la copie affichée avant de quitter.',
  }[source]
  const last = db.log[0]
  const scenarios = db.scenarios || []
  return `<section class="tip" id="budgetSource"><strong>${heading}</strong>
    <p>${help}</p>
    <p class="small">Mois affiché · ${label(state.month)}<br>Mois de la copie · ${label(db.month)}
    <br>Modifications dans l’historique · ${db.log.length}
    ${last ? `<br>Dernière modification · ${esc(new Date(last.date).toLocaleString('fr-FR'))} · ${esc(last.text)}` : ''}
    <br>Simulations · ${scenarios.length} · Tickets · ${db.receipts?.length || 0}</p>
    <div class="tools">${btn('page:4', 'Historique', 'History', 'link')}
    ${scenarios.length ? btn('page:7', 'Voir les simulations', 'ArrowLeftRight', 'link') : ''}</div>
  </section>`
}

function settings() {
  modal(
    'Mes données',
    `${diagnostic()}<p>${state.blank ? 'Essai temporaire. Tout sera effacé en quittant ou en rechargeant cette page.' : 'Budget enregistré dans ce navigateur. Toute personne ayant accès à ce profil peut l’ouvrir.'} Les changements restent sur cet appareil. Sauvegardez-le avant de changer d’appareil ou de supprimer les données du site.</p>
 <div class="stack sp">${btn('docs', 'Importer des documents', 'FileText', 'soft')}${btn('import', 'Importer un budget JSON', 'Upload', 'primary')}${btn('export', 'Sauvegarder en JSON', 'Download', 'soft')}${btn('reset', 'Réinitialiser les opérations et projets', 'Plus', 'soft')}${state.undo ? btn('undo', 'Annuler le dernier changement', 'History', 'soft') : ''}</div>
 <input id="upload" hidden type="file" accept=".json,application/json">
 <p class="small">Les documents sont exclus de la sauvegarde. Le fichier de sauvegarde contient vos informations en clair. Conservez-le en lieu sûr. Aucune synchronisation bancaire.</p>
 <details><summary>Installer sur mon appareil</summary><p>Ouvrez le site en HTTPS. Sur iPhone, utilisez Partager puis Sur l’écran d’accueil dans Safari. Sur ordinateur ou Android, utilisez Installer dans le menu du navigateur si proposé.</p></details>`,
  )
  $('#upload').onchange = async () => {
    const file = $('#upload').files?.[0]
    if (!file) return
    try {
      if (file.size > 8 * 1024 * 1024) return alert('Sauvegarde trop volumineuse (8 Mo maximum).')
      const incoming = validate(JSON.parse(await file.text()))
      if (
        (state.data.log.length || state.data.entries.length) &&
        !confirm('Remplacer le budget local par ce fichier ? Exportez une sauvegarde au préalable.')
      )
        return
      replaceData(incoming)
    } catch {
      alert('Fichier invalide. Choisissez une sauvegarde JSON de MAP.')
    }
  }
}
async function replaceData(incoming: Budget) {
  try {
    await persist(incoming)
  } catch {
    return alert('Stockage indisponible.')
  }
  state.undo = state.data
  state.data = incoming
  state.month = state.data.month
  dialog.close()
  go(0)
}
async function startBudget() {
  if (state.blank) {
    render()
    return
  }
  try {
    const key = await deviceKey()
    const { db } = await loadBudget(key)
    state.vaultKey = key
    state.data = db
    state.month = db.month
    render()
  } catch {
    $('main').innerHTML =
      '<section class="card"><h1>Budget inaccessible</h1><p>Vérifie le stockage de cet appareil. Aucune copie n’a été remplacée.</p><button class="primary" id="retry">Réessayer</button></section>'
    $('#retry').onclick = () => location.reload()
  }
}
export { startBudget, settings, replaceData }

const posts = Array.from({ length: 13 }, (_, i) => i)
function check(key: string, title: string, active: boolean) {
  return `<label class="box full"><input type="checkbox" name="${key}" ${active ? 'checked' : ''}>${title}</label>`
}
export function visibility() {
  modal(
    'Postes visibles',
    '<small class="full">Décochez les postes à masquer. Les opérations restent dans le journal et les totaux.</small>' +
      posts.map((i) => check('show' + i, sectionName(i), !state.data.hidden?.includes(i))).join(''),
    (x) =>
      change('Affichage du budget', (d) => {
        d.hidden = posts.filter((i) => !x['show' + i])
      }),
  )
}
export function setup(count = 0, onlyAccounts = false) {
  const db = state.data,
    month = state.month,
    previous = db.accounts ?? []
  let size = Math.max(count, previous.length, 1)
  function account(i: number) {
    const a = previous[i],
      value = a?.openings[month]
    return `<div class="fields full">${field('bank' + i, 'Compte ' + (i + 1), a?.name, 'maxlength="65" placeholder="Nom usuel" ' + (a || i < count ? 'required' : ''))}${field('initial' + i, 'Solde initial (€)', value == null ? '' : value / 100, 'inputmode="text" pattern="-?[0-9]{1,9}([,.][0-9]{1,2})?" placeholder="Facultatif"')}</div>`
  }
  modal(
    onlyAccounts ? 'Mes comptes' : '1 sur 2 · Mes comptes',
    `<p class="full small">${label(month)} · Quel est le solde de chaque compte avant la première opération du mois ? Laissez vide si vous ne le connaissez pas. Aucun IBAN nécessaire.</p>
 ${db.openings?.[month] != null ? '<small class="full">Votre ancien solde global est conservé à part. Les alertes utiliseront la somme des soldes individuels une fois tous renseignés.</small>' : ''}
 <div class="fields full" id="banks">${Array.from({ length: size }, (_, i) => account(i)).join('')}</div>
 <button type="button" class="soft full" id="moreBank">+ Ajouter un compte</button>`,
    (x) => {
      const accounts: NonNullable<Budget['accounts']> = []
      for (let i = 0; i < size; i++) {
        const name = x['bank' + i]?.trim(),
          v = x['initial' + i]
        if (!name) {
          if (previous[i] || v || (count && i < count)) return alert('Nommez chaque compte renseigné.')
          continue
        }
        if (accounts.some((a) => a.name.toLowerCase() === name.toLowerCase()))
          return alert('Choisissez deux noms différents.')
        const openings = { ...previous[i]?.openings }
        if (v) openings[month] = cents(v)
        else delete openings[month]
        accounts.push({ name, openings })
      }
      function saveAccounts(d: Budget) {
        const rename = new Map(previous.map((a, i) => [a.name, accounts[i]!.name]))
        for (const row of d.entries) {
          if (row.account) row.account = rename.get(row.account) ?? row.account
          if (row.destination) row.destination = rename.get(row.destination) ?? row.destination
        }
        d.accounts = accounts
      }
      if (onlyAccounts) return change('Comptes · ' + label(month), saveAccounts)
      const fresh = !db.entries.length && !db.hidden && !db.starters?.length
      modal(
        '2 sur 2 · Mes habitudes',
        `<small class="full">Cochez les libellés à proposer dans vos postes. Aucun montant ne sera ajouté. ${fresh ? 'Les postes sans sélection seront masqués et pourront être réactivés.' : ''}</small>` +
          questions
            .map(
              ([q, , , names]) =>
                `<details class="full"><summary>${q}</summary>${names.map((n) => check('pick' + suggestions.findIndex((s) => s.name === n), n, !!db.starters?.includes(n))).join('')}</details>`,
            )
            .join(''),
        async (answers) => {
          const chosen = suggestions.filter((_, i) => answers['pick' + i])
          if (
            await change('Personnalisation du budget', (d) => {
              saveAccounts(d)
              d.starters = chosen.map((s) => s.name)
              const enabled = new Set(
                chosen.filter((s) => fresh || !db.starters?.includes(s.name)).map((s) => s.section),
              )
              d.hidden = (fresh && chosen.length ? posts : (db.hidden ?? [])).filter((i) => !enabled.has(i))
            })
          )
            go(5)
        },
        '',
        'Appliquer',
      )
    },
    '',
    onlyAccounts ? 'Enregistrer' : 'Continuer',
  )
  dialog.querySelector('#moreBank')!.addEventListener('click', () => {
    dialog.querySelector('#banks')!.insertAdjacentHTML('beforeend', account(size++))
  })
}
