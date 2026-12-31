import { monthOK } from '../domain/budget.js'
import { state } from '../core/state.js'
import { dialog } from './components.js'

function goMonth(date) {
  if (monthOK(date)) {
    state.month = date
    render()
  }
}
function go(n, filters = {}) {
  state.page = n
  state.cat = filters.category || ''
  state.kind = filters.type || ''
  state.search = ''
  if (monthOK(filters.date)) state.month = filters.date
  window.scrollTo(0, 0)
  render()
}
function openSection(i) {
  if (!Number.isInteger(i) || i < 0 || i > 13) return
  state.section = i
  dialog.close()
  go(6)
}
let repaint
function setRenderer(fn) {
  repaint = fn
}
function render() {
  repaint()
}

export { go, goMonth, openSection, render, setRenderer }
