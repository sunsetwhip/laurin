// Spruces grown from a seed: a straight trunk, whorls of drooping boughs, needles from one picture; three levels of detail and crossed pictures.
import * as THREE from 'three';
import { rng } from './noise.js';
import { Out, tube } from './broadleaf.js';

export const FIR_H = 16;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), U1 = 0.755;
// one bough as a small roof: grows from `at` along d, ridge up, both sides hanging down; part of the needle picture runs along it
function bough(o, at, d, L, wide, fold, cols, rows, sag, tone, flip) {
  const up = V(0, 1, 0), x = V().crossVectors(d, up).normalize(), z = V().crossVectors(x, d).normalize(), b0 = o.p.length / 3, q = V(), m = V();
  for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) {
    const s = c / cols * 2 - 1, t = r / rows, w = wide * L * 0.5; q.copy(at).addScaledVector(d, t * L).addScaledVector(x, s * w * Math.cos(fold)).addScaledVector(z, -Math.abs(s) * w * Math.sin(fold)); q.y -= sag * L * t * t * (1 - 0.45 * t);
    o.p.push(q.x, q.y, q.z); m.copy(z).addScaledVector(x, s * 0.75 * Math.sin(fold) + s * 0.2).addScaledVector(d, 0.25 + 0.5 * t).normalize(); o.n.push(m.x, m.y, m.z); o.u.push(0.004 + t * (U1 - 0.004), 1 - (0.435 + 0.42 * (flip ? -s : s)));
    const k = tone * (0.5 + 0.62 * t); o.c.push(k, k, k);
  }
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { const a = b0 + r * (cols + 1) + c, b = a + cols + 1; o.i.push(a, a + 1, b + 1, a, b + 1, b); }
}
/** seed: which tree; lod 0 near .. 2 far. Returns [wood, needles] */
export function conifer(seed, lod) {
  const H = FIR_H;
  const R = rng(211 + seed * 53), wood = new Out(), leaf = new Out(), lx = (R() - 0.5) * 0.5, lz = (R() - 0.5) * 0.5, trunk = (t) => V(lx * t * t, t * H, lz * t * t), N = [9, 5, 3][lod], S = [10, 6, 4][lod], tp = [], tr = [];
  for (let i = 0; i <= N; i++) { const t = i / N; tp.push(trunk(t)); tr.push(0.19 * Math.pow(1 - t, 0.85) + 0.012 + 0.14 * Math.pow(Math.max(0, 1 - t / 0.07), 2)); } tp[0].y = -0.12; tube(wood, tp, tr, S, 2);
  const low = 0.1 + R() * 0.07, W0 = 2.75 + R() * 0.45, step = [0.5, 0.72, 0.98][lod], per = [6, 5, 5][lod]; let y = H * low, i = 0, a0 = R() * 6.28;
  while (y < H * 0.985) {
    const f = (y / H - low) / (1 - low), rad = W0 * Math.pow(1 - f, 0.82) * (0.55 + 0.45 * Math.min(1, f / 0.06)) + 0.16, c = trunk(y / H), n = f > 0.9 ? Math.max(3, per - 2) : per; a0 += 0.9 + R() * 0.5;
    for (let k = 0; k < n; k++) { const az = a0 + k / n * 6.283 + (R() - 0.5) * 0.5, L = Math.max(0.42, rad * (0.8 + R() * 0.36) * [1, 1.04, 1.14][lod]), pitch = lod > 1 ? -0.78 + f * 0.35 + (R() - 0.5) * 0.3 : -0.34 + f * 1.05 + (R() - 0.5) * 0.22, d = V(Math.cos(az) * Math.cos(pitch), Math.sin(pitch), Math.sin(az) * Math.cos(pitch)), at = V(c.x, y + (R() - 0.5) * step * 0.8 + (lod > 1 ? L * 0.42 : 0), c.z), tone = 0.8 + R() * 0.42;
      if (!lod && f < 0.75 && k % 2 === 0) { const e = V().copy(at).addScaledVector(d, L * 0.62); e.y -= 0.1 * L; tube(wood, [at, e], [0.034 * (1 - f * 0.6), 0.008], 3); }
      bough(leaf, at, d, L * (lod > 1 ? 1.12 : 1), lod > 1 ? 1.25 : 1.0, lod > 1 ? 0.25 : 0.6 + R() * 0.2, lod < 2 ? 2 : 1, lod === 0 ? 3 : 1, lod > 1 ? 0 : 0.2 - f * 0.12, tone, R() < 0.5); }
    y += step * (1 - 0.45 * f); i++;
  }
  // leader shoot
  for (let k = 0; k < 3; k++) { const az = k * 2.1 + seed; bough(leaf, trunk(0.965), V(Math.cos(az) * 0.18, 1, Math.sin(az) * 0.18).normalize(), 0.95, 0.5, 0.2, 1, 1, 0, 1.1, false); }
  return [wood.geo(), leaf.geo()];
}
