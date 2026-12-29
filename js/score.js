// The music and sounds of a replay, made for exactly this film: cuts and landings lie on its beat, slow motion sounds far away,
// and when the wheels touch down everything is back at once. All of it is synthesized here, nothing is sampled.
import { BEAT } from './director.js';
import { clamp, lerp, smoothstep } from './noise.js';
import { make } from './sound.js';
import { ROLLS, wheels, rollGain, rollRate } from './roll.js';

const RATE = 48000, STEP = BEAT / 4, hz = (n) => 440 * 2 ** ((n - 69) / 12);
const BARS = [ // one bar each: bass note, chord, melody in sixteenths
  { root: 30, pad: [54, 61, 66, 69], line: [78, 0, 0, 78, 0, 0, 81, 0, 80, 0, 78, 0, 73, 0, 76, 0] },
  { root: 38, pad: [54, 62, 66, 69], line: [78, 0, 0, 78, 0, 0, 81, 0, 80, 0, 78, 0, 74, 0, 73, 0] },
  { root: 33, pad: [52, 61, 64, 69], line: [76, 0, 0, 76, 0, 0, 81, 0, 80, 0, 78, 0, 76, 0, 73, 0] },
  { root: 40, pad: [52, 59, 64, 68], line: [76, 0, 0, 76, 0, 0, 80, 0, 83, 0, 80, 0, 76, 0, 71, 71] },
];
let noise = null, hall = null; const grounds = {};
/** nothing leaves the picture louder than `top`: looks 6 ms ahead and turns down in time */
function limit(B, top = 0.93) {
  const L = B.getChannelData(0), R = B.getChannelData(1), W = 96, n = Math.ceil(L.length / W), g = new Float32Array(n), s = new Float32Array(n + 1);
  for (let i = 0; i < n; i++) { let m = 0; for (let j = i * W, e = Math.min(L.length, j + W); j < e; j++) m = Math.max(m, Math.abs(L[j]), Math.abs(R[j])); g[i] = m > top ? top / m : 1; }
  let q = 1; for (let i = 0; i < n; i++) { let m = 1; for (let k = 0; k <= 3; k++) m = Math.min(m, g[Math.min(n - 1, i + k)], g[Math.max(0, i - 1)]); q = m < q ? Math.max(m, q + (m - q) * 0.6) : q + (m - q) * 0.035; s[i] = Math.min(q, g[i], g[Math.min(n - 1, i + 1)]); } s[n] = s[n - 1];
  for (let i = 0; i < L.length; i++) { const k = Math.floor(i / W), u = i / W - k, a = lerp(s[k], s[k + 1], u); L[i] = clamp(L[i] * a, -1, 1); R[i] = clamp(R[i] * a, -1, 1); } return B;
}

/** reel: the film · quiet: no music, only what the ride sounds like · resolves with an AudioBuffer as long as the film */
export async function compose(reel, { quiet = false, only = '', bike = false } = {}) {
  const AC = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext; if (!AC) return null;
  const len = reel.dur, c = new AC(2, Math.ceil((len + 0.02) * RATE), RATE), G = (v, to) => { const g = c.createGain(); g.gain.value = v; if (to) g.connect(to); return g; }, F = (type, f, q, to) => { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; if (to) b.connect(to); return b; };
  if (!noise) { noise = c.createBuffer(1, RATE * 2, RATE); const d = noise.getChannelData(0); let s = 7; for (let i = 0; i < d.length; i++) { s = (s * 16807) % 2147483647; d[i] = s / 1073741823.5 - 1; } }
  if (!hall) { hall = c.createBuffer(2, RATE * 2.6, RATE); for (let k = 0; k < 2; k++) { const d = hall.getChannelData(k); let s = 11 + k * 91, y = 0; for (let i = 0; i < d.length; i++) { s = (s * 16807) % 2147483647; const t = i / RATE, w = 0.75 * Math.exp(-t * 1.1); y += (s / 1073741823.5 - 1 - y) * (0.25 + w * 0.6); d[i] = y * Math.exp(-t * 2.9) * Math.min(1, t / 0.012); } } }
  const slow = (t) => reel.at(clamp(t, 0, len - 0.001)).rate < 0.62, M = (k) => (only && only !== k ? 0 : 1);
  // ---- busses: music (muffled while time is slow), its drums, hall, hits, and what really was to be heard
  const LOUD = 1, out = G(LOUD, c.destination), glue = c.createDynamicsCompressor(); glue.threshold.value = -16; glue.ratio.value = 2.6; glue.attack.value = 0.012; glue.release.value = 0.16; glue.connect(G(0.8, out));
  const room = c.createConvolver(); room.buffer = hall; room.connect(G(0.5, out)); const lp = F('lowpass', 18000, 0.7, glue), duck = G(1, lp), drums = G(M('drums'), lp), bassBus = G(M('bass'), duck), tune = G(M('tune'), duck), far = G(M('tune'), room), hits = G(M('hits'), out), real = G(M('real'), out); hits.connect(G(0.3, room)); real.connect(G(0.1, room));
  { const N = Math.max(8, Math.ceil(len / 0.03)), f = new Float32Array(N); let e = 1; for (let i = 0; i < N; i++) { const w = smoothstep(0.28, 0.7, reel.at(i / (N - 1) * len).rate); e += (w - e) * (w > e ? 0.7 : 0.14); f[i] = 850 * 21 ** e; } lp.frequency.setValueCurveAtTime(f, 0, len); }
  // ---- instruments
  const env = (t, a, d, v, to) => { const g = c.createGain(); g.gain.value = 0; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); g.connect(to); return g; };
  /** levels at certain times after t, each reached evenly in loudness */
  const shape = (t, l, to) => { const g = c.createGain(); g.gain.value = 0; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(l[0][1], t + l[0][0]); for (const [d, v] of l.slice(1)) g.gain.exponentialRampToValueAtTime(Math.max(0.0001, v), t + d); g.connect(to); return g; };
  const osc = (type, f0, f1, t, d, slide, to) => { const o = c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + slide); o.connect(to); o.start(t); o.stop(t + d); return o; };
  const hiss = (t, d, type, f, q, to) => { const s = c.createBufferSource(), b = c.createBiquadFilter(); s.buffer = noise; s.loop = true; b.type = type; b.frequency.setValueAtTime(f, t); b.Q.value = q; s.connect(b); b.connect(to); s.start(t, (t * 3.77) % 1.8); s.stop(t + d); return b; };
  const curve = (k) => { const n = 1024, w = new Float32Array(n); for (let i = 0; i < n; i++) { const x = i / (n - 1) * 2 - 1; w[i] = Math.tanh(x * k) / Math.tanh(k); } return w; }, drive = (k, to) => { const w = c.createWaveShaper(); w.curve = curve(k); w.oversample = '2x'; w.connect(to); return w; };
  const kd = drive(2.2, G(0.62, drums)), bd = drive(6, F('lowpass', 2600, 0.5, G(0.27, bassBus))), cd = drive(1.8, tune);
  { const h = F('highpass', 150, 0.7, F('lowpass', 1500, 0.7, G(0.5, bassBus))), w = c.createWaveShaper(); w.curve = curve(14); w.connect(h); bd.up = w; } // the overtones of the bass, so that small speakers have something of it
  const kick = (t, v = 1) => { osc('sine', 190, 47, t, 0.4, 0.07, shape(t, [[0.001, v], [0.07, 0.7 * v], [0.2, 0.16 * v], [0.34, 0]], kd)); hiss(t, 0.02, 'highpass', 3000, 0.5, env(t, 0.001, 0.01, 0.35 * v, drums)); duck.gain.setTargetAtTime(1 - 0.72 * v, t, 0.004); duck.gain.setTargetAtTime(1, t + 0.05, 0.06); };
  const snare = (t, v = 1) => { osc('triangle', 232, 176, t, 0.16, 0.03, env(t, 0.001, 0.1, 0.55 * v, drums)); hiss(t, 0.14, 'bandpass', 3200, 0.5, env(t, 0.001, 0.08, 0.34 * v, drums)); };
  const hat = (t, v, open = false) => hiss(t, open ? 0.2 : 0.05, 'highpass', open ? 7000 : 8800, 0.7, env(t, 0.001, open ? 0.16 : 0.03, v, drums));
  const bass = (t, n, d, v = 1) => { const g = shape(t, [[0.004, 0.9 * v], [d * 0.6, 0.5 * v], [d, 0]], bd); g.connect(bd.up); osc('sine', hz(n) * 2, hz(n), t, d + 0.05, 0.035, g); };
  const bell = (t, n, v, long = 1) => { const f = hz(n), b = F('bandpass', f * 1.7, 0.8), g = shape(t, [[0.001, v], [0.05 * long, 0.34 * v], [0.36 * long, 0]], cd); b.connect(g); g.connect(G(long > 1 ? 0.75 : 0.16, far)); osc('square', f, f, t, 0.36 * long + 0.02, 1, b); osc('square', f * 1.483, f * 1.483, t, 0.36 * long + 0.02, 1, G(0.55, b)); };
  const pad = (t, d, notes, v) => { const f = F('lowpass', 700, 0.6), g = c.createGain(); f.frequency.setValueAtTime(600, t); f.frequency.linearRampToValueAtTime(2200, t + d * 0.7); f.frequency.linearRampToValueAtTime(900, t + d); g.gain.value = 0; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + Math.min(0.2, d * 0.3)); g.gain.setValueAtTime(v, t + d * 0.85); g.gain.linearRampToValueAtTime(0.0001, t + d + 0.12); f.connect(g); g.connect(tune); g.connect(G(0.5, far)); notes.forEach((n, i) => { for (const u of [-1, 1]) { const p = c.createStereoPanner(); p.pan.value = u * (0.25 + i * 0.18); p.connect(f); osc('sawtooth', hz(n) * (1 + u * 0.0035), hz(n) * (1 + u * 0.0035), t, d + 0.15, 1, p); } }); };
  const boom = (t, v = 1) => { osc('sine', 130, 33, t, 1.1, 0.25, env(t, 0.002, 0.95, 0.8 * v, hits)); hiss(t, 0.4, 'lowpass', 900, 0.4, env(t, 0.002, 0.16, 0.5 * v, hits)); };
  // ---- arrangement: full beat while the ride runs at its own speed, wide and far away in slow motion, everything back with the wheels
  const hit = reel.shots.map((s) => s.hitAt).filter(Boolean), beats = Math.ceil(len / BEAT);
  if (!quiet) for (let b = 0, i0 = 0; b < beats; b++) {
    const t = b * BEAT; if (hit.some((h) => Math.abs(h - t) < 0.02)) i0 = b; const k = b - i0, bar = BARS[(k >> 2) % 4], q0 = (k % 4) * 4, S = slow(t + BEAT * 0.5) && !hit.some((h) => Math.abs(h - t) < 0.02), left = len - t; if (left < 0.1) break;
    if (k % 4 === 0 || b === 0) pad(t, Math.min(left, BEAT * (4 - (k % 4))), bar.pad, S ? 0.085 : 0.05);
    if (S) { if (q0 === 0) { kick(t, 0.8); bass(t, bar.root, BEAT * 1.6, 0.8); } if (q0 === 8) snare(t, 0.5); for (let j = 0; j < 4; j += 2) { const n = bar.line[q0 + j] || (j === 2 ? bar.line[q0 + 3] : 0); if (n) bell(t + j * STEP, n - 12, 0.13, 3); } hat(t + 2 * STEP, 0.07); continue; }
    kick(t); if (q0 === 4 || q0 === 12) snare(t); hat(t + 2 * STEP, 0.2, true); for (let j = 0; j < 4; j++) { const q = q0 + j, s = t + j * STEP + (j & 1 ? 0.008 : 0); if (j !== 2) hat(s, j ? 0.075 : 0.05); if (bar.line[q]) bell(s, bar.line[q], 0.27); if ([0, 3, 6, 10, 13].includes(q)) bass(s, bar.root + (q === 13 ? 12 : 0), q === 0 ? BEAT * 0.8 : BEAT * 0.55); }
  }
  for (const s of reel.shots) if (s.hitAt) boom(s.hitAt);
  // ---- the ride itself: the wheels very quietly and the landing, deeper while time is slow
  const N = Math.max(8, Math.ceil(len / 0.05)), A = new Float32Array(N), B = new Float32Array(N);
  for (let i = 0; i < N; i++) { const q = reel.at(i / (N - 1) * len), k = q.shot.clip; k.sample(q.t); const sp = k.speed, on = k.state === 'ground' ? Math.min(1, sp / 7) : 0, w = k.surf; A[i] = on * 0.07 * lerp(0.5, 1, clamp(q.rate, 0, 1)); B[i] = Math.max(60, ((w === 'wood' ? 460 : w === 'dirt' ? 340 : 760) + sp * 45) * clamp(q.rate, 0.12, 1.1) ** 0.75); }
  if (!bike) for (const kind in ROLLS) { // the wheels of the scooter, the same as in the ride
    const V = new Float32Array(N), Q = new Float32Array(N).fill(0.1); let any = false; for (let i = 0; i < N; i++) { const q = reel.at(i / (N - 1) * len), k = q.shot.clip; k.sample(q.t); if (k.surf !== kind || k.state !== 'ground') continue; any = true; const w = clamp(q.rate, 0.12, 1.1); A[i] = 0; V[i] = rollGain(k.speed) * 0.085 * lerp(0.5, 1, clamp(q.rate, 0, 1)); Q[i] = rollRate(k.speed) * w ** 0.75; }
    if (!any) continue; const d = (grounds[kind] ??= make(ROLLS[kind])), b = c.createBuffer(2, d.ch[0].length, d.rate); d.ch.forEach((x, i) => b.copyToChannel(x, i)); const { s, g } = wheels(c, b, ROLLS[kind], real, 0.3); g.gain.setValueCurveAtTime(V, 0, len); s.playbackRate.setValueCurveAtTime(Q, 0, len);
  }
  { const g = c.createGain(), f = hiss(0, len, 'bandpass', 600, 0.7, g); g.gain.setValueCurveAtTime(A, 0, len); f.frequency.cancelScheduledValues(0); f.frequency.setValueCurveAtTime(B, 0, len); g.connect(real); }
  for (const s of reel.shots) for (const e of s.clip.ev) {
    if (e.t < s.a || e.t > s.b || e.k !== 'clack') continue; let i = 1; const n = s.C.length - 1; while (i < n && s.a + i * s.dt < e.t) i++; const t = s.from + s.C[i], r = clamp(s.dt / Math.max(1e-5, s.C[i] - s.C[i - 1]), 0.1, 1) ** 0.5; if (t > len - 0.05) continue;
    { const v = clamp(e.a[0] ?? 1, 0.3, 1.2), wood = e.a[1]; hiss(t, 0.3 / r, 'bandpass', (wood ? 520 : 1150) * r, 1.1, env(t, 0.001, 0.13 / r, 0.9 * v, real)); osc('sine', (wood ? 150 : 200) * r, 55 * r, t, 0.3 / r, 0.1, env(t, 0.001, 0.16 / r, 0.7 * v, real)); }
  }
  out.gain.setValueAtTime(LOUD, Math.max(0, len - 0.55)); out.gain.linearRampToValueAtTime(0.0001, len);
  return limit(await c.startRendering());
}
