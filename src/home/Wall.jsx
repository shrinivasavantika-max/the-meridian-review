import { useEffect, useImperativeHandle, useRef, useState } from 'react'
import { projects } from '../shared/projects.js'
import { routes } from './content.js'
import { nameOf } from './places.js'
import { Wall } from './wall.js'

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** The 3D wall of drawers, filling the page behind the text. `panel` is the text it must stay clear of. */
export default function WallView({ ref, world, cells, open, sheet, panel, onDrawer, onSheet, onEnter }) {
  const canvas = useRef(null), engine = useRef(null), act = useRef(null)
  const [tip, setTip] = useState(null)
  const [ready, setReady] = useState(false)
  act.current = (hit) => {
    if (hit.sheet === undefined) onDrawer(hit.cell)
    else if (hit.raised) onEnter(projects[hit.project], projects[hit.project].tools[hit.sheet])
    else onSheet(hit.sheet)
  }

  useImperativeHandle(ref, () => ({
    /** Fly into the sheet, then run `then`. Goes straight there with reduced motion or no 3D. */
    enter: (then) => (engine.current && !calm() ? engine.current.enter(then) : then()),
  }), [])

  useEffect(() => {
    let wall, ro, gone = false
    const back = () => wall?.reset() // coming back to a page the browser kept
    // The names are drawn once, so the typefaces have to be there first.
    Promise.all(['500 40px "Newsreader Variable"', '400 24px "Archivo Variable"', '600 24px "Archivo Variable"'].map((f) => document.fonts.load(f))).catch(() => {}).then(() => {
      if (gone) return
      try { wall = new Wall(canvas.current, projects, cells, { routes, still: calm(), onHover: (hit, p) => setTip(hit ? { ...hit, ...p } : null), onTap: (hit) => act.current(hit) }) } catch (e) { console.info(`No 3D here: ${e.message}`); return }
      engine.current = wall
      ro = new ResizeObserver(() => {
        const a = canvas.current.getBoundingClientRect(), b = panel.current.getBoundingClientRect()
        wall.resize(a.width, a.height, b.right < a.right - 200 ? b.right - a.left : 0)
      })
      ro.observe(canvas.current); ro.observe(panel.current)
      addEventListener('pageshow', back)
      setReady(true)
    })
    return () => { gone = true; ro?.disconnect(); removeEventListener('pageshow', back); wall?.dispose(); engine.current = null }
  }, [panel, cells])

  useEffect(() => { if (ready && world) engine.current.setWorld(world) }, [ready, world])
  useEffect(() => { if (ready) engine.current.show(open, sheet) }, [ready, open, sheet])

  const p = tip && projects[tip.project ?? cells.indexOf(tip.cell)]
  const says = tip && (tip.sheet !== undefined ? `${tip.raised ? 'Open' : 'Lift out'} ${p.tools[tip.sheet].name}` : tip.cell === open ? 'Close drawer' : p ? `Open ${p.name}` : `Empty drawer, ${nameOf(tip.cell)}`)
  return (
    <div className="room">
      <canvas ref={canvas} className={ready ? 'in' : ''} role="img" aria-label="A wall of steel drawers that forms a map of the world. Each project is in its own drawer, and the list beside it opens the same drawers." />
      {tip && <p className={tip.x > innerWidth - 240 ? 'tip before' : 'tip'} style={{ left: tip.x, top: tip.y }}>{says}</p>}
    </div>
  )
}
