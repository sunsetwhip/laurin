// Houses of a town: walls in metres for the fronts in mats.js, one mesh for each kind of wall, and their roofs and sills in the colours of a Kit.
import * as THREE from 'three';
import { frontMaterial, HOUSES } from './mats.js';
import { Kit } from './kit.js';

export class Town {
  /** kitAt(x, z): the Kit for the small parts there; cell: walls are joined per square of that size */
  constructor(kitAt, cell = 90) { const K = kitAt ? null : new Kit(); this.own = K; this.kitAt = kitAt || (() => K); this.cell = cell; this.w = {}; this.n = 0; this.list = []; }
  /** one side of a house: from a to b as seen from outside, left to right */
  side(kind, id, face, a, b, n, low, foot, top, floors) {
    const L = this.w[`${kind}|${Math.floor((a[0] + b[0]) / 2 / this.cell)}|${Math.floor((a[1] + b[1]) / 2 / this.cell)}`] ||= { p: [], n: [], u: [], i: [] }, h = HOUSES[kind], W = Math.hypot(b[0] - a[0], b[1] - a[1]), bays = Math.max(1, Math.round(W / h.bay)), u0 = (id * 120 + face * 20) * h.bay, u1 = u0 + bays * h.bay;
    const quad = (y0, y1, v0, v1) => { const k = L.p.length / 3; L.p.push(a[0], y0, a[1], b[0], y0, b[1], b[0], y1, b[1], a[0], y1, a[1]); for (let i = 0; i < 4; i++) L.n.push(n[0], 0, n[1]); L.u.push(u0, v0, u1, v0, u1, v1, u0, v1); L.i.push(k, k + 1, k + 2, k, k + 2, k + 3); };
    if (low < foot - 0.02) quad(low, foot, low - foot, -0.001); quad(foot, top, 0.001, floors * h.fl - 0.001);
  }
  /** the end of a house under its roof, clad like the walls below it */
  gable(kind, id, face, a, b, m, n, top, r) {
    const L = this.w[`${kind}|${Math.floor((a[0] + b[0]) / 2 / this.cell)}|${Math.floor((a[1] + b[1]) / 2 / this.cell)}`], h = HOUSES[kind], W = Math.hypot(b[0] - a[0], b[1] - a[1]), u = (id * 120 + face * 20) * h.bay, k = L.p.length / 3; L.p.push(a[0], top, a[1], b[0], top, b[1], m[0], top + r, m[1]); for (let i = 0; i < 3; i++) L.n.push(n[0], 0, n[1]); L.u.push(u, -60, u + W, -60, u + W / 2, r - 60); L.i.push(k, k + 1, k + 2);
  }
  /** the four corners of a house */
  static plan(x, z, yaw, w, d) { const s = Math.sin(yaw), c = Math.cos(yaw), P = (a, b) => [x + c * a + s * b, z - s * a + c * b]; return [P(-w / 2, d / 2), P(w / 2, d / 2), P(w / 2, -d / 2), P(-w / 2, -d / 2)]; }
  /** does a plan run into a house that stands already? */
  clash(q) {
    const x = (q[0][0] + q[2][0]) / 2, z = (q[0][1] + q[2][1]) / 2, r = Math.hypot(q[0][0] - x, q[0][1] - z), apart = (A, B) => { for (let i = 0; i < 2; i++) { const nx = A[i + 1][1] - A[i][1], nz = A[i][0] - A[i + 1][0]; let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9; for (const p of A) { const d = p[0] * nx + p[1] * nz; a0 = Math.min(a0, d); a1 = Math.max(a1, d); } for (const p of B) { const d = p[0] * nx + p[1] * nz; b0 = Math.min(b0, d); b1 = Math.max(b1, d); } if (a1 <= b0 || b1 <= a0) return true; } return false; };
    return this.list.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + r && !apart(q, o.q) && !apart(o.q, q));
  }
  /** o: x, z the middle, yaw: where its front looks, w, d: width and depth, y: ground floor, low: how far down its walls go, floors, kind, roof: flat | slab | gable | shed | none, col: colour of the roof, trim */
  house(o) {
    const { x, z, yaw, w, d, y, low = y - 1, floors = 2, kind = 'hill', roof = 'flat', col = 0x8a8178, trim = 0xe6e0d4 } = o, H = HOUSES[kind], id = o.id ?? this.n; this.n++; const s = Math.sin(yaw), c = Math.cos(yaw), top = y + floors * H.fl, K = this.kitAt(x, z), P = (a, b) => [x + c * a + s * b, z - s * a + c * b];
    const q = Town.plan(x, z, yaw, w, d); this.list.push({ x, z, r: Math.hypot(w, d) / 2, q }); const n = [[s, c], [c, -s], [-s, -c], [-c, s]]; for (let i = 0; i < 4; i++) this.side(kind, id, i, q[i], q[(i + 1) % 4], n[i], low, y, top, floors);
    const box = (W, h, D, a, yy, b, cl = trim, m = 'fabric') => { const [px, pz] = P(a, b); K.box(m, cl, W, h, D, px, yy, pz, yaw); };
    const face = (l, cl) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(l.flatMap(([a, yy, b]) => { const [px, pz] = P(a, b); return [px, yy, pz]; }), 3)); g.computeVertexNormals(); K.put('cloth', cl, g); };
    if (roof === 'flat') { box(w + 0.02, 0.1, d + 0.02, 0, top - 0.02, 0, col); for (const e of [-1, 1]) { box(w + 0.16, 0.42, 0.2, 0, top + 0.19, e * (d / 2 - 0.02)); box(0.2, 0.42, d - 0.2, e * (w / 2 - 0.02), top + 0.19, 0); } }
    if (roof === 'slab') { box(w + 0.05, 0.26, d + 0.05, 0, top - 0.12, 0); box(w + 1.1, 0.2, d + 1.1, 0, top + 0.1, 0, col); }
    if (roof === 'gable') { const e = 0.35, r = o.rise ?? w * 0.32, W = w / 2 + e, D = d / 2 + e, y0 = top - r * e / (w / 2), y1 = top + r; for (const t of [0, 0.12]) { face([[-W, y0 + t, D], [0, y1 + t, D], [0, y1 + t, -D], [-W, y0 + t, D], [0, y1 + t, -D], [-W, y0 + t, -D]], col); face([[W, y0 + t, D], [W, y0 + t, -D], [0, y1 + t, -D], [W, y0 + t, D], [0, y1 + t, -D], [0, y1 + t, D]], col); } for (const b of [D, -D]) for (const a of [-1, 1]) face([[a * W, y0, b], [0, y1, b], [0, y1 + 0.12, b], [a * W, y0, b], [0, y1 + 0.12, b], [a * W, y0 + 0.12, b]], trim); if (H.foot === 'wall') { for (const [i, b] of [[0, d / 2], [2, -d / 2]]) { this.gable(kind, id, i, q[i], q[(i + 1) % 4], P(0, b), n[i], top, r - 0.02); const e2 = Math.sign(b); box(0.86, 0.86, 0.06, 0, top + r * 0.33, b + e2 * 0.02, trim); box(0.7, 0.7, 0.07, 0, top + r * 0.33, b + e2 * 0.025, 0x1b242b, 'paint'); box(0.05, 0.7, 0.08, 0, top + r * 0.33, b + e2 * 0.025); box(0.7, 0.05, 0.08, 0, top + r * 0.33, b + e2 * 0.025); } } else for (const b of [d / 2, -d / 2]) face([[-w / 2, top, b], [w / 2, top, b], [0, y1 - 0.02, b]], o.gable ?? trim); }
    if (roof === 'mansard') { // zinc: a steep slope with a window over every bay, a shallow one above it, chimneys on the walls between the houses
      const r = 3, s = 1.3, W = w / 2, D = d / 2 + 0.1, y1 = top + r, yr = y1 + 0.9, n4 = Math.max(1, Math.round(w / H.bay)), e = o.hip ? s : 0; box(w + 0.02, 0.3, d + 0.56, 0, top + 0.02, 0); box(w + 0.02, 0.16, d + 0.3, 0, top - H.fl * (floors - 1) + 0.02, 0);
      const quad4 = (p, q2, r2, t) => face([p, q2, r2, p, r2, t], col); for (const b of [1, -1]) { quad4([-W, top, b * D], [W, top, b * D], [W - e, y1, b * (D - s)], [-W + e, y1, b * (D - s)]); quad4([-W + e, y1, b * (D - s)], [W - e, y1, b * (D - s)], [W - e, yr, 0], [-W + e, yr, 0]); }
      for (const a of [1, -1]) { quad4([a * W, top, D], [a * W, top, -D], [a * (W - e), y1, -(D - s)], [a * (W - e), y1, D - s]); face([[a * (W - e), y1, D - s], [a * (W - e), y1, -(D - s)], [a * (W - e), yr, 0]], col); }
      if (!o.plain) { for (let i = 0; i < n4; i++) { const a = ((i + 0.5) / n4 - 0.5) * w; box(1.12, 1.62, 1, a, top + 1.14, D - 0.66); box(0.76, 1.12, 0.05, a, top + 1.16, D - 0.14, 0x1d242b, 'paint'); box(1.32, 0.12, 1.2, a, top + 2, D - 0.62, col, 'paint'); }
        for (const a of [-1, 1]) for (const b of [0.22, -0.24]) { box(0.55, 2, 1.9, a * (W - 0.3), y1 + 0.5, b * d, 0xb79a80); for (let i = 0; i < 4; i++) { const [px, pz] = P(a * (W - 0.3), b * d + (i - 1.5) * 0.42); K.cyl('fabric', 0xa8552f, 0.11, 0.09, 0.42, px, y1 + 1.5, pz, 6); } } }
    }
    if (roof === 'vault') { const n5 = 8, D = d / 2, r = w / 2 - 0.1, l = []; for (let i = 0; i < n5; i++) { const q0 = Math.PI * i / n5, q1 = Math.PI * (i + 1) / n5, a0 = -Math.cos(q0) * r, a1 = -Math.cos(q1) * r, h0 = top + Math.sin(q0) * r * 0.62, h1 = top + Math.sin(q1) * r * 0.62; l.push([a0, h0, D], [a1, h1, D], [a1, h1, -D], [a0, h0, D], [a1, h1, -D], [a0, h0, -D]); for (const b of [D, -D]) l.push([a0, h0, b], [a1, h1, b], [0, top, b]); } face(l, col); }
    if (roof === 'shed') { const r = 0.16 * d, W = w / 2 + 0.25, D = d / 2 + 0.3; for (const t of [0, 0.1]) face([[-W, top + t - 0.02, D], [W, top + t - 0.02, D], [W, top + r + t, -D], [-W, top + t - 0.02, D], [W, top + r + t, -D], [-W, top + r + t, -D]], col); for (const a of [-1, 1]) face([[a * w / 2, top, d / 2], [a * w / 2, top, -d / 2], [a * w / 2, top + r * 0.95, -d / 2]], trim); face([[-w / 2, top, -d / 2], [w / 2, top, -d / 2], [w / 2, top + r * 0.95, -d / 2], [-w / 2, top, -d / 2], [w / 2, top + r * 0.95, -d / 2], [-w / 2, top + r * 0.95, -d / 2]], trim); }
    return { P, q, top, id };
  }
  build(group, { lit = 0.05, cast = true } = {}) {
    for (const [key, L] of Object.entries(this.w)) { const k = key.split('|')[0]; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(L.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(L.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(L.u, 2)); g.setIndex(L.i); g.computeBoundingSphere(); const m = new THREE.Mesh(g, frontMaterial(k, lit)); m.castShadow = cast; m.receiveShadow = true; m.name = 'town'; group.add(m); }
    this.own?.build(group);
  }
}
