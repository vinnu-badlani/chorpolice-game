import type { Anim } from '../game/types'
import { B, BONES, type Rig } from './chars'

/**
 * Procedural animation. Every state writes target joint angles and the rig eases towards
 * them, so any two states blend without authored transitions.
 */
const T = new Float32Array(BONES * 3 + 4)
const set = (b: number, x: number, y = 0, z = 0) => { T[b * 3] = x; T[b * 3 + 1] = y; T[b * 3 + 2] = z }
const { sin, cos, abs, PI } = Math
export interface Phase { p: number }

export function pose(rig: Rig, anim: Anim, t: number, speed: number, ph: Phase, dt: number, load = 0) {
  T.fill(0) // last four: root y, pitch, roll, spin
  const R = BONES * 3
  ph.p += dt * (rig.quad ? 3 + speed * 2.1 : anim === 'walk' || anim === 'sneak' ? 3.2 + speed * 2.1 : 5 + speed * 1.12)
  const s = sin(ph.p), c = cos(ph.p)
  let rate = 16
  if (rig.quad) {
    if (speed > 3.5) { set(B.armL, s * 1); set(B.armR, sin(ph.p + 0.5) * 1); set(B.legL, -s * 1); set(B.legR, -sin(ph.p + 0.5)); T[R] = abs(c) * 0.1; T[R + 1] = s * 0.12; set(B.head, -s * 0.15); set(B.extra, 0.5, sin(t * 20) * 0.5) }
    else if (speed > 0.15) { set(B.armL, s * 0.5); set(B.armR, -s * 0.5); set(B.legL, -s * 0.5); set(B.legR, s * 0.5); set(B.head, sin(t * 2) * 0.06); set(B.extra, 0, sin(t * 6) * 0.4) }
    else { set(B.head, anim === 'eat' ? 0.9 + sin(t * 12) * 0.12 : sin(t * 0.9) * 0.12, sin(t * 0.6) * 0.4); set(B.extra, 0, sin(t * 7) * 0.6) }
  } else switch (anim) {
    case 'walk': set(B.legL, s * 0.55); set(B.legR, -s * 0.55); set(B.shinL, Math.max(0, -c) * 0.7); set(B.shinR, Math.max(0, c) * 0.7); set(B.armL, -s * 0.5, 0, 0.1); set(B.armR, s * 0.5, 0, -0.1); set(B.foreL, -0.25); set(B.foreR, -0.25); set(B.torso, 0.03, s * 0.08, 0); T[R] = abs(c) * 0.035 - 0.02; break
    case 'run': case 'sprint': {
      const k = anim === 'sprint' ? 1.25 : 1
      set(B.legL, s * 1.02 * k - 0.15); set(B.legR, -s * 1.02 * k - 0.15); set(B.shinL, 0.35 + Math.max(0, -c) * 1.35 * k); set(B.shinR, 0.35 + Math.max(0, c) * 1.35 * k)
      if (anim === 'sprint') { set(B.armL, 1.25 + s * 0.22, 0, 0.45); set(B.armR, 1.25 - s * 0.22, 0, -0.45); set(B.foreL, -0.15); set(B.foreR, -0.15) } else { set(B.armL, -s * 1.05, 0, 0.18); set(B.armR, s * 1.05, 0, -0.18); set(B.foreL, -1.35); set(B.foreR, -1.35) }
      set(B.torso, 0.2 * k + load * 0.12, s * 0.16, 0); set(B.head, -0.16, -s * 0.1, sin(ph.p * 2) * 0.03); T[R] = abs(c) * 0.11 - 0.04; T[R + 1] = anim === 'sprint' ? 0.14 : 0.04; set(B.extra, sin(ph.p * 2) * 0.22, 0, s * 0.18); break
    }
    case 'jump': set(B.legL, -0.95); set(B.shinL, 1.2); set(B.legR, 0.35); set(B.shinR, 0.7); set(B.armL, -2.5, 0, 0.5 + sin(t * 22) * 0.2); set(B.armR, -2.5, 0, -0.5 - sin(t * 22) * 0.2); set(B.head, -0.2); break
    case 'hide': T[R] = -0.35; set(B.torso, 0.5); set(B.legL, -1.5); set(B.legR, -1.5); set(B.shinL, 2); set(B.shinR, 2); break
    case 'dance': { const b = t * 9.5, u = sin(b * 0.5); T[R] = abs(sin(b)) * 0.13 - 0.05; set(B.torso, 0, u * 0.35, sin(b) * 0.16); set(B.head, 0.1 * sin(b), 0, -sin(b) * 0.22); set(B.legL, -0.3 - Math.max(0, u) * 0.7); set(B.shinL, 0.5 + Math.max(0, u) * 0.8); set(B.legR, -0.3 - Math.max(0, -u) * 0.7); set(B.shinR, 0.5 + Math.max(0, -u) * 0.8); set(B.armL, -2.6 + sin(b) * 0.45, 0, 0.35); set(B.armR, -2.6 - sin(b) * 0.45, 0, -0.35); set(B.foreL, -0.5 + sin(b * 2) * 0.35); set(B.foreR, -0.5 - sin(b * 2) * 0.35); break }
    case 'stun': set(B.torso, -0.1 + sin(t * 9) * 0.12, 0, cos(t * 9) * 0.16); set(B.head, sin(t * 11) * 0.3, 0, cos(t * 11) * 0.35); set(B.armL, -0.4, 0, 1 + sin(t * 13) * 0.3); set(B.armR, -0.4, 0, -1 - cos(t * 13) * 0.3); set(B.legL, -0.2, 0, 0.18); set(B.legR, 0.15, 0, -0.18); set(B.shinL, 0.35); set(B.shinR, 0.3); T[R] = -0.05; break
    case 'dive': rate = 26; T[R + 1] = 1.25; T[R] = -0.1; set(B.armL, -2.9, 0, 0.15); set(B.armR, -2.9, 0, -0.15); set(B.legL, 0.25); set(B.legR, 0.05); set(B.shinL, 0.4); set(B.head, -0.7); break
    case 'whistle': set(B.armR, -1.75, 0, 0.45); set(B.foreR, -1.55); set(B.armL, 0.15, 0, 0.55); set(B.foreL, -0.9); set(B.torso, -0.16 + sin(t * 40) * 0.02); set(B.head, -0.14); break
    case 'radio': set(B.armL, -1.5, 0, 0.5); set(B.foreL, -1.7); set(B.head, 0.12, 0.35); break
    case 'grab': set(B.armL, -1.5 + sin(t * 16) * 0.15, 0, -0.15); set(B.armR, -1.5 - sin(t * 16) * 0.15, 0, 0.15); set(B.foreL, -0.3); set(B.foreR, -0.3); set(B.torso, 0.3); set(B.legL, -0.4); set(B.shinL, 0.4); set(B.legR, 0.3); break
    case 'arrested': set(B.armL, -2.95, 0, 0.35 + sin(t * 14) * 0.08); set(B.armR, -2.95, 0, -0.35 - sin(t * 14) * 0.08); set(B.head, 0.25, 0, sin(t * 3) * 0.12); set(B.legL, -0.1 + sin(t * 24) * 0.06); set(B.legR, -0.1 - sin(t * 24) * 0.06); set(B.shinL, 0.25); set(B.shinR, 0.25); T[R] = -0.05; break
    case 'cheer': { const j = abs(sin(t * 7)); T[R] = j * 0.36; set(B.armL, -2.8 + sin(t * 14) * 0.25, 0, 0.4); set(B.armR, -2.8 - sin(t * 14) * 0.25, 0, -0.4); set(B.legL, -j * 0.6); set(B.shinL, j * 0.9); set(B.legR, -j * 0.3); set(B.shinR, j * 0.6); set(B.head, -0.2); break }
    case 'sad': set(B.torso, 0.4); set(B.head, 0.5, sin(t * 2) * 0.3); set(B.armL, -0.35, 0, 0.05); set(B.armR, -0.35, 0, -0.05); T[R] = -0.03; break
    case 'eat': set(B.armR, -1.35 + sin(t * 10) * 0.12, 0, 0.35); set(B.foreR, -1.75); set(B.armL, -0.9, 0, -0.2); set(B.foreL, -1.6); set(B.head, 0.12 + sin(t * 20) * 0.07); break
    case 'point': set(B.armR, -1.62 + sin(t * 12) * 0.08, 0.1); set(B.armL, 0.1, 0, 0.8); set(B.foreL, -1.4); set(B.torso, 0.08); set(B.head, -0.05); T[R] = abs(sin(t * 9)) * 0.06; break
    case 'sit': T[R] = -0.22; set(B.legL, -1.5, 0, 0.12); set(B.legR, -1.5, 0, -0.12); set(B.shinL, 1.45); set(B.shinR, 1.45); set(B.armL, -0.75, 0, -0.1); set(B.armR, -0.75, 0, 0.1); set(B.foreL, -0.85); set(B.foreR, -0.85); set(B.head, 0.18 + sin(t * 0.7) * 0.06, sin(t * 0.5) * 0.15); break
    case 'throw': rate = 26; set(B.armR, -2.7 + Math.min(1, t * 6) * 2.2); set(B.foreR, -0.4); set(B.torso, 0.15, 0.3); set(B.legL, -0.4); set(B.legR, 0.3); break
    case 'bat': rate = 26; set(B.torso, 0.15, -0.9 + Math.min(1, t * 6) * 1.8); set(B.armR, -1.4, 0, 0.3); set(B.armL, -1.4, 0, -0.3); set(B.legL, -0.3); break
    case 'look': set(B.head, 0, sin(t * 3.2) * 0.95); set(B.torso, 0, sin(t * 3.2) * 0.3); set(B.armR, -2.1, 0, 0.3); set(B.foreR, -1.3); break
    case 'sneak': set(B.torso, 0.45); set(B.legL, s * 0.5 - 0.5); set(B.legR, -s * 0.5 - 0.5); set(B.shinL, 1); set(B.shinR, 1); set(B.armL, -1.2 + s * 0.15); set(B.armR, -1.2 - s * 0.15); set(B.foreL, -1.2); set(B.foreR, -1.2); set(B.head, -0.35, sin(t * 2.4) * 0.6); T[R] = -0.16 + abs(c) * 0.03; break
    case 'crouch': set(B.torso, 0.55); set(B.head, -0.45, sin(t * 1.6) * 0.55); set(B.legL, -1.45, 0, 0.12); set(B.legR, -0.9, 0, -0.12); set(B.shinL, 1.9); set(B.shinR, 1.75); set(B.armL, -0.8); set(B.armR, -0.8); set(B.foreL, -1); set(B.foreR, -1); T[R] = -0.3; break
    case 'slide': rate = 24; T[R + 1] = -1.05; T[R] = -0.42; set(B.legL, -0.45); set(B.legR, -0.95); set(B.shinL, 0.15); set(B.shinR, 1.1); set(B.armL, 0.9, 0, 0.7); set(B.armR, -0.4, 0, -0.9); set(B.head, 0.75); break
    // For vaults and climbs, t is progress from 0 to 1.
    case 'vault': { const k = sin(Math.min(1, t) * PI); rate = 24; T[R + 1] = 0.55 * k; set(B.armL, -1.3, 0, 0.5); set(B.armR, -1.3, 0, -0.5); set(B.foreL, -0.2); set(B.foreR, -0.2); set(B.legL, -1.5 * k, 0, 0.9 * k); set(B.legR, -1.3 * k, 0, 0.5 * k); set(B.shinL, 1.2 * k); set(B.shinR, 1.4 * k); set(B.head, -0.4 * k); break }
    case 'climb': { const u = sin(t * 22); rate = 22; set(B.armL, -2.5 + u * 0.55, 0, 0.2); set(B.armR, -2.5 - u * 0.55, 0, -0.2); set(B.foreL, -0.6 - u * 0.4); set(B.foreR, -0.6 + u * 0.4); set(B.legL, -0.7 - u * 0.55); set(B.legR, -0.7 + u * 0.55); set(B.shinL, 1.1 + u * 0.5); set(B.shinR, 1.1 - u * 0.5); set(B.torso, 0.12); set(B.head, -0.35); break }
    default: { const b = sin(t * 2.4); set(B.torso, b * 0.025); set(B.head, b * 0.03, sin(t * 0.7) * 0.22); set(B.armL, 0.05, 0, 0.16 + b * 0.03); set(B.armR, 0.05, 0, -0.16 - b * 0.03); set(B.foreL, -0.2); set(B.foreR, -0.2); T[R] = b * 0.006 }
  }
  const k = 1 - Math.exp(-rate * dt), cur = rig.cur
  for (let i = 0; i < T.length; i++) cur[i] += (T[i] - cur[i]) * k
  for (let i = 0; i < BONES; i++) rig.bones[i].rotation.set(cur[i * 3], cur[i * 3 + 1], cur[i * 3 + 2])
  rig.bones[0].position.y = (rig.quad ? 0.42 : 0.66) + cur[R]
  rig.bones[0].rotation.x += cur[R + 1]
  void PI
}
