// High-rises: five kinds of front in one shader (curtain wall, fins, ribbon windows, punched windows, balconies), each measured in
// metres and filtered over the size of a pixel, so a tower 400 m away neither flickers nor turns into a flat grey box.
import * as THREE from 'three';
import { U } from './gfx.js';
import { RAIN } from './env.js';

const GLASS = [[0.42, 0.56, 0.68], [0.36, 0.5, 0.56], [0.5, 0.6, 0.66], [0.3, 0.4, 0.52], [0.52, 0.45, 0.36], [0.4, 0.55, 0.52]];
const STONE = [[0.78, 0.72, 0.62], [0.84, 0.82, 0.78], [0.62, 0.6, 0.58], [0.6, 0.42, 0.33], [0.72, 0.62, 0.5], [0.46, 0.47, 0.5], [0.8, 0.7, 0.56]];

// floor plans as closed outlines, clockwise seen from above, each edge with the outward direction at both ends
export function plan(kind, w, d, R) {
  const P = [], hw = w / 2, hd = d / 2, m = Math.min(w, d);
  if (kind === 'oval') { const n = 26; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; P.push([Math.cos(a) * hw, Math.sin(a) * hd]); } return edges(P, true); }
  if (kind === 'round') { const r = m * (0.18 + R() * 0.16), n = 6, c = [[hw - r, hd - r, 0], [-hw + r, hd - r, 1], [-hw + r, -hd + r, 2], [hw - r, -hd + r, 3]]; for (const [x, z, q] of c) for (let i = 0; i <= n; i++) { const a = (q + i / n) * Math.PI / 2; P.push([x + Math.cos(a) * r, z + Math.sin(a) * r, Math.cos(a), Math.sin(a)]); } return edges(P, true); }
  if (kind === 'chamfer') { const c = m * (0.14 + R() * 0.12); return edges([[hw, -hd + c], [hw, hd - c], [hw - c, hd], [-hw + c, hd], [-hw, hd - c], [-hw, -hd + c], [-hw + c, -hd], [hw - c, -hd]]); }
  if (kind === 'notch') { const c = m * 0.16; return edges([[hw, -hd + c], [hw, hd - c], [hw - c, hd - c], [hw - c, hd], [-hw + c, hd], [-hw + c, hd - c], [-hw, hd - c], [-hw, -hd + c], [-hw + c, -hd + c], [-hw + c, -hd], [hw - c, -hd], [hw - c, -hd + c]]); }
  return edges([[hw, -hd], [hw, hd], [-hw, hd], [-hw, -hd]]);
}
function edges(P, smooth) {
  const E = [];
  for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz); if (L < 1e-4) continue; const n = [dz / L, -dx / L], na = smooth ? (a.length > 2 ? [a[2], a[3]] : unit(a)) : n, nb = smooth ? (b.length > 2 ? [b[2], b[3]] : unit(b)) : n; E.push({ a, b, L, na, nb }); }
  E.outline = P; return E;
}
const unit = (p) => { const l = Math.hypot(p[0], p[1]) || 1; return [p[0] / l, p[1] / l]; };

export class Towers {
  /** lit: share of windows with light in them, if not the usual one for day or evening */
  constructor(day, lit) { this.p = []; this.n = []; this.u = []; this.a = []; this.c = []; this.day = day; this.lit = lit; }
  v(x, y, z, nx, ny, nz, u, w, A, C) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.u.push(u, w); this.a.push(A[0], A[1], A[2], A[3]); this.c.push(C[0], C[1], C[2]); }
  walls(E, k, cx, cz, y0, y1, A, C, u0 = 0) {
    let u = u0; const q = (p) => [cx + p[0] * k, cz + p[1] * k];
    for (const e of E) { const [ax, az] = q(e.a), [bx, bz] = q(e.b), L = e.L * k, s = (x, z, y, n, w) => this.v(x, y, z, n[0], 0, n[1], w, y, A, C);
      s(ax, az, y0, e.na, u); s(bx, bz, y1, e.nb, u + L); s(bx, bz, y0, e.nb, u + L); s(ax, az, y0, e.na, u); s(ax, az, y1, e.na, u); s(bx, bz, y1, e.nb, u + L); u += L; }
  }
  cap(E, k, cx, cz, y, A, C) { const P = E.outline; for (let i = 0; i < P.length; i++) { const a = P[i], b = P[(i + 1) % P.length]; for (const [x, z] of [[0, 0], b, a]) this.v(cx + x * k, y, cz + z * k, 0, 1, 0, x, z, A, C); } }
  box(x, y0, z, w, h, d, C) { const E = plan('rect', w, d); this.walls(E, 1, x, z, y0, y0 + h, [5, 0, y0 + h, 0], C); this.cap(E, 1, x, z, y0 + h, [5, 0, 0, 0], C); }
  /** b: {x,z,w,d,h}, from: height where the tower starts (on top of a podium), dark: list for thin steel */
  add(b, R, dark, from = 0) {
    const h = b.h, m = Math.min(b.w, b.d), slim = h / m, seed = Math.round(R() * 360) / 4, r = R(); let st = h > 90 ? (r < 0.48 ? 0 : r < 0.72 ? 1 : r < 0.88 ? 2 : 4) : h > 45 ? (r < 0.26 ? 0 : r < 0.5 ? 1 : r < 0.68 ? 2 : r < 0.84 ? 3 : 4) : (r < 0.12 ? 0 : r < 0.24 ? 1 : r < 0.46 ? 2 : r < 0.8 ? 3 : 4);
    const s = R(), kind = st === 0 ? (s < 0.3 ? 'rect' : s < 0.52 ? 'chamfer' : s < 0.8 ? 'round' : slim > 2.2 ? 'oval' : 'notch') : st === 4 ? (s < 0.5 ? 'rect' : s < 0.8 ? 'round' : 'notch') : (s < 0.6 ? 'rect' : s < 0.8 ? 'chamfer' : 'notch');
    const pal = st === 0 ? GLASS : STONE, c0 = pal[Math.floor(R() * pal.length)], t = 0.9 + R() * 0.22, C = c0.map((v) => v * t), E = plan(kind, b.w, b.d, R), A = [st, seed, h, 0], fl = 3.7;
    const up = (k) => from + Math.round((h - from) * k / fl) * fl, tiers = st === 1 || st === 3 ? (h > 55 ? [[0, 1], [0.5 + R() * 0.2, 0.84], [0.78 + R() * 0.1, 0.66]] : h > 32 ? [[0, 1], [0.7 + R() * 0.15, 0.8]] : [[0, 1]]) : h > 70 && R() < 0.45 ? [[0, 1], [0.62 + R() * 0.25, 0.82]] : [[0, 1]];
    if (h > 60 && !from && st === 0) { const F = plan('rect', b.w * 1.16, b.d * 1.16), ph = 11 + R() * 8, S = STONE[Math.floor(R() * STONE.length)]; this.walls(F, 1, b.x, b.z, 0, ph, [2, seed + 7, ph, 0], S); this.cap(F, 1, b.x, b.z, ph, [5, 0, 0, 0], [0.3, 0.3, 0.3]); }
    let k = 1; tiers.forEach(([q, w], i) => { k = w; const y0 = i ? up(q) : from, y1 = i + 1 < tiers.length ? up(tiers[i + 1][0]) : h; this.walls(E, k, b.x, b.z, y0, y1, [st, seed + i * 3, y1, 0], C, i * 37); this.cap(E, k, b.x, b.z, y1 - 0.9, [5, 0, 0, 0], [0.28, 0.28, 0.29]); });
    // roof: plant room, cooling units, masts
    const rw = b.w * k, rd = b.d * k; this.box(b.x + (R() - 0.5) * rw * 0.2, h - 1, b.z + (R() - 0.5) * rd * 0.2, rw * (0.4 + R() * 0.2), 3.5 + R() * 4, rd * (0.4 + R() * 0.2), st === 0 ? [0.3, 0.32, 0.34] : C.map((v) => v * 0.75));
    for (let i = 0; i < 3; i++) this.box(b.x + (R() - 0.5) * rw * 0.7, h - 0.9, b.z + (R() - 0.5) * rd * 0.7, 1.4 + R() * 2, 1.8, 1.4 + R() * 2, [0.42, 0.43, 0.44]);
    if (dark && h > 75 && R() < 0.6) { const L = 10 + R() * 22, g = new THREE.CylinderGeometry(0.12, 0.45, L, 6); g.translate(b.x, h + 3 + L / 2, b.z); dark.push(g); }
  }
  mesh() {
    if (!this.p.length) return null; const g = new THREE.BufferGeometry(), f = (n, a, k) => g.setAttribute(n, new THREE.Float32BufferAttribute(a, k));
    f('position', this.p, 3); f('normal', this.n, 3); f('uv', this.u, 2); f('aT', this.a, 4); f('aC', this.c, 3); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, towerMaterial(this.day, this.lit)); m.castShadow = true; m.receiveShadow = true; m.userData.noAO = true; return m;
  }
}
const PARS = `
varying vec2 tUV; varying vec4 tA; varying vec3 tC, tN; uniform float uLit, uWet; float tRo, tMe; vec3 tNw, tEm;
#ifndef GFX_SUN
#define GFX_SUN
uniform vec3 uSunW;
#endif
float th(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float bar(float x, float p, float w, float f){ x /= p; w = clamp(w / p, 0.0, 1.0); f = max(f / p, 1e-4); float a = x - f * 0.5, b = x + f * 0.5; return clamp((floor(b) * w + min(fract(b), w) - floor(a) * w - min(fract(a), w)) / f, 0.0, 1.0); }`;
const COL = `
{ vec3 N0 = normalize(tN), T = normalize(vec3(-N0.z, 0.0, N0.x) + 1e-5); vec2 f = fwidth(tUV) + 1e-5; float u = tUV.x + floor(tA.y * 4.0 + 0.5) * 0.25, y = tUV.y, st = floor(tA.x + 0.5), sd = floor(tA.y * 4.0 + 0.5) * 0.25; /* exact: a value that is off in the last digit would turn every hash into noise */ tNw = N0; tEm = vec3(0.0);
  vec3 c = tC; float gl = 0.0, dk = 0.0, sh = 0.0; tRo = 0.85; tMe = 0.0; vec2 cell = vec2(1.5, 3.7);
  float sn = max(dot(N0, uSunW), 0.0), sx = sn > 0.05 ? dot(uSunW, T) / sn : 0.0, sy = sn > 0.05 ? uSunW.y / sn : 0.0; // how far a ledge throws its shadow across the front
  if (st < 4.5) {
    vec3 gt = st < 0.5 ? tC : mix(vec3(0.34, 0.42, 0.48), vec3(0.42, 0.4, 0.36), th(vec2(sd, 4.0)));
    if (st < 0.5) { // curtain wall: glass everywhere, darker bands in front of the floors, thin profiles
      float sp = bar(y, 3.7, 0.95, f.y), mu = max(bar(u, 1.5, 0.07, f.x), bar(y, 3.7, 0.08, f.y)); gl = 1.0 - mu; c = mix(vec3(0.09, 0.1, 0.11), vec3(0.62), step(0.5, th(vec2(sd, 1.0)))); gt *= 1.0 - 0.32 * sp; tRo = 0.4; dk = 0.0;
      if (th(vec2(sd, 2.0)) > 0.55) { float fi = bar(u, 6.0, 0.28, f.x); gl *= 1.0 - fi; }
    } else if (st < 1.5) { // stone fins from top to bottom
      float p = 2.6 + floor(th(vec2(sd, 5.0)) * 3.0) * 0.5, w = p * 0.34, pi = bar(u, p, w, f.x), sp = bar(y, 3.7, 1.15, f.y), o = 0.45 * sx; cell = vec2(p, 3.7);
      gl = (1.0 - pi) * (1.0 - sp); dk = (1.0 - pi) * sp; sh = clamp(bar(u + min(-o, 0.0) * -0.0 - max(o, 0.0) * -1.0, p, w + abs(o), f.x) - pi, 0.0, 1.0);
    } else if (st < 2.5) { // ribbons
      float b = bar(y, 3.7, 1.55, f.y); gl = (1.0 - b) * (1.0 - bar(u, 1.5, 0.08, f.x)); dk = (1.0 - b) - gl; sh = clamp(bar(y + 0.5 * sy, 3.7, 1.55 + 0.5 * sy, f.y) - b, 0.0, 1.0) * 0.9;
    } else if (st < 3.5) { // single windows, set back
      float px = 3.1, a = bar(u, px, 1.45, f.x), b = bar(y, 3.7, 1.75, f.y); cell = vec2(px, 3.7); float win = (1.0 - a) * (1.0 - b); float fr = 1.0 - (1.0 - bar(u - 1.45, px, 0.08, f.x)) * (1.0 - bar(u - 2.24, px, 0.07, f.x)) * (1.0 - bar(u - 3.02, px, 0.08, f.x)); gl = win * (1.0 - fr); dk = win * fr * 0.0;
      sh = win * clamp(bar(y + 0.22 * sy, 3.7, 1.75 + 0.22 * sy, f.y) - b + 0.0, 0.0, 1.0); c = mix(c, vec3(0.86, 0.85, 0.82), win * fr); c *= 1.0 - 0.18 * bar(y - 1.5, 3.7, 0.25, f.y) * (1.0 - a);
    } else { // balconies: pale slabs, glass rails, shade behind
      float sl = bar(y, 3.35, 0.3, f.y), ra = bar(y - 0.3, 3.35, 1.0, f.y), pw = bar(u, 7.2, 0.35, f.x), in1 = (1.0 - sl) * (1.0 - pw); cell = vec2(3.6, 3.35);
      float gw = 1.0 - bar(u, 3.6, 1.1, f.x); gl = in1 * gw * (1.0 - ra * 0.55); c = mix(c * 0.8, vec3(0.86, 0.85, 0.83), clamp(sl + pw, 0.0, 1.0)); c = mix(c, vec3(0.5, 0.58, 0.6), in1 * ra * 0.5); sh = in1 * (1.0 - ra * 0.6) * clamp(0.35 + 0.5 * sy, 0.0, 0.85);
    }
    float pk = 1.0 - smoothstep(0.25, 0.9, max(f.x / cell.x, f.y / cell.y)); vec2 id = floor(vec2(u / cell.x, y / cell.y)); float h1 = th(id + sd), h2 = th(id * 1.7 + sd + 5.0);
    // glass: mostly mirror; some panes have their blinds down, no two sit at quite the same angle
    float bs = st < 0.5 ? 0.06 : 0.22, bl = step(1.0 - bs, h2) * pk + bs * (1.0 - pk); vec3 gc = gt * (0.88 + 0.18 * mix(0.5, h1, pk)); float pr = st < 0.5 ? 0.92 : 0.8;
    vec3 wob = T * (h1 - 0.5) * 0.012 + vec3(0.0, (h2 - 0.5) * 0.01, 0.0) + vec3(0.0, 0.012 * sin(y * 0.11 + sd) , 0.0);
    c = mix(c, tC * 0.42, dk); c *= 1.0 - 0.5 * sh * (1.0 - gl); gc *= 1.0 - 0.35 * sh; gc = mix(gc, vec3(0.62, 0.6, 0.55), bl * 0.35); pr *= 1.0 - bl * 0.45;
    c *= 0.9 + 0.2 * th(vec2(floor(u / 40.0), sd)); c = mix(c, gc, gl); tMe = pr * gl; tRo = mix(tRo, 0.07 + 0.25 * bl, gl); tNw = normalize(N0 + wob * gl * pk * (uLit > 0.1 ? 0.35 : 1.0) + T * 0.0);
    float on = pk * step(1.0 - uLit, h1) + (1.0 - pk) * uLit; tEm = (uLit > 0.3 ? mix(vec3(1.0, 0.74, 0.44), vec3(0.72, 0.88, 1.0), step(0.62, th(id * 2.3 + sd))) : vec3(1.0, 0.74, 0.44)) * on * gl * (uLit < 0.0 ? 0.0 : uLit > 0.1 ? 0.8 : 0.3) * (0.5 + h2);
    if (uWet > 0.5) { c *= 0.11; tEm *= 4.2; tMe *= 0.5; tRo = max(tRo, 0.3); }
    float cr = tA.z > 70.0 ? 2.6 + 2.4 * th(vec2(sd, 9.0)) : 1.1, top = smoothstep(cr + f.y, cr - f.y, tA.z - y); float lv = bar(u, 0.6, 0.24, f.x); // crown: louvres in front of the plant
    if (top > 0.0) { c = mix(c, mix(vec3(0.16), mix(tC, vec3(0.5), 0.4), lv), top); tMe *= 1.0 - top * 0.7; tRo = mix(tRo, 0.5, top); tEm *= 1.0 - top; }
    c *= mix(0.62, 1.0, smoothstep(0.0, 45.0, y));
  } else c *= 0.8;
  diffuseColor.rgb = c; }`;
function towerMaterial(day, lit = day ? 0.04 : RAIN ? 0.055 : 0.13) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uLit = { value: lit }; sh.uniforms.uWet = { value: RAIN ? 1 : 0 };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aT; attribute vec3 aC; varying vec2 tUV; varying vec4 tA; varying vec3 tC, tN;').replace('#include <begin_vertex>', '#include <begin_vertex>\n tUV = uv; tA = aT; tC = aC; tN = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + PARS).replace('#include <map_fragment>', COL).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = tRo;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = tMe;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(tNw, 0.0)).xyz);').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += tEm;');
  };
  m.customProgramCacheKey = () => 'tower1'; m.userData.sig = `tower1${lit}`; return m;
}

// a skyline that rises to a centre: broad mid-rises in front, a dense core, a smaller second one, one landmark
export function skyline(R, x0, zc, zA, zB) {
  const out = [], c1 = zc + 40 + (R() - 0.5) * 60, c2 = c1 - 210 - R() * 40, env = (z) => Math.exp(-(((z - c1) / 95) ** 2)) + 0.5 * Math.exp(-(((z - c2) / 60) ** 2));
  for (const [dx, lo, hi, gap] of [[0, 14, 26, 6], [38, 18, 60, 9], [84, 24, 120, 10], [134, 26, 165, 12], [190, 30, 150, 14]]) {
    let z = zA + R() * 20; while (z < zB) { const d = 18 + R() * 20, w = 18 + R() * 16, e = env(z + d / 2), h = dx ? lo + (hi - lo) * e * (0.45 + 0.55 * R()) + R() * 14 : lo + R() * (hi - lo); if (R() < 0.12 && dx) { z += d; continue; } out.push({ x: x0 + dx + w / 2 + R() * 8, z: z + d / 2, w, d, h, v: Math.floor(R() * 7) }); z += d + gap * (0.6 + R()); }
  }
  out.push({ x: x0 + 118, z: c1 + 12, w: 34, d: 34, h: 214, v: 2 }); return out;
}
