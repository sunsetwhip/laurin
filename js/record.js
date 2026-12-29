// Keeps the last seconds of the ride: where every part of rider and vehicle was in each picture, what flew up and what was heard.
// A line of tricks is cut out of it as a clip and can be played back at any speed, from any side.
import * as THREE from 'three';

const KEEP = 1080, GAP = 1 / 80, PAST = 18; // pictures kept, shortest time between two of them (s), seconds of dust and sounds kept
const BONES = ['pelvis', 'spine', 'chest', 'head', 'thighF', 'shinF', 'thighB', 'shinB', 'upF', 'loF', 'upB', 'loB', 'handF', 'handB'];
export const STATES = ['ground', 'air', 'grind', 'crash'], SURF = ['concrete', 'wood', 'dirt', 'metal', 'grass', 'sand'];
// what is stored of a picture: 7 = place and direction, 4 = direction, 3 = place, 1 = angle around x
const plan = (r) => [[r.root, 7], [r.tilt, 7], [r.scoot, 7], [r.deckPivot, 4], [r.barPivot, 4], [r.swing, 1], [r.low, 3], [r.crank, 1], ...BONES.map((n) => [r.sk[n], 7]), [r.feet.F, 7], [r.feet.B, 7]];
const KIND = [7, 7, 7, 4, 4, 1, 3, 1, ...BONES.map(() => 7), 7, 7], M = KIND.reduce((a, b) => a + b, 0), PEL = 7 + 7 + 7 + 4 + 4 + 1 + 3 + 1;
export const X = { wheel: M, face: M + 1, sway: M + 4, flap: M + 7, bend: M + 8, vel: M + 9, state: M + 12, surf: M + 13 }, N = M + 14;
export const QUATS = []; { let o = 0; for (const k of KIND) { if (k === 7) QUATS.push(o + 3); else if (k === 4) QUATS.push(o); o += k; } }
export const TURN = Math.PI * 200; // the wheel angle starts over here (see rig.js)

function write(rig, d, o, pl, surf, prev) {
  for (const [n, k] of plan(rig)) {
    if (k === 1) { d[o++] = n.rotation.x; continue; }
    if (k !== 4) { d[o++] = n.position.x; d[o++] = n.position.y; d[o++] = n.position.z; if (k === 3) continue; }
    const q = n.quaternion; let s = 1; if (prev !== null && d[prev + (o % N)] * q.x + d[prev + (o % N) + 1] * q.y + d[prev + (o % N) + 2] * q.z + d[prev + (o % N) + 3] * q.w < 0) s = -1; // the same turn has two signs: stay with the one of the last picture
    d[o++] = q.x * s; d[o++] = q.y * s; d[o++] = q.z * s; d[o++] = q.w * s;
  }
  const f = rig.face[0].morphTargetInfluences, U = rig.U, w = U.uSway.value;
  d[o++] = rig.s.wheelRot; d[o++] = f[0]; d[o++] = f[1]; d[o++] = f[2]; d[o++] = w.x; d[o++] = w.y; d[o++] = w.z; d[o++] = U.uFlap.value; d[o++] = U.uBend.value;
  d[o++] = pl.vel.x; d[o++] = pl.vel.y; d[o++] = pl.vel.z; d[o++] = Math.max(0, STATES.indexOf(pl.state)); d[o++] = Math.max(0, SURF.indexOf(surf));
}
/** the pose of this moment */
export function hold(rig, pl) { const d = new Float32Array(N); write(rig, d, 0, pl, 'concrete', null); return d; }
/** puts rider and vehicle into the pose v */
export function strike(rig, v, dt = 0) {
  let o = 0;
  for (const [n, k] of plan(rig)) {
    if (k === 1) { n.rotation.x = v[o++]; continue; }
    if (k !== 4) { n.position.set(v[o], v[o + 1], v[o + 2]); o += 3; if (k === 3) continue; }
    n.quaternion.set(v[o], v[o + 1], v[o + 2], v[o + 3]).normalize(); o += 4;
  }
  rig.rearWheel.rotation.x = rig.frontWheel.rotation.x = v[X.wheel]; if (rig.pedals && rig.bk) for (const p of rig.pedals) p.rotation.x = -rig.crank.rotation.x;
  for (const m of rig.face) for (let i = 0; i < 3; i++) m.morphTargetInfluences[i] = v[X.face + i];
  const U = rig.U; U.uSway.value.set(v[X.sway], v[X.sway + 1], v[X.sway + 2]); U.uFlap.value = v[X.flap]; U.uBend.value = v[X.bend]; U.uT.value = (U.uT.value + dt) % 330.7;
}

// a pose as text for the way to a friend: the place and the wheel in full, everything else in steps of a quarter of a millimetre
const WIDE = [0, 1, 2, X.wheel], step = (i) => (i >= X.vel && i < X.vel + 3 ? 512 : 4096), wire = new DataView(new ArrayBuffer(WIDE.length * 4 + (N - WIDE.length) * 2)), LONG = Math.ceil(wire.byteLength / 3) * 4;
export function pack(v) {
  let o = 0, s = ''; for (let i = 0; i < N; i++) if (WIDE.includes(i)) { wire.setFloat32(o, v[i]); o += 4; } else { wire.setInt16(o, Math.max(-32767, Math.min(32767, Math.round(v[i] * step(i))))); o += 2; }
  for (let i = 0; i < wire.byteLength; i++) s += String.fromCharCode(wire.getUint8(i)); return btoa(s);
}
/** the pose again, or null when it is none */
export function unpack(s) {
  if (typeof s !== 'string' || s.length !== LONG) return null; let b; try { b = atob(s); } catch { return null; } if (b.length < wire.byteLength) return null; for (let i = 0; i < wire.byteLength; i++) wire.setUint8(i, b.charCodeAt(i));
  const v = new Float32Array(N); let o = 0; for (let i = 0; i < N; i++) if (WIDE.includes(i)) { v[i] = wire.getFloat32(o); o += 4; if (!(Math.abs(v[i]) < 9000)) return null; } else { v[i] = wire.getInt16(o) / step(i); o += 2; } return v;
}

export class Recorder {
  constructor() { this.d = new Float32Array(KEEP * N); this.T = new Float64Array(KEEP); this.n = 0; this.from = 0; this.t = 0; this.ev = []; this.marks = []; this.span = null; this.deep = 0; }
  /** a jump in the ride (put back, other place): nothing before it belongs to what comes after */
  cut() { this.from = this.n; this.marks.length = 0; this.ev.length = 0; }
  /** call once per picture, after the pose is final */
  frame(dt, rig, pl, surf) {
    this.t += dt; const L = (this.n - 1 + KEEP) % KEEP; if (this.n > this.from) { const o = L * N, p = rig.root.position; if (Math.hypot(p.x - this.d[o], p.y - this.d[o + 1], p.z - this.d[o + 2]) > 1.6 + pl.vel.length() * (this.t - this.T[L]) * 1.6) this.cut(); else if (this.t - this.T[L] < GAP) return; }
    const i = this.n % KEEP; write(rig, this.d, i * N, pl, surf, this.n > this.from ? L * N : null); this.T[i] = this.t; this.n++;
    while (this.ev.length && this.ev[0].t < this.t - PAST) this.ev.shift();
  }
  /** notes everything that is called on `o` by these names, so that it can be called again in the replay */
  tap(o, names) { for (const k of names) { const f = o[k].bind(o); o[k] = (...a) => { if (!this.off && !this.deep) this.ev.push({ t: this.t, k, a, o }); this.deep++; try { return f(...a); } finally { this.deep--; } }; } }
  /** what the trick now being counted was: takes effect with the next mark() */
  about(kind, long, extra) { this.span = { kind, t1: this.t + 0.008, t0: this.t + 0.008 - long, ...extra }; }
  mark(name, pts) { const s = this.span || { kind: 'air', t0: this.t - 0.5, t1: this.t }; this.span = null; this.marks.push({ ...s, name, pts }); if (this.marks.length > 24) this.marks.shift(); }
  lost() { this.marks.length = 0; }
  first() { return this.T[Math.max(this.from, this.n - KEEP) % KEEP]; }
  /** the tricks since the last call as a clip, or null when there is nothing to see */
  line(pts, info = {}) {
    const L = this.marks.splice(0).filter((m) => m.t0 > this.first() + 0.1); if (!L.length) return null;
    return this.take(L[0].t0 - 1.7, L[L.length - 1].t1 + 1.35, { ...info, pts, marks: L });
  }
  /** the last seconds, whatever happened in them */
  recent(s, info = {}) { return this.take(this.t - s, this.t, { ...info, pts: 0, marks: this.marks.slice() }); }
  take(t0, t1, info) {
    const a = Math.max(this.from, this.n - KEEP); let i = a, j = this.n; while (i < j && this.T[i % KEEP] < t0) i++; while (j > i && this.T[(j - 1) % KEEP] > t1) j--; const n = j - i; if (n < 12) return null;
    const T = new Float64Array(n), d = new Float32Array(n * N), s = this.T[i % KEEP]; for (let k = 0; k < n; k++) { const q = (i + k) % KEEP; T[k] = this.T[q] - s; d.set(this.d.subarray(q * N, q * N + N), k * N); }
    const end = T[n - 1], ev = this.ev.filter((e) => e.t >= s && e.t <= s + end).map((e) => ({ ...e, t: e.t - s }));
    return new Clip(T, d, ev, { ...info, marks: info.marks.map((m) => ({ ...m, t0: Math.max(0, m.t0 - s), t1: Math.min(end, m.t1 - s) })) });
  }
}

const _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _a = new THREE.Vector3();
export class Clip {
  constructor(T, d, ev, info) { Object.assign(this, info); this.T = T; this.d = d; this.ev = ev; this.n = T.length; this.dur = T[this.n - 1]; this.v = new Float32Array(N); this.i = 0; this.trace(); }
  at(t) { const T = this.T; let i = this.i; if (t < T[i]) i = 0; while (i < this.n - 2 && T[i + 1] <= t) i++; return (this.i = i); }
  /** smooth value between two pictures: speeds carry over, nothing swings past the recorded values */
  curve(d, w, c, i, u) {
    const T = this.T, n = this.n, p1 = d[i * w + c], p2 = d[(i + 1) * w + c], h = T[i + 1] - T[i], s1 = (p2 - p1) / h; let m1 = s1, m2 = s1;
    if (i > 0) { const s0 = (p1 - d[(i - 1) * w + c]) / (T[i] - T[i - 1]); m1 = s0 * s1 <= 0 ? 0 : 2 * s0 * s1 / (s0 + s1); }
    if (i < n - 2) { const s2 = (d[(i + 2) * w + c] - p2) / (T[i + 2] - T[i + 1]); m2 = s1 * s2 <= 0 ? 0 : 2 * s1 * s2 / (s1 + s2); }
    const u2 = u * u, u3 = u2 * u; return p1 * (2 * u3 - 3 * u2 + 1) + p2 * (3 * u2 - 2 * u3) + h * (m1 * (u3 - 2 * u2 + u) + m2 * (u3 - u2));
  }
  /** the pose at time t, in this.v */
  sample(t) {
    t = Math.max(0, Math.min(this.dur, t)); const i = this.at(t), u = Math.min(1, (t - this.T[i]) / (this.T[i + 1] - this.T[i])), v = this.v, d = this.d; for (let c = 0; c < N; c++) v[c] = this.curve(d, N, c, i, u);
    const a = d[i * N + X.wheel]; let b = d[(i + 1) * N + X.wheel]; if (b - a > TURN / 2) b -= TURN; else if (a - b > TURN / 2) b += TURN; v[X.wheel] = a + (b - a) * u;
    v[X.state] = d[(u < 0.5 ? i : i + 1) * N + X.state]; v[X.surf] = d[(u < 0.5 ? i : i + 1) * N + X.surf]; return v;
  }
  get state() { return STATES[this.v[X.state]]; } get surf() { return SURF[this.v[X.surf]]; } get speed() { return Math.hypot(this.v[X.vel], this.v[X.vel + 1], this.v[X.vel + 2]); }
  vel(t, out) { const i = this.at(t), u = Math.min(1, Math.max(0, (t - this.T[i]) / (this.T[i + 1] - this.T[i]))), a = i * N + X.vel, b = a + N, d = this.d; return out.set(d[a] + (d[b] - d[a]) * u, d[a + 1] + (d[b + 1] - d[a + 1]) * u, d[a + 2] + (d[b + 2] - d[a + 2]) * u); }
  /** the way of the rider's middle through space, and two calmer versions of it for the cameras */
  trace() {
    const n = this.n, c = new Float32Array(n * 3), d = this.d;
    for (let i = 0; i < n; i++) {
      const o = i * N, R = (k) => _q.set(d[o + k], d[o + k + 1], d[o + k + 2], d[o + k + 3]).normalize(), pt = (x, y, z) => { _p.set(x, y, z).applyQuaternion(R(10)); _p.x += d[o + 7]; _p.y += d[o + 8]; _p.z += d[o + 9]; _p.applyQuaternion(R(3)); _p.x += d[o]; _p.y += d[o + 1]; _p.z += d[o + 2]; return _p; };
      _a.copy(pt(d[o + PEL], d[o + PEL + 1], d[o + PEL + 2])).multiplyScalar(0.62); _a.addScaledVector(pt(d[o + 14], d[o + 15] + 0.35, d[o + 16]), 0.38); c[i * 3] = _a.x; c[i * 3 + 1] = _a.y; c[i * 3 + 2] = _a.z;
    }
    this.mid = c; this.calm = this.soften(c, 0.07); this.slow = this.soften(c, 0.26);
  }
  soften(c, s) {
    const n = this.n, T = this.T, o = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { let w = 0, x = 0, y = 0, z = 0; const r = Math.min(s * 3, T[i] + 1e-4, this.dur - T[i] + 1e-4); // the window closes towards both ends, so the path does not shrink there
      for (let j = i; j >= 0 && T[i] - T[j] <= r; j--) add(j); for (let j = i + 1; j < n && T[j] - T[i] <= r; j++) add(j);
      function add(j) { const q = (T[j] - T[i]) / s, k = Math.exp(-q * q / 2) * ((T[Math.min(n - 1, j + 1)] - T[Math.max(0, j - 1)]) / 2 || 1e-3); w += k; x += c[j * 3] * k; y += c[j * 3 + 1] * k; z += c[j * 3 + 2] * k; }
      o[i * 3] = x / w; o[i * 3 + 1] = y / w; o[i * 3 + 2] = z / w; }
    return o;
  }
  point(t, out, way = this.calm) { t = Math.max(0, Math.min(this.dur, t)); const i = this.at(t), u = Math.min(1, (t - this.T[i]) / (this.T[i + 1] - this.T[i])); return out.set(this.curve(way, 3, 0, i, u), this.curve(way, 3, 1, i, u), this.curve(way, 3, 2, i, u)); }
}
