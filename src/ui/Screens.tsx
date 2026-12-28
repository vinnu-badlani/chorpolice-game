import { motion } from 'framer-motion'
import { useEffect, useState, type ReactNode } from 'react'
import { play, unlock } from '../audio/audio'
import { engine } from '../engine'
import type { Env, Mode, Side } from '../game/types'
import { ACCESSORIES, CHOR_OUTFITS, COP_OUTFITS } from '../render/chars'
import { AWARDS, CHAMP_ROUNDS, dailies, levelOf, useStore, type Settings as S } from '../state/store'
import { AD_GAME, AD_MAIN, Ad } from './Ad'
import { FullScreen } from './FullScreen'
import { Icon } from './icons'

const tap = (f: () => void) => () => { unlock(); play('click'); f() }
const fade = { initial: { opacity: 0 }, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0.18 } }
const Big = ({ children, onClick, c = 'red', id, off }: { children: ReactNode; onClick: () => void; c?: string; id?: string; off?: boolean }) => <button className={'plate ' + c} data-testid={id} disabled={off} onClick={tap(onClick)}>{children}</button>

function Purse() { const coins = useStore(s => s.coins), xp = useStore(s => s.xp), l = levelOf(xp); return <div className="purse"><span><Icon n="star" s={18} />Level {l.level}<i><b style={{ width: `${(l.into / l.need) * 100}%` }} /></i></span><span><Icon n="coin" s={18} />{coins}</span></div> }
function Panel({ title, back, children, wide }: { title: string; back: () => void; children: ReactNode; wide?: boolean }) {
  return <motion.div className="screen panelwrap" {...fade}><div className={'panel ' + (wide ? 'wide' : '')}><header><button className="round" aria-label="Back" data-testid="back" onClick={tap(back)}><Icon n="back" /></button><h2>{title}</h2></header><div className="body">{children}</div></div></motion.div>
}
export const Logo = () => <h1 className="logo" aria-label="Chor Police"><span className="a">CHOR</span><span className="b">POLICE</span><em>Gully Ka Don</em></h1>

export function Menu() {
  const go = useStore(s => s.go), best = useStore(s => s.best), top = Math.max(0, ...Object.values(best)), set = useStore(s => s.settings), setting = useStore(s => s.setting)
  return <motion.div className="screen menu" {...fade}>
    <FullScreen className="corner" />
    <Purse />
    <motion.div initial={{ y: -60, rotate: -6, opacity: 0 }} animate={{ y: 0, rotate: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 170, damping: 13 }}><Logo /><p className="tag">Pakad Sake Toh Pakad Le!</p></motion.div>
    <nav><Big id="play" onClick={() => go('select')}>PLAY NOW</Big>
      <div className="row"><Big c="teal" id="how" onClick={() => go('how')}>How to play</Big><Big c="violet" onClick={() => go('almari')}>Almari</Big></div>
      <div className="row"><Big c="amber" onClick={() => go('awards')}>Best score&nbsp;<b className="num">{top}</b></Big><Big c="cream" id="settings" onClick={() => go('settings')}>Sound: {set.sfx || set.music ? 'on' : 'off'}</Big></div>
    </nav>
    {!set.sfx && !set.music && <button className="link" onClick={tap(() => { setting('sfx', true); setting('music', true) })}>Sound on karo, mazaa double</button>}
    <Ad slot={AD_MAIN} />
  </motion.div>
}

const MODES: { id: Mode; name: string; text: string }[] = [
  { id: 'quick', name: 'Quick Chase', text: '120 second. Ek chor, ek mohalla, full pangaa.' }, { id: 'survival', name: 'Survival', text: 'Chor bano. Har 24 second mein nayi police.' },
  { id: 'patrol', name: 'Police Patrol', text: 'Police bano. Har giraftaari pe +12 second.' }, { id: 'championship', name: 'Championship', text: '5 round, sides badalte hain, police aur tez.' },
  { id: 'challenge', name: 'Time Challenge', text: 'Chor bano. 45 second, har maal pe +7. Jaldi bhaago.' }, { id: 'practice', name: 'Practice', text: 'Na timer, na haar. Moves seekho.' },
]
const ENVS: { id: Env; name: string; text: string }[] = [{ id: 'shaam', name: 'Shaam', text: 'Sab kuch saaf dikhta hai' }, { id: 'raat', name: 'Raat', text: 'Andhera chhupata hai, lamp ke neeche mat ruko' }, { id: 'barsaat', name: 'Barsaat', text: 'Baarish mein kadam kam sunaai dete hain' }]
export function Select() {
  const { side, mode, env, setSide, setMode, setEnv, go, champStart } = useStore(), m = MODES.find(k => k.id === mode)!
  const only: Side | null = mode === 'survival' || mode === 'challenge' ? 'chor' : mode === 'patrol' ? 'police' : null
  const start = (s: Side) => { unlock(); setSide(s); if (mode === 'championship') champStart(s); useStore.getState().seen(); engine.start(s, mode) }
  return <motion.div className="screen select" {...fade}>
    <header><button className="round" aria-label="Back" data-testid="back" onClick={tap(() => go('menu'))}><Icon n="back" /></button><h2>Kaun banega?</h2></header>
    <div className="halves"><button aria-label="Choose Chor" disabled={only === 'police'} className={side === 'chor' ? 'on' : ''} onClick={tap(() => setSide('chor'))} /><button aria-label="Choose Police" disabled={only === 'chor'} className={side === 'police' ? 'on' : ''} onClick={tap(() => setSide('police'))} /></div>
    <div className="deck">
      <div className="modes" role="tablist">{MODES.map(k => <button key={k.id} role="tab" aria-selected={k.id === mode} data-testid={'mode-' + k.id} className={k.id === mode ? 'on' : ''} onClick={tap(() => setMode(k.id))}>{k.name}</button>)}</div>
      <p>{m.text}</p>
      <div className="envs" role="radiogroup" aria-label="Mausam">{ENVS.map(e => <button key={e.id} role="radio" aria-checked={env === e.id} data-testid={'env-' + e.id} className={env === e.id ? 'on' : ''} onClick={tap(() => { setEnv(e.id); engine.demo() })}>{e.name}</button>)}</div>
      <p className="note">{ENVS.find(e => e.id === env)!.text}</p>
      <div className="sides">
        <article className={(side === 'chor' ? 'on ' : '') + (only === 'police' ? 'dim' : '')}><h3>CHOR</h3><q>Sabka maal, apna kamaal!</q><Big c="red" id="as-chor" off={only === 'police'} onClick={() => start('chor')}>Play as Chor</Big></article>
        <article className={(side === 'police' ? 'on ' : '') + (only === 'chor' ? 'dim' : '')}><h3>POLICE</h3><q>Kanoon ke haath lambe hain!</q><Big c="blue" id="as-police" off={only === 'chor'} onClick={() => start('police')}>Play as Police</Big></article>
      </div>
      {!only && <Big c="amber" id="random" onClick={() => start(Math.random() < 0.5 ? 'chor' : 'police')}>Random side</Big>}
    </div>
  </motion.div>
}

export function HowTo() {
  const back = useStore(s => s.back), go = useStore(s => s.go), [tab, set] = useState<Side>('chor'), t = engine.touch
  const rows: [string, string, string][] = tab === 'chor' ? [
    ['bag', '8 maal churao', 'Chhat waala maal mehenga hota hai. 8 ke baad 2 hare raaste khulte hain.'], ['run', 'Sprint' + (t ? '' : ' (Shift)'), 'Stamina khatam hui toh saans lene do. Joystick ko zor se kheencho toh bhi sprint.'],
    ['hide', 'Chhupo' + (t ? '' : ' (E)'), 'Dabba, carton, tanki, bhoosa. Police ne dekh liya toh khol degi.'], ['smoke', 'Smoke' + (t ? '' : ' (Q)'), 'Paas ki police khaansti reh jaayegi. Sirf 2.'],
    ['samosa', 'Samosa' + (t ? '' : ' (F)'), 'Phenko aur dekho. Duty baad mein, samosa pehle. Sheru bhi khaata hai.'], ['drop', 'Tel laga ke', 'Pakde gaye toh 2 baar phisal sakte ho, par aadha maal girega.'],
    ['jump', 'Khatiya = trampoline', 'Gulaabi khatiya pe chadho, seedha chhat pe.'],
    ['crouch', 'Jhuko aur slide' + (t ? '' : ' (C)'), 'Jhuk ke chalo toh police kam dekhti-sunti hai. Sprint mein dabao toh slide. Peele pipe ke neeche se police nahi aa sakti.'],
    ['run', 'Kood aur chadho', 'Sprint karte hue chhoti cheezein apne aap paar. Peeli pipe seedhi se chhat pe chadho.'], ['whistle', 'Awaaz', 'Bhaagoge toh police sunegi. Safed ghera dikhata hai kitni door tak.'], ['dance', 'Baraat', 'Beech mein naacho, police pehchaan nahi paayegi.'],
  ] : [
    ['star', 'Clue dhoondo', 'Gulaabi pairon ke nishaan, ude hue kabootar, chillaati aunty.'], ['grab', 'Arrest' + (t ? '' : ' (E)'), 'Paas jaake dabaye rakho. Door ho toh jhapat maaro.'],
    ['whistle', 'Seeti' + (t ? '' : ' (Q)'), 'Gawah ishaara karenge. Paas chhupa chor ghabra ke bahar aayega.'], ['radio', 'Radio' + (t ? '' : ' (F)'), '5 second tak chor ka andaazan ilaaka.'],
    ['block', 'Naaka' + (t ? '' : ' (R)'), 'Sabse paas ka exit 18 second ke liye band.'], ['hide', 'Dabbe check karo', 'Chor kachre ke dabbe mein bhi ho sakta hai.'], ['samosa', 'Kele ka chhilka', 'Chor phenkega. Kood ke bacho.'], ['run', 'Sprint' + (t ? '' : ' (Shift)'), 'Shortcut lo, seedha peecha mat karo.'],
  ]
  return <Panel title="How to play" back={() => go(back)} wide><div className="tabs"><button className={tab === 'chor' ? 'on' : ''} onClick={tap(() => set('chor'))}>Chor</button><button className={tab === 'police' ? 'on' : ''} onClick={tap(() => set('police'))}>Police</button></div>
    <ul className="how">{rows.map(r => <li key={r[1]}><i><Icon n={r[0]} s={28} /></i><div><b>{r[1]}</b><span>{r[2]}</span></div></li>)}</ul>
    <p className="note">{t ? 'Baaya angootha chalao, daaya angootha screen pe ghumao toh camera ghoomega.' : 'WASD ya arrows se chalo, mouse se camera (click karke lock), Space se jump, C se jhuko, Esc se pause.'}</p></Panel>
}
export function Settings() {
  const { settings: s, setting, go, back } = useStore()
  const T = ({ k, label }: { k: 'music' | 'sfx' | 'voice' | 'shake'; label: string }) => <label className="tog"><span>{label}</span><input type="checkbox" role="switch" checked={s[k]} data-testid={'set-' + k} onChange={e => { setting(k, e.target.checked); unlock(); play('click') }} /></label>
  return <Panel title="Settings" back={() => go(back)}><T k="music" label="Music" /><T k="sfx" label="Sound effects" /><T k="voice" label="Mohalle ki awaazein" /><T k="shake" label="Camera shake and speed blur" />
    {([['musicVol', 'Music volume'], ['sfxVol', 'Effects volume'], ['voiceVol', 'Voice volume']] as const).map(([k, label]) => <label className="tog" key={k}><span>{label}</span><input type="range" min="0" max="1" step="0.05" data-testid={'set-' + k} value={s[k]} onChange={e => { setting(k, +e.target.value); unlock() }} /></label>)}
    <label className="tog"><span>Camera speed</span><input type="range" min="0.4" max="2" step="0.1" value={s.sens} onChange={e => setting('sens', +e.target.value)} /></label>
    <div className="tog"><span>Graphics</span><div className="seg">{(['auto', 'low', 'medium', 'high', 'ultra'] as S['quality'][]).map(q => <button key={q} data-testid={'quality-' + q} className={s.quality === q ? 'on' : ''} disabled={back === 'paused'} onClick={tap(() => setting('quality', q))}>{q[0].toUpperCase() + q.slice(1)}</button>)}</div></div></Panel>
}
export function Almari() {
  const s = useStore(), lv = levelOf(s.xp).level, [msg, say] = useState('')
  const list = (slot: 'chor' | 'police' | 'acc', items: { id: string; name: string; cost: number; level: number }[], cur: string) => <div className="shop">{items.map(i => {
    const own = s.owned.includes(`${slot}:${i.id}`), on = cur === i.id
    return <button key={i.id} className={on ? 'on' : own ? 'own' : ''} onClick={tap(() => { const r = s.buy(slot, i.id, s.side); say(r === 'coins' ? 'Coins kam hain. Ek round aur khelo!' : r === 'level' ? `Level ${i.level} chahiye` : ''); if (r === 'ok') play('coin') })}><b>{i.name}</b><span>{on ? <Icon n="check" s={17} /> : own ? 'Pehno' : lv < i.level ? <><Icon n="lock" s={15} />Level {i.level}</> : <><Icon n="coin" s={15} />{i.cost}</>}</span></button>
  })}</div>
  return <motion.div className="screen almari" {...fade}><header><button className="round" aria-label="Back" data-testid="back" onClick={tap(() => s.go('menu'))}><Icon n="back" /></button><h2>Almari</h2><Purse /></header><div className="halves" />
    <div className="deck"><div className="tabs"><button className={s.side === 'chor' ? 'on' : ''} onClick={tap(() => s.setSide('chor'))}>Chor</button><button className={s.side === 'police' ? 'on' : ''} onClick={tap(() => s.setSide('police'))}>Police</button></div>
      {msg && <p className="msg" role="status">{msg}</p>}<h4>Outfit</h4>{s.side === 'chor' ? list('chor', CHOR_OUTFITS, s.chor) : list('police', COP_OUTFITS, s.police)}<h4>Accessory</h4>{list('acc', ACCESSORIES, s.side === 'chor' ? s.chorAcc : s.policeAcc)}<p className="note">Sirf style ke liye. Speed kisi se nahi badhti.</p></div></motion.div>
}
const BEST: [string, string][] = [['quick:chor', 'Quick Chase, Chor'], ['quick:police', 'Quick Chase, Police'], ['survival:chor', 'Survival'], ['patrol:police', 'Police Patrol'], ['championship:chor', 'Championship, Chor'], ['championship:police', 'Championship, Police'], ['challenge:chor', 'Time Challenge']]
export function Awards() {
  const s = useStore()
  return <Panel title="Best score" back={() => s.go('menu')} wide>
    <div className="bests">{BEST.map(([k, n]) => <div key={k}><b>{s.best[k] ?? 0}</b><span>{n}</span></div>)}</div>
    {BEST.some(([k]) => s.board[k]?.length) && <><h4>Leaderboard (is device pe)</h4><div className="boards">{BEST.filter(([k]) => s.board[k]?.length).map(([k, n]) => <div key={k}><b>{n}</b><ol>{s.board[k].map((r, i) => <li key={i}><span>{r.score}</span><em>{r.day}</em></li>)}</ol></div>)}</div></>}
    <h4>Aaj ke challenge</h4><ul className="daily">{dailies().map(d => { const g = Math.min(d.need, s.daily.got[d.key] ?? 0), done = s.daily.done.includes(d.id); return <li key={d.id} className={done ? 'done' : ''}><span>{d.text}</span><i><b style={{ width: `${(g / d.need) * 100}%` }} /></i><em>{done ? 'Ho gaya' : `${g}/${d.need}`} <Icon n="coin" s={15} />{d.prize}</em></li> })}</ul>
    <h4>Tamge {s.awards.length}/{AWARDS.length}</h4><ul className="medals">{AWARDS.map(a => <li key={a.id} className={s.awards.includes(a.id) ? 'got' : ''}><Icon n={s.awards.includes(a.id) ? 'star' : 'lock'} s={22} /><div><b>{a.name}</b><span>{a.text}</span></div></li>)}</ul></Panel>
}
export function Paused() {
  const go = useStore(s => s.go), { side, mode } = useStore()
  return <motion.div className="screen panelwrap dimmed" {...fade}><div className="panel small"><h2 className="solo">Chai break</h2><FullScreen className="center" /><div className="stack"><Big id="resume" onClick={() => engine.setPaused(false)}>Resume</Big><Big c="amber" id="restart" onClick={() => engine.start(side, mode)}>Restart</Big><Big c="teal" onClick={() => go('how')}>How to play</Big><Big c="cream" onClick={() => go('settings')}>Sound settings</Big><Big c="violet" id="quit" onClick={() => { engine.demo(); go('menu') }}>Main menu</Big></div></div></motion.div>
}
function Count({ to }: { to: number }) {
  const [v, set] = useState(0)
  useEffect(() => {
    let raf = 0
    const t0 = performance.now(), step = (now: number) => { const k = Math.min(1, (now - t0) / 900); set(Math.round(to * (1 - (1 - k) ** 3))); if (k < 1) raf = requestAnimationFrame(step) }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [to])
  return <b data-testid="score">{v}</b>
}
export function Over() {
  const s = useStore(), r = s.result!, w = s.reward!, st = r.stats, c = s.champ, [copied, set] = useState('')
  const chor = r.side === 'chor', win = r.mode === 'survival' || r.mode === 'patrol' ? null : r.won
  const title = r.mode === 'survival' ? `${Math.floor(st.time)} SECOND ZINDA!` : r.mode === 'patrol' ? `${st.catches} CHOR ANDAR!` : r.reason === 'time' ? (chor ? 'TIME KHATAM!' : 'CHOR GAAYAB!') : r.won === chor ? 'CHOR JEET GAYA!' : 'POLICE JEET GAYI!'
  const line = r.mode === 'survival' ? 'Mohalla yaad rakhega.' : r.mode === 'patrol' ? 'Thane mein jagah kam pad gayi.' : chor ? (r.won ? 'Sabka maal, apna kamaal!' : r.reason === 'time' ? 'Raasta khula tha, tum chai pe the.' : 'Mummy ko mat batana.') : r.won ? 'Kanoon ke haath sach mein lambe hain.' : 'Chor nikal gaya, samosa bacha hai?'
  const rows: [string, string | number][] = [['Match time', `${Math.floor(st.time)}s`], ['Chase distance', `${Math.round(st.dist)}m`], [chor ? 'Maal' : 'Pakde', chor ? `${st.loot} (₹${st.value})` : st.catches], [chor ? 'Phisal ke bache' : 'Jhapatte', chor ? st.slips : st.dives], ['Best', s.best[`${r.mode}:${r.side}`] ?? r.score]]
  if (chor) rows.splice(4, 0, ['Baal baal bache', st.near], ['Best combo', `x${Math.min(5, st.combo)}`])
  const share = async () => {
    const text = `CHOR POLICE: ${title} Score ${r.score}. ${chor ? `${st.loot} maal churaya` : `${st.catches} chor pakda`} aur ${Math.round(st.dist)}m daude. Pakad sake toh pakad le!`
    try { if (navigator.share) { await navigator.share({ title: 'Chor Police', text, url: location.href }); return } } catch (e) { if ((e as Error).name === 'AbortError') return }
    try { await navigator.clipboard.writeText(text); set('Copy ho gaya!') } catch { set(text) }
  }
  const again = () => { if (r.mode === 'championship') { if (c?.done || !c) s.champStart(c?.first ?? s.side); else s.champNext() } const n = useStore.getState(); engine.start(n.side, r.mode) }
  const swap = () => { const o: Side = chor ? 'police' : 'chor'; s.setMode(r.mode === 'championship' ? 'quick' : r.mode === 'survival' ? 'patrol' : r.mode === 'patrol' ? 'survival' : 'quick'); s.setSide(o); engine.start(o, useStore.getState().mode) }
  return <motion.div className="screen over" {...fade}><div className={'result ' + (win === false ? 'lost' : 'won')}>
    <motion.h2 data-testid="winner" initial={{ scale: 0.4, rotate: -9 }} animate={{ scale: 1, rotate: -2 }} transition={{ type: 'spring', stiffness: 260, damping: 12 }}>{title}</motion.h2><p>{line}</p>
    {c && r.mode === 'championship' && <p className="champ">{c.done === 'won' ? 'Tum ho Gully Ka Don! +500 coins' : c.done === 'lost' ? 'Championship khatam. Phir se?' : `Round ${c.round}/${CHAMP_ROUNDS} ${r.won ? 'paar!' : 'haare. Ek chance baaki.'}`}</p>}
    <div className="score"><Count to={r.score} />{w.best && <em>Naya best!</em>}</div>
    <dl>{rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
    <p className="earn"><span><Icon n="coin" s={18} />+{w.coins}</span><span><Icon n="star" s={18} />+{w.xp} XP</span>{w.levelUp > 0 && <span>Level {w.levelUp}!</span>}</p>
    {(w.awards.length > 0 || w.daily.length > 0) && <ul className="news">{w.awards.map(a => <li key={a}><Icon n="star" s={16} />{AWARDS.find(k => k.id === a)!.name}</li>)}{w.daily.map(d => <li key={d}><Icon n="check" s={16} />{d}</li>)}</ul>}
    <div className="stack"><Big id="again" onClick={again}>{r.mode === 'championship' && c && !c.done ? (r.won ? 'Agla round' : 'Dobara try') : 'Ek aur round!'}</Big><div className="row"><Big c="blue" id="swap" onClick={swap}>Switch side</Big><Big c="amber" id="share" onClick={share}>Share result</Big></div><Big c="cream" id="home" onClick={() => { engine.demo(); s.go('menu') }}>Main menu</Big></div>
    {copied && <p className="msg" role="status">{copied}</p>}
  </div><Ad slot={AD_GAME} /></motion.div>
}
