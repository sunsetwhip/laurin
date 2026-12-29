// The sound of the game, on purpose only two things: the knock when the wheels touch down and very quiet rolling (roll.js for the scooter, loops for the bike). The music is off unless somebody switches it on.
// No wind, no clapping, no air around the tricks, no signals. sound.js makes them, one limiter at the end keeps it clean.
import { JOBS, make, music } from './sound.js';
import { ROLLS, wheels, rollGain, rollRate } from './roll.js';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), LOOPS = new Set(['concrete', 'wood', 'dirt']);
const MUSIC = 0.24, RIDE = 0.24, WHEELS = { rollc: 0.3, rollw: 0.31 };

export class Audio {
  constructor() { this.ctx = null; this.on = true; this._music = false; this.raw = []; this.B = {}; this.L = {}; this.takes = {}; this.vol = { all: 1, ride: 1, hits: 1, music: 1 }; }
  get music() { return this._music; }
  set music(v) { this._music = !!v; if (v && !this.song) { this.song = true; this.fetch('music'); } }
  /** makes the sounds beside the game, as soon as there is time for it */
  render() { if (this.asked) return; this.asked = true; this.fetch('hits'); }
  fetch(what) {
    const got = new Set(), take = (d) => { got.add(d.n + d.i); this.take(d); }, rest = () => new Promise((ok) => setTimeout(ok, 4));
    const here = async () => { if (what !== 'music') { for (const [n, i] of JOBS) { if (got.has(n + i) || n === 'music') continue; const r = make(n, i); take({ n, i, ...r }); await rest(); } return; } if (got.has('music0')) return; const g = music(); let s = g.next(); while (!s.done) { await rest(); s = g.next(); } take({ n: 'music', i: 0, ...s.value }); };
    try { const w = new Worker(new URL('./sound.js', import.meta.url), { type: 'module' }); w.onmessage = (e) => (e.data.done ? w.terminate() : take(e.data)); w.onerror = () => { w.terminate(); here(); }; w.postMessage(what); } catch { here(); }
  }
  init() {
    this.render(); if (this.ctx) { this.wake(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = this.ctx = new AC({ latencyHint: 'interactive' }), G = (v, to) => { const g = c.createGain(); g.gain.value = v; g.connect(to); return g; };
    this.build(c, G); for (const d of this.raw.splice(0)) this.take(d);
    // another tab, the phone in the pocket: silence. Some phones only start again with a touch
    document.addEventListener('visibilitychange', () => { if (document.hidden) c.suspend(); else this.wake(); }); addEventListener('pointerdown', () => this.wake(), { passive: true }); addEventListener('keydown', () => this.wake());
  }
  wake() { const c = this.ctx; if (c && c.state !== 'running' && c.state !== 'closed' && !document.hidden) c.resume().catch(() => {}); }
  /** the desk: ride, landings and music, a room behind the landings and the limiter at the end */
  build(c, G) {
    this.master = G(this.on ? 0.8 * this.vol.all : 0, c.destination);
    const lim = c.createDynamicsCompressor(); lim.threshold.value = -9; lim.knee.value = 6; lim.ratio.value = 14; lim.attack.value = 0.002; lim.release.value = 0.12; lim.connect(G(0.86, this.master)); // 0.56 would take back what the node adds by itself
    this.sum = G(1, lim); this.ride = G(RIDE * this.vol.ride, this.sum); this.hits = G(this.vol.hits, this.sum); this.band = G(0, this.sum);
    this.conv = c.createConvolver(); this.conv.normalize = false; this.conv.connect(G(1, this.sum)); this.send = G(0, this.conv); this.hits.connect(this.send);
  }
  take(d) {
    if (!this.ctx) { this.raw.push(d); return; }
    if (d.n === 'open' || d.n === 'hall') { const R = this.ctx.sampleRate, q = d.rate / R; if (q !== 1) d = { ...d, rate: R, ch: d.ch.map((x) => Float32Array.from({ length: Math.floor((x.length - 1) / q) }, (_, i) => { const u = i * q, j = Math.floor(u); return (x[j] + (x[j + 1] - x[j]) * (u - j)) * Math.sqrt(q); })) }; } // a room only takes the rate of the desk
    const b = this.ctx.createBuffer(d.ch.length, d.ch[0].length, d.rate); d.ch.forEach((x, k) => b.copyToChannel(x, k)); (this.B[d.n] ??= [])[d.i] = b;
    if (LOOPS.has(d.n)) { const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = b; s.loop = true; g.gain.value = 0; s.connect(g); g.connect(this.ride); s.start(0, Math.random() * b.duration); this.L[d.n] = { s, g }; }
    if (WHEELS[d.n]) this.L[d.n] = wheels(this.ctx, b, d.n, this.ride, Math.random() * b.duration);
    if (d.n === this.room) this.space(d.n, true);
  }
  space(k, again) { if (this.room === k && !again) return; this.room = k; const b = this.B[k]?.[0]; if (!b) return; this.conv.buffer = b; this.to(this.send.gain, k === 'hall' ? 0.3 : 0.1, 0.05); }
  /** moves a value there smoothly, and only if it changes at all */
  to(p, v, s) { if (p._to !== undefined && Math.abs(p._to - v) < 0.0015 * Math.max(1, Math.abs(v))) return; p._to = v; p.setTargetAtTime(v, this.ctx.currentTime, s); }
  loopTo(n, v, rate, s = 0.045) { const l = this.L[n]; if (!l) return; this.to(l.g.gain, v, s); if (v > 0.002) this.to(l.s.playbackRate, rate, 0.08); }
  /** the wheels touch down: harder the harder it was, never the same take twice in a row. kind: land, landwood, landdirt, landtyre */
  clack(v = 1, wood = false, kind = wood ? 'landwood' : 'land') {
    const c = this.ctx, l = this.B[kind]; if (!c || !l?.length || c.currentTime - (this.hitT ?? -1) < 0.1) return; this.hitT = c.currentTime;
    let i = Math.floor(Math.random() * l.length); if (l.length > 1 && i === this.takes[kind]) i = (i + 1) % l.length; if (!l[i]) return; this.takes[kind] = i;
    const s = c.createBufferSource(), g = c.createGain(); s.buffer = l[i]; s.playbackRate.value = (1.1 - 0.12 * clamp(v, 0, 1.2)) * (1 + (Math.random() - 0.5) * 0.05); g.gain.value = 0.16 + 0.55 * v; s.connect(g); g.connect(this.hits); s.start(c.currentTime);
  }
  setMuted(m) { this.on = !m; this.levels({}); }
  /** the sliders of the options, 0 to 1: all, ride, hits, music */
  levels(v) { const o = Object.assign(this.vol, v); if (!this.master) return; this.to(this.master.gain, this.on ? 0.8 * o.all : 0, 0.02); this.to(this.ride.gain, RIDE * o.ride, 0.02); this.to(this.hits.gain, o.hits, 0.02); }
  /** how hard the ground pushes back: 1 on the flat, up to 1.35 at the bottom of a transition */
  press(dt, pl) { const v = pl.vel, n = pl.n, l = (this.lastV ??= v.clone()); let a = 1; if (n && dt > 0 && pl.state === 'ground') a = clamp((((v.x - l.x) * n.x + (v.y - l.y) * n.y + (v.z - l.z) * n.z) / dt + 9.81 * n.y) / 9.81, 0.3, 3); l.copy(v); this.load = (this.load ?? 1) + (a - (this.load ?? 1)) * Math.min(1, dt * 9); return clamp(this.load, 0.6, 2.4) ** 0.34; }
  /** st: speed, state, surface, pl (the player), hall (indoors) */
  update(dt, st) {
    const c = this.ctx; if (!c) return; const pl = st.pl, bike = !!pl?.bike;
    if (st.hall !== undefined) this.space(st.hall ? 'hall' : 'open');
    // ---- wheels: a little louder and brighter with the speed, dull on wood, deep on earth
    const r = st.state === 'ground' && pl ? clamp(st.speed / (bike ? 13 : 7.2), 0, 1.25) : 0, v = r < 0.015 ? 0 : (0.1 + 0.9 * r) * clamp(r * 9, 0, 1), q = (0.74 + 0.42 * r) * (bike ? 0.82 : 1), on = st.surface || 'concrete';
    this.loopTo('concrete', bike && on === 'concrete' ? v * 0.37 : 0, q); this.loopTo('wood', bike && on === 'wood' ? v * 0.4 : 0, q); this.loopTo('dirt', on === 'dirt' ? v * 0.36 : 0, 0.8 + 0.32 * r);
    // the hard wheels of the scooter: the ground is played as fast as he rides over it, a little fuller where a curve presses him down
    const go = !bike && r > 0 ? st.speed : 0, load = pl ? this.press(dt, pl) : 1; for (const k in ROLLS) this.loopTo(ROLLS[k], on === k && go ? rollGain(go) * WHEELS[ROLLS[k]] * load : 0, rollRate(go), go ? 0.03 : 0.045);
    // ---- music: one loop, always in time, whatever the pictures do
    if (this.music && !this.tune && this.B.music) { const s = this.tune = c.createBufferSource(); s.buffer = this.B.music[0]; s.loop = true; s.connect(this.band); s.start(c.currentTime + 0.03); }
    this.to(this.band.gain, this.music ? MUSIC * this.vol.music : 0, 0.25);
  }
}
