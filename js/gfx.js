// Light that all surfaces share: baked sky visibility and bounced sun light over the park's height field,
// a sharp shadow map near the rider with real penumbras, a second one for the whole map, and haze lit by the sun.
import * as THREE from 'three';

const px = (r, g, b, a, type = THREE.HalfFloatType) => { const t = new THREE.DataTexture(new Uint16Array([r, g, b, a].map((v) => THREE.DataUtils.toHalfFloat(v))), 1, 1, THREE.RGBAFormat, type); t.needsUpdate = true; return t; };
const white = () => { const t = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); t.needsUpdate = true; return t; };
// stands in until a real map exists: a shadow sampler must never be left without a depth texture
const noDepth = () => { const t = new THREE.DepthTexture(1, 1, THREE.UnsignedIntType); t.compareFunction = THREE.LessEqualCompare; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
export const U = {
  uGI: { value: px(0, 0, 0, 1) }, uGH: { value: px(0, 0, 0, 0) }, uGIBox: { value: new THREE.Vector4(0, 0, 1e-6, 1e-6) }, uGround: { value: new THREE.Vector3(0.3, 0.3, 0.3) }, uGIOn: { value: 0 },
  uFar: { value: noDepth() }, uSunD: { value: noDepth() }, uFarM: { value: new THREE.Matrix4() }, uFarOn: { value: 0 }, uFarTx: { value: new THREE.Vector2() }, uFarN: { value: 0.1 },
  uBlob: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, -999, 0, 0.1)) }, // wheels, deck and rider as balls: they hide the sky from the ground close to them
  uLift: { value: new THREE.Vector2(0.3, 5) }, // between these heights light that comes from the ground fades away
  uGrS: { value: new THREE.Vector3(1, 1, 1) }, uGrH: { value: new THREE.Vector3(1, 1, 1) }, uGrL: { value: new THREE.Vector3() }, // colour grading: tint of the shadows, tint of the lights, what is added to black
  uWetP: { value: new THREE.Vector4(0.56, 1, 1, 0) }, // rain: from which value of the noise there is a puddle, rings of drops, how strongly the street mirrors
  uEnc: { value: 0 }, // 1 while the picture goes into the multisampled target, see ENC
  uCook: { value: white() }, uCookP: { value: new THREE.Vector4(0, 0, 0, 0) }, uCookD: { value: new THREE.Vector2() }, // shade of high boughs, as seen on the ground; uCookP.z < 0: spots of sun under real ones instead
  uSoft: { value: 0 }, // evening: takes some of the sun from faces turned straight at it, or bright things burn out while the ground only just catches the light
  uAmb: { value: new THREE.Vector3(1, 1, 1) }, // light from the sky takes on the colour of what it came through
  uPen: { value: new THREE.Vector2(0.004, 0.0008) }, uSunW: { value: new THREE.Vector3(0, 1, 0) },
  uHaze: { value: new THREE.Color(0.8, 0.85, 0.95) }, uHazeSun: { value: new THREE.Color(1, 0.9, 0.7) }, uHazeP: { value: new THREE.Vector4(0.0011, 0.012, 0.92, 4) }, // density, height falloff, max, sun tightness
};
// changes every picture and belongs to no map: the rider's own shadow map, and where the kept shadow map around the rider counts
export const LIVE = { uMir: { value: white() }, uMirM: { value: new THREE.Matrix4() }, uMirS: { value: new THREE.Vector4(1, 0, 0, 0) }, /* the street seen from below, see rain.js */ uRid: { value: noDepth() }, uRidM: { value: new THREE.Matrix4() }, uRidP: { value: new THREE.Vector4(0.5, 0.1, 0.002, 0.001) }, uNearC: { value: new THREE.Vector3(0.5, 0.5, 2) }, uWind: { value: 0 } };
export const SHT = { value: 0 }; // time as the shadows of leaves see it: stands still while their map is kept
export const RIDER = 5, MIRROR = 14; // layers: everything the rider carries, everything a wet street mirrors
export const FINE = { on: true };

// Brightness is squeezed into 0..1 before the samples of a pixel are averaged and opened again afterwards (post.js).
// Otherwise one sample of bright sky outweighs three of a leaf or a rail, and every edge against the sky frays.
export const ENC = 'if (uEnc > 0.5) gl_FragColor.rgb /= 1.0 + max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b));';

// every material gets the shared uniforms, whatever else it does to its shader
Object.defineProperty(THREE.Material.prototype, 'onBeforeCompile', {
  configurable: true,
  get() { const f = this._obc; return (sh, r) => { Object.assign(sh.uniforms, U, LIVE); f?.call(this, sh, r); }; },
  set(f) { this._obc = f; },
});
THREE.Material.prototype.customProgramCacheKey = function () { return 'g' + (this._obc ? this._obc.toString() : ''); };

const C = THREE.ShaderChunk;
{ let t = C.tonemapping_pars_fragment; const i = t.indexOf('vec3 ACESFilmicToneMapping'); let e = t.indexOf('{', i); for (let d = 1; d;) { const ch = t[++e]; d += ch === '{' ? 1 : ch === '}' ? -1 : 0; }
  C.tonemapping_pars_fragment = t.slice(0, i) + `
uniform vec3 uGrS, uGrH, uGrL;
vec3 gCurve(vec3 x){ // Uchimura: toe, straight middle, shoulder
  const float P = 1.0, a = 1.04, m = 0.2, l = 0.36, c = 1.22; float l0 = (P - m) * l / a, S0 = m + l0, S1 = m + a * l0, C2 = a * P / (P - S1); vec3 w0 = 1.0 - smoothstep(0.0, m, x), w2 = step(m + l0, x), w1 = 1.0 - w0 - w2;
  return m * pow(x / m, vec3(c)) * w0 + (m + a * (x - m)) * w1 + (P - (P - S1) * exp(-C2 * (x - S0) / P)) * w2; }
vec3 ACESFilmicToneMapping(vec3 color){ color = max(color * toneMappingExposure, vec3(0.0)); float mx = max(color.r, max(color.g, color.b)); color = mix(color, vec3(mx), 0.05 * smoothstep(0.9, 2.6, mx) + 0.4 * smoothstep(4.0, 16.0, mx)); vec3 k = gCurve(color); vec3 h = color / max(mx, 1e-4) * gCurve(vec3(mx)).x; k = clamp(mix(k, h, 0.4 * (1.0 - smoothstep(0.6, 2.2, mx))), 0.0, 1.0);
  float gl = dot(k, vec3(0.2126, 0.7152, 0.0722)); return clamp(k * mix(uGrS, uGrH, smoothstep(0.0, 0.42, gl)) + uGrL * (1.0 - gl), 0.0, 1.0); }` + t.slice(e + 1); }
C.lights_pars_begin += `
#ifndef GFX_PARS
#define GFX_PARS
#ifndef GFX_SUN
#define GFX_SUN
uniform vec3 uSunW;
#endif
uniform sampler2D uGI, uGH;
#ifdef COOK
uniform sampler2D uCook;
#endif
#if defined(COOK) || defined(GLADE)
uniform vec4 uCookP; uniform vec2 uCookD;
#endif
#if defined(COOK) || defined(GLADE) || defined(WET)
uniform float uWind;
#endif
uniform vec2 uLift;
#ifdef WET
uniform sampler2D uMir; uniform mat4 uMirM; uniform vec4 uMirS, uWetP; vec3 wtOpen(vec2 q){ vec3 c = texture2D(uMir, q).rgb; c *= c; return c / (1.0 - min(max(c.r, max(c.g, c.b)), 0.94)); }
float wtH(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
// rings on water: one drop per cell, each at its own time and every time somewhere else, its ring never leaves the cell
vec2 wtRing(vec2 p, float t){ vec2 g = floor(p), f = p - g; t += wtH(g) * 9.0; float j = floor(t), k = t - j; vec2 d = f - 0.32 - 0.36 * vec2(wtH(g + j * 1.7 + 3.1), wtH(g + j * 2.3 + 8.7)); float r = length(d), a = (r - k * 0.3) * 30.0; return d / max(r, 1e-3) * sin(a * 2.2) * exp(-a * a) * (1.0 - k) * (1.0 - k); }
#endif
uniform highp sampler2DShadow uFar, uSunD, uRid; uniform mat4 uRidM; uniform vec4 uRidP; uniform vec3 uNearC; uniform vec4 uGIBox; uniform vec3 uGround, uAmb; uniform float uGIOn, uFarOn, uFarN, uSoft; uniform mat4 uFarM; uniform vec2 uPen, uFarTx; uniform vec4 uBlob[4];
vec2 gVogel(int i, float n, float a, float j){ float r = sqrt((float(i) + j) / n), t = float(i) * 2.39996323 + a; return r * vec2(cos(t), sin(t)); }
// a disc for the softness, and across it a second one as large as the pixel is on the ground: far edges stay smooth instead of turning into steps
vec2 gTap(vec2 v, float r, mat2 px){ return v * r + px * vec2(v.x * v.x - v.y * v.y, 2.0 * v.x * v.y); }
mat2 gPixel(vec2 c, float m){ vec2 x = dFdx(c), y = dFdy(c); return mat2(x * min(1.0, m / max(length(x), 1e-7)), y * min(1.0, m / max(length(y), 1e-7))); }
#endif
`;
const body = C.shadowmap_pars_fragment;
const a0 = body.indexOf('float getShadow('); let a2 = body.indexOf('{', a0); for (let d = 1; d;) { const ch = body[++a2]; d += ch === '{' ? 1 : ch === '}' ? -1 : 0; } // end of that function
C.shadowmap_pars_fragment = 'float gSunLit = 1.0; // how much of the sun arrives, for whoever asks after the lights\n' + body.slice(0, a0) + `
// depth textures compared by the graphics card: every tap is already a smooth 2x2 blend, so few taps give soft, quiet edges
float farFour(vec3 c){ // an even slope over three by three cells of the baked map
  vec2 u = c.xy / uFarTx, b = floor(u + 0.5), t = u + 0.5 - b; b -= 0.5; float s = 0.0;
  vec2 wx = vec2(3.0 - 2.0 * t.x, 1.0 + 2.0 * t.x), wy = vec2(3.0 - 2.0 * t.y, 1.0 + 2.0 * t.y), ox = vec2((2.0 - t.x) / wx.x - 1.0, t.x / wx.y + 1.0), oy = vec2((2.0 - t.y) / wy.x - 1.0, t.y / wy.y + 1.0);
  for (int i = 0; i < 2; i++) for (int k = 0; k < 2; k++) s += wx[i] * wy[k] * texture(uFar, vec3((b + vec2(ox[i], oy[k])) * uFarTx, c.z));
  return s / 16.0;
}
float farShadow(vec3 wp){
  if (uFarOn < 0.5) return 1.0;
  // lifted off the surface by one and a half cells of the map: just enough, whatever the slope, so shadows start right at the feet
  #ifndef FLAT_SHADED
    wp += normalize(transpose(mat3(viewMatrix)) * vNormal) * (gl_FrontFacing ? uFarN : -uFarN);
    vec3 c = (uFarM * vec4(wp, 1.0)).xyz; c.z -= 0.0001;
  #else
    vec3 c = (uFarM * vec4(wp, 1.0)).xyz; c.z -= 0.0011;
  #endif
  vec2 rim = min(c.xy, 1.0 - c.xy); float in_ = smoothstep(0.002, 0.03, min(rim.x, rim.y)); if (in_ <= 0.0 || c.z > 1.0) return 1.0; // the map ends softly
  // an even slope over the cells around, each tap weighed by what it stands for: with gaps between the taps every spot of light would show up four times
  #ifdef SHADOWMAP_TYPE_PCF_SOFT
  vec2 u = c.xy / uFarTx, b = floor(u + 0.5), t = u + 0.5 - b; b -= 0.5; float s = 0.0;
  vec3 wx = vec3(4.0 - 3.0 * t.x, 7.0, 1.0 + 3.0 * t.x), wy = vec3(4.0 - 3.0 * t.y, 7.0, 1.0 + 3.0 * t.y), ox = vec3((3.0 - 2.0 * t.x) / wx.x - 2.0, (3.0 + t.x) / 7.0, t.x / wx.z + 2.0), oy = vec3((3.0 - 2.0 * t.y) / wy.x - 2.0, (3.0 + t.y) / 7.0, t.y / wy.z + 2.0);
  for (int i = 0; i < 3; i++) for (int k = 0; k < 3; k++) s += wx[i] * wy[k] * texture(uFar, vec3((b + vec2(ox[i], oy[k])) * uFarTx, c.z));
  return mix(1.0, s / 144.0, in_);
  #else
  return mix(1.0, farFour(c), in_);
  #endif
}
// mean of the four pixels of a square, right for both kinds of derivatives there are: taken per row and column, or once for the whole square.
// v: light and its slope across the map. The slope puts back what the mean takes away: without it a soft edge turns into steps of two rows
float gSquare(vec3 v, vec2 sq, vec2 at){ v = (dFdy(dFdx(v * sq.x) * sq.y) + dFdx(dFdy(v * sq.y) * sq.x)) * 0.125; return clamp(v.x + dot(v.yz, (dFdx(at) * sq.x + dFdy(at) * sq.y) * 0.5), 0.0, 1.0); }
float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
  vec3 c = shadowCoord.xyz / shadowCoord.w; c.z += shadowBias;
  #ifdef DOUBLE_SIDED
  if (!gl_FrontFacing) c.z -= 0.00013; // the lift along the normal went the wrong way for the reverse of thin cloth
  #endif
  vec2 e = abs(c.xy - uNearC.xy) * uNearC.z; float edge = max(smoothstep(0.86, 0.98, max(e.x, e.y)), smoothstep(0.95, 0.99, c.z)), s = 1.0, crown = 0.0;
  #ifdef SHADOWMAP_TYPE_PCF_SOFT
    const int NB = 10, NS = 18, NR = 14;
  #else
    const int NB = 4, NS = 7, NR = 7;
  #endif
  vec3 wp = cameraPosition - transpose(mat3(viewMatrix)) * vViewPosition;
  // where an edge is many pixels wide the four pixels of a square share the work: each has a quarter turn of the same disc and the rings in between, and their
  // mean is taken. Where it is narrow all of them look at the same spots, so no pattern of rows can show. No noise at all
  vec2 sq = mod(floor(gl_FragCoord.xy), 2.0); float j = sq.x * 0.25 + sq.y * 0.5 - 0.375, a = (sq.x + 2.0 * sq.y) * 1.5707963, many = 0.0, manyR = 0.0; vec3 m = vec3(1.0, 0.0, 0.0), k = m; vec2 vm = vec2(0.0);
  mat2 px = gPixel(c.xy, uPen.y * 6.0); vec3 q = (uRidM * vec4(wp, 1.0)).xyz; mat2 qx = gPixel(q.xy, 0.05);
  if (edge < 1.0 && c.z <= 1.0) {
    vec2 tx = 1.0 / shadowMapSize;
    // blockers first: a fixed pattern (random picks would miss thin rails), then a disc as wide as the penumbra there
    float zb = 0.0, nb = 0.0, sr = max(uPen.y * 7.0, tx.x * 3.0);
    if (uFarOn > 0.9) for (int i = 0; i < NB; i++) { float q = float(i) / float(NB - 1), h = float(i) * 2.39996323 + 0.6, d = unpackRGBAToDepth(texture2D(shadowMap, c.xy + vec2(cos(h), sin(h)) * q * sr)); if (d < c.z - 0.00004) { zb += d; nb += 1.0; } }
    float r = nb > 0.0 ? clamp((c.z - zb / nb) * uPen.x, tx.x * 1.25, sr * 0.8) : uFarOn > 0.9 ? tx.x * 1.25 : max(uPen.y, tx.x * 1.25); m = vec3(0.0);
    // crowns, roofs and masts: whatever stands three metres and more towards the sun gets one and the same softness, or single leaves would switch it on and off. Under a roof (0.7) nothing is searched: the window frames keep one softness everywhere
    float hi = 0.0; if (uFarOn > 0.9) { vec3 h = (uFarM * vec4(wp, 1.0)).xyz; vec2 rim = abs(h.xy - 0.5); if (max(rim.x, rim.y) < 0.47) hi = 1.0 - farFour(vec3(h.xy, h.z - 0.00334)); r = max(r, uPen.y * 2.1 * smoothstep(0.02, 0.35, hi)); }
    // leaves hang close and even, so a few taps make a pattern of them: most of that shade comes from the baked map, whose cells already hold their mean
    crown = 0.72 * smoothstep(0.02, 0.3, hi) * (nb > 0.0 ? smoothstep(0.005, 0.0125, c.z - zb / nb) : 1.0);
    many = step(float(NS) * 0.25, r / max(length(px[0]), length(px[1])));
    if (nb < float(NB) - 0.5 || hi > 0.02) { for (int i = 0; i < NS; i++) { vec2 v = gVogel(i, float(NS), a * many, 0.5 + j * many); vm += v; m += vec3(1.0, v) * texture(uSunD, vec3(c.xy + gTap(v, r, px), c.z)); } m /= float(NS); vm /= float(NS); }
    else { for (int i = 0; i < 5; i++) { vec2 v = gVogel(i, 5.0, a * many, 0.5 + j * many); vm += v; m += vec3(1.0, v) * texture(uSunD, vec3(c.xy + gTap(v, r, px), c.z)); } m *= 0.2; vm *= 0.2; }
    m.yz = (m.yz - vm * m.x) * 3.4 / r;
  }
  sq = sq * 2.0 - 1.0; s = mix(m.x, gSquare(m, sq, c.xy), many);
  if (edge > 0.0 || crown > 0.0) s = mix(s, farShadow(wp
#ifdef SUNWARD
 + uSunW * SUNWARD
#endif
 ), max(edge, crown));
  // the shade of crowns, and only that: something at least so far up towards the sun. Round spots of light get through it, and move a little
  #ifdef GLADE
  #define SPOTS GLADE
  #elif defined(COOK)
  #define SPOTS uCook
  #endif
  #ifdef SPOTS
  if (uCookP.z < 0.0 && uFarOn > 0.5 && s < 0.98) { vec3 h = (uFarM * vec4(wp, 1.0)).xyz; vec2 k = wp.xz - uCookD * wp.y; k += 0.05 * vec2(sin(uWind * 0.9 + k.y * 0.6) + 0.4 * sin(uWind * 2.3 + k.x * 1.7), cos(uWind * 0.8 + k.x * 0.5) + 0.4 * sin(uWind * 2.1 + k.y * 1.9)); s = max(s, texture2D(SPOTS, k * -uCookP.z).a * uCookP.x * (1.0 - texture(uFar, vec3(h.xy, h.z - uCookP.w)))); }
  #endif
  // the rider has a sharp map of their own; the further the shadow falls, the softer it gets
  if (s > 0.004) { vec2 d = abs(q.xy - 0.5); float z = min(q.z - uRidP.w, 0.9999);
    if (z > 0.0 && max(d.x, d.y) < 0.48) { float r = clamp((q.z - uRidP.x) * uRidP.y, uRidP.z, 0.07); k = vec3(0.0); vm = vec2(0.0); manyR = step(float(NR) * 0.25, r / max(length(qx[0]), length(qx[1]))); for (int i = 0; i < NR; i++) { vec2 v = gVogel(i, float(NR), a * manyR, 0.5 + j * manyR); vm += v; k += vec3(1.0, v) * texture(uRid, vec3(q.xy + gTap(v, r, qx), z)); } k /= float(NR); k.yz = (k.yz - vm / float(NR) * k.x) * 3.4 / r; } }
  s = min(s, mix(k.x, gSquare(k, sq, q.xy), manyR));
  #ifdef COOK
  if (uCookP.z > 0.0 && wp.y < 9.0) { vec2 k = wp.xz - uCookD * wp.y; k += 0.07 * vec2(sin(uWind * 0.9 + k.y * 0.6) + 0.4 * sin(uWind * 2.3 + k.x * 1.7), cos(uWind * 0.8 + k.x * 0.5) + 0.4 * sin(uWind * 2.1 + k.y * 1.9)); s *= mix(texture2D(uCook, (k - uCookP.xy) * uCookP.zw).r, 1.0, smoothstep(5.0, 9.0, wp.y)); }
  #endif
  gSunLit = s; return mix(1.0, s, shadowIntensity);
}
` + body.slice(a2 + 1);

// seen flat, a rough surface does not turn into a mirror: its own grain stands in the way
for (const k of ['lights_physical_pars_fragment', 'lights_lambert_pars_fragment']) C[k] = C[k].replace('vec3 irradiance = dotNL * directLight.color;', 'vec3 irradiance = dotNL * (1.0 - uSoft * dotNL) * directLight.color;');
C.lights_physical_fragment = `#ifdef WET
vec3 wtP = cameraPosition - transpose(mat3(viewMatrix)) * vViewPosition, wtG = normalize(transpose(mat3(viewMatrix)) * nonPerturbedNormal), wtN = vec3(0.0, 1.0, 0.0); float wtF = 0.0, wtQ = 0.0, wtK = 1.0, wtG2 = 0.0;
{ float up = smoothstep(0.25, 0.9, wtG.y), px = length(fwidth(wtP.xz));
#if WET > 1
  // level ground: a film of water everywhere, puddles where the ground lies lowest
  wtF = smoothstep(0.995, 0.9995, wtG.y) * (1.0 - smoothstep(0.05, 0.1, abs(wtP.y))); vec3 a = texture2D(tMask, wtP.xz * 0.029 + 0.13).rgb, b = texture2D(tMask, wtP.xz * 0.11 + 0.57).rgb; wtK = b.g;
  wtQ = wtF * smoothstep(uWetP.x, uWetP.x + 0.055, a.g * 0.62 + b.b * 0.38 + WETGUT + (0.5 - gWetH) * 0.09 * (1.0 - smoothstep(0.02, 0.08, px)));
  vec3 n = normalize(transpose(mat3(viewMatrix)) * normal); float near = 1.0 - smoothstep(0.012, 0.05, px); vec2 r = uWetP.y * near * (wtRing(wtP.xz * 2.1, uWind * 1.5) + wtRing(wtP.zx * 3.3 + 7.3, uWind * 1.9)); wtN = normalize(vec3(mix(n.xz * 0.5 * near, vec2(0.0), wtQ) + r * mix(0.12, 0.34, wtQ), 1.0).xzy); normal = normalize(mix(normal, nonPerturbedNormal, wtQ)); { vec2 w = normalize(wtP.xz - cameraPosition.xz + 1e-4); float near2 = 1.0 - smoothstep(0.02, 0.09, px); wtG2 = near2 * clamp(dot(n.xz, w) * 5.0, -0.75, 2.6); }
#endif
  diffuseColor.rgb *= mix(vec3(1.0), mix(vec3(0.42, 0.44, 0.46), vec3(0.24, 0.26, 0.28), wtQ), up * (1.0 - metalnessFactor)); roughnessFactor = mix(roughnessFactor, max(0.16, roughnessFactor * 0.5), up); }
#endif
` + C.lights_physical_fragment + '\nmaterial.specularF90 *= mix(mix(1.0, 0.3, smoothstep(0.3, 0.75, material.roughness)), 1.0, metalnessFactor);';
C.aomap_fragment += `
#ifdef STANDARD
if (uGIOn > 0.5) {
  vec3 gN = normalize(transpose(mat3(viewMatrix)) * geometryNormal), gP = cameraPosition - transpose(mat3(viewMatrix)) * vViewPosition;
  vec2 gu = (gP.xz + gN.xz * 0.4 - uGIBox.xy) * uGIBox.zw, ge = abs(gu - 0.5) * 2.0;
  float gE = 1.0 - smoothstep(0.9, 1.0, max(ge.x, ge.y)); vec4 g1 = texture2D(uGI, gu), g2 = texture2D(uGH, gu);
  float gh = max(0.0, gP.y - g2.a), lift = smoothstep(uLift.x, uLift.y, gh), vis = mix(1.0, mix(g1.a, 1.0, lift), gE), up = gN.y * 0.5 + 0.5;
  vec3 bnc = g1.rgb * (1.0 - lift) * (0.35 + 0.65 * up) + (g2.rgb - uGround) * (1.0 - up) / (1.0 + gh * 0.12);
#ifndef NO_BLOB
  { vec3 bq = uBlob[3].xyz - gP; if (dot(bq, bq) < 9.0) { float bo = 1.0; for (int i = 0; i < 4; i++) { if (i == 1) continue; vec3 br = uBlob[i].xyz - gP; float l2 = dot(br, br) + 1e-4, q = uBlob[i].w; bo *= 1.0 - clamp(dot(gN, br) * q * q / (l2 * sqrt(l2)), 0.0, 0.85); } { vec3 a = uBlob[0].xyz + uBlob[1].xyz - gP, w = uBlob[2].xyz - uBlob[0].xyz; a += w * clamp(-dot(a, w) / max(dot(w, w), 1e-4), 0.0, 1.0); float l2 = dot(a, a) + 1e-4; bo *= 1.0 - clamp(dot(gN, a) * uBlob[1].w / l2, 0.0, 0.8); } vis *= bo; bnc *= bo; } }
#endif
  reflectedLight.indirectDiffuse = max(vec3(0.0), reflectedLight.indirectDiffuse * uAmb * vis + material.diffuseColor * bnc * gE);
  float gv = saturate(dot(geometryNormal, geometryViewDir));
  reflectedLight.indirectSpecular *= saturate(pow(gv + vis, exp2(-16.0 * material.roughness - 1.0)) - 1.0 + vis);
}
#if defined(WET) && WET > 1
if (wtF > 0.0 && uMirS.z > 0.0) { // what the street mirrors: sharp in puddles, drawn out into long streaks by the grain of wet asphalt
  vec2 w = normalize(wtP.xz - cameraPosition.xz + 1e-4), e = wtN.xz; vec4 q = uMirM * vec4(wtP.x, 0.0, wtP.z, 1.0); vec2 m = clamp(q.xy / q.w + vec2(dot(e, vec2(-w.y, w.x)) * 0.16, dot(e, w) * 0.3), 0.002, 0.998);
  vec3 sh = wtOpen(vec2(m.x, m.y * uMirS.x - uMirS.y)), so = wtOpen(vec2(m.x, mix(uMirS.x + uMirS.y * 2.0, 1.0, m.y))); float cv = saturate(dot(geometryViewDir, nonPerturbedNormal)), fr = 0.035 + 0.965 * pow(1.0 - cv, 5.0);
  so *= 1.0 + 4.5 * smoothstep(0.03, 0.5, max(so.r, max(so.g, so.b))); so *= 1.0 + wtG2 * (1.0 - wtQ); // lamps are far brighter than the picture can hold; and every stone that leans towards one of them flashes
  float k = mix(0.12, 0.94, wtQ); vec3 c = mix(so * mix(0.55, 1.15, wtK), sh, k) * mix(min(0.62, fr * 1.5), fr, wtQ); reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, c * uWetP.z, wtF); }
#endif
#endif
`;
// haze: thicker near the ground, tinted by the direction to the sun
C.fog_pars_vertex = `#ifdef USE_FOG\n varying vec3 vFogP;\n#endif`;
C.fog_vertex = `#ifdef USE_FOG\n vFogP = mvPosition.xyz;\n#endif`;
C.fog_pars_fragment = `uniform float uEnc;\n#ifdef USE_FOG\n varying vec3 vFogP; uniform vec3 uHaze, uHazeSun, fogColor; uniform float fogNear, fogFar; uniform vec4 uHazeP;\n#ifndef GFX_SUN\n#define GFX_SUN\n uniform vec3 uSunW;\n#endif\n#endif`;
C.fog_fragment = `#ifdef USE_FOG
{ float fd = length(vFogP); vec3 fv = transpose(mat3(viewMatrix)) * vFogP / fd; float y0 = cameraPosition.y, dy = fv.y * fd * uHazeP.y;
  float od = uHazeP.x * fd * exp(-max(y0, 0.0) * uHazeP.y) * (abs(dy) > 0.001 ? (1.0 - exp(-dy)) / dy : 1.0), ff = min(uHazeP.z, 1.0 - exp(-od)); ff = 1.0 - (1.0 - ff) * (1.0 - fogColor.r * smoothstep(fogNear, fogFar, fd)); // and what lies behind the park steps back
  vec3 fc = mix(uHaze, uHazeSun, pow(max(0.0, dot(fv, uSunW)), uHazeP.w));
#ifdef TONE_MAPPING
  fc = linearToOutputTexel(vec4(toneMapping(fc), 1.0)).rgb; // without the post pass the surface is finished before the haze comes
#endif
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fc, ff); }
#endif
${ENC}`;

// ---------------------------------------------------------------- bake
// the heavy part runs beside the game, so nothing stutters while a map is prepared
let worker = null, jobs = new Map(), jid = 0;
function compute(d) {
  try { if (worker === null) { worker = new Worker(new URL('./bake.js', import.meta.url), { type: 'module' }); worker.onmessage = (e) => { jobs.get(e.data.id)?.ok(e.data); jobs.delete(e.data.id); }; worker.onerror = () => { worker = false; for (const q of jobs.values()) q.bad(); jobs.clear(); }; } } catch { worker = false; }
  const here = () => import('./bake.js').then((m) => m.bake(d));
  if (!worker) return here();
  return new Promise((ok, bad) => { const id = ++jid; jobs.set(id, { ok, bad }); worker.postMessage({ id, d }); }).catch(here);
}
const yieldNow = () => new Promise((r) => setTimeout(r, 0));
/** o: { heightAt, box:{x0,x1,z0,z1}, margin, res, dirs, sun, sunE:[rgb], sky:[rgb], albedo(x,z)->[r,g,b], blocks:[{x,z,w,d,h}], ceil } */
export async function bakeGI(o) {
  const m = o.margin, x0 = o.box.x0 - m, z0 = o.box.z0 - m, W = Math.ceil((o.box.x1 - o.box.x0 + 2 * m) / o.res), H = Math.ceil((o.box.z1 - o.box.z0 + 2 * m) / o.res), n = W * H, r = o.res;
  const h = new Float32Array(n), alb = new Float32Array(n * 3);
  let t = performance.now(); const breathe = async () => { if (performance.now() - t > 14) { await yieldNow(); t = performance.now(); } };
  for (let j = 0; j < H; j++) { for (let i = 0; i < W; i++) { const x = x0 + (i + 0.5) * r, z = z0 + (j + 0.5) * r, k = j * W + i; h[k] = o.heightAt(x, z); const a = o.albedo(x, z); alb[k * 3] = a[0]; alb[k * 3 + 1] = a[1]; alb[k * 3 + 2] = a[2]; } await breathe(); }
  for (const b of o.blocks || []) for (let j = Math.max(0, Math.floor((b.z - b.d / 2 - z0) / r)); j < Math.min(H, (b.z + b.d / 2 - z0) / r); j++) for (let i = Math.max(0, Math.floor((b.x - b.w / 2 - x0) / r)); i < Math.min(W, (b.x + b.w / 2 - x0) / r); i++) h[j * W + i] = Math.max(h[j * W + i], b.h);
  const { out, out2, mean, c0 } = await compute({ W, H, r, h, alb, sun: { x: o.sun.x, y: o.sun.y, z: o.sun.z }, sunE: o.sunE, sky: o.sky, dirs: o.dirs, ceil: !!o.ceil, all: !!o.all });
  const mk = (d) => { const tx = new THREE.DataTexture(d, W, H, THREE.RGBAFormat, THREE.HalfFloatType); tx.minFilter = tx.magFilter = THREE.LinearFilter; tx.needsUpdate = true; return tx; };
  return { gi: mk(out), gh: mk(out2), box: new THREE.Vector4(x0, z0, 1 / (W * r), 1 / (H * r)), ground: mean.map((v) => v / c0), W, H };
}
export function useGI(b) { U.uGI.value = b.gi; U.uGH.value = b.gh; U.uGIBox.value.copy(b.box); U.uGIOn.value = 1; }

export function shadowMap(n, h = n, o) {
  const t = new THREE.WebGLRenderTarget(n, h, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: new THREE.DepthTexture(n, h, THREE.UnsignedIntType), ...o });
  t.depthTexture.compareFunction = THREE.LessEqualCompare; t.depthTexture.minFilter = t.depthTexture.magFilter = THREE.LinearFilter; return t;
}
// a light that lights nothing: it only draws the shadow map of the rider, in the same go as the other shadows
export class Caster extends THREE.Light {
  constructor(n) { super(0xffffff, 0); this.castShadow = true; this.target = new THREE.Object3D(); this.shadow = new THREE.DirectionalLight().shadow; this.shadow.mapSize.set(n, n); this.shadow.map = shadowMap(n); LIVE.uRid.value = this.shadow.map.depthTexture; LIVE.uRidM.value = this.shadow.matrix; this.shadow.camera.near = 0.5; this.n = n; only(this.shadow, () => 1 << RIDER); }
  /** c: middle of the rider, r: how far arms, legs and wheels reach, dir: towards the sun */
  aim(c, r, dir) { const s = this.shadow.camera, far = r + 61; r = Math.ceil(r * 5) / 5; if (s.right !== r) { Object.assign(s, { left: -r, right: r, top: r, bottom: -r, far }); s.updateProjectionMatrix(); } this.target.position.copy(c); this.position.copy(c).addScaledVector(dir, r + 1); LIVE.uRidP.value.set((r + 0.5) / (s.far - 0.5), (s.far - 0.5) / (2 * r) * 0.0186, 1.3 / this.n, 0.012 / (s.far - 0.5)); }
}
// Who is drawn into which shadow map: the renderer asks the layers of the viewing camera. The map of the place is kept and only drawn anew when
// the rider has moved on, a quarter of the things per picture, into a second map that takes over once it is complete: so no picture takes longer than the others.
export const PARTS = 4, SHADE = 13; const PART0 = 8; let eye = null, back = null, hold = null;
const only = (sh, mask) => { const f = sh.updateMatrices; sh.updateMatrices = function (l, v) { f.call(this, l, v); if (eye) eye.layers.mask = mask(this); }; };
export const keepOut = (sh) => { sh.part = -1; only(sh, (s) => (s.part < 0 ? 1 | 1 << SHADE : 1 << PART0 + s.part)); }; // everything but the rider; part -1: all at once. SHADE: the layer of what only throws a shadow and is never seen itself
/** gives everything that casts a shadow its quarter, evenly by weight */
export function share(root) {
  const load = Array(PARTS).fill(0), l = []; root.traverse((o) => { if (o.isMesh && o.castShadow) { const g = o.geometry; l.push([o.userData.load ?? (o.isBatchedMesh ? 30000 : (g.index ? g.index.count : g.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1)), o]); } });
  l.sort((a, b) => b[0] - a[0]); for (const [n, o] of l) { const i = load.indexOf(Math.min(...load)); load[i] += n + 400; o.layers.enable(PART0 + i); }
}
/** the second map, made before the ride so that its first use costs nothing */
export function spare(renderer, n) { if (back?.width === n) return; back?.dispose(); back = shadowMap(n); renderer.initRenderTarget(back); }
export function watch(renderer) {
  const S = renderer.shadowMap, draw = S.render, clear = renderer.clear, M = new THREE.Matrix4();
  renderer.clear = function (...a) { if (!hold || renderer.getRenderTarget() !== hold) clear.apply(this, a); };
  S.render = function (lights, scene, cam) {
    if (S.skip) return; // the mirror picture takes the shadows that are there
    const m = cam.layers.mask, sh = lights.find((l) => l.shadow.part >= 0 && l.shadow.needsUpdate)?.shadow; let front;
    if (sh) { front = sh.map; if (back?.width !== front.width) { back?.dispose(); back = shadowMap(front.width); } sh.map = back; M.copy(sh.matrix); hold = sh.part ? back : null; }
    eye = cam; draw.call(this, lights, scene, cam); eye = hold = null; cam.layers.mask = m;
    if (sh) { if (++sh.part === PARTS) { sh.part = -1; back = front; sh.done?.(); } else { sh.map = front; sh.matrix.copy(M); } }
  };
}
// one shadow map for the whole place, drawn once: distant shadows never pop in. Its frame hugs the ground as the sun sees it, long and narrow places included.
// hx, hz: half the size of the place, m: how much around it, up: how high things stand. Or points: x, y, z of the ground that must be in it, one after the other.
// size: side of a square map; the frame is long and flat, so the map is as well, with as many cells as the square has
export function bakeFarShadow(renderer, scene, sun, dir, center, { hx, hz, m, up = 22, points }, size) {
  const hd = Math.hypot(dir.x, dir.z), ax = Math.abs(dir.x) / hd, az = Math.abs(dir.z) / hd; let X = az * hx + ax * hz + m, B = dir.y * (ax * hx + az * hz + m), T = B + hd * up;
  if (points) {
    const ex = new THREE.Vector3(dir.z / hd, 0, -dir.x / hd), ey = new THREE.Vector3().crossVectors(dir, ex), lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], p = new THREE.Vector3();
    for (let i = 0; i < points.length; i += 3) { p.fromArray(points, i); [ex, ey, dir].forEach((e, k) => { const v = p.dot(e); lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v); }); }
    X = (hi[0] - lo[0]) / 2 + m; T = B = (hi[1] - lo[1] + hd * up) / 2 + m; center = p.set(0, 0, 0).addScaledVector(ex, (lo[0] + hi[0]) / 2).addScaledVector(ey, (lo[1] + hi[1] + hd * up) / 2).addScaledVector(dir, (lo[2] + hi[2]) / 2).clone();
  }
  const long = Math.sqrt(2 * X / (T + B)), side = (n) => Math.min(renderer.capabilities.maxTextureSize, Math.round(n / 64) * 64), w = side(size * long), h = side(size / long);
  const sh = sun.shadow, cam = sh.camera, old = { l: cam.left, r: cam.right, t: cam.top, b: cam.bottom, n: cam.near, f: cam.far, ms: sh.mapSize.x };
  const map0 = sh.map, tp = sun.target.position.clone(), sp = sun.position.clone();
  sh.map = shadowMap(w, h, { format: THREE.RedFormat }); sh.mapSize.set(w, h); /* only its depth is read */ Object.assign(cam, { left: -X, right: X, top: T, bottom: -B, near: 1, far: 900 }); cam.updateProjectionMatrix();
  sun.target.position.copy(center); sun.position.copy(center).addScaledVector(dir, 450); sun.target.updateMatrixWorld(); sun.updateMatrixWorld();
  const rt = new THREE.WebGLRenderTarget(4, 4), c = new THREE.PerspectiveCamera(1, 1, 0.1, 0.2); c.position.set(0, -500, 0); c.updateMatrixWorld();
  const pr = renderer.getRenderTarget(); renderer.shadowMap.needsUpdate = sh.needsUpdate = true; renderer.setRenderTarget(rt); const sd = U.uSunD.value; U.uSunD.value = noDepth(); renderer.render(scene, c); U.uSunD.value.dispose(); U.uSunD.value = sd; renderer.setRenderTarget(pr); rt.dispose(); // the near map is still empty here
  const far = sh.map; U.uFar.value = far.depthTexture; U.uFarM.value.copy(sh.matrix); U.uFarOn.value = 1; U.uFarTx.value.set(1 / w, 1 / h); U.uFarN.value = 1.6 * Math.max(2 * X / w, (T + B) / h);
  sh.map = map0; sh.mapSize.set(old.ms, old.ms); Object.assign(cam, { left: old.l, right: old.r, top: old.t, bottom: old.b, near: old.n, far: old.f }); cam.updateProjectionMatrix(); sun.target.position.copy(tp); sun.position.copy(sp);
  return far;
}
export function setPenumbra(sun, elev) { const c = sun.shadow.camera, w = c.right - c.left; U.uPen.value.set((c.far - c.near) / w * 0.0093 * 1.1, 0.035 / w); }
/** only what stands under such boughs, and the rider, pays for the extra picture */
/** rain: ground that lies level mirrors the city (2), everything else only gets darker and glossier (1). gut: the floor knows where its gutters are */
export const wet = (root) => root.traverse((o) => { if (!o.isMesh) return; for (const m of [o.material].flat()) { if (!m.isMeshStandardMaterial || m.transparent || m.isMeshPhysicalMaterial || o.userData.dry) continue; const two = !!m.userData.level; (m.defines ??= {}).WET = two ? 2 : 1; if (two) m.defines.WETGUT = m.userData.level === 'gut' ? '0.16 * gut' : '0.0'; } });
export const shaded = (root) => root.traverse((o) => { if (o.material) for (const m of [o.material].flat()) (m.defines ??= {}).COOK = ''; });
/** Shade of boughs high above that are not drawn themselves: their outlines are laid onto a picture of the ground once and softened like the edge of a
 *  shadow from that height. parts: [instanced mesh, leaf picture or null] …, dir: towards the sun */
export function bakeShade(r, parts, box, dir, n) {
  const w = box.X1 - box.X0, h = box.Z1 - box.Z0, B = new THREE.Vector4(box.X0, box.Z0, 1 / w, 1 / h), D = new THREE.Vector2(dir.x / dir.y, dir.z / dir.y), W = n, H = Math.round(n * h / w / 4) * 4, S = new THREE.Scene(), cam = new THREE.Camera(), all = [];
  for (const [im, map] of parts) { im.material = new THREE.ShaderMaterial({ side: THREE.DoubleSide, depthTest: false, depthWrite: false, defines: map ? { LEAF: 1 } : {}, uniforms: { tLeaf: { value: map }, B: { value: B }, D: { value: D } }, vertexShader: 'uniform vec4 B; uniform vec2 D; varying vec2 vU; void main(){ vU = uv; vec4 p = instanceMatrix * vec4(position, 1.0); gl_Position = vec4((p.xz - D * p.y - B.xy) * B.zw * 2.0 - 1.0, 0.0, 1.0); }', fragmentShader: 'uniform sampler2D tLeaf; varying vec2 vU; void main(){\n#ifdef LEAF\n if (texture2D(tLeaf, vU).a < 0.4) discard;\n#endif\n gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); }' }); im.frustumCulled = false; S.add(im); all.push(im.material); }
  const mk = (mip) => new THREE.WebGLRenderTarget(W, H, { depthBuffer: false, generateMipmaps: mip, minFilter: mip ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, magFilter: THREE.LinearFilter }), a = mk(false), b = mk(false), out = mk(true); out.texture.anisotropy = 8;
  const soft = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: null }, d: { value: new THREE.Vector2() } }, vertexShader: 'varying vec2 vU; void main(){ vU = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'uniform sampler2D t; uniform vec2 d; varying vec2 vU; void main(){ float s = 0.0, k = 0.0; for (int i = -12; i <= 12; i++) { float x = float(i) / 12.0, g = exp(-x * x * 4.0) + 1.4 * exp(-x * x * 60.0); s += texture2D(t, vU + d * x).r * g; k += g; } s /= k; vec2 e = min(vU, 1.0 - vU); gl_FragColor = vec4(vec3(mix(1.0, s, smoothstep(0.0, 0.03, min(e.x, e.y)))), 1.0); }' });
  const tri = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)), soft), T = new THREE.Scene(); tri.frustumCulled = false; T.add(tri);
  const c0 = r.getClearColor(new THREE.Color()), a0 = r.getClearAlpha(), t0 = r.getRenderTarget(); r.setClearColor(0xffffff, 1); r.setRenderTarget(a); r.clear(true, false, false); r.render(S, cam);
  const m = 0.3; soft.uniforms.t.value = a.texture; soft.uniforms.d.value.set(m / w, 0); r.setRenderTarget(b); r.render(T, cam); soft.uniforms.t.value = b.texture; soft.uniforms.d.value.set(0, m / h); r.setRenderTarget(out); r.render(T, cam);
  r.setRenderTarget(t0); r.setClearColor(c0, a0); a.dispose(); b.dispose(); soft.dispose(); tri.geometry.dispose(); for (const q of all) q.dispose(); for (const [im] of parts) { im.geometry.dispose(); im.dispose(); }
  return { map: out, uCook: out.texture, uCookP: B, uCookD: D };
}
