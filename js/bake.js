// How much sky and how much bounced sunlight reaches every spot of a height field. Runs in a worker.
const F = new Float32Array(1), I = new Uint32Array(F.buffer);
function hf(v) { F[0] = Math.min(65000, v); const x = I[0], e = (x >>> 23) & 255, s = (x >>> 16) & 0x8000; if (e < 103) return s; if (e < 113) return s | (((x & 0x7fffff) | 0x800000) >> (126 - e)); return s | ((e - 112) << 10) | ((x & 0x7fffff) >> 13); }
export function bake(d0) {
  const { W, H, r, h, alb } = d0, n = W * H, lit = new Float32Array(n * 3), out = new Uint16Array(n * 4), out2 = new Uint16Array(n * 4);
  let top = 0; for (let k = 0; k < n; k++) if (h[k] > top) top = h[k];
  const at = (i, j) => h[(j < 0 ? 0 : j >= H ? H - 1 : j) * W + (i < 0 ? 0 : i >= W ? W - 1 : i)];
  // sun on every cell (marched through the height field)
  const s = d0.sun, sl = Math.hypot(s.x, s.z), sx = s.x / sl, sz = s.z / sl, tan = s.y / sl;
  for (let j = 0; j < H; j++) { for (let i = 0; i < W; i++) {
    const k = j * W + i, hx = (at(i + 1, j) - at(i - 1, j)) / (2 * r), hz = (at(i, j + 1) - at(i, j - 1)) / (2 * r), il = 1 / Math.hypot(hx, 1, hz);
    const nl = Math.max(0, (-hx * s.x + s.y - hz * s.z) * il); let v = 1;
    if (d0.ceil || nl <= 0) v = 0; else for (let q = 1, st = 1; q < 260; q += st, st *= 1.12) { const y = h[k] + 0.05 + q * r * tan; if (y > top) break; if (at(Math.round(i + sx * q), Math.round(j + sz * q)) > y) { v = 0; break; } }
    for (let c = 0; c < 3; c++) lit[k * 3 + c] = alb[k * 3 + c] * (d0.sunE[c] * nl * v / Math.PI + d0.sky[c] * 0.8);
  } }
  // horizon per direction: what blocks the sky also throws light back
  const ND = d0.dirs, ST = [1, 2, 3, 4.5, 6.5, 9, 12.5, 17, 24, 34, 48, 70];
  const vis = new Float32Array(n), bn = new Float32Array(n * 3);
  for (let j = 0; j < H; j++) { for (let i = 0; i < W; i++) {
    const k = j * W + i, h0 = h[k], hx = (at(i + 1, j) - at(i - 1, j)) / (2 * r), hz = (at(i, j + 1) - at(i, j - 1)) / (2 * r); let occ = 0, br = 0, bg = 0, bb = 0; const ph = ((i * 7 + j * 13) % 4) / 4;
    for (let d = 0; d < ND; d++) {
      const a = (d + ph) / ND * 6.2831853, ca = Math.cos(a), sa = Math.sin(a), tg = hx * ca + hz * sa; let best = tg / Math.sqrt(1 + tg * tg); const base = best;
      for (const q of ST) {
        const ii = Math.round(i + ca * q), jj = Math.round(j + sa * q); if (ii < 0 || jj < 0 || ii >= W || jj >= H) break;
        const kk = jj * W + ii, dy = h[kk] - h0, dl = q * r, sn = dy / Math.hypot(dy, dl) - 0.02;
        if (sn > best) { const w = sn - best; br += lit[kk * 3] * w; bg += lit[kk * 3 + 1] * w; bb += lit[kk * 3 + 2] * w; best = sn; }
      }
      occ += best - base;
    }
    vis[k] = Math.max(0.06, 1 - occ / ND); bn[k * 3] = br / ND; bn[k * 3 + 1] = bg / ND; bn[k * 3 + 2] = bb / ND;
  } }
  // average ground light around a point, for everything that stands on it
  const bl = (src, ch, rad) => { const a = new Float32Array(src), b = new Float32Array(src.length); for (let pass = 0; pass < 2; pass++) { for (let j = 0; j < H; j++) for (let c = 0; c < ch; c++) { let sum = 0; for (let i = -rad; i <= rad; i++) sum += a[(j * W + Math.min(W - 1, Math.max(0, i))) * ch + c]; for (let i = 0; i < W; i++) { b[(j * W + i) * ch + c] = sum / (2 * rad + 1); sum += a[(j * W + Math.min(W - 1, i + rad + 1)) * ch + c] - a[(j * W + Math.max(0, i - rad)) * ch + c]; } }
    for (let i = 0; i < W; i++) for (let c = 0; c < ch; c++) { let sum = 0; for (let j = -rad; j <= rad; j++) sum += b[(Math.min(H - 1, Math.max(0, j)) * W + i) * ch + c]; for (let j = 0; j < H; j++) { a[(j * W + i) * ch + c] = sum / (2 * rad + 1); sum += b[(Math.min(H - 1, j + rad + 1) * W + i) * ch + c] - b[(Math.max(0, j - rad) * W + i) * ch + c]; } } } return a; };
  const V = bl(vis, 1, 1), B = bl(bn, 3, 1); const L = bl(lit, 3, Math.max(1, Math.round(1.2 / r)));
  const mean = [0, 0, 0]; let c0 = 0; for (let k = 0; k < n; k += 7) { if (h[k] > 3 && !d0.all) continue; c0++; for (let c = 0; c < 3; c++) mean[c] += L[k * 3 + c]; }
  for (let k = 0; k < n; k++) { for (let c = 0; c < 3; c++) { out[k * 4 + c] = hf(B[k * 3 + c]); out2[k * 4 + c] = hf(L[k * 3 + c]); } out[k * 4 + 3] = hf(V[k]); out2[k * 4 + 3] = hf(h[k]); }
  return { out, out2, mean, c0 };
}
if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) self.onmessage = (e) => { const q = bake(e.data.d); self.postMessage({ id: e.data.id, ...q }, [q.out.buffer, q.out2.buffer]); };
