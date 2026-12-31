import { icons } from './icons.js'
import { defaults } from '../domain/categories.js'
import { state } from '../core/state.js'
import { cents, euros, money } from '../core/format.js'
import { partsTotal } from '../domain/budget.js'

const $ = (q) => document.querySelector(q),
  dialog = $('dialog')
const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  )
const icon = (k, n = 18) =>
  `<svg class="${k === 'CalendarDays' ? 'cal' : ''}" width="${n}" height="${n}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[k] || icons.ReceiptText}</svg>`
const btn = (a, t, i = '', cls = '', alt = '') =>
  `<button type="button" data-do="${esc(a)}" class="${cls}" ${alt ? 'aria-label="' + esc(alt) + '" title="' + esc(alt) + '"' : ''}>${i ? icon(i) : ''}${t}</button>`
const options = (arr, val) =>
  arr.map((a) => `<option value="${esc(a)}" ${val === a ? 'selected' : ''}>${esc(a)}</option>`).join('')
const types = { expense: 'Dépense', income: 'Revenu', detail: 'Détail inclus', transfer: 'Virement interne' }
const colors = ['#128573', '#e7a65a', '#7290d1', '#b58ccf', '#de7562', '#8aa673', '#67b2bc', '#b8a183']
const pict = (e) =>
  e.kind === 'income'
    ? 'Banknote'
    : e.kind === 'transfer'
      ? 'ArrowLeftRight'
      : /loyer|logement/i.test(e.cat)
        ? 'House'
        : /course|achat/i.test(e.cat)
          ? 'ShoppingCart'
          : /transp|voiture/i.test(e.cat)
            ? 'Car'
            : /crédit|carte/i.test(e.cat)
              ? 'CreditCard'
              : /télécom/i.test(e.cat)
                ? 'Wifi'
                : /loisirs|sorties/i.test(e.cat)
                  ? 'Utensils'
                  : /assurance|santé/i.test(e.cat)
                    ? 'HeartPulse'
                    : /cloud|abonnem/i.test(e.cat)
                      ? 'Laptop'
                      : 'ReceiptText'
const categories = () => [...new Set([...defaults, ...state.data.entries.map((e) => e.cat)])]
const scene = `<svg class="scene" viewBox="0 0 670 240" preserveAspectRatio="xMaxYMid slice" aria-hidden="true"><defs><linearGradient id="veil"><stop stop-color="#103f39" offset="0"/><stop stop-color="#103f39" offset=".42"/><stop offset="1" stop-color="#103f39" stop-opacity=".03"/></linearGradient><linearGradient id="sky" x2="0" y2="1"><stop stop-color="#1b6658"/><stop offset="1" stop-color="#81bea0"/></linearGradient></defs><path fill="url(#sky)" d="M0 0H670V240H0z"/><circle fill="#ffdb8d" cx="553" cy="82" r="44"/><path fill="#96c7a6" d="M250 152Q374 10 474 94T670 57V240H250Z"/><path fill="#47a38b" d="M220 141Q330 65 454 130Q502 150 596 91Q640 72 670 72V240H220Z"/><path fill="#197968" d="M0 160Q288 169 426 114Q500 90 590 147L670 197V240H0Z"/><path fill="#0c564a" d="M170 201Q365 142 449 172T670 112V240H170Z"/><path fill="#113e39" d="M180 220Q451 173 540 192T670 164V240H180Z"/><g stroke="#c7ebcd" stroke-width="1.5" fill="none"><path d="M425 60q5 -3 10 1q2 -6 9 -7M450 43q6 -3 10 1q2 -5 8 -6"/></g><path fill="url(#veil)" d="M0 0H670V240H0z"/></svg>`
function modal(title, html, save, extra = '', action = 'Enregistrer') {
  dialog.oninput = null
  dialog.scrollTop = 0
  dialog.className = ''
  dialog.innerHTML = `<div class="pair"><h2>${title}${state.trial ? '<small class="trialLabel">Simulation</small>' : ''}</h2>${btn('close', '', 'X', '', 'Fermer')}</div>${save ? `<form><div class="fields">${html}</div><div class="actions">${extra}<button class="primary">${action}</button></div></form>` : html}`
  if (save)
    (dialog.querySelector?.('form') || $('form')).onsubmit = (e) => {
      e.preventDefault()
      save(Object.fromEntries(new FormData(e.target)))
    }

  if (!dialog.open) dialog.showModal()
}
const field = (key, title, val = '', attr = '', cls = '') =>
  `<label class="${cls}">${title}<input name="${key}" value="${esc(val)}" ${attr}></label>`
const amount = (k, title, val, required = true) =>
  field(
    k,
    title + ' (€)',
    val == null ? '' : val / 100,
    'inputmode="decimal" pattern="[0-9]{1,9}([,.][0-9]{1,2})?" ' + (required ? 'required' : ''),
  )
const select = (key, title, opts, cls = '') =>
  `<label class="${cls}">${title}<select name="${key}">${opts}</select></label>`
const opt = (k, l, v) => `<option value="${k}" ${k === v ? 'selected' : ''}>${l}</option>`
const typeOptions = (val) =>
  Object.entries(types)
    .map(([k, l]) => opt(k, l, val))
    .join('')
function splitMarkup(title = 'Subdiviser le montant') {
  return `<details class="full" id="split"><summary>${title}</summary><div id="parts"></div><button class="soft" type="button" id="plusPart">+ Ajouter une ligne</button><p class="small" id="partSum"></p></details>`
}
function wireSplit(initial, onChange) {
  const list = $('#parts'),
    more = $('#plusPart')
  if (!list?.append) return
  function read() {
    return [...list.children].map((row) => ({
      name: row.children[0].value.trim(),
      amount: cents(row.children[1].value),
      cat: row.querySelector('select')?.value,
    }))
  }
  function update() {
    const parts = read(),
      sum = partsTotal(parts)
    $('#partSum').textContent = parts.length
      ? 'Total · ' + (Number.isFinite(sum) ? money(sum) : 'À vérifier')
      : ''
    onChange(parts, sum)
  }
  function append(p) {
    const row = document.createElement('div')
    row.className = 'splitRow'
    row.innerHTML = `<input placeholder="Libellé" aria-label="Libellé de la subdivision" required maxlength="80" value="${esc(p?.name)}"><input aria-label="Montant de la subdivision" inputmode="decimal" required pattern="[0-9]{1,9}([,.][0-9]{1,2})?" placeholder="0,00" value="${p ? euros(p.amount) : ''}"><button type="button" aria-label="Retirer la ligne" class="danger">×</button>`
    row.lastChild.onclick = () => {
      row.remove()
      update()
    }
    if (list.closest('.amexPanel')) {
      const picker = document.createElement('select')
      picker.setAttribute('aria-label', 'Catégorie de l’achat')
      picker.innerHTML = options(
        categories().filter((c) => !c.startsWith('Revenus')),
        'Autres achats',
      )
      row.append(picker)
    }
    list.append(row)
  }
  initial.forEach(append)
  if (initial.length) $('#split').open = true
  list.oninput = update
  more.onclick = () => {
    append()
    update()
    list.lastChild.firstChild.focus()
  }
  update()
  return read
}
function openInvalid(e) {
  const panel = e.target.closest('details')
  if (panel) panel.open = true
}
function kpis(values) {
  return `<div class="kpis">${values.map(([k, v]) => `<div><small>${k}</small><b class="${v < 0 ? 'neg' : ''}">${money(v)}</b></div>`).join('')}</div>`
}
let timer
function toast(t) {
  clearTimeout(timer)
  $('#toast').textContent = t
  timer = setTimeout(() => ($('#toast').textContent = ''), 3200)
}

export {
  $,
  amount,
  btn,
  categories,
  colors,
  dialog,
  esc,
  field,
  icon,
  kpis,
  modal,
  openInvalid,
  opt,
  options,
  pict,
  scene,
  select,
  splitMarkup,
  toast,
  typeOptions,
  types,
  wireSplit,
}
