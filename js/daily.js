// Three tasks a day, the same for everybody: picked by the date, one easy, one in the middle, one hard.
import { SHOW } from './hud.js';
import { goals } from './run.js';
import { airParts } from './tricks.js';

export const PAY = [40, 60, 100], ALL = 50; // coins for each, and for all three together
const pts = (v) => Math.round(v).toLocaleString('de-CH').replace(/’/g, "'"), PARKS = [['park', 'Hafen'], ['kuppel', 'Glaskuppel'], ['wald', 'Waldpark'], ['bowls', 'Venice Beach'], ['halle', 'Die Halle'], ['city', 'Downtown'], ['paris', 'Eiffelblick'], ['gizeh', 'Pyramidenpark'], ['tokio', 'Neon Dach'], ['santorin', 'Weisse Stufen'], ['rom', 'Kolosseum'], ['eis', 'Polarlicht'], ['mauer', 'Grosse Mauer']];
const full = (d, by) => Math.floor((Math.abs(d) + 40) / by); // a turn that is nearly round counts
/** id, how much, text, what an event adds to it */
const LIST = [[
  ['whip', 6, 'Lande 6 Tailwhips', { air: (p) => Math.abs(p.whips) }], ['bar', 5, 'Lande 5 Barspins', { air: (p) => Math.abs(p.bars) }], ['any', 12, 'Lande 12 Tricks in der Luft', { air: (p) => +(!!p.whips || !!p.bars || !!p.flips || !!p.corks || full(p.spinDeg, 180) > 0 || p.holds.length > 0) }],
  ['spin', 5, 'Lande 5 Drehungen, mindestens 180', { air: (p) => +(full(p.spinDeg, 180) > 0) }], ['manual', 6, 'Fahr zusammen 6 Sekunden im Manual', { manual: (t) => t }], ['long', 8, 'Bleib zusammen 8 Sekunden in der Luft', { air: (p, a) => (a.t > 0.5 ? a.t : 0) }],
], [
  ['back', 4, 'Lande 4 Backflips', { air: (p) => (p.back ? Math.abs(p.flips) : 0) }], ['front', 3, 'Lande 3 Frontflips', { air: (p) => (p.flips && !p.back ? Math.abs(p.flips) : 0) }], ['full', 3, 'Lande 3 volle Drehungen (360)', { air: (p) => full(p.spinDeg, 360) }],
  ['perfect', 6, 'Lande 6 Tricks perfekt', { air: (p, a, q) => +(q === 'perfect' && (!!p.whips || !!p.bars || !!p.flips || !!p.corks || full(p.spinDeg, 180) > 0)) }], ['grind', 8, 'Grinde mit dem Scooter zusammen 8 Sekunden', { grind: (t) => t }],
  ['run', 1, '', { run: (r, map, x) => +(map === x[0] && r.v >= goals(x[0])[1]) }, (R) => { const x = PARKS[Math.floor(R() * PARKS.length)]; return [`Hol ${pts(goals(x[0])[1])} Punkte in 30 Sekunden auf „${x[1]}“`, x]; }],
], [
  ['cork', 3, 'Lande 3 Corks: S und A in der Luft zusammen halten', { air: (p) => Math.abs(p.corks) }, null, 'Lande 3 Corks: Stick in der Luft schräg nach unten halten'], ['combo', 1, "Hol 50'000 Punkte mit einer Combo", { combo: (v) => +(v * SHOW >= 50000) }], ['duel', 1, 'Gewinn ein Duell gegen Jay oder Rex', { duel: (win, lv) => +(win && lv > 0) }],
  ['line', 1, 'Fahr die Mega Line bis unten, ohne zu stürzen', { line: () => 1 }], ['double', 1, 'Lande einen doppelten Backflip', { air: (p) => +(p.back && Math.abs(p.flips) >= 2) }], ['flipwhip', 2, 'Lande 2 Backflips mit Tailwhip', { air: (p) => +(!!p.back && !!p.whips) }], ['goal', 1, 'Komm mit dem Bike auf einer Abfahrt ins Ziel', { run: (r, map, x, run) => +(!!run.gates && run.gate >= run.gates.length) }],
]];

export const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const seed = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h ^= h >>> 13; h = Math.imul(h, 3266489909); h ^= h >>> 16; return (h >>> 0) / 4294967296; }; };
export function tasksOf(day, touch = false) { const R = seed(`sunset ${day}`); R(); return LIST.map((l) => { const [id, n, text, on, make, tt] = l[Math.floor(R() * l.length)], [t2, x] = make ? make(R) : []; return { id, n, text: t2 ?? (touch && tt ? tt : text), on, x }; }); }

export class Daily {
  /** h: { save, persist(), pay(coins, why), done(task text, all) , touch } */
  constructor(h) { this.h = h; this.turn(); }
  /** a new day: new tasks, everything back to zero */
  turn() { const d = today(), s = this.h.save; if (this.day === d) return; this.day = d; this.list = tasksOf(d, this.h.touch); const q = s.daily; if (q?.d !== d || !Array.isArray(q.n) || q.n.length !== 3) s.daily = { d, n: [0, 0, 0] }; }
  get state() { this.turn(); return this.list.map((t, i) => ({ text: t.text, n: t.n, at: Math.min(t.n, this.h.save.daily.n[i] || 0), pay: PAY[i], ok: (this.h.save.daily.n[i] || 0) >= t.n })); }
  /** something has happened: air (parts, jump, quality), grind, manual, combo, run, duel, line */
  on(ev, ...a) {
    this.turn(); const n = this.h.save.daily.n; if (ev === 'air') a.unshift(airParts(a[0]));
    this.list.forEach((t, i) => { const f = t.on[ev]; if (!f || n[i] >= t.n) return; const v = ev === 'run' ? f(a[0], a[1], t.x, a[2]) : f(...a); if (!(v > 0)) return; n[i] = Math.min(t.n, Math.round((n[i] + v) * 100) / 100); if (n[i] < t.n) return this.h.persist(); const all = this.list.every((q, k) => n[k] >= q.n); this.h.pay(PAY[i] + (all ? ALL : 0), all ? 'Alle drei Aufgaben' : 'Aufgabe'); this.h.done(t.text, all); });
  }
}
