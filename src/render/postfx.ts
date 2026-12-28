/**
 * One small post pipeline instead of an EffectComposer chain: the scene goes to an HDR
 * target once, then ambient occlusion (from depth), bloom and a single composite shader
 * that does tone mapping, grading, vignette, speed blur and depth of field.
 */
import * as THREE from 'three'

export type Tier = 'low' | 'medium' | 'high' | 'ultra'
/** Per-frame look, driven by the engine. */
export const look = { speed: 0, danger: 0, cine: 0, hidden: 0, flash: 0, night: 0, rain: 0, focusDist: 7 }

const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'
const shader = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>, extra: THREE.ShaderMaterialParameters = {}) =>
  new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, ...extra })
const u = <T>(value: T) => ({ value })

const DOWN = `varying vec2 vUv; uniform sampler2D tMap; uniform vec2 texel; uniform float threshold;
void main(){
  vec3 c = (texture2D(tMap, vUv + texel * vec2(-1.0,-1.0)).rgb + texture2D(tMap, vUv + texel * vec2(1.0,-1.0)).rgb
          + texture2D(tMap, vUv + texel * vec2(-1.0, 1.0)).rgb + texture2D(tMap, vUv + texel * vec2(1.0, 1.0)).rgb) * 0.25;
  if (threshold > 0.0) { float l = max(c.r, max(c.g, c.b)); c *= max(0.0, l - threshold) / max(l, 1e-4); }
  gl_FragColor = vec4(min(c, vec3(8.0)), 1.0);
}`
const UP = `varying vec2 vUv; uniform sampler2D tMap; uniform vec2 texel;
void main(){
  vec3 c = texture2D(tMap, vUv).rgb * 4.0;
  c += (texture2D(tMap, vUv + vec2(texel.x, 0.0)).rgb + texture2D(tMap, vUv - vec2(texel.x, 0.0)).rgb + texture2D(tMap, vUv + vec2(0.0, texel.y)).rgb + texture2D(tMap, vUv - vec2(0.0, texel.y)).rgb) * 2.0;
  c += texture2D(tMap, vUv + texel).rgb + texture2D(tMap, vUv - texel).rgb + texture2D(tMap, vUv + vec2(texel.x, -texel.y)).rgb + texture2D(tMap, vUv + vec2(-texel.x, texel.y)).rgb;
  gl_FragColor = vec4(c / 16.0, 1.0);
}`
const AO = `varying vec2 vUv; uniform sampler2D tDepth; uniform mat4 invProj; uniform float projScale; uniform float aspect; uniform vec2 res;
// Snap to full-resolution texel centres: sampling on a corner made flat ground band at half size.
vec3 view(vec2 p){ p = (floor(p * res) + 0.5) / res; float d = texture2D(tDepth, p).x; vec4 v = invProj * vec4(p * 2.0 - 1.0, d * 2.0 - 1.0, 1.0); return v.xyz / v.w; }
void main(){
  vec3 P = view(vUv);
  if (-P.z > 70.0) { gl_FragColor = vec4(1.0); return; }
  vec3 N = normalize(cross(dFdx(P), dFdy(P)));
  float rad = clamp(0.75 * projScale / -P.z, 0.004, 0.09);
  float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
  float occ = 0.0;
  for (int i = 0; i < 12; i++) {
    float f = (float(i) + noise) / 12.0, a = float(i) * 2.39996 + noise * 6.2831;
    vec3 v = view(vUv + vec2(cos(a) / aspect, sin(a)) * rad * sqrt(f)) - P;
    float d2 = dot(v, v);
    occ += max(0.0, dot(N, v) - 0.03) / (d2 + 0.05) * max(0.0, 1.0 - d2 / 1.6);
  }
  float fade = 1.0 - smoothstep(40.0, 70.0, -P.z);
  gl_FragColor = vec4(vec3(clamp(1.0 - occ / 12.0 * 1.5 * fade, 0.25, 1.0)), 1.0);
}`
const FINAL = `varying vec2 vUv;
uniform sampler2D tColor, tHalf, tBloom, tAO, tDepth;
uniform vec2 aoTexel; uniform float useAO, exposure, bloom, speed, danger, cine, hidden, flash, night, rain, focusDist, time, near, far, aspect;
vec3 RRT(vec3 v){ vec3 a = v * (v + 0.0245786) - 0.000090537; vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081; return a / b; }
vec3 aces(vec3 c){
  const mat3 I = mat3(0.59719,0.07600,0.02840, 0.35458,0.90834,0.13383, 0.04823,0.01566,0.83777);
  const mat3 O = mat3(1.60475,-0.10208,-0.00327, -0.53108,1.10813,-0.07276, -0.07367,-0.00605,1.07602);
  return clamp(O * RRT(I * (c * exposure / 0.6)), 0.0, 1.0);
}
float hash(float n){ return fract(sin(n * 127.1) * 43758.5453); }
void main(){
  vec2 c = vUv - 0.5;
  float edge = smoothstep(0.12, 0.62, length(c));
  vec3 col = texture2D(tColor, vUv).rgb;
  // Radial motion blur: only at the edges, so the runner stays sharp.
  if (speed > 0.01) {
    for (int i = 1; i < 6; i++) col += texture2D(tColor, vUv - c * float(i) * 0.011 * speed * edge).rgb;
    col /= 6.0;
  }
  if (cine > 0.01) {
    float d = texture2D(tDepth, vUv).x, z = near * far / (far - d * (far - near));
    float coc = clamp(abs(z - focusDist) / (focusDist * 1.2) - 0.15, 0.0, 1.0) * cine;
    if (coc > 0.01) {
      vec3 b = vec3(0.0);
      for (int i = 0; i < 8; i++) { float a = float(i) * 2.39996; b += texture2D(tHalf, vUv + vec2(cos(a) / aspect, sin(a)) * 0.009 * sqrt(float(i) + 0.5) / 2.0 * coc).rgb; }
      col = mix(col, b / 8.0, coc);
    }
  }
  if (useAO > 0.5) {
    float ao = (texture2D(tAO, vUv + aoTexel * vec2(-0.7,-0.7)).r + texture2D(tAO, vUv + aoTexel * vec2(0.7,-0.7)).r + texture2D(tAO, vUv + aoTexel * vec2(-0.7,0.7)).r + texture2D(tAO, vUv + aoTexel * vec2(0.7,0.7)).r) * 0.25;
    col *= mix(ao, 1.0, clamp((max(col.r, max(col.g, col.b)) - 1.0), 0.0, 1.0));
  }
  col += texture2D(tBloom, vUv).rgb * bloom;
  col = aces(col);
  // Grade: warm highlights, cool shadows; bluer and harder at night or in the rain.
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(l), col, 1.1 - 0.22 * rain - 0.55 * hidden);
  col += mix(vec3(-0.012, -0.004, 0.022), vec3(0.022, 0.008, -0.016), smoothstep(0.1, 0.75, l));
  col = mix(col, col * col * (3.0 - 2.0 * col), 0.22 + 0.1 * night);
  col = pow(max(col, 0.0), vec3(1.0 / 2.2));
  // Speed lines.
  if (speed > 0.05) {
    float a = atan(c.y, c.x * aspect), k = floor(a * 60.0 / 6.2831);
    float on = step(0.82, hash(k + floor(time * 14.0) * 7.0));
    col += on * smoothstep(0.34, 0.75, length(c)) * speed * 0.2;
  }
  float r = length(c * vec2(1.05, 1.0));
  col *= 1.0 - smoothstep(0.38, 0.9, r) * (0.34 + 0.4 * hidden + 0.15 * night);
  col = mix(col, vec3(0.95, 0.08, 0.22), smoothstep(0.3, 0.8, r) * danger * (0.3 + 0.12 * sin(time * 9.0)));
  col = mix(col, vec3(0.85, 0.9, 1.0), flash * 0.55);
  col += (fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
  gl_FragColor = vec4(col, 1.0);
}`

export class PostFX {
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2))
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private scene: THREE.WebGLRenderTarget
  private mips: THREE.WebGLRenderTarget[] = []
  private ao: THREE.WebGLRenderTarget | null
  private down = shader(DOWN, { tMap: u<THREE.Texture | null>(null), texel: u(new THREE.Vector2()), threshold: u(0) })
  private up = shader(UP, { tMap: u<THREE.Texture | null>(null), texel: u(new THREE.Vector2()) }, { blending: THREE.AdditiveBlending, transparent: true })
  private aoMat = shader(AO, { tDepth: u<THREE.Texture | null>(null), invProj: u(new THREE.Matrix4()), projScale: u(1), aspect: u(1), res: u(new THREE.Vector2()) })
  private final: THREE.ShaderMaterial
  private size = new THREE.Vector2()
  private t = 0
  private tier: Exclude<Tier, 'low'>

  constructor(tier: Exclude<Tier, 'low'>) {
    this.tier = tier
    const opts = { type: THREE.HalfFloatType, depthBuffer: false }
    this.scene = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: tier === 'medium' ? 2 : 4 })
    this.scene.depthTexture = new THREE.DepthTexture(4, 4)
    for (let i = 0; i < 5; i++) this.mips.push(new THREE.WebGLRenderTarget(4, 4, opts))
    this.ao = tier === 'medium' ? null : new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false })
    this.final = shader(FINAL, {
      tColor: u(this.scene.texture), tHalf: u(this.mips[0].texture), tBloom: u(this.mips[1].texture), tAO: u(this.ao?.texture ?? null), tDepth: u(this.scene.depthTexture),
      aoTexel: u(new THREE.Vector2()), useAO: u(this.ao ? 1 : 0), exposure: u(1.12), bloom: u(0.5), speed: u(0), danger: u(0), cine: u(0), hidden: u(0), flash: u(0), night: u(0), rain: u(0), focusDist: u(7), time: u(0), near: u(0.15), far: u(420), aspect: u(1),
    })
    this.quad.frustumCulled = false
  }

  private resize(w: number, h: number) {
    this.size.set(w, h)
    this.scene.setSize(w, h)
    this.mips.forEach((m, i) => m.setSize(Math.max(1, w >> (i + 1)), Math.max(1, h >> (i + 1))))
    const k = this.tier === 'ultra' ? 1 : 2
    this.ao?.setSize(Math.max(1, Math.floor(w / k)), Math.max(1, Math.floor(h / k)))
    if (this.ao) this.final.uniforms.aoTexel.value.set(1 / this.ao.width, 1 / this.ao.height)
  }
  private pass(gl: THREE.WebGLRenderer, mat: THREE.ShaderMaterial, to: THREE.WebGLRenderTarget | null) {
    this.quad.material = mat
    gl.setRenderTarget(to)
    gl.render(this.quad, this.cam)
  }

  render(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, dt: number) {
    const s = gl.getDrawingBufferSize(new THREE.Vector2())
    if (!s.equals(this.size)) this.resize(s.x, s.y)
    gl.setRenderTarget(this.scene)
    gl.render(scene, camera)
    const auto = gl.autoClear
    gl.autoClear = false
    let src = this.scene
    for (let i = 0; i < this.mips.length; i++) {
      this.down.uniforms.tMap.value = src.texture
      this.down.uniforms.texel.value.set(0.5 / src.width, 0.5 / src.height)
      this.down.uniforms.threshold.value = i === 1 ? 1.05 - 0.35 * look.night : 0
      this.pass(gl, this.down, this.mips[i])
      src = this.mips[i]
    }
    for (let i = this.mips.length - 1; i > 1; i--) {
      this.up.uniforms.tMap.value = this.mips[i].texture
      this.up.uniforms.texel.value.set(1 / this.mips[i].width, 1 / this.mips[i].height)
      this.pass(gl, this.up, this.mips[i - 1])
    }
    if (this.ao) {
      const a = this.aoMat.uniforms
      a.res.value.set(this.scene.width, this.scene.height); a.tDepth.value = this.scene.depthTexture; a.invProj.value.copy(camera.projectionMatrixInverse); a.projScale.value = camera.projectionMatrix.elements[5] * 0.5; a.aspect.value = camera.aspect
      this.pass(gl, this.aoMat, this.ao)
    }
    const f = this.final.uniforms
    this.t += dt
    f.time.value = this.t; f.aspect.value = camera.aspect; f.near.value = camera.near; f.far.value = camera.far
    f.speed.value = look.speed; f.danger.value = look.danger; f.cine.value = look.cine; f.hidden.value = look.hidden; f.flash.value = look.flash; f.night.value = look.night; f.rain.value = look.rain; f.focusDist.value = look.focusDist
    f.bloom.value = 0.38 + 0.4 * look.night + 0.15 * look.rain
    this.pass(gl, this.final, null)
    gl.autoClear = auto
  }

  dispose() {
    this.scene.dispose(); this.scene.depthTexture?.dispose(); this.ao?.dispose()
    for (const m of this.mips) m.dispose()
    for (const m of [this.down, this.up, this.aoMat, this.final]) m.dispose()
    this.quad.geometry.dispose()
  }
}
