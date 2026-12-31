import type { Budget, Scenario } from './model.js'
import { items, shift, totals } from './budget.js'
import { validate } from './validation.js'
import { reserveAt } from './projects.js'

function scenarioBase(db: Budget) {
  const { scenarios, log, ...rest } = db
  return structuredClone({ ...rest, log: [] })
}
function realSignature(db: Budget) {
  const months = [...new Set(db.entries.filter((e) => e.actual != null).map((e) => e.start))].sort()
  return JSON.stringify(
    months.flatMap((date) =>
      items(db, date)
        .filter((e) => e.actual != null)
        .sort((a, b) => a.id.localeCompare(b.id))
        .map((e) => [
          date,
          e.id,
          e.name,
          e.kind,
          e.cat,
          e.day || 0,
          e.plan,
          e.actual,
          e.account || '',
          e.destination || '',
          e.parts || [],
          e.composed ? db.cards?.[date]?.ids : [],
        ]),
    ),
  )
}
function checkTrial(base: Budget, copy: Budget) {
  if (realSignature(base) !== realSignature(copy))
    throw Error(
      'Cette modification toucherait une opération réelle. Choisissez une ligne ou un mois non pointé.',
    )
}
function applyTrial(base: Budget, record: Scenario, month: string) {
  if (revisionOf(base) !== record.origin)
    throw Error(
      'Le budget a changé depuis la création du scénario. Créez une nouvelle simulation à partir du budget actuel.',
    )
  checkTrial(base, record.copy)
  const next = {
    ...scenarioBase(record.copy),
    month,
    log: [{ date: new Date().toISOString(), text: 'Simulation appliquée · ' + record.title }, ...base.log],
    scenarios: (base.scenarios || []).filter((s) => s.id !== record.id),
  }
  return validate(next)
}
function scenarioYear(db: Budget, start: string) {
  return Array.from({ length: 12 }, (_, i) => {
    const date = shift(start, i),
      t = totals(db, date)
    return {
      date,
      balance: t.balance,
      free: t.balance - reserveAt(db, date),
      income: t.income,
      expense: t.expense,
    }
  })
}

function revisionOf(db: Budget) {
  return db.revision || 'initial'
}

export { applyTrial, checkTrial, revisionOf, scenarioBase, scenarioYear }
