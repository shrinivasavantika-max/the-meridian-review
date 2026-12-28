// What the home page says, worked out from the project's dataset rather than typed in.
import { countries, economies, products, selection, supplierOf, economy, product, own, year } from '../supply-signal/model.js'
import { projects } from '../shared/projects.js'
import { money, pct1 } from '../shared/format.js'

const SIGNAL = projects.find((p) => p.id === 'supply-signal')
export const mapLink = (eco, prod, supplier) => `./${SIGNAL.path}?${new URLSearchParams({ view: 'map', importer: eco, product: prod, ...(supplier && { supplier }) })}`

/** `lead` is how many of the top suppliers the headline counts. */
const finding = (eco, prod, lead = 1) => {
  const e = economy(eco), p = product(prod), s = selection(eco, prod), top = s.suppliers.slice(0, lead)
  return {
    eco: e, top,
    figure: pct1(top.reduce((a, x) => a + x.share, 0)),
    text: `of ${own(e)} imported ${p.noun} came from ${top.map((x) => x.name).join(' and ')}.`,
    note: `${money(top.reduce((a, x) => a + x.valueK, 0))} of ${money(s.totalK)} in ${year}`,
    href: mapLink(eco, prod, lead === 1 ? top[0].key : undefined),
    group: { iso: e.iso, at: countries[e.iso].at, suppliers: s.suppliers.filter((x) => x.mapped && x.valueK > 0).map((x) => ({ key: x.key, at: countries[x.key].at, share: x.share })) },
  }
}
export const findings = [finding('uae', 'rice'), finding('singapore', 'dairy'), finding('singapore', 'palm-oil', 2), finding('uae', 'wheat'), finding('uae', 'maize')]

/** Everything the projects know about one country. */
export function dossier(iso) {
  const sold = economies.map((e) => ({
    e, rows: products.map((p) => ({ p, s: supplierOf(selection(e.id, p.id), iso) })).filter((r) => r.s?.valueK > 0).sort((a, b) => b.s.share - a.s.share),
  })).filter((x) => x.rows.length)
  const buyer = economies.find((e) => e.iso === iso)
  return { iso, name: countries[iso]?.name, sold, buyer, bought: buyer && products.map((p) => ({ p, s: selection(buyer.id, p.id) })) }
}
/** One line for the hover label. */
export function gist(iso) {
  const d = dossier(iso)
  if (d.buyer) return 'Importer in Supply Signal'
  if (!d.sold.length) return 'No trade in the data yet'
  return `Supplies ${d.sold.map((x) => (x.e.id === 'uae' ? 'the UAE' : x.e.name)).join(' and ')}`
}

export const index = [
  ...projects.flatMap((p) => [
    { kind: 'Project', name: p.name, note: p.line, href: `./${p.path}`, top: true },
    ...p.tools.map((t) => ({ kind: 'Tool', name: t.name, note: t.note, href: `./${p.path}${t.query}`, top: true })),
  ]),
  ...products.flatMap((p) => economies.map((e) => ({ kind: 'Food', name: `${p.name}, ${e.name}`, note: `${selection(e.id, p.id).countries} supplier countries`, href: mapLink(e.id, p.id) }))),
  ...Object.entries(countries).map(([iso, c]) => ({ kind: 'Country', name: c.name, note: gist(iso), iso })).sort((a, b) => a.name.localeCompare(b.name)),
]
export function search(text) {
  const q = text.trim().toLowerCase()
  if (!q) return index.filter((x) => x.top)
  const rank = (x) => { const n = x.name.toLowerCase(); return n.startsWith(q) ? 0 : n.split(/[\s,]+/).some((w) => w.startsWith(q)) ? 1 : n.includes(q) ? 2 : 9 }
  return index.map((x) => ({ x, r: rank(x) })).filter((o) => o.r < 9).sort((a, b) => a.r - b.r).slice(0, 7).map((o) => o.x)
}
