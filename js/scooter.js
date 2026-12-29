// The scooter, built part by part like a real freestyle complete: box-section deck with dropouts, forged neck,
// headset, four-bolt clamp, welded bars, ribbed grips, cast 110 mm wheels. Metres, wheels on y = 0, facing +z.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { applyPattern } from './patterns.js';

export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), TAU = Math.PI * 2;
export const AXIS = V(0, 1, -0.13).normalize(), AXIS_P = V(0, 0.2, 0.27);
const RW = 0.057, ZR = -0.255, ZF = 0.3, BAR = 0.68;
const at = (h) => AXIS_P.clone().addScaledVector(AXIS, h); // point on the steering axis
export const clean = (g) => { g = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k); return g; };
export const place = (g, p, dir, from = UP) => { if (dir) g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(from, dir)); if (p) g.translate(p.x, p.y, p.z); return g; };
export const lathe = (pts, n) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(r, 1e-5), y)), n); // axis y
export const X = V(1, 0, 0);

// closed cross-sections swept along stations; each station: {c, w, h, e, t} centre, half width, half height, squareness, frame up
export function loft(st, n = 28) {
  const p = [], uv = [], ix = [];
  st.forEach((s, i) => {
    const f = s.f ?? V().subVectors(st[Math.min(i + 1, st.length - 1)].c, st[Math.max(i - 1, 0)].c).normalize(), up = V().crossVectors(f, X).normalize();
    for (let k = 0; k <= n; k++) { const a = k / n * TAU, c = Math.cos(a), d = Math.sin(a), q = 2 / (s.e ?? 2), x = Math.sign(c) * Math.abs(c) ** q * s.w, y = Math.sign(d) * Math.abs(d) ** q * s.h; const v = s.c.clone().addScaledVector(X, x).addScaledVector(up, y); p.push(v.x, v.y, v.z); uv.push(k / n, i / st.length); }
  });
  const m = n + 1; for (let i = 0; i < st.length - 1; i++) for (let k = 0; k < n; k++) { const a = i * m + k, b = a + 1, c = a + m, d = c + 1; ix.push(a, b, c, b, d, c); }
  for (const [r, fl] of [[0, 1], [st.length - 1, 0]]) { const o = p.length / 3, c = st[r].c; p.push(c.x, c.y, c.z); uv.push(0.5, 0.5); for (let k = 0; k < n; k++) { const a = r * m + k, b = a + 1; fl ? ix.push(o, b, a) : ix.push(o, a, b); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
  return crease(g);
}
// smooth normals, but hard edges stay hard
export function crease(g, cos = 0.72) {
  g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position, n = p.count, F = [], by = new Map(), a = V(), b = V(), c = V();
  const key = (i) => `${Math.round(p.getX(i) * 2e4)},${Math.round(p.getY(i) * 2e4)},${Math.round(p.getZ(i) * 2e4)}`;
  for (let i = 0; i < n; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2); const f = b.sub(a).cross(c.sub(a)).clone(); F.push(f); for (let j = 0; j < 3; j++) { const k = key(i + j); (by.get(k) || by.set(k, []).get(k)).push(i / 3); } }
  const U = F.map((f) => f.clone().normalize()), N = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const me = U[(i / 3) | 0], s = V(); for (const t of by.get(key(i))) if (U[t].dot(me) > cos) s.add(F[t]); s.normalize(); N[i * 3] = s.x; N[i * 3 + 1] = s.y; N[i * 3 + 2] = s.z; }
  g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); return g;
}
export const tube = (pts, r, seg, n) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, false, 'catmullrom', 0.4), seg, r, n, false);
export const ring = (r, t, n) => new THREE.TorusGeometry(r, t, 8, n).rotateX(Math.PI / 2); // axis y
export const bolt = (r, h) => { // hex socket cap screw, head up
  const s = new THREE.Shape(); s.absarc(0, 0, r, 0, TAU); const q = new THREE.Path(); for (let i = 0; i <= 6; i++) q[i ? 'lineTo' : 'moveTo'](Math.cos(i * TAU / 6) * r * 0.55, Math.sin(i * TAU / 6) * r * 0.55); s.holes.push(q);
  const g = new THREE.ExtrudeGeometry(s, { depth: h, bevelEnabled: true, bevelThickness: r * 0.14, bevelSize: r * 0.14, bevelSegments: 2, curveSegments: 14 }).rotateX(-Math.PI / 2);
  return mergeGeometries([clean(g), clean(new THREE.CylinderGeometry(r * 0.7, r * 0.7, h * 0.3, 6).translate(0, h * 0.15, 0))]);
};

const tex = new Map();
export function decal(text, col, italic = true, w = 1024, h = 192) {
  const k = [text, col, w, h].join(); if (tex.has(k)) return tex.get(k);
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle';
  let f = h * 0.92; const F = () => (g.font = `${italic ? 'italic ' : ''}900 ${f}px "Barlow Condensed","Arial Narrow",sans-serif`); F(); while (g.measureText(text).width > w * 0.94) { f *= 0.94; F(); } g.fillText(text, w / 2, h * 0.53);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; tex.set(k, t); return t;
}
export function weave() {
  if (tex.has('cf')) return tex.get('cf'); const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const on = (x + y) % 4 < 2, q = g.createLinearGradient(x * 16, y * 16, x * 16 + (on ? 16 : 0), y * 16 + (on ? 0 : 16)); q.addColorStop(0, on ? '#4a4f57' : '#16181b'); q.addColorStop(0.5, on ? '#5d636c' : '#22252a'); q.addColorStop(1, on ? '#3a3e45' : '#101214'); g.fillStyle = q; g.fillRect(x * 16, y * 16, 16, 16); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; tex.set('cf', t); return t;
}

export function buildScooter(D, { q = 1, gripDetail = (m) => m } = {}) {
  const N = (n) => Math.max(8, Math.round(n * q));
  const lum = (h) => { const c = new THREE.Color(h); return c.r * 0.3 + c.g * 0.6 + c.b * 0.1; }, ink = lum(D.deck) > 0.32 ? '#15151a' : '#f4f2ec';
  // anodised aluminium, chrome, raw steel, urethane, rubber
  const metal = (col, o = {}) => new THREE.MeshPhysicalMaterial({ color: col, metalness: 1, roughness: 0.3, clearcoat: 0.35, clearcoatRoughness: 0.3, ...o });
  const dk = lum(D.deck) < 0.03 ? { metalness: 0.6, roughness: 0.42 } : {}, bk = lum(D.bar) < 0.03 ? { metalness: 0.5, roughness: 0.36, clearcoat: 0.7 } : {};
  const M = {
    deck: metal(D.deck, D.chrome ? { roughness: 0.05, clearcoat: 0 } : { roughness: 0.33, ...dk }), bar: metal(D.bar, D.chrome ? { roughness: 0.05, clearcoat: 0 } : { roughness: 0.24, ...bk }),
    steel: metal(0xc9ced4, { roughness: 0.22, clearcoat: 0 }), black: metal(0x1c1d20, { metalness: 0.65, roughness: 0.38 }),
    core: metal(D.core ?? (lum(D.wheel) > 0.5 ? 0x202226 : 0xd5dade), { roughness: 0.2 }), tyre: new THREE.MeshPhysicalMaterial({ color: D.wheel, roughness: 0.38, clearcoat: 0.25, clearcoatRoughness: 0.5 }),
    rubber: new THREE.MeshStandardMaterial({ color: D.grip, roughness: 0.78 }), tape: gripDetail(new THREE.MeshStandardMaterial({ color: 0x232325, roughness: 0.96 })),
  };
  if (D.carbon) { const t = weave().clone(); t.repeat.set(14, 14); t.needsUpdate = true; Object.assign(M.deck, { map: t, metalness: 0.35, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.06 }); M.deck.color.set(0xffffff); }
  if (D.deckPat) { Object.assign(M.deck, { metalness: 0.15, roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.08 }); applyPattern(M.deck, D.deckPat); }
  const deck = {}, bar = {}, put = (o, m, ...g) => { (o[m] ??= []).push(...g.map(clean)); };

  // ---------------------------------------------------------------- deck
  const hw = 0.0585, yt = 0.1, yb = 0.07;
  { // extruded box section: flat top, chamfered sides with a groove, ribbed bottom
    const s = new THREE.Shape(), P = [[-hw, yt - 0.003], [-hw + 0.003, yt], [hw - 0.003, yt], [hw, yt - 0.003], [hw, yt - 0.009], [hw - 0.0022, yt - 0.0105], [hw - 0.0022, yt - 0.0135], [hw, yt - 0.015], [hw - 0.001, yb + 0.009], [hw - 0.011, yb], [0.022, yb], [0.02, yb + 0.002], [-0.02, yb + 0.002], [-0.022, yb], [-hw + 0.011, yb], [-hw + 0.001, yb + 0.009], [-hw, yt - 0.015], [-hw + 0.0022, yt - 0.0135], [-hw + 0.0022, yt - 0.0105], [-hw, yt - 0.009]];
    P.forEach(([x, y], i) => s[i ? 'lineTo' : 'moveTo'](x, y));
    const n = 60, L = 0.42, g = new THREE.ExtrudeGeometry(s, { depth: L, steps: Math.round(n * q), bevelEnabled: false }).translate(0, 0, -0.205); // shape faces +z
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { // rounded nose, rear corners, a breath of concave
      let x = p.getX(i), y = p.getY(i), z = p.getZ(i); const f = Math.max(0, (z - 0.15) / 0.065), nose = Math.sqrt(Math.max(0, 1 - f * f * 0.82)), r = Math.max(0, (-0.18 - z) / 0.025);
      x *= nose * (1 - 0.06 * r * r); if (f > 0 && y < yt - 0.004) y += f * f * 0.012; p.setXYZ(i, x, y, z);
    }
    put(deck, 'deck', crease(g, 0.85));
    if (D.deckPat || D.carbon) { const u = deck.deck[0].attributes.uv; const pp = deck.deck[0].attributes.position; for (let i = 0; i < u.count; i++) u.setXY(i, pp.getX(i) * 0.9 + pp.getY(i) * 0.9, pp.getZ(i) * 0.9); }
  }
  for (const s of [-1, 1]) { // dropouts either side of the rear wheel
    const g = new THREE.Shape(); g.moveTo(-0.19, yb + 0.001); g.lineTo(-0.19, yt - 0.004); g.lineTo(-0.235, yt - 0.008); g.quadraticCurveTo(-0.282, yt - 0.016, -0.282, RW + 0.002); g.quadraticCurveTo(-0.28, RW - 0.016, ZR, RW - 0.017); g.quadraticCurveTo(-0.225, RW - 0.012, -0.19, yb + 0.001);
    const e = new THREE.ExtrudeGeometry(g, { depth: 0.008, bevelEnabled: true, bevelSize: 0.0015, bevelThickness: 0.0015, bevelSegments: 2, curveSegments: N(12) }).rotateY(-Math.PI / 2).translate(s * 0.0265 + 0.004, 0, 0);
    put(deck, 'deck', e); put(deck, 'black', place(bolt(0.0085, 0.004), V(s * 0.032, RW, ZR), V(s, 0, 0)));
    put(deck, 'steel', place(new THREE.CylinderGeometry(0.011, 0.011, 0.0012, N(20)), V(s * 0.0322, RW, ZR), V(s, 0, 0)));
  }
  { // grip tape with rounded ends
    const s = new THREE.Shape(), w = hw - 0.0035, a = -0.2, b = 0.108, r = 0.014; s.moveTo(-w, a + r); s.lineTo(-w, b); s.quadraticCurveTo(-w * 0.55, b + 0.022, 0, b + 0.004); s.quadraticCurveTo(w * 0.55, b + 0.022, w, b); s.lineTo(w, a + r); s.quadraticCurveTo(w, a, w - r, a); s.lineTo(-w + r, a); s.quadraticCurveTo(-w, a, -w, a + r);
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.0013, bevelEnabled: false, curveSegments: 10 }); g.rotateX(Math.PI / 2); g.translate(0, yt + 0.0014, 0); put(deck, 'tape', g);
  }
  // forged neck flowing out of the deck into the headtube
  { const h0 = at(-0.034), S = []; for (let i = 0; i <= N(16); i++) { const t = i / N(16), k = t * t * (3 - 2 * t), z = 0.095 + t * (h0.z - 0.095 - 0.004), y = yt - 0.012 + Math.pow(t, 1.7) * (h0.y - yt + 0.012); S.push({ c: V(0, y, z), w: 0.05 - 0.024 * k, h: 0.008 + 0.016 * k, e: 3.4 - 1.2 * t }); } put(deck, 'deck', loft(S, N(30)));
    put(deck, 'deck', loft([0, 0.35, 0.7, 1].map((t) => ({ c: V(0, 0.083 + t * 0.03, 0.17 + t * 0.085), w: 0.034 - 0.012 * t, h: 0.014, e: 2.6 })), N(24))); }
  const ht = (y0, y1, r) => place(lathe([[0, y0], [r - 0.0015, y0], [r, y0 + 0.0015], [r, y0 + 0.012], [r - 0.0025, y0 + 0.015], [r - 0.0025, y1 - 0.015], [r, y1 - 0.012], [r, y1 - 0.0015], [r - 0.0015, y1], [0, y1]], N(36)), AXIS_P, AXIS);
  put(deck, 'deck', crease(ht(-0.058, 0.052, 0.0255), 0.8));
  put(deck, 'steel', place(ring(0.0255, 0.0011, N(36)), at(-0.0435), AXIS), place(ring(0.0255, 0.0011, N(36)), at(0.0375), AXIS));
  { // flex fender: spring steel blade over the wheel, two bolts on the deck
    const S = [], R = 0.0625; for (let i = 0; i <= N(18); i++) { const a = -0.42 + (i / N(18)) * 1.95; S.push({ c: V(0, RW + Math.cos(a) * R, ZR - Math.sin(a) * R), w: 0.0165 - 0.003 * Math.max(0, a - 1), h: 0.0011, e: 6 }); } S.unshift({ c: V(0, yt + 0.0025, -0.19), w: 0.0165, h: 0.0011, e: 6 }, { c: V(0, yt + 0.004, -0.212), w: 0.0165, h: 0.0011, e: 6 });
    put(deck, 'black', loft(S, 16)); for (const s of [-1, 1]) put(deck, 'steel', bolt(0.0042, 0.0028).translate(s * 0.009, yt + 0.0032, -0.192));
  }
  // ---------------------------------------------------------------- wheels: cast core with machined spokes, bearings, urethane
  const wheel = () => {
    const g = new THREE.Group(), o = {}, W = 0.012, ri = 0.0425;
    put(o, 'tyre', lathe([[ri, -W], [ri + 0.004, -W], [ri + 0.0095, -W + 0.0022], [ri + 0.0128, -W + 0.006], [RW, 0], [ri + 0.0128, W - 0.006], [ri + 0.0095, W - 0.0022], [ri + 0.004, W], [ri, W]].flatMap((p, i, a) => (i && i < a.length - 1 ? [[(a[i - 1][0] + p[0]) / 2, (a[i - 1][1] + p[1]) / 2], p] : [p])), N(56)));
    put(o, 'core', crease(lathe([[ri - 0.0065, -W + 0.001], [ri + 0.0005, -W + 0.0002], [ri + 0.0005, W - 0.0002], [ri - 0.0065, W - 0.001], [ri - 0.0075, 0], [ri - 0.0065, -W + 0.001]], N(56)), 0.8));
    put(o, 'core', crease(lathe([[0.007, -W - 0.0005], [0.0148, -W - 0.0005], [0.016, -W + 0.001], [0.0135, -0.004], [0.0135, 0.004], [0.016, W - 0.001], [0.0148, W + 0.0005], [0.007, W + 0.0005]], N(32)), 0.8));
    const st = D.wheelStyle ?? 'spoke', n = st === 'blade' ? 10 : st === 'tri' ? 3 : 6;
    if (st === 'hollow') { const s = new THREE.Shape(); s.absarc(0, 0, ri - 0.004, 0, TAU); const h = new THREE.Path(); h.absarc(0, 0, 0.012, 0, TAU, true); s.holes.push(h); for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, c = new THREE.Path(); c.absarc(Math.cos(a) * 0.0265, Math.sin(a) * 0.0265, 0.0072, 0, TAU, true); s.holes.push(c); } put(o, 'core', new THREE.ExtrudeGeometry(s, { depth: 0.011, bevelEnabled: true, bevelSize: 0.0008, bevelThickness: 0.0012, bevelSegments: 2, curveSegments: N(16) }).translate(0, 0, -0.0055).rotateX(Math.PI / 2)); }
    else for (let i = 0; i < n; i++) { const s = new THREE.Shape(), a = st === 'tri' ? 0.011 : st === 'blade' ? 0.0028 : 0.0068, b = st === 'tri' ? 0.0045 : st === 'blade' ? 0.0022 : 0.0042, m = st === 'blade' ? 0.006 : 0; s.moveTo(0.011, -a); s.quadraticCurveTo(0.026, -b + m, ri - 0.004, -a * 1.1); s.lineTo(ri - 0.004, a * 1.1); s.quadraticCurveTo(0.026, b + m, 0.011, a);
      put(o, 'core', new THREE.ExtrudeGeometry(s, { depth: 0.0125, bevelEnabled: true, bevelSize: 0.0009, bevelThickness: 0.0014, bevelSegments: 2, curveSegments: N(8) }).translate(0, 0, -0.00625).rotateX(Math.PI / 2).rotateY(i / n * TAU)); }
    for (const s of [-1, 1]) { put(o, 'black', new THREE.CylinderGeometry(0.0108, 0.0108, 0.001, N(28)).translate(0, s * (W + 0.0004), 0)); put(o, 'steel', ring(0.0112, 0.0007, N(28)).translate(0, s * (W + 0.0008), 0), new THREE.CylinderGeometry(0.0055, 0.0055, 0.004, N(16)).translate(0, s * (W + 0.002), 0)); }
    for (const [m, l] of Object.entries(o)) { const e = new THREE.Mesh(mergeGeometries(l).rotateZ(Math.PI / 2), M[m]); e.castShadow = e.receiveShadow = true; g.add(e); }
    return g;
  };
  // ---------------------------------------------------------------- fork
  const ax = V(0, RW, ZF), crown = at(-0.067);
  put(bar, 'black', place(ring(0.0235, 0.0028, N(36)), at(-0.0605), AXIS));
  put(bar, 'bar', loft([-0.034, -0.03, -0.018, 0, 0.018, 0.03, 0.034].map((x) => ({ c: V(x, crown.y - 0.004, crown.z + 0.001), w: 0.01, h: 0.01, e: 3 })).map((s) => ({ ...s, f: undefined })).map((s, i, a) => s), N(4)).scale(1, 1, 1)); bar.bar.pop();
  { const s = new THREE.Shape(); s.moveTo(-0.0335, -0.012); s.lineTo(-0.0335, 0.004); s.quadraticCurveTo(-0.031, 0.0125, -0.02, 0.013); s.lineTo(0.02, 0.013); s.quadraticCurveTo(0.031, 0.0125, 0.0335, 0.004); s.lineTo(0.0335, -0.012); s.lineTo(0.0205, -0.012); s.quadraticCurveTo(0, -0.004, -0.0205, -0.012); s.lineTo(-0.0335, -0.012);
    put(bar, 'bar', new THREE.ExtrudeGeometry(s, { depth: 0.034, bevelEnabled: true, bevelSize: 0.0025, bevelThickness: 0.0035, bevelSegments: 3, curveSegments: N(10) }).translate(0, crown.y - 0.012, crown.z - 0.016)); }
  for (const s of [-1, 1]) {
    put(bar, 'bar', loft([[0, 0.0065, 0.0165], [0.25, 0.006, 0.015], [0.6, 0.0052, 0.012], [0.85, 0.005, 0.0125], [1, 0.005, 0.011]].map(([t, w, h]) => ({ c: V(s * 0.027, crown.y - 0.014 + (ax.y - 0.006 - crown.y + 0.014) * t, crown.z + 0.001 + (ax.z - crown.z) * (t * t * 0.7 + t * 0.3)), w, h, e: 3.2 })), N(24)));
    put(bar, 'bar', place(crease(lathe([[0, -0.005], [0.0125, -0.005], [0.0135, -0.0035], [0.0135, 0.0035], [0.0125, 0.005], [0, 0.005]], N(28)), 0.8), V(s * 0.027, ax.y, ax.z), X));
    put(bar, 'steel', place(new THREE.CylinderGeometry(0.0105, 0.0105, 0.0012, N(20)), V(s * 0.0326, ax.y, ax.z), X)); put(bar, 'black', place(bolt(0.008, 0.004), V(s * 0.0332, ax.y, ax.z), V(s, 0, 0)));
  }
  // ---------------------------------------------------------------- headset, clamp, bars
  put(bar, 'black', place(crease(lathe([[0, 0.053], [0.024, 0.053], [0.0255, 0.055], [0.0235, 0.061], [0.019, 0.064], [0, 0.064]], N(36)), 0.8), AXIS_P, AXIS));
  { const a = 0.066, b = 0.15, r = 0.0265, g = crease(lathe([[0, a], [r - 0.002, a], [r, a + 0.002], [r, b - 0.002], [r - 0.002, b], [0, b]], N(40)), 0.8); put(bar, 'black', place(g, AXIS_P, AXIS));
    const fr = V(0, 0.13, 1).normalize(), nb = D.clamp === 'double' ? 2 : 4; // ears with bolts facing the rider
    const back = fr.clone().negate(), s0 = at((a + b) / 2).addScaledVector(back, r + 0.002); const ear = new THREE.BoxGeometry(0.024, b - a - 0.004, 0.012); put(bar, 'black', place(ear, s0, AXIS));
    for (let i = 0; i < nb; i++) { const h = a + 0.012 + i * (b - a - 0.024) / (nb - 1); put(bar, 'steel', place(bolt(0.0044, 0.003), at(h).addScaledVector(back, r + 0.003).add(V(0.0125, 0, 0)), X)); }
    put(bar, 'steel', place(new THREE.BoxGeometry(0.0016, b - a - 0.002, 0.0006), at((a + b) / 2).addScaledVector(back, r + 0.0084), AXIS)); }
  const top = at(BAR), rb = 0.0165, y = D.bars === 'Y', half = 0.27, sweep = (x) => V(x, top.y, top.z);
  put(bar, 'bar', place(new THREE.CylinderGeometry(rb, rb, half * 2, N(24), 1), top, X));
  if (y) { // Y bar: down tube splits into two arms
    const j = at(0.4); put(bar, 'bar', place(new THREE.CylinderGeometry(0.0172, 0.0172, 0.4 - 0.12, N(24)), at(0.26), AXIS));
    for (const s of [-1, 1]) { put(bar, 'bar', tube([at(0.385), j.clone().add(V(s * 0.012, 0.02, -0.002)), at(0.54).add(V(s * 0.09, 0, 0)), top.clone().add(V(s * 0.168, -0.004, 0))], 0.0138, N(28), N(18))); put(bar, 'bar', place(ring(0.0148, 0.0026, N(24)), top.clone().add(V(s * 0.16, -0.0165, 0.0)), V(s * 0.5, 0.85, 0).normalize())); }
    put(bar, 'bar', place(ring(0.0176, 0.0022, N(28)), at(0.392), AXIS));
  } else {
    put(bar, 'bar', place(new THREE.CylinderGeometry(0.0168, 0.0172, BAR - 0.12, N(24)), at((BAR + 0.12) / 2), AXIS), place(ring(0.0172, 0.0026, N(28)), at(BAR - 0.0155), AXIS));
    for (const s of [-1, 1]) { const w = new THREE.Shape(); w.moveTo(0, 0); w.quadraticCurveTo(0.012, 0.045, 0.062, 0.058); w.lineTo(0, 0.058); w.lineTo(0, 0); // gusset plates
      const g = new THREE.ExtrudeGeometry(w, { depth: 0.004, bevelEnabled: true, bevelSize: 0.0008, bevelThickness: 0.0008, bevelSegments: 1, curveSegments: N(12) }).translate(0.013, -0.068, -0.002); if (s < 0) g.rotateY(Math.PI); put(bar, 'bar', place(g, top.clone().addScaledVector(AXIS, -0.004), AXIS)); }
  }
  for (const s of [-1, 1]) { // grip: flange, ribs, bar end
    const L = 0.142, x0 = half - L, P = [[rb, 0], [0.0285, 0], [0.0295, 0.0015], [0.0285, 0.0032], [0.0205, 0.0042]], n = N(20); for (let i = 0; i < n; i++) { const a = 0.007 + i / n * (L - 0.013), d = (L - 0.013) / n; P.push([0.0186, a], [0.0203, a + d * 0.25], [0.0203, a + d * 0.6], [0.0186, a + d * 0.85]); } P.push([0.0205, L - 0.005], [0.0215, L - 0.003], [0.0215, L]);
    put(bar, 'rubber', place(crease(lathe(P, N(30)), 0.75), sweep(s * x0), V(s, 0, 0)));
    put(bar, 'steel', place(crease(lathe([[0, 0.006], [0.013, 0.006], [0.0195, 0.004], [0.0205, 0.0015], [0.0205, 0], [0, 0]], N(30)), 0.8), sweep(s * half), V(s, 0, 0)));
  }
  if (D.pegs) for (const [o, z] of [[deck, ZR], [bar, ZF]]) put(o, 'steel', place(crease(lathe([[0, 0], [0.013, 0], [0.0135, 0.001], [0.0135, 0.05], [0.0125, 0.052], [0.008, 0.052], [0.008, 0.04], [0, 0.04]], N(28)), 0.8), V(-0.036, RW, z), V(-1, 0, 0)));

  const out = { deck: [], bar: [], top };
  for (const [src, dst] of [[deck, out.deck], [bar, out.bar]]) for (const [m, l] of Object.entries(src)) { const e = new THREE.Mesh(mergeGeometries(l), M[m]); e.castShadow = e.receiveShadow = true; dst.push(e); }
  // ---------------------------------------------------------------- prints: deck sides, underside, tape, bar
  const stick = (dst, text, col, w, h, fix) => { const m = new THREE.MeshStandardMaterial({ map: decal(text, col), transparent: true, roughness: 0.45, metalness: 0.1, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false }), g = new THREE.PlaneGeometry(w, h); fix(g); const e = new THREE.Mesh(g, m); e.receiveShadow = true; e.userData.noAO = true; dst.push(e); };
  if (D.brandName) { const t = D.brandName.toUpperCase();
    for (const s of [-1, 1]) stick(out.deck, t, ink, 0.09, 0.0135, (g) => g.rotateY(s * Math.PI / 2).translate(s * (hw + 0.0003), 0.0815, -0.03));
    stick(out.deck, t, 'rgba(235,232,225,.92)', 0.2, 0.0375, (g) => g.rotateX(-Math.PI / 2).rotateY(Math.PI / 2).translate(0, yt + 0.0019, -0.05));
    stick(out.deck, t, ink, 0.3, 0.056, (g) => g.rotateX(Math.PI / 2).rotateY(Math.PI / 2).translate(0, yb - 0.0004, -0.01)); }
  out.rear = wheel(); out.rear.position.set(0, RW, ZR); out.front = wheel(); out.front.position.copy(ax);
  return out;
}
