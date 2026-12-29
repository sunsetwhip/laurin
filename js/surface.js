// Close-up surface detail for the rider: knit, twill, folds, seams, skin pores, brows, hair strands, leather.
// Everything is computed from the rest-pose position in metres, so it sticks to the body and needs no textures.
import * as THREE from 'three';

export const makeUniforms = () => ({ uBend: { value: 0 }, uSway: { value: new THREE.Vector3() }, uFlap: { value: 0 }, uT: { value: 0 } });

const COMMON = /* glsl */`
varying vec3 vR; uniform float uBend;
float dH(vec3 p){ p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float dN(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(dH(i), dH(i + vec3(1,0,0)), f.x), mix(dH(i + vec3(0,1,0)), dH(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(dH(i + vec3(0,0,1)), dH(i + vec3(1,0,1)), f.x), mix(dH(i + vec3(0,1,1)), dH(i + vec3(1,1,1)), f.x), f.y), f.z); }
float dRidge(vec3 p){ float n = 1.0 - abs(2.0 * dN(p) - 1.0); return n * n; }
float dLine(float d, float w){ return 1.0 - smoothstep(w * 0.4, w, abs(d)); }
float dSeam(float px, float d, float w){ float W = max(w, px * 0.9); return (w / W) * (1.0 - smoothstep(W * 0.4, W, abs(d))); } // a seam thinner than a pixel gets weaker, not dotted
float dFar(float v, float mean, float px, float a, float b){ return mix(v, mean, smoothstep(a, b, px)); } // fine grain settles to its average once it is smaller than a pixel
float dG(float d, float w){ d /= w; return exp(-d * d); }
`;
// H: height in metres. C: changes col / rgh. px = size of a pixel on the surface in metres.
const K = {
  shirt: (o) => {
    const h = !!o.hoodie, sl = 'dot(vec2(abs(p.x) - 0.19, p.y - 1.36), vec2(0.6, -0.8)) / 0.29';
    const seams = `float t = ${sl}; bool sleeve = abs(p.x) > 0.19 && t > 0.1; float r = length(p.xz - vec2(0.0, 0.012)); float hem = p.y - ${o.sim ? (h ? '0.845' : '0.86') : h ? '0.9' : '0.845'};`;
    const band = o.sim && !h; // the ribbed band at the neck, a double row of stitches below it (body.js neckBand)
    return {
      ...(band ? { A: 'attribute vec2 aN; varying vec2 vK;', B: 'vK = aN;', K: 'vec2', G: 'varying vec2 vK; float nR(vec2 k, float px){ return mix(0.5 + 0.5 * cos(k.x * 6.2832), 0.5, smoothstep(0.0006, 0.0014, px)); } float nS(vec2 k, vec3 p, float px){ float a = atan(p.x, p.z + 0.008) * 0.092; return max(dSeam(px, k.y + 0.0022, 0.0007), dSeam(px, k.y + 0.0074, 0.0007)) * dFar(smoothstep(0.47, 0.38, abs(fract(a * 330.0) - 0.5)), 0.8, px, 0.0006, 0.0018); }' } : {}),
      H: `${band ? 'if (vK.y > 0.9) return 0.0005 * nR(vK, px) + 0.00004 * dN(p * 1400.0) * (1.0 - smoothstep(0.0003, 0.0009, px)); ' : ''}${seams} float fd = ${o.sim ? '0.0' : '1.0 - smoothstep(0.004, 0.02, px)'}; float v = dRidge(p * vec3(8.0, 3.2, 8.0) + 3.0) * 0.0060 + dRidge(vec3(p.x * 15.0 + p.y * 9.0, p.y * 6.0, p.z * 15.0)) * 0.0032;
        v += dG(p.y - 1.02, 0.12) * (0.25 + uBend) * 0.0052 * sin(p.y * 78.0 + 6.0 * dN(p * 7.0) + p.x * 9.0);
        v += dG(abs(p.x) - 0.17, 0.05) * dG(p.y - 1.29, 0.07) * 0.005 * sin((p.y + abs(p.x)) * 95.0 + 4.0 * dN(p * 11.0));
        ${h ? 'v += (sleeve ? dG(t - 1.0, 0.28) * (0.5 + uBend) : 0.0) * 0.005 * sin(t * 34.0 + 5.0 * dN(p * 12.0));' : ''}
        v *= fd;
        ${h ? 'if (hem < 0.05) v += 0.0011 * sin(atan(p.z, p.x) * 150.0) * (1.0 - smoothstep(0.0012, 0.004, px));' : `v -= (dLine(hem - 0.022, 0.0016) + (sleeve ? dLine((t - ${o.sim ? '0.625' : '0.55'}) * 0.29, 0.0016) : 0.0)) * 0.0011;`}
        ${band ? 'v += 0.00025 * nS(vK, p, px) - 0.0005 * dG(vK.y + 0.0048, 0.0034) * (1.0 - smoothstep(0.002, 0.006, px));' : o.sim ? '' : 'if (p.y > 1.44 && r < 0.082) v += 0.0006 * sin(atan(p.z - 0.012, p.x) * 90.0) * (1.0 - smoothstep(0.001, 0.003, px));'}
        v -= dLine(length(vec2(abs(p.x) - 0.172, (p.y - 1.33) * 0.16)), 0.0022) * 0.0012;
        v += 0.00005 * sin(p.x * 3000.0) * sin((p.y + p.z) * 3000.0) * (1.0 - smoothstep(0.0004, 0.0011, px)); return v;`,
      C: `${seams} float wear = dN(p * 14.0) * 0.6 + dN(p * 47.0) * 0.4; col *= 0.93 + 0.13 * wear;
        float cav = dRidge(p * vec3(8.0, 3.2, 8.0) + 3.0); col *= mix(0.88, 1.04, smoothstep(0.0, 0.6, cav));
        col *= 1.0 - 0.28 * dLine(hem - 0.022, 0.0016); if (sleeve) col *= 1.0 - 0.28 * dLine((t - ${h ? '1.86' : o.sim ? '0.625' : '0.55'}) * 0.29, 0.0016); ${band ? 'if (vK.y > 0.9) col *= mix(0.74, 1.04, nR(vK, px)) * mix(0.7, 1.0, smoothstep(1.0, 1.14, vK.y)); else { col *= mix(0.78, 1.0, smoothstep(0.0, 0.0016, -vK.y)); col = mix(col, col * 1.1 + 0.004, nS(vK, p, px)); }' : o.sim ? '' : 'if (p.y > 1.44) col *= 1.0 - 0.3 * dLine(r - 0.083, 0.002);'}
        col *= 1.0 + 0.12 * (dN(p * 900.0) - 0.5) * (1.0 - smoothstep(0.0008, 0.003, px));`,
      V: `float t = ${sl.replaceAll('p.', 'position.')}; float w = smoothstep(1.08, ${h ? '0.95' : '0.85'}, position.y) * step(abs(position.x), 0.21) * ${h ? '0.35' : '1.0'}; w = max(w, ${h ? '0.0' : '0.5 * smoothstep(0.35, 0.62, t) * step(0.2, abs(position.x))'});`,
    };
  },
  pants: (o) => ({
    H: `float ax = abs(p.x), fd = ${o.sim ? '0.0' : '1.0 - smoothstep(0.004, 0.02, px)'}; float v = dRidge(p * vec3(10.0, 4.0, 10.0)) * 0.0055 + dRidge(p * vec3(24.0, 13.0, 24.0) + 5.0) * 0.0016;
      v += dG(p.y - 0.86, 0.055) * step(0.0, p.z) * (0.3 + uBend) * 0.005 * sin(p.y * 105.0 + ax * 40.0 + 5.0 * dN(p * 9.0));
      v += dG(p.y - 0.5, 0.08) * (0.3 + uBend) * 0.0046 * sin(p.y * 92.0 + 6.0 * dN(p * 10.0));
      ${o.shorts ? '' : 'v += dG(p.y - 0.1, 0.07) * 0.006 * sin(p.y * 118.0 + 6.0 * dN(p * 11.0));'}
      v *= fd;
      float side = dLine(p.z - 0.004, 0.0022) * step(0.1, ax), hemL = dLine(p.y - ${o.shorts ? (o.sim ? '0.523' : '0.5') : '0.058'}, 0.0016);
      float pk = ${o.sim ? '0.0 *' : ''} dLine((ax - 0.1) - (1.0 - p.y) * 0.5, 0.002) * step(0.03, p.z) * step(0.86, p.y) * step(p.y, 0.985);
      vec2 bp = abs(vec2(ax - 0.078, p.y - 0.885)) - vec2(0.037, 0.046); float back = dLine(max(bp.x, bp.y), 0.0018) * step(p.z, -0.03);
      v -= (side + hemL + pk + back) * 0.0012 + dLine(p.x, 0.0018) * step(0.02, p.z) * step(0.86, p.y) * 0.001;
      v += 0.00005 * sin((p.x + p.y + p.z) * 3400.0) * (1.0 - smoothstep(0.0004, 0.001, px)); return v;`,
    C: `float ax = abs(p.x); col *= 0.9 + 0.2 * (dN(p * 11.0) * 0.6 + dN(p * 60.0) * 0.4);
      col *= mix(0.86, 1.05, smoothstep(0.0, 0.6, dRidge(p * vec3(10.0, 4.0, 10.0))));
      vec2 bp = abs(vec2(ax - 0.078, p.y - 0.885)) - vec2(0.037, 0.046);
      float st = max(dLine(p.z - 0.004, 0.0022) * step(0.1, ax), max(dLine(max(bp.x, bp.y), 0.0018) * step(p.z, -0.03), dLine(p.y - ${o.shorts ? (o.sim ? '0.523' : '0.5') : '0.058'}, 0.0016))); ${o.denim ? 'col *= 0.8 + 0.42 * dFar(dN(vec3(p.x * 900.0, p.y * 60.0, p.z * 900.0)), 0.5, px, 0.0007, 0.0028); st = max(st, dLine(p.y + p.z * 0.12 - 0.978, 0.0016)); col = mix(col, vec3(0.62, 0.36, 0.13), 0.75 * st * dFar(step(0.35, dN(p * 420.0)), 0.7, px, 0.0008, 0.0024));' : 'col *= 1.0 - 0.3 * st;'}
      ${o.shorts ? '' : 'col = mix(col, col * 1.3 + 0.012, 0.35 * (dG(p.y - 0.5, 0.07) + dG(p.y - 0.76, 0.08)) * step(0.0, p.z));'}`,
    V: `float w = ${o.shorts ? 'smoothstep(0.72, 0.48, position.y)' : '0.4 * smoothstep(0.3, 0.05, position.y)'};`,
  }),
  skin: () => ({
    H: 'return (dN(p * 700.0) * 0.00016 + dN(p * 1500.0) * 0.00008) * (1.0 - smoothstep(0.0007, 0.0022, px)) + dRidge(p * vec3(24.0, 60.0, 24.0)) * 0.0004 * (1.0 - smoothstep(0.003, 0.01, px));',
    C: 'float m = dN(p * 26.0) * 0.6 + dN(p * 75.0) * 0.4; col *= mix(vec3(0.93, 0.89, 0.88), vec3(1.05, 1.02, 1.0), m); rgh = 0.5 + 0.14 * dN(p * 180.0);',
  }),
  face: () => ({
    H: `float ax = abs(p.x); float b = dG(p.y - 0.0325 - 0.005 * (1.0 - pow((ax - 0.034) / 0.02, 2.0)), 0.004) * smoothstep(0.011, 0.018, ax) * (1.0 - smoothstep(0.046, 0.056, ax)) * step(0.045, p.z);
      return (dN(p * 900.0) * 0.00014 + dN(p * 2000.0) * 0.00006) * (1.0 - smoothstep(0.0006, 0.002, px)) + b * dN(vec3(p.x * 700.0 + p.y * 500.0 * sign(p.x), p.y * 160.0, 1.0)) * 0.0012 - dLine(p.y + 0.0625, 0.0012) * step(ax, 0.021) * step(0.06, p.z) * 0.0014
        + dRidge(vec3(p.x * 420.0, p.y * 30.0, 2.0)) * 0.0002 * dG(p.y + 0.0625, 0.009) * step(0.07, p.z);`,
    C: `float ax = abs(p.x), front = smoothstep(0.03, 0.065, p.z);
      float m = dN(p * 40.0) * 0.6 + dN(p * 120.0) * 0.4; col *= mix(vec3(0.94, 0.9, 0.89), vec3(1.05, 1.02, 1.0), m);
      float red = dG(length(vec2(ax - 0.046, p.y + 0.018)), 0.024) * 0.7 + dG(length(vec2(ax, p.y + 0.02)), 0.014) * 0.8 * front + smoothstep(0.068, 0.082, ax) * 0.8; col *= mix(vec3(1.0), vec3(1.08, 0.83, 0.79), clamp(red, 0.0, 1.0) * 0.75);
      col *= 1.0 - 0.22 * dG(length(vec2(ax - 0.031, (p.y - 0.004) * 1.4)), 0.019) * front;
      float brow = dG(p.y - 0.0325 - 0.005 * (1.0 - pow((ax - 0.034) / 0.02, 2.0)), 0.0042) * smoothstep(0.011, 0.018, ax) * (1.0 - smoothstep(0.046, 0.056, ax)) * step(0.045, p.z);
      float str = dFar(dN(vec3(p.x * 700.0 + p.y * 500.0 * sign(p.x), p.y * 160.0, 1.0)), 0.5, px, 0.001, 0.003); col = mix(col, uHair * 0.6, clamp(brow * (0.45 + 1.0 * str), 0.0, 0.92));
      float lip = dG(p.y + 0.0625, 0.0088) * (1.0 - smoothstep(0.017, 0.025, ax)) * step(0.062, p.z); col = mix(col, col * vec3(0.95, 0.6, 0.58), lip * 0.9); col *= 1.0 - 0.55 * dLine(p.y + 0.0625, 0.0016) * (1.0 - smoothstep(0.017, 0.022, ax)) * step(0.065, p.z);
      float beard = smoothstep(-0.03, -0.05, p.y) * smoothstep(-0.01, 0.02, p.z) * (1.0 - lip); beard = max(beard, dG(p.y + 0.046, 0.006) * (1.0 - smoothstep(0.02, 0.03, ax)) * front);
      col = mix(col, uHair * 0.5, beard * (0.1 + 0.3 * smoothstep(0.5, 0.8, dFar(dN(p * vec3(1500.0, 900.0, 1500.0)), 0.6, px, 0.0005, 0.002)) ));
      rgh = mix(0.52 + 0.12 * dN(p * 200.0), 0.36, max(lip, 0.5 * dG(ax, 0.02) * front));`,
  }),
  hair: () => ({
    H: 'float a = atan(p.x, p.z); return (sin(a * 190.0 + 16.0 * dN(p * 40.0)) * 0.0007 + dN(vec3(a * 95.0, p.y * 45.0, 1.0)) * 0.0022) * (1.0 - smoothstep(0.0012, 0.005, px));',
    C: 'float a = atan(p.x, p.z), s = dFar(dN(vec3(a * 95.0, p.y * 45.0, 1.0)), 0.5, px, 0.001, 0.004); col *= 0.55 + 0.95 * s; rgh = 0.42 + 0.3 * (1.0 - s);',
  }),
  hat: () => ({
    H: 'float a = atan(p.x, p.z + 0.012), sm = abs(fract(a / 1.0472) - 0.5) * 1.0472; float v = 0.00004 * sin(p.x * 4200.0) * sin((p.y + p.z) * 4200.0) * (1.0 - smoothstep(0.0003, 0.0008, px)); v -= (p.y > 0.05 ? dLine(0.5236 - sm, 0.018) : 0.0) * 0.0009; return v + dN(p * 60.0) * 0.0006;',
    C: 'float a = atan(p.x, p.z + 0.012), sm = abs(fract(a / 1.0472) - 0.5) * 1.0472; col *= 0.92 + 0.14 * dN(p * 50.0); if (p.y > 0.05) col *= 1.0 - 0.25 * dLine(0.5236 - sm, 0.02); col *= 1.0 - 0.25 * dLine(p.y - 0.047, 0.0014);',
  }),
  // cap.js: seams between the panels with a row of stitches on either side, eyelets, a taped arch, rows along the peak, studs on the strap, the mark in thread
  cap: (o) => {
    const at = `vec2 q = vec2(p.x, p.z + 0.012); float r = length(q) + 1e-5, a = atan(q.x, q.y), s = atan(p.y - 0.04, r) * 0.1, pn = a / 1.0472, sm = abs(fract(pn + 0.5) - 0.5) * 1.0472 * r;
      vec2 ey = vec2((fract(pn) - 0.5) * 1.0472 * r, s - 0.086), ar = vec2(a / 0.3738, (p.y - 0.034) / 0.033); float ed = length(ey), al = length(ar), ad = (al - 1.0) * al / max(length(ar / vec2(0.04, 0.033)), 1.0);
      float pk = vV > 2.5 ? (vV - 3.0) * 0.1 : (vV - 1.0) * 0.1, on = step(abs(vV), 0.5), st = on > 0.5 ? max(cSt(px, sm - 0.0046, s), max(cSt(px, p.y - 0.0378, a * 0.1) * step(0.003, ad), cSt(px, ad - 0.0042, atan(ar.x, ar.y) * 0.037))) : vV > 0.5 && vV < 5.0 && pk < 0.055 ? cSt(px, (fract(pk / 0.0092) - 0.5) * 0.0092, a * r) : 0.0;
      float ring = on * smoothstep(0.0047, 0.0039, ed) * smoothstep(0.0014, 0.0022, ed), hole = on * smoothstep(0.0021, 0.0013, ed), mk = 0.0, pt = 0.0; ${o.mark ? 'if (on > 0.5) mk = cMk(p, px, pt);' : ''}`;
    return {
      G: `varying float vV; float cSt(float px, float d, float t){ return dSeam(px, d, 0.0010) * dFar(smoothstep(0.48, 0.36, abs(fract(t * 230.0) - 0.5)), 0.8, px, 0.0008, 0.0022); }
        ${o.mark ? `uniform sampler2D uMark; uniform vec4 uMkL, uMkP; uniform vec3 uMkC, uMkB; float gMk = 0.0;
        float cMk(vec3 p, float px, out float pt){ vec2 q = vec2(p.x, p.z + 0.012); float r = length(q); vec2 d = vec2(-atan(q.x, -q.y) * r, atan(p.y - 0.04, r) * 0.1 - uMkP.z) / uMkP.xy, e = step(abs(d), vec2(0.5)); float w = clamp(px * uMkP.w * 0.35, 0.12, 0.5);
          pt = ${o.mark > 1 ? 'smoothstep(0.442, 0.432, length(d))' : '0.0'}; return e.x * e.y * smoothstep(0.5 - w, 0.5 + w, textureLod(uMark, uMkL.xy + clamp(d + 0.5, 0.0, 1.0) * uMkL.zw, max(0.0, log2(px * uMkP.w))).r); }` : ''}`,
      H: `${at} float far = 1.0 - smoothstep(0.0003, 0.0009, px); if (vV < -0.5) return 0.0;
        if (vV > 9.0 && vV < 15.0) return 0.0011 * smoothstep(0.0026, 0.0012, length(vec2((fract(a * 13.4) - 0.5) * 0.008, p.y - 0.0428))) * (1.0 - smoothstep(0.001, 0.003, px));
        float v = 0.000035 * sin((a * 0.1 + s) * 6000.0) * far + 0.0003 * st + 0.0006 * dN(p * 42.0) * step(vV, 0.5);
        v += on * (0.0005 * smoothstep(0.0064, 0.0056, ad) - 0.0007 * dLine(sm, 0.0011) * step(0.0056, ad) + 0.0002 * dG(sm - 0.0030, 0.0032) * sin(s * 620.0 + 6.0 * dN(p * 55.0)) * (1.0 - smoothstep(0.0012, 0.0035, px))) + 0.0006 * ring - 0.001 * hole;
        ${o.mark ? `v = mix(v, 0.25 * v + ${o.mark > 1 ? '0.0011 * pt' : '0.0'} + 0.0008 * mk + 0.00005 * sin((p.x + p.y) * 5200.0) * far, max(mk, pt));` : ''} return v;`,
      C: `${at} if (vV < -0.5) { col *= 0.4; } else if (vV > 9.0 && vV < 15.0) { col = col * 0.55 + 0.01; rgh = 0.42; }
        else { col *= 0.95 + 0.09 * dN(p * 42.0); col *= 1.0 - 0.34 * on * dLine(sm, 0.0012) * step(0.0056, ad) - 0.2 * on * dLine(ad - 0.006, 0.0008); col = mix(col, col * 1.22 + 0.012, st); col *= 1.0 - 0.16 * ring; col = mix(col, vec3(0.012), 0.85 * hole);
          ${o.mark ? `float th = 0.93 + 0.14 * dFar(0.5 + 0.5 * sin((p.x + p.y) * 5200.0), 0.5, px, 0.0002, 0.0007); ${o.mark > 1 ? 'col = mix(col, uMkB * th, pt);' : ''} col = mix(col, uMkC * th, mk); rgh = mix(rgh, 0.6, max(mk, pt)); gMk = max(mk, pt);` : ''} }`,
      A: 'attribute float aV; varying float vV;', B: 'vV = aV;',
    };
  },
  // hats.js: rib knit with two columns of stitches on every rib; towards the crown two ribs become one, twice over. The label is woven and sewn onto the cuff
  beanie: (o) => {
    const at = `float zn = vK.w, q = vK.z, a1 = smoothstep(0.66, 0.54, q), a2 = smoothstep(0.34, 0.27, q); vec2 kn = kB(vK.x, vK.y, px) * (1.0 - a1) + kB(vK.x * 0.5, vK.y, px) * a1 * (1.0 - a2) + kB(vK.x * 0.25, vK.y, px) * a2; kn = mix(kn, vec2(0.55, 0.5), smoothstep(0.0016, 0.0046, px / max(q, 0.12)));
      float pt = 0.0, mk = 0.0, ln = 0.0; ${o.mark ? 'if (zn > 0.5) { vec2 d = vec2((vK.x - 34.0) * 0.0124, vK.y - 0.0245), b = abs(d) - vec2(uMkP.x * 0.5 + 0.0062, uMkP.y * 0.5 + 0.0052); float e = max(b.x, b.y); pt = smoothstep(0.0004 + px * 0.5, -0.0004 - px * 0.5, e); ln = pt * dSeam(px, e + 0.0022, 0.0008) * dFar(smoothstep(0.48, 0.36, abs(fract((abs(b.x) < abs(b.y) ? d.x : d.y) * 420.0) - 0.5)), 0.8, px, 0.0005, 0.0016); mk = pt * kMk(d / uMkP.xy, px); }' : ''}`;
    return {
      G: `varying vec4 vK; vec2 kB(float u, float v, float px){ float s = (fract(u + 0.5) - 0.5) * 2.0, a = abs(s), up = 1.0 - smoothstep(0.42, 0.92, a), c = (a - 0.31) / 0.31, n = abs(c);
          float t = abs(fract(v / 0.0040 + 0.62 * n) - 0.5) * 2.0, y = sqrt(max(0.0, 1.0 - t * t * 0.92)) * smoothstep(-0.1, 0.4, n) * (1.0 - smoothstep(0.72, 1.05, n)); // the two arms of a stitch
          float w = abs(fract(v / 0.0040 + 0.25) - 0.5) * 2.0; y = mix(y, 0.55 * sqrt(max(0.0, 1.0 - w * w)), smoothstep(0.58, 0.7, a)); return vec2(up, mix(y, 0.5, smoothstep(0.0005, 0.0015, px))); }
        ${o.mark ? `uniform sampler2D uMark; uniform vec4 uMkL, uMkP; uniform vec3 uMkC, uMkB; float gMk = 0.0;
        float kMk(vec2 d, float px){ vec2 e = step(abs(d), vec2(0.5)); float w = clamp(px * uMkP.w * 0.35, 0.12, 0.5); return e.x * e.y * smoothstep(0.5 - w, 0.5 + w, textureLod(uMark, uMkL.xy + clamp(d + 0.5, 0.0, 1.0) * uMkL.zw, max(0.0, log2(px * uMkP.w))).r); }` : ''}`,
      H: `if (vK.w < -0.5) return 0.0; ${at} float v = 0.0021 * q * kn.x + 0.0007 * (kn.y - 0.5) + 0.0002 * dN(p * 900.0) * (1.0 - smoothstep(0.0004, 0.0012, px)); return mix(v, 0.0026 + 0.0004 * ln + 0.0003 * mk + 0.00005 * sin(vK.y * 5200.0) * (1.0 - smoothstep(0.0003, 0.0009, px)), pt);`,
      C: `${at} if (zn < -0.5) { col *= 0.45; } else { vec3 c0 = col; col *= mix(0.56, 1.06, kn.x) * mix(0.72, 1.16, kn.y); col *= 0.95 + 0.1 * dN(p * 55.0) + 0.16 * (dN(p * 780.0) - 0.5) * (1.0 - smoothstep(0.0006, 0.002, px)); // wool is never quite even
          if (zn < 0.5) col *= mix(0.5, 1.0, smoothstep(-0.003, 0.007, vK.y)) * mix(0.72, 1.0, smoothstep(0.02, 0.16, q)); else col *= mix(0.8, 1.0, smoothstep(0.0, 0.006, vK.y));
          ${o.mark ? 'float th = 0.94 + 0.12 * dFar(0.5 + 0.5 * sin(vK.y * 5200.0), 0.5, px, 0.0002, 0.0007); col = mix(col, uMkB * th, pt); col = mix(col, uMkB * 1.5 + 0.03, ln); col = mix(col, uMkC * th, mk); rgh = mix(rgh, 0.7, pt); gMk = pt;' : ''} }`,
      A: 'attribute vec4 aK; varying vec4 vK;', B: 'vK = aK;', K: 'vec4',
    };
  },
  // hats.js: cotton in five pieces, rows of stitches round the brim, taped edge, double rows at the seams, two eyelets on either side
  bucket: (o) => {
    const at = `float zn = vK.w, v = vK.y, ed = vK.z, r = length(vec2(p.x, p.z + 0.012)), a = vK.x * r, sd = abs(abs(vK.x) - 1.5708) * r, onB = step(1.5, zn), onW = step(0.5, zn) * step(zn, 1.5), onT = step(-0.5, zn) * step(zn, 0.5);
      vec2 ey = vec2(abs(abs(vK.x) - 1.5708) * r - 0.0135, v - 0.047); float el = length(ey), ring = onW * smoothstep(0.0042, 0.0034, el) * smoothstep(0.0013, 0.0021, el), hole = onW * smoothstep(0.0019, 0.0012, el), row = (fract(v / 0.0056 + 0.2) - 0.5) * 0.0056;
      float st = onB > 0.5 ? max(bSt(px, row, a) * step(0.0078, ed), bSt(px, ed - 0.0066, a)) : onW > 0.5 ? max(max(bSt(px, v - 0.0046, a), bSt(px, ed - 0.0044, a)), bSt(px, sd - 0.0040, v)) : onT > 0.5 ? bSt(px, v - 0.0046, a) : 0.0, sm = onW * dLine(sd, 0.0011) * step(0.002, v), mk = 0.0;
      ${o.mark ? 'if (onW > 0.5) mk = kMk(vec2(a, v - 0.0375) / uMkP.xy, px);' : ''}`;
    return {
      G: `varying vec4 vK; float bSt(float px, float d, float t){ return dSeam(px, d, 0.0010) * dFar(smoothstep(0.48, 0.36, abs(fract(t * 260.0) - 0.5)), 0.8, px, 0.0008, 0.0022); }
        ${o.mark ? `uniform sampler2D uMark; uniform vec4 uMkL, uMkP; uniform vec3 uMkC, uMkB; float gMk = 0.0;
        float kMk(vec2 d, float px){ vec2 e = step(abs(d), vec2(0.5)); float w = clamp(px * uMkP.w * 0.35, 0.12, 0.5); return e.x * e.y * smoothstep(0.5 - w, 0.5 + w, textureLod(uMark, uMkL.xy + clamp(d + 0.5, 0.0, 1.0) * uMkL.zw, max(0.0, log2(px * uMkP.w))).r); }` : ''}`,
      H: `if (vK.w < -0.5) return 0.0; ${at} float far = 1.0 - smoothstep(0.0003, 0.0009, px); float h = 0.00004 * sin((a + v) * 5200.0) * far + 0.0003 * st + 0.0009 * dN(p * 34.0) - 0.0008 * sm + 0.0005 * ring - 0.001 * hole + onB * 0.0004 * cos(row * 1122.0) * step(0.0078, ed) * (1.0 - smoothstep(0.001, 0.003, px)) + onB * 0.0005 * smoothstep(0.0062, 0.0054, ed);
        ${o.mark ? 'h = mix(h, 0.3 * h + 0.0009 + 0.00005 * sin((a - v) * 5200.0) * far, mk);' : ''} return h;`,
      C: `${at} if (zn < -0.5) { col *= 0.45; } else { col *= 0.94 + 0.1 * dN(p * 34.0); col *= 1.0 - 0.32 * sm - 0.2 * onB * dLine(ed - 0.0058, 0.0008); col *= 1.0 - 0.22 * onW * smoothstep(0.006, 0.0, v); col = mix(col, col * 1.2 + 0.012, st); col *= 1.0 - 0.18 * ring; col = mix(col, vec3(0.012), 0.85 * hole); if (zn > 2.5) col *= 0.9;
          ${o.mark ? 'float th = 0.93 + 0.14 * dFar(0.5 + 0.5 * sin((a - v) * 5200.0), 0.5, px, 0.0002, 0.0007); col = mix(col, uMkC * th, mk); rgh = mix(rgh, 0.6, mk); gMk = mk;' : ''} }`,
      A: 'attribute vec4 aK; varying vec4 vK;', B: 'vK = aK;', K: 'vec4',
    };
  },
  leather: () => ({
    H: 'float px2 = 1.0 - smoothstep(0.0006, 0.002, px); return (dRidge(p * 520.0) * 0.00012 + dN(p * 1100.0) * 0.00005) * px2 + dRidge(p * vec3(60.0, 90.0, 40.0)) * 0.0004 * (1.0 - smoothstep(0.003, 0.01, px));',
    C: 'col *= 0.94 + 0.1 * dN(p * 45.0); rgh = clamp(rgh + 0.12 * (dN(p * 120.0) - 0.5), 0.1, 1.0); col *= mix(0.8, 1.0, smoothstep(0.022, 0.034, p.y));',
  }),
  rubber: () => ({ H: 'return dN(p * 900.0) * 0.00006 * (1.0 - smoothstep(0.0006, 0.002, px));', C: 'col *= 0.95 + 0.08 * dN(p * 60.0); rgh = 0.6 + 0.15 * dN(p * 90.0);' }),
  canvas: () => ({ H: 'return 0.00007 * sin(p.x * 3600.0) * sin((p.y + p.z) * 3600.0) * (1.0 - smoothstep(0.0004, 0.001, px)) + dRidge(p * vec3(16.0, 22.0, 16.0)) * 0.0016 * (1.0 - smoothstep(0.004, 0.02, px));', C: 'col *= 0.9 + 0.16 * (dN(p * 24.0) * 0.6 + dN(p * 90.0) * 0.4);' }),
  shoe: () => ({
    H: `float v = (dN(p * 420.0) * 0.00025 + dN(p * 900.0) * 0.0001) * (1.0 - smoothstep(0.0008, 0.0026, px)); float cap = length(vec2(p.x * 0.8, p.z - 0.02)) - 0.115; v -= dLine(cap, 0.0018) * 0.0014 + dLine(p.z + 0.045 + (p.y - 0.04) * 0.35, 0.0018) * 0.0012;
      if (abs(p.x) < 0.026 && p.z > 0.005 && p.z < 0.105) v += 0.0022 * smoothstep(-0.1, 0.7, sin((p.z + abs(p.x) * 0.35) * 440.0)); return v;`,
    C: `float cap = length(vec2(p.x * 0.8, p.z - 0.02)) - 0.115; col *= 0.93 + 0.1 * dN(p * 45.0); col *= 1.0 - 0.3 * max(dLine(cap, 0.002), dLine(p.z + 0.045 + (p.y - 0.04) * 0.35, 0.002));
      if (abs(p.x) < 0.026 && p.z > 0.005 && p.z < 0.105) col = mix(col * 0.62, mix(col, vec3(0.92), 0.6), dFar(smoothstep(-0.1, 0.5, sin((p.z + abs(p.x) * 0.35) * 440.0)), 0.5, px, 0.003, 0.008));
      col = mix(col, vec3(0.2, 0.17, 0.14), 0.16 * smoothstep(0.045, 0.02, p.y) * dN(p * 90.0)); rgh = 0.55 + 0.2 * dN(p * 70.0);`,
  }),
  grip: () => ({
    H: 'return dH(floor(p * 1400.0)) * 0.0003 * (1.0 - smoothstep(0.0005, 0.002, px));',
    C: 'float g = dH(floor(p * 1400.0)); col *= 0.75 + 0.5 * g * (1.0 - smoothstep(0.0008, 0.003, px)); col += vec3(0.25) * step(0.985, g) * (1.0 - smoothstep(0.0008, 0.002, px)); col = mix(col, vec3(0.16, 0.15, 0.14), 0.35 * dN(p * vec3(30.0, 1.0, 14.0)));',
  }),
};

const thin = (s) => s.replaceAll('dLine(', 'dSeam(px, ');

/** o.flat: colours only, no bumps (low quality, bots) */
export function detail(mat, kind, U, o = {}) {
  const k = K[kind](o), prev = mat.onBeforeCompile, key = mat.customProgramCacheKey?.() ?? '', isSkin = kind === 'skin' || kind === 'face';
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    Object.assign(sh.uniforms, U); if (kind === 'face') sh.uniforms.uHair = { value: new THREE.Color(o.hair) };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vR; uniform vec3 uSway; uniform float uFlap, uT;' + (k.A && /attribute vec4 aK;/.test(sh.vertexShader) ? k.A.replace('attribute vec4 aK;', '') : k.A ?? '') + (o.sim && !/attribute vec3 aRest/.test(sh.vertexShader) ? ' attribute vec3 aRest;' : ''))
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvR = ${o.sim ? 'aRest' : 'position'}; ${k.B ?? ''}${k.V && U.uSway ? `\n{ ${k.V} transformed += uSway * w + normalize(position - vec3(0.0, position.y, 0.0) + 1e-4) * w * uFlap * (0.35 + 0.65 * sin(uT * 19.0 + position.x * 21.0 + position.y * 17.0 + position.z * 13.0)); }` : ''}`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${COMMON}${kind === 'face' ? 'uniform vec3 uHair;\n' : ''}${k.G ?? ''}
${o.flat ? '' : `${k.K ? k.K + ' gK; ' : ''}float dHeight(vec3 p, float px){ ${thin(k.K ? k.H.replaceAll('vK', 'gK') : k.H)} }`}
void dColor(vec3 p, float px, inout vec3 col, inout float rgh){ ${thin(k.C)} }`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nfloat dPx = max(length(dFdx(vR)), length(dFdy(vR))); dColor(vR, dPx, diffuseColor.rgb, roughnessFactor);');
    if (!o.flat) sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { vec3 a = dFdx(vR), b = dFdy(vR); ${k.K ? `${k.K} ka = dFdx(vK), kb = dFdy(vK); gK = vK; float h0 = dHeight(vR, dPx); vec2 dh; gK = vK + ka; dh.x = dHeight(vR + a, dPx) - h0; gK = vK + kb; dh.y = dHeight(vR + b, dPx) - h0;` : 'float h0 = dHeight(vR, dPx); vec2 dh = vec2(dHeight(vR + a, dPx), dHeight(vR + b, dPx)) - h0;'}
        vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), R1 = cross(sy, normal), R2 = cross(normal, sx); float det = dot(sx, R1) * faceDirection;
        normal = normalize(abs(det) * normal - sign(det) * (dh.x * R1 + dh.y * R2) + normal * 1e-12); }`);
    if (o.mark) sh.fragmentShader = sh.fragmentShader.replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor *= 1.0 - 0.75 * gMk; // thread does not have the bloom of the cloth around it\n#ifdef USE_SHEEN\n  material.sheenColor *= 1.0 - gMk;\n#endif');
    // light bleeding through skin: a soft red band where the sun turns into shadow
    if (isSkin) sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      #if NUM_DIR_LIGHTS > 0
        { float nl = dot(nonPerturbedNormal, directionalLights[0].direction); float bnd = smoothstep(-0.3, 0.02, nl) * (1.0 - smoothstep(0.05, 0.45, nl)); reflectedLight.directDiffuse += diffuseColor.rgb * directionalLights[0].color * vec3(0.075, 0.02, 0.011) * bnd; }
      #endif`);
  };
  mat.customProgramCacheKey = () => `${key}|dt-${kind}-${JSON.stringify(o)}`;
  return mat;
}
