import { useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { geoEqualEarth, geoPath } from 'd3-geo'
import { select } from 'd3-selection'
import { zoom as d3zoom, zoomIdentity } from 'd3-zoom'
import 'd3-transition'
import { ANTARCTICA, LAND, arcPath, shadeOf, widthOf } from '../shared/geo.js'
import { pct1 } from '../shared/format.js'

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches

/** Puts each label where it does not sit on another one, or under the text and buttons laid over the map. */
function layoutLabels(items, t, w, h) {
  const taken = items.map((i) => { const X = i.x * t.k + t.x, Y = i.y * t.k + t.y; return { x0: X - 7, x1: X + 7, y0: Y - 7, y1: Y + 7, own: i.key } })
  if (w >= 900) taken.push({ x0: 0, x1: 385, y0: 0, y1: 135 }, { x0: 0, x1: 235, y0: h - 235, y1: h }, { x0: w - 500, x1: w, y0: 0, y1: 60 })
  const out = []
  for (const it of items) {
    const wide = Math.max(it.name.length * 7.1, (it.note?.length ?? 0) * 7) + 4, tall = it.note ? 31 : 17, gap = it.importer ? 20 : 11
    const X = it.x * t.k + t.x, Y = it.y * t.k + t.y
    const spots = [
      { anchor: 'start', dx: gap, dy: 0, x0: X + gap, y0: Y - tall / 2 },
      { anchor: 'end', dx: -gap, dy: 0, x0: X - gap - wide, y0: Y - tall / 2 },
      { anchor: 'middle', dx: 0, dy: gap + tall / 2, x0: X - wide / 2, y0: Y + gap },
      { anchor: 'middle', dx: 0, dy: -gap - tall / 2, x0: X - wide / 2, y0: Y - gap - tall },
    ]
    const spot = spots.find((s) => s.x0 > 2 && s.x0 + wide < w - 2 && s.y0 > 2 && s.y0 + tall < h - 2 && !taken.some((o) => o.own !== it.key && s.x0 < o.x1 && s.x0 + wide > o.x0 && s.y0 < o.y1 && s.y0 + tall > o.y0))
    if (!spot) continue
    taken.push({ x0: spot.x0, x1: spot.x0 + wide, y0: spot.y0, y1: spot.y0 + tall })
    out.push({ ...it, ...spot })
  }
  return out
}

export default function FlatMap({ world, groups, selected, hovered, onHover, onSelect, control }) {
  const wrap = useRef(null), svg = useRef(null), stage = useRef(null), zoomer = useRef(null)
  const [size, setSize] = useState(null)
  const [at, setAt] = useState({ k: 1, x: 0, y: 0 })

  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setSize({ w: Math.round(e.contentRect.width), h: Math.round(e.contentRect.height) }))
    ro.observe(wrap.current)
    return () => ro.disconnect()
  }, [])

  const land = useMemo(() => world.features.filter((f) => f.id !== ANTARCTICA), [world])
  const geo = useMemo(() => {
    if (!size?.w || !size.h) return null
    const all = { type: 'FeatureCollection', features: land }
    // On wide screens leave room for the summary, legend and buttons, so they never cover a country.
    const box = size.w >= 900 ? [[size.w >= 1200 ? 330 : 200, 62], [size.w - 18, size.h - 12]] : [[6, 6], [size.w - 6, size.h - 6]]
    const projection = geoEqualEarth().rotate([-11, 0]).fitExtent(box, all)
    const path = geoPath(projection).digits(1)
    return { projection, shapes: land.map((f) => ({ id: f.id, name: f.properties.name, d: path(f) })) }
  }, [land, size])

  // ---- zoom and pan ---------------------------------------------------------------
  const start = useCallback(() => {
    // On a phone the whole world is too small to read, so open on the part that matters.
    if (!geo || size.w >= 700) return zoomIdentity
    const [x, y] = geo.projection([82, 22]), s = 1.75
    return zoomIdentity.translate(size.w / 2 - x * s, size.h / 2 - y * s).scale(s)
  }, [geo, size])

  useEffect(() => {
    if (!geo) return
    const el = select(svg.current)
    const z = d3zoom().scaleExtent([1, 14]).extent([[0, 0], [size.w, size.h]]).translateExtent([[-size.w * 0.15, -size.h * 0.2], [size.w * 1.15, size.h * 1.2]])
      // The page keeps scrolling normally: zoom needs ctrl/cmd or a trackpad pinch, and two fingers on touch.
      .filter((e) => (e.type === 'wheel' ? e.ctrlKey || e.metaKey : e.type.startsWith('touch') ? e.touches.length > 1 : !e.button))
      .on('zoom', ({ transform: t }) => { stage.current.setAttribute('transform', t); stage.current.style.setProperty('--k', t.k) })
      .on('end', ({ transform: t }) => setAt({ k: t.k, x: t.x, y: t.y }))
    zoomer.current = z
    el.call(z).on('dblclick.zoom', null)
    el.call(z.transform, start())
    return () => { el.on('.zoom', null) }
  }, [geo, size, start])

  const move = useCallback((f) => {
    const el = select(svg.current)
    f(still() ? el : el.transition().duration(550))
  }, [])
  useImperativeHandle(control, () => ({
    in: () => move((s) => s.call(zoomer.current.scaleBy, 1.6)),
    out: () => move((s) => s.call(zoomer.current.scaleBy, 1 / 1.6)),
    reset: () => move((s) => s.call(zoomer.current.transform, start())),
    // Frames the importer together with every supplier worth 1% or more.
    fit: () => {
      const pts = groups.flatMap((g) => [g.at, ...g.suppliers.filter((s) => s.share >= 1).map((s) => s.at)]).map(geo.projection)
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1])
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
      const s = Math.min(9, Math.max(1, Math.min(size.w / (x1 - x0 + 40), size.h / (y1 - y0 + 40)) * 0.72))
      move((el) => el.call(zoomer.current.transform, zoomIdentity.translate(size.w / 2 - ((x0 + x1) / 2) * s, size.h / 2 - ((y0 + y1) / 2) * s).scale(s)))
    },
  }), [geo, groups, move, size, start])

  // ---- what to draw --------------------------------------------------------------
  const both = groups.length > 1
  const info = useMemo(() => {
    const m = new Map()
    for (const g of groups) for (const s of g.suppliers) {
      const o = m.get(s.key) ?? { key: s.key, name: s.name, at: s.at, share: 0, valueK: 0 }
      o.share = Math.max(o.share, s.share); o.valueK += s.valueK
      m.set(s.key, o)
    }
    return m
  }, [groups])
  const importers = useMemo(() => new Set(groups.map((g) => g.iso)), [groups])
  const lines = useMemo(() => geo && groups.flatMap((g) => g.suppliers.filter((s) => s.valueK > 0).map((s, i) => ({ id: `${g.id}-${s.key}`, key: s.key, dashed: g.dashed, w: widthOf(s.share), share: s.share, i, d: arcPath(geo.projection(g.at), geo.projection(s.at)) }))).sort((a, b) => a.share - b.share), [geo, groups])
  const labels = useMemo(() => {
    if (!geo) return []
    const top = [...info.values()].filter((s) => !importers.has(s.key)).sort((a, b) => b.share - a.share)
    const named = top.filter((s, i) => (i < (both ? 7 : 5) && s.share >= 1) || s.key === selected)
    const put = (o) => { const [x, y] = geo.projection(o.at); return { ...o, x, y } }
    return layoutLabels([
      ...groups.map((g) => put({ key: g.iso, name: g.name, at: g.at, importer: true })),
      ...named.map((s) => put({ key: s.key, name: s.name, at: s.at, note: both ? null : pct1(s.share) })),
    ], at, size.w, size.h)
  }, [geo, info, importers, groups, selected, at, both, size])

  const focus = hovered?.key && info.has(hovered.key) ? hovered.key : selected
  const over = (key, name) => (e) => {
    if (e.pointerType === 'touch') return
    const r = wrap.current.getBoundingClientRect()
    onHover({ key, name, x: e.clientX - r.left, y: e.clientY - r.top, w: r.width })
  }
  const press = (key) => () => onSelect(info.has(key) ? key : null)

  return (
    <div className="flat" ref={wrap} onPointerLeave={() => onHover(null)}>
      <svg ref={svg} width={size?.w ?? 0} height={size?.h ?? 0} role="img" aria-label={`World map of supplier countries for ${groups.map((g) => g.name).join(' and ')}. The same figures are in the table below.`}>
        <defs>
          <pattern id="zero" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="4" height="4" fill={LAND} /><rect width="1.2" height="4" fill="#5c5c5c" /></pattern>
        </defs>
        <g ref={stage} className={focus ? 'focused' : ''}>
          {geo && <>
            <g className="lands">
              {geo.shapes.map((s, i) => {
                const sup = info.get(s.id), imp = importers.has(s.id)
                return <path key={i} d={s.d ?? ''} data-iso={s.id} className={`${sup && !imp ? 'supplier' : ''} ${s.id === focus ? 'on' : ''}`}
                  fill={imp ? '#fff' : !sup ? LAND : sup.valueK === 0 ? 'url(#zero)' : shadeOf(sup.share)}
                  onPointerMove={over(s.id, s.name)} onClick={press(s.id)} />
              })}
            </g>
            <g className="lines" key={groups.map((g) => g.id + g.suppliers.length + g.suppliers[0].valueK).join()}>
              {lines.map((l) => <g key={l.id} className={`${l.key === focus ? 'on' : ''} ${l.dashed ? 'dashed' : ''}`} style={{ '--w': l.w, '--i': Math.min(l.i, 14) }}>
                <path className="casing" d={l.d} pathLength={l.dashed ? undefined : 1} />
                <path className={`arc ${l.share < 1 ? 'faint' : ''}`} d={l.d} pathLength={l.dashed ? undefined : 1} />
              </g>)}
            </g>
            <g className="points">
              {[...info.values()].filter((s) => !importers.has(s.key) || both).map((s) => {
                const [x, y] = geo.projection(s.at)
                return <g key={s.key} transform={`translate(${x},${y})`} className={s.key === focus ? 'on' : ''} onPointerMove={over(s.key, s.name)} onClick={press(s.key)}>
                  <g className="fixed"><circle className="hit" r={s.share >= 1 ? 11 : 7} />{!importers.has(s.key) && <circle className="spot" r={s.share >= 1 ? 3 : 1.8} />}</g>
                </g>
              })}
              {groups.map((g) => { const [x, y] = geo.projection(g.at); return <g key={g.id} transform={`translate(${x},${y})`} className="importer"><g className="fixed"><circle r="3.6" fill="#fff" /><circle r="8.5" /><circle r="14" opacity=".5" /></g></g> })}
            </g>
            <g className="labels">
              {labels.map((l) => <g key={l.key} transform={`translate(${l.x},${l.y})`}><g className="fixed">
                <text x={l.dx} y={l.dy + (l.note ? -3 : 4.5)} textAnchor={l.anchor} className={l.importer ? 'main' : ''}>{l.name}{l.note && <tspan x={l.dx} dy="14">{l.note}</tspan>}</text>
              </g></g>)}
            </g>
          </>}
        </g>
      </svg>
    </div>
  )
}
