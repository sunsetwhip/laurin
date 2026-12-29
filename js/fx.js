// Dust, clods and sparks: one instanced draw call. Dust fades out softly where it meets the ground and is lit by the sun and the sky.
import * as THREE from 'three';
import { U as SHARED } from './gfx.js';
import { heightAt, normalAt } from './park.js';

const N = 340, SMOKE = 0, CLOD = 1, SPARK = 2, rnd = Math.random, _n = new THREE.Vector3(0, 1, 0), _c = new THREE.Color();
// what flies up: colour, how much of it, how thick
const GROUND = { dirt: { c: 0xb39070, k: 1, a: 0.5, clod: 1 }, grass: { c: 0x9d8c66, k: 0.6, a: 0.34, clod: 0.7 }, red: { c: 0xa6573a, k: 0.9, a: 0.46, clod: 1 }, sand: { c: 0xdcc49c, k: 0.9, a: 0.45, clod: 0.3 }, ash: { c: 0x6b625c, k: 0.9, a: 0.4, clod: 0.9 }, snow: { c: 0xf2f5fa, k: 1.1, a: 0.5, clod: 0.8 }, concrete: { c: 0xc4bdb1, k: 0.32, a: 0.2, clod: 0 }, wood: { c: 0xc6b69c, k: 0.28, a: 0.17, clod: 0 } };

function noiseTex() {
  const n = 64, d = new Uint8Array(n * n), g = (m) => { const a = Float32Array.from({ length: m * m }, rnd); return (x, y) => { const X = x * m, Y = y * m, i = Math.floor(X), j = Math.floor(Y), u = X - i, v = Y - j, s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v), q = (p, r) => a[((r % m + m) % m) * m + ((p % m + m) % m)]; return (q(i, j) * (1 - s) + q(i + 1, j) * s) * (1 - t) + (q(i, j + 1) * (1 - s) + q(i + 1, j + 1) * s) * t; }; }, L = [[4, 0.5], [8, 0.27], [16, 0.15], [32, 0.08]].map(([m, w]) => [g(m), w]);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let v = 0; for (const [f, w] of L) v += f(x / n, y / n) * w; d[y * n + x] = v * 255; }
  const t = new THREE.DataTexture(d, n, n, THREE.RedFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

export class Fx {
  constructor(scene) {
    this.i = 0; this.live = 0;
    const q = new THREE.PlaneGeometry(1, 1), g = new THREE.InstancedBufferGeometry(); g.index = q.index; g.setAttribute('position', q.attributes.position); g.setAttribute('uv', q.attributes.uv);
    const at = (n, s) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(N * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
    this.P = at('iP', 4); this.V = at('iV', 4); this.C = at('iC', 4); this.G = at('iG', 4); // place and size, speed and kind, colour and strength, ground plane
    this.p = new Float32Array(N * 14); // x y z vx vy vz age life size0 size1 alpha kind seed drag
    g.instanceCount = 0; this.geo = g;
    const m = this.mat = new THREE.ShaderMaterial({
      uniforms: { uEnc: SHARED.uEnc, tN: { value: noiseTex() }, uLit: { value: new THREE.Color(1, 1, 1) } },
      vertexShader: `attribute vec4 iP, iV, iC, iG; varying vec2 vU; varying vec4 vC; varying vec3 vK; varying float vH;
void main(){ vU = uv; vC = iC; vK = vec3(floor(iV.w), fract(iV.w), 0.0); vec4 mv = viewMatrix * vec4(iP.xyz, 1.0); vec2 q = position.xy; vec3 o;
  if (vK.x > 1.5) { vec3 v = (viewMatrix * vec4(iV.xyz, 0.0)).xyz; vec2 d = v.xy; float l = length(d); d = l > 1e-3 ? d / l : vec2(0.0, 1.0); float w = max(iP.w, -mv.z * 0.0011); o = vec3(d * q.y * (w + l * 0.028) + vec2(-d.y, d.x) * q.x * w, 0.0); }
  else { float a = vK.y * 6.283, c = cos(a), s = sin(a); o = vec3(mat2(c, s, -s, c) * q * iP.w, 0.0); }
  mv.xyz += o; vec3 wp = (inverse(viewMatrix) * mv).xyz; vH = dot(wp, iG.xyz) - iG.w; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform float uEnc; uniform sampler2D tN; uniform vec3 uLit; varying vec2 vU; varying vec4 vC; varying vec3 vK; varying float vH;
void main(){ vec2 p = vU - 0.5; float r = length(p) * 2.0, a; vec3 c = vC.rgb;
  if (vK.x < 0.5) { float n = texture2D(tN, vU * 0.55 + vK.y * 7.0).r, e = smoothstep(1.0, 0.1, r + (n - 0.5) * 0.9); a = vC.a * e * smoothstep(-0.02, 0.22, vH); c *= uLit * (0.72 + 0.5 * n + 0.25 * p.y); }
  else if (vK.x < 1.5) { a = vC.a * smoothstep(1.0, 0.75, r + (vK.y - 0.5) * 0.5 * sin(atan(p.y, p.x) * 3.0 + vK.y * 9.0)); c *= uLit * (0.7 + 0.9 * p.y); }
  else { float s = smoothstep(1.0, 0.0, abs(p.x) * 2.0) * smoothstep(0.5, 0.2, abs(p.y)); a = vC.a * s; c *= 0.6 + 1.6 * s; }
  if (a < 0.004) discard; gl_FragColor = vec4(c, a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  if (uEnc > 0.5) gl_FragColor.rgb /= 1.0 + max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b)); }`,
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.NormalBlending });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 6; scene.add(this.mesh);
  }
  // light of the map on dust: sun and sky, in the units of the picture
  light(w) { const s = w.sun, k = (w.envI ?? 1) * (w.indoor ? 0.5 : 0.85); this.mat.uniforms.uLit.value.setRGB(s.color.r * s.intensity * 0.16 + k * 0.8, s.color.g * s.intensity * 0.16 + k * 0.86, s.color.b * s.intensity * 0.16 + k * 0.95); }
  clear() { for (let i = 0; i < N; i++) this.p[i * 14 + 7] = 0; this.geo.instanceCount = 0; this.live = 0; }
  add(kind, x, y, z, vx, vy, vz, life, s0, s1, a, drag, c, nx = 0, ny = 1, nz = 0, gd = y) {
    const i = this.i, o = i * 14, p = this.p; this.i = (i + 1) % N; p[o] = x; p[o + 1] = y; p[o + 2] = z; p[o + 3] = vx; p[o + 4] = vy; p[o + 5] = vz; p[o + 6] = 0; p[o + 7] = life; p[o + 8] = s0; p[o + 9] = s1; p[o + 10] = a; p[o + 11] = kind; p[o + 12] = rnd() * 0.98; p[o + 13] = drag;
    this.C.setXYZW(i, c.r, c.g, c.b, 0); this.G.setXYZW(i, nx, ny, nz, gd); this.live = 1;
  }
  // a hit on the ground: k 0..1 how hard, vx, vz the way it goes on
  burst(surf, x, y, z, vx, vz, k) {
    const g = GROUND[surf] || GROUND.concrete, n = Math.round((5 + 13 * k) * (0.45 + 0.55 * g.k)), nn = normalAt(x, z, _n), d = nn.x * x + nn.y * heightAt(x, z) + nn.z * z; _c.set(g.c);
    for (let i = 0; i < n; i++) { const a = rnd() * 6.283, r = 0.4 + rnd() * 0.9, s = (0.16 + rnd() * 0.14) * (0.6 + 0.5 * g.k); this.add(SMOKE, x + Math.cos(a) * 0.12, y + 0.04 + rnd() * 0.05, z + Math.sin(a) * 0.12, Math.cos(a) * r * (0.7 + k) + vx * 0.24, 0.15 + rnd() * 0.35 * (0.5 + k), Math.sin(a) * r * (0.7 + k) + vz * 0.24, (0.4 + rnd() * 0.5) * (0.6 + 0.6 * g.k), s, s * (3.0 + 2.6 * k), g.a * (0.65 + 0.45 * rnd()), 2.6, _c, nn.x, nn.y, nn.z, d); }
    if (g.clod) this.clods(surf, x, y, z, vx, vz, Math.round((3 + 13 * k) * g.clod), 1 + k);
  }
  clods(surf, x, y, z, vx, vz, n, k = 1) { const g = GROUND[surf]; if (!g?.clod) return; for (let i = 0; i < n; i++) { _c.set(g.c).multiplyScalar(0.28 + rnd() * 0.3); this.add(CLOD, x + (rnd() - 0.5) * 0.12, y + 0.03, z + (rnd() - 0.5) * 0.12, (rnd() - 0.5) * 2 * k + vx * 0.3, (0.8 + rnd() * 1.9) * k, (rnd() - 0.5) * 2 * k + vz * 0.3, 0.45 + rnd() * 0.5, 0.018 + rnd() * rnd() * 0.05, 0, 1, 0.4, _c); } }
  // what the wheels stir up while rolling
  trail(surf, x, y, z, vx, vz, k) { const g = GROUND[surf] || GROUND.concrete, nn = normalAt(x, z, _n), d = nn.x * x + nn.y * heightAt(x, z) + nn.z * z, s = 0.09 + rnd() * 0.08; _c.set(g.c); this.add(SMOKE, x, y + 0.05, z, vx * 0.12 + (rnd() - 0.5) * 0.5, 0.15 + rnd() * 0.3, vz * 0.12 + (rnd() - 0.5) * 0.5, 0.45 + rnd() * 0.45, s, s * 5, g.a * 0.6 * k, 2.2, _c, nn.x, nn.y, nn.z, d); }
  sparks(x, y, z, vx, vy, vz, n) { for (let i = 0; i < n; i++) { _c.setRGB(9, 4.4 + rnd() * 2.4, 1.1 + rnd()); const w = rnd(); this.add(SPARK, x, y, z, vx * (0.15 + w * 0.5) + (rnd() - 0.5) * 2.2, vy + 0.4 + rnd() * 2.1, vz * (0.15 + w * 0.5) + (rnd() - 0.5) * 2.2, 0.18 + rnd() * rnd() * 0.6, 0.012 + rnd() * 0.01, 0, 1, 0.7, _c); } }
  update(dt) {
    if (!this.live) return; const p = this.p, P = this.P.array, V = this.V.array, C = this.C.array; let top = 0;
    for (let i = 0; i < N; i++) {
      const o = i * 14, q = i * 4, L = p[o + 7]; if (!L) { P[q + 3] = 0; C[q + 3] = 0; continue; }
      const t = (p[o + 6] += dt) / L; if (t >= 1) { p[o + 7] = 0; P[q + 3] = 0; C[q + 3] = 0; continue; } top = i + 1;
      const kind = p[o + 11], k = Math.exp(-p[o + 13] * dt); p[o + 3] *= k; p[o + 5] *= k; p[o + 4] = p[o + 4] * k - (kind === SMOKE ? -0.12 : 9.8) * dt;
      p[o] += p[o + 3] * dt; p[o + 1] += p[o + 4] * dt; p[o + 2] += p[o + 5] * dt;
      if (kind !== SMOKE && p[o + 4] < 0) { const h = heightAt(p[o], p[o + 2]) + 0.01; if (p[o + 1] < h) { p[o + 1] = h; p[o + 4] *= kind === SPARK ? -0.42 : -0.25; p[o + 3] *= 0.6; p[o + 5] *= 0.6; } }
      P[q] = p[o]; P[q + 1] = p[o + 1]; P[q + 2] = p[o + 2]; V[q] = p[o + 3]; V[q + 1] = p[o + 4]; V[q + 2] = p[o + 5]; V[q + 3] = kind + p[o + 12];
      if (kind === SMOKE) { P[q + 3] = p[o + 8] + (p[o + 9] - p[o + 8]) * (1 - (1 - t) * (1 - t)); C[q + 3] = p[o + 10] * Math.min(1, t * 9) * (1 - t) * (1 - t); } else { P[q + 3] = p[o + 8]; C[q + 3] = kind === SPARK ? 1 - t * t : Math.min(1, (1 - t) * 4); if (kind === SPARK) { C[q + 1] *= Math.exp(-2.2 * dt); C[q + 2] *= Math.exp(-3 * dt); } }
    }
    this.live = top; this.geo.instanceCount = top; this.P.needsUpdate = this.V.needsUpdate = this.C.needsUpdate = this.G.needsUpdate = true;
  }
}
