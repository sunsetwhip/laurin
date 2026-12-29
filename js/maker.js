// The creative mode: pieces are put on an empty plaza, moved, turned and tried out at once. What stands there is a list (park.js, PIECES);
// after every change the park alone is built again, in its real look.
import * as THREE from 'three';
import * as P from './park.js';
import { clamp } from './noise.js';

const $ = (id) => document.getElementById(id), D = Math.PI / 12, SIZE = ['Klein', 'Mittel', 'Gross'];
export const STARTER = [[1, 2, -54, 0, 18], [1, 2, 54, 0, 6], [0, 1, -2, -20, 6], [4, 1, -6, 14, 6], [11, 0, -6, 14, 6], [8, 1, 30, 28, 6], [6, 1, -28, -36, 6], [1, 1, -34, 39, 0], [10, 1, 24, -36, 6], [9, 1, -34, 20, 0]];
const wrap = (t) => ((t % 24) + 24) % 24;
const apart = (a, b) => { for (const [q, r] of [[a, b], [b, a]]) for (let i = 0; i < 2; i++) { const nx = q[i + 1][1] - q[i][1], nz = q[i][0] - q[i + 1][0], s = (l) => { const v = l.map(([x, z]) => x * nx + z * nz); return [Math.min(...v), Math.max(...v)]; }, A = s(q), B = s(r); if (A[1] <= B[0] + 1e-6 || B[1] <= A[0] + 1e-6) return true; } return false; };
const within = (c, x, z, m) => { for (let i = 0; i < 4; i++) { const [ax, az] = c[i], [bx, bz] = c[(i + 1) % 4], l = Math.hypot(bx - ax, bz - az) || 1; if (((bx - ax) * (z - az) - (bz - az) * (x - ax)) / l > m) return false; } return true; };

/** h: { camera, scene, view, build(list), saved(list), ride(), done(), toast(a, b), parks() -> { list, i }, pick(i), fresh(), remove(i), rename(n), add(code) } */
export class Maker {
  constructor(h) {
    Object.assign(this, { h, on: false, list: [], sel: -1, past: [], drag: null, dirty: false, cost: 20, last: 0, now: { x: 0, z: 0, d: 46, a: 0.5, p: 0.72 }, to: { x: 0, z: 0, d: 40, a: 0.35, p: 0.82 }, fingers: new Map(), held: {} });
    const g = this.mark = new THREE.Group(), line = (c) => new THREE.LineLoop(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(c * 3), 3)), new THREE.LineBasicMaterial({ color: 0x9dffb8, depthTest: false, transparent: true, fog: false, toneMapped: false })); g.visible = false;
    this.rim = [line(4), line(4), line(4)]; this.tip = line(3); g.add(...this.rim, this.tip); for (const o of g.children) { o.frustumCulled = false; o.renderOrder = 6; } h.scene.add(g);
    { const b = P.MAPS.find((m) => m.make).bounds, v = []; for (let x = b.x0; x <= b.x1; x += 2) v.push(x, 0.012, b.z0, x, 0.012, b.z1); for (let z = b.z0; z <= b.z1; z += 2) v.push(b.x0, 0.012, z, b.x1, 0.012, z);
      this.grid = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(v, 3)), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.16, depthWrite: false })); this.grid.visible = false; h.scene.add(this.grid); }
    this.palette(); this.pointer(); $('mkRide').onclick = () => h.ride(); $('mkDone').onclick = () => h.done(); $('mkUndo').onclick = () => this.undo(); $('mkTurn').onclick = () => this.turn(3); $('mkFine').onclick = () => this.turn(1); $('mkSize').onclick = () => this.size(); $('mkCopy').onclick = () => this.copy(); $('mkDel').onclick = () => this.del();
    $('mkMine').onclick = () => { $('mkParks').classList.toggle('hide'); this.parks(); }; $('mkNew').onclick = () => { h.fresh(); this.parks(); }; $('mkShare').onclick = (e) => { const b = e.currentTarget, t = b.textContent; (navigator.clipboard?.writeText(`SW1.${P.packPark(this.list)}`) ?? Promise.reject()).then(() => { b.textContent = 'Code kopiert'; }, () => { b.textContent = 'Geht hier nicht'; }).then(() => setTimeout(() => { b.textContent = t; }, 1600)); };
    const inp = $('mkIn'), nm = $('mkName'); for (const e of [inp, nm]) { e.onkeyup = (q) => q.stopPropagation(); e.onkeydown = (q) => { q.stopPropagation(); if (q.key === 'Enter') { q.preventDefault(); e.blur(); if (e === inp) load(); } }; }
    const load = () => { const l = P.readPark(inp.value); if (!l.length) { h.toast('Das ist kein Park-Code', 'Kopier den ganzen Code deines Freundes'); return; } inp.value = ''; h.add(l); this.parks(); }; $('mkLoad').onclick = load; nm.onchange = () => { h.rename(nm.value); nm.value = h.parks().list[h.parks().i].n; };
  }
  palette() {
    const bar = $('mkBar'); P.PIECES.forEach((q, k) => {
      const b = document.createElement('button'), c = document.createElement('canvas'), n = document.createElement('b'), g = c.getContext('2d'), f = P.foot(k, 1), W = (c.width = 148), H = (c.height = 76), L = f[1] - f[0], s = Math.min((W - 16) / L, 24), X = (u) => W / 2 + (u - (f[0] + f[1]) / 2) * s, low = Math.min(...f.side), Y = (y) => H - 14 + low * s * 0.9 - y * s; n.textContent = q.name;
      g.lineJoin = g.lineCap = 'round'; g.beginPath(); g.moveTo(X(f[0]), Y(0)); f.side.forEach((y, i) => g.lineTo(X(f[0] + L * i / 72), Y(y))); g.lineTo(X(f[1]), Y(0)); if (low >= 0) { g.closePath(); const G = g.createLinearGradient(0, 8, 0, H); G.addColorStop(0, '#9fe9c0'); G.addColorStop(1, '#3a8f8a'); g.fillStyle = G; g.fill(); } g.strokeStyle = '#e9fff2'; g.lineWidth = 3; if (!f.bar || f.side.some((y) => y > 0.05)) g.stroke();
      if (f.bar) { g.strokeStyle = '#ffd27a'; g.lineWidth = 4; g.beginPath(); f.bar.forEach(([u, y], i) => g[i ? 'lineTo' : 'moveTo'](X(u), Y(y))); if (!f.side.some((y) => y > 0.05)) for (const t of [0.12, 0.88]) { const u = f[0] + L * t; g.moveTo(X(u), Y(0)); g.lineTo(X(u), Y(f.bar[0][1])); } g.stroke(); }
      b.append(c, n); bar.append(b); b.onpointerdown = (e) => { if (e.button) return; this.fresh = { k, id: e.pointerId, x: e.clientX, y: e.clientY, b }; try { b.releasePointerCapture(e.pointerId); } catch {} }; b.onclick = () => { if (!this.skip) this.put(k); this.skip = false; };
    });
    addEventListener('pointermove', (e) => { const f = this.fresh; if (!f || f.id !== e.pointerId || !this.on || e.pointerType === 'touch') return; if (Math.hypot(e.clientX - f.x, e.clientY - f.y) < 14 || e.target.closest?.('#mkBar')) return; this.fresh = null; this.skip = true; setTimeout(() => { this.skip = false; }, 400); const q = this.ground(e); if (q && this.put(f.k, q)) { this.drag = { id: e.pointerId, i: this.sel, gx: 0, gz: 0 }; try { $('mkPad').setPointerCapture(e.pointerId); } catch {} } });
    addEventListener('pointerup', () => { this.fresh = null; });
  }

  // ---- open and close
  open(list) { this.on = true; this.list = list.map((p) => p.slice()); this.past = []; this.sel = -1; this.grid.visible = true; $('maker').classList.remove('hide'); $('mkParks').classList.add('hide'); const c = this.h.camera.position; Object.assign(this.now, { x: c.x * 0.5, z: c.z * 0.5, d: 24, a: this.to.a + 0.4, p: 0.5 }); this.ui(); }
  close() { this.on = false; this.flush(); this.mark.visible = this.grid.visible = false; $('maker').classList.add('hide'); this.fingers.clear(); this.drag = null; this.held = {}; }
  /** another park is on the table */
  show(list) { this.list = list.map((p) => p.slice()); this.past = []; this.sel = -1; this.dirty = true; this.last = 0; this.ui(); }
  ui() {
    const p = this.list[this.sel], n = this.list.length, s = this.h.parks(); $('mkTools').classList.toggle('hide', !p); if (p) { $('mkWhat').textContent = P.PIECES[p[0]].name; $('mkSize').textContent = `Grösse: ${SIZE[p[1]]}`; } $('mkCount').textContent = `${n} / ${P.MOST} Teile`; $('mkUndo').disabled = !this.past.length; $('mkTitle').textContent = s.list[s.i]?.n ?? 'Dein Park'; $('mkTip').classList.toggle('hide', !!p || n > 14); this.frameMark();
  }
  parks() {
    const box = $('mkRows'), { list, i } = this.h.parks(); box.textContent = ''; $('mkName').value = list[i].n;
    list.forEach((q, k) => { const r = document.createElement('div'), b = document.createElement('b'), n = document.createElement('span'), o = document.createElement('button'), x = document.createElement('button'); r.className = `ptf${k === i ? ' on' : ''}`; b.textContent = q.n; n.textContent = `${P.readPark(q.c).length} Teile`; o.className = 'chip'; o.textContent = k === i ? 'Offen' : 'Öffnen'; o.disabled = k === i; o.onclick = () => { this.h.pick(k); this.parks(); };
      x.className = 'x'; x.textContent = '×'; x.setAttribute('aria-label', 'Park löschen'); x.onclick = () => { if (x.dataset.sure) { this.h.remove(k); this.parks(); } else { x.dataset.sure = 1; x.textContent = 'Löschen?'; } }; r.append(b, n, o); if (list.length > 1) r.append(x); box.append(r); });
    $('mkNew').disabled = list.length >= 8;
  }

  // ---- changing things
  keep() { this.past.push(JSON.stringify(this.list)); if (this.past.length > 80) this.past.shift(); }
  changed() { this.dirty = true; this.ui(); }
  undo() { const l = this.past.pop(); if (!l) return; this.list = JSON.parse(l); this.sel = -1; this.changed(); }
  put(k, at) {
    if (this.list.length >= P.MOST) { this.h.toast('Der Park ist voll', `Höchstens ${P.MOST} Teile`); return false; } this.keep(); const t = wrap(Math.round(this.to.a / D / 6) * 6 + (k === 1 ? 0 : 6)), mk = (x, z) => P.inside([k, 1, Math.round(x * 2), Math.round(z * 2), t]); let p = mk(at?.[0] ?? this.to.x, at?.[1] ?? this.to.z);
    if (!at) { const C = this.list.map((q) => P.corners(q)); find: for (let r = 0; r < 30; r += 1.5) for (let i = 0; i < (r ? 14 : 1); i++) { const q = mk(this.to.x + Math.cos(i * 0.4488) * r, this.to.z + Math.sin(i * 0.4488) * r), c = P.corners(q); if (C.every((o) => apart(c, o))) { p = q; break find; } } }
    this.list.push(p); this.sel = this.list.length - 1; this.changed(); return true;
  }
  turn(n) { const p = this.list[this.sel]; if (!p) return; this.keep(); p[4] = wrap(p[4] + n); this.list[this.sel] = P.inside(p); this.changed(); }
  size() { const p = this.list[this.sel]; if (!p) return; this.keep(); p[1] = (p[1] + 1) % 3; this.list[this.sel] = P.inside(p); this.changed(); }
  copy() { const p = this.list[this.sel]; if (!p) return; const at = P.corners(p), w = Math.hypot(at[1][0] - at[2][0], at[1][1] - at[2][1]) + 0.5, a = p[4] * D; const at2 = [1, -1].map((s) => P.inside([p[0], p[1], Math.round(p[2] + s * Math.cos(a) * w * 2), Math.round(p[3] - s * Math.sin(a) * w * 2), p[4]])), far = (q) => Math.hypot(q[2] - p[2], q[3] - p[3]); if (this.put(p[0])) { this.list[this.sel] = far(at2[1]) > far(at2[0]) + 1 ? at2[1] : at2[0]; this.changed(); } } // to the side with more room
  del() { if (this.sel < 0) return; this.keep(); this.list.splice(this.sel, 1); this.sel = -1; this.changed(); }
  shift(x, z) { const p = this.list[this.sel]; if (!p) return; this.keep(); p[2] += x; p[3] += z; this.list[this.sel] = P.inside(p); this.changed(); }
  key(e, down = true) {
    const k = e.code; if (!down) { delete this.held[k]; return; } if (/^(Key[WASD]|Arrow)/.test(k)) { e.preventDefault(); if (this.sel >= 0 && /^Arrow/.test(k)) { const a = Math.round(this.to.a / (Math.PI / 2)) * Math.PI / 2, u = k === 'ArrowUp' ? 1 : k === 'ArrowDown' ? -1 : 0, v = k === 'ArrowLeft' ? 1 : k === 'ArrowRight' ? -1 : 0; this.shift(Math.round(Math.sin(a) * u + Math.cos(a) * v), Math.round(Math.cos(a) * u - Math.sin(a) * v)); } else if (!e.repeat) this.held[k] = true; return; }
    if (e.repeat && k !== 'KeyZ') return; const m = e.ctrlKey || e.metaKey; if (k === 'KeyE' || k === 'KeyR') this.turn(e.shiftKey ? 1 : 3); else if (k === 'KeyQ') this.turn(e.shiftKey ? -1 : -3); else if (k === 'KeyZ' || k === 'KeyY') { if (m || k === 'KeyZ') { e.preventDefault(); this.undo(); } } else if (k === 'Delete' || k === 'Backspace' || k === 'KeyX') { e.preventDefault(); this.del(); } else if (k === 'KeyC' && !m) this.copy(); else if (k === 'KeyG' || k === 'KeyF') this.size(); else if (k === 'Enter') this.h.ride(); else if (k === 'Escape') { if (!$('mkParks').classList.contains('hide')) $('mkParks').classList.add('hide'); else if (this.sel >= 0) { this.sel = -1; this.ui(); } else this.h.done(); }
  }

  // ---- pointing at things
  ray(e) { const V = this.h.view, [x, y] = V.at(e), c = this.h.camera; const d = new THREE.Vector3(x / V.w * 2 - 1, 1 - y / V.h * 2, 0.5).unproject(c).sub(c.position).normalize(); return [c.position, d]; }
  ground(e) { const [o, d] = this.ray(e); if (d.y > -0.02) return null; const t = -o.y / d.y; return [o.x + d.x * t, o.z + d.z * t]; }
  find(e) {
    const [o, d] = this.ray(e); if (d.y > -0.02) return -1; const T = -o.y / d.y, spots = []; for (let t = Math.max(0, (o.y - 4) / -d.y); t < T; t += 0.12) { const x = o.x + d.x * t, z = o.z + d.z * t; if (o.y + d.y * t < P.heightAt(x, z)) { spots.push([x, z]); break; } } spots.push([o.x + d.x * T, o.z + d.z * T]);
    for (const [x, z] of spots) { let b = -1, q = 1e9; this.list.forEach((p, i) => { const r = P.PIECES[p[0]].rank, c = P.corners(p), f = P.foot(p[0], p[1]), v = (f[1] - f[0]) * (f[3] - f[2] + 0.5) - r * 1000; if (v < q && within(c, x, z, r === 3 ? 0.7 : 0.25)) { q = v; b = i; } }); if (b >= 0) return b; } return -1;
  }
  pointer() {
    const pad = $('mkPad'), F = this.fingers, T = this.to; pad.oncontextmenu = (e) => e.preventDefault();
    pad.onpointerdown = (e) => {
      if (document.activeElement?.blur) document.activeElement.blur(); $('mkParks').classList.add('hide'); try { pad.setPointerCapture(e.pointerId); } catch {} const at = this.h.view.at(e); F.set(e.pointerId, { x: at[0], y: at[1], sx: at[0], sy: at[1] }); if (F.size > 1) { this.drag = null; return; } const orbit = e.button === 2 || e.button === 1 || e.altKey; if (orbit) { this.drag = { id: e.pointerId, orbit: true }; return; }
      const i = this.find(e), g = this.ground(e); if (i >= 0 && g) { const p = this.list[i]; this.sel = i; this.drag = { id: e.pointerId, i, gx: p[2] / 2 - g[0], gz: p[3] / 2 - g[1], wait: true }; this.ui(); } else this.drag = { id: e.pointerId, pan: g, moved: false };
    };
    pad.onpointermove = (e) => {
      const f = F.get(e.pointerId), d = this.drag; if (!f && !(d && d.id === e.pointerId)) return; const [x, y] = this.h.view.at(e), dx = x - (f?.x ?? x), dy = y - (f?.y ?? y);
      if (f && F.size === 2) { const o = [...F.values()].find((q) => q !== f), l0 = Math.hypot(f.x - o.x, f.y - o.y), l1 = Math.hypot(x - o.x, y - o.y), a = Math.atan2(y - o.y, x - o.x) - Math.atan2(f.y - o.y, f.x - o.x); if (l0 > 20 && l1 > 20) T.d = clamp(T.d * l0 / l1, 9, 78); T.a -= Math.atan2(Math.sin(a), Math.cos(a)); this.pan(dx / 2, dy / 2); f.x = x; f.y = y; return; }
      if (f) { f.x = x; f.y = y; } if (!d || d.id !== e.pointerId) return; if (d.orbit) { T.a -= dx * 0.006; T.p = clamp(T.p + dy * 0.005, 0.22, 1.45); return; } if (d.pan !== undefined) { if (f && Math.hypot(x - f.sx, y - f.sy) > 6) d.moved = true; if (d.moved) this.pan(dx, dy); return; }
      if (d.wait && f && Math.hypot(x - f.sx, y - f.sy) < 5) return; const g = this.ground(e), p = this.list[d.i]; if (!g || !p) return; if (d.wait) { d.wait = false; this.keep(); } const q = P.inside([p[0], p[1], Math.round(clamp(g[0] + d.gx, -30, 30) * 2), Math.round(clamp(g[1] + d.gz, -22, 22) * 2), p[4]]); if (q[2] !== p[2] || q[3] !== p[3]) { this.list[d.i] = q; this.changed(); }
    };
    const up = (e) => { const d = this.drag; F.delete(e.pointerId); if (d?.id === e.pointerId) { if (d.pan !== undefined && !d.moved && this.sel >= 0) { this.sel = -1; this.ui(); } this.drag = null; } }; pad.onpointerup = up; pad.onpointercancel = up;
    pad.addEventListener('wheel', (e) => { e.preventDefault(); if (e.shiftKey && this.sel >= 0) { this.turn(e.deltaY + e.deltaX > 0 ? 1 : -1); return; } T.d = clamp(T.d * Math.exp(clamp(e.deltaY, -120, 120) * 0.0014), 9, 78); }, { passive: false });
  }
  pan(dx, dy) { const T = this.to, k = T.d * 1.02 / this.h.view.h, s = Math.sin(T.a), c = Math.cos(T.a), u = dy * k / Math.max(0.35, Math.sin(T.p)), v = dx * k; T.x = clamp(T.x + s * u + c * v, -30, 30); T.z = clamp(T.z + c * u - s * v, -22, 22); }

  // ---- every picture
  frameMark() {
    const p = this.list[this.sel], g = this.mark; g.visible = this.on && !!p; if (!p) return; const c = P.corners(p), mx = p[2] / 2, mz = p[3] / 2, a = p[4] * D, set = (o, l) => { const q = o.geometry.attributes.position; l.forEach(([x, z], i) => q.setXYZ(i, x, 0.05, z)); q.needsUpdate = true; };
    this.rim.forEach((o, i) => set(o, c.map(([x, z]) => { const l = Math.hypot(x - mx, z - mz) || 1, e = 0.22 + i * 0.045; return [x + (x - mx) / l * e, z + (z - mz) / l * e]; }))); const f = P.foot(p[0], p[1]), h = (f[1] - f[0]) / 2 + 0.6, at = (u, v) => [mx + u * Math.sin(a) + v * Math.cos(a), mz + u * Math.cos(a) - v * Math.sin(a)]; set(this.tip, [at(h, -0.55), at(h, 0.55), at(h + 0.9, 0)]);
  }
  flush() { if (!this.dirty) return; this.dirty = false; const t = performance.now(); this.h.build(this.list); this.cost = performance.now() - t; this.last = performance.now(); this.h.saved(this.list); }
  frame(dt) {
    const n = this.now, T = this.to, k = 1 - Math.exp(-dt * 9), H = this.held, u = (H.KeyW || H.ArrowUp ? 1 : 0) - (H.KeyS || H.ArrowDown ? 1 : 0), v = (H.KeyA || H.ArrowLeft ? 1 : 0) - (H.KeyD || H.ArrowRight ? 1 : 0); if (u || v) this.pan(v * dt * this.h.view.h * 0.8, u * dt * this.h.view.h * 0.8);
    if (this.dirty && performance.now() - this.last > Math.max(50, this.cost * (this.drag ? 5 : 1.5))) this.flush(); for (const q of ['x', 'z', 'd', 'a', 'p']) n[q] += (T[q] - n[q]) * k;
    const c = this.h.camera, l = Math.cos(n.p) * n.d; c.position.set(n.x - Math.sin(n.a) * l, Math.sin(n.p) * n.d, n.z - Math.cos(n.a) * l); c.up.set(0, 1, 0); c.lookAt(n.x, 0, n.z); if (Math.abs(c.fov - 50) > 0.01) { c.fov = 50; c.updateProjectionMatrix(); } if (c.view?.enabled) c.clearViewOffset(); c.updateMatrixWorld();
  }
}
