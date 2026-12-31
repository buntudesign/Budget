import type { Verdict } from '../domain/projects.js'
import type { Goal } from '../domain/model.js'
import { formValues } from '../ui/components.js'
import { $, amount, btn, esc, field, icon, modal } from '../ui/components.js'
import { cents, label, money, uid } from '../core/format.js'
import { state } from '../core/state.js'
import { project, reserveAt, savingsHistory } from '../domain/projects.js'
import { monthOK, shift } from '../domain/budget.js'
import { change } from '../ui/changes.js'

function goal(g: Goal, i: number) {
  let pct = Math.min(100, Math.round((100 * g.saved) / g.cost))
  return `<button class="line" data-do="goal:${i}"><span class="badge">${icon(/voiture|auto/i.test(g.name) ? 'Car' : 'Target', 22)}</span><span class="grow"><b>${esc(g.name)}</b><small>${g.start ? label(g.start) + ' → ' : 'Objectif · '}${label(g.due)}</small></span>${icon('Pencil', 16)}</button><div class="track"><div style="width:${pct}%"></div></div><div class="pair small"><span>${money(g.saved)} sur ${money(g.cost)}</span><b class="pos">${pct} %</b></div>`
}
function verdictBox(v: Verdict, brief = false) {
  const w = v.worst
  const caveat = w?.estimated ? 'Estimation au rythme moyen des mois renseignés.' : v.note
  return `<div class="verdict ${v.status}"><strong>${v.title}</strong><p>${v.text}</p>
 ${caveat && v.status !== 'check' ? `<small>${caveat}</small>` : ''}
 ${
   !brief && w
     ? `<details><summary>Comment MAP calcule ce résultat</summary>
 <p>Échéance analysée · ${label(w.date)} — ${esc(w.names.join(', '))}</p>
 <p>À financer d’ici là, épargne acquise déduite · <b>${money(w.due)}</b><br>Marge cumulée après dépenses et réserve · <b>${money(w.funds)}</b></p>
 <small>Calcul à partir de ${label(state.month).toLowerCase()}, sans solde bancaire initial ni baisse de dépenses supposée. Les projets se partagent la même marge. ${v.past ? 'Les échéances passées sont reportées au mois sélectionné.' : ''}
 ${w.estimated ? 'Après le dernier revenu saisi, MAP prolonge la marge moyenne de ' + money(v.average ?? 0) + ' par mois et tient compte des charges plus élevées déjà prévues.' : ''}
 ${v.note || ''}</small></details>`
     : ''
 }</div>`
}
function projects() {
  const p = project(state.data, state.month),
    active = state.data.goals.some((g) => g.saved < g.cost)
  const sorted = state.data.goals
    .map((g, i) => ({ g, i }))
    .sort(
      (a, b) =>
        Number(a.g.saved >= a.g.cost) - Number(b.g.saved >= b.g.cost) || a.g.due.localeCompare(b.g.due),
    )
  return `<div class="grid"><section class="card"><div class="pair"><h2>Faisabilité</h2>${btn('reserve', 'Réserve', 'Settings2', 'soft')}</div>
 ${state.data.goals.length ? verdictBox(p.verdict) : '<p>Ajoutez un objectif pour voir si votre budget le permet.</p>'}
 ${
   active
     ? `<p>Ce mois-ci, après réserve de ${money(reserveAt(state.data, state.month))} · <b>${money(p.plan[0]!.available)}</b></p>
 ${p.verdict.status === 'bad' ? '<p>Essayez un montant plus bas ou une échéance plus lointaine en ouvrant le projet.</p>' : ''}
 <details><summary>Calendrier d’épargne</summary>
 <small>Rythme régulier indicatif. Ce tableau utilise uniquement les montants saisis, sans prolonger les revenus manquants.</small>
 <div class="table schedule"><table><tr><th>Mois</th><th>Marge</th><th>Cible</th></tr>${p.plan.map((x) => `<tr><td>${label(x.date)}</td><td>${x.income ? money(x.available) : 'À vérifier'}</td><td>${money(x.target)}</td></tr>`).join('')}</table></div></details>
 ${p.cuts.size ? `<details><summary>Simuler des économies</summary><p>Pour suivre le rythme régulier, voici les baisses cumulées simulées sur la période, limitées à 25 % des dépenses ajustables non payées. Elles ne modifient ni le journal ni le verdict.</p>${[...p.cuts].map(([n, v]) => `<div class="pair sp"><span>${esc(n)}</span><b>− ${money(v)}</b></div>`).join('')}</details>` : ''}`
     : ''
 }
 </section><section class="card"><h2>Mes objectifs</h2>${sorted.map(({ g, i }) => goal(g, i)).join('') || '<p class="small">Exemple · acheter une voiture.</p>'}</section></div>`
}
function goalEdit(g?: Goal) {
  function evaluate(f: HTMLFormElement) {
    const x = formValues(f)
    if (
      !monthOK(x.start) ||
      x.start > x.due ||
      !monthOK(x.due) ||
      !cents(x.cost) ||
      !Number.isFinite(cents(x.saved)) ||
      !f.checkValidity()
    )
      return null
    const updated = {
      id: g?.id || uid(),
      name: x.name.trim(),
      cost: cents(x.cost),
      saved: cents(x.saved),
      start: x.start,
      due: x.due,
    }
    const goals = g
      ? state.data.goals.map((a) => (a.id === g.id ? updated : a))
      : [...state.data.goals, updated]
    const verdict = project({ ...state.data, goals }, state.month).verdict
    return { updated, goals, verdict }
  }
  modal(
    g ? 'Actualiser le projet' : 'Nouveau projet',
    field('name', 'Projet', g?.name, 'required maxlength="75" placeholder="Ex. Nouvelle voiture"', 'full') +
      amount('cost', 'Objectif', g?.cost) +
      amount('saved', 'Déjà épargné', g?.saved || 0) +
      field('start', 'Début d’épargne', g?.start || state.month, 'type="month" required') +
      field(
        'due',
        'Dernière épargne',
        g?.due || shift(state.month, 11),
        'type="month" required min="1900-01" max="2199-12"',
      ) +
      '<div class="full" role="status" id="feasible"></div>',
    () => {
      const result = evaluate(f)
      if (!result?.updated.name)
        return alert('Indiquez un coût positif et une fin égale ou postérieure au début.')
      const { updated, goals, verdict } = result
      if (
        verdict.status === 'bad' &&
        !confirm(verdict.title + '. ' + verdict.text + ' Conserver cet objectif malgré tout ?')
      )
        return
      change(
        'Projet · ' + updated.name + ' · ' + money(updated.saved) + ' sur ' + money(updated.cost),
        (d) => {
          d.goals = goals
        },
      )
    },
    g ? btn('delgoal:' + state.data.goals.indexOf(g), 'Retirer', 'Trash2', 'danger') : '',
  )
  const f = $('form')
  function refresh() {
    const result = evaluate(f)
    $('#feasible').innerHTML = result
      ? verdictBox(result.verdict, true)
      : '<small>Renseignez le projet, le montant et la date pour tester votre budget.</small>'
  }
  if (typeof f.querySelector === 'function') {
    f.oninput = refresh
    refresh()
  }
}
function safety() {
  modal(
    'Marge de sécurité',
    amount('reserve', 'Réserve mensuelle', state.data.reserve) +
      `<small>Dates incluses. Laissez vide pour une réserve permanente.</small>` +
      field('start', 'Début', state.data.reserveStart, 'type="month"') +
      field('end', 'Dernier mois d’épargne', state.data.reserveEnd, 'type="month"'),
    (x) => {
      if (x.start && x.end && x.start > x.end) return alert('La fin doit suivre le début.')
      change('Réserve · ' + money(cents(x.reserve)), (d) =>
        Object.assign(d, { reserve: cents(x.reserve), reserveStart: x.start, reserveEnd: x.end }),
      )
    },
  )
}

export { goalEdit, projects, safety, verdictBox }

const shortDate = (date: string) => date.split('-').reverse().join('/')
export function savingsPanel() {
  const history = savingsHistory(state.data, state.month)
  const latest = history[0]
  return `<section class="tip sp">
  <div class="pair"><b>Épargne disponible</b>${btn('savings', latest ? 'Actualiser' : 'Renseigner', 'PiggyBank', 'soft')}</div>
  ${latest ? `<div class="pair"><strong class="pos">${money(latest[1])}</strong>${btn('savings:' + latest[0], 'Au ' + shortDate(latest[0]), 'Pencil', 'link')}</div>` : '<p class="small">Aucun solde renseigné à cette date.</p>'}
  <small>Solde déclaré, hors revenus et dépenses du mois.</small>
  ${history.length > 1 ? `<details><summary>Historique des soldes</summary>${history.map(([date, value]) => btn('savings:' + date, shortDate(date) + ' · ' + money(value), 'Pencil', 'line')).join('')}</details>` : ''}
  </section>`
}
export function editSavings(original?: string) {
  const now = new Date()
  const today = [
    now.getFullYear(),
    String(now.getMonth() + 1).padStart(2, '0'),
    String(now.getDate()).padStart(2, '0'),
  ].join('-')
  const lastDay = new Date(Date.UTC(+state.month.slice(0, 4), +state.month.slice(5), 0))
    .toISOString()
    .slice(0, 10)
  const date = original ?? (lastDay < today ? lastDay : today)
  const existing = state.data.savings?.[date]
  modal(
    'Épargne disponible',
    field('date', 'Date du solde', date, `type="date" min="1900-01-01" max="${today}" required`) +
      amount('balance', 'Solde disponible', existing) +
      '<p class="small full">Indiquez le montant total disponible à cette date. Chaque nouveau solde remplace le précédent à partir de sa date. Les versements du budget et l’épargne des projets restent séparés.</p>',
    (values) => {
      const day = values.date!,
        value = cents(values.balance)
      if (!monthOK(day.slice(0, 7)) || day > today || !Number.isSafeInteger(value) || value < 0)
        return alert('Vérifiez la date et le solde.')
      const previous = state.data.savings?.[day]
      if (
        previous != null &&
        day !== original &&
        !confirm(
          'Remplacer le solde du ' +
            shortDate(day) +
            ' de ' +
            money(previous) +
            ' par ' +
            money(value) +
            ' ?',
        )
      )
        return
      return change(
        'Épargne disponible au ' + shortDate(day) + ' · ' + money(value),
        (d) => {
          d.savings ??= {}
          if (original && original !== day) delete d.savings[original]
          d.savings[day] = value
        },
        day.slice(0, 7) > state.month ? day.slice(0, 7) : state.month,
      )
    },
    original ? btn('removeSavings:' + original, 'Supprimer', 'Trash2', 'danger') : '',
  )
}
export function removeSavings(date: string) {
  if (confirm('Supprimer le solde du ' + shortDate(date) + ' ?'))
    void change('Suppression du solde d’épargne du ' + shortDate(date), (d) => delete d.savings?.[date])
}
