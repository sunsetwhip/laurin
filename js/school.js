// The bike school: planks and an arch at the start, a timber gate with its name on a painted board for every exercise, pennants, log benches, a finish.
import * as THREE from 'three';
import * as P from './park.js';
import { boardMaterial, timber } from './boards.js';
import { mergeGeos } from './build.js';
import { rng } from './noise.js';
import { RIBBON, pennants } from './lane.js';
import { Signs, Props, billboard } from './signs.js';
import { signTex } from './textures.js';
import { aniso } from './tex.js';

const sh = (m) => { m.castShadow = m.receiveShadow = true; return m; }, hex = (c) => '#' + c.toString(16).padStart(6, '0');
const BW = 6.6, BH = 1.36; // the boards on the gates

// four painted planks with their grain, a slanted field with the number, the name
function boardTex(list, small) {
  const w = small ? 512 : 1024, h = Math.round(w * BH / BW), rows = Math.ceil(list.length / 2), c = document.createElement('canvas'); c.width = w * 2; c.height = h * rows; const g = c.getContext('2d'), R = rng(7), COL = [RIBBON.teal, RIBBON.coral, RIBBON.navy]; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  list.forEach(([n, t], i) => {
    const k = h / 100, W = w / k; g.save(); g.translate((i % 2) * w, (i >> 1) * h); g.scale(k, k); g.beginPath(); g.rect(0, 0, W, 100); g.clip(); g.fillStyle = hex(COL[i % 3]); g.fillRect(0, 0, W, 100);
    g.fillStyle = hex(RIBBON.sand); g.beginPath(); g.moveTo(0, 0); g.lineTo(84, 0); g.lineTo(64, 100); g.lineTo(0, 100); g.fill(); g.fillStyle = hex(RIBBON.cream); g.beginPath(); g.moveTo(84, 0); g.lineTo(92, 0); g.lineTo(72, 100); g.lineTo(64, 100); g.fill();
    const put = (s, x, wide, col) => { g.save(); g.font = 'italic 900 100px "Barlow Condensed", "Arial Narrow", sans-serif'; const m = g.measureText(s).width, sy = 64 / 70, sx = Math.min(sy * 0.96, wide / m); g.translate(x, 81); g.scale(sx, sy); g.fillStyle = col; g.fillText(s, 0, 0); g.restore(); };
    put(String(n), 36, 52, '#141a2a'); put(t.toUpperCase(), 84 + (W - 84) / 2, W - 84 - 44, hex(RIBBON.cream));
    for (let p = 0; p < 4; p++) { const y = p * 25; g.fillStyle = R() < 0.5 ? `rgba(0,0,0,${0.02 + R() * 0.05})` : `rgba(255,255,255,${0.02 + R() * 0.05})`; g.fillRect(0, y, W, 25);
      for (let q = 0; q < 70; q++) { g.fillStyle = R() < 0.6 ? `rgba(20,12,6,${0.03 + R() * 0.07})` : `rgba(255,250,235,${0.02 + R() * 0.05})`; g.fillRect(R() * W, y + R() * 25, 14 + R() * 90, 0.25 + R() * 0.5); } // grain under the paint
      for (let q = 0; q < 26; q++) { g.fillStyle = `rgba(172,136,98,${0.25 + R() * 0.5})`; const e = R() < 0.7; g.fillRect(R() * W, e ? y + (R() < 0.5 ? 0.6 : 23) + R() * 1.2 : y + R() * 25, 2 + R() * R() * 26, 0.4 + R() * 1); } // rubbed through at the edges
      g.fillStyle = 'rgba(0,0,0,0.62)'; g.fillRect(0, y + 24.5, W, 0.9); g.fillStyle = 'rgba(255,255,255,0.14)'; g.fillRect(0, y + 0.4, W, 0.5); for (const x of [5, W * 0.33, W * 0.67, W - 5]) for (const d of [7, 18]) { g.fillStyle = 'rgba(16,14,12,0.7)'; g.beginPath(); g.arc(x + (R() - 0.5) * 2, y + d, 0.9, 0, 7); g.fill(); } }
    g.restore();
  });
  const x = new THREE.CanvasTexture(c); x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = aniso(); x.generateMipmaps = true; x.minFilter = THREE.LinearMipmapLinearFilter; return x;
}

export function school(group, time, Q) {
  const T = P.TUTORIAL, last = T[T.length - 1], R = rng(83), wood = [], deck = [], G = new Props(), lines = [], faces = { p: [], n: [], u: [], i: [] }, gates = T.slice(1), rows = Math.ceil(gates.length / 2);
  const box = (l, w, h, d, x, y, z, yaw = 0, rz = 0) => { const g = timber(w, h, d, R()); if (rz) g.rotateZ(rz); if (yaw) g.rotateY(yaw); l.push(g.translate(x, y, z)); };
  // planks under the start, their ends a little uneven, a beam along each side
  { const z0 = -9.4, z1 = 10.7, n = Math.round((z1 - z0) / 0.25), pw = (z1 - z0) / n; for (let i = 0; i < n; i++) box(deck, 9 + R() * 0.14, 0.07, pw - 0.014, (R() - 0.5) * 0.12, -0.02 + R() * 0.004, z0 + (i + 0.5) * pw, (R() - 0.5) * 0.004); for (const s of [-1, 1]) box(wood, 0.15, 0.13, z1 - z0 + 0.1, s * 4.62, 0.02, (z0 + z1) / 2); }
  // gates
  const X = 6.5, H = 5.75; gates.forEach((t, i) => {
    const z = t.z0; for (const s of [-1, 1]) { box(wood, 0.3, H + 0.5, 0.3, s * X, H / 2 - 0.25, z); box(wood, 0.17, 1.75, 0.15, s * (X - 0.62), H - 0.68, z, 0, s * Math.PI / 4); box(wood, 0.44, 0.5, 0.44, s * X, 0.12, z); P.addSolid({ x: s * X, z, r: 0.24, h: H }); box(wood, 0.14, 3.2, 0.14, s * 13.1, 1.35, z + 0.5); P.addSolid({ x: s * 13.1, z: z + 0.5, r: 0.12, h: 2.9 }); lines.push([[s * X, H - 0.25, z - 0.05], [s * 13.1, 2.8, z + 0.5], 0.45]); }
    box(wood, X * 2 + 1.5, 0.3, 0.26, 0, H + 0.1, z); box(wood, BW, BH, 0.07, 0, H - 0.98, z - 0.02); for (const s of [-1, 1]) { G.rod('dark', [s * BW * 0.36, H - 0.32, z - 0.02], [s * BW * 0.36, H, z - 0.02], 0.022, 6); box(wood, 0.13, BH + 0.1, 0.05, s * BW * 0.36, H - 0.98, z + 0.04); }
    const b = faces.p.length / 3, u0 = (i % 2) / 2, v1 = 1 - (i >> 1) / rows; for (let j = 0; j < 2; j++) for (let e = 0; e < 2; e++) { faces.p.push(BW / 2 - e * BW, H - 0.98 + (j - 0.5) * BH, z - 0.064); faces.n.push(0, 0, -1); faces.u.push(u0 + e / 2, v1 - (1 - j) / rows); } faces.i.push(b, b + 1, b + 3, b, b + 3, b + 2);
    // a log to sit on, on the side the flags leave free
    { const s = i % 2 ? 1 : -1, x = s * 10.4, q = z + 15; box(wood, 0.42, 0.2, 2.5, x, 0.42, q); for (const d of [-0.85, 0.85]) box(wood, 0.34, 0.36, 0.3, x, 0.16, q + d); P.addSolid({ ax: x, az: q - 1.1, bx: x, bz: q + 1.1, r: 0.24, y0: -1, y1: 0.54 }); }
  });
  { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(faces.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(faces.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(faces.u, 2)); g.setIndex(faces.i); const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: boardTex(gates.map((t, i) => [i + 2, t.title]), Q === 'low'), roughness: 0.66, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -80 })); m.receiveShadow = true; m.name = 'names'; /* wins against the wood behind it from any distance */ group.add(m); }
  // pennants across the start, and along both sides of the way to the finish, where they leave the view to the board free
  for (const s of [-1, 1]) {
    box(wood, 0.18, 7.6, 0.18, s * 8.6, 3.5, 5.5); P.addSolid({ x: s * 8.6, z: 5.5, r: 0.15, h: 7 });
    for (let i = 0; i < 4; i++) { const z = last.z1 - 33 + i * 9; box(wood, 0.15, 4.6, 0.15, s * 8.7, 2, z); P.addSolid({ x: s * 8.7, z, r: 0.12, h: 4 }); if (i) lines.push([[s * 8.7, 4.05, z - 9], [s * 8.7, 4.05, z], 0.5]); }
  }
  lines.push([[8.6, 7.05, 5.5], [-8.6, 7.05, 5.5], 0.95]);
  pennants(group, time, lines);
  // the board behind the finish
  { const z = last.z1 + 22, y = P.heightAt(0, z) + 12.4, S = new Signs(time, 0); billboard(S, G, 0, y, z, Math.PI, 15, 6, { brand: 2, logo: 'none' }); const s = S.build(); if (s) group.add(s);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(15, 6).rotateY(Math.PI).translate(0, y, z - 0.04), new THREE.MeshStandardMaterial({ map: signTex([{ t: 'SUNSET WHIP', s: 196, y: 0.4 }, { t: 'ALLE STRECKEN SIND OFFEN', s: 78, y: 0.79 }], ['#1f7f7d', '#24477f'], '#fff4e2', 1024, 410), roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -80 })); m.receiveShadow = true; group.add(m); }
  G.build(group, mergeGeos); group.add(sh(new THREE.Mesh(mergeGeos(deck), boardMaterial({ bw: 0.2 }))), sh(new THREE.Mesh(mergeGeos(wood), boardMaterial({ bw: 0.46, bl: 7.5, color: 0xc2a483 }))));
}
/** what yard() puts up around it */
export function schoolYard() {
  const T = P.TUTORIAL, e = T[T.length - 1].z1, flags = []; T.forEach((t, i) => { if (i > 0) { const s = i % 2 ? 1 : -1; flags.push([s * 8.8, t.z0 + 9], [s * 8.8, t.z0 + 21]); } }); flags.push([-9.4, -3], [9.4, -3], [-9.4, 14], [9.4, 14], [-9.4, e - 2], [9.4, e - 2]);
  return { flags, tents: [[12.2, 5, -Math.PI / 2, 7], [12.2, 9.2, -Math.PI / 2, 2], [-12.4, 8, Math.PI / 2, 1], [12.2, e - 12, -Math.PI / 2, 4], [-12.2, e - 9, Math.PI / 2, 3]], barriers: [[-7.3, -8.4, -7.3, 10], [7.3, -8.4, 7.3, 10], [-7.3, e - 27, -7.3, e - 7], [7.3, e - 27, 7.3, e - 7]] };
}
