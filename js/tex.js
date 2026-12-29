// Photo-scanned surfaces (CC0): colour and normal/roughness, decoded off the main thread, shared by all maps.
import * as THREE from 'three';
import { leafLight } from './noise.js';
const cache = new Map(); let DIR = 'tex/', ANISO = 8;
export const aniso = () => ANISO;
export function texSetup(small, aniso) { DIR = small ? 'tex/m/' : 'tex/'; ANISO = aniso; }
const bmp = new THREE.ImageBitmapLoader(); bmp.setOptions({ imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
let use = 0; export const newUse = () => { use++; };
// an: how much of the sharpening along flat views a surface gets: all of it for colour, a quarter for bumps, none for soft noise
export function image(file, srgb = true, repeat = true, an = srgb ? 1 : 0.25) {
  const k = DIR + file; if (cache.has(k)) { const c = cache.get(k); c.userData.use = use; return c; }
  const t = new THREE.Texture(); t.flipY = false; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = Math.max(1, ANISO * an); t.userData.shared = true; t.userData.use = use;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.ready = new Promise((ok) => { const go = (n) => bmp.load(k, (b) => { t.image = b; t.needsUpdate = true; ok(t); }, undefined, () => (n ? setTimeout(() => go(n - 1), 400) : ok(t))); go(2); });
  cache.set(k, t); return t;
}
export const scan = (name) => ({ map: image(`${name}_c.webp`), nr: image(`${name}_n.webp`, false), name });
export const mask = () => image('mask.webp', false, true, 0);
/** mask() with a fourth channel: the round spots of sun that find their way through a closed roof of leaves, over and over every T metres. dir: where the sun stands */
export function glade(o) {
  const k = 'glade', m = mask(); if (cache.has(k)) { const c = cache.get(k); c.userData.use = use; return c; } if (!o || !m.image) return m;
  const n = o.n, px = n / o.T, c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(m.image, 0, 0, n, n); const d = g.getImageData(0, 0, n, n).data, a = new Float32Array(n * n);
  leafLight(a, n, px, o.dir.x, o.dir.z, o.long);
  for (let i = 0; i < n * n; i++) d[i * 4 + 3] = 255 * a[i] | 0;
  const t = new THREE.DataTexture(new Uint8Array(d.buffer), n, n, THREE.RGBAFormat); Object.assign(t, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: ANISO }); t.needsUpdate = true; t.userData = { shared: true, use }; cache.set(k, t); return t;
}
// the textures of the map being built, handed over one by one so nothing stutters
export async function usedReady(each) { let t0 = performance.now(); for (const t of [...cache.values()]) if (t.userData.use === use) { await t.ready; if (t.image && !t.userData.onCard) { each(t); t.userData.onCard = true; if (performance.now() - t0 > 7) { await new Promise((r) => setTimeout(r, 0)); t0 = performance.now(); } } } }
// memory on the graphics card goes back when a map no longer needs a surface; the decoded picture stays
export function evict() { for (const t of cache.values()) if (t.userData.use !== use && !t.userData.keep) { t.dispose(); t.userData.onCard = false; } }
// shared-exponent light map -> half floats, columns rolled so that the picture's sun stands where the game's sun is (three.js reads +x in the middle)
export function skyLight(b64, roll, ground) {
  const q = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)), W = 256, H = 128, o = new Uint16Array(W * H * 4), hf = THREE.DataUtils.toHalfFloat, sh = ((Math.round(roll * W) % W) + W) % W;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const k = (j * W + (i + sh + W / 2) % W) * 4, d = (j * W + i) * 4, e = 2 ** (q[k + 3] - 128) / 256; for (let c = 0; c < 3; c++) o[d + c] = hf(j < H / 2 ? ground[c] : q[k + c] * e); o[d + 3] = hf(1); }
  const t = new THREE.DataTexture(o, W, H, THREE.RGBAFormat, THREE.HalfFloatType); t.mapping = THREE.EquirectangularReflectionMapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}
