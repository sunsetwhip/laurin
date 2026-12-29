// Life around the park: where the spectators stand, sit and walk, plus shade sails, bins, cones, bags.
import * as THREE from 'three';
import * as P from './park.js';
import { rng } from './noise.js';
import { CATALOG, SKINS, lookFrom } from './shop.js';
import { mergeGeos } from './build.js';
import { Crowd } from './crowd.js';
import { Kit } from './kit.js';
import { stands } from './rims.js';
import { bin, cone, rucksack, bottle, helmet, coolbox, speaker, chair, detail } from './props.js';

// what people wear on a normal day
const WEAR = { head: ['hd_none', 'hd_none', 'hd_none', 'hd_capblk', 'hd_capnavy', 'hd_bucket', 'hd_beanie', 'hd_beanred'], top: ['tp_tee', 'tp_achood', 'tp_sage', 'tp_black', 'tp_stripe', 'tp_nlhood', 'tp_red', 'tp_tee', 'tp_flannel', 'tp_black', 'tp_sftee'], pants: ['pt_jeans', 'pt_blue', 'pt_black', 'pt_shorts', 'pt_shortsblk', 'pt_cargo', 'pt_grey', 'pt_olive'], shoes: ['sh_white', 'sh_black', 'sh_navy', 'sh_gum', 'sh_white', 'sh_highblk'] };
export function buildPeople(scene, time, Q) {
  const R = rng(91), b = P.BOUNDS, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
  // where: free ground near the edges, decks along the walls, benches
  const at = [], n = Q === 'low' ? 12 : 26, T = P.TRAIL;
  if (T) { // spectators beside the jumps, at the start and at the finish
    const feet = P.SOLIDS.filter((o) => o.soft && o.x !== undefined); // nobody stands inside the foot of an arch
    const put = (s, l, s1) => { const [x, z] = T.point(s, l), [tx, tz] = T.point(s1, 0); if (T.find(x, z) && Math.abs(T.q.l) < T.at(T.w, T.q.s) + (T.folk ? 0.55 : 1.3)) return; if (T.free?.(x, z, 0.4) === false || feet.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 0.5)) return; at.push([x, T.height(x, z, true) - 0.03, z, Math.atan2(tx - x, tz - z) + (R() - 0.5) * 0.4, null]); };
    for (const f of T.feats) if (f.lip && (f.o.big || R() < 0.4)) for (let i = 0, m = f.o.big ? 7 : 2; i < m; i++) { const s = f.s0 + f.lip + 1 + R() * 9, sg = R() < 0.5 ? -1 : 1; put(s, sg * (T.at(T.w, s) + (T.folk ? 0.7 + R() * 0.7 : 2.6 + R() * 2)), s - 4); }
    for (let i = 0; i < n * 0.7; i++) { const s = T.len - 30 + R() * 20, sg = i & 1 ? -1 : 1; put(s, sg * (T.at(T.w, s) + (T.folk ? 0.7 + R() * 0.8 : 1.7 + R() * 1.8)), s - 5); } for (let i = 0; i < 5; i++) put(5 + R() * 6, (i & 1 ? -1 : 1) * (T.at(T.w, 6) + 2 + R() * 1.6), 7);
  } else { const out = stands(rng(57), Math.round(n * 0.7)); at.push(...out.map((q) => [...q, null])); for (const [x, z] of P.freeSpots(P.MAP.fans ? 6 : P.TUTORIAL.length && Q === 'low' ? 14 : out.length ? Math.round(n * 0.55) : n, 11, { edge: P.MAP.id !== 'city' })) at.push([x, 0, z, Math.atan2(cx - x, (P.TUTORIAL.length ? z : cz) - z) + (R() - 0.5) * 0.9, null]); }
  (P.MAP.fans || []).forEach(([x, z, tx, tz], i) => { if (Q !== 'low' || i % 2) at.push([x, P.heightAt(x, z), z, Math.atan2(tx - x, tz - z) + (R() - 0.5) * 0.7, null]); });
  if (P.MAP.deckH) for (let i = 0; i < n; i++) {
    const s = R() < 0.5 ? -1 : 1, X = R() < 0.6; const x = X ? cx + (R() - 0.5) * (b.x1 - b.x0 - 10) : s < 0 ? b.x0 + 0.45 : b.x1 - 0.45, z = X ? (s < 0 ? b.z0 + 0.45 : b.z1 - 0.45) : cz + (R() - 0.5) * (b.z1 - b.z0 - 10), y = P.heightAt(x, z);
    if (Math.abs(y - P.MAP.deckH) > 0.05 || P.SPAWNS.some((q) => Math.hypot(q.x - x, q.z - z) < 3) || at.some((q) => Math.hypot(q[0] - x, q[2] - z) < 1.1)) continue;
    at.push([x, y, z, Math.atan2(cx - x, cz - z) + (R() - 0.5) * 0.7, null]);
  }
  const seats = []; for (const [x, z, yaw] of P.MAP.benches || []) for (const o of [-0.55, 0.45]) if (R() < 0.8) seats.push([x + Math.sin(yaw) * o + Math.cos(yaw) * 0.02, -0.02, z + Math.cos(yaw) * o - Math.sin(yaw) * 0.02, yaw + Math.PI / 2, 'sit']);
  for (const [x, z, yaw] of P.MAP.seats || []) seats.push([x, -0.027, z, yaw, 'sit']);
  for (const [x, y, z] of at) P.addSolid({ x, z, r: 0.26, h: y + 1.8 });
  if (!T && P.MAP.theme !== 'dirt') clutter(scene, R, Q);
  const nL = Q === 'low' ? 8 : Q === 'mid' ? 12 : 18, looks = []; for (let i = 0; i < nL; i++) {
    const pick = (k) => { const l = WEAR[k] || CATALOG[k].filter((q) => !q.hidden).map((q) => q.id); return l[Math.floor(R() * l.length)]; };
    const f = i % 2, k = (i * 2 + (i >> 1)) % 5, dark = k === 2 || k === 4, east = k === 3, li = (l) => l[Math.floor(R() * l.length)]; // women and men in turn, all skin tones
    looks.push({ ...lookFrom({ head: pick('head'), top: WEAR.top[(i * 3 + 1) % WEAR.top.length], pants: pick('pants'), shoes: pick('shoes') }, k), skin: (dark ? [0x6b4636, 0x8a5a45, 0x553528] : east ? [0xd6a383, 0xdcae90] : [0xdba386, 0xe0ae93, 0xc98e6e])[Math.floor(R() * 2.99) % (east ? 2 : 3)], who: (f ? 'f' : 'm') + (dark ? 1 : east ? 2 : 0), locks: f ? li(dark ? ['bun', 'long01', 'ponytail01'] : ['ponytail01', 'bob01', 'long01', 'bun', 'blunt_bob_with_bangs']) : dark ? li(['afro01', 'short04', 'short04']) : li(['short01', 'short02', 'short03', 'short04']),
      hair: dark || east ? li([0x15100d, 0x1d1512]) : li([0x2a1b12, 0x6b4a2a, 0x3b2413, 0xb08a4a, 0x8a4a24]), tall: f ? 0.935 : 1, wide: f ? 0.93 : 0.98 + R() * 0.16, limb: f ? 0.9 : 0.98 + R() * 0.08 });
  }
  const mix = [...at.map(([x, y, z, yaw]) => ({ x, y, z, yaw })), ...seats.map(([x, y, z, yaw]) => ({ x, y, z, yaw, seat: 1 }))]; for (let i = mix.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [mix[i], mix[j]] = [mix[j], mix[i]]; }
  // nobody stands beside a twin
  const twin = (i, p = mix[i]) => mix.some((q, j) => j !== i && (j - i) % nL === 0 && q !== p && Math.hypot(q.x - p.x, q.z - p.z) < 14); for (let k = 0; k < 3; k++) for (let i = 0; i < mix.length; i++) if (twin(i)) for (let t = 0; t < 12; t++) { const j = Math.floor(R() * mix.length); [mix[i], mix[j]] = [mix[j], mix[i]]; if (!twin(i) && !twin(j)) break; [mix[i], mix[j]] = [mix[j], mix[i]]; }
  return new Crowd(scene, mix, looks, T || P.MAP.theme === 'dirt' ? [] : P.strolls(Q === 'low' ? 4 : P.MAP.id === 'city' ? 14 : 8), R, Q, time);
}

function clutter(scene, R, Q) {
  detail(Q === 'low' ? 0.34 : Q === 'mid' ? 0.6 : 1);
  const buckets = {}, add = (c, g) => (buckets[c] ||= []).push(g);
  const put = (g, x, z, yaw = 0, y = 0) => { g.rotateY(yaw); g.translate(x, y, z); return g; };
  const road = (P.MAP.paint || []).filter((q) => q.k === 'asphalt').map((q) => q.r), spots = P.freeSpots(P.MAP.id === 'tutorial' ? 14 : road.length ? 40 : 18, 4242, { edge: P.MAP.id !== 'city' }).filter(([x, z]) => !road.some((r) => x > r[0] - 1.6 && x < r[1] + 1.6 && z > r[2] - 1.6 && z < r[3] + 1.6)).slice(0, 18);
  const K = new Kit(), pick = (l, i) => l[i % l.length]; spots.forEach(([x, z, r], i) => {
    const yaw = r * 6.28, to = (a, b) => [x + a * Math.cos(yaw) + b * Math.sin(yaw), z - a * Math.sin(yaw) + b * Math.cos(yaw)], n = i >> 2;
    if (i % 4 === 0) { bin(K, x, z); P.addSolid({ x, z, r: 0.27, h: 0.84 }); }
    else if (i % 4 === 1) for (const [a, b] of n % 2 ? [[0, 0], [0.62, 0.28], [1.2, 0.1]] : [[0, 0], [0.66, -0.2]]) { const [X, Z] = to(a, b); cone(K, X, Z, yaw + a); P.addSolid({ x: X, z: Z, r: 0.14, h: 0.5 }); }
    else if (i % 4 === 2) { rucksack(K, x, z, yaw, pick([0x24424f, 0x5c2219, 0x2c3f29, 0x1f2330], n)); const a = to(0.42, 0.12), b = to(0.28, -0.05); helmet(K, ...a, yaw + 0.8, pick([0xd9d7d0, 0x181b20, 0xb53d10, 0x1f4f82], n + 1)); bottle(K, ...b, pick([0x2a7d78, 0xb9bec2, 0xb5651a], n)); P.addSolid({ x, z, r: 0.17, h: 0.44 }); P.addSolid({ x: a[0], z: a[1], r: 0.14, h: 0.16 }); }
    else { const s = to(0.68, 0.05), b = to(0.38, 0.18); coolbox(K, x, z, yaw, pick([0x96231a, 0x1a4478, 0x205a41], n)); speaker(K, ...s, yaw + 0.2, pick([0xb8550c, 0x1f8379], n)); bottle(K, ...b, 0xe08a2a); P.addSolid({ ax: x, az: z, bx: s[0], bz: s[1], r: 0.24, y0: -1, y1: 0.4 }); if (n % 2 === 0 && P.freeAt(...to(0.2, -0.95), 0.9)) { const q = to(0.2, -0.95); chair(K, ...q, yaw, pick([0x1c4356, 0x86401a], n)); P.addSolid({ x: q[0], z: q[1], r: 0.33, h: 0.85 }); } }
  });
  K.build(scene);
  // two shade sails outdoors, like the canopies of big parks
  if (!['hall', 'hangar', 'dome', 'tokio', 'eis', 'rom', 'mauer'].includes(P.MAP.theme) && P.MAP.id !== 'tutorial') {
    P.freeSpots(2, 99, { r: 2.6, edge: P.MAP.id !== 'city' }).forEach(([x, z, r], k) => {
      const S = 3.1, H = [3.6, 2.7, 3.6, 2.7], c = [[-S, -S], [S, -S], [S, S], [-S, S]];
      c.forEach(([a, d], i) => { add(0x2a2d31, put(new THREE.CylinderGeometry(0.055, 0.07, H[i] + 0.2, 10).translate(0, (H[i] + 0.2) / 2, 0), x + a, z + d)); P.addSolid({ x: x + a, z: z + d, r: 0.09, h: 4 }); });
      const N = 14, g = new THREE.PlaneGeometry(1, 1, N, N), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const u = p.getX(i) + 0.5, v = p.getY(i) + 0.5, pin = (t) => 1 - 0.16 * Math.sin(t * Math.PI); const y = (H[0] * (1 - u) + H[1] * u) * (1 - v) + (H[3] * (1 - u) + H[2] * u) * v; p.setXYZ(i, x + (u - 0.5) * 2 * S * pin(v), y - 0.25 * Math.sin(u * Math.PI) * Math.sin(v * Math.PI), z + (v - 0.5) * 2 * S * pin(u)); }
      g.computeVertexNormals(); const me = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: [0xf2a03d, 0x2ea3a8][k % 2], side: THREE.DoubleSide, roughness: 0.9 })); me.castShadow = true; me.userData.noAO = true; scene.add(me);
    });
  }
  for (const [c, l] of Object.entries(buckets)) { const me = new THREE.Mesh(mergeGeos(l), new THREE.MeshStandardMaterial({ color: +c, roughness: 0.6 })); me.castShadow = me.receiveShadow = true; scene.add(me); }
}
