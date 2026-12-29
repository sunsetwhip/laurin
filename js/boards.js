// Built surfaces: boards with grain, dark gaps, nail holes and rounded edges; dark frames with a colour stripe underneath;
// cast concrete with chamfered edges. Faces carry their own measurements (metres along/across, size, kind), so gaps and
// edges stay sharp at any distance and curved ramps get boards of even width.
import * as THREE from 'three';
import * as P from './park.js';
import { scan, mask } from './tex.js';
import { paintGLSL } from './mats.js';

export const ACCENT = [[0.82, 0.44, 0.035], [0.045, 0.19, 0.55], [0.62, 0.035, 0.03], [0.02, 0.36, 0.33], [0.86, 0.8, 0.68]];
const v3 = (c) => `vec3(${c.map((v) => (Number.isInteger(v) ? v + '.0' : String(v))).join(',')})`;
export const HASH = 'float bH(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }';
/** needs tWd, tWdN (sampler2D). q: metres along and across the boards; n3: tilt along, tilt across, roughness */
export const PLANKS = `
void planks(vec2 q, vec2 qx, vec2 qy, float bw, float bl, float seed, float px, out vec3 c, out vec3 n3, out float gap){
  float rw = floor(q.y / bw), off = bH(vec2(rw, 3.0 + seed)) * bl, cl = floor((q.x + off) / bl); vec2 id = vec2(rw + seed * 7.0, cl), l = vec2(q.x + off - cl * bl, q.y - rw * bw);
  float h = bH(id), h2 = bH(id + 17.3), h3 = bH(id + 41.7), sg = h3 > 0.5 ? 1.0 : -1.0, gs = 0.125 / bw; // the grain grows with the board
  vec2 g = vec2(sg * gs, gs), u = vec2(q.x * g.x + h * 7.0, (floor(h2 * 7.99) + clamp(l.y / bw, 0.015, 0.985)) * 0.125);
  c = textureGrad(tWd, u, qx * g, qy * g).rgb; vec3 n = textureGrad(tWdN, u, qx * g, qy * g).xyz;
  float py = length(vec2(qx.y, qy.y)), pl = length(vec2(qx.x, qy.x)), fy = smoothstep(bw * 0.2, bw * 0.46, py), fl = smoothstep(bl * 0.12, bl * 0.4, pl); // what one pixel covers across the boards and along them
  { float k = (1.0 - fy) * (1.0 - fl); c *= mix(0.95, mix(0.8, 1.1, h), k) * mix(vec3(1.0), mix(vec3(1.05, 1.0, 0.91), vec3(0.97, 1.0, 1.05), h3), k); } // one board from the next, as long as they can be told apart
  float ea = min(l.x, bl - l.x), ec = min(l.y, bw - l.y), e = min(ea, ec), wa = max(0.0042, pl * 0.6), wc = max(0.0042, py * 0.6);
  gap = max(mix((1.0 - smoothstep(wc, wc * 1.7 + 0.0012, ec)) * min(1.0, 0.0085 / wc), 0.023 / bw, fy), (1.0 - smoothstep(wa, wa * 1.7 + 0.0012, ea)) * min(1.0, 0.0085 / wa) * (1.0 - fl) * (1.0 - fy)); // too far off for single gaps: their mean
  float near = 1.0 - smoothstep(0.006, 0.016, px), b = smoothstep(0.019, 0.003, e) * near;
  vec2 t = ea < ec ? vec2(l.x < bl * 0.5 ? -1.0 : 1.0, 0.0) : vec2(0.0, l.y < bw * 0.5 ? -1.0 : 1.0);
  n3 = vec3((n.xy * 2.0 - 1.0) * vec2(sg, 1.0) * 0.9 * near + t * b * 0.75, n.z);
  c *= 1.0 + 0.16 * smoothstep(0.02, 0.009, e) * smoothstep(0.003, 0.008, e) * near; c *= 1.0 - 0.2 * mix(smoothstep(0.05, 0.0, e), 0.05 / bw, fy); // rubbed edges, dust in the gaps
  vec2 nl = vec2(ea - 0.062, abs(abs(l.y - bw * 0.5) - bw * 0.3)); float nd = length(nl + (h3 - 0.5) * 0.012), nr = 0.0095, nk = (1.0 - smoothstep(nr - px * 0.5, nr + px * 0.6 + 0.0015, nd)) * min(1.0, 1.5 * nr / max(px, 1e-4));
  gap = max(gap, nk * 0.86); n3.z = mix(n3.z, 0.95, gap); c *= mix(vec3(1.0), vec3(0.11, 0.075, 0.055), gap);
}`;
// directions in which the two face coordinates grow
const FRAME = `vec2 qx = dFdx(q), qy = dFdy(q); vec3 fa = cross(dy, N0), fb = cross(N0, dx), Ta = fa * qx.x + fb * qy.x, Tb = fa * qx.y + fb * qy.y; { float k = inversesqrt(max(1e-12, max(dot(Ta, Ta), dot(Tb, Tb)))); Ta *= k; Tb *= k; }`;
const PARS = `uniform sampler2D tMap, tNR, tMask, tWd, tWdN; uniform float tScale, tNStr; varying vec3 vTW, vTN; vec3 gWN; float gR;`;
const wrap = (m, sets, decl, colour, geo, un) => {
  m.userData.tri = true;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { tMask: { value: mask() }, tWd: { value: sets.wd.map }, tWdN: { value: sets.wd.nr } }, sets.cc ? { tMap: { value: sets.cc.map }, tNR: { value: sets.cc.nr } } : {}, un);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vTW, vTN;${geo ? 'attribute vec4 aS; attribute vec3 aK; varying vec4 vS; varying vec3 vK;' : ''}`).replace('#include <worldpos_vertex>', `#include <worldpos_vertex>\n vTW = (modelMatrix * vec4(transformed, 1.0)).xyz; vTN = normalize(mat3(modelMatrix) * objectNormal);${geo ? ' vS = aS; vK = aK;' : ''}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + PARS + (geo ? ' varying vec4 vS; varying vec3 vK;' : '') + decl).replace('#include <map_fragment>', colour)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(gR * roughness, 0.03, 1.0);').replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(gWN, 0.0)).xyz);');
  };
  return m;
};
const HEADC = 'vec3 N0 = normalize(vTN), dx = dFdx(vTW), dy = dFdy(vTW), c; float px = length(fwidth(vTW)), ro; vec4 mk = texture2D(tMask, vTW.xz * 0.037 + vTW.y * 0.05), mk2 = texture2D(tMask, vTW.zx * 0.011 + 0.4);';
// edge of the whole face: the outer centimetres lean outwards, so corners catch the light like planed wood or worn concrete
const EDGE = (r, k) => `{ float fl = floor(vK.y / 16.0 + 0.001); vec4 e4 = vec4(vS.x, vS.z - vS.x, vS.y, vS.w - vS.y) + 9.0 * vec4(step(0.5, mod(floor(fl / 4.0), 2.0)), step(0.5, mod(floor(fl / 8.0), 2.0)), step(0.5, mod(fl, 2.0)), step(0.5, mod(floor(fl / 2.0), 2.0)));
  float e = min(min(e4.x, e4.y), min(e4.z, e4.w)), b = smoothstep(${r}, 0.0, e) * (1.0 - smoothstep(0.02, 0.06, px)); vec3 o = e == e4.x ? -Ta : e == e4.y ? Ta : e == e4.z ? -Tb : Tb; nx += o * b * ${k}; edge = b; }`;
const STRIPES = `vec3 acc(float i){ return ${ACCENT.map((c, i) => (i < ACCENT.length - 1 ? `i < ${i + 1}.5 ? ${v3(c)} : ` : v3(c))).join('')}; }`;

/** a sawn beam or plank: a box whose six faces know their size */
export function timber(w, h, d, seed = 0) {
  const g = new THREE.BoxGeometry(w, h, d), p = g.attributes.position, n = g.attributes.normal, S = new Float32Array(p.count * 4), K = new Float32Array(p.count * 3); seed = Math.abs(seed) % 1;
  for (let i = 0; i < p.count; i++) { const ax = Math.abs(n.getX(i)) > 0.5 ? 0 : Math.abs(n.getY(i)) > 0.5 ? 1 : 2, D = [w, h, d], v = [p.getX(i), p.getY(i), p.getZ(i)], [a, b] = [0, 1, 2].filter((k) => k !== ax).sort((s, t) => D[t] - D[s]); S.set([v[a] + D[a] / 2, v[b] + D[b] / 2, D[a], D[b]], i * 4); K.set([0, 0, (seed + ax * 0.31) % 1], i * 3); }
  g.setAttribute('aS', new THREE.BufferAttribute(S, 4)); g.setAttribute('aK', new THREE.BufferAttribute(K, 3)); return g;
}
/** o.floor: flat ground in world coordinates (o.zones: painted marks); otherwise faces with aS/aK. o.color tints, o.paint covers the grain with colour */
export function boardMaterial(o = {}) {
  const { floor = false, color = 0xffffff, paint = 0, bw = 0.2, bl = 3.4, axis = 0, zones = null, roughness = 1, dark = 1 } = o;
  const m = new THREE.MeshStandardMaterial({ color, roughness, metalness: 0 }), wd = scan('board'), Z = zones?.length, W = bw.toFixed(3), L = bl.toFixed(3);
  const decl = `${HASH}${PLANKS}${STRIPES}${Z ? paintGLSL(zones) : ''}`;
  const tint = paint ? `{ float g = dot(c, vec3(0.3, 0.5, 0.2)) / 0.36; float wr = smoothstep(0.62, 0.95, mk.r * 0.6 + mk2.b * 0.5 + (1.0 - g) * 0.25); c = mix(diffuseColor.rgb * mix(1.0, g, 0.42), c, wr * 0.35); }` : 'c *= diffuseColor.rgb;';
  const top = `vec3 n3; float gap; planks(q, qx, qy, bwd, ${L}, seed, px, c, n3, gap); ro = n3.z * 1.12; nx = N0 + Ta * n3.x + Tb * n3.y; ${tint} c *= mix(0.86, 1.07, mk.g) * mix(0.93, 1.05, mk2.b); { float sf = smoothstep(0.7, 1.0, texture2D(tMask, q.yx * vec2(0.21, 0.05) + seed).r) * 0.2; c *= 1.0 - sf; ro = mix(ro, 0.5, sf); }`;
  const col = floor ? `${HEADC} vec2 q = ${axis ? 'vTW.xz' : 'vTW.zx'}; ${FRAME} vec3 nx; float bwd = ${W}, seed = 0.0; ${top}
${Z ? `{ vec3 zt = vec3(1.0), pc = vec3(1.0); float pt = 0.0, bd = 0.0, ash = 0.0; gPx = px; if (N0.y > 0.9) zones(vTW.xz, zt, pc, pt, bd, ash); float g = dot(c, vec3(0.3, 0.5, 0.2)) / 0.3; pt *= 0.72 + 0.24 * smoothstep(0.3, 0.7, mk.r); c = mix(c, pc * pc * mix(1.0, min(g, 1.3), 0.5), pt * (1.0 - gap)); ro = mix(ro, 0.5, pt * 0.6); }` : ''}
gWN = normalize(nx); gR = ro; diffuseColor.rgb = c;` : `${HEADC} vec2 q = vS.xy; ${FRAME} vec3 nx; float seed = floor(vK.z * 64.0 + 0.5) / 64.0, edge = 0.0, ac = mod(vK.y, 16.0);
if (vK.x < 0.5) { float nb = max(1.0, floor(floor(vS.w * 50.0 + 0.5) * 0.02 / ${W} + 0.503)), bwd = vS.w / nb; ${top} ${EDGE('min(0.028, vS.w * 0.14)', '0.95')} c *= 1.0 + 0.1 * edge; }
else { // seen from the side: board ends on top, a dark stained frame below, one painted stripe
  float d = vS.y, u = vS.x; vec3 n3; float gap, lip = 0.062;
  if (d < lip) { planks(vec2(u + seed * 3.0, d + 0.12), qx, qy, 0.5, 1.7, seed, px, c, n3, gap); c *= diffuseColor.rgb * 0.94; nx = N0; float r1 = smoothstep(0.02, 0.0, d), r2 = smoothstep(lip - 0.014, lip, d); nx += -Tb * r1 * 0.9 + Tb * r2 * 0.8; c *= 1.0 - 0.45 * r2; ro = 0.62;
    ${paint ? 'c = mix(c, diffuseColor.rgb, 0.8);' : ''} }
  else { float bwd = 0.2; vec2 qv = vec2(d, u); planks(qv, qx.yx, qy.yx, bwd, 2.9, seed + 2.0, px, c, n3, gap); nx = N0 + Tb * n3.x + Ta * n3.y; float g = dot(c, vec3(0.3, 0.5, 0.2)) / 0.33; c = vec3(0.135, 0.062, 0.036) * mix(1.0, g, 0.65) * ${dark.toFixed(2)}; ro = 0.58;
    float hb = 0.27, gl = abs(d - hb); if (d < hb) { c = vec3(0.112, 0.05, 0.029) * mix(0.9, 1.1, g) * ${dark.toFixed(2)}; nx = N0; } { float w = max(0.004, px * 0.6), k = (1.0 - smoothstep(w, w * 1.8, gl)) * min(1.0, 0.008 / w); c *= 1.0 - 0.75 * k; nx += Tb * smoothstep(0.016, 0.0, hb - d) * step(d, hb) * 0.8; c *= 1.0 - 0.35 * step(hb, d) * smoothstep(0.07, 0.0, d - hb); }
    c *= 1.0 - 0.5 * smoothstep(0.045, 0.0, d - lip); // shade of the lip
    if (ac > 0.5) { float in0 = min(0.4, vS.z * 0.12), a = min(u - in0, vS.z - in0 - u), b = min(d - 0.092, 0.168 - d), s = smoothstep(-px * 0.5, px * 0.5 + 0.0005, min(a, b)) * step(0.325, vS.w); vec3 sc = acc(ac); c = mix(c * (1.0 - 0.3 * smoothstep(0.02, 0.0, -min(a, b))), sc * mix(0.94, 1.05, mk.g), s); ro = mix(ro, 0.42, s); vec3 bn = a < b ? (u < vS.z * 0.5 ? -Ta : Ta) : (d < 0.13 ? -Tb : Tb); nx = mix(nx, N0 + bn * smoothstep(0.008, 0.0, min(a, b)) * 0.8, s); }
  }
  { float ev = min(u, vS.z - u), b = smoothstep(0.03, 0.0, ev) * (1.0 - smoothstep(0.02, 0.06, px)); nx += (u < vS.z * 0.5 ? -Ta : Ta) * b * 0.9; }
}
gWN = normalize(nx); gR = ro; diffuseColor.rgb = c;`;
  wrap(m, { wd }, decl, col, !floor);
  const key = `board${floor ? 'F' + axis + (Z ? P.MAP.id : '') : 'G'}${paint}${W}${L}${dark}`; m.customProgramCacheKey = () => key; m.userData.sig = `${key}${color}${roughness}`; return m;
}
