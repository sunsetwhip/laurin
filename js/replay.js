// Replay: watch the best tricks again as a little film, ride along or fly around them freely, take pictures and save videos.
import * as THREE from 'three';
import * as P from './park.js';
import { strike, STATES } from './record.js';
import { Director, Reel, CAM } from './director.js';
import { compose } from './score.js';
import { film, canFilm } from './mp4.js';
import { clamp, lerp } from './noise.js';

const $ = (id) => document.getElementById(id), VIEW = globalThis.VIEW, KEEP = 5, SPEEDS = [[1, '1×'], [0.5, '½'], [0.25, '¼'], [0.1, '⅒']], MODES = [['film', 'Regie'], ['ride', 'Mitfahren'], ['free', 'Frei']];
const num = (v) => Math.round(v).toLocaleString('de-CH').replace(/’/g, "'"), mb = (n) => `${(n / 1048576).toFixed(n > 1e7 ? 0 : 1).replace('.', ',')} MB`, wait = (ms) => new Promise((r) => setTimeout(r, ms));

export class Replay {
  /** c: what the game lends out: renderer, scene, camera, rig, rec, audio, touch, show (points shown per point), and the functions post, gov, fx, world, picture(dt), fit, melt(s), closed, others(visible) */
  constructor(c) {
    Object.assign(this, { c, on: false, clips: [], last: null, list: [], pick: 0, mode: 'film', rate: 0.5, tall: false, play: true, tau: 0, t: 0, work: false, still: 0, at: { x: 0, y: 0, z: 0 } });
    this.dir = new Director(c.renderer, c.scene, c.touch); this.o = { p: new THREE.Vector3(), l: new THREE.Vector3(), fov: 50, roll: 0, aspect: 1.78 }; this.pos = new THREE.Vector3(); this.eye = { a: 0.8, h: 0.12, d: 3.4, x: 0, y: 0, z: 0, fov: 42, hole: 0.05, roll: 0 }; this.liftK = 0;
    this.dl = globalThis.claude?.use ? Promise.race([claude.use('downloads').catch(() => null), wait(20000).then(() => null)]) : undefined; this.dl?.then((d) => { this.dlNow = d; });
    this.wire();
  }
  // ---------------------------------------------------------------- clips
  /** a finished line of tricks; true when it is worth pointing out */
  add(clip) {
    if (!clip) return false; clip.id = this.id = (this.id || 0) + 1; this.last = clip; const top = this.clips[0]?.pts || 0; this.clips.push(clip); this.clips.sort((a, b) => b.pts - a.pts); this.clips.length = Math.min(this.clips.length, KEEP); return clip.pts >= 500 || clip.pts > top;
  }
  reset() { this.clips = []; this.last = null; this.dir.beams.root = null; }
  get any() { return this.clips.length > 0; }
  name(clip) { const m = clip.marks; if (!m.length) return 'Gerade eben'; const b = m.reduce((a, c) => (c.pts > a.pts ? c : a)); return m.length === 1 ? b.name : `${b.name} +${m.length - 1}`; }
  /** what: 'last', 'best', 'now' (the last seconds) or a list of clips to show one after the other */
  open(what = 'last', { free = false } = {}) {
    if (this.on) return false; const c = this.c, now = c.rec.recent(9), L = []; const each = (k) => { if (k && !L.some((q) => q.clip === k)) L.push({ clip: k, label: this.name(k), pts: k.pts }); };
    if (Array.isArray(what) && what.length > 1) L.push({ clips: what, label: 'Highlights', pts: 0 }); else if (Array.isArray(what)) each(what[0]); if (what === 'last') each(this.last); for (const k of this.clips) each(k); if (this.clips.length > 1 && !Array.isArray(what)) L.push({ clips: [...this.clips], label: 'Highlights', pts: 0 }); if (now) L.push({ clip: now, label: 'Gerade eben', pts: 0 });
    if (!L.length) return false; this.list = L; this.on = true; c.audio.init(); c.others(false); this.root = c.world().root; this.dir.beams.map(this.root);
    document.body.classList.add('replaying'); $('replay').classList.remove('hide'); this.play = true; $('rpPlay').classList.add('run'); if (c.touch) try { screen.orientation?.unlock?.(); } catch {} VIEW.turn(!VIEW.on); this.up = VIEW.h > VIEW.w; this.setTall(c.touch && this.up, true); this.choose(what === 'now' ? L.length - 1 : 0); if (free || what === 'now') { this.t = this.clip.dur; this.setMode('free'); this.setPlay(false); } else this.setMode('film'); this.poke(); return true;
  }
  close() {
    if (!this.on || this.work) return; this.hush(); this.on = false; document.body.classList.remove('replaying'); $('replay').classList.add('hide'); $('rpWork').classList.add('hide'); const c = this.c; c.post().setLens?.(0); c.fx().clear(); c.others(true); this.tall = false; VIEW.turn(false); c.fit(); c.closed();
  }
  choose(i) {
    this.pick = i; const q = this.list[i]; q.reel ??= q.clips ? this.dir.best(q.clips) : this.dir.line(q.clip); this.reel = q.reel; this.clip = q.clip || q.reel.shots[0].clip; this.tau = 0; this.t = 0; this.prev = null; this.c.fx().clear(); this.hush(); this.sound = null; this.ask = null; this.words(); this.lineUp(); this.chips(); if (this.play && this.mode === 'film') this.sing();
  }
  setMode(m) {
    if (m !== 'film' && this.mode === 'film' && this.reel) { const q = this.reel.at(this.tau); this.clip = q.shot.clip; this.t = q.t; } if (m === 'film' && this.mode !== 'film') { this.tau = 0; this.clip = this.list[this.pick].clip || this.clip; }
    this.mode = m; this.prev = null; $('replay').dataset.mode = m; this.hush(); if (m === 'free') this.grab(); if (m === 'film' && this.play) this.sing(); this.lineUp(); this.chips(); this.words();
  }
  setPlay(on) { this.play = on; $('rpPlay').classList.toggle('run', on); $('rpPlay').setAttribute('aria-label', on ? 'Pause' : 'Abspielen'); if (on && this.mode === 'film') this.sing(); else this.hush(); if (on && this.mode !== 'film' && this.t >= this.clip.dur - 0.02) this.t = 0; }
  setTall(on, quiet) { this.tall = on; $('replay').classList.toggle('tall', on); this.c.fit(); if (!quiet) this.chips(); }
  /** the phone was turned: held upright the picture fills it, just as the upright video will */
  turned() { const up = VIEW.h > VIEW.w; if (!this.on || this.work || up === this.up) return; this.up = up; if (!this.c.touch) return; this.tall = up; $('replay').classList.toggle('tall', up); this.chips(); }
  // ---------------------------------------------------------------- sound of the film
  async sing() {
    const c = this.c, reel = this.reel; if (!c.audio.ctx || !this.play || this.mode !== 'film') return; this.hush(); const n = (this.turn = (this.turn || 0) + 1);
    this.ask ??= compose(reel, { quiet: !c.music(), bike: c.bike() }).catch((e) => { console.warn('Ton', e); return null; }); const B = await this.ask; if (n !== this.turn || !B || !this.on || !this.play || this.mode !== 'film' || this.reel !== reel) return; this.sound = B;
    const s = c.audio.ctx.createBufferSource(), off = clamp(this.tau, 0, B.duration - 0.05); s.buffer = B; s.connect(c.audio.master); s.start(0, off); this.src = s; this.t0 = c.audio.ctx.currentTime - off;
  }
  hush() { this.turn = (this.turn || 0) + 1; try { this.src?.stop(); } catch {} this.src = null; }
  // ---------------------------------------------------------------- one picture
  /** puts everything where it belongs at film time tau, or at clip time t for the free cameras. Returns how much time has passed in the world */
  pose(clip, t, cam, k, tau) {
    const same = this.prev && this.prev.clip === clip && t >= this.prev.t && t - this.prev.t < 0.4, d = same ? t - this.prev.t : 0, v = clip.sample(t), rig = this.c.rig; strike(rig, v, d); this.pos.set(v[0], v[1], v[2]);
    if (same && d > 0) { const rec = this.c.rec, live = this.mode !== 'film' && !this.work && this.rate > 0.4; rec.off = true; for (const e of clip.ev) if (e.t > this.prev.t && e.t <= t && (e.o === this.c.fx() || live)) e.o[e.k](...e.a); rec.off = false; } else if (!same) { this.c.fx().clear(); this.warmUp(clip, t); }
    this.prev = { clip, t }; const o = this.o, c = this.c.camera; o.aspect = c.aspect; o.roll = 0; cam(clip, t, k, o, tau); c.position.copy(o.p); c.up.set(0, 1, 0); c.lookAt(o.l); if (o.roll) c.rotateZ(o.roll); if (Math.abs(c.fov - o.fov) > 1e-3) { c.fov = o.fov; c.updateProjectionMatrix(); } c.updateMatrixWorld();
    const hole = this.mode === 'free' ? this.eye.hole : 0.05; this.c.post().setLens?.(hole > 0.002 ? Math.max(0.3, o.p.distanceTo(o.l)) : 0, hole, this.c.touch ? 40 : 64); return d;
  }
  /** after a cut the dust of the last second is in the air already */
  warmUp(clip, t) { const fx = this.c.fx(), rec = this.c.rec; rec.off = true; let p = t - 1; for (const e of clip.ev) if (e.o === fx && e.t > t - 1 && e.t <= t) { fx.update(e.t - p); p = e.t; e.o[e.k](...e.a); } fx.update(t - p); rec.off = false; }
  eyeCam = (clip, t, k, o) => { const e = this.eye; clip.point(t, o.l); o.l.x += e.x; o.l.y += e.y; o.l.z += e.z; const c = Math.cos(e.h); o.p.set(o.l.x + Math.sin(e.a) * c * e.d, o.l.y + Math.sin(e.h) * e.d, o.l.z + Math.cos(e.a) * c * e.d); const g = P.heightAt(o.p.x, o.p.z) + 0.14; if (o.p.y < g) o.p.y = g; if (this.liftK > 0) o.p.y += this.lift(clip, t) * this.liftK * this.liftK * (3 - 2 * this.liftK); o.fov = e.fov; o.roll = e.roll; };
  /** how far the free camera has to rise so that no ramp or hill hides the rider: known at fixed times, and blended from there, so it swells and never jumps */
  lift(clip, t) {
    const e = this.eye, key = [clip.id, e.a, e.h, e.d, e.x, e.y, e.z].join(), D = 0.05, W = 0.7; if (key !== this.liftKey) { this.liftKey = key; this.lifts = new Map(); }
    let up = 0; for (let i = Math.max(0, Math.ceil((t - W) / D)); i * D < Math.min(t + W, clip.dur); i++) {
      let n = this.lifts.get(i); if (n === undefined) { const l = clip.point(i * D, this.liftP ||= new THREE.Vector3()), c = Math.cos(e.h) * e.d, x = l.x + e.x, y = l.y + e.y, z = l.z + e.z, dx = Math.sin(e.a) * c, dz = Math.cos(e.a) * c, h = Math.max(y + Math.sin(e.h) * e.d, P.heightAt(x + dx, z + dz) + 0.14); n = 0; for (let k = 2; k < 12; k++) { const s = k / 12; n = Math.max(n, y + (P.heightAt(x + dx * s, z + dz * s) + 0.12 - y) / s - h); } this.lifts.set(i, n = Math.min(n, 4)); }
      if (n > 0) { const q = 1 - ((i * D - t) / W) ** 2; up = Math.max(up, n * q * q); } }
    return up;
  }
  /** the free camera takes over exactly where the last one is */
  grab() { const o = this.o, c = this.c.camera, e = this.eye; this.clip.point(this.t, o.l); const dx = c.position.x - o.l.x, dy = c.position.y - o.l.y, dz = c.position.z - o.l.z, d = Math.hypot(dx, dy, dz); if (d > 0.5 && d < 40) { e.a = Math.atan2(dx, dz); e.h = Math.asin(clamp(dy / d, -0.99, 0.99)); e.d = clamp(d, 1, 24); e.fov = clamp(c.fov, 12, 90); } e.x = e.y = e.z = e.roll = 0; this.liftK = 0; this.dials(); }
  /** called for every picture while the replay is open; returns the time that passes in the world */
  frame(dt) {
    if (this.work) return -1; let d = 0;
    if ((this.still += dt) > 2.6 && this.play && !this.down) $('replay').classList.add('idle');
    if (this.mode === 'film') {
      if (this.play) { this.tau += dt; const a = this.c.audio.ctx; if (this.src && a?.state === 'running') { const q = a.currentTime - this.t0 - this.tau; this.tau += Math.abs(q) > 0.25 ? 0 : clamp(q * 0.08, -dt * 0.3, dt * 0.3); } } // the picture follows the music
      if (this.tau >= this.reel.dur) { this.tau = 0; this.prev = null; this.c.melt(0.35); this.sing(); } const q = this.reel.at(this.tau); if (this.shot !== q.shot) { this.shot = q.shot; this.prev = null; } d = this.pose(q.shot.clip, q.t, q.shot.cam, q.k, this.tau);
    } else { if (this.play) { this.t += dt * this.rate; this.liftK = Math.min(1, this.liftK + dt); } // rises gently once the picture moves
      if (this.t >= this.clip.dur) { this.t = 0; this.prev = null; } d = this.pose(this.clip, this.t, this.mode === 'free' ? this.eyeCam : (this.rider ??= CAM.track({ a: 2.5, r: 2.9, h: 0.95, f: 0.5 })), 0, this.t); }
    const s = this.mode === 'film' ? this.tau / this.reel.dur : this.t / this.clip.dur; $('rpAt').style.transform = `scaleX(${s.toFixed(4)})`; $('rpDot').style.left = `${(s * 100).toFixed(2)}%`; return d;
  }
  seek(k) { k = clamp(k, 0, 1); if (this.mode === 'film') { this.tau = k * this.reel.dur; if (this.play) this.sing(); } else this.t = k * this.clip.dur; this.prev = null; }
  // ---------------------------------------------------------------- picture and video files
  /** everything between is drawn at exactly w x h, then the screen is back as it was */
  sized(w, h, fine) { const c = this.c, r = c.renderer, g = c.gov(); this.govOn = g.on; g.on = false; r.setPixelRatio(1); r.setSize(w, h, false); const s = r.domElement.style, k = Math.min(VIEW.w / w, VIEW.h / h); s.width = `${Math.round(w * k)}px`; s.height = `${Math.round(h * k)}px`; s.left = `${Math.round((VIEW.w - w * k) / 2)}px`; s.top = `${Math.round((VIEW.h - h * k) / 2)}px`; c.camera.aspect = w / h; c.camera.updateProjectionMatrix(); c.post().scale = 0; c.post().setScale(fine); c.post().setAO(true); }
  back() { const c = this.c, g = c.gov(); c.fit(true); g.on = this.govOn; g.set(g.i); }
  async photo() {
    if (this.work) return; const c = this.c, big = !c.touch && c.renderer.capabilities.maxTextureSize >= 8192, [a, b] = big ? [3840, 2160] : [2560, 1440], [w, h] = this.tall ? [b, a] : [a, b]; this.setPlay(false); this.work = true; let blob = null;
    try { this.sized(w, h, 1); const p = this.prev; for (let i = 0; i < 2; i++) { this.prev = p; this.again(); c.picture(0); } blob = await new Promise((r) => c.renderer.domElement.toBlob(r, 'image/jpeg', 0.95)); } catch (e) { console.warn('Foto', e); } finally { this.back(); this.work = false; this.again(); }
    if (blob) this.offer(blob, `sunset-whip-${this.stamp()}.jpg`, `Foto ${w} × ${h}`); else this.note('Das Foto ging nicht.');
  }
  again() { if (this.mode === 'film') { const q = this.reel.at(this.tau); this.pose(q.shot.clip, q.t, q.shot.cam, q.k, this.tau); } else this.pose(this.clip, this.t, this.mode === 'free' ? this.eyeCam : this.rider, 0, this.t); }
  stamp() { const d = new Date(), q = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}${q(d.getMonth() + 1)}${q(d.getDate())}-${q(d.getHours())}${q(d.getMinutes())}${q(d.getSeconds())}`; }
  async video(four = false) {
    if (this.work) return; const c = this.c, k = four ? 2 : 1, [w, h] = this.tall ? [1080 * k, 1920 * k] : [1920 * k, 1080 * k], fps = c.touch ? 30 : 60, mode = this.mode; this.setPlay(false); this.work = true; this.stopped = false; this.sheet('Video wird gebaut', 'Bleib so lange in diesem Fenster.', true); await wait(60);
    const reel = mode === 'film' ? this.reel : new Reel([{ clip: this.clip, a: 0, b: this.clip.dur, cam: mode === 'free' ? this.eyeCam : this.rider, rate: [[0, this.rate], [this.clip.dur, this.rate]] }]), n = Math.round(reel.dur * fps); const lift = this.liftK; this.liftK = 1; let blob = null, bad = null; const t0 = performance.now();
    try {
      const sound = await compose(reel, { quiet: !c.music(), bike: c.bike() }).catch(() => null); this.sized(w, h, c.touch || four ? 1 : 1.35); this.prev = null; let shot = null;
      blob = await film({ canvas: c.renderer.domElement, w, h, fps, frames: n, sound, bits: w * h * fps * (four ? 0.075 : 0.14), stop: () => this.stopped,
        draw: (i) => { const tau = i / fps, q = reel.at(tau); if (q.shot !== shot) { shot = q.shot; this.prev = null; } c.picture(this.pose(q.shot.clip, q.t, q.shot.cam, q.k, tau) || (i ? 0 : 0.001)); },
        step: (s) => { $('rpFill').style.transform = `scaleX(${s})`; const el = (performance.now() - t0) / 1000; $('rpPct').textContent = `${Math.round(s * 100)} %${s > 0.08 && s < 1 ? ` · noch etwa ${Math.max(1, Math.round(el / s - el))} s` : ''}`; } });
    } catch (e) { bad = e; console.warn('Video', e); } finally { this.back(); this.work = false; this.prev = null; this.liftK = lift; this.again(); }
    if (blob) this.offer(blob, `sunset-whip-${this.stamp()}.mp4`, `Video ${w} × ${h} · ${Math.round(reel.dur)} s · ${mb(blob.size)}`); else { $('rpWork').classList.add('hide'); if (bad) this.note(four ? '4K ging nicht. Nimm das normale Video.' : 'Dein Browser kann hier kein Video schreiben. Nimm Chrome, Edge oder Safari.'); this.setPlay(true); }
  }
  // ---------------------------------------------------------------- handing the file over
  sheet(title, text, busy) { const w = $('rpWork'); w.classList.remove('hide'); w.classList.toggle('busy', !!busy); w.querySelector('b').textContent = title; w.querySelector('p').textContent = text; $('rpFill').style.transform = 'scaleX(0)'; $('rpPct').textContent = ''; }
  offer(blob, name, text) {
    this.sheet(/mp4$/.test(name) ? 'Video fertig' : 'Foto fertig', text, false); this.file = { blob, name }; const box = $('rpView'); if (box.src) URL.revokeObjectURL(box.src); box.src = ''; const isV = /mp4$/.test(name), url = URL.createObjectURL(blob); $('rpView').classList.toggle('hide', isV); $('rpFilm').classList.toggle('hide', !isV); (isV ? $('rpFilm') : box).src = url; if (isV) $('rpFilm').play?.().catch(() => {});
    const f = typeof File !== 'undefined' && !this.dl && this.c.touch ? new File([blob], name, { type: blob.type }) : null; this.share = f && navigator.canShare?.({ files: [f] }) ? f : null; $('rpKeep').textContent = this.share ? 'Teilen' : 'Speichern'; $('rpKeep').classList.toggle('hide', this.dl !== undefined && this.dlNow === null); if (this.dl !== undefined && this.dlNow === null) $('rpWork').querySelector('p').textContent = `${text}. Speichern geht in dieser Ansicht nicht.`;
  }
  async keep() {
    const f = this.file; if (!f) return; const p = $('rpWork').querySelector('p');
    try {
      if (this.dl !== undefined) { const d = this.dlNow ?? await this.dl; if (!d) throw { code: 'unavailable' }; await d.save({ filename: f.name, data: f.blob }); p.textContent = 'Gespeichert.'; return; }
      if (this.share) { await navigator.share({ files: [this.share] }); return; } const a = document.createElement('a'); a.href = URL.createObjectURL(f.blob); a.download = f.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 30000); p.textContent = 'Gespeichert, schau bei den Downloads.';
    } catch (e) { if (e?.code === 'declined' || e?.name === 'AbortError') return; p.textContent = e?.code === 'rate_limited' ? 'Kurz warten, dann nochmal tippen.' : 'Speichern geht in dieser Ansicht nicht.'; console.warn('Speichern', e); }
  }
  shut() { $('rpWork').classList.add('hide'); $('rpFilm').pause?.(); this.file = null; this.setPlay(this.mode === 'film'); }
  note(t) { const n = $('rpNote'); n.textContent = t; n.classList.add('on'); clearTimeout(this.nt); this.nt = setTimeout(() => n.classList.remove('on'), 3800); }
  // ---------------------------------------------------------------- controls
  poke() { this.still = 0; $('replay').classList.remove('idle'); }
  words() { const q = this.list[this.pick], c = q.clip; $('rpName').textContent = q.label; $('rpSub').textContent = c?.marks.length ? [c.marks.length > 1 ? c.marks.map((m) => m.name).join(' + ') : '', c.pts ? `${num(c.pts * this.c.show)} Punkte` : ''].filter(Boolean).join(' · ') : q.clips ? `Deine ${q.clips.length} besten Tricks` : 'Die letzten Sekunden'; }
  lineUp() { // the time line shows the cuts of the film, or the tricks in the clip
    const l = $('rpCuts'); l.innerHTML = ''; const put = (a, b, c) => { const i = document.createElement('i'); i.style.left = `${a * 100}%`; i.style.width = `${(b - a) * 100}%`; i.className = c; l.appendChild(i); };
    if (this.mode === 'film') for (const s of this.reel.shots) put(s.from / this.reel.dur, (s.from + s.len) / this.reel.dur, 'cut'); else { put(0, 1, 'cut'); for (const m of this.clip.marks) put(m.t0 / this.clip.dur, m.t1 / this.clip.dur, 'mk'); }
  }
  chips() {
    const row = (id, l, on, f) => { const e = $(id); e.innerHTML = ''; for (const [v, t] of l) { const b = document.createElement('button'); b.textContent = t; b.className = v === on ? 'on' : ''; b.onclick = () => { this.poke(); f(v); }; e.appendChild(b); } };
    row('rpClips', this.list.map((q, i) => [i, q.pts ? `${q.label} · ${num(q.pts * this.c.show)}` : q.label]), this.pick, (i) => { this.setPlay(true); this.choose(i); if (this.mode !== 'film') this.lineUp(); }); $('rpClips').querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'center' });
    row('rpCam', MODES, this.mode, (m) => this.setMode(m)); row('rpSpeed', SPEEDS, this.rate, (v) => { this.rate = v; if (!this.play) this.setPlay(true); this.chips(); }); row('rpShape', [[false, 'Quer'], [true, 'Hoch']], this.tall, (v) => this.setTall(v)); $('rpSpeed').classList.toggle('hide', this.mode === 'film'); $('rpDials').classList.toggle('hide', this.mode !== 'free');
  }
  dials() { const e = this.eye; $('rpZoom').value = 100 - e.fov; $('rpHole').value = Math.sqrt(e.hole / 0.16) * 100; $('rpRoll').value = e.roll * 180 / Math.PI; }
  key(e) {
    const k = e.code; if (this.work) { if (k === 'Escape') this.stopped = true; e.preventDefault(); return; } this.poke(); if (!$('rpWork').classList.contains('hide')) { if (k === 'Escape') this.shut(); return; }
    if (k === 'Escape' || (e.key || '').toLowerCase() === 'z') { if (!e.repeat) this.close(); } else if (k === 'Space') { if (!e.repeat) this.setPlay(!this.play); } else if (k === 'ArrowLeft' || k === 'ArrowRight') { const s = (k === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 1 / 60 : 0.15), D = this.mode === 'film' ? this.reel.dur : this.clip.dur; if (this.play) this.setPlay(false); this.seek(((this.mode === 'film' ? this.tau : this.t) + s) / D); } else if (/^Digit[123]$/.test(k)) this.setMode(MODES[+k[5] - 1][0]); else return; e.preventDefault();
  }
  wire() {
    $('rpClose').onclick = () => this.close(); $('rpPlay').onclick = () => { this.poke(); this.setPlay(!this.play); }; $('rpPhoto').onclick = () => this.photo(); $('rpVideo').onclick = () => this.video(); $('rpFour').onclick = () => this.video(true); $('rpKeep').onclick = () => this.keep(); $('rpDone').onclick = () => { if (this.work) this.stopped = true; else this.shut(); };
    if (!canFilm()) { $('rpVideo').classList.add('hide'); $('rpFour').classList.add('hide'); } if (this.c.touch) $('rpFour').classList.add('hide');
    const line = $('rpLine'), go = (e) => { const r = VIEW.box(line); this.poke(); this.seek((VIEW.at(e)[0] - r.left) / r.width); }; line.addEventListener('pointerdown', (e) => { this.was = this.play; this.setPlay(false); this.drag = true; try { line.setPointerCapture(e.pointerId); } catch {} go(e); }); line.addEventListener('pointermove', (e) => { if (this.drag) go(e); }); const end = () => { if (this.drag) { this.drag = false; if (this.was) this.setPlay(true); } }; line.addEventListener('pointerup', end); line.addEventListener('pointercancel', end);
    for (const [id, f] of [['rpZoom', (v) => { this.eye.fov = 100 - v; }], ['rpHole', (v) => { this.eye.hole = (v / 100) ** 2 * 0.16; }], ['rpRoll', (v) => { this.eye.roll = v * Math.PI / 180; }]]) $(id).addEventListener('input', (e) => { this.poke(); f(+e.target.value); });
    // drag: around the rider · two fingers or right button: sideways · wheel or pinch: closer
    const pad = $('rpPad'), T = new Map(); const mid = () => { const l = [...T.values()]; return { x: l.reduce((s, q) => s + q.x, 0) / l.length, y: l.reduce((s, q) => s + q.y, 0) / l.length, d: l.length > 1 ? Math.hypot(l[0].x - l[1].x, l[0].y - l[1].y) : 0 }; };
    const pan = (dx, dy) => { const e = this.eye, k = e.d * Math.tan(e.fov * Math.PI / 360) * 2 / VIEW.h; e.x -= Math.cos(e.a) * dx * k; e.z += Math.sin(e.a) * dx * k; e.y = clamp(e.y + dy * k, -1.5, 4); };
    pad.addEventListener('contextmenu', (e) => e.preventDefault()); pad.addEventListener('pointerdown', (e) => { const [x, y] = VIEW.at(e); T.set(e.pointerId, { x, y }); this.down = true; this.moved = 0; this.m = mid(); this.tapUI = $('replay').classList.contains('idle'); this.poke(); try { pad.setPointerCapture(e.pointerId); } catch {} });
    pad.addEventListener('pointermove', (e) => { this.poke(); const q = T.get(e.pointerId); if (!q || this.work) return; [q.x, q.y] = VIEW.at(e); const n = mid(), dx = n.x - this.m.x, dy = n.y - this.m.y; this.moved += Math.abs(dx) + Math.abs(dy) + Math.abs(n.d - this.m.d); if (this.moved > 5) { if (this.mode !== 'free') this.setMode('free'); const E = this.eye; if (T.size > 1) { if (this.m.d && n.d) E.d = clamp(E.d * this.m.d / n.d, 0.9, 24); pan(dx, dy); } else if (e.buttons & 2 || e.shiftKey) pan(dx, dy); else { E.a -= dx * 0.0062; E.h = clamp(E.h + dy * 0.005, -0.75, 1.5); } } this.m = n; });
    const up = (e) => { if (!T.delete(e.pointerId)) return; this.down = T.size > 0; if (T.size) this.m = mid(); else if (this.moved < 5 && !this.tapUI && !this.work) this.setPlay(!this.play); }; pad.addEventListener('pointerup', up); pad.addEventListener('pointercancel', up);
    pad.addEventListener('wheel', (e) => { e.preventDefault(); this.poke(); if (this.mode !== 'free') this.setMode('free'); this.eye.d = clamp(this.eye.d * Math.exp(e.deltaY * 0.0011), 0.9, 24); }, { passive: false }); $('replay').addEventListener('pointermove', () => this.poke());
  }
}
