// Parked cars. The body is one smooth skin drawn over cross-sections from tail to nose, cut into paint, glass, lamps and trim
// along the lines of its own grid, so every edge and every reflection runs on across the seams.
import * as THREE from 'three';
import { rng } from './noise.js';
import { pooled } from './pool.js';

const TAU = Math.PI * 2, mix = (a, b, t) => a + (b - a) * t, sat = (v) => Math.min(1, Math.max(0, v)), smooth = (a, b, v) => { const t = sat((v - a) / (b - a)); return t * t * (3 - 2 * t); };
// a soft curve through [z, value] points
const curve = (T) => (z) => { if (z <= T[0][0]) return T[0][1]; for (let i = 0; i < T.length - 1; i++) if (z <= T[i + 1][0]) { const [a, va] = T[i], [b, vb] = T[i + 1], h = b - a, t = (z - a) / h, s0 = i ? (vb - T[i - 1][1]) / (b - T[i - 1][0]) : (vb - va) / h, s1 = i + 2 < T.length ? (T[i + 2][1] - va) / (T[i + 2][0] - a) : (vb - va) / h, t2 = t * t, t3 = t2 * t; return (2 * t3 - 3 * t2 + 1) * va + (t3 - 2 * t2 + t) * h * s0 + (3 * t2 - 2 * t3) * vb + (t3 - t2) * h * s1; } return T[T.length - 1][1]; };

// L half length, W half width, wheels: [rear, front] axle and radius; top: line over the middle; belt: lower edge of the windows;
// scr / rear: foot and head of windscreen and rear window; win: side windows from … to, pillars in between
const KINDS = {
  hatch: { L: 2.08, W: 0.89, ax: [-1.3, 1.32], r: 0.325, top: [[-2.08, 0.86], [-1.98, 0.94], [-1.86, 1.02], [-1.62, 1.3], [-1.42, 1.42], [-0.9, 1.475], [-0.2, 1.485], [0.18, 1.44], [0.42, 1.33], [0.98, 0.98], [1.12, 0.93], [1.6, 0.86], [1.95, 0.74], [2.08, 0.66]], belt: [[-2.08, 0.86], [-1.8, 0.985], [-1, 0.955], [0.9, 0.905], [1.3, 0.85], [1.9, 0.7], [2.08, 0.62]], scr: [0.96, 0.3], rear: [-1.88, -1.47], win: [-1.42, 0.72], pil: [[-0.82, -0.72], [0.0, 0.08]], doors: [-0.82, 0.03, 0.98] },
  sedan: { L: 2.3, W: 0.91, ax: [-1.4, 1.42], r: 0.335, top: [[-2.3, 0.84], [-2.18, 0.95], [-1.72, 0.99], [-1.52, 1.03], [-0.92, 1.345], [-0.55, 1.415], [-0.05, 1.43], [0.25, 1.39], [0.5, 1.28], [1.06, 0.96], [1.22, 0.915], [1.75, 0.84], [2.14, 0.72], [2.3, 0.64]], belt: [[-2.3, 0.82], [-2.0, 0.925], [-1.1, 0.945], [0.9, 0.895], [1.4, 0.835], [2.1, 0.69], [2.3, 0.61]], scr: [1.04, 0.36], rear: [-1.5, -0.94], win: [-1.2, 0.8], pil: [[-0.2, -0.1]], doors: [-1.12, -0.15, 0.98] },
  suv: { L: 2.2, W: 0.93, ax: [-1.36, 1.38], r: 0.365, top: [[-2.2, 0.98], [-2.1, 1.08], [-2.0, 1.17], [-1.82, 1.5], [-1.62, 1.63], [-1.0, 1.68], [-0.2, 1.69], [0.2, 1.64], [0.45, 1.53], [1.0, 1.14], [1.16, 1.08], [1.7, 1.02], [2.05, 0.9], [2.2, 0.8]], belt: [[-2.2, 0.98], [-1.9, 1.12], [-1, 1.1], [0.9, 1.06], [1.4, 1.0], [2.0, 0.86], [2.2, 0.76]], scr: [0.98, 0.34], rear: [-2.0, -1.68], win: [-1.6, 0.76], pil: [[-0.98, -0.88], [-0.08, 0.0]], doors: [-0.94, -0.04, 0.98] },
};

/** one kind as triangles by material; fine: 2 close by, 1 a little way off, 0 far away */
function shell(k, fine) {
  const S = KINDS[k], top = curve(S.top), belt = curve(S.belt), roof = Math.max(...S.top.map((q) => q[1])), out = {}, L = S.L;
  // stations: dense round the ends and over the wheels, and one on every line the skin is cut along
  let Z = []; const nE = [2, 5, 9][fine]; for (let i = 0; i <= nE; i++) { const a = i / nE * Math.PI / 2, z = L * Math.pow(Math.cos(a), 2 / 7), w = Math.pow(Math.sin(a), 2 / 7); Z.push([z, w], [-z, w]); }
  const inner = L * Math.pow(Math.cos(Math.PI / 2 * (nE - 1) / nE), 2 / 7), add = (z) => { if (Math.abs(z) < inner && Z.every((q) => Math.abs(q[0] - z) > 0.018)) Z.push([z, 1]); }, cut = [...S.scr, ...S.rear, ...S.win, ...S.pil.flat()];
  Z = Z.filter((q) => Math.abs(q[0]) > 0.05); cut.forEach(add); const nA = [2, 6, 12][fine]; for (const a of S.ax) for (let i = -nA; i <= nA; i++) add(a + Math.sin(i / nA * Math.PI / 2) * (S.r + 0.065)); if (fine) for (let z = -L; z < L; z += fine > 1 ? 0.13 : 0.3) add(z); Z.sort((a, b) => a[0] - b[0]);
  // the half section at a station: from the sill up the side, over the belt, then either up the window and over the roof or straight across the bonnet
  const nS = [2, 4, 7][fine], nG = [1, 2, 4][fine], nR = [2, 3, 7][fine], N = nS + nG + nR;
  const sect = (z, w) => {
    const P = [], yt = top(z), yb = Math.min(belt(z), yt - 0.015), W = S.W * w, c = smooth(0.03, 0.2, (yt - yb) / (roof - 0.93)), arch = S.ax.reduce((m, a) => { const d = Math.abs(z - a), r = S.r + 0.065; return d < r ? Math.max(m, S.r + Math.sqrt(r * r - d * d)) : m; }, 0), y0 = Math.max(0.235 + 0.09 * smooth(L - 0.5, L, Math.abs(z)), arch);
    const side = (y) => { const t = (y - 0.24) / (yb - 0.24); return W * (1 - 0.075 * Math.pow(1 - sat(t * 1.9), 2) - 0.052 * Math.pow(sat((t - 0.55) / 0.45), 2) + 0.012 * Math.exp(-(((t - 0.62) / 0.06) ** 2)) * (w > 0.98 ? 1 : 0)); };
    for (let j = 0; j <= nS; j++) { const y = mix(y0, yb, Math.pow(j / nS, 0.92)); P.push([side(y), y]); }
    const xb = side(yb), xr = xb * (1 - 0.265 * smooth(0, 0.5, yt - yb)), yr = Math.max(yb + 0.004, yt - 0.075);
    for (let j = 1; j <= nG; j++) { const t = j / nG, hx = xb * (1 - 0.1 * t), hy = mix(yb, yt, 1 - Math.pow(1 - 0.1 * t, 3)); P.push([mix(hx, mix(xb - 0.012, xr, Math.pow(t, 1.12)), c), mix(hy, mix(yb, yr, t), c)]); }
    for (let j = 1; j <= nR; j++) { const t = j / nR, hq = 0.1 + 0.9 * t, hx = xb * (1 - hq), hy = mix(yb, yt, 1 - Math.pow(1 - hq, 3)); P.push([mix(hx, xr * (1 - t), c), mix(hy, mix(yr, yt, 1 - Math.pow(1 - t, 2.6)), c)]); }
    const e = smooth(L - 0.42, L, Math.abs(z)); return P.map(([x, y]) => [x, y, z - Math.sign(z) * e * (0.16 * Math.pow(Math.max(0, (y - 0.5) / 0.5), 2) + 0.35 * Math.pow(Math.max(0, 0.42 - y), 1.5))]); // nose and tail lean back
  };
  const G = Z.map(([z, w]) => sect(z, w)), nz = G.length, V3 = (q) => new THREE.Vector3(...q);
  // smooth normals over the whole skin
  const Nn = G.map((r) => r.map(() => new THREE.Vector3())); const tri = (a, b, c) => { const A = V3(G[a[0]][a[1]]), n = V3(G[b[0]][b[1]]).sub(A).cross(V3(G[c[0]][c[1]]).sub(A)); for (const q of [a, b, c]) Nn[q[0]][q[1]].add(n); };
  for (let i = 0; i < nz - 1; i++) for (let j = 0; j < N; j++) { tri([i, j], [i, j + 1], [i + 1, j]); tri([i + 1, j], [i, j + 1], [i + 1, j + 1]); } for (const r of Nn) { r[N].x = 0; for (const n of r) n.normalize(); }
  const put = (m, p, n) => { const o = out[m] ||= { p: [], n: [] }; o.p.push(...p); o.n.push(...n); };
  const what = (i, j) => { const z = (G[i][j][2] + G[i + 1][j][2]) / 2, z0 = (Z[i][0] + Z[i + 1][0]) / 2, y = (G[i][j][1] + G[i][j + 1][1] + G[i + 1][j][1] + G[i + 1][j + 1][1]) / 4, x = (G[i][j][0] + G[i + 1][j + 1][0]) / 2, r = j - nS - nG;
    if (r >= (fine > 1 ? 1 : 0) || (r === 0 && 0)) { if (z0 < S.scr[0] && z0 > S.scr[1]) return 'glass'; if (z0 > S.rear[0] && z0 < S.rear[1]) return 'glass'; }
    if (j >= nS && j < nS + nG && z0 > S.win[0] && z0 < S.win[1]) return S.pil.some(([a, b]) => z0 > a && z0 < b) || j === nS + nG - 1 && fine > 1 && 0 ? 'trim' : 'glass';
    if (z0 > L - 0.3) { if (y > 0.56 && y < 0.72 && x > S.W * 0.5 && j < nS) return 'lamp'; if (x < S.W * 0.52 && y > 0.5 && y < 0.64 && j < nS) return 'trim'; if (y < 0.42 && x < S.W * 0.8) return 'trim'; }
    if (z0 < -L + 0.26 && y > S.top[0][1] - 0.2 && y < S.top[0][1] - 0.02 && x > S.W * 0.46 && j < nS) return 'tail'; if (z0 < -L + 0.2 && y < 0.42 && x < S.W * 0.85) return 'trim';
    if (j === 0) return 'trim'; return 'paint'; };
  for (let i = 0; i < nz - 1; i++) for (let j = 0; j < N; j++) { const m = what(i, j), q = [[i, j], [i, j + 1], [i + 1, j], [i + 1, j], [i, j + 1], [i + 1, j + 1]]; for (const s of [1, -1]) { const l = s > 0 ? q : [q[0], q[2], q[1], q[3], q[5], q[4]]; put(m, l.flatMap(([a, b]) => [G[a][b][0] * s, G[a][b][1], G[a][b][2]]), l.flatMap(([a, b]) => { const n = Nn[a][b]; return [n.x * s, n.y, n.z]; })); } }
  const geo = (m, g) => { if (g.index) g = g.toNonIndexed(); put(m, g.attributes.position.array, g.attributes.normal.array); }, box = (m, w, h, d, x, y, z) => geo(m, new THREE.BoxGeometry(w, h, d).translate(x, y, z));
  // door gaps, handles, sill line, mirrors, plates, wheels
  if (fine > 1) {
    for (const z of S.doors) { const R = sect(z, 1), yT = Math.min(belt(z), top(z)) - 0.005, pts = []; for (let j = 0; j <= nS; j++) if (R[j][1] > 0.31) pts.push(R[j]); for (const s of [1, -1]) for (let j = 0; j < pts.length - 1; j++) { const [x0, y0] = pts[j], [x1, y1] = pts[j + 1]; if (y1 > yT + 0.02) continue; const a = [(x0 + 0.0022) * s, y0, z - 0.004], b = [(x0 + 0.0022) * s, y0, z + 0.004], c = [(x1 + 0.0022) * s, y1, z - 0.004], d = [(x1 + 0.0022) * s, y1, z + 0.004]; put('trim', s > 0 ? [...a, ...c, ...b, ...b, ...c, ...d] : [...a, ...b, ...c, ...b, ...d, ...c], Array(6).fill([s, 0, 0]).flat()); } }
    for (const s of [1, -1]) for (const z of S.doors.slice(0, 2)) { const x = sect(z + 0.14, 1)[nS - 1]; geo('paint', new THREE.CapsuleGeometry(0.014, 0.13, 3, 8).rotateX(Math.PI / 2).translate((x[0] + 0.012) * s, x[1] - 0.045, z + 0.16)); }
    for (const s of [1, -1]) box('trim', 0.03, 0.03, 0.03, s * (S.W * 0.86), belt(0.72) + 0.06, 0.74);
  }
  if (fine) for (const s of [1, -1]) { const g = new THREE.SphereGeometry(1, fine > 1 ? 14 : 8, fine > 1 ? 10 : 6).scale(0.1, 0.075, 0.06).translate(s * (S.W + 0.055), belt(0.72) + 0.075, 0.76); geo('paint', g); }
  box('white', 0.5, 0.11, 0.012, 0, 0.44, L + 0.002); { const y = S.top[0][1] - 0.17, e = Math.max(0, (y - 0.5) / 0.5); geo('white', new THREE.BoxGeometry(0.5, 0.11, 0.012).rotateX(0.64 * e).translate(0, y, -L + 0.16 * e * e + 0.002)); } box('trim', S.W * 1.7, 0.1, L * 1.9, 0, 0.27, 0); box('trim', S.W * 1.72, 0.42, S.r * 2.4, 0, 0.44, S.ax[0]); box('trim', S.W * 1.72, 0.4, S.r * 2.4, 0, 0.42, S.ax[1]);
  const n = [8, 12, 28][fine], tire = new THREE.LatheGeometry((fine ? [[0.62, -0.1], [0.93, -0.105], [0.985, -0.085], [1, -0.05], [1, 0.05], [0.985, 0.085], [0.93, 0.105], [0.62, 0.1]] : [[0.62, -0.1], [0.985, -0.095], [0.985, 0.095], [0.62, 0.1]]).map(([r, h]) => new THREE.Vector2(r * S.r, h)), n).rotateZ(-Math.PI / 2);
  for (const z of S.ax) for (const s of [1, -1]) {
    const x = s * (S.W - 0.125), at = (m, g) => geo(m, g.translate(x, S.r, z)); at('tire', tire.clone()); if (fine) at('trim', new THREE.CylinderGeometry(S.r * 0.63, S.r * 0.63, 0.04, n).rotateZ(Math.PI / 2).translate(s * 0.02, 0, 0));
    if (fine > 1) { at('rim', new THREE.TorusGeometry(S.r * 0.635, 0.014, 6, n).rotateY(Math.PI / 2).translate(s * 0.094, 0, 0)); for (let q = 0; q < 5; q++) for (const e of [-0.13, 0.13]) at('rim', new THREE.BoxGeometry(0.022, S.r * 0.58, 0.034).translate(0, S.r * 0.33, 0).rotateX(q / 5 * TAU + e).translate(s * 0.082, 0, 0)); at('rim', new THREE.CylinderGeometry(0.05, 0.05, 0.03, 12).rotateZ(Math.PI / 2).translate(s * 0.085, 0, 0)); }
    else at('rim', new THREE.CircleGeometry(S.r * (fine ? 0.6 : 0.64), fine ? 10 : 8).rotateY(s * Math.PI / 2).translate(s * (fine ? 0.1 : 0.09), 0, 0));
  }
  return out;
}
const TONE = { paint: 0xffffff, glass: 0x0a0f13, trim: 0x0e0f11, tire: 0x131315, rim: 0xa6abb0, lamp: 0xdfe6ea, tail: 0x6e0a0c, white: 0xe6e6e0 };
/** several materials in one shape, their colours at the corners */
function blend(out, names, tone = TONE) {
  const p = [], n = [], c = [], k = new THREE.Color(); for (const m of names) if (out[m]) { p.push(out[m].p); n.push(out[m].n); k.set(tone[m]); const a = new Float32Array(out[m].p.length); for (let i = 0; i < a.length; i += 3) k.toArray(a, i); c.push(a); }
  const g = new THREE.BufferGeometry(), all = (l) => { const r = new Float32Array(l.reduce((s, a) => s + a.length, 0)); let i = 0; for (const a of l) { r.set(a, i); i += a.length; } return new THREE.BufferAttribute(r, 3); };
  g.setAttribute('position', all(p)); g.setAttribute('normal', all(n)); g.setAttribute('color', all(c)); g.userData.shared = true; return g;
}
let made = {};
export const PAINT = [0xe4e5e6, 0xa9adb1, 0x111317, 0x3f444a, 0x18294a, 0x7a1518, 0xe4e5e6, 0x4d5b4e, 0x7d8285, 0xb5642a, 0x2f6a72];
/** list: [[x, z, alongX]] */
const SEEN = { on: false }; /* a wet street mirrors them */ export const seen = (on) => { SEEN.on = on; };
const shapes = (k) => (made[k] ||= [2, 1, 0].map((f) => { const o = shell(k, f); return (f > 1 ? [['paint'], ['glass', 'lamp', 'tail'], ['trim', 'tire', 'white'], ['rim']] : f ? [['paint', 'glass'], ['trim', 'tire', 'white', 'rim', 'lamp', 'tail']] : [Object.keys(o)]).map((n) => blend(o, n, f > 1 ? TONE : { ...TONE, rim: 0x54585d })); }));
/** one kind of car at a level (0 close by … 2 far away) as a list of shapes */
export const carShape = (k, l) => shapes(k)[l];
export function cars(scene, list, seed = 7, Q = 'high') {
  const R = rng(seed), items = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1), col = new THREE.Color(), names = Object.keys(KINDS), mat = (o) => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
  for (const [x, z, al] of list) { const k = names[Math.floor(R() * names.length)], o = (R() - 0.5) * 0.16, yaw = (al ? Math.PI / 2 : 0) + (R() < 0.12 ? Math.PI : 0) + (R() - 0.5) * 0.025, at = new THREE.Vector3(al ? x : x + o, 0, al ? z + o : z), c = PAINT[Math.floor(R() * PAINT.length)]; items.push({ k: names.indexOf(k), M: m.compose(at, q.setFromAxisAngle(up, yaw), one).toArray(new Float32Array(16)), C: col.set(c).toArray(new Float32Array(3)), ball: new THREE.Sphere(at.setY(0.75), 2.5) }); }
  const paint = new THREE.MeshPhysicalMaterial({ vertexColors: true, metalness: 0.25, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.05 }), gloss = mat({ roughness: 0.06, metalness: 0.38 }), dull = mat({ roughness: 0.78 }), metal = mat({ metalness: 0.85, roughness: 0.32 }), plain = mat({ roughness: 0.24, metalness: 0.25 });
  const far = Q === 'low' ? [0, 24] : Q === 'mid' ? [13, 40] : Q === 'high' ? [20, 60] : [32, 100];
  const G = names.map(shapes), on = SEEN.on, set = (im) => { im.userData.mir = on; im.userData.dry = true; }; // further off the rims are not metal any more, so darker
  pooled(scene, items, [far[0] ? G.map(([g]) => [[g[0], paint, true, set], [g[1], gloss, false, set], [g[2], dull, false, set], [g[3], metal, false, set]]) : null, G.map(([, g]) => [[g[0], paint, true, set], [g[1], dull, false, set]]), G.map(([, , g]) => [[g[0], plain, true, set]])], far, 36, false);
}
