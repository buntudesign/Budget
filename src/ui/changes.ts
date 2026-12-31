import type { Budget } from '../domain/model.js'
import { state } from '../core/state.js'
import { dialog, toast } from './components.js'
import { now } from '../core/format.js'
import { saveWorkingCopy } from '../core/transactions.js'
import { render } from './navigation.js'

async function change(description: string, fn: (draft: Budget) => unknown, target = state.month) {
  if (state.saving) {
    toast('Enregistrement en cours, réessayez dans un instant.')
    return false
  }
  state.saving = true
  try {
    const d = structuredClone(state.data)
    fn(d)
    d.month = target
    d.log.unshift({ date: now(), text: description.slice(0, 200) })
    await saveWorkingCopy(d)
    state.undo = state.data
    state.data = d
    state.month = target
    dialog.close()
    render()
    toast(
      state.trial
        ? 'Simulation enregistrée à part'
        : state.blank
          ? 'Essai temporaire · ' + description.slice(0, 60)
          : 'Enregistré · ' + description.slice(0, 60),
    )
    return true
  } catch (err) {
    alert('Enregistrement impossible · ' + (err instanceof Error ? err.message : 'Erreur'))
    return false
  } finally {
    state.saving = false
  }
}

export { change }
