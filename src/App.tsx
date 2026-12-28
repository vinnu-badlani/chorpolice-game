import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { PerformanceMonitor } from '@react-three/drei'
import { AnimatePresence } from 'framer-motion'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { bindKeys, engine } from './engine'
import { PostFX, type Tier } from './render/postfx'
import { Stage } from './render/stage'
import { play } from './audio/audio'
import { useStore } from './state/store'
import { Hud } from './ui/Hud'
import { Overlay } from './ui/overlay'
import { Almari, Awards, HowTo, Menu, Over, Paused, Select, Settings } from './ui/Screens'

const coarse = matchMedia('(pointer: coarse)').matches
engine.touch = coarse

function World({ tier }: { tier: Tier }) {
  const stage = useMemo(() => new Stage(tier), [tier]), { scene, camera, gl } = useThree(), low = tier === 'low'
  const post = useMemo(() => (tier === 'low' ? null : new PostFX(tier)), [tier])
  useEffect(() => () => post?.dispose(), [post])
  useEffect(() => {
    engine.stage = stage; scene.fog = stage.fog; stage.thunder = () => play('thunder', undefined, undefined, 0.7)
    stage.setSim(engine.sim, useStore.getState())
    gl.shadowMap.autoUpdate = false
    const s = document.getElementById('splash'); if (s) { s.style.opacity = '0'; setTimeout(() => s.remove(), 450) }
    return () => { engine.stage = null }
  }, [stage, scene, gl])
  const n = useRef(0)
  useFrame((_, dt) => {
    engine.frame(dt, camera as THREE.PerspectiveCamera)
    // Shadows at half rate on phones: half the vertex work, no visible difference.
    if (!low || n.current++ % 2 === 0) gl.shadowMap.needsUpdate = true
    if (stage.envDirty) { stage.envDirty = false; stage.light(gl, scene) }
    if (post) post.render(gl, scene, camera as THREE.PerspectiveCamera, dt)
    else gl.render(scene, camera)
  }, 1)
  return <primitive object={stage.root} />
}

export function App() {
  const screen = useStore(s => s.screen), quality = useStore(s => s.settings.quality), side = useStore(s => s.side)
  const chor = useStore(s => s.chor), police = useStore(s => s.police), ca = useStore(s => s.chorAcc), pa = useStore(s => s.policeAcc)
  const tier: Tier = quality === 'auto' ? (coarse ? 'low' : 'high') : quality, low = tier === 'low', top = Math.min(devicePixelRatio, tier === 'ultra' ? 2 : low ? 1.4 : 1.6)
  const [dpr, setDpr] = useState(top), layer = useRef<HTMLDivElement>(null)
  useEffect(() => setDpr(top), [top])
  useEffect(() => bindKeys(), [])
  useEffect(() => { if (layer.current && !engine.overlay) engine.overlay = new Overlay(layer.current) }, [])
  const podium = screen === 'select' || screen === 'almari'
  useEffect(() => {
    const go = () => { const st = engine.stage; if (!st) { t = window.setTimeout(go, 60); return } st.pick = side; st.setShow(podium ? { chor, police, chorAcc: ca, policeAcc: pa } : null) }
    let t = 0; go(); return () => clearTimeout(t)
  }, [podium, chor, police, ca, pa, tier]) // eslint-disable-line
  useEffect(() => { if (engine.stage) engine.stage.pick = side }, [side])
  const playing = screen === 'playing' || screen === 'paused'
  return (
    <div className="fixed inset-0 overflow-hidden select-none">
      <Canvas key={tier} shadows={{ type: THREE.PCFShadowMap }} dpr={dpr} camera={{ fov: 45, near: 0.15, far: 420, position: [65, 15, 80] }} gl={{ antialias: low && !coarse, powerPreference: 'high-performance', toneMapping: low ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping, toneMappingExposure: 1.12 }}>
        <PerformanceMonitor flipflops={4} onDecline={() => setDpr(d => Math.max(0.8, d - 0.2))} onIncline={() => setDpr(d => Math.min(top, d + 0.1))} />
        <World tier={tier} />
      </Canvas>
      {playing && <Hud />}
      <div ref={layer} className="pointer-events-none absolute inset-0 overflow-hidden" />
      <AnimatePresence mode="wait">
        {screen === 'menu' && <Menu key="m" />}
        {screen === 'select' && <Select key="s" />}
        {screen === 'how' && <HowTo key="h" />}
        {screen === 'settings' && <Settings key="se" />}
        {screen === 'almari' && <Almari key="a" />}
        {screen === 'awards' && <Awards key="aw" />}
        {screen === 'paused' && <Paused key="p" />}
        {screen === 'over' && <Over key="o" />}
      </AnimatePresence>
    </div>
  )
}
