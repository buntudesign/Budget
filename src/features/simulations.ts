import type { Budget, Scenario } from '../domain/model.js'
import { label, money, uid } from '../core/format.js'
import { ledger, saveTrial } from '../core/transactions.js'
import { btn, dialog, esc, field, modal, toast } from '../ui/components.js'
import { state } from '../core/state.js'
import { applyTrial, revisionOf, scenarioBase, scenarioYear } from '../domain/scenarios.js'
import { go } from '../ui/navigation.js'
import { persist } from '../core/storage.js'
import { totals } from '../domain/budget.js'

function signed(v: number) {
  return (v > 0 ? '+ ' : '') + money(v)
}
function nameTrial(duplicate = false) {
  const base = ledger()
  modal(
    'Nouvelle simulation',
    field(
      'title',
      'Nom du scénario',
      '',
      'required maxlength="60" placeholder="Ex. Solder un crédit en février"',
      'full',
    ) +
      `<p class="full small">${duplicate ? 'Copie de la simulation ouverte.' : 'Point de départ · budget validé de ' + label(state.month) + ', avec les autres mois.'} Les modifications sont enregistrées à part${state.blank ? ' pour cet essai temporaire' : ' sur cet appareil'}. Aucun paiement réel ne peut être modifié.</p>`,
    async (x) => {
      const title = x.title.trim()
      if (!title || base.scenarios?.some((s) => s.title.toLowerCase() === title.toLowerCase()))
        return alert('Choisissez un nouveau nom.')
      const record = {
        id: uid(),
        title,
        origin: duplicate && state.trial ? state.trial.record.origin : revisionOf(base),
        copy: { ...scenarioBase(duplicate ? state.data : base), month: state.month },
      }
      if (state.saving) return
      try {
        state.saving = true
        const next = await saveTrial(record, base)
        startTrial(next, record)
      } catch (e) {
        alert('Simulation non créée · ' + (e instanceof Error ? e.message : 'Erreur'))
      } finally {
        state.saving = false
      }
    },
    '',
    'Commencer à simuler',
  )
}
function startTrial(base: Budget, record: Scenario) {
  state.trial = { base, record }
  state.data = record.copy
  state.undo = null
  state.month = state.data.month
  dialog.close()
  go(5)
}
function exitTrial() {
  if (!state.trial) return
  state.data = state.trial.base
  state.trial = null
  state.undo = null
  dialog.close()
  go(7)
}
async function removeTrial(i: number) {
  const base = ledger(),
    record = base.scenarios?.[i]
  if (!record) return
  if (!confirm('Supprimer la simulation « ' + record.title + ' » ? Le budget reste inchangé.')) return
  const next = { ...base, scenarios: base.scenarios!.filter((s) => s.id !== record.id) }
  state.saving = true
  try {
    await persist(next)
  } finally {
    state.saving = false
  }
  if (state.trial && state.trial.record.id !== record.id) state.trial.base = next
  else {
    state.data = next
    state.trial = null
    state.undo = null
  }
  dialog.close()
  go(7)
}
function compareTable(base: Budget, records: Scenario[], month: string) {
  const series = [base, ...records.map((s) => s.copy)].map((db) => scenarioYear(db, month))
  const total = (col: ReturnType<typeof scenarioYear>) => col.reduce((s, x) => s + x.balance, 0)
  const cols = series.map((col) => total(col))
  return `<div class="table compare"><table><thead><tr><th>Mois</th><th>Validé</th>${records.map((s) => `<th>${esc(s.title)}</th>`).join('')}</tr></thead><tbody>
 ${series[0]!.map((x, i) => `<tr><td>${label(x.date)}</td>${series.map((col) => `<td class="${col[i]!.balance < 0 ? 'neg' : ''}">${money(col[i]!.balance)}${!col[i]!.income ? '<small>Sans revenu saisi</small>' : ''}</td>`).join('')}</tr>`).join('')}
 <tr><th>Cumul</th>${cols.map((v) => `<th>${money(v)}</th>`).join('')}</tr>
 <tr><th>Écart</th><td>—</td>${cols
   .slice(1)
   .map((v) => `<td class="${v >= cols[0]! ? 'pos' : 'neg'}">${signed(v - cols[0]!)}</td>`)
   .join('')}</tr>
 <tr><th>Après réserve</th>${series.map((col) => `<td>${money(col.reduce((s, x) => s + x.free, 0))}</td>`).join('')}</tr></tbody></table></div>`
}
function simulations() {
  const base = ledger(),
    all = base.scenarios || [],
    current = totals(base, state.month).balance
  return `<div class="stack"><section class="card spaces">
 <div class="pair journalTools"><h2>Mes scénarios</h2>${btn('newTrial', 'Nouvelle simulation', 'Plus', 'primary')}</div>
 <p class="small">Modifiez une copie de votre budget, puis comparez les restes mensuels. ${state.blank ? 'Les scénarios de la version vide sont temporaires.' : 'Chaque scénario est enregistré automatiquement sur cet appareil.'}</p>
 ${all
   .map((s, i) => {
     const t = totals(s.copy, state.month),
       active = s.id === state.trial?.record.id,
       stale = revisionOf(base) !== s.origin
     return `<article class="scenarioCard ${active ? 'currentTrial' : ''}"><div class="pair"><b>${esc(s.title)}</b><b>${money(t.balance)}</b></div>
  <small>Écart avec le budget · ${signed(t.balance - current)} · ${s.copy.log.length} modification(s)</small>
  ${stale ? '<p class="small">Le budget a changé depuis cette copie. L’application du scénario est bloquée pour protéger les nouvelles données.</p>' : ''}
  <div class="toolSet">${active ? btn('page:5', 'Continuer', '', 'soft') : btn('resumeTrial:' + i, 'Ouvrir', '', 'soft')}
  ${active ? btn('cloneTrial', 'Dupliquer', '', 'link') : ''}${!stale ? btn('applyTrial:' + i, 'Appliquer au prévisionnel', '', 'link') : ''}
  ${btn('removeTrial:' + i, active ? 'Abandonner' : 'Supprimer', '', 'danger')}</div></article>`
   })
   .join('')}
 ${!all.length ? '<p>Essayez par exemple de modifier le débit différé ou de prévoir un remboursement anticipé.</p>' : ''}</section>
 ${all.length ? `<section class="card spaces"><h2>Comparaison sur 12 mois</h2><p class="small">Restes mensuels avant réserve, d’après les opérations saisies. Le cumul ne comprend pas le solde de départ.</p>${compareTable(base, all, state.month)}</section>` : ''}</div>`
}
function confirmTrial(i: number) {
  const base = ledger(),
    record = base.scenarios?.[i]
  if (!record) return
  if (record.origin !== revisionOf(base)) return alert('Le budget a changé. Créez une nouvelle simulation.')
  modal(
    'Appliquer au prévisionnel',
    `<div class="full"><b>${esc(record.title)}</b><p>Cette action remplace les prévisions de tous les mois par celles du scénario, y compris les projets, réserves et échéanciers. Les paiements réels sont protégés.</p>
 <details open><summary>${record.copy.log.length} modification(s)</summary>${record.copy.log.map((h) => `<p class="small">${esc(h.text)}</p>`).join('')}</details>
 ${compareTable(base, [record], state.month)}<p class="small">Cette copie sera retirée de la liste. Les autres resteront disponibles pour comparaison.</p></div>`,
    async () => {
      if (state.saving) return
      state.saving = true
      try {
        const next = applyTrial(base, record, state.month)
        next.revision = uid()
        await persist(next)
        state.undo = base
        state.data = next
        state.trial = null
        dialog.close()
        go(5)
        toast('Prévisionnel mis à jour')
      } catch (e) {
        alert(e instanceof Error ? e.message : 'Erreur')
      } finally {
        state.saving = false
      }
    },
    btn('close', 'Annuler', '', 'soft'),
    'Confirmer l’application',
  )
}

export { confirmTrial, exitTrial, nameTrial, removeTrial, signed, simulations, startTrial }
