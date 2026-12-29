// The sounds of the game, made once at the start in a worker: landings, rolling and the music. Knocks ring in the modes of wood and alloy,
// rolling is a piece of ground without a seam, the music is one loop of sixteen bars. Nothing is sampled, nothing is loaded.
const TAU = Math.PI * 2, FX = 44100, MU = 32000;
let SR = FX, seed = 1;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, nz = () => rnd() * 2 - 1, vary = (d) => 1 + nz() * d;
const buf = (s) => new Float32Array(Math.ceil(s * SR));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

/** one filter stage: 'lp' | 'hp' | 'bp' (peak 1). The corner can be moved while it runs */
class Filter {
  constructor(type, f, q = 0.707) { this.type = type; this.x1 = this.x2 = this.y1 = this.y2 = 0; this.set(f, q); }
  set(f, q = this.q) {
    this.q = q; const w = TAU * Math.min(f, SR * 0.47) / SR, c = Math.cos(w), a = Math.sin(w) / (2 * q), n = 1 / (1 + a), t = this.type;
    this.b0 = (t === 'lp' ? (1 - c) / 2 : t === 'hp' ? (1 + c) / 2 : a) * n; this.b1 = (t === 'lp' ? 1 - c : t === 'hp' ? -1 - c : 0) * n; this.b2 = (t === 'bp' ? -a : t === 'lp' ? (1 - c) / 2 : (1 + c) / 2) * n;
    this.a1 = -2 * c * n; this.a2 = (1 - a) * n;
  }
  run(x) { const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2; this.x2 = this.x1; this.x1 = x; this.y2 = this.y1; this.y1 = y; return y; }
}
/** ringing: list of [Hz, loudness, seconds until it is down to a third]. Soft in the first half millisecond, so it never clicks */
function ring(o, at, list, gain = 1, soft = 0.0005) {
  const i0 = Math.floor(at * SR); for (const [f, a, d] of list) { if (f > SR * 0.45) continue; const n = Math.min(o.length - i0, Math.ceil(d * 7 * SR)), w = TAU * f / SR, k = 2 * Math.cos(w), e = Math.exp(-1 / (d * SR)); let s0 = 0, s1 = Math.sin(w), v = a * gain;
    for (let i = 0; i < n; i++) { o[i0 + i] += s0 * v * Math.min(1, i / (soft * SR)); v *= e; const s = k * s1 - s0; s0 = s1; s1 = s; } }
}
/** a thud: a low tone that falls from f0 to f1 */
function thud(o, at, f0, f1, d, gain, fall = 0.03) { const i0 = Math.floor(at * SR), n = Math.min(o.length - i0, Math.ceil(d * 6 * SR)); let p = 0; for (let i = 0; i < n; i++) { const t = i / SR; p += TAU * (f1 + (f0 - f1) * Math.exp(-t / fall)) / SR; o[i0 + i] += Math.sin(p) * gain * Math.exp(-t / d) * Math.min(1, t / 0.0012); } }
/** a breath of noise between lo and hi Hz; att, d: seconds */
function puff(o, at, lo, hi, att, d, gain) { const i0 = Math.floor(at * SR), n = Math.min(o.length - i0, Math.ceil((att + d * 6) * SR)), h = new Filter('hp', lo), l = new Filter('lp', hi), l2 = new Filter('lp', hi * 1.4); for (let i = 0; i < n; i++) { const t = i / SR; o[i0 + i] += l2.run(l.run(h.run(nz()))) * gain * (t < att ? Math.sin(t / att * Math.PI / 2) : Math.exp(-(t - att) / d)); } }
const peak = (l) => l.reduce((m, o) => { for (const v of o) m = Math.max(m, Math.abs(v)); return m; }, 1e-6);
const level = (l, to) => { const k = to / peak(l); for (const o of l) for (let i = 0; i < o.length; i++) o[i] *= k; return l; };
/** ends in silence, whatever still rings */
const tail = (l, s = 0.012) => { const n = Math.floor(s * SR); for (const o of l) for (let i = 0; i < n; i++) o[o.length - 1 - i] *= i / n; return l; };
const loud = (o) => { let e = 0; for (const v of o) e += v * v; return Math.sqrt(e / o.length); };
/** a loop without a seam: the end is blended into what came before the start. fn(i) gives one sample, rms: how loud */
function loop(sec, rms, fn) { const n = Math.floor(sec * SR), f = Math.floor(0.25 * SR), w = Math.floor(0.1 * SR), o = new Float32Array(n), x = new Float32Array(n + f); for (let i = -w; i < n + f; i++) { const v = fn(i); if (i >= 0) x[i] = v; }
  for (let i = 0; i < n; i++) o[i] = x[i]; for (let i = 0; i < f; i++) { const q = i / f * Math.PI / 2; o[i] = x[i] * Math.sin(q) + x[n + i] * Math.cos(q); } const k = rms / loud(o); for (let i = 0; i < n; i++) o[i] *= k; return [o]; }
/** slow, smooth ups and downs around 1 */
function wander(rate, depth) { let a = 0, b = 0, t = 1; const st = rate / SR; return () => { t += st; if (t >= 1) { t -= 1; a = b; b = nz(); } const s = t * t * (3 - 2 * t); return 1 + depth * (a + (b - a) * s); }; }
/** noise that falls off towards the highs, like everything that rolls */
function pink() { let a = 0, b = 0, c = 0; return () => { const w = nz(); a = 0.997 * a + w * 0.0555; b = 0.963 * b + w * 0.2965; c = 0.57 * c + w * 1.0527; return (a + b + c + w * 0.1848) * 0.2; }; }

// ---------------------------------------------------------------- rolling
const loops = {
  concrete: () => { const n = pink(), h = new Filter('hp', 95), l = new Filter('lp', 980), l2 = new Filter('lp', 1600), p = new Filter('bp', 235, 1.4), q = new Filter('bp', 640, 1.6), m = wander(5, 0.12), m2 = wander(11, 0.1); return loop(3.1, 0.12, () => { const x = n(); return h.run(l2.run(l.run(x)) + p.run(x) * 1.1 * m2() + q.run(x) * 0.7) * m(); }); },
  wood: () => { const n = pink(), h = new Filter('hp', 62), l = new Filter('lp', 760), l2 = new Filter('lp', 1500), P = [[88, 4.5, 1.5], [139, 5, 1.7], [224, 5, 1.3], [365, 4, 0.9], [610, 3, 0.5]].map(([f, q, g]) => [new Filter('bp', f, q), g, wander(7 + f / 60, 0.22)]), m = wander(6, 0.12); return loop(3.1, 0.12, () => { const x = n(); let y = l2.run(l.run(x)) * 0.55; for (const [f, g, w] of P) y += f.run(x) * g * w(); return h.run(y) * m(); }); },
  dirt: () => { const n = pink(), h = new Filter('hp', 55), l = new Filter('lp', 380), l2 = new Filter('lp', 700), g = new Filter('bp', 900, 0.8), gl = new Filter('lp', 1700), m = wander(8, 0.22); let e = 0, k = 0; return loop(3.3, 0.12, () => { const x = n(); if (rnd() < 90 / SR) { e = (0.25 + rnd() * rnd() * 1.6); k = Math.exp(-1 / ((0.002 + rnd() * 0.006) * SR)); } e *= k; return h.run(l2.run(l.run(x)) * m() + gl.run(g.run(nz())) * e * 0.5); }); },
};

// ---------------------------------------------------------------- the wheels of the scooter: 31.1 m of ground at 10 m/s (roll.js plays it as fast as he rides)
/** corner: how fine the ground is · grit: the fine scratching on top · purr: what comes round with every turn of the wheel · hum: the spokes of its core */
const ground = (corner, grit, purr, hum) => () => {
  const sec = 3.11, n = Math.floor(sec * SR), out = [new Float32Array(n), new Float32Array(n)], P = 1524;
  [90, 91].forEach((turns, k) => { // the front wheel and the one behind it, worn down a little more: together they never sound the same twice
    const pat = new Float32Array(P), raw = Float32Array.from({ length: P }, nz), pl = new Filter('lp', corner * 0.5), ph = new Filter('hp', 70); for (let r = 0; r < 3; r++) for (let i = 0; i < P; i++) pat[i] = ph.run(pl.run(raw[i])); const e = 1 / loud(pat);
    const x = pink(), h = new Filter('hp', 60), l = new Filter('lp', corner, 0.6), l2 = new Filter('lp', corner * 1.8, 0.6), gh = new Filter('hp', 1300), gl = new Filter('lp', 3000), m = wander(2.4, 0.16), gm = wander(3.1, 0.5), [road] = loop(sec, 1, () => h.run(l2.run(l.run(x()))) * m()), [fine] = loop(sec, 1, () => gl.run(gh.run(nz())) * gm());
    for (let i = 0; i < n; i++) { const a = i / n * turns, u = (a % 1) * P, j = Math.floor(u), w = pat[j % P] + (pat[(j + 1) % P] - pat[j % P]) * (u - j), t = TAU * a, y = (road[i] + fine[i] * grit) * (1 + 0.36 * Math.cos(t + k * 2)) + w * e * purr + (Math.sin(t * 5 + k) + 0.45 * Math.sin(t * 10 + k * 2 + 1)) * hum; out[0][i] += y * (k ? 0.5 : 0.8); out[1][i] += y * (k ? 0.8 : 0.5); }
  });
  const q = 0.12 / Math.sqrt((loud(out[0]) ** 2 + loud(out[1]) ** 2) / 2); for (const o of out) for (let i = 0; i < n; i++) o[i] *= q; return out;
};
const rolls = { rollc: ground(940, 0.11, 0.85, 0.34), rollw: ground(620, 0.05, 0.8, 0.26) };

// ---------------------------------------------------------------- landings: four takes of each, so no two landings sound the same
const ALU = [[318, 0.55, 0.026], [702, 0.46, 0.022], [1430, 0.24, 0.014], [2590, 0.1, 0.008]], BOX = [[98, 0.5, 0.11], [163, 0.62, 0.09], [251, 0.55, 0.066], [404, 0.38, 0.045], [655, 0.17, 0.028]];
const shift = (l, k, d = 0.025) => l.map(([f, a, t]) => [f * k * vary(d), a * vary(0.18), t * vary(0.12)]);
const knocks = {
  land: () => { const o = buf(0.42), k = vary(0.05), g = 0.014 + rnd() * 0.012; for (const [t, v] of [[0, 1], [g, 0.7]]) { thud(o, t, 128 * k, 68, 0.05, 0.5 * v, 0.02); ring(o, t, shift([[196, 0.7, 0.034], ...ALU], k * (t ? 1.07 : 1)), 0.95 * v); puff(o, t, 500, 2400, 0.0008, 0.005, 1.1 * v); } return level(tail([o]), 0.86); },
  landwood: () => { const o = buf(0.62), k = vary(0.06), g = 0.015 + rnd() * 0.013; for (const [t, v] of [[0, 1], [g, 0.72]]) { ring(o, t, shift(BOX, k), 0.85 * v, 0.0012); thud(o, t, 104, 58, 0.045, 0.22 * v, 0.02); ring(o, t, shift(ALU, k * (t ? 1.06 : 1)), 0.55 * v); puff(o, t, 300, 1700, 0.001, 0.007, 0.95 * v); } return level(tail([o]), 0.86); },
  landdirt: () => { const o = buf(0.55), k = vary(0.06); for (const [t, v] of [[0, 1], [0.03 + rnd() * 0.02, 0.62]]) { thud(o, t, 104 * k, 54, 0.07, 0.6 * v, 0.03); puff(o, t, 90, 420, 0.003, 0.04, 2.6 * v); puff(o, t, 280, 900, 0.002, 0.018, 1.3 * v); } for (let i = 0; i < 15; i++) puff(o, 0.004 + rnd() * 0.15, 500, 1500 + rnd() * 700, 0.0008, 0.003, 0.7 * (1 - i / 18) * rnd()); return level(tail([o]), 0.86); },
  landtyre: () => { const o = buf(0.5), k = vary(0.05); for (const [t, v] of [[0, 1], [0.022 + rnd() * 0.014, 0.66]]) { thud(o, t, 112 * k, 60, 0.06, 0.55 * v, 0.024); puff(o, t, 180, 900, 0.002, 0.018, 1.7 * v); ring(o, t, shift([[232, 0.42, 0.04], [410, 0.3, 0.026], [820, 0.12, 0.014]], k), v); } return level(tail([o]), 0.86); },
};
const hz = (n) => 440 * 2 ** ((n - 69) / 12);
/** the room around: a short, dark tail */
function room(sec, dark) { const n = Math.floor(sec * SR), out = []; for (let k = 0; k < 2; k++) { const o = new Float32Array(n), l = new Filter('lp', 4200), h = new Filter('hp', 220); for (let i = 0; i < n; i++) { const t = i / SR; if (i % 64 === 0) l.set(700 + 3600 * Math.exp(-t * dark)); o[i] = h.run(l.run(nz())) * Math.exp(-t * 6.2 / sec) * Math.min(1, t / 0.006); } for (const [t, g] of [[0.011, 0.5], [0.019, -0.4], [0.031, 0.34], [0.043, -0.24]]) o[Math.floor((t + k * 0.0021) * SR)] += g; const e = Math.sqrt(o.reduce((s, v) => s + v * v, 0)); for (let i = 0; i < n; i++) o[i] /= e; out.push(o); } return out; }

// ---------------------------------------------------------------- music: sixteen quiet bars at 82, electric piano, bass, soft drums
const BEAT = 60 / 82, BAR = BEAT * 4, SWING = 0.11;
const CHORDS = [ // bass note, chord
  [38, [53, 57, 60, 64]], [43, [53, 57, 59, 64]], [36, [52, 55, 59, 62]], [33, [55, 59, 60, 64]], [41, [57, 60, 64, 67]], [40, [55, 59, 62, 64]], [38, [53, 57, 60, 64]], [43, [53, 57, 60, 62]],
  [38, [53, 57, 60, 64]], [43, [53, 57, 59, 64]], [36, [52, 55, 59, 62]], [33, [55, 59, 60, 64]], [41, [57, 60, 64, 67]], [41, [56, 60, 62, 67]], [36, [55, 59, 62, 64]], [33, [55, 61, 65, 70]],
];
const TUNE = [ // bar, beat, note, loudness
  [1, 1.5, 76, 0.8], [1, 2, 74, 0.6], [1, 2.5, 71, 0.7], [2, 0.5, 74, 0.8], [2, 1.5, 67, 0.6], [3, 2.5, 69, 0.5], [3, 3, 71, 0.6], [3, 3.5, 72, 0.7], [4, 0.5, 76, 0.9], [5, 1.5, 74, 0.7], [5, 2, 71, 0.6], [6, 0.5, 72, 0.7], [6, 1.5, 69, 0.6],
  [9, 1.5, 76, 0.8], [9, 2, 79, 0.7], [9, 2.5, 76, 0.6], [10, 0.5, 74, 0.8], [10, 2.5, 71, 0.5], [11, 0.5, 72, 0.6], [11, 2.5, 76, 0.7], [11, 3, 77, 0.6], [11, 3.5, 79, 0.7], [12, 0.5, 81, 0.8], [12, 2.5, 79, 0.6], [13, 0.5, 77, 0.7], [13, 1.5, 74, 0.6], [14, 0.5, 76, 0.7],
];
export function* music() {
  SR = MU; seed = 4711; const N = Math.round(BAR * 16 * SR), L = new Float32Array(N), R = new Float32Array(N), D = new Float32Array(N), add = (o, t, f) => { let i = Math.floor(t * SR) % N; for (let k = 0; ; k++) { const v = f(k); if (v === null) return; o[i] += v; if (++i === N) i = 0; } }; // what rings past the end goes on at the start
  const when = (bar, beat) => bar * BAR + (beat + (Math.abs(beat * 2 % 1) > 0.4 ? SWING * 0.6 : beat % 1 ? SWING * 0.45 : 0)) * BEAT;
  /** electric piano: a tine that starts bright and turns round and warm */
  const keys = (t, n, v, len, pan) => { const f = hz(n), w = TAU * f / SR, M = Math.ceil((len + 0.5) * SR), rel = len * SR, d1 = Math.exp(-1 / (0.42 * SR)), d2 = Math.exp(-1 / ((2.3 - n * 0.016) * SR)), d3 = Math.exp(-1 / (0.045 * SR)), dr = Math.exp(-1 / (0.09 * SR)); let I = 1.05 * v, e = v, p = 0, q = 0.035 * v, r = 1; const a = Math.cos(pan * Math.PI / 2), b = Math.sin(pan * Math.PI / 2); let i = Math.floor(t * SR) % N;
    for (let k = 0; k < M; k++) { const y = (Math.sin(p + I * Math.sin(p)) + q * Math.sin(p * 7.02)) * e * r * Math.min(1, k / (0.004 * SR)); L[i] += y * a; R[i] += y * b; p += w; I = 0.16 + (I - 0.16) * d1; e *= d2; q *= d3; if (k > rel) r *= dr; if (++i === N) i = 0; } };
  const low = (t, n, v, len) => { const w = TAU * hz(n) / SR, M = Math.ceil((len + 0.12) * SR); let p = 0; add(D, t, (k) => { if (k >= M) return null; const s = k / SR, y = (Math.sin(p) + 0.34 * Math.sin(p * 2) + 0.12 * Math.sin(p * 3)) * v * 0.86 * Math.min(1, s / 0.009) * Math.exp(-s * 0.7) * (s > len ? Math.max(0, 1 - (s - len) / 0.12) : 1); p += w; return y; }); };
  const kick = (t, v) => { let p = 0; add(D, t, (k) => { const s = k / SR; if (s > 0.42) return null; p += TAU * (45 + 78 * Math.exp(-s / 0.028)) / SR; return Math.sin(p) * v * Math.exp(-s / 0.105) * Math.min(1, s / 0.002); }); };
  const noise = (t, v, lo, hi, d, pan, body = 0) => { const h = new Filter('hp', lo), l = new Filter('lp', hi), a = Math.cos(pan * Math.PI / 2), b = Math.sin(pan * Math.PI / 2); let p = 0, i = Math.floor(t * SR) % N; const M = Math.ceil(d * 7 * SR); for (let k = 0; k < M; k++) { const s = k / SR; let y = l.run(h.run(nz())) * Math.exp(-s / d) * Math.min(1, s / 0.0012) * v; if (body) { p += TAU * 188 / SR; y += Math.sin(p) * body * Math.exp(-s / 0.045) * v; } L[i] += y * a; R[i] += y * b; if (++i === N) i = 0; } };
  for (let b = 0; b < 16; b++) {
    const [root, ch] = CHORDS[b], fill = b % 8 === 7;
    ch.forEach((n, i) => { keys(when(b, 0) + i * 0.013, n, 0.2 * vary(0.08), BEAT * 1.9, 0.36 + i * 0.09); keys(when(b, 2.5) + i * 0.008, n, 0.13 * vary(0.1), BEAT * (fill ? 1.2 : 0.8), 0.36 + i * 0.09); });
    low(when(b, 0), root, 0.36, BEAT * 1.35); low(when(b, 1.75), root, 0.2, BEAT * 0.28); low(when(b, 2.5), b % 4 === 3 ? root + 12 : root + 7 - (root > 40 ? 12 : 0), 0.26, BEAT * 0.9);
    kick(when(b, 0), 0.62); kick(when(b, b % 2 ? 2.75 : 2.5), 0.46); if (b % 4 === 2) kick(when(b, 1.75), 0.3);
    for (const q of [1, 3]) noise(when(b, q) + 0.008, 0.34, 900, 5200, 0.06, 0.5, 0.5); if (fill) noise(when(b, 3.75), 0.15, 900, 4800, 0.04, 0.5, 0.4);
    for (let q = 0; q < 8; q++) noise(when(b, q / 2), (q % 2 ? 0.17 : 0.11) * vary(0.2), 5200, 10500, q === 7 && b % 2 ? 0.055 : 0.017, 0.62);
    yield; SR = MU;
  }
  for (const [b, q, n, v] of TUNE) { keys(when(b, q), n, 0.17 * v, BEAT * 1.1, 0.42); keys(when(b, q) + BEAT * 0.75, n, 0.045 * v, BEAT * 0.8, 0.75); } // with a quiet echo on the other side
  const l1 = [new Filter('lp', 9000), new Filter('lp', 9000)], h1 = [new Filter('hp', 34), new Filter('hp', 34)]; for (let g = 0; g < 2; g++) for (let i = 0; i < N; i++) for (let k = 0; k < 2; k++) { const o = k ? R : L; if (g === 0) { o[i] = (o[i] + D[i] * 0.72) * (1 + 0.05 * Math.sin(TAU * i / SR * 0.17 + k)); } else { const y = h1[k].run(l1[k].run(o[i])); o[i] = Math.tanh(y * 1.25) / 1.25; } }
  return { rate: MU, ch: level([L, R], 0.72) };
}

/** the list of everything there is, in the order it is needed */
export const JOBS = [...Object.keys(knocks).flatMap((k) => [0, 1, 2, 3].map((i) => [k, i])), ...Object.keys(rolls).map((k) => [k, 0]), ...Object.keys(loops).map((k) => [k, 0]), ['open', 0], ['hall', 0], ['music', 0]];
/** one sound: { rate, ch: one or two channels } */
export function make(name, i = 0) {
  if (name === 'music') { const g = music(); let s = g.next(); while (!s.done) s = g.next(); return s.value; }
  SR = FX; seed = 1 + i * 7919; for (const c of name) seed = (seed * 31 + c.charCodeAt(0)) % 2147483647; for (let k = 0; k < 8; k++) rnd();
  const ch = knocks[name] ? knocks[name]() : rolls[name] ? rolls[name]() : loops[name] ? loops[name]() : name === 'open' ? room(0.42, 9) : room(1.25, 3.2);
  return { rate: SR, ch };
}
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) self.onmessage = (e) => { for (const [n, i] of JOBS) { if ((n === 'music') !== (e.data === 'music')) continue; const r = make(n, i); self.postMessage({ n, i, rate: r.rate, ch: r.ch }, r.ch.map((c) => c.buffer)); } self.postMessage({ done: true }); };
