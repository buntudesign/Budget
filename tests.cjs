const assert = require('node:assert/strict')
const { test, beforeEach } = require('node:test')
const dom = new Map()
function querySelector(q) {
  if (!dom.has(q))
    dom.set(q, { style: {}, elements: { scope: { value: 'one' }, end: {} }, close() {}, showModal() {} })
  return dom.get(q)
}

global.document = { querySelector, addEventListener() {} }
global.window = { scrollTo() {}, addEventListener() {}, location: { search: '?vide' } }
global.localStorage = { getItem() {}, setItem() {} }
const { go, setRenderer } = require('./.test/src/ui/navigation.js')
const { drawPage, menu, routes } = require('./.test/src/ui/shell.js')
const { addPaper, persist, protect, recover, temporary } = require('./.test/src/core/storage.js')
const { fresh, state } = require('./.test/src/core/state.js')
const { $ } = require('./.test/src/ui/components.js')
const { allocationByCategory, cashGroups, sectionName } = require('./.test/src/domain/categories.js')
const { monthLine } = require('./.test/src/core/transactions.js')
const { edit } = require('./.test/src/features/journal.js')
const { goalEdit } = require('./.test/src/features/projects.js')
const { settings } = require('./.test/src/features/settings.js')
const {
  carry,
  isCard,
  items,
  oneMonth,
  rawItems,
  revise,
  shift,
  totals,
} = require('./.test/src/domain/budget.js')
const { project } = require('./.test/src/domain/projects.js')
const { validate } = require('./.test/src/domain/validation.js')
const { papers } = require('./.test/src/features/documents.js')
const { detectType, kinds, operations, readDate, readReceipt } = require('./.test/src/domain/documents.js')
const { answer, diagnosis } = require('./.test/src/features/insights.js')
const { makeCopy, randomCode, readMap, snapshot, viewCopy } = require('./.test/src/features/sharing.js')
const { parseTicket, products, ticketSum } = require('./.test/src/domain/receipts.js')
const { checkVersion, waitForVersion } = require('./.test/src/pwa/refresh.js')
const { amortize, loanLeft } = require('./.test/src/domain/loans.js')
const { applyTrial, scenarioBase, scenarioYear } = require('./.test/src/domain/scenarios.js')

setRenderer(drawPage)
beforeEach(() => {
  dom.clear()
  temporary.clear()
  Object.assign(state, {
    data: fresh(),
    month: '2026-02',
    page: 0,
    trial: null,
    rows: [],
    vaultKey: null,
    blank: false,
  })
})
test('neuf vues, formulaires, tarifs, paiements, projections et validation', async () => {
  state.data.entries.push({
    id: 'test',
    name: 'Test',
    cat: 'Test',
    kind: 'expense',
    start: state.month,
    step: 1,
    plan: 100,
  })
  for (let i = 0; i < routes.length; i++) {
    go(i)
    assert($('main').innerHTML.includes(i === 6 ? sectionName(0) : routes[i].title))
  }
  edit(state.rows[0])
  goalEdit()
  settings()
  const db = fresh(),
    jan = '2030-01',
    feb = shift(jan, 1),
    mar = shift(jan, 2),
    apr = shift(jan, 3)
  const e = { id: 'a', kind: 'expense', cat: 'A', name: 'A', plan: 10000, start: jan, step: 1, flex: true }
  db.entries.push(e, { ...e, kind: 'detail', id: 'b' }, { ...e, kind: 'income', id: 'c', plan: 15000 })
  assert.equal(totals(db, jan).balance, 5000)
  revise(db, e, { ...e, start: apr, plan: 8000 }, apr, 'future')
  revise(db, e, { ...e, start: mar, actual: 7900 }, mar, 'one')
  revise(db, e, { ...e, start: feb, plan: 9000 }, feb, 'future')
  assert.deepEqual(
    [jan, feb, mar, apr].map((m) => totals(db, m).expense),
    [10000, 9000, 7900, 8000],
  )
  db.goals.push({ name: 'Test', id: '1', cost: 9000, saved: 0, due: jan })
  assert.equal(project(db, jan).missing, 1500)
  assert.equal(project(db, jan).cuts.get('A'), 2500)
  validate(db)
  assert.equal(shift('2030-01', -1), '2029-12')
  assert.equal(shift('2030-12', 1), '2031-01')
  assert.throws(() => validate({}))
})
test('version vide et pièces temporaires', async () => {
  state.blank = true
  assert(state.blank)
  assert.equal(state.data.entries.length, 0)
  menu()
  papers()
  const f = { name: 'test.pdf', size: 3, arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer }
  for (const kind of kinds) await addPaper(f, kind, state.month)
  assert.equal(temporary.size, kinds.length)
  await assert.rejects(addPaper({ ...f, name: 'a.html' }, kinds[0], state.month))
  await assert.rejects(addPaper({ ...f, size: 25000000 }, kinds[0], state.month))
  await persist(state.data)
})
test('chiffrement des documents', async () => {
  state.vaultKey = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, [
    'encrypt',
    'decrypt',
  ])
  const bytes = new TextEncoder().encode('test')
  const box = await protect(bytes)
  assert.equal(new TextDecoder().decode(await recover(box)), 'test')
})
test('carte, pointage, alertes et bilan', async () => {
  const feb = '2030-02',
    d = fresh()
  for (const [id, kind, plan] of [
    ['Amex', 'expense', 100000],
    ['Subscription', 'expense', 500],
    ['Train', 'detail', 2500],
    ['Credit', 'expense', 12345],
  ]) {
    d.entries.push({ id, name: id, kind, cat: 'Test', plan, step: 1, start: '2030-01' })
  }
  d.cards = { [feb]: { id: 'Amex', ids: ['Subscription', 'Train'] } }
  d.openings = { [feb]: 10000 }
  state.month = feb
  state.data = d
  assert.equal(totals(d, feb).expense, 15345)
  assert.equal(totals(d, '2030-03').expense, 112845)
  assert.equal(diagnosis(totals(d, feb)).end, -5345)
  const credit = rawItems(d, state.month).find((e) => e.id === 'Credit')
  d.entries.push(monthLine(credit, { actual: credit.plan }))
  assert.equal(totals(d, state.month).paid, -12345)
  assert.equal(diagnosis(totals(d, state.month)).due, 3000)
  assert.equal(totals(d, '2030-03').paid, 0)
  assert(answer('Amex', totals(d, state.month)).includes('Train'))
  assert(answer('Pourquoi ce solde ?', totals(d, state.month)).includes('négatif'))
  d.entries.push(monthLine(credit, { actual: null }))
  assert.equal(totals(d, state.month).paid, 0)
  validate(d)
})
test('invitation, confidentialité, mauvais code et lecture seule', async () => {
  const d = fresh(),
    month = '2030-01'
  d.entries.push({
    id: 'abc',
    name: 'Test',
    start: month,
    kind: 'expense',
    cat: 'A',
    plan: 500,
    step: 1,
    note: 'PRIVATE',
    account: 'PRIVATE',
  })
  d.log.push({ date: '2029', text: 'PRIVATE' })
  const copy = snapshot(d, month, false)
  assert(!JSON.stringify(copy).includes('PRIVATE'))
  assert(!JSON.stringify(snapshot(d, month, true)).includes('PRIVATE'))
  assert.equal(items(copy, shift(month, 1)).length, 0)
  const { code, payload } = await makeCopy(copy)
  const opened = await readMap('MAP1.' + payload, code)
  assert.equal(totals(opened, month).expense, 500)
  await assert.rejects(readMap('MAP1.' + payload, randomCode()))
  viewCopy(opened, month)
  assert($('main').innerHTML.includes('Lecture seule'))
})
test('échéances, épargne, réserve, cumul des projets et mois manquants', async () => {
  const m = '2030-01',
    feb = shift(m, 1)
  const db = {
    reserve: 1000,
    entries: [
      { id: 'salary', kind: 'income', plan: 50000, start: m, step: 1 },
      { id: 'rent', kind: 'expense', plan: 39000, start: m, step: 1 },
    ],
    goals: [],
  }
  const check = () => project(db, m).verdict
  const a = { name: 'A', saved: 5000, cost: 25000, due: feb }
  db.goals.push(a)
  assert.equal(check().status, 'ok')
  db.goals.push({ ...a, name: 'B' })
  assert.equal(check().worst.gap, 20000)
  assert.equal(check().status, 'bad')
  db.goals.pop()
  a.due = m
  assert.equal(check().worst.gap, 10000)
  a.saved = a.cost
  assert.equal(check().status, 'done')
  a.saved = 0
  a.due = '2034-12'
  db.entries.forEach((e) => (e.end = feb))
  assert.equal(check().status, 'check')
  a.cost = 100000000
  assert.equal(check().status, 'bad')
  assert.equal(check().worst.gap, 99400000)
  db.entries = []
  assert.equal(check().status, 'check')
})
test('ticket, remise, prix, récurrence et panier par mois', async () => {
  const lines = parseTicket('Article;Quantité;Prix unitaire;Remise\nTomate;2;3,05;0,50\nAvocat 3*1,29 3,87')
  assert.equal(ticketSum(lines), 947)
  assert.throws(() => parseTicket('Total 8,39'))
  const shop = {
    receipts: [
      { date: '2026-02-01', rows: lines },
      { date: '2026-02-02', rows: parseTicket('Tomate;1;3,50') },
    ],
  }
  const a1 = products(shop, state.month)
  assert.equal(a1[0].q, 1)
  assert.equal(a1[0].p, 350)
  assert.equal(a1[1].q, 3)
  shop.baskets = { [state.month]: { items: [{ name: 'TOMATE', p: 250, q: 5 }] } }
  assert.equal(products(shop, state.month)[0].p, 250)
  assert.equal(products(shop, shift(state.month, 1))[0].p, 350)
})
test('rafraîchissement, activation et échec réseau', async () => {
  const worker = new EventTarget()
  worker.state = 'installing'
  let updated = false,
    ready = false
  const reg = {
    installing: worker,
    update: async () => {
      updated = true
    },
  }
  const loading = checkVersion({ getRegistration: async () => reg }).then(() => {
    ready = true
  })
  await new Promise((resolve) => setImmediate(resolve))
  assert(updated && !ready)
  worker.state = 'activated'
  worker.dispatchEvent(new Event('statechange'))
  await loading
  assert(ready)
  worker.state = 'redundant'
  await assert.rejects(waitForVersion(reg))
  await assert.rejects(
    checkVersion({
      getRegistration: async () => ({
        update: async () => {
          throw Error('offline')
        },
      }),
    }),
  )
})
test('ticket, paie, facture et relevé bancaire', async () => {
  const receiptText = 'Ticket de caisse 21/12/2026\n*POMME 2 * 1,70 3,40\nKIWI 0,95\nTotal 4,35 €\nTVA 0,24'
  const receipt = readReceipt(receiptText)
  assert.equal(detectType(receiptText), 'Ticket de caisse')
  assert.equal(ticketSum(receipt.rows), 435)
  assert.equal(receipt.total, 435)
  assert.equal(receipt.rows[0][1], 2)
  assert.equal(readDate('le 4 décembre 2026', '2027-01'), '2026-12-04')
  const payText = 'Bulletin de salaire\nNet à payer avant impôt 2 300,00\nNet payé 2 100,15'
  assert.equal(operations(payText, detectType(payText), state.month)[0].value, 210015)
  const invoiceText = 'EDF\nFacture\nTotal TTC 120,12'
  assert.equal(operations(invoiceText, detectType(invoiceText), state.month)[0].cat, 'Logement et énergie')
  const bankText = 'Date;Libellé;Débit;Crédit\n02/01/2027;Magasin;21,95;\n03/01/2027;Salaire;;1500,00'
  const account = operations(bankText, detectType(bankText), state.month)
  assert.equal(account[0].kind, 'expense')
  assert.equal(account[1].kind, 'income')
  assert.equal(account[1].value, 150000)
  assert.equal(operations('02/01/2027 PRLV TEST 41,50', kinds[2], state.month)[0].unknown, true)
})
test('quantités du ticket, poids, répétitions, anciennes valeurs et lecture du signe ×', async () => {
  for (const mark of ['*', '×', 'x', 'fois']) {
    const row = readReceipt('FILET 1KG 2 ' + mark + ' 2,49 4,98').rows[0]
    assert.equal(row[1], 2)
    assert.equal(row[2], 249)
  }
  const sample = readReceipt(
    'FILET 1KG 2*2,49 4,98\nFRUITS 10 KG 10,99\nJUS 2+3,46 6,92\nFRUITS 10 KG 10,99\nTotal 33,88',
  )
  assert.equal(sample.rows[1][1], 1)
  assert.equal(sample.rows[2][1], 2)
  assert.equal(sample.rows[2][2], 346)
  assert.equal(readReceipt('JUS 2+3,46 7,99').rows[0][1], 1)
  const older = { date: '2027-01-01', rows: sample.rows },
    newer = { date: '2027-01-02', rows: [['FILET 1KG', 1, 259, 0]] }
  const cart = { receipts: [older, newer] }
  assert.equal(products(cart, state.month).find((x) => x.name === 'FRUITS 10 KG').q, 2)
  assert.equal(products(cart, state.month)[0].q, 1)
  assert.equal(products(cart, state.month, older)[0].q, 2)
  cart.baskets = {
    [state.month]: {
      items: [
        { name: 'JUS', p: 346, q: 0 },
        { name: 'FILET 1KG', p: 259, q: 3 },
      ],
    },
  }
  assert.equal(products(cart, state.month).find((x) => x.name === 'JUS').q, 2)
  assert.equal(products(cart, state.month)[0].q, 1)
})
test('réel récurrent, report Amex et mois, emprunts et périodes', async () => {
  const m = '2027-01',
    feb = shift(m, 1),
    mar = shift(m, 2)
  const db = { version: 1, month: m, reserve: 0, log: [], entries: [], goals: [] }
  const op = {
    id: 'a',
    kind: 'expense',
    cat: 'A',
    name: 'A',
    plan: 19132,
    actual: 19132,
    start: m,
    end: null,
    step: 1,
  }
  revise(db, null, op, m, 'future')
  validate(db)
  assert.equal(totals(db, m).paid, -19132)
  assert.equal(totals(db, feb).paid, 0)
  assert.equal(totals(db, feb).expense, 19132)
  db.entries.push(
    { ...op, id: 'c', name: 'Amex', plan: 50000, actual: null },
    oneMonth({ ...op, id: 'sub', kind: 'detail', name: 'Test', plan: 817 }, m),
  )
  db.cards = { [m]: { id: 'c', ids: ['sub'] } }
  carry(db, m, true)
  assert.equal(items(db, feb).find(isCard).plan, 817)
  assert.equal(totals(db, feb).expense, 19949)
  assert.equal(totals(db, mar).expense, 69132)
  db.entries.push(oneMonth(op, feb, { actual: 111 }))
  carry(db, m)
  carry(db, m)
  validate(db)
  assert.equal(totals(db, feb).paid, -111)
  assert.equal(totals(db, feb).expense, 928)
  const l = { id: 'loan', name: 'Test', capital: 100000, term: 3, rate: 0, start: m, payment: 'loan' }
  let plan = amortize(l)
  assert.equal(plan.at(-1).left, 0)
  assert.equal(
    plan.reduce((s, x) => s + x.capital, 0),
    100000,
  )
  assert.equal(amortize({ ...l, rate: 5 }).at(-1).left, 0)
  assert.equal(
    amortize({
      ...l,
      term: 2,
      custom: [
        { capital: 30000, interest: 777 },
        { capital: 70000, interest: 444 },
      ],
    })[0].total,
    30777,
  )
  db.loans = [l]
  db.entries.push(
    oneMonth({ ...op, id: 'loan' }, m, { actual: 33333 }),
    oneMonth({ ...op, id: 'extra', prepay: 'loan' }, m, { actual: 1111 }),
  )
  assert.equal(loanLeft(db, l, m), 65556)
  const income = { ...op, actual: null, kind: 'income', plan: 12000 },
    rent = { ...op, actual: null, id: 'b', plan: 2000 }
  const b = {
    ...db,
    entries: [income, rent],
    reserve: 1000,
    reserveStart: feb,
    reserveEnd: feb,
    goals: [{ name: 'Projet', cost: 20000, saved: 0, start: feb, due: mar }],
  }
  const p = project(b, m)
  assert.equal(p.plan[0].target, 0)
  assert.equal(p.plan[1].target, 10000)
  assert.equal(p.plan[2].available, 10000)
  assert.equal(p.verdict.worst.gap, 1000)
})
test('tableaux, ventilation Amex, scénarios, protection du réel et des révisions', async () => {
  const month = '2030-01'
  const row = {
    name: 'Train',
    cat: 'Transports',
    kind: 'expense',
    start: month,
    step: 1,
    plan: 4900,
    id: 'a',
  }
  const base = {
    version: 1,
    month,
    reserve: 1000,
    log: [],
    goals: [],
    entries: [
      row,
      { ...row, id: 'b', name: 'Service', cat: 'Abonnements', plan: 1000, kind: 'detail' },
      { ...row, id: 'c', name: 'American Express', actual: 6000, end: month },
      { ...row, id: 'd', name: 'Salaire', kind: 'income', plan: 100000 },
    ],
    cards: { [month]: { id: 'c', ids: ['a', 'b'] } },
  }
  const lines = items(base, month),
    split = allocationByCategory(lines)
  assert.equal(split[5], 4900)
  assert.equal(split[8], 1000)
  assert.equal(split[12], 100)
  assert.equal(
    split.reduce((a, b) => a + b),
    totals(base, month).expense,
  )
  assert.equal(cashGroups(lines)[5].value, 0)
  assert.equal(cashGroups(lines)[12].value, 6000)
  const copy = scenarioBase(base),
    record = { id: 'test', title: 'Option', origin: 'initial', copy }
  base.scenarios = [record]
  assert.equal(scenarioBase(base).scenarios, undefined)
  copy.entries[2].actual = 0
  assert.throws(() => applyTrial(base, record, month), /réelle/)
  copy.entries[2].actual = 6000
  copy.entries.push({ ...row, id: 'extra', cat: 'Épargne' })
  assert.throws(() => applyTrial({ ...base, revision: '2' }, record, month), /changé/)
  const next = applyTrial(base, record, month)
  assert.equal(next.scenarios.length, 0)
  assert.equal(totals(base, month).balance, 94000)
  assert.equal(scenarioYear(next, month).length, 12)
  assert.equal(scenarioYear(next, month)[0].free, 88100)
})
test('Les deux vues utilisent les mêmes catégories et la même enveloppe', () => {
  const { defaults, sections, sectionName } = require('./.test/src/domain/categories.js')
  const { grocerySpent } = require('./.test/src/domain/receipts.js')
  const { mealCard } = require('./.test/src/domain/budget.js')
  assert.equal(defaults.length, new Set(defaults).size)
  assert.equal(sections.length, 12)
  const receipts = [
    { docId: '1', rows: [['Test', 2, 249, 0]] },
    { docId: '2', rows: [['Test', 1, 220, 0]] },
  ]
  assert.equal(grocerySpent(receipts, { excluded: ['2'], funding: [{ paid: 100 }] }), 598)
  const db = fresh()
  db.entries.push({ id: 'c', name: 'Carte déjeuner', kind: 'income', plan: 1000, start: state.month })
  assert.equal(mealCard(db, state.month).value, 1000)
  state.data = db
  for (state.expert of [true, false]) {
    for (state.section = 0; state.section < 14; state.section++) {
      go(6)
      assert($('main').innerHTML.includes(sectionName(state.section)))
    }
  }
})
test('Relecture chiffrée, ticket déjà géré et conflit entre deux fenêtres', async () => {
  const { loadBudget } = require('./.test/src/core/storage.js')
  const { key } = require('./.test/src/core/state.js')
  const store = new Map()
  const previousStorage = global.localStorage
  global.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) }
  try {
    state.vaultKey = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, [
      'encrypt',
      'decrypt',
    ])
    state.previous = null
    const db = fresh()
    db.receipts = []
    db.entries.push({
      id: 'id-1',
      kind: 'expense',
      cat: 'Courses',
      name: 'Exemple',
      start: state.month,
      plan: 12345,
      end: state.month,
      actual: 12000,
      step: 1,
    })
    await persist(db)
    assert(!store.get(key).includes('Exemple'))
    const reopened = await loadBudget(state.vaultKey)
    assert.deepEqual(reopened.db, db)
    store.set(key, 'autre version')
    await assert.rejects(persist(db), /ailleurs/)
    assert.equal(store.get(key), 'autre version')
  } finally {
    global.localStorage = previousStorage
  }
})

test('Une première ouverture crée un budget réellement vide, sans réseau ni écriture', async () => {
  const { loadBudget, budgetSource } = require('./.test/src/core/storage.js')
  const original = { localStorage: global.localStorage, fetch: global.fetch }
  const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['decrypt', 'encrypt'])
  let value = null
  global.localStorage = {
    getItem: (k) => {
      assert.equal(k, 'map-migration-private-v1')
      return value
    },
    setItem: () => assert.fail('écriture imprévue'),
  }
  global.fetch = () => assert.fail('requête imprévue')
  try {
    const { db } = await loadBudget(key)
    assert.deepEqual(db, fresh())
    assert.equal(budgetSource(), 'empty')
    assert.equal(totals(db, db.month).balance, 0)
    assert.equal(db.entries.length + db.goals.length + db.log.length, 0)
    value = 'invalide'
    await assert.rejects(loadBudget(key))
    assert.equal(value, 'invalide')
  } finally {
    Object.assign(global, original)
  }
})
test('Refuser les tickets sans quantité et les paniers incomplets', () => {
  const db = fresh()
  const row = ['Article', 1, 10, 0]
  db.receipts = [{ store: 'Test', ref: 'ref', date: db.month + '-01', rows: [row] }]
  validate(db)
  row[1] = 0
  assert.throws(() => validate(db))
  db.receipts = []
  db.baskets = { [db.month]: { items: [] } }
  assert.throws(() => validate(db))
})
test('Relevé de prêt et valeurs ambiguës', () => {
  const { readDebt } = require('./.test/src/domain/documents.js')
  const parse = (text) => readDebt(text, '2031-02', false)
  assert.deepEqual(
    parse('Capital restant dû au 01/02/2031 : 1 234,56 €\nNombre de mensualités restantes : 14'),
    { capital: 123456, count: 14 },
  )
  assert.deepEqual(parse('Montant initial 2000 €\nMensualité 120 €'), { capital: null, count: null })
  assert.deepEqual(parse('CRD : 0 €\n0 mensualité restante'), { capital: 0, count: 0 })
  assert.equal(parse('CRD : 80 €\nCRD : 90 €').capital, null)
})
test('Échéancier, mois payé, échéance à venir et tableau incomplet', () => {
  const { readDebt } = require('./.test/src/domain/documents.js')
  const table =
    'Date;Capital amorti;Capital restant dû;Assurance\n01/02/2031;20,00;40,00;5,00\n01/03/2031;20,00;20,00;5,00\n01/04/2031;20,00;0,00;5,00'
  assert.deepEqual(readDebt(table, '2031-02', false), { capital: 6000, count: 3 })
  assert.deepEqual(readDebt(table, '2031-02', true), { capital: 4000, count: 2 })
  assert.deepEqual(readDebt(table, '2031-04', true), { capital: 0, count: 0 })
  assert.equal(readDebt(table.replace(/01\/03.*\n/, ''), '2031-02', true).count, null)
  assert.deepEqual(
    readDebt(
      'Date Échéance Capital restant dû\n01/02/2031 25,00 1 200,50\n01/03/2031 1 205,50 0,00',
      '2031-02',
      true,
    ),
    { capital: 120050, count: 1 },
  )
})
test('Suivi par identifiant et par mois sans doubler une dépense', () => {
  const { debtStatus } = require('./.test/src/domain/loans.js')
  const db = fresh(),
    entry = {
      id: 'a',
      name: 'Test',
      plan: 100,
      actual: 100,
      cat: 'Crédits et dettes',
      kind: 'expense',
      start: '2031-02',
      end: '2031-02',
      step: 1,
    }
  db.entries.push(entry)
  db.loans = [{ id: 'pa', payment: 'a', name: 'Test', start: '2031-02', capital: 300, rate: 0, term: 3 }]
  const view = () => debtStatus(db, entry, '2031-02')
  assert.equal(view().capital, 200)
  assert.equal(view().count, 2)
  db.statements = [{ payment: 'a', month: '2031-02', capital: 150, count: 1 }]
  validate(db)
  assert.equal(view().capital, 150)
  assert.equal(debtStatus(db, { id: 'b' }, '2031-02').capital, null)
  assert.equal(debtStatus(db, entry, '2031-01').capital, null)
  assert.equal(totals(db, '2031-02').expense, 100)
  db.statements[0].count = -1
  assert.throws(() => validate(db))
})
test('Excel · conserver le prévu et le réel, ignorer le total et les dates invalides', () => {
  const { excelOperations, excelColumns, excelDate } = require('./.test/src/domain/documents.js')
  const c = excelColumns(['Libellé', 'Montant prévu', 'Montant réel', 'Type', 'Date', 'Catégorie'])
  assert.equal(c.value, -1)
  const { ops, skipped } = excelOperations(
    [
      ['Test', '1 234,50 €', '1000', 'Revenu', '29/02/2032', 'Divers'],
      ['Test B', '8', '', 'Dépense', '2'],
      ['TOTAL', '21'],
      ['Invalide', '10', '', '', '31/02/2032'],
    ],
    c,
    '2032-02',
    false,
    'expense',
    false,
  )
  assert.equal(skipped, 2)
  assert.equal(ops[0].value, 100000)
  assert.equal(ops[0].plan, 123450)
  assert.equal(ops[0].kind, 'income')
  assert.equal(ops[0].cat, 'Divers')
  assert.equal(ops[0].planned, false)
  assert.equal(ops[1].planned, true)
  assert.equal(ops[1].date, '2032-02-02')
  assert.equal(excelDate('25569', '2032-02', false), '1970-01-01')
  assert.equal(excelDate('24107', '2032-02', true), '1970-01-01')
})
test('Excel · débit, crédit, colonnes réaffectées et montants ambigus', () => {
  const { excelOperations, excelColumns } = require('./.test/src/domain/documents.js')
  const c = excelColumns(['Tiers', 'Débit', 'Crédit'])
  const result = excelOperations(
    [
      ['Test', '-4,00', ''],
      ['Fictif', '', '2.50'],
      ['Erreur', '10', '5'],
    ],
    c,
    '2031-02',
    false,
    'expense',
    false,
  )
  assert.deepEqual(
    result.ops.map((o) => [o.kind, o.value, o.planned]),
    [
      ['expense', 400, false],
      ['income', 250, false],
    ],
  )
  assert.equal(result.skipped, 1)
})

test('Courses · répartition exacte, années bissextiles et fin de mois', () => {
  const { groceryPeriods } = require('./.test/src/domain/grocery-periods.js')
  for (const [month, days] of [
    ['2031-02', 28],
    ['2032-02', 29],
    ['2031-04', 30],
    ['2031-01', 31],
  ]) {
    for (const [frequency, count] of [
      ['monthly', 1],
      ['twice', 2],
      ['three', 3],
      ['weekly', Math.ceil(days / 7)],
    ]) {
      const rows = groceryPeriods(month, 33333, frequency, [], true)
      assert.equal(rows.length, count)
      assert.equal(
        rows.reduce((sum, r) => sum + r.planned, 0),
        33333,
      )
      assert.equal(rows.at(-1).end, days)
      assert.ok(
        rows.every(
          (r, i) => r.start === (rows[i - 1]?.end ?? 0) + 1 && r.actual === null && r.incoming === 0,
        ),
      )
    }
  }
  assert.equal(groceryPeriods('2031-01', 31000, 'weekly', [], false)[4].planned, 3000)
})
test('Courses · report facultatif, zéro explicite et dépassement', () => {
  const { groceryPeriods } = require('./.test/src/domain/grocery-periods.js')
  const periods = groceryPeriods('2031-03', 30000, 'three', [6000, 14500, 0], [true, true, true])
  assert.deepEqual(
    periods.map((p) => p.available),
    [10000, 14000, 10000],
  )
  assert.deepEqual(
    periods.map((p) => p.report),
    [4000, 0, 0],
  )
  assert.equal(periods[1].difference, -500)
  assert.equal(groceryPeriods('2031-03', 30000, 'three', [0], true)[1].available, 20000)
  assert.equal(groceryPeriods('2031-03', 30000, 'three', [0], false)[1].available, 10000)
})
test('Courses · ticket compté une fois, budget verrouillé et report du mois sans réels', () => {
  const { grocerySummary } = require('./.test/src/domain/grocery-periods.js')
  const { managedFood, carry, totals } = require('./.test/src/domain/budget.js')
  const db = fresh(),
    m = '2031-12'
  const b = {
    id: 'g',
    items: [],
    limit: 30000,
    periodActual: [6000, null],
    frequency: 'twice',
    rollover: [true, false],
    linked: true,
    funding: [],
    third: 0,
    spent: 8000,
    excluded: [],
  }
  db.baskets = { [m]: b }
  db.receipts = ['02', '20'].map((day) => ({
    date: m + '-' + day,
    ref: day,
    store: 'Test',
    rows: [['Article', 1, 2000, 0]],
  }))
  const { plan, actual } = grocerySummary(m, b, db.receipts)
  assert.equal(actual, 8000)
  db.entries = [
    {
      id: 'g',
      cat: 'Courses',
      name: 'Test',
      kind: 'expense',
      start: m,
      end: m,
      step: 1,
      plan,
      actual,
      single: true,
    },
  ]
  validate(db)
  assert.equal(totals(db, m).expense, 8000)
  assert.equal(managedFood(db, m, 'g'), true)
  db.entries[0].plan++
  assert.throws(() => validate(db))
  db.entries[0].plan--
  carry(db, m)
  validate(db)
  assert.equal(managedFood(db, '2032-01'), false)
  assert.deepEqual(db.baskets['2032-01'].periodActual, [])
  assert.equal(db.baskets['2032-01'].rollover, false)
  assert.equal(totals(db, '2032-01').expense, 30000)
  assert.equal(totals(db, '2032-01').rows[0].actual, null)
})

test('Débit différé · relevé Amex, deux dates, paiements et avoirs', () => {
  const { operations, kinds, detectType } = require('./.test/src/domain/documents.js')
  const text =
    'Relevé American Express\n03 déc. 04 déc. Netflix 12,00\n07 déc. 08 déc. Billet 65,00\n09 déc. 10 déc. Paiement reçu 300,00 CR\n11 déc. 12 déc. Retour 15,00 CR\nTotal des dépenses 77,00'
  assert.equal(detectType(text), kinds[5])
  const ops = operations(text, kinds[5], '2031-01')
  assert.deepEqual(
    ops.map((o) => [o.name, o.value, !!o.unknown]),
    [
      ['Netflix', 1200, false],
      ['Billet', 6500, false],
      ['Retour', 1500, true],
    ],
  )
  assert.equal(ops[0].date, '2030-12-03')
  const csv =
    'Date,Description,Amount\n"03/02/2031","Marchand","12,45"\n"04/02/2031","Paiement reçu","-300,00"'
  assert.equal(operations(csv, kinds[5], '2031-03')[0].value, 1245)
})
test('Carte déjeuner et débit différé séparés, un seul débit au budget', () => {
  const { items, totals, isCard, mealCard } = require('./.test/src/domain/budget.js')
  const db = fresh(),
    m = db.month
  db.entries = [
    ['Carte déjeuner', 'income', 1000],
    ['Carte à débit différé', 'expense', 0],
    ['Test', 'detail', 250],
  ].map(([name, kind, plan], i) => ({
    id: String(i),
    name,
    kind,
    cat: i ? 'Carte à débit différé' : 'Revenus',
    plan,
    start: m,
    end: m,
    step: 1,
  }))
  db.cards = { [m]: { id: '1', ids: ['2'] } }
  assert.equal(sectionName(12), 'Carte à débit différé')
  assert.equal(mealCard(db, m).value, 1000)
  assert.equal(items(db, m).find(isCard).value, 250)
  assert.equal(totals(db, m).expense, 250)
  assert.equal(totals(db, m).income, 1000)
  assert.equal(cashGroups(items(db, m))[12].members.length, 1)
})

test('Épargne disponible · dernier solde daté, zéro, historique et absence de double comptage', () => {
  const { savingsHistory } = require('./.test/src/domain/projects.js')
  const db = fresh(),
    month = '2032-02',
    before = totals(db, month)
  assert.deepEqual(savingsHistory(db, month), [])
  db.savings = { '2032-02-29': 12345, '2032-01-08': 111, '2032-02-03': 230, '2032-04-02': 0 }
  validate(db)
  assert.deepEqual(savingsHistory(db, '2031-12'), [])
  assert.deepEqual(savingsHistory(db, '2032-03')[0], ['2032-02-29', 12345])
  assert.equal(savingsHistory(db, '2032-04')[0][1], 0)
  assert.deepEqual(totals(db, month), before)
  for (const bad of [{ '2031-02-29': 50 }, { '2032-02-02': -1 }, { '2032-02-02': 0.5 }, []])
    assert.throws(() => validate({ ...db, savings: bad }))
})
test('Personnalisation sans écriture comptable et regroupement des télécoms', () => {
  const db = fresh()
  const rows = ['Télécoms', 'Télécommunications', 'Abonnements', 'Carburant et voiture'].map((cat, i) => ({
    name: cat,
    id: String(i),
    kind: 'expense',
    cat,
    start: db.month,
    step: 1,
    plan: 100,
    actual: null,
  }))
  db.entries = rows
  const before = totals(db, db.month)
  db.hidden = [7, 8]
  db.starters = ['Internet']
  validate(db)
  assert.deepEqual(totals(db, db.month), before)
  const groups = cashGroups(before.rows)
  assert.equal(groups[8].value, 300)
  assert.equal(groups[7].value, 100)
  assert.throws(() => validate({ ...db, hidden: [-1] }))
})
test('Comptes distincts, soldes négatifs, virement interne, opérations non affectées', () => {
  const { accountSummary } = require('./.test/src/domain/budget.js')
  const db = fresh(),
    m = db.month
  db.accounts = [
    { name: 'A', openings: { [m]: 10000 } },
    { name: 'B', openings: { [m]: -500 } },
  ]
  const base = {
    start: m,
    step: 1,
    end: m,
    cat: 'Transports',
    name: 'Test',
    kind: 'expense',
    account: 'A',
    plan: 500,
    actual: null,
  }
  db.entries = [
    { ...base, id: 'a' },
    { ...base, id: 'b', kind: 'transfer', destination: 'B', actual: 700 },
    { ...base, id: 'c', account: '' },
    { ...base, id: 'd', kind: 'detail' },
    { ...base, id: 'e', kind: 'income', meal: true },
    { ...base, id: 'f', account: 'B', actual: 0 },
  ]
  validate(db)
  const t = totals(db, m)
  const { accounts, pending } = accountSummary(db, m, t.rows)
  assert.deepEqual(
    accounts.map((a) => [a.opening + a.paid, a.opening + a.net]),
    [
      [9300, 8800],
      [200, 200],
    ],
  )
  assert.deepEqual(
    pending.map((r) => r.id),
    ['c'],
  )
  assert.equal(t.balance, -500)
  assert.equal(accountSummary(db, '2034-01', []).accounts[0].opening, undefined)
  assert.throws(() => validate({ ...db, accounts: [db.accounts[0], { name: 'a', openings: {} }] }))
  assert.throws(() => validate({ ...db, accounts: [{ name: 'A', openings: { bad: 12 } }] }))
})
test('Tickets · mois de l’achat, détail visible sans paiement ni enveloppe', () => {
  const { specialist } = require('./.test/src/features/tables.js')
  state.month = '2032-05'
  state.section = 2
  state.data = fresh()
  const receipt = {
    date: '2032-05-07',
    store: 'Test & Co',
    ref: 'r',
    docId: 'x',
    rows: [['POMMES', 2, 170, 0]],
  }
  state.data.receipts = [receipt, { ...receipt, date: '2032-04-30', store: 'Autre mois', docId: 'y' }]
  const t = totals(state.data, state.month)
  const html = specialist(t)
  assert.match(html, /Tickets du mois \(1\)/)
  assert.match(html, /Test &amp; Co/)
  assert.match(html, /POMMES/)
  assert.match(html, /3,40/)
  assert.doesNotMatch(html, /Autre mois/)
  assert.equal(t.expense, 0)
})
test('Ticket de magasin avec net à payer et facture avec total TTC', () => {
  assert.equal(detectType('AUCHAN\nTOMATES 1,70\nNET A PAYER 1,70'), kinds[1])
  assert.equal(detectType('Facture\nCARREFOUR\nPRODUIT 1,70\nTOTAL TTC 1,70'), kinds[3])
})
