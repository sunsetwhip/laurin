// The trick duel: one shows a trick, the others have to land the same one. Who fails gets a letter, and whoever has the whole word has lost.
// The referee runs where the duel was started. Everybody else only gets told how it stands, and that is checked like everything that comes from others.
import { airParts, airName } from './tricks.js';
import { HOLDS, KEYS5, moveName } from './moves.js';

export const WORD = 'WHIP', SET = 25, COPY = 30, REST = 3, ROUNDS = 14; // seconds for showing, for copying and between two tricks
const PI = Math.PI, TAU = PI * 2, L = WORD.length, bits = (h) => HOLDS.filter((_, i) => (h >> i) & 1), whole = (v, a, b) => Number.isInteger(v) && v >= a && v <= b;
export const letters = (n) => WORD.slice(0, n) || '–';

// ---- a landed trick as nine whole numbers: half turns, flips and corks (+ backwards, - forwards), whips, bars, full whips, scooter flips, poses as bits, directions
export function parts(a) { const p = airParts(a); let h = 0; for (const id of p.holds) h |= 1 << HOLDS.indexOf(id); return [p.spinDeg / 180, p.flips ? (p.back ? p.flips : -p.flips) : 0, p.corks ? (p.front ? -p.corks : p.corks) : 0, p.whips, p.bars, p.full, p.sflip, h, (p.heel ? 1 : 0) + (p.oppo ? 2 : 0)]; }
export const isTrick = (q) => !!q && q.slice(0, 8).some((v) => v !== 0);
const read = (l) => (Array.isArray(l) && l.length === 9 && l.every((v, i) => (i === 1 || i === 2 ? whole(v, -9, 9) : whole(v, 0, i === 7 ? (1 << HOLDS.length) - 1 : i === 0 ? 24 : 9))) ? l.slice() : null);
/** is it the same trick, or that and more? Left or right does not matter */
export const covers = (q, w) => w.every((v, i) => (i === 8 ? true : i === 7 ? (q[7] & v) === v : i === 1 || i === 2 ? !v || (Math.sign(q[i]) === Math.sign(v) && Math.abs(q[i]) >= Math.abs(v)) : q[i] >= v));
export const nameOf = (q) => airName({ spin: q[0] * PI, flip: q[1] * TAU, cork: Math.abs(q[2]) * TAU, ckO: q[2], whip: q[3] * TAU, bar: q[4] * TAU, full: q[5] * TAU, sflip: q[6] * TAU, holdTricks: Object.fromEntries(bits(q[7]).map((h) => [h, 1])), heel: !!(q[8] & 1), oppo: !!(q[8] & 2), t: 0, maxH: 0 });
/** how long one has to be in the air for it */
export const airFor = (q) => Math.max(q[0] ? 0.16 + q[0] * 0.34 : 0, q[1] ? 0.2 + Math.abs(q[1]) * 0.74 : 0, q[2] ? 0.2 + Math.abs(q[2]) * 0.76 : 0, q[3] ? 0.16 + q[3] * 0.5 : 0, q[4] ? (q[3] ? 0.42 : 0.16) + q[4] * 0.42 : 0, q[5] ? 0.18 + q[5] * 0.55 : 0, q[6] ? 0.2 + q[6] * 0.6 : 0, q[7] ? 0.55 : 0) + 0.1;
/** nobody may fail because a trick is not on a key or not bought yet: it is lent for this one round. Returns [moves, what was lent] */
export function lend(moves, q) {
  const need = [q[3] && (q[8] & 1 ? ['heelwhip', 'tailwhip'] : ['tailwhip', 'heelwhip']), q[4] && (q[8] & 2 ? ['oppobar', 'barspin'] : ['barspin', 'oppobar']), q[5] && ['full'], q[6] && ['sflip'], ...bits(q[7]).map((h) => [h])].filter(Boolean), m = { ...moves }, on = Object.values(m), keep = new Set(need.flatMap((n) => n.filter((id) => on.includes(id)))), out = [];
  for (const n of need) { if (n.some((id) => Object.values(m).includes(id))) continue; const k = [...KEYS5].reverse().find((k) => !keep.has(m[k.id])); if (!k) continue; m[k.id] = n[0]; keep.add(n[0]); out.push([k, n[0]]); }
  return [m, out];
}

export class Referee {
  /** ids: everybody who rides, in the order in which they show tricks */
  constructor(ids) { this.ids = ids.slice(); this.n = new Map(ids.map((i) => [i, 0])); this.r = 0; this.k = 0; this.ph = 0; this.t = SET; this.want = null; this.ok = new Set(); this.bad = []; this.over = null; } // ph: 0 somebody shows, 1 the others copy, 2 a moment to read. over: who has won, '' for nobody
  get by() { return this.ids[this.k]; }
  get alive() { return this.ids.filter((i) => this.n.get(i) < L); }
  landed(id, q) {
    if (this.over !== null || !isTrick(q) || !this.alive.includes(id)) return;
    if (this.ph === 0 && id === this.by) { this.want = q; this.ph = 1; this.t = COPY; this.ok = new Set([id]); }
    else if (this.ph === 1 && !this.ok.has(id) && covers(q, this.want)) { this.ok.add(id); this.all(); }
  }
  all() { if (this.ph === 1 && this.alive.every((i) => this.ok.has(i))) this.rest([]); }
  rest(bad) { this.ph = 2; this.t = REST; this.bad = bad; for (const i of bad) this.n.set(i, this.n.get(i) + 1); }
  /** air: this rider is in the middle of a jump. When the time is up he may still land it */
  tick(dt, air) {
    if (this.over !== null) return; this.t -= dt; if (this.t > 0) return;
    if (this.ph === 2) {
      if (this.alive.length < 2 || ++this.r >= ROUNDS) { const m = Math.min(...this.n.values()), w = this.ids.filter((i) => this.n.get(i) === m); this.over = w.length === 1 ? w[0] : ''; return; }
      const a = this.alive; do this.k = (this.k + 1) % this.ids.length; while (!a.includes(this.by)); this.ph = 0; this.t = SET; this.want = null; this.ok = new Set(); this.bad = []; return;
    }
    const late = this.ph ? this.alive.filter((i) => !this.ok.has(i)) : [this.by]; if (this.t > -3 && late.some(air)) return; this.rest(late);
  }
  leave(id) {
    const i = this.ids.indexOf(id); if (i < 0 || this.over !== null) return; const was = this.by === id; this.ids.splice(i, 1); this.n.delete(id); this.ok.delete(id); if (i < this.k || (was && this.ph === 2)) this.k--; if (this.k < 0) this.k = this.ids.length - 1; this.k %= this.ids.length || 1;
    if (this.ids.length < 2) this.over = this.ids[0] ?? ''; else if (this.alive.length < 2) { this.ph = 2; this.t = Math.min(this.t, 0.5); this.bad = []; } else if (was && this.ph < 2) { this.ph = 0; this.t = SET; this.want = null; this.ok = new Set(); } else this.all();
  }
  get state() { return { r: this.r, f: this.ph, w: this.by, q: this.want, ok: [...this.ok], n: [...this.n], b: this.bad, o: this.over }; }
}
/** how it stands, told by the one who started the duel */
export function readState(s) {
  const id = (v) => typeof v === 'string' && v.length < 80, ids = (l) => (Array.isArray(l) ? l.slice(0, 12).filter(id) : []); if (!s || typeof s !== 'object' || !whole(s.r, 0, 99) || !whole(s.f, 0, 2) || !id(s.w)) return null;
  return { r: s.r, f: s.f, w: s.w, q: s.q ? read(s.q) : null, ok: ids(s.ok), n: (Array.isArray(s.n) ? s.n : []).slice(0, 12).filter((e) => Array.isArray(e) && id(e[0]) && whole(e[1], 0, L)), b: ids(s.b), o: id(s.o) ? s.o : null };
}
export { read as readParts };

/** what to say about it. me: my id, name: id -> name. Returns [big, small, tone] */
export function words(s, me, name) {
  const mine = s.w === me, out = (s.n.find(([i]) => i === me)?.[1] ?? 0) >= L, list = (l) => l.map(name).join(', '), n = (i) => s.n.find(([k]) => k === i)?.[1] ?? 0;
  if (s.f === 0) return mine ? ['Mach einen Trick vor', 'Der erste, den du landest, zählt', 'go'] : [`${name(s.w)} macht vor`, out ? 'Du bist raus und schaust zu' : 'Danach musst du ihn nachmachen', ''];
  if (s.f === 1 && s.q) { const t = nameOf(s.q), left = s.n.filter(([i, k]) => k < L && !s.ok.includes(i)).map(([i]) => i); return left.includes(me) ? [t, `Mach nach, was ${name(s.w)} gezeigt hat`, 'go'] : [t, left.length ? `${list(left)} ${left.length > 1 ? 'müssen' : 'muss'} ihn nachmachen` : '', 'ok']; }
  if (!s.b.length) return ['Alle geschafft', 'Keiner bekommt einen Buchstaben', 'ok']; const k = s.b.includes(me), why = s.q ? 'nicht nachgemacht' : 'nichts vorgemacht';
  if (k) return [`Du hast jetzt ${WORD.slice(0, n(me))}`, n(me) >= L ? 'Das Wort ist voll' : s.q ? `${nameOf(s.q)} ${why}` : `In ${SET} Sekunden ${why}`, 'bad']; return [s.b.length === 1 ? `${name(s.b[0])} hat jetzt ${WORD.slice(0, n(s.b[0]))}` : `${list(s.b)} bekommen einen Buchstaben`, s.b.length === 1 && n(s.b[0]) >= L ? 'Das Wort ist voll' : `${why[0].toUpperCase()}${why.slice(1)}`, 'ok'];
}
export const lentText = (l, bike, touch) => l.map(([k, id]) => `${moveName(id, bike)} liegt solange auf ${touch ? 'deiner Taste' : k.key}`).join(', ');
