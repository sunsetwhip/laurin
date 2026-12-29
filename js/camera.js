// Chase camera. Every channel (yaw, distance, height, side, look point, zoom) is its own critically damped spring,
// solved exactly, so motion has no corners, never overshoots and looks the same at 30, 60 or 144 fps.
import * as THREE from 'three';
import { clamp, lerp, smoothstep } from './noise.js';

const TAU = Math.PI * 2;
const wrapPi = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
class S1 { // scalar spring
  constructor(x = 0) { this.x = x; this.v = 0; }
  set(x) { this.x = x; this.v = 0; }
  to(t, w, dt) { const e = Math.exp(-w * dt), d = this.x - t, q = (this.v + w * d) * dt; this.v = (this.v - w * q) * e; this.x = t + (d + q) * e; return this.x; }
}
class S3 { constructor() { this.a = [new S1(), new S1(), new S1()]; } set(v) { this.a[0].set(v.x); this.a[1].set(v.y); this.a[2].set(v.z); } to(v, w, dt, out) { return out.set(this.a[0].to(v.x, w, dt), this.a[1].to(v.y, w, dt), this.a[2].to(v.z, w, dt)); } get(out) { return out.set(this.a[0].x, this.a[1].x, this.a[2].x); } }

// filmer (default), wide, low side. air: how far it comes round to the side in a big jump
const MODES = [
  { dist: 2.5, h: 1.12, side: 0.5, fov: 60, fmax: 70, look: 0.9, air: 1 },
  { dist: 5.2, h: 2.5, side: 0.2, fov: 58, fmax: 68, look: 0.9, air: 0.5 },
  { dist: 2.4, h: 0.72, side: 1.5, fov: 68, fmax: 78, look: 0.84, air: 0.7 },
];
const WALL = [0.42, 0.62, 0.85, 1.1, 1.4]; // how far round to the open side of a bowl wall (0 = along it, 1.57 = square to it)
const DET = [0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.4, -1.4]; // ways round something that stands behind him
const BK = { dist: 1.2, h: 1.3, side: 1.1, fov: 3, look: 1.1 }; // the bike is longer and taller, and the trail ahead matters

export class ChaseCam {
  constructor(P, camera, sun = null) {
    this.P = P; this.sun = sun; this.orb = new S1(); this.orbT = 0; this.slope = new S1(); this.wk = new S1(1); this.hopA = new S1(); this.hopB = new S1(); this.airRef = null; this.cam = camera; this.dir = new THREE.Vector3(0, 0, 1); this.first = true;
    this.wide = 0; this.away = 1; // from the options: degrees on top of the angle, times the distance
    this.yaw = new S1(); this.dist = new S1(3); this.h = new S1(1.5); this.side = new S1(); this.y = new S1(); this.lift = new S1(); this.fov = new S1(66); this.roll = new S1();
    this.wRamp = new S1(); this.rampOff = new S3(); this.rampLk = new S3(); this.lead = new S3(); this.wallS = 1; this.rise = new S1(); this.phi = 0; this.turn = 0; this.wasWall = false; this.wOn = new S1(); this.swing = new THREE.Vector3(); this.rel = new THREE.Vector3(); this.wallB = new S1(0.4); this.body = new S3();
    this.shake = 0; this.t = 0; this.backT = 0; this.det = 0; this.tick = 0; this.ta = 0.32; this.sign = 1; this.own = Object.assign(new THREE.Vector3(), { px: 0, pz: 0 }); // own: how fast the camera itself moves
    this.refresh();
  }
  refresh() { // after a map change
    const P = this.P; this.first = true;
    this.ramps = P.OBS.filter((o) => o.kind === 'ramp' && ['Vert', 'Miniramp', 'Spine'].includes(o.name));
    for (const o of this.ramps) { let H = 0; for (let u = 0; u <= o.prof.len; u += 0.25) H = Math.max(H, o.prof.at(Math.min(u, o.prof.len - 1e-4))); o.camH = H; }
    this.bowls = P.OBS.filter((o) => o.kind === 'bowl'); this.quarters = P.OBS.filter((o) => o.quarter);
  }
  snap() { this.first = true; }
  // how much of the way from the rider's head to the camera is free (1 = all of it). Only upright faces count: over a slope behind the rider the camera rises
  free(r, c, ox, oy, oz, wide = 0) { // wide: also this far to the left and right of the camera
    const P = this.P, hx = r.x + ox, hy = r.y + 1.2 + oy, hz = r.z + oz, dx = c.x - r.x, dy = c.y - r.y - 1.2, dz = c.z - r.z, n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.12)), e = Math.hypot(dx, dz) / n; let g0 = P.heightAt(hx, hz);
    for (let i = 1; i <= n + 2; i++) { const t = i / n, x = hx + dx * t, z = hz + dz * t, g = P.heightAt(x, z), wall = g - g0 > e * 2.2; g0 = g; if ((g > Math.max(hy + dy * Math.min(t, 1), r.y + oy + 2.2) && (wall || g > r.y + oy + 5)) || P.shut(x, z)) return Math.max(0.12, (i - 3) / n); }
    if (wide) { const q = wide / (e * n || 1), sx = -dz * q, sz = dx * q; for (const s of [1, -1]) { const x = c.x + ox + sx * s, z = c.z + oz + sz * s; if (P.heightAt(x, z) > c.y + oy + 0.5 || P.shut(x, z)) return 0.88; } }
    return 1;
  }
  // how far ahead to look (seconds, 0.32 at most): not beyond a wall or fence that will stop him
  clear(r, pl) {
    const P = this.P, v = pl.vel, e = Math.hypot(v.x, v.z) * 0.08, up = pl.state === 'ground' ? 0 : Math.max(0, v.y); if (pl.state === 'ground' && pl.n.y < 0.9) return 0.32; let g0 = P.heightAt(r.x, r.z);
    for (let i = 1; i <= 4; i++) { const t = i * 0.08, x = r.x + v.x * t, z = r.z + v.z * t, g = P.heightAt(x, z); if (P.shut(x, z) || (g - g0 > e * 2.2 && g > r.y + 1.6 + up * t)) return (i - 1) * 0.08; g0 = g; }
    return 0.32;
  }
  // a fence at his back, a house along the street: how far round to the side the camera has room (0 = right behind him)
  detour(r, pl, yaw, hold) {
    const D = this.dist.x, H = this.h.x, S = this.side.x, v = pl.vel, vy = pl.state === 'ground' ? 0 : v.y; if (this.tick++ % 4 && !this.first) return this.det;
    const k = (a) => { const s = Math.sin(a), c = Math.cos(a); _a.set(r.x - s * D - c * S, r.y + H, r.z - c * D + s * S); const t = this.ta; return Math.min(this.free(r, _a, 0, 0, 0, 0.3), this.free(r, _a, v.x * t, vy * t, v.z * t, 0.3)); };
    let best = 0, bc = 3 * (1 - k(yaw)); if (bc < (this.det ? 0.02 : 0.15)) return this.det = 0;
    const far = (d) => 0.3 * Math.abs(wrapPi(yaw + d - this.yaw.x)); bc += far(0); // rather on the side where it is already
    for (const d of DET) { const c = 3 * (1 - k(yaw + d)) + 0.5 * Math.abs(d) + far(d) - (d === this.det && !hold ? 0.25 : 0); if (c < bc) { bc = c; best = d; } }
    return this.det = best;
  }
  // lifts the camera over whatever stands under it: sees it coming, goes up in time and comes down slowly. When he climbs, it climbs with him
  over(S, c, top, vel, dt, first) {
    const P = this.P, n = (t, v = vel) => { const g = P.heightAt(c.x + v.x * t, c.z + v.z * t), y = c.y + Math.max(0, vel.y * t - P.G * t * t / 2); return g < top + y - c.y && y < g + 0.2 ? g + 0.2 - y : 0; }, o = this.own, n0 = n(0), n1 = Math.max(n0, n(0.09), n(0.18), n(0.27), n(0.08, o), n(0.16, o), n(0.24, o), n(0.32, o)); // own: on the way round a corner it moves otherwise than the rider
    if (first) S.set(n0); else S.to(n1, n1 > S.x ? 17 : 3.4, dt); if (S.x < n0) { S.x = n0; S.v = Math.max(S.v, 0); } c.y += Math.max(0, S.x);
  }
  ramp(p) { for (const o of this.ramps) { const [u, v] = o.toLocal(p.x, p.z); if (u > 0.3 && u < o.prof.len - 0.3 && Math.abs(v) < o.w / 2 + 0.3) return { o, u, v }; } return null; }
  // never through the rider: a way that leads closer past him than 1.7 m goes round him instead, at 8 rad/s at most
  around(o, dt, first) {
    const a = Math.atan2(o.x, o.z), r = Math.max(1.7, Math.hypot(o.x, o.z)), m = 8 * dt; this.phi = first ? a : this.phi + clamp(wrapPi(a - this.phi), -m, m); o.x = Math.sin(this.phi) * r; o.z = Math.cos(this.phi) * r;
  }
  // he turned round: which way round him has room (walls, the edge of the map)
  room(r, from, by, D, H) {
    const P = this.P, b = P.EDGE, inside = P.MAP.theme === 'hall' || P.MAP.theme === 'hangar'; let n = 0;
    for (const q of [0.2, 0.4, 0.6, 0.8]) { const a = from + by * q, x = -Math.sin(a) * D, z = -Math.cos(a) * D, X = r.x + x, Z = r.z + z; if (P.heightAt(X, Z) > r.y + H - 0.2 || P.heightAt(r.x + x * 0.6, r.z + z * 0.6) > r.y + H - 0.1 || P.shut(X, Z)) continue; n += X > b.x0 + 0.3 && X < b.x1 - 0.3 && Z > b.z0 + 0.3 && Z < b.z1 - 0.3 ? 1 : inside ? 0 : 0.6; }
    return n;
  }
  // is the way from the rider's shins to a camera at this offset free
  sees(r, n, o) { for (const t of [0.2, 0.4, 0.6, 0.8, 1, 1.15]) { const k = 0.3 * (1 - t); if (this.P.heightAt(r.x + n.x * k + o.x * t, r.z + n.z * k + o.z * t) > r.y + n.y * k + o.y * t - 0.12) return false; } return true; }
  inBowl(x, z) { return this.bowls.some((o) => x > o.bb.x0 - 2 && x < o.bb.x1 + 2 && z > o.bb.z0 - 2 && z < o.bb.z1 + 2 && o.dist(x, z) > -2); }
  onWall(x, z) { if (this.inBowl(x, z)) return true; for (const o of this.P.RINGS) { const d = o.dist(x, z); if (d > -1.5 && d < o.L + 1.5) return true; } for (const o of this.quarters) { const [u, v] = o.toLocal(x, z); if (u > -1.5 && u < o.prof.len && Math.abs(v) < o.w / 2 + 0.2) return true; } return false; }
  // which way round for this jump, and how far (radians): the free side, then the sunny one, then the side it is on already
  round(pl, rpos, amount, D, H) {
    const P = this.P, a = pl.air, T = a.t + a.tland, big = clamp((T - 0.55) / 0.5, 0, 1); if (!big || amount <= 0) return 0;
    const ang = (0.55 + 0.5 * big) * big * amount, b = P.EDGE, v = pl.vel, yaw = Math.atan2(v.x, v.z); let best = 0, bc = 1.6;
    for (const s of [1, -1]) {
      const o = yaw + s * ang, cx = -Math.sin(o) * D, cz = -Math.cos(o) * D; let c = 0;
      for (const k of [0.3, 0.55, 0.8, 1]) { const t = a.tland * k, x = rpos.x + v.x * t, z = rpos.z + v.z * t, y = rpos.y + v.y * t - 0.5 * P.G * t * t;
        for (const q of [1.15, 0.7]) { const X = x + cx * q, Z = z + cz * q, h = P.heightAt(X, Z) + 0.5 - (y + H); if (h > 0) c += Math.min(h, 2) * (k === 1 ? 0.6 : 1); if (X < b.x0 || X > b.x1 || Z < b.z0 || Z > b.z1 || P.shut(X, Z)) c += 1; }
        for (const l of P.solidsNear?.(x + cx, z + cz) || []) if (l.x !== undefined && Math.hypot(x + cx - l.x, z + cz - l.z) < l.r + 0.6 && y + H < (l.h ?? 3)) c += 0.8; }
      if (this.sun) c -= 0.45 * (cx * this.sun.x + cz * this.sun.z) / D; if (this.orb.x * s > 0.12) c -= 0.9; else if (s < 0) c -= 0.05;
      if (c < bc) { bc = c; best = s; }
    }
    return best * ang;
  }
  update(dt, pl, rpos, mode) {
    dt = Math.min(dt, 0.05); this.t += dt;
    const P = this.P, M = MODES[mode] || MODES[0], a = pl.air, sp = pl.vel.length(), hs = Math.hypot(pl.vel.x, pl.vel.z), first = this.first; this.first = false;
    const sr = pl.state !== 'crash' && mode !== 1 ? this.ramp(pl.pos) : null, mD = M.dist * (pl.bike ? BK.dist : 1) * this.away;
    // ---- bowl walls and quarter pipes: beside the rider and a little behind, on the open side. He stands square to the wall, so from straight in front of it only his head would show.
    // This only moves the aim of the chase camera, so on the way there and back it goes round him on an arc
    const vert = a && a.vert ? 1 : 0; let n = a ? a.n0 : pl.n; if (pl.state === 'ground' && !sr) for (const t of [0.1, 0.2, 0.32]) { P.normalAt(pl.pos.x + pl.vel.x * t, pl.pos.z + pl.vel.z * t, _n); if (_n.y < n.y - 0.02) n = _m.copy(_n); } // the wall that comes
    const steep = sr ? 0 : a ? vert : pl.state === 'ground' ? smoothstep(0.92, 0.65, n.y) : 0, wall = steep > (this.wasWall ? 0.12 : 0.35) && this.onWall(pl.pos.x, pl.pos.z);
    if (first) this.rise.set(0); const rise = this.rise.to(a ? vert * 0.5 : steep * clamp(pl.vel.y / Math.max(sp, 1) * 1.3, 0, 1), 6, dt); // on the way up he leans back over the camera: it stays low, or only his back would show
    let wy = 0, wh = 0; const wD = mD + (a ? 1.7 : 0.5);
    if (wall) {
      const wx = n.x / Math.hypot(n.x, n.z), wz = n.z / Math.hypot(n.x, n.z), vt = pl.vel.x * wz - pl.vel.z * wx; // vt: speed along the wall
      const cs = this.dir.x * wz - this.dir.z * wx; if (!this.wasWall) this.wallS = Math.abs(cs) > 0.3 && Math.abs(vt) < 3 ? -Math.sign(cs) : -Math.sign(vt || cs || 1); else if (!a && vt * this.wallS > 2.6) this.wallS = -this.wallS; // the side it is on already, unless he comes towards it
      const at = (q) => { const c = Math.cos(q) * wD * this.wallS, e = Math.sin(q) * wD; _a.set(wz * c + wx * e, 0, wz * e - wx * c); _a.y = Math.max(0.8 - rise * 1.1, P.heightAt(rpos.x + _a.x, rpos.z + _a.z) + 0.7 - rpos.y); return _a; };
      let q = 0; for (const e of WALL) { at(e); if (P.heightAt(rpos.x + _a.x, rpos.z + _a.z) < rpos.y + 0.3 && this.sees(rpos, n, _a)) { q = e; break; } } // round towards the open side until nothing stands in the way and it is down in the bowl with him …
      if (!q) for (const e of WALL) { at(q = e); if (this.sees(rpos, n, _a)) break; } // … or at least until it sees him
      if (this.wasWall) this.wallB.to(q, 7, dt); else this.wallB.set(q); at(this.wallB.x); wy = Math.atan2(-_a.x, -_a.z); wh = _a.y + rise * 1.1;
    }
    this.wasWall = wall;
    this.ta = this.clear(rpos, pl);
    // ---- heading
    let yt = this.yaw.x, w = a ? 3.0 : 4.4;
    const back = pl.state === 'ground' && pl.vel.x * pl.nose.x + pl.vel.z * pl.nose.z < 0; this.backT = back && !first ? this.backT + dt : 0;
    if (pl.state === 'crash' || (a && a.vert)) { w = 2.5; } else if (hs > 1.2) { yt = Math.atan2(pl.vel.x, pl.vel.z); w *= smoothstep(1.0, 4.0, hs) * 0.6 + 0.4;
      if (back && this.backT < 0.7 && hs < 4) { const ny = Math.atan2(pl.nose.x, pl.nose.z); if (Math.abs(wrapPi(ny - this.yaw.x)) < Math.abs(wrapPi(yt - this.yaw.x))) yt = ny; } // thrown back off a wall he rolls backwards for a moment before he turns: it waits which way he goes
    } else if (pl.state === 'ground') { const f = pl.fakie ? -1 : 1; yt = Math.atan2(pl.nose.x * f, pl.nose.z * f); w = 2.2; }
    if (wall) { yt = wy; w = a ? 3.6 : 5; }
    const det = wall || sr ? this.det = 0 : this.detour(rpos, pl, (first ? Math.atan2(pl.nose.x, pl.nose.z) : yt) + (a ? this.orbT : 0), yt === this.yaw.x); if (det) { yt += det; w = Math.max(w, 3.6); } if (!wall && !sr && this.wk.x < 0.85) w = Math.max(w, 5.5); // something is between them: get round it
    if (first) this.yaw.set(wall ? wy : Math.atan2(pl.nose.x, pl.nose.z) + det); else {
      let e = wrapPi(yt - this.yaw.x); const l = Math.abs(e), s = Math.sign(e); if (l < 1.2) this.turn = 0; else if (l > 2 && !this.turn) this.turn = this.room(rpos, this.yaw.x, e, this.dist.x, this.h.x) >= this.room(rpos, this.yaw.x, e - s * TAU, this.dist.x, this.h.x) ? s : -s;
      if (this.turn && s !== this.turn) e += this.turn * TAU; this.yaw.to(this.yaw.x + e, w, dt);
    }
    this.dir.set(Math.sin(this.yaw.x), 0, Math.cos(this.yaw.x));
    // ---- framing: close behind the rider; in a big jump round to the side, so that the trick is seen and not just the back
    const bk = pl.bike ? BK : null, mH = M.h * (bk ? bk.h : 1) * (0.4 + 0.6 * this.away), mS = M.side * (bk ? bk.side : 1), mL = M.look * (bk ? bk.look : 1);
    const above = Math.max(0, pl.pos.y - P.heightAt(pl.pos.x, pl.pos.z)), ex = a && !a.vert ? clamp((above - 2) / 5, 0, 1) : 0;
    if (!a) { this.airRef = null; this.orbT = 0; } else if (a !== this.airRef && a.t > 0.04) { this.airRef = a; this.orbT = a.vert || pl.state === 'crash' ? 0 : this.round(pl, rpos, M.air, mD, mH); }
    if (a && a.tland < 0.3 && a.t > 0.25) this.orbT = 0; // on its way back before the wheels touch down
    if (first) { this.orb.set(0); this.slope.set(0); }
    const orb = this.orb.to(this.orbT, this.orbT ? 3.7 : 2.7, dt), ab = clamp(Math.abs(orb), 0, 1), sl = this.slope.to(a || hs < 1.5 || pl.state !== 'ground' ? this.slope.x * (a ? 1 : 0.9) : clamp(pl.vel.y / hs, -0.7, 0.6), 2.4, dt);
    const dT = wall ? wD : mD + Math.min(sp, 14) * 0.03 + ex * 1.1 + vert * 1.8 + ab * 0.45, hT = wall ? wh : mH + ex * 0.6 + vert * 1.2 - ab * 0.22;
    if (first) { this.dist.set(dT); this.h.set(hT); this.side.set(mS); this.y.set(rpos.y); this.lift.set(0); this.wRamp.set(0); this.lead.set(_z); this.roll.set(0); this.fov.set(M.fov + this.wide); }
    const D = this.dist.to(dT, 2.6, dt), H = this.h.to(hT, wall ? 4.5 : 2.8, dt), Sd = this.side.to(wall ? 0 : mS, 3, dt) * (1 - ab * 0.8);
    if (orb) { const c = Math.cos(orb), q = Math.sin(orb), x = this.dir.x; this.dir.set(x * c + this.dir.z * q, 0, this.dir.z * c - x * q); }
    const fy = this.y.to(rpos.y, a ? 14 : 17, dt); // small bumps disappear, big moves are followed
    { const l = Math.min(0.075, 0.55 / Math.max(hs, 1)) * (1 - ab * 0.7); this.lead.to(_a.set(pl.vel.x * l, 0, pl.vel.z * l), 4, dt, _lead); }
    const off = _off.copy(this.dir).multiplyScalar(-D).add(_a.set(-this.dir.z * Sd, H, this.dir.x * Sd)); off.y += fy - rpos.y - sl * D * (sl < 0 ? 0.8 : 0.35) * (1 - this.wOn.to(wall ? 1 : 0, 5, dt)) - rise * Math.min(1.1, H * 0.95 + 0.3);
    const lk = _lk.copy(_lead).add(_a.set(this.dir.z * Sd * 0.35, mL + (fy - rpos.y) * 0.12, -this.dir.x * Sd * 0.35)); // the rider a little beside the middle, the way ahead in view
    // ---- halfpipes: calm side view
    if (sr) {
      const o = sr.o, mid = o.prof.len / 2, q = this.wRamp.x < 0.03;
      if (q) { const [, cv] = o.toLocal(this.cam.position.x, this.cam.position.z); this.sign = cv - sr.v >= 0 ? 1 : -1; }
      const [wx, wz] = o.toWorld(lerp(mid, sr.u, 0.35), sr.v + this.sign * (o.camH > 2.5 ? 7.2 : 5.6)), [lx, lz] = o.toWorld(lerp(mid, sr.u, 0.75), sr.v);
      _a.set(wx, o.camH * 0.6 + 1.6, wz).sub(rpos); _b.set(lx, lerp(o.camH * 0.45, rpos.y + 0.6, 0.7), lz).sub(rpos);
      if (q) { this.rampOff.set(_a); this.rampLk.set(_b); } else { this.rampOff.to(_a, 9, dt, _a); this.rampLk.to(_b, 9, dt, _b); }
    }
    const wr = smoothstep(0, 1, clamp(this.wRamp.to(sr ? 1 : 0, 2.6, dt), 0, 1));
    if (wr > 0) { off.lerp(this.rampOff.get(_a), wr); lk.lerp(this.rampLk.get(_b), wr); }
    this.around(off, dt, first);
    if (first) this.body.set(_z); else this.body.to(pl.state === 'ground' ? _a.copy(pl.n).multiplyScalar(0.8).setY((pl.n.y - 1) * 0.8) : _z, 7, dt, _b); lk.addScaledVector(this.body.get(_a), 1 - wr); // on a slope his body leans away from the wheels: look at that
    // ---- low obstacles lift the camera. Looks ahead a quarter second.
    let lift = 0; const ta = Math.min(0.25, this.ta), gA = P.heightAt(rpos.x + pl.vel.x * ta, rpos.z + pl.vel.z * ta) - rpos.y, up4 = pl.state === 'crash' || gA > 2.6 ? 0 : Math.max(0, gA, a ? pl.vel.y * 0.25 - 0.31 : 0); // how much higher he is himself by then: what he climbs is no obstacle
    for (let k = 0; k < 2; k++) for (let i = 2; i <= 9; i++) {
      const eye = rpos.y + 0.45 + up4 * k;
      const t = i / 8, x = rpos.x + off.x * t + pl.vel.x * ta * k, z = rpos.z + off.z * t + pl.vel.z * ta * k, g = P.heightAt(x, z), y = eye + (off.y - 0.45) * Math.min(t, 1);
      if (g < rpos.y + up4 * k + 3.4 && g + 0.3 > y) lift = Math.max(lift, (g + 0.3 - y) / Math.max(0.45, Math.min(t, 1)));
    }
    const lf = this.lift.to(Math.min(lift, 4), lift > this.lift.x ? 10 : 2.4, dt);
    off.y += Math.max(0, lf);
    const c = _c.copy(rpos).add(off);
    if (P.MAP.theme === 'hall' || P.MAP.theme === 'hangar') { const b = P.BOUNDS; c.x = clamp(c.x, b.x0 + 0.2, b.x1 - 0.2); c.z = clamp(c.z, b.z0 + 0.2, b.z1 - 0.2); c.y = Math.min(c.y, P.MAP.theme === 'hangar' ? 24 : 9.5); }
    { const o = this.own, q = first || dt < 1e-4 ? 0 : 1 - Math.exp(-22 * dt); if (first) o.set(0, 0, 0); else if (q) { o.x += ((c.x - o.px) / dt - o.x) * q; o.z += ((c.z - o.pz) / dt - o.z) * q; const l = Math.hypot(o.x, o.z); if (l > 16) { o.x *= 16 / l; o.z *= 16 / l; } } }
    const y0 = c.y; this.over(this.hopA, c, rpos.y + 3.4, pl.vel, dt, first); const hA = c.y - y0; // last resort, seldom reached
    { // never inside a house or behind a wall: from the rider's head to the camera, stopped in front of the first upright face. It sees the wall coming (his way and its own swing round him) and eases in and out.
      const S = this.swing; _a.copy(c).sub(rpos); if (first) S.set(0, 0, 0); else if (dt > 1e-4) { _b.copy(_a).sub(this.rel).multiplyScalar(1 / dt); if (_b.lengthSq() > 144) _b.setLength(12); S.lerp(_b, 1 - Math.exp(-14 * dt)); } this.rel.copy(_a);
      const at = (t) => _b.copy(c).addScaledVector(S, t);
      const k0 = this.free(rpos, c, 0, 0, 0), vy = pl.state === 'ground' ? 0 : pl.vel.y, t1 = Math.min(0.16, this.ta), t2 = this.ta, k1 = first ? k0 : Math.min(k0, this.free(rpos, at(0.16), pl.vel.x * t1, vy * 0.16, pl.vel.z * t1), this.free(rpos, at(0.32), pl.vel.x * t2, vy * 0.32 - (vy ? 0.4 : 0), pl.vel.z * t2)), W = this.wk; if (first) W.set(k0); else W.to(k1, k1 >= W.x && W.v >= 0 ? 2.6 : 15, dt); // comes in fast, stops fast, goes out slowly
       if (W.x > k0) { W.x = k0; W.v = Math.min(W.v, 0); }
      const k = clamp(W.x, 0.1, 1), hy = rpos.y + 1.2; if (k < 0.995) { c.y = y0 + hA * smoothstep(0.6, 0.97, k); c.x = rpos.x + (c.x - rpos.x) * k; c.z = rpos.z + (c.z - rpos.z) * k; c.y = hy + (c.y - hy) * k + (1 - k) * 0.9; } this.over(this.hopB, c, rpos.y + 5, pl.vel, dt, first); } // pulled in, it need not clear what stands further out
    if (this.shake > 0) { const q = this.shake * this.shake * 0.12; c.y += Math.sin(this.t * 43) * q; this.shake = Math.max(0, this.shake - dt * 2); }
    this.cam.position.copy(c); this.own.px = c.x; this.own.pz = c.z; this.cam.lookAt(_a.copy(rpos).add(lk));
    this.cam.rotateZ(this.roll.to(pl.state === 'ground' ? clamp(pl.lean, -1, 1) * 0.022 : 0, 3, dt));
    const f = this.fov.to(Math.min(M.fov + (bk ? bk.fov : 0) + (pl.bike ? Math.max(0, sp - 5) * 1.5 : clamp(sp - 2.5, 0, 7) * 1.9), M.fmax + 6) + this.wide, 2.4, dt);
    if (Math.abs(this.cam.fov - f) > 0.01) { this.cam.fov = f; this.cam.updateProjectionMatrix(); }
  }
}
const V = () => new THREE.Vector3(), _n = V(), _m = V(), _z = V(), _a = V(), _b = V(), _c = V(), _off = V(), _lk = V(), _lead = V();

// Rail snaps, wall contacts and coping lock-ins move the rider by up to a few decimetres in one physics step.
// The picture blends such a jump away over a few frames instead of showing it.
export class Glide {
  constructor() { this.e = V(); this.l = null; this.pv = V(); }
  snap() { this.l = null; this.e.set(0, 0, 0); }
  apply(p, vel, dt) { // p: interpolated position, changed in place
    if (this.l) { _a.copy(p).sub(this.l); const m = Math.max(vel.length(), this.pv.length()) * dt * 1.25 + 0.035, d = _a.length(); if (d > m && d < 2.2) this.e.addScaledVector(_a, -(d - m) / d); else if (d >= 2.2) this.e.set(0, 0, 0); } else this.l = V();
    this.l.copy(p); this.pv.copy(vel); this.e.multiplyScalar(Math.exp(-13 * dt)); return p.add(this.e);
  }
}

// How the rider turns on screen: follows the physics without snapping at lips, landings, edges or steering.
const _pq = new THREE.Quaternion(), _pi = new THREE.Quaternion();
export class Poise {
  constructor() { this.snap = true; this.st = null; this.t = 9; this.lift = 0; this.was = new THREE.Quaternion(); this.o = new THREE.Quaternion(); }
  apply(q, pl, fall, dt) { // q: the turn on screen, changed in place
    pl.visualQuat(_pq); const st = pl.state, down = st === 'crash'; if (down) fall.orient(pl, _pq);
    if (this.snap) { fall.reset(); this.t = 9; } else if (st === 'air' && st !== this.st) { this.o.copy(_pq).invert().multiply(this.was); this.t = 0; } // the last bit of a lip is round: what jumps there fades out, soft at both ends
    if (down) this.t = 9; else if (this.t < 0.6) { const x = 15 * (this.t += dt); _pq.multiply(_pi.identity().slerp(this.o, (1 + x) * Math.exp(-x))); }
    this.st = st; this.was.copy(_pq); this.lift = this.snap ? pl.seat || 0 : lerp(this.lift, pl.seat || 0, 1 - Math.exp(-(st === 'ground' ? 34 : 18) * dt)); // lift: the middle of the vehicle above the surface
    const off = q.angleTo(_pq), rate = (down ? 14 : fall.ease > 0 ? 13 : st === 'air' ? 28 : 30) / (1 + (st === 'air' ? 0.35 : 1.3) * Math.max(0, off - 0.25)); // big corrections take a moment longer
    if (this.snap || (!fall.busy && off > 2.9)) { q.copy(_pq); this.snap = false; } else q.slerp(_pq, 1 - Math.exp(-rate * dt));
  }
}
