// Knitted beanie with a turned-up cuff, and a sewn bucket hat. Both are shaped round the heads as they were measured, each is one sheet.
// aK says where a point lies in the cloth. Beanie: rib (60 all round), metres along the rib, how much of the full width is left, 0 crown 1 cuff.
// Bucket: angle, metres from the seam at the band, metres to the far edge, 0 top 1 wall 2 brim 3 its underside. Below 0: the inside.
// The knitting and the needlework are drawn by surface.js.
import * as THREE from 'three';
import { once } from './body.js';
import { logos } from './surf.js';
import { mark } from './signs.js';

const PI = Math.PI, Z0 = -0.012, RIBS = 60, sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, back = (f) => 0.5 - 0.5 * Math.cos(f);
const GIRTH = [115, 114.5, 108.5, 95, 81.5, 74.5, 73, 73.5, 75.5, 79, 82.5, 85.5, 86.5]; // the widest of the heads where a hat sits, in mm, every 15 degrees from the forehead to the back
export const girth = (f) => { const a = Math.abs(Math.atan2(Math.sin(f), Math.cos(f))) / PI * 12, i = Math.min(11, Math.floor(a)), t = a - i, g = (k) => GIRTH[k < 0 ? -k : k > 12 ? 24 - k : k], p = g(i - 1), q = g(i), r = g(i + 1), s = g(i + 2); return 0.0005 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - s) * t * t + (3 * q - p - 3 * r + s) * t * t * t); };

// columns of points round the head, first and last at the back. Rows after a break start with an edge of their own
function sheet(N, column, breaks, swell) {
  const p = [], k = [], ix = []; let M = 0;
  for (let i = 0; i <= N; i++) { const c = column((i / N * 2 - 1) * PI); M = c.length; for (const [P, K] of c) { p.push(P[0], P[1], P[2]); k.push(K[0], K[1], K[2], K[3]); } }
  const cut = new Set(breaks(M)); for (let i = 0; i < N; i++) for (let j = 0; j < M - 1; j++) if (!cut.has(j)) { const a = i * M + j, b = a + M; ix.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aK', new THREE.Float32BufferAttribute(k, 4)); g.setIndex(ix); g.computeVertexNormals();
  const n = g.attributes.normal, a = new THREE.Vector3(), b = new THREE.Vector3(); for (let j = 0; j < M; j++) { a.fromBufferAttribute(n, j).add(b.fromBufferAttribute(n, N * M + j)).normalize(); n.setXYZ(j, a.x, a.y, a.z); n.setXYZ(N * M + j, a.x, a.y, a.z); }
  a.set(0, 0, 0); for (let i = 0; i <= N; i++) a.add(b.fromBufferAttribute(n, i * M + M - 1)); a.normalize(); for (let i = 0; i <= N; i++) n.setXYZ(i * M + M - 1, a.x, a.y, a.z); // the middle of the top
  if (swell) { const q = g.attributes.position; for (let i = 0; i < q.count; i++) { const d = swell(k[i * 4], k[i * 4 + 2], k[i * 4 + 3]); q.setXYZ(i, q.getX(i) + n.getX(i) * d, q.getY(i) + n.getY(i) * d, q.getZ(i) + n.getZ(i) * d); } }
  return g;
}

// ---------------------------------------------------------------- beanie
const BY = 0.045, BH = 0.081, BN = 2 / 2.2, IN = -0.0025, OUT = 0.0062, rim = (z) => 0.0255 + 0.15 * z;
const hood = (f) => girth(f) + 0.0035 + 0.002 * back(f);
const dome = (f, t, R = hood(f)) => { const c = t > 0 ? Math.pow(Math.max(0, Math.cos(t)), BN) : 1 - 14 * t * t, k = t > 0 ? Math.pow(Math.sin(t), BN) : 0; return [Math.sin(f) * R * c, BY + (t > 0 ? BH * k : t), Z0 - 0.012 * k * k * (3 - 2 * k) + Math.cos(f) * R * c, c]; };
const rib = (u) => 1 - sm(0.42, 0.92, Math.abs(u - Math.round(u)) * 2);
export const beanie = (q = 1) => once('beanie' + q, () => {
  const fine = q > 1, N = fine ? RIBS * 4 : 2 * Math.round(48 * q), mc = Math.round(6 * q), mk = Math.round(13 * q), mf = Math.max(3, Math.round(5 * q)), P = new THREE.Vector3(), T = new THREE.Vector3(), F = new THREE.Vector3();
  return sheet(N, (f) => {
    const t0 = rim(Z0 + Math.cos(f) * hood(f)) - BY, S = [[0, dome(f, t0), t0]]; for (let i = 1; i <= 46; i++) { const t = i < 7 ? t0 * (1 - i / 6) : (i - 6) / 40 * PI / 2, a = S[i - 1][1], b = dome(f, t); S.push([S[i - 1][0] + Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), b, t]); }
    const end = S[46][0], h = 0.0485 + 0.0025 * Math.cos(f) + 0.0011 * Math.sin(3 * f + 0.7), u = (f / PI * 0.5 + 0.5) * RIBS, rows = [];
    const at = (s, d, v, zone) => { let i = 1; while (i < 46 && S[i][0] < s) i++; const w = Math.min(1, Math.max(0, (s - S[i - 1][0]) / (S[i][0] - S[i - 1][0]))), t = S[i - 1][2] + (S[i][2] - S[i - 1][2]) * w, a = dome(f, t), e = 1e-3, b = dome(f, t + e), c = dome(f, t - e), l = dome(f + e, t), r = dome(f - e, t); T.set(b[0] - c[0], b[1] - c[1], b[2] - c[2]); F.set(l[0] - r[0], l[1] - r[1], l[2] - r[2]); if (F.lengthSq() < 1e-14) P.set(0, 1, 0); else P.crossVectors(T, F).normalize(); if (P.x * Math.sin(f) + P.z * Math.cos(f) + P.y < 0) P.negate(); rows.push([[a[0] + P.x * d, a[1] + P.y * d, a[2] + P.z * d], [u, v, zone === 0 ? a[3] : 1, zone]]); };
    at(0.024, IN, 0, -1); at(0.009, IN, 0, -1); const o = (OUT - IN) / 2;
    for (let i = 0; i <= mf; i++) { const a = i / mf * PI; at(o - Math.sin(a) * o * 0.95, IN + (1 - Math.cos(a)) * o, o - Math.sin(a) * o, a < 0.8 ? -1 : 1); }
    for (let i = 1; i <= mc; i++) { const s = o + (h - 0.003 - o) * i / mc; at(s, OUT + 0.0014 * Math.sin(s / h * PI), s, 1); }
    at(h - 0.0007, OUT - 0.0002, h - 0.0007, 1); at(h, OUT - 0.0018, h, 1); if (q > 0.5) at(h - 0.0004, OUT - 0.0037, h + 0.0018, 1); // the end of the cuff
    for (let i = 0; i <= mk; i++) { const s = i ? h + (end - h) * i / mk : h - 0.006, l = s - h, w = sm(0, 0.03, l) * sm(0, 0.03, end - s); at(s, w * (0.0017 * Math.sin(4 * f + 1.3 + 2 * Math.sin(f + 0.4) + l * 38) + 0.0011 * Math.sin(7 * f - 0.8 + l * 55)) + 0.003 * back(f) * Math.sin(PI * Math.min(1, Math.max(0, l / 0.07))), l, 0); }
    return rows;
  }, () => [], fine ? (u, w, zone) => { if (zone < 0) return 0; const a = sm(0.66, 0.54, w), b = sm(0.34, 0.27, w); return 0.0011 * w * (rib(u) * (1 - a) + rib(u / 2) * a * (1 - b) + rib(u / 4) * b); } : null);
});

// ---------------------------------------------------------------- bucket hat
const band = (f) => girth(f) + 0.0045 + 0.0015 * back(f), TOP = 0.1195, seat = (z) => 0.0425 + 0.06 * z;
export const bucket = (q = 1) => once('bucket' + q, () => {
  const N = 2 * Math.round(42 * q), mb = Math.round(8 * q), mw = Math.round(7 * q), mt = Math.round(5 * q);
  return sheet(N, (f) => {
    const R = band(f), sa = Math.sin(f), ca = Math.cos(f), yb = seat(Z0 + ca * R), L = 0.051 + 0.003 * Math.cos(2 * f), a0 = 0.63 + 0.17 * sa * sa, lift = 0.0042 * Math.sin(2 * f + 0.6) + 0.0026 * Math.sin(3 * f + 2), rows = [], put = (r, y, v, e, zone) => rows.push([[sa * r, y, Z0 + ca * r], [f, v, e, zone]]);
    const brim = (w, d, v, zone) => { let r = R, y = yb; const n = 12; for (let i = 0; i < n; i++) { const a = a0 - 0.2 * w * (i + 0.5) / n; r += Math.cos(a) * L * w / n; y -= Math.sin(a) * L * w / n; } const a = a0 - 0.2 * w; put(r + Math.sin(a) * d, y + lift * w * w + Math.cos(a) * d, v, L - v, zone); };
    const hw = TOP - yb, wall = (k) => R * (1 - 0.185 * Math.pow(k, 1.25)) + 0.0022 * Math.sin(PI * k) + Math.sin(PI * k) * (0.0014 * Math.sin(3 * f + 1 + k * 3) + 0.0009 * Math.sin(5 * f + 2 - k * 4));
    for (const k of [0.32, 0.18, 0.05]) put(wall(k) - 0.0022, yb + hw * k, 0, 0, -1);
    for (let i = 0; i <= mb; i++) brim(i / mb, -0.0011, L * i / mb, 3);
    brim(1.018, -0.0006, L, 2); brim(1.024, 0, L, 2); brim(1.018, 0.0006, L, 2); for (let i = mb; i >= 0; i--) brim(i / mb, 0.0011, L * i / mb, 2);
    for (let i = 0; i <= mw; i++) { const k = i / mw; put(wall(k) + 0.0006, yb + hw * k * 0.985 + 0.0004, hw * k, hw * (1 - k), 1); } const rt = wall(1);
    put(rt + 0.0012, TOP + 0.0004, hw, 0, 1); put(rt + 0.0002, TOP + 0.0017, hw, 0, 1); // the seam round the top stands up a little
    put(rt + 0.0002, TOP + 0.0017, 0, 0, 0); for (let i = 0; i <= mt; i++) { const k = 1 - i / mt; put((rt - 0.0006) * k, TOP + 0.0009 + 0.0045 * (1 - k * k) + 0.0012 * k * (1 - k) * 4 * Math.sin(3 * f + 0.5), rt * (1 - k), 0, 0); }
    return rows;
  }, (M) => [M - mt - 3, M - mt - mw - 6]);
});

/** where hair is cut off below the cloth, as in cap.js: height, slope along z, 0: no fringe */
export const HATCUT = { beanie: [0.0275, 0.15, 0], bucket: [0.04, 0.06, 0] };
/** hair lies flat under the rim and bulges out again below it */
export const pressedBy = (g, key, kind) => once('press' + kind + key, () => {
  const o = g.clone(), p = o.attributes.position, C = HATCUT[kind];
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), up = y - (C[0] - 0.003 + z * C[1]), R = girth(Math.atan2(x, z - Z0)) + (kind === 'beanie' ? 0.005 : 0.0025) + Math.max(0, -up) * 0.9, d = Math.hypot(x, z - Z0), q = d / R; if (q < 0.9) continue; const k = (0.9 + 0.1 * (1 - Math.exp(-(q - 0.9) / 0.1))) / q; p.setX(i, x * k); p.setZ(i, Z0 + (z - Z0) * k); }
  return o;
});
/** the mark: [brand, colour, width in metres, colour of the woven label below it]; without a label it is stitched straight onto the cloth */
export function label(U, m) {
  if (!m) return 0; const [i, col, w = 0.03, patch] = m, L = mark(i); U.uMark = { value: logos() }; U.uMkL = { value: new THREE.Vector4(...L) }; U.uMkP = { value: new THREE.Vector4(w, w * L[3] / L[2], 0, L[2] * 2048 / w) }; U.uMkC = { value: new THREE.Color(col) }; U.uMkB = { value: new THREE.Color(patch ?? 0) }; return patch == null ? 1 : 2;
}
