// A curved wall of steel drawers that together form a map of the world. Every column is 20 degrees of
// longitude, every row 10 of latitude, and each project is filed in the drawer at its own place on the map.
// Plain three.js, no React: Wall.jsx tells it which drawer and sheet to show.
import {
  ACESFilmicToneMapping, AdditiveBlending, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, CapsuleGeometry, CatmullRomCurve3, Color, DirectionalLight, DoubleSide, DynamicDrawUsage, Euler, Group,
  InstancedBufferAttribute, InstancedMesh, MathUtils, Matrix4, Mesh, MeshBasicMaterial, MeshLambertMaterial, MeshStandardMaterial, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, PointLight, Points,
  PointsMaterial, Quaternion, Raycaster, Scene, ShaderMaterial, Sphere, Sprite, SpriteMaterial, SRGBColorSpace, TubeGeometry, Vector2, Vector3, WebGLRenderer,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { geoEquirectangular, geoPath } from 'd3-geo'
import { SHEET_H, SHEET_W, drawSheet } from './sheets.js'
import { COLS, NORTH, ROWS, STEP, TALL, wrap } from './places.js'

const W = 2, H = 1, BEND = MathUtils.degToRad(7), R = W / BEND // one drawer is W by H, and the wall is an arc of radius R
const DEEP = 2.5, PULL = 1.85, AJAR = 0.3
const PAPER = [1.7, 1.7 * (SHEET_H / SHEET_W)], REST = 0.76, GROW = 1.3
const HELD = [0, 1.36, PULL - 0.62] // where a lifted sheet is held, measured from its drawer
const FAR = { yaw: 0, pitch: 0.015, far: 18, fov: 40, y: 0.15, z: 0 }
const NEAR = { yaw: -0.25, pitch: 0.33, far: 9, fov: 27, y: 0.8, z: 0.9 }

const { clamp, lerp, smootherstep, smoothstep } = MathUtils
const ease = (t) => smootherstep(t, 0, 1)
const toward = (v, to, step) => (v < to ? Math.min(to, v + step) : Math.max(to, v - step))
const colOf = (i) => i % COLS, rowOf = (i) => Math.floor(i / COLS)
const heightOf = (row) => (ROWS / 2 - row - 0.5) * H

export class Wall {
  /** `cells[i]` is the drawer that holds `projects[i]`. `routes[id]` are places joined to a project by lines. */
  constructor(canvas, projects, cells, { routes = {}, still = false, onHover = () => {}, onTap = () => {} } = {}) {
    Object.assign(this, { canvas, projects, cells, still, onHover, onTap })
    const r = (this.renderer = new WebGLRenderer({ canvas, antialias: true }))
    r.setPixelRatio(Math.min(devicePixelRatio, 2)); r.outputColorSpace = SRGBColorSpace; r.toneMapping = ACESFilmicToneMapping; r.toneMappingExposure = 1.15
    r.shadowMap.enabled = true; r.shadowMap.type = PCFShadowMap
    this.scene = new Scene(); this.scene.background = new Color('#050505'); this.camera = new PerspectiveCamera(FAR.fov, 1, 0.5, 80)
    this.studio()

    this.count = COLS * ROWS
    this.push = new Float32Array(this.count); this.slide = new Float32Array(this.count)
    this.materials(); this.build(); this.glow(); this.lights()
    this.cards = projects.map((p) => this.card(p.name))
    this.sheets = projects.map((p, d) => p.tools.map((_, i) => this.sheet(p, d, i)))
    this.routes = projects.map((p, d) => this.lines(cells[d], routes[p.id] ?? []))

    this.open = null; this.shown = 0; this.at = null; this.star = 0
    this.zoom = 0; this.intro = still ? 1 : 0; this.dive = 0; this.diving = null; this.time = 0
    this.turnTo = colOf(cells[0]); this.turn = this.turnTo - (still ? 0 : 2.4)
    this.hover = null; this.finger = null; this.sway = new Vector2(); this.swayTo = new Vector2(); this.lampAt = new Vector3(0, 1, 3)
    this.ray = new Raycaster(); this.live = false; this.size = { w: 1, h: 1, left: 0 }; this.near = { ...NEAR, ox: 0, oy: 0 }
    this.listen()
  }

  /** A dark room with a few strip lights, so the steel has something to reflect. */
  studio() {
    const s = new Scene(), pm = new PMREMGenerator(this.renderer); s.background = new Color(0.02, 0.02, 0.02)
    for (const [w, h, x, y, z, i] of [[1.5, 9, -6, 2, 4, 7], [12, 1.2, 0, 7, 2, 7], [1, 8, 7, 0, 3, 5], [8, 0.7, 0, -6, 4, 1.4], [3, 3, 2, 3, 8, 1.6]]) {
      const m = new Mesh(new PlaneGeometry(w, h), new MeshBasicMaterial({ color: new Color(i, i, i), side: DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); s.add(m)
    }
    this.scene.environment = pm.fromScene(s, 0.03).texture; this.scene.environmentIntensity = 0.62
    pm.dispose()
  }

  texture(canvas) {
    const t = new CanvasTexture(canvas)
    t.colorSpace = SRGBColorSpace; t.anisotropy = this.renderer.capabilities.getMaxAnisotropy()
    return t
  }

  materials() {
    const m = (color, roughness, metalness) => new MeshStandardMaterial({ color, roughness, metalness })
    this.tray = m('#6f6f6f', 0.62, 0.4); this.metal = m('#c9c9c9', 0.26, 1)
    this.skin = document.createElement('canvas'); this.skin.width = COLS * 320; this.skin.height = ROWS * 160
    this.paint(null)
    this.map = this.texture(this.skin)
    this.steel = new MeshStandardMaterial({ map: this.map, bumpMap: this.map, bumpScale: 1.6, roughness: 0.4, metalness: 0.5 })
    // Every front shows its own piece of the map.
    this.steel.onBeforeCompile = (s) => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 cell;')
        .replace('#include <uv_vertex>', `#include <uv_vertex>\nvec2 spot = (position.xy / vec2(${W.toFixed(1)}, ${H.toFixed(1)}) + 0.5 + cell) / vec2(${COLS.toFixed(1)}, ${ROWS.toFixed(1)});\nvMapUv = spot; vBumpMapUv = spot;`)
    }
  }

  /** The world, engraved with lines of longitude. */
  paint(world) {
    const c = this.skin.getContext('2d'), { width: w, height: h } = this.skin
    c.fillStyle = '#272727'; c.fillRect(0, 0, w, h)
    if (!world) return
    const path = geoPath(geoEquirectangular().scale(w / (2 * Math.PI)).translate([w / 2, (NORTH / TALL) * (h / ROWS)]), c)
    const land = () => { c.beginPath(); for (const f of world.features) path(f) }
    c.save(); land(); c.clip()
    c.fillStyle = '#999'; c.fillRect(0, 0, w, h)
    c.fillStyle = '#5e5e5e'; for (let x = 0; x < w; x += w / 360) c.fillRect(x, 0, w / 1080, h) // one line for every degree
    c.restore()
    c.lineJoin = 'round'
    c.strokeStyle = '#2b2b2b'; c.lineWidth = 3; c.beginPath(); path(world.borders); c.stroke()
    c.strokeStyle = '#d4d4d4'; c.lineWidth = 2; land(); c.stroke()
  }

  build() {
    const front = new RoundedBoxGeometry(W - 0.055, H - 0.055, 0.14, 3, 0.03).translate(0, 0, -0.07)
    const cell = new Float32Array(this.count * 2)
    for (let i = 0; i < this.count; i++) { cell[i * 2] = colOf(i); cell[i * 2 + 1] = ROWS - 1 - rowOf(i) }
    front.setAttribute('cell', new InstancedBufferAttribute(cell, 2))
    const box = (w, h, d, x, y, z) => new BoxGeometry(w, h, d).translate(x, y, z)
    const tray = mergeGeometries([box(W - 0.14, 0.03, DEEP, 0, -0.43, -DEEP / 2 - 0.1), ...[-1, 1].map((s) => box(0.03, 0.62, DEEP, s * (W / 2 - 0.08), -0.13, -DEEP / 2 - 0.1)), box(W - 0.14, 0.62, 0.03, 0, -0.13, -DEEP - 0.1)])
    const handle = mergeGeometries([new CapsuleGeometry(0.024, 0.44, 5, 12).rotateZ(Math.PI / 2).translate(0, -0.31, 0.11), ...[-1, 1].map((s) => box(0.03, 0.03, 0.11, s * 0.17, -0.31, 0.05))])
    this.parts = [[front, this.steel], [tray, this.tray], [handle, this.metal]].map(([g, m]) => {
      const mesh = new InstancedMesh(g, m, this.count)
      mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.boundingSphere = new Sphere(new Vector3(), 99)
      this.scene.add(mesh)
      return mesh
    })
    this.fronts = this.parts[0]
    this.where = this.fronts.instanceMatrix; this.where.setUsage(DynamicDrawUsage)
    this.parts.forEach((p) => { p.instanceMatrix = this.where })
    // No two plates of steel are quite the same shade.
    const tone = new Color()
    for (let i = 0; i < this.count; i++) this.fronts.setColorAt(i, tone.setScalar(0.86 + 0.28 * Math.abs(Math.sin(i * 127.1) * 43758.5 % 1)))
  }

  /** Light behind the drawers. It shows through the gaps, brightest along the open project's meridian. */
  glow() {
    const n = 120, span = COLS / 2 + 0.5, pos = [], uv = [], idx = [], z = 0.2
    for (let i = 0; i <= n; i++) {
      const c = lerp(-span, span, i / n), a = c * BEND
      for (const y of [-ROWS / 2 - 1, ROWS / 2 + 1]) { pos.push((R + z) * Math.sin(a), y, R - (R + z) * Math.cos(a)); uv.push(c, y) }
      if (i < n) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3)
    }
    const g = new BufferGeometry(); g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2)); g.setIndex(idx)
    this.back = new ShaderMaterial({
      side: DoubleSide, uniforms: { at: { value: 0 }, time: { value: 0 }, on: { value: 0 }, cell: { value: new Vector3() } },
      vertexShader: 'varying vec2 v; void main() { v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec2 v; uniform float at, time, on; uniform vec3 cell;
        void main() {
          float d = abs(v.x - at), line = exp(-d * d * 2.2) * (.8 + .2 * sin(v.y * .9 + time * 1.3)), spread = exp(-d * .42) * .2;
          vec2 q = abs(v - cell.xy); float inside = cell.z * smoothstep(.62, .3, max(q.x, q.y));
          gl_FragColor = vec4(vec3((line * 1.3 + spread + .012) * on + inside * .16), 1.);
          #include <colorspace_fragment>
        }`,
    })
    const m = new Mesh(g, this.back); m.frustumCulled = false; this.scene.add(m)
    // A soft round dot, used for haloes, dust and the lights that run along the routes.
    const c = document.createElement('canvas'); c.width = c.height = 128
    const x = c.getContext('2d'), f = x.createRadialGradient(64, 64, 0, 64, 64, 64)
    for (const [k, a] of [[0, 1], [0.16, 0.45], [0.5, 0.09], [1, 0]]) f.addColorStop(k, `rgba(255,255,255,${a})`)
    x.fillStyle = f; x.fillRect(0, 0, 128, 128); this.dot = new CanvasTexture(c)
    this.halo = this.spark(this.scene, 7, 0)
    const p = new Float32Array(480).map((_, i) => (Math.random() - 0.5) * [24, 13, 8][i % 3] + [0, 0, 6][i % 3]), d = new BufferGeometry(); d.setAttribute('position', new BufferAttribute(p, 3))
    this.dust = new Points(d, new PointsMaterial({ map: this.dot, size: 0.07, transparent: true, opacity: 0.45, depthWrite: false, blending: AdditiveBlending })); this.scene.add(this.dust)
  }

  spark(parent, size, opacity) {
    const s = new Sprite(new SpriteMaterial({ map: this.dot, blending: AdditiveBlending, transparent: true, opacity, depthWrite: false, toneMapped: false }))
    s.scale.setScalar(size); parent.add(s)
    return s
  }

  lights() {
    const key = (this.key = new DirectionalLight('#fff', 1.5))
    key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 5; key.shadow.bias = -0.0006; key.shadow.normalBias = 0.02
    this.hand = new PointLight('#fff', 30, 11, 1.5) // follows the pointer
    this.lamp = new PointLight('#fff', 24, 10, 1.5) // sits by the open project
    this.scene.add(key, key.target, this.hand, this.lamp)
  }

  /** A pale front with the project's name on it, so it stands out from the empty ones. */
  card(name) {
    const w = 1000, h = 470, c = document.createElement('canvas'); c.width = w; c.height = h
    const x = c.getContext('2d'), words = name.split(' ')
    x.fillStyle = '#f2f2f2'; x.fillRect(0, 0, w, h)
    let lines = [name]
    if (words.length > 1) { // two even lines
      const cut = words.map((_, i) => i).slice(1).sort((a, b) => Math.abs(words.slice(0, a).join(' ').length * 2 - name.length) - Math.abs(words.slice(0, b).join(' ').length * 2 - name.length))[0]
      lines = [words.slice(0, cut).join(' '), words.slice(cut).join(' ')]
    }
    x.fillStyle = '#0a0a0a'; x.textAlign = 'center'; x.textBaseline = 'middle'
    let size = 182
    do x.font = `500 ${size}px "Newsreader Variable", Georgia, serif`; while (Math.max(...lines.map((l) => x.measureText(l).width)) > w - 90 && (size -= 6) > 60)
    lines.forEach((l, i) => x.fillText(l, w / 2, 206 + (i - (lines.length - 1) / 2) * size * 0.8))
    const map = this.texture(c), m = new Mesh(new PlaneGeometry(W - 0.13, H - 0.13), new MeshLambertMaterial({ map, emissiveMap: map, emissive: '#fff', emissiveIntensity: 0.62, color: '#6e6e6e' }))
    m.matrixAutoUpdate = false; this.scene.add(m)
    return m
  }

  sheet(project, d, i) {
    const canvas = document.createElement('canvas'); canvas.width = SHEET_W * 2; canvas.height = SHEET_H * 2
    const ctx = canvas.getContext('2d'); ctx.scale(2, 2); drawSheet(ctx, project, i, null)
    const map = this.texture(canvas), g = new Group(), edge = new MeshBasicMaterial({ color: '#8d8d8d', side: DoubleSide })
    const face = new Mesh(new PlaneGeometry(...PAPER), new MeshBasicMaterial({ map, toneMapped: false, side: DoubleSide })), back = new Mesh(new PlaneGeometry(PAPER[0] + 0.03, PAPER[1] + 0.03), edge)
    back.position.z = -0.008; face.castShadow = true; face.userData = { project: d, sheet: i }
    g.add(face, back); this.scene.add(g)
    return { g, face, ctx, map, i, t: 0 }
  }

  /** The point `lift` in front of the wall, `c` columns from the middle and `y` up. */
  spot(c, y, lift = 0) { const a = c * BEND; return new Vector3((R - lift) * Math.sin(a), y, R - (R - lift) * Math.cos(a)) }

  /** Lines from a project's drawer to the places its data covers. */
  lines(cell, places) {
    const pivot = new Group(), y0 = heightOf(rowOf(cell)), beam = new MeshBasicMaterial({ color: '#fff', transparent: true, toneMapped: false }); pivot.position.z = R; this.scene.add(pivot)
    const runs = places.map(({ at: [lon, lat], weight }, n) => {
      const c = wrap((lon + 180) / STEP - colOf(cell) - 0.5), y = (ROWS / 2 - (NORTH - lat) / TALL) * H, dx = c * W, dy = y - y0
      const k = Math.min(1, 1 / Math.max(Math.abs(dx) / (W * 0.49), Math.abs(dy) / (H * 0.49), 1e-6)), far = Math.hypot(dx, dy) // the line stops at the drawer's edge
      const curve = new CatmullRomCurve3(Array.from({ length: 25 }, (_, i) => { const t = i / 24; return this.spot(lerp(c, c * k, t), lerp(y, y0 + dy * k, t) + Math.sin(Math.PI * t) * far * 0.09, Math.sin(Math.PI * t) * (0.45 + far * 0.13) + lerp(0.06, AJAR, t)).sub(new Vector3(0, 0, R)) }))
      pivot.add(new Mesh(new TubeGeometry(curve, 60, 0.009 + weight * 0.0005, 6), beam))
      return { curve, dot: this.spark(pivot, 0.3, 1), off: n * 0.37 }
    })
    return { pivot, beam, runs, col: colOf(cell), on: 0 }
  }

  /** Draw what needs the country shapes. */
  setWorld(world) {
    this.paint(world); this.map.needsUpdate = true
    this.projects.forEach((p, d) => p.tools.forEach((_, i) => { const s = this.sheets[d][i]; drawSheet(s.ctx, p, i, world); s.map.needsUpdate = true }))
    this.wake()
  }

  /** `left` is how many pixels on the left are covered by the text. */
  resize(w, h, left) {
    this.size = { w, h, left }
    this.renderer.setSize(w, h, false); this.fit(); this.wake()
  }

  show(open, sheet) { this.open = open; this.shown = sheet; const p = this.cells.indexOf(open); if (p >= 0) this.star = p; this.wake() }
  /** Fly into the raised sheet, then call `then`. A slow computer gets there on time too, without the whole flight. */
  enter(then) {
    if (this.diving) return
    const go = (this.diving = () => { if (this.diving !== go) return; this.diving = null; clearTimeout(this.late); then() })
    this.late = setTimeout(go, 900); this.wake()
  }
  reset() { clearTimeout(this.late); this.dive = 0; this.diving = null; this.wake() }

  wake() {
    if (this.live || this.size.w < 2) return // nothing to draw on until the first resize
    this.live = true; this.last = performance.now()
    requestAnimationFrame((t) => this.tick(t))
  }

  tick(now) {
    if (this.gone) return
    const dt = this.still ? 9 : Math.min(0.1, Math.max(0.001, (now - this.last) / 1000))
    this.last = now
    const moving = this.step(dt)
    this.renderer.render(this.scene, this.camera)
    if (moving || !this.still) requestAnimationFrame((t) => this.tick(t))
    else this.live = false
  }

  step(dt) {
    let moving = false
    const go = (v, to, step) => { const n = toward(v, to, step); if (n !== v) moving = true; return n }
    if (!this.still) this.time += dt
    this.intro = go(this.intro, 1, dt / 2)
    if (this.diving) {
      this.dive = go(this.dive, 1, dt / 0.6)
      if (this.dive === 1) this.diving()
    }

    // Leave one drawer before going to the next.
    const { open } = this, up = this.sheets.map((set) => set.some((s) => s.t > 0.25))
    if (open !== null && open !== this.at && this.zoom < 0.4 && !(this.slide[this.at] > 0.4)) { this.at = open; moving = true }
    if (open !== null && open === this.at) this.turnTo = this.turn + wrap(colOf(open) - this.turn)
    const here = open !== null && open === this.at && Math.abs(this.turnTo - this.turn) < 0.9 && this.intro > 0.5
    this.zoom = go(this.zoom, here ? 1 : 0, dt / 1.15)
    const k = 1 - Math.exp(-dt * 4.5), turning = this.turnTo - this.turn
    this.turn += turning * k; this.sway.lerp(this.swayTo, k)
    if (Math.abs(turning) > 0.002 || this.sway.distanceTo(this.swayTo) > 0.002) moving = true

    const e = ease(this.zoom), begin = ease(this.intro)
    this.aim(e, begin)
    const home = this.cells[this.star], line = wrap(colOf(home) - this.turn), finger = this.finger && this.spanOf(this.finger)
    for (let i = 0; i < this.count; i++) {
      const c = wrap(colOf(i) - this.turn), y = heightOf(rowOf(i)), p = this.cells.indexOf(i)
      this.slide[i] = go(this.slide[i], here && i === open && this.zoom > 0.3 ? 1 : p >= 0 && up[p] ? this.slide[i] : 0, dt / 0.85)
      // The wall swells towards the pointer, and a slow wave runs out from the lit meridian.
      let to = p >= 0 ? AJAR + 0.05 * Math.sin(this.time * 1.2 + i) : 0
      if (finger) to += Math.exp(-((c - finger.c) ** 2) * 1.5 - (y - finger.y) ** 2 * 0.75) * 0.5 * (1 - e)
      if (!this.still) to += Math.max(0, Math.sin(this.time * 0.9 - Math.hypot((c - line) * 1.5, y - heightOf(rowOf(home))) * 0.55)) ** 10 * 0.17 * (1 - e * 0.8)
      const gap = to - this.push[i]; this.push[i] += gap * (1 - Math.exp(-dt * 7)); if (Math.abs(gap) > 0.003) moving = true
      const rise = ease(clamp(this.intro * 2.1 - Math.abs(c - line) * 0.11 - Math.abs(y) * 0.02, 0, 1))
      this.put(i, c, y, this.push[i] * (1 - this.slide[i]) + ease(this.slide[i]) * PULL - (1 - rise) * 1.6)
    }
    this.where.needsUpdate = true
    this.cards.forEach((m, p) => { this.fronts.getMatrixAt(this.cells[p], m.matrix); m.matrix.multiply(new Matrix4().makeTranslation(0, 0, 0.01)); m.matrixWorldNeedsUpdate = true
      // A name behind the page's own text goes dark, so the two never clash.
      const x = ((new Vector3().setFromMatrixPosition(m.matrix).project(this.camera).x + 1) / 2) * this.size.w, seen = this.size.left ? smoothstep(x, this.size.left + 20, this.size.left + 110) : 1
      m.material.color.setScalar(0.156 * seen); m.material.emissiveIntensity = 0.62 * seen
    })

    this.sheets.forEach((set, p) => {
      const cell = this.cells[p], out = this.slide[cell]
      set.forEach((s) => {
        const lift = here && open === cell && this.shown === s.i && out > 0.6 && !this.sheets.flat().some((o) => o !== s && o.t > 0.45)
        s.t = go(s.t, lift ? 1 : 0, dt / 0.75)
        s.g.visible = out > 0.01 || s.t > 0
        if (s.g.visible) this.place(s, cell)
      })
    })

    // Light: along the meridian, by the project, and wherever the pointer is.
    const u = this.back.uniforms, yo = this.at === null ? 0 : heightOf(rowOf(this.at)), shut = 1 - e
    u.at.value = line; u.time.value = this.time; u.on.value = smoothstep(this.intro, 0.1, 0.7) * lerp(1, 0.3, e); u.cell.value.set(this.at === null ? 99 : wrap(colOf(this.at) - this.turn), yo, this.at === null ? 0 : this.slide[this.at])
    const star = this.spot(line, heightOf(rowOf(home)) + 0.9, 1.5)
    this.lamp.position.copy(star).lerp(this.spot(0, yo + 0.45, PULL * 0.45), e); this.lamp.intensity = lerp(9, 1.6, e) * begin
    this.halo.position.copy(this.spot(line, heightOf(rowOf(home)), -0.4)); this.halo.material.opacity = 0.5 * shut * begin
    const drift = this.finger ?? this.spot(line + 2.4 + Math.sin(this.time * 0.23) * 2, Math.sin(this.time * 0.31) * 3, 0)
    this.lampAt.lerp(new Vector3(drift.x, drift.y, drift.z + 2.8), 1 - Math.exp(-dt * 6)); this.hand.position.copy(this.lampAt); this.hand.intensity = lerp(22, 2.5, e) * begin
    const reach = lerp(15, 5, e), cam = this.key.shadow.camera
    this.key.target.position.set(0, yo * e, 0); this.key.position.set(-6, yo * e + 13, 15); this.key.intensity = lerp(1.5, 0.95, e) * begin; this.scene.environmentIntensity = lerp(0.62, 0.36, e)
    if (Math.abs(cam.right - reach) > 0.01) { Object.assign(cam, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 45 }); cam.updateProjectionMatrix() }
    this.routes.forEach((r, p) => {
      r.on = go(r.on, open === null && p === this.star && this.intro > 0.7 && this.zoom < 0.2 ? 1 : 0, dt / 0.7)
      r.pivot.visible = r.on > 0; r.pivot.rotation.y = -wrap(r.col - this.turn) * BEND; r.beam.opacity = r.on * 0.85
      if (r.on) r.runs.forEach((q) => { const t = this.still ? 0.5 : (this.time * 0.17 + q.off) % 1; q.curve.getPoint(t, q.dot.position); q.dot.material.opacity = Math.sin(t * Math.PI) * r.on })
    })
    this.dust.rotation.y = Math.sin(this.time * 0.05) * 0.12
    return moving
  }

  /** Writes one drawer's position: `c` columns from the middle, `y` up, `z` out of the wall. */
  put(i, c, y, z) {
    const a = c * BEND, s = Math.sin(a), k = Math.cos(a), m = this.where.array, o = i * 16
    m[o] = k; m[o + 1] = 0; m[o + 2] = s; m[o + 3] = 0; m[o + 4] = 0; m[o + 5] = 1; m[o + 6] = 0; m[o + 7] = 0
    m[o + 8] = -s; m[o + 9] = 0; m[o + 10] = k; m[o + 11] = 0; m[o + 12] = (R - z) * s; m[o + 13] = y; m[o + 14] = R - (R - z) * k; m[o + 15] = 1
  }

  spanOf(p) { return { c: Math.atan2(p.x, R - p.z) / BEND, y: p.y } }

  /** Finds the distance and offset that put an open drawer and its lifted sheet inside the free part of the page. */
  fit() {
    const { w, h, left } = this.size, cam = this.camera, pts = []
    for (const x of [-1, 1]) for (const y of [-0.5, 0.5]) pts.push([x, y, PULL], [(x * PAPER[0] * GROW) / 2, HELD[1] + y * PAPER[1] * GROW, HELD[2]])
    const box = left > 0 ? { x: left + 40, y: 26, w: w - left - 84, h: h - 54 } : { x: 16, y: 16, w: w - 32, h: h - 32 }
    const v = { ...NEAR, ox: 0, oy: 0 }
    for (let n = 0; n < 8; n++) {
      this.view({ ...v, ox: 0, oy: 0 })
      const s = pts.map((p) => new Vector3(...p).project(cam)).map((p) => [((p.x + 1) / 2) * w, ((1 - p.y) / 2) * h]), xs = s.map((p) => p[0]), ys = s.map((p) => p[1])
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
      v.far *= Math.max((x1 - x0) / box.w, (y1 - y0) / box.h)
      v.ox = (x0 + x1) / 2 - (box.x + box.w / 2); v.oy = (y0 + y1) / 2 - (box.y + box.h / 2)
    }
    this.near = v
  }

  aim(e, begin) {
    const a = { ...FAR, far: FAR.far * lerp(0.8, 1, begin), ox: -this.size.left / 2, oy: 0 }, b = this.near, y = this.at === null ? 0 : heightOf(rowOf(this.at)), v = {}
    for (const k of Object.keys(a)) v[k] = lerp(a[k], k === 'y' ? b.y + y : b[k], e)
    v.yaw += this.sway.x * lerp(0.07, 0.04, e); v.pitch += this.sway.y * lerp(0.035, 0.025, e)
    this.view(v)
  }

  view({ yaw, pitch, far, fov, y, z, ox, oy }) {
    const { w, h } = this.size, cam = this.camera
    cam.position.set(Math.sin(yaw) * Math.cos(pitch) * far, y + Math.sin(pitch) * far, z + Math.cos(yaw) * Math.cos(pitch) * far)
    cam.fov = fov; cam.aspect = w / h
    cam.setViewOffset(w, h, ox, oy, w, h)
    cam.lookAt(0, y, z); cam.updateMatrixWorld()
  }

  /** From standing in the drawer (t = 0) to held up facing the viewer (t = 1), then filling the screen (dive). */
  place(s, cell) {
    const t = s.t, rise = ease(clamp(t * 1.4, 0, 1)), out = ease(t), c = wrap(colOf(cell) - this.turn), y = heightOf(rowOf(cell)), m = s.g
    const slot = ease(this.slide[cell]) * PULL - 0.34 - s.i * 0.4
    const rest = this.spot(c, y - 0.41 + (PAPER[1] * REST) / 2, slot), held = this.spot(c, y + HELD[1], HELD[2])
    m.position.set(lerp(rest.x, held.x, out), lerp(rest.y, held.y, rise), lerp(rest.z, held.z, out)); m.scale.setScalar(lerp(REST, GROW, out))
    const leaning = new Quaternion().setFromEuler(new Euler(-0.2, -c * BEND, 0, 'YXZ'))
    const facing = this.camera.quaternion.clone().multiply(new Quaternion().setFromEuler(new Euler(-0.05 + this.sway.y * 0.05, 0.1 + this.sway.x * 0.09, 0)))
    m.quaternion.slerpQuaternions(leaning, facing, smoothstep(t, 0.12, 1))
    if (this.dive > 0 && t > 0.3) {
      const { w, h } = this.size, tan = Math.tan(MathUtils.degToRad(this.camera.fov / 2)), e = ease(this.dive)
      const near = Math.min(PAPER[1] / (2 * tan), PAPER[0] / (2 * tan * (w / h))) * GROW * 0.97, mid = new Vector3(0, 0, 0.5).unproject(this.camera).sub(this.camera.position)
      mid.multiplyScalar(near / mid.dot(this.camera.getWorldDirection(new Vector3())))
      m.position.lerp(mid.add(this.camera.position), e); m.quaternion.slerp(this.camera.quaternion, e)
    }
  }

  pick(x, y) {
    const { w, h } = this.size
    this.ray.setFromCamera(new Vector2((x / w) * 2 - 1, 1 - (y / h) * 2), this.camera)
    const hit = this.ray.intersectObjects([this.fronts, ...this.sheets.flat().filter((s) => s.g.visible).map((s) => s.face)], false)[0]
    if (!hit) return this.between()
    const d = hit.object.userData
    return d.sheet === undefined ? { cell: hit.instanceId, point: hit.point } : { ...d, raised: this.sheets[d.project][d.sheet].t > 0.5 }
  }

  /** The drawer behind a pointer that is over the gap between two, or over an open tray. */
  between() {
    const { origin: o, direction: d } = this.ray.ray, z = o.z - R, a = d.x * d.x + d.z * d.z, b = o.x * d.x + z * d.z, c = o.x * o.x + z * z - R * R, k = b * b - a * c
    if (k < 0) return null
    const point = o.clone().addScaledVector(d, (Math.sqrt(k) - b) / a), at = this.spanOf(point), row = Math.floor(ROWS / 2 - at.y / H)
    if (row < 0 || row >= ROWS || Math.abs(at.c) > COLS / 2) return null
    return { cell: row * COLS + ((Math.round(at.c + this.turn) % COLS) + COLS) % COLS, point }
  }

  listen() {
    const spot = (e) => { const r = this.canvas.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top } }
    const over = (hit, p) => { this.hover = hit; this.finger = hit?.point ?? null; this.canvas.style.cursor = hit ? 'pointer' : ''; this.onHover(hit, p); this.wake() }
    let from = null, dragged = false
    this.on = {
      pointerdown: (e) => { if (e.button === 0) { from = { x: e.clientX, turn: this.turnTo }; dragged = false } },
      pointermove: (e) => {
        const p = spot(e)
        // Dragging the closed wall turns it.
        if (from && this.open === null && (dragged || Math.abs(e.clientX - from.x) > 6)) {
          if (!dragged) { dragged = true; this.canvas.setPointerCapture(e.pointerId); over(null) }
          this.turnTo = from.turn - (e.clientX - from.x) / ((this.size.h * W) / (2 * Math.tan(MathUtils.degToRad(FAR.fov / 2)) * FAR.far)); this.canvas.style.cursor = 'grabbing'; this.wake()
          return
        }
        if (e.pointerType === 'touch') return
        if (!this.still) this.swayTo.set((p.x / this.size.w) * 2 - 1, (p.y / this.size.h) * 2 - 1)
        over(this.pick(p.x, p.y), p)
      },
      pointerup: () => { from = null; this.canvas.style.cursor = '' },
      pointercancel: () => { from = null },
      pointerleave: () => { if (!dragged || !from) over(null) },
      click: (e) => { if (dragged) { dragged = false; return } const p = spot(e), hit = this.pick(p.x, p.y); if (hit) this.onTap(hit) },
    }
    for (const [k, f] of Object.entries(this.on)) this.canvas.addEventListener(k, f)
  }

  dispose() {
    this.gone = true; clearTimeout(this.late)
    for (const [k, f] of Object.entries(this.on)) this.canvas.removeEventListener(k, f)
    this.scene.traverse((o) => { o.geometry?.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose() } })
    this.scene.environment.dispose(); this.renderer.dispose()
  }
}
