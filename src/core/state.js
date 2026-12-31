import { today } from './format.js'

function fresh() {
  return { version: 1, month: today(), entries: [], goals: [], reserve: 0, log: [] }
}
const key = 'clair-private-v1'
const state = {
  blank: window.location?.search === '?vide',
  data: fresh(),
  page: 0,
  search: '',
  cat: '',
  kind: '',
  rows: [],
  undo: null,
  saving: false,
  vaultKey: null,
  previous: null,
  expert: false,
  section: 0,
  trial: null,
}
state.month = state.data.month
const version = 'V15.1'
try {
  state.expert = localStorage.getItem('map-view') === 'expert'
} catch {}

function setExpert(value) {
  state.expert = value
  try {
    localStorage.setItem('map-view', value ? 'expert' : 'simple')
  } catch {}
}

export { fresh, key, setExpert, state, version }
