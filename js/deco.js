// What frames a park: sponsor towers behind the decks and railings along their outer edge.
import * as P from './park.js';
import { LOOKS } from './looks.js';

const edge = () => { const b = P.BOUNDS; return [ // each side: start, direction along it, length, outward normal
  { x: b.x0, z: b.z0, dx: 1, dz: 0, L: b.x1 - b.x0, nx: 0, nz: -1 }, { x: b.x1, z: b.z0, dx: 0, dz: 1, L: b.z1 - b.z0, nx: 1, nz: 0 },
  { x: b.x1, z: b.z1, dx: -1, dz: 0, L: b.x1 - b.x0, nx: 0, nz: 1 }, { x: b.x0, z: b.z1, dx: 0, dz: -1, L: b.z1 - b.z0, nx: -1, nz: 0 }]; };
/** street lamps around a map: place and turn of the arm. Where one can ride right up to the fence they stand behind it */
export function lampSpots() {
  const b = P.BOUNDS, m = 4, r = P.EDGE.x1 > b.x1 + 2, k = (d) => (r ? m + 0.75 : m - d), out = [];
  for (let z = b.z0 - m + 10; z < b.z1 + m; z += 26) out.push([b.x1 + k(1), z, Math.PI], [b.x0 - k(2), z, 0]);
  for (let x = b.x0 - m + 20; x < b.x1 + m; x += 30) out.push([x, b.z1 + k(1), Math.PI / 2], [x, b.z0 - k(1), -Math.PI / 2]); return out;
}
const at = (e, s, d) => [e.x + e.dx * s + e.nx * d, e.z + e.dz * s + e.nz * d];
/** towers: { x, z, yaw (looks into the park), w, d, h, face (height of the emblem's middle), size, brand } */
export function towers() {
  const D = LOOKS[P.MAP.id]?.deco; if (!D?.towers) return []; const out = [], lamps = lampSpots();
  let k = D.first ?? 0; edge().forEach((e, i) => { if (D.skip?.includes(i)) return; const n = Math.max(1, Math.round(e.L / D.towers)), g = e.L / n;
    for (let j = 0; j < n; j++) { let s = (j + 0.5) * g, ok = false; const w = [3.4, 2.8, 4][(j + i) % 3]; for (const o of [0, 1.8, -1.8, 3.4, -3.4, 5, -5]) { const [x, z] = at(e, s + o, 2.9); if (lamps.every((l) => Math.hypot(l[0] - x, l[1] - z) > w / 2 + 1)) { s += o; ok = true; break; } } if (!ok) continue;
      const [x, z] = at(e, s, 2.9), [hx, hz] = at(e, s, -0.3), hd = Math.max(0, P.heightAt(hx, hz)), up = hd > 0.6 ? [2.9, 2.4, 3.3][(j * 2 + i) % 3] : 3.1, h = hd + up; out.push({ x, z, yaw: Math.atan2(-e.nx, -e.nz), w, d: 1.1, h, face: h - up * 0.5, size: Math.min(w * 0.8, up * 0.86, 2.6), brand: k = (k + 3) % 8 }); } }); return out;
}
/** railings: list of { a: [x, y, z], b: [x, y, z] } standing on the outer edge of the decks */
export function railings() {
  const D = LOOKS[P.MAP.id]?.deco; if (!D?.railing) return []; const out = []; edge().forEach((e, i) => { if (D.noRail?.includes(i)) return; const n = Math.round(e.L / 2), g = e.L / n, h = (s) => { const [x, z] = at(e, Math.min(e.L - 0.15, Math.max(0.15, s)), -0.2); return P.heightAt(x, z); };
    for (let j = 0; j < n; j++) { const h0 = h(j * g + 0.02), h1 = h((j + 1) * g - 0.02); if (h0 < 0.7 || Math.abs(h0 - h1) > 0.05 || Math.abs(h((j + 0.5) * g) - h0) > 0.05) continue; const [ax, az] = at(e, j * g, 0.05), [bx, bz] = at(e, (j + 1) * g, 0.05); out.push({ a: [ax, h0, az], b: [bx, h1, bz] }); } }); return out;
}
