import * as THREE from 'three'
import { EXITS, H, LOOT_KINDS, W } from '../game/map'
import { Atmosphere } from './atmosphere'
import { look as fxLook, type Tier } from './postfx'
import type { Env } from '../game/types'
import { clamp, lerp, wrapAngle, TAU } from '../game/math'
import type { Sim } from '../game/sim'
import type { Agent, Anim } from '../game/types'
import { aiCopLook, chorLook, copLook, disposeRig, makeRig, npcLook, type Rig } from './chars'
import { pose, type Phase } from './pose'
import { glowTexture, groundTexture, iconTexture, signAtlas } from './textures'
import { barrierGeo, buildWorld, coinGeo, kiteGeo, lootGeos, peelGeo, pigeonGeo, samosaGeo, stumpsGeo, vehicleGeos } from './world'

const D = new THREE.Object3D(), C = new THREE.Color(), V = new THREE.Vector3(), SPH = new THREE.Sphere(new THREE.Vector3(), 1.6), FR = new THREE.Frustum(), PM = new THREE.Matrix4()
interface Actor { rig: Rig; ph: Phase; icon: THREE.Sprite; sq: number; air: number; yaw: number; roll: number }
interface Part { x: number; y: number; z: number; vx: number; vy: number; vz: number; t: number; life: number; s: number; c: THREE.Color }
const mood = (sky: string, ground: string, fog: string, sun: string, hemiI: number, sunI: number, near: number, far: number, glow: number, sign: number, night: number, wet: number) =>
  ({ sky: new THREE.Color(sky), ground: new THREE.Color(ground), fog: new THREE.Color(fog), sun: new THREE.Color(sun), hemiI, sunI, near, far, glow, sign, night, wet })
const MOODS: Record<Env, ReturnType<typeof mood>> = {
  shaam: mood('#ffe9d2', '#b77aa6', '#ffc9a0', '#ffd9a0', 1.6, 3.2, 46, 165, 1.2, 0.22, 0, 0),
  raat: mood('#7385e0', '#3a2a60', '#1d1848', '#8fa6ff', 1.25, 1.15, 28, 125, 2.4, 0.55, 1, 0.25),
  barsaat: mood('#a8bbd8', '#5a5478', '#76809c', '#b9c6e8', 1.75, 1.25, 20, 105, 1.7, 0.4, 0.45, 1),
}
const DARK = mood('#5a6ad0', '#2a2050', '#241c4a', '#8fa6ff', 1.05, 0.35, 18, 90, 0.12, 0.02, 0.8, 0)

/** The whole Three.js scene. React mounts it once; everything after that is imperative. */
export class Stage {
  readonly root = new THREE.Group()
  readonly fog = new THREE.Fog('#ffc9a0', 46, 165)
  private sun = new THREE.DirectionalLight('#ffd9a0', 3.1)
  private hemi = new THREE.HemisphereLight('#ffe9d2', '#b77aa6', 1.75)
  private skyMat: THREE.ShaderMaterial
  private glowMat = new THREE.MeshBasicMaterial({ vertexColors: true })
  private signMat: THREE.MeshLambertMaterial
  private solid: THREE.MeshLambertMaterial | THREE.MeshStandardMaterial
  private atmos: Atmosphere
  private pbr: boolean
  private wet = { value: 0 }
  private env: Env = 'shaam'
  private bolt = 9
  private envMap: THREE.WebGLRenderTarget | null = null
  /** Set by the engine: plays thunder. */
  thunder: (() => void) | null = null
  /** The environment map needs rebuilding. */
  envDirty = true
  private sim: Sim | null = null
  private actors = new Map<Agent, Actor>()
  private icons: Record<string, THREE.Texture>
  private loot: THREE.Mesh[] = []; private lootG = lootGeos(); private halos: THREE.InstancedMesh; private coins: THREE.InstancedMesh
  private puffs: THREE.InstancedMesh; private parts: THREE.InstancedMesh; private partList: Part[] = []; private pigeons: THREE.InstancedMesh; private prints: THREE.InstancedMesh
  private baits: THREE.Mesh[] = []; private samosa = samosaGeo(); private peel = peelGeo()
  private vehicles: THREE.Group[] = []; private jam: THREE.Group[] = []; private dj: THREE.Group
  private beacons: THREE.Mesh[] = []; private barriers: THREE.Mesh[] = []
  private cones: THREE.Mesh[] = []; private torches: THREE.Mesh[] = []
  private ball: THREE.Mesh; private stumps: THREE.Mesh; private kites: THREE.Mesh[] = []
  private clue: THREE.Mesh; private radio: THREE.Mesh
  /** Character-select podium. */
  private show: { chor: Actor; police: Actor } | null = null
  private showGroup = new THREE.Group()
  dark = 0; t = 0
  shadowTick = 0

  constructor(readonly tier: Tier) {
    const r = this.root, w = buildWorld(), low = tier === 'low' || tier === 'medium'
    this.pbr = !low
    // Physically based materials on capable machines; the cheaper diffuse model elsewhere.
    const surface = (p: THREE.MeshLambertMaterialParameters, rough = 0.85, metal = 0) => this.pbr ? new THREE.MeshStandardMaterial({ ...p, roughness: rough, metalness: metal }) : new THREE.MeshLambertMaterial(p)
    this.solid = surface({ vertexColors: true }, 0.6, 0.08)
    const wall = surface({ vertexColors: true }, 0.88)
    // Painted-plaster shading: grime at street level, bounce light and a soft mottled wash.
    wall.onBeforeCompile = s => {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vW; varying vec3 vN;').replace('#include <project_vertex>', '#include <project_vertex>\nvW = (modelMatrix * vec4(transformed, 1.0)).xyz; vN = normal;')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vW; varying vec3 vN;
float h21(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
vec2 uvw = abs(vN.y) > 0.6 ? vW.xz : vec2(vW.x + vW.z, vW.y);
float side = 1.0 - step(0.6, abs(vN.y));
diffuseColor.rgb *= 0.9 + 0.18 * vn(uvw * 1.4) - 0.07 * vn(uvw * 9.0);
diffuseColor.rgb *= mix(1.0, mix(0.62, 1.0, smoothstep(0.0, 1.7, vW.y + 0.5 * vn(uvw * 2.2))), side);`)
        // Plaster is matte, but patches of old gloss paint catch the light.
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor - 0.4 * smoothstep(0.55, 0.85, vn((abs(vN.y) > 0.6 ? vW.xz : vec2(vW.x + vW.z, vW.y)) * 0.55)), 0.2, 1.0);')
    }
    for (const g of w.chunks) { const m = new THREE.Mesh(g, wall); m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; r.add(m) }
    r.add(new THREE.Mesh(w.glow, this.glowMat))
    this.signMat = new THREE.MeshLambertMaterial({ map: signAtlas(), emissive: '#ffffff', emissiveIntensity: 0.22 }); this.signMat.emissiveMap = this.signMat.map
    r.add(new THREE.Mesh(w.signs, this.signMat))
    const floor = surface({ map: groundTexture(low ? 2048 : 4096) }, 0.92)
    // Monsoon: puddles collect in noisy patches and mirror the sky.
    floor.onBeforeCompile = s => {
      s.uniforms.uWet = this.wet
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vG;').replace('#include <project_vertex>', '#include <project_vertex>\nvG = (modelMatrix * vec4(transformed, 1.0)).xz;')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
uniform float uWet; varying vec2 vG; float puddle;
float gh(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
float gn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(gh(i), gh(i+vec2(1,0)), f.x), mix(gh(i+vec2(0,1)), gh(i+vec2(1,1)), f.x), f.y); }`)
        .replace('#include <map_fragment>', '#include <map_fragment>\npuddle = smoothstep(0.5, 0.64, gn(vG * 0.34) * 0.75 + gn(vG * 1.3) * 0.25) * uWet; diffuseColor.rgb *= 1.0 - 0.25 * uWet - 0.3 * puddle;')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(mix(roughnessFactor, 0.45, uWet), 0.05, puddle);')
    }
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(W, H).rotateX(-Math.PI / 2).translate(W / 2, 0, H / 2), floor)
    ground.receiveShadow = true; r.add(ground)
    const far = new THREE.Mesh(new THREE.CircleGeometry(260, 32).rotateX(-Math.PI / 2).translate(W / 2, -0.15, H / 2), new THREE.MeshLambertMaterial({ color: '#b98468' })); r.add(far)

    // Light
    this.sun.castShadow = true; this.sun.shadow.mapSize.setScalar(low ? 1024 : tier === 'ultra' ? 4096 : 2048); this.sun.shadow.radius = 2.5
    const sc = this.sun.shadow.camera, q = low ? 26 : 36; sc.left = -q; sc.right = q; sc.top = q; sc.bottom = -q; sc.near = 1; sc.far = 130; this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.05
    r.add(this.sun, this.sun.target, this.hemi)
    this.skyMat = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { dark: { value: 0 }, t: { value: 0 } },
      vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `varying vec3 d; uniform float dark; uniform float t;
float h(vec2 p){ p = fract(p*vec2(123.34,345.45)); p += dot(p,p+34.3); return fract(p.x*p.y); }
float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
void main(){ vec3 v = normalize(d); float y = max(v.y, 0.0);
vec3 c = mix(vec3(1.0,0.73,0.46), vec3(1.0,0.52,0.46), smoothstep(0.0,0.16,y)); c = mix(c, vec3(0.52,0.42,0.78), smoothstep(0.1,0.42,y)); c = mix(c, vec3(0.16,0.32,0.68), smoothstep(0.36,0.95,y));
vec3 s = normalize(vec3(-0.62,0.3,0.45)); float a = max(dot(v,s),0.0); c += vec3(1.0,0.62,0.25)*pow(a,9.0)*0.55 + vec3(1.0,0.9,0.6)*smoothstep(0.9965,0.998,a);
vec2 u = v.xz/(v.y+0.16)*1.5 + t*0.006; float k = n(u*1.3)*0.55 + n(u*2.9)*0.3 + n(u*6.0)*0.15; float cl = smoothstep(0.5,0.66,k)*smoothstep(0.02,0.16,v.y); c = mix(c, mix(vec3(1.0,0.66,0.6), vec3(1.0,0.93,0.82), smoothstep(0.55,0.8,k)), cl*0.85);
vec3 nt = mix(vec3(0.2,0.14,0.36), vec3(0.03,0.04,0.16), smoothstep(0.0,0.6,y)) + step(0.9975, h(floor(v.xz/(v.y+0.2)*90.0)))*0.8*step(0.05,v.y); c = mix(c, nt, dark);
gl_FragColor = vec4(c,1.0); #include <colorspace_fragment>
}`.replace('; #include', ';\n#include') })
    const sky = new THREE.Mesh(new THREE.SphereGeometry(300, 24, 14), this.skyMat); sky.position.set(W / 2, -6, H / 2); sky.renderOrder = -1; r.add(sky)

    this.atmos = new Atmosphere(low, this.solid); r.add(this.atmos.group)

    // Pools
    const inst = (g: THREE.BufferGeometry, m: THREE.Material, n: number, shadow = false) => { const i = new THREE.InstancedMesh(g, m, n); i.count = 0; i.frustumCulled = false; i.castShadow = shadow; r.add(i); return i }
    this.coins = inst(coinGeo(), new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#c98a10', emissiveIntensity: 0.5 }), 80)
    const add = (o: THREE.MeshBasicMaterialParameters) => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, ...o })
    this.halos = inst(new THREE.RingGeometry(0.5, 0.72, 24).rotateX(-Math.PI / 2), add({ color: '#ffd23f', opacity: 0.75 }), 60)
    this.puffs = inst(new THREE.IcosahedronGeometry(1, 2), new THREE.MeshLambertMaterial({ color: '#f2ecff', transparent: true, opacity: 0.86, emissive: '#8a7ab8', emissiveIntensity: 0.35 }), 90)
    this.parts = inst(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), 320)
    this.pigeons = inst(pigeonGeo(), this.solid, 64)
    this.prints = inst(new THREE.PlaneGeometry(0.34, 0.62).rotateX(-Math.PI / 2), add({ color: '#ff5fa2', opacity: 0.95, map: glowTexture() }), 64)
    for (let i = 0; i < 44; i++) { const m = new THREE.Mesh(this.lootG[0], this.solid); m.visible = false; m.castShadow = true; r.add(m); this.loot.push(m) }
    for (let i = 0; i < 6; i++) { const m = new THREE.Mesh(this.samosa, this.solid); m.visible = false; m.castShadow = true; r.add(m); this.baits.push(m) }
    const vg = vehicleGeos(), car = (g: readonly [THREE.BufferGeometry, THREE.BufferGeometry]) => { const o = new THREE.Group(), a = new THREE.Mesh(g[0], this.solid); a.castShadow = true; o.add(a, new THREE.Mesh(g[1], this.glowMat)); r.add(o); return o }
    this.vehicles = [car(vg.auto[0]), car(vg.auto[1]), car(vg.taxi), car(vg.auto[2]), car(vg.tempo)]
    this.jam = [car(vg.auto[1]), car(vg.auto[0]), car(vg.auto[2])]; this.dj = car(vg.dj)
    const grad = (() => { const c = document.createElement('canvas'); c.width = 4; c.height = 64; const g = c.getContext('2d')!, l = g.createLinearGradient(0, 0, 0, 64); l.addColorStop(0, 'rgba(255,255,255,0)'); l.addColorStop(1, 'rgba(255,255,255,1)'); g.fillStyle = l; g.fillRect(0, 0, 4, 64); return new THREE.CanvasTexture(c) })()
    for (const e of EXITS) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(e.r * 0.8, e.r * 0.8, 9, 24, 1, true).translate(0, 4.5, 0), add({ map: grad, side: THREE.DoubleSide, color: '#4dff9a', opacity: 0.6 })); b.position.set(e.x, 0, e.z); b.visible = false; r.add(b); this.beacons.push(b)
      const k = new THREE.Mesh(barrierGeo(), this.solid); k.position.set(e.x - e.dir[0] * 1.6, 0, e.z - e.dir[1] * 1.6); k.rotation.y = e.dir[0] ? Math.PI / 2 : 0; k.scale.x = e.r > 3 ? 1.7 : 0.95; k.visible = false; k.castShadow = true; r.add(k); this.barriers.push(k)
    }
    const sector = new THREE.CircleGeometry(1, 20, Math.PI / 2 - 1.05, 2.1).rotateX(-Math.PI / 2).rotateY(Math.PI)
    for (let i = 0; i < 7; i++) {
      const m = new THREE.Mesh(sector, new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.2, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 })); m.visible = false; r.add(m); this.cones.push(m)
      const t = new THREE.Mesh(new THREE.ConeGeometry(2.6, 9, 18, 1, true).translate(0, -4.5, 0).rotateX(-Math.PI / 2 + 0.12), add({ color: '#ffe9a0', opacity: 0.16, side: THREE.DoubleSide })); t.visible = false; r.add(t); this.torches.push(t)
    }
    this.ball = new THREE.Mesh(new THREE.SphereGeometry(0.13, 10, 8), new THREE.MeshBasicMaterial({ color: '#ff2f55' })); r.add(this.ball)
    this.stumps = new THREE.Mesh(stumpsGeo(), this.solid); r.add(this.stumps)
    const kg = kiteGeo(); for (let i = 0; i < 6; i++) { const k = new THREE.Mesh(kg, this.solid); k.scale.setScalar(2.2); r.add(k); this.kites.push(k) }
    this.clue = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 7, 16, 1, true).translate(0, 3.5, 0), add({ map: grad, color: '#ffd23f', side: THREE.DoubleSide, opacity: 0.8 })); this.clue.visible = false; r.add(this.clue)
    this.radio = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 40).rotateX(-Math.PI / 2), add({ color: '#6ff0ff', side: THREE.DoubleSide })); this.radio.visible = false; r.add(this.radio)
    this.icons = { q: iconTexture('q'), bang: iconTexture('bang'), eat: iconTexture('eat'), dizzy: iconTexture('dizzy') }
    this.showGroup.position.set(65, 0, 40.4); this.showGroup.visible = false; r.add(this.showGroup)
  }

  private actor(look: Parameters<typeof makeRig>[0], parent: THREE.Object3D = this.root, outline = true): Actor {
    const rig = makeRig(look, outline), icon = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.icons.q, transparent: true, depthTest: false }))
    icon.position.y = 1.85; icon.scale.setScalar(0.62); icon.visible = false; rig.group.add(icon); parent.add(rig.group)
    return { rig, ph: { p: Math.random() * 6 }, icon, sq: 0, air: 0, yaw: 0, roll: 0 }
  }
  setSim(sim: Sim, look: { chor: string; police: string; chorAcc: string; policeAcc: string }) {
    for (const a of this.actors.values()) { a.icon.material.dispose(); disposeRig(a.rig) }
    this.actors.clear(); this.sim = sim; this.partList.length = 0
    this.envDirty ||= this.env !== sim.env; this.env = sim.env; this.atmos.setEnv(sim.env); this.wet.value = MOODS[sim.env].wet
    const mine = !sim.auto
    this.actors.set(sim.thief, this.actor(mine && sim.side === 'chor' ? chorLook(look.chor, look.chorAcc) : chorLook('classic', 'none')))
    sim.officers.forEach((o, i) => this.actors.set(o, this.actor(mine && sim.side === 'police' && i === 0 ? copLook(look.police, look.policeAcc) : aiCopLook(i))))
    for (const n of sim.npcs) this.actors.set(n, this.actor(npcLook(n.kind, n.variant), this.root, n.kind !== 'baraati'))
  }
  /** Podium pair for the side and wardrobe screens. */
  setShow(look: { chor: string; police: string; chorAcc: string; policeAcc: string } | null) {
    if (this.show) { for (const a of [this.show.chor, this.show.police]) { a.icon.material.dispose(); disposeRig(a.rig) } this.show = null }
    this.showGroup.visible = !!look
    if (look) this.show = { chor: this.actor(chorLook(look.chor, look.chorAcc), this.showGroup), police: this.actor(copLook(look.police, look.policeAcc), this.showGroup) }
  }

  /** Image-based lighting from the sky itself: the cheap stand-in for bounced light. */
  light(gl: THREE.WebGLRenderer, scene: THREE.Scene) {
    if (!this.pbr) return
    const pm = new THREE.PMREMGenerator(gl), sky = new THREE.Scene(), m = MOODS[this.env], dome = new THREE.Mesh(new THREE.SphereGeometry(10, 24, 14), this.skyMat)
    this.skyMat.uniforms.dark.value = m.night
    sky.add(dome, new THREE.Mesh(new THREE.CircleGeometry(9.5, 24).rotateX(-Math.PI / 2).translate(0, -1.2, 0), new THREE.MeshBasicMaterial({ color: m.ground.clone().multiplyScalar(0.45) })))
    this.envMap?.dispose(); this.envMap = pm.fromScene(sky, 0.02)
    scene.environment = this.envMap.texture; scene.environmentIntensity = 0.55
    pm.dispose(); dome.geometry.dispose()
  }

  burst(x: number, y: number, z: number, color: string, n: number, up = 2.4) {
    for (let i = 0; i < n; i++) {
      if (this.partList.length > 310) this.partList.shift()
      const a = Math.random() * TAU, s = 1 + Math.random() * 3
      C.set(color); if (n > 20) C.setHSL(Math.random(), 0.95, 0.6)
      this.partList.push({ x, y, z, vx: Math.sin(a) * s, vy: up * (0.5 + Math.random()), vz: Math.cos(a) * s, t: 0, life: 0.5 + Math.random() * 0.6, s: 0.08 + Math.random() * 0.12, c: C.clone() })
    }
  }

  private draw(a: Agent, ac: Actor, alpha: number, dt: number, cam: THREE.Camera, load = 0) {
    const g = ac.rig.group, x = lerp(a.px, a.x, alpha), y = lerp(a.py, a.y, alpha), z = lerp(a.pz, a.z, alpha)
    if (x < -90) { g.visible = false; return }
    SPH.center.set(x, y + 1, z)
    const d = V.set(x, y, z).distanceTo(cam.position)
    g.visible = d < 85 && FR.intersectsSphere(SPH)
    ac.rig.mesh.castShadow = d < 34
    if (!g.visible && d > 12) return
    if (ac.rig.line) ac.rig.line.visible = d < 30
    // Ease the visual height so stair treads read as a slope.
    const gy = Math.abs(g.position.y - y) < 0.9 ? lerp(g.position.y, y, 1 - Math.exp(-(a.grounded ? 18 : 60) * dt)) : y
    g.position.set(x, gy, z); g.rotation.y = a.pyaw + wrapAngle(a.yaw - a.pyaw) * alpha
    pose(ac.rig, a.anim, a.act ? this.t : a.move ? a.move.t / a.move.dur : a.animT, a.speed, ac.ph, dt, load)
    if (ac.rig.quad || dt <= 0) return
    // Lean into turns, and squash on landing.
    const turn = wrapAngle(g.rotation.y - ac.yaw) / dt; ac.yaw = g.rotation.y
    ac.roll += (clamp(-turn * a.speed * 0.006, -0.28, 0.28) - ac.roll) * (1 - Math.exp(-8 * dt))
    ac.rig.bones[0].rotation.z += ac.roll
    if (a.grounded && ac.air > 0.2) ac.sq = Math.min(1, ac.air * 1.6)
    ac.air = a.grounded ? 0 : ac.air + dt; ac.sq = Math.max(0, ac.sq - dt * 5)
    const s = ac.rig.scale, q = Math.sin(ac.sq * Math.PI) * 0.22
    g.scale.set(s * (1 + q * 0.6), s * (1 - q), s * (1 + q * 0.6))
  }
  private icon(ac: Actor, k: string | null, bob = 0) { ac.icon.visible = !!k; if (k) { if (ac.icon.material.map !== this.icons[k]) { ac.icon.material.map = this.icons[k]; ac.icon.material.needsUpdate = true } ac.icon.position.y = 1.92 + bob } }

  update(dt: number, alpha: number, cam: THREE.Camera, focus: THREE.Vector3) {
    const s = this.sim
    this.t += dt
    const t = this.t
    cam.updateMatrixWorld(); PM.multiplyMatrices((cam as THREE.PerspectiveCamera).projectionMatrix, cam.matrixWorldInverse); FR.setFromProjectionMatrix(PM)
    this.dark = lerp(this.dark, s && s.power > 0 ? 1 : 0, 1 - Math.exp(-7 * dt))
    const k = this.dark
    const m = MOODS[this.env]
    // Lightning, now and then, in the monsoon.
    this.bolt -= dt
    if (this.env === 'barsaat' && this.bolt < 0) { this.bolt = 7 + Math.random() * 12; fxLook.flash = 1; this.thunder?.() }
    fxLook.flash = Math.max(0, fxLook.flash - dt * (fxLook.flash > 0.5 ? 9 : 2.5))
    fxLook.night = lerp(m.night, DARK.night, k); fxLook.rain = this.env === 'barsaat' ? 1 : 0
    this.hemi.color.lerpColors(m.sky, DARK.sky, k); this.hemi.groundColor.lerpColors(m.ground, DARK.ground, k); this.hemi.intensity = lerp(m.hemiI, DARK.hemiI, k) * (this.pbr ? 0.75 : 1 + 1.0 * m.night) + fxLook.flash * 2.5
    this.sun.color.lerpColors(m.sun, DARK.sun, k); this.sun.intensity = lerp(m.sunI, DARK.sunI, k)
    this.fog.color.lerpColors(m.fog, DARK.fog, k); this.fog.near = lerp(m.near, DARK.near, k); this.fog.far = lerp(m.far, DARK.far, k)
    this.glowMat.color.setScalar(lerp(m.glow, DARK.glow, k)); this.signMat.emissiveIntensity = lerp(m.sign, DARK.sign, k)
    this.skyMat.uniforms.dark.value = Math.max(m.night, k); this.skyMat.uniforms.t.value = t
    this.atmos.update(t, focus, s ? s.power : 0)
    const tx = Math.round(focus.x * 2) / 2, tz = Math.round(focus.z * 2) / 2
    this.sun.target.position.set(tx, 0, tz); this.sun.position.set(tx - 34, 44, tz + 27)
    this.kites.forEach((m, i) => { const a = t * 0.12 + i * 1.7; m.position.set(20 + i * 18 + Math.sin(a * 3) * 5, 24 + (i % 3) * 5 + Math.sin(a * 5) * 2, 18 + ((i * 37) % 80) + Math.cos(a * 2) * 6); m.rotation.set(-0.4, Math.sin(a) * 0.6, Math.sin(a * 6) * 0.35) })
    if (this.show) {
      const p = [this.show.chor, this.show.police] as const, an: Anim[] = [this.pick === 'chor' ? 'dance' : 'sneak', this.pick === 'police' ? (Math.floor(t / 1.6) % 2 ? 'whistle' : 'cheer') : 'look']
      p.forEach((a, i) => { a.rig.group.position.set((i ? 1 : -1) * this.gap, 0, 0); a.rig.group.rotation.y = (i ? -0.22 : 0.22) + this.spin; a.rig.group.visible = this.solo === null || this.solo === (i ? 'police' : 'chor'); if (this.solo) a.rig.group.position.x = 0; const on = this.pick === (i ? 'police' : 'chor'); a.rig.group.scale.setScalar(lerp(a.rig.group.scale.x, on && !this.solo ? 1.14 : 1, 1 - Math.exp(-9 * dt))); pose(a.rig, this.solo ? (Math.floor(t / 3) % 2 ? 'cheer' : 'idle') : an[i], t, an[i] === 'sneak' ? 1 : 0, a.ph, dt) })
    }
    if (!s) return

    // People
    const th = s.thief, chorMode = s.side === 'chor' && !s.auto
    const lk = s.lastKnown
    this.atmos.setKnown(!s.auto && !s.over && lk && !lk.live && s.t - lk.t > 0.4 ? lk : null, lk ? Math.min(9, 2 + (s.t - lk.t) * 1.4) : 0, t)
    for (const [a, ac] of this.actors) this.draw(a, ac, alpha, dt, cam, a === th ? Math.min(1, th.loot.length / 8) : 0)
    const ta = this.actors.get(th)!
    this.atmos.setNoise(chorMode && !s.over && !th.hidden ? ta.rig.group.position : null, th.noise)
    if (th.hidden) { const sh = th.ai && !s.auto ? 0 : 1; ta.rig.group.visible = sh === 1; ta.rig.group.position.y = 0.42 + Math.sin(t * 3) * 0.05 }
    if (th.out) ta.rig.group.visible = false
    const flick = th.invuln > 0 && Math.sin(t * 40) > 0.2; if (flick) ta.rig.group.visible = false
    // The swag bag visibly swells with every theft.
    const bag = 1 + Math.min(1.5, th.loot.length * 0.13); ta.rig.bones[11].scale.setScalar(lerp(ta.rig.bones[11].scale.x, bag, 0.12))
    this.icon(ta, th.stun > 0.25 ? 'dizzy' : null, Math.sin(t * 8) * 0.04)
    s.officers.forEach((o, i) => {
      const ac = this.actors.get(o)!, live = i < s.on && o.x > -90, cone = this.cones[i], torch = this.torches[i]
      this.icon(ac, !live ? null : o.state === 'EAT' ? 'eat' : o.stun > 0.25 ? 'dizzy' : o.ai && o.state === 'CHASE' ? 'bang' : o.ai && (o.state !== 'PATROL' || o.aware > 0.15) ? 'q' : null, Math.abs(Math.sin(t * 6)) * 0.08)
      cone.visible = live && chorMode && o.stun <= 0 && o.state !== 'EAT' && Math.abs(o.y - th.y) < 5 && Math.hypot(o.x - th.x, o.z - th.z) < 45
      if (cone.visible) { cone.position.set(ac.rig.group.position.x, o.y + 0.07, ac.rig.group.position.z); cone.rotation.y = ac.rig.group.rotation.y; cone.scale.setScalar(8); const m = cone.material as THREE.MeshBasicMaterial; m.color.set(o.state === 'CHASE' ? '#ff2f55' : o.state === 'PATROL' ? '#ffe14d' : '#ff9a2b'); m.opacity = o.state === 'CHASE' ? 0.4 : 0.32 }
      torch.visible = live && k > 0.2 && o.stun <= 0
      if (torch.visible) { torch.position.set(ac.rig.group.position.x, o.y + 1.1, ac.rig.group.position.z); torch.rotation.y = ac.rig.group.rotation.y; (torch.material as THREE.MeshBasicMaterial).opacity = 0.2 * k }
    })

    // Loot and coins
    let n = 0, hn = 0
    for (const l of s.loot) {
      if (l.taken || n >= this.loot.length) continue
      const m = this.loot[n++]; m.visible = true; if (m.geometry !== this.lootG[l.kind]) m.geometry = this.lootG[l.kind]
      const b = l.loose && l.vy !== 0 ? 0 : 0.35 + Math.sin(t * 3 + l.id) * 0.1; m.position.set(l.x, l.y + b, l.z); m.rotation.y = t * 1.6 + l.id; m.scale.setScalar(1.25)
      if (hn < 60) { D.position.set(l.x, l.y + 0.06, l.z); D.rotation.set(0, 0, 0); D.scale.setScalar(1.1 + Math.sin(t * 4 + l.id) * 0.12); D.updateMatrix(); this.halos.setMatrixAt(hn, D.matrix); this.halos.setColorAt(hn, C.set(LOOT_KINDS[l.kind].value >= 110 ? '#ff5fa2' : '#ffd23f')); hn++ }
    }
    for (; n < this.loot.length; n++) this.loot[n].visible = false
    this.flush(this.halos, hn)
    n = 0
    for (const c of s.coins) { if (c.taken || n >= 80) continue; D.position.set(c.x, c.y + 0.6 + Math.sin(t * 3 + c.x) * 0.08, c.z); D.rotation.set(0, t * 3 + c.x, 0); D.scale.setScalar(1); D.updateMatrix(); this.coins.setMatrixAt(n++, D.matrix) }
    this.flush(this.coins, n)
    // Smoke
    n = 0
    for (const m of s.smokes) for (let i = 0; i < 26 && n < 90; i++) {
      const a = i * 2.4, q = Math.sqrt((i + 0.5) / 26), grow = Math.min(1, m.t * 2.6), fade = clamp((m.life - m.t) / 1.4, 0, 1)
      D.position.set(m.x + Math.sin(a) * q * m.r * 0.8 * grow, m.y + 0.6 + (1 - q) * 1.9 * grow + Math.sin(m.t * 1.4 + i) * 0.25, m.z + Math.cos(a) * q * m.r * 0.8 * grow); D.rotation.set(i, m.t * 0.4 + i, 0); D.scale.setScalar((0.95 + (i % 4) * 0.24) * grow * fade + 0.001); D.updateMatrix(); this.puffs.setMatrixAt(n++, D.matrix)
    }
    this.flush(this.puffs, n)
    this.baits.forEach((m, i) => { const b = s.baits[i]; m.visible = !!b && !(b.eaten && b.t > 3); if (b) { m.geometry = s.side === 'chor' ? this.samosa : this.peel; m.position.set(b.x, b.y, b.z); m.rotation.y = b.landed ? 0 : t * 12; m.rotation.x = b.landed ? 0 : t * 9 } })
    n = 0
    if (s.side === 'police' && !s.auto) for (const p of s.prints) { const f = clamp(1 - p.t / 15, 0, 1); D.position.set(p.x + Math.cos(p.yaw) * (n % 2 ? 0.14 : -0.14), p.y + 0.05, p.z - Math.sin(p.yaw) * (n % 2 ? 0.14 : -0.14)); D.rotation.set(0, p.yaw, 0); D.scale.setScalar(0.55 + f * 0.75); D.updateMatrix(); this.prints.setMatrixAt(n, D.matrix); this.prints.setColorAt(n, C.setRGB(f, f, f)); n++ }
    this.flush(this.prints, n)
    // Pigeons
    n = 0
    s.flocks.forEach((f, fi) => { if (Math.hypot(f.x - focus.x, f.z - focus.z) > 60) return; for (let i = 0; i < 8; i++) { const a = i * 0.785 + fi, fly = f.t > 0 ? 9 - f.t : 0, back = f.t > 0 && f.t < 2 ? f.t / 2 : 1, up = fly > 0 ? Math.min(1, fly * 0.9) * back : 0, rr = 0.7 + (i % 3) * 0.55 + up * (4 + i * 0.5); D.position.set(f.x + Math.sin(a + fly * 0.7) * rr, f.y + up * (7 + (i % 4)), f.z + Math.cos(a + fly * 0.7) * rr); D.rotation.set(up ? -0.3 : Math.max(0, Math.sin(t * 5 + i * 2)) * 0.5, a + fly * 0.7 + 1.6, up ? Math.sin(t * 34 + i) * 0.6 : 0); D.scale.setScalar(1.25); D.updateMatrix(); this.pigeons.setMatrixAt(n++, D.matrix) } })
    this.flush(this.pigeons, n)
    // Traffic
    s.vehicles.forEach((v, i) => { const m = this.vehicles[i], x = lerp(v.ps, v.s, alpha); m.visible = x > -60; m.position.set(x, Math.abs(Math.sin(t * 17 + i)) * 0.025 * Math.min(1, v.speed), v.lane); m.rotation.set(0, (v.dir * Math.PI) / 2 + (v.oneShot ? Math.sin(t * 9) * 0.13 : 0), v.oneShot ? Math.sin(t * 9) * 0.06 : 0) })
    this.jam.forEach((m, i) => { const b = s.jam[i]; m.visible = !!b; if (b) { m.position.set((b.x0 + b.x1) / 2, Math.abs(Math.sin(t * 20 + i)) * 0.03, (b.z0 + b.z1) / 2); m.rotation.y = Math.PI / 2 + (i - 1) * 0.12 } })
    this.dj.visible = s.baraat.on; if (s.baraat.on) { this.dj.position.set(s.baraat.x, 0, s.baraat.z - 5); this.dj.scale.setScalar(1 + Math.max(0, Math.sin(t * 9.5)) * 0.05); if (Math.random() < dt * 9) this.burst(s.baraat.x + (Math.random() - 0.5) * 5, 3.4, s.baraat.z + (Math.random() - 0.5) * 6, ['#ff5fa2', '#ffd23f', '#6ff0ff', '#ff8a2b'][Math.floor(Math.random() * 4)], 2, 0.6) }
    // Exits
    EXITS.forEach((_, i) => { const b = this.beacons[i], bl = s.blocked[i] > 0; b.visible = s.open[i] || bl; const m = b.material as THREE.MeshBasicMaterial; m.color.set(bl ? '#ff2f55' : s.side === 'chor' ? '#4dff9a' : '#ff9a2b'); m.opacity = 0.5 + Math.sin(t * 4) * 0.16; this.barriers[i].visible = bl })
    const cl = s.clues[s.clues.length - 1]; this.clue.visible = !!cl && !s.auto; if (cl) { this.clue.position.set(cl.x, 0, cl.z); (this.clue.material as THREE.MeshBasicMaterial).opacity = 0.8 * clamp(1 - cl.t / cl.life, 0, 1) }
    this.radio.visible = s.radio.t > 0; if (this.radio.visible) { this.radio.position.set(s.radio.x, 0.15, s.radio.z); this.radio.scale.setScalar(4 + ((t * 9) % 9)); (this.radio.material as THREE.MeshBasicMaterial).opacity = 1 - ((t * 9) % 9) / 9 }
    const bl = s.ball(); this.ball.visible = !!bl; if (bl) this.ball.position.set(bl.x, bl.y, bl.z); this.stumps.position.set(s.cricket.x, 0, s.cricket.z + 6.3)
    // Particles
    n = 0
    this.partList = this.partList.filter(p => (p.t += dt) < p.life)
    for (const p of this.partList) { p.vy -= 9 * dt; p.x += p.vx * dt; p.y = Math.max(0.05, p.y + p.vy * dt); p.z += p.vz * dt; D.position.set(p.x, p.y, p.z); D.rotation.set(p.t * 9, p.t * 7, 0); D.scale.setScalar(p.s * (1 - p.t / p.life)); D.updateMatrix(); this.parts.setMatrixAt(n, D.matrix); this.parts.setColorAt(n, p.c); n++ }
    this.flush(this.parts, n)
  }
  pick: 'chor' | 'police' | null = null; solo: 'chor' | 'police' | null = null; gap = 1.35; spin = 0
  private flush(m: THREE.InstancedMesh, n: number) { m.count = n; m.visible = n > 0; if (n) { m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true } }
}
