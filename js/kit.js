// A box of building bricks for things made of many small parts.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
/** many small parts, sorted by what they are made of; the colour sits in the vertices, so each sort is one mesh */
export class Kit {
  constructor() { this.l = {}; this.c = new THREE.Color(); }
  put(k, col, g) { if (g.index) g = g.toNonIndexed(); const L = this.l[k] ||= { p: [], n: [], c: [] }, c = this.c.set(col), a = g.attributes.position.array, b = g.attributes.normal.array, s = k === 'light' ? 2.6 : 1; for (let i = 0; i < a.length; i++) { L.p.push(a[i]); L.n.push(b[i]); } for (let i = 0; i < a.length; i += 3) L.c.push(c.r * s, c.g * s, c.b * s); }
  box(k, col, w, h, d, x, y, z, yaw = 0, o = {}) { const g = o.r ? new RoundedBoxGeometry(w, h, d, 2, o.r) : new THREE.BoxGeometry(w, h, d); if (o.rx) g.rotateX(o.rx); if (o.rz) g.rotateZ(o.rz); if (yaw) g.rotateY(yaw); this.put(k, col, g.translate(x, y, z)); }
  cyl(k, col, r0, r1, h, x, y, z, n = 14) { this.put(k, col, new THREE.CylinderGeometry(r1, r0, h, n).translate(x, y + h / 2, z)); }
  rod(k, col, a, b, r, n = 8) { const A = V(...a), B = V(...b), L = A.distanceTo(B), g = new THREE.CylinderGeometry(r, r, L, n); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, B.clone().sub(A).normalize())); this.put(k, col, g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2)); }
  /** takes over the parts of another kit, turned and moved */
  add(o, x, y, z, yaw = 0) { const c = Math.cos(yaw), s = Math.sin(yaw); for (const [k, S] of Object.entries(o.l)) { const L = this.l[k] ||= { p: [], n: [], c: [] }, p = S.p, n = S.n; for (let i = 0; i < p.length; i += 3) { L.p.push(x + p[i] * c + p[i + 2] * s, y + p[i + 1], z - p[i] * s + p[i + 2] * c); L.n.push(n[i] * c + n[i + 2] * s, n[i + 1], n[i + 2] * c - n[i] * s); L.c.push(S.c[i], S.c[i + 1], S.c[i + 2]); } } }
  build(scene, each) {
    const M = { paint: { roughness: 0.52 }, metal: { roughness: 0.42, metalness: 0.7 }, cloth: { roughness: 0.85, side: THREE.DoubleSide }, fabric: { roughness: 0.92 }, glass: { roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.24, depthWrite: false } };
    for (const [k, L] of Object.entries(this.l)) {
      const g = new THREE.BufferGeometry(); for (const [n, a] of [['position', L.p], ['normal', L.n], ['color', L.c]]) g.setAttribute(n, new THREE.Float32BufferAttribute(a, 3)); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, k === 'light' ? new THREE.MeshBasicMaterial({ vertexColors: true }) : new THREE.MeshStandardMaterial({ vertexColors: true, ...M[k] })); m.castShadow = k !== 'glass' && k !== 'light'; m.receiveShadow = k !== 'light'; each?.(m, k); scene.add(m);
    }
  }
}
