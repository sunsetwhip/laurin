// The lines of giant jumps stand on steel scaffolding: posts, ledgers and diagonals under it, banners on its sides, a railing round the top, tape at every lip. In one place it lies on containers.
import * as THREE from 'three';
import * as P from './park.js';
import { Kit } from './kit.js';
import { Signs } from './signs.js';
import { mergeGeos } from './build.js';
import { triMaterial } from './mats.js';
import { rng } from './noise.js';

export const SKIN = 0.95; // how deep the board edge under the rolling surface is; below it one looks through the scaffolding
const ZINC = 0x9ea6ad, DARK = 0x24282e;

/** a sheet lying on the ramp from u0 to u1, v0 to v1 */
function tape(o, u0, u1, v0, v1, col, list) {
  const n = Math.max(1, Math.ceil(Math.abs(u1 - u0) / 0.3)), p = [], nor = [], c = new THREE.Color(col), cs = [], up = 0.008;
  const at = (u, v) => { const [x, z] = o.toWorld(u, v), s = (o.prof.at(Math.min(u + 0.02, o.prof.len)) - o.prof.at(Math.max(0, u - 0.02))) / 0.04, l = Math.hypot(1, s); p.push(x - o.fx * s / l * up, o.prof.at(u) + up / l, z - o.fz * s / l * up); nor.push(-o.fx * s / l, 1 / l, -o.fz * s / l); cs.push(c.r, c.g, c.b); };
  for (let i = 0; i < n; i++) { const a = u0 + (u1 - u0) * i / n, b = u0 + (u1 - u0) * (i + 1) / n; for (const [u, v] of [[a, v0], [b, v0], [b, v1], [a, v0], [b, v1], [a, v1]]) at(u, v); }
  list.push({ p, nor, cs });
}

export function scaffold(root, time, Q) { for (const L of P.LINES) line(root, L, time, Q); }
function line(root, L, time, Q) {
  const { o, lips } = L, K = new Kit(), S = new Signs(time), hw = o.w / 2, small = Q === 'low' || Q === 'mid', bay = small ? 3.4 : 2.55, lift = 2.1, len = o.prof.len, rows = [-hw + 0.28, 0, hw - 0.28], h = (u) => o.prof.at(Math.min(len - 0.01, Math.max(0.01, u))) - SKIN, sides = small ? 4 : 6, [s0, s1] = L.stack || [1e9, 1e9], giant = o.prof.at(0.1) > 15;
  const rod = (u0, y0, v0, u1, y1, v1, r = 0.03, col = ZINC) => { const [x0, z0] = o.toWorld(u0, v0), [x1, z1] = o.toWorld(u1, v1); K.rod('metal', col, [x0, y0, z0], [x1, y1, z1], r, sides); };
  const n = Math.floor((len - 0.6) / bay);
  for (let i = 0; i <= n; i++) {
    const u = 0.3 + i * bay, H = h(u), u1 = u + bay, H1 = i < n ? h(u1) : -1; if (H < 0.25 || (u > s0 && u < s1)) continue; const open = u1 > s0 && u < s1; // open: the containers begin here
    for (const v of rows) { rod(u, 0, v, u, H, v, 0.045); const [x, z] = o.toWorld(u, v); K.box('metal', DARK, 0.26, 0.03, 0.26, x, 0.015, z); }
    for (let y = 0.35, k = 0; y < H - 0.12; y += lift, k++) {
      rod(u, y, rows[0], u, y, rows[2]);
      if (y < H1 && !open) { for (const v of rows) rod(u, y, v, u1, y, v); const y1 = Math.min(y + lift, H, H1); if ((i + k) % 2 === 0 && y1 > y + 0.8) for (const v of [rows[0], rows[2]]) rod((i >> 1) % 2 ? u1 : u, y, v, (i >> 1) % 2 ? u : u1, y1, v, 0.024); }
    }
    rod(u, H, rows[0], u, H, rows[2], 0.05, DARK); if (H1 > 0.25 && !open) for (const v of rows) rod(u, H, v, u1, H1, v, 0.05, DARK); // beams right under the boards
  }
  // railing round the platform at the top
  const top = o.prof.at(0.1), D = L.deck, corner = [[D, -hw + 0.05], [0.06, -hw + 0.05], [0.06, hw - 0.05], [D, hw - 0.05]];
  for (let i = 0; i < 3; i++) { const [a, b] = [corner[i], corner[i + 1]], m = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.7); for (const y of [0.4, 0.74, 1.08]) rod(a[0], top + y, a[1], b[0], top + y, b[1], y > 1 ? 0.028 : 0.017, DARK); for (let k = 0; k <= m; k++) { const t = k / m, u = a[0] + (b[0] - a[0]) * t, v = a[1] + (b[1] - a[1]) * t; rod(u, top, v, u, top + 1.08, v, 0.026, DARK); } }
  K.build(root);
  // banners on both sides: tall ones on the tower, long ones under the tables
  for (const sd of [-1, 1]) {
    const face = (u, y, w, H, brand, logo) => { const [x, z] = o.toWorld(u, sd * (hw + 0.03)); S.panel(x, y, z, sd > 0 ? o.yaw + Math.PI / 2 : o.yaw - Math.PI / 2, w, H, { brand, logo, cloth: 1, nx: 4, ny: 2, flap: 0.02 }); };
    if (giant) { face(5.2, 17.6, 7.4, 8.2, 2, 'emblem'); face(5.2, 8.2, 7.4, 6.6, 1, 'both'); } else face(D * 0.62, 0.5 + (top - SKIN - 0.8) / 2, D * 1.1, top - SKIN - 0.8, [2, 1, 4, 7][(P.MAP.id.length + (sd > 0)) % 4], 'both');
    L.J.forEach(({ u, table, low }, i) => { const y = o.prof.at(u - 0.05) - SKIN, H = Math.min(3.4, y - 1); if (!low && H > 0.9) face(u + table / 2 - 0.4, y - 0.35 - H / 2, Math.min(10.4, table - 1), H, [3, 0, 7, 5, 4][i], 'both'); });
  }
  // low boards along the edges, printed on the inside
  const q = { p: [], nor: [], cs: [] }, face4 = (A, B, C, D, n, col) => { const c = new THREE.Color(col); for (const w of [A, B, C, A, C, D]) { q.p.push(...w); q.nor.push(...n); q.cs.push(c.r, c.g, c.b); } }; let nr = 0;
  for (const [a, b] of L.boards) for (const sd of [-1, 1]) {
    const inner = hw - 0.03, outer = hw + 0.03, nx = -sd * o.rx, nz = -sd * o.rz, flip = nz * o.fx - nx * o.fz > 0 ? 1 : -1, m = Math.max(1, Math.round((b - a) / 6)), w = (b - a) / m; // flip: which way along the line the lettering runs (up x n)
    for (let k = 0; k < m; k++) { const uc = a + w * (k + 0.5), brand = [2, 0, 7, 3, 4, 5][(nr++ + (sd > 0 ? 3 : 0)) % 6]; S.sheet(w, P.BOARD, Math.ceil(w / (small ? 1.2 : 0.6)), 1, { brand, logo: 'word', k: 0.7 }, (s, t) => { const u = uc + s * flip, [x, z] = o.toWorld(u, sd * inner); return [new THREE.Vector3(x, o.prof.at(u) + P.BOARD / 2 + t, z), new THREE.Vector3(nx, 0, nz), 0]; }); }
    const n = Math.ceil((b - a) / (small ? 1.2 : 0.6)); for (let k = 0; k < n; k++) { const u0 = a + (b - a) * k / n, u1 = a + (b - a) * (k + 1) / n, P3 = (u, v, h) => { const [x, z] = o.toWorld(u, sd * v); return [x, o.prof.at(u) + h, z]; }; face4(P3(u0, outer, -0.05), P3(u1, outer, -0.05), P3(u1, outer, P.BOARD), P3(u0, outer, P.BOARD), [-nx, 0, -nz], 0x2b3038); face4(P3(u0, inner, P.BOARD), P3(u1, inner, P.BOARD), P3(u1, outer, P.BOARD), P3(u0, outer, P.BOARD), [0, 1, 0], 0xf0ede4); }
    for (const u of [a, b]) { const e = u === a ? -1 : 1, P3 = (v, h) => { const [x, z] = o.toWorld(u, sd * v); return [x, o.prof.at(u) + h, z]; }; face4(P3(inner, 0), P3(outer, 0), P3(outer, P.BOARD), P3(inner, P.BOARD), [o.fx * e, 0, o.fz * e], 0xf0ede4); }
  }
  root.add(S.build()); if (L.stack) stack(root, L);
  // tape: where the lip is, and how far it is across the table
  const l = [q], W = hw - 0.12; for (const [i, u] of lips.entries()) { const c = [0xe0603f, 0xf0b428, 0x1f9a9c, 0x3f6fb0, 0xe0603f][i]; tape(o, u - 1.15, u - 0.12, -W, W, c, l); tape(o, u - 0.12, u - 0.005, -W, W, 0xf4f2ea, l); tape(o, u - 1.4, u - 1.27, -W, W, 0xf4f2ea, l); if (!L.J[i].low) for (const d of [5, 10, 15]) if (d < L.J[i].table) tape(o, u + d - 0.06, u + d + 0.06, -W, W, 0xf4f2ea, l); }
  const g = new THREE.BufferGeometry(), all = (k) => new THREE.Float32BufferAttribute(l.flatMap((q) => q[k]), 3); g.setAttribute('position', all('p')); g.setAttribute('normal', all('nor')); g.setAttribute('color', all('cs')); g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide })); m.receiveShadow = true; root.add(m);
}

/** the containers he jumps over: three on top of each other, two side by side, their roofs are the level he would land on if he came up short */
function stack(root, L) {
  const { o, stack: [u0, u1] } = L, W = 2.438, D = 6.058, H = P.STACK / 3, n = Math.floor((u1 - u0) / (W + 0.06)), step = (u1 - u0) / n, cols = [0xb5523a, 0x3d6f8f, 0xd9a13a, 0x4f7d62, 0x9aa3a8, 0x2f4a66, 0xc9c4b6], lists = cols.map(() => []), post = [], R = rng(23);
  const put = (l, g, u, y, v) => { const [x, z] = o.toWorld(u, v); l.push(g.rotateY(o.yaw).translate(x, y, z)); }; let c = 0; // on the box: x across the line, z along it
  for (let i = 0; i < n; i++) for (const s of [-1, 1]) for (let k = 0; k < 3; k++) {
    c = (c + 1 + Math.floor(R() * 5)) % cols.length; const u = u0 + (i + 0.5) * step, v = s * (D / 2 + 0.02) + (k < 2 ? (R() - 0.5) * 0.05 : 0), y = (k + 0.5) * H; put(lists[c], new THREE.BoxGeometry(D - 0.06, H - 0.07, W - 0.06), u, y - 0.012, v);
    const e = v + s * D / 2; for (const a of [-1, 1]) { put(post, new THREE.BoxGeometry(0.16, H - 0.02, 0.12), u + a * (W / 2 - 0.06), y - 0.01, e - s * 0.08); put(post, new THREE.BoxGeometry(0.1, 0.13, W), u, y + a * (H / 2 - 0.075) - 0.01, e - s * 0.05); if (k === 2) put(post, new THREE.BoxGeometry(D, 0.1, 0.09), u + a * (W / 2 - 0.045), y + H / 2 - 0.052, v); }
    for (const q of [-0.86, -0.36, 0.36, 0.86]) put(post, new THREE.CylinderGeometry(0.018, 0.018, H - 0.3, 6), u + q, y, e + s * 0.02); // the bars of the doors
  }
  const add = (l, m) => { if (!l.length) return; const q = new THREE.Mesh(mergeGeos(l), m); q.castShadow = q.receiveShadow = true; root.add(q); };
  cols.forEach((col, i) => add(lists[i], triMaterial('metal', { scale: 0.35, color: new THREE.Color(col).multiplyScalar(1.7).getHex(), roughness: 1.7, kind: 'corr', panel: 0.28 }))); add(post, new THREE.MeshStandardMaterial({ color: 0x55534f, roughness: 0.65, metalness: 0.25 }));
}
