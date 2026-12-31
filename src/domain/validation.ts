import type { Budget } from './model.js'
import { monthOK, rawItems } from './budget.js'
import { grocerySummary } from './grocery-periods.js'
import { amortize } from './loans.js'

function validate(d: Budget): Budget {
  if (!d || typeof d !== 'object') throw Error('Budget invalide')
  if (d.scenarios !== undefined) {
    if (!Array.isArray(d.scenarios)) throw Error('Liste de scénarios invalide')
    for (const s of d.scenarios) {
      if (
        !s.copy ||
        s.copy.scenarios !== undefined ||
        typeof s.title !== 'string' ||
        typeof s.id !== 'string' ||
        typeof s.origin !== 'string'
      )
        throw Error('Scénario invalide')
      validate(s.copy)
    }
  }
  const money = (v: number) => Number.isSafeInteger(v) && v >= 0 && v <= 1e11
  const name = (v: unknown) => typeof v === 'string' && v.trim().length && v.length <= 200
  if (
    d.version !== 1 ||
    !monthOK(d.month) ||
    !money(d.reserve) ||
    !Array.isArray(d.entries) ||
    !Array.isArray(d.goals) ||
    !Array.isArray(d.log) ||
    d.entries.length > 20000
  )
    throw Error('Format non reconnu')
  if (
    d.hidden !== undefined &&
    (!Array.isArray(d.hidden) || d.hidden.some((i) => !Number.isInteger(i) || i < 0 || i > 12))
  )
    throw Error('Postes invalides')
  if (d.starters !== undefined && (!Array.isArray(d.starters) || d.starters.some((s) => !name(s))))
    throw Error('Libellés invalides')
  if (d.accounts !== undefined) {
    if (!Array.isArray(d.accounts)) throw Error('Comptes invalides')
    const seen = new Set<string>()
    for (const a of d.accounts) {
      if (
        !name(a.name) ||
        a.name.length > 65 ||
        a.name !== a.name.trim() ||
        seen.has(a.name.toLowerCase()) ||
        !a.openings ||
        typeof a.openings !== 'object' ||
        Array.isArray(a.openings)
      )
        throw Error('Choisissez un nom différent pour chaque compte.')
      seen.add(a.name.toLowerCase())
      for (const [m, v] of Object.entries(a.openings))
        if (!monthOK(m) || typeof v !== 'number' || !money(Math.abs(v)))
          throw Error('Solde du compte invalide')
    }
  }
  if (d.receipts !== undefined && !Array.isArray(d.receipts)) throw Error('Tickets invalides')
  for (const t of d.receipts ?? []) {
    if (
      !name(t.store) ||
      !name(t.ref) ||
      !name(t.date) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(t.date) ||
      !monthOK(t.date.slice(0, 7)) ||
      !Array.isArray(t.rows) ||
      !t.rows.length
    )
      throw Error('Ticket invalide')
    for (const row of t.rows) {
      if (!Array.isArray(row) || row.length !== 4) throw Error('Article invalide')
      const [label, q, p, discount] = row
      if (
        !name(label) ||
        !Number.isSafeInteger(q) ||
        q < 1 ||
        q > 9999 ||
        !money(p) ||
        !money(discount) ||
        discount > q * p
      )
        throw Error('Quantité ou prix invalide')
    }
  }
  for (const [month, b] of Object.entries(d.baskets ?? {})) {
    if (
      !monthOK(month) ||
      !name(b.id) ||
      ![b.limit, b.spent, b.third].every(money) ||
      !Array.isArray(b.items) ||
      !Array.isArray(b.funding) ||
      !Array.isArray(b.excluded) ||
      !b.excluded.every(name)
    )
      throw Error('Panier invalide')
    if (b.frequency !== undefined || b.linked || b.periodActual || b.rollover != null) {
      const actuals = b.periodActual ?? [],
        carry = b.rollover ?? false
      if (
        !['weekly', 'twice', 'three', 'monthly'].includes(b.frequency ?? 'monthly') ||
        !Array.isArray(actuals) ||
        actuals.length > 5 ||
        !actuals.every((v) => v === null || money(v)) ||
        (typeof carry !== 'boolean' &&
          (!Array.isArray(carry) || carry.length > 5 || !carry.every((v) => typeof v === 'boolean'))) ||
        (b.linked != null && typeof b.linked !== 'boolean')
      )
        throw Error('Périodes de courses invalides')
      const summary = grocerySummary(month, b, d.receipts ?? [])
      if (actuals.length > summary.periods.length) throw Error('Période hors du mois')
      if (b.linked) {
        const line = rawItems(d, month).find((e) => e.id === b.id)
        if (
          !line ||
          line.kind !== 'expense' ||
          line.cat !== 'Courses' ||
          line.plan !== summary.plan ||
          line.actual !== summary.actual ||
          d.cards?.[month]?.ids.includes(b.id)
        )
          throw Error('Modifiez cette dépense depuis le module Courses.')
      }
    }
    for (const a of b.items)
      if (!name(a.name) || !money(a.p) || !money(a.q) || a.q > 9999 || typeof a.selected !== 'boolean')
        throw Error('Article du panier invalide')
    for (const f of b.funding)
      if (
        !name(f.source) ||
        !name(f.method) ||
        typeof f.external !== 'boolean' ||
        ![f.planned, f.collected, f.paid].every(money)
      )
        throw Error('Financement invalide')
  }
  for (const e of d.entries) {
    if (
      (e.destination !== undefined && (!name(e.destination) || e.destination === e.account)) ||
      !name(e.id) ||
      (e.cardMonthly !== undefined && typeof e.cardMonthly !== 'boolean') ||
      (e.purchaseDate !== undefined &&
        (typeof e.purchaseDate !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(e.purchaseDate))) ||
      !name(e.name) ||
      !name(e.cat) ||
      !['income', 'expense', 'detail', 'transfer'].includes(e.kind) ||
      !money(e.plan) ||
      (e.actual != null && !money(e.actual)) ||
      !monthOK(e.start) ||
      (e.end && (!monthOK(e.end) || e.end < e.start)) ||
      ![1, 2, 3, 6, 12].includes(e.step ?? 0) ||
      (e.actual != null && e.end !== e.start) ||
      (e.day != null && (!Number.isInteger(e.day) || e.day < 0 || e.day > 31))
    )
      throw Error('Opération invalide')
  }
  for (const date of [d.reserveStart, d.reserveEnd])
    if (date && !monthOK(date)) throw Error('Période de réserve invalide')
  if (d.reserveStart && d.reserveEnd && d.reserveStart > d.reserveEnd)
    throw Error('Période de réserve inversée')
  for (const e of d.entries)
    if (e.parts && (!Array.isArray(e.parts) || e.parts.some((p) => !name(p.name) || !money(p.amount))))
      throw Error('Subdivision invalide')
  if (d.statements !== undefined && !Array.isArray(d.statements)) throw Error('Relevés invalides')
  for (const s of d.statements ?? []) {
    if (
      !name(s.payment) ||
      !monthOK(s.month) ||
      (s.capital === null && s.count === null) ||
      (s.capital !== null && !money(s.capital)) ||
      (s.count !== null && (!Number.isInteger(s.count) || s.count < 0 || s.count > 600))
    )
      throw Error('Situation de crédit invalide')
  }
  for (const loan of d.loans || []) {
    if (
      !name(loan.id) ||
      !name(loan.name) ||
      !money(loan.capital) ||
      !loan.capital ||
      !monthOK(loan.start) ||
      !Number.isInteger(loan.term) ||
      loan.term < 1 ||
      loan.term > 600 ||
      !Number.isFinite(loan.rate) ||
      loan.rate < 0 ||
      loan.rate > 100
    )
      throw Error('Emprunt invalide')
    if (
      loan.custom != null &&
      (!Array.isArray(loan.custom) ||
        loan.custom.length !== loan.term ||
        loan.custom.some((r) => !money(r.capital) || !money(r.interest)))
    )
      throw Error('Échéancier invalide')
    amortize(loan)
  }
  for (const g of d.goals)
    if (
      (g.start && (!monthOK(g.start) || g.start > g.due)) ||
      !name(g.name) ||
      !name(g.id) ||
      !monthOK(g.due) ||
      !money(g.cost) ||
      !money(g.saved) ||
      !g.cost
    )
      throw Error('Projet invalide')
  for (const h of d.log) if (!name(h.text) || !name(h.date)) throw Error('Historique invalide')
  for (const [month, c] of Object.entries(d.cards || {}))
    if (!monthOK(month) || !name(c.id) || !Array.isArray(c.ids) || !c.ids.every(name))
      throw Error('Carte invalide')
  if (d.savings !== undefined) {
    if (!d.savings || typeof d.savings !== 'object' || Array.isArray(d.savings))
      throw Error('Historique d’épargne invalide')
    for (const [date, value] of Object.entries(d.savings)) {
      if (
        !monthOK(date.slice(0, 7)) ||
        date.length !== 10 ||
        !Number.isFinite(Date.parse(date)) ||
        new Date(date).toISOString().slice(0, 10) !== date ||
        !money(value)
      )
        throw Error('Date ou montant d’épargne invalide')
    }
  }
  for (const [month, v] of Object.entries(d.openings || {}))
    if (!monthOK(month) || !money(Math.abs(v)) || typeof v !== 'number') throw Error('Solde invalide')
  return d
}

export { validate }
