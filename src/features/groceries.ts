import { go } from '../ui/navigation.js'
import type { Entry } from '../domain/budget.js'
import type { Receipt, Article, Funding, Basket } from '../domain/model.js'
import { state } from '../core/state.js'
import { $, amount, btn, dialog, esc, field, modal, opt, options, select } from '../ui/components.js'
import { cents, euros, label, money, uid } from '../core/format.js'
import { grocerySummary, groceryPeriods, type GroceryFrequency } from '../domain/grocery-periods.js'
import { products, receiptQuantity, ticketSum } from '../domain/receipts.js'
import { mealCard, rawItems } from '../domain/budget.js'
import { change } from '../ui/changes.js'
import { monthLine } from '../core/transactions.js'

const shortDate = (d: string) => d.split('-').reverse().join('/')
export function showTicket(ticket: Receipt) {
  state.section = 2
  go(6, { date: ticket.date.slice(0, 7) })
  ticketBook(ticket)
}
function ticketBook(focus?: Receipt) {
  const list = [...(state.data.receipts || [])].reverse().sort((a, b) => b.date.localeCompare(a.date))
  modal(
    focus ? 'Ticket dans Courses · ' + label(state.month) : 'Mes tickets',
    `${focus ? btn('section:2', 'Voir les courses du mois', 'ShoppingCart', 'soft') + btn('tickets', 'Tous les tickets', '', 'link') : btn('basket', 'Panier', 'ShoppingCart', 'soft') + `<p>Tous les mois · ${list.length} ticket(s) · ${money(list.reduce((s, t) => s + ticketSum(t.rows), 0))}</p>`}
    ${!list.length ? '<p>Après la lecture, choisissez « Valider dans Courses » pour retrouver vos articles ici.</p>' : ''}
    ${!state.trial && !focus ? btn('docs', 'Mes documents', 'FileText', 'link') : ''}
    ${list.map((t, i) => (focus && focus !== t ? '' : `<details ${focus ? 'open' : ''}><summary>${shortDate(t.date)} · ${esc(t.store)} · <b>${money(ticketSum(t.rows))}</b></summary><p>N° ${esc(t.ref)} · ${t.rows.length} lignes · ${t.rows.reduce((s, r) => s + receiptQuantity(r)[1], 0)} articles</p><button class="soft" type="button" data-reuse="${i}">Reprendre ces quantités</button>${receiptLines(t.rows)}</details>`)).join('')}`,
  )
  for (const button of dialog.querySelectorAll<HTMLButtonElement>('[data-reuse]'))
    button.onclick = () => basket(null, list[+button.dataset.reuse!])
}
function basket(entry?: Entry | null, ticketChoice: Receipt | null = null) {
  const arr = products(state.data, state.month, ticketChoice)
  const targets = rawItems(state.data, state.month).filter(
    (e) =>
      e.cat === 'Courses' && e.kind === 'expense' && !state.data.cards?.[state.month]?.ids.includes(e.id),
  )
  const old = state.data.baskets?.[state.month],
    chosen =
      entry || targets.find((x) => x.id === old?.id) || targets.find((t) => t.actual == null) || targets[0],
    linked = old?.linked
  modal(
    'Courses · ' + label(state.month),
    `<div class="pair">${btn('tickets', 'Tickets (' + (state.data.receipts?.length || 0) + ')', 'ReceiptText', 'soft')}${entry && !linked ? btn('editCost:' + state.rows.findIndex((row) => row.id === entry.id), 'Opération', 'Pencil') : ''}</div>
 <form id="groceries">${groceryPanel(old, chosen)}<section class="shoppingList"> <p class="small">${ticketChoice ? 'Quantités du ticket du ' + shortDate(ticketChoice.date) + ' · prix hors remises.' : 'Quantités du dernier achat de chaque article, sauf modification manuelle.'} Cochez les articles à prévoir ce mois-ci. Seules les lignes cochées entrent dans le total.</p>
<div class="pair"><b id="basketTotal"></b><button type="button" class="soft" id="addFood">+ Article</button></div>
 <div class="fields"><input id="findFood" type="search" placeholder="Rechercher" aria-label="Rechercher un article"><select id="foodFilter" aria-label="Afficher"><option value="active">Mon panier</option><option value="all">Tous (${arr.length})</option><option value="often">Récurrents (${arr.filter((x) => x.count >= 2).length})</option></select></div>
 <div class="food"><b>Article</b><b>Qté</b><b>Prix (€)</b><b>Total</b></div><div id="foodList"></div>
 </section><div class="foodApply"><small>Le panier représente le mois entier. La part prévue des tiers hors revenus est déduite. Les moyens de paiement ne créent pas d’autres écritures.</small>
 <p id="netFood"></p>
 ${linked ? '<p class="small">Montant géré dans Courses pour ce mois.</p>' : targets.length ? select('target', 'Ligne à remplacer ce mois', targets.map((t) => opt(esc(t.id), esc(t.name) + ' · ' + money(t.plan) + (t.actual != null ? ' (déjà payée)' : ''), chosen?.id)).join('')) : '<p class="small">Appliquer créera une ligne Courses pour ce mois.</p>'}
 <div class="actions">${linked ? '<button class="soft" type="button" id="manualFood">Revenir à la saisie manuelle</button>' : '<button class="soft" value="save">Garder sans lier au budget</button>'}<button class="primary" value="apply">${linked ? 'Enregistrer' : 'Appliquer au budget'}</button></div></div></form>`,
  )
  dialog.className = 'shopping'
  if (linked)
    $('#manualFood').onclick = () => {
      if (
        confirm(
          'Conserver les derniers montants enregistrés et déverrouiller la ligne du budget pour ce mois ? Les changements non enregistrés seront perdus.',
        )
      )
        void change('Courses · saisie manuelle', (d) => {
          d.baskets![state.month]!.linked = false
        })
    }
  const list = $('#foodList'),
    filter = $('#foodFilter'),
    query = $('#findFood'),
    form = $('#groceries')
  filter.value = ticketChoice ? 'active' : 'all'
  let cartTotal = 0,
    net = 0,
    finance: ReturnType<ReturnType<typeof fundingEditor>>
  const funds = fundingEditor(old, sum)
  function sum() {
    let total = 0
    for (const [, row] of [...list.querySelectorAll<HTMLElement>('.food')].entries()) {
      const q = +row.querySelector<HTMLInputElement>('.qty')!.value,
        p = cents(row.querySelector<HTMLInputElement>('.price')!.value)
      const selected = row.querySelector<HTMLInputElement>('.pickFood')!.checked
      if (selected) total += q * p
      row.querySelector('output')!.textContent = money(q * p)
      row.classList.toggle('notPlanned', !selected)
    }
    $('#basketTotal').textContent = 'Panier · ' + money(total)
    finance = funds()
    cartTotal = total
    net = finance.plan
    $('#useCart').onclick = () => {
      form.elements.limit.value = euros(total)
      sum()
    }
    $('#foodStatus').textContent =
      'Dépensé ' +
      money(finance.spent) +
      ' · ' +
      (total > finance.limit
        ? 'Panier au-dessus du budget de ' + money(total - finance.limit)
        : 'Marge sur le panier ' + money(finance.limit - total))
    $('#netFood').textContent =
      'Budget · prévu ' +
      money(net) +
      ' · réel ' +
      (finance.actual == null ? 'non saisi' : money(finance.actual))
  }
  function show() {
    for (const [i, row] of [...list.querySelectorAll<HTMLElement>('.food')].entries()) {
      const x = arr[i]!,
        term = query.value.trim().toUpperCase()
      row.hidden = term
        ? !x.name.includes(term)
        : filter.value === 'often'
          ? x.count < 2
          : filter.value === 'active' && !x.selected
    }
    sum()
  }
  function paint() {
    list.innerHTML =
      arr
        .map(({ name, q, p, count, selected, lastQty, lastPrice, date }, i) => {
          return `<div class="food"><span><label class="foodLabel"><input type="checkbox" class="pickFood" aria-label="Prévoir ${esc(name)}" ${selected ? 'checked' : ''}>${esc(name)}</label><small>${count ? shortDate(date!) + ' · ' + lastQty + ' × ' + money(lastPrice!) : 'Ajout manuel'}</small>${count && (p !== lastPrice || q !== lastQty) ? '<button type="button" class="soft" data-last="' + i + '">Dernier achat</button>' : ''}</span>
   <input aria-label="Quantité ${esc(name)}" class="qty" type="number" min="0" max="9999" required value="${q}">
   <input aria-label="Prix ${esc(name)}" class="price" inputmode="decimal" pattern="[0-9]{1,6}([,.][0-9]{1,2})?" required value="${(p / 100).toFixed(2).replace('.', ',')}"><output></output></div>`
        })
        .join('') || '<p>Ajoutez un article ou utilisez Documents pour lire un ticket.</p>'
    show()
  }
  function capture() {
    for (const [i, row] of [...list.querySelectorAll<HTMLElement>('.food')].entries()) {
      arr[i]!.selected = row.querySelector<HTMLInputElement>('.pickFood')!.checked
      arr[i]!.q = +row.querySelector<HTMLInputElement>('.qty')!.value
      arr[i]!.p = cents(row.querySelector<HTMLInputElement>('.price')!.value)
    }
  }
  list.onclick = (e) => {
    if ((e.target as HTMLInputElement).dataset.last == null) return
    const x = arr[+(e.target as HTMLInputElement).dataset.last!],
      row = (e.target as HTMLInputElement).closest('.food')
    if (!row || !x || x.lastPrice == null || x.lastQty == null) return
    row.querySelector<HTMLInputElement>('.price')!.value = euros(x.lastPrice)
    row.querySelector<HTMLInputElement>('.qty')!.value = String(x.lastQty)
    row.querySelector<HTMLInputElement>('.pickFood')!.checked = true
    ;(e.target as HTMLInputElement).remove()
    sum()
  }
  form.oninput = (e) => {
    if ((e.target as HTMLInputElement).matches('.qty,.price')) {
      const row = (e.target as HTMLInputElement).closest('.food')
      if (!row) return
      row.querySelector<HTMLInputElement>('.pickFood')!.checked =
        +row.querySelector<HTMLInputElement>('.qty')!.value > 0
    }
    sum()
  }
  query.oninput = show
  filter.onchange = () => {
    query.value = ''
    capture()
    show()
  }
  $('#addFood').onclick = () => {
    if (!form.reportValidity()) return
    const name = prompt('Nom de l’article')?.trim().toUpperCase()
    if (!name || name.length > 120) return
    capture()
    if (!arr.some((x) => x.name === name)) arr.unshift({ name, q: 1, p: 0, count: 0, selected: true })
    query.value = name
    paint()
    list.querySelector<HTMLInputElement>('.food:not([hidden]) .price')!.select()
  }
  form.onsubmit = async (e) => {
    e.preventDefault()
    capture()
    sum()
    if (net < 0 || net > 1e11 || !Number.isSafeInteger(net))
      return alert('Vérifiez les prix et la participation.')
    const target = linked ? chosen : targets.find((t) => t.id === form.elements.target?.value),
      apply = !!linked || (e.submitter as HTMLButtonElement | null)?.value === 'apply'
    if (
      apply &&
      finance.limit &&
      cartTotal > finance.limit &&
      !confirm('Ce panier dépasse l’enveloppe. Continuer ?')
    )
      return
    if (apply && !linked && target?.actual != null && finance.actual !== target.actual)
      return alert(
        'Cette ligne est déjà pointée. Renseignez le même total réel dans les périodes ou corrigez le pointage avant de la lier.',
      )
    if (
      apply &&
      !linked &&
      !confirm(
        label(state.month) +
          ' · ' +
          (target ? 'Lier « ' + target.name + ' »' : 'Créer une ligne Courses') +
          ' au module Courses ? Prévu ' +
          money(net) +
          ' · réel ' +
          (finance.actual === null ? 'non saisi' : money(finance.actual)) +
          '. Les modifications se feront dans Courses.',
      )
    )
      return

    const id = target?.id || uid()
    await change(
      'Panier · ' + label(state.month) + (apply ? ' · budget mis à jour' : ' · enregistré'),
      (d) => {
        d.baskets ??= {}
        d.baskets[state.month] = {
          items: arr.map(({ name, p, q, selected, lastQty, lastPrice }) => ({
            name,
            p,
            q,
            selected,
            manualQty: q !== lastQty,
            manualPrice: p !== lastPrice,
          })),
          limit: finance.limit,
          spent: finance.spent,
          third: finance.third,
          excluded: finance.excluded,
          funding: finance.funding,
          linked: apply,
          frequency: finance.frequency,
          periodActual: finance.periodActual,
          rollover: finance.rollover,
          id,
        }
        if (apply)
          d.entries.push(
            monthLine(
              target || {
                id,
                cat: 'Courses',
                name: 'Courses',
                kind: 'expense',
                flex: true,
                day: 0,
                actual: null,
                note: '',
              },
              { plan: net, actual: finance.actual, parts: [], pointOnly: false },
            ),
          )
      },
    )
  }
  paint()
}

function monthTickets() {
  return (state.data.receipts || []).filter((t) => t.date.slice(0, 7) === state.month)
}
function groceryPanel(old: Basket | undefined, chosen?: Entry) {
  const tickets = monthTickets()
  const card = mealCard(state.data, state.month)
  const posted = new Set(state.data.entries.map((e) => e.docId).filter(Boolean))
  const budget = old?.limit ?? chosen?.plan ?? card?.value ?? 0
  return `<section class="foodBudget"><div class="fields">${amount('limit', 'Enveloppe du mois', budget)}<div><small><span id="remainTitle">Disponible</span></small><b id="availableFood"></b></div></div>
 <div class="track"><div id="spentBar"></div></div><small id="foodStatus"></small>
 ${select(
   'foodFrequency',
   'Rythme des courses',
   (
     [
       ['weekly', 'Chaque semaine'],
       ['twice', 'Deux fois par mois'],
       ['three', 'Trois fois par mois'],
       ['monthly', 'Une fois par mois'],
     ] as const
   )
     .map(([v, t]) => opt(v, t, old?.frequency ?? 'monthly'))
     .join(''),
 )}
 <small>Saisissez le total de chaque période, tickets compris. Un champ vide utilise les tickets. Saisissez 0 si vous n’avez rien dépensé. Le report reste dans le mois.</small>
 <div id="foodPeriods"></div>
 <small>Le réel du mois couvre au minimum les tickets et paiements sans ticket enregistrés. La part payée par un tiers hors revenus est déduite dans le budget.</small>
 <button class="primary" value="apply">${old?.linked ? 'Enregistrer les courses' : 'Appliquer au budget'}</button>
 <button type="button" id="useCart" class="link">Utiliser le total du panier comme enveloppe</button>
 <details><summary>Financement, collecte et paiements</summary>
 <p class="small">Indiquez les fonds prévus, la somme reçue et le moyen de paiement. La colonne « Payé » est réservée aux achats sans ticket intégré.</p>
 <div id="funds"></div><button type="button" class="soft" id="moreFunds">+ Financement</button><p id="fundSummary"></p>
 ${tickets.length ? '<b>Tickets déduits de l’enveloppe</b>' : '<small>Les tickets de ce mois seront déduits automatiquement.</small>'}
 ${tickets.map((t, i) => `<label class="box"><input class="spentTicket" type="checkbox" ${t.docId && posted.has(t.docId) ? 'disabled' : ''} value="${i}" ${old?.excluded?.includes(t.docId || t.ref) || (t.docId && posted.has(t.docId)) ? '' : 'checked'}>${shortDate(t.date)} · ${esc(t.store)} · ${money(ticketSum(t.rows))}</label>`).join('')}
 </details></section>`
}
function fundingEditor(old: Basket | undefined, update: () => void) {
  const summarize = periodEditor(old, update)
  const area = $('#funds'),
    tickets = monthTickets()
  const card = mealCard(state.data, state.month)
  const methods = ['Carte déjeuner', 'Carte bancaire', 'Espèces', 'Virement', 'American Express', 'Autre']
  const add = (x: Partial<Funding> = {}) => {
    const row = document.createElement('div')
    row.className = 'fund'
    row.innerHTML = `<div class="fields">${field('source', 'Source', x.source || '', 'required maxlength="60" placeholder="Titulaire, famille…"')}${select('method', 'Paiement', options(methods, x.method || methods[1]))}</div>
  <div class="fundNums">${amount('planned', 'Prévu', x.planned || 0)}${amount('collected', 'Reçu', x.collected || 0)}${amount('paid', 'Payé', x.paid || 0)}</div>
  <div class="pair"><label class="box"><input type="checkbox" name="external" ${x.external ? 'checked' : ''}>Part d’un tiers hors revenus</label><button type="button" class="danger">Retirer</button></div>`
    row.querySelector('button')!.onclick = () => {
      row.remove()
      update()
    }
    area.append(row)
  }
  const defaults: Partial<Funding>[] = (
    card?.parts?.length ? card.parts : card ? [{ name: card.name, amount: card.value }] : []
  ).map((x) => ({
    source: x.name,
    method: methods[0],
    planned: x.amount,
    collected: card?.actual != null && card.actual === card.plan ? x.amount : 0,
  }))
  if (old?.third) defaults.push({ source: 'Participation', planned: old.third, external: true })
  ;(old?.funding ?? defaults).forEach(add)
  $('#moreFunds').onclick = () => {
    add()
    area.lastElementChild!.querySelector<HTMLInputElement>('input')!.focus()
  }
  return () => {
    const funding = [...area.children].map((el) => {
      const field = (n: string) => el.querySelector<HTMLInputElement>('[name="' + n + '"]')!
      return {
        source: field('source').value.trim(),
        method: field('method').value,
        external: field('external').checked,
        planned: cents(field('planned').value),
        collected: cents(field('collected').value),
        paid: cents(field('paid').value),
      }
    })

    const excluded: string[] = []
    dialog.querySelectorAll<HTMLInputElement>('.spentTicket').forEach((input, i) => {
      if (!input.checked) excluded.push(tickets[i]!.docId || tickets[i]!.ref)
    })
    const total = (k: 'planned' | 'collected' | 'paid') => funding.reduce((s, f) => s + f[k], 0)
    const third = funding.reduce((s, f) => s + (f.external ? f.planned : 0), 0)
    const value = cents($('#groceries').elements.limit.value),
      limit = Number.isSafeInteger(value) ? Math.max(value, 0) : 0
    const summary = summarize({ limit, funding, third, excluded }),
      spent = summary.spent
    const remain = limit - spent
    $('#remainTitle').textContent = remain < 0 ? 'Hors budget' : 'Disponible'
    $('#availableFood').textContent = money(Math.abs(remain))
    $('#availableFood').className = remain < 0 ? 'neg' : 'pos'
    $('#spentBar').style.width = Math.min(100, (spent / Math.max(1, limit)) * 100) + '%'
    $('#fundSummary').textContent =
      'Prévu ' +
      money(total('planned')) +
      ' · reçu ' +
      money(total('collected')) +
      ' · à collecter ' +
      money(Math.max(0, total('planned') - total('collected'))) +
      ' · non financé ' +
      money(Math.max(0, limit - total('planned')))
    return summary
  }
}

export function receiptLines(rows: Article[]) {
  return rows
    .map(receiptQuantity)
    .map(
      ([n, q, p, d]) =>
        `<div class="line"><span class="grow"><b>${esc(n)}</b><small>${q} × ${money(p)}${d ? ' − ' + money(d) : ''}</small></span><b>${money(q * p - d)}</b></div>`,
    )
    .join('')
}

export { basket, monthTickets, ticketBook }

function periodEditor(old: Basket | undefined, update: () => void) {
  const tracking = {
    frequency: old?.frequency ?? 'monthly',
    periodActual: [...(old?.periodActual ?? [])],
    rollover: Array.isArray(old?.rollover) ? [...old.rollover] : ([] as boolean[]),
  }
  if (old?.rollover === true) tracking.rollover = Array(5).fill(true)
  const selector = dialog.querySelector<HTMLSelectElement>('[name=foodFrequency]')!
  const area = $('#foodPeriods')
  function paint() {
    const ranges = groceryPeriods(
      state.month,
      0,
      tracking.frequency,
      tracking.periodActual,
      tracking.rollover,
    )
    area.innerHTML = ranges
      .map(
        (r, i) => `<div class="foodPeriod">
      <div class="pair"><b>Du ${r.start} au ${r.end}</b><strong class="share"></strong></div>
      <div class="fields">${amount('spent' + i, 'Dépensé', tracking.periodActual[i], false)}<div class="gap"></div></div>
      <small class="periodNote"></small>
      ${i < ranges.length - 1 ? `<label class="box carryFood"><input name="foodRollover" type="checkbox" ${tracking.rollover[i] ? 'checked' : ''}><span></span></label>` : ''}</div>`,
      )
      .join('')
    for (const [i, row] of [...area.children].entries()) {
      tracking.periodActual[i] ??= null
      tracking.rollover[i] ??= false
      const input = row.querySelector<HTMLInputElement>('[name=spent' + i + ']')!
      input.placeholder = 'Non saisi'
      input.oninput = () => {
        tracking.periodActual[i] =
          input.value.trim() && cents(input.value) >= 0 && Number.isSafeInteger(cents(input.value))
            ? cents(input.value)
            : null
      }
      const check = row.querySelector<HTMLInputElement>('[type=checkbox]')
      if (check)
        check.oninput = () => {
          tracking.rollover[i] = check.checked
        }
    }
  }
  selector.onchange = () => {
    const frequency = selector.value as GroceryFrequency
    const before = groceryPeriods(
      state.month,
      0,
      tracking.frequency,
      tracking.periodActual,
      tracking.rollover,
    )
    if (
      tracking.periodActual.some((x) => x != null) &&
      !confirm(
        'Les montants saisis seront regroupés selon le premier jour de chaque ancienne période. Vérifiez la répartition. Les reports seront remis à zéro.',
      )
    ) {
      selector.value = String(tracking.frequency)
      return
    }
    tracking.frequency = frequency
    tracking.rollover = []
    tracking.periodActual = []
    const after = groceryPeriods(state.month, 0, tracking.frequency, tracking.periodActual, tracking.rollover)
    for (const r of before)
      if (r.actual !== null) {
        const i = after.findIndex((x) => x.end >= r.start)
        tracking.periodActual[i] = (tracking.periodActual[i] ?? 0) + r.actual
      }
    paint()
    update()
  }
  paint()
  return (data: Pick<Basket, 'limit' | 'funding' | 'excluded' | 'third'>) => {
    const summary = grocerySummary(state.month, { ...data, ...tracking }, monthTickets())
    for (const [i, r] of summary.periods.entries()) {
      const row = area.children[i]!
      row.querySelector('.share')!.textContent = money(r.available)
      const gap = row.querySelector<HTMLElement>('.gap')!
      gap.textContent =
        r.actual === null
          ? 'À renseigner'
          : r.difference < 0
            ? 'Dépassement de ' + money(-r.difference)
            : r.difference === 0
              ? 'Budget atteint'
              : (r.report ? 'Reporté · ' : 'Disponible · ') + money(r.difference)
      gap.className = 'gap ' + (r.difference < 0 ? 'neg' : 'pos')
      const note = row.querySelector<HTMLElement>('.periodNote')!
      note.textContent = [
        r.incoming ? 'Dont report · ' + money(r.incoming) : '',
        r.scanned ? 'Tickets · ' + money(r.scanned) : '',
        r.scanned > (tracking.periodActual[i] ?? Infinity) ? 'Total des tickets retenu' : '',
      ]
        .filter(Boolean)
        .join(' · ')
      const carry = row.querySelector<HTMLElement>('.carryFood')
      if (carry) {
        carry.hidden = !r.transferable
        carry.querySelector('span')!.textContent =
          'Reporter ' + money(r.difference) + ' sur la période suivante'
      }
    }
    return { ...data, ...tracking, ...summary }
  }
}
