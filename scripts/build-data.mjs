// Turns the rows transcribed from the source PDF into the dataset the site uses.
//   in : data/source/*.csv   (exactly as written in the file, never edited)
//   out: src/data/trade.json, data/clean/*.csv, public/data/*.csv
// Money is summed in whole hundredths of 1,000 USD so nothing drifts.
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { feature } from 'topojson-client'
import { geoArea, geoCentroid } from 'd3-geo'
import { COUNTRIES, UNMAPPED } from './countries.mjs'
import { hhi } from '../src/shared/metrics.js'

const root = new URL('../', import.meta.url)
const read = (p) => readFileSync(new URL(p, root), 'utf8')

export function parseCsv(text) {
  const rows = []
  let row = [], cell = '', q = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (q) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++ }
      else if (c === '"') q = false
      else cell += c
    } else if (c === '"') q = true
    else if (c === ',') { row.push(cell); cell = '' }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = '' }
    else if (c !== '\r') cell += c
  }
  if (cell || row.length) { row.push(cell); rows.push(row) }
  const [head, ...body] = rows
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])))
}

const ECONOMIES = [
  { id: 'singapore', name: 'Singapore', short: 'Singapore', the: 'Singapore', iso: '702' },
  { id: 'uae', name: 'United Arab Emirates', short: 'UAE', the: 'the UAE', iso: '784' },
]
const PRODUCTS = [
  { id: 'rice', name: 'Rice', noun: 'rice', codes: [['1006', 'Rice, all types']] },
  { id: 'wheat', name: 'Wheat', noun: 'wheat', codes: [['100110', 'Durum wheat'], ['100190', 'Other wheat and meslin']] },
  { id: 'maize', name: 'Maize', noun: 'maize', codes: [['100590', 'Maize, other than seed']] },
  { id: 'dairy', name: 'Dairy', noun: 'milk powder', codes: [['040221', 'Milk and cream powder, unsweetened, over 1.5% fat']] },
  { id: 'palm-oil', name: 'Palm oil', noun: 'palm oil', codes: [['151110', 'Crude palm oil'], ['151190', 'Palm oil other than crude, and fractions']] },
]

const cents = (s) => Math.round(Number(s) * 100)
const hs = (s) => (s === '40221' ? '040221' : s)

const rows = parseCsv(read('data/source/rows-as-written.csv')).map((r) => ({
  ...r, hs: hs(r.hs_code_as_written), c: cents(r.trade_value_1000usd), q: r.quantity_kg === '' ? null : Number(r.quantity_kg),
}))
const totals = parseCsv(read('data/source/world-totals.csv')).map((r) => ({ ...r, hs: hs(r.hs_code_as_written) }))
const writtenHhi = parseCsv(read('data/source/hhi-as-written.csv'))

// ---- geography -------------------------------------------------------------
const world = createRequire(import.meta.url)('world-atlas/countries-50m.json')
// A few ids cover more than one shape (036 is both Australia and a reef territory), so keep them all.
const shapes = Map.groupBy(feature(world, world.objects.countries).features, (f) => f.id)
const point = (id) => {
  const all = shapes.get(id)
  if (!all) throw new Error(`No map shape for ISO ${id}`)
  // Centre of the largest landmass, so France is not dragged towards French Guiana.
  const polys = all.flatMap((f) => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates))
  const best = polys.map((coordinates) => ({ type: 'Polygon', coordinates })).sort((a, b) => geoArea(b) - geoArea(a))[0]
  return geoCentroid(best).map((n) => +n.toFixed(2))
}

const countries = {}
const place = (iso, name) => (countries[iso] ??= { name, at: point(iso) })
for (const e of ECONOMIES) place(e.iso, e.name)

// ---- selections --------------------------------------------------------------
const selections = {}
const cleanRows = []
const used = new Set()
for (const e of ECONOMIES) for (const p of PRODUCTS) {
  const codes = p.codes.map(([code]) => {
    const list = rows.filter((r) => r.economy === e.name && r.hs === code)
    list.forEach((r) => used.add(r))
    const t = totals.find((x) => x.economy === e.name && x.hs === code)
    const sum = list.reduce((a, r) => a + r.c, 0)
    const hasWorld = t.world_total_1000usd !== ''
    return { code, list, sum, total: hasWorld ? cents(t.world_total_1000usd) : sum, basis: hasWorld ? 'world' : 'sum' }
  })
  const total = codes.reduce((a, c) => a + c.total, 0)

  const by = new Map()
  for (const c of codes) for (const r of c.list) {
    const known = COUNTRIES[r.supplier_as_written]
    if (!known && !UNMAPPED[r.supplier_as_written]) throw new Error(`Unknown supplier name: ${r.supplier_as_written}`)
    const key = known ? known.id : r.supplier_as_written
    if (known) place(known.id, known.name)
    if (!by.has(key)) by.set(key, { key, name: known?.name ?? r.supplier_as_written, written: r.supplier_as_written, mapped: !!known, cents: 0, qty: null, qtyMissing: 0, qtyRounded: false, parts: [] })
    const s = by.get(key)
    s.cents += r.c
    if (r.q === null) s.qtyMissing++
    else { s.qty = (s.qty ?? 0) + r.q; if (/e/i.test(r.quantity_kg)) s.qtyRounded = true }
    s.parts.push({ code: c.code, valueK: r.c / 100, qty: r.q })
  }
  const suppliers = [...by.values()]
    .map((s) => ({ key: s.key, name: s.name, written: s.written, mapped: s.mapped, valueK: s.cents / 100, share: (s.cents / total) * 100, qty: s.qty === null ? null : +s.qty.toFixed(3), qtyMissing: s.qtyMissing, qtyRounded: s.qtyRounded, parts: s.parts }))
    .sort((a, b) => b.share - a.share || (b.qty ?? 0) - (a.qty ?? 0))
  const top = (n) => suppliers.slice(0, n).reduce((a, s) => a + s.share, 0)
  selections[`${e.id}/${p.id}`] = {
    totalK: total / 100,
    codes: codes.map((c) => ({ code: c.code, totalK: c.total / 100, basis: c.basis, supplierSumK: c.sum / 100, rows: c.list.length })),
    hhi: hhi(suppliers.map((s) => s.share)),
    shareSum: top(suppliers.length),
    largest: suppliers[0].key, largestShare: suppliers[0].share, top3: top(3),
    countries: suppliers.filter((s) => s.mapped && s.valueK > 0).length,
    zero: suppliers.filter((s) => s.valueK === 0).length,
    unmapped: suppliers.filter((s) => !s.mapped).map((s) => s.key),
    suppliers,
  }
  for (const [i, s] of suppliers.entries()) cleanRows.push([e.name, p.name, p.codes.map((c) => c[0]).join('+'), 2023, i + 1, s.name, s.written, s.mapped ? s.key : '', s.valueK, s.share, s.qty ?? '', s.qtyMissing ? 'yes' : 'no'])
}
if (used.size !== rows.length) throw new Error(`${rows.length - used.size} source rows were not used`)

// ---- data-quality facts, counted rather than typed ---------------------------
const denom = (r) => { const t = totals.find((x) => x.economy === r.economy && x.hs === r.hs); return t.world_total_1000usd !== '' ? cents(t.world_total_1000usd) : rows.filter((x) => x.economy === r.economy && x.hs === r.hs).reduce((a, x) => a + x.c, 0) }
const badShare = rows.filter((r) => {
  const w = r.share_as_written, real = (r.c / denom(r)) * 100
  return Math.abs(parseFloat(w) - real) > (w.includes('%') ? 0.006 : Math.max(1e-6, real * 1e-4))
})
const gaps = totals.filter((t) => t.world_total_1000usd !== '').map((t) => Math.abs(cents(t.world_total_1000usd) - rows.filter((x) => x.economy === t.economy && x.hs === t.hs).reduce((a, x) => a + x.c, 0)) / 100)
const pick = (r) => ({ economy: r.economy, supplier: COUNTRIES[r.supplier_as_written]?.name ?? r.supplier_as_written, hs: r.hs, valueK: r.c / 100 })
const quality = {
  rows: rows.length,
  duplicates: rows.length - new Set(rows.map((r) => [r.economy, r.hs, r.supplier_as_written].join('|'))).size,
  years: [...new Set(rows.map((r) => r.year))],
  badShares: { uaeRice: badShare.filter((r) => r.economy !== 'Singapore' && r.hs === '1006').length, sgCrudePalm: badShare.filter((r) => r.economy === 'Singapore' && r.hs === '151110').length, all: badShare.length },
  missingWorld: totals.filter((t) => t.world_total_1000usd === '').map((t) => ({ economy: t.economy, hs: t.hs })),
  unlabelledWorld: totals.filter((t) => t.world_total_1000usd !== '' && !t.label_as_written).length,
  worldTotals: gaps.length,
  maxGapK: Math.max(...gaps),
  missingQty: rows.filter((r) => r.q === null).map(pick),
  zeroValue: rows.filter((r) => r.c === 0).map(pick),
  roundedQty: rows.filter((r) => /e/i.test(r.quantity_kg)).length,
  unmapped: rows.filter((r) => UNMAPPED[r.supplier_as_written]).map((r) => ({ ...pick(r), share: (r.c / denom(r)) * 100, why: UNMAPPED[r.supplier_as_written] })),
  renamed: Object.entries(COUNTRIES).filter(([w, c]) => w !== c.name).map(([written, c]) => ({ written, name: c.name })),
  hhi: PRODUCTS.map((p) => { const w = writtenHhi.find((x) => x.product === p.name); return { product: p.name, singapore: { file: +w.singapore_hhi, ours: selections[`singapore/${p.id}`].hhi }, uae: { file: +w.uae_hhi, ours: selections[`uae/${p.id}`].hhi } } }),
}

const out = {
  year: 2023,
  economies: ECONOMIES,
  products: PRODUCTS.map((p) => ({ ...p, codes: p.codes.map(([code, label]) => ({ code, label })) })),
  countries, unmappedWhy: UNMAPPED, selections, quality,
}
mkdirSync(new URL('public/data/', root), { recursive: true })
writeFileSync(new URL('src/data/trade.json', root), JSON.stringify(out))
const esc = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replaceAll('"', '""')}"` : v)
const csv = [['economy', 'product', 'hs_codes', 'year', 'rank', 'supplier', 'supplier_as_written', 'iso_numeric', 'trade_value_1000usd', 'share_percent', 'quantity_kg', 'quantity_incomplete'], ...cleanRows].map((r) => r.map(esc).join(',')).join('\n') + '\n'
writeFileSync(new URL('data/clean/suppliers-2023.csv', root), csv)
writeFileSync(new URL('public/data/supply-signal-2023.csv', root), csv)
copyFileSync(new URL('data/source/rows-as-written.csv', root), new URL('public/data/supply-signal-2023-rows-as-written.csv', root))
console.log(`${rows.length} source rows -> ${cleanRows.length} supplier records, ${Object.keys(countries).length} mapped places`)
