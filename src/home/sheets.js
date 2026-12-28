// The sheets that live in each project's drawer. One per page of the project, drawn from its real data.
// A project with no drawings here still gets plain titled sheets.
import { geoEqualEarth, geoPath } from 'd3-geo'
import { ANTARCTICA, arcPath, shadeOf, widthOf } from '../shared/geo.js'
import { disrupt } from '../shared/metrics.js'
import { count, pct, pct1, thousands } from '../shared/format.js'
import { economies, mapGroup, products, selection, year } from '../supply-signal/model.js'

export const SHEET_W = 768, SHEET_H = 512
const SERIF = '"Newsreader Variable", Georgia, serif', SANS = '"Archivo Variable", Arial, sans-serif'
const M = 38 // margin

const ground = (c, fill) => { c.fillStyle = fill; c.fillRect(0, 0, SHEET_W, SHEET_H) }
const write = (c, text, x, y, { size = 22, font = SANS, weight = 400, fill = '#fff', align = 'left' } = {}) => {
  c.font = `${weight} ${size}px ${font}`; c.fillStyle = fill; c.textAlign = align; c.textBaseline = 'alphabetic'
  c.fillText(text, x, y)
}
const title = (c, text, fill = '#fff') => write(c, text, M - 1, 68, { size: 42, font: SERIF, fill })

function hatch(c, x, y, w, h) {
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip()
  c.fillStyle = '#4a4a4a'; c.fillRect(x, y, w, h)
  c.strokeStyle = '#d6d6d6'; c.lineWidth = 2.4; c.beginPath()
  for (let i = x - h; i < x + w + h; i += 8) { c.moveTo(i, y + h); c.lineTo(i + h, y) }
  c.stroke(); c.restore()
}

function map(c, world) {
  ground(c, '#0b0b0b')
  if (world) {
    const g = mapGroup('uae', 'rice'), share = new Map(g.suppliers.map((s) => [s.key, s.share]))
    const land = world.features.filter((f) => f.id !== ANTARCTICA)
    const at = geoEqualEarth().rotate([-20, 0]).fitExtent([[-74, 84], [SHEET_W + 74, SHEET_H + 16]], { type: 'FeatureCollection', features: land }), path = geoPath(at, c)
    for (const f of land) {
      c.beginPath(); path(f)
      c.fillStyle = f.id === g.iso ? '#fff' : share.has(f.id) ? shadeOf(share.get(f.id)) : '#262626'
      c.fill(); c.strokeStyle = '#0b0b0b'; c.lineWidth = 0.5; c.stroke()
    }
    const home = at(g.at)
    c.strokeStyle = '#fff'; c.lineCap = 'round'
    for (const s of [...g.suppliers].sort((a, b) => a.share - b.share)) {
      c.globalAlpha = s.share < 1 ? 0.4 : 1; c.lineWidth = widthOf(s.share); c.stroke(new Path2D(arcPath(home, at(s.at))))
    }
    c.globalAlpha = 1; c.lineWidth = 2; c.beginPath(); c.arc(...home, 9, 0, 7); c.stroke()
    const top = g.suppliers[0], [x, y] = at(top.at)
    c.shadowColor = '#000'; c.shadowBlur = 7
    write(c, top.name, x + 16, y + 34, { size: 24, weight: 600 })
    write(c, pct1(top.share), x + 16, y + 60, { size: 24 })
    write(c, 'UAE', home[0] - 18, home[1] + 7, { size: 24, weight: 600, align: 'right' })
    c.shadowBlur = 0
  }
  title(c, `Who sells rice to the UAE, ${year}`)
}

function compare(c) {
  ground(c, '#0b0b0b')
  title(c, 'How concentrated imports are')
  c.fillStyle = '#fff'; c.fillRect(M, 98, 18, 18); write(c, economies[0].short, M + 27, 115, { fill: '#d0d0d0' })
  hatch(c, 178, 98, 18, 18); write(c, economies[1].short, 205, 115, { fill: '#d0d0d0' })
  write(c, 'HHI', SHEET_W - M, 115, { fill: '#a6a6a6', align: 'right' })
  const x = 156, wide = SHEET_W - M - 84 - x, most = Math.max(...economies.flatMap((e) => products.map((p) => selection(e.id, p.id).hhi)))
  products.forEach((p, i) => {
    const y = 140 + i * 69
    c.fillStyle = '#383838'; c.fillRect(M, y, SHEET_W - 2 * M, 1)
    write(c, p.name, M, y + 43, { size: 24 })
    economies.forEach((e, k) => {
      const h = selection(e.id, p.id).hhi, w = (h / most) * wide, by = y + 13 + k * 25
      if (k) hatch(c, x, by, w, 19); else { c.fillStyle = '#fff'; c.fillRect(x, by, w, 19) }
      write(c, count(h), SHEET_W - M, by + 17, { align: 'right' })
    })
  })
}

function disruption(c) {
  ground(c, '#0b0b0b')
  const sel = selection('uae', 'rice'), first = sel.suppliers[0], cut = disrupt(sel, first.key, 50), wide = SHEET_W - 2 * M
  title(c, `If half of ${first.name}’s rice stopped`)
  write(c, 'A hypothetical test on the UAE, not a forecast', M, 110, { size: 24, fill: '#b0b0b0' })
  const bar = (y, name, half) => {
    write(c, name, M, y - 14, { size: 24, weight: 600 })
    let x = M
    for (const s of sel.suppliers.filter((v) => v.share >= 2)) {
      const w = (s.share / 100) * wide, kept = s === first && half ? w / 2 : w
      c.fillStyle = shadeOf(s.share); c.fillRect(x, y, kept - 2, 74)
      if (s === first && half) {
        c.strokeStyle = '#c4c4c4'; c.lineWidth = 2; c.setLineDash([7, 6]); c.strokeRect(x + kept + 1, y + 1, w - kept - 5, 72); c.setLineDash([])
        write(c, 'Stopped', x + kept + 14, y + 45, { size: 24 })
      }
      if (kept > 100) write(c, s.name, x + 12, y + 45, { size: 24, weight: 600, fill: '#0b0b0b' })
      x += w
    }
    c.fillStyle = '#383838'; c.fillRect(x, y, M + wide - x, 74)
  }
  bar(178, `${year}`, false)
  bar(306, 'After the cut', true)
  write(c, pct1(cut.lostShare), M - 2, 466, { size: 64, font: SERIF })
  const after = M + c.measureText(pct1(cut.lostShare)).width + 16
  write(c, 'of the UAE’s rice imports, by value, affected', after, 462, { size: 24, fill: '#d0d0d0' })
}

function method(c) {
  ground(c, '#f2f2f2')
  const ink = '#111', sel = selection('uae', 'rice')
  title(c, 'The figures behind it', ink)
  write(c, 'UAE rice', M, 118, { fill: '#4a4a4a' })
  write(c, 'US$ thousand', 540, 118, { fill: '#4a4a4a', align: 'right' })
  write(c, 'Share', SHEET_W - M, 118, { fill: '#4a4a4a', align: 'right' })
  sel.suppliers.slice(0, 8).forEach((s, i) => {
    const y = 132 + i * 44
    c.fillStyle = i ? '#c2c2c2' : ink; c.fillRect(M, y, SHEET_W - 2 * M, i ? 1 : 2)
    write(c, s.name, M, y + 31, { size: 24, weight: i ? 400 : 600, fill: ink })
    write(c, thousands(s.valueK), 540, y + 31, { size: 24, fill: ink, align: 'right' })
    write(c, pct(s.share), SHEET_W - M, y + 31, { size: 24, fill: ink, align: 'right' })
  })
}

const DRAWN = { 'supply-signal': [map, compare, disruption, method] }

/** Draws sheet `i` of a project onto a canvas context already scaled to 768 by 512. */
export function drawSheet(c, project, i, world) {
  const draw = DRAWN[project.id]?.[i]
  if (draw) return draw(c, world)
  ground(c, '#0b0b0b')
  title(c, project.tools[i].name)
  write(c, project.name, M, 112, { size: 24, fill: '#b0b0b0' })
}
