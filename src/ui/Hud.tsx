import { AnimatePresence, motion } from 'framer-motion'
import { useEffect, useRef, useState, type PointerEvent as PE } from 'react'
import { engine } from '../engine'
import { BARS, BUILDINGS, CLIMBS, EXITS, H, LAYOUT, CELL, PLANKS, STAIRS, W } from '../game/map'
import { useBanner, useHud, useStore } from '../state/store'
import { Icon } from './icons'

const fmt = (t: number) => { const s = Math.ceil(t); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }

function Timer() {
  const t = useHud(h => Math.ceil(h.time)), mode = useStore(s => s.mode), low = mode !== 'survival' && mode !== 'practice' && t <= 15
  return <div className={'timer ' + (low ? 'low' : '')} data-testid="timer">{mode === 'practice' ? '∞' : fmt(t)}</div>
}
function Bar({ v, c, label }: { v: number; c: string; label: string }) {
  return <div className="bar" role="meter" aria-label={label} aria-valuenow={Math.round(v * 100)}><i style={{ transform: `scaleX(${Math.max(0, Math.min(1, v))})`, background: c }} /><span>{label}</span></div>
}
/** How loud you are and how well lit: the two things you control when sneaking. */
function Meters() {
  const n = useHud(h => h.noise), v = useHud(h => h.visibility), combo = useHud(h => h.combo)
  return <div className="meters">
    <span title="Shor">Shor<i><b style={{ transform: `scaleX(${n})`, background: n > 0.7 ? '#ff2f55' : n > 0.35 ? '#ff9a2b' : '#6ff0ff' }} /></i></span>
    <span title="Roshni">Dikhte<i><b style={{ transform: `scaleX(${v})`, background: v > 0.7 ? '#ffd23f' : '#8a7ad8' }} /></i></span>
    {combo > 1 && <em key={combo}>COMBO x{Math.min(5, combo)}</em>}
  </div>
}
function Status() {
  const h = useHud(), side = useStore(s => s.side), mode = useStore(s => s.mode)
  if (side === 'chor') {
    const lab = h.hidden ? 'Chhupe ho' : h.dancing ? 'Baraati mode' : h.chase ? 'PAKDO PAKDO!' : h.suspicion > 0.4 ? 'Police ko shaq hai' : 'Mast mahaul'
    return <>
      <div className="chips">
        <span className="chip" data-testid="loot"><Icon n="bag" s={17} />{mode === 'survival' ? h.loot : `${h.loot}/${h.quota}`}<em>₹{h.value}</em></span>
        <span className="chip" title="Kitni baar phisal ke bach sakte ho"><Icon n="drop" s={17} />{h.slips}</span>
        <span className={'chip ' + (h.dist < 9 ? 'hot' : '')}>Police {h.dist > 90 ? 'door' : Math.round(h.dist) + 'm'}</span>
      </div>
      <Meters />
      <Bar v={h.grab > 0.02 ? h.grab : h.suspicion} c={h.grab > 0.02 || h.chase ? '#ff2f55' : h.suspicion > 0.4 ? '#ff9a2b' : '#23c186'} label={h.grab > 0.02 ? 'Pakad rahe hain, bhaag!' : lab} />
    </>
  }
  return <>
    <div className="chips">
      {mode === 'patrol' && <span className="chip"><Icon n="lock" s={17} />{h.catches}</span>}
      <span className={'chip ' + (h.seen ? 'hot' : '')} data-testid="dist">{h.dist < 0 ? 'Chor laapata' : `Chor ${h.dist}m${h.seen ? '' : ' approx'}`}</span>
      <span className="chip"><Icon n="bag" s={17} />{h.loot}/{h.quota}</span>
    </div>
    <Bar v={h.arrest} c="#23c186" label={h.arrest > 0.02 ? 'Arrest ho raha hai' : h.seen ? 'Chor saamne hai!' : h.clue ? 'Clue: ' + h.clue : 'Pairon ke nishaan dhoondo'} />
  </>
}
function Objective() {
  const side = useStore(s => s.side), mode = useStore(s => s.mode), ex = useHud(h => h.exits), need = useHud(h => h.quota - h.loot)
  const t = mode === 'practice' ? 'Practice: kood, slide, chadho. Koi haar nahi.' : side === 'chor' ? (mode === 'survival' ? 'Jitna der ho sake bacho. Maal se score badhta hai.' : ex ? 'Hare raaste tak bhaago!' : `${need} maal aur churao, phir raasta khulega`) : ex ? 'Chor nikalne wala hai. Exit pe jao ya naaka lagao!' : mode === 'patrol' ? 'Jitne chor pakad sako, pakdo' : 'Nishaan aur clue follow karke chor pakdo'
  return <p className="objective">{t}</p>
}

const base = (() => { let c: HTMLCanvasElement | null = null; return () => {
  if (c) return c
  c = document.createElement('canvas'); c.width = W * 3; c.height = H * 3; const g = c.getContext('2d')!; g.scale(3, 3); g.fillStyle = '#3a1748'; g.fillRect(0, 0, W, H)
  LAYOUT.forEach((r, z) => [...r].forEach((ch, x) => { g.fillStyle = ch === '=' || /[1-4]/.test(ch) ? '#8d7f9c' : ch === 'g' ? '#66b04c' : ch === 'm' ? '#f0b775' : '#e2c19c'; if (!/[A-Z#]/.test(ch)) g.fillRect(x * CELL, z * CELL, CELL + 0.1, CELL + 0.1) }))
  for (const b of BUILDINGS) { g.fillStyle = b.low ? '#ff8fb8' : '#5a2a6c'; g.fillRect(b.x0, b.z0, b.x1 - b.x0, b.z1 - b.z0) }
  g.fillStyle = '#ffd23f'; for (const s of STAIRS) g.fillRect(s.x0, s.z0, s.x1 - s.x0, s.z1 - s.z0); for (const p of PLANKS) g.fillRect(p.x0, p.z0, p.x1 - p.x0, p.z1 - p.z0)
  g.fillStyle = '#fff'; for (const p of BARS) g.fillRect(p.x0, p.z0 - 0.4, p.x1 - p.x0, 1.1); g.fillStyle = '#ffc81f'; for (const p of CLIMBS) g.fillRect(p.x - 1.1, p.z - 1.1, 2.2, 2.2)
  return c
} })()
function MiniMap() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const c = ref.current!, g = c.getContext('2d')!, S = 220; c.width = c.height = S
    const id = setInterval(() => {
      const s = engine.sim, p = s.player, k = 2.55, chor = s.side === 'chor'
      g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#3a1748'; g.fillRect(0, 0, S, S)
      g.translate(S / 2, S / 2); g.rotate(engine.yaw + Math.PI); g.scale(k, k); g.translate(-p.x, -p.z); g.drawImage(base(), 0, 0, W, H)
      const dot = (x: number, z: number, r: number, f: string, ring = '#fff') => { g.beginPath(); g.arc(x, z, r, 0, 7); g.fillStyle = f; g.fill(); g.lineWidth = 0.7; g.strokeStyle = ring; g.stroke() }
      if (chor) for (const l of s.loot) if (!l.taken) dot(l.x, l.z, 1.5, '#ffd23f', '#7a4a00')
      for (const e of EXITS) if (s.open[e.id] || s.blocked[e.id] > 0) dot(e.x, e.z, 3.2, s.blocked[e.id] > 0 ? '#ff2f55' : '#23e08a')
      if (s.baraat.on) dot(s.baraat.x, s.baraat.z, 4, 'rgba(255,95,162,.75)')
      if (chor) for (const o of s.activeOfficers()) { if (Math.hypot(o.x - p.x, o.z - p.z) > 50) continue; g.save(); g.translate(o.x, o.z); g.rotate(-o.yaw); g.fillStyle = 'rgba(255,60,90,.35)'; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 10, Math.PI / 2 - 1, Math.PI / 2 + 1); g.fill(); g.restore(); dot(o.x, o.z, 2.3, o.state === 'CHASE' ? '#ff1f4b' : '#2a5bff') }
      else {
        for (const q of s.prints) { g.globalAlpha = Math.max(0, 1 - q.t / 15); g.fillStyle = '#ff2f8f'; g.fillRect(q.x - 0.6, q.z - 0.6, 1.2, 1.2) } g.globalAlpha = 1
        for (const q of s.clues) dot(q.x, q.z, 2.6, '#ffb81c', '#7a1022')
        if (s.radio.t > 0) { g.beginPath(); g.arc(s.radio.x, s.radio.z, 9, 0, 7); g.fillStyle = 'rgba(80,220,255,.35)'; g.fill() }
        if (useHud.getState().seen) dot(s.thief.x, s.thief.z, 2.6, '#ff1f4b')
      }
      const lk = s.lastKnown
      if (lk && !lk.live) { g.beginPath(); g.arc(lk.x, lk.z, Math.min(9, 2 + (s.t - lk.t) * 1.4), 0, 7); g.setLineDash([1.6, 1.2]); g.lineWidth = 0.9; g.strokeStyle = '#ff9a2b'; g.stroke(); g.setLineDash([]); dot(lk.x, lk.z, 1.4, '#ff9a2b') }
      g.save(); g.translate(p.x, p.z); g.rotate(-p.yaw); g.fillStyle = '#fff'; g.strokeStyle = '#d3154f'; g.lineWidth = 0.9; g.beginPath(); g.moveTo(0, 4); g.lineTo(2.7, -2.6); g.lineTo(0, -1.2); g.lineTo(-2.7, -2.6); g.closePath(); g.fill(); g.stroke(); g.restore()
    }, 80)
    return () => clearInterval(id)
  }, [])
  return <canvas ref={ref} className="minimap" aria-label="Mini map" />
}

function Btn({ icon, k, label, cd = 0, n, big, off, onDown, onUp, cls = '', id, ring }: { ring?: number; icon: string; k: string; label: string; cd?: number; n?: number; big?: boolean; off?: boolean; onDown: () => void; onUp?: () => void; cls?: string; id: string }) {
  const [on, set] = useState(false)
  const up = () => { if (on) { set(false); onUp?.() } }
  return <button data-testid={id} aria-label={label} className={`ab ${big ? 'big' : ''} ${on ? 'on' : ''} ${off || cd > 0.01 ? 'off' : ''} ${cls}`}
    onPointerDown={(e: PE<HTMLButtonElement>) => { e.preventDefault(); e.stopPropagation(); try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* synthetic pointer */ } set(true); onDown() }} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up} onContextMenu={e => e.preventDefault()}>
    {cd > 0.01 && <i className="cd" style={{ background: `conic-gradient(rgba(20,5,35,.72) ${cd * 360}deg, transparent 0)` }} />}
    {ring !== undefined && <i className="ring" style={{ background: `conic-gradient(#ffd23f ${ring * 360}deg, #2a0f35 0)` }} />}
    <Icon n={icon} s={big ? 34 : 26} /><small>{label}</small>{n !== undefined && <b className="cnt">{n}</b>}<kbd>{k}</kbd>
  </button>
}
function Actions() {
  const side = useStore(s => s.side), h = useHud(), p = (k: 'jump' | 'act' | 'q' | 'f' | 'r') => () => engine.press(k), hold = (v: boolean) => () => { engine.holdBtn = v }
  const chor = side === 'chor'
  return <div className="actions">
    {chor ? <>
      <Btn id="crouch" icon="crouch" k="C" label="Jhuko" cls={h.crouch ? 'blue held' : 'blue'} onDown={() => {
        // At a sprint a tap is a slide; otherwise it toggles sneaking.
        if (engine.sim.player.speed > 7.4) { engine.crouchBtn = true; setTimeout(() => { engine.crouchBtn = false }, 220) } else engine.crouchBtn = !engine.crouchBtn
      }} />
      <Btn id="q" icon="smoke" k="Q" label="Smoke" cd={h.q} n={h.smoke} off={!h.smoke} onDown={p('q')} cls="violet" />
      <Btn id="f" icon="samosa" k="F" label="Samosa" cd={h.f} n={h.samosa} off={!h.samosa} onDown={p('f')} cls="amber" />
      <Btn id="act" icon={h.prompt.includes('naach') || h.dancing ? 'dance' : 'hide'} k="E" label={h.hidden ? 'Niklo' : h.dancing ? 'Bas' : h.prompt.includes('naach') ? 'Naacho' : h.prompt.includes('Pipe') ? 'Chadho' : 'Chhupo'} off={!h.prompt} onDown={p('act')} cls={h.prompt ? 'teal pulse' : 'teal'} />
    </> : <>
      <Btn id="q" icon="whistle" k="Q" label="Seeti" cd={h.q} onDown={p('q')} cls="violet" />
      <Btn id="f" icon="radio" k="F" label="Radio" cd={h.f} onDown={p('f')} cls="amber" />
      <Btn id="r" icon="block" k="R" label="Naaka" cd={h.r} onDown={p('r')} cls="blue" />
      <Btn id="act" icon="grab" k="E" label={h.prompt.includes('ARREST') ? 'Arrest!' : h.prompt.includes('check') ? 'Check' : 'Jhapat'} cd={h.near ? 0 : h.dive} onDown={() => { engine.press('act'); engine.holdBtn = true }} onUp={hold(false)} cls={h.prompt ? 'teal pulse' : 'teal'} />
    </>}
    <Btn id="jump" icon="jump" k="Space" label="Jump" onDown={p('jump')} cls="cream" />
    <Btn id="sprint" icon="run" k="Shift" label="Sprint" big ring={engine.touch ? h.stamina : undefined} cd={h.tired ? 1 - h.stamina / 0.4 : 0} onDown={() => { engine.sprintBtn = true }} onUp={() => { engine.sprintBtn = false }} cls="red" />
  </div>
}
function Stamina() { const v = useHud(h => h.stamina), t = useHud(h => h.tired); return <div className={'stamina ' + (t ? 'tired' : '')}><i style={{ transform: `scaleX(${v})` }} /></div> }

/** Left thumb: floating joystick. Anywhere else: camera. Mouse: click to lock, or drag. */
function Pad() {
  const knob = useRef<HTMLDivElement>(null), ring = useRef<HTMLDivElement>(null), st = useRef({ joy: -1, jx: 0, jy: 0, look: -1, lx: 0, ly: 0 })
  useEffect(() => {
    const mv = (e: MouseEvent) => { if (document.pointerLockElement && !engine.paused) engine.look(e.movementX * 0.0026, e.movementY * 0.0022) }
    const un = () => { if (!document.pointerLockElement && engine.live && !engine.paused && !engine.sim.over && locked) { locked = false; engine.setPaused(true) } else locked = !!document.pointerLockElement }
    let locked = false
    addEventListener('mousemove', mv); document.addEventListener('pointerlockchange', un)
    return () => { removeEventListener('mousemove', mv); document.removeEventListener('pointerlockchange', un); engine.stick.x = engine.stick.y = 0 }
  }, [])
  const down = (e: PE<HTMLDivElement>) => {
    const s = st.current, r = e.currentTarget.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top
    if (e.pointerType === 'mouse') { try { const q = e.currentTarget.requestPointerLock?.() as unknown as Promise<void> | undefined; q?.catch?.(() => 0) } catch { /* sandboxed frame: drag still works */ } } else engine.touch = true
    try { e.currentTarget.setPointerCapture(e.pointerId) } catch { /* synthetic */ }
    if (e.pointerType !== 'mouse' && s.joy < 0 && x < r.width * 0.46 && y > r.height * 0.3) { s.joy = e.pointerId; s.jx = x; s.jy = y; ring.current!.style.cssText = `left:${x}px;top:${y}px;opacity:1`; knob.current!.style.transform = '' }
    else if (s.look < 0) { s.look = e.pointerId; s.lx = e.clientX; s.ly = e.clientY }
  }
  const move = (e: PE<HTMLDivElement>) => {
    const s = st.current
    if (e.pointerId === s.joy) {
      const r = e.currentTarget.getBoundingClientRect(), dx = e.clientX - r.left - s.jx, dy = e.clientY - r.top - s.jy, l = Math.hypot(dx, dy), R = 52, k = l > R ? R / l : 1
      knob.current!.style.transform = `translate(${dx * k}px,${dy * k}px)`; const m = Math.min(1, l / 40), q = l > 7 ? m / l : 0
      engine.stick.x = dx * q; engine.stick.y = -dy * q
      // Dragging the thumb well past the ring also sprints.
      const far = l > 92; if (far !== s2.far) { s2.far = far; engine.sprintBtn = far; ring.current!.dataset.far = String(far) }
      if (l > 120) { s.jx += dx * (1 - 120 / l); s.jy += dy * (1 - 120 / l) }
    } else if (e.pointerId === s.look && !document.pointerLockElement) { const f = e.pointerType === 'mouse' ? 0.005 : 0.0062; engine.look((e.clientX - s.lx) * f, (e.clientY - s.ly) * f * 0.8); s.lx = e.clientX; s.ly = e.clientY }
  }
  const up = (e: PE<HTMLDivElement>) => { const s = st.current; if (e.pointerId === s.joy) { s.joy = -1; engine.stick.x = engine.stick.y = 0; if (s2.far) { s2.far = false; engine.sprintBtn = false } ring.current!.style.cssText = ''; ring.current!.dataset.far = 'false'; knob.current!.style.transform = '' } else if (e.pointerId === s.look) s.look = -1 }
  const s2 = useRef({ far: false }).current
  return <div className="pad" data-testid="pad" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onContextMenu={e => e.preventDefault()}><div className="joy" ref={ring}><div ref={knob} /></div></div>
}
function Banner() {
  const b = useBanner(), [show, set] = useState(0)
  useEffect(() => { if (!b.text) return; set(b.id); const t = setTimeout(() => set(0), 2300); return () => clearTimeout(t) }, [b.id, b.text])
  return <AnimatePresence>{show === b.id && b.text && <motion.div key={b.id} className={'banner ' + b.tone} initial={{ scale: 0.3, opacity: 0, rotate: -7 }} animate={{ scale: 1, opacity: 1, rotate: -2 }} exit={{ opacity: 0, y: -26 }} transition={{ type: 'spring', stiffness: 420, damping: 19 }}><strong>{b.text}</strong>{b.sub && <span>{b.sub}</span>}</motion.div>}</AnimatePresence>
}
function Intro() {
  const [n, set] = useState(3), side = useStore(s => s.side)
  useEffect(() => { const id = setInterval(() => set(engine.intro > 0 ? Math.min(3, Math.ceil(engine.intro)) : 0), 60); return () => clearInterval(id) }, [])
  const [go, setGo] = useState(true)
  useEffect(() => { if (n === 0) { const t = setTimeout(() => setGo(false), 700); return () => clearTimeout(t) } }, [n])
  if (!go) return null
  return <div className="intro"><motion.b key={n} initial={{ scale: 2.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 24 }}>{n || (side === 'chor' ? 'BHAAG!' : 'PAKDO!')}</motion.b></div>
}
export function Hud() {
  const paused = useStore(s => s.screen === 'paused'), chase = useHud(h => h.chase && !h.hidden), hidden = useHud(h => h.hidden), prompt = useHud(h => h.prompt)
  return <div className={'hud ' + (engine.touch ? 'touch' : 'mouse')}>
    <Pad />
    <div className={'vig ' + (hidden ? 'hid' : chase ? 'dan' : '')} />
    <div className="top"><div className="left"><button className="pausebtn" aria-label="Pause" data-testid="pause" onClick={() => engine.setPaused(!paused)}><Icon n="pause" /></button><Status /></div><div className="mid"><Timer /><Objective /></div><MiniMap /></div>
    <Banner /><Intro />
    {prompt && <div className="prompt"><kbd>E</kbd>{prompt}</div>}
    {!engine.touch && <Stamina />}<Actions />
  </div>
}
