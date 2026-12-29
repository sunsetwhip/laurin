// Downhill helmet: one shell with a tail at the back, grooves and deep vents, black lining, a visor that reaches back to the temples, goggles with a printed strap.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SH, getDetail, once, sculpt } from './body.js';
import { patternColor } from './patterns.js';
const { ell, smax, smin } = SH, cl = (x) => (x < 0 ? 0 : x > 1 ? 1 : x), mix = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); }, sq = (v) => v * v;
// rounded slot in a plane: half length, half width
const slot = (u, v, l, w) => { const a = Math.max(0, Math.abs(u) - l + w); return Math.sqrt(a * a + v * v) - w; };

// the edge where the upper shell overhangs the lower one: lowest over the ears, rising to the tail
const LIP = (z) => -0.03 + 0.022 * ss(0, -0.13, z);
const band = (ax, z) => { const A = 0.0985, B = 0.152, p = ax / A, q = (z + 0.004) / B, a = p / A, b = q / B, k = Math.sqrt(p * p + q * q); return k * (k - 1) / Math.max(Math.sqrt(a * a + b * b), 1e-6); }; // distance to the middle line of the chin bar, seen from above
/** the outside, before anything is cut into it */
export function outside(ax, y, z) {
  const b = smin(ell(ax, y, z, 0, 0.036, -0.018, 0.112, 0.119, 0.139), ell(ax, y, z, 0, -0.048, -0.02, 0.101, 0.08, 0.111), 0.035);
  let up = smin(ell(ax, y, z, 0, 0.036, -0.02, 0.1175, 0.123, 0.146), ell(ax, y, z, 0, 0.002, -0.11, 0.07, 0.026, 0.061), 0.03);
  if (y > -0.04 && up < 0.02) { up += 0.0042 * Math.exp(-sq((y - 0.056 - 0.34 * (z + 0.05)) / 0.0062)) * ss(0.045, -0.02, z) * ss(0.03, 0.06, ax); if (y > 0.05) up += 0.0042 * Math.exp(-sq((ax - 0.04 - 0.05 * Math.max(0, -z - 0.02)) / 0.0085)) * ss(0.095, 0.07, Math.abs(z + 0.02)); } // a line along the side, two grooves over the top
  let d = Math.min(b, smax(up, LIP(z) - y, 0.007)); if (z < -0.075 || y > 0.03) return d;
  // chin bar: a band along an ellipse, with a crease along its middle, falling towards the front and running out into the shell behind the ears
  const r = band(ax, z), f = cl(z / 0.15), top = mix(-0.014, -0.045, Math.pow(f, 0.7)) - 0.045 * ss(0.01, -0.07, z), bot = mix(-0.108, -0.097, f) + 0.02 * ss(0, -0.07, z), mid = (top + bot) / 2, out = ss(-0.07, 0.035, z);
  const side = Math.max(r + 0.012 * (1 - out) - (0.0105 + 0.0065 * (1 - Math.abs(y - mid + 0.004) / 0.032)) * out, -r - 0.0125), bar = smax(smax(side, y - top, 0.007), bot - y, 0.007);
  return smin(d, Math.max(bar, -z - 0.07), 0.016);
}
const top = (z) => 0.04 + 0.05 * Math.max(0, -z - 0.02);
/** distance to the nearest vent: three in each groove, exhausts, mouth, a long slot on either side of it, two at the neck. The same in GLSL below */
function vent(ax, y, z) {
  if (y > 0.03) { const u = ax - top(z), v = Math.min(slot(z - 0.05, u, 0.016, 0.0078), slot(z - 0.004, u, 0.022, 0.0078), slot(z + 0.062, u, 0.022, 0.0078)); return z < -0.06 ? Math.min(v, slot(ax - 0.036, y - 0.08 - 0.3 * (ax - 0.036), 0.02, 0.0075)) : v; }
  if (z > 0.02) { const a = Math.atan2(ax, z + 0.02), v = slot((a - 0.62) * 0.125, y + 0.071 + 0.012 * a, 0.029, 0.0068); return z > 0.09 ? Math.min(v, slot(ax, y + 0.0715, 0.029, 0.0095)) : v; }
  return z < -0.05 ? slot(ax - 0.03, y + 0.052 + 0.15 * (ax - 0.03), 0.016, 0.006) : 9;
}
const VENT = `float hSlot(vec2 p, float l, float w) { p.x = max(0.0, abs(p.x) - l + w); return length(p) - w; }
float hVent(vec3 p) { float ax = abs(p.x), v = 1.0;
  if (p.y > 0.03) { float u = ax - 0.04 - 0.05 * max(0.0, -p.z - 0.02); v = min(hSlot(vec2(p.z - 0.05, u), 0.016, 0.0078), min(hSlot(vec2(p.z - 0.004, u), 0.022, 0.0078), hSlot(vec2(p.z + 0.062, u), 0.022, 0.0078))); if (p.z < -0.06) v = min(v, hSlot(vec2(ax - 0.036, p.y - 0.08 - 0.3 * (ax - 0.036)), 0.02, 0.0075)); }
  else if (p.z > 0.02) { float a = atan(ax, p.z + 0.02); v = hSlot(vec2((a - 0.62) * 0.125, p.y + 0.071 + 0.012 * a), 0.029, 0.0068); if (p.z > 0.09) v = min(v, hSlot(vec2(ax, p.y + 0.0715), 0.029, 0.0095)); }
  else if (p.z < -0.05) v = hSlot(vec2(ax - 0.03, p.y + 0.052 + 0.15 * (ax - 0.03)), 0.016, 0.006);
  return v; }
float hBand(vec3 p) { vec2 e = vec2(0.0985, 0.152), q = vec2(abs(p.x), p.z + 0.004) / e; float k = length(q); return k * (k - 1.0) / max(length(q / e), 1e-6) + 0.0065 + 2.5 * (max(0.0, 0.032 - p.z) + max(0.0, p.y + 0.034)); }`; // the inside of the chin bar
const whole = (x, y, z, vents) => {
  const ax = Math.abs(x), o = outside(ax, y, z); let d = o;
  if (d > 0.012) return d;
  if (z < 0.05) d = smax(d, -0.106 - y - 0.05 * z, 0.01);
  if (z > -0.03) { // eye port and room for the face
    const port = smax(smax(y - 0.068 + 1.7 * ax * ax, -0.036 - 0.1 * ax - y, 0.018), 0.026 + 0.45 * Math.max(0, y - 0.015) - z, 0.02);
    const face = smax(smin(ell(ax, y, z, 0, 0.002, 0.012, 0.087, 0.112, 0.112), ell(ax, y, z, 0, -0.082, 0.058, 0.06, 0.072, 0.082), 0.02), -0.012 - z, 0.012);
    d = smax(d, -port, 0.007); d = smax(d, -face, 0.004);
  }
  return vents ? Math.max(d, -Math.max(vent(ax, y, z) + 0.0022, (y < -0.03 && z > 0.02 ? -0.0065 : -0.014) - o)) : d; // a little narrower than drawn: the painted edge lies on the smooth shell
};
const shell = (x, y, z) => whole(x, y, z, true), plain = (x, y, z) => whole(x, y, z, false); // the light falls on the shell as if it had no vents, so their edges stay clean
const RIM = 0.005; // paint wraps this far around every edge; deeper than that is lining
export const helmet = () => once('fullface', () => {
  const g = sculpt(shell, [-0.132, -0.125, -0.186, 0.132, 0.172, 0.176], 0.0048, true, plain), p = g.attributes.position, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) uv[i * 2] = outside(Math.abs(p.getX(i)), p.getY(i), p.getZ(i)) + RIM;
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g;
});

// ---------------------------------------------------------------- skate helmet: a round shell, lower at the back, with oval vents
const SC = [0, 0.028, -0.014], SR = [0.1145, 0.12, 0.131];
const OVAL = [[0.3, 0.78, 0.55, 1], [0.31, 0.95, -0.03, 1], [0.3, 0.77, -0.56, 1], [0.71, 0.6, 0.36, 1], [0.76, 0.6, -0.25, 1], [0.3, 0.36, -0.88, 0], [0.24, 0.36, 0.9, 0]].map(([x, y, z, along]) => { // direction, long axis, the axis across it
  const v = new THREE.Vector3(x, y, z).normalize(), a = along ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0); a.addScaledVector(v, -a.dot(v)).normalize(); return { v, a, b: v.clone().cross(a) }; });
const oval = (ax, y, z) => { let px = ax / SR[0], py = (y - SC[1]) / SR[1], pz = (z - SC[2]) / SR[2]; const q = 1 / (Math.sqrt(px * px + py * py + pz * pz) || 1); px *= q; py *= q; pz *= q; let m = 9; for (const { v, a, b } of OVAL) { const x = px - v.x, Y = py - v.y, Z = pz - v.z; if (px * v.x + py * v.y + pz * v.z > 0.8) m = Math.min(m, slot(x * a.x + Y * a.y + Z * a.z, x * b.x + Y * b.y + Z * b.z, 0.155, 0.082) * 0.12); } return m; };
const g3 = (v) => `vec3(${v.x.toFixed(4)}, ${v.y.toFixed(4)}, ${v.z.toFixed(4)})`;
const OVALS = `float hSlot(vec2 p, float l, float w) { p.x = max(0.0, abs(p.x) - l + w); return length(p) - w; }
float hVent(vec3 p) { vec3 d = normalize((vec3(abs(p.x), p.yz) - vec3(${SC.map((v) => v.toFixed(4))})) / vec3(${SR.map((v) => v.toFixed(4))})), e; float m = 1.0;
  ${OVAL.map(({ v, a, b }) => `e = d - ${g3(v)}; if (dot(d, ${g3(v)}) > 0.8) m = min(m, hSlot(vec2(dot(e, ${g3(a)}), dot(e, ${g3(b)})), 0.155, 0.082) * 0.12);`).join('\n  ')}
  return m; }
float hBand(vec3 p) { float e = (p.z + 0.012) / 0.035; return p.y - mix(-0.05, 0.036, smoothstep(-0.09, 0.1, p.z)) + 0.016 * exp(-e * e) - 0.0065; }`; // black rubber along the edge
const rim = (z) => mix(-0.05, 0.036, ss(-0.09, 0.1, z)) - 0.016 * Math.exp(-sq((z + 0.012) / 0.035)); // over the brows, round the ears, down the neck
const dome = (ax, y, z) => ell(ax, y, z, SC[0], SC[1], SC[2], SR[0], SR[1], SR[2]);
const round = (vents) => (x, y, z) => { const ax = Math.abs(x), o = dome(ax, y, z); if (o > 0.012) return o; const d = smax(o, rim(z) - y, 0.006); return vents ? Math.max(d, -Math.max(oval(ax, y, z) + 0.0036, -0.013 - o)) : d; };
export const skate = () => once('skate', () => { const g = sculpt(round(true), [-0.13, -0.075, -0.162, 0.13, 0.162, 0.134], 0.0052, true, round(false)), p = g.attributes.position, uv = new Float32Array(p.count * 2); for (let i = 0; i < p.count; i++) uv[i * 2] = dome(Math.abs(p.getX(i)), p.getY(i), p.getZ(i)) + RIM; g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); return g; });

// ---------------------------------------------------------------- printed words
const INK = new Map();
function words(key, w, h, draw) { let t = INK.get(key); if (!t) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.userData.keep = true; INK.set(key, t); } return t; }
const lum = (h) => { const c = new THREE.Color(h); return c.r * 0.3 + c.g * 0.6 + c.b * 0.1; };
/** paint outside, black foam inside, decided per pixel from the depth below the outer face; the maker's name low on either side */
export function lined(m, O, fit = [1, 1, 1, 0, 0, 0], small) { // fit: how the shell was scaled and moved onto the head
  const pc = m.onBeforeCompile, ck = m.customProgramCacheKey(), at = O.headPat ? patternColor(O.headPat, small ? 0.03 : 0.1, small ? -0.015 : -0.06, small ? -0.13 : -0.05) : O.headColor, ink = new THREE.Color(lum(at) > 0.12 ? 0x15161a : 0xe6e3dc);
  const tx = words('side', 512, 128, (c) => { c.fillStyle = '#fff'; c.font = 'italic 900 118px "Barlow Condensed","Arial Narrow",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.setTransform(496 / c.measureText('KANTENWERK').width, 0, 0, 1, 256, 68); c.fillText('KANTENWERK', 0, 0); });
  m.onBeforeCompile = (s, r) => { pc?.call(m, s, r); s.uniforms.uSide = { value: tx }; s.uniforms.uInk = { value: ink };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vDeep, vPart; varying vec3 vHm;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvDeep = uv.x; vPart = uv.y; vHm = (position - vec3(' + fit.slice(3).map((v) => v.toFixed(4)) + ')) / vec3(' + fit.slice(0, 3).map((v) => v.toFixed(4)) + ');');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vDeep; varying vec3 vHm; uniform sampler2D uSide; uniform vec3 uInk; float gFoam; varying float vPart;\n' + (small ? OVALS : VENT))
      .replace('#include <color_fragment>', `#include <color_fragment>
      { ${small ? 'vec2 q = vec2(0.5 - vHm.x / 0.074, (vHm.y + 0.016) / 0.0185 + 0.5); float at = step(vHm.z, -0.05);' : 'vec2 q = vec2(-0.052 - vHm.z, vHm.y + 0.066) / vec2(0.092, 0.023) + 0.5; q.x = vHm.x > 0.0 ? q.x : 1.0 - q.x; float at = step(0.05, abs(vHm.x));'} float a = texture2D(uSide, q).a * step(abs(q.x - 0.5), 0.5) * step(abs(q.y - 0.5), 0.5) * at; diffuseColor.rgb = mix(diffuseColor.rgb, uInk, a);
        float w = fwidth(vDeep) * 0.7 + 1e-6; gFoam = 1.0 - smoothstep(-w, w, vDeep); if (vPart < 0.5) { float v = hVent(vHm); v = min(min(v, max(v - 0.005, vDeep - 0.0038)), hBand(vHm)); float e = min(fwidth(v), 0.004) * 0.7 + 1e-6; gFoam = max(gFoam, 1.0 - smoothstep(-e, e, v)); } diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.0105, 0.011, 0.012), gFoam); }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.95, gFoam);').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor *= 1.0 - gFoam;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= 1.0 - gFoam;'); };
  m.customProgramCacheKey = () => ck + '|lined' + fit + !!small; return m;
}

// ---------------------------------------------------------------- visor: a bent sheet between a curve that follows the shell from temple to temple and the front edge
const LEN = 0.19, HALF = 0.16; // of the flat sheet
let seat = null; const rear = (a) => { // radius of the shell along the line from temple to temple, at angle a from the top
  if (!seat) { seat = new Float32Array(33); for (let i = 0; i < 33; i++) { const t = i / 32 * 1.6, s = Math.sin(t), c = Math.cos(t); let lo = 0.03, hi = 0.2; for (let n = 0; n < 18; n++) { const r = (lo + hi) / 2; if (outside(s * r, 0.05 + c * r, 0.03 + 0.03 * c) < 0) lo = r; else hi = r; } seat[i] = lo; } }
  const t = Math.min(31.999, Math.abs(a) / 1.6 * 32), i = Math.floor(t); return mix(seat[i], seat[i + 1], t - i) + 0.0042; };
function sheet(u, v) { // u: across, -1..1; v: 0 at the shell, 1 at the front
  const a = u * 1.52, b = u * 0.95, s = Math.sin(a), c = Math.cos(a), S = Math.sin(b) / Math.sin(0.95), C = Math.cos(b), R = rear(a), x = mix(R * s, 0.098 * S, v), y = mix(0.05 + R * c, 0.124 + 0.052 * (C - 0.58) / 0.42, v) + 0.01 * 4 * v * (1 - v), z = mix(0.03 + 0.03 * c, 0.19 + 0.04 * (C - 0.58) / 0.42, v);
  return [x, y + 0.0055 * (1 - ss(0.016, 0.025, Math.abs(x))) * ss(0, 0.12, v), z];
}
export const visor = () => once('visor2', () => {
  const T = 0.0021, side = (v) => HALF * mix(1, 0.72, ss(0.06, 0.42, v / LEN)); // concave towards the front
  const g = sculpt((u, w, v) => { const au = Math.abs(u); let e = Math.max((au - side(v)) * 0.8, -v + 0.004, v - LEN + 0.004); { const a = Math.max(0, au - side(v) + 0.03), b = Math.max(0, v - LEN + 0.034); e = Math.max(e, Math.sqrt(a * a + b * b) - 0.03); } e = Math.max(e, -slot(v - 0.098, au - 0.056 - 0.05 * (v - 0.098), 0.036, 0.0085)); return Math.max(Math.abs(w) - T, e); }, [-HALF - 0.012, -0.0072, -0.01, HALF + 0.012, 0.0072, LEN + 0.01], [0.0046, 0.00165, 0.0046], true);
  const p = g.attributes.position, uv = new Float32Array(p.count * 2), e = 1e-3;
  for (let i = 0; i < p.count; i++) { const u = p.getX(i) / HALF, w = p.getY(i), v = p.getZ(i) / LEN, a = sheet(u, v), b = sheet(u + e, v), c = sheet(u, v + e), ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2]; let nx = vy * uz - vz * uy, ny = vz * ux - vx * uz, nz = vx * uy - vy * ux; const q = w / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1); p.setXYZ(i, a[0] + nx * q, a[1] + ny * q, a[2] + nz * q); uv[i * 2] = w + T * 0.9; uv[i * 2 + 1] = 1; const f = (w < 0 ? -1 : 1) * (q ? q / w : 0); g.attributes.normal.setXYZ(i, nx * f, ny * f, nz * f); }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  // screws at the temples
  const bolts = [-1, 1].map((s) => { const b = new THREE.CylinderGeometry(0.0062, 0.0068, 0.004, 14).rotateZ(Math.PI / 2), [x, y, z] = sheet(s * 0.93, 0.07); b.rotateY(s * 0.25).translate(x + s * 0.0025, y, z); b.attributes.uv.array.fill(-1).forEach((_, i, a) => { if (i & 1) a[i] = 1; }); return b; });
  return mergeGeometries([g, ...bolts]);
});

// ---------------------------------------------------------------- goggles
const ring = (u, yy, nose, w, h) => { const p = Math.max(0, u - w + 0.026), k = Math.max(0, (yy > 0 ? yy : -yy + nose) - h + 0.024); return Math.sqrt(p * p + k * k) - 0.025; }, dent = (ax) => 0.016 * Math.exp(-sq(ax / 0.018));
const frame = (x, y, z) => { const ax = Math.abs(x), r = Math.sqrt(ax * ax + sq(z + 0.03)), u = Math.atan2(ax, Math.max(1e-3, z + 0.03)) * 0.13, n = dent(ax); return smax(smax(ring(u, y - 0.017, n, 0.092, 0.041), -ring(u, y - 0.017, n, 0.0815, 0.03), 0.004), Math.abs(r - 0.131) - 0.0125, 0.009); };
const lens = () => once('goL2', () => { // its rim sits inside the frame
  const N = 48, M = 7, P = [], U = [], K = [], I = []; for (let j = 0; j <= M; j++) for (let i = 0; i < N; i++) { const a = i / N * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); let lo = 0, hi = 0.12; for (let n = 0; n < 18; n++) { const r = (lo + hi) / 2; if (ring(Math.abs(c * r), s * r, dent(Math.sin(Math.abs(c * r) / 0.13) * 0.134), 0.0865, 0.0352) < 0) lo = r; else hi = r; }
    const r = lo * j / M, t = c * r / 0.13; P.push(Math.sin(t) * 0.1345, 0.017 + s * r, -0.03 + Math.cos(t) * 0.1345); U.push(0.5, 0.5); { const k = cl(0.5 + s * r / 0.07); K.push(1, mix(1.05, 0.5, k * k), mix(0.8, 0.55, k)); } if (j) { const q = (j - 1) * N, e = (i + 1) % N; I.push(q + i, q + N + i, q + e, q + e, q + N + i, q + N + e); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); g.setIndex(I); g.computeVertexNormals(); for (let i = 0; i < P.length; i += 3) { const x = P[i], z = P[i + 2] + 0.03, l = Math.hypot(x, z); g.attributes.normal.setXYZ(i / 3, x / l, 0, z / l); } return g;
});
const strap = () => once('goS2', () => { // lies on the shell, reaches over the port to the frame
  const N = getDetail() > 1.3 ? 44 : 72, A0 = 0.93, P = [], U = [], I = [], rows = [[-1, 0], [-1, 1], [-0.33, 1], [0.33, 1], [1, 1], [1, 0]]; let len = 0, last = null;
  for (let i = 0; i <= N; i++) { const a = A0 + (i / N) * (Math.PI * 2 - 2 * A0), s = Math.sin(a), c = Math.cos(a), back = ss(0.35, -1, c), mid = 0.017 + 0.02 * back, half = mix(0.0195, 0.0175, back);
    rows.forEach(([v, o], k) => { const y = mid + v * half; let lo = 0.04, hi = 0.2; for (let n = 0; n < 16; n++) { const r = (lo + hi) / 2; if (outside(Math.abs(s * r), y, -0.016 + c * r) < 0) lo = r; else hi = r; }
      // a straight line from the edge of the port to the frame
      const E = 1.13, ends = (q) => { const S = Math.sin(q), C = Math.cos(q); let l = 0.04, h = 0.2; for (let n = 0; n < 16; n++) { const r = (l + h) / 2; if (outside(Math.abs(S * r), y, -0.016 + C * r) < 0) l = r; else h = r; } return [S * l, -0.016 + C * l]; }; let x = s * lo, z = -0.016 + c * lo; const w = Math.min(a, Math.PI * 2 - a); if (w < E) { const [ex, ez] = ends(E), t = (E - w) / (E - A0), sg = s > 0 ? 1 : -1; x = sg * mix(ex, 0.0855, t); z = mix(ez, 0.0665, t); }
      const l = Math.sqrt(x * x + sq(z + 0.016)), g = o ? 0.0024 : -0.001; P.push(x + x / l * g, y, z + (z + 0.016) / l * g); if (k === 2) { if (last) len += Math.hypot(x - last[0], z - last[1]); last = [x, z]; } U.push(0, o ? (v + 1) / 2 : v < 0 ? 0 : 1); });
    for (let k = 0; k < 6; k++) U[(i * 6 + k) * 2] = len; if (i) for (let k = 0; k < 5; k++) { const q = i * 6 + k; I.push(q - 6, q - 5, q, q, q - 5, q + 1); } }
  for (let i = 0; i < U.length; i += 2) U[i] = U[i] / len; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); return g;
});
export function buildGoggles(O) {
  const G = new THREE.Group(), fr = new THREE.MeshPhysicalMaterial({ color: O.frame ?? 0x17171a, roughness: 0.45, clearcoat: 0.4 }), dark = !O.glass || (O.glass & 0xff) < 40, le = new THREE.MeshPhysicalMaterial({ vertexColors: true, color: dark ? 0xffa54a : O.glass, metalness: 1, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.02 });
  const hot = O.headPat ? O.headPat.c.reduce((a, b) => { const s = (h) => { const c = new THREE.Color(h); return Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b); }; return s(b) > s(a) ? b : a; }) : 0xd8421a, css = '#' + new THREE.Color(hot).getHexString();
  const st = new THREE.MeshStandardMaterial({ roughness: 0.9, side: 2, map: words('strap' + css, 2048, 128, (c) => { c.fillStyle = '#17181b'; c.fillRect(0, 0, 2048, 128); c.fillStyle = css; c.fillRect(0, 9, 2048, 9); c.fillRect(0, 110, 2048, 9); c.font = 'italic 900 78px "Barlow Condensed","Arial Narrow",sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; const k = 300 / c.measureText('KANTENWERK').width; for (let i = 0; i < 5; i++) { c.setTransform(k, 0, 0, 1, 1024 + (i - 2) * 400, 67); c.fillStyle = i === 2 ? css : '#e9e6df'; c.fillText('KANTENWERK', 0, 0); c.setTransform(1, 0, 0, 1, 1024 + (i - 1.5) * 400, 64); c.fillStyle = css; c.fillRect(-9, -9, 18, 18); } }) });
  G.add(new THREE.Mesh(once('goF2', () => sculpt(frame, [-0.12, -0.045, 0.0, 0.12, 0.078, 0.125], 0.0034)), fr), new THREE.Mesh(lens(), le), new THREE.Mesh(strap(), st));
  G.children.forEach((m) => { m.geometry.userData.shared = true; }); return G;
}
