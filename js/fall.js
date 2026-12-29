// Falls: the rider lies down along the surface, never inside it, the scooter tumbles beside them and comes back under the feet.
import * as THREE from 'three';
import { BONES } from './body.js';
import * as P from './park.js';

const clamp1 = (x, a, b) => Math.min(b, Math.max(a, x)), V = () => new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
const _a = V(), _b = V(), _c = V(), _d = V(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4();
const RAD = { pelvis: 0.14, spine: 0.13, chest: 0.15, head: 0.13, thighF: 0.09, thighB: 0.09 };
const PTS = BONES.map(([n, a, b]) => ({ n, leg: /thigh|shin/.test(n), r: RAD[n] ?? 0.065, e: new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]) }));
const SCOOT = [[0, 0, 0.36], [0, 0, -0.38], [0.29, 0.86, 0.2], [-0.29, 0.86, 0.2]].map((p) => new THREE.Vector3(...p));
const BIKE = [[0, 0, 0.62], [0, 0, -0.6], [0.39, 1.0, 0.36], [-0.39, 1.0, 0.36], [0, 0.88, -0.32], [0.17, 0.32, 0], [-0.17, 0.32, 0], [0, 0.68, 0.64], [0, 0.68, -0.6]].map((p) => new THREE.Vector3(...p));
const wheel = (z, r, n = 5) => Array.from({ length: n }, (_, i) => { const a = (i / (n - 1) - 0.5) * 2.4; return new THREE.Vector3(0, r - Math.cos(a) * r, z + Math.sin(a) * r); });
const WB = [...wheel(0.6, 0.35), ...wheel(-0.6, 0.35)], WS = [...wheel(0.34, 0.06, 3), ...wheel(-0.36, 0.06, 3)];
const EASE = 0.38;
// the outermost points of the vehicle in its own frame: what can touch the ground first
const DIRS = []; for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) if (x || y || z) DIRS.push(new THREE.Vector3(x, y, z).normalize(), new THREE.Vector3(x, y * 0.4, z * 0.7).normalize());
function hull(rig, bike) {
  const S = rig.scoot, best = DIRS.map(() => ({ d: -1e9, p: V() })); rig.root.updateMatrixWorld(true); const inv = new THREE.Matrix4().copy(S.matrixWorld).invert(), m = new THREE.Matrix4();
  S.traverseVisible((o) => { const a = o.isMesh && o.geometry.attributes.position; if (!a) return; m.multiplyMatrices(inv, o.matrixWorld); const st = Math.max(1, Math.floor(a.count / 1500)); for (let i = 0; i < a.count; i += st) { _a.fromBufferAttribute(a, i).applyMatrix4(m); if (_a.lengthSq() > 9) continue; for (let k = 0; k < DIRS.length; k++) { const d = _a.dot(DIRS[k]); if (d > best[k].d) { best[k].d = d; best[k].p.copy(_a); } } } });
  const l = []; for (const b of best) if (b.d > -1e8 && !l.some((q) => q.distanceToSquared(b.p) < 1e-3)) l.push(b.p); return l.length > 5 ? l : bike ? BIKE : SCOOT;
}
// points on the drawn body: skinned vertices, spread over all visible parts
const CELL = new WeakMap(); // one vertex for every 11 cm of a part, so that no hand or foot is missed
function cellPoints(geo) {
  let l = CELL.get(geo); if (l) return l; const a = geo.attributes.position, seen = new Set(); l = [];
  for (let i = 0; i < a.count; i++) { const k = Math.round(a.getX(i) / 0.11) + '|' + Math.round(a.getY(i) / 0.11) + '|' + Math.round(a.getZ(i) / 0.11); if (!seen.has(k)) { seen.add(k); l.push(i); } }
  CELL.set(geo, l); return l;
}
function skinPoints(rig) {
  const out = [], inS = (o) => { for (; o; o = o.parent) if (o === rig.scoot) return true; return false; };
  rig.root.traverseVisible((o) => { if (o.isMesh && o.geometry.attributes.position && !inS(o)) for (const i of cellPoints(o.geometry)) out.push([o, i]); });
  return out;
}

export class Fall {
  constructor(rig) { this.rig = rig; this.on = false; this.ease = 0; this.lift = 0; this.sx = this.sz = 0; this.hull = null; this.p = V(); this.v = V(); this.w = V(); this.q = new THREE.Quaternion(); }
  reset() { this.fs = null; this.on = false; this.ease = 0; this.lift = 0; this.sx = this.sz = 0; this.hull = null; this.rig.freeScoot = false; }
  get busy() { return this.on || this.ease > 0; }
  // wanted body orientation while down; returns the turning rate for the caller
  orient(pl, out) {
    const c = pl.crash, d = c.lie, h0 = P.heightAt(pl.pos.x, pl.pos.z), h1 = P.heightAt(pl.pos.x + d.x * 1.5, pl.pos.z + d.z * 1.5);
    _a.set(d.x, Math.max(-1.6, Math.min(1.6, (h1 - h0) / 1.5)), d.z).normalize(); // body axis follows the slope
    _b.crossVectors(d, Y).normalize(); _c.crossVectors(_b, _a).normalize(); // face down
    if (_c.y > 0) { _c.negate(); } _b.crossVectors(_a, _c).normalize();
    _q.setFromRotationMatrix(_m.makeBasis(_b, _a, _c)); out.slerp(_q, Math.min(1, c.t * 4.5));
  }
  // call after the root is placed, before rig.update
  before(pl, dt) {
    const r = this.rig, root = r.root;
    if (pl.state === 'crash') {
      if (!this.on) { this.on = true; this.ease = 0; this.tip = 0; this.hull = hull(r, pl.bike); this.pts = skinPoints(r); r.scoot.getWorldPosition(this.p); r.scoot.getWorldQuaternion(this.q); const k = Math.random, d = pl.crash.lie; this.v.copy(pl.vel).multiplyScalar(0.8);
        // it flies off to the side with more room and never ends up on top of the rider
        const room = (s) => { let c = 0; for (let i = 1; i <= 4; i++) c += Math.abs(P.heightAt(pl.pos.x - d.z * s * i * 0.45, pl.pos.z + d.x * s * i * 0.45) - P.heightAt(pl.pos.x, pl.pos.z)); return c; }, l = room(1), q = room(-1); this.sd = Math.abs(l - q) < 0.15 ? (k() < 0.5 ? 1 : -1) : l < q ? 1 : -1;
        this.v.x += -d.z * this.sd * 2.3; this.v.z += d.x * this.sd * 2.3; this.v.y = 2 + k(); this.w.set((k() - 0.5) * 5, (k() - 0.5) * 9, 0).addScaledVector(d, -this.sd * 6); }
      this.v.y -= 9.8 * dt; _a.copy(this.v).multiplyScalar(dt); this.p.add(_a); const mx = _a.x, mz = _a.z;
      const ang = this.w.length(); if (ang > 0.01) this.q.premultiply(_q.setFromAxisAngle(_a.copy(this.w).divideScalar(ang), ang * dt));
      { const d = pl.crash.lie, rx = this.p.x - root.position.x, rz = this.p.z - root.position.z, al = clamp1(rx * d.x + rz * d.z, -0.2, 1.7), gx = rx - d.x * al, gz = rz - d.z * al, lat = Math.hypot(gx, gz), R = pl.bike ? 0.95 : 0.7; // keeps its distance from the body
        if (lat < R) { const sx = lat > 0.05 ? gx / lat : -d.z * this.sd, sz = lat > 0.05 ? gz / lat : d.x * this.sd, f = (R - lat) * (1 - Math.exp(-9 * dt)); this.p.x += sx * f; this.p.z += sz * f; } }
      if (this.walled(root)) { this.p.x -= mx; this.p.z -= mz; this.v.x *= -0.3; this.v.z *= -0.3; for (let i = 0; i < 8 && this.walled(root); i++) { this.p.x += this.nx * 0.12; this.p.z += this.nz * 0.12; } }
      if (this.walled(root)) { this.p.x += root.position.x - this.p.x; this.p.z = root.position.z; }
      const pen = this.dip(root);
      if (pen > 0) { this.p.y += pen; if (this.v.y < 0) this.v.y *= -0.25; const f = Math.exp(-5 * dt); this.v.x *= f; this.v.z *= f; this.w.multiplyScalar(Math.exp(-6 * dt)); this.tip = Math.min(1, (this.tip || 0) + dt * 5); }
      if (this.tip > 0) { // once it has touched down it tips over and comes to rest on its side
        P.normalAt(this.p.x, this.p.z, _b); _a.set(1, 0, 0).applyQuaternion(this.q); if (_a.dot(_b) < 0) _a.negate(); const an = Math.acos(clamp1(_a.dot(_b), -1, 1)); _c.crossVectors(_a, _b);
        if (an > 0.02 && _c.lengthSq() > 1e-6) this.q.premultiply(_q.setFromAxisAngle(_c.normalize(), an * (1 - Math.exp(-this.tip * 7 * dt)))).normalize(); }
      r.freeScoot = true; this.place(1);
    } else if (this.on) { this.on = false; this.ease = EASE; r.freeScoot = false; }
  }
  // how deep the vehicle is below the surface at its current place (upright faces are handled by walled)
  dip(root) { const lim = Math.max(P.heightAt(root.position.x, root.position.z), this.p.y - 0.5) + 0.8; let pen = 0; for (const s of this.hull) { _a.copy(s).applyQuaternion(this.q).add(this.p); const g = P.heightAt(_a.x, _a.z), h = g + 0.015 - _a.y; if (h > pen && !(g > lim && h > 0.4)) pen = h; } return pen; }
  // on its way back under the feet it must not cut through the ground either
  raise() {
    if (!this.hull) return; const r = this.rig, S = r.scoot; r.root.updateMatrixWorld(true); let pen = 0;
    for (const s of this.hull) { _a.copy(s).applyMatrix4(S.matrixWorld); const g = P.heightAt(_a.x, _a.z), h = g - 0.02 - _a.y; if (h > pen && h < 2.5 && !(h > 0.6 && P.slopeAt(_a.x, _a.z) < 0.05)) pen = h; }
    if (pen) S.position.add(_a.set(0, pen, 0).applyQuaternion(_q.copy(r.root.quaternion).invert()));
  }
  // a part of it is inside a wall: nx, nz points out of it, towards the open side
  walled(root) {
    const g = P.heightAt(root.position.x, root.position.z), lim = Math.max(g, this.p.y - 0.5) + 0.8; let n = 0, x = 0, z = 0;
    for (const s of this.hull) { _a.copy(s).applyQuaternion(this.q).add(this.p); const h = P.heightAt(_a.x, _a.z); if ((h > lim && h > _a.y + 0.4) || P.beyond(_a.x, _a.z)) { n++; x += _a.x; z += _a.z; } }
    if (!n) return false; _b.set(this.p.x - x / n, 0, this.p.z - z / n); if (_b.lengthSq() < 0.02) _b.set(root.position.x - this.p.x, 0, root.position.z - this.p.z); if (_b.lengthSq() < 1e-6) _b.set(1, 0, 0); _b.normalize(); this.nx = _b.x; this.nz = _b.z; return true;
  }
  place(k) { // k: 1 = where it lies, 0 = under the rider
    const r = this.rig; r.root.updateMatrixWorld(true); _q.copy(r.root.quaternion).invert(); _a.copy(this.p).sub(r.root.position).applyQuaternion(_q); _q.multiply(this.q);
    r.scoot.position.lerp(_a, k); r.scoot.quaternion.slerp(_q, k);
  }
  // call after rig.update: nothing of the body or the vehicle stays below the surface or inside a wall
  after(pl, dt) {
    const root = this.rig.root, was = this.ease, busy = this.on || was > 0;
    // flips turn around the middle of the body; what is left of it at the landing fades out
    this.fs ||= V(); this.bu ||= V(); _a.set(0, 1, 0).applyQuaternion(root.quaternion);
    if (pl.state === 'air' && pl.air) { this.inAir ||= !!this.bu.copy(_a); this.bu.lerp(pl.baseUp(_d), 1 - Math.exp(-28 * dt)).normalize(); this.fs.copy(this.bu).sub(_a).multiplyScalar(pl.bike ? 0.98 : 0.92); } else { this.inAir = false; this.fs.multiplyScalar(Math.exp(-14 * dt)); } if (this.fs.lengthSq() > 1e-6) root.position.add(this.fs);
    if (this.ease > 0) { this.ease = Math.max(0, this.ease - dt); const k = this.ease / EASE; this.place(k * k * (3 - 2 * k)); this.raise(); }
    if (!this.on) { const f = Math.exp(-5 * dt); this.sx *= f; this.sz *= f; if (Math.abs(this.sx) + Math.abs(this.sz) < 0.004) this.sx = this.sz = 0; }
    if (this.sx || this.sz) { root.position.x += this.sx; root.position.z += this.sz; }
    let pen = 0; const near = busy || ((P.MAP.rim || P.MAP.ring || P.MAP.oval) && P.toEdge(root.position.x, root.position.z) < 1.5) || P.wallsNear(root.position.x, root.position.z).length;
    if (busy && this.pts) for (let it = 0; it < 9; it++) {
      root.updateMatrixWorld(true); pen = 0; let n = 0, x = 0, z = 0, w = 0; const top = P.heightAt(root.position.x, root.position.z) + 0.9;
      for (const [o, i] of this.pts) { o.getVertexPosition(i, _d).applyMatrix4(o.matrixWorld); const g = P.heightAt(_d.x, _d.z), h = g + (this.on ? 0.012 : -0.03) - _d.y; if (h > (P.TRAIL ? 0.85 : 0.55) && g > top - (P.TRAIL ? -0.1 : 0.3)) { n++; w = Math.max(w, h); x += _d.x; z += _d.z; } else if (h > pen) pen = h; }
      if (n && (it === 8 || Math.hypot(this.sx, this.sz) > 2.4)) { if (w < 1.1) pen = Math.max(pen, w); break; } if (!n) break; this.shift(root, x / n, z / n, 0.16);
    } else if (pl.state === 'ground' && pl.groundT < 0.6) {
      root.updateMatrixWorld(true);
      for (const b of PTS) { if (b.leg) continue; const m = this.rig.sk[b.n].matrixWorld; for (let i = 0; i < 2; i++) { _d.copy(b.e).multiplyScalar(i).applyMatrix4(m); const p = P.heightAt(_d.x, _d.z) + b.r - _d.y; if (p > pen && p < 1.2) pen = p; } }
      for (const e of pl.bike ? WB : WS) { _d.copy(e).applyMatrix4(root.matrixWorld); const h = P.heightAt(_d.x, _d.z) - _d.y; if (h > pen && h < 0.8) pen = h; } // wheels, while the board is still turning into the slope
    }
    if (pl.state === 'air' && pl.air && !busy && pl.air.tland < 0.8 && (Math.abs(pl.air.flip) > 0.2 || pl.air.cork > 0.2)) { // upside down close to the ground: head, back and wheels stay above it
      root.updateMatrixWorld(true); let d = 0; _c.set(0, 1, 0);
      for (const b of PTS) { const m = this.rig.sk[b.n].matrixWorld; for (let i = 0; i < 2; i++) { _d.copy(b.e).multiplyScalar(i).applyMatrix4(m); const h = P.heightAt(_d.x, _d.z) + b.r + 0.05 - _d.y; if (h > 0 && h < 2.6) { P.normalAt(_d.x, _d.z, _a); if (h * _a.y > d) { d = h * _a.y; _c.copy(_a); } } } }
      this.hull ||= hull(this.rig, pl.bike); for (const s of this.hull) { _d.copy(s).applyMatrix4(this.rig.scoot.matrixWorld); const h = P.heightAt(_d.x, _d.z) - 0.02 - _d.y; if (h > 0 && h < 2) { P.normalAt(_d.x, _d.z, _a); if (h * _a.y > d) { d = h * _a.y; _c.copy(_a); } } }
      if (d) { root.position.addScaledVector(_c, d); this.fs.addScaledVector(_c, d); }
    }
    if (near && !this.on && pl.state !== 'grind' && !pl.air?.vert) { // rolling along a house: the vehicle and the handlebar stay outside
      this.hull ||= hull(this.rig, pl.bike); const S = this.rig.scoot;
      for (let it = 0; it < 6; it++) { root.updateMatrixWorld(true); let n = 0, x = 0, z = 0; for (const s of this.hull) { _a.copy(s).applyMatrix4(S.matrixWorld); const g = P.heightAt(_a.x, _a.z); if ((g > _a.y + 0.5 && g > root.position.y + 0.9) || P.beyond(_a.x, _a.z)) { n++; x += _a.x; z += _a.z; } } for (const b of PTS) { const m = this.rig.sk[b.n].matrixWorld; for (let i = 0; i < 2; i++) { _d.copy(b.e).multiplyScalar(i).applyMatrix4(m); let q = 0; for (const [ex, ez] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (P.heightAt(_d.x + ex * b.r * 1.2, _d.z + ez * b.r * 1.2) > Math.max(_d.y + 0.6, root.position.y + 0.9)) q = 1; if (q) { n++; x += _d.x; z += _d.z; } } }
        if (!n || Math.hypot(this.sx, this.sz) > 1) break; this.shift(root, x / n, z / n, 0.07); }
    }
    this.lift = Math.max(pen, this.lift * Math.exp(-9 * dt)); if (this.lift < 0.002) this.lift = 0;
    root.position.y += this.lift; if (this.on) { this.place(1); this.raise(); }
  }
  shift(root, x, z, d) { _b.set(root.position.x - x, 0, root.position.z - z); if (_b.lengthSq() < 1e-4) return; _b.normalize().multiplyScalar(d); this.sx += _b.x; this.sz += _b.z; root.position.x += _b.x; root.position.z += _b.z; }
}
