import { money, pct1, count } from '../shared/format.js'
import { band } from '../shared/metrics.js'
import { economies, products, economy, product, selection, Own, year } from './model.js'
import { Choice, ShareStrip, Swatch } from './parts.jsx'

const METRICS = [
  { id: 'countries', name: 'Supplier countries', note: 'More countries can still mean one dominates.', of: (s) => s.countries, show: (v) => v },
  { id: 'largest', name: 'Largest supplier’s share', note: 'The single biggest dependence.', of: (s) => s.largestShare, show: pct1, max: 100 },
  { id: 'top3', name: 'Top three suppliers combined', note: 'How much rests on three countries.', of: (s) => s.top3, show: pct1, max: 100 },
  { id: 'total', name: 'Total import value', note: 'Size of the trade, not its risk.', of: (s) => s.totalK, show: money },
]

const Pair = ({ p, of, show, max }) => (
  <div className="pair">
    {economies.map((e) => { const v = of(selection(e.id, p.id)); return (
      <div key={e.id} className="pair-row" title={`${e.name}, ${p.name.toLowerCase()}: ${show(v)}`}>
        <span className="pair-bar"><i className={e.id} style={{ width: `${(v / max) * 100}%` }} /></span>
        <span className="pair-value"><span className="sr">{e.name}: </span>{show(v)}</span>
      </div>) })}
  </div>
)

const Key = () => <ul className="key">{economies.map((e) => <li key={e.id}><Swatch eco={e.id} />{e.name}</li>)}</ul>

export default function CompareView({ state, set }) {
  const more = products.map((p) => { const [s, u] = economies.map((e) => selection(e.id, p.id).hhi); return { p, lead: s > u ? 'singapore' : 'uae', gap: Math.abs(s - u) } })
  const sg = more.filter((m) => m.lead === 'singapore'), uae = more.filter((m) => m.lead === 'uae')
  const words = ['no', 'one', 'two', 'three', 'four', 'five']
  const [lead, few] = sg.length >= uae.length ? [economies[0], uae] : [economies[1], sg]
  const p = product(state.product), top = 6000
  return (
    <div className="page">
      <header className="lede">
        <h2>{Own(lead)} suppliers are more concentrated in {words[5 - few.length]} of the five foods.{few.length > 0 && ` ${few.map((m) => m.p.name).join(' and ')} ${few.length === 1 ? 'is the exception' : 'are the exceptions'}.`}</h2>
        <p>A longer bar means imports lean on fewer suppliers. It does not mean the economy is less food secure: reserves, home production, storage, trade deals and the ability to switch all matter too, and none of them are in this data.</p>
      </header>

      <section className="hhi" aria-labelledby="hhi-h">
        <div className="section-head"><h3 id="hhi-h">Supplier concentration (HHI), {year}</h3><Key /></div>
        <div className="hhi-chart">
          <div className="hhi-marks" aria-hidden="true"><span style={{ left: `${(1500 / top) * 100}%` }}>1,500</span><span style={{ left: `${(2500 / top) * 100}%` }}>2,500</span></div>
          {more.map(({ p: x, lead: l, gap }) => (
            <div key={x.id} className="hhi-row">
              <h4>{x.name}</h4>
              <div className="hhi-bars"><Pair p={x} of={(s) => s.hhi} show={count} max={top} /></div>
              <p><b>{economy(l).short}</b> more concentrated<span>by {count(gap)} points</span></p>
            </div>
          ))}
          <div className="hhi-bands" aria-hidden="true"><span style={{ width: `${(1500 / top) * 100}%` }}>Relatively unconcentrated</span><span style={{ width: `${(1000 / top) * 100}%` }}>Moderately</span><span>Highly concentrated</span></div>
        </div>
        <p className="fine">The bands at 1,500 and 2,500 are general concentration benchmarks, not a food security rating.</p>
      </section>

      <section className="shape">
        <div className="section-head"><h3>What that looks like</h3><Choice label="Food product" value={state.product} options={products} onChange={(id) => set({ product: id })} /></div>
        {economies.map((e) => { const s = selection(e.id, p.id); return (
          <div key={e.id} className="shape-row">
            <p><Swatch eco={e.id} /><b>{e.name}</b> {p.name.toLowerCase()}, {money(s.totalK)}<span>HHI {count(s.hhi)}, {band(s.hhi).name.toLowerCase()}</span></p>
            <ShareStrip parts={s.suppliers} label={`${e.name} ${p.name.toLowerCase()} suppliers`} />
          </div>) })}
        <p className="fine">Each block is one supplier’s share of import value. Suppliers under 2% are grouped.</p>
      </section>

      <section className="metrics">
        {METRICS.map((m) => { const max = m.max ?? Math.max(...products.flatMap((x) => economies.map((e) => m.of(selection(e.id, x.id))))); return (
          <figure key={m.id}>
            <figcaption><h3>{m.name}</h3><p>{m.note}</p></figcaption>
            {products.map((x) => <div key={x.id} className="metric-row"><h4>{x.name}</h4><Pair p={x} of={m.of} show={m.show} max={max} /></div>)}
          </figure>) })}
        <div className="metrics-key"><Key /></div>
      </section>

      <section className="full">
        <h3>Every figure in one table</h3>
        <div className="scroll" tabIndex={0} role="region" aria-label="Comparison table, scrollable">
          <table>
            <thead><tr><th scope="col">Food</th><th scope="col">Importer</th><th scope="col">HHI</th><th scope="col">Supplier countries</th><th scope="col">Largest supplier</th><th scope="col">Its share</th><th scope="col">Top three</th><th scope="col">Total import value</th></tr></thead>
            <tbody>{products.flatMap((x) => economies.map((e, i) => { const s = selection(e.id, x.id); return (
              <tr key={x.id + e.id} className={i ? 'last' : ''}><th scope="row">{x.name}</th><td><Swatch eco={e.id} />{e.short}</td><td>{count(s.hhi)}</td><td>{s.countries}</td><td>{s.suppliers[0].name}</td><td>{pct1(s.largestShare)}</td><td>{pct1(s.top3)}</td><td>{money(s.totalK)}</td></tr>) }))}</tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
