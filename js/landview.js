// How the mountains look: a net that is fine where the eye can tell and coarse where it cannot, and a ground that takes its light,
// its grooves and its loose rock from two pictures of the tile.
import * as THREE from 'three';
import { image, mask, scan } from './tex.js';
import { tile, SIZE } from './land.js';
import { fbm, rng, smoothstep, clamp } from './noise.js';
import { shape, leafMaterial, KIND, twin } from './plants.js';
import { U } from './gfx.js';
import { BEDS } from './trail.js';
import { SAND } from './terrain.js';

export const LAND_TOL = { low: 0.0075, mid: 0.0048, high: 0.003, ultra: 0.0022 };
// ---------------------------------------------------------------- the net
/** o: { cx, cz, hole: {x0,x1,z0,z1}, height(x,z), rest(x,z,t): height if the tile were t high there, r(x,z): 0..1, k, tile, ox, oz, cell, n: cells per side (a power of two), tol: error one may see, as an angle } */
export function landMesh(group, mat, o) {
  const n = o.n, W = n + 1, c = o.cell, x0 = o.cx - n * c / 2, z0 = o.cz - n * c / 2, H = new Float32Array(W * W), E = new Float32Array(W * W), h = o.hole, wide = c > 12 ? 1 : 0, t0 = (x, z) => tile(o.tile, x + o.ox, z + o.oz, wide);
  const deep = (x, z) => Math.min(x - h.x0, h.x1 - x, z - h.z0, h.z1 - z); // how far inside the hole
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { const x = x0 + i * c, z = z0 + j * c, d = deep(x, z); H[j * W + i] = d > 0 ? o.height(x, z) - Math.min(3, 0.3 + d * 0.3) : o.rest(x, z, t0(x, z)) - 0.25; }
  // error of every point if the edge it halves were left straight, seen from the map; a point is never kept without the ones it hangs on
  const own = (i, j, a, b, p, q) => { const x = x0 + i * c, z = z0 + j * c, d = Math.max(70, -deep(x, z)); return Math.abs(H[j * W + i] - (H[b * W + a] + H[q * W + p]) / 2) / d; };
  for (let s = 1; s <= n / 2; s *= 2) {
    const q = s / 2, up = (i, j) => (i >= 0 && j >= 0 && i <= n && j <= n ? E[j * W + i] : 0);
    for (let j = 0; j <= n; j += s) for (let i = (j / s) & 1 ? 0 : s; i <= n; i += 2 * s) { let e = (i / s) & 1 ? own(i, j, i - s, j, i + s, j) : own(i, j, i, j - s, i, j + s); if (s > 1) e = Math.max(e, up(i - q, j - q), up(i + q, j - q), up(i - q, j + q), up(i + q, j + q)); E[j * W + i] = e; }
    for (let j = s; j < n; j += 2 * s) for (let i = s; i < n; i += 2 * s) { const a = ((i - s) / (2 * s)) & 1 ? -s : s, b = ((j - s) / (2 * s)) & 1 ? -s : s; E[j * W + i] = Math.max(own(i, j, i + a, j + b, i - a, j - b), E[j * W + i - s], E[j * W + i + s], E[(j - s) * W + i], E[(j + s) * W + i]); }
  }
  const K = 5, parts = Array.from({ length: K * K }, () => []), tri = (ax, az, bx, bz, cx, cz) => {
    const mx = (ax + bx) >> 1, mz = (az + bz) >> 1; if (Math.abs(ax - cx) + Math.abs(az - cz) > 1 && E[mz * W + mx] > o.tol) { tri(cx, cz, ax, az, mx, mz); tri(bx, bz, cx, cz, mx, mz); return; }
    const inside = (i, j) => deep(x0 + i * c, z0 + j * c) > 0; if (inside(ax, az) && inside(bx, bz) && inside(cx, cz)) return;
    const p = parts[Math.min(K - 1, Math.floor((az + bz + cz) / 3 / n * K)) * K + Math.min(K - 1, Math.floor((ax + bx + cx) / 3 / n * K))]; p.push(az * W + ax, bz * W + bx, cz * W + cx);
  };
  tri(0, 0, n, n, n, 0); tri(n, n, 0, 0, 0, n);
  const no = new Int32Array(W * W).fill(-1); let total = 0;
  for (const p of parts) {
    if (!p.length) continue; const ks = [], ix = new Uint32Array(p.length); p.forEach((k, i) => { if (no[k] < 0) { no[k] = ks.length; ks.push(k); } ix[i] = no[k]; }); for (const k of ks) no[k] = -1;
    const pos = new Float32Array(ks.length * 3), nor = new Float32Array(ks.length * 3), at = new Float32Array(ks.length * 4), e = 4;
    ks.forEach((k, i) => { const gi = k % W, gj = (k - gi) / W, x = x0 + gi * c, z = z0 + gj * c, t = t0(x, z), y = H[k], sx = (o.rest(x + e, z, t) - o.rest(x - e, z, t)) / (2 * e), sz = (o.rest(x, z + e, t) - o.rest(x, z - e, t)) / (2 * e); pos.set([x, y, z], i * 3); at.set([sx, sz, o.r(x, z) * o.k, t], i * 4); const gx = (H[gj * W + Math.min(n, gi + 1)] - H[gj * W + Math.max(0, gi - 1)]) / (2 * c), gz = (H[Math.min(n, gj + 1) * W + gi] - H[Math.max(0, gj - 1) * W + gi]) / (2 * c), l = Math.hypot(gx, 1, gz); nor.set([-gx / l, 1 / l, -gz / l], i * 3); });
    for (let i = 0; i < ix.length; i += 3) { const [a, b, d] = [ix[i], ix[i + 1], ix[i + 2]].map((k) => k * 3); if ((pos[b + 2] - pos[a + 2]) * (pos[d] - pos[a]) - (pos[b] - pos[a]) * (pos[d + 2] - pos[a + 2]) < 0) { const q = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = q; } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('aL', new THREE.BufferAttribute(at, 4)); g.setIndex(new THREE.BufferAttribute(ix, 1)); g.computeBoundingSphere(); const m = new THREE.Mesh(g, mat); m.userData.noAO = true; m.name = 'land'; group.add(m); total += ix.length / 3;
  }
  return total;
}

// ---------------------------------------------------------------- the ground
const ROCKS = { // rock, loose rock, meadow (scan, tint), woods (picture, needles, leaves), how much of the slope they take, colour bands in the rock
  alpine: { rock: [0.238, 0.226, 0.21], loose: [0.33, 0.31, 0.28], lawn: ['mead', [0.95, 1.0, 0.72]], wood: 'firs', fir: [0.05, 0.073, 0.034], leaf: [0.1, 0.13, 0.04], dense: [0.42, 0.58], mix: { fir: 0.93, pine: 0.07 }, size: [0.72, 1.3], steep: [0.6, 0.76], beds: [31, 8.5, 0.8] },
  forest: { rock: [0.2, 0.195, 0.175], loose: [0.25, 0.237, 0.205], lawn: ['mead', [0.8, 0.92, 0.6]], wood: 'mixed', fir: [0.046, 0.068, 0.03], leaf: [0.105, 0.14, 0.036], dense: [0.16, 0.32], mix: { beech: 0.5, oak: 0.16, fir: 0.34 }, size: [0.9, 1.6], steep: [0.52, 0.66] },
  coast: { rock: [0.34, 0.315, 0.268], loose: [0.4, 0.37, 0.31], lawn: ['grass', [1.0, 0.98, 0.76]], wood: 'mixed', fir: [0.062, 0.08, 0.036], leaf: [0.1, 0.12, 0.042], dense: [0.46, 0.62], mix: { pine: 0.55, beech: 0.25, oak: 0.2 }, size: [0.7, 1.25], steep: [0.62, 0.78] },
  // paint: shader text that colours rock (rk) and loose rock (ls), plain: no straw in the meadow, wool: colour of blossom in the woods
  lava: { rock: [0.3, 0.2, 0.13], loose: [0.4, 0.29, 0.18], lawn: ['moss', [0.78, 0.88, 0.42]], steep: [0.72, 0.9], plain: 1,
    paint: '{ float q = k2.r * 0.5 + k1.b * 0.3 + k3.b * 0.08 + fract(vL.w * 0.0023 + 0.2) * 0.22; vec3 h = mix(vec3(0.46, 0.27, 0.13), vec3(0.4, 0.185, 0.13), smoothstep(0.4, 0.5, q)); h = mix(h, vec3(0.27, 0.26, 0.265), smoothstep(0.53, 0.6, q)); h = mix(h, vec3(0.52, 0.43, 0.29), smoothstep(0.62, 0.72, q)); float sh = dot(rk, vec3(0.333)) / 0.21; rk = h * (0.45 + 0.55 * sh); ls = h * 1.12 * mix(1.0, fine, 0.4) * (0.86 + 0.28 * k3.g); }', ash: 1, field: 1 },
  sakura: { rock: [0.22, 0.2, 0.18], loose: [0.27, 0.24, 0.21], lawn: ['grass', [1.0, 1.05, 0.9]], wood: 'mixed', fir: [0.05, 0.076, 0.034], leaf: [0.066, 0.1, 0.036], dense: [0.2, 0.38], mix: { cherry: 0.46, beech: 0.24, fir: 0.3 }, size: [0.75, 1.3], steep: [0.5, 0.64], plain: 1, wool: [1.42, 0.55, 1.75] },
  barrio: { rock: [0.36, 0.31, 0.25], loose: [0.4, 0.34, 0.27], lawn: ['mead', [1.25, 1.02, 0.85]], steep: [0.6, 0.78] },
  snow: { rock: [0.2, 0.195, 0.2], loose: [0.3, 0.3, 0.31], lawn: ['mead', [0.95, 0.75, 0.6]], wood: 'firs', fir: [0.05, 0.07, 0.036], leaf: [0.1, 0.12, 0.05], dense: [0.6, 0.76], mix: { fir: 1 }, size: [0.6, 1.1], steep: [0.6, 0.76], beds: [44, 11, 0.8], plain: 1 },
  fjord: { rock: [0.178, 0.178, 0.186], loose: [0.24, 0.24, 0.236], lawn: ['mead', [0.98, 1.06, 0.6]], steep: [0.6, 0.78], beds: [40, 10, 0.75], beach: [0.74, 0.68, 0.56] },
  jungle: { rock: [0.2, 0.128, 0.078], loose: [0.13, 0.16, 0.05], lawn: ['grass', [0.62, 0.98, 0.4]], wood: 'mixed', fir: [0.05, 0.085, 0.024], leaf: [0.064, 0.112, 0.026], dense: [0.08, 0.26], mix: { beech: 0.55, oak: 0.45 }, size: [0.8, 1.4], steep: [0.3, 0.46], plain: 1, beach: [0.74, 0.6, 0.41] },
  clay: { rock: [0.42, 0.262, 0.165], loose: [0.46, 0.315, 0.21], lawn: ['soil', [1.12, 0.9, 0.8]], steep: [0.62, 0.8], bands: 1, plain: 1 },
  canyon: { rock: [0.38, 0.185, 0.1], loose: [0.42, 0.24, 0.145], lawn: ['soil', [1.02, 0.8, 0.65]], steep: [0.62, 0.8], bands: 1 },
};
// where the woods stand: the same pattern for the trees and for the ground, one point every 16 m, mirrored beyond 4 km
const WN = 256, fold = (v) => { const q = SIZE * 2, u = v - Math.floor(v / q) * q; return u > SIZE ? q - u : u; }, wood = (x, z) => 0.5 + fbm(x * 0.0034 + 11, z * 0.0034, 3) * 0.62 + fbm(x * 0.0125, z * 0.0125 + 5, 3) * 0.42; let WOOD = null;
const woodMap = () => { if (WOOD) return WOOD; const c = SIZE / WN, d = new Uint8Array(WN * WN); for (let j = 0; j < WN; j++) for (let i = 0; i < WN; i++) d[j * WN + i] = clamp(wood((i + 0.5) * c, (j + 0.5) * c), 0, 1) * 255; WOOD = new THREE.DataTexture(d, WN, WN, THREE.RedFormat); WOOD.wrapS = WOOD.wrapT = THREE.MirroredRepeatWrapping; WOOD.magFilter = WOOD.minFilter = THREE.LinearFilter; WOOD.userData.shared = true; WOOD.needsUpdate = true; return WOOD; };
const v3 = (c) => `vec3(${c.map((v) => v.toFixed(4)).join(',')})`;
const SA = (() => { const l = Math.hypot(0.82, 0.57); return [-0.82 / l, 0.57 / l]; })(); // where the sun stands on every map: the tile knows its slopes and its shade in this direction
/** o: { tile, ox, oz, hole: as for the net, trees: height of the tree line, snow: height of the snow line, sandY: beach level } */
export function landMaterial(kind, o) {
  const G = ROCKS[kind], m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 }), R = scan('rock'), A = scan(G.lawn[0]);
  m.defines.NO_BLOB = '';
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { tS: { value: image(o.tile + '_s.webp', false, true, 0.5) }, tX: { value: image(o.tile + '_x.webp', false, true, 0.5) }, mr: { value: R.map }, nr: { value: R.nr }, ma: { value: A.map }, tMask: { value: mask() } }); if (G.wood) Object.assign(sh.uniforms, { tW: { value: image(G.wood + '.webp', false, true, 0.5) }, tC: { value: image(G.wood + '_t.webp', false, true, 0.5) }, tP: { value: woodMap() } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aL; varying vec4 vL; varying vec3 vTW;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vL = aL; vTW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = '#undef USE_SHADOWMAP\n' + sh.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D tS, tX, mr, nr, ma, tMask${G.wood ? ', tW, tC, tP' : ''}; varying vec4 vL; varying vec3 vTW; vec3 gWN; float gRo = 1.0, gLandSun = 1.0, gSky = 1.0; ${BEDS}
// one size of bed in a wall: x how much of a wall there, y the dark foot of each step
vec2 bed(float y, float n, float w) { float q = y * n, p = fract(beds(q)), s = 4.0 * p * (1.0 - p), see = 1.0 - smoothstep(0.3, 0.8, w * n * bedsD(q)); return vec2(mix(1.0, 0.25 + 1.5 * smoothstep(0.22, 0.86, s), see), see * (1.0 - smoothstep(0.02, 0.4, p))); }`)
      .replace('#include <map_fragment>', `
vec2 tu = (vTW.xz + vec2(${o.ox.toFixed(1)}, ${o.oz.toFixed(1)})) * vec2(1.0, -1.0) * ${(1 / SIZE).toFixed(8)}; vec3 s1 = texture2D(tS, tu).rgb, x1 = texture2D(tX, tu).rgb; float dist = length(vTW - cameraPosition), pa = length(dFdx(vTW)), pb = length(dFdy(vTW)), px = max(pa, pb), pm = max(min(pa, pb), px * 0.25);
vec2 ab = s1.gr * 2.0 - 1.0; ab /= sqrt(max(0.05, 1.0 - dot(ab, ab))); vec2 g = vL.xy + vL.z * (ab.x * ${v3([...SA, 0])}.xy + ab.y * ${v3([-SA[1], SA[0], 0])}.xy);
float grow = clamp(vL.z * 5.0, 0.0, 1.0), knob = (x1.r - 0.5) * 2.0 * grow, loose = clamp(x1.b * 1.25 - 0.12, 0.0, 1.0) * grow; vec3 N1 = normalize(vec3(-g.x, 1.0, -g.y));
// a summit in the way of the sun: the height of the horizon towards it, for any hour of the day
gLandSun = clamp((uSunW.y / length(uSunW.xz) - x1.g * 2.4 * vL.z) * 22.0 + 0.5, 0.0, 1.0); gSky = mix(1.0, s1.b * s1.b, grow);
vec4 k1 = texture2D(tMask, vTW.xz * 0.0031), k2 = texture2D(tMask, vTW.zx * 0.00083 + 0.4), k3 = texture2D(tMask, vTW.xz * 0.021 + 0.2); float foot = 0.0;
${G.beds ? `{ // the rock lies in beds: ledges that hold grass and gravel, walls between them
  float y = vL.w + (k1.b - 0.5) * 34.0 + (k3.b - 0.5) * 5.0 + knob * 2.5, w = abs(dFdx(vL.w)) + abs(dFdy(vL.w)), st = (1.0 - smoothstep(0.66, 0.9, N1.y)) * grow * smoothstep(0.3, 0.58, k1.g * 0.55 + k3.r * 0.45); vec2 a = bed(y, ${(1 / G.beds[0]).toFixed(4)}, w), b = bed(y + 3.0, ${(1 / G.beds[1]).toFixed(4)}, w); N1.xz *= mix(1.0, a.x * mix(1.0, b.x, 0.45), st * ${G.beds[2].toFixed(2)}); N1 = normalize(N1); foot = st * (0.6 * a.y + 0.4 * b.y); }` : ''}
float bare = 1.0 - smoothstep(${G.steep[0].toFixed(2)}, ${G.steep[1].toFixed(2)}, N1.y + (k1.b - 0.5) * 0.16 - max(0.0, knob) * 0.1);
// rock: two sizes of its own grain, from the side. Read only where it shows and while a pixel is smaller than the grain: further off both are nothing but their mean
vec3 aN = pow(abs(N1), vec3(5.0)); float wx = aN.x / (aN.x + aN.z + 1e-5), n1 = 1.0 - smoothstep(1.5, 3.0, pm), n2 = 1.0 - smoothstep(0.32, 0.64, pm); vec2 pz = vTW.zy, pxy = vTW.xy, b1 = vec2(0.0), b2 = vec2(0.0); vec3 rm = textureLod(mr, vec2(0.5), 9.0).rgb, r1 = rm, r2 = rm; bool rocky = bare > 0.003 || loose + (k3.g - 0.5) * 0.5 > 0.05;
{ vec2 ax = dFdx(pz), ay = dFdy(pz), cx = dFdx(pxy), cy = dFdy(pxy);
  if (rocky && n1 > 0.0) { r1 = vec3(0.0);
    if (wx > 0.02) { r1 += wx * textureGrad(mr, pz * 0.027, ax * 0.027, ay * 0.027).rgb; b1 += wx * n1 * (textureGrad(nr, pz * 0.027, ax * 0.027, ay * 0.027).xy - 0.5); }
    if (wx < 0.98) { r1 += (1.0 - wx) * textureGrad(mr, pxy * 0.027, cx * 0.027, cy * 0.027).rgb; b2 += (1.0 - wx) * n1 * (textureGrad(nr, pxy * 0.027, cx * 0.027, cy * 0.027).xy - 0.5); } }
  if (rocky && n2 > 0.0) { r2 = vec3(0.0);
    if (wx > 0.02) r2 += wx * textureGrad(mr, pz.yx * 0.104 + 0.3, ax.yx * 0.104, ay.yx * 0.104).rgb;
    if (wx < 0.98) r2 += (1.0 - wx) * textureGrad(mr, pxy.yx * 0.104 + 0.3, cx.yx * 0.104, cy.yx * 0.104).rgb; } }
float grain = mix(1.0, dot(r1, vec3(0.333)) / dot(rm, vec3(0.333)), n1), fine = mix(1.0, dot(r2, vec3(0.333)) / dot(rm, vec3(0.333)), n2);
float ink = 0.0; { vec2 q = vec2(wx > 0.5 ? vTW.z : vTW.x, vTW.y), dx = wx > 0.5 ? dFdx(vTW.zy) : dFdx(vTW.xy), dy = wx > 0.5 ? dFdy(vTW.zy) : dFdy(vTW.xy); const vec2 z = vec2(0.019, 0.0021); if (bare > 0.003) ink = smoothstep(0.5, 0.74, textureGrad(tMask, q * z, dx * z, dy * z).g) * (1.0 - smoothstep(0.5, 0.78, N1.y)); } // water leaves dark streaks on the walls
vec3 rk = ${v3(G.rock)} * mix(1.0, grain, 0.55) * mix(1.0, fine, 0.45); rk *= (1.0 + 0.62 * knob) * (1.0 - 0.42 * ink) * (1.0 - 0.36 * foot); rk *= mix(vec3(1.05, 1.0, 0.94), vec3(0.93, 0.99, 1.06), smoothstep(0.3, 0.7, k2.g)) * (0.86 + 0.28 * k1.r);
{ float y = vL.w + (k1.b - 0.5) * 14.0 + (k3.b - 0.5) * 3.0; ${G.bands ? `float b = fract(y * 0.0151 + 0.1), c = fract(y * 0.047), e = fract(y * 0.137 + 0.3); rk *= mix(vec3(0.78, 0.66, 0.62), vec3(1.2, 1.12, 1.02), smoothstep(0.02, 0.12, b) * (1.0 - smoothstep(0.5, 0.62, b))) * mix(vec3(0.86, 0.8, 0.78), vec3(1.1), smoothstep(0.15, 0.3, c) * (1.0 - smoothstep(0.7, 0.85, c))) * (0.9 + 0.2 * smoothstep(0.3, 0.5, e) * (1.0 - smoothstep(0.8, 0.95, e))); rk = mix(rk, vec3(0.62, 0.46, 0.33) * grain, 0.55 * smoothstep(0.70, 0.74, b) * (1.0 - smoothstep(0.80, 0.84, b)));` : 'float b = fract(y * 0.021), c = fract(y * 0.071 + 0.4); rk *= 0.9 + 0.16 * smoothstep(0.1, 0.3, b) * (1.0 - smoothstep(0.6, 0.9, b)) + 0.1 * smoothstep(0.2, 0.4, c) * (1.0 - smoothstep(0.7, 0.9, c));'} }
vec3 ls = ${v3(G.loose)} * mix(1.0, fine, 0.5) * (0.88 + 0.24 * k3.g);
${G.paint || ''}
vec3 lw = texture2D(ma, vTW.xz * 0.0165).rgb * ${v3(G.lawn[1])}; lw = mix(textureLod(ma, vec2(0.5), 9.0).rgb * ${v3(G.lawn[1])}, lw, 0.55);
${G.plain ? 'lw *= 1.0 + 0.3 * knob;' : kind === 'canyon' ? 'lw *= mix(vec3(1.0), vec3(0.86, 0.9, 0.78), smoothstep(0.45, 0.75, k1.g));' : 'lw = mix(lw, dot(lw, vec3(0.3, 0.55, 0.15)) * vec3(1.42, 1.12, 0.62), smoothstep(0.34, 0.75, k2.r * 0.55 + k1.r * 0.45) * 0.62 + 0.08 + 0.3 * loose); lw *= 1.0 + 0.3 * knob;'} lw *= mix(0.8, 1.12, k2.b);
${G.field ? `lw = mix(vec3(0.062, 0.055, 0.052) * (0.75 + 0.5 * k3.g), lw, smoothstep(0.39, 0.65, texture2D(tMask, vTW.zx * 0.0091 + 0.4).b * 0.6 + texture2D(tMask, vTW.xz * 0.037).g * 0.4)); // moss and bare lava lie in the same patches as beside the track` : ''}
float ld = smoothstep(0.42, 0.72, loose + (k3.g - 0.5) * 0.5 + (fine - 1.0) * 0.3) * (1.0 - bare); vec3 col = mix(mix(lw, ls, ld), rk, bare); vec3 up = N1; float rough = 0.96;
gWN = N1; { vec2 q = (wx > 0.5 ? vec2(0.0) : b2) ; gWN += (vec3(0.0, b1.y, b1.x) + vec3(b2.x, b2.y, 0.0)) * (1.5 * bare + 0.6 * ld); }
${G.wood ? `{ // woods. Each tree has a number: thin them out and single ones stay, not half ones
  float tl = 1.0 - smoothstep(${(o.trees - 80).toFixed(1)}, ${(o.trees + 45).toFixed(1)}, vTW.y + (k1.b - 0.5) * 110.0), dh = max(max(${o.hole.x0.toFixed(1)} - vTW.x, vTW.x - ${o.hole.x1.toFixed(1)}), max(${o.hole.z0.toFixed(1)} - vTW.z, vTW.z - ${o.hole.z1.toFixed(1)}));
  float th = tl * smoothstep(${G.dense[0].toFixed(2)}, ${G.dense[1].toFixed(2)}, texture2D(tP, (vTW.xz + vec2(${o.ox.toFixed(1)}, ${o.oz.toFixed(1)})) * ${(1 / SIZE).toFixed(8)}).r + (k1.g - 0.5) * 0.2 + (k3.r - 0.5) * 0.12) * (1.0 - smoothstep(0.42, 0.7, loose)) * smoothstep(${(G.steep[0] - 0.02).toFixed(2)}, ${(G.steep[1] + 0.02).toFixed(2)}, N1.y) * smoothstep(2.0, 70.0, dh + (k3.g - 0.5) * 30.0);
  // a steep slope in front of us shows its trees from the side, row above row; anything else shows crowns from above
  float fr = smoothstep(0.5, 0.85, abs(dot((vTW.xz - cameraPosition.xz) / dist, N1.xz / max(length(N1.xz), 1e-4)))) * (1.0 - smoothstep(0.84, 0.94, N1.y));
  vec2 q = wx > 0.5 ? pz : pxy, qx = wx > 0.5 ? dFdx(pz) : dFdx(pxy), qy = wx > 0.5 ? dFdy(pz) : dFdy(pxy), cx = dFdx(vTW.xz), cy = dFdy(vTW.xz);
  if (th > 0.004) { vec3 w = vec3(0.0); if (fr > 0.01) w += fr * textureGrad(tW, q * 0.0125, qx * 0.0125, qy * 0.0125).rgb; if (fr < 0.99) w += (1.0 - fr) * textureGrad(tC, vTW.xz * 0.0125, cx * 0.0125, cy * 0.0125).rgb; float s = clamp(px * 0.1, 0.06, 0.5), on = smoothstep(w.g - s, w.g + s, th * (1.0 + 2.0 * s) - s);
    vec3 tr = mix(${v3(G.fir)}, ${v3(G.leaf)}, w.b) * (w.r * 3.1) * (0.8 + 0.4 * w.g)${G.wool ? ` * mix(vec3(1.0), ${v3(G.wool)} * 6.4, smoothstep(0.44, 0.56, k3.b * 0.5 + k1.g * 0.5) * w.b)` : ''} * mix(vec3(0.92, 1.0, 0.95), vec3(1.12, 1.04, 0.82), k1.r) * (0.75 + 0.5 * k2.g); col = mix(col, tr, on); gWN = mix(gWN, normalize(N1 + vec3(0.0, 0.45, 0.0)), on); bare *= 1.0 - on; } }` : ''}
${G.ash && o.peak ? `float gAsh = 0.0; { vec2 q = vTW.xz - vec2(${o.peak.x.toFixed(1)}, ${o.peak.z.toFixed(1)}); gAsh = smoothstep(${(o.peak.r * 1.05).toFixed(1)}, ${(o.peak.r * 0.62).toFixed(1)}, length(q) + (k1.g - 0.5) * 260.0 + (k3.r - 0.5) * 60.0); col = mix(col, vec3(0.052, 0.047, 0.046) * (0.7 + 0.6 * k3.g) * mix(1.0, fine, 0.6), gAsh); rough = mix(rough, 0.9, gAsh); }` : ''} // a cone of black ash
${o.snow !== undefined ? `{ float sn = ${G.ash && o.peak ? '(1.0 - gAsh) * ' : ''}smoothstep(${(o.snow - 45).toFixed(1)}, ${(o.snow + 75).toFixed(1)}, vTW.y + (k1.b - 0.5) * 120.0 - knob * 45.0 + (k3.g - 0.5) * 30.0) * smoothstep(0.47, 0.6, N1.y - knob * 0.17 + (fine - 1.0) * 0.12 + (k3.b - 0.5) * 0.1); col = mix(col, vec3(0.84, 0.88, 0.94), sn); gWN = normalize(mix(gWN, N1, sn)); rough = mix(rough, 0.7, sn); }` : ''}
${o.sandY !== undefined ? `{ float sd = (1.0 - smoothstep(${o.sandY.toFixed(2)}, ${(o.sandY + 1.6).toFixed(2)}, vTW.y + (k3.g - 0.5) * 1.4)) * smoothstep(0.75, 0.9, N1.y); col = mix(col, ${v3(G.beach ?? [0.66, 0.53, 0.36])} * (0.85 + 0.3 * k3.g), sd); float wet = 1.0 - smoothstep(${(o.sandY - 2.6).toFixed(2)}, ${(o.sandY - 1.9).toFixed(2)}, vTW.y); col *= 1.0 - 0.45 * wet; rough = mix(rough, 0.95 - 0.6 * wet, sd); }` : ''}
${o.sands ? `{ float z = vTW.z + (k3.g - 0.5) * 50.0, dh = max(max(${o.hole.x0.toFixed(1)} - vTW.x, vTW.x - ${o.hole.x1.toFixed(1)}), max(${o.hole.z0.toFixed(1)} - vTW.z, vTW.z - ${o.hole.z1.toFixed(1)})), sz = smoothstep(${(o.sands[0] - 15).toFixed(1)}, ${(o.sands[0] + 45).toFixed(1)}, z) * (1.0 - smoothstep(${(o.sands[1] - 45).toFixed(1)}, ${(o.sands[1] + 15).toFixed(1)}, z)) * (1.0 - smoothstep(640.0, 1100.0, dh)); col = mix(col, ${v3(SAND)} * (0.9 + 0.2 * k3.r), sz); rough = mix(rough, 0.95, sz); gWN = mix(gWN, N1, sz); }` : ''}
gWN = normalize(gWN); gRo = rough; diffuseColor.rgb = max(col, 0.0);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRo;').replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(gWN, 0.0)).xyz);')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= gLandSun; reflectedLight.directSpecular *= gLandSun; reflectedLight.indirectDiffuse *= gSky; reflectedLight.indirectSpecular *= gSky * 0.6;');
  };
  const key = `land${kind}${o.tile}${o.ox}|${o.oz}|${o.trees}|${o.snow}|${o.sandY}|${o.sands ?? ''}|${Object.values(o.hole).map((v) => v.toFixed(1))}`; m.customProgramCacheKey = () => key; m.userData.sig = key; return m;
}

// ---------------------------------------------------------------- the trees
const PICK = (mix, r) => { for (const k in mix) if ((r -= mix[k]) < 0) return k; return Object.keys(mix)[0]; };
/** Trees on the slopes behind the near ground: pictures that turn to the camera, as the near woods show them from far away. A summit takes their sun.
    o: as for net and ground, and time, from: m inside the hole where they begin, reach: share of the usual distance, skip(x, z) */
export function landWoods(group, kind, Q, o) {
  const G = ROCKS[kind]; if (!G.wood) return; const b = o.hole, far = { low: 230, mid: 360, high: 640, ultra: 800 }[Q] * (o.reach ?? 1), st = { low: 14.5, mid: 11.5, high: 8.6, ultra: 7.6 }[Q], from = -(o.from ?? 0), R = rng(77), by = new Map(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), m = new THREE.Matrix4(), v = new THREE.Vector3(), z3 = new THREE.Vector3(), col = new THREE.Color(), e = 6;
  const away = (x, z) => { const dx = Math.max(b.x0 - x, x - b.x1), dz = Math.max(b.z0 - z, z - b.z1); return dx > 0 && dz > 0 ? Math.hypot(dx, dz) : Math.max(dx, dz); }, y = (x, z) => (away(x, z) < 0 ? o.height(x, z) : o.rest(x, z, tile(o.tile, x + o.ox, z + o.oz)));
  for (let gz = b.z0 - far; gz < b.z1 + far; gz += st) for (let gx = b.x0 - far; gx < b.x1 + far; gx += st) {
    const x = gx + (R() - 0.5) * st * 0.95, z = gz + (R() - 0.5) * st * 0.95, d = away(x, z), r1 = R(), r2 = R(), r3 = R(), r4 = R(); if (d < from || d > far) continue;
    const w = smoothstep(G.dense[0], G.dense[1], wood(fold(x + o.ox), fold(z + o.oz)) + (r1 - 0.5) * 0.12) * (1 - 0.62 * smoothstep(0.2, 1, d / far)); if (r2 > w * 0.92 + 0.012 || o.skip?.(x, z)) continue;
    const h = y(x, z); if (h + (r3 - 0.5) * 70 > o.trees || (o.sandY !== undefined && h < o.sandY + 3)) continue; const nx = (y(x + e, z) - y(x - e, z)) / (2 * e), nz = (y(x, z + e) - y(x, z - e)) / (2 * e); if (1 / Math.hypot(nx, 1, nz) < (G.steep[0] + G.steep[1]) / 2 || Math.hypot(y(x + 18, z) - y(x - 18, z), y(x, z + 18) - y(x, z - 18)) / 36 > 0.92) continue;
    const [k, tone] = twin(PICK(G.mix, r4)); (by.get(k) || by.set(k, []).get(k)).push( // one draw per picture: two triangles each cost less than sorting out who is in view
      x, h, z, G.size[0] + R() * (G.size[1] - G.size[0]), o.r(x, z) * o.k, tone);
  }
  const mats = {}, one = (k) => { if (mats[k]) return mats[k]; const K = KIND[k], map = image(K.bb, true, false), m = mats[k] = leafMaterial(map, o.time, 0.004, 2.5, { color: K.far ?? K.col, ctr: K.ctr, glow: 0.4, ...K.more, board: K.board, vertexColors: false }), f = m.onBeforeCompile, key = m.customProgramCacheKey(); m.defines.NO_BLOB = '';
    m.onBeforeCompile = (sh) => { f(sh); sh.uniforms.tS = { value: image(o.tile + '_s.webp', false, true, 0.5) }; sh.uniforms.tX = { value: image(o.tile + '_x.webp', false, true, 0.5) }; sh.uniforms.uSunW = U.uSunW;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform sampler2D tS, tX; uniform vec3 uSunW; attribute float aG; varying vec3 vLS;').replace('#include <project_vertex>', `#include <project_vertex>
 { vec2 tu = (instanceMatrix[3].xz + vec2(${o.ox.toFixed(1)}, ${o.oz.toFixed(1)})) * vec2(1.0, -1.0) * ${(1 / SIZE).toFixed(8)}; float hz = textureLod(tX, tu, 1.0).g, sk = textureLod(tS, tu, 1.0).b; vLS = vec3(clamp((uSunW.y / length(uSunW.xz) - hz * 2.4 * aG) * 22.0 + 0.5, 0.0, 1.0), mix(1.0, sk * sk, clamp(aG * 5.0, 0.0, 1.0)), position.y * ${(1 / K.board.h).toFixed(4)}); }`);
      sh.fragmentShader = '#undef USE_SHADOWMAP\n' + sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLS;').replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= mix(0.4, 1.0, smoothstep(0.0, 0.6, vLS.z));').replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directDiffuse *= vLS.x; reflectedLight.directSpecular *= vLS.x; reflectedLight.indirectDiffuse *= vLS.y; reflectedLight.indirectSpecular *= vLS.y;'); };
    m.customProgramCacheKey = () => `${key}far${o.tile}${o.ox}|${o.oz}`; return m; };
  let total = 0; for (const [k, l] of by) {
    const n = l.length / 6, g = shape(k + 3)[0].clone(), im = new THREE.InstancedMesh(g, one(k), n), aG = new Float32Array(n); total += n;
    for (let i = 0; i < n; i++) { const [x, h, z, f, a, tone] = l.slice(i * 6, i * 6 + 6); q.setFromAxisAngle(up, R() * 6.283); im.setMatrixAt(i, m.compose(v.set(x, h - 0.2 * f, z), q, z3.set(f, f * (0.9 + R() * 0.28), f))); col.setHSL(0.19 + R() * 0.08, 0.35 + R() * 0.25, 0.74 + R() * 0.18); if (tone) col.setRGB(col.r * tone[0], col.g * tone[1], col.b * tone[2]); if (k === 'cherry') col.setRGB(0.95, 0.86 + 0.1 * R(), 0.9); im.setColorAt(i, col); aG[i] = a; }
    g.userData = {}; g.setAttribute('aG', new THREE.InstancedBufferAttribute(aG, 1)); im.computeBoundingSphere(); im.computeBoundingBox(); im.userData.noAO = true; im.name = 'landtrees'; group.add(im);
  }
  return total;
}
