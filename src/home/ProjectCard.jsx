import { useEffect, useRef, useState } from 'react'
import { geoEqualEarth, geoPath } from 'd3-geo'
import { ANTARCTICA, LAND, arcPath, shadeOf, widthOf } from '../shared/geo.js'
import { mapGroup } from '../supply-signal/model.js'

/** A small live drawing of the project's own map: who supplies the UAE's wheat. */
function MapThumb({ world }) {
  const w = 300, h = 168
  const [art, setArt] = useState(null)
  useEffect(() => {
    if (!world) return
    const g = mapGroup('uae', 'wheat'), land = world.features.filter((f) => f.id !== ANTARCTICA), share = new Map(g.suppliers.map((s) => [s.key, s.share]))
    const projection = geoEqualEarth().rotate([-11, 0]).fitExtent([[8, 12], [w - 8, h - 8]], { type: 'FeatureCollection', features: land }), path = geoPath(projection).digits(1)
    setArt({
      land: land.map((f) => ({ d: path(f), fill: f.id === g.iso ? '#fff' : share.has(f.id) ? shadeOf(share.get(f.id)) : LAND })),
      arcs: g.suppliers.filter((s) => s.share >= 1).map((s) => ({ d: arcPath(projection(g.at), projection(s.at)), w: widthOf(s.share) * 0.5 })),
      home: projection(g.at),
    })
  }, [world])
  return (
    <svg className="thumb" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      {art && <>
        {art.land.map((l, i) => l.d && <path key={i} d={l.d} fill={l.fill} />)}
        {art.arcs.map((a, i) => <path key={a.d} className="thumb-arc" pathLength="1" d={a.d} strokeWidth={a.w} style={{ '--i': i }} />)}
        <circle cx={art.home[0]} cy={art.home[1]} r="2" fill="#fff" /><circle cx={art.home[0]} cy={art.home[1]} r="5" fill="none" stroke="#fff" strokeWidth=".8" />
      </>}
    </svg>
  )
}

export default function ProjectCard({ project: p, world }) {
  const card = useRef(null)
  // Leans a few degrees towards the pointer.
  const lean = (e) => {
    if (e.pointerType === 'touch') return
    const r = card.current.getBoundingClientRect()
    card.current.style.setProperty('--ry', `${((e.clientX - r.left) / r.width - 0.5) * 5}deg`)
    card.current.style.setProperty('--rx', `${((e.clientY - r.top) / r.height - 0.5) * -5}deg`)
  }
  const flat = () => { card.current.style.setProperty('--rx', '0deg'); card.current.style.setProperty('--ry', '0deg') }
  return (
    <li className="card" ref={card} style={{ viewTransitionName: `project-${p.id}` }} onPointerMove={lean} onPointerLeave={flat}>
      <div className="card-main">
        <div className="card-text">
          <h3><a href={`./${p.path}`}>{p.name}</a></h3>
          <p>{p.line}</p>
          <span className="card-open" aria-hidden="true">Open project<svg viewBox="0 0 16 16"><path d="M2.5 8h10M8.5 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.6" /></svg></span>
        </div>
        <MapThumb world={world} />
      </div>
      <ul className="card-tools">{p.tools.map((t) => <li key={t.name}><a href={`./${p.path}${t.query}`} title={t.note}>{t.name}</a></li>)}</ul>
    </li>
  )
}
