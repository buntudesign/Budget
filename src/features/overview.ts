import type { Summary } from '../domain/model.js'
import { btn, categories, colors, esc, icon, scene } from '../ui/components.js'
import { label, money } from '../core/format.js'
import { state } from '../core/state.js'
import { project } from '../domain/projects.js'
import { list } from './journal.js'
import { insights } from './insights.js'
import { verdictBox } from './projects.js'
import { scenarioYear } from '../domain/scenarios.js'
import { sectionIcon } from '../domain/categories.js'

function breakdown(t: Summary) {
  const g = [...t.groups].filter((x) => x[1]).sort((a, b) => b[1] - a[1])
  const parts: [string, number][] =
    g.length > 5 ? [...g.slice(0, 4), ['Autres postes', g.slice(4).reduce((a, c) => a + c[1], 0)]] : g
  let pos = 0
  const gradient = parts
    .map(([, v], i) => {
      let from = pos
      pos += (100 * v) / t.expense
      return colors[i] + ' ' + from + '% ' + (pos - 0.45) + '%, white ' + (pos - 0.45) + '% ' + pos + '%'
    })
    .join(',')
  return `<section class="card"><div class="pair"><h2>Répartition des dépenses</h2>${icon('ChartPie', 21)}</div><div class="ring" style="background:${gradient ? 'conic-gradient(' + gradient + ')' : '#e0eae7'}"><div><small>Total du mois</small><b>${money(t.expense)}</b></div></div>${parts.map(([k, v], i) => `<button class="legend" data-do="group:${categories().indexOf(k)}"><i style="background:${colors[i]}"></i><span class="grow">${esc(k)}</span><b>${money(v)}</b></button>`).join('') || '<p class="small">Les dépenses apparaîtront ici.</p>'}</section>`
}
function overview(t: Summary) {
  let g = state.data.goals.length,
    p = project(state.data, state.month),
    bills = state.rows.filter((e) => e.kind === 'expense' && e.actual == null)
  const welcome =
    !state.trial &&
    !state.data.entries.length &&
    !state.data.log.length &&
    !state.data.goals.length &&
    !state.data.starters
  return `${welcome ? `<section class="card"><h2>Combien de comptes souhaitez-vous suivre ?</h2><p class="small">Choisissez ensuite vos postes et vos libellés. Vous saisirez les montants à votre rythme.</p><div class="toolSet">${btn('setup:1', 'Un compte', '', 'primary')}${btn('setup:2', 'Plusieurs', '', 'soft')}${btn('skipSetup', 'Passer', '', 'link')}</div></section>` : ''}<div class="grid"><div class="stack"><section class="hero">${scene}<small>Reste prévisionnel du mois</small><div class="amount">${money(t.balance)}</div><div class="row">${(
    [
      ['Revenus', t.income, 'ArrowDownLeft'],
      ['Dépenses', t.expense, 'ArrowUpRight'],
    ] as const
  )
    .map(
      ([n, v, k], i) =>
        `<div class="row"><span class="dot ${i ? 'out' : ''}">${icon(k)}</span><div><small>${n}</small><b>${money(v)}</b></div></div>`,
    )
    .join(
      '',
    )}</div>${t.balance > 0 ? btn('allocate', 'Affecter le reste', 'ArrowRight', 'useRest') : ''}</section>
 <section class="card"><div class="pair"><h2>À venir · ${bills.length}</h2>${btn('page:1', 'Voir le journal', 'ArrowRight', 'link')}</div><small>${state.trial ? 'Les paiements réels sont protégés.' : 'Cochez pour passer du prévu au réel.'}</small><div class="list upcoming">${bills.length ? list(bills) : '<div class="empty">Aucune dépense en attente.</div>'}</div>${state.rows.some((e) => e.actual != null && e.kind === 'expense') ? `<details><summary>Déjà prélevé · ${money(state.rows.filter((e) => e.actual != null && e.kind === 'expense').reduce((s, e) => s + e.value, 0))}</summary>${list(state.rows.filter((e) => e.actual != null && e.kind === 'expense'))}</details>` : ''}</section></div>
 <div class="stack">${miniTools()}${insights(t)}
 ${g ? `<section class="card"><div class="pair"><h2>Projets</h2>${btn('page:3', 'Voir les projets', '', 'link')}</div>${verdictBox(p.verdict, true)}</section>` : ''}
 ${state.expert && t.expense ? breakdown(t) : ''}</div></div>`
}

function forecast() {
  const series = scenarioYear(state.data, state.month)
  const top = Math.max(1, ...series.map((t) => Math.abs(t.balance)))
  return `<section class="card"><div class="pair"><h2>Reste prévu sur 12 mois</h2><span class="tag">Projection</span></div>
 <p class="small">Chaque mois reprend les opérations récurrentes et les changements programmés. Sélectionnez un mois pour le modifier.</p>
 <div class="plot">${series.map((t) => `<button title="${label(t.date)} • ${money(t.balance)}" data-do="open:${t.date}"><span class="${t.balance < 0 ? 'loss' : ''}" style="height:${2 + (85 * Math.abs(t.balance)) / top}%"></span>${label(t.date).slice(0, 3)}</button>`).join('')}</div>
 <div class="table"><table><thead><tr><th>Mois</th><th>Revenus</th><th>Dépenses</th><th>Reste</th><th>Après réserve</th></tr></thead><tbody>${series.map((t) => `<tr><td>${btn('open:' + t.date, label(t.date), '', 'link')}</td><td>${money(t.income)}</td><td>${money(t.expense)}</td><td class="${t.balance < 0 ? 'neg' : 'pos'}"><b>${money(t.balance)}</b></td><td>${money(t.free)}</td></tr>`).join('')}</tbody></table></div></section>`
}
function miniTools() {
  return `<section class="card"><div class="pair"><h2>Mon budget</h2>${btn('page:5', 'Tous les postes', 'ArrowRight', 'link')}</div><div class="shortcuts">${(
    [
      [2, 'Courses'],
      [12, 'Débit différé'],
      [3, 'Emprunts'],
      [11, 'Épargne'],
    ] as const
  )
    .filter(([i]) => !state.data.hidden?.includes(i))
    .map(([i, n]) => btn('section:' + i, n, sectionIcon(i), 'soft'))
    .join('')}</div></section>`
}

export { forecast, overview }
