// Keeps the game sharp and smooth: times a few real pictures while loading, starts with the finest resolution the device can draw in time,
// then watches real frame times and trades resolution, then effects, for speed.

/** r: drawn pixels per CSS pixel, from the finest (4K or every pixel of a phone) over the usual one (std) to the coarsest; ao: contact shadows */
export function ladder(top, std, min) {
  const L = [], seg = (a, b) => { const n = Math.max(1, Math.round(Math.log(a / b) / 0.14)); for (let i = 0; i < n; i++) L.push({ r: a * (b / a) ** (i / n), ao: true }); };
  if (top > std * 1.03) seg(top, std); L.push({ r: std, ao: true });
  const a = Math.max(min, std * 0.88); if (a < std * 0.98) L.push({ r: a, ao: true }); L.push({ r: a, ao: false }); if (a > min * 1.03) { const n = Math.max(1, Math.round(Math.log(a / min) / 0.15)); for (let i = 1; i <= n; i++) L.push({ r: a * (min / a) ** (i / n), ao: false }); }
  return L;
}
/** milliseconds between two pictures of this screen, from an idle moment */
export function screenBeat() {
  return new Promise((ok) => { const l = []; let t0 = 0; const f = (t) => { if (t0) l.push(t - t0); t0 = t; if (l.length < 12) requestAnimationFrame(f); else ok(Math.min(16.7, Math.max(6, l.sort((a, b) => a - b)[3]))); }; requestAnimationFrame(f); setTimeout(() => ok(16.7), 600); });
}
/** how long a finished picture takes on this device: t = c + k * megapixels, from real pictures at two sizes. draw(r) draws one */
export function timePicture(renderer, draw, mp, lo, hi) {
  const g = renderer.getContext(), px = new Uint8Array(4), end = () => g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, px);
  const at = (r) => { let t = performance.now(), best = 1e9; draw(r); end(); const first = performance.now() - t; if (first > 150) return first; for (let b = 0; b < 2; b++) { t = performance.now(); for (let i = 0; i < 4; i++) draw(r); end(); best = Math.min(best, (performance.now() - t) / 4); } return best; };
  const a = at(lo), b = at(hi), k = Math.max(0, (b - a) / (mp(hi) - mp(lo))); return { a, b, k, ms: (r) => Math.max(0.5, a + k * (mp(r) - mp(lo))) };
}

export class Governor {
  /** steps: from ladder(); std: the usual ratio; gap: ms between two pictures of the screen */
  constructor(renderer, post, steps, std, gap = 16.7) { Object.assign(this, { renderer, post, steps, std, gap, i: 0, t: [], cool: 90, hold: 0, from: null, floor: steps.length - 1, ceil: 0, on: true, ms: 0 }); }
  rest() { this.cool = 120; this.t.length = 0; this.from = null; }
  get ratio() { return this.steps[this.i].r; }
  /** more pixels than the screen shows are only worth it at the screen's full speed; below that, 60 pictures a second are the aim */
  goal(i = this.i) { return this.steps[i].r > this.std * 1.02 ? this.gap : 16.7; }
  set(i) { this.i = i = Math.max(0, Math.min(this.steps.length - 1, i)); const q = this.steps[i]; if (this.post.enabled) this.post.setScale(q.r / this.renderer.getPixelRatio()); else this.renderer.setPixelRatio(q.r); this.post.setAO(q.ao); this.onChange?.(); this.cool = 50; this.t.length = 0; }
  usual() { return Math.max(0, this.steps.findIndex((q) => q.r <= this.std * 1.01)); }
  /** finest step whose measured time leaves room for everything that comes and goes */
  pick(ms, slack = 0.7) { const l = this.steps; for (let i = 0; i < l.length; i++) if (ms(l[i].r) <= this.goal(i) * slack) return i; return ms(l[l.length - 1].r) > ms(this.std) * 0.85 ? this.usual() : l.length - 1; } // fewer pixels would not help: keep them
  resize(steps, std) { const r = this.ratio, ao = this.steps[this.i].ao; Object.assign(this, { steps, std, floor: steps.length - 1, ceil: 0, from: null }); let i = steps.findIndex((q) => q.r <= r * 1.02 && (ao || !q.ao)); this.set(i < 0 ? steps.length - 1 : i); }
  // dt: real milliseconds since the previous frame
  tick(ms) {
    if (!this.on || ms > 250) { this.t.length = 0; return; } // tab switch, loading
    if (this.cool > 0) { this.cool--; return; }
    this.t.push(ms); if (this.t.length < 60) return;
    const a = this.t.sort((x, y) => x - y), med = a[30], p90 = a[54], mean = a.slice(0, 57).reduce((x, y) => x + y, 0) / 57, g = this.goal(); this.ms = med; this.t = [];
    if (med > g * 1.11 || p90 > g * 1.62) { // too slow
      if (this.from && this.i - this.from.i >= 2 && mean > this.from.mean * 0.93) { this.floor = this.from.i; this.from = null; this.set(this.floor); return; } // two steps did not help: the screen or the CPU sets the pace. Go back up and stay
      if (this.i < this.floor) { if (!this.from || this.i - this.from.i >= 2) this.from = { i: this.i, mean }; this.ceil = this.i + 1; this.hold = 0; this.set(this.i + 1); }
    } else { this.from = null; if (med < g * 0.66 && p90 < g * 0.84 && this.i > 0 && ++this.hold > 8 && this.i > this.ceil) { this.hold = 0; this.set(this.i - 1); } }
  }
}

// Frames arrive unevenly even when the screen shows them evenly. Movement follows the screen's own beat, real time is caught up slowly.
export class Beat {
  constructor() { this.l = []; this.e = 0; this.d = 0; }
  next(ms) {
    if (ms > 120 || ms <= 0) { this.d = 0; return Math.min(ms, 100); }
    this.l.push(ms); if (this.l.length > 41) this.l.shift(); if (this.l.length < 12) return ms;
    if ((this.n = (this.n || 0) + 1) % 8 === 0 || !this.e) { const s = [...this.l].sort((a, b) => a - b), m = s[s.length >> 1], z = s.filter((x) => x > m * 0.6 && x < m * 1.45), q = z.reduce((x, y) => x + y, 0) / z.length; this.e = this.e ? this.e + (q - this.e) * 0.3 : q; }
    const k = Math.max(1, Math.round(ms / this.e)), t = k * this.e; if (k > 3) { this.d = 0; return ms; }
    this.d += ms - t; const c = Math.max(-0.06 * t, Math.min(0.06 * t, this.d * 0.12)); this.d -= c; return t + c;
  }
}
