import { useCallback, useEffect, useState } from 'react'
import { economies, products, selection, supplierOf } from './model.js'
import SiteBar from '../shared/SiteBar.jsx'
import MapView from './MapView.jsx'
import CompareView from './CompareView.jsx'
import DisruptionView from './DisruptionView.jsx'
import MethodView from './MethodView.jsx'

const VIEWS = [
  { id: 'map', name: 'Map', Component: MapView },
  { id: 'compare', name: 'Compare', Component: CompareView },
  { id: 'disruption', name: 'Disruption', Component: DisruptionView },
  { id: 'method', name: 'Method', Component: MethodView },
]

// The address bar holds the whole state, so any view can be linked to or bookmarked.
function fromUrl() {
  const q = new URLSearchParams(location.search)
  const pick = (k, list, d) => (list.some((x) => x.id === q.get(k)) ? q.get(k) : d)
  const s = {
    view: pick('view', VIEWS, 'map'),
    importer: pick('importer', economies, 'singapore'),
    product: pick('product', products, 'rice'),
    both: q.get('both') === '1',
    supplier: q.get('supplier'),
  }
  const sels = s.both ? economies.map((e) => selection(e.id, s.product)) : [selection(s.importer, s.product)]
  if (!sels.some((x) => supplierOf(x, s.supplier))) s.supplier = null
  return s
}
function toUrl(s) {
  const q = new URLSearchParams({ view: s.view })
  if (s.view === 'map' || s.view === 'disruption') q.set('importer', s.importer)
  if (s.view !== 'method') q.set('product', s.product)
  if (s.view === 'map' && s.both) q.set('both', '1')
  if (s.supplier && (s.view === 'map' || s.view === 'disruption')) q.set('supplier', s.supplier)
  return `?${q}`
}

export default function App() {
  const [state, setState] = useState(fromUrl)

  const set = useCallback((patch) => setState((old) => {
    const next = { ...old, ...patch }
    // Drop a chosen supplier that the new selection does not have.
    if (next.supplier) {
      const sels = next.both && next.view === 'map' ? economies.map((e) => selection(e.id, next.product)) : [selection(next.importer, next.product)]
      if (!sels.some((x) => supplierOf(x, next.supplier))) next.supplier = null
    }
    return next
  }), [])

  useEffect(() => {
    const url = toUrl(state)
    const was = new URLSearchParams(location.search).get('view')
    if (url !== location.search) history[was && was !== state.view ? 'pushState' : 'replaceState'](null, '', url)
    document.title = `${VIEWS.find((v) => v.id === state.view).name} | Supply Signal | The Meridian Review`
  }, [state])
  useEffect(() => {
    const back = () => setState(fromUrl())
    addEventListener('popstate', back)
    return () => removeEventListener('popstate', back)
  }, [])

  const go = (view) => (e) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return
    e.preventDefault()
    set({ view })
    scrollTo(0, 0)
  }
  const { Component } = VIEWS.find((v) => v.id === state.view)
  return (
    <div className={`app view-${state.view}`}>
      <a className="skip" href="#main">Skip to content</a>
      <SiteBar root="../" current="supply-signal" />
      <header className="top">
        <div className="brand">
          <h1>Supply Signal</h1>
          <p>Mapping the hidden dependencies behind essential food imports.</p>
        </div>
        <nav aria-label="Supply Signal">
          {VIEWS.map((v) => (
            <a key={v.id} href={toUrl({ ...state, view: v.id })} onClick={go(v.id)} aria-current={v.id === state.view ? 'page' : undefined}>{v.name}</a>
          ))}
        </nav>
      </header>
      <main id="main" tabIndex={-1}>
        <Component state={state} set={set} />
      </main>
      <footer className="end">
        <p>Trade data for 2023. It does not describe current trade.</p>
        <p>Independent student research by The Meridian Review. Country shapes: Natural Earth. Borders are for orientation only.</p>
      </footer>
    </div>
  )
}
