import type { HideSpot, LootKind } from './map'
import type { P3 } from './nav'
import type { Body } from './physics'

export type Side = 'chor' | 'police'
export type Mode = 'quick' | 'survival' | 'patrol' | 'championship' | 'challenge' | 'practice'
/** Evening, night or monsoon: changes what officers see and hear, not just the look. */
export type Env = 'shaam' | 'raat' | 'barsaat'

export interface Input {
  /** World-space move direction, length 0-1. */
  mx: number; mz: number
  sprint: boolean
  /** Edge-triggered. Cleared by the simulation after each step. */
  jump: boolean; act: boolean; q: boolean; f: boolean; r: boolean
  /** Interact held down. */
  hold: boolean
  /** Crouch held down. Pressing it mid-sprint slides. */
  crouch: boolean
}
export const emptyInput = (): Input => ({ mx: 0, mz: 0, sprint: false, jump: false, act: false, q: false, f: false, r: false, hold: false, crouch: false })

export type Anim = 'idle' | 'walk' | 'run' | 'sprint' | 'jump' | 'hide' | 'sneak' | 'dance' | 'stun' | 'dive' | 'whistle' | 'grab' | 'arrested' | 'cheer' | 'sad' | 'eat' | 'point' | 'sit' | 'throw' | 'bat' | 'look' | 'radio' | 'crouch' | 'slide' | 'vault' | 'climb'

export type PoliceState = 'PATROL' | 'INVESTIGATE' | 'CHASE' | 'SEARCH' | 'CHECK_SPOT' | 'EAT' | 'STUNNED'
export type ThiefState = 'LOOT' | 'FLEE' | 'HIDE' | 'ESCAPE' | 'STUNNED'

export interface Agent extends Body {
  id: number
  anim: Anim; animT: number
  /** Forces an animation for a while. */
  act: Anim | null; actT: number
  stun: number; speed: number
  stamina: number; tired: boolean
  /** Path-following. */
  path: P3[]; goal: P3 | null; repath: number; stuckT: number
  coyote: number; jumpBuf: number; airT: number
  boost: number
  crouch: boolean; crouchHeld: boolean; slideT: number
  /** A scripted vault or climb. Collisions are skipped while it plays. */
  move: { kind: 'vault' | 'climb'; t: number; dur: number; x0: number; y0: number; z0: number; x1: number; y1: number; z1: number; peak: number } | null
}
export interface Thief extends Agent {
  ai: boolean; state: ThiefState; stateT: number
  loot: LootKind[]; lootValue: number; coins: number
  hidden: HideSpot | null; hideT: number; dancing: boolean
  smoke: number; samosa: number; slips: number
  grab: number; invuln: number; dogT: number
  known: { x: number; z: number; t: number } | null
  /** How far away (metres) the thief can be heard right now. */
  noise: number
  target: number; exit: number; cdSmoke: number; cdThrow: number; think: number; fleeT: number; out: boolean
}
export interface Officer extends Agent {
  ai: boolean; state: PoliceState; stateT: number
  aware: number; sees: boolean; last: { x: number; y: number; z: number; vx: number; vz: number; t: number } | null
  sector: number; think: number; chaseT: number; puff: number; spot: HideSpot | null; searches: number; bait: number
  dive: number; diveCd: number; say: number
  /** Builds up while footsteps are audible. */
  hear: number
}
export type NpcKind = 'chaiwala' | 'uncle' | 'aunty' | 'kid' | 'shopkeeper' | 'watchman' | 'walker' | 'baraati' | 'dog' | 'cow'
export interface Npc extends Agent {
  kind: NpcKind; variant: number
  home: { x: number; z: number; yaw: number }
  mode: 'idle' | 'walk' | 'event' | 'chase' | 'react'
  cd: number; wait: number
  /** Last time this neighbour saw the thief, for pointing officers the right way. */
  saw: number; sawX: number; sawZ: number
}
export interface Vehicle { id: number; type: 'auto' | 'taxi' | 'tempo'; axis: 'x' | 'z'; dir: 1 | -1; lane: number; s: number; ps: number; speed: number; max: number; variant: number; honk: number; oneShot: boolean }
export interface LootItem { id: number; kind: number; x: number; y: number; z: number; taken: boolean; vx: number; vy: number; vz: number; loose: boolean; lock: number }
export interface Coin { x: number; y: number; z: number; taken: boolean; t: number }
export interface Smoke { x: number; y: number; z: number; r: number; t: number; life: number }
export interface Bait { id: number; x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; landed: boolean; eaten: boolean }
export interface Print { x: number; y: number; z: number; yaw: number; t: number }
export interface Clue { id: number; x: number; z: number; t: number; life: number; kind: 'loot' | 'npc' | 'pigeon' | 'whistle' | 'dog' | 'fake' | 'sound'; text: string }
export interface Flock { x: number; y: number; z: number; t: number }
export interface Baraat { on: boolean; x: number; z: number; t: number }

export type EventKind = 'dog' | 'traffic' | 'cricket' | 'aunty' | 'power' | 'auto' | 'baraat' | 'chai' | 'fake'
export type Sfx =
  | 'coin' | 'loot' | 'whistle' | 'jump' | 'land' | 'bounce' | 'smoke' | 'throw' | 'hide' | 'unhide' | 'spotted' | 'slip' | 'arrest' | 'escape' | 'win' | 'lose'
  | 'bark' | 'horn' | 'moo' | 'radio' | 'block' | 'dive' | 'thud' | 'near' | 'open' | 'power' | 'step' | 'tick' | 'pigeon' | 'bat' | 'eat' | 'click' | 'event' | 'pant' | 'siren' | 'vault' | 'slide' | 'climb' | 'combo' | 'thunder'
export type Fx =
  | { k: 'sfx'; s: Sfx; x?: number; y?: number; z?: number; v?: number }
  | { k: 'say'; who: Agent; text: string; hi: string; loud?: boolean }
  | { k: 'float'; text: string; x: number; y: number; z: number; c: string }
  | { k: 'banner'; text: string; sub?: string; tone: 'good' | 'bad' | 'event' }
  | { k: 'burst'; x: number; y: number; z: number; c: string; n: number; up?: number }
  | { k: 'shake'; v: number }
  | { k: 'slow'; t: number }
  /** Hit stop: the simulation freezes for a few frames. */
  | { k: 'stop'; t: number }
  | { k: 'stat'; s: string; n: number }

export interface Over { winner: Side; reason: 'escape' | 'arrest' | 'time'; t: number }
