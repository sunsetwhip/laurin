// Skatepark layout: every obstacle is an analytic height field, so physics and
// rendering read the same surface. Raised obstacles combine with max(), bowls dig with min().
import { clamp, lerp, smoothstep, fbm, ridged } from './noise.js';
import { Trail, landing, reach } from './trail.js';
import { tile } from './land.js';
import { TRAILS } from './downhill.js';

export const G = 9.81;
export const AIR_DRAG = 0.0009;

// ---------------------------------------------------------------- maps
export const MAPS = [
  { id: 'park', name: 'Hafen', diff: 'Mittel', at: [-58.36, -34.61], where: 'Buenos Aires', land: 'Argentinien', theme: 'harbor', hint: 'Skatepark am Kai: Riesenschanzen, Bowl mit Pocket, Plateau mit Treppe und Banks, Rollers, Miniramp', bounds: { x0: -52, x1: 50, z0: -42, z1: 42 }, rim: [4, 4, 4, 4], tall: [0, 1, 1, 1] },
  { id: 'kuppel', name: 'Glaskuppel', diff: 'Mittel', at: [103.86, 1.28], where: 'Singapur', land: '', theme: 'dome', hint: 'Unter einer Glaskuppel voller Pflanzen: Riesenschanze, Pool, Snake Run, Planter, Deck mit gelbem Handrail', ring: 43.6, bounds: { x0: -34, x1: 34, z0: -34, z1: 34 }, rim: [4, 4, 4, 4], round: 38 },
  { id: 'wald', name: 'Waldpark', diff: 'Mittel', at: [-123.1, 49.3], where: 'Vancouver', land: 'Kanada', theme: 'forest', hint: 'Holzpark mitten im Wald: Riesenschanze, Quarters mit Decks rundum, Extensions, Spine-Insel, Hips', bounds: { x0: -34, x1: 34, z0: -26, z1: 26 }, rim: [0.05, 0.05, 0.05, 0.05] },
  { id: 'bowls', name: 'Venice Beach', diff: 'Mittel', at: [-118.47, 33.99], where: 'Los Angeles', land: 'USA', theme: 'beach', hint: 'Bowl-Landschaft im Sand mit Becken, Hips, Snake Run und drei Riesenschanzen', bounds: { x0: -58, x1: 58, z0: -38, z1: 38 }, rim: [3.8, 3.8, 3.8, 3.8] },
  { id: 'mauer', neu: true, name: 'Grosse Mauer', diff: 'Mittel', at: [116.0, 40.36], where: 'Peking', land: 'China', theme: 'mauer', hint: 'Oben auf der Mauer: vom Wachturm hinunter, über die lange Treppe und die Riesenschanzen, mit Bergen auf beiden Seiten', bounds: { x0: -6.6, x1: 6.6, z0: -9, z1: 143 }, rim: [3.6, 3.6, 3.6, 3.6], tall: [0, 0, 1, 1] },
  { id: 'eis', neu: true, name: 'Polarlicht', diff: 'Schwer', at: [-51.1, 69.2], where: 'Ilulissat', land: 'Grönland', theme: 'eis', hint: 'Ein Park aus Eis unter dem Polarlicht: Superpipe, Eisloch, Iglu und Riesenschanzen vor den Eisbergen', bounds: { x0: -38, x1: 38, z0: -24, z1: 26 }, rim: [4, 4, 4, 4] },
  { id: 'rom', neu: true, name: 'Kolosseum', diff: 'Mittel', at: [12.49, 41.89], where: 'Rom', land: 'Italien', theme: 'rom', hint: 'Skaten in der Arena: rundherum eine Wand zum Hochfahren, Löwengrube, Riesenschanzen und volle Ränge', bounds: { x0: -46.2, x1: 46.2, z0: -31.2, z1: 31.2 }, oval: [46.1, 31.1] },
  { id: 'halle', name: 'Die Halle', diff: 'Mittel', at: [12.6, 55.7], where: 'Kopenhagen', land: 'Dänemark', theme: 'hall', hint: 'Indoor-Holzpark: Riesenschanze, Quarters rundum mit Deck, Spine, Funbox, Podest', bounds: { x0: -30, x1: 30, z0: -22, z1: 22 } },
  { id: 'big', name: 'Hangar 7', diff: 'Schwer', at: [28.2, -26.1], where: 'Johannesburg', land: 'Südafrika', theme: 'hangar', hint: 'Riesige Halle mit Mega Ramp, Vert und zwei Riesenschanzen', bounds: { x0: -36, x1: 46, z0: -18, z1: 92 } },
  { id: 'mega', name: 'Mega Line', diff: 'Schwer', at: [151.2, -33.86], where: 'Sydney', land: 'Australien', theme: 'harbor', hint: 'Fünf Sprünge vom Turm: Riesenschanzen, Rails, ein Satz über Container und eine Riesen-Quarter am Schluss', bounds: { x0: -19, x1: 19, z0: -13, z1: 290.4 }, rim: [4, 4, 4, 4], tall: [0, 1, 1, 1] },
  { id: 'city', name: 'Downtown', diff: 'Mittel', at: [-74.0, 40.7], where: 'New York', land: 'USA', theme: 'city', hint: 'Regennacht zwischen Hochhäusern: nasse Strassen, Leuchtschilder, Riesenschanzen auf der Strasse, Gerichtstreppe, Loading Dock, Plaza, Kanal', bounds: { x0: -72, x1: 72, z0: -72, z1: 72 } },
  { id: 'tutorial', name: 'Übungspark', diff: 'Leicht', at: [8.54, 47.37], where: 'Zürich', land: 'Schweiz', theme: 'green', hint: 'Tutorial im Grünen: 12 Stationen, jeder Trick einmal', bounds: { x0: -16, x1: 16, z0: -8, z1: 430 }, rim: [4, 4, 4, 4], tall: [1, 1, 1, 1] },
  { id: 'bau', make: true, name: 'Dein Park', diff: 'Selbst gebaut', at: [-27.2, 38.7], where: 'Azoren', land: 'Portugal', theme: 'harbor', hint: 'Bau deinen eigenen Skatepark, fahr ihn und lade deine Freunde ein', bounds: { x0: -30, x1: 30, z0: -22, z1: 22 }, rim: [4, 4, 4, 4], tall: [0, 1, 1, 1] },
  { id: 'paris', neu: true, name: 'Eiffelblick', diff: 'Mittel', at: [2.29, 48.86], where: 'Paris', land: 'Frankreich', theme: 'paris', hint: 'Contest-Park auf dem Platz vor dem Eiffelturm: Riesenschanzen, breite Treppe, Brunnenbecken als Bowl, Miniramp', bounds: { x0: -50, x1: 50, z0: -32, z1: 32 }, rim: [4, 4, 4, 4] },
  { id: 'gizeh', neu: true, name: 'Pyramidenpark', diff: 'Mittel', at: [31.13, 29.98], where: 'Gizeh', land: 'Ägypten', theme: 'gizeh', hint: 'Sandstein-Park in der Wüste: Riesenschanzen, eine Pyramide zum Drüberfahren, Rinne in die Grabkammer, Tempeltreppe', bounds: { x0: -52, x1: 52, z0: -36, z1: 36 }, rim: [4, 4, 4, 4] },
  { id: 'tokio', neu: true, name: 'Neon Dach', diff: 'Schwer', at: [139.7, 35.66], where: 'Tokio', land: 'Japan', theme: 'tokio', hint: 'Nachts auf dem Hochhausdach: Riesenschanzen, Quarters rundum, Heliport, Spine, Rails unter Neonlicht', bounds: { x0: -44, x1: 44, z0: -28, z1: 28 }, rim: [0.05, 0.05, 0.05, 0.05], tall: [1, 1, 1, 1] },
  { id: 'santorin', neu: true, name: 'Weisse Stufen', diff: 'Mittel', at: [25.38, 36.46], where: 'Santorini', land: 'Griechenland', theme: 'santorin', hint: 'Weisse Terrassen hoch über dem Meer: Riesenschanzen, blauer Pool, Kuppeln zum Drüberfahren, Treppen', bounds: { x0: -46, x1: 46, z0: -32, z1: 32 }, rim: [4, 4, 4, 4] },
  // ---- bike
  { id: 'dh_wald', bike: true, trail: true, gates: 10, name: 'Wurzelpfad', diff: 'Mittel', at: [-5.0, 56.8], where: 'Fort William', land: 'Schottland', theme: 'trail', hint: 'Downhill durch den Wald: Anlieger, Wurzeln, Holzbrücken, Drops', bounds: { x0: -10, x1: 10, z0: -10, z1: 10 } },
  { id: 'dh_kueste', bike: true, trail: true, gates: 9, name: 'Küstenflow', diff: 'Mittel', at: [-16.95, 32.75], where: 'Madeira', land: 'Portugal', theme: 'trail', hint: 'Downhill mit viel Flow von den Klippen bis an den Strand', bounds: { x0: -10, x1: 10, z0: -10, z1: 10 } },
  { id: 'dh_alp', bike: true, trail: true, gates: 10, name: 'Gipfelflug', diff: 'Schwer', at: [7.7, 46.0], where: 'Zermatt', land: 'Schweiz', theme: 'trail', hint: 'Downhill vom Gipfelgrat: Steinfelder, Sprungreihen und ein Riesensprung über 30 Meter', bounds: { x0: -10, x1: 10, z0: -10, z1: 10 } },
  { id: 'dh_canyon', bike: true, trail: true, gates: 10, name: 'Red Canyon', diff: 'Schwer', at: [-112.5, 37.3], where: 'Utah', land: 'USA', theme: 'trail', hint: 'Downhill zwischen roten Felswänden: drei Drops hintereinander und ein Riesensprung über 30 Meter', bounds: { x0: -10, x1: 10, z0: -10, z1: 10 } },
  { id: 'dh_island', bike: true, trail: true, neu: true, gates: 10, name: 'Feuerberg', diff: 'Schwer', at: [-19.06, 63.99], where: 'Landmannalaugar', land: 'Island', theme: 'trail', hint: 'Downhill durch Lava und Moos: bunte Berge, Dampf aus dem Boden, lange Tables', bounds: { x0: -10, x1: 10, z0: -10, z1: 10 } },
  { id: 'dh_fuji', bike: true, trail: true, neu: true, gates: 9, name: 'Kirschblüte', diff: 'Leicht', at: [138.76, 35.5], where: 'Fuji', land: 'Japan', theme: 'trail', hint: 'Downhill unter blühenden Kirschbäumen und durch rote Tore, vor dir der Fuji', bounds: { x0: -10, x1: 10, z0: -10, z1: 10 } },
  { id: 'dh_chile', bike: true, trail: true, neu: true, gates: 9, name: 'Bunte Gassen', diff: 'Mittel', at: [-71.63, -33.04], where: 'Valparaíso', land: 'Chile', theme: 'trail', hint: 'Downhill auf einem breiten Erdweg durch ein Dorf aus bunten Backsteinhäusern, bis hinunter zum Hafen', bounds: { x0: -10, x1: 10, z0: -10, z1: 10 } },
  { id: 'dh_nepal', bike: true, trail: true, neu: true, gates: 10, name: 'Dach der Welt', diff: 'Schwer', at: [83.93, 28.53], where: 'Annapurna', land: 'Nepal', theme: 'trail', hint: 'Downhill im Schnee: lange Hängebrücke, Gebetsfahnen, grosse Drops vor Achttausendern', bounds: { x0: -10, x1: 10, z0: -10, z1: 10 } },
  { id: 'dh_fjord', bike: true, trail: true, neu: true, gates: 9, name: 'Fjordlinie', diff: 'Mittel', at: [13.9, 68.1], where: 'Lofoten', land: 'Norwegen', theme: 'trail', hint: 'Downhill über dem Fjord: Felsen, grosse Drops und ein langer Steg übers Wasser ins Fischerdorf', bounds: { x0: -10, x1: 10, z0: -10, z1: 10 } },
  { id: 'dh_kauai', bike: true, trail: true, neu: true, gates: 9, name: 'Dschungelritt', diff: 'Leicht', at: [-159.55, 22.1], where: 'Kauai', land: 'Hawaii', theme: 'trail', hint: 'Downhill durch den Dschungel: Farne, Wasserfall, Hängebrücke, und am Schluss der Strand', bounds: { x0: -10, x1: 10, z0: -10, z1: 10 } },
  { id: 'dh_maroc', bike: true, trail: true, neu: true, gates: 9, name: 'Lehmstadt', diff: 'Mittel', at: [-7.13, 31.05], where: 'Aït-Ben-Haddou', land: 'Marokko', theme: 'trail', hint: 'Downhill durch eine Stadt aus Lehm, über offene Sanddünen und am Fluss durch die Palmen', bounds: { x0: -10, x1: 10, z0: -10, z1: 10 } },
  { id: 'bikepark', bike: true, name: 'Bikepark', diff: 'Mittel', at: [-122.95, 50.1], where: 'Whistler', land: 'Kanada', theme: 'dirt', hint: 'Dirt Jumps, Slopestyle mit Holzrampen, Pumptrack, Hips und Gaps bis 20 Meter', bounds: { x0: -52, x1: 52, z0: -112, z1: 112 }, rim: [1.7, 1.7, 1.7, 1.7] },
  { id: 'biketut', bike: true, name: 'Bike-Schule', diff: 'Leicht', at: [176.25, -38.15], where: 'Rotorua', land: 'Neuseeland', theme: 'dirt', hint: 'Tutorial fürs Bike: treten, springen, alle Tricks', bounds: { x0: -16, x1: 16, z0: -8, z1: 548 }, rim: [1.7, 1.7, 1.7, 1.7] },
];
MAPS.push({ ...MAPS.find((m) => m.make), id: 'bau2', bike: true }); // the same park for whoever rides the bike
let LAND = null; // open country around the dirt parks
export let TRAIL = null; // the downhill track of the current map
function pickMap() {
  try {
    if (globalThis.__MAP) return globalThis.__MAP;
    const raw = globalThis.localStorage?.getItem('sunsetwhip.v1');
    if (!globalThis.localStorage) return null;
    const sv = JSON.parse(raw || '{}');
    if (!sv.tutV || sv.tutV < 2) return 'tutorial'; // first start (and once after this update): practice park
    return sv.mode === 'bike' ? sv.bmap || 'biketut' : sv.map;
  } catch { return null; }
}
/** the park that was built last, as text */
function savedPark() { try { const s = JSON.parse(globalThis.localStorage?.getItem('sunsetwhip.v1') || '{}'); return s.parks?.[s.parkI || 0]?.c || ''; } catch { return ''; } }
export let MAP = MAPS.find((m) => m.id === pickMap()) || MAPS[0];
export const BOUNDS = { ...MAP.bounds };
// where one can ride: the layout and the strip of floor around it, up to something one can see: a fence, a rope, a wall.
// MAP.rim: how wide that strip is (west, east, south, north), MAP.tall: which of these sides also stop the eye, MAP.round: a round edge, MAP.ring: the tall round wall behind it
export const EDGE = { ...MAP.bounds };
/** from a point to the ellipse a × b round the origin: metres, negative outside; OV gets the way inwards */
export const OV = { x: 0, z: 0 };
export function oval(a, b, x, z) {
  const px = Math.abs(x), pz = Math.abs(z), c = a * a - b * b; let tx = 0.7071, tz = 0.7071;
  for (let i = 0; i < 4; i++) { const ex = c * tx * tx * tx / a, ez = -c * tz * tz * tz / b, r = Math.hypot(a * tx - ex, b * tz - ez), qx = px - ex, qz = pz - ez, q = Math.hypot(qx, qz) || 1e-9; tx = clamp((qx * r / q + ex) / a, 0, 1); tz = clamp((qz * r / q + ez) / b, 0, 1); const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l; }
  const nx = tx / a, nz = tz / b, l = Math.hypot(nx, nz), d = Math.hypot(px - a * tx, pz - b * tz); OV.x = -Math.sign(x) * nx / l; OV.z = -Math.sign(z) * nz / l; return (x / a) ** 2 + (z / b) ** 2 < 1 ? d : -d;
}
/** metres to the visible edge, negative beyond it. MAP.oval: the half axes of an oval edge */
export const toEdge = (x, z) => { const d = Math.min(x - EDGE.x0, EDGE.x1 - x, z - EDGE.z0, EDGE.z1 - z), r = MAP.round || MAP.ring; return MAP.oval ? Math.min(d, oval(...MAP.oval, x, z)) : r ? Math.min(d, r - Math.hypot(x, z)) : d; };
/** past the edge, on maps where one can ride right up to it */
export const beyond = (x, z) => !!(MAP.rim || MAP.ring || MAP.oval) && toEdge(x, z) < 0;
/** beyond a fence, a wall or a hedge: no place for the camera */
export const shut = (x, z) => { const t = MAP.tall; return !!(t && ((t[0] && x < EDGE.x0) || (t[1] && x > EDGE.x1) || (t[2] && z < EDGE.z0) || (t[3] && z > EDGE.z1))) || !!(MAP.ring && Math.hypot(x, z) > (MAP.round ? MAP.round + 0.35 : MAP.ring)) || !!(MAP.oval && (x / (MAP.oval[0] + 0.3)) ** 2 + (z / (MAP.oval[1] + 0.3)) ** 2 > 1); };

// ---------------------------------------------------------------- profiles (1D, along u)
// segments: flat, lin (constant slope angle), arc (circular, slope angle a0 -> a1)
export class Profile {
  constructor(h0 = 0) { this.segs = []; this.len = 0; this.h = h0; this.a = 0; }
  _push(s) { s.s0 = this.len; s.h0 = this.h; this.segs.push(s); this.len += s.len; this.h = s.h1; return this; }
  flat(len, h = this.h) { this.a = 0; return this._push({ t: 'flat', len, h1: h, hs: h }); }
  lin(len, ang) { const h1 = this.h + Math.tan(ang) * len; this.a = ang; return this._push({ t: 'lin', len, ang, h1 }); }
  arc(R, a0, a1) {
    const k = a1 > a0 ? 1 : -1;
    const len = Math.abs(Math.sin(a1) - Math.sin(a0)) * R;
    const h1 = this.h + k * R * (Math.cos(a0) - Math.cos(a1));
    this.a = a1;
    return this._push({ t: 'arc', len, R, a0, a1, k, h1 });
  }
  qpUp(R, H) { return this.arc(R, 0, Math.acos(1 - H / R)); }
  qpDown(R, H) { return this.arc(R, -Math.acos(1 - H / R), 0); }
  jump(h) { this.h = h; return this; } // vertical step (wall)
  seg(u) {
    const S = this.segs;
    if (u < 0 || u > this.len) return null;
    let lo = 0, hi = S.length - 1;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (S[m].s0 <= u) lo = m; else hi = m - 1; }
    return S[lo];
  }
  at(u) {
    const s = this.seg(u); if (!s) return NaN;
    const x = u - s.s0;
    if (s.t === 'flat') return s.hs;
    if (s.t === 'lin') return s.h0 + Math.tan(s.ang) * x;
    const sa = clamp(Math.sin(s.a0) + s.k * x / s.R, -0.99995, 0.99995);
    const ca = Math.sqrt(1 - sa * sa);
    return s.h0 + s.k * s.R * (Math.cos(s.a0) - ca);
  }
  // u samples for meshing (dense on arcs), with both sides of steps
  // miss: how far the straight pieces of an arc may lie off it (instead of a step)
  samples(step = 0.12, miss = 0) {
    const out = [];
    for (const s of this.segs) {
      const n = s.t === 'arc' && miss ? Math.max(3, Math.ceil(Math.abs(s.a1 - s.a0) / (2 * Math.acos(1 - miss / s.R)))) : s.t === 'arc' ? Math.max(3, Math.ceil(s.len / step) + Math.ceil(Math.abs(s.a1 - s.a0) * 18)) : s.t === 'lin' ? Math.max(1, Math.ceil(s.len / 2)) : Math.max(1, Math.ceil(s.len / 2.5));
      for (let i = 0; i <= n; i++) {
        let t = i / n;
        // arcs: sample by angle so steep tops stay smooth
        let u;
        if (s.t === 'arc') {
          const a = s.a0 + (s.a1 - s.a0) * t;
          u = s.s0 + Math.abs(Math.sin(a) - Math.sin(s.a0)) * s.R;
        } else u = s.s0 + s.len * t;
        const h = i === 0 ? s.h0 : i === n ? s.h1 : this.at(u);
        out.push({ u, h });
      }
    }
    // dedupe identical consecutive (keep steps: same u, different h)
    const r = [];
    for (const p of out) {
      const q = r[r.length - 1];
      if (q && Math.abs(q.u - p.u) < 1e-6 && Math.abs(q.h - p.h) < 1e-6) continue;
      r.push(p);
    }
    return r;
  }
}

// ---------------------------------------------------------------- obstacles
export const OBS = [];
export const RAILS = [];
export const ZONES = [];
// solid props the rider cannot pass through: circles {x,z,r,h} and capsules {ax,az,bx,bz,r,y0,y1}
export const SOLIDS = [];
export const GUARDS = []; // bars of the railings on the decks, only in the way of a camera: { ax, az, bx, bz, ya, yb }
export function addSolid(o) {
  const b = EDGE, m = MAP.rim ? 1.5 : 3;
  const x = o.x ?? (o.ax + o.bx) / 2, z = o.z ?? (o.az + o.bz) / 2;
  if (x < b.x0 - m || x > b.x1 + m || z < b.z0 - m || z > b.z1 + m) return; // the rider never gets there
  SOLIDS.push(o); sgrid = null;
}
// only the props around a point: a forest has thousands
let sgrid = null; const SC = 6, NONE = [];
function solidGrid() {
  sgrid = new Map(); sgrid.n = SOLIDS.length;
  for (const o of SOLIDS) { const r = o.r + 1.2, x0 = o.x !== undefined ? o.x - r : Math.min(o.ax, o.bx) - r, x1 = o.x !== undefined ? o.x + r : Math.max(o.ax, o.bx) + r, z0 = o.z !== undefined ? o.z - r : Math.min(o.az, o.bz) - r, z1 = o.z !== undefined ? o.z + r : Math.max(o.az, o.bz) + r;
    for (let i = Math.floor(x0 / SC); i <= Math.floor(x1 / SC); i++) for (let j = Math.floor(z0 / SC); j <= Math.floor(z1 / SC); j++) { const k = i * 4096 + j; const l = sgrid.get(k); if (l) l.push(o); else sgrid.set(k, [o]); } }
}
export function solidsNear(x, z) { if (!sgrid || sgrid.n !== SOLIDS.length) solidGrid(); return sgrid.get(Math.floor(x / SC) * 4096 + Math.floor(z / SC)) || NONE; }
// upright faces (houses, box sides, ramp backs): everything whose edge can stand higher than a rider's knees
let wgrid = null;
export function wallsNear(x, z) {
  if (!wgrid || wgrid.n !== OBS.length || wgrid.map !== MAP.id) { wgrid = new Map(); wgrid.n = OBS.length; wgrid.map = MAP.id;
    for (const o of OBS) if (o.kind === 'ramp' || o.kind === 'box' || o.kind === 'stairs') { let H = 0; for (let i = 0; i <= 24; i++) H = Math.max(H, o.h(o.u0 + 1e-4 + (o.u1 - o.u0 - 2e-4) * i / 24, 0) || 0); if (H < 0.9) continue; const b = o.bb;
      for (let i = Math.floor((b.x0 - 1.3) / SC); i <= Math.floor((b.x1 + 1.3) / SC); i++) for (let j = Math.floor((b.z0 - 1.3) / SC); j <= Math.floor((b.z1 + 1.3) / SC); j++) { const k = i * 4096 + j, l = wgrid.get(k); if (l) l.push(o); else wgrid.set(k, [o]); } } }
  return wgrid.get(Math.floor(x / SC) * 4096 + Math.floor(z / SC)) || NONE;
}
const GRID = 8;
let GX0, GZ0, GW, GH, cells;
function grid() {
  const e = MAP.rim || [0, 0, 0, 0]; EDGE.x0 = BOUNDS.x0 - e[0]; EDGE.x1 = BOUNDS.x1 + e[1]; EDGE.z0 = BOUNDS.z0 - e[2]; EDGE.z1 = BOUNDS.z1 + e[3];
  GX0 = BOUNDS.x0 - 8; GZ0 = BOUNDS.z0 - 8;
  GW = Math.ceil((BOUNDS.x1 - BOUNDS.x0 + 16) / GRID); GH = Math.ceil((BOUNDS.z1 - BOUNDS.z0 + 16) / GRID);
  cells = Array.from({ length: GW * GH }, () => []);
}
grid();

function frame(o) {
  const yaw = o.yaw || 0;
  o.fx = Math.sin(yaw); o.fz = Math.cos(yaw);      // +u
  o.rx = Math.cos(yaw); o.rz = -Math.sin(yaw);     // +v
  o.toLocal = (x, z) => { const dx = x - o.x, dz = z - o.z; return [dx * o.fx + dz * o.fz, dx * o.rx + dz * o.rz]; };
  o.toWorld = (u, v) => [o.x + u * o.fx + v * o.rx, o.z + u * o.fz + v * o.rz];
}
function register(o) {
  OBS.push(o);
  const b = o.bb;
  for (let gx = Math.floor((b.x0 - GX0) / GRID); gx <= Math.floor((b.x1 - GX0) / GRID); gx++)
    for (let gz = Math.floor((b.z0 - GZ0) / GRID); gz <= Math.floor((b.z1 - GZ0) / GRID); gz++)
      if (gx >= 0 && gz >= 0 && gx < GW && gz < GH) cells[gz * GW + gx].push(o);
  return o;
}
function rectBB(o, u0, u1, v0, v1) {
  const pts = [o.toWorld(u0, v0), o.toWorld(u1, v0), o.toWorld(u0, v1), o.toWorld(u1, v1)];
  o.bb = { x0: Math.min(...pts.map((p) => p[0])), x1: Math.max(...pts.map((p) => p[0])), z0: Math.min(...pts.map((p) => p[1])), z1: Math.max(...pts.map((p) => p[1])) };
}

// rails: polyline of world points {x,y,z} (y = grind height)
export function addRail(pts, type = 'rail', w = 0.05, extra = {}) {
  const seg = []; let s = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const len = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
    if (len < 1e-4) continue;
    seg.push({ a, b, len, s0: s, dx: (b.x - a.x) / len, dy: (b.y - a.y) / len, dz: (b.z - a.z) / len });
    s += len;
  }
  const r = { pts, seg, len: s, type, w, ...extra };
  if (type === 'rail') for (const g of seg) SOLIDS.push({ ax: g.a.x, az: g.a.z, bx: g.b.x, bz: g.b.z, r: 0.06, ya: g.a.y, yb: g.b.y, rail: true });
  r.x0 = Math.min(...pts.map((p) => p.x)); r.x1 = Math.max(...pts.map((p) => p.x));
  r.z0 = Math.min(...pts.map((p) => p.z)); r.z1 = Math.max(...pts.map((p) => p.z));
  RAILS.push(r);
  return r;
}
export function railPoint(r, s, out) {
  if (r.closed) { s = ((s % r.len) + r.len) % r.len; } else s = clamp(s, 0, r.len);
  for (const g of r.seg) {
    if (s <= g.s0 + g.len + 1e-6) {
      const t = s - g.s0;
      out.x = g.a.x + g.dx * t; out.y = g.a.y + g.dy * t; out.z = g.a.z + g.dz * t;
      return g;
    }
  }
  const g = r.seg[r.seg.length - 1];
  out.x = g.b.x; out.y = g.b.y; out.z = g.b.z; return g;
}
export function railClosest(r, x, z) {
  let best = null;
  for (const g of r.seg) {
    const ax = g.a.x, az = g.a.z, vx = g.b.x - ax, vz = g.b.z - az, L2 = vx * vx + vz * vz;
    let t = L2 > 0 ? ((x - ax) * vx + (z - az) * vz) / L2 : 0; t = clamp(t, 0, 1);
    const px = ax + vx * t, pz = az + vz * t, d = Math.hypot(x - px, z - pz);
    if (!best || d < best.d) best = { d, s: g.s0 + g.len * t, y: g.a.y + (g.b.y - g.a.y) * t, seg: g };
  }
  return best;
}

// profile ramp extruded across width w. Copings at given u positions.
function ramp({ x, z, yaw = 0, w, prof, mat = 'concrete', copings = [], name, sides = true, paint = null, metal = false }) {
  const o = { kind: 'ramp', x, z, yaw, w, prof, mat, name, sides, paint, metal };
  frame(o);
  o.u0 = 0; o.u1 = prof.len; o.v0 = -w / 2; o.v1 = w / 2;
  rectBB(o, 0, prof.len, -w / 2, w / 2);
  o.h = (u, v) => (v < -w / 2 || v > w / 2 ? NaN : prof.at(u));
  o.copings = [];
  for (const u of copings) {
    const h = prof.at(Math.min(u, prof.len - 1e-4));
    const a = o.toWorld(u, -w / 2), b = o.toWorld(u, w / 2);
    const r = addRail([{ x: a[0], y: h, z: a[1] }, { x: b[0], y: h, z: b[1] }], 'coping', 0.06);
    o.copings.push({ u, h, r });
  }
  return register(o);
}
// raised box (ledge, manual pad, platform). top height linear from hA (u=-L/2) to hB (u=+L/2). base: the height of the deck it stands on
function box({ x, z, yaw = 0, L, W, hA, hB = hA, mat = 'concrete', edges = [], name, curb = null, rail = false, fac = 0, base = 0 }) {
  const o = { kind: 'box', x, z, yaw, L, W, hA, hB, mat, name, curb, fac, base };
  frame(o);
  o.u0 = -L / 2; o.u1 = L / 2; o.v0 = -W / 2; o.v1 = W / 2;
  rectBB(o, -L / 2, L / 2, -W / 2, W / 2);
  o.h = (u, v) => (u < -L / 2 || u > L / 2 || v < -W / 2 || v > W / 2 ? NaN : lerp(hA, hB, (u + L / 2) / L));
  o.edges = [];
  for (const e of edges) {
    const v = e === 'l' ? -W / 2 + 0.03 : W / 2 - 0.03;
    const a = o.toWorld(-L / 2, v), b = o.toWorld(L / 2, v);
    const r = addRail([{ x: a[0], y: hA, z: a[1] }, { x: b[0], y: hB, z: b[1] }], 'ledge', 0.08);
    o.edges.push({ v, r });
  }
  return register(o);
}
// stairs going down along +u from height H at u=0 to 0 at u=n*tread
function stairs({ x, z, yaw = 0, n, H, tread, W, name }) {
  const riser = H / n;
  const o = { kind: 'stairs', x, z, yaw, n, H, tread, W, riser, name, mat: 'concrete' };
  frame(o);
  o.u0 = 0; o.u1 = n * tread; o.v0 = -W / 2; o.v1 = W / 2;
  rectBB(o, 0, n * tread, -W / 2, W / 2);
  o.h = (u, v) => {
    if (u < 0 || u > n * tread || v < -W / 2 || v > W / 2) return NaN;
    const k = Math.min(n, Math.floor(u / tread) + 1);
    return H - k * riser;
  };
  return register(o);
}
// pyramid / funbox frustum: flat top (L x W) with banks of run 'run' on all sides
function pyramid({ x, z, yaw = 0, L, W, H, run, name, mat = 'concrete' }) {
  const o = { kind: 'pyramid', x, z, yaw, L, W, H, run, name, mat };
  frame(o);
  const hu = L / 2 + run, hv = W / 2 + run;
  o.u0 = -hu; o.u1 = hu; o.v0 = -hv; o.v1 = hv;
  rectBB(o, -hu, hu, -hv, hv);
  o.h = (u, v) => {
    const d = Math.min(hu - Math.abs(u), hv - Math.abs(v));
    if (d < 0) return NaN;
    return Math.min(H, d / run * H);
  };
  return register(o);
}
// a low round dome one can ride over: a cap cut from a ball; base: the height of the deck it stands on
function dome({ x, z, R, H, base = 0, name = 'Kuppel', mat = 'concrete' }) {
  const S = (R * R + H * H) / (2 * H), o = { kind: 'dome', x, z, yaw: 0, R, H, S, base, name, mat };
  frame(o); o.u0 = o.v0 = -R; o.u1 = o.v1 = R; rectBB(o, -R, R, -R, R);
  o.h = (u, v) => { const d = u * u + v * v; return d > R * R ? NaN : base + Math.sqrt(S * S - d) - S + H; };
  return register(o);
}
// dug bowl from a smooth closed outline
function bowl({ pts, depth, R, name, deepAxis = null, depthPts = null }) {
  const o = { kind: 'bowl', pts, R, name, mat: 'concrete' };
  const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]);
  o.bb = { x0: Math.min(...xs) - 0.5, x1: Math.max(...xs) + 0.5, z0: Math.min(...zs) - 0.5, z1: Math.max(...zs) + 0.5 };
  o.depthAt = (x, z) => {
    if (depthPts) {
      // smooth blend of depths placed in the lobes and necks
      let sw = 0, sd = 0;
      for (const [px, pz, d] of depthPts) { const w = 1 / (((x - px) ** 2 + (z - pz) ** 2) + 9) ** 1.5; sw += w; sd += w * d; }
      return sd / sw;
    }
    if (!deepAxis) return depth[0];
    const [ax, az, bx, bz] = deepAxis;
    const t = ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2);
    return lerp(depth[0], depth[1], smoothstep(0.15, 0.85, t));
  };
  const n = pts.length;
  o.dist = (x, z) => {
    let best = 1e9, inside = false;
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const [ax, az] = pts[j], [bx, bz] = pts[i];
      if ((bz > z) !== (az > z) && x < (ax - bx) * (z - bz) / (az - bz) + bx) inside = !inside;
      const vx = bx - ax, vz = bz - az, L2 = vx * vx + vz * vz;
      const t = clamp(((x - ax) * vx + (z - az) * vz) / L2, 0, 1);
      const dx = x - ax - vx * t, dz = z - az - vz * t, d = dx * dx + dz * dz;
      if (d < best) best = d;
    }
    return inside ? Math.sqrt(best) : -Math.sqrt(best);
  };
  o.hw = (x, z) => {
    if (x < o.bb.x0 || x > o.bb.x1 || z < o.bb.z0 || z > o.bb.z1) return NaN;
    const d = o.dist(x, z);
    if (d <= 0) return NaN;
    const D = o.depthAt(x, z), Rr = Math.max(R, D / 0.93);
    const Lt = Math.sqrt(Rr * Rr - (Rr - D) * (Rr - D));
    if (d >= Lt) return -D;
    const s = Lt - d;
    return -D + (Rr - Math.sqrt(Math.max(0, Rr * Rr - s * s)));
  };
  const cp = pts.map(([x, z]) => ({ x, y: 0, z })); cp.push({ ...cp[0] });
  o.coping = addRail(cp, 'coping', 0.06, { closed: true });
  OBS.push(o); // registered below with bowls list
  const b = o.bb;
  for (let gx = Math.floor((b.x0 - GX0) / GRID); gx <= Math.floor((b.x1 - GX0) / GRID); gx++)
    for (let gz = Math.floor((b.z0 - GZ0) / GRID); gz <= Math.floor((b.z1 - GZ0) / GRID); gz++)
      if (gx >= 0 && gz >= 0 && gx < GW && gz < GH) cells[gz * GW + gx].push(o);
  return o;
}
/** a wall one can ride up all round the place: an ellipse a × b of coping, a transition inside, a deck of height H outside */
export const RINGS = [];
function ringWall({ a, b, R = 3, H = 2.4, name = 'Rand' }) {
  const L = Math.sqrt(R * R - (R - H) ** 2), in2 = (1 - L / b) ** 2, n = 200, o = { kind: 'ring', a, b, R, H, L, name, bb: { x0: -a - 9, x1: a + 9, z0: -b - 9, z1: b + 9 } };
  o.pts = Array.from({ length: n }, (_, i) => [Math.cos(i / n * Math.PI * 2) * a, Math.sin(i / n * Math.PI * 2) * b]); o.dist = (x, z) => oval(a, b, x, z);
  o.hw = (x, z) => { const k = (x / a) ** 2 + (z / b) ** 2; if (k < in2) return 0; if (k >= 1) return H; const s = L - oval(a, b, x, z); return s > 0 ? R - Math.sqrt(R * R - s * s) : 0; };
  const cp = o.pts.map(([x, z]) => ({ x, y: H, z })); cp.push({ ...cp[0] }); o.coping = addRail(cp, 'coping', 0.06, { closed: true }); RINGS.push(o); for (const c of cells) c.push(o); return o;
}
// closed Catmull-Rom outline
function outline(ctrl, per = 26) {
  const n = ctrl.length, out = [];
  for (let i = 0; i < n; i++) {
    const p0 = ctrl[(i - 1 + n) % n], p1 = ctrl[i], p2 = ctrl[(i + 1) % n], p3 = ctrl[(i + 2) % n];
    for (let k = 0; k < per; k++) {
      const t = k / per, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  return out;
}

// ---------------------------------------------------------------- queries
export function heightAt(x, z) {
  if (TRAIL) return TRAIL.height(x, z);
  if (LAND && (x < BOUNDS.x0 || x > BOUNDS.x1 || z < BOUNDS.z0 || z > BOUNDS.z1)) return LAND(x, z);
  const gx = Math.floor((x - GX0) / GRID), gz = Math.floor((z - GZ0) / GRID);
  if (gx < 0 || gz < 0 || gx >= GW || gz >= GH) return 0;
  const list = cells[gz * GW + gx];
  let hi = 0, lo = 0;
  for (let i = 0; i < list.length; i++) {
    const o = list[i];
    if (x < o.bb.x0 || x > o.bb.x1 || z < o.bb.z0 || z > o.bb.z1) continue;
    if (o.kind === 'bowl') { const h = o.hw(x, z); if (h < lo) lo = h; continue; }
    if (o.kind === 'ring') { const h = o.hw(x, z); if (h > hi) hi = h; continue; }
    const [u, v] = o.toLocal(x, z);
    const h = o.h(u, v);
    if (h > hi) hi = h;
  }
  return lo < 0 ? lo : hi;
}
const E = 0.03;
export function normalAt(x, z, out) {
  const hx = heightAt(x + E, z) - heightAt(x - E, z);
  const hz = heightAt(x, z + E) - heightAt(x, z - E);
  out.set(-hx, 2 * E, -hz).normalize();
  return out;
}
export function slopeAt(x, z) {
  const hx = (heightAt(x + E, z) - heightAt(x - E, z)) / (2 * E);
  const hz = (heightAt(x, z + E) - heightAt(x, z - E)) / (2 * E);
  return Math.hypot(hx, hz);
}
export function zoneName(x, z) {
  for (const zn of ZONES) if (x >= zn.x0 && x <= zn.x1 && z >= zn.z0 && z <= zn.z1) return zn.name;
  return MAP.theme === 'harbor' || MAP.theme === 'beach' ? 'Promenade' : MAP.name;
}


// ---------------------------------------------------------------- layout helpers
const D2R = Math.PI / 180;
export const KICKERS = []; // { o, u, land, target } launch lips with speed assist
export const MEGA = {};
export const LINES = []; // lines of jumps on scaffolding: { o, lips, slopes, J, boards, deck, back } (scaffold.js draws them)
export const SPAWNS = [];
export const TUTORIAL = [];
const lt = (R, H) => Math.sqrt(R * R - (R - H) ** 2);
const drop = (R, a) => R * (1 - Math.cos(a));

function quarter({ x, z, yaw = 0, w, R = 2.8, H = 2.2, deck = 1.6, name = 'Quarter', mat = 'concrete' }) {
  const o = ramp({ x, z, yaw, w, prof: new Profile(0).qpUp(R, H).flat(deck), name, mat, copings: [lt(R, H)] }); o.quarter = true; return o; // quarter: the camera films it from the side
}
function bankUp({ x, z, yaw = 0, w, H, run, deck = 0.01, name = 'Bank' }) {
  return ramp({ x, z, yaw, w, prof: new Profile(0).lin(run, Math.atan(H / run)).flat(deck, H), name });
}
// kicker -> flat table -> landing slope
function tabletop({ x, z, yaw = 0, w, R, ang, table, down, name = 'Kicker', mat = 'concrete' }) {
  const p = new Profile(0).arc(R, 0, ang * D2R);
  const uLip = p.len, hk = p.h;
  if (!MAP.bike) { table = Math.min(table, hk < 1.2 ? 4.6 : 6.2); down = Math.min(down, hk < 1.5 ? 23 : 25); } // as far as a scooter flies by itself at 30 to 35 km/h
  p.flat(table, hk);
  const dl = hk / Math.tan(down * D2R);
  p.lin(dl, -down * D2R).flat(0.01, 0);
  const o = ramp({ x, z, yaw, w, prof: p, name, mat });
  KICKERS.push({ o, u: uLip, land: o, target: uLip + table + dl * 0.4 });
  return o;
}
// a line on scaffolding: low boards on both sides, with gaps at the lips and where it lies on the ground, and a railing round the top. Nobody rolls off the edge
export const BOARD = 0.46; // height of these boards
function edges(L) {
  const { o, deck } = L, p = o.prof, hw = o.w / 2 - 0.05, top = p.at(0.1), bar = (u0, v0, u1, v1, y0, y1) => { const [ax, az] = o.toWorld(u0, v0), [bx, bz] = o.toWorld(u1, v1); addSolid({ ax, az, bx, bz, r: 0.04, y0, y1 }); };
  const cut = [deck, ...L.J.flatMap((j, i) => [...(i && p.at(j.z0 + 0.2) < 0.02 ? [j.z0 - 0.7, j.a + 0.9] : []), j.u - 0.7, j.u + 1.1]), p.len - 1.6];
  L.boards = []; for (let i = 0; i < cut.length; i += 2) L.boards.push([cut[i], cut[i + 1]]);
  for (const [a, b] of L.boards) { const n = Math.ceil((b - a) / 1.6); for (let k = 0; k < n; k++) { const u0 = a + (b - a) * k / n, u1 = a + (b - a) * (k + 1) / n, h0 = p.at(u0), h1 = p.at(u1); for (const v of [-hw, hw]) bar(u0, v, u1, v, Math.min(h0, h1) - 0.4, Math.min(h0, h1) + BOARD); } }
  for (const [u0, v0, u1, v1] of [[0.06, -hw, deck, -hw], [0.06, hw, deck, hw], [0.06, -hw, 0.06, hw]]) bar(u0, v0, u1, v1, top - 0.4, top + 1.08);
  LINES.push(L); return L;
}
/** the giant line for the other parks, small: down from a tower, then one to three tables as long as the pace carries him. Between them it lies on the ground, there one can cross. He starts on top; whoever rides back through the gate behind the last landing stands there again */
function smallLine({ x, z, yaw = 0, w = 5, n = 2, top = 5.2, hint, col = 0xf2d3a0, gate = 5, first = 12 }) {
  const deck = 4.4, p = new Profile(top).flat(deck + 0.4), lips = [], slopes = [], J = [], down = (deg, r0, r1) => { const a = deg * D2R; p.arc(r0, 0, -a).lin((p.h - drop(r1, a)) / Math.tan(a), -a).arc(r1, -a, 0); };
  down(44, 4.5, 9);
  for (const [run, R, ang, table, deg, r0, r1] of [[1.6, 8.5, 35, first, 27, 4, 8], [3.2, 8.5, 34, 10.2, 27, 4, 8], [3.2, 8.5, 34, 10.2, 27, 4, 8]].slice(0, n)) {
    const z0 = p.len; p.flat(run, 0); const a = p.len; p.arc(R, 0, ang * D2R); const u = p.len; lips.push(u); p.flat(table); const e = p.len; slopes.push(e + r0 * Math.sin(deg * D2R) + 0.4); down(deg, r0, r1); J.push({ name: 'Riesenschanzen', u, table, low: 0, z0, a, e }); }
  p.flat(0.01, 0); const o = tint(ramp({ x, z, yaw, w, prof: p, name: 'Riesenschanze', mat: 'wood' }), col); o.open = true; o.fast = 11.6; for (const j of J) KICKERS.push({ o, u: j.u, land: o, target: j.e + 2.5, mega: true });
  edges({ o, lips, slopes, J, deck, start: 3.9, back: 10.4 }); const at = (u, v) => o.toWorld(u, v), [sx, sz] = at(3.9, 0), // start: far enough from the back for the camera to stand on the tower too
    c = [at(0, -w / 2), at(p.len + 1, w / 2), at(0, w / 2), at(p.len + 1, -w / 2)], X = c.map((q) => q[0]), Z = c.map((q) => q[1]);
  ZONES.unshift({ name: 'Riesenschanzen', x0: Math.min(...X), x1: Math.max(...X), z0: Math.min(...Z), z1: Math.max(...Z) }); SPAWNS.splice(1, 0, { id: 'schanzen', name: 'Riesenschanzen', hint: hint || `${Math.round(top)} m Turm, ${['', 'ein grosser Satz', 'zwei grosse Sätze', 'drei grosse Sätze'][n]}`, x: sx, z: sz, yaw });
  MAP.lifts = [...(MAP.id === 'big' ? MAP.lifts : []), [...at(p.len + gate, 0), yaw, 'schanzen', w / 2 + 0.7, -1]]; return o;
}
// stair set going down along +u from a platform of height H, optional handrails
function stairSet({ x, z, yaw = 0, n, H, tread, W, rails = true, name = 'Treppe', railColor = null }) {
  const o = stairs({ x, z, yaw, n, H, tread, W, name });
  if (rails) {
    const L = n * tread;
    for (const sd of [-1, 1]) {
      const v = sd * (W / 2 + 0.35);
      const P4 = [[-1.4, H + 0.86], [-0.1, H + 0.86], [L - 0.1, 0.91], [L + 0.7, 0.86]].map(([u, y]) => { const [wx, wz] = o.toWorld(u, v); return { x: wx, y, z: wz }; });
      addRail(P4, 'rail', 0.05, { handrail: true, color: railColor });
    }
  }
  return o;
}
function flatRail(ax, az, bx, bz, y = 0.42, color = null) { return addRail([{ x: ax, y, z: az }, { x: bx, y, z: bz }], 'rail', 0.04, { color }); }
const tint = (o, c) => { o.tint = c; return o; };
// bank -> platform with a ledge -> stairs with handrails: one compact street line
function streetBlock({ x, z, yaw = 0, L = 6, W = 5, H = 0.9, n = 3, col = 0xe8d3b0, rail = 0xf2c014, mat = 'concrete' }) {
  const s = Math.sin(yaw), c = Math.cos(yaw), at = (u, v) => ({ x: x + u * s + v * c, z: z + u * c - v * s }), run = H * 4.4;
  tint(box({ x, z, yaw, L, W, hA: H, mat, name: 'Block' }), col);
  tint(ramp({ ...at(-L / 2 - run + 0.02, 0), yaw, w: W, prof: new Profile(0).lin(run, Math.atan(H / run)).flat(0.01, H), name: 'Bank', mat }), col);
  stairSet({ ...at(L / 2, 0), yaw, n, H, tread: 0.42, W: W - 1.4, railColor: rail });
  box({ ...at(0, W / 2 - 0.45), yaw, L: L - 0.6, W: 0.6, hA: H + 0.38, edges: ['l', 'r'], curb: 'red' });
}
function ledge(x, z, yaw, L, curb = 'yellow', h = 0.45) { return box({ x, z, yaw, L, W: 0.7, hA: h, edges: ['l', 'r'], curb }); }
function spawn(id, name, hint, x, z, yaw) { SPAWNS.push({ id, name, hint, x, z, yaw }); }
function zone(name, x0, x1, z0, z1) { ZONES.push({ name, x0, x1, z0, z1 }); }
// open centerline -> closed channel outline (snake run, ditch)
function channel(cl, hw, per = 12) {
  const n = cl.length, c = [];
  for (let i = 0; i < n - 1; i++) {
    const p0 = cl[Math.max(0, i - 1)], p1 = cl[i], p2 = cl[i + 1], p3 = cl[Math.min(n - 1, i + 2)];
    for (let k = 0; k < per; k++) {
      const t = k / per, t2 = t * t, t3 = t2 * t;
      const f = (a, b, cc, d) => 0.5 * (2 * b + (-a + cc) * t + (2 * a - 5 * b + 4 * cc - d) * t2 + (-a + 3 * b - 3 * cc + d) * t3);
      c.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  c.push(cl[n - 1]);
  const L = [], Rr = [];
  for (let i = 0; i < c.length; i++) {
    const a = c[Math.max(0, i - 1)], b = c[Math.min(c.length - 1, i + 1)];
    let dx = b[0] - a[0], dz = b[1] - a[1]; const l = Math.hypot(dx, dz); dx /= l; dz /= l;
    L.push([c[i][0] - dz * hw, c[i][1] + dx * hw]); Rr.push([c[i][0] + dz * hw, c[i][1] - dx * hw]);
  }
  const cap = (p, dir, from) => {
    const out = [];
    for (let k = 1; k < 8; k++) { const a = from + (k / 8) * Math.PI; out.push([p[0] + Math.cos(a) * hw, p[1] + Math.sin(a) * hw]); }
    return out;
  };
  const e = c[c.length - 1], e0 = c[c.length - 2], s = c[0], s1 = c[1];
  const ae = Math.atan2(L[L.length - 1][1] - e[1], L[L.length - 1][0] - e[0]);
  const as = Math.atan2(Rr[0][1] - s[1], Rr[0][0] - s[0]);
  // caps: rotate from the left side around the end to the right side (and back at the start)
  const capE = []; for (let k = 1; k < 8; k++) { const a = ae - (k / 8) * Math.PI; capE.push([e[0] + Math.cos(a) * hw, e[1] + Math.sin(a) * hw]); }
  const capS = []; for (let k = 1; k < 8; k++) { const a = as - (k / 8) * Math.PI; capS.push([s[0] + Math.cos(a) * hw, s[1] + Math.sin(a) * hw]); }
  return [...L, ...capE, ...Rr.reverse(), ...capS];
}

// smooth union of discs and capsules -> closed outline (marching squares), for connected bowl landscapes
function blobOutline(prims, k = 2.2, step = 0.5) {
  const sdf = (x, z) => {
    let acc = -1e9;
    for (const p of prims) {
      let d;
      if (p.length === 3) d = p[2] - Math.hypot(x - p[0], z - p[1]);
      else {
        const [ax, az, bx, bz, r] = p; const vx = bx - ax, vz = bz - az;
        const t = clamp(((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz), 0, 1);
        d = r - Math.hypot(x - ax - vx * t, z - az - vz * t);
      }
      // polynomial smooth max: only blends shapes that come within k of each other
      const h = Math.max(k - Math.abs(acc - d), 0) / k;
      acc = Math.max(acc, d) + h * h * k * 0.25;
    }
    return acc;
  };
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
  for (const p of prims) {
    const r = p.length === 3 ? p[2] : p[4];
    const xs = p.length === 3 ? [p[0]] : [p[0], p[2]], zs = p.length === 3 ? [p[1]] : [p[1], p[3]];
    for (const v of xs) { x0 = Math.min(x0, v - r - 6); x1 = Math.max(x1, v + r + 6); }
    for (const v of zs) { z0 = Math.min(z0, v - r - 6); z1 = Math.max(z1, v + r + 6); }
  }
  const nx = Math.ceil((x1 - x0) / step) + 1, nz = Math.ceil((z1 - z0) / step) + 1;
  const F = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) F[j * nx + i] = sdf(x0 + i * step, z0 + j * step);
  const segs = new Map(); const key = (p) => `${p[0].toFixed(4)},${p[1].toFixed(4)}`;
  const edgePt = (i0, j0, i1, j1) => { const a = F[j0 * nx + i0], b = F[j1 * nx + i1], t = a / (a - b); return [x0 + (i0 + (i1 - i0) * t) * step, z0 + (j0 + (j1 - j0) * t) * step]; };
  const add = (p, q) => {
    const kp = key(p), kq = key(q);
    if (!segs.has(kp)) segs.set(kp, { p, n: [] });
    if (!segs.has(kq)) segs.set(kq, { p: q, n: [] });
    segs.get(kp).n.push(kq); segs.get(kq).n.push(kp);
  };
  for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const c = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]];
    const ins = c.map(([a, b]) => F[b * nx + a] > 0);
    const pts = [];
    for (let e = 0; e < 4; e++) { const A = c[e], B = c[(e + 1) % 4]; if (ins[e] !== ins[(e + 1) % 4]) pts.push(edgePt(A[0], A[1], B[0], B[1])); }
    if (pts.length === 2) add(pts[0], pts[1]);
    else if (pts.length === 4) { add(pts[0], pts[1]); add(pts[2], pts[3]); }
  }
  const seen = new Set(); let best = [];
  for (const [k0] of segs) {
    if (seen.has(k0)) continue;
    const loop = []; let cur = k0, prev = null;
    while (cur && !seen.has(cur)) { seen.add(cur); const node = segs.get(cur); loop.push(node.p); const nxt = node.n.find((q) => q !== prev && !seen.has(q)); prev = cur; cur = nxt; }
    if (loop.length > best.length) best = loop;
  }
  const out = []; let acc = 0;
  for (let i = 0; i < best.length; i++) {
    const a = best[i], b = best[(i + 1) % best.length];
    if (i === 0 || acc >= 0.7) { out.push(a); acc = 0; }
    acc += Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  return out;
}

// ---------------------------------------------------------------- maps
const BUILD = {};

BUILD.park = () => {
  // west: bowl with a pocket and a small cradle, all one connected pool of concrete
  const prims = [[-36, -16, 9], [-38, 14, 7], [-35, -6, -37, 7, 2.4], [-22, -28, 4], [-29, -22, -22, -28, 2.2]];
  bowl({ pts: blobOutline(prims, 3.0), R: 3.0, name: 'Sunset Bowl', depth: [2.4], depthPts: [[-36, -16, 2.9], [-38, 14, 2.1], [-35, 0, 1.4], [-22, -27, 1.5], [-26, -23, 1.3]] });
  // centre: plateau with transitions, stairs, bank and a ledge on top, all joined
  tint(box({ x: 12, z: 0, yaw: Math.PI / 2, L: 16, W: 12, hA: 1.2, name: 'Plateau' }), 0xf2d3a0);
  tint(ramp({ x: 12, z: 8.4, yaw: Math.PI, w: 16, prof: new Profile(0).qpUp(3.0, 1.2).flat(0.01, 1.2), name: 'Transition' }), 0x9fd0e6);
  tint(ramp({ x: 1.6, z: 0, yaw: Math.PI / 2, w: 12, prof: new Profile(0).qpUp(3.0, 1.2).flat(0.01, 1.2), name: 'Transition' }), 0x9fd0e6);
  stairSet({ x: 9, z: -6, yaw: Math.PI, n: 3, H: 1.2, tread: 0.45, W: 6 });
  ramp({ x: 16.5, z: -6, yaw: Math.PI, w: 7, prof: new Profile(1.2).lin(5, -Math.atan(1.2 / 5)).flat(0.01, 0), name: 'Bank' });
  ramp({ x: 20, z: 0, yaw: Math.PI / 2, w: 12, prof: new Profile(1.2).lin(3.4, -Math.atan(1.2 / 3.4)).flat(0.01, 0), name: 'Bank' });
  box({ x: 12, z: 3, yaw: Math.PI / 2, L: 9, W: 0.6, hA: 1.65, edges: ['l', 'r'], curb: 'yellow' });
  flatRail(5.5, -3, 11, -3, 1.62);
  // north: roller line into a miniramp, quarter wall behind
  {
    const p = new Profile(0);
    for (let i = 0; i < 3; i++) p.arc(4, 0, 20 * D2R).arc(4, 20 * D2R, -20 * D2R).arc(4, -20 * D2R, 0);
    p.flat(0.01, 0);
    tint(ramp({ x: -14, z: 26, yaw: Math.PI / 2, w: 4, prof: p, name: 'Rollers' }), 0x2b62a4);
  }
  ramp({ x: 22, z: 24, yaw: Math.PI / 2, w: 9, prof: new Profile(1.55).flat(2.2).qpDown(2.3, 1.55).flat(5).qpUp(2.3, 1.55).flat(2.2), name: 'Miniramp', copings: [2.2, 2.2 + lt(2.3, 1.55) * 2 + 5] });
  tint(quarter({ x: 32, z: 36.5, yaw: 0, w: 32 }), 0xf4b6a0);
  tint(quarter({ x: 44, z: 0, yaw: Math.PI / 2, w: 50, R: 3.2, H: 2.8, name: 'Big Quarter' }), 0x9fd0e6);
  tint(quarter({ x: 13, z: -36, yaw: Math.PI, w: 54 }), 0xf4b6a0);
  // signature: a shipping container you ride over, bank up, grind the edges, bank down
  tint(box({ x: -2, z: -27, yaw: Math.PI / 2, L: 12.2, W: 2.45, hA: 2.6, edges: ['l', 'r'], name: 'Container' }), 0xd7263d);
  tint(ramp({ x: -15.1, z: -27, yaw: Math.PI / 2, w: 2.45, prof: new Profile(0).lin(7, Math.atan(2.6 / 7)).flat(0.01, 2.6), name: 'Bank' }), 0x9fd0e6);
  tint(ramp({ x: 11.1, z: -27, yaw: -Math.PI / 2, w: 2.45, prof: new Profile(0).lin(7, Math.atan(2.6 / 7)).flat(0.01, 2.6), name: 'Bank' }), 0x9fd0e6);
  // south-east: table and a volcano
  tint(tabletop({ x: 30, z: -26, yaw: 0, w: 5, R: 5.8, ang: 35, table: 4.8, down: 26 }), 0xf2d3a0);
  pyramid({ x: 34, z: 8, L: 1, W: 1, H: 0.9, run: 2.6, name: 'Volcano' });
  // east: hip box with a ledge on top, bank-to-bank with the plateau
  pyramid({ x: 32, z: -6, L: 4, W: 6, H: 0.9, run: 3, name: 'Hip Box' });
  box({ x: 32, z: -6, yaw: 0, L: 5.6, W: 0.6, hA: 1.25, edges: ['l', 'r'], curb: 'red' });
  flatRail(-13, 19, -3, 19, 0.45); // stood right across the mini ramp before
  // street bits between bowl and plateau
  box({ x: -8, z: -14, yaw: Math.PI / 2, L: 8, W: 0.7, hA: 0.45, edges: ['l', 'r'], curb: 'red' });
  box({ x: -8, z: 9, yaw: 0, L: 6, W: 2.6, hA: 0.27, edges: ['l', 'r'], name: 'Manual Pad' });
  flatRail(-13, -3, -3, -3, 0.42);
  // more lines through the open floor
  streetBlock({ x: 12, z: 17.2, yaw: 0, L: 6, W: 5, col: 0xf2d3a0 });
  ledge(16, -16.5, Math.PI / 2, 8, 'red'); flatRail(-13, -20, -3, -20, 0.42, 0x2fb6ff);
  zone('Bowl', -52, -16, -42, 42); zone('Plateau', -16, 26, -16, 16); zone('Flow', -16, 50, 16, 42); zone('Süd', -16, 50, -42, -16); zone('Ost', 26, 50, -16, 16);
  spawn('plateau', 'Plateau', 'Treppe, Banks, Ledge, Transitions', 12, -1, Math.PI);
  spawn('bowl', 'Sunset Bowl', 'Bowl mit Pocket und Cradle', -36, -14, Math.PI / 2);
  spawn('mini', 'Miniramp', 'Drop-in vom Deck', 23, 24, Math.PI / 2);
  spawn('rollers', 'Rollers', 'Pumpen über die Wellen', -18, 26, Math.PI / 2);
  smallLine({ x: -51.4, z: 32, yaw: Math.PI / 2, w: 5.6 }); ledge(-4, 38.6, Math.PI / 2, 10, 'red');
  MAP.paint = [
    { k: 'tint', r: [-52, -16, -42, 42], c: [1.08, 0.97, 0.84] },
    { k: 'tint', r: [-2, 26, -12, 12], c: [0.9, 0.97, 1.08] },
    { k: 'brick', r: [-16, -13.8, -42, 42] },
    { k: 'stripes', r: [-12, 24, 13, 16] },
    { k: 'wave', r: [-15, 26, -24.5, -17.5], cs: [[0.16, 0.55, 0.72], [0.35, 0.8, 0.82], [0.98, 0.93, 0.82], [0.97, 0.55, 0.38]] },
    { k: 'sun', c: [38, 24], R: 6, a: [0.98, 0.72, 0.3], b: [0.93, 0.4, 0.32] },
    { k: 'ring', c: [34, 6], R: 5.5, w: 0.5, col: [0.2, 0.85, 0.75] },
  ];
  MAP.palms = [[-50, -40], [-50, 40], [-14, -40], [-14, 40], [-20, 0], [48, -40], [48, 40], [28, 14]];
  MAP.benches = [[-49, -2, 0], [-20, 10, Math.PI / 2], [-20, -8, Math.PI / 2]];
  MAP.floor = 'wood'; MAP.timber = true; MAP.decals = [];
};

BUILD.kuppel = () => {
  const T = 0x7fd0c6, T2 = 0xbfe7e1;
  // pool and snake run in turquoise
  bowl({ pts: blobOutline([[-14, -12, 7], [-4, -19, 5], [-12, -18, -4, -19, 3]], 2.5), R: 2.6, name: 'Pool', depth: [2.2], depthPts: [[-14, -12, 2.4], [-4, -19, 1.7]] });
  bowl({ pts: channel([[-27, 18], [-15, 24], [-2, 19], [11, 25], [24, 19]], 2.6), R: 2.2, name: 'Snake Run', depth: [1.3] });
  // planters you can grind (plants grow on top)
  const planter = (x, z, yaw, L, W, h = 0.55) => { tint(box({ x, z, yaw, L, W, hA: h, edges: ['l', 'r'], name: 'Planter' }), 0xd9d4cc); MAP.plants.push([x, z, h, Math.min(L, W)]); };
  MAP.plants = [];
  planter(10, -6, 0, 7, 2.6); planter(-2, 6, Math.PI / 2, 8, 2.4); planter(22, -20, 0.5, 6, 2.6); planter(-24, 2, 0, 6, 3);
  // raised deck with stairs and a yellow handrail, bank on the other side
  tint(box({ x: 20, z: 4.4, yaw: Math.PI / 2, L: 10, W: 7, hA: 1.2, name: 'Deck' }), 0xc9a17a);
  stairSet({ x: 15, z: 4.4, yaw: -Math.PI / 2, n: 3, H: 1.2, tread: 0.42, W: 4, railColor: 0xf2c014 });
  tint(ramp({ x: 20, z: 11.9, yaw: Math.PI, w: 10, prof: new Profile(0).lin(4, Math.atan(1.2 / 4)).flat(0.01, 1.2), name: 'Bank' }), T);
  box({ x: 20, z: 1.4, yaw: Math.PI / 2, L: 8, W: 0.6, hA: 1.6, edges: ['l', 'r'], curb: 'yellow' });
  // quarter wall and transitions in turquoise
  tint(quarter({ x: 0, z: -29, yaw: Math.PI, w: 26, R: 3, H: 2.2, deck: 1.6 }), T);
  tint(quarter({ x: 29, z: -6, yaw: Math.PI / 2, w: 18, R: 3, H: 2.2, deck: 1.6 }), T);
  tint(tabletop({ x: -26, z: -26, yaw: Math.PI / 4, w: 4, R: 5.8, ang: 33, table: 4.3, down: 26 }), T2);
  // rails and a manual pad in the open middle
  flatRail(-8, -2, 4, -2, 0.42, 0xd9dde2);
  flatRail(-19, 8.6, -11, 8.6, 0.45, 0xf2c014);
  tint(box({ x: 6, z: 4, yaw: 0, L: 6, W: 2.6, hA: 0.27, edges: ['l', 'r'], name: 'Manual Pad' }), T2);
  tint(tabletop({ x: 15, z: -27, yaw: 0, w: 4, R: 5.8, ang: 33, table: 4.3, down: 26 }), T);
  tint(tabletop({ x: -18, z: 30, yaw: Math.PI / 2, w: 4.4, R: 7, ang: 36, table: 5.5, down: 28, name: 'Big Kicker' }), 0xf2d3a0);
  ledge(17, -10, 0, 7); tint(pyramid({ x: -29.6, z: 5.6, L: 2, W: 1, H: 0.8, run: 2, name: 'Volcano' }), T); flatRail(-30, -16, -30, -6, 0.42, 0xf2c014);
  zone('Glaskuppel', -34, 34, -34, 34);
  spawn('mitte', 'Mitte', 'Rails, Planter, Manual Pad', 0, -4, 0);
  spawn('deck', 'Deck', 'Treppe mit gelbem Handrail', 22, 4.4, -Math.PI / 2);
  spawn('pool', 'Pool', 'Türkiser Pool', -14, -12, Math.PI / 2);
  spawn('snake', 'Snake Run', 'Kurvige Rinne', -26, 18, Math.PI / 2);
  smallLine({ x: -33, z: 12.6, yaw: Math.PI / 2, w: 4.6, n: 1 });
  MAP.paint = [{ k: 'tint', r: [-34, 34, -34, 34], c: [0.9, 1.0, 0.99] }, { k: 'wave', r: [-32, 30, 11, 15.5], cs: [[0.3, 0.72, 0.7], [0.55, 0.85, 0.8], [0.96, 0.94, 0.84], [0.99, 0.74, 0.5]] }, { k: 'sun', c: [22, -27], R: 5, a: [0.4, 0.8, 0.76], b: [0.97, 0.95, 0.86] }, { k: 'ring', c: [6, 4], R: 4.5, w: 0.5, col: [1.0, 0.85, 0.3] }, { k: 'stripes', r: [-20, 0, 10, 13] }];
  MAP.bowlColor = 0x6fd0c6; MAP.floor = 'wood'; MAP.floorAxis = 1;
  MAP.palms = [];
  MAP.benches = [[-30, -6, 0], [31, 19, Math.PI]];
  MAP.decals = ['Deck'];
  // the wall of the round bed: a seat all the way round, and a ledge to grind on between the people who sit there
  { const r = MAP.round, sit = [22, 24, 98, 101, 103.4, 151, 197, 199.6, 262, 264.5, 305, 341, 343.2], free = 2.6;
    sit.forEach((d, i) => { const a0 = d + free, a1 = (sit[i + 1] ?? sit[0] + 360) - free, n = Math.ceil((a1 - a0) / 3), pts = []; if (a1 - a0 < 10) return; for (let k = 0; k <= n; k++) { const a = (a0 + (a1 - a0) * k / n) * D2R; pts.push({ x: Math.cos(a) * r, y: 0.485, z: Math.sin(a) * r }); } addRail(pts, 'ledge', 0.05, { grab: 0.64, hop: 2.4 }); });
    MAP.seats = []; for (const d of sit) { const a = d * D2R, q = r + 0.22; MAP.seats.push([Math.cos(a) * q, Math.sin(a) * q, Math.atan2(-Math.cos(a), -Math.sin(a))]); SOLIDS.push({ x: Math.cos(a) * (r - 0.12), z: Math.sin(a) * (r - 0.12), r: 0.36, h: 1.35 }); } }
};

BUILD.wald = () => {
  // a wooden park in the woods: every wall is a quarter with a deck, decks connect all the way round
  const H = 2.0, R = 2.8, dk = 2.2, d = lt(R, H) + dk, X = 34, Z = 26, W = 'wood';
  const q = (x, z, yaw, w, h = H, r = R, name = 'Quarter') => tint(ramp({ x, z, yaw, w, prof: new Profile(0).qpUp(r, h).flat(dk), name, mat: W, copings: [lt(r, h)] }), 0xf1dcb8);
  q(0, Z - d, 0, 2 * (X - d)); q(0, -(Z - d), Math.PI, 2 * (X - d));
  const zl = 11, wl = 4.8, w0 = zl - wl / 2 + (Z - d), w1 = Z - d - zl - wl / 2; q(-(X - d), w0 / 2 - (Z - d), -Math.PI / 2, w0); q(-(X - d), Z - d - w1 / 2, -Math.PI / 2, w1); q(X - d, 0, Math.PI / 2, 2 * (Z - d));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) tint(box({ x: sx * (X - d / 2), z: sz * (Z - d / 2), L: d, W: d, hA: H, mat: W }), 0xf1dcb8);
  // extensions: higher sections built into the north and east walls
  const Rx = 3.3, Hx = 3.0, dx = lt(Rx, Hx) + 1.6;
  q(-10, Z - dx, 0, 7, Hx, Rx, 'Extension'); q(14, Z - dx, 0, 5, Hx, Rx, 'Extension');
  tint(box({ x: -10, z: Z - 0.8, yaw: Math.PI / 2, L: 7, W: 1.6, hA: Hx, mat: W }), 0xf1dcb8);
  tint(box({ x: 14, z: Z - 0.8, yaw: Math.PI / 2, L: 5, W: 1.6, hA: Hx, mat: W }), 0xf1dcb8);
  q(X - dx, -8, Math.PI / 2, 6, Hx, Rx, 'Extension');
  tint(box({ x: X - 0.8, z: -8, L: 6, W: 1.6, hA: Hx, mat: W }), 0xf1dcb8);
  // spine island in the middle: a deck with transitions on both long sides and a ledge on top
  const Ri = 2.6, Hi = 1.4, li = lt(Ri, Hi);
  tint(box({ x: 0, z: 0, yaw: Math.PI / 2, L: 12, W: 3, hA: Hi, mat: W, name: 'Insel' }), 0xf1dcb8);
  tint(ramp({ x: 0, z: 1.5 + li, yaw: Math.PI, w: 12, prof: new Profile(0).qpUp(Ri, Hi).flat(0.01, Hi), name: 'Spine', mat: W, copings: [li] }), 0xf1dcb8);
  tint(ramp({ x: 0, z: -1.5 - li, yaw: 0, w: 12, prof: new Profile(0).qpUp(Ri, Hi).flat(0.01, Hi), name: 'Spine', mat: W, copings: [li] }), 0xf1dcb8);
  tint(pyramid({ x: 7.6, z: 0, L: 0.6, W: 3, H: Hi, run: 2.6, name: 'Hip', mat: W }), 0xf1dcb8);
  tint(pyramid({ x: -7.6, z: 0, L: 0.6, W: 3, H: Hi, run: 2.6, name: 'Hip', mat: W }), 0xf1dcb8);
  flatRail(-4, 0, 4, 0, Hi + 0.42);
  // corner hips and a box with a rail in the open south-west
  tint(pyramid({ x: -18, z: -12, L: 4, W: 2.4, H: 0.7, run: 2.2, name: 'Funbox', mat: W }), 0xf1dcb8);
  flatRail(-20, -12, -16, -12, 1.05);
  tint(pyramid({ x: 18, z: 11, L: 4, W: 2.4, H: 0.7, run: 2.2, name: 'Funbox', mat: W }), 0xf1dcb8);
  // west: a small wooden spine wall and a hubba box, so the middle is full of lines
  {
    const p = new Profile(0).qpUp(2.2, 1.3); const L1 = p.len; p.flat(0.12).qpDown(2.2, 1.3);
    tint(ramp({ x: -21, z: -1.4, yaw: 0, w: 7, prof: p, name: 'Spine', mat: W, copings: [L1, L1 + 0.12] }), 0xf1dcb8);
  }
  tint(box({ x: 24, z: -16, yaw: Math.PI / 2, L: 5, W: 2.2, hA: 1.0, hB: 0.35, edges: ['l', 'r'], mat: W, name: 'Hubba Box' }), 0xf1dcb8);
  tint(ramp({ x: 9, z: -17, yaw: Math.PI, w: 8, prof: new Profile(0).qpUp(2.4, 1.2).flat(1.6), name: 'Quarter', mat: W, copings: [lt(2.4, 1.2)] }), 0xf1dcb8);
  box({ x: 18, z: -11, yaw: Math.PI / 2, L: 7, W: 0.6, hA: 0.45, edges: ['l', 'r'], curb: 'yellow' });
  flatRail(-14, 6.4, -6, 6.4, 0.42);
  streetBlock({ x: -4, z: -12, yaw: Math.PI / 2, L: 6, W: 5, col: 0xf1dcb8, mat: W, rail: 0x1d3f8a });
  tint(tabletop({ x: -19, z: 19, yaw: Math.PI / 2, w: 4.4, R: 7, ang: 36, table: 5.5, down: 28, name: 'Big Kicker', mat: 'wood' }), 0xf1dcb8);
  tint(box({ x: 25, z: 2, yaw: 0, L: 7, W: 2.4, hA: 0.27, edges: ['l', 'r'], mat: W, name: 'Manual Pad' }), 0xf1dcb8);
  zone('Waldpark', -34, 34, -26, 26);
  MAP.deckH = H;
  spawn('mitte', 'Mitte', 'Spine-Insel, Hips, Rail', 14, -5, -Math.PI / 2);
  spawn('deck', 'Deck Nord', 'Drop-in von der Extension', -10, Z - 0.8, Math.PI);
  spawn('ost', 'Deck Ost', 'Drop-in von der Ost-Wand', X - 0.9, 8, -Math.PI / 2);
  smallLine({ x: -X + 0.02, z: zl, yaw: Math.PI / 2, w: wl, n: 1, col: 0xf1dcb8 });
  MAP.paint = [{ k: 'tint', r: [-34, 34, -26, 26], c: [0.86, 0.9, 0.96] }, { k: 'sun', c: [15, -4], R: 4.5, a: [0.36, 0.55, 0.85], b: [0.93, 0.93, 0.9] }];
  MAP.palms = [];
  MAP.benches = [];
  MAP.decals = [];
  MAP.trim = 0x1d3f8a; MAP.floor = 'wood'; MAP.floorAxis = 1;
  MAP.boards = [
    { x: -10, z: Z + 0.05, w: 6, text: 'KURBEL', bg: ['#1d3f8a', '#0e1f45'], fg: '#ffffff' },
    { x: 14, z: Z + 0.05, w: 4.4, text: 'MOONKICK', bg: ['#f6f2ea', '#d8d2c4'], fg: '#1d3f8a' },
    { x: 0, z: -Z - 0.05, w: 8, text: 'SUNFADE', bg: ['#ffb347', '#ff5a3c'], fg: '#ffffff', back: true },
    { x: -X - 0.05, z: 6, w: 7, text: 'NORDLICHT', bg: ['#2ec4b6', '#14555a'], fg: '#ffffff', side: -1 },
    { x: X + 0.05, z: -8, w: 5, text: 'GRIPKIND', bg: ['#ff3d7f', '#7a1f3d'], fg: '#fff3c4', side: 1 },
  ];
};

// ---- parks in places one knows
BUILD.paris = () => {
  // a contest course on the square: everything runs towards the tower
  const H = 2.3, R = 2.9, q = (x, z, yaw, w, h = H, r = R) => quarter({ x, z, yaw, w, R: r, H: h, deck: 1.7 });
  q(-45.4, 5, -Math.PI / 2, 19); q(45.2, 8.5, Math.PI / 2, 43, 2.6, 3.1);
  tabletop({ x: -33, z: 6, yaw: Math.PI / 2, w: 5, R: 6.2, ang: 34, table: 5.4, down: 26 });
  streetBlock({ x: 9, z: 6, yaw: Math.PI / 2, L: 10, W: 9, H: 1.2, n: 6, rail: 0xc9a24a });
  box({ x: -13, z: 6, yaw: Math.PI / 2, L: 7, W: 2.4, hA: 0.27, edges: ['l', 'r'], name: 'Manual Pad' });
  // the basin of the fountains without its water
  bowl({ pts: blobOutline([[-6, -21.5, 22, -21.5, 6.2]], 3), R: 2.7, name: 'Brunnen', depth: [1.6, 2.6], deepAxis: [-8, -21.5, 24, -21.5] });
  ramp({ x: -46.5, z: -21.5, yaw: Math.PI / 2, w: 11, prof: new Profile(1.6).flat(2).qpDown(2.4, 1.6).flat(5).qpUp(2.4, 1.6).flat(2), name: 'Miniramp', copings: [2, 2 + lt(2.4, 1.6) * 2 + 5] });
  // the way back to the west: rail, box with a ledge, long ledge
  pyramid({ x: 0, z: -8.6, L: 5, W: 3, H: 0.9, run: 2.8, name: 'Funbox' }); box({ x: 0, z: -8.6, yaw: 0, L: 4.6, W: 0.6, hA: 1.3, edges: ['l', 'r'], base: 0.9 });
  flatRail(-30, -7.4, -18, -7.4, 0.45); ledge(23, -9, Math.PI / 2, 11); flatRail(12, -12.2, 20, -12.2, 0.4, 0xc23a2a);
  tint(pyramid({ x: 38, z: -22, L: 1, W: 1, H: 1, run: 2.8, name: 'Volcano' }), 0xf2d3a0);
  addRail([{ x: -33, y: 0.45, z: 16.6 }, { x: -27, y: 0.45, z: 16.6 }, { x: -24, y: 0.95, z: 16.6 }, { x: -19, y: 0.95, z: 16.6 }], 'rail', 0.04, { color: 0x2257c4 });
  box({ x: -4, z: 16.8, yaw: Math.PI / 2, L: 9, W: 1.6, hA: 0.5, edges: ['l', 'r'], name: 'Steinbank' }); ledge(26, 17.4, Math.PI / 2, 9, 'red');
  zone('Platz', -50, 50, -14, 20); zone('Brunnen', -14, 50, -32, -14); zone('Miniramp', -50, -14, -32, -14); zone('Nordseite', -50, 50, 20, 32);
  spawn('start', 'Start', 'Oben auf dem Deck, der Eiffelturm vor dir', -47.6, 6, Math.PI / 2);
  spawn('treppe', 'Treppe', 'Sechs breite Stufen mit Handrails', 6, 6, Math.PI / 2);
  spawn('brunnen', 'Brunnen', 'Leeres Becken, 2,6 m tief', 16, -21.5, Math.PI / 2);
  spawn('mini', 'Miniramp', 'Drop-in vom Deck', -45.6, -21.5, Math.PI / 2);
  smallLine({ x: -49.4, z: 25, yaw: Math.PI / 2, w: 5.4 });
  MAP.paint = [{ k: 'brick', r: [-54, 54, 19.2, 20.2] }, { k: 'brick', r: [-54, 54, -14.4, -13.6] }, { k: 'ring', c: [-13, 6], R: 7.4, w: 0.35, col: [0.13, 0.33, 0.62] }, { k: 'ring', c: [-13, 6], R: 6.6, w: 0.2, col: [0.72, 0.16, 0.12] }, { k: 'sun', c: [33, -3], R: 4.6, a: [0.16, 0.3, 0.6], b: [0.72, 0.18, 0.14] }];
  MAP.palms = []; MAP.benches = [[-32, -14.6, Math.PI / 2], [38, -13.4, Math.PI / 2]]; MAP.decals = [];
};
BUILD.gizeh = () => {
  // sandstone in the desert: three pyramids to ride over, the big ones stand behind the ropes
  quarter({ x: -47.3, z: 6.5, yaw: -Math.PI / 2, w: 51, R: 3, H: 2.4, deck: 1.7 }); quarter({ x: 47.1, z: -6, yaw: Math.PI / 2, w: 58, R: 3.2, H: 2.8, deck: 1.7, name: 'Big Quarter' });
  pyramid({ x: 4, z: 1, L: 3, W: 3, H: 2.2, run: 5.7, name: 'Pyramide' }); pyramid({ x: -13, z: 13.4, L: 2, W: 2, H: 1.1, run: 3.3, name: 'Kleine Pyramide' }); pyramid({ x: 24.6, z: -10, L: 2, W: 2, H: 1.1, run: 3.3, name: 'Kleine Pyramide' });
  // the way into the tomb: a channel that opens into a round chamber
  bowl({ pts: blobOutline([[-37, 26.4, -14, 25.4, 3.7], [-14, 25.4, 8, 28, 3.7], [15.5, 26.6, 7.4]], 3), R: 2.7, name: 'Grabkammer', depth: [1.6], depthPts: [[-36, 26, 1.4], [-14, 25.4, 1.5], [4, 27.6, 1.6], [16, 26.6, 2.7]] });
  streetBlock({ x: 31, z: 12, yaw: -Math.PI / 2, L: 9, W: 9, H: 1.2, n: 6, rail: 0xb98a3c });
  tabletop({ x: -38, z: -13.4, yaw: Math.PI / 2, w: 5, R: 6.2, ang: 34, table: 5.4, down: 26 }); flatRail(-20, -13.4, -9, -13.4, 0.45);
  box({ x: -30, z: 3, yaw: 0, L: 5.4, W: 5.4, hA: 0.5, edges: ['l', 'r'], name: 'Sockel' }); addSolid({ x: -30, z: 3, r: 0.95, h: 9 });
  ledge(8, -17.6, Math.PI / 2, 12); box({ x: 25, z: -19, yaw: Math.PI / 2, L: 8, W: 2.4, hA: 0.3, edges: ['l', 'r'], name: 'Manual Pad' }); ledge(-22, -2, 0, 9, 'red'); flatRail(18, 1.6, 18, 11, 0.42);
  for (const [x, z] of [[25.8, 5.6], [31, 5.6], [36.2, 5.6], [25.8, 18.4], [31, 18.4], [36.2, 18.4]]) addSolid({ x, z, r: 0.62, h: 6 });
  zone('Grabkammer', -52, 52, 19, 36); zone('Pyramide', -12, 20, -14, 19); zone('Tempel', 20, 52, -4, 19); zone('Wüste', -52, 52, -36, 19);
  spawn('start', 'Start', 'Oben auf dem Deck, die Pyramiden vor dir', -49.6, -6, Math.PI / 2);
  spawn('grab', 'Grabkammer', 'Durch die Rinne in die runde Kammer', -36, 26.2, Math.PI / 2);
  spawn('tempel', 'Tempeltreppe', 'Sechs Stufen zwischen den Säulen', 33.4, 12, -Math.PI / 2);
  spawn('pyramide', 'Pyramide', 'Mit Schwung über die Spitze', -14, 1, Math.PI / 2);
  smallLine({ x: -51.4, z: -28.4, yaw: Math.PI / 2, w: 5.6 });
  MAP.paint = [{ k: 'tint', r: [-56, 56, -40, 40], c: [1.06, 1.0, 0.9] }, { k: 'ring', c: [4, 1], R: 11.4, w: 0.3, col: [0.52, 0.29, 0.12] }, { k: 'ring', c: [4, 1], R: 10.7, w: 0.16, col: [0.12, 0.36, 0.42] }, { k: 'sun', c: [-30, 14], R: 4.6, a: [0.85, 0.55, 0.16], b: [0.52, 0.2, 0.1] }];
  MAP.palms = [[-51, 34], [51, 34], [-20, -21], [36, -26]]; MAP.benches = []; MAP.decals = [];
};
BUILD.tokio = () => {
  // a roof in the city: walls with decks round three sides, the landing place of the helicopters in the middle
  const H = 2.2, R = 3, dk = 1.7, d = lt(R, H) + dk, X = 44, Z = 28, q = (x, z, yaw, w) => ramp({ x, z, yaw, w, prof: new Profile(0).qpUp(R, H).flat(dk), name: 'Quarter', copings: [lt(R, H)] }), corner = (sx, sz) => box({ x: sx * (X - d / 2), z: sz * (Z - d / 2), L: d, W: d, hA: H });
  const w0 = 16.4; q(0, -(Z - d), Math.PI, 2 * (X - d)); q(X - d, d / 2, Math.PI / 2, 2 * Z - d); q(-(X - d), (w0 - Z + d) / 2, -Math.PI / 2, w0 + Z - d); corner(1, -1); corner(-1, -1);
  pyramid({ x: 9, z: -4.4, L: 9, W: 9, H: 1.1, run: 3.5, name: 'Heliport' });
  streetBlock({ x: -15, z: 4.4, yaw: Math.PI / 2, L: 8, W: 6, H: 1.1, n: 6, rail: 0xff2d8a });
  { const p = new Profile(0).qpUp(2.4, 1.45), a = p.len; p.flat(0.12).qpDown(2.4, 1.45); ramp({ x: -21, z: -14.6, yaw: 0, w: 11, prof: p, name: 'Spine', copings: [a, a + 0.12] }); }
  tabletop({ x: -36, z: 12, yaw: Math.PI / 2, w: 4.6, R: 6.2, ang: 34, table: 5.4, down: 26 });
  flatRail(-7, -17, 5, -17, 0.45, 0xff2d8a); flatRail(22, 7.4, 33, 7.4, 0.42, 0x21d6ff); box({ x: 27.6, z: -13, yaw: 0, L: 8, W: 1.5, hA: 0.6, edges: ['l', 'r'], name: 'Lüftung' }); box({ x: 3.5, z: 12, yaw: Math.PI / 2, L: 8, W: 2.4, hA: 0.27, edges: ['l', 'r'], name: 'Manual Pad' }); ledge(27, 1.6, Math.PI / 2, 9);
  addRail([{ x: -8, y: 0.42, z: -10 }, { x: -13, y: 0.42, z: -10 }, { x: -16, y: 0.9, z: -8.6 }, { x: -20, y: 0.9, z: -6.8 }], 'rail', 0.04, { color: 0x21d6ff });
  zone('Dach', -44, 44, -28, 28); MAP.deckH = H;
  spawn('start', 'Start', 'Oben auf dem Deck, vor dir die Stadt', -(X - 0.8), 4.4, Math.PI / 2);
  spawn('heli', 'Heliport', 'Mitten auf dem Landeplatz', 9, -4.4, Math.PI / 2);
  spawn('ost', 'Deck Ost', 'Drop-in von der Ostwand', X - 0.9, -2, -Math.PI / 2);
  spawn('spine', 'Spine', 'Über die Kante in die nächste Rampe', -21, 1.5, Math.PI);
  smallLine({ x: -X + 0.02, z: 21.6, yaw: Math.PI / 2, w: 5 });
  MAP.paint = [{ k: 'ring', c: [9, -4.4], R: 10.6, w: 0.28, col: [0.85, 0.62, 0.1] }, { k: 'tint', r: [-44, 44, 17.6, 28], c: [0.8, 0.86, 1.1] }]; MAP.palms = []; MAP.benches = []; MAP.decals = [];
};
BUILD.santorin = () => {
  // white terraces above the sea: a lower one with the pool, an upper one with blue domes
  const T = 1.3, up = (x, z, yaw, w) => ramp({ x, z, yaw, w, prof: new Profile(0).qpUp(2.8, T).flat(0.01, T), name: 'Transition', copings: [lt(2.8, T)] }), bank = (x, z, yaw, w) => ramp({ x, z, yaw, w, prof: new Profile(0).lin(T * 4, Math.atan(0.25)).flat(0.01, T), name: 'Bank' }), l = lt(2.8, T);
  box({ x: 27, z: -11, yaw: 0, L: 42, W: 38, hA: T, name: 'Terrasse' });
  up(8 - l + 0.02, -22.5, Math.PI / 2, 15); stairSet({ x: 8, z: -8, yaw: -Math.PI / 2, n: 6, H: T, tread: 0.42, W: 8, railColor: 0x1b5fae }); bank(8 - T * 4 + 0.02, 4.4, Math.PI / 2, 9);
  bank(17, 10 + T * 4 - 0.02, Math.PI, 14); up(34, 10 + l - 0.02, Math.PI, 16);
  ramp({ x: 41.5, z: -11, yaw: Math.PI / 2, w: 42, prof: new Profile(T).qpUp(2.8, 2).flat(1.75), name: 'Quarter', copings: [lt(2.8, 2)] }).quarter = true;
  dome({ x: 18, z: -20, R: 4.6, H: 1.05, base: T }); dome({ x: 27.5, z: 3, R: 4.2, H: 0.95, base: T }); dome({ x: -10, z: 11.4, R: 4.4, H: 1 });
  box({ x: 30, z: -13, yaw: Math.PI / 2, L: 10, W: 0.8, hA: T + 0.45, edges: ['l', 'r'], base: T }); box({ x: 31, z: -25.5, yaw: Math.PI / 2, L: 8, W: 3.4, hA: T + 0.42, edges: ['l', 'r'], base: T, name: 'Flachdach' }); flatRail(14, -4, 14, -14, T + 0.42, 0x1b5fae);
  bowl({ pts: blobOutline([[-29, -11.5, 8.6], [-12.4, -16.5, 6.2], [-29, -11.5, -12.4, -16.5, 3.4]], 3), R: 2.9, name: 'Pool', depth: [2.4], depthPts: [[-29, -11.5, 2.9], [-20, -14, 1.7], [-12.4, -16.5, 2.1]] });
  quarter({ x: -19, z: -27.5, yaw: Math.PI, w: 48, R: 2.8, H: 2.2 }); quarter({ x: 41.4, z: 23.4, yaw: Math.PI / 2, w: 17.2, R: 2.9, H: 2.3, deck: 1.7 });
  tabletop({ x: -38, z: 5, yaw: Math.PI / 2, w: 5, R: 6, ang: 33, table: 5, down: 26 }); ledge(-14, 2, Math.PI / 2, 10); flatRail(-34, 14.6, -22, 14.6, 0.45, 0x1b5fae);
  zone('Terrasse', 8, 46, -32, 10); zone('Pool', -46, 8, -32, -2); zone('Untere Stufe', -46, 46, -2, 32);
  spawn('start', 'Start', 'Auf der unteren Stufe, Blick auf Terrasse und Kuppeln', -43, 5, Math.PI / 2);
  spawn('terrasse', 'Terrasse', 'Blaue Kuppeln, Treppe und das Meer vor dir', 37, -8, -Math.PI / 2);
  spawn('pool', 'Pool', 'Blaues Becken, 2,9 m tief', -29, -11.5, Math.PI / 2);
  smallLine({ x: -45.4, z: 23.4, yaw: Math.PI / 2, w: 5.4 });
  MAP.paint = [{ k: 'tint', r: [-50, 50, -36, 36], c: [1.05, 1.03, 1.0] }, { k: 'ring', c: [-10, 11.4], R: 5.6, w: 0.25, col: [0.1, 0.33, 0.62] }]; MAP.palms = []; MAP.benches = [[-44, -26, 0]]; MAP.decals = [];
};

BUILD.mauer = () => {
  // along the top of the wall, from one watch tower to the next: two flights down, then the big ramps on one side and a street line on the other
  const W = 21.2, A = 8, M = 4.6, down = (h0, h1, deg, r0, r1) => { const a = deg * D2R, p = new Profile(h0).arc(r0, 0, -a); return p.lin((p.h - h1 - drop(r1, a)) / Math.tan(a), -a).arc(r1, -a, 0).flat(0.01, h1); };
  box({ x: 0, z: -6.4, L: 13.2, W, hA: A, name: 'Wachturm' }); const d1 = down(A, M, 24, 6, 10), z1 = 0.18 + d1.len; ramp({ x: 0, z: 0.2, w: W, prof: d1, name: 'Abfahrt' }).base = 0;
  const z2 = 48; box({ x: 0, z: (z1 + z2) / 2, L: z2 - z1, W, hA: M, name: 'Mauer' });
  { const p = new Profile(M).arc(6.2, 0, 34 * D2R), u = p.len, t = 5.4, e = p.flat(t).len; p.lin((p.h - M) / Math.tan(26 * D2R), -26 * D2R).flat(0.01, M); const o = ramp({ x: 4.6, z: 21, w: 5, prof: p, name: 'Kicker' }); o.base = M; KICKERS.push({ o, u, land: o, target: e + 1 }); }
  box({ x: -6.6, z: 27, L: 10, W: 1.3, hA: M + 0.5, base: M, edges: ['l', 'r'], name: 'Zinnenbank' }); addRail([{ x: -1.6, y: M + 0.45, z: 24 }, { x: -1.6, y: M + 0.45, z: 34 }], 'rail', 0.04, { color: 0xc9362a }); box({ x: -4.6, z: 38.4, L: 6, W: 2.4, hA: M + 0.27, base: M, edges: ['l', 'r'], name: 'Manual Pad' });
  // the long stairs with two rails, a smooth way down beside them
  stairs({ x: -6.4, z: z2 - 0.02, n: 24, H: M, tread: 0.42, W: 8.4, name: 'Lange Treppe' }); for (const x of [-6.4, -2.3]) addRail([[-1.4, M + 0.86], [-0.1, M + 0.86], [9.98, 0.92], [10.8, 0.86]].map(([u, y]) => ({ x, y, z: z2 + u })), 'rail', 0.05, { handrail: true, color: 0xc9362a });
  ramp({ x: 4.2, z: z2 - 0.02, w: 12.8, prof: down(M, 0, 25, 6, 9), name: 'Abfahrt' });
  pyramid({ x: 4, z: 75, L: 4, W: 3.6, H: 1.2, run: 3.4, name: 'Podest' }); ledge(8.4, 88, 0, 10, 'red'); flatRail(1.4, 85, 1.4, 95, 0.45, 0xc9362a); tabletop({ x: 4.4, z: 99, yaw: 0, w: 5, R: 6.2, ang: 34, table: 5.4, down: 26 }); box({ x: 4, z: 120, L: 8, W: 2.4, hA: 0.28, edges: ['l', 'r'], name: 'Manual Pad' }); ledge(8.6, 121, 0, 8, 'yellow');
  quarter({ x: 0, z: 141.9, yaw: 0, w: W, R: 3, H: 2.4, deck: 2.2, name: 'Torwand' });
  zone('Wachturm', -11, 11, -14, z1); zone('Obere Mauer', -11, 11, z1, z2); zone('Lange Treppe', -11, 11, z2, 61); zone('Untere Mauer', -11, 11, 61, 148); MAP.deckH = A;
  spawn('start', 'Start', 'Auf dem Wachturm, die ganze Mauer vor dir', 0, -7.6, 0);
  spawn('treppe', 'Lange Treppe', '24 Stufen, zwei Handrails, daneben eine glatte Abfahrt', -3.6, 34.6, 0);
  spawn('unten', 'Untere Mauer', 'Kicker, Ledges und Rails', 4, 63.5, 0);
  spawn('tor', 'Torwand', 'Drop-in am Ende der Mauer', 3, 145.8, Math.PI);
  smallLine({ x: -6.3, z: 66, yaw: 0, w: 5 }); MAP.lifts.push([7.6, 134, 0, 'start']);
  MAP.paint = []; MAP.palms = []; MAP.benches = []; MAP.decals = [];
};
BUILD.eis = () => {
  // ice: a long pipe with walls as high as a room, a hole in the ice at its end, blocks and an igloo beside it
  const H = 3.3, R = 3.6, L = lt(R, H), dk = 1.9, zc = 13.4, wall = (z, yaw) => ramp({ x: -5, z, yaw, w: 40, prof: new Profile(0).qpUp(R, H).flat(dk), name: 'Superpipe', copings: [L] }); wall(zc - 3.1, Math.PI); wall(zc + 3.1, 0);
  { const a = 24 * D2R, h = H - drop(9, a) - drop(4, a); ramp({ x: -25, z: zc, yaw: -Math.PI / 2, w: 2 * (3.1 + L + dk), prof: new Profile(0).arc(9, 0, a).lin(h / Math.tan(a), a).arc(4, a, 0).flat(3.4), name: 'Startrampe' }); }
  bowl({ pts: blobOutline([[27.4, 12.6, 7.2], [22, 2.6, 4.2], [27.4, 12.6, 22, 2.6, 3.4]], 3), R: 2.8, name: 'Eisloch', depth: [2.3], depthPts: [[27.4, 12.6, 2.7], [24.6, 7.4, 1.8], [22, 2.6, 2]] });
  dome({ x: -26, z: -5.4, R: 6.6, H: 1.5, name: 'Iglu' }); pyramid({ x: 5.6, z: -4.4, L: 4, W: 3.4, H: 1.2, run: 3.6, name: 'Eisblock' });
  box({ x: -9, z: -2, yaw: Math.PI / 2, L: 10, W: 1.4, hA: 0.5, edges: ['l', 'r'], name: 'Eisbank' }); box({ x: -9.4, z: -7.4, yaw: Math.PI / 2, L: 8, W: 2.4, hA: 0.28, edges: ['l', 'r'], name: 'Manual Pad' }); flatRail(-2.4, 1.6, 8, 1.6, 0.45, 0x18c9b0); flatRail(16.6, -8.6, 27, -8.6, 0.42, 0x7a4de0); ledge(33.8, -4.4, 0, 9);
  zone('Superpipe', -25, 15, 5, 22); zone('Eisloch', 17, 35, -2, 20); zone('Eispark', -38, 38, -24, 26); MAP.deckH = H;
  spawn('start', 'Start', 'Oben auf der Startrampe, vor dir die Superpipe', -36.2, zc, Math.PI / 2);
  spawn('pipe', 'Superpipe', 'Drop-in von der Wand, 3,3 m hoch', -2, zc + 3.1 + L + 0.9, Math.PI);
  spawn('loch', 'Eisloch', 'Bowl aus Eis, 2,7 m tief', 27.4, 12.6, Math.PI);
  spawn('iglu', 'Iglu', 'Über die Kuppel und die Eisblöcke', -34.6, -5.4, Math.PI / 2);
  smallLine({ x: -36.6, z: -16.6, yaw: Math.PI / 2, w: 5.2 });
  MAP.paint = [{ k: 'ring', c: [5.6, -4.4], R: 7.6, w: 0.26, col: [0.06, 0.45, 0.42] }, { k: 'dash', r: [-24, 14, 13.28, 13.52], col: [0.08, 0.5, 0.52] }]; MAP.palms = []; MAP.benches = []; MAP.decals = [];
};
BUILD.rom = () => {
  // the arena: one wall all round it, in the middle everything runs from one end to the other
  ringWall({ a: 43.5, b: 28.5, R: 3.1, H: 2.5, name: 'Arenawand' });
  bowl({ pts: blobOutline([[-17, 9.4, 7.4], [-4.6, 14.4, 4.8], [-17, 9.4, -4.6, 14.4, 3.6]], 3), R: 2.9, name: 'Löwengrube', depth: [2.2], depthPts: [[-17, 9.4, 2.8], [-10, 12, 1.7], [-4.6, 14.4, 2]] });
  streetBlock({ x: 20, z: 1.6, yaw: Math.PI / 2, L: 9, W: 8, H: 1.2, n: 6, rail: 0xc9a24a });
  pyramid({ x: -1.5, z: 1.4, L: 4, W: 3, H: 1.2, run: 3.6, name: 'Podest' }); tabletop({ x: 27, z: 14.4, yaw: -Math.PI / 2, w: 5, R: 6.2, ang: 34, table: 5.4, down: 26 });
  addRail([{ x: -30, y: 0.62, z: -1.6 }, { x: -20.4, y: 0.62, z: -1.6 }], 'ledge', 0.3, { stone: true }); addSolid({ ax: -30, az: -1.6, bx: -20.4, bz: -1.6, r: 0.29, y0: -1, y1: 0.5 });
  box({ x: 8, z: 21.4, yaw: Math.PI / 2, L: 11, W: 1.3, hA: 0.5, edges: ['l', 'r'], name: 'Marmorbank' }); box({ x: -2, z: -20.6, yaw: Math.PI / 2, L: 8, W: 2.4, hA: 0.28, edges: ['l', 'r'], name: 'Manual Pad' }); flatRail(12, -21, 23, -21, 0.45, 0xc9a24a); ledge(-19, -21.4, Math.PI / 2, 9, 'red');
  zone('Löwengrube', -26, 1, 1, 20); zone('Arena', -46, 46, -31, 31);
  spawn('start', 'Start', 'Oben auf der Arenawand, die ganze Arena vor dir', -44.2, 0, Math.PI / 2);
  spawn('grube', 'Löwengrube', 'Bowl mit zwei Kammern, 2,8 m tief', -17, 9.4, Math.PI / 2);
  spawn('loge', 'Kaiserloge', 'Drop-in vor den Ehrengästen', 33.4, 20.3, -2.34);
  spawn('treppe', 'Treppe', 'Sechs breite Stufen mit Handrails', 17, 1.6, Math.PI / 2);
  smallLine({ x: -36.4, z: -11.2, yaw: Math.PI / 2, w: 5.2 });
  MAP.paint = [{ k: 'ring', c: [-1.5, 1.4], R: 8.6, w: 0.3, col: [0.5, 0.1, 0.07] }, { k: 'ring', c: [-1.5, 1.4], R: 7.9, w: 0.16, col: [0.72, 0.48, 0.14] }, { k: 'sun', c: [32, -2], R: 4.4, a: [0.62, 0.14, 0.09], b: [0.8, 0.55, 0.2] }]; MAP.palms = []; MAP.benches = []; MAP.decals = [];
};
BUILD.halle = () => {
  const R = 2.6, H = 1.8, dk = 1.4, d = lt(R, H) + dk;
  const X = 30, Z = 22;
  const q = (x, z, yaw, w) => ramp({ x, z, yaw, w, prof: new Profile(0).qpUp(R, H).flat(dk), name: 'Quarter', mat: 'wood', copings: [lt(R, H)] });
  const zl = 10.4, wl = 4.8, w0 = zl - wl / 2 + (Z - d), w1 = Z - d - zl - wl / 2; // the west wall has a gap for the tower
  q(0, Z - d, 0, 2 * (X - d)); q(0, -(Z - d), Math.PI, 2 * (X - d));
  q(-(X - d), w0 / 2 - (Z - d), -Math.PI / 2, w0); q(-(X - d), Z - d - w1 / 2, -Math.PI / 2, w1); q(X - d, 0, Math.PI / 2, 2 * (Z - d));
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) box({ x: sx * (X - d / 2), z: sz * (Z - d / 2), L: d, W: d, hA: H, mat: 'wood' });
  {
    const p = new Profile(0).qpUp(2.6, 1.6); const L1 = p.len; p.flat(0.12).qpDown(2.6, 1.6);
    ramp({ x: -4, z: 0, yaw: Math.PI / 2, w: 10, prof: p, name: 'Spine', mat: 'wood', copings: [L1, L1 + 0.12] });
  }
  tint(pyramid({ x: 12, z: -6, L: 5, W: 3, H: 0.8, run: 2.6, name: 'Funbox', mat: 'wood' }), 0xc23a2a);
  tint(ramp({ x: 22.5, z: -12, yaw: Math.PI / 2, w: 6, prof: new Profile(0).lin(2.5, Math.atan(1.2 / 2.5)).flat(0.01, 1.2), name: 'Wedge', mat: 'wood' }), 0x2b62a4);
  flatRail(10, -6, 14, -6, 1.15);
  // the way on from the giant jump: up a bank onto the podium and down on the other side, or down the stairs
  tint(box({ x: 17.2, z: zl - 0.8, yaw: Math.PI / 2, L: 7, W: 6.4, hA: 1.0, mat: 'wood', name: 'Podest' }), 0xf0d2a0); stairSet({ x: 17.2, z: zl - 4, yaw: Math.PI, n: 3, H: 1.0, tread: 0.42, W: 4 });
  ramp({ x: 9.2, z: zl - 0.8, yaw: Math.PI / 2, w: 6.4, prof: new Profile(0).lin(4.5, Math.atan(1 / 4.5)).flat(0.01, 1.0), name: 'Bank', mat: 'wood' }); ramp({ x: 20.7, z: zl - 0.8, yaw: Math.PI / 2, w: 6.4, prof: new Profile(1.0).lin(4.5, -Math.atan(1 / 4.5)).flat(0.01, 0), name: 'Bank', mat: 'wood' });
  bowl({ pts: blobOutline([[-15, -10, 4.6], [-19, -6, 3]]), R: 2.2, name: 'Pocket', depth: [1.5] });
  box({ x: 4, z: -12, yaw: Math.PI / 2, L: 6, W: 2.4, hA: 0.3, edges: ['l', 'r'], mat: 'wood', name: 'Manual Pad' });
  flatRail(-6, -13, 0, -13, 0.42);
  streetBlock({ x: -15, z: 2, yaw: Math.PI / 2, L: 4, W: 4, H: 0.8, col: 0xe8b04a, mat: 'wood', rail: 0xe8442e });
  tint(box({ x: 22.5, z: 0, yaw: 0, L: 6, W: 2.2, hA: 0.3, edges: ['l', 'r'], mat: 'wood', name: 'Manual Pad' }), 0xe0a02c);
  flatRail(19.5, -15, 19.5, -6, 0.42, 0xf2c014);
  zone('Halle', -30, 30, -22, 22);
  MAP.deckH = H;
  spawn('mitte', 'Mitte', 'Spine und Funbox', 4, 2, Math.PI / 2);
  spawn('deck', 'Deck West', 'Drop-in von der Quarter', -X + 0.7, 0, Math.PI / 2);
  spawn('podest', 'Podest', 'Treppe, Banks, Rails', 17.2, zl + 1, Math.PI);
  smallLine({ x: -X + 0.02, z: zl, yaw: Math.PI / 2, w: wl, n: 1, top: 3.8, first: 10.4, gate: 1.2 });
  MAP.paint = [{ k: 'tint', r: [-30, 30, -22, 22], c: [1.0, 0.96, 0.9] }, { k: 'sun', c: [5, -1], R: 5, a: [0.95, 0.78, 0.45], b: [0.85, 0.42, 0.3] }, { k: 'wave', r: [-25, 25, 14, 17.5], cs: [[0.2, 0.42, 0.55], [0.4, 0.68, 0.7], [0.96, 0.86, 0.68], [0.9, 0.5, 0.35]] }];
  MAP.palms = [];
  MAP.benches = [];
  MAP.floor = 'wood'; MAP.floorAxis = 1; MAP.decals = ['Podest'];
};

BUILD.bowls = () => {
  // chain of lobes (zig-zag) with narrow necks -> hips between the pockets, plus a side pocket
  const L = [[-42, 0, 10, 3.0], [-22, -10, 8, 2.2], [-4, 2, 9, 2.8], [14, -10, 8, 2.0], [32, 0, 10, 3.2], [-4, 21, 6, 1.6], [46, 16, 6, 1.8]];
  const links = [[0, 1], [1, 2], [2, 3], [3, 4], [2, 5], [4, 6]];
  const prims = L.map(([x, z, r]) => [x, z, r]);
  const dp = L.map(([x, z, , d]) => [x, z, d]);
  for (const [i, j] of links) {
    const a = L[i], b = L[j];
    prims.push([a[0], a[1], b[0], b[1], 2.4]);
    dp.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 1.3]);
  }
  bowl({ pts: blobOutline(prims, 3.0), R: 3.0, name: 'Venice', depth: [2.4], depthPts: dp });
  bowl({ pts: channel([[-50, -30], [-32, -32], [-12, -28], [8, -33], [28, -28], [48, -32]], 2.6), R: 2.2, name: 'Snake Run', depth: [1.3] });
  box({ x: 0, z: 30, yaw: Math.PI / 2, L: 12, W: 0.7, hA: 0.45, edges: ['l', 'r'], curb: 'yellow' });
  // signature: a long sculpted wave wall facing the sea, plus deck ledges and a volcano
  tint(quarter({ x: 30, z: 31.5, yaw: 0, w: 40, R: 4.2, H: 3.2, deck: 1.2, name: 'Wave Wall' }), 0xf7c9b4);
  tint(quarter({ x: -38, z: 31.5, yaw: 0, w: 30, R: 3.6, H: 2.4, deck: 1.2, name: 'Wave Wall' }), 0xbfe3e6);
  box({ x: -16, z: 24, yaw: 0.4, L: 8, W: 0.7, hA: 0.45, edges: ['l', 'r'], curb: 'red' });
  tint(pyramid({ x: 14, z: 27, L: 1, W: 1, H: 1.0, run: 2.8, name: 'Volcano' }), 0xf7c9b4);
  flatRail(-52, 20, -52, 32, 0.42);
  streetBlock({ x: -34, z: 20, yaw: Math.PI / 2, L: 5, W: 5, col: 0xf7c9b4 });
  tint(tabletop({ x: 23, z: 15, yaw: -Math.PI / 2, w: 4, R: 5.8, ang: 33, table: 4.3, down: 26 }), 0xbfe3e6);
  ledge(30, 23.5, Math.PI / 2, 10); flatRail(8, 8, 18, 8, 0.42, 0xff5a3c);
  zone('Venice', -58, 58, -24, 38); zone('Snake Run', -58, 58, -38, -24);
  spawn('deck', 'Deck', 'Oben auf dem Deck, Drop-in wo du willst', 0, 30, Math.PI / 2);
  spawn('deep', 'Deep End', 'Das tiefste Becken, 3,2 m', 32, 0, Math.PI);
  spawn('west', 'West-Becken', 'Grosses Becken mit Hip', -42, 0, Math.PI / 2);
  spawn('snake', 'Snake Run', 'Rinne entlang dem Strand', -48, -30, Math.PI / 2);
  smallLine({ x: -57.4, z: -21.5, yaw: Math.PI / 2, w: 5, n: 3 });
  MAP.paint = [{ k: 'tint', r: [-58, 58, -38, 38], c: [1.06, 1.0, 0.92] }, { k: 'deck', r: [-62, 62, 24, 42] }, { k: 'deck', r: [-62, 62, -42, -36] },
    { k: 'sun', c: [-20, 14], R: 5.5, a: [1.0, 0.78, 0.4], b: [0.96, 0.45, 0.4] }, { k: 'wave', r: [-56, 56, -24.5, -20], cs: [[0.98, 0.62, 0.5], [0.99, 0.82, 0.6], [0.55, 0.82, 0.86], [0.25, 0.56, 0.76]] }];
  MAP.bowlColor = 0x9ec4ec;
  MAP.palms = [[-56, 34], [-40, 34], [-20, 34], [20, 34], [40, 34], [56, 34], [-24, 12], [14, 10], [56, -20], [-56, -14]];
  MAP.benches = [[-50, 30, 0], [50, 30, Math.PI]];
  MAP.decals = [];
};

BUILD.city = () => {
  // buildings frame the streets (walls for the physics)
  box({ x: -46.5, z: -61.5, yaw: Math.PI / 2, L: 53, W: 23, hA: 16, mat: 'building', name: 'Gebäude', fac: 5 });
  box({ x: 47.5, z: -62, yaw: Math.PI / 2, L: 51, W: 22, hA: 26, mat: 'building', name: 'Gebäude', fac: 2 });
  box({ x: 49.5, z: 58.5, yaw: Math.PI / 2, L: 47, W: 29, hA: 14, mat: 'building', name: 'Gebäude', fac: 1 });
  box({ x: -46.5, z: 63.5, yaw: Math.PI / 2, L: 53, W: 19, hA: 20, mat: 'building', name: 'Gebäude', fac: 3 });
  box({ x: -67, z: -8, yaw: 0, L: 30, W: 12, hA: 12, mat: 'building', name: 'Gebäude', fac: 5 });
  box({ x: 67, z: 8, yaw: 0, L: 30, W: 12, hA: 18, mat: 'building', name: 'Gebäude', fac: 0 });
  // courthouse: raised entry, 8 stair with handrails and hubbas
  box({ x: -42, z: -44, yaw: Math.PI / 2, L: 30, W: 8, hA: 1.6, name: 'Gericht' });
  stairSet({ x: -42, z: -40, yaw: 0, n: 8, H: 1.6, tread: 0.42, W: 10, name: 'Gerichtstreppe', railColor: 0xf2c014 });
  for (const hx of [-48.2, -35.8]) box({ x: hx, z: -38.32, yaw: 0, L: 3.36, W: 0.9, hA: 2.1, hB: 0.5, edges: ['l', 'r'], curb: 'yellow' });
  box({ x: -52, z: -45, yaw: Math.PI / 2, L: 6, W: 0.7, hA: 2.05, edges: ['l', 'r'] });
  ramp({ x: -63.0, z: -44, yaw: Math.PI / 2, w: 8, prof: new Profile(0).lin(6.1, Math.atan(1.6 / 6)).flat(0.01, 1.6), name: 'Bank' });
  // plaza with planters and a long granite ledge, wall bank
  for (const [px, pz] of [[24, -26], [40, -26], [24, -40], [40, -40]]) box({ x: px, z: pz, yaw: 0, L: 5, W: 5, hA: 0.55, edges: ['l', 'r'], name: 'Planter' });
  box({ x: 32, z: -33, yaw: Math.PI / 2, L: 14, W: 0.8, hA: 0.5, edges: ['l', 'r'], name: 'Granit-Ledge' });
  bankUp({ x: 44, z: -47.5, yaw: Math.PI, w: 16, H: 1.4, run: 3.4 });
  flatRail(50, -18, 58, -18, 0.4); flatRail(50, -14, 58, -14, 0.4);
  // loading dock
  box({ x: 46, z: 40.5, yaw: Math.PI / 2, L: 30, W: 7, hA: 1.1, edges: ['r'], name: 'Loading Dock' });
  ramp({ x: 24.95, z: 40.5, yaw: Math.PI / 2, w: 7, prof: new Profile(0).lin(6, Math.atan(1.1 / 6)).flat(0.01, 1.1), name: 'Bank' });
  stairSet({ x: 61, z: 40.5, yaw: Math.PI / 2, n: 3, H: 1.1, tread: 0.45, W: 5 });
  tabletop({ x: 22, z: 18, yaw: Math.PI / 2, w: 3.5, R: 5.8, ang: 33, table: 4.3, down: 25, name: 'DIY Kicker', mat: 'wood' });
  tint(tabletop({ x: -33, z: -12, yaw: Math.PI / 2, w: 5, R: 8, ang: 38, table: 7.5, down: 28, name: 'Big Kicker', mat: 'wood' }), 0xd8c0a0);
  // drainage ditch
  bowl({ pts: outline([[-64, 34], [-40, 32], [-20, 34], [-17, 40], [-20, 46], [-40, 48], [-64, 46], [-67, 40]], 20), depth: [2.2, 2.2], R: 3.2, name: 'Kanal' });
  box({ x: -30, z: 22, yaw: Math.PI / 2, L: 8, W: 0.5, hA: 0.3, edges: ['l', 'r'], curb: 'red' });
  box({ x: -48, z: 22, yaw: Math.PI / 2, L: 8, W: 0.5, hA: 0.3, edges: ['l', 'r'], curb: 'red' });
  // street furniture
  box({ x: -24, z: 0, yaw: Math.PI / 4, L: 6, W: 6, hA: 0.3, edges: ['l', 'r'], name: 'Insel' });
  box({ x: 13, z: 24, yaw: 0, L: 4, W: 0.6, hA: 0.45, edges: ['l', 'r'], name: 'Bank-Ledge' });
  box({ x: -13, z: -22, yaw: 0, L: 4, W: 0.6, hA: 0.45, edges: ['l', 'r'], name: 'Bank-Ledge' });
  flatRail(-14, 12, -24, 12, 0.45);
  // more street: blocks, funboxes and quarters that close the ends of the avenue
  streetBlock({ x: 40, z: 21, yaw: Math.PI / 2, L: 8, W: 6, H: 1.0, col: 0xcfc8bc });
  streetBlock({ x: -40, z: -20, yaw: Math.PI / 2, L: 6, W: 5, col: 0xcfc8bc });
  pyramid({ x: -40, z: 15.5, L: 4, W: 3, H: 0.8, run: 2.4, name: 'Funbox' }); flatRail(-42, 15.5, -38, 15.5, 1.15, 0xff5a3c);
  tint(pyramid({ x: 54, z: -34, L: 3, W: 3, H: 1.0, run: 3, name: 'Funbox' }), 0xe0b089);
  ledge(-22, -20, 0, 10, 'red');
  quarter({ x: 0, z: 62, yaw: 0, w: 15, R: 3, H: 2.4 });
  zone('Gericht', -72, -10, -72, -10); zone('Plaza', 10, 72, -72, -10); zone('Loading Dock', 10, 72, 10, 72); zone('Kanal', -72, -10, 10, 72); zone('Kreuzung', -10, 10, -72, 72); zone('Kreuzung', -72, 72, -10, 10);
  spawn('kreuzung', 'Kreuzung', 'Mitten auf der Strasse', 0, 8, 0);
  spawn('gericht', 'Backstein-Treppe', '8er mit gelben Handrails und Hubbas', -42, -45, 0);
  spawn('plaza', 'Plaza', 'Planter, Granit-Ledge, Wallbank', 16, -33, Math.PI / 2);
  spawn('dock', 'Loading Dock', 'Dock-Kante grinden, Treppe runter', 34, 41, Math.PI / 2);
  spawn('kanal', 'Kanal', 'Betonkanal wie in LA', -42, 40, Math.PI / 2);
  smallLine({ x: 0, z: -71.4, yaw: 0, w: 7, hint: 'Turm mitten auf der Strasse, zwei grosse Sätze' });
  MAP.paint = [
    { k: 'asphalt', r: [-9, 9, -72, 72] }, { k: 'asphalt', r: [-72, 72, -9, 9] },
    { k: 'kerb', r: [-9, 9, 9, 72], dir: 'z' }, { k: 'kerb', r: [-9, 9, -72, -9], dir: 'z' }, { k: 'kerb', r: [9, 72, -9, 9], dir: 'x' }, { k: 'kerb', r: [-72, -9, -9, 9], dir: 'x' }, { k: 'bays', r: [6.55, 8.95, 15.55, 58.25], dir: 'z', side: 1 }, { k: 'bays', r: [-8.95, -6.55, 15.55, 58.25], dir: 'z', side: -1 }, { k: 'bays', r: [15.55, 58.25, 6.55, 8.95], dir: 'x', side: 1 }, { k: 'bays', r: [15.55, 58.25, -8.95, -6.55], dir: 'x', side: -1 }, { k: 'bays', r: [6.55, 8.95, -58.25, -15.55], dir: 'z', side: 1 }, { k: 'bays', r: [-8.95, -6.55, -58.25, -15.55], dir: 'z', side: -1 }, { k: 'bays', r: [-58.25, -15.55, 6.55, 8.95], dir: 'x', side: 1 }, { k: 'bays', r: [-58.25, -15.55, -8.95, -6.55], dir: 'x', side: -1 },
    { k: 'dash', r: [-0.12, 0.12, -72, 72], dir: 'z' }, { k: 'dash', r: [-72, 72, -0.12, 0.12], dir: 'x' },
    { k: 'zebra', r: [-9, 9, 10, 13.5], dir: 'x' }, { k: 'zebra', r: [-9, 9, -13.5, -10], dir: 'x' },
    { k: 'zebra', r: [10, 13.5, -9, 9], dir: 'z' }, { k: 'zebra', r: [-13.5, -10, -9, 9], dir: 'z' },
    { k: 'tint', r: [10, 72, -72, -10], c: [1.05, 0.92, 0.8] },
    { k: 'brick', r: [-72, -10, -36, -30] },
    { k: 'sun', c: [32, -33], R: 6.5, a: [0.98, 0.76, 0.4], b: [0.86, 0.42, 0.34] }, { k: 'wave', r: [-68, -12, 24, 30], cs: [[0.3, 0.36, 0.62], [0.6, 0.42, 0.7], [0.95, 0.55, 0.6], [0.99, 0.8, 0.5]] },
  ];
  MAP.palms = [[-12, -60], [12, -60], [-12, 60], [12, 60], [18, -12], [-18, 14], [62, -30], [-62, 26]];
  MAP.benches = [[14, -60, Math.PI / 2], [-14, 60, -Math.PI / 2]];
  MAP.decals = ['Loading Dock', 'Gericht'];
  MAP.city = true;
};

BUILD.big = () => {
  {
    const R = 3.7, H = 3.4;
    const p = new Profile(H).flat(3).qpDown(R, H).flat(6).qpUp(R, H).flat(3);
    const o = ramp({ x: 0, z: 0, yaw: Math.PI / 2, w: 14, prof: p, name: 'Vert', mat: 'wood', copings: [3, 3 + 2 * lt(R, H) + 6], metal: true });
    ramp({ x: 21.05, z: -7, yaw: 0, w: 3.4, prof: new Profile(0).lin(12, Math.atan(H / 12)).flat(0.01, H), mat: 'wood' });
    MEGA.vert = o;
  }
  {
    const TOP = 12, A = 45 * D2R;
    const roll = new Profile(TOP).flat(5).arc(7, 0, -A).lin((TOP - drop(7, A) - drop(14, A)) / Math.tan(A), -A).arc(14, -A, 0).flat(9);
    roll.arc(10, 0, 38 * D2R);
    const uLip = roll.len;
    const o = ramp({ x: 36, z: -12, yaw: 0, w: 7, prof: roll, name: 'Mega Roll-in' });
    const LH = 4.6, B = 30 * D2R;
    const land = new Profile(LH).flat(2).arc(8, 0, -B).lin((LH - drop(8, B) - drop(20, B)) / Math.tan(B), -B).arc(20, -B, 0).flat(12).qpUp(7.2, 6.4).flat(3);
    const lo = ramp({ x: 36, z: -12 + uLip + 12, yaw: 0, w: 9, prof: land, name: 'Mega Landing', copings: [land.len - 3] });
    KICKERS.push({ o, u: uLip, land: lo, target: 2 + 8 * Math.sin(B) + 3, mega: true });
    MEGA.roll = o; MEGA.land = lo; MEGA.gap = 12;
  }
  tint(quarter({ x: -14, z: 72, yaw: 0, w: 14, R: 4, H: 3.4, deck: 2, name: 'Quarter' }), 0x8fb8d8);
  tint(quarter({ x: -26, z: 30, yaw: -Math.PI / 2, w: 20, R: 4, H: 3.6, deck: 2, name: 'Quarter' }), 0x8fb8d8);
  // the middle of the hangar: quarter - big spine - quarter, then a street line and a funbox
  tint(quarter({ x: 14, z: 21, yaw: Math.PI, w: 14, R: 3.4, H: 2.6, deck: 2 }), 0xffc04c);
  { const p = new Profile(0).qpUp(3.4, 2.6), l = p.len; p.flat(0.12).qpDown(3.4, 2.6); tint(ramp({ x: 14, z: 33, yaw: 0, w: 12, prof: p, name: 'Spine', copings: [l, l + 0.12] }), 0xff8a4c); }
  tint(quarter({ x: 14, z: 53, yaw: 0, w: 16, R: 3.6, H: 3, deck: 2 }), 0xffc04c);
  streetBlock({ x: 14, z: 72, yaw: 0, L: 8, W: 7, H: 1.1, n: 4, col: 0x8fb8d8 });
  tint(pyramid({ x: -28, z: 58, L: 3, W: 3, H: 1, run: 3, name: 'Funbox' }), 0xff5a3c);
  ledge(0, 62, 0, 10); flatRail(26, 18, 26, 30, 0.45, 0xffc04c); flatRail(0, 28, 0, 40, 0.42, 0xff5a3c);
  zone('Vert', -2, 24, -14, 14); zone('Mitte', 0, 29, 14, 92); zone('Mega Ramp', 30, 46, -18, 92); zone('Kicker', -36, 0, -18, 92);
  spawn('mega', 'Mega Ramp', '12 m Roll-in, 12 m Gap', 36, -9.5, 0);
  spawn('vert', 'Vert', 'Drop-in vom Deck, 3,4 m', 1.5, 0, Math.PI / 2);
  spawn('mitte', 'Mitte', 'Spine und Quarters', 14, 26, 0);
  MAP.paint = [{ k: 'tint', r: [-36, 46, -18, 92], c: [0.98, 0.98, 1.0] }, { k: 'wave', r: [-22, -5, -16, 6], cs: [[1.0, 0.75, 0.3], [1.0, 0.54, 0.3], [0.95, 0.35, 0.26], [0.3, 0.34, 0.4]] }, { k: 'sun', c: [14, 46], R: 6, a: [1.0, 0.76, 0.32], b: [0.24, 0.32, 0.42] }];
  MAP.floor = 'wood'; MAP.lifts = [[29.2, -8, 0, 'mega'], [28.6, 62, 0, 'mega']]; // beside the tower, and where he rolls out after the landing
  smallLine({ x: -14, z: -17.4, yaw: 0, w: 6.6, hint: 'Vom Turm über zwei grosse Sätze in die Quarter' });
  MAP.palms = [[-32, -14], [-32, 86], [26, 88], [26, 20], [-4, 30], [-4, 60]];
  MAP.benches = [];
  MAP.decals = [];
};

// five jumps in one line: down from the tower, over a giant table, over a stack of containers, past the rails, a quick double and one more giant. Every landing is the run-up to the next one.
// At the end a big quarter in an arena; whoever rides back out of it goes up again with the lift
export const STACK = 2.59 * 3; // height of three containers on top of each other
BUILD.mega = () => {
  const TOP = 24, W = 12, Z0 = -9, p = new Profile(TOP).flat(9), lips = [], slopes = [], J = [];
  const down = (to, deg, r0, r1) => { const a = deg * D2R; p.arc(r0, 0, -a).lin((p.h - to - drop(r1, a)) / Math.tan(a), -a).arc(r1, -a, 0); };
  // run: flat before it, R and ang: the lip, table: how long it is, to: height of the next run-up. low: so much lower than the lip lies what he jumps over
  const jump = (name, run, R, ang, table, to, { low = 0, deg = 31, r0 = 9, r1 = 16 } = {}) => { const z0 = p.len; p.flat(run); const a = p.len; p.arc(R, 0, ang * D2R); const u = p.len; lips.push(u); if (low) p.jump(p.h - low); p.flat(table); const e = p.len; slopes.push(e + r0 * Math.sin(deg * D2R) + 0.4); down(to, deg, r0, r1); J.push({ name, u, table, low, z0, a, e }); };
  down(12.4, 43, 8, 17); jump('Erste Schanze', 7, 11, 34, 16, 6.6);
  jump('Über die Container', 9, 13, 40, 20, 3.2, { low: 13 * (1 - Math.cos(40 * D2R)) + 6.6 - STACK, r1: 18 });
  const g0 = p.len, G = 25, y0 = p.h; p.lin(G, -1.8 * D2R); const g1 = p.h; // rails on both sides, the middle is free
  const quick = { deg: 22, r0: 6, r1: 12 }; jump('Der Doppel', 1, 14, 19, 9, 1.9, quick); jump('Der Doppel', 7, 14, 19, 9, 1.4, quick);
  jump('Letzte Schanze', 9, 13, 36, 14, 0, { r1: 14 }); p.flat(0.01, 0);
  const o = tint(ramp({ x: 0, z: Z0, yaw: 0, w: W, prof: p, name: 'Mega Line' }), 0xf2d3a0), box0 = J.find((j) => j.low); o.open = true; o.fast = 14.6; o.hole = [box0.u, box0.e];
  J.forEach((j) => KICKERS.push({ o, u: j.u, land: o, target: j.e + (j.low || j.table > 12 ? 7 : 3), low: !!j.low, mega: true })); MEGA.line = edges({ o, lips, slopes, J, deck: 8.2, start: 3, back: 13.6, stack: o.hole });
  // the rails: a long one and a box, to be reached from the landing before them
  { const z = Z0 + g0, h = (d) => lerp(y0, g1, d / G), sl = -1.8 * D2R, w = 1.2, x = 4.2; // the ends of the rail are bent down and the box has a wedge at either end: nobody rides into an edge
    addRail([[2.6, 0.05], [3.7, 0.42], [21.4, 0.42], [22.5, 0.05]].map(([d, y]) => ({ x: -4.2, y: h(d) + y, z: z + d })), 'rail', 0.04, { color: 0xf2c014 });
    tint(box({ x, z: z + 12.5, yaw: 0, L: 14, W: w, hA: h(5.5) + 0.42, hB: h(19.5) + 0.42, base: h(19.5) - 0.02, edges: ['l', 'r'], curb: 'red' }), 0x8fb8d8);
    for (const [d, yaw, k] of [[5.52 - 2, 0, 1], [19.48 + 2, Math.PI, -1]]) tint(ramp({ x, z: z + d, yaw, w, prof: new Profile(h(d)).lin(2, Math.atan(0.21 + k * Math.tan(sl))), name: 'Box' }), 0x8fb8d8).base = Math.min(h(d), h(d + k * 2)) - 0.02; }
  // the arena: behind the last landing between quarters, the big one at its end throws him highest
  const end = Z0 + p.len, Q = end + 40, side = end + 24, blue = 0x8fb8d8; MAP.end = end;
  tint(quarter({ x: 0, z: Q, yaw: 0, w: 24, R: 7, H: 6, deck: 3, name: 'Mega Quarter' }), 0xf2d3a0);
  for (const s of [-1, 1]) tint(quarter({ x: s * 14.7, z: side, yaw: s * Math.PI / 2, w: 22, R: 3, H: 2.4, deck: 1.35, name: 'Quarter' }), blue);
  tint(pyramid({ x: 9.2, z: end + 26, L: 3, W: 1.6, H: 0.8, run: 2.6, name: 'Funbox' }), 0xff8a4c); flatRail(9.2, end + 23.8, 9.2, end + 28.2, 1.22, 0xf2c014); flatRail(-9, end + 20, -9, end + 31, 0.42, 0xff5a3c);
  // beside the line, back to the tower: a street line on either side
  const back = (x, k) => { ledge(x - 1.6, end - 12, 0, 8, k > 0 ? 'yellow' : 'red'); tint(tabletop({ x: x + 1, z: end - 30, yaw: Math.PI, w: 4.4, R: 5.5, ang: 27, table: 4, down: 23, name: 'Kicker' }), k > 0 ? 0xffb84c : 0x7fc4c0); flatRail(x, end - 56, x, end - 66, 0.42, k > 0 ? 0xff5a3c : 0xf2c014);
    tint(pyramid({ x, z: end - 84, L: 4, W: 2.4, H: 0.9, run: 2.7, name: 'Funbox' }), k > 0 ? 0x8fb8d8 : 0xff8a4c); ledge(x + 1.2, end - 106, 0, 9, 'yellow'); tint(tabletop({ x: x - 0.4, z: end - 122, yaw: Math.PI, w: 4.4, R: 6, ang: 29, table: 4.4, down: 24, name: 'Kicker' }), k > 0 ? 0x7fc4c0 : 0xffb84c); flatRail(x, end - 150, x, end - 160, 0.42, 0x1f9a9c); };
  back(-12.6, 1); back(12.6, -1);
  zone('Turm', -W / 2, W / 2, -13, Z0 + lips[0]); J.forEach((j, i) => zone(j.name, -W / 2, W / 2, Z0 + j.u, Z0 + (i === 1 ? g0 : J[i + 1]?.u ?? p.len))); zone('Rails', -W / 2, W / 2, Z0 + g0, Z0 + lips[2]); zone('Arena', -19, 19, end, end + 60); zone('Rückweg', -19, 19, -13, end);
  spawn('oben', 'Ganz oben', '24 m hoch, fünf Sprünge vor dir', 0, Z0 + 6, 0); spawn('arena', 'Arena', 'Unten zwischen den Quarters', 0, end + 14, 0);
  MAP.lifts = [[0, end + 3, 0, 'oben', 7.6, -1], [-12.6, 8, 0, 'oben'], [12.6, 8, 0, 'oben']]; MAP.palms = []; MAP.benches = []; MAP.decals = [];
  if (Math.abs(BOUNDS.z1 - (Q + 9.93)) > 1) console.warn('Mega Line: bounds z1 should be', (Q + 9.93).toFixed(1));
};

BUILD.tutorial = () => {
  let z = -8;
  const st = (len, title, text, goal) => { TUTORIAL.push({ z0: z, z1: z + len, title, text, goal }); zone(title, -16, 16, z, z + len); const z0 = z; z += len; return z0; };
  const kick = (zz, big = false) => tabletop({ x: 0, z: zz + (big ? 10 : 8), yaw: 0, w: big ? 7 : 6, R: big ? 8.5 : 6, ang: big ? 42 : 32, table: big ? 7 : 4.5, down: big ? 30 : 26 });
  st(30, 'Pushen', 'Halte W zum Anschieben. Mit A und D lenkst du. Fahr schneller als 20 km/h.', 'push');
  st(26, 'Springen', 'Halte die Leertaste und lass los. Je länger du hältst, desto höher springst du. Halte sie fast eine Sekunde für einen hohen Sprung.', 'jump');
  let z0 = st(34, 'Tailwhip', 'Leertaste halten und oben am Kicker loslassen. Dann halte in der Luft Q und lass los, wenn das Deck fast rum ist.', 'whip'); kick(z0 + 6);
  z0 = st(34, 'Barspin', 'Mit der Leertaste abspringen und in der Luft E halten. Lass los, wenn der Lenker fast rum ist.', 'bar'); kick(z0 + 6);
  z0 = st(34, 'Superman', 'Mit der Leertaste abspringen und in der Luft F halten: die Beine gehen nach hinten. Vor der Landung loslassen.', 'superman'); kick(z0 + 6);
  z0 = st(34, 'Spin', 'Mit der Leertaste abspringen und in der Luft A oder D halten. Lass los, wenn du fast gerade stehst.', 'spin'); kick(z0 + 6);
  z0 = st(34, 'Heelwhip', 'Mit der Leertaste abspringen und in der Luft T halten: ein Whip in die andere Richtung.', 'heel'); kick(z0 + 6);
  z0 = st(32, 'Grind', 'Fahr gerade auf die Rail zu, halte die Leertaste fast eine Sekunde und lass kurz vor der Rail los. Auf der Rail hältst du mit A und D die Balance.', 'grind'); flatRail(0, z0 + 8, 0, z0 + 24, 0.42);
  z0 = st(28, 'Manual', 'Halte Shift auf dem Pad: Manual. Mit W und S hältst du die Balance.', 'manual'); box({ x: 0, z: z0 + 12, yaw: 0, L: 10, W: 3, hA: 0.25, edges: ['l', 'r'], name: 'Manual Pad' });
  z0 = st(44, 'Backflip', 'Am grossen Kicker mit der Leertaste abspringen und in der Luft S halten. Lass los, wenn du fast wieder aufrecht bist.', 'flip_back'); kick(z0 + 6, true);
  z0 = st(44, 'Frontflip', 'Am grossen Kicker mit der Leertaste abspringen, W loslassen und in der Luft neu halten. Lass los, wenn du fast wieder aufrecht bist.', 'flip_front'); kick(z0 + 6, true);
  z0 = st(36, 'Rausspringen', 'Fahr die Quarter hoch und drück oben die Leertaste: du springst hoch und wieder rein. Drück sie in der Luft nochmal, dann landest du oben auf dem Deck. So kommst du auch aus jeder Bowl raus.', 'out');
  quarter({ x: 0, z: z0 + 24, yaw: 0, w: 16, R: 3, H: 2.4, deck: 6 });
  spawn('start', 'Start', 'Station 1: Pushen', 0, 0, 0);
  spawn('kicker', 'Kicker-Tricks', 'Ab Station 3: Tailwhip, Barspin, Superman', 0, TUTORIAL[2].z0 + 1, 0);
  spawn('grind', 'Grind und Manual', 'Station 8 und 9', 0, TUTORIAL[7].z0 + 1, 0);
  spawn('flip', 'Flips', 'Station 10 und 11', 0, TUTORIAL[9].z0 + 1, 0);
  MAP.floor = 'wood'; MAP.timber = true; MAP.paint = [{ k: 'lane', r: [-10, 10, -12, z - 12], cs: [[0.3, 0.45, 0.7], [0.38, 0.69, 0.69], [0.95, 0.76, 0.42], [0.91, 0.52, 0.39]] }, { k: 'brick', r: [-22, -12.2, -14, 436] }, { k: 'brick', r: [12.2, 22, -14, 436] }];
  MAP.palms = [];
  // seats between planters on both sides (lane.js)
  MAP.benches = []; for (let q = 27, i = 0; q < z - 30; q += 26, i++) MAP.benches.push(i % 2 ? [-14, q, 0] : [14, q, Math.PI]);
  MAP.decals = [];
};

// ---------------------------------------------------------------- dirt: shaped earth with soft shoulders
// meadow, mountain side in the north, valley in the south; from 110 m on the mountains rise
export const COUNTRY = { tile: 'alp', k: 0.86, lift: 95, ox: 2350, oz: 2500,
  far: (x, z) => { const b = BOUNDS; return Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.z0 - z, 0, z - b.z1)); },
  r: (x, z) => { const b = BOUNDS, d = COUNTRY.far(x, z); return d < 110 ? 0 : smoothstep(110, 860, d) * (0.45 + 0.55 * smoothstep(-200, 700, Math.max(0, b.z0 - 5 - z) - Math.max(0, z - b.z1 - 16) * 0.4 + Math.abs(x) * 0.7)); },
  rest: (x, z, t) => { const b = BOUNDS, d = COUNTRY.far(x, z); if (d < 4) return 0; const n = Math.max(0, b.z0 - 5 - z), s = Math.max(0, z - b.z1 - 16), e = smoothstep(4, 46, d);
    return e * (1.2 + fbm(x * 0.018, z * 0.018, 3) * 5) + n * 0.24 * smoothstep(0, 70, n) * (1 - 0.6 * smoothstep(300, 1400, n)) - Math.min(s, 700) * 0.13 * smoothstep(0, 80, s) + COUNTRY.r(x, z) * (COUNTRY.lift + COUNTRY.k * t); } };
const country = (x, z) => COUNTRY.rest(x, z, COUNTRY.far(x, z) > 110 ? tile(COUNTRY.tile, x + COUNTRY.ox, z + COUNTRY.oz) : 0);
const shoulder = (d) => (d <= 0 ? 0 : d < 0.6 ? d * d / 1.2 : d - 0.3);
/** profile along +u, w wide on top. side: how steep the shoulders are (1: 45 degrees). Those of a jump are flat enough to ride off and back up without a knock */
function mound({ x, z, yaw = 0, w, prof, name = 'Dirt', lane = true, side = 1 }) {
  let H = 0; for (let u = 0; u <= prof.len; u += 0.2) H = Math.max(H, prof.at(Math.min(u, prof.len - 1e-4))); const ext = w / 2 + H / side + 0.32 + (side < 1 ? 0.5 : 0);
  const o = { kind: 'mound', x, z, yaw, w, prof, name, mat: 'dirt', ext, H, lane }; frame(o); o.u0 = 0; o.u1 = prof.len; o.v0 = -ext; o.v1 = ext; rectBB(o, 0, prof.len, -ext, ext);
  o.raw = (u, v) => { const p = prof.at(clamp(u, 0, prof.len)), s = Math.abs(v) - w / 2, r = p - shoulder(s) * side, k = s > 0 && side < 1 ? Math.min(0.4, p * 0.4) * smoothstep(0, 0.5, s) : 0; return k < 1e-3 || r > k ? r : r > -k ? (r + k) ** 2 / (4 * k) : r + k; }; // its foot is round
  o.h = (u, v) => { if (u < 0 || u > prof.len) return NaN; const h = o.raw(u, v); return h > 0 ? h : NaN; };
  return register(o);
}
/** free height function over a rectangle; wt = share of bare dirt */
function field({ x, z, yaw = 0, L, W, fn, wt, name }) {
  const o = { kind: 'field', x, z, yaw, L, W, name, mat: 'dirt', raw: fn, wt }; frame(o); o.u0 = -L / 2; o.u1 = L / 2; o.v0 = -W / 2; o.v1 = W / 2; rectBB(o, -L / 2, L / 2, -W / 2, W / 2);
  o.h = (u, v) => { if (Math.abs(u) > L / 2 || Math.abs(v) > W / 2) return NaN; const h = fn(u, v); return h > 0 ? h : NaN; }; return register(o);
}
// Jumps for the bike: H high, ang steep, and as long as somebody needs who comes with v (m/s). At nine tenths of that pace he still reaches the slope behind it
const flight = (v, a, H, k) => reach(v, Math.tan(a), H, H * k);
const SIDE = 0.6;
function dirtTable({ x, z, yaw = 0, w = 3.4, H, ang, v, down = 21, name = 'Table', wood = false }) {
  const a = ang * D2R, d = down * D2R, table = flight(v, a, H, 0.4) - 0.6 * H / Math.tan(d) - 0.9, shape = (h) => landing(new Profile(0).arc(h / (1 - Math.cos(a)), 0, a).flat(table), h, d).flat(0.01, 0), p = shape(H), u = p.segs[0].len;
  const m = mound({ x, z, yaw, w, prof: wood ? shape(H - 0.04) : p, name, side: SIDE }), o = wood ? ramp({ x, z, yaw, w, prof: p, name, mat: 'wood' }) : m; // boards lie on the heap
  KICKERS.push({ o, u, land: o, target: u + table + (p.len - u - table) * 0.42 }); return o;
}
function dirtGap({ x, z, yaw = 0, w = 3.6, H, ang, v, down = 22, name = 'Gap', wood = false }) {
  const a = ang * D2R, s = Math.sin(yaw), c = Math.cos(yaw), lip = (h) => new Profile(0).arc(h / (1 - Math.cos(a)), 0, a), heap = (h) => lip(h).flat(0.25).lin(h / Math.tan(62 * D2R), -62 * D2R).flat(0.01, 0), p = lip(H), u = p.len;
  const m = mound({ x, z, yaw, w, prof: heap(wood ? H - 0.04 : H), name, side: SIDE }), o = wood ? ramp({ x, z, yaw, w, prof: p, name, mat: 'wood' }) : m;
  const q = new Profile(0).lin(H / Math.tan(40 * D2R), 40 * D2R), f = q.len; landing(q.flat(1.4), H, down * D2R).flat(0.01, 0); const at = u + flight(v * 0.9, a, H, 0.9) - 1.4 - f, l = mound({ x: x + s * at, z: z + c * at, yaw, w: w + 1.2, prof: q, name: name + ' Landung', side: SIDE });
  KICKERS.push({ o, u, land: l, target: f + 1.4 + (q.len - f - 1.4) * 0.38, mega: H > 2.2 }); return z + c * (at + q.len);
}
const dirtQuarter = ({ x, z, yaw = 0, w, R = 3.6, H = 2.4, deck = 4, name = 'Dirt Quarter' }) => mound({ x, z, yaw, w, name, prof: new Profile(0).qpUp(R, H).flat(deck).lin(H / Math.tan(40 * D2R), -40 * D2R).flat(0.01, 0) });
/** oval pump track: rollers on the straights, berms in the turns */
function pump({ x, z, yaw = 0, half, R, hw = 1.75, n = 4, h = 0.52 }) {
  const loc = (u, v) => { const q = clamp(u, -half, half), du = u - q, turn = Math.abs(u) > half, r = turn ? Math.hypot(du, v) : Math.abs(v), l = r - R; return { l, q, turn, a: turn ? Math.abs(Math.atan2(Math.abs(du), Math.abs(v))) : 0 }; };
  return field({ x, z, yaw, L: (half + R) * 2 + hw * 2 + 5, W: R * 2 + hw * 2 + 5, name: 'Pumptrack', wt: (u, v) => 1 - smoothstep(hw * 0.95, hw + 0.7, Math.abs(loc(u, v).l)), fn: (u, v) => {
    const { l, q, turn, a } = loc(u, v), al = Math.abs(l), side = smoothstep(hw + 1.35, hw * 0.85, al), t = (q + half) / (2 * half), roll = turn ? 0 : h * (0.5 - 0.5 * Math.cos(t * n * TAU)) * 1.02;
    const e = smoothstep(0, 0.5, a), bank = turn ? e * (0.16 + 0.62 * Math.pow(clamp((l + hw) / (2 * hw), 0, 1), 1.7) * 1.9) * (l > hw ? Math.max(0, 1 - (l - hw) / 1.6) : 1) : 0; return Math.max(roll * side, bank * (l < 0 ? side : 1), 0.05 * side) - 0.02; } });
}
const lane = (x0, x1, z0, z1, k = 1) => MAP.lanes.push([x0, x1, z0, z1, k]);
const TAU = Math.PI * 2;
BUILD.bikepark = () => {
  MAP.lanes = [];
  // start hill: steep grass at the back, wide deck, long roll-in
  { const A = 27 * D2R, H = 7.6, p = new Profile(0).lin(H / Math.tan(48 * D2R), 48 * D2R).flat(7.5, H).arc(10, 0, -A).lin((H - drop(10, A) - drop(15, A)) / Math.tan(A), -A).arc(15, -A, 0).flat(0.01, 0); mound({ x: -9, z: -112, w: 66, prof: p, name: 'Starthügel' }); }
  // every jump is built for the pace he has there with W held, a little more on the first one below the hill
  const z0 = -66, V = (i, v) => (i ? v : 16.2);
  { let z = z0; [[1, 19], [1.15, 21], [1.3, 23]].forEach(([H, ang], i) => { const o = dirtTable({ x: -38, z, H, ang, v: V(i, 14.2), name: 'Flow S' }); z += o.prof.len + 12; }); }
  field({ x: -38, z: 71, L: 28, W: 6.4, name: 'Rollers', wt: (u, v) => smoothstep(2.6, 1.8, Math.abs(v)), fn: (u, v) => 0.5 * (0.5 - 0.5 * Math.cos((u + 14) / 28 * TAU * 2)) * smoothstep(3.1, 1.7, Math.abs(v)) - 0.02 });
  { let z = z0; [[1.7, 28], [1.9, 30], [2.1, 32]].forEach(([H, ang], i) => { const o = dirtTable({ x: -23, z, w: 4, H, ang, v: V(i, 14), down: 23, name: 'Dirt M' }); z += o.prof.len + 13; }); }
  // slopestyle: wooden kickers, a wooden box, a pyramid to choose the side
  { let z = dirtGap({ x: -7, z: z0, w: 3.8, H: 1.7, ang: 30, v: V(0), wood: true, name: 'Slopestyle' }) + 12;
    const o = tint(dirtTable({ x: -7, z, w: 4.6, H: 1.8, ang: 30, v: V(1, 14.1), down: 22, name: 'Box', wood: true }), 0xd8c0a0); z += o.prof.len + 12; z = dirtGap({ x: -7, z, w: 4, H: 1.9, ang: 32, v: V(2, 13.9), wood: true, name: 'Slopestyle' }); }
  field({ x: -7, z: 74, L: 17, W: 14, name: 'Hip', wt: (u, v) => smoothstep(8.4, 7, Math.max(Math.abs(u), Math.abs(v))), fn: (u, v) => { const d = Math.min(8.4 - Math.abs(u), 6.9 - Math.abs(v)); return 2.1 * smoothstep(0, 6.2, d + 0.4) - 0.03; } });
  { let z = z0; [[2.2, 34, 'Big Line'], [2.5, 37, 'Big Line'], [2.8, 40, 'Moon Gap']].forEach(([H, ang, name], i) => { z = dirtGap({ x: 12, z, w: 4.8, H, ang, v: V(i, 13.8), down: 24, name }) + 14; }); }
  pump({ x: 36, z: 10, half: 24, R: 6.8 });
  dirtQuarter({ x: -14, z: 96, w: 62, R: 4.4, H: 3.1 }); dirtQuarter({ x: 36, z: 96, w: 18, H: 2.2, R: 3.4 });
  lane(-41, -35, -98, 94); lane(-26.8, -19.2, -98, 94); lane(-10.8, -3.2, -98, 94); lane(8, 16, -98, 94); lane(-45, 46, 86, 99, 0.8); lane(-42.4, 17, -106, -96.4, 0.95); lane(25, 47, -34, -18, 0.5); lane(22, 47, 40, 58, 0.5);
  zone('Starthügel', -52, 26, -112, -74); zone('Pumptrack', 25, 52, -36, 56); zone('Flow Line', -52, -31, -74, 88); zone('Dirt Jumps', -31, -15, -74, 88); zone('Slopestyle', -15, 2, -74, 88); zone('Big Line', 2, 25, -74, 88); zone('Dirt Quarters', -52, 52, 88, 112);
  spawn('dirt', 'Dirt Jumps', 'Drei grosse Tables hintereinander', -23, -101, 0); spawn('style', 'Slopestyle', 'Holzkicker, Box und Hip', -7, -101, 0); spawn('big', 'Big Line', 'Drei Gaps, 15 bis 20 Meter weit', 12, -101, 0); spawn('flow', 'Flow Line', 'Kleine Tables und Rollers', -38, -101, 0); spawn('pump', 'Pumptrack', 'Wellen und Anlieger ohne Pause', 29.2, -12, 0);
  Object.assign(MAP, { palms: [], benches: [], decals: [], lifts: [[2.5, 82, 0, 'big'], [-30.5, 82, 0, 'dirt']], starts: [[-38, -97.4, 3.3, 'FLOW', 0x2c8a48, 4], [-23, -97.4, 3.3, 'DIRT', 0x1d5cb0, 1], [-7, -97.4, 3.3, 'STYLE', 0xdc5a1c, 2], [12, -97.4, 3.3, 'BIG', 0x1c1e23, 0]] });
};
BUILD.biketut = () => {
  MAP.lanes = []; let z = -8;
  const st = (len, title, text, goal) => { TUTORIAL.push({ z0: z, z1: z + len, title, text, goal }); zone(title, -16, 16, z, z + len); const z0 = z; z += len; return z0; };
  const kick = (zz, big = false) => dirtTable({ x: 0, z: zz + 8, w: big ? 5 : 4.4, H: big ? 2 : 1.35, ang: big ? 33 : 27, v: 14.3, name: 'Table' });
  st(30, 'Treten', 'Halte W zum Treten. Mit A und D lenkst du. Fahr schneller als 25 km/h.', 'push');
  st(26, 'Bunny Hop', 'Halte die Leertaste und lass los. Je länger du hältst, desto höher springst du.', 'jump');
  let z0 = st(46, 'Tailwhip', 'Fahr über den Table und halte in der Luft Q. Der Rahmen dreht, solange du drückst. Lass los, wenn er fast rum ist.', 'whip'); kick(z0 + 6);
  z0 = st(46, 'Barspin', 'Über den Table und in der Luft E halten. Der Lenker dreht, solange du drückst. Lass los, wenn er fast rum ist.', 'bar'); kick(z0 + 6);
  z0 = st(46, 'Superman', 'Über den Table und in der Luft F halten: die Beine gehen nach hinten. Vor der Landung loslassen.', 'superman'); kick(z0 + 6);
  z0 = st(46, 'No Hander', 'Über den Table und in der Luft X halten: beide Hände weg vom Lenker. Vor der Landung loslassen.', 'nohander'); kick(z0 + 6);
  z0 = st(46, 'Spin', 'Über den Table und in der Luft A oder D halten. Du drehst dich, solange du drückst. Lass los, wenn du fast gerade stehst.', 'spin'); kick(z0 + 6);
  z0 = st(46, 'Oppo Whip', 'Über den Table und in der Luft T halten: ein Tailwhip in die andere Richtung.', 'heel'); kick(z0 + 6);
  st(30, 'Manual', 'Halte Shift: Manual auf dem Hinterrad. Mit W und S hältst du die Balance.', 'manual');
  z0 = st(56, 'Backflip', 'Am grossen Table abspringen und in der Luft S halten. Lass los, wenn du fast wieder aufrecht bist.', 'flip_back'); kick(z0 + 6, true);
  z0 = st(56, 'Frontflip', 'Am grossen Table abspringen, W loslassen und in der Luft neu halten. Lass los, wenn du fast wieder aufrecht bist.', 'flip_front'); kick(z0 + 6, true);
  z0 = st(70, 'Der Gap', 'Nimm Anlauf mit W und spring über das Loch. Fahr gerade an und lande auf der Schräge.', 'gap'); dirtGap({ x: 0, z: z0 + 18, w: 4.6, H: 1.9, ang: 31, v: 14.3, name: 'Gap' });
  spawn('start', 'Start', 'Station 1: Treten', 0, 0, 0); spawn('kicker', 'Sprung-Tricks', 'Ab Station 3: Tailwhip, Barspin, Superman', 0, TUTORIAL[2].z0 + 1, 0); spawn('flip', 'Flips und Gap', 'Station 10 bis 12', 0, TUTORIAL[9].z0 + 1, 0);
  lane(-3.2, 3.2, -8, z + 4); lane(-5.1, 5.1, -10, 11.2); for (const t of TUTORIAL.slice(1)) lane(-9, 9, t.z0 - 1.2, t.z0 + 1.2, 0.55);
  Object.assign(MAP, { palms: [], benches: [], decals: [], starts: [[0, 12, 6.4, 'START', 0xe0603f, 0, 1], [0, z - 4, 6.4, 'ZIEL', 0x24477f, 7, 1]] });
  // who watches: at the start, by the logs beside every jump, at the finish
  MAP.fans = [...[[-8.6, -6], [-9.3, 0.6], [-8.5, 2.4], [-9, 9.2], [8.5, -5.6], [9.2, -0.4], [8.6, 1.6], [9.1, 8.2]].map(([x, q]) => [x, q, 0, q + 2]), ...TUTORIAL.slice(2).flatMap((t, i) => { const s = i % 2 ? -1 : 1; return [[s * 8.7, t.z0 + 13, 0, t.z0 + 17], [s * 9.1, t.z0 + 17.3, 0, t.z0 + 15]]; }),
    ...[[-8.5, -25], [-9.2, -21], [-8.5, -17.5], [-9, -4], [8.6, -24], [9.3, -19.5], [8.5, -16], [8.7, -9.5]].map(([x, q]) => [x, z + q, 0, z + q - 3])];
};
function trailLayout() {
  const T = TRAIL = new Trail(TRAILS[MAP.id], Profile); Object.assign(BOUNDS, T.bounds); Object.assign(MAP, { bounds: { ...T.bounds }, benches: [], palms: [], decals: [] }); grid();
  KICKERS.push(...T.kickers(heightAt));
  // gates: each one adds a few seconds to the clock of a run. Evenly spread, where the track runs straight, with free ground on both sides and room before the next jump: in a bend he would cut into the foot of the arch
  const G = MAP.gates, end = T.len - 22, turn = (s) => { const d = T.yaw(Math.min(T.len, s + 9)) - T.yaw(Math.max(0, s - 9)); return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) * 57.3; }, steep = (s) => Math.max(...[-1, 1].map((e) => Math.abs(T.height(...T.point(s, e * (T.at(T.w, s) + 2.2)), true) - T.at(T.y, s))));
  T.gates = []; for (let i = 1; i < G; i++) { const want = 9 + (end - 9) * i / G; let b = null; for (let s = want - 70; s <= want + 70; s += 1) { const room = Math.min(...T.feats.map((f) => s < f.s0 ? (f.s0 - s) / 2 : (s - f.s1) / (f.lip ? 2.4 : 1))); if (room <= 2.5) continue; const c = turn(s) + Math.abs(s - want) * 0.25 - Math.min(room, 9) * 1.5 + Math.max(0, steep(s) - 1) * 14; if (!b || c < b.c) b = { s, c }; } T.gates.push(b ? b.s : want); } T.gates.push(end);
  const spots = [['start', 'Start', 'Ganz oben am Starttor', 6]], big = T.feats.filter((f) => f.o.big || f.kind === 'drop'); const mid = T.len / 2;
  const near = (s) => { let b = null; for (const f of T.feats) if (f.lip && (!b || Math.abs(f.s0 - s) < Math.abs(b.s0 - s))) b = f; return b; };
  const m = near(mid); if (m) spots.push(['mitte', 'Streckenmitte', 'Kurz vor dem Sprung in der Mitte', Math.max(4, m.s0 - 28)]); const g = big.filter((f) => f.o.big && !f.o.mega).pop(); if (g) spots.push(['gap', 'Grosser Gap', 'Mit Anlauf über das grosse Loch', Math.max(4, g.s0 - 34)]); const M = T.feats.find((f) => f.o.mega); if (M) spots.push(['mega', 'Riesensprung', 'Schussfahrt und dann der weiteste Sprung', M.s0 - 56]);
  // he stands where the track runs straight, with a run-up in front of him: not in the middle of a bend and not at the foot of a jump
  const good = (u) => u >= 4 && ![0, 6, 12, 18].some((e) => T.feat(u + e)) && [0, 1.5].every((e) => Math.abs(T.at(T.k, u + e)) < 0.008);
  const even = (s) => { for (let d = 0; d < 260; d += 0.5) { if (good(s - d)) return s - d; if (d < 15 && good(s + d)) return s + d; } return s; }, used = [];
  for (const [id, name, hint, want] of spots) { const s = id === 'start' ? want : even(want); if (used.some((u) => Math.abs(u - s) < 40)) continue; used.push(s); const [x, z] = T.point(s); spawn(id, name, hint, x, z, T.yaw(s)); }
}
function layout() { TRAIL = null; LAND = MAP.theme === 'dirt' ? country : null; (MAP.trail ? trailLayout : BUILD[MAP.id])(); if (MAP.timber) for (const o of OBS) if (o.kind !== 'bowl' && o.mat !== 'building') o.mat = 'wood'; /* looks and sounds like timber */ for (const s of SPAWNS) s.y = heightAt(s.x, s.z); }

// ---------------------------------------------------------------- the park one builds oneself
// A piece is [kind, size 0..2, x, z, turn]: x and z are its middle in half metres, turn counts steps of 15 degrees.
export const PIECES = [
  { id: 'kicker', name: 'Kicker', rank: 1, make: (p, s) => tabletop({ ...p, ...[{ w: 3, R: 4.4, ang: 28, table: 2.6, down: 24 }, { w: 4, R: 5.8, ang: 33, table: 4.3, down: 26 }, { w: 5, R: 8, ang: 38, table: 7.5, down: 28, name: 'Big Kicker' }][s] }) },
  { id: 'quarter', name: 'Quarter', rank: 1, make: (p, s) => quarter({ ...p, ...[{ w: 5, R: 2.4, H: 1.5 }, { w: 9, R: 2.8, H: 2.2 }, { w: 14, R: 3.2, H: 2.8 }][s] }) },
  { id: 'mini', name: 'Miniramp', rank: 1, make: (p, s) => { const [w, R, H, F] = [[5, 2.1, 1.2, 3.2], [8, 2.3, 1.55, 4.6], [10, 3, 2.4, 5.6]][s]; return ramp({ ...p, w, prof: new Profile(H).flat(1.8).qpDown(R, H).flat(F).qpUp(R, H).flat(1.8), name: 'Miniramp', copings: [1.8, 1.8 + lt(R, H) * 2 + F] }); } },
  { id: 'spine', name: 'Spine', rank: 1, make: (p, s) => { const [w, R, H] = [[4, 2.3, 1.1], [7, 2.6, 1.6], [10, 2.9, 2.1]][s], q = new Profile(0).qpUp(R, H), L = q.len; q.flat(0.12).qpDown(R, H); return ramp({ ...p, w, prof: q, name: 'Spine', copings: [L, L + 0.12] }); } },
  { id: 'funbox', name: 'Funbox', rank: 1, make: (p, s) => pyramid({ ...p, ...[{ L: 1, W: 1, H: 0.7, run: 2.3 }, { L: 4, W: 3, H: 0.9, run: 2.8 }, { L: 6, W: 5, H: 1.25, run: 3.6 }][s], name: 'Funbox' }) },
  { id: 'bank', name: 'Bank', rank: 1, make: (p, s) => bankUp({ ...p, ...[{ w: 4, H: 0.9, run: 3, deck: 1.4 }, { w: 7, H: 1.3, run: 4, deck: 1.8 }, { w: 11, H: 1.8, run: 5.2, deck: 2.2 }][s] }) },
  { id: 'stairs', name: 'Treppe', rank: 1, make: (p, s) => streetBlock({ ...p, ...[{ L: 3, W: 4, H: 0.6, n: 2 }, { L: 5, W: 5, H: 0.9, n: 3 }, { L: 6, W: 6, H: 1.4, n: 5 }][s] }) },
  { id: 'rollers', name: 'Wellen', rank: 1, make: (p, s) => { const q = new Profile(0); for (let i = 0; i < s + 2; i++) q.arc(4, 0, 20 * D2R).arc(4, 20 * D2R, -20 * D2R).arc(4, -20 * D2R, 0); q.flat(0.01, 0); return ramp({ ...p, w: 4, prof: q, name: 'Rollers' }); } },
  { id: 'bowl', name: 'Bowl', rank: 0, make: ({ x, z, yaw = 0 }, s) => { const f = (u, v) => [x + u * Math.sin(yaw) + v * Math.cos(yaw), z + u * Math.cos(yaw) - v * Math.sin(yaw)], [l, d, R] = [[[[0, 0, 5]], 1.5, 2.3], [[[-3.4, 0.6, 5], [3.4, -0.6, 4.4]], 2.1, 2.7], [[[-6.5, 0, 6.2], [1.5, 1.2, 4.6], [7.5, -1, 5.4]], 2.7, 3]][s]; return bowl({ pts: blobOutline(l.map(([u, v, r]) => [...f(u, v), r]), 3), R, name: 'Bowl', depth: [d] }); } },
  { id: 'pad', name: 'Manual Pad', rank: 2, make: (p, s, y) => box({ ...p, ...[{ L: 3, W: 2 }, { L: 5, W: 2.4 }, { L: 8, W: 2.6 }][s], hA: y + 0.27, edges: ['l', 'r'], name: 'Manual Pad' }) },
  { id: 'ledge', name: 'Ledge', rank: 2, make: (p, s, y) => box({ ...p, ...[{ L: 4, h: 0.35 }, { L: 6, h: 0.45 }, { L: 10, h: 0.55 }][s], W: 0.7, hA: y + [0.35, 0.45, 0.55][s], edges: ['l', 'r'], curb: s === 1 ? 'red' : 'yellow' }) },
  { id: 'rail', name: 'Rail', rank: 3, make: ({ x, z, yaw = 0 }, s, y) => { const l = [2, 3, 5][s], h = y + [0.32, 0.42, 0.55][s], a = Math.sin(yaw) * l, b = Math.cos(yaw) * l; return flatRail(x - a, z - b, x + a, z + b, h, [0x2fb6ff, 0xf2c014, 0xff5a3c][s]); } },
];
export const MOST = 60;
let PARK = [], foots = {}; const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_', NX = 121, NZ = 89;
/** how much ground a piece covers, measured from where it is anchored: [u0, u1, v0, v1] */
export function foot(k, s) {
  const id = k * 3 + s; if (foots[id]) return foots[id]; const L = [OBS, RAILS, SOLIDS, KICKERS, GUARDS], n = L.map((l) => l.length), keep = cells; cells = Array.from({ length: GW * GH }, () => []); PIECES[k].make({ x: 0, z: 0, yaw: 0 }, s, 0);
  const b = [1e9, -1e9, 1e9, -1e9], add = (q) => { b[0] = Math.min(b[0], q.z0); b[1] = Math.max(b[1], q.z1); b[2] = Math.min(b[2], q.x0); b[3] = Math.max(b[3], q.x1); }; for (const o of OBS.slice(n[0])) add(o.bb); for (const r of RAILS.slice(n[1])) add(r);
  b.side = Array.from({ length: 73 }, (_, i) => heightAt(0, lerp(b[0], b[1], i / 72) * 0.9999)); b.bar = RAILS.slice(n[1]).filter((r) => r.type === 'rail').slice(-1).map((r) => r.pts.map((q) => [q.z, q.y]))[0]; // seen from the side, for the little picture on its button
  L.forEach((l, i) => { l.length = n[i]; }); cells = keep; return (foots[id] = b);
}
/** the corners of a piece on the ground */
export function corners([k, s, x, z, t]) { const f = foot(k, s), a = t * 15 * D2R, hu = (f[1] - f[0]) / 2, hv = (f[3] - f[2]) / 2; return [[-hu, -hv], [hu, -hv], [hu, hv], [-hu, hv]].map(([u, v]) => [x / 2 + u * Math.sin(a) + v * Math.cos(a), z / 2 + u * Math.cos(a) - v * Math.sin(a)]); }
/** pushed back until it stands inside the park */
export function inside(p) { const q = p.slice(), c = corners(q), b = BOUNDS, X = c.map((v) => v[0]), Z = c.map((v) => v[1]), over = (lo, hi, a, e) => (hi - lo > e - a ? (a + e - lo - hi) / 2 : lo < a ? a - lo : hi > e ? e - hi : 0), r = (v) => (v > 0 ? Math.ceil(v * 2 - 1e-6) : Math.floor(v * 2 + 1e-6)); q[2] += r(over(Math.min(...X), Math.max(...X), b.x0 - 0.3, b.x1 + 0.3)); q[3] += r(over(Math.min(...Z), Math.max(...Z), b.z0 - 0.3, b.z1 + 0.3)); return q; }
/** a park as text to pass on, four letters per piece */
export const packPark = (l) => l.map(([k, s, x, z, t]) => { let n = (((k * 3 + s) * 24 + t) * NX + x + 60) * NZ + z + 44, o = ''; for (let i = 0; i < 4; i++) { o += ABC[n % 64]; n = Math.floor(n / 64); } return o; }).join('');
/** the pieces again; whatever is not a piece is left out */
export function readPark(c) {
  c = String(c ?? '').trim().replace(/^SW1[.:]/, ''); const out = []; if (!/^[\w-]*$/.test(c)) return out;
  for (let i = 0; i + 4 <= c.length && out.length < MOST; i += 4) { let n = 0; for (let j = 3; j >= 0; j--) n = n * 64 + ABC.indexOf(c[i + j]); const z = n % NZ - 44; n = Math.floor(n / NZ); const x = n % NX - 60; n = Math.floor(n / NX); const t = n % 24; n = Math.floor(n / 24); const s = n % 3, k = Math.floor(n / 3); if (PIECES[k]) out.push([k, s, x, z, t]); }
  return out;
}
export const setPark = (l) => { PARK = l; };
export const getPark = () => PARK;
BUILD.bau = () => {
  PARK.map((p, i) => [p, i]).sort((a, b) => PIECES[a[0][0]].rank - PIECES[b[0][0]].rank).forEach(([[k, s, x, z, t], i]) => {
    const f = foot(k, s), yaw = t * 15 * D2R, u = (f[0] + f[1]) / 2, v = (f[2] + f[3]) / 2, n = [OBS.length, RAILS.length], y = PIECES[k].rank > 1 ? Math.max(0, heightAt(x / 2, z / 2)) : 0;
    PIECES[k].make({ x: x / 2 - u * Math.sin(yaw) - v * Math.cos(yaw), z: z / 2 - u * Math.cos(yaw) + v * Math.sin(yaw), yaw }, s, y); for (const o of OBS.slice(n[0])) o.piece = i; for (const r of RAILS.slice(n[1])) r.piece = i;
  });
  zone('Dein Park', -34, 34, -26, 26); let best = [0, 0, 0, -1]; // the start: free ground with the most room ahead
  for (const [x, z, a] of [[0, -19, 0], [0, 19, Math.PI], [-27, 0, Math.PI / 2], [27, 0, -Math.PI / 2], [-14, -19, 0], [14, -19, 0], [-14, 19, Math.PI], [14, 19, Math.PI], [-27, -12, Math.PI / 2], [-27, 12, Math.PI / 2], [27, -12, -Math.PI / 2], [27, 12, -Math.PI / 2], [0, 0, 0], [-8, 0, 0], [8, 0, 0], [0, -24.6, Math.PI / 2], [0, 24.6, Math.PI / 2]]) { if (!freeAt(x, z, 1)) continue; let d = 0; while (d < 9 && Math.abs(heightAt(x + Math.sin(a) * d, z + Math.cos(a) * d)) < 0.01) d += 0.5; if (d > best[3]) best = [x, z, a, d]; }
  spawn('start', 'Start', 'Von hier aus geht es los', best[0], best[1], best[2]); MAP.paint = [{ k: 'tint', r: [-30, 30, -22, 22], c: [1.0, 0.99, 0.97] }]; MAP.palms = []; MAP.benches = []; MAP.decals = [];
};
/** the same map again with other pieces: what the surroundings have put down stays where it is */
export function rebuildPark(l, around) { PARK = l; loadMap(MAP.id); SOLIDS.push(...around); sgrid = null; wgrid = null; }
// change the map while the game keeps running
export function loadMap(id) {
  MAP = MAPS.find((m) => m.id === id) || MAPS[0]; Object.assign(BOUNDS, MAP.bounds);
  for (const l of [OBS, RINGS, RAILS, ZONES, SOLIDS, GUARDS, KICKERS, LINES, SPAWNS, TUTORIAL]) l.length = 0;
  for (const k in MEGA) delete MEGA[k];
  grid(); layout();
}

/** flat and empty here, r metres round */
export function bowlAt(x, z) { for (const o of OBS) if (o.kind === 'bowl' && o.dist(x, z) > 0) return o; return null; }
export const freeAt = (x, z, r) => { for (let k = 0; k < 8; k++) if (Math.abs(heightAt(x + Math.cos(k * Math.PI / 4) * r, z + Math.sin(k * Math.PI / 4) * r)) > 0.01) return false; return !SOLIDS.some((o) => (o.x !== undefined ? Math.hypot(o.x - x, o.z - z) < o.r + r * 0.6 : segDist(o, x, z) < o.r + r * 0.5)) && !OBS.some((o) => { if (o.kind === 'bowl' || o.kind === 'pyramid' || o.mat === 'building') return false; const [u, v] = o.toLocal(x, z); return u > o.u0 - 6 && u < o.u1 + 6 && v > o.v0 - 1 && v < o.v1 + 1; }); };
export function freeSpots(n, seed, { r = 0.8, edge = false } = {}) {
  if (MAP.make) return []; // nobody stands where somebody builds
  let q = seed; const R = () => (q = (q * 16807) % 2147483647) / 2147483647;
  const b = BOUNDS, out = [], w = b.x1 - b.x0, h = b.z1 - b.z0;
  for (let i = 0; i < n * 160 && out.length < n; i++) {
    const x = b.x0 + 1.4 + R() * (w - 2.8), z = b.z0 + 1.4 + R() * (h - 2.8);
    if (edge && Math.min(x - b.x0, b.x1 - x, z - b.z0, b.z1 - z) > 9) continue; if ((MAP.round || MAP.oval) && toEdge(x, z) < 1.3) continue;
    let ok = true;
    for (let k = 0; k < 8 && ok; k++) { const a = k * Math.PI / 4; if (Math.abs(heightAt(x + Math.cos(a) * r, z + Math.sin(a) * r)) > 0.01 || Math.abs(heightAt(x + Math.cos(a) * r * 2, z + Math.sin(a) * r * 2)) > 0.01) ok = false; }
    if (!ok || MAP.lifts?.some(([a, b]) => Math.hypot(a - x, b - z) < 4.5) || SPAWNS.some((s) => Math.hypot(s.x - x, s.z - z) < 5) || out.some((o) => Math.hypot(o[0] - x, o[1] - z) < 2.4)) continue;
    if (OBS.some((o) => { if (o.kind === 'bowl' || o.kind === 'pyramid' || o.mat === 'building') return false; const [u, v] = o.toLocal(x, z); return u > o.u0 - 9 && u < o.u1 + 9 && v > o.v0 - 1.2 && v < o.v1 + 1.2; })) continue;
    if (SOLIDS.some((o) => (o.x !== undefined ? Math.hypot(o.x - x, o.z - z) < o.r + 1.2 : segDist(o, x, z) < 2.2))) continue;
    out.push([x, z, R()]);
  }
  return out;
}
// straight ways along the edge of the park or on a deck where somebody can stroll without standing in a run-up
export function strolls(n, seed = 77) {
  if (MAP.make) return [];
  let q = seed; const R = () => (q = (q * 16807) % 2147483647) / 2147483647, b = BOUNDS, out = [], city = MAP.id === 'city', jumps = [...new Set(KICKERS.flatMap((k) => [k.o, k.land]))].filter((o) => o?.toLocal); // nobody walks over a jump
  const clear = (x, z, y) => { if (x < b.x0 + 0.5 || x > b.x1 - 0.5 || z < b.z0 + 0.5 || z > b.z1 - 0.5 || ((MAP.round || MAP.oval) && toEdge(x, z) < 1)) return false; for (let k = 0; k < 4; k++) if (Math.abs(heightAt(x + [0.45, -0.45, 0, 0][k], z + [0, 0, 0.45, -0.45][k]) - y) > 0.02) return false;
    if (SOLIDS.some((o) => (o.x !== undefined ? Math.hypot(o.x - x, o.z - z) < o.r + 0.55 : segDist(o, x, z) < 0.6)) || SPAWNS.some((s) => Math.hypot(s.x - x, s.z - z) < 4) || jumps.some((o) => { const [u, v] = o.toLocal(x, z); return u > o.u0 - 3 && u < o.u1 + 3 && v > o.v0 - 0.8 && v < o.v1 + 0.8; })) return false; if (y > 0.3) return true;
    if (!city && Math.min(x - b.x0, b.x1 - x, z - b.z0, b.z1 - z) > 9) return false; return !OBS.some((o) => { if (o.kind === 'bowl' || o.kind === 'pyramid' || o.mat === 'building') return false; const [u, v] = o.toLocal(x, z); return u > o.u0 - 4 && u < o.u1 + 4 && v > o.v0 - 0.8 && v < o.v1 + 0.8; }); };
  for (let i = 0; i < 900 && out.length < n; i++) { const x = b.x0 + 0.6 + R() * (b.x1 - b.x0 - 1.2), z = b.z0 + 0.6 + R() * (b.z1 - b.z0 - 1.2), y = heightAt(x, z); if (y < -0.01 || y > 4 || !clear(x, z, y) || out.some((o) => segDist({ ax: o[0], az: o[1], bx: o[2], bz: o[3] }, x, z) < 1.2)) continue; let best = null;
    for (const a of [0, Math.PI / 2]) { const dx = Math.cos(a), dz = Math.sin(a); let s0 = 0, s1 = 0; while (s0 > -14 && clear(x + dx * (s0 - 0.4), z + dz * (s0 - 0.4), y)) s0 -= 0.4; while (s1 < 14 && clear(x + dx * (s1 + 0.4), z + dz * (s1 + 0.4), y)) s1 += 0.4; if (!best || s1 - s0 > best[1] - best[0]) best = [s0, s1, dx, dz]; }
    const [s0, s1, dx, dz] = best; if (s1 - s0 < 5) continue; const w = [x + dx * s0, z + dz * s0, x + dx * s1, z + dz * s1, y]; if (out.some((o) => [0, 0.25, 0.5, 0.75, 1].some((t) => segDist({ ax: o[0], az: o[1], bx: o[2], bz: o[3] }, w[0] + (w[2] - w[0]) * t, w[1] + (w[3] - w[1]) * t) < 0.9))) continue; out.push(w); }
  return out;
}
function segDist(o, x, z) { const vx = o.bx - o.ax, vz = o.bz - o.az, t = clamp(((x - o.ax) * vx + (z - o.az) * vz) / (vx * vx + vz * vz || 1), 0, 1); return Math.hypot(x - o.ax - vx * t, z - o.az - vz * t); }

BUILD.bau2 = BUILD.bau;
if (MAP.make) PARK = readPark(savedPark());
layout();
