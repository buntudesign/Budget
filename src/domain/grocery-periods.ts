export type GroceryFrequency = 'weekly' | 'twice' | 'three' | 'monthly'
export interface GroceryPeriod {
  start: number
  end: number
  planned: number
  available: number
  spent: number
  difference: number
}
export function groceryPeriods(month: string, limit: number, frequency: GroceryFrequency, actual: readonly number[], rollover: boolean): GroceryPeriod[] {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || !Number.isSafeInteger(limit) || limit < 0) throw new Error('Enveloppe ou mois invalide.')
  const days = new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5)), 0)).getUTCDate()
  const count = frequency === 'weekly' ? Math.ceil(days / 7) : frequency === 'twice' ? 2 : frequency === 'three' ? 3 : 1
  let carry = 0
  return Array.from({ length: count }, (_, i) => {
    const start = frequency === 'weekly' ? i * 7 + 1 : Math.floor(i * days / count) + 1
    const end = frequency === 'weekly' ? Math.min(days, (i + 1) * 7) : Math.floor((i + 1) * days / count)
    const planned = Math.floor(limit / count) + (i < limit % count ? 1 : 0)
    const spent = actual[i] ?? 0
    if (!Number.isSafeInteger(spent) || spent < 0) throw new Error('Dépense invalide.')
    const available = planned + carry
    const difference = available - spent
    carry = rollover ? Math.max(0, difference) : 0
    return { start, end, planned, available, spent, difference }
  })
}
