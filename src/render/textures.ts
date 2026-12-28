import * as THREE from 'three'
import { BUILDINGS, H, LAYOUT, CELL, PROPS, PROP_DIM, STAIRS, W } from '../game/map'
import { Rng } from '../game/math'

const canvas = (w: number, h: number) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')!] as const }
const tex = (c: HTMLCanvasElement) => { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t }

/** Streets, markings, rangoli and baked contact shadows, painted once at load. */
export function groundTexture(px: number) {
  const s = px / W, [c, g] = canvas(px, Math.round(H * s)), r = new Rng(11)
  g.scale(s, s)
  const cell = (ch: string, x: number, z: number) => {
    const X = x * CELL, Z = z * CELL
    g.fillStyle = ch === '=' || /[1-4]/.test(ch) && (z > 8 && z < 13) ? '#5b5560' : ch === 'g' ? '#6aa84a' : ch === 'm' ? '#d39a63' : '#c08d62'
    g.fillRect(X - 0.02, Z - 0.02, CELL + 0.04, CELL + 0.04)
  }
  LAYOUT.forEach((row, z) => [...row].forEach((ch, x) => cell(ch, x, z)))
  // Paver joints on the gullies and market.
  LAYOUT.forEach((row, z) => [...row].forEach((ch, x) => {
    if (ch !== '.' && ch !== 'm') return
    for (let i = 0; i < 10; i++) for (let j = 0; j < 10; j++) {
      if (ch === '.' && r.chance(0.35)) continue
      g.fillStyle = ['rgba(120,66,40,.16)', 'rgba(255,226,180,.16)', 'rgba(90,50,40,.1)'][r.int(0, 2)]
      g.fillRect(x * CELL + i * 0.5 + (j % 2) * 0.25, z * CELL + j * 0.5, 0.46, 0.46)
    }
  }))
  // Asphalt speckle, patches and cracks.
  for (let i = 0; i < 2600; i++) { const h = r.chance(0.5), x = h ? r.range(0, W) : r.range(60, 70), z = h ? r.range(50, 60) : r.range(5, 110); g.fillStyle = r.chance(0.5) ? 'rgba(255,240,230,.07)' : 'rgba(20,10,30,.12)'; g.fillRect(x, z, r.range(0.05, 0.4), r.range(0.05, 0.3)) }
  for (let i = 0; i < 16; i++) { g.fillStyle = 'rgba(40,34,48,.4)'; g.fillRect(r.chance(0.6) ? r.range(2, 120) : r.range(61, 67), r.range(50.6, 57), r.range(1, 3), r.range(0.6, 1.8)) }
  g.strokeStyle = 'rgba(25,18,30,.35)'; g.lineWidth = 0.05
  for (let i = 0; i < 26; i++) { let x = r.range(0, W), z = r.range(50, 60); g.beginPath(); g.moveTo(x, z); for (let k = 0; k < 6; k++) { x += r.range(-0.8, 0.8); z += r.range(-0.5, 0.5); g.lineTo(x, z) } g.stroke() }
  // Lane paint.
  g.fillStyle = 'rgba(255,238,200,.75)'
  for (let x = 1; x < W; x += 4) if (x < 57 || x > 71) g.fillRect(x, 54.92, 2, 0.16)
  for (let z = 7; z < 109; z += 4) if (z < 47 || z > 61) g.fillRect(64.92, z, 0.16, 2)
  for (const x of [57.4, 70.8]) for (let z = 50.6; z < 59.6; z += 1.3) g.fillRect(x, z, 1.9, 0.62)
  for (const z of [47.4, 60.8]) for (let x = 60.6; x < 69.6; x += 1.3) g.fillRect(x, z, 0.62, 1.9)
  g.strokeStyle = '#ffcf4d'; g.lineWidth = 0.16
  for (const z of [50.12, 59.88]) { g.beginPath(); g.moveTo(0, z); g.lineTo(60, z); g.moveTo(70, z); g.lineTo(W, z); g.stroke() }
  for (const x of [60.12, 69.88]) { g.beginPath(); g.moveTo(x, 5); g.lineTo(x, 50); g.moveTo(x, 60); g.lineTo(x, 110); g.stroke() }
  // Open drains along the houses.
  g.fillStyle = 'rgba(60,42,48,.55)'
  for (const b of BUILDINGS) { if (b.border) continue; g.fillRect(b.x0 - 0.42, b.z0 - 0.42, b.x1 - b.x0 + 0.84, 0.16); g.fillRect(b.x0 - 0.42, b.z1 + 0.26, b.x1 - b.x0 + 0.84, 0.16); g.fillRect(b.x0 - 0.42, b.z0 - 0.42, 0.16, b.z1 - b.z0 + 0.84); g.fillRect(b.x1 + 0.26, b.z0 - 0.42, 0.16, b.z1 - b.z0 + 0.84) }
  // Park: mown stripes, dust pitch, flowers and a walking loop.
  for (let i = 0; i < 12; i++) { g.fillStyle = i % 2 ? 'rgba(255,255,150,.08)' : 'rgba(20,70,20,.1)'; g.fillRect(75 + i * 3.75, 10, 3.75, 25) }
  g.strokeStyle = '#d8b07a'; g.lineWidth = 1.7; g.beginPath(); g.ellipse(97.5, 22.5, 18.5, 9.6, 0, 0, 7); g.stroke()
  g.fillStyle = '#d9b27c'; g.fillRect(93.6, 14.5, 2.8, 17)
  g.strokeStyle = '#fff'; g.lineWidth = 0.12; for (const z of [17, 28.2]) { g.beginPath(); g.moveTo(93.4, z); g.lineTo(96.6, z); g.stroke() }
  for (let i = 0; i < 420; i++) { const x = r.range(75.5, 119.5), z = r.range(10.5, 34.5); g.fillStyle = r.pick(['#ffd23f', '#ff7ab6', '#ffffff', '#4f8f35', '#86c25c', '#4f8f35']); g.beginPath(); g.arc(x, z, r.range(0.06, 0.16), 0, 7); g.fill() }
  // Rangoli.
  for (const [x, z, q] of [[22.5, 22.5, 1.5], [42.4, 26.6, 1.1], [36.8, 81.4, 1.9], [87.4, 71.6, 1.4], [107.5, 43, 1.3], [57.5, 45, 1.2], [22.5, 94.4, 1.4], [107.5, 97.4, 1.2], [7.6, 55, 1.3]]) {
    const cs = r.shuffle(['#ff3d7f', '#ffd23f', '#24c1b0', '#ff8a2b', '#7a4bd6', '#ffffff'])
    for (let k = 4; k > 0; k--) { g.fillStyle = cs[k]; for (let a = 0; a < 8 + k * 2; a++) { const t = (a / (8 + k * 2)) * 6.283; g.beginPath(); g.ellipse(x + Math.cos(t) * q * k * 0.21, z + Math.sin(t) * q * k * 0.21, q * 0.17, q * 0.09, t, 0, 7); g.fill() } }
    g.fillStyle = cs[0]; g.beginPath(); g.arc(x, z, q * 0.13, 0, 7); g.fill()
  }
  // Manholes, leaves, litter, stains.
  for (let i = 0; i < 20; i++) { const x = r.range(6, 124), z = r.range(6, 108); if (LAYOUT[Math.floor(z / 5)][Math.floor(x / 5)] === 'g') continue; g.fillStyle = '#4b4550'; g.beginPath(); g.arc(x, z, 0.42, 0, 7); g.fill(); g.strokeStyle = '#6c6572'; g.lineWidth = 0.07; g.stroke() }
  for (let i = 0; i < 700; i++) { g.fillStyle = r.pick(['#e2a13c', '#b9502c', '#7c9a3f', '#f2e3c6', '#d93f63']); const x = r.range(0, W), z = r.range(0, H); g.save(); g.translate(x, z); g.rotate(r.range(0, 6)); g.fillRect(0, 0, r.range(0.06, 0.18), r.range(0.05, 0.12)); g.restore() }
  for (let i = 0; i < 40; i++) { const x = r.range(0, W), z = r.range(0, H), q = r.range(0.5, 1.8), gr = g.createRadialGradient(x, z, 0, x, z, q); gr.addColorStop(0, 'rgba(60,30,40,.2)'); gr.addColorStop(1, 'rgba(60,30,40,0)'); g.fillStyle = gr; g.fillRect(x - q, z - q, q * 2, q * 2) }
  // Baked ambient occlusion around everything that touches the ground.
  g.save(); g.shadowColor = 'rgba(40,14,50,.75)'
  const ao = (x0: number, z0: number, x1: number, z1: number, blur: number) => { g.shadowBlur = blur * s; g.fillStyle = 'rgba(48,24,52,.9)'; g.fillRect(x0, z0, x1 - x0, z1 - z0) }
  for (const b of BUILDINGS) { ao(b.x0, b.z0, b.x1, b.z1, 1.5); ao(b.x0, b.z0, b.x1, b.z1, 0.6) }
  for (const q of STAIRS) ao(q.x0, q.z0, q.x1, q.z1, 0.7)
  for (const p of PROPS) { const [a, b] = PROP_DIM[p.type], q = Math.round(p.rot / 1.5708) % 2, x = (q ? b : a) * 0.8, z = (q ? a : b) * 0.8; ao(p.x - x, p.z - z, p.x + x, p.z + z, 0.5) }
  g.restore()
  return tex(c)
}

export const SIGNS: [string, string, string, string][] = [
  // text, background, ink, border
  ['शर्मा स्वीट्स', '#d6283b', '#fff3c4', '#ffd23f'], ['GUPTA KIRANA', '#0f766e', '#fff', '#ffd23f'], ['LOVELY TAILORS', '#ff4f9a', '#fff', '#fff3c4'], ['PAPPU MOBILE', '#1f3fae', '#ffe14d', '#fff'],
  ['चाय • CHAI', '#ffb81c', '#7a1022', '#d6283b'], ['PAAN MAHAL', '#1d7a3a', '#fff', '#ffd23f'], ['VERMA MEDICALS', '#ffffff', '#c81e3a', '#0f766e'], ['BUNTY BAND PARTY', '#7a2bbd', '#ffe14d', '#ff9ac8'],
  ['RAJU HAIR STYLE', '#f25c05', '#fff', '#1f3fae'], ['SAMOSA CORNER', '#ffd23f', '#a3141f', '#a3141f'], ['CYBER CAFE ₹20/hr', '#111a45', '#6ff0ff', '#ff4f9a'], ['JUICE • जूस', '#ff8a2b', '#fff', '#1d7a3a'],
  ['TUITION 100% PASS', '#fff6dc', '#1f3fae', '#d6283b'], ['CHOR SE SAVDHAN', '#fff', '#d6283b', '#d6283b'], ['DOSA EXPRESS', '#c81e3a', '#ffe9a8', '#fff'], ['PATANG WALA', '#24c1b0', '#4a1057', '#fff'],
  ['TO-LET (NO CHOR)', '#fff6dc', '#111', '#111'], ['HORN OK PLEASE', '#ffc400', '#111', '#d6283b'], ['BIJLI GHAR', '#c9ced6', '#d6283b', '#444'], ['SAREE EMPORIUM', '#8d1452', '#ffd8ec', '#ffd23f'],
  ['KABADI KING', '#46505c', '#ffd23f', '#ff8a2b'], ['ICE GOLA', '#33a7e0', '#fff', '#ff4f9a'], ['STEEL BARTAN', '#dfe6ee', '#1f3fae', '#8894a4'], ['LADDOO HOUSE', '#ff9a1f', '#5a1020', '#fff'],
  ['चोर पुलिस नगर', '#0f4c81', '#fff', '#ffd23f'], ['UTTAR GALI', '#0b6b3a', '#fff', '#fff'], ['HIGHWAY →', '#0b6b3a', '#fff', '#fff'], ['NALA GATE', '#0b6b3a', '#fff', '#fff'],
  ['POLICE CHOWKI', '#12348a', '#fff', '#d6283b'], ['XEROX • ज़ेरॉक्स', '#fff', '#111', '#1f3fae'], ['AATA CHAKKI', '#a8501e', '#fff1d0', '#ffd23f'], ['DJ WALE BABU', '#1a1030', '#ff5fa2', '#6ff0ff'],
]
/** 4×8 sign boards on top, 8×4 posters below. */
export function signAtlas() {
  const [c, g] = canvas(2048, 2048)
  g.textAlign = 'center'; g.textBaseline = 'middle'
  SIGNS.forEach(([t, bg, ink, edge], i) => {
    const x = (i % 4) * 512, y = Math.floor(i / 4) * 128
    g.fillStyle = edge; g.fillRect(x, y, 512, 128); g.fillStyle = bg; g.fillRect(x + 9, y + 9, 494, 110)
    g.fillStyle = edge; for (const [a, b] of [[26, 26], [486, 26], [26, 102], [486, 102]]) { g.beginPath(); g.arc(x + a, y + b, 7, 0, 7); g.fill() }
    let f = 74; do { g.font = `400 ${f}px Modak, "Baloo 2", sans-serif`; f -= 3 } while (g.measureText(t).width > 440 && f > 20)
    g.fillStyle = 'rgba(0,0,0,.28)'; g.fillText(t, x + 259, y + 72); g.fillStyle = ink; g.fillText(t, x + 256, y + 68)
  })
  const P: [string, string, string, string][] = [
    ['WANTED', 'Rs 501 INAAM', '#f3dfb0', '#5a2a14'], ['LOST DOG', 'Naam: Sheru', '#fff', '#c81e3a'], ['VOTE DO', 'Chunaav chinh: Chappal', '#ff8a2b', '#fff'], ['GYM', '3 din mein body', '#111a45', '#ffe14d'],
    ['BABA JI', 'Har samasya ka hal', '#7a2bbd', '#ffe14d'], ['CIRCUS', 'Aaj raat 7 baje', '#d6283b', '#ffe9a8'], ['PG FOR BOYS', 'Khaana ghar jaisa', '#c9f0d0', '#0b6b3a'], ['NO PARKING', 'Hawa nikaal denge', '#fff', '#d6283b'],
    ['KUSHTI', 'Pehelwan vs Pehelwan', '#ffc400', '#7a1022'], ['ENGLISH', 'Bolna seekho', '#33a7e0', '#fff'], ['SHAADI', 'Bio-data ready', '#ff4f9a', '#fff'], ['BIG SALE', 'Sab kuch 99', '#ffe14d', '#d6283b'],
  ]
  for (let i = 0; i < 32; i++) {
    const [a, b, bg, ink] = P[i % P.length], x = (i % 8) * 256, y = 1024 + Math.floor(i / 8) * 256
    g.fillStyle = bg; g.fillRect(x, y, 256, 256); g.strokeStyle = ink; g.lineWidth = 8; g.strokeRect(x + 12, y + 12, 232, 232)
    g.fillStyle = ink; let f = 66; do { g.font = `400 ${f}px Modak, sans-serif`; f -= 3 } while (g.measureText(a).width > 205)
    g.fillText(a, x + 128, y + 62)
    g.beginPath(); g.arc(x + 128, y + 136, 38, 0, 7); g.fill(); g.fillStyle = bg; g.fillRect(x + 96, y + 122, 64, 16); g.fillStyle = ink; g.fillRect(x + 106, y + 126, 12, 8); g.fillRect(x + 138, y + 126, 12, 8)
    f = 26; do { g.font = `800 ${f}px "Baloo 2", sans-serif`; f -= 1 } while (g.measureText(b).width > 215)
    g.fillText(b, x + 128, y + 214)
  }
  return tex(c)
}
export const signUV = (i: number): [number, number, number, number] => { const x = (i % 4) / 4, y = Math.floor(i / 4) / 16; return [x, 1 - y - 1 / 16, x + 0.25, 1 - y] }
export const posterUV = (i: number): [number, number, number, number] => { const x = (i % 8) / 8, y = 0.5 + Math.floor((i % 32) / 8) / 8; return [x, 1 - y - 1 / 8, x + 1 / 8, 1 - y] }

/** Icon sprites: ? ! samosa stars, drawn rather than pulled from an emoji font. */
export function iconTexture(kind: 'q' | 'bang' | 'eat' | 'dizzy' | 'arrow') {
  const [c, g] = canvas(128, 128)
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round'
  if (kind === 'q' || kind === 'bang') {
    g.font = '400 118px Modak, sans-serif'; g.lineWidth = 16; g.strokeStyle = '#2a0f35'; const t = kind === 'q' ? '?' : '!'
    g.strokeText(t, 64, 70); g.fillStyle = kind === 'q' ? '#ffd23f' : '#ff3355'; g.fillText(t, 64, 70)
  } else if (kind === 'eat') {
    g.fillStyle = '#2a0f35'; g.beginPath(); g.moveTo(64, 10); g.lineTo(120, 108); g.lineTo(8, 108); g.closePath(); g.fill(); g.fillStyle = '#e89a35'; g.beginPath(); g.moveTo(64, 26); g.lineTo(106, 100); g.lineTo(22, 100); g.closePath(); g.fill()
    g.strokeStyle = '#b86a1c'; g.lineWidth = 6; g.beginPath(); g.moveTo(26, 88); g.lineTo(102, 88); g.stroke()
  } else if (kind === 'dizzy') {
    for (let i = 0; i < 3; i++) { g.save(); g.translate(26 + i * 38, 64 + (i % 2 ? -14 : 8)); g.beginPath(); for (let k = 0; k < 10; k++) { const a = (k / 10) * 6.283, r = k % 2 ? 9 : 21; g.lineTo(Math.sin(a) * r, -Math.cos(a) * r) } g.closePath(); g.lineWidth = 8; g.strokeStyle = '#2a0f35'; g.stroke(); g.fillStyle = '#ffd23f'; g.fill(); g.restore() }
  } else { g.fillStyle = '#fff'; g.beginPath(); g.moveTo(64, 110); g.lineTo(14, 44); g.lineTo(46, 44); g.lineTo(46, 12); g.lineTo(82, 12); g.lineTo(82, 44); g.lineTo(114, 44); g.closePath(); g.fill() }
  return tex(c)
}
/** Soft round glow for lamps and beacons. */
export function glowTexture() {
  const [c, g] = canvas(64, 64), gr = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64)
  return tex(c)
}
