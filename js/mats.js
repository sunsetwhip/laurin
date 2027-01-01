// Surfaces from photo scans: ramps and ground (projected from three sides) and building fronts with real window depth.
import * as THREE from 'three';
import * as P from './park.js';
import { scan, mask } from './tex.js';
import { PLANKS, HASH, ACCENT } from './boards.js';
import { SURF, wear } from './surf.js';
import { RAIN } from './env.js';

const f = (v) => (Number.isInteger(v) ? v + '.0' : String(v));
const v3 = (c) => `vec3(${c.map(f).join(',')})`;
// painted markings per map -> GLSL
export function paintGLSL(list) {
  const L = [], at = (r, w, t) => L.push(`if (max(abs(p.x - ${f(+((r[0] + r[1]) / 2).toFixed(4))}) - ${f(+((r[1] - r[0]) / 2 + w).toFixed(4))}, abs(p.y - ${f(+((r[2] + r[3]) / 2).toFixed(4))}) - ${f(+((r[3] - r[2]) / 2 + w).toFixed(4))}) < 0.0) ${t}`);
  for (const it of list) {
    const r = it.r ? `vec4(${it.r.map(f).join(',')})` : '';
    if (it.k === 'deck') at(it.r, 0.01, `deck = max(deck, zBox(p, ${r}, 0.004));`);
    else if (it.k === 'tint') at(it.r, 1.6, `t = mix(t, ${v3(it.c)}, zBox(p, ${r}, 1.5));`);
    else if (it.k === 'asphalt') at(it.r, 0.03, `asph = max(asph, zBox(p, ${r}, 0.02));`);
    else if (it.k === 'brick') at(it.r, 0.03, `band = max(band, zBox(p, ${r}, 0.02));`);
    else if (it.k === 'stripes') at(it.r, 0.03, `{ vec4 b = ${r}; float m = zBox(p, b, 0.02); float q = (p.y - b.z) / (b.w - b.z); vec3 sc = q < 0.333 ? vec3(1.0, 0.55, 0.18) : q < 0.666 ? vec3(1.0, 0.27, 0.42) : vec3(0.55, 0.3, 0.85); pc = mix(pc, sc * 0.8, m); paint = max(paint, m); }`);
    else if (it.k === 'ring') at([it.c[0] - it.R - (it.w || 0), it.c[0] + it.R + (it.w || 0), it.c[1] - it.R - (it.w || 0), it.c[1] + it.R + (it.w || 0)], 0.04, `{ float rr = length(p - vec2(${f(it.c[0])}, ${f(it.c[1])})); float m = 1.0 - smoothstep(${f(it.w / 2)}, ${f(it.w / 2 + 0.02)}, abs(rr - ${f(it.R)})); pc = mix(pc, ${v3(it.col)} * 0.85, m); paint = max(paint, m); }`);
    else if (it.k === 'sun') at([it.c[0] - it.R - (it.w || 0), it.c[0] + it.R + (it.w || 0), it.c[1] - it.R - (it.w || 0), it.c[1] + it.R + (it.w || 0)], 0.04, `{ vec2 q = p - vec2(${f(it.c[0])}, ${f(it.c[1])}); float r = length(q), ar = atan(q.y, q.x) * 16.0 / 6.28318; float ray = smoothstep(0.46, 0.5, abs(fract(ar) - 0.5) * 2.0); vec3 c = r < ${f(it.R * 0.36)} ? ${v3(it.a)} : mix(${v3(it.a)}, ${v3(it.b)}, ray); float m = (1.0 - smoothstep(${f(it.R - 0.02)}, ${f(it.R + 0.02)}, r)) * step(0.07 * ${f(it.R)}, abs(r - ${f(it.R * 0.42)})); pc = mix(pc, c * 0.85, m); paint = max(paint, m); }`);
    else if (it.k === 'wave') at(it.r, 0.03, `{ vec4 b = ${r}; float m = zBox(p, b, 0.02); float q = (p.y - b.z) / (b.w - b.z) * 4.0 + 0.55 * sin(p.x * 0.42) + 0.22 * sin(p.x * 1.05 + 1.3); vec3 c = q < 1.0 ? ${v3(it.cs[0])} : q < 2.0 ? ${v3(it.cs[1])} : q < 3.0 ? ${v3(it.cs[2])} : ${v3(it.cs[3])}; float ln = smoothstep(0.03, 0.05, abs(q - floor(q + 0.5))); c = mix(vec3(0.97), c, ln); pc = mix(pc, c * 0.85, m); paint = max(paint, m); }`);
    else if (it.k === 'lane') { // coloured bands that wander along a lane, their borders breathe; o.cs: outer and inner band on one side, inner and outer on the other
      const e = [[-6.9, 0.31, 0.047, 0.6], [-4.75, 0.42, 0.071, 2.1], [-2.75, 0.5, 0.055, 4.0], [2.75, 0.5, 0.064, 1.1], [4.75, 0.42, 0.052, 3.2], [6.9, 0.31, 0.043, 5.0]].map(([a, b, q, w]) => `${f(a)} + ${f(b)} * sin(p.y * ${f(q)} + ${f(w)})`), C = it.cs.map((c) => v3(c));
      at(it.r, 0.1, `{ float u = p.x - 1.5 * sin(p.y * 0.0537 + 0.4) - 0.6 * sin(p.y * 0.121 + 2.0), g = max(gPx * 0.6, 0.012), a = ${e[0]}, b = ${e[1]}, c = ${e[2]}, d = ${e[3]}, e = ${e[4]}, h = ${e[5]};
   vec3 k = u < b ? ${C[0]} : u < 0.0 ? ${C[1]} : u < e ? ${C[2]} : ${C[3]}; float m = (smoothstep(a - g, a + g, u) - smoothstep(c - g, c + g, u)) + (smoothstep(d - g, d + g, u) - smoothstep(h - g, h + g, u)), l = min(min(min(abs(u - a), abs(u - b)), min(abs(u - c), abs(u - d))), min(abs(u - e), abs(u - h))), w = 0.055, n = (1.0 - smoothstep(w - g, w + g, l)) * min(1.0, 0.11 / g);
   k = mix(k * 0.92, vec3(0.93, 0.9, 0.83), n); m = max(m, n); pc = mix(pc, k, m); paint = max(paint, m); }`); }
    else if (it.k === 'dash') at(it.r, 0.02, `{ float m = zBox(p, ${r}, 0.01) * step(0.5, fract(${it.dir === 'z' ? 'p.y' : 'p.x'} / 6.0)); pc = mix(pc, vec3(0.85, 0.68, 0.2), m); paint = max(paint, m); }`);
    else if (it.k === 'kerb') at(it.r, 0.36, `{ vec4 b = ${r}; vec2 q = max(b.xz - p, p - b.yw); float d = ${it.dir === 'z' ? 'q.x' : 'q.y'}, s = ${it.dir === 'z' ? 'p.y' : 'p.x'}, w = step(${it.dir === 'z' ? 'q.y' : 'q.x'}, 0.0), m = step(0.0, d) * step(d, 0.3) * w; kerb = max(kerb, m); kj = mix(kj, min(fract(s), 1.0 - fract(s)), m); kd = mix(kd, d, m); kh = mix(kh, fract(sin(floor(s) * 12.9898) * 43758.5453), m); gut = max(gut, step(-0.34, d) * step(d, 0.0) * w * (0.75 + 0.25 * step(d, -0.02))); }`);
    else if (it.k === 'bays') at(it.r, 0.02, `{ vec4 b = ${r}; float m = zBox(p, b, 0.01), s = (${it.dir === 'z' ? 'p.y - b.z' : 'p.x - b.x'}) / 6.1, d = ${it.dir === 'z' ? 'p.x' : 'p.y'} * ${f(it.side)}, e = ${it.dir === 'z' ? (it.side > 0 ? 'b.x' : 'b.y') : (it.side > 0 ? 'b.z' : 'b.w')} * ${f(it.side)}; m *= max(step(abs(fract(s + 0.5) - 0.5) * 6.1, 0.05), step(d - e, 0.1) * step(0.5, fract(s * 6.0))); pc = mix(pc, vec3(0.86), m); paint = max(paint, m); }`);
    else if (it.k === 'zebra') at(it.r, 0.02, `{ float m = zBox(p, ${r}, 0.01) * step(0.5, fract(${it.dir === 'x' ? 'p.x' : 'p.y'} / 1.2)); pc = mix(pc, vec3(0.85), m); paint = max(paint, m); }`);
  }
  return `float gPx = 0.0, gDeck, kerb = 0.0, kj = 0.5, kd = 0.15, kh = 0.5, gut = 0.0; float zBox(vec2 p, vec4 b, float f){ return smoothstep(b.x - f, b.x + f, p.x) * (1.0 - smoothstep(b.y - f, b.y + f, p.x)) * smoothstep(b.z - f, b.z + f, p.y) * (1.0 - smoothstep(b.w - f, b.w + f, p.y)); }
void zones(vec2 p, inout vec3 t, inout vec3 pc, inout float paint, inout float band, inout float asph){ float deck = 0.0;
  ${L.join('\n  ')}
 gDeck = deck; }`;
}
let signs = null; // made-up shops for the ground floors
function signAtlas() {
  if (signs) return signs; const c = document.createElement('canvas'); c.width = 1024; c.height = 512; const g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle';
  [['BÄCKEREI ROSSO', '#6b2a1c', '#f3e2c0', '700 38px Georgia, serif'], ['KANTENWERK', '#16191d', '#f2f2ee', 'italic 900 42px "Barlow Condensed", sans-serif'], ['Café Morgenrot', '#e8dcc6', '#40291c', 'italic 600 40px Georgia, serif'], ['OPTIK LINDT & SOHN'.replace('LINDT', 'BRANDT'), '#23384a', '#dfe9ee', '600 34px Inter, sans-serif'], ['BLUMEN AM ECK', '#2e4a35', '#efe9d2', '600 38px Georgia, serif'], ['NORDLICHT', '#0f4d47', '#e9fff8', 'italic 900 44px "Barlow Condensed", sans-serif'], ['PLATTEN 33', '#b5a13a', '#1b1a14', '900 42px "Barlow Condensed", sans-serif'], ['WASCHSALON', '#d9dcdc', '#1d4f7a', '700 36px Inter, sans-serif']].forEach(([t, b, f0, ft], k) => { g.fillStyle = b; g.fillRect(0, k * 64, 1024, 64); g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, k * 64 + 58, 1024, 6); g.fillStyle = f0; g.font = ft; g.fillText(t, 512, k * 64 + 32); });
  signs = new THREE.CanvasTexture(c); signs.colorSpace = THREE.SRGBColorSpace; signs.anisotropy = 8; signs.userData.shared = true; return signs;
}
const PARS = `
uniform sampler2D tMap, tNR, tMask; uniform float tScale, tNStr; varying vec3 vTW; varying vec3 vTN;
vec4 gA; vec3 gNR; vec3 gWN; float gR;`;
const base = (m, set, o, decl, colour, extra) => {
  m.userData.tri = true;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.tMap = { value: set.map }; sh.uniforms.tNR = { value: set.nr }; sh.uniforms.tMask = { value: mask() }; sh.uniforms.tScale = { value: o.scale }; sh.uniforms.tNStr = { value: o.normal }; extra?.(sh);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTW; varying vec3 vTN;' + (o.vsPars || '')).replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n { vec4 tw_ = vec4(transformed, 1.0); vec3 tn_ = objectNormal;\n#ifdef USE_INSTANCING\n tw_ = instanceMatrix * tw_; tn_ = mat3(instanceMatrix) * tn_;\n#endif\n vTW = (modelMatrix * tw_).xyz; vTN = normalize(mat3(modelMatrix) * tn_); }' + (o.vs || ''));
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + PARS + decl).replace('#include <map_fragment>', colour)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(gR * roughness, 0.03, 1.0);').replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(gWN, 0.0)).xyz);');
  };
  return m;
};
/** kind: 'conc' (slabs, stains, wear), 'wood' (ply panels, screws, scuffs), 'plain' */
export function triMaterial(name, { scale = 0.5, color = 0xffffff, roughness = 1, normal = 0.8, kind = 'plain', joints = false, tiles = false, metalness = 0, envI = 1, zones = null, panel = 1.22, axis = 0, geo = false, tileS = 4, slab = null, pool = null } = {}) {
  const m = new THREE.MeshStandardMaterial({ color, roughness, metalness, envMapIntensity: envI }), set = scan(name), bk = scan('cobl'), as = scan(RAIN ? 'nass' : 'asph'), wet = name === 'nass', wetA = RAIN, tl = scan('tile');
  const Z = zones && zones.length, hasB = Z && zones.some((z) => z.k === 'brick'), hasA = Z && zones.some((z) => z.k === 'asphalt'), hasD = Z && zones.find((z) => z.k === 'deck'), wd = hasD ? scan('board') : null;
  const decl = `float gWetH = 0.5; /* how high the grain stands, for water */ ${geo ? 'varying vec4 vS; varying vec3 vK;' : ''}${hasD ? `uniform sampler2D tWd, tWdN; ${HASH}${PLANKS}` : ''}${hasB ? 'uniform sampler2D tBk, tBkN;' : ''}${hasA ? 'uniform sampler2D tAs, tAsN;' : ''}${tiles ? 'uniform sampler2D tTl, tTlN;' : ''}
${Z ? paintGLSL(zones) : ''}
${slab || pool ? 'uniform sampler2D tWear;' + SURF : ''}
float hsr(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
${hasA ? `// a street that has been in use: repaired squares with sealed edges, tar over cracks, oil, tyre-polished strips, manhole covers
void road(vec2 p, float px, vec4 mk, inout vec3 a, inout float r){
  vec4 w = texture2D(tMask, p * 0.021 + 0.3), fi = texture2D(tMask, p * 0.17); a *= vec3(1.0, 0.985, 0.965) * mix(0.78, 1.16, w.b); r *= mix(0.9, 1.05, w.g);
  { vec2 g = p / vec2(11.0, 8.0), id = floor(g), l = fract(g) * vec2(11.0, 8.0); float h = hsr(id + 3.0); if (h < 0.42) { vec2 c0 = vec2(2.5 + 6.0 * hsr(id + 5.0), 2.0 + 4.0 * hsr(id + 7.0)), s = vec2(0.8 + 1.7 * hsr(id + 11.0), 0.6 + 1.2 * hsr(id + 13.0)); vec2 q = abs(l - c0) - s + (fi.rg - 0.5) * 0.05; float d = max(q.x, q.y), e = max(px, 0.012); float in1 = smoothstep(e, -e, d); a *= mix(1.0, 0.7 + 0.16 * h, in1); float ln = smoothstep(0.035 + e, 0.02, abs(d)) * min(1.0, 0.05 / e); a *= 1.0 - 0.6 * ln; r = mix(r, 0.45, ln); } }
  { vec2 q = p + (w.rb - 0.5) * 5.0 + (fi.gb - 0.5) * 0.7; vec2 g = q / vec2(17.0, 23.0), id = floor(g), l = (fract(g) - 0.5) * vec2(17.0, 23.0); float e = max(px, 0.01), k1 = step(hsr(vec2(id.x, 2.0)), 0.7) * step(0.35, w.g), k2 = step(hsr(vec2(9.0, id.y)), 0.7) * step(w.g, 0.62); float t = max(smoothstep(0.028 + e, 0.014, abs(l.x)) * k1, smoothstep(0.028 + e, 0.014, abs(l.y)) * k2) * min(1.0, 0.035 / e); a *= 1.0 - 0.72 * t; r = mix(r, 0.38, t); }
  { float o = smoothstep(0.66, 0.92, texture2D(tMask, p * 0.055 + 0.7).r) * smoothstep(0.4, 0.7, fi.b); a *= 1.0 - 0.38 * o; r = mix(r, 0.55, o * 0.6); }
  { vec2 g = p / 26.0, id = floor(g), l = (fract(g) - 0.5) * 26.0 - (vec2(hsr(id), hsr(id + 4.0)) - 0.5) * 14.0; float d = length(l), e = max(px, 0.006); if (d < 0.6) { float m = smoothstep(0.36 + e, 0.36 - e, d); vec2 s = fract(l * 9.0) - 0.5; float st = (step(0.0, s.x * s.y) * 0.4 + 0.7); a = mix(a * (1.0 - 0.5 * smoothstep(0.46, 0.36, d)), vec3(0.075, 0.07, 0.066) * mix(1.0, st, smoothstep(0.03, 0.01, px)), m); r = mix(r, 0.42, m); a *= 1.0 - 0.7 * smoothstep(0.02 + e, 0.008, abs(d - 0.36)); } }
}` : ''}
float hsh(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }`;
  const smooth_ = slab ? (slab.sheet ? 0.16 : 0.3) : pool ? 0.2 : 0.40;
  const col = `
vec3 N0 = normalize(vTN), W = pow(abs(N0), vec3(6.0)); W /= W.x + W.y + W.z;
vec3 dx = dFdx(vTW), dy = dFdy(vTW); float px = length(fwidth(vTW));
vec4 c = vec4(0.0); vec3 nx = vec3(0.0); float ro = 0.0; vec2 ofs = vec2(0.0); float pv = 1.0, seam = 0.0;
vec4 mk = texture2D(tMask, vTW.xz * 0.037 + vTW.y * 0.05), mk2 = texture2D(tMask, vTW.zx * 0.011 + 0.4);
${Z ? `vec3 zt = vec3(1.0), pc = vec3(1.0); float pt = 0.0, bd = 0.0, ash = 0.0; gDeck = 0.0; gPx = px; if (N0.y > 0.9) zones(vTW.xz, zt, pc, pt, bd, ash); bool bare = max(max(ash, bd), max(gDeck, kerb)) < 0.999;` : ''}
${kind === 'wood' ? `
{ // ply sheets: every one has its own piece of grain, dark gaps, screws along the edges
  vec2 q = W.y > 0.25 ? vTW.xz : W.x > W.z ? vTW.zy : vTW.xy; ${axis ? 'q = q.yx;' : ''} vec2 sz = vec2(${f(panel * 2)}, ${f(panel)}), g = q / sz; g.x += 0.5 * mod(floor(g.y), 2.0);
  vec2 id = floor(g), l = fract(g) * sz, e = min(l, sz - l); float w = max(0.0022, px * 0.6), ed = min(e.x, e.y);
  ofs = vec2(hsh(id), hsh(id + 7.0)) * 3.0; pv = 0.9 + 0.2 * hsh(id + 3.0); seam = (1.0 - smoothstep(w, w * 2.0, ed)) * min(1.0, 0.004 / w);
  vec2 sc = vec2(e.x < e.y ? e.x - 0.03 : e.y - 0.03, (e.x < e.y ? l.y : l.x)); sc.y = (fract(sc.y / 0.3 + 0.5) - 0.5) * 0.3; float sr = length(sc);
  float scr = (1.0 - smoothstep(0.0042, 0.0058, sr)) * (1.0 - smoothstep(0.002, 0.005, px)); seam = max(seam, scr * 0.7);
}` : ''}
${Z ? 'if (bare) {' : ''}
if (W.y > 0.02) {
  vec2 u = ${axis ? 'vTW.zx' : 'vTW.xz'} * tScale + ofs, ux = ${axis ? 'dx.zx' : 'dx.xz'} * tScale, uy = ${axis ? 'dy.zx' : 'dy.xz'} * tScale; vec4 a = textureGrad(tMap, u, ux, uy); vec3 n = textureGrad(tNR, u, ux, uy).xyz;
  ${kind === 'wood' ? '' : `
  #ifdef SHADOWMAP_TYPE_PCF_SOFT
  { mat2 R = mat2(0.788, 0.616, -0.616, 0.788); float s = smoothstep(0.42, 0.58, mk.b + (a.g - 0.5) * 0.25); vec2 v = R * u * 0.83 + 0.37; vec4 a2 = textureGrad(tMap, v, R * ux * 0.83, R * uy * 0.83); vec3 n2 = textureGrad(tNR, v, R * ux * 0.83, R * uy * 0.83).xyz; n2.xy = (n2.xy - 0.5) * R + 0.5; a = mix(a, a2, s); n = mix(n, n2, s); }
  #endif
`}
  ${wet ? 'gWetH = (n.z - 0.55) / 0.45; n.z = 0.82;' : ''} c += a * W.y; ro += n.z * W.y; vec2 k = (n.xy * 2.0 - 1.0) * tNStr; nx += (${axis ? 'vec3(k.y, 0.0, k.x)' : 'vec3(k.x, 0.0, k.y)'} + N0) * W.y;
}
if (W.x > 0.02) { vec2 u = vTW.zy * tScale + ofs; vec4 a = textureGrad(tMap, u, dx.zy * tScale, dy.zy * tScale); vec3 n = textureGrad(tNR, u, dx.zy * tScale, dy.zy * tScale).xyz; c += a * W.x; ro += n.z * W.x; vec2 k = (n.xy * 2.0 - 1.0) * tNStr; nx += (vec3(0.0, k.y, k.x) + N0) * W.x; }
if (W.z > 0.02) { vec2 u = vTW.xy * tScale + ofs; vec4 a = textureGrad(tMap, u, dx.xy * tScale, dy.xy * tScale); vec3 n = textureGrad(tNR, u, dx.xy * tScale, dy.xy * tScale).xyz; c += a * W.z; ro += n.z * W.z; vec2 k = (n.xy * 2.0 - 1.0) * tNStr; nx += (vec3(k.x, k.y, 0.0) + N0) * W.z; }
${Z ? '} else { nx = N0; ro = 0.8; }' : ''}
c.rgb *= diffuseColor.rgb * pv; float flat1 = step(0.985, N0.y);
${slab ? 'float slJ = 0.0; vec3 we = textureGrad(tWear, vTW.xz * 0.2, dx.xz * 0.2, dy.xz * 0.2).rgb;' : ''}
${Z ? 'if (bare) {' : ''}
${kind === 'conc' ? `
{ vec3 mean = textureLod(tMap, vec2(0.5), 9.0).rgb * diffuseColor.rgb; float g0 = dot(mean, vec3(0.333)); c.rgb = mix(mix(mean, vec3(g0), 0.15), mix(c.rgb, vec3(dot(c.rgb, vec3(0.333))), 0.35), ${f(smooth_)}) * vec3(1.16, 1.14, 1.125); nx = mix(nx, N0, ${slab?.sheet ? '0.85' : slab ? '0.5' : pool ? '0.7' : '0.35'}); }
{ // smooth cast concrete: broad soft tones, trowel sheen, fine pores up close
  c.rgb *= mix(0.88, 1.08, mk2.b) * mix(0.95, 1.04, mk.g); float pol = smoothstep(0.45, 0.9, mk2.g) * 0.28; ro *= 0.94 - pol; vec4 fine = textureGrad(tMask, vTW.xz * 0.9 + vTW.y, dx.xz * 0.9 + dx.y, dy.xz * 0.9 + dy.y); float near = 1.0 - smoothstep(0.003, 0.012, px); c.rgb *= 1.0 + (fine.g - 0.5) * 0.12 * near;
}` : ''}
${slab ? `
${slab.mot ? `{ float mo = textureGrad(tMask, vTW.xz * 0.071 + 0.2, dx.xz * 0.071, dy.xz * 0.071).g * 0.6 + textureGrad(tMask, vTW.zx * 0.19 + 0.6, dx.zx * 0.19, dy.zx * 0.19).b * 0.4; c.rgb *= mix(${f(1 - slab.mot)}, ${f(1 + slab.mot * 0.6)}, smoothstep(0.28, 0.72, mo)); ro += 0.12 * (0.5 - mo); }` : ''}
{ mat2 R = mat2(0.6, 0.8, -0.8, 0.6); vec3 w2 = textureGrad(tWear, R * vTW.xz * 0.087 + 0.31, R * dx.xz * 0.087, R * dy.xz * 0.087).rgb; we = max(we * vec3(0.85, 0.8, 0.5), w2 * vec3(0.9, 0.35, 0.85)); }
if (flat1 > 0.5) { // cast slabs or laid sheets: fine sawn joints, no two quite alike in tone or level
  vec2 G = vec2(${f(slab.a)}, ${f(slab.b)}), g = ${axis ? 'vTW.zx' : 'vTW.xz'} / G + 0.5; ${slab.stagger ? 'g.x += 0.5 * mod(floor(g.y), 2.0);' : ''} vec2 id = floor(g), l = (g - id) * G, l2 = min(l, G - l); float h = hs(id), h2 = hs(id + 9.1), nr = 1.0 - smoothstep(0.006, 0.02, px), d = min(l2.x, l2.y);
  slJ = max(ln(l2.x, ${slab.sheet ? '0.0018' : '0.0034'}, px), ln(l2.y, ${slab.sheet ? '0.0018' : '0.0034'}, px)); c.rgb *= mix(${f(1 - slab.vary)}, ${f(1 + slab.vary)}, h) * mix(vec3(1.012, 1.0, 0.984), vec3(0.986, 1.0, 1.018), h2); nx += vec3(h - 0.5, 0.0, h2 - 0.5) * 0.012;
  vec2 t = l2.x < l2.y ? vec2(l.x < G.x * 0.5 ? -1.0 : 1.0, 0.0) : vec2(0.0, l.y < G.y * 0.5 ? -1.0 : 1.0); nx += vec3(${axis ? 't.y, 0.0, t.x' : 't.x, 0.0, t.y'}) * smoothstep(0.014, 0.002, d) * nr * 0.5; c.rgb *= 1.0 - 0.1 * smoothstep(0.09, 0.0, d);
  ${slab.sheet ? 'vec3 gr = textureGrad(tMask, (g - id) * G * vec2(0.12, 1.4) + vec2(h, h2) * 7.0, dx.xz * vec2(0.12, 1.4), dy.xz * vec2(0.12, 1.4)).rgb; c.rgb *= 1.0 + (gr.g - 0.5) * 0.22 + (gr.b - 0.5) * 0.14; vec2 sc = l2.x < l2.y ? vec2(l2.x - 0.032, l.y) : vec2(l2.y - 0.032, l.x); sc.y = (fract(sc.y / 0.305 + 0.5) - 0.5) * 0.305; c.rgb *= 1.0 - 0.7 * (1.0 - smoothstep(0.0048, 0.0072, length(sc))) * (1.0 - smoothstep(0.0025, 0.006, px));' : 'c.rgb *= 1.0 + 0.05 * smoothstep(0.02, 0.008, d) * nr;'}
}` : ''}
${Z ? '}' : ''}
${pool ? `
vec3 we = vec3(0.0); if (W.y > 0.02) we += W.y * textureGrad(tWear, vTW.xz * 0.2, dx.xz * 0.2, dy.xz * 0.2).rgb; if (W.x > 0.02) we += W.x * textureGrad(tWear, vTW.zy * 0.2, dx.zy * 0.2, dy.zy * 0.2).rgb; if (W.z > 0.02) we += W.z * textureGrad(tWear, vTW.xy * 0.2, dx.xy * 0.2, dy.xy * 0.2).rgb; // pool paint: pale at the rim, deep below, rubbed by wheels
{ float g = dot(c.rgb, vec3(0.333)) * 2.5; vec3 pt = mix(${v3(pool.a)}, ${v3(pool.b)}, smoothstep(0.1, 2.7, -vTW.y + (mk.g - 0.5) * 0.7)); c.rgb = pt * mix(1.0, g, 0.7) * mix(0.9, 1.08, mk2.b); ro *= mix(0.72, 1.1, mk2.g); c.rgb = worn(c.rgb, we, 1.0); float rl = smoothstep(px, -px, abs(vTW.y + 0.275) - 0.016) * step(N0.y, 0.8); c.rgb = mix(c.rgb, vec3(0.78, 0.8, 0.8), rl * 0.9); }` : ''}
${Z ? `
{ c.rgb *= zt;
  ${hasA ? `if (ash > 0.0) { vec2 u = vTW.xz * 0.36; vec3 a = textureGrad(tAs, u, dx.xz * 0.36, dy.xz * 0.36).rgb; vec3 n = textureGrad(tAsN, u, dx.xz * 0.36, dy.xz * 0.36).xyz; float ro2 = 0.85; ${wetA ? 'gWetH = mix(gWetH, (n.z - 0.55) / 0.45, ash);' : ''} a = mix(vec3(dot(a, vec3(0.333))), a, 0.5) * vec3(0.66, 0.67, 0.71) * (0.86 + 0.24 * mk2.g); road(vTW.xz, px, mk, a, ro2); c.rgb = mix(c.rgb, a, ash); ro = mix(ro, ro2, ash); nx = mix(nx, vec3((n.x - 0.5) * 2.4, 1.0, (n.y - 0.5) * 2.4), ash); flat1 *= 1.0 - ash; }` : ''}
  ${hasB ? `if (bd > 0.0) { vec2 u = vTW.xz * 0.62; vec3 a = textureGrad(tBk, u, dx.xz * 0.62, dy.xz * 0.62).rgb; vec3 n = textureGrad(tBkN, u, dx.xz * 0.62, dy.xz * 0.62).xyz; c.rgb = mix(c.rgb, a * vec3(1.02, 0.78, 0.66) * (0.85 + 0.3 * mk.g), bd); ro = mix(ro, n.z, bd); nx = mix(nx, vec3((n.x - 0.5) * 2.0, 1.0, (n.y - 0.5) * 2.0), bd); flat1 *= 1.0 - bd; }` : ''}
  ${hasD ? `{ vec2 q = ${hasD.axis ? 'vTW.xz' : 'vTW.zx'}, qx = ${hasD.axis ? 'dx.xz' : 'dx.zx'}, qy = ${hasD.axis ? 'dy.xz' : 'dy.zx'}; if (gDeck > 0.0) { vec3 wc, wn; float gp; planks(q, qx, qy, 0.2, 3.4, 0.0, px, wc, wn, gp); wc *= mix(0.86, 1.07, mk.g); c.rgb = mix(c.rgb, wc, gDeck); ro = mix(ro, wn.z, gDeck); nx = mix(nx, N0 + ${hasD.axis ? 'vec3(wn.x, 0.0, wn.y)' : 'vec3(wn.y, 0.0, wn.x)'}, gDeck); flat1 *= 1.0 - gDeck; } }` : ''}
  ${zones.some((z) => z.k === 'kerb') ? `if (kerb > 0.5) { float w = max(0.004, px * 0.6), j = (1.0 - smoothstep(w, w * 2.0, kj)) * min(1.0, 0.007 / w); c.rgb = vec3(0.4, 0.395, 0.38) * (0.84 + 0.3 * kh) * (0.8 + 0.4 * mk.g) * (0.9 + 0.2 * texture2D(tMask, vTW.xz * 1.7).g); c.rgb *= (1.0 - 0.6 * j) * mix(0.55, 1.0, smoothstep(0.0, 0.012 + px, kd)) * mix(0.62, 1.0, smoothstep(0.3, 0.29 - px, kd)); ro = 0.72; nx = N0; flat1 = 0.0; } c.rgb *= 1.0 - 0.2 * gut * (0.6 + 0.8 * mk.r);` : ''}
  // paint: worn where the concrete stands proud
  float wear = smoothstep(0.25, 0.6, c.g * 0.7 + mk.r * 0.5 + 0.12); pt *= 0.86 + 0.14 * wear; c.rgb = mix(c.rgb, pc * pc * (0.8 + 0.24 * c.g), pt); ro = mix(ro, 0.62, pt); nx = mix(nx, N0, pt * 0.5); ${slab ? 'slJ *= flat1; we *= mix(1.0, 0.35, ash);' : ''} }` : ''}
${slab ? 'c.rgb = worn(c.rgb, we, 0.85); ro = mix(ro + 0.08 * we.b, 0.62, we.r * 0.4); c.rgb *= 1.0 - 0.72 * slJ; ro = mix(ro, 1.0, slJ);' : ''}
${joints ? `
if (flat1 > 0.5) { // cast slabs: dark joints with chamfered edges, every slab a touch different
  vec2 g = vTW.xz / ${f(tileS)} + 0.5, l = fract(g) * ${f(tileS)}, l2 = min(l, ${f(tileS)} - l); float d = min(l2.x, l2.y), w = max(0.005, px * 0.6), j = (1.0 - smoothstep(w, w * 1.7 + 0.001, d)) * min(1.0, 0.0095 / w), near = 1.0 - smoothstep(0.006, 0.02, px), b = smoothstep(0.024, 0.004, d) * near;
  vec2 id = floor(g), t = l2.x < l2.y ? vec2(l.x < ${f(tileS / 2)} ? -1.0 : 1.0, 0.0) : vec2(0.0, l.y < ${f(tileS / 2)} ? -1.0 : 1.0); nx += vec3(t.x, 0.0, t.y) * b * 0.7; c.rgb *= mix(vec3(0.86, 0.85, 0.83), vec3(1.1, 1.1, 1.11), hsh(id)); c.rgb *= 1.0 + 0.1 * smoothstep(0.03, 0.012, d) * near; c.rgb *= 1.0 - 0.84 * j; ro = mix(ro, 1.0, j); c.rgb *= 1.0 - 0.12 * smoothstep(0.07, 0.0, d);
}` : ''}
${geo ? `
{ vec2 q = vS.xy, qx = dFdx(q), qy = dFdy(q); vec3 fa = cross(dy, N0), fb = cross(N0, dx), Ta = fa * qx.x + fb * qy.x, Tb = fa * qx.y + fb * qy.y; { float k = inversesqrt(max(1e-12, max(dot(Ta, Ta), dot(Tb, Tb)))); Ta *= k; Tb *= k; }
  float fl = floor(vK.y / 16.0 + 0.001), ac = mod(vK.y, 16.0), near = 1.0 - smoothstep(0.02, 0.06, px); vec4 e4 = vec4(vS.x, vS.z - vS.x, vS.y, vS.w - vS.y) + 9.0 * vec4(step(0.5, mod(floor(fl / 4.0), 2.0)), step(0.5, mod(floor(fl / 8.0), 2.0)), step(0.5, mod(fl, 2.0)), step(0.5, mod(floor(fl / 2.0), 2.0)));
  float e = min(min(e4.x, e4.y), min(e4.z, e4.w)), b = smoothstep(0.034, 0.0, e) * near; vec3 o = e == e4.x ? -Ta : e == e4.y ? Ta : e == e4.z ? -Tb : Tb; nx += o * b * 0.95; c.rgb *= 1.0 + 0.16 * b;
  if (vK.x < 0.5) { vec2 n = max(vec2(1.0), floor(floor(vS.zw * 50.0 + 0.5) * 0.02 / 3.2 + 0.503)), s = vS.zw / n, l = mod(q, s), l2 = min(l, s - l) + 9.0 * vec2(step(q.x, s.x * 0.5) + step(vS.z - s.x * 0.5, q.x), step(q.y, s.y * 0.5) + step(vS.w - s.y * 0.5, q.y)); float d = min(l2.x, l2.y), w = max(0.004, px * 0.6), j = (1.0 - smoothstep(w, w * 1.7 + 0.001, d)) * min(1.0, 0.0075 / w); c.rgb *= 1.0 - 0.8 * j; ro = mix(ro, 1.0, j); nx += (l2.x < l2.y ? Ta * (l.x < s.x * 0.5 ? -1.0 : 1.0) : Tb * (l.y < s.y * 0.5 ? -1.0 : 1.0)) * smoothstep(0.02, 0.004, d) * near * 0.6; }
  else { float d = vS.y, u = vS.x, in0 = min(0.4, vS.z * 0.12); if (ac > 0.5) { float a = min(u - in0, vS.z - in0 - u), h = min(d - 0.075, 0.19 - d), m = smoothstep(-px * 0.5, px * 0.5 + 0.0005, min(a, h)) * step(0.34, vS.w); vec3 sc = ${ACCENT.map((q, i) => (i < ACCENT.length - 1 ? `ac < ${i + 1}.5 ? ${v3(q)} : ` : v3(q))).join('')}; c.rgb = mix(c.rgb, sc * mix(0.94, 1.05, mk.g), m); ro = mix(ro, 0.42, m); } }
}` : ''}
${kind === 'wood' ? `
{ c.rgb = mix(dot(c.rgb, vec3(0.35, 0.5, 0.15)) * vec3(1.13, 0.99, 0.82), c.rgb, 0.52); } // birch goes pale outdoors
{ float sf = smoothstep(0.62, 1.0, texture2D(tMask, vec2(vTW.x * 0.21, vTW.z * 0.043) + ofs * 0.2).r); c.rgb *= mix(0.86, 1.05, mk.g); c.rgb = mix(c.rgb, c.rgb * vec3(0.5, 0.48, 0.47), sf * 0.45); ro = mix(ro, 0.7, sf * 0.6); }
c.rgb *= 1.0 - 0.8 * seam; ro = mix(ro, 0.9, seam);` : ''}
${tiles ? `
{ float tt = step(-0.26, vTW.y) * step(vTW.y, -0.045) * step(N0.y, 0.7);
  if (tt > 0.5) { bool ax = abs(N0.x) > abs(N0.z); vec2 u = vec2(ax ? vTW.z : vTW.x, vTW.y + 0.045) * 0.786, ux = vec2(ax ? dx.z : dx.x, dx.y) * 0.786, uy = vec2(ax ? dy.z : dy.x, dy.y) * 0.786; vec3 a = textureGrad(tTl, u, ux, uy).rgb, n = textureGrad(tTlN, u, ux, uy).xyz; c.rgb = a * vec3(0.55, 0.62, 0.8); ro = 0.16; vec2 k = (n.xy * 2.0 - 1.0) * 0.8; nx = N0 + vec3(ax ? 0.0 : k.x, k.y, ax ? k.x : 0.0); } }` : ''}
${kind === 'corr' ? `
{ // trapezoid sheet metal
  bool ax = abs(N0.x) > abs(N0.z); float hc = N0.y * N0.y > 0.5 ? vTW.x : ax ? vTW.z : vTW.x, t = hc / ${f(panel)}, fr = fract(t), k = 1.0 - smoothstep(0.12, 0.45, px / ${f(panel)}); float s = smoothstep(0.06, 0.1, fr) * (1.0 - smoothstep(0.18, 0.22, fr)) - smoothstep(0.52, 0.56, fr) * (1.0 - smoothstep(0.64, 0.68, fr));
  vec3 tg = N0.y * N0.y > 0.5 ? vec3(1.0, 0.0, 0.0) : ax ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0); nx += tg * s * 1.1 * k; c.rgb *= 1.0 - 0.28 * k * smoothstep(0.2, 0.26, fr) * (1.0 - smoothstep(0.5, 0.56, fr)); c.rgb *= mix(0.72, 1.06, mk.g); float rust = smoothstep(0.72, 0.98, texture2D(tMask, vec2(hc * 0.13, vTW.y * 0.05)).r); c.rgb = mix(c.rgb, vec3(0.16, 0.07, 0.03), rust * 0.35); ro = mix(ro + 0.25, 0.9, rust); }` : ''}
gWN = normalize(nx); gR = ro; diffuseColor.rgb = c.rgb;`;
  base(m, set, { scale, normal, ...(geo ? { vsPars: ' attribute vec4 aS; attribute vec3 aK; varying vec4 vS; varying vec3 vK;', vs: ' vS = aS; vK = aK;' } : {}) }, decl, col, (sh) => { if (slab || pool) sh.uniforms.tWear = { value: wear() }; if (hasD) { sh.uniforms.tWd = { value: wd.map }; sh.uniforms.tWdN = { value: wd.nr }; } if (hasB) { sh.uniforms.tBk = { value: bk.map }; sh.uniforms.tBkN = { value: bk.nr }; } if (hasA) { sh.uniforms.tAs = { value: as.map }; sh.uniforms.tAsN = { value: as.nr }; } if (tiles) { sh.uniforms.tTl = { value: tl.map }; sh.uniforms.tTlN = { value: tl.nr }; } });
  const key = `tri6${slab ? JSON.stringify(slab) : ''}${pool ? 'P' + P.MAP.id : ''}${geo ? 'G' : ''}${tileS}${kind}${joints ? 1 : 0}${tiles ? 1 : 0}${Z ? P.MAP.id : ''}${panel}${axis}`; m.customProgramCacheKey = () => key; m.userData.sig = `${key}${name}${scale}${color}${roughness}${normal}${envI}${metalness}`;
  return m;
}

// ---------------------------------------------------------------- fronts: walls in metres (attribute uv), windows cut in, rooms behind the glass
export const FRONTS = [
  { set: 'plast', col: [0.93, 0.86, 0.74], bay: 3.2, fl: 3.3, win: [0.26, 0.74, 0.2, 0.86], frame: [0.9, 0.9, 0.88], shut: 1 },
  { set: 'plast', col: [0.9, 0.62, 0.5], bay: 3.0, fl: 3.2, win: [0.2, 0.8, 0.24, 0.84], frame: [0.95, 0.93, 0.9], shut: 0 },
  { set: 'form', col: [0.55, 0.6, 0.66], bay: 1.6, fl: 3.5, win: [0.03, 0.97, 0.05, 0.95], frame: [0.16, 0.18, 0.2], shut: 0, glass: 1 },
  { set: 'plast', col: [0.95, 0.88, 0.62], bay: 3.4, fl: 3.3, win: [0.14, 0.86, 0.1, 0.84], frame: [0.93, 0.93, 0.92], shut: 0 },
  { set: 'form', col: [0.86, 0.86, 0.84], bay: 3.6, fl: 3.4, win: [0.08, 0.92, 0.3, 0.86], frame: [0.2, 0.21, 0.23], shut: 0 },
  { set: 'brick', col: [0.92, 0.86, 0.84], bay: 3.0, fl: 3.4, win: [0.25, 0.75, 0.2, 0.84], frame: [0.88, 0.86, 0.8], shut: 0 },
  { set: 'brikw', col: [0.95, 0.93, 0.9], bay: 3.1, fl: 3.3, win: [0.22, 0.78, 0.16, 0.86], frame: [0.12, 0.13, 0.14], shut: 0 },
];
// houses people live in: no shops, a door here and there, below the ground floor a wall of stone. pal: colour of the house (h1, h2: its two numbers), ribs: clad in corrugated sheet, doors: colours of the doors, dn: how many there are, foot: colour of the wall below the ground floor ('wall': like above, also used for gables), sill
const HUES = (l) => { const n = l.length; return l.map((c, i) => (i < n - 1 ? `h2 < ${((i + 1) / n).toFixed(3)} ? ` : '') + `vec3(${c.map((v) => v.toFixed(3)).join(',')})`).join(' : '); };
const HUEN = (l) => l.map((c, i) => (i < l.length - 1 ? `mod(bid, ${l.length}.0) < ${i + 0.5} ? ` : '') + `vec3(${c.map((v) => v.toFixed(3)).join(',')})`).join(' : '); // one after the other, by the number of the house
export const HOUSES = {
  hill: { home: 1, set: 'plast', col: [1.5, 1.5, 1.5], bay: 2.5, fl: 2.75, win: [0.27, 0.73, 0.32, 0.82], frame: [0.9, 0.9, 0.86], shut: 0, ribs: 1, pal: HUES([[0.1, 0.42, 0.42], [0.8, 0.5, 0.09], [0.55, 0.08, 0.05], [0.09, 0.2, 0.46], [0.74, 0.32, 0.35], [0.17, 0.38, 0.16], [0.76, 0.27, 0.07], [0.8, 0.77, 0.7], [0.4, 0.29, 0.5], [0.36, 0.56, 0.68]]) },
  // painted brick and bare brick, small dark holes for windows. worn: the paint has come off in places
  adobe: { home: 1, set: 'brikw', sc: 0.38, col: [1.35, 1.35, 1.35], bay: 2.9, fl: 2.8, win: [0.33, 0.67, 0.4, 0.78], frame: [0.15, 0.12, 0.09], shut: 0, worn: 1, dn: 0.26, doors: [[0.16, 0.09, 0.05], [0.05, 0.16, 0.2], [0.24, 0.13, 0.06], [0.09, 0.09, 0.09]], foot: [0.52, 0.42, 0.31], sill: [0.4, 0.38, 0.34], pal: HUES([[0.15, 0.32, 0.15], [0.48, 0.15, 0.13], [0.4, 0.19, 0.12], [0.17, 0.37, 0.19], [0.58, 0.23, 0.21], [0.52, 0.34, 0.17], [0.4, 0.12, 0.095], [0.13, 0.27, 0.13], [0.55, 0.49, 0.39]]) },
  stone: { home: 1, set: 'brikw', col: [0.62, 0.58, 0.52], bay: 2.7, fl: 2.6, win: [0.3, 0.7, 0.34, 0.78], frame: [0.12, 0.26, 0.5], shut: 0, pal: 'mix(vec3(0.95), vec3(1.25, 1.2, 1.1), h2)' },
  // the long white fronts of Paris: shops at street level, iron rails in front of the tall windows
  paris: { set: 'brikw', col: [0.98, 0.9, 0.74], bay: 2.3, fl: 3.15, win: [0.27, 0.73, 0.1, 0.82], frame: [0.86, 0.86, 0.84], shut: 0, rails: 1, pal: 'mix(vec3(0.9), vec3(1.1, 1.08, 1.03), h2)' },
  nord: { home: 1, set: 'board', col: [1.7, 1.7, 1.7], bay: 2.3, fl: 2.5, win: [0.29, 0.71, 0.34, 0.8], frame: [0.9, 0.92, 0.95], shut: 0, pal: HUES([[0.5, 0.045, 0.03], [0.05, 0.16, 0.42], [0.72, 0.42, 0.05], [0.5, 0.045, 0.03], [0.06, 0.28, 0.17], [0.07, 0.3, 0.46], [0.62, 0.17, 0.05], [0.5, 0.05, 0.035]]) },
  roman: { set: 'plast', col: [1.3, 1.02, 0.7], bay: 2.9, fl: 3.1, win: [0.32, 0.68, 0.2, 0.8], frame: [0.2, 0.26, 0.17], shut: 0, pal: '(h2 < 0.3 ? vec3(1.0) : h2 < 0.55 ? vec3(0.96, 0.7, 0.5) : h2 < 0.8 ? vec3(1.06, 1.08, 1.2) : vec3(0.84, 0.52, 0.4))' },
  greek: { home: 1, set: 'plast', col: [1.14, 1.13, 1.1], bay: 3, fl: 2.8, win: [0.37, 0.63, 0.36, 0.72], frame: [0.04, 0.17, 0.46], shut: 0, pal: '(h2 < 0.74 ? vec3(1.0) : h2 < 0.84 ? vec3(1.0, 0.86, 0.66) : h2 < 0.92 ? vec3(1.0, 0.8, 0.74) : vec3(0.84, 0.93, 1.02))' },
  rorbu: { home: 1, set: 'board', col: [1.7, 1.7, 1.7], bay: 2.2, fl: 2.6, win: [0.27, 0.73, 0.32, 0.8], frame: [0.93, 0.93, 0.9], shut: 0, dn: 0.13, doors: [[0.5, 0.5, 0.48], [0.04, 0.045, 0.05], [0.5, 0.5, 0.48], [0.05, 0.1, 0.16]], foot: 'wall', sill: [0.72, 0.72, 0.69], pal: HUEN([[0.44, 0.036, 0.024], [0.5, 0.045, 0.03], [0.4, 0.034, 0.026], [0.74, 0.44, 0.07], [0.47, 0.04, 0.026], [0.52, 0.05, 0.032], [0.45, 0.04, 0.028], [0.78, 0.78, 0.74], [0.42, 0.036, 0.026]]) },
  clay: { home: 1, set: 'plast', col: [0.8, 0.475, 0.285], bay: 2.7, fl: 2.8, win: [0.36, 0.64, 0.42, 0.76], frame: [0.2, 0.115, 0.06], shut: 0, dn: 0.2, doors: [[0.2, 0.105, 0.05], [0.055, 0.17, 0.31], [0.25, 0.125, 0.055], [0.15, 0.075, 0.036]], foot: [0.64, 0.4, 0.25], sill: [0.4, 0.235, 0.14], pal: 'mix(vec3(0.82, 0.8, 0.78), vec3(1.16, 1.15, 1.14), h2)' },
  turf: { home: 1, set: 'board', col: [0.95, 0.4, 0.3], bay: 2.4, fl: 2.4, win: [0.3, 0.7, 0.36, 0.78], frame: [0.92, 0.92, 0.9], shut: 0, pal: 'mix(vec3(1.0, 0.72, 0.62), vec3(0.62, 0.85, 1.1), step(0.6, h2))' },
};
export function frontMaterial(i, lit = 0.1) {
  const v = HOUSES[i] || FRONTS[i % FRONTS.length], m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 }), set = scan(v.set), sc = v.sc ?? { plast: 0.3, form: 0.28, brick: 0.75, brikw: 0.55, board: 0.5 }[v.set];
  const decl = `
varying vec2 vF; uniform float uLit; uniform sampler2D tSign; float hs(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
vec3 gEm;`;
  const col = `
vec3 N0 = normalize(vTN), T = normalize(cross(vec3(0.0, 1.0, 0.0), N0)); vec3 dx = dFdx(vTW), dy = dFdy(vTW); float px = max(length(dx), length(dy)); vec2 fw = fwidth(vF) + 1e-5; T *= dot(T, dx) * dFdx(vF.x) + dot(T, dy) * dFdy(vF.x) < 0.0 ? -1.0 : 1.0;
vec4 mk = texture2D(tMask, vF * 0.021); gEm = vec3(0.0);
vec2 su = vF * ${f(sc)}; vec3 wa = texture2D(tMap, su).rgb; vec3 wn = texture2D(tNR, su).xyz; vec3 wall = wa * ${v3(v.col)}; float ro = wn.z; vec2 k = (wn.xy * 2.0 - 1.0) * tNStr; gWN = normalize(N0 + T * k.x + vec3(0.0, k.y, 0.0));
{ float bid = floor(vF.x / ${f(v.bay * 120)}), h1 = hs(vec2(bid, 3.0)), h2 = hs(vec2(bid, 8.0)); wall = mix(vec3(dot(wall, vec3(0.33))), wall, 0.8 + 0.4 * h2) * mix(0.86, 1.2, h1); ${v.pal ? `wall *= ${v.pal};` : v.set === 'plast' || v.set === 'form' ? "vec3 pal = h2 < 0.2 ? vec3(1.08, 0.93, 0.72) : h2 < 0.38 ? vec3(1.05, 0.78, 0.62) : h2 < 0.54 ? vec3(0.86, 0.95, 0.9) : h2 < 0.7 ? vec3(1.1, 1.07, 1.0) : h2 < 0.86 ? vec3(0.8, 0.9, 1.0) : vec3(1.1, 0.86, 0.8); wall *= pal;" : 'wall *= mix(vec3(1.08, 0.97, 0.88), vec3(0.95, 0.98, 1.03), h2);'} } // every house its own shade
${v.worn ? '{ float we = smoothstep(0.53, 0.64, mk.b * 0.5 + texture2D(tMask, vF * 0.083 + 0.31).g * 0.5 + 0.13 * smoothstep(1.3, 0.0, vF.y)); wall = mix(wall, wa * vec3(0.7, 0.34, 0.21), we * 0.9); }' : ''}
${RAIN ? 'vec3 gSg = vec3(0.0); wall *= 0.5; ro *= 0.7;' : ''} wall *= mix(0.72, 1.08, mk.g) * mix(0.86, 1.06, texture2D(tMask, vF * vec2(0.09, 0.012)).r); wall *= 1.0 - 0.25 * smoothstep(1.4, 0.0, vF.y) ;
vec2 cs = vec2(${f(v.bay)}, ${f(v.fl)}), g = vF / cs; vec2 id = floor(g), q = fract(g); vec4 R = vec4(${v.win.map(f).join(',')}); ${v.home ? `const bool shop = false; float bi2 = floor(vF.x / ${f(v.bay * 120)}); bool dr = id.y < 0.5 && hs(vec2(id.x * 3.0, bi2 + 7.0)) < ${v.dn ?? 0.34}; if (dr) R = vec4(0.5 - 0.46 / cs.x, 0.5 + 0.46 / cs.x, 0.0, 2.1 / cs.y); ${v.ribs ? '{ float rf = (1.0 - smoothstep(0.012, 0.035, px)) * step(0.0, vF.y); gWN = normalize(gWN + T * cos(vF.x * 78.0) * 0.5 * rf); wall *= 1.0 - 0.14 * rf * (0.5 + 0.5 * sin(vF.x * 78.0)); }' : ''} if (vF.y < 0.0) { R = vec4(3.0); ${v.foot === 'wall' ? 'wall /= 0.75;' : `wall = wa * ${v3(v.foot ?? [0.5, 0.45, 0.38])} * mix(0.62, 1.08, mk.r);`} }` : 'const bool dr = false; bool shop = id.y < 0.5; if (shop) R = vec4(0.05, 0.95, 0.1, 0.82);'}
float det = 1.0 - smoothstep(0.18, 0.55, max(fw.x / cs.x, fw.y / cs.y)); // far away: only the average is left
vec2 a = (q - R.xz) * cs, b = (R.yw - q) * cs; float dI = min(min(a.x, a.y), min(b.x, b.y)), wI = smoothstep(-fw.x * 0.7, fw.x * 0.7, dI);
vec3 V = vTW - cameraPosition; float dist = length(V); V /= dist; vec3 r = vec3(dot(V, T), V.y, -dot(V, N0)); r.z = max(r.z, 0.04);
// sill, lintel shade and streaks below each window
float below = step(R.x, q.x) * step(q.x, R.y) * smoothstep(1.1, 0.0, (R.z - q.y) * cs.y) * step(q.y, R.z); wall *= 1.0 - 0.2 * below * (0.4 + mk.r);
float sill = step(R.x - 0.02, q.x) * step(q.x, R.y + 0.02) * step(R.z * cs.y - 0.09, q.y * cs.y) * step(q.y, R.z); ${v.glass ? '' : `wall = mix(wall, ${v3(v.sill ?? [0.5, 0.48, 0.45])}, sill * 0.8 * det);`}
${v.shut ? 'if (!shop) { float sw = 0.6; float s1 = step(-sw, a.x) * step(a.x, -0.03) + step(-sw, b.x) * step(b.x, -0.03); s1 *= step(0.0, a.y) * step(0.0, b.y) * det; float lv = 0.75 + 0.25 * sin(vF.y * 90.0) * (1.0 - smoothstep(0.004, 0.02, fw.y)); wall = mix(wall, vec3(0.13, 0.27, 0.25) * lv, s1); ro = mix(ro, 0.5, s1); }' : ''}
if (shop && q.y > 0.84 && q.y < 0.99) { vec2 sg = vec2(vF.x / (cs.x * 3.0), (q.y - 0.84) / 0.15); float si = hs(vec2(floor(sg.x), 2.0)); vec2 su2 = vec2(fract(sg.x), (floor(si * 7.99) + clamp(sg.y, 0.03, 0.97)) / 8.0); vec3 s = textureGrad(tSign, su2, vec2(dFdx(sg.x), dFdx(sg.y) / 8.0), vec2(dFdy(sg.x), dFdy(sg.y) / 8.0)).rgb; float e2 = step(0.012, su2.x) * step(su2.x, 0.988); wall = mix(wall * 0.5, s, e2 * det); ro = 0.5; ${RAIN ? 'gSg = s * e2 * det * step(0.42, hs(vec2(floor(sg.x), 31.0))) * 1.3;' : ''} }
diffuseColor.rgb = wall; gR = ro;
if (wI > 0.0) {
  float D = ${v.glass ? '0.05' : '0.2'}; vec2 h = r.xy / r.z * D; vec2 qa = a + h, qb = b - h; float in2 = min(min(qa.x, qa.y), min(qb.x, qb.y)); vec3 wc; float wr; vec3 em = vec3(0.0); vec3 wN = N0;
  if (in2 < 0.0) { wc = wall * 0.62; wr = 0.9; wN = normalize(abs(qa.x) < abs(qa.y) && qa.x < 0.0 ? T : qb.x < 0.0 ? -T : qa.y < 0.0 ? vec3(0.0, 1.0, 0.0) : vec3(0.0, -1.0, 0.0)); }
  else {
    float cx = abs(qa.x - (qa.x + qb.x) * 0.5), fr = min(in2 - 0.055, ${v.glass ? '1.0' : 'shop ? min(cx - 0.03, max(qa.y - 0.34, cx - (qa.x + qb.x) * 0.5 * step(0.45, hs(id + 71.0)))) : cx - 0.028'}); float fm = 1.0 - smoothstep(-fw.x, fw.x, fr); fm *= det;
    // the room behind
    float rnd = hs(id + floor(vF.x / 400.0) * 17.0), r2 = hs(id * 1.7 + 5.0); vec2 rp = (q * cs + h); vec3 rd = r; vec3 bx = vec3(cs.x, cs.y, 3.4 + rnd); vec3 tm = vec3((rd.x > 0.0 ? bx.x - rp.x : rp.x) / max(abs(rd.x), 1e-3), (rd.y > 0.0 ? bx.y - rp.y : rp.y) / max(abs(rd.y), 1e-3), bx.z / rd.z);
    float th = min(tm.x, min(tm.y, tm.z)); vec3 hp = vec3(rp, 0.0) + rd * th; vec3 tone = mix(vec3(0.72, 0.68, 0.6), mix(vec3(0.55, 0.62, 0.66), vec3(0.75, 0.6, 0.5), r2), rnd);
    vec3 rc = tm.y <= th ? (rd.y > 0.0 ? vec3(0.8) : vec3(0.32, 0.24, 0.18)) : tm.z <= th ? tone * (0.6 + 0.4 * step(0.35, fract(hp.x * 0.7 + rnd)) * step(hp.y, 2.0) ) : tone * 0.75; rc *= 0.1 + 0.55 * exp(-hp.z * 0.75);
    float cu = hs(id + 31.0), ch = qb.y / (R.w - R.z) / cs.y; bool drape = !shop && cu < 0.42 && (cu < 0.2 ? ch < 0.25 + cu * 3.0 : min(qa.x, qb.x) < 0.3 + (cu - 0.2)); if (drape) rc = mix(vec3(0.8, 0.77, 0.7), vec3(0.62, 0.66, 0.7), r2) * (0.42 + 0.1 * sin(vF.x * 38.0)) ;
    if (shop) { if (tm.z <= th && hp.y < 2.3) { vec2 gc = vec2(hp.x / 0.34, hp.y / 0.46), gi = floor(gc), gq = fract(gc); float g1 = hs(gi + id * 13.0), item = step(0.1, gq.x) * step(gq.x, 0.55 + 0.4 * g1) * step(0.08, gq.y) * step(gq.y, 0.45 + 0.45 * hs(gi + 4.0)); rc = mix(rc * 0.5, (0.35 + 0.6 * vec3(g1, hs(gi + 9.0), hs(gi + 23.0))) * (0.1 + 0.55 * exp(-hp.z * 0.5)), item); } rc *= 0.85 + 0.5 * step(tm.z, th); float lr = step(0.8, fract(hp.z * 0.55)) * step(fract(hp.x * 0.8), 0.7) * step(tm.y, th) * step(0.0, rd.y); rc += lr * vec3(0.9, 0.8, 0.62); }
    float on = step(1.0 - uLit * (shop ? 5.0 : 1.0), hs(id + 53.0)); vec4 po = vec4(0.0); if (shop && hs(id + 41.0) < 0.42) { vec2 pq = vec2(qa.x - 0.35 - 1.1 * hs(id + 43.0), qa.y - 0.75 - 0.35 * hs(id + 47.0)) / vec2(0.5, 0.72); if (min(pq.x, pq.y) > 0.0 && max(pq.x, pq.y) < 1.0) { vec3 pc = 0.5 + 0.45 * cos(6.2831 * (hs(id + 61.0) + vec3(0.0, 0.33, 0.62))); float ps = step(0.12, pq.x) * step(pq.x, 0.88), li = ps * step(0.7, pq.y) * step(pq.y, 0.86) + ps * step(0.5, fract(pq.y * 9.0)) * step(0.1, pq.y) * step(pq.y, 0.32); float ci = step(length((pq - vec2(0.5, 0.5)) * vec2(0.7, 1.0)), 0.15); po = vec4(mix(pc * 0.7, vec3(0.92), clamp(li + ci, 0.0, 1.0)), 1.0); } } em = ${RAIN ? 'rc * (0.02 + on * (shop ? 2.2 : 3.4) * (r2 > 0.72 ? vec3(0.62, 0.85, 1.0) : vec3(1.0, 0.72, 0.42)))' : 'rc * (0.26 + on * (shop ? 0.5 : uLit > 0.1 ? 1.5 : 0.35) * vec3(1.0, 0.78, 0.5))'}; wc = vec3(0.012, 0.016, 0.018); wr = 0.04;
    if (dr) { vec2 dq = vec2((qa.x) / max(0.1, qa.x + qb.x), qa.y / max(0.1, qa.y + qb.y)); float hd = hs(id + 77.0), pn = step(0.14, dq.x) * step(dq.x, 0.86) * step(0.08, fract(dq.y * 2.0)) * step(fract(dq.y * 2.0), 0.9); ${(() => { const D = (v.doors ?? [[0.06, 0.16, 0.34], [0.3, 0.05, 0.035], [0.2, 0.11, 0.05], [0.05, 0.24, 0.17]]).map(v3); return `wc = (hd < 0.3 ? ${D[0]} : hd < 0.55 ? ${D[1]} : hd < 0.8 ? ${D[2]} : ${D[3]})`; })()} * mix(0.72, 1.05, pn); wr = 0.5; em *= 0.0; }
    if (po.a > 0.5) { wc = po.rgb * 0.7; wr = 0.5; em *= 0.0; } wc = mix(wc, ${v3(v.frame)} * 0.9, fm); wr = mix(wr, 0.45, fm); em *= 1.0 - fm; wN = normalize(N0 + (T * (hs(id + 3.0) - 0.5) + vec3(0.0, hs(id + 9.0) - 0.5, 0.0)) * 0.012 * (1.0 - fm));
  }
  diffuseColor.rgb = mix(wall, wc, wI * det); gR = mix(ro, wr, wI * det); gWN = normalize(mix(gWN, wN, wI * det)); gEm = em * wI * det;
  float cov = (R.y - R.x) * (R.w - R.z); diffuseColor.rgb = mix(diffuseColor.rgb, mix(wall, vec3(0.2, 0.235, 0.27), 0.8), (1.0 - det) * wI); gR = mix(gR, 0.3, (1.0 - det) * wI);
}
{ float ed = fract(vF.y / (${f(v.fl)} * 1.0)); float ln = 1.0 - smoothstep(0.0, 0.05, ed); ${v.set === 'plast' ? 'diffuseColor.rgb *= 1.0 - 0.12 * ln * det;' : ''} }
${v.rails ? `if (id.y > 0.5) { float yb = q.y * cs.y, on = id.y == 2.0 || id.y == 5.0 ? 1.0 : step(R.x - 0.03, q.x) * step(q.x, R.y + 0.03), tp = 1.0 - smoothstep(0.02, 0.02 + fw.y, abs(yb - 0.9)), ba = 1.0 - smoothstep(0.011, 0.011 + fw.x, abs(fract(vF.x * 7.5) - 0.5) / 7.5), m = on * step(yb, 0.92) * max(tp, mix(0.24, ba, 1.0 - smoothstep(0.02, 0.06, fw.x))); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.028), m * 0.92); gEm *= 1.0 - m; }` : ''}${RAIN ? '\ngEm += gSg; diffuseColor.rgb *= 0.42;' : ''}`;
  base(m, set, { scale: 1, normal: 0.8, vsPars: ' varying vec2 vF;', vs: ' vF = uv;' }, decl, col, (sh) => { sh.uniforms.uLit = { value: lit }; sh.uniforms.tSign = { value: signAtlas() }; sh.fragmentShader = sh.fragmentShader; });
  const prev = m._obc; m.onBeforeCompile = (sh, r) => { prev(sh, r); sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += gEm * uRoom;').replace('varying vec2 vF;', 'varying vec2 vF; uniform float uRoom;'); sh.uniforms.uRoom = ROOM; };
  const wt = RAIN ? 'r' : ''; m.customProgramCacheKey = () => `frontd${i}${wt}`; m.userData.sig = `frontd${i}${wt}${lit}`;
  return m;
}
export const ROOM = { value: 1 }; // how bright rooms look next to the daylight outside

// a scan on ordinary uv coordinates, for props
export function scanMaterial(name, o = {}) {
  const s = scan(name), { rep = 1, normal = 1, ...rest } = o, m = new THREE.MeshStandardMaterial({ map: s.map, roughness: 1, ...rest });
  m.onBeforeCompile = (sh) => { sh.uniforms.tNR = { value: s.nr }; sh.uniforms.uRep = { value: rep }; sh.uniforms.uNs = { value: normal };
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D tNR; uniform float uRep, uNs; vec3 sNR;`).replace('#include <map_fragment>', `vec4 sampledDiffuseColor = texture2D(map, vMapUv * uRep); diffuseColor *= sampledDiffuseColor; sNR = texture2D(tNR, vMapUv * uRep).xyz;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * sNR.z;')
      .replace('#include <normal_fragment_maps>', `{ vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vMapUv), s1 = dFdy(vMapUv); vec3 a = cross(q1, normal), b = cross(normal, q0); vec3 T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y; float d = max(dot(T, T), dot(B, B)), k = d == 0.0 ? 0.0 : inversesqrt(d); vec2 n = (sNR.xy * 2.0 - 1.0) * uNs; normal = normalize(T * k * n.x + B * k * n.y + normal); }`); };
  m.customProgramCacheKey = () => 'scan'; m.userData.sig = `scan${name}${rep}${normal}${JSON.stringify(rest)}`; return m;
}
