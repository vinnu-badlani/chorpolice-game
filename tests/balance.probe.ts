import { it } from 'vitest'
import { Sim } from '../src/game/sim'
import { ChorBot, PoliceBot, playRound } from './bots'
it('balance', () => {
  for (const level of [0, 0.5, 1]) for (const side of ['chor', 'police'] as const) {
    const res: Record<string, number> = {}; let time = 0, steps = 0, spotted = 0, slips = 0, hides = 0, loot = 0, st = 0
    const N = 40, t0 = performance.now(), sw: Record<string, number> = {}
    let stuck = 0
    for (let k = 0; k < N; k++) {
      const s = new Sim({ side, mode: 'quick', seed: 100 + k, level }), hist = new Map<number, [number, number, number]>()
      const prev = s.officers.map(o => o.state)
      playRound(s, side === 'chor' ? new ChorBot() : new PoliceBot(), q => {
        steps++
        for (const o of q.activeOfficers()) { if (!o.ai) continue
          if (o.state !== prev[o.sector]) { sw[o.state] = (sw[o.state] ?? 0) + 1; prev[o.sector] = o.state }
          const h = hist.get(o.id); if (!h || Math.hypot(h[0] - o.x, h[1] - o.z) > 0.5 || !['PATROL', 'INVESTIGATE', 'CHASE'].includes(o.state) || o.stun > 0) hist.set(o.id, [o.x, o.z, q.t]); else if (q.t - h[2] > 4) { stuck++; if (stuck < 6) console.log('stuck', o.state, o.x.toFixed(1), o.y.toFixed(1), o.z.toFixed(1), JSON.stringify(o.goal), JSON.stringify(o.path[0])); hist.set(o.id, [o.x, o.z, q.t]) }
        }
        if (side === 'police' && !q.thief.hidden && q.thief.stun <= 0) { const h = hist.get(-1), t = q.thief; if (!h || Math.hypot(h[0] - t.x, h[1] - t.z) > 0.5) hist.set(-1, [t.x, t.z, q.t]); else if (q.t - h[2] > 4) { st++; if (st < 6) console.log('thief stuck', t.state, t.x.toFixed(1), t.y.toFixed(1), t.z.toFixed(1), JSON.stringify(t.goal), JSON.stringify(t.path[0]), t.target); hist.set(-1, [t.x, t.z, q.t]) } }
      })
      const key = `${s.over?.winner}/${s.over?.reason}`; res[key] = (res[key] ?? 0) + 1; time += s.stats.time; spotted += s.stats.spotted; slips += s.stats.slips; hides += s.stats.hides; loot += s.stats.loot
    }
    console.log(side, level, JSON.stringify(res), 'avgT', (time / N).toFixed(0), 'spot', (spotted / N).toFixed(1), 'slips', (slips / N).toFixed(1), 'hides', (hides / N).toFixed(1), 'loot', (loot / N).toFixed(1), 'ms/step', ((performance.now() - t0) / steps).toFixed(3), 'stuck', stuck, st, JSON.stringify(sw))
  }
}, 300000)
