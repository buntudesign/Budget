import { forecast, overview } from '../features/overview.js'
import { filtered, historyView, journal } from '../features/journal.js'
import { projects } from '../features/projects.js'
import { analysisView, budgetTable, specialist } from '../features/tables.js'
import { signed, simulations } from '../features/simulations.js'
import { $, btn, dialog, esc, icon, modal } from './components.js'
import { label } from '../core/format.js'
import { state, version } from '../core/state.js'
import { totals } from '../domain/budget.js'
import { sectionIcon, sectionName } from '../domain/categories.js'
import { goMonth } from './navigation.js'

const routes = [
  { title: 'Vue d’ensemble', icon: 'LayoutDashboard', view: overview },
  { title: 'Journal', icon: 'ListChecks', view: journal },
  { title: 'Prévisions', icon: 'ChartColumn', view: forecast },
  { title: 'Projets', icon: 'Target', view: projects },
  { title: 'Historique', icon: 'History', view: historyView },
  { title: 'Mon budget', icon: 'Wallet', view: budgetTable },
  { title: 'Tableau', icon: 'ListChecks', view: specialist },
  { title: 'Simulations', icon: 'ArrowLeftRight', view: simulations },
  { title: 'Analyses', icon: 'ChartPie', view: analysisView },
]
const datebar = () =>
  `<div class="date">${btn('prev', '', 'ChevronLeft', '', 'Mois précédent')}<label>${icon('CalendarDays', 16)}${label(state.month)}<input type="month" aria-label="Choisir le mois" id="month" min="1900-01" max="2199-12" value="${state.month}"></label>${btn('next', '', 'ChevronRight', '', 'Mois suivant')}</div>`
function drawPage() {
  const t = totals(state.data, state.month)
  state.rows = t.rows.sort((a, b) => (a.day || 32) - (b.day || 32))
  $('header').innerHTML =
    `<div class="bar"><div class="row">${btn('menu', '', 'Menu', 'soft', 'Menu')}<div class="brand"><img src="icon-192.png" alt=""><strong>MAP<small>by Buntu</small></strong></div></div><nav>${navBar()}</nav><div class="row">${state.trial ? '' : btn('docs', '<span>Documents</span>', 'FileText', 'soft', 'Documents')}${state.trial ? '' : btn('settings', '', 'Settings2', 'soft', 'Données et réglages')}</div></div>`
  $('main').innerHTML =
    `${modeStrip(t)}${sourceWarning()}<div class="pair title"><h1>${state.page === 6 ? sectionName(state.section) : routes[state.page].title}</h1><div class="tools">${datebar()}${state.page < 4 || state.page === 5 ? btn(state.page === 3 ? 'goal' : 'add', state.page === 3 ? 'Projet' : 'Ajouter', 'Plus', 'primary') : ''}</div></div>${state.blank && !state.trial ? `<div class="pair tip" style="margin-bottom:18px"><span><b>Version vide</b> · Essai temporaire</span>${btn('docs', 'Importer', 'Upload', 'soft')}</div>` : ''}${state.data.demo ? `<div class="pair tip" style="margin-bottom:18px"><span>Données fictives</span>${btn('settings', 'Importer ou démarrer', 'ArrowRight', 'link')}</div>` : ''}${routes[state.page].view(t)}`
  $('#month').onchange = (e) => goMonth(e.target.value)
  $('#month').onclick = (e) => {
    try {
      e.target.showPicker()
    } catch {}
  }
  if (state.page === 1) {
    $('#search').oninput = (e) => {
      state.search = e.target.value
      $('#results').innerHTML = filtered()
    }
    $('#kind').onchange = (e) => {
      state.kind = e.target.value
      $('#results').innerHTML = filtered()
    }
    $('#cat').onchange = (e) => {
      state.cat = e.target.value
      $('#results').innerHTML = filtered()
    }
  }
}
const viewName = () => (state.expert ? 'Expert' : 'Simple')
function navBar() {
  const links = [
    [0, 'Accueil'],
    [5, 'Budget'],
    [1, 'Journal'],
  ]
  if (state.expert) links.push([8, 'Analyses'], [7, 'Simuler'])
  else links.push([3, 'Projets'])
  return links
    .map(([i, n]) =>
      btn('page:' + i, n, routes[i].icon, state.page === i || (i === 5 && state.page === 6) ? 'active' : ''),
    )
    .join('')
}
function switcher() {
  return `<div class="modes" aria-label="Mode d’affichage">${['Simple', 'Expert'].map((name, i) => `<button type="button" aria-pressed="${Number(state.expert) === i}" data-do="mode:${i}">${name}</button>`).join('')}</div>`
}
function menu() {
  const open = state.blank || state.vaultKey
  const link = (i, name) =>
    btn('page:' + i, name || routes[i].title, routes[i].icon, state.page === i ? 'active' : '')
  const space = (i) =>
    btn(
      'section:' + i,
      sectionName(i),
      sectionIcon(i),
      state.page === 6 && state.section === i ? 'active' : '',
    )
  modal(
    'MAP · ' + version,
    `${switcher()}<p class="small modeNote">${state.expert ? 'Tableaux détaillés, analyses et projections.' : 'Les essentiels du mois. Les deux vues partagent les mêmes données.'}</p>
 ${
   open
     ? `<div class="menuList">
 ${link(0, 'Accueil')}${link(5, 'Mon budget')}${link(1, 'Journal')}${link(7, 'Simulations')}
 <h3>Mes tableaux</h3>
 ${state.expert ? [0, 2, 12, 3, 8, 4, 11].map(space).join('') : [2, 11].map(space).join('')}
 ${link(3, 'Projets et réserve')}${state.expert ? link(8) + link(2) + link(4) : ''}
 <h3>Outils</h3>
 ${state.trial ? '' : btn('docs', 'Documents', 'FileText')}${btn('chat', 'Discuter avec MAP', 'Lightbulb')}
 ${btn('opening', 'Solde de début de mois', 'Wallet')}${btn('carry', 'Reporter le mois', 'ArrowRight')}
 ${state.trial ? '' : btn('invite', 'Inviter une personne', 'ArrowLeftRight') + btn('settings', 'Mes données', 'Settings2')}
 </div>`
     : ''
 }
 <hr><div class="menuList">${btn('private', 'Mon budget privé', 'LockKeyhole', state.blank ? '' : 'active')}${btn('blank', 'Version vide', 'LayoutDashboard', state.blank ? 'active' : '')}${state.vaultKey ? btn('lock', 'Verrouiller', 'LockKeyhole') : ''}</div>`,
  )
  dialog.className = 'drawer'
}
function sourceWarning() {
  if (!state.vaultKey || state.trial || state.previous !== null) return ''
  return `<aside class="tip" role="status"><b>Budget initial ouvert</b>
    <p>Aucune sauvegarde locale trouvée ici. Si tes modifications manquent, vérifie la source avant de saisir des opérations.</p>
    ${btn('settings', 'Vérifier mes données', 'History', 'link')}</aside>`
}

function modeStrip(t) {
  const normal = btn('menu', viewName() + ' · ' + version, 'SlidersHorizontal', 'modeBadge', 'Changer de vue')
  if (!state.trial)
    return `<div class="switchLine">${normal}${state.page === 7 ? '' : btn('newTrial', 'Simuler un changement', 'ArrowLeftRight', 'link')}</div>`
  const delta = t.balance - totals(state.trial.base, state.month).balance
  return `<aside class="trialBar"><div><b>Simulation · ${esc(state.trial.record.title)}</b><small>Budget inchangé · écart du mois ${signed(delta)}</small></div><div>${btn('page:7', 'Comparer', '', 'soft')}${btn('exitTrial', 'Quitter', '', 'link')}</div></aside>`
}

export { drawPage, menu, routes }
