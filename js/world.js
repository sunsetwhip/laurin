// Themed surroundings per map: harbour, beach, city, green park, wooden hall, hangar.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as P from './park.js';
import { LOOKS } from './looks.js';
import { rng, fbm, ridged, clamp, smoothstep } from './noise.js';
import { signTex } from './textures.js';
import { mergeGeos } from './build.js';
import { triMaterial, scanMaterial } from './mats.js';
import { boardMaterial } from './boards.js';
import { image, mask } from './tex.js';
import { U } from './gfx.js';
import { DAY, RAIN, SUN_DIR } from './env.js';
import { buildTrail } from './worldtrail.js';
import { buildDirt } from './dirt.js';
import { buildCity, buildHall, buildProps } from './env.js';
import { cars, seen } from './cars.js';
import { downtown, sport } from './rain.js';
import { quayside } from './quay.js';
import { trees, bushes, grass, palms, resetPlants, boughs } from './plants.js';
import { Sheet, paint } from './marks.js';
import { lane } from './lane.js';
import { lin } from './surf.js';
import { dress, along } from './event.js';
import { street, grove } from './street.js';
import { Signs } from './signs.js';
import { POOLS } from './pool.js';
import { rims, bed, BED } from './rims.js';
import { PLACES } from './places.js';
import { PLACES2 } from './places2.js';

export const shadowed = (m) => { m.castShadow = true; m.receiveShadow = true; return m; };
export const B = () => { const b = P.BOUNDS, m = 4; return { X0: b.x0 - m, X1: b.x1 + m, Z0: b.z0 - m, Z1: b.z1 + m }; };
export const land = (n, scale, color = 0xffffff, o = {}) => triMaterial(n, { scale, color, kind: 'plain', ...o });
// a level sheet of ground or water, cut finer the closer it lies to the park: the depth of one triangle over kilometres is too coarse right in front of the camera
const NEAR = [6, 18, 45, 110, 280, 800, 2000];
function sheet(x0, x1, z0, z1, y) {
  const { X0, X1, Z0, Z1 } = B(), cuts = (a, b, lo, hi) => { const l = [a, b], n = Math.max(1, Math.ceil((hi - lo) / 24)); for (let i = 0; i <= n; i++) l.push(lo + (hi - lo) * i / n); for (const d of NEAR) l.push(lo - d, hi + d); return [...new Set(l.filter((v) => v >= a && v <= b))].sort((p, q) => p - q); };
  const xs = cuts(x0, x1, X0, X1), zs = cuts(z0, z1, Z0, Z1), g = new THREE.PlaneGeometry(1, 1, xs.length - 1, zs.length - 1).rotateX(-Math.PI / 2), p = g.attributes.position, u = g.attributes.uv, w = xs.length;
  for (let i = 0; i < p.count; i++) { const x = xs[i % w], z = zs[Math.floor(i / w)]; p.setXYZ(i, x, y, z); u.setXY(i, (x - x0) / (x1 - x0), 1 - (z - z0) / (z1 - z0)); } g.computeBoundingSphere(); return g;
}
export function plane(scene, x0, x1, z0, z1, m, y = 0) {
  const g = sheet(x0, x1, z0, z1, y);
  const me = new THREE.Mesh(g, m); me.receiveShadow = true; scene.add(me); return me;
}
// ground outside the park only (the park mesh has the bowl holes), as 4 pieces around it
export function around(scene, ox0, ox1, oz0, oz1, m, y = -0.02, thick = 0) {
  const { X0, X1, Z0, Z1 } = B(); if (!thick) Object.assign(m, { polygonOffset: true, polygonOffsetFactor: 0.5, polygonOffsetUnits: 24 }); // paths and planks a hand above it win at any distance
  const parts = [[ox0, X0, oz0, oz1], [X1, ox1, oz0, oz1], [X0, X1, oz0, Z0], [X0, X1, Z1, oz1]];
  for (const [a, b, c, d] of parts) {
    if (b - a < 0.01 || d - c < 0.01) continue;
    if (thick) { const me = new THREE.Mesh(new THREE.BoxGeometry(b - a, thick, d - c), m); me.position.set((a + b) / 2, y - thick / 2, (c + d) / 2); me.receiveShadow = true; scene.add(me); }
    else plane(scene, a, b, c, d, m, y);
  }
}
// one tile of wind waves, a sum of sines that repeat: slopes in r and g, their squares in b, height in a
let WAVE = null;
function waves(N = 256) {
  if (WAVE) return WAVE; const R = rng(77), M = 64, S = 3, d = new Uint8Array(N * N * 4), sx = new Float32Array(N * N), sy = new Float32Array(N * N), h = new Float32Array(N * N), sn = new Float32Array(N), cs = new Float32Array(N); for (let i = 0; i < N; i++) { sn[i] = Math.sin(i / N * Math.PI * 2); cs[i] = Math.cos(i / N * Math.PI * 2); }
  for (let i = 0; i < M; i++) { const q = 3 * Math.pow(12, i / (M - 1)), a = (R() + R() + R() - 1.5) * 1.15, m = Math.round(q * Math.cos(a)), n = Math.round(q * Math.sin(a)), l = Math.hypot(m, n) || 1, k = Math.floor(R() * N), A = 1.35 / Math.sqrt(M); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const j = (((m * x + n * y + k) % N) + N) % N, c = cs[j] * A, o = y * N + x; sx[o] += c * m / l; sy[o] += c * n / l; h[o] += sn[j] * A * 6 / l; } }
  for (let i = 0; i < N * N; i++) { const f = Math.exp(0.35 * h[i]) * 0.92, x = clamp(sx[i] * f, -S, S), y = clamp(sy[i] * f, -S, S); d[i * 4] = (x / S * 0.5 + 0.5) * 255; d[i * 4 + 1] = (y / S * 0.5 + 0.5) * 255; d[i * 4 + 2] = Math.min(255, (x * x + y * y) / (S * S) * 255); d[i * 4 + 3] = clamp(0.5 + h[i] * 0.18, 0, 1) * 255; } // steeper at the crests
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; t.userData.shared = true; return (WAVE = t);
}
// water only where there is sea (rects in world space): it must never run underneath the bowls. The wave tile is laid in ever
// larger sizes towards the horizon, so it never gets finer than a pixel; what is too small to see makes the water duller instead.
// Foam lines roll towards a beach at x = shore
export function sea(scene, y, color, rects, time, shore = null) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.05 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = time; sh.uniforms.tMask = { value: mask() }; sh.uniforms.tWave = { value: waves() }; sh.uniforms.uShore = { value: shore ?? 1e6 };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTW;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vTW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vTW; uniform float uTime, uShore; uniform sampler2D tMask, tWave; float gFoam, gVar;
      void wave(vec2 p, float T, vec2 d, float a, inout vec2 S, inout float V, inout float H) { vec4 k = texture2D(tWave, vec2(dot(p, d), dot(p, vec2(-d.y, d.x))) / T - vec2(uTime * 0.5 / sqrt(T), 0.0)); vec2 s = (k.rg * 2.0 - 1.0) * 3.0; S += a * (s.x * d + s.y * vec2(-d.y, d.x)); V += a * a * max(0.0, k.b * 9.0 - dot(s, s)); H += (k.a - 0.5) * a; }`)
      .replace('#include <map_fragment>', `vec2 wS = vec2(0.0); float wH = 0.0, wpx = max(length(dFdx(vTW.xz)), length(dFdy(vTW.xz))); gVar = 0.0;
      { float L = log2(max(1.0, wpx * 1.6)), i = floor(L), f = L - i, T = 7.0 * exp2(i), k0 = (1.0 - f) * 0.105, k1 = f * 0.105; wave(vTW.xz, T, vec2(0.8, 0.6), k0, wS, gVar, wH); wave(vTW.xz, T * 2.0, vec2(0.8, 0.6), k1, wS, gVar, wH); wave(vTW.xz, T * 2.7, vec2(0.98, 0.199), k0, wS, gVar, wH); wave(vTW.xz, T * 5.4, vec2(0.98, 0.199), k1, wS, gVar, wH); gVar += 0.022 * smoothstep(0.0, 4.0, L); }
      float dSh = uShore - vTW.x; gFoam = 0.0;
      if (uShore < 1e5) { float w = texture2D(tMask, vec2(vTW.z * 0.013, uTime * 0.01)).b; float ph = dSh * 0.11 + uTime * 0.16 + w * 1.6; float cr = pow(max(0.0, 1.0 - abs(fract(ph) - 0.5) * 2.4), 5.0) * (1.0 - smoothstep(2.0, 60.0, dSh)); float n = texture2D(tMask, vTW.xz * 0.16 + uTime * 0.01).r * 0.6 + texture2D(tMask, vTW.zx * 0.53).g * 0.4;
        gFoam = clamp(cr * 1.7 - n * 0.55, 0.0, 1.0) + smoothstep(3.2 + w * 3.0, 0.4, dSh) * smoothstep(0.35, 0.7, n + 0.18); gFoam = clamp(gFoam, 0.0, 1.0); diffuseColor.rgb = mix(vec3(0.16, 0.42, 0.42), diffuseColor.rgb, smoothstep(2.0, 90.0, dSh)); }
      { float n = texture2D(tMask, vTW.xz * 0.11 + uTime * 0.006).r, wd2 = texture2D(tMask, vTW.xz * 0.0031 + uTime * 0.0004).b; gFoam = max(gFoam, smoothstep(0.045, 0.1, wH) * smoothstep(0.5, 0.75, n) * 0.55 * smoothstep(3.0, 0.3, wpx)); gVar *= 0.55 + wd2 * 0.9; diffuseColor.rgb *= 0.8 + wd2 * 0.4 + wH * 1.6; }
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.85), gFoam);`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(clamp(sqrt(1.3 * sqrt(gVar)), 0.06, 0.5), 0.8, gFoam);')
      .replace('#include <normal_fragment_maps>', `{ vec3 e = normalize(cameraPosition - vTW); float hl = length(e.xz) + 1e-4, sg = sqrt(gVar + 0.012); vec2 w = -wS * (1.0 - 0.7 * gFoam) + e.xz / hl * sg * exp(-e.y / hl / (1.3 * sg)); normal = normalize((viewMatrix * vec4(normalize(vec3(w.x, 1.0, w.y)), 0.0)).xyz); }`); // at a flat angle mostly the wave sides that face the viewer are seen
  };
  m.customProgramCacheKey = () => 'sea2';
  for (const [x0, x1, z0, z1] of rects) { const g = sheet(x0, x1, z0, z1, y); const w = new THREE.Mesh(g, m); w.receiveShadow = true; scene.add(w); }
}
export function hills(scene, x, z, rot = 0, color = 0x8d8a5e, scale = 1) {
  const g = new THREE.PlaneGeometry(5000, 1600, 120, 40); g.rotateX(-Math.PI / 2);
  const hp = g.attributes.position;
  for (let i = 0; i < hp.count; i++) {
    const px = hp.getX(i), pz = hp.getZ(i), t = (pz + 800) / 1600;
    hp.setY(i, Math.max(0, ridged(px * 0.0012, pz * 0.0015, 5) * 380 * scale * Math.pow(t, 0.8) - 40 + fbm(px * 0.004, pz * 0.004, 3) * 40));
  }
  g.computeVertexNormals(); g.rotateY(rot); g.translate(x, -2, z);
  scene.add(new THREE.Mesh(g, triMaterial('grass', { scale: 0.02, color, normal: 1.4 })));
}
export function palmRow(list, x0, x1, z0, z1, step, R) {
  if (Math.abs(x1 - x0) > Math.abs(z1 - z0)) { for (let x = x0; x < x1; x += step + R() * step * 0.4) list.push([x, z0 + (R() - 0.5) * 2, 0]); }
  else { for (let z = z0; z < z1; z += step + R() * step * 0.4) list.push([x0 + (R() - 0.5) * 2, z, 0]); }
}
const inner = () => (P.MAP.palms || []).map((p) => [p[0], p[1], 0]);

// ---------------------------------------------------------------- props
export function umbrellas(scene, spots, R) {
  const cols = [0xff5a1f, 0x2ec4b6, 0xffd23f, 0xff6fa8, 0xf6f2ea, 0x3a86ff];
  const poles = [], tops = cols.map(() => []), towels = cols.map(() => []);
  for (const [x, z] of spots) {
    const p = new THREE.CylinderGeometry(0.04, 0.04, 2.4, 6); p.translate(x, 1.2, z); poles.push(p);
    const c = Math.floor(R() * cols.length);
    const t = new THREE.ConeGeometry(1.4, 0.5, 12, 1, true); t.translate(x, 2.35, z); tops[c].push(t);
    const tw = new THREE.BoxGeometry(0.9, 0.02, 1.8); tw.rotateY(R() * 3); tw.translate(x + 1.2, 0.01, z + 0.5); towels[(c + 2) % cols.length].push(tw);
  }
  scene.add(shadowed(new THREE.Mesh(mergeGeos(poles), new THREE.MeshStandardMaterial({ color: 0xdddddd }))));
  cols.forEach((c, i) => {
    if (tops[i].length) scene.add(shadowed(new THREE.Mesh(mergeGeos(tops[i]), new THREE.MeshStandardMaterial({ color: c, side: THREE.DoubleSide, roughness: 0.8 }))));
    if (towels[i].length) scene.add(new THREE.Mesh(mergeGeos(towels[i]), new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 })));
  });
}
function lifeguard(scene, x, z) {
  const g = new THREE.Group();
  const wood = new THREE.MeshStandardMaterial({ color: 0xe9e2d0, roughness: 0.8 }), red = new THREE.MeshStandardMaterial({ color: 0xe23b2e, roughness: 0.6 });
  for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 2.6, 6), wood); l.position.set(dx, 1.3, dz); g.add(l); }
  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.15, 2.8), wood); deck.position.y = 2.6; g.add(deck);
  const hut = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.7, 2.2), new THREE.MeshStandardMaterial({ color: 0x7cc6fe, roughness: 0.6 })); hut.position.y = 3.5; g.add(hut);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.2, 2.6), red); roof.position.y = 4.45; g.add(roof);
  const ramp = new THREE.Mesh(new THREE.BoxGeometry(1, 0.08, 4), wood); ramp.position.set(0, 1.3, 3); ramp.rotation.x = 0.6; g.add(ramp);
  g.position.set(x, 0, z); g.rotation.y = Math.PI / 2;
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  scene.add(g);
}
// a container yard: long sides towards the park, blocks with lanes between them, the same few liveries again and again
export function containers(scene, x0, x1, z0, z1, R) {
  const cols = [0x8a5a4a, 0x55697a, 0x8d9498, 0x6d7f86, 0x9ba1a3, 0xb9bbb8, 0x4d5c6b, 0x7c8f94], lists = cols.map(() => []), post = [], S = new Sheet(), ink = [0xf0efe9, 0xf0efe9, 0xf0efe9, 0xf0efe9, 0x1c2026, 0x22314a, 0xf0c64a, 0xf0efe9].map((h) => lin(h)), bx = (w, h, d, x, y, z) => post.push(new THREE.BoxGeometry(w, h, d).translate(x, y, z)), face = (h, d, x, y, z) => post.push(new THREE.PlaneGeometry(d, h).rotateY(-Math.PI / 2).translate(x - 1.25, y, z));
  for (let row = 0, x = x0; x < x1 - 3; row++) {
    let c = Math.floor(R() * 8); for (let z = z0; z < z1 - 6; z += 6.45) {
      if (R() < 0.1) continue; const h = row < 2 ? 1 + Math.floor(R() * 2.6) : 2 + Math.floor(R() * 3), cx = x + 1.22 + (R() - 0.5) * 0.1;
      for (let k = 0; k < h; k++) {
        if (R() < 0.62) c = Math.floor(R() * 8); const y = 1.3 + k * 2.6, cz = z + 3.05; lists[c].push(new THREE.BoxGeometry(2.4, 2.5, 6.0).translate(cx, y, cz));
        if (row) { for (const sz of [-3, 3]) face(2.58, 0.2, cx, y, cz + sz); for (const sy of [-1.24, 1.24]) face(0.13, 6.1, cx, y + sy, cz); } // only the first row shows more than its long side
        else { for (const sx of [-1.19, 1.19]) for (const sz of [-3, 3]) bx(0.12, 2.58, 0.2, cx + sx, y, cz + sz); for (const sy of [-1.24, 1.24]) bx(0.12, 0.13, 6.1, cx - 1.19, y + sy, cz);
          for (const sz of [-1, 1]) { for (const sy of [-1.24, 1.24]) bx(2.4, 0.13, 0.1, cx, y + sy, cz + sz * 3.02); for (const q of [-0.85, -0.3, 0.3, 0.85]) bx(0.045, 2.3, 0.045, cx + q, y, cz + sz * 3.04); } }
        if (R() < (row < 3 ? 0.55 : 0.2)) S.add(Math.floor(R() * 8), 1.9, ink[c], 1, 1, (a, b) => [new THREE.Vector3(cx - 1.235, y + b, cz + a), new THREE.Vector3(-1, 0, 0)]);
      }
    }
    x += row % 3 === 2 ? 15 : 2.8;
  }
  // sheet steel with ribs, faded paint and rust; frames in a darker tone
  cols.forEach((col, i) => { if (lists[i].length) scene.add(shadowed(new THREE.Mesh(mergeGeos(lists[i]), triMaterial('metal', { scale: 0.35, color: new THREE.Color(col).multiplyScalar(2.1).getHex(), roughness: 2.0, kind: 'corr', panel: 0.28 })))); });
  if (post.length) { const pm = new THREE.Mesh(mergeGeos(post), new THREE.MeshStandardMaterial({ color: 0x4c4b4a, roughness: 0.7, metalness: 0.2 })); pm.receiveShadow = true; scene.add(pm); }
  if (S.count) { const m = new THREE.Mesh(S.build(), paint()); m.receiveShadow = true; m.renderOrder = 1; m.userData.noAO = true; scene.add(m); }
}
// harbour gantry: braced legs on bogies, a lattice boom held by stays from the apex, machine house, cab, trolley with a load
export function crane(scene, x, z, rot, color = 0xf4a259) {
  const steel = [], pale = [], dark = [], A = new THREE.Vector3(), B = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), M = new THREE.Matrix4();
  const beam = (l, a, b, w, d = w) => { A.set(...a); B.set(...b); const L = A.distanceTo(B), g = new THREE.BoxGeometry(w, d, L), k = Math.abs(B.y - A.y) / L > 0.99 ? new THREE.Vector3(1, 0, 0) : up; M.lookAt(A, B, k).setPosition(A.add(B).multiplyScalar(0.5)); l.push(g.applyMatrix4(M)); };
  const bx = (l, w, h, d, px, py, pz) => l.push(new THREE.BoxGeometry(w, h, d).translate(px, py, pz)), H = 27, X = 5.5, Z = 6;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { beam(steel, [sx * X, 1.6, sz * Z], [sx * X * 0.9, H, sz * Z * 0.9], 0.9, 0.7); bx(dark, 1.5, 0.9, 3.4, sx * X, 0.5, sz * Z); for (const q of [-1.1, -0.4, 0.4, 1.1]) dark.push(new THREE.CylinderGeometry(0.34, 0.34, 0.3, 14).rotateZ(Math.PI / 2).translate(sx * X, 0.34, sz * Z + q)); }
  for (const sz of [-1, 1]) { beam(steel, [-X, 9, sz * Z * 0.97], [X, 9, sz * Z * 0.97], 0.8, 0.9); beam(steel, [-X * 0.92, H, sz * Z * 0.9], [X * 0.92, H, sz * Z * 0.9], 0.8, 1); beam(steel, [-X, 9.4, sz * Z * 0.97], [X * 0.92, H - 0.5, sz * Z * 0.9], 0.34); }
  for (const sx of [-1, 1]) { beam(steel, [sx * X, 1.8, -Z], [sx * X, 1.8, Z], 0.7, 0.9); beam(steel, [sx * X * 0.97, 9, -Z], [sx * X * 0.97, 9, Z], 0.5, 0.6); beam(steel, [sx * X * 0.97, 9, -Z], [sx * X * 0.93, 18, Z * 0.95], 0.3); beam(steel, [sx * X * 0.93, 18, Z * 0.95], [sx * X * 0.9, H, -Z * 0.9], 0.3); beam(steel, [sx * X * 0.93, 18, -Z * 0.95], [sx * X * 0.93, 18, Z * 0.95], 0.4); }
  const z0 = -16, z1 = 34, y0 = H + 0.9, y1 = H + 2.7; // twin girders with lattice sides
  for (const sx of [-1.7, 1.7]) { beam(steel, [sx, y0, z0], [sx, y0, z1], 0.42, 0.5); beam(steel, [sx, y1, z0], [sx, y1, z1], 0.3); for (let q = z0, i = 0; q < z1 - 0.1; q += 2.5, i++) { beam(steel, [sx, i & 1 ? y1 : y0, q], [sx, i & 1 ? y0 : y1, q + 2.5], 0.16); beam(steel, [sx, y0, q], [sx, y1, q], 0.14); if (sx > 0) { beam(steel, [-sx, y1, q], [sx, y1, q], 0.14); } } }
  const ay = H + 15; for (const sx of [-1.7, 1.7]) { beam(steel, [sx * 1.8, H, -4.6], [sx * 0.4, ay, 0.5], 0.5); beam(steel, [sx * 1.8, H, 5], [sx * 0.4, ay, 0.5], 0.5); beam(steel, [sx * 1.4, H + 6, -2.8], [sx * 1.4, H + 6, 3.3], 0.28); for (const [q, r] of [[31, 0.075], [18, 0.075], [-14.5, 0.075]]) beam(dark, [sx * 0.4, ay, 0.5], [sx, y1, q], r); } bx(steel, 2.2, 0.6, 0.8, 0, ay, 0.5);
  bx(pale, 4.6, 3.1, 7, 0, y1 + 1.7, -10.5); bx(dark, 4.9, 0.18, 7.3, 0, y1 + 3.3, -10.5); for (const q of [-12.6, -10.5, -8.4]) for (const sx of [-1, 1]) bx(dark, 0.05, 1, 1.3, sx * 2.31, y1 + 1.9, q);
  const tz = 15; bx(dark, 4.2, 0.7, 2.6, 0, y0 + 0.4, tz); bx(pale, 1.7, 2.1, 2.1, 2.4, y0 - 1.6, tz - 2.2); bx(dark, 1.74, 1, 2.14, 2.4, y0 - 1.5, tz - 2.2); for (const [a, b] of [[-1, -0.9], [1, -0.9], [-1, 0.9], [1, 0.9]]) beam(dark, [a, y0, tz + b], [a * 1.4, 15.4, tz + b], 0.05); bx(dark, 3.4, 0.4, 2.4, 0, 15.2, tz);
  for (let y = 2; y < H; y += 0.5) bx(dark, 0.5, 0.05, 0.05, X * (1 - 0.1 * (y - 1.6) / H) + 0.62, y, -Z * (1 - 0.1 * (y - 1.6) / H)); // ladder
  const put = (l, m) => { const g = mergeGeos(l); g.rotateY(rot); g.translate(x, 0, z); scene.add(shadowed(new THREE.Mesh(g, m))); }, c = new THREE.Color(color).lerp(new THREE.Color(0x9a958c), 0.12).multiplyScalar(1.5);
  put(steel, triMaterial('metal', { scale: 0.3, color: c.getHex(), roughness: 1.7 })); put(pale, new THREE.MeshStandardMaterial({ color: 0xd9d9d4, roughness: 0.6 })); put(dark, new THREE.MeshStandardMaterial({ color: 0x25282c, roughness: 0.5, metalness: 0.4 }));
}
// ---------------------------------------------------------------- themes
/** -> what the stage has to know about the place; ticks: to be called before every picture with (camera position, camera, hold) */
export function buildWorld(scene, time, Q) { POOLS.length = 0; const info = world(scene, time, Q); return { ...info, ticks: [...(info.ticks || []), ...POOLS] }; }
function world(scene, time, Q) {
  const theme = P.MAP.theme; if (theme === 'trail') { resetPlants(); return buildTrail(scene, time, Q); } if (theme === 'dirt') { resetPlants(); return buildDirt(scene, time, Q); }
  const { X0, X1, Z0, Z1 } = B();
  const R = rng(17); resetPlants();
  { const f = PLACES[theme] || PLACES2[theme]; if (f) return f(scene, time, Q); }
  // a strip of tufts around the park edge
  const strip = (depth) => (r) => { const px = X1 - X0, pz = Z1 - Z0, d = 0.12 + Math.pow(r(), 1.6) * depth, s = r() * (px + pz) * 2; return s < px ? [X0 + s, Z0 - d, -0.03] : s < 2 * px ? [X0 + s - px, Z1 + d, -0.03] : s < 2 * px + pz ? [X0 - d, Z0 + s - 2 * px, -0.03] : [X1 + d, Z0 + s - 2 * px - pz, -0.03]; };
  const sandM = land('sand', 0.3, 0xfff6ea), asphM = land(RAIN ? 'nass' : 'asph', 0.4), grassM = land('grass', 0.42, 0xf2f6dc), paveM = land('pave', 0.42); asphM.userData.level = paveM.userData.level = true; // ground that lies level, for rain
  let blocks = null;
  if (theme === 'hall') {
    buildHall(scene, { word: 'DIE HALLE' });
    { const b = P.BOUNDS, l = []; for (let z = b.z0 - 0.6 + 6, i = 0; z < b.z1 - 3; z += 12, i++) l.push([b.x0 - 0.3, 6.5, z, Math.PI / 2, 1.7, 3.9], [b.x1 + 0.3, 6.5, z, -Math.PI / 2, 1.7, 3.9]); dress(scene, time, { cloth: l, thru: 0 }); }
    around(scene, -3000, 3000, -3000, 3000, asphM, -0.03);
    buildCity(scene, 'far');
    return { indoor: true };
  }
  if (theme === 'hangar') {
    buildHall(scene, { big: true, H: 26, wall: 0xaab6c2, lower: 0xb9bdc0, steel: 0x8d3b2c, lamp: 0xeaf2ff, lampI: 60, word: 'HANGAR 7', win0: 7, win1: 18, winStep: 10, winW: 3.2, sky: 2.6, truss: 2.4 });
    { const b = P.BOUNDS, l = []; for (let z = b.z0 - 0.6 + 10; z < b.z1 - 5; z += 20) l.push([b.x0 - 0.2, 12.4, z, Math.PI / 2, 3.2, 8.4], [b.x1 + 0.2, 12.4, z, -Math.PI / 2, 3.2, 8.4]); dress(scene, time, { cloth: l, thru: 0 }); }
    around(scene, -3000, 3000, -3000, 3000, grassM, -0.03);
    { // tall trees right outside the windows
      const ts = [], w = X1 - X0, d = Z1 - Z0; for (let i = 0; i < 260; i++) { const s = R() * 2 * (w + d), q = 7 + Math.pow(R(), 1.5) * 60, side = s < w ? 0 : s < w + d ? 1 : s < 2 * w + d ? 2 : 3; ts.push([side === 0 ? X0 + s : side === 1 ? X1 + q : side === 2 ? X1 - (s - w - d) : X0 - q, side === 0 ? Z0 - q : side === 1 ? Z0 + s - w : side === 2 ? Z1 + q : Z1 - (s - 2 * w - d), 'beech', 1.25]); }
      trees(scene, ts, time, 1.1, Q); }
    hills(scene, 600, 1500, 0, 0x6f7f52, 0.35);
    return { indoor: true };
  }
  if (theme === 'beach') {
    // the park sits on the sand, the sea starts a few metres west
    const shore = X0 - 26;
    around(scene, shore, X1 + 400, -900, 1400, sandM);
    const slope = new THREE.PlaneGeometry(60, 2300, 6, 40); slope.rotateX(-Math.PI / 2);
    const sp = slope.attributes.position; for (let i = 0; i < sp.count; i++) sp.setY(i, -0.02 - 2 * ((30 - sp.getX(i)) / 60));
    slope.computeVertexNormals(); slope.translate(shore - 30, 0, 250);
    const sl = new THREE.Mesh(slope, land('sand', 0.3, 0xd8c7ab, { roughness: 0.7 })); sl.receiveShadow = true; scene.add(sl);
    sea(scene, -1.15, 0x0b4a5c, [[-3500, shore - 22, -3500, 3500]], time, shore - 24);
    // boardwalk along the east side, low skyline far away
    plane(scene, X1 + 8, X1 + 16, -900, 1400, boardMaterial({ floor: true, axis: 1 }), 0.03);
    buildCity(scene, 'skyline');
    const spots = inner();
    palmRow(spots, X1 + 6, X1 + 6, -400, 600, 12, R); palmRow(spots, X1 + 18, X1 + 18, -400, 600, 14, R);
    palmRow(spots, X0 - 8, X0 - 8, Z0, Z1, 16, R);
    palms(scene, spots, time, Q);
    const um = [];
    for (let i = 0; i < 46; i++) um.push([shore + 4 + R() * 18, Z0 - 60 + R() * (Z1 - Z0 + 120)]);
    for (let i = 0; i < 12; i++) um.push([X0 + R() * (X1 - X0), (R() < 0.5 ? Z0 - 8 - R() * 30 : Z1 + 8 + R() * 30)]);
    umbrellas(scene, um, R);
    lifeguard(scene, shore + 6, (Z0 + Z1) / 2 - 20); lifeguard(scene, shore + 6, Z1 + 40);
    hills(scene, 900, 1600, 0, 0x9a8f6a, 0.8);
    { const e = -Math.PI / 2, c = (Z0 + Z1) / 2; dress(scene, time, { flags: [...along('e', 12, 4.6), ...along('w', 15, 4.6), ...along('n', 16, 4.6)], tents: [[X1 + 3, c - 14, e, 7], [X1 + 3, c - 10.2, e, 3], [X1 + 3, c + 16, e, 4]] }); }
    buildProps(scene, { fence: false }); rims(scene);
    return { blocks };
  }
  if (theme === 'harbor') {
    // a timber deck round the park; behind it the harbour street with its warehouses to the south, the container yard to the east, water to the west and north
    const quayW = X0 - 10, quayN = Z1 + 12, S0 = Z0 - 12, E0 = X1 + 12, r0 = S0 - 14, r1 = S0 - 4.5;
    around(scene, quayW, E0, S0, quayN, boardMaterial({ floor: true }), -0.02, 3);
    { const m = triMaterial('conc', { scale: 0.34, color: 0xb9b7b1, zones: [{ k: 'asphalt', r: [quayW + 7, 2900, r0, r1] }, { k: 'kerb', r: [quayW + 7, 2900, r0, r1], dir: 'x' }, { k: 'dash', r: [quayW + 14, 700, (r0 + r1) / 2 - 0.07, (r0 + r1) / 2 + 0.07], dir: 'x' }, { k: 'bays', r: [X0 + 1.4, X0 + 1.4 + 6.1 * 17, r0 + 0.05, r0 + 2.45], dir: 'x', side: -1 }] });
      for (const [a, b, c, d] of [[quayW, quayW + 3000, quayN - 3000, S0], [E0, quayW + 3000, S0, quayN]]) { const me = new THREE.Mesh(new THREE.BoxGeometry(b - a, 3, d - c), m); me.position.set((a + b) / 2, -1.52, (c + d) / 2); me.receiveShadow = true; scene.add(me); }
      const l = [new THREE.BoxGeometry(E0 - quayW + 0.3, 0.2, 0.34).translate((E0 + quayW) / 2, 0.06, S0), new THREE.BoxGeometry(0.34, 0.2, quayN - S0).translate(E0, 0.06, (S0 + quayN) / 2)]; scene.add(shadowed(new THREE.Mesh(mergeGeos(l), triMaterial('form', { scale: 0.5, color: 0xd9d8d4 })))); }
    // quay walls with a rubber fender band
    const fender = new THREE.MeshStandardMaterial({ color: 0x1c1c1f, roughness: 0.9 });
    const fw = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.6, 3000), fender); fw.position.set(quayW - 0.1, -0.5, quayN - 1500); scene.add(fw);
    const fn = new THREE.Mesh(new THREE.BoxGeometry(3000, 0.6, 0.4), fender); fn.position.set(quayW + 1500, -0.5, quayN + 0.1); scene.add(fn);
    sea(scene, -1.6, 0x093844, [[-3500, quayW + 0.5, -3500, 3500], [quayW + 0.5, 3500, quayN - 0.5, 3500]], time);
    // pier with a lighthouse, boats, cranes and container stacks
    const pier = new THREE.Mesh(new THREE.BoxGeometry(7, 2, 70), boardMaterial({ floor: true, axis: 1 })); pier.position.set(quayW - 30, -1, (Z0 + Z1) / 2 - 10); pier.receiveShadow = true; pier.castShadow = true; scene.add(pier);
    const pier2 = new THREE.Mesh(new THREE.BoxGeometry(30, 2, 6), boardMaterial({ floor: true })); pier2.position.set(quayW - 15, -1, (Z0 + Z1) / 2 - 10); scene.add(pier2);
    quayside(scene, time, { W: quayW, N: quayN, X0, X1, Z0, Z1, wy: -1.6, pier: { x: quayW - 30, w: 7, z0: (Z0 + Z1) / 2 - 45, z1: (Z0 + Z1) / 2 + 25, zm: (Z0 + Z1) / 2 - 10 }, Q }, rng(29));
    containers(scene, X1 + 40, X1 + 90, P.MEGA.line ? Z0 + 34 : Z0 - 9, Z1 + 4, R);
    { const l = []; for (let x = X0 + 4.5; x < X0 + 1.4 + 6.1 * 17; x += 6.1) if (R() < 0.7) l.push([x, r0 + 1.25, 1]); cars(scene, l, 7, Q); }
    { // plane trees along the promenade shade the west side of the park
      const ts = [], pl = [], at = (x, z, s) => { ts.push([x, z, 'beech', s]); const g = new RoundedBoxGeometry(2.3, 0.62, 2.3, 2, 0.06); pl.push(g.translate(x, 0.3, z)); };
      for (let z = Z0 + 5; z < Z1 + 6; z += 12.5) at(X0 - 4.6 - R(), z + R() * 2, 0.86 + R() * 0.12); for (let x = X0 + 7; x < X1 - 4; x += 13) at(x + R() * 2, Z1 + 5.2, 0.84 + R() * 0.12); for (let z = Z0 + 3; z < Z1; z += 17) at(X1 + 10.2, z + R() * 3, 0.8); for (let x = X0 + 2; x < X1 + 44; x += 12.2) at(x + R() * 1.5, S0 - 2.4, 0.8 + R() * 0.14);
      if (P.MAP.id === 'park') ts.push(...grove(scene, [[-18.7, 35, 0.85], [-18.7, 17.5, 0.9], [-18.7, 5.4, 0.82], [-18.7, -11.4, 0.92], [-18.7, -21.5, 0.86], [-18.7, -31, 0.9], [-11.2, 21.5, 0.84], [29.5, -21, 0.84]]));
      trees(scene, ts, time, 1, Q); scene.add(shadowed(new THREE.Mesh(mergeGeos(pl.map((g) => (g.index ? g.toNonIndexed() : g))), triMaterial('form', { scale: 0.5, color: 0xd9d8d4 }))));
      const c = (Z0 + Z1) / 2, e = -Math.PI / 2; dress(scene, time, { banners: 'nes', share: 0.62, flags: [...along('e', 11, 4.6), ...along('n', 13, 4.6)], tents: [[X1 + 4.4, Z0 + (Z1 - Z0) * 0.25 + 8.6, e, 4], [X1 + 4.4, Z0 + (Z1 - Z0) * 0.25 + 12.4, e, 2], [X1 + 4.4, Z0 + (Z1 - Z0) * 0.75 - 8.6, e, 7]] });
    }
    crane(scene, X1 + 74, quayN - 8, 0, 0xd8d5cc);
    buildCity(scene, 'port');
    const spots = inner(); palmRow(spots, quayW + 2.2, quayW + 2.2, Z0 - 30, quayN - 4, 14, R);
    palms(scene, spots, time, Q);
    buildProps(scene, { fence: true }); rims(scene);
    return { blocks };
  }
  if (theme === 'city') {
    around(scene, -3000, 3000, -3000, 3000, asphM, -0.03);
    // streets around the park, sidewalks
    around(scene, X0 - 26, X1 + 26, Z0 - 26, Z1 + 26, asphM, -0.01);
    for (const [a, b, c, d] of [[X0 - 6, X1 + 6, Z0 - 6, Z0], [X0 - 6, X1 + 6, Z1, Z1 + 6], [X0 - 6, X0, Z0, Z1], [X1, X1 + 6, Z0, Z1]]) plane(scene, a, b, c, d, paveM, 0.01);
    blocks = buildCity(scene, 'ring');
    seen(RAIN && Q !== 'low'); const posts = [], parked = [], row = (x, a, b, al) => { for (let t = a + 8; t < b - 6; t += 5.6 + R() * 4) if (R() >= 0.22) parked.push(al ? [t, x, 1] : [x, t, 0]); };
    row(X1 + 12, Z0 - 20, Z1 + 20); row(X0 - 12, Z0 - 20, Z1 + 20); row(Z1 + 12, X0 - 20, X1 + 20, 1); row(Z0 - 12, X0 - 20, X1 + 20, 1);
    const open = (x, z) => { for (let i = 0; i < 24; i++) for (const q of [3, 6]) if (P.heightAt(x + Math.cos(i / 24 * 6.2832) * q, z + Math.sin(i / 24 * 6.2832) * q) > 1.1) return false; return true; }, sp = inner(), leafy = sp.filter(([x, z]) => open(x, z)); palms(scene, sp.filter((s) => !leafy.includes(s)), time, Q);
    { const st = leafy.map(([x, z]) => [x, z, 'beech', 1.15]); for (let x = X0 - 1; x < X1 + 3; x += 11.5) st.push([x, Z0 - 4.6, 'beech'], [x + 5, Z1 + 4.6, 'beech']); for (let z = Z0 + 6; z < Z1 - 3; z += 11.5) st.push([X0 - 4.6, z, 'beech'], [X1 + 4.6, z + 4, 'beech']); trees(scene, RAIN ? st.filter((_, i) => i < leafy.length || i % 3 === 0) : st, time, 0.8, Q); } // street trees
    { // concrete barriers close the open sides between the houses: the edge of the map is something one can see
      const b = P.BOUNDS, L = 3, s = new THREE.Shape([[-0.3, 0], [0.3, 0], [0.3, 0.09], [0.13, 0.34], [0.09, 0.95], [-0.09, 0.95], [-0.13, 0.34], [-0.3, 0.09]].map((p) => new THREE.Vector2(...p))), list = [];
      const put = (x, z, along) => { if (P.heightAt(x, z) > 0.6) return; const g = new THREE.ExtrudeGeometry(s, { depth: L - 0.06, bevelEnabled: false }).translate(0, 0, -L / 2 + 0.03); if (along) g.rotateY(Math.PI / 2); list.push(g.translate(x, 0, z)); };
      for (let t = -72 + L / 2; t < 72; t += L) { for (const z of [b.z0 - 0.5, b.z1 + 0.5]) if (P.heightAt(t, Math.max(b.z0, Math.min(b.z1, z))) < 0.6) put(t, z, true); for (const x of [b.x0 - 0.5, b.x1 + 0.5]) if (P.heightAt(Math.max(b.x0, Math.min(b.x1, x)), t) < 0.6) put(x, t, false); }
      const m = new THREE.Mesh(mergeGeos(list), triMaterial('form', { scale: 0.5, color: 0xe2ded4 })); m.castShadow = m.receiveShadow = true; scene.add(m); }
    const own = (l) => { if (!RAIN) return l; const near = (x, z) => l.filter((c) => !c[2]).sort((a, b) => Math.hypot(a[0] - x, a[1] - z) - Math.hypot(b[0] - x, b[1] - z))[0], a = near(7.75, 24), b = near(-7.75, 31); sport(scene, [[a[0], a[1], Math.PI, 0xffa808], [b[0], b[1], Math.PI, 0x0c0e11]]); return l.filter((c) => c !== a && c !== b); };
    street(scene, time, { lamps: (l) => posts.push(...l), trees: (l) => trees(scene, l, time, 0.8, Q), cars: (l) => cars(scene, [...parked, ...own(l).map((c) => [...c, 1])], 7, Q), bushes: (l) => bushes(scene, l, time, 1, Q) });
    buildProps(scene, { fence: false }); if (RAIN) { seen(false); return { blocks, ...downtown(scene, time, { Q, blocks, posts }) }; }
    return { blocks };
  }
  if (theme === 'dome') {
    // greenhouse park: a geodesic glass dome with steel struts, a mural ring wall and lots of plants
    around(scene, -3000, 3000, -3000, 3000, grassM, -0.03);
    { const o = []; for (let i = 0; i < 150; i++) { const a = R() * 6.28, r = 64 + R() * 70; o.push([Math.cos(a) * r, Math.sin(a) * r]); } trees(scene, o, time, 1.1, Q, 0.4, 0.8); }
    const RD = 58, CY = -12;
    const ico = new THREE.IcosahedronGeometry(RD, 3);
    const pa = ico.attributes.position, seen = new Set(), struts = [];
    const key = (v) => `${v.x.toFixed(2)},${v.y.toFixed(2)},${v.z.toFixed(2)}`;
    const A = new THREE.Vector3(), Bv = new THREE.Vector3();
    for (let i = 0; i < pa.count; i += 3) for (let e = 0; e < 3; e++) {
      A.fromBufferAttribute(pa, i + e); Bv.fromBufferAttribute(pa, i + (e + 1) % 3);
      if (A.y < -CY - 1 && Bv.y < -CY - 1) continue; // below the floor
      const k = [key(A), key(Bv)].sort().join('|'); if (seen.has(k)) continue; seen.add(k);
      const a = A.clone().setY(A.y + CY), b = Bv.clone().setY(Bv.y + CY);
      const len = a.distanceTo(b);
      const g = new THREE.CylinderGeometry(0.14, 0.14, len, 5, 1);
      g.applyMatrix4(new THREE.Matrix4().makeRotationX(Math.PI / 2));
      g.applyMatrix4(new THREE.Matrix4().lookAt(a, b, new THREE.Vector3(0, 1, 0)).setPosition(a.clone().add(b).multiplyScalar(0.5)));
      struts.push(g);
    }
    const sm = new THREE.Mesh(mergeGeos(struts), new THREE.MeshStandardMaterial({ color: 0xd9dde2, metalness: 0.7, roughness: 0.35 }));
    sm.castShadow = true; scene.add(sm);
    const glass = new THREE.Mesh(new THREE.SphereGeometry(RD - 0.2, 48, 24, 0, Math.PI * 2, 0, Math.acos(CY / RD)), new THREE.MeshStandardMaterial({ color: 0xdff2ff, transparent: true, opacity: 0.1, roughness: 0.05, metalness: 0.2, depthWrite: false, side: THREE.DoubleSide }));
    glass.position.y = CY; glass.userData.noAO = true; scene.add(glass);
    // ring wall: cast panels with a steel cap, every third one carries a printed board
    { const ringR = 44, segs = 24, S = new Signs(time), body = [], cap = []; for (let i = 0; i < segs; i++) {
      const am = (i + 0.5) / segs * Math.PI * 2, w = 2 * ringR * Math.sin(Math.PI / segs), yaw = -am - Math.PI / 2, put = (g, r, y) => g.rotateY(-am + Math.PI / 2).translate(Math.cos(am) * r, y, Math.sin(am) * r);
      body.push(put(new THREE.BoxGeometry(w + 0.06, 3.3, 0.5), ringR, 1.65)); cap.push(put(new THREE.BoxGeometry(w + 0.12, 0.1, 0.64), ringR, 3.35), put(new THREE.BoxGeometry(0.09, 3.3, 0.58), ringR, 1.65));
      if (i % 3 === 0) { const r = ringR - 0.3; S.panel(Math.cos(am) * r, 1.95, Math.sin(am) * r, yaw, 7.6, 1.9, { brand: (i / 3 * 3 + 1) % 8, logo: 'both' }); cap.push(put(new THREE.BoxGeometry(7.76, 2.06, 0.06), ringR - 0.262, 1.95)); }
    }
    scene.add(shadowed(new THREE.Mesh(mergeGeos(body), triMaterial('form', { scale: 0.32, color: 0xdedcd6 }))), shadowed(new THREE.Mesh(mergeGeos(cap), new THREE.MeshStandardMaterial({ color: 0x2b2f35, metalness: 0.4, roughness: 0.5 }))), S.build()); }
    // plants: palms on the planters, bushes and palms along the wall
    const ps = (P.MAP.plants || []).map(([x, z, h]) => [x, z, h]);
    for (let i = 0; i < 30; i++) { const a = (i / 30) * Math.PI * 2 + R() * 0.1, r = 39 + R() * 3; ps.push([Math.cos(a) * r, Math.sin(a) * r, BED - 0.05]); }
    palms(scene, ps, time, Q);
    const bs = [];
    for (let i = 0; i < 210; i++) { const a = R() * Math.PI * 2, near = R() < 0.72, r = near ? 42.2 + R() * 1.1 : 39.6 + R() * 2.6, q = ((a / 6.2832 * 24) | 0) % 3; if (near && q === 0) continue; bs.push([Math.cos(a) * r, Math.sin(a) * r, BED - 0.05, near ? 0.8 + R() * 0.7 : 0.6 + R() * 0.5]); }
    { const n = Q === 'low' ? 190 : 320; for (let i = 0; i < n; i++) { const a = (i + R() * 0.7) / n * Math.PI * 2, r = 38.95 + R() * 0.35; bs.push([Math.cos(a) * r, Math.sin(a) * r, BED - 0.06, 0.44 + R() * 0.26]); } } // a low hedge right behind the seat
    bed(scene, P.MAP.round, 43.8);
    bushes(scene, bs, time, 1.2, Q);
    return { indoor: false };
  }
  if (theme === 'forest') {
    // clearing in a forest: grass, dense trees close around, sponsor boards on the decks
    around(scene, -3000, 3000, -3000, 3000, grassM, -0.03);
    // rows round the fence, closest first: tall crowns reach over the edge of the park and throw leaf shadows onto it
    const ts = [], per = 2 * (X1 - X0 + Z1 - Z0), side = (s, d) => { const w = X1 - X0, h = Z1 - Z0; s = ((s % per) + per) % per; return s < w ? [X0 + s, Z0 - d] : s < w + h ? [X1 + d, Z0 + s - w] : s < 2 * w + h ? [X1 - (s - w - h), Z1 + d] : [X0 - d, Z1 - (s - 2 * w - h)]; };
    for (const [d0, d1, gap, kind, size] of [[1.4, 2.6, 7.5, 'beech', 1.12], [4.5, 8, 6.2, 'beech', 1.2], [9, 15, 5.2, null, 1.25]]) for (let s = R() * gap; s < per; s += gap * (0.75 + R() * 0.5)) ts.push([...side(s, d0 + R() * (d1 - d0)), kind, size]);
    for (let i = 0; i < 300; i++) { const d = 14 + Math.pow(R(), 1.2) * 70; ts.push([...side(R() * per, d), null, 1.25]); }
    for (const [x, z] of [[X0, Z0], [X1, Z0], [X0, Z1], [X1, Z1]]) for (let i = 0; i < 26; i++) { const a = R() * 1.5708, d = 5 + R() * 60; ts.push([x + Math.cos(a) * d * (x === X0 ? -1 : 1), z + Math.sin(a) * d * (z === Z0 ? -1 : 1), i < 7 ? 'beech' : null, 1.25]); }
    for (let i = 0; i < (Q === 'low' ? 250 : 800); i++) { const a = R() * 6.2832, rr = 55 + R() * 130; ts.push([(X0 + X1) / 2 + Math.cos(a) * ((X1 - X0) / 2 + rr), (Z0 + Z1) / 2 + Math.sin(a) * ((Z1 - Z0) / 2 + rr), null, 1.25]); }
    trees(scene, ts, time, 1, Q, 0.3, 0.66);
    // the tallest crowns reach far in from the side of the sun; towards the other end the shade opens up
    const shade = boughs({ X0, X1, Z0, Z1 }, SUN_DIR, (x, z) => { const e = clamp(1 - Math.min((x - X0) / 0.82, (Z1 - z) / 0.57) / 56, 0, 1); return 0.8 * smoothstep(0.0, 0.2, fbm(x * 0.062 + 4, z * 0.062, 3) + (e - 0.5) * 0.42); });
    { const bs = []; for (let i = 0; i < 260; i++) { const p = strip(22)(R); if (R() < 0.75 || Math.hypot(p[0], p[1]) > 0) bs.push([p[0] + Math.sign(p[0] - (X0 + X1) / 2) * 1.6 * (p[0] < X0 || p[0] > X1), p[1] + Math.sign(p[1] - (Z0 + Z1) / 2) * 1.6 * (p[1] < Z0 || p[1] > Z1), -0.03, 0.9 + R() * 0.7]); } bushes(scene, bs, time, 1.1, Q); }
    const blades = grass(scene, time, 14000, strip(16), Q); // squares out of sight are left out
    hills(scene, 0, 1400, 0, 0x5f7a45, 0.8); hills(scene, 0, -1400, Math.PI, 0x5f7a45, 0.7);
    // boards: sign + two posts, facing into the park
    const postM = new THREE.MeshStandardMaterial({ color: 0x2a2d31, metalness: 0.5, roughness: 0.5 });
    for (const bd of (LOOKS[P.MAP.id] ? [] : P.MAP.boards || [])) {
      const t = signTex([{ t: bd.text, s: Math.min(190, 1450 / bd.text.length), y: 0.55 }], bd.bg, bd.fg, 1024, 256);
      const g = new THREE.Group();
      const m = new THREE.Mesh(new THREE.PlaneGeometry(bd.w, bd.w / 4), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 }));
      m.position.y = 0; g.add(m);
      const back = new THREE.Mesh(new THREE.BoxGeometry(bd.w + 0.1, bd.w / 4 + 0.1, 0.06), postM); back.position.z = -0.05; g.add(back);
      for (const sx of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.6, 8), postM); p.position.set(sx * bd.w * 0.4, -1.3, -0.08); g.add(p); }
      const deckH = P.heightAt(bd.x - (bd.side || 0) * 0.8, bd.z + (bd.side ? 0 : bd.back ? 0.8 : -0.8));
      g.position.set(bd.x, deckH + 1.2 + bd.w / 8, bd.z);
      g.rotation.y = bd.side ? -bd.side * Math.PI / 2 : bd.back ? 0 : Math.PI;
      g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
      scene.add(g);
    }
    buildProps(scene, { fence: true, fenceWest: true });
    return { shade, ticks: [blades] };
  }
  // green: a city park with lawns and trees
  around(scene, -3000, 3000, -3000, 3000, grassM, -0.03);
  const path = land('sand', 0.45, 0xe8dcc6);
  plane(scene, X0 - 30, X1 + 30, Z0 - 14, Z0 - 8, path, -0.01); plane(scene, X0 - 30, X1 + 30, Z1 + 8, Z1 + 14, path, -0.01);
  const ts = [];
  for (let i = 0; i < 260; i++) {
    const x = X0 - 120 + R() * (X1 - X0 + 240), z = Z0 - 120 + R() * (Z1 - Z0 + 240);
    if (x > X0 - 4 && x < X1 + 4 && z > Z0 - 4 && z < Z1 + 4) continue;
    if (Math.abs(z - (Z0 - 11)) < 4 || Math.abs(z - (Z1 + 11)) < 4 || (z > Z1 && Math.abs(x) < 17)) continue; // the view along the lane stays open
    ts.push([x, z]);
  }
  // an avenue: tall crowns on both sides, further apart where the sun comes from so that light reaches the lane
  for (let z = Z0 - 8; z < Z1 + 8; z += 8.5) { ts.push([X1 + 2.4 + R(), z + R() * 3, 'beech', 1.05], [X1 + 8 + R() * 3, z + 4 + R() * 3, 'beech', 1.15]); if (R() < 0.6) ts.push([X0 - 2.6 - R(), z + R() * 3, 'beech', 1]); ts.push([X0 - 10 - R() * 4, z + 3 + R() * 3, 'beech', 1.1]); }
  { const l = []; for (const [x, z] of P.MAP.benches) l.push([-x * 0.985, z, 0.8 + R() * 0.1]); ts.push(...grove(scene, l)); } // opposite every seat a tree in the paving
  trees(scene, ts, time, 1, Q, 0.5, 0.55);
  lane(scene, time, Q, { bushes: (l) => bushes(scene, l, time, 1, Q), dress: (e) => dress(scene, time, { banners: 'ewns', share: 0.6, flags: [...along('e', 13, 4.6), ...along('w', 13, 4.6, 0.75)], tents: [[-14.1, 6, Math.PI / 2, 4], [14.1, 9.5, -Math.PI / 2, 3], [-14.1, e.z - 33, Math.PI / 2, 7], [14.1, e.z - 29, -Math.PI / 2, 2]] }) });
  const blades = grass(scene, time, 20000, strip(8), Q);
  buildCity(scene, 'axis');
  hills(scene, 600, 1500, 0, 0x7f9a5a, 0.7); hills(scene, -900, -1200, Math.PI, 0x7f9a5a, 0.6);
  const ponds = new THREE.Mesh(new THREE.CircleGeometry(16, 32), new THREE.MeshStandardMaterial({ color: 0x2f6c7a, roughness: 0.1 }));
  ponds.rotation.x = -Math.PI / 2; ponds.position.set(X1 + 40, -0.02, (Z0 + Z1) / 2); scene.add(ponds);
  buildProps(scene, { fence: true, fenceWest: true });
  return { ticks: [blades] };
}
