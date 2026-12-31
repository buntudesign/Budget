import type { Entry } from '../domain/budget.js'
import type { Receipt, Article, Funding, Basket } from '../domain/model.js'
import { state } from '../core/state.js'
import { $, amount, btn, dialog, esc, field, modal, opt, options, select } from '../ui/components.js'
import { cents, euros, label, money, uid } from '../core/format.js'
import { grocerySpent, products, receiptQuantity, ticketSum } from '../domain/receipts.js'
import { mealCard, rawItems } from '../domain/budget.js'
import { change } from '../ui/changes.js'
import { monthLine } from '../core/transactions.js'

import { groceryPeriods, type GroceryFrequency } from '../domain/grocery-periods.js'

const shortDate = (d: string) => d.split('-').reverse().join('/')
function ticketBook() {
  const list = [...(state.data.receipts || [])].reverse().sort((a, b) => b.date.localeCompare(a.date))
  modal(
    'Mes tickets',
    `${btn('basket', 'Panier', 'ShoppingCart', 'soft')} <p>${list.length} ticket(s) · ${money(list.reduce((s, t) => s + ticketSum(t.rows), 0))}</p>${list.map((t, i) => `<details><summary>${shortDate(t.date)} · ${esc(t.store)} · <b>${money(ticketSum(t.rows))}</b></summary><p>N° ${esc(t.ref)} · ${t.rows.length} lignes · ${t.rows.reduce((s, r) => s + receiptQuantity(r)[1], 0)} articles</p><button class="soft" type="button" data-reuse="${i}">Reprendre ces quantités</button>${receiptLines(t.rows)}</details>`).join('')}`,
  )
  for (const button of dialog.querySelectorAll<HTMLButtonElement>('[data-reuse]'))
    button.onclick = () => basket(null, list[+button.dataset.reuse!])
}
function basket(entry?: Entry | null, ticketChoice: Receipt | null = null) {
  const arr = products(state.data, state.month, ticketChoice)
  const targets = rawItems(state.data, state.month).filter((e) => e.cat === 'Courses' && e.kind === 'expense')
  const old = state.data.baskets?.[state.month],
    chosen = entry || targets.find((x) => x.id === old?.id) || targets[0]
  modal(
    'Courses · ' + label(state.month),
    `<div class="pair">${btn('tickets', 'Tickets (' + (state.data.receipts?.length || 0) + ')', 'ReceiptText', 'soft')}${entry ? btn('editCost:' + state.rows.findIndex((row) => row.id === entry.id), 'Opération', 'Pencil') : ''}</div>
 <p class="small">${ticketChoice ? 'Quantités du ticket du ' + shortDate(ticketChoice.date) + ' · prix hors remises.' : 'Quantités du dernier achat de chaque article, sauf modification manuelle.'} Cochez les articles à prévoir ce mois-ci. Seules les lignes cochées entrent dans le total.</p>
 <form id="groceries">${groceryPanel(old, chosen)}<section class="shoppingList"><div class="pair"><b id="basketTotal"></b><button type="button" class="soft" id="addFood">+ Article</button></div>
 <div class="fields"><input id="findFood" type="search" placeholder="Rechercher" aria-label="Rechercher un article"><select id="foodFilter" aria-label="Afficher"><option value="active">Mon panier</option><option value="all">Tous (${arr.length})</option><option value="often">Récurrents (${arr.filter((x) => x.count >= 2).length})</option></select></div>
 <div class="food"><b>Article</b><b>Qté</b><b>Prix (€)</b><b>Total</b></div><div id="foodList"></div>
 </section><div class="foodApply"><small>Le panier représente le mois entier. La part prévue des tiers hors revenus est déduite. Les moyens de paiement ne créent pas d’autres écritures.</small>
 <p id="netFood"></p>
 ${targets.length ? select('target', 'Ligne à remplacer ce mois', targets.map((t) => opt(esc(t.id), esc(t.name) + ' · ' + money(t.plan) + (t.actual != null ? ' (déjà payée)' : ''), chosen?.id)).join('')) : '<p class="small">Appliquer créera une ligne Courses pour ce mois.</p>'}
 <div class="actions"><button class="soft" value="save">Garder le panier</button><button class="primary" value="apply">Appliquer au budget</button></div></div></form>`,
  )
  dialog.className = 'shopping'
  const list = $('#foodList'),
    filter = $('#foodFilter'),
    query = $('#findFood'),
    form = $('#groceries')
  filter.value = ticketChoice ? 'active' : 'all'
  let net = 0,
    finance: ReturnType<ReturnType<typeof fundingEditor>>
  const frequency = form.querySelector<HTMLSelectElement>('[name="foodFrequency"]')!
  const rollover = form.querySelector<HTMLInputElement>('[name="foodRollover"]')!
  const periodArea = $('#foodPeriods')
  let periodActual = [...(old?.periodActual ?? [])]
  function paintPeriods() {
    const limit = cents(form.elements.limit.value)
    if (!Number.isSafeInteger(limit) || limit < 0) return
    const periods = groceryPeriods(state.month, limit, frequency.value as GroceryFrequency, periodActual, rollover.checked)
    periodArea.innerHTML = periods.map((p, i) => `<div class="fields"><div><b>Du ${p.start} au ${p.end}</b><small>Disponible : ${money(p.available)}</small><small class="${p.difference < 0 ? 'neg' : 'pos'}">Écart : ${money(p.difference)}</small></div>${amount('period' + i, 'Dépense réelle', p.spent)}</div>`).join('')
  }
  let previousFrequency = frequency.value
  frequency.onchange = () => {
    if (periodActual.some(Boolean) && !confirm('Réinitialiser les dépenses par période ?')) {
      frequency.value = previousFrequency
      return
    }
    previousFrequency = frequency.value
    periodActual = []
    paintPeriods()
  }
  rollover.onchange = paintPeriods
  form.elements.limit.addEventListener('change', paintPeriods)
  periodArea.onchange = () => {
    const values = [...periodArea.querySelectorAll<HTMLInputElement>('input')].map(input => cents(input.value))
    if (values.some(v => !Number.isSafeInteger(v) || v < 0)) return
    periodActual = values
    paintPeriods()
  }
  paintPeriods()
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
    net = Math.max(0, total - finance.third)
    $('#foodStatus').textContent =
      'Dépensé ' +
      money(finance.spent) +
      ' · ' +
      (total > finance.limit
        ? 'Panier au-dessus du budget de ' + money(total - finance.limit)
        : 'Marge sur le panier ' + money(finance.limit - total))
    $('#netFood').textContent = 'À prévoir · ' + money(net)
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
    const target = targets.find((t) => t.id === form.elements.target?.value),
      apply = (e.submitter as HTMLButtonElement | null)?.value === 'apply'
    if (
      apply &&
      finance.limit &&
      net + finance.third > finance.limit &&
      !confirm('Ce panier dépasse l’enveloppe. Continuer ?')
    )
      return
    if (apply && target?.actual != null)
      return alert('Cette opération a déjà été payée. Vous pouvez garder le panier séparément.')
    if (
      apply &&
      !confirm(
        (finance.spent ? 'Vérifiez les paiements déjà inscrits au journal pour éviter les doublons. ' : '') +
          label(state.month) +
          ' · ' +
          (target ? 'Remplacer ' + money(target.plan) : 'Créer la dépense') +
          ' par ' +
          money(net) +
          ' ?',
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
          ...finance,
          frequency: frequency.value as GroceryFrequency,
          rollover: rollover.checked,
          periodActual,
          linked: old?.linked ?? false,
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
              { plan: net },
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
  const budget = old?.limit ?? chosen?.plan ?? card?.value ?? 0
  return `<section class="foodBudget"><div class="fields">${amount('limit', 'Enveloppe du mois', budget)}<div><small>Encore disponible</small><b id="availableFood"></b></div></div>
 <div class="track"><div id="spentBar"></div></div><small id="foodStatus"></small>
 <div class="fields">${select('foodFrequency', 'Fréquence des courses', [['weekly','Hebdomadaire'],['twice','Deux fois par mois'],['three','Trois fois par mois'],['monthly','Mensuelle']].map(([v,n]) => opt(v!,n!,old?.frequency ?? 'monthly')).join(''))}</div>
 <label class="box"><input name="foodRollover" type="checkbox" ${old?.rollover ? 'checked' : ''}>Reporter le disponible à la période suivante</label>
 <p class="small">Suivi par période : ces montants ne sont pas encore synchronisés avec les tickets ni le budget.</p>
 <div id="foodPeriods"></div>
 <details><summary>Financement, collecte et paiements</summary>
 <p class="small">Indiquez les fonds prévus, la somme reçue et le moyen de paiement. La colonne « Payé » est réservée aux achats sans ticket intégré.</p>
 <div id="funds"></div><button type="button" class="soft" id="moreFunds">+ Financement</button><p id="fundSummary"></p>
 ${tickets.length ? '<b>Tickets déduits de l’enveloppe</b>' : '<small>Les tickets de ce mois seront déduits automatiquement.</small>'}
 ${tickets.map((t, i) => `<label class="box"><input class="spentTicket" type="checkbox" value="${i}" ${old?.excluded?.includes(t.docId || t.ref) ? '' : 'checked'}>${shortDate(t.date)} · ${esc(t.store)} · ${money(ticketSum(t.rows))}</label>`).join('')}
 </details></section>`
}
function fundingEditor(old: Basket | undefined, update: () => void) {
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
    const limit = cents($('#groceries').elements.limit.value)
    const spent = grocerySpent(tickets, { excluded, funding })
    const remain = limit - spent
    $('#availableFood').textContent = money(remain)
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
    return { limit, funding, third, spent, excluded }
  }
}

function receiptLines(rows: Article[]) {
  return rows
    .map(receiptQuantity)
    .map(
      ([n, q, p, d]) =>
        `<div class="line"><span class="grow"><b>${esc(n)}</b><small>${q} × ${money(p)}${d ? ' − ' + money(d) : ''}</small></span><b>${money(q * p - d)}</b></div>`,
    )
    .join('')
}

export { basket, monthTickets, ticketBook }
