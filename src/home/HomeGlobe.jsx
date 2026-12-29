import { useEffect, useRef } from 'react'
import { geoDistance, geoGraticule10, geoInterpolate, geoOrthographic, geoPath } from 'd3-geo'
import { loadWorld, ANTARCTICA } from '../shared/geo.js'

const PLACES = [
  { name: 'UAE', at: [54.4, 24.2] },
  { name: 'Singapore', at: [103.82, 1.35] },
]

/** A globe you can drag, with the UAE and Singapore joined by a curved line. Nothing on it links anywhere. */
export default function HomeGlobe() {
  const ref = useRef(null)

  useEffect(() => {
    const canvas = ref.current, g = canvas.getContext('2d')
    const projection = geoOrthographic().clipAngle(90)
    const path = geoPath(projection, g)
    const between = geoInterpolate(PLACES[0].at, PLACES[1].at)
    let land = [], lon = 79, lat = 2, last = null, w = 0, h = 0, gone = false

    const paint = (shape, fill, stroke) => {
      g.beginPath(); path(shape)
      if (fill) { g.fillStyle = fill; g.fill() }
      if (stroke) { g.strokeStyle = stroke; g.lineWidth = 0.7; g.stroke() }
    }
    const facing = (p) => geoDistance(p, [lon, lat]) < Math.PI / 2

    function draw() {
      const r = Math.min(w, h) * 0.42
      projection.scale(r).translate([w / 2, h / 2]).rotate([-lon, -lat])
      g.clearRect(0, 0, w, h)
      paint({ type: 'Sphere' }, '#0e0e0e', '#555')
      paint(geoGraticule10(), null, '#262626')
      land.forEach((f) => paint(f, '#333', '#0e0e0e'))

      // The connecting line, lifted off the surface so that it arcs.
      g.beginPath()
      let drawing = false
      for (let i = 0; i <= 80; i++) {
        const t = i / 80, p = between(t)
        if (!facing(p)) { drawing = false; continue }
        const [x, y] = projection(p), up = 1 + 0.2 * Math.sin(Math.PI * t)
        g[drawing ? 'lineTo' : 'moveTo'](w / 2 + (x - w / 2) * up, h / 2 + (y - h / 2) * up)
        drawing = true
      }
      g.strokeStyle = '#fff'; g.lineWidth = 1.6; g.stroke()

      g.font = '600 15px "Archivo Variable", sans-serif'
      g.textBaseline = 'middle'
      PLACES.forEach((place) => {
        if (!facing(place.at)) return
        const [x, y] = projection(place.at)
        g.fillStyle = '#fff'
        g.beginPath(); g.arc(x, y, 5, 0, 2 * Math.PI); g.fill()
        g.fillText(place.name, x + 11, y + 12)
      })
    }

    const resize = () => {
      const box = canvas.getBoundingClientRect(), ratio = Math.min(devicePixelRatio || 1, 2)
      w = box.width; h = box.height
      canvas.width = w * ratio; canvas.height = h * ratio
      g.setTransform(ratio, 0, 0, ratio, 0, 0)
      draw()
    }
    const down = (e) => { last = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId) }
    const move = (e) => {
      if (!last) return
      const speed = 60 / (Math.min(w, h) * 0.42)
      lon -= (e.clientX - last[0]) * speed
      lat = Math.max(-75, Math.min(75, lat + (e.clientY - last[1]) * speed))
      last = [e.clientX, e.clientY]
      draw()
    }
    const up = () => { last = null }

    const ro = new ResizeObserver(resize)
    ro.observe(canvas)
    canvas.addEventListener('pointerdown', down)
    canvas.addEventListener('pointermove', move)
    canvas.addEventListener('pointerup', up)
    canvas.addEventListener('pointercancel', up)
    loadWorld().then((world) => {
      if (gone) return
      land = world.features.filter((f) => f.id !== ANTARCTICA)
      draw()
    }, (e) => console.info(e.message))

    return () => {
      gone = true; ro.disconnect()
      canvas.removeEventListener('pointerdown', down)
      canvas.removeEventListener('pointermove', move)
      canvas.removeEventListener('pointerup', up)
      canvas.removeEventListener('pointercancel', up)
    }
  }, [])

  return <canvas ref={ref} className="globe" role="img" aria-label="A globe showing the United Arab Emirates and Singapore joined by a curved line. Drag to turn it." />
}
