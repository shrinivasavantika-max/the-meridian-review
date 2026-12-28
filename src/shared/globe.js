// The 3D globe. Two looks share one engine:
//   'lines' - land is engraved out of meridian lines (home page)
//   'fill'  - land is shaded by supplier share, matching the flat map (Supply Signal)
import {
  BufferGeometry, CanvasTexture, CatmullRomCurve3, CircleGeometry, DataTexture, Float32BufferAttribute,
  Group, Line, LineBasicMaterial, LineSegments, Mesh, MeshBasicMaterial, NearestFilter, PerspectiveCamera,
  Raycaster, RedFormat, RingGeometry, Scene, ShaderMaterial, SphereGeometry, SRGBColorSpace,
  TubeGeometry, Vector2, Vector3, WebGLRenderer,
} from 'three'
import { geoEquirectangular, geoPath } from 'd3-geo'
import { LAND } from './geo.js'

const RAD = Math.PI / 180
export const toVec = ([lon, lat], r = 1) =>
  new Vector3(Math.cos(lat * RAD) * Math.sin(lon * RAD), Math.sin(lat * RAD), Math.cos(lat * RAD) * Math.cos(lon * RAD)).multiplyScalar(r)

const equirect = (w) => geoEquirectangular().scale(w / (2 * Math.PI)).translate([w / 2, w / 4]).precision(0.1)

/** Paints every country in its own flat colour so a lon/lat can be looked up in one read. */
function idRaster(features, w = 2160) {
  const c = document.createElement('canvas')
  c.width = w; c.height = w / 2
  const g = c.getContext('2d', { willReadFrequently: true })
  const path = geoPath(equirect(w), g)
  const code = new Map()
  features.forEach((f, i) => {
    // Spread out, so a blended edge pixel does not look like some other country.
    const r = 20 + ((i * 53) % 233), gr = 20 + ((i * 97) % 229), b = 20 + ((i * 151) % 227)
    code.set((r << 16) | (gr << 8) | b, i)
    g.fillStyle = `rgb(${r},${gr},${b})`
    g.beginPath(); path(f); g.fill()
  })
  const px = g.getImageData(0, 0, w, w / 2).data
  const at = (x, y) => {
    if (y < 0 || y >= w / 2) return -1
    const o = (y * w + ((x + w) % w)) * 4
    return px[o + 3] < 255 ? -1 : code.get((px[o] << 16) | (px[o + 1] << 8) | px[o + 2]) ?? -1
  }
  return (lon, lat, reach = 0) => {
    const x = Math.floor(((lon + 180) / 360) * w), y = Math.floor(((90 - lat) / 180) * (w / 2))
    let hit = at(x, y)
    for (let r = 1; hit < 0 && r <= reach; r++) for (const [dx, dy] of [[r, 0], [-r, 0], [0, r], [0, -r]]) { hit = at(x + dx, y + dy); if (hit >= 0) break }
    return hit
  }
}

const sphereShader = {
  vertexShader: `varying vec3 vN; varying vec3 vV; varying vec2 vUv;
    void main(){ vUv = uv; vec4 p = modelViewMatrix * vec4(position,1.); vN = normalize(normalMatrix*normal); vV = normalize(-p.xyz); gl_Position = projectionMatrix*p; }`,
}

export class Globe {
  constructor(canvas, world, { style = 'lines', maxRatio = 1.75 } = {}) {
    this.canvas = canvas
    this.features = world.features
    this.world = world
    this.style = style
    this.maxRatio = maxRatio
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' })
    this.scene = new Scene()
    this.camera = new PerspectiveCamera(26, 1, 0.1, 30)
    this.globe = new Group()
    this.arcs = new Group()
    this.marks = new Group()
    this.scene.add(this.globe)
    this.globe.add(this.arcs, this.marks)
    this.view = { lon: 0, lat: 12, x: 0, y: 0, scale: 1 }
    this.lookup = idRaster(this.features)
    this.ray = new Raycaster()
    this.unit = new Mesh(new SphereGeometry(1, 48, 32), new MeshBasicMaterial())
    this.ball()
    if (style === 'lines') this.engrave()
    this.dirty = true
    this.running = false
    this.tick = this.tick.bind(this)
  }

  ball() {
    const lines = this.style === 'lines'
    if (!lines) {
      this.paint = document.createElement('canvas')
      const w = Math.min(4096, this.renderer.capabilities.maxTextureSize)
      this.paint.width = w; this.paint.height = w / 2
      this.tex = new CanvasTexture(this.paint)
      this.tex.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy())
    }
    const m = new ShaderMaterial({
      ...sphereShader,
      uniforms: { uMap: { value: this.tex ?? null } },
      fragmentShader: `varying vec3 vN; varying vec3 vV; varying vec2 vUv; ${lines ? '' : 'uniform sampler2D uMap;'}
        void main(){ float f = clamp(dot(normalize(vN), normalize(vV)), 0., 1.);
          vec3 c = ${lines ? 'vec3(.032)' : 'texture2D(uMap, vUv).rgb * (.62 + .38 * smoothstep(0., .55, f))'};
          c += vec3(${lines ? '.13' : '.16'}) * pow(1. - f, ${lines ? '5.' : '4.'});
          gl_FragColor = vec4(c, 1.); }`,
    })
    const s = new Mesh(new SphereGeometry(0.997, 96, 64), m)
    s.rotation.y = -Math.PI / 2 // puts longitude 0 in the middle of the texture on +z
    this.globe.add(s)
  }

  engrave() {
    const pos = [], id = [], step = 0.72, dLat = 0.4
    const push = (lon, a, b, i) => {
      const p = toVec([lon, a]), q = toVec([lon, b])
      pos.push(p.x, p.y, p.z, q.x, q.y, q.z); id.push(i, i)
    }
    for (let lon = -180; lon < 180 - 1e-6; lon += step) {
      let from = null, was = -1
      for (let lat = -84; lat <= 84; lat += dLat) {
        const i = this.lookup(lon, lat)
        if (i !== was || (from !== null && lat - from > 3)) {
          if (was >= 0 && from !== null) push(lon, from, lat, was)
          from = i >= 0 ? lat : null; was = i
        }
      }
    }
    const g = new BufferGeometry()
    g.setAttribute('position', new Float32BufferAttribute(pos, 3))
    g.setAttribute('aId', new Float32BufferAttribute(id, 1))
    this.now = new Float32Array(256); this.goal = new Float32Array(256)
    this.table = new DataTexture(new Uint8Array(256), 256, 1, RedFormat)
    this.table.minFilter = this.table.magFilter = NearestFilter
    this.table.needsUpdate = true
    const mat = new ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uTable: { value: this.table }, uDim: { value: 1 } },
      vertexShader: `attribute float aId; uniform sampler2D uTable; varying float vI; varying float vF;
        void main(){ vI = texture2D(uTable, vec2((aId+.5)/256., .5)).r;
          vec4 p = modelViewMatrix*vec4(position,1.); vF = dot(normalize(normalMatrix*position), normalize(-p.xyz)); gl_Position = projectionMatrix*p; }`,
      fragmentShader: `varying float vI; varying float vF; uniform float uDim;
        void main(){ float a = smoothstep(.02,.5,vF); gl_FragColor = vec4(vec3(mix(.47, 1., vI)), a * mix(.8*uDim, 1., vI)); }`,
    })
    this.land = new LineSegments(g, mat)
    this.globe.add(this.land)

    // Every 15 degrees, one hour of the Earth's turn, a meridian crosses the oceans too.
    const grid = []
    for (let lon = -180; lon < 180; lon += 15) for (let lat = -88; lat < 88; lat += 2) for (const l of [lat, lat + 2]) { const v = toVec([lon, l], 0.999); grid.push(v.x, v.y, v.z) }
    const gg = new BufferGeometry()
    gg.setAttribute('position', new Float32BufferAttribute(grid, 3))
    this.globe.add(new LineSegments(gg, new LineBasicMaterial({ color: 0x4a4a4a, transparent: true, opacity: 0.5 })))

    // The meridian that faces you.
    const face = []
    for (let lat = -90; lat <= 90; lat += 1) { const v = toVec([0, lat], 1.002); face.push(v) }
    this.facing = new Line(new BufferGeometry().setFromPoints(face), new LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 }))
    this.globe.add(this.facing)
  }

  /** fillOf(iso) -> css colour. Only used by the 'fill' look. */
  colour(fillOf) {
    const w = this.paint.width, g = this.paint.getContext('2d'), path = geoPath(equirect(w), g)
    g.fillStyle = '#0c0c0c'; g.fillRect(0, 0, w, w / 2)
    for (const f of this.features) { g.beginPath(); path(f); g.fillStyle = fillOf(f.id) ?? LAND; g.fill() }
    g.beginPath(); path(this.world.borders); g.strokeStyle = '#080808'; g.lineWidth = w / 2600; g.stroke()
    this.tex.needsUpdate = true
    this.dirty = true
  }

  /** groups: [{ iso, at, suppliers: [{ key, at, share }], dashed }] */
  select(groups, { instant = false, glow } = {}) {
    for (const g of [this.arcs, this.marks]) { for (const o of g.children) { o.geometry.dispose(); o.material.dispose() } g.clear() }
    if (this.goal) this.goal.fill(0)
    this.born = instant ? -1e9 : performance.now()
    for (const { iso, at, suppliers, dashed } of groups) {
      this.light(iso, 1)
      suppliers.forEach((s, rank) => {
        this.light(s.key, 0.3 + 0.7 * Math.min(1, Math.sqrt(s.share / 45)))
        if (!(s.share > 0)) return
        this.arc(at, s.at, s.share, dashed, Math.min(rank, 14) * 45)
        this.dot(s.at, 0.0045 + Math.sqrt(s.share) * 0.0012, 0xffffff)
      })
      this.dot(at, 0.011, 0xffffff)
      this.ring(at, 0.024, 0.0275); this.ring(at, 0.04, 0.0425)
    }
    if (glow) this.light(glow, 1)
    this.settle = true
    this.dirty = true
  }

  /** Brighten a country's lines. One id can own several shapes. */
  light(iso, level) {
    if (this.goal) this.features.forEach((f, i) => { if (f.id === iso) this.goal[i] = Math.max(this.goal[i], level) })
  }

  arc(a, b, share, dashed, delay) {
    const p = toVec(a), q = toVec(b), angle = p.angleTo(q)
    const lift = 0.02 + 0.42 * (angle / Math.PI), n = Math.max(12, Math.ceil(angle * 40))
    const axis = new Vector3().crossVectors(p, q).normalize(), pts = []
    for (let i = 0; i <= n; i++) { const t = i / n; pts.push(p.clone().applyAxisAngle(axis, angle * t).multiplyScalar(1.003 + lift * 4 * t * (1 - t))) }
    const m = new Mesh(
      new TubeGeometry(new CatmullRomCurve3(pts), n * 2, 0.0013 + share * 0.00019, 7),
      new ShaderMaterial({
        transparent: true,
        uniforms: { uT: { value: 0 }, uDash: { value: dashed ? Math.max(8, Math.round(angle * 34)) : 0 }, uTone: { value: dashed ? 0.7 : 0.96 }, uAlpha: { value: share < 1 ? 0.55 : 0.95 } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
        fragmentShader: `varying vec2 vUv; uniform float uT,uDash,uTone,uAlpha;
          void main(){ if (vUv.x > uT) discard; if (uDash > 0. && fract(vUv.x*uDash) > .58) discard; gl_FragColor = vec4(vec3(uTone), uAlpha); }`,
      }),
    )
    m.userData.delay = delay
    this.arcs.add(m)
  }

  flat(geometry, at, r, material) {
    const m = new Mesh(geometry, material)
    m.position.copy(toVec(at, r)); m.lookAt(toVec(at, 2))
    this.marks.add(m)
  }
  dot(at, size, color) { this.flat(new CircleGeometry(size, 20), at, 1.0035, new MeshBasicMaterial({ color })) }
  ring(at, a, b) { this.flat(new RingGeometry(a, b, 48), at, 1.0036, new MeshBasicMaterial({ color: 0xffffff })) }

  resize(w, h) {
    this.w = w; this.h = h
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.maxRatio))
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.dirty = true
  }

  place() {
    const { lon, lat, x, y, scale } = this.view
    const half = Math.tan((this.camera.fov / 2) * RAD) * Math.min(1, this.w / this.h)
    this.camera.position.z = Math.hypot(1, 1 / half) * 1.06
    this.camera.zoom = scale
    this.camera.setViewOffset(this.w, this.h, -x * this.w, -y * this.h, this.w, this.h)
    this.camera.updateProjectionMatrix()
    this.globe.rotation.set(lat * RAD, -lon * RAD, 0, 'XYZ')
    if (this.facing) this.facing.rotation.y = lon * RAD
    this.globe.updateMatrixWorld(true)
    this.camera.updateMatrixWorld(true)
  }

  /** Where a lon/lat sits on screen, in px, and whether it is on the near side. */
  project(at, r = 1) {
    const v = this.globe.localToWorld(toVec(at, r))
    const near = v.dot(this.camera.position) > 1.02
    v.project(this.camera)
    return { x: ((v.x + 1) / 2) * this.w, y: ((1 - v.y) / 2) * this.h, near }
  }

  /** Country shape under a pixel, or null. */
  pick(px, py) {
    this.ray.setFromCamera(new Vector2((px / this.w) * 2 - 1, 1 - (py / this.h) * 2), this.camera)
    const hit = this.ray.intersectObject(this.unit)[0]
    if (!hit) return null
    const p = this.globe.worldToLocal(hit.point.clone()).normalize()
    const i = this.lookup(Math.atan2(p.x, p.z) / RAD, Math.asin(p.y) / RAD, 2)
    return i < 0 ? null : this.features[i]
  }

  tick(t) {
    if (!this.running) return
    this.raf = requestAnimationFrame(this.tick)
    this.onframe?.(t)
    if (this.settle) {
      let busy = false
      for (const m of this.arcs.children) {
        const k = Math.min(1, Math.max(0, (t - this.born - m.userData.delay) / 900))
        m.material.uniforms.uT.value = k >= 1 ? 1.01 : 1 - (1 - k) ** 3
        if (k < 1) busy = true
      }
      if (this.goal) {
        const d = this.table.image.data
        for (let i = 0; i < 256; i++) {
          const gap = this.goal[i] - this.now[i]
          this.now[i] += Math.abs(gap) < 0.004 || this.born < 0 ? gap : gap * 0.09
          if (Math.abs(gap) > 0.004) busy = true
          d[i] = this.now[i] * 255
        }
        this.table.needsUpdate = true
      }
      this.settle = busy
      this.dirty = true
    }
    if (!this.dirty || !this.w) return
    this.dirty = false
    this.place()
    this.renderer.render(this.scene, this.camera)
    this.ondraw?.()
  }

  start() { if (this.running) return; this.running = true; this.dirty = true; this.raf = requestAnimationFrame(this.tick) }
  stop() { this.running = false; cancelAnimationFrame(this.raf) }
  dispose() {
    this.stop()
    this.scene.traverse((o) => { o.geometry?.dispose(); o.material?.dispose?.() })
    this.unit.geometry.dispose(); this.unit.material.dispose()
    this.tex?.dispose(); this.table?.dispose()
    this.renderer.dispose()
  }
}
