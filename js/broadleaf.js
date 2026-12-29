// Tall broadleaf trees grown from a seed: trunk, limbs and a crown of leaf sprays, in three levels of detail.
import * as THREE from 'three';
import { rng } from './noise.js';

export const TREE_H = 13;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export class Out { constructor() { this.p = []; this.n = []; this.u = []; this.i = []; this.c = []; }
  geo() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); if (this.c.length) g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); g.computeBoundingSphere(); g.computeBoundingBox(); g.userData.shared = true; return g; } }
// a tube through the points with a radius at each of them
export function tube(o, pts, rad, seg, wrap = 1) {
  const b0 = o.p.length / 3, T = V(), X = V(1, 0, 0.01), Y = V(); let l = 0;
  pts.forEach((p, i) => { T.copy(pts[Math.min(pts.length - 1, i + 1)]).sub(pts[Math.max(0, i - 1)]).normalize(); Y.crossVectors(T, X).normalize(); X.crossVectors(Y, T).normalize(); if (i) l += p.distanceTo(pts[i - 1]);
    for (let j = 0; j <= seg; j++) { const a = j / seg * 6.28319, c = Math.cos(a), s = Math.sin(a), nx = X.x * c + Y.x * s, ny = X.y * c + Y.y * s, nz = X.z * c + Y.z * s; o.p.push(p.x + nx * rad[i], p.y + ny * rad[i], p.z + nz * rad[i]); o.n.push(nx, ny, nz); o.u.push(j / seg * wrap, l / 1.7); } });
  for (let i = 0; i < pts.length - 1; i++) for (let j = 0; j < seg; j++) { const a = b0 + i * (seg + 1) + j, b = a + seg + 1; o.i.push(a, a + 1, b, b, a + 1, b + 1); }
}
// one spray of leaves: grows from `at` along y, faces n, a little folded and hanging at the tip
function spray(o, at, y, n, size, kind, cols, rows, flip, tone) {
  const x = V().crossVectors(y, n).normalize(), z = V().crossVectors(x, y).normalize(), b0 = o.p.length / 3, u0 = (kind % 2) / 2, v0 = 1 - ((kind >> 1) + 1) / 2, q = V(), m = V();
  for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) { const s = c / cols * 2 - 1, t = r / rows; q.copy(at).addScaledVector(x, s * 0.5 * size).addScaledVector(y, t * size).addScaledVector(z, size * ((cols > 1 ? 0.13 * (1 - s * s) : 0) - (rows > 1 ? 0.16 * t * t : 0))); q.y -= rows > 1 ? 0.07 * t * t * size : 0; o.p.push(q.x, q.y, q.z); { const k = tone * (0.62 + 0.42 * t); o.c.push(k * (0.94 + 0.12 * t), k, k * (1.06 - 0.12 * t)); } m.copy(z).addScaledVector(x, s * 0.35).addScaledVector(y, 0.15 + t * 0.3).normalize(); o.n.push(m.x, m.y, m.z); o.u.push(u0 + (flip ? 1 - c / cols : c / cols) / 2, v0 + (0.002 + t * 0.996) / 2); }
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const a = b0 + r * (cols + 1) + c, b = a + cols + 1; o.i.push(a, a + 1, b + 1, a, b + 1, b); }
}
/** seed: which tree; lod 0 near .. 2 far. Returns [wood, leaves] */
export function broadleaf(seed, lod) {
  const H = TREE_H; 
  const R = rng(101 + seed * 37), wood = new Out(), leaf = new Out(), lean = 0.35 + R() * 0.7, az0 = R() * 6.28, wob = 0.25 + R() * 0.2, trunk = (t) => V(Math.cos(az0) * lean * t * t + Math.sin(t * 5 + seed) * wob * t * (1.2 - t), t * H * 0.93, Math.sin(az0) * lean * t * t + Math.cos(t * 4.2 + seed * 2) * wob * t * (1.2 - t));
  const N = [13, 7, 4][lod], S = [10, 6, 4][lod], tp = [], tr = []; for (let i = 0; i <= N; i++) { const t = i / N; tp.push(trunk(t)); tr.push(0.2 * Math.pow(1 - t, 0.75) + 0.018 + 0.16 * Math.pow(Math.max(0, 1 - t / 0.07), 2)); } tp[0].y = -0.12; tube(wood, tp, tr, S, 2);
  const cy = H * 0.63, rx = 4.0 + R() * 0.6, ry = H * 0.37, out = (p, k) => { const c = trunk(Math.min(1, p.y / H)); return ((p.x - c.x) ** 2 + (p.z - c.z) ** 2) / (rx * rx) + ((p.y - cy) / ry) ** 2 > k * k; }, up = V(0, 1, 0);
  const anchors = [], nL = 15, k1 = R() * 6.28; // [point, direction, weight]
  for (let i = 0; i < nL; i++) {
    const f = (i + R() * 0.5) / nL, t = 0.28 + 0.64 * f, b = trunk(t), az = k1 + i * 2.39996 + (R() - 0.5) * 0.6, pitch = 0.22 + f * 0.95 + (R() - 0.5) * 0.25, d = V(Math.cos(az) * Math.cos(pitch), Math.sin(pitch), Math.sin(az) * Math.cos(pitch)), env = 0.82 + R() * 0.26; let L = 0.7; while (L < 6 && !out(V().copy(b).addScaledVector(d, L), env)) L += 0.12;
    const bend = (R() - 0.35) * 0.22 * L, side = V().crossVectors(d, up).normalize(), sw = (R() - 0.5) * 0.3 * L, at = (s) => V().copy(b).addScaledVector(d, L * s).addScaledVector(up, bend * s * s).addScaledVector(side, sw * Math.sin(s * 2.6)), r0 = 0.045 + 0.018 * L * (1 - f * 0.4);
    if (lod < 2 || L > 2.4) { const n = lod ? 2 : 5, p = [], r = []; for (let k = 0; k <= n; k++) { const s = k / n * (lod ? 0.9 : 1); p.push(at(s)); r.push(r0 * (1 - 0.86 * s)); } tube(wood, p, r, lod ? (lod > 1 ? 3 : 4) : 5); }
    const dir = (s) => at(Math.min(1, s + 0.05)).sub(at(s - 0.05)).normalize();
    for (const s of [0.42, 0.7, 0.95]) anchors.push([at(s), dir(s), s]);
    for (const s of [0.34, 0.52, 0.72]) for (const g of [-1, 1]) { const q = at(s), dd = dir(s), a = (0.7 + R() * 0.35) * g, l = L * (0.52 - s * 0.32) * (0.8 + R() * 0.4), e = V().copy(dd).multiplyScalar(Math.cos(a)).addScaledVector(side, Math.sin(a)).addScaledVector(up, (R() - 0.3) * 0.55).normalize(), end = V().copy(q).addScaledVector(e, l); if (!lod) tube(wood, [q, V().copy(q).addScaledVector(e, l * 0.5).addScaledVector(up, 0.04 * l), end], [r0 * 0.42, r0 * 0.25, 0.008], 3); anchors.push([V().copy(q).addScaledVector(e, l * 0.55), e, 0.6], [end, e, 0.95]); }
  }
  for (let i = 0; i < 9; i++) { const t = 0.8 + 0.2 * i / 8, a = i * 2.4, d = V(Math.cos(a) * 0.7, 0.8, Math.sin(a) * 0.7).normalize(); anchors.push([trunk(t).addScaledVector(d, 0.4), d, 0.9]); }
  // sprays: every anchor near, fewer and larger ones further off
  const keep = [1, 0.62, 0.3][lod], big = [1, 1.2, 1.62][lod]; let acc = 0; const rnd = () => V(R() - 0.5, R() - 0.5, R() - 0.5).multiplyScalar(2);
  for (const [p, d, w] of anchors) {
    const r1 = rnd(), r2 = rnd(), sz = R(), kd = Math.floor(R() * 4), fl = R() < 0.5; acc += keep; if (acc < 1) continue; acc -= 1;
    const c = trunk(Math.min(1, p.y / H)), ra = V(p.x - c.x, (p.y - cy) * 0.6, p.z - c.z).normalize(), y = V().copy(d).multiplyScalar(0.75).addScaledVector(ra, 0.45).addScaledVector(up, 0.12).addScaledVector(r1, 0.42).normalize(), n = V().copy(up).multiplyScalar(0.62).addScaledVector(ra, 0.55).addScaledVector(r2, 0.6); n.addScaledVector(y, -n.dot(y)).normalize(); const size = (1.55 + sz * 0.6) * big * (w > 0.8 ? 0.94 : 1.08);
    spray(leaf, V().copy(p).addScaledVector(y, -size * 0.42), y, n, size, w > 0.8 && sz < 0.35 ? 3 : kd, lod < 2 ? 2 : 1, lod === 0 ? 2 : 1, fl, 0.78 + 0.44 * r2.x * r2.x + 0.12 * r1.y);
  }
  return [wood.geo(), leaf.geo()];
}
