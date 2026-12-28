// What the home page says about each project, worked out from its dataset rather than typed in.
import { countries, economies, mapGroup, products, selection, supplierOf, economy, product, own } from '../supply-signal/model.js'
import { projects } from '../shared/projects.js'
import { pct1 } from '../shared/format.js'

const SIGNAL = projects.find((p) => p.id === 'supply-signal')
export const linkTo = (p, tool) => `./${p.path}${tool?.query ?? ''}`
const mapLink = (eco, prod, supplier) => `./${SIGNAL.path}?${new URLSearchParams({ view: 'map', importer: eco, product: prod, ...(supplier && { supplier }) })}`

const top = selection('uae', 'rice').suppliers[0]
/** The one result worth knowing before opening a project. */
export const headline = {
  'supply-signal': { figure: pct1(top.share), text: `of ${own(economy('uae'))} imported ${product('rice').noun} came from ${top.name}.` },
}

/** Places to join to a project's drawer with lines. `weight` is a percentage and sets the thickness. */
export const routes = { 'supply-signal': mapGroup('uae', 'rice').suppliers.filter((s) => s.share > 0.03).map((s) => ({ at: s.at, weight: s.share })) }

/** A country's result goes to the import where it matters most. */
function country(iso) {
  const buyer = economies.find((e) => e.iso === iso)
  if (buyer) return { note: 'Importer in Supply Signal', href: mapLink(buyer.id, products[0].id) }
  const sales = economies.flatMap((e) => products.map((p) => ({ e, p, s: supplierOf(selection(e.id, p.id), iso) }))).filter((x) => x.s?.valueK > 0).sort((a, b) => b.s.share - a.s.share)
  if (!sales.length) return null
  const { e, p, s } = sales[0]
  return { note: `${pct1(s.share) === '0.0%' ? 'Under 0.1%' : pct1(s.share)} of ${own(e)} ${p.name.toLowerCase()}`, href: mapLink(e.id, p.id, iso) }
}

export const index = [
  ...projects.flatMap((p) => [
    { kind: 'Project', name: p.name, note: p.line, href: linkTo(p), top: true },
    ...p.tools.map((t) => ({ kind: p.name, name: t.name, note: t.note, href: linkTo(p, t), top: true })),
  ]),
  ...products.flatMap((p) => economies.map((e) => ({ kind: 'Food', name: `${p.name}, ${e.name}`, note: `${selection(e.id, p.id).countries} supplier countries`, href: mapLink(e.id, p.id) }))),
  ...Object.entries(countries).map(([iso, c]) => ({ kind: 'Country', name: c.name, ...country(iso) })).filter((x) => x.href).sort((a, b) => a.name.localeCompare(b.name)),
]
export function search(text) {
  const q = text.trim().toLowerCase()
  if (!q) return index.filter((x) => x.top).slice(0, 7)
  const rank = (x) => { const n = x.name.toLowerCase(); return n.startsWith(q) ? 0 : n.split(/[\s,]+/).some((w) => w.startsWith(q)) ? 1 : n.includes(q) ? 2 : 9 }
  return index.map((x) => ({ x, r: rank(x) })).filter((o) => o.r < 9).sort((a, b) => a.r - b.r).slice(0, 7).map((o) => o.x)
}
