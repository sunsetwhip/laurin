// Blown-up arches over start, checkpoints and finish, held by ropes and sandbags.
import * as THREE from 'three';
import * as P from './park.js';
import { signTex } from './textures.js';
import { mergeGeos } from './build.js';
import { Signs } from './signs.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), sh = (m) => { m.castShadow = m.receiveShadow = true; return m; };
// a filled sack: bulging, with soft corners
const bag = () => { const g = new THREE.SphereGeometry(1, 16, 10), p = g.attributes.position, k = (v, e) => Math.sign(v) * Math.abs(v) ** e; for (let i = 0; i < p.count; i++) p.setXYZ(i, k(p.getX(i), 0.55) * 0.3, k(p.getY(i), 0.8) * 0.1, k(p.getZ(i), 0.6) * 0.17); g.computeVertexNormals(); return g; };
let mats = null; export function resetArch() { mats = null; }
/** x, y, z, yaw: middle of the line on the ground, looking along the ride; hw: free half width; H: height of the upper tube's middle; r: tube; foot(l): ground height at the side offset l */
export function arch(group, { x, y, z, yaw, hw, H, r, col, text, brand = 0, foot }) {
  const L = hw + r, c = 1.05 + r * 0.6, g = new THREE.Group(), low = (l) => Math.min(foot(l - r * 0.8), foot(l), foot(l + r * 0.8)) - y - 0.16, y0 = low(-L), y1 = low(L), path = [], up = Math.max(4, Math.round((H - c) / 0.35)), arc = 8, top = Math.max(4, Math.round((L - c) * 2 / 0.5));
  for (let i = 0; i <= up; i++) path.push([L, y1 + (H - c - y1) * i / up]); for (let i = 1; i <= arc; i++) { const a = i / arc * Math.PI / 2; path.push([L - c + Math.cos(a) * c, H - c + Math.sin(a) * c]); }
  for (let i = 1; i <= top; i++) path.push([L - c - (L - c) * 2 * i / top, H]); for (let i = 1; i <= arc; i++) { const a = Math.PI / 2 + i / arc * Math.PI / 2; path.push([-L + c + Math.cos(a) * c, H - c + Math.sin(a) * c]); } for (let i = 1; i <= up; i++) path.push([-L, H - c + (y0 - H + c) * i / up]);
  const S = 22, pos = [], ix = [], n = path.length; let d = 0;
  for (let i = 0; i < n; i++) { const a = path[Math.max(0, i - 1)], b = path[Math.min(n - 1, i + 1)], tl = Math.hypot(b[0] - a[0], b[1] - a[1]), tx = (b[0] - a[0]) / tl, ty = (b[1] - a[1]) / tl, nx = ty, ny = -tx; if (i) d += Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]);
    const flat = i > up + arc && i < up + arc + top, R = r * (flat ? 1 : 1 - 0.035 * Math.pow(Math.abs(Math.cos(d * Math.PI / 1.15)), 10)) * (i === 0 || i === n - 1 ? 0.9 : 1); // seams pull the cloth in
    for (let j = 0; j <= S; j++) { const q = j / S * 6.28319; pos.push(path[i][0] - nx * Math.cos(q) * R, path[i][1] - ny * Math.cos(q) * R, Math.sin(q) * R); } }
  for (let i = 0; i < n - 1; i++) for (let j = 0; j < S; j++) { const a = i * (S + 1) + j, b = a + S + 1; ix.push(a, b, a + 1, a + 1, b, b + 1); }
  const tube = new THREE.BufferGeometry(); tube.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); tube.setIndex(ix); tube.computeVertexNormals(); { const N = tube.attributes.normal, k = (S + 1) * (up >> 1); if (N.getX(k) * (pos[k * 3] - path[up >> 1][0]) + N.getZ(k) * pos[k * 3 + 2] < 0) { for (let i = 0; i < N.array.length; i++) N.array[i] *= -1; for (let i = 0; i < ix.length; i += 3) [ix[i + 1], ix[i + 2]] = [ix[i + 2], ix[i + 1]]; tube.setIndex(ix); } }
  mats ||= { dark: new THREE.MeshStandardMaterial({ color: 0x4b5058, roughness: 0.9 }), rope: new THREE.MeshStandardMaterial({ color: 0xe9e5da, roughness: 0.9 }) };
  g.add(sh(new THREE.Mesh(tube, new THREE.MeshStandardMaterial({ color: col, roughness: 0.52 }))));
  // the word wraps around the upper tube, on both sides
  const W = (L - c) * 2 + 0.3, h = r * 1.75, R = r + 0.012, tex = signTex([{ t: text, s: Math.min(250, 256 * W / h / Math.max(3.2, text.length) * 1.75), y: 0.55 }], [col, col].map((q) => '#' + new THREE.Color(q).getHexString()), '#ffffff', Math.min(2048, Math.round(256 * W / h)), 256), cloth = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.52 });
  for (const f of [-1, 1]) { const p = [], u = [], nn = [], id = [], M = 12; for (let j = 0; j <= M; j++) { const a = (j / M - 0.5) * h / R; for (const e of [0, 1]) { p.push(f * (e - 0.5) * W, H + Math.sin(a) * R, f * Math.cos(a) * R); nn.push(0, Math.sin(a), f * Math.cos(a)); u.push(e, j / M); } }
    for (let j = 0; j < M; j++) { const k = j * 2; id.push(k, k + 1, k + 3, k, k + 3, k + 2); }
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(nn, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(u, 2)); q.setIndex(id); const m = new THREE.Mesh(q, cloth); m.receiveShadow = true; m.name = 'archword'; g.add(m); }
  // brand words up the legs
  const Z = new Signs({ value: 0 }, 0), lh = Math.min(2.5, H - c - Math.max(y0, y1) - 0.7), yy = (l) => (l > 0 ? y1 : y0) + 0.6 + lh / 2;
  for (const f of [-1, 1]) for (const l of [-L, L]) Z.sheet(r * 1.25, lh, 5, 1, { brand, bg: col, fg: 0xffffff, logo: 'word', turn: 1, k: 0.9, cloth: 0.25 }, (a, b) => { const t = a / R; return [V(l + f * Math.sin(t) * R, yy(l) + b, f * Math.cos(t) * R), V(f * Math.sin(t), 0, f * Math.cos(t))]; });
  g.add(Z.build());
  const bags = [], ropes = []; for (const l of [-L, L]) { for (const f of [-1, 1]) { bags.push(bag().rotateY(f * l > 0 ? 0.14 : -0.1).translate(l + Math.sign(l) * 0.06, foot(l) - y + 0.075, f * (r + 0.13))); const A = V(l - Math.sign(l) * 0.2, H - 0.2, f * r * 0.7), B = V(l + Math.sign(l) * 2.1, foot(l + Math.sign(l) * 2.1) - y, f * 1.9), D = B.clone().sub(A), q = new THREE.CylinderGeometry(0.011, 0.011, D.length(), 5); q.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), D.clone().normalize())); q.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2); ropes.push(q); } }
  g.add(sh(new THREE.Mesh(mergeGeos(bags), mats.dark)), sh(new THREE.Mesh(mergeGeos(ropes), mats.rope)));
  g.position.set(x, y, z); g.rotation.y = yaw; group.add(g); const cy = Math.cos(yaw), sy = Math.sin(yaw); for (const l of [-L, L]) P.addSolid({ x: x + cy * l, z: z - sy * l, r: r, h: y + H, soft: [-Math.sign(l) * cy, Math.sign(l) * sy] });
}
