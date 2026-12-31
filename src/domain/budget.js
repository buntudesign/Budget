// All amounts are integer cents. Periods are local calendar months.
const monthOK = (m) => typeof m === 'string' && /^(19|20|21)\d\d-(0[1-9]|1[012])$/.test(m)
function shift(m, n) {
  const [y, k] = m.split('-').map(Number),
    i = k - 1 + n
  return y + Math.floor(i / 12) + '-' + String((((i % 12) + 12) % 12) + 1).padStart(2, '0')
}
function distance(a, b) {
  return (+b.slice(0, 4) - a.slice(0, 4)) * 12 + (+b.slice(5) - a.slice(5))
}
const isCard = (e) => e.kind === 'expense' && /american[ -]*express|\bamex\b/i.test(e.name)
function rawItems(db, m) {
  const found = new Map()
  for (const e of db.entries) {
    const n = distance(e.start, m)
    if (n < 0 || (e.end && m > e.end) || n % (e.step || 1)) continue
    found.set(e.id, e)
  }
  return [...found.values()].filter((e) => !e.deleted).map((e) => ({ ...e, value: e.actual ?? e.plan }))
}
function items(db, m) {
  const all = rawItems(db, m),
    bundle = db.cards?.[m]
  const card = bundle && all.find((e) => e.id === bundle.id && isCard(e))
  if (card) {
    const picked = new Set(bundle.ids)
    card.plan = 0
    for (const e of all)
      if (picked.has(e.id) && !isCard(e) && ['expense', 'detail'].includes(e.kind)) {
        card.plan += e.value
        e.included = true
        e.kind = 'detail'
      }
    card.value = card.actual ?? card.plan
    card.composed = true
  }
  return all
}
function totals(db, m) {
  const rows = items(db, m)
  let income = 0,
    expense = 0,
    expected = 0,
    paid = 0
  const groups = new Map(),
    flex = new Map()
  for (const e of rows) {
    if (e.kind === 'detail' || e.kind === 'transfer') continue
    const sign = e.kind === 'income' ? 1 : -1
    expected += sign * e.plan
    paid += sign * (e.actual ?? 0)
    if (sign === 1) income += e.value
    else {
      expense += e.value
      groups.set(e.cat, (groups.get(e.cat) || 0) + e.value)
      if (e.flex && e.actual == null) flex.set(e.cat, (flex.get(e.cat) || 0) + e.value)
    }
  }
  return { rows, income, expense, balance: income - expense, expected, paid, groups, flex }
}
// A recurring change stops at the next scheduled rate. Actual payments stay local.
function revise(db, old, entry, m, scope) {
  if (!old && scope === 'future') {
    db.entries.push({ ...entry, actual: null })
    if (entry.actual != null) db.entries.push(oneMonth(entry, m, { actual: entry.actual }))
    return
  }
  if (scope === 'future') {
    const next = db.entries
      .filter((e) => e.id === old.id && e.start > m && !e.single)
      .sort((a, b) => a.start.localeCompare(b.start))[0]
    if (next && (!entry.end || entry.end >= next.start)) entry.end = shift(next.start, -1)
    const exceptions = []
    db.entries = db.entries.filter((e) => {
      if (e.id !== old.id) return true
      if (e.start < m) {
        if (!e.end || e.end >= m) e.end = shift(m, -1)
        return true
      }
      if (e.start > m && e.single) {
        exceptions.push(e)
        return false
      }
      return e.start > m
    })
    db.entries.push({ ...entry, actual: null }, ...exceptions)
    if (entry.actual != null) db.entries.push({ ...entry, end: m, single: true })
  } else db.entries.push({ ...entry, end: m, single: true })
}
function partsTotal(parts) {
  return parts.reduce((s, p) => s + p.amount, 0)
}
function oneMonth(e, date, changes = {}) {
  const { value, included, composed, docId, pointOnly, ...base } = e
  return { ...base, start: date, end: date, step: 1, single: true, actual: null, ...changes }
}
// Project a copy first. Paid destination entries are never overwritten.
function carry(db, from, onlyCard = false) {
  const to = shift(from, 1)
  if (!monthOK(to)) throw Error('Mois suivant indisponible.')
  const source = rawItems(db, from),
    dest = rawItems(db, to),
    card = items(db, from).find(isCard)
  const bundle = card?.composed ? db.cards[from] : null,
    ids = new Set(bundle?.ids || [])
  const inBundle = (x) => x.id === card?.id || ids.has(x.id)
  if (onlyCard && !card) throw Error('Aucun prélèvement Amex.')
  const protectedCard = card && dest.some((x) => x.actual != null && inBundle(x))
  const result = { copied: 0, protected: 0, to, replaced: 0 }
  if (protectedCard && onlyCard)
    throw Error('Une ligne Amex est déjà pointée le mois suivant. Son montant réel est conservé.')
  if (card && !protectedCard) {
    db.cards ??= {}
    if (bundle) db.cards[to] = structuredClone(bundle)
    else delete db.cards[to]
  }
  for (const x of source) {
    if (onlyCard && !inBundle(x)) continue
    if (x.autoLoan) {
      result.protected++
      continue
    }
    const other = dest.find((y) => y.id === x.id)
    if (other?.actual != null || (protectedCard && inBundle(x))) {
      result.protected++
      continue
    }
    const plan = onlyCard && x.id === card.id ? card.value : ids.has(x.id) ? x.value : x.plan
    if (other && (other.plan !== plan || other.name !== x.name)) result.replaced++
    db.entries.push(oneMonth(x, to, { plan }))
    result.copied++
  }
  if (onlyCard && bundle) {
    const next = items(db, to).find((e) => e.id === card.id)
    if (next?.plan !== card.value)
      throw Error(
        'Le débit réel et la somme des subdivisions diffèrent. Ajustez la composition avant le report.',
      )
  }
  if (!onlyCard && db.baskets?.[from] && !db.baskets[to]) {
    const basket = structuredClone(db.baskets[from])
    basket.excluded = []
    basket.spent = 0
    for (const f of basket.funding || []) {
      f.collected = 0
      f.paid = 0
    }
    db.baskets[to] = basket
  }
  return result
}

function isMealCard(e) {
  return (
    e.kind === 'income' && (e.meal || /carte.*d[eé]jeuner|ticket.*restaurant|titre.*restaurant/i.test(e.name))
  )
}
function mealCard(db, date) {
  const cards = rawItems(db, date).filter(isMealCard)
  return cards.find((t) => t.meal) || cards[0]
}

export {
  carry,
  distance,
  isCard,
  isMealCard,
  items,
  mealCard,
  monthOK,
  oneMonth,
  partsTotal,
  rawItems,
  revise,
  shift,
  totals,
}
