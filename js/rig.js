// Scooter + rider model with procedural animation (push, whips, barspins, superman, manuals, grinds).
import { applyPattern, calm } from './patterns.js';
import { detail as detailRaw, makeUniforms } from './surface.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as THREE from 'three';
import { shaded } from './gfx.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { clamp, lerp, smoothstep } from './noise.js';
import { buildScooter, AXIS as SAX, AXIS_P as SAXP } from './scooter.js';
import { HOLDS } from './moves.js';
import { buildBike, BAX, BAX_P, BB, CR, WR, PIV } from './bike.js';
import { SHOE, buildGlasses, buildPack } from './gear.js';
import { cap, badge, pressed, CUT, SIT } from './cap.js';
import { bust, cords } from './bust.js';
import { beanie, bucket, label, pressedBy, HATCUT } from './hats.js';
import { buildGoggles, helmet as fullface, lined, skate, visor } from './helmet.js';
import { part, tuck, sock, HANDS, skinMat, eyeMat, tuftMat, hairMat, tone, HAIRS } from './person.js';
import { draped, GEO, getDetail, makeSkeleton, NAMES, REST_ARM, torso } from './body.js';
import { pivots } from './skinning.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const Z = V(0, 0, 1);
const TAU = Math.PI * 2;
const wrap = (a) => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };



const _d = V(), _p = V(), _rq = new THREE.Quaternion();
// ds: how long before full reach the joint starts to ease, so a limb that stretches out or folds again never snaps. What is missing then is stretch (up to 3 %).
export function ik2(A, T, l1, l2, pole, K, out = V(), ds = 0) {
  _d.subVectors(T, A);
  let L = _d.length(), r = 1; const m = l1 + l2 - 0.002;
  _d.multiplyScalar(1 / Math.max(L, 1e-5));
  if (ds && L > m - ds) { const q = m - ds * Math.exp(-(L - m + ds) / ds); r = Math.min(L, m * 1.03) / q; L = q; } else L = Math.min(Math.max(L, 0.05), m);
  const a = (l1 * l1 - l2 * l2 + L * L) / (2 * L);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  _p.copy(pole).addScaledVector(_d, -pole.dot(_d)).normalize();
  K.copy(A).addScaledVector(_d, a * r).addScaledVector(_p, h * r);
  return out.copy(A).addScaledVector(_d, L * r);
}

const texCache = new Map();
function eyeTex() {
  if (texCache.has('eye')) return texCache.get('eye');
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d');
  g.fillStyle = '#cfc4bb'; g.fillRect(0, 0, 512, 256);
  g.save(); g.translate(256, 128); g.scale(1, 1); // sphere u spans 2 pi, v spans pi: equal pixels per angle
  const R = 40, ir = g.createRadialGradient(0, 0, 8, 0, 0, R); ir.addColorStop(0, '#7a4f2a'); ir.addColorStop(0.55, '#5a3a20'); ir.addColorStop(0.9, '#2a1a10'); ir.addColorStop(1, 'rgba(60,40,30,0)');
  g.fillStyle = ir; g.beginPath(); g.arc(0, 0, R, 0, TAU); g.fill();
  for (let i = 0; i < 90; i++) { const a = i / 90 * TAU; g.strokeStyle = i % 3 ? 'rgba(170,120,70,.25)' : 'rgba(20,10,5,.3)'; g.beginPath(); g.moveTo(Math.cos(a) * 15, Math.sin(a) * 15); g.lineTo(Math.cos(a) * 35, Math.sin(a) * 35); g.stroke(); }
  g.fillStyle = '#070505'; g.beginPath(); g.arc(0, 0, 15, 0, TAU); g.fill(); g.restore();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; texCache.set('eye', t); return t;
}
// one mesh per material inside a group: fewer draw calls, same look
function compact(group, keep) {
  const by = new Map();
  for (const m of [...group.children]) { if (!m.isMesh || keep.includes(m)) continue; (by.get(m.material) || by.set(m.material, []).get(m.material)).push(m); }
  for (const [mat, list] of by) {
    if (list.length < 2) continue;
    const ix = list.every((m) => m.geometry.index), g = mergeGeometries(list.map((m) => { m.updateMatrix(); const q = (m.geometry.index && !ix ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrix); for (const k of Object.keys(q.attributes)) if (!['position', 'normal', 'uv'].includes(k)) q.deleteAttribute(k); return q; }));
    if (!g) continue; list.forEach((m) => group.remove(m)); const o = new THREE.Mesh(g, mat); o.castShadow = o.receiveShadow = true; group.add(o);
  }
}
// hem and sleeve ends win against the skin and trousers right below them
function onTop(m, hood) {
  const pc = m.onBeforeCompile, ck = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => { pc?.call(m, s, r); if (!/attribute vec3 aRest/.test(s.vertexShader)) s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aRest;');
    s.vertexShader = s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>\n{ float tw = ${hood ? '1.0 - smoothstep(1.05, 1.17, aRest.y)' : 'max(1.0 - smoothstep(1.05, 1.17, aRest.y), smoothstep(0.24, 0.3, abs(aRest.x)))'}; vec4 tz = projectionMatrix * (mvPosition + vec4(0.0, 0.0, 0.05 * tw, 0.0)); gl_Position.z = tz.z / tz.w * gl_Position.w; }`); };
  m.customProgramCacheKey = () => ck + '|top' + (hood ? 1 : 0);
}
// chest and back print, projected through the resting garment
function printOn(m, text, col, hood, front) {
  const k = `pr${text}|${col}`; if (!texCache.has(k)) { const c = document.createElement('canvas'); c.width = c.height = 1024; const x = c.getContext('2d'), big = text.length <= 3; x.fillStyle = col || '#ffffff'; x.textAlign = 'center'; x.textBaseline = 'middle'; let f = big ? 620 : 300; do { x.font = `900 ${f}px "Barlow Condensed","Arial Narrow",sans-serif`; f *= 0.95; } while (x.measureText(text).width > 960); x.fillText(text, 512, 512); if (!big) x.fillRect(180, 512 + f * 0.6, 664, 12); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; texCache.set(k, t); }
  const pc = m.onBeforeCompile, ck = m.customProgramCacheKey(), y0 = hood ? 1.24 : 1.235;
  m.onBeforeCompile = (s, r) => { pc?.call(m, s, r); s.uniforms.uPr = { value: texCache.get(k) };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + (/attribute vec3 aRest/.test(s.vertexShader) ? '' : 'attribute vec3 aRest; ') + 'varying vec3 vPr;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPr = vec3(position.xy, aRest.z);');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vPr; uniform sampler2D uPr;').replace('#include <roughnessmap_fragment>', `{ vec2 q = vPr.z > 0.0 ? vec2(vPr.x / 0.21 + 0.5, (vPr.y - ${y0.toFixed(3)}) / 0.21 + 0.5) : vec2(0.5 - vPr.x / 0.27, (vPr.y - 1.25) / 0.27 + 0.5); if (q.x > 0.0 && q.x < 1.0 && q.y > 0.0 && q.y < 1.0 && abs(vPr.z) > 0.03) { vec4 pr = texture2D(uPr, q); diffuseColor.rgb = mix(diffuseColor.rgb, pr.rgb / max(pr.a, 0.01), pr.a); } }\n#include <roughnessmap_fragment>`); };
  m.customProgramCacheKey = () => ck + '|pr' + (front ? 1 : 0);
}
let _mir = null;
function mirrorX(g) {
  if (_mir) return _mir;
  const m = g.clone(), p = m.attributes.position, n = m.attributes.normal, ix = m.index.array.slice();
  for (let i = 0; i < p.count; i++) { p.setX(i, -p.getX(i)); n.setX(i, -n.getX(i)); }
  for (let i = 0; i < ix.length; i += 3) { const t = ix[i]; ix[i] = ix[i + 1]; ix[i + 1] = t; }
  m.setIndex(new THREE.BufferAttribute(ix, 1));
  return (_mir = m);
}
const s0 = (s) => { s.blink = 2; s.svx = s.svy = s.svz = s.swx = s.swy = s.swz = 0; s.pv = null; };
// damped spring: organic follow-through without overshooting wildly
function spring(o, k, target, freq, damp, dt) {
  const w = freq * TAU, n = Math.max(1, Math.ceil(dt / 0.008)), h = dt / n;
  for (let i = 0; i < n; i++) { o[k + 'V'] = (o[k + 'V'] || 0) + ((target - o[k]) * w * w - 2 * damp * w * (o[k + 'V'] || 0)) * h; o[k] += o[k + 'V'] * h; }
}
const EP = V(), DOWN = V(0, -1, 0), HAND0 = Object.fromEntries(['F', 'B'].map((n) => [n, new THREE.Quaternion().setFromRotationMatrix(HANDS[n].rest).invert()]));
// limb bone: swing the rest direction onto the posed direction, twist stays with the parent
const _qi = new THREE.Quaternion(), _qs = new THREE.Quaternion(), _dl = V();
export function swing(bone, from, to, rest, parentQ) {
  bone.position.copy(from);
  _dl.subVectors(to, from).normalize().applyQuaternion(_qi.copy(parentQ).invert());
  bone.quaternion.copy(parentQ).multiply(_qs.setFromUnitVectors(rest, _dl));
}
// scratch values of one frame, handed out in order: riding allocates nothing, so nothing has to be cleaned up later
const VP = [], QP = [], _bm = new THREE.Matrix4(), _e = new THREE.Euler(); let vi = 0, qi = 0;
const T = (x = 0, y = 0, z = 0) => { const v = VP[vi] || (VP[vi] = V()); vi++; return v.set(x, y, z); };
const R = () => { const q = QP[qi] || (QP[qi] = new THREE.Quaternion()); qi++; return q.identity(); };
const AA = (ax, an) => R().setFromAxisAngle(ax, an), EU = (x, y, z, o = 'XYZ') => R().setFromEuler(_e.set(x, y, z, o)), MB = (x, y, z, out = R()) => out.setFromRotationMatrix(_bm.makeBasis(x, y, z));
const XX = V(1, 0, 0), YY = V(0, 1, 0), QF = new THREE.Quaternion(), FB = ['F', 'B'], PED = [['F', 1, -1], ['B', -1, 1]];
// critically damped spring towards a moving target: soft start, soft stop, no overshoot, the same at every frame rate
function glideTo(p, v, to, w, dt) {
  const e = Math.exp(-w * dt); let d = p.x - to.x, q = (v.x + w * d) * dt; v.x = (v.x - w * q) * e; p.x = to.x + (d + q) * e;
  d = p.y - to.y; q = (v.y + w * d) * dt; v.y = (v.y - w * q) * e; p.y = to.y + (d + q) * e; d = p.z - to.z; q = (v.z + w * d) * dt; v.z = (v.z - w * q) * e; p.z = to.z + (d + q) * e;
}
// held poses, scooter and bike. q, t: turn and shift of the scooter · p, b, l: hips, bend and side lean of the body · F, B: where a free foot goes
const POSE = [{
  superman: { q: [-0.42, 0, 0], t: [0, 0.08, 0.2], p: [0, 0, 0], b: 0, l: 0, F: [-0.1, 0.95, -1.6], B: [0.1, 1.0, -1.57] },
  nohander: { q: [0.1, 0, 0], t: [0, 0.02, 0.02], p: [0, 0.03, 0.03], b: -0.3, l: 0 },
  onefoot: { q: [-0.1, 0, 0.16], t: [0, 0.03, 0], p: [-0.06, 0.05, 0], b: 0, l: -0.12, B: [0.76, 0.5, 0.18] },
  nofoot: { q: [-0.14, 0, 0], t: [0, 0.04, 0.02], p: [0, 0.12, 0.02], b: -0.06, l: 0, F: [-0.74, 0.5, 0.16], B: [0.74, 0.48, 0.14] },
  xup: { q: [-0.12, 0, 0], t: [0, 0.06, 0.09], p: [0, 0, -0.05], b: 0, l: 0 },
  cancan: { q: [-0.2, 0, -0.12], t: [0, 0.06, 0], p: [0.06, 0.1, 0], b: 0, l: -0.08, B: [-0.56, 0.66, 0.26] },
  grab: { q: [0.46, 0.1, 0], t: [0, 0.22, 0.02], p: [0, -0.02, -0.05], b: 0.42, l: 0.16 },
  table: { q: [-0.3, 0.55, 1.18], t: [0.12, 0.2, 0.05], p: [-0.1, 0.1, 0], b: 0.12, l: 0.24 },
  tuckno: { q: [-0.2, 0, 0], t: [0, 0.1, 0.03], p: [0, 0, -0.1], b: -0.16, l: 0 },
  nothing: { q: [0.12, 0, 0], t: [0, -0.16, 0], p: [0, 0.24, -0.12], b: -0.35, l: 0, F: [-0.4, 0.46, -0.42], B: [0.42, 0.4, -0.5] },
}, {
  superman: { q: [-0.2, 0, 0], t: [0, 0.04, 0.14], p: [0, 0, 0], b: 0, l: 0, F: [-0.12, 1.17, -1.62], B: [0.12, 1.23, -1.58] },
  nohander: { q: [0.06, 0, 0], t: [0, 0.02, 0.02], p: [0, 0.05, 0.05], b: -0.36, l: 0 },
  onefoot: { q: [-0.1, 0, 0.14], t: [0, 0, 0], p: [-0.05, 0.05, 0], b: 0, l: -0.1, B: [0.8, 0.74, 0.14] },
  nofoot: { q: [-0.12, 0, 0], t: [0, 0, 0], p: [0, 0.12, 0], b: -0.1, l: 0, F: [-0.8, 0.76, 0.08], B: [0.8, 0.74, 0.06] },
  xup: { q: [-0.12, 0, 0], t: [0, 0.06, 0.09], p: [0, 0, -0.05], b: 0, l: 0 },
  cancan: { q: [-0.2, 0, -0.1], t: [0, 0.06, 0], p: [0.05, 0.1, 0], b: 0, l: -0.08, B: [-0.6, 1.0, 0.3] },
  grab: { q: [0.1, 0, 0], t: [0, 0.1, 0.03], p: [0, -0.02, -0.05], b: 0.1, l: 0.16 },
  table: { q: [-0.3, 0.55, 1.18], t: [0.1, 0.16, 0.05], p: [-0.1, 0.1, 0], b: 0.12, l: 0.24 },
  tuckno: { q: [-0.2, 0, 0], t: [0, 0.1, 0.02], p: [0, 0, -0.1], b: -0.3, l: 0 },
  nothing: { q: [0.12, 0, 0], t: [0, -0.2, 0], p: [0, 0.24, -0.12], b: -0.35, l: 0, F: [-0.46, 0.68, -0.55], B: [0.48, 0.62, -0.6] },
}];

const HATFIT = [1.0, 1.03, 1.09], FULLFIT = [1.02, 1.03, 1.06, 0, -0.004, 0.002];
const BRIM = { cap: CUT, ...HATCUT, helmet: [-0.03, 0, 0], full: [-0.1, 0, 0] }, SEWN = { cap, beanie, bucket };
const _ca = new THREE.Vector3(), _cb = new THREE.Vector3(), _cd = new THREE.Vector3();
export class Rig {
  constructor() {
    this.root = new THREE.Group();     // follows the player (pos + orientation)
    this.tilt = new THREE.Group();     // manual / grind tilt
    this.root.add(this.tilt);
    this.scoot = new THREE.Group();
    this.tilt.add(this.scoot);
    this.body = new THREE.Group();
    this.tilt.add(this.body);
    this.deckPivot = new THREE.Group(); this.barPivot = new THREE.Group();
    this.swing = new THREE.Group(); this.low = new THREE.Group(); this.crank = new THREE.Group();
    this.scoot.add(this.deckPivot, this.barPivot);
    this.deckI = 0; this.outfitI = 0;
    this.s = { push: 0, pushW: 0, crouch: 0.2, crouchV: 0, off: 0, handsOff: 0, sup: 0, noh: 0, lean: 0, leanV: 0, manual: 0, roll: 0, lift: 0, steer: 0, twist: 0, look: 0, hop: 0, wheelRot: 0, wheelV: 0, brake: 0 };
    this.eff = null; this.U = makeUniforms(); this.fine = true; // fine: close-up surface detail (off on low quality and for the bot)
  }
  /** gives back what this rider holds on the graphics card: shapes, bones, prints. What is kept for later goes up again by itself once somebody wears it */
  free() {
    this.root.traverse((o) => { if (!o.isMesh) return; o.geometry.dispose(); o.skeleton?.dispose(); for (const m of [o.material].flat()) if (m.map?.isCanvasTexture && !m.map.userData.shared) m.map.dispose(); });
    const pr = [...texCache.keys()].filter((k) => k.startsWith('pr')); for (const k of pr) texCache.get(k).dispose(); for (const k of pr.slice(0, -6)) texCache.delete(k);
  }
  build(look = this.look) {
    this.free(); this.look = look; const bk = this.bk = look.mode === 'bike', AXIS_P = this.AP = bk ? BAX_P : SAXP; this.AX = bk ? BAX : SAX;
    this.deckPivot.position.copy(AXIS_P); this.barPivot.position.copy(AXIS_P); for (const g of [this.swing, this.low, this.crank]) while (g.children.length) g.remove(g.children[0]);
    for (const g of [this.deckPivot, this.barPivot, this.body]) while (g.children.length) g.remove(g.children[0]);
    const D = look, O = look, detail = (m, k, o) => (this.fine ? detailRaw(m, k, this.U, o) : m);
    const opt = { q: !this.fine ? 0.5 : getDetail() > 1.1 ? 0.7 : 1, gripDetail: (m) => detail(m, 'grip') }, parts = bk ? buildBike(look.bike, opt) : buildScooter(D, opt), off = AXIS_P.clone().negate();
    if (bk) { // frame, swingarm with the rear wheel, sliding fork legs with the front wheel, turning cranks
      const add = (g, l, o) => { for (const m of l) { m.position.add(o); g.add(m); } }; parts.deck = parts.frame; this.swing.position.copy(PIV).add(off); add(this.swing, parts.swing, PIV.clone().negate()); this.deckPivot.add(this.swing); this.low.position.set(0, 0, 0); add(this.low, parts.low, off); this.barPivot.add(this.low);
      this.crank.position.copy(BB).add(off); add(this.crank, parts.crank, V()); this.pedals = parts.pedals; parts.pedals.forEach((p, i) => { p.position.set(i ? 0.135 : -0.135, 0, i ? -CR : CR); this.crank.add(p); }); this.deckPivot.add(this.crank);
    }
    for (const [grp, list] of [[this.deckPivot, parts.deck], [this.barPivot, parts.bar]]) for (const m of list) { m.position.copy(off); grp.add(m); }
    this.rearWheel = parts.rear; this.rearWheel.position.add(bk ? PIV.clone().negate() : off); (bk ? this.swing : this.deckPivot).add(this.rearWheel);
    this.frontWheel = parts.front; this.frontWheel.position.add(off); (bk ? this.low : this.barPivot).add(this.frontWheel);
    this.barTop = parts.top.clone();
    // ---------------------------------------------------------------- rider: sculpted, skinned to one skeleton
    const sk = makeSkeleton(HANDS); this.sk = sk.map; this.body.add(...sk.bones);
    const skin = skinMat(O.skin, 0.42), limb = skinMat(O.skin, 0.25), shape = tone(O.skin)[1];
    const cloth = (o) => new THREE.MeshPhysicalMaterial({ roughness: 0.95, sheen: 0.25, sheenRoughness: 0.6, sheenColor: new THREE.Color(o.color ?? O.top).lerp(new THREE.Color(0xffffff), 0.12), side: THREE.DoubleSide, ...o });
    const hoodie = O.topStyle === 'hoodie', shorts = !!O.shorts;
    const topM = cloth({ color: O.top }); applyPattern(topM, O.topPat, 'top', hoodie); detail(topM, 'shirt', { hoodie, sim: 1 }); if (O.print) printOn(topM, O.print, O.printColor, hoodie, this.fine); onTop(topM, hoodie);
    const pants = applyPattern(cloth({ color: O.pants }), O.pantsPat, 'legs'); detail(pants, 'pants', { shorts, denim: !!O.denim, sim: 1 });
    const shoe = new THREE.MeshStandardMaterial({ color: O.shoe, roughness: O.shoeMetal ? 0.25 : 0.6, metalness: O.shoeMetal ? 0.85 : 0 }); applyPattern(shoe, O.shoePat); detail(shoe, 'leather');
    const sole = new THREE.MeshStandardMaterial({ color: O.sole, roughness: 0.75 });
    const full = O.head === 'full', helmet = O.head === 'helmet' || full;
    const hatM = helmet ? new THREE.MeshPhysicalMaterial({ color: O.headColor, roughness: O.shiny ? 0.18 : 0.42, clearcoat: 0.8, clearcoatRoughness: 0.2, metalness: O.shiny ? 0.6 : 0 }) : cloth({ color: O.headColor ?? 0xff5a1f });
    applyPattern(hatM, O.headPat, O.head === 'bucket' ? 'hat' : undefined); if (full) lined(hatM, O, FULLFIT); else if (helmet) lined(hatM, O, [...HATFIT, 0, -0.004, 0.002], true); if (SEWN[O.head]) detailRaw(hatM, O.head, this.U, { mark: (O.head === 'cap' ? badge : label)(this.U, O.mark), ...(this.fine ? {} : { flat: 1 }) });
    const skinned = (geo, m, limb) => { if (limb && !geo.attributes.aC) pivots(geo, NAMES); const me = new THREE.SkinnedMesh(geo, m); me.bind(sk.skeleton, new THREE.Matrix4()); me.frustumCulled = false; me.castShadow = me.receiveShadow = true; this.body.add(me); return me; };
    const TB = ['pelvis', 'spine', 'chest', 'upF', 'upB', 'thighF', 'thighB', ...(hoodie ? ['loF', 'loB'] : [])]; skinned(draped(hoodie ? 'hoodie' : 'tee', TB, shorts ? 'shorts' : 'jeans'), topM); skinned(draped(shorts ? 'shorts' : 'jeans', ['pelvis', 'spine', 'thighF', 'thighB', 'shinF', 'shinB']), pants); skinned(bust(shape, hoodie), skin);
    if (!hoodie) { for (const [n, s] of [['armF', -1], ['armB', 1]]) skinned(tuck(n, [s * 0.19, 1.36, 0], [-s * 0.6, 0.8, 0], [-0.165, -0.09, 0.22]), limb, 1); const a = part('armB').attributes, in2 = limb.clone(); let j = 0, d = 9; for (let i = 0; i < a.position.count; i++) { const e = Math.hypot(a.position.getX(i) - 0.25, a.position.getY(i) - 1.28, a.position.getZ(i) - 0.05); if (e < d) { d = e; j = i; } } in2.color.multiplyScalar(0.5); in2.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n\tgl_Position = projectionMatrix * vec4( mvPosition.xyz * ( 1.0 + 0.035 / length( mvPosition.xyz ) ), 1.0 );'); }; in2.customProgramCacheKey = () => 'skinUnder'; skinned(torso(TB, shorts ? 'shorts' : 'jeans', a.uv.getX(j), a.uv.getY(j)), in2, 1).castShadow = false; } // the body itself shows inside a wide sleeve
    if (shorts) { for (const [n, s] of [['legF', -1], ['legB', 1]]) skinned(tuck(n, [s * 0.083, 0, 0.006], [0, 1, 0], [0.482, 0.545, 0.32]), limb, 1); }
    const lace = new THREE.MeshStandardMaterial({ color: new THREE.Color(O.shoe).r + new THREE.Color(O.shoe).g > 1.1 || new THREE.Color(O.sole).g > 0.4 ? 0xf3f1ec : 0x1b1b1e, roughness: 0.9 });
    if (hoodie && this.fine) cords(1.41).forEach((g, i) => { const e = new THREE.Mesh(g, i ? new THREE.MeshStandardMaterial({ color: 0xb9bcc0, metalness: 1, roughness: 0.32 }) : lace); e.castShadow = e.receiveShadow = true; this.sk.chest.add(e); });
    const sockM = cloth({ color: O.sock ?? 0xf2f2f2 });
    skinned(sock('F', !shorts), sockM, 1); skinned(sock('B', !shorts), sockM, 1);
    // rigid parts ride on the bones
    const rigid = (geo, m, parent) => { const me = new THREE.Mesh(geo, m); me.castShadow = me.receiveShadow = true; parent.add(me); return me; };
    const head = this.sk.head;
    head.scale.setScalar(1.07);
    skinned(part('handF'), skin, 1); skinned(part('handB'), skin, 1);
    const face = [skinned(part('head', shape), skin)]; this.face = face;
    rigid(part('eyes', shape), eyeMat(), head).castShadow = false;
    for (const [g, f, c] of [['brows', 'brow.webp', new THREE.Color(O.hair ?? 0x2a1b12).lerp(new THREE.Color(0x120c08), 0.55)], ['lashes', 'lash.webp', 0x0c0806]]) { const m = rigid(part(g, shape), tuftMat(f, c, { alphaTest: 0, transparent: true, depthWrite: false }), head); m.castShadow = false; face.push(m); }
    const hat = O.head && O.head !== 'none', style = HAIRS[O.hairStyle] ?? HAIRS.fade;
    if (!helmet || (style === 'ponytail01')) rigid(O.head === 'cap' ? pressed(part('hair_' + style, shape), style + (shape || '')) : HATCUT[O.head] ? pressedBy(part('hair_' + style, shape), style + (shape || ''), O.head) : part('hair_' + style, shape), hairMat(style, O.hair ?? 0x2a1b12, hat ? BRIM[O.head] ?? BRIM.cap : null), head);
    if (O.head && O.head !== 'none') { const F = full ? FULLFIT : HATFIT, fitH = (m) => { m.scale.set(F[0], F[1], F[2]); m.position.set(0, -0.004, 0.002); if (O.head === 'cap') { m.scale.fromArray(SIT.s); m.position.fromArray(SIT.p); m.rotation.x = SIT.tilt; } else if (SEWN[O.head]) { m.scale.setScalar(1); m.position.set(0, 0, 0); } return m; }; fitH(rigid(full ? fullface() : helmet ? skate() : SEWN[O.head](!this.fine ? 0.6 : getDetail() > 1.1 ? 0.8 : 1.2), hatM, head)); if (full) { fitH(rigid(visor(), hatM, head)); const gg = fitH(buildGoggles(O)); gg.traverse((m) => { if (m.isMesh) m.castShadow = true; }); head.add(gg); } }
    const strap = new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.8 });
    if (helmet && !full) {
      const st = new THREE.Mesh(new THREE.TorusGeometry(0.083, 0.0045, 5, 24, Math.PI), strap); st.scale.set(1, 1.25, 1); st.rotation.z = Math.PI; st.position.set(0, 0.0, 0.012); head.add(st);
      if (O.stripe != null) { const s2 = new THREE.Mesh(new THREE.TorusGeometry(0.121, 0.009, 6, 28, Math.PI * 0.8), new THREE.MeshPhysicalMaterial({ color: O.stripe, roughness: 0.4, clearcoat: 0.6 })); s2.rotation.set(0, Math.PI / 2, 0); s2.rotation.order = 'YXZ'; s2.rotateZ(Math.PI * 0.1); s2.position.set(0, 0.026, -0.012); s2.scale.set(1.03, 0.985, 1); head.add(s2); }
    }
    s0(this.s);
    if (O.glass !== null && !full) { const gl = buildGlasses(O); gl.position.set(0, 0.0035, 0.1035); gl.scale.set(1.02, 1, 0.98); gl.traverse((m) => { if (m.isMesh) m.castShadow = true; }); head.add(gl); }
    if (O.pack) { const pm = applyPattern(cloth({ color: O.pack }), O.packPat); detail(pm, 'canvas'); const pk = buildPack(O, pm, cloth({ color: O.packTrim }), false); pk.position.set(0, -0.185, -0.135); this.sk.chest.add(pk);
      for (const sx of [-1, 1]) { const c = new THREE.CatmullRomCurve3([V(sx * 0.07, 0.0, -0.14), V(sx * 0.098, 0.055, -0.06), V(sx * 0.108, 0.04, 0.05), V(sx * 0.112, -0.06, 0.128), V(sx * 0.13, -0.19, 0.1), V(sx * 0.15, -0.27, 0.0), V(sx * 0.12, -0.3, -0.13)]), g = new THREE.TubeGeometry(c, 40, 0.012, 8); const e = rigid(g, cloth({ color: O.packTrim }), this.sk.chest); e.scale.set(1, 1, 1); } }
    this.feet = {};
    for (const n of ['F', 'B']) {
      const fg = new THREE.Group(); const sh = !this.fine ? 0.0066 : getDetail() > 1.1 ? 0.0055 : 0.0042; rigid(SHOE.upper(!!O.high, sh), shoe, fg); rigid(SHOE.sole(sh), sole, fg); if (this.fine) rigid(SHOE.lace(!!O.high), lace, fg);
      this.body.add(fg); this.feet[n] = fg;
    }
    compact(head, []);
    if (this.layer) this.root.traverse((o) => o.layers.set(this.layer)); shaded(this.root);
    this.root.traverse((o) => { if (o.isMesh) for (const m of [o.material].flat()) if (!m.defines?.NO_BLOB) { (m.defines ||= {}).NO_BLOB = 1; m.needsUpdate = true; } }); // the rider does not darken itself
    this.root.traverse((o) => { if (o.isMesh) for (const m of [o.material].flat()) if (m.color && !m.isMeshBasicMaterial && !(m.metalness > 0.5) && !m.userData.real) { calm(m.color); m.userData.real = true; } });
  }
  /** soft shadow on the ground right below: front wheel, rear wheel and rider are balls in world space, the second entry lifts the line between the wheels */
  contact(b) {
    if (!this.sk) return; const bk = this.bk, d = _cd.set(0, bk ? -0.27 : -0.008, 0).applyQuaternion(this.root.quaternion), r = bk ? 0.062 : 0.045;
    this.frontWheel.getWorldPosition(_ca).add(d); this.rearWheel.getWorldPosition(_cb).add(d); b[0].set(_ca.x, _ca.y, _ca.z, r); b[2].set(_cb.x, _cb.y, _cb.z, r);
    _ca.set(0, bk ? 0.2 : 0.026, 0).applyQuaternion(this.root.quaternion); b[1].set(_ca.x, _ca.y, _ca.z, bk ? 0.055 : 0.042); // from the wheels up to the line the shade under the deck comes from
    this.sk.pelvis.getWorldPosition(_cb); b[3].set(_cb.x, _cb.y, _cb.z, 0.3);
  }

  // ---------------------------------------------------------------- per-frame pose
  update(pl, dt, view) {
    if (!this.sk) return; vi = qi = 0;
    const s = this.s, a = pl.air, state = pl.state, AXIS = this.AX, AP = this.AP, bk = this.bk, top = this.barTop, B = this.sk;
    const k = (r) => 1 - Math.exp(-r * dt), ease = (n, to, up, down = up) => (s[n] = lerp(s[n] || 0, to, k(to > (s[n] || 0) ? up : down)));
    const soft = (n, to, w, o = s) => { const e = Math.exp(-w * dt), u = n + 'V', d = (o[n] || 0) - to, q = ((o[u] || 0) + w * d) * dt; o[u] = ((o[u] || 0) - w * q) * e; o[n] = to + (d + q) * e; if (!to && Math.abs(o[n]) < 1e-3 && Math.abs(o[u]) < 0.02) o[n] = o[u] = 0; return o[n]; }; // soft start, soft stop
    const ground = state === 'ground', G = state === 'grind' ? pl.grind : null, M = pl.manual, speed = pl.vel.length(); s.t = ((s.t || 0) + dt) % 1000;
    const iq = R().copy(this.root.quaternion).invert(), vl = T().copy(pl.vel).applyQuaternion(iq), gu = T(0, 1, 0).applyQuaternion(iq); // travel and gravity as the rider feels them

    // ---- turns: th = how far it has come, ro = how far it still has to go until it is caught (9 = keeps going)
    const Q = this.turns ||= { whip: { v: 0, r: 0, th: 0, ro: 0 }, bar: { v: 0, r: 0, th: 0, ro: 0 }, full: { v: 0, r: 0, th: 0, ro: 0 }, sflip: { v: 0, r: 0, th: 0, ro: 0 } };
    for (const n in Q) { const q = Q[n], to = a ? a[n + 'To'] : 0; q.v = a ? a[n] || 0 : 0; q.r = a ? a[n + 'Rate'] || 0 : 0; q.th = Math.abs(q.v); q.ro = !a ? 0 : to === null ? 9 : Math.abs((to ?? Math.ceil(q.th / TAU - 0.06) * TAU * (Math.sign(q.v) || 1)) - q.v); }
    const part = (q, a0, a1, b0, b1) => Math.min(smoothstep(a0, a1, q.th), smoothstep(b0, b1, q.ro));
    const { whip, bar, full, sflip } = Q, W = whip.v + full.v, dirW = Math.sign(whip.r + full.r || W) || 1;
    // the front foot leaves last and catches first, the back foot stomps the tail
    const oF = clamp(soft('oF', Math.max(part(whip, 0.06, 0.62, 0.4, 1.5), part(full, 0.06, 0.6, 0.4, 1.5), part(sflip, 0.05, 0.6, 0.4, 1.6)), 48), 0, 1), oB = clamp(soft('oB', Math.max(part(whip, 0.04, 0.5, 0.12, 1.1), part(full, 0.04, 0.5, 0.12, 1.1), part(sflip, 0.05, 0.6, 0.2, 1.4)), 48), 0, 1), O = { F: oF, B: oB };
    const fuw = clamp(soft('fuw', part(full, 0.02, 0.5, 0.15, 1.1), 48), 0, 1), flw = clamp(soft('flw', part(sflip, 0.02, 0.6, 0.2, 1.5), 48), 0, 1), hOff = clamp(soft('hOff', Math.max(part(bar, 0.3, 1, 0.4, 1.5), part(full, 0.1, 0.6, 0.6, 1.6), part(sflip, 0.1, 0.6, 0.6, 1.7)), 52), 0, 1);
    s.off = Math.max(oF, oB); s.handsOff = hOff;
    const tw = clamp(soft('tw', Math.max(part(whip, 0, 1.3, 0.1, 1.9), part(full, 0, 1.3, 0.1, 1.9) * 0.7) * lerp(0.62, 1, clamp(Math.abs(whip.r + full.r) / 11, 0, 1)), 34), 0, 1);
    const kickW = whip.th < TAU ? smoothstep(0.1, 0.75, whip.th) * (1 - smoothstep(1.7, 3.0, whip.th)) * (whip.th > 0.001 ? 1 : 0) : 0;
    const kw = ease('kw', Math.max(kickW, whip.ro > 8 && whip.th > TAU ? 0.35 * Math.max(0, Math.sin(whip.v * dirW - 0.2)) : 0), 40, 14);
    const po = s.po ||= {}, big = (h) => h === 'superman' || h === 'nothing' || h === 'table'; for (const h of HOLDS) { const w = !a ? 0 : (a.want ?? a.pose)[h] || 0; if (w || po[h]) soft(h, w, h === 'superman' ? 13 : big(h) ? 14.5 : 18, po); } // held exactly as long as the key
    const hp = (h) => clamp(po[h] || 0, 0, 1); s.sup = hp('superman'); s.noh = hp('nohander');
    const flipR = a ? Math.max(Math.abs(a.flipRate || 0), a.corkRate || 0) : 0, fk = ease('flipW', a ? clamp(flipR / 6.5, 0, 1) * (Math.abs(a.flip) > 0.15 || a.cork > 0.15 ? 1 : 0) : 0, 7, 6);

    // ---- body tension: stretch at the pop, pull the knees up, reach for the landing, let the knees take it
    const bw = pl.fakie || pl.rev ? -1 : 1, ph = ground && pl.pushPhase > 0 && pl.n.y > 0.955 ? (bw < 0 ? 1 - pl.pushPhase : pl.pushPhase) : 0, // bw: rolling backwards everything turns round: the stride, the lean, the front wheel
       still = ground && speed < 0.45 && !ph && !M && !(pl.charge > 0);
    const idle = ease('idle', still ? 1 : 0, 3.6, 9);
    let cr, cf = 2.6, cd = 0.8;
    if (a) {
      if (a.t < 0.1 && !a.vert && !(a.tland < 0.16)) { cr = -0.34; cf = 5.2; cd = 0.9; } else if (a.tland < 0.2) { cr = 0.06; cf = 3.4; cd = 0.95; } else { cr = lerp(bk ? 0.34 : 0.36, 1, fk); cf = 2.7; cd = 0.92; } // a plain jump: legs loose, not pulled up to the chest. Only a flip makes him small
      if (tw > 0.01) cr = lerp(cr, bk ? 0.35 : 0.22, tw);
    } else if (G) cr = 0.44; else if (M) cr = 0.26; else if (pl.charge > 0) cr = lerp(bk ? -0.24 : -0.2, bk ? -0.06 : -0.02, pl.charge); // no squatting down before a jump: he stays tall, the knees only give a little
    else cr = lerp(bk ? -0.34 : -0.26, bk ? -0.3 : -0.04, ph ? 1 : 0) + (pl.brake || 0) * 0.12 + (ground ? (1 - pl.n.y) * 0.3 + clamp((s.lp?.y || 0) / 9.8, -0.5, 1.6) * 0.17 : 0) + (bk ? clamp((speed - 9) / 9, 0, 1) * 0.06 : 0); // riding: he stands tall on loose knees, however long the ride. Only what presses on him bends them: a transition, the brake, a landing
    if (idle) cr = lerp(cr, 0.02, idle);
    // the longer the fall, the deeper the knees go, then straight back up
    if (a) { s.fell = a.t; s.ld = 0; } else if (s.fell) { if (ground && s.fell > 0.18) { s.ld = clamp(s.fell * 0.75, 0.2, 1.05); s.crouchV = (s.crouchV || 0) + s.ld * (bk ? 5 : 6); } s.fell = 0; }
    if (s.ld > 0) { cr = Math.min(1.06, cr + s.ld * (bk ? 0.5 : 0.52)); s.ld = Math.max(0, s.ld - dt * 3.4); }
    spring(s, 'crouch', cr, cf, cd, dt); const c = clamp(s.crouch, bk ? -0.38 : -0.34, 1.2);
    const tall = clamp(soft('tall', ground || G ? 1 : 0, 13), 0, 1) * clamp(-c / (bk ? 0.34 : 0.26), 0, 1); // 1 = the relaxed way of standing while he rolls
    // ---- where the rider looks: along the way ahead, in a spin over the shoulder until the landing comes into view
    const steerT = ground ? (pl.steerV ?? 0) * bw : a ? clamp(a.spinRate / 9, -1, 1) : 0; ease('steer', steerT, 9);
    let ta = speed > 1.2 ? Math.atan2(vl.x, vl.z) : 0; if (Math.abs(ta) > 2.5) ta = Math.abs(ta) * (s.lk < 0 ? -1 : 1); if (fk > 0.2 || Math.hypot(vl.x, vl.z) < 1) ta = 0;
    const lk = a ? (Math.abs(ta) < 1.7 ? ta * 0.85 : (Math.sign(steerT) || Math.sign(ta)) * 1.2) : clamp(ta, -1.25, 1.25) + steerT * 0.5;
    const lk0 = view?.look ?? 0; s.lk = lk; s.look = lerp(s.look, lk + idle * (lk0 + (1 - (view?.eye ?? 0)) * (Math.sin(s.t * 0.43) * 0.28 + Math.sin(s.t * 0.19 + 1) * 0.3)), k(a ? 11 : lerp(8, 3.4, idle)));
    ease('twist', steerT * (a ? 0.5 : 0.3) + (a ? 0 : clamp(ta, -1.3, 1.3) * 0.38) + lk0 * 0.3 * idle, idle > 0.5 ? 3 : 7); spring(s, 'lean', ground ? pl.lean * bw : 0, 1.9, 0.85, dt); ease('brake', ground ? (pl.brake || 0) * (1 - idle) : 0, 9);
    const gw = ease('gw', ground || G ? 1 : a && !fk && !a.vert ? clamp(1 - a.tland / 0.4, 0, 1) : 0, 9), gt = Math.atan2(gu.z, Math.max(gu.y, 0.2)), gp = gt * gw, gs = gu.x * gw; // slope: the body stays closer to upright than the board
    // a relaxed tweak in plain airs: the tail comes round a little and back again before the landing
    if (a && a.t < 0.03) s.twk = -(s.twk || 1); const tweak = ease('tweak', a && !a.vert && a.t > 0.12 && a.tland > 0.24 && !s.off && !hOff && !fk && Math.abs(a.spinRate || 0) < 2 ? 1 - Math.max(0, ...HOLDS.map(hp)) : 0, 5, 9) * (s.twk || 1);

    // ---- deck and bars follow the physics in the air and ease into place after landing
    if (a) { s.whipV = W; s.barV = bar.v + full.v; s.flipV = sflip.v; } else for (const n of ['flipV', 'whipV', 'barV']) s[n] = lerp(s[n] || 0, Math.round((s[n] || 0) / TAU) * TAU, k(18));
    // the front wheel turns into the curve, less the faster you go; in a whip the bars stay where they are
    const bars = s.barV + hp('xup') * 2.75 - hp('table') * 0.9 + (ground ? s.steer * lerp(0.45, 0.1, clamp(speed / 7, 0, 1)) : 0) - tweak * 0.12 + idle * 0.16;
    this.deckPivot.quaternion.setFromAxisAngle(AXIS, s.whipV); this.barPivot.quaternion.setFromAxisAngle(AXIS, bars);
    // only the tail goes round: the hands hold the bars still and upright, the deck passes level under the feet
    const tx = -Math.sin(s.whipV), tz = -Math.cos(s.whipV);
    const sq = R(); if (tw > 0.001) sq.slerp(R().setFromUnitVectors(AXIS, YY), tw); const Pv = T(0, top.y - (bk ? 0.04 : 0.1), top.z);
    // held poses, flips of the scooter: Rq turns about Rp, then Rt shifts
    const Rq = R(), Re = R(), Rp = T(0, bk ? 0.62 : 0.42, bk ? 0.02 : 0.03), Rt = T(), Pp = T(), near = a ? clamp((a.tland - 0.04) / 0.3, 0, 1) : 0; let pb = 0, pl0 = 0, moved = false;
    { let ex = 0, ey = 0, ez = 0; const L = POSE[bk ? 1 : 0]; for (const h in L) { const w = hp(h); if (!w) continue; const q = L[h]; moved = true; ex += q.q[0] * w; ey += q.q[1] * w; ez += q.q[2] * w; Rt.x += q.t[0] * w; Rt.y += q.t[1] * w * (h === 'nothing' ? near : 1); Rt.z += q.t[2] * w; Pp.x += q.p[0] * w; Pp.y += q.p[1] * w; Pp.z += q.p[2] * w; pb += q.b * w; pl0 += q.l * w; }
      if (tweak) { moved = true; ey += tweak * (bk ? 0.2 : 0.16); ez -= tweak * (bk ? 0.24 : 0.12); ex -= Math.abs(tweak) * 0.06; }
      if (bk && (s.pedW || 0) > 0.01) { moved = true; const q = Math.sin(s.cr) * 0.055 * s.pedW; ez += q; Rt.x -= Math.sin(q) * Rp.y; } // out of the saddle the bike rocks under him
      if (hOff && !fuw && !flw) { moved = true; ex += hOff * (bk ? 0.05 : 0.12); Rt.z += hOff * 0.03; } // room for the bars
      if (moved || flw || s.flipV) { moved = true; Rq.setFromEuler(_e.set(ex, ey, ez, 'YXZ')); Re.copy(Rq); if (flw || Math.abs(wrap(s.flipV)) > 1e-3) Rq.multiply(AA(XX, s.flipV)); if (flw) { Rt.y -= flw * near * ((bk ? 0.2 : 0.1) + 0.05 * (1 - Math.cos(s.flipV))); Rt.z += flw * 0.16; } } }
    const RT = (v) => { if (tw > 0.001) v.sub(Pv).applyQuaternion(sq).add(Pv); return moved ? v.sub(Rp).applyQuaternion(Rq).add(Rp).add(Rt) : v; }; // point on the scooter -> where it is now
    const RQ = (w) => (w > 0.001 && s.flipV ? R().copy(Re).multiply(AA(XX, s.flipV - wrap(s.flipV) * w)) : Rq), RW = (v, w) => { if (tw > 0.001) v.sub(Pv).applyQuaternion(sq).add(Pv); return moved ? v.sub(Rp).applyQuaternion(RQ(w)).add(Rp).add(Rt) : v; };
    const SQ = R().copy(Rq).multiply(sq); this.scootQ = (this.scootQ || new THREE.Quaternion()).copy(SQ);
    if (!this.freeScoot) { this.scoot.quaternion.copy(SQ); this.scoot.position.copy(RT(T(0, 0, 0))); }
    // wheels keep spinning in the air
    s.wheelSp = ground ? (pl.fakie ? -1 : 1) * speed / (bk ? WR : 0.057) : lerp(s.wheelSp || 0, 0, k(G ? 6 : 0.5));
    s.wheelRot = (s.wheelRot + s.wheelSp * dt) % (TAU * 100); this.rearWheel.rotation.x = s.wheelRot; this.frontWheel.rotation.x = s.wheelRot;
    // ---- the whole rider with the scooter: manual, grind stance, nose up on the way up, carving
    let pitch = M ? (M.nose ? -1 : 1) * 0.24 + M.bal * 0.1 : 0, roll = 0, lift = 0;
    if (G) { const st = G.style, sd = G.side; if (st === 'Feeble') { roll = 0.36 * sd; pitch = 0.12; } else if (st === 'Smith') { roll = -0.36 * sd; pitch = -0.1; } else if (st === 'Icepick') pitch = 0.7; lift = -0.065; roll += G.bal * 0.18; }
    if (a && !a.vert && !a.kick) pitch += clamp(pl.vel.y * 0.085, -0.1, 0.24) * (1 - s.off) * clamp(a.tland / 0.25, 0, 1);
    if (ground) roll -= s.lean * (bk ? 0.1 : 0.11) - (bk ? 0.1 : 0.075) * idle * -1;
    soft('manual', pitch, 17); soft('roll', roll, 18); ease('lift', lift, 16);
    const tq = EU(-s.manual, 0, s.roll), pv = T(0, bk ? WR : 0, bk ? (s.manual >= 0 ? -0.62 : 0.63) : s.manual >= 0 ? -0.255 : 0.3); this.tilt.quaternion.copy(tq);
    if (bk) { // suspension: compressed by landings, pumping and charging, fully out in the air
      const hit = state !== 'crash' && ground && s.pState === 'air' ? clamp((s.fallV || 0) / 7, 0.15, 1) : 0; if (hit) s.susV = (s.susV || 0) + hit * 7; s.pState = state; s.fallV = a ? Math.max(0, -pl.vel.y + 1.2) : 0; s.sus ??= 0.25; s.susR ??= 0.25;
      const st = a ? 0 : 0.24 + (pl.charge || 0) * 0.1 + clamp((pl.gload || 1) - 1, -0.6, 2) * 0.22, bob = ground ? Math.sin((s.wheelRot || 0) * 2.7) * 0.02 * clamp(speed / 8, 0, 1) + (pl.rough || 0) : 0; spring(s, 'sus', st + bob, a ? 4 : 3.4, 0.62, dt); s.sus = clamp(s.sus, 0, 1); s.susR = lerp(s.susR, s.sus, k(18));
      const dy = s.sus * 0.13; this.low.position.copy(AXIS).multiplyScalar(dy / 0.891); this.swing.rotation.x = s.susR * 0.13 / 0.5; s.lift2 = -(s.sus + s.susR) * 0.065;
      if (pl.crank !== undefined && Math.abs((s.crk ?? pl.crank) - pl.crank) < 3) s.crv = lerp(s.crv || 0, (pl.crank - (s.crk ?? pl.crank)) / Math.max(dt, 1e-3), k(12)); s.crk = pl.crank ?? 0; const lev = Math.round((s.cr ?? 0) / Math.PI) * Math.PI; s.crv ||= 0; s.cr = (s.cr ?? 0) + s.crv * dt; if (Math.abs(s.crv) < 1.2) s.cr = lerp(s.cr, lev, k(7)); this.crank.rotation.x = s.cr; for (const p of this.pedals) p.rotation.x = -s.cr;
    }
    this.tilt.position.set(0, s.lift + (bk ? s.lift2 : 0), 0).add(pv).sub(T().copy(pv).applyQuaternion(tq));

    // ---------------------------------------------------------------- hips and chest (scooter-local)
    const deckY = 0.104, lean = s.lean, man = clamp(s.manual, -0.4, 0.4);
    soft('pushW', ph > 0 ? 1 : 0, ph > 0 ? 24 : a ? 44 : 20); if (ph > 0) s.push = ph;
    const pw = clamp(s.pushW, 0, 1), pc = Math.sin(s.push * TAU - 0.9) * pw, ped = s.pedW = bk ? clamp(Math.abs(s.crv || 0) / 6, 0, 1) * (ground ? 1 : 0) : 0, br = Math.sin(s.t * 1.7), bal = G ? G.bal : 0; // pc rocks with the push
    const roll1 = tall * (1 - pw) * (1 - ped) * clamp(speed / 3, 0, 1), sway = Math.sin(s.t * 0.83) * 0.6 + Math.sin(s.t * 0.37 + 1.3) * 0.4; // rolling: he breathes and shifts his weight a little
    const P = bk ? T(lean * 0.02 + Math.sin(s.cr || 0) * 0.034 * ped + sway * 0.012 * roll1, 1.09 - c * 0.3 + 0.058 * tall - 0.1 * ped + Math.cos(s.cr * 2 || 0) * 0.008 * ped + br * 0.003 * roll1, -0.27 - c * 0.13 + 0.026 * tall + 0.085 * ped + man * -0.3 - s.brake * 0.1) : T(lean * 0.02 - 0.03 * pw + sway * 0.012 * roll1, 0.955 - c * 0.31 - 0.014 * pc * pw + br * 0.003 * roll1, -0.165 - c * 0.22 + man * -0.42 - s.brake * 0.08 + 0.085 * pw);
    let bend = bk ? 0.78 + c * 0.42 - 0.01 * tall - man * 0.6 - s.brake * 0.1 - 0.06 * ped : 0.33 + c * 0.6 + 0.1 * tall + (0.09 + 0.05 * pc) * pw - man * 0.75 - s.brake * 0.14, side = lean * 0.05 + s.steer * 0.04 + sway * 0.016 * roll1;
    bend += br * 0.008 * roll1;
    bend += gp * (bk && gp < 0 ? 0.52 : 0.42) + pb; P.z += gu.z * gw * (bk ? 0.1 : 0.15); side += gs * 0.5 + pl0; P.x += gs * 0.1;
    if (G) { bend -= bk ? 0.1 : 0.16; P.x -= bal * 0.1; side += bal * 0.3; P.z += 0.04; } // hips under the head, the arms do the rest
    if (idle) { P.lerp(bk ? T(0.09, 0.965, -0.1) : T(0.085, 0.965, -0.165), idle); P.y += br * 0.004 * idle; bend = lerp(bend, (bk ? 0.34 : 0.13) + br * 0.012, idle); side += (bk ? -0.02 : 0.02) * idle; }
    if (tw > 0.001) { // whip: tall and calm over the bars, the weight only just answers the flying tail
      P.lerp(bk ? T(0, 1.2, -0.2) : T(0, 0.985, -0.13), tw); P.x -= tx * 0.014 * tw; P.z -= tz * 0.01 * tw; bend = lerp(bend, bk ? 0.62 : 0.4, tw) - tz * 0.02 * tw; side -= tx * 0.025 * tw; }
    if (bk) { // letting it roll slowly for a while he sits down, for everything else he stands
      s.easy = ground && !M && !still && ped < 0.15 && pl.n.y > 0.975 && !(pl.charge > 0) && !(pl.brake > 0.2) && speed < 6.5 && Math.abs(s.lean) < 0.4 ? (s.easy || 0) + dt : 0; const sit = soft('sit', s.easy > 3 ? 1 - idle : 0, 3.4);
      if (sit > 0.001) { P.lerp(T(lean * 0.03, 0.952, -0.285), sit); bend = lerp(bend, 0.5, sit); }
    }
    if (hOff) { bend -= hOff * (bk ? 0.18 : 0.12) * (1 - tw); P.z -= hOff * 0.05 * (1 - tw); }
    if (flw) { P.y += flw * 0.3; P.z -= flw * 0.1; bend -= flw * 0.1; }
    P.add(Pp); if (fk) { const back = clamp(flipR / 7, -1, 1); bend += fk * (back > 0 ? -0.1 : 0.16); P.z += fk * 0.05; } // tucked for the flip
    P.lerp(bk ? T(0, 1.26, -0.66) : T(0, 1.03, -0.66), s.sup);
    const lie = ease('lie', state === 'crash' ? 1 : 0, 9, 7); if (lie) { P.lerp(T(0, 0.97, 0), lie); bend = lerp(bend, 0, lie); side = lerp(side, 0.07, lie); } // down: flat out on the ground
    // arms can only fold so far: when the chest would come down onto the bars, the hips go back and the back straightens instead
    { const hold = (1 - Math.max(hOff, clamp(s.noh + hp('nothing') + hp('tuckno'), 0, 1), lie)) * (1 - s.sup), a1 = Math.atan2(0.55 * Math.sin(bend), 0.45 + 0.55 * Math.cos(bend)), a2 = Math.atan2(1.18 * Math.sin(bend), 1.18 * Math.cos(bend) - 0.18), a3 = (a1 + a2) / 2, g = RT(T(0, top.y, top.z));
      const ry = P.y + 0.11 * Math.cos(a1) + 0.15 * Math.cos(a3) + 0.155 * Math.cos(a2) - 0.012 * Math.sin(a2) - g.y, rz = P.z + 0.11 * Math.sin(a1) + 0.15 * Math.sin(a3) + 0.155 * Math.sin(a2) + 0.012 * Math.cos(a2) - g.z, R2 = bk ? 0.1 : 0.127, u = ry * 0.42 - rz * 0.907, d = R2 - ry * ry - rz * rz;
      if (d > 0 && hold > 0.01) { const m = (Math.sqrt(u * u + d) - u) * hold; P.y += m * 0.1; P.z -= m * 0.55; bend -= m * 0.95; }
      const l = Math.hypot(ry, rz), far = (l - (bk ? 0.612 : 0.622)) * hold * (1 - tw); if (far > 0 && !a) { P.y -= ry / l * far; P.z -= rz / l * far; } } // and they only reach so far: the hips come along
    const D = T(side, Math.cos(bend), Math.sin(bend)).lerp(T(0, 0.2, 1), s.sup).normalize();
    // hips twist against the shoulders: into the kick, back for the catch
    const hipT = s.twist * -0.25 + dirW * kw * -0.1 - tweak * 0.1 + pw * 0.1 * Math.cos(s.push * TAU), chT = s.twist + dirW * kw * 0.04 + tweak * 0.12 - pw * 0.08 * Math.cos(s.push * TAU) - hp('table') * (bk ? 0.55 : 0.3); // the shoulders turn with the bars of a tabletop
    const e = this.eff ||= { P: P.clone(), Pv: V(), D: D.clone(), Dv: V(), F: { p: V(), v: V(), on: 0 }, B: { p: V(), v: V(), on: 0 }, hF: { p: null, v: V() }, hB: { p: null, v: V() }, yF: 0, yB: 0, pF: 0, pB: 0, tH: 0, tC: 0 };
    glideTo(e.P, e.Pv, P, 42, dt); glideTo(e.D, e.Dv, D, 34, dt); e.tH = lerp(e.tH, hipT, k(18)); e.tC = lerp(e.tC, chT, k(16));
    const pel = e.P, dir = T().copy(e.D).normalize();
    const orient = (u, t) => { u.normalize(); const f = T(Math.sin(t), 0, Math.cos(t)); f.addScaledVector(u, -f.dot(u)).normalize(); return MB(T().crossVectors(u, f), u, f); };
    const hipU = T(0, 1, 0).lerp(dir, 0.55).normalize(), roll2 = soft('tuck', s.fold || 0, 22); s.fold = 0; // knees at the chest: the pelvis rolls back and the back gets round, hips alone do not fold that far
    const qP = orient(T().copy(hipU).applyAxisAngle(XX, -roll2), e.tH), qC = orient(T(0, 1, 0).lerp(dir, 1.18), e.tC), qS = R().copy(qP).slerp(qC, 0.5);
    const upC = T(0, 1, 0).applyQuaternion(qC), spineP = T(0, 0.11, 0).applyQuaternion(qP).add(pel), chest = T(0, 0.15, 0).applyQuaternion(qS).add(spineP).addScaledVector(upC, 0.2);
    B.pelvis.position.copy(pel); B.pelvis.quaternion.copy(qP); B.spine.position.copy(spineP); B.spine.quaternion.copy(qS); B.chest.position.copy(chest); B.chest.quaternion.copy(qC);

    // ---------------------------------------------------------------- feet: glued to the deck (or the pedals), or free
    const flat = { F: T(-0.018, deckY, 0.055), B: T(0.016, deckY, -0.185) }, yaw = { F: -0.16, B: 0.42 }, ptch = { F: 0, B: 0 }, loose = { F: 0, B: 0 }, free = { F: T(), B: T() };
    if (bk) for (const [n, sg, sx] of PED) { const cy = Math.sin(s.cr || 0), cz = Math.cos(s.cr || 0); flat[n].set(sx * 0.142, BB.y - sg * cy * CR + 0.009, BB.z + sg * cz * CR - 0.045); yaw[n] = sx * 0.09; ptch[n] = (n === 'F' ? -0.12 : 0.16) + 0.12 * ped * -sg * cz; }
    else { ptch.B += s.brake * -0.18; flat.B.z -= s.brake * 0.045; flat.B.y += s.brake * 0.03; } // heel on the fender
    const wy = wrap(s.whipV), LP = POSE[bk ? 1 : 0], rest = { F: T(), B: T() }, hang = { F: 0, B: 0 };
    for (const n of FB) { let w = O[n], u = w; for (const h in LP) if (LP[h][n]) { w = Math.max(w, smoothstep(0, 0.22, hp(h))); u = Math.max(u, smoothstep(0, 0.5, hp(h))); } hang[n] = Math.max(u, smoothstep(0, 0.4, lie)); loose[n] = Math.max(w, smoothstep(0, 0.4, lie)); const f = flat[n]; rest[n].copy(f); if (Math.abs(wy) > 1e-3) f.sub(AP).applyAxisAngle(AXIS, wy * (1 - w)).add(AP); RW(f, w); RW(rest[n], 1); }
    if (!bk && pw > 0.001) { // push: reach forward, plant, sweep back, toe off, swing through (a closed loop, so strides flow into each other)
      const t = s.push, go = soft('goW', pl.pushing ? 1 : 0, 22), plant = smoothstep(0.04, 0.2, t) * (1 - smoothstep(0.6, 0.78, t)), sw = (t < 0.16 ? t + 1 : t) - 0.64, home = 1 - smoothstep(0.62, 1, t);
      // the next stride follows: straight through to the front. The last one: back onto the deck
      const on = t < 0.64 ? 1 : go, kz = t >= 0.16 && t < 0.64 ? lerp(0.2, -0.66, (1 - Math.cos((t - 0.16) / 0.48 * Math.PI)) / 2) : lerp(lerp(-0.66, flat.B.z, 1 - home), lerp(-0.66, 0.2, (1 - Math.cos(sw / 0.52 * Math.PI)) / 2), on);
      const f = T(lerp(lerp(0.016, 0.172, smoothstep(0, 0.35, home)), 0.172, on), 0, kz), pf = e.pf ||= { l: V(), o: V(), v: V() }; f.y = lerp(deckY + 0.05 * Math.sin(t * Math.PI), 0.002, plant) + 0.13 * Math.sin(clamp((t - 0.6) / 0.4, 0, 1) * Math.PI) ** 2;
      if (pw < 0.05) { pf.o.set(0, 0, 0); pf.v.set(0, 0, 0); } else { const d = T().copy(f).sub(pf.l); if (d.length() > 0.06 + 9 * dt) pf.o.sub(d); } // a stride broken off on a slope: what jumps fades out
      pf.l.copy(f); glideTo(pf.o, pf.v, T(), 20, dt); f.add(pf.o);
      flat.B.lerp(f, pw); yaw.B = lerp(yaw.B, 0.1, pw * Math.sin(Math.min(1, t) * Math.PI)); ptch.B = pw * (0.85 * smoothstep(0.42, 0.66, t) * (1 - smoothstep(0.8, 1, t)) - 0.28 * smoothstep(0, 0.12, t) * (1 - smoothstep(0.14, 0.26, t)));
    }
    if (idle > 0.001) { const g = bk ? T(0.33, 0.034, -0.1) : T(0.2, 0.015, -0.16), u = Math.sin(idle * Math.PI) * 0.07; flat.B.lerp(g, idle); flat.B.y += u; yaw.B = lerp(yaw.B, 0.3, idle); ptch.B = lerp(ptch.B, 0, idle); } // standing: one foot on the ground
    // free feet: knees up over the flying deck, one foot flicks it off
    const kn = dirW > 0 ? 'F' : 'B';
    for (const n of FB) {
      const sx = n === 'F' ? -1 : 1, f = free[n]; f.set(sx * (bk ? 0.17 : 0.135), bk ? 0.78 : n === 'F' ? 0.4 : 0.44, bk ? (n === 'F' ? 0.0 : -0.26) : n === 'F' ? 0.03 : -0.2);
      if (kw && n === kn) f.lerp(bk ? T(sx * 0.4, 0.76, -0.3) : T(sx * 0.33, 0.36, -0.26), kw); else if (kw) f.y += kw * 0.03;
      if (flw) f.lerp(bk ? T(sx * 0.33, 0.86, n === 'F' ? -0.2 : -0.3) : T(sx * 0.24, 0.62, n === 'F' ? -0.12 : -0.34), flw);
      const w = loose[n]; if (O[n] < 1) f.lerp(rest[n], (1 - O[n]) * (1 - lie)); if (lie > 0.01) f.lerp(n === 'F' ? T(-0.13, 0.03, -0.02) : T(0.26, 0.26, -0.01), lie); for (const h in LP) { const q = LP[h][n], v = hp(h); if (q && v) f.lerp(T(q[0], q[1], q[2]), v); }
      const E = e[n]; if (w < 0.002) { E.p.copy(flat[n]); E.v.set(0, 0, 0); } else glideTo(E.p, E.v, f, 34, dt); f.copy(E.p).lerp(flat[n], 1 - w);
      e['y' + n] = lerp(e['y' + n], yaw[n], k(18)); e['p' + n] = lerp(e['p' + n], ptch[n], k(30));
    }
    for (const n of FB) {
      const sx = n === 'F' ? -1 : 1, foot = free[n], w = hang[n], hip = T(sx * 0.09, -0.04, 0).applyQuaternion(qP).add(pel);
      const qFlat = EU(e['p' + n], e['y' + n], 0, 'YXZ'); if (w < 1 && (n === 'F' || (pw < 0.5 && idle < 0.5))) qFlat.premultiply(R().copy(RQ(w)).multiply(sq).multiply(AA(AXIS, wy * (1 - w)))); // flat on the deck, wherever the deck is
      const qf = R().copy(qFlat).slerp(QF, w * 0.6), ank = T(0, 0.075, -0.03).applyQuaternion(qf).add(foot), knee = T(), dn = T(0, -1, 0).applyQuaternion(qP);
      if (w > 0) { const d = T().subVectors(ank, hip).addScaledVector(dn, 1e-3), l = d.length(); if (l < 0.42) ank.addScaledVector(d, (0.13 * Math.exp((l - 0.42) / 0.13) + 0.29 - l) / l * w); } // a heel never reaches the hip
      const pole = T(sx * (bk ? 0.42 : n === 'F' ? 0.16 : 0.26) + sx * 0.28 * s.off - sx * 0.2 * hOff * (1 - s.off) + lean * 0.2, 0, 1).applyQuaternion(R().setFromUnitVectors(DOWN, T().subVectors(ank, hip).normalize())).lerp(T(sx, 0.2, -0.1), lie).normalize(), an = ik2(hip, ank, 0.44, 0.43, pole, knee, T(), 0.03);
      if (w > 0) { const t = T().subVectors(knee, hip).normalize(), g = Math.acos(clamp(t.dot(dn), -1, 1)); if (g > 1.8 && g < 3.1) { const to = lerp(g, 2.25 - 0.45 * Math.exp((1.8 - g) / 0.45), w); t.multiplyScalar(Math.sin(to)).addScaledVector(dn, Math.sin(g - to)).normalize(); knee.copy(hip).addScaledVector(t, 0.44); an.copy(knee).add(T().subVectors(ank, knee).setLength(0.43)); } } // and a thigh only folds so far against the hips
      { const x = Math.acos(clamp(-T().subVectors(knee, hip).normalize().dot(hipU), -1, 1)) - 1.85; if (x > 0) s.fold = Math.max(s.fold, x - 0.25 * (1 - Math.exp(-x / 0.25))); }
      const qLeg = R().copy(qP).slerp(AA(YY, e['y' + n] * 0.6), 0.35); swing(B['thigh' + n], hip, knee, DOWN, qLeg); swing(B['shin' + n], knee, an, DOWN, B['thigh' + n].quaternion);
      // from hanging to flat the toes always swing through underneath, never over the top; an ankle only bends so far
      const g = this.feet[n], nat = R().copy(B['shin' + n].quaternion).multiply(AA(XX, 0.36 + (s.sup + lie) * 0.75 + (kw && n === kn ? kw * 0.3 : 0))), re = R().copy(nat).invert().multiply(qFlat); let fa = wrap(2 * Math.atan2(re.x, re.w)); re.premultiply(AA(XX, -fa)); if (fa > 1.2) fa -= TAU;
      const fw = (1 - w) * Math.min(1, (0.8 + 2.6 * (1 - w)) / Math.max(Math.abs(fa), 1e-3)); g.quaternion.copy(nat).multiply(AA(XX, fa * fw)).multiply(R().slerp(re, fw)); g.position.copy(an).sub(T(0, 0.075, -0.03).applyQuaternion(g.quaternion));
    }

    // ---------------------------------------------------------------- arms
    const tn = hp('tuckno'), nt = hp('nothing'), wide = Math.max(s.noh, nt);
    for (const n of FB) {
      const sx = n === 'F' ? -1 : 1, sh = T(sx * 0.185, -0.045, 0.012).applyQuaternion(qC).add(chest), gb = n === 'B' ? hp('grab') : 0, w = clamp(Math.max(hOff, smoothstep(0, 0.24, wide), smoothstep(0, 0.24, tn), smoothstep(0, 0.22, gb), lie), 0, 1), E = e['h' + n], h = T();
      const ba = bars - wrap(s.barV) * w, grip = (v) => RW(v.set(sx * (bk ? 0.325 : 0.215), top.y, top.z).sub(AP).applyAxisAngle(AXIS, bars - wrap(s.barV) * v0).add(AP), v0); let v0 = w; const gp = grip(T()), barX = T(1, 0, 0).applyAxisAngle(AXIS, ba).applyQuaternion(sq).applyQuaternion(RQ(w));
      if (w > 0.002) { // hands off: open and ready beside the spinning bars, thrown wide, or down on the deck
        const f = T(sx * (bk ? 0.43 : 0.33), top.y + (bk ? 0.12 : 0.1), top.z - 0.02 + sx * (s.bd = bar.r ? Math.sign(bar.r) : s.bd || 1) * 0.05); if (tw) f.lerp(T(sx * 0.3, 0.02, 0.4).applyQuaternion(qC).add(chest).setY(top.y + 0.12), tw * 0.5);
        if (flw) f.lerp(T(sx * 0.32, -0.16, 0.32).applyQuaternion(qC).add(chest), flw); v0 = 1; if (hOff < 1) f.lerp(grip(T()), (1 - hOff) * (1 - lie)); if (wide) f.lerp(T(sx * 0.5, 0.15 + nt * 0.1, -0.06).applyQuaternion(qC).add(sh), wide); if (tn) f.lerp(T(sx * 0.44, 0.04, -0.32).add(sh), tn);
        if (gb) f.lerp(RT(bk ? T(0.03, 0.85, -0.33) : T(0.075, 0.125, -0.24)), gb); if (lie) f.lerp(T(sx * (n === 'F' ? 0.16 : 0.34), n === 'F' ? 0.36 : 0.14, 0.06).applyQuaternion(qC).add(sh), lie);
        if (!E.p) E.p = V().copy(gp); glideTo(E.p, E.v, f, 36, dt); h.copy(E.p).lerp(gp, 1 - w);
      } else { (E.p ||= V()).copy(gp); E.v.set(0, 0, 0); h.copy(gp); }
      { const to = T().subVectors(h, sh), l = to.length(), x = to.dot(T(-sx, 0, 0).applyQuaternion(qC)) / Math.max(l, 0.05); sh.addScaledVector(to, (0.04 * smoothstep(0.4, 0.58, l) + 0.05 * smoothstep(0.25, 0.8, x)) / Math.max(l, 0.05)).addScaledVector(T(0, 0, 1).applyQuaternion(qC), 0.045 * smoothstep(0.25, 0.8, x)); } // the shoulder itself goes along: with a stretched arm, and forward when it reaches across the chest
      const back = T().subVectors(sh, h).normalize(), wrist = T().copy(h).addScaledVector(back, 0.045).add(T(0, 0.028, -0.035).multiplyScalar(1 - w * 0.8)), elb = T(), H = HANDS[n];
      const X = T().copy(barX).lerp(T(1, 0, 0).applyQuaternion(qC), w).normalize(), Z2 = T(), hq = R(), po2 = () => T(sx * (bk ? 0.95 : 0.42 + w * 0.5), (bk ? 0.12 : -0.28) + s.sup * 0.5 - w * 0.2, bk ? -0.45 : -0.75 + w * 0.3).normalize();
      let wr = ik2(sh, wrist, 0.29, 0.27, po2(), elb, T(), 0.03);
      for (let i = 0; i < 2; i++) { // hand in line with the forearm, the bar runs through the closed fingers
        Z2.subVectors(wr, elb).normalize(); Z2.lerp(T(0, -0.2, 1), 0.3 * (1 - w)); Z2.addScaledVector(X, -Z2.dot(X)).normalize();
        MB(X, T().crossVectors(Z2, X), Z2, hq); wrist.copy(h).sub(T().copy(H.gc).applyQuaternion(hq)); wr = ik2(sh, wrist, 0.29, 0.27, po2(), elb, wr, 0.03);
      }
      swing(B['up' + n], sh, elb, REST_ARM[n], qC); swing(B['lo' + n], elb, wr, REST_ARM[n], B['up' + n].quaternion);
      // the forearm rolls half of the way with the hand and never turns over from one picture to the next
      const lo = B['lo' + n].quaternion, ax = REST_ARM[n], rel = R().copy(lo).invert().multiply(hq).multiply(HAND0[n]), rl = 'rl' + n; let tn2 = 2 * Math.atan2(rel.x * ax.x + rel.y * ax.y + rel.z * ax.z, rel.w); s[rl] ??= wrap(tn2); s[rl] += wrap(tn2 - s[rl]); if (Math.abs(s[rl]) > 3.7) s[rl] -= Math.sign(s[rl]) * TAU;
      s[rl + 'v'] = (s[rl + 'v'] ?? s[rl]) + clamp(clamp(s[rl], -2.7, 2.7) - (s[rl + 'v'] ?? s[rl]), -26 * dt, 26 * dt); lo.multiply(AA(ax, s[rl + 'v'] * 0.55)); B['hand' + n].quaternion.copy(hq); B['hand' + n].position.copy(wr);
    }
    // ---- cloth: hem and sleeves lag behind every change of speed and flutter with the wind
    const v = pl.vel, U = this.U; if (!s.pv) { s.pv = v.clone(); s.lp = V(); }
    const acl = T().copy(v).sub(s.pv).divideScalar(Math.max(dt, 1e-3)).clampLength(0, 60).applyQuaternion(iq); s.pv.copy(v); s.lp.lerp(acl, k(14));
    spring(s, 'swx', clamp(-s.lp.x * 0.0011 - vl.x * 0.001, -0.022, 0.022), 2.6, 0.4, dt); spring(s, 'swy', clamp(-s.lp.y * 0.0008 - vl.y * 0.0022, -0.004, 0.024), 2.6, 0.45, dt); spring(s, 'swz', clamp(-s.lp.z * 0.0011 - vl.z * 0.0014, -0.024, 0.012), 2.4, 0.4, dt);
    U.uSway.value.set(s.swx, s.swy, s.swz).clampLength(0, 0.032); U.uFlap.value = clamp((speed - 2) * 0.0009, 0, 0.0075); U.uT.value = (U.uT.value + dt) % 330.7; U.uBend.value = clamp(c, 0, 1);
    // ---- blink every few seconds
    s.blink -= dt; if (s.blink < -0.14) s.blink = 2 + Math.random() * 3.5;
    const bl = s.blink < 0 ? Math.sin(clamp(-s.blink / 0.14, 0, 1) * Math.PI) : 0, eff = clamp((a ? 0.35 : 0.05) + s.off * 0.4 + (pl.charge || 0) * 0.4, 0, 1), joy = clamp((s.joy = Math.max(0, (s.joy || 0) - dt * 0.5)) * 2, 0, 1); ease('eff', eff * (1 - joy), 6); ease('smile', joy, 7);
    for (const m of this.face) { const t = m.morphTargetInfluences; t[0] = bl; t[1] = s.eff; t[2] = s.smile; }
    // ---- head: stays level, looks where you are going, down at the deck for the catch
    const nod = (bk ? 0.1 : 0.05) + c * 0.08 + s.sup * 0.2 + s.off * 0.3 + hOff * 0.18 + (a && a.tland < 0.55 ? 0.14 : 0) + gt * 0.72 * (1 - fk) * (a?.vert ? 0.35 : 1) + fk * (flipR > 0 ? -0.5 : 0.35) + idle * (0.06 + Math.sin(s.t * 0.31) * 0.08);
    B.head.quaternion.slerp(EU(nod, s.look, lean * -0.06 + s.roll * -0.6, 'YXZ'), k(14));
    B.head.position.copy(chest).addScaledVector(upC, 0.135).add(T(0, 0.062, 0.022).applyQuaternion(B.head.quaternion));
  }
}
