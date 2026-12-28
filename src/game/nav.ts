/**
 * Layered nav grid (1 m cells, up to two walkable surfaces per cell) with A*.
 * Streets, stairs, terraces and planks are one graph; dropping off a roof is a
 * one-way edge, so officers really do run up the stairs after you.
 */
import { boxesNear } from './physics'
import { H, W } from './map'

export const NW = W, NH = H, NODES = NW * NH * 2
const hgt = new Float32Array(NODES)
const ok = new Uint8Array(NODES)
const ramp = new Int16Array(NODES)
/** Extra traversal cost per cell, written by street events and closed exits. */
export const extra = new Float32Array(NW * NH)
const R = 0.42

function build() {
  for (let z = 0; z < NH; z++) for (let x = 0; x < NW; x++) {
    const cx = x + 0.5, cz = z + 0.5, near = boxesNear(cx, cz), base = (z * NW + x) * 2
    const cands: [number, number][] = [[0, 0]]
    for (const b of near) if (b.walk) {
      const s = b.ramp ? 0 : 0.32
      if (cx >= b.x0 + s && cx < b.x1 - s + 1e-6 && cz >= b.z0 + s && cz < b.z1 - s + 1e-6) cands.push([b.y1, b.ramp ?? 0])
    }
    let n = 0
    for (const [h, rp] of cands) {
      if (n >= 2) break
      let free = true
      for (const b of near) {
        if (b.y0 >= h + 1.55 || b.y1 <= h + 0.5) continue
        if (rp && b.ramp === rp) continue
        if (cx + R > b.x0 && cx - R < b.x1 && cz + R > b.z0 && cz - R < b.z1) { free = false; break }
      }
      if (free) { hgt[base + n] = h; ramp[base + n] = rp; ok[base + n] = 1; n++ }
    }
  }
}
build()

const link = (a: number, b: number) => {
  // 0 = no, 1 = walk, 2 = drop
  const dh = hgt[b] - hgt[a]
  if (Math.abs(dh) <= 0.5 || (ramp[a] && ramp[a] === ramp[b] && Math.abs(dh) <= 1.05)) return 1
  return dh < -0.5 ? 2 : 0
}
const walkInto = (a: number, cell: number) => {
  for (let s = 0; s < 2; s++) if (ok[cell * 2 + s] && link(a, cell * 2 + s) === 1) return true
  return false
}

const DX = [1, -1, 0, 0, 1, 1, -1, -1], DZ = [0, 0, 1, -1, 1, -1, 1, -1]
function expand(n: number, f: (m: number, c: number) => void) {
  const cell = n >> 1, x = cell % NW, z = (cell / NW) | 0
  for (let d = 0; d < 8; d++) {
    const nx = x + DX[d], nz = z + DZ[d]
    if (nx < 0 || nz < 0 || nx >= NW || nz >= NH) continue
    const nc = nz * NW + nx
    if (d > 3 && (!walkInto(n, z * NW + nx) || !walkInto(n, nz * NW + x))) continue
    for (let s = 0; s < 2; s++) {
      const m = nc * 2 + s
      if (!ok[m]) continue
      const k = link(n, m)
      if (!k || (k === 2 && d > 3)) continue
      f(m, (d > 3 ? 1.4142 : 1) + (k === 2 ? 2.5 : 0) + extra[nc])
    }
  }
}

/** Nodes that can reach the street network and be reached from it. */
const reach = new Uint8Array(NODES)
;(() => {
  const start = (55 * NW + 65) * 2, q = [start]
  reach[start] = 1
  while (q.length) { const n = q.pop()!; expand(n, m => { if (!reach[m]) { reach[m] = 1; q.push(m) } }) }
})()

export function nodeNear(x: number, y: number, z: number, max = 6): number {
  const cx = Math.floor(x), cz = Math.floor(z)
  let best = -1, bd = 1e9
  for (let r = 0; r <= max; r++) {
    for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
      if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue
      const nx = cx + i, nz = cz + j
      if (nx < 0 || nz < 0 || nx >= NW || nz >= NH) continue
      for (let s = 0; s < 2; s++) {
        const n = (nz * NW + nx) * 2 + s
        if (!ok[n] || !reach[n]) continue
        const d = Math.hypot(nx + 0.5 - x, nz + 0.5 - z) + Math.abs(hgt[n] - y) * 2.5
        if (d < bd) { bd = d; best = n }
      }
    }
    if (best >= 0 && bd <= r) break
  }
  return best
}
export const nodePos = (n: number): P3 => { const c = n >> 1; return { x: (c % NW) + 0.5, y: hgt[n], z: ((c / NW) | 0) + 0.5 } }
export const isWalkable = (x: number, z: number) => {
  const c = Math.floor(z) * NW + Math.floor(x)
  return !!(ok[c * 2] && reach[c * 2] && hgt[c * 2] === 0)
}

export interface P3 { x: number; y: number; z: number }

/** Can an agent walk straight from a to b on one continuous surface? */
export function lineWalkable(ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean {
  const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.45)
  if (n === 0) return Math.abs(ay - by) < 0.6
  let h = ay, last = -1, lr = 0
  for (let i = 0; i <= n; i++) {
    const t = i / n, c = Math.floor(az + (bz - az) * t) * NW + Math.floor(ax + (bx - ax) * t)
    if (c === last) continue
    let found = false
    for (let s = 0; s < 2; s++) {
      const m = c * 2 + s
      if (ok[m] && (Math.abs(hgt[m] - h) <= 0.5 || (lr && ramp[m] === lr && Math.abs(hgt[m] - h) <= 1.05))) { h = hgt[m]; lr = ramp[m]; found = true; break }
    }
    if (!found) { if (last === -1) { last = c; continue } return false }
    if (extra[c] > 3) return false
    last = c
  }
  return Math.abs(h - by) < 0.6
}

const g = new Float32Array(NODES), from = new Int32Array(NODES), mark = new Int32Array(NODES), done = new Int32Array(NODES)
let run = 0
const heap: number[] = [], key: number[] = []
function hpush(n: number, k: number) {
  let i = heap.length
  heap.push(n); key.push(k)
  while (i > 0) { const p = (i - 1) >> 1; if (key[p] <= k) break; heap[i] = heap[p]; key[i] = key[p]; i = p }
  heap[i] = n; key[i] = k
}
function hpop(): number {
  const top = heap[0], n = heap.pop()!, k = key.pop()!, len = heap.length
  if (len) {
    let i = 0
    for (;;) {
      let c = i * 2 + 1
      if (c >= len) break
      if (c + 1 < len && key[c + 1] < key[c]) c++
      if (key[c] >= k) break
      heap[i] = heap[c]; key[i] = key[c]; i = c
    }
    heap[i] = n; key[i] = k
  }
  return top
}
export interface PathOpts { /** Agents to keep away from. */ avoid?: P3[]; avoidR?: number; dijkstra?: boolean }
export let lastCost = 0
/** A* with string pulling. Returns way-points excluding the start, or null. */
export function findPath(a: P3, b: P3, o: PathOpts = {}): P3[] | null {
  const s = nodeNear(a.x, a.y, a.z), e = nodeNear(b.x, b.y, b.z)
  if (s < 0 || e < 0) return null
  run++; heap.length = 0; key.length = 0
  const ex = (e >> 1) % NW, ez = ((e >> 1) / NW) | 0
  const hh = (n: number) => {
    if (o.dijkstra) return 0
    const c = n >> 1, dx = Math.abs((c % NW) - ex), dz = Math.abs(((c / NW) | 0) - ez)
    return dx + dz - 0.5858 * Math.min(dx, dz)
  }
  g[s] = 0; mark[s] = run; from[s] = -1; hpush(s, hh(s))
  const av = o.avoid, ar = o.avoidR ?? 10
  while (heap.length) {
    const n = hpop()
    if (done[n] === run) continue
    done[n] = run
    if (n === e) break
    expand(n, (m, c) => {
      if (av) for (const p of av) {
        const d = Math.hypot(((m >> 1) % NW) - p.x, (((m >> 1) / NW) | 0) - p.z)
        if (d < ar) c += (ar - d) * 1.6
      }
      const ng = g[n] + c
      if (mark[m] !== run || ng < g[m] - 1e-5) { g[m] = ng; mark[m] = run; from[m] = n; hpush(m, ng + hh(m)) }
    })
  }
  if (done[e] !== run) return null
  lastCost = g[e]
  const raw: P3[] = []
  for (let n = e; n !== -1; n = from[n]) raw.push(nodePos(n))
  raw.reverse()
  const out: P3[] = []
  let i = 0
  while (i < raw.length - 1) {
    let j = Math.min(raw.length - 1, i + 14)
    while (j > i + 1 && !lineWalkable(raw[i].x, raw[i].y, raw[i].z, raw[j].x, raw[j].y, raw[j].z)) j--
    out.push(raw[j]); i = j
  }
  if (!out.length) out.push(raw[raw.length - 1])
  return out
}
export function setExtra(x: number, z: number, r: number, v: number) {
  for (let j = Math.floor(z - r); j <= z + r; j++) for (let i = Math.floor(x - r); i <= x + r; i++)
    if (i >= 0 && j >= 0 && i < NW && j < NH && Math.hypot(i + 0.5 - x, j + 0.5 - z) <= r) extra[j * NW + i] = v
}
export const clearExtra = () => extra.fill(0)
