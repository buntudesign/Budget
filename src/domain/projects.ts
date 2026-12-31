import type { Budget } from './model.js'
interface Period {
  income: number
  monthly: [string, number][]
  date: string
  target: number
  available: number
  need: number
  empty: boolean
}
interface Deadline {
  date: string
  gap: number
  due: number
  funds: number
  estimated: boolean
  names: string[]
  months: number
}
export interface Verdict {
  title: string
  text: string
  status: string
  note?: string
  average?: number
  low?: { date: string; gap: number } | null
  past?: boolean
  worst?: Deadline | null
}
import { distance, shift, totals } from './budget.js'
import { label, money } from '../core/format.js'

function project(db: Budget, m: string) {
  const goals = db.goals.filter((g) => g.saved < g.cost)
  const count = Math.max(1, ...goals.map((g) => distance(m, g.due) + 1))
  let gap = 0,
    net = 0,
    peakMonth = m,
    plan: Period[] = [],
    cuts = new Map<string, number>()
  for (let n = 0; n < count; n++) {
    const date = shift(m, n),
      t = totals(db, date)
    const target = goals.reduce((sum, g) => {
      const offset = Math.max(0, g.start ? distance(m, g.start) : 0),
        term = Math.max(1, distance(m, g.due) + 1 - offset),
        left = g.cost - g.saved
      return (
        sum +
        (n < offset || n - offset >= term ? 0 : Math.floor(left / term) + (n - offset < left % term ? 1 : 0))
      )
    }, 0)
    const monthly: [string, number][] = [],
      available = t.balance - reserveAt(db, date)
    net += available - target
    let need = Math.max(0, -net)

    if (need > 0) {
      for (const [name, v] of [...t.flex].sort((a, b) => b[1] - a[1])) {
        const part = Math.min(need, Math.floor(v * 0.25))
        if (!part) continue
        monthly.push([name, part])
        cuts.set(name, (cuts.get(name) || 0) + part)
        need -= part
        net += part
        gap += part
      }
    }
    if (need > 0 && (!plan.length || need > Math.max(...plan.map((p) => p.need)))) peakMonth = date
    plan.push({ income: t.income, monthly, date, target, available, need, empty: !t.income })
  }
  return {
    verdict: outlook(db, m, plan),
    plan,
    cuts,
    gap,
    peakMonth,
    missing: Math.max(...plan.map((p) => p.need)),
    empty: plan.some((p) => p.empty),
  }
}
// Test the money actually due at each deadline, independently of the ideal monthly pace.
function outlook(db: Budget, start: string, plan: Period[]): Verdict {
  const goals = db.goals.filter((g) => g.saved < g.cost)
  if (!goals.length)
    return { status: 'done', title: 'Objectifs atteints', text: 'Tous les projets sont financés.' }
  const last = plan.findLastIndex((x) => x.income > 0)
  const unknown = plan.findIndex((x) => !x.income)
  const note = unknown < 0 ? '' : 'Revenus à vérifier dès ' + label(plan[unknown]!.date).toLowerCase() + '.'
  if (last < 0)
    return {
      status: 'check',
      title: 'Revenus à renseigner',
      text: 'Aucun revenu sur la période. Ajoutez vos revenus pour évaluer ce projet.',
    }
  const average = Math.floor(
    plan.slice(0, last + 1).reduce((sum, x) => sum + x.available + reserveAt(db, x.date), 0) / (last + 1),
  )
  const averageIncome = Math.floor(plan.slice(0, last + 1).reduce((sum, r) => sum + r.income, 0) / (last + 1))
  const past = goals.some((g) => g.due < start)
  let funds = 0,
    due = 0,
    worst: Deadline | null = null,
    low = null
  const pending = goals
    .map((g) => ({ ...g, left: g.cost - g.saved }))
    .sort((a, b) => a.due.localeCompare(b.due))
  let debt = 0
  for (const [i, x] of plan.entries()) {
    // For an uncovered tail, compare against the observed net pace, respecting larger scheduled charges.
    const projected =
      i > last ? Math.min(average - reserveAt(db, x.date), averageIncome + x.available) : x.available
    funds += projected
    let free = Math.max(0, projected - debt)
    debt = Math.max(0, debt - projected)
    for (const g of pending) {
      if ((g.start && x.date < g.start) || (g.due < x.date && i > 0)) continue
      const take = Math.min(free, g.left)
      g.left -= take
      free -= take
    }
    const group = goals.filter((g) => (g.due < start ? start : g.due) === x.date)
    for (const g of group) due += g.cost - g.saved
    const unmet = pending.filter((g) => g.due <= x.date).reduce((s, g) => s + g.left, 0)
    const gap = Math.max(due - funds, unmet)
    if (group.length && (!worst || gap > worst.gap))
      worst = {
        gap,
        due,
        funds: gap > 0 ? due - gap : funds,
        date: x.date,
        months: Math.max(
          1,
          i + 1 - Math.min(...group.map((g) => (g.start ? Math.max(0, distance(start, g.start)) : 0))),
        ),
        names: group.map((g) => g.name),
        estimated: i > last,
      }
    if (gap > 0 && (!low || gap > low.gap)) low = { date: x.date, gap }
  }
  if (!worst) throw Error('Échéance invalide')
  const multi = goals.length > 1
  const who = multi ? 'Ensemble des projets' : 'Projet'
  const details = { worst, note, average, low, past }
  if (
    worst.gap > 0 &&
    unknown >= 0 &&
    unknown < last &&
    unknown < worst.months &&
    worst.due <= averageIncome * worst.months
  )
    return {
      ...details,
      status: 'check',
      title: 'Prévision incomplète',
      text: note + ' Avec les montants saisis, il manquerait ' + money(worst.gap) + '.',
    }
  if (worst.gap > 0) {
    const extra = Math.ceil(worst.gap / worst.months)
    return {
      ...details,
      status: 'bad',
      title: who + ' hors budget à ce rythme',
      text:
        'Il manquerait ' +
        money(worst.gap) +
        ' en ' +
        label(worst.date).toLowerCase() +
        ', soit ' +
        money(extra) +
        ' de plus à dégager par mois en moyenne.',
    }
  }
  if (past)
    return {
      ...details,
      status: 'check',
      title: 'Échéance dépassée',
      text: 'Actualisez la date ou l’épargne déjà constituée.',
    }
  if (unknown >= 0)
    return {
      ...details,
      status: 'check',
      title: 'Prévision incomplète',
      text: note + ' La faisabilité reste à confirmer.',
    }
  if (plan.every((x) => x.income === x.available + reserveAt(db, x.date)))
    return {
      ...details,
      status: 'check',
      title: 'Dépenses à vérifier',
      text: 'Aucune dépense saisie. Ajoutez vos charges avant de valider la faisabilité.',
    }
  if (low)
    return {
      ...details,
      status: 'check',
      title: 'Trésorerie à surveiller',
      text:
        'Les échéances sont couvertes, mais il manquerait ' +
        money(low.gap) +
        ' en ' +
        label(low.date).toLowerCase() +
        ' avant les prochaines rentrées.',
    }
  return {
    ...details,
    status: 'ok',
    title: multi ? 'Projets réalisables' : 'Projet réalisable',
    text:
      'Les marges prévues couvrent ' + (multi ? 'toutes les échéances.' : 'l’objectif à la date choisie.'),
  }
}

function reserveAt(db: Budget, date: string) {
  return (db.reserveStart && date < db.reserveStart) || (db.reserveEnd && date > db.reserveEnd)
    ? 0
    : db.reserve
}

export { project, reserveAt }

export function savingsHistory(db: Budget, month: string) {
  return Object.entries(db.savings ?? {})
    .filter(([date]) => date.slice(0, 7) <= month)
    .sort(([a], [b]) => b.localeCompare(a))
}
