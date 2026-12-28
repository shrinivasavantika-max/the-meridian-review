import { useMemo, useState } from 'react'
import { pct, pct1, thousands, kg, money } from '../shared/format.js'
import { economy, product, selection, year } from './model.js'
import { Swatch } from './parts.jsx'

const COLS = [
  { id: 'rank', name: 'Rank', dir: 1 },
  { id: 'name', name: 'Supplier country', dir: 1 },
  { id: 'valueK', name: 'Trade value (1000 USD)', dir: -1 },
  { id: 'share', name: 'Share (%)', dir: -1 },
  { id: 'qty', name: 'Quantity (kg)', dir: -1 },
]

export default function Rankings({ eco, prod, selected, onSelect, both }) {
  const e = economy(eco), p = product(prod), sel = selection(eco, prod)
  const [sort, setSort] = useState({ id: 'rank', dir: 1 })
  const [find, setFind] = useState('')
  const rows = useMemo(() => {
    const q = find.trim().toLowerCase()
    const list = sel.suppliers.map((s, i) => ({ ...s, rank: i + 1 })).filter((s) => !q || s.name.toLowerCase().includes(q) || s.written.toLowerCase().includes(q))
    // Missing quantities always sit at the bottom, whichever way the column runs.
    return list.sort((a, b) => {
      const x = a[sort.id], y = b[sort.id]
      if (x === null || y === null) return (x === null) - (y === null) || a.rank - b.rank
      return (typeof x === 'string' ? x.localeCompare(y) : x - y) * sort.dir || a.rank - b.rank
    })
  }, [sel, sort, find])
  const five = sel.suppliers.slice(0, 5), most = five[0].share

  return (
    <section className="rank" aria-label={`${e.name} supplier ranking`}>
      <div className="rank-table">
        <div className="rank-head">
          <h2>{both && <Swatch eco={eco} />}{both ? `${e.name}, all suppliers` : `All ${p.noun} suppliers to ${e.id === 'uae' ? 'the UAE' : e.name}`}</h2>
          <label><span className="sr">Search suppliers to {e.name}</span><input type="search" placeholder="Search for a country" value={find} onChange={(ev) => setFind(ev.target.value)} /></label>
        </div>
        <div className="scroll" tabIndex={0} role="region" aria-label={`Suppliers of ${p.noun} to ${e.name}, scrollable table`}>
          <table>
            <thead><tr>{COLS.map((c) => (
              <th key={c.id} scope="col" className={c.id} aria-sort={sort.id === c.id ? (sort.dir > 0 ? 'ascending' : 'descending') : undefined}>
                <button type="button" onClick={() => setSort((s) => (s.id === c.id ? { id: c.id, dir: -s.dir } : { id: c.id, dir: c.dir }))}>{c.name}<i aria-hidden="true">{sort.id === c.id ? (sort.dir > 0 ? '↑' : '↓') : ''}</i></button>
              </th>))}</tr></thead>
            <tbody>
              {rows.map((s) => (
                <tr key={s.key} className={s.key === selected ? 'on' : ''} onClick={() => onSelect(s.key)}>
                  <td className="rank">{s.rank}</td>
                  <th scope="row" className="name"><button type="button">{s.name}</button>{!s.mapped && <span>not on map</span>}</th>
                  <td className="valueK">{thousands(s.valueK)}</td>
                  <td className="share">{pct(s.share)}</td>
                  <td className="qty">{s.qty === null ? <span className="none">not in file</span> : <>{kg(s.qty)}{s.qtyMissing > 0 && <span title="One of its HS codes has no quantity in the file"> (part)</span>}</>}</td>
                </tr>
              ))}
              {!rows.length && <tr className="empty"><td colSpan={5}>No supplier called “{find}” in this selection.</td></tr>}
            </tbody>
          </table>
        </div>
        <p className="tally">{find ? `${rows.length} of ${sel.suppliers.length} suppliers` : `${sel.suppliers.length} suppliers, ${year}. Shares are worked out from trade value, not weight.`}</p>
      </div>
      <figure className="five">
        <figcaption><h2>Top five suppliers</h2><p>Share of import value. Together they supplied {pct1(five.reduce((a, s) => a + s.share, 0))}.</p></figcaption>
        <ol>
          {five.map((s) => (
            <li key={s.key} title={`${s.name}: ${pct(s.share)}, ${money(s.valueK)}`}>
              <button type="button" onClick={() => onSelect(s.key)}><span className="five-name">{s.name}</span><span className="five-value">{pct(s.share)}</span>
                <span className="five-bar"><i className={both ? eco : ''} style={{ width: `${(s.share / most) * 100}%` }} /></span></button>
            </li>
          ))}
        </ol>
      </figure>
    </section>
  )
}
