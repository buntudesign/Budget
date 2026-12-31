import { savingsPanel } from './projects.js'
import type { Row, Summary } from '../domain/model.js'
import {
  suggestions,
  allocationByCategory,
  cashGroups,
  sectionIcon,
  sectionName,
  sections,
} from '../domain/categories.js'
import { state } from '../core/state.js'
import { $, btn, esc, icon, kpis } from '../ui/components.js'
import { label, money } from '../core/format.js'
import { edit, list } from './journal.js'
import { grocerySummary } from '../domain/grocery-periods.js'
import { ticketSum } from '../domain/receipts.js'
import { monthTickets, receiptLines } from './groceries.js'
import { debtStatus } from '../domain/loans.js'
import { scenarioYear } from '../domain/scenarios.js'
import { accountSummary, items } from '../domain/budget.js'
import { reserveAt } from '../domain/projects.js'

function budgetTable(t: Summary) {
  const groups = cashGroups(t.rows)
  const tickets = monthTickets()
  const hidden = groups.filter((g) => state.data.hidden?.includes(g.id) && g.members.length)
  const row = (g: ReturnType<typeof cashGroups>[number]) =>
    `<button class="budgetRow ${state.expert ? 'detailed' : ''}" data-do="section:${g.id}"><span>${icon(sectionIcon(g.id))}<span>${sectionName(g.id)}<small>${g.id === 2 && tickets.length ? tickets.length + ' ticket(s) · ' : ''}${g.id === 13 ? 'Hors total · ' : ''}${g.count} opération${g.count > 1 ? 's' : ''}${g.members.some((x) => x.included) ? ' · hors achats à débit différé' : ''}</small></span></span>${state.expert ? `<span>${money(g.plan)}</span><span>${money(g.actual)}</span>` : ''}<strong>${money(g.value)}</strong>${icon('ChevronRight', 15)}</button>`
  return `<section class="card">${kpis([
    ['Revenus', t.income],
    ['Sorties', t.expense],
    ['Reste', t.balance],
  ])}
 <div class="toolSet sp">${state.trial ? '' : btn('setup', 'Personnaliser', 'Settings2', 'soft') + btn('visibility', 'Postes visibles', 'ListChecks', 'link')}</div>
 ${bankPanel(t)}
 <div class="pair journalTools"><p class="small">Le réel remplace le prévu dès le pointage. Le débit différé est compté une seule fois.</p>${btn('carry', 'Reporter le mois', 'ArrowRight', 'soft')}</div>
 <div class="budgetRow headings ${state.expert ? 'detailed' : ''}"><span>Tableau</span>${state.expert ? '<span>Prévu</span><span>Réel</span>' : ''}<span>Retenu</span><span></span></div>
 ${groups
   .slice(0, 13)
   .filter((g) => !state.data.hidden?.includes(g.id))
   .map(row)
   .join('')}${groups[13]!.members.length ? row(groups[13]!) : ''}
 ${hidden.length ? `<details><summary>${hidden.length} poste(s) masqué(s) avec opérations · inclus dans les totaux</summary>${hidden.map(row).join('')}</details>` : ''}
 <div class="pair sp">${btn('page:1', 'Voir le journal', 'ListChecks', 'soft')}${btn('lunch', 'Carte déjeuner', 'CreditCard', 'link')}</div></section>`
}
function specialist(t: Summary) {
  const group = cashGroups(t.rows)[state.section]!,
    id = state.section
  const specific: Record<number, string> = {
    0: btn('lunch', 'Carte déjeuner', 'CreditCard', 'soft'),
    2:
      btn('basket', 'Mon enveloppe et mes courses', 'ShoppingCart', 'primary') +
      btn('tickets', 'Tickets', 'ReceiptText', 'soft'),
    3:
      btn('loans', 'Échéanciers et emprunts', 'Wallet', 'primary') +
      btn('allocate', 'Rembourser', '', 'soft'),
    11:
      btn('allocate', 'Affecter le reste', 'PiggyBank', 'primary') +
      btn('page:3', 'Projets et réserve', 'Target', 'soft'),
    12:
      btn('amex', 'Composer le débit', 'CreditCard', 'primary') +
      (state.trial ? '' : btn('statement', 'Importer un relevé Amex', 'Upload', 'soft')),
  }
  const all = group.members
  const paid = all.filter((x) => x.included),
    independent = all.filter((x) => !x.included && x.kind !== 'detail'),
    details = all.filter((x) => !x.included && x.kind === 'detail')
  const cardLines = t.rows.filter((x) => x.included)
  const explain = `<p class="small">${state.trial ? 'Les changements restent dans cette simulation.' : 'Les montants enregistrés alimentent directement le budget.'}${id === 12 ? ' Le journal ne déduit que le prélèvement.' : ''}</p>`
  const lineTable = (entries: Row[]) => {
    const debts = id === 3 && entries === independent
    let known = 0,
      capital = 0
    const rows = entries
      .map((e) => {
        const tracked = debts && !e.prepay
        const action = (tracked ? 'debt:' : 'edit:') + state.rows.indexOf(e)
        const status = tracked ? debtStatus(state.data, e, state.month) : null
        if (status?.capital != null) {
          known++
          capital += status.capital
        }
        const prior = status && status.month !== state.month ? `<small>${label(status.month)}</small>` : ''
        return `<tr ${tracked ? 'data-do="' + action + '"' : ''}><td>${btn(action, esc(e.name), '', 'link')}<small>${esc(e.cat)}${e.day ? ' · le ' + e.day : ''}${e.account ? ' · ' + esc(e.account) : ''}</small>${e.parts?.length ? `<details><summary>${e.parts.length} subdivisions</summary>${e.parts.map((x) => `<small>${esc(x.name)} · ${money(x.amount)}</small>`).join('')}</details>` : ''}</td>
      <td>${money(e.plan)}</td><td>${e.actual == null ? '—' : money(e.actual)}</td><td><b>${money(e.value)}</b></td>
      ${debts ? `<td>${status?.capital == null ? '—' : money(status.capital)}${prior}</td><td>${status?.count ?? '—'}${prior}</td>` : ''}</tr>`
      })
      .join('')
    const total = entries.filter((e) => !e.prepay).length
    const footer = debts
      ? `<tfoot><tr><td>Total</td><td>${money(group.plan)}</td><td>${money(group.actual)}</td><td>${money(group.value)}</td><td>${known ? money(capital) : '—'}${known < total ? `<small>${known} sur ${total} renseignés</small>` : ''}</td><td></td></tr></tfoot>`
      : ''
    return `<div class="table linked ${debts ? 'debts' : ''}"><table><thead><tr><th>Opération</th><th>Prévu</th><th>Réel</th><th>Retenu</th>${debts ? '<th>Capital<br>restant dû</th><th>Mensualités<br>restantes</th>' : ''}</tr></thead><tbody>${rows}</tbody>${footer}</table></div>`
  }
  const display = (entries: Row[]) => (state.expert || id === 3 ? lineTable(entries) : list(entries))

  let extra = ''
  if (id === 2) {
    const tickets = monthTickets()
    const b = state.data.baskets?.[state.month]
    const summary = b && (b.linked || !group.count) ? grocerySummary(state.month, b, tickets) : null
    const limit = summary ? b!.limit : group.plan
    const spent = summary?.spent ?? group.actual
    const remain = limit - spent
    extra = `${
      tickets.length
        ? `<div class="tip"><div class="pair"><b>Tickets du mois (${tickets.length})</b><strong>${money(tickets.reduce((s, t) => s + ticketSum(t.rows), 0))}</strong></div>
 ${tickets
   .slice()
   .sort((a, b) => b.date.localeCompare(a.date))
   .map(
     (t) =>
       `<details><summary>${esc(t.store)} · ${t.date.split('-').reverse().join('/')} · ${money(ticketSum(t.rows))}</summary>${receiptLines(t.rows)}</details>`,
   )
   .join('')}
 <small>${b?.linked ? 'Le suivi de l’enveloppe tient compte des tickets sélectionnés.' : 'Total des tickets, affiché séparément. Seuls les paiements saisis au journal sont comptés dans le budget.'}</small></div>`
        : ''
    }<div class="foodBudget sp"><div class="pair"><b>Enveloppe · ${money(limit)}</b>${btn('basket', 'Modifier', 'Pencil', 'link')}</div>
      <p>${tickets.length && !b?.linked ? 'Dépenses au budget' : 'Dépensé'} · ${money(spent)}<br><strong class="${remain < 0 ? 'neg' : 'pos'}">${remain < 0 ? 'Hors budget' : 'Disponible'} · ${money(Math.abs(remain))}</strong></p>
      ${b?.linked ? ' <small>Montants gérés dans Courses. Le réel remplace le prévu dans le budget.</small>' : b ? '<small>Panier séparé du budget. Pour le lier, choisissez « Appliquer au budget ».</small>' : '<small>Ajoutez une ligne pour saisir une estimation manuellement ou utilisez l’enveloppe.</small>'}
      ${summary ? `<details><summary>Répartition du mois</summary>${summary.periods.map((r) => `<p>Du ${r.start} au ${r.end} · ${r.actual === null ? '—' : money(r.actual)} sur ${money(r.available)} <strong class="${r.difference < 0 ? 'neg' : 'pos'}">${r.actual === null ? '' : (r.difference < 0 ? 'Dépassement ' : r.report ? 'Report ' : 'Reste ') + money(Math.abs(r.difference))}</strong></p>`).join('')}</details>` : ''}</div>`
  }
  if (id === 3)
    extra =
      '<p class="small">Touchez un crédit pour compléter son suivi. Faites défiler le tableau vers la droite pour voir les capitaux et les mensualités. Un tiret indique une valeur inconnue.</p>'
  if (id === 8)
    extra = `<p>Sur 12 mois, achats à débit différé inclus · <b>${money(scenarioYear(state.data, state.month).reduce((s, x) => s + allocationByCategory(items(state.data, x.date))[8]!, 0))}</b></p>`
  if (id === 11)
    extra =
      savingsPanel() +
      `<p>Réserve du mois · ${money(reserveAt(state.data, state.month))} &nbsp; · &nbsp; Épargne déclarée sur les projets · ${money(state.data.goals.reduce((s, g) => s + g.saved, 0))}</p>`
  return `<section class="card spaces"><div class="pair">${btn('page:5', '← Mon budget', '', 'link')}${btn('page:1', 'Journal', 'ListChecks', 'link')}</div>
 ${kpis([
   ['Prévu', group.plan],
   ['Réel', group.actual],
   ['Retenu', group.value],
 ])}${explain}
 <div class="toolSet">${specific[id] || ''}${id !== 12 && !(id === 2 && state.data.baskets?.[state.month]?.linked) ? btn('sectionAdd', 'Ajouter une ligne', 'Plus', specific[id] ? 'soft' : 'primary') : ''}${id === 8 ? btn('amex', 'Rattacher au débit différé', 'CreditCard', 'soft') : ''}</div>${extra}
 ${id === 2 && state.data.baskets?.[state.month]?.linked ? '' : suggestions.map((s, i) => (s.section === id && state.data.starters?.includes(s.name) && !all.some((e) => id === 12 || e.name.toLowerCase() === s.name.toLowerCase()) ? btn('starter:' + i, s.name, 'Plus', 'link') : '')).join('')}
 ${independent.length ? display(independent) : id === 2 && monthTickets().length ? '' : '<p class="small">Aucune opération directe ce mois-ci.</p>'}
 ${paid.length ? `<h3>Inclus dans le débit différé · ${money(paid.reduce((s, x) => s + x.value, 0))}</h3>${display(paid)}` : ''}
 ${id === 12 && cardLines.length ? `<h3>Détail du prélèvement</h3>${display(cardLines)}` : ''}
 ${details.length ? `<details><summary>Détails hors total (${details.length})</summary>${display(details)}</details>` : ''}
 </section>`
}
function addToSection() {
  edit()
  const f = $('form').elements
  f.cat.value = sections[state.section]?.[2] || 'Virement interne'
  f.kind.value = state.section === 0 ? 'income' : state.section === 13 ? 'transfer' : 'expense'
  if (state.section === 13) f.kind.dispatchEvent(new Event('change'))
  if ([2, 4, 9, 11].includes(state.section)) {
    f.scope.value = 'one'
    f.scope.dispatchEvent(new Event('change'))
  }
}
function analysisView(t: Summary) {
  const sums = allocationByCategory(t.rows),
    ranked = sums
      .map((v, i) => ({ i, v }))
      .filter((x) => x.v)
      .sort((a, b) => b.v - a.v)
  return `<section class="card spaces"><h2>Où va l’argent ?</h2>${kpis([
    ['Sorties', t.expense],
    ['Déjà réglé', t.rows.filter((e) => e.kind === 'expense').reduce((s, e) => s + (e.actual ?? 0), 0)],
    ['Après réserve', t.balance - reserveAt(state.data, state.month)],
  ])}
 <p class="small">Chaque achat à débit différé est classé selon sa nature. Le solde non ventilé ou l’écart avec le débit réel reste sur la carte.</p>
 ${ranked.map(({ v, i }) => `<button class="analysisLine" data-do="section:${i}"><span>${i === 12 ? 'Carte à débit différé · à répartir ou écart' : sectionName(i)}</span><b>${money(v)}</b><span class="track"><span style="width:${Math.min(100, Math.max(0, (100 * v) / Math.max(1, t.expense)))}%"></span></span></button>`).join('') || '<p>Aucune dépense enregistrée ce mois-ci.</p>'}
 ${btn('page:2', 'Prévisions sur 12 mois', 'ChartColumn', 'soft')}</section>`
}

export { addToSection, analysisView, budgetTable, specialist }

function bankPanel(t: Summary) {
  if (!state.data.accounts?.length) return ''
  const { accounts, pending } = accountSummary(state.data, state.month, t.rows)
  const link = (row: Row, value: number) =>
    btn(
      'assign:' + state.rows.indexOf(row),
      esc(row.name) + ' · ' + money(value) + (row.actual == null ? ' · prévu' : ' · réel'),
      '',
      'link',
    )
  return `<h3>Mes comptes</h3><small>Soldes calculés sur les opérations affectées, hors crédit des cartes déjeuner. ${pending.length ? 'Soldes partiels.' : ''}</small>
 ${accounts
   .map(
     (
       a,
     ) => `<details><summary>${esc(a.name)} · ${a.opening == null ? 'Solde initial à saisir' : 'Fin de mois ' + money(a.opening + a.net)}</summary>
 ${kpis(
   a.opening == null
     ? [
         ['Flux réels', a.paid],
         ['Flux du mois', a.net],
       ]
     : [
         ['Initial', a.opening],
         ['Pointé', a.opening + a.paid],
         ['Fin de mois', a.opening + a.net],
       ],
 )}
 <div class="toolSet">${a.lines.map((l) => link(l.row, l.value)).join('') || 'Aucune opération affectée.'}</div></details>`,
   )
   .join('')}
 ${pending.length ? `<details><summary>À affecter (${pending.length})</summary><div class="toolSet">${pending.map((e) => link(e, e.value)).join('')}</div></details>` : ''}
 ${btn('opening', 'Soldes de début de mois', 'Wallet', 'link')}${accounts.length > 1 ? btn('transfer', 'Virement interne', 'ArrowLeftRight', 'link') : ''}`
}
