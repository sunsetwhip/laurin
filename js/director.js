// Turns a clip into a little film: which camera, when to cut, when to slow down. Every camera is a plain function of the time,
// so the same film can be scrubbed, looped and saved picture by picture.
import * as THREE from 'three';
import * as P from './park.js';
import { SUN_DIR } from './env.js';
import { clamp, lerp, smoothstep } from './noise.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), RAD = Math.PI / 180, HIDE = 12; // HIDE: layer of everything that can stand in front of the rider
const ease = (k) => k * k * k * (k * (k * 6 - 15) + 10), soft = (k) => lerp(k, ease(k), 0.75);
export const BEAT = 60 / 125; // the music's beat (score.js): cuts and landings fall on it

// ---------------------------------------------------------------- can the rider be seen from there?
export class Beams {
  constructor(renderer, scene) { this.r = renderer; this.scene = scene; this.mat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide, fog: false, toneMapped: false, depthTest: false, depthWrite: false }); this.cam = new THREE.PerspectiveCamera(); this.cam.layers.set(HIDE); this.root = null; }
  map(root) {
    if (this.root === root) return; this.root = root; const low = [];
    root.traverse((o) => { if (!o.isMesh || !o.castShadow) return; const g = o.geometry; if (o.isInstancedMesh && !o.userData.pool && o.count > 60 && g.index && g.index.count > 100) { g.boundingBox ?? g.computeBoundingBox(); if (g.boundingBox.max.y < 1.6) return low.push(o); } o.layers.enable(HIDE); });
    for (const o of low) { // hundreds of ferns: a box each is enough to know that something stands there
      const b = o.geometry.boundingBox, s = b.getSize(V()), c = b.getCenter(V()), g = new THREE.BoxGeometry(s.x * 0.6, s.y * 0.8, s.z * 0.6).translate(c.x, b.min.y + s.y * 0.4, c.z), m = new THREE.InstancedMesh(g, this.mat, o.count);
      m.instanceMatrix = o.instanceMatrix; m.position.copy(o.position); m.quaternion.copy(o.quaternion); m.scale.copy(o.scale); m.layers.set(HIDE); m.frustumCulled = false; o.parent.add(m); m.updateMatrixWorld(true);
    }
  }
  /** list of { p: camera, l: target, r: how much around the target, wide: opening angle instead of r } -> how much of each picture is covered, 0..1 */
  test(list) {
    const S = 24, C = 32, R = Math.ceil(list.length / C), W = S * C, H = S * R; if (!list.length) return [];
    const r = this.r, rt = new THREE.WebGLRenderTarget(W, H, { depthBuffer: false }), sc = this.scene, was = [r.autoClear, r.shadowMap.autoUpdate, sc.overrideMaterial, r.getRenderTarget()], clr = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha(), c = this.cam;
    r.shadowMap.autoUpdate = false; sc.overrideMaterial = this.mat; r.setClearColor(0x000000, 1); r.setRenderTarget(rt); r.clear(); r.autoClear = false; rt.scissorTest = true;
    list.forEach((q, i) => {
      const x = (i % C) * S, y = Math.floor(i / C) * S, d = q.p.distanceTo(q.l); rt.viewport.set(x, y, S, S); rt.scissor.set(x, y, S, S);
      c.fov = q.wide || clamp(2 * Math.atan(q.r / Math.max(d, 0.5)) / RAD, 4, 90); c.near = 0.12; c.far = Math.max(0.2, q.wide ? d * 0.55 : d - 0.75); c.aspect = 1; c.updateProjectionMatrix(); c.position.copy(q.p); c.lookAt(q.l); c.updateMatrixWorld(); r.setRenderTarget(rt); r.render(sc, c);
    });
    const px = new Uint8Array(W * H * 4); r.readRenderTargetPixels(rt, 0, 0, W, H, px); r.setRenderTarget(was[3]); r.autoClear = was[0]; r.shadowMap.autoUpdate = was[1]; sc.overrideMaterial = was[2]; r.setClearColor(clr, ca); rt.dispose();
    return list.map((q, i) => { const x0 = (i % C) * S, y0 = Math.floor(i / C) * S; let n = 0; for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) if (px[((y0 + y) * W + x0 + x) * 4] > 127) n++; return n / (S * S); });
  }
}

// ---------------------------------------------------------------- places
const _a = V(), _b = V(), _c = V();
const ground = (x, z) => P.heightAt(x, z);
/** how bad a camera place is by itself: in the ground, in a wall, outside */
function place(p) {
  const b = P.BOUNDS, th = P.MAP.theme, room = th === 'hall' || th === 'hangar', edge = room ? -0.4 : 5; let c = 0;
  if (p.x < b.x0 - edge || p.x > b.x1 + edge || p.z < b.z0 - edge || p.z > b.z1 + edge) c += 8; if (P.shut(p.x, p.z)) c += 8; if (room && p.y > (th === 'hangar' ? 23 : 9)) c += 8;
  const g = ground(p.x, p.z); if (p.y < g + 0.16) c += 8; for (let i = 0; i < 6; i++) if (ground(p.x + Math.cos(i * 1.047) * 0.35, p.z + Math.sin(i * 1.047) * 0.35) > p.y + 0.05) c += 1.2;
  for (const o of P.solidsNear(p.x, p.z)) if (!o.rail && o.x !== undefined && Math.hypot(p.x - o.x, p.z - o.z) < o.r + 0.35 && p.y < g + (o.h ?? 3)) c += 5;
  return c;
}
/** share of the line from the rider to the camera that runs through the ground or a building */
function dug(l, p) { const d = l.distanceTo(p), n = Math.max(3, Math.ceil(d / 0.25)); let c = 0; for (let i = 1; i < n; i++) { const k = i / n; if (ground(lerp(l.x, p.x, k), lerp(l.z, p.z, k)) > lerp(l.y, p.y, k) - 0.05) c++; } return c / n; }
const sunny = (p, l) => { const dx = p.x - l.x, dz = p.z - l.z, d = Math.hypot(dx, dz) || 1, s = Math.hypot(SUN_DIR.x, SUN_DIR.z) || 1; return (dx * SUN_DIR.x + dz * SUN_DIR.z) / d / s; }; // 1: the sun is behind the camera
/** direction of travel around time t, also when the rider only goes up and down */
function heading(clip, t, out) { for (const w of [0.22, 0.45, 0.8, 1.3, 2]) { clip.point(t + w, _a, clip.slow); clip.point(t - w, _b, clip.slow); out.subVectors(_a, _b).setY(0); if (out.length() > 0.9) break; } return out.lengthSq() > 1e-4 ? out.normalize() : out.set(0, 0, 1); }

// ---------------------------------------------------------------- lenses and cameras
/** opening angle that shows `size` metres as the share `f` of the smaller picture side */
const lens = (o, d, f, lo, hi, size = 2) => { const v = 2 * Math.atan(size / f / 2 / Math.max(d, 0.4)); o.fov = clamp((o.aspect < 1 ? 2 * Math.atan(Math.tan(v / 2) / Math.max(o.aspect, 0.5) * 0.86) : v) / RAD, lo, hi); };
const hand = (o, tau, amt) => { const d = o.p.distanceTo(o.l) * amt * 0.0036, s = Math.sin; o.l.x += d * (s(tau * 1.7) + 0.6 * s(tau * 3.1 + 1) + 0.25 * s(tau * 7.3 + 2)); o.l.y += d * (s(tau * 1.3 + 4) + 0.6 * s(tau * 2.7 + 3) + 0.25 * s(tau * 6.1)); o.l.z += d * (s(tau * 1.5 + 2) + 0.6 * s(tau * 3.4 + 5)); o.roll = 0.0035 * amt * s(tau * 0.9 + 1); };
const above = (p, h = 0.3) => { const g = ground(p.x, p.z) + h; if (p.y < g) p.y = g; return p; };
const CAM = {
  // stands still and follows with the head; push: comes a little closer meanwhile
  tripod: ({ p, f = 0.5, lo = 14, hi = 62, push = 0.4, shake = 1 }) => (clip, t, k, o, tau) => { clip.point(t, o.l); _c.subVectors(o.l, p).setY(0); const d = _c.length() || 1; o.p.copy(p).addScaledVector(_c, push * soft(k) / d); above(o.p, 0.16); lens(o, o.p.distanceTo(o.l), f, lo, hi); hand(o, tau, shake); },
  // once around the rider while the time nearly stands still
  orbit: ({ a0, a1, r, h0, h1, fov = 44 }) => (clip, t, k, o, tau) => { clip.point(t, o.l); const q = soft(k), a = lerp(a0, a1, q), R = r * (1 - 0.1 * Math.sin(q * Math.PI)); o.p.set(o.l.x + Math.sin(a) * R, o.l.y + lerp(h0, h1, q), o.l.z + Math.cos(a) * R); above(o.p, 0.28); lens(o, R, 0.62, fov * 0.8, 70); hand(o, tau, 0.5); },
  // rides along beside, in front of or behind the rider
  track: ({ a, r, h, a2 = a, f = 0.5, lo = 30, hi = 74, shake = 1.6 }) => (clip, t, k, o, tau) => { heading(clip, t, _c); const y = Math.atan2(_c.x, _c.z) + lerp(a, a2, soft(k)); clip.point(t, o.p, clip.slow); clip.point(t, o.l); const g = ground(o.p.x, o.p.z), up = clamp(o.p.y - g - 1, 0, 3) * 0.55; o.p.x += Math.sin(y) * r; o.p.z += Math.cos(y) * r; o.p.y = lerp(o.p.y - 1 + h, ground(o.p.x, o.p.z) + h + up, 0.35); above(o.p, 0.22); lens(o, o.p.distanceTo(o.l), f, lo, hi); hand(o, tau, shake); },
};

// ---------------------------------------------------------------- choosing
/** the best of many cameras of one kind for clip times ts: cheap checks for all, test pictures for the best few */
function choose(D, clip, cands, ts, { side = 0, keep = 9 } = {}) {
  const o = { p: V(), l: V(), fov: 50, roll: 0, aspect: 1.78 };
  for (const c of cands) { let q = c.c || 0, v = 0; c.pts = ts.map((t, j) => { c.cam(clip, t, j / Math.max(1, ts.length - 1), o, 0); q += place(o.p) / ts.length * 1.4; v += dug(o.l, o.p); return { p: o.p.clone(), l: o.l.clone(), fov: o.fov, r: 0.8 }; }); const m = c.pts[c.pts.length >> 1]; c.q = q + v / ts.length * 9 - 0.16 * sunny(m.p, m.l) + (side && c.s && c.s !== side ? 0.3 : 0); }
  cands.sort((a, b) => a.q - b.q); const l = cands.slice(0, D.few ? 6 : keep), tests = []; for (const c of l) { for (const e of c.pts) tests.push(e); const m = c.pts[c.pts.length >> 1]; tests.push({ ...m, wide: Math.min(75, m.fov * 1.25) }); }
  const f = D.beams.test(tests), n = ts.length + 1; l.forEach((c, i) => { const e = f.slice(i * n, i * n + n - 1); c.seen = 1 - e.reduce((a, b) => a + b, 0) / e.length; c.q += (1 - c.seen) * 5 + Math.max(...e) * 1.2 + f[i * n + n - 1] * 2.2; });
  l.sort((a, b) => a.q - b.q); return l[0];
}
const grid = (o, f) => { let l = [{}]; for (const k in o) l = l.flatMap((q) => o[k].map((v) => ({ ...q, [k]: v }))); return l.map(f); };

export class Director {
  /** few: fewer test pictures, for phones */
  constructor(renderer, scene, few) { this.beams = new Beams(renderer, scene); this.few = few; }
  facts(clip, m) {
    const T = m.t1 - m.t0, p0 = clip.point(m.t0, V()), p1 = clip.point(m.t1, V()), dir = heading(clip, m.t0, V()).clone(); let ta = (m.t0 + m.t1) / 2, hi = -1e9; for (let i = 1; i < 20; i++) { const t = m.t0 + T * i / 20, k = i / 20, h = clip.point(t, _a).y - lerp(p0.y, p1.y, k); if (h > hi) { hi = h; ta = t; } }
    const pa = clip.point(ta, V()), side = V(dir.z, 0, -dir.x), far = Math.hypot(p1.x - p0.x, p1.z - p0.z); return { T, p0, p1, pa, ta, dir, side, far, up: pa.y - ground(pa.x, pa.z), t0: m.t0, t1: m.t1, yaw: Math.atan2(dir.x, dir.z) };
  }
  /** rider comes towards a low camera right behind the lip and flies past it */
  lip(clip, F, a, b, side) {
    const L = grid({ s: [1, -1], f: [0.5, 1.6, 2.8], w: [1.7, 2.5], h: [0.32, 0.8] }, ({ s, f, w, h }) => { const x = F.p0.x + F.dir.x * f + F.side.x * s * w, z = F.p0.z + F.dir.z * f + F.side.z * s * w; return { s, c: Math.abs(f - 1.6) * 0.04 + (h > 0.5 ? 0.08 : 0), cam: CAM.tripod({ p: V(x, ground(x, z) + h, z), f: 0.42, lo: 46, hi: 80, push: 0, shake: 1.2 }) }; });
    return this.shot(clip, L, a, b, 5, side);
  }
  /** from the side with a long lens: the whole trick at a glance */
  side(clip, F, a, b, side, near = 1) {
    const M = _c.copy(F.pa).lerp(F.p1, 0.3).clone(), span = clamp(F.far * 0.16, 0, 3);
    const L = grid({ s: [1, -1], a: [90, 68, 112, 48, 134], d: [4.6 * near + span, 7 * near + span], h: [0.45, 1.5, 3] }, ({ s, a, d, h }) => { const y = F.yaw + s * a * RAD, x = M.x + Math.sin(y) * d, z = M.z + Math.cos(y) * d; return { s, c: Math.abs(a - 90) * 0.004 + [0, 0.05, 0.22][[0.45, 1.5, 3].indexOf(h)] + (d > 6 * near + span ? 0.08 : 0), cam: CAM.tripod({ p: V(x, Math.max(ground(x, z) + h, F.pa.y - 3.2), z), f: 0.46, lo: 13, hi: 58, push: 0.5 }) }; });
    return this.shot(clip, L, a, b, 6, side, 10);
  }
  /** time almost stops and the camera flies around the rider */
  orbit(clip, F, a, b, side) {
    const L = grid({ a: [20, 65, 110, 155, 200, 245, 290, 335], w: [135, -135], h: [[-0.55, 0.15], [0.25, -0.3]] }, ({ a, w, h }) => { const s = Math.sign(Math.sin(a * RAD)) || 1; return { s, c: 0.12 * Math.abs(Math.cos(a * RAD)), cam: CAM.orbit({ a0: F.yaw + a * RAD, a1: F.yaw + (a + w) * RAD, r: 2.75, h0: h[0], h1: h[1] }) }; });
    return this.shot(clip, L, a, b, 7, side);
  }
  /** low in front of the landing: comes down, rolls past */
  down(clip, F, a, b, side) {
    const y = heading(clip, F.t1 + 0.25, V()).clone(), sd = V(y.z, 0, -y.x);
    const L = grid({ s: [1, -1], f: [2.4, 4, 6], w: [1.1, 2], h: [0.3, 0.75, 1.5] }, ({ s, f, w, h }) => { const x = F.p1.x + y.x * f + sd.x * s * w, z = F.p1.z + y.z * f + sd.z * s * w; return { s, c: Math.abs(f - 4) * 0.03 + h * 0.08, cam: CAM.tripod({ p: V(x, ground(x, z) + h, z), f: 0.45, lo: 30, hi: 76, push: 0, shake: 1.3 }) }; });
    return this.shot(clip, L, a, b, 6, side);
  }
  /** rides along */
  track(clip, a, b, side, { angles = [96, 60, 128, 150], low = false, turn = 0 } = {}) {
    const L = grid({ s: [1, -1], a: angles, r: low ? [2, 2.8] : [2.6, 3.6], h: low ? [0.35, 0.8] : [0.5, 1.1, 1.9] }, ({ s, a, r, h }) => ({ s, c: angles.indexOf(a) * 0.05 + h * 0.05, cam: CAM.track({ a: s * a * RAD, a2: s * (a + turn) * RAD, r, h, f: 0.5 }) }));
    return this.shot(clip, L, a, b, 7, side);
  }
  /** the first of these cameras that really sees the rider, or null (must: then at least the best of them). Each one is only built when it is needed */
  first(list, must = false) { let top = null; for (const f of list) { const q = f(); if (q.seen > 0.74 && q.q < 2.6) return q; if (!top || q.q < top.q) top = q; } return must ? top : null; }
  shot(clip, cands, a, b, n, side, keep) { const ts = Array.from({ length: n }, (_, i) => lerp(a, b, (i + 0.35) / (n - 0.3))), c = choose(this, clip, cands, ts, { side, keep }); return { clip, a, b, cam: c.cam, s: c.s, seen: c.seen, q: c.q }; }

  /** one trick in full: run-in, whole jump from the side, once around, landing */
  trick(clip, m) {
    const F = this.facts(clip, m), T = F.T, out = [], air = m.kind === 'air', t0 = m.t0, t1 = m.t1, end = clip.dur; let s = 0;
    if (!air) { // rail or manual: close along the whole way
      const a = Math.max(0, t0 - 0.9), b = Math.min(end, t1 + 0.7), one = this.track(clip, a, Math.min(b, t0 + T * 0.55), 0, { low: true, angles: [100, 70, 125] }); one.rate = [[a, 1], [t0 - 0.1, 0.8], [t0 + 0.12, 0.45], [t0 + T * 0.55, 0.5]]; out.push(one);
      const F2 = this.facts(clip, { t0: Math.max(t0, t1 - 0.5), t1: Math.min(end, t1 + 0.25) }), two = this.down(clip, F2, t0 + T * 0.5, b, one.s); two.rate = [[t0 + T * 0.5, 0.5], [t1, 0.45], [t1 + 0.35, 1]]; two.hit = t1; out.push(two); return out;
    }
    if (t0 > 0.5) { const a = Math.max(0, t0 - 1.25), b = t0 + T * 0.3, q = this.first([() => this.lip(clip, F, a, b, 0), () => this.track(clip, a, b, 0, { angles: [150, 120, 96, 60, 30] })]); if (q) { q.rate = [[a, 1], [t0 - 0.12, 0.95], [t0 + T * 0.16, 0.42]]; out.push(q); s = q.s; } }
    { const a = t0 + T * 0.04, b = Math.min(end, t1 + 0.5), q = this.first([() => this.side(clip, F, a, b, s), () => this.side(clip, F, a, b, s, 0.62), () => this.track(clip, a, b, s, { angles: [96, 60, 128, 35, 155] })], true); q.rate = [[a, 0.45], [F.ta, 0.3], [t1 - 0.04, 0.42], [t1 + 0.3, 1]]; q.hit = t1; out.push(q); s = q.s; }
    if (T > 0.55) { const a = t0 + T * 0.1, b = t1 - T * 0.05, q = this.first([() => this.orbit(clip, F, a, b, s)]); if (q) { q.rate = [[a, 0.5], [F.ta - T * 0.14, 0.13], [F.ta + T * 0.16, 0.1], [b, 0.42]]; q.want = clamp(2.6 + T, 3.2, 5); out.push(q); } }
    { const a = t1 - Math.min(0.34, T * 0.3), b = Math.min(end, t1 + 1.3), q = this.first([() => this.down(clip, F, a, b, s), () => this.track(clip, a, b, s, { angles: [60, 96, 35, 128, 155] })]); if (q) { q.rate = [[a, 0.42], [t1 + 0.05, 0.42], [t1 + 0.4, 1]]; q.hit = t1; out.push(q); } }
    return out;
  }
  /** a line of tricks: the best one in full, the others from one side each, the ways between them in short */
  line(clip) {
    const L = clip.marks.filter((m) => m.t1 - m.t0 > 0.12); if (!L.length) return new Reel(this.rolling(clip)); if (L.length === 1) return new Reel(this.trick(clip, L[0]));
    const best = L.reduce((a, b) => (b.pts > a.pts ? b : a)), out = []; let s = 0, t = Math.max(0, L[0].t0 - 0.9), n = 0;
    for (const m of L) {
      const F = this.facts(clip, m), gap = m.t0 - t, nx = L[L.indexOf(m) + 1], stop = Math.min(clip.dur, nx ? Math.min(m.t1 + 0.45, Math.max(m.t1 + 0.1, (m.t1 + nx.t0) / 2)) : m.t1 + 1.3);
      if (gap > 0.9) { const a = Math.max(t, m.t0 - 1.7), b = m.t0 - 0.2, q = this.track(clip, a, b, s, { angles: [150, 110, 70], turn: -25 }); q.rate = [[a, 1.15], [b, 1]]; out.push(q); s = q.s; t = b; }
      if (m === best) { for (const q of this.trick(clip, m)) { if (q.b > stop && q.hit) q.b = stop; out.push(q); s = q.s; } } else if (m.kind !== 'air') { const a = Math.max(t, m.t0 - 0.25), q = this.track(clip, a, stop, s, { low: true, angles: [100, 70, 125] }); q.rate = [[a, 1], [m.t0 + 0.1, 0.7], [m.t1, 0.7], [stop, 1]]; q.hit = m.t1; out.push(q); s = q.s; }
      else { const a = Math.max(0, Math.max(t, m.t0 - 0.3)), S = () => this.side(clip, F, a, stop, s, 0.85), q = this.first([...(n++ % 2 ? [() => this.down(clip, F, Math.max(a, m.t0 + F.T * 0.15), stop, s)] : []), S, () => this.track(clip, a, stop, s)], true); q.rate = [[q.a, 0.85], [F.ta, 0.5], [m.t1, 0.6], [m.t1 + 0.3, 1]]; q.hit = m.t1; out.push(q); s = q.s; }
      t = stop;
    }
    return new Reel(out);
  }
  /** no trick in it: ride along in a few angles */
  rolling(clip) { const n = Math.max(1, Math.round(clip.dur / 3.2)), out = []; let s = 0; for (let i = 0; i < n; i++) { const a = clip.dur * i / n, b = clip.dur * (i + 1) / n, q = this.track(clip, a, b, s, { angles: [[150, 110], [60, 40], [96, 128]][i % 3], turn: 20 }); q.rate = [[a, 1], [b, 1]]; out.push(q); s = q.s; } return out; }
  /** the best tricks of several clips one after the other */
  best(clips) {
    const L = clips.map((c) => ({ c, m: c.marks.filter((m) => m.t1 - m.t0 > 0.12).reduce((a, b) => (b.pts > (a?.pts ?? -1) ? b : a), null) })).filter((q) => q.m), top = L.reduce((a, b) => (b.m.pts > a.m.pts ? b : a), L[0]), out = []; let i = 0;
    for (const q of [...L.filter((x) => x !== top), top]) { // the best one comes last
      if (q === top) { out.push(...this.trick(q.c, q.m)); break; } const F = this.facts(q.c, q.m), t0 = q.m.t0, t1 = q.m.t1, a = Math.max(0, t0 - 0.55), b = Math.min(q.c.dur, t1 + 0.4), k = i++ % 3, S = () => this.side(q.c, F, a, b, 0), x = this.first(q.m.kind !== 'air' ? [() => this.track(q.c, a, b, 0, { low: true, angles: [100, 70, 125] }), () => this.track(q.c, a, b, 0)] : [k === 0 ? S : k === 1 ? () => this.lip(q.c, F, a, b, 0) : () => this.down(q.c, F, Math.max(a, t0), b, 0), S, () => this.track(q.c, a, b, 0)], true);
      x.rate = [[x.a, 1], [t0, 0.9], [F.ta, 0.38], [t1 - 0.02, 0.5], [t1 + 0.25, 1]]; x.hit = t1; out.push(x); }
    return new Reel(out);
  }
}

// ---------------------------------------------------------------- the film: from its own time to clip, clip time and camera
export class Reel {
  constructor(shots) {
    this.shots = shots; let T = 0; const h = BEAT / 2;
    for (const s of shots) {
      const K = s.rate.map(([t, r]) => [t, Math.log(r)]).sort((a, b) => a[0] - b[0]), rate = (t) => { if (t <= K[0][0]) return Math.exp(K[0][1]); for (let i = 1; i < K.length; i++) if (t <= K[i][0]) return Math.exp(lerp(K[i - 1][1], K[i][1], smoothstep(K[i - 1][0], K[i][0], t))); return Math.exp(K[K.length - 1][1]); };
      const n = 240, dt = (s.b - s.a) / n, C = new Float64Array(n + 1), at = (t) => { const i = clamp((t - s.a) / dt, 0, n), j = Math.min(n - 1, Math.floor(i)); return lerp(C[j], C[j + 1], i - j); }; for (let i = 0; i < n; i++) C[i + 1] = C[i] + dt / rate(s.a + (i + 0.5) * dt);
      if (s.want) { const k = s.want / C[n]; for (let i = 0; i <= n; i++) C[i] *= k; } // a shot with a fixed length
      // cuts on half beats, the touchdown on a full one: the speed of the parts gives way a little
      const hit = s.hit > s.a + 0.05 && s.hit < s.b - 0.05 ? at(s.hit) : 0, L = C[n], to = (x, g, min) => Math.max(min, Math.round((T + x) / g) * g - T), h1 = hit ? to(hit, BEAT, h) : 0, L1 = h1 + to(h1 + L - hit, h, h1 + h) - h1; for (let i = 0; i <= n; i++) C[i] = hit ? (C[i] < hit ? C[i] / hit * h1 : h1 + (C[i] - hit) / (L - hit) * (L1 - h1)) : C[i] / L * L1;
      s.C = C; s.dt = dt; s.from = T; s.len = L1; s.hitAt = hit ? T + h1 : 0; T += L1;
    }
    this.dur = T;
  }
  at(tau) {
    tau = clamp(tau, 0, this.dur - 1e-4); let s = this.shots[0]; for (const q of this.shots) if (tau >= q.from) s = q; const x = tau - s.from, C = s.C; let i = 0, j = C.length - 1; while (j - i > 1) { const m = (i + j) >> 1; if (C[m] <= x) i = m; else j = m; }
    const u = (x - C[i]) / Math.max(1e-6, C[j] - C[i]); return { shot: s, t: s.a + (i + u) * s.dt, k: clamp(x / s.len, 0, 1), rate: s.dt / Math.max(1e-6, C[j] - C[i]) };
  }
}
export { CAM, heading };
