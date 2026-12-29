// What the home page says about each project, worked out from its dataset rather than typed in.
import { mapGroup, selection, economy, product, own } from '../supply-signal/model.js'
import { projects } from '../shared/projects.js'
import { pct1 } from '../shared/format.js'

export const linkTo = (p, tool) => `./${p.path}${tool?.query ?? ''}`

const top = selection('uae', 'rice').suppliers[0]
/** The one result worth knowing before opening a project. */
export const headline = {
  'supply-signal': { figure: pct1(top.share), text: `of ${own(economy('uae'))} imported ${product('rice').noun} came from ${top.name}.` },
}

/** Places to join to a project's drawer with lines. `weight` is a percentage and sets the thickness. */
export const routes = { 'supply-signal': mapGroup('uae', 'rice').suppliers.filter((s) => s.share > 0.03).map((s) => ({ at: s.at, weight: s.share })) }

/** Finds projects by name, or failing that by what they are about. */
export function search(text) {
  const q = text.trim().toLowerCase()
  const rank = (p) => { const n = p.name.toLowerCase(); return n.startsWith(q) ? 0 : n.includes(q) ? 1 : p.line.toLowerCase().includes(q) ? 2 : 9 }
  return projects.map((p) => ({ p, r: rank(p) })).filter((o) => o.r < 9).sort((a, b) => a.r - b.r).slice(0, 7)
    .map(({ p }) => ({ kind: 'Project', name: p.name, note: p.line, href: linkTo(p) }))
}
