// The downhill bike, part by part: hydroformed frame, linkage and coil shock, dual-crown fork, spoked wheels with
// knobby tyres, discs, chain drive, flat pedals. Metres, wheels on y = 0, facing +z.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { V, X, clean, place, lathe, loft, crease, tube, ring, bolt, decal, weave } from './scooter.js';
import { applyPattern } from './patterns.js';

const TAU = Math.PI * 2, UP = V(0, 1, 0);
export const BAX = V(0, 0.891, -0.454).normalize(), BAX_P = V(0, 0.86, 0.3), WR = 0.355, BB = V(0, 0.348, -0.15), REAR = V(0, WR, -0.62), FRONT = V(0, WR, 0.63), PIV = V(0, 0.43, -0.115), CR = 0.168, GRIP = V(0.325, 1.03, 0.262);
const at = (h) => BAX_P.clone().addScaledVector(BAX, h), FW = V(0, 0.454, 0.891).normalize(); // forward, square to the steering axis

export function buildBike(D, { q = 1, gripDetail = (m) => m } = {}) {
  const N = (n) => Math.max(6, Math.round(n * q)), lum = (h) => { const c = new THREE.Color(h); return c.r * 0.3 + c.g * 0.6 + c.b * 0.1; }, ink = D.ink ?? (lum(D.frame) > 0.28 ? '#15151a' : '#f4f2ec');
  const paint = (col, o = {}) => new THREE.MeshPhysicalMaterial({ color: col, metalness: 0.25, roughness: 0.42, clearcoat: 1, clearcoatRoughness: 0.07, ...o }), metal = (col, o = {}) => new THREE.MeshPhysicalMaterial({ color: col, metalness: 1, roughness: 0.3, ...o });
  const M = {
    frame: D.chrome ? metal(D.frame, { roughness: 0.06 }) : paint(D.frame, D.matt ? { clearcoat: 0.25, clearcoatRoughness: 0.55, roughness: 0.6 } : {}), fork: paint(D.fork ?? 0x17181b, { roughness: 0.4 }), stan: metal(D.stan ?? 0xb98a3c, { roughness: 0.12 }), spring: paint(D.spring ?? 0xf2a03d, { roughness: 0.35 }),
    steel: metal(0xc9ced4, { roughness: 0.25 }), dark: metal(0x1d1e21, { metalness: 0.7, roughness: 0.42 }), rim: metal(D.rim ?? 0x1a1b1e, { metalness: 0.75, roughness: 0.34 }), spoke: metal(0xaeb4ba, { roughness: 0.3 }), hub: metal(D.accent ?? D.rim ?? 0x303338, { roughness: 0.28 }),
    tyre: new THREE.MeshStandardMaterial({ color: 0x1b1b1d, roughness: 0.93 }), wall: new THREE.MeshStandardMaterial({ color: D.wall ?? 0x1e1e20, roughness: 0.85 }), rubber: gripDetail(new THREE.MeshStandardMaterial({ color: D.grip ?? 0x1c1c1f, roughness: 0.85 })), seat: new THREE.MeshPhysicalMaterial({ color: D.seat ?? 0x17171a, roughness: 0.55, clearcoat: 0.15 }), pedal: metal(D.accent ?? 0x2a2c30, { roughness: 0.4, metalness: 0.8 }), chain: metal(0x8d8f92, { roughness: 0.42 }),
  };
  if (D.carbon) { const t = weave().clone(); t.repeat.set(9, 9); t.needsUpdate = true; Object.assign(M.frame, { map: t, metalness: 0.35, roughness: 0.3 }); }
  if (D.pat) applyPattern(M.frame, D.pat);
  const G = { frame: {}, swing: {}, bar: {}, low: {}, crank: {} }, put = (g, m, ...l) => { (G[g][m] ??= []).push(...l.map(clean)); };
  const path = (pts) => new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.5);
  const body = (pts, prof, n = 18) => { const c = path(pts), m = N(n); return loft(Array.from({ length: m + 1 }, (_, i) => { const t = i / m, [w, h, e] = prof(t); return { c: c.getPoint(t), w, h, e }; }), N(26)); };
  const mix = (a, b, t) => a + (b - a) * t, bump = (t) => Math.sin(Math.min(1, Math.max(0, t)) * Math.PI);

  // ---------------------------------------------------------------- front triangle
  const hd = at(-0.05), hu = at(0.045), st = V(0, 0.625, -0.185);
  put('frame', 'frame', body([hd.clone().add(V(0, 0.012, -0.008)), V(0, 0.735, 0.235), V(0, 0.53, 0.055), V(0, 0.4, -0.075), BB.clone().add(V(0, 0.012, 0.012))], (t) => [mix(0.027, 0.036, t) + 0.004 * bump(t), mix(0.04, 0.034, t) + 0.006 * bump(t), 2.9], 24));
  put('frame', 'frame', body([hu.clone().add(V(0, -0.012, -0.004)), V(0, 0.835, 0.17), V(0, 0.715, -0.03), st], (t) => [mix(0.026, 0.021, t), mix(0.032, 0.019, t) + 0.003 * bump(t), 2.8], 18));
  put('frame', 'frame', body([BB.clone().add(V(0, 0.0, 0)), V(0, 0.46, -0.155), V(0, 0.6, -0.182), V(0, 0.7, -0.204)], (t) => [mix(0.034, 0.0195, Math.min(1, t * 1.5)), mix(0.036, 0.0195, Math.min(1, t * 1.7)), mix(2.8, 2, t)], 14));
  put('frame', 'frame', body([V(0, 0.56, 0.085), V(0, 0.6, 0.06), V(0, 0.735, 0.02)], (t) => [0.013, mix(0.022, 0.016, t), 3], 8)); // strut that carries the shock
  put('frame', 'frame', place(crease(lathe([[0, -0.066], [0.0295, -0.066], [0.031, -0.063], [0.0285, -0.045], [0.027, 0], [0.0285, 0.044], [0.03, 0.055], [0.029, 0.058], [0, 0.058]], N(34)), 0.8), BAX_P, BAX));
  put('frame', 'dark', place(ring(0.029, 0.0022, N(34)), at(0.0595), BAX), place(ring(0.031, 0.0022, N(34)), at(-0.0675), BAX));
  put('frame', 'frame', place(crease(lathe([[0, -0.042], [0.029, -0.042], [0.03, -0.04], [0.03, 0.04], [0.029, 0.042], [0, 0.042]], N(30)), 0.8), BB, X)); for (const s of [-1, 1]) put('frame', 'dark', place(crease(lathe([[0, 0], [0.0245, 0], [0.0235, 0.007], [0.014, 0.009], [0, 0.009]], N(26)), 0.8), BB.clone().add(V(s * 0.042, 0, 0)), V(s, 0, 0)));
  // seat post, clamp, saddle
  put('frame', 'dark', place(new THREE.CylinderGeometry(0.0155, 0.0155, 0.11, N(20)), V(0, 0.735, -0.213), V(0, 1, -0.27).normalize()), place(crease(lathe([[0.016, 0], [0.0235, 0], [0.0235, 0.016], [0.016, 0.016]], N(24)), 0.8), V(0, 0.692, -0.2015), V(0, 1, -0.27).normalize()));
  { const S = [[-0.385, 0.048, 0.013, 0.813], [-0.375, 0.064, 0.02, 0.816], [-0.34, 0.071, 0.024, 0.812], [-0.29, 0.058, 0.024, 0.804], [-0.235, 0.031, 0.021, 0.8], [-0.17, 0.021, 0.018, 0.801], [-0.125, 0.017, 0.015, 0.797], [-0.108, 0.01, 0.008, 0.791]]; put('frame', 'seat', loft(S.map(([z, w, h, y]) => ({ c: V(0, y, z), w, h, e: 2.5, f: V(0, 0, 1) })), N(24))); for (const s of [-1, 1]) put('frame', 'steel', tube([V(s * 0.012, 0.782, -0.13), V(s * 0.02, 0.774, -0.18), V(s * 0.021, 0.774, -0.27), V(s * 0.03, 0.785, -0.335)], 0.0034, N(12), 6)); }
  // coil shock between strut and rocker
  const sA = V(0, 0.602, 0.062), sB = V(0, 0.572, -0.125), sd = sB.clone().sub(sA), sl = sd.length(), sn = sd.clone().normalize();
  put('frame', 'dark', place(crease(lathe([[0, 0], [0.013, 0], [0.013, 0.05], [0.0185, 0.052], [0.0185, 0.062], [0.012, 0.064], [0.012, 0.09], [0, 0.09]], N(20)), 0.8), sA, sn), place(crease(lathe([[0, sl - 0.03], [0.0245, sl - 0.03], [0.0245, sl - 0.024], [0.011, sl - 0.022], [0.011, sl], [0, sl]], N(22)), 0.8), sA, sn), place(new THREE.CylinderGeometry(0.0125, 0.0125, 0.075, N(18)), sA.clone().add(V(0, -0.032, -0.028)), V(0, 0.15, 1).normalize()));
  put('frame', 'steel', place(new THREE.CylinderGeometry(0.0065, 0.0065, sl - 0.03, N(12)), sA.clone().addScaledVector(sn, sl / 2 + 0.01), sn));
  { const n = 6, pts = []; for (let i = 0; i <= N(n * 14); i++) { const t = i / N(n * 14), a = t * n * TAU; pts.push(V(Math.cos(a) * 0.0212, 0.056 + t * (sl - 0.092), Math.sin(a) * 0.0212)); } put('frame', 'spring', place(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), N(n * 16), 0.0042, 7), sA, sn)); }
  // ---------------------------------------------------------------- swingarm (moves with the rear wheel)
  for (const s of [-1, 1]) {
    put('swing', 'frame', body([V(s * 0.036, PIV.y, PIV.z), V(s * 0.05, 0.418, -0.2), V(s * 0.066, 0.385, -0.42), V(s * 0.0735, 0.362, REAR.z + 0.012)], (t) => [mix(0.012, 0.0085, t), mix(0.024, 0.014, t) + 0.004 * bump(t), 3], 14));
    put('swing', 'frame', body([V(s * 0.0735, 0.372, REAR.z + 0.008), V(s * 0.068, 0.45, -0.46), V(s * 0.048, 0.545, -0.27), V(s * 0.031, 0.588, -0.165)], (t) => [mix(0.0085, 0.009, t), mix(0.013, 0.0145, t), 2.8], 14));
    put('swing', 'hub', body([V(s * 0.0285, 0.592, -0.178), V(s * 0.0285, 0.588, -0.15), V(s * 0.0285, 0.572, -0.122)], (t) => [0.0045, 0.018 - 0.004 * t, 3], 6));
    put('swing', 'frame', place(crease(lathe([[0, -0.006], [0.021, -0.006], [0.0225, -0.0045], [0.0225, 0.0045], [0.021, 0.006], [0, 0.006]], N(26)), 0.8), V(s * 0.0735, WR, REAR.z), X)); put('swing', 'steel', place(bolt(0.0095, 0.005), V(s * 0.081, WR, REAR.z), V(s, 0, 0)));
    for (const p of [PIV, V(0, 0.588, -0.165), V(0, 0.572, -0.122)]) put('swing', 'steel', place(bolt(0.0095, 0.004), V(s * (p === PIV ? 0.048 : 0.0345), p.y, p.z), V(s, 0, 0)));
  }
  put('swing', 'frame', body([V(-0.052, 0.43, -0.215), V(0, 0.436, -0.21), V(0.052, 0.43, -0.215)].map((v) => v), () => [0.011, 0.011, 2.5], 6)); G.swing.frame.pop(); put('swing', 'frame', place(new THREE.CylinderGeometry(0.0155, 0.0155, 0.1, N(16)), V(0, 0.42, -0.2), X), place(new THREE.CylinderGeometry(0.012, 0.012, 0.088, N(16)), V(0, 0.532, -0.295), X));
  put('swing', 'dark', new THREE.BoxGeometry(0.02, 0.05, 0.03).rotateX(0.5).translate(-0.058, WR + 0.062, REAR.z + 0.085)); // brake caliper
  { // derailleur and chain run on the right (drive) side, x > 0 is the rider's left: drive side is -x
    const cx = -0.049, r1 = 0.0665, r2 = 0.034, y1 = BB.y, z1 = BB.z, y2 = WR, z2 = REAR.z; const ln = (a, b) => { const d = b.clone().sub(a), L = d.length(), m = Math.round(L / 0.0127); for (let i = 0; i < m; i++) { const p = a.clone().addScaledVector(d, (i + 0.5) / m), g = new THREE.BoxGeometry(i & 1 ? 0.0066 : 0.0042, 0.0078, 0.0112); place(g, p, d.clone().normalize(), V(0, 0, 1)); put('swing', 'chain', g); } };
    ln(V(cx, y1 + r1, z1), V(cx, y2 + r2, z2)); const dA = V(cx, y2 - 0.105, z2 + 0.035), dB = V(cx, y2 - 0.055, z2 + 0.022); ln(V(cx, y1 - r1, z1), dA.clone().add(V(0, -0.012, 0.008))); ln(dB.clone().add(V(0, 0.01, -0.012)), V(cx, y2 - r2 * 0.4, z2 - r2 * 0.9));
    for (const p of [dA, dB]) put('swing', 'dark', place(new THREE.CylinderGeometry(0.0135, 0.0135, 0.006, 11), p, X)); put('swing', 'dark', loft([[0, 0.005, 0.012], [1, 0.005, 0.01]].map(([t, w, h]) => ({ c: V(cx - 0.008, mix(dA.y, dB.y, t), mix(dA.z, dB.z, t)), w, h, e: 3 })), 12), loft([[0, 0.009, 0.011], [1, 0.009, 0.013]].map(([t, w, h]) => ({ c: V(cx - 0.016, mix(dB.y, y2 - 0.014, t), mix(dB.z, z2 + 0.004, t)), w, h, e: 3 })), 12));
    for (let i = 0; i < 7; i++) { const r = 0.021 + i * 0.0031; put('swing', 'steel', place(new THREE.CylinderGeometry(r, r, 0.0018, N(24)), V(cx - 0.011 + i * 0.0036, y2, z2), X)); }
  }
  // ---------------------------------------------------------------- cranks and pedals
  put('crank', 'dark', place(crease(lathe([[0.03, -0.0014], [0.0655, -0.0014], [0.0655, 0.0014], [0.03, 0.0014]], N(44)), 0.8), V(-0.049, 0, 0), X)); { const n = 34; for (let i = 0; i < n; i++) { const a = i / n * TAU, g = new THREE.BoxGeometry(0.0022, 0.006, 0.0062); g.translate(0, 0.0675, 0); g.rotateX(a); g.translate(-0.049, 0, 0); put('crank', 'steel', g); } }
  for (let i = 0; i < 4; i++) { const g = new THREE.BoxGeometry(0.004, 0.04, 0.011).translate(-0.052, 0.024, 0); g.rotateX(i / 4 * TAU + 0.4); put('crank', 'dark', g); }
  for (const s of [-1, 1]) { put('crank', 'dark', loft([[0, 0.0085, 0.019], [0.12, 0.008, 0.017], [0.55, 0.007, 0.0125], [0.92, 0.0075, 0.014], [1, 0.0065, 0.012]].map(([t, w, h]) => ({ c: V(s * (0.064 + 0.012 * t), 0, s * -1 * t * CR), w, h, e: 3 })), N(20)), place(new THREE.CylinderGeometry(0.012, 0.012, 0.13, N(16)), V(0, 0, 0), X)); put('crank', 'steel', place(bolt(0.0095, 0.004), V(s * 0.0725, 0, 0), V(s, 0, 0))); }
  const pedal = () => { const o = [], b = (w, h, d, x, y, z) => o.push(clean(new THREE.BoxGeometry(w, h, d).translate(x, y, z))), pins = []; for (const z of [-0.047, 0.047]) b(0.098, 0.014, 0.008, 0, 0, z); for (const x of [-0.045, 0.0, 0.045]) b(0.009, 0.014, 0.096, x, 0, 0); o.push(clean(place(new THREE.CylinderGeometry(0.0085, 0.0085, 0.115, 12), V(0, 0, 0), X))); for (const x of [-0.043, -0.02, 0.02, 0.043]) for (const z of [-0.046, 0.046]) pins.push(clean(new THREE.CylinderGeometry(0.0018, 0.0018, 0.022, 5).translate(x, 0, z))); const g = new THREE.Group(); for (const [l, m] of [[o, M.pedal], [pins, M.steel]]) { const e = new THREE.Mesh(mergeGeometries(l), m); e.castShadow = e.receiveShadow = true; g.add(e); } return g; };

  // ---------------------------------------------------------------- fork: crowns and stanchions stay, the lowers slide
  const off = 0.034, lo = -0.56; // stanchion offset, lower end
  for (const s of [-1, 1]) {
    const leg = (h, x = 0.066) => at(h).addScaledVector(FW, off).add(V(s * x, 0, 0));
    put('bar', 'stan', place(new THREE.CylinderGeometry(0.0195, 0.0195, 0.46, N(26)), leg(-0.13), BAX)); put('bar', 'fork', place(crease(lathe([[0, 0], [0.018, 0], [0.0195, 0.002], [0.0195, 0.008], [0, 0.008]], N(22)), 0.8), leg(0.1), BAX)); put('bar', 'spring', place(crease(lathe([[0, 0], [0.011, 0], [0.0105, 0.008], [0, 0.008]], N(18)), 0.8), leg(0.108), BAX));
    put('low', 'fork', place(crease(lathe([[0, -0.27], [0.017, -0.27], [0.0225, -0.255], [0.0235, -0.2], [0.0255, 0.05], [0.0275, 0.058], [0.0275, 0.075], [0.0245, 0.079], [0, 0.079]], N(28)), 0.8), leg(-0.35), BAX)); put('low', 'dark', place(crease(lathe([[0.02, 0], [0.0255, 0], [0.0235, 0.008], [0.02, 0.008]], N(26)), 0.8), leg(-0.271), BAX));
    const e = leg(lo); put('low', 'fork', loft([[0, 0.012, 0.021], [1, 0.013, 0.02]].map(([t, w, h]) => ({ c: e.clone().lerp(V(s * 0.0665, WR, FRONT.z), t).add(V(0, 0, 0)), w, h, e: 2.6 })), N(20))); put('low', 'fork', place(new THREE.CylinderGeometry(0.0205, 0.0205, 0.026, N(24)), V(s * 0.066, WR, FRONT.z), X)); put('low', 'steel', place(bolt(0.009, 0.004), V(s * 0.08, WR, FRONT.z), V(s, 0, 0)));
  }
  { // arch between the lowers, over the tyre
    const c = at(-0.283).addScaledVector(FW, off + 0.018); put('low', 'fork', tube([c.clone().add(V(-0.066, -0.004, 0)), c.clone().add(V(-0.056, 0.032, 0.012)), c.clone().add(V(0, 0.056, 0.02)), c.clone().add(V(0.056, 0.032, 0.012)), c.clone().add(V(0.066, -0.004, 0))], 0.0105, N(22), N(12))); }
  for (const h of [-0.082, 0.078]) { // the two crowns
    const s = new THREE.Shape(); s.moveTo(-0.09, off - 0.024); s.quadraticCurveTo(-0.096, off + 0.03, -0.062, off + 0.03); s.quadraticCurveTo(0, off - 0.004, 0.062, off + 0.03); s.quadraticCurveTo(0.096, off + 0.03, 0.09, off - 0.024); s.quadraticCurveTo(0.05, off - 0.034, 0.027, -0.012); s.quadraticCurveTo(0, -0.05, -0.027, -0.012); s.quadraticCurveTo(-0.05, off - 0.034, -0.09, off - 0.024);
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.018, bevelEnabled: true, bevelSize: 0.002, bevelThickness: 0.002, bevelSegments: 2, curveSegments: N(10) }), m = new THREE.Matrix4().makeBasis(X, FW, V().crossVectors(X, FW)); g.applyMatrix4(m); const p = at(h).addScaledVector(V().crossVectors(X, FW), -0.009); g.translate(p.x, p.y, p.z); put('bar', 'fork', crease(g, 0.75)); }
  put('bar', 'dark', place(new THREE.CylinderGeometry(0.0145, 0.0145, 0.2, N(18)), at(0.0), BAX));
  // stem and bars
  const bc = at(0.116).addScaledVector(FW, 0.05); put('bar', 'dark', loft([[0, 0.027, 0.013], [0.6, 0.026, 0.015], [1, 0.025, 0.0215]].map(([t, w, h]) => ({ c: at(0.1).addScaledVector(FW, 0.012).lerp(bc, t), w, h, e: 3.2 })), N(22))); put('bar', 'hub', place(crease(lathe([[0, -0.026], [0.0215, -0.026], [0.0225, -0.025], [0.0225, 0.025], [0.0215, 0.026], [0, 0.026]], N(26)), 0.8), bc, X));
  const half = 0.388, tip = V(half, GRIP.y + 0.004, GRIP.z - 0.012), bp = (s) => [V(s * 0.0, bc.y, bc.z), V(s * 0.055, bc.y, bc.z), V(s * 0.12, mix(bc.y, GRIP.y, 0.75), mix(bc.z, GRIP.z, 0.35)), V(s * 0.19, GRIP.y - 0.003, mix(bc.z, GRIP.z, 0.62)), V(s * GRIP.x, GRIP.y, GRIP.z), V(s * half, tip.y, tip.z)];
  put('bar', 'dark', place(new THREE.CylinderGeometry(0.0158, 0.0158, 0.1, N(20)), bc, X)); if (D.barCol != null) M.bars = metal(D.barCol, { roughness: 0.3 }); const BM = D.barCol != null ? 'bars' : 'dark';
  for (const s of [-1, 1]) {
    put('bar', BM, tube(bp(s), 0.0128, N(32), N(16))); const d = V(s * (half - GRIP.x), tip.y - GRIP.y, tip.z - GRIP.z).normalize(), L = 0.132, a0 = V(s * half, tip.y, tip.z).addScaledVector(d, -L), P = [[0.0128, 0], [0.0225, 0], [0.0225, 0.007], [0.0168, 0.0075]], n = N(24); for (let i = 0; i < n; i++) { const a = 0.01 + i / n * (L - 0.02), e = (L - 0.02) / n; P.push([0.0152, a], [0.0166, a + e * 0.25], [0.0166, a + e * 0.65], [0.0152, a + e * 0.9]); } P.push([0.0168, L - 0.008], [0.0185, L - 0.006], [0.0185, L], [0.0, L + 0.001]); put('bar', 'rubber', place(crease(lathe(P, N(24)), 0.75), a0, d)); put('bar', 'hub', place(crease(lathe([[0.0128, -0.009], [0.0192, -0.009], [0.0192, -0.0005], [0.0128, -0.0005]], N(22)), 0.8), a0, d));
    // brake: master cylinder, lever, hose
    const m0 = a0.clone().addScaledVector(d, -0.055).add(V(0, -0.004, 0.026)); put('bar', 'dark', place(crease(lathe([[0, 0], [0.0085, 0], [0.0095, 0.003], [0.0095, 0.052], [0.006, 0.056], [0, 0.056]], N(18)), 0.8), m0, d), place(crease(lathe([[0.0125, 0], [0.0185, 0], [0.0185, 0.013], [0.0125, 0.013]], N(20)), 0.8), a0.clone().addScaledVector(d, -0.045), d)); put('bar', 'hub', tube([m0.clone().addScaledVector(d, 0.03).add(V(0, -0.006, 0.012)), m0.clone().addScaledVector(d, 0.075).add(V(0, -0.014, 0.026)), m0.clone().addScaledVector(d, 0.12).add(V(0, -0.016, 0.022))], 0.0042, N(12), 7));
    put('bar', 'dark', tube([m0.clone(), m0.clone().add(V(-s * 0.07, 0.0, 0.03)), V(s * 0.06, bc.y - 0.05, bc.z + 0.075), V(s * 0.05, bc.y - 0.14, bc.z + 0.05), V(s * 0.055, bc.y - 0.24, bc.z + 0.03)], 0.0026, N(24), 6));
  }
  put('low', 'dark', new THREE.BoxGeometry(0.02, 0.052, 0.03).rotateX(-0.35).translate(0.05, WR + 0.066, FRONT.z - 0.082));
  // front mud guard
  { const S = []; for (let i = 0; i <= N(12); i++) { const a = -0.95 + i / N(12) * 1.35; S.push({ c: V(0, WR + Math.cos(a) * (WR + 0.013), FRONT.z + Math.sin(a) * (WR + 0.013)), w: 0.042 + 0.012 * Math.sin((i / N(12)) * Math.PI), h: 0.0012, e: 7 }); } put('low', 'dark', loft(S, 18)); }

  // ---------------------------------------------------------------- wheels
  const wheel = (rear) => {
    const o = {}, add = (m, ...g) => (o[m] ??= []).push(...g.map(clean)), ri = 0.2915, Rt = 0.0305, rc = WR - 0.0035 - Rt + 0.0005, sec = N(18), rad = N(72);
    const T = []; for (let i = 0; i <= sec; i++) { const a = -2.35 + i / sec * 4.7; T.push([rc + Math.cos(a) * Rt * 1.0, Math.sin(a) * Rt * (Math.abs(a) > 1.2 ? 0.96 : 1.02)]); } add('tyre', lathe(T, rad)); for (const s of [-1, 1]) add('wall', lathe((s > 0 ? [[rc - 0.006, 1], [rc - 0.0155, 0.92], [rc - 0.0215, 0.75]] : [[rc - 0.0215, 0.75], [rc - 0.0155, 0.92], [rc - 0.006, 1]]).map(([r, k]) => [r, s * (Rt * k + 0.0012)]), rad));
    add('rim', crease(lathe([[ri - 0.002, -0.006], [ri + 0.006, -0.0155], [ri + 0.017, -0.017], [ri + 0.0185, -0.0145], [ri + 0.0185, 0.0145], [ri + 0.017, 0.017], [ri + 0.006, 0.0155], [ri - 0.002, 0.006], [ri - 0.002, -0.006]], rad), 0.8));
    const kn = q < 0.6 ? 40 : 58; for (let i = 0; i < kn; i++) { const a = i / kn * TAU, k = (w, h, d, x, b, tw = 0) => { const g = new THREE.BoxGeometry(h, w, d); g.rotateX(tw); g.rotateZ(b); g.translate(rc + Math.cos(b) * (Rt + 0.0013), Math.sin(b) * (Rt + 0.0013), 0); g.rotateY(a + x); add('tyre', g); }; const h = 0.0062; if (i & 1) { k(0.0095, h, 0.011, 0, -0.2); k(0.0095, h, 0.011, 0, 0.2); } else { k(0.0085, h, 0.012, 0, -0.36, 0.3); k(0.0085, h, 0.012, 0, 0.36, -0.3); } k(0.0085, h, 0.0135, TAU / kn * 0.5 * (i & 1), -0.98); k(0.0085, h, 0.0135, TAU / kn * 0.5 * (i & 1), 0.98); }
    const hw = rear ? 0.032 : 0.028; add('hub', crease(lathe([[0, -hw - 0.02], [0.012, -hw - 0.02], [0.013, -hw - 0.004], [0.0275, -hw - 0.001], [0.0275, -hw + 0.0025], [0.016, -hw + 0.008], [0.0145, 0], [0.016, hw - 0.008], [0.0275, hw - 0.0025], [0.0275, hw + 0.001], [0.013, hw + 0.004], [0.012, hw + 0.02], [0, hw + 0.02]], N(26)), 0.8));
    for (let i = 0; i < 32; i++) { const s = i & 1 ? 1 : -1, a = i / 32 * TAU, b = a + ((i >> 1) & 1 ? 1 : -1) * 1.05, A = V(Math.cos(b) * 0.0262, s * hw, Math.sin(b) * 0.0262), B = V(Math.cos(a) * ri, s * 0.003, Math.sin(a) * ri), d = B.clone().sub(A), L = d.length(); add('spoke', place(new THREE.CylinderGeometry(0.00105, 0.00105, L, 4, 1, true), A.add(B).multiplyScalar(0.5), d.normalize())); }
    // disc rotor with slots
    const s = new THREE.Shape(); s.absarc(0, 0, 0.1, 0, TAU); const hole = new THREE.Path(); hole.absarc(0, 0, 0.079, 0, TAU, true); s.holes.push(hole); if (q > 0.6) for (let i = 0; i < 24; i++) { const a = i / 24 * TAU, c = new THREE.Path(); c.absarc(Math.cos(a) * (i & 1 ? 0.086 : 0.093), Math.sin(a) * (i & 1 ? 0.086 : 0.093), 0.0034, 0, TAU, true); s.holes.push(c); } const y = -(hw + 0.011) * (rear ? -1 : -1); add('steel', new THREE.ExtrudeGeometry(s, { depth: 0.0018, bevelEnabled: false, curveSegments: N(44) }).rotateX(Math.PI / 2).translate(0, y, 0)); for (let i = 0; i < 6; i++) add('hub', new THREE.BoxGeometry(0.064, 0.0022, 0.007).translate(0.05, y - 0.001, 0).rotateY(i / 6 * TAU));
    const g = new THREE.Group(); for (const [m, l] of Object.entries(o)) { const e = new THREE.Mesh(mergeGeometries(l.map((g) => g)).rotateZ(Math.PI / 2), M[m]); e.castShadow = e.receiveShadow = true; g.add(e); } return g;
  };

  const out = { frame: [], swing: [], bar: [], low: [], crank: [], pedals: [pedal(), pedal()], top: GRIP.clone().setX(0) };
  for (const k of ['frame', 'swing', 'bar', 'low', 'crank']) for (const [m, l] of Object.entries(G[k])) { const e = new THREE.Mesh(mergeGeometries(l), M[m]); e.castShadow = e.receiveShadow = true; out[k].push(e); }
  // prints on the tubes
  const stick = (dst, text, col, w, h, fix) => { const m = new THREE.MeshStandardMaterial({ map: decal(text, col), transparent: true, roughness: 0.35, polygonOffset: true, polygonOffsetFactor: -3, depthWrite: false }), g = new THREE.PlaneGeometry(w, h); fix(g); const e = new THREE.Mesh(g, m); e.receiveShadow = true; dst.push(e); };
  if (D.brandName) { const t = D.brandName.toUpperCase(), a = V(0, 0.735, 0.235), b = V(0, 0.4, -0.075), an = Math.atan2(a.y - b.y, a.z - b.z); for (const s of [-1, 1]) { stick(out.frame, t, ink, 0.3, 0.056, (g) => g.rotateZ(s > 0 ? -an : an).rotateY(s * Math.PI / 2).translate(s * 0.0405, 0.592, 0.118)); stick(out.low, t, lum(D.fork ?? 0) > 0.3 ? '#15151a' : '#f4f2ec', 0.15, 0.028, (g) => { const m = new THREE.Matrix4().makeBasis(BAX.clone().multiplyScalar(-s).multiplyScalar(1), FW.clone().multiplyScalar(1), V(s, 0, 0)); if (m.determinant() < 0) m.makeBasis(BAX.clone().multiplyScalar(s), FW, V(s, 0, 0)); g.applyMatrix4(m); const p = at(-0.38).addScaledVector(FW, off); g.translate(s * 0.0915, p.y, p.z); }); } }
  out.rear = wheel(true); out.rear.position.copy(REAR); out.front = wheel(false); out.front.position.copy(FRONT);
  return out;
}
