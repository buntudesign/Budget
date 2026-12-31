import type { Entry } from '../domain/budget.js'
import type { Row, Part } from '../domain/model.js'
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
import { cents, label, money, uid } from '../core/format.js'
import { change } from '../ui/changes.js'
import { monthLine } from '../core/transactions.js'

function compose(card: Entry) {
  const all = rawItems(state.data, state.month)
  const chosen = new Set(card.composed ? state.data.cards?.[state.month]?.ids || [] : [])
  let extras: () => Part[]
  const weight = (e: Row) =>
    chosen.has(e.id)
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
    `<div class="choice"><label class="box"><input type="checkbox" name="use${i}" ${chosen.has(e.id) ? 'checked' : ''}><span>${esc(e.name)}<small>${e.kind === 'detail' ? 'Détail' : 'Dépense séparée si décochée'}</small></span></label><input aria-label="Montant en euros de ${esc(e.name)}" name="price${i}" inputmode="decimal" value="${e.value / 100}" ${e.actual != null ? 'readonly' : ''}></div>`
  modal(
    'American Express',
    `<div class="full amexPanel">
 <div class="tip"><div class="pair"><b>${label(state.month)}</b><strong id="sum"></strong></div><small>Prévu actuel · ${money(card.plan)}${card.actual != null ? ' · Déjà prélevé ' + money(card.actual) : ''}</small></div>
 <p>Cochez les achats de ce relevé. Ils seront comptés une seule fois dans le prélèvement Amex. Les montants modifiés restent propres à ce mois.</p>
 <input id="findBill" type="search" placeholder="Rechercher un abonnement, un train…" aria-label="Filtrer les dépenses">
 <div class="choices">${choices.map(line).join('')}</div>
 ${splitMarkup('Ajouter des achats à ce relevé')}
 ${!state.trial && card.actual != null ? '<label class="box"><input type="checkbox" name="align">Remplacer aussi le montant réel par ce total</label>' : ''}
 <p>${btn('carryCard', 'Reporter la carte enregistrée sur ' + label(shift(state.month, 1)), 'ArrowRight', 'soft')}</p>
 <p class="small">Les dépenses déjà pointées séparément sont exclues. Pour les intégrer, annulez leur pointage dans le journal.</p>
 ${card.newCard ? '' : btn('manual:' + index, 'Modifier le prélèvement', 'Pencil', 'link')}
 ${card.composed ? '<button type="button" class="link" id="unlink">Revenir au montant manuel</button>' : ''}
 </div>`,
    (x) => {
      const selected = choices.filter((_e, i) => x['use' + i])
      const extra = extras()
      if (extra.some((p) => !p.name)) return alert('Indiquez un libellé par achat.')
      if (!selected.length && !extra.length && !confirm('Prévoir un prélèvement de 0 € ce mois-ci ?')) return
      if (
        x.forward &&
        !confirm(
          'Enregistrer cette composition et remplacer le prévu Amex de ' +
            label(shift(state.month, 1)) +
            ' par ' +
            $('#sum').textContent +
            ' avec les mêmes achats ?',
        )
      )
        return
      change(
        'Composition Amex · ' +
          label(state.month) +
          ' · ' +
          $('#sum').textContent +
          (x.forward ? ' et report sur ' + label(shift(state.month, 1)) : ''),
        (d) => {
          if (card.newCard) {
            const { newCard, ...newEntry } = card
            d.entries.push(oneMonth(newEntry, state.month))
          }
          const ids = selected.map((e) => e.id)
          choices.forEach((e, i) => {
            if (!x['use' + i]) return
            const plan = cents(x['price' + i])
            if (plan !== e.value) d.entries.push(monthLine(e, { plan }))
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
  if (card.newCard) offerReport()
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
      change('Retour au montant manuel Amex · ' + label(state.month), (d) => delete d.cards?.[state.month])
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
    'Cartes déjeuner',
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
