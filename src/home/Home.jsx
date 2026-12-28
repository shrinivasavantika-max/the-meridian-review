import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import SiteBar from '../shared/SiteBar.jsx'
import { projects } from '../shared/projects.js'
import { loadWorld } from '../shared/geo.js'
import { money, pct } from '../shared/format.js'
import { countries, year } from '../supply-signal/model.js'
import { dossier, findings, mapLink } from './content.js'
import HomeGlobe from './HomeGlobe.jsx'
import ProjectCard from './ProjectCard.jsx'
import Search from './Search.jsx'

const Chevron = ({ back }) => <svg viewBox="0 0 16 16" aria-hidden="true"><path d={back ? 'M10 3 5 8l5 5' : 'M6 3l5 5-5 5'} fill="none" stroke="currentColor" strokeWidth="1.6" /></svg>
const the = (e) => (e.id === 'uae' ? 'the UAE' : e.name)

function Country({ data: d, onClose }) {
  const box = useRef(null)
  useEffect(() => { box.current.focus({ preventScroll: true }) }, [d])
  return (
    <aside className="country" ref={box} tabIndex={-1} aria-label={`${d.name} trade`} onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <button type="button" className="close" onClick={onClose} aria-label="Close"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 3l10 10M13 3L3 13" stroke="currentColor" strokeWidth="1.6" /></svg></button>
      <h2>{d.name}</h2>
      {d.buyer && <section>
        <h3>What it imported, {year}</h3>
        <ul>{d.bought.map(({ p, s }) => <li key={p.id}><a href={mapLink(d.buyer.id, p.id)}><b>{p.name}</b><span>mostly from {s.suppliers[0].name}</span><em>{money(s.totalK)}</em></a></li>)}</ul>
      </section>}
      {d.sold.map(({ e, rows }) => <section key={e.id}>
        <h3>Share of {the(e)}’s imports, {year}</h3>
        <ul>{rows.map(({ p, s }) => <li key={p.id}><a href={mapLink(e.id, p.id, d.iso)}><b>{p.name}</b><span>{money(s.valueK)}</span><em>{pct(s.share)}</em></a></li>)}</ul>
      </section>)}
      {!d.buyer && !d.sold.length && <p>No project has data on {d.name} yet. Supply Signal has no record of it supplying these foods to Singapore or the UAE in {year}.</p>}
      {(d.buyer || d.sold.length > 0) && <p className="hint">Pick a food to open it in Supply Signal.</p>}
    </aside>
  )
}

function About({ onHome }) {
  return (
    <div className="about">
      <h1>About the Review</h1>
      <p>The Meridian Review publishes independent student research into how economies depend on one another.</p>
      <p>Every project shows its data, its method and its limits, so anyone can check the working. Each one opens as its own tab at the top of the site.</p>
      <p>Supply Signal is the first.</p>
      <button type="button" className="solid" onClick={onHome}>See the projects</button>
    </div>
  )
}

export default function Home() {
  const [page, setPage] = useState(() => (location.hash === '#about' ? 'about' : 'home'))
  const [world, setWorld] = useState(null)
  const [at, setAt] = useState(0)
  const [picked, setPicked] = useState(null)
  const sky = useRef(null), row = useRef(null)

  useEffect(() => { loadWorld().then(setWorld, (e) => console.info(e.message)) }, [])
  useEffect(() => {
    const sync = () => setPage(location.hash === '#about' ? 'about' : 'home')
    addEventListener('popstate', sync)
    return () => removeEventListener('popstate', sync)
  }, [])
  useEffect(() => { document.title = page === 'about' ? 'About | The Meridian Review' : 'The Meridian Review' }, [page])
  const go = (to) => () => { if (to !== page) history.pushState(null, '', to === 'about' ? '#about' : location.pathname); setPage(to) }

  const pick = useCallback((f) => {
    if (!f) return setPicked(null)
    const iso = typeof f === 'string' ? f : f.id
    const d = dossier(iso)
    setPicked({ ...d, name: d.name ?? f.properties?.name, at: countries[iso]?.at ?? null, shape: f })
  }, [])

  const f = findings[at]
  const scene = useMemo(() => {
    if (!picked) {
      return { groups: [f.group], at: f.group.at, to: countries[f.top[0].key].at, labels: [{ key: f.eco.iso, name: f.eco.short, at: f.group.at, main: true }, ...f.top.map((s) => ({ key: s.key, name: s.name, at: countries[s.key].at }))] }
    }
    const here = picked.at ?? middle(picked.shape)
    const groups = picked.buyer ? [] : picked.sold.map(({ e, rows }) => ({ iso: e.iso, at: countries[e.iso].at, suppliers: [{ key: picked.iso, at: here, share: rows[0].s.share }] }))
    return { groups, glow: picked.iso, at: here, labels: [{ key: `p${picked.name}`, name: picked.name, at: here }, ...groups.map((g, i) => ({ key: g.iso, name: picked.sold[i].e.short, at: g.at, main: true }))] }
  }, [f, picked])

  const slide = (n) => row.current.scrollBy({ left: n * row.current.firstElementChild.offsetWidth, behavior: 'smooth' })
  const step = (n) => setAt((i) => (i + n + findings.length) % findings.length)
  return (
    <div className="hub">
      <SiteBar root="./" current={page} onHome={go('home')} onAbout={go('about')} />
      <main className={picked ? 'picking' : ''}>
        {world && <HomeGlobe world={world} scene={scene} sky={sky} onPick={pick} />}
        <div className="left">
          {page === 'about' ? <About onHome={go('home')} /> : <>
            <header>
              <h1><span>The Meridian</span> <span>Review</span></h1>
              <p>Independent student research into how economies depend on one another.</p>
              <Search onCountry={pick} />
            </header>
            <section className="projects">
              <div className="projects-head">
                <h2>Projects</h2>
                {projects.length > 1 && <div className="steps">
                  <button type="button" onClick={() => slide(-1)} aria-label="Previous project"><Chevron back /></button>
                  <button type="button" onClick={() => slide(1)} aria-label="Next project"><Chevron /></button>
                </div>}
              </div>
              <ul ref={row}>{projects.map((p) => <ProjectCard key={p.id} project={p} world={world} />)}</ul>
            </section>
          </>}
        </div>
        <div className="sky" ref={sky} />
        {picked ? <Country data={picked} onClose={() => setPicked(null)} /> : (
          <section className="finding" aria-label="Key findings">
            <div className="finding-text" key={at} aria-live="polite">
              <p className="figure">{f.figure}</p>
              <div><h2>{f.text}</h2><p>{f.note}. <a href={f.href}>See it in Supply Signal</a></p></div>
            </div>
            <div className="steps">
              <button type="button" onClick={() => step(-1)} aria-label="Previous finding"><Chevron back /></button>
              <span>{at + 1} of {findings.length}</span>
              <button type="button" onClick={() => step(1)} aria-label="Next finding"><Chevron /></button>
            </div>
          </section>
        )}
      </main>
    </div>
  )
}

/** Rough centre of a shape the dataset has no point for. */
function middle(shape) {
  const all = shape.geometry.type === 'Polygon' ? [shape.geometry.coordinates] : shape.geometry.coordinates
  const ring = all.map((p) => p[0]).sort((a, b) => b.length - a.length)[0]
  return [0, 1].map((i) => ring.reduce((a, c) => a + c[i], 0) / ring.length)
}
