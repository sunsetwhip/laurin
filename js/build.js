// Park geometry: meshes built from the same analytic surfaces the physics uses.
import { SKIN } from './scaffold.js';
import * as THREE from 'three';
import * as P from './park.js';
import { graffiti } from './textures.js';
import { triMaterial, frontMaterial, FRONTS } from './mats.js';
import { boardMaterial } from './boards.js';
import { surfMaterial, lin } from './surf.js';
import { LOOKS } from './looks.js';
import { buildMarks } from './marks.js';
import { towers, railings } from './deco.js';
import { bar as iron, joinSteel, kerbPaint, leg, pipe, steel, stripe } from './steel.js';
import { RAIN } from './env.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _n = new THREE.Vector3();

// ---------------------------------------------------------------- geometry helper
class Geo {
  constructor() { this.p = []; this.n = []; this.s = []; this.k = []; this.o = []; this.face(0, 0, 0, 0, 0); }
  // measurements of the next face: kind (0 top, 1 side), accent, edges without a chamfer (bits: across start, across end, along start, along end), size, seed,
  // form (0 or how far slanted ends run in per metre; -1 a plain rectangle: decks and upright walls)
  face(kind, accent, flags, L, W, seed = 0, form = 0) { this.f = [kind, accent + flags * 16, seed, form]; this.L = L; this.W = W; return this; }
  // each corner is a point; .s = [along, across] in metres
  put(q, n) { this.p.push(q.x, q.y, q.z); this.n.push(n.x, n.y, n.z); const c = q.s || [0, 0]; this.s.push(c[0], c[1], this.L, this.W); this.k.push(...this.f); }
  tri(a, b, c, n) {
    // order the triangle so its face normal matches n
    _v.subVectors(b, a); _w.subVectors(c, a); _n.crossVectors(_v, _w); if (_n.lengthSq() < 1e-14) return;
    if (_n.dot(n) < 0) { const t = b; b = c; c = t; }
    for (const q of [a, b, c]) this.put(q, n);
  }
  triN(a, b, c, na, nb, nc) {
    _v.subVectors(b, a); _w.subVectors(c, a); _n.crossVectors(_v, _w); if (_n.lengthSq() < 1e-14) return;
    const avg = _w.copy(na).add(nb).add(nc);
    if (_n.dot(avg) < 0) { let t = b; b = c; c = t; t = nb; nb = nc; nc = t; }
    this.put(a, na); this.put(b, nb); this.put(c, nc);
  }
  quad(a, b, c, d, n) { this.tri(a, b, c, n); this.tri(a, c, d, n); }
  quadN(a, b, c, d, na, nb, nc, nd) { this.triN(a, b, c, na, nb, nc); this.triN(a, c, d, na, nc, nd); }
  build(plain = false) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    if (!plain) { g.setAttribute('aS', new THREE.Float32BufferAttribute(this.s, 4)); g.setAttribute('aK', new THREE.Float32BufferAttribute(this.k, 4)); }
    g.computeBoundingSphere();
    return g;
  }
}
const at = (v, a, b) => { v.s = [a, b]; return v; };
const seedOf = (o) => { const t = Math.sin(o.x * 12.9 + o.z * 78.2 + (o.w || o.L || 1) * 3.7) * 43758.5; return t - Math.floor(t); };
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

function rampGeo(o, geo, miss = 0.0008) {
  const pr = o.prof, S = pr.samples(0, miss), sd = seedOf(o), hw = o.w / 2, acc = o.accent ?? 0;
  const W = (u, v, h, a, b) => { const [x, z] = o.toWorld(u, v); return at(V3(x, h, z), a, b); };
  const f = V3(o.fx, 0, o.fz), r = V3(o.rx, 0, o.rz);
  const slope = (u, side) => {
    const e = 1e-3, u0 = side > 0 ? u : u - e, u1 = side > 0 ? u + e : u;
    return (pr.at(Math.min(pr.len, u1)) - pr.at(Math.max(0, u0))) / (Math.min(pr.len, u1) - Math.max(0, u0) || e);
  };
  const slopeN = (u, side) => { const s = slope(u, side); return V3(-s * o.fx, 1, -s * o.fz).normalize(); };
  const gone = (a, b) => o.hole && b.u - a.u > 1e-6 && a.u > o.hole[0] - 1e-3 && b.u < o.hole[1] + 1e-3; // here he rides on something else that is drawn on its own (scaffold.js)
  // pieces between hard corners: each is one face with its own length
  const parts = []; let cur = null, la = 0;
  for (let i = 0; i < S.length - 1; i++) {
    const a = S[i], b = S[i + 1], up = Math.abs(b.u - a.u) < 1e-6; if (up && Math.abs(b.h - a.h) < 1e-6) continue;
    const s0 = up ? Math.PI / 2 * Math.sign(b.h - a.h) : Math.atan(slope(a.u, 1)), s1 = up ? s0 : Math.atan(slope(b.u, -1));
    if (!cur || Math.abs(s0 - la) > 0.3) parts.push(cur = { q: [], len: 0, up });
    cur.q.push([a, b, up, cur.len]); cur.len += Math.hypot(b.u - a.u, b.h - a.h); la = s1;
  }
  parts.forEach((pt, k) => {
    const h0 = pt.q[0][0].h, h1 = pt.q[pt.q.length - 1][1].h, before = parts[k - 1], after = parts[k + 1], flat = pt.q.every(([a, b]) => Math.abs(a.h - b.h) < 1e-4) && h0 < 0.02;
    if (flat) return; // lies on the ground
    const deck = pt.q.every(([a, b]) => Math.abs(a.h - b.h) < 1e-4), wall = !deck && !pt.up && h1 > h0 + 1.1 && o.w > 3.5 && pt.len > 1.5 && o.band;
    geo.face(0, wall ? acc : 0, (h0 < 0.03 ? 1 : 0) + (h1 < 0.03 ? 2 : 0), o.w, pt.len, (sd + k * 0.37) % 1, deck ? -1 : 0);
    for (const [a, b, up, l] of pt.q) {
      if (gone(a, b)) continue; const l1 = l + Math.hypot(b.u - a.u, b.h - a.h);
      if (up) { const n = a.h > b.h ? f.clone() : f.clone().negate(); geo.quad(W(a.u, -hw, a.h, 0, l), W(a.u, hw, a.h, o.w, l), W(b.u, hw, b.h, o.w, l1), W(b.u, -hw, b.h, 0, l1), n); continue; }
      const na = slopeN(a.u, 1), nb = slopeN(b.u, -1);
      geo.quadN(W(a.u, -hw, a.h, 0, l), W(b.u, -hw, b.h, 0, l1), W(b.u, hw, b.h, o.w, l1), W(a.u, hw, a.h, o.w, l), na, nb, nb, na);
    }
  });
  // end walls: board ends on top, frame below
  const h0 = S[0].h, h1 = S[S.length - 1].h;
  const low = (h) => (o.open ? Math.max(0, h - SKIN) : o.base || 0); // on scaffolding: only the edge of the boards, below it is air. base: the deck it stands on
  if (h0 > 1e-3) { geo.face(1, acc, 2, o.w, h0, sd, -1); geo.quad(W(0, -hw, low(h0), 0, h0 - low(h0)), W(0, hw, low(h0), o.w, h0 - low(h0)), W(0, hw, h0, o.w, 0), W(0, -hw, h0, 0, 0), f.clone().negate()); }
  if (h1 > 1e-3) { geo.face(1, acc, 2, o.w, h1, sd, -1); const g = o.base || 0; geo.quad(W(pr.len, -hw, g, 0, h1 - g), W(pr.len, hw, g, o.w, h1 - g), W(pr.len, hw, h1, o.w, 0), W(pr.len, -hw, h1, 0, 0), f.clone()); }
  // sides: upright strips, so the depth below the rolling surface is known everywhere
  const top = Math.max(...S.map((q) => q.h)), cs = (a, b) => (Math.abs(b.u - a.u) < 1e-6 ? 1 : 1 / Math.hypot(1, (b.h - a.h) / (b.u - a.u)));
  geo.face(1, acc, 2, pr.len, top, sd);
  for (const side of [-1, 1]) {
    const v = side * hw, n = r.clone().multiplyScalar(side); let ca = 1;
    for (let i = 0; i < S.length - 1; i++) {
      const a = S[i], b = S[i + 1]; if (Math.abs(b.u - a.u) < 1e-6) { ca = null; continue; } if ((a.h < 1e-3 && b.h < 1e-3) || gone(a, b)) { ca = null; continue; }
      const c = cs(a, b), nx = S[i + 2], cb = nx && Math.abs(nx.u - b.u) > 1e-6 ? (c + cs(b, nx)) / 2 : c; if (ca === null) ca = c;
      geo.quad(W(a.u, v, low(a.h), a.u, (a.h - low(a.h)) * ca), W(b.u, v, low(b.h), b.u, (b.h - low(b.h)) * cb), W(b.u, v, b.h, b.u, 0), W(a.u, v, a.h, a.u, 0), n); ca = cb;
    }
  }
  if (o.open) { geo.face(1, acc, 0, o.w, pr.len, sd, -1); for (let i = 0; i < S.length - 1; i++) { const a = S[i], b = S[i + 1]; if (b.u - a.u < 1e-6 || low(a.h) + low(b.h) < 0.01 || gone(a, b)) continue; const s = (b.h - a.h) / (b.u - a.u); geo.quad(W(a.u, -hw, low(a.h), 0, a.u), W(a.u, hw, low(a.h), o.w, a.u), W(b.u, hw, low(b.h), o.w, b.u), W(b.u, -hw, low(b.h), 0, b.u), V3(s * o.fx, -1, s * o.fz).normalize()); } }
}
function boxGeo(o, geo, u0, u1, v0, v1, hA, hB, sd = seedOf(o)) {
  const W = (u, v, h, a, b) => { const [x, z] = o.toWorld(u, v); return at(V3(x, h, z), a, b); };
  const f = V3(o.fx, 0, o.fz), r = V3(o.rx, 0, o.rz);
  const L = u1 - u0, D = v1 - v0, s = (hB - hA) / L, H = Math.max(hA, hB), acc = o.accent ?? 0, T = Math.hypot(L, hB - hA);
  const top = V3(-s * o.fx, 1, -s * o.fz).normalize(), lg = L >= D, q = (a, b) => (lg ? [a, b] : [b, a]), g = o.base || 0; // boards run the long way
  const sq = Math.abs(hA - hB) < 0.01 ? -1 : 0;
  geo.face(0, 0, 0, lg ? T : D, lg ? D : T, sd, -1);
  geo.quad(W(u0, v0, hA, ...q(0, 0)), W(u1, v0, hB, ...q(T, 0)), W(u1, v1, hB, ...q(T, D)), W(u0, v1, hA, ...q(0, D)), top);
  geo.face(1, acc, 2, D, H, sd, -1);
  geo.quad(W(u0, v0, g, 0, hA - g), W(u0, v1, g, D, hA - g), W(u0, v1, hA, D, 0), W(u0, v0, hA, 0, 0), f.clone().negate());
  geo.quad(W(u1, v0, g, 0, hB - g), W(u1, v1, g, D, hB - g), W(u1, v1, hB, D, 0), W(u1, v0, hB, 0, 0), f.clone());
  geo.face(1, acc, 2, L, H, sd, sq);
  geo.quad(W(u0, v0, g, 0, hA - g), W(u1, v0, g, L, hB - g), W(u1, v0, hB, L, 0), W(u0, v0, hA, 0, 0), r.clone().negate());
  geo.quad(W(u0, v1, g, 0, hA - g), W(u1, v1, g, L, hB - g), W(u1, v1, hB, L, 0), W(u0, v1, hA, 0, 0), r.clone());
}
function pyramidGeo(o, geo) {
  const W = (u, v, h, s, t) => { const [x, z] = o.toWorld(u, v); return at(V3(x, h, z), s, t); };
  const a = o.L / 2, b = o.W / 2, A = a + o.run, B = b + o.run, H = o.H, sd = seedOf(o), sl = Math.hypot(o.run, H);
  geo.face(0, 0, 0, 2 * a, 2 * b, sd, -1);
  geo.quad(W(-a, -b, H, 0, 0), W(a, -b, H, 2 * a, 0), W(a, b, H, 2 * a, 2 * b), W(-a, b, H, 0, 2 * b), V3(0, 1, 0));
  const faces = [
    [W(-A, -B, 0, 0, 0), W(A, -B, 0, 2 * A, 0), W(a, -b, H, A + a, sl), W(-a, -b, H, A - a, sl), 2 * A],
    [W(A, -B, 0, 0, 0), W(A, B, 0, 2 * B, 0), W(a, b, H, B + b, sl), W(a, -b, H, B - b, sl), 2 * B],
    [W(A, B, 0, 0, 0), W(-A, B, 0, 2 * A, 0), W(-a, b, H, A + a, sl), W(a, b, H, A - a, sl), 2 * A],
    [W(-A, B, 0, 0, 0), W(-A, -B, 0, 2 * B, 0), W(-a, -b, H, B + b, sl), W(-a, b, H, B - b, sl), 2 * B],
  ];
  const c = W(0, 0, 0);
  faces.forEach((q, k) => {
    const n = new THREE.Vector3().crossVectors(_v.subVectors(q[1], q[0]), _w.subVectors(q[3], q[0])).normalize();
    if (n.y < 0) n.negate();
    geo.face(0, 0, 13, q[4], sl, (sd + k * 0.21) % 1, o.run / sl); geo.quad(q[0], q[1], q[2], q[3], n);
  });
}

// banked turn: polar grid, normals from the same surface the wheels feel
// bowl walls: lofted rings offset inward from the outline (keeps the coping crisp)
function bowlGeo(o, wallGeo, turn = 5) {
  const pts = o.pts, n = pts.length;
  let area = 0;
  for (let i = 0; i < n; i++) { const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % n]; area += ax * bz - bx * az; }
  const sgn = area > 0 ? 1 : -1;
  const inward = pts.map((p, i) => {
    const a = pts[(i - 1 + n) % n], b = pts[(i + 1) % n];
    const tx = b[0] - a[0], tz = b[1] - a[1], l = Math.hypot(tx, tz);
    return [-tz / l * sgn, tx / l * sgn];
  });
  // check direction: a point slightly inward must be inside
  if (o.dist(pts[0][0] + inward[0][0] * 0.5, pts[0][1] + inward[0][1] * 0.5) < 0) for (const q of inward) { q[0] = -q[0]; q[1] = -q[1]; }
  // rings: from one to the next every wall turns by the same angle, then two more out on the flat
  const arcs = pts.map((p, i) => { const D = o.depthAt(p[0] + inward[i][0] * 1.2, p[1] + inward[i][1] * 1.2), R = Math.max(o.R, D / 0.93), a = Math.acos(1 - D / R); let m = 0.75; while (m < 4 && o.dist(p[0] + inward[i][0] * (m + 0.25), p[1] + inward[i][1] * (m + 0.25)) > m + 0.19) m += 0.25; return { R, a, L: R * Math.sin(a), m: Math.min(4, m + 0.4) }; }), N = Math.ceil(Math.max(...arcs.map((q) => q.a)) * 180 / Math.PI / turn);
  const off = (k, { R, a, L, m }) => Math.min(m, k === 0 ? 0 : k <= N ? L - R * Math.sin(a * (1 - k / N)) : k === N + 1 ? (L + 4) / 2 : 4); // m: in a narrow gully both sides end a little beyond its middle
  const ring = (k) => pts.map((p, i) => {
    const d = off(k, arcs[i]), x = p[0] + inward[i][0] * d, z = p[1] + inward[i][1] * d;
    let h = o.hw(x, z); if (!(h <= 0)) h = 0;
    return V3(x, d === 0 ? 0 : h, z);
  });
  const E = 0.04;
  const nrm = (q) => {
    const h = (x, z) => { const v = o.hw(x, z); return v <= 0 ? v : 0; };
    const hx = h(q.x + E, q.z) - h(q.x - E, q.z), hz = h(q.x, q.z + E) - h(q.x, q.z - E);
    return V3(-hx, 2 * E, -hz).normalize();
  };
  let prev = ring(0);
  // first ring normals: use the wall just below the coping
  let prevN = prev.map((q, i) => nrm(V3(q.x + inward[i][0] * 0.01, 0, q.z + inward[i][1] * 0.01)));
  for (let k = 1; k <= N + 2; k++) {
    const cur = ring(k);
    const curN = cur.map((q) => nrm(q));
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      wallGeo.quadN(prev[i], prev[j], cur[j], cur[i], prevN[i], prevN[j], curN[j], curN[i]);
    }
    prev = cur; prevN = curN;
  }
}
function bowlBottom(o, step = 0.6) {
  const b = o.bb;
  const x0 = Math.floor(b.x0), z0 = Math.floor(b.z0);
  const nx = Math.ceil((b.x1 - x0) / step) + 1, nz = Math.ceil((b.z1 - z0) / step) + 1;
  const pos = [], idx = [], nor = [];
  const id = new Int32Array(nx * nz).fill(-1);
  const inside = new Uint8Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = x0 + i * step, z = z0 + j * step;
    const d = o.dist(x, z);
    if (d > 3.2) inside[j * nx + i] = 1;
  }
  const vid = (i, j) => {
    const k = j * nx + i;
    if (id[k] < 0) {
      const x = x0 + i * step, z = z0 + j * step;
      let h = o.hw(x, z); if (!(h <= 0)) h = 0;
      id[k] = pos.length / 3; pos.push(x, h - 0.012, z); nor.push(0, 1, 0);
    }
    return id[k];
  };
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const k = j * nx + i;
    if (!(inside[k] || inside[k + 1] || inside[k + nx] || inside[k + nx + 1])) continue;
    const a = vid(i, j), b2 = vid(i + 1, j), c = vid(i + 1, j + 1), d = vid(i, j + 1);
    idx.push(a, d, c, a, c, b2);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------- build all park meshes
export function buildPark(scene, quality) {
  if (P.TRAIL) return;
  const LK = LOOKS[P.MAP.id], plain = quality === 'low' || quality === 'mid', under = (LK?.ramp.side || LK?.ramp.deck || LK?.ramp.frame)?.map((v) => v * 1.7 + 0.012);
  const M = {
    concrete: triMaterial('conc', { scale: 0.4, color: 0xf4eee4, kind: 'conc', geo: true }),
    bowl: triMaterial('conc', { scale: 0.4, color: LK?.bowl ? 0xffffff : P.MAP.bowlColor ?? 0xf2eee8, roughness: LK?.bowl ? 0.62 : 0.82, normal: 0.6, kind: 'conc', tiles: true, pool: LK?.bowl }),
    ground: LK ? triMaterial('conc', { scale: 0.34, color: Array.isArray(LK.floor.tone) ? new THREE.Color(...LK.floor.tone) : LK.floor.tone, roughness: LK.floor.gloss ?? 1, kind: 'conc', slab: LK.floor.slab, zones: (P.MAP.paint || []).filter((z) => z.k !== 'tint') }) : P.MAP.floor === 'wood' ? boardMaterial({ floor: true, axis: P.MAP.floorAxis ?? 0, zones: (P.MAP.paint || []).filter((z) => z.k !== 'tint'), color: P.MAP.wood ?? 0xffffff }) : triMaterial('conc', { scale: 0.34, color: 0xe9e4da, kind: 'conc', joints: true, tileS: 2, zones: P.MAP.paint || [] }),
    wood: boardMaterial({ color: P.MAP.wood ?? 0xffffff }),
    main: LK && surfMaterial(LK.ramp), kick: LK?.kick && surfMaterial(LK.kick),
    metal: steel(),
    paintY: kerbPaint(0xf2c014, under),
    paintR: kerbPaint(0xd83a2e, under),
    railPaint: [0x1b1b1f, 0xff5a1f, 0x2fb6ff],
  };
  M.ground.userData.level = (P.MAP.paint || []).some((z) => z.k === 'kerb') ? 'gut' : true;
  const geos = { concrete: new Geo(), wood: new Geo(), bowl: new Geo() };
  const group = new THREE.Group();
  const metalParts = [];
  const trims = new Geo();
  const railMats = {};
  const shadow = (m) => { m.castShadow = true; m.receiveShadow = true; return m; };

  const domes = [], facMats = {}, ledges = [], AC = P.MAP.accents || [1, 2, 3];
  for (const o of P.OBS) if (o.accent == null && !o.curb && (o.kind === 'ramp' || o.kind === 'box')) { const h = seedOf(o); o.accent = LK ? 1 + Math.floor(h * 4.99) : AC[Math.floor(h * AC.length)]; o.band = LK && (h * 13.7) % 1 < 0.62; }
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x9d968c, roughness: 0.9 });
  for (const o of P.OBS) {
    if (o.mat === 'dirt') continue;
    if (o.mat === 'building') {
      const fm = facMats[o.fac] ||= frontMaterial(o.fac % FRONTS.length, RAIN ? 0.13 : undefined), fr = FRONTS[o.fac % FRONTS.length];
      const g = new THREE.BoxGeometry(o.L, o.hA, o.W);
      g.rotateY(o.yaw - Math.PI / 2); g.translate(o.x, o.hA / 2, o.z);
      const ps = g.attributes.position, ns = g.attributes.normal, uv = g.attributes.uv;
      for (let i = 0; i < ps.count; i++) {
        const nx = ns.getX(i), ny = ns.getY(i), nz = ns.getZ(i), x = ps.getX(i), y = ps.getY(i), z = ps.getZ(i);
        if (Math.abs(ny) > 0.5) { uv.setXY(i, x / 8, z / 8); continue; }
        // whole windows only: bays and floors are stretched a little to fit the wall
        const w = i < 8 ? o.W : o.L, n = Math.max(1, Math.round(w / fr.bay)), t = (x - o.x) * nz - (z - o.z) * nx;
        uv.setXY(i, (t / w + 0.5) * n * fr.bay + 400 * (o.fac + 3) * fr.bay, y / o.hA * Math.max(1, Math.round(o.hA / fr.fl)) * fr.fl);
      }
      for (const [y, h, k] of [[o.hA + 0.2, 0.7, 0.36], [o.hA - 0.45, 0.16, 0.2], [fr.fl * 1.03 * o.hA / (Math.max(1, Math.round(o.hA / fr.fl)) * fr.fl), 0.2, 0.2]]) { const q = new THREE.BoxGeometry(o.L + k, h, o.W + k); q.rotateY(o.yaw - Math.PI / 2); q.translate(o.x, y, o.z); ledges.push(q); }
      const mesh = shadow(new THREE.Mesh(g, [fm, fm, roofMat, roofMat, fm, fm])); mesh.userData.mir = true;
      group.add(mesh);
      continue;
    }
    // painted obstacles get their own bucket (coloured concrete or painted wood)
    const key = LK ? (M.kick && o.mat === 'wood' ? 'kick' : o.name === 'Container' ? 'steel' : 'main') : (o.mat === 'wood' ? 'wood' : 'concrete') + (o.tint != null ? '|' + o.tint : '');
    const tg = geos[key] ||= new Geo();
    if (o.kind === 'ramp') rampGeo(o, tg, plain ? 0.0018 : 0.0008);
    else if (o.kind === 'box') boxGeo(o, tg, -o.L / 2, o.L / 2, -o.W / 2, o.W / 2, o.hA, o.hB);
    else if (o.kind === 'stairs') { for (let k = 0; k < o.n && o.H - (k + 1) * o.riser > 0.01; k++) boxGeo(o, tg, k * o.tread, (k + 1) * o.tread, -o.W / 2, o.W / 2, o.H - (k + 1) * o.riser, o.H - (k + 1) * o.riser, (k * 0.31) % 1); }
    else if (o.kind === 'pyramid') pyramidGeo(o, tg);
    else if (o.kind === 'dome') domes.push(o);
    else if (o.kind === 'bowl') {
      bowlGeo(o, geos.bowl, plain ? 7.5 : 5);
      const bot = shadow(new THREE.Mesh(bowlBottom(o), M.bowl)); bot.castShadow = false; group.add(bot);
      // coping
      metalParts.push(pipe(new THREE.CatmullRomCurve3(o.pts.map((p) => V3(p[0], -0.035, p[1])), true).getPoints(o.pts.length * 2).slice(0, -1), 0.036, { closed: true, n: plain ? 8 : 12 }));
    }
    // ledge edges: angle iron + curb paint
    if (o.kind === 'box' && o.edges?.length) {
      for (const e of o.edges) {
        const a = o.toWorld(-o.L / 2, e.v), b = o.toWorld(o.L / 2, e.v);
        const A = V3(a[0], o.hA - 0.012, a[1]), B = V3(b[0], o.hB - 0.012, b[1]);
        metalParts.push(iron(A, B, 0.07, 0.05));
        if (o.curb) {
          const side = Math.sign(e.v);
          const a2 = o.toWorld(-o.L / 2, e.v + side * 0.035), b2 = o.toWorld(o.L / 2, e.v + side * 0.035);
          const A2 = V3(a2[0], o.hA - 0.11, a2[1]), B2 = V3(b2[0], o.hB - 0.11, b2[1]);
          const pm = new THREE.Mesh(stripe(A2, B2, 0.012, 0.16), o.curb === 'red' ? M.paintR : M.paintY); pm.receiveShadow = true; group.add(pm);
        }
      }
    }
    // ramp copings
    if (o.kind === 'ramp' && o.copings?.length && P.MAP.trim != null && !LK) {
      // painted deck edge behind every coping (the blue trim of wooden parks)
      for (const c of o.copings) {
        const dir = o.prof.at(Math.min(o.prof.len - 1e-4, c.u + 0.1)) >= c.h - 0.01 ? 1 : -1;
        const y = c.h + 0.006;
        const A = o.toWorld(c.u + dir * 0.05, -o.w / 2), B = o.toWorld(c.u + dir * 0.05, o.w / 2), C = o.toWorld(c.u + dir * 0.5, o.w / 2), D = o.toWorld(c.u + dir * 0.5, -o.w / 2);
        trims.quad(V3(A[0], y, A[1]), V3(B[0], y, B[1]), V3(C[0], y, C[1]), V3(D[0], y, D[1]), V3(0, 1, 0));
      }
    }
    if (o.kind === 'ramp' && o.copings?.length) {
      for (const c of o.copings) {
        const back = c.u < o.prof.len / 2 && o.prof.at(c.u + 0.05) < c.h - 0.01 ? 1 : -1;
        const a = o.toWorld(c.u + back * 0.0, -o.w / 2), b = o.toWorld(c.u, o.w / 2);
        const A = V3(a[0], c.h - 0.03, a[1]), B = V3(b[0], c.h - 0.03, b[1]);
        metalParts.push(pipe([A, B], 0.036, { n: plain ? 10 : 14 }));
      }
    }
  }
  // the wall round an oval place: transition, coping, deck
  for (const o of P.RINGS) {
    const tg = geos.main ||= new Geo(), n = o.pts.length, m = plain ? 9 : 14, a1 = Math.acos(1 - o.H / o.R), out = P.MAP.oval, S = [0], up = V3(0, 1, 0); for (let i = 0; i < n; i++) { const p = o.pts[i], q = o.pts[(i + 1) % n]; S.push(S[i] + Math.hypot(q[0] - p[0], q[1] - p[1])); }
    const nr = o.pts.map(([x, z]) => { const l = Math.hypot(x / o.a / o.a, z / o.b / o.b); return [-x / o.a / o.a / l, -z / o.b / o.b / l]; }), pt = (i, k) => { const j = i % n, a = a1 * k / m, d = o.L - o.R * Math.sin(a); return [at(V3(o.pts[j][0] + nr[j][0] * d, o.R * (1 - Math.cos(a)), o.pts[j][1] + nr[j][1] * d), S[i], o.R * a), V3(nr[j][0] * Math.sin(a), Math.cos(a), nr[j][1] * Math.sin(a))]; };
    tg.face(0, 0, 13, S[n], o.R * a1, 0.37, 0); for (let i = 0; i < n; i++) for (let k = 0; k < m; k++) { const [a, na] = pt(i, k), [b, nb] = pt(i + 1, k), [c, nc] = pt(i + 1, k + 1), [d, nd] = pt(i, k + 1); tg.quadN(a, b, c, d, na, nb, nc, nd); }
    const w = out[0] - o.a + 0.15, dk = (i, r) => { const t = (i % n) / n * Math.PI * 2; return at(V3(Math.cos(t) * (o.a + r * w), o.H, Math.sin(t) * (o.b + r * w)), S[i], r * w); }; tg.face(0, 0, 12, S[n], w, 0.61, -1); for (let i = 0; i < n; i++) tg.quad(dk(i, 0), dk(i + 1, 0), dk(i + 1, 1), dk(i, 1), up);
    metalParts.push(pipe(new THREE.CatmullRomCurve3(o.pts.map((p) => V3(p[0], o.H - 0.03, p[1])), true).getPoints(n * 2).slice(0, -1), 0.036, { closed: true, n: plain ? 8 : 12 }));
  }
  if (LK) { // sponsor towers behind the decks (with a rail on top) and railings on the outer edge
    const frame = (t) => { const o = { x: t.x, z: t.z, fx: Math.cos(t.yaw), fz: -Math.sin(t.yaw), rx: Math.sin(t.yaw), rz: Math.cos(t.yaw), accent: 0 }; o.toWorld = (u, v) => [o.x + u * o.fx + v * o.rx, o.z + u * o.fz + v * o.rz]; return o; }, bar = (a, b, r) => { const A = V3(...a), B = V3(...b), g = new THREE.CylinderGeometry(r, r, A.distanceTo(B), 8, 1); g.rotateX(Math.PI / 2); g.applyMatrix4(new THREE.Matrix4().lookAt(A, B, Math.abs(A.y - B.y) > 0.5 ? V3(1, 0, 0) : V3(0, 1, 0)).setPosition(A.clone().add(B).multiplyScalar(0.5))); return g; }, dark = [];
    for (const t of towers()) { const o = frame(t), hw = t.w / 2, hd = t.d / 2, y = t.h; boxGeo(o, geos.main ||= new Geo(), -hw, hw, -hd, hd, y, y, (t.brand * 0.127 + 0.05) % 1); const c = [[-hw + 0.08, -hd + 0.08], [hw - 0.08, -hd + 0.08], [hw - 0.08, hd - 0.08], [-hw + 0.08, hd - 0.08]].map(([u, v]) => o.toWorld(u, v)); c.forEach(([x, z], i) => { const [X, Z] = c[(i + 1) % 4]; dark.push(bar([x, y, z], [x, y + 0.95, z], 0.02)); for (const k of [0.5, 0.95]) dark.push(bar([x, y + k, z], [X, y + k, Z], 0.018)); }); }
    let last = null; for (const { a, b } of railings()) { if (!last || Math.hypot(last[0] - a[0], last[2] - a[2]) > 0.01 || Math.abs(last[1] - a[1]) > 0.01) dark.push(bar(a, [a[0], a[1] + 1.05, a[2]], 0.024)); dark.push(bar(b, [b[0], b[1] + 1.05, b[2]], 0.024)); for (const k of [0.38, 0.72, 1.05]) { dark.push(bar([a[0], a[1] + k, a[2]], [b[0], b[1] + k, b[2]], k > 1 ? 0.026 : 0.015)); P.GUARDS.push({ ax: a[0], az: a[2], bx: b[0], bz: b[2], ya: a[1] + k, yb: b[1] + k }); } last = b; }
    if (dark.length) group.add(shadow(new THREE.Mesh(mergeGeos(dark), new THREE.MeshStandardMaterial({ color: LK.deco?.steel ?? 0x23262b, metalness: 0.55, roughness: 0.42 }))));
  }
  for (const [k, g] of Object.entries(geos)) {
    if (!g.p.length) continue;
    let m = k === 'steel' ? surfMaterial({ ...LK.ramp, type: 'comp', tone: lin(0x8a2b25), deck: lin(0x7a2823), side: lin(0x8a2b25), frame: lin(0x5f211d), sideGloss: 0.5 }) : M[k] || (k === 'wood' ? M.wood : M.concrete);
    if (k.includes('|')) {
      const [base, tint] = k.split('|');
      m = base === 'wood' ? (strong(+tint) ? boardMaterial({ color: +tint, paint: 1 }) : M.wood) : triMaterial('conc', { scale: 0.4, color: +tint, roughness: 0.9, kind: 'conc', geo: true });
    }
    const mesh = shadow(new THREE.Mesh(g.build(k === 'bowl'), m));
    group.add(mesh);
  }
  if (domes.length) { // round domes: a blue cap on a white ring
    const l = [], w = [], N = plain ? 40 : 64; for (const o of domes) { const p = [], n = [], ix = [], M = 10; for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) { const r = o.R * j / M, a = i / N * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r, y = Math.sqrt(o.S * o.S - r * r); p.push(o.x + x, o.base + y - o.S + o.H, o.z + z); n.push(x / o.S, y / o.S, z / o.S); if (j < M && i < N) { const k = j * (N + 1) + i; ix.push(k, k + 1, k + N + 1, k + 1, k + N + 2, k + N + 1); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setIndex(ix); l.push(g.toNonIndexed()); w.push(new THREE.RingGeometry(o.R - 0.02, o.R + 0.34, N, 1).rotateX(-Math.PI / 2).translate(o.x, o.base + 0.006, o.z).toNonIndexed()); }
    const me = shadow(new THREE.Mesh(mergeGeos(l), triMaterial('plast', { scale: 0.42, color: LK?.dome ?? 0x2f78c8, roughness: 0.62 }))); group.add(me); const ri2 = new THREE.Mesh(mergeGeos(w), new THREE.MeshStandardMaterial({ color: 0xf2efe8, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 })); ri2.receiveShadow = true; group.add(ri2);
  }
  // rails (standalone rails, not copings / ledge edges)
  let ri = 0;
  for (const r of P.RAILS) {
    if (r.type !== 'rail') continue;
    const own = M.railPaint[ri++ % M.railPaint.length], tint = r.color ?? (r.handrail ? null : own), key = tint ?? 'steel', total = r.len, np = Math.max(2, Math.round(total / 2.6) + 1), a = {}, b = {};
    const parts = (railMats[key] ||= { m: tint == null ? M.metal : steel({ paint: lin(tint) }), l: [] }).l; parts.push(pipe(r.pts.map((p) => V3(p.x, p.y - 0.026, p.z)), 0.025, { n: plain ? 9 : 14, closed: !!r.closed }));
    for (let i = 0; i < np; i++) { // legs down to the surface
      const s = Math.min(total - 0.25, Math.max(0.25, (i / (np - 1)) * total)); P.railPoint(r, s, a); P.railPoint(r, Math.min(total, s + 0.05), b);
      const g0 = P.heightAt(a.x, a.z); if (a.y - 0.03 - g0 < 0.05) continue; parts.push(...leg(a.x, g0, a.y - 0.026, a.z, 0.023, Math.atan2(b.x - a.x, b.z - a.z), !plain));
    }
  }
  for (const { m, l } of Object.values(railMats)) if (m === M.metal) metalParts.push(...l); else group.add(shadow(new THREE.Mesh(joinSteel(l), m)));
  if (metalParts.length) group.add(shadow(new THREE.Mesh(joinSteel(metalParts), M.metal)));
  if (trims.p.length) { const tm = new THREE.Mesh(trims.build(true), new THREE.MeshStandardMaterial({ color: P.MAP.trim, roughness: 0.6 })); tm.receiveShadow = true; group.add(tm); }

  if (P.MAP.theme === 'dirt') { scene.add(group); return; }
  // ground with bowl holes
  const b = P.BOUNDS, m = 4;
  const shape = new THREE.Shape([new THREE.Vector2(b.x0 - m, b.z0 - m), new THREE.Vector2(b.x1 + m, b.z0 - m), new THREE.Vector2(b.x1 + m, b.z1 + m), new THREE.Vector2(b.x0 - m, b.z1 + m)]);
  for (const o of P.OBS) if (o.kind === 'bowl') shape.holes.push(new THREE.Path(o.pts.map((p) => new THREE.Vector2(p[0], p[1]))));
  const gg = new THREE.ShapeGeometry(shape);
  gg.rotateX(Math.PI / 2);
  // ShapeGeometry in xy -> rotateX(+90) maps y->z; fix normals to face up
  const pos = gg.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, 0);
  const nr = gg.attributes.normal; for (let i = 0; i < nr.count; i++) nr.setXYZ(i, 0, 1, 0);
  gg.index && flipIfDown(gg);
  const ground = new THREE.Mesh(gg, M.ground); ground.receiveShadow = true;
  Object.assign(M.ground, { polygonOffset: true, polygonOffsetFactor: 0.5, polygonOffsetUnits: 8 }); // the floor of a half pipe lies at the same height: it is what one sees
  group.add(ground);

  // graffiti on large walls (terrace face, quarter backs, vert sides)
  const decals = [];
  const addDecal = (x, y, z, w, h, yaw, seed, opt) => {
    const t = graffiti(Math.round(w * 90), Math.round(h * 90), seed, opt);
    const mat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.85, transparent: !!opt?.overlay, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: !opt?.overlay });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    mesh.position.set(x, y, z); mesh.rotation.y = yaw; mesh.receiveShadow = true;
    group.add(mesh); decals.push(mesh);
  };
  // big block faces named by the map
  for (const o of P.OBS) {
    if (LK || o.kind !== 'box' || !(P.MAP.decals || []).includes(o.name)) continue;
    for (const sd of [-1, 1]) {
      const [x, z] = o.toWorld(0, sd * (o.W / 2 + 0.01));
      const nx = sd * o.rx, nz = sd * o.rz;
      addDecal(x, o.hA / 2, z, Math.min(o.L - 1, 16), o.hA * 0.9, Math.atan2(nx, nz), Math.round(o.x * 3 + o.z * 5 + sd * 7), { base: '#bdb6aa' });
    }
  }
  // vert ramp sides
  const vo = P.MEGA.vert;
  if (vo && !LK) {
    for (const side of [-1, 1]) {
      const z = vo.z + side * (vo.w / 2 + 0.01);
      addDecal(vo.x + vo.prof.len / 2, 1.0, z, 11, 1.6, side > 0 ? 0 : Math.PI, 31 + side, { overlay: true, word: side > 0 ? 'WHIP CITY' : 'SEND IT' });
    }
  }
  // quarter back walls
  for (const o of P.OBS) {
    if (LK || o.kind !== 'ramp' || o.mat === 'wood' || !/Quarter/.test(o.name || '')) continue;
    const h = o.prof.at(o.prof.len - 0.01);
    const [x, z] = o.toWorld(o.prof.len + 0.01, 0);
    addDecal(x, h / 2, z, Math.min(o.w - 0.4, 12), h * 0.92, Math.atan2(o.fx, o.fz), Math.round(o.x * 7 + o.z), { base: '#c4bcb0' });
  }
  if (LK) { const mk = buildMarks(quality); if (mk) group.add(mk); }
  if (ledges.length) group.add(shadow(new THREE.Mesh(mergeGeos(ledges), triMaterial('form', { scale: 0.3, color: 0xdcd6cb }))));
  scene.add(group);
  return { group, M };
}
const strong = (h) => { const c = new THREE.Color(h), a = Math.max(c.r, c.g, c.b), b = Math.min(c.r, c.g, c.b); return (a - b) / a > 0.62; };
function flipIfDown(g) {
  const idx = g.index.array, p = g.attributes.position;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  for (let i = 0; i < idx.length; i += 3) {
    a.fromBufferAttribute(p, idx[i]); b.fromBufferAttribute(p, idx[i + 1]); c.fromBufferAttribute(p, idx[i + 2]);
    const ny = (b.z - a.z) * (c.x - a.x) - (b.x - a.x) * (c.z - a.z);
    if (ny < 0) { const t = idx[i + 1]; idx[i + 1] = idx[i + 2]; idx[i + 2] = t; }
  }
}
export function mergeGeos(list) {
  // minimal merge (position + normal), converts indexed to non-indexed
  const pos = [], nor = [], own = list.length && list.every((g) => g.attributes.aS) ? [[], []] : null;
  for (let g of list) {
    if (g.index) g = g.toNonIndexed();
    pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); if (own) { own[0].push(...g.attributes.aS.array); own[1].push(...g.attributes.aK.array); }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  if (own) { out.setAttribute('aS', new THREE.Float32BufferAttribute(own[0], 4)); out.setAttribute('aK', new THREE.Float32BufferAttribute(own[1], 3)); }
  out.computeBoundingSphere();
  return out;
}
