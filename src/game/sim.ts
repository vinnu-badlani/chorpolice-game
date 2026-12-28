import { LINES, type LineKey } from './lines'
import { BOUNCERS, CLIMBS, EXITS, HIDES, H, LOOT_KINDS, LOOT_SPOTS, PIGEONS, PROPS, WAYPOINTS, W, type Box, type Climb, type HideSpot } from './map'
import { Rng, clamp, damp, dampAngle, dist2, wrapAngle } from './math'
import { clearExtra, findPath, isWalkable, lineWalkable, nodeNear, nodePos, setExtra, type P3 } from './nav'
import { HEIGHT, canStand, findVault, makeBody, moveBody, raycast } from './physics'
import { emptyInput, type Agent, type Anim, type Bait, type Baraat, type Clue, type Coin, type Env, type EventKind, type Flock, type Fx, type Input, type LootItem, type Mode, type Npc, type NpcKind, type Officer, type Over, type Print, type Sfx, type Side, type Smoke, type Thief, type Vehicle } from './types'

export const STEP_DT = 1 / 60
export const RUN = 6.3, SPRINT = 9.2, JUMP = 7.6, BOUNCE = 13.9
export const QUOTA = 8
export const CD = { smoke: 6, samosa: 1.6, whistle: 11, radio: 16, block: 24, dive: 2.6 }
export const DUR = { radio: 5, block: 18 }
const MAX_OFFICERS = 7
const OFF = -400
export const CROUCH = 3.3
const LOW_H = 0.9
/** Street lamps matter at night: standing under one is as good as daylight. */
const LAMPS = PROPS.filter(p => p.type === 'lamp' || p.type === 'pole')

export interface SimOpts {
  side: Side; mode: Mode; seed: number
  /** 0 = first match, 1 = championship final. */
  level: number
  /** Let the AI play the human's character too (menu backdrop and balance tests). */
  auto?: boolean
  time?: number
  env?: Env
}
export interface Stats { dist: number; loot: number; value: number; coins: number; near: number; slips: number; hides: number; dances: number; dives: number; whistles: number; smokes: number; samosas: number; bounces: number; roof: number; catches: number; time: number; spotted: number; vaults: number; slides: number; climbs: number; combo: number; style: number }

let uid = 1
const agent = (x: number, y: number, z: number, r = 0.38): Agent => ({
  ...makeBody(x, y, z, r), id: uid++, anim: 'idle', animT: 0, act: null, actT: 0, stun: 0, speed: 0, stamina: 1, tired: false,
  path: [], goal: null, repath: 0, stuckT: 0, coyote: 0, jumpBuf: 0, airT: 0, boost: 1, crouch: false, crouchHeld: false, slideT: 0, move: null,
})

export class Sim {
  readonly side: Side; readonly mode: Mode; readonly level: number; readonly auto: boolean; readonly env: Env
  /** Style chain: near misses, vaults, slides and loot in quick succession. */
  combo = { n: 0, t: 0 }
  private heardCd = 0
  /** What the hunters know: where the thief was last seen or heard, and whether someone has eyes on them now. */
  lastKnown: { x: number; y: number; z: number; t: number; live: boolean } | null = null
  private knownCd = 0
  readonly rng: Rng
  t = 0
  timeLeft: number
  thief: Thief
  officers: Officer[] = []
  on: number
  npcs: Npc[] = []
  vehicles: Vehicle[] = []
  jam: Box[] = []; jamT = 0
  loot: LootItem[] = []; coins: Coin[] = []
  smokes: Smoke[] = []; baits: Bait[] = []; prints: Print[] = []; clues: Clue[] = []
  flocks: Flock[] = PIGEONS.map(([x, y, z]) => ({ x, y, z, t: 0 }))
  baraat: Baraat = { on: false, x: OFF, z: OFF, t: 0 }
  cricket = { x: 95, z: 23, t: 0, event: 0 }
  power = 0
  open = [false, false, false, false]
  blocked = [0, 0, 0, 0]
  exitsOpen = false
  /** The two exits that will open this round. */
  picks: number[]
  cd = { q: 0, f: 0, r: 0 }
  radio = { t: 0, x: 0, z: 0, next: 0 }
  arrest = 0
  checking: { spot: HideSpot; t: number } | null = null
  over: Over | null = null
  fx: Fx[] = []
  stats: Stats = { dist: 0, loot: 0, value: 0, coins: 0, near: 0, slips: 0, hides: 0, dances: 0, dives: 0, whistles: 0, smokes: 0, samosas: 0, bounces: 0, roof: 0, catches: 0, time: 0, spotted: 0, vaults: 0, slides: 0, climbs: 0, combo: 0, style: 0 }
  prompt = ''
  eventName: EventKind | null = null
  private nextEvent: number
  private bag: EventKind[] = []
  private dyn: Box[] = []
  private printD = 0
  private nearFlag = 0
  private respawn = 0
  private wave = 0
  private thiefNo = 0
  private lastTick = 99
  private idleInput = emptyInput()

  constructor(o: SimOpts) {
    uid = 1
    this.side = o.side; this.mode = o.mode; this.level = o.level; this.auto = !!o.auto; this.env = o.env ?? 'shaam'
    this.rng = new Rng(o.seed)
    clearExtra()
    const r = this.rng
    this.timeLeft = o.time ?? (o.mode === 'survival' || o.mode === 'practice' ? Infinity : o.mode === 'patrol' ? 150 : o.mode === 'challenge' ? 45 : 120)
    this.picks = r.shuffle([0, 1, 2, 3]).slice(0, 2)
    // Opposite sides of the main road make the most readable pair.
    if (this.picks.includes(1) && this.picks.includes(2)) this.picks[1] = r.pick([0, 3])
    const start = r.pick(this.side === 'chor' ? [[92, 105.6], [22.5, 22.5], [107.5, 70], [22.5, 94]] : [[65, 55], [57.6, 66], [73, 44]])
    this.on = o.mode === 'practice' ? 2 : o.mode === 'survival' ? 2 : this.side === 'police' ? 1 : 4 + (o.level > 0.7 ? 1 : 0)
    this.thief = this.makeThief(0, 0)
    if (this.side === 'chor') Object.assign(this.thief, { x: start[0], z: start[1], px: start[0], pz: start[1] })
    const far = (n: number, min: number, from: number[]) => {
      const list = r.shuffle(WAYPOINTS.filter(w => dist2(w[0], w[1], from[0], from[1]) > min))
      const out: [number, number][] = []
      for (const w of list) if (out.every(p => dist2(p[0], p[1], w[0], w[1]) > 24)) { out.push(w); if (out.length === n) break }
      while (out.length < n) out.push(r.pick(list))
      return out
    }
    const posts = far(MAX_OFFICERS, 42, start)
    for (let i = 0; i < MAX_OFFICERS; i++) {
      const [x, z] = this.side === 'police' && i === 0 ? start : i < this.on ? posts[i] : [OFF, OFF - i * 3]
      this.officers.push({ ...agent(x, 0, z), ai: this.side !== 'police' || this.auto, state: 'PATROL', stateT: 0, aware: 0, sees: false, last: null, sector: i, hear: 0, think: i * 0.03, chaseT: 0, puff: 0, spot: null, searches: 0, bait: 0, dive: 0, diveCd: 0, say: 0 })
    }
    if (this.side === 'police') { const p = r.pick(WAYPOINTS.filter(w => dist2(w[0], w[1], start[0], start[1]) > 48)); Object.assign(this.thief, { x: p[0], z: p[1], px: p[0], pz: p[1] }) }
    this.spawnLoot(); this.spawnCoins(); this.spawnNpcs()
    for (let i = 0; i < 4; i++) this.vehicles.push({ id: i, type: i === 2 ? 'taxi' : 'auto', axis: 'x', dir: i % 2 ? -1 : 1, lane: i % 2 ? 56.8 : 53.2, s: 10 + i * 31, ps: 0, speed: 5, max: 5 + (i % 3), variant: i, honk: 0, oneShot: false })
    this.vehicles.push({ id: 4, type: 'tempo', axis: 'x', dir: 1, lane: 55, s: OFF, ps: OFF, speed: 0, max: 0, variant: 4, honk: 0, oneShot: true })
    this.nextEvent = r.range(13, 18)
  }

  get player(): Agent { return this.side === 'chor' ? this.thief : this.officers[0] }

  // ------------------------------------------------------------------ setup
  private makeThief(x: number, z: number): Thief {
    return { ...agent(x, 0, z), ai: this.side === 'police' || this.auto, state: 'LOOT', stateT: 0, loot: [], lootValue: 0, coins: 0, hidden: null, hideT: 0, dancing: false, smoke: 2, samosa: 3, slips: this.side === 'chor' ? 2 : 1, grab: 0, invuln: 0, dogT: 0, known: null, noise: 0, target: -1, exit: -1, cdSmoke: 0, cdThrow: 4, think: 0, fleeT: 0, out: false }
  }
  private spawnLoot() {
    const r = this.rng, spots = r.shuffle(LOOT_SPOTS.map((_, i) => i))
    const roofs = spots.filter(i => LOOT_SPOTS[i][1] > 0).slice(0, 4), street = spots.filter(i => LOOT_SPOTS[i][1] === 0).slice(0, 12)
    this.loot = [...roofs, ...street].map((i, id) => {
      const [x, y, z] = LOOT_SPOTS[i]
      // Terraces hold the good stuff.
      return { id, kind: y > 0 ? r.pick([2, 3, 5, 7]) : r.int(0, 7), x, y, z, taken: false, vx: 0, vy: 0, vz: 0, loose: false, lock: 0 }
    })
  }
  private spawnCoins() {
    const r = this.rng, pts = r.shuffle([...WAYPOINTS]).slice(0, 13)
    for (const [x, z] of pts) {
      const ax = r.chance(0.5)
      for (let k = -2; k <= 2; k++) {
        const cx = x + (ax ? k * 1.5 : 0), cz = z + (ax ? 0 : k * 1.5)
        if (isWalkable(cx, cz)) this.coins.push({ x: cx, y: 0, z: cz, taken: false, t: 0 })
      }
    }
  }
  private spawnNpcs() {
    const add = (kind: NpcKind, x: number, z: number, yaw = 0, variant = 0, y = 0): Npc => {
      const n: Npc = { ...agent(x, y, z, kind === 'cow' ? 0.7 : 0.34), kind, variant, home: { x, z, yaw }, mode: 'idle', cd: this.rng.range(0, 3), wait: this.rng.range(1, 6), saw: -99, sawX: 0, sawZ: 0 }
      n.yaw = n.pyaw = yaw
      this.npcs.push(n)
      return n
    }
    const PI = Math.PI
    add('chaiwala', 57.8, 47, 0); add('shopkeeper', 71.6, 62.7, PI, 1); add('uncle', 53.9, 49.9, 0); add('uncle', 72.9, 36.6, -PI / 2, 1)
    add('aunty', 42.6, 22.4, 0, 0); add('aunty', 23.2, 37.6, PI / 2, 1); add('aunty', 36.4, 87.6, 0, 2); add('aunty', 87.2, 102, PI / 2, 3)
    add('shopkeeper', 34, 76.7, 0, 0); add('shopkeeper', 47, 76.7, 0, 2); add('shopkeeper', 43, 86.1, PI, 3); add('shopkeeper', 29, 89.5, 0, 4)
    add('watchman', 106.2, 6.2, 0); add('watchman', 28.8, 108.6, PI)
    for (let i = 0; i < 6; i++) { const w = this.rng.pick(WAYPOINTS); add('walker', w[0], w[1], 0, i).mode = 'walk' }
    for (let i = 0; i < 5; i++) add('kid', 95, 23, 0, i)
    add('dog', 50.6, 47.6, 1, 0); add('dog', 88, 70, 2, 1); add('dog', 8.6, 82, 0, 2)
    add('cow', 48, 55, PI / 2, 0)
    for (let i = 0; i < 12; i++) add('baraati', OFF, OFF - i * 2, 0, i)
  }

  // ------------------------------------------------------------------ helpers
  sfx(s: Sfx, a?: P3, v = 1) { this.fx.push(a ? { k: 'sfx', s, x: a.x, y: a.y, z: a.z, v } : { k: 'sfx', s, v }) }
  say(who: Agent, key: LineKey, loud = false) { const l = this.rng.pick(LINES[key]); this.fx.push({ k: 'say', who, text: l.t, hi: l.h, loud }) }
  float(a: P3, text: string, c = '#ffd23f') { this.fx.push({ k: 'float', text, x: a.x, y: a.y + 2, z: a.z, c }) }
  private play(a: Agent, act: Anim, t: number) { a.act = act; a.actT = t }
  private clue(x: number, z: number, kind: Clue['kind'], text: string, life = 13) { if (this.side === 'police') { this.clues.push({ id: uid++, x, z, t: 0, life, kind, text }); if (this.clues.length > 5) this.clues.shift() } }
  activeOfficers() { return this.officers.slice(0, this.on) }
  inBaraat(a: P3, pad = 0) { return this.baraat.on && dist2(a.x, a.z, this.baraat.x, this.baraat.z) < 4.6 + pad }
  private smokeBetween(a: P3, b: P3) {
    for (const s of this.smokes) {
      const dx = b.x - a.x, dz = b.z - a.z, l = dx * dx + dz * dz || 1, t = clamp(((s.x - a.x) * dx + (s.z - a.z) * dz) / l, 0, 1)
      if (Math.hypot(a.x + dx * t - s.x, a.z + dz * t - s.z) < s.r * 0.85) return true
    }
    return false
  }
  /** Line of sight eye-to-body: walls and smoke block it, low clutter does not. */
  los(a: P3, b: P3) {
    if (this.smokeBetween(a, b)) return false
    // Crouching puts bins, scooters and stalls between you and the eyes looking for you.
    if ((b as Agent).crouch) return raycast(a.x, a.y + 1.5, a.z, b.x, b.y + 0.75, b.z) >= 0.999
    return raycast(a.x, a.y + 1.5, a.z, b.x, b.y + 1.2, b.z, true) >= 0.999 || raycast(a.x, a.y + 1.5, a.z, b.x, b.y + 0.5, b.z, true) >= 0.999
  }
  /** 0 = deep shadow, 1 = broad daylight. Lamps light their own patch after dark. */
  light(a: P3) {
    const amb = this.power > 0 ? 0.2 : this.env === 'raat' ? 0.45 : this.env === 'barsaat' ? 0.75 : 1
    if (this.power > 0 || this.env === 'shaam') return amb
    return LAMPS.some(l => Math.abs(l.x - a.x) < 4.5 && Math.abs(l.z - a.z) < 4.5 && a.y < 3) ? 1 : amb
  }
  /** What an officer can see right now. Hidden or blended thieves are only noticed up close. */
  canSee(o: Agent, th: Thief): boolean {
    if (th.out) return false
    const d = Math.hypot(o.x - th.x, o.z - th.z)
    if (th.hidden) return false
    if (th.dancing) return d < 2
    const range = 21 * (0.4 + 0.6 * this.light(th)) * (th.crouch ? 0.7 : 1) * (1 + this.level * 0.15)
    if (d > range) return false
    const facing = Math.abs(wrapAngle(Math.atan2(th.x - o.x, th.z - o.z) - o.yaw))
    if (d > 3 && facing > 1.05) return false
    return this.los(o, th)
  }

  private steer(a: Agent, dx: number, dz: number, speed: number, dt: number, turn = 14) {
    const l = Math.hypot(dx, dz), acc = a.grounded ? 12 : 3.2
    const k = 1 - Math.exp(-acc * dt), tx = l > 1e-3 ? (dx / Math.max(1, l)) * speed : 0, tz = l > 1e-3 ? (dz / Math.max(1, l)) * speed : 0
    a.vx += (tx - a.vx) * k; a.vz += (tz - a.vz) * k
    if (l > 0.05 && speed > 0.1) a.yaw = dampAngle(a.yaw, Math.atan2(dx, dz), turn, dt)
  }
  private stamina(a: Agent, want: boolean, moving: boolean, dt: number): boolean {
    const go = want && moving && !a.tired && a.stamina > 0
    if (go) { a.stamina -= dt / 2.9; if (a.stamina <= 0) { a.stamina = 0; a.tired = true } }
    else { a.stamina = Math.min(1, a.stamina + dt / 4.6); if (a.tired && a.stamina > 0.4) a.tired = false }
    return go
  }
  private integrate(a: Agent, dt: number) {
    a.px = a.x; a.py = a.y; a.pz = a.z; a.pyaw = a.yaw
    if (a.move) return this.stepMove(a, dt)
    const air = !a.grounded, vy = a.vy
    moveBody(a, dt, this.dyn)
    a.x = clamp(a.x, 0.5, W - 0.5); a.z = clamp(a.z, 0.5, H - 0.5)
    if (a.grounded) { if (air && vy < -4) { this.sfx('land', a, Math.min(1, -vy / 14)); if (vy < -9) this.fx.push({ k: 'burst', x: a.x, y: a.y, z: a.z, c: '#cdb492', n: 7 }) } a.coyote = 0.11; a.airT = 0 } else { a.coyote -= dt; a.airT += dt }
    a.speed = Math.hypot(a.x - a.px, a.z - a.pz) / dt
    a.animT += dt
    if (a.actT > 0) { a.actT -= dt; if (a.actT <= 0) a.act = null }
    if (a.stun > 0) a.stun -= dt
  }
  private stepMove(a: Agent, dt: number) {
    const m = a.move!, k = Math.min(1, (m.t += dt) / m.dur)
    if (m.kind === 'vault') { a.x = m.x0 + (m.x1 - m.x0) * k; a.z = m.z0 + (m.z1 - m.z0) * k; a.y = m.y0 + (m.y1 - m.y0) * k + Math.sin(k * Math.PI) * m.peak }
    else {
      // Up the pipe first, then over the lip.
      const up = Math.min(1, k / 0.75), over = Math.max(0, (k - 0.75) / 0.25)
      a.y = m.y0 + (m.y1 - m.y0) * up + Math.sin(over * Math.PI) * m.peak; a.x = m.x0 + (m.x1 - m.x0) * over; a.z = m.z0 + (m.z1 - m.z0) * over
    }
    a.speed = m.kind === 'vault' ? Math.hypot(a.x - a.px, a.z - a.pz) / dt : 0
    a.animT += dt; a.airT = 0; a.grounded = false
    if (a.actT > 0) { a.actT -= dt; if (a.actT <= 0) a.act = null }
    if (k >= 1) { a.move = null; a.grounded = true; a.coyote = 0.11; a.y = m.y1; this.sfx('land', a, 0.5) }
  }
  private startVault(a: Agent, dx: number, dz: number, speed: number): boolean {
    const v = findVault(a, dx, dz)
    if (!v) return false
    const d = Math.hypot(v.x - a.x, v.z - a.z)
    a.move = { kind: 'vault', t: 0, dur: clamp(d / Math.max(6, speed), 0.3, 0.55), x0: a.x, y0: a.y, z0: a.z, x1: v.x, y1: a.y, z1: v.z, peak: v.top - a.y + 0.25 }
    a.yaw = Math.atan2(dx, dz); a.vx = dx * speed; a.vz = dz * speed; a.vy = 0; a.slideT = 0; this.crouchTo(a, false)
    this.sfx('vault', a)
    if (a === this.player) { this.stats.vaults++; this.style(a, 'VAULT', 15) }
    return true
  }
  /** The drainpipe within reach, for the chor only. */
  nearestClimb(a: P3): Climb | null {
    if (a.y > 1) return null
    return CLIMBS.find(c => dist2(a.x, a.z, c.x, c.z) < 1.3) ?? null
  }
  private startClimb(a: Agent, c: Climb) {
    a.move = { kind: 'climb', t: 0, dur: 1.05, x0: c.x, y0: a.y, z0: c.z, x1: c.tx, y1: 4, z1: c.tz, peak: 0.35 }
    a.x = a.px = c.x; a.z = a.pz = c.z; a.yaw = a.pyaw = Math.atan2(c.tx - c.x, c.tz - c.z); a.vx = a.vz = a.vy = 0; a.slideT = 0; a.path = []; this.crouchTo(a, false)
    this.sfx('climb', a); this.stats.climbs++; this.style(a, 'CHHAT PE!', 25)
  }
  private crouchTo(a: Agent, v: boolean) { a.crouch = v; a.h = v ? LOW_H : HEIGHT }
  /** Chain flashy moves within six seconds for a growing bonus. */
  style(a: P3, label: string, pts: number) {
    if (this.over || this.auto) return
    this.combo.n = this.combo.t > 0 ? this.combo.n + 1 : 1
    this.combo.t = 6
    const gain = pts * Math.min(5, this.combo.n)
    this.stats.style += gain; this.stats.combo = Math.max(this.stats.combo, this.combo.n)
    this.float({ x: a.x, y: a.y + 0.4, z: a.z }, this.combo.n > 1 ? `${label} x${Math.min(5, this.combo.n)} +${gain}` : `${label} +${gain}`, '#6ff0ff')
    if (this.combo.n > 1) this.sfx('combo')
  }
  private autoAnim(a: Agent) {
    a.anim = a.stun > 0 ? 'stun' : a.act ?? (a.move ? a.move.kind : a.slideT > 0 ? 'slide' : a.crouch ? (a.speed > 0.35 ? 'sneak' : 'crouch') : !a.grounded && a.airT > 0.08 ? 'jump' : a.speed > 7.4 ? 'sprint' : a.speed > 3.6 ? 'run' : a.speed > 0.35 ? 'walk' : 'idle')
  }
  /** Neighbours are soft obstacles: they slow you down, shuffle aside and complain. */
  private crowd(a: Agent, dt: number, thief: boolean) {
    a.boost = 1
    for (const n of this.npcs) {
      const dx = a.x - n.x, dz = a.z - n.z
      if (Math.abs(dx) > 1 || Math.abs(dz) > 1 || Math.abs(a.y - n.y) > 1.4 || n.kind === 'dog') continue
      const d = Math.hypot(dx, dz), m = a.r + n.r
      if (d >= m || d < 1e-4) continue
      const p = (m - d) / d
      if (n.kind === 'cow') { a.x += dx * p; a.z += dz * p; if (n.cd <= 0) { n.cd = 4; this.say(n, 'cow'); this.sfx('moo', n) } continue }
      a.x += dx * p * 0.35; a.z += dz * p * 0.35; n.x -= dx * p * 0.5; n.z -= dz * p * 0.5
      a.boost = n.kind === 'baraati' ? 0.62 : 0.72
      if (n.stun <= 0 && a.speed > 4 && n.kind !== 'baraati') { n.stun = 0.5; this.sfx('thud', n, 0.5) }
      if (n.cd <= 0) { n.cd = 6; this.say(n, thief && n.kind === 'aunty' ? 'aunty' : n.kind === 'baraati' ? 'baraati' : 'walker') }
    }
    void dt
  }
  knock(a: Agent, dx: number, dz: number, f: number, up: number, stun: number) {
    a.vx = dx * f; a.vz = dz * f; a.vy = up; a.grounded = false; a.coyote = 0; a.stun = Math.max(a.stun, stun)
  }

  /** Path-following with stuck recovery. True on arrival. */
  private go(a: Agent, goal: P3, speed: number, dt: number, avoid?: P3[], every = 0.5): boolean {
    a.repath -= dt
    const moved = !a.goal || Math.hypot(a.goal.x - goal.x, a.goal.z - goal.z) > 1.2 || Math.abs(a.goal.y - goal.y) > 1
    if (Math.hypot(a.x - goal.x, a.z - goal.z) < 0.7 && Math.abs(a.y - goal.y) < 1) { this.steer(a, 0, 0, 0, dt); return true }
    if (a.repath <= 0 && (moved || !a.path.length || avoid)) {
      a.goal = { ...goal }; a.repath = every + this.rng.range(0, 0.12)
      if (a.grounded) a.path = lineWalkable(a.x, a.y, a.z, goal.x, goal.y, goal.z) && !avoid ? [{ ...goal }] : findPath(a, goal, { avoid }) ?? []
    }
    while (a.path.length && Math.hypot(a.path[0].x - a.x, a.path[0].z - a.z) < Math.max(0.45, speed * dt * 1.5) && Math.abs(a.path[0].y - a.y) < 0.9) a.path.shift()
    // Shoved off a staircase or plank: the old path no longer applies.
    if (a.path.length && a.grounded && a.path[0].y - a.y > 1.1 && Math.hypot(a.path[0].x - a.x, a.path[0].z - a.z) < 1.6) { a.path = findPath(a, goal, { avoid }) ?? []; a.goal = { ...goal } }
    if (!a.path.length) { this.steer(a, goal.x - a.x, goal.z - a.z, speed * 0.6, dt); a.stuckT += dt; if (a.stuckT > 1.2) { a.stuckT = 0; return true } return false }
    let dx = a.path[0].x - a.x, dz = a.path[0].z - a.z
    const l = Math.hypot(dx, dz) || 1
    dx /= l; dz /= l
    if (a.speed < speed * 0.25 && a.grounded) {
      a.stuckT += dt
      if (a.stuckT > 0.35) { const s = Math.sin(a.stuckT * 5 + a.id) > 0 ? 1 : -1, ox = dx; dx += -dz * s; dz += ox * s }
      if (a.stuckT > 1.4) { a.stuckT = 0; a.path = []; a.repath = 0; const n = nodeNear(a.x, a.y, a.z, 4); if (n >= 0) { const p = nodePos(n); a.x += (p.x - a.x) * 0.5; a.z += (p.z - a.z) * 0.5 } }
    } else a.stuckT = Math.max(0, a.stuckT - dt * 2)
    this.steer(a, dx, dz, speed, dt, 10)
    return false
  }

  // ------------------------------------------------------------------ player control
  private control(a: Agent, i: Input, dt: number, base = RUN, fast = SPRINT) {
    const m = Math.hypot(i.mx, i.mz), pressed = i.crouch && !a.crouchHeld
    a.crouchHeld = i.crouch
    if (a.move) return
    if (a.stun > 0) { a.slideT = 0; if (a.crouch && canStand(a)) this.crouchTo(a, false); const k = Math.exp(-(a.grounded ? 5 : 0.6) * dt); a.vx *= k; a.vz *= k; this.stamina(a, false, false, dt); return }
    // Slide: tap crouch at full tilt.
    if (pressed && a.grounded && a.speed > 7.4 && a.slideT <= 0) { a.slideT = 0.62; a.vx *= 1.12; a.vz *= 1.12; this.crouchTo(a, true); this.sfx('slide', a); this.stats.slides++; this.style(a, 'SLIDE', 10) }
    if (a.slideT > 0) {
      a.slideT -= dt
      const k = Math.exp(-0.9 * dt); a.vx *= k; a.vz *= k
      this.stamina(a, false, false, dt)
      if (i.jump && canStand(a)) { a.slideT = 0; this.crouchTo(a, false) } else return
    }
    const want = i.crouch || (a.crouch && !canStand(a))
    if (want !== a.crouch && a.grounded) this.crouchTo(a, want)
    const sp = this.stamina(a, i.sprint && !a.crouch, m > 0.2, dt)
    this.steer(a, i.mx, i.mz, (a.crouch ? CROUCH : sp ? fast : base) * a.boost, dt)
    if (a.grounded && !a.crouch && m > 0.3 && (i.jump || sp) && this.startVault(a, i.mx / m, i.mz / m, sp ? fast : base)) { a.jumpBuf = 0; return }
    if (i.jump && a.crouch && canStand(a)) this.crouchTo(a, false)
    if (i.jump) a.jumpBuf = 0.13; else a.jumpBuf -= dt
    if (a.jumpBuf > 0 && a.coyote > 0 && !a.crouch) { a.vy = JUMP; a.grounded = false; a.coyote = 0; a.jumpBuf = 0; this.sfx('jump', a) }
    for (const b of BOUNCERS) if (a.y < 0.9 && a.vy <= 0.1 && dist2(a.x, a.z, b.x, b.z) < 0.95 && a.airT < 2) {
      a.vy = BOUNCE; a.y = 0.6; a.grounded = false; a.coyote = 0; this.stats.bounces++; this.sfx('bounce', a); this.float(a, 'BOING!', '#ff5fa2'); this.fx.push({ k: 'burst', x: b.x, y: 0.5, z: b.z, c: '#ff9ac8', n: 10 })
    }
  }

  // ------------------------------------------------------------------ main step
  step(dt: number, input: Input) {
    this.t += dt
    if (this.over) this.over.t += dt
    else { this.stats.time += dt; if (this.timeLeft !== Infinity) { this.timeLeft -= dt; this.clock() } }
    this.dyn = this.jam.slice()
    for (const k of ['q', 'f', 'r'] as const) this.cd[k] = Math.max(0, this.cd[k] - dt)
    for (let e = 0; e < 4; e++) if (this.blocked[e] > 0) { this.blocked[e] -= dt; if (this.blocked[e] <= 0) setExtra(EXITS[e].x, EXITS[e].z, 3, 0) }
    this.power = Math.max(0, this.power - dt)
    this.combo.t = Math.max(0, this.combo.t - dt); this.heardCd -= dt
    const live = this.over ? this.idleInput : input
    this.stepVehicles(dt); this.stepNpcs(dt)
    this.stepThief(dt, live); this.stepOfficers(dt, live)
    this.stepItems(dt)
    if (!this.over) { this.stepGrab(dt, live); this.stepEvents(dt); this.stepGoal(dt) }
    this.stepPrompt(); this.stepKnown(dt)
    input.jump = input.act = input.q = input.f = input.r = false
  }
  private clock() {
    const s = Math.ceil(this.timeLeft)
    if (s < this.lastTick && s <= 10 && s > 0) this.sfx('tick')
    this.lastTick = s
    if (this.timeLeft <= 32 && !this.exitsOpen && this.mode !== 'patrol' && this.mode !== 'challenge') this.openExits(true)
    if (this.timeLeft <= 0) { this.timeLeft = 0; this.finish(this.side === 'chor' || this.mode === 'patrol' ? 'police' : 'chor', 'time') }
  }
  finish(winner: Side, reason: Over['reason']) {
    if (this.over) return
    this.over = { winner, reason, t: 0 }
    const won = winner === this.side
    if (reason === 'arrest') { this.thief.act = 'arrested'; this.thief.actT = 99; this.thief.stun = 0; for (const o of this.activeOfficers()) if (dist2(o.x, o.z, this.thief.x, this.thief.z) < 6) this.play(o, 'cheer', 99) }
    else if (reason === 'escape') this.play(this.thief, 'cheer', 99)
    else { this.play(this.player, won ? 'cheer' : 'sad', 99) }
    if (reason === 'escape') for (const o of this.activeOfficers()) this.play(o, 'sad', 99)
    this.fx.push({ k: 'slow', t: reason === 'time' ? 0.3 : 1.1 }); this.fx.push({ k: 'shake', v: 0.5 })
    this.sfx(reason === 'arrest' ? 'arrest' : reason === 'escape' ? 'escape' : 'lose')
  }
  openExits(late = false) {
    if (this.exitsOpen || this.mode === 'survival') return
    this.exitsOpen = true
    for (const p of this.picks) this.open[p] = true
    // The control room radios one officer towards each open exit.
    if (this.side === 'chor') for (const p of this.picks) this.sendTo(EXITS[p])
    this.sfx('open')
    this.fx.push(this.side === 'chor'
      ? { k: 'banner', text: 'AB BHAAG!', sub: (late ? 'Time kam hai. ' : '') + `${EXITS[this.picks[0]].name} aur ${EXITS[this.picks[1]].name} khule hain`, tone: 'good' }
      : { k: 'banner', text: 'CHOR BHAAGNE WALA HAI!', sub: `${EXITS[this.picks[0]].name} ya ${EXITS[this.picks[1]].name}. Ek block karo!`, tone: 'bad' })
  }

  // ------------------------------------------------------------------ thief
  private stepThief(dt: number, i: Input) {
    const th = this.thief
    if (th.out) { th.px = th.x; th.py = th.y; th.pz = th.z; return }
    th.invuln = Math.max(0, th.invuln - dt); th.dogT = Math.max(0, th.dogT - dt); th.cdSmoke -= dt; th.cdThrow -= dt; th.stateT += dt
    if (this.over) { if (!th.hidden) { this.steer(th, 0, 0, 0, dt); this.integrate(th, dt) } this.autoAnim(th); return }
    if (th.hidden) { th.hideT += dt; th.px = th.x; th.pz = th.z; th.py = th.y; th.speed = 0; th.animT += dt; this.stamina(th, false, false, dt) }
    if (th.dancing) { th.x += (this.baraat.x + Math.sin(th.id) * 1.8 - th.x) * dt * 0.8; th.z += (this.baraat.z + 1.4 - th.z) * dt * 0.8; if (!this.baraat.on) { th.dancing = false; th.act = null } }
    if (th.ai) this.brainThief(dt)
    else {
      if (i.act) this.thiefInteract()
      else if ((th.hidden || th.dancing) && (i.jump || (i.sprint && Math.hypot(i.mx, i.mz) > 0.5))) this.thiefInteract()
      else if (i.jump && !th.move && th.stun <= 0 && this.nearestClimb(th)) { i.jump = false; this.startClimb(th, this.nearestClimb(th)!) }
      if (i.q) this.throwSmoke()
      if (i.f) this.throwBait()
      if (!th.hidden && !th.dancing) {
        const load = 1 - Math.min(0.08, Math.max(0, th.loot.length - QUOTA) * 0.012)
        this.control(th, i, dt, RUN * load * (th.dogT > 0 ? 0.68 : 1), SPRINT * load * (th.dogT > 0 ? 0.75 : 1))
      } else if (th.dancing) this.steer(th, 0, 0, 0, dt)
    }
    if (!th.hidden) { this.crowd(th, dt, true); this.integrate(th, dt) }
    this.autoAnim(th)
    if (th.hidden) th.anim = 'hide'
    if (th.dancing) { th.anim = 'dance'; th.yaw += dt * 2.4 }
    if (this.side === 'chor') this.travel(th, dt)
    this.makeNoise(th)
    this.printD += th.hidden ? 0 : th.speed * dt
    if (this.side === 'police' && this.printD > 1.25 && th.grounded) { this.printD = 0; this.prints.push({ x: th.x, y: th.y, z: th.z, yaw: th.yaw, t: 0 }); if (this.prints.length > 60) this.prints.shift() }
    // Pick-ups
    if (!th.hidden) {
      for (const l of this.loot) if (!l.taken && l.lock <= 0 && Math.abs(l.y - th.y) < 1.5 && dist2(l.x, l.z, th.x, th.z) < 1.15) this.takeLoot(l)
    }
  }
  /** Footsteps carry. Sprinting is loud, crouching is nearly silent, rain and drums drown it out. */
  private makeNoise(th: Thief) {
    let n = 0
    if (!th.hidden && !th.dancing && !th.out) n = th.slideT > 0 ? 9 : th.move ? 7 : th.crouch ? (th.speed > 0.5 ? 1 : 0) : !th.grounded ? 3 : th.speed > 7.4 ? 13 : th.speed > 3.6 ? 7.5 : th.speed > 0.35 ? 3.5 : 0
    if (this.env === 'barsaat') n *= 0.65
    if (this.inBaraat(th, 8)) n *= 0.3
    th.noise = n
    // The police player hears boots too, but only as a rough direction.
    if (this.side === 'police' && !this.auto && this.heardCd <= 0 && n > 5) {
      const p = this.officers[0], d = dist2(p.x, p.z, th.x, th.z)
      if (d < n * 1.4 && d > 4 && !this.los(p, th)) { this.heardCd = 4.5; this.clue(th.x + this.rng.range(-2.5, 2.5), th.z + this.rng.range(-2.5, 2.5), 'sound', 'Kadmon ki awaaz', 7); this.sfx('step', th, 1) }
    }
  }
  private travel(a: Agent, dt: number) { if (a.speed < 30) this.stats.dist += a.speed * dt; if (a.y > 3.5 && a.grounded) this.stats.roof += dt }
  private takeLoot(l: LootItem) {
    const th = this.thief, k = LOOT_KINDS[l.kind]
    l.taken = true; th.loot.push(k); th.lootValue += k.value
    this.stats.loot++; this.stats.value += k.value
    if (this.side === 'chor') this.style(l, 'LOOT', 10)
    if (this.mode === 'challenge') { this.timeLeft += 7; this.float({ x: th.x, y: th.y + 0.9, z: th.z }, '+7s', '#7dffb2') }
    this.sfx('loot', th); this.fx.push({ k: 'burst', x: l.x, y: l.y + 0.8, z: l.z, c: '#ffd23f', n: 14, up: 3 })
    if (this.side === 'chor') this.float(l, `${k.name} +₹${k.value}`)
    else if (!l.loose) this.clue(l.x, l.z, 'loot', `${k.name} chori!`)
    if (this.side === 'chor' && !l.loose) this.alarm(th, 30 + this.level * 16)
    if (this.mode === 'survival') { if (this.stats.loot % 6 === 0 && th.slips < 3) { th.slips++; this.float(th, '+1 TEL (slip)', '#7dffb2') } }
    else if (th.loot.length >= QUOTA) this.openExits()
    else if (this.side === 'chor' && th.loot.length === QUOTA - 1) this.float({ x: th.x, y: th.y + 0.6, z: th.z }, 'Bas ek aur!', '#7dffb2')
  }
  nearestHide(a: P3, r = 2.35): HideSpot | null {
    let b: HideSpot | null = null, d = r
    if (a.y > 1) return null
    for (const h of HIDES) { const k = dist2(a.x, a.z, h.x, h.z); if (k < d) { d = k; b = h } }
    return b
  }
  private thiefInteract() {
    const th = this.thief
    if (th.hidden) return this.leaveHide()
    if (th.dancing) { th.dancing = false; th.act = null; return }
    if (th.stun > 0 || th.move) return
    const c = this.nearestClimb(th)
    if (c) return this.startClimb(th, c)
    if (this.inBaraat(th, 1.2)) { th.dancing = true; this.stats.dances++; this.sfx('hide', th); this.float(th, 'Baraat mein ghul gaye!', '#ff9ac8'); this.markSeenHiding(); return }
    const h = this.nearestHide(th)
    if (h) this.enterHide(h)
  }
  private enterHide(h: HideSpot) {
    const th = this.thief
    this.markSeenHiding(h)
    th.hidden = h; th.hideT = 0; th.x = th.px = h.x; th.z = th.pz = h.z; th.vx = th.vz = 0; th.y = th.py = 0
    this.stats.hides++; this.sfx('hide', th); this.fx.push({ k: 'burst', x: h.x, y: 0.8, z: h.z, c: '#d8c39a', n: 8 })
  }
  /** An officer who watches you climb in knows exactly where you are. That is fair, not cheating. */
  private markSeenHiding(h?: HideSpot) {
    for (const o of this.activeOfficers()) if (o.ai && o.sees && o.state === 'CHASE') { if (h) { o.spot = h; this.setState(o, 'CHECK_SPOT') } }
  }
  leaveHide() {
    const th = this.thief, h = th.hidden
    if (!h) return
    th.hidden = null
    const n = nodeNear(h.x + this.rng.range(-0.3, 0.3), 0, h.z, 4), p = nodePos(n)
    th.x = th.px = p.x; th.z = th.pz = p.z; th.y = th.py = p.y; th.path = []; th.repath = 0
    this.sfx('unhide', th)
  }
  private throwSmoke() {
    const th = this.thief
    if (th.smoke <= 0 || (this.side === 'chor' && this.cd.q > 0) || th.hidden || th.stun > 0) return
    th.smoke--; th.cdSmoke = 8
    if (this.side === 'chor') { this.cd.q = CD.smoke; this.stats.smokes++ }
    this.smokes.push({ x: th.x, y: th.y, z: th.z, r: 4.6, t: 0, life: 6 })
    this.sfx('smoke', th); this.fx.push({ k: 'shake', v: 0.25 }); this.play(th, 'throw', 0.3); th.invuln = Math.max(th.invuln, 0.6); th.grab = 0; th.dancing = false
    let said = false
    for (const o of this.activeOfficers()) if (dist2(o.x, o.z, th.x, th.z) < 5.2 && Math.abs(o.y - th.y) < 2) {
      if (o.ai) { o.stun = 1.8; o.aware = 0.4; this.setState(o, 'STUNNED') } else { o.stun = Math.max(o.stun, 0.45); this.arrest = 0 }
      if (!said) { said = true; this.say(o, 'smoke') }
    }
  }
  private throwBait() {
    const th = this.thief
    if (th.samosa <= 0 || (this.side === 'chor' && this.cd.f > 0) || th.hidden || th.stun > 0) return
    th.samosa--
    if (this.side === 'chor') { this.cd.f = CD.samosa; this.stats.samosas++ }
    // A human chor throws a samosa ahead. The AI drops a banana peel behind itself.
    const s = this.side === 'chor' ? 1 : -0.25
    this.baits.push({ id: uid++, x: th.x, y: th.y + 1.3, z: th.z, vx: Math.sin(th.yaw) * 11 * s + th.vx * 0.3, vy: 5, vz: Math.cos(th.yaw) * 11 * s + th.vz * 0.3, t: 0, landed: false, eaten: false })
    this.sfx('throw', th); this.play(th, 'throw', 0.35)
  }

  private brainThief(dt: number) {
    const th = this.thief, r = this.rng, cops = this.activeOfficers()
    th.think -= dt
    // Senses: sight in front, plus hearing for running boots. Never the raw position.
    let near = 99, cop: Officer | null = null
    if (th.think <= 0) {
      th.think = 0.12
      for (const o of cops) {
        const d = dist2(o.x, o.z, th.x, th.z), dy = Math.abs(o.y - th.y)
        const ahead = Math.abs(wrapAngle(Math.atan2(o.x - th.x, o.z - th.z) - th.yaw)) < 1.5
        if (d < near && ((d < 6.5 && o.speed > 3 && dy < 3) || (d < (ahead ? 19 : 10) * (this.power > 0 ? 0.6 : 1) && this.los(th, o)))) { near = d; cop = o }
      }
      if (cop) th.known = { x: cop.x, z: cop.z, t: this.t }
    }
    const age = th.known ? this.t - th.known.t : 99, kd = th.known ? dist2(th.known.x, th.known.z, th.x, th.z) : 99, threat = age < 2.6
    if (th.stun > 0) { const k = Math.exp(-(th.grounded ? 5 : 0.6) * dt); th.vx *= k; th.vz *= k; return }
    const to = (s: Thief['state']) => { if (th.state !== s) { th.state = s; th.stateT = 0; th.path = []; th.repath = 0; th.goal = null } }

    if (th.state === 'HIDE' && th.hidden) {
      if (th.hideT > 4.5 + (th.id % 3) + this.level * 2 && !(threat && kd < 9)) { this.leaveHide(); to(this.wantsOut() ? 'ESCAPE' : 'LOOT') }
      return
    }
    const wantOut = this.wantsOut()
    if (wantOut && this.exitsOpen && (th.exit < 0 || !this.open[th.exit] || this.blocked[th.exit] > 0 || th.stateT > 6)) th.exit = this.chooseExit()
    const ex = th.exit >= 0 ? EXITS[th.exit] : null
    const dash = ex && wantOut && this.blocked[ex.id] <= 0 && dist2(th.x, th.z, ex.x, ex.z) < 15 && (!threat || dist2(th.known!.x, th.known!.z, ex.x, ex.z) > dist2(th.x, th.z, ex.x, ex.z) + 1.5)
    if (dash) to('ESCAPE')
    else if (threat && kd < (wantOut ? 9.5 : 12.5) && th.state !== 'FLEE') { to('FLEE'); th.fleeT = 0; if (r.chance(0.5)) this.say(th, 'thief') }
    else if (th.state === 'FLEE' && !threat && th.stateT > 1.2) to(wantOut ? 'ESCAPE' : 'LOOT')
    else if (th.state === 'LOOT' && wantOut) to('ESCAPE')
    else if (th.state === 'ESCAPE' && !wantOut) to('LOOT')

    if (th.state === 'FLEE') {
      th.fleeT -= dt
      // Out of sight with a bin close by: dive in.
      if (age > 0.7 && kd > 8 && th.grounded && th.y < 1 && th.stateT > 1.5) {
        const h = this.nearestHide(th, 2.3)
        if (h && r.chance(0.6)) { this.enterHide(h); to('HIDE'); return }
      }
      const kn = th.known!
      if (th.fleeT <= 0 || !th.goal || (kd < 6 && th.stateT > 0.8 && th.fleeT < 1.2)) {
        th.fleeT = 2.6
        let best: P3 | null = null, bs = -1e9
        const ax = (kn.x - th.x) / (kd || 1), az = (kn.z - th.z) / (kd || 1)
        for (let k = 0; k < 18; k++) {
          const roof = k < 3, w = r.pick(WAYPOINTS), l = r.pick(LOOT_SPOTS)
          const p = roof ? { x: l[0], y: l[1], z: l[2] } : { x: w[0], y: 0, z: w[1] }
          const d = dist2(p.x, p.z, th.x, th.z)
          if (d < 9 || d > 48) continue
          const toward = ((p.x - th.x) * ax + (p.z - th.z) * az) / d
          const s = dist2(p.x, p.z, kn.x, kn.z) - d * 0.55 - Math.max(0, toward) * 30 + r.range(0, 7) + (ex && wantOut ? -dist2(p.x, p.z, ex.x, ex.z) * 0.35 : 0)
          if (s > bs) { bs = s; best = p }
        }
        if (best) { th.path = findPath(th, best, { avoid: [{ x: kn.x, y: 0, z: kn.z }], avoidR: 9 }) ?? []; th.goal = best; th.repath = 9 }
      }
      const fast = this.stamina(th, kd < 8.5 && age < 1, true, dt)
      if (kd < 4.2 && age < 0.3) {
        if (th.smoke > 0 && th.cdSmoke <= 0 && r.chance(0.04 + this.level * 0.04)) this.throwSmoke()
        else if (th.samosa > 0 && th.cdThrow <= 0 && r.chance(0.05)) { this.throwBait(); th.cdThrow = 7 }
      }
      this.go(th, th.goal ?? th, (fast ? 8.9 + this.level * 0.25 : 6.3 + this.level * 0.25) * this.slowed(th), dt)
      return
    }
    this.stamina(th, false, false, dt)
    if (th.state === 'ESCAPE') {
      if (!ex || !this.exitsOpen) { to('LOOT'); return }
      const near2 = dist2(th.x, th.z, ex.x, ex.z) < 16
      const fast = near2 && this.stamina(th, true, true, dt)
      if (this.go(th, { x: ex.x, y: 0, z: ex.z }, (fast ? 8.4 : 5.9) * this.slowed(th), dt, threat ? [{ x: th.known!.x, y: 0, z: th.known!.z }] : undefined, 0.8)) th.exit = this.chooseExit()
      return
    }
    // LOOT: value per metre, away from the last place an officer was seen.
    const cur = this.loot.find(l => l.id === th.target)
    if (!cur || cur.taken || th.stateT > 14) {
      th.stateT = 0
      let bs = -1e9
      th.target = -1
      for (const l of this.loot) {
        if (l.taken || l.lock > 0) continue
        const s = LOOT_KINDS[l.kind].value * 0.06 - dist2(l.x, l.z, th.x, th.z) - (l.y > 0 ? 8 : 0) - (th.known && this.t - th.known.t < 14 && dist2(l.x, l.z, th.known.x, th.known.z) < 16 ? 40 : 0) + r.range(0, 14)
        if (s > bs) { bs = s; th.target = l.id }
      }
      th.repath = 0
    }
    const l = this.loot.find(k => k.id === th.target)
    if (l) { if (this.go(th, l, (5.3 + this.level * 0.5) * this.slowed(th), dt, undefined, 0.8) && !l.taken) th.target = -1 }
    else this.go(th, { x: 65, y: 0, z: 55 }, 4.5, dt)
  }
  private slowed(th: Thief) { return (th.dogT > 0 ? 0.78 : 1) * (this.arrest > 0.05 ? 0.7 : 1) * th.boost }
  private wantsOut() { return this.exitsOpen }
  private chooseExit(): number {
    const th = this.thief
    let best = -1, bs = -1e9
    for (const e of EXITS) {
      if (!this.open[e.id] || this.blocked[e.id] > 2) continue
      const s = -dist2(e.x, e.z, th.x, th.z) + (th.known ? Math.min(40, dist2(e.x, e.z, th.known.x, th.known.z)) * 0.9 : 0)
      if (s > bs) { bs = s; best = e.id }
    }
    return best
  }

  // ------------------------------------------------------------------ officers
  private setState(o: Officer, s: Officer['state']) {
    if (o.state === s) return
    o.state = s; o.stateT = 0; o.path = []; o.repath = 0; o.goal = null
    if (s !== 'CHECK_SPOT') o.spot = null
    if (s === 'SEARCH') o.searches = 0
  }
  private stepOfficers(dt: number, i: Input) {
    for (const [idx, o] of this.officers.entries()) {
      if (idx >= this.on) continue
      o.stateT += dt; o.diveCd -= dt; o.say -= dt
      if (this.over) { this.steer(o, 0, 0, 0, dt) }
      else if (o.ai) this.brainOfficer(o, dt)
      else this.controlOfficer(o, i, dt)
      this.crowd(o, dt, false)
      // Officers keep a little distance from each other.
      for (let j = 0; j < this.on; j++) if (j !== idx) { const p = this.officers[j], dx = o.x - p.x, dz = o.z - p.z, d = Math.hypot(dx, dz); if (d < 1 && d > 0.01) { o.x += (dx / d) * (1 - d) * 0.12; o.z += (dz / d) * (1 - d) * 0.12 } }
      this.integrate(o, dt); this.autoAnim(o)
      if (!o.act && o.ai && o.stun <= 0) {
        if (o.state === 'EAT' && o.bait > 0) o.anim = 'eat'
        else if ((o.state === 'SEARCH' || o.state === 'INVESTIGATE') && o.speed < 0.4) o.anim = 'look'
      }
      if (o.dive > 0) o.anim = 'dive'
    }
  }
  private controlOfficer(o: Officer, i: Input, dt: number) {
    const th = this.thief, d = Math.hypot(o.x - th.x, o.z - th.z), sameLevel = Math.abs(o.y - th.y) < 1.7
    this.travel(o, dt)
    if (o.dive > 0) {
      o.dive -= dt
      if (!th.hidden && !th.out && d < 1.45 && sameLevel && th.invuln <= 0) { o.dive = 0; o.stun = 0.12; th.stun = Math.max(th.stun, 0.95); th.vx *= 0.2; th.vz *= 0.2; this.arrest = Math.min(0.95, this.arrest + 0.42); this.sfx('thud', o); this.fx.push({ k: 'stop', t: 0.09 }); this.style(th, 'TACKLE', 30); this.fx.push({ k: 'shake', v: 0.55 }, { k: 'slow', t: 0.35 }); this.float(th, 'DABOCH LIYA!', '#7dffb2') }
      else if (o.dive <= 0) o.stun = 0.38
      return
    }
    if (this.checking) {
      const c = this.checking
      c.t -= dt; this.steer(o, 0, 0, 0, dt); o.yaw = dampAngle(o.yaw, Math.atan2(c.spot.x - o.x, c.spot.z - o.z), 12, dt)
      if (c.t <= 0) {
        this.checking = null; o.act = null
        if (th.hidden === c.spot) { this.leaveHide(); th.stun = 1.3; th.state = 'FLEE'; th.stateT = 0; th.known = { x: o.x, z: o.z, t: this.t }; this.sfx('spotted', o); this.fx.push({ k: 'banner', text: 'MIL GAYA!', sub: 'Dabbe se nikla chor', tone: 'good' }, { k: 'slow', t: 0.4 }) }
        else { this.float({ x: c.spot.x, y: 0.4, z: c.spot.z }, 'Khaali hai...', '#ffffff') }
      }
      return
    }
    const seen = !th.hidden && !th.out && d < 9 && this.los(o, th)
    if (i.act && o.stun <= 0) {
      const h = this.nearestHide(o, 2.5)
      if (h && !seen) { this.checking = { spot: h, t: 0.45 }; this.play(o, 'grab', 0.5); this.sfx('hide', o) }
      else if (d > 2 && o.diveCd <= 0 && o.grounded) {
        o.dive = 0.36; o.diveCd = CD.dive; this.stats.dives++
        const a = seen && d < 6 ? Math.atan2(th.x + th.vx * 0.15 - o.x, th.z + th.vz * 0.15 - o.z) : o.yaw
        o.yaw = a; o.vx = Math.sin(a) * 12.5; o.vz = Math.cos(a) * 12.5; o.vy = 3.4; o.grounded = false; this.sfx('dive', o)
        return
      }
    }
    if (i.q && this.cd.q <= 0) this.whistle(o)
    if (i.f && this.cd.f <= 0) { this.cd.f = CD.radio; this.radio.t = DUR.radio; this.radio.next = 0; this.sfx('radio', o); this.play(o, 'radio', 0.9) }
    if (i.r && this.cd.r <= 0) this.blockExit(o)
    this.control(o, i, dt, RUN + 0.2, SPRINT + 0.2)
    if (i.hold && d < 2.3) o.act = o.speed < 3 ? 'grab' : o.act
  }
  private whistle(o: Officer) {
    const th = this.thief
    this.cd.q = CD.whistle; this.stats.whistles++; this.sfx('whistle', o); this.play(o, 'whistle', 0.8)
    this.fx.push({ k: 'burst', x: o.x, y: 1.6, z: o.z, c: '#ffffff', n: 10 })
    let n = 0
    for (const p of this.npcs) if (p.kind !== 'dog' && p.kind !== 'cow' && dist2(p.x, p.z, o.x, o.z) < 34 && this.t - p.saw < 14 && n < 2) {
      n++; p.yaw = Math.atan2(p.sawX - p.x, p.sawZ - p.z); this.play(p, 'point', 2.2); this.say(p, 'point'); this.clue(p.sawX, p.sawZ, 'npc', 'Gawah ne dekha')
    }
    if (th.hidden && dist2(th.x, th.z, o.x, o.z) < 15) { n++; this.leaveHide(); th.known = { x: o.x, z: o.z, t: this.t }; th.state = 'FLEE'; th.stateT = 0; th.fleeT = 0; this.fx.push({ k: 'banner', text: 'CHOR GHABRA GAYA!', sub: 'Seeti sun ke bahar nikla', tone: 'good' }) }
    if (!n) this.float(o, 'Kisi ne kuch nahi dekha', '#ffffff')
  }
  private blockExit(o: Officer) {
    let e = -1, d = 1e9
    for (const x of EXITS) if (this.blocked[x.id] <= 0 && (!this.exitsOpen || this.open[x.id])) { const k = dist2(x.x, x.z, o.x, o.z); if (k < d) { d = k; e = x.id } }
    if (e < 0) return
    this.cd.r = CD.block; this.blocked[e] = DUR.block; setExtra(EXITS[e].x, EXITS[e].z, 3, 40)
    this.sfx('block', o); this.play(o, 'radio', 0.8); this.fx.push({ k: 'banner', text: 'NAAKA LAG GAYA!', sub: `${EXITS[e].name} ${DUR.block} second ke liye band`, tone: 'good' })
  }

  private brainOfficer(o: Officer, dt: number) {
    const th = this.thief, r = this.rng, lv = this.level
    if (o.stun > 0) { const k = Math.exp(-5 * dt); o.vx *= k; o.vz *= k; return }
    if (o.state === 'STUNNED') this.setState(o, o.last ? 'SEARCH' : 'PATROL')
    o.think -= dt
    if (o.think <= 0) {
      const el = 0.1
      o.think = el
      o.sees = th.invuln <= 0.2 && this.canSee(o, th)
      const d = dist2(o.x, o.z, th.x, th.z)
      if (o.sees) {
        o.last = { x: th.x, y: th.y, z: th.z, vx: th.vx, vz: th.vz, t: this.t }
        if (o.state !== 'EAT' || o.bait <= 0) {
          o.aware = Math.min(1, o.aware + el * (d < 6 ? 5 : d < 12 ? 2.4 : 1.25) * (0.85 + lv * 0.5) * (th.crouch ? 0.55 : 1) * (0.6 + 0.4 * this.light(th)))
          if (o.aware >= 1 && o.state !== 'CHASE') {
            this.setState(o, 'CHASE'); o.chaseT = 0; o.puff = 0; this.stats.spotted++
            if (o.say <= 0) { o.say = 5; this.say(o, 'spot', true); this.sfx('spotted', o); this.sfx('whistle', o, 0.5) }
            for (const p of this.activeOfficers()) if (p !== o && (p.state === 'PATROL' || p.state === 'SEARCH') && dist2(p.x, p.z, o.x, o.z) < 34 + lv * 14) { p.last = { ...o.last }; this.setState(p, 'INVESTIGATE') }
          }
        }
      } else o.aware = Math.max(0, o.aware - el * (o.state === 'CHASE' ? 0.12 : 0.28))
      // Ears: footsteps, muffled by walls, give a rough spot to check.
      if (!o.sees && this.side === 'chor' && (o.state === 'PATROL' || o.state === 'SEARCH') && th.noise > 0 && th.invuln <= 0) {
        const r2 = th.noise * (0.8 + lv * 0.4)
        if (d < r2 && Math.abs(o.y - th.y) < 5 && d < r2 * (this.los(o, th) ? 1 : 0.6)) o.hear += el * (1.5 + 3 * (1 - d / r2)); else o.hear = Math.max(0, o.hear - el * 0.5)
        if (o.hear >= 1) { o.hear = 0; o.last = { x: th.x + r.range(-2.5, 2.5), y: th.y, z: th.z + r.range(-2.5, 2.5), vx: 0, vz: 0, t: this.t }; o.aware = Math.max(o.aware, 0.35); this.setState(o, 'INVESTIGATE') }
      }
      // Food first. Always food first.
      if (o.state !== 'EAT' && !(o.state === 'CHASE' && d < 2.2)) for (const b of this.baits) if (this.side === 'chor' && b.landed && !b.eaten && dist2(b.x, b.z, o.x, o.z) < 10 && Math.abs(b.y - o.y) < 2.5) {
        b.eaten = true; b.t = 0; this.setState(o, 'EAT'); o.goal = null; o.bait = 0; o.last = { x: b.x, y: b.y, z: b.z, vx: 0, vz: 0, t: this.t }; this.say(o, 'samosa'); break
      }
    }
    const jog = 5 + lv * 0.5, chase = 6.85 + lv * 0.4
    switch (o.state) {
      case 'PATROL': {
        if (!o.goal || o.stateT > 20) {
          const [sx, sz] = [[35, 30], [97, 30], [97, 85], [35, 85]][o.sector % 4], near = WAYPOINTS.filter(w => Math.abs(w[0] - sx) < 36 && Math.abs(w[1] - sz) < 34), w = r.pick(r.chance(0.22) ? WAYPOINTS : near)
          o.goal = { x: w[0], y: 0, z: w[1] }; o.stateT = 0; o.path = findPath(o, o.goal) ?? []
        }
        if (this.go(o, o.goal, 3 + lv * 0.5, dt)) { o.goal = null; if (r.chance(0.3)) { this.play(o, 'look', 1.4); o.stun = 0 } }
        break
      }
      case 'INVESTIGATE': {
        const l = o.last ?? o
        if (o.stateT < 9 && !this.go(o, { x: l.x, y: 'y' in l ? l.y : 0, z: l.z }, jog, dt)) break
        this.setState(o, 'SEARCH'); break
      }
      case 'CHASE': {
        o.chaseT += dt
        const lost = this.t - (o.last?.t ?? -9), l = o.last!
        if (th.hidden || lost > 0.45) {
          // Run to where the thief was heading when last seen, then search there.
          const lead = Math.min(0.9, lost), g = { x: clamp(l.x + l.vx * lead, 2, W - 2), y: l.y, z: clamp(l.z + l.vz * lead, 2, H - 2) }
          if (this.go(o, g, chase, dt, undefined, 0.4) || lost > 4.2) { this.setState(o, 'SEARCH'); if (o.say <= 0) { o.say = 4; this.say(o, 'lost') } }
          break
        }
        // A long chase leaves the constable gasping, which gives the player a natural opening.
        if (o.puff > 0) { o.puff -= dt; if (o.puff <= 0) o.chaseT = 0 }
        else if (o.chaseT > 7.5 + lv * 4) { o.puff = 2.4; this.sfx('pant', o); if (o.say <= 0) { o.say = 5; this.say(o, 'tired') } }
        const d = Math.hypot(th.x - o.x, th.z - o.z), rank = this.activeOfficers().filter(p => p.state === 'CHASE' && p.id < o.id).length
        // Second and third officers cut the corner instead of queueing behind the first.
        const lead = rank ? clamp(d * 0.13, 0, 1.6) : clamp(d * 0.04, 0, 0.35), n = nodeNear(l.x + l.vx * lead, l.y, l.z + l.vz * lead, 3), g = n >= 0 && lead > 0.2 ? nodePos(n) : { x: l.x, y: l.y, z: l.z }
        if (d < 3.4 && Math.abs(th.y - o.y) < 1 && raycast(o.x, o.y + 0.7, o.z, th.x, th.y + 0.7, th.z, false, 0.3) > 0.99) { this.steer(o, th.x - o.x, th.z - o.z, o.puff > 0 ? 4.6 : chase, dt); o.path = []; o.repath = 0 }
        else {
          // With the exits open, a back-up officer who is nearer the likely one heads it off.
          const cut = rank && d > 9 && this.exitsOpen ? this.likelyExit(l) : null
          if (cut && dist2(o.x, o.z, cut.x, cut.z) < dist2(l.x, l.z, cut.x, cut.z)) this.go(o, { x: cut.x - cut.dir[0] * 3, y: 0, z: cut.z - cut.dir[1] * 3 }, chase * o.boost, dt, undefined, 0.6)
          else this.go(o, g, (o.puff > 0 ? 4.6 : chase) * o.boost, dt, undefined, 0.3)
        }
        break
      }
      case 'SEARCH': {
        if (o.stateT > 9 + lv * 4) { this.setState(o, 'PATROL'); o.last = null; break }
        if (!o.goal) {
          const c = o.last ?? o
          // Sometimes pokes a hiding place near the last sighting. It is a guess, not knowledge.
          const spots = HIDES.filter(h => dist2(h.x, h.z, c.x, c.z) < 11)
          if (spots.length && o.searches < 2 && r.chance(0.3 + lv * 0.2)) { o.searches++; o.spot = r.pick(spots); const s = o.spot; this.setState(o, 'CHECK_SPOT'); o.spot = s; break }
          // Searchers fan out: favour where the thief was heading and skip corners a colleague has taken.
          const v = o.last, taken = this.activeOfficers().filter(p => p !== o && p.state === 'SEARCH' && p.goal).map(p => p.goal!)
          let near = WAYPOINTS.filter(w => dist2(w[0], w[1], c.x, c.z) < 22 && !taken.some(g => dist2(w[0], w[1], g.x, g.z) < 6))
          if (v && o.searches === 0) { const ahead = near.filter(w => (w[0] - c.x) * v.vx + (w[1] - c.z) * v.vz > 0); if (ahead.length) near = ahead }
          const w = near.length ? r.pick(near) : r.pick(WAYPOINTS)
          o.goal = { x: w[0], y: 0, z: w[1] }; o.path = findPath(o, o.goal) ?? []
        }
        if (o.actT > 0) { this.steer(o, 0, 0, 0, dt); o.yaw += Math.sin(this.t * 3 + o.id) * dt * 2; break }
        if (this.go(o, o.goal, jog - 0.4, dt)) { o.goal = null; this.play(o, 'look', 0.9) }
        break
      }
      case 'CHECK_SPOT': {
        const s = o.spot
        if (!s || o.stateT > 8) { this.setState(o, 'SEARCH'); break }
        const n = nodePos(nodeNear(s.x, 0, s.z, 4))
        if (o.bait <= 0) { if (this.go(o, n, jog, dt) || dist2(o.x, o.z, s.x, s.z) < 1.9) { o.bait = 0.75; if (o.say <= 0) { o.say = 4; this.say(o, 'check') } } break }
        this.steer(o, 0, 0, 0, dt); o.yaw = dampAngle(o.yaw, Math.atan2(s.x - o.x, s.z - o.z), 10, dt); this.play(o, 'grab', 0.2)
        o.bait -= dt
        if (o.bait <= 0) {
          o.bait = 0
          if (th.hidden === s) { this.leaveHide(); th.stun = 0.35; o.aware = 1; o.last = { x: th.x, y: 0, z: th.z, vx: 0, vz: 0, t: this.t }; this.setState(o, 'CHASE'); o.stun = 0.55; this.sfx('spotted', o); this.fx.push({ k: 'banner', text: 'PAKDE GAYE!', sub: 'Bhaag! Dabba khul gaya', tone: 'bad' }) }
          else { const l = o.last; this.setState(o, 'SEARCH'); o.searches = 2; o.last = l }
        }
        break
      }
      case 'EAT': {
        const l = o.last!
        if (o.bait <= 0) { if (this.go(o, l, 5.6, dt) || o.stateT > 5) { o.bait = 3.4; this.sfx('eat', o) } break }
        this.steer(o, 0, 0, 0, dt); o.bait -= dt
        if (o.bait <= 0) { o.bait = 0; o.aware = 0; o.last = null; this.setState(o, 'PATROL'); this.float(o, 'Dakaar...', '#ffffff') }
        break
      }
    }
  }

  /** The open exit the thief is best placed to be running for. */
  private likelyExit(l: { x: number; z: number; vx: number; vz: number }) {
    let best: (typeof EXITS)[number] | null = null, bs = -1e9
    for (const e of EXITS) if (this.open[e.id] && this.blocked[e.id] <= 0) {
      const d = dist2(e.x, e.z, l.x, l.z) || 1, s = ((e.x - l.x) * l.vx + (e.z - l.z) * l.vz) / d * 3 - d * 0.3
      if (s > bs) { bs = s; best = e }
    }
    return best
  }

  // ------------------------------------------------------------------ catching
  private stepGrab(dt: number, i: Input) {
    const th = this.thief
    if (th.out) return
    if (this.side === 'chor' && !this.auto) {
      let n = 0, close = 99
      for (const o of this.activeOfficers()) {
        const d = Math.hypot(o.x - th.x, o.z - th.z)
        if (Math.abs(o.y - th.y) > 1.6 || o.stun > 0 || o.state === 'EAT') continue
        if (o.state === 'CHASE') close = Math.min(close, d)
        if (d < 1.35 && !th.hidden && !th.dancing && (o.state === 'CHASE' || d < 0.9)) { n++; if (!o.act) this.play(o, 'grab', 0.2) }
      }
      if (n && th.invuln <= 0) th.grab += (dt / 0.62) * Math.min(1.6, 0.7 + n * 0.3); else th.grab = Math.max(0, th.grab - dt * 0.9)
      if (close < 2) this.nearFlag = this.t
      else if (close > 3.6 && this.nearFlag && this.t - this.nearFlag < 2.5 && th.grab < 0.3) { this.nearFlag = 0; this.stats.near++; this.sfx('near', th); this.float(th, 'BAAL BAAL BACHE! +10', '#7dffb2'); th.coins += 10; this.stats.coins += 10; this.style(th, 'NEAR MISS', 30); this.fx.push({ k: 'slow', t: 0.3 }) }
      if (th.grab >= 1) {
        if (this.mode === 'practice') this.practiceCaught()
        else if (th.slips > 0 && th.loot.length) this.slip()
        else { this.stats.catches++; this.finish('police', 'arrest'); this.say(th, 'caught') }
      }
      return
    }
    // Officer side (also the AI-vs-AI demo).
    let rate = 0
    for (const o of this.activeOfficers()) {
      const d = Math.hypot(o.x - th.x, o.z - th.z)
      if (Math.abs(o.y - th.y) < 1.7 && !th.hidden && !th.dancing && th.invuln <= 0 && o.stun <= 0 && d < (o.ai ? 1.35 : 2.15) && (o.ai ? o.state === 'CHASE' || this.side === 'police' : i.hold)) rate += o.ai ? 1 / 0.75 : 1 / 0.85
    }
    if (rate) this.arrest += dt * rate; else this.arrest = Math.max(0, this.arrest - dt * 0.55)
    if (this.arrest < 1) return
    this.arrest = 0
    if (th.slips > 0 && th.loot.length && (this.side === 'chor' || this.level > 0.25) && th.slips-- > 0) { th.slips++; this.slip(); return }
    this.caught()
  }
  private caught() {
    const th = this.thief
    this.stats.catches++
    this.say(th, 'caught'); this.say(this.officers[0], 'arrest')
    this.fx.push({ k: 'burst', x: th.x, y: 1.4, z: th.z, c: '#ffd23f', n: 26, up: 5 })
    this.fx.push({ k: 'stop', t: 0.12 })
    if (this.mode === 'practice') { th.out = true; this.respawn = 2; this.sfx('arrest'); this.fx.push({ k: 'banner', text: 'PAKAD LIYA!', sub: 'Naya chor aa raha hai', tone: 'good' }); return }
    if (this.mode === 'patrol') {
      th.out = true; this.sfx('arrest'); this.fx.push({ k: 'banner', text: `CHOR #${this.stats.catches} ANDAR!`, sub: '+12 second', tone: 'good' }, { k: 'slow', t: 0.5 }); this.timeLeft += 12; this.respawn = 2
    } else this.finish('police', 'arrest')
  }
  /** Practice never ends: shake off the officers and carry on. */
  private practiceCaught() {
    const th = this.thief
    th.grab = 0; th.invuln = 2.5
    this.sfx('arrest'); this.fx.push({ k: 'banner', text: 'PAKDE GAYE!', sub: 'Practice hai, bhaago phir se', tone: 'bad' }, { k: 'stop', t: 0.12 })
    for (const o of this.activeOfficers()) if (dist2(o.x, o.z, th.x, th.z) < 6) { o.stun = 2.5; o.aware = 0; o.last = null; this.setState(o, 'STUNNED') }
  }
  /** Sonic rules, desi edition: lose half the loot instead of the round. */
  private slip() {
    const th = this.thief
    th.slips--; th.grab = 0; this.arrest = 0; th.invuln = 1.7; th.stun = 0; th.stamina = Math.max(th.stamina, 0.6); th.tired = false
    this.stats.slips++
    const drop = Math.ceil(th.loot.length / 2)
    for (let k = 0; k < drop; k++) {
      const it = th.loot.pop()!, a = this.rng.range(0, Math.PI * 2)
      th.lootValue -= it.value; this.stats.loot--; this.stats.value -= it.value
      this.loot.push({ id: uid++, kind: LOOT_KINDS.indexOf(it), x: th.x, y: th.y + 1, z: th.z, taken: false, vx: Math.sin(a) * 4.5, vy: 6, vz: Math.cos(a) * 4.5, loose: true, lock: 1.1 })
    }
    this.sfx('slip', th); this.fx.push({ k: 'shake', v: 0.6 }, { k: 'slow', t: 0.45 }); this.say(th, 'slip')
    if (this.side === 'chor') this.fx.push({ k: 'banner', text: 'PHISAL KE NIKLE!', sub: th.slips ? `${th.slips} baar aur bach sakte ho` : 'Agli baar pakka jail', tone: 'bad' })
    for (const o of this.activeOfficers()) if (dist2(o.x, o.z, th.x, th.z) < 4) { const d = Math.max(0.3, dist2(o.x, o.z, th.x, th.z)); this.knock(o, (o.x - th.x) / d, (o.z - th.z) / d, 4, 3, 1.5) }
  }

  // ------------------------------------------------------------------ goal & modes
  private stepGoal(dt: number) {
    const th = this.thief
    if (!th.out && !th.hidden) for (const e of EXITS) if (this.open[e.id] && this.blocked[e.id] <= 0 && dist2(th.x, th.z, e.x, e.z) < e.r) {
      if (this.mode === 'patrol') { th.out = true; this.respawn = 2; this.timeLeft = Math.max(1, this.timeLeft - 10); this.sfx('lose'); this.fx.push({ k: 'banner', text: 'NIKAL GAYA!', sub: '-10 second. Agla chor aa raha hai', tone: 'bad' }) }
      else if (this.mode === 'practice') { th.loot.length = 0; th.lootValue = 0; this.exitsOpen = false; this.open.fill(false); for (const l of this.loot) l.taken = false; this.sfx('escape'); this.fx.push({ k: 'banner', text: 'NIKAL GAYE!', sub: 'Practice jaari hai', tone: 'good' }); if (this.side === 'police') { th.out = true; this.respawn = 2 } }
      else this.finish('chor', 'escape')
      return
    }
    if ((this.mode === 'patrol' || (this.mode === 'practice' && this.side === 'police')) && th.out) {
      this.respawn -= dt
      if (this.respawn <= 0) {
        const p = this.officers[0], w = this.rng.pick(WAYPOINTS.filter(k => { const d = dist2(k[0], k[1], p.x, p.z); return d > 30 && d < 60 }))
        this.thief = Object.assign(th, this.makeThief(w[0], w[1]), { id: th.id }); this.thiefNo++; this.arrest = 0
        this.exitsOpen = false; this.open.fill(false); this.prints.length = 0; this.clues.length = 0; this.radio.t = 0
        for (const l of this.loot) l.taken = false
        this.loot = this.loot.filter(l => !l.loose)
        this.picks = this.rng.shuffle([0, 1, 2, 3]).slice(0, 2)
        this.clue(w[0], w[1], 'npc', 'Naya chor dekha gaya'); this.sfx('siren')
      }
    }
    if (this.mode === 'survival') {
      const w = Math.floor(this.t / 24)
      if (w > this.wave) {
        this.wave = w
        if (this.on < MAX_OFFICERS) {
          const e = this.rng.pick(EXITS.filter(x => dist2(x.x, x.z, th.x, th.z) > 35)), o = this.officers[this.on++]
          Object.assign(o, { x: e.x, z: e.z, px: e.x, pz: e.z, last: { x: th.x, y: th.y, z: th.z, vx: 0, vz: 0, t: this.t } }); o.state = 'INVESTIGATE'; o.stateT = 0
          this.sfx('siren'); this.fx.push({ k: 'banner', text: `POLICE #${this.on} AA GAYI!`, sub: 'Zinda reh ke dikha', tone: 'bad' })
        }
        const free = this.loot.filter(l => l.taken && !l.loose)
        for (const l of this.rng.shuffle(free).slice(0, 5)) l.taken = false
        for (const c of this.coins) c.taken = false
        th.samosa = Math.min(3, th.samosa + 1); if (w % 2 === 0) th.smoke = Math.min(2, th.smoke + 1)
      }
    }
  }
  private stepKnown(dt: number) {
    this.knownCd -= dt
    if (this.knownCd > 0) return
    this.knownCd = 0.1
    const th = this.thief, k = this.lastKnown
    if (k) k.live = false
    if (th.out) { this.lastKnown = null; return }
    if (this.side === 'chor') {
      for (const o of this.activeOfficers()) if (o.last && o.state !== 'PATROL' && o.state !== 'EAT' && (!this.lastKnown || o.last.t >= this.lastKnown.t)) this.lastKnown = { x: o.last.x, y: o.last.y, z: o.last.z, t: o.last.t, live: o.sees }
    } else {
      const p = this.officers[0]
      if (!th.hidden && !th.dancing && dist2(p.x, p.z, th.x, th.z) < 30 * (0.5 + 0.5 * this.light(th)) && this.los(p, th)) this.lastKnown = { x: th.x, y: th.y, z: th.z, t: this.t, live: true }
    }
    if (this.lastKnown && this.t - this.lastKnown.t > 14) this.lastKnown = null
  }
  private stepPrompt() {
    const p = this.player, th = this.thief
    this.prompt = ''
    if (this.over || this.auto) return
    if (this.side === 'chor') {
      if (th.hidden) this.prompt = 'Bahar niklo'
      else if (th.dancing) this.prompt = 'Naachna band karo'
      else if (this.inBaraat(p, 1.2)) this.prompt = 'Baraat mein naacho'
      else if (this.nearestClimb(p)) this.prompt = 'Pipe se chadho'
      else { const h = this.nearestHide(p); if (h) this.prompt = 'Chhup jao' }
    } else {
      const d = Math.hypot(p.x - th.x, p.z - th.z), seen = !th.hidden && !th.out && d < 9 && this.los(p, th)
      if (seen && d < 2.2) this.prompt = 'Dabaye rakho: ARREST!'
      else if (seen && d < 6) this.prompt = 'Jhapat lo!'
      else if (this.nearestHide(p, 2.5)) this.prompt = 'Dabba check karo'
    }
  }

  // ------------------------------------------------------------------ items
  private stepItems(dt: number) {
    const th = this.thief, p = this.player
    for (const l of this.loot) {
      if (l.lock > 0) l.lock -= dt
      if (l.loose && !l.taken && (l.vy !== 0 || l.y > 4.2)) {
        l.vy -= 20 * dt; const nx = l.x + l.vx * dt, nz = l.z + l.vz * dt
        if (raycast(l.x, l.y + 0.3, l.z, nx, l.y + 0.3, nz) > 0.99) { l.x = nx; l.z = nz } else { l.vx *= -0.4; l.vz *= -0.4 }
        l.y += l.vy * dt; const floor = th.y > 3.5 && l.y > 3 ? 4 : 0
        if (l.y <= floor) { l.y = floor; l.vy = 0; if (floor === 0 && !isWalkable(l.x, l.z)) { const n = nodePos(nodeNear(l.x, 0, l.z)); l.x = n.x; l.z = n.z; l.y = n.y } }
      }
    }
    if (!this.over) for (const c of this.coins) if (!c.taken && Math.abs(p.y - c.y) < 1.4 && dist2(p.x, p.z, c.x, c.z) < 1) { c.taken = true; this.stats.coins += 5; th.coins += 5; this.sfx('coin', c) }
    for (const s of this.smokes) s.t += dt
    this.smokes = this.smokes.filter(s => s.t < s.life)
    for (const b of this.baits) {
      b.t += dt
      if (!b.landed) {
        b.vy -= 20 * dt; const nx = b.x + b.vx * dt, nz = b.z + b.vz * dt
        if (raycast(b.x, b.y, b.z, nx, b.y, nz) > 0.99) { b.x = nx; b.z = nz } else { b.vx *= -0.3; b.vz *= -0.3 }
        b.y += b.vy * dt
        const n = nodeNear(b.x, b.y, b.z, 3), g = n >= 0 && nodePos(n).y > 1 && b.y > 3 ? 4 : 0
        if (b.y <= g + 0.1) { b.y = g; b.landed = true; b.t = 0; if (this.side === 'chor') for (const o of this.activeOfficers()) if (o.state === 'PATROL' && dist2(o.x, o.z, b.x, b.z) < 16) { o.last = { x: b.x, y: b.y, z: b.z, vx: 0, vz: 0, t: this.t }; this.setState(o, 'INVESTIGATE') }; if (n >= 0) { const q = nodePos(n); if (!isWalkable(b.x, b.z) && g === 0) { b.x = q.x; b.z = q.z } } }
      } else if (this.side === 'police' && !this.auto && !b.eaten) {
        if (dist2(p.x, p.z, b.x, b.z) < 0.65 && Math.abs(p.y - b.y) < 0.5 && p.grounded && p.stun <= 0) { b.eaten = true; b.t = 90; p.stun = 0.85; p.vx *= 1.1; p.vz *= 1.1; this.arrest = 0; this.sfx('slip', p); this.fx.push({ k: 'shake', v: 0.4 }); this.float(p, 'Kele ka chhilka!', '#ffd23f') }
      }
    }
    this.baits = this.baits.filter(b => b.t < (b.eaten ? 5 : 14))
    for (const q of this.prints) q.t += dt
    while (this.prints.length && this.prints[0].t > 15) this.prints.shift()
    for (const c of this.clues) c.t += dt
    this.clues = this.clues.filter(c => c.t < c.life && !(c.t > 0.5 && dist2(c.x, c.z, p.x, p.z) < 4))
    if (this.radio.t > 0) {
      this.radio.t -= dt; this.radio.next -= dt
      if (this.radio.next <= 0) { this.radio.next = 1; this.radio.x = th.x + this.rng.range(-7, 7); this.radio.z = th.z + this.rng.range(-7, 7) }
    }
    for (const f of this.flocks) {
      if (f.t > 0) { f.t -= dt; continue }
      const run = (a: Agent) => a.speed > 4 && Math.abs(a.y - f.y) < 2 && dist2(a.x, a.z, f.x, f.z) < 3.2
      if (!th.hidden && run(th)) {
        f.t = 9; this.sfx('pigeon', f); this.clue(f.x, f.z, 'pigeon', 'Kabootar ude!')
        if (this.side === 'chor') for (const o of this.activeOfficers()) if (o.state === 'PATROL' && dist2(o.x, o.z, f.x, f.z) < 24) { o.last = { x: f.x, y: f.y, z: f.z, vx: 0, vz: 0, t: this.t }; this.setState(o, 'INVESTIGATE') }
      } else if (this.activeOfficers().some(run)) { f.t = 9; this.sfx('pigeon', f) }
    }
  }

  // ------------------------------------------------------------------ traffic
  private stepVehicles(dt: number) {
    if (this.jamT > 0) { this.jamT -= dt; if (this.jamT <= 0) { for (const b of this.jam) setExtra((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, 2, 0); this.jam = [] } }
    for (const v of this.vehicles) {
      v.ps = v.s
      if (v.max === 0) continue
      const x = v.s, halfL = v.type === 'taxi' ? 2.1 : 1.45
      let want = v.max, ahead = false
      const chk = (ax: number, az: number, r: number) => { const f = (ax - x) * v.dir; if (f > 0 && f < 6.5 + r && Math.abs(az - v.lane) < 0.95 + r) ahead = true }
      for (const n of this.npcs) chk(n.x, n.z, n.kind === 'cow' ? 0.4 : 0)
      if (this.thief.y < 1.5 && !this.thief.out) chk(this.thief.x, this.thief.z, 0)
      for (const o of this.activeOfficers()) chk(o.x, o.z, 0)
      for (const b of this.jam) chk((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, 0.6)
      for (const u of this.vehicles) if (u !== v && u.lane === v.lane && u.max > 0) chk(u.s, u.lane, 1.5)
      v.honk -= dt
      if (ahead) { if (!v.oneShot) want = 0; if (v.honk <= 0) { v.honk = this.rng.range(1.6, 3); this.sfx('horn', { x, y: 1, z: v.lane }) } }
      v.speed = damp(v.speed, want, want < v.speed ? 5 : 1.6, dt)
      v.s += v.speed * v.dir * dt
      if (v.s > W + 24 || v.s < -24) { if (v.oneShot) { v.max = 0; v.s = v.ps = OFF } else { v.s = v.dir > 0 ? -22 : W + 22; v.ps = v.s; v.max = this.rng.range(4.5, 7.5) } }
      for (const a of [this.thief, ...this.activeOfficers()]) {
        if (a.y > 1.4 || (a === this.thief && (this.thief.hidden || this.thief.out))) continue
        const dx = a.x - v.s, dz = a.z - v.lane
        if (Math.abs(dx) < halfL + a.r && Math.abs(dz) < 0.8 + a.r) {
          const sgn = dz >= 0 ? 1 : -1
          if (v.speed > 3.2 && a.stun <= 0) { this.knock(a, v.dir * 0.55, sgn, 6.5, 4.6, 0.75); this.sfx('thud', a); this.sfx('horn', a); if (a === this.player) { this.fx.push({ k: 'shake', v: 0.7 }, { k: 'say', who: a, text: 'Side de bhai!', hi: 'साइड दे भाई!' }) } }
          else a.z = v.lane + sgn * (0.8 + a.r)
        }
      }
    }
  }

  // ------------------------------------------------------------------ neighbours
  kidSpot(i: number): [number, number, number] {
    const c = this.cricket, [ox, oz, yaw] = ([[0, -6.5, 0], [0, 5.5, Math.PI], [0.2, 8, Math.PI], [-3.4, 0.5, 1.2], [3.6, -1.4, -1.6]] as const)[i % 5]
    return [c.x + ox, c.z + oz, yaw]
  }
  /** Ball position is a pure function of time, so hits are testable. Null while it is being fetched. */
  ball(): P3 | null {
    const c = this.cricket, p = c.t % 3.4
    if (p < 0.75) { const k = p / 0.75; return { x: c.x, y: 1.4 - k * 0.7 + Math.abs(Math.sin(k * 5)) * 0.25, z: c.z - 6 + k * 11 } }
    if (p < 2.2) { const k = (p - 0.75) / 1.45, a = Math.floor(c.t / 3.4) * 2.4 + 2.2; return { x: c.x + Math.sin(a) * k * 11, y: 0.7 + Math.sin(k * Math.PI) * 4.2, z: c.z + 5 + Math.cos(a) * k * 11 } }
    return null
  }
  private stepNpcs(dt: number) {
    const th = this.thief, r = this.rng
    const cr = this.cricket, prev = cr.t % 3.4
    cr.t += dt
    if (cr.event > 0) { cr.event -= dt; if (cr.event <= 0) { cr.x = 95; cr.z = 23 } }
    if (prev < 0.75 && cr.t % 3.4 >= 0.75) this.sfx('bat', { x: cr.x, y: 1, z: cr.z + 5 })
    const b = this.ball()
    if (b && cr.t % 3.4 > 0.8) for (const a of [th as Agent, ...this.activeOfficers()]) if (a.stun <= 0 && !(a === th && (th.hidden || th.out)) && Math.hypot(a.x - b.x, a.y + 0.9 - b.y, a.z - b.z) < 0.9) { a.stun = 0.5; this.sfx('thud', a); this.float(a, 'OUT HAI BHAI!', '#ff5fa2'); const k = this.npcs.find(n => n.kind === 'kid')!; this.say(k, 'kid'); cr.t += 1.4 }
    let kid = 0
    for (const n of this.npcs) {
      if (n.x < -100) continue
      n.cd -= dt; n.wait -= dt
      n.px = n.x; n.pz = n.z; n.py = n.y; n.pyaw = n.yaw; n.animT += dt
      if (n.actT > 0) { n.actT -= dt; if (n.actT <= 0) n.act = null }
      if (n.stun > 0) n.stun -= dt
      const d = th.hidden || th.out ? 99 : dist2(n.x, n.z, th.x, th.z)
      const x0 = n.x, z0 = n.z
      if (n.kind === 'dog') this.dog(n, d, dt)
      else if (n.kind === 'cow') { const dir = Math.floor(this.t / 40) % 2 ? -1 : 1; if (Math.sin(this.t * 0.4) > 0.2 && n.x > 34 && n.x < 98) { n.x += dir * dt * 0.45 } else if (n.x <= 34 || n.x >= 98) n.x += (65 - n.x) * dt * 0.02; n.yaw = dampAngle(n.yaw, (dir * Math.PI) / 2, 2, dt) }
      else if (n.kind === 'baraati') this.baraati(n, dt)
      else if (n.kind === 'kid') {
        const i = kid++, [hx, hz, yaw] = this.kidSpot(i), dx = hx - n.x, dz = hz - n.z, l = Math.hypot(dx, dz)
        if (l > 0.4) { const s = Math.min(l, 5.5 * dt); if (l > 20) { this.go(n, { x: hx, y: 0, z: hz }, 6, dt); this.integrate(n, dt) } else { n.x += (dx / l) * s; n.z += (dz / l) * s; n.yaw = dampAngle(n.yaw, Math.atan2(dx, dz), 10, dt) } } else { n.yaw = dampAngle(n.yaw, yaw, 8, dt); if (!n.act) { const p = cr.t % 3.4; if (i === 1 && p > 0.55 && p < 1.1) this.play(n, 'bat', 0.4); if (i === 0 && p < 0.1) this.play(n, 'throw', 0.35); if (i > 1 && p > 1 && p < 1.1) this.play(n, 'cheer', 0.9) } }
      } else if (n.kind === 'walker' && n.mode === 'walk' && n.stun <= 0) {
        if (!n.goal) { const w = r.pick(WAYPOINTS); n.goal = { x: w[0], y: 0, z: w[1] }; n.path = findPath(n, n.goal) ?? [] }
        if (n.act) this.steer(n, 0, 0, 0, dt)
        else if (this.go(n, n.goal, 1.5, dt, undefined, 3)) n.goal = null
        this.integrate(n, dt)
      } else {
        // Shuffle back home after being shoved.
        n.x = damp(n.x, n.home.x, 1.2, dt); n.z = damp(n.z, n.home.z, 1.2, dt)
        if (d < 9 && !n.act) n.yaw = dampAngle(n.yaw, Math.atan2(th.x - n.x, th.z - n.z), 6, dt); else if (!n.act) n.yaw = dampAngle(n.yaw, n.home.yaw, 3, dt)
      }
      n.speed = Math.hypot(n.x - x0, n.z - z0) / dt
      n.anim = n.stun > 0 ? 'stun' : n.act ?? (n.kind === 'baraati' ? 'dance' : n.speed > 3.4 ? 'run' : n.speed > 0.4 ? 'walk' : n.kind === 'uncle' ? 'sit' : 'idle')
      // Everyone notices a masked man sprinting past with a pressure cooker.
      if (d < 7 && n.kind !== 'cow' && n.kind !== 'dog' && !th.dancing) {
        n.saw = this.t; n.sawX = th.x + th.vx * 0.8; n.sawZ = th.z + th.vz * 0.8
        if (n.cd <= 0 && th.speed > 3 && d < 5.5) {
          n.cd = r.range(9, 14)
          this.say(n, n.kind === 'baraati' ? 'baraati' : n.kind)
          if (n.kind === 'aunty' || n.kind === 'watchman') { this.play(n, 'point', 1.6); this.alarm(n, n.kind === 'aunty' ? 26 : 20) } else if (n.kind !== 'uncle') this.play(n, 'cheer', 1)
          if (this.side === 'police') this.clue(n.sawX, n.sawZ, 'npc', 'Kisi ne chor dekha')
        }
      }
    }
  }
  private sendTo(e: { x: number; z: number }) {
    let b: Officer | null = null, d = 1e9
    for (const o of this.activeOfficers()) if ((o.state === 'PATROL' || o.state === 'SEARCH') && dist2(o.x, o.z, e.x, e.z) < d) { d = dist2(o.x, o.z, e.x, e.z); b = o }
    if (b) { b.last = { x: e.x, y: 0, z: e.z, vx: 0, vz: 0, t: this.t }; this.setState(b, 'INVESTIGATE') }
  }
  /** Shouting neighbours pull in one bored officer. */
  private alarm(n: Agent, range: number) {
    if (this.side !== 'chor') return
    let b: Officer | null = null, d = range
    for (const o of this.activeOfficers()) if ((o.state === 'PATROL' || o.state === 'SEARCH') && dist2(o.x, o.z, n.x, n.z) < d) { d = dist2(o.x, o.z, n.x, n.z); b = o }
    if (b) { b.last = { x: n.x, y: 0, z: n.z, vx: 0, vz: 0, t: this.t }; b.aware = Math.max(b.aware, 0.4); this.setState(b, 'INVESTIGATE') }
  }
  private dog(n: Npc, d: number, dt: number) {
    const th = this.thief
    if (n.mode === 'chase') {
      const bait = this.baits.find(b => b.landed && dist2(b.x, b.z, n.x, n.z) < 9)
      if (n.wait <= 0 || th.hidden || th.out || bait) { n.mode = 'idle'; n.goal = null; if (bait) this.play(n, 'eat', 3); return }
      if (d > 0.9) this.go(n, th, 7, dt, undefined, 0.35); else { this.steer(n, 0, 0, 0, dt); if (th.dogT <= 0) { this.float(th, 'Pant chhod!', '#ff5fa2') } th.dogT = 1 }
      this.integrate(n, dt)
      if (n.cd <= 0) { n.cd = 0.9; this.sfx('bark', n); if (this.rng.chance(0.35)) this.say(n, 'dog'); this.alarm(n, 22) }
      return
    }
    if (n.act) return
    if (d < 5 && th.speed > 5 && n.cd <= 0) { n.cd = 7; this.sfx('bark', n); this.say(n, 'dog'); n.yaw = Math.atan2(th.x - n.x, th.z - n.z); this.alarm(n, 14) }
    if (dist2(n.x, n.z, n.home.x, n.home.z) > 1.5) { this.go(n, { x: n.home.x, y: 0, z: n.home.z }, 2.4, dt, undefined, 1.5); this.integrate(n, dt) } else { n.vx = n.vz = 0 }
  }
  private baraati(n: Npc, dt: number) {
    const b = this.baraat, i = n.variant
    if (!b.on) return
    const row = Math.floor(i / 3), col = (i % 3) - 1
    const tx = b.x + col * 1.7 + Math.sin(this.t * 2.2 + i) * 0.35, tz = b.z + (row - 1.5) * 1.7 + Math.cos(this.t * 1.7 + i * 2) * 0.3
    n.x = damp(n.x, tx, 4, dt); n.z = damp(n.z, tz, 4, dt); n.y = 0
    n.yaw = i < 2 ? 0 : n.yaw + Math.sin(this.t * 1.3 + i * 1.9) * dt * 3
  }

  // ------------------------------------------------------------------ random events
  private stepEvents(dt: number) {
    const b = this.baraat
    if (b.on) {
      b.t -= dt; b.z += dt * 0.95 * (b.z < 50 && b.t > 0 ? 1 : 0.4)
      if (b.t <= 0) { b.on = false; for (const n of this.npcs) if (n.kind === 'baraati') { this.fx.push({ k: 'burst', x: n.x, y: 1, z: n.z, c: '#ffd23f', n: 3 }); n.x = n.px = OFF; n.z = n.pz = OFF - n.variant * 2 } }
    }
    this.nextEvent -= dt
    if (this.nextEvent > 0) return
    this.nextEvent = this.rng.range(15, 21)
    if (!this.bag.length) this.bag = this.rng.shuffle<EventKind>(['dog', 'traffic', 'cricket', 'aunty', 'power', 'auto', 'baraat', 'chai', 'fake', 'baraat'])
    this.trigger(this.bag.pop()!)
  }
  trigger(e: EventKind) {
    const r = this.rng, th = this.thief, p = this.player
    this.eventName = e
    const ban = (text: string, sub: string) => { this.fx.push({ k: 'banner', text, sub, tone: 'event' }); this.sfx('event') }
    switch (e) {
      case 'dog': {
        const n = this.npcs.filter(k => k.kind === 'dog').sort((a, b) => dist2(a.x, a.z, th.x, th.z) - dist2(b.x, b.z, th.x, th.z))[0]
        if (dist2(n.x, n.z, th.x, th.z) > 26) { const w = WAYPOINTS.filter(k => { const d = dist2(k[0], k[1], th.x, th.z); return d > 14 && d < 28 }); if (w.length) { const q = r.pick(w); n.x = n.px = q[0]; n.z = n.pz = q[1] } }
        n.mode = 'chase'; n.wait = 9; n.act = null; ban('SHERU PEECHHE PAD GAYA!', this.side === 'chor' ? 'Samosa phenko ya bhaago' : 'Bhaunkne ki awaaz follow karo'); if (this.side === 'police') this.clue(n.x, n.z, 'dog', 'Kutta bhaunka'); break
      }
      case 'traffic': {
        const x = p.x < 65 ? 88 : 42, k = [[x, 52], [x + 1.6, 55], [x - 1, 58]]
        this.jam = k.map(([a, z]) => ({ x0: a - 1.4, x1: a + 1.4, z0: z - 0.8, z1: z + 0.8, y0: 0, y1: 1.7 })); this.jamT = 16
        for (const [a, z] of k) setExtra(a, z, 2, 2.5)
        for (const o of [th as Agent, ...this.activeOfficers()]) for (const b of this.jam) if (o.x > b.x0 - 0.5 && o.x < b.x1 + 0.5 && o.z > b.z0 - 0.5 && o.z < b.z1 + 0.5) o.x = b.x1 + 0.6
        ban('TRAFFIC JAM!', 'Main road pe teen auto atke'); break
      }
      case 'cricket': this.cricket.x = 65; this.cricket.z = p.z > 55 ? 84 : 27; this.cricket.event = 17; ban('GULLY CRICKET FINAL!', 'Bachchon ne road block kar di'); break
      case 'aunty': {
        const n = this.npcs.filter(k => k.kind === 'aunty').sort((a, b) => dist2(a.x, a.z, th.x, th.z) - dist2(b.x, b.z, th.x, th.z))[0]
        if (th.hidden || th.dancing) { ban('AUNTY PATROL!', 'Aunty ko kuch nahi dikha'); break }
        n.yaw = Math.atan2(th.x - n.x, th.z - n.z); this.play(n, 'point', 3); this.fx.push({ k: 'say', who: n, text: 'Arre pakdo! Chor hai!', hi: 'अरे पकड़ो! चोर है!', loud: true })
        this.clue(th.x, th.z, 'npc', 'Aunty ne dekha'); if (this.side === 'chor') this.alarm(th, 45)
        ban('AUNTY NE DEKH LIYA!', this.side === 'chor' ? 'Ek hawaldar tumhari taraf aa raha hai' : 'Clue map pe hai'); break
      }
      case 'power': this.power = 13; this.sfx('power'); ban('BATTI GUL!', this.side === 'chor' ? 'Andhere mein police kam dekhti hai' : 'Torch on. Dhyaan se dekho'); break
      case 'auto': { const v = this.vehicles[4]; v.dir = r.chance(0.5) ? 1 : -1; v.s = v.ps = v.dir > 0 ? -20 : W + 20; v.max = 15; v.speed = 15; v.lane = 55; v.oneShot = true; ban('BRAKE FAIL TEMPO!', 'Main road se hato, side de bhai!'); break }
      case 'baraat':
        this.baraat = { on: true, x: 65, z: p.z > 55 ? 64 : 12, t: 34 }
        for (const n of this.npcs) if (n.kind === 'baraati') { n.x = n.px = 65 + ((n.variant % 3) - 1) * 1.7; n.z = n.pz = this.baraat.z - 4; n.cd = r.range(1, 9) }
        ban('BARAAT AA GAYI!', this.side === 'chor' ? 'Beech mein naacho, police pehchaan nahi paayegi' : 'Chor shayad baraat mein naach raha ho'); break
      case 'chai': { const n = this.npcs[0]; this.fx.push({ k: 'say', who: n, text: 'Bhai pehle chai ke paise de!', hi: 'भाई पहले चाय के पैसे दे!', loud: true }); p.stamina = 1; p.tired = false; ban('CHAI BREAK!', 'Stamina full. Ek cutting aur!'); break }
      case 'fake': {
        const w = r.pick(WAYPOINTS.filter(k => dist2(k[0], k[1], th.x, th.z) > 35))
        if (this.side === 'police') { this.clue(w[0], w[1], 'fake', 'Chor yahan dikha?'); ban('GUMNAAM TIP!', 'Sach bhi ho sakti hai, jhooth bhi') }
        else { for (const o of this.activeOfficers()) if (o.state !== 'CHASE') { o.last = { x: w[0], y: 0, z: w[1], vx: 0, vz: 0, t: this.t }; this.setState(o, 'INVESTIGATE') } ban('POLICE KO GALAT TIP!', 'Sab ulti dishaa mein bhaage') }
      }
    }
  }
  /** Highest suspicion of any officer, for the HUD. */
  suspicion() {
    let s = 0, chase = false
    for (const o of this.activeOfficers()) { if (!o.ai) continue; s = Math.max(s, o.state === 'CHASE' ? 1 : o.state === 'INVESTIGATE' || o.state === 'SEARCH' || o.state === 'CHECK_SPOT' ? Math.max(0.45, o.aware) : o.aware * 0.9); if (o.state === 'CHASE') chase = true }
    return { s, chase }
  }
}
