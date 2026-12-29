// Painted emblems: laid onto the real surfaces (they follow curved ramps), worn by wheels, all in one mesh.
import * as THREE from 'three';
import * as P from './park.js';
import { SURF, logos, wear, lin } from './surf.js';
import { LOOKS } from './looks.js';
import { towers } from './deco.js';

const UP = new THREE.Vector3(0, 1, 0), V = (x, y, z) => new THREE.Vector3(x, y, z);
const LIFT = 0.005;

export class Sheet {
  constructor() { this.p = []; this.n = []; this.t = []; this.c = []; this.i = []; this.count = 0; }
  /** at(a, b) gives [point, normal] for a to the right and b upwards, both in metres from the middle */
  add(logo, size, col, nx, ny, at) {
    const u0 = (logo % 4) / 4, v0 = 1 - ((logo >> 2) + 1) / 4, b0 = this.p.length / 3;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const a = i / nx, b = j / ny, [p, n] = at((a - 0.5) * size, (b - 0.5) * size); this.p.push(p.x + n.x * LIFT, p.y + n.y * LIFT, p.z + n.z * LIFT); this.n.push(n.x, n.y, n.z); this.t.push(u0 + (0.006 + a * 0.988) / 4, v0 + (0.006 + b * 0.988) / 4); this.c.push(...col); }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const k = b0 + j * (nx + 1) + i; this.i.push(k, k + 1, k + nx + 2, k, k + nx + 2, k + nx + 1); }
    this.count++;
  }
  build() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.t, 2)); g.setAttribute('aC', new THREE.Float32BufferAttribute(this.c, 3)); g.setIndex(this.i); g.computeBoundingSphere(); return g;
  }
}
export function paint() {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.5, metalness: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.tLogo = { value: logos() }; sh.uniforms.tWear = { value: wear() };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aC; varying vec3 vMC, vMW; varying vec2 vMU;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vMC = aC; vMU = uv; vMW = (modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nuniform sampler2D tLogo, tWear; varying vec3 vMC, vMW; varying vec2 vMU; float gMR;${SURF}`)
      .replace('#include <map_fragment>', `
{ float t = texture2D(tLogo, vMU).r, w = clamp(fwidth(t) * 0.75, 0.06, 0.5), a = smoothstep(0.5 - w, 0.5 + w, t); vec2 q = vMW.xz * 0.2 + vMW.y * vec2(0.13, 0.17); vec3 we = texture2D(tWear, q).rgb, w2 = texture2D(tWear, mat2(0.6, 0.8, -0.8, 0.6) * q * 1.9 + 0.37).rgb;
  a *= 1.0 - 0.8 * clamp(we.g * 0.9 + w2.g * 0.7, 0.0, 1.0); a *= 1.0 - 0.75 * smoothstep(0.35, 0.85, w2.b * 0.75 + we.r * 0.5); // paint is rubbed off where wheels run and tools scratch
  diffuseColor.rgb = worn(vMC * (0.93 + 0.1 * w2.b), vec3(max(we.r, w2.r * 0.7), 0.0, we.b * 0.4), 0.85); diffuseColor.a = a * 0.95; gMR = 0.46 + 0.25 * we.r; if (diffuseColor.a < 0.01) discard; }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gMR;');
  };
  m.customProgramCacheKey = () => 'marks1'; return m;
}

/** emblems for the current map; returns the mesh or null */
export function buildMarks(Q) {
  const L = LOOKS[P.MAP.id]?.marks; if (!L) return null;
  const S = new Sheet(); let seed = 7; const R = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; let next = Math.floor(R() * 8); const brand = () => (next = (next + 3) % 8), C = (h) => (Array.isArray(h) ? h : lin(h));
  const pick = (list) => C(list[Math.floor(R() * list.length)]), fineN = Q === 'low' || Q === 'mid' ? 0.35 : 0.2;
  const own = P.MAP.make; // a park somebody builds: what is printed on a piece stays on it, whatever happens around it
  for (const o of P.OBS) {
    if (own && o.piece !== undefined) { const q = P.getPark()[o.piece]; seed = ((q[0] * 3 + q[1] + 1) * 7919 + o.piece * 104729) >>> 0; R(); next = (o.piece * 3 + q[0]) % 8; }
    if (o.kind === 'ramp' && L.ramp && o.mat !== 'dirt' && o.mat !== 'building') {
      const pr = o.prof, T = pr.samples(0.06), arc = [0]; for (let i = 1; i < T.length; i++) arc.push(arc[i - 1] + Math.hypot(T[i].u - T[i - 1].u, T[i].h - T[i - 1].h));
      const at = (s) => { let i = 1; while (i < arc.length - 1 && arc[i] < s) i++; const a = T[i - 1], b = T[i], l = arc[i] - arc[i - 1] || 1, k = Math.min(1, Math.max(0, (s - arc[i - 1]) / l)); return { u: a.u + (b.u - a.u) * k, h: a.h + (b.h - a.h) * k, m: Math.atan2(b.h - a.h, b.u - a.u) }; };
      // stretches without a hard corner, uphill, downhill or level
      const runs = []; let cur = null; for (let i = 1; i < T.length; i++) { const l = arc[i] - arc[i - 1]; if (l < 1e-6) continue; const m = Math.atan2(T[i].h - T[i - 1].h, T[i].u - T[i - 1].u), up = Math.abs(m) > 1.52, kind = Math.abs(m) < 0.002 ? 0 : m > 0 ? 1 : -1; if (up) { cur = null; continue; } if (!cur || cur.k !== kind || Math.abs(m - cur.m) > 0.3) runs.push(cur = { k: kind, a: arc[i - 1], b: arc[i], h: T[i - 1].h, m }); cur.b = arc[i]; cur.m = m; cur.h = Math.max(cur.h, T[i].h, T[i - 1].h); }
      for (const r of runs) {
        const len = r.b - r.a; if (r.h < 0.5 || (r.k === 0 && T[0].h < 0 )) continue; const lvl = r.k === 0, size = Math.min(lvl ? 2.1 : 2.5, len * (lvl ? 0.66 : 0.62), o.w * 0.6); if (size < 0.95) continue;
        const gap = size * (lvl ? 3.4 : 2.9), n = Math.max(1, Math.round((o.w - size * 0.6) / gap)), dir = lvl ? 1 : r.k, mid = r.a + len * (lvl ? 0.5 : 0.47), rt = V(o.fx * dir, 0, o.fz * dir).cross(UP), sg = Math.sign(rt.x * o.rx + rt.z * o.rz), col = lvl ? L.deck : L.ramp; if (!col) continue;
        for (let k = 0; k < n; k++) { if (R() > (n > 2 ? 0.8 : 0.72)) { brand(); continue; } const vc = (-0.5 + (k + 0.5) / n) * o.w;
          S.add(brand(), size, pick(col), 2, Math.max(2, Math.ceil(size / fineN)), (a, b) => { const q = at(mid + b * dir), [x, z] = o.toWorld(q.u, vc + a * sg), sm = 0.03, q0 = at(mid + b * dir - sm), q1 = at(mid + b * dir + sm), m = (q0.m + q1.m) / 2; return [V(x, q.h, z), V(-Math.sin(m) * o.fx, Math.cos(m), -Math.sin(m) * o.fz)]; }); }
      }
    } else if (o.kind === 'box' && L.deck && !o.curb && o.mat !== 'building' && Math.min(o.L, o.W) > 1.7 && o.hA > 0.25 && o.name !== 'Container') {
      const lg = o.L >= o.W, len = lg ? o.L : o.W, w = lg ? o.W : o.L, size = Math.min(2.2, w * 0.68), n = Math.max(1, Math.floor(len / (size * 3.6))), t = Math.atan2(o.hB - o.hA, o.L), f = lg ? 1 : 0;
      for (let k = 0; k < n; k++) { if (R() > 0.8) { brand(); continue; } const c = (-0.5 + (k + 0.5) / n) * len; S.add(brand(), size, pick(L.deck), 1, 1, (a, b) => { const u = f ? c + a : b, v = f ? b * Math.sign(o.rz * -o.fx + o.rx * o.fz || 1) * -1 : c + a, [x, z] = o.toWorld(u, v); return [V(x, o.hA + (o.hB - o.hA) * (u / o.L + 0.5), z), V(-Math.sin(t) * o.fx, Math.cos(t), -Math.sin(t) * o.fz)]; }); }
    } else if (o.kind === 'pyramid' && L.deck && Math.min(o.L, o.W) > 1.7) { const size = Math.min(2.4, Math.min(o.L, o.W) * 0.68); S.add(brand(), size, pick(L.deck), 1, 1, (a, b) => { const [x, z] = o.toWorld(b, -a); return [V(x, o.H, z), UP]; }); }
  }
  // upright faces of tall boxes
  for (const o of P.OBS) { if (o.kind !== 'box' || o.mat === 'building' || o.mat === 'dirt' || o.hA < 1.05 || Math.abs(o.hA - o.hB) > 0.01 || !L.deck) continue;
    for (const [len, half, ax, az, nx, nz] of [[o.L, o.W / 2, o.fx, o.fz, o.rx, o.rz], [o.W, o.L / 2, o.rx, o.rz, o.fx, o.fz]]) for (const sd of [-1, 1]) {
      const size = Math.min(2.6, (o.hA - 0.44) * 0.86), n = Math.floor(len / (size * 3.4) + 0.4); if (size < 0.5 || len < size * 1.5) continue; const N = V(nx * sd, 0, nz * sd), rt = UP.clone().cross(N), y = (o.hA - 0.42) / 2 + 0.02;
      for (let k = 0; k < Math.max(1, n); k++) { if (R() > 0.7) { brand(); continue; } const c = (-0.5 + (k + 0.5) / Math.max(1, n)) * len, x = o.x + ax * c + N.x * half, z = o.z + az * c + N.z * half; if (P.heightAt(x + N.x * 0.3, z + N.z * 0.3) > 0.05) continue; S.add(brand(), size, pick(L.deck), 1, 1, (a, b) => [V(x + rt.x * a, y + b, z + rt.z * a), N]); }
    } }
  for (const t of towers()) { const n = V(Math.sin(t.yaw), 0, Math.cos(t.yaw)), r = UP.clone().cross(n), d = t.d / 2; S.add(t.brand, t.size, C(L.tower ?? L.deck[0]), 1, 1, (a, b) => [V(t.x + n.x * d + r.x * a, t.face + b, t.z + n.z * d + r.z * a), n]); }
  // big ones on open floor
  if (L.floor) {
    const b = P.BOUNDS, zones = (P.MAP.paint || []).filter((z) => !['tint', 'deck', 'asphalt'].includes(z.k)), spots = [], put = (x, z, yaw, size, logo, col) => { const f = V(Math.sin(yaw), 0, Math.cos(yaw)), r = f.clone().cross(UP), n = Math.max(2, Math.ceil(size / 1.2)); S.add(logo, size, C(col), n, n, (p, q) => { const X = x + r.x * p + f.x * q, Z = z + r.z * p + f.z * q; return [V(X, Math.max(0, P.heightAt(X, Z)), Z), UP]; }); };
    const free = (x, z, r) => { if (x - r < b.x0 || x + r > b.x1 || z - r < b.z0 || z + r > b.z1) return false; for (let i = 0; i < 16; i++) for (const k of [0.35, 0.7, 1]) { const a = i / 16 * 6.2832; if (Math.abs(P.heightAt(x + Math.cos(a) * r * k, z + Math.sin(a) * r * k)) > 0.004) return false; }
      if (Math.abs(P.heightAt(x, z)) > 0.004) return false; for (const s of zones) { if (s.r && x + r > s.r[0] && x - r < s.r[1] && z + r > s.r[2] && z - r < s.r[3]) return false; if (s.R && Math.hypot(x - s.c[0], z - s.c[1]) < s.R + r + (s.w || 0)) return false; } return !spots.some((s) => Math.hypot(s[0] - x, s[1] - z) < 16 + r); };
    if (own) [[-21, 12.5, 0], [0, -15, 0], [21, 12.5, 2], [-4, 5, 1], [13, -7, 3], [-20, -13, 1], [8, 16, 2]].forEach(([x, z, t], i) => { if (free(x, z, 2.7)) put(x, z, t * Math.PI / 2, 4.4, i, L.floor[i % L.floor.length]); });
    const want = own ? 0 : L.floorN ?? 6; for (let t = 0; t < 900 && spots.length < want; t++) { const size = t < 300 ? 4.4 : t < 600 ? 3.4 : 2.6, x = b.x0 + R() * (b.x1 - b.x0), z = b.z0 + R() * (b.z1 - b.z0); if (!free(x, z, size * 0.62)) continue; spots.push([x, z]); put(x, z, Math.round(R() * 4) * Math.PI / 2, size, brand(), L.floor[spots.length % L.floor.length]); }
  }
  if (!S.count) return null;
  const m = new THREE.Mesh(S.build(), paint()); m.receiveShadow = true; m.renderOrder = 1; m.userData.noAO = true; m.name = 'marks'; return m;
}
