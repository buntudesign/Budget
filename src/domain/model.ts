import type { Loan, Statement } from './loans.js'
import type { Entry, Ledger, totals } from './budget.js'
export type Row = Entry & { value: number }
export type Summary = ReturnType<typeof totals>
export interface Part {
  name: string
  amount: number
  cat?: string
}
export type Article = [name: string, quantity: number, price: number, discount: number]
export interface Receipt {
  date: string
  store: string
  ref: string
  docId?: string
  rows: Article[]
}
export interface Product {
  name: string
  q: number
  p: number
  selected: boolean
  manualQty?: boolean
  manualPrice?: boolean
}
export interface CatalogItem extends Product {
  count: number
  volume?: number
  lastQty?: number
  lastPrice?: number
  date?: string
}
export interface Funding {
  source: string
  method: string
  external: boolean
  planned: number
  collected: number
  paid: number
}
export interface Basket {
  frequency?: import('./grocery-periods.js').GroceryFrequency
  rollover?: boolean | boolean[]
  periodActual?: (number | null)[]
  linked?: boolean
  id: string
  items: Product[]
  limit: number
  excluded: string[]
  spent: number
  third: number
  funding: Funding[]
}
export interface Goal {
  id: string
  name: string
  cost: number
  saved: number
  due: string
  start?: string | null
}
export interface Scenario {
  id: string
  title: string
  origin: string
  copy: Budget
}
export interface Budget extends Ledger {
  version: 1
  month: string
  reserve: number
  log: { text: string; date: string }[]
  goals: Goal[]
  reserveStart?: string | null
  reserveEnd?: string | null
  revision?: string
  scenarios?: Scenario[]
  statements?: Statement[]
  loans?: Loan[]
  receipts?: Receipt[]
  savings?: Record<string, number>
  openings?: Record<string, number>
  accounts?: { name: string; openings: Record<string, number> }[]
  hidden?: number[]
  starters?: string[]
}
export interface Paper {
  name: string
  type: string
  month: string
  ext: string
  time: number
  id: string
}
export interface Operation {
  plan?: number
  name: string
  date: string
  value: number
  kind: 'income' | 'expense' | 'transfer'
  cat: string
  unknown?: boolean
  link?: string
  planned?: boolean
}
