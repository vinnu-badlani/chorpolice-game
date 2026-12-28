import * as THREE from 'three'
import type { engine as Eng } from '../engine'
import { EXITS } from '../game/map'
import type { Agent } from '../game/types'

const V = new THREE.Vector3()
interface Bubble { el: HTMLDivElement; who: Agent | null; t: number }
interface Float { el: HTMLDivElement; x: number; y: number; z: number; t: number }
interface Marker { el: HTMLDivElement; lab: HTMLElement; arr: HTMLElement }

/** Speech bubbles, score pops and off-screen arrows: pooled DOM moved by transform only. */
export class Overlay {
  private bubbles: Bubble[] = []; private floats: Float[] = []; private marks: Marker[] = []; private w = 1; private h = 1
  constructor(root: HTMLDivElement) {
    const mk = (c: string) => { const e = document.createElement('div'); e.className = c; e.style.display = 'none'; root.append(e); return e }
    for (let i = 0; i < 6; i++) this.bubbles.push({ el: mk('bubble'), who: null, t: 0 })
    for (let i = 0; i < 8; i++) this.floats.push({ el: mk('pop'), x: 0, y: 0, z: 0, t: 9 })
    for (let i = 0; i < 3; i++) { const el = mk('mark'), arr = document.createElement('i'), lab = document.createElement('b'); el.append(arr, lab); this.marks.push({ el, lab, arr }) }
    new ResizeObserver(() => { this.w = root.clientWidth; this.h = root.clientHeight }).observe(root)
    this.w = root.clientWidth; this.h = root.clientHeight
  }
  clear() { for (const b of this.bubbles) { b.who = null; b.el.style.display = 'none' } for (const f of this.floats) { f.t = 9; f.el.style.display = 'none' } for (const m of this.marks) m.el.style.display = 'none' }
  say(who: Agent, text: string) {
    const b = this.bubbles.find(k => k.who === who) ?? this.bubbles.find(k => !k.who) ?? this.bubbles.reduce((a, c) => (c.t > a.t ? c : a))
    b.who = who; b.t = 0; b.el.textContent = text
  }
  float(text: string, x: number, y: number, z: number, c: string) { const f = this.floats.reduce((a, b) => (b.t > a.t ? b : a)); Object.assign(f, { x, y, z, t: 0 }); f.el.textContent = text; f.el.style.color = c }
  private put(el: HTMLElement, x: number, y: number, z: number, cam: THREE.Camera, dy = 0, s = 1, pad = 0): boolean {
    V.set(x, y, z).project(cam)
    if (V.z > 1 || Math.abs(V.x) > 1.05 || Math.abs(V.y) > 1.1) { el.style.display = 'none'; return false }
    let px = (V.x * 0.5 + 0.5) * this.w; const py = (-V.y * 0.5 + 0.5) * this.h + dy
    if (pad) px = Math.max(pad, Math.min(this.w - pad, px))
    el.style.display = 'block'; el.style.transform = `translate(${px.toFixed(1)}px,${py.toFixed(1)}px) translate(-50%,-100%) scale(${s.toFixed(2)})`
    return true
  }
  update(dt: number, cam: THREE.PerspectiveCamera, e: typeof Eng) {
    const s = e.sim, on = e.live && !e.paused
    for (const b of this.bubbles) if (b.who) { b.t += dt; if (b.t > 2.6 || !e.live) { b.who = null; b.el.style.display = 'none'; continue } const n = b.who as Agent & { kind?: string }, top = n.kind === 'dog' ? 1.2 : n.kind === 'kid' ? 1.5 : 2.05; this.put(b.el, b.who.x, b.who.y + top, b.who.z, cam, 0, Math.min(1, b.t * 9) * (1 + Math.max(0, 0.18 - b.t) * 0.9), 74) }
    for (const f of this.floats) if (f.t < 1.5) { f.t += dt; if (f.t >= 1.5) { f.el.style.display = 'none'; continue } if (this.put(f.el, f.x, f.y, f.z, cam, -f.t * 46, f.t < 0.12 ? 0.5 + f.t * 6 : 1.2 - Math.min(0.2, f.t), 80)) f.el.style.opacity = String(Math.min(1, (1.5 - f.t) * 2.5)) }
    const p = s.player, T: { x: number; y: number; z: number; text: string; c: string }[] = []
    if (on && !s.over && e.intro <= 0) {
      if (s.exitsOpen) for (const x of EXITS) if (s.open[x.id]) T.push({ x: x.x, y: 2.6, z: x.z, text: s.blocked[x.id] > 0 ? `NAAKA ${Math.ceil(s.blocked[x.id])}s` : `${x.name} ${Math.round(Math.hypot(x.x - p.x, x.z - p.z))}m`, c: s.blocked[x.id] > 0 ? '#ff2f55' : s.side === 'chor' ? '#16b866' : '#ff8a1f' })
      if (s.side === 'chor' && !s.exitsOpen) { let b = null, d = 1e9; for (const l of s.loot) if (!l.taken) { const k = Math.hypot(l.x - p.x, l.z - p.z) + Math.abs(l.y - p.y) * 2; if (k < d) { d = k; b = l } } if (b && d > 5) T.push({ x: b.x, y: b.y + 1.4, z: b.z, text: `${b.y > 1 ? 'Chhat pe maal' : 'Maal'} ${Math.round(d)}m`, c: '#e8a200' }) }
      if (s.side === 'police') { const c = s.clues[s.clues.length - 1]; if (s.radio.t > 0) T.push({ x: s.radio.x, y: 2, z: s.radio.z, text: 'Radio: chor idhar kahin', c: '#1596c9' }); else if (c) T.push({ x: c.x, y: 2.4, z: c.z, text: `${c.text} ${Math.round(Math.hypot(c.x - p.x, c.z - p.z))}m`, c: '#e8a200' }) }
    }
    this.marks.forEach((m, i) => {
      const q = T[i]
      if (!q) { m.el.style.display = 'none'; return }
      m.el.style.display = 'flex'; if (m.lab.textContent !== q.text) m.lab.textContent = q.text
      V.set(q.x, q.y, q.z).applyMatrix4(cam.matrixWorldInverse); const behind = V.z > 0
      V.applyMatrix4(cam.projectionMatrix)
      let x = V.x, y = V.y
      if (behind) { x = -x; y = -Math.abs(y) - 1 }
      const mx = 1 - (m.el.offsetWidth + 18) / this.w, my = 1 - (this.h < 480 ? 215 : 340) / this.h, k = Math.max(Math.abs(x) / mx, Math.abs(y) / my), off = k > 1 || behind
      if (off) { const n = behind ? Math.max(k, 1) : k; x /= n; y /= n }
      const ang = off ? Math.atan2(V.x * (behind ? -1 : 1) * this.w, (behind ? -1 : V.y) * this.h) : Math.PI
      m.el.style.background = q.c; m.el.style.transform = `translate(${((x * 0.5 + 0.5) * this.w).toFixed(1)}px,${((-y * 0.5 + 0.5) * this.h).toFixed(1)}px) translate(-50%,-50%)`
      m.arr.style.transform = `rotate(${ang.toFixed(2)}rad)`
    })
  }
}
