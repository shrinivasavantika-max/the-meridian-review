// Recomputes the figures from the source rows by a separate route and compares them with the site's dataset.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { band, disrupt } from '../src/shared/metrics.js'

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8')
// Quoted cells are the only awkward part of these files, and only supplier names have them.
const rows = read('data/source/rows-as-written.csv').trim().split('\n').slice(1).map((l) => {
  const m = l.match(/^(\d+),(\d+),([^,]+),("[^"]*"|[^,]*),(\d+),([^,]*),([^,]*),(\d+),(.*)$/)
  return { eco: m[3], who: m[4].replaceAll('"', ''), value: +m[6], hs: m[8], share: m[9] }
})
const world = Object.fromEntries(read('data/source/world-totals.csv').trim().split('\n').slice(1).map((l) => l.split(',')).map(([e, h, v]) => [`${e}|${h}`, v]))
const trade = JSON.parse(read('src/data/trade.json'))
const ECO = { singapore: 'Singapore', uae: 'United Arab Emirates' }
const HS = { rice: ['1006'], wheat: ['100110', '100190'], maize: ['100590'], dairy: ['40221'], 'palm-oil': ['151110', '151190'] }
const close = (a, b, eps = 1e-7) => assert.ok(Math.abs(a - b) < eps, `${a} vs ${b}`)

const expected = (eco, prod) => {
  const mine = rows.filter((r) => r.eco === ECO[eco] && HS[prod].includes(r.hs))
  const total = HS[prod].reduce((a, h) => a + (world[`${ECO[eco]}|${h}`] ? +world[`${ECO[eco]}|${h}`] : mine.filter((r) => r.hs === h).reduce((x, r) => x + r.value, 0)), 0)
  const by = {}
  for (const r of mine) by[r.who] = (by[r.who] ?? 0) + r.value
  return { total, by, shares: Object.fromEntries(Object.entries(by).map(([k, v]) => [k, (v / total) * 100])) }
}

test('all 365 source rows are present and none is a World row', () => {
  assert.equal(rows.length, 365)
  assert.ok(!rows.some((r) => /world/i.test(r.who)))
})

for (const eco of Object.keys(ECO)) for (const prod of Object.keys(HS)) {
  test(`${eco} ${prod}: totals, shares, ranking and HHI match the source rows`, () => {
    const e = expected(eco, prod), s = trade.selections[`${eco}/${prod}`]
    close(s.totalK, e.total, 1e-6)
    assert.equal(s.suppliers.length, Object.keys(e.by).length)
    for (const x of s.suppliers) { close(x.valueK, e.by[x.written], 1e-6); close(x.share, e.shares[x.written]) }
    close(s.hhi, Object.values(e.shares).reduce((a, v) => a + v * v, 0), 1e-5)
    close(s.shareSum, 100, 0.001)
    assert.ok(s.suppliers.every((x, i, l) => !i || l[i - 1].share >= x.share))
  })
}

test('HHI agrees with the source file, and the two small gaps are explained', () => {
  const file = read('data/source/hhi-as-written.csv').trim().split('\n').slice(1).map((l) => l.split(','))
  const ids = Object.keys(HS)
  file.forEach(([, sg, uae], i) => {
    if (ids[i] === 'rice') return
    assert.equal(trade.selections[`singapore/${ids[i]}`].hhi.toFixed(2), (+sg).toFixed(2))
    assert.equal(trade.selections[`uae/${ids[i]}`].hhi.toFixed(2), (+uae).toFixed(2))
  })
  const sg = Object.values(expected('singapore', 'rice').shares).reduce((a, v) => a + (+v.toFixed(2)) ** 2, 0)
  assert.equal(sg.toFixed(2), '2852.66')
  const by = Object.values(expected('uae', 'rice').by), sum = by.reduce((a, v) => a + v, 0)
  assert.equal(by.reduce((a, v) => a + ((v / sum) * 100) ** 2, 0).toFixed(2), '5507.55')
})

test('the two faults described in the source share column are real', () => {
  const rice = rows.filter((r) => r.eco === ECO.uae && r.hs === '1006')
  for (let i = 5; i < rice.length; i++) close(+rice[i].share, (rice[i - 2].value / 641593.36) * 100, 1e-6)
  const at = (h) => rows.filter((r) => r.eco === 'Singapore' && r.hs === h)
  close(+at('151110')[0].share, (at('151190')[0].value / 110.39) * 100, 1e-3)
})

test('disruption arithmetic', () => {
  for (const s of Object.values(trade.selections)) for (const x of s.suppliers.slice(0, 5)) for (const cut of [0, 37, 100]) {
    const r = disrupt(s, x.key, cut)
    close(r.lostShare, (x.share * cut) / 100); close(r.lostK, (x.valueK * cut) / 100, 1e-6)
    close(r.othersShare, s.shareSum - x.share)
    close(r.after.reduce((a, y) => a + y.after, 0), 100, 1e-6)
    if (cut === 0) close(r.hhiAfter, s.hhi, 0.2)
    if (cut === 100) close(r.hhiAfter, s.suppliers.filter((y) => y !== x).reduce((a, y) => a + ((y.share / (s.shareSum - x.share)) * 100) ** 2, 0), 1e-5)
  }
})

test('HHI bands', () => {
  assert.deepEqual([1499.9, 1500, 2500, 2500.1].map((h) => band(h).name.split(' ')[0]), ['Relatively', 'Moderately', 'Moderately', 'Highly'])
})
