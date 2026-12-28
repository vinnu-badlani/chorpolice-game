import * as THREE from 'three'
import { footstep, listener, play, setAmbience, setAudio, setMusic, setSiren, setSpace, setVolume, speak, unlock, type Surface } from './audio/audio'
import { look as fx } from './render/postfx'
import { BOXES, CANOPIES, EXITS, PLANKS, STAIRS, cellAt } from './game/map'
import { clamp, damp, dampAngle, lerp, wrapAngle } from './game/math'
import { findPath } from './game/nav'
import { raycast, segBox } from './game/physics'
import { CD, QUOTA, Sim, STEP_DT } from './game/sim'
import { emptyInput, type Agent, type Mode, type Side } from './game/types'
import type { Stage } from './render/stage'
import { levelOf, useBanner, useHud, useStore, type Result } from './state/store'
import type { Overlay } from './ui/overlay'

const TEST = typeof location !== 'undefined' && location.hash === '#test'

/** Owns the running match: input, fixed-step loop, camera and effect dispatch. No React in here. */
class Engine {
  sim: Sim = new Sim({ side: 'chor', mode: 'quick', seed: 5, level: 0.5, auto: true, time: Infinity, env: useStore.getState().env })
  stage: Stage | null = null
  overlay: Overlay | null = null
  live = false; paused = false
  /** Seconds left in the 3-2-1 intro. */
  intro = 0
  input = emptyInput()
  keys = new Set<string>()
  stick = { x: 0, y: 0 }; sprintBtn = false; holdBtn = false; crouchBtn = false
  private stop = 0; private spaceT = 0; private partyT = 0
  yaw = 0; pitch = 0.42; lookT = 9; touch = false
  private acc = 0; private slow = 0; private trauma = 0; private hudT = 0; private camD = 7; private camP = 0.42; private focus = new THREE.Vector3(65, 1, 55); private stepD = 0; private wonPlayed = false; private menuT = 0; private lastCount = 9; private lead = new THREE.Vector3()
  private seed = 1
  private shifted = false

  demo() {
    this.live = false; this.paused = false
    this.sim = new Sim({ side: 'chor', mode: 'quick', seed: 11 + (this.seed++ % 50), level: 0.4, auto: true, time: Infinity, env: useStore.getState().env })
    setSiren(0); setSpace(0, 0); fx.speed = fx.danger = fx.hidden = fx.cine = 0
    this.sim.thief.slips = 99
    this.stage?.setSim(this.sim, useStore.getState())
  }
  start(side: Side, mode: Mode) {
    const st = useStore.getState(), lv = levelOf(st.xp).level
    const level = mode === 'championship' ? [0.1, 0.3, 0.5, 0.75, 1][(st.champ?.round ?? 1) - 1] : mode === 'survival' ? 0.3 : mode === 'patrol' ? 0.15 : mode === 'practice' ? 0 : Math.max(0, Math.min(0.75, (lv - 1) * 0.07 + st.form))
    unlock()
    const seed = TEST ? 4242 : (Math.random() * 1e9) | 0
    this.sim = new Sim({ side, mode, seed, level, env: st.env })
    this.stop = 0; this.partyT = 0; this.crouchBtn = false
    this.stage?.setShow(null); this.stage?.setSim(this.sim, st); this.overlay?.clear()
    const p = this.sim.player
    // Face the longest open line of sight that also leaves the camera room behind.
    let best = 0, by = 0
    for (let a = 0; a < 16; a++) { const y = (a / 16) * Math.PI * 2, sx = Math.sin(y), sz = Math.cos(y), d = raycast(p.x, 1.2, p.z, p.x + sx * 24, 1.2, p.z + sz * 24) + raycast(p.x, 1.6, p.z, p.x - sx * 7, 3.6, p.z - sz * 7) * 1.5; if (d > best + 0.02) { best = d; by = y } }
    p.yaw = p.pyaw = this.yaw = by; this.pitch = this.camP = 0.42; this.camD = 7; this.focus.set(p.x, p.y + 1.35, p.z); this.lead.set(0, 0, 0)
    this.live = true; this.paused = false; this.intro = TEST ? 0.5 : 3.2; this.lastCount = 9; this.acc = 0; this.slow = 0; this.trauma = 0; this.wonPlayed = false; this.input = emptyInput(); this.keys.clear(); this.stick.x = this.stick.y = 0; this.sprintBtn = this.holdBtn = false
    useBanner.setState({ text: '' }); this.pushHud(); useStore.getState().go('playing')
  }
  setPaused(v: boolean) { if (!this.live || (v && this.sim.over)) return; this.paused = v; useStore.getState().go(v ? 'paused' : 'playing'); if (v && document.pointerLockElement) document.exitPointerLock() }
  press(k: 'jump' | 'act' | 'q' | 'f' | 'r') { if (this.live && !this.paused && this.intro <= 0) this.input[k] = true }
  look(dx: number, dy: number) { const s = useStore.getState().settings.sens; this.yaw -= dx * s; this.pitch = clamp(this.pitch + dy * s, 0.12, 1.15); this.lookT = 0 }

  private readInput() {
    const k = this.keys, i = this.input
    let x = this.stick.x + (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0), y = this.stick.y + (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0)
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l }
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw)
    i.mx = -c * x + s * y; i.mz = s * x + c * y
    i.sprint = this.sprintBtn || k.has('ShiftLeft') || k.has('ShiftRight'); i.crouch = this.crouchBtn || k.has('KeyC') || k.has('ControlLeft'); i.hold = this.holdBtn || k.has('KeyE')
    return l
  }

  frame(real: number, cam: THREE.PerspectiveCamera) {
    const dt = Math.min(real, TEST ? 1 : 0.1), st = useStore.getState()
    if (this.shifted) { cam.clearViewOffset(); this.shifted = false }
    let alpha = 1
    if (this.live && !this.paused) {
      if (this.intro > 0) { this.intro -= dt; const c = Math.ceil(this.intro); if (c !== this.lastCount && c <= 3 && c > 0) play('tick'); if (this.intro <= 0) { play('whistle'); this.input = emptyInput() } this.lastCount = c }
      const moving = this.readInput()
      this.slow = Math.max(0, this.slow - dt)
      this.stop = Math.max(0, this.stop - dt)
      if (this.intro <= 0 && this.stop <= 0) {
        this.acc += dt * (this.slow > 0 ? 0.3 : 1)
        let n = 0
        while (this.acc >= STEP_DT && n++ < (TEST ? 60 : 7)) { this.sim.step(STEP_DT, this.input); this.acc -= STEP_DT }
        if (this.acc > STEP_DT) this.acc = 0
        alpha = this.acc / STEP_DT
        this.autoLook(moving, dt); this.steps(dt)
      }
      this.fx(); this.hudT -= dt
      if (this.hudT <= 0) { this.hudT = 0.1; this.pushHud() }
      const o = this.sim.over
      if (o && !this.wonPlayed && o.t > 0.5) { this.wonPlayed = true; const w = o.winner === this.sim.side || (this.sim.mode === 'patrol' && this.sim.stats.catches > 0); play(w ? 'win' : 'lose'); if (w) { const p = this.sim.player; this.stage?.burst(p.x, p.y + 2, p.z, '#fff', 70, 6) } }
      if (o && o.t > 2.7) { this.live = false; if (document.pointerLockElement) document.exitPointerLock(); st.finish(this.result()) }
      const sus = this.sim.side === 'chor' ? this.sim.suspicion() : { chase: !this.sim.thief.hidden && Math.hypot(this.sim.thief.x - this.sim.player.x, this.sim.thief.z - this.sim.player.z) < 14, s: 0.4 }
      setMusic(!o, sus.chase ? 1 : Math.max(this.sim.timeLeft < 30 ? 0.6 : 0.18, sus.s * 0.5), !o && this.sim.side === 'chor' && this.sim.thief.hidden !== null)
      this.mood(dt, sus.chase)
      this.follow(cam, dt, alpha)
    } else if (this.live) { this.follow(cam, 0.0001, 1); setSiren(0) }
    else {
      fx.speed = fx.danger = fx.hidden = 0; fx.cine = 0
      this.menuT += dt; this.acc += dt; let n = 0
      while (this.acc >= STEP_DT && n++ < 4) { this.sim.step(STEP_DT, emptyInput()); this.acc -= STEP_DT }
      if (this.acc > STEP_DT) this.acc = 0
      alpha = this.acc / STEP_DT; this.sim.fx.length = 0
      if (this.sim.over || this.sim.t > 90) this.demo()
      setMusic(st.screen !== 'over', 0.1); this.menuCam(cam, dt, st.screen, alpha)
    }
    setAmbience(this.paused ? 0.2 : 1)
    listener.x = this.focus.x; listener.z = this.focus.z; listener.yaw = this.yaw
    this.stage?.update(this.paused || this.stop > 0 ? 0 : dt * (this.slow > 0 ? 0.35 : 1), alpha, cam, this.focus)
    this.overlay?.update(dt, cam, this)
  }

  /** Phones have no spare thumb while sprinting, so the camera swings behind the runner by itself. */
  private autoLook(moving: number, dt: number) {
    this.lookT += dt
    const p = this.sim.player
    if (moving < 0.3 || p.speed < 2 || this.lookT < (this.touch ? 0.9 : 1.6)) return
    const d = wrapAngle(Math.atan2(p.vx, p.vz) - this.yaw)
    if (Math.abs(d) < 2.5) this.yaw += d * (1 - Math.exp(-(this.touch ? 1.7 : 1.15) * dt))
    this.pitch = damp(this.pitch, 0.42, 0.8, dt)
  }
  private surface(a: Agent): Surface {
    const on = (b: { x0: number; x1: number; z0: number; z1: number }) => a.x > b.x0 && a.x < b.x1 && a.z > b.z0 && a.z < b.z1
    if (a.y > 3.5) return PLANKS.some(on) ? 'wood' : 'roof'
    if (this.sim.env === 'barsaat') return 'wet'
    if (STAIRS.some(on)) return 'roof'
    const c = cellAt(a.x, a.z)
    return c === 'g' ? 'grass' : c === '=' || /[1-4]/.test(c) ? 'road' : 'paver'
  }
  private steps(dt: number) {
    const p = this.sim.player
    this.stepD += p.grounded && !this.sim.thief.hidden && p.slideT <= 0 ? p.speed * dt : 0
    if (this.stepD > (p.speed > 7 ? 1.9 : 1.45)) {
      this.stepD = 0
      const s = this.surface(p)
      footstep(s, p.crouch ? 0.18 : p.speed > 7 ? 1 : 0.6, p.speed > 7)
      if (p.speed > 7) this.stage?.burst(p.x, p.y + 0.1, p.z, s === 'wet' ? '#b9cbe8' : s === 'grass' ? '#7ab84e' : '#d9b888', 2, 0.9)
    }
    if (p.slideT > 0 && Math.random() < 0.6) this.stage?.burst(p.x, p.y + 0.1, p.z, this.sim.env === 'barsaat' ? '#b9cbe8' : '#d9b888', 2, 1.2)
  }
  /** Screen effects, siren, reverb and celebrations: everything that follows the state of the chase. */
  private mood(dt: number, chase: boolean) {
    const s = this.sim, p = s.player, th = s.thief, o = s.over, chor = s.side === 'chor', shake = useStore.getState().settings.shake
    const sprint = p.speed > 7.6 && !o ? 1 : 0
    fx.speed = damp(fx.speed, shake ? sprint * (chase ? 0.85 : 0.45) + (p.slideT > 0 ? 0.3 : 0) : 0, 5, dt)
    fx.danger = damp(fx.danger, o ? 0 : chor ? Math.max(th.grab, chase ? 0.22 : 0) : s.arrest * 0.4, 8, dt)
    fx.hidden = damp(fx.hidden, chor && th.hidden && !o ? 1 : 0, 6, dt)
    fx.cine = damp(fx.cine, o || this.intro > 1.2 ? 1 : 0, 4, dt)
    fx.focusDist = this.camD
    // Siren from the closest pursuer (or, playing police, from your own back-up).
    let best: Agent | null = null, bd = 40
    if (!o) for (const c of s.activeOfficers()) if (c !== p && c.state === 'CHASE') { const d = Math.hypot(c.x - p.x, c.z - p.z); if (d < bd) { bd = d; best = c } }
    if (best) {
      const dx = best.x - p.x, dz = best.z - p.z, d = bd || 1
      setSiren((1 - bd / 40) ** 1.5, (dx * -Math.cos(this.yaw) + dz * Math.sin(this.yaw)) / d, -((best.vx - p.vx) * dx + (best.vz - p.vz) * dz) / d, !s.los(best, p))
    } else setSiren(0)
    this.spaceT -= dt
    if (this.spaceT <= 0) {
      this.spaceT = 0.25
      let walls = 0
      for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (raycast(p.x, p.y + 1.2, p.z, p.x + x * 7, p.y + 1.2, p.z + z * 7) < 0.99) walls++
      setSpace(walls >= 3 ? 0.5 : walls === 2 ? 0.3 : 0.07, s.env === 'barsaat' ? 1 : 0)
    }
    // Fireworks over a clean getaway.
    if (o && o.reason === 'escape' && o.winner === s.side && (this.partyT -= dt) <= 0 && o.t < 2.4) {
      this.partyT = 0.16
      this.stage?.burst(p.x + (Math.random() - 0.5) * 8, p.y + 3 + Math.random() * 3, p.z + (Math.random() - 0.5) * 8, '#fff', 34, 3.5)
    }
  }
  private fx() {
    const set = useStore.getState().settings, q = this.sim.fx
    for (const f of q) switch (f.k) {
      case 'sfx': play(f.s, f.x, f.z, f.v, f.x !== undefined && f.z !== undefined && raycast(this.focus.x, this.focus.y, this.focus.z, f.x, (f.y ?? 0) + 1.2, f.z, true) < 0.99); break
      case 'say': { const w = f.who, d = Math.hypot(w.x - this.focus.x, w.z - this.focus.z); if (d < 34 || f.loud) { this.overlay?.say(w, f.text); speak(f.text, f.hi, this.voice(w), clamp(1.1 - d / 34, f.loud ? 0.35 : 0, 1), f.loud) } break }
      case 'float': this.overlay?.float(f.text, f.x, f.y, f.z, f.c); break
      case 'banner': useBanner.setState(s => ({ id: s.id + 1, text: f.text, sub: f.sub, tone: f.tone })); break
      case 'burst': this.stage?.burst(f.x, f.y, f.z, f.c, f.n, f.up); break
      case 'shake': if (set.shake) this.trauma = Math.min(1, this.trauma + f.v); break
      case 'slow': this.slow = Math.max(this.slow, f.t); break
      case 'stop': this.stop = Math.max(this.stop, f.t); break
    }
    q.length = 0
  }
  private voice(a: Agent) { const n = this.sim.npcs.find(k => k === a); return n ? (n.kind === 'aunty' ? 1.55 : n.kind === 'kid' ? 1.9 : n.kind === 'uncle' ? 0.8 : 1 + (n.variant % 3) * 0.12) : a === this.sim.thief ? 1.25 : 0.75 + (a.id % 4) * 0.08 }

  private follow(cam: THREE.PerspectiveCamera, dt: number, alpha: number) {
    const p = this.sim.player, x = lerp(p.px, p.x, alpha), y = lerp(p.py, p.y, alpha), z = lerp(p.pz, p.z, alpha), tall = cam.aspect < 1
    this.lead.x = damp(this.lead.x, clamp(p.vx, -9, 9) * 0.1, 3, dt); this.lead.z = damp(this.lead.z, clamp(p.vz, -9, 9) * 0.1, 3, dt)
    this.focus.x = damp(this.focus.x, x + this.lead.x, 16, dt); this.focus.z = damp(this.focus.z, z + this.lead.z, 16, dt); this.focus.y = damp(this.focus.y, y + (p.crouch ? 0.95 : 1.35), p.grounded ? 9 : 6, dt)
    if (Math.hypot(this.focus.x - x, this.focus.z - z) > 6) this.focus.set(x, y + 1.35, z)
    let yaw = this.yaw, want = tall ? 8.4 : 7, pitch = Math.max(0.1, this.pitch - (tall ? 0.1 : 0))
    if (this.intro > 0) { const k = clamp(this.intro / 3.2, 0, 1), e = k * k; yaw += e * 2.6; want = lerp(want, 4.2, e); pitch = lerp(pitch, 0.18, e) }
    if (this.sim.over) { yaw += this.sim.over.t * 0.5; want = 4.6; pitch = 0.28 }
    // Pull in on walls; if that gets too close in a gully, lift the camera instead of clipping.
    const f = this.focus, ray = (pi: number, ya = yaw) => { const h = Math.cos(pi) * want, dx = -Math.sin(ya) * h, dy = Math.sin(pi) * want, dz = -Math.cos(ya) * h; let k = raycast(f.x, f.y, f.z, f.x + dx, f.y + dy, f.z + dz, true, 0.28); for (const c of CANOPIES) if (Math.abs(c.x0 - f.x) < 12 && Math.abs(c.z0 - f.z) < 12) k = Math.min(k, segBox(f.x, f.y, f.z, dx, dy, dz, c, 0.15)); return k * want }
    let bd = ray(pitch), bp = pitch
    if (bd < want * 0.72) for (const a of [0.2, 0.4, 0.62, 0.85, 1.05]) { const q = Math.min(1.45, pitch + a), d = ray(q); if (d > bd + 0.5) { bd = d; bp = q } if (d > want * 0.72) break }
    // Boxed in from behind and above (a tea stall, say): swing towards the clearer side.
    if (bd < 2.6 && !this.sim.over && this.intro <= 0) { const l = ray(bp, yaw + 0.7), r = ray(bp, yaw - 0.7); if (Math.max(l, r) > bd + 0.4) this.yaw += (l > r ? 1 : -1) * 2.6 * dt }
    this.camP = damp(this.camP, bp, 5, dt)
    const d = Math.max(0.9, Math.min(bd, ray(this.camP)) - 0.12); this.camD = d < this.camD ? damp(this.camD, d, 26, dt) : damp(this.camD, d, 4, dt)
    const h = Math.cos(this.camP) * this.camD
    cam.position.set(f.x - Math.sin(yaw) * h, Math.max(0.4, f.y + Math.sin(this.camP) * this.camD), f.z - Math.cos(yaw) * h)
    this.trauma = Math.max(0, this.trauma - dt * 1.5)
    const s = this.trauma ** 2, t = performance.now() / 1000
    cam.lookAt(f.x, f.y + (tall ? 0.95 : 0.35), f.z)
    if (s > 0) { cam.position.x += Math.sin(t * 47) * s * 0.35; cam.position.y += Math.sin(t * 61) * s * 0.3; cam.rotateZ(Math.sin(t * 53) * s * 0.05) }
    const fast = p.speed > 7.6 ? 1 : 0, base = tall ? 66 : 56, fov = damp(cam.fov, base + fast * 9 - (this.slow > 0 ? 8 : 0), 5, dt)
    if (Math.abs(fov - cam.fov) > 0.01) { cam.fov = fov; cam.updateProjectionMatrix() }
  }
  private menuCam(cam: THREE.PerspectiveCamera, dt: number, screen: string, alpha: number) {
    const st = this.stage, tall = cam.aspect < 1
    if (cam.fov !== 45) { cam.fov = 45; cam.updateProjectionMatrix() }
    const podium = screen === 'select' || screen === 'almari'
    if (podium && st) {
      const solo = screen === 'almari'; st.gap = tall ? 0.78 : 1.35; st.solo = solo ? useStore.getState().side : null; st.spin = solo ? Math.sin(this.menuT * 0.8) * 0.6 : 0
      // Fit the performers into whatever window the menu layout leaves free.
      const box = document.querySelector('.halves')?.getBoundingClientRect(), w = innerWidth, h = innerHeight, r = box && box.height > 40 ? box : { left: 0, top: h * 0.1, width: w, height: h * 0.5 }
      const tan = Math.tan(0.3927), d = Math.max(3.6, 2.5 / (2 * tan * (r.height / h)), (solo ? 1 : st.gap + 0.72) / (tan * cam.aspect * (r.width / w)))
      this.focus.set(65, 1, 40.4); cam.position.set(65 + Math.sin(this.menuT * 0.4) * 0.12, 1.35, 40.4 + d); cam.lookAt(65, 1.04, 40.4)
      cam.setViewOffset(w, h, w / 2 - (r.left + r.width / 2), h / 2 - (r.top + r.height / 2), w, h); this.shifted = true
      return
    }
    // Drone shot over the running AI chase.
    const th = this.sim.thief, x = lerp(th.px, th.x, alpha), z = lerp(th.pz, th.z, alpha), a = this.menuT * 0.09
    this.focus.x = damp(this.focus.x, x, 1.1, dt); this.focus.z = damp(this.focus.z, z, 1.1, dt); this.focus.y = 1
    cam.position.set(this.focus.x + Math.sin(a) * 19, 15.5, this.focus.z + Math.cos(a) * 19); cam.lookAt(this.focus.x, tall ? 3 : 1, this.focus.z)
    this.yaw = dampAngle(this.yaw, a + Math.PI, 3, dt)
  }

  pushHud() {
    const s = this.sim, p = s.player, th = s.thief, o = s.officers[0], chor = s.side === 'chor', near = chor ? Math.min(99, ...s.activeOfficers().map(q => Math.hypot(q.x - p.x, q.z - p.z))) : 0
    const see = !chor && !th.hidden && !th.out && Math.hypot(th.x - p.x, th.z - p.z) < 30 && s.los(p, th), sus = chor ? s.suspicion() : { s: 0, chase: false }, cl = s.clues[s.clues.length - 1]
    useHud.setState({
      time: s.timeLeft === Infinity ? s.t : Math.max(0, s.timeLeft), loot: th.loot.length, value: th.lootValue, quota: QUOTA, coins: s.stats.coins, suspicion: sus.s, chase: sus.chase, hidden: !!th.hidden, dancing: th.dancing, grab: th.grab, slips: th.slips, stamina: p.stamina, tired: p.tired,
      q: s.cd.q / (chor ? CD.smoke : CD.whistle), f: s.cd.f / (chor ? CD.samosa : CD.radio), r: s.cd.r / CD.block, smoke: th.smoke, samosa: th.samosa, dist: chor ? near : see || s.radio.t > 0 ? Math.round(Math.hypot(th.x - p.x, th.z - p.z) / (see ? 1 : 5)) * (see ? 1 : 5) : -1, arrest: s.arrest, exits: s.exitsOpen, prompt: s.prompt,
      noise: Math.min(1, th.noise / 13), visibility: th.hidden || th.dancing ? 0 : s.light(th) * (th.crouch ? 0.6 : 1), combo: s.combo.t > 0 ? s.combo.n : 0, crouch: p.crouch, clue: cl ? cl.text : '', radio: s.radio.t, power: s.power > 0, catches: s.stats.catches, officers: s.on, dive: Math.max(0, o.diveCd) / CD.dive, seen: see, known: !!cl, near: chor ? near < 6 : see,
    })
  }
  private result(): Result {
    const s = this.sim, q = s.stats, won = s.mode === 'survival' ? q.time >= 60 : s.mode === 'patrol' ? q.catches > 0 : s.over!.winner === s.side, left = s.timeLeft === Infinity ? 0 : s.timeLeft
    const score = Math.round(s.mode === 'survival' ? q.time * 10 + q.value + q.style : s.mode === 'patrol' ? q.catches * 500 + q.coins * 2 : s.side === 'chor' ? (won ? 300 + left * (s.mode === 'challenge' ? 20 : 6) + q.value : q.value * 0.4) + q.coins * 2 + q.near * 50 + q.dances * 60 + q.style : (won ? 600 + left * 10 : 60) + q.coins * 2 + q.dives * 5)
    return { side: s.side, mode: s.mode, won, reason: s.over!.reason, stats: { ...q }, score }
  }
}
export const engine = new Engine()

// Keep the mixer in step with the settings screen.
const mix = (s: ReturnType<typeof useStore.getState>['settings']) => { for (const k of ['music', 'sfx', 'voice'] as const) { setVolume(k, s[`${k}Vol`]); setAudio(k, s[k]) } }
useStore.subscribe((s, p) => { if (s.settings !== p.settings) mix(s.settings) })
mix(useStore.getState().settings)

export function bindKeys() {
  const map: Record<string, 'jump' | 'act' | 'q' | 'f' | 'r'> = { Space: 'jump', KeyE: 'act', KeyQ: 'q', KeyF: 'f', KeyR: 'r' }
  const down = (e: KeyboardEvent) => {
    if (e.code === 'Escape' || e.code === 'KeyP') { if (engine.live) { e.preventDefault(); if (!e.repeat) engine.setPaused(!engine.paused) } return }
    if (!engine.live || engine.paused) return
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault()
    engine.keys.add(e.code); if (!e.repeat && map[e.code]) engine.press(map[e.code])
  }
  const up = (e: KeyboardEvent) => engine.keys.delete(e.code), blur = () => { engine.keys.clear(); engine.stick.x = engine.stick.y = 0; engine.sprintBtn = engine.holdBtn = engine.crouchBtn = false }
  const hide = () => { if (document.hidden) { blur(); engine.setPaused(true) } }
  addEventListener('keydown', down); addEventListener('keyup', up); addEventListener('blur', blur); document.addEventListener('visibilitychange', hide)
  return () => { removeEventListener('keydown', down); removeEventListener('keyup', up); removeEventListener('blur', blur); document.removeEventListener('visibilitychange', hide) }
}
if (TEST) Object.assign(window, { engine, useStore, useHud, EXITS, BOXES, findPath })
