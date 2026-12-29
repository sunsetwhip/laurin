// The best run rides along: during a run every pose is kept, and when the run becomes the record, the next one has a see-through rider beside it.
import * as THREE from 'three';
import { Rig } from './rig.js';
import { getDetail, setDetail } from './body.js';
import { Clip, N, X, QUATS, TURN, hold, strike } from './record.js';
import { tagSprite } from './party.js';

const KEY = 'sunsetwhip.geist.', V = 2, M = N + 1, MAX = 2600, WIDE = new Set([0, 1, 2, X.wheel]); // V: goes up when a map is rebuilt; M: the last value of a pose is its time
const fine = (c) => (c === N ? 1000 : WIDE.has(c) ? 512 : c >= X.vel && c < X.vel + 3 ? 64 : 1024);
const flow = async (b, S) => new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(S)).arrayBuffer());

/** n poses as text: every value as steps over time, its four bytes apart, so that whatever stands still costs nothing */
export async function fold(D, n) {
  const z = n * M, out = new Uint8Array(z * 4); let o = 0;
  for (let c = 0; c < M; c++) { const q = fine(c); let p = 0; for (let i = 0; i < n; i++, o++) { const v = Math.round(D[i * M + c] * q), d = v - p, e = (d << 1) ^ (d >> 31); p = v; out[o] = e; out[o + z] = e >>> 8; out[o + z * 2] = e >>> 16; out[o + z * 3] = e >>> 24; } }
  const b = await flow(out, new CompressionStream('deflate-raw')); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s);
}
export async function unfold(s, n) {
  const z = n * M, b = await flow(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)), new DecompressionStream('deflate-raw')); if (b.length !== z * 4) return null; const D = new Float32Array(z); let o = 0;
  for (let c = 0; c < M; c++) { const q = fine(c); let p = 0; for (let i = 0; i < n; i++, o++) { const e = b[o] | (b[o + z] << 8) | (b[o + z * 2] << 16) | (b[o + z * 3] << 24); p += (e >>> 1) ^ -(e & 1); D[i * M + c] = p / q; } }
  return D;
}
/** gives back what the stored rides take up: the player's own save goes first */
const keyOf = (map) => KEY + map + (/^dh_(chile|maroc)$/.test(map) ? '.3' : /^dh_/.test(map) ? '.2' : ''); // the downhill tracks were made longer, two of them were rebuilt after that: an older ride would leave the track
export function dropRides() { try { for (const k of Object.keys(localStorage)) if (k.startsWith(KEY)) localStorage.removeItem(k); } catch {} }

// ---- how he looks: pale light, strongest at the rim, and nothing of what lies behind the outer skin
const K = { value: 0 }, PRE = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true }), MIST = new THREE.MeshStandardMaterial({ color: 0x9fe4ff, transparent: true, depthWrite: false });
MIST.defines.NO_BLOB = 1; MIST.onBeforeCompile = (s) => { s.uniforms.uK = K; s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform float uK;').replace('#include <opaque_fragment>', 'float rim = 1.0 - abs(dot(normalize(vNormal), normalize(vViewPosition))); rim *= rim; gl_FragColor = vec4(mix(vec3(0.5, 1.5, 2.3), vec3(2.6, 3.4, 3.8), rim), (0.3 + 0.6 * rim) * uK);'); };
function veil(root, plain) {
  const l = []; root.traverse((o) => { if (o.isMesh) l.push(o); });
  for (const m of l) {
    const a = [m.material].flat(); m.castShadow = m.receiveShadow = false; if (a.some((q) => q.transparent || q.alphaTest > 0 || q.alphaMap)) { m.visible = false; continue; } m.material = plain ? THIN : MIST; m.renderOrder = 21; if (plain) continue;
    const t = m.isSkinnedMesh ? new THREE.SkinnedMesh(m.geometry, PRE) : new THREE.Mesh(m.geometry, PRE); if (m.isSkinnedMesh) t.bind(m.skeleton, m.bindMatrix); if (m.morphTargetInfluences) t.morphTargetInfluences = m.morphTargetInfluences; t.position.copy(m.position); t.quaternion.copy(m.quaternion); t.scale.copy(m.scale); t.frustumCulled = m.frustumCulled; t.renderOrder = 20; m.parent.add(t); // first only its depth
  }
}
const THIN = MIST.clone(); THIN.depthWrite = true; THIN.defines.NO_BLOB = 1; THIN.onBeforeCompile = MIST._obc;

export class BestRide {
  /** h: { scene, camera, plain, warm(group), look() } */
  constructor(h) { this.h = h; this.mem = new Map(); this.rig = null; this.ride = null; this.now = null; this.t = 0; this.v = new Float32Array(M); this.sig = ''; this.ready = false; }
  async load(map) {
    if (this.mem.has(map)) return this.mem.get(map); let r = null;
    try { const q = JSON.parse(localStorage.getItem(keyOf(map)) || 'null'); if (q?.v === V && q.n > 8 && q.n <= MAX && typeof q.d === 'string') { const D = await unfold(q.d, q.n); if (D) r = { n: q.n, D, p: q.p, s: q.s }; } } catch (e) { console.warn('geist', e?.message || e); }
    this.mem.set(map, r); return r;
  }
  has(map) { try { return !!this.mem.get(map) || !!localStorage.getItem(keyOf(map)); } catch { return false; } }
  /** a run begins. on: the best one is to be seen */
  begin(map, on) {
    this.hide(); this.now = { map, n: 0, D: new Float32Array(400 * M), p: [], last: -1, at: 0 }; this.t = 0; this.ride = null; const me = this.now;
    if (on) this.load(map).then((r) => { if (this.now === me && r) { this.dress(); this.ride = r; } });
  }
  dress() {
    const look = this.h.look(), sig = JSON.stringify([look.mode, look.head, look.hoodie, look.shorts, look.pack]); if (this.rig && sig === this.sig) return; this.sig = sig; this.ready = false;
    if (!this.rig) { this.rig = new Rig(); this.rig.fine = false; this.h.scene.add(this.rig.root); } const d = getDetail(); setDetail(Math.max(d, 1.9)); this.rig.build(look); setDetail(d); veil(this.rig.root, this.h.plain);
    this.tag ??= tagSprite('Dein Rekord', '#9fe4ff'); this.tag.material.opacity = 0; this.rig.root.add(this.tag); this.rig.root.visible = false; this.h.warm(this.rig.root).then(() => { this.ready = true; });
  }
  /** once per picture while the run lasts. go: the clock is running */
  tick(dt, go, rig, pl, pts) {
    const q = this.now; if (!q) return;
    if (go) {
      if (this.t >= q.at && q.n < MAX) { q.at = Math.max(q.at + 0.1, this.t + 0.05); if ((q.n + 1) * M > q.D.length) { const D = new Float32Array(q.D.length * 2); D.set(q.D); q.D = D; }
        const v = hold(rig, pl), o = q.n * M, D = q.D, L = o - M; if (q.n) for (const c of QUATS) if (v[c] * D[L + c] + v[c + 1] * D[L + c + 1] + v[c + 2] * D[L + c + 2] + v[c + 3] * D[L + c + 3] < 0) for (let k = 0; k < 4; k++) v[c + k] = -v[c + k];
        D.set(v, o); D[o + N] = this.t; q.n++; }
      if (pts !== q.last) { q.last = pts; q.p.push([Math.round(this.t * 100) / 100, pts]); }
      this.t += dt;
    }
    this.show(dt, pl.pos);
  }
  /** what the best run had scored by now, or null */
  get points() { const r = this.ride; if (!r || !Array.isArray(r.p)) return null; let v = 0; for (const [t, p] of r.p) if (t <= this.t) v = p; else break; return +v || 0; }
  show(dt, at) {
    const r = this.ride, g = this.rig; if (!g) return; const D = r?.D, n = r?.n, end = r ? D[(n - 1) * M + N] : 0; if (!r || !this.ready || this.t > end + 0.3) { g.root.visible = false; return; }
    const T = (this.T ??= new Float64Array(MAX)); if (this.Tof !== r) { this.Tof = r; this.i = 0; for (let i = 0; i < n; i++) T[i] = D[i * M + N]; } let i = this.i; if (this.t < T[i]) i = 0; while (i < n - 2 && T[i + 1] <= this.t) i++; this.i = i;
    let u = Math.min(1, Math.max(0, (this.t - T[i]) / (T[i + 1] - T[i]))); const a = i * M, b = a + M, v = this.v, far = Math.hypot(D[b] - D[a], D[b + 1] - D[a + 1], D[b + 2] - D[a + 2]), me = { T, n };
    if (far > 1.6 + Math.hypot(D[a + X.vel], D[a + X.vel + 1], D[a + X.vel + 2]) * (T[i + 1] - T[i]) * 1.8) u = u < 0.5 ? 0 : 1; // put back or on the lift: no gliding there
    for (let c = 0; c < N; c++) v[c] = u === 0 ? D[a + c] : u === 1 ? D[b + c] : Clip.prototype.curve.call(me, D, M, c, i, u); { const w = D[a + X.wheel]; let e = D[b + X.wheel]; if (e - w > TURN / 2) e -= TURN; else if (w - e > TURN / 2) e += TURN; v[X.wheel] = w + (e - w) * u; }
    const c = this.h.camera.position, fade = (d, d0, d1) => Math.min(1, Math.max(0, (d - d0) / (d1 - d0))), k = fade(Math.hypot(v[0] - at.x, v[1] - at.y, v[2] - at.z), 0.8, 2.4) * fade(Math.hypot(v[0] - c.x, v[1] + 0.9 - c.y, v[2] - c.z), 1.4, 3); // nobody rides inside of me or right in front of the camera
    K.value = k; this.tag.material.opacity = k; g.root.visible = k > 0.02; if (g.root.visible) strike(g, v, dt);
  }
  hide() { if (this.rig) this.rig.root.visible = false; }
  end() { this.hide(); this.now = null; this.ride = null; }
  /** this run is the new record */
  keep(score) {
    const q = this.now; if (!q || q.n < 9) return; const D = q.D.slice(0, q.n * M), r = { n: q.n, D, p: q.p, s: score }; this.mem.set(q.map, r); if (!globalThis.CompressionStream) return;
    fold(D, q.n).then((d) => { const s = JSON.stringify({ v: V, n: q.n, p: q.p, s: score, d }); try { localStorage.setItem(keyOf(q.map), s); } catch { dropRides(); try { localStorage.setItem(keyOf(q.map), s); } catch {} } }).catch((e) => console.warn('geist', e?.message || e));
  }
}
