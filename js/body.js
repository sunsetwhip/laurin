// Sculpted rider: signed-distance shapes -> surface nets -> skinned meshes with smooth joints.
import * as THREE from 'three';
import { noise2 } from './noise.js';
import { CLOTH } from './cloth.js';
import { evenBack, four, hemOver, kneeWeights, links, pivots, shirtWeights } from './skinning.js';

const mix = (a, b, t) => a + (b - a) * t;
const cl = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };
const smax = (a, b, k) => -smin(-a, -b, k);
// tapered capsule and ellipsoid distances
function cone(x, y, z, A, B, r0, r1) {
  const vx = B[0] - A[0], vy = B[1] - A[1], vz = B[2] - A[2];
  const t = cl(((x - A[0]) * vx + (y - A[1]) * vy + (z - A[2]) * vz) / (vx * vx + vy * vy + vz * vz));
  const a = x - A[0] - vx * t, b = y - A[1] - vy * t, c = z - A[2] - vz * t; return Math.sqrt(a * a + b * b + c * c) - mix(r0, r1, t);
}
function ell(x, y, z, cx, cy, cz, rx, ry, rz) {
  const px = (x - cx) / rx, py = (y - cy) / ry, pz = (z - cz) / rz;
  const qx = px / rx, qy = py / ry, qz = pz / rz, k0 = Math.sqrt(px * px + py * py + pz * pz), k1 = Math.sqrt(qx * qx + qy * qy + qz * qz);
  return k1 < 1e-6 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
}

// ---------------------------------------------------------------- surface nets (smooth watertight mesh from a distance field)
// the point closest to all planes through the crossings of one cell, held a little by their middle and never outside the cell
const cut = new Float64Array(72), at3 = [0, 0, 0];
function meet(n, mx, my, mz) {
  const L = 0.06; let a = L, b = 0, c = 0, d = L, e = 0, f = L, u = 0, v = 0, w = 0;
  for (let i = 0; i < n * 6; i += 6) { const x = cut[i + 3], y = cut[i + 4], z = cut[i + 5], r = x * (cut[i] - mx) + y * (cut[i + 1] - my) + z * (cut[i + 2] - mz); a += x * x; b += x * y; c += x * z; d += y * y; e += y * z; f += z * z; u += x * r; v += y * r; w += z * r; }
  const A = d * f - e * e, B = c * e - b * f, C = b * e - c * d, q = 1 / (a * A + b * B + c * C);
  at3[0] = cl(mx + q * (A * u + B * v + C * w)); at3[1] = cl(my + q * (B * u + (a * f - c * c) * v + (b * c - a * e) * w)); at3[2] = cl(mz + q * (C * u + (b * c - a * e) * v + (a * d - b * b) * w)); return at3;
}
let DETAIL = 1;
export const setDetail = (f) => { DETAIL = f; }, getDetail = () => DETAIL; // >1 = coarser mesh for phones
// crisp: every point goes where the planes of its cell meet, so hard edges come out as straight lines instead of a saw
export function sculpt(sdf, bb, h, crisp, light = sdf) { // light: the form its normals are taken from
  const [x0, y0, z0, x1, y1, z1] = bb, [hx, hy, hz] = (Array.isArray(h) ? h : [h, h, h]).map((v) => v * DETAIL);
  const nx = Math.ceil((x1 - x0) / hx) + 1, ny = Math.ceil((y1 - y0) / hy) + 1, nz = Math.ceil((z1 - z0) / hz) + 1;
  const F = new Float32Array(nx * ny * nz), sy = nx, sz = nx * ny, far = 2.2 * (1.5 * Math.sqrt(hx * hx + hy * hy + hz * hz) + Math.max(hx, hy, hz));
  // blocks of 4 x 4 x 4: where the middle is far from the surface only the side counts
  for (let K = 0; K < nz; K += 4) for (let J = 0; J < ny; J += 4) for (let L = 0; L < nx; L += 4) {
    const m = sdf(x0 + (L + 1.5) * hx, y0 + (J + 1.5) * hy, z0 + (K + 1.5) * hz), skip = m > far || m < -far, k1 = Math.min(K + 4, nz), j1 = Math.min(J + 4, ny), l1 = Math.min(L + 4, nx);
    for (let k = K; k < k1; k++) for (let j = J; j < j1; j++) for (let l = L, i = l + j * sy + k * sz; l < l1; l++, i++) F[i] = skip ? m : sdf(x0 + l * hx, y0 + j * hy, z0 + k * hz);
  }
  const id = new Int32Array(F.length).fill(-1), pos = [], idx = [], seen = crisp && new Map(), ge = Math.min(hx, hy, hz) * 0.02;
  // direction of the surface where it crosses an edge of the grid, in cells; four cells share it
  const dir = (key, x, y, z) => { let n = seen.get(key); if (!n) { const a = (sdf(x + ge, y, z) - sdf(x - ge, y, z)) * hx, b = (sdf(x, y + ge, z) - sdf(x, y - ge, z)) * hy, c = (sdf(x, y, z + ge) - sdf(x, y, z - ge)) * hz, q = 1 / (Math.sqrt(a * a + b * b + c * c) || 1); seen.set(key, n = [a * q, b * q, c * q]); } return n; };
  const off = [0, 1, sy, sy + 1, sz, sz + 1, sz + sy, sz + sy + 1];
  const E = [[0, 1], [0, 2], [0, 4], [1, 3], [1, 5], [2, 3], [2, 6], [3, 7], [4, 5], [4, 6], [5, 7], [6, 7]];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let l = 0; l < nx - 1; l++) {
    const c = l + j * sy + k * sz; let m = 0;
    for (let e = 0; e < 8; e++) if (F[c + off[e]] < 0) m |= 1 << e;
    if (m === 0 || m === 255) continue;
    let px = 0, py = 0, pz = 0, n = 0;
    for (const [a, b] of E) {
      if (((m >> a) & 1) === ((m >> b) & 1)) continue;
      const fa = F[c + off[a]], fb = F[c + off[b]], t = fa / (fa - fb), ux = mix(a & 1, b & 1, t), uy = mix((a >> 1) & 1, (b >> 1) & 1, t), uz = mix(a >> 2, b >> 2, t);
      px += ux; py += uy; pz += uz; if (crisp) { const v = dir((c + off[a]) * 3 + ((b - a) >> 1), x0 + (l + ux) * hx, y0 + (j + uy) * hy, z0 + (k + uz) * hz), o = n * 6; cut[o] = ux; cut[o + 1] = uy; cut[o + 2] = uz; cut[o + 3] = v[0]; cut[o + 4] = v[1]; cut[o + 5] = v[2]; } n++;
    }
    px /= n; py /= n; pz /= n; if (crisp) [px, py, pz] = meet(n, px, py, pz);
    id[c] = pos.length / 3; pos.push(x0 + (l + px) * hx, y0 + (j + py) * hy, z0 + (k + pz) * hz);
  }
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let l = 1; l < nx - 1; l++) {
    const c = l + j * sy + k * sz, s = F[c] < 0;
    if (s !== F[c + 1] < 0) quad(id[c - sy - sz], id[c - sz], id[c], id[c - sy], !s);
    if (s !== F[c + sy] < 0) quad(id[c - 1 - sz], id[c - 1], id[c], id[c - sz], !s);
    if (s !== F[c + sz] < 0) quad(id[c - 1 - sy], id[c - sy], id[c], id[c - 1], !s);
  }
  const N = new Float32Array(pos.length), e = Math.min(hx, hy, hz) * 0.5;
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i], y = pos[i + 1], z = pos[i + 2];
    const gx = light(x + e, y, z) - light(x - e, y, z), gy = light(x, y + e, z) - light(x, y - e, z), gz = light(x, y, z + e) - light(x, y, z - e);
    const q = 1 / (Math.sqrt(gx * gx + gy * gy + gz * gz) || 1); N[i] = gx * q; N[i + 1] = gy * q; N[i + 2] = gz * q;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3));
  g.setIndex(idx);
  return g;
}

// ---------------------------------------------------------------- rest skeleton (metres, facing +z; F = right side x<0, B = left side x>0)
const AD = [0.6, -0.8, 0]; // rest arm direction (A pose)
const J = {
  pelvis: [0, 0.95, 0], chest: [0, 1.41, 0], neck: [0, 1.47, 0], head: [0, 1.63, 0.02],
};
for (const [n, s] of [['F', -1], ['B', 1]]) {
  J['hip' + n] = [s * 0.09, 0.91, 0]; J['knee' + n] = [s * 0.09, 0.47, 0]; J['ank' + n] = [s * 0.09, 0.04, 0];
  J['sho' + n] = [s * 0.19, 1.36, 0];
  J['elb' + n] = [s * (0.19 + AD[0] * 0.29), 1.36 + AD[1] * 0.29, 0];
  J['wri' + n] = [s * (0.19 + AD[0] * 0.56), 1.36 + AD[1] * 0.56, 0];
}
// bone: origin, end (for weights), rest direction
export const BONES = [
  ['pelvis', J.pelvis, [0, 0.99, 0]], ['spine', [0, 1.06, 0], [0, 1.2, 0]], ['chest', J.chest, [0, 1.3, 0]], ['head', J.head, [0, 1.56, 0.01]],
  ['thighF', J.hipF, J.kneeF], ['shinF', J.kneeF, J.ankF], ['thighB', J.hipB, J.kneeB], ['shinB', J.kneeB, J.ankB],
  ['upF', J.shoF, J.elbF], ['loF', J.elbF, J.wriF], ['upB', J.shoB, J.elbB], ['loB', J.elbB, J.wriB],
];
const BI = Object.fromEntries(BONES.map((b, i) => [b[0], i]));
export const NAMES = [...BONES.map((b) => b[0]), 'handF', 'handB'];
export const REST_ARM = { F: new THREE.Vector3(-AD[0], AD[1], 0).normalize(), B: new THREE.Vector3(AD[0], AD[1], 0).normalize() };

function addSkin(g, names, pw = 6, soft = null) {
  const p = g.attributes.position, n = p.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4);
  const NAMES_ = Object.fromEntries(names.map((k) => [BI[k], k]));
  const bs = names.map((k) => [BI[k], BONES[BI[k]][1], BONES[BI[k]][2]]);
  for (let i = 0; i < n; i++) {
    const w = bs.map(([b, a, e]) => [b, 1 / Math.pow(Math.max(0.012, cone(p.getX(i), p.getY(i), p.getZ(i), a, e, 0, 0)), pw) * (soft?.[NAMES_[b]] ?? 1)]).sort((a, b) => b[1] - a[1]).slice(0, 4);
    const s = w.reduce((q, v) => q + v[1], 0);
    w.forEach(([b, v], j) => { si[i * 4 + j] = b; sw[i * 4 + j] = v / s; });
  }
  g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  return g;
}

// ---------------------------------------------------------------- shapes
const S = (n) => (n === 'F' ? -1 : 1);
const fold = (x, y, z, f, a) => (noise2(x * f + z * f * 0.7, y * f * 0.55 + z * f * 0.4) + 0.5 * noise2(x * f * 2.1 - z * f, y * f * 1.3)) * a;
// param along a segment 0..1
function along(x, y, z, A, B) { const vx = B[0] - A[0], vy = B[1] - A[1], vz = B[2] - A[2]; return ((x - A[0]) * vx + (y - A[1]) * vy + (z - A[2]) * vz) / (vx * vx + vy * vy + vz * vz); }

function shirtSdf(hoodie) {
  const o = hoodie ? 0.021 : 0.011, armEnd = hoodie ? 1.94 : 0.62;
  return (x, y, z) => {
    const ax = Math.abs(x), n = x < 0 ? 'F' : 'B';
    let d = ell(ax, y, z, 0, 1.29, 0.0, 0.158, 0.2, 0.112);
    d = smin(d, ell(ax, y, z, 0.07, 1.345, 0.045, 0.085, 0.075, 0.07), 0.05);         // chest
    d = smin(d, ell(ax, y, z, 0.085, 1.33, -0.055, 0.085, 0.11, 0.055), 0.05);        // shoulder blades
    d = smin(d, cone(ax, y, z, [0, 1.4, -0.005], [0.17, 1.375, -0.005], 0.06, 0.062), 0.05);
    d = smin(d, cone(ax, y, z, [0.03, 1.475, -0.018], [0.13, 1.415, -0.012], 0.034, 0.036), 0.05);
    d = smin(d, ell(ax, y, z, 0, 1.09, 0.002, 0.143, 0.17, 0.1), 0.08);
    d = smin(d, ell(ax, y, z, 0, 0.93, -0.004, 0.172, 0.13, 0.133), 0.09);            // falls over the hips
    // sleeve
    const sh = J['sho' + n], el = J['elb' + n], wr = J['wri' + n];
    let a = cone(x, y, z, sh, el, 0.058, hoodie ? 0.05 : 0.066);
    if (hoodie) a = smin(a, cone(x, y, z, el, wr, 0.05, 0.042), 0.02);
    const t = hoodie && along(x, y, z, sh, el) > 1 ? 1 + along(x, y, z, el, wr) : along(x, y, z, sh, el);
    a = smax(a, (t - armEnd) * 0.28, 0.006);
    d = smin(d, a, 0.045) - o;
    // folds: stronger at the waist, armpits and elbows
    const wst = Math.exp(-(((y - 1.0) / 0.13) ** 2)), arm = Math.exp(-(((ax - 0.17) / 0.07) ** 2 + ((y - 1.28) / 0.1) ** 2));
    d += fold(x, y, z, 7, 0.0012 + 0.003 * wst + 0.0022 * arm + (hoodie ? 0.002 : 0));
    d = smax(d, (hoodie ? 0.9 : 0.845) - y, 0.008);
    if (hoodie) {
      d = smin(d, ell(ax, y, z, 0, 1.47, -0.085, 0.105, 0.075, 0.06), 0.04);           // hood lying on the back
      d = smin(d, ell(ax, y, z, 0, 0.915, 0, 0.166, 0.03, 0.126), 0.015);              // waistband
      d = smin(d, smax(ell(ax, y, z, 0, 1.03, 0.1, 0.12, 0.075, 0.035), -0.2, 0.01), 0.01); // pocket
    }
    // neck opening
    return smax(d, -cone(x, y, z, [0, 1.485, 0.012], [0, 1.6, 0.02], 0.062, 0.09), 0.012);
  };
}
function pantsSdf(shorts) {
  return (x, y, z) => {
    const ax = Math.abs(x);
    let d = ell(ax, y, z, 0, 0.955, -0.004, 0.155, 0.12, 0.114);
    d = smin(d, ell(ax, y, z, 0.07, 0.89, -0.048, 0.085, 0.09, 0.08), 0.05);
    let l = cone(ax, y, z, [0.092, 0.9, 0], [0.095, shorts ? 0.5 : 0.47, 0.002], 0.09, shorts ? 0.083 : 0.07);
    if (!shorts) {
      l = smin(l, cone(ax, y, z, [0.095, 0.47, 0.002], [0.093, 0.05, 0], 0.069, 0.062), 0.03);
    }
    l = Math.max(l, 0.004 - ax); // keep the legs apart
    d = smin(d, l, 0.055);
    const kn = Math.exp(-(((y - 0.5) / 0.09) ** 2)), hip = Math.exp(-(((y - 0.84) / 0.07) ** 2)), hem = shorts ? 0 : Math.exp(-(((y - 0.1) / 0.07) ** 2));
    d += fold(x + 3, y, z, 9, 0.002 + 0.003 * (kn + hip) + 0.005 * hem);
    return smax(smax(d, (shorts ? 0.475 : 0.035) - y, 0.008), y - 1.02, 0.01);
  };
}
function armSdf(n) {
  const sh = J['sho' + n], el = J['elb' + n], wr = J['wri' + n];
  const p = (A, B, t, dz) => [mix(A[0], B[0], t), mix(A[1], B[1], t), dz];
  const b0 = p(sh, el, 0.3, 0.012), b1 = p(sh, el, 0.75, 0.01), f0 = p(el, wr, 0.12, 0.004), f1 = p(el, wr, 0.5, 0);
  return (x, y, z) => {
    let d = cone(x, y, z, sh, el, 0.046, 0.036);
    d = smin(d, cone(x, y, z, b0, b1, 0.038, 0.034), 0.02);
    d = smin(d, cone(x, y, z, el, wr, 0.036, 0.0255), 0.02);
    d = smin(d, cone(x, y, z, f0, f1, 0.035, 0.032), 0.02);
    return smax(d, (0.7 - along(x, y, z, sh, el)) * 0.28, 0.005);
  };
}
function legSdf(n, sock = false) {
  const s = S(n), k = [s * 0.09, 0.47, 0.004], a = [s * 0.09, 0.05, -0.004];
  return (x, y, z) => {
    let d = cone(x, y, z, [s * 0.09, 0.64, 0], k, 0.068, 0.05);
    d = smin(d, ell(x, y, z, s * 0.09, 0.475, 0.022, 0.04, 0.045, 0.034), 0.02);      // kneecap
    d = smin(d, cone(x, y, z, k, a, 0.045, 0.033), 0.02);
    d = smin(d, cone(x, y, z, [s * 0.092, 0.4, -0.022], [s * 0.09, 0.26, -0.016], 0.04, 0.034), 0.03); // calf
    if (!sock) return smax(d, 0.03 - y, 0.004);
    d -= 0.005 + 0.0015 * Math.sin(y * 520) * cl((y - 0.13) * 40);
    return smax(smax(d, y - 0.185, 0.006), 0.062 - y, 0.004);
  };
}
const neckSdf = (x, y, z) => smax(smin(cone(x, y, z, [0, 1.42, -0.014], [0, 1.6, 0.008], 0.058, 0.053), cone(Math.abs(x), y, z, [0.018, 1.45, 0.035], [0.05, 1.56, -0.005], 0.014, 0.014), 0.02), 1.4 - y, 0.01);

export function headSdf(x, y, z) {
  const ax = Math.abs(x);
  let d = ell(ax, y, z, 0, 0.022, -0.012, 0.077, 0.096, 0.097);
  d = smin(d, ell(ax, y, z, 0, -0.045, 0.028, 0.06, 0.062, 0.058), 0.045);
  d = smin(d, cone(ax, y, z, [0, -0.096, 0.06], [0.05, -0.066, 0.0], 0.019, 0.016), 0.03);  // jawline
  d = smin(d, ell(ax, y, z, 0.043, -0.016, 0.06, 0.022, 0.018, 0.02), 0.03);              // cheekbone
  d = smin(d, cone(ax, y, z, [0, 0.028, 0.084], [0.042, 0.03, 0.07], 0.011, 0.01), 0.02);   // brow
  d = smax(d, -ell(ax, y, z, 0.031, 0.007, 0.096, 0.02, 0.013, 0.016), 0.02);             // eye socket
  d = smin(d, cone(ax, y, z, [0, 0.014, 0.084], [0, -0.025, 0.0985], 0.0075, 0.0095), 0.014); // nose
  d = smin(d, ell(ax, y, z, 0.011, -0.03, 0.093, 0.008, 0.007, 0.01), 0.008);
  d = smin(d, ell(ax, y, z, 0, -0.0575, 0.08, 0.023, 0.0055, 0.011), 0.008);              // lips
  d = smin(d, ell(ax, y, z, 0, -0.0675, 0.079, 0.02, 0.0065, 0.011), 0.008);
  d = smin(d, smax(ell(ax, y, z, 0.081, -0.008, -0.008, 0.012, 0.031, 0.019), -ell(ax, y, z, 0.092, -0.006, -0.002, 0.009, 0.018, 0.011), 0.006), 0.008); // ear
  return d;
}
const hairSdf = (x, y, z) => {
  const ax = Math.abs(x);
  let d = ell(ax, y, z, 0, 0.024, -0.015, 0.083, 0.102, 0.102);
  d = smin(d, ell(ax, y, z, 0, -0.035, -0.05, 0.068, 0.055, 0.052), 0.03);
  d += fold(x, y * 2, z, 45, 0.0028);
  // hairline: forehead, around the ears, nape
  d = smax(d, (z - 0.052 - (y - 0.05) * 0.35), 0.008);
  d = smax(d, (0.0 - y) * 0.8 + (z + 0.012) * 1.1, 0.01);
  return smax(d, -0.085 - y, 0.01);
};
function hatSdf(kind) {
  if (kind === 'helmet') return (x, y, z) => { // bucket helmet with vents
    const ax = Math.abs(x);
    let d = ell(ax, y, z, 0, 0.026, -0.012, 0.112, 0.118, 0.128);
    d = smax(d, -0.03 - y + cl((z + 0.02) * 8) * 0.062, 0.012);
    for (const [vx, vy, vz] of [[0, 0.15, 0.02], [0.036, 0.142, -0.045], [0.036, 0.13, 0.055], [0, 0.128, -0.09], [0.052, 0.075, -0.115], [0.05, 0.085, 0.1]]) d = smax(d, -ell(ax, y, z, vx, vy, vz, 0.011, 0.02, 0.02), 0.005);
    return d;
  };
  if (kind === 'bucket') return (x, y, z) => {
    const r = Math.hypot(x, (z + 0.012) * 0.86);
    const crown = smax(ell(Math.abs(x), y, z, 0, 0.04, -0.012, 0.097, 0.115, 0.113), Math.max(y - 0.112, 0.04 - y), 0.02);
    const brim = Math.max(Math.abs(y - (0.045 - (r - 0.09) * 0.75)) - 0.0045, r - 0.142, 0.08 - r);
    return smin(crown, brim, 0.008);
  };
  if (kind === 'beanie') return (x, y, z) => {
    const ax = Math.abs(x);
    let d = ell(ax, y, z, 0, 0.05, -0.022, 0.093, 0.105, 0.112);
    d = smax(d, 0.03 - y - z * 0.12, 0.008);
    d = smin(d, smax(ell(ax, y, z, 0, 0.048, -0.014, 0.099, 0.05, 0.112), Math.abs(y - 0.05 + z * 0.12) - 0.022, 0.012), 0.004);
    return d + Math.sin(Math.atan2(x, z) * 46) * 0.0012;
  };
  return (x, y, z) => { // cap worn backwards; 'crown' leaves the peak to a separate mesh
    const ax = Math.abs(x);
    let d = ell(ax, y, z, 0, 0.04, -0.012, 0.09, 0.09, 0.107);
    d = smax(d, 0.034 - y, 0.004); if (kind === 'crown') { d += 0.0009 * Math.exp(-(((y - 0.0395) / 0.0013) ** 2)); d -= 0.0012 * (Math.abs(Math.atan2(x, z + 0.012)) < 0.5 && y < 0.052 ? 1 : 0); }
    const zb = -(z + 0.012), by = 0.036 - ax * ax * 4.2 - Math.max(0, zb - 0.1) * 0.35;
    let br = Math.max(Math.abs(y - by) - 0.0035, Math.hypot(ax / 0.082, Math.max(0, zb - 0.07) / 0.115) - 1 > 0 ? (Math.hypot(ax / 0.082, Math.max(0, zb - 0.07) / 0.115) - 1) * 0.08 : -0.01, 0.06 - zb);
    if (kind !== 'crown') d = Math.min(d, br);
    d = smin(d, ell(ax, y, z, 0, 0.13, -0.012, 0.009, 0.006, 0.009), 0.003);
    return d + (Math.abs(Math.sin(Math.atan2(x, z + 0.012) * 3)) < 0.03 && y > 0.05 ? 0.0012 : 0); // panel seams
  };
}
// right hand gripping a bar that runs along x through the origin, fingers wrap over the front (+z), wrist comes from behind (-z)
const handSdf = (x, y, z) => {
  let d = smax(ell(x, y, z, 0, 0.012, -0.032, 0.041, 0.024, 0.042), -1, 0.01);
  d = smin(d, cone(x, y, z, [0, 0.012, -0.075], [0, 0.014, -0.04], 0.026, 0.03), 0.02);
  for (let i = 0; i < 4; i++) {
    const fx = -0.03 + i * 0.0205, r = i === 3 ? 0.0085 : 0.0098;
    let f = cone(x, y, z, [fx, 0.024, -0.012], [fx, 0.022, 0.018], r + 0.001, r);
    f = smin(f, cone(x, y, z, [fx, 0.022, 0.018], [fx, -0.008, 0.029], r, r * 0.95), 0.006);
    f = smin(f, cone(x, y, z, [fx, -0.008, 0.029], [fx, -0.027, 0.009], r * 0.95, r * 0.85), 0.006);
    d = smin(d, f, 0.005);
  }
  let t = cone(x, y, z, [0.03, 0.0, -0.04], [0.036, -0.02, -0.014], 0.014, 0.012); // thumb
  t = smin(t, cone(x, y, z, [0.036, -0.02, -0.014], [0.022, -0.028, 0.012], 0.0115, 0.009), 0.006);
  return smin(d, t, 0.012);
};
// shoe: origin at the ankle's ground point, toe +z
const lastW = (z) => { const t = cl((z + 0.09) / 0.28); return 0.034 + 0.014 * Math.sin(Math.pow(t, 0.8) * Math.PI) + 0.004 * t; };
const outline = (x, z) => Math.hypot(x, Math.max(0, Math.abs(z - 0.05) - 0.102) * 1.0) - lastW(z);
const soleSdf = (x, y, z) => smax(outline(x, z) - 0.004, Math.abs(y - 0.015 - Math.max(0, z - 0.13) * 0.09) - 0.0145, 0.005);
const upperSdf = (hi) => (x, y, z) => {
  const top = mix(hi ? 0.135 : 0.094, 0.052, cl((z - 0.0) / 0.12));
  let d = smax(outline(x * 1.02, z), y - top, 0.03);
  d = smax(d, 0.014 - y, 0.004);
  d = smin(d, cone(x, y, z, [0, 0.05, -0.035], [0, hi ? 0.15 : 0.098, -0.035], 0.046, 0.044), 0.02);
  d = smax(d, y - (hi ? 0.165 : 0.105) - cl(-(z + 0.05) * 20) * 0.012, 0.006);
  const lz = z - 0.04; // laces and tongue
  if (lz > -0.03 && lz < 0.06 && Math.abs(x) < 0.024) d -= 0.0022 * Math.max(0, Math.sin(lz * 480));
  return d;
};

// ---------------------------------------------------------------- cached geometry
const cache = new Map();
export const SH = { cone, ell, smin, smax, J, along, headSdf, hatSdf };
export const once = (k0, f) => { const k = k0 + '@' + DETAIL; if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };
const unpack = (s, T, f) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); const a = new T(u.buffer); return f ? Float32Array.from(a, f) : a; };
// trousers: each leg only follows its own bones, and between the legs the pull is shared evenly over the cloth, so wide legs stretch it instead of tearing it
function crotch(g, yc) {
  const n = g.attributes.position.count, B = BONES.length, r = g.attributes.aRest, si = g.attributes.skinIndex.array, sw = g.attributes.skinWeight.array, { at, nb } = links(g.index.array, n), W = new Float32Array(n * B), K = new Float32Array(n), on = [];
  const L = [BI.thighF, BI.shinF], R = [BI.thighB, BI.shinB];
  for (let i = 0; i < n; i++) { for (let j = 0; j < 4; j++) W[i * B + si[i * 4 + j]] += sw[i * 4 + j]; if (r.getY(i) < yc + 0.03) for (const b of r.getX(i) < 0 ? R : L) W[i * B + b] = 0; K[i] = 0.8 * cl((0.135 - Math.abs(r.getX(i))) / 0.06) * cl((r.getY(i) - yc + 0.2) / 0.1); if (K[i] > 0) on.push(i); }
  const Q = W.slice(); for (let it = 0; it < 44; it++) { for (const i of on) for (let b = 0; b < B; b++) { let s = 0; for (let k = at[i]; k < at[i + 1]; k++) s += W[nb[k] * B + b]; const o = W[i * B + b]; Q[i * B + b] = o + (s / (at[i + 1] - at[i]) - o) * K[i]; } for (const i of on) for (let b = i * B; b < i * B + B; b++) W[b] = Q[b]; }
  for (let i = 0; i < n; i++) four(W, i * B, B, si, sw, i);
  return g;
}
// the knitted band at the neck of a T-shirt is a ring of its own, 64 x 20 points. Here every point of it learns which rib it lies on, and the cloth below how far it is from the seam (aN: ribs along the ring or 0, 1 + height in the band or minus the distance from the seam in metres)
function neckBand(g, cols = 64, rows = 20) {
  const P = g.attributes.position, n = P.count, n0 = n - cols * rows, mid = [], span = [];
  for (let c = 0; c < cols; c++) { const m = new THREE.Vector3(), v = new THREE.Vector3(); let y0 = 9, y1 = -9; for (let r = 0; r < rows; r++) { v.fromBufferAttribute(P, n0 + c * rows + r); m.addScaledVector(v, 1 / rows); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); } mid.push(m); span.push([y0, y1]);
    for (let r = 0; r < rows; r++) { const i = n0 + c * rows + r, t = 1 - cl((P.getY(i) - y0) / (y1 - y0) / 0.42), f = 1 - 0.0019 * t / Math.hypot(m.x, m.z); P.setXYZ(i, P.getX(i) * f, P.getY(i), P.getZ(i) * f); } } // its lower edge goes in a little, so that the cloth lies on it everywhere
  const len = [0]; for (let c = 0; c < cols; c++) len.push(len[c] + mid[c].distanceTo(mid[(c + 1) % cols])); const ribs = Math.round(len[cols] / 0.0023) / len[cols], N = n + rows, a = new Float32Array(N * 2);
  for (const k in g.attributes) { const s = g.attributes[k], q = s.itemSize, b = new s.array.constructor(N * q); b.set(s.array); b.set(s.array.subarray(n0 * q, (n0 + rows) * q), n * q); g.setAttribute(k, new THREE.BufferAttribute(b, q, s.normalized)); } // the first row once more, where the ring closes
  const ix = g.index.array, last = n0 + (cols - 1) * rows; for (let i = 0; i < ix.length; i += 3) if (Math.max(ix[i], ix[i + 1], ix[i + 2]) >= last) for (let k = 0; k < 3; k++) if (ix[i + k] >= n0 && ix[i + k] < n0 + rows) ix[i + k] += n - n0;
  for (let c = 0; c <= cols; c++) for (let r = 0; r < rows; r++) { const j = (c < cols ? n0 + c * rows : n) + r, [y0, y1] = span[c % cols]; a[j * 2] = len[c] * ribs; a[j * 2 + 1] = 1 + (P.getY(n0 + (c % cols) * rows + r) - y0) / (y1 - y0); }
  const open = new Map(), at = (i) => new THREE.Vector3().fromBufferAttribute(P, i); for (let i = 0; i < ix.length; i += 3) if (ix[i] < n0) for (let k = 0; k < 3; k++) { const p = ix[i + k], q = ix[i + (k + 1) % 3]; if (!open.delete(q * 65536 + p)) open.set(p * 65536 + q, [p, q]); }
  const rim = [...open.values()].filter(([p]) => P.getY(p) > 1.42 && Math.hypot(P.getX(p), P.getZ(p)) < 0.13).map(([p, q]) => new THREE.Line3(at(p), at(q)));
  const v = new THREE.Vector3(), w = new THREE.Vector3(); for (let i = 0; i < n0; i++) { a[i * 2 + 1] = -0.5; v.fromBufferAttribute(P, i); if (v.y < 1.34 || Math.hypot(v.x, v.z) > 0.19) continue; let d = 0.5; for (const l of rim) d = Math.min(d, l.closestPointToPoint(v, true, w).distanceTo(v)); a[i * 2 + 1] = -d; }
  g.setAttribute('aN', new THREE.BufferAttribute(a, 2)); return g;
}
// clothes from the cloth simulation, bound to the skeleton
// (a shirt takes the trousers it is worn with: its hem moves with them)
const UNDER = ['pelvis', 'spine', 'thighF', 'thighB', 'shinF', 'shinB'];
export const draped = (k, bones, under) => under ? once('cl' + k + under, () => { const a = draped(k, bones), g = new THREE.BufferGeometry(); for (const n in a.attributes) if (n !== 'aC') g.setAttribute(n, /^(aRest|uv|aN)$/.test(n) ? a.attributes[n] : a.attributes[n].clone()); g.setIndex(a.index); return pivots(evenBack(hemOver(g, draped(under, UNDER), NAMES), NAMES), NAMES); }) : once('cl' + k, () => {
  const [p, r, t] = CLOTH[k], g = new THREE.BufferGeometry(), f = (v) => (v + 10000) / 20000;
  g.setAttribute('position', new THREE.BufferAttribute(unpack(p, Int16Array, f), 3)); g.setAttribute('aRest', new THREE.BufferAttribute(unpack(r, Int16Array, f), 3)); g.setIndex(new THREE.BufferAttribute(unpack(t, Uint16Array), 1)); if (k === 'jeans') { const q = g.attributes.position; for (let i = 0; i < q.count; i++) { const y = q.getY(i); if (y < 0.36) q.setY(i, 0.092 + (y - 0.03) * (0.268 / 0.33)); } } // stacks on the shoe instead of poking through it
  if (k === 'jeans' || k === 'shorts') { const q = g.attributes.position; for (let i = 0; i < q.count; i++) { const t = cl((q.getY(i) - 0.84) / 0.07), f = 1 - 0.13 * t * t * (3 - 2 * t); q.setX(i, q.getX(i) * f); q.setZ(i, q.getZ(i) * f); } } // stays under the shirt when crouching
  g.computeVertexNormals();
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2).fill(0.004), 2)); addSkin(g, bones, 6, k === 'tee' || k === 'hoodie' ? { thighF: 0.3, thighB: 0.3 } : null);
  return k === 'tee' ? neckBand(shirtWeights(g, NAMES, false)) : k === 'hoodie' ? shirtWeights(g, NAMES, true) : pivots(kneeWeights(crotch(g, k === 'jeans' ? 0.66 : 0.82), NAMES, k === 'shorts'), NAMES);
});
// the body under a shirt with short sleeves: seen when the camera looks into a sleeve. It is the shirt itself, smoothed and a finger's width further in, so it never pokes out
export const torso = (bones, under, u, v) => once('torso' + under, () => {
  const a = draped('tee', bones, under), R = a.attributes.aRest, P = a.attributes.position, N = a.attributes.normal, I = a.index.array, n = P.count, id = new Int32Array(n).fill(-1), from = [], ix = [], keep = new Uint8Array(n), off = new Float32Array(n);
  for (let i = 0; i < n; i++) { const y = R.getY(i), dx = Math.abs(R.getX(i)) - 0.19, dy = y - 1.36, t = (dx * 0.6 - dy * 0.8) / 0.29, d = Math.hypot(dx * 0.8 + dy * 0.6, R.getZ(i)), sl = d < 0.09 ? cl((t + 0.02) / 0.24) : 0; keep[i] = y > 1.1 && sl < 1 && Math.abs(R.getX(i)) > (y < 1.4 ? 0.075 : 0.105) ? 1 : 0; off[i] = 0.015 + 0.006 * sl; }
  for (let i = 0; i < I.length; i += 3) if (keep[I[i]] && keep[I[i + 1]] && keep[I[i + 2]]) for (let k = 0; k < 3; k++) { const j = I[i + k]; if (id[j] < 0) { id[j] = from.length; from.push(j); } ix.push(id[j]); }
  // the arm holes are closed towards the inside of the arm
  const open = new Map(); for (let i = 0; i < ix.length; i += 3) for (let k = 0; k < 3; k++) { const a = ix[i + k], b = ix[i + (k + 1) % 3]; if (!open.delete(b * 65536 + a)) open.set(a * 65536 + b, [a, b]); }
  const m0 = from.length, m = m0 + 2; for (const [a, b] of open.values()) { const x = R.getX(from[a]), y = R.getY(from[a]); if (Math.abs(x) > 0.1 && y > 1.12 && y < 1.44) ix.push(b, a, m0 + (x > 0 ? 1 : 0)); }
  const p = new Float32Array(m * 3), q = new Float32Array(m * 3), { at, nb } = links(ix, m), si = new Uint16Array(m * 4), sw = new Float32Array(m * 4), pc = new Float32Array(m * 3), C = a.attributes.aC;
  from.forEach((j, i) => { pc[i * 3] = C.getX(j); pc[i * 3 + 1] = C.getY(j); pc[i * 3 + 2] = C.getZ(j); p[i * 3] = P.getX(j) - N.getX(j) * off[j]; p[i * 3 + 1] = P.getY(j) - N.getY(j) * off[j]; p[i * 3 + 2] = P.getZ(j) - N.getZ(j) * off[j]; for (let k = 0; k < 4; k++) { si[i * 4 + k] = a.attributes.skinIndex.getComponent(j, k); sw[i * 4 + k] = a.attributes.skinWeight.getComponent(j, k); } });
  for (const [k, s, b] of [[0, -1, BI.upF], [1, 1, BI.upB]]) { p.set([s * (0.19 + 0.6 * 0.09), 1.36 - 0.8 * 0.09, 0], (m0 + k) * 3); pc.set([s * 0.19, 1.36, 1e-5], (m0 + k) * 3); si[(m0 + k) * 4] = b; sw[(m0 + k) * 4] = 1; }
  for (let it = 0; it < 6; it++) { for (let i = 0; i < m0; i++) for (let c = 0; c < 3; c++) { let s = 0; for (let k = at[i]; k < at[i + 1]; k++) s += p[nb[k] * 3 + c]; const o = p[i * 3 + c]; q[i * 3 + c] = o + (s / Math.max(1, at[i + 1] - at[i]) - o) * 0.5; } p.set(q.subarray(0, m0 * 3)); }
  for (let i = 0; i < m0; i++) { const j = from[i], nx = N.getX(j), ny = N.getY(j), nz = N.getZ(j), d = (p[i * 3] - P.getX(j)) * nx + (p[i * 3 + 1] - P.getY(j)) * ny + (p[i * 3 + 2] - P.getZ(j)) * nz + 0.01; if (d > 0) { p[i * 3] -= nx * d; p[i * 3 + 1] -= ny * d; p[i * 3 + 2] -= nz * d; } } // the smoothing must not bring it out through a fold
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setIndex(ix); g.computeVertexNormals(); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(m * 2).map((_, i) => (i & 1 ? v : u)), 2)); g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); g.setAttribute('aC', new THREE.BufferAttribute(pc, 3)); return g;
});
export const GEO = {
  shirt: (hoodie) => once('shirt' + hoodie, () => {
    const g = addSkin(sculpt(shirtSdf(hoodie), hoodie ? [-0.58, 0.88, -0.2, 0.58, 1.6, 0.2] : [-0.42, 0.82, -0.18, 0.42, 1.55, 0.18], 0.0115), ['pelvis', 'spine', 'chest', 'upF', 'upB', ...(hoodie ? ['loF', 'loB'] : [])]).toNonIndexed();
    // back print: triangles facing backwards get planar UVs, everything else samples the plain corner
    const p = g.attributes.position, n = g.attributes.normal, uv = new Float32Array(p.count * 2).fill(0.004);
    for (let i = 0; i < p.count; i += 3) {
      const nz = n.getZ(i) + n.getZ(i + 1) + n.getZ(i + 2), ax = Math.abs(p.getX(i));
      if (nz > -1.4 || ax > 0.175) continue;
      for (let j = i; j < i + 3; j++) { uv[j * 2] = 0.5 - p.getX(j) / 0.36; uv[j * 2 + 1] = (p.getY(j) - 1.08) / 0.36; }
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    return g;
  }),
  pants: (shorts) => once('pants' + shorts, () => addSkin(sculpt(pantsSdf(shorts), [-0.22, shorts ? 0.45 : 0.01, -0.2, 0.22, 1.05, 0.18], 0.0115), ['pelvis', 'spine', 'thighF', 'thighB', 'shinF', 'shinB'])),
  arm: (n) => once('arm' + n, () => { const s = S(n), a = s * 0.21, b = s * 0.57; return addSkin(sculpt(armSdf(n), [Math.min(a, b), 0.87, -0.07, Math.max(a, b), 1.34, 0.08], 0.0085), ['up' + n, 'lo' + n]); }),
  leg: (n) => once('leg' + n, () => { const s = S(n) * 0.09; return addSkin(sculpt(legSdf(n), [s - 0.09, 0.01, -0.09, s + 0.09, 0.66, 0.09], 0.0095), ['thigh' + n, 'shin' + n]); }),
  sock: (n) => once('sock' + n, () => { const s = S(n) * 0.09; return addSkin(sculpt(legSdf(n, true), [s - 0.07, 0.005, -0.08, s + 0.07, 0.2, 0.07], 0.006), ['shin' + n]); }),
  neck: () => once('neck', () => addSkin(sculpt(neckSdf, [-0.09, 1.38, -0.09, 0.09, 1.63, 0.09], 0.009), ['chest', 'head'], 3)),
  head: () => once('head', () => {
    const g = sculpt(headSdf, [-0.105, -0.125, -0.12, 0.105, 0.13, 0.125], 0.0048);
    // lips, brows and a hint of stubble as vertex colour
    const p = g.attributes.position, c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) {
      const x = Math.abs(p.getX(i)), y = p.getY(i), z = p.getZ(i); let r = 1, gg = 1, b = 1;
      const lip = Math.exp(-(((y + 0.0625) / 0.009) ** 2 + (x / 0.022) ** 4)) * (z > 0.06 ? 1 : 0);
      const brow = Math.exp(-(((y - 0.0315 - 0.006 * (1 - ((x - 0.034) / 0.02) ** 2)) / 0.0045) ** 2)) * (x > 0.014 && x < 0.052 && z > 0.05 ? 1 : 0);
      const st = (z > 0.005 && y < -0.035 ? 1 : 0) * cl((-0.035 - y) * 40) * 0.22 * (1 - lip);
      r *= 1 - 0.12 * lip; gg *= 1 - 0.38 * lip; b *= 1 - 0.3 * lip;
      const k = (1 - 0.72 * brow) * (1 - st); c[i * 3] = r * k; c[i * 3 + 1] = gg * k; c[i * 3 + 2] = b * k;
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3)); return g;
  }),
  hair: () => once('hair', () => sculpt(hairSdf, [-0.1, -0.1, -0.13, 0.1, 0.14, 0.1], 0.0055)),
  hat: (k) => once('hat' + k, () => sculpt(hatSdf(k), k === 'cap' ? [-0.11, -0.03, -0.22, 0.11, 0.15, 0.12] : k === 'bucket' ? [-0.16, -0.02, -0.19, 0.16, 0.16, 0.17] : [-0.13, -0.06, -0.16, 0.13, 0.17, 0.14], k === 'cap' || k === 'crown' ? 0.0042 : 0.006)),
  hand: () => once('hand', () => sculpt(handSdf, [-0.06, -0.05, -0.11, 0.06, 0.05, 0.05], 0.0042)),
  sole: () => once('sole', () => sculpt(soleSdf, [-0.065, -0.012, -0.12, 0.065, 0.05, 0.215], 0.0055)),
  upper: (hi) => once('upper' + hi, () => sculpt(upperSdf(hi), [-0.065, 0, -0.12, 0.065, hi ? 0.19 : 0.135, 0.215], 0.0055)),
};

// flat bone list driven directly by the IK pose
export function makeSkeleton(hands) {
  const bones = BONES.map(([n, o]) => { const b = new THREE.Bone(); b.name = n; b.position.set(...o); return b; });
  const inv = BONES.map(([, o]) => new THREE.Matrix4().makeTranslation(-o[0], -o[1], -o[2]));
  if (hands) for (const n of ['F', 'B']) { const b = new THREE.Bone(); b.name = 'hand' + n; hands[n].rest.decompose(b.position, b.quaternion, b.scale); bones.push(b); inv.push(hands[n].rest.clone().invert()); }
  return { bones, map: Object.fromEntries(bones.map((b) => [b.name, b])), skeleton: new THREE.Skeleton(bones, inv) };
}
