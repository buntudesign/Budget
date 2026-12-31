import type { Operation } from './model.js'
import { euroText, plain } from '../core/format.js'
import { parseTicket, receiptQuantity } from './receipts.js'

const kinds = ['Fiche de paie', 'Ticket de caisse', 'Relevé bancaire', 'Facture', 'Autre document'] as const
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
    bank = type === kinds[2],
    pay = type === kinds[0]
  function add(name: string, v: number, date: string, unknown = false) {
    if (!Number.isSafeInteger(v) || !v || Math.abs(v) > 1e11) return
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
    for (const l of lines) {
      if (/solde|totaux|total des/i.test(l)) continue
      const parts = l.split(/[;\t]/).map((s) => s.replace(/"/g, '').trim())
      if (parts.length > 1 && /date/i.test(l) && /montant|debit|credit/i.test(plain(l))) {
        header = parts.map(plain)
        continue
      }
      const date = readDate(l, month)
      if (!date) continue
      if (parts.length > 1 && header) {
        const val = (rx: RegExp) => parts[header!.findIndex((k) => rx.test(k))] || ''
        const debit = val(/debit/),
          credit = val(/credit/),
          signed = val(/montant|amount|somme/)
        const v = euroText(credit) || -Math.abs(euroText(debit)) || euroText(signed)
        add(val(/libelle|^operation|description|detail|tiers|^label/) || parts[1] || 'Opération', v, date)
        continue
      }
      const a = l.match(
        /^(\d{1,4}[-/]\d\d(?:[-/]\d{2,4})?)[;\s]+(?:\d\d\/\d\d(?:\/\d{2,4})?\s+)?(.+?)[;\s]+([+\-−]?\s*(?:\d{1,3}(?:[ .]\d{3})+|\d+)[,.]\d\d)\s*(?:€|EUR)?$/i,
      )
      if (!a) continue
      const v = euroText(a[3]!.replace('−', '-')),
        signed = /[-+−]/.test(a[3]!)
      add(a[2]!, signed ? v : /salaire|vir.*recu|remboursement/.test(plain(a[2]!)) ? v : -v, date, !signed)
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
