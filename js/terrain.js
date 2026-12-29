// Natural ground: blends two ground scans, rock on steep faces and packed dirt on the track, all in world space.
import * as THREE from 'three';
import { scan, mask, glade } from './tex.js';
import { BEDS } from './trail.js';

export const GROUND = {
  forest: { a: ['forst', 0.36, [0.86, 0.8, 0.72]], b: ['mead', 0.34, [0.62, 0.72, 0.5]], r: ['moss', 0.3, [0.85, 0.85, 0.8]], t: ['trail', 0.5, [1.04, 0.84, 0.66]], mixB: 0.5, steep: [0.62, 0.8], trees: 380, pk: [0.33, 0.212, 0.132] },
  alpine: { a: ['mead', 0.32, [0.95, 1.0, 0.72]], b: ['grass', 0.4, [0.95, 1.0, 0.75]], r: ['rock', 0.22, [0.92, 0.95, 1.0]], t: ['trail', 0.5, [1.1, 0.88, 0.68]], mixB: 0.42, steep: [0.7, 0.86], trees: 250, pk: [0.37, 0.243, 0.15] },
  park: { a: ['grass', 0.4, [0.92, 1.0, 0.7]], b: ['mead', 0.33, [0.95, 1.0, 0.72]], r: ['trail', 0.42, [0.9, 0.84, 0.77]], t: ['trail', 0.46, [0.93, 0.82, 0.7]], mixB: 0.5, steep: [0.6, 0.72], trees: 300 },
  canyon: { a: ['soil', 0.3, [1.02, 0.8, 0.65]], b: ['trail', 0.42, [1.1, 0.87, 0.71]], r: ['rock', 0.16, [1.12, 0.78, 0.61]], t: ['soil', 0.34, [1.1, 0.94, 0.8]], mixB: 0.5, steep: [0.68, 0.88], strata: 1, green: false },
  // pk: colour of the packed track, last: something that lies on everything (shader text, {x0} … {z1} = the edges of the hillside), lane: beaten earth between walls instead of a track
  lava: { a: ['soil', 0.36, [0.16, 0.225, 0.37]], b: ['moss', 0.27, [0.96, 1.08, 0.46]], r: ['rock', 0.17, [0.31, 0.35, 0.46]], t: ['soil', 0.42, [0.33, 0.46, 0.7]], mixB: 0.52, steep: [0.56, 0.74], green: false, pk: [0.125, 0.112, 0.102] },
  sakura: { a: ['grass', 0.4, [1.0, 1.04, 0.9]], b: ['mead', 0.33, [0.86, 1.02, 0.66]], r: ['moss', 0.28, [0.86, 0.9, 0.82]], t: ['trail', 0.5, [1.0, 0.8, 0.63]], mixB: 0.5, steep: [0.6, 0.78], trees: 170, green: false, pk: [0.3, 0.192, 0.12],
    last: '{ vec4 p1 = texture2D(tMask, vTW.xz * 1.9), p2 = texture2D(tMask, vTW.zx * 3.1 + 0.3); float pd = smoothstep(0.42, 0.7, k1.r * 0.5 + k2.g * 0.5) * (1.0 - 0.72 * tw * smoothstep(1.0, 0.3, abs(vT.y))) * smoothstep(0.5, 0.8, N0.y), near = 1.0 - smoothstep(0.01, 0.05, px), dots = smoothstep(0.6, 0.68, p1.g) * 0.8 + smoothstep(0.62, 0.7, p2.b) * 0.8; float pe = clamp(pd * mix(0.34, dots, near), 0.0, 0.9); col = mix(col, vec3(0.78, 0.47, 0.53) * (0.86 + 0.28 * p2.r), pe); }' }, // fallen blossom
  // a village on bare earth, green wherever nobody walks
  barrio: { a: ['grass', 0.4, [1.02, 1.0, 0.7]], b: ['mead', 0.33, [1.08, 1.0, 0.7]], r: ['trail', 0.42, [1.1, 0.82, 0.62]], t: ['trail', 0.46, [1.2, 0.86, 0.62]], mixB: 0.5, steep: [0.6, 0.76], trees: 120, pk: [0.37, 0.212, 0.122] },
  snow: { a: ['mead', 0.32, [0.95, 0.72, 0.6]], b: ['soil', 0.3, [0.36, 0.52, 0.8]], r: ['rock', 0.19, [0.72, 0.86, 1.08]], t: ['trail', 0.46, [0.86, 1.05, 1.3]], mixB: 0.5, steep: [0.62, 0.8], trees: 40, green: false, pk: [0.3, 0.28, 0.27],
    last: '{ float e = abs(vT.y), run = tw * (1.0 - smoothstep(0.34, 0.95, e + (k1.g - 0.5) * 0.7)), lie = k2.b * 0.34 + k1.r * 0.36 + k3.g * 0.3, pack = tw * (1.0 - smoothstep(0.86, 1.06, e + (k1.b - 0.5) * 0.12)), sn = smoothstep(0.24, 0.4, lie + 0.1 - run * 0.3) * smoothstep(0.5, 0.74, N0.y + (k3.r - 0.5) * 0.3 + (k1.b - 0.5) * 0.2); vec3 sc = mix(vec3(0.7, 0.76, 0.85), vec3(0.8, 0.83, 0.88), k1.g) * (0.9 + 0.18 * k3.b); float gv = 0.0; for (int i = 0; i < 3; i++) gv += 1.0 - smoothstep(0.02, 0.07, abs(vT.y - (float(i) - 1.0) * 0.3 - (texture2D(tMask, vec2(vT.z * 0.012, 0.15 + float(i) * 0.3)).b - 0.5) * 0.7)); sc = mix(sc, vec3(0.42, 0.425, 0.45) * (0.78 + 0.44 * k3.g) * (1.0 - 0.16 * min(gv, 1.0)), pack * 0.86); col = mix(col, sc, sn); ro = mix(ro, 0.72, sn); vec2 dr = texture2D(tMask, vTW.xz * vec2(0.11, 0.35)).rg - 0.5; gWN = mix(gWN, N0 + vec3(dr.x, 0.0, dr.y) * 0.22 * (1.0 - run), sn * 0.85); }' },
  fjord: { a: ['mead', 0.32, [0.92, 1.02, 0.6]], b: ['moss', 0.27, [0.96, 1.02, 0.66]], r: ['rock', 0.18, [0.62, 0.68, 0.78]], t: ['trail', 0.46, [1.0, 0.86, 0.72]], mixB: 0.5, steep: [0.64, 0.82], sand: 1, trees: 120, pk: [0.3, 0.212, 0.145], beach: [0.74, 0.68, 0.56],
    last: '{ float oe = min(min(vTW.x - {x0}, {x1} - vTW.x), vTW.z - {z0}) + (k1.r - 0.5) * 60.0; col = mix(vec3(0.127, 0.159, 0.03) * (0.8 + 0.4 * k3.g), col, max(smoothstep(2.0, 46.0, oe), max(stp, smoothstep(1.5, -0.5, vTW.y)))); }' }, // towards its edge the hill takes the green of the mountains
  jungle: { a: ['grass', 0.4, [0.66, 1.02, 0.44]], b: ['forst', 0.36, [0.86, 0.6, 0.4]], r: ['moss', 0.28, [0.62, 0.86, 0.42]], t: ['trail', 0.46, [1.2, 0.86, 0.6]], mixB: 0.56, steep: [0.46, 0.64], green: false, sand: 1, trees: 200, pk: [0.4, 0.242, 0.13], beach: [0.74, 0.6, 0.41] },
  // a lane of beaten earth between walls; down by the river the ground is green
  clay: { a: ['soil', 0.3, [1.24, 0.92, 0.78]], b: ['trail', 0.42, [1.9, 1.6, 1.4]], r: ['rock', 0.17, [1.42, 0.98, 0.76]], t: ['cobl', 0.62, [1.24, 0.94, 0.7]], mixB: 0.5, steep: [0.62, 0.8], green: false, trees: 60, lane: 1,
    last: '{ float oe = min(min(vTW.x - {x0}, {x1} - vTW.x), min(vTW.z - {z0}, {z1} - vTW.z)) + (k1.r - 0.5) * 50.0; col = mix(vec3(0.437, 0.225, 0.112) * (0.8 + 0.4 * k3.g), col, max(smoothstep(2.0, 40.0, oe), stp)); float oa = smoothstep(14.0, 62.0, oe) * smoothstep(11.0, 4.0, vTW.y + (k1.g - 0.5) * 6.0) * smoothstep(0.62, 0.8, N0.y) * (1.0 - tw) * smoothstep(0.3, 0.52, k2.r * 0.5 + k3.g * 0.2 + k1.b * 0.3 + 0.08); if (oa > 0.01) { vec3 gr = textureGrad(mb, vTW.zx * 0.31, gX.zx * 0.31, gY.zx * 0.31).rgb; col = mix(col, vec3(0.11, 0.155, 0.045) * (0.55 + 1.9 * dot(gr, vec3(0.333))) * (0.8 + 0.4 * k3.r), oa * 0.85); } }' },
  coast: { a: ['grass', 0.4, [0.98, 1.0, 0.82]], b: ['mead', 0.33, [1.05, 1.0, 0.8]], r: ['rock', 0.2, [1.12, 1.04, 0.92]], t: ['trail', 0.44, [1.2, 0.98, 0.76]], mixB: 0.45, steep: [0.66, 0.84], sand: 1, trees: 170, pk: [0.44, 0.3, 0.188] },
};
// meadows are never one green: straw coloured patches where the soil is thin
export const DRY = (c) => `{ float dr = smoothstep(0.38, 0.72, k2.r * 0.55 + k1.r * 0.45) * 0.62 + 0.1; ${c} = mix(${c}, dot(${c}, vec3(0.3, 0.55, 0.15)) * vec3(1.42, 1.12, 0.62), dr); }`;
/** open sand between two places along the way: ripples of the wind, the track no more than a darker trace in it. tr: how much of a track (shader text), rip: near enough for ripples */
export const SAND = [0.64, 0.435, 0.245];
export const SANDS = (s, tr) => `{ float z = vTW.z + (k1.r - 0.5) * 44.0, sz = smoothstep(${(s[0] - 15).toFixed(1)}, ${(s[0] + 45).toFixed(1)}, z) * (1.0 - smoothstep(${(s[1] - 45).toFixed(1)}, ${(s[1] + 15).toFixed(1)}, z)); if (sz > 0.004) {
  float run = ${tr}, u = dot(vTW.xz, vec2(0.82, 0.57)) + dot(textureLod(tMask, vTW.xz * 0.013, 3.0).rg - 0.5, vec2(9.0, 5.0)) + dot(textureLod(tMask, vTW.zx * 0.07, 3.0).rg - 0.5, vec2(0.8)), f1 = (1.0 - smoothstep(0.03, 0.13, px)) * (1.0 - 0.85 * run) * smoothstep(0.25, 0.55, k1.b * 0.6 + k2.g * 0.4 + 0.12), f2 = (1.0 - smoothstep(0.12, 0.5, px)) * (1.0 - 0.6 * run), a1 = u * 13.5, a2 = u * 3.1;
  vec3 sc = ${v3(SAND)} * mix(vec3(0.93, 0.9, 0.86), vec3(1.07, 1.07, 1.06), k1.r) * (0.93 + 0.14 * k3.g) * (1.0 - 0.1 * f1 * sin(a1)) * (1.0 - 0.05 * f2 * sin(a2)); sc *= mix(vec3(1.0), vec3(0.58, 0.52, 0.46) * (0.88 + 0.24 * k3.r), run); col = mix(col, sc, sz); ro = mix(ro, 0.94, sz); gDeep = mix(gDeep, 1.0, sz);
  vec2 e = texture2D(tMask, vTW.xz * 0.23).rg - 0.5; gWN = mix(gWN, normalize(vTN) + vec3(0.82, 0.0, 0.57) * (0.2 * f1 * cos(a1) + 0.13 * f2 * cos(a2)) + vec3(e.x, 0.0, e.y) * 0.16, sz); } }`;
// a lane between walls: earth trodden hard, flat stones where it wears
const LANE = (G) => `if (tw > 0.01) {
  float e = abs(vT.y); LAY(ma, na, xz, 0.42, ${v3(G.a[2])}) vec3 c1 = lc * 0.92, n1 = ln; LAY(mt, nt, xz, ${G.t[1].toFixed(3)}, ${v3(G.t[2])}) vec3 c2 = lc, n2 = ln; if (sw > 0.01) { LAYS(ma, na, 0.36, ${v3(G.a[2])}) c1 = mix(c1, lc, sw); n1.z = mix(n1.z, ln.z, sw); }
  c1 = mix(c1, vec3(0.4, 0.262, 0.168) * (0.72 + 0.6 * k3.g) * (0.72 + 0.62 * dot(c1, vec3(0.333)) / 0.3), 0.72 * (1.0 - smoothstep(0.3, 0.95, e + (k1.g - 0.5) * 0.4)) * (1.0 - sw));
  float ro_ = 0.86, sp = smoothstep(0.56, 0.7, k1.r * 0.55 + k3.b * 0.25 + k2.g * 0.2) * (1.0 - smoothstep(0.62, 1.05, e)) * (1.0 - sw); c1 = mix(c1, c2 * (0.8 + 0.3 * k3.r), sp); c1 *= mix(1.0, 0.72, smoothstep(0.9, 1.25, e) * (0.4 + 0.6 * k3.g));
  lc = c1; vec3 tn = vec3(mix(n1.x, n2.x, sp) * 2.0 - 1.0, 0.0, mix(n1.y, n2.y, sp) * 2.0 - 1.0); col += lc * tw; ro += ro_ * tw; gWN += tn * 0.8 * (1.0 - sw) * tw; }`;
const v3 = (c) => `vec3(${c.map((v) => v.toFixed(3)).join(',')})`;
/** o: { snow: height where snow starts, sandY: beach level, clip: the hillside round a track: cut out where the track lies, step: height of the steps in its crags, edge: { x0, x1, z0, z1 } where it turns into the land beyond, sands: where it is open sand, glade: spots of sun in the shade of trees } */
export function terrainMaterial(kind, o = {}) {
  const G = GROUND[kind], last = G.last?.replace(/\{([xz][01])\}/g, (_, k) => (o.edge?.[k] ?? (k[1] === '1' ? 1e4 : -1e4)).toFixed(1)), m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 }), S = { a: scan(G.a[0]), b: scan(G.b[0]), r: scan(G.r[0]), t: scan(G.t[0]) };
  m.onBeforeCompile = (sh) => {
    for (const q of 'abrt') { sh.uniforms['m' + q] = { value: S[q].map }; sh.uniforms['n' + q] = { value: S[q].nr }; } sh.uniforms.tMask = { value: o.glade ? glade() : mask() };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aT; varying vec3 vT, vTW, vTN;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vT = aT; vTW = (modelMatrix * vec4(transformed, 1.0)).xyz; vTN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
uniform sampler2D ma, mb, mr, mt, na, nb, nr, nt, tMask; varying vec3 vT, vTW, vTN; vec3 gWN; float gR; ${o.step ? BEDS : ''}
// a picture laid on from the side: along x, along z, or near the corner between them both
vec4 flank(sampler2D M, vec2 a, vec2 ax, vec2 ay, vec2 b, vec2 bx, vec2 by, float s) { if (s > 0.98) return textureGrad(M, a, ax, ay); if (s < 0.02) return textureGrad(M, b, bx, by); return mix(textureGrad(M, b, bx, by), textureGrad(M, a, ax, ay), s); }
#define LAY(M, N, W, S, C) { lc = textureGrad(M, vTW.W * float(S), gX.W * float(S), gY.W * float(S)).rgb * C; ln = textureGrad(N, vTW.W * float(S), gX.W * float(S), gY.W * float(S)).xyz; }`)
      .replace('#include <map_fragment>', `
vec3 N0 = normalize(vTN), lc, ln; vec3 gX = dFdx(vTW), gY = dFdy(vTW); float px = length(abs(gX) + abs(gY));
vec4 k1 = texture2D(tMask, vTW.xz * 0.037), k2 = texture2D(tMask, vTW.zx * 0.0091 + 0.4), k3 = texture2D(tMask, vTW.xz * 0.31);
vec3 gF = normalize(cross(gX, gY)), gBed = vec3(1.0); float gDeep = 1.0;
${o.step ? `if (vT.y > 0.01) { // crags: flat steps that hold some earth, steep faces between them, dark where a face stands on a step
  float q = vTW.y * ${(1 / o.step).toFixed(4)} + vT.x + (k3.g - 0.5) * 0.12, b = beds(q), p = fract(b), id = floor(b), r = fract(sin(id * 12.9898 + 4.1) * 437.585), r2 = fract(r * 13.7), w = (abs(gX.y) + abs(gY.y)) * ${(1 / o.step).toFixed(4)} * bedsD(q), s = 4.0 * p * (1.0 - p), see = min(1.0, vT.y * 1.4) * (1.0 - smoothstep(0.3, 0.8, w)), e = clamp(w, 0.05, 0.3);
  gBed = mix(vec3(1.0), mix(0.8, 1.16, r) * mix(vec3(1.03, 0.97, 0.92), vec3(0.98, 1.02, 1.07), r2), see); see *= mix(0.45, 1.0, smoothstep(0.3, 0.55, k2.g + (r2 - 0.5) * 0.5)); // every bed has its own colour and hardness
  N0.xz *= mix(1.0, 0.1 + 1.9 * smoothstep(0.06 + 0.16 * r2, 0.5 + 0.2 * r, s), see); N0 = normalize(N0); gDeep = 1.0 - see * (0.42 * smoothstep(0.0, e, p) * (1.0 - smoothstep(e, 0.36, p)) - 0.14 * smoothstep(0.72, 1.0 - e, p) * (1.0 - smoothstep(1.0 - e, 1.0, p))); }` : ''}
// steep earth is seen from the side: patterns laid on from above would run down it as stripes. The side is chosen by the light's normal and by the true face together, or the pattern would smear
float gA = abs(N0.x * gF.x) + 1e-5, side = smoothstep(0.36, 0.64, gA / (gA + abs(N0.z * gF.z))), sw = 1.0 - smoothstep(0.6, 0.8, N0.y);
#define FLANK(M, S) flank(M, vTW.zy * float(S), gX.zy * float(S), gY.zy * float(S), vTW.xy * float(S), gX.xy * float(S), gY.xy * float(S), side)
#define FLANK2(M, S) flank(M, vTW.yz * float(S) + 3.7, gX.yz * float(S), gY.yz * float(S), vTW.yx * float(S) + 3.7, gX.yx * float(S), gY.yx * float(S), side)
#define ACROSS(Q) vec3((Q).x * (1.0 - side), (Q).y, (Q).x * side)
if (sw > 0.01) { k1 = mix(k1, FLANK(tMask, 0.037), sw); k3 = mix(k3, FLANK(tMask, 0.31), sw); }
float stp = 1.0 - smoothstep(${G.steep[0].toFixed(2)}, ${G.steep[1].toFixed(2)}, N0.y + (k1.b - 0.5) * 0.16), mb_ = smoothstep(${(G.mixB - 0.13).toFixed(2)}, ${(G.mixB + 0.13).toFixed(2)}, k2.b * 0.6 + k1.g * 0.4);
vec3 col = vec3(0.0), nn = vec3(0.0); float ro = 0.0, wa = (1.0 - stp) * (1.0 - mb_), wb = (1.0 - stp) * mb_;
${o.clip ? 'if (vT.z < 0.0) discard; const float tw = 0.0;' : 'float tw = clamp(vT.x, 0.0, 1.0); tw = smoothstep(0.34, 0.6, tw + (k1.g - 0.5) * 0.42 + (k3.g - 0.5) * 0.42);'} float keep = 1.0 - tw; wa *= keep; wb *= keep; stp *= keep;
if (wa > 0.01) { LAY(ma, na, xz, ${G.a[1].toFixed(4)}, ${v3(G.a[2])}) col += lc * wa; nn += ln * wa; }
if (wb > 0.01) { LAY(mb, nb, zx, ${G.b[1].toFixed(4)}, ${v3(G.b[2])}) col += lc * wb; nn += ln.yxz * wb; }
${G.green === false ? '' : DRY('col')}
vec2 bend = (nn.xy * 2.0 - (wa + wb)) * 1.0; ro = nn.z; gWN = N0 + vec3(bend.x, 0.0, bend.y);
#define LAYS(M, N, S, C) { lc = FLANK(M, S).rgb * C; ln = FLANK(N, S).xyz; }
if (stp > 0.01) { LAYS(mr, nr, ${G.r[1].toFixed(4)}, ${v3(G.r[2])})
  vec3 l2 = FLANK2(mr, ${(G.r[1] * 0.29).toFixed(4)}).rgb * ${v3(G.r[2])}, n2 = FLANK2(nr, ${(G.r[1] * 0.29).toFixed(4)}).xyz; ${G.r[0] === 'trail' ? 'lc *= mix(1.0, 0.55 + 1.1 * dot(l2, vec3(0.333)), 0.4) * 0.9;' : 'lc = lc * (0.35 + 0.65 * l2 / max(0.15, dot(l2, vec3(0.333)))) * (0.55 + 1.1 * dot(l2, vec3(0.333)));'}
  ${G.strata ? `{ float y = vTW.y + (k1.b - 0.5) * 1.6 + (k2.g - 0.5) * 5.0, b = fract(y * 0.19), b2 = fract(y * 0.061 + 0.3); lc *= mix(vec3(0.72, 0.62, 0.6), vec3(1.16, 1.06, 0.98), smoothstep(0.1, 0.3, b) * (1.0 - smoothstep(0.75, 0.95, b))) * mix(0.85, 1.12, step(0.45, b2)); }` : ''}
  col += lc * gBed * stp; ro += ln.z * stp; vec2 q = (ln.xy + n2.xy * 1.4 - 1.2) * 1.5 * stp; gWN += ACROSS(q); }
${o.snow !== undefined ? `{ float sn = smoothstep(${(o.snow - 60).toFixed(1)}, ${(o.snow + 190).toFixed(1)}, vTW.y + (k1.b - 0.5) * 210.0 + (k2.g - 0.5) * 120.0 + (texture2D(tMask, vTW.xz * 0.019).g - 0.5) * 36.0) * smoothstep(0.5, 0.74, N0.y + (k1.g - 0.5) * 0.2); col = mix(col, vec3(0.86, 0.9, 0.96), sn); ro = mix(ro, 0.6, sn); gWN = mix(gWN, N0, sn * 0.7); }` : ''}
${o.sandY !== undefined ? `{ float sd = 1.0 - smoothstep(${(o.sandY).toFixed(2)}, ${(o.sandY + 1.6).toFixed(2)}, vTW.y + (k1.g - 0.5) * 1.4); sd *= smoothstep(0.75, 0.9, N0.y); col = mix(col, ${v3(G.beach ?? [0.66, 0.53, 0.36])} * (0.85 + 0.3 * k3.g), sd); float wet = 1.0 - smoothstep(${(o.sandY - 2.6).toFixed(2)}, ${(o.sandY - 1.9).toFixed(2)}, vTW.y); col *= 1.0 - 0.45 * wet; ro = mix(ro, 0.95 - 0.6 * wet, sd); }` : ''}
${o.clip ? '' : G.lane ? LANE(G) : `if (tw > 0.01) { // packed dirt: polished lines where the tyres run, loose stones at the edges, cut earth on the faces of jumps
  LAY(mt, nt, xz, ${G.t[1].toFixed(3)}, ${v3(G.t[2])}) vec3 tn = vec3(ln.x * 2.0 - 1.0, 0.0, ln.y * 2.0 - 1.0); if (sw > 0.01) { vec3 c0 = lc, n0 = ln; LAYS(mt, nt, ${G.t[1].toFixed(3)}, ${v3(G.t[2])}) vec2 e = ln.xy * 2.0 - 1.0; tn = mix(tn, ACROSS(e), sw) * (1.0 + 0.5 * sw); lc = mix(c0, lc * 0.86, sw); ln.z = mix(n0.z, ln.z, sw); }
  float l = vT.y, cut = 1.0 - smoothstep(0.35, 0.58, N0.y), mid = (1.0 - smoothstep(0.2, 0.86, abs(l + (k1.g - 0.5) * 0.5))) * (1.0 - cut); lc *= mix(vec3(1.0), vec3(0.82, 0.76, 0.7) * (0.8 + 0.3 * smoothstep(0.35, 0.6, fract(vTW.y * 2.3 + k3.g * 0.9)) + 0.25 * k1.r), cut); float g1 = dot(lc, vec3(0.333)); // nobody rides on a wall: cut earth, in layers
  vec3 packed = ${G.pk ? v3(G.pk) : v3(G.t[2])} * vec3(${G.pk ? '1.0' : kind === 'forest' ? '0.36, 0.285, 0.215' : kind === 'park' ? '0.34, 0.268, 0.205' : kind === 'alpine' ? '0.33, 0.28, 0.225' : kind === 'canyon' ? '0.45, 0.365, 0.295' : '0.42, 0.36, 0.285'}); packed *= (0.78 + 0.5 * k3.g) * mix(0.74, 1.16, smoothstep(0.28, 0.7, k1.r)); packed *= 0.6 + 0.95 * g1; { vec3 mn = textureLod(mt, vec2(0.5), 9.0).rgb * ${v3(G.t[2])}; lc = mix(mn * (0.8 + 0.4 * k3.g), lc, 0.58); } lc = mix(lc, packed, mid * 0.78);
  float groove = 0.0; for (int i = 0; i < 2; i++) { float c0 = (i == 0 ? -0.11 : 0.13) + (texture2D(tMask, vec2(vT.z * 0.011, 0.2 + float(i) * 0.4)).b - 0.5) * 0.55; groove += 1.0 - smoothstep(0.02, 0.055, abs(l - c0)); } groove *= mid; lc *= 1.0 - 0.13 * groove; float kn = step(0.5, fract(vT.z * 7.0 + l * 6.0)); lc *= 1.0 - 0.1 * groove * kn * (1.0 - smoothstep(0.01, 0.04, px));
  col += lc * tw; ro += mix(ln.z, 0.82, mid) * tw; gWN += tn * mix(0.9, 0.55, mid) * tw; }`}
${last ? `{ ${last} }` : ''}
${o.sands ? SANDS(o.sands, o.clip ? '0.0' : 'tw * (1.0 - smoothstep(0.26, 0.58, abs(vT.y) + (k3.g - 0.5) * 0.3))') : ''}
col *= gDeep; col *= mix(0.78, 1.14, k2.b) * mix(0.9, 1.08, k1.g); gR = clamp(max(ro, 0.84${o.sandY !== undefined ? ` - 0.6 * (1.0 - smoothstep(${(o.sandY - 2.6).toFixed(2)}, ${(o.sandY - 1.9).toFixed(2)}, vTW.y))` : ''}), 0.05, 1.0); gWN = normalize(gWN); diffuseColor.rgb = col;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(gR * roughness, 0.05, 1.0);').replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(gWN, 0.0)).xyz);');
  };
  if (o.glade) m.defines.GLADE = 'tMask'; const key = `terrd${kind}${o.glade ? 1 : 0}${o.clip ? 1 : 0}${o.snow ?? ''}${o.sandY ?? ''}s${o.step ?? ''}${o.sands ?? ''}${o.edge ? Object.values(o.edge) : ''}`; m.customProgramCacheKey = () => key; m.userData.sig = key; m.userData.tri = true; return m;
}
