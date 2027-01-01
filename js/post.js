// Own picture pipeline: the scene is drawn once into a multisampled target whose size can change at any time; contact shadows
// come from its depth at half size, bloom from a small blur chain, and one last pass does everything else at screen size.
import * as THREE from 'three';
import { U as SHARED } from './gfx.js';

const VS = 'in vec3 position; in vec2 uv; out vec2 v; void main(){ v = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const HEAD = 'precision highp float; precision highp int; in vec2 v; layout(location = 0) out vec4 o;\n';
const pass = (fs, uniforms, o = {}) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: 'precision highp float;\n' + VS, fragmentShader: HEAD + fs, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...o });
const u = (value) => ({ value });
const DEC = 'vec3 dec(vec3 c){ c = max(c, vec3(0.0)); return c / (1.0 - min(max(c.r, max(c.g, c.b)), 0.985)); }\n'; // opens what gfx.js squeezed
const DEPTH = `uniform sampler2D tD; uniform vec4 uP; uniform vec2 uNF; // uP: 1/proj x, 1/proj y
float lin(float d){ return uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x)); }
vec3 pos(vec2 q){ vec2 S = vec2(textureSize(tD, 0)); q = (floor(q * S) + 0.5) / S; float z = lin(texture(tD, q).r); return vec3((q * 2.0 - 1.0) * uP.xy * z, -z); } // always the centre of a depth pixel: anything between two would bend flat ground
`;
const AO = `${DEPTH} uniform vec2 uPx; uniform float uR; 
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main(){
  vec3 p = pos(v); float z = -p.z; if (z > 70.0) { o = vec4(1.0, z, 0.0, 1.0); return; }
  // surface direction from the closer neighbour on each side, so edges stay clean
  vec3 l = p - pos(v - vec2(uPx.x, 0.0)), r = pos(v + vec2(uPx.x, 0.0)) - p, b = p - pos(v - vec2(0.0, uPx.y)), t = pos(v + vec2(0.0, uPx.y)) - p;
  vec3 n = normalize(cross(abs(l.z) < abs(r.z) ? l : r, abs(b.z) < abs(t.z) ? b : t));
  float a0 = ign(gl_FragCoord.xy) * 6.2831853, rad = min(uR / z / uP.y * 0.5, 0.14), sum = 0.0, w = 0.0; vec2 asp = vec2(uP.y / uP.x, 1.0);
  for (int i = 0; i < TAPS; i++) {
    float k = (float(i) + 0.5) / float(TAPS), a = a0 + float(i) * 2.39996323; vec2 q = v + vec2(cos(a), sin(a)) * asp * rad * (0.06 + k * k * 0.94);
    vec3 d = pos(q) - p; float dd = dot(d, d), h = max(0.0, dot(d, n) - 0.012 - z * 0.0016) / sqrt(dd + 1e-5); sum += h * smoothstep(uR * uR * 1.7, 0.0, dd);
  }
  float ao = clamp(1.0 - sum / float(TAPS) * 2.5, 0.0, 1.0); o = vec4(mix(ao, 1.0, smoothstep(35.0, 70.0, z)), z, 0.0, 1.0);
}`;
const BLUR = `uniform sampler2D tA; uniform vec2 uD; void main(){ vec2 c = texture(tA, v).rg; float s = c.r, w = 1.0; for (int i = -3; i <= 3; i++) { if (i == 0) continue; vec2 q = texture(tA, v + uD * float(i)).rg; float k = exp(-abs(q.g - c.g) / (0.03 * c.g + 0.02) * 2.0) * exp(-float(i * i) * 0.12); s += q.r * k; w += k; } o = vec4(s / w, c.g, 0.0, 1.0); }`;
const DOWN = `${DEC}uniform sampler2D tA; uniform vec2 uPx; uniform float uFirst; vec3 s(vec2 q){ vec3 c = texture(tA, v + q * uPx).rgb; if (uFirst > 0.0) { c = dec(c); float m = max(c.r, max(c.g, c.b)); c *= smoothstep(uFirst, uFirst * 2.4, m) / (1.0 + m * 0.12); } return min(c, vec3(40.0)); }
void main(){ vec3 a = s(vec2(0.0)) * 0.25 + (s(vec2(-1.0, -1.0)) + s(vec2(1.0, -1.0)) + s(vec2(-1.0, 1.0)) + s(vec2(1.0, 1.0))) * 0.125 + (s(vec2(-2.0, 0.0)) + s(vec2(2.0, 0.0)) + s(vec2(0.0, -2.0)) + s(vec2(0.0, 2.0))) * 0.0625; o = vec4(a, 1.0); }`;
const UP = `uniform sampler2D tA; uniform vec2 uPx; uniform float uK; void main(){ vec3 a = texture(tA, v).rgb * 0.25; for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) { if (i == 0 && j == 0) continue; a += texture(tA, v + vec2(float(i), float(j)) * uPx).rgb * (abs(i) + abs(j) == 1 ? 0.125 : 0.0625); } o = vec4(a * uK, 1.0); }`;
// out-of-focus blur for replay and photos. COC: size of the blur disc in pixels of the half-size picture, negative in front of the focus
const COC = `uniform sampler2D tD; uniform vec2 uNF; uniform vec3 uLens; // uLens: focus distance, disc radius at infinity, largest radius
float coc(vec2 q){ float d = texture(tD, q).r, z = uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x)); return clamp((1.0 - uLens.x / z) * uLens.y, -uLens.z, uLens.z); }
`;
const NEAR = `${DEC}${COC}uniform sampler2D tC, tA; uniform vec2 uPx; uniform float uAO;
void main(){ vec3 c = vec3(0.0); float k = 0.0, w = 0.0; for (int i = 0; i < 4; i++) { vec2 q = v + uPx * 0.5 * vec2(i < 2 ? -1.0 : 1.0, (i & 1) == 0 ? -1.0 : 1.0); vec3 s = min(dec(texture(tC, q).rgb), vec3(24.0)) * (uAO > 0.0 ? mix(1.0, texture(tA, q).r, uAO) : 1.0); float z = coc(q), g = 1.0 / (1.0 + max(s.r, max(s.g, s.b))); c += s * g; w += g; if (i == 0 || abs(z) < abs(k)) k = z; } o = vec4(c / w, k); }`;
const DISC = `uniform sampler2D tA; uniform vec2 uPx; uniform float uR, uLod;
float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
void main(){ vec4 c = texture(tA, v); vec3 col = c.rgb; float n = 1.0, fr = 0.0, a0 = ign(gl_FragCoord.xy) * 6.2831853;
  for (int i = 0; i < TAPS; i++) { float r = sqrt((float(i) + 0.5) / float(TAPS)) * uR, a = a0 + float(i) * 2.39996323; vec4 s = textureLod(tA, v + vec2(cos(a), sin(a)) * r * uPx, uLod); float k = abs(s.a); if (s.a > c.a) k = min(k, abs(c.a) * 1.6); float m = smoothstep(r - 1.0, r + 1.0, k + 0.3); col += mix(col / n, s.rgb, m); n += 1.0; if (s.a < -0.8 && s.a < c.a - 0.8) fr += m; }
  o = vec4(col / n, clamp(fr / float(TAPS) * 2.6, 0.0, 1.0)); }`;
const SOFTEN = `uniform sampler2D tA; uniform vec2 uPx; void main(){ vec4 s = texture(tA, v) * 0.25; for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) { if (i == 0 && j == 0) continue; s += texture(tA, v + vec2(float(i), float(j)) * uPx) * (abs(i) + abs(j) == 1 ? 0.125 : 0.0625); } o = s; }`;
const FINAL = (lens) => `${DEC}${lens ? COC + 'uniform sampler2D tF; uniform vec2 uDx;' : ''}uniform sampler2D tC, tA, tB; uniform vec2 uPx; uniform float uAO, uBloom, uTime, uSpeed, uDay, uSat, uCon, uSharp, uFine;
${THREE.ShaderChunk.tonemapping_pars_fragment.replace(/#ifndef saturate[\s\S]*?#endif/, '#define saturate(a) clamp(a, 0.0, 1.0)')}
float ao(vec2 q){ return uAO > 0.0 ? mix(1.0, texture(tA, q).r, uAO) : 1.0; }
${lens ? `vec3 px(vec2 q){ vec4 b = texture(tF, q); float f = 0.0; for (int i = 0; i < 4; i++) f += smoothstep(0.3, 1.3, abs(coc(q + uDx * vec2(i < 2 ? -0.5 : 0.5, (i & 1) == 0 ? -0.5 : 0.5)))) * 0.25; // the depth knows whole pixels only: the mean of four keeps the edge of what is sharp smooth
  return mix(dec(texture(tC, q).rgb) * ao(q), b.rgb, max(f, b.a)); }` : 'vec3 px(vec2 q){ return dec(texture(tC, q).rgb) * ao(q); }'}
vec3 tm(vec2 q){ return ACESFilmicToneMapping(px(q)); }
vec3 srgb(vec3 c){ return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0031308)), vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c)); }
float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  vec2 c = v - 0.5; float r2 = dot(c, c); vec3 bl = texture(tB, v).rgb * uBloom;
  vec3 col; if (uFine > 1.02) { // more pixels drawn than shown: four of them make one, each brought to screen brightness first, so bright edges stay smooth
    vec2 k = uPx * 0.25; col = vec3(0.0); for (int i = 0; i < 4; i++) { vec2 q = v + k * vec2(i < 2 ? -1.0 : 1.0, (i & 1) == 0 ? -1.0 : 1.0); col += srgb(ACESFilmicToneMapping(px(q) + bl)); } col *= 0.25;
  } else col = srgb(ACESFilmicToneMapping(px(v) + bl));
  // sharpening within the local range: no halos, and it brings back what a smaller inner size takes away
  vec3 a = srgb(tm(v + vec2(uPx.x, 0.0))), b = srgb(tm(v - vec2(uPx.x, 0.0))), d = srgb(tm(v + vec2(0.0, uPx.y))), e = srgb(tm(v - vec2(0.0, uPx.y)));
  col = clamp(col + (col - (a + b + d + e) * 0.25) * uSharp, min(col, min(min(a, b), min(d, e))), max(col, max(max(a, b), max(d, e))));
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722)); // split toning, then saturation and contrast
  col *= mix(mix(vec3(0.985, 0.995, 1.02), vec3(0.97, 0.995, 1.035), uDay), mix(vec3(1.07, 1.0, 0.9), vec3(1.012, 1.0, 0.985), uDay), smoothstep(0.05, 0.75, l));
  l = dot(col, vec3(0.2126, 0.7152, 0.0722)); col = clamp(mix(vec3(l), col, uSat), 0.0, 1.0); vec3 sc = col * col * (3.0 - 2.0 * col); col = mix((col - 0.5) * uCon + 0.5, sc, 0.12);
  col *= 1.0 - 0.16 * smoothstep(0.08, 0.62, r2 * (1.0 + uSpeed * 0.25)); col += (h(gl_FragCoord.xy + fract(uTime * 7.31) * 113.0) - 0.5) * 0.014 * (1.0 - l * 0.6);
  o = vec4(clamp(col, 0.0, 1.0), 1.0);
}`;

export class Post {
  constructor(renderer, scene, camera, quality, day = false) {
    Object.assign(this, { r: renderer, scene, camera, quality, enabled: quality !== 'low', scale: 1, aoOn: quality === 'high' || quality === 'ultra', bloomOn: true }); if (!this.enabled) return;
    const H = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }, rt = (o = H) => new THREE.WebGLRenderTarget(4, 4, o);
    this.main = rt({ type: THREE.HalfFloatType, samples: 4, depthBuffer: true, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); if (this.aoOn) { this.main.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType); }
    if (this.aoOn) this.ao = [rt({ ...H, format: THREE.RGFormat, minFilter: THREE.LinearFilter }), rt({ ...H, format: THREE.RGFormat })]; this.mips = Array.from({ length: quality === 'mid' ? 4 : 5 }, () => rt());
    this.tri = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)).setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2))); this.tri.frustumCulled = false; this.sc = new THREE.Scene(); this.sc.add(this.tri); this.sc.matrixWorldAutoUpdate = false; this.oc = new THREE.Camera();
    this.mAO = pass(AO.replace(/TAPS/g, quality === 'ultra' ? '14' : '9'), { tD: u(null), uP: u(new THREE.Vector4()), uNF: u(new THREE.Vector2()), uPx: u(new THREE.Vector2()), uR: u(0.7) }); this.mBlur = pass(BLUR, { tA: u(null), uD: u(new THREE.Vector2()) });
    this.mDown = pass(DOWN, { tA: u(null), uPx: u(new THREE.Vector2()), uFirst: u(0) }); this.mUp = pass(UP, { tA: u(null), uPx: u(new THREE.Vector2()), uK: u(1) }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, transparent: true });
    this.mFin = pass(FINAL(), { tC: u(null), tA: u(null), tB: u(null), uPx: u(new THREE.Vector2()), uAO: u(0.85), uBloom: u(0.1), uTime: u(0), uSpeed: u(0), uDay: u(0), uSat: u(1.1), uCon: u(1.05), uSharp: u(0.22), uFine: u(1), toneMappingExposure: u(1), uGrS: SHARED.uGrS, uGrH: SHARED.uGrH, uGrL: SHARED.uGrL });
    this.fit(); this.setDay(day);
  }
  /** focus: distance to what is sharp (m), or 0 for no blur · hole: opening of the lens (m) · taps: samples of the blur disc */
  setLens(focus, hole = 0.05, taps = 64) {
    if (!this.enabled) return; if (!focus) { this.lens = null; return; } this.lens = { focus, hole }; this.taps ??= taps;
    if (!this.main.depthTexture) { const o = this.main; this.main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, depthBuffer: true, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }); this.main.depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType); o.dispose(); this.fit(); }
    if (!this.dof) { const H = { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }; this.dof = [new THREE.WebGLRenderTarget(4, 4, { ...H, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true }), new THREE.WebGLRenderTarget(4, 4, H), new THREE.WebGLRenderTarget(4, 4, H)]; const D = { tD: u(null), uNF: u(new THREE.Vector2()), uLens: u(new THREE.Vector3()) };
      this.mNear = pass(NEAR, { ...D, tC: u(null), tA: u(null), uPx: u(new THREE.Vector2()), uAO: u(0) }); this.mDisc = pass(DISC.replace(/TAPS/g, String(this.taps)), { tA: u(null), uPx: u(new THREE.Vector2()), uR: u(1), uLod: u(0) }); this.mSoft = pass(SOFTEN, { tA: u(null), uPx: u(new THREE.Vector2()) }); this.mFinL = pass(FINAL(true), { ...this.mFin.uniforms, ...D, tF: u(null), uDx: u(new THREE.Vector2()) }); this.fit(); }
  }
  /** w: the world that is shown, for what it draws before the picture itself */
  setDay(day, night, w) { this.world = w; if (!this.enabled) return; const q = this.mFin.uniforms; q.uDay.value = day || night ? 1 : 0; q.uSat.value = day ? 1.07 : night ? 1.1 : 1.03; q.uCon.value = day ? 1.09 : 1.06; this.bl = day ? 0.07 : w?.rain ? 0.24 : night ? 0.17 : 0.13; if (w?.rain) { q.uSat.value = 1.08; q.uCon.value = 1.1; } }
  // inner picture size as a share of the screen; the canvas itself never changes, so a switch is not visible
  fit() {
    const s = this.r.getDrawingBufferSize(new THREE.Vector2()), w = Math.max(2, Math.round(s.x * this.scale)), h = Math.max(2, Math.round(s.y * this.scale)), n = w * h > 5e6 ? 2 : 4; if (this.main.samples !== n) { this.main.dispose(); this.main.samples = n; } this.main.setSize(w, h); this.w = w; this.h = h; this.cw = s.x; this.ch = s.y;
    const big = Math.max(w, h), kA = Math.min(0.5, 1440 / big), kB = Math.min(0.5, 1200 / big); // blurs need no 4K
    if (this.ao) for (const t of this.ao) t.setSize(Math.ceil(w * kA), Math.ceil(h * kA)); let a = w * kB * 2, b = h * kB * 2; for (const t of this.mips) { a = Math.max(2, a / 2); b = Math.max(2, b / 2); t.setSize(Math.round(a), Math.round(b)); }
    if (this.dof) for (const t of this.dof) t.setSize(Math.ceil(w / 2), Math.ceil(h / 2));
  }
  setScale(k) { if (!this.enabled || Math.abs(k - this.scale) < 0.004) return; this.scale = k; this.fit(); }
  setPixelRatio() { if (this.enabled) this.fit(); }
  setAO(on) { this.aoOn = on && !!this.ao; }
  setSize() { if (this.enabled) this.fit(); }
  draw(mat, target, load) { const r = this.r; this.tri.material = mat; r.setRenderTarget(target); const a = r.autoClear; r.autoClear = false; r.render(this.sc, this.oc); r.autoClear = a; }
  render(dt, t, speed = 0) {
    const r = this.r, S = this.scene, au = S.matrixWorldAutoUpdate; if (this.world?.mirror) { this.world.mirror.draw(r, S, this.camera); S.matrixWorldAutoUpdate = false; } // everything is where it belongs already
    if (!this.enabled) { r.setRenderTarget(null); r.render(S, this.camera); S.matrixWorldAutoUpdate = au; return; }
    const c = this.camera, sm = r.shadowMap.autoUpdate; r.setRenderTarget(this.main); r.clear(); SHARED.uEnc.value = 1; r.render(this.scene, c); SHARED.uEnc.value = 0; S.matrixWorldAutoUpdate = au; r.shadowMap.autoUpdate = false; const f = this.mFin.uniforms;
    if (this.aoOn) {
      const q = this.mAO.uniforms, e = c.projectionMatrix.elements, [A, B] = this.ao; q.tD.value = this.main.depthTexture; q.uP.value.set(1 / e[0], 1 / e[5], 0, 0); q.uNF.value.set(c.near, c.far); q.uPx.value.set(1 / A.width, 1 / A.height); this.draw(this.mAO, A);
      const d = this.mBlur.uniforms; d.tA.value = A.texture; d.uD.value.set(1 / A.width, 0); this.draw(this.mBlur, B); d.tA.value = B.texture; d.uD.value.set(0, 1 / A.height); this.draw(this.mBlur, A); f.tA.value = A.texture; f.uAO.value = 0.9;
    } else { f.uAO.value = 0; f.tA.value = null; }
    const m = this.mips, D = this.mDown.uniforms, U = this.mUp.uniforms; let src = this.main;
    for (let i = 0; i < m.length; i++) { D.tA.value = src.texture; D.uPx.value.set(0.5 / m[i].width, 0.5 / m[i].height); D.uFirst.value = i ? 0 : 1.15 / r.toneMappingExposure; this.draw(this.mDown, m[i]); src = m[i]; }
    for (let i = m.length - 1; i > 0; i--) { U.tA.value = m[i].texture; U.uPx.value.set(1 / m[i].width, 1 / m[i].height); this.draw(this.mUp, m[i - 1]); }
    f.tC.value = this.main.texture; f.tB.value = m[0].texture; f.uBloom.value = this.bl; f.uPx.value.set(1 / Math.min(this.w, this.cw), 1 / Math.min(this.h, this.ch)); f.uFine.value = this.scale; f.uTime.value = t % 100; f.uSpeed.value = speed; f.uSharp.value = 0.24 + Math.max(0, 1 - this.scale) * 0.5; f.toneMappingExposure.value = r.toneMappingExposure;
    if (this.lens) { // blur disc in pixels of the half-size picture, from the opening of the lens, its angle and the distance
      const [A, B, C] = this.dof, L = this.lens, R = 0.25 * L.hole * A.height / (L.focus * Math.tan(c.getEffectiveFOV() * Math.PI / 360)), top = Math.min(R * 1.6, A.height * 0.03), n = this.mNear.uniforms, d = this.mDisc.uniforms, s = this.mSoft.uniforms; n.tD.value = this.main.depthTexture; n.uNF.value.set(c.near, c.far); n.uLens.value.set(L.focus, R, top);
      n.tC.value = this.main.texture; n.tA.value = f.tA.value; n.uAO.value = f.uAO.value; n.uPx.value.set(1 / this.w, 1 / this.h); this.draw(this.mNear, A); d.tA.value = A.texture; d.uPx.value.set(1 / A.width, 1 / A.height); d.uR.value = top; d.uLod.value = Math.max(0, Math.log2(top * 1.77 / Math.sqrt(this.taps)) - 0.4); this.draw(this.mDisc, B); s.tA.value = B.texture; s.uPx.value.set(1 / A.width, 1 / A.height); this.draw(this.mSoft, C); this.mFinL.uniforms.tF.value = C.texture; this.mFinL.uniforms.uDx.value.set(1 / this.w, 1 / this.h); this.draw(this.mFinL, null);
    } else this.draw(this.mFin, null);
    r.shadowMap.autoUpdate = sm;
  }
  dispose() { if (this.enabled) { this.main.dispose(); this.ao?.forEach((t) => t.dispose()); this.mips.forEach((t) => t.dispose()); this.dof?.forEach((t) => t.dispose()); } }
}
