// Single blades of grass around the camera. The card places them itself: a grid of cells moves with the camera, height and
// density come from one texture of the place, the colour from the ground photo right below each blade.
import * as THREE from 'three';
import { scan, mask } from './tex.js';
import { GROUND, DRY } from './terrain.js';

const SETS = { mid: [[0.3, 27, 10, 2], [0.8, 38, 9, 1]], high: [[0.25, 40, 15, 2], [0.7, 46, 17, 1]], ultra: [[0.22, 52, 17, 3], [0.65, 58, 18, 1]] }; // cell size, cells each way, blades per cell, sections
function cells(S, n, blades, sec) {
  const g = new THREE.InstancedBufferGeometry(), p = [], ix = []; for (let b = 0; b < blades; b++) { const o = p.length / 3; for (let i = 0; i < sec; i++) p.push(-1, i / sec, b, 1, i / sec, b); p.push(0, 1, b); for (let i = 0; i < sec - 1; i++) { const k = o + i * 2; ix.push(k, k + 1, k + 2, k + 2, k + 1, k + 3); } ix.push(o + sec * 2 - 2, o + sec * 2 - 1, o + sec * 2); }
  const c = []; for (let j = -n; j < n; j++) for (let i = -n; i < n; i++) if (Math.hypot(i + 0.5, j + 0.5) < n) c.push(i, j);
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(new Float32Array(p.length), 3)); const at = new THREE.InstancedBufferAttribute(new Float32Array(c), 2); at.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aC', at); g.setIndex(ix); g.instanceCount = c.length / 2; g.userData.all = c; return g;
}
/** o: { kind, x0, z0, x1, z1, res, at(x, z) -> [height, density 0..1], len, ground: [set, scale, tint] } */
export function meadow(group, time, Q, o) {
  const S = SETS[Q]; if (!S) return () => {}; const W = Math.ceil((o.x1 - o.x0) / o.res) + 1, H = Math.ceil((o.z1 - o.z0) / o.res) + 1, d = new Float32Array(W * H * 2); for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const [y, w] = o.at(o.x0 + i * o.res, o.z0 + j * o.res), k = (j * W + i) * 2; d[k] = y; d[k + 1] = w; }
  const tx = new THREE.DataTexture(d, W, H, THREE.RGFormat, THREE.FloatType); tx.needsUpdate = true; const G = o.ground ? { a: o.ground, b: o.ground, mixB: 0.5 } : GROUND[o.kind], A = scan(G.a[0]).map, B = scan(G.b[0]).map, uCam = { value: new THREE.Vector3() }, uDir = { value: new THREE.Vector2(0, 1) }, v3 = (c) => `vec3(${c.map((v) => v.toFixed(3)).join(',')})`;
  const rings = []; S.forEach(([size, n, blades, sec], ring) => {
    const m = new THREE.MeshStandardMaterial({ roughness: 0.75, side: THREE.DoubleSide }), R = size * n; m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, { tH: { value: tx }, tMask: { value: mask() }, tGA: { value: A }, tGB: { value: B }, uTime: time, uCam, uDir });
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
precision highp sampler2D; uniform sampler2D tH, tMask, tGA, tGB; uniform float uTime; uniform vec3 uCam; uniform vec2 uDir; attribute vec2 aC; varying vec3 vGC; vec3 gP;
vec3 h33(vec3 p){ p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }`)
        .replace('#include <beginnormal_vertex>', `
vec2 cell = floor(uCam.xz / ${size.toFixed(3)}) + aC; vec3 r1 = h33(vec3(cell + 4096.0, position.z * 7.0 + ${ring * 31 + 1}.0)), r2 = h33(vec3(cell.yx + 2048.0, position.z * 3.0 + ${ring * 17 + 5}.0)); vec2 w = (cell + r1.xy) * ${size.toFixed(3)}; vec3 objectNormal = vec3(0.0, 1.0, 0.0); gP = vec3(0.0, -9999.0, 0.0); vGC = vec3(0.0);
vec2 q = (w - vec2(${o.x0.toFixed(3)}, ${o.z0.toFixed(3)})) * ${(1 / o.res).toFixed(5)}, to = w - uCam.xz; float dist = length(to), far = 1.0 - smoothstep(${(R * 0.45).toFixed(2)}, ${(R * 0.98).toFixed(2)}, dist);
if (q.x > 0.0 && q.y > 0.0 && q.x < ${(W - 1).toFixed(1)} && q.y < ${(H - 1).toFixed(1)} && dot(to, uDir) > -1.2 && r1.z < far) {
  ivec2 i = ivec2(q); vec2 f = fract(q), a = texelFetch(tH, i, 0).rg, b = texelFetch(tH, i + ivec2(1, 0), 0).rg, c = texelFetch(tH, i + ivec2(0, 1), 0).rg, e = texelFetch(tH, i + ivec2(1, 1), 0).rg, h = mix(mix(a, b, f.x), mix(c, e, f.x), f.y);
  vec4 k1 = textureLod(tMask, w * 0.037, 0.0), k2 = textureLod(tMask, w.yx * 0.0091 + 0.4, 0.0), k3 = textureLod(tMask, w * 0.31, 0.0); float dens = h.y * smoothstep(0.12, 0.5, k3.g * 0.55 + k1.b * 0.65 + (h.y - 0.6) * 0.5);
  if (r2.z < dens) {
    vec3 N = normalize(vec3(a.x - b.x + c.x - e.x, ${(o.res * 2).toFixed(3)}, a.x - c.x + b.x - e.x)); float t = position.y, g = smoothstep(0.9, 2.2, distance(vec3(w.x, h.x, w.y), uCam)) * min(1.0, (far - r1.z) * 5.0) * min(1.0, (dens - r2.z) * 4.0 + 0.3), tall = smoothstep(0.35, 0.8, k1.g), L = ${(o.len ?? 0.15).toFixed(3)} * (0.45 + 0.8 * r2.x + 0.75 * tall * r2.y) * g * ${ring ? '1.1' : '1.0'};
    float an = r1.z * 57.0 + r2.x * 6.28; vec2 s = vec2(cos(an), sin(an)), le = vec2(-s.y, s.x) * (0.25 + 0.75 * r2.y); vec2 wind = vec2(sin(uTime * 1.7 + w.x * 0.35 + w.y * 0.2) + 0.45 * sin(uTime * 4.3 + w.x * 1.7 + r1.x * 3.0), cos(uTime * 1.3 + w.y * 0.4)) * 0.11;
    float wd = max(${ring ? '0.017' : '0.0062'} * (0.7 + 0.6 * r2.y), dist * 0.0015); gP = vec3(w.x, h.x - 0.012, w.y) + vec3(s.x, 0.0, s.y) * position.x * wd * (1.0 - t * t * 0.8); vec2 of = (le * 0.62 + wind) * L * t * t; gP += vec3(of.x, L * t * (1.0 - 0.22 * t * r2.y), of.y);
    objectNormal = normalize(N + vec3(le.x, 0.0, le.y) * 0.42 * t + vec3(s.x, 0.0, s.y) * position.x * 0.3);
    float mb = smoothstep(${(G.mixB - 0.13).toFixed(2)}, ${(G.mixB + 0.13).toFixed(2)}, k2.b * 0.6 + k1.g * 0.4); vec3 ga = textureLod(tGA, w * ${G.a[1].toFixed(3)}, 5.0).rgb * ${v3(G.a[2])}, gb = textureLod(tGB, w.yx * ${G.b[1].toFixed(3)}, 5.0).rgb * ${v3(G.b[2])}, gc = mix(ga, gb, mb);
    ${DRY('gc')} gc *= mix(0.78, 1.14, k2.b) * mix(0.9, 1.08, k1.g); float dead = step(0.86, r1.x); gc = mix(gc, dot(gc, vec3(0.333)) * vec3(1.75, 1.4, 0.8), dead * 0.8); vGC = gc * mix(0.42, 1.55, t) * (0.72 + 0.56 * r2.x);
  }
}`).replace('#include <begin_vertex>', 'vec3 transformed = gP;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGC;').replace('#include <map_fragment>', 'diffuseColor.rgb = vGC;')
        .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal *= faceDirection; nonPerturbedNormal = normal;')
        .replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>
#if NUM_DIR_LIGHTS > 0
 { float back = pow(saturate(dot(-directionalLights[0].direction, geometryViewDir) * 0.5 + 0.5), 3.0); reflectedLight.directDiffuse += diffuseColor.rgb * vec3(1.1, 1.05, 0.4) * directLight.color * RECIPROCAL_PI * (0.12 + 0.55 * back); }
#endif`);
    }; const key = `mead${ring}${Q}${o.kind}${o.x0}${o.z0}${W}`; m.customProgramCacheKey = () => key;
    const me = new THREE.Mesh(cells(size, n, blades, sec), m); me.frustumCulled = false; me.receiveShadow = true; me.userData.keep = me.userData.noAO = true; me.userData.own = [tx]; rings.push(me.geometry); me.renderOrder = 1; group.add(me);
  });
  // only the cells in front of the camera are handed to the card: a wedge as wide as the picture, and a small round piece below the camera
  const v = new THREE.Vector3(), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(); let fx = 0, fz = 0, wide = 0;
  const wedge = (x, z, w) => { // direction, cosine of half the opening
    fx = x; fz = z; wide = w; for (const g of rings) { const all = g.userData.all, o = g.attributes.aC, a = o.array; let n = 0; for (let i = 0; i < all.length; i += 2) { const p = all[i] + 0.5, q = all[i + 1] + 0.5, d = p * p + q * q, e = p * x + q * z; if (d < 64 || (e > 0 ? w < 0 || e * e > w * w * d : w < 0 && e * e < w * w * d)) { a[n++] = all[i]; a[n++] = all[i + 1]; } } g.instanceCount = n / 2; o.clearUpdateRanges(); o.addUpdateRange(0, n); o.needsUpdate = true; } };
  return (c, cam) => {
    uCam.value.copy(c); if (!cam?.isCamera) return; cam.updateMatrixWorld(); cam.matrixWorld.extractBasis(X, Y, Z); const l = Math.hypot(Z.x, Z.z); if (l < 0.35) { uDir.value.set(0, 0); if (wide > -1) wedge(0, 1, -1); return; }
    const x = -Z.x / l, z = -Z.z / l, h = Math.tan(cam.fov * Math.PI / 360), k = h * cam.aspect; uDir.value.set(x, z);
    let w = 1; for (const s of [-1, 1]) for (const t of [-1, 1]) { v.set(-Z.x + X.x * k * s + Y.x * h * t, 0, -Z.z + X.z * k * s + Y.z * h * t); const n = v.length(); w = Math.min(w, n > 1e-4 ? (v.x * x + v.z * z) / n : -1); } // the four corners of the picture, seen from above
    w = w <= 0.05 ? -1 : Math.cos(Math.min(3.14, Math.acos(w) + 0.24)); if (x * fx + z * fz < 0.9976 || Math.abs(w - wide) > 0.04) wedge(x, z, w);
  };
}
