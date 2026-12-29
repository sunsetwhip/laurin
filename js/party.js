// Riding with friends: who is in the room, where everybody is right now, and the match of 90 seconds.
// Everything that comes from the others is checked here first: names are text only, clothes and maps must exist, numbers must be numbers.
import * as THREE from 'three';
import * as P from './park.js';
import { clamp } from './noise.js';
import { Rig } from './rig.js';
import { getDetail, setDetail } from './body.js';
import { lookFrom, DEFAULT_EQUIP } from './shop.js';
import { Clip, N, X, QUATS, TURN, hold, strike, pack, unpack } from './record.js';
import { connect, cleanCode, newCode, inClaude } from './net.js';
import { Referee, covers, isTrick, readParts, readState } from './whip.js';
import { bests, note, drop } from './board.js';

const RATE = 1 / 15, LAG = 0.16, KEEP = 14, TIME = 90;
export const clean = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, '').trim().slice(0, 14) || 'Jemand';
const num = (v, a, b) => (Number.isFinite(v) ? clamp(v, a, b) : 0);

export function tagSprite(name, col = '#8fe9dd') {
  const c = document.createElement('canvas'); c.width = 320; c.height = 64; const g = c.getContext('2d'); g.font = '800 30px Barlow Condensed, Arial Narrow, sans-serif'; const t = name.toUpperCase(), w = Math.min(300, g.measureText(t).width + 44);
  g.fillStyle = 'rgba(20,10,22,0.7)'; g.beginPath(); g.roundRect(160 - w / 2, 8, w, 48, 24); g.fill(); g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 160, 33, 280);
  const x = new THREE.CanvasTexture(c); x.colorSpace = THREE.SRGBColorSpace; const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: x, depthTest: false, transparent: true })); s.scale.set(1.5, 0.3, 1); s.position.set(0, 2.15, 0); s.renderOrder = 5; return s;
}

/** a friend on the screen: the poses that arrive are played back a moment later, smoothly */
export class Ghost {
  constructor(scene) { this.scene = scene; this.T = []; this.D = new Float32Array(KEEP * N); this.v = new Float32Array(N); this.n = 0; this.off = null; this.play = 0; this.quiet = 0; this.rig = null; this.sig = ''; }
  dress(name, equip, skin, mode, warm) {
    const e = {}; for (const k of Object.keys(DEFAULT_EQUIP)) if (typeof equip?.[k] === 'string') e[k] = equip[k]; const sig = JSON.stringify([name, e, skin, mode]); if (sig === this.sig) return; this.sig = sig;
    if (!this.rig) { this.rig = new Rig(); this.rig.fine = false; this.scene.add(this.rig.root); } const d = getDetail(); setDetail(Math.max(d, 1.9)); this.rig.build(lookFrom(e, skin, mode)); setDetail(d);
    if (this.tag) { this.tag.removeFromParent(); this.tag.material.map.dispose(); this.tag.material.dispose(); } this.rig.root.add(this.tag = tagSprite(name)); this.rig.root.visible = false; this.ready = false; warm(this.rig.root).then(() => { this.ready = true; });
  }
  reset() { this.n = 0; this.T.length = 0; this.off = null; }
  push(t, v, now) {
    let n = this.n; if (n && t <= this.T[n - 1]) { if (t < this.T[n - 1] - 5) this.reset(); else return; } const o = now - t; this.off = this.off === null ? o : Math.min(this.off + 0.0015, o < this.off ? o : this.off + (o - this.off) * 0.03);
    n = this.n; const D = this.D; if (n) { const L = (n - 1) * N, gap = t - this.T[n - 1], far = Math.hypot(v[0] - D[L], v[1] - D[L + 1], v[2] - D[L + 2]); if (gap > 1 || far > 1.8 + Math.hypot(v[X.vel], v[X.vel + 1], v[X.vel + 2]) * gap * 1.7) { this.n = n = 0; this.T.length = 0; this.play = t; } } // put back or another place: no gliding there
    if (n === KEEP) { D.copyWithin(0, N); this.T.shift(); n--; } if (n) { const L = (n - 1) * N; for (const q of QUATS) if (v[q] * D[L + q] + v[q + 1] * D[L + q + 1] + v[q + 2] * D[L + q + 2] + v[q + 3] * D[L + q + 3] < 0) for (let k = 0; k < 4; k++) v[q + k] = -v[q + k]; }
    D.set(v, n * N); this.T[n] = t; this.n = n + 1; this.quiet = 0;
  }
  render(dt, now, show) {
    const r = this.rig; if (!r) return; this.quiet += dt; const on = show && this.ready && this.n > 1 && this.quiet < 4; r.root.visible = on; if (!on) return;
    const want = now - this.off - LAG; this.play += dt; const err = want - this.play; if (Math.abs(err) > 0.6) this.play = want; else this.play += err * Math.min(1, dt * 3);
    const T = this.T, n = this.n, D = this.D, v = this.v, t = clamp(this.play, T[0], T[n - 1]); let i = 0; while (i < n - 2 && T[i + 1] <= t) i++; const u = clamp((t - T[i]) / (T[i + 1] - T[i]), 0, 1), me = { T, n }, f = Clip.prototype.curve; for (let c = 0; c < N; c++) v[c] = f.call(me, D, N, c, i, u);
    const a = D[i * N + X.wheel]; let b = D[(i + 1) * N + X.wheel]; if (b - a > TURN / 2) b -= TURN; else if (a - b > TURN / 2) b += TURN; v[X.wheel] = a + (b - a) * u; strike(r, v, dt);
  }
  /** in the lobby he stands beside me, v: his pose there */
  stand(v, dt) { const r = this.rig; if (!r) return; r.root.visible = !!v && this.ready; if (r.root.visible) strike(r, v, dt); }
  free() { if (this.rig) { this.scene.remove(this.rig.root); this.rig.free(); if (this.tag) { this.tag.material.map.dispose(); this.tag.material.dispose(); } } this.rig = null; }
}

/** h: what the game lends out, see main.js */
export class Party {
  constructor(h) { this.h = h; this.net = null; this.room = null; this.people = []; this.ghosts = new Map(); this.match = null; this.seq = 0; this.t = 0; this.last = 0; this.err = ''; this.busy = false; this.onchange = () => {}; }
  get save() { return this.h.save; }
  get name() { return clean(this.save.nick || ''); }
  get others() { return this.room ? [...this.room.others.entries()] : []; }
  get together() { return !!this.room && this.room.others.size > 0; }
  get host() { return !!this.room?.host; }
  /** somebody else decides about the map */
  get guest() { return this.together && !this.room.host; }
  /** nobody rolls before the start */
  get hold() { return !!this.match && this.match.c > 0; }

  start() { return (this.starting ||= this.net ? Promise.resolve() : this.begins()).finally(() => { this.starting = null; }); }
  async begins() {
    this.busy = true; this.err = ''; this.onchange(); const S = this.save; if (!/^[A-Z0-9]{5}$/.test(S.code || '')) S.code = newCode();
    if (!S.nick) S.nick = `Fahrer ${10 + Math.floor(Math.random() * 90)}`; S.party = true; this.h.persist();
    try { const o = { code: S.code, name: this.name, onpeople: (l) => { this.people = l.map((p) => ({ code: cleanCode(p.code), name: p.name === undefined ? undefined : clean(p.name), on: !!p.on })); for (const p of this.people) { const f = this.friend(p.code); if (f && p.on && p.name) f.n = p.name; } this.onchange(); }, oninvite: (v) => this.invited(v), best: () => bests(S.runs), onbest: (c, n, q) => this.hear(cleanCode(c), n, q) };
      this.net = await connect(o); this.code = o.code; await this.open(); this.look(); } catch (e) { console.warn('net', e?.message || e); this.err = inClaude() ? 'Hier geht das Verbinden nur, wenn du mit deinem Claude-Konto angemeldet und zu dieser Seite eingeladen bist.' : 'Keine Verbindung. Prüf dein Internet. Manche Schulnetze sperren direkte Verbindungen, dann hilft ein Hotspot.'; }
    this.busy = false; this.onchange();
  }
  /** somebody has told his best runs */
  hear(c, n, q) { if (note(this.save, c, clean(n), q)) { this.h.persist(); this.onchange(); } }
  /** my own best run has changed */
  record() { this.tell(); this.net?.tell(); }
  /** my own room: whoever knows my code can come in */
  async open() { this.take(await this.net.room(this.code, true)); }
  async join(code) {
    code = cleanCode(code); this.err = ''; if (code.length !== 5) { this.err = 'Ein Code hat fünf Zeichen.'; this.onchange(); return false; } if (!this.net) await this.start(); if (!this.net) return false; if (code === this.code) { this.err = 'Das ist dein eigener Code. Gib ihn deinem Freund.'; this.onchange(); return false; }
    this.busy = true; this.onchange(); const old = this.room; let ok = false; try { this.drop(); const r = await this.net.room(code, false); this.take(r); ok = true; } catch { this.err = 'Unter diesem Code ist gerade niemand da. Dein Freund muss „Mit Freunden“ offen haben.'; if (old) await this.open().catch(() => {}); }
    this.busy = false; this.onchange(); return ok;
  }
  async leave() { const was = this.together; this.drop(); this.onchange(); if (this.net) await this.open().catch(() => {}); if (was) this.h.toast('Raum verlassen', '', ''); this.onchange(); }
  drop() { const r = this.room; this.room = null; if (r) { r.onclosed = r.onleft = r.onstate = () => {}; r.leave(); } for (const [, g] of this.ghosts) g.free(); this.ghosts.clear(); this.match = null; this.h.bar(null); }
  take(r) {
    this.room = r; r.set({ c: this.code, h: r.host ? 1 : null, ...this.self() }); for (const [id, s] of r.others) this.state(id, s, s);
    r.onstate = (id, s, p) => this.state(id, s, p); r.onleft = (id) => { const g = this.ghosts.get(id), s = this.names?.get(id); this.match?.ref?.leave(id); g?.free(); this.ghosts.delete(id); this.names?.delete(id); if (s) this.h.toast(`${s} ist weg`, '', ''); this.heir(); this.onchange(); };
    r.onclosed = (why) => { this.drop(); this.h.toast(why || 'Verbindung weg', 'Dein eigener Raum ist wieder offen', 'lost'); this.open().catch(() => {}); this.onchange(); }; this.onchange();
  }
  /** the one who opened the room is gone (only inside claude.ai the room lives on): somebody has to lead */
  heir() { const r = this.room; if (!r || r.host || !r.id || [...r.others.values()].some((s) => s.h)) return; if ([...r.others.keys()].every((k) => k > r.id)) { r.host = true; r.set({ h: 1, ...this.self() }); if (this.match?.k) this.stop(); } } // the referee is gone with him
  self() { const S = this.save, w = this.h.where(); return { n: this.name, l: S.mode === 'bike' ? { ...S.equip, ...S.equipB } : S.equip, k: S.skin | 0, m: w.map, d: w.tod, b: w.park || null, r: w.ready ? 1 : 0, y: w.rides ? 1 : 0, q: bests(S.runs) }; }
  rename(n) { this.save.nick = clean(n); this.h.persist(); this.net?.rename(this.name); this.room?.set({ n: this.name }); this.onchange(); }
  /** something about me has changed: clothes, map, ready or not */
  tell() { this.room?.set(this.self()); }
  friend(c) { return (this.save.friends ||= []).find((f) => f.c === c); }
  know(c, n) { if (!/^[A-Z0-9]{5}$/.test(c) || c === this.code) return null; let f = this.friend(c); if (!f) { f = { c, n, w: 0, l: 0 }; this.save.friends.unshift(f); this.save.friends.length = Math.min(30, this.save.friends.length); this.h.persist(); } else if (n && f.n !== n) { f.n = n; this.h.persist(); } return f; }
  forget(c) { this.save.friends = (this.save.friends || []).filter((f) => f.c !== c); drop(this.save, c); this.h.persist(); this.onchange(); }
  look() { if (this.net?.friends) this.net.look((this.save.friends || []).slice(0, 12).map((f) => f.c)); }
  async invite(code) { if (!this.net) return; try { if (!this.room.host) await this.leave(); await this.net.invite(code, this.code); this.h.toast('Einladung ist raus', this.friend(code)?.n || '', ''); } catch { this.err = 'Gerade nicht erreichbar.'; this.onchange(); } }
  invited({ code, name }) { if (this.match || cleanCode(code).length !== 5 || (this.room && !this.room.host && this.room.code === code)) return; this.h.ask(clean(name), () => this.join(code)); }

  /** a friend rides close by: his shadow has to be drawn anew all the time */
  near(r) { for (const [, g] of this.ghosts) if (g.rig?.root.visible && g.rig.root.position.distanceTo(this.h.pl.pos) < r) return true; return false; }

  // ---- what arrives
  state(id, s, p) {
    const first = !this.names?.has(id), name = clean(s.n); (this.names ||= new Map()).set(id, name); if (first) { this.h.toast(`${name} ist da`, this.host ? 'Du wählst die Map und startest das Duell' : 'Dein Freund wählt die Map', 'bank'); this.know(cleanCode(s.c), name); this.onchange(); }
    if (p.n !== undefined || p.l || p.k !== undefined || p.m || p.r !== undefined || first) { let g = this.ghosts.get(id); if (!g) this.ghosts.set(id, g = new Ghost(this.h.scene)); const m = P.MAPS.find((q) => q.id === s.m); g.map = m?.id || ''; g.park = typeof s.b === 'string' ? s.b : ''; if (first || p.n !== undefined || p.l || p.k !== undefined) try { g.dress(name, s.l, Math.abs(num(s.k, 0, 50)) | 0, m?.bike ? 'bike' : 'scooter', this.h.warm); } catch (e) { console.warn(e); } if (p.m || p.d) g.reset(); this.onchange(); }
    if (typeof p.p === 'string') { const v = unpack(p.p), t = num(s.t, 0, 1e9); if (v) this.ghosts.get(id)?.push(t, v, performance.now() / 1000); }
    if (p.q || (first && s.q)) this.hear(cleanCode(s.c), name, s.q);
    { const M = this.match; if (M?.k) { if (!this.host && s.h && p.w) { M.s = readState(p.w) || M.s; M.quiet = 0; if (M.s?.o != null) M.over = true; } if (M.ref && Array.isArray(p.u) && p.u[0] === M.i && p.u[1] === M.ref.r && p.u[2] === M.ref.ph) { const q = readParts(p.u.slice(3)); if (q) M.ref.landed(id, q); } } }
    if (!this.host && s.h) { if (p.g === null && this.match && !this.match.over) this.stop(); if (p.m || p.d || p.b !== undefined) this.follow(s); if (s.g && typeof s.g === 'object') this.clock(s.g); else if (p.y === 1) this.h.off(name); }
  }
  /** the leader has gone to another map */
  follow(s) { const m = P.MAPS.find((q) => q.id === s.m); if (m) this.h.follow(m.id, s.d === 'sunset' ? 'sunset' : 'day', typeof s.b === 'string' ? s.b.slice(0, 2000) : ''); }
  lead() { return this.others.find(([, s]) => s.h)?.[1]; }

  // ---- the match
  get waiting() { const w = this.h.where(); return this.others.filter(([, s]) => !s.r || s.m !== w.map || (s.b || '') !== (w.park || '')).map(([, s]) => clean(s.n)); }
  /** kind 0: 90 seconds for points, 1: the trick duel */
  begin(kind = 0) {
    if (!this.host || !this.together || (this.match && !this.match.over)) return; const w = this.waiting; if (w.length) { this.h.toast('Noch einen Moment', `${w.join(', ')} lädt noch`, ''); return; }
    this.seq = Math.max(this.seq, Date.now() % 1e8) + 1; this.go({ i: this.seq, c: 3.6, t: TIME, k: kind });
  }
  clock(g) { const i = num(g.i, 0, 1e12), c = num(g.c, -1, 10), t = num(g.t, -5, 600), M = this.match; if (!M || M.i !== i) { if (c > 0.4 && i && i !== this.gone) this.go({ i, c, t, k: g.k ? 1 : 0 }); return; } if (M.over) return; M.quiet = 0; if (M.k && c <= 0) { if (M.c > 0) M.c = 0; M.t = Math.abs(t - M.t) > 0.6 ? t : M.t + (t - M.t) * 0.15; return; } if (c > 0) M.c += (c - M.c) * 0.2; else { if (M.c > 0.3) M.c = 0.01; M.t += (t - M.t) * 0.15; } }
  go(M) { this.match = M; this.gone = M.i; const ids = [this.room.id || '', ...this.others.map(([k]) => k)].sort(), k = ids.indexOf(this.room.id || ''); if (M.k && this.host) { const a = M.i % ids.length; M.ref = new Referee([...ids.slice(a), ...ids.slice(0, a)]); } M.s = null; this.room.set({ e: null, s: 0, u: null, w: null, g: this.host ? { i: M.i, c: M.c, t: M.t, k: M.k } : null }); this.h.begin(k - (ids.length - 1) / 2); }
  /** trick duel: I have landed something */
  landed(q) {
    const M = this.match, me = this.room?.id || ''; if (!M?.k || M.c > 0 || !isTrick(q)) return; if (M.ref) { M.ref.landed(me, q); return; } const s = M.s, k = s && s.r * 3 + s.f; if (!s || M.sent === k) return;
    if ((s.f === 0 && s.w === me) || (s.f === 1 && s.q && !s.ok.includes(me) && covers(q, s.q))) { M.sent = k; this.room.set({ u: [M.i, s.r, s.f, ...q] }); }
  }
  whip(dt, M) {
    const me = this.room.id || ''; if (M.ref) { M.ref.tick(dt, (id) => (id === me ? this.h.pl.state === 'air' : !!this.room.others.get(id)?.a)); M.t = Math.max(0, M.ref.t); const s = M.ref.state, j = JSON.stringify(s); if (j !== M.j) { M.j = j; M.s = s; this.room.set({ w: s }); } }
    else { M.t = Math.max(0, M.t - dt); if ((M.quiet = (M.quiet || 0) + dt) > 8 && !M.over) { this.stop(); return; } } const s = M.s; if (!s) return;
    if (s.o === null) { this.h.whip(s, me, (i) => (i === me ? 'Du' : this.names?.get(i) || 'Jemand'), M.t); return; }
    const win = s.o === me, tie = s.o === '', l = s.n.map(([i, n]) => ({ me: i === me, name: i === me ? this.name : this.names?.get(i) || 'Jemand', code: cleanCode(this.room.others.get(i)?.c), n })).sort((a, b) => a.n - b.n); if (!l.some((r) => r.me)) l.push({ me: true, name: this.name, n: 4 });
    this.match = null; if (this.host) this.room.set({ g: null }); this.h.bar(null); if (l.length === 2 && !tie) { const f = this.friend(l.find((r) => !r.me).code); if (f) f[win ? 'w' : 'l']++; } this.h.result({ list: l, win, tie, word: true }); this.onchange();
  }
  rows() { const M = this.match, l = [{ me: true, name: this.name, pts: M?.fin ?? this.h.points(), x: '' }]; for (const [, s] of this.others) { const e = Array.isArray(s.e) && M && s.e[0] === M.i ? num(s.e[1], 0, 1e8) : null; l.push({ me: false, code: cleanCode(s.c), name: clean(s.n), pts: e ?? num(s.s, 0, 1e8), x: String(s.x || '').slice(0, 40), done: e !== null }); } return l; }
  /** the match is off: somebody has changed the map */
  stop() { if (!this.match) return; this.match = null; if (this.host) this.room.set({ g: null }); this.h.bar(null); this.h.stop(); this.onchange(); }
  finish() {
    const M = this.match, l = this.rows().sort((a, b) => b.pts - a.pts), me = l.find((r) => r.me), top = Math.max(...l.filter((r) => !r.me).map((r) => r.pts), 0); this.match = null; this.room?.set({ g: null }); this.h.bar(null);
    const win = me.pts > top, tie = me.pts === top; if (l.length === 2 && !tie) { const f = this.friend(l.find((r) => !r.me).code); if (f) f[win ? 'w' : 'l']++; } this.h.result({ list: l, win, tie, i: M.i }); this.onchange();
  }

  /** a match as soon as everybody has loaded the map */
  soon(kind) { this.wish = { kind, map: this.h.where().map }; if (this.waiting.length) this.h.toast('Gleich geht es los', `${this.waiting.join(', ')} lädt noch`, ''); }
  /** once per picture. show: riders are to be seen at all; pose: my own rider is on this map and not standing in the shop; lobby(i): the pose of friend i beside me */
  tick(dt, show, pose, apart = 0, lobby = null) {
    if (!this.room) return; const now = performance.now() / 1000, w = this.h.where(), M = this.match;
    if (this.wish && w.ready) { const q = this.wish; if (!this.host || !this.together || q.map !== w.map || !w.rides) this.wish = null; else if (!this.waiting.length) { this.wish = null; this.begin(q.kind); return; } }
    if (M) {
      if (M.c > 0) { const a = Math.ceil(M.c); M.c -= dt; const b = Math.ceil(M.c); if (a !== b) this.h.count(Math.max(0, b)); } else if (M.k) this.whip(dt, M); else if (!M.over) { M.t -= dt; if (M.t <= 0) { M.over = true; M.wait = 0; M.fin = this.h.finish(); this.room.set({ e: [M.i, M.fin], s: M.fin }); } }
      else { M.wait += dt; const l = this.rows(); if (M.wait > 0.4 && (M.wait > 5 || l.every((r) => r.me || r.done))) this.finish(); }
      if (this.match && !M.k) { const l = this.rows(), o = l.filter((r) => !r.me).sort((a, b) => b.pts - a.pts); if (!o.length) { M.t = Math.min(M.t, 0); } else this.h.bar({ t: Math.max(0, M.t), me: l[0].pts, name: o[0].name, pts: o[0].pts, x: o[0].x, more: o.length > 1 ? l.slice().sort((a, b) => b.pts - a.pts) : null }); }
    }
    this.t += dt; if (this.together && this.t >= RATE) { this.t = this.t > RATE * 3 ? 0 : this.t - RATE; const s = { t: Math.round(now * 1000) / 1000 }; if (pose) s.p = pack(hold(this.h.rig, this.h.pl)); if (this.match) { if (M.k) s.a = this.h.pl.state === 'air' ? 1 : 0; else { s.s = this.rows()[0].pts; s.x = this.h.trick(); } if (this.host) s.g = { i: M.i, c: Math.round(M.c * 1000) / 1000, t: Math.round(M.t * 1000) / 1000, k: M.k }; } this.room.set(s); }
    let i = 0; for (const [, g] of this.ghosts) { if (lobby) { g.stand(lobby(i++), dt); continue; } g.render(dt, now, show && g.map === w.map && g.park === (w.park || '')); if (apart && g.rig?.root.visible && g.rig.root.position.distanceTo(this.h.pl.pos) < apart) g.rig.root.visible = false; } // in the menu nobody stands inside of me
    if (this.guest && (this.last += dt) > 1.5) { this.last = 0; const s = this.lead(); if (s && (s.m !== w.map || (s.d || 'day') !== w.tod || (s.b || '') !== (w.park || '')) && w.ready) this.follow(s); }
  }
}
