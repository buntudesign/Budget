import type { Receipt, Basket } from './model.js'
import { ticketSum, grocerySpent } from './receipts.js'
export type GroceryFrequency = 'weekly' | 'twice' | 'three' | 'monthly'
export interface GroceryPeriod {
  start: number
  end: number
  planned: number
  available: number
  incoming: number
  scanned: number
  actual: number | null
  report: number
  transferable: boolean
  spent: number
  difference: number
}
export function groceryPeriods(
  month: string,
  limit: number,
  frequency: GroceryFrequency,
  actual: readonly (number | null)[],
  rollover: boolean | readonly boolean[],
  tickets: Receipt[] = [],
  excluded: string[] = [],
): GroceryPeriod[] {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || !Number.isSafeInteger(limit) || limit < 0)
    throw new Error('Enveloppe ou mois invalide.')
  const days = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).getUTCDate()
  const count =
    frequency === 'weekly' ? Math.ceil(days / 7) : frequency === 'twice' ? 2 : frequency === 'three' ? 3 : 1
  const skip = new Set(excluded)
  const included = tickets.filter((t) => t.date.slice(0, 7) === month && !skip.has(t.docId || t.ref))
  let carry = 0
  return Array.from({ length: count }, (_, i) => {
    const start = frequency === 'weekly' ? i * 7 + 1 : Math.floor((i * days) / count) + 1
    const end = frequency === 'weekly' ? Math.min(days, (i + 1) * 7) : Math.floor(((i + 1) * days) / count)
    const planned =
      frequency === 'weekly'
        ? Math.round((limit * end) / days) - Math.round((limit * (start - 1)) / days)
        : Math.floor(limit / count) + (i < limit % count ? 1 : 0)
    const matches = included.filter((t) => +t.date.slice(-2) >= start && +t.date.slice(-2) <= end)
    const scanned = matches.reduce((v, t) => v + ticketSum(t.rows), 0)
    const value = actual[i] ?? 0
    if (!Number.isSafeInteger(value) || value < 0) throw Error('Dépense invalide.')
    const spent = Math.max(scanned, value)
    const entered = actual[i] != null || matches.length > 0
    const incoming = carry
    if (!Number.isSafeInteger(spent) || spent < 0) throw new Error('Dépense invalide.')
    const available = planned + carry
    const difference = available - spent
    const transferable = entered && difference > 0 && i < count - 1
    carry = transferable && (typeof rollover === 'boolean' ? rollover : rollover[i]) ? difference : 0
    return {
      start,
      end,
      planned,
      available,
      spent,
      difference,
      incoming,
      scanned,
      actual: entered ? spent : null,
      transferable,
      report: carry,
    }
  })
}

export function grocerySummary(
  month: string,
  b: Pick<Basket, 'limit' | 'frequency' | 'rollover' | 'periodActual' | 'excluded' | 'funding' | 'third'>,
  receipts: Receipt[],
) {
  const tickets = receipts.filter((t) => t.date.slice(0, 7) === month)
  const periods = groceryPeriods(
    month,
    b.limit,
    b.frequency ?? 'monthly',
    b.periodActual ?? [],
    b.rollover ?? false,
    tickets,
    b.excluded,
  )
  // Period inputs are totals, including tickets and payments already recorded.
  const recorded = grocerySpent(tickets, b)
  const spent = Math.max(
    recorded,
    periods.reduce((sum, r) => sum + (r.actual ?? 0), 0),
  )
  const external = b.funding.reduce((sum, f) => sum + (f.external ? f.paid : 0), 0)
  const actual = spent || periods.some((r) => r.actual !== null) ? Math.max(0, spent - external) : null
  return { periods, spent, actual, plan: Math.max(0, b.limit - b.third), remain: b.limit - spent }
}
