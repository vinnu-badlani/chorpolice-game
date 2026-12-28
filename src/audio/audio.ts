/** All sound is synthesised here with Web Audio: nothing to download, nothing to license. */
import type { Sfx } from '../game/types'

let ac: AudioContext | null = null, master: GainNode, sfxBus: GainNode, musicBus: GainNode, duck: GainNode, amb: GainNode, noise: AudioBuffer
const on = { music: true, sfx: true, voice: true }
const vol = { music: 1, sfx: 1, voice: 1 }
let wet: GainNode, rainGain: GainNode, voiceBus: GainNode, tense = false
let siren: { a: OscillatorNode; g: GainNode; p: StereoPannerNode; f: BiquadFilterNode } | null = null
export type Surface = 'road' | 'paver' | 'grass' | 'roof' | 'wood' | 'wet'
let intensity = 0, wanted = false, step = 0, nextT = 0, timer = 0
export const listener = { x: 0, z: 0, yaw: 0 }

export function unlock() {
  if (ac) { if (ac.state === 'suspended') void ac.resume(); return }
  try { ac = new AudioContext() } catch { return }
  const lim = ac.createDynamicsCompressor(); lim.threshold.value = -12; lim.ratio.value = 8; lim.connect(ac.destination)
  const g = (v: number, to: AudioNode) => { const n = ac!.createGain(); n.gain.value = v; n.connect(to); return n }
  master = g(0.8, lim); sfxBus = g(on.sfx ? vol.sfx : 0, master); duck = g(1, master); musicBus = g(on.music ? 0.42 * vol.music : 0, duck); amb = g(0, sfxBus); voiceBus = g(vol.voice, sfxBus)
  noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  // Street murmur: two slow band-passed noise beds.
  for (const [f, q, v] of [[380, 0.7, 0.05], [900, 1.4, 0.022]]) { const s = ac.createBufferSource(); s.buffer = noise; s.loop = true; const b = ac.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = f; b.Q.value = q; const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = 0.3 + f / 1500; lg.gain.value = v * 0.6; const o = g(v, amb); l.connect(lg).connect(o.gain); l.start(); s.connect(b).connect(o); s.start(Math.random()) }
  // A short, synthetic slap-back: how sound behaves between two close walls.
  const ir = ac.createBuffer(2, Math.floor(ac.sampleRate * 0.9), ac.sampleRate)
  for (let c = 0; c < 2; c++) { const b = ir.getChannelData(c); for (let i = 0; i < b.length; i++) b[i] = (Math.random() * 2 - 1) * (1 - i / b.length) ** 3.2 }
  const conv = ac.createConvolver(); conv.buffer = ir; wet = g(0, master); conv.connect(wet); sfxBus.connect(conv)
  const rs = ac.createBufferSource(), hp = ac.createBiquadFilter(); rs.buffer = noise; rs.loop = true; hp.type = 'highpass'; hp.frequency.value = 1900; rainGain = g(0, sfxBus); rs.connect(hp).connect(rainGain); rs.start()
  timer = window.setInterval(schedule, 40)
  document.addEventListener('visibilitychange', () => { if (!ac) return; if (document.hidden) void ac.suspend(); else void ac.resume() })
}
export function setAudio(k: keyof typeof on, v: boolean) {
  on[k] = v
  if (!ac) return
  if (k === 'music') musicBus.gain.setTargetAtTime(v ? 0.42 * vol.music : 0, ac.currentTime, 0.05)
  if (k === 'sfx') sfxBus.gain.setTargetAtTime(v ? vol.sfx : 0, ac.currentTime, 0.05)
  if (k === 'voice' && !v && 'speechSynthesis' in window) speechSynthesis.cancel()
}
export function setVolume(k: keyof typeof vol, v: number) {
  vol[k] = v
  if (!ac) return
  if (k === 'voice') voiceBus.gain.setTargetAtTime(v, ac.currentTime, 0.05)
  else setAudio(k, on[k])
}
export const setMusic = (playing: boolean, level: number, suspense = false) => { wanted = playing; intensity = level; tense = suspense }
export function setSpace(reverb: number, rain: number) {
  if (!ac) return
  wet.gain.setTargetAtTime(reverb, ac.currentTime, 0.3); rainGain.gain.setTargetAtTime(rain * 0.07, ac.currentTime, 0.5)
}
/**
 * The nearest chasing officer carries a wailing siren. Louder as they close in,
 * panned to their side, pitched by closing speed (Doppler) and muffled behind walls.
 */
export function setSiren(level: number, pan = 0, closing = 0, muffled = false) {
  if (!ac || ac.state !== 'running') return
  if (!siren) {
    if (level <= 0) return
    const a = ac.createOscillator(), lfo = ac.createOscillator(), lg = ac.createGain(), f = ac.createBiquadFilter(), g = ac.createGain(), p = ac.createStereoPanner()
    a.type = 'triangle'; a.frequency.value = 760; lfo.type = 'triangle'; lfo.frequency.value = 0.9; lg.gain.value = 190; lfo.connect(lg).connect(a.frequency)
    f.type = 'lowpass'; f.frequency.value = 4000; g.gain.value = 0; a.connect(f).connect(g).connect(p).connect(sfxBus); a.start(); lfo.start()
    siren = { a, g, p, f }
  }
  const t = ac.currentTime
  siren.g.gain.setTargetAtTime(level * 0.11, t, 0.12); siren.p.pan.setTargetAtTime(Math.max(-0.8, Math.min(0.8, pan)), t, 0.1)
  siren.a.detune.setTargetAtTime(1200 * Math.log2(343 / (343 - Math.max(-30, Math.min(30, closing * 3)))), t, 0.1)
  siren.f.frequency.setTargetAtTime(muffled ? 700 : 4000, t, 0.15)
}
export function footstep(surface: Surface, v: number, rustle: boolean) {
  if (!ac || ac.state !== 'running' || !on.sfx) return
  const t = ac.currentTime, o = ac.createGain(); o.gain.value = v; o.connect(sfxBus)
  setTimeout(() => o.disconnect(), 500)
  const j = 0.85 + Math.random() * 0.3
  if (surface === 'road') hiss(330 * j, 1.2, 0.05, 0.24, o)
  else if (surface === 'paver') { hiss(620 * j, 1.6, 0.045, 0.2, o); tone(150 * j, 90, 0.04, 'sine', 0.14, o) }
  else if (surface === 'grass') { hiss(2400 * j, 0.6, 0.1, 0.09, o); hiss(900 * j, 0.8, 0.07, 0.07, o, t + 0.02) }
  else if (surface === 'roof') { tone(190 * j, 70, 0.08, 'sine', 0.32, o); hiss(900 * j, 1, 0.04, 0.16, o) }
  else if (surface === 'wood') { tone(280 * j, 150, 0.09, 'triangle', 0.3, o); hiss(1100 * j, 3, 0.04, 0.16, o) }
  else { hiss(1500 * j, 0.7, 0.13, 0.22, o, t, 'bandpass', 500); hiss(3600 * j, 1, 0.06, 0.08, o) }
  if (rustle) hiss(4800 * j, 0.8, 0.09, 0.035, o, t + 0.07)
}
export const setAmbience = (v: number) => { if (ac) amb.gain.setTargetAtTime(v, ac.currentTime, 0.4) }

function tone(f0: number, f1: number, dur: number, type: OscillatorType, v: number, to: AudioNode, t = ac!.currentTime, a = 0.005) {
  const o = ac!.createOscillator(), g = ac!.createGain()
  o.type = type; o.frequency.setValueAtTime(Math.max(20, f0), t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur)
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g).connect(to); o.start(t); o.stop(t + dur + 0.02)
}
function hiss(f: number, q: number, dur: number, v: number, to: AudioNode, t = ac!.currentTime, type: BiquadFilterType = 'bandpass', f1 = f) {
  const s = ac!.createBufferSource(), b = ac!.createBiquadFilter(), g = ac!.createGain()
  s.buffer = noise; b.type = type; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(f1, t + dur); b.Q.value = q
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  s.connect(b).connect(g).connect(to); s.start(t, Math.random()); s.stop(t + dur + 0.02)
}

// ------------------------------------------------------------------ music: dhol, bass, reed
const mtof = (m: number) => 440 * 2 ** ((m - 69) / 12)
const SCALE = [0, 1, 4, 5, 7, 8, 11, 12, 13, 16]
const PH = [[0, -1, 1, 2, -1, 3, 2, 1, 0, -1, 2, 3, 4, -1, 3, 2], [4, -1, 5, 4, 3, -1, 2, 3, 4, 3, 2, 1, 0, -1, -1, -1], [7, -1, 6, 7, 5, -1, 4, 5, 4, 3, 2, 3, 1, -1, 0, -1], [0, 2, 1, 2, 3, -1, 4, -1, 5, 4, 3, 4, 2, 1, 0, -1]]
const DHA = [1, 0, 0, 1, 0, 0, 1, 0, 1, 0, 0, 1, 0, 1, 0, 0], NA = [0, 0, 1, 0, 1, 0, 1, 1, 0, 0, 1, 0, 1, 0, 1, 1], BASS = [0, -1, -1, 0, -1, -1, 0, -1, 1, -1, -1, 1, -1, 0, -1, -1]
function schedule() {
  if (!ac || ac.state !== 'running') return
  if (!wanted) { nextT = 0; return }
  if (nextT < ac.currentTime) nextT = ac.currentTime + 0.05
  while (nextT < ac.currentTime + 0.14) {
    if (tense) {
      // Hiding: the band stops. A low drone and your own heartbeat.
      const t = nextT, i = step % 16
      if (i === 0 || i === 2 || i === 8 || i === 10) tone(68, 42, 0.16, 'sine', i % 8 ? 0.6 : 0.95, musicBus, t)
      if (i === 0) { tone(mtof(38), mtof(38), 2.2, 'triangle', 0.16, musicBus, t, 0.6); tone(mtof(39), mtof(39), 2.2, 'sine', 0.1, musicBus, t, 0.8) }
      if (i === 6 && Math.floor(step / 16) % 2) tone(mtof(86), mtof(85), 0.9, 'sine', 0.035, musicBus, t, 0.3)
      nextT += 0.13; step++
      continue
    }
    const t = nextT, i = step % 16, bar = Math.floor(step / 16), hot = intensity > 0.55, bpm = 104 + intensity * 38, six = 60 / bpm / 4
    const T = t + (i % 2 ? six * 0.12 : 0)
    if (DHA[i]) { tone(150, 62, 0.22, 'sine', 0.85, musicBus, T); hiss(220, 1, 0.05, 0.3, musicBus, T) }
    if (NA[i] || (hot && i % 2)) { tone(620, 480, 0.06, 'triangle', hot ? 0.3 : 0.2, musicBus, T); hiss(2600, 2.5, 0.05, hot ? 0.4 : 0.24, musicBus, T) }
    if (hot && bar % 2 && i > 11) hiss(3400, 3, 0.04, 0.4, musicBus, T + six / 2)
    if (i === 4 || i === 12) for (const o of [0, 0.012, 0.024]) hiss(1500, 1.2, 0.09, 0.2 + intensity * 0.12, musicBus, T + o)
    if (BASS[i] >= 0) { const n = 38 + SCALE[BASS[i]] + (bar % 4 === 3 ? 5 : 0); tone(mtof(n), mtof(n) * 0.99, 0.2, 'sawtooth', 0.12 + intensity * 0.08, musicBus, T) }
    const ph = PH[bar % 4][i]
    if (ph >= 0 && (intensity > 0.2 ? bar % 8 < 6 : bar % 4 < 2)) reed(mtof(62 + SCALE[ph]), T, six * 1.5, 0.1 + intensity * 0.06)
    if (hot && i % 4 === 2) tone(mtof(74 + SCALE[(bar + i) % 5]), mtof(74), 0.08, 'square', 0.035, musicBus, T)
    nextT += six; step++
  }
}
/** Nasal, slightly bent: a cartoon shehnai. */
function reed(f: number, t: number, d: number, v: number) {
  const o = ac!.createOscillator(), o2 = ac!.createOscillator(), b = ac!.createBiquadFilter(), g = ac!.createGain(), vib = ac!.createOscillator(), vg = ac!.createGain()
  o.type = 'sawtooth'; o2.type = 'square'; o.frequency.setValueAtTime(f * 0.95, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.05); o2.frequency.value = f * 1.004
  vib.frequency.value = 6.4; vg.gain.value = f * 0.011; vib.connect(vg); vg.connect(o.frequency); vg.connect(o2.frequency)
  b.type = 'bandpass'; b.frequency.value = 1500; b.Q.value = 1.3; g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.03); g.gain.setValueAtTime(v, t + d * 0.6); g.gain.exponentialRampToValueAtTime(0.0001, t + d)
  o.connect(b); o2.connect(b); b.connect(g).connect(musicBus); for (const x of [o, o2, vib]) { x.start(t); x.stop(t + d + 0.03) }
}

// ------------------------------------------------------------------ effects
let coinN = 0, coinT = 0
const last: Partial<Record<Sfx, number>> = {}
export function play(s: Sfx, x?: number, z?: number, v = 1, muffled = false) {
  if (!ac || ac.state !== 'running' || !on.sfx) return
  const t = ac.currentTime
  if (t - (last[s] ?? -9) < (s === 'step' ? 0.05 : 0.035)) return
  last[s] = t
  let g = v, pan = 0
  if (x !== undefined && z !== undefined) { const dx = x - listener.x, dz = z - listener.z, d = Math.hypot(dx, dz); if (d > 55) return; g *= 1 / (1 + (d / 11) ** 2); if (d > 1) pan = Math.max(-0.8, Math.min(0.8, (dx * -Math.cos(listener.yaw) + dz * Math.sin(listener.yaw)) / d)) }
  if (g < 0.012) return
  const o = ac.createGain(), p = ac.createStereoPanner(); o.gain.value = g; p.pan.value = pan; if (muffled) { const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 850; o.connect(f).connect(p).connect(sfxBus) } else o.connect(p).connect(sfxBus)
  setTimeout(() => o.disconnect(), 4000)
  const N = (f: number, at: number, d: number, vol = 0.2, ty: OscillatorType = 'triangle') => tone(f, f, d, ty, vol, o, t + at)
  switch (s) {
    case 'step': hiss(300 + Math.random() * 180, 1.2, 0.05, 0.22, o); break
    case 'coin': coinN = t - coinT < 0.7 ? Math.min(7, coinN + 1) : 0; coinT = t; N(mtof(83 + SCALE[coinN]), 0, 0.09, 0.16, 'square'); N(mtof(88 + SCALE[coinN]), 0.06, 0.2, 0.14, 'square'); break
    case 'loot': [74, 78, 81, 86].forEach((m, i) => N(mtof(m), i * 0.055, 0.2, 0.2)); hiss(6000, 3, 0.25, 0.14, o); break
    case 'whistle': { const q = ac.createOscillator(), l = ac.createOscillator(), lg = ac.createGain(), k = ac.createGain(); q.type = 'square'; q.frequency.value = 2350; l.frequency.value = 38; lg.gain.value = 240; l.connect(lg).connect(q.frequency); k.gain.setValueAtTime(0.0001, t); for (const [a, b] of [[0, 0.16], [0.24, 0.75]]) { k.gain.setTargetAtTime(0.13, t + a, 0.01); k.gain.setTargetAtTime(0.0001, t + b, 0.02) } q.connect(k).connect(o); q.start(t); l.start(t); q.stop(t + 0.95); l.stop(t + 0.95); hiss(2500, 6, 0.7, 0.2, o); break }
    case 'vault': hiss(600, 1.2, 0.2, 0.4, o, t, 'bandpass', 2200); tone(200, 90, 0.1, 'sine', 0.3, o, t + 0.05); break
    case 'slide': hiss(2600, 0.7, 0.55, 0.45, o, t, 'bandpass', 500); break
    case 'climb': for (let i = 0; i < 4; i++) { tone(420 + i * 70, 380 + i * 70, 0.08, 'triangle', 0.2, o, t + i * 0.22); hiss(1800, 4, 0.05, 0.25, o, t + i * 0.22) } break
    case 'combo': N(mtof(90), 0, 0.07, 0.12, 'square'); N(mtof(97), 0.06, 0.16, 0.12, 'square'); break
    case 'thunder': hiss(220, 0.4, 2.2, 1, o, t, 'lowpass', 45); tone(70, 28, 1.6, 'sine', 0.7, o, t + 0.08, 0.1); break
    case 'jump': tone(260, 620, 0.16, 'sine', 0.22, o); break
    case 'land': hiss(180, 0.8, 0.12, 0.6, o); tone(110, 50, 0.12, 'sine', 0.4, o); break
    case 'bounce': tone(140, 900, 0.35, 'sine', 0.4, o); tone(150, 940, 0.4, 'triangle', 0.18, o, t + 0.03); break
    case 'smoke': hiss(900, 0.5, 0.9, 0.7, o, t, 'lowpass', 180); tone(160, 40, 0.3, 'sine', 0.6, o); break
    case 'throw': case 'dive': hiss(700, 1.4, 0.22, 0.4, o, t, 'bandpass', 2400); break
    case 'hide': hiss(900, 1, 0.12, 0.4, o); tone(220, 130, 0.14, 'square', 0.1, o, t + 0.08); break
    case 'unhide': tone(130, 260, 0.14, 'square', 0.1, o); hiss(1200, 1, 0.1, 0.3, o); break
    case 'spotted': [70, 71, 76].forEach((m, i) => { N(mtof(m), i * 0.07, 0.4, 0.17, 'sawtooth'); N(mtof(m - 12), i * 0.07, 0.4, 0.14, 'sawtooth') }); break
    case 'slip': tone(900, 180, 0.45, 'sine', 0.3, o); [86, 81, 78, 74].forEach((m, i) => N(mtof(m), 0.1 + i * 0.06, 0.1, 0.12, 'square')); break
    case 'near': N(mtof(86), 0, 0.09, 0.16); N(mtof(93), 0.07, 0.2, 0.16); break
    case 'arrest': hiss(3000, 5, 0.06, 0.6, o); hiss(3400, 5, 0.06, 0.6, o, t + 0.12); [50, 45, 38].forEach((m, i) => N(mtof(m), 0.25 + i * 0.2, 0.45, 0.35, 'sawtooth')); break
    case 'escape': [62, 66, 69, 74, 78, 81, 86].forEach((m, i) => N(mtof(m), i * 0.075, 0.35, 0.16, 'square')); break
    case 'win': [74, 74, 74, 78, 81, 78, 81, 86].forEach((m, i) => { N(mtof(m), i * 0.13, 0.3, 0.16, 'square'); N(mtof(m - 12), i * 0.13, 0.3, 0.14, 'sawtooth') }); for (let i = 0; i < 8; i++) tone(150, 60, 0.18, 'sine', 0.6, o, t + i * 0.13); break
    case 'lose': [67, 66, 65, 62].forEach((m, i) => tone(mtof(m), mtof(m - (i === 3 ? 3 : 0)), i === 3 ? 0.9 : 0.26, 'sawtooth', 0.18, o, t + i * 0.27)); break
    case 'bark': for (const a of [0, 0.19]) { tone(480, 210, 0.11, 'sawtooth', 0.36, o, t + a); hiss(900, 1.6, 0.1, 0.45, o, t + a) } break
    case 'horn': { const f = 330 + Math.random() * 130; for (const a of [0, 0.17]) { N(f, a, 0.13, 0.13, 'square'); N(f * 1.26, a, 0.13, 0.11, 'square') } break }
    case 'moo': tone(170, 118, 1.1, 'sawtooth', 0.3, o, t, 0.15); tone(172, 120, 1.1, 'triangle', 0.3, o, t, 0.15); break
    case 'radio': hiss(1800, 2, 0.5, 0.3, o); N(1250, 0.05, 0.07, 0.14, 'square'); N(1650, 0.42, 0.07, 0.14, 'square'); break
    case 'block': for (const a of [0, 0.16]) { hiss(260, 1, 0.16, 0.8, o, t + a); tone(170, 70, 0.16, 'square', 0.25, o, t + a) } break
    case 'thud': tone(170, 45, 0.2, 'sine', 0.7, o); hiss(500, 0.8, 0.1, 0.5, o); break
    case 'open': [69, 74, 78, 81].forEach((m, i) => { N(mtof(m), i * 0.1, 0.5, 0.16, 'triangle'); N(mtof(m + 12), i * 0.1, 0.5, 0.07, 'square') }); break
    case 'power': tone(420, 30, 0.9, 'sawtooth', 0.26, o); break
    case 'tick': N(1150, 0, 0.05, 0.2, 'square'); break
    case 'pigeon': for (let i = 0; i < 9; i++) hiss(700 + Math.random() * 500, 1.5, 0.05, 0.38 * (1 - i / 11), o, t + i * 0.055); break
    case 'bat': hiss(1500, 2, 0.05, 0.8, o); tone(700, 300, 0.06, 'triangle', 0.4, o); break
    case 'eat': for (let i = 0; i < 5; i++) hiss(1700, 1, 0.07, 0.4, o, t + i * 0.24); break
    case 'pant': for (let i = 0; i < 4; i++) hiss(i % 2 ? 700 : 1200, 1.2, 0.2, 0.3, o, t + i * 0.27); break
    case 'click': N(720, 0, 0.05, 0.13, 'square'); N(1080, 0.035, 0.07, 0.11, 'square'); break
    case 'event': for (let i = 0; i < 6; i++) { tone(150, 70, 0.1, 'sine', 0.6, o, t + i * 0.06); hiss(2400, 2, 0.04, 0.3, o, t + i * 0.06) } N(mtof(81), 0.36, 0.4, 0.15, 'square'); break
    case 'siren': for (let i = 0; i < 3; i++) { tone(620, 960, 0.3, 'triangle', 0.16, o, t + i * 0.6); tone(960, 620, 0.3, 'triangle', 0.16, o, t + 0.3 + i * 0.6) } break
  }
}
/** Real Hindi speech when the device has a Hindi voice; otherwise cartoon babble in the same rhythm. */
let hindi: SpeechSynthesisVoice | null | undefined, talkT = 0
export function speak(text: string, hi: string, pitch: number, gain: number, loud = false) {
  if (!ac || !on.voice || !on.sfx || gain < 0.05) return
  const now = performance.now()
  if (now - talkT < (loud ? 500 : 1500)) return
  talkT = now
  if (hindi === undefined || hindi === null) { try { hindi = speechSynthesis.getVoices().find(v => v.lang.replace('_', '-').toLowerCase().startsWith('hi')) ?? null } catch { hindi = null } }
  duck.gain.setTargetAtTime(0.5, ac.currentTime, 0.05); duck.gain.setTargetAtTime(1, ac.currentTime + 1.1, 0.25)
  if (hindi && hi) { try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(hi); u.voice = hindi; u.lang = hindi.lang; u.rate = 1.25; u.pitch = pitch; u.volume = Math.min(1, gain * 1.2 * vol.voice * vol.sfx); speechSynthesis.speak(u); return } catch { /* fall through to babble */ } }
  const syl = text.toLowerCase().match(/[aeiou]+/g) ?? ['a'], t = ac.currentTime, FM: Record<string, [number, number]> = { a: [760, 1250], e: [480, 1950], i: [330, 2300], o: [480, 900], u: [350, 800] }
  syl.slice(0, 14).forEach((q, i) => {
    const o = ac!.createOscillator(), g = ac!.createGain(), at = t + i * 0.105, f = 150 * pitch * (1 + Math.sin(i * 1.9) * 0.16 + (i === syl.length - 1 ? 0.22 : 0))
    o.type = 'sawtooth'; o.frequency.setValueAtTime(f, at); o.frequency.linearRampToValueAtTime(f * 0.92, at + 0.09); g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.5 * gain, at + 0.018); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.1)
    for (const c of FM[q[0]]) { const b = ac!.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = c * (0.8 + pitch * 0.2); b.Q.value = 7; o.connect(b).connect(g) }
    g.connect(voiceBus); o.start(at); o.stop(at + 0.12)
  })
}
export const audioState = () => ({ state: ac?.state ?? 'none', timer })
