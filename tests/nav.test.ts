import { describe, expect, it } from 'vitest'
import { BOUNCERS, EXITS, HIDES, LAYOUT, LOOT_SPOTS, PIGEONS, WAYPOINTS } from '../src/game/map'
import * as nav from '../src/game/nav'
import { Rng, dist2 } from '../src/game/math'

describe('map and navigation', () => {
  it('has a rectangular layout', () => LAYOUT.forEach((r, i) => expect(r.length, 'row ' + i).toBe(26)))
  it('reaches every loot spot, hide spot, exit and waypoint', () => {
    const s = { x: 65, y: 0, z: 55 }, bad: string[] = []
    const chk = (n: string, x: number, y: number, z: number, tol: number) => {
      const id = nav.nodeNear(x, y, z), p = id < 0 ? null : nav.nodePos(id)
      if (!p || dist2(p.x, p.z, x, z) > tol || Math.abs(p.y - y) > 0.6 || !nav.findPath(s, { x, y, z })) bad.push(`${n} ${x},${y},${z} -> ${JSON.stringify(p)}`)
    }
    LOOT_SPOTS.forEach(([x, y, z]) => chk('loot', x, y, z, 0.8))
    HIDES.forEach(h => chk('hide ' + h.type, h.x, 0, h.z, 2.2))
    EXITS.forEach(e => chk('exit', e.x, 0, e.z, 1.2))
    WAYPOINTS.forEach(([x, z]) => chk('wp', x, 0, z, 0.9))
    BOUNCERS.forEach(b => chk('bounce', b.x, 0, b.z, 1.2))
    PIGEONS.forEach(([x, y, z]) => chk('pigeon', x, y, z, 1))
    expect(bad).toEqual([])
  })
  it('A* cost equals Dijkstra cost', () => {
    const r = new Rng(7)
    for (let i = 0; i < 50; i++) {
      const a = r.pick(WAYPOINTS), b = r.pick(WAYPOINTS)
      nav.findPath({ x: a[0], y: 0, z: a[1] }, { x: b[0], y: 0, z: b[1] }); const c = nav.lastCost
      nav.findPath({ x: a[0], y: 0, z: a[1] }, { x: b[0], y: 0, z: b[1] }, { dijkstra: true })
      expect(c).toBeCloseTo(nav.lastCost, 2)
    }
  })
  it('climbs to every terrace group', () => {
    for (const [x, z] of [[32, 13], [32, 46], [98, 65], [98, 96], [29, 63]]) expect(nav.findPath({ x: 65, y: 0, z: 55 }, { x, y: 4, z })!.at(-1)!.y).toBe(4)
  })
})
