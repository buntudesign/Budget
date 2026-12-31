import type { Article, Receipt, CatalogItem, Budget, Basket } from './model.js'
import { cents } from '../core/format.js'

function receiptQuantity(row: Article): Article {
  const [name, q, p, d] = row
  // OCR can turn the multiplication sign into a plus. Check the printed amount in cents.
  const match = name.match(/^(.+?)\s+(\d{1,4})\s*\+\s*(\d+[.,]\d{2})$/)
  if (q === 1 && !d && match && +match[2]! > 1 && +match[2]! * cents(match[3]!) === p) {
    return [match[1]!.replace(/ *\.{2,}$/, '…'), +match[2]!, cents(match[3]!), 0]
  }
  return row
}
function products(db: Budget, month: string, ticketChoice: Receipt | null = null) {
  const catalog = new Map<string, CatalogItem>(),
    tickets = [...(db.receipts || [])].sort((a, b) => a.date.localeCompare(b.date))
  // Count identical lines on one receipt, never carry units into another shopping trip.
  for (const ticket of tickets) {
    const seen = new Set()
    for (const [name, q, p] of ticket.rows.map(receiptQuantity)) {
      const item = catalog.get(name) || { name, count: 0, volume: 0, q, p, selected: false }
      if (!seen.has(name)) {
        item.count++
        item.lastQty = 0
        seen.add(name)
      }
      item.lastQty = (item.lastQty ?? 0) + q
      item.volume = (item.volume ?? 0) + q
      item.lastPrice = p
      item.date = ticket.date
      catalog.set(name, item)
    }
  }
  const saved = db.baskets?.[month]
  for (const item of catalog.values()) {
    item.q = item.lastQty ?? item.q
    item.p = item.lastPrice ?? item.p
    item.selected = !saved && (tickets.length === 1 || item.count >= 2)
  }
  for (const x of saved?.items || []) {
    const item = catalog.get(x.name)
    if (!item) {
      catalog.set(x.name, { ...x, count: 0, selected: x.selected ?? x.q > 0 })
      continue
    }
    // Previous versions saved automatic zeroes and cumulative quantities as if entered manually.
    item.selected = x.selected ?? x.q > 0
    if (x.manualQty ?? (x.q > 0 && x.q !== item.volume)) item.q = x.q
    if (x.manualPrice ?? true) item.p = x.p
  }
  if (ticketChoice) {
    for (const item of catalog.values()) item.selected = false
    for (const [name, q, p] of ticketChoice.rows.map(receiptQuantity)) {
      const item = catalog.get(name)
      if (!item) continue
      item.q = (item.selected ? item.q : 0) + q
      item.p = p
      item.selected = true
    }
  }
  return [...catalog.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, 'fr'))
}
const ticketSum = (rows: Article[]) => rows.reduce((s, [, q, p, d]) => s + q * p - d, 0)
function parseTicket(txt: string) {
  const rows: Article[] = []
  for (const [i, raw] of txt.trim().split(/\r?\n/).entries()) {
    const line = raw
      .trim()
      .replace(/ *€$/, '')
      .replace(/([0-9]) *(?:[x×✕∗*]|fois) *(?=\d+[,.]\d{2}(?:\s|$))/gi, '$1*')
    if (!line || /^article[;\t]/i.test(line)) continue
    let [n, q, p, d = '0', extra] = line.split(/[;\t]/).map((s) => s.trim())
    if (q === undefined) {
      const single = line.match(/^\*?(.+?)\s+(\d+)\*(\d+[,.]\d{2})$/)
      if (single) {
        n = single[1]!
        q = single[2]!
        p = single[3]!
      }
      const hit = line.match(/^\*?(.+?)\s+(?:(\d+)\s*[*x×]\s*(\d+[,.]\d\d)\s+)?(\d+[,.]\d\d)$/i)
      if (hit && !/^(total|sous.total|tva|carte|rendu|remise|paiement|espèces)\b/i.test(hit[1]!)) {
        n = hit[1]!
        q = hit[2]! || '1'
        p = hit[3]! || hit[4]!
        d = ((+q * cents(p) - cents(hit[4]!)) / 100).toFixed(2)
      }
    }
    const price = (x: string) => /^\d{1,6}([.,]\d\d?)?$/.test(x)
    if (
      !n ||
      !q ||
      !p ||
      n.length > 120 ||
      extra !== undefined ||
      !/^[1-9]\d{0,3}$/.test(q) ||
      !price(p) ||
      !price(d) ||
      cents(d) > +q * cents(p) ||
      rows.length >= 500
    )
      throw Error(
        'Ligne ' +
          (i + 1) +
          ' à corriger. Gardez uniquement les articles, sans les totaux (500 lignes maximum).',
      )
    rows.push([
      n
        .toUpperCase()
        .replace(/\s+/g, ' ')
        .replace(/ *\.{2,}$/, '…'),
      +q,
      cents(p),
      cents(d),
    ])
  }
  if (!rows.length) throw Error('Ajoutez au moins un article.')
  return rows
}

function grocerySpent(tickets: Receipt[], { excluded = [], funding = [] }: Partial<Basket> = {}) {
  const skip = new Set(excluded)
  return (
    tickets.reduce((sum, t) => sum + (skip.has(t.docId || t.ref) ? 0 : ticketSum(t.rows)), 0) +
    funding.reduce((s, f) => s + f.paid, 0)
  )
}
export { grocerySpent, parseTicket, products, receiptQuantity, ticketSum }
