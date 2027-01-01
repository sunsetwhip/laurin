// Downtown on a rainy night: what only this map has. Lamps, signs, fire escapes and the sports car come out of Blender (stadtteile.js, schilder.webp, nass_*.webp),
// where they stand is worked out from a seed, and every sort of thing is one instanced draw. Light: signs and lamps shine by themselves, light up the ground (light),
// stand in the haze as cones (cones) and lie in the wet street as a mirror picture that is drawn anew for every frame (Mirror).
import * as THREE from 'three';
import * as P from './park.js';
import { U, LIVE, MIRROR, RIDER } from './gfx.js';
import { image, mask } from './tex.js';
import { rng } from './noise.js';
import { glows } from './glow.js';
import { pooled } from './pool.js';
import { carShape, PAINT } from './cars.js';
import { lampSpots } from './deco.js';

let PARTS = null; export const rainReady = async () => { PARTS ??= (await import('./stadtteile.js')).default; };
const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), TAU = Math.PI * 2;
const raw = (s, T) => new T(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer), made = {};
/** one sort of surface of a model from Blender, its colours at the corners */
function part(name, group) {
  const k = `${name}/${group}`; if (made[k]) return made[k]; const q = PARTS[name][group], p = raw(q.p, Int16Array), n = raw(q.n, Int8Array), c = raw(q.c, Uint8Array), N = p.length / 3, a = [0, 1, 2].map(() => new Float32Array(N * 3)), g = new THREE.BufferGeometry();
  for (let i = 0; i < N; i++) for (let j = 0; j < 3; j++) { a[0][i * 3 + j] = p[i * 3 + j] / 2000; a[1][i * 3 + j] = n[i * 4 + j] / 126; a[2][i * 3 + j] = (c[i * 4 + j] / 255) ** 2.2 * (group === 'glow' ? c[i * 4 + 3] / 16 : 1); }
  ['position', 'normal', 'color'].forEach((s, i) => g.setAttribute(s, new THREE.BufferAttribute(a[i], 3))); g.setIndex(new THREE.BufferAttribute(raw(q.i, Uint16Array), 1)); g.computeBoundingSphere(); return made[k] = g;
}
const at = (x, y, z, yaw = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromAxisAngle(UP, yaw), V(sx, sy, sz));
function many(scene, g, m, list, o = {}) {
  if (!list.length) return null; const im = new THREE.InstancedMesh(g, m, list.length); list.forEach((q, i) => im.setMatrixAt(i, q)); im.castShadow = !!o.cast; im.receiveShadow = !!o.get; im.userData.mir = o.mir ?? true; im.computeBoundingSphere(); scene.add(im); return im;
}
const metal = (o = {}) => new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.55, roughness: 0.4, ...o }), shine = () => new THREE.MeshBasicMaterial({ vertexColors: true });

// ---------------------------------------------------------------- the light that lies on the ground: added to the picture of the bounced light (gfx.js)
// lights: { x, y, z, c } a lamp that shines down · { x, y, y1, z, c, nx, nz } a panel from y to y1 that shines towards its front
function pour(g, lights) {
  const { W, H, gi, gh, box } = g, A = gi.image.data, B = gh.image.data, r = 1 / (W * box.z), from = THREE.DataUtils.fromHalfFloat, to = THREE.DataUtils.toHalfFloat, E = new Float32Array(W * H * 3);
  for (const l of lights) {
    const ys = l.y1 ? [0.15, 0.5, 0.85].map((t) => l.y + (l.y1 - l.y) * t) : [l.y], R = l.y1 ? 15 : 20, i0 = Math.max(0, Math.floor((l.x - R - box.x) / r)), i1 = Math.min(W, (l.x + R - box.x) / r), j0 = Math.max(0, Math.floor((l.z - R - box.y) / r)), j1 = Math.min(H, (l.z + R - box.y) / r);
    for (let j = j0; j < j1; j++) for (let i = i0; i < i1; i++) {
      const k = j * W + i, dx = box.x + (i + 0.5) * r - l.x, dz = box.y + (j + 0.5) * r - l.z, q = dx * dx + dz * dz; if (q > R * R) continue; const y0 = from(B[k * 4 + 3]), edge = (1 - q / (R * R)) ** 2; let f = 0;
      for (const y of ys) { const h = y - y0; if (h < 0.4) continue; const d = Math.sqrt(q + h * h); let e = h / (d * d * d); if (l.y1) e *= l.nx == null ? 0.5 : Math.max(0, (dx * l.nx + dz * l.nz) / d); else { const t = Math.min(1, Math.max(0, (h / d - 0.22) / 0.5)); e *= t * t * (3 - 2 * t); } f += e; }
      f *= edge / ys.length; for (let c = 0; c < 3; c++) E[k * 3 + c] += f * l.c[c];
    }
  }
  for (let k = 0; k < W * H; k++) for (let c = 0; c < 3; c++) if (E[k * 3 + c] > 1e-4) A[k * 4 + c] = to(from(A[k * 4 + c]) + E[k * 3 + c]);
  gi.needsUpdate = true;
}

// ---------------------------------------------------------------- light in the haze: for every pixel the light along the line of sight through the cone below a lamp
// The beam is thickest in its middle, grows wider and weaker downwards, and the mist in it drifts. Summed up along the ray in one step: where the ray passes the axis closest.
function cones(scene, list, Q) { // [x, y, z, width at the ground, r, g, b]
  const g = new THREE.InstancedBufferGeometry(), n = list.length; g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.instanceCount = n;
  g.setAttribute('aP', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((q) => q.slice(0, 4))), 4)); g.setAttribute('aC', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((q) => q.slice(4, 7))), 3));
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uWind: LIVE.uWind, tMask: { value: mask() } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, defines: Q === 'low' ? { SCREEN: 1 } : {},
    vertexShader: `attribute vec4 aP; attribute vec3 aC; varying vec3 vW; flat varying vec4 vP; flat varying vec3 vC;
void main(){ vec2 d = cameraPosition.xz - aP.xz; float L = length(d); vec2 r = vec2(d.y, -d.x) / max(L, 1e-3) * position.x * mix(aP.w * 2.2, 0.6, position.y); vW = vec3(aP.x + r.x, position.y * (aP.y + 0.5), aP.z + r.y);
  vP = aP; vC = aC * smoothstep(0.6, 4.5, L) * exp(-L * 0.0055); gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0); if (L > 190.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
    fragmentShader: `uniform sampler2D tMask; uniform float uWind; varying vec3 vW; flat varying vec4 vP; flat varying vec3 vC;
void main(){ vec3 o = cameraPosition, d = normalize(vW - o); vec2 oc = o.xz - vP.xz; float q = max(dot(d.xz, d.xz), 0.04), t = max(-dot(oc, d.xz) / q, 0.0), y = o.y + d.y * t, e = length(oc + d.xz * t), h = max(vP.y - y, 0.0), s = vP.w * h / vP.y + 0.13;
  float a = exp(-e * e / (s * s)) / sqrt(q) / (h + 1.0) * smoothstep(0.0, 2.2, y) * smoothstep(-0.4, 0.05, vP.y - y); vec2 u = vec2(dot(vW.xz, vec2(0.8, 0.6)), vW.y);
  a *= 0.35 + 0.8 * texture2D(tMask, u * vec2(0.045, 0.03) + uWind * vec2(0.012, 0.006)).g + 0.5 * texture2D(tMask, u * 0.13 - uWind * vec2(0.02, -0.011)).b; vec3 c = vC * a;
#ifdef SCREEN
  c = pow(c, vec3(0.7)) * 0.62;
#endif
  gl_FragColor = vec4(c, 1.0); }` })); m.frustumCulled = false; m.renderOrder = 7; Object.assign(m.userData, { mir: true, noAO: true }); m.name = 'cones'; scene.add(m);
}

// ---------------------------------------------------------------- rain
// streaks in a box that goes with the camera; each takes the light of the lamps at the place it falls through
function rain(scene, n, Q) {
  const R = rng(91), g = new THREE.InstancedBufferGeometry(), a = new Float32Array(n * 4).map(() => R()); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.setAttribute('aS', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
  const S = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }, uni = { uWind: LIVE.uWind, uGI: U.uGI, uGH: U.uGH, uGIBox: U.uGIBox };
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...S, uniforms: { ...uni, uK: { value: Q === 'low' ? 2.2 : 1 } },
    vertexShader: `attribute vec4 aS; uniform float uWind; uniform sampler2D uGI, uGH; uniform vec4 uGIBox; varying vec3 vC; varying vec2 vQ;
void main(){ vec3 B = vec3(20.0, 12.0, 20.0), v = vec3(1.0, -9.0 - aS.w * 2.5, 0.45), f = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]), c = cameraPosition + f * vec3(7.0, 3.0, 7.0); vec3 p = mod(aS.xyz * B + v * uWind - c, B) - B * 0.5; float fade = (1.0 - smoothstep(0.75, 1.0, max(abs(p.x), abs(p.z)) / (B.x * 0.5))); p += c;
  vec3 e = p - cameraPosition; float L = length(e); vec3 w = normalize(cross(e, v)); float th = max(0.0034, L * 0.0012); vec4 gi = texture2D(uGI, (p.xz - uGIBox.xy) * uGIBox.zw); float gh = texture2D(uGH, (p.xz - uGIBox.xy) * uGIBox.zw).a;
  vC = (vec3(0.07, 0.085, 0.092) + min(gi.rgb, vec3(1.5)) * 0.3) * fade * smoothstep(0.5, 2.4, L) * (0.0034 / th * 0.5 + 0.5) * (p.y > gh ? 1.0 : 0.0); vQ = position.xy; gl_Position = projectionMatrix * viewMatrix * vec4(p + w * position.x * th + v * position.y * 0.07, 1.0); }`,
    fragmentShader: 'uniform float uK; varying vec3 vC; varying vec2 vQ; void main(){ gl_FragColor = vec4(vC * uK * max(0.0, 1.0 - vQ.x * vQ.x) * smoothstep(0.0, 0.3, vQ.y) * (1.0 - smoothstep(0.6, 1.0, vQ.y)), 1.0); }' })); m.frustumCulled = false; m.renderOrder = 9; m.userData.noAO = true; m.name = 'rain'; scene.add(m);
  // where a drop lands, a small crown jumps up
  const k = new THREE.InstancedBufferGeometry(), N = Math.round(n * 0.3); k.setAttribute('position', g.attributes.position); k.setIndex(g.index); k.setAttribute('aS', new THREE.InstancedBufferAttribute(new Float32Array(N * 4).map(() => R()), 4)); k.instanceCount = N;
  const c = new THREE.Mesh(k, new THREE.ShaderMaterial({ ...S, uniforms: { ...uni, uK: { value: Q === 'low' ? 2 : 1 } },
    vertexShader: `attribute vec4 aS; uniform float uWind; uniform sampler2D uGI, uGH; uniform vec4 uGIBox; varying vec3 vC; varying vec3 vQ; float hs(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){ float t = uWind * 2.6 + aS.z * 7.0, j = mod(floor(t), 512.0), f = fract(t); vec2 w = vec2(hs(vec2(aS.x * 91.0, j)), hs(vec2(aS.y * 57.0, j + 3.0))) * 18.0, c = cameraPosition.xz - vec2(viewMatrix[0][2], viewMatrix[2][2]) * 7.5, p = mod(w - c, 18.0) - 9.0 + c; vec2 u = (p - uGIBox.xy) * uGIBox.zw; vec4 gi = texture2D(uGI, u); float y = texture2D(uGH, u).a;
  vec3 b = vec3(p.x, y + 0.004, p.y), e = b - cameraPosition; float L = length(e), s = (0.02 + 0.03 * f) * (0.7 + 0.6 * aS.w); vec3 r = normalize(vec3(-e.z, 0.0, e.x)); vC = (vec3(0.07, 0.085, 0.095) + min(gi.rgb, vec3(2.0)) * 0.4) * (1.0 - f) * (1.0 - smoothstep(6.0, 9.0, length(p - c))) * smoothstep(0.8, 2.0, L); vQ = vec3(position.xy, f);
  gl_Position = projectionMatrix * viewMatrix * vec4(b + r * position.x * s + vec3(0.0, position.y * s * 1.1, 0.0), 1.0); }`,
    fragmentShader: 'uniform float uK; varying vec3 vC; varying vec3 vQ; void main(){ float r = length(vec2(vQ.x, vQ.y * 0.95)), q = (r - 0.2 - 0.42 * vQ.z) * 8.0; gl_FragColor = vec4(vC * uK * exp(-q * q) * (0.3 + 0.7 * vQ.y) * (1.0 - smoothstep(0.7, 1.0, r)), 1.0); }' })); c.frustumCulled = false; c.renderOrder = 8; c.userData.noAO = true; c.name = 'splash'; scene.add(c);
}

// ---------------------------------------------------------------- signs
// the picture from Blender: twelve upright signs, eight wide ones; what colour each of them throws on the street
const W1 = [1, 0.9, 0.74], HUE = [W1, W1, [1, 0.5, 0.1], [1, 0.72, 0.2], W1, [1, 0.09, 0.05], W1, [0.1, 0.78, 1], W1, [1, 0.72, 0.16], [1, 0.3, 0.5], [1, 0.12, 0.08]], HUEW = [[1, 0.35, 0.15], W1, [0.1, 0.78, 1], [1, 0.75, 0.3], [1, 0.72, 0.3], [0.5, 0.45, 1], [1, 0.45, 0.2], [0.2, 0.8, 1]];
const WHITE = [1, 8, 1, 0, 6, 8, 4, 1], NEON = [2, 3, 5, 7, 9, 10, 11];
const upright = (i) => [(4 + i * 170 + 3) / 2048, 0.2525, 164 / 2048, 0.745], wide = (i) => [(i % 4) / 4 + 0.0015, i < 4 ? 0.1265 : 0.0015, 0.247, 0.122];
class Signs {
  constructor() { this.box = []; this.face = []; this.uv = []; this.col = []; this.fl = []; this.glow = []; this.lights = []; this.arms = []; }
  /** lit panel: middle, yaw it looks to, width, height; both: readable from behind as well */
  put(x, y, z, yaw, w, h, cell, { both = false, k = 1.5, flat = false, far = false, flick = 0 } = {}) {
    const wd = cell >= 20, i = wd ? cell - 20 : cell, c = (wd ? HUEW : HUE)[i], s = Math.sin(yaw), q = Math.cos(yaw), t = 0.11; this.box.push(at(x, y, z, yaw, w + 0.1, h + 0.1, t * 2));
    for (const e of both ? [1, -1] : [1]) { this.face.push(at(x + s * e * (t + 0.012), y, z + q * e * (t + 0.012), yaw + (e < 0 ? Math.PI : 0), w, h, 1)); this.uv.push(...(wd ? wide(i) : upright(i))); { const q = !wd && WHITE.includes(i) ? k : k * 1.35; this.col.push(q, q, q); } this.fl.push(flick); if (!far) this.lights.push({ x: x + s * e * 0.3, z: z + q * e * 0.3, y: y - h / 2, y1: y + h / 2, nx: s * e, nz: q * e, c: c.map((v) => v * w * h * (wd ? 1.3 : 1.9)) }); }
    const n = wd ? 2 : h > 6 ? 3 : 2, r = wd ? h * 1.5 : h / n * 0.95; for (let j = 0; j < n; j++) { const a = (j + 0.5) / n - 0.5; this.glow.push(wd ? [x + q * a * w, y, z - s * a * w, r, c] : [x, y + a * h, z, r, c]); }
  }
  build(scene, Q) {
    many(scene, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x101214, metalness: 0.6, roughness: 0.38 }), this.box, { cast: true }); if (this.arms.length) many(scene, new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x0c0d0f, metalness: 0.6, roughness: 0.5 }), this.arms);
    const g = new THREE.PlaneGeometry(1, 1); g.setAttribute('aR', new THREE.InstancedBufferAttribute(new Float32Array(this.uv), 4)); g.setAttribute('aF', new THREE.InstancedBufferAttribute(new Float32Array(this.fl), 1)); const m = new THREE.MeshBasicMaterial({ map: image('schilder.webp', true, false) });
    m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aR; attribute float aF; uniform float uWind; varying float vF;').replace('#include <uv_vertex>', '#include <uv_vertex>\n vMapUv = aR.xy + uv * aR.zw; vF = aF < 0.5 ? 1.0 : 1.0 - 0.8 * step(0.86, fract(sin(floor(uWind * 13.0) * 12.9898 + aF) * 43758.5453)) * step(0.5, fract(uWind * 0.11 + aF * 0.37));'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vF;').replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb *= vF;'); };
    const f = many(scene, g, m, this.face); f.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.col), 3); f.userData.noAO = true;
    glows(scene, this.glow, [0.05, 0.05, 0.05], 0.4).userData.mir = Q !== 'low';
  }
}
/** walls that look at the place: middle of the foot, outward direction, length, height */
function walls(blocks) {
  const out = [], b = P.BOUNDS, put = (x, z, w, d, h, ring) => { for (const [nx, nz, L, o] of [[1, 0, d, w / 2], [-1, 0, d, w / 2], [0, 1, w, d / 2], [0, -1, w, d / 2]]) {
    const cx = x + nx * o, cz = z + nz * o, far = Math.max(b.x0 - cx, cx - b.x1, b.z0 - cz, cz - b.z1); if (ring ? cx * nx + cz * nz > -20 || far > 46 : cx + nx * 5 < b.x0 || cx + nx * 5 > b.x1 || cz + nz * 5 < b.z0 || cz + nz * 5 > b.z1) continue; out.push({ x: cx, z: cz, nx, nz, L, h, ring }); } };
  for (const o of P.OBS) if (o.mat === 'building') { const t = Math.abs(Math.sin(o.yaw)) > 0.5; put(o.x, o.z, t ? o.L : o.W, t ? o.W : o.L, o.hA, false); } for (const q of blocks) put(q.x, q.z, q.w, q.d, Math.min(q.h, 15), true); return out;
}

// ---------------------------------------------------------------- cars that drive by behind the barriers
function traffic(scene, time, a, b, rich) { // a, b: half the side of the two lanes
  const R = rng(5), N = 9, rc = 9, kinds = ['sedan', 'hatch'], ims = [], I = new THREE.InstancedBufferAttribute(new Float32Array(N * 2 * 4), 4), cars = []; I.setUsage(THREE.DynamicDrawUsage);
  for (let l = 0; l < 2; l++) { const h = l ? b : a, L = 8 * (h - rc) + TAU * rc; for (let i = 0; i < N; i++) cars.push({ h, L, s: (i + R() * 0.55) / N * L, v: l ? -12.2 : 10.8, k: R() < 0.5 ? 0 : 1, c: PAINT[Math.floor(R() * PAINT.length)] }); }
  const where = (h, s) => { const S = 2 * (h - rc), q = S + Math.PI / 2 * rc, n = Math.floor(s / q), t = s - n * q; let x, z, dx, dz; if (t < S) { x = -h + rc + t; z = -h; dx = 1; dz = 0; } else { const f = (t - S) / rc; x = h - rc + Math.sin(f) * rc; z = -h + rc - Math.cos(f) * rc; dx = Math.cos(f); dz = Math.sin(f); } for (let i = 0; i < n; i++) { [x, z] = [-z, x]; [dx, dz] = [-dz, dx]; } return [x, z, dx, dz]; };
  kinds.forEach((k, j) => { const own = cars.filter((c) => c.k === j), col = new THREE.Color(); for (const c of own) c.i = own.indexOf(c); const A = new THREE.InstancedBufferAttribute(new Float32Array(own.length * 16), 16); A.setUsage(THREE.DynamicDrawUsage);
    carShape(k, 1).forEach((g, q) => { const im = many(scene, g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: q ? 0.7 : 0.25, metalness: q ? 0 : 0.3 }), own.map(() => at(0, 0, 0)), { mir: rich }); im.instanceMatrix = A; im.frustumCulled = false; if (!q) own.forEach((c, i) => im.setColorAt(i, col.set(c.c))); ims.push([im, j]); }); });
  // their lights: two in front, a band behind, each with its glow, and the beam on the wet road
  const p = [], o = [], t = [], ix = [], add = (x, y, z, w, h, ty) => { const k = p.length / 3; for (const [u, v] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { p.push(u, v, 0); o.push(x, y, z); t.push(w, h, ty); } ix.push(k, k + 1, k + 2, k, k + 2, k + 3); };
  for (const s of [-0.62, 0.62]) { add(s, 0.66, 2.24, 0.16, 0.07, 0); add(s, 0.66, 2.3, 1.5, 1.1, 2); add(s, 0.84, -2.3, 0.3, 0.035, 1); } add(0, 0.84, -2.36, 1.7, 0.9, 3); add(0, 0.03, 9.5, 3.4, 8, 4);
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('aO', new THREE.Float32BufferAttribute(o, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(t, 3)); g.setIndex(ix); g.setAttribute('aI', I); g.instanceCount = cars.length;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false,
    vertexShader: `attribute vec3 aO, aT; attribute vec4 aI; varying vec2 vQ; varying vec3 vC; flat varying float vT;
void main(){ vec3 f = vec3(aI.z, 0.0, aI.w), r = vec3(aI.w, 0.0, -aI.z), b = vec3(aI.x, 0.0, aI.y) + r * aO.x + f * aO.z + vec3(0.0, aO.y, 0.0), e = normalize(cameraPosition - b); float d = dot(e, f), k = aT.z == 0.0 || aT.z == 2.0 ? smoothstep(-0.05, 0.5, d) : aT.z == 4.0 ? 1.0 : (1.0 - smoothstep(-0.5, 0.05, d)); vQ = position.xy; vT = aT.z;
  vC = (aT.z == 1.0 || aT.z == 3.0 ? vec3(1.0, 0.05, 0.02) : vec3(1.0, 0.93, 0.8)) * k * (aT.z < 1.5 ? 7.0 : aT.z == 4.0 ? 0.3 : 0.55); vec4 v = viewMatrix * vec4(b, 1.0);
  if (aT.z == 4.0) v = viewMatrix * vec4(b + r * position.x * aT.x + f * position.y * aT.y, 1.0); else if (aT.z < 1.5) v = viewMatrix * vec4(b + r * position.x * aT.x + vec3(0.0, position.y * aT.y, 0.0), 1.0); else v.xy += position.xy * aT.xy; gl_Position = projectionMatrix * v; }`,
    fragmentShader: 'varying vec2 vQ; varying vec3 vC; flat varying float vT; void main(){ float q = dot(vQ, vQ), a = vT < 1.5 ? 1.0 : vT > 3.5 ? (1.0 - smoothstep(0.0, 1.0, abs(vQ.x) / (0.45 + 0.3 * vQ.y))) * smoothstep(-1.0, -0.7, vQ.y) * (1.0 - smoothstep(-0.6, 1.0, vQ.y)) : max(0.0, exp(-q * 4.5) - 0.011) * (1.0 + 2.0 * exp(-q * 60.0)); gl_FragColor = vec4(vC * a, 1.0); }' })); m.frustumCulled = false; m.renderOrder = 7; Object.assign(m.userData, { mir: true, noAO: true }); m.name = 'carlights'; scene.add(m);
  const M = new THREE.Matrix4(), q = new THREE.Quaternion(), one = V(1, 1, 1);
  return () => { cars.forEach((c, i) => { const s = ((c.s + c.v * time.value) % c.L + c.L) % c.L, w = where(c.h, s), e = Math.sign(c.v); I.setXYZW(i, w[0], w[1], w[2] * e, w[3] * e); M.compose(V(w[0], 0, w[1]), q.setFromAxisAngle(UP, Math.atan2(w[2] * e, w[3] * e)), one); ims.find((u) => u[1] === c.k)[0].setMatrixAt(c.i, M); }); I.needsUpdate = true; for (const [im] of ims) im.instanceMatrix.needsUpdate = true; };
}
/** our own sports car from Blender, in place of a parked one: [[x, z, yaw, colour]] */
export function sport(scene, list) {
  const col = new THREE.Color(), items = list.map(([x, z, yaw, c]) => ({ k: 0, M: at(x, 0, z, yaw).toArray(new Float32Array(16)), C: col.set(c).toArray(new Float32Array(3)), ball: new THREE.Sphere(V(x, 0.7, z), 2.7) })), mir = (im) => { im.userData.mir = im.userData.dry = true; };
  const paint = new THREE.MeshPhysicalMaterial({ vertexColors: true, metalness: 0.2, roughness: 0.34, clearcoat: 1, clearcoatRoughness: 0.04 }), glass = metal({ metalness: 0.3, roughness: 0.05 }), dull = metal({ metalness: 0.2, roughness: 0.55 }), rim = metal({ metalness: 0.9, roughness: 0.3 }), lit = shine();
  pooled(scene, items, [[[[part('sport', 'paint'), paint, true, mir], [part('sport', 'glass'), glass, false, mir], [part('sport', 'dull'), dull, false, mir], [part('sport', 'metal'), rim, false, mir], [part('sport', 'glow'), lit, false, mir]]], [[[part('sport1', 'paint'), paint, true, mir], [part('sport1', 'glass'), glass, false, mir], [part('sport1', 'dull'), dull, false, mir], [part('sport1', 'glow'), lit, false, mir]]]], [22], 36, false);
  const red = [], cy = []; for (const [x, z, yaw] of list) { const s = Math.sin(yaw), c = Math.cos(yaw), w = (a, y, b) => [x + a * c + b * s, y, z - a * s + b * c]; for (const a of [-0.55, 0, 0.55]) red.push([...w(a, 0.73, 2.35), 0.75]); for (const a of [-1.06, 1.06]) for (const b of [-1.37, 1.34]) cy.push([...w(a, 0.34, b), 0.62]); } glows(scene, [...red.map((v) => [...v, [0.2, 0.012, 0.006]]), ...cy.map((v) => [...v, [0.012, 0.12, 0.17]])], [1, 1, 1], 0.4).userData.mir = true;
}

// ---------------------------------------------------------------- the whole place
/** o: { Q, blocks, posts: [[x, z, yaw, panel]] lamps along the streets }. Returns what stage.js needs: ticks, light(gi), mirror */
export function downtown(scene, time, { Q, blocks, posts }) {
  const R = rng(41), S = new Signs(), lamps = [], heads = [], cone = [], halo = [], small = Q === 'low', lights = S.lights, WARM = [1, 0.66, 0.34];
  // street lamps: the ones along the streets carry a tall lit panel on the side away from the road
  const post = (x, z, yaw, panel) => { lamps.push(at(x, 0, z, yaw)); const c = Math.cos(yaw), s = -Math.sin(yaw), hx = x + c * 1.76, hz = z + s * 1.76; lights.push({ x: hx, y: 9, z: hz, c: WARM.map((v) => v * 125) }); cone.push([hx, 9.0, hz, 2.7, ...WARM.map((v) => v * 0.8)]); halo.push([hx, 8.95, hz, 1.9]);
    if (panel != null) { const px = x - c * 0.86, pz = z - s * 0.86; S.put(px, 5.25, pz, yaw, 1.2, 5.3, panel, { both: true, k: 1.35 }); for (const y of [3.2, 7.3]) S.arms.push(at(x - c * 0.2, y, z - s * 0.2, yaw, 0.44, 0.07, 0.07)); } };
  for (const p of posts) post(...p); for (const [x, z, yaw] of lampSpots()) post(x, z, yaw, null);
  many(scene, part('lampe', 'dull'), metal(), lamps, { cast: true, get: true }); many(scene, part('lampe', 'glow'), shine(), lamps); glows(scene, halo, [0.36, 0.215, 0.09], 1.2).userData.mir = true;
  if (!small) glows(scene, halo.map(([x, y, z]) => [x, y - 1.2, z, 6.5]), [0.021, 0.0142, 0.007], 0); // the haze round every lamp
  // signs, fire escapes and air conditioners on every wall one can see
  const stairs = [], cool = [], bright = (r) => (r < 0.58 ? WHITE[Math.floor(R() * WHITE.length)] : NEON[Math.floor(R() * NEON.length)]); let n = 0;
  for (const w of walls(blocks)) {
    const yaw = Math.atan2(w.nx, w.nz), tx = w.nz, tz = -w.nx, far = w.ring, on = (t, out) => [w.x + tx * t + w.nx * out, w.z + tz * t + w.nz * out], back = Math.atan2(-w.nx, -w.nz);
    for (let t = -w.L / 2 + 2 + R() * 3; t < w.L / 2 - 1.5; t += (far ? 8.5 : 6.5) + R() * 6) {
      const r = R(), y0 = 4.1 + R() * 1.4, top = w.h - 1.2 - y0; if (top < 3.4) continue; const h = Math.min(top, 4.2 + R() * R() * 6.5), b = h / 4.65, cell = bright(R());
      if (r < 0.5) { const [x, z] = on(t, 0.5 + b / 2); S.put(x, y0 + h / 2, z, yaw + Math.PI / 2, b, h, cell, { both: true, far, flick: n++ % 11 === 3 ? 1 + n : 0 }); for (const e of [0.16, 0.84]) S.arms.push(at(...((q) => [q[0], y0 + h * e, q[1]])(on(t, 0.26)), yaw, 0.06, 0.06, 0.52)); }
      else if (r < 0.74) { const [x, z] = on(t, 0.16); S.put(x, y0 + h / 2, z, yaw, b, h, cell, { far }); }
      else if (r < 0.86 && !far && t > -w.L / 2 + 3 && t < w.L / 2 - 3) for (let y = 4.2, k = Math.floor((w.h - 1.5 - y) / 3.3); k > 0; k--, y += 3.3) { const [x, z] = on(t, 0.02); stairs.push(at(x, y, z, back)); }
      if (R() < 0.34) { const [x, z] = on(Math.max(-w.L / 2 + 2.6, Math.min(w.L / 2 - 2.6, t + 2.6)), 0.3); S.put(x, 3.25, z, yaw, 4.1, 0.99, 20 + Math.floor(R() * 8), { far, k: 2.4, flick: n++ % 9 === 4 ? 2 + n : 0 }); }
      if (!far && !small) for (let i = 0; i < 2; i++) { const [x, z] = on(t + 1.2 + R() * 3, 0.01), y = 5 + Math.floor(R() * 4) * 3.3; if (y < w.h - 2) cool.push(at(x, y, z, back)); }
    }
  }
  S.build(scene, Q); const rich = Q === 'high' || Q === 'ultra'; many(scene, part('treppe', 'dull'), metal(), stairs, { cast: true, get: true, mir: rich }); many(scene, part('klima', 'dull'), metal({ metalness: 0.2, roughness: 0.6 }), cool, { get: true, mir: false });
  cones(scene, cone, Q); rain(scene, { low: 420, mid: 900, high: 1700, ultra: 2600 }[Q], Q);
  const b = P.BOUNDS, drive = traffic(scene, time, b.x1 + 21.4, b.x1 + 25.6, rich);
  return { ticks: [drive], light: (g) => pour(g, lights), mirror: new Mirror(Q) };
}

// ---------------------------------------------------------------- what the wet street mirrors
// The place once more, seen from below the street as if the ground were glass (planar reflection). Out of it comes a picture in two parts: the lower 80 percent are sharp, for puddles,
// the upper 20 percent are drawn out downwards, as the rough grain of wet asphalt does it with every light. Brightness is stored squeezed: root of c / (1 + c).
const PS = (fs, uniforms) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: 'precision highp float; in vec3 position; in vec2 uv; out vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'precision highp float; in vec2 v; layout(location = 0) out vec4 o;\n' + fs, uniforms, depthTest: false, depthWrite: false, toneMapped: false });
const SHARE = 0.8;
class Mirror {
  constructor(Q) {
    this.Q = Q; this.few = Q === 'low' || Q === 'mid'; /* phones: only what stands out in a puddle */ this.W = { low: 512, mid: 720, high: 960, ultra: 1280 }[Q]; this.low = Q === 'low'; this.cam = new THREE.PerspectiveCamera(); this.cam.matrixAutoUpdate = this.cam.matrixWorldAutoUpdate = false; this.cam.layers.set(MIRROR); if (!this.low) this.cam.layers.enable(RIDER);
    const L = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false }, rt = (o) => new THREE.WebGLRenderTarget(4, 4, { ...L, ...o });
    this.raw = rt({ type: this.low ? THREE.UnsignedByteType : THREE.HalfFloatType, depthBuffer: true, samples: Q === 'high' || Q === 'ultra' ? 4 : 0 }); if (this.low) { this.raw.isXRRenderTarget = true; this.raw.texture.colorSpace = THREE.SRGBColorSpace; this.raw.texture.internalFormat = 'RGBA8'; } // same shaders as on the screen, so none has to be made twice
    this.open = rt({ type: this.low ? THREE.UnsignedByteType : THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.out = rt({ type: this.low ? THREE.UnsignedByteType : THREE.HalfFloatType });
    const u = (v) => ({ value: v }), Z = `vec3 zip(vec3 c){ return sqrt(c / (1.0 + max(c.r, max(c.g, c.b)))); } vec3 zap(vec3 c){ c *= c; return c / (1.0 - min(max(c.r, max(c.g, c.b)), 0.94)); }\n`;
    this.mOpen = PS(`${Z}uniform sampler2D tA; uniform vec2 uPx; vec3 s(vec2 q){ vec3 c = texture(tA, v + q * uPx).rgb; ${this.low ? 'c = mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c)); return c * 0.95 / (1.12 - c);' : 'return c / (1.0 - min(max(c.r, max(c.g, c.b)), 0.985));'} } void main(){ o = vec4(zip((s(vec2(-0.5, -0.5)) + s(vec2(0.5, -0.5)) + s(vec2(-0.5, 0.5)) + s(vec2(0.5, 0.5))) * 0.25), 1.0); }`, { tA: u(this.raw.texture), uPx: u(new THREE.Vector2()) });
    this.mOut = PS(`${Z}uniform sampler2D tA, tB; uniform vec2 uPx; void main(){ float k = ${SHARE}; if (v.y < k) { vec2 q = vec2(v.x, v.y / k); vec3 c = texture(tA, q).rgb; ${this.low ? 'c = mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c)); c = c * 0.95 / (1.12 - c);' : 'c = c / (1.0 - min(max(c.r, max(c.g, c.b)), 0.985));'} o = vec4(zip(c), 1.0); return; }
  float y = (v.y - k) / (1.0 - k), w = 0.0; vec3 a = vec3(0.0); for (int i = 0; i < TAPS; i++) { float f = (float(i) + 0.5) / float(TAPS), d = f < 0.2 ? (f - 0.2) * 0.7 : (f - 0.2) * (f - 0.2) * 0.85; float g = (f < 0.2 ? 0.14 : 2.0 * (f - 0.2)) * (d < 0.0 ? exp(d * 22.0) : exp(-d * 5.5)); a += zap(textureLod(tB, vec2(v.x, min(y + d, 0.999)), 1.0 + 2.2 * f).rgb) * g; w += g; } o = vec4(zip(a / w), 1.0); }`.replace(/TAPS/g, this.low ? '14' : '30'), { tA: u(this.raw.texture), tB: u(this.open.texture), uPx: u(new THREE.Vector2()) });
    this.tri = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)).setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2))); this.tri.frustumCulled = false; this.sc = new THREE.Scene(); this.sc.add(this.tri); this.sc.matrixWorldAutoUpdate = false; this.oc = new THREE.Camera(); this.bg = new THREE.Color(); this.keep = new THREE.Color(); this.pl = new THREE.Plane(); this.cp = new THREE.Vector4(); this.qq = new THREE.Vector4(); this.bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 1, 0, 0, 0, 0, 1);
  }
  /** which things are seen in it: everything that stands, apart from the ground itself, leaves, people and small lights */
  choose(w) {
    const floor = (m) => m?.userData.level; w.root.traverse((o) => { if (!o.isMesh || o.userData.mir === false) return; const m = [o.material].flat()[0]; if (o.userData.mir || (!this.few && !floor(m) && !m.transparent && !m.alphaTest && !o.isSkinnedMesh && !o.isBatchedMesh && !o.userData.pool && !o.userData.crowd && o.userData.rank !== 1e5)) o.layers.enable(MIRROR); }); w.sky.layers.enable(MIRROR); w.sky.traverse((o) => o.layers.enable(MIRROR));
  }
  fit(aspect) { const W = this.W, H = Math.round(Math.min(W, W / Math.max(0.6, aspect))); if (H === this.H) return; this.H = H; this.raw.setSize(W, H); this.open.setSize(W >> 1, H >> 1); this.out.setSize(W, Math.round(H / SHARE)); this.mOpen.uniforms.uPx.value.set(1 / W, 1 / H); LIVE.uMirS.value.set(SHARE, 0.75 / this.out.height, 1, 0); LIVE.uMir.value = this.out.texture; }
  pass(r, mat, to) { this.tri.material = mat; r.setRenderTarget(to); r.render(this.sc, this.oc); }
  draw(r, scene, camera) {
    if ((this.n = (this.n ?? 0) + 1) % 90 === 1) scene.traverse((o) => { if (o.isLight) o.layers.enable(MIRROR); }); // all lights, or the materials would take it for another place
    this.fit(camera.aspect); camera.updateMatrixWorld(); const e = camera.matrixWorld.elements, c = this.cam, p = c.projectionMatrix, y = Math.max(e[13], 0.03);
    c.matrixWorld.set(-e[0], e[4], e[8], e[12], e[1], -e[5], -e[9], -y, -e[2], e[6], e[10], e[14], 0, 0, 0, 1); c.matrixWorldInverse.copy(c.matrixWorld).invert(); p.copy(camera.projectionMatrix); p.elements[8] *= -1; c.near = camera.near; c.far = camera.far; LIVE.uMirM.value.copy(this.bias).multiply(p).multiply(c.matrixWorldInverse);
    // nothing below the street may stand in the way: the near plane is laid into the street itself
    this.pl.set(UP, 0.01).applyMatrix4(c.matrixWorldInverse); const q = this.qq, k = this.cp.set(this.pl.normal.x, this.pl.normal.y, this.pl.normal.z, this.pl.constant), m = p.elements; q.set((Math.sign(k.x) + m[8]) / m[0], (Math.sign(k.y) + m[9]) / m[5], -1, (1 + m[10]) / m[14]); k.multiplyScalar(2 / k.dot(q)); m[2] = k.x; m[6] = k.y; m[10] = k.z + 1; m[14] = k.w; c.projectionMatrixInverse.copy(p).invert();
    const S = r.shadowMap, was = S.skip, ac = r.autoClear, al = r.getClearAlpha(); r.getClearColor(this.keep); S.skip = true; const h = U.uHaze.value; this.bg.copy(h); if (this.low) this.bg.multiplyScalar(r.toneMappingExposure); r.setClearColor(this.bg, 1); r.autoClear = true; r.setRenderTarget(this.raw); if (!this.low) U.uEnc.value = 1; r.render(scene, c); U.uEnc.value = 0; S.skip = was;
    this.pass(r, this.mOpen, this.open); this.pass(r, this.mOut, this.out); r.autoClear = ac; r.setClearColor(this.keep, al); r.setRenderTarget(null);
  }
  dispose() { for (const t of [this.raw, this.open, this.out]) t.dispose(); this.mOpen.dispose(); this.mOut.dispose(); this.tri.geometry.dispose(); }
}
