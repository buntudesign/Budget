import type { Ledger } from './budget.js'
export interface Loan {
  name: string
  id: string
  payment: string
  start: string
  capital: number
  rate: number
  term: number
  custom?: { capital: number; interest: number }[] | null
}
import { rawItems, shift } from './budget.js'
import { money } from '../core/format.js'

function amortize(loan: Loan) {
  const lines = []
  let left = loan.capital
  const rate = loan.rate / 1200
  const annuity = rate
    ? Math.round((left * rate) / (1 - (1 + rate) ** -loan.term))
    : Math.round(left / loan.term)
  for (let i = 0; i < loan.term && left > 0; i++) {
    const date = shift(loan.start, i)
    const interest = loan.custom?.[i]?.interest ?? Math.round(left * rate)
    const capital =
      loan.custom?.[i]?.capital ??
      (i === loan.term - 1 ? left : Math.min(left, Math.max(0, annuity - interest)))
    if (capital > left || capital < 0 || interest < 0 || !Number.isSafeInteger(capital + interest))
      throw Error('Capital ou intérêts invalides à la ligne ' + (i + 1))
    left -= capital
    lines.push({ date, capital, interest, total: capital + interest, left })
  }
  if (left) throw Error('Le tableau laisse ' + money(left) + ' à répartir.')
  return lines
}
function loanLeft(db: Ledger, loan: Loan, through: string) {
  const schedule = amortize(loan)
  let left = loan.capital
  for (const x of schedule) {
    if (x.date > through) break
    const entry = rawItems(db, x.date).find((e) => e.id === loan.payment)
    const paid = entry?.actual ?? 0
    left -= Math.min(x.capital, Math.max(0, paid - x.interest))
  }
  for (const e of db.entries) {
    if (e.prepay !== loan.id || e.start > through) continue
    const last = db.entries.findLast((x) => x.id === e.id && x.start === e.start)
    if (e === last && !last.deleted && last.prepay === loan.id) left -= last.actual ?? 0
  }
  return Math.max(0, left)
}

export { amortize, loanLeft }
