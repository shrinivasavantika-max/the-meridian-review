import { useEffect, useRef } from 'react'
import { geoEquirectangular, geoPath } from 'd3-geo'
import { countries, economies, products, selection } from '../supply-signal/model.js'
import { loadWorld, ANTARCTICA } from '../shared/geo.js'

const RAD = Math.PI / 180, TAU = 2 * Math.PI
const MIDDLE = { lon: 79, lat: 12 } // the UAE and Singapore either side of centre
const SWAY = 11 // degrees either way, slow enough that both places stay in view
const TONES = 14 // dots are drawn in this many greys, one batch each

const vec = ([lon, lat]) => [Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD), Math.cos(lat * RAD) * Math.cos(lon * RAD)]
const angleOf = (a, b) => Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])))

/** Points along the great circle from a to b, rising to `lift` above the surface halfway. */
function arc(a, b, lift) {
  const p = vec(a), q = vec(b), angle = angleOf(p, q), n = Math.max(16, Math.ceil(angle * 48))
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n, s = Math.sin((1 - t) * angle) / Math.sin(angle), e = Math.sin(t * angle) / Math.sin(angle), up = 1 + lift * 4 * t * (1 - t)
    return [0, 1, 2].map((k) => (p[k] * s + q[k] * e) * up)
  })
}

const PLACES = economies.map((e) => ({ name: e.short, at: vec(countries[e.iso].at), lonlat: countries[e.iso].at }))
const LINK = arc(PLACES.find((p) => p.name === 'UAE').lonlat, PLACES.find((p) => p.name === 'Singapore').lonlat, 0.13)

/** Every country that sold either place at least 5% of one of its foods, from the Supply Signal data. */
const SUPPLY = economies.flatMap((e) => {
  const best = new Map()
  for (const p of products) for (const s of selection(e.id, p.id).suppliers) if (s.mapped && s.share >= 5) best.set(s.key, Math.max(s.share, best.get(s.key) ?? 0))
  const to = countries[e.iso].at
  return [...best].map(([key, share]) => ({ share, from: vec(countries[key].at), line: arc(countries[key].at, to, 0.015 + 0.035 * angleOf(vec(countries[key].at), vec(to))) }))
})

const line = (points) => points.map(vec)
const range = (from, to, by) => Array.from({ length: Math.round((to - from) / by) + 1 }, (_, i) => from + i * by)
const GRID = [
  ...range(-180, 165, 15).map((lon) => line(range(-90, 90, 3).map((lat) => [lon, lat]))),
  ...range(-75, 75, 15).map((lat) => line(range(-180, 180, 3).map((lon) => [lon, lat]))),
]

/** An even lattice of dots over the land. */
function landDots(features, step) {
  const w = 1440, c = document.createElement('canvas')
  c.width = w; c.height = w / 2
  const g = c.getContext('2d', { willReadFrequently: true })
  const path = geoPath(geoEquirectangular().scale(w / TAU).translate([w / 2, w / 4]), g)
  g.beginPath(); features.forEach((f) => path(f)); g.fill()
  const px = g.getImageData(0, 0, w, w / 2).data, dots = []
  for (let lat = -58; lat < 84; lat += step) {
    const n = Math.round((360 * Math.cos(lat * RAD)) / step)
    for (let i = 0; i < n; i++) {
      const lon = -180 + (360 * (i + 0.5)) / n
      if (px[(Math.floor((90 - lat) * 4) * w + Math.floor((lon + 180) * 4)) * 4 + 3] > 127) dots.push(...vec([lon, lat]))
    }
  }
  return new Float32Array(dots)
}

/** A lit globe you can drag, over a much larger, fainter one that fills the page behind the text. Nothing on it links anywhere.
 *  `quiet` leaves only the faint one, held still, for pages of text. */
export default function HomeGlobe({ quiet = false }) {
  const sky = useRef(null), spot = useRef(null)

  useEffect(() => {
    const canvas = sky.current, hold = spot.current, g = canvas.getContext('2d')
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
    let dots = new Float32Array(0), fine = dots, w = 0, h = 0, cx = 0, cy = 0, r = 0, ratio = 1
    let lon = MIDDLE.lon, lat = MIDDLE.lat, spin = 0, clock = 0, before = 0, grab = null, over = false, seen = true, raf = 0, gone = false
    let turn

    // Turns a point to face the viewer: x right, y up, z towards you.
    const aim = (a, b) => {
      const sa = Math.sin(a * RAD), ca = Math.cos(a * RAD), sb = Math.sin(b * RAD), cb = Math.cos(b * RAD)
      return (x, y, z) => { const d = z * ca + x * sa; return [x * ca - z * sa, y * cb - d * sb, d * cb + y * sb] }
    }
    // Lines stop where the globe hides them. One that rises off the surface can still show past the edge.
    const trace = (points, x0, y0, size) => {
      let on = false
      for (const p of points) {
        const [x, y, z] = turn(...p)
        if (z < 0 && x * x + y * y < 1) { on = false; continue }
        g[on ? 'lineTo' : 'moveTo'](x0 + x * size, y0 - y * size); on = true
      }
    }

    /** The land, brighter towards the light at the upper left. */
    function land(dots, x0, y0, size, dot, tone) {
      const batch = Array.from({ length: TONES }, () => [])
      for (let i = 0; i < dots.length; i += 3) {
        const [x, y, z] = turn(dots[i], dots[i + 1], dots[i + 2])
        if (z < 0.02) continue
        const px = x0 + x * size, py = y0 - y * size
        if (px < -4 || py < -4 || px > w + 4 || py > h + 4) continue
        const k = tone(x, y, z, px)
        if (k > 0.02) batch[Math.min(TONES - 1, Math.floor(k * TONES))].push(px, py, dot * (0.45 + 0.55 * z))
      }
      batch.forEach((b, i) => {
        if (!b.length) return
        g.fillStyle = `rgba(255,255,255,${(i + 0.6) / TONES})`
        g.beginPath()
        for (let j = 0; j < b.length; j += 3) { g.moveTo(b[j] + b[j + 2], b[j + 1]); g.arc(b[j], b[j + 1], b[j + 2], 0, TAU) }
        g.fill()
      })
    }

    const glow = (x, y, from, to, stops) => {
      const f = g.createRadialGradient(x, y, from, x, y, to)
      stops.forEach(([at, a]) => f.addColorStop(at, `rgba(255,255,255,${a})`))
      g.fillStyle = f
    }

    function backdrop() {
      // The same Earth seen from much closer, so its meridians sweep across the whole page.
      const size = Math.max(w, h) * 0.98, x0 = w * 0.42, y0 = h * 0.5 + size * 0.34
      turn = aim(MIDDLE.lon + (lon - MIDDLE.lon) * 0.45 - 14, 4 + (lat - MIDDLE.lat) * 0.3)
      glow(cx, cy, r * 0.6, r * 2.5, [[0, 0.085], [0.35, 0.04], [1, 0]])
      g.fillRect(0, 0, w, h)
      g.beginPath(); GRID.forEach((l) => trace(l, x0, y0, size))
      g.strokeStyle = 'rgba(255,255,255,.075)'; g.lineWidth = 1; g.stroke()
      // Fainter behind the text, so that nothing competes with it.
      const clear = quiet ? (px) => 0.15 + 0.85 * Math.min(1, Math.max(0, (Math.abs(px - w / 2) - 340) / 260)) : w > 900 ? (px) => 0.2 + 0.8 * Math.min(1, Math.max(0, (px - w * 0.27) / (w * 0.18))) : () => 0.35
      land(fine, x0, y0, size, 1.5, (x, y, z, px) => 0.24 * Math.min(1, z * 1.6) * clear(px))
    }

    function globe() {
      turn = aim(lon, lat)
      // Air: a soft halo, stronger on the lit side.
      glow(cx - r * 0.05, cy - r * 0.06, r * 0.97, r * 1.24, [[0, 0.2], [0.14, 0.085], [0.45, 0.025], [1, 0]])
      g.beginPath(); g.arc(cx, cy, r * 1.32, 0, TAU); g.fill()

      const sea = g.createRadialGradient(cx - r * 0.42, cy - r * 0.48, r * 0.05, cx, cy, r)
      sea.addColorStop(0, '#2d2d2d'); sea.addColorStop(0.5, '#161616'); sea.addColorStop(1, '#080808')
      g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.fillStyle = sea; g.fill()

      g.beginPath(); GRID.forEach((l) => trace(l, cx, cy, r))
      g.strokeStyle = 'rgba(255,255,255,.085)'; g.lineWidth = 0.8; g.stroke()
      land(dots, cx, cy, r, r * 0.0056, (x, y, z) => 0.13 + 0.62 * Math.max(0, -0.55 * x + 0.5 * y + 0.6 * z) ** 1.8)

      // The rim catches the light.
      const rim = g.createLinearGradient(cx - r, cy - r, cx + r * 0.7, cy + r)
      rim.addColorStop(0, 'rgba(255,255,255,.85)'); rim.addColorStop(0.55, 'rgba(255,255,255,.2)'); rim.addColorStop(1, 'rgba(255,255,255,.07)')
      g.beginPath(); g.arc(cx, cy, r, 0, TAU); g.strokeStyle = rim; g.lineWidth = 1.2; g.stroke()

      for (const s of SUPPLY) {
        g.beginPath(); trace(s.line, cx, cy, r)
        g.strokeStyle = `rgba(255,255,255,${0.2 + 0.0035 * s.share})`; g.lineWidth = 0.6 + s.share * 0.011; g.stroke()
      }

      g.lineCap = g.lineJoin = 'round'
      g.beginPath(); trace(LINK, cx, cy, r)
      g.strokeStyle = 'rgba(255,255,255,.16)'; g.lineWidth = 8; g.stroke()
      g.strokeStyle = '#fff'; g.lineWidth = 2.4; g.stroke()

      g.font = '600 16px "Archivo Variable", sans-serif'
      g.textBaseline = 'middle'
      for (const place of PLACES) {
        const [x, y, z] = turn(...place.at)
        if (z < 0.05) continue
        const px = cx + x * r, py = cy - y * r, left = place.name === 'UAE'
        g.fillStyle = '#fff'; g.beginPath(); g.arc(px, py, 5, 0, TAU); g.fill()
        g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = 1.2; g.beginPath(); g.arc(px, py, 11, 0, TAU); g.stroke()
        g.textAlign = left ? 'right' : 'left'
        g.strokeStyle = 'rgba(8,8,8,.85)'; g.lineWidth = 5
        const tx = px + (left ? -18 : 18), ty = py + (left ? 2 : 6)
        g.strokeText(place.name, tx, ty); g.fillText(place.name, tx, ty)
      }
      g.textAlign = 'left'; g.lineCap = 'butt'
    }

    function draw() {
      if (!w || !r) return
      g.setTransform(ratio, 0, 0, ratio, 0, 0)
      g.clearRect(0, 0, w, h)
      backdrop()
      if (!quiet) globe()
    }

    function tick(now) {
      raf = requestAnimationFrame(tick)
      const dt = Math.min(0.05, (now - before) / 1000)
      before = now
      if (!seen || grab) return
      if (Math.abs(spin) > 0.4) { lon += spin * dt; spin *= Math.exp(-3 * dt) } // carries on a little after you let go
      else if (!over) { const was = Math.sin(clock); clock += dt * 0.16; lon += (Math.sin(clock) - was) * SWAY }
      else return
      draw()
    }

    const resize = () => {
      const all = canvas.getBoundingClientRect(), box = hold?.getBoundingClientRect()
      ratio = Math.min(devicePixelRatio || 1, 2)
      w = all.width; h = all.height
      if (box) { r = Math.min(box.width, box.height) * 0.43; cx = box.left - all.left + box.width / 2; cy = box.top - all.top + box.height / 2 }
      else { r = Math.min(w * 0.4, 320); cx = w / 2; cy = 150 }
      canvas.width = w * ratio; canvas.height = h * ratio
      draw()
    }
    const down = (e) => { if (e.button) return; grab = { x: e.clientX, y: e.clientY, t: e.timeStamp }; spin = 0; hold.setPointerCapture(e.pointerId) }
    const move = (e) => {
      if (!grab) return
      const by = -(e.clientX - grab.x) * (60 / r), dt = Math.max(1, e.timeStamp - grab.t) / 1000
      lon += by; spin = Math.max(-160, Math.min(160, spin * 0.6 + (by / dt) * 0.4))
      lat = Math.max(-75, Math.min(75, lat + (e.clientY - grab.y) * (60 / r)))
      grab = { x: e.clientX, y: e.clientY, t: e.timeStamp }
      draw()
    }
    const up = (e) => { if (!grab) return; if (calm || e.timeStamp - grab.t > 80) spin = 0; grab = null }
    const enter = (e) => { over = e.pointerType === 'mouse' }
    const leave = () => { over = false }
    const on = { pointerdown: down, pointermove: move, pointerup: up, pointercancel: up, pointerenter: enter, pointerleave: leave }
    for (const [k, f] of Object.entries(on)) hold?.addEventListener(k, f)

    const ro = new ResizeObserver(resize)
    ro.observe(canvas)
    if (hold) ro.observe(hold)
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting })
    io.observe(canvas)
    document.fonts?.ready.then(() => { if (!gone) draw() })
    loadWorld().then((world) => {
      if (gone) return
      const shapes = world.features.filter((f) => f.id !== ANTARCTICA)
      dots = landDots(shapes, 1.15); fine = landDots(shapes, 0.72)
      draw()
    }, (e) => console.info(e.message))
    if (!calm && !quiet) raf = requestAnimationFrame((t) => { before = t; tick(t) })

    return () => {
      gone = true; cancelAnimationFrame(raf); ro.disconnect(); io.disconnect()
      for (const [k, f] of Object.entries(on)) hold?.removeEventListener(k, f)
    }
  }, [quiet])

  if (quiet) return <canvas ref={sky} className="sky" aria-hidden="true" />
  return (
    <>
      <canvas ref={sky} className="sky" aria-hidden="true" />
      <div ref={spot} className="globe" role="img" aria-label="A globe showing the United Arab Emirates and Singapore joined by a curved line, with thinner lines from the countries that supply their food. Drag to turn it." />
      <p className="key">Thin lines: main food suppliers, 2023</p>
    </>
  )
}
