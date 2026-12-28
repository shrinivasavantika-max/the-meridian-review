import { useEffect, useRef, useState } from 'react'
import SiteBar from '../shared/SiteBar.jsx'
import { projects } from '../shared/projects.js'
import { loadWorld } from '../shared/geo.js'
import { headline, linkTo } from './content.js'
import { nextSheet, slotsFor } from './cabinet.js'
import CabinetView from './CabinetView.jsx'
import Search from './Search.jsx'

const plain = (e) => !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button)
const Arrow = () => <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 8h10M8.5 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg>

/** One project in the list. The open one shows what is in its drawer. */
function Entry({ project: p, open, sheet, onOpen, onSheet, onEnter }) {
  const h = headline[p.id]
  const go = (tool) => (e) => { if (plain(e)) { e.preventDefault(); onEnter(p, tool) } }
  return (
    <li className={open ? 'entry open' : 'entry'}>
      <h2><button type="button" aria-expanded={open} onClick={onOpen}>{p.name}</button></h2>
      {open && <div className="inside">
        <p>{p.line}</p>
        {h && <p className="headline"><b>{h.figure}</b> <span>{h.text}</span></p>}
        <ul className="pages">
          {p.tools.map((t, i) => (
            <li key={t.name}><a href={linkTo(p, t)} className={i === sheet ? 'up' : ''} onPointerEnter={() => onSheet(i)} onFocus={() => onSheet(i)} onClick={go(t)}><b>{t.name}</b><span>{t.note}</span></a></li>
          ))}
        </ul>
        <a className="solid" href={linkTo(p)} onClick={go()}>Open {p.name}<Arrow /></a>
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
      <p>Each project has its own drawer in the cabinet and its own tab at the top of the site. Supply Signal is the first.</p>
      <button type="button" className="solid" onClick={onHome}>See the projects<Arrow /></button>
    </div>
  )
}

export default function Home() {
  const [page, setPage] = useState(() => (location.hash === '#about' ? 'about' : 'home'))
  const [world, setWorld] = useState(null)
  const [open, setOpen] = useState(0) // a drawer number, or null when the cabinet is shut
  const [sheet, setSheet] = useState(0)
  const [entering, setEntering] = useState(false) // the text steps aside while a sheet fills the screen
  const panel = useRef(null), cabinet = useRef(null)
  const empty = slotsFor(projects) - projects.length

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

  const drawer = (i) => { if (page === 'about') goTo('home')(); setOpen(i === open && page === 'home' ? null : i); if (i !== open) setSheet(0) }
  const enter = (p, tool) => {
    if (tool) setSheet(p.tools.indexOf(tool))
    setEntering(true)
    cabinet.current.enter(() => { location.href = linkTo(p, tool) })
  }

  useEffect(() => {
    // Left and right turn through the sheets, up and down through the drawers.
    const key = (e) => {
      if (page !== 'home' || e.target.closest?.('input') || e.metaKey || e.ctrlKey || e.altKey) return
      const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key], row = { ArrowDown: 1, ArrowUp: -1 }[e.key]
      if (by && projects[open]) { e.preventDefault(); setSheet((i) => nextSheet(projects[open], i, by)) }
      if (row) { e.preventDefault(); setOpen((i) => Math.min(slotsFor(projects) - 1, Math.max(0, (i ?? -row) + row))); setSheet(0) }
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [page, open])

  return (
    <div className="hub">
      <SiteBar root="./" current={page} onHome={goTo('home')} onAbout={goTo('about')} />
      <main className={entering ? 'entering' : ''}>
        <CabinetView ref={cabinet} world={world} open={page === 'about' ? null : open} sheet={sheet} panel={panel} onDrawer={drawer} onSheet={(d, i) => { setOpen(d); setSheet(i) }} onEnter={enter} />
        <div className="panel" ref={panel}>
          {page === 'about' ? <About onHome={goTo('home')} /> : <>
            <header>
              <h1>The Meridian Review</h1>
              <p>Independent student research into how economies depend on one another.</p>
              <Search />
            </header>
            <ol className="index" aria-label="Projects">
              {projects.map((p, i) => <Entry key={p.id} project={p} open={open === i} sheet={sheet} onOpen={() => drawer(i)} onSheet={setSheet} onEnter={enter} />)}
              <li className="rest">
                {open >= projects.length
                  ? <p role="status">This drawer is empty. New projects are filed here as they are published.</p>
                  : <p>{empty} drawers are free for the next projects.</p>}
              </li>
            </ol>
          </>}
        </div>
      </main>
    </div>
  )
}
