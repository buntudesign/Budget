import type { Budget, Scenario } from '../domain/model.js'
import type { Entry } from '../domain/budget.js'
import { oneMonth } from '../domain/budget.js'
import { state } from './state.js'
import { persist } from './storage.js'
import { uid } from './format.js'
import { checkTrial } from '../domain/scenarios.js'

const ledger = () => (state.trial ? state.trial.base : state.data)
async function saveTrial(record: Scenario, base: Budget) {
  const scenarios = [...(base.scenarios || [])]
  const index = scenarios.findIndex((s) => s.id === record.id)
  if (index < 0) scenarios.push(record)
  else scenarios[index] = record
  const next = { ...base, scenarios }
  await persist(next)
  return next
}
async function saveWorkingCopy(d: Budget) {
  if (!state.trial) {
    d.revision = uid()
    await persist(d)
    return
  }
  checkTrial(state.data, d)
  const record = { ...state.trial.record, copy: d }
  const next = await saveTrial(record, state.trial.base)
  state.trial = { base: next, record }
}

function monthLine(
  e: Omit<Entry, 'start' | 'plan'> & Partial<Pick<Entry, 'start' | 'plan'>>,
  changes: Partial<Entry>,
) {
  return oneMonth(e, state.month, { actual: e.actual, docId: e.docId, ...changes })
}
export { monthLine, ledger, saveTrial, saveWorkingCopy }
