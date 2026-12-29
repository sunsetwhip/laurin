// Procedural canvas textures: concrete, skatelite, palm leaves, bark, facades, graffiti, water normals.
import * as THREE from 'three';
import { noise2, fbm, rng } from './noise.js';

function canvas(w, h = w) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function tex(c, srgb = true, repeat = true) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  return t;
}
// tileable fbm: blend 4 offset samples
function tfbm(x, y, period, oct = 4) {
  const fx = x / period, fy = y / period;
  const a = fbm(x, y, oct), b = fbm(x - period, y, oct), c = fbm(x, y - period, oct), d = fbm(x - period, y - period, oct);
  return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy;
}
// height -> normal map
function normalFrom(H, N, strength) {
  const c = canvas(N), g = c.getContext('2d'), img = g.createImageData(N, N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const l = H[y * N + ((x - 1 + N) % N)], r = H[y * N + ((x + 1) % N)];
    const u = H[((y - 1 + N) % N) * N + x], d = H[((y + 1) % N) * N + x];
    let nx = (l - r) * strength, ny = (u - d) * strength, nz = 1;
    const il = 1 / Math.hypot(nx, ny, nz);
    const o = (y * N + x) * 4;
    img.data[o] = (nx * il * 0.5 + 0.5) * 255; img.data[o + 1] = (ny * il * 0.5 + 0.5) * 255; img.data[o + 2] = (nz * il * 0.5 + 0.5) * 255; img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return tex(c, false);
}

// ---------------------------------------------------------------- concrete
export function concreteSet(N = 1024, seed = 3) {
  const R = rng(seed);
  const H = new Float32Array(N * N);
  const col = canvas(N), g = col.getContext('2d'), img = g.createImageData(N, N);
  const rough = canvas(N), gr = rough.getContext('2d'), rimg = gr.createImageData(N, N);
  // troweled surface: soft cloudiness, very fine sand, a few pores
  const L = 256, lo = new Float32Array(L * L), md = new Float32Array(L * L);
  for (let y = 0; y < L; y++) for (let x = 0; x < L; x++) { lo[y * L + x] = tfbm(x / 40, y / 40, L / 40, 4); md[y * L + x] = tfbm(x / 9 + 50, y / 9 + 50, L / 9, 3); }
  const smp = (A, x, y) => { const f = x * L / N, h = y * L / N, i = Math.floor(f), j = Math.floor(h), u = f - i, v = h - j, i1 = (i + 1) % L, j1 = (j + 1) % L; return (A[j * L + i] * (1 - u) + A[j * L + i1] * u) * (1 - v) + (A[j1 * L + i] * (1 - u) + A[j1 * L + i1] * u) * v; };
  const nz = new Float32Array(N * N); for (let i = 0; i < nz.length; i++) nz[i] = Math.random() - 0.5;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const k = y * N + x, o = k * 4, r = Math.random();
    const prev = nz[k] * 0.55 + (nz[y * N + (x + 1) % N] + nz[((y + 1) % N) * N + x]) * 0.3; // fine sand grain
    const pore = r > 0.9985 ? -0.16 : 0, c = smp(lo, x, y), m = smp(md, x, y);
    const v = 0.9 + c * 0.055 + m * 0.012 + prev * 0.075 + pore;
    H[k] = c * 0.5 + m * 0.06 + prev * 0.2 + pore * 4;
    const w = c * 5 + m;
    img.data[o] = 186 * v + w; img.data[o + 1] = 182 * v + w * 0.6; img.data[o + 2] = 175 * v; img.data[o + 3] = 255;
    rimg.data[o] = rimg.data[o + 1] = rimg.data[o + 2] = Math.max(0, Math.min(255, (0.7 + c * 0.13 + m * 0.05 + prev * 0.08) * 255)); rimg.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0); gr.putImageData(rimg, 0, 0);
  // everything below is drawn wrapped so the tile stays seamless
  const wrapd = (c, f) => { for (const dx of [-N, 0, N]) for (const dy of [-N, 0, N]) { c.save(); c.translate(dx, dy); f(c); c.restore(); } };
  for (let i = 0; i < 26; i++) { // faint wheel marks
    const x = R() * N, y = R() * N, len = 120 + R() * 420, a = R() * 6.28, q = (R() - 0.5) * 0.8, al = 0.02 + R() * 0.045, lw = 2 + R() * 6;
    wrapd(g, (c) => { c.strokeStyle = `rgba(34,32,34,${al})`; c.lineWidth = lw; c.lineCap = 'round'; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + Math.cos(a + q) * len * 0.5, y + Math.sin(a + q) * len * 0.5, x + Math.cos(a) * len, y + Math.sin(a) * len); c.stroke(); });
  }
  for (let i = 0; i < 10; i++) { // water stains
    const x = R() * N, y = R() * N, r = 60 + R() * 170, al = 0.03 + R() * 0.05;
    wrapd(g, (c) => { const gd = c.createRadialGradient(x, y, 0, x, y, r); gd.addColorStop(0, `rgba(80,72,62,${al})`); gd.addColorStop(0.8, `rgba(80,72,62,${al * 0.9})`); gd.addColorStop(1, 'rgba(80,72,62,0)'); c.fillStyle = gd; c.fillRect(x - r, y - r, 2 * r, 2 * r); });
  }
  for (let i = 0; i < 2; i++) { // two hairline cracks
    let x = R() * N, y = R() * N, a = R() * 6.28; const pts = [[x, y]];
    for (let j = 0; j < 90; j++) { a += (R() - 0.5) * 0.7; x += Math.cos(a) * 5; y += Math.sin(a) * 5; pts.push([x, y]); H[(((y | 0) % N + N) % N) * N + (((x | 0) % N + N) % N)] -= 0.7; }
    wrapd(g, (c) => { c.strokeStyle = 'rgba(70,64,58,0.32)'; c.lineWidth = 0.9; c.beginPath(); pts.forEach(([px, py], j) => (j ? c.lineTo(px, py) : c.moveTo(px, py))); c.stroke(); });
  }
  return { map: tex(col), rough: tex(rough, false), normal: normalFrom(H, N, 1.3) };
}

// ---------------------------------------------------------------- foliage: a sprig of overlapping leaves (alpha) and a grass tuft
export function leafSprig() {
  const N = 256, c = canvas(N), g = c.getContext('2d'), R = rng(12);
  g.strokeStyle = '#4a3a24'; g.lineWidth = 2.5; g.lineCap = 'round';
  const leaf = (x, y, a, l, sh) => {
    g.save(); g.translate(x, y); g.rotate(a);
    const gd = g.createLinearGradient(0, -l * 0.3, 0, l * 0.3); const k = 70 + sh * 80;
    gd.addColorStop(0, `rgb(${k * 0.95 | 0},${k * 1.35 | 0},${k * 0.45 | 0})`); gd.addColorStop(1, `rgb(${k * 0.62 | 0},${k * 0.98 | 0},${k * 0.3 | 0})`);
    g.fillStyle = gd; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(l * 0.4, -l * 0.42, l, 0); g.quadraticCurveTo(l * 0.4, l * 0.42, 0, 0); g.fill();
    g.strokeStyle = 'rgba(210,230,150,0.35)'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(0, 0); g.lineTo(l * 0.95, 0); g.stroke(); g.restore();
  };
  for (let b = 0; b < 9; b++) {
    const a = (b / 9) * 6.28 + R(), len = 62 + R() * 46;
    g.strokeStyle = '#4a3a24'; g.lineWidth = 1.6; g.beginPath(); g.moveTo(128, 128); g.lineTo(128 + Math.cos(a) * len, 128 + Math.sin(a) * len); g.stroke();
    for (let i = 0; i < 13; i++) { const t = 0.12 + (i / 13) * 0.95; leaf(128 + Math.cos(a) * len * t, 128 + Math.sin(a) * len * t, a + (i % 2 ? 1 : -1) * (0.7 + R() * 0.6), 17 + R() * 13, R()); }
  }
  return tex(c, true, false);
}
export function grassTuft() {
  const c = canvas(128), g = c.getContext('2d'), R = rng(8);
  for (let i = 0; i < 60; i++) {
    const x = 14 + R() * 100, h = 45 + R() * 75, b = (R() - 0.5) * 44, k = 0.6 + R() * 0.6, w = 1.6 + R() * 2;
    const gd = g.createLinearGradient(0, 128, 0, 128 - h); gd.addColorStop(0, `rgb(${46 * k | 0},${62 * k | 0},${22 * k | 0})`); gd.addColorStop(1, `rgb(${128 * k | 0},${156 * k | 0},${66 * k | 0})`);
    g.fillStyle = gd; g.beginPath(); g.moveTo(x - w, 128); g.quadraticCurveTo(x + b * 0.2, 128 - h * 0.6, x + b, 128 - h); g.quadraticCurveTo(x + b * 0.3 + w, 128 - h * 0.6, x + w, 128); g.fill();
  }
  return tex(c, true, false);
}

// ---------------------------------------------------------------- skatelite (dark composite panels)
export function skateliteSet(N = 512) {
  const H = new Float32Array(N * N);
  const col = canvas(N), g = col.getContext('2d'), img = g.createImageData(N, N);
  const rough = canvas(N), gr = rough.getContext('2d'), rimg = gr.createImageData(N, N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const k = y * N + x, o = k * 4;
    const f = tfbm(x * 2 % N, y * 2 % N, N, 3), r = Math.random();
    const grain = Math.sin((y * 0.9 + tfbm(x % N, y * 4 % N, N, 2) * 40) * 0.8) * 0.5 + 0.5;
    const v = 0.78 + f * 0.1 + (r - 0.5) * 0.04 + grain * 0.06;
    img.data[o] = 214 * v; img.data[o + 1] = 172 * v; img.data[o + 2] = 122 * v; img.data[o + 3] = 255;
    const rv = 0.42 + f * 0.15 + (r - 0.5) * 0.06;
    rimg.data[o] = rimg.data[o + 1] = rimg.data[o + 2] = rv * 255; rimg.data[o + 3] = 255;
    H[k] = (r - 0.5) * 0.1 + f * 0.2;
  }
  g.putImageData(img, 0, 0); gr.putImageData(rimg, 0, 0);
  // panel seams (texture spans 2.44 m: 2x2 panels of 1.22 m) + screws
  g.fillStyle = 'rgba(60,40,25,0.75)'; gr.fillStyle = 'rgba(255,255,255,0.9)';
  for (const p of [0, N / 2]) {
    g.fillRect(p, 0, 3, N); g.fillRect(0, p, N, 3); gr.fillRect(p, 0, 3, N); gr.fillRect(0, p, N, 3);
    for (let i = 0; i < N; i++) { H[i * N + p] -= 1.2; H[p * N + i] -= 1.2; }
  }
  g.fillStyle = 'rgba(160,150,140,0.8)';
  for (const p of [0, N / 2]) for (let i = 6; i < N; i += 32) {
    for (const off of [10, -10]) {
      g.beginPath(); g.arc(p + off / 2, i, 1.4, 0, 7); g.fill(); g.beginPath(); g.arc(i, p + off / 2, 1.4, 0, 7); g.fill();
    }
  }
  // scuffs
  for (let i = 0; i < 60; i++) {
    const x = Math.random() * N, y = Math.random() * N;
    g.strokeStyle = `rgba(70,50,35,${0.04 + Math.random() * 0.07})`; g.lineWidth = 1 + Math.random() * 3;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + (Math.random() - 0.5) * 30, y + 40 + Math.random() * 200); g.stroke();
  }
  return { map: tex(col), rough: tex(rough, false), normal: normalFrom(H, N, 2) };
}

// ---------------------------------------------------------------- palm leaf (alpha), bark
export function palmLeaf() {
  const W = 256, Hh = 1024, c = canvas(W, Hh), g = c.getContext('2d');
  g.clearRect(0, 0, W, Hh);
  const cx = W / 2;
  for (let i = 0; i < 70; i++) {
    const t = i / 70, y = 30 + t * (Hh - 60);
    const len = Math.sin(Math.min(1, t * 1.25) * Math.PI) * (W * 0.48) * (0.85 + Math.random() * 0.15);
    for (const s of [-1, 1]) {
      const grd = g.createLinearGradient(cx, y, cx + s * len, y + 40);
      grd.addColorStop(0, '#3d5a1e'); grd.addColorStop(0.5, '#5e7f2a'); grd.addColorStop(1, '#8a9a3a');
      g.fillStyle = grd;
      g.beginPath(); g.moveTo(cx, y - 2); g.quadraticCurveTo(cx + s * len * 0.6, y + 2, cx + s * len, y + 30 + t * 20);
      g.quadraticCurveTo(cx + s * len * 0.55, y + 12, cx, y + 9); g.fill();
    }
  }
  g.strokeStyle = '#a39a55'; g.lineWidth = 6; g.beginPath(); g.moveTo(cx, 0); g.lineTo(cx, Hh); g.stroke();
  const t = tex(c); t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}
export function barkTex() {
  const c = canvas(128, 512), g = c.getContext('2d');
  g.fillStyle = '#8b7a62'; g.fillRect(0, 0, 128, 512);
  for (let y = 0; y < 512; y += 9 + Math.random() * 6) {
    g.fillStyle = `rgba(60,48,36,${0.35 + Math.random() * 0.3})`; g.fillRect(0, y, 128, 2 + Math.random() * 3);
    g.fillStyle = `rgba(190,175,150,${0.15 + Math.random() * 0.2})`; g.fillRect(0, y + 3, 128, 2);
  }
  for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(40,30,20,${Math.random() * 0.15})`; g.fillRect(Math.random() * 128, Math.random() * 512, 2, 6); }
  return tex(c);
}

// ---------------------------------------------------------------- building facades (separate tiling textures)
export const FACADES = [
  { wall: '#e9dcc7', win: '#21364d', frame: '#ffffff', cols: 4, rows: 4, band: '#7fc7c2' },
  { wall: '#f2b8a2', win: '#1d2d44', frame: '#fbefe6', cols: 3, rows: 3, band: '#ffffff' },
  { wall: '#cfd8dc', win: '#25445e', frame: '#9aa8b0', cols: 4, rows: 4, band: null, glass: true },
  { wall: '#f4e7b0', win: '#26394f', frame: '#ffffff', cols: 4, rows: 4, band: '#f28a6b' },
  { wall: '#bfe3d6', win: '#203a4c', frame: '#ffffff', cols: 3, rows: 4, band: '#ff9fb2' },
  { wall: '#8e4a35', win: '#1f2a33', frame: '#e8e2d6', cols: 3, rows: 3, band: null, brick: true },
];
// returns { map, roughnessMap }: matt walls, glass that mirrors the sky
export function facadeTex(v) {
  const S = 512, c = canvas(S), g = c.getContext('2d'), rc = canvas(S), q = rc.getContext('2d');
  g.fillStyle = v.wall; g.fillRect(0, 0, S, S); q.fillStyle = '#e6e6e6'; q.fillRect(0, 0, S, S);
  if (v.brick) {
    g.fillStyle = '#b3a596'; g.fillRect(0, 0, S, S);
    for (let y = 0, r = 0; y < S; y += 8, r++) for (let x = -20; x < S; x += 20) { const k = 0.78 + Math.random() * 0.4; g.fillStyle = `rgb(${140 * k | 0},${72 * k | 0},${54 * k | 0})`; g.fillRect(x + (r % 2 ? 10 : 0) + 1, y + 1, 18, 6.4); }
  }
  for (let k = 0; k < 2600; k++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${Math.random() * 0.045})`; g.fillRect(Math.random() * S, Math.random() * S, 3, 3); }
  const cw = S / v.cols, rh = S / v.rows;
  for (let r = 0; r < v.rows; r++) for (let k = 0; k < v.cols; k++) {
    const gl = v.glass, x = k * cw + cw * (gl ? 0.035 : 0.2), y = r * rh + rh * (gl ? 0.05 : 0.2), w = cw * (gl ? 0.93 : 0.6), h = rh * (gl ? 0.88 : 0.56);
    if (!gl) { // rain streaks under the sill
      const sg = g.createLinearGradient(0, y + h, 0, y + h + rh * 0.24); sg.addColorStop(0, 'rgba(40,34,30,0.22)'); sg.addColorStop(1, 'rgba(40,34,30,0)'); g.fillStyle = sg; g.fillRect(x + 2, y + h, w - 4, rh * 0.24);
    }
    g.fillStyle = 'rgba(0,0,0,0.42)'; g.fillRect(x - 3, y - 5, w + 6, h + 6);              // reveal shadow
    g.fillStyle = v.frame; g.fillRect(x, y, w, h);
    const lit = Math.random() < 0.06, f = gl ? 3 : 5, tone = 14 + Math.random() * 22;
    const pane = (px, py, pw, ph) => {
      const gd = g.createLinearGradient(px, py, px, py + ph);
      gd.addColorStop(0, `rgb(${tone * 0.6 | 0},${tone * 0.8 | 0},${tone | 0})`); gd.addColorStop(1, lit ? '#6b5232' : `rgb(${tone * 1.3 | 0},${tone * 1.5 | 0},${tone * 1.7 | 0})`);
      g.fillStyle = gd; g.fillRect(px, py, pw, ph); q.fillStyle = '#141414'; q.fillRect(px, py, pw, ph);
      if (!gl && Math.random() < 0.4) { const bh = ph * (0.15 + Math.random() * 0.7); g.fillStyle = `rgba(214,206,192,${0.5 + Math.random() * 0.35})`; g.fillRect(px, py, pw, bh); q.fillStyle = '#4a4a4a'; q.fillRect(px, py, pw, bh); }
    };
    const n = gl ? 2 : 2, pw = (w - f * (n + 1)) / n;
    for (let i = 0; i < n; i++) pane(x + f + i * (pw + f), y + f, pw, h - 2 * f);
    if (!gl) { g.fillStyle = 'rgba(235,230,220,0.9)'; g.fillRect(x - 5, y + h, w + 10, 4); g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(x - 5, y + h + 4, w + 10, 3); }
  }
  if (v.band) { for (let r = 0; r < v.rows; r += 2) { g.fillStyle = v.band; g.globalAlpha = 0.75; g.fillRect(0, r * rh + rh * 0.92, S, rh * 0.06); g.globalAlpha = 1; g.fillStyle = 'rgba(0,0,0,0.2)'; g.fillRect(0, r * rh + rh * 0.98, S, 2); } }
  return { map: tex(c), roughnessMap: tex(rc, false) };
}

// ---------------------------------------------------------------- water normal
export function waterNormal(N = 256) {
  const H = new Float32Array(N * N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const v = tfbm(x * 3 % N, y * 3 % N, N, 4) + 0.5 * tfbm(x * 9 % N, y * 9 % N, N, 3);
    H[y * N + x] = v;
  }
  return normalFrom(H, N, 6);
}

// ---------------------------------------------------------------- graffiti murals
const WORDS = ['WHIP CITY', 'SEND IT', 'FLOW', 'SUNSET', 'TAILWHIP', 'BARSPIN', 'GRIND', 'NO BAIL', 'DEEP END', 'KICKLESS', 'LOCALS', 'CRUISE', 'FLAIR', 'BOWL RAT', 'GOLDEN', 'STAY RAD'];
const PALS = [
  ['#ff3d7f', '#ffd23f', '#3df2ff', '#1b1036'], ['#00e5a0', '#ff6b35', '#fef9ef', '#1a1a2e'], ['#a259ff', '#ff4fd8', '#ffe66d', '#14141f'],
  ['#ff9f1c', '#2ec4b6', '#ffffff', '#011627'], ['#f72585', '#4cc9f0', '#fefae0', '#10002b'], ['#ffd60a', '#ff3c38', '#ffffff', '#001d3d'],
];
export function graffiti(w, h, seed, opts = {}) {
  const R = rng(seed * 977 + 13);
  const c = canvas(w, h), g = c.getContext('2d');
  const pal = PALS[Math.floor(R() * PALS.length)];
  // background wash (transparent if overlay)
  if (!opts.overlay) {
    const bg = g.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, opts.base || '#c9c2b6'); bg.addColorStop(1, opts.base2 || '#b8b0a3');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
  }
  // soft color clouds
  for (let i = 0; i < 6; i++) {
    const x = R() * w, y = R() * h, r = h * (0.4 + R() * 0.8);
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, pal[Math.floor(R() * 3)] + 'aa'); grd.addColorStop(1, pal[0] + '00');
    g.fillStyle = grd; g.fillRect(0, 0, w, h);
  }
  // shapes: stars, circles, arrows
  for (let i = 0; i < 10; i++) {
    g.fillStyle = pal[Math.floor(R() * 3)]; g.globalAlpha = 0.6 + R() * 0.4;
    const x = R() * w, y = R() * h, s = h * (0.05 + R() * 0.12);
    if (R() < 0.5) { g.beginPath(); g.arc(x, y, s, 0, 7); g.fill(); }
    else { g.beginPath(); for (let k = 0; k < 10; k++) { const a = k / 10 * Math.PI * 2, rr = k % 2 ? s * 0.45 : s; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } g.fill(); }
  }
  g.globalAlpha = 1;
  // lettering
  const word = opts.word || WORDS[Math.floor(R() * WORDS.length)];
  const fs = Math.min(h * 0.62, (w / Math.max(4, word.length)) * 1.7);
  g.font = `italic 900 ${fs}px "Barlow Condensed", "Arial Black", sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'middle';
  const cx = w / 2 + (R() - 0.5) * w * 0.1, cy = h * 0.52;
  g.save(); g.translate(cx, cy); g.rotate((R() - 0.5) * 0.12);
  // 3D extrusion
  g.fillStyle = pal[3];
  for (let k = 14; k > 0; k--) g.fillText(word, k * fs * 0.012, k * fs * 0.012);
  // outline
  g.lineJoin = 'round'; g.strokeStyle = '#ffffff'; g.lineWidth = fs * 0.12; g.strokeText(word, 0, 0);
  g.strokeStyle = pal[3]; g.lineWidth = fs * 0.05; g.strokeText(word, 0, 0);
  const fill = g.createLinearGradient(0, -fs / 2, 0, fs / 2);
  fill.addColorStop(0, pal[1]); fill.addColorStop(0.5, pal[0]); fill.addColorStop(1, pal[2]);
  g.fillStyle = fill; g.fillText(word, 0, 0);
  // highlights
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = 'rgba(255,255,255,0.35)';
  for (let k = 0; k < 5; k++) g.fillRect(-w / 2 + R() * w, -fs * 0.35, fs * 0.05, fs * 0.25);
  g.restore();
  g.globalCompositeOperation = 'source-over';
  // drips
  for (let i = 0; i < 18; i++) {
    const x = cx + (R() - 0.5) * w * 0.7, y = cy + fs * 0.3, len = 10 + R() * h * 0.25;
    g.strokeStyle = pal[Math.floor(R() * 3)]; g.lineWidth = 2 + R() * 3;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + len); g.stroke();
    g.beginPath(); g.arc(x, y + len, g.lineWidth * 0.8, 0, 7); g.fillStyle = g.strokeStyle; g.fill();
  }
  // tags
  g.font = `italic 900 ${h * 0.09}px "Barlow Condensed", sans-serif`;
  for (let i = 0; i < 4; i++) { g.fillStyle = R() < 0.5 ? '#111' : '#fff'; g.globalAlpha = 0.75; g.fillText(['jnk', 'mxr', 'z0e', 'krs', 'blz'][Math.floor(R() * 5)], R() * w, h * (0.1 + R() * 0.8)); }
  g.globalAlpha = 1;
  return tex(c, true, false);
}

// sign / billboard
export function signTex(lines, bg, fg, w = 1024, h = 512) {
  const c = canvas(w, h), g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, w, h); grd.addColorStop(0, bg[0]); grd.addColorStop(1, bg[1]);
  g.fillStyle = grd; g.fillRect(0, 0, w, h);
  g.fillStyle = fg; g.textAlign = 'center'; g.textBaseline = 'middle';
  lines.forEach((l, i) => { g.font = `italic 900 ${l.s}px "Barlow Condensed", "Arial Black", sans-serif`; g.fillText(l.t, w / 2, l.y * h); });
  return tex(c, true, false);
}

// one big word painted straight onto a wall: white, a little patchy, the ground showing through
export function wallText(word, w = 2048, h = 512) {
  const c = canvas(w, h), g = c.getContext('2d'); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle'; let s = h * 0.98; const F = () => (g.font = `italic 900 ${s}px "Barlow Condensed", "Arial Narrow", sans-serif`); F(); while (g.measureText(word).width > w * 0.9) { s *= 0.96; F(); }
  g.fillText(word, w / 2, h * 0.5); const W = Math.min(w * 0.92, g.measureText(word).width); g.fillRect((w - W) / 2, h * 0.9, W, h * 0.03);
  const R = rng(3); g.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 2600; i++) { g.globalAlpha = 0.12 + R() * 0.3; const r = 0.6 + Math.pow(R(), 6) * 11; g.beginPath(); g.ellipse(R() * w, R() * h, r * (1 + R() * 3), r, R() * 3, 0, 7); g.fill(); } g.globalAlpha = 0.1; for (let y = 0; y < h; y += 64) g.fillRect(0, y, w, 2);
  return tex(c, true, false);
}

// chain-link fence (alpha)
export function fenceTex() {
  const c = canvas(128), g = c.getContext('2d');
  g.clearRect(0, 0, 128, 128);
  g.strokeStyle = '#c9ccd0'; g.lineWidth = 3;
  for (let i = -128; i < 256; i += 32) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i + 128, 128); g.stroke(); g.beginPath(); g.moveTo(i + 128, 0); g.lineTo(i, 128); g.stroke(); }
  const t = tex(c); return t;
}

// sand / asphalt / grass ground for outside the park
export function groundSet(kind) {
  const N = 256, c = canvas(N), g = c.getContext('2d'), img = g.createImageData(N, N);
  const base = kind === 'sand' ? [226, 204, 160] : kind === 'grass' ? [92, 128, 58] : [64, 64, 68];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const f = tfbm(x * 2 % N, y * 2 % N, N, 4), r = Math.random();
    const v = 1 + f * (kind === 'grass' ? 0.35 : 0.15) + (r - 0.5) * (kind === 'asphalt' ? 0.35 : 0.12);
    const o = (y * N + x) * 4;
    img.data[o] = base[0] * v; img.data[o + 1] = base[1] * v; img.data[o + 2] = base[2] * v; img.data[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return tex(c);
}
