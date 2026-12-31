import { label } from '../core/format.js'
import { $, btn, dialog, esc, modal, toast } from '../ui/components.js'
import { state, version } from '../core/state.js'
import { validate } from '../domain/validation.js'
import { budgetSource, hasTemporaryChanges, loadBudget, openKey, persist } from '../core/storage.js'
import { go, render } from '../ui/navigation.js'

function diagnostic() {
  const source = budgetSource()
  const db = state.data
  const heading = {
    temporary: 'Essai temporaire',
    local: 'Sauvegarde locale ouverte',
    initial: 'Budget initial ouvert',
    changed: 'Le stockage a changé depuis l’ouverture',
    unavailable: 'Stockage inaccessible',
  }[source]
  const help = {
    temporary: 'Cette version ne conserve pas les changements après fermeture.',
    local: 'Vérifie le mois, l’historique et les simulations avant de remplacer cette copie.',
    initial: 'Aucune sauvegarde locale trouvée ici. Si des modifications manquent, évite toute nouvelle saisie. Cherche un export MAP dans tes fichiers et vérifie les documents encore disponibles.',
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
    `${diagnostic()}${state.blank ? '' : btn('lock', 'Verrouiller', '', 'soft')}<p>${state.blank ? 'Essai temporaire. Tout sera effacé en quittant ou en rechargeant cette page.' : 'Budget personnel chiffré dans ce navigateur.'} Les changements restent sur cet appareil. Sauvegardez-le avant de changer d’appareil ou de supprimer les données du site.</p>
 <div class="stack sp">${btn('docs', 'Importer des documents', 'FileText', 'soft')}${btn('import', 'Importer un budget JSON', 'Upload', 'primary')}${btn('export', 'Sauvegarder en JSON', 'Download', 'soft')}${btn('reset', 'Réinitialiser les opérations et projets', 'Plus', 'soft')}${state.undo ? btn('undo', 'Annuler le dernier changement', 'History', 'soft') : ''}</div>
 <input id="upload" hidden type="file" accept=".json,application/json">
 <p class="small">Les documents sont exclus de la sauvegarde. Le fichier de sauvegarde contient vos informations en clair. Conservez-le en lieu sûr. Aucune synchronisation bancaire.</p>
 <details><summary>Installer sur mon appareil</summary><p>Ouvrez le site en HTTPS. Sur iPhone, utilisez Partager puis Sur l’écran d’accueil dans Safari. Sur ordinateur ou Android, utilisez Installer dans le menu du navigateur si proposé.</p></details>`,
  )
  $('#upload').onchange = async (e) => {
    const file = e.target.files[0]
    if (!file) return
    try {
      const incoming = validate(JSON.parse(await file.text()))
      if (
        (state.data.log.length || (!state.data.demo && state.data.entries.length)) &&
        !confirm('Remplacer le budget local par ce fichier ? Exportez une sauvegarde au préalable.')
      )
        return
      replaceData(incoming)
    } catch {
      alert('Fichier invalide. Choisissez une sauvegarde JSON de MAP.')
    }
  }
}
async function replaceData(incoming) {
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
function lockScreen() {
  $('header').innerHTML =
    `<div class="bar"><div class="row">${btn('menu', '', 'Menu', 'soft', 'Menu')}<div class="brand"><img src="icon-192.png" alt=""><strong>MAP<small>by Buntu</small></strong></div></div>${btn('blank', 'Version vide', 'LayoutDashboard', 'soft')}</div>`
  $('main').innerHTML =
    `<section class="card" style="max-width:440px;margin:9vh auto"><h1>Mon budget privé</h1><p class="small">${version} · Vues Simple et Expert · Simulations</p><p>Maîtriser · Anticiper · Planifier</p><p class="small">Choisissez votre fichier de clé ou collez son contenu. La clé reste sur votre appareil.</p>
 <form class="stack"><label class="soft" style="padding:14px;border-radius:12px;cursor:pointer;text-align:center">Choisir mon fichier de clé<input id="keyfile" hidden type="file" accept=".txt,text/plain"></label>
 <label>Clé personnelle<input type="password" id="pass" autocomplete="off" required style="width:100%"></label>
 <button class="primary">Ouvrir mon budget</button>
 <span id="error" class="neg" role="alert"></span></form><hr>${btn('join', 'Ouvrir une invitation', 'ArrowLeftRight', 'soft')}</section>`
  const form = $('form'),
    pass = $('#pass')
  $('#keyfile').onchange = async (e) => {
    const file = e.target.files[0]
    if (!file) return
    try {
      pass.value = (await file.text()).trim()
      form.requestSubmit()
    } catch {
      $('#error').textContent = 'Fichier illisible.'
    }
  }
  form.onsubmit = async (e) => {
    e.preventDefault()
    const msg = $('#error')
    if (!crypto.subtle) {
      msg.textContent = 'Ouvrez MAP sur une connexion HTTPS.'
      return
    }
    msg.textContent = 'Ouverture…'
    try {
      const k = await openKey(pass.value)
      const { db, missingTickets } = await loadBudget(k)
      if (missingTickets) toast('Tickets indisponibles. Réessayez en ligne.')
      state.vaultKey = k
      state.data = db
      state.month = db.month
      pass.value = ''
      render()
    } catch {
      msg.textContent = 'Ouverture impossible. Vérifiez la clé, la connexion et le stockage local.'
    }
  }
}
function switchMode(empty) {
  if (empty === state.blank) return dialog.close()
  if (hasTemporaryChanges() && !confirm('Quitter la version vide et effacer cet essai, documents compris ?'))
    return
  location.replace(location.pathname + (empty ? '?vide' : ''))
}

export { lockScreen, replaceData, settings, switchMode }
