// The bikepark as an event: a wooden platform and an arch for every line, barriers with banners, flags, tents, a judges' tower.
import * as THREE from 'three';
import * as P from './park.js';
import { arch, resetArch } from './arch.js';
import { boardMaterial, timber } from './boards.js';
import { mergeGeos } from './build.js';
import { rng } from './noise.js';
import { Signs, Props, flag, tent } from './signs.js';

const sh = (m) => { m.castShadow = m.receiveShadow = true; return m; };
/** o: { platforms, flags: [[x, z]], tents: [[x, z, yaw, brand]], barriers: [[x0, z0, x1, z1]], tower: [x, z, yaw, brand] } */
export function yard(group, time, o = {}) {
  const S = new Signs(time, 1), G = new Props(), R = rng(37), deck = [], beams = []; let b = 1; const next = () => (b = (b + 3) % 8);
  const box = (l, w, h, d, x, y, z, yaw = 0, rx = 0) => { const g = timber(w, h, d, R()); if (rx) g.rotateX(rx); if (yaw) g.rotateY(yaw); l.push(g.translate(x, y, z)); };
  resetArch();
  for (const [x, z, hw, text, , brand, big] of P.MAP.starts || []) {
    const y = P.heightAt(x, z); arch(group, { x, y, z, yaw: 0, hw, H: big ? 4.9 : 4.3, r: big ? 0.58 : 0.44, col: 0x2a3a49, text, brand, // all in one quiet colour
      foot: (l) => P.heightAt(x + l, z) });
    if (!o.platforms) continue; // planks across, their ends a little uneven, a rail behind them
    const w = hw * 2 - 0.5, z1 = z - 0.7, z0 = z1 - 6.6, n = Math.round((z1 - z0) / 0.25), pw = (z1 - z0) / n; for (let i = 0; i < n; i++) { const e = (R() - 0.5) * 0.16; box(deck, w + R() * 0.12, 0.07, pw - 0.014, x + e * 0.5, y - 0.024 + R() * 0.004, z0 + (i + 0.5) * pw, (R() - 0.5) * 0.004); }
    for (const s of [-1, 1]) box(beams, 0.14, 0.12, z1 - z0 + 0.1, x + s * (w / 2 + 0.12), y + 0.02, (z0 + z1) / 2);
    for (const s of [-1, 0, 1]) box(beams, 0.11, 1.5, 0.11, x + s * (w / 2 - 0.06), y + 0.42, z0 - 0.1); for (const h of [0.56, 1.08]) box(beams, w + 0.2, 0.13, 0.045, x, y + h, z0 - 0.02);
    S.panel(x, y + 0.82, z0 - 0.17, Math.PI, w - 0.2, 0.86, { brand, logo: 'both', cloth: 1, nx: 6, flap: 0.004 }); P.addSolid({ ax: x - w / 2, az: z0 - 0.1, bx: x + w / 2, bz: z0 - 0.1, r: 0.12, y0: y - 1, y1: y + 1.1 });
  }
  for (const [x, z, h] of (o.flags || []).filter((_, i) => i % 3 === 0)) { flag(S, G, x, z, 0.35, { brand: next(), h: h ?? 4.6, y: P.heightAt(x, z) }); P.addSolid({ x, z, r: 0.1, h: P.heightAt(x, z) + 4 }); }
  for (const [x, z, yaw, brand] of (o.tents || []).slice(0, 1)) { tent(S, G, x, z, yaw, { brand: brand ?? next() }); P.addSolid({ x, z, r: 1.7, h: 3 }); }
  for (const [x0, z0, x1, z1] of o.barriers || []) { // printed on both sides
    const L = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(L / 2.6)), dx = (x1 - x0) / n, dz = (z1 - z0) / n, yaw = Math.atan2(-dz, dx), q = next(), nx = Math.sin(yaw), nz = Math.cos(yaw), l = L / n;
    for (let i = 0; i < n; i++) { const x = x0 + dx * (i + 0.5), z = z0 + dz * (i + 0.5); for (const d of [1, -1]) S.panel(x + nx * 0.02 * d, 0.62, z + nz * 0.02 * d, yaw + (d < 0 ? Math.PI : 0), l - 0.1, 0.84, { brand: q, logo: i % 2 ? 'both' : 'pair', cloth: 1, nx: 6, flap: 0.006 }); }
    for (let i = 0; i <= n; i++) { const x = x0 + dx * i, z = z0 + dz * i; box(beams, 0.07, 1.34, 0.07, x, 0.52, z, yaw); } for (const h of [0.17, 1.07]) box(beams, L, 0.05, 0.03, (x0 + x1) / 2, h, (z0 + z1) / 2, yaw);
    P.addSolid({ ax: x0, az: z0, bx: x1, bz: z1, r: 0.1, y0: -1, y1: 1.05 });
  }
  if (o.tower) {
    const [x, z, yaw, brand] = o.tower, s = Math.sin(yaw), c = Math.cos(yaw), at = (a, d) => [x + c * a + s * d, z - s * a + c * d], W = 3.2, F = 3.3, T = 6.2, add = (l, w, h, d, a, y, e, rx = 0) => { const [px, pz] = at(a, e); box(l, w, h, d, px, y, pz, yaw, rx); }, h = W / 2 - 0.1;
    for (const a of [-h, h]) for (const e of [-h, h]) add(beams, 0.19, (e < 0 ? T - 0.35 : T) + 0.4, 0.19, a, (e < 0 ? T - 0.35 : T) / 2 - 0.2, e);
    const rod = (p, q, t = 0.055, w = 0.13) => { const A = new THREE.Vector3(...p), B = new THREE.Vector3(...q), g = timber(t, w, A.distanceTo(B), R()); g.applyMatrix4(new THREE.Matrix4().lookAt(A, B, new THREE.Vector3(0, 1, 0)).setPosition(A.add(B).multiplyScalar(0.5))); beams.push(g); }, P3 = (a, y, e) => { const [px, pz] = at(a, e); return [px, y, pz]; };
    for (const [a0, e0, a1, e1] of [[-h, h, h, h], [h, h, h, -h], [h, -h, -h, -h], [-h, -h, -h, h]]) { const k = 1.07; rod(P3(a0 * k, 0.25, e0 * k), P3(a1 * k, F - 0.35, e1 * k)); rod(P3(a1 * k, 0.25, e1 * k), P3(a0 * k, F - 0.35, e0 * k)); rod(P3(a0 * k, F - 0.16, e0 * k), P3(a1 * k, F - 0.16, e1 * k), 0.07, 0.22); rod(P3(a0 * k, F + 1.05, e0 * k), P3(a1 * k, F + 1.05, e1 * k), 0.05, 0.12); rod(P3(a0 * k, F + 0.62, e0 * k), P3(a1 * k, F + 0.62, e1 * k), 0.05, 0.1); }
    for (let i = 0; i < 13; i++) add(deck, W + 0.3, 0.05, 0.245, 0, F, -W / 2 - 0.02 + (i + 0.5) * 0.25);
    for (let i = 0; i < 12; i++) { const e = -W / 2 - 0.35 + (i + 0.5) * 0.33, y = T - 0.28 + 0.35 * (e / W + 0.5); add(deck, W + 0.9, 0.035, 0.345, 0, y + 0.14 + (i & 1 ? 0.012 : 0), e, -0.108); } // sloping roof
    for (const a of [-0.24, 0.24]) rod(P3(a, 0, -W / 2 - 0.85), P3(a, F + 0.9, -W / 2 - 0.12), 0.05, 0.09); for (let i = 1; i < 10; i++) { const t = i / 10.5, [px, pz] = at(0, -W / 2 - 0.85 + 0.73 * t); G.rod('dark', [px - c * 0.24, (F + 0.9) * t, pz + s * 0.24], [px + c * 0.24, (F + 0.9) * t, pz - s * 0.24], 0.018, 6); }
    const [fx, fz] = at(0, W / 2 + 0.09); S.panel(fx, F + 0.52, fz, yaw, W + 0.1, 1.05, { brand, logo: 'both', cloth: 1, nx: 6, flap: 0.004 }); for (const d of [-1, 1]) { const [px, pz] = at(d * (W / 2 + 0.09), 0); S.panel(px, F + 0.52, pz, yaw + d * Math.PI / 2, W + 0.1, 1.05, { brand, logo: 'word', cloth: 1, nx: 6, flap: 0.004 }); }
    P.addSolid({ x, z, r: 1.95, h: T });
  }
  const m = S.build(); if (m) group.add(m); G.build(group, mergeGeos);
  if (deck.length) group.add(sh(new THREE.Mesh(mergeGeos(deck), boardMaterial({ bw: 0.2 })))); if (beams.length) group.add(sh(new THREE.Mesh(mergeGeos(beams), boardMaterial({ bw: 0.2, color: 0xb89a7c }))));
}
