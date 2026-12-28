import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { loadWorld, STEPS, widthOf } from '../shared/geo.js'
import { money, thousands, pct, pct1, count, kg, moneyLong } from '../shared/format.js'
import { band } from '../shared/metrics.js'
import { economies, products, economy, product, selection, supplierOf, mapGroup, own, Own, The, plural, trade, year } from './model.js'
import { Arrow, Choice, HhiScale, Swatch } from './parts.jsx'
import FlatMap from './FlatMap.jsx'
import Rankings from './Rankings.jsx'

const GlobeMap = lazy(() => import('./GlobeMap.jsx'))
const canGlobe = (() => { try { return !!document.createElement('canvas').getContext('webgl2') } catch { return false } })()

export function Stats({ ecos, prod }) {
  const sels = ecos.map((id) => ({ id, e: economy(id), sel: selection(id, prod) }))
  const both = ecos.length > 1
  const cell = (label, value, note) => (
    <div className="stat">
      <dt>{label}</dt>
      {sels.map(({ id, e, sel }) => (
        <dd key={id}>
          {both && <span className="stat-who"><Swatch eco={id} />{e.short}</span>}
          <strong>{value(sel)}</strong>
          {!both && note && <small>{note(sel)}</small>}
        </dd>
      ))}
    </div>
  )
  const top = (sel) => sel.suppliers[0]
  const extras = (s) => [s.unmapped.length && `plus ${plural(s.unmapped.length, 'unmapped entry', 'unmapped entries')}`, s.zero && `${s.zero} more recorded at 0.00`].filter(Boolean).join(', ') || 'all on the map'
  return (
    <dl className={`stats ${both ? 'both' : ''}`}>
      {cell('Total import value', (s) => money(s.totalK), (s) => `${thousands(s.totalK)} (1000 USD)`)}
      {cell('Supplier countries', (s) => s.countries, extras)}
      {cell('Largest supplier', (s) => top(s).name, (s) => `${money(top(s).valueK)} of imports`)}
      {cell('Largest supplier’s share', (s) => pct1(s.largestShare), (s) => `of import value from ${top(s).name}`)}
      {cell('Top three combined', (s) => pct1(s.top3), (s) => s.suppliers.slice(0, 3).map((x) => x.name).join(', '))}
      {cell('Concentration (HHI)', (s) => count(s.hhi), (s) => <>{band(s.hhi).name}<HhiScale values={[{ name: 'HHI', value: s.hhi }]} /></>)}
    </dl>
  )
}

function Legend({ both, importers }) {
  return (
    <div className="legend">
      <div>
        <h3>{both ? 'Larger of the two shares' : 'Supplier’s share of imports'}</h3>
        <ul className="legend-shade">
          {[...STEPS].reverse().map((s) => <li key={s.min}><i style={{ background: s.fill }} />{s.label}</li>)}
          <li><i className="zero" />Recorded at 0.00</li>
        </ul>
      </div>
      <div>
        <h3>Line thickness</h3>
        <ul className="legend-line">
          {[1, 10, 50].map((v) => <li key={v}><i style={{ height: widthOf(v) }} />{v}%</li>)}
        </ul>
        <ul className="legend-who">
          <li><svg viewBox="-15 -15 30 30" aria-hidden="true"><circle r="3.6" fill="#fff" /><circle r="8.5" fill="none" stroke="#fff" /><circle r="13.5" fill="none" stroke="#fff" opacity=".5" /></svg>{both ? 'Importers' : importers}</li>
          {both && <><li><i className="line-solid" />To Singapore</li><li><i className="line-dash" />To the UAE</li></>}
        </ul>
      </div>
    </div>
  )
}

function Detail({ supplierKey, ecos, prod, onClose, onTest }) {
  const p = product(prod)
  const found = ecos.map((id) => ({ id, e: economy(id), s: supplierOf(selection(id, prod), supplierKey) }))
  const any = found.find((f) => f.s).s
  const box = useRef(null)
  useEffect(() => { box.current?.focus({ preventScroll: true }) }, [supplierKey])
  return (
    <aside className="detail" ref={box} tabIndex={-1} aria-label={`${any.name} details`} onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <button type="button" className="close" onClick={onClose} aria-label="Close details"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="1.6" /></svg></button>
      <p className="detail-kind">Supplier</p>
      <h3>{any.name}</h3>
      {any.name !== any.written && <p className="written">Written in the file as “{any.written}”</p>}
      {found.map(({ id, e, s }) => (
        <section key={id}>
          {!s ? <><p className="to">{ecos.length > 1 && <Swatch eco={id} />}{e.name}</p><p className="none">No {p.noun} imports from {any.name} recorded in {year}.</p></> : <>
            <p className="big">{pct(s.share)}<span>of {own(e)} {p.noun} imports</span></p>
            <dl>
              <div><dt>Importing economy</dt><dd>{ecos.length > 1 && <Swatch eco={id} />}{e.name}</dd></div>
              <div><dt>Product</dt><dd>{p.name} <span>HS {p.codes.map((c) => c.code).join(' + ')}</span></dd></div>
              <div><dt>Trade value (1000 USD)</dt><dd>{thousands(s.valueK)}{s.valueK > 0 && <span>about {moneyLong(s.valueK)}</span>}</dd></div>
              <div><dt>Quantity (kg)</dt><dd>{s.qty === null ? 'Not in the file' : kg(s.qty)}{s.qtyRounded && <span>rounded in the file</span>}{s.qty !== null && s.qtyMissing > 0 && <span>one of its HS codes has no quantity</span>}</dd></div>
              <div><dt>Rank</dt><dd>{selection(id, prod).suppliers.indexOf(s) + 1} of {selection(id, prod).suppliers.length}</dd></div>
              <div><dt>Year</dt><dd>{year}</dd></div>
            </dl>
            {s.parts.length > 1 && <table className="parts"><caption>By HS code (1000 USD)</caption><tbody>{s.parts.map((x) => <tr key={x.code}><th scope="row">{x.code} <span>{p.codes.find((c) => c.code === x.code).label}</span></th><td>{thousands(x.valueK)}</td></tr>)}</tbody></table>}
            {s.valueK > 0 && <button type="button" className="go" onClick={() => onTest(id, s.key)}>Test a disruption{ecos.length > 1 ? ` for ${e.short}` : ''}<Arrow /></button>}
          </>}
        </section>
      ))}
    </aside>
  )
}

function Reading({ ecos, prod }) {
  const p = product(prod)
  if (ecos.length > 1) {
    const [a, b] = ecos.map((id) => ({ e: economy(id), s: selection(id, prod) })).sort((x, y) => y.s.hhi - x.s.hhi)
    return <><h2>{p.name} imports, Singapore and the UAE, {year}</h2><p>{Own(a.e)} suppliers are the more concentrated: HHI {count(a.s.hhi)} against {count(b.s.hhi)}. That describes how few suppliers it leans on, not how food secure it is.</p></>
  }
  const e = economy(ecos[0]), s = selection(ecos[0], prod)
  return <><h2>{Own(e)} {p.noun} imports, {year}</h2><p>{s.suppliers[0].name} supplied {pct1(s.largestShare)} by value and the top three suppliers {pct1(s.top3)}. By the general HHI benchmarks that is {band(s.hhi).name.toLowerCase()}.</p></>
}

export default function MapView({ state, set }) {
  const { importer, product: prod, both, supplier } = state
  const ecos = useMemo(() => (both ? economies.map((e) => e.id) : [importer]), [both, importer])
  const groups = useMemo(() => ecos.map((id) => mapGroup(id, prod, both && id === 'uae')), [ecos, prod, both])
  const [world, setWorld] = useState(null)
  const [failed, setFailed] = useState(false)
  const [shape, setShape] = useState('flat')
  const [hover, setHover] = useState(null)
  const control = useRef(null), stage = useRef(null)

  const load = useCallback(() => { setFailed(false); loadWorld().then(setWorld, () => setFailed(true)) }, [])
  useEffect(load, [load])
  useEffect(() => setHover(null), [prod, ecos, shape])
  const pickSupplier = useCallback((key) => set({ supplier: key }), [set])
  const noGlobe = useCallback(() => setShape('flat'), [])
  const fromTable = (key) => {
    set({ supplier: key })
    if (stage.current.getBoundingClientRect().top < 0) stage.current.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
  }

  const unmatched = ecos.flatMap((id) => selection(id, prod).suppliers.filter((s) => !s.mapped).map((s) => ({ id, s })))
  const Map = shape === 'globe' ? GlobeMap : FlatMap
  const tip = hover && ecos.map((id) => ({ id, e: economy(id), s: supplierOf(selection(id, prod), hover.key) }))
  const isImporter = hover && ecos.some((id) => economy(id).iso === hover.key)

  return (
    <>
      <div className="controls">
        <Choice label="Importing economy" value={both ? 'both' : importer} options={[...economies, { id: 'both', name: 'Compare both' }]} onChange={(id) => set(id === 'both' ? { both: true } : { both: false, importer: id })} />
        <Choice label="Food product" value={prod} options={products} onChange={(id) => set({ product: id })} />
      </div>
      <Stats ecos={ecos} prod={prod} />

      <div className={`mapwrap ${supplier ? 'open' : ''}`} ref={stage}>
        <div className="map">
          <div className="reading" aria-live="polite"><Reading ecos={ecos} prod={prod} /></div>
          <div className="stage">
            {world ? (
              <Suspense fallback={<p className="wait">Loading the globe</p>}>
                <Map world={world} groups={groups} selected={supplier} hovered={hover} onHover={setHover} onSelect={pickSupplier} control={control} onFail={noGlobe} />
              </Suspense>
            ) : <p className="wait">{failed ? <>The map shapes did not load. <button type="button" onClick={load}>Try again</button></> : 'Loading the map'}</p>}
            {hover && (
              <div className={`tip ${hover.x > hover.w - 240 ? 'left' : ''}`} style={{ left: hover.x, top: hover.y }}>
                <b>{tip.find((t) => t.s)?.s.name ?? hover.name}</b>
                {isImporter && <p>Importing economy</p>}
                {tip.some((t) => t.s) ? tip.map(({ id, e, s }) => (s || both) && (!isImporter || s) && (
                  <p key={id}>{both && <><Swatch eco={id} />{e.short}: </>}{s ? <><strong>{pct(s.share)}</strong> <span>{s.valueK ? money(s.valueK) : 'recorded at 0.00'}</span></> : 'none recorded'}</p>
                )) : !isImporter && <p>No {product(prod).noun} imports recorded</p>}
              </div>
            )}
          </div>
          <div className="tools">
            {canGlobe && <Choice label="Map shape" className="mini" value={shape} options={[{ id: 'flat', name: 'Flat' }, { id: 'globe', name: 'Globe' }]} onChange={setShape} />}
            <div className="zoom">
              <button type="button" onClick={() => control.current?.fit()}>Fit main suppliers</button>
              <button type="button" onClick={() => control.current?.reset()}>Whole world</button>
              <button type="button" className="sq" aria-label="Zoom out" onClick={() => control.current?.out()}>−</button>
              <button type="button" className="sq" aria-label="Zoom in" onClick={() => control.current?.in()}>+</button>
            </div>
          </div>
          <Legend both={both} importers={economy(importer).short} />
        </div>
        {supplier && <Detail supplierKey={supplier} ecos={ecos} prod={prod} onClose={() => set({ supplier: null })} onTest={(eco, key) => { set({ view: 'disruption', importer: eco, both: false, supplier: key }); scrollTo(0, 0) }} />}
      </div>

      <div className="unmatched">
        {unmatched.length ? <>
          <h3>Not on the map</h3>
          <ul>{unmatched.map(({ id, s }) => <li key={id + s.key}><b>{s.name}</b> supplied {pct(s.share)} of {own(economy(id))} {product(prod).noun} ({money(s.valueK)}). {trade.unmappedWhy[s.key]} It still counts in every total.</li>)}</ul>
        </> : <p>Every supplier recorded for this selection is on the map.</p>}
      </div>

      <div className={`rankings ${both ? 'two' : ''}`}>
        {ecos.map((id) => <Rankings key={id} eco={id} prod={prod} selected={supplier} onSelect={fromTable} both={both} />)}
      </div>
    </>
  )
}
