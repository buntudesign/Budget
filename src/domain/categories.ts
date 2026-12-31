import type { Row } from './model.js'
import { isCard } from './budget.js'

// The cash ledger counts the card debit. The analytical view attributes its lines instead.
const sections = [
  ['Revenus et ressources', 'Banknote', 'Revenus', 'Revenus exceptionnels'],
  ['Logement et énergie', 'House', 'Logement et énergie'],
  ['Alimentation et courses', 'ShoppingCart', 'Courses'],
  ['Crédits et dettes', 'Wallet', 'Crédits et dettes'],
  ['Famille et enfants', 'HeartPulse', 'Garde et enfants', 'École et formation', 'Aides aux proches'],
  ['Mobilité', 'Car', 'Transports'],
  ['Assurances et santé', 'HeartPulse', 'Assurances et mutuelle', 'Santé'],
  ['Voiture', 'Car', 'Carburant et voiture'],
  ['Abonnements et services', 'Laptop', 'Abonnements', 'Cloud et logiciels', 'Télécoms'],
  [
    'Vie quotidienne et loisirs',
    'Utensils',
    'Sport et loisirs',
    'Vêtements',
    'Sorties et restaurants',
    'Cadeaux',
    'Maison et travaux',
    'Autres achats',
    'Espèces à classer',
    'Imprévus',
  ],
  ['Banque et frais financiers', 'CreditCard', 'Banque et incidents', 'Carte à débit différé'],
  ['Épargne et patrimoine', 'Target', 'Épargne', 'Tontine versée'],
]
function sectionOf(e: Row) {
  if (e.kind === 'income') return 0
  if (isCard(e)) return 12
  if (e.cat === 'Télécommunications' && e.kind !== 'transfer') return 8
  if (e.kind === 'transfer') return 13
  const i = sections.findIndex((a, k) => k > 0 && (a[0] === e.cat || a.slice(2).includes(e.cat)))
  return i < 1 ? 9 : i
}
function cashGroups(lines: Row[]) {
  const groups = Array.from({ length: 14 }, (_, id) => ({
    id,
    members: [] as Row[],
    count: 0,
    plan: 0,
    actual: 0,
    value: 0,
  }))
  for (const e of lines) {
    const g = groups[sectionOf(e)]!
    g.members.push(e)
    if (e.kind !== 'detail') {
      g.count++
      g.plan += e.plan
      g.actual += e.actual ?? 0
      g.value += e.value
    }
  }
  return groups
}
function allocationByCategory(lines: Row[]) {
  const sums = Array<number>(13).fill(0)
  for (const e of lines) {
    if (e.kind !== 'expense' && !e.included) continue
    if (e.composed) {
      sums[12]! += e.value - e.plan
      continue
    }
    const index = e.included && e.cat === 'Carte à débit différé' ? 12 : sectionOf(e)
    sums[index]! += e.value
  }
  return sums
}
const defaults = sections.flatMap(([, , ...categories]) => categories)
const sectionName = (i: number) =>
  sections[i]?.[0] || ['Carte à débit différé', 'Virements internes'][i - 12] || ''
const sectionIcon = (i: number) => sections[i]?.[1] || (i === 12 ? 'CreditCard' : 'ArrowLeftRight')

export { allocationByCategory, cashGroups, defaults, sectionIcon, sectionName, sections }

// Suggestions only. A selected label never creates a financial movement on its own.
export const questions: [string, number, string, string[]][] = [
  [
    'Quels revenus percevez-vous ?',
    0,
    'Revenus',
    ['Salaire', 'Allocations', 'Pension', 'Revenus indépendants'],
  ],
  [
    'Que payez-vous pour le logement ?',
    1,
    'Logement et énergie',
    ['Loyer', 'Électricité', 'Gaz', 'Eau', 'Charges de copropriété'],
  ],
  ['Faites-vous les courses du foyer ?', 2, 'Courses', ['Courses']],
  [
    'Quels prêts remboursez-vous ?',
    3,
    'Crédits et dettes',
    ['Prêt immobilier', 'Prêt auto', 'Crédit à la consommation'],
  ],
  ['Quelles dépenses pour les enfants ?', 4, 'Garde et enfants', ['Garde', 'Cantine', 'Frais scolaires']],
  ['Comment vous déplacez-vous ?', 5, 'Transports', ['Transports en commun', 'Train', 'Vélo']],
  [
    'Utilisez-vous une voiture ?',
    7,
    'Carburant et voiture',
    ['Carburant', 'Stationnement', 'Entretien auto'],
  ],
  [
    'Quelles assurances payez-vous ?',
    6,
    'Assurances et mutuelle',
    ['Assurance habitation', 'Assurance auto', 'Mutuelle'],
  ],
  ['Avez-vous des frais de santé ?', 6, 'Santé', ['Soins']],
  ['Quels forfaits utilisez-vous ?', 8, 'Télécoms', ['Forfait mobile', 'Internet']],
  ['Et vos autres abonnements ?', 8, 'Abonnements', ['Streaming', 'Musique', 'Logiciels']],
  ['Quels loisirs souhaitez-vous suivre ?', 9, 'Sport et loisirs', ['Sport', 'Loisirs']],
  ['Payez-vous des frais bancaires ?', 10, 'Banque et incidents', ['Frais bancaires']],
  ['Épargnez-vous régulièrement ?', 11, 'Épargne', ['Épargne mensuelle']],
  ['Avez-vous une carte à débit différé ?', 12, 'Carte à débit différé', ['Carte à débit différé']],
]
export const suggestions = questions.flatMap(([, section, cat, names]) =>
  names.map((name) => ({ section, cat, name })),
)
