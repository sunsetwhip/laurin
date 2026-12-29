// Runs against the clock. In a park: 30 seconds, ride where you want, every trick counts. On a downhill: about two and a half minutes from the top to the finish, depending on how long the track is, and every gate adds a few seconds.
import { COINS } from './coins.js';
import { SHOW } from './hud.js';
export const RUN_MAPS = ['park', 'kuppel', 'wald', 'bowls', 'halle', 'big', 'mega', 'city', 'paris', 'gizeh', 'tokio', 'santorin', 'rom', 'eis', 'mauer', 'bikepark', 'dh_wald', 'dh_kueste', 'dh_alp', 'dh_canyon', 'dh_island', 'dh_fuji', 'dh_chile', 'dh_nepal', 'dh_fjord', 'dh_kauai', 'dh_maroc'];
export const MAX_STARS = RUN_MAPS.length * 4;
export const CLOCK = 30, PLUS = 5, SECOND = 500; // seconds in a park, added by a gate; points for every second left at the finish
export const downhill = (len) => Math.round(len / 80) * 5; // seconds for a track of this length
const GOALS = { free: [10000, 25000, 50000, 100000], trail: [40000, 110000, 190000, 300000], mega: [40000, 90000, 180000, 300000] }; // the giant line: two seconds in the air, three times in a row
export const goals = (map) => (/^dh_/.test(map) ? GOALS.trail : GOALS[map] || GOALS.free);
const reached = (map, v) => goals(map).filter((g) => v >= g).length;
/** stars of a map: from the best run, never fewer than were earned under earlier rules (r.s) */
export const starsOf = (map, r) => Math.max(r?.s || 0, reached(map, r?.best || 0));
export const totalStars = (runs) => Math.min(MAX_STARS, Object.entries(runs || {}).reduce((s, [m, r]) => s + starsOf(m, r), 0));

// earlier rules (time or points, then marks, then stations): the stars stay, the record starts anew
const OLD = { park: [5000, 14000, 32000, 65000], kuppel: [4000, 11000, 26000, 52000], wald: [5000, 14000, 32000, 65000], bowls: [4000, 11000, 26000, 52000], halle: [4000, 11000, 26000, 52000], big: [5000, 15000, 36000, 75000], city: [6000, 17000, 40000, 80000], bikepark: [5000, 14000, 32000, 65000] }, OLDT = { dh_wald: [118, 98, 88, 81], dh_kueste: [94, 78, 69, 63.5], dh_alp: [122, 101, 91, 84], dh_canyon: [120, 99, 89, 82] };
const old = (m, r) => (!r.best ? 0 : r.v === 3 ? [150000, 350000, 800000, 1500000].filter((g) => r.best >= g).length : r.v === 2 ? [25, 45, 65, 82].filter((g) => r.best >= g).length : OLD[m] ? OLD[m].filter((g) => r.best >= g).length : OLDT[m] ? OLDT[m].filter((g) => r.best <= g).length : 0);
export function migrate(runs) { for (let [m, r] of Object.entries(runs || {})) { if (r.v === 6) continue; if (r.v !== 5) r = r.v === 4 ? { ...r, best: Math.round((r.best || 0) / 2000) * 5 } : { best: 0, n: r.n || 0, s: old(m, r) }; runs[m] = { ...r, best: (r.best || 0) * 50, v: 6 }; } return runs || {}; } // 6: the same marks, fifty times the points

const base = (n) => n.replace(/^(Fakie|Double|Triple|Quad|Quint|\d+x) /, '').replace(/ Out$/, '');
export class Run {
  /** gates: metres along the trail, the last one is the finish; none in a park */
  constructor(gates = null, len = 0) { this.gates = gates; this.t = gates ? downhill(len) : CLOCK; this.list = []; this.names = new Map(); this.points = this.bonus = this.gate = this.crashes = this.tail = this.late = this.last = 0; this.go = false; this.over = ''; }
  get total() { return this.points + this.bonus; }
  /** a trick was landed. n: its place in the combo. The same trick again is worth less, linked tricks are worth more, a downhill has room for more of them and pays less for each */
  trick(name, pts, n = 1) {
    const k = base(name), seen = this.names.get(k) || 0; this.names.set(k, seen + 1);
    this.last = Math.round(pts * SHOW * (this.gates ? 0.6 : 1) * [1, 0.8, 0.65, 0.5][Math.min(seen, 3)] * Math.min(2, 1 + 0.2 * (n - 1)) / 50) * 50;
    this.points += this.last; this.list.push({ name, v: this.last }); return this.last;
  }
  /** s: metres along the trail, busy: in the air, on a rail or in a manual. Returns 'gate', 'finish', 'time' or '' */
  tick(dt, s, busy) {
    if (!this.go) return '';
    if (this.over) { this.late += dt; if (!busy || this.late > 5) this.tail += dt; return ''; }
    if (this.gates && s >= this.gates[this.gate]) {
      if (++this.gate < this.gates.length) { this.t += PLUS; return 'gate'; }
      this.left = Math.ceil(this.t); this.bonus = this.left * SECOND; this.over = 'Im Ziel'; return 'finish';
    }
    this.t = Math.max(0, this.t - dt); if (this.t === 0) { this.over = 'Zeit um'; return 'time'; } return '';
  }
  get done() { return this.tail > 0.7; }
}

const mark = (v, map) => 100 * (1 - Math.exp(-v / (map === 'mega' ? 300000 : 100000))); // 0-100, for the coins
export function result(map, rec, run) {
  const v = run.total, best = rec?.best || 0, s0 = starsOf(map, rec), s1 = Math.max(s0, reached(map, v)), record = v > best, k = run.gates ? 1 : 0.5; // a downhill takes more than twice as long
  const bonus = record && best > 0 ? Math.round(k * (COINS.record[0] + (mark(v, map) - mark(best, map)) * COINS.record[1])) : 0; let coins = bonus + (v ? Math.round(k * (COINS.run[0] + mark(v, map) * COINS.run[1])) : 0);
  for (let i = s0; i < s1; i++) coins += COINS.stars[i];
  return { v, old: best, record, stars: s1, fresh: s1 - s0, coins, bonus, next: goals(map)[s1] ?? null, save: { best: Math.max(v, best), n: (rec?.n || 0) + 1, s: s1, v: 6 } };
}
