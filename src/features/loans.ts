import { formValues } from '../ui/components.js'
import { isCard, monthOK, oneMonth, rawItems, shift, totals } from '../domain/budget.js'
import { state } from '../core/state.js'
import { reserveAt } from '../domain/projects.js'
import { $, amount, btn, dialog, esc, field, modal, opt, select } from '../ui/components.js'
import { cents, euros, label, money, uid } from '../core/format.js'
import { amortize, loanLeft } from '../domain/loans.js'
import { change } from '../ui/changes.js'

function allocate() {
  const total = totals(state.data, state.month),
    limit = Math.max(0, total.balance - reserveAt(state.data, state.month)),
    loans = state.data.loans || []
  modal(
    'Affecter le reste',
    `<div class="full tip">Disponible après réserve · <b>${money(limit)}</b><small>Crée une prévision pour ${label(state.month)}. Aucun virement bancaire ne sera effectué.</small></div>` +
      select(
        'dest',
        'Destination',
        opt('save', 'Épargne', 'save') +
          loans
            .map((l, i) =>
              opt(
                String(i),
                'Remboursement anticipé · ' +
                  esc(l.name) +
                  ' · ' +
                  money(loanLeft(state.data, l, state.month)),
                null,
              ),
            )
            .join(''),
        'full',
      ) +
      amount('sum', 'Montant', limit) +
      field('day', 'Jour', '', 'type="number" min="1" max="31"') +
      `<p id="afterSum" class="full"></p>${loans.length ? '' : btn('loans', 'Ajouter un emprunt', '', 'soft')}`,
    (x) => {
      const value = cents(x.sum),
        loan = loans[+x.dest]
      if (!value || value > limit) return alert('Le montant doit rester dans la marge disponible.')
      if (loan) {
        const pending = rawItems(state.data, state.month)
          .filter((t) => t.prepay === loan.id && t.actual == null)
          .reduce((sum, t) => sum + t.plan, 0)
        if (value > loanLeft(state.data, loan, state.month) - pending)
          return alert(
            'Le montant dépasse le capital restant après les remboursements anticipés déjà prévus.',
          )
      }
      const name = loan ? 'Remboursement anticipé · ' + loan.name : 'Mise de côté'
      change(name + ' · ' + money(value), (d) =>
        d.entries.push(
          oneMonth(
            {
              id: uid(),
              kind: 'expense',
              name,
              cat: loan ? 'Crédits et dettes' : 'Épargne',
              plan: value,
              day: +x.day,
              prepay: loan?.id,
              allocation: true,
            },
            state.month,
          ),
        ),
      )
    },
  )
  const input = dialog.querySelector<HTMLInputElement>('[name=sum]')!
  input.oninput = () =>
    ($('#afterSum').textContent =
      'Reste prévisionnel après affectation · ' + money(total.balance - cents(input.value)))
  input.dispatchEvent(new Event('input'))
}
function loansPage() {
  const loans = state.data.loans || []
  modal(
    'Emprunts en cours',
    `<div class="pair"><b>Capital restant · ${money(loans.reduce((s, l) => s + loanLeft(state.data, l, state.month), 0))}</b>${btn('loan', 'Ajouter', 'Plus', 'primary')}</div><p class="small">Au terme de ${label(state.month)}, après les paiements pointés. Les remboursements anticipés sont déduits du capital une fois en réel.</p>
 ${loans.map((l, i) => `<button class="line" data-do="loan:${i}"><span class="grow"><b>${esc(l.name)}</b><small>${l.term} mois · ${l.custom ? 'Tableau personnel' : l.rate + ' %'}</small></span><b>${money(loanLeft(state.data, l, state.month))}</b></button>`).join('') || '<p>Ajoutez un crédit et associez sa mensualité au journal.</p>'}
 ${btn('allocate', 'Affecter le reste', '', 'soft')}`,
  )
}
function loanForm(index: number) {
  const loan = state.data.loans?.[index],
    choices = rawItems(state.data, state.month).filter(
      (x) => x.kind === 'expense' && !isCard(x) && !x.prepay && !x.autoLoan,
    )
  const pick = loan?.payment || 'auto'
  modal(
    loan ? 'Modifier l’emprunt' : 'Nouvel emprunt',
    field('name', 'Organisme ou libellé', loan?.name, 'required maxlength="75"', 'full') +
      amount('capital', 'Capital de départ', loan?.capital) +
      field('start', 'Première échéance', loan?.start || state.month, 'type="month" required') +
      select(
        'mode',
        'Tableau',
        opt('auto', 'Mensualités constantes', loan?.custom ? 'custom' : 'auto') +
          opt('custom', 'Tableau personnel', loan?.custom ? 'custom' : 'auto'),
        'full',
      ) +
      `<div class="fields full" id="autoLoan">${field('term', 'Durée en mois', loan?.term || 12, 'type="number" min="1" max="600" required')}${field('rate', 'Taux annuel (%)', loan?.rate || 0, 'inputmode="decimal" required')}</div>
 <label class="full" id="customLoan">Une ligne par mois · capital remboursé et intérêts en euros<textarea name="schedule" rows="5" placeholder="100,00 ; 3,50&#10;100,00 ; 1,75">${esc(loan?.custom?.map((x) => euros(x.capital) + ' ; ' + euros(x.interest)).join('\n'))}</textarea></label>` +
      select(
        'payment',
        'Mensualité dans le journal',
        opt('auto', 'Créer les échéances', pick) +
          choices.map((x) => opt(esc(x.id), 'Lier à ' + esc(x.name) + ' · ' + money(x.plan), pick)).join('') +
          (loan && pick !== loan.id && !choices.some((x) => x.id === pick)
            ? opt(esc(pick), 'Conserver le lien', pick)
            : ''),
        'full',
      ) +
      `<div id="loanPreview" class="full"></div><small class="full">Estimation hors assurance et frais, à partir du capital saisi. Si la mensualité existe déjà, liez-la pour éviter un doublon. Après un remboursement anticipé, actualisez le tableau avec celui du prêteur.</small>`,
    () => {
      try {
        const l = read(),
          plan = amortize(l)
        if (!l.name) throw Error('Indiquez un libellé.')
        if (state.data.loans?.some((a) => a.id !== l.id && a.payment === l.payment))
          throw Error('Cette ligne est déjà liée à un crédit.')
        if (
          loan &&
          loan.payment !== l.payment &&
          state.data.entries.some((x) => x.id === loan.payment && x.actual != null)
        )
          throw Error('Conservez le lien existant pour préserver les paiements réels.')
        change('Emprunt · ' + l.name, (d) => {
          d.loans ??= []
          if (loan) d.loans[index] = l
          else d.loans.push(l)
          d.entries = d.entries.filter((x) => x.autoLoan !== l.id || x.actual != null)
          if (l.payment === l.id)
            for (const x of plan) {
              if (rawItems(d, x.date).some((t) => t.id === l.id && t.actual != null)) continue
              d.entries.push(
                oneMonth(
                  {
                    id: l.id,
                    autoLoan: l.id,
                    name: l.name,
                    cat: 'Crédits et dettes',
                    kind: 'expense',
                    plan: x.total,
                  },
                  x.date,
                ),
              )
            }
        })
      } catch (e) {
        alert(e instanceof Error ? e.message : 'Erreur')
      }
    },
    btn('loans', 'Retour', '', 'soft'),
  )
  const f = $('form'),
    id = loan?.id || uid()
  function read() {
    const x = formValues(f),
      capital = cents(x.capital)
    const custom =
      x.mode === 'custom'
        ? x.schedule
            .trim()
            .split(/\r?\n/)
            .map((line) => {
              const a = line.trim().split(/\s*;\s*|\s+/)
              if (
                !/^\d+([,.]\d{1,2})?$/.test(a[0] ?? '') ||
                a.length > 2 ||
                (a[1] && !/^\d+([,.]\d{1,2})?$/.test(a[1]))
              )
                throw Error('Exemple de ligne · 100,00 ; 3,50')
              return { capital: cents(a[0]), interest: cents(a[1] || 0) }
            })
        : null
    const term = custom?.length || +x.term,
      rate = custom ? 0 : Number(x.rate.replace(',', '.'))
    if (
      !Number.isInteger(term) ||
      term < 1 ||
      term > 600 ||
      !monthOK(x.start) ||
      !monthOK(shift(x.start, term - 1)) ||
      !Number.isFinite(rate) ||
      rate < 0 ||
      rate > 100 ||
      !Number.isSafeInteger(capital) ||
      capital <= 0
    )
      throw Error('Vérifiez le capital, le taux et la durée.')
    return {
      id,
      name: x.name.trim(),
      capital,
      term,
      rate,
      custom,
      start: x.start,
      payment: x.payment === 'auto' ? id : x.payment,
    }
  }
  function preview() {
    const custom = f.elements.mode.value === 'custom'
    $('#autoLoan').style.display = custom ? 'none' : 'grid'
    $('#customLoan').style.display = custom ? 'grid' : 'none'
    f.elements.rate.disabled = f.elements.term.disabled = custom
    try {
      const l = read(),
        plan = amortize(l)
      $('#loanPreview').innerHTML =
        `<b>${money(plan[0]!.total)} à la première échéance</b> · intérêts ${money(plan.reduce((s, x) => s + x.interest, 0))}
   <div class="table loanTable"><table><tr><th>Mois</th><th>À payer</th><th>Capital</th><th>Intérêts</th><th>Reste prévu</th></tr>${plan.map((x) => `<tr><td>${label(x.date)}</td><td>${money(x.total)}</td><td>${money(x.capital)}</td><td>${money(x.interest)}</td><td>${money(x.left)}</td></tr>`).join('')}</table></div>`
    } catch (e) {
      $('#loanPreview').textContent = e instanceof Error ? e.message : 'Erreur'
    }
  }
  f.oninput = preview
  preview()
}

export { allocate, loanForm, loansPage }
