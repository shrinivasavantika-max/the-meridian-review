// Turning a globe: eased moves from code, dragging, hovering and clicking.
const SIZES = ['x', 'y', 'scale']

export function steer(globe, el, { onHover = () => {}, onTap = () => {}, ease = 0.16 } = {}) {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
  let aim = { ...globe.view }, grab = null

  globe.onframe = () => {
    const v = globe.view, turn = Math.abs(aim.lon - v.lon) + Math.abs(aim.lat - v.lat), size = SIZES.reduce((a, k) => a + Math.abs(aim[k] - v[k]), 0)
    if (!turn && !size) return
    if (calm || (turn < 0.04 && size < 0.0006)) globe.view = { ...aim }
    else { const t = grab ? 0.35 : ease; globe.view = Object.fromEntries(Object.keys(aim).map((k) => [k, v[k] + (aim[k] - v[k]) * t])) }
    globe.dirty = true
  }

  const spot = (e) => { const r = el.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width } }
  const down = (e) => { if (e.button) return; grab = { x: e.clientX, y: e.clientY, moved: 0, from: { ...aim } }; el.setPointerCapture(e.pointerId) }
  const move = (e) => {
    if (grab) {
      const dx = e.clientX - grab.x, dy = e.clientY - grab.y
      grab.moved = Math.max(grab.moved, Math.hypot(dx, dy))
      if (grab.moved < 4) return
      const per = 110 / (Math.min(globe.w, globe.h) * aim.scale)
      aim = { ...aim, lon: grab.from.lon - dx * per, lat: Math.max(-75, Math.min(75, grab.from.lat + dy * per)) }
      onHover(null)
    } else if (e.pointerType !== 'touch') {
      const p = spot(e)
      onHover(globe.pick(p.x, p.y), p)
    }
  }
  const up = (e) => {
    const g = grab
    grab = null
    if (g && g.moved < 4) { const p = spot(e); onTap(globe.pick(p.x, p.y)) }
  }
  const cancel = () => { grab = null }
  const leave = () => onHover(null)
  const on = { pointerdown: down, pointermove: move, pointerup: up, pointercancel: cancel, pointerleave: leave }
  for (const [k, f] of Object.entries(on)) el.addEventListener(k, f)

  return {
    get aim() { return aim },
    to(patch, now = false) {
      const next = { ...aim, ...patch }
      // Always turn the short way round.
      if ('lon' in patch) next.lon = aim.lon + ((((patch.lon - aim.lon + 180) % 360) + 360) % 360) - 180
      aim = next
      if (now) { globe.view = { ...aim }; globe.dirty = true }
    },
    destroy() { for (const [k, f] of Object.entries(on)) el.removeEventListener(k, f) },
  }
}

/** Keeps ordinary text pinned to places on the globe. Earlier labels win when two would overlap. */
export function placeLabels(globe, box) {
  const taken = []
  for (const el of box.children) {
    const p = globe.project(JSON.parse(el.dataset.at)), w = el.offsetWidth, h = el.offsetHeight, top = el.className ? p.y - 30 : p.y
    const clash = taken.some((o) => p.x < o.x + o.w && p.x + w > o.x && top < o.y + o.h && top + h > o.y)
    if (p.near && !clash) taken.push({ x: p.x, y: top, w, h })
    el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`
    el.style.opacity = p.near && !clash ? 1 : 0
  }
}
