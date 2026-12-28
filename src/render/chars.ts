import * as THREE from 'three'
import type { NpcKind } from '../game/types'
import { Kit } from './kit'

/** Rigid-weighted skeletons: each character is one draw call (plus one for its outline). */
export const B = { hips: 0, torso: 1, head: 2, armL: 3, foreL: 4, armR: 5, foreR: 6, legL: 7, shinL: 8, legR: 9, shinR: 10, extra: 11 } as const
export const BONES = 12
const REST: [number, number, number, number][] = [ // parent, offset
  [-1, 0, 0.66, 0], [0, 0, 0.02, 0], [1, 0, 0.56, 0], [1, 0.3, 0.46, 0], [3, 0.04, -0.27, 0], [1, -0.3, 0.46, 0], [5, -0.04, -0.27, 0], [0, 0.135, 0, 0], [7, 0, -0.31, 0], [0, -0.135, 0, 0], [9, 0, -0.31, 0], [1, 0, 0.3, -0.24],
]
const QREST: [number, number, number, number][] = [ // animals reuse the same bone slots
  [-1, 0, 0.42, 0], [0, 0, 0, 0], [1, 0, 0.14, 0.36], [1, 0.12, -0.04, 0.24], [3, 0, -0.18, 0], [1, -0.12, -0.04, 0.24], [5, 0, -0.18, 0], [1, 0.12, -0.04, -0.26], [7, 0, -0.18, 0], [1, -0.12, -0.04, -0.26], [9, 0, -0.18, 0], [1, 0, 0.12, -0.36],
]
export interface Look {
  skin: string; top: string; top2?: string; bottom: string; shoe: string
  long?: boolean; belly?: number; hair?: string; hairStyle?: 'short' | 'bun' | 'bald' | 'curly' | 'long' | 'side'
  mask?: string; hood?: boolean; hoodC?: string; bag?: string; cap?: string; capBand?: string; turban?: string; moustache?: string; beard?: string
  belt?: string; badge?: boolean; epaulette?: string; whistle?: boolean; apron?: string; glasses?: 'round' | 'cool'; skirt?: string; dupatta?: string; garland?: boolean; chain?: boolean
  dhoti?: boolean; stripes?: string; tie?: string; crown?: boolean; cape?: string; prop?: 'belan' | 'lathi' | 'paper' | 'dhol' | 'light' | 'bat' | 'kettle' | 'torch'; brows?: 'angry' | 'sly' | 'up' | 'flat'; blush?: boolean; scale?: number; sehra?: boolean; kid?: boolean
}
const at = (i: number, rest = REST): [number, number, number] => { let x = 0, y = 0, z = 0, k = i; while (k >= 0) { const r = rest[k]; x += r[1]; y += r[2]; z += r[3]; k = r[0] } return [x, y, z] }

function person(l: Look): THREE.BufferGeometry {
  const k = new Kit(), belly = l.belly ?? 0
  const on = (b: number, f: () => void) => { const [x, y, z] = at(b); k.bone = b; k.push(x, y, z); f(); k.pop() }
  on(B.hips, () => { k.put('cap', 0, 0, 0, 0.21 + belly * 0.05, 0.1, 0.17 + belly * 0.05, l.dhoti ? '#fff8e8' : l.bottom); if (l.skirt) { k.put('cyl', 0, -0.27, 0, 0.3, 0.56, 0.28, l.skirt); k.put('cyl', 0, -0.5, 0, 0.33, 0.1, 0.31, l.top2 ?? '#ffd23f') } })
  on(B.torso, () => {
    k.put('cap', 0, 0.25, 0, 0.245 + belly * 0.05, 0.17, 0.185 + belly * 0.07, l.top)
    if (belly) k.put('ball', 0, 0.15, 0.07, 0.26 + belly * 0.05, 0.22, 0.2 + belly * 0.1, l.top)
    if (l.stripes) for (const y of [0.1, 0.24, 0.38]) k.put('cyl', 0, y, 0, 0.253, 0.055, 0.2, l.stripes)
    if (l.belt) { k.put('cyl', 0, 0.01, 0.02 + belly * 0.02, 0.26 + belly * 0.05, 0.085, 0.2 + belly * 0.08, l.belt); k.box(0, -0.035, 0.23 + belly * 0.1, 0.12, 0.09, 0.03, '#ffd23f') }
    if (l.badge) k.put('ball', 0.12, 0.36, 0.2 + belly * 0.03, 0.05, 0.05, 0.02, '#ffd23f').box(-0.12, 0.32, 0.2 + belly * 0.03, 0.12, 0.035, 0.02, '#12348a')
    if (l.epaulette) for (const s of [-1, 1]) k.put('box', s * 0.22, 0.52, 0, 0.16, 0.04, 0.14, l.epaulette, 0, 0, -s * 0.25)
    if (l.apron) k.put('box', 0, 0.18, 0.2 + belly * 0.08, 0.34, 0.5, 0.03, l.apron)
    if (l.tie) k.put('cone4', 0, 0.3, 0.2, 0.05, 0.3, 0.02, l.tie, Math.PI).box(0, 0.43, 0.19, 0.07, 0.06, 0.04, l.tie)
    if (l.chain) for (let i = 0; i < 9; i++) { const a = -0.9 + i * 0.225; k.ball(Math.sin(a) * 0.17, 0.43 - Math.cos(a) * 0.14, 0.18, 0.026, '#ffc81f') }
    if (l.garland) for (let i = 0; i < 13; i++) { const a = -1.5 + i * 0.25; k.ball(Math.sin(a) * 0.2, 0.42 - Math.cos(a) * 0.3, 0.2 + belly * 0.08, 0.055, i % 2 ? '#ff8a2b' : '#ffd23f') }
    if (l.dupatta) k.put('box', 0.05, 0.27, 0.2, 0.17, 0.62, 0.03, l.dupatta, 0, 0, 0.5).put('box', 0.05, 0.27, -0.2, 0.17, 0.62, 0.03, l.dupatta, 0, 0, -0.5)
    if (l.hood) k.put('tor', 0, 0.5, -0.05, 0.17, 0.15, 0.2, l.top2 ?? l.top, Math.PI / 2.4)
    if (l.whistle) k.beam([-0.12, 0.48, 0.17], [0, 0.3, 0.24 + belly * 0.06], 0.012, '#d6283b').box(0, 0.25, 0.24 + belly * 0.07, 0.07, 0.05, 0.05, '#fff')
    if (l.prop === 'dhol') { k.put('cyl', 0, 0.12, 0.36, 0.2, 0.5, 0.2, '#d6283b', 0, 0, Math.PI / 2); for (const s of [-0.26, 0.26]) k.put('cyl', s, 0.12, 0.36, 0.205, 0.03, 0.205, '#fff0c9', 0, 0, Math.PI / 2); k.put('tor', 0, 0.12, 0.36, 0.21, 0.21, 0.08, '#ffd23f', 0, Math.PI / 2) }
    if (l.cape) k.put('box', 0, 0.1, -0.22, 0.5, 0.8, 0.03, l.cape, 0.14)
  })
  on(B.head, () => {
    k.put('ball', 0, 0.24, 0, 0.27, 0.27, 0.25, l.skin); k.ball(0, 0.2, 0.26, 0.055, new THREE.Color(l.skin).multiplyScalar(0.88).getStyle())
    for (const s of [-1, 1]) k.put('ball', s * 0.27, 0.22, 0, 0.05, 0.07, 0.05, l.skin)
    if (l.mask) { k.put('ball', 0, 0.27, 0.012, 0.281, 0.1, 0.258, l.mask); k.put('box', -0.05, 0.27, -0.3, 0.05, 0.2, 0.03, l.mask, 0.6, 0, 0.5).put('box', 0.05, 0.27, -0.3, 0.05, 0.2, 0.03, l.mask, 0.6, 0, -0.5) }
    if (l.glasses === 'cool') { for (const s of [-1, 1]) k.put('ball', s * 0.105, 0.28, 0.235, 0.095, 0.07, 0.03, '#111'); k.box(0, 0.285, 0.25, 0.1, 0.025, 0.02, '#ffc81f') }
    else {
      for (const s of [-1, 1]) { k.put('ball', s * 0.1, 0.28, 0.215, 0.075, 0.088, 0.05, '#fff'); k.ball(s * 0.092, 0.275, 0.258, 0.036, '#1a1020') }
      const b = l.brows ?? 'flat', t = b === 'angry' ? 0.35 : b === 'sly' ? 0.3 : b === 'up' ? -0.25 : 0
      for (const s of [-1, 1]) k.put('box', s * 0.105, 0.395 + (b === 'up' ? 0.03 : 0) + (b === 'sly' && s > 0 ? 0.04 : 0), 0.225, 0.13, 0.034, 0.04, l.hair ?? '#22151c', 0, 0, s * t)
      if (l.glasses === 'round') for (const s of [-1, 1]) k.put('tor', s * 0.105, 0.28, 0.255, 0.085, 0.085, 0.05, '#222')
    }
    if (l.moustache) { for (const s of [-1, 1]) k.put('ball', s * 0.085, 0.135, 0.235, 0.1, 0.045, 0.045, l.moustache, 0, 0, -s * 0.35).put('cone', s * 0.185, 0.165, 0.2, 0.03, 0.1, 0.03, l.moustache, 0, 0, -s * 0.8) } else k.put('ball', 0.02, 0.105, 0.225, 0.075, 0.022, 0.03, '#8a2b35')
    if (l.beard) k.put('ball', 0, 0.06, 0.07, 0.21, 0.15, 0.2, l.beard)
    if (l.blush) for (const s of [-1, 1]) k.put('ball', s * 0.17, 0.17, 0.19, 0.045, 0.03, 0.02, '#ff7a8a')
    const h = l.hair ?? '#22151c', st = l.hairStyle ?? 'short'
    if (!l.cap && !l.turban && !l.hood && st !== 'bald') k.put('half', 0, 0.27, -0.025, 0.287, 0.28, 0.275, h, -0.22)
    if (st === 'bun') k.ball(0, 0.36, -0.29, 0.12, h).put('ball', 0, 0.2, -0.13, 0.26, 0.22, 0.17, h)
    if (st === 'curly') for (let i = 0; i < 11; i++) k.ball(Math.sin(i * 0.571) * 0.21, 0.42 + (i % 2) * 0.07, Math.cos(i * 0.571) * 0.19 - 0.02, 0.1, h)
    if (st === 'long') k.put('ball', 0, 0.12, -0.15, 0.25, 0.36, 0.14, h)
    if (st === 'side') { for (const s of [-1, 1]) k.put('ball', s * 0.24, 0.27, -0.04, 0.07, 0.12, 0.16, h); k.put('ball', 0, 0.22, -0.2, 0.2, 0.12, 0.08, h) }
    if (l.hood) { const hc = l.hoodC ?? l.top; k.put('half', 0, 0.24, -0.045, 0.325, 0.34, 0.3, hc, -0.38); k.put('ball', 0, 0.13, -0.16, 0.28, 0.25, 0.18, hc); k.put('cone', 0, 0.52, -0.2, 0.09, 0.17, 0.09, hc, -0.9) }
    if (l.cap) { k.put('cyl', 0, 0.44, 0, 0.275, 0.1, 0.265, l.capBand ?? '#7a1022'); k.put('ball', 0, 0.52, 0.02, 0.34, 0.1, 0.33, l.cap); k.put('ball', 0, 0.41, 0.25, 0.2, 0.025, 0.13, '#1a1020', 0.15); k.put('ball', 0, 0.48, 0.28, 0.05, 0.05, 0.02, '#ffd23f') }
    if (l.turban) { for (let i = 0; i < 4; i++) k.put('tor', 0, 0.38 + i * 0.065, -0.01, 0.23 - i * 0.03, 0.23 - i * 0.03, 0.26, l.turban, Math.PI / 2 + (i % 2 ? 0.16 : -0.16)); k.ball(0, 0.52, 0, 0.17, l.turban); k.put('cone4', 0, 0.7, 0.05, 0.1, 0.26, 0.03, l.top2 ?? '#ffd23f') }
    if (l.sehra) for (let i = 0; i < 7; i++) for (let j = 0; j < 4; j++) k.ball(-0.18 + i * 0.06, 0.4 - j * 0.07, 0.29, 0.024, j % 2 ? '#fff' : '#ffc81f')
    if (l.crown) { k.put('cyl', 0, 0.5, 0, 0.2, 0.1, 0.2, '#ffc81f'); for (let i = 0; i < 6; i++) k.put('cone4', Math.sin(i * 1.047) * 0.17, 0.6, Math.cos(i * 1.047) * 0.17, 0.05, 0.14, 0.05, i % 2 ? '#ff3d7f' : '#ffc81f') }
  })
  for (const s of [1, -1] as const) {
    const a = s > 0 ? B.armL : B.armR, f = s > 0 ? B.foreL : B.foreR, lg = s > 0 ? B.legL : B.legR, sh = s > 0 ? B.shinL : B.shinR
    on(a, () => { k.put('cap', s * 0.02, -0.12, 0, 0.078, 0.14, 0.078, l.top); if (l.stripes) for (const y of [-0.08, -0.2]) k.put('cyl', s * 0.02, y, 0, 0.083, 0.055, 0.083, l.stripes) })
    on(f, () => {
      k.put('cap', 0, -0.1, 0, 0.066, 0.12, 0.066, l.long ? l.top : l.skin); if (l.stripes && l.long) k.put('cyl', 0, -0.11, 0, 0.071, 0.055, 0.071, l.stripes); k.ball(0, -0.26, 0.01, 0.085, l.skin)
      if (s < 0) {
        if (l.prop === 'belan') k.put('cyl6', 0, -0.28, 0.2, 0.045, 0.42, 0.045, '#c08050', Math.PI / 2).put('cyl6', 0, -0.28, 0.2, 0.02, 0.62, 0.02, '#a8683a', Math.PI / 2)
        if (l.prop === 'lathi') k.put('cyl6', 0, -0.27, 0.22, 0.03, 0.95, 0.03, '#a8683a', Math.PI / 2 - 0.2)
        if (l.prop === 'bat') k.put('box', 0, -0.32, 0.36, 0.13, 0.07, 0.5, '#e8c58a', 0.2).put('cyl6', 0, -0.27, 0.06, 0.025, 0.25, 0.025, '#d6283b', Math.PI / 2)
        if (l.prop === 'kettle') k.cyl(0, -0.5, 0.08, 0.11, 0.18, '#c9ced6').put('cone', 0, -0.4, 0.24, 0.03, 0.16, 0.03, '#c9ced6', 1)
        if (l.prop === 'light') k.cyl(0, -0.28, 0.05, 0.025, 0.7, '#ddd').put('ball', 0, 0.48, 0.05, 0.16, 0.2, 0.16, '#fff3b0')
        if (l.prop === 'torch') k.put('cyl6', 0, -0.27, 0.14, 0.04, 0.24, 0.04, '#222', Math.PI / 2).put('cyl', 0, -0.27, 0.28, 0.065, 0.08, 0.065, '#fff3b0', Math.PI / 2)
      }
      if (l.prop === 'paper') k.put('box', -s * 0.1, -0.28, 0.12, 0.26, 0.34, 0.02, '#f3f0e4', -0.4)
    })
    const pc = l.kid ? l.skin : l.bottom
    on(lg, () => { if (l.dhoti) k.put('cap', 0, -0.13, 0, 0.13, 0.2, 0.13, '#fff8e8'); else k.put('cap', 0, -0.14, 0, 0.1, 0.2, 0.1, l.bottom) })
    on(sh, () => { k.put('cap', 0, -0.12, 0, l.dhoti ? 0.07 : 0.082, 0.18, l.dhoti ? 0.07 : 0.082, l.dhoti ? l.skin : pc); k.put('ball', 0, -0.3, 0.05, 0.095, 0.06, 0.16, l.shoe).put('box', 0, -0.335, 0.05, 0.17, 0.035, 0.3, '#fff') })
  }
  if (l.bag) on(B.extra, () => { k.put('ball', 0, 0, -0.08, 0.24, 0.27, 0.19, l.bag!); k.put('tor', 0, 0.24, -0.07, 0.07, 0.07, 0.14, '#5a2a14', Math.PI / 2); k.put('box', 0.09, 0, -0.26, 0.13, 0.13, 0.03, '#ffd23f', 0, 0, 0.2).put('box', -0.08, -0.12, -0.25, 0.1, 0.1, 0.03, '#ff4f9a', 0, 0, -0.3) })
  return k.geometry(true)
}
function animal(kind: 'dog' | 'cow', v: number): THREE.BufferGeometry {
  const k = new Kit(), cow = kind === 'cow', c = cow ? '#f7f0e4' : ['#d99a52', '#f0e2c8', '#5a4038'][v % 3], c2 = cow ? '#8a5a3c' : ['#fff', '#a8683a', '#d99a52'][v % 3], w = cow ? 1.5 : 1
  const on = (b: number, f: () => void) => { const [x, y, z] = at(b, QREST); k.bone = b; k.push(x, y, z); f(); k.pop() }
  on(B.torso, () => { k.put('cap', 0, 0, 0, 0.16 * w, 0.32, 0.16 * w, c, Math.PI / 2); if (cow) { k.put('ball', 0.17, 0.08, 0.05, 0.1, 0.12, 0.16, c2).put('ball', -0.15, 0.03, -0.18, 0.12, 0.14, 0.14, c2).put('ball', 0, 0.2, 0.22, 0.13, 0.12, 0.14, c); k.put('ball', 0, -0.2, -0.2, 0.1, 0.07, 0.1, '#ffb3b8') } else k.put('ball', 0, -0.03, 0.22, 0.13, 0.13, 0.12, c2) })
  on(B.head, () => {
    if (cow) { k.put('ball', 0, 0.12, 0.12, 0.15, 0.17, 0.2, c).put('ball', 0, 0.05, 0.3, 0.12, 0.1, 0.1, '#ffb3b8'); for (const s of [-1, 1]) k.put('cone', s * 0.12, 0.33, 0.06, 0.04, 0.2, 0.04, '#ff8a2b', 0, 0, -s * 0.5).put('ball', s * 0.22, 0.16, 0.04, 0.11, 0.05, 0.05, c2).ball(s * 0.1, 0.18, 0.27, 0.035, '#1a1020').ball(s * 0.05, 0.06, 0.4, 0.018, '#8a2b35'); for (let i = 0; i < 9; i++) k.ball(Math.sin(i * 0.7) * 0.17, -0.02, 0.02 + Math.cos(i * 0.7) * 0.15, 0.05, i % 2 ? '#ff8a2b' : '#ffd23f') }
    else { k.ball(0, 0.1, 0.05, 0.16, c).put('ball', 0, 0.05, 0.2, 0.08, 0.07, 0.11, c2).ball(0, 0.09, 0.31, 0.035, '#1a1020'); for (const s of [-1, 1]) k.put('cone', s * 0.11, 0.25, 0.02, 0.06, 0.15, 0.04, c === '#f0e2c8' ? '#a8683a' : '#5a4038', 0, 0, -s * 0.3).ball(s * 0.07, 0.15, 0.18, 0.04, '#fff').ball(s * 0.07, 0.15, 0.21, 0.024, '#111'); k.put('box', 0, -0.03, 0.24, 0.05, 0.02, 0.09, '#ff5f7a', 0.4); k.put('tor', 0, -0.02, -0.03, 0.13, 0.13, 0.08, '#d6283b', 1.2) }
  })
  for (const [a, b] of [[B.armL, B.foreL], [B.armR, B.foreR], [B.legL, B.shinL], [B.legR, B.shinR]]) { on(a, () => k.put('cap', 0, -0.08, 0, 0.05 * w, 0.1, 0.05 * w, c)); on(b, () => k.put('cap', 0, -0.09, 0, 0.04 * w, 0.11, 0.04 * w, c).ball(0, -0.18, 0.02, 0.05 * w, cow ? '#5a4038' : c2)) }
  on(B.extra, () => (cow ? k.put('cyl6', 0, -0.18, -0.04, 0.02, 0.42, 0.02, c, 0.12).ball(0, -0.4, -0.07, 0.05, c2) : k.put('cap', 0, 0.12, -0.03, 0.035, 0.14, 0.035, c, -0.5)))
  return k.geometry(true)
}

export interface Rig { group: THREE.Group; bones: THREE.Bone[]; mesh: THREE.SkinnedMesh; line: THREE.SkinnedMesh | null; quad: boolean; cur: Float32Array; scale: number; look: string }
const cache = new Map<string, THREE.BufferGeometry>()
let toon: THREE.MeshToonMaterial, ink: THREE.MeshBasicMaterial
function mats() {
  if (toon) return
  const d = new Uint8Array([125, 125, 125, 255, 200, 200, 200, 255, 255, 255, 255, 255]), g = new THREE.DataTexture(d, 3, 1, THREE.RGBAFormat)
  g.minFilter = g.magFilter = THREE.NearestFilter; g.needsUpdate = true
  toon = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: g })
  // Warm rim so characters stay readable against busy walls.
  toon.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'float rim = pow(1.0 - clamp(dot(normalize(vViewPosition), normal), 0.0, 1.0), 3.0); outgoingLight += rim * vec3(0.34, 0.24, 0.16);\n#include <opaque_fragment>') }
  ink = new THREE.MeshBasicMaterial({ color: '#2a0f35', side: THREE.BackSide })
  ink.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position + normal * 0.02;') }
}
export function makeRig(look: Look | { animal: 'dog' | 'cow'; v: number }, outline = true): Rig {
  mats()
  const quad = 'animal' in look, key = JSON.stringify(look)
  let geo = cache.get(key)
  if (!geo) { geo = quad ? animal(look.animal, look.v) : person(look); cache.set(key, geo) }
  const rest = quad ? QREST : REST, bones = rest.map(r => { const b = new THREE.Bone(); b.position.set(r[1], r[2], r[3]); return b })
  rest.forEach((r, i) => { if (r[0] >= 0) bones[r[0]].add(bones[i]) })
  const group = new THREE.Group(), mesh = new THREE.SkinnedMesh(geo, toon)
  mesh.add(bones[0]); mesh.updateMatrixWorld(true)
  const sk = new THREE.Skeleton(bones); mesh.bind(sk); mesh.castShadow = true; mesh.frustumCulled = false; group.add(mesh)
  let line: THREE.SkinnedMesh | null = null
  if (outline) { line = new THREE.SkinnedMesh(geo, ink); line.bind(sk, mesh.bindMatrix); line.frustumCulled = false; group.add(line) }
  const scale = quad ? (look.animal === 'cow' ? 1.75 : 1.15) : (look.scale ?? 1)
  group.scale.setScalar(scale)
  return { group, bones, mesh, line, quad, cur: new Float32Array(BONES * 3 + 4), scale, look: key }
}
export const disposeRig = (r: Rig) => { r.mesh.skeleton.dispose(); r.group.removeFromParent() }

// ------------------------------------------------------------------ wardrobe
export interface Outfit { id: string; name: string; cost: number; level: number; look: Partial<Look> }
const CHOR: Look = { skin: '#c98a5a', top: '#2b2440', top2: '#ff8a2b', hoodC: '#e8274b', bottom: '#3d4a7a', shoe: '#ff3d5a', long: true, mask: '#111018', hood: true, bag: '#c08a4a', brows: 'sly', stripes: '#fff3e0' }
const COP: Look = { skin: '#b97a4c', top: '#c9a15a', bottom: '#a8803e', shoe: '#5a2a14', belly: 1, cap: '#c9a15a', capBand: '#7a1022', belt: '#7a2a14', badge: true, epaulette: '#7a1022', whistle: true, moustache: '#1a1020', brows: 'angry' }
export const CHOR_OUTFITS: Outfit[] = [
  { id: 'classic', name: 'Classic Chor', cost: 0, level: 1, look: {} },
  { id: 'rangeela', name: 'Rangeela', cost: 250, level: 2, look: { hoodC: '#ff4f9a', top: '#ff4f9a', stripes: '#ffd23f', top2: '#24c1b0', bottom: '#24a89a', shoe: '#ffd23f', mask: '#5a1a6a' } },
  { id: 'hawai', name: 'Hawai Chappal', cost: 500, level: 3, look: { top: '#24c1b0', stripes: '#ff8a2b', hood: false, long: false, hair: '#22151c', hairStyle: 'curly', bottom: '#fff0c9', shoe: '#1f6fc2', mask: '#d6283b' } },
  { id: 'ninja', name: 'Ninja Nawab', cost: 900, level: 5, look: { hoodC: '#3a1a6a', top: '#3a1a6a', stripes: undefined, top2: '#d6283b', bottom: '#24104a', shoe: '#16161c', mask: '#d6283b', belt: '#d6283b', cape: '#d6283b' } },
  { id: 'seth', name: 'Safed Seth', cost: 1400, level: 7, look: { top: '#fff8ee', stripes: undefined, hood: false, tie: '#d6283b', bottom: '#fff8ee', shoe: '#111', hairStyle: 'side', mask: '#111018' } },
  { id: 'golden', name: 'Sone Ka Chor', cost: 2500, level: 10, look: { hoodC: '#ffb81c', top: '#ffb81c', stripes: '#fff0a0', top2: '#fff', bottom: '#e09410', shoe: '#fff', mask: '#7a1022', bag: '#ffd23f' } },
]
export const COP_OUTFITS: Outfit[] = [
  { id: 'khaki', name: 'Khaki Constable', cost: 0, level: 1, look: {} },
  { id: 'traffic', name: 'Traffic Havaldar', cost: 250, level: 2, look: { top: '#ffffff', bottom: '#2a4a8a', cap: '#ffffff', capBand: '#2a4a8a', belt: '#111', epaulette: '#2a4a8a' } },
  { id: 'retro', name: 'Retro Hawaldar', cost: 500, level: 3, look: { cap: undefined, turban: '#d6283b', top2: '#1f3fae', belt: '#d6283b' } },
  { id: 'commando', name: 'Gully Commando', cost: 900, level: 5, look: { top: '#4f6b3a', bottom: '#3d5230', cap: '#3d5230', capBand: '#111', belly: 0, epaulette: '#ffd23f', belt: '#111' } },
  { id: 'inspector', name: 'Inspector Toofan', cost: 1400, level: 7, look: { belly: 0, moustache: '#1a1020', chain: true, top: '#d9a850', brows: 'up', shoe: '#111' } },
  { id: 'dsp', name: 'Golden DSP', cost: 2500, level: 10, look: { top: '#ffc81f', bottom: '#7a1022', cap: '#ffc81f', capBand: '#7a1022', epaulette: '#fff', garland: true } },
]
export const ACCESSORIES: { id: string; name: string; cost: number; level: number; look: Partial<Look> }[] = [
  { id: 'none', name: 'Kuch nahi', cost: 0, level: 1, look: {} },
  { id: 'shades', name: 'Kaala chashma', cost: 200, level: 2, look: { glasses: 'cool' } },
  { id: 'garland', name: 'Genda mala', cost: 350, level: 3, look: { garland: true } },
  { id: 'chain', name: 'Bappi chain', cost: 600, level: 4, look: { chain: true } },
  { id: 'crown', name: 'Don ka taaj', cost: 1500, level: 8, look: { crown: true, cap: undefined, hood: false } },
]
const pick = <T extends { id: string }>(l: T[], id: string) => l.find(o => o.id === id) ?? l[0]
export const chorLook = (o: string, a: string): Look => ({ ...CHOR, ...pick(CHOR_OUTFITS, o).look, ...pick(ACCESSORIES, a).look })
export const copLook = (o: string, a: string): Look => ({ ...COP, ...pick(COP_OUTFITS, o).look, ...pick(ACCESSORIES, a).look })
export const aiCopLook = (i: number): Look => ({ ...COP, belly: [1.3, 0, 0.6, 1.6, 0.3, 1, 0][i % 7], skin: ['#b97a4c', '#8f5a34', '#d9a06c', '#a56a40'][i % 4], moustache: ['#1a1020', '#5a3a28', '#8a8a92', '#1a1020'][i % 4], scale: [1, 1.12, 0.94, 1.02, 1.08, 0.97, 1.1][i % 7], prop: i % 2 ? 'torch' : 'lathi' })

export function npcLook(kind: NpcKind, v: number): Look | { animal: 'dog' | 'cow'; v: number } {
  const skin = ['#b97a4c', '#8f5a34', '#d9a06c', '#c98a5a'][v % 4]
  switch (kind) {
    case 'dog': case 'cow': return { animal: kind, v }
    case 'chaiwala': return { skin, top: '#f7f0dc', bottom: '#5a7a9a', shoe: '#7a3b22', apron: '#d6283b', moustache: '#1a1020', prop: 'kettle', turban: '#ff8a2b', brows: 'up' }
    case 'uncle': return { skin, top: v ? '#ffffff' : '#9ad1f0', bottom: '#6b5a48', shoe: '#5a2a14', hair: '#c9c9cf', hairStyle: 'side', glasses: 'round', moustache: '#c9c9cf', belly: 1.2, prop: 'paper', brows: 'angry' }
    case 'aunty': return { skin, top: ['#d6283b', '#0f766e', '#7a2bbd', '#ff8a2b'][v % 4], top2: '#ffd23f', bottom: '#8d1452', skirt: ['#ff4f9a', '#24c1b0', '#a98bf0', '#d6283b'][v % 4], dupatta: ['#ffd23f', '#ff8a2b', '#ff9ac8', '#24c1b0'][v % 4], shoe: '#d6283b', hairStyle: 'bun', prop: 'belan', brows: 'angry', belly: 0.8, blush: true }
    case 'kid': return { skin, top: ['#1f6fc2', '#ffd23f', '#d6283b', '#1d9a50', '#ff8a2b'][v % 5], bottom: '#f3f3f3', shoe: '#d6283b', scale: 0.72, kid: true, hairStyle: v % 2 ? 'curly' : 'short', prop: v === 1 ? 'bat' : undefined, brows: 'up', blush: true }
    case 'shopkeeper': return { skin, top: ['#ffd23f', '#1d7a3a', '#ff8a2b', '#a98bf0', '#ff5d6c'][v % 5], bottom: '#4a4a5a', shoe: '#5a2a14', belly: 1.1, moustache: '#22151c', hairStyle: v % 2 ? 'side' : 'short', apron: v % 2 ? undefined : '#fff6dc' }
    case 'watchman': return { skin, top: '#3b5a8a', bottom: '#2a3a5a', shoe: '#111', cap: '#2a3a5a', capBand: '#ffd23f', belt: '#111', prop: 'lathi', moustache: '#8a8a92', brows: 'up' }
    case 'baraati': return v === 6 ? { skin, top: '#fff0c9', bottom: '#d6283b', shoe: '#ffc81f', long: true, turban: '#d6283b', top2: '#ffc81f', garland: true, sehra: true, brows: 'up', scale: 1.06 } : { skin, top: ['#ff4f9a', '#ffc81f', '#24c1b0', '#7a2bbd', '#ff8a2b', '#1f6fc2'][v % 6], top2: '#ffd23f', bottom: '#fff6dc', shoe: '#a85a30', long: true, turban: v % 3 === 1 ? undefined : ['#ffd23f', '#ff4f9a', '#ff8a2b'][v % 3], dupatta: v % 4 === 3 ? '#ffd23f' : undefined, skirt: v % 4 === 3 ? '#ff4f9a' : undefined, hairStyle: v % 4 === 3 ? 'long' : 'short', prop: v < 2 ? 'light' : v === 4 || v === 8 ? 'dhol' : undefined, brows: 'up', blush: true }
    default: return { skin, top: ['#5bb8f5', '#8fd14f', '#ff7aa8', '#ffc23d', '#f3f3f3', '#a98bf0'][v % 6], bottom: ['#3d4a7a', '#5a4a3a', '#2f7d4f'][v % 3], shoe: '#444', hairStyle: (['short', 'long', 'curly', 'side'] as const)[v % 4], skirt: v % 4 === 1 ? '#ff8a2b' : undefined, dhoti: v % 5 === 4, brows: 'flat' }
  }
}
