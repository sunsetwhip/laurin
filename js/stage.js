// One place at a time, built next to the running game: the old map stays on screen until the new one is ready to draw.
import * as THREE from 'three';
import { lifts } from './lift.js';
import { scaffold } from './scaffold.js';
import * as P from './park.js';
import { buildPark } from './build.js';
import { buildWorld } from './world.js';
import { ranks, nearFirst } from './rank.js';
import { buildPeople } from './people.js';
import { buildSky, buildLights, setTime, probe, SUN_DIR, SUN_E, SKY_L, DAY, NIGHT, RAIN } from './env.js';
import { batchStatic } from './batch.js';
import { spare, U, bakeGI, bakeFarShadow, bakeShade, shaded, share, wet, MIRROR } from './gfx.js';
import { rainReady } from './rain.js';
import { newUse, evict, usedReady, glade } from './tex.js';
import { ROOM } from './mats.js';
import { LOOKS } from './looks.js';
import { landReady } from './land.js';

// density, then where the haze behind the park begins and ends and how much of it there is
const AIR = { mauer: [0.0012, 80, 1100, 0.42], eis: [0.0009, 70, 1000, 0.3], rom: [0.0007, 90, 1100, 0.18], paris: [0.0008, 90, 900, 0.2], gizeh: [0.0009, 90, 1200, 0.24], santorin: [0.0007, 120, 1500, 0.24], tokio: [0.0011, 60, 700, 0.4] };
const rest = () => new Promise((r) => setTimeout(r, 0));
const KEYS = Object.keys(U), snap = () => Object.fromEntries(KEYS.map((k) => { const v = U[k].value; return [k, v?.clone && !v.isTexture ? v.clone() : v]; }));
export const useU = (u) => { for (const k of KEYS) U[k].value = u[k]; };

export class Stage {
  constructor(renderer, scene, time) { Object.assign(this, { r: renderer, scene, time, now: null, busy: false }); renderer.setOpaqueSort(nearFirst); }
  /** builds map `id`; step(percent, text) is called between parts. Returns the world, not yet shown. */
  async build(id, tod, Q, step0 = () => {}) {
    let last = performance.now(), nm = 'start'; const step = (p, t) => { const n = performance.now(); (this.log ??= []).push(`${nm} ${Math.round(n - last)}`); last = n; nm = t; return step0(p, t); };
    const old = snap(), home = () => useU(this.now?.u || old), r = this.r, w = { id, root: new THREE.Group(), work: new THREE.Scene(), Q };
    if (P.MAPS?.find?.((m) => m.id === id)?.theme === 'city') await rainReady();
    newUse(); const late = /^(dh|bike)/.test(id) && await landReady(); if (P.MAP.id !== id || this.now || late) P.loadMap(id);
    setTime(P.MAP.theme === 'eis' ? 'polar' : P.MAP.theme === 'tokio' ? 'night' : P.MAP.theme === 'city' ? 'rain' : P.MAP.theme === 'forest' || id === 'dh_wald' ? 'grove' : tod); const air = AIR[P.MAP.theme]; if (!P.TRAIL && P.MAP.theme !== 'dirt') { U.uHazeP.value.x = air?.[0] ?? 0.0017; U.uHazeP.value.y = 0.0045; if (RAIN) U.uHazeP.value.set(0.0105, 0.058, 0.95, 6); } else { U.uHazeP.value.x = 0.00072; U.uHazeP.value.y = 0.0026; } w.dir = SUN_DIR.clone(); w.day = DAY; w.night = NIGHT; w.rain = RAIN; const mine = snap(); home();
    const { root, work } = w; work.add(root); { const wide = P.TRAIL || P.MAP.theme === 'dirt'; work.fog = wide ? new THREE.Fog(0, 140, 1500) : new THREE.Fog(0, air?.[1] ?? 45, air?.[2] ?? (P.MAP.theme === 'city' ? 420 : 330)); work.fog.color.setRGB(wide ? 0.26 : air?.[3] ?? (RAIN ? 0.7 : 0.55), 0, 0); if (RAIN) { work.fog.near = 50; work.fog.far = 330; } } // red: how much haze lies behind near .. far (gfx.js)
    await step(12, 'Himmel');
    w.sky = buildSky(work, r, this.time, Q === 'low'); w.sun = buildLights(Q); mine.uSunD = w.sun.shadow.map.depthTexture; mine.uPen.copy(U.uPen.value); work.add(w.sun, w.sun.target); w.env = w.sky.userData.env; work.environment = w.env.texture;
    await step(18, 'Skatepark'); buildPark(P.MAP.make ? w.park = new THREE.Group() : root, Q); const put = P.SOLIDS.length;
    await step(34, P.MAP.where); const info = buildWorld(root, this.time, Q); lifts(root); scaffold(root, this.time, Q); w.indoor = !!info.indoor; w.ticks = info.ticks || []; w.cheer = info.cheer; const T = P.TRAIL; w.dim = !!info.dome; const D = P.MAP.theme === 'dirt';
    if (Q === 'low') root.traverse((o) => { if (o.isInstancedMesh && !o.customDepthMaterial) o.castShadow = false; });
    if (RAIN) wet(root); const few = root.children.length; await step(48, 'Leute'); w.crowd = buildPeople(root, this.time, Q); for (const o of root.children.slice(few)) o.traverse((m) => { m.userData.mir = false; });
    await step(56, 'Details'); root.updateMatrixWorld(true); batchStatic(root, w.sky, T ? 130 : D ? 75 : 0); share(root); if (w.park) { w.park.updateMatrixWorld(true); batchStatic(w.park, null, 0); root.add(w.park); w.around = P.SOLIDS.slice(put); } if (info.shade) shaded(root); { const rank = ranks(root); w.ticks.push((c, cam) => { if (cam?.isCamera) rank(cam); }); }
    if (info.mirror) { w.mirror = info.mirror; w.mirror.choose(w); w.sun.layers.enable(MIRROR); }
    root.traverse((o) => { o.matrixAutoUpdate = false; o.matrixWorldAutoUpdate = false; });
    await step(62, 'Texturen'); await usedReady((t) => r.initTexture(t));
    // how light falls: sky visibility and bounced light per spot
    await step(74, 'Licht'); const big = P.MAP.theme === 'city', small = Q === 'low' || Q === 'mid', b = P.BOUNDS;
    const base0 = () => { const LK = LOOKS[id], tints = P.OBS.filter((o) => (LK ? o.kind !== 'bowl' && o.mat !== 'building' && o.mat !== 'dirt' : o.tint != null || o.mat === 'wood')), c = new THREE.Color();
      const base = LK ? LK.gi : P.MAP.floor === 'wood' ? [0.4, 0.27, 0.155] : { city: [0.3, 0.3, 0.31] }[P.MAP.theme] || [0.4, 0.385, 0.36], out = { mauer: [0.2, 0.19, 0.09], eis: [0.62, 0.7, 0.76], rom: [0.5, 0.41, 0.28], paris: [0.4, 0.35, 0.24], gizeh: [0.6, 0.46, 0.27], santorin: [0.5, 0.48, 0.42], tokio: [0.1, 0.1, 0.11], beach: [0.6, 0.48, 0.3], forest: [0.1, 0.14, 0.04], green: [0.12, 0.17, 0.04], city: [0.12, 0.12, 0.125] }[P.MAP.theme] || base, cols = tints.map((o) => { if (LK) return LK.top; c.set(o.tint ?? 0xffffff); const k = o.mat === 'wood' ? [0.42, 0.28, 0.16] : [0.4, 0.39, 0.37]; return [c.r * k[0], c.g * k[1], c.b * k[2]]; });
      const albedo = T || D ? () => info.out : (x, z) => { if (x < b.x0 - 4 || x > b.x1 + 4 || z < b.z0 - 4 || z > b.z1 + 4) return out; for (let i = tints.length - 1; i >= 0; i--) { const o = tints[i], q = o.bb; if (x > q.x0 && x < q.x1 && z > q.z0 && z < q.z1) { const [u, v] = o.toLocal(x, z); if (o.h(u, v) > 0.02) return cols[i]; } } return base; };
      const sky = w.indoor ? [0.55, 0.5, 0.44] : SKY_L; return bakeGI({ heightAt: P.heightAt, box: b, all: !!T, margin: T ? 4 : big ? 34 : 14, res: T ? Math.sqrt((b.x1 - b.x0) * (b.z1 - b.z0) / (small ? 170000 : 420000)) : (big ? 0.55 : D || id === 'tutorial' ? 0.4 : 0.28) * (small ? 1.6 : 1), dirs: small ? 10 : 16, sun: w.dir, sunE: SUN_E, sky, albedo, blocks: info.blocks, ceil: w.indoor }); };
    w.light = async () => { const g = await base0(); info.light?.(g); return g; };
    const gi = w.gi = await w.light();
    Object.assign(mine, { uGI: gi.gi, uGH: gi.gh, uGIBox: gi.box, uGIOn: 1 });
    if (w.indoor) mine.uGround.set(...gi.ground);
    await step(86, 'Schatten');
    const ctr = new THREE.Vector3((b.x0 + b.x1) / 2, T ? T.top / 2 : 0, (b.z0 + b.z1) / 2), reach = T ? { points: T.around(200), m: 5, up: 22 } : { hx: (b.x1 - b.x0) / 2, hz: (b.z1 - b.z0) / 2, m: D ? 80 : 48, up: P.MEGA.line ? 34 : 24 }, before = r.toneMapping;
    w.shade = (scene) => { useU(mine); w.crowd?.still(true); w.far = bakeFarShadow(r, scene, w.sun, w.dir, ctr, reach, Q === 'low' ? 1024 : small ? 2048 : 4096); w.crowd?.still(false); for (const k of ['uFar', 'uFarM', 'uFarOn', 'uFarTx', 'uFarN']) mine[k] = U[k].value?.clone && !U[k].value.isTexture ? U[k].value.clone() : U[k].value; if (w.indoor) mine.uFarOn = 0.7; };
    w.shade(work); home();
    if (info.shade) { const k = bakeShade(r, info.shade.parts, info.shade.box, w.dir, small ? 1024 : 2048); w.cook = k.map; Object.assign(mine, { uCook: k.uCook, uCookP: k.uCookP, uCookD: k.uCookD }); }
    if (!w.day && !w.night && !w.indoor) mine.uAmb.set(0.8, 0.96, 1.25); // evening: shade takes the blue of the sky above it, the sun alone is warm
    if (id === 'dh_wald') { mine.uAmb.set(1.1, 1.03, 0.74); if (Q !== 'low') { mine.uCook = glade({ n: small ? 512 : 1024, T: 30, dir: w.dir, long: 1.35 }); mine.uCookP.set(0.85, 0, -1 / 30, 8 / 899); mine.uCookD.set(w.dir.x / w.dir.y, w.dir.z / w.dir.y); } }
    await rest();
    // rooms and domes: reflections and soft light come from the finished place itself
    if (w.indoor) {
      const keep = ROOM.value; ROOM.value = 1; useU({ ...mine, uGIOn: 0 }); r.toneMapping = THREE.NoToneMapping; w.sky.position.set(0, 0, 0); r.shadowMap.needsUpdate = w.sun.shadow.needsUpdate = true; w.sun.position.copy(ctr).addScaledVector(w.dir, 150); w.sun.target.position.copy(ctr); w.sun.target.updateMatrixWorld();
      const pos = ctr.clone().setY(P.heightAt(ctr.x, ctr.z) + 3.2); const e1 = probe(r, work, pos, small ? 64 : 128); w.env.dispose(); w.env = e1; work.environment = e1.texture; const e2 = probe(r, work, pos, small ? 64 : 128); e1.dispose(); w.env = e2; work.environment = e2.texture; r.toneMapping = before; ROOM.value = keep; home();
    }
    const wild = /^(dh|bike)/.test(id); w.u = mine; w.exposure = w.indoor ? ({ hangar: 0.82, hall: 1.14 }[P.MAP.theme] ?? 0.95) * (w.day ? 1 : 1.12) : id === 'dh_wald' ? 0.66 : w.rain ? 1 : w.night ? 0.86 : (w.day ? 0.53 : wild ? 0.62 : 0.56) * ({ dh_nepal: 0.8, dh_maroc: 0.88 }[id] ?? 1); if (w.indoor) w.sun.intensity *= 0.6; w.envI = w.indoor ? 1 : id === 'dh_wald' ? 1.9 : id === 'city' ? 1 : id === 'wald' ? 1.75 : wild ? (w.day ? 1.2 : 1.6) : 1; // streets and woods get most of their light from the sky
    await step(92, 'Shader');
    return w;
  }
  // compile and upload everything while the old map is still showing
  async warm(w, camera) {
    spare(this.r, w.sun.shadow.map.width);
    const culled = [], empty = []; w.root.traverse((o) => { if (o.frustumCulled) { o.frustumCulled = false; culled.push(o); } if (o.isInstancedMesh && !o.visible && !o.count) { o.visible = true; empty.push(o); } }); // empty: models nobody shows yet, so that the first one does not have to wait for its shape
    const cam = camera.clone(), rt = new THREE.WebGLRenderTarget(64, 36, { type: THREE.HalfFloatType }); if (w.Q !== 'low') this.r.setRenderTarget(rt); useU(w.u); const p = this.r.compileAsync ? this.r.compileAsync(w.work, cam) : (this.r.compile(w.work, cam), null); this.r.setRenderTarget(null); if (this.now) useU(this.now.u); await Promise.race([p, new Promise((r) => setTimeout(r, 9000))]);
    useU(w.u); this.r.shadowMap.needsUpdate = w.sun.shadow.needsUpdate = true; if (w.Q === 'low') { this.r.setScissorTest(true); this.r.setScissor(0, 0, 1, 1); } else this.r.setRenderTarget(rt); this.r.render(w.work, cam); this.r.setRenderTarget(null); this.r.setScissorTest(false); rt.dispose(); if (this.now) useU(this.now.u);
    for (const o of culled) o.frustumCulled = true; for (const o of empty) o.visible = false;
  }
  show(w) {
    const s = this.scene, o = this.now; if (o) { s.remove(o.root, o.sky, o.sun, o.sun.target); }
    s.add(w.root, w.sky, w.sun, w.sun.target); s.environment = w.env.texture; s.environmentIntensity = w.envI; s.fog = w.indoor ? null : w.work.fog; useU(w.u); this.r.toneMappingExposure = w.exposure; this.now = w; if (o) this.drop(o); evict(); return w;
  }
  /** the park alone once more, while somebody builds on it */
  repark() {
    const w = this.now, old = w.park, g = w.park = new THREE.Group(); buildPark(g, w.Q); g.updateMatrixWorld(true); batchStatic(g, null, 0); share(g); g.traverse((o) => { o.matrixAutoUpdate = false; o.matrixWorldAutoUpdate = false; });
    w.root.add(g); w.root.remove(old); const used = new Set(); g.traverse((m) => { if (m.geometry) used.add(m.geometry); }); old.traverse((m) => { if (!m.isMesh) return; if (!used.has(m.geometry)) m.geometry.dispose(); for (const a of [m.material].flat()) { if (a.map && !a.map.userData.shared) a.map.dispose(); a.dispose(); } }); w.sun.shadow.part = 0; // the near shadows are drawn anew over the next pictures
  }
  /** light and distant shadows for what stands there now */
  async relight(ok = () => true) {
    const w = this.now, gi = await w.light(); if (this.now !== w || !ok()) { gi.gi.dispose(); gi.gh.dispose(); return; } const was = w.gi; w.gi = gi; Object.assign(w.u, { uGI: gi.gi, uGH: gi.gh, uGIBox: gi.box }); this.reshade(); was.gi.dispose(); was.gh.dispose();
  }
  /** only the distant shadows */
  reshade() {
    const w = this.now, far = w.far, sh = w.sun.shadow, part = sh.part; sh.part = -1; /* everything, not only the quarter that is due */ const off = this.scene.children.filter((c) => c.visible && c !== w.root && c !== w.sun && c !== w.sun.target); for (const c of off) c.visible = false; for (const t of w.ticks) t.all?.(); w.shade(this.scene); for (const c of off) c.visible = true; useU(w.u); far?.dispose(); sh.part = Math.min(part, 0); sh.needsUpdate = true;
  }
  drop(o) {
    const tx = (t) => { if (t?.isTexture && !t.userData.shared) t.dispose(); }, used = new Set(); this.now?.root.traverse((m) => { if (m.geometry) used.add(m.geometry); }); // shapes the new map has as well stay where they are
    o.root.traverse((m) => { if (!m.isMesh) return; if (!used.has(m.geometry)) m.geometry.dispose(); m.dispose?.(); for (const a of [m.material].flat()) { tx(a.map); tx(a.emissiveMap); tx(a.normalMap); a.dispose(); } m.customDepthMaterial?.dispose(); for (const t of m.userData.own || []) t.dispose(); }); // own: textures only this mesh knows of
    o.sky.geometry.dispose(); o.sky.material.dispose(); o.env.dispose(); o.gi.gi.dispose(); o.gi.gh.dispose(); o.far?.dispose(); o.cook?.dispose(); o.sun.dispose(); o.mirror?.dispose();
  }
}
