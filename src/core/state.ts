import type { Budget, Row, Scenario } from '../domain/model.js'
interface AppState {
  blank: boolean
  data: Budget
  month: string
  page: number
  search: string
  cat: string
  kind: string
  rows: Row[]
  undo: Budget | null
  saving: boolean
  vaultKey: CryptoKey | null
  previous: string | null
  expert: boolean
  section: number
  trial: { base: Budget; record: Scenario } | null
}
import { today } from './format.js'

function fresh(): Budget {
  return { version: 1, month: today(), entries: [], goals: [], reserve: 0, log: [] }
}
const key = 'map-migration-private-v1'
const state: AppState = {
  month: today(),
  blank: false,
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
const version = 'Test local'
try {
  state.expert = localStorage.getItem('map-migration-view') === 'expert'
} catch {}

function setExpert(value: boolean) {
  state.expert = value
  try {
    localStorage.setItem('map-migration-view', value ? 'expert' : 'simple')
  } catch {}
}

export { fresh, key, setExpert, state, version }
