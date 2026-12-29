// Scooter trick naming, scoring and combos.
import { HOLDS, move, moveName } from './moves.js';
const TAU = Math.PI * 2;
const MULT = ['', '', 'Double ', 'Triple ', 'Quad ', 'Quint '], many = (n) => MULT[n] ?? `${n}x `;

export const STYLE = { bike: false }; // bikers call some tricks differently
export function airParts(a) {
  const spinDeg = Math.round(Math.abs(a.spin) / Math.PI) * 180;
  const flips = Math.round(Math.abs(a.flip) / TAU);
  const back = a.flip > 0, corks = Math.round(Math.abs(a.cork || 0) / TAU);
  const whips = Math.round(Math.abs(a.whip) / TAU);
  const bars = Math.round(Math.abs(a.bar) / TAU);
  const full = Math.round(Math.abs(a.full || 0) / TAU), sflip = Math.round(Math.abs(a.sflip || 0) / TAU);
  const holds = HOLDS.filter((h) => (a.holdTricks[h] || 0) > 0.22);
  return { spinDeg, flips, back, corks, front: a.ckO < 0, whips, bars, full, sflip, holds, heel: a.heel, oppo: a.oppo };
}

export function airName(a, live = false) {
  const p = airParts(a);
  // live: show partial rotations as they happen
  if (live) {
    if (!p.flips && Math.abs(a.flip) > 2) p.flips = 1;
    if (!p.corks && a.cork > 2) p.corks = 1;
    if (!p.whips && Math.abs(a.whip) > 2.5) p.whips = 1;
    if (!p.bars && Math.abs(a.bar) > 2.5) p.bars = 1;
    if (!p.full && Math.abs(a.full) > 2.5) p.full = 1;
    if (!p.sflip && Math.abs(a.sflip) > 2.5) p.sflip = 1;
  }
  const out = [];
  if (a.fakieTakeoff && !a.vert && (p.spinDeg || p.flips || p.corks || p.whips || p.bars || p.full || p.sflip)) out.push('Fakie');
  let flipName = '';
  if (p.flips) flipName = `${many(p.flips)}${p.back ? 'Backflip' : 'Frontflip'}`;
  let spinTxt = p.spinDeg ? String(p.spinDeg) : '';
  if (p.corks) spinTxt = `${many(p.corks)}${p.front ? 'Front ' : ''}Cork ${p.corks * 360 + p.spinDeg}`; // the slanting turns and the straight ones are counted together
  // named combos
  if (p.flips === 1 && p.back && p.spinDeg === 180 && a.vert) { flipName = 'Flair'; spinTxt = ''; }
  if (p.flips === 1 && !p.back && p.whips >= 1) { flipName = 'Bri Flip'; }
  const whipName = p.whips ? (p.heel ? `${many(p.whips)}Heelwhip` : p.whips === 1 ? 'Tailwhip' : `${many(p.whips)}Whip`) : '';
  const barName = p.bars ? `${many(p.bars)}${p.oppo ? 'Oppo ' : ''}Barspin` : '';
  if (flipName) out.push(flipName);
  if (spinTxt) out.push(spinTxt);
  if (whipName && flipName !== 'Bri Flip') out.push(spinTxt || flipName ? whipName.replace('Tailwhip', 'Whip') : whipName);
  else if (flipName === 'Bri Flip' && p.whips > 1) out.push(`${many(p.whips)}Whip`);
  if (STYLE.bike) for (let i = 0; i < out.length; i++) out[i] = out[i].replace('Heelwhip', 'Oppo Whip').replace('Bri Flip', 'Frontflip Whip');
  if (barName) out.push(whipName ? barName.replace('Barspin', 'Bar') : barName);
  if (p.full) out.push(`${many(p.full)}Full Whip`);
  if (p.sflip) out.push(`${many(p.sflip)}${moveName('sflip', STYLE.bike)}`);
  for (const h of p.holds) out.push(moveName(h, STYLE.bike));
  let name = out.join(' ').replace(/\s+/g, ' ').trim();
  if (a.fromGrind && name) name += ' Out';
  if (!name || name === 'Fakie') {
    if (a.vert) name = a.maxH > 1.2 ? (a.fakieTakeoff ? 'Fakie Air' : 'Air') : '';
    else name = a.maxH > 1.4 || a.t > 0.75 ? 'Air' : '';
  }
  return name;
}

const tens = (v) => Math.round(v / 20) * 20; // shown in steps of 250
const grow = (n) => n * (1 + 0.15 * Math.max(0, n - 1)); // the second and third turn in one jump are harder than the first
export function airScore(a) {
  const p = airParts(a);
  const half = p.spinDeg / 180;
  let s = 40 + half * 260 + Math.max(0, half - 1) * 60 + Math.max(0, half - 2) * 60 + grow(p.flips) * 800 + grow(p.corks) * 1400 + grow(p.whips) * move(p.heel ? 'heelwhip' : 'tailwhip').pts + grow(p.bars) * move(p.oppo ? 'oppobar' : 'barspin').pts;
  s += grow(p.full) * move('full').pts + grow(p.sflip) * move('sflip').pts;
  if ((p.flips || p.corks) && (p.whips || p.full || p.sflip || p.spinDeg >= 180)) s += 400;
  if (p.whips && p.bars) s += 250;
  for (const h of p.holds) s += move(h).pts;
  s += Math.min(a.t, 4) * 80 + Math.min(a.maxH, 14) * 30;
  if (a.fakieTakeoff && !a.vert) s *= 1.25; // riding up backwards
  return tens(s);
}

export class Tricks {
  constructor(ui) {
    this.ui = ui;
    this.combo = []; this.comboPts = 0; this.comboT = 0;
    this.total = 0; this.best = 0;
    this.grindOn = '';
  }
  reset() { this.combo = []; this.comboPts = 0; this.comboT = 0; }
  add(name, pts) {
    this.combo.push(name); this.comboPts += pts; this.comboT = 1.5;
    this.ui.comboUpdate(this.combo, this.comboPts);
  }
  keepAlive(t = 0.9) { if (this.combo.length) this.comboT = Math.max(this.comboT, t); }
  landed(a, quality) {
    if (quality === 'none') { this.keepAlive(0.7); return null; }
    const name = airName(a);
    if (!name) { this.keepAlive(0.9); return null; }
    let pts = airScore(a);
    let label = 'Sauber';
    if (quality === 'perfect') { pts = tens(pts * 1.25); label = 'Perfekt'; }
    if (quality === 'sketchy') { pts = tens(pts * 0.5); label = 'Wackelig'; }
    this.add(name, pts);
    this.ui.trickPop(name, pts, label, quality);
    return { name, pts };
  }
  grindStart(prevAir) {
    this.grindOn = '';
    if (prevAir) {
      const p = airParts(prevAir);
      const bits = [];
      if (p.corks) bits.push(`${many(p.corks)}Cork`);
      if (p.spinDeg >= 180) bits.push(String(p.spinDeg));
      if (p.whips) bits.push(p.whips === 1 ? 'Whip' : `${many(p.whips)}Whip`);
      if (p.bars) bits.push(p.bars === 1 ? 'Bar' : `${many(p.bars)}Bar`);
      if (p.full) bits.push('Full Whip');
      if (p.sflip) bits.push(moveName('sflip', STYLE.bike));
      if (bits.length) this.grindOn = bits.join(' ') + ' to';
    }
  }
  grindEnd(R, fell) {
    const where = R.r.type === 'coping' ? 'Coping' : R.r.type === 'ledge' ? 'Ledge' : 'Rail';
    const nm = `${this.grindOn ? this.grindOn + ' ' : ''}${R.fakie && R.style !== 'Boardslide' ? 'Fakie ' : ''}${R.style}`;
    let pts = tens(80 + R.t * 240 + (this.grindOn ? 320 : 0) + (R.style !== '50-50' && R.style !== 'Coping Grind' ? 80 : 0));
    if (fell) pts = tens(pts * 0.4);
    if (R.t < 0.12 && !fell) return;
    this.add(nm, pts);
    this.ui.trickPop(nm, pts, fell ? 'Abgerutscht' : where, fell ? 'sketchy' : 'clean');
  }
  manualEnd(M, fail) {
    if (M.t < 0.35) return;
    const nm = `${M.fakie ? 'Fakie ' : ''}${M.nose ? 'Nose Manual' : 'Manual'}`;
    const pts = tens((40 + M.t * 160) * (fail ? 0.4 : 1) * (M.fakie ? 1.25 : 1));
    this.add(nm, pts);
    this.ui.trickPop(nm, pts, fail ? 'Kippt' : `${M.t.toFixed(1)} s`, fail ? 'sketchy' : 'clean');
    if (fail) this.keepAlive(0.5);
  }
  crash() {
    if (this.combo.length) this.ui.comboLost(this.comboPts);
    this.reset();
    this.ui.comboUpdate([], 0);
  }
  update(dt, busy) {
    if (!this.combo.length || busy) return 0;
    this.comboT -= dt;
    if (this.comboT <= 0) {
      const mult = Math.min(this.combo.length, 10);
      const pts = this.comboPts * mult;
      this.total += pts;
      if (pts > this.best) this.best = pts;
      this.ui.comboBank(this.combo, pts, mult);
      this.reset();
      this.ui.comboUpdate([], 0);
      return pts;
    }
    return 0;
  }
}
