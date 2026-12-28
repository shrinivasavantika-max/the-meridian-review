// Country shapes (Natural Earth, public domain, via world-atlas) and the map styling both maps share.
import { feature, mesh } from 'topojson-client'
import url from 'world-atlas/countries-50m.json?url'

let cached
export function loadWorld() {
  cached ??= fetch(url)
    .then((r) => { if (!r.ok) throw new Error(`Map shapes failed to load (${r.status})`); return r.json() })
    .then((topo) => ({
      features: feature(topo, topo.objects.countries).features,
      borders: mesh(topo, topo.objects.countries, (a, b) => a !== b),
    }))
    .catch((e) => { cached = undefined; throw e })
  return cached
}

export const ANTARCTICA = '010'

// Supplier shading: five steps, dark to light, so a bigger share always reads brighter.
export const STEPS = [
  { min: 50, label: '50% or more', fill: '#dedede' },
  { min: 20, label: '20 to 50%', fill: '#b2b2b2' },
  { min: 5, label: '5 to 20%', fill: '#878787' },
  { min: 1, label: '1 to 5%', fill: '#626262' },
  { min: 0, label: 'Under 1%', fill: '#454545' },
]
export const LAND = '#1e1e1e'
export const shadeOf = (share) => STEPS.find((s) => share >= s.min).fill

/** Line width in px. Straight proportion to share, plus a hairline so tiny suppliers stay visible. */
export const widthOf = (share) => 0.7 + share * 0.13

/** A curve between two projected points that bows towards the top of the map. */
export function arcPath([x0, y0], [x1, y1]) {
  const dx = x1 - x0, dy = y1 - y0
  const d = Math.hypot(dx, dy) || 1
  let nx = -dy / d, ny = dx / d
  if (ny > 0) { nx = -nx; ny = -ny }
  const lift = Math.min(d * 0.26, 110)
  const cx = (x0 + x1) / 2 + nx * lift, cy = (y0 + y1) / 2 + ny * lift
  return `M${x0.toFixed(1)},${y0.toFixed(1)}Q${cx.toFixed(1)},${cy.toFixed(1)} ${x1.toFixed(1)},${y1.toFixed(1)}`
}
