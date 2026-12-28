import * as THREE from 'three'
import { BUILDINGS, CANOPIES, H, LAYOUT, PLANKS, PROPS, ROOF_H, STAIRS, W, cellAt, type Building, type Prop } from '../game/map'
import { Rng } from '../game/math'
import { Kit } from './kit'
import { posterUV, signUV } from './textures'

const WALLS = ['#19b5b0', '#ff7aa8', '#ffc23d', '#8fd14f', '#a98bf0', '#ff8a5c', '#5bb8f5', '#fff0c9', '#ff5d6c', '#f7a6d8', '#4fd1a5']
const TRIMS = ['#fff4d6', '#d6283b', '#1f3fae', '#0f766e', '#7a2bbd', '#ffd23f', '#ffffff']
const CLOTH = ['#ff3d7f', '#ffd23f', '#24c1b0', '#ff8a2b', '#7a4bd6', '#ffffff', '#3b82f6', '#d6283b', '#8fd14f']

/** Sign boards share one atlas texture, so they are a second, UV-mapped batch. */
export class Quads {
  pos: number[] = []; nor: number[] = []; uv: number[] = []; idx: number[] = []
  add(m: THREE.Matrix4, w: number, h: number, [u0, v0, u1, v1]: [number, number, number, number]) {
    const b = this.pos.length / 3, v = new THREE.Vector3(), n = new THREE.Vector3(0, 0, 1).transformDirection(m)
    for (const [x, y, u, t] of [[-0.5, -0.5, u0, v0], [0.5, -0.5, u1, v0], [0.5, 0.5, u1, v1], [-0.5, 0.5, u0, v1]]) { v.set(x * w, y * h, 0).applyMatrix4(m); this.pos.push(v.x, v.y, v.z); this.nor.push(n.x, n.y, n.z); this.uv.push(u, t) }
    this.idx.push(b, b + 1, b + 2, b, b + 2, b + 3)
  }
  geometry() {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2)); g.setIndex(this.idx)
    return g
  }
}
const at = (x: number, y: number, z: number, ry = 0, rz = 0) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, rz, 'YXZ')), new THREE.Vector3(1, 1, 1))

type Ctx = { k: Kit; glow: Kit; q: Quads; r: Rng }

function windowUnit({ k, glow, r }: Ctx, x: number, y: number, trim: string, lit: boolean) {
  k.box(x, y - 0.1, 0.04, 1.5, 1.6, 0.1, trim)
  if (lit) glow.box(x, y, 0.09, 1.26, 1.4, 0.03, '#ffcf70'); else k.box(x, y, 0.09, 1.26, 1.4, 0.03, '#2f4668')
  for (let i = -2; i <= 2; i++) k.box(x + i * 0.25, y, 0.13, 0.035, 1.4, 0.03, '#3a2b3f')
  k.box(x, y + 0.68, 0.13, 1.26, 0.04, 0.03, '#3a2b3f')
  k.box(x, y + 1.62, 0.32, 1.8, 0.1, 0.62, trim, 0, 0.16)
  if (r.chance(0.35)) { k.box(x, y - 0.28, 0.2, 1.3, 0.16, 0.3, '#a8501e'); for (let i = -2; i <= 2; i++) k.ball(x + i * 0.26, y - 0.02, 0.22, 0.15, r.pick(['#4f8f35', '#6fb648', '#ff5fa2', '#ffd23f'])) }
}
function balcony({ k, r }: Ctx, x: number, y: number, wall: string, trim: string) {
  k.box(x, y - 0.18, 0.5, 3.3, 0.16, 1.05, trim)
  k.box(x, y, 0.05, 1.1, 2.1, 0.1, '#7a3b22'); k.box(x, y + 0.02, 0.1, 0.9, 1.95, 0.05, '#a85a30')
  for (let i = 0; i <= 10; i++) k.box(x - 1.55 + i * 0.31, y, 0.96, 0.05, 0.85, 0.05, i % 2 ? trim : wall)
  k.box(x, y + 0.85, 0.96, 3.3, 0.09, 0.11, trim); for (const s of [-1.6, 1.6]) k.box(x + s, y + 0.4, 0.5, 0.05, 0.08, 1, trim)
  if (r.chance(0.7)) for (let i = 0; i < 4; i++) { const c = r.pick(CLOTH); k.box(x - 1.15 + i * 0.72, y + 0.12, 1.04, 0.5, 0.75, 0.03, c) }
  else k.box(x + 1.1, y, 0.5, 0.35, 0.35, 0.35, '#a8501e').ball(x + 1.1, y + 0.55, 0.5, 0.33, '#4f8f35')
}
function shop({ k, glow, q, r }: Ctx, x: number, m: THREE.Matrix4, sign: number, closed: boolean) {
  const c = r.pick(CLOTH), c2 = '#fff6dc'
  k.box(x, 0, 0.02, 4.1, 2.7, 0.1, '#3a2b3f')
  if (closed) for (let i = 0; i < 12; i++) k.box(x, 0.02 + i * 0.22, 0.09, 3.8, 0.17, 0.05, i % 2 ? '#8b98a8' : '#a4b1c0')
  else {
    glow.box(x, 0.9, 0.09, 3.7, 1.6, 0.02, '#ffb84d'); k.box(x, 0, 0.14, 3.9, 0.9, 0.2, r.pick(TRIMS))
    for (let s = 0; s < 2; s++) for (let i = 0; i < 9; i++) k.box(x - 1.6 + i * 0.4, 1 + s * 0.72, 0.13, 0.26, r.range(0.25, 0.5), 0.12, r.pick(CLOTH))
    k.box(x, 1.66, 0.15, 3.8, 0.05, 0.14, '#7a3b22')
  }
  for (let i = 0; i < 8; i++) k.box(x - 1.93 + i * 0.55, 2.62, 0.62, 0.55, 0.06, 1.35, i % 2 ? c : c2, 0, 0.32)
  for (let i = 0; i < 8; i++) k.put('flat', x - 1.93 + i * 0.55, 2.44, 1.26, 0.275, 0.22, 1, i % 2 ? c : c2)
  k.box(x, 3.0, 0.08, 4.2, 1.02, 0.12, '#3a2b3f')
  // Tell the camera about the awning.
  const a = new THREE.Vector3(x - 2.2, 0, 0).applyMatrix4(m), b = new THREE.Vector3(x + 2.2, 0, 1.4).applyMatrix4(m)
  CANOPIES.push({ x0: Math.min(a.x, b.x), x1: Math.max(a.x, b.x), z0: Math.min(a.z, b.z), z1: Math.max(a.z, b.z), y0: 2.15, y1: 3 })
  q.add(m.clone().multiply(at(x, 3.51, 0.16)), 4.05, 0.95, signUV(sign))
  for (let i = 0; i < 9; i++) glow.ball(x - 2 + i * 0.5, 4.1, 0.2, 0.06, ['#ffe14d', '#ff5fa2', '#6ff0ff'][i % 3])
}

let signNo = 0
const STALLS = CANOPIES.length
function house(b: Building, c: Ctx, n: number) {
  const { k, q, r, glow } = c, w = b.x1 - b.x0, d = b.z1 - b.z0, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2
  const wall = WALLS[(n * 7 + 3) % WALLS.length], trim = TRIMS[(n * 5 + 1) % TRIMS.length], base = new THREE.Color(wall).multiplyScalar(0.55).getHex()
  k.box(cx, 0, cz, w, b.h, d, wall); k.box(cx, 0, cz, w + 0.12, 0.7, d + 0.12, base)
  const floors = b.low ? 1 : Math.max(2, Math.floor(b.h / 3.3)), fh = b.low ? b.h : b.h / floors
  if (!b.low) { for (let f = 1; f < floors; f++) k.box(cx, f * fh - 0.09, cz, w + 0.2, 0.18, d + 0.2, trim); k.box(cx, b.h - 0.1, cz, w + 0.5, 0.25, d + 0.5, trim); for (const [x, z, a, e] of [[cx, b.z0, w, 0.18], [cx, b.z1, w, 0.18], [b.x0, cz, 0.18, d], [b.x1, cz, 0.18, d]]) k.box(x, b.h, z, a + 0.18, 0.75, e + 0.18, wall) }
  else for (const [x, z, a, e] of [[cx, b.z0, w, 0.14], [cx, b.z1, w, 0.14], [b.x0, cz, 0.14, d], [b.x1, cz, 0.14, d]]) k.box(x, b.h - 0.12, z, a + 0.14, 0.24, e + 0.14, trim)
  // Four facades in a local frame: x runs along the wall, z points out.
  const sides: [number, number, number, number, number, number][] = [[b.x0, b.z1, 0, w, 0, 1], [b.x1, b.z0, Math.PI, w, 0, -1], [b.x1, b.z1, Math.PI / 2, d, 1, 0], [b.x0, b.z0, -Math.PI / 2, d, -1, 0]]
  for (const [ox, oz, ry, len, nx, nz] of sides) {
    const ux = Math.cos(ry), uz = -Math.sin(ry), m = at(ox, 0, oz, ry)
    k.push(ox, 0, oz, ry); glow.push(ox, 0, oz, ry)
    for (let i = 0; i < Math.round(len / 5); i++) {
      const u = i * 5 + 2.5, wx = ox + ux * u + nx * 1.2, wz = oz + uz * u + nz * 1.2, ch = cellAt(wx, wz)
      if (wx < 0 || wz < 0 || wx > W || wz > H || /[A-Z#]/.test(ch)) continue
      const busy = ch === '=' || cellAt(wx + nx * 5, wz + nz * 5) === '=' || cellAt(wx + nx * 5, wz + nz * 5) === 'm' || ch === 'm' || /[1-4]/.test(ch)
      const stair = STAIRS.some(s => wx > s.x0 - 2.2 && wx < s.x1 + 2.2 && wz > s.z0 - 1.6 && wz < s.z1 + 1.6)
      if (!stair) {
        if (busy && !(b.border && r.chance(0.35))) shop(c, u, m, signNo++ % 24, r.chance(0.22))
        else {
          const kind = r.int(0, 3)
          if (kind === 0) { k.box(u - 0.9, 0, 0.03, 1.5, 2.6, 0.14, trim); k.box(u - 0.9, 0, 0.09, 1.2, 2.35, 0.12, r.pick(['#7a3b22', '#1f6f8b', '#8d1452', '#2f7d4f'])); k.ball(u - 0.5, 1.15, 0.18, 0.06, '#ffd23f'); k.box(u - 0.9, 0, 0.25, 1.7, 0.16, 0.45, '#b9a48c'); for (let t = 0; t < 7; t++) k.ball(u - 1.5 + t * 0.2, 2.62 - Math.sin((t / 6) * 3.14) * 0.12, 0.16, 0.08, t % 2 ? '#ff8a2b' : '#ffd23f'); windowUnit(c, u + 1.3, 1.1, trim, r.chance(0.5)) }
          else if (kind === 1) { windowUnit(c, u, 1.1, trim, r.chance(0.5)); q.add(m.clone().multiply(at(u - 1.7, 1.7, 0.08, 0, r.range(-0.08, 0.08))), 0.9, 0.9, posterUV(r.int(0, 11))) }
          else if (kind === 2) { for (let p = 0; p < 3; p++) q.add(m.clone().multiply(at(u - 1.3 + p * 1.25, 1.75 + r.range(-0.15, 0.15), 0.08 + p * 0.004, 0, r.range(-0.1, 0.1))), 1.1, 1.1, posterUV(r.int(0, 11))) }
          else { k.box(u + 1.8, 0, 0.1, 0.12, b.h, 0.12, '#7e8894'); k.box(u, 1.2, 0.18, 0.7, 0.9, 0.24, '#9aa5b1'); q.add(m.clone().multiply(at(u - 1.2, 1.7, 0.08)), 1.2, 1.2, posterUV(r.int(0, 11))) }
        }
      }
      if (!b.low) for (let f = 1; f < floors; f++) {
        const y = f * fh, t = r.next()
        if (y < 4.3 && busy) { windowUnit(c, u, Math.max(y + 1, 4.6), trim, r.chance(0.5)); continue }
        if (t < 0.34) balcony(c, u, y + 0.1, wall, trim)
        else if (t < 0.9) { windowUnit(c, u - (t < 0.6 ? 1.1 : 0), y + 0.95, trim, r.chance(0.45)); if (t < 0.6) windowUnit(c, u + 1.1, y + 0.95, trim, r.chance(0.3)) }
        else { k.box(u, y + 0.8, 0.3, 1.1, 0.75, 0.55, '#e8edf2'); k.put('cyl', u + 0.15, y + 1.17, 0.59, 0.26, 0.04, 0.26, '#5a6470', Math.PI / 2) }
      }
    }
    k.pop(); glow.pop()
  }
  // Rooftops
  const y = b.h
  if (b.low) {
    // Reachable terraces: flat clutter only, so nothing invisible blocks a rooftop run.
    k.box(cx, y - 0.02, cz, w - 0.5, 0.05, d - 0.5, '#e2b48a')
    for (let i = 0; i < 5; i++) k.box(b.x0 + 1.4 + i * 1.1, y + 0.01, b.z0 + 1, 0.9, 0.04, 1.3, CLOTH[(i + n) % CLOTH.length])
    for (const [sx, sz] of [[b.x0 + 0.5, b.z0 + 0.5], [b.x1 - 0.5, b.z1 - 0.5]]) { k.cyl(sx, y, sz, 0.24, 0.35, '#a8501e'); k.ball(sx, y + 0.55, sz, 0.32, '#4f8f35') }
    for (let i = 0; i < 7; i++) k.box(b.x1 - 3 + (i % 4) * 0.55, y + 0.02, b.z1 - 1.6 + Math.floor(i / 4) * 0.6, 0.42, 0.03, 0.42, '#d6283b')
  } else {
    const tx = b.x0 + r.range(1.4, 2), tz = b.z1 - r.range(1.4, 2)
    for (const [a, e] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) k.box(tx + a, y, tz + e, 0.12, 0.8, 0.12, '#8b98a8')
    const tank = r.pick(['#22262e', '#1f5fbf', '#f3f3f3']); k.cyl(tx, y + 0.8, tz, 0.85, 1.3, tank); k.put('half', tx, y + 2.1, tz, 0.85, 0.32, 0.85, tank); k.cyl(tx, y + 2.35, tz, 0.2, 0.15, '#444')
    if (r.chance(0.7)) { k.box(b.x1 - 2, y, b.z0 + 2, 2.4, 2.3, 2.4, new THREE.Color(wall).multiplyScalar(0.85).getHex()); k.box(b.x1 - 2, y + 2.3, b.z0 + 2, 2.8, 0.15, 2.8, trim) }
    const lx = b.x0 + 0.8, lz = b.z0 + 1.2, ll = Math.min(w - 5, 5)
    if (ll > 2) { k.box(lx, y, lz, 0.08, 1.8, 0.08, '#7a3b22'); k.box(lx + ll, y, lz, 0.08, 1.8, 0.08, '#7a3b22'); k.box(lx + ll / 2, y + 1.72, lz, ll, 0.03, 0.03, '#eee'); for (let i = 0; i < ll * 1.3; i++) k.box(lx + 0.5 + i * 0.72, y + 0.8 + r.range(0, 0.2), lz, 0.56, 0.9, 0.04, r.pick(CLOTH), 0, r.range(-0.15, 0.15)) }
    if (r.chance(0.6)) { k.box(cx, y, cz + 1, 0.08, 1, 0.08, '#888'); k.put('half', cx, y + 1.1, cz + 1, 0.6, 0.25, 0.6, '#e8edf2', 0.9) }
    for (const s of [0.2, 0.7]) if (r.chance(0.5)) { const x = b.x0 + w * s; k.box(x, y, b.z0 + 0.2, 0.05, 2.4, 0.05, '#666'); for (let i = 0; i < 4; i++) k.box(x, y + 1.6 + i * 0.2, b.z0 + 0.2, 0.9 - i * 0.15, 0.03, 0.03, '#999') }
  }
}

// ------------------------------------------------------------------ props & vehicles
export function autoModel(k: Kit, glow: Kit | null, v = 0) {
  const g = ['#138a4e', '#1f9e8f', '#1b6fc2', '#138a4e'][v % 4], y = '#ffd21f'
  k.box(0, 0.32, -0.1, 1.42, 0.7, 2.3, g); k.box(0, 0.98, -0.12, 1.4, 0.1, 2.2, '#111').put('box', 0, 0.75, 1.12, 1.05, 0.75, 0.4, g, -0.25)
  k.box(0, 1.62, -0.15, 1.5, 0.12, 2.35, y).put('box', 0, 1.36, 0.95, 1.36, 0.62, 0.06, '#9fd3ea', -0.32)
  for (const x of [-0.68, 0.68]) { k.box(x, 1, -1.2, 0.08, 0.66, 0.08, '#222'); k.box(x, 1, 0.72, 0.07, 0.66, 0.07, '#222'); k.box(x, 1.02, -0.85, 0.05, 0.62, 0.65, y) }
  k.box(0, 1.02, -1.26, 1.4, 0.62, 0.06, y); k.box(0, 0.85, -0.7, 1.15, 0.5, 0.35, '#7a1022'); k.box(0, 0.8, 0.25, 0.7, 0.32, 0.4, '#7a1022')
  for (const [x, z] of [[-0.62, -0.75], [0.62, -0.75], [0, 1.18]]) { k.put('cyl', x, 0.27, z, 0.27, 0.18, 0.27, '#1b1b22', 0, 0, Math.PI / 2); k.put('cyl', x, 0.27, z, 0.13, 0.2, 0.13, '#c9ced6', 0, 0, Math.PI / 2) }
  k.box(0, 0.42, 1.38, 0.5, 0.1, 0.36, g); (glow ?? k).ball(0, 0.92, 1.36, 0.15, '#fff3b0'); for (const x of [-0.55, 0.55]) (glow ?? k).box(x, 0.6, -1.27, 0.16, 0.1, 0.05, '#ff3344')
  for (let i = 0; i < 7; i++) k.ball(-0.6 + i * 0.2, 1.6 - Math.sin((i / 6) * 3.14) * 0.14, 1.16, 0.06, i % 2 ? '#ff8a2b' : '#ffd23f')
}
export function taxiModel(k: Kit, glow: Kit | null) {
  k.box(0, 0.35, 0, 1.7, 0.55, 4, '#16161c'); k.box(0, 0.88, -0.2, 1.5, 0.55, 2.1, '#8fc6de').box(0, 1.4, -0.2, 1.56, 0.12, 2.15, '#ffc81f')
  for (const x of [-0.72, 0.72]) for (const z of [-1.2, -0.2, 0.8]) k.box(x, 0.88, z, 0.08, 0.55, 0.1, '#ffc81f')
  for (const x of [-0.8, 0.8]) for (const z of [-1.25, 1.25]) { k.put('cyl', x, 0.33, z, 0.33, 0.2, 0.33, '#111', 0, 0, Math.PI / 2); k.put('cyl', x, 0.33, z, 0.17, 0.22, 0.17, '#c9ced6', 0, 0, Math.PI / 2) }
  k.box(0, 0.4, 2.02, 1.72, 0.14, 0.1, '#c9ced6').box(0, 0.4, -2.02, 1.72, 0.14, 0.1, '#c9ced6').box(0, 1.52, -0.2, 0.5, 0.18, 0.2, '#ffffff')
  for (const x of [-0.6, 0.6]) { (glow ?? k).ball(x, 0.68, 2, 0.14, '#fff3b0'); (glow ?? k).box(x, 0.62, -2.03, 0.25, 0.12, 0.05, '#ff3344') }
}
export function tempoModel(k: Kit, glow: Kit | null) {
  k.box(0, 0.4, 1.5, 1.8, 1.5, 1.2, '#d6283b').box(0, 1.15, 2.08, 1.5, 0.6, 0.08, '#9fd3ea').box(0, 0.5, -0.7, 1.9, 0.2, 3.2, '#7a3b22')
  for (const x of [-0.93, 0.93]) for (let i = 0; i < 3; i++) k.box(x, 0.7 + i * 0.35, -0.7, 0.08, 0.26, 3.2, ['#ffc400', '#1f3fae', '#0f9d58'][i])
  for (const [x, y, z, c] of [[-0.4, 0.7, -1.6, '#a8501e'], [0.4, 0.7, -0.4, '#2f7d4f'], [-0.3, 0.7, 0.2, '#ffd23f'], [0.3, 1.4, -1, '#24c1b0']] as const) k.box(x, y, z, 0.9, 0.8, 0.9, c, 0.3)
  for (const x of [-0.85, 0.85]) for (const z of [-1.5, 1.4]) k.put('cyl', x, 0.38, z, 0.38, 0.24, 0.38, '#111', 0, 0, Math.PI / 2)
  k.box(0, 0.35, 2.15, 1.85, 0.2, 0.12, '#ffc400'); for (const x of [-0.65, 0.65]) (glow ?? k).ball(x, 0.75, 2.12, 0.16, '#fff3b0')
}
/** Rolling DJ stage that follows the baraat. */
export function djModel(k: Kit, glow: Kit) {
  k.box(0, 0.5, 0, 2.2, 0.2, 2.4, '#4a1057'); for (const x of [-0.8, 0.8]) { k.box(x, 0.7, 0, 0.7, 1.7, 1.2, '#16161c'); for (const y of [1.05, 1.75]) { k.put('cyl', x, y, 0.62, 0.27, 0.06, 0.27, '#444', Math.PI / 2); glow.put('tor', x, y, 0.64, 0.27, 0.27, 0.14, y > 1.5 ? '#ff5fa2' : '#6ff0ff') } }
  k.box(0, 2.4, 0, 2.6, 0.12, 1.6, '#ff4f9a'); for (let i = 0; i < 12; i++) glow.ball(-1.25 + i * 0.227, 2.4, 0.84, 0.08, ['#ffe14d', '#ff5fa2', '#6ff0ff', '#7dffb2'][i % 4])
  for (const x of [-0.95, 0.95]) for (const z of [-0.8, 0.8]) k.put('cyl', x, 0.3, z, 0.3, 0.15, 0.3, '#111', 0, 0, Math.PI / 2)
}
function propModel(p: Prop, c: Ctx) {
  const { k, glow, q, r } = c, m = at(p.x, 0, p.z, p.rot)
  k.push(p.x, 0, p.z, p.rot); glow.push(p.x, 0, p.z, p.rot)
  switch (p.type) {
    case 'auto': autoModel(k, null, p.v); break
    case 'taxi': taxiModel(k, null); break
    case 'scooter': { const cc = ['#ff5d6c', '#24c1b0', '#f7f0dc', '#5b8def'][p.v % 4]; k.box(0, 0.35, -0.35, 0.36, 0.42, 0.75, cc); k.box(0, 0.3, 0.15, 0.32, 0.07, 0.5, '#333').put('box', 0, 0.62, 0.48, 0.42, 0.66, 0.08, cc, -0.2); k.box(0, 0.77, -0.33, 0.3, 0.12, 0.72, '#4a2418'); k.box(0, 1, 0.5, 0.66, 0.05, 0.05, '#c9ced6').box(0, 0.86, 0.52, 0.22, 0.2, 0.18, cc).ball(0, 0.96, 0.62, 0.08, '#fff3b0'); for (const z of [-0.52, 0.6]) k.put('cyl', 0, 0.22, z, 0.22, 0.12, 0.22, '#16161c', 0, 0, Math.PI / 2); break }
    case 'bicycle': for (const z of [-0.5, 0.5]) k.put('tor', 0, 0.33, z, 0.3, 0.3, 0.16, '#222', 0, Math.PI / 2); k.beam([0, 0.33, -0.5], [0, 0.8, -0.15], 0.03, '#d6283b').beam([0, 0.8, -0.15], [0, 0.75, 0.35], 0.03, '#d6283b').beam([0, 0.33, 0.5], [0, 0.95, 0.35], 0.03, '#d6283b').box(0, 0.8, -0.2, 0.16, 0.07, 0.26, '#222').box(0, 0.93, 0.34, 0.5, 0.04, 0.04, '#ccc'); break
    case 'thela': { k.box(0, 0.62, 0, 1.3, 0.12, 2.2, '#7a4a28'); for (const x of [-0.6, 0.6]) for (const z of [-0.7, 0.7]) k.put('tor', x, 0.32, z, 0.26, 0.26, 0.13, '#33251c', 0, Math.PI / 2); const cs = [['#ff8a2b', '#d6283b', '#8fd14f'], ['#ffd23f', '#ffe98a', '#8fd14f'], ['#d6283b', '#7a2bbd', '#4f8f35']][p.v % 3]; for (let i = 0; i < 24; i++) k.ball(-0.45 + (i % 4) * 0.3, 0.84 + (i > 15 ? 0.17 : 0), -0.85 + Math.floor((i % 16) / 4) * 0.55 + r.range(-0.08, 0.08), 0.16, cs[Math.floor(i / 8)]); k.cyl(0, 0.7, 0, 0.04, 1.8, '#ddd'); for (let i = 0; i < 8; i++) k.put('tri', Math.sin(i * 0.785) * 0.55, 2.42, Math.cos(i * 0.785) * 0.55, 0.62, 0.06, 0.62, i % 2 ? '#ff4f9a' : '#fff6dc', 0.38, i * 0.785); break }
    case 'tapri': { k.box(0, 0, 0.5, 3.3, 1, 0.75, '#0f766e').box(0, 1, 0.5, 3.4, 0.08, 0.85, '#f4d9a8'); k.box(0, 0, -0.9, 3.3, 2.4, 0.1, '#1a9c90'); for (const x of [-1.6, 1.6]) for (const z of [-0.9, 0.9]) k.box(x, 0, z, 0.1, 2.5, 0.1, '#7a3b22'); for (let i = 0; i < 8; i++) k.box(-1.6 + i * 0.457, 2.48, 0.05, 0.457, 0.08, 2.3, i % 2 ? '#d6283b' : '#ffd23f', 0, 0.09); k.cyl(-0.9, 1.08, 0.5, 0.26, 0.3, '#c9ced6').cyl(-0.9, 1.38, 0.5, 0.2, 0.1, '#8894a4').cyl(-0.2, 1.08, 0.5, 0.17, 0.42, '#d98a3a'); for (let i = 0; i < 8; i++) k.cyl(0.4 + (i % 4) * 0.18, 1.08, 0.38 + Math.floor(i / 4) * 0.2, 0.06, 0.14, '#c47a35'); for (let i = 0; i < 5; i++) k.cyl(-1.3 + i * 0.6, 1.5, -0.75, 0.15, 0.35, ['#ffd23f', '#d6283b', '#fff'][i % 3]); k.box(0, 1.44, -0.75, 3, 0.05, 0.35, '#7a3b22'); q.add(m.clone().multiply(at(0, 2.86, 1.14)), 2.9, 0.68, signUV(4)); k.box(0, 2.5, 1.08, 3, 0.74, 0.08, '#3a2b3f'); glow.ball(0, 2.2, 0.4, 0.12, '#ffe9a0'); break }
    case 'paan': { k.box(0, 0, 0, 2.2, 0.9, 1.6, '#1d7a3a').box(0, 0.9, 0.2, 2.3, 0.08, 1.3, '#ffd23f').box(0, 0.9, -0.72, 2.2, 1.7, 0.1, '#0b5c2a').box(0, 2.6, 0, 2.5, 0.12, 1.9, '#d6283b'); for (const x of [-1.05, 1.05]) k.box(x, 0.9, 0.7, 0.1, 1.7, 0.1, '#ffd23f'); for (let i = 0; i < 15; i++) k.box(-0.9 + (i % 5) * 0.44, 1.25 + Math.floor(i / 5) * 0.4, -0.62, 0.3, 0.26, 0.1, r.pick(CLOTH)); for (let i = 0; i < 9; i++) k.put('ball', -0.7 + (i % 5) * 0.33, 1.05, 0.35 + Math.floor(i / 5) * 0.28, 0.14, 0.05, 0.1, '#3c9a3f'); k.box(0, 2.7, 0.9, 2.3, 0.62, 0.08, '#3a2b3f'); q.add(m.clone().multiply(at(0, 3.01, 0.96)), 2.24, 0.56, signUV(5)); glow.box(0, 2.45, 0.6, 1.8, 0.06, 0.06, '#fff3b0'); break }
    case 'stall': { const cl = [['#ff4f9a', '#fff6dc'], ['#ffd23f', '#d6283b'], ['#24c1b0', '#fff6dc'], ['#ff8a2b', '#fff6dc'], ['#7a4bd6', '#ffd23f'], ['#3b82f6', '#fff6dc']][p.v % 6]; k.box(0, 0, 0, 2.6, 0.85, 1.6, '#8a5530').box(0, 0.85, 0, 2.7, 0.08, 1.7, cl[1]); for (let i = 0; i < 6; i++) k.box(-1.12 + i * 0.45, 0.35, 0.83, 0.45, 0.5, 0.03, i % 2 ? cl[0] : cl[1]); for (const x of [-1.25, 1.25]) for (const z of [-0.75, 0.75]) k.box(x, 0, z, 0.08, 2.5, 0.08, '#6b3a1e'); for (let i = 0; i < 7; i++) k.box(-1.35 + i * 0.45, 2.45, 0.1, 0.45, 0.07, 2.3, i % 2 ? cl[0] : cl[1], 0, 0.14); const good = p.v % 3; for (let i = 0; i < 18; i++) { const x = -1.05 + (i % 6) * 0.42, z = -0.45 + Math.floor(i / 6) * 0.45; if (good === 0) k.put('cone', x, 1.13, z, 0.18, 0.42, 0.18, ['#ff8a2b', '#d6283b', '#ffd23f', '#7a2bbd'][i % 4]); else if (good === 1) k.ball(x, 1.06, z, 0.17, ['#d6283b', '#8fd14f', '#ff8a2b'][Math.floor(i / 6)]); else k.box(x, 0.93, z, 0.32, r.range(0.1, 0.4), 0.3, r.pick(CLOTH)) } glow.ball(0, 2.2, 0.3, 0.1, '#ffe9a0'); break }
    case 'bin': { const g2 = ['#1f9e58', '#1b6fc2', '#ff8a2b'][p.v % 3]; k.box(0, 0.12, 0, 1.8, 0.95, 1.1, g2).box(0, 1.07, 0, 1.9, 0.1, 1.2, '#333').box(0, 0.4, 0.57, 1.5, 0.1, 0.05, '#fff'); k.put('box', 0, 1.3, -0.45, 1.85, 0.08, 1.1, g2, -1.15); for (const x of [-0.7, 0.7]) for (const z of [-0.4, 0.4]) k.cyl(x, 0, z, 0.1, 0.14, '#111'); for (let i = 0; i < 6; i++) k.ball(-0.6 + i * 0.25, 1.12, r.range(-0.2, 0.3), 0.17, r.pick(['#f3f3f3', '#8fd14f', '#a8501e', '#33a7e0'])); break }
    case 'carton': k.box(0, 0, 0, 1.05, 1.05, 1.05, '#c58a4e').box(0, 0.45, 0, 1.07, 0.14, 1.07, '#e8c58a').put('box', 0.4, 1.12, 0, 0.5, 0.04, 1, '#d79c5c', 0, 0, 0.6).put('box', -0.4, 1.12, 0, 0.5, 0.04, 1, '#d79c5c', 0, 0, -0.6); q.add(m.clone().multiply(at(0, 0.72, 0.545)), 0.8, 0.24, signUV(3)); k.box(-0.25, 0.7, 0.53, 0.02, 0.02, 0.02, '#111'); break
    case 'tank': { const t = p.x % 2 > 1 ? '#22262e' : '#1f5fbf'; k.cyl(0, 0, 0, 0.72, 0.14, '#8b98a8').cyl(0, 0.14, 0, 0.68, 1.2, t); for (const y of [0.4, 0.75, 1.1]) k.cyl(0, y, 0, 0.72, 0.07, t); k.put('half', 0, 1.34, 0, 0.68, 0.3, 0.68, t).cyl(0, 1.6, 0, 0.2, 0.12, '#ddd'); break }
    case 'hay': for (let i = 0; i < 14; i++) k.put('ball', r.range(-0.75, 0.75), r.range(0.25, 0.75), r.range(-0.5, 0.5), 0.45, 0.42, 0.42, i % 2 ? '#f0c14e' : '#dba638'); for (let i = 0; i < 16; i++) k.box(r.range(-0.9, 0.9), 0.3, r.range(-0.6, 0.6), 0.04, 0.8, 0.04, '#ffe08a', 0, r.range(-0.7, 0.7), r.range(-0.7, 0.7)); break
    case 'tree': { const t = r.range(0.9, 1.15); k.cyl(0, 0, 0, 0.32, 3 * t, '#7a4a30'); k.beam([0, 2.2, 0], [1, 3.6, 0.3], 0.14, '#7a4a30').beam([0, 2, 0], [-0.9, 3.4, -0.4], 0.14, '#7a4a30'); for (const [x, y, z, s] of [[0, 4.6, 0, 1.7], [1.3, 4, 0.4, 1.2], [-1.2, 3.9, -0.4, 1.25], [0.3, 4, 1.2, 1.1], [-0.2, 4.1, -1.3, 1.1], [0.2, 5.6, 0.1, 1.1]]) k.put('ico', x * t, y * t, z * t, s * t, s * 0.86 * t, s * t, r.pick(['#3f9142', '#57ab45', '#2f7d4f', '#6fbf4a']), r.range(0, 3), r.range(0, 3)); k.cyl(0, 0, 0, 0.9, 0.18, '#e8d3b0'); break }
    case 'bench': k.box(0, 0.4, 0, 1.8, 0.08, 0.5, '#a85a30').box(0, 0.55, -0.24, 1.8, 0.35, 0.06, '#a85a30'); for (const x of [-0.75, 0.75]) k.box(x, 0, 0, 0.1, 0.42, 0.45, '#444'); break
    case 'pole': { k.cyl(0, 0, 0, 0.13, 7.2, '#8a8f98'); k.box(0, 6.4, 0, 0.1, 0.1, 1.9, '#5d4a3a').box(0, 5.9, 0, 0.1, 0.1, 1.4, '#5d4a3a'); for (const z of [-0.8, 0, 0.8]) k.cyl(0, 6.5, z, 0.06, 0.18, '#dfe6ee'); k.box(0.12, 1.5, 0, 0.12, 0.5, 0.36, '#6b7480'); for (let i = 0; i < 5; i++) k.put('tor', 0, 5.2 + i * 0.12, 0.16, 0.22, 0.22, 0.05, '#1b1b22', 0, i); q.add(m.clone().multiply(at(0, 2.1, 0.15)), 0.62, 0.62, posterUV(r.int(0, 11))); break }
    case 'lamp': k.cyl(0, 0, 0, 0.1, 5, '#2d3b4e').cyl(0, 0, 0, 0.2, 0.4, '#2d3b4e'); k.beam([0, 4.9, 0], [0, 5.3, 0.9], 0.05, '#2d3b4e').box(0, 5.2, 1, 0.3, 0.12, 0.6, '#2d3b4e'); glow.box(0, 5.13, 1, 0.24, 0.08, 0.5, '#ffe9a0'); break
    case 'crates': k.box(-0.28, 0, 0, 0.55, 0.46, 0.85, '#d6283b').box(0.3, 0, 0, 0.55, 0.46, 0.85, '#1f6fc2').box(0, 0.47, 0, 0.55, 0.44, 0.85, '#ffc400', 0.2); for (let i = 0; i < 6; i++) k.cyl(-0.14 + (i % 3) * 0.14, 0.8, -0.2 + Math.floor(i / 3) * 0.35, 0.05, 0.22, '#3c8a4f'); break
    case 'sacks': for (const [x, y, z] of [[-0.3, 0.25, 0], [0.35, 0.25, 0.05], [0.02, 0.62, 0]]) k.put('ball', x, y, z, 0.36, 0.28, 0.42, '#d9b888').put('cone', x, y + 0.27, z + 0.32, 0.12, 0.2, 0.12, '#c49a62', 1.2); break
    case 'pots': for (const [x, z, s, cc] of [[-0.28, 0, 0.34, '#c2562b'], [0.3, 0.05, 0.28, '#d9702f'], [0, 0.25, 0.2, '#a8431e']] as const) k.ball(x, s, z, s, cc).cyl(x, s * 1.7, z, s * 0.5, s * 0.4, cc); break
    case 'pump': k.cyl(0, 0, 0, 0.12, 1.1, '#1f7a4a').put('box', 0.25, 1.05, 0, 0.7, 0.07, 0.07, '#1f7a4a', 0, 0, 0.5).box(0, 0.75, 0.22, 0.09, 0.09, 0.35, '#1f7a4a').box(0, 0, 0.3, 0.9, 0.06, 0.9, '#a8a090'); break
    case 'postbox': k.cyl(0, 0, 0, 0.27, 1.2, '#d6283b').put('half', 0, 1.2, 0, 0.32, 0.2, 0.32, '#d6283b').box(0, 0.95, 0.26, 0.3, 0.05, 0.05, '#111').cyl(0, 0, 0, 0.31, 0.15, '#111'); break
    case 'transformer': k.box(0, 0.5, 0, 1.4, 1.4, 1, '#7e8894'); for (let i = 0; i < 5; i++) k.box(-0.5 + i * 0.25, 0.6, 0.55, 0.08, 1.1, 0.14, '#66707c'); k.box(0, 0, 0, 1.6, 0.5, 1.2, '#b9a48c'); q.add(m.clone().multiply(at(0, 1.62, 0.65)), 1.3, 0.34, signUV(18)); break
    case 'slide': k.put('box', 0, 1.05, 0.35, 0.8, 0.06, 2.6, '#ffc400', 0.62).box(0, 0, -0.95, 0.9, 1.75, 0.08, '#d6283b').box(0, 1.75, -0.7, 0.9, 0.08, 0.6, '#d6283b'); for (const x of [-0.42, 0.42]) k.put('box', x, 1.15, 0.35, 0.05, 0.25, 2.6, '#1f6fc2', 0.62); break
    case 'swing': for (const x of [-1.5, 1.5]) k.beam([x, 0, -0.8], [x, 2.6, 0], 0.06, '#1f6fc2').beam([x, 0, 0.8], [x, 2.6, 0], 0.06, '#1f6fc2'); k.box(0, 2.56, 0, 3.1, 0.1, 0.1, '#d6283b'); for (const x of [-0.7, 0.7]) { k.box(x - 0.22, 0.5, 0, 0.03, 2.1, 0.03, '#555').box(x + 0.22, 0.5, 0, 0.03, 2.1, 0.03, '#555').box(x, 0.45, 0, 0.55, 0.06, 0.26, '#ffc400') } break
    case 'hedge': for (let i = 0; i < 9; i++) k.put('ico', -1.9 + i * 0.475, 0.42, r.range(-0.06, 0.06), 0.42, 0.42, 0.4, i % 2 ? '#3f9142' : '#57ab45', i); for (let i = 0; i < 6; i++) k.ball(-1.8 + i * 0.7, 0.72, r.range(-0.2, 0.3), 0.09, r.pick(['#ff5fa2', '#fff', '#ffd23f'])); break
    case 'khatiya': { for (const x of [-0.85, 0.85]) for (const z of [-0.55, 0.55]) k.cyl(x, 0, z, 0.06, 0.55, '#7a3b22'); for (const z of [-0.55, 0.55]) k.put('cyl6', 0, 0.45, z, 0.055, 1.8, 0.055, '#a85a30', 0, 0, Math.PI / 2); for (const x of [-0.85, 0.85]) k.put('cyl6', x, 0.45, 0, 0.055, 1.2, 0.055, '#a85a30', Math.PI / 2); k.put('ball', 0, 0.5, 0, 0.82, 0.12, 0.52, '#ff4f9a'); for (let i = 0; i < 5; i++) k.box(-0.56 + i * 0.28, 0.57, 0, 0.09, 0.03, 0.8, '#ffd23f'); for (const y of [0.9, 1.25, 1.6]) glow.put('cone4', 0, y, 0, 0.26 - (y - 0.9) * 0.12, 0.2, 0.26 - (y - 0.9) * 0.12, '#ff9ac8', 0, 0.785); break }
  }
  k.pop(); glow.pop()
}

export interface WorldGeo { chunks: THREE.BufferGeometry[]; glow: THREE.BufferGeometry; signs: THREE.BufferGeometry }
export function buildWorld(): WorldGeo {
  signNo = 0; CANOPIES.length = STALLS
  const r = new Rng(42), glow = new Kit(), q = new Quads(), n = 4, kits = Array.from({ length: n * n }, () => new Kit())
  const kit = (x: number, z: number) => kits[Math.min(n - 1, Math.max(0, Math.floor((z / H) * n))) * n + Math.min(n - 1, Math.max(0, Math.floor((x / W) * n)))]
  BUILDINGS.forEach((b, i) => house(b, { k: kit((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2), glow, q, r }, i))
  for (const p of PROPS) propModel(p, { k: kit(p.x, p.z), glow, q, r })
  for (const s of STAIRS) {
    const k = kit(s.x0, s.z0), N = 10, len = s.axis === 'z' ? s.z1 - s.z0 : s.x1 - s.x0
    for (let i = 0; i < N; i++) {
      const a = ((i + 0.5) * len) / N, top = ((s.dir === 1 ? i + 1 : N - i) * ROOF_H) / N, c = i % 2 ? '#ffb84d' : '#fff0c9'
      const x = s.axis === 'z' ? (s.x0 + s.x1) / 2 : s.x0 + a, z = s.axis === 'z' ? s.z0 + a : (s.z0 + s.z1) / 2, w = s.axis === 'z' ? s.x1 - s.x0 : len / N, d = s.axis === 'z' ? len / N : s.z1 - s.z0
      k.box(x, 0, z, w, top - 0.08, d, '#c2562b').box(x, top - 0.08, z, w + 0.04, 0.08, d + 0.02, c)
    }
  }
  for (const p of PLANKS) { const k = kit(p.x0, p.z0), x = p.x1 - p.x0 > p.z1 - p.z0; for (let i = 0; i < 4; i++) k.box(x ? (p.x0 + p.x1) / 2 : p.x0 + 0.2 + i * 0.4, p.y0, x ? p.z0 + 0.2 + i * 0.4 : (p.z0 + p.z1) / 2, x ? p.x1 - p.x0 : 0.36, 0.13, x ? 0.36 : p.z1 - p.z0, i % 2 ? '#a8683a' : '#c08050') }
  // Overhead cables with the traditional tangle.
  const poles = PROPS.filter(p => p.type === 'pole'), wire = (a: [number, number, number], b: [number, number, number], sag: number, k: Kit) => { let p = a; for (let i = 1; i <= 6; i++) { const t = i / 6, c: [number, number, number] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag, a[2] + (b[2] - a[2]) * t]; k.beam(p, c, 0.013, '#1b1420'); p = c } }
  for (let i = 0; i < poles.length - 1; i++) { const a = poles[i], b = poles[i + 1]; if (Math.hypot(a.x - b.x, a.z - b.z) > 34) continue; for (const o of [-0.8, 0, 0.8]) wire([a.x, 6.6, a.z + o], [b.x, 6.6, b.z + o], 0.5 + r.next() * 0.6, kit(a.x, a.z)) }
  for (const p of poles) for (let i = 0; i < 3; i++) { const b = BUILDINGS[r.int(0, BUILDINGS.length - 1)]; const x = Math.max(b.x0, Math.min(b.x1, p.x)), z = Math.max(b.z0, Math.min(b.z1, p.z)); if (Math.hypot(x - p.x, z - p.z) < 16) wire([p.x, 6.2, p.z], [x, Math.min(b.h, 6.4), z], 0.7, kit(p.x, p.z)) }
  // Festoon bulbs and paper bunting strung across the gullies.
  const fest: [number, number, number, number, number][] = [[20, 12, 25, 14, 5], [20, 18, 25, 16, 5.2], [40, 27, 45, 32, 4.6], [55, 14, 60, 10, 5.4], [75, 44, 70, 47, 5.2], [90, 44, 95, 46, 5], [105, 44, 110, 42, 5], [15, 63, 25, 66, 5], [55, 62, 60, 66, 5], [85, 64, 90, 66, 5], [105, 63, 110, 67, 5], [105, 80, 110, 82, 5], [85, 82, 90, 84, 5], [15, 82, 25, 78, 5], [75, 90, 70, 93, 5], [25, 75, 55, 80, 5.6], [25, 82, 55, 86, 5.8], [25, 94, 55, 89, 5.6], [40, 75, 34, 95, 5.8], [48, 75, 46, 95, 5.8], [60, 49, 70, 61, 6.2], [70, 49, 60, 61, 6.2]]
  fest.forEach(([x0, z0, x1, z1, y], f) => {
    const L = Math.hypot(x1 - x0, z1 - z0), N = Math.round(L / 0.62), k = kit(x0, z0)
    let p: [number, number, number] = [x0, y, z0]
    for (let i = 1; i <= N; i++) {
      const t = i / N, c: [number, number, number] = [x0 + (x1 - x0) * t, y - Math.sin(t * Math.PI) * L * 0.05, z0 + (z1 - z0) * t]
      k.beam(p, c, 0.015, '#1b1420'); p = c
      if (f % 2) glow.ball(c[0], c[1] - 0.1, c[2], 0.09, ['#ffe14d', '#ff5fa2', '#6ff0ff', '#7dffb2', '#ff8a2b'][i % 5])
      else k.put('cone4', c[0], c[1] - 0.22, c[2], 0.2, -0.38, 0.02, CLOTH[i % CLOTH.length], 0, Math.atan2(x1 - x0, z1 - z0) + Math.PI / 2)
    }
  })
  // Exit arches.
  const arch = (x: number, z: number, ry: number, w: number, sign: number) => { const k = kit(x, z); k.push(x, 0, z, ry); for (const s of [-1, 1]) for (let i = 0; i < 6; i++) k.box(s * w, i * 0.9, 0, 0.5, 0.9, 0.5, i % 2 ? '#fff6dc' : '#d6283b'); k.box(0, 5.2, 0, w * 2 + 1, 1.3, 0.35, '#0b6b3a'); k.pop(); for (const s of [0, Math.PI]) q.add(at(x, 5.85, z, ry + s).multiply(at(0, 0, 0.2)), Math.min(w * 2, 5.2), 1.15, signUV(sign)) }
  arch(107.5, 5.4, 0, 2.1, 25); arch(5.6, 55, Math.PI / 2, 4.6, 26); arch(124.4, 55, Math.PI / 2, 4.6, 26); arch(27.5, 109.6, 0, 2.1, 27); arch(65, 48.2, 0, 4.7, 24)
  // Skyline past the walls so rooftops never look out on nothing.
  for (let i = 0; i < 70; i++) { const a = (i / 70) * Math.PI * 2, d = r.range(100, 128), x = W / 2 + Math.cos(a) * d, z = H / 2 + Math.sin(a) * d * 0.94, h = r.range(9, 24); if (Math.abs(z - 55) < 9 && (x < 0 || x > W)) continue; const w = r.range(9, 17), c = r.pick(['#c98fb0', '#d9a08a', '#b58ac0', '#e0b08c', '#a98fc9']); kits[i % kits.length].box(x, 0, z, w, h, w, c, -a); for (let f = 0; f < 3; f++) if (r.chance(0.6)) glow.box(x - Math.cos(a) * (w / 2 + 0.05), h * (0.35 + f * 0.2), z - Math.sin(a) * (w / 2 + 0.05), 0.1, 0.9, 0.9, '#ffcf70', -a) }
  for (const s of [-1, 1]) { const x = s < 0 ? -30 : W + 30; kits[0].box(x, -0.12, 55, 64, 0.1, 10, '#5b5560').box(x + s * 34, 0, 55, 2, 12, 24, '#c98fb0'); for (const z of [49, 61]) for (let i = 0; i < 4; i++) kits[0].box(x - 24 + i * 15, 0, z + (z < 55 ? -4 : 4), 14, r.range(6, 11), 8, WALLS[(i * 3 + (s > 0 ? 1 : 0)) % WALLS.length]) }
  void LAYOUT
  return { chunks: kits.filter(k => !k.empty).map(k => k.geometry()), glow: glow.geometry(), signs: q.geometry() }
}

// ------------------------------------------------------------------ small models
const one = (f: (k: Kit) => void) => { const k = new Kit(); f(k); return k.geometry() }
/** Order matches LOOT_KINDS. */
export const lootGeos = () => [
  one(k => { k.cyl(0, 0, 0, 0.34, 0.36, '#dfe6ee').cyl(0, 0.36, 0, 0.36, 0.06, '#aeb8c4').put('half', 0, 0.42, 0, 0.32, 0.12, 0.32, '#dfe6ee').cyl(0, 0.52, 0, 0.05, 0.14, '#d6283b').box(0.48, 0.32, 0, 0.36, 0.08, 0.1, '#222') }),
  one(k => { k.box(0, 0, 0, 0.72, 0.22, 0.52, '#ff4f9a').box(0, 0.05, 0, 0.74, 0.06, 0.54, '#ffd23f'); for (let i = 0; i < 6; i++) k.ball(-0.22 + (i % 3) * 0.22, 0.3, -0.11 + Math.floor(i / 3) * 0.22, 0.12, '#ffa21f') }),
  one(k => { for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283; k.put('ball', Math.sin(a) * 0.3, 0.4 + Math.cos(a) * 0.3, 0, 0.075, 0.075, 0.075, '#ffc81f') } k.put('cyl', 0, 0.04, 0, 0.13, 0.05, 0.13, '#ffdf6b', Math.PI / 2) }),
  one(k => { k.box(0, 0.06, 0, 0.8, 0.62, 0.5, '#8a5530').box(-0.08, 0.14, 0.26, 0.54, 0.44, 0.03, '#79d7e8').ball(0.3, 0.5, 0.26, 0.05, '#ffd23f').ball(0.3, 0.36, 0.26, 0.05, '#ffd23f').beam([0, 0.68, 0], [0.25, 1, 0], 0.02, '#ccc').beam([0, 0.68, 0], [-0.25, 1, 0], 0.02, '#ccc') }),
  one(k => { k.cyl(0, 0, 0, 0.25, 0.44, '#d9702f').cyl(0, 0.44, 0, 0.2, 0.08, '#ffe9a8').cyl(0, 0.52, 0, 0.24, 0.1, '#1d7a3a').box(0, 0.12, 0.25, 0.3, 0.2, 0.03, '#fff') }),
  one(k => { k.cyl(0, 0.08, 0, 0.29, 0.58, '#d6283b').put('half', 0, 0.66, 0, 0.29, 0.16, 0.29, '#d6283b').cyl(0, 0, 0, 0.24, 0.08, '#a01525').cyl(0, 0.78, 0, 0.18, 0.12, '#8f1220') }),
  one(k => { for (const [x, r] of [[-0.16, 0.2], [0.18, -0.25]]) { k.put('box', x, 0.06, 0, 0.22, 0.07, 0.56, '#1f6fc2', 0, r).put('box', x, 0.14, 0.08, 0.24, 0.05, 0.1, '#ffd23f', 0, r) } }),
  one(k => { k.box(0, 0, 0, 0.34, 0.14, 0.34, '#5a2a14').cyl(0, 0.14, 0, 0.05, 0.16, '#ffc81f').put('half', 0, 0.56, 0, 0.24, -0.3, 0.24, '#ffc81f').cyl(0, 0.54, 0, 0.25, 0.04, '#ffdf6b').put('tor', 0.28, 0.46, 0, 0.1, 0.12, 0.08, '#ffc81f').put('tor', -0.28, 0.46, 0, 0.1, 0.12, 0.08, '#ffc81f') }),
]
export const coinGeo = () => one(k => k.put('cyl', 0, 0, 0, 0.24, 0.07, 0.24, '#ffc81f', Math.PI / 2).put('cyl', 0, 0, 0, 0.17, 0.09, 0.17, '#ffe98a', Math.PI / 2))
export const samosaGeo = () => one(k => k.put('cone4', 0, 0.26, 0, 0.32, 0.52, 0.32, '#e89a35', 0, 0.785).put('box', 0, 0.03, 0, 0.5, 0.06, 0.5, '#b86a1c'))
export const peelGeo = () => one(k => { for (let i = 0; i < 4; i++) k.push(0, 0.05, 0, i * 1.57).put('ball', 0, 0.03, 0.2, 0.09, 0.04, 0.24, '#ffd92e').pop(); k.cyl(0, 0.03, 0, 0.05, 0.16, '#8a6a1c') })
export const pigeonGeo = () => one(k => k.put('ball', 0, 0.14, 0, 0.09, 0.09, 0.17, '#9aa5bd').ball(0, 0.27, 0.13, 0.07, '#6b7a9a').put('cone', 0, 0.26, 0.22, 0.02, 0.07, 0.02, '#ff8a2b', Math.PI / 2).put('box', 0, 0.13, -0.2, 0.1, 0.02, 0.16, '#6b7a9a').put('box', 0.13, 0.17, 0, 0.2, 0.02, 0.16, '#b9c2d6').put('box', -0.13, 0.17, 0, 0.2, 0.02, 0.16, '#b9c2d6'))
export const barrierGeo = () => one(k => { for (const z of [0]) { for (let i = 0; i < 9; i++) k.box(-2.4 + i * 0.6, 0.85, z, 0.6, 0.3, 0.12, i % 2 ? '#ffd23f' : '#1a1a22').box(-2.4 + i * 0.6, 0.4, z, 0.6, 0.18, 0.1, i % 2 ? '#fff' : '#d6283b'); for (const x of [-2.4, 0, 2.4]) k.box(x, 0, z, 0.12, 1.2, 0.5, '#1f3fae') } })
export const stumpsGeo = () => one(k => { for (const x of [-0.14, 0, 0.14]) k.cyl(x, 0, 0, 0.03, 0.75, '#f0c14e'); k.box(0, 0.75, 0, 0.36, 0.05, 0.06, '#d6283b') })
export const kiteGeo = () => one(k => k.put('box', 0, 0, 0, 0.8, 0.8, 0.02, '#ff3d7f', 0, 0, 0.785).put('box', 0, 0, 0.012, 0.4, 0.4, 0.02, '#ffd23f', 0, 0, 0.785).put('box', 0, -0.75, 0, 0.06, 0.6, 0.02, '#24c1b0'))
export const vehicleGeos = () => { const f = (m: (k: Kit, g: Kit | null) => void) => { const k = new Kit(), g = new Kit(); m(k, g); return [k.geometry(), g.geometry()] as const }; return { auto: [0, 1, 2].map(v => f((k, g) => autoModel(k, g, v))), taxi: f(taxiModel), tempo: f(tempoModel), dj: f((k, g) => djModel(k, g!)) } }
