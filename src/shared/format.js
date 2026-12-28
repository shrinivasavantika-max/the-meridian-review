const nf = (d) => new Intl.NumberFormat('en-US', { minimumFractionDigits: d, maximumFractionDigits: d })
const n0 = nf(0), n1 = nf(1), n2 = nf(2)

/** From thousands of USD to something readable. */
export function money(k) {
  if (k === 0) return '$0'
  if (k >= 1000) return `$${n1.format(k / 1000)}m`
  if (k >= 1) return `$${n1.format(k)}k`
  return `$${n0.format(k * 1000)}`
}
export const moneyLong = (k) => (k >= 1000 ? `US$${n1.format(k / 1000)} million` : k >= 1 ? `US$${n1.format(k)} thousand` : `US$${n0.format(k * 1000)}`)
/** The value exactly as the file holds it, in thousands of USD. */
export const thousands = (k) => n2.format(k)
// 99.96% must not read as 100.0% while other suppliers exist.
export const pct1 = (s) => `${(s > 99.9 && s < 99.995 ? n2 : n1).format(s)}%`
export const pct = (s) => (s === 0 ? '0%' : s < 0.01 ? '<0.01%' : `${n2.format(s)}%`)
export const count = (n) => n0.format(n)
export const kg = (q) => (q === null ? null : q >= 10 ? n0.format(q) : new Intl.NumberFormat('en-US', { maximumFractionDigits: 3 }).format(q))
export const degrees = (lon) => `${Math.abs(Math.round(lon))}° ${Math.round(lon) === 0 ? '' : lon > 0 ? 'E' : 'W'}`.trim()
