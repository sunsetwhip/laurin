// What stands at the edge of the maps, so that one sees where the ride ends: crowd barriers in the gates of the fence, a railing along the quay,
// posts and ropes round the beach park, a round bed with a seat in the glasshouse, a split-rail fence round the bike meadows.
import * as THREE from 'three';
import * as P from './park.js';
import { rng } from './noise.js';
import { Kit } from './kit.js';
import { mergeGeos } from './build.js';
import { triMaterial } from './mats.js';
import { boardMaterial, timber } from './boards.js';
import { lampSpots } from './deco.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), STEEL = 0xb6bcc1, DARK = 0x272b30, ROPE = 0xcdbf9f;
const sh = (m) => { m.castShadow = m.receiveShadow = true; return m; };
const wood = (scene, l, o) => { if (l.length) scene.add(sh(new THREE.Mesh(mergeGeos(l), boardMaterial(o)))); };

// one crowd barrier along x
function bar(L) {
  const g = [], r = 0.019, R = 0.11, H = 1.1, y0 = 0.2, h = L / 2, add = (q) => g.push(q.index ? q.toNonIndexed() : q);
  const rod = (ax, ay, bx, by, q = r, n = 6) => { const l = Math.hypot(bx - ax, by - ay); add(new THREE.CylinderGeometry(q, q, l, n, 1, true).rotateZ(Math.atan2(by - ay, bx - ax) - Math.PI / 2).translate((ax + bx) / 2, (ay + by) / 2, 0)); };
  rod(-h + R, H, h - R, H); rod(-h + R, y0, h - R, y0); rod(-h, y0 + R, -h, H - R); rod(h, y0 + R, h, H - R);
  for (const [x, y, a] of [[h - R, H - R, 0], [-h + R, H - R, 1], [-h + R, y0 + R, 2], [h - R, y0 + R, 3]]) add(new THREE.TorusGeometry(R, r, 6, 4, Math.PI / 2).rotateZ(a * Math.PI / 2).translate(x, y, 0));
  const n = Math.round(L / 0.155); for (let i = 1; i < n; i++) rod(-h + L * i / n, y0, -h + L * i / n, H, 0.0085, 5);
  for (const s of [-1, 1]) { const x = s * h * 0.72; add(new THREE.CylinderGeometry(r, r, 0.62, 6).rotateX(Math.PI / 2).translate(x, 0.02, 0)); for (const e of [-1, 1]) { const l = Math.hypot(0.2, 0.18); add(new THREE.CylinderGeometry(r, r, l, 6, 1, true).rotateX(-e * Math.atan2(0.2, 0.18)).translate(x, 0.11, e * 0.1)); } }
  return g;
}
const GATES = []; // where the barriers of this map stand
/** closes the ways [ax, az, bx, bz] of a map with crowd barriers, side by side */
export function barriers(K, ways) { GATES.length = 0; for (const q of ways) { GATES.push(q); line(K, ...q); } }
function line(K, ax, az, bx, bz) {
  const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 2.45)), yaw = -Math.atan2(bz - az, bx - ax);
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; for (const g of bar(L / n - 0.05)) K.put('metal', STEEL, g.rotateY(yaw + (i % 2 ? 0.012 : -0.015)).translate(ax + (bx - ax) * t, 0, az + (bz - az) * t)); }
}
/** flat posts, three tubes, a wooden handrail */
function railing(K, W, ax, az, bx, bz) {
  const L = Math.hypot(bx - ax, bz - az), n = Math.round(L / 2.05), yaw = -Math.atan2(bz - az, bx - ax), at = (t) => [ax + (bx - ax) * t, az + (bz - az) * t];
  for (let i = 0; i <= n; i++) { const [x, z] = at(i / n); K.box('metal', DARK, 0.07, 1.02, 0.016, x, 0.51, z, yaw); K.box('metal', DARK, 0.15, 0.014, 0.13, x, 0.007, z, yaw); K.box('metal', DARK, 0.09, 0.012, 0.09, x, 1.02, z, yaw); }
  for (const y of [0.25, 0.5, 0.75]) K.rod('metal', STEEL, [ax, y, az], [bx, y, bz], 0.0125, 6);
  for (let i = 0; i < n; i += 2) { const m = Math.min(n, i + 2), [x, z] = at((i + m) / 2 / n); W.push(timber((m - i) * L / n - 0.008, 0.045, 0.11, i * 0.137).rotateY(yaw).translate(x, 1.048, z)); }
}
function rope(a, b, d, r) { const l = []; for (let i = 0; i <= 8; i++) { const t = i / 8; l.push(V(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - d * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t)); } return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(l), 8, r, 6); }
/** timber posts with two ropes along a closed line of corners */
function ropes(K, W, C, R) {
  C.forEach(([ax, az], k) => {
    const [bx, bz] = C[(k + 1) % C.length], L = Math.hypot(bx - ax, bz - az), n = Math.round(L / 2.7), q = [[0, 0.93, 0.07], [0, 0.5, 0.05]];
    for (let i = 0; i < n; i++) {
      const p = (j) => [ax + (bx - ax) * j / n, az + (bz - az) * j / n], [x, z] = p(i), [X, Z] = p(i + 1);
      W.push(timber(0.15, 1.5, 0.15, R()).rotateY((R() - 0.5) * 0.12).translate(x, 0.36 + (R() - 0.5) * 0.03, z));
      for (const [, y, d] of q) { K.put('fabric', ROPE, rope([x, y, z], [X, y, Z], d * (0.8 + R() * 0.4), 0.02)); K.box('fabric', ROPE, 0.172, 0.055, 0.172, x, y, z); }
    }
  });
}
/** a ring from a profile of [radius, height] points; its outside is to the left of the way along it */
function turned(prof, n, a0 = 0, a1 = Math.PI * 2) {
  const p = [], m = [], ix = [];
  for (let j = 0; j < prof.length - 1; j++) { const [r0, y0] = prof[j], [r1, y1] = prof[j + 1], l = Math.hypot(r1 - r0, y1 - y0), nr = -(y1 - y0) / l, ny = (r1 - r0) / l, b = p.length / 3;
    for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * i / n, c = Math.cos(a), s = Math.sin(a); p.push(c * r0, y0, s * r0, c * r1, y1, s * r1); m.push(c * nr, ny, s * nr, c * nr, ny, s * nr); if (i < n) ix.push(b + i * 2, b + i * 2 + 2, b + i * 2 + 1, b + i * 2 + 2, b + i * 2 + 3, b + i * 2 + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(m, 3)); g.setIndex(ix); return g;
}
export const BED = 0.42; // height of the soil in the round bed
/** the round bed: a concrete wall one can sit on, soil up to the tall wall behind it */
export function bed(scene, r, r1) {
  const l = [], n = 120, s = Math.PI * 2 / n, g = turned([[r, -0.03], [r, 0.415], [r + 0.02, 0.44], [r + 0.46, 0.44], [r + 0.46, 0.3]], n);
  scene.add(sh(new THREE.Mesh(g, triMaterial('form', { scale: 0.42, color: 0xdedcd6 }))));
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const a = (i + 0.5) * s, q = r + 0.065 + k * 0.145; l.push(timber(0.132, 0.042, q * s - 0.01, (i * 0.31 + k * 0.17) % 1).rotateY(-a).translate(Math.cos(a) * q, 0.462, Math.sin(a) * q)); }
  wood(scene, l, { color: 0xc9a27a, bw: 0.132, bl: 2.2 });
  const soil = new THREE.Mesh(turned([[r + 0.44, BED - 0.02], [r + 2.4, BED + 0.05], [r1, BED + 0.02]], 96), triMaterial('grass', { scale: 0.42, color: 0xf2f6dc, kind: 'plain' })); soil.receiveShadow = true; scene.add(soil);
}
/** a split-rail fence round a meadow, on the ground as it lies; free: places that stay open */
export function meadowFence(scene, free = () => false) {
  const e = P.EDGE, R = rng(311), C = [[e.x0, e.z0], [e.x1, e.z0], [e.x1, e.z1], [e.x0, e.z1]], y = (x, z) => P.heightAt(x, z), X = V(1, 0, 0), q = new THREE.Quaternion();
  C.forEach(([ax, az], k) => {
    const [bx, bz] = C[(k + 1) % 4], L = Math.hypot(bx - ax, bz - az), n = Math.round(L / 2.9), l = [], out = [[0, -1], [1, 0], [0, 1], [-1, 0]][k];
    for (let i = 0; i < n; i++) {
      const p = (j) => [ax + (bx - ax) * j / n, az + (bz - az) * j / n], [x, z] = p(i), [x1, z1] = p(i + 1); if (free((x + x1) / 2, (z + z1) / 2)) continue;
      l.push(timber(0.14, 1.75, 0.14, R()).rotateY(R() * 0.3).rotateX((R() - 0.5) * 0.05).translate(x, y(x, z) + 0.32, z));
      for (const h of [0.42, 0.78, 1.08]) { // the rails lie on the outside of the posts, their ends past each other
        const s = 0.085 + ((i + (h > 0.5 ? 1 : 0)) % 2) * 0.05, A = V(x + out[0] * s, y(x, z) + h + (R() - 0.5) * 0.05, z + out[1] * s), B = V(x1 + out[0] * s, y(x1, z1) + h + (R() - 0.5) * 0.05, z1 + out[1] * s), d = B.clone().sub(A), w = d.length() + 0.34;
        l.push(timber(w, 0.085 + R() * 0.03, 0.055 + R() * 0.02, R()).rotateX((R() - 0.5) * 0.3).applyQuaternion(q.setFromUnitVectors(X, d.normalize())).translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2)); }
    }
    wood(scene, l, { bw: 0.46, bl: 7.5, color: 0xa99680 });
  });
}
/** places for spectators behind the barriers, the railing and the ropes: [x, y, z, yaw] */
export function stands(R, n) {
  if (P.MAP.id === 'rom') { const [a, b] = P.MAP.oval; return Array.from({ length: n }, () => { let t = R() * Math.PI * 2; if (Math.abs(t - 0.734) < 0.17 || Math.abs(Math.sin(t)) < 0.13) t += 0.4; const c = Math.cos(t), s = Math.sin(t), l = Math.hypot(c / a, s / b), nx = c / a / l, nz = s / b / l, o = 0.95 + R() * 0.7; return [a * c + nx * o, 4.3, b * s + nz * o, Math.atan2(-nx, -nz) + (R() - 0.5) * 0.7]; }); }
  const e = P.EDGE, out = [], cx = (e.x0 + e.x1) / 2, cz = (e.z0 + e.z1) / 2, id = P.MAP.id, lamps = lampSpots(); if (!P.MAP.rim || P.MAP.theme === 'dirt') return out;
  const put = (x, z, nx, nz) => { if (P.solidsNear(x, z).some((s) => s.x !== undefined && Math.hypot(s.x - x, s.z - z) < s.r + 0.35) || lamps.some((l) => Math.hypot(l[0] - x, l[1] - z) < 0.6) || out.some((q) => Math.hypot(q[0] - x, q[2] - z) < 0.62)) return; out.push([x, -0.02, z, Math.atan2(-nx, -nz) + (R() - 0.5) * 0.9]); };
  // a group side by side at the edge, some behind them; n: which way is out
  const group = (x, z, nx, nz, m) => { for (let i = 0; i < m; i++) { const s = (i - (m - 1) / 2) * 0.78 + (R() - 0.5) * 0.24, d = 0.5 + R() * 0.2 + (R() < 0.22 ? 0.85 : 0); put(x + nx * d - nz * s, z + nz * d + nx * s, nx, nz); } };
  const L = []; if (P.MAP.tall) for (const [ax, az, bx, bz] of GATES) { const x = (ax + bx) / 2, z = (az + bz) / 2, w = Math.hypot(bx - ax, bz - az), v = Math.abs(bx - ax) > Math.abs(bz - az), nx = v ? 0 : Math.sign(x - cx), nz = v ? Math.sign(z - cz) : 0; for (const k of w > 9 ? [-0.27, 0.23] : [0]) L.push([x + (bx - ax) * k, z + (bz - az) * k, nx, nz, 2 + Math.floor(R() * 3)]); }
  const side = (ax, az, bx, bz, nx, nz, k) => { for (let i = 0; i < k; i++) { const t = (i + 0.2 + R() * 0.6) / k; L.push([ax + (bx - ax) * t, az + (bz - az) * t, nx, nz, 1 + Math.floor(R() * 3)]); } };
  if (['paris', 'gizeh', 'santorin'].includes(id)) { const k = 4; side(e.x0, e.z0 + 5, e.x0, e.z1 - 5, -1, 0, k - 1); side(e.x1, e.z0 + 5, e.x1, e.z1 - 5, 1, 0, k); side(e.x0 + 5, e.z1, e.x1 - 5, e.z1, 0, 1, k); side(e.x0 + 5, e.z0, e.x1 - 5, e.z0, 0, -1, k); }
  if (id === 'mega') { side(e.x0, 30, e.x0, e.z1 - 8, -1, 0, 9); side(e.x1, 30, e.x1, e.z1 - 8, 1, 0, 6); } if (id === 'park' || P.MAP.make) side(e.x0, e.z0 + 4, e.x0, e.z1 - 4, -1, 0, 5); if (id === 'bowls') { side(e.x0, e.z0 + 5, e.x0, e.z1 - 5, -1, 0, 4); side(e.x1, e.z0 + 5, e.x1, e.z1 - 5, 1, 0, 3); side(e.x0 + 5, e.z1, e.x1 - 5, e.z1, 0, 1, 4); side(e.x0 + 5, e.z0, e.x1 - 5, e.z0, 0, -1, 3); }
  for (let i = L.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [L[i], L[j]] = [L[j], L[i]]; } for (const g of L) if (out.length < n) group(...g); return out;
}
/** what closes the open sides of the map with this theme */
export function rims(scene) {
  const e = P.EDGE, K = new Kit(), W = [], id = P.MAP.id;
  const ring = () => { for (const q of [[e.x0, e.z0, e.x1, e.z0], [e.x1, e.z0, e.x1, e.z1], [e.x1, e.z1, e.x0, e.z1], [e.x0, e.z1, e.x0, e.z0]]) railing(K, W, ...q); };
  if (id === 'paris') ring();
  if (id === 'santorin') for (const [ax, az, bx, bz] of [[e.x0, e.z0, e.x1, e.z0], [e.x1, e.z0, e.x1, e.z1], [e.x1, e.z1, e.x0, e.z1], [e.x0, e.z1, e.x0, e.z0]]) { // a low white wall, its top rounded and blue
    const L = Math.hypot(bx - ax, bz - az), y = Math.atan2(bx - ax, bz - az), nx = -(bz - az) / L * -0.17, nz = (bx - ax) / L * -0.17, cx = (ax + bx) / 2 - nx, cz = (az + bz) / 2 - nz; K.box('fabric', 0xf1eee6, 0.34, 0.92, L + 0.34, cx, 0.44, cz, y); K.box('fabric', 0xf6f3ec, 0.4, 0.12, L + 0.4, cx, 0.92, cz, y, { r: 0.05 }); for (let s = 1.4; s < L - 1; s += 2.8) { const x = ax + (bx - ax) * s / L, z = az + (bz - az) * s / L; for (const o of [-1, 1]) K.box('paint', 0x1f5fae, 0.03, 0.1, 1.5, x - nx + (bz - az) / L * 0.172 * o, 0.6, z - nz - (bx - ax) / L * 0.172 * o, y); }
  }
  if (id === 'park' || id === 'mega' || P.MAP.make) railing(K, W, e.x0, e.z0, e.x0, e.z1);
  if (id === 'bowls' || id === 'gizeh') { ropes(K, W, [[e.x0, e.z0], [e.x1, e.z0], [e.x1, e.z1], [e.x0, e.z1]], rng(47)); }
  K.build(scene); wood(scene, W, id !== 'bowls' && id !== 'gizeh' ? { bw: 0.2, color: 0xb98a5e } : { bw: 0.2, bl: 2.4, color: 0xb39a78 });
}
