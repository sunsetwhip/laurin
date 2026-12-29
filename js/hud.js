// HUD: live trick name, combo line, pops, score, balance meter, zone, toasts.
const $ = (id) => document.getElementById(id);
const fmt = (n) => Math.round(n).toLocaleString('de-CH').replace(/’/g, "'");

export const SHOW = 12.5; // shown points: a clean 180 is about 5000, a tailwhip 6500, a backflip 12000, the wildest tricks reach 100000
const big = (n) => fmt(n * SHOW);
export class Hud {
  constructor() {
    this.el = { live: $('live'), combo: $('combo'), comboPts: $('comboPts'), score: $('score'), best: $('best'), speed: $('speed'), zone: $('zone'), bal: $('bal'), balDot: $('balDot'), pops: $('pops'), toast: $('toast'), assist: $('assistTag') };
    this.zoneShown = ''; this.toastT = 0; this.liveTxt = '';
  }
  comboUpdate(list, pts) {
    const e = this.el;
    if (!list.length) { e.combo.classList.remove('on'); return; }
    e.combo.classList.add('on');
    const mult = Math.min(list.length, 10);
    e.combo.querySelector('.names').textContent = list.slice(-5).join('  +  ') + (list.length > 5 ? '  …' : '');
    e.comboPts.textContent = `${big(pts)} × ${mult}`;
  }
  trickPop(name, pts, label, q) {
    const d = document.createElement('div');
    d.className = 'pop ' + q;
    d.innerHTML = `<b></b><span></span>`;
    d.querySelector('b').textContent = name;
    d.querySelector('span').textContent = `${label} · +${big(pts)}`;
    this.el.pops.prepend(d);
    while (this.el.pops.children.length > 3) this.el.pops.lastChild.remove();
    setTimeout(() => d.classList.add('out'), 1700);
    setTimeout(() => d.remove(), 2300);
  }
  comboBank(list, pts, mult) {
    if (this.quiet) return;
    this.toast(`+${big(pts)}`, list.length > 1 ? `${list.length}er Combo · ×${mult}` : list[0], 'bank');
  }
  mark(m) { const { v, label, q } = m; this.toast(v ? `+${fmt(v)}` : '0', v ? label : label === 'Sturz' ? 'Sturz, weiter zur nächsten' : label, q >= 35 ? 'bank mark' : 'lost mark'); }
  comboLost(pts) { if (this.quiet) return; this.toast('Combo weg', `${big(pts)} Punkte verloren`, 'lost'); }
  toast(big, small, cls = '') {
    const t = this.el.toast;
    t.className = 'on ' + cls;
    t.querySelector('b').textContent = big;
    t.querySelector('span').textContent = small;
    clearTimeout(this._tt);
    this._tt = setTimeout(() => (t.className = ''), 1800);
  }
  /** riding backwards: shown beside the speed */
  back(on) { if (on === this.isBack) return; this.isBack = on; document.querySelector('#spdBox span').textContent = on ? 'KM/H rückwärts' : 'KM/H'; }
  live(txt) {
    if (txt === this.liveTxt) return;
    this.liveTxt = txt;
    this.el.live.textContent = txt;
    this.el.live.classList.toggle('on', !!txt);
  }
  balance(v) {
    const e = this.el;
    if (v === null) { e.bal.classList.remove('on'); return; }
    e.bal.classList.add('on');
    e.balDot.style.left = `${50 + Math.max(-1, Math.min(1, v)) * 46}%`;
    e.bal.classList.toggle('warn', Math.abs(v) > 0.65);
  }
  frame(st) {
    const e = this.el;
    e.score.textContent = big(st.total);
    e.best.textContent = big(st.best);
    e.speed.textContent = Math.round(st.speed * 3.6);
    if (st.zone !== this.zoneShown) {
      this.zoneShown = st.zone;
      e.zone.textContent = st.zone;
      e.zone.classList.remove('flash'); void e.zone.offsetWidth; e.zone.classList.add('flash');
    }
  }
}
