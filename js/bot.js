// 1-gegen-1 bot: a second rider on the same physics, driven by a simple line-picking AI.
import { Fall } from './fall.js';
import { Poise } from './camera.js';
import { getDetail, setDetail } from './body.js';
import * as THREE from 'three';
import * as P from './park.js';
import { Player } from './physics.js';
import { Tricks } from './tricks.js';
import { COINS } from './coins.js';
import { Rig } from './rig.js';
import { clamp } from './noise.js';
import { DEFAULT_MOVES, HOLDS } from './moves.js';
import { airFor, lend } from './whip.js';
const TAU = Math.PI * 2;

export const BOT_LEVELS = [
  { id: 'easy', name: 'Leicht', bot: 'Mika', reward: COINS.duel[0], skill: 0, score: 0.5 },
  { id: 'mid', name: 'Mittel', bot: 'Jay', reward: COINS.duel[1], skill: 1, score: 0.85 },
  { id: 'hard', name: 'Schwer', bot: 'Rex', reward: COINS.duel[2], skill: 2, score: 1.4 },
];

// lines the bot can ride on the current map: approach point -> hit point
function buildTargets() {
  const T = [];
  const ok = (x, z) => x > P.BOUNDS.x0 + 2 && x < P.BOUNDS.x1 - 2 && z > P.BOUNDS.z0 + 2 && z < P.BOUNDS.z1 - 2;
  for (const k of P.KICKERS) {
    const o = k.o; if (o.fast) continue; // the way up there is the lift
    const a = o.toWorld(-9, 0), h = o.toWorld(k.u + 0.4, 0);
    if (ok(a[0], a[1]) && Math.abs(P.heightAt(a[0], a[1])) < 0.05) T.push({ type: 'kick', a, h, speed: (k.ideal || 7) * 0.95, big: k.mega || (k.ideal || 0) > 8 });
  }
  for (const o of P.OBS) {
    if (o.kind !== 'ramp' || !o.copings?.length || o.name === 'Mega Landing') continue;
    for (const c of o.copings) {
      const dir = o.prof.at(Math.max(0, c.u - 0.3)) < c.h - 0.01 ? 1 : -1;
      let u = c.u; while (u > 0 && u < o.prof.len && o.prof.at(u) > 0.05) u -= dir * 0.1;
      for (const v of [-o.w / 4, 0, o.w / 4]) {
        const a = o.toWorld(u - dir * 7, v), h = o.toWorld(c.u, v);
        if (ok(a[0], a[1]) && Math.abs(P.heightAt(a[0], a[1]) - o.prof.at(Math.max(0, Math.min(o.prof.len - 0.01, u)))) < 0.3) T.push({ type: 'wall', a, h, speed: 7.4 });
      }
    }
  }
  for (const o of [...P.OBS, ...P.RINGS]) {
    if (o.kind !== 'bowl' && o.kind !== 'ring') continue;
    const n = o.pts.length;
    for (let i = 0; i < n; i += Math.max(1, Math.floor(n / 14))) {
      const [px, pz] = o.pts[i];
      const e = 0.3, gx = o.dist(px + e, pz) - o.dist(px - e, pz), gz = o.dist(px, pz + e) - o.dist(px, pz - e);
      const l = Math.hypot(gx, gz) || 1;
      const a = [px + gx / l * 7.5, pz + gz / l * 7.5];
      if (o.dist(a[0], a[1]) > 4) T.push({ type: 'wall', bowl: o.kind === 'bowl' ? o : undefined, a, h: [px, pz], speed: 7.4 });
    }
  }
  return T;
}

export class Bot {
  constructor(scene, level, look, headless = false) {
    this.level = level;
    this.ui = { comboUpdate() {}, trickPop: (n) => { this.last = n; this.lastT = 2; }, comboBank() {}, comboLost: () => { this.last = 'Sturz'; this.lastT = 1.5; } };
    this.tricks = new Tricks(this.ui);
    this.pl = new Player({
      takeoff: (a) => this.onTakeoff(a),
      land: (a, q) => { this.tricks.landed(a, q); if (q !== 'crash') this.did?.(a); this.pick(); },
      crash: () => { this.tricks.crash(); },
      grindStart: (g, prev) => { this.tricks.grindStart(prev); if (prev) this.did?.(prev); },
      grindEnd: (g, fell) => this.tricks.grindEnd(g, fell),
      respawn: () => this.pick(true), recover: () => this.pick(),
    });
    this.pl.bike = !!P.MAP.bike; this.pl.help(true);
    if (!headless) {
      const d = getDetail(); setDetail(Math.max(d, 1.9)); this.rig = new Rig(); this.rig.fine = false; this.rig.build(look); setDetail(d);
      scene.add(this.rig.root);
      this.tag = nameSprite(level.bot);
      this.rig.root.add(this.tag);
    }
    this.targets = P.MEGA.line ? [] : buildTargets(); this.line = P.MEGA.line; // the giant line: from the top over all jumps, then up again
    this.inp = {}; this.plan = []; this.t = 0; this.slow = 0; this.since = 0; this.last = ''; this.lastT = 0;
    this.tgt = null; this.phase = 'go';
    this.place();
  }
  dispose(scene) { scene.remove(this.rig.root); this.rig.free(); }
  get score() { return Math.round(this.tricks.total * this.level.score / 20) * 20; }
  place() {
    if (this.line) { const { o } = this.line, [x, z] = o.toWorld(6, 2.3); this.pl.spawn(x, z, Math.atan2(o.fx, o.fz), 2); this.since = 0; if (this.poise) this.poise.snap = true; return; }
    const t = this.targets.length ? this.targets[Math.floor(Math.random() * this.targets.length)] : null;
    if (t) { this.pl.spawn(t.a[0], t.a[1], Math.atan2(t.h[0] - t.a[0], t.h[1] - t.a[1]), 4); this.tgt = t; this.phase = 'hit'; }
    else { const s = P.SPAWNS[0]; this.pl.spawn(s.x, s.z, s.yaw, 3); }
    this.since = 0; if (this.poise) this.poise.snap = true;
  }
  /** trick duel: this trick has to be landed now (see whip.js), null: as he likes */
  ask(q) {
    if (q === this.want) return; this.want = q; const n = q ? q.slice(0, 7).reduce((s, v) => s + Math.abs(v), 0) : 0; this.can = !!q && Math.random() < (airFor(q) > 0.8 ? [0.3, 0.62, 0.9] : [0.7, 0.88, 0.96])[this.level.skill] * 0.88 ** Math.max(0, n - 2); // decided once: he can do it or he cannot
    [this.pl.moves] = q ? lend(DEFAULT_MOVES, q) : [DEFAULT_MOVES]; if (q && this.pl.state === 'ground') this.pick(); }
  /** his hands for the trick he was asked for */
  copy(q, turn, press, dir) {
    const m = this.pl.moves, key = (...ids) => Object.keys(m).find((k) => ids.includes(m[k])), f = Math.abs(q[1]), c = Math.abs(q[2]);
    if (c) { turn(q[2] < 0 ? 'up' : 'down', 'cork', 0.02, TAU * c); turn(dir, 'cork', 0.02, TAU * c); } else if (f) turn(q[1] > 0 ? 'down' : 'up', 'flip', 0.02, TAU * f);
    if (q[0]) turn(dir, 'spin', c ? 0.25 + c * 0.76 : 0.02, Math.PI * q[0]); if (q[3]) turn(key('tailwhip', 'heelwhip'), 'whip', 0.06, TAU * q[3]); if (q[4]) turn(key('barspin', 'oppobar'), 'bar', q[3] ? 0.32 : 0.06, TAU * q[4]);
    if (q[5]) turn(key('full'), 'full', 0.08, TAU * q[5]); if (q[6]) turn(key('sflip'), 'sflip', 0.1, TAU * q[6]); HOLDS.forEach((h, i) => { if ((q[7] >> i) & 1) press(key(h), 0.14, 0.4); });
  }
  pick(afterRespawn = false) {
    if (!this.targets.length) return;
    const here = P.bowlAt(this.pl.pos.x, this.pl.pos.z), stay = here && Math.random() < 0.7; // a few turns in the bowl before he goes somewhere else
    let t; for (let i = 0; i < 40; i++) { t = this.targets[Math.floor(Math.random() * this.targets.length)]; if (this.want && i < 30 && (t === this.tgt || (airFor(this.want) > 0.8 && !t.big && t.type === 'kick'))) continue; if (t !== this.tgt && (!stay || t.bowl === here)) break; }
    this.hard = !!this.want && airFor(this.want) > 0.8; // he needs a high jump: faster and with the space bar held
    this.hop = this.hard ? (Math.random() < [0.45, 0.8, 1][this.level.skill] ? 0.8 : 0.35) : [0.35, 0.55, 0.75][this.level.skill] > Math.random() ? 0.3 + Math.random() * 0.5 : 0;
    this.tgt = t; this.phase = 'go'; this.since = 0;
    if (afterRespawn && Math.random() < 0.6) this.place();
  }
  onTakeoff(a) {
    const sk = this.level.skill;
    const vy = Math.max(0, this.pl.vel.y);
    const air = a.vert ? 2 * vy / 9.81 : 2 * vy / 9.81 + (this.tgt?.type === 'kick' ? 0.25 : 0);
    const r = Math.random();
    const plan = [];
    const q = Math.random(), dir = q < 0.5 ? 'left' : 'right';
    const press = (k, t0, d) => plan.push({ k, t0, t1: t0 + d }), turn = (k, n, t0, rad) => plan.push({ k, n, t0, rad }); // turn: keeps the key down until it has gone round that far, as a player does
    const late = Math.random() < [0.18, 0.1, 0.05][sk] ? 0.15 : 0; // sometimes too late -> may crash
    const W = this.want; if (W) this.todo = this.can ? () => this.copy(W, turn, press, dir) : () => { if (this.pl.air.tland > 0.7) turn(...(W[4] ? ['whip', 'whip'] : ['bar', 'bar']), 0.06, TAU); }; // whether there is time enough shows a moment after the lip
    else if (this.line && a.kick) { // two seconds in the air: room for more
      const cork = (n) => { turn('down', 'cork', 0.02, TAU * n); turn(dir, 'cork', 0.02, TAU * n); };
      if (sk === 0) { turn(r < 0.6 ? 'whip' : 'bar', r < 0.6 ? 'whip' : 'bar', 0.1 + late, TAU); if (r < 0.3) turn('bar', 'bar', 0.9, TAU); }
      else if (sk === 1) { if (r < 0.35) turn('down', 'flip', 0.02, TAU); else if (r < 0.7) turn(dir, 'spin', 0.02, TAU); else cork(1); if (r < 0.7) turn('whip', 'whip', 0.3 + late, TAU); }
      else if (r < 0.3) turn('down', 'flip', 0.02, TAU * 2); else if (r < 0.6) { cork(1); turn('whip', 'whip', 0.5 + late, TAU); } else { turn(dir, 'spin', 0.02, r < 0.8 ? TAU : TAU * 1.5); turn('whip', 'whip', 0.15 + late, TAU * 2); }
    }
    else if (air < 0.42) { /* nothing */ }
    else if (air < 0.75 || sk === 0) { if (r < 0.55) turn('whip', 'whip', 0.06 + late, TAU); else if (r < 0.85) turn('bar', 'bar', 0.06 + late, TAU); }
    else if (air < 1.05 || sk === 1) {
      if (r < 0.35) turn('whip', 'whip', 0.05 + late, TAU);
      else if (r < 0.6) turn('bar', 'bar', 0.05 + late, TAU);
      else if (r < 0.8 && !a.vert) turn(Math.random() < 0.5 ? 'left' : 'right', 'spin', 0.02, Math.PI);
      else press('superman', 0.12, 0.36);
    } else {
      if (r < 0.35 && !a.vert) turn('down', 'flip', 0.02, TAU);
      else if (r < 0.65) { turn(Math.random() < 0.5 ? 'left' : 'right', 'spin', 0.02, Math.PI); turn('whip', 'whip', 0.1 + late, TAU); }
      else { turn('whip', 'whip', 0.05 + late, TAU); turn('bar', 'bar', 0.5, TAU); }
    }
    const here = a.vert && P.bowlAt(this.pl.pos.x, this.pl.pos.z); this.leave = !!here && this.tgt?.bowl !== here; if (this.leave) plan.length = 0; // two presses of the space bar take him out of the bowl
    if (!W) this.todo = null; this.plan = plan; this.t = 0; this.phase = 'air';
  }
  step(dt) {
    const pl = this.pl, inp = this.inp;
    for (const k in inp) inp[k] = false;
    this.t += dt; this.since += dt; this.lastT -= dt;
    if (pl.state === 'air') {
      if (this.todo && pl.air.tland < 8) { const W = this.want; if (W && !this.leave && (!this.can || pl.air.tland > airFor(W) - 0.12)) this.todo(); this.todo = null; }
      if (this.leave) inp.jump = this.t < 0.03 || (this.t > 0.12 && this.t < 0.2);
      for (const p of this.plan) { if (this.t < p.t0) continue; if (p.n) { if (!p.done && Math.abs(pl.air[p.n]) < p.rad - Math.abs(pl.air[p.n + 'Rate']) / 11) inp[p.k] = true; else p.done = true; } else if (this.t < p.t1) inp[p.k] = true; }
    } else if (this.line && pl.state === 'ground') {
      const { o } = this.line, [u, v] = o.toLocal(pl.pos.x, pl.pos.z), dx = o.toWorld(u + 9, 1.5), hx = pl.vel.x, hz = pl.vel.z, c = hz * (dx[0] - pl.pos.x) - hx * (dx[1] - pl.pos.z); inp.up = true;
      if (c > 6) inp.left = true; else if (c < -6) inp.right = true; if (u > o.prof.len + 13 || Math.abs(v) > o.w / 2 + 0.5) this.place();
    } else if (pl.state === 'ground' && this.tgt) {
      const goal = this.phase === 'go' ? this.tgt.a : this.tgt.h;
      const dx = goal[0] - pl.pos.x, dz = goal[1] - pl.pos.z, d = Math.hypot(dx, dz);
      if (this.phase === 'go' && d < 2.5) this.phase = 'hit';
      if (this.phase === 'hit' && d < 0.6) this.pick();
      const sp = pl.vel.length();
      let hx = pl.vel.x, hz = pl.vel.z;
      if (sp < 1) { hx = pl.nose.x * (pl.fakie ? -1 : 1); hz = pl.nose.z * (pl.fakie ? -1 : 1); }
      const hl = Math.hypot(hx, hz) || 1; hx /= hl; hz /= hl;
      const cross = hz * (dx / d) - hx * (dz / d), dot = hx * dx / d + hz * dz / d;
      if (cross > 0.06 || (dot < 0 && cross >= 0)) inp.left = true; else if (cross < -0.06 || dot < 0) inp.right = true;
      const want = this.phase === 'hit' ? Math.min(9.4, this.tgt.speed * (this.hard ? 1.12 : 1)) : 6.2;
      if (sp < want && dot > 0.6) inp.up = true;
      if (sp > want + 2.5 && this.phase === 'go') inp.down = true;
      if (this.phase === 'hit' && this.hop && d < sp * (this.hop + 0.05) && d > sp * 0.05) inp.jump = true;
    }
    inp.jumpReleased = this.held && !inp.jump; this.held = !!inp.jump; pl.step(dt, inp);
    if (pl.state === 'ground') {
      if (pl.vel.length() < 0.6) this.slow += dt; else this.slow = 0;
      if (this.slow > 2.5 || this.since > 14) { this.slow = 0; this.place(); }
    }
    if (!this.line && pl.state === 'ground' && this.tricks.combo.length >= [3, 3, 5][this.level.skill]) this.tricks.comboT = 0; // he does not chain tricks for ever
    this.tricks.update(dt, pl.state !== 'ground');
  }
  render(dt) {
    const f = this.fall ??= new Fall(this.rig); (this.poise ??= new Poise()).apply(this.rig.root.quaternion, this.pl, f, dt);
    this.rig.root.position.copy(this.pl.pos); this.rig.root.position.y += this.poise.lift;
    f.before(this.pl, dt); this.rig.update(this.pl, dt, {}); f.after(this.pl, dt);
  }
}

function nameSprite(name) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(20,10,22,0.7)'; g.beginPath(); g.roundRect(8, 8, 240, 48, 24); g.fill();
  g.fillStyle = '#ffb347'; g.font = '800 30px Barlow Condensed, Arial Narrow, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(`BOT ${name.toUpperCase()}`, 128, 33);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true }));
  s.scale.set(1.2, 0.3, 1); s.position.set(0, 2.15, 0); s.renderOrder = 5;
  return s;
}
