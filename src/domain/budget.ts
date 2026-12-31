import type { Basket, Part } from './model.js'
export interface Entry {
  id: string
  name: string
  cat: string
  kind: 'income' | 'expense' | 'detail' | 'transfer'
  start: string
  end?: string | null
  step?: number
  parts?: Part[]
  account?: string
  destination?: string
  note?: string
  day?: number
  allocation?: boolean
  newCard?: boolean
  plan: number
  actual?: number | null
  deleted?: boolean
  meal?: boolean
  flex?: boolean
  single?: boolean
  value?: number
  included?: boolean
  composed?: boolean
  cardMonthly?: boolean
  purchaseDate?: string
  docId?: string
  pointOnly?: boolean
  autoLoan?: string
  prepay?: string
}

export interface Ledger {
  entries: Entry[]
  cards?: Record<string, { id: string; ids: string[] }>
  baskets?: Record<string, Basket>
}
// All amounts are integer cents. Periods are local calendar months.
const monthOK = (m: unknown) => typeof m === 'string' && /^(19|20|21)\d\d-(0[1-9]|1[012])$/.test(m)
function shift(m: string, n: number) {
  const y = Number(m.slice(0, 4)),
    k = Number(m.slice(5)),
    i = k - 1 + n
  return y + Math.floor(i / 12) + '-' + String((((i % 12) + 12) % 12) + 1).padStart(2, '0')
}
function distance(a: string, b: string) {
  return (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(5) - +a.slice(5))
}
const isCard = (e: Entry) =>
  e.kind === 'expense' &&
  (/american[ -]*express|\bamex\b/i.test(e.name) ||
    /^carte (?:a |à |de )?d[eé]bit diff[eé]r[eé]$/i.test(e.name))
export function managedFood(db: Ledger, m: string, id?: string) {
  const b = db.baskets?.[m]
  return !!b?.linked && (id === undefined || id === b.id)
}
function rawItems(db: Ledger, m: string) {
  const found = new Map<string, Entry>()
  for (const e of db.entries) {
    const n = distance(e.start, m)
    if (n < 0 || (e.end && m > e.end) || n % (e.step || 1)) continue
    found.set(e.id, e)
  }
  return [...found.values()].filter((e) => !e.deleted).map((e) => ({ ...e, value: e.actual ?? e.plan }))
}
function items(db: Ledger, m: string) {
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
function totals(db: Ledger, m: string) {
  const rows = items(db, m)
  let income = 0,
    expense = 0,
    expected = 0,
    paid = 0
  const groups = new Map<string, number>(),
    flex = new Map<string, number>()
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
function revise(db: Ledger, old: Entry | null | undefined, entry: Entry, m: string, scope: 'one' | 'future') {
  if (!old && scope === 'future') {
    db.entries.push({ ...entry, actual: null })
    if (entry.actual != null) db.entries.push(oneMonth(entry, m, { actual: entry.actual }))
    return
  }
  if (old && scope === 'future') {
    const next = db.entries
      .filter((e) => e.id === old.id && e.start > m && !e.single)
      .sort((a, b) => a.start.localeCompare(b.start))[0]
    if (next && (!entry.end || entry.end >= next.start)) entry.end = shift(next.start, -1)
    const exceptions: Entry[] = []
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
function partsTotal(parts: { amount: number }[]) {
  return parts.reduce((s, p) => s + p.amount, 0)
}
function oneMonth(
  e: Omit<Entry, 'start' | 'plan'> & Partial<Pick<Entry, 'start' | 'plan'>>,
  date: string,
  changes: Partial<Entry> = {},
): Entry {
  const { value, included, composed, docId, pointOnly, ...base } = e
  return { plan: 0, ...base, start: date, end: date, step: 1, single: true, actual: null, ...changes }
}
// Project a copy first. Paid destination entries are never overwritten.
function carry(db: Ledger, from: string, onlyCard = false) {
  const to = shift(from, 1)
  if (!monthOK(to)) throw Error('Mois suivant indisponible.')
  const source = rawItems(db, from),
    dest = rawItems(db, to),
    card = items(db, from).find(isCard)
  const bundle = card?.composed ? db.cards?.[from] : null,
    ids = new Set(bundle?.ids || [])
  const inBundle = (x: Entry) => x.id === card?.id || ids.has(x.id)
  if (onlyCard && !card) throw Error('Aucune carte à débit différé.')
  const protectedCard = card && dest.some((x) => x.actual != null && inBundle(x))
  const result = { copied: 0, protected: 0, to, replaced: 0 }
  if (protectedCard && onlyCard)
    throw Error('Le débit différé est déjà pointée le mois suivant. Son montant réel est conservé.')
  if (card && !protectedCard) {
    db.cards ??= {}
    if (bundle) db.cards[to] = structuredClone(bundle)
    else delete db.cards[to]
  }
  for (const x of source) {
    if (onlyCard && !inBundle(x)) continue
    if (x.autoLoan || (x.cat === 'Courses' && managedFood(db, to))) {
      result.protected++
      continue
    }
    const other = dest.find((y) => y.id === x.id)
    if (other?.actual != null || (protectedCard && inBundle(x))) {
      result.protected++
      continue
    }
    const plan = onlyCard && card && x.id === card.id ? card.value : ids.has(x.id) ? x.value : x.plan
    if (other && (other.plan !== plan || other.name !== x.name)) result.replaced++
    db.entries.push(oneMonth(x, to, { plan }))
    result.copied++
  }
  if (onlyCard && card && bundle) {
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
    basket.periodActual = []
    basket.rollover = false
    basket.linked = false
    for (const f of basket.funding || []) {
      f.collected = 0
      f.paid = 0
    }
    db.baskets[to] = basket
  }
  return result
}

function isMealCard(e: Entry) {
  return (
    e.kind === 'income' && (e.meal || /carte.*d[eé]jeuner|ticket.*restaurant|titre.*restaurant/i.test(e.name))
  )
}
function mealCard(db: Ledger, date: string) {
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

// Separate bank movements from the consolidated budget. A transfer has two opposite legs.
export function accountSummary(
  db: import('./model.js').Budget,
  month: string,
  rows: import('./model.js').Row[],
) {
  const accounts = (db.accounts ?? []).map((a) => ({
    name: a.name,
    opening: a.openings[month],
    paid: 0,
    net: 0,
    lines: [] as { row: import('./model.js').Row; value: number }[],
  }))
  const pending: typeof rows = []
  for (const row of rows) {
    if (row.kind === 'detail' || isMealCard(row)) continue
    const source = accounts.find((a) => a.name === row.account)
    const target = row.kind === 'transfer' ? accounts.find((a) => a.name === row.destination) : undefined
    if (!source || (row.kind === 'transfer' && (!target || target === source))) {
      pending.push(row)
      continue
    }
    function post(account: (typeof accounts)[number], sign: number) {
      account.lines.push({ row, value: sign * row.value })
      account.paid += sign * (row.actual ?? 0)
      account.net += sign * row.value
    }
    post(source, row.kind === 'income' ? 1 : -1)
    if (target) post(target, 1)
  }
  return { accounts, pending }
}
