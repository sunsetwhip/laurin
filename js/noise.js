// Small math + noise helpers (seeded 2D simplex noise)
const GRAD = [[1,1],[-1,1],[1,-1],[-1,-1],[1,0],[-1,0],[0,1],[0,-1]];
const perm = new Uint8Array(512);
{
  let s = 1337;
  const p = [...Array(256).keys()];
  for (let i = 255; i > 0; i--) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const j = s % (i + 1);
    [p[i], p[j]] = [p[j], p[i]];
  }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
}
const F2 = 0.5 * (Math.sqrt(3) - 1), G2 = (3 - Math.sqrt(3)) / 6;

export function noise2(xin, yin) {
  const s = (xin + yin) * F2;
  const i = Math.floor(xin + s), j = Math.floor(yin + s);
  const t = (i + j) * G2;
  const x0 = xin - (i - t), y0 = yin - (j - t);
  const i1 = x0 > y0 ? 1 : 0, j1 = x0 > y0 ? 0 : 1;
  const x1 = x0 - i1 + G2, y1 = y0 - j1 + G2;
  const x2 = x0 - 1 + 2 * G2, y2 = y0 - 1 + 2 * G2;
  const ii = i & 255, jj = j & 255;
  let n = 0;
  let t0 = 0.5 - x0 * x0 - y0 * y0;
  if (t0 > 0) { const g = GRAD[perm[ii + perm[jj]] & 7]; t0 *= t0; n += t0 * t0 * (g[0] * x0 + g[1] * y0); }
  let t1 = 0.5 - x1 * x1 - y1 * y1;
  if (t1 > 0) { const g = GRAD[perm[ii + i1 + perm[jj + j1]] & 7]; t1 *= t1; n += t1 * t1 * (g[0] * x1 + g[1] * y1); }
  let t2 = 0.5 - x2 * x2 - y2 * y2;
  if (t2 > 0) { const g = GRAD[perm[ii + 1 + perm[jj + 1]] & 7]; t2 *= t2; n += t2 * t2 * (g[0] * x2 + g[1] * y2); }
  return 70 * n;
}

export function fbm(x, y, oct = 4) {
  let a = 1, f = 1, s = 0, n = 0;
  for (let i = 0; i < oct; i++) {
    s += a * noise2(x * f + i * 17.3, y * f - i * 9.1);
    n += a; a *= 0.5; f *= 2.03;
  }
  return s / n;
}

export function ridged(x, y, oct = 5) {
  let a = 1, f = 1, s = 0, n = 0;
  for (let i = 0; i < oct; i++) {
    let r = 1 - Math.abs(noise2(x * f + i * 31.7, y * f + i * 7.9));
    r *= r;
    s += a * r; n += a; a *= 0.5; f *= 2.1;
  }
  return s / n;
}

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export function smoothstep(e0, e1, x) {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}
export function smoother(t) {
  t = clamp(t, 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
}
export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
export const wrapPi = (a) => { a = (a + Math.PI) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; return a - Math.PI; };
/** sun through a roof of leaves, 0..1, into a picture a of n x n that repeats: small pictures of the sun, strung together at random into ragged patches. px: pixels per metre, (dx, dz): where the sun stands */
export function leafLight(a, n, px, dx, dz, long) {
  const R = rng(77), l = Math.hypot(dx, dz), cx = dx / l, cz = dz / l, T = n / px;
  const dab = (x, y, r, v) => { const e = Math.ceil(r * long * 1.5 * px) + 1; x *= px; y *= px; const x0 = Math.floor(x), y0 = Math.floor(y); for (let j = -e; j <= e; j++) for (let i = -e; i <= e; i++) { const u = x0 + i + 0.5 - x, w = y0 + j + 0.5 - y, s = Math.hypot((u * cx + w * cz) / long, u * cz - w * cx) / (r * px); if (s < 1.5) { const t = Math.min(1, (1.5 - s) / 1.1); a[(((y0 + j) % n + n) % n) * n + ((x0 + i) % n + n) % n] += v * t * t * (3 - 2 * t); } } };
  // heaps of dabs that wander about, more and larger ones where the roof is thin
  for (let i = 0, N = Math.round(T * T * 3.2); i < N; i++) {
    let x = R() * T, y = R() * T; const thin = 0.5 + 0.5 * Math.sin(x / T * 12.566 + 2 * Math.sin(y / T * 6.283)) * Math.cos(y / T * 18.85 + 1.5 * Math.sin(x / T * 12.566)); if (R() > 0.15 + 0.85 * thin * thin) continue;
    const w = R() * R() * (0.35 + 0.65 * thin), m = 2 + Math.floor(w * 60), v = 0.3 + 0.7 * R(), r0 = 0.04 + 0.055 * R(), hx = 0.06 + w * 0.32; let an = R() * 6.283;
    for (let k = 0; k < m; k++) { const r = r0 * (0.55 + R()), q = Math.sqrt(R()) * hx, b = R() * 6.283; dab(x + Math.cos(b) * q, y + Math.sin(b) * q, r, v * (0.35 + 0.65 * R())); if (k % 4 === 3) { an += (R() - 0.5) * 2.6; x += Math.cos(an) * hx * 0.8; y += Math.sin(an) * hx * 0.8; } }
  }
  for (let i = 0; i < a.length; i++) a[i] = 1 - Math.exp(-a[i] * 1.5);
}
