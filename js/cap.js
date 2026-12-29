// Baseball cap, worn backwards and sewn like a real one: six panels, an arch over the strap at the forehead, a hem that folds
// inwards, a curved peak and a button. One mesh. aV says what a point belongs to: 0 cloth, below 0 the inside,
// 1 + distance from the edge of the peak (3 + for its underside), 10 the strap, 20 the button. The needlework is drawn by surface.js.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { once } from './body.js';
import { logos } from './surf.js';
import { mark } from './signs.js';

const RX = 0.0825, RF = 0.1095, RB = 0.0955, TOP = 0.09, Y0 = 0.04, Z0 = -0.012, RIM = 0.034, HEM = 0.0024, PI = Math.PI, V = (x, y, z) => new THREE.Vector3(x, y, z);
export const ARCH = { a: 0.3738, w: 0.04, h: 0.033 }; // half width as an angle and in metres, height
const pw = (f) => 2 / (2.22 - 0.22 * Math.cos(f)); // the front panels stand up straighter than the back ones
export const surf = (f, t) => { const c = Math.cos(f), s = Math.sin(f), k = pw(f), up = Math.max(0, t), r = (1 + 0.006 * Math.cos(6 * f) * Math.cos(up)) * Math.pow(Math.max(0, Math.cos(up)), k) / Math.pow(Math.pow(Math.abs(s) / RX, 2.2) + Math.pow(Math.abs(c) / (c > 0 ? RF : RB), 2.2), 1 / 2.2); return V(s * r, Y0 + (t < 0 ? TOP * t : TOP * Math.pow(Math.sin(t), k)), Z0 + c * r); };
const start = (f) => { const u = f / ARCH.a, y = RIM + (Math.abs(u) < 1 ? ARCH.h * Math.sqrt(1 - u * u) : 0) - Y0; return y < 0 ? y / TOP : Math.asin(Math.pow(y / TOP, 1 / pw(f))); };
const geo = (p, v, ix) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aV', new THREE.Float32BufferAttribute(v, 1)); g.setIndex(ix); g.computeVertexNormals(); return g; };

function crown(q) {
  const na = 2 * Math.round(11 * q), nb = 6 * Math.round(10 * q), M = Math.round(15 * q), F = [], p = [], v = [], ix = [];
  for (let i = 0; i < na; i++) F.push(ARCH.a * Math.sin((i / na - 0.5) * PI)); for (let i = 0; i < nb; i++) F.push(ARCH.a + (2 * PI - 2 * ARCH.a) * i / nb);
  const N = F.length, E = F.map((f) => surf(f, start(f > PI ? f - 2 * PI : f))), R = 6 + M, put = (P, k) => { p.push(P.x, P.y, P.z); v.push(k); };
  for (let i = 0; i < N; i++) { const f = F[i], t0 = start(f > PI ? f - 2 * PI : f), e = E[i], d = 1e-3, T = surf(f, t0 + d).sub(surf(f, t0)), n = surf(f + d, t0 + 0.02).sub(surf(f - d, t0 + 0.02)).cross(surf(f, t0 + 0.02 + d).sub(surf(f, t0 + 0.02 - d))).normalize(), L = E[(i + 1) % N].clone().sub(E[(i + N - 1) % N]), I = n.clone().cross(L).normalize(); if (n.dot(V(e.x, 0, e.z - Z0)) < 0) n.negate(); if (I.dot(T) < 0) I.negate();
    const at = (a, b) => e.clone().addScaledVector(n, a).addScaledVector(I, b); put(at(-HEM - 0.0012, 0.017), -1); put(at(-HEM, 0.008), -1); // the sweatband behind the hem
    for (let k = 4; k > 0; k--) { const a = k / 4 * PI; put(at((Math.cos(a) - 1) * HEM / 2, -Math.sin(a) * HEM / 2), k > 2 ? -1 : 0); }
    for (let j = 0; j < M; j++) { const u = j / M; put(surf(f, t0 + (PI / 2 - t0) * u), 0); } }
  const top = N * R; put(V(0, Y0 + TOP, Z0), 0);
  for (let i = 0; i < N; i++) { const a = i * R, b = (i + 1) % N * R; for (let j = 0; j < R - 1; j++) ix.push(a + j, b + j, a + j + 1, b + j, b + j + 1, a + j + 1); ix.push(a + R - 1, b + R - 1, top); }
  return geo(p, v, ix);
}
// the strap closes the arch: flush with the cloth in the middle, its ends run in behind it
function strap(q) {
  const N = Math.round(22 * q), S = [[-0.0079, -0.001], [-0.0076, 0], [-0.0066, 0.0005], [0.0066, 0.0005], [0.0076, 0], [0.0079, -0.001], [0.006, -0.0014], [-0.006, -0.0014]], p = [], v = [], ix = [];
  for (let i = 0; i <= N; i++) { const f = (i / N * 2 - 1) * 0.5, w = Math.min(1, Math.max(0, (Math.abs(f) - 0.2) / 0.11)), e = surf(f, 0), r = Math.hypot(e.x, e.z - Z0) - 0.0004 - (HEM + 0.001) * w * w * (3 - 2 * w); for (const [y, o] of S) { const k = (r + o) / Math.hypot(e.x, e.z - Z0); p.push(e.x * k, 0.0428 + y, Z0 + (e.z - Z0) * k); v.push(10); } }
  for (let i = 0; i < N; i++) for (let j = 0; j < 8; j++) { const a = i * 8 + j, b = i * 8 + (j + 1) % 8; ix.push(a, a + 8, b, b, a + 8, b + 8); }
  return geo(p, v, ix);
}
// curved board, attached to the crown at the back of the head
function peak(q) {
  const U = 2 * Math.round(16 * q), W = Math.round(12 * q), p = [], v = [], ix = [], len = (u) => 0.074 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(u), 3.2)), 0.55);
  const f = (u, w) => { const a = u * 1.09, e = len(u), x = Math.sin(a) * (RX - 0.0015 + w * e * 0.36); return V(x, 0.0415 - 16 * x * x * (0.12 + 0.1 * w) - w * e * 0.22, Z0 - Math.cos(a) * (RB - 0.003) - w * e); };
  for (const s of [1, -1]) for (let i = 0; i <= U; i++) for (let j = 0; j <= W; j++) { const u = Math.sin((i / U - 0.5) * PI), w = 1 - Math.pow(1 - j / W, 1.6), c = f(u, w), d = (1 - w) * len(u); c.y += s * 0.0021 * Math.sqrt(Math.min(1, d / 0.0028) * 0.75 + 0.25); p.push(c.x, c.y, c.z); v.push((s > 0 ? 1 : 3) + d * 10); }
  const n = (U + 1) * (W + 1), at = (i, j, s) => s * n + i * (W + 1) + j; for (let i = 0; i < U; i++) { for (let j = 0; j < W; j++) ix.push(at(i, j, 0), at(i, j + 1, 0), at(i + 1, j, 0), at(i + 1, j, 0), at(i, j + 1, 0), at(i + 1, j + 1, 0), at(i, j, 1), at(i + 1, j, 1), at(i, j + 1, 1), at(i + 1, j, 1), at(i + 1, j + 1, 1), at(i, j + 1, 1)); ix.push(at(i, W, 0), at(i, W, 1), at(i + 1, W, 0), at(i + 1, W, 0), at(i, W, 1), at(i + 1, W, 1)); }
  return geo(p, v, ix);
}
const button = (q) => { const g = new THREE.SphereGeometry(0.0078, Math.round(12 * q), Math.round(8 * q)).scale(1, 0.55, 1).translate(0, Y0 + TOP + 0.0004, Z0); g.deleteAttribute('uv'); g.setAttribute('aV', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(20), 1)); return g; };
export const cap = (q = 1) => once('cap' + q, () => mergeGeometries([crown(q), strap(q), peak(q), button(q)]));
/** the stitched mark on the front panels: [brand, colour, width in metres, colour of the patch below it] */
export function badge(U, m) {
  if (!m) return 0; const [i, col, w = 0.05, patch] = m, L = patch == null ? mark(i) : [(i % 4) / 4, 1 - ((i >> 2) + 1) / 4, 0.25, 0.25];
  U.uMark = { value: logos() }; U.uMkL = { value: new THREE.Vector4(...L) }; U.uMkP = { value: new THREE.Vector4(w, w * L[3] / L[2], 0.044, L[2] * 2048 / w) }; U.uMkC = { value: new THREE.Color(col) }; U.uMkB = { value: new THREE.Color(patch ?? 0) }; return patch == null ? 1 : 2;
}

/** how the cap sits: scale, position and tilt (the back a little lower) */
export const SIT = { s: [1.0, 1.03, 1.09], p: [0, -0.0055, 0.002], tilt: -0.055 };
/** where hair is cut off below the cloth: height at the middle, slope along z, 0: no fringe */
export const CUT = [(RIM + 0.002) * SIT.s[1] + SIT.p[1], -Math.tan(SIT.tilt), 0];
/** hair lies flat under the hem and bulges out again below it */
export const pressed = (g, key) => once('press' + key, () => {
  const o = g.clone(), p = o.attributes.position, z0 = Z0 * SIT.s[2] + SIT.p[2];
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), up = y - (CUT[0] - 0.0021 + z * CUT[1]), f = Math.atan2(x / SIT.s[0], (z - z0) / SIT.s[2]), e = surf(f, -0.03), R = Math.hypot(e.x * SIT.s[0], (e.z - Z0) * SIT.s[2]) - 0.0062 + Math.max(0, -up) * 0.9, d = Math.hypot(x, z - z0), q = d / R; if (q < 0.9) continue; const k = (0.9 + 0.1 * (1 - Math.exp(-(q - 0.9) / 0.1))) / q; p.setX(i, x * k); p.setZ(i, z0 + (z - z0) * k); }
  return o;
});
