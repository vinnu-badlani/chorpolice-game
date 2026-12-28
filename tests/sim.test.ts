import { describe, expect, it } from 'vitest'
import { BOUNCERS, CLIMBS, EXITS, HIDES } from '../src/game/map'
import { findPath, isWalkable } from '../src/game/nav'
import { dist2 } from '../src/game/math'
import { Sim, STEP_DT } from '../src/game/sim'
import { emptyInput, type EventKind, type Input, type Mode, type Side } from '../src/game/types'
import { ChorBot, PoliceBot, playRound } from './bots'

const mk = (side: Side, mode: Mode = 'quick', seed = 1, level = 0) => new Sim({ side, mode, seed, level })
const run = (s: Sim, t: number, f: (i: Input) => void = () => {}) => { for (let k = 0; k < t / STEP_DT; k++) { const i = emptyInput(); f(i); s.step(STEP_DT, i) } }
const put = (a: { x: number; y: number; z: number; px: number; py: number; pz: number }, x: number, z: number, y = 0) => Object.assign(a, { x, z, y, px: x, pz: z, py: y })
const clearCops = (s: Sim) => s.officers.forEach((o, i) => { put(o, 8 + i, 8); o.state = 'PATROL' })

describe('movement', () => {
  it('walks, sprints faster, drains and refills stamina', () => {
    const s = mk('chor'); clearCops(s); put(s.thief, 20, 55); run(s, 1, i => { i.mx = 1 }); const a = s.thief.x - 20
    put(s.thief, 20, 55); run(s, 1, i => { i.mx = 1; i.sprint = true }); expect(s.thief.x - 20).toBeGreaterThan(a * 1.25); expect(s.thief.stamina).toBeLessThan(0.75)
    run(s, 3); expect(s.thief.stamina).toBe(1)
  })
  it('jumps, lands, and never passes through a house', () => {
    const s = mk('chor'); clearCops(s); put(s.thief, 22, 15); let top = 0
    for (let k = 0; k < 240; k++) { const i = emptyInput(); i.mx = 1; i.sprint = true; i.jump = k === 5; s.step(STEP_DT, i); top = Math.max(top, s.thief.y) }
    expect(top).toBeGreaterThan(1); expect(s.thief.x).toBeLessThan(25); expect(s.thief.y).toBe(0)
  })
  it('climbs the outside stairs to a terrace', () => { const s = mk('chor'); clearCops(s); put(s.thief, 40.75, 9); run(s, 1.4, i => { i.mz = 1 }); expect(s.thief.y).toBeGreaterThan(3.9) })
  it('khatiya launches the player onto a terrace', () => { const s = mk('chor'); clearCops(s); const b = BOUNCERS.find(k => k.x === 41.1)!; put(s.thief, b.x, b.z); run(s, 1.3, i => { i.mx = -1 }); expect(s.thief.y).toBe(4); expect(s.stats.bounces).toBe(1) })
})
describe('chor', () => {
  it('opens two exits at eight pieces of loot and wins by reaching one', () => {
    const s = mk('chor'); clearCops(s)
    for (const l of s.loot.slice(0, 8)) { put(s.thief, l.x, l.z, l.y); run(s, 0.05); clearCops(s) }
    expect(s.thief.loot.length).toBe(8); expect(s.open.filter(Boolean).length).toBe(2)
    const e = EXITS[s.picks[0]]; put(s.thief, e.x, e.z); run(s, 0.05); expect(s.over).toMatchObject({ winner: 'chor', reason: 'escape' })
  })
  it('loses when the clock runs out', () => { const s = mk('chor'); clearCops(s); s.timeLeft = 0.1; run(s, 0.3); expect(s.over).toMatchObject({ winner: 'police', reason: 'time' }) })
  it('is arrested when empty-handed, but slips free with loot', () => {
    const grab = (loot: boolean) => { const s = mk('chor'); clearCops(s); put(s.thief, 65, 55); if (loot) { s.thief.loot = [{ name: 'x', value: 50 }, { name: 'y', value: 50 }]; s.thief.lootValue = 100 } put(s.officers[0], 65, 56); s.officers[0].state = 'CHASE'; s.officers[0].last = { x: 65, y: 0, z: 55, vx: 0, vz: 0, t: 0 }; run(s, 1.4); return s }
    expect(grab(false).over).toMatchObject({ winner: 'police', reason: 'arrest' })
    const s = grab(true); expect(s.over).toBeNull(); expect(s.thief.slips).toBe(1); expect(s.thief.loot.length).toBe(1)
  })
  it('hidden and unseen means the AI has no idea', () => {
    const s = mk('chor'), h = HIDES[3]; clearCops(s); put(s.thief, h.x + 1.3, h.z); run(s, 0.05, i => { i.act = true }); expect(s.thief.hidden).toBe(h)
    put(s.officers[0], h.x + 4, h.z); s.officers[0].yaw = -Math.PI / 2; s.officers[0].state = 'PATROL'; expect(s.canSee(s.officers[0], s.thief)).toBe(false); expect(s.officers[0].last).toBeNull()
  })
  it('smoke stuns nearby officers, samosa makes one stop and eat', () => {
    const s = mk('chor'); clearCops(s); put(s.thief, 65, 55); put(s.officers[0], 65, 57.5); run(s, 0.05, i => { i.q = true }); expect(s.officers[0].stun).toBeGreaterThan(1); expect(s.thief.smoke).toBe(1)
    const q = mk('chor'); clearCops(q); put(q.thief, 40, 55); q.thief.yaw = Math.PI / 2; run(q, 0.02, i => { i.f = true }); expect(q.thief.samosa).toBe(2); put(q.officers[0], 55, 55); q.officers[0].yaw = -Math.PI / 2; let ate = false; for (let k = 0; k < 300; k++) { q.step(STEP_DT, emptyInput()); ate ||= q.officers[0].state === 'EAT' } expect(ate).toBe(true)
  })
})
describe('police', () => {
  it('arrests by holding interact next to the thief', () => { const s = mk('police'); put(s.thief, 65, 55); s.thief.stun = 9; put(s.officers[0], 65, 56.2); run(s, 1.5, i => { i.hold = true }); expect(s.over).toMatchObject({ winner: 'police', reason: 'arrest' }) })
  it('cannot arrest without the button', () => { const s = mk('police'); put(s.thief, 65, 55); s.thief.stun = 9; put(s.officers[0], 65, 56.2); run(s, 1.5); expect(s.over).toBeNull() })
  it('dive tackles from range', () => { const s = mk('police'); put(s.thief, 65, 55); s.thief.stun = 1; put(s.officers[0], 65, 58.4); s.officers[0].yaw = Math.PI; run(s, 0.03, i => { i.act = true }); run(s, 0.4); expect(s.arrest).toBeGreaterThan(0.1); expect(s.stats.dives).toBe(1) })
  it('loses if the thief gets out', () => { const s = mk('police'); s.openExits(); const e = EXITS[s.picks[0]]; put(s.thief, e.x, e.z); run(s, 0.05); expect(s.over).toMatchObject({ winner: 'chor', reason: 'escape' }) })
  it('a road block shuts the exit', () => { const s = mk('police'); s.openExits(); const e = EXITS[s.picks[0]]; put(s.officers[0], e.x - e.dir[0] * 9, e.z - e.dir[1] * 9); run(s, 0.03, i => { i.r = true }); expect(s.blocked[e.id]).toBeGreaterThan(10); put(s.thief, e.x, e.z); run(s, 0.1); expect(s.over).toBeNull() })
  it('whistle flushes a hidden thief, radio gives only an approximate spot, bins can be searched', () => {
    const s = mk('police'), h = HIDES[2]; put(s.thief, h.x, h.z); s.thief.hidden = h; s.thief.state = 'HIDE'; put(s.officers[0], h.x + 5, h.z); run(s, 0.03, i => { i.q = true }); expect(s.thief.hidden).toBeNull()
    run(s, 0.05, i => { i.f = true }); expect(s.radio.t).toBeGreaterThan(4); expect(dist2(s.radio.x, s.radio.z, s.thief.x, s.thief.z)).toBeLessThan(10.5)
    const q = mk('police'); put(q.thief, h.x, h.z); q.thief.hidden = h; q.thief.state = 'HIDE'; q.thief.hideT = -9; put(q.officers[0], h.x + 1.6, h.z); run(q, 0.02, i => { i.act = true }); run(q, 0.6); expect(q.thief.hidden).toBeNull()
  })
})
describe('events, modes and full rounds', () => {
  it('every random event runs on both sides without breaking the match', () => {
    for (const side of ['chor', 'police'] as const) for (const e of ['dog', 'traffic', 'cricket', 'aunty', 'power', 'auto', 'baraat', 'chai', 'fake'] as EventKind[]) { const s = mk(side, 'quick', 9); if (side === 'chor') clearCops(s); s.trigger(e); run(s, 6); expect(Number.isFinite(s.player.x + s.player.z + s.thief.x), side + e).toBe(true) }
  })
  it('dancing in the baraat hides you in plain sight', () => { const s = mk('chor'); clearCops(s); s.trigger('baraat'); put(s.thief, s.baraat.x, s.baraat.z + 1); run(s, 0.05, i => { i.act = true }); expect(s.thief.dancing).toBe(true); put(s.officers[0], s.thief.x, s.thief.z + 5); s.officers[0].yaw = Math.PI; expect(s.canSee(s.officers[0], s.thief)).toBe(false) })
  it('survival keeps adding officers, patrol respawns thieves', () => {
    const s = mk('chor', 'survival'); s.thief.slips = 99; run(s, 50, () => { s.thief.grab = 0; s.thief.invuln = 1 }); expect(s.on).toBe(4)
    const p = mk('police', 'patrol'); put(p.thief, 65, 55); p.thief.stun = 9; put(p.officers[0], 65, 56.2); run(p, 1.5, i => { i.hold = true }); expect(p.stats.catches).toBe(1); expect(p.over).toBeNull(); run(p, 3); expect(p.thief.out).toBe(false)
  })
  it('same seed, same round', () => { const a = playRound(mk('chor', 'quick', 77), new ChorBot()), b = playRound(mk('chor', 'quick', 77), new ChorBot()); expect([a.over, a.stats]).toEqual([b.over, b.stats]) })
  it('both sides are winnable and always finish', () => {
    let c = 0, p = 0
    for (let k = 0; k < 14; k++) { const a = playRound(mk('chor', 'quick', 500 + k, 0.4), new ChorBot()), b = playRound(mk('police', 'quick', 500 + k, 0.4), new PoliceBot()); expect(a.over && b.over).toBeTruthy(); if (a.over!.winner === 'chor') c++; if (b.over!.winner === 'police') p++ }
    expect(c).toBeGreaterThan(7); expect(p).toBeGreaterThan(7)
  })
})

describe('parkour and stealth', () => {
  it('crouching passes under a gully pipe that stops a standing player', () => {
    const go = (crouch: boolean) => { const s = mk('chor'); clearCops(s); put(s.thief, 22.5, 28.6); run(s, 1.2, i => { i.mz = 1; i.crouch = crouch }); return s }
    expect(go(false).thief.z).toBeLessThan(29.6)
    expect(go(true).thief.z).toBeGreaterThan(31)
  })
  it('cannot stand up underneath a pipe', () => { const s = mk('chor'); clearCops(s); put(s.thief, 22.5, 30); s.thief.crouch = true; s.thief.h = 0.9; run(s, 0.2); expect(s.thief.crouch).toBe(true) })
  it('slides when crouch is tapped at a sprint', () => { const s = mk('chor'); clearCops(s); put(s.thief, 20, 55); run(s, 0.7, i => { i.mx = 1; i.sprint = true }); run(s, 0.1, i => { i.mx = 1; i.sprint = true; i.crouch = true }); expect(s.thief.anim).toBe('slide'); expect(s.stats.slides).toBe(1) })
  it('vaults a bench instead of walking into it', () => {
    const s = mk('chor'); clearCops(s); put(s.thief, 53.9, 47.6); let vaulted = false
    for (let k = 0; k < 90; k++) { const i = emptyInput(); i.mz = 1; i.sprint = true; s.step(STEP_DT, i); vaulted ||= s.thief.anim === 'vault' }
    expect(vaulted).toBe(true); expect(s.thief.z).toBeGreaterThan(49.8); expect(s.stats.vaults).toBeGreaterThan(0)
  })
  it('every drainpipe starts on the street and ends on a roof', () => {
    for (const c of CLIMBS) {
      const s = mk('chor'); clearCops(s); put(s.thief, c.x, c.z); run(s, 0.05, i => { i.act = true }); expect(s.thief.move?.kind, `${c.x},${c.z}`).toBe('climb'); run(s, 1.5); expect(s.thief.y, `${c.x},${c.z}`).toBe(4)
      expect(isWalkable(c.x, c.z), `foot ${c.x},${c.z}`).toBe(true)
      expect(findPath({ x: c.tx, y: 4, z: c.tz }, { x: 65, y: 0, z: 55 }), `down ${c.x},${c.z}`).not.toBeNull()
    }
  })
  it('patrolling officers hear sprinting behind them but not sneaking', () => {
    const go = (quiet: boolean) => { const s = mk('chor'); clearCops(s); const o = s.officers[0]; put(s.thief, 30, 55); put(o, 26, 55); o.yaw = -Math.PI / 2; let heard = false; run(s, 1.4, i => { i.mx = quiet ? 0.2 : 1; i.sprint = !quiet; i.crouch = quiet; o.stun = 0; put(o, 26, 55); o.yaw = -Math.PI / 2 }); heard = o.state === 'INVESTIGATE'; return heard }
    expect(go(false)).toBe(true); expect(go(true)).toBe(false)
  })
  it('night shortens sight except under a lamp', () => {
    const s = new Sim({ side: 'chor', mode: 'quick', seed: 1, level: 0, env: 'raat' })
    expect(s.light({ x: 30, y: 0, z: 55 })).toBeLessThan(0.5); expect(s.light({ x: 85.8, y: 0, z: 84 })).toBe(1)
  })
  it('practice never ends and time challenge pays seconds for loot', () => {
    const p = mk('chor', 'practice'); clearCops(p); put(p.thief, 65, 55); put(p.officers[0], 65, 56); p.officers[0].state = 'CHASE'; p.officers[0].last = { x: 65, y: 0, z: 55, vx: 0, vz: 0, t: 0 }; run(p, 2); expect(p.over).toBeNull()
    const c = mk('chor', 'challenge'); clearCops(c); const l = c.loot[0], before = c.timeLeft; put(c.thief, l.x, l.z, l.y); run(c, 0.05); expect(c.timeLeft).toBeGreaterThan(before + 6)
  })
})
