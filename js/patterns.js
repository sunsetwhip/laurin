// Procedural prints for clothes, helmets and decks. One definition per pattern in JS (thumbnails, spectators)
// and GLSL (rider, bot). Coordinates are rest-pose metres, so a print stays glued to the fabric.
import * as THREE from 'three';
const fr = (v) => v - Math.floor(v), cl = (v) => Math.min(1, Math.max(0, v));
const wave = (x, y, z) => Math.sin(x + 1.7 * Math.sin(y * 0.7 + z * 1.1)) + Math.sin(y * 1.3 + 1.9 * Math.sin(z * 0.8 + x * 0.9)) + Math.sin(z * 1.1 + 1.3 * Math.sin(x * 1.2 + y * 0.6));
const hash = (a, b) => fr(Math.sin(a * 12.9898 + b * 78.233) * 437.585);
// returns [index a, index b, mix]
const F = {
  camo: (x, y, z) => { const v = wave(x * 2.2, y * 2.2, z * 2.2); return v > 1 ? [3, 3, 0] : v > 0.2 ? [2, 2, 0] : v > -0.8 ? [1, 1, 0] : [0, 0, 0]; },
  stripes: (x, y) => [0, 1, fr(y) < 0.5 ? 0 : 1],
  band: (x) => { const a = Math.abs(x); return a < 1 || (a > 1.35 && a < 1.6) ? [1, 1, 0] : [0, 0, 0]; },
  diag: (x, y) => { const v = fr((x + y) * 0.7) * 3; return [Math.floor(v), Math.floor(v), 0]; },
  flannel: (x, y) => { const a = fr(x) < 0.5 ? 0 : 0.5, b = fr(y) < 0.5 ? 0 : 0.5; return fr(x + 0.25) < 0.05 || fr(y + 0.25) < 0.05 ? [2, 2, 0] : [0, 1, a + b]; },
  checker: (x, y, z) => { const v = ((Math.floor(x + 0.5) + Math.floor(y) + Math.floor(z)) % 2 + 2) % 2; return [v, v, 0]; },
  tie: (x, y, z) => { const v = fr(Math.hypot(x, y) * 0.9 + Math.atan2(y, x) / 6.28318 + 0.09 * wave(x * 3, y * 3, z * 3)) * 4, i = Math.floor(v); return [i, (i + 1) % 4, cl((v - i - 0.55) / 0.45)]; },
  fade: (x, y, z, p) => { const t = cl((y / p.s - p.r[0]) / (p.r[1] - p.r[0])) * 2; return t < 1 ? [0, 1, t] : [1, 2, t - 1]; },
  flame: (x, y, z, p) => { const t = (y / p.s - p.r[0]) / (p.r[1] - p.r[0]) + 0.13 * Math.abs(Math.sin(x * 3 + z * 2 + Math.sin(y * 3))) - 0.1 * Math.sin(x * 5 + y * 2); return t < 0.38 ? [0, 0, 0] : t < 0.5 ? [1, 1, 0] : t < 0.6 ? [2, 2, 0] : [3, 3, 0]; },
  galaxy: (x, y, z) => { const v = wave(x * 1.6, y * 1.6, z * 1.6); if (hash(Math.floor(x * 9), Math.floor((y + z) * 9)) > 0.97) return [3, 3, 0]; return v < 0 ? [0, 1, cl(1 + v / 1.5)] : [1, 2, cl(v / 2)]; },
  leo: (x, y, z) => { const q = x + z * 0.7, a = Math.floor(q), b = Math.floor(y), dx = fr(q) - 0.35 - 0.3 * hash(a, b), dy = fr(y) - 0.35 - 0.3 * hash(b, a), d = Math.hypot(dx, dy) + 0.05 * Math.sin(Math.atan2(dy, dx) * 3 + a); return d < 0.17 ? [2, 2, 0] : d < 0.3 ? [1, 1, 0] : [0, 0, 0]; },
};
// (every edge is as soft as the pixel is wide, so prints stay calm far away; W: size of a pixel in the pattern)
const GL = {
  camo: 'float v = pWave(p * 2.2), w = fwidth(v) + 1e-4; c = mix(C0, C1, smoothstep(-0.8 - w, -0.8 + w, v)); c = mix(c, C2, smoothstep(0.2 - w, 0.2 + w, v)); c = mix(c, C3, smoothstep(1.0 - w, 1.0 + w, v));',
  stripes: 'c = mix(C0, C1, pHalf(p.y, W));',
  band: 'float a = abs(p.x); c = mix(C1, C0, smoothstep(1.0 - W, 1.0 + W, a) * (1.0 - smoothstep(1.35 - W, 1.35 + W, a) * (1.0 - smoothstep(1.6 - W, 1.6 + W, a))));',
  diag: 'float v = (p.x + p.y) * 0.7, w = W * 1.0; float a = pLine(v, 0.3333, w), b = pLine(v - 0.3333, 0.3333, w); c = C2 + (C0 - C2) * a + (C1 - C2) * b;',
  flannel: 'float a = pHalf(p.x, W), b = pHalf(p.y, W); c = mix(C0, C1, 0.5 * a + 0.5 * b); c = mix(c, C2, max(pLine(p.x + 0.25, 0.05, W), pLine(p.y + 0.25, 0.05, W)));',
  checker: '\n#ifdef CUT\nfloat a = pHalf((p.x + 0.5) * 0.5, W * 0.5), b = pHalf(p.y * 0.5, W * 0.5); c = mix(C0, C1, a + b - 2.0 * a * b);\n#else\nc = mod(floor(p.x + 0.5) + floor(p.y) + floor(p.z), 2.0) < 0.5 ? C0 : C1;\n#endif\n',
  tie: 'float v = fract(length(p.xy) * 0.9 + atan(p.y, p.x) / 6.28318 + 0.09 * pWave(p * 3.0)) * 4.0, k = smoothstep(0.55, 1.0, fract(v)); c = v < 1.0 ? mix(C0, C1, k) : v < 2.0 ? mix(C1, C2, k) : v < 3.0 ? mix(C2, C3, k) : mix(C3, C0, k);',
  fade: 'float t = clamp((p.y / PS - R0) / (R1 - R0), 0.0, 1.0) * 2.0; c = t < 1.0 ? mix(C0, C1, t) : mix(C1, C2, t - 1.0);',
  flame: 'float t = (p.y / PS - R0) / (R1 - R0) + 0.13 * abs(sin(p.x * 3.0 + p.z * 2.0 + sin(p.y * 3.0))) - 0.1 * sin(p.x * 5.0 + p.y * 2.0), w = fwidth(t) + 1e-4; c = mix(C0, C1, smoothstep(0.38 - w, 0.38 + w, t)); c = mix(c, C2, smoothstep(0.5 - w, 0.5 + w, t)); c = mix(c, C3, smoothstep(0.6 - w, 0.6 + w, t));',
  galaxy: 'float v = pWave(p * 1.6); c = v < 0.0 ? mix(C0, C1, clamp(1.0 + v / 1.5, 0.0, 1.0)) : mix(C1, C2, clamp(v / 2.0, 0.0, 1.0)); vec2 g = vec2(p.x, p.y + p.z) * 9.0, f = fract(g) - 0.5; float h = pHash(floor(g)); if (h > 0.94) c = mix(c, C3, (1.0 - smoothstep(0.1, 0.3 + W * 6.0, length(f))) * (h > 0.98 ? 1.0 : 0.6) / (1.0 + W * 8.0));',
  leo: 'vec2 q = vec2(p.x + p.z * 0.7, p.y); q.x += 0.5 * mod(floor(q.y), 2.0) + 0.22 * sin(q.y * 1.7); vec2 a = floor(q); float h1 = pHash(a), h2 = pHash(a.yx + 7.0), h3 = pHash(a + 3.7); vec2 d2 = fract(q) - 0.5 - 0.22 * (vec2(h1, h2) - 0.5); d2.x *= 0.85 + 0.4 * h3; float t = atan(d2.y, d2.x), r = 0.27 + 0.1 * h2, d = length(d2) * (1.0 + 0.13 * sin(t * 2.0 + h1 * 6.3) + 0.08 * sin(t * 3.0 + h3 * 6.3)), w = min(W, 0.3) + 0.012, gap = smoothstep(0.25, 0.55, sin(t * (h3 > 0.5 ? 2.0 : 3.0) + h2 * 6.3)); c = mix(C2, C0, smoothstep(r - 0.1 - w, r - 0.1 + w, d)); c = mix(c, C1, smoothstep(r - 0.11 - w, r - 0.11 + w, d) * (1.0 - smoothstep(r - w, r + w, d)) * (1.0 - 0.95 * gap));',
};
// clothes: prints run along the cloth the way it is cut. Front and back of a shirt meet at the side seams, a sleeve is its own piece that
// runs down the arm, trouser legs are measured around the leg
const CUT = {
  top: `vec3 pCut(vec3 r) { float x = abs(r.x), sg = r.x < 0.0 ? -1.0 : 1.0;
    if (x > 0.172 + max(0.0, 1.2 - r.y) * 0.3) { vec2 q = vec2(x - 0.19, r.y - 1.36); float e = q.x * 0.8 + q.y * 0.6; return vec3(sg * SR * atan(r.z, e + 1e-5), 1.36 - (q.x * 0.6 - q.y * 0.8), 0.0); }
    float up = smoothstep(1.27, 1.37, r.y), b = 0.14; return vec3(mix(0.155 * atan(r.x / 0.18, abs(r.z) / b + 1e-4), r.x, up), r.y < 1.3 ? r.y : 1.3 + length(vec2(r.y - 1.3, max(0.0, b - abs(r.z)))), 0.0); }`,
  legs: `vec3 pCut(vec3 r) { float sg = r.x < 0.0 ? -1.0 : 1.0; return vec3(mix(sg * 0.092 + 0.085 * atan(r.x - sg * 0.092, abs(r.z) + 1e-4), 0.155 * atan(r.x / 0.17, abs(r.z) / 0.115 + 1e-4), smoothstep(0.78, 0.92, r.y)), r.y, 0.0); }`,
};
const FLAT = ['stripes', 'diag', 'flannel', 'checker', 'leo'], MID = { top: [0, 1.24, 0], legs: [0.1, 0.72, 0] };
const hx = (h, k) => (h >> k) & 255;
export function patternColor(p, x, y, z) {
  if (p.ax === 'z') [y, z] = [z, y];
  const [a, b, t] = F[p.t](x * p.s, y * p.s, z * p.s, p), A = p.c[a % p.c.length], B = p.c[b % p.c.length], m = (k) => Math.round(hx(A, k) + (hx(B, k) - hx(A, k)) * t);
  return (m(16) << 16) | (m(8) << 8) | m(0);
}
/** cloth, leather and paint never give back more than four fifths of the light: whiter than that, sunlit things lose their shape */
export const calm = (c) => { const k = Math.max(c.r, c.g, c.b); return k > 0.7 ? c.multiplyScalar((0.7 + 0.12 * (1 - Math.exp((0.7 - k) / 0.12))) / k) : c; };
// what differs from the plain colour of the material (a printed logo) stays on top. cut: 'top' or 'legs' for clothes, long: sleeves to the wrist
export function applyPattern(mat, p, cut, long) {
  if (!p) return mat;
  const v3 = (c) => `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`, f = (n) => Number(n).toFixed(4), flat = cut && cut !== 'hat' && FLAT.includes(p.t);
  const hat = cut === 'hat'; // the hat's own cloth coordinates (hats.js): round the head and up the wall, out along the brim, flat across the top
  const body = () => GL[p.t].replace(/\bC(\d)\b/g, (_, i) => { const c = new THREE.Color(p.c[i % p.c.length]); return v3(mat.metalness > 0.5 ? c : calm(c)); }).replaceAll('PS', f(p.s)).replaceAll('R0', f(p.r?.[0] ?? 0)).replaceAll('R1', f(p.r?.[1] ?? 1));
  const at = flat ? 'pCut(vRest)' : cut && !hat && p.t === 'tie' ? (cut === 'legs' ? `vec3(abs(vRest.x) - ${f(MID.legs[0])}, vRest.y - ${f(MID.legs[1])}, vRest.z)` : `vec3(vRest.x, vRest.y - ${f(MID.top[1])}, vRest.z)`) : `vRest${p.ax === 'z' ? '.xzy' : ''}`;
  mat.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vRest;${hat ? ' attribute vec4 aK;' : cut ? ' attribute vec3 aRest;' : ''}`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvRest = ${hat ? 'aK.w > 1.5 ? vec3(aK.x * 0.105, -aK.y, 0.0) : aK.w > 0.5 ? vec3(aK.x * 0.105, aK.y, 0.0) : vec3(position.x, position.z + 0.3, 0.0)' : cut ? 'aRest' : 'position'};`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      ${flat ? '#define CUT\n' : ''}varying vec3 vRest;
      float pWave(vec3 p) { return sin(p.x + 1.7 * sin(p.y * 0.7 + p.z * 1.1)) + sin(p.y * 1.3 + 1.9 * sin(p.z * 0.8 + p.x * 0.9)) + sin(p.z * 1.1 + 1.3 * sin(p.x * 1.2 + p.y * 0.6)); }
      float pHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 437.585); }
      float pInt(float t, float d) { return floor(t) * d + min(fract(t), d); }
      float pLine(float t, float d, float w) { return (pInt(t + 0.5 * w, d) - pInt(t - 0.5 * w, d)) / w; } // share of the pixel covered by a line as wide as d of a period
      float pHalf(float t, float w) { return pLine(t + 0.5, 0.5, w); }
      ${flat ? CUT[cut].replaceAll('SR', long ? '0.07' : '0.082') : ''}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
      { vec3 p = ${at} * ${f(p.s)}, c; float W = max(1e-3, length(fwidth(vRest)) * ${f(p.s)}); ${body()}
        diffuseColor.rgb = mix(c, diffuseColor.rgb, smoothstep(0.04, 0.2, distance(diffuseColor.rgb, ${v3(mat.color)}))); }`);
  };
  mat.customProgramCacheKey = () => JSON.stringify([p, mat.color.getHex(), mat.metalness > 0.5, cut, !!long]); // the plain colour is read when the shader is made: the rig may have calmed it by then
  return mat;
}
