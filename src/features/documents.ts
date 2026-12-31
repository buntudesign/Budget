import type { Operation, Receipt, Article, Paper } from '../domain/model.js'
import {
  $,
  amount,
  btn,
  categories,
  dialog,
  esc,
  field,
  icon,
  modal,
  opt,
  options,
  select,
  types,
} from '../ui/components.js'
import { state } from '../core/state.js'
import {
  excelColumns,
  excelOperations,
  excelDate,
  excelFields,
  type Columns,
  classify,
  detectType,
  kinds,
  operations,
  readDate,
  readReceipt,
} from '../domain/documents.js'
import { addPaper, formats, protect, recover, storePaper } from '../core/storage.js'
import { cents, euros, label, money, uid } from '../core/format.js'
import { managedFood, monthOK, rawItems } from '../domain/budget.js'
import { documentText, workbook, isExcel } from './readers.js'
import { grocerySummary } from '../domain/grocery-periods.js'
import { ticketSum } from '../domain/receipts.js'
import { change } from '../ui/changes.js'
import { showTicket } from './groceries.js'
import { compose } from './cards.js'
import { go, goMonth, openSection } from '../ui/navigation.js'

type LoanReview = (text: string) => void
function papers(reviewLoan?: LoanReview, cardMode = false) {
  modal(
    'Mes documents',
    `<p class="small">${state.blank ? 'Essai sans clé. Utilisez des fichiers fictifs. Tout disparaît au rechargement.' : 'Documents chiffrés dans ce navigateur uniquement. Gardez les originaux, ils ne figurent pas dans la sauvegarde JSON.'}</p>
 <div class="fields sp">${select('doctype', 'Document', reviewLoan ? options(['Relevé ou échéancier de prêt'], 'Relevé ou échéancier de prêt') : options(['Automatique', ...kinds], cardMode ? kinds[5] : 'Automatique'))}${field('period', cardMode ? 'Mois du débit' : 'Mois', state.month, 'type="month" min="1900-01" max="2199-12" required')}</div>
 <label class="pick">${icon('Upload', 26)}${reviewLoan ? 'Choisir un relevé ou un tableau d’amortissement' : 'Choisir des fichiers'}
 <small>Excel (.xlsx, .xls), photo, PDF, CSV ou texte · 20 Mo par fichier</small>
 <input id="papers" type="file" multiple accept=".xlsx,.xls,.pdf,.jpg,.jpeg,.png,.webp,.heic,.heif,.avif,.bmp,.txt,.csv,.tsv"></label>
 <div id="selection"></div><button id="submitDocs" class="primary" type="button" disabled>Importer et extraire</button><p class="small">Lecture sur cet appareil. Vérifiez les résultats avant de les intégrer au budget.</p>
 ${!reviewLoan && !cardMode && state.data.receipts?.length ? btn('tickets', 'Tous mes tickets (' + state.data.receipts.length + ')', 'ReceiptText', 'link') : ''}
 <p role="status" id="feedback"></p><div id="library"></div>`,
  )
  const input = $('#papers'),
    feedback = $('#feedback'),
    list = $('#library'),
    period = $('[name=period]'),
    category = $('[name=doctype]')
  if (reviewLoan) {
    input.multiple = false
    period.disabled = true
    category.disabled = true
  }
  async function refresh() {
    const entries: Paper[] = []
    try {
      for (const id of await storePaper('getAllKeys')) {
        const box = await storePaper('get', id)
        if (!box) continue
        const meta = JSON.parse(new TextDecoder().decode(await recover(box.info)))
        entries.push({ ...meta, id })
      }
    } catch {
      list.textContent = 'Lecture impossible. Vérifiez le stockage du navigateur.'
      return
    }
    entries.sort((a, b) => b.time - a.time)
    list.innerHTML = entries.length ? '' : '<div class="empty">Aucun document importé.</div>'
    for (const item of entries) {
      const el = document.createElement('section')
      el.className = 'paper'
      el.innerHTML = `<b>${esc(item.name)}</b><br><small>${esc(item.type)} · ${esc(label(item.month))}</small>
   <div class="row"><button class="soft">Consulter</button><button class="soft">Extraire</button><button class="danger">Supprimer</button></div>`
      const [view, record, remove] = Array.from(el.querySelectorAll('button'))
      if (!view || !record || !remove) throw Error('Actions indisponibles')
      view.onclick = async () => {
        try {
          const box = await storePaper('get', item.id)
          if (!box) throw Error('Document absent')
          const blob = new Blob([await recover(box.file)], { type: formats[item.ext] })
          const url = URL.createObjectURL(blob)
          const pane = document.createElement('div')
          pane.innerHTML = `<p><a download="${esc(item.name)}" href="${url}">Télécharger l’original</a></p>`
          if (formats[item.ext] === 'text/plain') {
            const pre = document.createElement('pre')
            pre.style = 'overflow:auto;max-height:40vh'
            pre.textContent = await blob.slice(0, 50000).text()
            pane.append(pre)
          } else if (item.ext === 'pdf')
            pane.innerHTML += `<iframe title="Document PDF" style="width:100%;height:44vh;border:0" src="${url}"></iframe>`
          else if (isExcel(item.ext))
            pane.innerHTML += '<p>Utilisez Extraire pour choisir une feuille et vérifier ses colonnes.</p>'
          else pane.innerHTML += `<img style="max-width:100%" alt="Aperçu du document" src="${url}">`
          view.disabled = true
          el.append(pane)
          dialog.addEventListener('close', () => URL.revokeObjectURL(url), { once: true })
        } catch {
          feedback.textContent = 'Impossible de lire ce document.'
        }
      }
      const ticket = state.data.receipts?.find((t) => t.docId === item.id)
      const integrated = state.data.entries.some((e) => e.docId === item.id)
      if (isExcel(item.ext) && !reviewLoan) {
        const used = new Set(
          state.data.entries.map((e) => e.docId).filter((id) => id?.startsWith(item.id + ':sheet:')),
        )
        if (used.size) el.querySelector('small')!.textContent += ' · Feuilles intégrées · ' + used.size
      }
      if (ticket && !reviewLoan) {
        el.querySelector('small')!.textContent =
          'Dans Courses · ' + label(ticket.date.slice(0, 7)) + ' · ' + money(ticketSum(ticket.rows))
        record.textContent = 'Voir dans Courses'
        record.className = 'primary'
        record.onclick = () => showTicket(ticket)
      } else if (integrated && !reviewLoan) {
        record.disabled = true
        record.textContent = 'Intégré'
      } else {
        if (!reviewLoan && !cardMode && !isExcel(item.ext)) {
          el.querySelector('small')!.textContent += ' · Original seul, sans intégration'
          record.textContent = 'Extraire et vérifier'
        }
        record.onclick = () =>
          readQueue([cardMode ? { ...item, type: kinds[5], month: period.value } : item], reviewLoan)
      }
      remove.onclick = async () => {
        if (!confirm('Supprimer la copie de « ' + item.name + ' » de MAP ?')) return
        try {
          await storePaper('delete', item.id)
          await refresh()
        } catch {
          feedback.textContent = 'Suppression impossible.'
        }
      }
      list.append(el)
    }
  }

  const submit = $('#submitDocs'),
    selection = $('#selection')
  input.onchange = () => {
    submit.disabled = !(input.files ?? []).length
    selection.textContent = Array.from(input.files ?? [], (f) => f.name).join(' · ')
    feedback.textContent =
      !reviewLoan && (input.files ?? []).length ? 'Choisissez le type ou laissez MAP le détecter.' : ''
  }
  submit.onclick = async () => {
    if (!monthOK(period.value)) {
      feedback.textContent = 'Choisissez un mois valide.'
      return
    }
    const files = [...(input.files ?? [])],
      failed = [],
      month = period.value,
      type = category.value,
      queue = []
    submit.disabled = true
    input.disabled = true
    input.parentElement!.classList.add('busy')
    feedback.textContent = 'Enregistrement local…'
    for (const file of files) {
      try {
        queue.push(await addPaper(file, type, month))
      } catch {
        failed.push(file.name)
      }
    }
    if (!submit.isConnected) return
    selection.textContent = ''
    input.disabled = false
    input.value = ''
    input.parentElement!.classList.remove('busy')
    if (failed.length) alert('Format, taille ou stockage à vérifier pour ' + failed.join(', '))
    if (queue.length) readQueue(queue, reviewLoan)
    else feedback.textContent = 'Aucun fichier enregistré.'
  }
  refresh()
}
async function readQueue(queue: Paper[], reviewLoan?: LoanReview) {
  const item = queue.shift()
  if (!item) return
  modal(
    'Lecture du document',
    `<p>${esc(item.name)}</p><p id="reading" role="status">Préparation…</p><p class="small">${queue.length ? queue.length + ' autre(s) document(s) en attente. ' : ''}Les originaux sont enregistrés. Vous pourrez reprendre leur lecture dans Documents.</p>${btn('docs', 'Retour aux documents', '', 'soft')}`,
  )
  const status = $('#reading'),
    alive = () => dialog.open && status.isConnected
  const done = (saved = false) => {
    if (queue.length) {
      readQueue(queue)
      return true
    }
    if (!saved) papers()
    return false
  }
  let timeout: number | undefined
  try {
    const box = await storePaper('get', item.id)
    if (!box) throw Error('Document absent')
    const file = new File([await recover(box.file)], item.name, { type: formats[item.ext] })
    if (isExcel(item.ext)) {
      status.textContent = 'Lecture du classeur Excel…'
      const book = await workbook(file)
      if (alive()) chooseSheet(item, book, done, reviewLoan)
      return
    }
    const text = await Promise.race([
      documentText(file, (msg) => (status.textContent = msg), alive),
      new Promise<never>((_, fail) => (timeout = setTimeout(() => fail(Error()), 180000))),
    ])
    if (!alive()) return
    if (reviewLoan) return reviewLoan(text)
    if (item.type === 'Relevé ou échéancier de prêt') {
      modal(
        'Emprunt',
        '<p>Ouvrez le crédit dans Crédits et dettes, puis choisissez ce document depuis sa fiche.</p>',
      )
      return
    }
    reviewDocument(item, text, done)
  } catch {
    if (!alive()) return
    if (isExcel(item.ext)) {
      modal(
        'Excel illisible',
        '<p>Vérifiez que le classeur est valide, sans mot de passe et enregistré au format .xlsx ou .xls.</p><button id="nextDoc">Continuer</button>',
      )
      $('#nextDoc').onclick = () => done()
      return
    }
    if (reviewLoan) return reviewLoan('')
    modal(
      'Lecture impossible',
      `<p>${esc(item.name)} reste dans Documents. Vérifiez la connexion, la lisibilité et la protection éventuelle du PDF.</p><div class="actions"><button id="manualDoc">Saisir les lignes</button><button class="primary" id="nextDoc">${queue.length ? 'Suivant' : 'Mes documents'}</button></div>`,
    )
    $('#manualDoc').onclick = () => reviewDocument(item, '', done)
    $('#nextDoc').onclick = () => done()
  } finally {
    clearTimeout(timeout)
  }
}

function reviewDocument(
  item: Paper,
  text: string,
  done: (saved?: boolean) => boolean,
  excel?: { ops: Operation[]; skipped: number; docId: string; sheet: string; back: () => void },
) {
  let type =
    item.type === kinds[5]
      ? kinds[5]
      : excel
        ? 'Excel'
        : item.type === 'Automatique'
          ? detectType(text)
          : item.type
  const month = item.month,
    docId = excel?.docId ?? item.id
  function draw() {
    if (type === kinds[5]) {
      const ops = excel?.ops ?? operations(text, type, month)
      goMonth(month)
      openSection(12)
      compose(undefined, {
        ops,
        docId,
        name: item.name,
        done,
        text: text || ops.map((o) => o.date + ' · ' + o.name + ' · ' + money(o.value)).join('\n'),
      })
      return
    }
    const receipt = type === kinds[1],
      bank = type === kinds[2]
    const parsed = receipt ? readReceipt(text) : null
    const lines = excel ? excel.ops : parsed ? parsed.rows : operations(text, type, month)
    const date = readDate(text, month) || month + '-01'
    const ref = text.match(/ticket\s*[:#n°]*\s*(\d{3,})/i)?.[1] || ''
    const shop =
      text.match(
        /\b(auchan|carrefour|decathlon|aldi|lidl|leclerc|intermarché|monoprix|super u|picard)\b/i,
      )?.[0] || ''
    const store = shop
      ? shop.charAt(0).toUpperCase() + shop.slice(1).toLowerCase()
      : text.split('\n')[0]!.trim().slice(0, 50) || 'Magasin'
    modal(
      'Vérifier la lecture',
      `<p class="small" style="overflow-wrap:anywhere">${esc(item.name)} · original enregistré sur cet appareil</p>
  ${excel ? `<p>${esc(excel.sheet)} · ${lines.length} opération(s) · ${excel.skipped} ligne(s) ignorée(s) (totaux ou données invalides)</p><button id="backExcel" class="link">Revoir les colonnes</button>` : select('reviewType', 'Type de document', options(kinds, type))}
  ${excel ? '' : `<details><summary>Texte extrait</summary><pre class="sourceText">${esc(text) || 'Aucun texte reconnu'}</pre></details>`}
  <form id="review">
  ${
    receipt
      ? `<div class="fields">${field('shop', 'Magasin', store, 'required maxlength="80"')}${field('purchase', 'Date', date, 'type="date" required')}</div>
  <p class="small" id="destination"></p>
  <div class="scanLine"><b>Article</b><b>Qté</b><b>Prix €</b><b>Remise €</b><b></b></div>`
      : `<p class="small">${bank ? 'Journal · Les montants sans signe sont à vérifier. Cochez uniquement les opérations à intégrer.' : 'Vérifiez la date, le montant et la catégorie. Choisissez une ligne prévue si elle existe déjà.'}</p>`
  }
  ${!lines.length ? '<p class="neg">Aucune ligne exploitable détectée. Vérifiez le texte ou ajoutez une ligne.</p>' : ''}
  <div id="docLines"></div>
  <button type="button" class="soft" id="extraLine">+ ${receipt ? 'Article' : 'Opération'}</button>
  ${receipt ? `<label class="includePay"><input type="checkbox" name="charge">Ajouter aussi le paiement au journal</label><small>Décoché, seuls les articles sont enregistrés dans Courses. Cochez si le paiement manque au budget.</small>` : ''}
  <div class="reviewBar">${receipt ? '<p id="ticketSum"></p>' : ''}<p id="reviewMessage"  role="alert" class="neg"></p>
  <div class="actions"><button type="button" id="skipDoc">${receipt ? 'Valider plus tard' : 'Document seul'}</button><button class="primary" id="acceptDoc">${receipt ? 'Valider dans Courses' : 'Valider dans le journal'}</button></div></div></form>`,
    )
    const form = $('#review'),
      list = $('#docLines'),
      message = $('#reviewMessage')
    const rowsHere = () => [...list.children]
    const val = (row: Element, key: string) =>
      row.querySelector<HTMLInputElement>('[name="' + key + '"]')!.value.trim()
    const readRows = (): Article[] =>
      rowsHere().map((r) => [
        val(r, 'article').toUpperCase(),
        Number(val(r, 'qty')),
        cents(val(r, 'price')),
        cents(val(r, 'discount')),
      ])
    function recalc() {
      if (!receipt) return
      const total = ticketSum(readRows()),
        line = $('#ticketSum')
      line.textContent =
        rowsHere().length +
        ' lignes · ' +
        money(total) +
        (parsed!.total == null
          ? ' · Aucun total imprimé reconnu'
          : total === parsed!.total
            ? ' · Total vérifié'
            : ' · Ticket ' + money(parsed!.total) + ' · Écart ' + money(total - parsed!.total))
      line.className = total === parsed!.total ? 'pos' : 'neg'
    }
    function append(input?: Article | Operation) {
      const el = document.createElement('div')
      list.append(el)
      if (receipt) {
        el.className = 'scanLine'
        const [n, q, p, d] = Array.isArray(input) ? input : ['', 1, 0, 0]
        const dec = 'inputmode="decimal" pattern="[0-9]{1,6}([,.][0-9]{1,2})?" required'
        el.innerHTML = `<input name="article" aria-label="Article" maxlength="120" required value="${esc(n)}"><input name="qty" type="number" aria-label="Quantité" min="1" max="9999" required value="${q}"><input name="price" aria-label="Prix unitaire" ${dec} value="${euros(p)}"><input name="discount" aria-label="Remise" ${dec} value="${euros(d)}"><button type="button" aria-label="Retirer cet article">×</button>`
        el.querySelector('button')!.onclick = () => {
          el.remove()
          recalc()
        }
      } else {
        if (Array.isArray(input)) throw Error('Ligne invalide')
        const x: Operation = input ?? {
          name: '',
          kind: 'expense',
          date: month + '-01',
          value: 0,
          cat: 'Autres achats',
        }
        el.className = 'scanOp'
        const status = excel
          ? x.planned === false
            ? 'paid'
            : 'planned'
          : type === kinds[0] || bank
            ? 'paid'
            : 'planned'
        const already = rawItems(state.data, x.date.slice(0, 7)).some(
          (t) =>
            t.kind === x.kind &&
            (excel ? t.name === x.name && (t.actual ?? t.plan) === x.value : t.actual === x.value),
        )
        el.innerHTML = `<label class="includePay"><input name="include" type="checkbox" ${already || x.unknown ? '' : 'checked'}>${already ? 'Doublon possible · vérifier' : x.unknown ? 'Sens du paiement à vérifier' : 'Inclure cette opération'}</label>
    <div class="fields">${field('name', 'Libellé', x.name, 'maxlength="180"', 'full')}${field('date', 'Date', x.date, 'type="date"')}${amount('amount', x.plan != null && !x.planned ? 'Montant réel' : 'Montant', x.value, false)}${x.plan != null && !x.planned ? amount('originalPlan', 'Montant prévu', x.plan) : ''}
    ${select('kind', 'Sens', (['expense', 'income', 'transfer'] as const).map((k) => opt(k, types[k], x.kind)).join(''))}
    ${select('cat', 'Catégorie', options([...new Set([...categories(), x.cat])], x.cat))}${select('status', 'Statut', opt('planned', 'Prévu', status) + opt('paid', 'Réel', status), 'full')}<label class="full">Affectation<select name="link"></select></label></div>`
        const links = () => {
          const k = val(el, 'kind'),
            dt = val(el, 'date').slice(0, 7)
          const possible = monthOK(dt)
            ? rawItems(state.data, dt).filter(
                (t) => t.kind === k && t.actual == null && !managedFood(state.data, dt, t.id),
              )
            : []
          possible.sort((a, b) => Math.abs(a.plan - x.value) - Math.abs(b.plan - x.value))
          el.querySelector<HTMLInputElement>('[name=link]')!.innerHTML =
            `<option value="">Nouvelle opération</option>` +
            possible
              .map((t) => `<option value="${esc(t.id)}">${esc(t.name)} · ${money(t.plan)}</option>`)
              .join('')
        }
        el.querySelector<HTMLInputElement>('[name=date]')!.onchange = links
        el.querySelector<HTMLInputElement>('[name=kind]')!.onchange = () => {
          el.querySelector<HTMLInputElement>('[name=cat]')!.value = classify(
            val(el, 'name'),
            val(el, 'kind') === 'income',
          )
          links()
        }
        links()
      }
    }
    if (receipt) {
      const purchase = form.querySelector<HTMLInputElement>('[name=purchase]')!
      const check = form.elements.charge
      const info = check.closest('label')!.nextElementSibling!
      const normal = info.textContent
      const refresh = () => {
        const target = purchase.value.slice(0, 7)
        $('#destination').textContent = monthOK(target)
          ? 'Après validation · Alimentation et courses → Tickets · ' +
            label(target) +
            '. Vérifiez la date et les articles.' +
            (state.data.hidden?.includes(2) ? ' Le poste Courses sera réaffiché.' : '')
          : 'Vérifiez la date du ticket.'
        check.disabled = managedFood(state.data, target)
        if (check.disabled) check.checked = false
        info.textContent = check.disabled
          ? 'Le module Courses intègre ce ticket dans son total sans ajouter de deuxième dépense.'
          : normal
      }
      purchase.onchange = refresh
      refresh()
    }
    lines.forEach(append)
    recalc()
    form.oninput = recalc
    $('#extraLine').onclick = () => {
      append()
      recalc()
      list.lastElementChild!.querySelector<HTMLInputElement>('input:not([type=checkbox])')!.focus()
    }
    if (excel) $('#backExcel').onclick = excel.back
    else
      $('[name=reviewType]').onchange = (e) => {
        type = (e.target as HTMLSelectElement).value
        draw()
      }
    const saveType = async () => {
      if (excel || item.type === type) return
      const box = await storePaper('get', docId)
      if (!box) throw Error('Document absent')
      const { id, ...meta } = item
      box.info = await protect(new TextEncoder().encode(JSON.stringify({ ...meta, type })))
      await storePaper('put', docId, box)
      item.type = type
    }
    $('#skipDoc').onclick = async () => {
      try {
        await saveType()
        done()
      } catch {
        message.textContent = 'Enregistrement impossible.'
      }
    }
    form.onsubmit = async (e) => {
      e.preventDefault()
      const ops: Operation[] = []
      let ticket: Receipt | undefined
      message.textContent = ''
      if (receipt) {
        const rows = readRows(),
          date = val(form, 'purchase'),
          store = val(form, 'shop'),
          total = ticketSum(rows)
        if (
          !monthOK(date.slice(0, 7)) ||
          !store ||
          !rows.length ||
          rows.some(([n, q, p, d]) => !n || d > q * p) ||
          !Number.isSafeInteger(total) ||
          total > 1e11
        ) {
          message.textContent = 'Vérifiez les articles, le magasin et les remises.'
          return
        }
        if (
          state.data.receipts?.some(
            (t) =>
              t.date === date && ((ref && ref === t.ref) || JSON.stringify(t.rows) === JSON.stringify(rows)),
          )
        ) {
          message.textContent = 'Ce ticket figure déjà dans Courses.'
          message.insertAdjacentHTML('beforeend', btn('tickets', 'Voir mes tickets', 'ReceiptText', 'link'))
          return
        }
        if (
          parsed!.total !== null &&
          parsed!.total !== total &&
          !confirm('Le total diffère du ticket. Importer seulement les articles affichés ?')
        )
          return
        ticket = { store, date, rows, ref: ref || docId.slice(0, 8), docId }
        if (form.elements.charge.checked && !managedFood(state.data, date.slice(0, 7)))
          ops.push({ date, name: store, cat: 'Courses', value: total, kind: 'expense' })
      } else {
        for (const el of rowsHere()) {
          if (!el.querySelector<HTMLInputElement>('[name=include]')!.checked) continue
          const date = val(el, 'date'),
            value = cents(val(el, 'amount')),
            plan = el.querySelector('[name=originalPlan]') ? cents(val(el, 'originalPlan')) : undefined,
            name = val(el, 'name'),
            kind =
              val(el, 'kind') === 'income'
                ? 'income'
                : val(el, 'kind') === 'transfer'
                  ? 'transfer'
                  : 'expense',
            cat = val(el, 'cat'),
            link = val(el, 'link')
          if (
            !name ||
            !monthOK(date.slice(0, 7)) ||
            !val(el, 'amount') ||
            (!value && !plan) ||
            !Number.isSafeInteger(value) ||
            value > 1e11
          ) {
            message.textContent = 'Vérifiez les dates, les libellés et les montants.'
            return
          }
          if (link && ops.some((o) => o.link === link && o.date.slice(0, 7) === date.slice(0, 7))) {
            message.textContent = 'Deux paiements visent la même prévision.'
            return
          }
          if (kind === 'expense' && cat === 'Courses' && managedFood(state.data, date.slice(0, 7))) {
            message.textContent =
              'Ce mois est géré dans Courses. Décochez cette opération et renseignez le total dans l’enveloppe.'
            return
          }
          const planned = val(el, 'status') === 'planned'
          ops.push({ name, date, value: planned ? (plan ?? value) : value, plan, kind, cat, link, planned })
        }
        if (!ops.length) {
          message.textContent = 'Cochez au moins une opération à intégrer.'
          return
        }
      }
      if (
        state.data.receipts?.some((t) => t.docId === docId) ||
        state.data.entries.some((t) => t.docId === docId)
      ) {
        message.textContent = 'Ce document a déjà été intégré.'
        return
      }
      if (
        ops.some(
          (o) =>
            !o.planned &&
            rawItems(state.data, o.date.slice(0, 7)).some(
              (t) => t.actual === o.value && t.kind === o.kind && t.day === +o.date.slice(-2),
            ),
        ) &&
        !confirm('Un montant identique existe déjà à cette date. Continuer ?')
      )
        return
      $('#acceptDoc').disabled = true
      const before = state.data
      try {
        await saveType()
        await change(
          type + ' · ' + (ticket ? ticket.rows.length + ' articles' : ops.length + ' opération(s)'),
          (d) => {
            if (ticket) {
              ;(d.receipts ??= []).push(ticket)
              if (d.hidden?.includes(2)) d.hidden = d.hidden.filter((id) => id !== 2)
              const month = ticket.date.slice(0, 7),
                basket = d.baskets?.[month]
              if (basket?.linked) {
                const summary = grocerySummary(month, basket, d.receipts)
                basket.spent = summary.spent
                const line = d.entries.findLast(
                  (e) => e.id === basket.id && e.start === month && e.end === month,
                )
                if (!line) throw Error('Ligne Courses introuvable')
                line.actual = summary.actual
              }
            }
            for (const o of ops) {
              const start = o.date.slice(0, 7),
                day = Number(o.date.slice(-2))
              const planned = o.link && rawItems(d, start).find((t) => t.id === o.link)
              const entry = planned || {
                id: uid(),
                kind: o.kind,
                cat: o.cat,
                name: o.name,
                plan: o.plan ?? o.value,
                flex: false,
                note: '',
              }
              d.entries.push({
                ...entry,
                start,
                end: start,
                day,
                plan: o.planned ? o.value : entry.plan,
                actual: o.planned ? null : o.value,
                step: 1,
                single: true,
                docId,
              })
            }
          },
        )
        if (state.data !== before) {
          if (!done(true)) {
            if (ticket) showTicket(ticket)
            else {
              go(1, { date: ops[0]!.date.slice(0, 7) })
            }
          }
        }
      } catch {
        message.textContent = 'Impossible de valider ce document.'
      }
      if (state.data === before) $('#acceptDoc').disabled = false
    }
  }
  draw()
}

export { papers }

function chooseSheet(
  item: Paper,
  book: Awaited<ReturnType<typeof workbook>>,
  done: (saved?: boolean) => boolean,
  loan?: LoanReview,
) {
  modal(
    'Importer Excel',
    `<p class="small">${esc(item.name)} · ${label(item.month)}</p>${select('sheet', 'Feuille', book.map((s, i) => opt(i, esc(s.name), 0)).join(''))}
  <div id="excelMapping"></div><p id="excelMsg" role="status"></p><div class="actions"><button id="skipSheet">Passer</button><button class="primary" id="readSheet">Vérifier les lignes</button></div>`,
  )
  const sheet = dialog.querySelector<HTMLSelectElement>('[name=sheet]')!
  const area = $('#excelMapping'),
    msg = $('#excelMsg'),
    next = dialog.querySelector<HTMLButtonElement>('#readSheet')!
  $('#skipSheet').onclick = () => done()
  const keys = Object.keys(excelFields) as (keyof Columns)[]
  const val = (name: string) => area.querySelector<HTMLInputElement>('[name="' + name + '"]')!.value
  function draw() {
    const index = Number(sheet.value),
      source = book[index]
    area.innerHTML = ''
    next.disabled = true
    if (!source) {
      msg.textContent = 'Aucune feuille lisible.'
      return
    }
    const docId = item.id + ':sheet:' + index
    if (!loan && state.data.entries.some((e) => e.docId === docId)) {
      msg.textContent = 'Feuille déjà intégrée. Choisissez une autre feuille.'
      return
    }
    try {
      const { rows, width, missing, date1904 } = source.read()
      if (!width) {
        msg.textContent = 'Feuille vide ou sans valeurs calculées.'
        return
      }
      let header = rows.findIndex((row) => {
        if (!row) return false
        const c = excelColumns(row)
        return c.name >= 0 && Math.max(c.plan, c.actual, c.value, c.debit, c.credit) >= 0
      })
      if (header < 0) header = rows.findIndex((row) => row?.some(Boolean))
      const warn = missing ? `${missing} cellule(s) en erreur ou sans résultat. ` : ''
      msg.textContent = ''
      area.innerHTML = `<p class="small">${warn}MAP lit les valeurs enregistrées. Les formules ne sont pas recalculées. ${loan ? '' : 'Sans date, les lignes seront affectées au premier jour du mois choisi.'}</p>`
      if (loan) {
        const dateIndex = rows.reduce(
          (idx, row) => (idx >= 0 ? idx : row.findIndex((x) => /^date/i.test(x ?? ''))),
          -1,
        )
        const text = rows
          .map((row) =>
            row.map((v, i) => (i === dateIndex ? excelDate(v, item.month, date1904) || v : v)).join(';'),
          )
          .join('\n')
        area.innerHTML += `<pre class="sourceText">${esc(text.slice(0, 1000))}</pre>`
        next.onclick = () => loan(text)
        next.disabled = false
        return
      }
      area.innerHTML +=
        field(
          'header',
          'Ligne des titres (0 si absents)',
          header + 1,
          `type="number" min="0" max="${rows.length}"`,
        ) + '<div id="columns"></div>'
      function map() {
        const h = Number(val('header')),
          row = rows[h - 1] ?? []
        const detected = excelColumns(row)
        const sample = rows.slice(h).filter(Boolean).slice(0, 3)
        const choices = Array.from({ length: width }, (_, i) =>
          esc(i + 1 + ' · ' + (row[i] || sample[0]?.[i] || '—').slice(0, 55)),
        )
        $('#columns').innerHTML =
          `<details><summary>Aperçu de la feuille</summary><pre class="sourceText">${esc(
            [row, ...sample]
              .map((r) => r.join(' | '))
              .join('\n')
              .slice(0, 2000),
          )}</pre></details>
        <div class="fields">${keys.map((k) => select(k, excelFields[k], opt(-1, 'Ignorer', detected[k]) + choices.map((s, i) => opt(i, s, detected[k])).join(''))).join('')}
        ${select('fallback', 'Sens par défaut', options(['Dépense', 'Revenu'], 'Dépense'))}
        ${select('payment', 'Statut par défaut', options(['Prévu', 'Réel'], 'Prévu'))}</div>`
        msg.textContent = ''
      }
      map()
      area.querySelector<HTMLInputElement>('[name=header]')!.onchange = map
      next.disabled = false
      next.onclick = () => {
        const columns = {} as Columns
        for (const k of keys) columns[k] = Number(val(k))
        const choices = Object.values(columns).filter((i) => i >= 0)
        if (
          columns.name < 0 ||
          Math.max(columns.value, columns.actual, columns.plan, columns.debit, columns.credit) < 0
        ) {
          msg.textContent = 'Sélectionnez un libellé et au moins une colonne de montants.'
          return
        }
        if (
          Number(columns.plan >= 0 || columns.actual >= 0) +
            Number(columns.value >= 0) +
            Number(columns.credit >= 0 || columns.debit >= 0) >
          1
        ) {
          msg.textContent =
            'Choisissez un seul mode de lecture des montants (prévu et réel, montant seul ou débit et crédit). Les autres colonnes doivent être sur Ignorer.'
          return
        }
        if (new Set(choices).size !== choices.length) {
          msg.textContent = 'Une colonne est utilisée deux fois. Vérifiez la correspondance.'
          return
        }
        const result = excelOperations(
          rows.slice(Number(val('header'))),
          columns,
          item.month,
          date1904,
          val('fallback') === 'Revenu' ? 'income' : 'expense',
          val('payment') === 'Réel',
        )
        if (!result.ops.length || result.ops.length > 500) {
          msg.textContent = result.ops.length
            ? 'Plus de 500 opérations. Divisez la feuille avant de réessayer.'
            : 'Aucune opération reconnue. Vérifiez les colonnes et les dates.'
          return
        }
        reviewDocument(item, '', done, {
          ...result,
          docId,
          sheet: source.name,
          back: () => chooseSheet(item, book, done),
        })
      }
    } catch (error) {
      msg.textContent = error instanceof Error ? error.message : 'Feuille illisible.'
    }
  }
  sheet.onchange = draw
  draw()
}
