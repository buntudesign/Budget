import { monthOK } from '../domain/budget.js'
import { state } from '../core/state.js'
import { dialog } from './components.js'

function goMonth(date: string) {
  if (monthOK(date)) {
    state.month = date
    render()
  }
}
function go(n: number, filters: { category?: string; type?: string; date?: string } = {}) {
  state.page = n
  state.cat = filters.category || ''
  state.kind = filters.type || ''
  state.search = ''
  if (filters.date && monthOK(filters.date)) state.month = filters.date
  window.scrollTo(0, 0)
  render()
}
function openSection(i: number) {
  if (!Number.isInteger(i) || i < 0 || i > 13) return
  state.section = i
  dialog.close()
  go(6)
}
let repaint: () => void
function setRenderer(fn: () => void) {
  repaint = fn
}
function render() {
  repaint()
}

export { go, goMonth, openSection, render, setRenderer }
