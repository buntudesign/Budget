import { suggestions } from '../domain/categories.js'
import type { Entry } from '../domain/budget.js'
import type { Row, Part, Summary } from '../domain/model.js'
import { monthLine } from '../core/transactions.js'
import { state } from '../core/state.js'
import {
  $,
  amount,
  dialog,
  btn,
  categories,
  esc,
  field,
  icon,
  modal,
  opt,
  options,
  pict,
  select,
  splitMarkup,
  typeOptions,
  types,
  wireSplit,
} from '../ui/components.js'
import { cents, euros, label, money, uid } from '../core/format.js'
import { managedFood, carry, isCard, rawItems, revise, shift, totals } from '../domain/budget.js'
import { change } from '../ui/changes.js'
import { validate } from '../domain/validation.js'
import { go } from '../ui/navigation.js'

function list(entries: Row[]) {
  return (
    entries
      .map(
        (e) =>
          `<div class="point"><button class="line"  data-do="edit:${state.rows.indexOf(e)}"><span class="badge" style="${e.flex ? 'background:#fff0dc;color:#a45a1c' : ''}">${icon(pict(e), 20)}</span><span class="grow"><b>${esc(e.name)}</b><small>${esc(e.cat)}${e.parts?.length ? ' · ' + e.parts.length + ' subdivisions' : ''}${e.day ? ' · le ' + e.day : ''}${e.account ? ' · ' + esc(e.account) : ''}${e.destination ? ' → ' + esc(e.destination) : ''}</small></span><span class="end"><b class="${e.kind === 'income' ? 'pos' : ''}">${e.kind === 'income' ? '+ ' : e.kind === 'expense' ? '− ' : ''}${money(e.value)}</b><small>${managedFood(state.data, state.month, e.id) ? 'Géré dans Courses' : e.included ? 'Débit différé' : ['detail', 'transfer'].includes(e.kind) ? types[e.kind] : e.actual != null ? 'Réel ✓' : isCard(e) ? 'Composer' : 'Prévu'}</small></span></button>${!state.trial && !managedFood(state.data, state.month, e.id) && ['income', 'expense'].includes(e.kind) ? btn('tick:' + state.rows.indexOf(e), '', 'Check', e.actual == null ? 'tick' : 'tick paid', (e.actual == null ? 'Pointer ' : 'Annuler le pointage de ') + e.name + ' · ' + money(e.value)) : ''}</div>`,
      )
      .join('') || '<div class="empty">Aucune opération à afficher.</div>'
  )
}
function filtered() {
  return list(
    state.rows.filter(
      (e) =>
        (!state.cat || state.cat === e.cat) &&
        (!state.kind || state.kind === e.kind) &&
        [e.name, e.cat, e.account, e.destination]
          .join(' ')
          .toLowerCase()
          .includes(state.search.toLowerCase()),
    ),
  )
}
function journal(t: Summary) {
  return `<section class="card"><div class="pair"><h2>Opérations du mois</h2><b>${money(t.balance)}</b></div><p class="small">Solde prévu · ${money(t.expected)} &nbsp; / &nbsp; Réalisé · ${money(t.paid)} &nbsp; / &nbsp; Reste estimé · ${money(t.balance)}</p>
 <div class="row journalTools">${btn('carry', 'Reporter le mois', 'ArrowRight', 'soft')}${btn('allocate', 'Affecter le reste', '', 'soft')}</div>
 <div class="filters"><input type="search" aria-label="Recherche" id="search" placeholder="Rechercher une facture…" value="${esc(state.search)}"><select id="kind" aria-label="Type"><option value="">Tous les types</option>${typeOptions(state.kind)}</select><select id="cat" aria-label="Catégorie"><option value="">Toutes les catégories</option>${options(categories(), state.cat)}</select></div>
 <div id="results">${filtered()}</div></section>`
}
function historyView() {
  return `<section class="card"><h2>Historique des modifications</h2><p class="small">Toutes les modifications de ce budget sur cet appareil, de la plus récente à la plus ancienne.</p>${state.data.log.map((h) => `<div class="line"><span class="badge">${icon('History')}</span><div class="grow">${esc(h.text)}<small>${esc(new Date(h.date).toLocaleString('fr-FR'))}</small></div></div>`).join('') || '<div class="empty">Chaque ajout ou correction sera consigné ici.</div>'}</section>`
}
function accountFields(e?: Row) {
  const names = state.data.accounts?.map((a) => a.name) ?? []
  const picker = (key: string, title: string, value = '') =>
    names.length
      ? select(
          key,
          title,
          '<option value="">À affecter</option>' +
            options([...new Set([...names, ...(value ? [value] : [])])], value),
        )
      : field(key, title, value, 'maxlength="65"')
  return (
    picker('account', 'Compte ou carte', e?.account) +
    `<div id="targetAccount">${picker('destination', 'Compte destinataire', e?.destination)}</div>`
  )
}
function edit(e?: Row, index?: number) {
  const starter = index == null ? undefined : suggestions[index]
  let readParts: (() => Part[]) | undefined
  const original =
    e &&
    state.data.entries.findLast(
      (t) => t.id === e.id && !t.single && t.start <= state.month && (!t.end || t.end >= state.month),
    )
  const base = original || e,
    one = !base || base.end === base.start
  const scope = select(
    'scope',
    'Appliquer la modification',
    opt('one', 'Ce mois uniquement', e ? 'one' : 'future') +
      opt('future', 'Ce mois et les suivants', e ? 'one' : 'future'),
    'full',
  )
  modal(
    (e ? 'Modifier' : 'Ajouter') + ' · ' + label(state.month),
    `
 ${field('name', 'Libellé', e?.name ?? starter?.name, 'required maxlength="90" placeholder="Ex. Assurance auto"', 'full')}
 ${select('kind', 'Type', typeOptions(e?.kind || (starter ? (starter.section === 0 ? 'income' : 'expense') : state.kind) || 'expense'))}
 ${field('cat', 'Catégorie', e?.cat || starter?.cat || state.cat, 'required maxlength="70" list="cats" placeholder="Choisir ou saisir"')}<datalist id="cats">${options(categories())}</datalist>
 ${amount('plan', 'Prévu', e?.plan)}${state.trial ? '<input type="hidden" name="actual" value=""><small>Simulation uniquement · aucun paiement réel</small>' : amount('actual', 'Réel ce mois', e?.actual, false)}
 ${e?.composed ? '' : splitMarkup('Subdiviser le montant (facultatif)')}
 <small class="full">Le réel remplace le prévu pour ce mois seul. Un zéro annule la somme. Les détails inclus et virements internes sont hors total.</small>
 ${scope}<div class="fields full" id="cycle">${select('step', 'Fréquence', [1, 2, 3, 6, 12].map((i) => opt(i, i === 1 ? 'Mensuelle' : 'Tous les ' + i + ' mois', base?.step || 1)).join(''))}
 ${field('end', 'Fin incluse', one ? '' : base.end, 'type="month" min="' + state.month + '" max="2199-12"')}</div>
 ${field('day', 'Jour du paiement', e?.day || '', 'type="number" min="1" max="31"')}${accountFields(e)}
 <label class="box full"><input type="checkbox" name="flex" ${e?.flex ? 'checked' : ''}>Dépense ajustable pour mes projets</label>
 ${field('note', 'Note', e?.note, 'maxlength="180"', 'full')}`,
    (x) => {
      if (!x.name.trim() || !x.cat.trim()) return alert('Indiquez le libellé et la catégorie.')
      if (
        x.cat.trim() === 'Courses' &&
        x.kind === 'expense' &&
        managedFood(state.data, state.month) &&
        e?.cat !== 'Courses'
      )
        return alert('Le montant du mois est géré dans Courses. Ouvrez l’enveloppe pour le modifier.')
      if (
        x.kind === 'transfer' &&
        state.data.accounts?.length &&
        (!x.account || !x.destination || x.account === x.destination)
      )
        return alert('Choisissez deux comptes différents pour ce virement.')
      const parts = readParts?.() || []
      if (parts.some((p) => !p.name)) return alert('Indiquez le nom des subdivisions.')
      const entry: Entry = {
        parts,
        ...(e
          ? { prepay: e.prepay, autoLoan: e.autoLoan, meal: e.meal, allocation: e.allocation, docId: e.docId }
          : {}),
        id: e?.id || uid(),
        name: x.name.trim(),
        cat: x.cat.trim(),
        account: x.account.trim(),
        destination: x.kind === 'transfer' ? x.destination?.trim() || undefined : undefined,
        note: x.note,
        kind: x.kind,
        flex: !!x.flex,
        day: +x.day,
        plan: e?.composed
          ? rawItems(state.data, state.month).find((a) => a.id === e.id)!.plan
          : cents(x.plan),
        actual: x.actual === '' ? null : cents(x.actual),
        step: x.scope === 'one' ? 1 : +x.step,
        start: state.month,
        end: x.scope === 'one' ? state.month : x.end || null,
      }
      change(
        (e ? 'Modification' : 'Ajout') +
          ' · ' +
          label(state.month) +
          ' · ' +
          entry.name +
          ' · ' +
          (e ? money(e.value) + ' → ' : '') +
          money(entry.actual ?? entry.plan) +
          (x.scope === 'future' ? ' · série' : ''),
        (d) => revise(d, e, entry, state.month, x.scope),
      )
    },
    e ? btn('remove:' + state.rows.indexOf(e), 'Retirer', 'Trash2', 'danger') : '',
  )
  const form = $('form')
  const target = document.querySelector<HTMLElement>('#targetAccount')
  if (target && form.elements.kind) {
    const show = () => {
      target.hidden = form.elements.kind.value !== 'transfer'
    }
    form.elements.kind.onchange = show
    show()
  }
  if (!e?.composed)
    readParts = wireSplit(e?.parts || [], (parts, total) => {
      form.elements.plan.readOnly = !!parts.length
      if (parts.length) form.elements.plan.value = Number.isSafeInteger(total) ? euros(total) : ''
    })
  if (e?.autoLoan || e?.prepay || e?.composed) {
    if (e.composed) form.elements.plan.readOnly = true
    form.elements.scope.value = 'one'
    form.elements.scope.options[1]!.disabled = true
  }
  const sync = () => {
    let single = form.elements.scope.value === 'one'
    $('#cycle').style.display = single ? 'none' : 'grid'
    form.elements.end.disabled = single
  }
  form.elements.scope.onchange = sync
  sync()
}

async function point(e: Row, button: HTMLButtonElement) {
  if (state.saving || !e) return
  if (
    e.actual != null &&
    e.actual !== e.plan &&
    !confirm('Retirer le montant réel de ' + money(e.actual) + ' et revenir au prévu ?')
  )
    return

  button.disabled = true
  const original = rawItems(state.data, state.month).find((a) => a.id === e.id)
  const actual = e.actual == null ? e.plan : null
  try {
    await change(
      (actual == null ? 'Pointage annulé' : 'Pointé') +
        ' · ' +
        e.name +
        ' · ' +
        money(e.value) +
        ' · ' +
        label(state.month),
      (d) => {
        d.entries = d.entries.filter((t) => !(t.pointOnly && t.id === e.id && t.start === state.month))
        d.entries.push(monthLine(original!, { actual, pointOnly: true }))
      },
    )
  } finally {
    button.disabled = false
  }
}
function reportMonth(onlyCard: boolean) {
  const to = shift(state.month, 1),
    draft = structuredClone(state.data)
  let summary
  try {
    summary = carry(draft, state.month, onlyCard)
    validate(draft)
  } catch (e) {
    return alert(e instanceof Error ? e.message : 'Erreur')
  }
  const after = totals(draft, to),
    before = totals(state.data, to),
    card = after.rows.find(isCard)
  modal(
    onlyCard ? 'Reporter le débit différé' : 'Reporter le mois',
    `<div class="full"><b>${label(state.month)} → ${label(to)}</b>
 <p>${summary.copied} lignes prévues · ${summary.replaced} montants ou libellés remplacés · ${summary.protected} lignes protégées.</p>
 ${
   onlyCard
     ? `<h3>Carte à débit différé · ${money(card!.plan)}</h3>${after.rows
         .filter((x) => x.included)
         .map((e) => `<div class="pair"><span>${esc(e.name)}</span><b>${money(e.value)}</b></div>`)
         .join('')}`
     : ''
 }
 <p>Reste de ${label(to)} · ${money(before.balance)} → <b>${money(after.balance)}</b></p>
 <small>Les prévisions correspondantes sont remplacées. Les lignes déjà pointées, les échéanciers automatiques et les autres lignes du mois suivant sont conservés. Les paiements, justificatifs et soldes ne sont pas copiés.</small></div>`,
    async () => {
      if (
        await change(
          'Report · ' + label(state.month) + ' → ' + label(to),
          (d) => carry(d, state.month, onlyCard),
          to,
        )
      )
        go(1)
    },
    '',
    'Confirmer le report',
  )
}

function removeEntry(entry: Row) {
  modal(
    'Retirer cette opération',
    select(
      'scope',
      esc(entry.name),
      '<option value="one">Ce mois uniquement</option><option value="future">Arrêter la série à partir de ce mois</option>',
      'full',
    ),
    (x) => {
      change('Retrait · ' + entry.name + ' · ' + label(state.month) + ' · ' + money(entry.value), (d) => {
        if (x.scope === 'future')
          d.entries = d.entries.filter(
            (t) => t.id !== entry.id || t.start < state.month || (t.actual != null && t.start > state.month),
          )
        if (x.scope === 'future') {
          for (const t of d.entries)
            if (t.id === entry.id && t.start < state.month && (!t.end || t.end >= state.month))
              t.end = shift(state.month, -1)
        } else
          d.entries.push({
            ...entry,
            start: state.month,
            step: 1,
            end: state.month,
            actual: null,
            deleted: true,
            single: true,
          })
      })
    },
    '',
    'Confirmer le retrait',
  )
}

export { edit, filtered, historyView, journal, list, point, removeEntry, reportMonth }

export function assign(e: Row) {
  const transfer = e.kind === 'transfer'
  modal(
    esc(e.name),
    accountFields(e) +
      '<small class="full">Affectation pour ' +
      label(state.month) +
      ' uniquement. Pour modifier une série, ouvrez le journal.</small>',
    (x) => {
      if (transfer && (!x.account || !x.destination || x.account === x.destination))
        return alert('Choisissez deux comptes différents.')
      return change('Affectation · ' + e.name, (d) => {
        const raw = rawItems(d, state.month).find((r) => r.id === e.id)!
        d.entries.push(
          monthLine(raw, { account: x.account, destination: transfer ? x.destination : undefined }),
        )
      })
    },
  )
  dialog.querySelector<HTMLElement>('#targetAccount')!.hidden = !transfer
}
