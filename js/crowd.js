// Living spectators: real bodies in real clothes, every look in four levels of detail, moved in the vertex shader from a table of baked poses, drawn all at once.
// They look after the rider, clap and shout after good tricks, hold their head after a slam, and some stroll about.
import * as THREE from 'three';
import * as P from './park.js';
import { clamp, lerp, smoothstep } from './noise.js';
import { BONES, REST_ARM } from './body.js';
import FOLK from './folk.js';
import { swing, ik2 } from './rig.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), DOWN = V(0, -1, 0), UPV = V(0, 1, 0), TAU = Math.PI * 2, S = Math.sin, C = Math.cos;
const NB = BONES.length + 4, HF = BONES.length, HEAD = BONES.findIndex((b) => b[0] === 'head'), W = NB * 3, FR = 40; // hands and feet are bones of their own

// ---------------------------------------------------------------- poses over one loop, f = 0..1
const bump = (f, a, b, e = 0.06) => smoothstep(a, a + e, f) * smoothstep(b + e, b, f);
const CLIPS = {
  stand: { dur: 7.5, at: (f) => { const t = f * TAU, x = 0.035 * S(t); return { pel: V(x, 0.95 - 0.008 * Math.abs(S(t)), 0), lean: 0.02 + 0.012 * S(2 * t), hF: V(-0.27 + x, 0.84, 0.06 + 0.02 * S(t + 1)), hB: V(0.27 + x, 0.86, 0.03 + 0.02 * S(t + 2)), fF: V(-0.1, 0, 0), fB: V(0.14, 0, 0.05), hp: 0.03 + 0.05 * S(2 * t + 1), hy: 0.3 * S(t) + 0.12 * S(3 * t) }; } },
  cross: { dur: 8.5, at: (f) => { const t = f * TAU, x = 0.03 * S(t + 1); return { pel: V(x, 0.955 - 0.006 * Math.abs(S(t)), 0), lean: 0.01 * S(t), hF: V(0.035 + x, 1.215 + 0.006 * S(3 * t), 0.2), hB: V(-0.05 + x, 1.165 + 0.006 * S(3 * t), 0.225), turn: 0.85, fF: V(-0.13, 0, 0), fB: V(0.13, 0, 0), hp: 0.04 + 0.09 * bump(f, 0.55, 0.62, 0.04) + 0.09 * bump(f, 0.68, 0.74, 0.04), hy: 0.25 * S(t) }; } },
  hips: { dur: 7, at: (f) => { const t = f * TAU, x = 0.04 * S(t); return { pel: V(x - 0.02, 0.95 - 0.01 * Math.abs(S(t)), 0), lean: 0.015 * S(t + 1), hF: V(-0.2 + x, 1.0, 0.05), hB: V(0.2 + x, 1.0, 0.05), fF: V(-0.13, 0, 0), fB: V(0.13, 0, 0.06), hp: 0.02, hy: 0.35 * S(t + 0.6) }; } },
  phone: { dur: 9, at: (f) => { const t = f * TAU, x = 0.02 * S(t), look = bump(f, 0.52, 0.8, 0.07); return { pel: V(x, 0.95, 0), lean: 0.06 - 0.03 * look, hF: V(-0.05 + x, 1.27 - 0.05 * look + 0.004 * S(9 * t), 0.3), hB: V(0.26 + x, 0.85, 0.04), fF: V(-0.11, 0, 0.02), fB: V(0.12, 0, 0), hp: 0.45 - 0.45 * look, hy: 0.05 + 0.3 * look }; } },
  film: { dur: 6, at: (f) => { const t = f * TAU; return { pel: V(0.015 * S(t), 0.93, 0), lean: 0.04, hF: V(-0.075 + 0.012 * S(t), 1.4 + 0.008 * S(2 * t), 0.36), hB: V(0.075 + 0.012 * S(t), 1.4 + 0.008 * S(2 * t), 0.36), fF: V(-0.14, 0, 0.06), fB: V(0.14, 0, -0.04), hp: 0.0, hy: 0.02 * S(t) }; } },
  sit: { dur: 8, seat: 1, at: (f) => { const t = f * TAU; return { pel: V(0, 0.6, -0.02), lean: 0.22 + 0.05 * S(t), hF: V(-0.15, 0.68, 0.36), hB: V(0.15, 0.68, 0.36), fF: V(-0.14, 0, 0.44), fB: V(0.14, 0, 0.4), hp: -0.08 + 0.04 * S(2 * t), hy: 0.3 * S(t + 0.5) }; } },
  lean: { dur: 9, seat: 1, at: (f) => { const t = f * TAU, b = 0.02 * S(t); return { pel: V(0, 0.6, 0.02), lean: -0.16 + b, hF: V(-0.26, 0.62, -0.2), hB: V(0.26, 0.62, -0.2), fF: V(-0.12, 0, 0.5), fB: V(0.16, 0.0, 0.42 + 0.02 * S(4 * t)), hp: 0.06, hy: 0.35 * S(t) }; } },
  // reactions
  clap: { dur: 1.7, at: (f) => { const t = f * TAU, k = 0.5 + 0.5 * C(4 * t); return { pel: V(0.015 * S(t), 0.945 - 0.012 * k, 0), lean: 0.05, hF: V(-0.04 - 0.13 * k, 1.27 + 0.03 * k, 0.32), hB: V(0.04 + 0.13 * k, 1.3 + 0.03 * k, 0.32), fF: V(-0.13, 0, 0), fB: V(0.14, 0, 0.02), hp: -0.04, hy: 0.06 * S(t) }; } },
  cheer: { dur: 1.15, at: (f) => { const t = f * TAU, b = Math.abs(S(t)); return { pel: V(0, 0.93 + 0.045 * b, 0), lean: -0.05, hF: V(-0.33 - 0.06 * S(t), 1.8 + 0.09 * b, 0.1), hB: V(0.32 - 0.06 * S(t), 1.84 + 0.08 * b, 0.06), fF: V(-0.13, 0, 0), fB: V(0.14, 0, 0.02), hp: -0.12, hy: 0 }; } },
  fist: { dur: 1.3, at: (f) => { const t = f * TAU, b = 0.5 + 0.5 * S(2 * t); return { pel: V(0.01, 0.94 + 0.015 * b, 0), lean: 0.02, hF: V(-0.27, 0.95, 0.16), hB: V(0.24, 1.7 + 0.16 * b, 0.16), fF: V(-0.15, 0, 0.05), fB: V(0.14, 0, -0.05), hp: -0.1, hy: 0.1 }; } },
  sitclap: { dur: 1.6, seat: 1, at: (f) => { const t = f * TAU, k = 0.5 + 0.5 * C(4 * t); return { pel: V(0, 0.605, -0.02), lean: 0.1, hF: V(-0.04 - 0.12 * k, 0.98 + 0.03 * k, 0.34), hB: V(0.04 + 0.12 * k, 1.0 + 0.03 * k, 0.34), fF: V(-0.14, 0, 0.44), fB: V(0.14, 0, 0.4), hp: -0.05, hy: 0.06 * S(t) }; } },
  sitcheer: { dur: 1.2, seat: 1, at: (f) => { const t = f * TAU, b = Math.abs(S(t)); return { pel: V(0, 0.61 + 0.01 * b, -0.02), lean: 0.0, hF: V(-0.32 - 0.05 * S(t), 1.46 + 0.08 * b, 0.12), hB: V(0.32 - 0.05 * S(t), 1.48 + 0.08 * b, 0.1), fF: V(-0.14, 0, 0.44), fB: V(0.14, 0, 0.4), hp: -0.1, hy: 0 }; } },
  ooh: { dur: 3, at: (f) => { const t = f * TAU; return { pel: V(0.02 * S(t), 0.93, 0), lean: 0.1, hF: V(-0.11, 1.63 + 0.004 * S(2 * t), 0.02), hB: V(0.11, 1.63 + 0.004 * S(2 * t), 0.02), fF: V(-0.12, 0, 0), fB: V(0.14, 0, 0.04), hp: 0.1, hy: 0.12 * S(t), out: 1 }; } },
  walk: { dur: 1.06, at: (f) => { const A = 0.33, foot = (q) => { q = ((q % 1) + 1) % 1; if (q < 0.5) return [A * (1 - 4 * q), 0, q < 0.1 ? -0.3 * (1 - q * 10) : q > 0.36 ? 0.5 * (q - 0.36) / 0.14 : 0]; const u = (q - 0.5) * 2; return [-A + 2 * A * smoothstep(0, 1, u), 0.1 * S(u * Math.PI) * (1 - 0.35 * u), lerp(0.55, -0.3, smoothstep(0.1, 0.9, u))]; }, t = f * TAU, a = foot(f), b = foot(f + 0.5); return { pel: V(0.018 * S(t), 0.925 + 0.014 * C(2 * t + 0.6), 0), lean: 0.05, tw: 0.1 * C(t), hF: V(-0.26, 0.87 + 0.03 * C(t), 0.02 - 0.2 * C(t)), hB: V(0.26, 0.87 - 0.03 * C(t), 0.02 + 0.2 * C(t)), fF: V(-0.075, a[1], a[0]), fB: V(0.075, b[1], b[0]), pF: a[2], pB: b[2], hp: 0.02, hy: 0.05 * S(t) }; } },
};
export const WALK_V = 4 * 0.33 / 1.06;

function solve(q, out, o) { // one pose -> matrices of all bones, written as 3 rows each
  const B = {}, bone = (n) => (B[n] ||= { position: V(0, 0, 0), quaternion: new THREE.Quaternion() }), { pel, lean } = q;
  const qP = new THREE.Quaternion().setFromEuler(new THREE.Euler(lean * 0.5, -(q.tw || 0) * 0.6, 0)), qC = new THREE.Quaternion().setFromEuler(new THREE.Euler(lean * 1.4, q.tw || 0, 0));
  const spine = pel.clone().add(V(0, 0.11, 0).applyQuaternion(qP)), chest = spine.clone().add(V(0, 0.35, 0).applyQuaternion(qC));
  for (const [n, p, r] of [['pelvis', pel, qP], ['spine', spine, qP.clone().slerp(qC, 0.5)], ['chest', chest, qC]]) { bone(n).position.copy(p); bone(n).quaternion.copy(r); }
  const M = BONES.map(() => null), ex = [];
  for (const [n, s, hand, foot, pitch] of [['F', -1, q.hF, q.fF, q.pF || 0], ['B', 1, q.hB, q.fB, q.pB || 0]]) {
    const qF = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, s * 0.22, 0, 'YXZ')), sole = foot.clone().add(V(0, 0, -0.0)), up = pitch > 0 ? S(pitch) * 0.13 : 0, ank = sole.clone().add(V(0, 0.05 + up, 0));
    const hip = V(s * 0.09, -0.04, 0).applyQuaternion(qP).add(pel), knee = V(), an = ik2(hip, ank, 0.44, 0.43, V(s * 0.12, 0, 1).normalize(), knee);
    swing(bone('thigh' + n), hip, knee, DOWN, qP); swing(bone('shin' + n), knee, an, DOWN, B['thigh' + n].quaternion);
    const sh = V(s * 0.185, -0.045, 0.012).applyQuaternion(qC).add(chest), elb = V(), hi = hand.y > sh.y + 0.12, w = ik2(sh, hand, 0.29, 0.27, V(s * (hi || q.out ? 1 : 0.7), hi ? -0.2 : -0.6, q.out ? 0.05 : hi ? 0.3 : -0.6).normalize(), elb);
    swing(bone('up' + n), sh, elb, REST_ARM[n], qC); swing(bone('lo' + n), elb, w, REST_ARM[n], B['up' + n].quaternion);
    const f = V().subVectors(w, elb).normalize(); if (q.turn) f.applyAxisAngle(UPV, -s * q.turn).setY(f.y * 0.4).normalize(); const x = V(1, 0, 0).addScaledVector(f, -f.x).normalize();
    ex[n === 'F' ? 0 : 1] = new THREE.Matrix4().makeBasis(x, V().crossVectors(f, x), f).setPosition(w.clone().addScaledVector(f, 0.07));
    ex[n === 'F' ? 2 : 3] = new THREE.Matrix4().compose(V(an.x, an.y - 0.05, an.z).add(V(0, 0, 0.03).applyQuaternion(qF)), qF, V(1, 1, 1));
  }
  bone('head').quaternion.setFromEuler(new THREE.Euler(q.hp, q.hy, 0, 'YXZ')); bone('head').position.copy(chest).add(V(0, 0.2, 0.035).applyQuaternion(qC));
  BONES.forEach(([n, r], i) => { M[i] = new THREE.Matrix4().compose(B[n].position, B[n].quaternion, V(1, 1, 1)).multiply(new THREE.Matrix4().makeTranslation(-r[0], -r[1], -r[2])); });
  [...M, ...ex].forEach((m, i) => { const e = m.elements; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) out[o + i * 12 + r * 4 + c] = e[c * 4 + r]; });
}
let TABLE = null;
function table() {
  if (TABLE) return TABLE; const names = Object.keys(CLIPS), H = names.length * (FR + 1), a = new Float32Array(W * H * 4), row = {};
  names.forEach((n, k) => { row[n] = k * (FR + 1); for (let i = 0; i <= FR; i++) solve(CLIPS[n].at((i % FR) / FR), a, (row[n] + i) * W * 4); });
  const h = new Uint16Array(a.length); for (let i = 0; i < a.length; i++) h[i] = THREE.DataUtils.toHalfFloat(a[i]);
  const t = new THREE.DataTexture(h, W, H, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true; t.userData.shared = true; return (TABLE = { tex: t, row, H });
}

// ---------------------------------------------------------------- one body with its clothes, in the rest pose, two bones per point
const cache = new Map();
function piece(name, lv) { // a part as it comes out of folk.js: points, normals, tint (3) + what it tints (0 skin or cloth .. 1 hair, 2 own colour), two bones and the share of the first
  const key = name + lv; if (cache.has(key)) return cache.get(key);
  const l = FOLK[name], [n, nt, lo, s, b64] = l[Math.min(lv, l.length - 1)], b = atob(b64), B = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) B[i] = b.charCodeAt(i);
  const q = new Uint16Array(B.buffer, 0, n * 3), p = new Float32Array(n * 3), o = n * 6, e = o + ((n * 10 + 1) & ~1); for (let i = 0; i < n * 3; i++) p[i] = lo[i % 3] + q[i] / 65535 * s[i % 3];
  const r = { n, p, nor: new Int8Array(B.buffer, o, n * 3), c: new Uint8Array(B.buffer, o + n * 3, n * 4), w: new Uint8Array(B.buffer, o + n * 7, n * 3), t: n > 255 ? new Uint16Array(B.buffer, e, nt) : new Uint8Array(B.buffer, e, nt) }; cache.set(key, r); return r;
}
const BRIM = { cap: [0.036, 0], bucket: [0.05, 0], beanie: [0.034, -0.12], helmet: [-0.03, 0] }, TORSO = new Set(['pelvis', 'spine', 'chest'].map((k) => BONES.findIndex((b) => b[0] === k))), OTHER = (b) => (b >= HF ? b + 1 : b >= 4 ? (b < 6 ? b + 2 : b >= 8 && b < 10 ? b + 2 : b) : b);
function dress(look, lv, phone) {
  const L = [], add = (name, color, o = {}) => L.push([piece(name, lv), color, o]), hood = look.topStyle === 'hoodie', sh = !!look.shorts, hd = look.head === 'crown' ? 'cap' : look.head === 'full' ? 'helmet' : look.head, hat = hd && hd !== 'none' && FOLK['hat_' + hd] ? hd : null, hair = look.hair ?? 0x2a1b12;
  add(hood ? 'hoodie' : 'tee', look.top); add(sh ? 'shorts' : 'jeans', look.pants); add('neck', look.skin); add('head_' + (look.who || 'm0'), look.skin, { hair, brim: hat && BRIM[hat], under: lv > 1 ? 0.87 : 0.94 });
  if (hat !== 'helmet') add('hair_' + (look.locks || 'short04'), hair, { brim: hat && BRIM[hat], under: 0 }); if (hat) add('hat_' + hat, look.headColor ?? 0x222222);
  for (const m of [0, 1]) { if (!hood) add('arm', look.skin, { m }); add('hand', look.skin, { m }); if (sh) add('leg', look.skin, { m, leg: 1 }); if (sh || lv < 2) add('sock', look.sock ?? 0xf2f2f2, { m, inside: !sh }); add(look.high ? 'shoehi' : 'shoe', look.shoe, { m }); add('sole', look.sole, { m }); }
  if (phone) { const g = new THREE.BoxGeometry(0.15, 0.012, 0.078).applyMatrix4(new THREE.Matrix4().makeRotationX(0.25).setPosition(0.03, 0.045, 0.045)), n = g.attributes.position.count; L.push([{ n, p: g.attributes.position.array, nor: Int8Array.from(g.attributes.normal.array, (v) => v * 127), c: new Uint8Array(n * 4).fill(0).map((_, i) => (i % 4 === 3 ? 0 : 180)), w: Uint8Array.from({ length: n * 3 }, (_, i) => (i % 3 === 2 ? 255 : HF)), t: g.index.array }, 0x111114, {}]); }
  let n = 0, nt = 0; for (const [q] of L) { n += q.n; nt += q.t.length; }
  const pos = new Float32Array(n * 3), nor = new Int8Array(n * 4), col = new Uint8Array(n * 4), bon = new Uint8Array(n * 4), idx = new Uint32Array(nt), c0 = new THREE.Color(), cs = new THREE.Color(), ch = new THREE.Color(), wide = look.wide ?? 1, limb = look.limb ?? 1; let o = 0, k = 0;
  for (const [q, color, { m, hair: hr, brim, under, leg, inside }] of L) {
    cs.setHex(color); { const q = Math.max(cs.r, cs.g, cs.b); if (q > 0.68) cs.multiplyScalar(0.68 / q); } if (hr !== undefined) ch.setHex(hr); // no cloth throws back all the light
    const s = m ? -1 : 1;
    for (let i = 0; i < q.n; i++) {
      let x = q.p[i * 3], y = q.p[i * 3 + 1], z = q.p[i * 3 + 2]; const j = o + i, A = q.w[i * 3], B = q.w[i * 3 + 1], w = q.w[i * 3 + 2] / 255, kind = q.c[i * 4 + 3] / 100;
      if (brim) { const r = BONES[HEAD][1], hx = x - r[0], hy = y - r[1], hz = z - r[2], v = smoothstep(-0.012, 0.004, hy / 1.07 - brim[0] - hz / 1.07 * brim[1]); if (v > 0) { const d = Math.hypot(hx, hy - 0.02, hz) || 1, g = Math.min(1, lerp(1, under || (lv > 1 ? 0.076 : 0.084) / d, v)); x = r[0] + hx * g; y = r[1] + 0.02 + (hy - 0.02) * g; z = r[2] + hz * g; } } // hair stays under the hat
      if (inside) { const v = 1 - 0.5 * smoothstep(0.11, 0.15, y); x = -0.09 + (x + 0.09) * v; z *= v; } // socks end inside the trousers
      if (leg) { const v = 1 - 0.38 * smoothstep(0.44, 0.52, y); x = -0.09 + (x + 0.09) * v; z *= v; } // and the thigh inside the shorts
      if (A < HF && A !== HEAD) { let nx = 0, g = 0; for (const [b, t] of [[A, w], [B, 1 - w]]) { const k = TORSO.has(b) ? wide : b === HEAD ? 1 : limb, cx = b < 4 ? 0 : BONES[b][1][0] + (b >= 8 ? (BONES[b][1][1] - y) * 0.75 * Math.sign(BONES[b][1][0]) : 0); nx += t * (cx + (x - cx) * k); g += t * k; } x = nx; z *= g; } // build of the body
      c0.copy(cs); if (kind > 1.5) c0.setRGB(1, 1, 1); else if (kind > 0) c0.lerp(ch, Math.min(1, kind));
      pos[j * 3] = x * s; pos[j * 3 + 1] = y; pos[j * 3 + 2] = z; nor[j * 4] = q.nor[i * 3] * s; nor[j * 4 + 1] = q.nor[i * 3 + 1]; nor[j * 4 + 2] = q.nor[i * 3 + 2];
      const t = (v, u) => Math.min(255, Math.round(255 * Math.sqrt(v * 2) * u / 255)); col[j * 4] = t(c0.r, q.c[i * 4]); col[j * 4 + 1] = t(c0.g, q.c[i * 4 + 1]); col[j * 4 + 2] = t(c0.b, q.c[i * 4 + 2]); col[j * 4 + 3] = 255; bon[j * 4] = m ? OTHER(A) : A; bon[j * 4 + 1] = m ? OTHER(B) : B; bon[j * 4 + 2] = q.w[i * 3 + 2];
    }
    for (let i = 0; i < q.t.length; i += 3) { idx[k++] = o + q.t[i]; idx[k++] = o + q.t[i + (m ? 2 : 1)]; idx[k++] = o + q.t[i + (m ? 1 : 2)]; } o += q.n;
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('color', new THREE.BufferAttribute(col, 4, true)); g.setAttribute('aBone', new THREE.BufferAttribute(bon, 4)); g.setIndex(new THREE.BufferAttribute(idx, 1)); return g;
}

// ---------------------------------------------------------------- shader
const DECL = `
attribute vec4 aBone; // bone, bone, share of the first (0..255)
uniform highp sampler2D uWho; // two texels a person.  iA: row, 1 / seconds, phase, own blend (-1: reacts to the rider)  iB: row of the reaction, 1 / seconds, chance, stands
uniform sampler2D uPose; uniform vec2 uPoseS; uniform float uNow; uniform vec3 uRider; uniform vec4 uCh0; uniform vec4 uCh1; uniform vec2 uOoh; uniform vec3 uHeadO;
void crowdBone(float b, float row, vec3 p, vec3 n, inout vec3 op, inout vec3 on, float w) { float u = b * 3.0 + 0.5, v = row / uPoseS.y; vec4 a = textureLod(uPose, vec2(u / uPoseS.x, v), 0.0), c = textureLod(uPose, vec2((u + 1.0) / uPoseS.x, v), 0.0), d = textureLod(uPose, vec2((u + 2.0) / uPoseS.x, v), 0.0); vec4 q = vec4(p, 1.0); op += w * vec3(dot(a, q), dot(c, q), dot(d, q)); on += w * vec3(dot(a.xyz, n), dot(c.xyz, n), dot(d.xyz, n)); }
float crowdMood(vec4 c, float rnd, vec2 at) { float t = uNow - c.z, r = fract(rnd * 7.31), d = distance(at, c.xy); return smoothstep(0.05 + r * 0.45, 0.3 + r * 0.6, t) * (1.0 - smoothstep(1.7 + r * 1.6, 2.3 + r * 1.7, t)) * step(rnd, abs(c.w) * smoothstep(30.0, 9.0, d) * 1.25); }
void crowd(mat4 im, int who, vec3 p, vec3 n, out vec3 op, out vec3 on) {
  vec4 iA = texelFetch(uWho, ivec2(who * 2, 0), 0), iB = texelFetch(uWho, ivec2(who * 2 + 1, 0), 0); float share = aBone.z / 255.0;
  vec3 at = im[3].xyz; float hw = aBone.x > ${(HEAD - 0.5).toFixed(1)} && aBone.x < ${(HEAD + 0.5).toFixed(1)} ? share : aBone.y > ${(HEAD - 0.5).toFixed(1)} && aBone.y < ${(HEAD + 0.5).toFixed(1)} ? 1.0 - share : 0.0; float own = iA.w, row2 = iB.x, r2 = iB.y;
  if (own < 0.0) { float a = crowdMood(uCh0, iB.z, at.xz), b = crowdMood(uCh1, iB.z, at.xz); own = max(a, b); vec4 c = a > b ? uCh0 : uCh1; if (c.w < 0.0) { if (iB.w > 0.5) { row2 = uOoh.x; r2 = uOoh.y; } else own = 0.0; } }
  if (hw > 0.01) { // turn the head towards the rider
    vec3 to = uRider - at; vec2 l = vec2(dot(im[0].xyz, to), dot(im[2].xyz, to)); float d = length(to.xz), a = atan(l.x, l.y); a = clamp(a, -1.15, 1.15) * smoothstep(2.7, 1.9, abs(a)) * smoothstep(34.0, 16.0, d) * smoothstep(0.6, 1.6, d) * 0.85 * hw; if (iA.w >= 0.0) a *= 0.7;
    float s = sin(a), c = cos(a); vec3 q = p - uHeadO; p = uHeadO + vec3(c * q.x + s * q.z, q.y, c * q.z - s * q.x); n = vec3(c * n.x + s * n.z, n.y, c * n.z - s * n.x); }
  op = vec3(0.0); on = vec3(0.0); float f = iA.x + fract(uNow * iA.y + iA.z) * ${FR.toFixed(1)} + 0.5;
  if (own < 0.999) { crowdBone(aBone.x, f, p, n, op, on, share * (1.0 - own)); if (share < 0.995) crowdBone(aBone.y, f, p, n, op, on, (1.0 - share) * (1.0 - own)); }
  if (own > 0.001) { float g = row2 + fract(uNow * r2 + iA.z * 3.7) * ${FR.toFixed(1)} + 0.5; crowdBone(aBone.x, g, p, n, op, on, share * own); if (share < 0.995) crowdBone(aBone.y, g, p, n, op, on, (1.0 - share) * own); }
}`, CALL = 'crowd(batchingMatrix, int(getIndirectIndex(gl_DrawID)), ';
function patch(m, U, depth) {
  m.onBeforeCompile = (sh) => { Object.assign(sh.uniforms, U); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>' + DECL); if (depth) sh.vertexShader = sh.vertexShader.replace('#include <begin_vertex>', `vec3 transformed, crN; ${CALL}position, vec3(0.0, 1.0, 0.0), transformed, crN);`); else sh.vertexShader = sh.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\n vColor *= vColor;').replace('#include <beginnormal_vertex>', `vec3 crP, objectNormal; ${CALL}position, normal, crP, objectNormal); objectNormal = normalize(objectNormal);`).replace('#include <begin_vertex>', 'vec3 transformed = crP;'); };
  m.customProgramCacheKey = () => (depth ? 'crowdD' : 'crowd'); return m;
}

// ---------------------------------------------------------------- the crowd of one map: one mesh, one draw
export class Crowd {
  /** people: { x, y, z, yaw, seat, kind }, looks: list of looks, walks: [[x0, z0, x1, z1, y], ...] */
  constructor(scene, people, looks, walks, R, Q, time) {
    const T = table(), low = Q === 'low', first = low ? 1 : 0, N = people.length + walks.length; this.lod = low ? [0, 6, 16] : Q === 'mid' ? [4.5, 11, 26] : Q === 'ultra' ? [10, 24, 55] : [7.5, 18, 42]; this.time = time; this.slot = 0; this.R = R;
    this.data = new Float32Array(Math.max(1, N) * 8); this.who = new THREE.DataTexture(this.data, Math.max(1, N) * 2, 1, THREE.RGBAFormat, THREE.FloatType); this.who.needsUpdate = true;
    const U = this.U = { uWho: { value: this.who }, uPose: { value: T.tex }, uPoseS: { value: new THREE.Vector2(W, T.H) }, uNow: time, uRider: { value: V(0, 1, 1e4) }, uCh0: { value: new THREE.Vector4(0, 0, -99, 0) }, uCh1: { value: new THREE.Vector4(0, 0, -99, 0) }, uOoh: { value: new THREE.Vector2(T.row.ooh, 1 / CLIPS.ooh.dur) }, uHeadO: { value: V(...BONES[HEAD][1]) } };
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._p = V(); this._s = V(); this.folk = []; this.walk = []; if (!N) return;
    const geos = looks.map((lk, i) => { const l = []; for (let k = first; k < 4; k++) l.push(dress(lk, k, i % 3 === 0)); return l; }), nv = geos.flat().reduce((s, g) => s + g.attributes.position.count, 0), ni = geos.flat().reduce((s, g) => s + g.index.count, 0);
    const mat = patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, side: THREE.DoubleSide }), U), B = this.mesh = new THREE.BatchedMesh(N, nv, ni, mat); B.customDepthMaterial = patch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }), U, true);
    B.castShadow = !low; B.receiveShadow = true; B.frustumCulled = false; B.sortObjects = false; B.userData.noAO = true; B.userData.own = [this.who]; B.name = 'crowd';
    this.ids = geos.map((l) => { const id = []; l.forEach((g, k) => { const q = B.addGeometry(g); B._geometryInfo[q].boundingSphere = new THREE.Sphere(V(0, 0.95, 0.05), 1.35); id[k + first] = q; g.dispose(); }); for (let k = 0; k < first; k++) id[k] = id[first]; return id; });
    const pick = (l) => l[Math.floor(R() * l.length)], row = (i, a, b) => this.data.set([...a, ...b], i * 8);
    people.forEach((p, i) => { const L = i % looks.length, ph = L % 3 === 0, seat = !!p.seat, c = seat ? pick(['sit', 'sit', 'lean']) : ph ? pick(['phone', 'film']) : pick(['stand', 'stand', 'cross', 'hips']), r = seat ? pick(['sitclap', 'sitclap', 'sitcheer']) : pick(['clap', 'clap', 'cheer', 'fist']), f = (looks[L].tall ?? 1) * (0.95 + R() * 0.09), id = B.addInstance(this.ids[L][3]);
      B.setMatrixAt(id, this._m.compose(V(p.x, p.y, p.z), new THREE.Quaternion().setFromAxisAngle(UPV, p.yaw), V(f, f, f))); row(id, [T.row[c], (0.85 + R() * 0.3) / CLIPS[c].dur, R(), -1], [T.row[r], (0.9 + R() * 0.2) / CLIPS[r].dur, R() * 0.98 + 0.01, seat ? 0 : 1]); this.folk.push({ x: p.x, z: p.z, id, L, on: 3 }); });
    walks.forEach(([x0, z0, x1, z1, y], i) => { const n = Math.hypot(x1 - x0, z1 - z0), k = (i * 3 + 1) % looks.length, L = k % 3 === 0 ? (k + 1) % looks.length : k, id = B.addInstance(this.ids[L][3]); this.walk.push({ x0, z0, x1, z1, y, L: n, s: R() * n, dir: R() < 0.5 ? 1 : -1, yaw: 0, rest: 0, mix: 0, ph: R(), ox: 0, oz: 0, id, ids: this.ids[L], on: 3, v: WALK_V * (0.9 + R() * 0.15), f: (looks[L].tall ?? 1) * (0.95 + R() * 0.08), first: true }); });
    this.who.needsUpdate = true; scene.add(B);
  }
  /** is anybody within r metres? */
  near(x, z, r) { for (const p of this.folk) if (Math.abs(p.x - x) < r && Math.abs(p.z - z) < r) return true; for (const w of this.walk) { const k = clamp(w.s / w.L, 0, 1); if (Math.abs(lerp(w.x0, w.x1, k) - x) < r && Math.abs(lerp(w.z0, w.z1, k) - z) < r) return true; } return false; }
  /** strollers cast no shadow into the map that is baked once */
  still(on) { for (const w of this.walk) this.mesh.setVisibleAt(w.id, !on); }
  /** strength 0..1; negative: hands on heads after a slam. Returns how many people stand close by */
  cheer(x, z, strength) { const c = this.slot++ & 1 ? this.U.uCh1 : this.U.uCh0; c.value.set(x, z, this.time.value, strength); let n = 0; for (const p of this.folk) if (Math.hypot(p.x - x, p.z - z) < 20) n++; return n; }
  level(d, was) { const l = this.lod; return d < l[0] + (was < 1 ? 1 : 0) ? 0 : d < l[1] + (was < 2 ? 1.5 : 0) ? 1 : d < l[2] + (was < 3 ? 3 : 0) ? 2 : 3; }
  update(dt, cam, rider, riding) {
    const U = this.U, B = this.mesh; if (!B) return; U.uRider.value.lerp(this._p.copy(riding ? rider : cam), 1 - Math.exp(-9 * dt)); if (U.uRider.value.distanceToSquared(this._p) > 400) U.uRider.value.copy(this._p);
    for (const p of this.folk) { const k = this.level(Math.hypot(p.x - cam.x, p.z - cam.z), p.on); if (k !== p.on) { p.on = k; B.setGeometryIdAt(p.id, this.ids[p.L][k]); } }
    const T = TABLE, D = this.data; for (const w of this.walk) {
      if (w.rest > 0) { w.rest -= dt; if (w.rest <= 0) w.dir = w.s > w.L / 2 ? -1 : 1; } const go = w.rest <= 0; w.mix += ((go ? 0 : 1) - w.mix) * (1 - Math.exp(-7 * dt)); const v = w.v * (1 - w.mix); w.s += w.dir * v * dt; w.ph += v * dt / (4 * 0.33) / w.f;
      if (go && (w.dir > 0 ? w.s > w.L - 0.4 : w.s < 0.4)) w.rest = 1.5 + this.R() * 4;
      const k = clamp(w.s / w.L, 0, 1), x = lerp(w.x0, w.x1, k), z = lerp(w.z0, w.z1, k), want = Math.atan2((w.x1 - w.x0) * w.dir, (w.z1 - w.z0) * w.dir); let d = want - w.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); w.yaw = w.first ? want : w.yaw + d * (1 - Math.exp(-(go ? 5 : 0) * dt)); w.first = false;
      // steps aside when the rider comes close
      const dx = x + w.ox - rider.x, dz = z + w.oz - rider.z, r = Math.hypot(dx, dz) || 1, push = riding ? clamp((1.7 - r) / 1.7, 0, 1) : 0, kx = push ? dx / r * 1.5 : 0, kz = push ? dz / r * 1.5 : 0, e = 1 - Math.exp(-(push ? 9 : 1.5) * dt); w.ox += (kx - w.ox) * e; w.oz += (kz - w.oz) * e;
      const px = x + w.ox, pz = z + w.oz, on = this.level(Math.hypot(px - cam.x, pz - cam.z), w.on); if (on !== w.on) { w.on = on; B.setGeometryIdAt(w.id, w.ids[on]); }
      B.setMatrixAt(w.id, this._m.compose(this._p.set(px, w.y, pz), this._q.setFromAxisAngle(UPV, w.yaw), this._s.set(w.f, w.f, w.f))); D.set([T.row.walk, 0, w.ph % 1, w.mix, T.row.stand, 1 / CLIPS.stand.dur, 0, 1], w.id * 8);
    }
    if (this.walk.length) this.who.needsUpdate = true;
  }
}
