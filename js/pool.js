// Things that stand still and come in numbers: trees, bushes, palms, parked cars. Each shows the model that fits its distance to the camera,
// and every model is one draw per material for the whole place, filled from near to far so that little is painted over.
import * as THREE from 'three';
import { SHADE } from './gfx.js';

const dyn = (n, k) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(n * k), k); a.setUsage(THREE.DynamicDrawUsage); return a; };
const send = (a, n) => { a.clearUpdateRanges(); a.addUpdateRange(0, n); a.needsUpdate = true; }; // only what is in use
export const POOLS = []; // the ticks of everything pooled while a world is being built
const B = 32, HOW = new Uint32Array(B + 1); // near to far in steps: counted, not sorted

/** items: [{ ball, M, C, k, first }]: ball: sphere round the thing; M: its places, 16 numbers each; C: a colour for each place, or nothing (M and C may be lists with one entry per level);
 *  k: which model of a level it uses, a number or one per level; first: the level it starts with, that one goes into the shadow map of the whole place.
 *  models: for each level a list of models, or nothing where the level is not used; a model is a list of [geometry, material, tinted, set-up(mesh)].
 *  far: up to which distance in metres each level goes. reach: beyond it nothing throws a shadow into the map around the rider.
 *  twin: shadows always come from the first model, drawn apart from the one that is seen. So they never change with the distance and always agree with the map of the whole place: two outlines
 *  of one tree would show as a double edge. Without it (things whose own shade must fit their every curve) each model throws its own shadow.
 *  Returns tick(camera position, camera, hold); hold: a shadow map is half drawn, so nothing changes in it now */
export function pooled(scene, items, models, far, reach, twin = true) {
  if (!items.length) return null;
  const end = models.length - 1, at = (a, l) => (Array.isArray(a) ? a[l] : a), kind = (t, l) => (Array.isArray(t.k) ? t.k[l] : t.k ?? 0), pools = [], first = (t) => t.first ?? 1;
  const make = (l, k, own, seen) => { // seen: the pool this one throws the shadow for
    const each = at(own[0].M, l).length / 16, n = own.length * each, A = dyn(n, 16), C = own[0].C && !seen ? dyn(n, 3) : null, casts = seen || (!twin && !(l && far[l - 1] >= reach));
    const p = { l, own, each, A, C, shade: !!seen, dirty: true, ims: models[l][k].map(([g, mat, tinted, set], i) => {
      const im = new THREE.InstancedMesh(g, mat, 1); im.instanceMatrix = A; if (tinted) im.instanceColor = seen ? seen.ims[i].instanceColor : C; im.castShadow = !!casts; im.receiveShadow = !seen; im.frustumCulled = false; if (seen) im.layers.set(SHADE);
      im.userData.load = Math.min(n, each * (seen ? 12 : [3, 9, 12, 0][Math.min(l, 3)])) * (g.index ?? g.attributes.position).count / 3; im.userData.pool = true; set?.(im); scene.add(im); return im; }) };
    pools.push(p); return p;
  };
  const all = models.map((list, l) => !!list && list.map((parts, k) => { const own = items.filter((t) => kind(t, l) === k); return own.length ? make(l, k, own) : null; }));
  if (twin) all.forEach((list, l) => list && list.forEach((p, k) => { const own = items.filter((t) => first(t) === l && kind(t, l) === k); if (!own.length) return; const q = make(l, k, own, p); for (const t of own) t.dark = q; }));
  const on = (p, t) => (p.shade ? t.near : t.now === p.l && t.seen);
  const fill = (p) => {
    const { l, own, each, A, C } = p; let n = 0; HOW.fill(0); for (const t of own) if (on(p, t)) { HOW[t.b + 1]++; n++; } for (let i = 0; i < B; i++) HOW[i + 1] += HOW[i];
    for (const t of own) if (on(p, t)) { const i = HOW[t.b]++ * each; A.array.set(at(t.M, l), i * 16); if (C) C.array.set(at(t.C, l), i * 3); }
    n *= each; for (const o of p.ims) { o.count = n; o.visible = n > 0; } if (n) { send(A, n * 16); if (C) send(C, n * 3); } p.dirty = false;
  };
  const all0 = () => { for (const t of items) { t.now = first(t); t.seen = t.near = true; t.b = 0; } for (const p of pools) fill(p); }; all0();
  const pos = new THREE.Vector3(1e9, 0, 0), X = new THREE.Vector3(), Y = new THREE.Vector3(), Z = new THREE.Vector3(), Z0 = new THREE.Vector3(); let wait = true, fov = 0, asp = 0;
  const tick = (c, cam, hold) => {
    const view = !!cam?.isCamera; if (view) { cam.updateMatrixWorld(); cam.matrixWorld.extractBasis(X, Y, Z); }
    if (!wait && c.distanceToSquared(pos) < 1 && (!view || (Z.dot(Z0) > 0.9976 && Math.abs(cam.fov - fov) < 2 && cam.aspect === asp))) return; // 4 degrees or a metre are too little to look again: the borders below are wider
    pos.copy(c); Z0.copy(Z); if (view) { fov = cam.fov; asp = cam.aspect; } wait = !!hold;
    const v = view ? cam.fov * Math.PI / 360 : 0, a = Math.min(1.5, v + 0.13), b = view ? Math.min(1.5, Math.atan(Math.tan(v) * cam.aspect) + 0.13) : 0, cv = Math.cos(a), sv = Math.sin(a), ch = Math.cos(b), sh = Math.sin(b);
    for (const t of items) {
      const q = t.ball.center, x = q.x - c.x, y = q.y - c.y, z = q.z - c.z, e = Math.sqrt(x * x + y * y + z * z), h = t.now; let l = 0; while (l < end && e >= far[l]) l++;
      if (l !== h) { if (Math.abs(l - h) === 1 && Math.abs(e - far[Math.min(l, h)]) < 1.5) l = h; else if (twin || !hold) { at(all[h], kind(t, h)).dirty = at(all[l], kind(t, l)).dirty = true; t.now = l; } }
      let see = true; if (view && (twin || e > reach)) { const r = t.ball.radius + 1.5, d = -(x * Z.x + y * Z.y + z * Z.z), s = Math.abs(x * X.x + y * X.y + z * X.z), u = Math.abs(x * Y.x + y * Y.y + z * Y.z); see = d > -r && s * ch - d * sh < r && u * cv - d * sv < r; }
      if (see !== t.seen) { t.seen = see; at(all[t.now], kind(t, t.now)).dirty = true; } t.b = Math.min(B - 1, Math.sqrt(e) * 2 | 0);
      if (t.dark && !hold) { const near = e < reach + (t.near ? 3 : 0); if (near !== t.near) { t.near = near; t.dark.dirty = true; } }
    }
    for (const p of pools) if (p.dirty) fill(p);
  };
  tick.all = () => { all0(); pos.set(1e9, 0, 0); }; // for the map of the whole place: everything throws its shadow, until the next tick
  POOLS.push(tick); return tick;
}
