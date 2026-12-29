// Shoes, sunglasses and backpacks, modelled in enough detail for a product photo.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { sculpt, SH, getDetail, once } from './body.js';
const { cone, ell, smin, smax } = SH, cl = (x) => Math.min(1, Math.max(0, x)), mix = (a, b, t) => a + (b - a) * t, V = (x, y, z) => new THREE.Vector3(x, y, z);
const flat = (g) => { g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); return g; };
const tube = (pts, r, seg, n = 8, closed = false) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, closed, 'catmullrom', 0.5), seg, r, n, closed);
const ss = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };

// ---------------------------------------------------------------- skate shoe: toe +z, ground y = 0, ankle at z = 0
const width = (z) => { const t = cl((z + 0.092) / 0.272); return 0.0325 + 0.0135 * Math.sin(Math.pow(t, 1.25) * Math.PI * 0.93) + 0.0035 * t; };
const plan = (x, z) => Math.hypot(x - 0.004 * ss(0.02, 0.16, z), Math.max(0, Math.abs(z - 0.046) - 0.098)) - width(z);
const sole = (x, y, z) => {
  const rise = 0.011 * ss(0.11, 0.2, z) + 0.004 * ss(-0.06, -0.12, z);
  let d = plan(x, z) - 0.0045 - 0.0012 * Math.sin(cl((y - rise) / 0.026) * Math.PI);
  d = smax(d, Math.abs(y - rise - 0.013) - 0.013, 0.003);
  if (Math.abs(y - rise - 0.0185) < 0.0012) d += 0.0009; // foxing groove
  if (y < rise + 0.0035) d += 0.0014 * (Math.sin(z * 900) > 0 ? 1 : 0); // tread
  return d;
};
const topLine = (z, hi) => mix(mix(hi ? 0.118 : 0.088, 0.068, ss(-0.01, 0.075, z)), 0.05, ss(0.06, 0.17, z));
const upper = (hi) => (x, y, z) => {
  const ax = Math.abs(x), lean = Math.max(0, y - 0.028) * mix(0.18, 0.42, ss(0.0, 0.12, z));
  let d = smax(plan(x, z) + lean, y - topLine(z, hi), mix(0.018, 0.034, ss(0.02, 0.12, z)));
  const cy = hi ? 0.146 : 0.094; // collar
  d = smin(d, cone(x, y, z, [0, 0.05, -0.03], [0, cy, -0.034], 0.044, hi ? 0.042 : 0.043), 0.018);
  d = smax(d, y - cy - 0.012 * ss(-0.03, -0.085, z) + 0.01 * ss(-0.03, 0.0, z), 0.007);
  d = smin(d, Math.hypot(Math.hypot(x, (z + 0.034) * 0.92) - 0.0385, y - cy + 0.006) - 0.0065, 0.006); // padded collar
  // panels: toe cap, eyestay, heel counter, side stripe
  const cap = ss(0.0012, -0.0012, 0.118 - z - ax * ax * 9), eye = ss(-0.0012, 0.0012, ax - 0.0135) * ss(0.0012, -0.0012, ax - 0.03) * ss(-0.012, -0.008, z) * ss(0.104, 0.1, z) * ss(0.045, 0.05, y), heel = ss(-0.058, -0.0605, z + (y - 0.05) * 0.35), w = y - (0.05 + 0.017 * Math.sin((z - 0.01) * 42)), side = ss(0.007, 0.0055, Math.abs(w)) * ss(-0.055, -0.05, z) * ss(0.092, 0.088, z);
  d -= 0.0014 * Math.max(cap, eye, heel) + 0.0012 * side * (1 - eye);
  d += 0.0012 * Math.sin(y * 260 + ax * 90) * ss(0.03, 0.0, Math.abs(z - 0.108)) * (1 - cap) * ss(0.03, 0.045, y); // flex creases
  // opening and tongue
  d = smax(d, -cone(x, y, z, [0, 0.045, -0.03], [0, 0.2, -0.034], 0.031, 0.036), 0.006);
  d = smax(d, -smax(cone(x, y, z, [0, 0.092, 0.004], [0, 0.085, 0.09], 0.014, 0.008), 0.05 - y, 0.004), 0.003);
  const tt = cl((y - 0.06) / (cy + 0.022 - 0.06)), tz = mix(0.058, -0.002, Math.pow(tt, 0.8));
  d = smin(d, Math.max(Math.abs(z - tz) * 0.75 - 0.0042, ax - mix(0.017, 0.027, tt), y - cy - 0.024, 0.058 - y), 0.004);
  return smax(d, 0.018 - y, 0.003);
};
const lacePath = (hi) => { // rows across the tongue, resting on the leather
  const f = upper(hi), surf = (x, z) => { let y = 0.19; for (let i = 0; i < 60; i++) { const d = f(x, y, z); if (d < 0.0006) break; y -= Math.max(0.0006, d * 0.6); } return y; }, out = [], n = 6;
  const P = (i, s, k = 0) => { const z = 0.094 - i * 0.0178; return V(s * (0.0205 + k), surf(s * 0.0205, z) + 0.0012, z); };
  for (let i = 0; i < n; i++) { const a = P(i, -1), b = P(i, 1), m = V(0, Math.max(a.y, surf(0, a.z)) + 0.0035, a.z - 0.001); out.push(tube([V(a.x - 0.002, a.y - 0.0035, a.z), a, m, b, V(b.x + 0.002, b.y - 0.0035, b.z)], 0.0026, 18, 8)); if (i < n - 1) { const c = P(i + 1, 1); out.push(tube([a.clone(), V(0, Math.max(a.y, c.y) + 0.0022, (a.z + c.z) / 2), c.clone()], 0.0022, 14, 7)); } }
  const k = V(0, surf(0, 0.0) + 0.004, 0.004); // bow
  for (const s of [-1, 1]) { out.push(tube([k, V(s * 0.018, k.y + 0.007, k.z + 0.006), V(s * 0.036, k.y - 0.004, k.z + 0.012), V(s * 0.022, k.y - 0.005, k.z + 0.016), k], 0.0023, 26, 7)); out.push(tube([k, V(s * 0.012, k.y + 0.001, k.z + 0.014), V(s * 0.024, k.y - 0.012, k.z + 0.028)], 0.0022, 14, 7)); }
  out.push(new THREE.SphereGeometry(0.0052, 12, 10).scale(1.1, 0.8, 0.9).translate(k.x, k.y, k.z)); return mergeGeometries(out.map(flat));
};
export const SHOE = {
  upper: (hi, h = 0.0042) => once(`shU${hi}${h}`, () => sculpt(upper(hi), [-0.07, 0.005, -0.125, 0.07, hi ? 0.2 : 0.14, 0.22], h)),
  sole: (h = 0.0042) => once(`shS${h}`, () => sculpt(sole, [-0.072, -0.012, -0.13, 0.072, 0.055, 0.225], h)),
  lace: (hi) => once(`shL${hi}`, () => lacePath(hi)),
};

// ---------------------------------------------------------------- sunglasses: moulded frame bent around the face
const bend = (g, R) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), a = x / R; p.setXYZ(i, Math.sin(a) * (R + p.getZ(i)), p.getY(i), Math.cos(a) * (R + p.getZ(i)) - R); const q = g.attributes.normal, nx = q.getX(i), nz = q.getZ(i); q.setXYZ(i, nx * Math.cos(a) + nz * Math.sin(a), q.getY(i), nz * Math.cos(a) - nx * Math.sin(a)); } return g; };
export function buildGlasses(O) {
  const G = new THREE.Group(), lens = (s, w, h, hole) => { s[hole ? 'moveTo' : 'moveTo'](-w, h * 0.78); s.quadraticCurveTo(0, h * 1.12, w, h * 0.92); s.quadraticCurveTo(w * 1.12, h * 0.1, w * 0.62, -h * 0.86); s.quadraticCurveTo(0, -h * 1.2, -w * 0.62, -h * 0.9); s.quadraticCurveTo(-w * 1.06, -h * 0.1, -w, h * 0.78); return s; };
  const lm = new THREE.MeshPhysicalMaterial({ color: O.glass ?? 0x0b0b0d, metalness: O.mirror ? 1 : 0.2, roughness: 0.03, clearcoat: 1, clearcoatRoughness: 0.02, side: 2 }), fm = new THREE.MeshPhysicalMaterial({ color: O.frame ?? 0x141414, roughness: 0.28, clearcoat: 0.7, clearcoatRoughness: 0.15, metalness: O.frame === 0xd9a63b ? 0.9 : 0 }), sm = new THREE.MeshStandardMaterial({ color: 0xc9ced4, metalness: 1, roughness: 0.25 }), F = [], L = [];
  for (const s of [-1, 1]) {
    const o = lens(new THREE.Shape(), 0.0285, 0.0215), h = lens(new THREE.Path(), 0.0245, 0.0176, true); o.holes.push(h);
    const m = (g) => { if (s < 0) { g.scale(-1, 1, 1); g = flat(g); const p = g.attributes.position; for (let i = 0; i < p.count; i += 3) for (let k = 0; k < 3; k++) { const a = p.array[i * 3 + 3 + k]; p.array[i * 3 + 3 + k] = p.array[i * 3 + 6 + k]; p.array[i * 3 + 6 + k] = a; } } if (s < 0) { const q = g.attributes.normal; for (let i = 0; i < q.count; i++) q.setXYZ(i, Math.abs(q.getZ(i)) > 0.99 ? 0 : q.getX(i), q.getY(i), q.getZ(i)); } return flat(g).translate(s * 0.0335, 0, 0); };
    F.push(m(new THREE.ExtrudeGeometry(o, { depth: 0.0032, bevelEnabled: true, bevelSize: 0.0009, bevelThickness: 0.0009, bevelSegments: 3, curveSegments: 18 })));
    const lg = new THREE.ShapeGeometry(lens(new THREE.Shape(), 0.0249, 0.018), 18); L.push(m(lg.translate(0, 0, 0.0022)));
    const e = new RoundedBoxGeometry(0.008, 0.009, 0.0052, 3, 0.0016).translate(s * 0.0655, 0.0145, 0.0014); F.push(flat(e));
  }
  F.push(flat(tube([V(-0.0085, 0.009, 0.0016), V(0, 0.0118, 0.0026), V(0.0085, 0.009, 0.0016)], 0.0027, 14, 10)));
  const R = 0.105, fg = bend(mergeGeometries(F), R), lg = bend(mergeGeometries(L), R);
  G.add(new THREE.Mesh(fg, fm), new THREE.Mesh(lg, lm));
  for (const s of [-1, 1]) { const a = 0.0685 / R, x = Math.sin(a) * R, z = Math.cos(a) * R - R, g = tube([V(s * x, 0.0145, z), V(s * (x + 0.004), 0.0148, z - 0.03), V(s * (x + 0.005), 0.013, z - 0.075), V(s * (x + 0.002), 0.002, z - 0.1), V(s * (x - 0.001), -0.012, z - 0.112)], 0.0042, 34, 10); g.applyMatrix4(new THREE.Matrix4()); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const cx = s * (x + 0.0035); p.setX(i, cx + (p.getX(i) - cx) * 0.55); } g.computeVertexNormals(); G.add(new THREE.Mesh(g, fm)); const d = new THREE.Mesh(new THREE.SphereGeometry(0.0013, 10, 8).scale(1, 1, 0.4), sm); d.position.set(s * (x - 0.004), 0.0152, z + 0.0048); G.add(d); }
  return G;
}

// ---------------------------------------------------------------- backpack: back panel on z = 0, body towards -z, top at y = 0.2
const pack = (x, y, z) => {
  const ax = Math.abs(x), rb = (cx, cy, cz, w, h, dd, r) => { const a = Math.max(0, Math.abs(x - cx) - w + r), b = Math.max(0, Math.abs(y - cy) - h + r), c = Math.max(0, Math.abs(z - cz) - dd + r); return Math.hypot(a, b, c) - r + Math.min(0, Math.max(Math.abs(x - cx) - w + r, Math.abs(y - cy) - h + r, Math.abs(z - cz) - dd + r)); };
  let d = rb(0, 0, -0.066, 0.142 - 0.018 * ss(0.05, 0.2, y), 0.2, 0.064, 0.06);
  d += 0.0024 * Math.sin(y * 38 + ax * 22) * Math.sin(x * 31 + 1) * ss(0.02, 0.05, -z);
  const pk = rb(0, -0.085, -0.135, 0.112, 0.082, 0.026, 0.024); d = smin(d, pk, 0.006);
  const p2 = rb(0, 0.075, -0.13, 0.1, 0.05, 0.01, 0.01); d = smin(d, p2, 0.006);
  if (Math.abs(ax - 0.139) < 0.03 && y < -0.05) d = smin(d, rb(Math.sign(x) * 0.14, -0.11, -0.066, 0.012, 0.062, 0.045, 0.011), 0.008); // bottle pockets
  return d;
};
export function buildPack(O, pm, tm, fine = false) {
  const G = new THREE.Group(), zm = new THREE.MeshStandardMaterial({ color: 0x17171a, roughness: 0.6 }), st = new THREE.MeshStandardMaterial({ color: 0xc9ced4, metalness: 1, roughness: 0.3 }), M = (g, m) => { const e = new THREE.Mesh(g, m); e.castShadow = e.receiveShadow = true; G.add(e); return e; };
  M(once('pack' + fine, () => sculpt(pack, [-0.18, -0.225, -0.19, 0.18, 0.225, 0.02], fine ? 0.0034 : 0.0075)), pm);
  const seg = fine ? 90 : 36, hit = (x, y) => { let z = -0.24; for (let i = 0; i < 70; i++) { const d = pack(x, y, z); if (d < 0.0004) break; z += Math.max(0.0004, d * 0.7); } return z; }, zip = (pts, r = 0.0028) => tube(pts.map(([x, y]) => V(x, y, hit(x, y) - 0.0004)), r, seg, 6);
  M(mergeGeometries([zip([[-0.104, -0.09], [-0.1, -0.03], [-0.085, -0.014], [0, -0.0105], [0.085, -0.014], [0.1, -0.03], [0.104, -0.09]]), zip([[-0.088, 0.1], [0, 0.103], [0.088, 0.1]])].map(flat)), zm);
  { const pts = []; for (let i = 0; i <= 24; i++) { const a = Math.PI * i / 24; pts.push(V(Math.cos(a) * 0.1255 * (1 + 0.1 * (1 - Math.sin(a))), 0.02 + Math.sin(a) * 0.172, -0.066)); } M(tube(pts, 0.0032, seg, 6), zm); }
  for (const [x, y] of [[0.07, -0.0135], [0.06, 0.1025]]) { const z = hit(x, y); const p = M(new RoundedBoxGeometry(0.0055, 0.014, 0.002, 2, 0.0008), st); p.position.set(x, y - 0.008, z - 0.004); }
  const lb = M(new RoundedBoxGeometry(0.052, 0.022, 0.002, 2, 0.0009), tm); lb.position.set(0, -0.085, hit(0, -0.085) - 0.0007);
  M(tube([V(-0.028, 0.194, -0.03), V(-0.022, 0.222, -0.03), V(0.022, 0.222, -0.03), V(0.028, 0.194, -0.03)], 0.0052, 24, 8), tm);
  return G;
}
