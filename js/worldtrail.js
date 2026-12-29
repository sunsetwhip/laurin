// Everything one sees on a downhill: hillside, track, wooden bridges and ramps, forest, rocks, gates and tape.
import * as THREE from 'three';
import * as P from './park.js';
import { rng, smoothstep, noise2, fbm, clamp } from './noise.js';
import { terrainMaterial, GROUND } from './terrain.js';
import { arch, resetArch } from './arch.js';
import { meadow } from './meadow.js';
import { grass, bushes, shape, leafMaterial, shadowTwin, woods } from './plants.js';
import { triMaterial } from './mats.js';
import { boardMaterial, timber } from './boards.js';
import { image } from './tex.js';
import { signTex } from './textures.js';
import { mergeGeos } from './build.js';
import { sea } from './world.js';
import { landMesh, landMaterial, landWoods, LAND_TOL } from './landview.js';
import { hillTiles, bandTiles, byDistance } from './tiles.js';
import { sights } from './sights.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const LOOK = {
  forest: { trees: 1, step: 6.2, kinds: { beech: 0.46, oak: 0.2, fir: 0.34 }, near: 2.4, size: [1.0, 1.9], grass: 26000, bush: 420, rocks: 260, rock: ['moss', 0xffffff], far: { trees: 700, reach: 0.45 }, sets: [['Tuft', 'tuft.webp', 0.62, 0.9], ['TuftDry', 'tuft.webp', 0.2, 0.8], ['Tall', 'tall.webp', 0.18, 0.6]], out: [0.12, 0.13, 0.06] },
  alpine: { trees: 0.5, step: 9, kinds: { fir: 0.94, pine: 0.06 }, near: 4, size: [0.8, 1.5], grass: 42000, bush: 120, rocks: 620, rock: ['rock', 0xf0f2f6], far: { trees: 270, snow: 400 }, sets: [['Tuft', 'tuft.webp', 0.7, 0.62], ['TuftDry', 'tuft.webp', 0.2, 0.55], ['Tall', 'tall.webp', 0.1, 0.4]], out: [0.17, 0.2, 0.08] },
  canyon: { trees: 0, step: 14, kinds: {}, near: 3, size: [0.8, 1.2], grass: 5200, bush: 170, rocks: 760, rock: ['rock', 0xffa070], far: {}, sets: [['TuftDry', 'tuft.webp', 0.9, 0.7], ['Tall', 'tall.webp', 0.1, 0.4]], tuft: 0xe8c890, bushTint: 0xd8c890, out: [0.42, 0.24, 0.13] },
  coast: { trees: 0.55, step: 10, kinds: { pine: 0.62, beech: 0.2, oak: 0.18 }, near: 4, size: [0.7, 1.25], grass: 42000, bush: 420, rocks: 330, rock: ['rock', 0xe8dcc8], far: { trees: 260 }, sets: [['Tuft', 'tuft.webp', 0.6, 0.75], ['TuftDry', 'tuft.webp', 0.25, 0.75], ['Tall', 'tall.webp', 0.15, 0.6]], out: [0.16, 0.18, 0.07] },
  // clump: 0 = trees stand everywhere alike, avenue: a row of trees on both sides of the track (kind, distance between them), lawn: how thick the meadow is, tape: false = no tape in the turns
  lava: { trees: 0, step: 14, kinds: {}, near: 3, size: [0.6, 1], grass: 15000, bush: 40, rocks: 560, rock: ['rock', 0x56504e], far: { snow: 372 }, sets: [['Tuft', 'tuft.webp', 0.45, 0.4], ['TuftDry', 'tuft.webp', 0.55, 0.42]], tuft: 0xd0c890, bushTint: 0xb8c088, lawn: 0, out: [0.1, 0.1, 0.075] },
  sakura: { trees: 0.62, step: 8.2, kinds: { cherry: 0.66, beech: 0.16, fir: 0.18 }, near: 3, size: [0.62, 0.95], avenue: ['cherry', 8.5, 0.74], grass: 34000, bush: 200, rocks: 110, rock: ['moss', 0xffffff], far: { trees: 330, snow: 455 }, sets: [['Tuft', 'tuft.webp', 0.78, 0.62], ['Tall', 'tall.webp', 0.22, 0.5]], out: [0.17, 0.16, 0.09] },
  barrio: { trees: 0.2, step: 12, kinds: { pine: 0.55, oak: 0.45 }, near: 6, size: [0.55, 0.9], grass: 6000, bush: 90, rocks: 70, rock: ['rock', 0xe0ccb0], far: { trees: 60 }, sets: [['TuftDry', 'tuft.webp', 0.7, 0.55], ['Tall', 'tall.webp', 0.3, 0.45]], lawn: 0.5, tape: false, out: [0.26, 0.24, 0.21] },
  fjord: { trees: 0.13, step: 10, kinds: { beech: 1 }, near: 4, size: [0.36, 0.62], grass: 42000, bush: 130, rocks: 560, rock: ['rock', 0xa9aeb8], far: { snow: 392 }, sets: [['Tuft', 'tuft.webp', 0.66, 0.56], ['TuftDry', 'tuft.webp', 0.24, 0.5], ['Tall', 'tall.webp', 0.1, 0.4]], out: [0.16, 0.18, 0.1] },
  jungle: { trees: 0.8, step: 8.6, kinds: { oak: 0.5, beech: 0.5 }, near: 3.6, size: [0.85, 1.55], grass: 30000, bush: 430, rocks: 130, rock: ['moss', 0xc9b49a], far: { trees: 620, reach: 0.7 }, sets: [['Tuft', 'tuft.webp', 0.86, 0.72], ['Tall', 'tall.webp', 0.14, 0.5]], tuft: 0xbfe08a, bushTint: 0xb8dc84, lawn: 0.7, tape: false, out: [0.11, 0.14, 0.05] },
  // wet: grass and bushes grow only below this height
  clay: { trees: 0, step: 14, kinds: {}, near: 3, size: [0.6, 1], grass: 16000, bush: 260, wet: 7.5, rocks: 170, rock: ['rock', 0xf0b48c], far: { snow: 430 }, sets: [['Tuft', 'tuft.webp', 0.6, 0.6], ['Tall', 'tall.webp', 0.4, 0.6]], tape: false, lawn: 0, out: [0.42, 0.29, 0.19] },
  snow: { trees: 0.12, step: 11, kinds: { fir: 1 }, near: 5, size: [0.6, 1.05], grass: 5200, bush: 0, rocks: 520, rock: ['rock', 0xb9bec8], far: { trees: 20, snow: -40 }, sets: [['TuftDry', 'tuft.webp', 1, 0.36]], tuft: 0xd8b890, lawn: 0, snowy: 1, tone: (c, R) => c.setHSL(0.36 + R() * 0.06, 0.12, 0.4 + R() * 0.16), out: [0.55, 0.58, 0.63] },
};
/** one of the names, by share */
export const pick = (o, r) => { let k; for (k in o) if ((r -= o[k]) < 0) return k; return k; };
const shadowed = (m) => { m.castShadow = true; m.receiveShadow = true; return m; };

// ---------------------------------------------------------------- ground
export function hillMesh(T, group, mat, Q) {
  const W = T.hw, H = T.hh, c = T.hc, n = W * H, N = Q === 'low' ? 0 : Q === 'mid' ? 2 : 3, pos = new Float32Array(n * 3), at = new Float32Array(n * 3), nor = new Float32Array(n * 3), q = { s: 0, l: 0, i: 0, t: 0, d: 0 };
  const h = (i, j) => T.hill[clamp(j, 0, H - 1) * W + clamp(i, 0, W - 1)];
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const k = j * W + i, x = T.hx + i * c, z = T.hz + j * c; let y = h(i, j), m = 9;
    if (T.find(x, z, q)) { const e = Math.max(q.d - (T.at(T.w, q.s) + T.sh), -q.s - 2.6, q.s - T.len - 2.6); m = e + 0.35; // the track ends 3.4 m behind the start and the finish: from there on the hill closes the ground
      if (e < -4.4) y = Math.min(y, T.sl(q.s, q.l, x, z, true)) - 1.5; }
    pos.set([x, y, z], k * 3); at[k * 3 + 2] = m; const nx = (h(i - 1, j) - h(i + 1, j)) / (2 * c), nz = (h(i, j - 1) - h(i, j + 1)) / (2 * c), l = Math.hypot(nx, 1, nz); nor.set([nx / l, 1 / l, nz / l], k * 3);
  }
  return hillTiles(T, group, mat, N, Q, pos, nor, at);
}
// the mountains beyond the hillside, and the woods on them
function beyond(T, group, kind, Q, time, sandY) {
  const M = T.def.macro, L = LOOK[kind], e = 9, small = Q === 'low' || Q === 'mid', b = { x0: T.hx + e, x1: T.hx + (T.hw - 1) * T.hc - e, z0: T.hz + e, z1: T.hz + (T.hh - 1) * T.hc - e };
  const o = { cx: (b.x0 + b.x1) / 2, cz: (b.z0 + b.z1) / 2, hole: b, height: (x, z) => T.hillAt(x, z), rest: (x, z, t) => T.fall(z) + M(T, x, z, t), r: (x, z) => M.r(T, x, z), ...M.o, ...L.far, sandY, time, cell: small ? 16 : 8, n: small ? 512 : 1024, tol: LAND_TOL[Q] }; for (const k of ['trees', 'snow']) if (o[k] > 0) o[k] += T.risen; // the lines of trees and snow keep their distance to the start
  landMesh(group, landMaterial(kind, o), o); landWoods(group, kind, Q, o);
}
/** the normal of the hillside mesh at any place: where the track ends, both must take the light alike */
function hillNormal(T, x, z, o, at) {
  const W = T.hw, H = T.hh, c = T.hc, h = (i, j) => T.hill[clamp(j, 0, H - 1) * W + clamp(i, 0, W - 1)], u = clamp((x - T.hx) / c, 0, W - 1.001), v = clamp((z - T.hz) / c, 0, H - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j; let nx = 0, ny = 0, nz = 0;
  for (const [p, q, w] of [[i, j, (1 - a) * (1 - b)], [i + 1, j, a * (1 - b)], [i, j + 1, (1 - a) * b], [i + 1, j + 1, a * b]]) { const gx = (h(p - 1, q) - h(p + 1, q)) / (2 * c), gz = (h(p, q - 1) - h(p, q + 1)) / (2 * c), l = w / Math.hypot(gx, 1, gz); nx += gx * l; ny += l; nz += gz * l; }
  const l = Math.hypot(nx, ny, nz); o[at] = nx / l; o[at + 1] = ny / l; o[at + 2] = nz / l;
}
export function ribbon(T, group, mat, Q) {
  const pave = GROUND[T.def?.ground]?.pave, flights = T.feats.filter((f) => f.kind === 'stairs'); // every other flight of stairs is painted
  const rows = new Set(), add = (s) => rows.add(Math.round(clamp(s, -3.4, T.len + 3.4) * 1000) / 1000); for (let s = -3.4; s <= T.len + 3.4; s += 0.6) add(s);
  for (const f of T.feats) { for (const u of f.rows) add(f.s0 + u); if (f.wood) for (const u of f.wood) for (const e of [-0.01, 0.01]) add(f.s0 + u + e); }
  let R = [...rows].sort((a, b) => a - b); { const o = [R[0]]; const f0 = (s) => T.feat(s); for (const s of R.slice(1)) if (s - o[o.length - 1] > (f0(s) ? 0.006 : 0.2)) o.push(s); R = o; }
  // a step in the track (the lip of a jump, the edge of a drop): both its edges stand there twice, once in the light of the ground and once in the light of the wall
  { const y = (s) => { const [x, z] = T.point(s); return T.sl(s, 0, x, z, true); }; R = R.flatMap((s, i) => { const a = R[i - 1], b = R[i + 1]; if (b - s < 0.02 && Math.abs(y(b) - y(s)) > 0.08) return [s - 0.0006, s]; return s - a < 0.02 && Math.abs(y(s) - y(a)) > 0.08 ? [s, s + 0.0006] : [s]; }); }
  const u = Q === 'low' ? [0, 0.3, 0.6, 0.85, 1] : [0, 0.13, 0.27, 0.42, 0.57, 0.71, 0.84, 0.93, 1], e = Q === 'low' ? [0.4, 1, 0] : [0.09, 0.22, 0.4, 0.62, 0.82, 1, 0], C = []; for (const v of e) C.push([1, v]); // [factor of half width, factor of shoulder]
  const cols = []; [...C].reverse().forEach(([, v], i) => cols.push([-1, v, i === 0])); [...u].reverse().forEach((v) => cols.push([-v, 0])); u.slice(1).forEach((v) => cols.push([v, 0])); C.forEach(([, v], i) => cols.push([1, v, i === C.length - 1]));
  const W = cols.length, n = R.length * W, pos = new Float32Array(n * 3), at = new Float32Array(n * 3);
  R.forEach((s, r) => {
    const w = T.at(T.w, s), [cx, cz] = T.point(clamp(s, 0, T.len)), a = T.yaw(s), ov = s < 0 ? s : s > T.len ? s - T.len : 0, bx = cx + Math.sin(a) * ov, bz = cz + Math.cos(a) * ov, ca = Math.cos(a), sa = Math.sin(a), fd = smoothstep(-3.4, 0, s) * smoothstep(T.len + 3.4, T.len, s);
    cols.forEach(([f, v, skirt], c) => { const l = skirt ? Math.sign(f) * (w + T.sh + 0.5) : f * w + Math.sign(f) * v * T.sh * 0.999, x = bx + ca * l, z = bz - sa * l; let y = T.sl(s, l, x, z, true); if (skirt) y = T.hillAt(x, z) - 0.25; const k = (r * W + c) * 3; pos[k] = x; pos[k + 1] = y; pos[k + 2] = z; const al = Math.abs(l), ft = T.feat(s), br = ft?.bridge ? smoothstep(0, 2, s - ft.s0) * smoothstep(0, 2, ft.s1 - s) : 0; at[k] = (pave ? (1 - smoothstep(w + T.sh * 0.72, w + T.sh * 1.02, al)) * (ft?.kind === 'stairs' ? (pave === 2 || flights.indexOf(ft) & 1 ? 2 : 3) : 1) : 1 - smoothstep(w * 0.72, w + 0.6, al)) * (ft?.kind === 'stairs' ? 1 : fd) * (1 - br); at[k + 1] = l / w; at[k + 2] = s; });
  });
  const ix = []; for (let r = 0; r < R.length - 1; r++) if (R[r + 1] - R[r] > 0.002) for (let c = 0; c < W - 1; c++) { const k = r * W + c; ix.push(k, k + 1, k + W, k + 1, k + W + 1, k + W); }
  // l grows to the left of the riding direction: the winding above looks up only if turned
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(ix.length > 0 ? ix : undefined); g.computeVertexNormals(); const N = g.attributes.normal; let up = 0; for (let i = 0; i < n; i += 97) up += N.getY(i); const flip = up < 0; if (flip) for (let i = 0; i < n * 3; i++) N.array[i] *= -1;
  cols.forEach(([, v, skirt], c) => { if (skirt || v === 1) for (let r = 0; r < R.length; r++) { const k = (r * W + c) * 3; hillNormal(T, pos[k], pos[k + 2], N.array, k); } });
  let wm = 0; for (const s of R) wm += T.at(T.w, s) / R.length; const cross = cols.map(([f, v, skirt]) => (skirt ? Math.sign(f) * (wm + T.sh + 0.5) : f * wm + Math.sign(f) * v * T.sh));
  return bandTiles(group, mat, Q, pos, N.array, at, R, cross, flip);
}

// ---------------------------------------------------------------- wood
function woodwork(T, group, R) {
  const planks = [], logs = []; const box = (list, w, h, d, m) => { const g = timber(w, h, d, R()); g.applyMatrix4(m); list.push(g); };
  for (const f of T.feats) {
    if (!f.wood) continue; const [u0, u1] = f.wood, pw = 0.27, gap = 0.016; let u = u0;
    const pt = (u, l, dy = 0) => { const s = f.s0 + u, [x, z] = T.point(s, l); return V(x, T.at(T.y, s) + f.h(Math.min(u, (f.lip ?? 1e9) - 0.003)) + dy, z); };
    const w = T.at(T.w, f.s0 + (u0 + u1) / 2);
    while (u < u1 - 0.05) { const a = pt(u, 0), b = pt(Math.min(u + pw, u1), 0), c = a.clone().add(b).multiplyScalar(0.5), fw = b.clone().sub(a).normalize(), yaw = T.yaw(f.s0 + u + pw / 2), side = V(Math.cos(yaw), 0, -Math.sin(yaw)), up = V().crossVectors(fw, side).normalize(); if (up.y < 0) up.negate(); const m = new THREE.Matrix4().makeBasis(side, up, fw); const ww = T.at(T.w, f.s0 + u) * 2 + 0.06 + R() * 0.12; c.addScaledVector(up, -0.024 - R() * 0.004); m.setPosition(c); box(planks, ww, 0.045, a.distanceTo(b) - gap, m); u += pw; }
    // beams, posts, braces
    const beam = (list, A, B, t = 0.09, h = 0.16) => { const d = B.clone().sub(A), L = d.length(); if (L < 0.05) return; const m = new THREE.Matrix4().lookAt(A, B, Math.abs(d.y / L) > 0.95 ? V(1, 0, 0) : V(0, 1, 0)).setPosition(A.clone().add(B).multiplyScalar(0.5)); box(list, t, h, L, m); };
    const free = T.gorge?.f === f, step = f.bridge ? 2 : 1.25, n = Math.max(1, Math.round((u1 - u0) / step));
    for (const sx of [-1, 1]) for (let i = 0; i < n; i++) { const a = u0 + (u1 - u0) * i / n, b = u0 + (u1 - u0) * (i + 1) / n; const k = f.lip ? Math.min(b, f.lip - 0.01) : b; beam(logs, pt(a, sx * (w - 0.18), -0.13), pt(k, sx * (w - 0.18), -0.13)); if (f.bridge && !free) beam(logs, pt(a, sx * (w - 0.02), 0.09), pt(b, sx * (w - 0.02), 0.09), 0.1, 0.1); }
    if (!free) for (let i = 0; i <= n; i++) { const uu = clamp(u0 + (u1 - u0) * i / n, u0 + 0.1, u1 - 0.12), feet = []; for (const sx of [-1, 1]) { const top = pt(uu, sx * (w - 0.18), -0.1), g = T.height(top.x, top.z, true) - 0.2; feet.push([top, g]); if (top.y - g > 0.35) beam(logs, V(top.x, g, top.z), top, 0.13, 0.13); }
      if (feet[0][0].y - feet[0][1] > 0.9) { beam(logs, V(feet[0][0].x, feet[0][1] + 0.35, feet[0][0].z), feet[1][0].clone().setY(feet[1][0].y - 0.25), 0.05, 0.12); beam(logs, V(feet[1][0].x, feet[1][1] + 0.35, feet[1][0].z), feet[0][0].clone().setY(feet[0][0].y - 0.25), 0.05, 0.12); } }
  }
  if (planks.length) { const m = shadowed(new THREE.Mesh(mergeGeos(planks), boardMaterial({ bw: 0.2 }))); group.add(m); const l = shadowed(new THREE.Mesh(mergeGeos(logs), boardMaterial({ bw: 0.2, color: 0x7d5844 }))); group.add(l); }
}

// ---------------------------------------------------------------- props
export function rockShape(seed, det = 3) {
  const g = new THREE.IcosahedronGeometry(1, det), p = g.attributes.position, v = V(), R = rng(seed), cut = Array.from({ length: 9 }, () => [V(R() - 0.5, R() * 0.9 - 0.3, R() - 0.5).normalize(), 0.55 + R() * 0.35]);
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).normalize(); let r = 1; for (const [n, d] of cut) { const k = v.dot(n); if (k > 0.05) r = Math.min(r, d / k); } r *= 1 + 0.16 * noise2(v.x * 2.3 + seed, v.y * 2.3 + v.z * 1.7) + 0.06 * noise2(v.x * 6 + seed, v.z * 6 + v.y * 5); v.multiplyScalar(r); p.setXYZ(i, v.x, v.y * 0.72, v.z); }
  // smooth normals over the shared corners
  const key = new Map(), nr = new Float32Array(p.count * 3), a = V(), b = V(), c = V(); for (let i = 0; i < p.count; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1).sub(a); c.fromBufferAttribute(p, i + 2).sub(a); b.cross(c); for (let k = 0; k < 3; k++) { const s = [p.getX(i + k), p.getY(i + k), p.getZ(i + k)].map((q) => q.toFixed(3)).join(); const e = key.get(s) || key.set(s, V()).get(s); e.add(b); } }
  for (let i = 0; i < p.count; i++) { const e = key.get([p.getX(i), p.getY(i), p.getZ(i)].map((q) => q.toFixed(3)).join()); a.copy(e).normalize().toArray(nr, i * 3); } g.setAttribute('normal', new THREE.BufferAttribute(nr, 3)); g.deleteAttribute('uv'); return g;
}
/** instances in tiles that vanish beyond `cull` metres. items: [x, y, z, sx, sy, sz, yaw, tilt] */
export function scatter(group, geos, mats, items, cull, o = {}) {
  let S = o.tile ?? 28; const K = o.kinds ?? 1, cells = (S) => new Set(items.map((t, i) => `${Math.floor(t[0] / S)}|${Math.floor(t[2] / S)}|${i % K}`)).size; while (S < cull && items.length / cells(S) < 9) S *= 2; // few things: larger tiles, or each would be a draw of its own
  const by = new Map(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), tiles = [], col = new THREE.Color(), R = rng(8);
  items.forEach((t, i) => { const k = `${Math.floor(t[0] / S)}|${Math.floor(t[2] / S)}|${i % (o.kinds ?? 1)}`; (by.get(k) || by.set(k, []).get(k)).push(t); });
  for (const [k, l] of by) { const kind = +k.split('|')[2]; geos[kind].forEach((g, j) => { const im = new THREE.InstancedMesh(g, mats[j], l.length); l.forEach((t, i) => { q.setFromEuler(e.set(t[7] || 0, t[6] || 0, (t[7] || 0) * 0.6)); im.setMatrixAt(i, m.compose(V(t[0], t[1], t[2]), q, V(t[3], t[4], t[5]))); if (o.leaf === j) im.setColorAt(i, col.setHSL(0.2 + R() * 0.06, 0.3 + R() * 0.25, 0.72 + R() * 0.2)); }); if (o.leaf === j) { im.userData.noAO = true; shadowTwin(im, o.map, o.time, 0.03, 0.1); } im.castShadow = im.receiveShadow = true; im.computeBoundingSphere(); im.computeBoundingBox(); group.add(im); tiles.push(im); }); }
  return (c) => { for (const t of tiles) { const b = t.boundingSphere; t.visible = Math.hypot(b.center.x - c.x, b.center.z - c.z) - b.radius < cull; } };
}
export function gate(T, group, s, text, col, big, brand = 0) {
  const [x, z] = T.point(s), y = T.at(T.y, s) + 0.02, r = big === 2 ? 0.8 : big ? 0.58 : 0.48; // the ground under the feet: beside the track
  arch(group, { x, y, z, yaw: T.yaw(s), hw: T.at(T.w, s) + 0.45, H: big === 2 ? 7.2 : big ? 4.9 : 4.35, r, col, text, brand, foot: (l) => (T.height ? T.height(...T.point(s, l), true) : P.heightAt(...T.point(s, l))) });
}
function tape(T, group) { // stakes and red-white tape on the outside of the turns and beside the big jumps
  const stakes = [], pos = [], uv = [], ix = []; const run = (s0, s1, side) => { let prev = null; for (let s = s0; s <= s1; s += 3) { const l = side * (T.at(T.w, s) + 2.3), [x, z] = T.point(s, l), y = T.height(x, z); stakes.push([x, y, z]); const p = V(x, y + 0.86, z); if (prev) { const n = 5; for (let i = 0; i < n; i++) for (const t of [i / n, (i + 1) / n]) { const q = prev.clone().lerp(p, t); q.y -= Math.sin(t * Math.PI) * 0.09; pos.push(q.x, q.y - 0.035, q.z, q.x, q.y + 0.035, q.z); const L = t * 3; uv.push(L, 0, L, 1); if (t !== i / n) { const k = pos.length / 3 - 4; ix.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); } } } prev = p; } };
  let s = 0; while (s < T.len) { if (Math.abs(T.at(T.b, s)) > 0.5) { const s0 = s, sg = Math.sign(T.at(T.b, s)); while (s < T.len && T.at(T.b, s) * sg > 0.5) s += 1; if (s - s0 > 8) run(s0 + 1, s - 1, -sg); } s += 1; }
  for (const f of T.feats) if (f.o.big) { run(f.s0 - 4, f.s1, 1); run(f.s0 - 4, f.s1, -1); }
  const st = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.018, 0.018, 1.25, 7).translate(0, 0.4, 0), new THREE.MeshStandardMaterial({ color: 0xd9c9a8, roughness: 0.8 }), stakes.length), m = new THREE.Matrix4(); stakes.forEach((p, i) => st.setMatrixAt(i, m.makeRotationZ(noise2(p[0], p[2]) * 0.12).setPosition(...p))); st.castShadow = true; st.computeBoundingSphere(); group.add(st);
  const c = document.createElement('canvas'); c.width = 64; c.height = 8; const g = c.getContext('2d'); g.fillStyle = '#f4f2ee'; g.fillRect(0, 0, 64, 8); g.fillStyle = '#d02a22'; g.fillRect(0, 0, 32, 8); const tx = new THREE.CanvasTexture(c); tx.wrapS = THREE.RepeatWrapping; tx.repeat.x = 2; tx.colorSpace = THREE.SRGBColorSpace; tx.anisotropy = 8;
  const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); q.setIndex(ix); q.computeVertexNormals(); const me = new THREE.Mesh(q, new THREE.MeshStandardMaterial({ map: tx, side: THREE.DoubleSide, roughness: 0.5 })); me.castShadow = true; me.userData.noAO = true; group.add(me);
}

export function buildTrail(root, time, Q) {
  const T = P.TRAIL, kind = T.def.ground, L = LOOK[kind], R = rng(41), group = root, small = Q === 'low' || Q === 'mid', far = Math.max(1, T.len / 1150), q = { s: 0, l: 0, i: 0, t: 0, d: 0 }, sandY = T.def.sea !== undefined ? T.def.sea + 1.4 : undefined;
  const pave = GROUND[kind].pave; T.fine = Q !== 'low'; const glade = kind === 'forest' && Q !== 'low'; const ground = byDistance([...ribbon(T, group, terrainMaterial(kind, { sandY, glade }), Q), ...hillMesh(T, group, terrainMaterial(kind, { clip: 1, sandY, glade, step: T.def.crag ? T.layer : 0 }), Q)], Q); beyond(T, group, kind, Q, time, sandY); woodwork(T, group, R); if (L.tape !== false) tape(T, group); const seen = sights(T, group, time, Q);
  resetArch(); gate(T, group, 9, 'START', 0xc8391f, true, 0); T.gates.slice(0, -1).forEach((s, i) => gate(T, group, s, `TOR ${i + 1}`, 0xe08a1e, false, 1 + (i % 7))); gate(T, group, T.len - 22, 'ZIEL', 0x1b5fa8, true, 7);
  if (T.def.sea !== undefined) sea(group, T.def.sea, 0x0d3a4c, [[-4400, 4400, T.box.z1 - (T.def.seaIn ?? 30), T.box.z1 + 4400]], time);
  // trees: jittered grid, none on the track, solid only where one can reach them
  const x0 = T.hx + 8, x1 = T.hx + (T.hw - 1) * T.hc - 8, z0 = T.hz + 8, z1 = T.hz + (T.hh - 1) * T.hc - 8, list = [], slope = (x, z) => Math.hypot(T.hillAt(x + 1.5, z) - T.hillAt(x - 1.5, z), T.hillAt(x, z + 1.5) - T.hillAt(x, z - 1.5)) / 3, st = L.step * (Q === 'low' ? 1.5 : Q === 'mid' ? 1.2 : 1);
  const clear = (x, z, m) => { if (!T.find(x, z, q)) return 99; return q.d - T.at(T.w, q.s) - m; };
  if (L.trees) for (let z = z0; z < z1; z += st) for (let x = x0; x < x1; x += st) {
    const d = T.distAt(x, z), p = L.trees * (d < 40 ? 1 : d < 80 ? 0.75 : 0.5) * (kind === 'forest' ? 0.16 + 0.84 * smoothstep(-0.16, 0.12, fbm(x * 0.024, z * 0.024, 2)) : smoothstep(-0.1, 0.35, fbm(x * 0.013 + 3, z * 0.013, 3)) * 2.6 * (kind === 'alpine' ? smoothstep(T.top + 20, T.top * 0.25, T.hillAt(x, z)) : 1)); if (R() > p) continue;
    const px = x + (R() - 0.5) * st * 0.9, pz = z + (R() - 0.5) * st * 0.9, c = clear(px, pz, L.near); if (c < 0 || seen.free?.(px, pz, 1.5) === false || slope(px, pz) > 1.1 || (sandY !== undefined && T.hillAt(px, pz) < sandY + 2.5)) continue;
    const f = L.size[0] + R() * (L.size[1] - L.size[0]); let kd = pick(L.kinds, R()); if (kd === 'fir' && c < 3.1 * f - L.near + 0.8) { if (L.kinds.beech) kd = 'beech'; else continue; } list.push([px, pz, kd, f, T.distAt(px, pz)]); // boughs of a spruce reach down to the ground: keep them off the track
    if (c < 9) P.addSolid({ x: px, z: pz, r: 0.27 * f, h: 1e4 });
  }
  if (L.avenue) { const [kd, gap, f0] = L.avenue; for (let s = 18; s < T.len - 14; s += gap) for (const sg of [-1, 1]) { const u = s + (R() - 0.5) * 2, f = f0 * (0.88 + R() * 0.24), [x, z] = T.point(u, sg * (T.at(T.w, u) + T.sh * 0.4 + 1.5 + R() * 1.1)); if (T.feats.some((q) => (q.bridge || q.o.big) && u > q.s0 - 5 && u < q.s1 + 5) || seen.free?.(x, z, 1.4) === false || clear(x, z, 1.7) < 0 || slope(x, z) > 0.9 || list.some((q) => Math.hypot(q[0] - x, q[1] - z) < 5)) continue; list.push([x, z, kd, f, 0]); P.addSolid({ x, z, r: 0.2 * f, h: 1e4 }); } }
  const ticks = [ground, ...seen.ticks]; woods(group, list, time, Q, L.tone, L.snowy);
  // rocks: a few big ones, many small ones along the edges
  { const n = Math.round(L.rocks * far * (small ? 0.6 : 1)), big = [], little = [], gs = [1, 2, 3].map((s) => [rockShape(s * 7, small ? 2 : 3)]), gl = [4, 5].map((s) => [rockShape(s * 7, 1)]), mat = triMaterial(L.rock[0], { scale: 0.33, color: L.rock[1], kind: 'plain', normal: 1.3 });
    for (let i = 0; i < n; i++) { const s = R() * T.len, sg = R() < 0.5 ? -1 : 1, b = R() < 0.4, off = b ? 1.8 + R() * R() * 26 : 0.25 + R() * R() * 7, f = b ? 0.5 + R() ** 2 * 2.1 : 0.09 + R() * 0.28, [x, z] = T.point(s, sg * (T.at(T.w, s) + off + f)); const c = clear(x, z, b ? 1.2 + f : 0.15 + f); if (c < 0 || (b && seen.free?.(x, z, f) === false)) continue; const y = T.height(x, z, true); (b ? big : little).push([x, y - f * 0.18, z, f, f * (0.7 + R() * 0.5), f * (0.8 + R() * 0.5), R() * 6.3, (R() - 0.5) * 0.5]); if (b && c < 8) P.addSolid({ x, z, r: f * 0.8, h: y + f * 0.55 }); }
    for (let i = 0; i < n * 2; i++) { const s = R() * T.len, sg = R() < 0.5 ? -1 : 1, [x, z] = T.point(s, sg * (T.at(T.w, s) + 0.1 + R() * R() * 2.6)), f = 0.035 + R() * R() * 0.13; if (clear(x, z, 0.02) < 0) continue; little.push([x, T.height(x, z, true) - f * 0.2, z, f, f, f * (0.8 + R() * 0.5), R() * 6.3, R() - 0.5]); }
    ticks.push(scatter(group, gs, [mat], big, small ? 90 : 220, { kinds: 3, tile: 34 }), scatter(group, gl, [mat], little, small ? 28 : 55, { kinds: 2, tile: 26 })); }
  { const n = Math.round(L.bush * far * (small ? 0.5 : 1)), it = [], map = image('bush.webp'); for (let i = 0; i < n; i++) { const s = R() * T.len, sg = R() < 0.5 ? -1 : 1, [x, z] = T.point(s, sg * (T.at(T.w, s) + 1.2 + R() * R() * 22)); if (clear(x, z, 0.9) < 0 || seen.free?.(x, z, 0.8) === false) continue; const y = T.height(x, z, true); if (slope(x, z) > 1.2 || y > (L.wet ?? 1e9) || T.wet?.(x, z, y) || (sandY !== undefined && y < sandY + 1.6)) continue; for (let k = 0; k < 3; k++) { const a = R() * 6.28, f = 0.8 + R() * 1.1; it.push([x + Math.cos(a) * 0.4, y - 0.05, z + Math.sin(a) * 0.4, f, f * (0.8 + R() * 0.3), f, R() * 6.3, 0]); } }
    ticks.push(scatter(group, [shape(small ? 'Bush2' : 'Bush0')], [new THREE.MeshStandardMaterial({ map: image('oakbark.webp'), roughness: 0.95 }), leafMaterial(map, time, 0.03, 0.1, { color: L.bushTint ?? 0xeaf0d8, ctr: [0, 0.5, 0], glow: 0.5 })], it, small ? 50 : 90, { leaf: 1, map, time, tile: 26 })); }
  ticks.push(grass(group, time, Math.round(L.grass * far), (r) => { const s = r() * (T.len + 20) - 6, sg = r() < 0.5 ? -1 : 1, c = clamp(s, 0, T.len), w = T.at(T.w, c), l = sg * (w + (pave ? T.sh : 0) + 0.05 + Math.pow(r(), 1.7) * 15), [x, z] = T.point(c, l); if (pave && !seen.free(x, z, 0)) return null; const f = T.feat(c); if (T.find(x, z, q) && q.d < T.at(T.w, q.s) - 0.05 + 0.5 * r()) return null; if (f?.wood && Math.abs(l) < w + 0.3) return null; if (slope(x, z) > 1.25) return null; const y = T.height(x, z, true); if ((sandY !== undefined && y < sandY + 1.2) || y > (L.wet ?? 1e9) || T.wet?.(x, z, y)) return null; return [x, z, y - 0.03]; }, Q, { sets: L.sets, color: L.tuft }));
  if (kind !== 'canyon' && L.lawn !== 0) { const b = T.box, m = 32; ticks.push(meadow(group, time, Q, { kind, len: kind === 'forest' ? 0.17 : 0.24, x0: b.x0 - m, z0: b.z0 - m, x1: b.x1 + m, z1: b.z1 + m, res: 1, at: (x, z) => {
    const on = T.find(x, z, q), e = on ? q.d - T.at(T.w, q.s) : 99, y = on ? T.height(x, z, true) : T.hillAt(x, z); if (e < -1.5 || (on && T.feat(q.s)?.wood && e < 0.6)) return [y, 0]; const d = smoothstep(0, 1.3, e + noise2(x * 0.7, z * 0.7) * 0.5) * (1 - smoothstep(0.75, 1.15, slope(x, z))) * (kind === 'forest' ? smoothstep(-0.1, 0.35, fbm(x * 0.05 + 2, z * 0.05, 2)) * 0.75 : L.lawn ? smoothstep(0.08, 0.3, fbm(x * 0.045 + 2, z * 0.045, 2)) * L.lawn * 2 : 1); return [y, sandY !== undefined ? d * smoothstep(sandY + 0.8, sandY + 3, y) : d]; } })); }
  return { ticks, out: L.out, blocks: seen.blocks };
}
