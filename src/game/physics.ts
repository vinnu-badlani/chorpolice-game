/**
 * Kinematic character physics against axis-aligned boxes in a spatial hash.
 * A full rigid-body engine would add ~2 MB of WASM for a world that is only boxes,
 * so collisions stay custom, deterministic and unit-testable.
 */
import { BOXES, CELL, COLS, ROWS, type Box } from './map'

export const GRAVITY = 21
export const STEP = 0.55
export const HEIGHT = 1.6

const hash: Box[][] = Array.from({ length: COLS * ROWS }, () => [])
for (const b of BOXES) {
  const c0 = Math.max(0, Math.floor((b.x0 - 0.6) / CELL)), c1 = Math.min(COLS - 1, Math.floor((b.x1 + 0.6) / CELL))
  const r0 = Math.max(0, Math.floor((b.z0 - 0.6) / CELL)), r1 = Math.min(ROWS - 1, Math.floor((b.z1 + 0.6) / CELL))
  for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) hash[r * COLS + c].push(b)
}
const EMPTY: Box[] = []
export function boxesNear(x: number, z: number): Box[] {
  const c = Math.floor(x / CELL), r = Math.floor(z / CELL)
  return c < 0 || r < 0 || c >= COLS || r >= ROWS ? EMPTY : hash[r * COLS + c]
}

export interface Body {
  x: number; y: number; z: number
  vx: number; vy: number; vz: number
  yaw: number; grounded: boolean; r: number
  /** Standing height. Smaller while crouching. */
  h: number
  /** Previous step, for render interpolation. */
  px: number; py: number; pz: number; pyaw: number
}
export const makeBody = (x: number, y: number, z: number, r = 0.38): Body =>
  ({ x, y, z, vx: 0, vy: 0, vz: 0, yaw: 0, grounded: true, r, h: HEIGHT, px: x, py: y, pz: z, pyaw: 0 })

function pushOut(b: Body, k: Box): boolean {
  if (b.y > k.y1 - STEP || b.y + b.h < k.y0) return false
  const nx = b.x < k.x0 ? k.x0 : b.x > k.x1 ? k.x1 : b.x
  const nz = b.z < k.z0 ? k.z0 : b.z > k.z1 ? k.z1 : b.z
  const dx = b.x - nx, dz = b.z - nz, d2 = dx * dx + dz * dz
  if (d2 >= b.r * b.r) return false
  if (d2 > 1e-8) {
    const d = Math.sqrt(d2), k2 = (b.r - d) / d
    b.x += dx * k2; b.z += dz * k2
  } else {
    // Centre is inside: leave through the nearest face.
    const l = b.x - k.x0, r = k.x1 - b.x, t = b.z - k.z0, f = k.z1 - b.z, m = Math.min(l, r, t, f)
    if (m === l) b.x = k.x0 - b.r
    else if (m === r) b.x = k.x1 + b.r
    else if (m === t) b.z = k.z0 - b.r
    else b.z = k.z1 + b.r
  }
  return true
}

/** Is there headroom to straighten up here? */
export function canStand(b: Body): boolean {
  for (const k of boxesNear(b.x, b.z))
    if (k.y0 > b.y + 0.5 && k.y0 < b.y + HEIGHT && b.x + b.r > k.x0 && b.x - b.r < k.x1 && b.z + b.r > k.z0 && b.z - b.r < k.z1) return false
  return true
}

/**
 * A low obstacle straight ahead with clear ground behind it. Returns the landing
 * point and the height to clear, or null. Only waist-high things qualify: nobody
 * vaults a house.
 */
export function findVault(b: Body, dx: number, dz: number): { x: number; z: number; top: number } | null {
  for (let d = 0.35; d <= 1.25; d += 0.15) {
    const x = b.x + dx * d, z = b.z + dz * d
    const k = boxesNear(x, z).find(q => !q.walk && q.y0 - b.y < 0.2 && q.y1 - b.y > 0.4 && q.y1 - b.y <= 1.35 && x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1)
    if (!k) continue
    for (let e = d + 0.15; e <= d + 2.9; e += 0.15) {
      const lx = b.x + dx * e, lz = b.z + dz * e
      if (lx > k.x0 - b.r && lx < k.x1 + b.r && lz > k.z0 - b.r && lz < k.z1 + b.r) continue
      const blocked = boxesNear(lx, lz).some(q => q.y1 > b.y + 0.2 && q.y0 < b.y + HEIGHT && lx > q.x0 - b.r && lx < q.x1 + b.r && lz > q.z0 - b.r && lz < q.z1 + b.r)
      return blocked ? null : { x: lx, z: lz, top: k.y1 }
    }
    return null
  }
  return null
}

/** Highest standable surface under a point, no higher than one step above the feet. */
export function groundAt(x: number, y: number, z: number, dyn: readonly Box[] = EMPTY, pad = 0.18): number {
  let g = 0
  const test = (k: Box) => {
    if (k.y1 <= y + STEP && k.y1 > g && x > k.x0 - pad && x < k.x1 + pad && z > k.z0 - pad && z < k.z1 + pad) g = k.y1
  }
  for (const k of boxesNear(x, z)) test(k)
  for (const k of dyn) test(k)
  return g
}

/** Returns true when a wall was touched this step. */
export function moveBody(b: Body, dt: number, dyn: readonly Box[] = EMPTY): boolean {
  let hit = false
  const speed = Math.hypot(b.vx, b.vz)
  const steps = Math.max(1, Math.ceil((speed * dt) / 0.25))
  const wasGrounded = b.grounded
  for (let i = 0; i < steps; i++) {
    b.x += (b.vx * dt) / steps
    b.z += (b.vz * dt) / steps
    for (let it = 0; it < 2; it++) {
      let any = false
      for (const k of boxesNear(b.x, b.z)) if (pushOut(b, k)) any = true
      for (const k of dyn) if (pushOut(b, k)) any = true
      if (!any) break
      hit = true
    }
  }
  b.vy -= GRAVITY * dt
  const g = groundAt(b.x, b.y, b.z, dyn)
  b.y += b.vy * dt
  if (b.y <= g || (wasGrounded && b.vy <= 0 && b.y - g < STEP)) {
    b.y = g; b.vy = 0; b.grounded = true
  } else {
    b.grounded = false
    // Bump the underside of planks.
    if (b.vy > 0) for (const k of boxesNear(b.x, b.z))
      if (k.y0 > 1 && b.x > k.x0 && b.x < k.x1 && b.z > k.z0 && b.z < k.z1 && b.y < k.y0 && b.y + b.h > k.y0) { b.y = k.y0 - b.h; b.vy = 0 }
  }
  return hit
}

export function segBox(ax: number, ay: number, az: number, dx: number, dy: number, dz: number, k: Box, grow: number): number {
  let t0 = 0, t1 = 1
  const slab = (p: number, d: number, lo: number, hi: number) => {
    if (Math.abs(d) < 1e-9) return p >= lo && p <= hi
    let a = (lo - p) / d, b = (hi - p) / d
    if (a > b) { const t = a; a = b; b = t }
    if (a > t0) t0 = a
    if (b < t1) t1 = b
    return t0 <= t1
  }
  if (!slab(ax, dx, k.x0 - grow, k.x1 + grow) || !slab(ay, dy, k.y0 - grow, k.y1 + grow) || !slab(az, dz, k.z0 - grow, k.z1 + grow)) return 1
  return t0
}
let stamp = 1
const seenBox = new Map<Box, number>()
/** Fraction (0-1) of the segment that is free. `sight` skips low and thin things. */
export function raycast(ax: number, ay: number, az: number, bx: number, by: number, bz: number, sight = false, grow = 0): number {
  const dx = bx - ax, dy = by - ay, dz = bz - az
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / (CELL * 0.5)))
  let best = 1
  stamp++
  for (let i = 0; i <= n; i++) {
    const t = i / n
    if (t - 1 / n > best) break
    for (const k of boxesNear(ax + dx * t, az + dz * t)) {
      if ((sight && k.see) || seenBox.get(k) === stamp) continue
      seenBox.set(k, stamp)
      // Starting inside the padding (hugging a wall) must not count as an instant hit.
      const g = grow && ax > k.x0 - grow && ax < k.x1 + grow && az > k.z0 - grow && az < k.z1 + grow && ay > k.y0 - grow && ay < k.y1 + grow ? 0 : grow
      const h = segBox(ax, ay, az, dx, dy, dz, k, g)
      if (h < best) best = h
    }
  }
  return best
}
