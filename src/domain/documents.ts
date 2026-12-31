import type { Balance } from './loans.js'
import { monthOK, shift } from './budget.js'
import type { Operation } from './model.js'
import { euroText, plain } from '../core/format.js'
import { parseTicket, receiptQuantity } from './receipts.js'

const kinds = [
  'Fiche de paie',
  'Ticket de caisse',
  'Relevé bancaire',
  'Facture',
  'Autre document',
  'Relevé American Express',
] as const
function readDate(str: string, month: string) {
  const t = plain(str)
  const iso = t.match(/\b(20\d\d)-(\d\d)-(\d\d)\b/)
  if (iso) return iso[0]
  const months = 'janvier fevrier mars avril mai juin juillet aout septembre octobre novembre decembre'.split(
    ' ',
  )
  const a = t.match(/\b(\d{1,2})\s+([a-z]+)\s+(20\d\d)\b/)
  const b = t.match(/\b(\d{1,2})[/-](\d{1,2})(?:[/-](\d{4}|\d\d))?\b/)
  const [day, mo, yr]: readonly [string, number, string] =
    a && months.includes(a[2]!)
      ? [a[1]!, months.indexOf(a[2]!) + 1, a[3]!]
      : b
        ? [b[1]!, +b[2]!, b[3]! || month.slice(0, 4)]
        : (['', 0, ''] as const)
  return mo >= 1 && mo <= 12 && +day >= 1 && +day <= 31
    ? (yr.length === 2 ? '20' : '') + yr + '-' + String(mo).padStart(2, '0') + '-' + day.padStart(2, '0')
    : ''
}
function detectType(txt: string) {
  const t = plain(txt)
  if (
    /american express|\bamex\b/.test(t.slice(0, 500)) &&
    /date (?:de |d )?(?:l )?(?:operation|transaction|traitement)|releve (?:de votre carte|american express)|achats et debits/.test(
      t,
    )
  )
    return kinds[5]
  if (
    !/facture|bulletin|releve bancaire/.test(t) &&
    /\b(caisse|selfscan|ticket|auchan|carrefour|aldi|lidl|leclerc|intermarche|monoprix|super u|picard)\b/.test(
      t,
    ) &&
    /^(total|net a payer|montant ttc)\b/m.test(t) &&
    readReceipt(txt).rows.length
  )
    return kinds[1]
  if (/ticket de caisse|selfscan|caisse.*ticket|article[;\t]/.test(t)) return kinds[1]
  if (
    /bulletin (de )?(paie|salaire)|net (a payer|paye|verse)|prelevement a la source/.test(t) &&
    !/facture/.test(t)
  )
    return kinds[0]
  if (
    /releve (de |bancaire)|debit.{1,24}credit|date[;\t].*(montant|libelle)|solde (au|initial|precedent)/.test(
      t,
    )
  )
    return kinds[2]
  if (/facture|total ttc|montant ttc/.test(t)) return kinds[3]
  if (/ticket|caisse|selfscan|article[;\t]|tva.*brut/.test(t) || readReceipt(txt).rows.length >= 2)
    return kinds[1]
  return kinds[4]
}
function readReceipt(txt: string) {
  const rows = []
  let total = null
  for (let l of txt.split(/\r?\n/)) {
    l = l
      .trim()
      .replace(/["“”]/g, '')
      .replace(/\s*(€|EUR)$/i, '')
      .replace(/(\d)[.,]\s+(\d\d)\b/g, '$1,$2')
    const t = plain(l)
    if (/^(?:total(?!.*remise)|net a payer|montant (?:ttc|a payer))\b/.test(t)) {
      const value = l.match(/([\d ]+[,.]\d\d)\s*$/)
      if (value) {
        total = euroText(value[1]!)
        break
      }
    }
    if (
      !l ||
      /^(?:tot|sous.total|tva|cb\b|carte|rendu|especes|monnaie|paiement|date|tel|www|remise|caisse|ticket|montant|avoir|econom|article[;\t])/.test(
        t,
      ) ||
      /\s[-−]\s*\d+[,.]\d\d$/.test(l) ||
      !/[a-z]/i.test(t)
    )
      continue
    try {
      const row = receiptQuantity(parseTicket(l)[0]!)
      if (row[0].length && rows.length < 500) rows.push(row)
    } catch {}
  }
  return { rows, total }
}
function classify(name: string, income: boolean) {
  const t = plain(name)
  if (income) return 'Revenus'
  const rules: [RegExp, string][] = [
    [/auchan|carrefour|lidl|leclerc|intermarche|supermarche|alimentation|picard|aldi/, 'Courses'],
    [/loyer|electric|edf|engie|gaz |eau |enedis|energie/, 'Logement et énergie'],
    [/train|sncf|ilevia|ratp|tgv/, 'Transports'],
    [/ct(lm|m)|cetelem|credit |pret /, 'Crédits et dettes'],
    [/american express|amex/, 'Carte à débit différé'],
    [/assurance|mutuelle/, 'Assurances et mutuelle'],
    [/netflix|spotify|disney|prime video/, 'Abonnements'],
    [/telecom|orange|sfr|mobile|bouygues|freebox/, 'Télécoms'],
    [/pharma|medecin|hopital/, 'Santé'],
    [/restaurant|resto|pizzeria/, 'Sorties et restaurants'],
    [/carburant|station|essence|totalenergies/, 'Carburant et voiture'],
    [/frais bancaire|agios|commission/, 'Banque et incidents'],
  ]
  return rules.find(([rx]) => rx.test(t))?.[1] || 'Autres achats'
}
function operations(text: string, type: string, month: string) {
  const lines = text
    .split(/\r?\n/)
    .map((x) => x.trim())
    .filter(Boolean)
  const res: Operation[] = [],
    deferred = type === kinds[5],
    bank = type === kinds[2] || deferred,
    pay = type === kinds[0]
  function add(name: string, v: number, date: string, unknown = false) {
    if (!Number.isSafeInteger(v) || !v || Math.abs(v) > 1e11) return
    if (deferred) {
      if (
        /paiement recu|prelevement (?:automatique|recu|de votre)|reglement recu|merci pour votre|solde precedent|payment received|^total\b/.test(
          plain(name),
        )
      )
        return
      unknown = unknown || /remboursement|avoir\b|refund/.test(plain(name))
      v = -Math.abs(v)
    }
    res.push({
      name: name.trim().slice(0, 180),
      date: date || month + '-01',
      value: Math.abs(v),
      kind: v > 0 ? 'income' : 'expense',
      cat: classify(name, v > 0),
      unknown,
    })
  }
  if (bank) {
    let header: string[] | undefined
    let comma = false
    for (let l of lines) {
      if (deferred) {
        if (/^"?date.*,(?:.*)(?:montant|amount)/i.test(l) && !/[;\t]/.test(l)) comma = true
        if (comma && l.length < 5000) l = l.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/).join(';')
        l = l
          .replace(
            /\b(\d{1,2})\s+(janv?(?:ier)?|f[eé]v(?:r|rier)?|mars?|avr(?:il)?|mai|juin|juil(?:let)?|ao[uû]t|sept?(?:embre)?|oct(?:obre)?|nov(?:embre)?|d[eé]c(?:embre)?)\.?(?:\s+(20\d\d))?(?=\s|$|;)/gi,
            (_, day: string, mo: string, year: string) => {
              const index = [
                'jan',
                'fev',
                'mar',
                'avr',
                'mai',
                'juin',
                'juil',
                'aou',
                'sep',
                'oct',
                'nov',
                'dec',
              ].findIndex((m) => plain(mo).startsWith(m))
              if (index < 0) return _
              return (
                day.padStart(2, '0') + '/' + String(index + 1).padStart(2, '0') + (year ? '/' + year : '')
              )
            },
          )
          .replace(/(\d{2})\s*(?:cr|credit)\s*$/i, '$1 CR')
      }
      if (/solde|totaux|total des/i.test(l)) continue
      const parts = l.split(/[;\t]/).map((s) => s.replace(/"/g, '').trim())
      if (parts.length > 1 && /date/i.test(l) && /montant|amount|debit|credit/i.test(plain(l))) {
        header = parts.map(plain)
        continue
      }
      let date = readDate(l, month)
      if (
        deferred &&
        date &&
        month.endsWith('-01') &&
        date.slice(5, 7) === '12' &&
        !/20\d\d/.test(l.slice(0, 12))
      )
        date = String(Number(month.slice(0, 4)) - 1) + date.slice(4)
      if (!date) continue
      if (parts.length > 1 && header) {
        const val = (rx: RegExp) => parts[header!.findIndex((k) => rx.test(k))] || ''
        const debit = val(/debit/),
          credit = val(/credit/),
          signed = val(/montant|amount|somme/)
        const v = euroText(credit) || -Math.abs(euroText(debit)) || euroText(signed)
        add(
          val(/libelle|^operation|description|detail|tiers|^label/) || parts[1] || 'Opération',
          v,
          date,
          deferred && (!!euroText(credit) || euroText(signed) < 0),
        )
        continue
      }
      if (deferred)
        l = l.replace(/^(\d)\//, '0$1/').replace(/^(\d\d\/\d\d(?:\/\d{2,4})?)\s+(\d)\//, '$1 0$2/')
      const refund = deferred && /\sCR$/i.test(l)
      if (refund) l = l.slice(0, -3)
      const a = l.match(
        /^(\d{1,4}[-/]\d\d(?:[-/]\d{2,4})?)[;\s]+(?:\d\d\/\d\d(?:\/\d{2,4})?\s+)?(.+?)[;\s]+([+\-−]?\s*(?:\d{1,3}(?:[ .]\d{3})+|\d+)[,.]\d\d)\s*(?:€|EUR)?$/i,
      )
      if (!a) continue
      const v = euroText(a[3]!.replace('−', '-')),
        signed = /[-+−]/.test(a[3]!)
      add(
        a[2]!,
        signed ? v : /salaire|vir.*recu|remboursement/.test(plain(a[2]!)) ? v : -v,
        date,
        deferred ? refund || v < 0 : !signed,
      )
    }
    return res
  }
  const amounts = (s: string) => s.match(/[+-]?(?:\d{1,3}(?:[ .]\d{3})+|\d+)[,.]\d\d\b/g) || []
  let best = 0,
    net = 0
  for (const [i, l] of lines.entries()) {
    const t = plain(l).replace(/\s+/g, ' ')
    if (/avant impot|avant prelevement|net imposable|net social|net fiscal/.test(t)) continue
    const score = pay
      ? /net (?:a payer|paye|verse|a regler)/.test(t)
        ? 5
        : 0
      : /net a payer|reste a payer|montant a (payer|regler)|montant du prelevement/.test(t)
        ? 6
        : /total.*ttc|montant.*ttc|total a payer/.test(t)
          ? 5
          : /total|montant/.test(t)
            ? 3
            : type === kinds[4]
              ? 1
              : 0
    if (score <= best) continue
    const raw = amounts(l).at(-1) || (score >= 3 && amounts(lines[i + 1] || '').at(-1))
    if (raw) {
      net = euroText(raw)
      best = score
    }
  }
  const first = lines.find((l) => /^[a-zÀ-ÿ]/i.test(l) && !/\d[.,]\d\d/.test(l) && l.length < 65)
  const dated = lines.find((l) =>
    /date de (paie|paiement)|paye le|versement le|virement le|date de facture|date d.emission/i.test(
      plain(l),
    ),
  )
  if (net) {
    add(pay ? 'Salaire net' : first || type, pay ? net : -net, readDate(dated || text, month))
    if (res.length && !pay) res[0]!.cat = classify(text.slice(0, 600), false)
  }
  return res
}

export { classify, detectType, kinds, operations, readDate, readReceipt }

const balanceLabel = /\b(?:capital restant du|capital restant a rembourser|solde restant du|crd)\b/
const amountText = /^(?:\d{1,3}(?:[ .]\d{3})+|\d{1,9})(?:[,.]\d{2})?$/
function readMoney(raw: string) {
  const v = raw.replace(/(?:€|eur)\s*$/, '').trim()
  if (!amountText.test(v)) return null
  const n = euroText(v.replace(/\.(?=\d{3}(?:\.|,|$))/g, ''))
  return Number.isSafeInteger(n) && n >= 0 && n <= 1e11 ? n : null
}

// Only count a contiguous monthly schedule that ends with a zero balance.
// For a paid month use its closing balance, otherwise use the preceding one.
export function readDebt(text: string, month: string, paid: boolean): Balance {
  const lines = plain(text)
    .replace(/[\u00a0\u202f]/g, ' ')
    .replace(/"/g, '')
    .split(/\r?\n/)
    .map((x) => x.trim().replace(/ +/g, ' '))
  const amounts = new Set<number>(),
    counts = new Set<number>()
  const rows = new Map<string, number>()
  let column = -1,
    repaid = -1,
    last = false,
    conflict = false
  const first = paid ? shift(month, 1) : month
  let opening: number | null = null
  for (const line of lines) {
    const fields = line.split(/[;\t|]/).map((x) => x.trim())
    const header = fields.findIndex((x) => balanceLabel.test(x))
    if (header >= 0 && /date|echeance/.test(line) && !/\d/.test(line)) {
      column = fields.length > 1 ? header : -1
      repaid = fields.findIndex((x) => /^(capital (rembourse|amorti)|principal|amortissement)$/.test(x))
      last = /(capital restant du|solde restant du|crd)(?: en euros?|\s*\(.*?\)| €)?$/.test(line)
      continue
    }
    const match = balanceLabel.exec(line)
    if (match) {
      const value = readMoney(
        line
          .slice(match.index + match[0].length)
          .replace(/^[\s:;|=]*(?:(?:au \d{1,2}[./-]\d{1,2}[./-]\d{4}|en euros?|\(€\))\s*[:;|=]?\s*)?/, ''),
      )
      if (value != null) amounts.add(value)
    }
    const n = line.match(
      /(?:nombre (?:de |d )?|nb\.? (?:de |d )?)?(?:mensualites?|echeances?|mois) (?:restant(?:e)?s?(?: a (?:payer|courir))?|a venir|a payer)\s*[:;|=]?\s*(\d{1,3})\b(?![,.]\d)|(\d{1,3}) (?:mensualites?|echeances?|mois) restant(?:e)?s?\b|duree restante(?: en mois)?\s*[:;|=]?\s*(\d{1,3})\s*mois/,
    )
    if (n) counts.add(Number(n[1] ?? n[2] ?? n[3]))
    const date = line.match(
      /^(?:\d{1,3}[\s;|]+)?(?:\d{1,2}[./-])?(\d{1,2})[./-](\d{4})\b|^(\d{4})-(\d\d)-\d\d\b/,
    )
    if (!date) continue
    const key = date[3] ? date[3] + '-' + date[4] : date[2] + '-' + date[1]!.padStart(2, '0')
    if (!monthOK(key)) continue
    const raw =
      column >= 0
        ? fields[column]
        : last
          ? line.match(/(?:^|\s)((?:\d{1,3}(?:[ .]\d{3})+|\d+)[,.]\d\d)\s*(?:eur|€)?$/)?.[1]
          : undefined
    const amount = raw ? readMoney(raw) : null
    if (amount == null) continue
    if (key === first && repaid >= 0) {
      const principal = readMoney(fields[repaid] ?? '')
      if (principal != null && amount + principal <= 1e11) opening = amount + principal
    }
    if (rows.has(key) && rows.get(key) !== amount) conflict = true
    rows.set(key, amount)
  }
  const future = [...rows.keys()].filter((m) => m >= first).sort()
  const prior = shift(first, -1)
  if (!conflict && rows.size && (rows.has(prior) || future[0] === first)) {
    if (rows.has(prior)) amounts.add(rows.get(prior)!)
    else if (opening != null) amounts.add(opening)
    if (future.every((m, i) => m === shift(first, i)) && rows.get(future.at(-1) ?? prior) === 0)
      counts.add(future.length)
  }
  const count = counts.size === 1 ? [...counts][0]! : null
  return {
    capital: amounts.size === 1 ? [...amounts][0]! : null,
    count: count != null && count <= 600 ? count : null,
  }
}

export const excelFields = {
  name: 'Libellé',
  date: 'Date ou jour',
  cat: 'Catégorie',
  kind: 'Sens',
  plan: 'Prévu',
  actual: 'Réel',
  value: 'Montant',
  debit: 'Débit',
  credit: 'Crédit',
  status: 'Statut',
}
export type Columns = Record<keyof typeof excelFields, number>
const headers: Record<keyof Columns, RegExp> = {
  name: /^(libelle|operation|description|intitule|designation|nom|poste|nature|detail|tiers|motif|beneficiaire|transaction|depenses?|charges?|label)$/,
  date: /^(date.*|jour|echeance)$/,
  cat: /^(categorie|rubrique|category)$/,
  kind: /^(sens|type.*|flux)$/,
  plan: /^(montant )?(prevu|previsionnel|budget|prevision|estime)e?$/,
  actual: /^(montant )?(reel|paye|effectue|realise)e?$/,
  value: /^(montant|montant net|valeur|amount|retenu|mensualite|somme)$/,
  debit: /^(debit|sortie|depenses?)$/,
  credit: /^(credit|entree|revenus?|recettes?)$/,
  status: /^(statut|etat|status|pointe)$/,
}
export function excelColumns(row: string[]): Columns {
  const columns = {} as Columns
  for (const k of Object.keys(headers) as (keyof Columns)[]) {
    columns[k] = row.findIndex((x) =>
      headers[k].test(
        plain(x ?? '')
          .replace(/\s*\(?(€|eur|euros?)\)?$/, '')
          .trim(),
      ),
    )
  }
  if (columns.name === columns.debit) {
    const other = row.findIndex(
      (x) => headers.name.test(plain(x ?? '')) && !headers.debit.test(plain(x ?? '')),
    )
    if (other >= 0) columns.name = other
    else columns.debit = -1
  }
  if (columns.plan >= 0 || columns.actual >= 0) columns.value = -1
  return columns
}
function excelAmount(value: string) {
  if (!value || value === '—' || value === '-') return undefined
  const raw = value
    .replace(/[\s€]/g, '')
    .replace(/EUR/gi, '')
    .replace(/^\((.+)\)$/, '-$1')
    .replace(/\.(?=\d{3},)/g, '')
  if (!/^[+-]?\d+([.,]\d+)?$/.test(raw)) return NaN
  const n = euroText(raw)
  return Math.abs(n) <= 1e11 ? n : NaN
}
export function excelDate(raw: string, month: string, base1904: boolean) {
  if (!raw) return month + '-01'
  let iso = ''
  if (/^\d{1,2}$/.test(raw)) iso = month + '-' + raw.padStart(2, '0')
  else if (/^\d{4,6}(\.\d+)?$/.test(raw))
    iso = new Date((Math.floor(+raw) - (base1904 ? 24107 : 25569)) * 86400000).toISOString().slice(0, 10)
  else {
    const m = raw.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{2}|\d{4})\b/)
    iso = m
      ? (m[3]!.length === 2 ? '20' : '') + m[3] + '-' + m[2]!.padStart(2, '0') + '-' + m[1]!.padStart(2, '0')
      : raw.slice(0, 10)
  }
  const time = Date.parse(iso)
  return monthOK(iso.slice(0, 7)) &&
    Number.isFinite(time) &&
    new Date(time).toISOString().slice(0, 10) === iso
    ? iso
    : ''
}
export function excelOperations(
  rows: string[][],
  columns: Columns,
  month: string,
  base1904: boolean,
  defaultKind: Operation['kind'],
  paid: boolean,
) {
  const ops: Operation[] = []
  let skipped = 0
  for (const row of rows) {
    if (!row?.some(Boolean)) continue
    const get = (k: keyof Columns) => row[columns[k]] ?? ''
    const name = get('name'),
      date = excelDate(get('date'), month, base1904)
    const [plan, actual, value, debit, credit] = (
      ['plan', 'actual', 'value', 'debit', 'credit'] as const
    ).map((k) => excelAmount(get(k)))
    const v = actual ?? plan ?? (credit || debit || value)
    if (
      !name ||
      name.length > 180 ||
      !date ||
      /^(total|sous[- ]total|solde|reste a vivre|synthese)\b/.test(plain(name)) ||
      [plan, actual, value, debit, credit].some(Number.isNaN) ||
      v == null ||
      (v === 0 && !plan) ||
      (credit && debit)
    ) {
      skipped++
      continue
    }
    const direction = plain(get('kind'))
    const kind = credit
      ? 'income'
      : debit
        ? 'expense'
        : /transfert|virement interne/.test(direction)
          ? 'transfer'
          : /revenu|credit|recette|entree|income|ressource/.test(direction)
            ? 'income'
            : /depense|debit|sortie|expense|charge/.test(direction) || v < 0
              ? 'expense'
              : defaultKind
    const status = plain(get('status'))
    const planned =
      actual != null
        ? false
        : plan != null
          ? true
          : /prevu|prevision|non paye|a payer/.test(status)
            ? true
            : /reel|paye|pointe|regle/.test(status) || credit || debit
              ? false
              : !paid
    ops.push({
      name,
      date,
      kind,
      cat: get('cat').slice(0, 200) || classify(name, kind === 'income'),
      planned,
      value: Math.abs(v),
      plan: plan == null ? undefined : Math.abs(plan),
    })
  }
  return { ops, skipped }
}
