// The view of the menu: the rider stands large in the free part of the picture, his face and the sun on this side, the place he is about to ride behind him.
// The camera is six numbers here: side a, distance d and height h around the rider, his place in the picture x, y and the angle f. Any move between menu, shop
// and ride blends these numbers, so it runs on an arc around him and he never leaves the picture.
import * as THREE from 'three';
import { clamp, lerp, wrapPi } from './noise.js';

export const MID = 0.94; const _v = new THREE.Vector3(), rad = (f) => Math.tan(f * Math.PI / 360); // MID: the point of the rider that is placed, above his feet

/** the camera as the six numbers, seen from the rider at r */
export function polar(cam, r) {
  const x = cam.position.x - r.x, z = cam.position.z - r.z; cam.updateMatrixWorld(); _v.set(r.x, r.y + MID, r.z).applyMatrix4(cam.matrixWorldInverse); const w = Math.max(0.05, -_v.z) * rad(cam.fov);
  return { a: Math.atan2(x, z), d: Math.hypot(x, z), h: cam.position.y - r.y, x: _v.x / (w * cam.aspect), y: _v.y / w, f: cam.fov };
}
/** the six numbers back into the camera */
export function place(cam, r, q) {
  const t = rad(q.f), u = q.x * t * cam.aspect, v = q.y * t, n = Math.hypot(1, u, v), up = v / n, on = 1 / n, e = (MID - q.h) / Math.hypot(q.d, MID - q.h), tilt = Math.asin(clamp(e / Math.hypot(up, on), -1, 1)) - Math.atan2(up, on);
  const yaw = q.a + Math.PI + Math.atan2(u / n, on * Math.cos(tilt) - up * Math.sin(tilt)), c = Math.cos(tilt);
  cam.position.set(r.x + Math.sin(q.a) * q.d, r.y + q.h, r.z + Math.cos(q.a) * q.d); if (Math.abs(cam.fov - q.f) > 1e-3) { cam.fov = q.f; cam.updateProjectionMatrix(); }
  cam.lookAt(_v.set(Math.sin(yaw) * c, Math.sin(tilt), Math.cos(yaw) * c).add(cam.position)); cam.updateMatrixWorld();
}
export const mix = (p, q, k) => { const o = { a: p.a + wrapPi(q.a - p.a) * k }; for (const n of ['d', 'h', 'x', 'y', 'f']) o[n] = lerp(p[n], q[n], k); return o; };

/** how far side a is from being free: 3 for a camera inside something or a rider behind something, less for hidden feet. lo, hi: the part of him that has to be seen */
function shut(P, r, a, D, H, lo = 0, hi = 1.9) {
  const s = Math.sin(a), c = Math.cos(a), w = Math.min(0.35, D * 0.13), mid = lerp(lo, hi, 0.32); let v = 0, foot = 0;
  for (let i = -2; i <= 2; i++) { const X = r.x + s * (D + 0.25) + c * i * w, Z = r.z + c * (D + 0.25) - s * i * w; if (P.shut(X, Z) || P.heightAt(X, Z) > r.y + H - 0.35) v += 3; }
  for (let k = 0.5; k < D && v < 3; k += 0.25) { const g = P.heightAt(r.x + s * k, r.z + c * k) - r.y; if (g > lerp(mid, H, k / D)) v += 3; foot = Math.max(foot, g - lerp(lo + 0.04, H, k / D)); }
  const bar = (o) => { // a rail that runs across him, the thicker the nearer it is to the camera
    const ex = o.bx - o.ax, ez = o.bz - o.az, n = s * ez - c * ex, ax = o.ax - r.x, az = o.az - r.z; if (Math.abs(n) < 1e-4) return; const t = (ax * ez - az * ex) / n / D, u = (ax * c - az * s) / n; if (t < 0.05 || t > 1.05 || u < -0.02 || u > 1.02) return;
    const y = lerp(o.ya, o.yb, u) - r.y; if (y > lerp(lo, H, t) - 0.05 && y < lerp(hi, H, t) + 0.05) foot += 0.1 + 0.18 * t;
  };
  if (v < 3) for (const o of P.GUARDS) bar(o);
  if (v < 3) for (const o of P.SOLIDS) if (o.x !== undefined) { const dx = o.x - r.x, dz = o.z - r.z, k = clamp(dx * s + dz * c, 0, D); if (Math.hypot(dx - s * k, dz - c * k) < o.r + w * 1.15) v += 3; } else if (o.rail) bar(o);
  return v + Math.min(1.8, foot * 5);
}

export class Hero {
  constructor(cam) { this.cam = cam; this.a = 0; this.t = 0; this.eye = 0; this.look = 0; this.f = 40; this.D = this.d = 4.6; this.H = this.h = 1.05; }
  /** box: middle x, y of the free part of the picture and its height h (all as the screen has them, -1..1 and a share) · tall: metres that have to fit into it */
  fit(box, tall) { this.box = box; const D = clamp(tall / (0.84 * box.h * 2 * rad(this.f)), 2.6, 7); this.d *= D / this.D; this.D = D; }
  /** looks for his best side; where no side is free, from higher up, then from closer by */
  pick(P, r, nose, sun) {
    const T = P.TRAIL, b = P.BOUNDS, psi = Math.atan2(nose.x, nose.z), sa = Math.atan2(sun.x, sun.z), half = Math.atan(rad(this.f) * this.cam.aspect), turn = Math.atan(this.box.x * rad(this.f) * this.cam.aspect);
    let cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2; if (T) [cx, cz] = T.point(clamp((T.find(r.x, r.z) ? T.q.s : 0) + 45, 0, T.len - 1), 0); else if (P.TUTORIAL.length) [cx, cz] = [0, r.z + 30];
    const to = Math.atan2(cx - r.x, cz - r.z), far = clamp(Math.hypot(cx - r.x, cz - r.z) / 12, 0, 1), g0 = P.heightAt(r.x, r.z); let best = -1e9;
    const view = (a, D, H) => {
      const x = r.x + Math.sin(a) * D, z = r.z + Math.cos(a) * D, yaw = a + Math.PI + turn; let open = 0, feat = 0;
      for (let j = -2; j <= 2; j++) { const q = yaw + j / 2.4 * half, qs = Math.sin(q), qc = Math.cos(q); let e = 60; for (let k = D + 2; k < 60; k += 4) { const h = P.heightAt(x + qs * k, z + qc * k) - g0; if (h > H + k * 0.05 + (T ? 6 : 0)) { e = k; break; } if (k < 40 && Math.abs(h) > 0.35) feat++; } open += e / 300; }
      const d = Math.abs(wrapPi(a - psi)), face = d < 0.35 ? 0.8 : d < 1.35 ? 1 : d < 2 ? lerp(1, 0.65, (d - 1.35) / 0.65) : lerp(0.65, 0, (d - 2) / 1.15);
      return 1.5 * face + 0.9 * open + 0.9 * Math.min(1, feat / 14) + 0.55 * far * Math.cos(yaw - to) + 0.6 * Math.cos(a - sa);
    };
    for (const [D, H] of [[this.D, this.H], [this.D, this.H + 1], [this.D * 0.7, this.H + 0.6]]) {
      if (best > -1e9) break;
      const l = []; for (let i = 0; i < 40; i++) { const a = i / 40 * Math.PI * 2, v = shut(P, r, a, D, H); if (v < 3) l.push([a, v]); }
      for (let i = 0; i < l.length; i++) { const w = view(l[i][0], D, H) - l[i][1]; if (w > best) { best = w; Object.assign(this, { a: l[i][0], d: D, h: H }); } }
    }
    if (best === -1e9) Object.assign(this, { a: psi + 0.8, d: this.D * 0.6, h: this.H + 1 });
    this.psi = psi; this.t = 0;
  }
  /** the free way around him for the shop: { c, half } its middle and how far it goes to both sides, half = 4: all the way round. Starts at the side `want` */
  arc(P, r, want, D, H, lo, hi) {
    const n = 48, st = Math.PI * 2 / n, v = []; for (let i = 0; i < n; i++) v.push(shut(P, r, want + i * st, D, H, lo, hi));
    for (const lim of [0.45, 1.5, 3]) {
      if (v.every((q) => q < lim)) return { c: want, half: 4 };
      for (let i = 0; i <= n / 2; i++) for (const w of [1, -1]) { const at = (i * w + n) % n; if (v[at] >= lim) continue; let l = 0, h = 0; while (v[(at - l - 1 + n) % n] < lim) l++; while (v[(at + h + 1) % n] < lim) h++; if (l + h < 3 && lim < 3) continue; return { c: want + (i * w + (h - l) / 2) * st, half: Math.max(0.03, (h + l) / 2 * st - 0.06) }; }
    }
    return { c: want, half: 4 };
  }
  /** the numbers of this moment; look: how far he turns his head to the viewer, eye: how much he does */
  frame(dt) {
    this.t += dt; const t = this.t, d = wrapPi(this.a - this.psi), side = clamp(1 - (Math.abs(d) - 2.1) / 0.5, 0, 1);
    this.eye = clamp(0.5 + 1.7 * (0.42 + Math.cos(t * 0.6)), 0, 1) * side; this.look = clamp(d, -1.2, 1.2) * this.eye;
    return { a: this.a + 0.13 * Math.sin(t * 0.23), d: this.d * (1 + 0.03 * Math.sin(t * 0.19)), h: this.h + 0.05 * Math.sin(t * 0.17), x: this.box.x, y: this.box.y, f: this.f };
  }
}
