import { useState } from 'react'
import { money, moneyLong, pct, pct1, count } from '../shared/format.js'
import { band, disrupt } from '../shared/metrics.js'
import { economies, products, economy, product, selection, supplierOf, own, year } from './model.js'
import { Choice, HhiScale, ShareStrip } from './parts.jsx'

export default function DisruptionView({ state, set }) {
  const { importer, product: prod } = state
  const e = economy(importer), p = product(prod), sel = selection(importer, prod)
  const list = sel.suppliers.filter((s) => s.valueK > 0)
  const chosen = supplierOf(sel, state.supplier)
  const key = chosen?.valueK > 0 ? chosen.key : list[0].key
  const [cut, setCut] = useState(100)
  const r = disrupt(sel, key, cut)
  const who = r.hit.name
  const now = sel.suppliers
  const kept = r.after.map((s) => ({ ...s, share: s.kept, tone: s.share }))
  const scaled = r.after.map((s) => ({ ...s, share: s.after })).sort((a, b) => b.share - a.share)
  const change = r.hhiAfter - r.hhiBefore
  const small = Math.abs(change) < 0.5

  return (
    <div className="page dis">
      <header className="lede">
        <h2>What would a cut to one supplier touch?</h2>
        <p><strong>Hypothetical.</strong> This works out how exposed {year} imports were to one supplier. It does not predict what would happen in a real crisis, and it does not assume anyone could step in to replace the lost supply.</p>
      </header>
      <div className="dis-grid">
        <form className="dis-form" onSubmit={(ev) => ev.preventDefault()}>
          <Choice label="Importing economy" value={importer} options={economies} onChange={(id) => set({ importer: id })} />
          <Choice label="Food product" value={prod} options={products} onChange={(id) => set({ product: id })} />
          <label className="field"><span>Supplier to interrupt</span>
            <span className="select"><select value={key} onChange={(ev) => set({ supplier: ev.target.value })}>
              {list.map((s) => <option key={s.key} value={s.key}>{s.name} ({pct(s.share)})</option>)}
            </select></span>
          </label>
          <div className="field">
            <label htmlFor="cut">How much of that supply stops</label>
            <div className="slider"><input id="cut" type="range" min="0" max="100" step="1" value={cut} style={{ '--at': `${cut}%` }} aria-valuetext={`${cut} percent`} onChange={(ev) => setCut(+ev.target.value)} /><output htmlFor="cut">{cut}%</output></div>
            <div className="presets">{[0, 25, 50, 75, 100].map((v) => <button key={v} type="button" aria-pressed={cut === v} onClick={() => setCut(v)}>{v}%</button>)}</div>
          </div>
        </form>

        <div className="dis-out">
          <p className="dis-line" aria-live="polite">If {cut}% of {own(e)} {p.noun} imports from {who} stopped, <b>{pct(r.lostShare)}</b> of its {p.noun} imports would be affected.</p>
          <dl className="dis-stats">
            <div><dt>Imports affected</dt><dd>{pct(r.lostShare)}</dd><p>of {year} import value</p></div>
            <div><dt>Value affected</dt><dd>{money(r.lostK)}</dd><p>of {moneyLong(sel.totalK)}</p></div>
            <div><dt>Share from other suppliers</dt><dd>{pct(r.othersShare)}</dd><p>not from {who}</p></div>
            <div><dt>Imports not affected</dt><dd>{money(r.arrivingK)}</dd><p>{pct1(r.arrivingShare)} of {year} imports</p></div>
          </dl>
          <div className="dis-strips">
            <div><h3>{year} imports</h3><ShareStrip parts={now} label={`${year} imports`} /></div>
            <div><h3>With the hypothetical cut</h3><ShareStrip parts={kept} lost={{ key, share: r.lostShare }} label="With the hypothetical cut" /></div>
            <div><h3>What is left, rescaled to 100%</h3>{r.arrivingShare > 0 && <ShareStrip parts={scaled} label="Remaining imports rescaled" />}</div>
          </div>
          <div className="dis-hhi">
            <div><h3>Concentration of what is left</h3>
              <p className="dis-shift"><span>{count(r.hhiBefore)}</span><i aria-hidden="true">→</i><span className="sr">to</span><strong>{count(r.hhiAfter)}</strong></p>
              <p>{small ? 'No real change in HHI.' : `HHI ${change > 0 ? 'rises' : 'falls'} by ${count(Math.abs(change))}. ${band(r.hhiAfter).name} by the general benchmarks.`}{change < -0.5 && ' A lower figure here is not an improvement: it describes a smaller pool of imports, shared more evenly.'}</p>
            </div>
            <div className="dis-scale"><HhiScale values={[{ name: `${year}`, value: r.hhiBefore, kind: 'was' }, { name: 'After the hypothetical cut', value: r.hhiAfter }]} />
              <div className="dis-ticks" aria-hidden="true"><span style={{ left: '0' }}>0</span><span style={{ left: '15%' }}>1,500</span><span style={{ left: '25%' }}>2,500</span><span style={{ left: '100%' }}>10,000</span></div>
              <ul className="dis-key"><li><i className="was" />{year}</li><li><i />After the cut</li></ul></div>
          </div>
        </div>
      </div>
      <section className="dis-notes">
        <h3>What this leaves out</h3>
        <p>Rescaling to 100% only compares the mix of suppliers that remain. It does not mean they could sell more. Prices, stockpiles, shipping, substitutes and government action would all shape a real disruption, and none of them are modelled here.</p>
      </section>
    </div>
  )
}
