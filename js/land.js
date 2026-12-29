// Far country: mountains shaped by rivers, frost and falling rock. One tile of 4 x 4 km repeats; its heights come with the code.
import { smoothstep } from './noise.js';

export const SIZE = 4096; const N = 512, C = SIZE / N, F = {}; let DATA = null;
/** must have run before a map with mountains is loaded; true the first time */
export const landReady = async () => { if (DATA) return false; DATA = await import('./landdata.js'); return true; };
function open(name) {
  const { SIGNS, TILES } = DATA, { step, low, z } = TILES[name], E = SIGNS.length - 1, no = new Int16Array(128), v = new Int32Array(N * N), o = new Float32Array(N * N); for (let i = 0; i <= E; i++) no[SIGNS.charCodeAt(i)] = i;
  for (let k = 0, i = 0; k < N * N; k++) { let r = no[z.charCodeAt(i++)]; if (r === E) { r = E + no[z.charCodeAt(i)] * (E + 1) + no[z.charCodeAt(i + 1)]; i += 2; } const d = r & 1 ? -(r + 1) / 2 : r / 2, x = k % N; v[k] = d + (k < N ? (x ? v[k - 1] : 0) : x ? v[k - 1] + v[k - N] - v[k - N - 1] : v[k - N]); o[k] = low + v[k] * step; }
  const c = new Float32Array(N * N / 4); for (let j = 0; j < N / 2; j++) for (let i = 0; i < N / 2; i++) { const k = (j * N + i) * 2; c[j * N / 2 + i] = (o[k] + o[k + 1] + o[k + N] + o[k + N + 1]) / 4; } // and once more in steps of 16 m
  return F[name] = [o, c];
}
/** height of the tile, m. wide: in steps of 16 m */
export function tile(name, x, z, wide = 0) {
  if (!DATA) return 0; const f = (F[name] || open(name))[wide], n = N >> wide, m = n - 1, u = x / (C << wide) - 0.5, v = z / (C << wide) - 0.5, i = Math.floor(u), j = Math.floor(v), a = u - i, b = v - j, i0 = i & m, i1 = (i + 1) & m, j0 = (j & m) * n, j1 = ((j + 1) & m) * n;
  return (f[j0 + i0] * (1 - a) + f[j0 + i1] * a) * (1 - b) + (f[j1 + i0] * (1 - a) + f[j1 + i1] * a) * b;
}
/** A single volcano: steep at the rim, ever flatter towards its foot, with grooves that run down from the top. o: { x, z, h: height, r: radius of the foot } */
const cone = (o, x, z) => {
  const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz); if (d >= o.r) return 0; const a = Math.atan2(dz, dx), q = d / o.r, c = 0.052, u = Math.max(0, (Math.max(q, c) - c) / (1 - c)), s = (1 - u) ** 2 * (1 + 0.35 * u) * (1 - u * u * 0.4), g = Math.sin(a * 23 + 1.3 * Math.sin(a * 5)) * 0.6 + Math.sin(a * 41 + 2) * 0.4;
  return o.h * (s + 0.016 * g * smoothstep(0.0, 0.12, u) * smoothstep(0.75, 0.2, u)) - o.h * 0.05 * smoothstep(c, c * 0.35, q) * (1 + 0.3 * Math.sin(a * 3));
};
/** Mountains around a trail. k: height of the tile's summits (1 = 770 m, or 263 m for the canyon), lift: m added below them, near: m from the track where they begin,
    wide: m until they are fully grown, open: m further away at the end of the valley, ox/oz: which part of the tile stands here, down: m the ground drops there,
    shore: [from, to, depth] a beach: how far behind the end of the track the ground goes under water */
export function mountains(o) {
  const v = (T, z) => smoothstep(T.box.z1 - 40, T.box.z1 + 500, z), f = (T, x, z, t) => { const r = f.r(T, x, z), y = o.down ? -o.down * smoothstep(T.box.z1 + 20, T.box.z1 + 260, z) : 0; const s = o.shore ? -o.shore[2] * smoothstep(T.box.z1 + o.shore[0], T.box.z1 + o.shore[1], z) : 0; return s + (r > 0 ? y + r * (o.lift + o.k * (t ?? tile(o.tile, x + o.ox, z + o.oz))) : y) + (o.peak && z > T.box.z1 ? cone(T.peak ??= { ...o.peak, x: o.peak.x + T.moved[0], z: o.peak.z + T.moved[1] * 0.85 }, x, z) * smoothstep(T.box.z1 + 10, T.box.z1 + 330, z) : 0); }; // it never lifts the ground of the track
  f.r = (T, x, z) => { const b = T.box, d = Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.z0 - z, 0, z - b.z1)); if (d <= o.near) return 0; const q = Math.max(v(T, z) * o.open, (T.basin?.(z) ?? 0) * 900); return smoothstep(o.near + q, o.near + o.wide + q * 1.6, d) * (o.down ? 1 - smoothstep(T.box.z1 + 20, T.box.z1 + 260, z) : 1); };
  f.o = o; return f;
}
