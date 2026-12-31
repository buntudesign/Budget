import { setup } from './settings.js'
import type { Row, Summary } from '../domain/model.js'
import { state } from '../core/state.js'
import { $, btn, dialog, field, icon, modal } from '../ui/components.js'
import { cents, label, money, plain } from '../core/format.js'
import { change } from '../ui/changes.js'
import { project, reserveAt } from '../domain/projects.js'
import { accountSummary, isMealCard, isCard, totals } from '../domain/budget.js'

function opening() {
  if (state.data.accounts?.length) return setup(0, true)
  const v = state.data.openings?.[state.month]
  modal(
    'Solde de début de mois',
    field(
      'base',
      label(state.month) + ' · €',
      v == null ? '' : v / 100,
      'inputmode="text" pattern="-?[0-9]{1,9}([,.][0-9]{1,2})?"',
      'full',
    ) +
      '<small class="full">Indiquez le solde avant la première opération du mois. Laissez vide si vous ne le connaissez pas. Ce montant sert aux alertes de trésorerie.</small>',
    (x) =>
      change('Solde initial · ' + label(state.month), (d) => {
        d.openings ??= {}
        if (x.base === '') delete d.openings[state.month]
        else d.openings[state.month] = cents(x.base)
      }),
  )
}
function diagnosis(t: Summary) {
  const { accounts, pending } = accountSummary(state.data, state.month, t.rows)
  const tracked = accounts.length > 0
  const base = tracked
    ? accounts.every((a) => a.opening != null)
      ? accounts.reduce((v, a) => v + a.opening!, 0)
      : undefined
    : state.data.openings?.[state.month]
  const real = base == null ? null : base + (tracked ? accounts.reduce((v, a) => v + a.paid, 0) : t.paid)
  const end = base == null ? null : base + (tracked ? accounts.reduce((v, a) => v + a.net, 0) : t.balance)
  const bills = t.rows.filter((e) => e.kind === 'expense' && e.actual == null)
  const over = t.rows.filter((e) => e.kind === 'expense' && e.actual != null && e.actual > e.plan)
  const due = bills.reduce((a, e) => a + e.value, 0)
  const alerts = []
  if (tracked && pending.length)
    alerts.push('Soldes partiels · ' + pending.length + ' opération(s) à affecter dans Mon budget.')
  if (accounts.length > 1 && accounts.some((a) => a.opening != null && a.opening + a.net < 0))
    alerts.push('Au moins un compte risque de finir le mois à découvert. Consultez Mes comptes.')
  if (real != null && real < 0) alerts.push('Solde pointé négatif de ' + money(-real))
  if (end != null && end < 0) alerts.push('Découvert prévu en fin de mois de ' + money(-end))
  else if (t.balance < 0) alerts.push('Dépenses supérieures aux revenus de ' + money(-t.balance))
  if (over.length)
    alerts.push('Dépassements du prévu · ' + money(over.reduce((a, e) => a + e.value - e.plan, 0)))
  if (base != null && (!tracked || !pending.length)) {
    let balance = base,
      low = base,
      day = 0
    for (let n = 1; n <= 31; n++) {
      for (const e of t.rows)
        if (e.day === n && (!tracked || !isMealCard(e)))
          balance += e.kind === 'income' ? e.value : e.kind === 'expense' ? -e.value : 0
      if (balance < low) {
        low = balance
        day = n
      }
    }
    if (day && low < 0)
      alerts.push(
        'Risque le ' +
          day +
          ' · ' +
          money(low) +
          ' selon les dates prévues' +
          (t.rows.some((e) => !e.day && ['expense', 'income'].includes(e.kind) && e.value)
            ? ' (hors opérations sans date)'
            : ''),
      )
  }
  if (!t.income && t.expense) alerts.push('Aucun revenu renseigné')
  if (end != null && end >= 0 && end < reserveAt(state.data, state.month))
    alerts.push('Marge de sécurité insuffisante')
  return { base, real, end, bills, over, due, alerts }
}
function insights(t: Summary) {
  const a = diagnosis(t)
  return `<section class="card"><div class="pair"><h2>${icon('Bell')} Trésorerie</h2>${btn('chat', 'Discuter', 'Lightbulb', 'soft')}</div>
 ${a.alerts.map((s) => '<p class="neg">' + s + '</p>').join('')}
 <p>Reste à payer · <b>${money(a.due)}</b></p>
 ${a.base == null ? '<small>Ajoutez le solde initial pour estimer un découvert.</small>' : '<p>Solde pointé · <b>' + money(a.real!) + '</b><br>Fin de mois estimée · <b>' + money(a.end!) + '</b></p>'}
 ${btn('opening', a.base == null ? 'Ajouter le solde initial' : 'Solde initial · ' + money(a.base), 'Wallet', 'link')}</section>`
}
function answer(q: string, t: Summary) {
  const a = diagnosis(t),
    norm = plain,
    s = norm(q)
  const top = (arr: Row[]) =>
    arr
      .slice()
      .sort((x, y) => y.value - x.value)
      .slice(0, 4)
      .map((e) => e.name + ' (' + money(e.value) + ')')
      .join(', ')
  const spend = t.rows.filter((e) => e.kind === 'expense')
  const reductions = [...t.flex].sort((a, b) => b[1] - a[1]).slice(0, 3)
  const advice = reductions.length
    ? 'Si vous réduisez de 10 % les dépenses ajustables non payées de ces postes, vous économisez environ ' +
      money(Math.round(reductions.reduce((sum, e) => sum + e[1], 0) * 0.1)) +
      ' · ' +
      reductions.map((e) => e[0]).join(', ') +
      '.'
    : 'Aucune dépense ajustable en attente. Vérifiez les abonnements et marquez les dépenses modulables dans le journal.'
  if (/projet|objectif|financ|realisable/.test(s)) {
    if (!state.data.goals.length)
      return 'Ajoutez un objectif dans Projets pour vérifier votre capacité à le financer.'
    const v = project(state.data, state.month).verdict
    return [v.title, v.text, v.note].filter(Boolean).join(' ')
  }
  if (!t.rows.length)
    return 'Aucune opération en ' + label(state.month) + '. Ajoutez vos revenus et dépenses dans le journal.'
  if (/amex|american express|debit differe/.test(s)) {
    const c = t.rows.find(isCard)
    return c
      ? 'Débit différé · ' +
          money(c.value) +
          (c.composed
            ? ' dont ' + (top(t.rows.filter((e) => e.included)) || 'aucun achat')
            : ' au montant manuel. Ouvrez la ligne pour choisir les achats du mois.')
      : 'Ouvrez Carte à débit différé dans le menu.'
  }
  if (/econom|amelior|redui|baisser|conseil/.test(s)) return advice
  if (/reste a payer|a venir|prochain|encore a payer/.test(s))
    return a.bills.length
      ? 'Il reste ' + money(a.due) + ' à payer. Principaux postes · ' + top(a.bills)
      : 'Tout est pointé pour ce mois.'
  const match = t.rows.find((e) => e.name.length > 3 && s.includes(norm(e.name)))
  if (match)
    return (
      match.name +
      ' · ' +
      money(match.value) +
      (match.included ? ' inclus dans le débit différé' : match.actual == null ? ' prévu' : ' pointé') +
      '.'
    )
  if (/revenu|salaire|rentre/.test(s))
    return 'Revenus du mois · ' + money(t.income) + '. ' + top(t.rows.filter((e) => e.kind === 'income'))
  if (
    /solde|decouvert|pourquoi|depens|budget|bilan|situation|va pas|alerte|deficit|rouge|argent|reste/.test(s)
  ) {
    const pending =
      t.income - t.rows.filter((e) => e.kind === 'income').reduce((n, e) => n + (e.actual ?? 0), 0)
    return [
      a.alerts.join('. '),
      a.base == null
        ? 'Sans solde initial, je ne peux pas confirmer un découvert.'
        : 'Solde initial ' +
          money(a.base) +
          ', pointé ' +
          money(a.real!) +
          ', fin de mois estimée ' +
          money(a.end!) +
          '.',
      'Revenus ' + money(t.income) + ' moins dépenses ' + money(t.expense) + ' = ' + money(t.balance) + '.',
      'À encaisser ' + money(pending) + ' · À payer ' + money(a.due) + '.',
      spend.length ? 'Principales dépenses · ' + top(spend) : '',
      a.over.length
        ? 'Au-dessus du prévu · ' + a.over.map((e) => e.name + ' +' + money(e.value - e.plan)).join(', ')
        : '',
      advice,
    ]
      .filter(Boolean)
      .join('\n')
  }
  return 'Je peux expliquer le solde, les revenus, les dépenses à venir, Débit différé ou les économies possibles. Vous pouvez aussi saisir le nom d’une opération.'
}
function chat() {
  const t = totals(state.data, state.month)
  modal(
    'Discuter avec MAP',
    `<small>${label(state.month)} · Réponses automatiques locales à partir du journal, sans connexion bancaire.</small>
 <div id="thread" role="log"></div><div class="prompts">${['Pourquoi ce solde ?', 'Reste à payer ?', 'Comment économiser ?', 'Mes projets', 'Débit différé'].map((q) => '<button class="soft" type="button">' + q + '</button>').join('')}</div>
 <form id="ask" class="row"><input aria-label="Question" required placeholder="Posez votre question…" maxlength="300"><button class="primary">Envoyer</button></form>`,
  )
  const log = $('#thread'),
    input = $('#ask input')
  function ask(q: string) {
    if (!q.trim()) return
    for (const [text, cls] of [
      [q, 'question'],
      [answer(q, t), 'tip'],
    ] as const) {
      const p = document.createElement('p')
      p.className = cls
      p.textContent = text
      log.append(p)
    }
    log.scrollTop = log.scrollHeight
    input.value = ''
  }
  $('#ask').onsubmit = (e) => {
    e.preventDefault()
    ask(input.value)
  }
  dialog
    .querySelectorAll<HTMLButtonElement>('.prompts button')
    .forEach((b) => (b.onclick = () => ask(b.textContent ?? '')))
  ask('Bilan du mois')
}

export { answer, chat, diagnosis, insights, opening }
