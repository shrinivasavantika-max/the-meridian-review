import { useEffect, useImperativeHandle, useRef, useState } from 'react'
import { projects } from '../shared/projects.js'
import { Cabinet } from './cabinet.js'

const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** The 3D cabinet, filling the page behind the text. `panel` is the text it must stay clear of. */
export default function CabinetView({ ref, world, open, sheet, panel, onDrawer, onSheet, onEnter }) {
  const canvas = useRef(null), engine = useRef(null), act = useRef(null)
  const [tip, setTip] = useState(null)
  const [ready, setReady] = useState(false)
  act.current = (hit) => {
    if (hit.sheet === undefined) onDrawer(hit.drawer)
    else if (hit.raised) onEnter(projects[hit.drawer], projects[hit.drawer].tools[hit.sheet])
    else onSheet(hit.drawer, hit.sheet)
  }

  useImperativeHandle(ref, () => ({
    /** Fly into the sheet, then run `then`. Goes straight there with reduced motion or no 3D. */
    enter: (then) => (engine.current && !calm() ? engine.current.enter(then) : then()),
  }), [])

  useEffect(() => {
    let cab, ro, gone = false
    const back = () => cab?.reset() // coming back to a page the browser kept
    // The labels are drawn once, so the typefaces have to be there first.
    Promise.all(['450 40px "Newsreader Variable"', '400 24px "Archivo Variable"', '600 24px "Archivo Variable"'].map((f) => document.fonts.load(f))).catch(() => {}).then(() => {
      if (gone) return
      try { cab = new Cabinet(canvas.current, projects, { still: calm(), onHover: (hit, p) => setTip(hit ? { ...hit, ...p } : null), onTap: (hit) => act.current(hit) }) } catch (e) { console.info(`No 3D here: ${e.message}`); return }
      engine.current = cab
      ro = new ResizeObserver(() => {
        const a = canvas.current.getBoundingClientRect(), b = panel.current.getBoundingClientRect()
        cab.resize(a.width, a.height, b.right < a.right - 200 ? b.right - a.left : 0)
      })
      ro.observe(canvas.current); ro.observe(panel.current)
      addEventListener('pageshow', back)
      setReady(true)
    })
    return () => { gone = true; ro?.disconnect(); removeEventListener('pageshow', back); cab?.dispose(); engine.current = null }
  }, [panel])

  useEffect(() => { if (ready && world) engine.current.setWorld(world) }, [ready, world])
  useEffect(() => { if (ready) engine.current.show(open, sheet) }, [ready, open, sheet])

  const p = tip && projects[tip.drawer]
  const says = tip && (tip.sheet !== undefined ? `${tip.raised ? 'Open' : 'Lift out'} ${p.tools[tip.sheet].name}` : p ? (tip.drawer === open ? 'Close drawer' : `Open ${p.name}`) : 'Empty drawer')
  return (
    <div className="room">
      <canvas ref={canvas} className={ready ? 'in' : ''} role="img" aria-label="A map cabinet. Each drawer holds one project, and the list beside it opens the same drawers." />
      {tip && <p className="tip" style={{ left: tip.x, top: tip.y }}>{says}</p>}
    </div>
  )
}
