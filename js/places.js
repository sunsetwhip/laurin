// Parks in places one knows: what stands around them.
import * as THREE from 'three';
import * as P from './park.js';
import { Kit } from './kit.js';
import { Town } from './houses.js';
import { rng, clamp, fbm, ridged, smoothstep } from './noise.js';
import { mergeGeos } from './build.js';
import { triMaterial } from './mats.js';
import { trees, bushes, palms } from './plants.js';
import { cars } from './cars.js';
import { dress, along } from './event.js';
import { buildProps } from './env.js';
import { rims } from './rims.js';
import { yacht } from './quay.js';
import { Towers, plan } from './towers.js';
import { glows } from './glow.js';
import { image } from './tex.js';
import { B, land, plane, around, shadowed, sea } from './world.js';

const far = (m) => { m.castShadow = false; m.receiveShadow = false; return m; };
/** houses wall to wall, their fronts on a line through x, z; yaw: where they look */
function row(T, R, x, z, yaw, len, o) {
  const s = Math.sin(yaw), c = Math.cos(yaw);
  for (let a = -len / 2; a < len / 2 - 6;) { const w = Math.min(o.w[0] + R() * o.w[1], len / 2 - a), d = o.d || 12, m = a + w / 2, f = o.f[0] + Math.floor(R() * o.f[1]); T.house({ x: x + c * m - s * d / 2, z: z - s * m - c * d / 2, yaw, w: w - 0.02, d, y: 0, low: -0.3, floors: f, kind: o.kind, roof: o.roof, col: o.cols[Math.floor(R() * o.cols.length)], trim: o.trim, plain: o.plain }); a += w; }
}

// ---------------------------------------------------------------- Paris
/** the iron tower: four legs of lattice that lean together, three platforms, arches between the feet. One mesh */
const lattice = () => {
  const pos = [], nor = [], bar = (a, b, r) => { // a bar with four sides
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1, k = d.map((v) => v / l), up = Math.abs(k[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0], cr = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]]; let u = cr(k, up); const ul = Math.hypot(...u); u = u.map((v) => v / ul); const w = cr(k, u);
    for (let i = 0; i < 4; i++) { const c0 = [[1, 1], [-1, 1], [-1, -1], [1, -1]][i], c1 = [[-1, 1], [-1, -1], [1, -1], [1, 1]][i], q = (e, c) => e.map((v, j) => v + (u[j] * c[0] + w[j] * c[1]) * r), n = u.map((v, j) => (v * (c0[0] + c1[0]) + w[j] * (c0[1] + c1[1])) / 2), A = q(a, c0), B1 = q(a, c1), C = q(b, c1), D = q(b, c0); pos.push(...A, ...B1, ...C, ...A, ...C, ...D); for (let j = 0; j < 6; j++) nor.push(...n); }
  };
  return { bar, geo: () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return g; } };
};
function ironTower(scene, X, Z) {
  const { bar, geo } = lattice();
  const lerp = (T, y) => { for (let i = 1; i < T.length; i++) if (y <= T[i][0]) { const [y0, v0] = T[i - 1], [y1, v1] = T[i], t = (y - y0) / (y1 - y0); return v0 + (v1 - v0) * t; } return T[T.length - 1][1]; };
  const out = (y) => lerp([[0, 62.5], [20, 51], [40, 42], [57.6, 35.3], [80, 28], [100, 23.4], [115.7, 20.5], [140, 15.6], [170, 11.7], [200, 9.2], [240, 6.8], [276, 5]], y), leg = (y) => lerp([[0, 25], [57.6, 16.4], [115.7, 11.4]], y);
  // the legs: four corner bars each, crossed bars on every side
  const ys = [0, 9, 18, 27, 36, 45, 53, 62, 71, 80, 89, 98, 107, 113];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let i = 0; i < ys.length - 1; i++) {
    const c = (y) => { const o = out(y), n = o - leg(y); return [[sx * o, y, sz * o], [sx * n, y, sz * o], [sx * n, y, sz * n], [sx * o, y, sz * n]]; }, a = c(ys[i]), b = c(ys[i + 1]), m = c((ys[i] + ys[i + 1]) / 2);
    for (let k = 0; k < 4; k++) { const n = (k + 1) % 4; bar(a[k], b[k], 0.95); bar(b[k], b[n], 0.42); bar(m[k], m[n], 0.26); bar(a[k], b[n], 0.36); bar(a[n], b[k], 0.36); }
  }
  const up = []; for (let y = 118; y < 274; y += clamp(out(y) * 0.72, 5, 11)) up.push(y); up.push(274);
  for (let i = 0; i < up.length - 1; i++) { const c = (y) => { const o = out(y); return [[o, y, o], [-o, y, o], [-o, y, -o], [o, y, -o]]; }, a = c(up[i]), b = c(up[i + 1]), h = (p, q) => p.map((v, j) => (v + q[j]) / 2); for (let k = 0; k < 4; k++) { const n = (k + 1) % 4; bar(a[k], b[k], up[i] < 190 ? 0.85 : 0.6); bar(b[k], b[n], 0.36); if (up[i] < 200) { const A = h(a[k], a[n]), B1 = h(b[k], b[n]); bar(a[k], B1, 0.3); bar(A, b[k], 0.3); bar(A, b[n], 0.3); bar(a[n], B1, 0.3); bar(A, B1, 0.4); } else { bar(a[k], b[n], 0.28); bar(a[n], b[k], 0.28); } } }
  // arches between the feet
  for (let k = 0; k < 4; k++) { const f = (x, y, d) => { const o = out(y) - 1.5; return k === 0 ? [x, y, o - d] : k === 1 ? [x, y, -o + d] : k === 2 ? [o - d, y, x] : [-o + d, y, x]; }, N = 22, A = (r, i) => { const t = Math.PI * i / N; return f(-Math.cos(t) * r, 12 + Math.sin(t) * r * 0.98, 0); }; for (let i = 0; i < N; i++) { bar(A(37.2, i), A(37.2, i + 1), 0.62); bar(A(33.6, i), A(33.6, i + 1), 0.5); bar(A(37.2, i), A(33.6, i), 0.26); bar(A(37.2, i), A(33.6, i + 1), 0.22); } }
  const l = [], bx = (w, h, d, y, o = 0) => l.push(new THREE.BoxGeometry(w, h, d).translate(o, y, 0));
  for (const [y, w, h, g] of [[57.6, 72, 5.4, 26], [115.7, 43, 4.6, 0]]) { if (g) for (const e of [-1, 1]) { l.push(new THREE.BoxGeometry(w, h, (w - g) / 2).translate(0, y, e * (w + g) / 4), new THREE.BoxGeometry((w - g) / 2, h, g).translate(e * (w + g) / 4, y, 0)); } else bx(w, h, w, y); for (const e of [-1, 1]) l.push(new THREE.BoxGeometry(w + 2.4, 0.5, 1.2).translate(0, y + h / 2 + 0.2, e * w / 2), new THREE.BoxGeometry(1.2, 0.5, w + 2.4).translate(e * w / 2, y + h / 2 + 0.2, 0)); }
  bx(15.5, 4.6, 15.5, 276); bx(12, 4.4, 12, 281); bx(7.6, 5, 7.6, 286); l.push(new THREE.CylinderGeometry(1.2, 3.6, 8, 10).translate(0, 292, 0), new THREE.CylinderGeometry(0.35, 1, 30, 6).translate(0, 310, 0));
  const g = geo();
  const m = new THREE.MeshStandardMaterial({ color: 0x7b6048, roughness: 0.66, metalness: 0.1 }); for (const q of [g, mergeGeos(l)]) scene.add(far(new THREE.Mesh(q.translate(X, 0, Z), m)));
  const feet = []; for (const a of [-1, 1]) for (const b of [-1, 1]) feet.push(new THREE.BoxGeometry(30, 4, 30).translate(X + a * 50, 1.4, Z + b * 50)); scene.add(far(new THREE.Mesh(mergeGeos(feet), triMaterial('brikw', { scale: 0.2, color: 0xe6d9be }))));
}
/** a balloon with a basket, striped */
function balloon(K, x, y, z, r, a, b) {
  const n = 16, pr = [[0, 1.02], [0.4, 0.94], [0.72, 0.72], [0.94, 0.36], [1, 0], [0.93, -0.36], [0.72, -0.72], [0.44, -1.04], [0.2, -1.28]];
  for (let i = 0; i < n; i++) { const p = [], q = [], c = (j, k) => { const t = (i + k) / n * Math.PI * 2, [w, h] = pr[j]; return [x + Math.cos(t) * w * r, y + h * r, z + Math.sin(t) * w * r]; }; for (let j = 0; j < pr.length - 1; j++) { const A = c(j, 0), B1 = c(j, 1), C = c(j + 1, 1), D = c(j + 1, 0); p.push(...A, ...B1, ...C, ...A, ...C, ...D); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); K.put('cloth', i % 4 < 2 ? a : b, g); void q; }
  K.box('fabric', 0x7a5230, r * 0.2, r * 0.16, r * 0.2, x, y - r * 1.86, z); for (const [u, v] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) K.rod('fabric', 0x3a3028, [x + u * r * 0.1, y - r * 1.78, z + v * r * 0.1], [x + u * r * 0.17, y - r * 1.24, z + v * r * 0.17], 0.05 * r / 8, 4);
}
/** a lamp post of cast iron with three globes */
function lantern(K, x, z) {
  const G = 0x16211d; K.cyl('metal', G, 0.24, 0.18, 0.5, x, 0, z, 10); K.cyl('metal', G, 0.13, 0.11, 0.7, x, 0.5, z, 10); K.cyl('metal', G, 0.07, 0.045, 2.9, x, 1.2, z, 8); K.rod('metal', G, [x - 0.55, 3.75, z], [x + 0.55, 3.75, z], 0.03, 6);
  for (const d of [-0.55, 0, 0.55]) { const y = d ? 4 : 4.5; K.rod('metal', G, [x + d, 3.7, z], [x + d, y - 0.2, z], 0.025, 6); K.put('paint', 0xf4eedd, new THREE.SphereGeometry(0.2, 12, 8).translate(x + d, y, z)); }
}
/** the round green column for posters */
function column(K, x, z, R) {
  const G = 0x1d3b2c; K.cyl('paint', G, 0.86, 0.82, 0.5, x, 0, z, 20); K.cyl('paint', 0xe9e2d0, 0.74, 0.74, 2.5, x, 0.5, z, 20); K.cyl('paint', G, 0.92, 0.92, 0.22, x, 3, z, 20); K.cyl('paint', G, 0.84, 0.5, 0.42, x, 3.22, z, 20); K.put('paint', G, new THREE.SphereGeometry(0.5, 16, 6, 0, 6.2832, 0, 1.5708).translate(x, 3.62, z)); K.cyl('paint', 0xb08d3c, 0.06, 0.01, 0.5, x, 4.1, z, 8);
  const c = [0x2257c4, 0xd9a02c, 0xc23a2a, 0x14857f, 0x23262d]; for (let i = 0; i < 5; i++) { const a = i / 5 * 6.2832 + R(), t = 0.9, g = new THREE.CylinderGeometry(0.752, 0.752, 1.5 + R() * 0.7, 8, 1, true, a, t); K.put('paint', c[i], g.translate(x, 1.75, z)); }
  P.addSolid({ x, z, r: 0.9, h: 4 });
}
function paris(scene, time, Q) {
  const { X0, X1, Z0, Z1 } = B(), R = rng(31), low = Q === 'low', K = new Kit(), T = new Town(() => K, 120), gravel = land('sand', 0.45, 0xeadfc9), pave = land('pave', 0.42, 0xe6ddcc);
  around(scene, -3000, 3000, -3000, 3000, gravel, -0.04); around(scene, X0 - 16, X1 + 16, Z0 - 16, Z1 + 16, pave, -0.01);
  // lawns that lead to the tower, a street on each side, white houses along it
  const lawn = land('grass', 0.42, 0xdfeeb4), asph = land('asph', 0.4); for (let x = X1 + 24; x < 410; x += 92) plane(scene, x, x + 80, -19, 19, lawn, 0.0);
  for (const e of [-1, 1]) { plane(scene, -112, 430, e > 0 ? 59 : -69, e > 0 ? 69 : -59, asph, -0.015); plane(scene, -112, 430, e > 0 ? 69 : -75, e > 0 ? 75 : -69, pave, 0.0); } plane(scene, -98, -88, -59, 59, asph, -0.014); plane(scene, -104, -98, -75, 75, pave, 0.0);
  const zinc = [0x6d7883, 0x7b858d, 0x5f6b77], o = { w: [13, 10], f: [5, 2], kind: 'paris', roof: 'mansard', cols: zinc, trim: 0xe2d6bd };
  row(T, R, 160, 75, Math.PI, 530, { ...o, plain: low }); row(T, R, 160, -75, 0, 530, { ...o, plain: low }); row(T, R, -104, 0, Math.PI / 2, 148, o);
  row(T, R, 150, 118, Math.PI, 560, { ...o, plain: 1, f: [6, 2] }); row(T, R, 150, -118, 0, 560, { ...o, plain: 1, f: [6, 2] }); row(T, R, -150, 0, Math.PI / 2, 240, { ...o, plain: 1, f: [6, 2] });
  ironTower(scene, 520, 0);
  balloon(K, 240, 92, -96, 9, 0xc23a2a, 0xf0e6cf); balloon(K, 330, 128, 116, 9, 0x2257c4, 0xe9b23a);
  // rows of trees, cut to the same height
  { const ts = []; for (const e of [-1, 1]) { for (let x = X0 - 8; x < 420; x += 8.4) { if (x > X1 + 12 || x < X0 - 2) ts.push([x, e * 32 + (R() - 0.5) * 0.5, 'beech', 0.78]); ts.push([x + 4, e * 47.5 + (R() - 0.5) * 0.5, 'beech', 0.84]); if (x < 200) ts.push([x, e * 55.6, 'beech', 0.8]); } for (const x of [X0 - 11, X0 - 19.5]) for (let z = 4; z < 56; z += 8.4) ts.push([x, e * z, 'beech', 0.8]); } trees(scene, ts, time, 1, Q); }
  { const l = []; for (const e of [-1, 1]) for (let x = -84; x < 240; x += 5.8 + R() * 3) if (R() < 0.8) l.push([x, e * 67.6, 1]); for (let z = -54; z < 54; z += 6 + R() * 3) if (R() < 0.8) l.push([-96.6, z, 0]); cars(scene, l, 11, Q); }
  // clipped hedges behind the railing, lanterns, poster columns
  { const l = [], hedge = (x, z, w, d) => l.push(new THREE.BoxGeometry(w, 0.95, d).translate(x, 0.44, z)); for (const e of [-1, 1]) for (let x = X0 + 6; x < X1 - 4; x += 12) hedge(x + 3.4, e * (Z1 + 4.6), 8.6, 0.9); for (const e of [-1, 1]) for (const z of [-24, -10, 10, 24]) hedge(e > 0 ? X1 + 4.6 : X0 - 4.6, z, 0.9, 9); scene.add(shadowed(new THREE.Mesh(mergeGeos(l), triMaterial('mead', { scale: 0.9, color: 0x6f8f52, normal: 1.6 })))); }
  for (const e of [-1, 1]) { for (let x = X1 + 18; x < 260; x += 24) lantern(K, x, e * 24); for (let x = X0 + 11.6; x < X1; x += 24) lantern(K, x, e * (Z1 + 9)); } for (const [x, z] of [[X0 - 7, 16], [X1 + 7, -17], [X0 + 30, Z1 + 7], [X1 - 34, Z0 - 7]]) column(K, x, z, R);
  T.build(scene, { lit: 0.12 }); K.build(scene);
  dress(scene, time, { flags: [...along('n', 14, 5.8), ...along('s', 14, 5.8), ...along('w', 13, 5.8)], tents: [[X0 - 6.4, -14, Math.PI / 2, 4]] });
  buildProps(scene, { fence: false }); rims(scene); return {};
}

// ---------------------------------------------------------------- Giza
/** a pyramid laid in courses of stone. o: n courses, block length of a stone, cap: share of the height that has kept its smooth casing */
function pyramid(scene, X, Z, W, H, o) {
  const R = rng(o.seed), pos = [], hh = H / o.n, w = (y) => W / 2 * (1 - y / H), cap = Math.round(o.n * (1 - (o.cap || 0)));
  const p = (e, u, a, y) => (e === 0 ? [X + u, y, Z + a] : e === 1 ? [X + a, y, Z - u] : e === 2 ? [X - u, y, Z - a] : [X - a, y, Z + u]), quad = (a, b, c, d) => pos.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let i = 0; i < cap; i++) { const y0 = hh * i, r0 = w(y0), r1 = w(y0 + hh), run = r0 - r1; for (let e = 0; e < 4; e++) { const M = Math.max(1, Math.round(r0 * 2 / o.block)); for (let k = 0; k < M; k++) { const u0 = -r0 + 2 * r0 * k / M, u1 = -r0 + 2 * r0 * (k + 1) / M, a = r0 - (R() < 0.18 ? R() * run * 0.9 : R() * run * 0.22), t = y0 + hh * (R() < 0.07 ? 0.5 : 1); quad(p(e, u0, a, y0), p(e, u1, a, y0), p(e, u1, a, t), p(e, u0, a, t)); quad(p(e, u0, a, t), p(e, u1, a, t), p(e, u1, r1 - run, t), p(e, u0, r1 - run, t)); if (t < y0 + hh) quad(p(e, u0, r1, t), p(e, u1, r1, t), p(e, u1, r1, y0 + hh), p(e, u0, r1, y0 + hh)); } } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); const slope = (y0, out, col, sc) => { const r = w(y0) + out, q = []; for (let e = 0; e < 4; e++) q.push(...p(e, -r, r, y0), ...p(e, r, r, y0), X, H + out, Z); const c = new THREE.BufferGeometry(); c.setAttribute('position', new THREE.Float32BufferAttribute(q, 3)); c.computeVertexNormals(); return new THREE.Mesh(c, triMaterial('conc', { scale: sc, color: col })); };
  scene.add(far(new THREE.Mesh(g, triMaterial('brikw', { scale: 0.045, color: 0xe3bd80, normal: 1.6 })))); scene.add(far(slope(-0.5, -hh * 1.6, 0x8d7350, 0.05))); if (o.cap) scene.add(far(slope(hh * cap, 1.2, 0xf0dcb2, 0.05)));
}
/** a column shaped like a bundle of reeds: bulging foot, painted bands, a flower on top that carries the beam */
function reed(S, K, x, z, h) {
  const l = (pts) => S.push(new THREE.LatheGeometry(pts.map((q) => new THREE.Vector2(...q)), 18).toNonIndexed().translate(x, 0, z));
  l([[0.82, 0], [0.82, 0.2], [0.72, 0.26], [0.5, 0.26]]); l([[0.5, 0.26], [0.6, 0.7], [0.6, 1.4], [0.55, 3], [0.48, h - 1.35]]); l([[0.48, h - 1.05], [0.5, h - 0.95], [0.6, h - 0.55], [0.86, h - 0.16], [0.88, h - 0.1], [0, h - 0.1]]); S.push(new THREE.BoxGeometry(1.06, 0.3, 1.06).toNonIndexed().translate(x, h - 0.02, z));
  [0x2c6f8f, 0xc98f2e, 0xa8432b, 0x2c6f8f].forEach((c, i) => K.cyl('fabric', c, 0.505 - i * 0.004, 0.505 - i * 0.004, 0.066, x, h - 1.35 + i * 0.075, z, 18)); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.2832; K.box('fabric', i % 2 ? 0x2c6f8f : 0xa8432b, 0.13, 0.42, 0.03, x + Math.sin(a) * 0.68, h - 0.45, z + Math.cos(a) * 0.68, a, { rx: -0.6 }); }
}
/** striped cloth on poles, sagging between them; rugs and jars below */
function shade(K, x, z, yaw, w, d, a, b, R) {
  const s = Math.sin(yaw), c = Math.cos(yaw), P2 = (u, v, y) => [x + c * u + s * v, y, z - s * u + c * v], n = 11, m = 6, hh = (u, v) => 2.75 - v * 0.16 - 0.34 * Math.sin((u + 0.5) * Math.PI) * Math.sin((v / d + 0.5) * Math.PI);
  for (let i = 0; i < n; i++) { const g = [], U0 = i / n - 0.5, U1 = (i + 1) / n - 0.5; for (let k = 0; k < m; k++) { const v0 = (k / m - 0.5) * d, v1 = ((k + 1) / m - 0.5) * d, q = (u, v) => P2(u * w, v, hh(u, v)); g.push(...q(U0, v0), ...q(U0, v1), ...q(U1, v1), ...q(U0, v0), ...q(U1, v1), ...q(U1, v0)); } { const q = (u, y) => P2(u * w, d / 2, y), y = hh(U0, d / 2), y1 = hh(U1, d / 2); g.push(...q(U0, y), ...q(U0, y - 0.3), ...q(U1, y1 - 0.3), ...q(U0, y), ...q(U1, y1 - 0.3), ...q(U1, y1)); } const e = new THREE.BufferGeometry(); e.setAttribute('position', new THREE.Float32BufferAttribute(g, 3)); e.computeVertexNormals(); K.put('cloth', i % 2 ? a : b, e); }
  for (const u of [-0.5, 0.5]) for (const v of [-0.5, 0.5]) { const p = P2(u * w, v * d, 0); K.rod('fabric', 0x6d4f34, [p[0], -0.1, p[2]], [p[0], 2.95 - v * d * 0.16, p[2]], 0.055, 6); const q = P2(u * (w + 2.6), v * (d + 1.6), 0); K.rod('fabric', 0xcdb68d, [p[0], 2.85 - v * d * 0.16, p[2]], [q[0], 0, q[2]], 0.012, 4); }
  const rug = P2(0, 0.1, 0.02); K.box('fabric', a, w * 0.72, 0.03, d * 0.66, rug[0], 0.02, rug[2], yaw); K.box('fabric', 0xe0c58c, w * 0.6, 0.034, d * 0.5, rug[0], 0.022, rug[2], yaw); K.box('fabric', b === 0xeadfc6 ? 0x2c6f8f : b, w * 0.44, 0.038, d * 0.32, rug[0], 0.024, rug[2], yaw);
  const T2 = P2(0, -d * 0.3, 0); K.box('fabric', 0x7a5636, w * 0.7, 0.08, 0.7, T2[0], 0.78, T2[2], yaw); for (const u of [-0.32, 0.32]) { const q = P2(u * w, -d * 0.3, 0); K.box('fabric', 0x6b4a2e, 0.08, 0.76, 0.6, q[0], 0.38, q[2], yaw); } for (let i = 0; i < 6; i++) { const q = P2((i / 5 - 0.5) * w * 0.62, -d * 0.3 + (R() - 0.5) * 0.3, 0); jar(K, q[0], 0.82, q[2], 0.22 + R() * 0.16, [0xb5623a, 0x2c6f8f, 0xd2a04a, 0x9c4a30][i % 4]); }
  for (let i = 0; i < 3; i++) { const q = P2(w * 0.5 + 0.4 + i * 0.1, -d * 0.36 + i * 0.75, 0); jar(K, q[0], 0, q[2], 0.55 + R() * 0.4, i % 2 ? 0xb5623a : 0xa9764b); }
}
const JAR = [[0, 0], [0.16, 0], [0.3, 0.22], [0.36, 0.46], [0.3, 0.72], [0.17, 0.88], [0.15, 0.96], [0.22, 1.04]].map((q) => new THREE.Vector2(...q));
const jar = (K, x, y, z, s, c) => K.put('fabric', c, new THREE.LatheGeometry(JAR, 14).toNonIndexed().scale(s, s, s).translate(x, y, z));
function gizeh(scene, time, Q) {
  const { X0, X1, Z0, Z1 } = B(), R = rng(43), low = Q === 'low', K = new Kit(), S = [], sand = land('sand', 0.3, 0xf3dcb0), big = [[430, -120, 230, 139, 0, 71], [560, 185, 215, 143, 0.22, 72], [660, 440, 104, 65, 0, 73]];
  around(scene, -260, 260, -260, 260, sand, -0.03);
  { // dunes: flat round the park, along the way and under the pyramids
    const N = low ? 90 : 170, L = 1700, g = new THREE.PlaneGeometry(2, 2, N, N).rotateX(-Math.PI / 2), p = g.attributes.position, bend = (v) => Math.sign(v) * L * Math.pow(Math.abs(v), 1.7);
    for (let i = 0; i < p.count; i++) { const x = bend(p.getX(i)) + 120, z = bend(p.getZ(i)), d = Math.hypot(Math.max(X0 - x, 0, x - X1), Math.max(Z0 - z, 0, z - Z1)); let k = smoothstep(40, 230, d); for (const [a, b, w] of big) k *= 0.12 + 0.88 * smoothstep(w * 0.55, w * 0.95, Math.max(Math.abs(x - a), Math.abs(z - b))); k *= 1 - 0.85 * smoothstep(120, 40, Math.abs(z - x * 0.02)) * smoothstep(-40, 60, x) * smoothstep(900, 500, x); const c = z * 0.0052 + fbm(x * 0.003, z * 0.003, 3) * 1.4 + x * 0.0021, q = c - Math.floor(c), s = q < 0.74 ? smoothstep(0, 0.74, q) : 1 - smoothstep(0.74, 1, q); p.setXYZ(i, x, d <= 0 ? -9 : -0.5 + k * (s * (9 + 9 * fbm(x * 0.0016 + 3, z * 0.0016, 2)) + 3.5 * fbm(x * 0.011, z * 0.011, 3) + 2 + 16 * smoothstep(500, 1500, d)), z); }
    g.computeVertexNormals(); const m = new THREE.Mesh(g, land('sand', 0.085, 0xf0d6a6)); m.receiveShadow = true; scene.add(m);
  }
  for (const [x, z, w, h, cap, seed] of big) pyramid(scene, x, z, w, h, { n: Math.round((low ? 0.5 : 1) * h / 2.3), block: low ? 14 : 6.4, cap, seed });
  for (let i = 0; i < 3; i++) pyramid(scene, 262, -205 + i * 58, 44, 27 - i * 3, { n: low ? 8 : 15, block: low ? 9 : 4.4, seed: 80 + i });
  // the way there: slabs between low plinths and palms
  plane(scene, X1 + 4, 252, -5, 5, land('pave', 0.42, 0xe8cfa2), 0); for (let x = X1 + 14; x < 250; x += 13) for (const e of [-1, 1]) { S.push(new THREE.BoxGeometry(1.5, 1.1, 1.5).toNonIndexed().translate(x, 0.5, e * 7.4), new THREE.BoxGeometry(1.8, 0.16, 1.8).toNonIndexed().translate(x, 1.1, e * 7.4)); K.put('metal', 0x8a6a35, new THREE.CylinderGeometry(0.55, 0.22, 0.34, 14).toNonIndexed().translate(x, 1.36, e * 7.4)); }
  // what stands in the park: six columns with their beams, the obelisk
  for (const z of [5.6, 18.4]) { for (const x of [25.8, 31, 36.2]) reed(S, K, x, z, 6); S.push(new THREE.BoxGeometry(12.2, 0.8, 1.02).toNonIndexed().translate(31, 6.52, z), new THREE.BoxGeometry(12.7, 0.26, 1.4).toNonIndexed().translate(31, 7.05, z)); for (let i = 0; i < 14; i++) K.box('fabric', [0x2c6f8f, 0xc98f2e, 0xa8432b][i % 3], 0.42, 0.3, 0.02, 31 + (i - 6.5) * 0.84, 6.52, z + (z > 10 ? -0.515 : 0.515)); }
  { const ob = (x, z, y, h, r) => { { const g = new THREE.CylinderGeometry(r * 0.68, r, h, 4, 1).rotateY(Math.PI / 4).toNonIndexed(); g.computeVertexNormals(); S.push(g.translate(x, y + h / 2, z)); } const g = new THREE.CylinderGeometry(0, r * 0.68, r * 1.15, 4, 1).rotateY(Math.PI / 4).toNonIndexed(); g.computeVertexNormals(); K.put('metal', 0xd9ab45, g.translate(x, y + h + r * 0.57, z)); }; ob(-30, 3, 0.5, 9, 0.94); ob(X1 + 9, -14, 0, 12, 1.1); ob(X1 + 9, 14, 0, 12, 1.1); }
  // a ruin beside it: some columns still stand, others lie in the sand
  for (const [x, z, h] of [[-34, -50, 6], [-28, -50, 6], [-22, -50, 6], [-16, -50, 3.2], [-10, -50, 6], [-34, -57, 6], [-28, -57, 2.4], [-16, -57, 6], [-10, -57, 4.1]]) { if (h === 6) reed(S, K, x, z, 6); else S.push(new THREE.CylinderGeometry(0.52, 0.62, h, 18).toNonIndexed().translate(x, h / 2, z)); } for (const [a, b, z] of [[-34, -22, -50], [-34, -34, -53.5]]) S.push(new THREE.BoxGeometry(a === b ? 1 : b - a + 1.2, 0.8, a === b ? 8 : 1).toNonIndexed().translate((a + b) / 2, 6.52, z));
  for (const [x, z, a, l] of [[-22, -61, 0.5, 4], [-5, -54, 1.9, 3.4], [2, -51, 0.2, 2.6]]) S.push(new THREE.CylinderGeometry(0.52, 0.58, l, 16).rotateZ(Math.PI / 2).rotateY(a).toNonIndexed().translate(x, 0.42, z)); for (let i = 0; i < 26; i++) { const s = 0.4 + R() * 1.1, g = new THREE.BoxGeometry(s * 1.5, s, s * 1.1).rotateY(R() * 3).rotateX((R() - 0.5) * 0.4).toNonIndexed(); S.push(g.translate(-42 + R() * 50, s * 0.25, -47 - R() * 17)); }
  { const m = shadowed(new THREE.Mesh(mergeGeos(S), triMaterial('conc', { scale: 0.42, color: 0xf0cd97, normal: 1.4 }))); scene.add(m); }
  // market tents
  for (const [x, z, y, w, a, b] of [[-26, Z1 + 11, Math.PI, 6.4, 0xb8412c, 0xeadfc6], [-15, Z1 + 12, Math.PI - 0.12, 5.6, 0x2c6f8f, 0xeadfc6], [12, Z1 + 11.4, Math.PI + 0.08, 6.6, 0xd08b2c, 0x8f3626], [24, Z1 + 12, Math.PI, 5.6, 0xb8412c, 0xeadfc6], [35, Z1 + 11, Math.PI + 0.1, 6, 0x2c6f8f, 0xe6c98f], [22, Z0 - 11, 0.1, 6.2, 0xd08b2c, 0xeadfc6], [33, Z0 - 12, -0.08, 5.8, 0xb8412c, 0xe6c98f], [X1 + 12, 27, -Math.PI / 2, 6, 0x2c6f8f, 0xeadfc6]]) shade(K, x, z, y, w, 4.4, a, b, R);
  { const ps = (P.MAP.palms || []).map((q) => [q[0], q[1], 0]), grove = (x, z, r, n) => { for (let i = 0; i < n; i++) { const a = R() * 6.28, d = Math.sqrt(R()) * r; ps.push([x + Math.cos(a) * d, z + Math.sin(a) * d, -0.05]); } }; for (let x = X1 + 20; x < 250; x += 13) for (const e of [-1, 1]) ps.push([x, e * 11, 0]); grove(-2, Z1 + 20, 9, 8); grove(-48, Z1 + 16, 10, 8); grove(52, Z1 + 20, 10, 8); grove(-58, Z0 - 14, 9, 6); grove(48, Z0 - 18, 12, 9); grove(-86, 6, 14, 10); grove(-120, -60, 20, 10); grove(-90, 74, 18, 9); palms(scene, ps, time, Q); }
  { const l = []; for (let i = 0; i < 60; i++) { const e = i % 3; l.push(e === 0 ? [-60 + R() * 130, Z1 + 14 + R() * 16, 0, 0.5 + R() * 0.4] : e === 1 ? [-60 + R() * 130, Z0 - 12 - R() * 14, 0, 0.5 + R() * 0.4] : [X0 - 10 - R() * 40, -50 + R() * 100, 0, 0.5 + R() * 0.5]); } bushes(scene, l, time, 1, Q); }
  K.build(scene); dress(scene, time, { flags: [...along('n', 15, 5.6), ...along('s', 15, 5.6)], tents: [[X0 - 7, 18, Math.PI / 2, 2]] });
  buildProps(scene, { fence: false }); rims(scene); return {};
}

// ---------------------------------------------------------------- Santorini
const RIM = 938, RX = -1000, SEA = -76; // the crater rim is part of a circle, the park stands on it
const hillside = (x, z) => { // height of the village above the park
  const { X1, Z1 } = B(), e = Math.max(0, x - X1 - 8), n = Math.max(0, Math.abs(z) - Z1 - 9), d = Math.hypot(e, n); if (d <= 0) return x > X1 - 1 || Math.abs(z) > Z1 - 1 || x < -62 ? -0.5 : -9; // nothing may lie under the bowls
  const f = Math.abs(z) > 260 ? smoothstep(260, 620, Math.abs(z)) : 0; return -0.5 + 0.5 * smoothstep(0, 4, d) + 0.27 * Math.min(e, 190) + 0.045 * Math.min(n, 260) * smoothstep(-70, 20, x) + f * (34 + 46 * fbm(x * 0.0021 + 7, z * 0.0021, 3)) + smoothstep(20, 120, d) * 5 * fbm(x * 0.013, z * 0.013, 3); };
function islands(scene, low) {
  const NA = low ? 150 : 300, a0 = -2.35, a1 = 2.35, grid = (rows, f, m) => { const p = [], ix = []; for (let j = 0; j < rows; j++) for (let i = 0; i <= NA; i++) { p.push(...f(a0 + (a1 - a0) * i / NA, j / (rows - 1))); if (j + 1 < rows && i < NA) { const k = j * (NA + 1) + i; ix.push(k, k + 1, k + NA + 1, k + 1, k + NA + 2, k + NA + 1); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); const me = new THREE.Mesh(g, m); me.receiveShadow = true; me.castShadow = false; scene.add(me); };
  const top = (a) => hillside(RX + Math.cos(a) * (RIM + 1), Math.sin(a) * (RIM + 1));
  grid(low ? 9 : 16, (a, v) => { const y1 = top(a), y = SEA - 3 + (y1 - SEA + 3) * v, led = Math.floor(v * 5 + 0.3 * fbm(a * 30, v * 2, 2)) / 5, wob = ridged(a * 14, v * 1.3 + 4, 4), r = RIM - (1 - v) * 34 - (1 - led) * 26 - wob * 26 * Math.sin(v * Math.PI) - 5 * (1 - v) * (1 + fbm(a * 60, v * 4, 2)); return [RX + Math.cos(a) * r, y, Math.sin(a) * r]; }, triMaterial('rock', { scale: 0.045, color: 0xb08a72, normal: 1.6 }));
  grid(low ? 14 : 28, (a, v) => { const r = RIM + 620 * v * v, x = RX + Math.cos(a) * r, z = Math.sin(a) * r; return [x, hillside(x, z), z]; }, triMaterial('trail', { scale: 0.06, color: 0xf6efe0, normal: 1.2 }));
  // the young volcano in the middle of the bay
  const g = new THREE.PlaneGeometry(420, 420, low ? 30 : 60, low ? 30 : 60).rotateX(-Math.PI / 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), d = Math.hypot(x * 0.8, z) / 190; p.setY(i, Math.max(-8, 58 * Math.pow(Math.max(0, 1 - d), 1.3) * (0.7 + 0.5 * ridged(x * 0.011, z * 0.011, 4)) - 22 * smoothstep(0.2, 0, d) - 3)); } g.computeVertexNormals(); scene.add(far(new THREE.Mesh(g.translate(-830, SEA, -150), triMaterial('rock', { scale: 0.04, color: 0x5b4f49, normal: 1.6 }))));
}
/** a church: white cube, drum with small windows, blue dome, bell gable */
function church(K, D, x, y, z, yaw, r) {
  const s = Math.sin(yaw), c = Math.cos(yaw), P2 = (u, v) => [x + c * u + s * v, z - s * u + c * v], W = 0xf1eee6, w = r * 2.5, h = r * 1.5; K.box('fabric', W, w, h + 4, w * 1.25, x, y + h / 2 - 2, z, yaw); K.box('fabric', W, w + 0.3, 0.25, w * 1.25 + 0.3, x, y + h, z, yaw); K.cyl('fabric', W, r * 1.06, r * 1.06, r * 0.62, x, y + h, z, 24); K.cyl('fabric', W, r * 1.14, r * 1.14, 0.16, x, y + h + r * 0.62, z, 24);
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.2832 + 0.2; K.box('paint', 0x1d3350, r * 0.2, r * 0.36, 0.06, x + Math.sin(a) * r * 1.05, y + h + r * 0.32, z + Math.cos(a) * r * 1.05, a); } D.push(new THREE.SphereGeometry(r, 32, 14, 0, 6.2832, 0, 1.5708).scale(1, 0.94, 1).toNonIndexed().translate(x, y + h + r * 0.7, z)); K.cyl('fabric', W, 0.16 * r, 0.12 * r, r * 0.3, x, y + h + r * 1.6, z, 10); K.put('fabric', W, new THREE.SphereGeometry(r * 0.13, 10, 8).toNonIndexed().translate(x, y + h + r * 1.98, z));
  const f = w * 0.625 + 0.05, d = P2(0, f); K.box('paint', 0x1c4f94, r * 0.62, r * 0.98, 0.08, d[0], y + r * 0.49, d[1], yaw); // bell gable over the door: two pillars and an arch, two bells
  const g = (u, yy, W2, H2) => { const q = P2(u, f - 0.35); K.box('fabric', W, W2, H2, 0.6, q[0], yy, q[1], yaw); }; g(-r * 0.62, y + h + r * 0.4, r * 0.24, r * 0.9); g(0, y + h + r * 0.4, r * 0.2, r * 0.9); g(r * 0.62, y + h + r * 0.4, r * 0.24, r * 0.9); g(0, y + h + r * 0.94, r * 1.5, r * 0.26); for (const u of [-0.31, 0.31]) { const q = P2(u * r, f - 0.35); K.cyl('metal', 0x8a6a35, r * 0.13, r * 0.06, r * 0.22, q[0], y + h + r * 0.45, q[1], 10); }
}
/** a windmill with cloth sails */
function mill(K, x, y, z, yaw) {
  const W = 0xf1eee6; K.cyl('fabric', W, 3.1, 2.6, 9, x, y - 2, z, 24); K.cyl('fabric', W, 2.72, 2.72, 0.2, x, y + 7, z, 24); K.put('fabric', 0x86694a, new THREE.ConeGeometry(3, 2.4, 24).toNonIndexed().translate(x, y + 8.4, z)); const s = Math.sin(yaw), c = Math.cos(yaw), at = (a, r, o) => [x + s * (3.4 + o) + c * Math.cos(a) * r, y + 6.2 + Math.sin(a) * r, z + c * (3.4 + o) - s * Math.cos(a) * r]; K.rod('fabric', 0x5c4630, [x, y + 6.2, z], at(0, 0, 1.6), 0.16, 8); K.box('paint', 0x1c4f94, 1, 1.9, 0.1, x + s * 2.95, y + 0.9, z + c * 2.95, yaw);
  for (let i = 0; i < 12; i++) { const a = i / 12 * 6.2832, b = a + 0.5236; K.rod('fabric', 0x6b5138, at(0, 0, 0.3), at(a, 4.7, 0), 0.05, 5); K.rod('fabric', 0xcfc6b4, at(a, 4.6, 0), at(b, 4.6, 0), 0.02, 4); K.rod('fabric', 0xcfc6b4, at(a, 4.6, 0), at(0, 0, 1.6), 0.012, 4); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...at(a, 0.7, 0.1), ...at(a, 4.4, 0.02), ...at(a + 0.34, 3.5, 0.3)], 3)); g.computeVertexNormals(); K.put('cloth', 0xf3efe6, g); }
}
function santorin(scene, time, Q) {
  const { X0, X1, Z0, Z1 } = B(), R = rng(59), low = Q === 'low', K = new Kit(), D = [], T = new Town(() => K, 120), W = 0xf1eee6, pave = land('pave', 0.42, 0xf4ece0);
  sea(scene, SEA, 0x0d3d5c, [[-5000, 60, -4200, 4200]], time); islands(scene, low);
  around(scene, X0 - 11, X1 + 9, Z0 - 10, Z1 + 10, pave, -0.02);
  // a white wall above the cliff, and the rock it stands on
  for (let z = -62; z < 62; z += 4) { const f = (v) => RX + Math.sqrt(RIM * RIM - v * v) + 1.4, a = f(z), b = f(z + 4); if (Math.abs(z + 2) > Z1 + 9.5) continue; K.box('fabric', W, 0.42, 0.98, Math.hypot(4, b - a) + 0.05, (a + b) / 2, 0.44, z + 2, Math.atan2(b - a, 4), { r: 0.1 }); }
  // the village: terraces of white houses, higher and higher
  const cols = [W, W, 0xe9e4d8, 0xf0ece2], put = (x, z, yaw, w, d, o = {}) => { const s = Math.sin(yaw), c = Math.cos(yaw), l = [[0, d / 2], [0, -d / 2], [w / 2, 0], [-w / 2, 0]].map(([a, b]) => hillside(x + c * a + s * b, z - s * a + c * b)), y = Math.max(...l) * 0.6 + Math.min(...l) * 0.4 + 0.1, q = Town.plan(x, z, yaw, w, d); if (T.clash(q)) return null; const r = R(); return T.house({ x, z, yaw, w, d, y, low: Math.min(...l) - 0.6, floors: o.floors ?? (r < 0.62 ? 1 : 2), kind: 'greek', roof: o.roof ?? (R() < 0.34 ? 'vault' : 'flat'), col: cols[Math.floor(R() * 4)], trim: W }); };
  church(K, D, X1 + 30, hillside(X1 + 30, -14), -14, -Math.PI / 2, 4.4); T.list.push({ x: X1 + 30, z: -14, r: 9, q: Town.plan(X1 + 30, -14, 0, 15, 13) }); church(K, D, X1 + 58, hillside(X1 + 58, 30), 30, -Math.PI / 2, 5.4); T.list.push({ x: X1 + 58, z: 30, r: 11, q: Town.plan(X1 + 58, 30, 0, 18, 15) }); church(K, D, 14, hillside(14, Z1 + 30), Z1 + 30, Math.PI, 3.6); T.list.push({ x: 14, z: Z1 + 30, r: 8, q: Town.plan(14, Z1 + 30, 0, 11, 13) }); church(K, D, -8, hillside(-8, Z0 - 34), Z0 - 34, 0, 4.2); T.list.push({ x: -8, z: Z0 - 34, r: 9, q: Town.plan(-8, Z0 - 34, 0, 12, 15) });
  for (let k = 0; k < (low ? 6 : 9); k++) for (let z = -150 + R() * 6; z < 150;) { const w = 6 + R() * 5; if (R() < 0.9 && Math.abs(z + w / 2) < 60 + k * 14) put(X1 + 15 + k * 11.4 + R() * 2.5, z + w / 2, -Math.PI / 2 + (R() - 0.5) * 0.12, w, 7 + R() * 2.5); z += w + (R() < 0.3 ? 2.4 : 0.15); }
  for (const e of [-1, 1]) for (let k = 0; k < (low ? 4 : 6); k++) for (let x = -40 + k * 4; x < X1 + 8;) { const w = 6 + R() * 5; if (R() < 0.9) put(x + w / 2, e * (Z1 + 17 + k * 11.4 + R() * 2.5), e > 0 ? Math.PI : 0, w, 7 + R() * 2.5, k ? {} : { floors: x < -10 ? 1 : undefined }); x += w + (R() < 0.3 ? 2.2 : 0.15); }
  mill(K, X1 + 84, hillside(X1 + 84, -44), -44, -Math.PI / 2); mill(K, X1 + 96, hillside(X1 + 96, -66), -66, -Math.PI / 2 + 0.2); mill(K, -18, hillside(-18, Z1 + 62), Z1 + 62, Math.PI + 0.7);
  { // more villages along the rim, far away: white cubes and a few blue domes
    const l = [], dm = [], n = low ? 260 : 620; for (let i = 0; i < n; i++) { const e = i % 2 ? 1 : -1, a = e * (0.36 + Math.pow(R(), 1.4) * 1.5), r = RIM + 4 + Math.pow(R(), 1.6) * 90, x = RX + Math.cos(a) * r, z = Math.sin(a) * r; if (fbm(a * 9 + 3, 1.5, 2) < -0.12) continue; const w = 7 + R() * 7, h = 4 + R() * 5; l.push(new THREE.BoxGeometry(w, h + 4, 7 + R() * 6).rotateY(-a + (R() - 0.5) * 0.4).toNonIndexed().translate(x, hillside(x, z) + h / 2 - 2, z)); if (R() < 0.035) dm.push(new THREE.SphereGeometry(5, 14, 7, 0, 6.2832, 0, 1.5708).toNonIndexed().translate(x, hillside(x, z) + h, z)); }
    scene.add(far(new THREE.Mesh(mergeGeos(l), new THREE.MeshStandardMaterial({ color: 0xe9e5da, roughness: 0.9 })))); D.push(...dm);
  }
  scene.add(shadowed(new THREE.Mesh(mergeGeos(D), triMaterial('plast', { scale: 0.42, color: 0x2f78c8, roughness: 0.55 }))));
  // flowers over the walls, blue pots, tables under white parasols
  { const l = [], pot = (x, z, s) => { K.put('paint', 0x1f5fae, new THREE.CylinderGeometry(0.42 * s, 0.28 * s, 0.6 * s, 14).toNonIndexed().translate(x, 0.3 * s, z)); l.push([x, z, 0.5 * s, 0.42 * s]); }; for (const e of [-1, 1]) for (let x = -40; x < X1; x += 9 + R() * 3) pot(x, e * (Z1 + 8.4), 1); for (let z = -26; z < 30; z += 8) pot(X1 + 7.4, z, 1); bushes(scene, l, time, 1, Q);
    const f = []; for (const e of [-1, 1]) for (let x = -34; x < X1 + 4; x += 8 + R() * 9) f.push([x, e * (Z1 + 11.4), 'cherry', 0.24 + R() * 0.12]); for (let z = -30; z < 34; z += 9 + R() * 8) f.push([X1 + 9.6, z, 'cherry', 0.26 + R() * 0.12]); trees(scene, f, time, 1, Q); }
  { const l = []; for (let i = 0; i < (low ? 160 : 520); i++) { const a = R() * Math.PI * 2, d = 58 + R() * R() * 150, x = Math.cos(a) * d * 1.15, z = Math.sin(a) * d; if (x < -34 || (x < X1 + 12 && Math.abs(z) < Z1 + 13) || Math.hypot(x - RX, z) < RIM + 6 || T.clash(Town.plan(x, z, 0, 2, 2))) continue; l.push([x, z, hillside(x, z) - 0.1, 0.55 + R() * 0.9]); } bushes(scene, l, time, 1, Q); }
  for (const [x, z] of [[-30, Z1 + 5.2], [-25, Z1 + 5.6], [-20, Z1 + 5.2], [22, Z0 - 5.4], [27, Z0 - 5.4], [32, Z0 - 5.6], [X0 - 6, 14], [X0 - 6.2, 19], [X0 - 6, -8]]) { K.cyl('fabric', W, 0.03, 0.03, 2.5, x, 0, z, 8); K.put('cloth', 0xf6f3ea, new THREE.ConeGeometry(1.5, 0.55, 8, 1, true).toNonIndexed().translate(x, 2.45, z)); K.cyl('paint', 0xf0ede4, 0.46, 0.46, 0.04, x, 0.72, z, 16); for (let i = 0; i < 3; i++) { const a = i * 2.1 + x, u = x + Math.sin(a) * 0.95, v = z + Math.cos(a) * 0.95; K.box('paint', 0x1f5fae, 0.4, 0.05, 0.4, u, 0.44, v, a); K.box('paint', 0x1f5fae, 0.4, 0.5, 0.04, u + Math.sin(a) * 0.19, 0.7, v + Math.cos(a) * 0.19, a); for (const p of [-0.16, 0.16]) for (const q of [-0.16, 0.16]) K.box('paint', 0x1f5fae, 0.035, 0.44, 0.035, u + p, 0.22, v + q); } }
  // boats in the bay
  for (const [x, z, a, L] of [[-210, 60, 0.4, 13], [-250, -80, 2.2, 14], [-330, 30, 1.2, 12], [-170, -40, 0.1, 11], [-420, 160, 2.8, 15], [-300, 210, 0.9, 13]]) { const y = yacht(L, { col: 0xf2f0ea, stripe: 0x1f4f86, cover: 0x1f4f86, q: 0.5 }); const h = L * 1.2, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 2.2, -L * 0.36, 0, 2.2, L * 0.06, 0, h, L * 0.06, 0, 1.6, L * 0.12, 0, 1.6, L * 0.47, 0, h * 0.86, L * 0.1], 3)); g.computeVertexNormals(); y.put('cloth', 0xf7f4ec, g); K.add(y, x, SEA, z, a); }
  T.build(scene, { lit: 0.06 }); K.build(scene); dress(scene, time, { flags: along('n', 18, 5.6), tents: [] });
  buildProps(scene, { fence: false }); rims(scene); return {};
}

// ---------------------------------------------------------------- Tokyo
/** a mast for broadcasting, lit from below, orange and white in turns */
function mast(scene, X, Y, Z) {
  const L = [lattice(), lattice()], T = [[0, 42], [40, 27], [90, 16.5], [150, 10], [200, 6.6], [250, 4.2], [310, 2]], out = (y) => { for (let i = 1; i < T.length; i++) if (y <= T[i][0]) { const [a, b] = T[i - 1], [c, d] = T[i]; return b + (d - b) * (y - a) / (c - a); } return 2; };
  const ys = []; for (let y = 0; y < 308; y += clamp(out(y) * 0.7, 6, 17)) ys.push(y); ys.push(310);
  for (let i = 0; i < ys.length - 1; i++) { const { bar } = L[Math.floor(ys[i] / 44) % 2], c = (y) => { const o = out(y); return [[o, y, o], [-o, y, o], [-o, y, -o], [o, y, -o]]; }, a = c(ys[i]), b = c(ys[i + 1]); for (let k = 0; k < 4; k++) { const n = (k + 1) % 4; bar(a[k], b[k], 1.05); bar(b[k], b[n], 0.5); bar(a[k], b[n], 0.45); bar(a[n], b[k], 0.45); } }
  [[1.25, 0.3, 0.07], [1.15, 0.92, 0.7]].forEach((c, i) => scene.add(far(new THREE.Mesh(L[i].geo().translate(X, Y, Z), new THREE.MeshBasicMaterial({ color: new THREE.Color(...c) })))));
  scene.add(far(new THREE.Mesh(mergeGeos([new THREE.BoxGeometry(30, 9, 30).translate(X, Y + 128, Z), new THREE.BoxGeometry(13, 6, 13).translate(X, Y + 222, Z)]), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.15, 0.75) }))));
}
const CELL = (i) => (i < 8 ? [i / 8, 0, 1 / 8, 0.5] : i < 12 ? [((i - 8) % 2) / 2, 0.5 + Math.floor((i - 8) / 2) / 8, 0.5, 1 / 8] : [(i - 12) / 2, 0.75, 0.5, 0.25]); // where a sign lies in neon.webp: left, top, width, height
function vending(K, x, z, yaw, col) {
  const s = Math.sin(yaw), c = Math.cos(yaw), b = (k, cl, w, h, d, u, y, v) => K.box(k, cl, w, h, d, x + c * u + s * v, y, z - s * u + c * v, yaw); b('paint', col, 1.02, 1.86, 0.74, 0, 0.97, 0); b('light', 0x8fa3b8, 0.86, 0.92, 0.02, 0, 1.32, 0.372); for (let r = 0; r < 3; r++) { b('paint', 0xdfe4ea, 0.86, 0.02, 0.03, 0, 1.0 + r * 0.29, 0.39); for (let i = 0; i < 7; i++) b('paint', [0xc8281e, 0x1d5fb8, 0xe9b62c, 0x2c9a52, 0xf0efe9, 0x7a3f1f][(i * 5 + r * 3) % 6], 0.075, 0.2, 0.05, (i - 3) * 0.118, 1.12 + r * 0.29, 0.395); } b('light', 0xffe9c4, 0.86, 0.12, 0.02, 0, 0.78, 0.372); b('metal', 0x14161a, 0.7, 0.24, 0.03, 0, 0.4, 0.37); P.addSolid({ x, z, r: 0.55, h: 2 });
}
/** a small kitchen on wheels: counter, roof, short curtains, paper lanterns */
function stall(K, x, z, yaw, halo) {
  const s = Math.sin(yaw), c = Math.cos(yaw), P2 = (u, v) => [x + c * u + s * v, z - s * u + c * v], b = (k, cl, w, h, d, u, y, v, o) => { const [a, e] = P2(u, v); K.box(k, cl, w, h, d, a, y, e, yaw, o); }; b('fabric', 0x6b4427, 3, 0.95, 0.9, 0, 0.48, 0); b('fabric', 0xa87443, 3.3, 0.07, 1.2, 0, 0.98, 0.1); for (const u of [-1.5, 1.5]) for (const v of [-0.6, 0.6]) b('fabric', 0x4a2f1c, 0.08, 2.4, 0.08, u, 1.2, v);
  for (const e of [-1, 1]) b('fabric', 0x8f2219, 3.7, 0.06, 1.05, 0, 2.52, e * 0.44, { rx: e * 0.36 }); b('light', 0xe8a95a, 2.8, 0.03, 0.2, 0, 2.28, 0); for (let i = 0; i < 6; i++) { const [a, e] = P2((i - 2.5) * 0.5, 0.84), g = new THREE.PlaneGeometry(0.47, 0.5).rotateY(yaw); K.put('cloth', i % 2 ? 0xb3231a : 0xe9e2d2, g.toNonIndexed().translate(a, 2.0, e)); }
  for (const u of [-1.72, 1.72]) { const [a, e] = P2(u, 0.72); K.put('light', 0xc42a10, new THREE.SphereGeometry(0.2, 12, 8).scale(1, 1.25, 1).translate(a, 1.86, e)); halo.push([a, 1.86, e, 0.9]); } for (let i = 0; i < 4; i++) { const [a, e] = P2((i - 1.5) * 0.7, 1.25); K.cyl('fabric', 0xb3231a, 0.17, 0.17, 0.06, a, 0.52, e, 12); K.cyl('metal', 0x2a2d31, 0.03, 0.03, 0.52, a, 0, e, 6); } P.addSolid({ ax: P2(-1.3, 0)[0], az: P2(-1.3, 0)[1], bx: P2(1.3, 0)[0], bz: P2(1.3, 0)[1], r: 0.6, y0: -1, y1: 2 });
}
function tokio(scene, time, Q) {
  const { X0, X1, Z0, Z1 } = B(), R = rng(83), low = Q === 'low', K = new Kit(), T = new Towers(false, 0.4), dark = [], Y = -62, sp = [], su = [], pink = [], cyan = [], warm = [];
  const rx0 = X0 - 2.5, rx1 = X1 + 2.5, rz0 = Z0 - 2.5, rz1 = Z1 + 13, quad = (i, x, y, z, yaw, w, h) => { const [u, v, a, b] = CELL(i), s = Math.sin(yaw), c = Math.cos(yaw), q = (e, f) => { sp.push(x + c * e * w / 2, y + f * h / 2, z - s * e * w / 2); su.push(u + a * (e + 1) / 2, 1 - v - b * (1 - f) / 2); }; q(-1, -1); q(1, -1); q(1, 1); q(-1, -1); q(1, 1); q(-1, 1); };
  const flat = (i, x, y, z, yaw, w, h, d = 0.3) => { const s = Math.sin(yaw), c = Math.cos(yaw); K.box('metal', 0x17181d, w + 0.2, h + 0.2, d, x, y, z, yaw); quad(i, x + s * (d / 2 + 0.03), y, z + c * (d / 2 + 0.03), yaw, w, h); }, blade = (i, x, y, z, yaw, w, h) => { K.box('metal', 0x17181d, w + 0.16, h + 0.16, 0.36, x, y, z, yaw); for (const e of [0, Math.PI]) quad(i, x + Math.sin(yaw + e) * 0.21, y, z + Math.cos(yaw + e) * 0.21, yaw + e, w, h); };
  // the house we stand on
  around(scene, rx0, rx1, rz0, rz1, land('asph', 0.4, 0xaab0c0), -0.02); const cx = (rx0 + rx1) / 2, cz = (rz0 + rz1) / 2; T.walls(plan('rect', rx1 - rx0, rz1 - rz0), 1, cx, cz, Y, 0, [3, 17, 200, 0], [0.5, 0.5, 0.52]);
  for (const [w, d, x, z] of [[rx1 - rx0 + 0.4, 0.4, cx, rz0], [rx1 - rx0 + 0.4, 0.4, cx, rz1], [0.4, rz1 - rz0, rx0, cz], [0.4, rz1 - rz0, rx1, cz]]) { K.box('fabric', 0x6f737d, w, 1.2, d, x, 0.5, z); K.box('fabric', 0x8b8f99, w + 0.12, 0.1, d + 0.12, x, 1.14, z); }
  // the city: next door with signs on every front, farther out one roof behind the other, a wide street to the east
  const front = [], put = (x, z, w, d, top, n) => { T.add({ x, z, w, d, h: top }, R, dark, Y); if (n) front.push({ x, z, w, d, top, n }); }, tops = [14, -9, 26, 6, 38, -15, 19, 31, -4, 48], G = 18;
  for (const e of [-1, 1]) { let x = rx0 - 34, k = e > 0 ? 0 : 4; while (x < rx1 + 30) { const w = 15 + R() * 12, d = 20 + R() * 8, z = e > 0 ? rz1 + G + d / 2 : rz0 - G - d / 2; put(x + w / 2, z, w, d, tops[k++ % 10] + R() * 5, [0, -e]); x += w + 1.2; } }
  { let z = rz0 - 12, k = 2; while (z < rz1 + 8) { const d = 15 + R() * 10, w = 22; put(rx0 - G - w / 2, z + d / 2, w, d, 8 + tops[k++ % 10] * 0.8 + R() * 6, [1, 0]); z += d + 1.2; } }
  put(rx1 + G + 14, -31, 28, 26, 36, [-1, 0]); put(rx1 + G + 13, 33, 26, 27, 30, [-1, 0]); put(rx1 + G + 48, -28, 24, 24, 17, null); put(rx1 + G + 46, 29, 24, 22, 54, null);
  const st = low ? 52 : 36; for (let x = -430; x < 620; x += st) for (let z = -440; z < 440; z += st) { const X = x + R() * 9, Z = z + R() * 9, d = Math.hypot(Math.max(rx0 - X, 0, X - rx1), Math.max(rz0 - Z, 0, Z - rz1)); if (d < 62 || (Math.abs(Z) < 24 && X > 0) || R() < (d > 260 ? 0.45 : 0.22)) continue; const t = R(), c = Math.exp(-(((X - 330) / 150) ** 2) - (((Z - 170) / 120) ** 2)); put(X, Z, 15 + R() * 15, 15 + R() * 15, -34 + 34 * R() + 78 * t * t * t + c * 105 * R(), null); }
  for (let i = 0; i < T.c.length; i++) T.c[i] *= 0.4; // little light falls on them, their windows do the shining
  { const m = T.mesh(); m.castShadow = false; scene.add(m); if (dark.length) scene.add(far(new THREE.Mesh(mergeGeos(dark), new THREE.MeshStandardMaterial({ color: 0x20232a, roughness: 0.6 })))); } mast(scene, 470, Y, -190);
  { const g = new THREE.PlaneGeometry(1400, 1400).rotateX(-Math.PI / 2).translate(80, Y, 0); scene.add(far(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: new THREE.Color(0.085, 0.05, 0.075) })))); for (let x = rx1 + 22; x < 560; x += 7 + R() * 9) for (const [e, c] of [[-1, 0xff2414], [1, 0xffe8c4]]) K.box('light', c, 0.9, 0.25, 1.5, x, Y + 0.8, e * (3 + 4 * Math.floor(R() * 3))); }
  // signs: one or two on every front near by
  let k = 0; for (const f of front) { const yaw = Math.atan2(f.n[0], f.n[1]), W = f.n[0] ? f.d : f.w, s = Math.sin(yaw), c = Math.cos(yaw), D = (f.n[0] ? f.w : f.d) / 2, at = (u, o) => [f.x + f.n[0] * (D + o) + c * u, f.z + f.n[1] * (D + o) - s * u]; if (f.top < 7) { if (f.top > -12) { const [x, z] = at(0, -3); K.box('metal', 0x2a2d33, W * 0.7, 0.2, 0.3, x, f.top + 1, z, yaw); for (const u of [-0.3, 0, 0.3]) { const q = at(u * W, -3); K.rod('metal', 0x2a2d33, [q[0], f.top, q[1]], [q[0], f.top + 5.4, q[1]], 0.1, 6); } flat(8 + (k++ % 4), x, f.top + 3.4, z, yaw, Math.min(13, W * 0.8), Math.min(3.25, W * 0.2)); } continue; }
    const i = k++, h = Math.min(11, f.top - 3), y = Math.min(f.top - h / 2 - 1.4, 10 + (i % 3) * 2.4), u = (i % 2 ? 1 : -1) * W * 0.32, [x, z] = at(u, 0.3); flat([1, 0, 3, 5, 2, 4, 7, 6][i % 8], x, y, z, yaw, h / 4, h); (i % 2 ? cyan : pink).push([x + f.n[0], y, z + f.n[1], h * 0.62]); { const q = at(-u * 1.36, 1.35); blade([6, 2, 0, 4, 1, 7, 5, 3][i % 8], q[0], y - 1.5, q[1], yaw + Math.PI / 2, h * 0.21, h * 0.84); }
    if (i % 3 === 1 && W > 17) { const q = at(-u * 0.25, 0.25); flat(8 + (i % 4), q[0], y + 1.2, q[1], yaw, W * 0.36, W * 0.09); } }
  for (const [i, z] of [[12, -31], [13, 33]]) { const x = rx1 + G - 0.3; flat(i, x, 15, z, -Math.PI / 2, 23, 11.5, 0.8); (i === 12 ? pink : cyan).push([x - 2, 15, z, 15]); }
  // two of our own on steel frames, above the walls of the park
  for (const [i, x, y, z, yaw, w, h] of [[8, -4, 6.6, rz0 + 0.7, 0, 17, 4.25], [9, rx0 + 0.7, 6.5, -4, Math.PI / 2, 14, 3.5]]) { flat(i, x, y, z, yaw, w, h, 0.24); for (const u of [-0.42, -0.14, 0.14, 0.42]) { const a = x + Math.cos(yaw) * u * w, b = z - Math.sin(yaw) * u * w, bx = Math.sin(yaw) * -0.3, bz = Math.cos(yaw) * -0.3; K.rod('metal', 0x2d3037, [a + bx, 0, b + bz], [a + bx, y + h / 2, b + bz], 0.07, 6); K.rod('metal', 0x2d3037, [a + bx, 0.2, b + bz], [a + bx + Math.cos(yaw) * w * 0.14, y - h / 2, b + bz - Math.sin(yaw) * w * 0.14], 0.04, 6); } (i === 8 ? pink : cyan).push([x, y, z + (i === 8 ? 1 : 0), w * 0.5]); }
  // the strip behind the fence: drinks, a kitchen, machines, water tanks, lamps on a string
  const n0 = Z1 + 1.6; vending(K, -30.6, n0 + 1, Math.PI, 0xc8281e); vending(K, -29.4, n0 + 1, Math.PI, 0xe8ebef); vending(K, -28.2, n0 + 1, Math.PI, 0x1d5fb8); warm.push([-29.4, 1.3, n0 + 0.3, 2.4]); stall(K, -12, n0 + 2.4, Math.PI, warm); stall(K, 16, n0 + 2.6, Math.PI + 0.06, warm);
  K.box('fabric', 0x8b8f99, 6, 3.1, 4.4, -43, 1.5, n0 + 6.5); K.box('fabric', 0xa3a7b0, 6.4, 0.16, 4.8, -43, 3.1, n0 + 6.5); K.box('paint', 0x2f5c57, 1, 2.05, 0.08, -43, 1.02, n0 + 4.28); K.box('light', 0xffd9a0, 1.2, 0.1, 0.12, -43, 2.4, n0 + 4.26); warm.push([-43, 2.3, n0 + 3.9, 2]);
  for (const [x, s] of [[30, 1], [35.4, 0.86]]) { for (const a of [-1, 1]) for (const b of [-1, 1]) K.rod('metal', 0x565b64, [x + a * 1.1 * s, 0, n0 + 7 + b * 1.1 * s], [x + a * 1.1 * s, 2.6, n0 + 7 + b * 1.1 * s], 0.07, 6); K.cyl('metal', 0x9aa0a8, 1.7 * s, 1.7 * s, 2.5, x, 2.6, n0 + 7, 26); K.cyl('metal', 0x9aa0a8, 1.75 * s, 0.2, 0.6, x, 5.1, n0 + 7, 26); for (const y of [3.2, 4.4]) K.cyl('metal', 0x6b7078, 1.73 * s, 1.73 * s, 0.08, x, y, n0 + 7, 26); }
  for (let i = 0; i < 9; i++) { const x = -24 + i * 2.5 + (i > 4 ? 22 : 0), z = n0 + 8 + (i % 2) * 0.4; K.box('paint', 0xb9bdc4, 1.9, 1.25, 1.1, x, 0.8, z, 0, { r: 0.03 }); K.box('metal', 0x33363d, 1.6, 0.9, 0.03, x, 0.85, z - 0.56); K.cyl('metal', 0x2a2d33, 0.42, 0.42, 0.07, x - 0.4, 1.42, z, 16); K.cyl('metal', 0x2a2d33, 0.42, 0.42, 0.07, x + 0.5, 1.42, z, 16); } for (const [x, h] of [[-36, 9], [24, 11], [41, 7]]) { K.rod('metal', 0x8f949c, [x, 0, n0 + 9.6], [x, h, n0 + 9.6], 0.05, 6); for (let i = 0; i < 5; i++) K.rod('metal', 0x8f949c, [x - 0.9 + i * 0.12, h - 0.3 - i * 0.42, n0 + 9.6], [x + 0.9 - i * 0.12, h - 0.3 - i * 0.42, n0 + 9.6], 0.02, 4); }
  { const xs = [-40, -26, -12, 2, 16, 30, 44], z = n0 + 4.6; for (const x of xs) K.rod('metal', 0x2d3037, [x, 0, z], [x, 4.7, z], 0.05, 6); for (let i = 0; i < xs.length - 1; i++) { let p = null; for (let j = 0; j <= 14; j++) { const t = j / 14, q = [xs[i] + (xs[i + 1] - xs[i]) * t, 4.6 - 1.1 * 4 * t * (1 - t) * 0.8, z]; if (p) K.rod('metal', 0x14161a, p, q, 0.012, 4); p = q; if (j % 2) { K.put('light', 0xffc46a, new THREE.SphereGeometry(0.07, 8, 6).translate(q[0], q[1] - 0.09, q[2])); warm.push([q[0], q[1] - 0.09, q[2], 0.55]); } } } }
  // the landing place on the big table
  { const l = [new THREE.RingGeometry(3.45, 3.85, 56).rotateX(-Math.PI / 2).toNonIndexed().translate(9, 1.112, -4.4)], h = [[-1.25, 0, 0.62, 3.6], [1.25, 0, 0.62, 3.6], [0, 0, 2, 0.62]].map(([x, z, w, d]) => new THREE.PlaneGeometry(d, w).rotateX(-Math.PI / 2).toNonIndexed().translate(9 + z, 1.112, -4.4 + x)); [[0xffc71f, l], [0xf2f3f6, h]].forEach(([c, g]) => { const m = new THREE.Mesh(mergeGeos(g), new THREE.MeshStandardMaterial({ color: c, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 })); m.receiveShadow = true; m.userData.noAO = true; scene.add(m); }); }
  { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(su, 2)); g.computeVertexNormals(); const t = image('neon.webp'); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(1.75, 1.75, 1.75) })); m.userData.noAO = true; scene.add(far(m)); }
  if (!low) { glows(scene, pink, [0.15, 0.018, 0.08], 0); glows(scene, cyan, [0.014, 0.08, 0.125], 0); } glows(scene, warm);
  K.build(scene); dress(scene, time, { banners: 'nesw', share: 0.7 }); buildProps(scene, { fenceWest: true }); rims(scene); return {};
}

export const PLACES = { paris, gizeh, santorin, tokio };
