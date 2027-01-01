// Surroundings: golden-hour sky, sun, sea, beach, palms, city, fences, lamps, props.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as P from './park.js';
import { rng, fbm, ridged } from './noise.js';
import { fenceTex, wallText } from './textures.js';
import { triMaterial, frontMaterial, scanMaterial, FRONTS } from './mats.js';
import { image, mask, skyLight } from './tex.js';
import * as LIGHT from './skylight.js';
import { U, ENC, setPenumbra, shadowMap, keepOut } from './gfx.js';
import { mergeGeos } from './build.js';
import { Towers, skyline } from './towers.js';
import { glows } from './glow.js';
import { Kit } from './kit.js';
import { lampSpots } from './deco.js';
import { barriers } from './rims.js';

// time of day: midday by default, sunset over the sea as an option. Both skies are computed cloudscapes.
export let DAY = true, NIGHT = false, POLAR = false, RAIN = false; // RAIN: a night in the rain, lit by signs and street lamps · POLAR: a night far in the north, with northern lights
export const SUN_DIR = new THREE.Vector3(0, 1, 0);
export const SUN_E = [0, 0, 0], SKY_L = [1, 1, 1];
const SKIES = { day: { u: 214.1 / 360, el: 34, pic: 30, az: [-0.82, 0.57], sun: [1.0, 0.885, 0.735], E: 11.8, ground: [0.36, 0.33, 0.28] }, grove: { u: 214.1 / 360, el: 45, pic: 30, az: [-0.82, 0.57], sun: [1.0, 0.885, 0.72], E: 12.5, ground: [0.3, 0.29, 0.22] }, dusk: { u: 239.6 / 360, el: 15, az: [-0.9, 0.43], sun: [1.0, 0.655, 0.375], E: 15.5, soft: 0.38, ground: [0.36, 0.28, 0.24] }, night: { u: 0.5, el: 52, az: [-0.8, -0.52], sun: [0.88, 0.94, 1.0], E: 6.4, ground: [0.07, 0.068, 0.085] }, polar: { u: 0.5, el: 47, az: [-0.62, 0.78], sun: [1.0, 0.95, 0.86], E: 3.5, ground: [0.1, 0.14, 0.17] }, rain: { u: 0.5, el: 60, az: [-0.55, -0.6], sun: [0.66, 0.86, 1.0], E: 1.25, ground: [0.026, 0.031, 0.036] } }; // night: floodlights from a mast
let S0 = SKIES.day;
export function setTime(tod) {
  POLAR = tod === 'polar'; RAIN = tod === 'rain'; U.uLift.value.set(0.3, RAIN ? 9 : 5); if (RAIN) { U.uGrS.value.set(0.74, 1.0, 1.12); U.uGrH.value.set(1.05, 1.0, 0.93); U.uGrL.value.set(0.0, 0.0035, 0.0055); } else { U.uGrS.value.set(1, 1, 1); U.uGrH.value.set(1, 1, 1); U.uGrL.value.set(0, 0, 0); } NIGHT = tod === 'night' || POLAR || RAIN; DAY = !NIGHT && tod !== 'sunset'; S0 = POLAR ? SKIES.polar : RAIN ? SKIES.rain : NIGHT ? SKIES.night : tod === 'grove' ? SKIES.grove : DAY ? SKIES.day : SKIES.dusk; // grove: a higher sun, so light gets past the treetops
  const e = S0.el * Math.PI / 180, l = Math.hypot(S0.az[0], S0.az[1]); SUN_DIR.set(S0.az[0] / l * Math.cos(e), Math.sin(e), S0.az[1] / l * Math.cos(e)); U.uSunW.value.copy(SUN_DIR);
  for (let c = 0; c < 3; c++) { SUN_E[c] = S0.sun[c] * S0.E; SKY_L[c] = POLAR ? [0.07, 0.19, 0.2][c] : RAIN ? [0.026, 0.041, 0.047][c] : NIGHT ? [0.15, 0.12, 0.21][c] : DAY ? [0.42, 0.48, 0.64][c] : [0.47, 0.5, 0.64][c]; }
  U.uGround.value.set(...S0.ground); U.uSoft.value = S0.soft || 0;
  if (POLAR) { U.uHaze.value.setRGB(0.022, 0.06, 0.08); U.uHazeSun.value.setRGB(0.03, 0.085, 0.09); U.uHazeP.value.set(0.0011, 0.011, 0.9, 7); }
  else if (RAIN) { U.uHaze.value.setRGB(0.07, 0.061, 0.041); U.uHazeSun.value.setRGB(0.075, 0.07, 0.052); U.uHazeP.value.set(0.003, 0.011, 0.96, 7); }
  else if (NIGHT) { U.uHaze.value.setRGB(0.085, 0.06, 0.13); U.uHazeSun.value.setRGB(0.12, 0.075, 0.13); U.uHazeP.value.set(0.0011, 0.011, 0.9, 7); }
  else if (DAY) { U.uHaze.value.setRGB(0.74, 0.96, 1.25); U.uHazeSun.value.setRGB(1.8, 1.62, 1.38); U.uHazeP.value.set(0.0011, 0.011, 0.9, 7); } else { U.uHaze.value.setRGB(0.9, 0.78, 0.8); U.uHazeSun.value.setRGB(2.9, 1.7, 0.92); U.uHazeP.value.set(0.0011, 0.012, 0.9, 7); }
}
setTime((() => { try { return JSON.parse(globalThis.localStorage?.getItem('sunsetwhip.v1') || '{}').tod; } catch { return null; } })());

const SKY_VS = /* glsl */`varying vec3 vDir; void main(){ vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`;
const SKY_FS = /* glsl */`
uniform float uEnc; uniform sampler2D tSky, tMask; uniform vec3 uSun, uLow, uHaze, uHazeSun; uniform float uRoll, uDay, uCut, uDisk, uTilt;
varying vec3 vDir;
void main(){
  vec3 d = normalize(vDir); float el = asin(clamp(d.y, -1.0, 1.0)) / 3.14159265, az = atan(d.z, d.x) / 6.2831853 + uRoll; el -= uTilt * sin(clamp(el, 0.0, 0.5) * 6.2831853);
  float v = (0.5 - el) / uCut; vec2 uv = vec2(az, 1.0 - v), dx = dFdx(uv), dy = dFdy(uv); dx.x -= floor(dx.x + 0.5); dy.x -= floor(dy.x + 0.5);
  vec3 c = textureGrad(tSky, uv, dx, dy).rgb;
  // the picture has 8 bits: where it is almost even its steps show as bands and squares. From coarse to fine: only what stands out from the smooth run of the colour is added
  { float o = log2(float(textureSize(tSky, 0).x) / 4096.0); vec3 s = textureLod(tSky, uv, o + 5.5).rgb, t, e; float k = 0.004;
    #define FINER(T) t = T; e = abs(t - s); s = mix(s, t, smoothstep(k, k * 3.0, max(e.r, max(e.g, e.b)))); k += 0.001;
    FINER(textureLod(tSky, uv, o + 4.3).rgb) FINER(textureLod(tSky, uv, o + 3.2).rgb) FINER(textureLod(tSky, uv, o + 2.1).rgb) FINER(c) c = s; }
  // fine cloud structure where the photo runs out of pixels
  vec2 q = d.xz / (abs(d.y) + 0.25); float n = texture2D(tMask, q * 0.9).b + texture2D(tMask, q * 2.3).b * 0.5 - 0.75; float cl = uDay > 0.5 ? smoothstep(0.42, 0.7, c.r) * (1.0 - smoothstep(0.93, 1.0, c.r)) : 0.4;
  c *= 1.0 + n * 0.018 * cl;
  c = pow(c, vec3(2.2)) * 4.0; float sd = max(dot(d, uSun), 0.0);
  if (uDay > 0.5) { // the picture has a brown halo around the sun: take it out, put clean light in (not over thick cloud)
    float th = acos(min(sd, 1.0)) * 57.29578, h = 1.79 * exp(-pow(th / 17.0, 1.5)), thick = smoothstep(0.5, 1.3, c.r - 0.28 - h); vec3 g = vec3(1.0, 0.95, 0.86) * 1.5 * exp(-pow(th / 6.5, 1.2)) + vec3(0.42, 0.46, 0.5) * exp(-th / 19.0);
    c = max(c + (g - vec3(1.0, 0.68, 0.39) * h) * (1.0 - thick), vec3(0.02)); }
  if (uDay > 0.5) { float m = max(c.r, max(c.g, c.b)), bl = smoothstep(0.08, 0.5, (c.b - c.r) / max(c.b, 1e-3)); c *= mix(vec3(1.0), vec3(0.72, 0.98, 1.16), bl); c *= (min(m, 0.9) + max(0.0, m - 0.9) * 0.42) / max(m, 1e-3); float l = dot(c, vec3(0.3, 0.5, 0.2)); c = mix(c, l * mix(vec3(0.7, 1.02, 1.38), vec3(0.96, 1.0, 1.05), smoothstep(0.6, 1.2, l)), 0.85 * (1.0 - bl) * smoothstep(0.6, 0.05, d.y)); // a cleaner blue, and clouds that keep their shape
    c = mix(c, vec3(0.96, 1.16, 1.38), 0.62 * exp(-max(d.y, 0.0) * 9.0)); } // light in the air above the horizon
  if (uDay < 0.5) { float w = clamp(dot(normalize(d.xz + 1e-4), normalize(uSun.xz)) * 0.5 + 0.5, 0.0, 1.0), up = smoothstep(0.02, 0.62, d.y), cool = clamp(0.92 * (1.0 - w * w) + 0.75 * up, 0.0, 1.0), l = dot(c, vec3(0.3, 0.5, 0.2)), cl = smoothstep(0.55, 1.5, l); c = mix(c, vec3(l) * mix(vec3(0.46, 0.77, 1.3), vec3(1.12, 0.98, 0.98), cl), cool * mix(0.88, 0.5, cl)); } // warm around the sun, clear blue above and behind
  c += (uDay > 0.5 ? vec3(1.0, 0.94, 0.82) * (pow(sd, 90.0) * 0.8 + smoothstep(0.99985, 0.99992, sd) * 60.0) : vec3(1.0, 0.5, 0.2) * (pow(sd, 40.0) * 0.25 + pow(sd, 400.0) * 2.0 + smoothstep(0.9998, 0.99989, sd) * 26.0)) * uDisk;
  vec3 hz = mix(uHaze, uHazeSun, pow(sd, 7.0)); c = mix(c, hz, smoothstep(0.012, -0.006, d.y));
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  ${ENC}
}`;
// night over a big city: its light on the haze and on thin clouds, a few stars, the moon
const NIGHT_FS = /* glsl */`
uniform float uEnc; uniform sampler2D tMask; varying vec3 vDir;
void main(){
  vec3 d = normalize(vDir); float y = max(d.y, 0.0), w = 0.5 + 0.5 * dot(normalize(d.xz + 1e-4), vec2(0.86, 0.5));
  vec3 c = mix(vec3(0.03, 0.035, 0.085), vec3(0.008, 0.012, 0.036), smoothstep(0.0, 0.8, y)) + mix(vec3(0.05, 0.05, 0.13), vec3(0.21, 0.07, 0.13), w) * exp(-y * 6.5) + vec3(0.026, 0.018, 0.05) * exp(-y * 2.0);
  vec2 q = d.xz / (y + 0.16); float n = texture2D(tMask, q * 0.045 + 0.2).b * 0.62 + texture2D(tMask, q * 0.12 + 0.6).g * 0.38, cl = smoothstep(0.47, 0.72, n) * smoothstep(0.015, 0.16, y); c = mix(c, vec3(0.1, 0.055, 0.105) * (0.35 + 1.1 * exp(-y * 3.4)), cl * 0.75);
  vec3 g = d * 190.0, s = floor(g); float h = fract(sin(dot(s, vec3(12.9898, 78.233, 37.719))) * 43758.5453), r = length(fract(g) - 0.5); c += vec3(0.75, 0.85, 1.0) * step(0.9972, h) * smoothstep(0.42, 0.05, r) * smoothstep(0.16, 0.5, y) * (1.0 - cl) * (0.3 + fract(h * 917.0));
  float m = acos(clamp(dot(d, normalize(vec3(0.74, 0.4, -0.52))), -1.0, 1.0)) * 57.29578; c += vec3(1.5, 1.42, 1.25) * smoothstep(1.32, 1.24, m) * (0.82 + 0.3 * texture2D(tMask, d.zy * 9.0).b) + vec3(0.2, 0.19, 0.22) * exp(-m / 4.0);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  ${ENC}
}`;
/** clear night in the north: ribbons of light high above the ground, seen from below. A look goes through them in short steps */
const POLAR_FS = /* glsl */`
uniform float uEnc, uTime; uniform sampler2D tMask; varying vec3 vDir;
void main(){
  vec3 d = normalize(vDir); float y = max(d.y, 0.0);
  vec3 c = mix(vec3(0.014, 0.036, 0.062), vec3(0.004, 0.009, 0.026), smoothstep(0.0, 0.7, y)) + vec3(0.012, 0.06, 0.05) * exp(-y * 5.0);
  vec3 g = d * 210.0, s = floor(g); float h = fract(sin(dot(s, vec3(12.9898, 78.233, 37.719))) * 43758.5453), r = length(fract(g) - 0.5); c += vec3(0.8, 0.9, 1.0) * step(0.9955, h) * smoothstep(0.42, 0.05, r) * smoothstep(0.02, 0.25, y) * (0.25 + fract(h * 917.0));
  if (d.y > 0.03) {
    vec2 k = d.xz / (d.y + 0.07); float kl = length(k), j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), t = uTime * 0.035; vec3 A = vec3(0.0);
    for (int i = 0; i < STEPS; i++) {
      float u = (float(i) + j) / float(STEPS); vec2 p = k * (0.8 + u * 1.4); float a = p.x * 0.93 + p.y * 0.37, v = p.y * 0.93 - p.x * 0.37, w = 0.05 + kl * 0.05;
      float b1 = v + 1.15 + 0.62 * sin(a * 0.8 + t * 1.7) + 0.2 * sin(a * 2.6 - t * 2.9), b2 = v - 1.0 - 0.7 * sin(a * 0.62 - t * 1.3 + 1.0) - 0.16 * sin(a * 3.1 + t * 3.3), b3 = v + 3.4 + 0.8 * sin(a * 0.5 + t);
      float n1 = texture2D(tMask, vec2(a * 0.21 + t * 0.12, 0.31)).b, n2 = texture2D(tMask, vec2(a * 0.055 - t * 0.05, 0.77)).g, ray = 0.25 + 1.5 * smoothstep(0.3, 0.75, n1), big = smoothstep(0.28, 0.62, n2);
      float b = exp(-b1 * b1 / (w * w)) * (0.35 + big) + exp(-b2 * b2 / (w * w)) * (1.2 - 0.7 * big) * 0.8 + exp(-b3 * b3 / (w * w * 2.0)) * 0.5;
      A += b * ray * mix(vec3(0.05, 1.0, 0.42), vec3(0.5, 0.13, 0.85), smoothstep(0.2, 0.85, u)) * exp(-u * 2.3);
    }
    c += A / float(STEPS) * 2.5 * smoothstep(0.03, 0.17, d.y);
  }
  float m = acos(clamp(dot(d, normalize(vec3(-0.62, 0.5, 0.78))), -1.0, 1.0)) * 57.29578; c += vec3(1.5, 1.5, 1.42) * smoothstep(1.2, 1.12, m) * (0.82 + 0.3 * texture2D(tMask, d.zy * 9.0).b) + vec3(0.1, 0.14, 0.16) * exp(-m / 3.5);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  ${ENC}
}`;
// rain over the city: low clouds that take up the light of the streets, warm above the roofs, dark and a little green further up
const RAIN_FS = /* glsl */`
uniform float uEnc, uTime; uniform sampler2D tMask; varying vec3 vDir;
void main(){
  vec3 d = normalize(vDir); float y = max(d.y, 0.0); vec2 q = d.xz / (y + 0.22); float n = texture2D(tMask, q * 0.05 + uTime * 0.0012).b * 0.6 + texture2D(tMask, q * 0.13 + 0.4 - uTime * 0.002).g * 0.4, cl = smoothstep(0.3, 0.72, n);
  vec3 c = mix(vec3(0.02, 0.029, 0.031), vec3(0.007, 0.0115, 0.014), smoothstep(0.05, 0.7, y)) * (0.75 + 0.7 * cl) + vec3(0.05, 0.041, 0.024) * exp(-y * 5.2) * (0.72 + 0.56 * cl) + vec3(0.05, 0.05, 0.04) * exp(-y * 24.0);
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  ${ENC}
}`;
/** what shines on the place at night: the sky above the city and, all round at the height of the roofs, neon in another colour on every side */
function neonLight() {
  const W = RAIN ? 256 : 128, H = W / 2, o = new Uint16Array(W * H * 4), hf = THREE.DataUtils.toHalfFloat, S = RAIN ? [[14, [4.6, 3.8, 2.6], 3.5, 15, 12], [62, [4.4, 2.2, 0.5], 2.6, 11, 9], [104, [0.15, 1.9, 2.7], 2, 9, 8], [151, [5, 4.2, 3], 4, 17, 13], [196, [3.2, 0.2, 0.12], 2.4, 9, 7], [228, [4.8, 3.5, 1.9], 4.4, 13, 11], [287, [4.4, 3.8, 2.8], 3, 16, 12], [330, [0.2, 1.7, 2.4], 2, 10, 8], [40, [7, 4.6, 2.2], 3, 44, 3], [170, [7, 4.6, 2.2], 3, 38, 3], [262, [7, 4.6, 2.2], 3, 50, 3]] : POLAR ? [[0, [0.05, 0.62, 0.34]], [95, [0.05, 0.42, 0.46]], [180, [0.05, 0.66, 0.36]], [265, [0.24, 0.14, 0.55]]] : [[0, [1.05, 0.1, 0.56]], [90, [0.07, 0.56, 0.86]], [180, [0.85, 0.36, 0.1]], [270, [0.36, 0.14, 0.95]]], [mid, wide] = POLAR ? [34, 24] : [9, 15], low = RAIN ? [0.012, 0.018, 0.021] : POLAR ? [0.018, 0.05, 0.075] : [0.045, 0.045, 0.1], rise = RAIN ? [0.1, 0.078, 0.045] : POLAR ? [0.01, 0.05, 0.05] : [0.16, 0.09, 0.15];
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const a = ((i + 0.5) / W - 0.5) * 360, e = ((j + 0.5) / H - 0.5) * 180, k = (j * W + i) * 4, c = e < -2 ? [...S0.ground] : low.map((v, q) => v + rise[q] * Math.exp(-e / 14)); for (const [b, l, w0 = 34, m0 = mid, h0 = wide] of S) { const d = Math.abs(((a - b + 540) % 360) - 180), g = Math.exp(-((d / w0) ** 2)) * Math.exp(-(((e - m0) / h0) ** 2)); for (let q = 0; q < 3; q++) c[q] += l[q] * g; } for (let q = 0; q < 3; q++) o[k + q] = hf(c[q]); o[k + 3] = hf(1); }
  const t = new THREE.DataTexture(o, W, H, THREE.RGBAFormat, THREE.HalfFloatType); t.mapping = THREE.EquirectangularReflectionMapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
const rollFor = () => S0.u - Math.atan2(SUN_DIR.z, SUN_DIR.x) / (2 * Math.PI);
export function buildSky(scene, renderer, time, low) {
  if (NIGHT) {
    const m = new THREE.ShaderMaterial({ uniforms: { tMask: { value: mask() }, uEnc: U.uEnc, uTime: time }, defines: { STEPS: low ? 12 : 22 }, vertexShader: SKY_VS, fragmentShader: POLAR ? POLAR_FS : RAIN ? RAIN_FS : NIGHT_FS, side: THREE.BackSide, depthWrite: false }), sky = new THREE.Mesh(new THREE.SphereGeometry(1000, 48, 24), m); sky.frustumCulled = false; sky.renderOrder = 9; scene.add(sky);
    const eq = neonLight(), pm = new THREE.PMREMGenerator(renderer); sky.userData.env = pm.fromEquirectangular(eq); pm.dispose(); eq.dispose(); return sky;
  }
  const t = image(DAY ? 'day.webp' : 'dusk.webp', false); t.wrapT = THREE.ClampToEdgeWrapping;
  const m = new THREE.ShaderMaterial({ uniforms: { tSky: { value: t }, tMask: { value: mask() }, uSun: { value: SUN_DIR.clone() }, uLow: { value: U.uGround.value }, uHaze: { value: null }, uHazeSun: { value: null }, uRoll: { value: rollFor() }, uDay: { value: DAY ? 1 : 0 }, uCut: { value: 0.535 }, uDisk: { value: 1 }, uTilt: { value: S0.pic ? (S0.el - S0.pic) / 180 / Math.sin(S0.el / 90 * Math.PI) : 0 } }, vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, fog: false });
  m.onBeforeCompile = (sh) => { sh.uniforms.uHaze = U.uHaze; sh.uniforms.uHazeSun = U.uHazeSun; };
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1000, 64, 32), m); sky.frustumCulled = false; sky.renderOrder = 9; scene.add(sky); // last of all solid things, so that only what is left of it gets painted
  const eq = skyLight(DAY ? LIGHT.day : LIGHT.dusk, rollFor(), S0.ground), pm = new THREE.PMREMGenerator(renderer), rt = pm.fromEquirectangular(eq); pm.dispose(); eq.dispose();
  sky.userData.env = rt; return sky;
}
// what the place itself looks like from its middle: rooms reflect their walls and lamps instead of open sky
export function probe(renderer, scene, pos, res = 128) {
  const rt = new THREE.WebGLCubeRenderTarget(res, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }), cc = new THREE.CubeCamera(0.2, 900, rt); cc.position.copy(pos); scene.add(cc); cc.updateMatrixWorld(true); cc.update(renderer, scene); scene.remove(cc);
  const pm = new THREE.PMREMGenerator(renderer), out = pm.fromCubemap(rt.texture); pm.dispose(); rt.dispose(); return out;
}

export function buildLights(quality) {
  const sun = new THREE.DirectionalLight(new THREE.Color(...S0.sun), S0.E);
  sun.position.copy(SUN_DIR).multiplyScalar(120);
  sun.castShadow = true;
  const ms = quality === 'ultra' ? 4096 : quality === 'high' ? 3072 : quality === 'mid' ? 2048 : 1024;
  sun.shadow.mapSize.set(ms, ms); sun.shadow.map = shadowMap(ms);
  const S = quality === 'ultra' ? 26 : quality === 'high' ? 24 : quality === 'mid' ? 20 : 18;
  Object.assign(sun.shadow.camera, { left: -S, right: S, top: S, bottom: -S, near: 1, far: 400 });
  sun.shadow.bias = -0.00012; sun.shadow.normalBias = 0.025;
  setPenumbra(sun); sun.shadow.autoUpdate = false; sun.shadow.needsUpdate = true; keepOut(sun.shadow); // main.js says when it is drawn again
  return sun;
}

// ---------------------------------------------------------------- city
function cityBlocks(R, mode = 'far') {
  const out = [];
  const addBlock = (x0, x1, z0, z1, hmin, hmax) => {
    let x = x0;
    while (x < x1 - 8) {
      const w = 12 + R() * 22; let z = z0;
      while (z < z1 - 8) {
        const d = 12 + R() * 24;
        const tall = R() < 0.12;
        const h = tall ? hmax * (0.8 + R() * 0.6) : hmin + R() * (hmax - hmin) * R();
        out.push({ x: x + w / 2, z: z + d / 2, w: w - 2, d: d - 2, h, v: Math.floor(R() * FRONTS.length) });
        z += d;
      }
      x += w;
    }
  };
  const b = P.BOUNDS, X0 = b.x0 - 4, X1 = b.x1 + 4, Z0 = b.z0 - 4, Z1 = b.z1 + 4;
  const zA = Math.min(Z0 - 190, -300), zB = Math.max(Z1 + 260, 380);
  if (mode === 'skyline') {
    return skyline(R, X1 + 230, (Z0 + Z1) / 2, zA, zB);
  }
  if (mode === 'axis') { const c = (X0 + X1) / 2; return skyline(R, Z1 + 230, c, c - 430, c + 430).map((q) => ({ ...q, x: q.z - 34, z: q.x, w: q.d, d: q.w })); } // across the far end, one looks at it all the way
  if (mode === 'port') {
    // brick warehouses across the harbour street, the city stands behind them
    const l = skyline(R, X1 + 230, (Z0 + Z1) / 2, zA, zB); for (let x = X0 - 5; x < X1 + 62;) { const w = 15 + Math.floor(R() * 4) * 3, d = 17; l.push({ x: x + w / 2, z: Z0 - 36 - d / 2, w, d, h: (3 + Math.floor(R() * 3.4)) * 3.4, v: R() < 0.7 ? 5 : 6, roof: 1 + Math.floor(R() * 3) }); x += w + (R() < 0.3 ? 4.5 : 0.7); }
    addBlock(X0 + 6, X1 + 190, Z0 - 205, Z0 - 125, 26, 92); return [...l, ...out];
  }
  if (mode === 'ring') {
    // dense city on all four sides
    addBlock(X1 + 26, X1 + 140, Z0 - 140, Z1 + 140, 18, 90);
    addBlock(X0 - 140, X0 - 26, Z0 - 140, Z1 + 140, 18, 90);
    addBlock(X0 - 26, X1 + 26, Z1 + 26, Z1 + 140, 14, 80);
    addBlock(X0 - 26, X1 + 26, Z0 - 140, Z0 - 26, 14, 80);
    addBlock(X1 + 160, X1 + 320, Z0 - 300, Z1 + 300, 30, 160);
    addBlock(X0 - 320, X0 - 160, Z0 - 300, Z1 + 300, 30, 160);
    return out;
  }
  addBlock(X1 + 30, X1 + 106, zA, zB, 10, 70);
  addBlock(X1 + 122, X1 + 226, zA - 20, zB + 40, 16, 110);
  addBlock(X1 + 242, X1 + 406, zA - 40, zB + 80, 20, 150);
  if (mode === 'east') return out;
  addBlock(X0 + 12, X1 - 4, Z1 + 18, Z1 + 78, 8, 36);
  addBlock(X0 + 12, X1 - 4, Z1 + 94, Z1 + 208, 14, 70);
  addBlock(X0 + 12, X1 - 4, Z0 - 112, Z0 - 18, 8, 40);
  addBlock(X0 - 140, X0 - 58, Z0 - 90, Z1 + 90, 13, 17); // low enough to let the evening sun into the hall
  return out;
}
// one building as wall quads with uv in metres, a base, ledges, a parapet, balconies near the park
function tower(b, near, R, walls, stone, dark, glassy, bars, tiles) {
  const x0 = b.x - b.w / 2, x1 = b.x + b.w / 2, z0 = b.z - b.d / 2, z1 = b.z + b.d / 2, v = FRONTS[b.v], h = Math.max(2, Math.round(b.h / v.fl)) * v.fl; b.h = h;
  const W = walls[b.v], uo = v.bay * 3 * (Math.floor(R() * 40) * 40 + 40);
  const side = (ax, az, bx, bz, y0, y1) => { const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / v.bay)), us = n * v.bay, nx = (bz - az) / L, nz = -(bx - ax) / L; const A = [ax, y0, az, 0, y0], B = [bx, y0, bz, us, y0], C = [bx, y1, bz, us, y1], D = [ax, y1, az, 0, y1]; for (const q of [A, C, B, A, D, C]) { W.p.push(q[0], q[1], q[2]); W.n.push(nx, 0, nz); W.u.push(q[3] + uo, q[4]); } };
  const ring = (y0, y1, i = 0) => { side(x0 + i, z0 + i, x1 - i, z0 + i, y0, y1); side(x1 - i, z0 + i, x1 - i, z1 - i, y0, y1); side(x1 - i, z1 - i, x0 + i, z1 - i, y0, y1); side(x0 + i, z1 - i, x0 + i, z0 + i, y0, y1); };
  const bx = (l, w, hh, d, x, y, z) => { const g = new THREE.BoxGeometry(w, hh, d); g.translate(x, y, z); l.push(g); };
  const set = h > 34 && R() < 0.6 ? Math.round(h * (0.55 + R() * 0.25) / v.fl) * v.fl : 0, i2 = Math.min(b.w, b.d) * 0.16;
  if (set) { ring(0, set); ring(set, h, i2); bx(stone, b.w + 0.3, 0.35, b.d + 0.3, b.x, set, b.z); bx(stone, b.w - 2 * i2 + 0.4, 0.9, b.d - 2 * i2 + 0.4, b.x, h + 0.2, b.z); } else { ring(0, h); bx(stone, b.w + 0.5, 1.0, b.d + 0.5, b.x, h + 0.25, b.z); }
  bx(stone, b.w + 0.24, 0.28, b.d + 0.24, b.x, v.fl * 1.06, b.z);
  if (b.roof) { // hipped roof with dormers and chimneys
    const e = 0.55, y = h + 0.75, X = b.w / 2 + e, Z = b.d / 2 + e, s = Math.min(X, Z), H = s * 0.72, rx = X - s, rz = Z - s, L = tiles[b.roof - 1], tri = (...q) => { for (const [a, c, d] of q) L.push(b.x + a, y + c, b.z + d); };
    const A = [-X, 0, -Z], B = [X, 0, -Z], C = [X, 0, Z], D = [-X, 0, Z], P0 = [-rx, H, -rz], P1 = [rx, H, rz]; if (X >= Z) tri(A, P0, B, B, P0, P1, D, C, P1, D, P1, P0, B, P1, C, A, D, P0); else tri(A, P0, B, C, P1, D, B, P0, C, C, P0, P1, A, D, P0, D, P1, P0);
    const n = Math.max(2, Math.round(b.w / 5)); for (let i = 0; i < n; i++) { const u = b.x + (i + 0.5 - n / 2) * (b.w - 5) / n, q = b.z + Z - 2.3; bx(stone, 1.5, 1.7, 2.6, u, y + 1.75, q - 0.3); bx(dark, 1.76, 0.12, 2.9, u, y + 2.66, q - 0.3); bx(glassy, 1.05, 1.15, 0.05, u, y + 1.75, q + 1.02); }
    for (const c of [-0.3, 0.32]) bx(stone, 0.9, 2.6, 0.7, b.x + c * b.w, y + H * 0.8, b.z - 1); return;
  }
  if (near && b.v !== 2) for (let y = v.fl * 3; y < (set || h) - 2; y += v.fl * 4) bx(stone, b.w + 0.16, 0.14, b.d + 0.16, b.x, y, b.z);
  // roof: lift house, vents, tanks
  const rw = set ? b.w - 2 * i2 : b.w, rd = set ? b.d - 2 * i2 : b.d; bx(stone, rw * 0.3, 2.6, rd * 0.3, b.x + (R() - 0.5) * rw * 0.4, h + 1.9, b.z + (R() - 0.5) * rd * 0.4);
  for (let k = 0; k < 3; k++) bx(dark, 1.2 + R() * 1.6, 1.1, 1.2 + R() * 1.4, b.x + (R() - 0.5) * rw * 0.75, h + 1.2, b.z + (R() - 0.5) * rd * 0.75);
  if (h > 60 && R() < 0.5) { const sp = new THREE.CylinderGeometry(0.12, 0.3, 14, 6); sp.translate(b.x, h + 9, b.z); dark.push(sp); }
  if (!near || b.v === 2) return;
  // balconies and awnings on the sides that face the park
  const cx = (P.BOUNDS.x0 + P.BOUNDS.x1) / 2, cz = (P.BOUNDS.z0 + P.BOUNDS.z1) / 2, top = set || h;
  const faces = [[0, -1, x0, z0, b.w], [0, 1, x0, z1, b.w], [-1, 0, x0, z0, b.d], [1, 0, x1, z0, b.d]].filter((q) => (cx - b.x) * q[0] + (cz - b.z) * q[1] > Math.abs(q[0]) * b.w * 0.5 + Math.abs(q[1]) * b.d * 0.5);
  for (const [nx, nz, ox, oz, L] of faces) {
    const n = Math.max(1, Math.round(L / v.bay)), bw = L / n, at = (u, o) => (nx ? [ox + nx * o, oz + u] : [ox + u, oz + nz * o]);
    const slab = (l, u, y, w, hh, d, o) => { const [X, Z] = at(u, o); bx(l, nx ? d : w, hh, nx ? w : d, X, y, Z); };
    if (b.v === 0 || b.v === 3 || b.v === 4) for (let c = 0; c < n; c += 1 + (b.v === 0 ? 1 : 0)) { if (hash(c, b.x) < 0.35) continue; for (let y = v.fl; y < top - 2; y += v.fl) { slab(stone, (c + 0.5) * bw, y + 0.02, bw * 0.92, 0.16, 1.2, 0.6); slab(dark, (c + 0.5) * bw, y + 1.08, bw * 0.92, 0.05, 0.05, 1.16); for (let k = 0; k <= 9; k++) { const g = new THREE.PlaneGeometry(0.03, 0.98), [X, Z] = at((c + 0.5) * bw + (k / 9 - 0.5) * bw * 0.9, 1.16); if (nx) g.rotateY(nx > 0 ? Math.PI / 2 : -Math.PI / 2); else if (nz < 0) g.rotateY(Math.PI); g.translate(X, y + 0.58, Z); bars.push(g); } for (const s of [-1, 1]) slab(glassy, (c + 0.5) * bw + s * bw * 0.45, y + 0.58, 0.03, 0.98, 1.1, 0.6); } }
    for (let c = 0; c < n - 1; c += 3) if (hash(c, b.z) > 0.4) { const g = new THREE.BoxGeometry(bw * 2.4, 0.06, 1.5); g.rotateX(0.32); if (nx) g.rotateY(nx > 0 ? Math.PI / 2 : -Math.PI / 2); else if (nz < 0) g.rotateY(Math.PI); const [X, Z] = at((c + 1) * bw, 0.75); g.translate(X, v.fl * 0.9, Z); (AWN[Math.floor(hash(c, b.x + b.z) * AWN.length)].l).push(g); }
  }
}
const hash = (a, b) => { const s = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453; return s - Math.floor(s); };
const AWN = [0xb5382c, 0x24584a, 0xd9a441, 0x2c4a6b, 0xe9e2d4].map((c) => ({ c, l: [] }));
export function buildCity(scene, mode = 'far') {
  const R = rng(7), blocks = cityBlocks(R, mode), walls = FRONTS.map(() => ({ p: [], n: [], u: [] })), stone = [], dark = [], glassy = [], bars = [], tiles = [[], [], []]; for (const a of AWN) a.l.length = 0;
  const b0 = P.BOUNDS;
  const T = new Towers(DAY), seen = (m) => { m.userData.mir = true; return m; };
  for (const b of blocks) {
    const dx = Math.max(b0.x0 - b.x, b.x - b0.x1, 0), dz = Math.max(b0.z0 - b.z, b.z - b0.z1, 0), near = Math.hypot(dx, dz) < 75;
    if (!near) { T.add(b, R, dark); continue; }
    if (b.h > 36) { const v = FRONTS[b.v], n = 4 + Math.floor(R() * 2), top = b.h; b.h = n * v.fl; tower(b, true, R, walls, stone, dark, glassy, bars); T.add({ x: b.x, z: b.z, w: b.w * 0.84, d: b.d * 0.84, h: top }, R, dark, b.h); b.h = top; } // a street front with shops, the tower stands back on top of it
    else tower(b, true, R, walls, stone, dark, glassy, bars, tiles);
  }
  { const m = T.mesh(); if (m) scene.add(seen(m)); }
  walls.forEach((w, i) => {
    if (!w.p.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(w.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(w.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(w.u, 2)); g.computeBoundingSphere();
    const me = new THREE.Mesh(g, frontMaterial(i, DAY ? 0.05 : RAIN ? 0.1 : 0.2)); me.castShadow = me.receiveShadow = true; scene.add(seen(me));
  });
  const add = (l, m, cast = true) => { if (!l.length) return; const me = new THREE.Mesh(mergeGeos(l), m); me.castShadow = cast; me.receiveShadow = true; scene.add(me); };
  add(stone, triMaterial('form', { scale: 0.3, color: 0xdcd6cb })); add(dark, new THREE.MeshStandardMaterial({ color: 0x2b2e33, metalness: 0.5, roughness: 0.5 })); add(glassy, new THREE.MeshStandardMaterial({ color: 0x9fb4bb, roughness: 0.1, metalness: 0.3 }));
  add(bars, new THREE.MeshStandardMaterial({ color: 0x2b2e33, metalness: 0.5, roughness: 0.5, side: THREE.DoubleSide }), false);
  for (const a of AWN) add(a.l, new THREE.MeshStandardMaterial({ color: a.c, roughness: 0.85, side: THREE.DoubleSide }));
  tiles.forEach((p, i) => { if (!p.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); const me = new THREE.Mesh(g, triMaterial('cobl', { scale: 0.42, color: [0xa8583f, 0x5b626c, 0x8a4a36][i], normal: 1 })); me.castShadow = me.receiveShadow = true; scene.add(me); });
  return blocks;
}
function mergeUV(list) {
  const pos = [], nor = [], uv = [];
  for (let g of list) {
    if (g.index) g = g.toNonIndexed();
    pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); uv.push(...g.attributes.uv.array);
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  out.computeBoundingSphere();
  return out;
}

// ---------------------------------------------------------------- fence, lamps, benches, bleachers, cars, billboards
export function buildProps(scene, opt = {}) {
  const b = P.BOUNDS, m = 4;
  const X0 = b.x0 - m, X1 = b.x1 + m, Z0 = b.z0 - m, Z1 = b.z1 + m;
  const ft = fenceTex(); ft.repeat.set(1, 1);
  const fenceMat = new THREE.MeshStandardMaterial({ map: ft, alphaToCoverage: true, side: THREE.DoubleSide, metalness: 0.6, roughness: 0.5 }); // far away the wires turn into a thin veil instead of dots
  const postG = [], panels = [], gates = [];
  const H = 2.6;
  const fenceLine = (ax, az, bx, bz, gaps = []) => {
    const L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / 3);
    for (let i = 0; i < n; i++) {
      const t0 = i / n, t1 = (i + 1) / n;
      const x0 = ax + (bx - ax) * t0, z0 = az + (bz - az) * t0, x1 = ax + (bx - ax) * t1, z1 = az + (bz - az) * t1;
      const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
      if (gaps.some(([gx, gz, r]) => Math.hypot(mx - gx, mz - gz) < r)) { const q = gates[gates.length - 1]; if (q && Math.hypot(q[2] - x0, q[3] - z0) < 0.01) { q[2] = x1; q[3] = z1; } else gates.push([x0, z0, x1, z1]); continue; }
      if (i && gates.length && Math.hypot(gates[gates.length - 1][2] - x0, gates[gates.length - 1][3] - z0) < 0.01) { const e = new THREE.CylinderGeometry(0.04, 0.04, H + 0.1, 6); e.translate(x0, (H + 0.1) / 2, z0); postG.push(e); }
      const g = new THREE.PlaneGeometry(Math.hypot(x1 - x0, z1 - z0), H);
      const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * Math.hypot(x1 - x0, z1 - z0) / 0.8, uv.getY(k) * H / 0.8);
      g.rotateY(-Math.atan2(z1 - z0, x1 - x0)); g.translate(mx, H / 2, mz);
      panels.push(g);
      const p = new THREE.CylinderGeometry(0.04, 0.04, H + 0.1, 6); p.translate(x0, (H + 0.1) / 2, z0); postG.push(p);
      const tr = new THREE.CylinderGeometry(0.025, 0.025, Math.hypot(x1 - x0, z1 - z0), 5); tr.rotateZ(Math.PI / 2); tr.rotateY(-Math.atan2(z1 - z0, x1 - x0)); tr.translate(mx, H, mz); postG.push(tr);
    }
  };
  if (opt.fence !== false) fenceLine(X1, Z0, X1, Z1, [[X1, Z0 + (Z1 - Z0) * 0.25, 6], [X1, Z0 + (Z1 - Z0) * 0.75, 6]]);
  if (opt.fence !== false) { fenceLine(X0, Z1, X1, Z1, [[(X0 + X1) / 2, Z1, 7]]); fenceLine(X0, Z0, X1, Z0, [[(X0 + X1) / 2, Z0, 7]]); }
  if (opt.fenceWest) fenceLine(X0, Z0, X0, Z1, [[X0, (Z0 + Z1) / 2, 7]]);
  const panelMesh = new THREE.Mesh(mergeUV(panels), fenceMat); panelMesh.castShadow = true; panelMesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: ft, alphaTest: 0.5, side: THREE.DoubleSide }); panelMesh.userData.noAO = true; scene.add(panelMesh);
  const metal = new THREE.MeshStandardMaterial({ color: 0x8e949b, metalness: 0.8, roughness: 0.4 });
  // lamps
  const lamps = [], glow = [], shine = [];
  const lampAt = (x, z, yaw) => {
    const p = new THREE.CylinderGeometry(0.09, 0.14, 9, 8); p.translate(x, 4.5, z); lamps.push(p);
    const arm = new THREE.BoxGeometry(1.6, 0.12, 0.12); arm.translate(0.8, 0, 0); arm.rotateY(yaw); arm.translate(x, 8.9, z); lamps.push(arm);
    const head = new THREE.BoxGeometry(0.7, 0.18, 0.4); head.translate(1.5, 0, 0); head.rotateY(yaw); head.translate(x, 8.85, z); lamps.push(head); const lit = new THREE.BoxGeometry(0.6, 0.03, 0.31); lit.translate(1.5, 0, 0); lit.rotateY(yaw); lit.translate(x, 8.75, z); glow.push(lit); shine.push([x + Math.cos(yaw) * 1.5, 8.7, z - Math.sin(yaw) * 1.5, 1.5]);
  };
  if (!RAIN) for (const [x, z, yaw] of lampSpots()) lampAt(x, z, yaw); // in the rain: lamps from rain.js
  if (P.MAP.tall) { const K = new Kit(); barriers(K, gates); K.build(scene); } // the gates are shut where one can ride up to them
  if (!DAY) glows(scene, shine); if (!DAY && glow.length) scene.add(new THREE.Mesh(mergeGeos(glow), new THREE.MeshBasicMaterial({ color: new THREE.Color(5.2, 3.7, 2.1) }))); // switched on in the evening
  const lampMesh = lamps.length && new THREE.Mesh(mergeGeos(lamps), new THREE.MeshStandardMaterial({ color: 0x2a2d31, metalness: 0.6, roughness: 0.45 }));
  if (lampMesh) { lampMesh.castShadow = true; scene.add(lampMesh); }
  scene.add(new THREE.Mesh(mergeGeos(postG), metal));
  // benches + bins on the plaza edge
  const wood = new THREE.MeshStandardMaterial({ color: 0x9c6b42, roughness: 0.8 });
  const benchParts = [], benchLegs = [];
  for (const [x, z, yaw] of (P.MAP.benches || [])) {
    P.addSolid({ ax: x - Math.sin(yaw) * 1.1, az: z - Math.cos(yaw) * 1.1, bx: x + Math.sin(yaw) * 1.1, bz: z + Math.cos(yaw) * 1.1, r: 0.3, y0: -1, y1: 0.85 });
    const s = new THREE.BoxGeometry(0.5, 0.06, 2.2); s.rotateY(yaw); s.translate(x, 0.46, z); benchParts.push(s);
    const bk = new THREE.BoxGeometry(0.06, 0.4, 2.2); bk.translate(-0.25, 0, 0); bk.rotateY(yaw); bk.translate(x, 0.72, z); benchParts.push(bk);
    for (const o of [-0.9, 0.9]) { const l = new THREE.BoxGeometry(0.45, 0.44, 0.06); l.translate(0, 0, o); l.rotateY(yaw); l.translate(x, 0.22, z); benchLegs.push(l); }
  }
  const bm = new THREE.Mesh(mergeGeos(benchParts), wood); bm.castShadow = true; scene.add(bm);
  const blm = new THREE.Mesh(mergeGeos(benchLegs), metal); blm.castShadow = true; scene.add(blm);
  // bleachers by the vert ramp
  const bl = [];
  const vo = P.MEGA.vert;
  if (vo) {
    const cx = vo.x + 9.7, cz = vo.z + 12;
    P.addSolid({ ax: cx - 8, az: cz + 1.6, bx: cx + 8, bz: cz + 1.6, r: 1.9, y0: -1, y1: 2.4 });
    for (let i = 0; i < 5; i++) { const g = new THREE.BoxGeometry(16, 0.08, 0.6); g.translate(cx, 0.45 + i * 0.45, cz + i * 0.7); bl.push(g); const s = new THREE.BoxGeometry(16, 0.06, 0.06); s.translate(cx, 0.12 + i * 0.45, cz + 0.3 + i * 0.7); bl.push(s); }
    for (let i = 0; i < 5; i++) { const g = new THREE.BoxGeometry(0.08, 2.4, 3.6); g.translate(cx - 7.5 + i * 3.8, 1.2, cz + 1.4); bl.push(g); }
  } else { const g = new THREE.BoxGeometry(0.01, 0.01, 0.01); g.translate(0, -5, 0); bl.push(g); }
  const blMesh = new THREE.Mesh(mergeGeos(bl), new THREE.MeshStandardMaterial({ color: 0x7d848c, metalness: 0.8, roughness: 0.4 }));
  blMesh.castShadow = true; blMesh.receiveShadow = true; scene.add(blMesh);
}

export function palmSpots() {
  const b = P.BOUNDS, m = 4, X0 = b.x0 - m, X1 = b.x1 + m, Z0 = b.z0 - m, Z1 = b.z1 + m;
  const R = rng(5), s = [];
  for (let z = -540; z < 840; z += 11 + R() * 6) s.push([X0 - 4 - R() * 2, z, 0]);
  for (let z = -540; z < 840; z += 14 + R() * 8) s.push([X0 - 30 - R() * 40, z, -0.2]);
  for (let z = Z0 + 4; z < Z1; z += 16 + R() * 6) s.push([X1 + 27, z, 0]);
  for (let x = X0 + 8; x < X1; x += 18 + R() * 6) { s.push([x, Z1 + 27, 0]); s.push([x, Z0 - 27, 0]); }
  // inside the park (planters)
  for (const p of (P.MAP.palms || [])) s.push([p[0], p[1], 0]);
  return s;
}

// ---------------------------------------------------------------- indoor hall shell (walls, roof with skylights, windows, light strips)
export function buildHall(scene, o = {}) {
  const b = P.BOUNDS, m = 0.6, H = o.H ?? 11, X0 = b.x0 - m, X1 = b.x1 + m, Z0 = b.z0 - m, Z1 = b.z1 + m, big = !!o.big;
  const parts = [], low = [], steel = [], frames = [], panes = [], duct = [], roof = [], lampsG = [], capG = [], dark = [];
  const box = (x0, x1, y0, y1, z0, z1, list = parts) => { const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0); g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); list.push(g); };
  const beam = (a, b2, w, list = steel) => { const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b2), L = A.distanceTo(B), g = new THREE.BoxGeometry(w, w, L); g.applyMatrix4(new THREE.Matrix4().lookAt(A, B, Math.abs(B.y - A.y) > L * 0.99 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0)).setPosition(A.clone().add(B).multiplyScalar(0.5))); list.push(g); };
  const T = 0.4, BH = big ? 4 : 3.2;
  box(X0 - T, X0, 0, BH, Z0, Z1, low); box(X1, X1 + T, 0, BH, Z0, Z1, low); box(X0 - T, X1 + T, 0, BH, Z0 - T, Z0, low); box(X0 - T, X1 + T, 0, BH, Z1, Z1 + T, low);
  // rows of tall industrial windows with glazing bars
  const w0 = o.win0 ?? 4.5, w1 = o.win1 ?? 9, sp = o.winStep ?? 6, ww = o.winW ?? 1.5;
  const winWall = (axis, fixed, a0, a1, side) => {
    const seg = (s0, s1, y0, y1, list = parts, t0 = 0, t1 = T) => { const p0 = side < 0 ? fixed - t1 : fixed + t0, p1 = side < 0 ? fixed - t0 : fixed + t1; axis === 'z' ? box(p0, p1, y0, y1, s0, s1, list) : box(s0, s1, y0, y1, p0, p1, list); };
    seg(a0, a1, BH, w0); seg(a0, a1, w1, H + 0.4); let s = a0; seg(a0, a1, w0 - 0.1, w0, steel, -0.1, T);
    for (let c = a0 + sp / 2; c < a1 - 2; c += sp) {
      seg(s, c - ww, w0, w1); s = c + ww; seg(c - ww, c + ww, w0, w1, panes, 0.24, 0.26);
      const nx = big ? 4 : 3, ny = Math.round((w1 - w0) / (big ? 1.6 : 0.95)); for (let i = 0; i <= nx; i++) { const q = c - ww + 2 * ww * i / nx, w = i % nx ? 0.022 : 0.05; seg(q - w, q + w, w0, w1, frames, 0.2, 0.3); } for (let i = 0; i <= ny; i++) { const y = w0 + (w1 - w0) * i / ny, w = i % ny ? 0.022 : 0.05; seg(c - ww, c + ww, y - w, y + w, frames, 0.2, 0.3); }
    }
    seg(s, a1, w0, w1);
  };
  winWall('z', X0, Z0, Z1, -1); winWall('x', Z1, X0, X1, 1); winWall('z', X1, Z0, Z1, 1); box(X0 - T, X1 + T, BH, H + 0.4, Z0 - T, Z0);
  // roof sheets with skylight strips, steel columns and lattice trusses
  let z = Z0 - T; for (let k = 0; z < Z1 + T; k++) { const z2 = Math.min(Z1 + T, z + (k % 2 ? (o.sky ?? 1.6) : 6.5)); if (!(k % 2)) box(X0 - T, X1 + T, H, H + 0.25, z, z2, roof); else { box(X0 - T, X1 + T, H + 0.08, H + 0.1, z, z2, panes); for (let x = X0; x < X1; x += 2) box(x - 0.03, x + 0.03, H, H + 0.12, z, z2, frames); } z = z2; }
  const th = o.truss ?? 1.3, stepX = big ? 10 : 7.5, nT = Math.max(2, Math.round((X1 - X0) / stepX));
  for (let i = 0; i <= nT; i++) {
    const x = X0 + 0.16 + (X1 - X0 - 0.32) * i / nT; for (const zz of [Z0 + 0.14, Z1 - 0.14]) { box(x - 0.14, x + 0.14, 0, H, zz - 0.12, zz - 0.09, steel); box(x - 0.14, x + 0.14, 0, H, zz + 0.09, zz + 0.12, steel); box(x - 0.02, x + 0.02, 0, H, zz - 0.1, zz + 0.1, steel); }
    beam([x, H - 0.15, Z0], [x, H - 0.15, Z1], 0.16); beam([x, H - th, Z0], [x, H - th, Z1], 0.13); const n = Math.round((Z1 - Z0) / (th * 1.25)); for (let k = 0; k < n; k++) { const a = Z0 + (Z1 - Z0) * k / n, c = Z0 + (Z1 - Z0) * (k + 1) / n; beam([x, k % 2 ? H - 0.15 : H - th, a], [x, k % 2 ? H - th : H - 0.15, c], 0.07); }
  }
  for (let q = Z0 + 3; q < Z1; q += 3.4) beam([X0, H - 0.05, q], [X1, H - 0.05, q], 0.1);
  // round lamps on cables: bright discs that really light the room through the baked reflections
  const lx = big ? 11 : 7.5, lz = big ? 11 : 7.2, ly = H - th - (big ? 1.2 : 0.7), R0 = big ? 0.75 : 0.42;
  for (let x = X0 + lx / 2 + ((X1 - X0) % lx) / 2; x < X1 - 1; x += lx) for (let q = Z0 + lz / 2 + ((Z1 - Z0) % lz) / 2; q < Z1 - 1; q += lz) { const g = new THREE.CylinderGeometry(R0, R0, 0.05, 20); g.translate(x, ly, q); lampsG.push(g); const c = new THREE.CylinderGeometry(R0 * 0.35, R0 * 1.12, R0 * 0.7, 20, 1, true); c.translate(x, ly + R0 * 0.36, q); capG.push(c); const w = new THREE.CylinderGeometry(0.012, 0.012, H - ly, 4); w.translate(x, (H + ly) / 2, q); dark.push(w); }
  // air ducts along the long walls, pipes, doors, an electric box and exit signs
  for (const q of [Z0 + 1.1, Z1 - 1.1]) { const g = new THREE.CylinderGeometry(0.36, 0.36, X1 - X0 - 1, 20); g.rotateZ(Math.PI / 2); g.translate((X0 + X1) / 2, H - th - 0.75, q); duct.push(g); for (let x = X0 + 2; x < X1; x += 3) { const r = new THREE.CylinderGeometry(0.385, 0.385, 0.06, 20); r.rotateZ(Math.PI / 2); r.translate(x, H - th - 0.75, q); duct.push(r); } }
  for (const [y, w] of [[BH + 0.35, 0.05], [BH + 0.5, 0.03]]) { const g = new THREE.CylinderGeometry(w, w, Z1 - Z0, 8); g.rotateX(Math.PI / 2); g.translate(X0 + 0.12, y, (Z0 + Z1) / 2); duct.push(g); }
  const add = (l, mt, cast = true) => { if (!l.length) return null; const me = new THREE.Mesh(mergeGeos(l), mt); me.castShadow = cast; me.receiveShadow = true; scene.add(me); return me; };
  add(parts, big ? triMaterial('metal', { scale: 0.4, color: o.wall, roughness: 1.6, kind: 'corr', panel: 0.34 }) : triMaterial('brikw', { scale: 0.52, color: o.wall ?? 0xe6ddd0 }));
  add(low, big ? triMaterial('form', { scale: 0.3, color: o.lower }) : triMaterial('brikw', { scale: 0.52, color: o.lower ?? 0x47697d, roughness: 0.75 }));
  add(steel, new THREE.MeshStandardMaterial({ color: o.steel ?? 0x39434b, metalness: 0.35, roughness: 0.5 })); add(roof, triMaterial('metal', { scale: 0.4, color: 0xb9bfc4, roughness: 1.8, kind: 'corr', panel: 0.3 }));
  add(frames, new THREE.MeshStandardMaterial({ color: 0x23282c, metalness: 0.4, roughness: 0.5 })); add(duct, new THREE.MeshStandardMaterial({ color: 0xc3c8cc, metalness: 0.85, roughness: 0.34 })); add(dark, new THREE.MeshStandardMaterial({ color: 0x15181b, roughness: 0.6 }), false);
  add(capG, new THREE.MeshStandardMaterial({ color: 0x1d2226, metalness: 0.4, roughness: 0.4, side: THREE.DoubleSide }), false);
  const gl = add(panes, new THREE.MeshStandardMaterial({ color: 0xdfeef5, roughness: 0.05, transparent: true, opacity: 0.16, depthWrite: false }), false); gl.userData.noAO = true;
  const lamp = add(lampsG, new THREE.MeshStandardMaterial({ color: 0, emissive: o.lamp ?? 0xffe2ba, emissiveIntensity: o.lampI ?? 38 }), false); lamp.receiveShadow = false;
  // the name of the place high on the wall, where no ramp hides it, and painted murals between the columns
  const t = wallText(o.word), h = big ? 8.5 : 3.4, me = new THREE.Mesh(new THREE.PlaneGeometry(h * 4, h), new THREE.MeshStandardMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, roughness: 0.75, color: big ? 0xe9e8e2 : 0xefe6d6 }));
  me.position.set((X0 + X1) / 2, big ? 12.6 : 6.7, Z0 + (big ? 0.12 : 0.03)); me.receiveShadow = true; me.userData.noAO = true; scene.add(me);
  return { lamp };
}
