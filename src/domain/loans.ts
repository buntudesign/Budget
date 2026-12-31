import type { Budget, Row } from './model.js'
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
function scheduleStatus(db: Ledger, loan: Loan, through: string) {
  const schedule = amortize(loan)
  let left = loan.capital,
    count = schedule.length
  for (const x of schedule) {
    if (x.date > through) break
    const entry = rawItems(db, x.date).find((e) => e.id === loan.payment)
    const paid = entry?.actual ?? 0
    if (paid >= x.total) count--
    left -= Math.min(x.capital, Math.max(0, paid - x.interest))
  }
  for (const e of db.entries) {
    if (e.prepay !== loan.id || e.start > through) continue
    const last = db.entries.findLast((x) => x.id === e.id && x.start === e.start)
    if (e === last && !last.deleted && last.prepay === loan.id) left -= last.actual ?? 0
  }
  return { capital: Math.max(0, left), count: left <= 0 ? 0 : count || null }
}
function loanLeft(db: Ledger, loan: Loan, through: string) {
  return scheduleStatus(db, loan, through).capital
}

export { amortize, loanLeft }

export interface Balance {
  capital: number | null
  count: number | null
}
export interface Statement extends Balance {
  payment: string
  month: string
}
export function debtStatus(db: Budget, e: Row, month: string) {
  const loan = db.loans?.find((l) => l.payment === e.id && l.start <= month)
  const saved = db.statements
    ?.filter((s) => s.payment === e.id && s.month <= month)
    .sort((a, b) => b.month.localeCompare(a.month))[0]
  if (saved && (!loan || saved.month === month)) return saved
  if (!loan) return { capital: null, count: null, month }
  return { ...scheduleStatus(db, loan, month), month }
}
