import { $, categories, dialog, openInvalid } from './ui/components.js'
import { go, goMonth, openSection, render, setRenderer } from './ui/navigation.js'
import { drawPage, menu } from './ui/shell.js'
import { installPwa, refreshMap } from './pwa/refresh.js'
import { fresh, key, setExpert, state } from './core/state.js'
import { addToSection } from './features/tables.js'
import { confirmTrial, exitTrial, nameTrial, removeTrial, startTrial } from './features/simulations.js'
import { ledger } from './core/transactions.js'
import { invite, join } from './features/sharing.js'
import { basket, ticketBook } from './features/groceries.js'
import { assign, edit, point, removeEntry, reportMonth } from './features/journal.js'
import { papers } from './features/documents.js'
import { setup, visibility, startBudget, replaceData, settings } from './features/settings.js'
import { managedFood, isCard, isMealCard, shift } from './domain/budget.js'
import { compose, lunch } from './features/cards.js'
import { chat, opening } from './features/insights.js'
import { debtForm, allocate, loanForm, loansPage } from './features/loans.js'
import { goalEdit, safety, editSavings, removeSavings } from './features/projects.js'
import { change } from './ui/changes.js'

dialog.addEventListener?.('invalid', openInvalid, true)
setRenderer(drawPage)
installPwa()
document.addEventListener('click', (e) => {
  if (!(e.target instanceof Element)) return
  if (e.target.closest('tr[data-do] details')) return
  const button = e.target.closest<HTMLElement>('[data-do]')
  if (!button) return
  const [action = '', i] = button.dataset.do!.split(':'),
    entry = state.rows[Number(i)]!
  if (
    entry &&
    ['edit', 'manual', 'editCost', 'remove', 'tick'].includes(action) &&
    managedFood(state.data, state.month, entry.id)
  )
    return basket(entry)
  if (state.saving && action !== 'close') return
  if (
    state.trial &&
    [
      'setup',
      'visibility',
      'skipSetup',
      'tick',
      'statement',
      'docs',
      'invite',
      'import',
      'export',
      'reset',
      'undo',
      'settings',
      'join',
    ].includes(action)
  )
    return alert('Quittez la simulation pour utiliser cette fonction sur votre budget.')
  if (state.trial && ['edit', 'manual', 'remove', 'editCost'].includes(action) && entry?.actual != null)
    return alert('Cette opération est déjà réelle. Elle reste protégée.')
  switch (action) {
    case 'setup':
      return setup(Number(i) || 0)
    case 'skipSetup':
      return change('Configuration reportée', (d) => {
        d.starters = []
      })
    case 'visibility':
      return visibility()
    case 'assign':
      return assign(entry)
    case 'transfer':
      state.section = 13
      return addToSection()
    case 'starter':
      return edit(undefined, Number(i))
    case 'mode':
      setExpert(i === '1')
      if (state.blank || state.vaultKey) {
        if (!state.expert && [8, 2, 4].includes(state.page)) state.page = 0
        render()
      }
      menu()
      break
    case 'section':
      openSection(Number(i))
      break
    case 'sectionAdd':
      addToSection()
      break
    case 'newTrial':
      nameTrial()
      break
    case 'cloneTrial':
      nameTrial(true)
      break
    case 'exitTrial':
      exitTrial()
      break
    case 'resumeTrial':
      startTrial(ledger(), ledger().scenarios![Number(i)]!)
      break
    case 'applyTrial':
      confirmTrial(Number(i))
      break
    case 'removeTrial':
      removeTrial(Number(i)).catch((e) => alert(e.message))
      break
    case 'close':
      dialog.close()
      break
    case 'exitCopy':
      location.replace(location.pathname)
      break
    case 'join':
      join()
      break
    case 'invite':
      invite()
      break
    case 'basket':
      basket()
      break
    case 'tickets':
      ticketBook()
      break
    case 'editCost':
      edit(entry)
      break
    case 'refresh':
      refreshMap()
      break
    case 'menu':
      menu()
      break
    case 'docs':
      papers()
      break
    case 'settings':
      settings()
      break
    case 'prev':
      goMonth(shift(state.month, -1))
      break
    case 'next':
      goMonth(shift(state.month, 1))
      break
    case 'page':
      dialog.close()
      go(Number(i))
      break
    case 'open':
      go(1, { date: i })
      break
    case 'group':
      go(1, { category: categories()[Number(i)], type: 'expense' })
      break
    case 'add':
      edit()
      break
    case 'edit':
      if (isMealCard(entry)) lunch()
      else if (isCard(entry)) compose(entry)
      else if (entry.included) compose(state.rows.find((e) => e.composed)!)
      else edit(entry)
      break
    case 'manual':
      edit(entry)
      break
    case 'tick':
      if (button instanceof HTMLButtonElement) point(entry, button)
      break
    case 'chat':
      chat()
      break
    case 'opening':
      opening()
      break
    case 'debt':
      debtForm(entry)
      break
    case 'loans':
      loansPage()
      break
    case 'loan':
      loanForm(i == null ? -1 : Number(i))
      break
    case 'lunch':
      lunch()
      break
    case 'allocate':
      allocate()
      break
    case 'carry':
      reportMonth(false)
      break
    case 'carryCard':
      reportMonth(true)
      break
    case 'statement':
      papers(undefined, true)
      break
    case 'amex':
      compose()
      break
    case 'remove':
      removeEntry(entry)
      break
    case 'goal':
      goalEdit(state.data.goals[Number(i)])
      break
    case 'delgoal':
      if (confirm('Retirer cet objectif ?'))
        change('Retrait du projet · ' + state.data.goals[Number(i)]!.name, (d) =>
          d.goals.splice(Number(i), 1),
        )
      break
    case 'savings':
      editSavings(i)
      break
    case 'removeSavings':
      if (i) removeSavings(i)
      break
    case 'reserve':
      safety()
      break
    case 'reset':
      if (confirm('Démarrer un nouveau budget ? Le budget local sera remplacé.')) replaceData(fresh())
      break
    case 'import':
      $('#upload').click()
      break
    case 'export': {
      const a = document.createElement('a')
      a.href = URL.createObjectURL(
        new Blob([JSON.stringify({ ...state.data, month: state.month }, null, 2)], {
          type: 'application/json',
        }),
      )
      a.download = 'MAP-' + state.month + '.json'
      a.click()
      setTimeout(() => URL.revokeObjectURL(a.href), 3000)
      break
    }
    case 'undo':
      if (state.undo && confirm('Restaurer la version précédente ?')) {
        replaceData(state.undo)
        state.undo = null
      }
      break
  }
})
window.addEventListener('storage', (e) => {
  if (!state.blank && (e.key === key || e.key === null)) location.reload()
})
if (window.location.search === '?invitation') join()
else void startBudget()
