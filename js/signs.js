// Everything printed: billboards, fence banners, feather flags, tents, hanging cloth. One mesh, one material, the logos
// come sharp out of the brand atlas instead of being drawn onto canvases.
import * as THREE from 'three';
import { SURF, logos, wear, lin } from './surf.js';
import { mask } from './tex.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
/** house colours of each brand: background, print */
export const BRANDS = [[0x17191e, 0xf1f0ea], [0x1b2a5c, 0xf0c64a], [0xd9573a, 0xf7f3ea], [0xeaa030, 0x2a1622], [0x1e4fb4, 0xf4f4f0], [0xe6e4dc, 0x17191e], [0xa92c28, 0xf4f1ea], [0x14787c, 0xf0f2ec]];
const emblem = (i) => [(i % 4) / 4, 1 - ((i >> 2) + 1) / 4, 0.25, 0.25];
const per = (i) => (i === 5 ? 4 : i === 6 ? 6 : 5), word = (i) => [0.07 / per(i), 0.5 - (i + 0.92) / 16, 0.86 / per(i), 0.84 / 16], wordA = (i) => (2048 / per(i) * 0.86) / (128 * 0.84);

// the bare mark without the lettering below it, for signs that carry the name next to it: x0, y0, x1, y1 in the 256 field
const MARK = { 0: [55, 25, 200, 170], 1: [61, 25, 187, 158], 2: [68, 35, 210, 168], 3: [27, 25, 229, 160], 4: [37, 29, 219, 184], 7: [22, 39, 219, 134] };
const FULL = { 5: [21, 21, 235, 235], 6: [24, 64, 237, 202] }; // these two are nothing but lettering
export const mark = (i) => { const [a, b, c, d] = MARK[i] ?? FULL[i]; return [((i % 4) * 256 + a) / 1024, 1 - ((i >> 2) * 256 + d) / 1024, (c - a) / 1024, (d - b) / 1024]; };

function print(time, thru) {
  const m = new THREE.MeshStandardMaterial({ polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -40, roughness: 0.6, metalness: 0, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { tLogo: { value: logos() }, tWear: { value: wear() }, tMask: { value: mask() }, uTime: time, uThru: { value: thru } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aP, aL1, aP1, aL2, aP2, aB, aF; varying vec4 vP, vL1, vP1, vL2, vP2, vB; varying vec3 vF, vPW; uniform float uTime;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
 vP = aP; vL1 = aL1; vP1 = aP1; vL2 = aL2; vP2 = aP2; vB = aB; vF = aF.rgb; vPW = (modelMatrix * vec4(position, 1.0)).xyz;
 if (aF.w > 0.0) { float t = uTime * 3.1 + position.x * 0.7 + position.z * 0.9; transformed += normal * aF.w * (sin(t - aP.x * 2.3 + aP.y * 1.1) + 0.45 * sin(t * 1.9 - aP.x * 4.7 + aP.y * 2.0)); }`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D tLogo, tWear, tMask; uniform float uThru; varying vec4 vP, vL1, vP1, vL2, vP2, vB; varying vec3 vF, vPW; float gPR;${SURF}
float logo(vec2 p, vec2 gx, vec2 gy, vec4 L, vec4 P){ if (P.z == 0.0) return 0.0; vec2 d = p - P.xy, s = abs(P.zw), k; if (P.w < 0.0) { d = vec2(d.y, -d.x); gx = vec2(gx.y, -gx.x); gy = vec2(gy.y, -gy.x); } d = d / s + 0.5; k = L.zw / s; if (d.x < 0.0 || d.x > 1.0 || d.y < 0.0 || d.y > 1.0) return 0.0; float t = textureGrad(tLogo, L.xy + d * L.zw, gx * k, gy * k).r, w = clamp(length(vec2(length(gx), length(gy)) / s.y) * 6.0, 0.08, 0.5); return smoothstep(0.5 - w, 0.5 + w, t); }`)
      .replace('#include <map_fragment>', `
{ vec2 p = vP.xy; if (!gl_FrontFacing) p.x = -p.x; vec2 gx = dFdx(p), gy = dFdy(p), e2 = vP.zw * 0.5 - abs(p); float px = max(length(gx), length(gy)), e = min(e2.x, e2.y), cl = vB.a, near = 1.0 - smoothstep(0.004, 0.016, px);
  vec3 c = vB.rgb, we = texture2D(tWear, p * 0.17 + vPW.xz * 0.013).rgb, mk = texture2D(tMask, p * 0.06 + vPW.zx * 0.021).rgb; float t = max(logo(p, gx, gy, vL1, vP1), logo(p, gx, gy, vL2, vP2));
  c = mix(c * (0.93 + 0.14 * mk.g), vF * (0.95 + 0.08 * mk.b), t); c = worn(c, we * vec3(0.12, 0.35, 0.5), 1.0);
  if (cl > 0.5) { float sm = ln(e - 0.03, 0.0016, px); c *= 1.0 - 0.3 * sm; c *= 1.0 + (0.5 - fract(p.x * 260.0)) * 0.05 * near; vec2 q = vec2((fract(p.x / 0.5) - 0.5) * 0.5, e2.y - 0.022); if (cl > 0.9) { float r = length(q); c = mix(c, vec3(0.3, 0.29, 0.27), smoothstep(0.012, 0.0095, r) * near); c *= 1.0 - 0.9 * smoothstep(0.006, 0.0045, r) * near; } }
  else if (cl < 0.2) { float sm = ln(abs(fract(p.x / 1.5 + 0.5) - 0.5) * 1.5 - 0.0, 0.0012, px); c *= 1.0 - 0.18 * sm * near; c *= 1.0 - 0.35 * smoothstep(0.03, 0.0, e); } // a quarter: printed straight on, no edge
  diffuseColor.rgb = c; gPR = cl > 0.5 ? 0.78 : 0.42 + 0.2 * mk.g; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gPR;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{ float cl = vB.a; if (cl > 0.5) { vec2 p = vP.xy; float a = sin(p.x * 5.3 + sin(p.y * 2.1 + vPW.x) * 1.3 + vPW.z * 3.0) * 0.07 + sin(p.y * 7.0 + p.x * 3.0) * 0.035; vec3 T = normalize(dFdx(vPW) * dFdy(p.y) - dFdy(vPW) * dFdx(p.y) + 1e-6); normal = normalize(normal + (viewMatrix * vec4(T, 0.0)).xyz * a); } }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
if (vB.a > 0.5) { vec3 nw = normalize((vec4(normal, 0.0) * viewMatrix).xyz); totalEmissiveRadiance += diffuseColor.rgb * vec3(1.0, 0.9, 0.75) * 0.9 * max(0.0, -dot(nw, uSunW)) * uThru; } // light through thin cloth`);
  };
  m.customProgramCacheKey = () => 'print2'; return m; // seen from behind the words are turned round, so that they always read
}

export class Signs {
  constructor(time = { value: 0 }, thru = 1) { this.time = time; this.thru = thru; this.a = { position: [], normal: [], aP: [], aL1: [], aP1: [], aL2: [], aP2: [], aB: [], aF: [] }; this.i = []; }
  /** a printed sheet: at(a, b) gives [point, normal] (and a flutter amount) for a to the right and b upwards, in metres from its middle */
  sheet(w, h, nx, ny, o, at) {
    const { brand = 0, bg, fg, logo = 'emblem', cloth = 0, turn = 0 } = o, [B, F] = BRANDS[brand], b = lin(bg ?? B), f = lin(fg ?? F), A = this.a, b0 = A.position.length / 3, W = turn ? h : w, H = turn ? w : h, z = [0, 0, 0, 0], sw = (r) => (turn ? [-r[1], r[0], r[2], -r[3]] : r); // turn: lettering runs upwards
    let L1 = z, P1 = z, L2 = z, P2 = z; const wa = wordA(brand);
    if (logo === 'emblem') { const s = Math.min(W, H) * (o.k ?? 0.86); L1 = emblem(brand); P1 = sw([0, 0, s, s]); }
    else if (logo === 'word') { const s = Math.min(W * (o.k ?? 0.84), H * 0.62 * wa); L1 = word(brand); P1 = sw([0, 0, s, s / wa]); }
    else if (logo === 'both' && brand === 6) { const s = Math.min(W * 0.5, H * 1.3); L1 = emblem(6); P1 = sw([0, 0, s, s]); }
    else if (logo === 'both' && MARK[brand]) { L1 = mark(brand); const as = L1[2] / L1[3], g = H * 0.22; let s = H * 0.66 / Math.max(1, as / 1.25), lw = H * 0.5 * wa; const f = Math.min(1, (W - H * 0.4) / (s * as + g + lw)); s *= f; lw *= f; const x0 = -(s * as + g + lw) / 2; P1 = sw([x0 + s * as / 2, 0, s * as, s]); L2 = word(brand); P2 = sw([x0 + s * as + g + lw / 2, 0, lw, lw / wa]); }
    else if (logo === 'both') { const s = H * 0.84, lw = Math.min(W - s - H * 0.35, H * 0.55 * wa), g = H * 0.1, x0 = -(s + g + lw) / 2; L1 = emblem(brand); P1 = sw([x0 + s / 2, 0, s, s]); L2 = word(brand); P2 = sw([x0 + s + g + lw / 2, 0, lw, lw / wa]); }
    else if (logo === 'pair') { const s = H * 0.8; L1 = emblem(brand); P1 = sw([-W * 0.27, 0, s, s]); L2 = emblem(brand); P2 = sw([W * 0.27, 0, s, s]); }
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const x = (i / nx - 0.5) * w, y = (j / ny - 0.5) * h, [p, n, fl = 0] = at(x, y); A.position.push(p.x, p.y, p.z); A.normal.push(n.x, n.y, n.z); A.aP.push(x, y, w, h); A.aL1.push(...L1); A.aP1.push(...P1); A.aL2.push(...L2); A.aP2.push(...P2); A.aB.push(...b, cloth); A.aF.push(...f, fl); }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = b0 + j * (nx + 1) + i; this.i.push(k, k + 1, k + nx + 2, k, k + nx + 2, k + nx + 1); }
    return this;
  }
  /** flat, upright, looking towards yaw */
  panel(x, y, z, yaw, w, h, o = {}) { const n = V(Math.sin(yaw), 0, Math.cos(yaw)), r = UP.clone().cross(n); return this.sheet(w, h, o.nx ?? 1, o.ny ?? 1, o, (a, b) => [V(x + r.x * a, y + b, z + r.z * a), n, o.flap ?? 0]); }
  build() {
    if (!this.i.length) return null; const g = new THREE.BufferGeometry(); for (const [k, l] of Object.entries(this.a)) g.setAttribute(k, new THREE.Float32BufferAttribute(l, k === 'position' || k === 'normal' ? 3 : 4)); g.setIndex(this.i); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, print(this.time, this.thru)); m.castShadow = m.receiveShadow = true; m.name = 'signs'; return m;
  }
}

/** parts of steel and plastic that carry the prints, merged at the end */
export class Props {
  constructor() { this.l = { dark: [], pale: [], wood: [] }; }
  box(k, w, h, d, x, y, z, yaw = 0) { const g = new THREE.BoxGeometry(w, h, d); if (yaw) g.rotateY(yaw); this.l[k].push(g.translate(x, y, z)); }
  rod(k, a, b, r, n = 8) { const A = V(...a), B = V(...b), L = A.distanceTo(B), g = new THREE.CylinderGeometry(r, r, L, n); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, B.clone().sub(A).normalize())); this.l[k].push(g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2)); }
  build(scene, merge) {
    const M = { dark: { color: 0x25282d, metalness: 0.45, roughness: 0.5 }, pale: { color: 0xb9bdc0, metalness: 0.6, roughness: 0.4 }, wood: { color: 0x9b7650, roughness: 0.8 } };
    for (const [k, l] of Object.entries(this.l)) if (l.length) { const m = new THREE.Mesh(merge(l), new THREE.MeshStandardMaterial(M[k])); m.castShadow = m.receiveShadow = true; scene.add(m); }
  }
}

/** a roadside hoarding: printed face, steel frame, catwalk, floodlights, one thick mast */
export function billboard(S, G, x, y, z, yaw, w, h, o) {
  const s = Math.sin(yaw), c = Math.cos(yaw), at = (a, d) => [x + c * a + s * d, z - s * a + c * d], bx = (k, bw, bh, bd, a, b, d) => { const [px, pz] = at(a, d); G.box(k, bw, bh, bd, px, y + b, pz, yaw); };
  S.panel(...((p) => [p[0], y, p[1]])(at(0, 0.02)), yaw, w, h, { logo: 'both', ...o });
  bx('dark', w + 0.3, h + 0.3, 0.3, 0, 0, -0.17); bx('dark', w + 0.3, 0.1, 0.9, 0, -h / 2 - 0.25, 0.45); for (let a = -w / 2; a <= w / 2 + 0.01; a += w / 4) { bx('dark', 0.05, 0.05, 1.1, a, h / 2 + 0.16, 0.5); bx('dark', 0.5, 0.12, 0.16, a, h / 2 + 0.12, 1.05); }
  const [mx, mz] = at(0, -0.7), top = y - h * 0.1; const m = new THREE.CylinderGeometry(0.42, 0.5, top, 14); G.l.dark.push(m.translate(mx, top / 2, mz)); bx('dark', w * 0.7, 0.36, 0.36, 0, -h * 0.2, -0.55); bx('dark', w * 0.7, 0.36, 0.36, 0, h * 0.2, -0.55);
}
/** a feather flag: bent pole, narrow cloth that flutters towards its free edge */
export function flag(S, G, x, z, yaw, o = {}) {
  const H = o.h ?? 4.6, w = 0.85, y0 = o.y ?? 0, s = Math.sin(yaw), c = Math.cos(yaw), n = V(s, 0, c), bend = (b) => 0.55 * Math.pow(Math.max(0, (b - 0.62) / 0.38), 2); // how far the tip leans over
  const pole = (t) => [x + c * bend(t), y0 + t * H, z - s * bend(t)]; for (let i = 0; i < 12; i++) G.rod('dark', pole(i / 12), pole((i + 1) / 12), 0.022 - 0.01 * i / 12, 6);
  const ch = H - 0.75; S.sheet(w, ch, 3, 14, { logo: 'word', turn: 1, k: 0.62, cloth: 0.7, ...o }, (a, b) => { const t = (0.75 + b + ch / 2) / H, f = a / w + 0.5, lean = bend(t), q = Math.pow(Math.max(0, (t - 0.8) / 0.2), 2), ww = w * (1 - 0.85 * q), py = y0 + t * H - f * 0.35 * q; const cut = t < 0.24 ? f * (0.24 - t) * 1.2 : 0; const X = lean + f * ww; return [V(x + c * X, py + cut, z - s * X), n, f * f * 0.06]; });
  G.box('dark', 0.5, 0.05, 0.12, x, y0 + 0.03, z, yaw); G.box('dark', 0.12, 0.05, 0.5, x, y0 + 0.03, z, yaw);
}
/** a 3 x 3 m folding tent with printed edges, back wall and a counter; yaw is where its front looks */
export function tent(S, G, x, z, yaw, o = {}) {
  const b = o.brand ?? 0, W = o.w ?? 3, D = 3, y1 = 2.15, ya = 3.25, s = Math.sin(yaw), c = Math.cos(yaw), at = (a, d) => [x + c * a + s * d, z - s * a + c * d], P = (a, y, d) => { const [px, pz] = at(a, d); return V(px, y, pz); };
  for (const a of [-1, 1]) for (const d of [-1, 1]) { const p = at(a * (W / 2 - 0.03), d * (D / 2 - 0.03)); G.box('dark', 0.05, y1 + 0.3, 0.05, p[0], (y1 + 0.3) / 2, p[1], yaw); G.box('dark', 0.24, 0.03, 0.24, p[0], 0.015, p[1], yaw); }
  const sides = [[W, 0, D / 2, 0], [D, W / 2, 0, Math.PI / 2], [W, 0, -D / 2, Math.PI], [D, -W / 2, 0, -Math.PI / 2]];
  for (const [w, ca, cd, r] of sides) {
    const ry = yaw + r, n = V(Math.sin(ry), 0, Math.cos(ry)), t = UP.clone().cross(n), [mx, mz] = at(ca, cd), nn = n.clone().multiplyScalar(ya - y1 - 0.3).add(V(0, r % Math.PI ? W / 2 : D / 2, 0)).normalize();
    S.sheet(w, 0.3, 4, 1, { brand: b, logo: 'word', k: 0.5, cloth: 0.7 }, (a, q) => [V(mx + t.x * a, y1 + 0.15 + q, mz + t.z * a), n, 0.006 * (q < 0 ? 1 : 0)]);
    S.sheet(w, 1, 6, 5, { brand: b, logo: 'none', cloth: 0.7 }, (a, q) => { const f = q + 0.5, k = 1 - f, sag = -0.16 * f * k * 2.2; return [V(mx + (x - mx) * f + t.x * a * k, y1 + 0.3 + (ya - y1 - 0.3) * f + sag, mz + (z - mz) * f + t.z * a * k), nn]; });
  }
  { const [bx, bz] = at(0, -D / 2 + 0.04), n = V(s, 0, c), t = UP.clone().cross(n); S.sheet(W - 0.1, y1, 6, 2, { brand: b, logo: 'emblem', k: 0.7, cloth: 0.7 }, (a, q) => [V(bx + t.x * a, y1 / 2 + 0.05 + q, bz + t.z * a), n]); }
  { const [tx, tz] = at(0.25, 0.75), n = V(s, 0, c), t = UP.clone().cross(n); G.box('dark', 1.9, 0.04, 0.72, tx, 0.94, tz, yaw); const f = at(0.25, 0.75 + 0.37); S.sheet(1.9, 0.9, 4, 1, { brand: (b + 3) % 8, logo: 'word', k: 0.6, cloth: 0.7 }, (a, q) => [V(f[0] + t.x * a, 0.48 + q, f[1] + t.z * a), n]); for (const [a, w, h] of [[-0.6, 0.3, 0.22], [0.05, 0.42, 0.14], [0.6, 0.24, 0.3]]) { const p = at(0.25 + a, 0.7); G.box(h > 0.2 ? 'dark' : 'pale', w, h, 0.26, p[0], 0.96 + h / 2, p[1], yaw + a * 0.4); } }
  for (const [a, d, q] of [[-W / 2 + 0.5, -0.7, 0.3], [W / 2 - 0.5, -0.9, -0.2]]) { const p = at(a, d); G.box('wood', 0.6, 0.42, 0.5, p[0], 0.21, p[1], yaw + q); }
}
