// Where to ride: the whole world with a pin on every place, then the place seen from above with its start points.
// The pictures from above are taken with the game itself; the numbers of that camera lie beside them (atlasdata.js), so a ride can begin with a flight down from there.
import { AIR } from './atlasdata.js';
import { clamp, lerp } from './noise.js';

const RAD = Math.PI / 180, L0 = -170, TOP = 77.5, BOT = -56.5, mil = (a) => 1.25 * Math.log(Math.tan(Math.PI / 4 + 0.4 * a * RAD)), Y0 = mil(TOP), YH = Y0 - mil(BOT), ASPECT = 2 * Math.PI / YH; // Miller's projection, as the picture has it
/** [longitude, latitude] -> place in the picture of the world, both 0..1 */
export const onWorld = ([lon, lat]) => [((lon - L0 + 360) % 360) / 360, (Y0 - mil(lat)) / YH];
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (2 - 2 * t) ** 3 / 2), $ = (id) => document.getElementById(id), PIC = 16 / 9;

/** Pushes the labels apart until none covers another. b: { x, y: where it wants to be, hw, hh, dx, dy: how far it stands away from there } */
export function spread(l, pull = 0.08, rounds = 3) {
  for (let n = 0; n < rounds; n++) {
    for (const p of l) { p.dx -= p.dx * pull; p.dy -= p.dy * pull; }
    for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) {
      const p = l[i], q = l[j], x = q.x + q.dx - p.x - p.dx, y = q.y + q.dy - p.y - p.dy, u = p.hw + q.hw - Math.abs(x), v = p.hh + q.hh - Math.abs(y); if (u <= 0 || v <= 0) continue;
      if (u < v * 1.4) { const s = (x < 0 ? -1 : 1) * u * 0.5; p.dx -= s; q.dx += s; } else { const s = (y < 0 ? -1 : 1) * v * 0.5; p.dy -= s; q.dy += s; }
    }
  }
}

export class Atlas {
  /** o: { view, touch, maps(), now(), mode(), swap(mode), stars(id), fresh(id), here(), ways(map) -> [[key, name]], text(way, map) -> [text, line below], go(id, spot, way), shut(), build() } */
  constructor(o) {
    this.o = o; this.on = false; this.id = null; this.way = 'free'; this.busy = false; this.v = { x: 0.5, y: 0.4, k: 1000 }; this.to = { ...this.v }; this.pins = []; this.spots = []; this.spot = null; this.hot = null; this.move = null; this.fast = [0, 0];
    this.el = $('atlas'); this.img = $('atImg'); this.pic = $('atPic'); this.bar = $('atBar').firstChild;
    const w = $('atWorld'), P = (this.ptr = new Map());
    w.addEventListener('pointerdown', (e) => { P.set(e.pointerId, o.view.at(e)); this.drag = 0; this.fast = [0, 0]; this.move = null; try { w.setPointerCapture(e.pointerId); } catch {} });
    w.addEventListener('pointermove', (e) => {
      const was = P.get(e.pointerId); if (!was || this.id) return; const at = o.view.at(e), dx = at[0] - was[0], dy = at[1] - was[1];
      if (P.size === 2) { const other = [...P].find(([i]) => i !== e.pointerId)[1], d0 = Math.hypot(was[0] - other[0], was[1] - other[1]), d1 = Math.hypot(at[0] - other[0], at[1] - other[1]); this.zoom(d1 / Math.max(d0, 1), (at[0] + other[0]) / 2, (at[1] + other[1]) / 2, true); this.shift(dx / 2, dy / 2); }
      else if (P.size === 1) { this.shift(dx, dy); this.fast = [lerp(this.fast[0], dx * 60, 0.35), lerp(this.fast[1], dy * 60, 0.35)]; }
      this.drag += Math.abs(dx) + Math.abs(dy); P.set(e.pointerId, at);
    });
    const up = (e) => { if (!P.delete(e.pointerId)) return; if (this.drag < 8 && !this.id && e.type === 'pointerup') { const [x, y] = o.view.at(e), n = this.pins.map((p) => [Math.hypot(p.x + p.dx - x, p.y + p.dy - p.R - 16 - y), p]).sort((a, b) => a[0] - b[0])[0]; if (n && n[0] < 46) this.pick(n[1].m.id); } }; // a finger is broad: the nearest pin counts
    w.addEventListener('pointerup', up); w.addEventListener('pointercancel', up);
    w.addEventListener('wheel', (e) => { e.preventDefault(); if (this.id) return; const [x, y] = o.view.at(e); this.move = null; this.zoom(Math.exp(-clamp(e.deltaY * (e.deltaMode ? 30 : 1), -240, 240) * 0.0022), x, y); }, { passive: false });
    $('atIn').onclick = () => this.zoom(1.6); $('atOut').onclick = () => this.zoom(1 / 1.6); $('atBack').onclick = () => this.back(); $('atClose').onclick = () => this.close(); $('atGo').onclick = () => this.go();
    for (const b of $('atMode').children) b.onclick = () => { if (this.busy || b.dataset.m === this.mode) return; this.mode = b.dataset.m; if (this.id) this.back(); this.setPins(); };
    $('atMake').onclick = () => { this.close(true); o.build(); };
  }
  get w() { return this.o.view.w; }
  get h() { return this.o.view.h; }
  get kMin() { return Math.max(this.w, this.h * ASPECT * 0.8); } // the picture fades into the colour behind it at the top and at the bottom
  shift(dx, dy) { this.v.x -= dx / this.v.k; this.v.y -= dy / (this.v.k / ASPECT); this.to = { ...this.keep(this.v) }; }
  /** f: how much closer; the point x, y of the screen stays where it is */
  zoom(f, x = this.w / 2, y = this.h / 2, now = false) {
    const t = this.to, k = clamp(t.k * f, this.kMin, this.kMin * 9), u = x - this.w / 2, v = y - this.h / 2; t.x += u / t.k - u / k; t.y += (v / t.k - v / k) * ASPECT; t.k = k; this.keep(t); if (now) Object.assign(this.v, t);
  }
  keep(v) { v.k = Math.max(v.k, this.kMin); const a = this.w / 2 / v.k, b = this.h / 2 / v.k * ASPECT; v.x = clamp(v.x, a, 1 - a); v.y = b < 0.5 ? clamp(v.y, b, 1 - b) : 0.5; return v; }

  /** place: true opens at once with the view from above of where he is */
  open(place = false) {
    if (this.on) return; const o = this.o; this.on = true; this.mode = o.mode(); this.busy = false; this.move = null; this.el.classList.remove('hide', 'out'); this.el.classList.toggle('far', !place);
    if (!this.iw) { const small = o.touch || Math.max(this.w, this.h) * (window.devicePixelRatio || 1) < 1400; this.iw = small ? 2560 : 5120; this.img.style.width = `${this.iw}px`; this.img.src = `./img/world${small ? '_s' : ''}.webp`; }
    this.setPins(); this.heads(); const [x, y] = onWorld(o.now().at || [0, 20]), k = this.kMin; this.keep(Object.assign(this.v, { x, y, k: k * 2.6 })); this.to = this.keep({ x: lerp(x, 0.5, 0.35), y: lerp(y, 0.45, 0.35), k }); // starts where he is and draws back
    this.last = performance.now(); if (place && AIR[o.now().id]) this.look(o.now().id, true); else this.leave(true); this.tick();
  }
  close(quiet = false) { if (!this.on) return; this.on = false; this.busy = false; this.el.classList.add('out'); clearTimeout(this.gone); this.gone = setTimeout(() => { if (!this.on) this.el.classList.add('hide'); }, 480); if (!quiet) this.o.shut(); }
  setPins() {
    const o = this.o, box = $('atPins'), R = o.touch ? 17 : 22; box.textContent = ''; for (const b of $('atMode').children) b.classList.toggle('on', b.dataset.m === this.mode); this.hot = null;
    this.pins = o.maps(this.mode).map((m) => {
      const b = document.createElement('button'), [u, v] = onWorld(m.at); b.className = 'pin'; b.innerHTML = '<i></i><s></s><span><img alt="" draggable="false"></span><b></b>'; b.dataset.d = m.diff; b.classList.toggle('me', m.id === o.now().id); b.classList.toggle('new', o.fresh(m.id));
      b.querySelector('img').src = `./img/map_${m.id}.webp`; b.querySelector('b').textContent = m.name; b.onclick = () => this.pick(m.id); b.onpointerenter = () => { if (!o.touch) this.heat(m.id); }; box.append(b);
      return { m, b, u, v, x: 0, y: 0, dx: 0, dy: 0, R, st: b.querySelector('s'), hd: b.querySelector('span'), lb: b.querySelector('b') };
    });
    for (const p of this.pins) { p.lw = p.lb.offsetWidth; p.hw = Math.max(R + 5, p.lw / 2 + 5); p.hh = R + 11; } this.heat(o.now().id); this.settle = 40;
  }
  /** the pin under the mouse or chosen with the arrow keys, and what the line below says about it */
  heat(id) { const p = this.pins.find((q) => q.m.id === id); this.hot = p ? id : null; for (const q of this.pins) q.b.classList.toggle('hot', q === p); const l = $('atLine'); l.firstChild.textContent = p ? p.m.name : ''; l.lastChild.textContent = p ? `${place(p.m)} · ${p.m.diff}${this.o.stars(id) ? ` · ${this.o.stars(id)}` : ''}` : ''; }

  // ---- one place
  pick(id) { if (this.busy || this.id) return; const p = this.pins.find((q) => q.m.id === id); this.heat(id); this.fast = [0, 0]; this.move = { t: 0, d: 0.95, from: { ...this.v }, to: this.keep({ x: p.u, y: p.v, k: this.kMin * 8 }) }; this.look(id); }
  /** the view from above comes in as soon as its picture is there */
  look(id, now = false) {
    const m = this.o.maps('').find((q) => q.id === id), A = AIR[id], tk = (this.tk = {}); this.id = id; this.m = m; this.el.classList.add('there'); this.el.classList.remove('seen'); $('atPlace').classList.toggle('flat', !A);
    $('atName').textContent = m.name; $('atWhere').textContent = [place(m), m.diff, A?.len ? `${(A.len / 1000).toFixed(1).replace('.', ',')} km, ${m.gates} Tore` : ''].filter(Boolean).join(' · '); $('atStars').textContent = this.o.stars(id); $('atHint').textContent = m.hint; $('atMake').classList.toggle('hide', !m.make); $('atGo').lastChild.textContent = 'Losfahren'; this.bar.style.width = '0'; this.bar.parentNode.classList.remove('on');
    this.spot = A?.s[0]?.[0] ?? null; const here = id === this.o.now().id; if (here) { const s = this.o.here().spot; if (A?.s.some((q) => q[0] === s)) this.spot = s; }
    this.setSpots(A, here); this.setWays(); const im = this.pic, src = A ? `./img/air_${id}.webp` : `./img/map_${id}.webp`; im.className = ''; im.src = src;
    Promise.all([im.decode().catch(() => {}), new Promise((r) => setTimeout(r, now ? 0 : 620))]).then(() => { if (this.tk !== tk || !this.on) return; this.fitPic(); this.el.classList.add('seen'); });
  }
  setSpots(A, here) {
    const pins = $('atSpots'), list = $('atList'), svg = $('atTrack'); pins.textContent = list.textContent = svg.textContent = ''; this.spots = [];
    if (A?.t) { const d = 'M' + A.t.map(([x, y]) => `${(x * 1600).toFixed(1)} ${(y * 900).toFixed(1)}`).join('L'); for (const c of ['lo', 'hi']) { const e = document.createElementNS('http://www.w3.org/2000/svg', 'path'); e.setAttribute('d', d); e.setAttribute('class', c); svg.append(e); } }
    for (const [id, name, hint, x, y, k = 1, round = 0] of A?.s || []) {
      const b = document.createElement('button'), l = document.createElement('button'); b.className = 'sp'; b.innerHTML = '<i></i><b></b>'; b.lastChild.textContent = name; l.className = 'spot'; l.innerHTML = '<b></b><span></span>'; l.firstChild.textContent = name; l.lastChild.textContent = hint;
      b.onclick = () => { if (this.spot === id) this.go(); else this.setSpot(id); }; l.onclick = () => this.setSpot(id); l.ondblclick = () => this.go(); pins.append(b); list.append(l); this.spots.push({ id, b, l, k, round, u: x, v: y, x: 0, y: 0, dx: 0, dy: 0, hw: 40, hh: 15 });
    }
    for (const [x, y] of A?.g || []) { const e = document.createElement('u'); pins.prepend(e); this.spots.push({ gate: true, b: e, u: x, v: y, x: 0, y: 0 }); }
    if (here && A) { const p = seen(A, this.o.here().pos); if (p && p[0] > 0 && p[0] < 1 && p[1] > 0 && p[1] < 1 && !A.s.some((q) => Math.hypot(q[3] - p[0], (q[4] - p[1]) * 0.56) < 0.02)) { const e = document.createElement('em'); e.textContent = 'Du'; pins.insertBefore(e, pins.querySelector('.sp')); this.spots.push({ gate: true, b: e, u: p[0], v: p[1], x: 0, y: 0 }); } }
    this.setSpot(this.spot);
  }
  /** the ways to ride this map: free, a run, a duel */
  setWays() { const l = this.o.ways(this.m), box = $('atKind'); box.textContent = ''; for (const [k, t] of l) { const b = document.createElement('button'); b.textContent = t; b.dataset.k = k; b.onclick = () => this.setWay(k); box.append(b); } this.setWay(l.some(([k]) => k === this.way) ? this.way : 'free'); }
  setWay(k) {
    this.way = k; for (const b of $('atKind').children) b.classList.toggle('on', b.dataset.k === k); const e = $('atRun'), t = this.o.text(k, this.m); e.textContent = t?.[0] || ''; if (t?.[1]) { const b = document.createElement('b'); b.textContent = t[1]; e.append(b); }
    $('atBot').classList.toggle('hide', k !== 'bot'); $('atStart').classList.toggle('hide', this.spots.filter((s) => s.l).length < 2 || !(k === 'free' || (k === 'run' && !this.m.trail))); // a duel and a descent have their own start
  }
  setSpot(id) { this.spot = id; for (const s of this.spots) if (s.l) { s.b.classList.toggle('on', s.id === id); s.l.classList.toggle('on', s.id === id); } }
  /** the picture fills what the text leaves free, its middle in the middle of that part */
  fitPic() {
    const w = this.w, h = this.h, tall = w / h < 1.05, box = this.o.view.box($('atCard')), l = tall ? 0 : box.right, b = tall ? box.top : h, cx = (l + w) / 2, cy = b / 2, s = Math.max((w - cx) * 2, cy * 2 * PIC, tall ? w : 0) / 1600; // s: screen pixels per pixel of a picture 1600 wide
    this.fit = { x: cx - 800 * s, y: cy - 450 * s, s }; const st = this.pic.style; if (this.pic.src.includes('/air_')) { st.left = `${this.fit.x}px`; st.top = `${this.fit.y}px`; st.width = `${1600 * s}px`; st.height = `${900 * s}px`; } else { st.left = st.top = '0'; st.width = '100%'; st.height = '100%'; }
    const svg = $('atTrack'); svg.style.left = `${this.fit.x}px`; svg.style.top = `${this.fit.y}px`; svg.style.width = `${1600 * s}px`; svg.style.height = `${900 * s}px`;
    for (const p of this.spots) { p.x = this.fit.x + p.u * 1600 * s; p.y = this.fit.y + p.v * 900 * s; if (p.l) { p.hw = p.b.lastChild.offsetWidth / 2 + 4; p.dx = 0; p.dy = 0; } }
    const l2 = this.spots.filter((p) => p.l); for (const p of l2) p.y -= 25; spread(l2, 0, 60); for (const p of l2) { p.dx = clamp(p.x + p.dx, l + p.hw + 6, w - p.hw - 6) - p.x; p.dy = clamp(p.y + p.dy, p.x + p.dx + p.hw > w - 142 ? 70 : 18, b - 18) - p.y; p.y += 25; } // not under the button to close
    for (const p of this.spots) { p.b.style.transform = `translate(${p.x}px,${p.y}px)`; if (!p.l) continue; p.b.style.zIndex = 1 + Math.max(0, Math.round(p.y + p.dy)); p.b.lastChild.style.transform = `translate(-50%,-50%) translate(${p.dx}px,${p.dy - 25}px)`; stalk(p.b.firstChild, p.dx, p.dy - 25, 0); }
  }
  leave(now = false) { this.id = null; this.tk = null; this.el.classList.remove('there', 'seen'); if (now) this.pic.removeAttribute('src'); }
  back() { if (this.busy) return; if (!this.id) return this.close(); const p = this.pins.find((q) => q.m.id === this.id), at = p ? [p.u, p.v] : onWorld(this.m.at); this.leave(); if (p) this.heat(p.m.id); this.keep(Object.assign(this.v, { x: at[0], y: at[1], k: this.kMin * 6 })); this.move = { t: 0, d: 1.0, from: { ...this.v }, to: this.keep({ x: lerp(at[0], 0.5, 0.3), y: lerp(at[1], 0.45, 0.3), k: this.kMin * (this.o.touch ? 1.2 : 1.12) }) }; }
  async go() {
    if (this.busy) return; if (!this.id) { if (this.hot) this.pick(this.hot); return; } this.busy = true; const g = $('atGo'); g.disabled = true; if (this.id !== this.o.now().id) { g.lastChild.textContent = 'Lade …'; this.bar.parentNode.classList.add('on'); }
    try { await this.o.go(this.id, this.spot, this.way); } finally { this.busy = false; g.disabled = false; g.lastChild.textContent = 'Losfahren'; this.bar.parentNode.classList.remove('on'); }
  }
  /** the camera of the picture as it stands on the screen: { k, round: how it comes down (main.js, blend; k 0: not at all, there is a roof), pos, f: opening angle, x, y: where the start point is, -1..1 }, or null for rooms */
  dive(spot) {
    const A = this.id && AIR[this.id]; if (!A?.c || !A.d || !this.fit) return null; const p = this.spots.find((q) => q.id === spot) || this.spots[0]; if (!p?.k) return null;
    return { pos: A.c, k: p.k, round: p.round, f: 2 * Math.atan(Math.tan(A.f * RAD / 2) * this.h / (900 * this.fit.s)) / RAD, x: p.x / this.w * 2 - 1, y: 1 - p.y / this.h * 2 };
  }

  // ---- every picture
  tick = () => {
    if (!this.on) return; requestAnimationFrame(this.tick); const n = performance.now(), dt = Math.min(0.05, (n - this.last) / 1000); this.last = n; const v = this.v, M = this.move;
    if (M) { M.t = Math.min(1, M.t + dt / M.d); const e = ease(M.t), k = Math.exp(lerp(Math.log(M.from.k), Math.log(M.to.k), e)), s = Math.abs(M.to.k - M.from.k) < 1 ? e : (1 / M.from.k - 1 / k) / (1 / M.from.k - 1 / M.to.k); v.k = k; v.x = lerp(M.from.x, M.to.x, s); v.y = lerp(M.from.y, M.to.y, s); this.to = { ...this.keep(v) }; if (M.t >= 1) this.move = null; }
    else {
      if (!this.ptr.size && Math.hypot(...this.fast) > 6) { const f = Math.exp(-dt * 4.5); this.to.x -= this.fast[0] * dt / v.k; this.to.y -= this.fast[1] * dt / v.k * ASPECT; this.fast = this.fast.map((q) => q * f); }
      this.keep(this.to); const e = 1 - Math.exp(-dt * 11); v.k = Math.exp(lerp(Math.log(v.k), Math.log(this.to.k), e)); v.x += (this.to.x - v.x) * e; v.y += (this.to.y - v.y) * e; this.keep(v);
    }
    const still = this.was && Math.abs(v.x - this.was[0]) + Math.abs(v.y - this.was[1]) < 1e-6 && Math.abs(v.k / this.was[2] - 1) < 1e-5 && this.was[3] === this.w; if (still && !(this.settle > 0)) return; this.was = [v.x, v.y, v.k, this.w]; if (still) this.settle--; else this.settle = 40;
    const ox = this.w / 2 - v.x * v.k, oy = this.h / 2 - v.y * v.k / ASPECT; this.img.style.transform = `translate(${ox.toFixed(2)}px,${oy.toFixed(2)}px) scale(${(v.k / this.iw).toFixed(6)})`; if (this.el.classList.contains('seen')) return;
    const names = v.k > (this.o.touch ? 1250 : 900); for (const p of this.pins) { p.x = ox + p.u * v.k; p.y = oy + p.v * v.k / ASPECT; p.hw = names ? Math.max(p.R + 5, p.lw / 2 + 5) : p.R + 3; p.hh = p.R + (names ? 11 : 3); p.y -= p.R + 16; } spread(this.pins); $('atPins').classList.toggle('bare', !names);
    for (const p of this.pins) { p.y += p.R + 16; let top = 1; for (const [a, b, y] of this.tops) if (p.x + p.dx > a - p.R - 4 && p.x + p.dx < b + p.R + 4) top = Math.max(top, y); const dy = Math.max(p.dy - p.R - 16, p.y > 0 ? top + p.R * (p.m.id === this.hot ? 1.36 : 1) + 5 - p.y : -1e9); p.b.style.transform = `translate(${p.x.toFixed(2)}px,${p.y.toFixed(2)}px)`; p.hd.style.transform = `translate(${p.dx.toFixed(2)}px,${dy.toFixed(2)}px)`; const cx = p.x + p.dx, half = p.lw / 2 + 8, lx = p.dx + (cx > -p.R && cx < this.w + p.R ? Math.max(half, Math.min(this.w - half, cx)) - cx : 0); p.lb.style.transform = `translate(-50%,0) translate(${lx.toFixed(2)}px,${(dy + p.R + 3).toFixed(2)}px)`; stalk(p.st, p.dx, dy, p.R); p.b.style.zIndex = Math.round(p.y); p.dy = dy + p.R + 16; }
  };
  /** what lies at the top of the screen: a pin underneath stands a little lower instead */
  heads() { this.tops = [...this.el.querySelectorAll('#atHead .logo, #atMode, #atClose')].map((e) => this.o.view.box(e)).filter((b) => b.right > b.left).map((b) => [b.left, b.right, b.bottom]); }
  turned() { if (!this.on) return; this.heads(); this.keep(this.v); this.keep(this.to); this.settle = 40; this.was = null; if (this.id) this.fitPic(); }
  key(e) {
    const c = e.code; if (c === 'Escape' || c === 'KeyM' || c === 'KeyP') { e.preventDefault(); if (!e.repeat) { if (c === 'Escape') this.back(); else if (!this.busy) this.close(); } return; } if (c === 'Enter' || c === 'Space') { e.preventDefault(); if (!e.repeat) this.go(); return; }
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1], KeyA: [-1, 0], KeyD: [1, 0], KeyW: [0, -1], KeyS: [0, 1] }[c]; if (!d) { if (e.key === '+' || e.key === '-') this.zoom(e.key === '+' ? 1.5 : 1 / 1.5); return; } e.preventDefault(); if (this.busy) return;
    if (this.id) { const l = this.spots.filter((s) => s.l), i = l.findIndex((s) => s.id === this.spot); if (l.length) this.setSpot(l[(i + (d[0] + d[1] > 0 ? 1 : l.length - 1)) % l.length].id); return; }
    const h = this.pins.find((p) => p.m.id === this.hot) || this.pins[0]; let best = null, bc = 1e9; for (const p of this.pins) { const x = (p.u - h.u) * ASPECT, y = p.v - h.v, a = x * d[0] + y * d[1], b = Math.abs(x * d[1]) + Math.abs(y * d[0]); if (p === h || a <= 0.01) continue; const q = a + b * 2.2; if (q < bc) { bc = q; best = p; } }
    if (best) { this.heat(best.m.id); const t = this.to, a = this.w * 0.32 / t.k, b = this.h * 0.28 / t.k * ASPECT; t.x = clamp(t.x, best.u - a, best.u + a); t.y = clamp(t.y, best.v - b, best.v + b); this.keep(t); this.move = null; }
  }
}
const place = (m) => (m.land ? `${m.where}, ${m.land}` : m.where);
/** the thin line from a pin to its point on the ground */
function stalk(e, dx, dy, r) { const l = Math.hypot(dx, dy); e.style.width = `${Math.max(0, l - r).toFixed(1)}px`; e.style.transform = `rotate(${Math.atan2(dy, dx).toFixed(4)}rad)`; }
/** where a point of the place is in its picture from above, 0..1 */
export function seen(A, [x, y, z]) {
  const f = A.l.map((q, i) => q - A.c[i]), n = Math.hypot(...f), F = f.map((q) => q / n), rl = Math.hypot(F[0], F[2]), R = [-F[2] / rl, 0, F[0] / rl], U = [R[1] * F[2] - R[2] * F[1], R[2] * F[0] - R[0] * F[2], R[0] * F[1] - R[1] * F[0]], d = [x - A.c[0], y - A.c[1], z - A.c[2]], dot = (p) => p[0] * d[0] + p[1] * d[1] + p[2] * d[2], w = dot(F), t = Math.tan(A.f * RAD / 2);
  return w < 1 ? null : [0.5 + dot(R) / w / t / PIC / 2, 0.5 - dot(U) / w / t / 2];
}
