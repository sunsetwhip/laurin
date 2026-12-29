// Bikepark and bike school: shaped earth, meadow, mountains, forest, a chairlift and banners.
import * as THREE from 'three';
import * as P from './park.js';
import { rng, smoothstep, fbm, noise2, clamp } from './noise.js';
import { terrainMaterial } from './terrain.js';
import { yard } from './yard.js';
import { school, schoolYard } from './school.js';
import { meadow } from './meadow.js';
import { grass, bushes, shape, leafMaterial, woods } from './plants.js';
import { triMaterial } from './mats.js';
import { boardMaterial, timber } from './boards.js';
import { image } from './tex.js';
import { mergeGeos } from './build.js';
import { scatter, rockShape, pick } from './worldtrail.js';
import { landMesh, landMaterial, landWoods, LAND_TOL } from './landview.js';
import { meadowFence } from './rims.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), sh = (m) => { m.castShadow = m.receiveShadow = true; return m; };
/** share of bare earth on the flat ground */
export function bare(x, z) {
  let w = 0; for (const [x0, x1, z0, z1, k] of P.MAP.lanes || []) { const d = Math.max(x0 - x, x - x1, z0 - z, z - z1) + noise2(x * 0.13 + 7, z * 0.13) * 0.9; if (d < 1.6) w = Math.max(w, k * smoothstep(1.6, -0.9, d)); }
  for (const o of P.OBS) { if (o.mat !== 'dirt' || x < o.bb.x0 - 2 || x > o.bb.x1 + 2 || z < o.bb.z0 - 2 || z > o.bb.z1 + 2) continue; const [u, v] = o.toLocal(x, z); if (o.wt) w = Math.max(w, o.wt(u, v)); }
  return w;
}
// place across the riding line, -1..1 on it: the same everywhere (hill, flat, jumps), so tyre marks run through without a seam; every second line is mirrored, which keeps the value steady between two of them
let LINES = null, LFOR = null;
export function across(x) {
  if (LFOR !== P.MAP.id) { LFOR = P.MAP.id; const L = []; for (const o of P.OBS) if (o.kind === 'mound' && o.w < 9 && Math.abs(Math.sin(o.yaw)) < 0.02) { const q = L.find((l) => Math.abs(l.x - o.x) < 1.5); if (q) q.h = Math.max(q.h, o.w / 2); else L.push({ x: o.x, h: o.w / 2 }); } LINES = L.sort((a, b) => a.x - b.x); }
  let b = null, i = 0; LINES.forEach((l, k) => { const d = Math.abs(x - l.x); if (!b || d < b) { b = d; i = k; } }); if (b === null) return 0.7; const l = LINES[i]; return clamp((x - l.x) / l.h, -1.3, 1.3) * (i & 1 ? -1 : 1);
}
function gridGeo(us, vs, f, a) { // f(u, v) -> [x, y, z], a(u, v) -> aT; quads with only sunken corners are dropped
  const n = us.length * vs.length, W = vs.length, pos = new Float32Array(n * 3), at = new Float32Array(n * 3), low = new Uint8Array(n), ix = [];
  us.forEach((u, i) => vs.forEach((v, j) => { const k = i * W + j, p = f(u, v); pos[k * 3] = p[0]; pos[k * 3 + 1] = p[1]; pos[k * 3 + 2] = p[2]; at.set(a(u, v), k * 3); low[k] = p[3] ? 1 : 0; }));
  for (let i = 0; i < us.length - 1; i++) for (let j = 0; j < W - 1; j++) { const k = i * W + j; if (low[k] && low[k + 1] && low[k + W] && low[k + W + 1]) continue; ix.push(k, k + W, k + 1, k + 1, k + W, k + W + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aT', new THREE.BufferAttribute(at, 3)); g.setIndex(ix); g.computeVertexNormals();
  const N = g.attributes.normal; let up = 0; for (let i = 0; i < n; i++) up += N.getY(i); if (up < 0) { for (let i = 0; i < N.array.length; i++) N.array[i] *= -1; for (let i = 0; i < ix.length; i += 3) { const t = ix[i + 1]; ix[i + 1] = ix[i + 2]; ix[i + 2] = t; } g.setIndex(ix); } return g;
}
const seq = (a, b, s) => { const n = Math.max(1, Math.round((b - a) / s)); return Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n); };

// level ground: small squares only where the wear of the soil changes, large ones elsewhere. A large square next to small ones is cut into a fan that uses all their corners, so no gap can open
export function flatGeo(x0, x1, z0, z1, s, miss) {
  const M = 16, nx = Math.round((x1 - x0) / s), nz = Math.round((z1 - z0) / s), W = nx + 1, X = (i) => x0 + (x1 - x0) * i / nx, Z = (j) => z0 + (z1 - z0) * j / nz, w = new Float32Array(W * (nz + 1)), ac = new Float32Array(W), used = new Uint8Array(W * (nz + 1)), leaves = [];
  for (let i = 0; i <= nx; i++) ac[i] = across(X(i)); for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) w[j * W + i] = bare(X(i), Z(j));
  const plain = (a, b, c, d) => { const q = w[c * W + a], r = w[c * W + b], t = w[d * W + a], v = w[d * W + b]; for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) { const f = (i - a) / (b - a), g = (j - c) / (d - c), h = w[j * W + i]; if (Math.abs((q + (r - q) * f) * (1 - g) + (t + (v - t) * f) * g - h) > miss || (h > 0.02 && Math.abs(ac[a] + (ac[b] - ac[a]) * f - ac[i]) > 0.05)) return false; } return true; };
  // how far the wear bends along the rows and along the columns: only the direction that bends more is halved, which leaves long pieces along the lanes
  const bend = (a, b, c, d) => { let x = 0, z = 0; for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) { const f = (i - a) / (b - a), g = (j - c) / (d - c), h = w[j * W + i], l = w[j * W + a], r = w[j * W + b], t = w[c * W + i], v = w[d * W + i]; x = Math.max(x, Math.abs(l + (r - l) * f - h), h > 0.02 ? Math.abs(ac[a] + (ac[b] - ac[a]) * f - ac[i]) * miss / 0.05 : 0); z = Math.max(z, Math.abs(t + (v - t) * g - h)); } return x - z; };
  const cut = (a, b, c, d) => { if ((b - a < 2 && d - c < 2) || plain(a, b, c, d)) { leaves.push([a, b, c, d]); for (const j of [c, d]) for (const i of [a, b]) used[j * W + i] = 1; return; } const alongX = d - c < 2 || (b - a > 1 && bend(a, b, c, d) > 0); if (alongX) { const m = (a + b) >> 1; cut(a, m, c, d); cut(m, b, c, d); } else { const n = (c + d) >> 1; cut(a, b, c, n); cut(a, b, n, d); } };
  for (let c = 0; c < nz; c += M) for (let a = 0; a < nx; a += M) cut(a, Math.min(nx, a + M), c, Math.min(nz, c + M));
  const pos = [], at = [], nor = [], ix = [], id = new Map(), put = (x, z, t, u) => { pos.push(x, 0, z); at.push(t, u, z); nor.push(0, 1, 0); return pos.length / 3 - 1; }, corner = (i, j) => { const k = j * W + i; let v = id.get(k); if (v === undefined) id.set(k, v = put(X(i), Z(j), w[k], ac[i])); return v; };
  for (const [a, b, c, d] of leaves) {
    const ring = []; for (let i = a; i < b; i++) if (used[c * W + i]) ring.push(corner(i, c)); for (let j = c; j < d; j++) if (used[j * W + b]) ring.push(corner(b, j)); for (let i = b; i > a; i--) if (used[d * W + i]) ring.push(corner(i, d)); for (let j = d; j > c; j--) if (used[j * W + a]) ring.push(corner(a, j));
    if (ring.length === 4) { ix.push(ring[0], ring[2], ring[1], ring[0], ring[3], ring[2]); continue; }
    const x = (X(a) + X(b)) / 2, z = (Z(c) + Z(d)) / 2, m = put(x, z, bare(x, z), across(x)); for (let k = 0; k < ring.length; k++) ix.push(m, ring[(k + 1) % ring.length], ring[k]);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(ix); return g;
}

function earth(group, mat, Q) {
  const low = Q === 'low', mid = Q === 'mid';
  for (const o of P.OBS) {
    if (o.kind === 'mound') {
      const us = []; for (const p of o.prof.samples(0, low ? 0.006 : mid ? 0.003 : 0.0012)) if (!us.length || p.u - us[us.length - 1] > 0.008) us.push(p.u); { const r = []; us.forEach((u, i) => { if (i) { const d = u - us[i - 1], m = Math.ceil(d / 0.7); for (let k = 1; k < m; k++) r.push(us[i - 1] + d * k / m); } r.push(u); }); us.length = 0; us.push(...r); }
      const h = o.w / 2, half = [0, ...seq(0, h, low ? 1.4 : 0.8).slice(1), ...[0.12, 0.26, 0.42, 0.62].map((d) => h + d), ...seq(h + 0.62, o.ext, low ? 0.9 : 0.45).slice(1)], vs = [...half.slice(1).reverse().map((v) => -v), ...half], big = o.w > 30;
      const g = gridGeo(us, vs, (u, v) => { const y = o.raw(u, v), [x, z] = o.toWorld(u, v), r = y > 0.25 ? noise2(x * 1.9, z * 1.9) * 0.012 : 0; return [x, Math.max(y, -0.12) + (Math.abs(v) > h + 0.3 ? r * 4 : 0), z, y < -0.02]; },
        (u, v) => { const d = Math.abs(v) - h, [x, z] = o.toWorld(u, v); const t = big ? Math.max(o.name === 'Dirt Quarter' ? 0.9 * smoothstep(5, 3.6, u) : 0, bare(x, z)) : 1; return [t * (1 - smoothstep(0.35, 1.5, d) * 0.62) * (o.name === 'Starthügel' && u < 4.5 ? 0.15 : 1), big ? across(x) : clamp(v / h, -2, 2), z]; });
      group.add(sh(new THREE.Mesh(g, mat)));
    } else if (o.kind === 'field') {
      const s = low ? 0.42 : mid ? 0.31 : 0.24, g = gridGeo(seq(o.u0, o.u1, s), seq(o.v0, o.v1, s), (u, v) => { const y = o.raw(u, v), [x, z] = o.toWorld(u, v); return [x, Math.max(y, -0.1), z, y < -0.005]; }, (u, v) => { const [, z] = o.toWorld(u, v); return [Math.max(o.wt(u, v), 0), o.name === 'Pumptrack' ? 0.1 : clamp(v / 3, -1, 1) * 0.8, z]; }); group.add(sh(new THREE.Mesh(g, mat)));
    }
  }
}
// the way of the chairlift up the hill stays free of trees
const aisle = (x, z) => Math.abs(x - (P.BOUNDS.x1 + 13 + (P.BOUNDS.z0 + 34 - z) * 0.17)) < 8 && z < P.BOUNDS.z0 + 48;
function country(group, near, Q, time, from) {
  const b = P.BOUNDS, m = 4, s = Q === 'low' ? 1.2 : 0.8, inner = flatGeo(b.x0 - m, b.x1 + m, b.z0 - m, b.z1 + m, s, Q === 'low' ? 0.09 : Q === 'mid' ? 0.06 : 0.035); const fl = sh(new THREE.Mesh(inner, near)); fl.castShadow = false; group.add(fl);
  const R = 164, lines = (a, c) => { const o = []; let d = 0, st = 1.6; while (d < R - 3) { o.push(d); d += st; st *= Q === 'low' ? 1.11 : 1.08; } o.push(R); const mid = seq(a, c, 6); return [...o.slice(1).reverse().map((v) => a - v), ...mid, ...o.slice(1).map((v) => c + v)]; };
  const X = lines(b.x0 - m, b.x1 + m), Z = lines(b.z0 - m, b.z1 + m), W = X.length, pos = new Float32Array(W * Z.length * 3), at = new Float32Array(W * Z.length * 3), ix = [];
  Z.forEach((z, j) => X.forEach((x, i) => { const k = (j * W + i) * 3; pos[k] = x; pos[k + 1] = P.heightAt(x, z); pos[k + 2] = z; at[k + 2] = 1; }));
  for (let j = 0; j < Z.length - 1; j++) for (let i = 0; i < W - 1; i++) { if (X[i] >= b.x0 - m - 0.1 && X[i + 1] <= b.x1 + m + 0.1 && Z[j] >= b.z0 - m - 0.1 && Z[j + 1] <= b.z1 + m + 0.1) continue; const k = j * W + i; ix.push(k, k + W, k + 1, k + 1, k + W, k + W + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('aT', new THREE.BufferAttribute(at, 3)); g.setIndex(ix); g.computeVertexNormals(); const me = new THREE.Mesh(g, near); me.receiveShadow = true; me.frustumCulled = false; group.add(me);
  const C = P.COUNTRY, e = m + R - 7, small = Q === 'low' || Q === 'mid', o = { tile: C.tile, ox: C.ox, oz: C.oz, k: C.k, trees: 260, snow: 395, cx: (b.x0 + b.x1) / 2, cz: (b.z0 + b.z1) / 2, hole: { x0: b.x0 - e, x1: b.x1 + e, z0: b.z0 - e, z1: b.z1 + e }, height: P.heightAt, rest: C.rest, r: C.r, cell: small ? 16 : 8, n: small ? 512 : 1024, tol: LAND_TOL[Q], time, from, skip: aisle };
  landMesh(group, landMaterial('alpine', o), o); landWoods(group, 'alpine', Q, o);
}
function lift(group, time) { // chairlift up the mountain: pylons, cables, chairs that really travel
  const A = V(P.BOUNDS.x1 + 13, 0, P.BOUNDS.z0 + 34), B = V(P.BOUNDS.x1 + 92, 0, P.BOUNDS.z0 - 430), n = 9, side = V(B.z - A.z, 0, -(B.x - A.x)).normalize(), steel = new THREE.MeshStandardMaterial({ color: 0x8d9499, metalness: 0.7, roughness: 0.5 }), dark = new THREE.MeshStandardMaterial({ color: 0x24282c, metalness: 0.5, roughness: 0.5 }), parts = [], tops = [];
  for (let i = 0; i < n; i++) { const p = A.clone().lerp(B, i / (n - 1)), y = P.heightAt(p.x, p.z), H = i === 0 ? 6 : 11; tops.push(V(p.x, y + H, p.z)); parts.push(new THREE.CylinderGeometry(0.22, 0.42, H + 1.5, 14).translate(p.x, y + H / 2 - 0.75, p.z)); const arm = new THREE.BoxGeometry(5.4, 0.3, 0.34); arm.rotateY(Math.atan2(-side.z, side.x)); arm.translate(p.x, y + H, p.z); parts.push(arm); for (const s of [-1, 1]) { const w = new THREE.BoxGeometry(0.16, 0.24, 2.2); w.rotateY(Math.atan2(B.x - A.x, B.z - A.z)); w.translate(p.x + side.x * 2.5 * s, y + H + 0.25, p.z + side.z * 2.5 * s); parts.push(w); } if (y < 40) P.addSolid({ x: p.x, z: p.z, r: 0.5, h: 20 }); }
  group.add(sh(new THREE.Mesh(mergeGeos(parts), steel)));
  const at = (t, s, o) => { const q = clamp(t, 0, 0.99999) * (n - 1), i = Math.floor(q), f = q - i; o.lerpVectors(tops[i], tops[i + 1], f); o.y -= Math.sin(f * Math.PI) * 1.1 - 0.4; return o.addScaledVector(side, 2.5 * s); }, v = V();
  for (const s of [-1, 1]) { const c = []; for (let i = 0; i <= 96; i++) c.push(at(i / 96, s, V())); const me = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(c), 192, 0.028, 5), dark); group.add(me); }
  const st = tops[0], hut = [new THREE.BoxGeometry(7.6, 0.5, 6.4).translate(0, 0.6, 0), new THREE.CylinderGeometry(2.4, 2.4, 0.24, 40)]; const hy = P.heightAt(A.x, A.z), roof = new THREE.BoxGeometry(7.4, 1.5, 7.2); roof.rotateY(Math.atan2(B.x - A.x, B.z - A.z)); roof.translate(st.x, st.y + 1.3, st.z); hut[1].rotateY(0.2).translate(st.x, st.y + 0.36, st.z);
  group.add(sh(new THREE.Mesh(roof, new THREE.MeshPhysicalMaterial({ color: 0xc23a26, roughness: 0.4, clearcoat: 0.5 }))), sh(new THREE.Mesh(hut[1], steel)));
  { const q = V(A.x - 5.2, 0, A.z + 5), y = P.heightAt(q.x, q.z), g = timber(3.4, 2.7, 2.8, 0.4).translate(q.x, y + 1.3, q.z), r = new THREE.BoxGeometry(4, 0.16, 3.5).rotateZ(0.09).translate(q.x, y + 2.75, q.z), w = new THREE.BoxGeometry(2, 0.95, 0.06).translate(q.x, y + 1.65, q.z + 1.41); group.add(sh(new THREE.Mesh(g, boardMaterial({ bw: 0.3 }))), sh(new THREE.Mesh(r, dark)), new THREE.Mesh(w, new THREE.MeshPhysicalMaterial({ color: 0x0c1418, roughness: 0.05, metalness: 0.2 }))); P.addSolid({ x: q.x, z: q.z, r: 2.1, h: 3 }); }
  // chair: hanger, seat, back, footrest
  const tube = (pts, r) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(...p)), false, 'catmullrom', 0.2), 24, r, 7), ch = mergeGeos([tube([[0, 0, 0], [0.0, -0.6, -0.42], [0, -1.7, -0.5], [0, -2.2, -0.44]], 0.032), tube([[-0.95, -2.2, -0.44], [0.95, -2.2, -0.44]], 0.03), tube([[-0.95, -2.2, -0.44], [-1, -2.75, -0.38], [-1, -2.85, 0.1]], 0.024), tube([[0.95, -2.2, -0.44], [1, -2.75, -0.38], [1, -2.85, 0.1]], 0.024), new THREE.BoxGeometry(2, 0.07, 0.5).translate(0, -2.8, -0.1), new THREE.BoxGeometry(2, 0.5, 0.06).rotateX(-0.15).translate(0, -2.42, -0.4)]);
  const N = 30, im = new THREE.InstancedMesh(ch, new THREE.MeshStandardMaterial({ color: 0x2b3036, metalness: 0.5, roughness: 0.45 }), N * 2), M = new THREE.Matrix4(), q = new THREE.Quaternion(), yaw = Math.atan2(B.x - A.x, B.z - A.z), one = V(1, 1, 1), up = V(0, 1, 0), e = new THREE.Euler(); im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; group.add(im);
  return () => { const t = time.value * 0.0052; for (let i = 0; i < N * 2; i++) { const s = i < N ? -1 : 1; let f = (i % N) / N + (s < 0 ? t : -t); f -= Math.floor(f); at(f, s, v); q.setFromEuler(e.set(Math.sin(time.value * 1.1 + i * 2.3) * 0.02, yaw + (s < 0 ? 0 : Math.PI), 0)); im.setMatrixAt(i, M.compose(v, q, one)); } im.instanceMatrix.needsUpdate = true; };
}
export function buildDirt(root, time, Q) {
  const b = P.BOUNDS, R = rng(23), group = root, small = Q === 'low' || Q === 'mid', near = terrainMaterial('park'), tut = P.MAP.id === 'biketut'; country(group, near, Q, time, tut ? 96 : 26); earth(group, near, Q);
  const out = (x, z) => Math.max(b.x0 - x, x - b.x1, b.z0 - z, z - b.z1), ticks = [];
  // forest around the meadow, thicker up the hill
  const list = [], st = Q === 'low' ? 9.5 : Q === 'mid' ? 8 : 6.8, L = tut ? 60 : 130; for (let z = b.z0 - L * 1.5; z < b.z1 + 90; z += st) for (let x = b.x0 - L; x < b.x1 + L; x += st) {
    const px = x + (R() - 0.5) * st * 0.9, pz = z + (R() - 0.5) * st * 0.9, d = out(px, pz); if (d < 7) continue; if (aisle(px, pz) || (tut && ((px < 0 && px > -27 && ((pz > -4 && pz < 26) || pz > b.z1 - 32)) || (Math.abs(px) < 15 && pz > b.z1)) && pz < b.z1 + 26)) continue; // sun on the start and the finish
    const dens = smoothstep(-0.12, 0.24, fbm(px * 0.014 + 5, pz * 0.014, 3) + (pz < b.z0 ? 0.2 : 0.08) + (tut ? 0.05 : 0) - (pz > b.z1 ? 0.14 : 0)) * smoothstep(4, 13, d) * 1.25; if (R() > dens * 0.85) continue; list.push([px, pz, pick({ fir: 0.5, beech: 0.28, oak: 0.17, pine: 0.05 }, R()), 0.9 + R() * 0.75, d]); }
  woods(group, list, time, Q);
  { const big = [], little = [], mat = triMaterial('rock', { scale: 0.33, color: 0xf0eee8, kind: 'plain', normal: 1.3 }); for (let i = 0; i < (small ? 120 : 260); i++) { const x = b.x0 - 40 + R() * (b.x1 - b.x0 + 80), z = b.z0 - 50 + R() * (b.z1 - b.z0 + 90), d = out(x, z); if (d < 2) { if (bare(x, z) > 0.1 || Math.abs(P.heightAt(x, z)) > 0.01 || R() < 0.4) continue; const f = 0.04 + R() * 0.09; little.push([x, -f * 0.2, z, f, f, f, R() * 6, R() - 0.5]); } else { const f = 0.25 + R() * R() * 1.5, y = P.heightAt(x, z); const q = [x, y - f * 0.2, z, f, f * (0.7 + R() * 0.4), f, R() * 6, (R() - 0.5) * 0.4]; if (d > 2.3 + f) big.push(q); } }
    for (const o of P.OBS) if (o.kind === 'mound') for (let i = 0; i < o.prof.len * 4; i++) { const u = R() * o.prof.len, v = (R() < 0.5 ? -1 : 1) * (o.w / 2 + 0.5 + R() * o.H * 1.2), [x, z] = o.toWorld(u, v), f = 0.02 + R() * R() * 0.09; little.push([x, P.heightAt(x, z) - f * 0.2, z, f, f, f, R() * 6, R() - 0.5]); }
    ticks.push(scatter(group, [1, 2, 3].map((s) => [rockShape(s * 7, small ? 2 : 3)]), [mat], big, 220, { kinds: 3, tile: 40 }), scatter(group, [4, 5].map((s) => [rockShape(s * 7, 1)]), [mat], little, small ? 26 : 45, { kinds: 2, tile: 26 })); }
  { const it = [], map = image('bush.webp'); for (let i = 0; i < (small ? 90 : 220); i++) { const x = b.x0 - 26 + R() * (b.x1 - b.x0 + 52), z = b.z0 - 26 + R() * (b.z1 - b.z0 + 52); if (out(x, z) < 4) continue; const y = P.heightAt(x, z), f = 0.8 + R() * 1.2; it.push([x, y - 0.05, z, f, f * (0.8 + R() * 0.3), f, R() * 6.3, 0]); } ticks.push(scatter(group, [shape(small ? 'Bush2' : 'Bush0')], [new THREE.MeshStandardMaterial({ map: image('oakbark.webp'), roughness: 0.95 }), leafMaterial(map, time, 0.03, 0.1, { color: 0xeaf0d8, ctr: [0, 0.5, 0], glow: 0.5 })], it, small ? 60 : 110, { leaf: 1, map, time, tile: 30 })); }
  const onDirt = (x, z, y) => { if (y > 0.02 && out(x, z) < 0) for (const o of P.OBS) { if (x < o.bb.x0 || x > o.bb.x1 || z < o.bb.z0 || z > o.bb.z1) continue; const [u, v] = o.toLocal(x, z); if (o.kind !== 'mound' || (o.w > 30 ? (o.name === 'Starthügel' ? u > 3.8 && u < 26 && bare(x, z) > 0.12 : u < 9) : Math.abs(v) < o.w / 2 + 0.9)) return true; } return false; };
  ticks.push(grass(group, time, tut ? 100000 : 150000, (r) => { const m = 13, x = b.x0 - m + r() * (b.x1 - b.x0 + m * 2), z = b.z0 - m + r() * (b.z1 - b.z0 + m * 2), w = bare(x, z); if (r() < w * 1.7 || fbm(x * 0.16, z * 0.16, 2) < r() * 0.5 - 0.22 - (w > 0.02 ? 0.5 : 0)) return null; const y = P.heightAt(x, z); if (onDirt(x, z, y)) return null; return [x, z, y - 0.03]; }, Q, { sets: [['Tuft', 'tuft.webp', 0.72, 0.95], ['TuftDry', 'tuft.webp', 0.14, 0.85], ['Tall', 'tall.webp', 0.14, 0.6]] }));
  { const m = 30; ticks.push(meadow(group, time, Q, { kind: 'park', len: 0.2, x0: b.x0 - m, z0: b.z0 - m, x1: b.x1 + m, z1: b.z1 + m, res: tut ? 0.6 : 0.5, at: (x, z) => { const y = P.heightAt(x, z); return [y, onDirt(x, z, y) ? 0 : clamp(1 - bare(x, z) * 2.4, 0, 1)]; } })); }
  ticks.push(lift(group, time)); meadowFence(group);
  const fl = [[-44, -57], [21.4, -28], [-30.4, -30], [3.4, -36], [2.6, 4], [20.9, 23.5], [21.4, 48], [-14.6, -26], [-14.7, 20], [-44, 6], [-30.4, 44], [-30.4, 8], [2.6, 46]]; if (tut) school(group, time, Q); yard(group, time, tut ? schoolYard() : { platforms: true, flags: fl, tower: [2.6, -10, Math.PI, 5], tents: [[23.5, -58, -Math.PI / 2, 3], [23.5, -62.5, -Math.PI / 2, 0], [-46.5, 66, Math.PI / 2, 7]],
    barriers: [[20.9, -52, 20.9, -31.2], [20.9, 6, 20.9, 19.4], [20.9, 28, 20.9, 44], [-45.4, -52, -45.4, -28], [-45.4, 16, -45.4, 40], [2.6, 12, 2.6, 28], [-14.7, 26, -14.7, 42]] });
  return { ticks, out: [0.15, 0.17, 0.07] };
}
