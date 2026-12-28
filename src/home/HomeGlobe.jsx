import { useEffect, useRef, useState } from 'react'
import { geoInterpolate } from 'd3-geo'
import { Globe } from '../shared/globe.js'
import { placeLabels, steer } from '../shared/steer.js'
import { degrees } from '../shared/format.js'
import { gist } from './content.js'

const turnTo = (lon) => ((((lon + 180) % 360) + 360) % 360) - 180

/** Fills the page behind everything, and keeps the ball inside the `sky` area of the layout. */
export default function HomeGlobe({ world, scene, sky, onPick }) {
  const canvas = useRef(null), names = useRef(null), line = useRef(null), engine = useRef(null), turn = useRef(null), pick = useRef(null)
  const [tip, setTip] = useState(null)
  const [off, setOff] = useState(false)
  pick.current = onPick

  useEffect(() => {
    let g
    try { g = new Globe(canvas.current, world, { style: 'lines' }) } catch { setOff(true); return }
    g.view = { lon: 0, lat: 16, x: 0.2, y: 0, scale: 0.9 } // opens on Greenwich
    const c = steer(g, canvas.current, {
      ease: 0.075,
      onHover: (f, p) => setTip(f ? { name: f.properties.name, iso: f.id, ...p } : null),
      onTap: (f) => pick.current(f),
    })
    engine.current = g; turn.current = c
    if (import.meta.env.DEV) window.__globe = g
    g.ondraw = () => {
      placeLabels(g, names.current)
      const top = g.project([g.view.lon, 90 - Math.abs(g.view.lat)], 1.0)
      line.current.textContent = degrees(turnTo(g.view.lon))
      line.current.style.transform = `translate(${((0.5 + g.view.x) * g.w).toFixed(1)}px, ${(Math.min(top.y, (0.5 + g.view.y) * g.h - (0.47 * Math.min(g.w, g.h)) * g.view.scale) - 27).toFixed(1)}px)`
    }
    let first = true
    const fit = () => {
      const a = canvas.current.getBoundingClientRect(), s = sky.current.getBoundingClientRect(), top = 34
      g.resize(a.width, a.height)
      c.to({
        x: (s.left + s.width / 2 - a.left) / a.width - 0.5,
        y: (s.top + top + (s.height - top) / 2 - a.top) / a.height - 0.5,
        scale: Math.min(s.width, s.height - top) / Math.min(a.width, a.height),
      }, first)
      first = false
    }
    const ro = new ResizeObserver(fit)
    ro.observe(canvas.current); ro.observe(sky.current)
    g.start()
    return () => { ro.disconnect(); c.destroy(); g.dispose(); engine.current = turn.current = null }
  }, [world, sky])

  useEffect(() => {
    const g = engine.current
    if (!g) return
    g.select(scene.groups, { glow: scene.glow, instant: matchMedia('(prefers-reduced-motion: reduce)').matches })
    const [lon, lat] = scene.to ? geoInterpolate(scene.at, scene.to)(0.5) : scene.at
    turn.current.to({ lon, lat: Math.max(-45, Math.min(45, lat)) })
  }, [scene, world])

  if (off) return null
  return (
    <div className="globe">
      <canvas ref={canvas} role="img" aria-label="Globe showing trade between countries. Use the search box to look up any country." />
      <p className="lon" ref={line} aria-hidden="true" />
      <div className="ball-names" ref={names} aria-hidden="true">{scene.labels.map((l) => <span key={l.key} className={l.main ? 'main' : ''} data-at={JSON.stringify(l.at)}><b>{l.name}</b></span>)}</div>
      {tip && <div className={`tip ${tip.x > tip.w - 230 ? 'left' : ''}`} style={{ left: tip.x, top: tip.y }}><b>{tip.name}</b><span>{gist(tip.iso)}</span></div>}
    </div>
  )
}
