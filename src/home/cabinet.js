// A steel map cabinet. Each drawer is a project, and the sheets inside it are that project's pages.
// Plain three.js, no React: Cabinet.jsx tells it which drawer and sheet to show.
import {
  BoxGeometry, CanvasTexture, CapsuleGeometry, Color, DirectionalLight, DoubleSide, Euler, Group, MathUtils, Mesh, MeshBasicMaterial, MeshLambertMaterial, MeshStandardMaterial, PCFShadowMap,
  PerspectiveCamera, PlaneGeometry, PMREMGenerator, Quaternion, Raycaster, Scene, ShadowMaterial, SRGBColorSpace, Vector2, Vector3, WebGLRenderer,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { SHEET_H, SHEET_W, drawSheet } from './sheets.js'

const COLS = 2, MIN_ROWS = 5
const W = 2.5, H = 0.37, GAP = 0.03, DEPTH = 2.05, WALL = 0.07, PLINTH = 0.16
const PULL = 1.3, PAPER = [2.2, 2.2 * (SHEET_H / SHEET_W)]
const FOV = 24, YAW = -0.3, PITCH = 0.4
const HELD = (x, top) => new Vector3(x * 0.42 - 0.08, top + 1.04, 1.45) // where a lifted sheet is held up
const GROW = 1.3 // and how much nearer it feels

const { clamp, lerp, smootherstep, smoothstep } = MathUtils
const ease = (t) => smootherstep(t, 0, 1)
const toward = (v, to, step) => (v < to ? Math.min(to, v + step) : Math.max(to, v - step))
const mod = (n, m) => ((n % m) + m) % m

export const slotsFor = (projects) => COLS * Math.max(MIN_ROWS, Math.ceil((projects.length + 1) / COLS))

export class Cabinet {
  constructor(canvas, projects, { still = false, onHover = () => {}, onTap = () => {} } = {}) {
    this.canvas = canvas; this.projects = projects; this.still = still; this.onHover = onHover; this.onTap = onTap
    const r = (this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true }))
    r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.outputColorSpace = SRGBColorSpace
    r.shadowMap.enabled = true; r.shadowMap.type = PCFShadowMap
    this.scene = new Scene(); this.camera = new PerspectiveCamera(FOV, 1, 0.1, 60)
    const pm = new PMREMGenerator(r)
    this.scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture; this.scene.environmentIntensity = 0.55
    pm.dispose()

    this.count = slotsFor(projects); this.rows = this.count / COLS
    this.top = PLINTH + WALL * 2 + this.rows * (H + GAP)
    this.materials()
    this.shell(); this.lights()
    this.drawers = Array.from({ length: this.count }, (_, i) => this.drawer(i))
    this.sheets = projects.map((p, d) => p.tools.map((_, i) => this.sheet(p, d, i)))

    this.open = null; this.shown = 0; this.hover = null; this.intro = still ? 1 : 0; this.dive = 0; this.diving = null
    this.look = 0; this.sway = new Vector2(); this.swayTo = new Vector2()
    this.ray = new Raycaster(); this.live = false; this.size = { w: 1, h: 1, left: 0 }; this.far = 12; this.off = [0, 0]
    this.listen()
  }

  materials() {
    const m = (color, roughness, metalness) => new MeshStandardMaterial({ color, roughness, metalness })
    this.steel = m('#2c2c2c', 0.42, 0.35); this.inner = m('#141414', 0.9, 0); this.liner = m('#a9a9a9', 0.9, 0); this.metal = m('#d8d8d8', 0.28, 1)
  }

  add(parent, geometry, material, x, y, z) {
    const mesh = new Mesh(geometry, material)
    mesh.position.set(x, y, z); mesh.castShadow = mesh.receiveShadow = true
    parent.add(mesh)
    return mesh
  }

  slot(i) {
    const col = i % COLS, row = Math.floor(i / COLS)
    return { x: (col - (COLS - 1) / 2) * (W + WALL), y: PLINTH + WALL + (this.rows - 1 - row) * (H + GAP) + (H + GAP) / 2 }
  }

  shell() {
    const g = new Group(), full = COLS * W + (COLS + 1) * WALL, tall = this.top - PLINTH, z = -DEPTH / 2 - 0.03
    this.scene.add(g)
    this.add(g, new RoundedBoxGeometry(full + 0.06, WALL, DEPTH + 0.16, 3, 0.018), this.steel, 0, this.top - WALL / 2, z + 0.03)
    this.add(g, new BoxGeometry(full, WALL, DEPTH), this.steel, 0, PLINTH + WALL / 2, z)
    this.add(g, new BoxGeometry(full - 0.2, PLINTH, DEPTH - 0.2), this.inner, 0, PLINTH / 2, z)
    this.add(g, new BoxGeometry(full, tall, 0.04), this.inner, 0, PLINTH + tall / 2, -DEPTH - 0.05)
    for (let c = 0; c <= COLS; c++) this.add(g, new BoxGeometry(WALL, tall, DEPTH + 0.05), this.steel, (c - COLS / 2) * (W + WALL), PLINTH + tall / 2, z + 0.025)
    for (let r = 0; r <= this.rows; r++) this.add(g, new BoxGeometry(full - WALL, 0.026, DEPTH), this.inner, 0, PLINTH + WALL + r * (H + GAP), z + 0.02)
    const floor = new Mesh(new PlaneGeometry(40, 40), new ShadowMaterial({ opacity: 0.13 }))
    floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true
    this.scene.add(floor)
    // A soft dark patch where the cabinet meets the floor.
    const c = document.createElement('canvas'); c.width = 512; c.height = 256
    const x = c.getContext('2d'); x.filter = 'blur(22px)'; x.fillStyle = 'rgba(0,0,0,.62)'; x.fillRect(66, 58, 380, 140)
    const patch = new Mesh(new PlaneGeometry(full * 1.33, DEPTH * 1.8), new MeshBasicMaterial({ map: new CanvasTexture(c), transparent: true, depthWrite: false }))
    patch.rotation.x = -Math.PI / 2; patch.position.set(0, 0.004, z + 0.12); this.scene.add(patch)
  }

  lights() {
    const key = new DirectionalLight('#fff', 2.5)
    key.position.set(-3.4, 7.5, 5.2); key.target.position.set(0, 0.8, 0)
    key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 9; key.shadow.bias = -0.0004; key.shadow.normalBias = 0.012
    Object.assign(key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 1, far: 18 })
    this.scene.add(key, key.target)
  }

  drawer(i) {
    const { x, y } = this.slot(i), g = new Group(), name = this.projects[i]?.name, deep = DEPTH - 0.1
    g.position.set(x, y, 0); this.scene.add(g)
    const solid = [this.add(g, new RoundedBoxGeometry(W - 0.02, H, 0.055, 3, 0.012), this.steel, 0, 0, 0.028)]
    solid.push(this.add(g, new BoxGeometry(W - 0.12, 0.014, deep), this.liner, 0, -H / 2 + 0.035, -deep / 2))
    for (const s of [-1, 1]) this.add(g, new BoxGeometry(0.02, 0.22, deep), this.steel, s * (W / 2 - 0.07), -H / 2 + 0.14, -deep / 2)
    this.add(g, new BoxGeometry(W - 0.12, 0.22, 0.02), this.steel, 0, -H / 2 + 0.14, -deep)
    // Two bar handles and a brushed card holder.
    this.bar ??= new CapsuleGeometry(0.017, 0.36, 6, 14); this.post ??= new BoxGeometry(0.02, 0.02, 0.05)
    for (const s of [-1, 1]) {
      this.add(g, this.bar, this.metal, s * 0.87, -0.01, 0.105).rotation.z = Math.PI / 2
      for (const e of [-1, 1]) this.add(g, this.post, this.metal, s * 0.87 + e * 0.15, -0.01, 0.075)
    }
    const cw = 0.98, ch = 0.205
    for (const s of [-1, 1]) {
      this.add(g, new BoxGeometry(cw + 0.04, 0.016, 0.018), this.metal, 0, s * (ch / 2 + 0.006), 0.062)
      this.add(g, new BoxGeometry(0.016, ch + 0.02, 0.018), this.metal, s * (cw / 2 + 0.012), 0, 0.062)
    }
    // An empty drawer has an empty holder.
    const print = name && this.card(name)
    const card = new Mesh(new PlaneGeometry(cw, ch), print ? new MeshLambertMaterial({ map: print, emissiveMap: print, emissive: new Color('#fff'), emissiveIntensity: 0.12 }) : this.inner)
    card.position.z = 0.0585; card.receiveShadow = true; g.add(card)
    solid.forEach((m) => { m.userData = { drawer: i } }); card.userData = { drawer: i }
    return { g, y, x, t: 0, nudge: 0, hits: [...solid, card] }
  }

  card(name) {
    const c = document.createElement('canvas'), w = (c.width = 588), h = (c.height = 123), x = c.getContext('2d')
    x.fillStyle = '#f4f4f4'; x.fillRect(0, 0, w, h)
    x.fillStyle = '#0b0b0b'; x.textAlign = 'center'; x.textBaseline = 'middle'
    let size = 86
    do x.font = `560 ${size}px "Newsreader Variable", Georgia, serif`; while (x.measureText(name).width > w - 50 && (size -= 4) > 40)
    x.fillText(name, w / 2, h / 2 + 5)
    return this.texture(c)
  }

  texture(canvas) {
    const t = new CanvasTexture(canvas)
    t.colorSpace = SRGBColorSpace; t.anisotropy = this.renderer.capabilities.getMaxAnisotropy()
    return t
  }

  sheet(project, d, i) {
    const canvas = document.createElement('canvas')
    canvas.width = SHEET_W * 2; canvas.height = SHEET_H * 2
    const ctx = canvas.getContext('2d')
    ctx.scale(2, 2); drawSheet(ctx, project, i, null)
    const map = this.texture(canvas)
    // Part lit, part self-lit, so the print stays readable but still belongs in the room.
    const mesh = new Mesh(new PlaneGeometry(...PAPER, 1, 18), new MeshLambertMaterial({ map, emissiveMap: map, emissive: new Color('#fff'), emissiveIntensity: 0.62, color: '#8f8f8f', side: DoubleSide }))
    mesh.castShadow = true; mesh.userData = { drawer: d, sheet: i }
    this.scene.add(mesh)
    const n = project.tools.length
    // Each sheet lies a little crooked, so the ones below show at the edges.
    return { mesh, ctx, map, t: 0, bend: 0, order: n - 1 - i, dx: [0, -0.035, 0.04, -0.02][i % 4], dz: [0.02, -0.03, 0.05, 0][i % 4], turn: [0.012, -0.03, 0.026, -0.01][i % 4] }
  }

  /** Redraw the sheets that need the country shapes. */
  setWorld(world) {
    this.projects.forEach((p, d) => p.tools.forEach((_, i) => { const s = this.sheets[d][i]; drawSheet(s.ctx, p, i, world); s.map.needsUpdate = true }))
    this.wake()
  }

  /** `left` is how many pixels on the left are covered by the text panel. */
  resize(w, h, left) {
    this.size = { w, h, left }
    this.renderer.setSize(w, h, false)
    this.fit()
    this.wake()
  }

  show(open, sheet) { this.open = open; this.shown = sheet; this.wake() }
  /** Fly into the raised sheet, then call `then`. */
  enter(then) { this.diving = then; this.wake() }
  reset() { this.dive = 0; this.diving = null; this.wake() }

  wake() {
    if (this.live || this.size.w < 2) return // nothing to draw on until the first resize
    this.live = true; this.last = performance.now()
    requestAnimationFrame((t) => this.tick(t))
  }

  tick(now) {
    if (this.gone) return
    const dt = this.still ? 9 : Math.min(0.05, Math.max(0.001, (now - this.last) / 1000))
    this.last = now
    const moving = this.step(dt)
    this.renderer.render(this.scene, this.camera)
    if (moving) requestAnimationFrame((t) => this.tick(t))
    else this.live = false
  }

  step(dt) {
    let moving = false
    const go = (v, to, step) => { const n = toward(v, to, step); if (n !== v) moving = true; return n }
    this.intro = go(this.intro, 1, dt / 1.7)
    if (this.diving) {
      this.dive = go(this.dive, 1, dt / 0.6)
      if (this.dive === 1) { const then = this.diving; this.diving = null; then() }
    }
    const k = 1 - Math.exp(-dt * 5), at = this.open === null ? 0 : this.slot(this.open).x
    this.look += (at - this.look) * k; this.sway.lerp(this.swayTo, k)
    if (Math.abs(at - this.look) > 0.002 || this.sway.distanceTo(this.swayTo) > 0.002) moving = true
    this.aim()

    this.drawers.forEach((d, i) => {
      const paperIn = !this.sheets[i]?.some((s) => s.t > 0.25) // never shut a drawer on a sheet
      d.t = go(d.t, this.open === i && this.intro > 0.35 ? 1 : paperIn ? 0 : d.t, dt / 0.75)
      d.nudge = go(d.nudge, this.hover?.drawer === i && this.hover.sheet === undefined && this.open !== i ? 1 : 0, dt / 0.22)
      d.g.position.z = ease(d.t) * PULL + ease(d.nudge) * 0.1 * (1 - d.t)
    })

    this.sheets.forEach((set, d) => set.forEach((s, i) => {
      const up = this.open === d && this.shown === i && this.drawers[d].t > 0.55 && !this.sheets.flat().some((o) => o !== s && o.t > 0.5)
      s.t = go(s.t, up ? 1 : 0, dt / 0.8)
      this.place(s, this.drawers[d])
      s.mesh.visible = this.drawers[d].t > 0.01 || s.t > 0
    }))
    return moving
  }

  /** Finds the camera distance and offset that put the cabinet, an open drawer and a held sheet inside the free part of the page. */
  fit() {
    const { w, h, left } = this.size, cam = this.camera, half = (COLS * W + (COLS + 1) * WALL) / 2, pts = []
    for (const x of [-half, half]) { for (const y of [0, this.top]) pts.push([x, y, -DEPTH], [x, y, 0]); pts.push([x * 0.98, this.top - H, PULL]) }
    for (const c of [-1, 1]) for (const e of [-1, 1]) { const p = HELD((c * (W + WALL)) / 2, this.top); pts.push([p.x + (e * PAPER[0] * GROW) / 2, p.y + PAPER[1] * GROW * 0.5, p.z - 0.15]) }
    const box = left > 0 ? { x: left + 34, y: 22, w: w - left - 58, h: h - 48 } : { x: 14, y: 14, w: w - 28, h: h - 28 }
    this.far = 12; this.off = [0, 0]
    for (let n = 0; n < 8; n++) {
      this.view(YAW, PITCH, this.far, 0)
      const s = pts.map((p) => new Vector3(...p).project(cam)).map((p) => [((p.x + 1) / 2) * w + this.off[0], ((1 - p.y) / 2) * h + this.off[1]])
      const x0 = Math.min(...s.map((p) => p[0])), x1 = Math.max(...s.map((p) => p[0])), y0 = Math.min(...s.map((p) => p[1])), y1 = Math.max(...s.map((p) => p[1]))
      this.far *= Math.max((x1 - x0) / box.w, (y1 - y0) / box.h)
      this.off = [(x0 + x1) / 2 - (box.x + box.w / 2), (y0 + y1) / 2 - (box.y + box.h / 2)]
    }
  }

  aim() {
    const i = ease(this.intro)
    this.view(lerp(-0.7, YAW, i) + this.sway.x * 0.045, lerp(0.13, PITCH, i) + this.sway.y * 0.03, this.far * lerp(1.15, 1, i), this.look * 0.05)
  }

  view(yaw, pitch, far, x) {
    const { w, h } = this.size, cam = this.camera, target = new Vector3(x, this.top * 0.5 + 0.6, 0.25)
    cam.position.set(target.x + Math.sin(yaw) * Math.cos(pitch) * far, target.y + Math.sin(pitch) * far, target.z + Math.cos(yaw) * Math.cos(pitch) * far)
    cam.aspect = w / h
    cam.setViewOffset(w, h, ...this.off, w, h)
    cam.lookAt(target); cam.updateMatrixWorld()
  }

  /** From lying in the drawer (t = 0) to held up facing the viewer (t = 1), then filling the screen (dive). */
  place(s, d) {
    const t = s.t, rise = ease(clamp(t * 1.35, 0, 1)), out = ease(t), m = s.mesh
    const flat = new Vector3(d.x + s.dx, d.y - H / 2 + 0.05 + s.order * 0.012, d.g.position.z - DEPTH / 2 + 0.12 + s.dz)
    const held = HELD(d.x, this.top)
    m.position.set(lerp(flat.x, held.x, out), lerp(flat.y, held.y, rise), lerp(flat.z, held.z, out))
    m.scale.setScalar(lerp(1, GROW, out))
    const lying = new Quaternion().setFromEuler(new Euler(-Math.PI / 2, 0, s.turn))
    const facing = this.camera.quaternion.clone().multiply(new Quaternion().setFromEuler(new Euler(-0.1 + this.sway.y * 0.05, 0.13 + this.sway.x * 0.08, 0.012)))
    m.quaternion.slerpQuaternions(lying, facing, smoothstep(t, 0.12, 1))
    if (this.dive > 0 && t > 0.3) {
      const { w, h } = this.size, tan = Math.tan(MathUtils.degToRad(FOV / 2)), e = ease(this.dive)
      const near = Math.min(PAPER[1] / (2 * tan), PAPER[0] / (2 * tan * (w / h))) * GROW * 0.97, mid = new Vector3(0, 0, 0.5).unproject(this.camera).sub(this.camera.position)
      mid.multiplyScalar(near / mid.dot(this.camera.getWorldDirection(new Vector3())))
      m.position.lerp(mid.add(this.camera.position), e); m.quaternion.slerp(this.camera.quaternion, e)
    }
    // Paper flexes as it is lifted, and keeps a slight curl when held.
    const bend = Math.sin(Math.PI * t) * 0.2 + 0.035 * t * (1 - this.dive)
    if (Math.abs(bend - s.bend) > 1e-4) {
      const p = m.geometry.attributes.position
      for (let v = 0; v < p.count; v++) p.setZ(v, -bend * (1 - (p.getY(v) / (PAPER[1] / 2)) ** 2))
      p.needsUpdate = true; m.geometry.computeVertexNormals(); s.bend = bend
    }
  }

  pick(x, y) {
    const { w, h } = this.size
    this.ray.setFromCamera(new Vector2((x / w) * 2 - 1, 1 - (y / h) * 2), this.camera)
    const hits = [...this.drawers.flatMap((d) => d.hits), ...this.sheets.flat().filter((s) => s.mesh.visible).map((s) => s.mesh)]
    const hit = this.ray.intersectObjects(hits, false)[0]?.object.userData
    return hit ? { ...hit, raised: hit.sheet !== undefined && this.sheets[hit.drawer][hit.sheet].t > 0.5 } : null
  }

  listen() {
    const spot = (e) => { const r = this.canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top } }
    const over = (hit, p) => { this.hover = hit; this.canvas.style.cursor = hit ? 'pointer' : ''; this.onHover(hit, p); this.wake() }
    this.on = {
      pointermove: (e) => {
        if (e.pointerType === 'touch') return
        const p = spot(e)
        if (!this.still) this.swayTo.set((p.x / this.size.w) * 2 - 1, (p.y / this.size.h) * 2 - 1)
        over(this.pick(p.x, p.y), p)
      },
      pointerleave: () => over(null),
      click: (e) => { const p = spot(e), hit = this.pick(p.x, p.y); if (hit) this.onTap(hit) },
    }
    for (const [k, f] of Object.entries(this.on)) this.canvas.addEventListener(k, f)
  }

  dispose() {
    this.gone = true
    for (const [k, f] of Object.entries(this.on)) this.canvas.removeEventListener(k, f)
    this.scene.traverse((o) => { o.geometry?.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose() } })
    this.scene.environment.dispose(); this.renderer.dispose()
  }
}

/** The next sheet along, wrapping round. */
export const nextSheet = (project, i, by) => mod(i + by, project.tools.length)
