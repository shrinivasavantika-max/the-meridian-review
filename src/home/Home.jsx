import { useEffect, useMemo, useRef, useState } from 'react'
import SiteBar from '../shared/SiteBar.jsx'
import { projects } from '../shared/projects.js'
import { loadWorld } from '../shared/geo.js'
import { headline, linkTo } from './content.js'
import { fileAll, nameOf } from './places.js'
import WallView from './Wall.jsx'
import Search from './Search.jsx'

const plain = (e) => !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button)
const Arrow = () => <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 8h10M8.5 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg>

/** One project in the list. The open one shows what is in its drawer. */
function Entry({ project: p, open, sheet, onOpen, onSheet, onEnter }) {
  const h = headline[p.id], row = useRef(null)
  useEffect(() => { if (open) row.current.scrollIntoView({ block: 'nearest' }) }, [open]) // in a long list
  const go = (tool) => (e) => { if (plain(e)) { e.preventDefault(); onEnter(p, tool) } }
  return (
    <li ref={row} className={open ? 'entry open' : 'entry'}>
      <h2><button type="button" aria-expanded={open} onClick={onOpen}>{p.name}<Arrow /></button></h2>
      {open && <div className="inside">
        <p>{p.line}</p>
        {h && <p className="headline"><b>{h.figure}</b> <span>{h.text}</span></p>}
        <ul className="pages">
          {p.tools.map((t, i) => (
            <li key={t.name}><a href={linkTo(p, t)} className={i === sheet ? 'up' : ''} onPointerMove={(e) => { if (e.movementX || e.movementY) onSheet(i) }} onFocus={() => onSheet(i)} onClick={go(t)}><b>{t.name}</b><span>{t.note}</span></a></li>
          ))}
        </ul>
        <div className="acts">
          <a className="solid" href={linkTo(p)} onClick={go()}>Open {p.name}<Arrow /></a>
          <button type="button" className="quiet" onClick={onOpen}>Close drawer</button>
        </div>
      </div>}
    </li>
  )
}

function About({ onHome }) {
  return (
    <div className="about">
      <h1>About the Review</h1>
      <p>The Meridian Review publishes independent student research into how economies depend on one another.</p>
      <p>Every project shows its data, its method and its limits, so anyone can check the working.</p>
      <p>The wall is a map of the world. Each project is filed in the drawer at the place it studies, and has its own tab at the top of the site.</p>
      <button type="button" className="solid" onClick={onHome}>See the projects<Arrow /></button>
    </div>
  )
}

export default function Home() {
  const [page, setPage] = useState(() => (location.hash === '#about' ? 'about' : 'home'))
  const [world, setWorld] = useState(null)
  const cells = useMemo(() => fileAll(projects), [])
  const [open, setOpen] = useState(null) // the drawer that is out, or null
  const [sheet, setSheet] = useState(0)
  const [entering, setEntering] = useState(false) // the text steps aside while a sheet fills the screen
  const panel = useRef(null), wall = useRef(null)
  const at = open === null ? null : cells.indexOf(open) // the project in it, or -1 for an empty drawer

  useEffect(() => { loadWorld().then(setWorld, (e) => console.info(e.message)) }, [])
  useEffect(() => {
    const sync = () => setPage(location.hash === '#about' ? 'about' : 'home')
    addEventListener('popstate', sync)
    return () => removeEventListener('popstate', sync)
  }, [])
  useEffect(() => {
    const back = () => setEntering(false)
    addEventListener('pageshow', back)
    return () => removeEventListener('pageshow', back)
  }, [])
  useEffect(() => { document.title = page === 'about' ? 'About | The Meridian Review' : 'The Meridian Review' }, [page])
  const goTo = (to) => () => { if (to !== page) history.pushState(null, '', to === 'about' ? '#about' : location.pathname); setPage(to) }

  const drawer = (cell) => { if (page === 'about') goTo('home')(); if (cell !== open) setSheet(0); setOpen(cell === open && page === 'home' ? null : cell) }
  const enter = (p, tool) => {
    if (tool) setSheet(p.tools.indexOf(tool))
    setEntering(true)
    wall.current.enter(() => { location.href = linkTo(p, tool) })
  }

  useEffect(() => {
    // Left and right turn through the sheets, up and down through the projects, Escape shuts the drawer.
    const key = (e) => {
      if (page !== 'home' || e.target.closest?.('input') || e.metaKey || e.ctrlKey || e.altKey) return
      const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key], row = { ArrowDown: 1, ArrowUp: -1 }[e.key]
      if (e.key === 'Escape') setOpen(null)
      if (by && projects[at]) { e.preventDefault(); setSheet((i) => (i + by + projects[at].tools.length) % projects[at].tools.length) }
      if (row) {
        e.preventDefault()
        const next = projects[at] ? Math.min(projects.length - 1, Math.max(0, at + row)) : row > 0 ? 0 : projects.length - 1
        if (next !== at) { setOpen(cells[next]); setSheet(0) }
      }
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [page, at, cells])

  return (
    <div className="hub">
      <SiteBar root="./" current={page} onHome={goTo('home')} onAbout={goTo('about')}><Search /></SiteBar>
      <main className={entering ? 'entering' : ''}>
        <WallView ref={wall} world={world} cells={cells} open={page === 'about' ? null : open} sheet={sheet} panel={panel} onDrawer={drawer} onSheet={setSheet} onEnter={enter} />
        <div className={open === null || page === 'about' ? 'panel' : 'panel out'} ref={panel}>
          {page === 'about' ? <About onHome={goTo('home')} /> : <>
            <header>
              <h1>The Meridian Review</h1>
              <p>Independent student research into how economies depend on one another.</p>
            </header>
            <ol className="index" aria-label="Projects">
              {projects.map((p, i) => <Entry key={p.id} project={p} open={at === i} sheet={sheet} onOpen={() => drawer(cells[i])} onSheet={setSheet} onEnter={enter} />)}
              {at === -1 && <li className="rest"><p role="status">The drawer at {nameOf(open)} is empty. A project about this part of the world would be filed here.</p><button type="button" className="quiet" onClick={() => setOpen(null)}>Close drawer</button></li>}
              {at === null && <li className="rest"><p>Every drawer opens. Drag the wall to turn it.</p></li>}
            </ol>
          </>}
        </div>
      </main>
    </div>
  )
}
