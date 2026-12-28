/**
 * The mohalla. One character is a 5 m × 5 m cell, the origin is the top-left corner,
 * +x runs right (east) and +z runs down (south). The same data drives rendering,
 * collisions, the nav grid and the minimap, so they can never disagree.
 */
export const CELL = 5
export const LAYOUT = [
  '#####################1####',
  '#...........==...........#',
  '#.AA.BBB.CC.==.ggggggggg.#',
  '#.AA.BBB.CC.==.ggggggggg.#',
  '#.AA.....CC.==.ggggggggg.#',
  '#....DDD....==.ggggggggg.#',
  '#.EE.DDD.FF.==.ggggggggg.#',
  '#.EE.....FF.==...........#',
  '#.EE.GGG.FF.==.HHH.II.JJ.#',
  '#....GGG....==.HHH.II.JJ.#',
  '2========================3',
  '2========================3',
  '#.KK.LL.MMM.==.PP.QQQ.RR.#',
  '#.KK.LL.MMM.==.PP.QQQ.RR.#',
  '#.KK........==.PP.....RR.#',
  '#....mmmmmm.==....SSS....#',
  '#.NN.mmmmmm.==.TT.SSS.UU.#',
  '#.NN.mmmmmm.==.TT.....UU.#',
  '#....mmmmmm.==.TT.VVV.UU.#',
  '#.OO........==....VVV....#',
  '#.OO.WW.XXX.==.YY.....ZZ.#',
  '#...........==...........#',
  '#####4####################',
] as const
export const COLS = LAYOUT[0].length
export const ROWS = LAYOUT.length
export const W = COLS * CELL
export const H = ROWS * CELL
export const cellAt = (x: number, z: number) => LAYOUT[Math.floor(z / CELL)]?.[Math.floor(x / CELL)] ?? '#'

export interface Box {
  x0: number; x1: number; z0: number; z1: number; y0: number; y1: number
  /** Can stand and path-find on top (roofs, planks, stair treads). */
  walk?: boolean
  /** Stair id: treads of one staircase connect to each other in the nav graph. */
  ramp?: number
  /** Too low or too thin to block sight. */
  see?: boolean
}
export interface Building { id: string; x0: number; x1: number; z0: number; z1: number; h: number; low: boolean; border: boolean }

const LOW = 'BDGQSVLM'
export const ROOF_H = 4

function findBuildings(): Building[] {
  const out: Building[] = []
  const seen = new Set<string>()
  const heights = [7.2, 9.4, 6.4, 10.6, 8.1, 7.6, 9.9]
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const ch = LAYOUT[r][c]
    if (!/[A-Z]/.test(ch) || seen.has(ch)) continue
    seen.add(ch)
    let c1 = c, r1 = r
    while (LAYOUT[r][c1 + 1] === ch) c1++
    while (LAYOUT[r1 + 1]?.[c] === ch) r1++
    const low = LOW.includes(ch)
    out.push({ id: ch, x0: c * CELL, x1: (c1 + 1) * CELL, z0: r * CELL, z1: (r1 + 1) * CELL, h: low ? ROOF_H : heights[out.length % heights.length], low, border: false })
  }
  // Perimeter: chop the boundary runs into terraces of 2-3 cells.
  let n = 0
  const push = (c0: number, r0: number, c1: number, r1: number) =>
    out.push({ id: '#' + n, x0: c0 * CELL, x1: (c1 + 1) * CELL, z0: r0 * CELL, z1: (r1 + 1) * CELL, h: heights[(n++ * 3 + 1) % heights.length] + 1.5, low: false, border: true })
  for (const r of [0, ROWS - 1]) {
    let c = 0
    while (c < COLS) {
      if (LAYOUT[r][c] !== '#') { c++; continue }
      let e = c
      while (e + 1 < COLS && LAYOUT[r][e + 1] === '#' && e - c < 2) e++
      push(c, r, e, r); c = e + 1
    }
  }
  for (const c of [0, COLS - 1]) {
    let r = 1
    while (r < ROWS - 1) {
      if (LAYOUT[r][c] !== '#') { r++; continue }
      let e = r
      while (e + 1 < ROWS - 1 && LAYOUT[e + 1][c] === '#' && e - r < 2) e++
      push(c, r, c, e); r = e + 1
    }
  }
  return out
}
export const BUILDINGS = findBuildings()
export const building = (id: string) => BUILDINGS.find(b => b.id === id)!

/** Outside stairs: 10 treads climbing from the low end to roof height. */
export interface Stair { x0: number; x1: number; z0: number; z1: number; axis: 'x' | 'z'; dir: 1 | -1 }
export const STAIRS: Stair[] = [
  { x0: 40, x1: 41.5, z0: 10, z1: 18, axis: 'z', dir: 1 },
  { x0: 23.5, x1: 25, z0: 41.6, z1: 49.6, axis: 'z', dir: -1 },
  { x0: 88.5, x1: 90, z0: 61, z1: 69, axis: 'z', dir: 1 },
  { x0: 105, x1: 106.5, z0: 91, z1: 99, axis: 'z', dir: -1 },
  { x0: 46, x1: 54, z0: 70, z1: 71.5, axis: 'x', dir: -1 },
]
/** Wooden planks between terraces. The other gaps need a sprint jump. */
export const PLANKS: Box[] = [
  { x0: 31, x1: 32.6, z0: 34.7, z1: 40.3, y0: 3.86, y1: 4, walk: true },
  { x0: 95, x1: 96.6, z0: 69.7, z1: 75.3, y0: 3.86, y1: 4, walk: true },
  { x0: 34.7, x1: 40.3, z0: 64, z1: 65.6, y0: 3.86, y1: 4, walk: true },
]

export type PropType =
  | 'scooter' | 'auto' | 'taxi' | 'thela' | 'tapri' | 'paan' | 'stall' | 'bin' | 'carton' | 'tank' | 'hay' | 'tree' | 'bench'
  | 'pole' | 'lamp' | 'crates' | 'sacks' | 'pump' | 'postbox' | 'transformer' | 'slide' | 'swing' | 'hedge' | 'khatiya' | 'pots' | 'bicycle'
/** Half width (x), half depth (z) and height of the collider, before rotation. */
export const PROP_DIM: Record<PropType, [number, number, number]> = {
  scooter: [0.35, 0.85, 1], auto: [0.75, 1.35, 1.9], taxi: [0.9, 2.05, 1.5], thela: [0.7, 1.15, 1], tapri: [1.7, 1.0, 2.5], paan: [1.15, 0.85, 2.7],
  stall: [1.35, 0.85, 1], bin: [0.95, 0.6, 1.25], carton: [0.55, 0.55, 1.1], tank: [0.75, 0.75, 1.7], hay: [1.1, 0.8, 1.2], tree: [0.38, 0.38, 4.5], bench: [0.9, 0.32, 0.5],
  pole: [0.16, 0.16, 7], lamp: [0.13, 0.13, 5], crates: [0.6, 0.5, 0.95], sacks: [0.65, 0.5, 0.8], pump: [0.3, 0.3, 1.2], postbox: [0.3, 0.3, 1.4],
  transformer: [0.8, 0.6, 2.2], slide: [0.55, 1.7, 1.9], swing: [1.6, 0.25, 0.4], hedge: [2.2, 0.4, 0.8], khatiya: [0.95, 0.65, 0.45], pots: [0.55, 0.45, 0.7], bicycle: [0.22, 0.85, 1],
}
export interface Prop { type: PropType; x: number; z: number; rot: number; v: number }
const P = (type: PropType, x: number, z: number, quarter = 0, v = 0): Prop => ({ type, x, z, rot: quarter * Math.PI / 2, v })

export const PROPS: Prop[] = [
  // --- main road and crossing
  P('tapri', 57.8, 48.4, 0), P('bench', 53.9, 49.2, 0), P('paan', 71.6, 61.4, 2), P('taxi', 20, 51.2, 1), P('auto', 28.5, 51, 1), P('auto', 32.5, 51, 1, 1),
  P('scooter', 44, 50.9, 1, 1), P('scooter', 45.6, 50.9, 1, 2), P('auto', 84, 51, 1, 2), P('taxi', 97, 58.9, 1, 1), P('scooter', 109, 59.1, 1), P('scooter', 111, 59.1, 1, 3),
  P('thela', 78, 58.7, 1), P('bin', 14, 58.9, 0), P('postbox', 73.6, 50.6), P('transformer', 56.5, 61.2, 0), P('bin', 116.6, 51, 0, 1),
  // --- north-south road pavements
  P('thela', 57.2, 33, 0, 1), P('scooter', 56, 24, 0, 2), P('bicycle', 56, 20.4, 0), P('crates', 56, 13), P('carton', 56.2, 40.6), P('bin', 72.2, 41, 1),
  P('bench', 72.2, 36.6, 1), P('auto', 57, 80, 0), P('scooter', 73.6, 84.5, 0, 1), P('thela', 73, 93, 0, 2), P('crates', 56.2, 101), P('tank', 73.9, 73, 0), P('carton', 73.8, 104),
  // --- north-west residential gullies
  P('scooter', 6.2, 14, 0), P('pots', 6, 20), P('bin', 6.3, 27, 1), P('tank', 23.9, 13), P('scooter', 21.2, 18, 0, 3), P('carton', 21, 26.2), P('sacks', 43.9, 22.2),
  P('bicycle', 44.2, 13.5, 0, 1), P('bin', 27.6, 24, 0, 2), P('pots', 38.4, 21), P('hay', 21.6, 33.4, 1), P('pump', 43.4, 33.5), P('khatiya', 41.1, 29.6, 1), P('bin', 28.6, 36.1, 0),
  P('crates', 38.6, 38.8), P('scooter', 6.2, 36, 0, 2), P('carton', 13, 47.6), P('tank', 8.6, 48.6), P('hay', 43.6, 43.4, 1), P('scooter', 53.4, 26.4, 1), P('sacks', 47, 26.2), P('bin', 16, 6.4, 0),
  P('carton', 33, 6.2), P('auto', 45, 6.6, 1, 1), P('pots', 24, 6.1), P('tree', 8.4, 26.2), P('tree', 52, 7.2),
  // --- park
  P('tree', 78.5, 13), P('tree', 116, 13.4), P('tree', 79, 32), P('tree', 115.6, 31.4), P('tree', 97, 11.6), P('tree', 104.5, 32.4), P('hedge', 82, 10.4), P('hedge', 110, 10.4),
  P('hedge', 88, 34.5), P('hedge', 109, 34.6), P('hedge', 75.5, 22, 1), P('hedge', 119.6, 21, 1), P('bench', 86, 13.4), P('bench', 108.6, 13.2), P('bench', 84.6, 31.6, 2),
  P('slide', 113, 22.8), P('swing', 108.6, 27.6, 1), P('hay', 80.6, 25), P('carton', 100.6, 34.2), P('bin', 121.4, 36.6, 0), P('tank', 122.6, 8), P('sacks', 91, 6.6),
  // --- strip under the park
  P('bin', 92, 38.6), P('scooter', 104.5, 38.9, 1), P('carton', 111, 41.6), P('crates', 91.2, 46), P('pots', 106.2, 48.2), P('bicycle', 121.2, 44, 0), P('hay', 76.4, 36.6),
  // --- market
  P('stall', 29, 78.2, 0, 0), P('stall', 34, 78.2, 0, 1), P('stall', 39, 78.2, 0, 2), P('stall', 47, 78.2, 0, 3), P('stall', 29, 84.6, 2, 4), P('stall', 34, 84.6, 2, 5), P('stall', 43, 84.6, 2, 0),
  P('stall', 48, 84.6, 2, 1), P('stall', 29, 91, 0, 2), P('stall', 38, 91, 0, 3), P('stall', 43, 91, 0, 4), P('stall', 48, 91, 0, 5), P('carton', 52.6, 82), P('crates', 26.2, 88), P('sacks', 43.4, 75.8),
  P('bin', 25.9, 94, 1), P('thela', 52.8, 88.4, 0, 1), P('khatiya', 38.8, 61.8, 1), P('khatiya', 24, 66.6, 1),
  // --- south-west
  P('scooter', 6.2, 63, 0, 1), P('bin', 6.4, 70, 1), P('tank', 21.2, 61.2), P('hay', 8, 76.2), P('pump', 21, 77), P('carton', 6.2, 84), P('scooter', 21.4, 82, 0, 2), P('bin', 12, 93.8, 0, 1),
  P('sacks', 6.1, 98), P('pots', 21.4, 97.8), P('auto', 38, 106.6, 1, 2), P('bin', 16.6, 108.4, 0), P('crates', 36.4, 103), P('tree', 21.6, 106.6), P('carton', 48, 108.6), P('scooter', 9, 108.6, 1),
  // --- south-east old gullies
  P('tank', 76, 75.8), P('bin', 88, 73, 0, 2), P('khatiya', 88.8, 80, 1), P('carton', 87, 88), P('sacks', 86, 64.2), P('scooter', 108.8, 63, 0, 3), P('hay', 107, 73.2), P('bin', 121.3, 66, 1, 1),
  P('pots', 121.6, 72), P('scooter', 121, 84, 0), P('carton', 108.6, 87.4), P('tank', 106.4, 82), P('crates', 91, 87.6), P('bin', 98, 103.8, 0, 1), P('pump', 88.4, 102.6), P('hay', 107.6, 102.4, 1),
  P('bicycle', 121.4, 96, 0, 1), P('auto', 98, 108.4, 1), P('sacks', 82, 106.4), P('carton', 121.6, 107), P('tree', 77, 97.6), P('tree', 108, 78.4), P('scooter', 80.6, 73.2, 1, 1), P('bin', 82.6, 96.2, 0),
  // --- poles and lamps
  ...[[10, 50.6], [38, 50.6], [54.6, 50.6], [76, 50.6], [90, 50.6], [106, 50.6], [122, 50.6]].map(([x, z]) => P('pole', x, z)),
  ...[[59.2, 8], [59.2, 24], [59.2, 38], [59.2, 70], [59.2, 86], [59.2, 102]].map(([x, z]) => P('pole', x, z)),
  ...[[24, 59.4], [48, 59.4], [82, 59.4], [102, 59.4], [70.8, 16], [70.8, 30], [70.8, 78], [70.8, 94], [6, 8], [42.6, 36], [22, 72], [53.4, 96.6], [85.8, 84], [107, 88.4], [84.6, 21.6], [112, 17]].map(([x, z]) => P('lamp', x, z)),
]
export const HIDE_TYPES: PropType[] = ['bin', 'carton', 'tank', 'hay']
export const HIDE_NAME: Partial<Record<PropType, string>> = { bin: 'Kachra dabba', carton: 'TV ka dabba', tank: 'Paani ki tanki', hay: 'Bhoosa' }

export interface HideSpot { id: number; type: PropType; x: number; z: number; rot: number }
export const HIDES: HideSpot[] = PROPS.filter(p => HIDE_TYPES.includes(p.type)).map((p, id) => ({ id, type: p.type, x: p.x, z: p.z, rot: p.rot }))
/** Khatiya (rope cot) trampolines that launch a player up to the low terraces. */
export const BOUNCERS = PROPS.filter(p => p.type === 'khatiya').map(p => ({ x: p.x, z: p.z }))

export interface Exit { id: number; name: string; x: number; z: number; r: number; dir: [number, number] }
export const EXITS: Exit[] = [
  { id: 0, name: 'Uttar Gali', x: 107.5, z: 3, r: 2.6, dir: [0, -1] },
  { id: 1, name: 'Highway West', x: 3, z: 55, r: 3.6, dir: [-1, 0] },
  { id: 2, name: 'Highway East', x: 127, z: 55, r: 3.6, dir: [1, 0] },
  { id: 3, name: 'Nala Gate', x: 27.5, z: 112, r: 2.6, dir: [0, 1] },
]

export interface LootKind { name: string; value: number }
export const LOOT_KINDS: LootKind[] = [
  { name: 'Pressure cooker', value: 80 }, { name: 'Laddoo box', value: 60 }, { name: 'Sone ki chain', value: 200 }, { name: 'Purana TV', value: 150 },
  { name: 'Achaar ki barni', value: 50 }, { name: 'Gas cylinder', value: 120 }, { name: 'Sharma ji ki chappal', value: 30 }, { name: 'Trophy', value: 110 },
]
/** [x, y, z] */
export const LOOT_SPOTS: [number, number, number][] = [
  [32, 4, 13], [36, 4, 29], [28, 4, 46], [98, 4, 65], [94, 4, 80], [100, 4, 96], [29, 4, 63], [51, 4, 63],
  [8, 0, 8], [23, 0, 29], [48.5, 0, 28.5], [8, 0, 42], [42, 0, 48], [48.5, 0, 47.5], [56.5, 0, 6.5],
  [97, 0, 22], [113, 0, 28], [82, 0, 16], [122, 0, 30], [92.5, 0, 47.5], [121.5, 0, 47.5], [107.5, 0, 43.5],
  [31.5, 0, 81.4], [45, 0, 87.6], [51, 0, 76.4], [36, 0, 96.6], [8, 0, 66], [22, 0, 92], [7.6, 0, 103], [36.6, 0, 108.4], [55.6, 0, 90.6],
  [73, 0, 88.5], [87.4, 0, 97.6], [112, 0, 97.5], [122, 0, 78], [81.5, 0, 77.5], [108, 0, 68], [92, 0, 109], [113, 0, 75.6],
]
/** Street junctions used for patrols, fleeing and spawning. */
export const WAYPOINTS: [number, number][] = [
  [7.5, 7.5], [22.5, 7.5], [42.5, 8], [57.5, 9.6], [73, 7.5], [92, 8], [107.5, 7.5], [122, 11.5],
  [7.5, 23], [22.5, 22.5], [35, 22.6], [42.5, 24], [57.6, 28], [73, 26], [90, 24], [102, 20], [112, 25.6], [122, 26],
  [7.5, 33], [22.5, 37.6], [42.5, 38], [57.6, 37.5], [73, 38.5], [92, 36.9], [107.4, 37.3], [122, 38.6],
  [22.5, 47.6], [42.4, 46.4], [92.5, 43], [107.5, 45], [8, 55], [23, 55], [40, 55], [56, 55], [74, 55], [92, 55], [108, 55], [121, 55],
  [7.5, 67], [22.5, 70.4], [37.6, 68], [57.5, 66], [73, 67], [87.4, 71.5], [107.4, 70], [122, 69],
  [7.5, 80], [22.5, 79.6], [36.8, 81.4], [51, 81.6], [57.5, 84.6], [73, 80], [87, 77.4], [107.6, 76], [122, 80],
  [7.5, 94], [22.5, 94], [36, 94.5], [52.6, 93.8], [73, 97], [87.4, 92.4], [107.5, 94.6], [122, 91],
  [22.5, 108], [28, 106.6], [44, 107], [57.6, 107], [76, 108], [90, 105.6], [107.5, 107.6], [122, 102.4],
]
export const PIGEONS: [number, number, number][] = [[90, 0, 20], [104, 0, 24], [40, 0, 87.6], [65, 0, 60.5], [31, 4, 16.5], [97, 4, 78.4], [22.5, 0, 25], [87.6, 0, 105.8]]

/**
 * Low water pipes strung across four gullies. A crouched or sliding player fits under;
 * officers cannot, so each one is a shortcut with a long way round.
 */
export const BARS: Box[] = ([[20, 25, 30], [40, 45, 36.5], [20, 25, 102], [85, 90, 84.5]] as const)
  .map(([x0, x1, z]) => ({ x0, x1, z0: z - 0.12, z1: z + 0.12, y0: 1.05, y1: 1.5, see: true }))

/** Drainpipes the chor can shin up. (x, z) is the foot, (tx, tz) where they arrive on the roof. */
export interface Climb { x: number; z: number; tx: number; tz: number }
const climb = (id: string, face: 'w' | 'e', z: number): Climb => {
  const b = building(id), x = face === 'w' ? b.x0 : b.x1, out = face === 'w' ? -1 : 1
  return { x: x + out * 0.5, z, tx: x - out * 0.8, tz: z }
}
export const CLIMBS: Climb[] = [climb('B', 'w', 17.5), climb('D', 'w', 27.5), climb('G', 'e', 45), climb('Q', 'e', 67.5), climb('S', 'w', 77.5), climb('M', 'e', 65)]

/** Every static collider. */
function buildBoxes(): Box[] {
  const out: Box[] = []
  for (const b of BUILDINGS) out.push({ x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1, y0: 0, y1: b.h, walk: b.low })
  STAIRS.forEach((s, i) => {
    const n = 10, len = s.axis === 'z' ? s.z1 - s.z0 : s.x1 - s.x0
    for (let k = 0; k < n; k++) {
      const a = (k * len) / n, b = ((k + 1) * len) / n, top = ((s.dir === 1 ? k + 1 : n - k) * ROOF_H) / n
      out.push(s.axis === 'z'
        ? { x0: s.x0, x1: s.x1, z0: s.z0 + a, z1: s.z0 + b, y0: 0, y1: top, walk: true, ramp: i + 1 }
        : { x0: s.x0 + a, x1: s.x0 + b, z0: s.z0, z1: s.z1, y0: 0, y1: top, walk: true, ramp: i + 1 })
    }
  })
  out.push(...PLANKS, ...BARS)
  for (const p of PROPS) {
    if (p.type === 'khatiya') continue
    const [hx, hz, h] = PROP_DIM[p.type]
    const q = Math.round(p.rot / (Math.PI / 2)) % 2 !== 0
    const ax = q ? hz : hx, az = q ? hx : hz
    out.push({ x0: p.x - ax, x1: p.x + ax, z0: p.z - az, z1: p.z + az, y0: 0, y1: h, see: h < 1.3 || ax < 0.4 })
  }
  // Invisible stops behind the four exits so nobody runs off the map.
  out.push({ x0: 105, x1: 110, z0: -1, z1: 0.4, y0: 0, y1: 9 }, { x0: -1, x1: 0.4, z0: 50, z1: 60, y0: 0, y1: 9 })
  out.push({ x0: W - 0.4, x1: W + 1, z0: 50, z1: 60, y0: 0, y1: 9 }, { x0: 25, x1: 30, z0: H - 0.4, z1: H + 1, y0: 0, y1: 9 })
  return out
}
export const BOXES = buildBoxes()
/** Overhead canopies: they stop the camera, never a character. */
export const CANOPIES: Box[] = PROPS.filter(p => p.type === 'stall' || p.type === 'tapri' || p.type === 'paan').map(p => ({ x0: p.x - 1.7, x1: p.x + 1.7, z0: p.z - 1.35, z1: p.z + 1.35, y0: 2.2, y1: 3.2 }))
