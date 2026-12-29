// Sunset Whip: freestyle scooter game. Main loop, input, camera, particles, menu.
import * as THREE from 'three';
import * as P from './park.js';
import { Player, kickerIdeal, DT } from './physics.js';
import { Tricks, airName, STYLE } from './tricks.js';
import { U as SHARED, LIVE, SHT, RIDER, Caster, watch } from './gfx.js';
import { Stage } from './stage.js';
import { liftAt } from './lift.js';
import { texSetup, usedReady } from './tex.js';
import { Governor, Beat, ladder, screenBeat, timePicture } from './perf.js';
import { ChaseCam, Glide, Poise } from './camera.js';
import { Hero, polar, place, mix, MID } from './hero.js';
import { SUN_DIR } from './env.js';
import { Fall } from './fall.js';
import { Fx } from './fx.js';
import { RUN_MAPS, MAX_STARS, CLOCK, downhill, PLUS, SECOND, Run, goals, starsOf, totalStars, result, migrate } from './run.js';
import { Rig } from './rig.js';
import { setDetail } from './body.js';
import { SLOTS, CATALOG, SKINS, DEFAULT_EQUIP, BIKE_EQUIP, itemById, lookFrom, modsFrom, statText, rarity, patternColor } from './shop.js';
import { COINS, comboCoins } from './coins.js';
import { MOVES, KEYS5, DEFAULT_MOVES, move, moveName, moveShort, moveText, cleanMoves, assign } from './moves.js';
import { PACKS, READY } from './pay.js';
import { Bot, BOT_LEVELS } from './bot.js';
import { Post } from './post.js';
import { Audio } from './audio.js';
import { Recorder, hold, strike } from './record.js';
import { Replay } from './replay.js';
import { Hud, SHOW } from './hud.js';
import { Party, clean } from './party.js';
import { BestRide, dropRides } from './best.js';
import { Daily } from './daily.js';
import { Referee, WORD, letters, parts, words, lend, lentText } from './whip.js';
import { place as rankAt } from './board.js';
import { friendsPanel } from './friends.js';
import { Maker, STARTER } from './maker.js';
import { Atlas } from './atlas.js';
import { AIR } from './atlasdata.js';
import { clamp, lerp, wrapPi } from './noise.js';

const $ = (id) => document.getElementById(id);
const IS_TOUCH = matchMedia('(pointer: coarse)').matches, VIEW = globalThis.VIEW; // VIEW: index.html
if (IS_TOUCH) document.body.classList.add('touch');

// ---------------------------------------------------------------- save
const SAVE_KEY = 'sunsetwhip.v1';
const FIRST = !localStorage.getItem(SAVE_KEY);
const save = Object.assign({ best: 0, total: 0, quality: IS_TOUCH ? 'mid' : 'high', spot: null, map: P.MAP.id, music: false, help: false, cam: 0,
  coins: 0, owned: Object.values(DEFAULT_EQUIP).concat(['hd_none']), equip: { ...DEFAULT_EQUIP }, skin: 0, seenHelp: false, tut: [], sessions: 0, duels: { won: 0, lost: 0 } },
  (() => { try { return JSON.parse(localStorage.getItem(SAVE_KEY)) || {}; } catch { return {}; } })());
if (!save.parks?.length) { save.parks = [{ n: 'Park 1', c: P.packPark(STARTER) }]; save.parkI = 0; } if (P.MAP.make && !P.getPark().length) { P.setPark(P.readPark(save.parks[save.parkI || 0]?.c)); P.loadMap(P.MAP.id); } save.equip = { ...DEFAULT_EQUIP, ...save.equip }; save.equipB = { ...BIKE_EQUIP, ...save.equipB }; save.runs = migrate(save.runs); save.tutB ??= []; save.mode = P.MAP.bike ? 'bike' : 'scooter';
if (P.MAP.bike) save.bmap = P.MAP.id;
// once: the bike starts on a downhill now
if (!save.dhV) { save.dhV = 1; if (!P.MAP.bike && /^bike(park|tut)$/.test(save.bmap || '')) save.bmap = 'dh_wald'; }
const bikeMode = () => save.mode === 'bike', worn = () => (bikeMode() ? save.equipB : save.equip), tutList = () => (bikeMode() ? save.tutB : save.tut), look = (e = worn()) => lookFrom(e, save.skin, save.mode);
// once after the tutorial update: practice park and the controls overview again
if (!save.tutV || save.tutV < 2) { save.tutV = 2; save.seenHelp = false; if (!save.map || save.map === 'tutorial') save.map = 'park'; }
// phones used to start on the lowest setting at a third of the screen's sharpness: lift them once
if (!save.gfxV) { save.gfxV = 1; if (IS_TOUCH && save.quality === 'low') save.quality = 'mid'; }
// once: no music unless it is switched on in the options, and Hangar 7 starts on top of the mega ramp
if (!save.musV) { save.musV = 1; save.music = false; if (save.map === 'big') save.spot = null; }
save.sessions++;
const persist = () => { const s = JSON.stringify(save); try { localStorage.setItem(SAVE_KEY, s); } catch { dropRides(); try { localStorage.setItem(SAVE_KEY, s); } catch {} } }; // no room left: the recorded rides go first
// tricks on the five trick keys, one set for the scooter and one for the bike
save.tricks ??= []; const ownMove = (id) => move(id).price === 0 || save.tricks.includes(id);
save.moves = cleanMoves(save.moves, ownMove); save.movesB = cleanMoves(save.movesB, ownMove);
const moves = () => (bikeMode() ? save.movesB : save.moves), setMoves = (m) => { if (bikeMode()) save.movesB = m; else save.moves = m; persist(); applyMoves(); };
const QUALITY = ['low', 'mid', 'high', 'ultra'];
let Q = QUALITY.includes(save.quality) ? save.quality : 'high';

const loadBar = $('loadbar'), loadTxt = $('loadtxt');
const step = (p, t) => new Promise((r) => { loadBar.style.width = `${p}%`; loadTxt.textContent = t; requestAnimationFrame(() => setTimeout(r, 0)); });

// ---------------------------------------------------------------- renderer
const renderer = new THREE.WebGLRenderer({ antialias: Q === 'low', powerPreference: 'high-performance', stencil: false });
const DPR = window.devicePixelRatio || 1;
// drawn pixels per CSS pixel. top: 3840 across on big screens, every physical pixel on phones; std: the usual sharpness; min: the automatic never goes blurrier than this
const PX = { get top() { return Q === 'low' ? this.std : IS_TOUCH ? DPR : Math.max(1, Math.min(DPR * 2, 3840 / Math.max(innerWidth, innerHeight))); }, get std() { const s = Math.min(DPR, Q === 'low' ? 1.5 : 2); return IS_TOUCH || Q === 'low' ? s : Math.min(s, Math.max(1, 3840 / Math.max(innerWidth, innerHeight))); }, get min() { return Math.min(this.std, DPR >= 1.5 ? 1.5 : 0.85); } };
const steps = () => ladder(PX.top, PX.std, PX.min); let screenGap = 16.7, showRatio = IS_TOUCH ? PX.std : Math.min(DPR, PX.top); // showRatio: of the canvas itself
renderer.setPixelRatio(Q === 'low' ? PX.std : showRatio);
renderer.setSize(VIEW.w, VIEW.h);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = Q === 'low' || Q === 'mid' ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap; // also decides between full and lean surface shaders
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
texSetup(Q === 'low' || Q === 'mid', Math.min(renderer.capabilities.getMaxAnisotropy(), Q === 'low' ? 4 : Q === 'mid' ? 8 : 16));
const camera = new THREE.PerspectiveCamera(62, VIEW.w / VIEW.h, 0.08, 6000);
const time = { value: 0 };

const stage = new Stage(renderer, scene, time);
let W = null, post, gov; // W: the map on screen
const rig = new Rig(); rig.layer = RIDER; watch(renderer); camera.layers.enable(RIDER);
const caster = new Caster(Q === 'low' ? 512 : Q === 'mid' ? 768 : Q === 'high' ? 1024 : 1536); scene.add(caster, caster.target); renderer.initRenderTarget(caster.shadow.map); // the rider's shadow
const hud = new Hud();
const audio = new Audio();
// from the options, in percent and degrees
const within = (v, lo, hi, d) => (Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d), vol = save.vol = Object.fromEntries(['all', 'ride', 'hits', 'music'].map((k) => [k, within(save.vol?.[k], 0, 100, 100)]));
save.fovK = within(save.fovK, -10, 20, 0); save.camK = within(save.camK, 80, 180, 100);
const applyVol = () => audio.levels(Object.fromEntries(Object.entries(vol).map(([k, v]) => [k, (v / 100) ** 2]))); applyVol(); // squared: half way sounds like half as loud
const tricks = new Tricks(hud);

let fx; // dust, clods, sparks
const rec = new Recorder(); let replay = null, runClips = []; rec.tap(audio, ['clack']); // the last seconds of the ride, for the replay

// ---------------------------------------------------------------- build world
async function build() {
  await step(5, 'Himmel');
  // prints on clothes and decks need the real typeface
  [screenGap] = await Promise.all([screenBeat(), Promise.race([Promise.all(['italic 900', '900'].map((f) => document.fonts.load(`${f} 40px "Barlow Condensed"`))).catch(() => {}), new Promise((r) => setTimeout(r, 1500))])]);
  W = await stage.build(P.MAP.id, save.tod, Q, step);
  mapReady(); await step(94, 'Scooter');
  setDetail(Q === 'low' ? 1.55 : Q === 'mid' ? 1.2 : 1);
  rig.fine = Q !== 'low';
  applyLook(); await usedReady((t) => renderer.initTexture(t)); // hair, cloth and prints too
  scene.add(rig.root);
  fx = new Fx(scene); fx.light(W); rec.tap(fx, ['burst', 'clods', 'trail', 'sparks']);
  post = new Post(renderer, scene, camera, Q, W.day); post.setDay(W.day, W.night);
  gov = new Governor(renderer, post, steps(), PX.std, screenGap); gov.on = save.auto !== false; gov.onChange = showPixels; gov.set(gov.usual());
  camera.position.set(0, 6, -20); camera.lookAt(0, 0, 0); camera.updateMatrixWorld();
  await stage.warm(W, camera); stage.show(W);
  if (post.enabled) renderer.setRenderTarget(post.main); const ready = renderer.compileAsync?.(scene, camera) ?? renderer.compile(scene, camera); renderer.setRenderTarget(null); await ready; post.render(0.016, 0, 0);
  await step(100, 'Bereit');
}

// A few real pictures behind the loading screen show what the device can do; the finest resolution it can draw in time is the one to start with.
const SHARP = { fine: () => 0, std: () => gov.usual(), fast: () => gov.steps.length - 1 }, sharpKey = () => (save.auto !== false ? 'auto' : SHARP[save.sharp] ? save.sharp : Q === 'ultra' ? 'fine' : 'std');
function setSharp() {
  const k = sharpKey(); gov.on = k === 'auto'; if (gov.on) { gov.rest(); return; } const i = SHARP[k](), r = gov.steps[i].r;
  if (IS_TOUCH && post.enabled && r > showRatio) { showRatio = r; renderer.setPixelRatio(showRatio); post.setPixelRatio(); } gov.set(i);
}
async function tune() {
  if (!gov.on || !post.enabled) { if (!gov.on) setSharp(); lens.ok = post.enabled && !IS_TOUCH && QUALITY.indexOf(Q) > 1; return true; }
  await step(97, 'Bildschärfe');
  camera.position.copy(rpos).addScaledVector(camDir, -3.4); camera.position.y += 1.7; camera.lookAt(_v.copy(rpos).addScaledVector(camDir, 5)); camera.updateMatrixWorld(); updateSun(0.016); W.crowd?.update(0.016, camera.position, rpos, true); rig.contact(SHARED.uBlob.value); aimCaster();
  const R = renderer.getPixelRatio(), t = timePicture(renderer, (r) => { post.setScale(r / R); post.render(0.016, 0, 0); }, (r) => innerWidth * innerHeight * r * r / 1e6, PX.std * 0.7, PX.std);
  if (!save.qSet && t.ms(PX.min) > 24) { save.quality = QUALITY[QUALITY.indexOf(Q) - 1]; persist(); location.reload(); return false; } // even the coarsest picture is too slow: start again one level lower
  let i = gov.pick(t.ms, Q === 'ultra' ? 1 : 0.7); const was = save.res?.[Q]; if (was) i = Math.max(i, gov.steps.findIndex((q) => q.r <= was * 1.02)); // never much finer than what the last visit could hold
  if (IS_TOUCH && gov.steps[i].r > showRatio) { showRatio = gov.steps[i].r; renderer.setPixelRatio(showRatio); post.setPixelRatio(); }
  lens.ok = !IS_TOUCH && QUALITY.indexOf(Q) > 1 && t.ms(gov.steps[i].r) < gov.goal(i) * 0.55;
  gov.set(i); gov.cool = 90; return true;
}
// In the menu and in the shop only the rider is sharp, where the graphics card has the time for it. If the menu stutters with it, the blur goes for good.
const lens = { ok: false, k: 0, n: 0, slow: 0 };
function softBack(dt, ms) {
  const on = lens.ok && !playing && !maker.on; if (!on && lens.k <= 0) return; lens.k = clamp(lens.k + (on ? dt : -dt) / 0.7, 0, 1);
  if (lens.k > 0) { const d = camera.position.distanceTo(_v.set(rpos.x, rpos.y + (shopOpen && shopCam ? shopCam[2] : 1), rpos.z)); post.setLens(d, d * 0.0042 * lens.k * lens.k * (3 - 2 * lens.k)); } else post.setLens(0);
  if (on && ms < 250) { if (ms > gov.goal() * 1.5) lens.slow++; if (++lens.n >= 90) { if (lens.slow > 22) lens.ok = false; lens.n = lens.slow = 0; } }
}
const optUpd = []; // what the options have to show anew when they open
const showPixels = () => { if (post.enabled) $('pxNow').textContent = ` · Bild jetzt ${post.w} × ${post.h}`; };

// ---------------------------------------------------------------- player + events
let flash = 0, grindIn = 0;
const chgEl = $('chg'), chgBar = $('chgBar');
const flashEl = $('flash');
const surfaceAt = (x, z) => {
  if (P.TRAIL) { const T = P.TRAIL; if (!T.find(x, z)) return 'dirt'; const f = T.feat(T.q.s); return f?.wood && T.q.s - f.s0 > f.wood[0] && T.q.s - f.s0 < f.wood[1] ? 'wood' : T.def.ground === 'barrio' && Math.abs(T.q.l) < T.at(T.w, T.q.s) + T.sh ? 'concrete' : 'dirt'; }
  for (const o of P.OBS) {
    if (o.mat !== 'wood') continue;
    if (x < o.bb.x0 || x > o.bb.x1 || z < o.bb.z0 || z > o.bb.z1) continue;
    const [u, v] = o.toLocal(x, z); const h = o.h(u, v);
    if (h > 0.02 && Math.abs(h - pl.pos.y) < 0.15) return 'wood';
  }
  return P.MAP.theme === 'dirt' ? 'dirt' : 'concrete';
};
const pl = new Player({
  land: (a, q, imp) => {
    { const on = surfaceAt(pl.pos.x, pl.pos.z); audio.clack(clamp(imp / 9, 0.12, 1.1), on === 'wood', on === 'dirt' ? 'landdirt' : pl.bike ? 'landtyre' : on === 'wood' ? 'landwood' : 'land'); }
    chase.shake = Math.max(chase.shake, clamp(imp / 26, 0, 0.4));
    rig.s.crouchV += clamp(imp * 0.75, 1, 7.5);
    rec.about('air', a.t, { vert: !!a.vert }); const r = tricks.landed(a, q);
    if (q !== 'crash') {
      daily.on('air', a, q); did(a);
      const nm = r?.name || '';
      if (a.maxH > 0.5 && !a.vert && !a.kick) tutDone('jump');
      if (/(Tail|Double |Triple )?Whip/.test(nm) && !/Heelwhip|Oppo/.test(nm)) tutDone('whip');
      if (/Bar/.test(nm)) tutDone('bar');
      if (/Superman/.test(nm)) tutDone('superman');
      if (/\b(180|360|540|720)\b/.test(nm)) tutDone('spin');
      if (/Heelwhip|Oppo/.test(nm)) tutDone('heel');
      if (/No Hander/.test(nm)) tutDone('nohander');
      if (tutCur?.goal === 'gap' && pl.pos.z > tutCur.z0 + 30 && a.t > 0.9) tutDone('gap');
      if (/Backflip|Flair/.test(nm)) tutDone('flip_back');
      if (P.TRAIL && r && r.pts > 250) pl.boost(q === 'perfect' ? 1.5 : 0.7); // a clean trick carries speed
      if (/Frontflip|Bri Flip/.test(nm)) tutDone('flip_front');
      if (a.out) { tutDone('out'); save.outOk = 1; } else if (a.vert) wayOut();
    }
    if (r && q === 'perfect' && r.pts > 900) { flash = 0.18; }
    if (r && q !== 'crash' && r.pts > 220) W.crowd?.cheer(pl.pos.x, pl.pos.z, clamp(0.35 + r.pts / 1600, 0, 1));
    puff(clamp((imp - 1) / 9, 0.05, 1));
  },
  crash: (why) => {
    lineOk = false; W.crowd?.cheer(pl.pos.x, pl.pos.z, -0.8); audio.clack(0.8, false, 'landdirt'); chase.shake = 0.45; tricks.crash(); rec.lost(); if (run) run.crashes++;
    puff(0.8);
  },
  grindStart: (g, prev) => { grindIn = prev?.t || 0; tricks.grindStart(prev); if (prev) did(prev); audio.clack(0.45); },
  grindEnd: (g, fell) => { rec.about('grind', g.t + grindIn); tricks.grindEnd(g, fell); if (!fell && g.t > 0.4) { tutDone('grind'); daily.on('grind', g.t); } },
  manualStart: () => {},
  manualEnd: (M, fail) => { rec.about('manual', M.t); tricks.manualEnd(M, fail); if (!fail && M.t > 0.5) daily.on('manual', M.t); if (!fail && M.t > 1.0) tutDone('manual'); },
  bump: (v) => { if (v > 2) { chase.shake = Math.max(chase.shake, 0.2); } },
  recover: () => { rig.s.crouchV += 3; },
  respawn: () => { cutCam(); poise.snap = true; },
});
pl.help(save.help); pl.steerAssist = !!save.steer;
// ---------------------------------------------------------------- tutorial
let tutState = new Set(tutList());
const tutEl = $('tut');
let tutCur = null;
function tutDone(goal) {
  if (!P.TUTORIAL.length || tutState.has(goal)) return;
  const st = P.TUTORIAL.find((s) => s.goal === goal);
  if (!st) return;
  tutState.add(goal);
  if (!tutList().includes(goal)) { tutList().push(goal); addCoins(COINS.tut, 'Tutorial'); }
  hud.toast('Geschafft', st.title, 'bank');
  tutCur = null; updateTut();
  // last station (12) done: tutorial finished, back to the menu to pick a map
  if (goal === P.TUTORIAL[P.TUTORIAL.length - 1].goal || tutState.size === P.TUTORIAL.length) {
    setTimeout(() => hud.toast('Tutorial fertig', 'Jetzt wählst du deine Map', 'bank'), 1600);
    setTimeout(() => { if (playing) openMenu(); }, 3800);
  }
}
function updateTut() {
  if (!P.TUTORIAL.length) { tutEl.classList.add('hide'); return; }
  const st = P.TUTORIAL.find((s) => pl.pos.z >= s.z0 && pl.pos.z < s.z1) || P.TUTORIAL[0];
  if (st === tutCur) return;
  tutCur = st;
  const i = P.TUTORIAL.indexOf(st);
  const done = tutState.has(st.goal);
  tutEl.classList.remove('hide');
  tutEl.classList.toggle('done', done);
  tutEl.querySelector('.n').textContent = `${i + 1} / ${P.TUTORIAL.length}` + (tutState.size === P.TUTORIAL.length ? ' · alles geschafft' : '');
  tutEl.querySelector('b').textContent = (done ? '✓ ' : '') + st.title;
  let txt = st.text;
  if (IS_TOUCH) for (const [a, b] of [['in der Luft X halten', 'in der Luft No Hand halten'], ['Halte W zum Treten', 'Schieb den Stick nach oben zum Treten'], ['in der Luft R halten: ein Tailwhip', 'in der Luft Oppo halten: ein Tailwhip'], ['halte in der Luft Q', 'halte in der Luft Whip'], ['in der Luft E halten', 'in der Luft Bar halten'], ['Nimm Anlauf mit W', 'Nimm Anlauf'], ['in der Luft F halten', 'in der Luft Superman halten'], ['in der Luft A oder D halten', 'in der Luft den Stick seitlich halten'], ['in der Luft R halten', 'in der Luft Heel halten'], ['in der Luft S halten', 'in der Luft den Stick nach unten halten'], ['W loslassen und in der Luft neu halten', 'den Stick kurz loslassen und in der Luft nach oben halten'], ['Leertaste halten und oben', 'Sprung halten und oben'], ['it der Leertaste abspringen', 'it Sprung abspringen'], ['drück oben die Leertaste', 'tipp oben auf Sprung'], ['Drück sie in der Luft nochmal', 'Tipp in der Luft nochmal drauf'], ['Halte W zum Anschieben', 'Schieb den Stick nach oben zum Anschieben'], ['Mit A und D lenkst du', 'Links und rechts lenkst du'], ['Halte die Leertaste und lass los', 'Halte Sprung und lass los'], ['Q und E zusammen', 'Whip und Bar zusammen'], ['mit A und D', 'mit dem Stick links und rechts'], ['Halte Shift', 'Halte Manual'], ['Mit W und S', 'Mit dem Stick hoch und runter'], ['S halten', 'Stick nach unten halten'], ['Mit W machst', 'Mit Stick nach oben machst'], ['Q oder F', 'Whip oder Superman']]) txt = txt.replace(a, b);
  tutEl.querySelector('p').textContent = done ? (i === P.TUTORIAL.length - 1 ? 'Erledigt.' : 'Erledigt. Fahr weiter zur nächsten Station.') : txt;
}

// a hint, a few times only: the way out of a bowl
function wayOut() {
  if (save.outOk || P.TUTORIAL.length || (save.outHint || 0) >= 6 || !P.bowlAt(pl.pos.x, pl.pos.z)) return; save.outHint = (save.outHint || 0) + 1;
  const el = $('way'); el.textContent = IS_TOUCH ? 'Raus aus der Bowl: tipp in der Luft nochmal auf Sprung' : 'Raus aus der Bowl: in der Luft nochmal Leertaste'; el.classList.add('on'); clearTimeout(wayOut.t); wayOut.t = setTimeout(() => el.classList.remove('on'), 4200);
}
const DUST = { canyon: ['dirt', 'sand'], lava: ['ash', 'ash'], snow: ['snow', 'snow'], jungle: ['red', 'grass'], clay: ['sand', 'sand'] }; // what flies up on the track and beside it
const groundAt = (x, z) => { const q = surfaceAt(x, z); if (P.TRAIL && q === 'dirt') return P.TRAIL.find(x, z) && Math.abs(P.TRAIL.q.l ?? 0) < 1.6 ? DUST[P.TRAIL.def.ground]?.[0] || 'dirt' : DUST[P.TRAIL.def.ground]?.[1] || 'grass'; return q; };
function puff(k) { fx.burst(groundAt(pl.pos.x, pl.pos.z), pl.pos.x, pl.pos.y, pl.pos.z, pl.vel.x, pl.vel.z, k); }
// what the wheels throw up on loose ground, in curves and under the brake
let trailT = 0;
function wheelDust(dt) {
  const sp = pl.vel.length(); if (pl.state !== 'ground' || sp < 3) return; trailT -= dt * (0.25 + sp / 12 + Math.abs(pl.lean) * 1.2 + (pl.brake || 0) * 2); if (trailT > 0) return; trailT = 0.055;
  const b = (pl.bike ? 0.6 : 0.34) * (pl.fakie ? -1 : 1), x = pl.pos.x - pl.nose.x * b, z = pl.pos.z - pl.nose.z * b, g = groundAt(x, z), loose = g !== 'concrete' && g !== 'wood', k = clamp((sp - 3) / 9, 0, 1) * 0.5 + Math.abs(pl.lean) * 0.5 + (pl.brake || 0) * 0.7;
  if (!loose) { if ((pl.brake || 0) > 0.5) fx.trail(g, x, pl.pos.y, z, pl.vel.x, pl.vel.z, 1); return; }
  fx.trail(g, x, pl.pos.y, z, pl.vel.x, pl.vel.z, Math.min(1, k)); if (k > 0.45) fx.clods(g, x, pl.pos.y, z, pl.vel.x * 0.4, pl.vel.z * 0.4, 1, 0.7);
}
function placeAt(x, z, yaw) { pl.spawn(x, z, yaw, 0); _lp.copy(pl.pos); tricks.reset(); hud.comboUpdate([], 0); cutCam(); }
function spawnAt(id) { const s = P.SPAWNS.find((q) => q.id === id) || P.SPAWNS[0]; save.spot = s.id; placeAt(s.x, s.z, s.yaw); }

// ---------------------------------------------------------------- input
const keys = {}, tapped = {}; // tapped: pressed since the last frame, so a tap shorter than one frame still counts
const inp = { left: false, right: false, up: false, down: false, jump: false, jumpReleased: false, whip: false, heel: false, bar: false, superman: false, nohander: false, manual: false, nose: false };
const KEYMAP = {
  KeyA: 'left', ArrowLeft: 'left', KeyD: 'right', ArrowRight: 'right', KeyW: 'up', ArrowUp: 'up', KeyS: 'down', ArrowDown: 'down',
  Space: 'jump', KeyQ: 'whip', KeyE: 'bar', KeyT: 'heel', KeyF: 'superman', KeyX: 'nohander', ShiftLeft: 'manual', ShiftRight: 'manual', KeyG: 'nose',
  // alternatives on the right hand
  KeyJ: 'whip', KeyK: 'bar', KeyU: 'heel', KeyL: 'superman', KeyI: 'nohander',
};
let playing = false;
addEventListener('keydown', (e) => {
  if (replay?.on) return replay.key(e); if (maker?.on) return maker.key(e); if (atlas?.on) return atlas.key(e); if (partyOpen) { if (e.code === 'Escape') { closeParty(); e.preventDefault(); } return; } if (!$('sets').classList.contains('hide')) { if (e.code === 'Escape') { $('setClose').click(); e.preventDefault(); } return; }
  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (shopOpen) { closeShop(); return; }
    if (!$('help').classList.contains('hide')) { $('helpGo').click(); return; }
    if (playing) openMenu(); else if (ready && rode && $('duelEnd').classList.contains('hide') && $('runEnd').classList.contains('hide')) startPlay();
    e.preventDefault(); return;
  }
  if (e.code === 'Enter' && !e.repeat && ready && !shopOpen) { // again after a run or a duel, during a run back to the start
    e.preventDefault(); const h = (id) => $(id).classList.contains('hide');
    if (!h('help')) $('helpGo').click(); else if (!h('runEnd') || (playing && run)) startRun(); else if (!h('duelEnd')) $('duelAgain').click(); else if (!playing) $(h('goMap') ? 'go' : 'goMap').click(); return;
  }
  if (e.code === 'KeyM' && !e.repeat && ready && !shopOpen && ['help', 'duelEnd', 'runEnd'].every((id) => $(id).classList.contains('hide'))) { e.preventDefault(); openAtlas(playing); return; }
  if (!playing) return;
  if (KEYMAP[e.code]) { keys[KEYMAP[e.code]] = true; if (!e.repeat) tapped[KEYMAP[e.code]] = true; e.preventDefault(); }
  if ((e.code === 'KeyR' || e.code === 'Backspace') && !e.repeat) { e.preventDefault(); toStart(); return; }
  if ((e.code === 'KeyC' || e.code === 'KeyV') && !e.repeat) { save.cam = (save.cam + 1) % 3; persist(); hud.toast(['Follow', 'Weit', 'Filmer'][save.cam], 'Kamera', ''); }
  if ((e.code === 'KeyB' || e.code === 'KeyN') && !e.repeat) { openMenu(); openShop(e.code === 'KeyB' ? 'shop' : 'locker'); return; }
  if (e.code === 'KeyH' && !e.repeat) { keysPinned = $('keys').classList.contains('hide'); $('keys').classList.toggle('hide', !keysPinned); }
  if ((e.key || '').toLowerCase() === 'z' && !e.repeat && !e.ctrlKey && !e.metaKey) { openReplay('last'); return; }
});
addEventListener('keyup', (e) => { if (maker?.on) maker.key(e, false); if (KEYMAP[e.code]) keys[KEYMAP[e.code]] = false; });
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });

// touch: stick + buttons
const stick = { id: null, x: 0, y: 0 };
const stickEl = $('stick'), knob = $('knob');
stickEl.addEventListener('pointerdown', (e) => { stick.id = e.pointerId; try { stickEl.setPointerCapture(e.pointerId); } catch {} moveStick(e); });
stickEl.addEventListener('pointermove', (e) => { if (e.pointerId === stick.id) moveStick(e); });
const endStick = (e) => { if (e.pointerId !== stick.id) return; stick.id = null; stick.x = stick.y = 0; knob.style.transform = ''; };
stickEl.addEventListener('pointerup', endStick); stickEl.addEventListener('pointercancel', endStick);
function moveStick(e) {
  const r = VIEW.box(stickEl), [px, py] = VIEW.at(e);
  let x = (px - r.left - r.width / 2) / (r.width / 2), y = (py - r.top - r.height / 2) / (r.height / 2);
  const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
  stick.x = x; stick.y = y;
  knob.style.transform = `translate(${x * 44}px,${y * 44}px)`;
}
for (const b of document.querySelectorAll('#touch .tb[data-k]')) {
  const k = b.dataset.k;
  const on = (e) => { keys['t_' + k] = tapped[k] = true; b.classList.add('on'); try { b.setPointerCapture(e.pointerId); } catch {} e.preventDefault(); };
  const off = () => { keys['t_' + k] = false; b.classList.remove('on'); };
  b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('lostpointercapture', off);
}
$('tMenu').addEventListener('pointerdown', () => openMenu());
$('tReset').addEventListener('pointerdown', () => toStart());
$('tCam').addEventListener('pointerdown', () => { save.cam = (save.cam + 1) % 3; persist(); });

let lastJump = false;
// the stick is not a switch: a little to the side is a gentle curve, and in the air it turns as fast as it is pushed
const gentle = (v, dead) => Math.sign(v) * clamp((Math.abs(v) - dead) / (0.92 - dead), 0, 1) ** 1.35;
function readInput() {
  const k = (n) => !!(keys[n] || keys['t_' + n] || tapped[n]);
  inp.left = k('left') || stick.x < -0.35; inp.right = k('right') || stick.x > 0.35;
  inp.up = k('up') || stick.y < -0.32; inp.down = k('down') || stick.y > 0.4;
  const side = (k('left') ? 1 : 0) - (k('right') ? 1 : 0), tip = (k('down') ? 1 : 0) - (k('up') ? 1 : 0), ax = Math.abs(stick.x), ay = Math.abs(stick.y); // side, tip: from the keyboard, all or nothing
  inp.turn = side || -gentle(stick.x, 0.14); inp.twist = side || (ax > ay * 0.6 ? -gentle(stick.x, 0.3) : 0); inp.flip = tip || (ay > 0.34 && ay > ax * 0.55 ? Math.sign(stick.y) * lerp(0.5, 1, clamp((ay - 0.34) / 0.5, 0, 1)) : 0);
  inp.jump = k('jump');
  inp.jumpReleased = lastJump && !inp.jump; lastJump = inp.jump;
  inp.whip = k('whip'); inp.heel = k('heel'); inp.bar = k('bar'); inp.superman = k('superman'); inp.nohander = k('nohander');
  inp.nose = k('nose'); inp.manual = k('manual') || inp.nose;
  // touch: manual button + stick down = nose manual
  if (keys.t_manual && stick.y < -0.45) { inp.nose = true; }
  for (const n in tapped) tapped[n] = false;
}

// ---------------------------------------------------------------- camera
const chase = new ChaseCam(P, camera, SUN_DIR), glide = new Glide(); const applyView = () => { chase.wide = save.fovK; chase.away = save.camK / 100; }; applyView();
const camDir = chase.dir, rpos = new THREE.Vector3(), _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion();
const cutCam = () => { chase.snap(); glide.snap(); };
const updateCamera = (dt) => chase.update(dt, pl, rpos, save.cam);

// ---------------------------------------------------------------- crash visuals: scooter flies off
const _tq = new THREE.Quaternion(), fall = new Fall(rig);
const poise = new Poise(), _lp = new THREE.Vector3(); // where the rider was in the last picture
function updateRig(dt) {
  // put back onto the track or the last safe spot: the old picture melts into the new one instead of a hard cut
  if (playing && !moving && _lp.distanceTo(pl.pos) - pl.vel.length() * dt > 1.8 && rig.root.visible) { dissolve(0.4); cutCam(); poise.snap = true; } _lp.copy(pl.pos);
  // in-between position for screens that do not divide 240 Hz evenly
  rpos.copy(pl.pos); if (playing && pl.state !== 'crash' && acc < DT) rpos.addScaledVector(pl.vel, acc);
  if (pl.state === 'ground' || pl.state === 'grind') rpos.y = lerp(rpos.y, pl.pos.y, pl.state === 'ground' && pl.n.y > 0.99 ? 1 : 0);
  glide.apply(rpos, pl.vel, Math.max(dt, 1e-3));
  poise.apply(rig.root.quaternion, pl, fall, dt);
  rig.root.position.copy(rpos); rig.root.position.y += poise.lift;
  fall.before(pl, dt);
  rig.update(pl, dt, playing || shopOpen ? null : hero);
  fall.after(pl, dt);
}

// ---------------------------------------------------------------- shadow follow
const _sp = new THREE.Vector3();
// Shadows of the place: `kept` is the middle of the map in use, `next` of the one being drawn (see gfx.js). GO: how far the rider may
// drift from the middle before a new one is started, M: how far at most until it is finished. This saves a third to a half of all triangles.
const kept = { sun: null, a: 0, b: 0, c: 0, pa: 0, pb: 0, va: 0, vb: 0, rest: 0 }, next = { a: 0, b: 0, c: 0 }, GO = 1.8, M = 4;
const nearArea = () => { const K = kept, S = K.sun.shadow.camera.right * 2; LIVE.uNearC.value.set(0.5 - (K.pa - K.a) / S, 0.5 + (K.pb - K.b) / S, 1 / (0.5 - M / S)); };
// 290 m towards the sun: in the evening even a far rock throws its shadow this far. What lies more than 110 m behind the rider has the map of the whole place
const setSun = (sun, D, q) => { _sp.copy(_lx).multiplyScalar(q.a).addScaledVector(_ly, q.b).addScaledVector(D, q.c); sun.target.position.copy(_sp); sun.position.copy(_sp).addScaledVector(D, 290); sun.target.updateMatrixWorld(); };
function updateSun(dt) {
  const sun = W.sun, D = W.dir, sh = sun.shadow, S = sh.camera.right * 2, tex = S / sh.mapSize.x, K = kept;
  if (maker?.on) _sp.set(maker.now.x, 0, maker.now.z); else if (replay?.on) _sp.copy(rpos); else if (playing || shopOpen) _sp.copy(rpos).addScaledVector(camDir, shopOpen ? 0 : S * 0.24); else _sp.copy(rpos).addScaledVector(camera.getWorldDirection(_v).setY(0).normalize(), S * 0.35);
  _lx.crossVectors(D, _up).normalize(); _ly.crossVectors(_lx, D).normalize();
  const a = _sp.dot(_lx), b = _sp.dot(_ly), c = _sp.dot(D), e = Math.min(1, dt * 6), t = Math.max(dt, 0.004), snap = (v) => Math.round(v / tex) * tex; // whole cells, so edges do not crawl
  const off = Math.max(Math.abs(a - K.a), Math.abs(b - K.b)), jump = K.sun !== sun || off > M + 1.5 || Math.abs(c - K.c) > 25;
  if (jump) K.va = K.vb = 0; else { K.va += ((a - K.pa) / t - K.va) * e; K.vb += ((b - K.pb) / t - K.vb) * e; } K.pa = a; K.pb = b;
  if (jump || duel || party?.near(16)) { SHT.value += dt; sh.part = -1; K.a = snap(a); K.b = snap(b); K.c = c; K.sun = sun; setSun(sun, D, K); sh.needsUpdate = true; } // all at once
  else {
    const people = W.crowd?.near(rpos.x, rpos.z, 16); if (people) SHT.value += dt; K.rest--;
    if (sh.part < 0 && (off > GO || (people && K.rest < 0))) { // ahead of the movement
      const v = Math.hypot(K.va, K.vb), k = v > 0.5 ? Math.min(M - 0.6, v * dt * 4 + Math.min(1.6, v * 0.35)) / v : 0; next.a = snap(a + K.va * k); next.b = snap(b + K.vb * k); next.c = c; setSun(sun, D, next); sh.part = 0;
      sh.done = () => { Object.assign(K, next); K.rest = IS_TOUCH ? 4 : 0; W.u.uSunD = SHARED.uSunD.value = sh.map.depthTexture; nearArea(); };
    }
    if (sh.part >= 0) sh.needsUpdate = true;
  }
  nearArea();
}
// the rider's own map: tight around body and wheels, also when they part in a fall
function aimCaster() { const b = SHARED.uBlob.value, c = _sp.set(b[1].x + b[3].x, b[1].y + b[3].y, b[1].z + b[3].z).multiplyScalar(0.5), far = (q) => Math.hypot(q.x - c.x, q.y - c.y, q.z - c.z); caster.aim(c, Math.max(far(b[3]) + 1.15, far(b[0]) + 0.4, far(b[2]) + 0.4), W.dir); }
const _lx = new THREE.Vector3(), _ly = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);

// ---------------------------------------------------------------- change the map without leaving the game
let moving = false, veiled = false, after = null, rode = false, back = null; // veiled: the photo of the next map covers the picture; after: what was pressed meanwhile. rode: already ridden on this map; back: where to go on after a run or duel
function mapReady() { for (const k of P.KICKERS) k.ideal = kickerIdeal(k); chase.refresh(); }
// between menu, shop and ride the camera makes one soft move around the rider, never a cut (hero.js)
const blend = { t: 1, d: 1, q: null, far: false, k: 1, round: 0, turn: null }, hero = new Hero(camera); // far: it comes down from high above. k: how much steeper at the end, round: the long way about the rider, the higher the later (2 as usual). Both only where a building stands in the way (atlasdata.js)
const softCam = (d = 1.1) => { const q = polar(camera, pl.pos); blend.t = q.d < 14 ? 0 : 1; blend.d = d; blend.q = q; blend.far = false; };
function applyBlend(dt) {
  if (blend.t >= 1 || moving) return; blend.t = Math.min(1, blend.t + dt / blend.d); const t = blend.t, b = blend.q, p = polar(camera, rpos), k = t * t * t * (t * (t * 6 - 15) + 10), q = mix(b, p, k);
  if (blend.far) { const e = Math.max(p.h, 0.4), r = Math.sqrt(clamp((Math.log(Math.hypot(b.d, b.h)) - Math.log(Math.hypot(p.d, e))) / 6, 0.3, 1)), u = 1 - (1 - t) ** (2.4 + r), v = u ** blend.k, by = wrapPi(p.a - b.a); blend.turn = blend.turn === null ? by - (blend.round ? Math.sign(by) * Math.PI * 2 : 0) : blend.turn + wrapPi(by - blend.turn); q.d = Math.exp(lerp(Math.log(b.d), Math.log(p.d), u)); q.h = b.h < 0.4 ? lerp(b.h, p.h, u) : Math.exp(lerp(Math.log(b.h), Math.log(e), v)) + (p.h - e) * v; Object.assign(q, { a: b.a + blend.turn * u ** (blend.round || 2), x: lerp(b.x, p.x, u), y: lerp(b.y, p.y, u), f: lerp(b.f, p.f, u) }); const g = P.heightAt(rpos.x + Math.sin(q.a) * q.d, rpos.z + Math.cos(q.a) * q.d) - rpos.y; q.h = Math.max(q.h, g + 0.5); return place(camera, rpos, q); }
  for (const d = q.d; ;) { const x = rpos.x + Math.sin(q.a) * q.d, z = rpos.z + Math.cos(q.a) * q.d, g = P.heightAt(x, z); if (q.d < d * 0.45 || (g < rpos.y + 2.2 && !P.shut(x, z))) { q.h = Math.max(q.h, g - rpos.y + 0.4); break; } q.d *= 0.9; } // a wall on the way
  place(camera, rpos, q);
}
const calm = [], inLobby = () => party.together && !playing && !moving && !shopOpen && !maker.on && (partyOpen || !$('menu').classList.contains('hide') || !$('sets').classList.contains('hide'));
/** the pose of friend i in the lobby: my own of a moment ago, beside me and one step back; null where there is no room */
function beside(i) {
  if (!i) { calm.push(hold(rig, pl)); if (calm.length > 260) calm.shift(); } const side = i % 2 ? -1 : 1, n = 1 + (i >> 1), c = Math.cos(hero.a), s = Math.sin(hero.a), dx = c * side * 1.12 * n - s * 0.7 * n, dz = -s * side * 1.12 * n - c * 0.7 * n, x = pl.pos.x + dx, z = pl.pos.z + dz, up = P.heightAt(x, z) - P.heightAt(pl.pos.x, pl.pos.z);
  if (P.shut(x, z) || Math.abs(up) > 0.45 || P.SOLIDS.some((o) => o.x !== undefined && Math.hypot(o.x - x, o.z - z) < o.r + 0.35)) return null;
  const v = calm[Math.max(0, calm.length - 1 - 70 * (i + 1))].slice(), t = -side * 0.14, a = Math.sin(t / 2), w = Math.cos(t / 2), [X, Y, Z, W] = v.subarray(3, 7); v[0] += dx; v[1] += up; v[2] += dz; v[3] = w * X + a * Z; v[4] = w * Y + a * W; v[5] = w * Z - a * X; v[6] = w * W - a * Y; return v;
}
/** where the menu leaves room for the rider */
function heroBox() {
  const m = $('menu'), w = VIEW.w, h = VIEW.h; if (m.classList.contains('hide')) { const c = ['runEnd', 'duelEnd'].map($).find((e) => !e.classList.contains('hide')); return { x: w / h < 1.2 ? 0 : c ? VIEW.box(c).right / w : 0.42, y: 0, h: 0.8 }; }
  const s = VIEW.box(m.querySelector('.side')), p = VIEW.box($('play')); return s.right > w * 0.7 ? { x: 0, y: 1 - (s.bottom + p.top) / h, h: Math.max(0.3, (p.top - s.bottom) / h) } : { x: (s.right + p.left) / w - 1 - (party.others.length === 1 ? 0.41 * h / w : 0), y: 0, h: 1 }; // between the two blocks of buttons; with one friend beside him both stand in the middle
}
const fitHero = () => hero.fit(heroBox(), (pl.bike ? 1.95 : 1.98) * (party.together && !$('menu').classList.contains('hide') ? 1.2 : 1)); // friends stand beside him
function settle(d = 1.4) { if (d) softCam(d); fitHero(); hero.pick(P, pl.pos, pl.nose, W.dir); }
const goBack = () => { if (!back) return; const b = back; back = null; pl.spawn(b[0], b[1], b[2], 0); _lp.copy(pl.pos); tricks.reset(); hud.comboUpdate([], 0); poise.snap = true; cutCam(); };
const herePos = () => [pl.pos.x, pl.pos.z, Math.atan2(pl.nose.x, pl.nose.z)];
function rememberPos() { // carry on where you were, also after a map change or a new visit
  if (pl.state !== 'ground' || pl.vel.length() > 30) return; (save.pos ??= {})[P.MAP.id] = [pl.pos.x, pl.pos.z, Math.atan2(pl.nose.x, pl.nose.z)].map((v) => Math.round(v * 100) / 100);
}
function comeBack() {
  let q = P.MAP.id === 'big' || P.MEGA.line ? null : save.pos?.[P.MAP.id]; const b = P.EDGE; // the hangar and the giant line always start at the top
  if (q && P.LINES.some((L) => { const [u, v] = L.o.toLocal(q[0], q[1]); return u > -1.5 && u < L.slopes.at(-1) + 14 && Math.abs(v) < L.o.w / 2 + 1.5; })) q = null; // not in the middle of the jumps
  if (!q || !q.every(Number.isFinite) || q[0] < b.x0 + 1 || q[0] > b.x1 - 1 || q[1] < b.z0 + 1 || q[1] > b.z1 - 1 || P.toEdge(q[0], q[1]) < 1 || P.SOLIDS.some((o) => o.x !== undefined && Math.hypot(o.x - q[0], o.z - q[1]) < o.r + 0.8)) return spawnAt(save.spot);
  pl.spawn(q[0], q[1], q[2], 0); _lp.copy(pl.pos); tricks.reset(); hud.comboUpdate([], 0); poise.snap = true; cutCam();
}
async function goTo(id, tod = save.tod, led = false, park) {
  if (moving || !ready || replay.on) return; if (party.guest && !led) { news('Dein Freund wählt die Map', 'Verlass den Raum, wenn du selbst wählen willst'); modeUI(); return; }
  moving = true; rec.cut(); going = { map: id, tod }; if (P.MAPS.find((q) => q.id === id).make) { park ??= P.packPark(myPark()); P.setPark(P.readPark(park)); parkCode = park; } if (party.match) party.stop(); party.tell();
  if (duel) endDuel(true); if (run) stopRun(); if (id !== P.MAP.id) rememberPos();
  const m = P.MAPS.find((q) => q.id === id), swap = !!m.bike !== bikeMode(), far = id !== P.MAP.id, c = $('cover'), t = c.querySelector('.in'), h = heroBox(); let fill = c.querySelector('.bar b');
  const up = atlas?.on; c.classList.toggle('pic', far && !up); if (far) { if (!up) c.querySelector('img').src = `./img/map_${id}.webp`; setTimeout(() => { if (moving) veiled = true; }, up ? 60 : 300); } if (up) fill = atlas.bar; // up: the picture from above stays until the place stands
  t.firstElementChild.textContent = far ? m.name : tod === 'sunset' ? 'Sonnenuntergang' : 'Mittag'; t.style.left = `${50 + h.x * 50}%`; t.style.top = `${50 - h.y * 50}%`; fill.style.width = '4%'; if (!up) c.classList.add('on'); document.body.classList.add('moving'); if (!(save.been ??= []).includes(id)) save.been.push(id);
  try {
    await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
    const w = await stage.build(id, tod, Q, (p) => { fill.style.width = `${p}%`; return new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))); });
    await stage.warm(w, camera); fill.style.width = '100%';
    if (!far) dissolve(); W = stage.show(w); replay.reset(); rec.cut(); reMenu(); fx.clear(); fx.light(W); post.setDay(W.day, W.night); if (m.bike) save.bmap = id; else save.map = id; doneT = 0; save.tod = tod; save.spot = null; mapReady(); rode = false; back = null; blend.t = 1; if (swap) { save.mode = m.bike ? 'bike' : 'scooter'; applyLook(); modeUI(); tutState = new Set(tutList()); } applyMoves(); tutCur = null; updateTut(); comeBack(); persist(); runMenu(); lobby(); updateRig(0); settle(0); gov.rest?.();
  } catch (e) { console.error(e); if (m.bike) { save.bmap = id; save.mode = 'bike'; } else { save.map = id; save.mode = 'scooter'; } persist(); location.reload(); } finally { rig.root.visible = true; moving = veiled = false; going = null; party.tell(); document.body.classList.remove('moving'); requestAnimationFrame(() => requestAnimationFrame(() => { if (!moving) c.classList.remove('on'); const f = after; after = null; f?.(); })); }
}
// the last picture of the old place melts into the new one
function dissolve(d = 0.7) {
  const c = $('melt'), g = renderer.domElement; c.width = g.width; c.height = g.height; post.render(0, T, 0); c.getContext('2d').drawImage(g, 0, 0);
  c.style.transition = 'none'; c.style.opacity = 1; void c.offsetWidth; c.style.transition = `opacity ${d}s ease`; requestAnimationFrame(() => requestAnimationFrame(() => { c.style.opacity = 0; })); setTimeout(() => { c.width = c.height = 1; }, 900);
}

// ---------------------------------------------------------------- menu
let ready = false;
function modeUI() { // everything that differs between scooter and bike
  const bike = bikeMode(); document.body.classList.toggle('bike', bike); STYLE.bike = bike; for (const b of document.querySelectorAll('#modes button')) b.classList.toggle('on', b.dataset.m === save.mode);
  for (const e of document.querySelectorAll('[data-bike]')) { e.dataset.sc ??= e.textContent; e.textContent = bike ? e.dataset.bike : e.dataset.sc; }
  shopSlot = save.mode; applyMoves();
}
function setMode(mode) { if (mode === save.mode || moving) return; for (const b of document.querySelectorAll('#modes button')) b.classList.toggle('on', b.dataset.m === mode); goTo(mode === 'bike' ? save.bmap || 'biketut' : save.map && !P.MAPS.find((m) => m.id === save.map)?.bike ? save.map : 'park'); }
const isNew = (id) => !!P.MAPS.find((m) => m.id === id).neu && !(save.been || []).includes(id);
/** the lobby: with whom he rides and what the large buttons do right now */
function lobby() {
  const t = party.together, g = party.guest, all = party.others.map(([k]) => party.names.get(k)), T = P.TUTORIAL.length, first = T && !rode && !t && !tutList().length, on = rode && !(T && tutState.size >= T), A = $('go'), B = $('goMap'), main = on || first || g;
  $('soloTop').classList.toggle('on', !t); $('ptTop').classList.toggle('on', t); $('whoTxt').textContent = t ? `Mit ${all.length > 1 ? `${all.slice(0, -1).join(', ')} und ` : ''}${all.at(-1)}` : ''; $('ptWith').textContent = $('whoTxt').textContent;
  A.classList.toggle('hide', !main); A.classList.toggle('second', !g); A.firstChild.textContent = on ? 'Weiterfahren' : g ? 'Mitfahren' : 'Tutorial'; A.lastChild.textContent = g ? `${P.MAP.name}, ${clean(party.lead()?.n)} wählt die Map` : P.MAP.name; // the large button always leads to the map of the world; going on where he was is the small one above it
  B.classList.toggle('hide', g); B.lastChild.textContent = t ? 'Wähl eine Map für alle' : 'Wähl deine Map auf der Karte';
}
function buildMenu() {
  for (const b of document.querySelectorAll('#modes button')) b.onclick = () => setMode(b.dataset.m);
  modeUI(); { const n = (f) => P.MAPS.filter(f).length, l = $('modes').children; l[0].lastChild.textContent = `${n((m) => !m.bike && !m.make)} Parks`; l[1].lastChild.textContent = `${n((m) => m.bike && !m.make)} Strecken`; }
  $('goMap').onclick = () => openAtlas(); $('soloTop').onclick = () => { if (party.together) party.leave(); }; $('setTop').onclick = () => { audio.init(); for (const f of optUpd) f(); $('sets').classList.remove('hide'); $('menu').classList.add('hide'); }; $('setClose').onclick = () => { $('sets').classList.add('hide'); $('menu').classList.remove('hide'); fitHero(); };
  const skins = $('skins');
  SKINS.forEach((c, i) => {
    const b = document.createElement('button'); b.className = 'chip sk' + (i === save.skin ? ' on' : '');
    b.innerHTML = '<i class="sw"></i>'; b.querySelector('.sw').style.background = '#' + c.toString(16).padStart(6, '0');
    b.onclick = () => { save.skin = i; persist(); for (const x of skins.children) x.classList.toggle('on', x === b); applyLook(); party.tell(); };
    skins.appendChild(b);
  });
  $('shopTop').onclick = () => openShop(); $('ptTop').onclick = () => openParty(); $('mkTop2').onclick = $('hudMake').onclick = () => openMaker(); $('tMake').addEventListener('pointerdown', (e) => { e.preventDefault(); openMaker(); });
  $('hudShop').onclick = () => { openMenu(); openShop(); }; $('hudLocker').onclick = () => { openMenu(); openShop('locker'); }; $('lockTop').onclick = () => openShop('locker');
  for (const b of $('shopSwap').children) b.onclick = () => openShop(b.dataset.p);
  $('tShop').addEventListener('pointerdown', () => { openMenu(); openShop(); });
  const duel = $('duelBtns'), kinds = [...$('duelKind').children], kind = () => { const w = save.duelKind === 'whip'; for (const b of kinds) b.classList.toggle('on', (b.dataset.k === 'whip') === w); $('duelTxt').textContent = w ? `Einer macht einen Trick vor, der andere muss ihn nachmachen. Wer ihn nicht schafft, bekommt einen Buchstaben. Wer ${WORD} voll hat, verliert.` : '90 Sekunden gegen einen Bot. Wer mehr Punkte holt, gewinnt Münzen.'; };
  for (const b of kinds) b.onclick = () => { save.duelKind = b.dataset.k; persist(); kind(); }; kind();
  for (const lv of BOT_LEVELS) {
    const b = document.createElement('button'); b.className = 'spot duel';
    b.innerHTML = '<b></b><span></span>'; b.firstChild.textContent = lv.name; b.lastChild.textContent = `${lv.reward} Münzen`; b.classList.toggle('on', BOT_LEVELS[save.botLv | 0] === lv);
    b.onclick = () => { save.botLv = BOT_LEVELS.indexOf(lv); persist(); for (const x of duel.children) x.classList.toggle('on', x === b); }; duel.appendChild(b);
  }
  const qual = $('qual');
  for (const q of QUALITY) {
    const b = document.createElement('button'); b.className = 'chip' + (q === Q ? ' on' : '');
    b.textContent = { low: 'Niedrig', mid: 'Mittel', high: 'Hoch', ultra: 'Ultra 4K' }[q];
    b.onclick = () => { save.quality = q; save.qSet = true; delete save.res?.[q]; ready = false; rememberPos(); persist(); location.reload(); };
    qual.appendChild(b);
  }
  const tg = $('toggles');
  const group = (host, items, get, set) => { // one of several
    const upd = () => { for (const b of host.children) b.classList.toggle('on', b.dataset.k === String(get())); }; optUpd.push(upd);
    for (const [k, t] of items) { const b = document.createElement('button'); b.className = 'chip'; b.dataset.k = k; b.textContent = t; b.onclick = () => { set(k); persist(); upd(); }; host.appendChild(b); } upd();
  };
  // a slider: drag it or use the arrow keys. VIEW turns the finger with the picture on a phone held upright
  const slider = (host, label, lo, hi, st, get, set, txt, done) => {
    const d = document.createElement('div'); d.className = 'sl'; d.innerHTML = '<span></span><div class="tk" role="slider" tabindex="0"><i></i><u></u></div><b></b>'; d.firstChild.textContent = label;
    const tk = d.children[1]; tk.setAttribute('aria-label', label); tk.setAttribute('aria-valuemin', lo); tk.setAttribute('aria-valuemax', hi); let held = false;
    const upd = () => { const v = get(); tk.style.setProperty('--p', `${((v - lo) / (hi - lo)) * 100}%`); tk.setAttribute('aria-valuenow', v); tk.setAttribute('aria-valuetext', d.lastChild.textContent = txt(v)); }; optUpd.push(upd);
    const put = (v) => { set(Math.max(lo, Math.min(hi, Math.round(v / st) * st))); upd(); }, at = (e) => { const r = VIEW.box(tk); put(lo + ((VIEW.at(e)[0] - r.left) / r.width) * (hi - lo)); }, end = () => { if (!held) return; held = false; persist(); done?.(); };
    tk.onpointerdown = (e) => { held = true; tk.setPointerCapture(e.pointerId); at(e); }; tk.onpointermove = (e) => { if (held) at(e); }; tk.onpointerup = tk.onpointercancel = end;
    tk.onkeydown = (e) => { const k = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key]; if (k) { put(get() + k * st); persist(); done?.(); e.preventDefault(); } }; host.appendChild(d); upd();
  };
  group($('sharp'), [['auto', 'Automatisch'], ['fine', 'Fein'], ['std', 'Normal'], ['fast', 'Schnell']], sharpKey, (k) => { save.auto = k === 'auto'; if (k !== 'auto') save.sharp = k; setSharp(); });
  group($('camPick'), [[0, 'Follow'], [1, 'Weit'], [2, 'Filmer']], () => save.cam, (k) => { save.cam = k; });
  const pc = (v) => `${v} %`, view = $('viewS'), snd = $('soundS'), knock = () => audio.clack(0.7);
  slider(view, 'Blickwinkel', -10, 20, 1, () => save.fovK, (v) => { save.fovK = v; applyView(); }, (v) => `${60 + v}°`);
  slider(view, 'Abstand', 80, 180, 5, () => save.camK, (v) => { save.camK = v; applyView(); }, pc);
  slider(snd, 'Gesamt', 0, 100, 5, () => vol.all, (v) => { vol.all = v; applyVol(); }, pc, knock);
  slider(snd, 'Fahren', 0, 100, 5, () => vol.ride, (v) => { vol.ride = v; applyVol(); }, pc);
  slider(snd, 'Landen', 0, 100, 5, () => vol.hits, (v) => { vol.hits = v; applyVol(); }, pc, knock);
  slider(snd, 'Musik', 0, 100, 5, () => (save.music ? vol.music : 0), (v) => { if (v) vol.music = v; save.music = v > 0; applyVol(); audio.music = save.music; }, (v) => (v ? pc(v) : 'aus'));
  $('optReset').onclick = () => { Object.assign(save, { fovK: 0, camK: 100, music: false }); for (const k in vol) vol[k] = 100; audio.music = false; applyVol(); applyView(); persist(); for (const f of optUpd) f(); };
  const toggle = (label, get, set, host = tg) => {
    const b = document.createElement('button'); const upd = () => { b.className = 'chip' + (get() ? ' on' : ''); b.textContent = `${label}: ${get() ? 'an' : 'aus'}`; };
    b.onclick = () => { set(!get()); persist(); upd(); }; upd(); host.appendChild(b);
  };
  { const b = document.createElement('button'); b.className = 'chip'; const nm = () => { b.textContent = `Tageszeit: ${save.tod === 'sunset' ? 'Sonnenuntergang' : 'Mittag'}`; }; nm(); b.onclick = () => goTo(P.MAP.id, save.tod === 'sunset' ? 'day' : 'sunset').then(nm); tg.appendChild(b); }
  toggle('Bilder pro Sekunde anzeigen', () => !!save.fps, (v) => { save.fps = v; $('fps').classList.toggle('hide', !v); }, $('perfT')); $('fps').classList.toggle('hide', !save.fps);
  toggle('Geist (dein Rekord fährt mit)', () => save.ghost !== false, (v) => { save.ghost = v; });
  toggle('Trick- und Sprunghilfe', () => !!save.help, (v) => { save.help = v; pl.help(v); });
  toggle('Lenkhilfe auf Abfahrten', () => !!save.steer, (v) => { save.steer = v; pl.steerAssist = v; });
  updateMenuStats(); runMenu();
}
function updateMenuStats() {
  $('mBest').textContent = Math.round(save.best * SHOW).toLocaleString('de-CH');
  $('mCoins').textContent = Math.round(save.coins).toLocaleString('de-CH');
  $('hudCoins').textContent = Math.round(save.coins).toLocaleString('de-CH'); $('shopTop').lastChild.textContent = `${Math.round(save.coins).toLocaleString('de-CH')} Münzen`; $('mStars').textContent = `${totalStars(save.runs)}/${MAX_STARS}`;
}
/** the three tasks of today in the menu */
$('day').onclick = () => $('day').classList.toggle('open'); // folded on a phone
function dayMenu() {
  const l = daily.state, box = $('dayL'); $('dayN').textContent = `${l.filter((t) => t.ok).length}/3`; box.textContent = '';
  for (const t of l) { const d = document.createElement('div'), s = document.createElement('span'), n = document.createElement('u'), c = document.createElement('em'); d.className = t.ok ? 'ok' : ''; d.style.setProperty('--k', t.at / t.n); s.textContent = t.text; n.textContent = t.ok ? 'geschafft' : t.n > 1 ? `${Math.floor(t.at)}/${t.n}` : ''; c.className = 'coin'; c.textContent = t.pay; d.append(s, n, c); box.append(d); }
}
function applyLook() { rig.build(look()); pl.mods = modsFrom(worn(), save.mode); pl.bike = bikeMode(); STYLE.bike = bikeMode(); }
function addCoins(n, why) {
  if (n <= 0) return;
  save.coins += n; persist(); updateMenuStats();
  const el = $('coinPop'); el.firstChild.textContent = `+${n} Münzen`; el.lastChild.textContent = why ? ` · ${why}` : ''; el.style.top = `${$('scoreBox').lastElementChild.offsetTop - 3}px`; el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
}

// ---------------------------------------------------------------- shop
let shopOpen = false, shopSlot = save.mode;
let panel = 'shop', moveKey = 'whip', tryMove = null; // panel: shop or locker · moveKey: the trick key that is being filled
function openShop(p = 'shop') {
  if (moving) return;
  if (!shopOpen) { softCam(0.9); shopWay.slot = ''; } shopOpen = true; panel = p; tryMove = null; if (tryOn) { tryOn = null; applyLook(); }
  if (p === 'locker' && shopSlot !== 'tricks' && (shopSlot === save.mode || shopSlot === 'coins')) shopSlot = 'tricks'; if (p === 'shop' && shopSlot === 'tricks') shopSlot = save.mode;
  $('shop').classList.remove('hide'); $('menu').classList.add('hide'); renderShop(); $('shopGrid').scrollTop = 0;
}
function closeShop() { shopOpen = false; party.tell(); demo.id = null; softCam(0.9); if (tryOn) { tryOn = null; applyLook(); } $('shop').classList.add('hide'); $('menu').classList.remove('hide'); lobby(); updateMenuStats(); fitHero(); }
$('shopClose').onclick = closeShop;
let shopCam = null; const shopWay = { at: new THREE.Vector3(1e9, 0, 0), a: 0, t: 0, c: 0, half: 4, slot: '' }, _q3 = new THREE.Vector3(); let tryOn = null; // item shown on the rider but not bought
const photo = (it) => (/_none$/.test(it.id) ? null : `./img/${it.id}.webp`);
const locked = (it) => (it.stars || 0) > totalStars(save.runs);
const ownItem = (it) => !locked(it) && (save.owned.includes(it.id) || it.price === 0);
var lent = null; // trick duel: another set of tricks for this one round
function applyMoves() { // which trick each key does: physics, touch buttons, key hints
  const bike = bikeMode(), m = P.TUTORIAL.length ? DEFAULT_MOVES : lent ?? moves(); pl.moves = m;
  for (const e of document.querySelectorAll('[data-mv]')) e.textContent = moveName(m[e.dataset.mv], bike);
  for (const [k, id] of [['whip', 'tWhip'], ['bar', 'tBar'], ['heel', 'tHeel'], ['superman', 'tTrick'], ['nohander', 'tNoh']]) $(id).innerHTML = moveShort(m[k], bike);
}
// the rider shows the picked trick again and again
const demo = { id: null, t: 0, air: null, pl: { pos: new THREE.Vector3(), vel: new THREE.Vector3(), n: new THREE.Vector3(0, 1, 0), state: 'ground', charge: 0, lean: 0, steerV: 0, brake: 0, pushPhase: 0, gload: 1, crank: 0 } };
const TAU = Math.PI * 2, TURN = { tailwhip: ['whip', 1], heelwhip: ['whip', -1], barspin: ['bar', 1], oppobar: ['bar', -1], full: ['full', 1], sflip: ['sflip', 1] };
function showMove(id) { if (demo.id !== id) { demo.id = id; demo.t = 0.15; demo.air = null; } }
function demoRig(dt) {
  const A = 0.5, B = 1.72, t = (demo.t = (demo.t + dt) % 2.5), p = demo.pl, u = (t - A) / (B - A), air = u > 0 && u < 1, H = 1.15; let a = demo.air;
  rpos.copy(pl.pos); p.charge = t < A ? clamp(t / A, 0, 1) * 0.8 : 0; p.vel.set(0, air ? 4 * H * (1 - 2 * u) / (B - A) : 0, 0);
  if (air) {
    a ||= demo.air = { t: 0, tland: 1, whip: 0, whipRate: 0, bar: 0, barRate: 0, full: 0, fullRate: 0, sflip: 0, sflipRate: 0, spinRate: 0, pose: {}, kick: true };
    a.t = t - A; a.tland = B - t; const tn = TURN[demo.id];
    if (tn) { const k = clamp((u - 0.12) / 0.66, 0, 1), v = tn[1] * TAU * k * k * (3 - 2 * k); a[tn[0] + 'Rate'] = (v - a[tn[0]]) / Math.max(dt, 1e-3); a[tn[0]] = v; }
    else a.pose[demo.id] = clamp((u - 0.08) / 0.14, 0, 1) * clamp((0.84 - u) / 0.16, 0, 1);
  } else a = demo.air = null;
  p.state = air ? 'air' : 'ground'; p.air = a; pl.visualQuat(_tq); if (pl.state !== 'ground') _tq.setFromAxisAngle(_up, Math.atan2(pl.nose.x, pl.nose.z));
  rig.root.quaternion.slerp(_tq, 1 - Math.exp(-14 * dt)); rig.root.position.copy(rpos); if (air) rig.root.position.y += 4 * H * u * (1 - u);
  rig.update(p, dt, { look: 0 });
}
function renderMoves(grid) {
  const bar = $('moveBar'), m = moves(), bike = bikeMode();
  bar.innerHTML = ''; for (const [i, k] of KEYS5.entries()) {
    const b = document.createElement('button'); b.className = k.id === moveKey ? 'on' : ''; b.innerHTML = '<kbd></kbd><b></b>'; b.querySelector('kbd').textContent = IS_TOUCH ? i + 1 : k.key; b.querySelector('b').textContent = moveName(m[k.id], bike);
    b.onclick = () => { moveKey = k.id; tryMove = null; renderShop(); }; bar.appendChild(b);
  }
  showMove(tryMove || m[moveKey]); const nm = (k) => (IS_TOUCH ? `Knopf ${KEYS5.findIndex((q) => q.id === k) + 1}` : `Taste ${KEYS5.find((q) => q.id === k).key}`);
  for (const it of MOVES) {
    const own = ownMove(it.id), at = KEYS5.find((k) => m[k.id] === it.id), b = document.createElement('button'); b.className = 'item mv' + (tryMove === it.id ? ' try' : at?.id === moveKey ? ' eq' : own ? ' own' : '');
    b.innerHTML = '<div class="ph"><img alt="" decoding="async" loading="lazy"></div><em></em><b></b><small></small><span></span>'; const im = b.querySelector('img'); im.alt = moveName(it.id, bike); im.src = `./img/${bike ? 'mb' : 'mv'}_${it.id}.webp`;
    b.querySelector('em').textContent = `${mark1(it.pts * SHOW)} Punkte`; b.querySelector('b').textContent = moveName(it.id, bike); b.querySelector('small').textContent = (it.kind === 'hold' ? 'Halten: ' : '') + moveText(it.id, bike);
    b.querySelector('span').textContent = tryMove === it.id ? 'Vorschau' : at ? `Auf ${nm(at.id)}` : own ? `Auf ${nm(moveKey)} legen` : `${mark1(it.price)} Münzen`;
    b.onclick = () => { if (own) { tryMove = null; if (at?.id !== moveKey) setMoves(assign(m, moveKey, it.id)); } else tryMove = it.id; demo.t = 0.15; renderShop(); };
    grid.appendChild(b);
  }
  const it = tryMove && move(tryMove); if (!it) return;
  const miss = it.price - Math.round(save.coins), b = document.createElement('button'); b.id = 'buyBtn'; b.className = 'buy' + (miss > 0 ? ' no' : ''); b.disabled = miss > 0;
  b.textContent = miss > 0 ? `Es fehlen ${mark1(miss)} Münzen` : `${moveName(it.id, bike)} lernen · ${mark1(it.price)} Münzen`;
  b.onclick = () => { save.coins -= it.price; save.tricks.push(it.id); tryMove = null; setMoves(assign(moves(), moveKey, it.id)); renderShop(); };
  $('shopBuy').appendChild(b);
}
function renderShop() {
  const lk = panel === 'locker', tr = lk && shopSlot === 'tricks'; $('shop').classList.toggle('locker', lk); $('shop').classList.toggle('tricks', tr); $('moveBar').classList.toggle('hide', !tr); for (const b of $('shopSwap').children) b.classList.toggle('on', b.dataset.p === panel); if (!tr) demo.id = null;
  $('shopSub').textContent = !lk ? 'Antippen zieht das Teil zur Anprobe an. Gekauftes liegt danach im Locker.' : tr ? (P.TUTORIAL.length ? 'Im Übungspark gelten die Standard-Tricks, in allen anderen Parks deine Auswahl.' : `Wähl oben ${IS_TOUCH ? 'einen Knopf' : 'eine Taste'} und unten den Trick dafür. Liegt er schon woanders, tauschen die zwei.`) : 'Alles, was dir gehört. Antippen zieht es an.';
  $('shopCoins').textContent = Math.round(save.coins).toLocaleString('de-CH');
  const tabs = $('shopTabs'), grid = $('shopGrid'), keep = grid.scrollTop; tabs.innerHTML = ''; grid.innerHTML = '';
  const sls = SLOTS.filter((q) => !q.only || q.only === save.mode);
  for (const sl of lk ? [{ id: 'tricks', name: 'Tricks' }, ...sls] : [...sls, { id: 'coins', name: 'Münzen' }]) {
    const b = document.createElement('button'); b.className = 'chip' + (sl.id === shopSlot ? ' on' : '') + (sl.id === 'coins' ? ' cointab' : ''); b.textContent = sl.name; if (lk && CATALOG[sl.id]) b.insertAdjacentHTML('beforeend', `<i class="ct">${CATALOG[sl.id].filter(ownItem).length}</i>`);
    b.onclick = () => { shopSlot = sl.id; if (tryOn) { tryOn = null; applyLook(); } renderShop(); grid.scrollTop = 0; };
    tabs.appendChild(b);
  }
  tabs.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'center' });
  $('shopBuy').innerHTML = '';
  if (shopSlot === 'coins') return renderPacks(grid); if (tr) { renderMoves(grid); grid.scrollTop = keep; return; }
  for (const it of [...CATALOG[shopSlot]].filter((q) => !lk || ownItem(q)).sort((a, b) => (a.stars || 0) - (b.stars || 0) || a.price - b.price)) {
    const lock = locked(it), owned = ownItem(it), eq = worn()[shopSlot] === it.id, trying = tryOn === it.id;
    const [rn, rc] = rarity(it), b = document.createElement('button'); b.className = `item ${rc}` + (trying ? ' try' : eq ? ' eq' : owned ? ' own' : '');
    const src = photo(it); b.innerHTML = `<div class="ph">${src ? '<img alt="" decoding="async" loading="lazy">' : '<u>Ohne</u>'}</div><em></em><b></b><small></small><span></span>`; if (lock) b.classList.add('lock');
    if (src) { const im = b.querySelector('img'); im.alt = it.name; im.src = src; }
    b.querySelector('em').textContent = it.price || it.stars ? `${it.brand} · ${rn}` : it.brand;
    b.querySelector('b').textContent = it.name;
    b.querySelector('small').textContent = statText(it);
    b.querySelector('span').textContent = trying ? 'Anprobe' : eq ? 'Angezogen' : owned ? 'Anziehen' : lock ? `${it.stars} Sterne nötig` : `${it.price.toLocaleString('de-CH')} Münzen`;
    b.onclick = () => {
      if (owned) { tryOn = null; worn()[shopSlot] = it.id; persist(); applyLook(); } else { tryOn = it.id; rig.build(look({ ...worn(), [shopSlot]: it.id })); }
      renderShop();
    };
    grid.appendChild(b);
  }
  const rest = lk ? CATALOG[shopSlot].filter((q) => !ownItem(q)).length : 0;
  if (rest) { const b = document.createElement('button'); b.className = 'item more'; b.innerHTML = '<b></b><span>Zum Shop</span>'; b.querySelector('b').textContent = `${rest} weitere im Shop`; b.onclick = () => openShop('shop'); grid.appendChild(b); }
  grid.scrollTop = keep;
  const it = tryOn && itemById(tryOn);
  if (it) {
    const no = locked(it), miss = no ? 1 : it.price - Math.round(save.coins), b = document.createElement('button'); b.id = 'buyBtn'; b.className = 'buy' + (miss > 0 ? ' no' : '');
    b.textContent = no ? `Ab ${it.stars} Sternen, du hast ${totalStars(save.runs)}` : miss > 0 ? `Es fehlen ${miss.toLocaleString('de-CH')} Münzen` : `${it.name} kaufen · ${it.price.toLocaleString('de-CH')} Münzen`;
    b.disabled = miss > 0;
    b.onclick = () => { save.coins -= it.price; save.owned.push(it.id); worn()[shopSlot] = it.id; tryOn = null; persist(); applyLook(); renderShop(); };
    $('shopBuy').appendChild(b);
  }
}
function renderPacks(grid) {
  const info = document.createElement('div'); info.className = 'small packinfo';
  info.textContent = 'Münzen verdienst du mit Combos, Runs, im Tutorial und mit 1-gegen-1-Siegen. Alles im Shop bekommst du auch ohne Geld. Aufladen mit Echtgeld ist noch nicht aktiv, hier wird nichts abgebucht.';
  grid.appendChild(info);
  for (const p of PACKS) {
    const b = document.createElement('button'); b.className = 'item pack'; b.disabled = !READY;
    b.innerHTML = '<i class="coin big"></i><em></em><b></b><span></span>';
    b.querySelector('em').textContent = p.name; b.querySelector('b').textContent = `${p.coins.toLocaleString('de-CH')} Münzen`; b.querySelector('span').textContent = `CHF ${p.chf} · noch nicht aktiv`;
    grid.appendChild(b);
  }
}

// ---------------------------------------------------------------- downhill: finish and lift back up
let trailS = 0, doneT = 0; const finishS = () => P.TRAIL.len - 22;
function trailTick(dt) {
  const T = P.TRAIL; if (T.find(pl.pos.x, pl.pos.z)) trailS = T.q.s; if (run) return;
  if (doneT > 0) { doneT -= dt; if (trailS < T.len * 0.8) doneT = 0; else if (doneT <= 0) liftUp(); } else if (doneT === 0 && trailS > finishS()) { doneT = 4.5; hud.toast('Im Ziel', 'Der Lift bringt dich wieder nach oben', 'bank'); }
}
function liftUp() { doneT = 0; trailS = 0; dissolve(); spawnAt(P.SPAWNS[0].id); poise.snap = true; }
// ---------------------------------------------------------------- the gates that lead back to the top of the big ramps, and riding backwards
let lineOk = false; // over all jumps of the giant line without a fall
function liftTick() { if (P.MEGA.line && pl.pos.z < 4) lineOk = true; const to = P.MAP.lifts && pl.state === 'ground' && liftAt(pl.pos, pl.vel); if (!to) return; if (P.MEGA.line && lineOk && pl.pos.z > P.MAP.end) daily.on('line'); dissolve(); spawnAt(to); poise.snap = true; hud.toast('Oben', IS_TOUCH ? 'Stick nach oben und los' : 'W halten und los', 'bank'); }
let backT = 0;
function backTick(dt) { // says so beside the speed, and the first few times how to turn round
  const on = pl.fakie && pl.sw === 1 && pl.state === 'ground'; hud.back(pl.fakie && pl.sw > 0 && pl.state !== 'crash'); if (!on) { backT = 0; return; }
  const t = backT; backT += dt; if (t < 0.8 && backT >= 0.8 && (save.bwN || 0) < 3) { save.bwN = (save.bwN || 0) + 1; persist(); hud.toast('Du fährst rückwärts', IS_TOUCH ? 'Stick kurz nach unten: umdrehen' : 'S kurz antippen: umdrehen'); }
}
// R: always back to the start. A run begins anew, in the school it is the start of the station; in a duel the clock goes on
function toStart() {
  if (moving || !ready) return; if (run) return startRun();
  if (pl.state !== 'crash') { tricks.comboT = 0; const open = tricks.update(0, false); if (open) bank(open); } // what he has landed counts
  const T = P.TUTORIAL, st = T.length && (T.find((s) => pl.pos.z >= s.z0 && pl.pos.z < s.z1) || T[pl.pos.z < 0 ? 0 : T.length - 1]); doneT = 0; trailS = 0; dissolve(0.3);
  if (st) placeAt(0, st === T[0] ? 0 : st.z0 + 1, 0); else if (party.match && mSpot) placeAt(...mSpot); else spawnAt(duel ? P.SPAWNS[0].id : save.spot); poise.snap = true;
}

// ---------------------------------------------------------------- the run: 30 seconds in the park, or a downhill from gate to gate
let run = null; const mark1 = (v) => Math.round(v).toLocaleString('de-CH').replace(/’/g, "'"), starRow = (n) => '★'.repeat(n) + '☆'.repeat(4 - n), clock = (t) => (t > 59 ? `${Math.floor(Math.ceil(t) / 60)}:${String(Math.ceil(t) % 60).padStart(2, '0')}` : Math.ceil(t));
{ const add = tricks.add.bind(tricks), pop = hud.trickPop.bind(hud); // while a run is on, the points shown are the ones that count for it
  tricks.add = (n, p) => { add(n, p); rec.mark(n, p); run?.trick(n, p, tricks.combo.length); }; hud.trickPop = (n, p, l, q) => pop(n, run ? run.last / SHOW : p, l, q); }
function runHud() {
  const c = tricks.combo.length, x = Math.min(2, 1 + 0.2 * (c - 1)), t = run.t, el = $('runDelta'); $('runPts').textContent = mark1(run.total); $('runTime').textContent = t > 9.95 || run.over ? clock(t) : t.toFixed(1); $('runBar').classList.toggle('hot', t < 6);
  el.textContent = c > 1 && !run.over ? `Combo ×${x.toFixed(1)}` : run.gates ? (run.gate < run.gates.length - 1 ? `Tor ${run.gate + 1}` : 'Ziel') : ''; el.className = c > 1 ? 'up' : '';
}
function runDots() { $('runDots').innerHTML = (run.gates || []).map((_, i) => `<i class="${i < run.gate ? 'a' : i === run.gate ? 'on' : ''}"></i>`).join(''); }
function startRun() {
  if (later(startRun)) return; if (party.match) { startPlay(); return; }
  if (duel) endDuel(true);
  $('runEnd').classList.add('hide'); if (rode && !moving) dissolve(0.45); if (rode) back ??= herePos(); const spot = save.spot; spawnAt(P.TRAIL ? P.SPAWNS[0].id : spot); if (P.TRAIL) save.spot = spot;
  runClips = []; best.begin(P.MAP.id, save.ghost !== false); run = new Run(P.TRAIL?.gates, P.TRAIL?.len); run.rec = save.runs[P.MAP.id]; doneT = 0; trailS = 0; hud.quiet = true;
  $('runBar').classList.remove('hide'); document.body.classList.add('running'); $('runLbl').textContent = 'Punkte'; $('runRec').textContent = run.rec?.best ? `Rekord ${mark1(run.rec.best)}` : 'Noch kein Rekord'; runHud(); runDots();
  hud.toast(run.gates ? 'Drop in' : `${CLOCK} Sekunden`, run.gates ? `${clock(run.t)} Minuten bis ins Ziel, jedes Tor gibt ${PLUS} Sekunden dazu` : 'Fahr, wo du willst. Jeder Trick zählt', 'bank');
  startPlay();
}
function stopRun() { best.end(); run = null; hud.quiet = false; document.body.classList.remove('running'); $('runBar').classList.add('hide'); }
function runTick(dt) {
  if (!run.go && pl.vel.length() > 1.5) run.go = true; // the clock waits for the first push
  const busy = pl.state === 'air' || pl.state === 'grind' || !!pl.manual, t0 = Math.ceil(run.t), ev = run.tick(dt, trailS, busy);
  if (ev === 'gate') { runDots(); hud.toast(`Tor ${run.gate}`, `+${PLUS} Sekunden`, 'bank'); }
  else if (ev === 'finish') { runDots(); hud.toast('Im Ziel', `${run.left} Sekunden übrig · +${mark1(run.left * SECOND)}`, 'bank'); }
  else if (ev === 'time') { hud.toast('Zeit um', busy ? 'Der letzte Trick zählt noch' : '', busy ? 'bank' : 'lost'); }
  
  best.tick(dt, run.go, rig, pl, run.total); { const g = best.points; if (g !== null) $('runRec').textContent = `Geist ${mark1(g)}`; } runHud(); if (run.done) endRun();
}
function bank(pts) { W.cheer?.(pts * SHOW); const clip = rec.line(pts); if (clip) { if (run) runClips.push(clip); if (replay.add(clip)) pill(); } save.total += pts; if (pts > save.best) save.best = pts; persist(); addCoins(comboCoins(pts, !!P.MEGA.line), 'Combo'); daily.on('combo', pts); }
function endRun() {
  tricks.comboT = 0; const open = tricks.update(0, false); if (open) bank(open); // the last combo is still running
  const R = run, r = result(P.MAP.id, R.rec, R), before = totalStars(save.runs); save.runs[P.MAP.id] = r.save; const after = totalStars(save.runs); if (r.record && r.v > 0) best.keep(r.v); stopRun(); persist(); if (r.record && r.v > 0) party.record(); daily.on('run', r, P.MAP.id, R);
  const el = $('runEnd'), news = Object.values(CATALOG).flat().filter((i) => i.stars > before && i.stars <= after), top = [...R.list].sort((a, b) => b.v - a.v), n = R.list.length;
  el.querySelector('b').textContent = r.record && r.old ? 'Neuer Rekord' : r.fresh ? `${r.fresh === 1 ? 'Neuer Stern' : r.fresh + ' neue Sterne'}` : R.over;
  el.querySelector('.pts').innerHTML = `${mark1(r.v)}<em>Punkte</em>`; el.querySelector('.st').textContent = starRow(r.stars);
  el.querySelector('p').textContent = [R.gates && R.gate < R.gates.length ? `Zeit um vor ${R.gate < R.gates.length - 1 ? `Tor ${R.gate + 1}` : 'dem Ziel'}` : '', `${n} ${n === 1 ? 'Trick' : 'Tricks'}`, R.bonus ? `Zeit +${mark1(R.bonus)}` : '', R.crashes ? `${R.crashes} ${R.crashes === 1 ? 'Sturz' : 'Stürze'}` : 'kein Sturz'].filter(Boolean).join(' · ');
  const li = $('runList'); li.innerHTML = ''; top.slice(0, 6).forEach((m, i) => { const d = document.createElement('div'); d.innerHTML = '<i></i><span></span><u></u>'; d.querySelector('i').textContent = i + 1; d.querySelector('span').textContent = m.name; d.querySelector('u').textContent = mark1(m.v); d.className = m.v >= 15000 ? 'a' : m.v >= 7000 ? 'b' : 'c'; li.appendChild(d); });
  const at = rankAt(save, P.MAP.id); el.querySelector('small').textContent = `${at ? `Platz ${at.n} von ${at.of} unter Freunden${at.next ? `, vor dir ${at.next.name} mit ${mark1(at.next.v)}` : ''} · ` : ''}+${r.coins} Münzen${r.bonus ? ` (davon ${r.bonus} für den Rekord)` : r.record ? '' : ` · Dein Rekord ist ${mark1(r.old)}`}${r.next ? ` · ${r.stars ? 'Nächster' : 'Erster'} Stern ab ${mark1(r.next)}` : ' · Alle Sterne geholt'}`;
  el.querySelector('.new').textContent = news.length ? `Freigeschaltet: ${news.map((i) => i.name).join(', ')}` : '';
  el.classList.toggle('rec', r.record && r.v > 0); el.classList.remove('hide'); addCoins(r.coins, r.record && r.old ? 'Rekord' : 'Run'); runMenu();
  $('runRe').classList.toggle('hide', !runClips.length); settle(); playing = false; document.body.classList.remove('playing');
}
function runMenu() {
  dayMenu();
  for (const id of ['hudMake', 'tMake']) $(id).classList.toggle('hide', !P.MAP.make || party.guest);
}
/** what it is about to ride a map in this way, for the view from above: [text, line below] */
function wayText(k, m) {
  const all = party.others.map(([i]) => party.names.get(i)).join(' und '); if (k === 'duel') return [`90 Sekunden gegen ${all}. Es geht los, sobald alle auf der Map sind.`]; if (k === 'whip') return [`Einer macht einen Trick vor, die anderen machen ihn nach. Wer ${WORD} voll hat, ist raus. Es geht los, sobald alle auf der Map sind.`]; if (k !== 'run') return null;
  const r = save.runs[m.id], b = r?.best || 0, n = starsOf(m.id, r), at = rankAt(save, m.id);
  return [m.trail ? `Vom Berg bis ins Ziel. Du hast ${AIR[m.id]?.len ? clock(downhill(AIR[m.id].len)) : 'gut zwei'} Minuten, jedes Tor gibt ${PLUS} Sekunden dazu.` : `Fahr ${CLOCK} Sekunden, wo du willst. Jeder Trick zählt.`, [b ? `Rekord ${mark1(b)}` : '', n < 4 ? `${n ? 'Nächster' : 'Erster'} Stern ab ${mark1(goals(m.id)[n])}` : 'Alle Sterne geholt', at ? at.n ? `Platz ${at.n} von ${at.of}${at.next ? `, vor dir ${at.next.name} mit ${mark1(at.next.v)}` : ' unter Freunden'}` : `${at.next.name} hat hier ${mark1(at.next.v)}` : ''].filter(Boolean).join(' · ')];
}
$('runAgain').onclick = startRun; $('runRe').onclick = () => openReplay([...runClips].sort((a, b) => b.pts - a.pts).slice(0, 4)); $('runMenu').onclick = () => { $('runEnd').classList.add('hide'); openMenu(); };

// ---------------------------------------------------------------- 1 gegen 1
let duel = null;
function startDuel(level, kind = save.duelKind) {
  if (later(() => startDuel(level, kind))) return; if (party.match) return;
  if (duel) endDuel(true); if (run) stopRun();
  const looks = Object.fromEntries(SLOTS.map((sl) => { const l = CATALOG[sl.id]; return [sl.id, l[1 + Math.floor(Math.random() * (l.length - 1))].id]; }));
  const bot = new Bot(scene, level, lookFrom(bikeMode() ? { ...looks, head: Math.random() < 0.7 ? 'hd_fullwhite' : looks.head } : looks, Math.floor(Math.random() * SKINS.length), save.mode));
  { const g = bot.rig.root, on = () => { g.visible = true; }; g.visible = false; if (post.enabled) renderer.setRenderTarget(post.main); (renderer.compileAsync?.(g, camera, scene) ?? Promise.resolve(renderer.compile(g, camera, scene))).then(on, on); renderer.setRenderTarget(null); } // no hitch when the bot appears
  tricks.reset(); hud.comboUpdate([], 0);
  duel = { level, bot, t: 90, start: tricks.total, count: 3, kind, w: kind === 'whip' ? new Referee(['me', 'bot']) : null }; bot.did = (a) => { if (duel?.w && duel.bot === bot && duel.count <= 0) duel.w.landed('bot', parts(a)); };
  if (rode) back ??= herePos(); spawnAt(P.SPAWNS[0].id);
  $('duelBar').classList.toggle('hide', !!duel.w);
  $('duelBot').textContent = `BOT ${level.bot.toUpperCase()}`;
  startPlay();
}
function endDuel(silent = false) {
  if (!duel) return;
  // bank open combos
  tricks.comboT = 0; tricks.update(0, false);
  duel.bot.tricks.comboT = 0; duel.bot.tricks.update(0, false);
  const me = tricks.total - duel.start, bot = duel.bot.score, lv = duel.level;
  duel.bot.dispose(scene);
  $('duelBar').classList.add('hide'); whipOff();
  const d = duel, w = duel.w; duel = null;
  if (silent) return;
  const win = w ? w.over === 'me' : me > bot, tie = w?.over === '';
  if (win) save.duels.won++; else save.duels.lost++; daily.on('duel', win, BOT_LEVELS.indexOf(lv));
  const coins = win ? lv.reward : COINS.lose;
  persist();
  const el = $('duelEnd');
  el.querySelector('b').textContent = win ? 'Gewonnen' : tie ? 'Unentschieden' : 'Verloren';
  el.querySelector('p').textContent = w ? `Du ${letters(w.n.get('me'))} : ${letters(w.n.get('bot'))} Bot ${lv.bot}` : `Du ${fmtN(me)} : ${fmtN(bot)} Bot ${lv.bot}`;
  el.querySelector('small').textContent = win ? `+${coins} Münzen` : `+${coins} Münzen fürs Mitmachen`;
  el.classList.toggle('lose', !win && !tie);
  el.classList.remove('hide');
  addCoins(coins, win ? 'Duell gewonnen' : 'Duell');
  el.querySelector('.bd').textContent = ''; $('duelAgain').textContent = 'Nochmal'; $('duelAgain').onclick = () => { el.classList.add('hide'); startDuel(d.level, d.kind); };
  $('duelMenu').onclick = () => { el.classList.add('hide'); openMenu(); };
  settle(); playing = false; document.body.classList.remove('playing');
}
const fmtN = (n) => Math.round(n * SHOW).toLocaleString('de-CH');
// ---- the trick duel (whip.js): what one sees of it. s: how it stands, me: my id, name: id -> name, t: seconds left
let whipOn = false, whipK = '', whipTurn = '';
/** I have landed something */
function did(a) { if (!duel?.w && !party.match?.k) return; const q = parts(a); if (duel?.w && duel.count <= 0) duel.w.landed('me', q); party.landed(q); }
function whipOff() { if (!whipOn) return; whipOn = false; hud.quiet = false; $('whipBar').classList.add('hide'); if (lent) { lent = null; applyMoves(); } }
function whipShow(s, me, name, t) {
  if (!whipOn) { whipOn = true; whipK = whipTurn = ''; hud.quiet = true; $('whipBar').classList.remove('hide'); } const T = $('whipT'); T.textContent = s.f === 2 ? '' : Math.ceil(t); T.classList.toggle('hot', s.f < 2 && t < 6); const k = JSON.stringify(s); if (k === whipK) return; whipK = k;
  const w = words(s, me, name), must = s.f === 1 && s.q && !s.ok.includes(me) && (s.n.find(([i]) => i === me)?.[1] ?? 9) < WORD.length, [m, out] = must ? lend(moves(), s.q) : [null, []], l = out.length ? m : null; if (JSON.stringify(l) !== JSON.stringify(lent)) { lent = l; applyMoves(); }
  const small = out.length ? lentText(out, bikeMode(), IS_TOUCH) : w[1], K = $('whipK'); K.classList.remove('go', 'ok', 'bad'); if (w[2]) K.classList.add(w[2]); K.firstChild.textContent = w[0]; K.lastChild.textContent = small; const L = $('whipL'); L.textContent = '';
  for (const [i, n] of [...s.n].sort((a, b) => (b[0] === me) - (a[0] === me))) { const d = document.createElement('div'), h = document.createElement('span'), b = document.createElement('b'); d.className = `pl${s.w === i && s.f < 2 ? ' now' : ''}${s.f === 1 && s.ok.includes(i) && s.w !== i ? ' ok' : ''}${n >= WORD.length ? ' out' : ''}`; h.textContent = name(i); [...WORD].forEach((c, j) => { const e = document.createElement('i'); e.textContent = c; if (j < n) e.className = 'on'; b.append(e); }); d.append(h, b); L.append(d); if (i === me) L.append(T); }
  const turn = `${s.r}.${s.f}`; if (turn !== whipTurn) { whipTurn = turn; K.classList.remove('pop'); void K.offsetWidth; } K.classList.add('pop'); // what is new comes in large
}
function openMenu() {
  const was = playing;
  if (duel) endDuel(true); if (run) stopRun();
  runMenu(); if (!party.match) { if (back) dissolve(0.45); goBack(); rememberPos(); }
  playing = false; document.body.classList.remove('playing');
  for (const k in keys) keys[k] = false; for (const k in tapped) tapped[k] = false;
  stick.x = stick.y = 0; knob.style.transform = '';
  updateMenuStats(); reMenu();
  $('menu').classList.remove('hide'); lobby(); party.tell(); settle();
}
let keysT = 0, keysPinned = false;
function showHelp(then) {
  const h = $('help'); h.classList.remove('hide');
  $('helpGo').onclick = () => { h.classList.add('hide'); save.seenHelp = true; persist(); then?.(); };
}
const later = (f) => { if (!moving) return false; after = f; $('menu').classList.add('hide'); return true; }; // a map is still being built: go as soon as it stands
function startPlay() {
  if (later(startPlay)) return;
  if (!save.seenHelp && !IS_TOUCH && !party.match) { $('menu').classList.add('hide'); showHelp(startPlay); return; }
  if (!IS_TOUCH && save.sessions <= 3) { keysT = 60; $('keys').classList.remove('hide'); }
  audio.init(); audio.music = save.music;
  $('menu').classList.add('hide'); if (!playing) softCam(rode ? 1.1 : 1.6); rode = true;
  playing = true; document.body.classList.add('playing'); party.tell();
  if (IS_TOUCH) {
    const el = document.documentElement;
    (el.requestFullscreen?.({ navigationUI: 'hide' }) || Promise.resolve()).then(() => screen.orientation?.lock?.('landscape')).catch(() => {});
  }
  setTimeout(() => $('hint').style.opacity = 0, 7000);
  if (!save.selfV && !duel && !run && !party?.match) { save.selfV = 1; persist(); if (save.sessions > 1 && !save.help) setTimeout(() => hud.toast('Jetzt drehst du selbst', 'Lass los, wenn der Trick fast rum ist', 'bank'), 2400); } // who knows the game from before: turns no longer finish by themselves
}
$('go').addEventListener('click', startPlay);

// ---------------------------------------------------------------- resize
addEventListener('pagehide', () => { if (!ready) return; if (gov.on) { (save.res ??= {})[Q] = gov.steps[Math.max(0, gov.i - 1)].r; if (!save.qSet && gov.i === gov.steps.length - 1 && gov.ms > 23) save.quality = QUALITY[Math.max(0, QUALITY.indexOf(Q) - 1)]; } rememberPos(); persist(); });
function resize() {
  if (replay?.work) return; const s = renderer.domElement.style; let w = VIEW.w, h = VIEW.h; if (replay?.on && replay.tall !== h > w) { if (replay.tall) w = Math.round(h * 9 / 16); else h = Math.round(w * 9 / 16); } // the replay shows the picture in the shape in which it is saved
  renderer.setSize(w, h); s.left = `${Math.round((VIEW.w - w) / 2)}px`; s.top = `${Math.round((VIEW.h - h) / 2)}px`; s.right = s.bottom = 'auto';
  camera.aspect = w / h; camera.updateProjectionMatrix();
  post?.setSize(VIEW.w, VIEW.h);
  if (gov) { if (!IS_TOUCH && Q !== 'low') { showRatio = Math.min(DPR, PX.top); if (showRatio !== renderer.getPixelRatio()) { renderer.setPixelRatio(showRatio); post.setPixelRatio(); } } gov.resize(steps(), PX.std); if (!gov.on && ready) setSharp(); }
}
addEventListener('resize', () => { replay?.turned(); resize(); if (ready) { fitHero(); atlas.turned(); } });

// ---------------------------------------------------------------- replay
let pillT = 0, reBack = null; const pill = () => { pillT = 7; $('rpPill').classList.remove('hide'); };
function reMenu() { $('reRow').classList.toggle('hide', !rode); $('reTop').disabled = !replay.any; }
function openReplay(what, o) {
  if (replay.on || moving || !ready || party.match || maker.on) return; const was = playing, h = (id) => $(id).classList.contains('hide'), from = was ? null : !h('runEnd') ? 'runEnd' : 'menu', pose = hold(rig, pl); dissolve(0.35);
  playing = false; if (!replay.open(what, o)) { playing = was; return; } reBack = { was, from, pose }; for (const k in keys) keys[k] = false; for (const k in tapped) tapped[k] = false; stick.x = stick.y = 0; knob.style.transform = '';
  document.body.classList.remove('playing'); if (from) $(from).classList.add('hide'); pillT = 0; $('rpPill').classList.add('hide'); audio.update(0, { speed: 0, state: 'menu', surface: 'concrete' });
}
function replayClosed() { // the ride goes on exactly where it stood still
  if (IS_TOUCH && document.fullscreenElement) screen.orientation?.lock?.('landscape').catch(() => {});
  const b = reBack; reBack = null; strike(rig, b.pose); rpos.copy(rig.root.position); if (b.was) { playing = true; document.body.classList.add('playing'); updateCamera(0); } else $(b.from).classList.remove('hide');
}
replay = new Replay({ renderer, scene, camera, rig, rec, audio, touch: IS_TOUCH, show: SHOW, post: () => post, gov: () => gov, fx: () => fx, world: () => W, picture: (d) => picture(d, true), music: () => save.music, bike: () => pl.bike, melt: (s) => { if (!replay.tall) dissolve(s); }, closed: replayClosed,
  fit: (again) => { if (again) renderer.setPixelRatio(Q === 'low' ? PX.std : showRatio); resize(); }, others: (v) => { if (duel) duel.bot.rig.root.visible = v; if (!v) best.hide(); } });
$('rpPill').onclick = () => openReplay('last'); $('reTop').onclick = () => openReplay('best'); $('phTop').onclick = () => openReplay('now', { free: true });

// ---------------------------------------------------------------- friends
let withAll = false, going = null, partyOpen = false, newsT = 0, mStart = 0, mSpot = null; // going: the map that is being built
/** a short message that can also be read in the menu */
function news(big, small = '') { const n = $('news'); n.firstChild.textContent = big; n.lastChild.textContent = small; n.classList.add('on'); clearTimeout(newsT); newsT = setTimeout(() => n.classList.remove('on'), 3200); }
/** compiles something new before it is shown for the first time */
const warmUp = (g) => { if (post.enabled) renderer.setRenderTarget(post.main); const p = renderer.compileAsync?.(g, camera, scene) ?? Promise.resolve(renderer.compile(g, camera, scene)); renderer.setRenderTarget(null); return p.catch(() => {}); };
const best = new BestRide({ scene, camera, plain: Q === 'low', warm: warmUp, look: () => look() });
const daily = new Daily({ save, persist, touch: IS_TOUCH, pay: addCoins, done: (t, all) => { hud.toast(all ? 'Alle drei geschafft' : 'Aufgabe geschafft', all ? 'Morgen gibt es neue Aufgaben' : t, 'bank'); } });
const party = new Party({
  save, scene, rig, pl, persist, toast: (a, b) => news(a, b), count: (n) => { if (n > 0) { hud.toast(String(n), `Gegen ${party.others.map(([k]) => party.names.get(k)).join(', ')}`, ''); } else if (!party.match?.k) { hud.toast('Los', '90 Sekunden, mehr Punkte gewinnt', 'bank'); } },
  where: () => ({ map: going?.map ?? P.MAP.id, tod: (going?.tod ?? save.tod) === 'sunset' ? 'sunset' : 'day', park: P.MAPS.find((m) => m.id === (going?.map ?? P.MAP.id))?.make ? parkCode : '', ready: ready && !moving && !maker.on, rides: playing }),
  warm: warmUp,
  points: () => tricks.total - mStart, trick: () => tricks.combo.at(-1) || '',
  whip: whipShow,
  bar: (d) => {
    if (!d) whipOff();
    $('duelBar').classList.toggle('hide', !d); $('ptBoard').classList.toggle('hide', !d?.more); if (!d) return; $('duelTime').textContent = `${Math.floor(Math.ceil(d.t) / 60)}:${String(Math.ceil(d.t) % 60).padStart(2, '0')}`; $('duelMe').textContent = fmtN(d.me); $('duelBot').textContent = d.name; $('duelBotScore').textContent = fmtN(d.pts); $('duelBotTrick').textContent = d.x;
    if (d.more) { const b = $('ptBoard'); b.textContent = ''; for (const r of d.more) { const e = document.createElement('div'), v = document.createElement('b'); e.className = r.me ? 'me' : ''; e.textContent = r.name; v.textContent = fmtN(r.pts); e.append(v); b.append(e); } }
  },
  follow: (map, tod, park) => {
    if (moving || !ready || replay.on) return; const make = P.MAPS.find((m) => m.id === map).make;
    if (map === P.MAP.id && tod === (save.tod === 'sunset' ? 'sunset' : 'day')) { if (make && park !== parkCode) { layPark(P.readPark(park), park); if (P.heightAt(pl.pos.x, pl.pos.z) > pl.pos.y + 0.15) spawnAt('start'); relight(1500); party.tell(); } return; } const was = playing; if (shopOpen) closeShop();
    if (was) { if (duel) endDuel(true); if (run) stopRun(); goBack(); rememberPos(); playing = false; document.body.classList.remove('playing'); } goTo(map, tod, true, make ? park : undefined); if (was) later(startPlay);
  },
  begin: (k) => {
    if (shopOpen) closeShop(); closeParty(true); for (const id of ['duelEnd', 'runEnd', 'help', 'invite']) $(id).classList.add('hide'); if (duel) endDuel(true); if (run) stopRun(); if (rode) back ??= herePos();
    const s = P.SPAWNS[0], y = P.heightAt(s.x, s.z), x = s.x + Math.cos(s.yaw) * k * 1.7, z = s.z - Math.sin(s.yaw) * k * 1.7, ok = Math.abs(P.heightAt(x, z) - y) < 0.12 && !P.SOLIDS.some((o) => o.x !== undefined && Math.hypot(o.x - x, o.z - z) < o.r + 0.8); dissolve(0.35);
    spawnAt(s.id); if (ok) placeAt(x, z, s.yaw); mSpot = [pl.pos.x, pl.pos.z, s.yaw]; mStart = tricks.total; startPlay();
  },
  finish: () => { tricks.comboT = 0; tricks.update(0, false); return tricks.total - mStart; },
  off: (n) => { // the one who leads rides off: everybody in the lobby comes along
    if (playing || maker.on || replay.on || party.match) return; if (shopOpen) { news(`${n} fährt los`, 'Komm dazu, sobald du fertig bist'); return; } for (const id of ['duelEnd', 'runEnd', 'sets']) $(id).classList.add('hide'); if (atlas.on) atlas.close(true); closeParty(true); startPlay();
  },
  stop: () => { news('Duell abgebrochen'); if (playing) openMenu(); },
  result: ({ list, win, tie, word }) => {
    const val = (r) => (word ? letters(r.n) : fmtN(r.pts));
    const el = $('duelEnd'), o = list.find((r) => !r.me), me = list.find((r) => r.me), coins = win ? 60 : tie ? 40 : 20, bd = el.querySelector('.bd'); for (const k in keys) keys[k] = false; for (const k in tapped) tapped[k] = false; if (shopOpen) closeShop(); closeParty(true); $('menu').classList.add('hide');
    el.querySelector('b').textContent = win ? 'Gewonnen' : tie ? 'Unentschieden' : list.length > 2 ? `Platz ${list.indexOf(me) + 1}` : 'Verloren'; el.querySelector('p').textContent = list.length === 2 ? `Du ${val(me)} : ${val(o)} ${o.name}` : ''; bd.textContent = '';
    if (list.length > 2) for (const r of list) { const e = document.createElement('div'), n = document.createElement('span'), v = document.createElement('span'); e.className = r.me ? 'me' : ''; n.textContent = r.name; v.textContent = val(r); e.append(n, v); bd.append(e); }
    el.querySelector('small').textContent = `+${coins} Münzen`; el.classList.toggle('lose', !win && !tie); el.classList.remove('hide'); addCoins(coins, 'Duell mit Freunden');
    $('duelAgain').textContent = party.host ? 'Revanche' : 'Zusammen weiterfahren'; $('duelAgain').onclick = () => { el.classList.add('hide'); if (party.host && party.together) party.begin(word ? 1 : 0); else { goBack(); startPlay(); } }; $('duelMenu').onclick = () => { el.classList.add('hide'); openMenu(); }; settle(); playing = false; document.body.classList.remove('playing');
  },
  ask: (name, yes) => { const c = $('invite'); c.querySelector('b').textContent = name; c.classList.remove('hide'); $('invNo').onclick = () => c.classList.add('hide'); $('invYes').onclick = () => { c.classList.add('hide'); if (playing) openMenu(); openParty(); yes(); }; },
});
const ptUi = friendsPanel(party, { map: () => (going ? P.MAPS.find((m) => m.id === going.map) : P.MAP)?.name ?? '', id: () => going?.map ?? P.MAP.id, trail: () => /^dh_/.test(going?.map ?? P.MAP.id), close: (menu) => closeParty(!menu), ride: () => startPlay(), keep: () => (party.guest && P.MAP.make ? () => { if (keepPark(P.getPark(), `Von ${clean(party.lead()?.n)}`.slice(0, 18))) news('Park gespeichert', 'Du findest ihn unter „Park bauen“ bei deinen Parks'); } : null), joined: () => { if (!ready) return; runMenu(); lobby(); if (party.together !== withAll) { withAll = party.together; if (!playing && !shopOpen) { softCam(0.9); fitHero(); } } } });
// ---- the creative mode
var parkCode = P.MAP.make ? P.packPark(P.getPark()) : '', lightT = 0; // parkCode: the park that stands on this map, as text
const myPark = () => P.readPark(save.parks[save.parkI || 0]?.c), park0 = () => save.parks[save.parkI || 0];
/** other pieces on the same ground */
function layPark(list, code = P.packPark(list)) { P.rebuildPark(list, W.around); stage.repark(); mapReady(); parkCode = code; }
/** a moment after the last change: light and shadows for what stands there now */
function relight(ms = 0) { clearTimeout(lightT); lightT = setTimeout(() => { if (P.MAP.make && !moving) stage.relight(() => !moving).catch((e) => console.warn(e)); }, ms); }
const pickPark = (i) => { save.parkI = i; persist(); maker.show(myPark()); };
const maker = new Maker({
  camera, scene, view: VIEW, toast: news, build: (l) => { layPark(l); spawnAt('start'); clearTimeout(lightT); lightT = setTimeout(() => { if (maker.on && !maker.drag) stage.reshade(); }, 350); }, saved: () => { park0().c = parkCode; persist(); party.tell(); },
  ride: () => { leaveMaker(); startPlay(); }, done: () => { leaveMaker(); $('menu').classList.remove('hide'); lobby(); updateMenuStats(); settle(); },
  parks: () => ({ list: save.parks, i: save.parkI || 0 }), pick: pickPark, rename: (n) => { park0().n = clean(n); persist(); maker.ui(); },
  fresh: () => { if (save.parks.length >= 8) return; save.parks.push({ n: `Park ${save.parks.length + 1}`, c: '' }); pickPark(save.parks.length - 1); }, add: (l) => keepPark(l),
  remove: (i) => { save.parks.splice(i, 1); const k = save.parkI || 0; if (i === k) pickPark(Math.max(0, k - 1)); else { if (i < k) save.parkI = k - 1; persist(); maker.ui(); } },
});
function keepPark(l, n = 'Vom Freund') { if (save.parks.length >= 8) { news('Du hast schon 8 Parks', 'Lösch zuerst einen'); return false; } save.parks.push({ n, c: P.packPark(l) }); persist(); if (maker.on) pickPark(save.parks.length - 1); return true; }
async function openMaker() {
  if (moving || !ready || replay.on || party.match || maker.on) return; if (party.guest) { news('Dein Freund wählt die Map', 'Verlass den Raum, wenn du selbst bauen willst'); return; }
  if (duel) endDuel(true); if (run) stopRun(); if (shopOpen) closeShop(); closeParty(true); playing = false; document.body.classList.remove('playing'); for (const k in keys) keys[k] = false; for (const k in tapped) tapped[k] = false;
  if (!P.MAP.make) { await goTo(bikeMode() ? 'bau2' : 'bau'); if (!P.MAP.make) return; } else if (parkCode !== P.packPark(myPark())) layPark(myPark()); back = null; $('menu').classList.add('hide'); document.body.classList.add('making'); post.setLens(0); lens.k = 0; maker.open(P.getPark());
}
function leaveMaker() { maker.close(); document.body.classList.remove('making'); back = null; delete save.pos?.[P.MAP.id]; spawnAt('start'); poise.snap = true; relight(60); runMenu(); }

// ---- the map of the world: pick a place, see it from above, fly down to it
const atlas = new Atlas({
  view: VIEW, touch: IS_TOUCH, maps: (mode) => P.MAPS.filter((m) => !mode || !!m.bike === (mode === 'bike')), now: () => P.MAP, mode: () => save.mode, fresh: isNew,
  stars: (id) => (RUN_MAPS.includes(id) ? starRow(starsOf(id, save.runs[id])) : ''), here: () => ({ spot: save.spot, pos: pl.pos.toArray() }), shut: () => { $('menu').classList.remove('hide'); lobby(); updateMenuStats(); fitHero(); }, build: () => openMaker(),
  ways: (m) => (!RUN_MAPS.includes(m.id) ? [] : party.together ? [['free', 'Frei fahren'], ['duel', 'Duell'], ['whip', 'Trick-Duell']].slice(0, m.trail ? 2 : 3) : [['free', 'Frei fahren'], ['run', m.trail ? 'Auf Zeit' : `${CLOCK} Sekunden`], ['bot', 'Gegen Bot']].slice(0, m.trail ? 2 : 3)), text: wayText,
  go: async (id, spot, way) => {
    if (party.guest) { news('Dein Freund wählt die Map', 'Verlass den Raum, wenn du selbst wählen willst'); return; }
    if (id !== P.MAP.id) { await goTo(id); if (P.MAP.id !== id) return; } const s = P.SPAWNS.find((e) => e.id === spot) || P.SPAWNS[0], q = atlas.dive(way === 'bot' || (way === 'run' && P.TRAIL) ? P.SPAWNS[0].id : s.id); back = null; rode = false; if (duel) endDuel(true); if (run) stopRun(); spawnAt(s.id); updateRig(0); atlas.close(true);
    if (way === 'run') startRun(); else if (way === 'bot') startDuel(BOT_LEVELS[save.botLv | 0] || BOT_LEVELS[0]); else startPlay(); if (way === 'duel' || way === 'whip') party.soon(way === 'whip' ? 1 : 0); if (!playing || !q) return;
    updateRig(0); const x = q.pos[0] - rpos.x, z = q.pos[2] - rpos.z; Object.assign(blend, { t: 0, d: P.TRAIL ? 3.2 : 2.5, far: true, k: q.k, round: q.round, turn: null, q: { a: Math.atan2(x, z), d: Math.hypot(x, z), h: q.pos[1] - rpos.y, x: q.x, y: q.y, f: q.f } });
  },
});
/** here: straight to the view from above of the place he is riding in */
function openAtlas(here = false) { if (moving || !ready || replay.on || maker.on || party.match || atlas.on) return; if (playing) openMenu(); if (shopOpen) closeShop(); atlas.open(here); $('menu').classList.add('hide'); }
function openParty() { if (moving && !party.room) return; if (shopOpen) closeShop(); partyOpen = true; $('menu').classList.add('hide'); ptUi.open(); }
/** go: straight on into the game, the menu stays closed */
function closeParty(go = false) { if (!partyOpen) return; partyOpen = false; ptUi.close(); if (!go) { $('menu').classList.remove('hide'); lobby(); updateMenuStats(); fitHero(); } }

// ---------------------------------------------------------------- loop
const beat = new Beat(); let acc = 0, last = performance.now(), T = 0, menuT = 0;
let fpsN = 0, fpsT = 0; const fps = (now) => { fpsN++; if (now - fpsT < 500) return; $('fps').textContent = `${Math.round((fpsN * 1000) / (now - fpsT))} FPS`; fpsN = 0; fpsT = now; };
function frame(now) {
  requestAnimationFrame(frame); if (save.fps) fps(now); if (veiled) { last = now; gov.rest(); return; } if (atlas.on && !moving && atlas.el.style.opacity !== '0') { const ms = now - last; last = now; gov.rest(); party.tick(Math.min(ms, 200) / 1000, false, false); return; }
  if (replay.on) { const ms = now - last; last = now; if (!replay.work) gov.tick(ms); party.tick(Math.min(ms, 200) / 1000, false, false); const d = replay.frame(beat.next(ms) / 1000); if (d >= 0) picture(d, true); return; }
  const ms = now - last; if (lens.k > 0) gov.rest(); else gov.tick(ms); // the blur of the menu says nothing about the game
  let dt = beat.next(ms) / 1000; last = now;
  T += dt; time.value = LIVE.uWind.value = T;
  if (maker.on) { updateRig(dt); maker.frame(dt); audio.update(dt, { speed: 0, state: 'menu', surface: 'concrete' }); }
  else if (playing) {
    readInput();
    acc += dt;
    let n = 0;
    const auto = window.__game?.auto;
    const stopAt = window.__game?.stopAt;
    while (acc >= DT && n < 40) {
      if (stopAt !== undefined && pl.time - (window.__game.t0 || 0) >= stopAt) { acc = 0; break; }
      if (auto) { const a = auto(pl.time - (window.__game.t0 || 0)); for (const k in inp) inp[k] = !!a[k]; inp.jumpReleased = !!a._jr; inp.turn = inp.twist = (inp.left ? 1 : 0) - (inp.right ? 1 : 0); inp.flip = (inp.down ? 1 : 0) - (inp.up ? 1 : 0); }
      if (!((duel?.count ?? 0) > 0) && !party.hold) { pl.step(DT, inp); if (duel) duel.bot.step(DT); }
      acc -= DT; n++;
    }
    if (n >= 40) acc = 0;
    if (pl.state === 'grind') { const G = pl.grind, st = Math.min(1, dt * 60); if (G.r.type !== 'ledge') fx.sparks(pl.pos.x, pl.pos.y + 0.02, pl.pos.z, pl.vel.x, pl.vel.y, pl.vel.z, Math.random() < 0.95 * st ? 3 + (Math.random() * 4 | 0) : 0); else if (Math.random() < 0.3 * st) fx.trail('concrete', pl.pos.x, pl.pos.y, pl.pos.z, pl.vel.x, pl.vel.z, 0.8); }
    wheelDust(dt);
    if (P.TUTORIAL.length) { if (pl.vel.length() > (pl.bike ? 6.95 : 5.5) && pl.state === 'ground') tutDone('push'); updateTut(); }
    chgEl.classList.toggle('on', pl.charge > 0.03 && pl.state !== 'air' && pl.state !== 'crash');
    if (pl.charge > 0.03) chgBar.style.width = `${Math.round((1 - (1 - pl.charge) ** 2) * 100)}%`;
    const banked = tricks.update(dt, pl.state !== 'ground' || !!pl.manual);
    if (banked) { bank(banked); }
    if (duel) {
      if (duel.count > 0) {
        const c0 = Math.ceil(duel.count); duel.count -= dt; const c1 = Math.ceil(duel.count);
        if (c1 !== c0) { if (c1 > 0) { hud.toast(String(c1), `${duel.w ? 'Trick-Duell' : '1 gegen 1'} gegen Bot ${duel.level.bot}`, ''); } else if (!duel.w) { hud.toast('Los', '90 Sekunden, mehr Punkte gewinnt', 'bank'); } }
      } else if (duel.w) { const R = duel.w; R.tick(dt, (i) => (i === 'me' ? pl : duel.bot.pl).state === 'air'); duel.bot.ask(R.ph === 1 && R.over === null && !R.ok.has('bot') ? R.want : null); whipShow(R.state, 'me', (i) => (i === 'me' ? 'Du' : `Bot ${duel.level.bot}`), Math.max(0, R.t)); } else duel.t -= dt;
      duel.bot.render(dt);
      $('duelTime').textContent = `${Math.floor(Math.max(0, duel.t) / 60)}:${String(Math.floor(Math.max(0, duel.t) % 60)).padStart(2, '0')}`;
      $('duelMe').textContent = fmtN(tricks.total - duel.start + (tricks.comboPts ? 0 : 0));
      $('duelBotScore').textContent = fmtN(duel.bot.score);
      $('duelBotTrick').textContent = duel.bot.lastT > 0 ? duel.bot.last : '';
      if (duel.w ? duel.w.over !== null : duel.t <= 0) endDuel();
    }
    if (P.TRAIL && !moving) trailTick(dt); if (P.MAP.lifts && !moving) liftTick(); backTick(dt);
    if (run && !moving) runTick(dt);
    if (keysT > 0) { keysT -= dt; if (keysT <= 0 && !keysPinned) $('keys').classList.add('hide'); }
    // HUD
    const a = pl.air;
    hud.live(a ? airName(a, true) : pl.state === 'grind' ? `${tricks.grindOn ? tricks.grindOn + ' ' : ''}${pl.grind.style}` : pl.manual ? `${pl.manual.fakie ? 'Fakie ' : ''}${pl.manual.nose ? 'Nose Manual' : 'Manual'}` : '');
    hud.balance(pl.manual ? pl.manual.bal : pl.state === 'grind' ? pl.grind.bal : null);
    hud.frame({ total: tricks.total, best: Math.max(save.best, tricks.best), speed: !pl.bike && pl.air && !pl.air.vert ? Math.hypot(pl.vel.x, pl.vel.z) : pl.vel.length(), zone: P.zoneName(pl.pos.x, pl.pos.z) });
    audio.update(dt, { speed: pl.vel.length(), state: pl.state, surface: surfaceAt(pl.pos.x, pl.pos.z), pl, hall: P.MAP.theme === 'hall' || P.MAP.theme === 'hangar' });
    updateRig(dt); rec.frame(dt, rig, pl, groundAt(pl.pos.x, pl.pos.z));
    updateCamera(dt); applyBlend(dt); if (pillT > 0 && (pillT -= dt) <= 0) $('rpPill').classList.add('hide');
    if (window.__game?.freeze) { const f = window.__game.freeze; if (f.q) place(camera, rpos, f.q); else { camera.position.fromArray(f.cam); camera.lookAt(f.look[0], f.look[1], f.look[2]); } }
  } else {
    best.hide(); if (shopOpen && demo.id) demoRig(dt); else updateRig(dt);
    menuT += dt;
    if (shopOpen) {
      // shop: glide to the part that is being picked, turning slowly
      const F = { scooter: [2.35, 0.85, 0.72], bike: [2.75, 0.95, 0.62], cut: [0.95, 1.72, 1.6], head: [1.0, 1.72, 1.6], glasses: [0.8, 1.66, 1.6], hair: [0.95, 1.72, 1.6], top: [1.8, 1.4, 1.15], pants: [1.45, 0.8, 0.6], shoes: [0.95, 0.4, 0.14], extra: [1.6, 1.4, 1.2], tricks: [3.7, 2.0, 1.55] }[shopSlot] ?? [2.6, 1.35, 0.85], k = 1 - Math.exp(-dt * 4.5);
      if (shopWay.slot !== shopSlot || shopWay.at.distanceToSquared(pl.pos) > 0.01) { const D = F[0] * 1.35, up = D * 0.42, fresh = !shopWay.slot, w = Math.atan2(pl.nose.x, pl.nose.z) + (shopSlot === 'extra' ? Math.PI - 0.5 : 0.6); Object.assign(shopWay, hero.arc(P, pl.pos, w, D, F[1], Math.max(0, F[2] - up), Math.min(1.9, F[2] + up)), { slot: shopSlot }); shopWay.at.copy(pl.pos); shopWay.t = shopWay.half < 4 ? Math.asin(clamp(wrapPi(w - shopWay.c) / shopWay.half, -1, 1)) * Math.max(shopWay.half, 0.3) / 0.35 : 0; if (fresh) shopWay.a = w; }
      shopCam ??= [2.6, 1.35, 0.85]; for (let i = 0; i < 3; i++) shopCam[i] += (F[i] - shopCam[i]) * k; const edge = VIEW.box($('shop').firstElementChild).right / VIEW.w; // where the cards end, as a share of the screen: the rider stands in the middle of what they leave free
      shopWay.t += dt; shopWay.a += wrapPi((shopWay.half < 4 ? shopWay.c + shopWay.half * Math.sin(shopWay.t * 0.35 / Math.max(shopWay.half, 0.3)) : shopWay.c + shopWay.t * 0.35) - shopWay.a) * (1 - Math.exp(-dt * 3.2)); // round him, or to and fro where something stands in the way
      const g = P.heightAt(rpos.x + Math.sin(shopWay.a) * shopCam[0] * 1.35, rpos.z + Math.cos(shopWay.a) * shopCam[0] * 1.35) + 0.35 - rpos.y; place(camera, _q3.set(rpos.x, rpos.y + shopCam[2] - MID, rpos.z), { a: shopWay.a, d: shopCam[0] * 1.35, h: Math.max(shopCam[1], g) - shopCam[2] + MID, x: VIEW.w / VIEW.h > 1.2 ? edge : 0, y: 0, f: 55 });
    } else {
      place(camera, rpos, hero.frame(dt));
    }
    applyBlend(dt);
    audio.update(dt, { speed: 0, state: 'menu', surface: 'concrete' });
  }
  party.tick(dt, !shopOpen && !moving && !maker.on, !shopOpen && !moving && !maker.on, playing ? 0 : 1.3, inLobby() ? beside : null); softBack(dt, ms); picture(dt);
}
/** everything that follows the camera, then the picture itself. again: drawn by the replay, dt is the time that passes in the world */
function picture(dt, again = false) {
  if (again) { T += dt; time.value = LIVE.uWind.value = T; rpos.copy(replay.pos); }
  fx.update(dt);
  updateSun(dt);
  W.sky.position.copy(camera.position); if (W.ticks) { const hold = W.sun.shadow.part > 0; for (const t of W.ticks) t(camera.position, camera, hold); } // hold: a shadow map is half drawn, so nobody changes its model now
  W.crowd?.update(dt, camera.position, rpos, playing || again);
  if (flash > 0) { flashEl.style.opacity = flash * 1.6; flash = Math.max(0, flash - dt); } else if (flashEl.style.opacity !== '0') flashEl.style.opacity = 0;
  rig.contact(SHARED.uBlob.value); aimCaster();
  post.render(dt, T, playing ? clamp((pl.vel.length() - 9) / 8, 0, 1) : 0);
}

// ---------------------------------------------------------------- boot
(async () => {
  try {
    await build();
    save.spot = null; comeBack(); if (!await tune()) return; if (lens.ok) { post.setLens(4.5, 0.019); post.render(0.016, 0, 0); post.setLens(0); }
    buildMenu();
    ready = true;
    $('load').classList.add('fade');
    setTimeout(() => $('load').remove(), 700);
    $('menu').classList.remove('hide'); lobby(); settle(0);
    requestAnimationFrame(frame); setTimeout(() => audio.render(), 1200);
    window.__game = { audio, best, daily, lens, replay, rec, openReplay, goTo, openMenu, get rode() { return rode; }, stage, renderer, scene, get post() { return post; },  gov, pl, rig, tricks, P, camera, scene, renderer, inp, keys, save, startRun, get run() { return run; }, openShop, shopTo: (x) => { shopSlot = x; renderShop(); }, get demo() { return demo; }, party, openParty, atlas, openAtlas, maker, openMaker, get moves() { return moves(); }, startDuel: (i, k) => startDuel(BOT_LEVELS[i], k), get duel() { return duel; } };
    updateMenuStats();
    { const c = new URLSearchParams(location.search).get('mit'); if (c) { openParty(); party.join(c); } else if (save.party) party.start(); } // friends who have ridden together find each other again
  } catch (e) {
    console.error(e);
    loadTxt.textContent = 'Fehler: ' + e.message;
  }
})();
