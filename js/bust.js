// The skin inside the collar: it starts a little under the scanned neck and goes on from its ragged edge, over the collarbones and down under the shirt.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BONES, draped, once } from './body.js';
import { part } from './person.js';

const ZC = -0.008, CHEST = BONES.findIndex((b) => b[0] === 'chest'), HEAD = BONES.findIndex((b) => b[0] === 'head'), lerp = (a, b, t) => a + (b - a) * t, bell = (x) => Math.exp(-x * x), V = (x, y, z) => new THREE.Vector3(x, y, z);
// height and distance of the collar at an angle round the neck: the lowest open edge of the shirt above the chest
const collar = (hoodie) => once('collar' + hoodie, () => {
  const g = draped(hoodie ? 'hoodie' : 'tee', ['pelvis', 'spine', 'chest', 'upF', 'upB', ...(hoodie ? ['loF', 'loB'] : [])]), p = g.attributes.position, ix = g.index.array, open = new Map(), q = [];
  for (let i = 0; i < ix.length; i += 3) for (let k = 0; k < 3; k++) { const a = ix[i + k], b = ix[i + (k + 1) % 3]; if (!open.delete(b * 65536 + a)) open.set(a * 65536 + b, a); }
  for (const i of open.values()) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i) - ZC, r = Math.hypot(x, z); if (y > 1.4 && r < 0.13 && (hoodie || !(g.attributes.aN.getY(i) > 0.9))) q.push([Math.abs(Math.atan2(x, z)), r, y]); }
  return Array.from({ length: 25 }, (_, k) => { let s = 0, r = 0, y = 0; for (const [f, R, Y] of q) { const w = bell((f - k * Math.PI / 24) / 0.12); s += w; r += w * R; y += w * Y; } return [r / s, y / s]; });
});
// the scanned skin at an angle and a height, straight out from the middle of the neck: distance, place in the picture, normal, share of the chest
function skinAt(h) {
  const { position: P, uv: U, normal: N, skinIndex: S, skinWeight: W } = h.attributes, I = h.index.array, T = [], q = V(), ray = new THREE.Ray(), w = (i) => [0, 1, 2, 3].reduce((s, b) => s + (S.getComponent(i, b) === CHEST ? W.getComponent(i, b) : 0), 0);
  for (let i = 0; i < I.length; i += 3) { const y = [0, 1, 2].map((k) => P.getY(I[i + k])), lo = Math.min(...y); if (lo > 1.54) continue; const c = [0, 1, 2].map((k) => V().fromBufferAttribute(P, I[i + k])), a = c.map((v) => Math.atan2(v.x, v.z - ZC)), f0 = Math.min(...a), f1 = Math.max(...a), over = f1 - f0 > 3; T.push([I[i], I[i + 1], I[i + 2], lo, Math.max(...y), over ? -9 : f0 - 1e-4, over ? 9 : f1 + 1e-4, ...c]); }
  return (f, y) => {
    ray.origin.set(0, y, ZC); ray.direction.set(Math.sin(f), 0, Math.cos(f)); let d = 0.12, o = null;
    for (const [i, j, k, lo, hi, f0, f1, a, b, c] of T) { if (y < lo || y > hi || f < f0 || f > f1 || !ray.intersectTriangle(a, b, c, false, q)) continue; const e = q.distanceTo(ray.origin); if (e < d) { d = e; o = [i, j, k, THREE.Triangle.getBarycoord(q, a, b, c, V())]; } }
    if (!o) return null; const [i, j, k, t] = o, mix = (g) => g(i) * t.x + g(j) * t.y + g(k) * t.z; return { r: d, uv: [mix((e) => U.getX(e)), mix((e) => U.getY(e))], n: V(mix((e) => N.getX(e)), mix((e) => N.getY(e)), mix((e) => N.getZ(e))).normalize(), c: mix(w) };
  };
}

export const bust = (shape, hoodie) => once('bust' + (shape || '') + hoodie, () => {
  const look = skinAt(part('head', shape)), C = collar(hoodie), K = 56, M = 11, p = [], uv = [], s = [], w = [], ix = [], ns = [], F = Array.from({ length: K + 1 }, (_, k) => (k / K * 2 - 1) * Math.PI * 0.9995);
  // how far down the scan goes at every angle; next to a notch the higher one counts
  const low = F.map((f) => { let a = 1.43, b = 1.53; for (let i = 0; i < 7; i++) { const m = (a + b) / 2; if (look(f, m)) b = m; else a = m; } return b; }), top = low.map((_, k) => Math.max(low[(k + K - 1) % K], low[k], low[(k + 1) % K]) + 0.0005);
  F.forEach((f, k) => {
    const sx = Math.sin(f), sz = Math.cos(f), at = (r, y) => V(sx * r, y, ZC + sz * r), a = Math.abs(f) / Math.PI * 24, c = Math.min(23, Math.floor(a)), [cr, cy] = [0, 1].map((e) => lerp(C[c][e], C[c + 1][e], a - c)), front = 0.5 + 0.5 * Math.cos(f), side = sx * sx, seam = Math.PI - 0.07, fu = Math.max(-seam, Math.min(seam, f)), y = top[k], A = look(f, y), B = look(f, y + 0.007) || A, R = A.r - 0.0006;
    const r1 = Math.max(cr - (hoodie ? 0.0115 : 0.0075), R + 0.003), y1 = Math.min(cy - 0.017 - 0.005 * side, y - 0.006 - 0.4 * Math.max(0, r1 - R - 0.01)), r2 = r1 + 0.006 + 0.008 * side - 0.003 * front, y2 = y1 - 0.034, len = Math.hypot(r1 - R, y1 - y);
    const e0 = at(R, y), e1 = at(r1, y1), e2 = at(r2, y2), d = at(A.r, y).sub(at(B.r, y + 0.007)).normalize().multiplyScalar(len * (0.8 - 0.45 * side)), t1 = e2.clone().sub(e0).normalize().multiplyScalar(len * 0.9), last = e0.clone(); let far = 0, was = A.uv;
    for (let j = 0; j < M; j++) {
      const t = Math.min(1, Math.max(0, (j - 1) / (M - 4))), T = t * t, U = T * t, v = j === 0 ? at(B.r - 0.0016, y + 0.007) : j < M - 2 ? e0.clone().multiplyScalar(2 * U - 3 * T + 1).addScaledVector(d, U - 2 * T + t).addScaledVector(e1, 3 * T - 2 * U).addScaledVector(t1, U - T) : e1.clone().lerp(e2, (j - M + 3) / 2);
      if (Math.abs(f) < 1) { const pit = 0.004 * bell(v.x / 0.014) * bell((t - 0.6) / 0.3); v.y -= pit * 0.6; v.z -= pit * 0.8; } // the hollow between the collarbones
      p.push(v.x, v.y, v.z); if (j > 1) { far += v.distanceTo(last); was = look(fu, Math.min(1.532, y + 0.85 * far))?.uv || was; } last.copy(v); uv.push(...(j ? was : B.uv)); ns.push(j ? A.n : B.n); // below the edge the picture of the neck once more, upside down
      const q = j ? lerp(A.c, 1, Math.min(1, t * 1.3)) : B.c; s.push(CHEST, HEAD, 0, 0); w.push(q, 1 - q, 0, 0);
    }
  });
  for (let i = 0; i < K; i++) for (let j = 0; j < M - 1; j++) { const a = i * M + j, b = a + M; ix.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(s, 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(w, 4)); g.setIndex(ix); g.computeVertexNormals();
  const m = g.attributes.normal, v = V(), o = V(); for (let j = 0; j < M; j++) { v.fromBufferAttribute(m, j).add(o.fromBufferAttribute(m, K * M + j)).normalize(); m.setXYZ(j, v.x, v.y, v.z); m.setXYZ(K * M + j, v.x, v.y, v.z); }
  for (let i = 0; i < m.count; i++) { const e = [1, 1, 0.75, 0.4, 0.15][i % M]; if (e) { v.fromBufferAttribute(m, i).lerp(ns[i], e).normalize(); m.setXYZ(i, v.x, v.y, v.z); } } // the light goes over the join without a line
  return g;
});

// the cords of a hoodie: out through a metal eyelet on either side of the hood, down over the cloth, a metal tip at the end (y counts from the chest bone)
export const cords = (y0) => once('cords', () => {
  const g = draped('hoodie', ['pelvis', 'spine', 'chest', 'upF', 'upB', 'loF', 'loB']), P = g.attributes.position, I = g.index.array, T = [], ray = new THREE.Ray(), q = V(), up = V(0, 1, 0);
  for (let i = 0; i < I.length; i += 3) { const v = [0, 1, 2].map((k) => V().fromBufferAttribute(P, I[i + k])); if (v.some((a) => a.z > 0.05 && Math.abs(a.x) < 0.06 && a.y > 1.24 && a.y < 1.47)) T.push(v); }
  const out = (x, y) => { let z = 0.1; ray.origin.set(x, y, 0.4); ray.direction.set(0, 0, -1); for (const [a, b, c] of T) if (ray.intersectTriangle(a, b, c, false, q)) z = Math.max(z, q.z); return z; }, cloth = [], metal = [];
  const place = (e, n, p) => e.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, n)).translate(p.x, p.y, p.z);
  for (const s of [-1, 1]) {
    const x = s * 0.0305, y = 1.437, z = out(x, y), n = V((out(x - 0.004, y) - out(x + 0.004, y)) / 0.008, (out(x, y - 0.004) - out(x, y + 0.004)) / 0.008, 1).normalize(), p = V(x, y - y0, z), far = (a, b, d) => V(s * a, b - y0, out(s * a, b) + d);
    const c = new THREE.CatmullRomCurve3([p.clone().addScaledVector(n, -0.007), p.clone().addScaledVector(n, 0.0035), far(0.0312, 1.424, 0.0095), far(0.0325, 1.39, 0.011), far(0.033, 1.34, 0.013), V(s * 0.0315, 1.268 - y0, out(s * 0.0315, 1.268) + 0.012)], false, 'centripetal'), end = c.getPoint(1), t = c.getTangent(1);
    cloth.push(new THREE.TubeGeometry(c, 30, 0.0026, 8)); metal.push(place(new THREE.TorusGeometry(0.0043, 0.0011, 8, 20).rotateX(Math.PI / 2), n, p.clone().addScaledVector(n, 0.0004)), place(new THREE.CylinderGeometry(0.0026, 0.0029, 0.013, 10), t, end));
  }
  return [mergeGeometries(cloth), mergeGeometries(metal)];
});
