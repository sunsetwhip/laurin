// Near things are drawn first: what stands in front hides what lies behind it, and hidden pixels cost nothing. Many meshes reach across the whole
// place and have no single distance, so each is judged by a handful of points on its surface, weighed by how big they look from the camera.
import * as THREE from 'three';
import { rng } from './noise.js';

const N = 24, LOOK = 1500;
/** to be called once everything stands. Returns rank(camera), which notes in userData.rank how far away each mesh is for the eye */
export function ranks(root) {
  const R = rng(7), list = [], a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), n = new THREE.Vector3(); root.updateMatrixWorld(true);
  root.traverse((o) => {
    if (!o.isMesh || Array.isArray(o.material) || o.material.transparent || !o.layers.isEnabled(0)) return;
    if (o.isBatchedMesh) { o.userData.rank = 9; return; } if (o.isInstancedMesh) { list.push({ o, flat: 1 }); return; }
    const p = o.geometry.attributes.position, ix = o.geometry.index, T = Math.floor((ix ? ix.count : p?.count ?? 0) / 3); if (!T) return;
    const step = Math.max(1, T / LOOK), m = Math.min(T, LOOK), at = (k, v) => v.fromBufferAttribute(p, ix ? ix.getX(k) : k).applyMatrix4(o.matrixWorld), get = (i) => { const k = Math.floor(i * step) * 3; at(k, a); at(k + 1, b); at(k + 2, c); }, sum = new Float32Array(m); let s = 0;
    for (let i = 0; i < m; i++) { get(i); s += n.crossVectors(b.sub(a), c.sub(a)).length(); sum[i] = s; } if (!(s > 0)) return;
    const pts = new Float32Array(N * 3); let flat = 0, i = 0, top = -1e9;
    for (let k = 0; k < N; k++) { const w = (k + R()) / N * s; while (i < m - 1 && sum[i] < w) i++; get(i); let u = R(), v = R(); if (u + v > 1) { u = 1 - u; v = 1 - v; } b.sub(a); c.sub(a); n.crossVectors(b, c).normalize(); if (Math.abs(n.y) > 0.97) flat++; a.addScaledVector(b, u).addScaledVector(c, v).toArray(pts, k * 3); top = Math.max(top, a.y); }
    if (flat > N * 0.9 && top < 0.4) o.userData.rank = 1e5; else list.push({ o, pts, flat: 1 + flat / N }); // the level ground at the very bottom hides nothing that stands on it: last of all. Other level things: later
  });
  const Z = new THREE.Vector3();
  return (cam) => {
    const e = cam.matrixWorld.elements, cx = e[12], cy = e[13], cz = e[14]; Z.set(-e[8], -e[9], -e[10]).normalize();
    for (const { o, pts, flat } of list) {
      if (!o.visible) continue; let q = pts, k = 0, st = 3, end = N * 3; if (!q) { q = o.instanceMatrix.array; st = 16 * Math.max(1, Math.floor(o.count / 12)); k = 12; end = o.count * 16; }
      let s1 = 0, s2 = 0; for (; k < end; k += st) { const x = q[k] - cx, y = q[k + 1] - cy, z = q[k + 2] - cz, d2 = x * x + y * y + z * z + 0.5, d = Math.sqrt(d2); if (x * Z.x + y * Z.y + z * Z.z < 0.35 * d) continue; s1 += 1 / d; s2 += 1 / d2; }
      o.userData.rank = s2 ? s1 / s2 * flat : 1e6;
    }
  };
}
/** for renderer.setOpaqueSort. Things without a rank are the rider and what flies about: small and near, so first */
export const nearFirst = (a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || (a.object.userData.rank ?? -1) - (b.object.userData.rank ?? -1) || a.z - b.z || a.id - b.id;
