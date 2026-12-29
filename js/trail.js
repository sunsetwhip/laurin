// Downhill trails: a centre line drawn by a turtle (straights, turns, grades) with features on top, set into a hillside.
// One analytic height function serves physics and picture, exactly like the obstacles of the skateparks.
import { clamp, lerp, smoothstep, fbm, ridged, noise2 } from './noise.js';

// Beds of rock are never equally thick: q counts them, beds() stretches some and thins others. The wheels (here) and the material (terrain.js) must agree on them
const beds = (q) => q + 0.32 * Math.sin(q * 1.7) + 0.2 * Math.sin(q * 0.73 + 1.3), bedsD = (q) => 1 + 0.544 * Math.cos(q * 1.7) + 0.146 * Math.cos(q * 0.73 + 1.3);
export const BEDS = 'float beds(float q) { return q + 0.32 * sin(q * 1.7) + 0.2 * sin(q * 0.73 + 1.3); } float bedsD(float q) { return 1.0 + 0.544 * cos(q * 1.7) + 0.146 * cos(q * 0.73 + 1.3); }';

const D2R = Math.PI / 180, DS = 0.5;
/** how fast he comes to a jump with W held (m/s): about 55 km/h */
export const PACE = 15.5;
/** dirt roads more than paths: a track is this much broader than it was drawn. Bridges of wood stay narrow */
const broad = (kind, w) => (kind === 'bridge' ? w * 1.25 : Math.min(10.5, w * 1.5));

/** how far he flies off a lip at full pace, so that every jump can be built for the speed he comes with: nobody has to be slowed down for it.
 *  v: m/s, slope and top: slope and height of the lip, down: how high the spot is where he lands, g: grade of the ground. All of it seen from the line of the track */
export function reach(v, slope, top, down, g = 0) { const c = 9.81 * (1 + (slope + g) ** 2) / (2 * v * v); return (slope + Math.sqrt(slope * slope + 4 * c * (top - down))) / (2 * c) * 0.985; }
/** the slope he lands on: h down over an angle d, rounded so gently at the foot that it does not hit him */
export function landing(q, h, d) { const e = 1 - Math.cos(d), R = Math.min(26, 0.72 * h / e), r = Math.min(3.2, 0.12 * h / e); return q.arc(r, 0, -d).lin(Math.max(0.3, (h - (r + R) * e) / Math.tan(d)), -d).arc(R, -d, 0); }

// ---------------------------------------------------------------- features: height offsets over the length u of their stretch
// each returns { len, h(u), rows: [u...], lip?, land?, wood?: [u0, u1], kind }
export function makeFeature(Profile, type, p = {}) {
  const wrap = (prof, o) => {
    const rows = prof.samples(0.35).map((s) => s.u), ext = [];
    for (const r of rows) ext.push(r); for (const s of prof.segs) if (s.s0 > 0 && Math.abs(s.h0 - prof.at(s.s0 - 1e-4)) > 0.02) ext.push(s.s0 - 0.004, s.s0 + 0.004);
    return { len: prof.len, h: (u) => { const v = prof.at(u); return Number.isNaN(v) ? 0 : v; }, rows: [...new Set(ext)].sort((a, b) => a - b), kind: type, ...o };
  };
  if (type === 'table' || type === 'gap' || type === 'kick') {
    const { ang = 36, down = 24, dig = 0.7, wood = 0, big = 0, v = PACE, g = 0 } = p, h = (p.h ?? 1.3) * 1.25, a = ang * (big ? 0.94 : 0.85) * D2R, d = down * 0.88 * D2R, R = h / (1 - Math.cos(a)), q = new Profile(0).arc(R, 0, a), lip = q.len, hk = q.h;
    const table = Math.max(4, reach(v, Math.tan(a), hk, hk * 0.45, g) - 0.55 * hk / Math.tan(d) - 0.9);
    if (type === 'table') q.flat(table, hk); else { q.jump(-dig * 0.55).lin(table * 0.45, -0.12).lin(table * 0.55, Math.atan((hk + dig * 0.55 + 0.12 * table * 0.45) / (table * 0.55))); }
    const top = q.h, l0 = lip + table; landing(q, q.h, d).jump(0); const L = q.len; return wrap(q, { lip, land: l0 + (L - l0) * 0.42, top, near: table, wood: wood ? [Math.max(0, lip - wood), lip] : null });
  }
  if (type === 'drop') { // wooden ramp out over the slope (wood: 0 = of earth), then a clean step down
    const { up = 9, deck = 4, down = 26, v = PACE, g = 0 } = p, h = (p.h ?? 1.6) * 1.3, d = down * 0.85 * D2R, q = new Profile(0).lin(up, Math.atan(h / up)).flat(deck, h), lip = q.len, top = h * 0.42, near = Math.max(1.6, reach(v, 0, h, top + 0.35, g)); q.jump(top).lin(near, 0); const l0 = q.len; landing(q, top, d).jump(0);
    return wrap(q, { lip, land: l0 + 2.4, top: h, near, wood: p.wood === 0 ? null : [up * 0.35, lip], flatLip: true });
  }
  if (type === 'roll') { const { n = 3, h = 0.45, wl = 14 } = p, len = n * wl, rows = []; for (let u = 0; u <= len; u += 0.5) rows.push(u); return { len, h: (u) => h * 0.5 * (1 - Math.cos(u / wl * 2 * Math.PI)), rows, kind: type }; }
  if (type === 'whale') { const { h = 1.5, len = 30 } = p, rows = []; for (let u = 0; u <= len; u += 0.5) rows.push(u); return { len, h: (u) => h * 0.5 * (1 - Math.cos(clamp(u / len, 0, 1) * 2 * Math.PI)), rows, kind: type }; }
  if (type === 'rocks' || type === 'roots') { // to be seen, not to be shaken by: the wheels float over them on `soft`, a gentle swell of their mean height
    const { len = 14, amp = 0.09 } = p, rows = []; for (let u = 0; u <= len; u += 0.16) rows.push(u); const seed = p.seed ?? 3, A = amp * 0.6, S = A * (type === 'rocks' ? 0.5 : 0.4), end = (u, w) => smoothstep(0, w, u) * smoothstep(len, len - w, u);
    return { len, amp, h: () => 0, soft: (u) => S * end(u, 6), rough: (u, l) => end(u, 1.5) * A * Math.max(0, type === 'rocks' ? noise2(u * 0.9 + seed * 7, l * 0.9) + 0.55 * noise2(u * 2.1, l * 2.1 + seed) : 1 - Math.abs(Math.sin((u + l * 0.35 + 0.5 * noise2(l * 0.5, u * 0.3 + seed)) * 2.6)) * 5.5), rows, kind: type };
  }
  if (type === 'bridge') { const { len = 16, arch = 0.35, deep = 2.4 } = p, rows = []; for (let u = 0; u <= len; u += 0.5) rows.push(u); return { len, deep, h: (u) => arch * Math.sin(clamp(u / len, 0, 1) * Math.PI) ** 1.2, rows, wood: [0, len], bridge: true, kind: type }; }
  return { len: p.len || 0, h: () => 0, rows: [], kind: type };
}

export class Trail {
  constructor(def, Profile) {
    Object.assign(this, { def, ds: DS, sh: def.shoulder ?? 3.6 });
    // ---- raw plan
    const k = [], g = [], w = [], b = []; this.feats = [];
    const steep = def.steep ?? 1.25; let gr = (def.grade ?? -0.11) * steep, wi = broad('', def.width ?? 4.4);
    // def.more: [[before which piece, pieces], ...] makes the track longer. What was there keeps its shape, and old(s) tells where a spot of the first version lies now
    const plan = def.seq.flatMap((c, i) => [...(def.more || []).filter((m) => m[0] === i).flatMap((m) => [['in'], ...m[1], ['out']]), c]); this.extra = []; let was = null;
    for (let c of plan) {
      if (c[0] === 'in') { was = [k.length, gr, wi]; continue; } if (c[0] === 'out') { const own = was[0] * DS - this.extra.reduce((s, e) => s + e[1], 0); this.extra.push([own, (k.length - was[0]) * DS, was[0], k.length]); [, gr, wi] = was; continue; }
      const o = c[c.length - 1] && typeof c[c.length - 1] === 'object' && !Array.isArray(c[c.length - 1]) ? c[c.length - 1] : {}; if (o.g !== undefined) gr = o.g < -0.08 ? o.g * steep : o.g; if (o.w !== undefined) wi = broad(c[0], o.w);
      if (c[0] === 'c') { c = [c[0], c[1], c[2] * 1.3]; const L = Math.abs(c[1]) * D2R * c[2], n = Math.max(1, Math.round(L / DS)), kk = c[1] * D2R / (n * DS); for (let i = 0; i < n; i++) { k.push(kk); g.push(gr); w.push(wi + 0.5); b.push(o.berm ?? 1); } } else if (c[0] === 's') { const n = Math.round(c[1] / DS); for (let i = 0; i < n; i++) { k.push(0); g.push(gr); w.push(wi); b.push(0); } } else { // feature on its own straight, with a run-up and a run-out
        const f = makeFeature(Profile, c[0], { seed: this.feats.length + 1, ...o, g: gr }), pre = o.pre ?? 4, post = o.post ?? 5, n = Math.round((pre + f.len + post) / DS); f.s0 = k.length * DS + pre; if (f.tread) f.s0 = Math.ceil(f.s0 / f.tread) * f.tread; /* the ground counts its steps from the start of the track */ f.s1 = f.s0 + f.len; f.o = o; this.feats.push(f); for (let i = 0; i < n; i++) { k.push(0); g.push(gr); w.push(wi); b.push(0); } }
    }
    const smooth = (a, r) => { const n = a.length, o = new Float64Array(n), p = new Float64Array(n + 1); for (let i = 0; i < n; i++) p[i + 1] = p[i] + a[i]; for (let i = 0; i < n; i++) { const lo = Math.max(0, i - r), hi = Math.min(n, i + r + 1); o[i] = (p[hi] - p[lo]) / (hi - lo); } return o; };
    const K = smooth(smooth(k, 4), 3), GG = smooth(smooth(g, 9), 7), WW = smooth(w, 6), BB = smooth(smooth(b.map((v, i) => v * Math.sign(k[i] || 0) * clamp(Math.abs(k[i]) * 16, 0.45, 1.25)), 10), 8), n = this.n = k.length;
    this.x = new Float64Array(n + 1); this.z = new Float64Array(n + 1); this.y = new Float64Array(n + 1); this.a = new Float64Array(n + 1); this.w = new Float64Array(n + 1); this.b = new Float64Array(n + 1); this.k = new Float64Array(n + 1);
    let x = 0, z = 0, y = 0, a = (def.yaw ?? 0) * D2R;
    for (let i = 0; i <= n; i++) { const j = Math.min(i, n - 1); this.x[i] = x; this.z[i] = z; this.y[i] = y; this.a[i] = a; this.w[i] = WW[j] / 2; this.b[i] = BB[j]; this.k[i] = K[j]; a += K[j] * DS; x += Math.sin(a - K[j] * DS / 2) * DS; z += Math.cos(a - K[j] * DS / 2) * DS; y += GG[j] * DS; }
    this.len = n * DS; const low = this.y[n]; for (let i = 0; i <= n; i++) this.y[i] -= low; this.top = this.y[0];
    this.moved = this.extra.reduce((m, [, , i, j]) => [m[0] + this.x[j] - this.x[i], m[1] + this.z[j] - this.z[i]], [0, 0]); this.risen = this.extra.reduce((m, [, , i, j]) => m + this.y[i] - this.y[j], 0); // where the end has gone, and how much higher the start lies
    let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (let i = 0; i <= n; i++) { x0 = Math.min(x0, this.x[i]); x1 = Math.max(x1, this.x[i]); z0 = Math.min(z0, this.z[i]); z1 = Math.max(z1, this.z[i]); }
    this.box = { x0, x1, z0, z1 }; this.bounds = { x0: Math.floor(x0 - 66), x1: Math.ceil(x1 + 66), z0: Math.floor(z0 - 30), z1: Math.ceil(z1 + 40) };
    // ---- lookup: which stretch is close to a cell
    this.reach = Math.max(...this.w) + this.sh + 0.6; const C = this.C = 4, r = this.reach + C * 0.75; this.gx = x0 - r - C; this.gz = z0 - r - C; this.gw = Math.ceil((x1 - x0 + 2 * r) / C) + 3; this.gh = Math.ceil((z1 - z0 + 2 * r) / C) + 3;
    const near = new Array(this.gw * this.gh); for (let i = 0; i <= n; i++) { const cx = (this.x[i] - this.gx) / C, cz = (this.z[i] - this.gz) / C, rr = r / C; for (let q = Math.floor(cz - rr); q <= cz + rr; q++) for (let p = Math.floor(cx - rr); p <= cx + rr; p++) if (p >= 0 && q >= 0 && p < this.gw && q < this.gh && Math.hypot(p + 0.5 - cx, q + 0.5 - cz) < rr) (near[q * this.gw + p] ||= []).push(i); }
    this.near = near.map((l) => l && Int32Array.from(l)); this.fi = new Int16Array(n + 1).fill(-1); this.feats.forEach((f, j) => { for (let i = Math.max(0, Math.floor(f.s0 / DS) - 1); i <= Math.min(n, Math.ceil(f.s1 / DS) + 1); i++) this.fi[i] = j; });
    if (def.gorge) { const f = this.feats.filter((q) => q.bridge)[def.gorge.no ?? 0], s = (f.s0 + f.s1) / 2, i = Math.round(s / DS); this.gorge = { x: this.x[i], z: this.z[i], fx: Math.sin(this.a[i]), fz: Math.cos(this.a[i]), half: f.len / 2 - 1.5, deep: def.gorge.deep, long: def.gorge.long ?? 90, f }; }
    if (def.dunes) { const [, , i, j] = this.extra[this.extra.length - 1]; this.sands = [this.z[i], this.z[j]]; }
    this.hill = this.makeHill(); this.q = { s: 0, l: 0, i: 0, t: 0, d: 0 };
  }
  // nearest point on the centre line: q.s along, q.l to the left (+) or right (-). false if far away
  find(px, pz, q = this.q) {
    const p = Math.floor((px - this.gx) / this.C), r = Math.floor((pz - this.gz) / this.C); if (p < 0 || r < 0 || p >= this.gw || r >= this.gh) return false; const L = this.near[r * this.gw + p]; if (!L) return false;
    let bi = 0, bd = 1e9; const X = this.x, Z = this.z; for (let j = 0; j < L.length; j++) { const i = L[j], dx = px - X[i], dz = pz - Z[i], d = dx * dx + dz * dz; if (d < bd) { bd = d; bi = i; } }
    // refine on the two neighbouring pieces
    let best = 1e9; for (let i = Math.max(0, bi - 1); i <= Math.min(this.n - 1, bi); i++) { const vx = X[i + 1] - X[i], vz = Z[i + 1] - Z[i], t0 = ((px - X[i]) * vx + (pz - Z[i]) * vz) / (vx * vx + vz * vz), t = i === 0 && t0 < 0 ? t0 : i === this.n - 1 && t0 > 1 ? t0 : clamp(t0, 0, 1), dx = px - X[i] - vx * t, dz = pz - Z[i] - vz * t, d = dx * dx + dz * dz; if (d < best) { best = d; q.i = i; q.t = t; q.s = (i + t) * DS; q.l = (dx * vz - dz * vx) > 0 ? Math.sqrt(d) : -Math.sqrt(d); } }
    q.d = Math.sqrt(best);
    // the track is a curve and not a chain of straight pieces: measured against its turning direction, or every joint would be a small kink under the wheels
    let u = q.i + q.t; if (u > 0 && u < this.n - 1e-6) for (let j = 0; j < 2; j++) {
      const i = Math.min(this.n - 1, Math.floor(u)), t = u - i, k = this.k[i], a = this.a[i] + k * DS * t, tx = Math.sin(a), tz = Math.cos(a), dx = px - X[i] - (X[i + 1] - X[i]) * t, dz = pz - Z[i] - (Z[i + 1] - Z[i]) * t;
      q.l = dx * tz - dz * tx + k * DS * DS * t * (1 - t) / 2; q.i = i; q.t = t; q.s = u * DS; if (j) break; u = clamp(u + (dx * tx + dz * tz) / DS / Math.max(0.3, 1 - k * q.l), 0, this.n - 1e-6);
    }
    return true;
  }
  at(A, s) { const f = clamp(s / DS, 0, this.n - 1e-6), i = Math.floor(f); return A[i] + (A[i + 1] - A[i]) * (f - i); }
  point(s, l = 0) { const a = this.at(this.a, s); return [this.at(this.x, s) + Math.cos(a) * l, this.at(this.z, s) - Math.sin(a) * l]; }
  yaw(s) { return this.at(this.a, s); }
  /** spots in the long stretch that was put in, one every `step` metres */
  fresh(step, off = 40) { const [, , i, j] = this.extra[this.extra.length - 1] || [0, 0, 0, 0], o = []; for (let s = i * DS + off; s < j * DS - off; s += step) o.push(s); return o; }
  old(s) { return this.extra.reduce((r, [at, len]) => (s >= at ? r + len : r), s); }
  feat(s) { const j = this.fi[clamp(Math.round(s / DS), 0, this.n)]; if (j < 0) return null; const f = this.feats[j]; return s >= f.s0 && s <= f.s1 ? f : null; }
  // height above the base line at (s, l): features, banked turns, fine roughness
  rel(s, l, w, eye = false) { // eye: with every stone and root, as it is drawn. The wheels ride on the smooth track in between
    let h = 0; const f = this.feat(s); if (f) h = f.h(s - f.s0);
    const b = this.at(this.b, s); // + = left turn, the wall stands on the right
    if (Math.abs(b) > 0.01) { const o = -Math.sign(b) * l / w, t = clamp((o + 0.35) / 1.25, 0, 1.15), k = Math.abs(b); h += k * 1.35 * t * t - k * 0.18 * smoothstep(0.1, -0.9, o); }
    return h;
  }
  /** how far from the middle the bare earth goes: grass eats into the edge, sg: +1 left, -1 right */
  rim(s, sg) { return this.at(this.w, s) * (0.92 + 0.24 * noise2(s * 0.047 + sg * 17.3, 1.7) + 0.15 * noise2(s * 0.19, sg * 9.1 + 4)); }
  /** 0 … 1: open sand between two villages */
  sandy(z) { const s = this.sands; return s ? smoothstep(s[0] - 15, s[0] + 45, z) * smoothstep(s[1] + 15, s[1] - 45, z) : 0; }
  /** the wide basin round them: there the mountains stand back */
  basin(z) { const s = this.sands; return s ? smoothstep(s[0] - 260, s[0] + 60, z) * smoothstep(s[1] + 260, s[1] - 60, z) : 0; }
  /** a dune: a long rise with the wind, a crest, a short steep side behind it */
  dune(x, z) { const u = x * 0.82 + z * 0.57, v = x * 0.57 - z * 0.82, q = u / 72 + 1.1 * fbm(v * 0.0068 + 2, u * 0.0035, 2), f = q - Math.floor(q), A = 2.5 + 7.5 * smoothstep(-0.3, 0.35, fbm(x * 0.0075 + 9, z * 0.0075, 2)), up = f < 0.7, t = up ? f / 0.7 : 1 - (f - 0.7) / 0.3; return A * (0.3 * (up ? t * t * (2 - t) : t * t) + 0.7 * t * t * (3 - 2 * t)); }
  /** the slope right beside the track: here it climbs, there it falls away. sg: +1 left, -1 right */
  bankAt(s, sg) { const n = fbm(s * 0.0085 + sg * 31 + 7, sg * 5.5, 2); return this.def.bank * (n > 0 ? smoothstep(0, 0.36, n) : -0.5 * smoothstep(0, 0.4, -n)) * smoothstep(12, 70, s) * smoothstep(this.len - 45, this.len - 130, s); }
  ends(s) { return smoothstep(-14, -4, s) * smoothstep(this.len + 14, this.len + 4, s); }
  // ground = true: the earth under a wooden bridge instead of its deck
  height(px, pz, ground = false) {
    const q = this.q; if (!this.find(px, pz, q)) return this.hillAt(px, pz);
    return this.sl(q.s, q.l, px, pz, ground, q.i, q.t, false);
  }
  // the same with known track coordinates (used by the mesh, so that both agree to the millimetre; eye: with the stones and roots the wheels float over)
  sl(s, l, px, pz, ground = false, i = Math.max(0, Math.min(this.n - 1, Math.floor(s / DS))), t = s / DS - i, eye = true) {
    const w = this.w[i] + (this.w[i + 1] - this.w[i]) * clamp(t, 0, 1), al = Math.abs(l), over = Math.max(0, -s, s - this.len), dist = Math.max(al - w, over); if (dist >= this.sh) return this.hillAt(px, pz);
    const y0 = this.y[i] + (this.y[i + 1] - this.y[i]) * clamp(t, -8, 8), f = this.feat(s);
    if (f?.bridge) { const e = smoothstep(0, 2.2, s - f.s0) * smoothstep(0, 2.2, f.s1 - s); if (!ground && al <= w) return y0 + f.h(s - f.s0); if (this.gorge?.f === f) { const g = this.hillAt(px, pz); return dist <= 0 && e < 0.35 ? lerp(y0 - 0.25, g, e / 0.35) : g; } const low = y0 - f.deep * e; return dist <= 0 ? low : lerp(low, this.hillAt(px, pz), smoothstep(0, this.sh, dist)); }
    const wood = f?.wood && s - f.s0 > f.wood[0] && s - f.s0 < f.wood[1]; if (wood && ground) { return lerp(y0 - 0.12 + this.rel(s, l, w) * 0.25, this.hillAt(px, pz), smoothstep(0, this.sh, Math.max(0, dist))); }
    if (dist <= 0) return y0 + this.rel(s, l, w, eye);
    const e = smoothstep(0, wood ? 0.5 : this.sh, dist); if (wood && dist > 0.12) return lerp(y0 - 0.12, this.hillAt(px, pz), smoothstep(0, this.sh, dist));
    return lerp(y0 + this.rel(s, l, w, eye), this.hillAt(px, pz), e) + 0.09 * Math.sin(Math.min(1, dist / 1.1) * Math.PI);
  }
  // ---------------------------------------------------------------- the hillside
  /** the valley under the bridge: deep across its middle, gone where the track goes on */
  gorgeAt(px, pz) { const g = this.gorge, dx = px - g.x, dz = pz - g.z, u = dx * g.fx + dz * g.fz, v = dx * g.fz - dz * g.fx, w = g.half * (1 + 0.25 * Math.sin(v * 0.05 + 1) + Math.abs(v) * 0.006), e = smoothstep(w, w * 0.16, Math.abs(u + 5 * Math.sin(v * 0.041))); return g.deep * e * smoothstep(g.long, g.long * 0.45, Math.abs(v)) * (1 + 0.004 * Math.abs(v)); }
  macro(px, pz) { return this.def.macro ? this.def.macro(this, px, pz) : 0; }
  makeHill() {
    const M = this.margin = this.def.margin ?? 110, c = this.hc = 3, b = this.box, x0 = this.hx = b.x0 - M, z0 = this.hz = b.z0 - M, W = this.hw = Math.ceil((b.x1 - b.x0 + 2 * M) / c) + 1, H = this.hh = Math.ceil((b.z1 - b.z0 + 2 * M) / c) + 1, o = new Float32Array(W * H), dd = this.dist = new Float32Array(W * H);
    // the general fall of the slope along z, from the trail itself; close to it the hills are short, further off they get long and calm
    const P = []; for (let i = 0; i <= this.n; i += 9) P.push([this.x[i], this.z[i], this.y[i], this.a[i], i * DS]); const zs = b.z0, ze = b.z1, N = clamp(Math.round((ze - zs) / 36), 24, 72), sum = new Float64Array(N + 1), cnt = new Float64Array(N + 1); for (const [, z, y] of P) { const u = (z - zs) / (ze - zs) * N, i = Math.min(N - 1, Math.floor(u)), t = u - i; sum[i] += y * (1 - t); cnt[i] += 1 - t; sum[i + 1] += y * t; cnt[i + 1] += t; }
    const prof = this.prof = Array.from(sum, (v, i) => v / Math.max(cnt[i], 1e-6)); for (let k = 0; k < 6; k++) for (let i = 1; i < N; i++) prof[i] = (prof[i - 1] + 2 * prof[i] + prof[i + 1]) / 4; const g0 = (prof[1] - prof[0]) / ((ze - zs) / N);
    this.fall = (z) => { const u = (z - zs) / (ze - zs) * N; if (u <= 0) return prof[0] + Math.min(this.def.above ?? 130, (zs - z) * Math.max(0.1, -g0) * 1.15); if (u >= N) return prof[N] - (this.def.below ?? 6) * (1 - Math.exp(-(z - ze) / 60)); const i = Math.floor(u); return lerp(prof[i], prof[i + 1], u - i); };
    const res = P.map(([x, z, y]) => y - this.fall(z)), amp = (this.def.rough ?? 5) * 1.35, B = this.def.bank && new Float32Array(W * H);
    let N0 = P, R0 = res; for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const px = x0 + i * c, pz = z0 + j * c; if (!i) { const on = P.map((p) => Math.abs(p[1] - pz) < 240); N0 = P.filter((_, n) => on[n]); R0 = res.filter((_, n) => on[n]); } let sw = 1 / (70 * 70 * 70 * 70 / 400), sr = 0, md = 1e9, mk = 0; for (let k = 0; k < N0.length; k++) { const dx = px - N0[k][0], dz = pz - N0[k][1], d2 = dx * dx + dz * dz; if (d2 < md) { md = d2; mk = k; } const q = 1 / (d2 * d2 / 400 + d2 * 0.05 + 4); sw += q; sr += q * R0[k]; }
      const d = Math.sqrt(md), e = Math.min(i, j, W - 1 - i, H - 1 - j) * c, edge = smoothstep(0, 45, e); dd[j * W + i] = d;
      const side = this.def.side ? this.def.side(this, px, pz, d) : 0;
      const cut = this.gorge ? this.gorgeAt(px, pz) : 0, sand = this.sandy(pz); if (B) { const [x, z, , a, s] = N0[mk], l = (px - x) * Math.cos(a) - (pz - z) * Math.sin(a); B[j * W + i] = this.bankAt(s, l < 0 ? -1 : 1) * smoothstep(5, 24, d) * (this.gorge ? smoothstep(42, 95, Math.hypot(px - this.gorge.x, pz - this.gorge.z)) : 1); }
      o[j * W + i] = this.fall(pz) + this.macro(px, pz) - cut + edge * (sr / sw + lerp(fbm(px * 0.021 + 5, pz * 0.021, 4), fbm(px * 0.0085 + 8, pz * 0.0085, 3) * 1.2, smoothstep(26, 72, d)) * amp * smoothstep(6, 44, d) + (sand && sand * this.dune(px, pz) * smoothstep(5, 23, d)) + fbm(px * 0.11, pz * 0.11, 2) * 0.35 * smoothstep(4, 12, d) + side);
    }
    if (B) { // two pieces of the track that pass each other want different slopes between them: let them flow into each other
      const t = new Float32Array(Math.max(W, H)), r = 3, line = (n, at, by) => { let q = 0; const v = (k) => B[at + clamp(k, 0, n - 1) * by]; for (let k = -r; k <= r; k++) q += v(k); for (let k = 0; k < n; k++) { t[k] = q / (2 * r + 1); q += v(k + r + 1) - v(k - r); } for (let k = 0; k < n; k++) B[at + k * by] = t[k]; };
      for (let n = 0; n < 2; n++) { for (let j = 0; j < H; j++) line(W, j * W, 1); for (let i = 0; i < W; i++) line(H, i, W); } for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const q = j * W + i; o[q] += B[q] * smoothstep(5.5, 15, dd[q]) * smoothstep(0, 45, Math.min(i, j, W - 1 - i, H - 1 - j) * c); }
    }
    // how much of a crag each corner is: steep, near enough to be seen, clear of the track
    const A = this.crag = new Float32Array(W * H), k = this.def.crag ?? 0; if (k) for (let j = 1; j < H - 1; j++) for (let i = 1; i < W - 1; i++) { const q = j * W + i, d = dd[q]; if (d < 8 || d > 72) continue; const g = Math.hypot(o[q + 1] - o[q - 1], o[q + W] - o[q - W]) / (2 * c); A[q] = k * (1 - this.sandy(z0 + j * c)) * smoothstep(0.55, 0.95, g) * (1 - 0.55 * smoothstep(1.2, 2.4, g)) * smoothstep(8, 13, d) * smoothstep(72, 56, d); }
    return o;
  }
  /** ledges and knobs of a steep face: added to the smooth hill, for the wheels as well as for the eye */
  get layer() { return this.def.layer ?? 1.9; }
  rhythm(x, z) { return fbm(x * 0.045 + 3, z * 0.045, 2) * 0.9; } // where the ledges lie: they rise and sink along the face
  knobs(x, z) { return noise2(x * 0.62, z * 0.62) * 0.3 + noise2(x * 1.5 + 9, z * 1.5) * 0.12; }
  ledge(x, z, y) { const L = this.layer, q = y / L + this.rhythm(x, z), b = beds(q), f = b - Math.floor(b); return (smoothstep(0.28, 0.72, f) - f) * L * 0.95 / Math.max(0.5, bedsD(q)) + this.knobs(x, z); }
  hillAt(px, pz) {
    const u = (px - this.hx) / this.hc, v = (pz - this.hz) / this.hc, W = this.hw, H = this.hh; if (u < 0 || v < 0 || u >= W - 1 || v >= H - 1) return this.fall(pz) + this.macro(px, pz);
    const i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, o = this.hill, k = j * W + i; const y = (o[k] * (1 - a) + o[k + 1] * a) * (1 - b) + (o[k + W] * (1 - a) + o[k + W + 1] * a) * b, C = this.crag;
    if (!this.fine || !(C[k] + C[k + 1] + C[k + W] + C[k + W + 1])) return y; return y + ((C[k] * (1 - a) + C[k + 1] * a) * (1 - b) + (C[k + W] * (1 - a) + C[k + W + 1] * a) * b) * this.ledge(px, pz, y);
  }
  /** corners of the hillside closer to the track than d metres: x, y, z one after the other */
  around(d) { const o = [], W = this.hw; for (let j = 0; j < this.hh; j += 2) for (let i = 0; i < W; i += 2) if (this.dist[j * W + i] < d) o.push(this.hx + i * this.hc, this.hill[j * W + i], this.hz + j * this.hc); return o; }
  distAt(px, pz) { const i = clamp(Math.round((px - this.hx) / this.hc), 0, this.hw - 1), j = clamp(Math.round((pz - this.hz) / this.hc), 0, this.hh - 1); return this.dist[j * this.hw + i]; }
  // launch lips for the physics: same interface as the kickers of the parks
  kickers(heightAt) {
    return this.feats.filter((f) => f.lip).map((f) => { const sl = f.s0 + f.lip, [x, z] = this.point(sl), a = this.yaw(sl), fx = Math.sin(a), fz = Math.cos(a), rx = Math.cos(a), rz = -Math.sin(a);
      const o = { x, z, w: this.at(this.w, sl) * 2 + 1, fx, fz, rx, rz, toLocal: (X, Z) => [(X - x) * fx + (Z - z) * fz, (X - x) * rx + (Z - z) * rz], toWorld: (u, v) => [x + u * fx + v * rx, z + u * fz + v * rz], prof: { at: (u) => heightAt(x + u * fx, z + u * fz) } };
      return { o, u: 0, land: o, target: f.land - f.lip, soft: true, f }; });
  }
}
export { ridged };
