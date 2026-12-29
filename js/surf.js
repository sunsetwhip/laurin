// Skatepark construction: ramps of plywood or composite sheets inside a dark frame, sealed decks, panelled sides with a
// sponsor band. Every face carries its own measurements (build.js), so frames, seams and lettering stay sharp at any
// distance and wrap round curves without stretching.
import * as THREE from 'three';
import { scan, mask, image } from './tex.js';

export const logos = () => image('logos.webp', false, true, 0.5), wear = () => image('wear.webp', false, true, 0.5);
const v3 = (c) => `vec3(${c.map((v) => v.toFixed(4)).join(',')})`;
/** a colour picker's hex as linear light */
export const lin = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };

export const SURF = /* glsl */`
float hs(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float ln(float d, float w, float px){ float q = max(w, px * 0.6); return (1.0 - smoothstep(q, q * 1.9, abs(d))) * min(1.0, 1.4 * w / q); } // never thinner than a pixel, only fainter
// rubber darkens pale ground and greys dark ground, scratches go bright, stains soak in
vec3 worn(vec3 c, vec3 we, float k){ float l = smoothstep(0.03, 0.2, dot(c, vec3(0.3, 0.55, 0.15))); c = mix(c, mix(vec3(0.085), vec3(0.018, 0.017, 0.017), l), we.r * 0.8 * k); c = mix(c, c * 1.25 + 0.045, we.g * 0.6 * k); return c * (1.0 - 0.34 * we.b * l * k); }`;

/** type: 'ply' (birch sheets), 'comp' (smooth composite or paint), 'conc' (cast). Colours are linear. */
export function surfMaterial(o = {}) {
  const { type = 'ply', tone = [1, 1, 1], frame = [0.05, 0.06, 0.09], deck = frame, side = deck, line = [0.86, 0.86, 0.84], acc = [[0.012, 0.075, 0.42]], fw = 0.24, sheet = [1.22, 1.22], gloss = 0.46, edge = 0, sideGloss = 0.6, lip = [0.42, 0.3, 0.17], deckJ = 2.4, wearK = 1 } = o;
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 }), ply = type === 'ply', conc = type === 'conc', set = ply ? scan('ply') : conc ? scan('conc') : null;
  const A = Array.from({ length: 5 }, (_, i) => new THREE.Vector3(...acc[i % acc.length]));
  m.userData.tri = true;
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { tMask: { value: mask() }, tWear: { value: wear() }, tLogo: { value: logos() }, ...(set ? { tMap: { value: set.map }, tNR: { value: set.nr } } : {}), uTone: { value: new THREE.Vector3(...tone) }, uFrame: { value: new THREE.Vector3(...frame) }, uDeck: { value: new THREE.Vector3(...deck) }, uSide: { value: new THREE.Vector3(...side) }, uLine: { value: new THREE.Vector3(...line) }, uLip: { value: new THREE.Vector3(...lip) }, uAcc: { value: A }, uGeo: { value: new THREE.Vector4(fw, sheet[0], sheet[1], gloss) }, uGeo2: { value: new THREE.Vector4(deckJ, sideGloss, edge, wearK) } });
    m.userData.un = sh.uniforms;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTW, vTN; attribute vec4 aS, aK; varying vec4 vS, vK;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vTW = (modelMatrix * vec4(transformed, 1.0)).xyz; vTN = normalize(mat3(modelMatrix) * objectNormal); vS = aS; vK = aK;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D tMask, tWear, tLogo; ${set ? 'uniform sampler2D tMap, tNR;' : ''} uniform vec3 uTone, uFrame, uDeck, uSide, uLine, uLip, uAcc[5]; uniform vec4 uGeo, uGeo2; varying vec3 vTW, vTN; varying vec4 vS, vK; vec3 gWN; float gR, gM;
${SURF}
// lettering centred on a band of length L, whole words only: u in metres from the middle, v 0..1 upwards
float letters(float u, float v, float h, float L, float row, vec2 gu, vec2 gv){ float s = 1.0 / (h * 24.0), w = h * 24.0 / (row > 4.5 && row < 5.5 ? 4.0 : row > 5.5 && row < 6.5 ? 6.0 : 5.0), n = floor(L / w + 0.003); if (abs(u) > n * w * 0.5 - 0.02) return 0.0; u += n * w * 0.5; return textureGrad(tLogo, vec2(u * s, 0.5 - (row + 0.83 - 0.66 * v) * 0.0625), vec2(gu.x * s, gv.x * 0.0412), vec2(gu.y * s, gv.y * 0.0412)).r; }
// sealed dark concrete: fine grain, grey scuffs, a film of dust
vec3 slate(vec3 t, vec2 q, vec2 qx, vec2 qy, vec3 we, vec4 mk, vec4 mk2, float near, out float ro){ vec3 g = textureGrad(tMask, q * 0.83, qx * 0.83, qy * 0.83).rgb; float gn = (g.g + g.b - 1.0) * near; vec3 c = t * (0.8 + 0.24 * mk.g + 0.14 * mk2.b) * (1.0 + gn * 0.3); c = worn(c, we, uGeo2.w); float du = 0.05 + 0.13 * smoothstep(0.45, 0.9, mk.r * 0.7 + mk2.g * 0.4); c = mix(c, vec3(0.27, 0.25, 0.225), du * (1.0 - smoothstep(0.1, 0.3, t.g))); ro = 0.6 - 0.13 * mk2.g + 0.12 * we.b + gn * 0.08; return c; }`)
      .replace('#include <map_fragment>', `
vec3 N0 = normalize(vTN), dx = dFdx(vTW), dy = dFdy(vTW), nx = N0, c; float px = length(fwidth(vTW)), ro = 0.6; gM = 0.0;
vec4 mk = texture2D(tMask, vTW.xz * 0.037 + vTW.y * 0.05), mk2 = texture2D(tMask, vTW.zx * 0.011 + 0.4);
vec2 q = vS.xy, qx = dFdx(q), qy = dFdy(q); vec3 fa = cross(dy, N0), fb = cross(N0, dx), Ta = fa * qx.x + fb * qy.x, Tb = fa * qx.y + fb * qy.y; { float k = inversesqrt(max(1e-12, max(dot(Ta, Ta), dot(Tb, Tb)))); Ta *= k; Tb *= k; }
float near = 1.0 - smoothstep(0.006, 0.02, px), ky = floor(vK.y + 0.5), fl = floor(ky / 16.0), ac = ky - fl * 16.0, seed = floor(vK.z * 64.0 + 0.5) / 64.0, sl = max(0.0, vK.w), kk = inversesqrt(1.0 + sl * sl), row = floor(seed * 7.99);
bool plain = vK.w < -0.5; vec3 acol = uAcc[int(clamp(ac - 1.0, 0.0, 4.0))];
vec4 ed = vec4((q.x - q.y * sl) * kk, (vS.z - q.x - q.y * sl) * kk, q.y, vS.w - q.y);
vec3 we = textureGrad(tWear, q * 0.2 + seed * vec2(3.0, 5.0), qx * 0.2, qy * 0.2).rgb;
if (vK.x < 0.5) {
  float e = min(min(ed.x, ed.y), min(ed.z, ed.w)), fw = plain ? 0.0 : min(uGeo.x, 0.15 * min(vS.z, vS.w));
  if (plain || e < fw) {
    vec3 tn = plain ? uDeck : uFrame; c = slate(tn, q, qx, qy, we, mk, mk2, near, ro);
    if (plain) { vec2 n = max(vec2(1.0), floor(vS.zw / uGeo2.x + 0.497)), s = vS.zw / n, l = mod(q, s), l2 = min(l, s - l) + 9.0 * vec2(step(q.x, s.x * 0.5) + step(vS.z - s.x * 0.5, q.x), step(q.y, s.y * 0.5) + step(vS.w - s.y * 0.5, q.y)); float j = max(ln(l2.x, 0.003, px), ln(l2.y, 0.003, px)); c *= 1.0 - 0.7 * j; ro = mix(ro, 0.9, j); }
    else { float g = ln(e - fw, 0.0028, px); c *= 1.0 - 0.75 * g; nx += (e == ed.x ? Ta : e == ed.y ? -Ta : e == ed.z ? Tb : -Tb) * smoothstep(0.02, 0.0, fw - e) * near * 0.5; float al = e == ed.x || e == ed.y ? q.y : q.x; vec2 sc = vec2(e - fw * 0.5, (fract(al / 0.6) - 0.5) * 0.6); float sr = length(sc), sn = (1.0 - smoothstep(0.007, 0.0095, sr)) * (1.0 - smoothstep(0.003, 0.008, px)); c = mix(c, vec3(0.2, 0.2, 0.21), sn * 0.8); ro = mix(ro, 0.35, sn); c *= 1.0 - 0.4 * (1.0 - smoothstep(0.009, 0.014, sr)) * (1.0 - sn) * (1.0 - smoothstep(0.003, 0.008, px)); }
  } else {
    vec2 inr = vS.zw - 2.0 * fw, n = max(vec2(1.0), floor(inr / uGeo.yz + 0.497)), sz = inr / n, p = (q - fw) / sz, id = floor(p), l = (p - id) * sz, l2 = min(l, sz - l); float h = hs(id + seed * 17.0), h2 = hs(id + 31.7 + seed * 7.0), h3 = hs(id + 5.3 + seed * 3.0), d = min(l2.x, l2.y);
${ply ? `    vec2 u = q * 0.6 + vec2(h, h2) * 5.0; c = textureGrad(tMap, u, qx * 0.6, qy * 0.6).rgb; vec3 n3 = textureGrad(tNR, u, qx * 0.6, qy * 0.6).xyz; { float g = dot(c, vec3(0.33)); c = mix(vec3(g) * vec3(1.06, 1.0, 0.9), c, 0.84); }
    c *= uTone * mix(0.66, 1.16, h) * mix(vec3(1.06, 0.99, 0.88), vec3(0.95, 1.0, 1.1), h2); nx += (Ta * (n3.x - 0.5) + Tb * (n3.y - 0.5)) * 0.5 * near; ro = uGeo.w * (0.78 + 0.5 * n3.z);`
: conc ? `    vec2 u = q * 0.36 + seed; c = textureGrad(tMap, u, qx * 0.36, qy * 0.36).rgb; vec3 n3 = textureGrad(tNR, u, qx * 0.36, qy * 0.36).xyz; { vec3 mean = textureLod(tMap, vec2(0.5), 9.0).rgb; c = mix(vec3(dot(mean, vec3(0.333))), vec3(dot(c, vec3(0.333))), 0.42); }
    c *= uTone * 2.6 * mix(0.92, 1.06, h); nx += (Ta * (n3.x - 0.5) + Tb * (n3.y - 0.5)) * 0.55 * near; ro = uGeo.w * (0.8 + 0.4 * n3.z);`
: `    vec3 g3 = textureGrad(tMask, q * vec2(0.9, 0.35) + h * 3.0, qx * vec2(0.9, 0.35), qy * vec2(0.9, 0.35)).rgb; c = uTone * mix(0.88, 1.1, h) * mix(vec3(1.02, 1.0, 0.97), vec3(0.98, 1.0, 1.03), h2) * (1.0 + (g3.g - 0.5) * 0.16 * near + (g3.r - 0.5) * 0.1); ro = uGeo.w * (0.86 + 0.28 * g3.b);`}
    nx += Ta * (h - 0.5) * 0.016 + Tb * (h3 - 0.5) * 0.016; // no two sheets lie quite alike: reflections break at the seams
    c *= mix(0.88, 1.07, mk.g) * mix(0.93, 1.06, mk2.b); c = worn(c, we, uGeo2.w);
    { float lane = smoothstep(0.35, 0.85, mk.r * 0.6 + mk2.g * 0.5); c = mix(c, c * 1.1 + 0.012, lane * 0.6); ro += 0.1 * lane; } // ridden pale
    float s = max(ln(l2.x, 0.0021, px), ln(l2.y, 0.0021, px)); c *= 1.0 - 0.1 * smoothstep(0.05, 0.0, d); c *= 1.0 - 0.74 * s; ro = mix(ro, 0.95, s);
    ${conc ? '' : 'vec2 sc = l2.x < l2.y ? vec2(l2.x - 0.032, l.y) : vec2(l2.y - 0.032, l.x); sc.y = (fract(sc.y / 0.305 + 0.5) - 0.5) * 0.305; float sr = length(sc), sf = 1.0 - smoothstep(0.0025, 0.006, px); c *= 1.0 - 0.72 * (1.0 - smoothstep(0.0048, 0.0072, sr)) * sf;'}
    if (ac > 0.5) { float bh = 0.29, b0 = 0.075, b = ed.w - fw - b0, a = min(ed.x, ed.y) - fw - 0.09; if (b > -0.02 && b < bh + 0.02) { float m = smoothstep(-px * 0.5, px * 0.5 + 0.0006, min(min(b, bh - b), a)); float mir = dot(cross(Ta, Tb), N0) < 0.0 ? -1.0 : 1.0; float t = letters(mir * (q.x - vS.z * 0.5), 1.0 - b / bh, bh, vS.z - 2.0 * fw - 0.2, row, vec2(qx.x, qy.x) * mir, vec2(qx.y, qy.y) / bh); vec3 bc = mix(acol * mix(0.9, 1.08, mk.g), uLine, smoothstep(0.25, 0.75, t)); bc = worn(bc, we * vec3(0.8, 1.6, 0.5), uGeo2.w); c = mix(c, bc, m * 0.97); ro = mix(ro, 0.42, m); } }
  }
  if (uGeo2.z > 0.0 && !plain) { float w = uGeo2.z, li = smoothstep(px, -px, abs(e - w * 0.5) - w * 0.5); c = mix(c, worn(uLine * mix(0.86, 1.02, mk.g), we, uGeo2.w), li * 0.94); ro = mix(ro, 0.5, li); } // a painted line round the riding surface
  { vec4 e4 = ed + 9.0 * vec4(step(0.5, mod(floor(fl / 4.0), 2.0)), step(0.5, mod(floor(fl / 8.0), 2.0)), step(0.5, mod(fl, 2.0)), step(0.5, mod(floor(fl / 2.0), 2.0))); float m = min(min(e4.x, e4.y), min(e4.z, e4.w)), b = smoothstep(0.02, 0.0, m) * (1.0 - smoothstep(0.02, 0.06, px)); nx += (m == e4.x ? -Ta : m == e4.y ? Ta : m == e4.z ? -Tb : Tb) * b * 0.85; c = mix(c, c * 1.35 + 0.02, b * 0.7); }
  { float ft = mod(fl, 2.0) > 0.5 ? ed.z : 9.0; if (mod(floor(fl / 2.0), 2.0) > 0.5) ft = min(ft, ed.w); c *= 1.0 - 0.3 * smoothstep(0.10, 0.0, ft); } // dirt collects at the foot
} else {
  float d = vS.y, u = vS.x, nb = max(1.0, floor(vS.z / 1.5 + 0.497)), bw = vS.z / nb, id = floor(u / bw), l = u - id * bw, l2 = min(l, bw - l) + 9.0 * (step(u, bw * 0.5) + step(vS.z - bw * 0.5, u)), h = hs(vec2(id, 7.0 + seed * 31.0));
  if (d < 0.03) { float w = smoothstep(px, -px, abs(mod(d, 0.0075) - 0.00375) - 0.0019); c = uLip * mix(0.92, mix(0.62, 1.12, w), near); ro = 0.6; nx += -Tb * smoothstep(0.008, 0.0, d) * near * 0.8; }
  else {
    c = slate(uSide * mix(0.88, 1.12, h), q, qx, qy, we * vec3(0.5, 1.0, 1.3), mk, mk2, near, ro); ro *= uGeo2.y / 0.6; nx += Ta * (h - 0.5) * 0.02;
    float s = ln(l2, 0.0026, px); c *= 1.0 - 0.7 * s; { vec2 sc = vec2(l2 - 0.045, (fract((d - 0.06) / 0.42 + 0.5) - 0.5) * 0.42); float sr = length(sc), sn = (1.0 - smoothstep(0.0075, 0.0105, sr)) * (1.0 - smoothstep(0.003, 0.009, px)); c = mix(c, vec3(0.24, 0.24, 0.25), sn * 0.8); ro = mix(ro, 0.32, sn); }
    c *= 1.0 - 0.45 * smoothstep(0.05, 0.0, d - 0.03); // shade under the lip
    c = mix(c, vec3(0.2, 0.185, 0.16), 0.3 * smoothstep(0.34, 0.0, vTW.y) * (0.5 + 0.7 * mk.g)); // splashed dust
    if (ac > 0.5 && plain && vS.w > 0.81) { float bh = min(0.3, vS.w * 0.24), b0 = 0.11, b = d - b0, in0 = min(0.12, vS.z * 0.06), a = min(u, vS.z - u) - in0; if (b > -0.03 && b < bh + 0.03) { float m = smoothstep(-px * 0.5, px * 0.5 + 0.0006, min(min(b, bh - b), a)); float mir = dot(cross(Ta, -Tb), N0) < 0.0 ? -1.0 : 1.0; float t = letters(mir * (u - vS.z * 0.5), 1.0 - b / bh, bh, vS.z - 2.0 * in0, row, vec2(qx.x, qy.x) * mir, -vec2(qx.y, qy.y) / bh); vec3 bc = mix(acol * mix(0.9, 1.08, mk.g), uLine, smoothstep(0.25, 0.75, t)); c = mix(c, worn(bc, we * vec3(0.4, 1.3, 0.6), uGeo2.w), m * 0.97); ro = mix(ro, 0.4, m); } }
  }
  { float ev = min(u, vS.z - u), b = smoothstep(0.022, 0.0, ev) * (1.0 - smoothstep(0.02, 0.06, px)); nx += (u < vS.z * 0.5 ? -Ta : Ta) * b * 0.85; c = mix(c, c * 1.35 + 0.02, b * 0.6); }
}
gWN = normalize(nx); gR = ro; diffuseColor.rgb = c;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(gR * roughness, 0.05, 1.0);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = gM;').replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(gWN, 0.0)).xyz);');
  };
  m.customProgramCacheKey = () => 'surf1' + type; m.userData.sig = 'surf' + JSON.stringify(o); return m;
}
