/** Weather, night lighting, park grass, the new parkour fixtures and the stealth markers. */
import * as THREE from 'three'
import { BARS, CLIMBS, PROPS, ROOF_H } from '../game/map'
import { Rng, TAU } from '../game/math'
import type { Env } from '../game/types'
import { Kit } from './kit'
import { glowTexture } from './textures'

const add = (o: THREE.MeshBasicMaterialParameters) => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, ...o })
const RAIN = 1600

export class Atmosphere {
  readonly group = new THREE.Group()
  private lamps = new THREE.Group()
  private rain: THREE.LineSegments
  private splashes: THREE.InstancedMesh
  private rainMat: THREE.ShaderMaterial
  private grassTime = { value: 0 }
  private known: THREE.Mesh; private noise: THREE.Mesh

  constructor(low: boolean, solid: THREE.Material) {
    const g = this.group, D = new THREE.Object3D(), r = new Rng(5)

    // Pipes strung across gullies, with washing on them, and the drainpipes up to roofs.
    const k = new Kit()
    k.bone = -1
    for (const b of BARS) {
      const z = (b.z0 + b.z1) / 2
      k.beam([b.x0, 1.17, z], [b.x1, 1.17, z], 0.11, '#ffd23f')
      for (let x = b.x0 + 0.35; x < b.x1; x += 0.7) k.beam([x, 1.17, z], [x + 0.18, 1.17, z], 0.12, '#1a1020')
      for (let x = b.x0 + 0.5, i = 0; x < b.x1 - 0.3; x += 0.95, i++) k.box(x, 1.24, z, 0.5, 0.26, 0.05, ['#ff3d7f', '#24c1b0', '#ffffff', '#7a4bd6'][i % 4])
      for (const x of [b.x0 + 0.08, b.x1 - 0.08]) k.box(x, 0, z, 0.14, 1.5, 0.14, '#5a4a5a')
    }
    for (const c of CLIMBS) {
      const out = Math.sign(c.x - c.tx), x = c.x - out * 0.4
      for (const s of [-0.18, 0.18]) k.beam([x, 0, c.z + s], [x, ROOF_H + 0.2, c.z + s], 0.05, '#ffc81f')
      for (let y = 0.35; y < ROOF_H; y += 0.42) k.beam([x, y, c.z - 0.18], [x, y, c.z + 0.18], 0.035, '#ffc81f')
    }
    const fix = new THREE.Mesh(k.geometry(), solid)
    fix.castShadow = fix.receiveShadow = true
    g.add(fix)

    // Grass tufts that lean with the wind.
    const blade = new THREE.ConeGeometry(0.05, 0.34, 3).translate(0, 0.17, 0)
    const gm = new THREE.MeshLambertMaterial({ color: '#7ab84e' })
    gm.onBeforeCompile = s => {
      s.uniforms.uT = this.grassTime
      s.vertexShader = 'uniform float uT;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvec4 wp = instanceMatrix * vec4(0.0,0.0,0.0,1.0); transformed.x += sin(uT * 2.1 + wp.x * 0.7 + wp.z * 0.45) * position.y * position.y * 1.3;')
    }
    const n = low ? 600 : 2400, grass = new THREE.InstancedMesh(blade, gm, n)
    for (let i = 0; i < n; i++) {
      D.position.set(r.range(75.5, 119.5), 0, r.range(10.5, 34.5)); D.rotation.set(r.range(-0.2, 0.2), r.range(0, TAU), r.range(-0.2, 0.2)); D.scale.setScalar(r.range(0.6, 1.3)); D.updateMatrix(); grass.setMatrixAt(i, D.matrix)
    }
    grass.computeBoundingSphere(); g.add(grass)

    // Night: a light pool under every lamp and a soft shaft of light from the bulb.
    const spots = PROPS.filter(p => p.type === 'lamp' || p.type === 'pole')
    const pool = new THREE.InstancedMesh(new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2), add({ map: glowTexture(), color: '#ffc870', opacity: 0.62 }), spots.length)
    const shaft = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { c: { value: new THREE.Color('#ffc870') } },
      vertexShader: 'varying float h; varying vec3 n; varying vec3 v; void main(){ h = uv.y; vec4 p = modelViewMatrix * instanceMatrix * vec4(position,1.0); v = -p.xyz; n = normalMatrix * mat3(instanceMatrix) * normal; gl_Position = projectionMatrix * p; }',
      fragmentShader: 'uniform vec3 c; varying float h; varying vec3 n; varying vec3 v; void main(){ float f = abs(dot(normalize(n), normalize(v))); gl_FragColor = vec4(c, pow(f, 2.0) * h * h * 0.2); }',
    })
    const cone = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 2.4, 4.7, 20, 1, true).translate(0, 2.35, 0), shaft, spots.length)
    spots.forEach((p, i) => { D.rotation.set(0, 0, 0); D.scale.setScalar(1); D.position.set(p.x, 0.06, p.z); D.updateMatrix(); pool.setMatrixAt(i, D.matrix); D.position.y = 0; D.updateMatrix(); cone.setMatrixAt(i, D.matrix) })
    pool.computeBoundingSphere(); cone.computeBoundingSphere(); this.lamps.add(pool, cone); g.add(this.lamps)

    // Monsoon: streaks that fall in a box around the player, wrapped on the GPU.
    const pos = new Float32Array(RAIN * 6), tip = new Float32Array(RAIN * 2)
    for (let i = 0; i < RAIN; i++) {
      const x = r.range(-22, 22), y = r.range(0, 18), z = r.range(-22, 22)
      pos.set([x, y, z, x, y, z], i * 6); tip[i * 2 + 1] = 1
    }
    const rg = new THREE.BufferGeometry()
    rg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); rg.setAttribute('tip', new THREE.BufferAttribute(tip, 1))
    if (low) rg.setDrawRange(0, RAIN)
    this.rainMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, o: { value: new THREE.Vector3() } },
      vertexShader: 'attribute float tip; uniform float t; uniform vec3 o; varying float a; void main(){ vec3 p = position; p.x = mod(p.x - o.x + 22.0, 44.0) - 22.0 + o.x; p.z = mod(p.z - o.z + 22.0, 44.0) - 22.0 + o.z; p.y = mod(p.y - t * 24.0, 18.0) + tip * 0.65; p.x += tip * 0.07; a = tip; gl_Position = projectionMatrix * viewMatrix * vec4(p,1.0); }',
      fragmentShader: 'varying float a; void main(){ gl_FragColor = vec4(0.72,0.8,1.0, 0.08 + a * 0.34); }',
    })
    this.rain = new THREE.LineSegments(rg, this.rainMat); this.rain.frustumCulled = false; g.add(this.rain)
    this.splashes = new THREE.InstancedMesh(new THREE.RingGeometry(0.7, 1, 10).rotateX(-Math.PI / 2), add({ color: '#8fa8d8', opacity: 0.5 }), 90)
    this.splashes.frustumCulled = false; g.add(this.splashes)

    // "They think you are here" and "this far you can be heard".
    const ring = (inner: number, color: string) => { const m = new THREE.Mesh(new THREE.RingGeometry(inner, 1, 56).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 })); m.visible = false; g.add(m); return m }
    this.known = ring(0.955, '#ff9a2b'); this.noise = ring(0.975, '#ffffff')
  }

  setEnv(env: Env) {
    this.lamps.visible = env !== 'shaam'
    this.rain.visible = this.splashes.visible = env === 'barsaat'
  }
  /** Search area around a last-known position. Pass null to hide. */
  setKnown(p: { x: number; y: number; z: number } | null, radius: number, t: number) {
    this.known.visible = !!p
    if (!p) return
    this.known.position.set(p.x, p.y + 0.09, p.z); this.known.scale.setScalar(radius)
    ;(this.known.material as THREE.MeshBasicMaterial).opacity = 0.55 + Math.sin(t * 5) * 0.2
  }
  setNoise(p: THREE.Vector3Like | null, radius: number) {
    this.noise.visible = !!p && radius > 1.5
    if (!p) return
    this.noise.position.set(p.x, p.y + 0.07, p.z)
    this.noise.scale.setScalar(this.noise.scale.x + (radius - this.noise.scale.x) * 0.15)
    ;(this.noise.material as THREE.MeshBasicMaterial).opacity = Math.min(0.3, radius / 40)
  }
  update(t: number, focus: THREE.Vector3, power: number) {
    this.grassTime.value = t
    this.lamps.visible = this.lamps.visible && power < 0.5
    this.rainMat.uniforms.t.value = t; this.rainMat.uniforms.o.value.copy(focus)
    if (!this.rain.visible) return
    const D = new THREE.Object3D()
    for (let i = 0; i < 90; i++) {
      const life = (t * 2.6 + i * 0.137) % 1, gen = Math.floor(t * 2.6 + i * 0.137), h = Math.sin(i * 91.7 + gen * 47.3) * 43758.5, j = Math.sin(i * 33.1 + gen * 17.9) * 24634.6
      D.position.set(focus.x + (h - Math.floor(h) - 0.5) * 26, 0.05, focus.z + (j - Math.floor(j) - 0.5) * 26); D.scale.setScalar(0.03 + life * 0.22 * (1 - life * 0.6)); D.updateMatrix(); this.splashes.setMatrixAt(i, D.matrix)
    }
    this.splashes.instanceMatrix.needsUpdate = true
  }
}
