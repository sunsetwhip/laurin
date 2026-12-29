// The contest around a park: a few sponsor banners on the fence and flags, one tent, cloth hanging from a hall's roof. Little of each, so the surroundings stay calm.
import * as THREE from 'three';
import * as P from './park.js';
import { rng } from './noise.js';
import { mergeGeos } from './build.js';
import { Signs, Props, flag, tent } from './signs.js';
import { lampSpots } from './deco.js';

const bounds = () => { const b = P.BOUNDS, m = 4; return { X0: b.x0 - m, X1: b.x1 + m, Z0: b.z0 - m, Z1: b.z1 + m }; };
/** the fence buildProps() puts up, side by side: ends, the way it looks into the park, its gates */
const fences = () => { const { X0, X1, Z0, Z1 } = bounds(), h = Math.PI / 2; return { s: [X0, Z0, X1, Z0, 0, [[(X0 + X1) / 2, Z0, 7]]], n: [X0, Z1, X1, Z1, Math.PI, [[(X0 + X1) / 2, Z1, 7]]], e: [X1, Z0, X1, Z1, -h, [[X1, Z0 + (Z1 - Z0) * 0.25, 6], [X1, Z0 + (Z1 - Z0) * 0.75, 6]]], w: [X0, Z0, X0, Z1, h, [[X0, (Z0 + Z1) / 2, 7]]] }; };

/** o: { banners: 'nesw', share, flags: [[x, z] …], tents: [[x, z, yaw, brand] …], cloth: [[x, y, z, yaw, w, h, brand] …], thru } */
export function dress(scene, time, o = {}) {
  const S = new Signs(time, o.thru ?? 1), G = new Props(), R = rng(o.seed ?? 91); let b = Math.floor(R() * 8); const next = () => (b = (b + 3) % 8);
  for (const k of o.banners || '') {
    const [ax, az, bx, bz, yaw, gaps] = fences()[k], L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / 3), pl = L / n, dx = (bx - ax) / L, dz = (bz - az) / L, nx = Math.sin(yaw), nz = Math.cos(yaw);
    for (let i = 0; i < n;) {
      const run = 2 + Math.floor(R() * 3), on = R() < (o.share ?? 0.6) * 0.3, brand = on ? next() : 0;
      if (on) for (let j = 0; j < run && i + j < n; j++) { const s = (i + j + 0.5) * pl, x = ax + dx * s, z = az + dz * s; if (gaps.some(([gx, gz, r]) => Math.hypot(x - gx, z - gz) < r)) continue; S.panel(x + nx * 0.05, 1.04, z + nz * 0.05, yaw, pl - 0.16, 0.95, { brand, logo: (i + j) % 2 ? 'both' : 'pair', cloth: 1, nx: 6, flap: 0.004 }); }
      i += run;
    }
  }
  for (const [x, z, h] of (o.flags || []).filter((_, i) => i % 3 === 0)) flag(S, G, x, z, 0.35, { brand: next(), h: h ?? 4.6, y: Math.max(0, P.heightAt(x, z)) });
  for (const [x, z, yaw, brand] of (o.tents || []).slice(0, 1)) { tent(S, G, x, z, yaw, { brand: brand ?? next() }); P.addSolid({ x, z, r: 1.7, h: 3 }); }
  for (const [x, y, z, yaw, w, h, brand] of o.cloth || []) { // hung from a bar, printed on both sides
    const q = brand ?? next(), s = Math.sin(yaw), c = Math.cos(yaw); for (const d of [1, -1]) S.panel(x + s * 0.012 * d, y, z + c * 0.012 * d, yaw + (d < 0 ? Math.PI : 0), w, h, { brand: q, logo: 'emblem', k: 0.8, cloth: 0.7, nx: 6, ny: 8, flap: 0 });
    for (const e of [1, -1]) G.rod('dark', [x - c * (w / 2 + 0.1), y + e * h / 2, z + s * (w / 2 + 0.1)], [x + c * (w / 2 + 0.1), y + e * h / 2, z - s * (w / 2 + 0.1)], 0.025); for (const e of [-0.45, 0.45]) if (o.roof) G.rod('dark', [x + c * w * e, y + h / 2, z - s * w * e], [x + c * w * e, o.roof, z - s * w * e], 0.006, 4);
  }
  const m = S.build(); if (m) scene.add(m); G.build(scene, mergeGeos); return m;
}
/** places for flags along a side, clear of lamps and gates; d metres outside the riding area */
export function along(side, step, d, from = 0.5) {
  const b = P.BOUNDS, out = [], lamps = lampSpots();
  const x = side === 'e' ? b.x1 + d : b.x0 - d, z = side === 'n' ? b.z1 + d : b.z0 - d, ns = side === 'n' || side === 's', a = ns ? b.x0 : b.z0, e = ns ? b.x1 : b.z1;
  for (let s = a + step * from; s < e; s += step) { const p = ns ? [s, z] : [x, s]; if (lamps.every((l) => Math.hypot(l[0] - p[0], l[1] - p[1]) > 2)) out.push(p); } return out;
}
