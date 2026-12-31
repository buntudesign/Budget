import { monthOK } from './budget.js'
import { amortize } from './loans.js'

function validate(d) {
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
  const money = (v) => Number.isSafeInteger(v) && v >= 0 && v <= 1e11
  const name = (v) => typeof v === 'string' && v.trim().length && v.length <= 200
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
  for (const e of d.entries) {
    if (
      !name(e.id) ||
      !name(e.name) ||
      !name(e.cat) ||
      !['income', 'expense', 'detail', 'transfer'].includes(e.kind) ||
      !money(e.plan) ||
      (e.actual != null && !money(e.actual)) ||
      !monthOK(e.start) ||
      (e.end && (!monthOK(e.end) || e.end < e.start)) ||
      ![1, 2, 3, 6, 12].includes(e.step) ||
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
  for (const [month, v] of Object.entries(d.openings || {}))
    if (!monthOK(month) || !money(Math.abs(v)) || typeof v !== 'number') throw Error('Solde invalide')
  return d
}

export { validate }
