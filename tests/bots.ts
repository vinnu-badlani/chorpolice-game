/** Stand-ins for a human: they only press buttons, they never touch simulation state. */
import { EXITS, LOOT_KINDS, WAYPOINTS } from '../src/game/map'
import { dist2 } from '../src/game/math'
import { findPath, type P3 } from '../src/game/nav'
import { Sim, STEP_DT } from '../src/game/sim'
import { emptyInput, type Input } from '../src/game/types'

class Bot {
  path: P3[] = []; next = 0; goal = ''; i: Input = emptyInput()
  walk(s: Sim, to: P3, key: string, avoid?: P3[]) {
    const p = s.player
    if (this.goal !== key || s.t > this.next) { this.goal = key; this.next = s.t + 0.6; this.path = findPath(p, to, { avoid, avoidR: 9 }) ?? [] }
    while (this.path.length && dist2(p.x, p.z, this.path[0].x, this.path[0].z) < 0.6) this.path.shift()
    const q = this.path[0] ?? to, l = dist2(p.x, p.z, q.x, q.z) || 1
    this.i.mx = (q.x - p.x) / l; this.i.mz = (q.z - p.z) / l
  }
}
export class ChorBot extends Bot {
  tgt = -1
  act(s: Sim) {
    const i = this.i, th = s.thief, near = s.activeOfficers().filter(o => dist2(o.x, o.z, th.x, th.z) < 17 && o.state !== 'EAT' && s.los(th, o)), chase = s.activeOfficers().filter(o => o.state === 'CHASE' && dist2(o.x, o.z, th.x, th.z) < 13)
    i.act = i.q = i.f = i.jump = false; i.sprint = false
    if (th.hidden) { i.mx = i.mz = 0; if (!near.length && th.hideT > 3) i.act = true; return i }
    const avoid = near.map(o => ({ x: o.x, y: 0, z: o.z }))
    let exit = s.exitsOpen ? EXITS.filter(e => s.open[e.id]).sort((a, b) => dist2(a.x, a.z, th.x, th.z) - dist2(b.x, b.z, th.x, th.z) + near.reduce((k, o) => k - dist2(o.x, o.z, a.x, a.z) + dist2(o.x, o.z, b.x, b.z), 0) * 0.5)[0] : null
    if (exit) this.walk(s, { x: exit.x, y: 0, z: exit.z }, 'exit' + exit.id, avoid)
    else {
      let l = s.loot.find(k => k.id === this.tgt && !k.taken)
      if (!l || chase.length) l = s.loot.filter(k => !k.taken && k.lock <= 0).sort((a, b) => c(a) - c(b))[0]
      function c(k: { x: number; y: number; z: number; kind: number }) { return dist2(k.x, k.z, th.x, th.z) + k.y * 3 - LOOT_KINDS[k.kind].value * 0.05 + near.reduce((q, o) => q + Math.max(0, 20 - dist2(o.x, o.z, k.x, k.z)) * 2, 0) }
      if (l) { this.tgt = l.id; this.walk(s, l, 'l' + l.id, avoid) }
    }
    const d = Math.min(99, ...chase.map(o => dist2(o.x, o.z, th.x, th.z)))
    if (d < 9) i.sprint = true
    if (d < 3 && s.cd.q <= 0) i.q = true
    else if (d < 7 && d > 4 && s.cd.f <= 0) i.f = true
    if (chase.length && !near.length && s.nearestHide(th)) i.act = true
    return i
  }
}
export class PoliceBot extends Bot {
  look = 0; wp = 0
  act(s: Sim) {
    const i = this.i, o = s.officers[0], th = s.thief, d = dist2(o.x, o.z, th.x, th.z), see = !th.out && !th.hidden && d < 32 && s.los(o, th)
    i.act = i.q = i.f = i.r = false; i.hold = false; i.sprint = false
    if (see) {
      this.walk(s, th, 'thief'); if (s.t > this.next - 0.35) this.next = 0
      i.sprint = d > 3; i.hold = d < 2.2
      if (d > 2.3 && d < 4.6 && o.diveCd <= 0) i.act = true
      return i
    }
    if (s.exitsOpen && s.cd.r <= 0) i.r = true
    if (s.cd.f <= 0) i.f = true
    if (s.cd.q <= 0) i.q = true
    const pr = s.prints.at(-1), cl = s.clues.at(-1)
    const t = s.radio.t > 0 ? { x: s.radio.x, y: 0, z: s.radio.z } : pr && pr.t < 6 && dist2(pr.x, pr.z, o.x, o.z) < 25 ? pr : cl ? { x: cl.x, y: 0, z: cl.z } : { x: WAYPOINTS[this.wp % 60][0], y: 0, z: WAYPOINTS[this.wp % 60][1] }
    if (s.t > this.look) { this.look = s.t + 6; this.wp += 17 }
    this.walk(s, t, 'c' + Math.round(t.x) + ',' + Math.round(t.z)); i.sprint = dist2(t.x, t.z, o.x, o.z) > 14
    return i
  }
}
export function playRound(s: Sim, bot: { act(s: Sim): Input }, onStep?: (s: Sim) => void, max = 400) {
  while (!s.over && s.t < max) { s.step(STEP_DT, bot.act(s)); s.fx.length = 0; onStep?.(s) }
  return s
}
