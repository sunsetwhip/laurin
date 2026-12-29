// Things people bring along or put down: litter bins, cones, rucksacks, bottles, helmets, cool boxes, speakers, folding chairs.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

let fine = 1; export const detail = (v) => { fine = v; };
const cut = (n) => Math.max(1, Math.round(n * fine));
const TAU = Math.PI * 2, lathe = (pts, n = 20) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), n);
/** a place to put parts: local coordinates, +z is the front */
const spot = (K, x, z, yaw, y = 0) => { const c = Math.cos(yaw), s = Math.sin(yaw); return { K, put: (k, col, g) => { if (yaw) g.rotateY(yaw); K.put(k, col, g.translate(x, y, z)); }, box: (k, col, w, h, d, X, Y, Z, r = 0) => { const g = r ? new RoundedBoxGeometry(w, h, d, r < 0.016 ? 1 : cut(3), r) : new THREE.BoxGeometry(w, h, d); g.translate(X, Y, Z); if (yaw) g.rotateY(yaw); K.put(k, col, g.translate(x, y, z)); }, rod: (k, col, a, b, r, n = 7) => K.rod(k, col, [x + a[0] * c + a[2] * s, y + a[1], z - a[0] * s + a[2] * c], [x + b[0] * c + b[2] * s, y + b[1], z - b[0] * s + b[2] * c], r, n), world: (X, Z) => [x + X * c + Z * s, z - X * s + Z * c] }; };

export function bin(K, x, z) {
  const p = spot(K, x, z, 0); p.put('metal', 0x24282b, new THREE.CylinderGeometry(0.2, 0.22, 0.05, 20).translate(0, 0.025, 0)); p.put('paint', 0x15181a, new THREE.CylinderGeometry(0.205, 0.19, 0.74, 20, 1, true).translate(0, 0.42, 0)); p.put('paint', 0x050606, new THREE.CylinderGeometry(0.205, 0.205, 0.005, 20).translate(0, 0.72, 0));
  for (let i = 0; i < 20; i++) p.put('paint', 0x31453f, new THREE.BoxGeometry(0.054, 0.74, 0.012).translate(0, 0.43, 0.236).rotateY(i / 20 * TAU));
  for (const y of [0.1, 0.74]) p.put('metal', 0x2b3130, new THREE.TorusGeometry(0.236, 0.013, 6, 28).rotateX(Math.PI / 2).translate(0, y, 0)); p.put('metal', 0x2b3130, lathe([[0.19, 0.79], [0.255, 0.79], [0.272, 0.805], [0.272, 0.825], [0.255, 0.84], [0.2, 0.84], [0.188, 0.825], [0.19, 0.79]], 28));
}
export function cone(K, x, z, yaw = 0) {
  const p = spot(K, x, z, yaw), r = (y) => 0.132 - (y - 0.035) * 0.212; p.box('fabric', 0x2a2623, 0.36, 0.036, 0.36, 0, 0.018, 0, 0.014);
  p.put('paint', 0xf04d0c, lathe([[0.158, 0.036], [0.146, 0.046], [r(0.05), 0.06], [r(0.53), 0.53], [0.02, 0.545], [0.008, 0.545]], 24)); for (const [a, b] of [[0.2, 0.3], [0.37, 0.43]]) p.put('paint', 0xf4f3ee, lathe([[r(a) + 0.0005, a], [r(a) + 0.003, a + 0.002], [r(b) + 0.003, b - 0.002], [r(b) + 0.0005, b]], 24));
}
export function rucksack(K, x, z, yaw, c, trim = 0x17191c) {
  const p = spot(K, x, z, yaw), slouch = (g, y0 = 0) => { const a = g.attributes.position; for (let i = 0; i < a.count; i++) { const y = a.getY(i) + y0, t = Math.min(1, Math.max(0, y / 0.45)); a.setXYZ(i, a.getX(i) * (1 - 0.17 * t * t) + 0.01 * Math.sin(y * 11), a.getY(i) - 0.02 * t * Math.abs(a.getX(i)) * 6, a.getZ(i) * (1 - 0.24 * t * t) + 0.014 * Math.sin(t * Math.PI) - 0.1 * y); } g.computeVertexNormals(); return g; };
  p.put('fabric', c, slouch(new RoundedBoxGeometry(0.3, 0.45, 0.18, cut(6), 0.07).translate(0, 0.225, 0))); p.put('fabric', c, slouch(new RoundedBoxGeometry(0.225, 0.19, 0.075, cut(3), 0.032).translate(0, 0.135, 0.095))); p.put('fabric', trim, slouch(new RoundedBoxGeometry(0.31, 0.05, 0.188, cut(3), 0.024).translate(0, 0.035, 0)));
  p.put('fabric', trim, slouch(new THREE.TorusGeometry(0.115, 0.0035, 5, 20, Math.PI).translate(0, 0.29, 0.094))); p.put('fabric', trim, slouch(new THREE.BoxGeometry(0.2, 0.006, 0.004).translate(0, 0.222, 0.131))); p.box('fabric', 0xd9cfb8, 0.05, 0.03, 0.004, 0.05, 0.31, 0.069); p.put('fabric', trim, new THREE.TorusGeometry(0.034, 0.008, 6, 12, Math.PI).translate(0, 0.44, -0.05));
  for (const s of [-1, 1]) p.put('fabric', trim, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.06, 0.4, -0.115], [0.085, 0.33, -0.17], [0.1, 0.17, -0.185], [0.105, 0.03, -0.17], [0.1, 0.015, -0.1]].map(([a, b, d]) => new THREE.Vector3(a * s, b, d))), 16, 0.013, 5));
}
export function bottle(K, x, z, c) { const p = spot(K, x, z, 0); p.put('metal', c, lathe([[0, 0], [0.032, 0], [0.036, 0.006], [0.036, 0.165], [0.03, 0.192], [0.019, 0.205], [0.019, 0.214]], 18)); p.put('paint', 0x15171a, new THREE.CylinderGeometry(0.021, 0.022, 0.034, 14).translate(0, 0.229, 0)); p.put('metal', 0xc9ced2, new THREE.CylinderGeometry(0.0225, 0.0225, 0.005, 14).translate(0, 0.211, 0)); }
export function helmet(K, x, z, yaw, c) {
  const p = spot(K, x, z, yaw, 0.032), S = (g) => g.scale(0.92, 0.97, 1.13); p.put('paint', c, S(new THREE.SphereGeometry(0.135, fine < 1 ? 20 : 28, fine < 1 ? 11 : 16, 0, TAU, 0, 1.78))); p.put('fabric', 0x101214, S(new THREE.SphereGeometry(0.127, 16, 8, 0, TAU, 0, 1.78).scale(-1, 1, 1))); p.put('fabric', 0x101214, S(new THREE.TorusGeometry(0.1305, 0.005, 4, fine < 1 ? 20 : 32).rotateX(Math.PI / 2).translate(0, -0.028, 0)));
  for (const s of [-1, 1]) for (const [a, h] of [[0.5, 0.5], [1.15, 0.42], [1.8, 0.45], [2.5, 0.5]]) { const g = new THREE.SphereGeometry(0.016, fine < 1 ? 6 : 10, fine < 1 ? 4 : 8).scale(1.35, 0.8, 0.35).rotateX(-h); g.translate(0, 0.135 * Math.sin(h), 0.135 * Math.cos(h)).rotateY(a * s); p.put('fabric', 0x0b0c0e, S(g)); }
}
export function coolbox(K, x, z, yaw, c) {
  const p = spot(K, x, z, yaw); p.box('paint', c, 0.56, 0.3, 0.35, 0, 0.165, 0, 0.032); p.box('paint', c, 0.52, 0.03, 0.31, 0, 0.012, 0, 0.012); p.box('paint', 0xf1efe8, 0.585, 0.075, 0.378, 0, 0.352, 0, 0.03); p.box('paint', 0xf1efe8, 0.44, 0.012, 0.25, 0, 0.39, 0, 0.005); p.box('paint', 0xf1efe8, 0.07, 0.06, 0.02, 0, 0.31, 0.182, 0.008);
  for (const s of [-1, 1]) { p.rod('metal', 0xb9bec2, [s * 0.298, 0.27, -0.09], [s * 0.325, 0.2, -0.09], 0.006); p.rod('metal', 0xb9bec2, [s * 0.298, 0.27, 0.09], [s * 0.325, 0.2, 0.09], 0.006); p.rod('paint', 0x1b1d20, [s * 0.325, 0.2, -0.095], [s * 0.325, 0.2, 0.095], 0.012); } p.put('paint', 0x1b1d20, new THREE.CylinderGeometry(0.016, 0.016, 0.02, 12).rotateX(Math.PI / 2).translate(0.2, 0.06, 0.178));
}
export function speaker(K, x, z, yaw, c = 0xf07a1a) {
  const p = spot(K, x, z, yaw); p.box('fabric', 0x1c1f23, 0.54, 0.27, 0.2, 0, 0.145, 0, 0.055); p.box('paint', 0x0c0e10, 0.47, 0.2, 0.016, 0, 0.145, 0.096, 0.007);
  for (const s of [-1, 1]) { const at = (g) => g.rotateX(Math.PI / 2).translate(s * 0.135, 0.145, 0.104); p.put('metal', 0x9aa0a6, at(new THREE.TorusGeometry(0.074, 0.005, 6, 26).rotateX(Math.PI / 2))); p.put('fabric', 0x24282d, at(lathe([[0.072, 0.002], [0.062, 0.006], [0.03, -0.004], [0.024, 0.008], [0, 0.012]], 24))); p.put('paint', c, new THREE.CylinderGeometry(0.066, 0.066, 0.012, 22).rotateZ(Math.PI / 2).translate(s * 0.27, 0.145, 0)); p.rod('paint', 0x2a2e33, [s * 0.17, 0.27, 0], [s * 0.15, 0.335, 0], 0.011); }
  p.rod('paint', 0x2a2e33, [-0.155, 0.335, 0], [0.155, 0.335, 0], 0.014); for (let i = 0; i < 4; i++) p.put('metal', 0xc3c8cc, new THREE.CylinderGeometry(0.007, 0.007, 0.006, 10).translate(-0.05 + i * 0.033, 0.282, 0.02)); p.box('paint', 0x0c0e10, 0.44, 0.02, 0.16, 0, 0.01, 0);
}
export function chair(K, x, z, yaw, c) {
  const p = spot(K, x, z, yaw), m = 0x2b2f33; for (const s of [-1, 1]) { p.rod('metal', m, [s * 0.27, 0.01, 0.24], [s * 0.25, 0.43, -0.2], 0.011); p.rod('metal', m, [s * 0.27, 0.01, -0.26], [s * 0.26, 0.42, 0.2], 0.011); p.rod('metal', m, [s * 0.25, 0.42, -0.2], [s * 0.25, 0.9, -0.32], 0.011); p.rod('metal', m, [s * 0.26, 0.42, 0.2], [s * 0.285, 0.61, 0.22], 0.011); p.box('fabric', 0x1a1d20, 0.055, 0.014, 0.42, s * 0.285, 0.615, 0.02, 0.006); p.rod('metal', m, [s * 0.285, 0.61, -0.18], [s * 0.255, 0.6, -0.245], 0.009); }
  for (const Z of [-0.26, 0.24]) p.rod('metal', m, [-0.27, 0.06, Z], [0.27, 0.06, Z], 0.008);
  const sag = (w, h, d) => { const g = new THREE.PlaneGeometry(w, h, 10, 10), a = g.attributes.position; for (let i = 0; i < a.count; i++) { const u = a.getX(i) / w * 2, v = a.getY(i) / h * 2; a.setZ(i, -d * (1 - u * u) * (1 - 0.35 * v * v)); } g.computeVertexNormals(); return g; };
  const back = (g) => { const h = g.clone().toNonIndexed(), a = h.attributes.position.array, n = h.attributes.normal.array; for (let i = 0; i < a.length; i += 9) for (let k = 0; k < 3; k++) { let t = a[i + k]; a[i + k] = a[i + 3 + k]; a[i + 3 + k] = t; t = n[i + k]; n[i + k] = n[i + 3 + k]; n[i + 3 + k] = t; } for (let i = 0; i < a.length; i++) { a[i] -= n[i] * 0.004; n[i] = -n[i]; } return h; };
  for (const g of [sag(0.52, 0.43, 0.06).rotateX(-Math.PI / 2).translate(0, 0.43, 0.01), sag(0.5, 0.46, 0.05).rotateX(-0.25).translate(0, 0.67, -0.262)]) { p.put('fabric', c, back(g)); p.put('fabric', c, g); } p.put('fabric', 0x1a1d20, new THREE.BoxGeometry(0.51, 0.03, 0.012).rotateX(-0.25).translate(0, 0.895, -0.32));
}
