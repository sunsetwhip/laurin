// Trees, bushes, palms and grass: scanned leaf cards and bark, palms with real leaflets, wind, sun shining through the leaves.
import * as THREE from 'three';
import { SHT, U } from './gfx.js';
import * as P from './park.js';
import DATA from './plantdata.js';
import { image, scan } from './tex.js';
import { rng } from './noise.js';
import { broadleaf } from './broadleaf.js';
import { conifer } from './conifer.js';
import { pooled } from './pool.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const shapes = {};
export function shape(name, v = 0) { // -> [geometry per material]; v: which of the grown trees
  if (/^(beech|oak|fir|pine|cherry)3$/.test(name)) return shapes[name] ||= [quad(KIND[name.slice(0, -1)].board)];
  if (name.startsWith('beech')) return shapes[name + v] ||= broadleaf(v, +name.slice(5));
  if (name.startsWith('oak')) return shapes[name + v] ||= broadleaf(v + 1, +name.slice(3)); // a second broad tree, other form and tone
  if (name.startsWith('cherry')) return shapes[name + v] ||= broadleaf(v + 2, +name.slice(6));
  if (name.startsWith('fir')) return shapes[name + v] ||= conifer(v, +name.slice(3));
  return shapes[name] ||= DATA[name[0].toUpperCase() + name.slice(1)].map((d) => {
    const b = Uint8Array.from(atob(d.b), (c) => c.charCodeAt(0)).buffer, v = d.v, p = new Uint16Array(b, 0, v * 3), u = new Uint16Array(b, v * 6, v * 2), ix = new Uint16Array(b, v * 10, d.i), n = new Int8Array(b, v * 10 + d.i * 2, v * 3), pos = new Float32Array(v * 3), uv = new Float32Array(v * 2), nor = new Float32Array(v * 3);
    for (let i = 0; i < v; i++) { for (let c = 0; c < 3; c++) { pos[i * 3 + c] = d.lo[c] + p[i * 3 + c] / 65535 * d.s[c]; nor[i * 3 + c] = n[i * 3 + c] / 120; } uv[i * 2] = d.ul[0] + u[i * 2] / 65535 * d.us[0]; uv[i * 2 + 1] = d.ul[1] + u[i * 2 + 1] / 65535 * d.us[1]; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(new THREE.BufferAttribute(ix, 1)); g.userData.shared = true; return g;
  });
}
const wind = (time, amp, y0, fade = 0) => (sh) => {
  sh.uniforms.uTime = time;
  sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;').replace('#include <begin_vertex>', `#include <begin_vertex>
    #ifdef USE_INSTANCING
    { float ph = instanceMatrix[3].x * 0.31 + instanceMatrix[3].z * 0.17, kk = max(0.0, transformed.y - ${y0.toFixed(2)});
      transformed.x += (sin(uTime * 1.1 + ph + transformed.y * 0.5) + 0.4 * sin(uTime * 3.4 + ph * 3.0 + transformed.z * 2.2)) * ${amp.toFixed(4)} * kk;
      transformed.z += (cos(uTime * 0.9 + ph + transformed.x * 0.7) + 0.3 * sin(uTime * 4.1 + transformed.x * 2.7)) * ${(amp * 0.7).toFixed(4)} * kk; ${fade ? `transformed *= 1.0 - smoothstep(${(fade * 0.72).toFixed(1)}, ${fade.toFixed(1)}, distance(cameraPosition.xz, instanceMatrix[3].xz));` : ''} }
    #endif`);
};
// far away a tree is one picture that turns to the camera and is lit like a round crown. b: { w, h, y, cells: [[u, v, du, dv] …] }
function quad(b) { const g = new THREE.PlaneGeometry(b.w, b.h).translate(0, b.h / 2 + b.y, 0); g.userData.shared = true; return g; }
const boardGLSL = (b, dir) => `
#ifdef USE_INSTANCING
 mat3 bM = mat3(instanceMatrix); vec3 bS = vec3(length(bM[0]), length(bM[1]), length(bM[2])); vec2 bD = normalize(${dir} + 1e-4); vec3 bR = vec3(bD.y, 0.0, -bD.x);
 vec3 bP = (transpose(bM) * (bR * position.x * bS.x + vec3(0.0, position.y * bS.y, 0.0))) / (bS * bS);
 { const vec4 CE[${b.cells.length}] = vec4[${b.cells.length}](${b.cells.map((c) => `vec4(${c.map((v) => v.toFixed(4)).join(',')})`).join(',')}); float h = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 43758.5453) * ${b.cells.length.toFixed(1)}; vec4 c = CE[int(min(h, ${(b.cells.length - 0.01).toFixed(2)}))]; vMapUv = c.xy + vec2(fract(h) > 0.5 ? 1.0 - uv.x : uv.x, uv.y) * c.zw; }
#else
 vec3 bP = position;
#endif`;
// thin leaves: soft crown shading on both sides, light from behind comes through (and respects the shadow)
let SNOWY = 0; // trees of the next place carry snow
export function leafMaterial(map, time, amp, y0, o = {}) {
  const snow = o.ctr && SNOWY; if (snow) o = { ...o, thru: [0.5, 0.56, 0.6], glow: 0.25 };
  const { glow = 0.55, ctr = null, fade = 0, round = 0.85, bias = 0, board = null, thru = [1.15, 1.1, 0.35], ...rest } = o, m = new THREE.MeshStandardMaterial({ map, alphaTest: map ? 0.4 : 0, side: THREE.DoubleSide, roughness: 0.82, ...rest }), w = wind(time, amp, y0, fade); if (map) m.alphaToCoverage = true;
  if (board) m.defines = { ...m.defines, SUNWARD: '9.0' }; // its own shadow would cut the picture in two
  m.onBeforeCompile = (sh) => {
    w(sh);
    if (ctr) sh.vertexShader = sh.vertexShader.replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\n objectNormal = normalize(mix(objectNormal, normalize(position - vec3(${ctr.map((v) => v.toFixed(2)).join(',')})), ${round.toFixed(2)}));`).replace('#include <common>', '#include <common>\nvarying float vDeep;').replace('#include <begin_vertex>', `#include <begin_vertex>\n vDeep = clamp(length((position - vec3(${ctr.map((v) => v.toFixed(2)).join(',')})) / vec3(${(ctr[1] * 0.55).toFixed(2)})), 0.0, 1.0);`);
    if (board) sh.vertexShader = sh.vertexShader.replace('#include <defaultnormal_vertex>', `${boardGLSL(board, 'cameraPosition.xz - instanceMatrix[3].xz')}
#ifdef USE_INSTANCING
 objectNormal = transpose(bM) * normalize(bR * position.x * ${(1.7 / board.w).toFixed(4)} + vec3(0.0, (position.y - ${ctr[1].toFixed(2)}) * ${(1.5 / board.h).toFixed(4)} + 0.25, 0.0) + vec3(bD.x, 0.0, bD.y) * 0.7);
#endif
#include <defaultnormal_vertex>`).replace('vec3 transformed = vec3( position );', 'vec3 transformed = bP;').replace('#include <begin_vertex>', THREE.ShaderChunk.begin_vertex.replace('vec3( position )', 'bP'));
    sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\n normal *= faceDirection; nonPerturbedNormal = normal;\n#endif')
      .replace('#include <lights_fragment_begin>', `#include <lights_fragment_begin>
      #if NUM_DIR_LIGHTS > 0
        { float back = pow(saturate(dot(-directionalLights[0].direction, geometryViewDir) * 0.5 + 0.5), 3.0), wr = saturate(dot(-directionalLights[0].direction, geometryNormal) * 0.6 + 0.4);
          reflectedLight.directDiffuse += diffuseColor.rgb * vec3(${thru.map((v) => v.toFixed(2)).join(',')}) * directLight.color * RECIPROCAL_PI * ${glow.toFixed(2)} * (0.35 * wr + back); }
      #endif`);
    // smaller copies of the picture lose their thin leaves: give the cover back, so far crowns stay full
    if (map) sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n { vec2 ts = vMapUv * vec2(textureSize(map, 0)); vec2 gx = dFdx(ts), gy = dFdy(ts); diffuseColor.a *= 1.0 + 0.28 * clamp(0.5 * log2(max(dot(gx, gx), dot(gy, gy)) + 1e-6), 0.0, 6.0); }');
    // a flat card seen from its edge shows as a hard line: let it go
    if (map && ctr && !board) sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', '#include <map_fragment>\n { vec3 fn = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition))); diffuseColor.a *= smoothstep(0.03, 0.3, abs(dot(fn, normalize(vViewPosition)))); }');
    if (map && bias) sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', THREE.ShaderChunk.map_fragment.replace('texture2D( map, vMapUv )', `texture2D( map, vMapUv, ${bias.toFixed(2)} )`)).replace('texture2D( map, vMapUv )', `texture2D( map, vMapUv, ${bias.toFixed(2)} )`); // crisper leaves far off
    if (snow) sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_fragment>', `{ float up = (vec4(normal, 0.0) * viewMatrix).y, sn = smoothstep(0.1, 0.62, up + (diffuseColor.g / (diffuseColor.r + diffuseColor.g + 1e-3) - 0.55) * 1.5) * smoothstep(0.35, 0.75, vDeep); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.52, 0.58, 0.63), sn * 0.7); }\n#include <lights_physical_fragment>`);
    if (ctr) sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vDeep;').replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= 0.35 + 0.65 * vDeep * vDeep;');
  };
  const key = `leaf${amp}${y0}${glow}${ctr}${fade}${round}${bias}${board ? board.w : ''}${o.thru || ''}${snow ? 's' : ''}`; m.customProgramCacheKey = () => key; return m;
}
export function shadowTwin(mesh, map, time, amp, y0, board = null) { const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.45, side: THREE.DoubleSide }), w = wind(SHT, amp, y0); d.onBeforeCompile = (sh) => { w(sh); if (board) sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform vec3 uSunW;').replace('#include <begin_vertex>', `${boardGLSL(board, 'uSunW.xz')}\n${THREE.ShaderChunk.begin_vertex.replace('vec3( position )', 'bP')}`); }; const k = `ld${amp}${y0}${board ? board.w : ''}`; d.customProgramCacheKey = () => k; mesh.customDepthMaterial = d; }

const CROWN = { w: 10.6, h: 13.8, y: -0.15, cells: [[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, y]) => [x / 2 + 0.002, y / 2 + 0.002, 0.496, 0.496]) };
export const KIND = { oak: { h: 13, leaf: 'spray.webp', bark: 'oakbark.webp', col: new THREE.Color(1.72, 1.42, 0.92), ctr: [0, 8.1, 0], bb: 'beechb.webp', board: CROWN, more: { round: 0.68, bias: -0.7, vertexColors: true } }, fir: { h: 16, leaf: 'pine.webp', bark: 'pinebark.webp', wood: 0x9c8f82, col: new THREE.Color(0.46, 0.53, 0.47), far: new THREE.Color(2.0, 1.85, 2.1), ctr: [0, 4.6, 0], bb: 'firb.webp', board: { w: 7.6, h: 16.4, y: -0.15, cells: [0, 1, 2, 3].map((k) => [k / 4 + 0.002, 0, 0.246, 1]) }, more: { round: 0.45, bias: -0.5, vertexColors: true } }, pine: { h: 10, leaf: 'pine.webp', bark: 'pinebark.webp', col: 0xd2dcc0, ctr: [-0.3, 7.2, 0.3], bb: 'pineb.webp', board: { w: 4.5, h: 10.36, y: -0.45, cells: [[0.008, 0.005, 0.322, 0.657], [0.331, 0.005, 0.328, 0.657], [0.682, 0.005, 0.286, 0.657]] } }, beech: { h: 13, leaf: 'spray.webp', bark: 'oakbark.webp', col: new THREE.Color(1.5, 1.36, 1.15), ctr: [0, 8.1, 0], bb: 'beechb.webp', board: CROWN, more: { round: 0.68, bias: -0.7, vertexColors: true } }, cherry: { h: 13, leaf: 'bloom.webp', bark: 'oakbark.webp', wood: 0xe6cdbf, col: 0xffffff, ctr: [0, 8.1, 0], bb: 'bloomb.webp', board: CROWN, more: { round: 0.68, bias: -0.7, vertexColors: true, thru: [1.05, 0.86, 0.9] } } };
/** Far away an oak is the beech's picture in another colour: both go into one draw, the tone into the instance colours.
 *  -> [kind to draw, its colour for the instances or null] */
export const twin = (kind) => { const a = KIND.oak.col, b = KIND.beech.col; return kind === 'oak' ? ['beech', [a.r / b.r, a.g / b.g, a.b / b.b]] : [kind, null]; };
// how far from the camera a thing of that height can stand and still throw its shadow into the map around the rider
const reach = (h) => 32 + h * Math.sqrt(1 - U.uSunW.value.y ** 2) / U.uSunW.value.y;
const KINDS = ['beech', 'oak', 'fir', 'pine', 'cherry'];
/** One tree for stand(). M: its place; x, y, z: where its foot is; f: its size; C: its colour; v: which of the three grown ones; first: the model that throws its shadow: 1 where people ride, 2 further off, 3 only its picture */
const tree = (kind, v, M, C, x, y, z, f, first) => { const n = KINDS.indexOf(kind), [kd, tone] = twin(kind); return { M, C: [C, C, C, tone ? C.map((c, i) => c * tone[i]) : C], k: [n * 3 + v, n * 3 + v, n, KINDS.indexOf(kd)], first, ball: new THREE.Sphere(V(x, y + KIND[kind].h * 0.5 * f, z), KIND[kind].h * 0.6 * f) }; };
/** All the trees of a place, each with the model that fits its distance: grown leaf by leaf, two simpler ones, and a picture */
function stand(scene, items, time, Q) {
  const far = Q === 'low' ? [0, 0, 60] : Q === 'mid' ? [7, 27, 80] : Q === 'high' ? [15, 46, 120] : [24, 66, 170], wood = (k) => (mats[k + 'w'] ||= new THREE.MeshStandardMaterial({ map: image(KIND[k].bark), roughness: 0.95, color: KIND[k].wood ?? 0xd8cfc4 }));
  const leaf = (k, cards) => { const K = KIND[k], map = image(cards ? K.bb : K.leaf, true, !cards); return [(mats[k + (cards ? 'b' : 'l')] ||= leafMaterial(map, time, cards ? 0.004 : 0.012, 2.5, { color: (cards && K.far) || K.col, ctr: K.ctr, glow: cards ? 0.4 : 0.6, ...K.more, ...(cards && { board: K.board, vertexColors: false }) })), true, (im) => { im.userData.noAO = true; shadowTwin(im, map, time, cards ? 0.004 : 0.012, 2.5, cards ? K.board : null); }]; };
  const model = (k, lod, v) => { const [a, c] = shape(k + lod, v); return [[a, wood(k)], [c, ...leaf(k)]]; }, any = (k, v) => items.some((t) => t.k[2] === KINDS.indexOf(k) && (v === undefined || t.k[0] % 3 === v)), used = (lod) => (lod < 2 ? KINDS.flatMap((k) => [0, 1, 2].map((v) => (any(k, v) ? model(k, lod, v) : null))) : KINDS.map((k) => (any(k) ? model(k, 2, 0) : null)));
  return pooled(scene, items, [far[0] ? used(0) : null, far[1] ? used(1) : null, used(2), KINDS.map((k) => (items.some((t) => KINDS[t.k[3]] === k) ? [[shape(k + 3)[0], ...leaf(k, true)]] : null))], far, reach(16));
}
/** spots: [x, z, kind?, size?] */
export function trees(scene, spots, time, scale = 1, Q = 'high', mix = 0.5, beech = 0) {
  const R = rng(31), b = P.BOUNDS, m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = V(0, 1, 0), col = new THREE.Color(), near = Q === 'low' ? 0 : Q === 'mid' ? 14 : 24, items = [];
  for (const [x, z, kind, size, y = 0] of spots) { // kind maple: a tree in autumn
    let k = kind === 'maple' ? 'cherry' : kind || (R() < beech ? 'beech' : R() < mix ? 'oak' : /beach|harbor|dome/.test(P.MAP.theme) ? 'pine' : 'fir'), d = Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.z0 - z, 0, z - b.z1)), f = (0.75 + R() * 0.6) * scale * (size || 1);
    if (k === 'fir' && d < 4 + 3.1 * f) k = 'oak'; // low boughs stay behind the fence
    const r1 = R(), r2 = R(), r3 = R(), M = m.compose(V(x, y, z), q.setFromAxisAngle(up, r1 * 6.283), V(f, f * (0.9 + r2 * 0.25), f)).toArray(new Float32Array(16)), C = (kind === 'maple' ? col.setHSL(0.012 + r3 * r3 * 0.1, 0.9, 0.36 + r2 * 0.14) : k === 'cherry' ? col.setHSL(0.89 + r3 * 0.05, 0.85, 0.5 + r2 * 0.12) : col.setHSL(0.19 + r3 * 0.08, 0.35 + r2 * 0.25, 0.78 + r1 * 0.16)).toArray(new Float32Array(3));
    if (d < 4) P.addSolid({ x, z, r: 0.3 * f, h: 6 });
    items.push(tree(k, items.length % 3, M, C, x, y, z, f, d < near ? 1 : 2));
  }
  stand(scene, items, time, Q);
}
/** A whole forest. list: [x, z, kind, size, how far from where people ride] */
export function woods(scene, list, time, Q, tone, snowy = 0) {
  SNOWY = snowy;
  const R = rng(31), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = V(0, 1, 0), col = new THREE.Color(), close = reach(16) + 10; // no other shadow ever gets into the map around the rider
  stand(scene, list.map(([x, z, kind, f, d], i) => { const y = P.heightAt(x, z) - 0.15 * f;
    m.compose(V(x, y, z), q.setFromAxisAngle(up, R() * 6.283), V(f, f * (0.9 + R() * 0.28), f)); col.setHSL(0.19 + R() * 0.08, 0.35 + R() * 0.25, 0.74 + R() * 0.18); if (kind === 'cherry') col.setHSL(0.93 + 0.06 * R(), 0.5 * R(), 0.86 + 0.12 * R()); else tone?.(col, R);
    return tree(kind, i % 3, m.toArray(new Float32Array(16)), col.toArray(new Float32Array(3)), x, y, z, f, d > close ? 3 : Q === 'low' ? 2 : 1); }), time, Q);
}
/** Boughs of tall trees that reach in over the place, for bakeShade (gfx.js): sunlight falls onto the ground in patches.
 *  dir: towards the sun; dens(x, z): share of shade there, 0..1 */
export function boughs(box, dir, dens, o = {}) {
  const { step = 2.5, h0 = 14, h1 = 23, twigs = 60 } = o, R = rng(83), pos = [], uv = [], ix = [], q0 = new THREE.Quaternion().setFromUnitVectors(V(0, 0, 1), dir), q = new THREE.Quaternion(), m = new THREE.Matrix4(), Z = V(0, 0, 1);
  for (let i = 0; i < 9; i++) { // one bough: sprays of leaves round a middle, seen from the sun
    const a = i * 2.4, r = 1.75 * Math.sqrt(i / 9), cx = Math.cos(a) * r, cy = Math.sin(a) * r, t = a + (R() - 0.5) * 1.4 - 1.57, s = 1.5 + R() * 0.8, c = Math.cos(t) * s, d = Math.sin(t) * s, k = 0.75 + R() * 0.25, u = (i % 2) / 2, v = ((i >> 1) % 2) / 2, b = pos.length / 3;
    for (const [x, y] of [[-0.5, -0.4], [0.5, -0.4], [0.5, 0.6], [-0.5, 0.6]]) { pos.push(cx + (x * k * c - y * d), cy + (x * k * d + y * c), y * 0.5); uv.push(u + (x + 0.5) / 2, v + (y + 0.4) / 2); }
    ix.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix);
  const up = (x, z, h) => V(x + dir.x / dir.y * h, h, z + dir.z / dir.y * h), L = [], M = [];
  for (let x = box.X0; x < box.X1; x += step) for (let z = box.Z0; z < box.Z1; z += step) { const a = x + (R() - 0.5) * step * 1.3, b = z + (R() - 0.5) * step * 1.3, h = h0 + R() * (h1 - h0), f = 0.8 + R() * 0.5, t = R() * 6.283, k = R(); if (k < dens(a, b)) L.push(m.compose(up(a, b, h), q.copy(q0).multiply(new THREE.Quaternion().setFromAxisAngle(Z, t)), V(f, f, f)).clone()); }
  // limbs: long thin streaks, most of them pointing away from the sun like the trees they belong to
  const D = Math.atan2(-dir.z, -dir.x); for (let i = 0; i < twigs * 6 && M.length < twigs; i++) { const x = box.X0 + R() * (box.X1 - box.X0), z = box.Z0 + R() * (box.Z1 - box.Z0), a = D + (R() - 0.5) * 2.2, l = 3.5 + R() * 5.5, w = 0.05 + R() * R() * 0.16; if (R() > dens(x, z) * 1.3) continue; const A = up(x, z, h0 + 2), B = up(x + Math.cos(a) * l, z + Math.sin(a) * l, h0 + 3 + R() * 2), e = B.clone().sub(A), n = e.length(); M.push(m.compose(A.add(B).multiplyScalar(0.5), q.setFromUnitVectors(V(0, 1, 0), e.normalize()), V(w, n, w)).clone()); }
  const put = (geo, list) => { const im = new THREE.InstancedMesh(geo, undefined, list.length); list.forEach((e, i) => im.setMatrixAt(i, e)); return im; };
  return { box, parts: [[put(g, L), image('spray.webp')], [put(new THREE.CylinderGeometry(0.4, 1, 1, 5), M), null]] };
}
let mats = {}; export function resetPlants() { mats = {}; }
/** spots: [x, z, y?, size?]. A bush is three plants close together, far away it is one bigger one */
export function bushes(scene, spots, time, scale = 1, Q = 'high') {
  const S = rng(5), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = V(0, 1, 0), col = new THREE.Color(), map = image('bush.webp'), stem = new THREE.MeshStandardMaterial({ map: image('oakbark.webp'), roughness: 0.95 }), leaf = leafMaterial(map, time, 0.03, 0.1, { color: 0xf4f8e0, ctr: [0, 0.5, 0], glow: 0.5 });
  const items = spots.map(([x, z, y = 0, s = 1]) => {
    const M = new Float32Array(48), C = new Float32Array(9), k = scale * s; let F = 0;
    for (let i = 0; i < 3; i++) { const f = (1.3 + S() * 1.1) * k, a = S() * 6.28; F = Math.max(F, f); m.compose(V(x + Math.cos(a) * 0.35 * scale, y - 0.02, z + Math.sin(a) * 0.35 * scale), q.setFromAxisAngle(up, S() * 6.28), V(f, f * (0.8 + S() * 0.3), f)).toArray(M, i * 16); col.setHSL(0.2 + S() * 0.09, 0.4, 0.75 + S() * 0.2).toArray(C, i * 3); }
    const one = m.compose(V(x, y - 0.02, z), q, V(F * 1.45, F * 0.98, F * 1.45)).toArray(new Float32Array(16)); return { M: [M, M, one], C: [C, C, C.slice(0, 3)], ball: new THREE.Sphere(V(x, y + 0.5 * F, z), 1.1 * F) };
  });
  const far = Q === 'low' ? [0, 24] : Q === 'mid' ? [10, 32] : Q === 'high' ? [18, 50] : [30, 90], crown = (im) => { im.userData.noAO = true; shadowTwin(im, map, time, 0.03, 0.1); };
  pooled(scene, items, ['Bush0', 'Bush2', 'Bush2'].map((n, l) => { if (!l && !far[0]) return null; const [a, b] = shape(n), c = [b, leaf, true, crown]; return [l < 2 ? [[a, stem], c] : [c]]; }), far, reach(2.2));
}
// tufts of grass: thick at the edge of the park, thinning out with distance. free(x, z) says where it may grow
export function grass(scene, time, count, spotOf, Q = 'high', o = {}) {
  if (Q === 'low') count *= 0.25; else if (Q === 'mid') count *= 0.45; count = Math.round(count);
  const FD = { low: 26, mid: 36, high: 52, ultra: 75 }[Q], tiles = [], sets = o.sets || [['Tuft', 'tuft.webp', 0.86, 1.15], ['TuftDry', 'tuft.webp', 0.08, 1.0], ['Tall', 'tall.webp', 0.06, 0.55]], R = rng(77), m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
  for (const [name, file, part, size] of sets) {
    const n = Math.round(count * part), secs = {}; for (let i = 0; i < n; i++) { const s = spotOf(R); if (!s) continue; (secs[`${Math.floor(s[0] / 26)}|${Math.floor(s[1] / 26)}`] ||= []).push(s); }
    const mat = leafMaterial(image(file), time, name === 'Tall' ? 0.06 : 0.12, 0.02, { color: o.color ?? 0xffffff, glow: 0.7, fade: FD });
    for (const list of Object.values(secs)) { const im = new THREE.InstancedMesh(shape(name)[0], mat, list.length); list.forEach(([x, z, y = 0], i) => { const f = size * (0.7 + R() * 0.8); q.setFromAxisAngle(V(0, 1, 0), R() * 6.28); m.compose(V(x, y, z), q, V(f * 1.25, f, f * 1.25)); im.setMatrixAt(i, m); im.setColorAt(i, c.setHSL(0.2 + R() * 0.07, 0.35 + R() * 0.25, 0.68 + R() * 0.24)); }); im.userData.noAO = true; im.receiveShadow = true; im.computeBoundingSphere(); scene.add(im); tiles.push(im); }
  }
  return (c) => { for (const t of tiles) { const b = t.boundingSphere; t.visible = Math.hypot(b.center.x - c.x, b.center.z - c.z) - b.radius < FD; } };
}

// ---------------------------------------------------------------- palms
function palm(height, lean, seed, lod) { // lod 0: close by … 3: far away. The fronds stay the same, their leaflets get fewer and wider
  const pts = []; for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push(V(Math.sin(t * 1.4) * lean * height * 0.12, t * height, Math.sin(t * 2.1 + 1) * lean * height * 0.03)); }
  const curve = new THREE.CatmullRomCurve3(pts), TS = [44, 20, 9, 5][lod], RS = [12, 7, 5, 4][lod], trunk = new THREE.TubeGeometry(curve, TS, 1, RS, false), p = trunk.attributes.position, uv = trunk.attributes.uv, v = V();
  for (let i = 0; i <= TS; i++) { const t = i / TS, c = curve.getPointAt(t), r = (0.21 * (1 - t * 0.38) + Math.max(0, 0.08 - t) * 2.4 + Math.max(0, t - 0.95) * 1.6) * (1 + (i % 2 ? 0.035 : -0.035)); for (let j = 0; j <= RS; j++) { const k = i * (RS + 1) + j; v.fromBufferAttribute(p, k).sub(c).multiplyScalar(r).add(c); p.setXYZ(k, v.x, v.y, v.z); uv.setXY(k, j / RS * 1.0, t * height / 1.4); } }
  trunk.computeVertexNormals();
  const top = curve.getPointAt(1), pos = [], nor = [], col = [], NF = 34, NL = [34, 25, 10, 0][lod], wide = [0.082, 0.112, 0.27, 0][lod];
  const tri = (a, b, c, n, k) => { for (const q of [a, b, c]) { pos.push(q.x, q.y, q.z); nor.push(n.x, n.y, n.z); col.push(...k); } };
  for (let f = 0; f < NF; f += lod > 1 ? 2 : 1) {
    const R = rng(seed * 100 + f), age = f / NF, az = f * 2.39996 + R() * 0.3, up = 1.25 - age * 1.55 + R() * 0.2, len = 2.7 + Math.sin(Math.min(1, age * 1.6) * 1.57) * 1.5 + R() * 0.5, droop = 1.1 + age * 1.0, dir = V(Math.cos(az), 0, Math.sin(az)), side = V(-dir.z, 0, dir.x);
    const at = (t) => top.clone().addScaledVector(dir, t * len * Math.cos(Math.max(-0.4, up - 0.2) * 0.5) + 0.04).add(V(0, up * len * t * 0.75 - droop * t * t * len * 0.42 + 0.08, 0)); const dry = age > 0.88, base = dry ? [0.36, 0.25, 0.11] : [0.055 + age * 0.06 + R() * 0.02, 0.115 + R() * 0.03, 0.022 + R() * 0.01];
    if (lod === 3) { // each half of a frond is one bent strip
      const N = 4, wd = (t) => 0.42 * (0.16 + 0.72 * Math.sin(Math.pow(t, 0.75) * Math.PI * 0.93)), n = V(dir.x * 0.3, 1, dir.z * 0.3).normalize(), g = 0.8 + R() * 0.3, k = base.map((c) => c * g);
      for (let i = 0; i < N; i++) { const t0 = 0.1 + 0.9 * i / N, t1 = 0.1 + 0.9 * (i + 1) / N, a = at(t0), b = at(t1); for (const s of [-1, 1]) { const A = a.clone().addScaledVector(side, s * wd(t0)).addScaledVector(dir, wd(t0) * 0.7), B = b.clone().addScaledVector(side, s * wd(t1) * (i === N - 1 ? 0.2 : 1)).addScaledVector(dir, wd(t1) * 0.7); A.y -= wd(t0) * 0.35; B.y -= wd(t1) * 0.35; tri(a, b, B, n, k); tri(a, B, A, n, k); } }
      continue;
    }
    // midrib
    const NR = [7, 4, 3][lod]; for (let i = 0; i < NR; i++) { const a = at(i / NR), b = at((i + 1) / NR), w = 0.026 * (1 - i / NR) + 0.004; for (const [s, u] of [[side, V(0, 0, 0)], [V(0, 1, 0), V(0, 0, 0)]]) { const A = a.clone().addScaledVector(s, w), B = a.clone().addScaledVector(s, -w), C = b.clone().addScaledVector(s, -w * 0.8), D = b.clone().addScaledVector(s, w * 0.8), n = V(0, 1, 0), k = [base[0] * 1.6, base[1] * 1.35, base[2] * 1.5]; tri(A, B, C, n, k); tri(A, C, D, n, k); } }
    for (let i = 0; i < NL; i++) { const t = 0.12 + 0.88 * (i + 0.5) / NL, o = at(t), fw = at(Math.min(1, t + 0.04)).sub(at(t - 0.04)).normalize(), L = (0.16 + 0.72 * Math.sin(Math.pow(t, 0.75) * Math.PI * 0.93)) * (0.9 + R() * 0.2);
      for (const s of [-1, 1]) { const out = side.clone().multiplyScalar(s).addScaledVector(fw, 0.55 + t * 0.7).add(V(0, 0.28 - age * 0.35 + R() * 0.16, 0)).normalize(), mid = o.clone().addScaledVector(out, L * 0.45), tip = o.clone().addScaledVector(out, L).add(V(0, -L * (0.3 + age * 0.25), 0)), wv = fw.clone().multiplyScalar(wide * Math.min(1, 0.3 + L)), n = V().crossVectors(fw, out).normalize(); if (n.y < 0) n.negate(); n.lerp(V(dir.x * 0.3, 1, dir.z * 0.3), 0.35).normalize();
        const g = 0.82 + R() * 0.36, k0 = base.map((c) => c * g * 0.72), k = base.map((c) => c * g), k2 = [base[0] * g * 1.15, base[1] * g, base[2] * g];
        const c = mid.clone().add(wv), d = mid.clone().sub(wv); pos.push(...o.toArray(), ...c.toArray(), ...d.toArray(), ...d.toArray(), ...c.toArray(), ...tip.toArray()); for (let z = 0; z < 6; z++) nor.push(n.x, n.y, n.z); col.push(...k0, ...k, ...k, ...k, ...k, ...k2); } }
  }
  const crown = new THREE.BufferGeometry(); crown.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); crown.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); crown.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return { trunk, crown };
}
let palmGeo = {};
export function palms(scene, spots, time, Q = 'high') {
  const bark = new THREE.MeshStandardMaterial({ map: image('oakbark.webp'), roughness: 0.95, color: new THREE.Color(2.3, 1.95, 1.6) }), leaf = leafMaterial(null, time, 0.006, 6, { vertexColors: true, glow: 0.4, roughness: 0.55 }), R = rng(99), up = V(0, 1, 0), m = new THREE.Matrix4(), q = new THREE.Quaternion(), items = [];
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); d.onBeforeCompile = wind(SHT, 0.006, 6); d.customProgramCacheKey = () => 'pd';
  for (const [x, z, y = 0] of spots) { P.addSolid({ x, z, r: 0.3, h: 9 }); const v = Math.floor(R() * 3), f = 0.85 + R() * 0.3; items.push({ k: v, M: m.compose(V(x, y, z), q.setFromAxisAngle(up, R() * 6.28), V(f, f, f)).toArray(new Float32Array(16)), ball: new THREE.Sphere(V(x, y + 6 * f, z), 11 * f) }); }
  const far = Q === 'low' ? [0, 30, 70] : Q === 'mid' ? [21, 46, 100] : Q === 'high' ? [32, 75, 140] : [48, 110, 200], crown = (im) => { im.userData.noAO = true; im.customDepthMaterial = d; };
  pooled(scene, items, far.concat(1e9).map((e, lod) => e && [9, 11.5, 14].map((h, v) => { const g = palmGeo[`${v}${lod}`] ||= palm(h, [1, 0.7, 1.2][v], v + 1, lod); g.trunk.userData.shared = g.crown.userData.shared = true; return [[g.trunk, bark], [g.crown, leaf, false, crown]]; })), far, reach(14));
}
