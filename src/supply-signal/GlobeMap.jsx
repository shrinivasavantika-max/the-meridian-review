import { geoDistance, geoInterpolate } from 'd3-geo'
import { useEffect, useImperativeHandle, useMemo, useRef } from 'react'
import { Globe } from '../shared/globe.js'
import { placeLabels, steer } from '../shared/steer.js'
import { LAND, shadeOf } from '../shared/geo.js'
import { pct1 } from '../shared/format.js'

export default function GlobeMap({ world, groups, selected, onHover, onSelect, control, onFail }) {
  const wrap = useRef(null), canvas = useRef(null), names = useRef(null), engine = useRef(null), turn = useRef(null)
  const both = groups.length > 1
  const info = useMemo(() => {
    const m = new Map()
    for (const g of groups) for (const s of g.suppliers) { const o = m.get(s.key); m.set(s.key, { ...s, share: Math.max(s.share, o?.share ?? 0) }) }
    return m
  }, [groups])
  const importers = useMemo(() => new Set(groups.map((g) => g.iso)), [groups])
  const labels = useMemo(() => [
    ...groups.map((g) => ({ key: g.iso, name: g.name, at: g.at, main: true })),
    ...[...info.values()].filter((s) => !importers.has(s.key)).sort((a, b) => b.share - a.share).filter((s, i) => (i < 5 && s.share >= 1) || s.key === selected).map((s) => ({ key: s.key, name: s.name, at: s.at, note: both ? '' : pct1(s.share) })),
  ], [groups, info, importers, selected, both])

  const hover = useRef(null), tap = useRef(null)
  hover.current = (f, p) => onHover(f?.id ? { key: f.id, name: f.properties.name, ...p } : null)
  tap.current = (f) => onSelect(f && info.has(f.id) ? f.id : null)

  useEffect(() => {
    let g
    try { g = new Globe(canvas.current, world, { style: 'fill' }) } catch { onFail(); return }
    g.view = { lon: 85, lat: 14, x: 0, y: 0, scale: 1 }
    const c = steer(g, canvas.current, { onHover: (...a) => hover.current(...a), onTap: (f) => tap.current(f) })
    engine.current = g; turn.current = c
    g.ondraw = () => placeLabels(g, names.current)
    const ro = new ResizeObserver(([e]) => {
      const { width, height } = e.contentRect
      c.to({ x: width >= 900 ? 0.08 : 0 }, true)
      g.resize(width, height)
    })
    ro.observe(wrap.current)
    const io = new IntersectionObserver(([e]) => (e.isIntersecting ? g.start() : g.stop()))
    io.observe(wrap.current)
    return () => { ro.disconnect(); io.disconnect(); c.destroy(); g.dispose(); engine.current = turn.current = null }
  }, [world, onFail])

  useEffect(() => {
    const g = engine.current
    if (!g) return
    g.colour((iso) => (importers.has(iso) ? '#ffffff' : !info.has(iso) ? LAND : info.get(iso).valueK === 0 ? '#2c2c2c' : shadeOf(info.get(iso).share)))
    g.select(groups.map((x) => ({ ...x, suppliers: x.suppliers })), { instant: matchMedia('(prefers-reduced-motion: reduce)').matches })
    const lon = groups.reduce((a, x) => a + x.at[0], 0) / groups.length
    turn.current.to({ lon, lat: 14 })
  }, [groups, info, importers, world])
  useEffect(() => { if (engine.current) engine.current.dirty = true }, [labels])
  useEffect(() => {
    // Turn to face a supplier picked from the table.
    if (selected && info.has(selected) && engine.current) {
      const at = info.get(selected).at, { lon, lat } = turn.current.aim
      if (geoDistance([lon, lat], at) > 1.1) {
        const [x, y] = geoInterpolate(groups[0].at, at)(0.5)
        turn.current.to({ lon: x, lat: Math.max(-50, Math.min(50, y)) })
      }
    }
  }, [selected, info, groups])

  useImperativeHandle(control, () => {
    const zoom = (f) => turn.current.to({ scale: Math.min(5, Math.max(1, turn.current.aim.scale * f)) })
    const home = groups.reduce((a, x) => a + x.at[0], 0) / groups.length
    return {
      in: () => zoom(1.4), out: () => zoom(1 / 1.4),
      reset: () => turn.current.to({ lon: home, lat: 14, scale: 1 }),
      fit: () => {
        const pts = groups.flatMap((g) => [g.at, ...g.suppliers.filter((s) => s.share >= 5).map((s) => s.at)])
        const mid = (i) => (Math.min(...pts.map((p) => p[i])) + Math.max(...pts.map((p) => p[i]))) / 2
        const span = Math.max(...pts.map((p) => Math.hypot(p[0] - mid(0), p[1] - mid(1))))
        turn.current.to({ lon: mid(0), lat: Math.max(-50, Math.min(50, mid(1))), scale: Math.min(3.5, Math.max(1, 55 / Math.max(12, span))) })
      },
    }
  }, [groups])

  return (
    <div className="ball" ref={wrap}>
      <canvas ref={canvas} role="img" aria-label="Globe of supplier countries. The same figures are in the table below." />
      <div className="ball-names" ref={names} aria-hidden="true">
        {labels.map((l) => <span key={l.key} className={l.main ? 'main' : ''} data-at={JSON.stringify(l.at)}><b>{l.name}</b>{l.note && <em>{l.note}</em>}</span>)}
      </div>
    </div>
  )
}
