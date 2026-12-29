// Steel to grind on: rails, copings, angle irons. Pipes have soft bends and closed ends. One shader for all of it: brushed along
// the bar, dull below, polished where decks slide; painted bars are worn down to the bare metal on top.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { SURF, wear } from './surf.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
const make = (p, n, l, ix) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('aL', new THREE.Float32BufferAttribute(l, 1)); g.setIndex(ix); return g; };
export const joinSteel = (list) => mergeGeometries(list);

/** a pipe along points. n: sides, bend: length of the bends at the corners in metres, closed: a ring */
export function pipe(pts, r, { n = 12, bend = 0.15, closed = false } = {}) {
  const L = [], N = pts.length;
  for (let i = 0; i < N; i++) {
    const c = pts[i], a = pts[(i + N - 1) % N], b = pts[(i + 1) % N]; if (!closed && (i === 0 || i === N - 1)) { L.push(c.clone()); continue; }
    const u = c.clone().sub(a), v = b.clone().sub(c), lu = u.length(), lv = v.length(); u.divideScalar(lu); v.divideScalar(lv); if (closed || u.dot(v) > 0.9994) { L.push(c.clone()); continue; }
    const d = Math.min(bend, lu * 0.45, lv * 0.45), s = c.clone().addScaledVector(u, -d), e = c.clone().addScaledVector(v, d); for (let k = 0; k <= 6; k++) { const t = k / 6; L.push(s.clone().multiplyScalar((1 - t) * (1 - t)).addScaledVector(c, 2 * t * (1 - t)).addScaledVector(e, t * t)); }
  }
  if (closed) L.push(L[0].clone());
  const M = L.length, p = [], nr = [], l = [], ix = [], side = V(), top = V(), t = V(), q = V(); let s = 0;
  const frame = (i) => { const a = closed && i === 0 ? L[M - 2] : L[Math.max(0, i - 1)], b = closed && i === M - 1 ? L[1] : L[Math.min(M - 1, i + 1)]; t.subVectors(b, a).normalize(); if (Math.abs(t.y) > 0.98) side.set(1, 0, 0); else side.crossVectors(t, UP).normalize(); top.crossVectors(side, t).normalize(); side.crossVectors(t, top); };
  const ring = (c, rad, along, way) => { const at = p.length / 3; for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2, x = Math.sin(a), y = Math.cos(a); q.copy(side).multiplyScalar(x).addScaledVector(top, y); p.push(c.x + q.x * rad + t.x * along, c.y + q.y * rad + t.y * along, c.z + q.z * rad + t.z * along); if (way) q.addScaledVector(t, way).normalize(); nr.push(q.x, q.y, q.z); l.push(s + along); } return at; };
  const sew = (a, b, turn) => { for (let k = 0; k < n; k++) { const k2 = (k + 1) % n; if (turn) ix.push(a + k, b + k, a + k2, a + k2, b + k, b + k2); else ix.push(a + k, a + k2, b + k, a + k2, b + k2, b + k); } };
  const lid = (c, w) => { const a = ring(c, r, 0, 0), b = ring(c, r * 0.93, w * r * 0.08, w * 1.2), d = ring(c, r * 0.86, w * r * 0.1, w * 60), m = p.length / 3; p.push(c.x + t.x * w * r * 0.1, c.y + t.y * w * r * 0.1, c.z + t.z * w * r * 0.1); nr.push(t.x * w, t.y * w, t.z * w); l.push(s); sew(a, b, w < 0); sew(b, d, w < 0); for (let k = 0; k < n; k++) { const k2 = (k + 1) % n; if (w > 0) ix.push(d + k, d + k2, m); else ix.push(d + k, m, d + k2); } };
  let last = -1; for (let i = 0; i < M; i++) { if (i) s += L[i].distanceTo(L[i - 1]); frame(i); if (!closed && i === 0) lid(L[0], -1); const a = ring(L[i], r, 0, 0); if (last >= 0) sew(last, a, false); last = a; if (!closed && i === M - 1) lid(L[i], 1); }
  return make(p, nr, l, ix);
}
/** a bar of steel from a to b, w wide and h high, with broken edges */
export function bar(a, b, w, h, c = 0.004) {
  const t = b.clone().sub(a), len = t.length(); t.divideScalar(len); const side = V().crossVectors(t, UP).normalize(), top = V().crossVectors(side, t).normalize(), x = w / 2, y = h / 2, P = [[-x, -y + c], [-x, y - c], [-x + c, y], [x - c, y], [x, y - c], [x, -y + c], [x - c, -y], [-x + c, -y]], p = [], nr = [], l = [], ix = [], q = V();
  const put = (i, e, n) => { const [u, v] = P[i], o = e ? b : a; q.copy(o).addScaledVector(side, u).addScaledVector(top, v); p.push(q.x, q.y, q.z); nr.push(n.x, n.y, n.z); l.push(e ? len : 0); };
  for (let i = 0; i < 8; i++) { const j = (i + 1) % 8, du = P[j][0] - P[i][0], dv = P[j][1] - P[i][1], d = Math.hypot(du, dv), n = side.clone().multiplyScalar(-dv / d).addScaledVector(top, du / d), k = p.length / 3; put(i, 0, n); put(j, 0, n); put(i, 1, n); put(j, 1, n); ix.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  for (const e of [0, 1]) { const n = t.clone().multiplyScalar(e ? 1 : -1), k = p.length / 3; for (let i = 0; i < 8; i++) put(i, e, n); for (let i = 1; i < 7; i++) if (e) ix.push(k, k + i, k + i + 1); else ix.push(k, k + i + 1, k + i); }
  return make(p, nr, l, ix);
}
/** a leg with its weld at the pipe and a bolted plate on the ground. yaw: along the rail. Nobody grinds it: marked by lengths above 1000 */
export function leg(x, y0, y1, z, r, yaw, fine) {
  const list = [], done = () => { for (const g of list) { const a = g.attributes.aL; for (let i = 0; i < a.count; i++) a.array[i] += 1000; } return list; }, cyl = (r0, r1, h, y, X = x, Z = z, n = 10) => { const g = new THREE.CylinderGeometry(r1, r0, h, n); g.translate(X, y + h / 2, Z); g.deleteAttribute('uv'); g.setAttribute('aL', new THREE.Float32BufferAttribute(Array.from({ length: g.attributes.position.count }, (_, i) => g.attributes.position.getY(i)), 1)); list.push(g); };
  cyl(r, r, y1 - y0, y0); if (!fine) { cyl(0.07, 0.066, 0.012, y0); return done(); }
  cyl(r * 1.02, r * 1.34, 0.012, y1 - r - 0.004); cyl(r * 1.4, r * 1.02, 0.012, y0 + 0.01); const c = Math.cos(yaw), s = Math.sin(yaw); list.push(bar(V(x - s * 0.075, y0 + 0.005, z - c * 0.075), V(x + s * 0.075, y0 + 0.005, z + c * 0.075), 0.15, 0.012, 0.003));
  for (const i of [-1, 1]) for (const j of [-1, 1]) cyl(0.0095, 0.0085, 0.009, y0 + 0.011, x + (s * i + c * j) * 0.054, z + (c * i - s * j) * 0.054, 6); return done();
}

const NOISE = /* glsl */`float stH(vec2 p){ p = fract(p * vec2(0.1031, 0.1137)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float stN(vec2 x){ vec2 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(stH(i), stH(i + vec2(1.0, 0.0)), f.x), mix(stH(i + vec2(0.0, 1.0)), stH(i + vec2(1.0, 1.0)), f.x), f.y); }`;
/** paint: linear colour of the paint, none for bare steel. dull: weathered instead of polished */
export function steel({ paint = null, dull = 0 } = {}) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: 0.3 }), k = `steel${paint ? 1 : 0}`; m.userData.sig = k + (paint || '') + dull;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uPaint = { value: new THREE.Vector3(...(paint || [0, 0, 0])) }; sh.uniforms.uDull = { value: dull };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aL; varying vec3 vSt, vSp;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vSp = (modelMatrix * vec4(transformed, 1.0)).xyz; vSt = vec3(aL, normalize(mat3(modelMatrix) * objectNormal).y, 0.0);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform vec3 uPaint; uniform float uDull; varying vec3 vSt, vSp; float stR, stM;
${NOISE}`)
      .replace('#include <map_fragment>', `
{ float s = vSt.x + floor(vSp.x * 0.13 + vSp.z * 0.17) * 3.7, leg = step(500.0, vSt.x), u = mix(vSt.y, min(vSt.y, 0.0) - 0.4, leg), px = length(fwidth(vSp)), near = 1.0 - smoothstep(0.003, 0.014, px), mid = 1.0 - smoothstep(0.03, 0.1, px);
  float a = stN(vec2(s * 1.3, u * 1.6 + 5.0)), b = stN(vec2(s * 7.0, u * 7.0)), g = stN(vec2(s * 5.0, u * 46.0)), h = stN(vec2(s * 60.0, u * 90.0));
  float ride = smoothstep(0.3, 0.9, u + (a - 0.5) * 0.5 * mid + (b - 0.5) * 0.22 * near); // where boards and pegs slide
  vec3 st = mix(vec3(0.38, 0.385, 0.39), vec3(0.72, 0.725, 0.73), ride) * (1.0 + (g - 0.5) * 0.34 * near + (a - 0.5) * 0.16); st *= mix(vec3(1.0), vec3(1.02, 0.94, 0.84), (1.0 - ride) * smoothstep(0.55, 0.85, b) * 0.6);
  stR = mix(0.52, 0.25, ride) + (g - 0.5) * 0.2 * near + (h - 0.5) * 0.08 * near + uDull * 0.16; stM = 0.8; st *= 1.0 - 0.25 * uDull;
${paint ? `  float w = smoothstep(0.47, 0.56, smoothstep(0.62, 1.0, u) * 0.72 + (a - 0.5) * 0.46 + (b - 0.5) * 0.3 * mid + (h - 0.5) * 0.14 * near); // bare metal, with chipped edges
  vec3 pt = uPaint * (0.9 + 0.2 * a) * (1.0 - 0.1 * (g - 0.5) * near); st = mix(pt, st, w); stR = mix(0.44 + 0.1 * (a - 0.5) + 0.05 * (h - 0.5) * near, stR, w); stM *= w;` : ''}
  diffuseColor.rgb = st; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(stR, 0.08, 1.0);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = stM;');
  };
  m.customProgramCacheKey = () => k; return m;
}

/** a stripe of paint along the edge of a kerb, w thick and h high; aH: 0 at its lower edge, 1 on top */
export function stripe(a, b, w, h) {
  const g = bar(a, b, w, h), p = g.attributes.position, t = b.clone().sub(a).normalize(), side = V().crossVectors(t, UP).normalize(), top = V().crossVectors(side, t), q = V(), o = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) o[i] = q.fromBufferAttribute(p, i).sub(a).dot(top) / h + 0.5; g.setAttribute('aH', new THREE.BufferAttribute(o, 1)); return g;
}
/** its paint: scuffed all over, chipped where decks hit the edge. under: linear colour of the kerb itself */
export function kerbPaint(color, under = [0.27, 0.262, 0.248]) {
  const m = new THREE.MeshStandardMaterial({ color, metalness: 0, roughness: 0.55 }); m.userData.sig = 'kerb' + color + under;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.tWear = { value: wear() }; sh.uniforms.uUnder = { value: new THREE.Vector3(...under) };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aL, aH; varying vec3 vKe, vKp;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vKp = (modelMatrix * vec4(transformed, 1.0)).xyz; vKe = vec3(aL, aH, 0.0);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D tWear; uniform vec3 uUnder; varying vec3 vKe, vKp; float keR;\n${SURF}\n${NOISE}`)
      .replace('#include <map_fragment>', `
{ float s = vKe.x + floor(vKp.x * 0.13 + vKp.z * 0.17) * 3.7, h = vKe.y, px = length(fwidth(vKp)), near = 1.0 - smoothstep(0.002, 0.01, px); vec3 we = texture2D(tWear, vec2(s * 0.31, h * 0.14 + floor(s * 0.31) * 0.37)).rgb;
  float a = stN(vec2(s * 1.7, h * 1.5)), b = stN(vec2(s * 11.0, h * 5.0)), g = stN(vec2(s * 70.0, h * 24.0)), hit = smoothstep(0.45, 1.0, h);
  float chip = smoothstep(0.63, 0.69, a * 0.42 + b * 0.36 + (g - 0.5) * 0.26 * near + 0.2 * hit - 0.02);
  vec3 c = worn(diffuseColor.rgb * (0.84 + 0.22 * a) * (1.0 + (g - 0.5) * 0.08 * near), we * vec3(0.9, 1.5, 0.7), 1.0);
  diffuseColor.rgb = mix(c, uUnder * (0.78 + 0.44 * b), chip); keR = mix(0.5 + 0.12 * a, 0.86, chip); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = keR;');
  };
  m.customProgramCacheKey = () => 'kerb'; return m;
}
