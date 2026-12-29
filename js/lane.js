// The practice lane: a painted ribbon leads from station to station, their names stand on the ground, along the sides seats, planters, tents and pennants.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as P from './park.js';
import { rng } from './noise.js';
import { SURF, wear, lin } from './surf.js';
import { mergeGeos } from './build.js';
import { triMaterial } from './mats.js';
import { arch, resetArch } from './arch.js';
import { signTex } from './textures.js';
import { aniso } from './tex.js';
import { DAY } from './env.js';
import { glows } from './glow.js';
import { lampSpots } from './deco.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
/** what the ribbon is painted with, from the rider's right to the left */
export const RIBBON = { navy: 0x24477f, teal: 0x2b9c98, sand: 0xf0b23c, coral: 0xe0603f, cream: 0xf3ecdc };

// ---------------------------------------------------------------- names on the ground
// red: where there is paint, green: lettering, blue: the field with the number
function titleTex(list, small) {
  const w = small ? 512 : 1024, h = Math.round(w * 0.34), c = document.createElement('canvas'); c.width = w * 2; c.height = h * Math.ceil(list.length / 2); const g = c.getContext('2d'); g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  const k = h / 100, W = w / k, sl = 9; // drawn in a field 100 high
  const field = (x0, x1, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(x0 + sl, 6); g.lineTo(x1 + sl, 6); g.lineTo(x1 - sl, 94); g.lineTo(x0 - sl, 94); g.closePath(); g.fill(); };
  const put = (s, x, wide, col) => { g.save(); g.font = 'italic 900 100px "Barlow Condensed", "Arial Narrow", sans-serif'; const m = g.measureText(s).width, sy = 62 / 70, sx = Math.min(sy * 0.95, wide / m); g.translate(x, 81); g.scale(sx, sy); g.fillStyle = col; g.fillText(s, 0, 0); g.restore(); };
  list.forEach((t, i) => { g.save(); g.translate((i % 2) * w, (i >> 1) * h); g.scale(k, k); g.beginPath(); g.rect(1, 1, W - 2, 98); g.clip(); field(14, 60, '#f0f'); put(String(i + 1), 37, 38, '#fff'); g.restore(); g.save(); g.translate((i % 2) * w, (i >> 1) * h); g.scale(k, k); g.beginPath(); g.rect(1, 1, W - 2, 98); g.clip(); field(70, W - 14, '#f00'); put(t.toUpperCase(), 70 + (W - 84) / 2, W - 84 - 34, '#ff0'); g.restore(); });
  const x = new THREE.CanvasTexture(c); x.anisotropy = aniso(); x.generateMipmaps = true; x.minFilter = THREE.LinearMipmapLinearFilter; return x;
}
function titles(scene, Q) {
  const T = P.TUTORIAL, n = T.length, rows = Math.ceil(n / 2), p = [], N = [], uv = [], c = [], ix = [], W = 11.4, L = W * 0.34, C = [RIBBON.navy, RIBBON.teal, RIBBON.coral].map((h) => lin(h));
  T.forEach((t, i) => { const z0 = i ? t.z0 + 1 : 5.2, u0 = (i % 2) / 2, v1 = 1 - (i >> 1) / rows, b = p.length / 3, k = C[i % 3]; for (let j = 0; j <= 1; j++) for (let e = 0; e <= 1; e++) { p.push(W / 2 - e * W, 0.006, z0 + j * L); N.push(0, 1, 0); uv.push(u0 + e / 2, v1 - (1 - j) / rows); c.push(...k); } ix.push(b, b + 1, b + 3, b, b + 3, b + 2); });
  const g = new THREE.BufferGeometry(); for (const [k, a, s] of [['position', p, 3], ['normal', N, 3], ['uv', uv, 2], ['aC', c, 3]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, s)); g.setIndex(ix); g.computeBoundingSphere();
  const m = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }), tex = titleTex(T.map((t) => t.title), Q === 'low');
  m.onBeforeCompile = (sh) => {
    sh.uniforms.tName = { value: tex }; sh.uniforms.tWear = { value: wear() };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aC; varying vec3 vMC, vMW; varying vec2 vMU;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vMC = aC; vMU = uv; vMW = (modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D tName, tWear; varying vec3 vMC, vMW; varying vec2 vMU; float gMR;${SURF}`)
      .replace('#include <map_fragment>', `
{ vec3 t = texture2D(tName, vMU).rgb, w = clamp(fwidth(t) * 0.75, vec3(0.08), vec3(0.5)); t = smoothstep(0.5 - w, 0.5 + w, t); vec2 q = vMW.xz * 0.2; vec3 we = texture2D(tWear, q).rgb, w2 = texture2D(tWear, mat2(0.6, 0.8, -0.8, 0.6) * q * 1.9 + 0.37).rgb;
  float a = t.r * (1.0 - 0.7 * clamp(we.g * 0.9 + w2.g * 0.7, 0.0, 1.0)) * (1.0 - 0.55 * smoothstep(0.45, 0.95, w2.b * 0.75 + we.r * 0.5)); // rubbed off where wheels run and tools scratch
  vec3 c = mix(mix(vMC, vec3(${lin(RIBBON.sand).map((v) => v.toFixed(3)).join(',')}), t.b), mix(vec3(0.86, 0.82, 0.72), vec3(0.03, 0.04, 0.06), t.b), t.g);
  diffuseColor.rgb = worn(c * (0.93 + 0.1 * w2.b), vec3(max(we.r, w2.r * 0.7), 0.0, we.b * 0.4), 0.8); diffuseColor.a = a * 0.96; gMR = 0.64 + 0.16 * we.r; if (diffuseColor.a < 0.01) discard; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gMR;');
  };
  m.customProgramCacheKey = () => 'names1'; const o = new THREE.Mesh(g, m); o.receiveShadow = true; o.renderOrder = 1; o.userData.noAO = true; o.name = 'names'; scene.add(o);
}

// ---------------------------------------------------------------- pennants across the lane, from lamp post to lamp post
export function pennants(scene, time, lines) {
  const p = [], n = [], c = [], f = [], ropes = [], bulbs = [], shine = [], COL = [RIBBON.coral, RIBBON.cream, RIBBON.teal, RIBBON.sand, RIBBON.navy, RIBBON.cream].map((h) => lin(h)); let k = 0;
  for (const [A, B, sag] of lines) {
    const at = (t) => V(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t - sag * 4 * t * (1 - t), A[2] + (B[2] - A[2]) * t), pts = []; for (let i = 0; i <= 20; i++) pts.push(at(i / 20)); ropes.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.013, 4).toNonIndexed());
    const L = Math.hypot(B[0] - A[0], B[2] - A[2]), m = Math.floor(L / 0.52); for (let i = 1; i < m - 1; i++) { const a = at((i + 0.1) / m), b = at((i + 0.9) / m), t = a.clone().add(b).multiplyScalar(0.5); t.y -= 0.58; const q = COL[k++ % COL.length]; p.push(...a.toArray(), ...b.toArray(), ...t.toArray()); const N = b.clone().sub(a).cross(t.clone().sub(a)).normalize(); for (let e = 0; e < 3; e++) { n.push(N.x, N.y, N.z); c.push(...q); } f.push(0, 0, 1); if (!DAY && i % 2 === 0) { bulbs.push(new THREE.SphereGeometry(0.06, 8, 6).toNonIndexed().translate(a.x, a.y - 0.05, a.z)); shine.push([a.x, a.y - 0.05, a.z, 0.42]); } }
  }
  const g = new THREE.BufferGeometry(); for (const [k2, a, s] of [['position', p, 3], ['normal', n, 3], ['color', c, 3], ['aF', f, 1]]) g.setAttribute(k2, new THREE.Float32BufferAttribute(a, s)); g.computeBoundingSphere();
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.85 });
  m.onBeforeCompile = (sh) => { sh.uniforms.uTime = time; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aF; uniform float uTime;').replace('#include <begin_vertex>', '#include <begin_vertex>\n { float t = uTime * 3.4 + position.x * 0.9 + position.z; transformed.z += aF * (0.1 + 0.13 * sin(t) + 0.06 * sin(t * 2.3 + position.x * 3.1)); transformed.y += aF * 0.05 * abs(sin(t)); }');
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n { vec3 nw = normalize((vec4(normal, 0.0) * viewMatrix).xyz); totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.9, 0.75) * 0.8 * max(0.0, -dot(nw, uSunW)); }'); }; // the sun shines through
  m.customProgramCacheKey = () => 'pennant1'; const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; o.userData.noAO = true; o.name = 'pennants'; scene.add(o);
  glows(scene, shine); if (bulbs.length) scene.add(new THREE.Mesh(mergeGeos(bulbs), new THREE.MeshBasicMaterial({ color: new THREE.Color(6, 4.1, 2) }))); // little lamps for the evening
  const r = new THREE.Mesh(mergeGeos(ropes), new THREE.MeshStandardMaterial({ color: 0xe4e0d4, roughness: 0.9 })); r.castShadow = true; r.userData.noAO = true; scene.add(r);
}

/** o: { trees(list), bushes(list), dress(options) }; returns nothing, puts everything into the scene */
export function lane(scene, time, Q, o) {
  const T = P.TUTORIAL, b = P.BOUNDS, R = rng(61), last = T[T.length - 1];
  titles(scene, Q);
  resetArch(); arch(scene, { x: 0, y: 0, z: 14.5, yaw: 0, hw: 7.7, H: 5.3, r: 0.52, col: RIBBON.coral, text: 'START', brand: 0, foot: () => 0 }); arch(scene, { x: 0, y: 0, z: last.z0 - 3, yaw: 0, hw: 7.7, H: 5.3, r: 0.52, col: RIBBON.navy, text: 'ZIEL', brand: 7, foot: () => 0 });
  { const l = []; const L = lampSpots(), E = L.filter((q) => q[2] === Math.PI && q[1] > b.z0 + 20 && q[1] < b.z1); E.forEach(([x, z], i) => { if (i % 2 === 0) l.push([[x, 7.9, z], [L.find((q) => q[2] === 0 && q[1] === z)[0], 7.9, z], 1.25]); }); pennants(scene, time, l); }
  // seats between two planters, facing the lane
  const tubs = [], soil = [], green = []; for (const [x, z] of P.MAP.benches) for (const s of [-1, 1]) { const q = z + s * 2.55; tubs.push(new RoundedBoxGeometry(0.95, 0.62, 2.3, 2, 0.05).toNonIndexed().translate(x, 0.29, q)); soil.push(new THREE.BoxGeometry(0.8, 0.02, 2.15).translate(x, 0.595, q)); for (let t = -0.8; t < 0.9; t += 0.52) green.push([x, q + t, 0.54, 0.4 + R() * 0.16]); P.addSolid({ ax: x, az: q - 0.7, bx: x, bz: q + 0.7, r: 0.48, y0: -1, y1: 0.64 }); }
  const sh = (m) => { m.castShadow = m.receiveShadow = true; return m; }; scene.add(sh(new THREE.Mesh(mergeGeos(tubs), triMaterial('form', { scale: 0.5, color: 0xd9d8d4 }))), sh(new THREE.Mesh(mergeGeos(soil), new THREE.MeshStandardMaterial({ color: 0x2e2118, roughness: 0.95 })))); o.bushes(green);
  // the board at the end stands in the axis, the town behind it
  const z = last.z1 + 14, tx = signTex([{ t: 'SUNSET WHIP', s: 196, y: 0.4 }, { t: 'ALLE PARKS SIND OFFEN', s: 84, y: 0.79 }], ['#e8592f', '#6b3a8c'], '#fff4e2', 1024, 410), m = new THREE.Mesh(new THREE.PlaneGeometry(15, 6).rotateY(Math.PI).translate(0, 9.6, z - 0.04), new THREE.MeshStandardMaterial({ map: tx, roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -80 })); m.receiveShadow = true; scene.add(m); P.addSolid({ x: 0, z: z + 0.7, r: 0.55, h: 9 });
  o.dress({ x: 0, z, y: 9.6 });
}
