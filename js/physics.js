// Scooter rider physics: rolling, pushing, pumping, airs, whips, barspins, grinds, manuals.
import * as THREE from 'three';
import * as P from './park.js';
import { clamp, lerp, smoothstep } from './noise.js';
import { DEFAULT_MOVES, HOLDS, RISKY, SHAKY } from './moves.js';

const UP = new THREE.Vector3(0, 1, 0);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3();
const _q3 = new THREE.Quaternion(), _q4 = new THREE.Quaternion(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4();
const PREV_N = new THREE.Vector3();
const TAU = Math.PI * 2;
const SPIN_MAX = TAU * 1.5;
const FLIP_MAX = TAU * 1.35;
const CORK_MAX = TAU * 1.32, SLANT = 0.56; // cork: a salto around a slanting axis, this far tilted from the one of a plain flip
const WHIP_MAX = TAU * 2.0;
const BAR_MAX = TAU * 2.4;
const FULL_MAX = TAU * 1.75;
const SFLIP_MAX = TAU * 1.7;
const CALM = { whip: 0.88, bar: 0.76, full: 0.9, sflip: 0.92 }; // the first turn goes round a little slower, so that he sees when to let go
const CATCH = 1.05; // a deck or a bar that comes to rest this close to straight is caught (radians)
const HOME = { whip: 5.6, bar: 6.4, full: 5.2, sflip: 5, flip: 3.9, spin: 2.8 }; // let go in the middle of a turn: this fast he brings it home, in radians a second. Whoever jumps high has the time for it
const REV = 2.3, FAKIE = 0.8; // pushing himself backwards from a standstill (m/s), and what is left of the pace when he pushes on backwards
export const DT = 1 / 240;
const FAST = 15.9; // m/s on a downhill, about 57 km/h
const SOAK = 0.25; // seconds in which arms and legs take the push out of a lip

export function basisQuat(nose, up, out) {
  const z = _a.copy(nose).normalize();
  const x = _b.crossVectors(up, z);
  if (x.lengthSq() < 1e-8) x.set(1, 0, 0);
  x.normalize();
  const y = _c.crossVectors(z, x);
  _m.makeBasis(x, y, z);
  return out.setFromRotationMatrix(_m);
}
const ROUND = [0.35, -0.35, 0.7, -0.7, 1.05, -1.05, 1.4, -1.4];
const wrap = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
export const nearestTurn = (a) => Math.round(a / TAU) * TAU;

// The rider turns by himself: everything goes round as long as the key is down. Let go and the swing still carries him: past the middle he comes
// round, after a short tap he falls back to where he was. Only what stops in between stays there.
/** eases a turn that was let go: every `step` radians it is straight again. on, back: how much he can save forwards and backwards, pull: how fast */
function letGo(angle, rate, step, stop, dt, on, back, pull, time = 9) {
  const d = rate < 0 ? -1 : 1, end = (angle + rate / stop) * d, next = Math.ceil(end / step - 1e-6) * step, to = next - end < on ? next : end - next + step < back ? next - step : null;
  if (to !== null) pull = clamp(Math.abs(to * d - angle) / Math.max(0.08, time - 0.12), pull, pull * 1.5); // little time left: he hurries
  return lerp(rate, to === null ? 0 : clamp((to * d - angle) * 7, -pull, pull), 1 - Math.exp(-stop * dt));
}

// the ride area ends a hand's width before the edge: right on the edge of the layout the ground under a deck is gone
const _in = {}; const inner = () => { const b = P.EDGE, e = 0.35; _in.x0 = b.x0 + e; _in.x1 = b.x1 - e; _in.z0 = b.z0 + e; _in.z1 = b.z1 - e; return _in; };
const _h = new THREE.Vector3();
let PROBE = null; const GO = { up: true };
export const SC_MAX = 9.7, SC_BOWL = 7.8; // scooter: 35 km/h, in a bowl 28
export const CLIMB = [0.45, 0.85]; // how much a ramp slows him down: with W he pumps, without he just rolls. The faster he comes, the less the pumping adds
const steep = (up, v) => lerp(CLIMB[up ? 0 : 1], 1, clamp((v - 7) / 2.7, 0, 1));
export class Player {
  constructor(events) {
    this.ev = events; this.moves = DEFAULT_MOVES; this.on = {};
    this.pos = new THREE.Vector3();
    this.vel = new THREE.Vector3();
    this.nose = new THREE.Vector3(0, 0, 1);
    this.n = new THREE.Vector3(0, 1, 0);
    this.q = new THREE.Quaternion();
    this.state = 'ground';
    this.charge = 0; this.queued = null; this.air = null; this.grind = null; this.crash = null; this.manual = null;
    this.safe = []; this.safeT = 0;
    this.bike = false; this.crank = 0; this.pedal = 0; this.comp = 0; this.landAssist = true; this.balanceAssist = false; this.steerAssist = false;
    this.help(false);
    this.mods = { push: 1, whip: 1, bar: 1, spin: 1 };
    this.lean = 0; this.brake = 0; this.push = 0; this.pushPhase = 0; this.pushing = false; this.rollT = 0; this.legs = 0;
    this.railCool = 0; this.time = 0; this.fakie = false; this.groundT = 0; this.wallT = this.softT = 0; this.glT = this.glS = 0; this.turn = 0;
    this.flow = 0; this.soak = 0; this.sw = 0; this.downT = 0; this.still = 0; this.rev = false; // riding backwards: 1 = he landed that way, 2 = he pushed himself back; downT: how long S is down, rev: he is pushing back now
    this.prev = new THREE.Vector3(); this.nPrev = new THREE.Vector3(0, 1, 0);
  }
  /** riding help: finishes turns, aims jumps, keeps the pace. Off unless it is switched on: he does it himself */
  help(on) { this.speedAssist = this.turnAssist = !!on; }
  /** on a downhill track */
  get trail() { return !!P.TRAIL; }
  spawn(x, z, yaw = 0, speed = 0) {
    const y = P.heightAt(x, z);
    this.pos.set(x, y, z);
    this.nose.set(Math.sin(yaw), 0, Math.cos(yaw));
    P.normalAt(x, z, this.n);
    this.nose.addScaledVector(this.n, -this.nose.dot(this.n)).normalize();
    this.vel.copy(this.nose).multiplyScalar(speed);
    this.state = 'ground'; this.air = null; this.grind = null; this.crash = null; this.manual = null; this.charge = 0; this.queued = null;
    this.fakie = false; this.flow = 0; this.sw = 0; this.downT = 9; this.still = 0; this.rev = false; this.turn = 0; this.safe.length = 0; this.lastS = undefined; this.auto = 0;
    basisQuat(this.nose, this.n, this.q);
  }
  get speed() { return this.vel.length(); }

  step(dt, inp) {
    this.time += dt; this.pressed = !!inp.jump && !this.jumpWas; this.jumpWas = !!inp.jump;
    this.railCool = Math.max(0, this.railCool - dt);
    this.wallT = Math.max(0, this.wallT - dt); this.softT = Math.max(0, this.softT - dt); this.glS = Math.max(0, this.glS - dt);
    this.turn = Math.abs(this.turn) < 0.01 ? 0 : this.turn * Math.exp(-9 * dt);
    if (this.state === 'crash') return this.crashStep(dt, inp);
    // pushing against something for a second without getting anywhere: turn towards the open side
    if (this.state === 'ground' && inp.up && !inp.jump) {
      this.hangT = (this.hangT || 0) + dt; if (!this.hangP) this.hangP = this.pos.clone();
      if (this.hangP.distanceToSquared(this.pos) > 0.16) { this.hangP.copy(this.pos); this.hangT = 0; }
      else if (this.hangT > (this.turnAssist ? 0.9 : 2.2)) { this.hangT = 0; this.crash = { t: 0, dir: _h.set(this.nose.x, 0, this.nose.z).lengthSq() > 0.01 ? _h.normalize() : _h.set(0, 0, 1) }; this.recover(true); }
    } else this.hangT = 0;
    if (this.state === 'grind') return this.grindStep(dt, inp);

    this.prev.copy(this.pos);
    this.nPrev.copy(this.n);
    const prevGap = this.pos.y - P.heightAt(this.pos.x, this.pos.z);
    this.vel.y -= P.G * dt;
    if (this.state === 'ground' && this.bike && this.speedAssist && this.fast(this.vel)) { inp = { ...inp, up: false, down: true }; this.vel.multiplyScalar(1 - 6 * dt / this.vel.length()); }
    if (this.state === 'ground') this.groundForces(dt, inp);
    else this.airControl(dt, inp);
    this.pos.addScaledVector(this.vel, dt);

    if (this.state !== 'grind') { this.collideSolids(); this.collideWalls(); }
    // fence
    const b = inner();
    if (this.pos.x < b.x0) { this.pos.x = b.x0; this.vel.x = Math.abs(this.vel.x) * 0.3; }
    if (this.pos.x > b.x1) { this.pos.x = b.x1; this.vel.x = -Math.abs(this.vel.x) * 0.3; }
    if (this.pos.z < b.z0) { this.pos.z = b.z0; this.vel.z = Math.abs(this.vel.z) * 0.3; }
    if (this.pos.z > b.z1) { this.pos.z = b.z1; this.vel.z = -Math.abs(this.vel.z) * 0.3; }

    let g = P.heightAt(this.pos.x, this.pos.z);
    // walls: a step up that the rider did not come over the top of
    if (this.pos.y < g - 0.02 && this.isWall(g, prevGap)) {
      this.hitWall(dt);
      g = P.heightAt(this.pos.x, this.pos.z);
    }
    const gap = this.pos.y - g;
    if (gap <= 0) {
      const wasFlat = this.state === 'ground' && this.n.y > 0.97;
      this.ground(this.pos.x, this.pos.z, this.n);
      if (wasFlat && gap < -0.1 && this.n.y > 0.9) { this.pos.y = g; this.vel.y = 0; this.vel.multiplyScalar(0.9); this.n.set(0, 1, 0); if (this.wallT <= 0) { this.ev.bump?.(2); this.wallT = 0.3; } } // up a kerb: a bump, not a wall
      // rolling along a tread or box top right at its edge: the riser behind the edge is not the surface
      if (wasFlat && this.n.y < 0.8 && Math.abs(g - P.heightAt(this.prev.x, this.prev.z)) < 0.01) this.n.set(0, 1, 0);
      this.pos.y = g;
      if (this.state === 'air') this.land();
      else if (gap > -0.12 && (this.lift || (this.vel.y > 0.5 && this.vel.dot(this.n) > 1.2))) this.takeoff(inp);
      else this.contact();
    } else if (this.state === 'ground') {
      PREV_N.copy(this.n);
      this.ground(this.pos.x, this.pos.z, this.n);
      const vn = this.vel.dot(this.n);
      const convex = vn > 0.2 && PREV_N.dot(this.n) < 0.995 && this.vel.y > 0.3;
      const n = this.n, sp = this.vel.length();
      // rolling over a coping into a steep wall: stay on it (drop-in)
      let dropIn = n.y < 0.85 && n.x * this.vel.x + n.z * this.vel.z > 0 && this.vel.y < 0.5 && sp < 8 && gap < 0.9;
      if (dropIn) {
        // a real wall stays steep a little further on; a step edge is flat again
        const vh = Math.hypot(this.vel.x, this.vel.z) || 1;
        // stairs: a riser looks steep, but a tread follows within half a metre
        for (const d of [0.12, 0.24, 0.36, 0.48]) {
          P.normalAt(this.pos.x + this.vel.x / vh * d, this.pos.z + this.vel.z / vh * d, _d);
          if (_d.y > 0.9) { dropIn = false; break; }
        }
        if (dropIn && gap > 0.15 && this.stepBetween(this.prev.x, this.prev.z, this.pos.x, this.pos.z) < -0.15) dropIn = false;
      }
      if (!this.lift && (gap < (this.bike ? 0.18 : 0.1) && vn < (this.bike ? 2.4 : 1.2) && !(convex && vn > (this.bike ? 0.9 : 0)) || dropIn)) { this.pos.y = g; this.contact(); }
      else this.takeoff(inp);
    }
    if (this.state === 'air' && this.railCool <= 0) this.checkRails(inp);
    if (P.TRAIL && this.state === 'ground' && P.TRAIL.find(this.pos.x, this.pos.z) && Math.abs(P.TRAIL.q.l) < 5) this.lastS = P.TRAIL.q.s;
  }

  // how far the rider and the vehicle reach towards a wall (nx, nz: away from the wall)
  reach(nx, nz) {
    if (this.state === 'crash') return 0.36; const h = Math.hypot(this.nose.x, this.nose.z); if (h < 0.3) return 0.34;
    const c = Math.abs(this.nose.x * nx + this.nose.z * nz) / h; return c * (this.bike ? 1.0 : 0.56) + Math.sqrt(1 - Math.min(1, c * c)) * (this.bike ? 0.42 : 0.34);
  }
  // off something upright: bounces back a little (e). Rubbing along it costs speed by how hard he is pressed against it (mu), and the front wheel turns along it
  glance(nx, nz, e, mu) {
    const v = this.vel, vn = v.x * nx + v.z * nz; if (vn >= 0) return 0;
    const tx = -nz, tz = nx, vt = v.x * tx + v.z * tz, s = Math.sign(vt), q = s * Math.min(Math.abs(vt), -vn * (1 + e) * mu); v.x -= (1 + e) * vn * nx + q * tx; v.z -= (1 + e) * vn * nz + q * tz;
    if (this.state === 'ground' && !this.manual && this.n.y > 0.85 && Math.abs(vt) > (this.turnAssist ? 0.5 : Math.max(0.5, -1.4 * vn)) && (this.nose.x * nx + this.nose.z * nz) * (this.fakie ? -1 : 1) < -0.02) { this.glX = tx * s + nx * 0.12; this.glZ = tz * s + nz * 0.12; this.glT = 0.35; }
    return -vn;
  }
  // on the bike towards the fence round a meadow, faster than he can take it, and nothing to ride on in between: he brakes in time
  fast(v) {
    if (!P.MAP.rim) return false; const e = P.EDGE, p = this.pos, sp = Math.hypot(v.x, v.z); if (sp < 8) return false;
    for (const [o, d] of [[-v.x, p.x - e.x0], [v.x, e.x1 - p.x], [-v.z, p.z - e.z0], [v.z, e.z1 - p.z]]) {
      if (o < 6.5 || d - 1.7 > (o * o - 40) / (23 * o / sp)) continue; const h = P.heightAt(p.x, p.z), l = d * sp / o; let up = false; for (let i = 1; i < 6 && !up; i++) up = P.heightAt(p.x + v.x / sp * l * i / 6, p.z + v.z / sp * l * i / 6) > h + 0.35; if (!up) return true;
    }
    return false;
  }
  /** head-on into a wall this fast (m/s) he falls. A scooter gets there only from a mega ramp, at its own pace he just bounces off */
  get hard() { return this.bike ? 9 : 12; }
  // upright faces stop the whole rider, front wheel included, not only the point under the feet
  collideWalls() {
    const p = this.pos, v = this.vel, ring = P.MAP.round || P.MAP.ring, rim = P.MAP.rim;
    const push = (nx, nz, pen, hard = this.hard) => {
      const vn = v.x * nx + v.z * nz; pen = Math.min(pen, Math.max(0.016, -vn * DT * 1.5)); p.x += nx * pen; p.z += nz * pen; if (vn >= 0) return; this.glance(nx, nz, 0.25, 0.35);
      if (-vn > hard && this.wallT <= 0 && this.state !== 'crash') this.startCrash('wall'); else if (-vn > 1.5 && this.wallT <= 0) { this.ev.bump?.(-vn); this.wallT = 0.3; }
    };
    // fence, rope or wall at the edge. High in the air above a rope he is not thrown back, he just gets slower
    const slow = (nx, nz, d) => { const o = -(v.x * nx + v.z * nz) - 0.3 - 3 * Math.max(0, d - 0.9); if (o > 0) { v.x += o * nx; v.z += o * nz; } }, high = this.state === 'air' && !this.air?.vert && (P.MAP.round || rim) && p.y > 1.1 + P.heightAt(p.x, p.z);
    if (rim) { const e = P.EDGE, tall = P.MAP.tall, side = (nx, nz, d, i) => { if (high && d < 3 && !tall?.[i]) slow(nx, nz, d); if (d < 1.2) { const R = this.reach(nx, nz) + 0.1; if (d < R) push(nx, nz, R - d, 14); } }; side(1, 0, p.x - e.x0, 0); side(-1, 0, e.x1 - p.x, 1); side(0, 1, p.z - e.z0, 2); side(0, -1, e.z1 - p.z, 3); }
    if (ring) { const d = Math.hypot(p.x, p.z); if (high && P.MAP.round && d > ring - 3) slow(-p.x / d, -p.z / d, ring - d); if (d > ring - 1.1) { const nx = -p.x / d, nz = -p.z / d, R = this.reach(nx, nz) + 0.1; if (d > ring - R) push(nx, nz, d - ring + R); } }
    if (P.MAP.oval) { const d = P.oval(...P.MAP.oval, p.x, p.z); if (d < 1.2) { const nx = P.OV.x, nz = P.OV.z, R = this.reach(nx, nz) + 0.1; if (d < R) push(nx, nz, R - d, 14); } }
    if (this.air?.vert) return;
    for (const o of P.wallsNear(p.x, p.z)) {
      const [u, w] = o.toLocal(p.x, p.z), cu = clamp(u, o.u0, o.u1), cw = clamp(w, o.v0, o.v1), du = u - cu, dw = w - cw, d = Math.hypot(du, dw); if (d < 1e-6 || d > 1.2) continue;
      const h = o.h(clamp(cu, o.u0 + 1e-3, o.u1 - 1e-3), clamp(cw, o.v0 + 1e-3, o.v1 - 1e-3)); if (!(h > p.y + 0.9)) continue;
      const nu = du / d, nw = dw / d, nx = nu * o.fx + nw * o.rx, nz = nu * o.fz + nw * o.rz, R = this.reach(nx, nz); if (d >= R) continue;
      if (o.mat !== 'building' && P.slopeAt(p.x, p.z) > 0.35) continue; // a transition that leads up to this edge
      push(nx, nz, R - d);
    }
  }

  // props (palms, benches, rails, the other rider): push out sideways and bounce off
  collideSolids() {
    const RR = 0.28, p = this.pos, v = this.vel;
    const hit = (nx, nz, pen, soft) => { // soft: the foot of an arch full of air (which way its middle lies; a third number: the head of a bridge, beside it is nothing but the gorge), the railing of a bridge. He slides round it and rides on
      const vn = v.x * nx + v.z * nz; pen = Math.min(pen, Math.max(0.016, -vn * DT * 1.5)); p.x += nx * pen; p.z += nz * pen;
      if (vn < 0) {
        if (soft) {
          const sp = Math.hypot(v.x, v.z), vt = v.z * nx - v.x * nz;
          if (soft.length) { if (this.softT <= 0) { // the foot of an arch turns him past it, nearly head-on towards the middle of the gate
            const on = Math.abs(vt) < 0.45 * sp || (soft[2] && nx * soft[0] + nz * soft[1] > 0), m = soft[1] * nx - soft[0] * nz < 0 ? -1 : 1, s = on ? m : vt < 0 ? -1 : 1, a = (on && vt * m < 0 ? Math.asin(-vt * m / sp) : 0) + 0.42 * clamp(-vn / sp, 0.3, 1), c = Math.cos(a) * 0.86, k = -Math.sin(a) * 0.86 * s, x = v.x; v.x = c * x - k * v.z; v.z = c * v.z + k * x; this.softT = 0.3;
          } } else { const s = vt < 0 ? -1 : 1, q = Math.sqrt(vt * vt + 0.6 * vn * vn); v.x = -nz * s * q + nx * 0.4; v.z = nx * s * q + nz * 0.4; }
          if (this.state === 'ground' && !this.manual) { this.glX = v.x; this.glZ = v.z; this.glT = this.glS = 0.25; }
        } else this.glance(nx, nz, 0.2, 0.35);
        if (!soft && -vn > this.hard && this.wallT <= 0 && this.state !== 'crash') this.startCrash('wall');
        else if (-vn > 2 && this.wallT <= 0) { this.ev.bump?.(-vn); this.wallT = 0.25; }
      }
    };
    for (const o of P.solidsNear(p.x, p.z)) {
      if (o.x !== undefined) {
        const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), R = o.r + RR;
        if (d >= R || p.y > (o.h ?? 3)) continue;
        if (d < 1e-4) { hit(1, 0, R, o.soft); continue; }
        hit(dx / d, dz / d, R - d, o.soft);
      } else {
        const vx = o.bx - o.ax, vz = o.bz - o.az, L2 = vx * vx + vz * vz;
        const t = clamp(((p.x - o.ax) * vx + (p.z - o.az) * vz) / L2, 0, 1);
        const cx = o.ax + vx * t, cz = o.az + vz * t;
        const dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz), R = o.r + RR;
        if (d >= R) continue;
        if (o.rail) {
          // a rail only blocks if it is between the feet and the shoulders
          const ry = o.ya + (o.yb - o.ya) * t;
          // in the air you can hop onto it; only a rail well above the feet blocks you
          const low = this.state === 'air' ? p.y + 0.5 : p.y + 0.06;
          if (!(ry > low && ry < p.y + 1.5)) continue;
        } else if (p.y < (o.y0 ?? -1) || p.y > (o.y1 ?? 3)) continue;
        const soft = !o.rail && o.r <= 0.05; if (d < 1e-4) { hit(-vz / Math.sqrt(L2), vx / Math.sqrt(L2), R, soft); continue; }
        hit(dx / d, dz / d, R - d, soft);
      }
    }
  }

  // ground normal that is not fooled by the riser of a kerb, box or deck next to the wheels
  ground(x, z, out) {
    P.normalAt(x, z, out); if (out.y > 0.72) return out;
    const l = Math.hypot(out.x, out.z), dx = out.x / l * 0.05, dz = out.z / l * 0.05; if (Math.abs(this.stepBetween(x - dx, z - dz, x + dx, z + dz)) < 0.1) return out;
    const g = P.heightAt(x, z), up = Math.abs(P.heightAt(x - dx, z - dz) - g) < Math.abs(P.heightAt(x + dx, z + dz) - g) ? -2.4 : 2.4; return P.normalAt(x + dx * up, z + dz * up, out);
  }
  // the biggest sudden step in the ground between two points (0 on smooth ground, however steep)
  stepBetween(ax, az, bx, bz) {
    let a = P.heightAt(ax, az), b = P.heightAt(bx, bz);
    for (let i = 0; i < 5; i++) { const mx = (ax + bx) / 2, mz = (az + bz) / 2, m = P.heightAt(mx, mz); if (Math.abs(m - a) > Math.abs(b - m)) { bx = mx; bz = mz; b = m; } else { ax = mx; az = mz; a = m; } }
    return b - a;
  }
  isWall(g, prevGap) {
    const p = this.prev;
    const g0 = P.heightAt(p.x, p.z);
    const rise = g - g0;
    if (rise < 0.12) return false;
    if (this.state === 'air') return this.pos.y < g - 0.3 || (prevGap > -0.05 && this.prev.y < g - 0.3);
    if (rise > 0.35 && this.stepBetween(p.x, p.z, this.pos.x, this.pos.z) > 0.35) return true;
    const dist = Math.hypot(this.pos.x - p.x, this.pos.z - p.z) + 1e-4;
    const s0 = P.slopeAt(p.x, p.z), s1 = P.slopeAt(this.pos.x, this.pos.z);
    return rise > dist * Math.max(s0, s1, 0.2) * 1.6 + 0.08;
  }
  hitWall() {
    const p = this.prev, x = this.pos.x, z = this.pos.z;
    // wall normal from the height jump direction (points back toward the rider)
    const e = 0.2;
    const gx = P.heightAt(x + e, z) - P.heightAt(x - e, z);
    const gz = P.heightAt(x, z + e) - P.heightAt(x, z - e);
    const nw = _a.set(-gx, 0, -gz);
    if (nw.lengthSq() < 1e-6) nw.set(p.x - x, 0, p.z - z);
    nw.normalize();
    { // slides along it; at a corner, where the heights tell nothing about its direction, the first way round that is free
      const dx = x - p.x, dz = z - p.z, l = Math.hypot(dx, dz) || 1, g0 = P.heightAt(p.x, p.z), free = (X, Z) => P.heightAt(X, Z) - g0 < 0.12, d = dx * nw.x + dz * nw.z; let X = p.x + dx - d * nw.x, Z = p.z + dz - d * nw.z;
      if (d >= 0 || !free(X, Z)) { X = p.x; Z = p.z; for (const a of ROUND) { const c = Math.cos(a) / l, s = Math.sin(a) / l, tx = dx * c + dz * s, tz = dz * c - dx * s, m = Math.max(l, 0.02); if (!free(p.x + tx * m, p.z + tz * m)) continue; const k = dx * tx + dz * tz, q = dx * tz - dz * tx > 0 ? -1 : 1; X += tx * k; Z += tz * k; nw.set(tz * q, 0, -tx * q); break; } }
      this.pos.x = X; this.pos.z = Z;
    }
    const vn = this.vel.x * nw.x + this.vel.z * nw.z;
    if (vn < 0) {
      this.glance(nw.x, nw.z, 0.25, 0.4);
      if (-vn > this.hard && this.wallT <= 0 && this.state !== 'crash' && P.heightAt(x, z) - p.y > 1) this.startCrash('wall');
      else if (this.wallT <= 0) this.ev.bump?.(-vn);
      this.wallT = 0.3;
    }
  }

  contact() {
    const vn = this.vel.dot(this.n), s = this.vel.length();
    this.vel.addScaledVector(this.n, -vn);
    if (this.bike && vn < -0.2 && s > 1) { const q = this.vel.length(); this.vel.multiplyScalar(lerp(1, s / q, smoothstep(0.74, 0.9, q / s))); } // big wheels roll through the foot of a slope: it turns the pace round and does not swallow it, unless it is steep like a wall
    this.groundT += DT;
  }

  // the scooter rides at up to about 35 km/h: ramps carry that pace up to the coping, but do not pile speed on top of it on the way down
  cruise(dt, inp) {
    const n = this.n, v = this.vel, sp = v.length(); let top = this.top();
    if (sp > 5) for (const k of P.KICKERS) if (k.mega) { const [u, w] = k.o.toLocal(this.pos.x, this.pos.z); if (Math.abs(w) < k.o.w / 2 && u > 0 && (k.o.fast || u < k.u + 1)) { top = k.o.fast ? k.o.fast + 1.4 : 16; if (k.o.fast && inp.up && sp < k.o.fast && n.y > 0.9 && !this.fakie) v.multiplyScalar(1 + 2.2 * dt / sp); break; } } // on the giant line the pushes go on at full pace, so that he gets over the next jump after a bad landing too
    if (n.y > 0.97) this.runUp = sp; else {
      let g = 1; if (v.y > 0) g = this.speedAssist ? lerp(0.62, inp.up ? lerp(0.36, 0.16, smoothstep(0.62, 0.8, n.y)) : 0.45, smoothstep(3.2, 6.2, this.runUp || 0)) : steep(inp.up, this.runUp || 0); else g = clamp((top + 0.7 - sp) / 1.4, 0, 1);
      const a = (1 - g) * P.G * dt; v.x -= a * n.x * n.y; v.y += a * (1 - n.y * n.y); v.z -= a * n.z * n.y;
    }
    if (sp > top + 0.3) v.multiplyScalar(1 - Math.min(0.5, (sp - top - 0.3) * 2.4 * dt / sp));
  }

  /** as fast as he gets by himself */
  top() { return (P.bowlAt(this.pos.x, this.pos.z) ? SC_BOWL : SC_MAX) * this.mods.push; }

  groundForces(dt, inp) {
    const n = this.n, v = this.vel;
    this.nose.addScaledVector(n, -this.nose.dot(n));
    if (this.nose.lengthSq() < 1e-5) this.nose.set(v.x, 0, v.z);
    if (this.nose.lengthSq() < 1e-5) this.nose.set(0, 0, 1);
    this.nose.normalize();
    if (!this.bike) this.cruise(dt, inp);
    if (this.flow) { const q = this.flow * Math.min(1, 6 * dt), l = v.length(); if (l > 1) v.multiplyScalar(Math.max(0, 1 + q / l)); this.flow = Math.abs(this.flow) < 0.02 ? 0 : this.flow - q; }
    const speed = v.length();
    const gl = this.glT > 0; if (speed > 0.5 && !gl) this.fakie = this.nose.dot(v) < 0; // pushed back a little by a fence is not riding backwards: he turns along it and goes on
    // backwards: he rolls on the way he came down until he turns again himself, with another half turn in the air or a short tap on S. Only if he just rolled back down a ramp and wants to go on (W) he turns round, and with the help switched on always
    const S = inp.down && !this.manual; let round = false;
    if (S) this.downT += dt; else { round = this.sw === 1 && this.downT > 0 && this.downT < 0.22 && speed > 1.6; this.downT = 0; this.rev = false; }
    if (this.fakie && this.sw && inp.up && speed < 0.5) this.fakie = false; // from a standstill W goes where he looks
    if (!this.fakie) this.sw = 0;
    if (this.fakie && !gl && !this.manual && n.y > 0.9 && (this.turnAssist ? inp.up || (speed > 1 && this.groundT > 0.12) : round || (inp.up && !this.sw))) { this.nose.negate(); this.fakie = false; this.turn += this.turn > 0 ? -Math.PI : Math.PI; if (speed < 0.8) v.multiplyScalar(0.2); }
    if (this.fakie && this.sw === 2 && inp.up) v.multiplyScalar(1 - Math.min(1, 9 * dt / Math.max(speed, 0.1))); // enough of backing up
    this.still = S && speed < 0.35 ? this.still + dt : 0; if (S && !this.rev && n.y > 0.9 && (this.still > 0.28 || (this.sw === 2 && speed < 2.6))) this.rev = true;
    if (this.glT > 0) { // along the fence he just touched
      this.glT -= dt; const f = this.fakie ? -1 : 1, e = wrap(Math.atan2(this.glX, this.glZ) - Math.atan2(this.nose.x * f, this.nose.z * f)); this.nose.applyQuaternion(_q.setFromAxisAngle(n, clamp(e * 14, -7, 7) * dt));
    }
    const head = _c.copy(this.nose).multiplyScalar(this.fakie ? -1 : 1);
    // steering (pivot slowly when nearly stopped)
    const steerIn = inp.turn ?? (inp.left ? 1 : 0) - (inp.right ? 1 : 0);
    this.steerV = lerp(this.steerV || 0, steerIn, 1 - Math.exp(-(steerIn ? 9 : 13) * dt));
    const steer = Math.abs(this.steerV) < 0.01 ? 0 : this.steerV;
    const tr = (speed < 1 ? 2.2 : lerp(2.8, 1.5, clamp(speed / 17, 0, 1))) * (this.bike ? 1 : 1 - 0.58 * clamp((speed - 8) / 6, 0, 1)); // a scooter at 50 km/h: a tap is a small correction
    // steering help on a downhill, off unless it is switched on: the bike leans into the turn by itself
    if (P.TRAIL && this.steerAssist && speed > 1.5 && !this.manual && P.TRAIL.find(this.pos.x, this.pos.z)) {
      const T = P.TRAIL, q = T.q, w = T.at(T.w, q.s);
      if (Math.abs(q.l) < w + 2.5) {
        const ls = q.s + 2 + speed * 0.42, tx = T.at(T.x, ls) - this.pos.x, tz = T.at(T.z, ls) - this.pos.z, e = wrap(Math.atan2(tx, tz) - Math.atan2(head.x, head.z)), wrong = Math.abs(wrap(T.yaw(q.s) - Math.atan2(head.x, head.z))) > 1.9;
        if (!wrong) { const want = clamp(e * 2.6, -1, 1) * tr * (steer ? 0.4 : 0.9) * clamp(speed / 5, 0, 1) * 1.0; _q.setFromAxisAngle(n, want * dt); this.nose.applyQuaternion(_q); head.applyQuaternion(_q); this.auto = lerp(this.auto || 0, clamp(want / tr, -1, 1), 1 - Math.exp(-8 * dt)); }
      } else this.auto = 0;
    } else this.auto = 0;
    if (steer && !this.manual) {
      _q.setFromAxisAngle(n, steer * tr * dt * (this.fakie ? -1 : 1) * (this.fakie ? -1 : 1));
      this.nose.applyQuaternion(_q); head.applyQuaternion(_q);
    } else if (steer && this.manual) {
      _q.setFromAxisAngle(n, steer * tr * 0.6 * dt); this.nose.applyQuaternion(_q); head.applyQuaternion(_q);
    }
    this.lean = lerp(this.lean, clamp(steer + (this.auto || 0), -1.15, 1.15) * clamp(speed / 7, 0.2, 1), 1 - Math.exp(-8 * dt));
    // wheels: kill sideways motion, keep speed along heading
    if (speed > 0.05) {
      const along = v.dot(head);
      const side = _d.copy(v).addScaledVector(head, -along);
      const grip = gl && this.glS > 0 ? 0 : Math.min(1, 14 * dt); // off an arch or a railing the wheels first turn the new way
      v.addScaledVector(side, -grip);
      // wheels roll instead of scrub: keep most of the speed, but never add energy
      const now = v.length(), sl = side.length();
      if (now > 1e-4 && sl > 1e-4) v.multiplyScalar(Math.min(speed - sl * grip * 0.02, now + sl * grip * 0.85) / now);
    }
    const sp = v.length();
    const vdir = _b.copy(v); if (sp > 0.05) vdir.multiplyScalar(1 / sp); else vdir.copy(head);
    // push (flat ground, rolling forward)
    const flat = n.y > 0.93;
    const pushMax = (this.bike ? (P.TRAIL ? 16 : 15) * this.mods.push : this.top()) * (this.fakie ? (this.bike ? 0.6 : 1) * FAKIE : 1), on1 = !this.fakie || this.sw === 1; // scooter about 35 km/h, bike about 55 km/h
    // up to speed the legs rest and he simply rolls; it takes another stride once the speed drops, or every few seconds (rollT: how long he has been rolling, below 0 = that stride)
    const quick = sp > pushMax * (this.rollT > 0 ? 0.86 : 0.95), rolls = this.rollT > 0;
    if (!inp.up || (this.rollT >= 0 && !quick)) this.rollT = 0; else { this.rollT += dt; if (this.rollT > (this.bike ? 4.6 : 5.4)) this.rollT = this.bike ? -1.5 : -0.6; }
    this.pushing = !!(inp.up && flat && on1 && !this.manual && sp < pushMax && !(this.rollT > 0)) || (this.rev && sp < REV - 0.2);
    if (this.bike) {
      // pedalling: strong at low speed, spins out at about 55 km/h; gravity does the rest
      const on = inp.up && !this.manual && on1 && sp < 17; this.pushing = on; this.pushPhase = 0; this.pedal = lerp(this.pedal, on ? 1 : 0, 1 - Math.exp(-7 * dt)); this.legs = lerp(this.legs, on && !rolls && !(sp > 7 && v.y < -0.09 * sp) ? 1 : 0, 1 - Math.exp(-6 * dt)); // downhill the hill does the work
      if (this.rev) this.crank -= 3.4 * dt; else if (this.legs > 0.02) this.crank += (this.fakie ? -1 : 1) * this.legs * lerp(6, 10.5, clamp(sp / 14, 0, 1)) * dt;
      if (this.pedal > 0.02) { if (n.y > 0.8 && sp < pushMax) v.addScaledVector(head, this.pedal * lerp(12, 5.2, clamp(sp / 13, 0, 1)) * (0.8 + 0.4 * Math.abs(Math.sin(this.crank))) * clamp((pushMax - sp) / 1.5, 0, 1) * dt); }
    } else if (this.pushing || this.pushPhase > 0) {
      this.pushPhase += dt / lerp(0.52, 0.74, clamp(sp / 11, 0, 1)); // longer strides at speed
      if (this.pushPhase >= 1) this.pushPhase = this.pushing ? this.pushPhase - 1 : 0;
      // force follows the leg stroke: swells and fades instead of an on/off shove
      const st = clamp(((this.fakie || this.rev ? 1 - this.pushPhase : this.pushPhase) - 0.14) / 0.52, 0, 1), kick = Math.sin(st * Math.PI) ** 2 * 1.75;
      if (kick > 0 && sp < pushMax && !this.rev) v.addScaledVector(head, kick * lerp(18, 13, clamp((sp - 2) / 8, 0, 1)) * clamp((pushMax - sp) / 0.8, 0.15, 1) * dt);
    }
    this.push = this.pushPhase;
    // pump: only while dropping down a transition, and never past a realistic speed
    if (inp.up && !flat && sp > 1.5 && sp < (this.bike ? 18 * this.mods.push : this.top()) && v.y < -0.3) v.addScaledVector(vdir, 2.6 * dt);
    // brake
    const brk = S && !this.rev && !(this.sw === 1 && this.downT < 0.22); // rolling backwards a tap on S turns him round, so it only brakes when it stays down
    this.brake = lerp(this.brake, brk ? 1 : 0, 1 - Math.exp(-10 * dt));
    if (brk && sp > 0.05) v.addScaledVector(vdir, -Math.min(sp, 6.5 * dt));
    if (this.rev) { this.sw = 2; if (n.y > 0.9 && -v.dot(this.nose) < REV) v.addScaledVector(this.nose, -3.6 * dt); }
    // rolling resistance + drag
    const sp2 = v.length();
    if (sp2 > 0.01) {
      const rr = (this.manual ? 0.02 : this.rollT > 0 && !this.bike ? 0.005 : 0.013) * P.G * Math.max(n.y, 0.2);
      v.addScaledVector(v, -Math.min(1, (rr * (this.bike ? 0.9 : 1) + (this.bike ? (P.TRAIL ? 0.0028 : 0.003) : 0.0011) * sp2 * sp2) * dt / sp2));
      if (this.bike && P.TRAIL && sp2 > FAST) v.addScaledVector(v, -Math.min(3.2, (sp2 - FAST) * 0.9) * dt / sp2); // after a big jump he comes down fast: until the next one he is back at the pace it was built for
    }
    if (sp2 < 0.25 && n.y > 0.97 && !inp.up && !this.rev) v.multiplyScalar(1 - Math.min(1, 3 * dt));
    // manual
    this.manualStep(dt, inp, sp2);
    // hop
    if (inp.jump) this.charge = Math.min(1, this.charge + dt / 0.75);
    if (this.queued && this.time - this.queued.t < 0.16 && n.y > 0.75 && !inp.jump) { this.charge = this.queued.c; this.queued = null; this.hop(n, vdir); } // let go just before touching down: hops right away
    else if (inp.jumpReleased) this.hop(n, vdir);
    // safe points
    this.safeT += dt;
    if (this.safeT > 0.5 && sp2 > 1 && (P.TRAIL ? n.y > 0.95 && P.TRAIL.find(this.pos.x, this.pos.z) && Math.abs(P.TRAIL.q.l) < 1.6 : n.y > 0.995 && this.pos.y > -0.05)) {
      this.safeT = 0;
      this.safe.push({ p: this.pos.clone(), d: vdir.clone(), t: this.time });
      if (this.safe.length > 16) this.safe.shift();
    }
  }

  // speed of a bunny hop. Held longer = higher (capped): a tap ~0.25 m, full charge ~0.6 m. popV: what the same push gives in height at a lip or up a wall
  pop() { const c = 1 - (1 - this.charge) * (1 - this.charge); this.charge = 0; this.popped = this.time; this.queued = null; this.popS = this.vel.length(); this.popV = this.bike ? 0.5 + 1.6 * c : 0.3 + 1.45 * c; return (this.bike ? 2.2 : 1.9) + 1.3 * c; }
  hop(n, dir) {
    const v = this.vel, p = this.pop();
    if (n.y < 0.7 && v.y > 0.4) v.addScaledVector(dir, this.popV); // up a wall: along the wall, so it carries over the edge
    else if (v.y > 0.3 && this.kicker()) this.lift = true; // on a kicker: he goes now, launch() makes the jump
    else { v.addScaledVector(n, p); v.y += 0.3; }
  }
  /** the kicker he is about to leave */
  kicker() { for (const k of P.KICKERS) { const [u, v] = k.o.toLocal(this.pos.x, this.pos.z); if (Math.abs(v) < k.o.w / 2 + 0.5 && u > k.u - 2.2 && u < k.u + 0.8 && this.vel.x * k.o.fx + this.vel.z * k.o.fz > 0.5) return k; } return null; }
  /** off a kicker: along the lip and as fast as he rides, the space bar adds height. The help only aims a little, so that he comes down on the slope and not on its edge */
  launch(k) {
    const o = k.o, v = this.vel, u = k.u - 0.02, sl = (o.prof.at(u) - o.prof.at(u - 0.2)) / 0.2, l = Math.hypot(1, sl), up = this.popped !== undefined && this.time - this.popped < 0.35, s = up ? Math.max(this.popS, 0.1) : v.length();
    const lat = v.x * o.rx + v.z * o.rz; let vh = s / l; const vy = s * sl / l + (up ? this.popV : 0);
    if (this.speedAssist && k.far) {
      const T = (h) => (vy + Math.sqrt(Math.max(0, vy * vy + 2 * P.G * (this.pos.y - h)))) / P.G, lo = (k.near + 0.35) / T(k.yNear), hi = Math.max(lo, (k.far - 0.5) / T(k.yFar));
      vh = clamp(clamp(vh, lo, hi), vh * (this.bike ? 0.95 : 0.88), vh * (k.gap ? 1.3 : 1.12));
    }
    v.set(o.fx * vh + o.rx * lat * (this.bike ? 0.35 : 0.7), vy, o.fz * vh + o.rz * lat * (this.bike ? 0.35 : 0.7)); k.v0 = s; this.soak = 0;
    // on the bike far too fast for this one: he soaks up the lip, as one does, and stays lower. The pace stays the same, and the push goes out over a quarter of a second: nothing jerks
    if (this.bike && k.far && !up) {
      const goal = k.far * (this.speedAssist ? 0.85 : 1.06), D = (q) => { const y = vy - q; return vh * (y + Math.sqrt(Math.max(0, y * y + 2 * P.G * (this.pos.y + q * SOAK / 2 - k.yFar)))) / P.G; };
      if (D(0) > goal) { let a = 0, b = vy * 0.38; for (let i = 0; i < 10; i++) { const m = (a + b) / 2; if (D(m) > goal) a = m; else b = m; } this.soak = b; }
    }
  }

  manualStep(dt, inp, sp) {
    const M = this.manual;
    if (!M) {
      if ((inp.manual || inp.nose) && sp > 1.2 && this.n.y > 0.9) {
        this.manual = { t: 0, bal: (Math.random() - 0.5) * 0.2, drift: (Math.random() - 0.5) * 0.6, nose: !!inp.nose && !inp.manual, fakie: this.fakie };
        this.ev.manualStart?.(this.manual);
      }
      return;
    }
    M.t += dt;
    if (!(inp.manual || inp.nose) || sp < 0.8) { this.endManual(false); return; }
    const k = this.balanceAssist ? 0.35 : 1;
    M.drift += (Math.random() - 0.5) * 3.2 * dt;
    M.drift = clamp(M.drift, -1.2, 1.2);
    M.bal += (M.drift * 0.55 + M.bal * 1.1) * k * dt;
    const ctl = inp.flip ?? (inp.down ? 1 : 0) - (inp.up ? 1 : 0);
    M.bal += ctl * 1.8 * dt;
    if (Math.abs(M.bal) > 1) this.endManual(true);
  }
  endManual(fail) {
    const M = this.manual; if (!M) return;
    this.manual = null;
    this.ev.manualEnd?.(M, fail);
  }

  takeoff(inp, fromGrind = null) {
    if (this.manual) this.endManual(false);
    const n0 = (this.state === 'ground' ? this.nPrev : this.n).clone();
    if (this.state === 'ground') {
      // sample the surface a little behind the lip so the coping kink does not blur it
      const vh0 = Math.hypot(this.vel.x, this.vel.z);
      if (vh0 > 0.1) {
        const bx = this.prev.x - this.vel.x / vh0 * 0.12, bz = this.prev.z - this.vel.z / vh0 * 0.12;
        P.normalAt(bx, bz, _d);
        n0.copy(_d);
      }
    }
    this.state = 'air';
    const vh = _a.set(this.vel.x, 0, this.vel.z);
    const travel = vh.lengthSq() > 0.04 ? vh.normalize().clone() : new THREE.Vector3(this.nose.x, 0, this.nose.z).normalize();
    // vert: leaving a steep wall straight up -> come back into the same wall
    let vert = null;
    if (!fromGrind && n0.y < 0.62) {
      const toward = new THREE.Vector3(n0.x, 0, n0.z).normalize();
      const along = new THREE.Vector3(-toward.z, 0, toward.x);
      // straight up and back into the same wall, whatever is held down. Over the edge only with a second press of the space bar: hopOut()
      const va = this.vel.dot(along);
      if (this.vel.y > 0.4 && this.vel.y < 2.4) this.vel.y = 2.4; // just enough hang time to turn around at the top
      const inward = clamp(0.4 / (0.15 + 2 * Math.max(0, this.vel.y) / P.G), 0.2, 0.6);
      this.vel.x = toward.x * inward + along.x * va * 0.55; this.vel.z = toward.z * inward + along.z * va * 0.55;
      vert = { toward, along, vy: Math.max(1, this.vel.y), side: 0 };
    }
    this.lift = false;
    const kick = !fromGrind && !vert ? this.kicker() : null; if (kick) this.launch(kick);
    const noseH = new THREE.Vector3(this.nose.x, 0, this.nose.z);
    if (noseH.lengthSq() < 1e-3) noseH.copy(travel).multiplyScalar(this.fakie ? -1 : 1);
    noseH.normalize();
    const base = new THREE.Quaternion();
    basisQuat(noseH, UP, base);
    this.air = {
      t: 0, base, spin: 0, flip: 0, spinRate: 0, flipRate: 0, whip: 0, whipRate: 0, bar: 0, barRate: 0,
      flipAxis: new THREE.Vector3().crossVectors(travel, UP).normalize().multiplyScalar(this.fakie ? -1 : 1), // backwards is over his own back, also when he rides backwards
      v0: kick ? Math.min(kick.v0, 17) : 0, travel, vert, n0, landN: new THREE.Vector3(0, 1, 0), tland: 9,
      fakieTakeoff: this.fakie, startY: this.pos.y, at: this.pos.clone(), maxH: 0, kick, soak: kick ? this.soak : 0, fromGrind, holdTurn: Math.sign(inp?.turn ?? (inp?.left ? 1 : 0) - (inp?.right ? 1 : 0)),
      cork: 0, corkRate: 0, corkT: 0, corkTo: undefined, corkAxis: new THREE.Vector3(1, 0, 0), ck: 0, ckT: 0, ckS: 0, ckO: 0,
      full: 0, fullRate: 0, sflip: 0, sflipRate: 0, pose: {}, want: {}, heel: false, oppo: false, holdTricks: {},
      holdUp: !!inp?.up, holdDown: !!inp?.down,
    };
    if (!this.bike) { this.pushPhase = 0; this.pushing = false; } // the stride ends with the jump, it does not go on after the landing
    this.ev.takeoff?.(this.air);
  }

  airControl(dt, inp) {
    const a = this.air; a.t += dt;
    if (a.soak && a.t < SOAK) this.vel.y -= a.soak * dt / SOAK;
    const sp = this.vel.length();
    this.vel.multiplyScalar(1 - P.AIR_DRAG * sp * dt);
    const free = (off, rate, need) => a.tland > need || Math.abs(rate) > 1 || Math.abs(off) > 0.4; // this close to the ground nobody starts anything new
    /** the key stays down although there is no time for one more turn: he stops where this one ends. n: spin or flip, dir: where to, step: a turn, need: seconds */
    const last = (n, dir, step, need) => { const k = n + 'Stop'; if (dir !== a[k]) a[k] = 0; if (!dir || a[k]) return !!a[k]; const m = step - (((a[n] * dir) % step) + step) % step; if (m < 0.85 && a.tland - m / 8 < need) a[k] = dir; return !!a[k]; };
    // spin: A and D. Steering that is still held at the lip belongs to the ride, it only counts once it stays down
    let steer = inp.twist ?? (inp.left ? 1 : 0) - (inp.right ? 1 : 0); const H = this.turnAssist; if (Math.sign(steer) !== a.holdTurn) a.holdTurn = 0;
    let tip = inp.flip ?? (inp.down ? 1 : 0) - (inp.up ? 1 : 0);
    if (!inp.up && tip >= 0) a.holdUp = false; // keys still held from the ground (pushing, pumping) only count once pressed again in the air
    if (!inp.down && tip <= 0) a.holdDown = false;
    if (this.slant(a, dt, Math.abs(steer) > 0.3 && !a.holdTurn ? Math.sign(steer) : 0, tip > 0 && !a.holdDown ? 1 : tip < 0 && !a.holdUp ? -1 : 0, last)) steer = tip = 0;
    const held = !(a.holdTurn && a.t < 0.17) && Math.sign(steer); if (!held || last('spin', held, Math.PI, 0.3) || !free(wrap(a.spin * 2) / 2, a.spinRate, 0.4)) steer = 0; if (!H && held && a.spinStop && Math.abs(a.spin) > 1) this.late(a, 'spinL', dt);
    if (!H && !steer && a.spinT) { const m = Math.abs(wrap((a.spin + a.spinRate / 15) * 2)) / 2; if (m > 0.4) a.fix = Math.max(a.fix || 0, m > 0.85 ? 2 : 1); }
    a.spinT = steer ? (a.spinT || 0) + dt : 0; // without help he starts calmly and gets faster the longer it is held, and stops where it is let go
    if (steer) a.spinRate = lerp(a.spinRate, steer * SPIN_MAX * this.mods.spin * (H ? 1 : lerp(0.66, 1, smoothstep(0.25, 0.75, a.spinT))), 1 - Math.exp(-11 * dt)); else a.spinRate = H ? letGo(a.spin, a.spinRate, Math.PI, 12, dt, 1.95, 1.25, 6, a.tland) : lerp(a.spinRate, clamp(-wrap((a.spin + a.spinRate / 15) * 2) / 2 * 5, -HOME.spin, HOME.spin), 1 - Math.exp(-15 * dt)); // then he squares himself up for the landing
    a.spin += a.spinRate * dt;
    // flips: S backwards, W forwards
    a.upT = tip < 0 && !a.holdUp ? (a.upT || 0) + dt : 0; // W is also the key to ride on: a tap is not a flip, and nobody starts one that has no chance to come round
    // W to ride on does not stop the backflip that is just coming round
    let flipIn = tip > 0 && !a.holdDown || a.upT > (P.TRAIL && !H ? 0.22 : 0.13) ? tip : 0; if (!H && flipIn * a.flipRate < -1 && a.tland < 0.8) flipIn = 0; const stop = last('flip', Math.sign(flipIn), TAU, 0.66); if (stop && !H && flipIn && Math.abs(a.flip) > 3) this.late(a, 'flipL', dt); if (stop || !free(wrap(a.flip), a.flipRate, H ? 0.56 : flipIn < 0 ? 0.68 : 0.62)) flipIn = 0;
    if (H && flipIn && Math.abs(a.flip) < 0.05) a.tuck = clamp((TAU - 0.6) / Math.max(0.2, a.tland - 0.1) / FLIP_MAX, 1, 1.25); // little time: he pulls himself together and comes round faster
    if (flipIn) a.flipRate = lerp(a.flipRate, flipIn * FLIP_MAX * (a.tuck || 1), 1 - Math.exp(-10 * dt)); else a.flipRate = H ? letGo(a.flip, a.flipRate, TAU, 10, dt, 3.9, 2.45, 8.5, a.tland) : this.upright(a, dt);
    a.flipT = flipIn ? 1 : 0;
    a.flip += a.flipRate * dt;
    // tailwhip (J forward whip, U heelwhip the other way)
    const on = this.on; for (const k in on) on[k] = false; for (const k in this.moves) if (inp[k]) on[this.moves[k]] = true; // which trick sits on which key
    const whipIn = on.tailwhip ? 1 : on.heelwhip ? -1 : 0;
    if (whipIn === -1) a.heel = true;
    this.whirl('whip', whipIn, WHIP_MAX * this.mods.whip, 14, dt);
    const barIn = on.barspin ? 1 : on.oppobar ? -1 : 0; if (barIn < 0) a.oppo = true;
    this.whirl('bar', barIn, BAR_MAX * this.mods.bar, 14, dt);
    this.whirl('full', on.full ? 1 : 0, FULL_MAX * this.mods.whip, 13, dt); // the whole scooter round the bars
    this.whirl('sflip', on.sflip ? 1 : 0, SFLIP_MAX, 12, dt);
    // body variations
    const f10 = 1 - Math.exp(-10 * dt);
    for (const h of HOLDS) {
      const w = on[h] && a.tland > (H ? 0.26 : 0.17) ? 1 : 0; a.want[h] = w; if (a.pose[h] || w) a.over = on[h] && !w; if (w) a.holdTricks[h] = (a.holdTricks[h] || 0) + dt; else if (!a.pose[h]) continue; // just before touching down feet and hands go back by themselves
      a.pose[h] = lerp(a.pose[h] || 0, w, f10); if (a.pose[h] < 1e-3) a.pose[h] = 0;
    }
    a.maxH = Math.max(a.maxH, this.pos.y - P.heightAt(this.pos.x, this.pos.z));
    if (inp.jump) this.charge = Math.min(1, this.charge + dt / 0.4);
    const had = a.late || (this.popped !== undefined && this.time - this.popped < a.t + 0.5); // this jump has had its push
    if (a.vert && this.pressed && had && this.hopOut()) this.charge = 0;
    else if (inp.jumpReleased) {
      if (!had && !a.fromGrind && a.t < (a.vert || a.kick ? 0.24 : 0.12)) { const p = this.pop(); a.late = true; a.push = a.vert || a.kick ? this.popV : p; a.pushV = a.push / 0.05; } // let go just behind the lip: it still counts
      else if (!a.out) this.queued = { t: this.time, c: this.charge * 0.6 }; this.charge = 0;
    }
    if (a.push > 0) { const d = Math.min(a.push, a.pushV * dt); a.push -= d; this.vel.y += d; if (a.vert) a.vert.vy += d; }
    this.predictLanding();
  }

  /** the second press of the space bar above a wall: over the edge, onto the deck or down the other side of a spine */
  hopOut() {
    const a = this.air, T = a.vert, w = T.toward, v = this.vel, p = this.pos, y0 = a.startY, need = (y0 + 0.3 - p.y) / 0.22 + 1.1; if (p.y < y0 - 0.15 || need > Math.max(v.y, 0) + 1.6) return false; // too late, he is on his way down
    const at = (d) => P.heightAt(a.at.x - w.x * d, a.at.z - w.z * d), over = at(1.3) < y0 - 0.35, wide = !over && at(3.4) > y0 - 0.15, va = v.dot(T.along); a.from = this.airQuat(new THREE.Quaternion()); a.fromT = a.t;
    v.y = Math.max(v.y, need); const t = (v.y + Math.sqrt(v.y * v.y + 2 * P.G * Math.max(0, p.y - y0))) / P.G, go = clamp(((over ? 0.6 : wide ? 2 : 1.1) + (p.x - a.at.x) * w.x + (p.z - a.at.z) * w.z) / t, wide ? 1.9 : 1.1, 3.4);
    v.x = -w.x * go + T.along.x * va; v.z = -w.z * go + T.along.z * va; a.vert = null; a.out = true; a.push = 0; return true;
  }

  /** the turn is round and the key still down: a moment is fine, longer costs points */
  late(a, k, dt) { a[k] = (a[k] || 0) + dt; a.fix = Math.max(a.fix || 0, a[k] > 0.22 ? 2 : a[k] > 0.08 ? 1 : 0); }

  /** a flip that was let go: nearly round he lands it. In the middle he brings himself upright again, slowly: back if he had only just started, on if he is past the middle or has the time. With enough air that is no fall, but it costs points */
  upright(a, dt, n = 'flip') {
    const r = n + 'Rate', to = n + 'To'; if (a[n + 'T']) { const end = a[n] + a[r] / 12, x = wrap(end), d = Math.sign(a[r]) || 1, on = x * d < 0 ? Math.abs(x) : TAU - Math.abs(x), go = on < Math.PI || (on < 4.3 && on / HOME.flip < a.tland - 0.2); // on: what is missing to the full turn
      a[to] = Math.abs(x) < 0.8 ? end - x : end + d * (go ? on : on - TAU); if (Math.abs(x) > 0.7) a.fix = Math.max(a.fix || 0, go ? 2 : 1); }
    if (a[to] === undefined) return a[r] * Math.exp(-12 * dt);
    return lerp(a[r], clamp((a[to] - a[n]) * 4.5, -HOME.flip, HOME.flip), 1 - Math.exp(-12 * dt));
  }

  /** cork: S (or W) and A or D pressed together. One slanting turn around an axis between salto and spin, for as long as the keys are down. As long as it has hardly begun, one key alone makes it a plain flip or spin again. Returns true while the keys belong to it.
   *  side, over: which keys count right now, last: no time for one more turn (see airControl) */
  slant(a, dt, side, over, last) {
    if (!a.ck) {
      a.ckT = side && over && Math.abs(a.flip) < 1 && Math.abs(a.spin) < 1 && Math.abs(wrap(a.cork)) < 0.3 ? a.ckT + dt : 0;
      if (a.ckT < (over < 0 ? 0.1 : 0.05) || a.tland < (this.turnAssist ? 0.92 : 0.72)) { if (!a.cork && !a.corkRate) return false; }
      else { a.ck = 1; a.ckT = 0; a.ckS = side; a.ckO = over; a.flipT = a.spinT = 0; a.flipTo = 0; a.corkAxis.copy(a.flipAxis).multiplyScalar(over * Math.cos(SLANT)).addScaledVector(UP, side * Math.sin(SLANT)).normalize(); }
    }
    const s = side === a.ckS, o = over === a.ckO, on = a.cork > 0.7; let turn = false;
    if (a.ck === 1) {
      if (on ? (a.ckO > 0 ? s || o : s) : s && o) { turn = !last('cork', 1, TAU, 0.66); if (!turn && a.cork > 3 && !this.turnAssist) this.late(a, 'corkL', dt); } // W stays down to ride on: there it is A or D that counts
      else if (on) a.ck = 2; else { a.ck = 0; a.corkT = 0; a.corkTo = 0; }
    }
    if (turn) a.corkRate = lerp(a.corkRate, CORK_MAX, 1 - Math.exp(-10 * dt)); else a.corkRate = this.upright(a, dt, 'cork');
    a.corkT = turn ? 1 : 0; a.cork += a.corkRate * dt; if (!a.ck && Math.abs(a.cork) < 1e-3 && Math.abs(a.corkRate) < 0.05) a.cork = a.corkRate = 0;
    if (a.ck === 2 && !s && !o) a.ck = 0;
    return a.ck > 0;
  }

  // the scooter or the bars go round while the key is down. Let go in the second half and feet or hands bring it home, after a tap it swings back, in between it hangs there until the key is pressed again
  whirl(n, dir, max, acc, dt) {
    const a = this.air, r = n + 'Rate', to = n + 'To'; // To: where it is being caught, null while it is loose
    if (!this.turnAssist) { // held: round it goes. Let go: it swings on a little, and feet or hands get it if that ends nearly straight. If not he fetches it slowly, as long as there is air left: back after a tap, on if it is past the middle. That costs points, not the landing
      const T = n + 'T'; if (dir && (a.tland > 0.45 || Math.abs(a[r]) > 1 || Math.abs(wrap(a[n])) > 0.4)) { a[T] = (a[T] || 0) + dt; a[to] = null; a[n + 'Slow'] = 0; a[r] = lerp(a[r], dir * max * lerp(CALM[n], 1, smoothstep(0.6, 1.1, a[T])), 1 - Math.exp(-acc * dt)); }
      else {
        if (a[T]) { a[T] = 0; const end = a[n] + a[r] / 9, miss = wrap(end); a[to] = end - miss; if (Math.abs(miss) >= CATCH) { a[n + 'Slow'] = 1; a.fix = Math.max(a.fix || 0, miss * (Math.sign(a[r]) || 1) < 0 ? 2 : 1); } }
        if (a[n + 'Slow']) a[r] = lerp(a[r], clamp((a[to] - a[n]) * 9, -HOME[n], HOME[n]), 1 - Math.exp(-14 * dt)); else if (typeof a[to] === 'number') a[r] = lerp(a[r], clamp((a[to] - a[n]) * 14, -max, max), 1 - Math.exp(-40 * dt)); else a[r] *= Math.exp(-9 * dt);
      }
      a[n] += a[r] * dt; return;
    }
    const st = n + 'Stop', left0 = -wrap(a[n]) * dir; if (a[st] !== dir) a[st] = 0; if (dir && !a[st] && left0 > 0 && left0 < 1.3 && a.tland - left0 / max < TAU / max - 0.04) a[st] = dir; // no time for one more: this one is brought home
    if (dir && !a[st] && (a.tland > 0.44 || Math.abs(a[r]) > 1 || Math.abs(wrap(a[n])) > 0.4)) { a[r] = lerp(a[r], dir * max, 1 - Math.exp(-acc * dt)); a[to] = null; }
    else if (Math.abs(a[n]) > 1e-3 || Math.abs(a[r]) > 0.02) {
      const x = wrap(a[n]), d = Math.sign(a[r]) || (x > 0 ? -1 : 1), left = -x * d; // left: what is missing to the full turn, the way it is going
      const near = a.tland < 0.42, home = left > -1.45 && left < (near ? 3.6 : 2.7) ? x : near ? x : null; // close to the ground he brings it home from anywhere, the shorter way
      if (home !== null) { const t = a[n] - x, m = clamp(Math.abs(x) / Math.max(0.06, a.tland - 0.07), max, max * 1.7); a[to] = t; a[r] = lerp(a[r], clamp((t - a[n]) * 14, -m, m), 1 - Math.exp(-56 * dt)); }
      else { a[to] = null; a[r] *= Math.exp(-9 * dt); }
    } else { a[n] = Math.round(a[n] / TAU) * TAU; a[r] = 0; a[to] = a[n]; }
    a[n] += a[r] * dt;
  }

  predictLanding() {
    const a = this.air, p = this.pos, v = this.vel;
    let t = 0.4;
    for (let i = 0; i < 3; i++) {
      const gx = p.x + v.x * t, gz = p.z + v.z * t;
      const h = p.y - P.heightAt(gx, gz);
      const disc = v.y * v.y + 2 * P.G * h;
      t = disc > 0 ? Math.max(0, (v.y + Math.sqrt(disc)) / P.G) : 0;
    }
    a.tland = t;
    this.ground(p.x + v.x * t, p.z + v.z * t, _h); if (a.ln) a.landN.lerp(_h, 0.09).normalize(); else { a.landN.copy(_h); a.ln = true; } // eased: the guess may hop from one surface to the next
  }

  // the body turns around its middle, not around the wheels: which way is up without the flip
  baseUp(out) { const a = this.air, f = a.flip, c = a.cork; a.flip = a.cork = 0; this.airQuat(_q4); a.flip = f; a.cork = c; return out.set(0, 1, 0).applyQuaternion(_q4); }

  airQuat(out) {
    const a = this.air;
    let base = a.base;
    if (a.vert) {
      // straight up and down again: the half turn is spread over the whole flight instead of snapping round at the top
      const T = a.vert, w = T.toward, vl = this.vel.z * w.x - this.vel.x * w.z, r = this.vel.y / T.vy; T.side ||= Math.abs(vl) > 0.12 ? Math.sign(vl) : a.spinRate < 0 ? -1 : 1;
      const k = 0.55 * T.vy * Math.max(0, 1 - r * r) * clamp(a.tland / 0.35, 0, 1) * T.side, f = _a.set(this.vel.x - w.z * k, this.vel.y, this.vel.z + w.x * k), l = f.length();
      if (l > 0.05) {
        f.multiplyScalar(1 / l);
        if (this.landAssist) {
          const k1 = 1 - smoothstep(0, 0.55, a.tland);
          const fp = _c.copy(f).addScaledVector(a.landN, -f.dot(a.landN));
          if (fp.lengthSq() > 1e-4) f.lerp(fp.normalize(), k1).normalize();
        }
        const fy = Math.abs(f.y);
        const up = _b.copy(a.vert.toward).multiplyScalar(fy).addScaledVector(UP, 1 - fy);
        if (this.landAssist) up.lerp(a.landN, 1 - smoothstep(0, 0.55, a.tland));
        up.addScaledVector(f, -up.dot(f)).normalize();
        if (a.fakieTakeoff) f.negate();
        a._pb = a._pb || new THREE.Quaternion();
        basisQuat(f, up, a._pb);
        base = a._pb;
      }
    }
    _q.setFromAxisAngle(UP, a.spin);
    out.copy(base).multiply(_q);
    _q2.setFromAxisAngle(a.flipAxis, a.flip);
    out.premultiply(_q2);
    if (a.cork) out.premultiply(_q2.setFromAxisAngle(a.corkAxis, a.cork));
    if (!a.vert) {
      // align with the takeoff surface early and the landing surface late
      const k0 = 1 - smoothstep(0, 0.36, a.t), k1 = this.landAssist ? 1 - smoothstep(0, 0.55, a.tland) : 0;
      const tgt = _d.set(0, 1, 0).lerp(a.n0, k0 * (1 - k1)).lerp(a.landN, k1).normalize();
      _q2.setFromUnitVectors(UP, tgt);
      out.premultiply(_q2);
    }
    if (a.from) { const k = smoothstep(0, 0.34, a.t - a.fromT); if (k < 1) out.copy(_q3.copy(a.from).slerp(out, k)); else a.from = null; } // from hanging on the wall to flying over it
    return out;
  }

  land() {
    const a = this.air; a.from = null;
    this.airQuat(this.q);
    const A = _a.set(0, 0, 1).applyQuaternion(this.q);
    const U = _b.set(0, 1, 0).applyQuaternion(this.q);
    const n = this.n;
    const vn = this.vel.dot(n), h0 = Math.hypot(this.vel.x, this.vel.z);
    const impact = -vn;
    this.vel.addScaledVector(n, -vn);
    this.flow = 0; if (this.bike && n.y > 0.75 && h0 > 4) { const h1 = Math.hypot(this.vel.x, this.vel.z), k = clamp(h0 / Math.max(h1, 1), 0.75, 1.3); this.flow = this.vel.length() * (1 - k); this.vel.multiplyScalar(k); } // on the bike the way forward goes on as fast as in the air. What the slope gives or takes comes after it, over half a second
    const speed = this.vel.length();
    const vt = _c.copy(this.vel).multiplyScalar(1 / Math.max(speed, 1e-4));
    const Ap = A.addScaledVector(n, -A.dot(n)).normalize();
    let upDot = U.dot(n);
    // what is unfinished at touchdown decides: crooked is ridden out (and costs points), a trick that is not done ends in a fall
    const E = 1, flipErr = Math.max(Math.abs(wrap(a.flip)), Math.abs(wrap(a.cork))), spinErr = Math.abs(wrap(a.spin * 2)) / 2;
    if (a.vert) upDot = Math.max(upDot, Math.cos(flipErr)); // up and down a wall he always hangs right, only a flip can turn him over
    const al = speed > 1.5 ? Math.acos(clamp(Math.abs(Ap.dot(vt)), 0, 1)) : 0, off = Math.max(a.vert ? Math.min(al, spinErr) : al, spinErr * 0.9);
    const whipErr = Math.max(Math.abs(wrap(a.whip)), Math.abs(wrap(a.full)), Math.abs(wrap(a.sflip))), barErr = Math.abs(wrap(a.bar)), tip = Math.acos(clamp(upDot, -1, 1));
    const risk = Math.max(...RISKY.map((h) => a.pose[h] || 0)), shaky = Math.max(...SHAKY.map((h) => a.pose[h] || 0));
    const short = a.t < 0.3 && Math.abs(a.spin) < 1 && Math.abs(a.flip) < 1 && a.cork < 1 && Math.abs(a.whip) < 1 && Math.abs(a.bar) < 1 && Math.abs(a.full) < 1 && Math.abs(a.sflip) < 1;
    let quality = 'clean', why = null; a._dbg = { al, upDot, whipErr, barErr };
    if (!short && (tip > 1.4 * E || (off > 1.42 * E && speed > 3.5 && Math.abs(a.spin) > 0.7))) { quality = 'crash'; why = 'rotation'; }
    else if (!short && whipErr > 1.75 * E) { quality = 'crash'; why = 'whip'; }
    else if (!short && barErr > 1.9 * E) { quality = 'crash'; why = 'bar'; }
    else if (!short && risk > (this.turnAssist ? 0.86 : 0.75)) { quality = 'crash'; why = 'superman'; }
    else if (impact > 24) { quality = 'crash'; why = 'impact'; }
    else if (short) quality = 'none';
    else if (off > 0.62 || tip > 0.72 || impact > 15 || whipErr > 0.5 || barErr > 0.6 || shaky > 0.7 || risk > 0.4 || a.over) quality = 'sketchy';
    else if (off < 0.16 && tip < 0.2 && whipErr < 0.12 && barErr < 0.15 && risk < 0.1) quality = 'perfect';
    if (a.fix === 2 && (quality === 'perfect' || quality === 'clean')) quality = 'sketchy'; else if (a.fix && quality === 'perfect') quality = 'clean'; // what he had to save is worth less
    for (const k of ['whip', 'bar', 'full', 'sflip']) if (quality !== 'crash') a[k] = nearestTurn(a[k]);
    if (quality === 'crash') { this.state = 'ground'; this.startCrash(why, a); return; }
    if (speed > 1.5) {
      const s = Ap.dot(vt) >= 0 ? 1 : -1;
      if (this.turnAssist || a.vert || al > 0.5) this.nose.copy(vt).multiplyScalar(s); else this.nose.copy(Ap); // he rides on the way he points: turning in the air also steers
      this.fakie = s < 0; this.sw = s < 0 ? 1 : 0;
    } else this.nose.copy(Ap);
    this.downT = 9; this.still = 0; this.rev = false; // an S that is still down from the flip is no tap
    if (quality === 'sketchy') this.flow -= speed * (this.turnAssist ? 0.05 : 0.15);
    else if (a.v0 && this.speedAssist && speed > 3 && n.y > 0.6 && speed < a.v0 * 0.96) this.vel.multiplyScalar(a.v0 * 0.96 / speed); // a clean landing keeps the pace of the run-up
    if (!this.bike) { const s = this.vel.length(); const q = this.top() + 0.6; if (s > q && !a.kick?.mega) this.vel.multiplyScalar((q + (s - q) * 0.3) / s); this.runUp = this.vel.length(); }
    this.state = 'ground'; this.air = null; this.groundT = 0;
    this.ev.land?.(a, quality, impact);
  }

  // ---------------------------------------------------------------- grinds
  checkRails(inp) {
    const p = this.pos;
    if (this.vel.y > 1.5) return;
    for (const r of P.RAILS) {
      if (p.x < r.x0 - 1.5 || p.x > r.x1 + 1.5 || p.z < r.z0 - 1.5 || p.z > r.z1 + 1.5) continue;
      const c = P.railClosest(r, p.x, p.z);
      if (c.d > (r.grab ?? 0.42)) continue;
      const dy = p.y - c.y;
      if (dy < -0.35 || dy > 0.35) continue;
      if (!r.closed && (c.s < 0.2 || c.s > r.len - 0.4)) continue;
      const g = c.seg, hl = Math.hypot(g.dx, g.dz);
      const rdx = g.dx / hl, rdz = g.dz / hl;
      const vh = Math.hypot(this.vel.x, this.vel.z);
      if (vh < 1.8) continue;
      const al = (this.vel.x * rdx + this.vel.z * rdz) / vh;
      if (Math.abs(al) < (r.type === 'coping' ? 0.55 : 0.7)) continue;
      this.enterGrind(r, c, al > 0 ? 1 : -1, inp);
      return;
    }
  }
  enterGrind(r, c, dir, inp) {
    this.airQuat(this.q);
    const noseH = _a.set(0, 0, 1).applyQuaternion(this.q); noseH.y = 0; noseH.normalize();
    const g = c.seg, hl = Math.hypot(g.dx, g.dz);
    const rd = new THREE.Vector3(g.dx / hl, 0, g.dz / hl);
    const d = noseH.dot(rd) * dir;
    const prevAir = this.air;
    // unfinished whips/bars or upside down -> bail
    if (prevAir && (Math.abs(wrap(prevAir.whip)) > 0.9 || Math.abs(wrap(prevAir.bar)) > 1.1 || Math.abs(wrap(prevAir.full)) > 0.9 || Math.abs(wrap(prevAir.sflip)) > 0.9 || Math.cos(prevAir.flip) < 0.2)) return;
    let style = Math.abs(d) < 0.6 ? 'Boardslide' : inp.whip ? 'Feeble' : inp.bar ? 'Smith' : inp.superman ? 'Icepick' : '50-50';
    if (r.type === 'coping' && style === '50-50') style = 'Coping Grind';
    const sp = Math.max(2.4, this.vel.x * g.dx * dir + this.vel.y * g.dy * dir + this.vel.z * g.dz * dir);
    this.grind = { r, s: c.s, dir, sp, style, t: 0, fakie: d < 0, side: Math.sign(noseH.dot(new THREE.Vector3(-rd.z, 0, rd.x))) || 1, bal: 0, drift: (Math.random() - 0.5) * 0.8 };
    this.state = 'grind'; this.air = null; this.fakie = d < 0 && style !== 'Boardslide'; this.sw = this.fakie ? 1 : 0;
    this.pos.y = c.y;
    this.ev.grindStart?.(this.grind, prevAir);
  }
  grindStep(dt, inp) {
    const R = this.grind; R.t += dt;
    const g = P.railPoint(R.r, R.s, this.pos);
    R.sp += -P.G * g.dy * R.dir * dt;
    R.sp -= (R.r.type === 'ledge' ? 1.1 : 0.7) * dt + R.sp * 0.0015;
    R.s += R.sp * R.dir * dt;
    const rd = _a.set(g.dx, g.dy, g.dz).multiplyScalar(R.dir);
    this.vel.copy(rd).multiplyScalar(R.sp);
    const rh = _b.set(rd.x, 0, rd.z).normalize();
    if (R.style === 'Boardslide') this.nose.set(-rh.z * R.side, 0, rh.x * R.side);
    else this.nose.copy(rh).multiplyScalar(R.fakie ? -1 : 1);
    this.n.set(0, 1, 0);
    basisQuat(this.nose, UP, this.q);
    // balance
    const k = this.balanceAssist ? 0.3 : 1;
    R.drift = clamp(R.drift + (Math.random() - 0.5) * 2.6 * dt, -1, 1);
    R.bal += (R.drift * 0.5 + R.bal * 0.9) * k * dt;
    const steer = inp.turn ?? (inp.left ? 1 : 0) - (inp.right ? 1 : 0);
    R.bal -= steer * 1.7 * dt;
    if (inp.jump) this.charge = Math.min(1, this.charge + dt / 0.6);
    let pop = 0;
    if (inp.jumpReleased) pop = 2.0 + 1.6 * this.charge;
    const end = !R.r.closed && (R.s >= R.r.len || R.s <= 0);
    const fell = Math.abs(R.bal) > 1;
    if (end || R.sp < 0.6 || pop || fell) {
      this.vel.y += pop || 1.0;
      if (fell) { const side = _c.set(-rh.z, 0, rh.x).multiplyScalar(Math.sign(R.bal) * 1.5); this.vel.add(side); }
      else if (R.r.hop) { // along the wall round a map: steps off to the inside, past whoever sits there next
        const q = Math.hypot(this.pos.x, this.pos.z) || 1, a = Math.atan2(this.vel.x, this.vel.z); this.vel.x -= this.pos.x / q * R.r.hop; this.vel.z -= this.pos.z / q * R.r.hop;
        this.nose.applyAxisAngle(UP, wrap(Math.atan2(this.vel.x, this.vel.z) - a)); basisQuat(this.nose, UP, this.q);
      }
      this.charge = 0;
      this.grind = null;
      this.pos.y += 0.06;
      this.railCool = 0.35;
      this.ev.grindEnd?.(R, fell);
      this.takeoff(inp, R);
    }
  }

  // ---------------------------------------------------------------- crash
  startCrash(why, air) {
    if (this.manual) this.manual = null;
    this.state = 'crash';
    this.grind = null;
    const dir = new THREE.Vector3(this.vel.x, 0, this.vel.z); if (dir.lengthSq() < 0.3 || why === 'wall') dir.set(this.nose.x, 0, this.nose.z).multiplyScalar(this.fakie ? -1 : 1); if (dir.lengthSq() < 1e-4) dir.set(0, 0, 1); dir.normalize();
    // lie away from walls
    const lie = dir.clone(); if (why === 'wall') lie.negate(); this.lieFree(lie);
    this.crash = { t: 0, why, air, dir, lie };
    if (this.air) this.airQuat(this.q);
    this.air = null;
    this.vel.multiplyScalar(why === 'wall' ? 0.25 : 0.6);
    this.ev.crash?.(why);
  }
  // is there room for a body lying this way? 0 = free, more = the bigger the obstacle
  lieCost(dx, dz, x = this.pos.x, z = this.pos.z) {
    const h0 = P.heightAt(x, z); let c = 0, a = h0; const b = P.EDGE, ring = P.MAP.round || P.MAP.ring;
    for (let s = 0.25; s <= 2; s += 0.25) { const X = x + dx * s, Z = z + dz * s, h = P.heightAt(X, Z), st = Math.abs(h - a) - 0.2; if (st > 0) c += st * 2; if (Math.hypot(X - x, Z - z) > 0.3 && (X < b.x0 - 0.3 || X > b.x1 + 0.3 || Z < b.z0 - 0.3 || Z > b.z1 + 0.3)) c += 1; if (ring && Math.hypot(X, Z) > ring - 0.2) c += 1; if (P.MAP.oval && P.oval(...P.MAP.oval, X, Z) < 0.2) c += 1; a = h;
      for (const sd of [-0.32, 0.32]) if (P.heightAt(X - dz * sd, Z + dx * sd) > h + 0.45) c += 1;
      for (const o of P.solidsNear(X, Z)) if (o.x !== undefined && Math.hypot(X - o.x, Z - o.z) < o.r + 0.2 && h < (o.h ?? 3)) c += 1; }
    return c;
  }
  lieFree(d) {
    let best = null; const x = d.x, z = d.z;
    for (let i = 0; i < 16; i++) { const an = (i & 1 ? -1 : 1) * Math.ceil(i / 2) * 0.3927, cs = Math.cos(an), sn = Math.sin(an), dx = x * cs + z * sn, dz = z * cs - x * sn, c = this.lieCost(dx, dz) + Math.abs(an) * 0.12; if (!best || c < best.c) best = { c, dx, dz }; if (c < 0.02) break; }
    d.set(best.dx, 0, best.dz); return best.c;
  }
  crashStep(dt, inp) {
    const c = this.crash; c.t += dt;
    this.vel.y -= P.G * dt;
    const px = this.pos.x, pz = this.pos.z, b = inner();
    this.pos.addScaledVector(this.vel, dt); this.collideSolids(); this.collideWalls();
    { const l = c.lie; if (l && (this.vel.x * this.vel.x + this.vel.z * this.vel.z) > 0.01) { const a = this.lieCost(l.x, l.z); if (a > 0.6 && a > this.lieCost(l.x, l.z, px, pz) + 0.05) { this.pos.x = px; this.pos.z = pz; this.vel.x *= 0.5; this.vel.z *= 0.5; } } } // the body stops at the wall, not inside it
    this.pos.x = clamp(this.pos.x, b.x0, b.x1); this.pos.z = clamp(this.pos.z, b.z0, b.z1);
    let g = P.heightAt(this.pos.x, this.pos.z);
    if (this.pos.y < g - 0.3 && g - P.heightAt(px, pz) > 0.2) { this.pos.x = px; this.pos.z = pz; this.vel.x *= -0.3; this.vel.z *= -0.3; g = P.heightAt(px, pz); }
    const down = this.pos.y < g + 0.05;
    if (this.pos.y < g) {
      this.pos.y = g; P.normalAt(this.pos.x, this.pos.z, this.n);
      const vn = this.vel.dot(this.n); if (vn < 0) this.vel.addScaledVector(this.n, -vn * 1.05);
      this.vel.multiplyScalar(1 - Math.min(1, 2.2 * dt));
    }
    // back on the scooter right where the fall ended; W or jump gets up even sooner
    if ((down && c.t > (inp?.up || inp?.jump ? 0.45 : 0.8)) || c.t > 3) this.recover();
  }
  // direction to roll away in: the old heading if it is free, otherwise the closest free one
  freeDir(d, out) {
    for (const an of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.4, -2.4, Math.PI]) {
      const cs = Math.cos(an), sn = Math.sin(an); out.set(d.x * cs + d.z * sn, 0, d.z * cs - d.x * sn);
      let ok = true, h = this.pos.y;
      for (let s = 0.2; s <= 2.6 && ok; s += 0.2) {
        const x = this.pos.x + out.x * s, z = this.pos.z + out.z * s, g = P.heightAt(x, z), b = inner();
        if (g - h > 0.24 || x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) ok = false; h = g;
        for (const o of P.solidsNear(x, z)) { if (!ok) break; let cx = o.x, cz = o.z; if (cx === undefined) { const vx = o.bx - o.ax, vz = o.bz - o.az, t = clamp(((x - o.ax) * vx + (z - o.az) * vz) / (vx * vx + vz * vz), 0, 1); cx = o.ax + vx * t; cz = o.az + vz * t; } if (Math.hypot(x - cx, z - cz) < o.r + 0.3 && g < (o.h ?? o.y1 ?? 3) && g > (o.y0 ?? -1)) ok = false; }
      }
      if (ok) return out;
    }
    return null; // boxed in
  }
  // back onto the track, rolling, at the place where the fall ended (and never past a gap that was not cleared)
  /** a little faster, or slower: spread over half a second, so that nobody feels a jolt */
  boost(v) { const s = this.vel.length(); if (s > 2 && s < 16.5) this.flow += v; }
  // a line of giant jumps: straight on with the next one, as fast as if the last one had worked. before the first lip: back to the top
  recoverLine() {
    for (const L of P.LINES) { const o = L.o, [u, v] = o.toLocal(this.pos.x, this.pos.z), i = L.lips.filter((q) => q < u).length, m = o.w / 4; if (Math.abs(v) > o.w / 2 + 0.6 || u < 0 || i >= L.lips.length) continue;
      const [x, z] = o.toWorld(i ? L.slopes[i - 1] : L.start, clamp(v, -m, m)); this.spawn(x, z, Math.atan2(o.fx, o.fz), i ? L.back : 3); this.wallT = 0.8; return true; } return false;
  }
  recoverTrail() {
    const T = P.TRAIL; let s = this.lastS ?? 4; if (T.find(this.pos.x, this.pos.z)) s = clamp(T.q.s, this.lastS !== undefined ? this.lastS - 6 : 0, (this.lastS ?? T.q.s) + 40);
    const f = T.feats.find((q) => s > q.s0 - 1 && s < q.s1 + 0.5); if (f) s = f.lip !== undefined || f.bridge ? f.s1 + 2 : s; s = clamp(s, 3, T.len - 6);
    const [x, z] = T.point(s); this.spawn(x, z, T.yaw(s), 5.5); this.wallT = 0.8;
  }
  // the way out is driven for half a second by a stand-in first: it has to get somewhere from here, or from the closest place that lets it
  rolls(x, z, dx, dz) {
    const t = PROBE || (PROBE = new Player({})); t.bike = this.bike; t.mods = this.mods; t.spawn(x, z, Math.atan2(dx, dz), 4.5); t.hangP = null; t.hangT = 0; const y = t.pos.y;
    for (let i = 0; i < 132; i++) { t.step(DT, GO); if (t.state === 'crash') return false; } return Math.hypot(t.pos.x - x, t.pos.z - z) > 1.7 && t.pos.y > y - 3;
  }
  wayOut(d, n) {
    const x0 = this.pos.x, z0 = this.pos.z, y0 = this.pos.y, x = d.x, z = d.z, b = inner(); let tries = 0;
    for (const r of [0, 1.2, 2.2, 3.4, 4.8]) for (let k = 0; k < (r ? 10 : 1); k++) {
      const w = k * 0.6283 + r, px = x0 + Math.cos(w) * r, pz = z0 + Math.sin(w) * r; if (r) { if (px < b.x0 + 0.5 || px > b.x1 - 0.5 || pz < b.z0 + 0.5 || pz > b.z1 - 0.5 || Math.abs(P.heightAt(px, pz) - y0) > 0.4 || P.slopeAt(px, pz) > 0.1) continue; }
      for (const an of [0, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4, Math.PI]) { const cs = Math.cos(an), sn = Math.sin(an), dx = x * cs + z * sn, dz = z * cs - x * sn; if (tries++ > 90) return; if (!this.rolls(px, pz, dx, dz)) continue; d.set(dx, 0, dz); if (r) { this.pos.set(px, P.heightAt(px, pz), pz); P.normalAt(px, pz, n); } return; }
    }
  }
  recover(quiet = false) {
    if (P.TRAIL) { this.recoverTrail(); if (!quiet) this.ev.recover?.(); return; } if (this.recoverLine()) { if (!quiet) this.ev.recover?.(); return; }
    const d = this.crash.dir, n = this.n, y0 = this.pos.y;
    if (P.heightAt(this.pos.x, this.pos.z) - y0 > 0.6) search: for (let r = 0.3; r < 2.2; r += 0.3) for (let i = 0; i < 12; i++) { const x = this.pos.x + Math.cos(i * 0.5236) * r, z = this.pos.z + Math.sin(i * 0.5236) * r; if (Math.abs(P.heightAt(x, z) - y0) < 0.3) { this.pos.x = x; this.pos.z = z; break search; } } // never up onto a roof
    this.pos.y = P.heightAt(this.pos.x, this.pos.z); P.normalAt(this.pos.x, this.pos.z, n);
    // at the foot of a wall the ground normal points sideways: that is no slope, so step away from it first
    if (n.y < 0.75) {
      let best = null; const y = this.pos.y;
      for (let i = 0; i < 16; i++) { const an = i / 16 * 6.2832, cx = Math.cos(an), cz = Math.sin(an); let flat = 0; for (const s of [0.25, 0.5, 0.75]) if (Math.abs(P.heightAt(this.pos.x + cx * s, this.pos.z + cz * s) - y) < 0.04) flat++; const q = flat === 3 ? 1 + cx * n.x + cz * n.z : 0; if (q > (best?.q || 0)) best = { q, cx, cz }; }
      if (best) { this.pos.x += best.cx * 0.5; this.pos.z += best.cz * 0.5; this.pos.y = P.heightAt(this.pos.x, this.pos.z); P.normalAt(this.pos.x, this.pos.z, n); }
    }
    if (n.y < 0.9) _d.set(n.x, 0, n.z).normalize(); else if (!this.freeDir(d, _d)) { if (this.safe.length) return this.respawn(); _d.copy(d); } // on a slope: roll down
    { // right at the border the way must lead back in: from an outer bank straight up onto the flat behind it
      const b = P.EDGE, ox = _d.x < 0 ? this.pos.x - b.x0 : b.x1 - this.pos.x, oz = _d.z < 0 ? this.pos.z - b.z0 : b.z1 - this.pos.z, ax = ox < 2.5 && Math.abs(_d.x) > 0.3, az = oz < 2.5 && Math.abs(_d.z) > 0.3;
      if (ax || az) { const ix = ax ? -Math.sign(_d.x) : 0, iz = az ? -Math.sign(_d.z) : 0; if (n.y < 0.9) for (let r = 0.5; r < 9; r += 0.5) { const x = this.pos.x + ix * r, z = this.pos.z + iz * r; P.normalAt(x, z, n); if (n.y > 0.97) { this.pos.set(x, P.heightAt(x, z), z); break; } } if (ax) _d.x *= -1; if (az) _d.z *= -1; }
    }
    this.wayOut(_d, n);
    this.nose.copy(_d).addScaledVector(n, -_d.dot(n)).normalize();
    this.vel.copy(this.nose).multiplyScalar(n.y < 0.9 ? 2 : 4.5);
    this.state = 'ground'; this.air = null; this.crash = null; this.fakie = false; this.sw = 0; this.downT = 9; this.rev = false; this.charge = 0; this.groundT = 0; this.lean = 0; this.steerV = 0; this.turn = 0; this.wallT = 0.8;
    basisQuat(this.nose, n, this.q);
    if (!quiet) this.ev.recover?.();
  }
  respawn() {
    if (P.TRAIL) this.recoverTrail(); if (P.TRAIL || this.recoverLine()) { this.ev.respawn?.(); return; }
    let s = null;
    for (let i = this.safe.length - 1; i >= 0; i--) if (this.time - this.safe[i].t > 1.5) { s = this.safe[i]; break; }
    if (!s && this.safe.length) s = this.safe[0];
    if (s) this.spawn(s.p.x, s.p.z, Math.atan2(s.d.x, s.d.z), 2.5);
    else this.spawn(this.pos.x, this.pos.z, 0, 0);
    this.ev.respawn?.();
  }

  // both wheels on the surface: on a curved ramp the line between them counts, not the slope under the middle. seat: how far the middle is above the surface then
  onWheels(q) {
    const L = this.bike ? 0.625 : 0.28, p = this.pos, f = _a.set(0, 0, 1).applyQuaternion(q), at = (s) => { const x = p.x + f.x * s, z = p.z + f.z * s, y = p.y + f.y * s, d = P.heightAt(x, z) - y; return Math.abs(d) < 0.004 ? 0 : Math.abs(d) < 0.24 ? d : Math.abs(this.stepBetween(p.x, p.z, x, z)) > 0.07 ? 0 : clamp(d, -0.9 * L, 0.9 * L); }; // past the edge of a lip a wheel hangs free
    const a = at(L), b = at(-L); if (!a && !b) return; this.seat = clamp((a + b) / 2, -0.12, 0.3);
    f.y += (a - b) / (2 * L); f.normalize(); basisQuat(f, _b.copy(this.n).addScaledVector(f, -this.n.dot(f)).normalize(), q);
  }
  visualQuat(out) {
    if (this.state === 'air') { this.airQuat(out); return this.turn ? out.multiply(_q.setFromAxisAngle(UP, this.turn)) : out; }
    this.seat = 0; if (this.state !== 'ground') return out.copy(this.q);
    basisQuat(this.nose, this.n, this.q);
    out.copy(this.q); this.onWheels(out);
    _q.setFromAxisAngle(_a.set(0, 0, 1), -this.lean * 0.16); out.multiply(_q);
    return this.turn ? out.multiply(_q.setFromAxisAngle(UP, this.turn)) : out;
  }
}

// ideal launch speed for a kicker (lands at target distance on its landing ramp)
export function kickerIdeal(k) {
  const o = k.o;
  const uL = k.u - 0.02;
  const [lx, lz] = o.toWorld(uL, 0);
  const y0 = o.prof.at(uL);
  const sl = (y0 - o.prof.at(uL - 0.2)) / 0.2;
  const l = Math.hypot(1, sl);
  const fx = o.fx, fz = o.fz;
  const land = (v) => {
    let px = lx, pz = lz, py = y0 + 0.05, vx = fx * v / l, vz = fz * v / l, vy = v * sl / l;
    const dt = 1 / 240;
    for (let i = 0; i < 2400; i++) {
      const sp = Math.hypot(vx, vy, vz);
      vx -= P.AIR_DRAG * sp * vx * dt; vz -= P.AIR_DRAG * sp * vz * dt; vy -= P.AIR_DRAG * sp * vy * dt;
      vy -= P.G * dt;
      px += vx * dt; py += vy * dt; pz += vz * dt;
      if (vy < 0 && py <= P.heightAt(px, pz)) return { x: px, z: pz, y: py, t: (i + 1) * dt };
    }
    return { x: px, z: pz, y: py, t: 1 };
  };
  const targetPt = () => {
    if (k.land) return k.land.toWorld(k.target, 0);
    return [k.landX + k.landTarget, o.z];
  };
  const [tx, tz] = targetPt();
  const tDist = (tx - lx) * fx + (tz - lz) * fz;
  let lo = 2, hi = 30;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    const p = land(mid);
    const d = (p.x - lx) * fx + (p.z - lz) * fz;
    if (d < tDist) lo = mid; else hi = mid;
  }
  // where the landing slope begins and ends, seen from the lip, and how high it is there
  const pr = k.land?.prof, f = k.f, at = (L, t) => { const [x, z] = L.toWorld(t, 0); return [(x - lx) * fx + (z - lz) * fz, P.heightAt(x, z)]; }; k.gap = false; k.far = 0;
  if (pr?.len) { let t = k.land === o ? k.u + (k.low ? 0.1 : 0) : 0; k.gap = k.land !== o; while (t < pr.len - 0.05 && pr.at(t + 0.05) >= pr.at(t) - 0.004) t += 0.05; const t0 = k.gap ? t - 0.6 : t; while (t < pr.len - 0.06 && pr.at(t + 0.05) < pr.at(t) - 0.004) t += 0.05; [k.near, k.yNear] = at(k.land, t0); [k.far, k.yFar] = at(k.land, t); }
  else if (f) { const L = f.s1 - f.s0; k.near = f.near; k.far = L - f.lip; k.yNear = at(o, k.near)[1]; k.yFar = at(o, k.far)[1]; }
  // time in the air and height lost on the way to the landing, for higher jumps to the same spot
  const v = (lo + hi) / 2, p = land(v); k.dist = tDist; k.time = p.t; k.fall = p.y - y0 - 0.05;
  const L = k.land, t = k.target; if (L?.prof && !P.TRAIL) { k.slope = (L.prof.at(Math.min(L.prof.len - 1e-3, t + 0.2)) - L.prof.at(t - 0.2)) / 0.4; let e = t; while (e < L.prof.len - 0.05 && L.prof.at(e) > 0.12 && L.prof.at(e + 0.05) < L.prof.at(e) - 0.005) e += 0.05; k.room = k.slope < -0.1 ? (e - t) * 0.6 : 0; }
  return v;
}
