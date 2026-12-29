// The rider's head, arms, hands and legs: scanned skin on an anatomical model (see human.js), plus hair, eyes, brows and lashes.
import * as THREE from 'three';
import { HUMAN, HAND } from './human.js';
import { image as load } from './tex.js';
const image = (f, s, r) => { const t = load(f, s, r); t.userData.keep = true; return t; };

const bytes = (s) => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u; };
const u16 = (s) => new Uint16Array(bytes(s).buffer), cache = new Map();
const fit = (s, [lo, hi], n) => { const q = u16(s), o = new Float32Array(q.length), k = (hi - lo) / 65535; for (let i = 0; i < q.length; i++) o[i] = lo + q[i] * k; return new THREE.BufferAttribute(o, n); };
// kind: '' european, 'a' african, 'b' asian face shape
export function part(name, kind = '') {
  const e = HUMAN[name], key = name + (kind && e['p' + kind] ? kind : ''); if (cache.has(key)) return cache.get(key);
  const g = new THREE.BufferGeometry(), k = kind && e['p' + kind] ? kind : '';
  g.setAttribute('position', fit(e['p' + k], e.r, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(bytes(e['n' + k]).buffer), 3, true));
  const uv = u16(e.u); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2, true)); g.setIndex(new THREE.BufferAttribute(u16(e.t), 1));
  if (e.si) { g.setAttribute('skinIndex', new THREE.BufferAttribute(bytes(e.si), 4)); // the weights of a point have to add up to exactly 1: 780 m down the track every thousandth missing pulls it away by 78 cm
    const b = bytes(e.sw), w = new Float32Array(b.length); for (let i = 0; i < b.length; i += 4) { const t = b[i] + b[i + 1] + b[i + 2] + b[i + 3] || 1; for (let k = 0; k < 4; k++) w[i + k] = b[i + k] / t; } g.setAttribute('skinWeight', new THREE.BufferAttribute(w, 4)); }
  if (e.m) { g.morphTargetsRelative = true; g.morphAttributes.position = e.m.map((m) => { const q = new Int16Array(bytes(m).buffer), o = new Float32Array(q.length); for (let i = 0; i < q.length; i++) o[i] = q[i] / 32767 * e.mr; return new THREE.BufferAttribute(o, 3); }); }
  cache.set(key, g); return g;
}
// arms and legs get thinner where cloth covers them, so that a bent knee or elbow does not push through it. a: point on the limb, d: its direction, zones of [from, to, share]
export function tuck(name, a, d, ...zones) {
  const key = name + 'tuck'; if (cache.has(key)) return cache.get(key); const g = part(name).clone(), p = g.attributes.position; for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) - a[0], y = p.getY(i) - a[1], z = p.getZ(i) - a[2], s = x * d[0] + y * d[1] + z * d[2]; let f = 1; for (const [s0, s1, k] of zones) { const t = Math.max(0, Math.min(1, (s - s0) / (s1 - s0))); f *= 1 - k * t * t * (3 - 2 * t); } p.setXYZ(i, a[0] + d[0] * s + (x - d[0] * s) * f, a[1] + d[1] * s + (y - d[1] * s) * f, a[2] + d[2] * s + (z - d[2] * s) * f); }
  if (name.startsWith('leg')) { const cx = Math.sign(a[0]) * 0.0985; for (let i = 0; i < p.count; i++) { const y = p.getY(i), t = Math.max(0, Math.min(1, (0.192 - y) / 0.03)), f = 1 - 0.13 * t; p.setXYZ(i, cx + (p.getX(i) - cx) * f, y, -0.018 + (p.getZ(i) + 0.018) * f); } }
  cache.set(key, g); return g;
}
// a sock knitted round the leg itself: cut the leg at many heights, go out from its middle in all directions and lay the cloth on top, with a ribbed cuff and a rim that folds inwards. low: a short, tight one that stays under long trousers
export function sock(n, low = false) {
  const key = 'sock' + n + low; if (cache.has(key)) return cache.get(key); const g = part('leg' + n), P = g.attributes.position, I = g.index.array, M = 30, pos = [], ix = [], R = [[0.03, 0, 0.45], [0.04, 0.001, 0.8], [0.052, 0.002, 0.96], [0.061, 0.0026, 1]];
  const cut = (y) => { const l = []; let x0 = 9, x1 = -9, z0 = 9, z1 = -9; for (let i = 0; i < I.length; i += 3) { const q = []; for (let k = 0; k < 3; k++) { const a = I[i + k], b = I[i + (k + 1) % 3], ya = P.getY(a) - y, yb = P.getY(b) - y; if (ya * yb < 0) { const t = ya / (ya - yb); q.push([P.getX(a) + (P.getX(b) - P.getX(a)) * t, P.getZ(a) + (P.getZ(b) - P.getZ(a)) * t]); } } if (q.length === 2) { l.push(q); for (const [x, z] of q) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } } }
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, r = []; for (let j = 0; j < M; j++) { const a = j / M * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); let m = 0; for (const [p, q] of l) { const px = p[0] - cx, pz = p[1] - cz, dx = q[0] - p[0], dz = q[1] - p[1], det = c * dz - s * dx; if (Math.abs(det) < 1e-9) continue; const t = (px * dz - pz * dx) / det, u = (px * s - pz * c) / det; if (t > 0 && u >= -0.01 && u <= 1.01) m = Math.max(m, t); } r.push(m || 0.03); } return [cx, cz, r.map((v, j) => (r[(j + M - 1) % M] + 2 * v + r[(j + 1) % M]) / 4)]; };
  for (let i = 0; i <= 22; i++) { const y = 0.069 + 0.129 * i / 22; if (low) { if (i % 2 === 0) R.push([0.069 + 0.056 * i / 22, 0.0026 - 0.0075 * i / 22]); continue; } const c = Math.max(0, Math.min(1, (y - 0.146) / 0.006)), f = Math.exp(-(((y - 0.128) / 0.007) ** 2)) + 0.8 * Math.exp(-(((y - 0.108) / 0.006) ** 2)); R.push([y, 0.0026 + 0.0016 * Math.min(1, (y - 0.069) / 0.05) + 0.0016 * f + c * (0.0008 + 0.0011 * Math.cos((y - 0.15) / 0.0098 * Math.PI * 2))]); }
  if (!low) R.push([0.2005, 0.0038], [0.2008, 0.0018], [0.194, 0.0002]); for (const [y, off, k = 1] of R) { const [cx, cz, r] = cut(Math.max(0.069, Math.min(y, 0.2))); for (let j = 0; j < M; j++) { const a = j / M * Math.PI * 2, d = r[j] * k + off; pos.push(cx + Math.cos(a) * d, y, cz + Math.sin(a) * d + 0.006 * (1 - k)); } }
  for (let i = 0; i < R.length - 1; i++) for (let j = 0; j < M; j++) { const a = i * M + j, b = i * M + (j + 1) % M; ix.push(a, a + M, b, b, a + M, b + M); }
  let v0 = 0; for (let i = 0; i < P.count; i++) if (P.getY(i) < P.getY(v0)) v0 = i; const si = g.attributes.skinIndex, sw = g.attributes.skinWeight; let bone = 0, w = -1; for (let k = 0; k < 4; k++) if (sw.getComponent(v0, k) > w) { w = sw.getComponent(v0, k); bone = si.getComponent(v0, k); }
  const o = new THREE.BufferGeometry(), N = pos.length / 3; o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setIndex(ix); o.computeVertexNormals(); o.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(N * 2), 2));
  o.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(N * 4).map((_, i) => (i % 4 ? 0 : bone)), 4)); o.setAttribute('skinWeight', new THREE.BufferAttribute(new Float32Array(N * 4).map((_, i) => (i % 4 ? 0 : 1)), 4)); cache.set(key, o); return o;
}
// hand bone: rest matrix (bar axis, back of the hand, towards the fingers) and where the bar runs
export const HANDS = Object.fromEntries(Object.entries(HAND).map(([n, h]) => { const m = h.m; return [n, { o: h.o, gc: new THREE.Vector3(...h.gc), rest: new THREE.Matrix4().set(m[0], m[3], m[6], h.o[0], m[1], m[4], m[7], h.o[1], m[2], m[5], m[8], h.o[2], 0, 0, 0, 1) }]; }));

const TONES = { 0xc68a5f: ['a', '', [0.74, 0.7, 0.67]], 0xe2b08c: ['a', '', [1, 1, 1]], 0x8d5a3b: ['b', 'a', [1.75, 1.7, 1.7]], 0xf0c7a6: ['c', 'b', [1.12, 1.16, 1.14]], 0x5e3a24: ['b', 'a', [1.1, 1.08, 1.08]] };
export const tone = (hex) => TONES[hex] || TONES[0xe2b08c];
const SCATTER = (s) => s.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
  #if NUM_DIR_LIGHTS > 0
  { float nl = dot(nonPerturbedNormal, directionalLights[0].direction); float bnd = smoothstep(-0.2, 0.03, nl) * (1.0 - smoothstep(0.06, 0.34, nl)) * gSunLit; reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * vec3(0.05, 0.016, 0.009) * bnd; }
  #endif`);
export function skinMat(hex, bump = 0.8) {
  const [t, , c] = tone(hex), m = new THREE.MeshPhysicalMaterial({ map: image(`skin_${t}.webp`, true, false), normalMap: image('skin_n.webp', false, false), roughness: 0.56, specularIntensity: 0.75, sheen: 0.12, sheenRoughness: 0.5, sheenColor: new THREE.Color(0xffb090) });
  m.color.setRGB(...c); m.normalScale.set(bump, bump);
  m.onBeforeCompile = (sh) => { sh.fragmentShader = SCATTER(sh.fragmentShader); }; m.customProgramCacheKey = () => 'skinScan'; return m;
}
export const eyeMat = () => new THREE.MeshPhysicalMaterial({ map: image('eye.webp', true, false), color: 0xe8e4e0, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.02 });
export const tuftMat = (file, color, o = {}) => new THREE.MeshStandardMaterial({ map: image(file, true, false), color, roughness: 0.8, alphaTest: 0.35, side: THREE.DoubleSide, ...o });
// hair cards: strands with two shifted highlights; under a hat everything above the brim is cut away
export function hairMat(style, color, brim = null) {
  const m = new THREE.MeshStandardMaterial({ map: image(`h_${style}.webp`, true, false), color: new THREE.Color(color).multiplyScalar(1.25), roughness: 0.62, alphaTest: 0.3, alphaToCoverage: true, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uBrim = { value: new THREE.Vector3(...(brim || [9, 0]), brim?.[2] ?? 9) };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvHp = position;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vHp; uniform vec3 uBrim;').replace('#include <map_fragment>', 'if (vHp.y > uBrim.x + vHp.z * uBrim.y || vHp.z + 0.011 > abs(vHp.x) * 1.15 + uBrim.z) discard; // the fringe is tucked away under a hat\n#include <map_fragment>\n{ float r = length(vHp - vec3(0.0, 0.02, -0.012)); diffuseColor.rgb *= mix(0.42, 1.05, smoothstep(0.078, 0.108, r)); }');
  };
  m.customProgramCacheKey = () => 'hair'; return m;
}
export const HAIRS = { short: 'short02', fade: 'short04', messy: 'short01', side: 'short03', afro: 'afro01', tail: 'ponytail01' };
export const personTextures = ['skin_n.webp', 'eye.webp', 'brow.webp', 'lash.webp'];
