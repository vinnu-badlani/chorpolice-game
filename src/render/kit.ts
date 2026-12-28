import * as THREE from 'three'

/** Unit primitives, shared by everything. Low segment counts: the look is chunky on purpose. */
const G = {
  box: new THREE.BoxGeometry(1, 1, 1),
  cyl: new THREE.CylinderGeometry(1, 1, 1, 10),
  cyl6: new THREE.CylinderGeometry(1, 1, 1, 6),
  cone: new THREE.ConeGeometry(1, 1, 10),
  cone4: new THREE.ConeGeometry(1, 1, 4),
  ball: new THREE.SphereGeometry(1, 11, 7),
  dot: new THREE.SphereGeometry(1, 6, 4),
  ico: new THREE.IcosahedronGeometry(1, 1),
  half: new THREE.SphereGeometry(1, 11, 4, 0, Math.PI * 2, 0, Math.PI / 2),
  cap: new THREE.CapsuleGeometry(1, 1, 3, 9),
  tor: new THREE.TorusGeometry(1, 0.28, 5, 12),
  tri: new THREE.CylinderGeometry(1, 1, 1, 3),
  flat: new THREE.CircleGeometry(1, 7, Math.PI, Math.PI),
}
export type Shape = keyof typeof G
const M = new THREE.Matrix4(), T = new THREE.Matrix4(), N3 = new THREE.Matrix3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color()

/**
 * Collects thousands of tinted primitives into one vertex-coloured buffer, so a whole
 * street block or a whole character is a single draw call.
 */
export class Kit {
  pos: number[] = []; nor: number[] = []; col: number[] = []; idx: number[] = []; skin: number[] = []
  /** Bone slot for the next shapes; -1 for static geometry. */
  bone = 0
  private stack = [new THREE.Matrix4()]
  get empty() { return this.idx.length === 0 }
  push(x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, s = 1) {
    T.compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), S.set(s, s, s))
    this.stack.push(this.stack[this.stack.length - 1].clone().multiply(T))
    return this
  }
  pop() { this.stack.pop(); return this }
  /** Local space: centre, scale, colour, rotation. */
  put(shape: Shape, x: number, y: number, z: number, sx: number, sy: number, sz: number, color: THREE.ColorRepresentation, rx = 0, ry = 0, rz = 0) {
    const g = G[shape], p = g.attributes.position, nn = g.attributes.normal, base = this.pos.length / 3
    T.compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), S.set(sx, sy, sz))
    M.multiplyMatrices(this.stack[this.stack.length - 1], T)
    N3.getNormalMatrix(M); C.set(color)
    for (let i = 0; i < p.count; i++) {
      V.fromBufferAttribute(p, i).applyMatrix4(M); this.pos.push(V.x, V.y, V.z)
      V.fromBufferAttribute(nn, i).applyMatrix3(N3).normalize(); this.nor.push(V.x, V.y, V.z)
      this.col.push(C.r, C.g, C.b); if (this.bone >= 0) this.skin.push(this.bone)
    }
    const ix = g.index, n = ix ? ix.count : p.count
    for (let i = 0; i < n; i++) this.idx.push(base + (ix ? ix.getX(i) : i))
    return this
  }
  /** Box standing on y. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, c: THREE.ColorRepresentation, ry = 0, rx = 0, rz = 0) { return this.put('box', x, y + h / 2, z, w, h, d, c, rx, ry, rz) }
  cyl(x: number, y: number, z: number, r: number, h: number, c: THREE.ColorRepresentation, rx = 0, rz = 0) { return this.put(r < 0.12 ? 'cyl6' : 'cyl', x, y + h / 2, z, r, h, r, c, rx, 0, rz) }
  /** Sphere. Small ones drop to a cheaper mesh: nobody counts the sides of a fairy light. */
  ball(x: number, y: number, z: number, r: number, c: THREE.ColorRepresentation, sy = 1, sz = 1) { return this.put(r < 0.13 ? 'dot' : 'ball', x, y, z, r, r * sy, r * sz, c) }
  /** Thin beam between two points. */
  beam(a: [number, number, number], b: [number, number, number], r: number, c: THREE.ColorRepresentation) {
    const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), l = d.length()
    const e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), 'YXZ')
    return this.put('cyl6', (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, r, l, r, c, e.x, e.y, e.z)
  }
  geometry(skinned = false) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3))
    if (skinned) {
      const n = this.skin.length, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4)
      for (let i = 0; i < n; i++) { si[i * 4] = this.skin[i]; sw[i * 4] = 1 }
      g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4))
    }
    g.setIndex(this.idx); g.computeBoundingSphere()
    return g
  }
}
