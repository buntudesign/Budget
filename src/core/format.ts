const cents = (v: unknown) => Math.round(Number(String(v).trim().replace(',', '.')) * 100)
const uid = () => crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-'),
  now = () => new Date().toISOString(),
  today = () => {
    let d = new Date()
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0')
  }
const plain = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[’']/g, ' ')
const euros = (n: number) => (n / 100).toFixed(2).replace('.', ',')
const euroText = (s: string) =>
  cents(
    s
      .replace(/[\s€+]/g, '')
      .replace(/EUR/gi, '')
      .replace(/\.(?=\d{3},)/g, ''),
  )
const money = (v: number) => (v / 100).toLocaleString('fr-FR', { style: 'currency', currency: 'EUR' })
const label = (m: string) => {
  let s = new Date(m + '-15T12:00:00').toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export { cents, euroText, euros, label, money, now, plain, today, uid }
