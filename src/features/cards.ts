import type { Entry } from '../domain/budget.js'
import type { Row, Part, Operation } from '../domain/model.js'
import {
  carry,
  isCard,
  items,
  mealCard,
  oneMonth,
  partsTotal,
  managedFood,
  rawItems,
  revise,
  shift,
} from '../domain/budget.js'
import { state } from '../core/state.js'
import { $, btn, dialog, esc, modal, opt, select, splitMarkup, wireSplit } from '../ui/components.js'
import { cents, label, money, uid, plain } from '../core/format.js'
import { change } from '../ui/changes.js'
import { monthLine } from '../core/transactions.js'

interface StatementReview {
  ops: Operation[]
  docId: string
  name: string
  done: (saved?: boolean) => boolean
  text: string
}
function compose(
  card: Entry = state.rows.find(isCard) ?? {
    id: uid(),
    kind: 'expense',
    cat: 'Carte à débit différé',
    name: 'Carte à débit différé',
    plan: 0,
    start: state.month,
    newCard: true,
  },
  statement?: StatementReview,
) {
  const all = rawItems(state.data, state.month)
  const chosen = new Set(card.composed ? state.data.cards?.[state.month]?.ids || [] : [])
  const previous = items(state.data, shift(state.month, -1)).filter((e) => e.included)
  const key = (name: string) =>
    plain(name)
      .replace(/[^a-z0-9]+/g, ' ')
      .trim()
  const incoming = new Map<string, Operation>()
  const suggested = new Set<string>()
  if (!statement) {
    for (const prior of previous) {
      if (!prior.cardMonthly || all.some((e) => e.id === prior.id || key(e.name) === key(prior.name)))
        continue
      const id = uid()
      suggested.add(id)
      all.push({
        id,
        start: state.month,
        name: prior.name,
        cat: prior.cat,
        kind: 'detail',
        plan: prior.value,
        value: prior.value,
        cardMonthly: true,
      })
    }
  }
  const duplicates = new Set<string>()
  for (const op of statement?.ops ?? []) {
    const id = uid()
    const duplicate = all.some(
      (e) =>
        key(e.name) === key(op.name) &&
        e.value === op.value &&
        (!e.purchaseDate || e.purchaseDate === op.date),
    )
    if (duplicate) duplicates.add(id)
    if (!duplicate && !op.unknown && op.kind === 'expense') chosen.add(id)
    incoming.set(id, op)
    all.push({
      id,
      name: op.name,
      kind: 'detail',
      plan: op.value,
      value: op.value,
      cat: op.cat,
      purchaseDate: op.date,
      start: state.month,
      docId: statement!.docId,
    })
  }
  const recurring = (e: Row) =>
    e.cardMonthly ??
    (previous.some((x) => key(x.name) === key(e.name) && x.cardMonthly !== false) ||
      /abonnement|streaming|netflix|spotify|deezer|icloud|disney\+|youtube premium/i.test(
        e.cat + ' ' + e.name,
      ))
  let extras: () => Part[]
  const weight = (e: Row) =>
    incoming.has(e.id)
      ? -1
      : chosen.has(e.id)
        ? 0
        : e.kind === 'detail' || /abonn|logiciel|stream|train|cloud/i.test(e.cat + ' ' + e.name)
          ? 1
          : 2
  const choices = all
    .filter(
      (e) =>
        !isCard(e) &&
        (e.kind === 'detail' ||
          (e.kind === 'expense' &&
            !managedFood(state.data, state.month, e.id) &&
            e.actual == null &&
            !e.prepay &&
            !e.autoLoan &&
            !e.allocation)),
    )
    .sort((a, b) => weight(a) - weight(b))
  const index = state.rows.findIndex((row) => row.id === card.id)
  const line = (e: Row, i: number) =>
    `<div class="choice"><label class="box"><input type="checkbox" name="use${i}" ${chosen.has(e.id) ? 'checked' : ''}><span>${esc(e.name)}<small>${e.purchaseDate ? esc(e.purchaseDate.split('-').reverse().join('/')) + ' · ' : ''}${suggested.has(e.id) ? 'Mensuelle du mois précédent' : duplicates.has(e.id) ? 'Doublon possible' : incoming.get(e.id)?.unknown || incoming.get(e.id)?.kind === 'income' ? 'Avoir ou sens à vérifier' : incoming.has(e.id) ? 'Relevé' : e.kind === 'detail' ? 'Détail' : 'Dépense séparée si décochée'}</small></span></label><input aria-label="Montant en euros de ${esc(e.name)}" name="price${i}" inputmode="decimal" value="${e.value / 100}" ${e.actual != null ? 'readonly' : ''}><label class="box monthlyChoice"><input name="monthly${i}" type="checkbox" ${recurring(e) ? 'checked' : ''}>Mensuelle</label></div>`
  modal(
    'Carte à débit différé',
    `<div class="full amexPanel">
 <div class="tip"><div class="pair"><b>${label(state.month)}</b><strong id="sum"></strong></div><small>Prévu actuel · ${money(card.plan)}${card.actual != null ? ' · Déjà prélevé ' + money(card.actual) : ''}</small></div>
 ${statement ? `${incoming.size ? '' : '<p class="neg">Aucun achat reconnu. Vérifiez le relevé ou ajoutez les achats à la main.</p>'}<p><b>${esc(statement.name)}</b> · ${incoming.size} ligne(s) détectée(s)</p><details><summary>Vérifier le relevé</summary><pre class="sourceText">${esc(statement.text.slice(0, 40000))}</pre></details><p class="small">Vérifiez les lignes et le total. Les avoirs et paiements ne sont pas déduits automatiquement. Le mois choisi est celui du prélèvement.</p>` : ''}
 <p>Cochez les achats de ce relevé. Ils seront comptés une seule fois dans le débit différé. Les montants modifiés restent propres à ce mois.</p>
 <p class="small">Vérifiez les suggestions « Mensuelle » selon le relevé précédent ou le libellé. Seuls les achats cochés composent le débit de ce mois.</p>
 ${suggested.size ? `<p class="small">${suggested.size} achat(s) mensuel(s) du mois précédent à reprendre. Vérifiez le montant proposé.</p>` : ''}
 <div class="pair"><button type="button" class="soft" id="monthlyOnly">Garder uniquement les dépenses mensuelles</button><button type="button" class="link" id="restoreSelection">Rétablir la sélection</button></div>
 <input id="findBill"  type="search" placeholder="Rechercher un abonnement, un train…" aria-label="Filtrer les dépenses">
 <div class="choices">${choices.map(line).join('')}</div>
 ${splitMarkup('Ajouter des achats à ce relevé')}
 ${!state.trial && card.actual != null ? '<label class="box"><input type="checkbox" name="align">Remplacer aussi le montant réel par ce total</label>' : ''}
 <p>${btn('carryCard', 'Reporter la carte enregistrée sur ' + label(shift(state.month, 1)), 'ArrowRight', 'soft')}</p>
 <p class="small">Les dépenses déjà pointées séparément sont exclues. Pour les intégrer, annulez leur pointage dans le journal.</p>
 ${card.newCard ? '' : btn('manual:' + index, 'Modifier le prélèvement', 'Pencil', 'link')}
 ${card.composed ? '<button type="button" class="link" id="unlink">Revenir au montant manuel</button>' : ''}
 </div>`,
    async (x) => {
      const selected = choices.filter((_e, i) => x['use' + i])
      const extra = extras()
      if (extra.some((p) => !p.name)) return alert('Indiquez un libellé par achat.')
      if (!selected.length && !extra.length && !confirm('Prévoir un prélèvement de 0 € ce mois-ci ?')) return
      if (
        x.forward &&
        !confirm(
          'Enregistrer cette composition et remplacer le débit prévu de ' +
            label(shift(state.month, 1)) +
            ' par ' +
            $('#sum').textContent +
            ' avec les mêmes achats ?',
        )
      )
        return
      if (statement && !selected.some((e) => incoming.has(e.id)) && !extra.length)
        return alert('Sélectionnez un achat du relevé ou ajoutez une ligne.')
      if (
        statement &&
        !card.composed &&
        card.plan &&
        !confirm('Remplacer le montant prévu par le total des achats sélectionnés ?')
      )
        return
      const saved = await change(
        'Composition carte · ' +
          label(state.month) +
          ' · ' +
          $('#sum').textContent +
          (x.forward ? ' et report sur ' + label(shift(state.month, 1)) : ''),
        (d) => {
          if (statement && d.entries.some((e) => e.docId === statement.docId))
            throw Error('Ce relevé est déjà intégré.')
          if (card.newCard) {
            const { newCard, ...newEntry } = card
            d.entries.push(oneMonth(newEntry, state.month))
          }
          const ids = selected.map((e) => e.id)
          choices.forEach((e, i) => {
            if (!x['use' + i]) return
            const plan = cents(x['price' + i])
            const cardMonthly = x['monthly' + i]
              ? true
              : recurring(e) || e.cardMonthly === false
                ? false
                : undefined
            if (
              suggested.has(e.id) ||
              incoming.has(e.id) ||
              plan !== e.value ||
              cardMonthly !== e.cardMonthly
            )
              d.entries.push(monthLine(e, { plan, cardMonthly }))
          })
          for (const part of extra) {
            const id = uid()
            ids.push(id)
            d.entries.push(
              monthLine(
                {
                  id,
                  name: part.name,
                  kind: 'detail',
                  cat: part.cat || 'Carte à débit différé',
                  plan: part.amount,
                  actual: null,
                  flex: false,
                },
                {},
              ),
            )
          }
          d.cards ??= {}
          d.cards[state.month] = { id: card.id, ids }
          if (x.align)
            d.entries.push(
              monthLine(
                all.find((e) => e.id === card.id)!,
                { actual: items(d, state.month).find((t) => t.id === card.id)!.plan },
              ),
            )
          if (x.forward) carry(d, state.month, true)
        },
        x.forward ? shift(state.month, 1) : state.month,
      )
      if (saved) statement?.done(true)
    },
    '<label class="box"><input type="checkbox" name="forward">Reporter aussi sur ' +
      label(shift(state.month, 1)) +
      '</label>',
    'Valider le total',
  )
  const f = dialog.querySelector('form')!,
    fields = f.elements as HTMLFormControlsCollection & { forward: HTMLInputElement }
  function update() {
    let sum = partsTotal(extras?.() || [])
    choices.forEach((_e, i) => {
      const price = fields.namedItem('price' + i) as HTMLInputElement
      price.disabled = !(fields.namedItem('use' + i) as HTMLInputElement).checked
      price.required = !price.disabled
      price.pattern = '[0-9]{1,9}([,.][0-9]{1,2})?'
      if (!price.disabled) sum += cents(price.value)
    })
    $('#sum').textContent = Number.isFinite(sum) ? money(sum) : 'À vérifier'
    $('#sum').title = 'Total des lignes sélectionnées'
  }
  extras = wireSplit([], update)
  f.oninput = update
  const carryButton = f.querySelector<HTMLButtonElement>('[data-do=carryCard]')!
  const offerReport = () => {
    carryButton.hidden = true
    fields.forward.closest('label')!.hidden = false
  }
  fields.forward.closest('label')!.hidden = true
  if (card.newCard || statement) offerReport()
  const pick = (only: boolean) => {
    choices.forEach((e, i) => {
      const use = fields.namedItem('use' + i) as HTMLInputElement
      const monthly = fields.namedItem('monthly' + i) as HTMLInputElement
      use.checked = only
        ? monthly.checked && (chosen.has(e.id) || suggested.has(e.id) || use.checked)
        : chosen.has(e.id)
    })
    update()
    offerReport()
  }
  $('#monthlyOnly').onclick = () => pick(true)
  $('#restoreSelection').onclick = () => pick(false)
  update()
  f.addEventListener('input', (e) => {
    if ((e.target as HTMLInputElement).id !== 'findBill') offerReport()
  })
  $('#plusPart').addEventListener('click', offerReport)
  f.addEventListener(
    'invalid',
    (e) => {
      if ((e.target as HTMLInputElement).closest('.choice')) {
        $('#findBill').value = ''
        ;(e.target as HTMLInputElement).closest<HTMLElement>('.choice')!.hidden = false
      }
    },
    true,
  )
  $('#findBill').oninput = (e) =>
    dialog
      .querySelectorAll<HTMLElement>('.choice')
      .forEach(
        (el, i) =>
          (el.hidden = !choices[i]!.name.toLowerCase().includes(
            (e.target as HTMLInputElement).value.toLowerCase(),
          )),
      )
  if (card.composed)
    $('#unlink').onclick = () =>
      change(
        'Retour au montant manuel de la carte · ' + label(state.month),
        (d) => delete d.cards?.[state.month],
      )
}
function lunch() {
  const e = mealCard(state.data, state.month)
  const initial = e?.parts?.length
    ? e.parts
    : [
        { name: 'Carte 1', amount: e?.plan || 0 },
        { name: 'Carte 2', amount: 0 },
      ]
  let get: () => Part[]
  modal(
    'Carte déjeuner',
    `<p class="full">${label(state.month)} · ${e ? 'Crédit actuel ' + money(e.plan) : 'Nouvelle ligne de revenus'}<br>Indiquez le titulaire et le montant de chaque carte. La somme sera comptée une seule fois.${e?.actual != null ? ' Le réel est conservé.' : ''}</p>` +
      splitMarkup('Titulaires et crédits') +
      select(
        'scope',
        'Durée',
        opt('one', 'Ce mois uniquement', 'one') + opt('future', 'Ce mois et les suivants', 'one'),
        'full',
      ),
    (x) => {
      const parts = get()
      if (!parts.length || parts.some((p) => !p.name)) return alert('Indiquez le titulaire de chaque carte.')
      const total = partsTotal(parts)
      if (
        e &&
        e.plan !== total &&
        !confirm('Remplacer ' + money(e.plan) + ' par ' + money(total) + ' de cartes déjeuner ?')
      )
        return
      const entry: Entry = {
        ...e,
        id: e?.id || uid(),
        name: e?.name || 'Carte déjeuner',
        cat: e?.cat || 'Revenus',
        kind: 'income',
        meal: true,
        parts,
        plan: total,
        start: state.month,
        step: 1,
        end: x.scope === 'one' ? state.month : null,
        actual: e?.actual ?? null,
      }
      delete entry.value
      delete entry.single
      delete entry.pointOnly
      change('Cartes déjeuner · ' + money(entry.plan), (d) => {
        revise(d, e, entry, state.month, x.scope)
        const basket = d.baskets?.[state.month]
        if (basket?.funding) {
          const others = basket.funding.filter((f) => f.method !== 'Carte déjeuner')
          const previous = basket.funding.filter((f) => f.method === 'Carte déjeuner')
          const updated = parts.map((p, i) => ({
            source: p.name,
            method: 'Carte déjeuner',
            planned: p.amount,
            collected: previous[i]?.collected || 0,
            paid: previous[i]?.paid || 0,
            external: false,
          }))
          basket.funding = [
            ...updated,
            ...previous.slice(parts.length).filter((f) => f.paid || f.collected),
            ...others,
          ]
        }
      })
    },
    e ? btn('manual:' + state.rows.findIndex((t) => t.id === e.id), 'Modifier la ligne', '', 'soft') : '',
  )
  get = wireSplit(initial, () => {})
}

export { compose, lunch }
