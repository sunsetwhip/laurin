// The ranking among friends. No server keeps it: whenever two have the game open at the same time they tell each other their best runs, and everybody remembers what he was told.
import { RUN_MAPS } from './run.js';

const MAX = 40, CODE = /^[A-Z0-9]{5}$/;
/** my own best runs, as the others get them */
export const bests = (runs) => Object.fromEntries(RUN_MAPS.filter((m) => runs?.[m]?.best > 0).map((m) => [m, Math.round(runs[m].best)]));
const read = (q) => { const o = {}; if (q && typeof q === 'object') for (const m of RUN_MAPS) { const v = q[m]; if (Number.isInteger(v) && v > 0 && v < 1e8) o[m] = v; } return o; };
/** what a friend has told. True when something is new */
export function note(save, code, name, q) {
  if (!CODE.test(code) || code === save.code || !q) return false; const B = (save.board ||= {}), r = read(q), old = B[code]; if (!Object.keys(r).length && !old) return false; if (old && old.n === name && JSON.stringify(old.r) === JSON.stringify(r)) return false;
  B[code] = { n: name, r, t: Date.now() }; const l = Object.entries(B); if (l.length > MAX) for (const [c] of l.sort((a, b) => a[1].t - b[1].t).slice(0, l.length - MAX)) delete B[c]; return true;
}
export const drop = (save, code) => { if (save.board) delete save.board[code]; };
/** everybody who has a run on this map, best first */
export function ranking(save, map, me) {
  const l = Object.entries(save.board || {}).filter(([, b]) => b.r?.[map] > 0).map(([code, b]) => ({ code, name: b.n, v: b.r[map] })), v = save.runs?.[map]?.best || 0; if (v > 0) l.push({ me: true, name: me, v }); return l.sort((a, b) => b.v - a.v || (b.me ? 1 : 0) - (a.me ? 1 : 0));
}
/** "Platz 2 von 4", null as long as no friend has ridden here. next: who is right in front of me */
export function place(save, map) { const l = ranking(save, map, ''), i = l.findIndex((r) => r.me); return l.length < 2 && i >= 0 || !l.length ? null : { n: i + 1, of: l.length, next: i > 0 ? l[i - 1] : i < 0 ? l[l.length - 1] : null }; }
