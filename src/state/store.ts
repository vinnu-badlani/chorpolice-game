import { create } from 'zustand'
import type { Stats } from '../game/sim'
import type { Env, Mode, Side } from '../game/types'
import { ACCESSORIES, CHOR_OUTFITS, COP_OUTFITS } from '../render/chars'

const KEY = 'chor-police-v1'
export type Screen = 'menu' | 'select' | 'how' | 'settings' | 'almari' | 'awards' | 'playing' | 'paused' | 'over'
export interface Settings { music: boolean; sfx: boolean; voice: boolean; quality: 'auto' | 'low' | 'medium' | 'high' | 'ultra'; sens: number; shake: boolean; musicVol: number; sfxVol: number; voiceVol: number }
export interface Save {
  coins: number; xp: number; side: Side
  owned: string[]; chor: string; police: string; chorAcc: string; policeAcc: string
  best: Record<string, number>; total: Record<string, number>; awards: string[]
  daily: { day: string; got: Record<string, number>; done: string[] }
  env: Env; board: Record<string, { score: number; day: string }[]>
  /** Recent results nudge AI difficulty up or down. */
  form: number
  settings: Settings; seenHow: boolean
}
const fresh = (): Save => ({
  coins: 0, xp: 0, side: 'chor', owned: ['chor:classic', 'police:khaki', 'acc:none'], chor: 'classic', police: 'khaki', chorAcc: 'none', policeAcc: 'none',
  best: {}, total: {}, awards: [], daily: { day: '', got: {}, done: [] }, env: 'shaam', board: {}, form: 0,
  settings: { music: true, sfx: true, voice: true, quality: 'auto', sens: 1, shake: true, musicVol: 1, sfxVol: 1, voiceVol: 1 }, seenHow: false,
})
function load(): Save {
  const f = fresh()
  try { const s = JSON.parse(localStorage.getItem(KEY) ?? '{}'); return { ...f, ...s, settings: { ...f.settings, ...s.settings }, daily: { ...f.daily, ...s.daily } } } catch { return f }
}
const persist = (s: Save) => { try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* private mode: play on without saving */ } }

export const levelOf = (xp: number) => { let l = 1, need = 200, left = xp; while (left >= need) { left -= need; l++; need = 200 + (l - 1) * 90 } return { level: l, into: left, need } }

export const AWARDS: { id: string; name: string; text: string; ok: (s: Save, r: Result) => boolean }[] = [
  { id: 'first', name: 'Bohni', text: 'Pehla match jeeto', ok: (_, r) => r.won },
  { id: 'chor3', name: 'Haath Saaf', text: 'Chor ban ke 3 baar bhaago', ok: s => (s.total.escapes ?? 0) >= 3 },
  { id: 'cop3', name: 'Thane Ki Shaan', text: '3 chor pakdo', ok: s => (s.total.catches ?? 0) >= 3 },
  { id: 'cop25', name: 'DSP Material', text: '25 chor pakdo', ok: s => (s.total.catches ?? 0) >= 25 },
  { id: 'ghost', name: 'Bhoot', text: 'Bina dikhe escape karo', ok: (_, r) => r.won && r.side === 'chor' && r.mode !== 'survival' && r.stats.spotted === 0 },
  { id: 'near', name: 'Baal Baal Bache', text: 'Ek match mein 3 near miss', ok: (_, r) => r.stats.near >= 3 },
  { id: 'baraati', name: 'Bin Bulaya Baraati', text: 'Baraat mein naach ke chhupo', ok: (_, r) => r.stats.dances > 0 },
  { id: 'chhat', name: 'Chhat Ka Raja', text: 'Ek match mein 15 second chhat pe raho', ok: (_, r) => r.stats.roof >= 15 },
  { id: 'greedy', name: 'Laalach Buri Bala Hai', text: 'Ek match mein 10 maal churao', ok: (_, r) => r.side === 'chor' && r.stats.loot >= 10 },
  { id: 'boing', name: 'Khatiya Khiladi', text: '10 baar khatiya pe uchhlo', ok: s => (s.total.bounces ?? 0) >= 10 },
  { id: 'fast', name: 'Superfast Express', text: '45 second mein chor pakdo', ok: (_, r) => r.won && r.side === 'police' && r.mode === 'quick' && r.stats.time <= 45 },
  { id: 'surv', name: 'Zinda Dil', text: 'Survival mein 120 second', ok: (_, r) => r.mode === 'survival' && r.stats.time >= 120 },
  { id: 'style', name: 'Parkour Ustaad', text: 'Ek match mein 5x combo', ok: (_, r) => r.stats.combo >= 5 },
  { id: 'pipe', name: 'Spider Chor', text: 'Ek match mein 3 pipe chadho', ok: (_, r) => r.stats.climbs >= 3 },
  { id: 'champ', name: 'Gully Ka Don', text: 'Championship jeeto', ok: s => (s.total.champs ?? 0) >= 1 },
  { id: 'samosa', name: 'Samosa Diplomacy', text: '15 samose phenko', ok: s => (s.total.samosas ?? 0) >= 15 },
]
export interface Daily { id: string; text: string; key: string; need: number; prize: number }
const DAILIES: Daily[] = [
  { id: 'd1', text: '12 maal churao', key: 'loot', need: 12, prize: 120 }, { id: 'd2', text: '3 match khelo', key: 'games', need: 3, prize: 80 },
  { id: 'd3', text: '2 chor pakdo', key: 'catches', need: 2, prize: 120 }, { id: 'd4', text: '40 coin uthao', key: 'coinsRun', need: 40, prize: 90 },
  { id: 'd5', text: '5 baar khatiya pe uchhlo', key: 'bounces', need: 5, prize: 80 }, { id: 'd6', text: '3 baar chhupo', key: 'hides', need: 3, prize: 90 },
  { id: 'd7', text: '4 near miss karo', key: 'near', need: 4, prize: 130 }, { id: 'd8', text: '1500 metre daudo', key: 'dist', need: 1500, prize: 100 },
  { id: 'd9', text: '2 baar escape karo', key: 'escapes', need: 2, prize: 140 },
]
const today = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}` }
export function dailies(): Daily[] { let h = 0; for (const c of today()) h = (h * 31 + c.charCodeAt(0)) >>> 0; const a = [...DAILIES], out: Daily[] = []; for (let i = 0; i < 3; i++) { out.push(a.splice(h % a.length, 1)[0]); h = Math.floor(h / 7) + 13 } return out }

export interface Result { side: Side; mode: Mode; won: boolean; reason: string; stats: Stats; score: number; round?: number }
export interface Reward { coins: number; xp: number; levelUp: number; awards: string[]; daily: string[]; best: boolean }
export interface Champ { round: number; losses: number; first: Side; done: 'won' | 'lost' | null }
export const CHAMP_ROUNDS = 5

interface Store extends Save {
  screen: Screen; mode: Mode; result: Result | null; reward: Reward | null; champ: Champ | null
  /** Which screen settings/how-to return to. */
  back: Screen
  go: (s: Screen) => void; setMode: (m: Mode) => void; setSide: (s: Side) => void; setEnv: (e: Env) => void
  setting: <K extends keyof Settings>(k: K, v: Settings[K]) => void
  buy: (slot: 'chor' | 'police' | 'acc', id: string, side: Side) => 'ok' | 'coins' | 'level'
  finish: (r: Result) => void; champStart: (first: Side) => void; champNext: () => void; seen: () => void
}
const keys: (keyof Save)[] = ['coins', 'xp', 'side', 'owned', 'chor', 'police', 'chorAcc', 'policeAcc', 'best', 'total', 'awards', 'daily', 'settings', 'seenHow', 'env', 'board', 'form']

export const useStore = create<Store>((set, get) => ({
  ...load(), screen: 'menu', mode: 'quick', result: null, reward: null, champ: null, back: 'menu',
  go: screen => set(s => ({ screen, back: s.screen === 'paused' || s.screen === 'menu' ? s.screen : s.back })),
  setMode: mode => set({ mode, champ: null, ...(mode === 'survival' || mode === 'challenge' ? { side: 'chor' as Side } : mode === 'patrol' ? { side: 'police' as Side } : {}) }),
  setSide: side => set({ side }),
  setEnv: env => set({ env }),
  setting: (k, v) => set(s => ({ settings: { ...s.settings, [k]: v } })),
  seen: () => set({ seenHow: true }),
  buy: (slot, id, side) => {
    const s = get(), key = `${slot}:${id}`, item = (slot === 'chor' ? CHOR_OUTFITS : slot === 'police' ? COP_OUTFITS : ACCESSORIES).find(i => i.id === id)!
    if (!s.owned.includes(key)) {
      if (levelOf(s.xp).level < item.level) return 'level'
      if (s.coins < item.cost) return 'coins'
      set({ coins: s.coins - item.cost, owned: [...s.owned, key] })
    }
    set(slot === 'acc' ? (side === 'chor' ? { chorAcc: id } : { policeAcc: id }) : slot === 'chor' ? { chor: id } : { police: id })
    return 'ok'
  },
  champStart: first => set({ champ: { round: 1, losses: 0, first, done: null }, side: first }),
  champNext: () => set(s => { const c = s.champ!, r = s.result?.won ? c.round + 1 : c.round, side: Side = r % 2 ? c.first : c.first === 'chor' ? 'police' : 'chor'; return { champ: { ...c, round: r }, side } }),
  finish: r => {
    const s = get(), st = r.stats, before = levelOf(s.xp).level
    const add: Record<string, number> = { games: 1, wins: r.won ? 1 : 0, escapes: r.won && r.side === 'chor' && r.reason === 'escape' ? 1 : 0, catches: r.side === 'police' ? st.catches : 0, loot: r.side === 'chor' ? st.loot : 0, coinsRun: st.coins, bounces: st.bounces, hides: r.side === 'chor' ? st.hides : 0, near: st.near, dist: Math.round(st.dist), samosas: st.samosas }
    const total = { ...s.total }
    for (const k in add) total[k] = (total[k] ?? 0) + add[k]
    let champ = s.champ
    if (champ && r.mode === 'championship') {
      const losses = champ.losses + (r.won ? 0 : 1), done = r.won && champ.round >= CHAMP_ROUNDS ? 'won' as const : losses >= 2 ? 'lost' as const : null
      champ = { ...champ, losses, done }
      if (done === 'won') total.champs = (total.champs ?? 0) + 1
    }
    const day = today(), d = s.daily.day === day ? { ...s.daily, got: { ...s.daily.got }, done: [...s.daily.done] } : { day, got: {} as Record<string, number>, done: [] as string[] }
    let prize = 0
    const daily: string[] = []
    for (const q of dailies()) { d.got[q.key] = (d.got[q.key] ?? 0) + (add[q.key] ?? 0); if (!d.done.includes(q.id) && d.got[q.key] >= q.need) { d.done.push(q.id); prize += q.prize; daily.push(q.text) } }
    const coins = st.coins + Math.round(r.score / 25) + (r.won ? 60 : 20) + prize + (champ?.done === 'won' ? 500 : 0), xp = Math.round(40 + r.score / 8 + (r.won ? 70 : 0))
    const key = `${r.mode}:${r.side}`, isBest = r.score > (s.best[key] ?? 0)
    const next = { ...s, total, xp: s.xp + xp }
    const board = { ...s.board, [key]: [...(s.board[key] ?? []), { score: r.score, day }].sort((a, b) => b.score - a.score).slice(0, 5) }
    const form = r.mode === 'quick' || r.mode === 'challenge' ? Math.max(-0.15, Math.min(0.3, s.form + (r.won ? 0.06 : -0.08))) : s.form
    const awards = AWARDS.filter(a => !s.awards.includes(a.id) && a.ok(next, r)).map(a => a.id), after = levelOf(s.xp + xp).level
    set({ total, champ, board, form, daily: d, coins: s.coins + coins + awards.length * 50, xp: s.xp + xp, awards: [...s.awards, ...awards], best: isBest ? { ...s.best, [key]: r.score } : s.best, result: r, reward: { coins: coins + awards.length * 50, xp, levelUp: after > before ? after : 0, awards, daily, best: isBest }, screen: 'over' })
  },
}))
useStore.subscribe(s => persist(Object.fromEntries(keys.map(k => [k, s[k]])) as unknown as Save))

/** Fast-changing HUD numbers live apart from the app store and refresh at 10 Hz. */
export interface Hud {
  time: number; loot: number; value: number; quota: number; coins: number; suspicion: number; chase: boolean; hidden: boolean; dancing: boolean; grab: number; slips: number; stamina: number; tired: boolean
  q: number; f: number; r: number; smoke: number; samosa: number; dist: number; arrest: number; exits: boolean; prompt: string; clue: string; radio: number; power: boolean; catches: number; officers: number; dive: number; seen: boolean; known: boolean; near: boolean
  noise: number; visibility: number; combo: number; crouch: boolean
}
export const useHud = create<Hud>(() => ({ time: 120, loot: 0, value: 0, quota: 8, coins: 0, suspicion: 0, chase: false, hidden: false, dancing: false, grab: 0, slips: 2, stamina: 1, tired: false, q: 0, f: 0, r: 0, smoke: 2, samosa: 3, dist: 99, arrest: 0, exits: false, prompt: '', clue: '', radio: 0, power: false, catches: 0, officers: 0, dive: 0, seen: false, known: false, near: false, noise: 0, visibility: 1, combo: 0, crouch: false }))
export const useBanner = create<{ id: number; text: string; sub?: string; tone: 'good' | 'bad' | 'event' }>(() => ({ id: 0, text: '', tone: 'event' }))
