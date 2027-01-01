// Life on the streets downtown: trees in iron grates, parked cars, lights over the crossing, a bus stop, a café, a food truck.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as P from './park.js';
import { rng } from './noise.js';
import { Signs } from './signs.js';
import { mergeGeos } from './build.js';
import { triMaterial } from './mats.js';
import { Kit } from './kit.js';
import { RAIN } from './env.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), TAU = Math.PI * 2;
// lettering of the street: one picture, 4 x 4 fields
let atlas = null; function letters() {
  if (atlas) return atlas; const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle';
  const put = (x, y, w, h, bg, f) => { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = bg; g.fillRect(x, y, w, h); g.translate(x + w / 2, y + h / 2); f(); g.restore(); }, t = (s, y, font, col) => { g.font = font; g.fillStyle = col; g.fillText(s, 0, y); };
  put(0, 0, 1024, 256, '#e9e2d0', () => { t('TACOS & LIMO', 8, '900 150px "Barlow Condensed", Impact, sans-serif', '#c23a2a'); g.fillStyle = '#17787a'; g.fillRect(-500, 100, 1000, 14); g.fillRect(-500, -114, 1000, 14); });
  put(0, 256, 512, 256, '#1f2523', () => { t('HEUTE', -94, '800 40px "Barlow Condensed", sans-serif', '#f0c64a'); ['Taco Verde    5', 'Quesadilla    6', 'Limo Ingwer   3', 'Eistee        3'].forEach((s, i) => t(s, -44 + i * 44, '600 34px "Courier New", monospace', '#e9e6dc')); });
  put(512, 256, 512, 128, '#1c4f9c', () => { g.strokeStyle = '#f4f4f0'; g.lineWidth = 6; g.strokeRect(-246, -54, 492, 108); t('ABENDALLEE', 4, '700 74px "Barlow Condensed", sans-serif', '#f4f4f0'); });
  put(512, 384, 512, 128, '#1c4f9c', () => { g.strokeStyle = '#f4f4f0'; g.lineWidth = 6; g.strokeRect(-246, -54, 492, 108); t('KANALSTRASSE', 4, '700 74px "Barlow Condensed", sans-serif', '#f4f4f0'); });
  put(0, 512, 256, 256, '#1c4f9c', () => { g.fillStyle = '#f4f4f0'; g.fillRect(-104, -104, 208, 208); g.fillStyle = '#1c4f9c'; g.beginPath(); g.roundRect(-72, -66, 144, 112, 20); g.fill(); g.fillStyle = '#f4f4f0'; g.fillRect(-56, -50, 112, 50); g.fillStyle = '#1c4f9c'; for (const x of [-42, 42]) { g.beginPath(); g.arc(x, 56, 16, 0, TAU); g.fill(); } g.fillStyle = '#f0c64a'; for (const x of [-46, 46]) { g.beginPath(); g.arc(x, 24, 8, 0, TAU); g.fill(); } });
  put(256, 512, 256, 256, '#1c4f9c', () => t('P', 14, '800 230px "Barlow Condensed", sans-serif', '#f4f4f0'));
  put(512, 512, 512, 256, '#2a211b', () => { t('Café Morgenrot', -24, 'italic 600 66px Georgia, serif', '#f0dcb8'); t('Kaffee · Kuchen · Sonne', 48, '400 34px Georgia, serif', '#d8b98a'); });
  atlas = new THREE.CanvasTexture(c); atlas.colorSpace = THREE.SRGBColorSpace; atlas.anisotropy = 8; atlas.userData.shared = true; return atlas;
}
const FIELD = { truck: [0, 0.75, 1, 0.25], menu: [0, 0.5, 0.5, 0.25], ave: [0.5, 0.625, 0.5, 0.125], kanal: [0.5, 0.5, 0.5, 0.125], bus: [0, 0.25, 0.25, 0.25], park: [0.25, 0.25, 0.25, 0.25], cafe: [0.5, 0.25, 0.5, 0.25] };

/** free: flat ground, not where somebody starts, lands or rolls up to something */
function clear(x, z, r, run = 6) {
  for (let i = 0; i < 12; i++) for (const q of [0, r * 0.5, r]) if (Math.abs(P.heightAt(x + Math.cos(i / 12 * TAU) * q, z + Math.sin(i / 12 * TAU) * q)) > 0.01) return false;
  if (P.SPAWNS.some((s) => { const dx = x - s.x, dz = z - s.z, a = dx * Math.sin(s.yaw) + dz * Math.cos(s.yaw), b = dx * Math.cos(s.yaw) - dz * Math.sin(s.yaw); return Math.hypot(dx, dz) < 3.5 || (a > -2 && a < 15 && Math.abs(b) < 1.5 + r); })) return false;
  if (P.RAILS.some((q) => q.pts?.some((p) => Math.hypot(p.x - x, p.z - z) < r + 2))) return false;
  return !P.OBS.some((o) => { if (o.kind === 'bowl' || o.mat === 'building') return false; const [u, v] = o.toLocal(x, z); return o.u0 !== undefined && u > o.u0 - run && u < o.u1 + run && v > o.v0 - r && v < o.v1 + r; });
}

function grate(K, x, z) {
  const iron = 0x24272b; for (const [w, d, a, b] of [[1.7, 0.16, 0, 0.77], [1.7, 0.16, 0, -0.77], [0.16, 1.7, 0.77, 0], [0.16, 1.7, -0.77, 0]]) K.box('metal', iron, w, 0.014, d, x + a, 0.006, z + b);
  for (let i = -4; i <= 4; i++) if (i) K.box('metal', iron, 1.44, 0.012, 0.05, x, 0.005, z + i * 0.165); K.box('paint', 0x2e2118, 1.5, 0.006, 1.5, x, 0.003, z);
}
/** trees that stand in the paving of a park: [[x, z, size]], left out where somebody rides up to something. Returns places for trees() */
export function grove(scene, list) { const K = new Kit(), l = list.filter(([x, z]) => clear(x, z, 1.4, 3)); for (const [x, z] of l) grate(K, x, z); K.build(scene); return l.map(([x, z, s]) => [x, z, 'beech', s]); }

/** o: { trees(list), cars(list), bushes(list) } put those up, the rest is made here */
export function street(scene, time, o) {
  const K = new Kit(), S = new Signs(time, 1), R = rng(203), T = { p: [], n: [], u: [] }, conc = [], green = [];
  const text = (f, x, y, z, yaw, w, h) => { const s = Math.sin(yaw), c = Math.cos(yaw), [u0, v0, du, dv] = FIELD[f]; for (const [a, b] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) { T.p.push(x + c * a * w, y + b * h, z - s * a * w); T.n.push(s, 0, c); T.u.push(u0 + (a + 0.5) * du, v0 + (b + 0.5) * dv); } };
  const steel = 0x3a3f45, iron = 0x24272b;

  // ---- trees along both streets, each in a square of cast iron
  const tr = [], lp = []; for (const s of [-1, 1]) for (let t = -57; t <= 57; t += 9.5) { if (Math.abs(t) < 17) continue; for (const [x, z] of [[s * 11.1, t], [t, s * 11.1]]) if (clear(x, z, 1.5, 5) && !tr.some((q) => Math.hypot(q[0] - x, q[1] - z) < 7)) tr.push([x, z, 'beech', 0.92 + R() * 0.2]); }
  if (RAIN) { const all = tr.splice(0); all.forEach(([x, z, k, f], i) => { lp.push([x, z, Math.abs(x) < 11.2 && Math.abs(Math.abs(x) - 11.1) < 0.01 && !(Math.abs(Math.abs(z) - 11.1) < 0.01 && Math.abs(x) < 11) ? (x > 0 ? Math.PI : 0) : (z > 0 ? Math.PI / 2 : -Math.PI / 2), [1, null, 8, null, 0, null, 6, null][(i * 3 + (i >> 3)) % 8]]); P.addSolid({ x, z, r: 0.2, h: 8.6 }); }); } // in the rain lamps stand in their place
  for (const [x, z] of tr) grate(K, x, z);
  o.trees(tr); o.lamps?.(lp);

  // ---- cars at the kerb
  const cars = []; for (const s of [-1, 1]) for (let i = 0; i < 9; i++) for (const e of [-1, 1]) { const t = e * (18.6 + i * 6.1); if (Math.abs(t) > 58) continue; if (R() < 0.5 && clear(s * 7.75, t, 2.2, 7)) cars.push([s * 7.75, t, 0]); if (R() < 0.45 && clear(t, s * 7.75, 2.2, 7)) cars.push([t, s * 7.75, 1]); }
  for (const [x, z, a] of cars) P.addSolid(a ? { ax: x - 1.35, az: z, bx: x + 1.35, bz: z, r: 0.95, y0: -1, y1: 1.45 } : { ax: x, az: z - 1.35, bx: x, bz: z + 1.35, r: 0.95, y0: -1, y1: 1.45 });
  o.cars(cars);

  // ---- lights over the crossing, one post on each corner
  const head = (x, y, z, yaw, on) => { const s = Math.sin(yaw), c = Math.cos(yaw); K.box('paint', 0x17191c, 0.34, 0.98, 0.2, x, y, z, yaw, { r: 0.03 }); K.box('paint', 0x101113, 0.56, 1.18, 0.02, x - s * 0.1, y, z - c * 0.1, yaw);
    [0xff3a22, 0xffb01c, 0x35e07a].forEach((col, i) => { const g = new THREE.CylinderGeometry(0.115, 0.115, 0.02, 18).rotateX(Math.PI / 2).rotateY(yaw).translate(x + s * 0.105, y + 0.31 - i * 0.31, z + c * 0.105); K.put(i === on ? 'light' : 'paint', i === on ? col : new THREE.Color(col).multiplyScalar(0.1), g); K.put('paint', 0x101113, new THREE.CylinderGeometry(0.14, 0.14, 0.15, 14, 1, true, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2).rotateY(yaw).translate(x + s * 0.17, y + 0.32 - i * 0.31, z + c * 0.17)); }); };
  for (let i = 0; i < 4; i++) { // the arm reaches over the lane that drives towards it
    const a = i * Math.PI / 2, s = Math.sin(a), c = Math.cos(a), x = -10.3 * c + 14.6 * s, z = 10.3 * s + 14.6 * c, on = i % 2 ? 0 : 2, L = 5.4, ex = x + c * L, ez = z - s * L;
    K.cyl('metal', steel, 0.105, 0.075, 6.1, x, 0, z); K.cyl('metal', steel, 0.17, 0.16, 0.28, x, 0, z); K.rod('metal', steel, [x, 5.75, z], [ex, 6.05, ez], 0.055); K.rod('metal', steel, [x, 4.9, z], [x + c * 1.5, 5.8, z - s * 1.5], 0.03);
    head(ex, 5.45, ez, a + Math.PI, on); head(x + c * 0.02 - s * 0.2, 2.7, z - s * 0.02 - c * 0.2, a + Math.PI, on); P.addSolid({ x, z, r: 0.13, h: 6 });
    if (i < 2) { text(i ? 'kanal' : 'ave', x + c * 0.62, 3.75, z - s * 0.62, a, 1.1, 0.275); text(i ? 'kanal' : 'ave', x + c * 0.62, 3.75, z - s * 0.62, a + Math.PI, 1.1, 0.275); }
  }

  // ---- bus stop
  { const x = 12.3, z = 50.5, y = 2.52; // open towards the road (-x)
    for (const [a, b] of [[0.62, -2.05], [0.62, 2.05], [-0.62, -2.05], [0.62, 0]]) K.box('metal', steel, 0.08, y, 0.08, x + a, y / 2, z + b); K.box('metal', 0x2d3136, 1.75, 0.13, 4.6, x - 0.05, y + 0.05, z, 0, { r: 0.03 }); K.box('paint', 0xeaeae6, 1.5, 0.02, 4.3, x - 0.05, y - 0.025, z);
    for (const b of [-1.03, 1.03]) K.box('glass', 0xbfd4d8, 0.02, 1.95, 1.94, x + 0.62, 1.32, z + b); K.box('glass', 0xbfd4d8, 1.14, 1.95, 0.02, x, 1.32, z - 2.05);
    K.box('paint', 0x9b6f47, 0.4, 0.05, 2.4, x + 0.32, 0.47, z - 0.5, 0, { r: 0.015 }); for (const b of [-1.4, 0.4]) K.box('metal', steel, 0.3, 0.45, 0.05, x + 0.32, 0.225, z + b);
    K.box('metal', 0x2d3136, 1.24, 1.95, 0.14, x - 0.02, 1.2, z + 2.08, 0, { r: 0.03 }); S.panel(x - 0.02, 1.2, z + 2.16, 0, 1.08, 1.75, { brand: 2, logo: 'emblem', k: 0.8 }); S.panel(x - 0.02, 1.2, z + 2.0, Math.PI, 1.08, 1.75, { brand: 4, logo: 'emblem', k: 0.8 });
    K.cyl('metal', 0x9aa0a6, 0.035, 0.035, 2.9, x - 1.1, 0, z - 3); text('bus', x - 1.1, 2.65, z - 2.955, 0, 0.5, 0.5); text('bus', x - 1.1, 2.65, z - 3.045, Math.PI, 0.5, 0.5); K.box('paint', 0xe9e8e2, 0.36, 0.52, 0.03, x - 1.1, 1.5, z - 2.95);
    P.addSolid({ ax: x + 0.62, az: z - 2, bx: x + 0.62, bz: z + 2, r: 0.12, y0: -1, y1: y }); P.addSolid({ ax: x - 0.5, az: z + 2.08, bx: x + 0.5, bz: z + 2.08, r: 0.12, y0: -1, y1: y }); P.addSolid({ ax: x - 0.4, az: z - 2.05, bx: x + 0.5, bz: z - 2.05, r: 0.08, y0: -1, y1: y }); P.addSolid({ x: x - 1.1, z: z - 3, r: 0.06, h: 2.9 }); }

  // ---- food truck with its hatch open towards the plaza, high tables and a string of bulbs
  { const x = 13.6, z = -21.2, teal = 0x1f8a88, cream = 0xefe6d2, dk = 0x1a1c1f;
    K.box('paint', cream, 2.12, 1.25, 4.5, x, 2.12, z - 0.35, 0, { r: 0.1 }); K.box('paint', teal, 2.14, 0.95, 5.9, x, 1.0, z + 0.3, 0, { r: 0.09 }); K.box('paint', cream, 2.0, 0.62, 1.1, x, 1.78, z + 2.3, 0, { r: 0.16 }); K.box('paint', 0x0e1418, 1.78, 0.52, 0.06, x, 1.78, z + 2.84, 0, { rx: -0.2 }); for (const s of [-1, 1]) K.box('paint', 0x0e1418, 0.03, 0.42, 0.72, x + s * 0.995, 1.8, z + 2.32);
    for (const s of [-1, 1]) for (const b of [-1.75, 2.15]) { K.put('paint', 0x141416, new THREE.CylinderGeometry(0.4, 0.4, 0.26, 22).rotateZ(Math.PI / 2).translate(x + s * 0.92, 0.4, z + b)); K.put('metal', 0xc9ccd0, new THREE.CylinderGeometry(0.2, 0.2, 0.28, 16).rotateZ(Math.PI / 2).translate(x + s * 0.92, 0.4, z + b)); }
    K.box('paint', dk, 1.9, 0.16, 5.6, x, 0.46, z + 0.2); for (const s of [-0.7, 0.7]) { K.put('light', 0xfff2d8, new THREE.CylinderGeometry(0.11, 0.11, 0.04, 16).rotateX(Math.PI / 2).translate(x + s, 1.0, z + 3.25)); } K.box('metal', 0xb9bdc0, 1.9, 0.14, 0.1, x, 0.62, z + 3.26, 0, { r: 0.04 });
    K.box('paint', 0x2a2019, 0.04, 0.95, 2.7, x + 1.055, 2.06, z - 0.45); K.box('light', 0x6a4a2a, 0.02, 0.34, 2.56, x + 1.07, 2.32, z - 0.45); for (let i = 0; i < 7; i++) K.box('paint', [0xc23a2a, 0xe9b43a, 0x3a7a4a, 0xe9e2d0][i % 4], 0.1, 0.16 + 0.1 * R(), 0.14, x + 1.09, 1.72, z - 1.5 + i * 0.35); K.box('metal', 0xc9ccd0, 0.42, 0.04, 2.8, x + 1.26, 1.57, z - 0.45);
    for (let i = 0; i < 9; i++) K.box('cloth', i % 2 ? 0xf4efe2 : 0xc23a2a, 1.25, 0.025, 0.305, x + 1.62, 2.76, z - 1.67 + i * 0.305, 0, { rz: -0.22 }); for (const b of [-1.75, 0.85]) K.rod('metal', 0x9aa0a6, [x + 1.08, 2.05, z + b], [x + 2.1, 2.62, z + b], 0.014, 6);
    text('truck', x + 1.078, 1.17, z + 0.3, Math.PI / 2, 2.4, 0.6); text('truck', x - 1.078, 2.15, z - 0.35, -Math.PI / 2, 3.4, 0.85); text('menu', x + 1.075, 2.1, z + 1.42, Math.PI / 2, 0.84, 0.42); K.cyl('metal', 0x9aa0a6, 0.12, 0.12, 0.4, x - 0.4, 2.7, z - 1.5);
    P.addSolid({ ax: x, az: z - 1.6, bx: x, bz: z + 2.2, r: 1.06, y0: -1, y1: 2.8 });
    const poles = [[x + 6.4, z + 2.3], [x + 6.4, z - 3.2]]; for (const [a, b] of poles) { K.cyl('metal', iron, 0.045, 0.04, 3.4, a, 0, b); K.cyl('metal', iron, 0.26, 0.24, 0.07, a, 0, b); P.addSolid({ x: a, z: b, r: 0.08, h: 3.4 }); }
    const chain = (A, B, n) => { let q = null; for (let i = 0; i <= n; i++) { const t = i / n, p = [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t - 1.4 * t * (1 - t), A[2] + (B[2] - A[2]) * t]; if (q) K.rod('paint', 0x141416, q, p, 0.008, 4); if (i && i < n) { K.put('light', 0xffd08a, new THREE.SphereGeometry(0.045, 8, 6).translate(p[0], p[1] - 0.07, p[2])); K.box('paint', 0x141416, 0.03, 0.05, 0.03, p[0], p[1] - 0.02, p[2]); } q = p; } };
    chain([x + 1, 2.75, z + 1.7], [poles[0][0], 3.35, poles[0][1]], 9); chain([x + 1, 2.75, z - 2.5], [poles[1][0], 3.35, poles[1][1]], 9); chain([poles[0][0], 3.35, poles[0][1]], [poles[1][0], 3.35, poles[1][1]], 9);
    for (const [a, b] of [[x + 4.1, z + 0.7], [x + 4.4, z - 2]]) { K.cyl('metal', iron, 0.24, 0.22, 0.04, a, 0, b); K.cyl('metal', iron, 0.035, 0.035, 1.06, a, 0, b); K.cyl('paint', 0xb98a5a, 0.36, 0.36, 0.035, a, 1.06, b, 20); K.cyl('paint', 0xf4f1ea, 0.035, 0.03, 0.11, a + 0.12, 1.095, b + 0.06, 10); K.cyl('paint', 0xc23a2a, 0.033, 0.033, 0.13, a - 0.1, 1.095, b - 0.08, 10); P.addSolid({ x: a, z: b, r: 0.36, h: 1.1 }); }
    K.box('paint', 0x2a2019, 0.62, 0.95, 0.04, x + 2.4, 0.5, z + 2.9, 0.5, { rx: -0.16 }); text('menu', x + 2.4 + Math.sin(0.5) * 0.045, 0.52, z + 2.9 + Math.cos(0.5) * 0.045, 0.5, 0.52, 0.26);
  }

  // ---- café in front of the house on the plaza: round tables, chairs, striped parasols, plants round the terrace
  { const z0 = -48.7, X = [24.6, 28, 31.4]; const chair = (x, z, a, col) => { const s = Math.sin(a), c = Math.cos(a), at = (u, w) => [x + c * u + s * w, z - s * u + c * w]; for (const [u, w] of [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]]) { const [p, q] = at(u, w); K.rod('metal', col, [p, 0, q], [p, w < 0 ? 0.86 : 0.45, q], 0.012, 5); } const [p, q] = at(0, 0); K.box('paint', col, 0.4, 0.025, 0.4, p, 0.455, q, a, { r: 0.01 }); for (const h of [0.62, 0.74, 0.86]) { const [e, f] = at(0, -0.18); K.box('paint', col, 0.38, 0.05, 0.018, e, h, f, a); } };
    X.forEach((x, i) => { const z = z0 + (i % 2) * 0.5; K.cyl('metal', iron, 0.23, 0.2, 0.03, x, 0, z); K.cyl('metal', iron, 0.03, 0.03, 0.72, x, 0, z); K.cyl('paint', 0xe9e6dc, 0.4, 0.4, 0.03, x, 0.72, z, 24); const n = 3, a0 = R() * 6; for (let k = 0; k < n; k++) { const a = a0 + k * TAU / n + (R() - 0.5) * 0.3; chair(x + Math.sin(a) * 0.72, z + Math.cos(a) * 0.72, a + Math.PI, i % 2 ? 0x17787a : 0xc23a2a); } for (let k = 0; k < 2; k++) K.cyl('paint', 0xf4f1ea, 0.03, 0.04, 0.07, x + (R() - 0.5) * 0.4, 0.75, z + (R() - 0.5) * 0.4, 10);
      const px = x + 1.15, pz = z - 0.55; K.cyl('metal', iron, 0.27, 0.25, 0.08, px, 0, pz); K.cyl('paint', 0xcab694, 0.028, 0.028, 2.75, px, 0, pz); const N = 8, r = 1.65; for (let k = 0; k < N; k++) { const a = k / N * TAU, b = (k + 1) / N * TAU, A = V(px + Math.sin(a) * r, 2.28, pz + Math.cos(a) * r), B = V(px + Math.sin(b) * r, 2.28, pz + Math.cos(b) * r), C = V(px, 2.82, pz), nn = B.clone().sub(A).cross(C.clone().sub(A)).normalize(), col = k % 2 ? 0xf1ebdc : [0x1b2a5c, 0xc23a2a, 0x17787a][i]; const tri = (list, m) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(list.flatMap((v) => v.toArray()), 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(list.flatMap(() => m.toArray()), 3)); K.put('cloth', col, g); }; tri([A, B, C], nn); const d = V(0, -0.17, 0), A2 = A.clone().add(d), B2 = B.clone().add(d), m = V(Math.sin((a + b) / 2), 0, Math.cos((a + b) / 2)); tri([A2, B2, B, A2, B, A], m); }
      P.addSolid({ x, z, r: 0.95, h: 1 }); P.addSolid({ x: px, z: pz, r: 0.27, h: 2.2 }); });
    for (const [x, z, a] of [[22.6, -47.6, 1], [26.2, -46.6, 0], [30.2, -46.6, 0], [33.6, -47.6, 1]]) { conc.push([x, z, a ? 0.62 : 2.3, a ? 2.3 : 0.62]); }
    K.box('paint', 0x2a211b, 0.7, 1.1, 0.05, 23.4, 0.56, -46.2, 0.35, { rx: -0.14 }); text('cafe', 23.4 + Math.sin(0.35) * 0.05, 0.62, -46.2 + Math.cos(0.35) * 0.05, 0.35, 0.6, 0.3); }

  // ---- planters, hydrants, racks, boxes for newspapers, parking signs
  for (const [x, z, a] of [[12.6, 19.2, 0], [-12.6, -19, 0], [-12.4, 24, 0], [19.6, 12.4, 1], [-26, 12.6, 1], [58, 12.4, 1], [-54, -12.4, 1], [12.4, 31.5, 0], [-12.4, -44, 0], [44, 12.4, 1]]) if (clear(x, z, 1.5, 4)) conc.push([x, z, a ? 2.3 : 0.66, a ? 0.66 : 2.3]);
  const tubs = []; for (const [x, z, w, d] of conc) { const g = new RoundedBoxGeometry(w, 0.6, d, 2, 0.05).toNonIndexed(); tubs.push(g.translate(x, 0.28, z)); K.box('paint', 0x2e2118, w - 0.14, 0.02, d - 0.14, x, 0.585, z); const L = Math.max(w, d), al = w > d; for (let t = -L / 2 + 0.35; t < L / 2 - 0.2; t += 0.52) green.push([x + (al ? t : 0), z + (al ? 0 : t), 0.52, 0.34 + R() * 0.14]); const h = L / 2 - 0.32; P.addSolid(al ? { ax: x - h, az: z, bx: x + h, bz: z, r: 0.34, y0: -1, y1: 0.62 } : { ax: x, az: z - h, bx: x, bz: z + h, r: 0.34, y0: -1, y1: 0.62 }); }
  if (tubs.length) { const m = new THREE.Mesh(mergeGeos(tubs), triMaterial('form', { scale: 0.5, color: 0xcfcdc6 })); m.castShadow = m.receiveShadow = true; scene.add(m); }
  o.bushes(green);
  for (const [x, z] of [[9.7, -27.6], [-9.7, 38], [36, 9.8]]) if (clear(x, z, 0.5, 3)) { const c = 0xc2331f; K.cyl('paint', c, 0.15, 0.15, 0.06, x, 0, z); K.cyl('paint', c, 0.105, 0.1, 0.56, x, 0.05, z); K.put('paint', c, new THREE.SphereGeometry(0.115, 14, 8, 0, TAU, 0, Math.PI / 2).translate(x, 0.6, z)); K.cyl('paint', c, 0.03, 0.03, 0.06, x, 0.7, z, 6); for (const q of [0, Math.PI / 2, Math.PI]) K.put('paint', 0xe9e6dc, new THREE.CylinderGeometry(0.05, 0.05, 0.1, 10).rotateX(Math.PI / 2).rotateY(q).translate(x + Math.sin(q) * 0.13, 0.42, z + Math.cos(q) * 0.13)); P.addSolid({ x, z, r: 0.16, h: 0.75 }); }
  for (const [x, z] of [[-12.3, 44], [12.2, 26.5]]) if (clear(x, z, 1.9, 3)) for (let i = -2; i <= 2; i++) { const q = z + i * 0.75; for (const s of [-1, 1]) K.rod('metal', 0x9aa0a6, [x + s * 0.36, 0, q], [x + s * 0.36, 0.62, q], 0.024); K.put('metal', 0x9aa0a6, new THREE.TorusGeometry(0.18, 0.024, 8, 12, Math.PI / 2).translate(x + 0.18, 0.62, q)); K.put('metal', 0x9aa0a6, new THREE.TorusGeometry(0.18, 0.024, 8, 12, Math.PI / 2).rotateY(Math.PI).translate(x - 0.18, 0.62, q)); K.rod('metal', 0x9aa0a6, [x - 0.18, 0.8, q], [x + 0.18, 0.8, q], 0.024); P.addSolid({ ax: x - 0.36, az: q, bx: x + 0.36, bz: q, r: 0.05, y0: -1, y1: 0.82 }); }
  for (const [x, z, a] of [[12.6, -17.2, -1.571], [-12.7, 17.4, 1.571]]) if (clear(x, z, 1, 3)) [0xc23a2a, 0x1e4fb4, 0xeab02a].forEach((c, i) => { const q = z + (i - 1) * 0.5; K.box('paint', c, 0.42, 0.86, 0.45, x, 0.52, q, 0, { r: 0.03 }); K.box('paint', 0x141a1e, 0.02, 0.36, 0.34, x + Math.sin(a) * 0.212, 0.68, q); K.box('metal', steel, 0.3, 0.12, 0.3, x, 0.06, q); if (i === 1) P.addSolid({ ax: x, az: z - 0.5, bx: x, bz: z + 0.5, r: 0.24, y0: -1, y1: 0.95 }); });
  for (const [x, z, a] of [[9.6, 21, Math.PI], [-9.6, -21, 0], [24, -9.7, Math.PI / 2], [-24, 9.7, -Math.PI / 2]]) if (clear(x, z, 0.4, 3)) { K.cyl('metal', 0x9aa0a6, 0.03, 0.03, 2.6, x, 0, z, 10); const s = Math.sin(a) * 0.035, c = Math.cos(a) * 0.035; text('park', x + s, 2.35, z + c, a, 0.42, 0.42); text('park', x - s, 2.35, z - c, a + Math.PI, 0.42, 0.42); P.addSolid({ x, z, r: 0.05, h: 2.6 }); }

  K.build(scene); const sg = S.build(); if (sg) scene.add(sg);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(T.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(T.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T.u, 2)); g.computeBoundingSphere();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: letters(), roughness: 0.5 })); m.receiveShadow = true; scene.add(m);
}
