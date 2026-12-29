// How cloth and skin follow the bones. Two parts of a limb that share a point no longer average their places (that flattens an elbow
// like a cardboard box): the turn between them is averaged, around the middle of the limb, so sleeves and knees stay round.
import * as THREE from 'three';

const C = THREE.ShaderChunk;
C.skinning_pars_vertex += /* glsl */`
#ifdef USE_SKINNING
	attribute vec3 aC;
	// the turn from bone a to bone b as a quaternion
	vec4 skinArc( mat3 a, mat3 b ) {
		return normalize( vec4( dot( a[ 2 ], b[ 1 ] ) - dot( a[ 1 ], b[ 2 ] ), dot( a[ 0 ], b[ 2 ] ) - dot( a[ 2 ], b[ 0 ] ), dot( a[ 1 ], b[ 0 ] ) - dot( a[ 0 ], b[ 1 ] ), 1.0001 + dot( a[ 0 ], b[ 0 ] ) + dot( a[ 1 ], b[ 1 ] ) + dot( a[ 2 ], b[ 2 ] ) ) );
	}
#endif
`;
C.skinbase_vertex = /* glsl */`
#ifdef USE_SKINNING
	mat4 skinBone = getBoneMatrix( skinIndex.x ), skinMatrix = skinBone; // everything counts as a step away from the strongest bone: far from the middle of the map a weight that is one thousandth short would pull the point away by the length of an arm
	mat3 skinTurn = mat3( skinBone ); bool skinRound = dot( aC, aC ) > 0.0;
	if ( skinWeight.x < 0.9995 ) {
		mat4 b1 = getBoneMatrix( skinIndex.y ), b2 = getBoneMatrix( skinIndex.z ), b3 = getBoneMatrix( skinIndex.w );
		skinMatrix += ( b1 - skinBone ) * skinWeight.y + ( b2 - skinBone ) * skinWeight.z + ( b3 - skinBone ) * skinWeight.w;
		if ( skinRound ) { // the turns are averaged as seen from the strongest bone: smooth up to half a turn between two bones
			vec4 q = normalize( vec4( 0.0, 0.0, 0.0, skinWeight.x ) + skinArc( skinTurn, mat3( b1 ) ) * skinWeight.y + skinArc( skinTurn, mat3( b2 ) ) * skinWeight.z + skinArc( skinTurn, mat3( b3 ) ) * skinWeight.w );
			vec3 d = q.xyz * q.xyz, e = q.xyz * q.yzx, f = q.xyz * q.w; // xx yy zz, xy yz zx, xw yw zw
			skinTurn *= mat3( 1.0 - 2.0 * ( d.y + d.z ), 2.0 * ( e.x + f.z ), 2.0 * ( e.z - f.y ), 2.0 * ( e.x - f.z ), 1.0 - 2.0 * ( d.x + d.z ), 2.0 * ( e.y + f.x ), 2.0 * ( e.z + f.y ), 2.0 * ( e.y - f.x ), 1.0 - 2.0 * ( d.x + d.y ) );
		} else skinTurn = mat3( skinMatrix );
	}
#endif
`;
C.skinnormal_vertex = /* glsl */`
#ifdef USE_SKINNING
	objectNormal = ( bindMatrixInverse * vec4( skinTurn * ( bindMatrix * vec4( objectNormal, 0.0 ) ).xyz, 0.0 ) ).xyz;
	#ifdef USE_TANGENT
		objectTangent = ( bindMatrixInverse * vec4( skinTurn * ( bindMatrix * vec4( objectTangent, 0.0 ) ).xyz, 0.0 ) ).xyz;
	#endif
#endif
`;
C.skinning_vertex = /* glsl */`
#ifdef USE_SKINNING
	vec4 skinVertex = bindMatrix * vec4( transformed, 1.0 );
	vec3 skinned = skinRound ? skinTurn * ( skinVertex.xyz - aC ) + ( skinMatrix * vec4( aC, 1.0 ) ).xyz : ( skinMatrix * skinVertex ).xyz;
	transformed = ( bindMatrixInverse * vec4( skinned, 1.0 ) ).xyz;
#endif
`;

const cl = (x) => (x < 0 ? 0 : x > 1 ? 1 : x), ss = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
// limbs: bones, joint to the body, direction in the rest pose
const AX = 0.6, AY = -0.8, UP = 0.29, LIMB = [
  { b: ['upF', 'loF', 'handF'], o: [-0.19, 1.36, 0], d: [-AX, AY, 0] }, { b: ['upB', 'loB', 'handB'], o: [0.19, 1.36, 0], d: [AX, AY, 0] },
  { b: ['thighF', 'shinF'], o: [-0.09, 0.91, 0], d: [0, -1, 0] }, { b: ['thighB', 'shinB'], o: [0.09, 0.91, 0], d: [0, -1, 0] },
];
/** who is connected to whom: neighbours of vertex i are nb[at[i]] .. nb[at[i + 1] - 1] */
export function links(ix, n) {
  const c = new Int32Array(n + 1); for (let i = 0; i < ix.length; i++) c[ix[i] + 1] += 2; for (let i = 0; i < n; i++) c[i + 1] += c[i];
  const l = new Int32Array(c[n]), m = new Int32Array(n), put = (a, b) => { const s = c[a], e = s + m[a]; for (let k = s; k < e; k++) if (l[k] === b) return; l[e] = b; m[a]++; };
  for (let i = 0; i < ix.length; i += 3) { const a = ix[i], b = ix[i + 1], d = ix[i + 2]; put(a, b); put(b, a); put(b, d); put(d, b); put(d, a); put(a, d); }
  const at = new Int32Array(n + 1); for (let i = 0; i < n; i++) at[i + 1] = at[i] + m[i]; const nb = new Int32Array(at[n]); for (let i = 0; i < n; i++) for (let k = 0; k < m[i]; k++) nb[at[i] + k] = l[c[i] + k]; return { at, nb };
}
/** the point each vertex turns around: the middle of the limb next to it, the shoulder or hip where a limb begins, the middle of the body elsewhere */
export function pivots(g, names) {
  const p = g.attributes.position, P = p.array, n = p.count, sI = g.attributes.skinIndex.array, sW = g.attributes.skinWeight.array, c = new Float32Array(n * 3), of = names.map((b) => LIMB.findIndex((l) => l.b.includes(b))), w = new Float64Array(4);
  for (let i = 0; i < n; i++) {
    const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2]; w.fill(0); let all = 0, sum = 0; for (let k = 0; k < 4; k++) { const v = sW[i * 4 + k]; if (!v) continue; const l = of[sI[i * 4 + k]]; all += v; if (l >= 0) { w[l] += v; sum += v; } }
    let X = 0, Y = y, Z = 0; if (sum > 1e-4) { let qx = 0, qy = 0, qz = 0; for (let l = 0; l < 4; l++) { if (!w[l]) continue; const { o, d } = LIMB[l], a = w[l] / all, s = Math.max(0, (x - o[0]) * d[0] + (y - o[1]) * d[1] + (z - o[2]) * d[2]) * ss(0.5, 0.98, a), k = w[l] / sum; qx += k * (o[0] + d[0] * s); qy += k * (o[1] + d[1] * s); qz += k * (o[2] + d[2] * s); }
      const k = ss(0, 0.06, sum / all); X += (qx - X) * k; Y += (qy - Y) * k; Z += (qz - Z) * k; }
    c[i * 3] = X; c[i * 3 + 1] = Y; c[i * 3 + 2] = Z || 1e-5;
  }
  g.setAttribute('aC', new THREE.BufferAttribute(c, 3)); return g;
}
// the four strongest bones of a row of weights
const best = new Int32Array(4), bestV = new Float64Array(4);
export function four(W, o, B, si, sw, i) { best.fill(0); bestV.fill(0); for (let b = 0; b < B; b++) { const v = W[o + b]; if (v <= bestV[3]) continue; let k = 3; while (k > 0 && v > bestV[k - 1]) { bestV[k] = bestV[k - 1]; best[k] = best[k - 1]; k--; } bestV[k] = v; best[k] = b; } const t = bestV[0] + bestV[1] + bestV[2] + bestV[3]; for (let k = 0; k < 4; k++) { si[i * 4 + k] = best[k]; sw[i * 4 + k] = bestV[k] / t; } }

/** weights of a shirt: measured along the cloth from the seam of the sleeve, so the side of the chest stays with the chest when an arm goes up */
export function shirtWeights(g, names, long) {
  const P = g.attributes.position.array, n = g.attributes.position.count, ix = g.index.array, si = g.attributes.skinIndex.array, sw = g.attributes.skinWeight.array, id = Object.fromEntries(names.map((b, i) => [b, i])), { at, nb } = links(ix, n);
  const len = (a, b) => { const x = P[a * 3] - P[b * 3], y = P[a * 3 + 1] - P[b * 3 + 1], z = P[a * 3 + 2] - P[b * 3 + 2]; return Math.sqrt(x * x + y * y + z * z); };
  const part = new Int32Array(n).fill(-1), q = new Int32Array(n); let main = 0, most = 0, parts = 0; for (let i = 0; i < n; i++) { if (part[i] >= 0) continue; let e = 0; q[e++] = i; part[i] = parts; for (let k = 0; k < e; k++) for (let j = at[q[k]]; j < at[q[k] + 1]; j++) if (part[nb[j]] < 0) { part[nb[j]] = parts; q[e++] = nb[j]; } if (e > most) { most = e; main = parts; } parts++; }
  const arm = [0, 1].map((s) => {
    const sg = s ? 1 : -1, off = new Float32Array(n), D = new Float32Array(n).fill(9); for (let i = 0; i < n; i++) off[i] = P[i * 3] * sg - 0.172 - Math.max(0, 1.2 - P[i * 3 + 1]) * 0.3;
    // distance from the seam along the cloth
    let heap = []; for (let i = 0; i < n; i++) if (part[i] === main) for (let k = at[i]; k < at[i + 1]; k++) { const j = nb[k]; if (off[i] > 0 !== off[j] > 0) { const a = Math.abs(off[i]), t = a / (a + Math.abs(off[j]) + 1e-6) * len(i, j); if (t < D[i]) { D[i] = t; heap.push(i); } } }
    heap.sort((a, b) => D[a] - D[b]); for (let round = 0; round < 60 && heap.length; round++) { const nx = []; for (const i of heap) for (let k = at[i]; k < at[i + 1]; k++) { const j = nb[k], d = D[i] + len(i, j); if (d < D[j] - 1e-6 && d < 0.2) { D[j] = d; nx.push(j); } } heap = nx; }
    let w = new Float32Array(n); const near = []; for (let i = 0; i < n; i++) { w[i] = part[i] === main ? (off[i] > 0 ? 0.5 + 0.5 * ss(0, 1, D[i] / 0.085) : 0.5 - 0.5 * ss(0, 1, D[i] / 0.07)) : 0; if (part[i] === main && D[i] <= 0.14) near.push(i); }
    const o = w.slice(); for (let it = 0; it < 12; it++) { for (const i of near) { let t = 0; for (let k = at[i]; k < at[i + 1]; k++) t += w[nb[k]]; o[i] = w[i] + (t / (at[i + 1] - at[i]) - w[i]) * 0.6; } for (const i of near) w[i] = o[i]; }
    return w;
  });
  // hood, collar and the like move with the cloth they lie on
  if (parts > 1) { const cell = new Map(), key = (x, y, z) => (Math.floor(x / 0.03) + 64) * 65536 + (Math.floor(y / 0.03) + 64) * 256 + Math.floor(z / 0.03) + 64; for (let i = 0; i < n; i++) if (part[i] === main) { const k = key(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]), c = cell.get(k); if (c) c.push(i); else cell.set(k, [i]); }
    for (let i = 0; i < n; i++) { if (part[i] === main) continue; let b = -1, m = 0.06; const X = P[i * 3], Y = P[i * 3 + 1], Z = P[i * 3 + 2]; for (let a = -2; a <= 2; a++) for (let c = -2; c <= 2; c++) for (let e = -2; e <= 2; e++) for (const j of cell.get(key(X + a * 0.03, Y + c * 0.03, Z + e * 0.03)) || []) { const d = len(i, j); if (d < m) { m = d; b = j; } } if (b >= 0) for (const s of [0, 1]) arm[s][i] = arm[s][b]; } }
  const B = names.length, W = new Float64Array(B), body = names.map((b) => !/^(up|lo|hand)/.test(b)), UPB = [id.upF, id.upB], LOB = [id.loF, id.loB]; for (let i = 0; i < n; i++) {
    W.fill(0); let t = 0; for (let k = 0; k < 4; k++) { const b = si[i * 4 + k], v = sw[i * 4 + k]; if (v && body[b]) { W[b] += v; t += v; } }
    const a = arm[0][i] + arm[1][i]; for (let b = 0; b < B; b++) W[b] *= (1 - a) / Math.max(t, 1e-9); if (t < 1e-6) W[id.chest] = 1 - a;
    for (let s = 0; s < 2; s++) { const v = arm[s][i]; if (!v) continue; const e = ((P[i * 3] * (s ? 1 : -1) - 0.19) * AX + (P[i * 3 + 1] - 1.36) * AY) - UP; W[LOB[s]] = v * ss(-0.062, 0.062, e); W[UPB[s]] = v - W[LOB[s]]; }
    four(W, 0, B, si, sw, i);
  }
  return g;
}
/** knees: the share of the shin grows along the leg, the same all around it. Shorts hang from the thigh alone */
export function kneeWeights(g, names, short) {
  const p = g.attributes.position, si = g.attributes.skinIndex.array, sw = g.attributes.skinWeight.array, id = Object.fromEntries(names.map((b, i) => [b, i]));
  for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y > 0.72) continue; const k = short ? 0 : ss(0.54, 0.4, y);
    for (const [t, s] of [['thighF', 'shinF'], ['thighB', 'shinB']]) { let v = 0, a = -1, b = -1; for (let j = 0; j < 4; j++) { const q = si[i * 4 + j]; if (sw[i * 4 + j] > 0 && q === id[t]) { v += sw[i * 4 + j]; a = j; } else if (sw[i * 4 + j] > 0 && q === id[s]) { v += sw[i * 4 + j]; b = j; } } if (v < 1e-6) continue; if (a < 0 || b < 0) for (let j = 0; j < 4; j++) if (sw[i * 4 + j] < 1e-6) { if (a < 0) { a = j; si[i * 4 + j] = id[t]; } else if (b < 0 && j !== a) { b = j; si[i * 4 + j] = id[s]; } } if (a < 0 || b < 0) continue; sw[i * 4 + a] = v * (1 - k); sw[i * 4 + b] = v * k; } 
    const o = [0, 1, 2, 3].map((j) => [si[i * 4 + j], sw[i * 4 + j]]).sort((a, b) => b[1] - a[1]); o.forEach(([b, v], j) => { si[i * 4 + j] = b; sw[i * 4 + j] = v; }); }
  return g;
}

/** the hem of a shirt over a pair of trousers: laid on the outside of them, and with the same share of every bone at the same place, so it stays there in every pose */
export function hemOver(g, under, names) {
  const pos = g.attributes.position, P = pos.array, n = pos.count, B = names.length, si = g.attributes.skinIndex.array, sw = g.attributes.skinWeight.array, Q = under.attributes.position.array, N = under.attributes.normal.array, m = Q.length / 3, qi = under.attributes.skinIndex.array, qw = under.attributes.skinWeight.array, ix = g.index.array;
  const U = links(under.index.array, m), rows = Array.from({ length: 24 }, () => []), row = (y) => Math.min(23, Math.max(0, Math.floor((y - 0.7) / 0.015))); for (let j = 0; j < m; j++) if (Q[j * 3 + 1] > 0.71) rows[row(Q[j * 3 + 1])].push(j);
  const d2 = (j, x, y, z) => { const a = Q[j * 3] - x, b = Q[j * 3 + 1] - y, c = Q[j * 3 + 2] - z; return a * a + b * b + c * c; };
  const near = (x, y, z) => { let v = 9, b = 0; const c = row(y); for (let e = 0; e < 24; e++) { const lo = Math.max(0, e - 1) * 0.015; if (lo * lo > v) break; for (let s = e ? -1 : 1; s < 2; s += 2) for (const j of rows[c + e * s] || []) { const d = d2(j, x, y, z); if (d < v) { v = d; b = j; } } } return b; };
  const step = (b, x, y, z) => { let v = d2(b, x, y, z); for (let go = 1; go;) { go = 0; const c = b; for (let k = U.at[c]; k < U.at[c + 1]; k++) { const d = d2(U.nb[k], x, y, z); if (d < v) { v = d; b = U.nb[k]; go = 1; } } } return b; }; // from the last place to the nearest one
  const hem = [], h0 = new Int32Array(n).fill(-1); for (let i = 0; i < n; i++) if (P[i * 3 + 1] < 1.1 && Math.abs(P[i * 3]) < 0.25) { h0[i] = hem.length; hem.push(i); } const H = hem.length, tri = []; for (let i = 0; i < ix.length; i += 3) { const a = h0[ix[i]], b = h0[ix[i + 1]], c = h0[ix[i + 2]]; if (a >= 0 && b >= 0 && c >= 0) tri.push(a, b, c); } const { at, nb } = links(tri, H);
  const smooth = (F, w, k, on) => { const R = F.slice(); for (let h = 0; h < H; h++) { const e = at[h + 1] - at[h]; if (!e || (on && !on[h])) continue; for (let b = 0; b < w; b++) { let s = 0; for (let j = at[h]; j < at[h + 1]; j++) s += F[nb[j] * w + b]; R[h * w + b] += (s / e - R[h * w + b]) * k; } } return R; };
  // out of the trousers
  const O = new Float32Array(H * 3), last = new Int32Array(H).fill(-1); let D = new Float32Array(H * 3); hem.forEach((i, h) => { for (let k = 0; k < 3; k++) O[h * 3 + k] = P[i * 3 + k]; });
  for (let it = 0; it < 4; it++) { for (let h = 0; h < H; h++) { const x = O[h * 3] + D[h * 3], y = O[h * 3 + 1] + D[h * 3 + 1], z = O[h * 3 + 2] + D[h * 3 + 2]; if (y > 1.01) continue; const b = last[h] = last[h] < 0 ? near(x, y, z) : step(last[h], x, y, z), v = 0.009 - (x - Q[b * 3]) * N[b * 3] - (y - Q[b * 3 + 1]) * N[b * 3 + 1] - (z - Q[b * 3 + 2]) * N[b * 3 + 2]; if (v > 0) { D[h * 3] += N[b * 3] * v; D[h * 3 + 1] += N[b * 3 + 1] * v * 0.3; D[h * 3 + 2] += N[b * 3 + 2] * v; } } if (it < 3) for (let k = 0; k < 3; k++) D = smooth(D, 3, 0.5); }
  hem.forEach((i, h) => { for (let k = 0; k < 3; k++) P[i * 3 + k] = O[h * 3 + k] + D[h * 3 + k]; }); g.computeVertexNormals();
  // and with their bones
  let W = new Float32Array(H * B); const K = new Float32Array(H);
  hem.forEach((i, h) => { const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], k = K[h] = ss(1.05, 0.96, y), b = k > 0 ? (last[h] < 0 ? near(x, y, z) : step(last[h], x, y, z)) : 0; for (let a = 0; a < 4; a++) { W[h * B + si[i * 4 + a]] += sw[i * 4 + a] * (1 - k); if (k > 0) W[h * B + qi[b * 4 + a]] += qw[b * 4 + a] * k; } });
  for (let it = 0; it < 4; it++) W = smooth(W, B, 0.5, K);
  hem.forEach((i, h) => four(W, h * B, B, si, sw, i));
  return g;
}

/** when a rider crouches, the bend between thighs, pelvis and spine pulls at the back of the shirt. This spreads the pull over the whole back instead of two hand's breadths above the seat:
 *  the shares of the bones are averaged on a grid round the body and blurred along the height. The hem stays on the trousers, the top on the chest, and the share of the arms as it was */
export function evenBack(g, names, blur = 0.055) {
  const P = g.attributes.position.array, n = P.length / 3, si = g.attributes.skinIndex.array, sw = g.attributes.skinWeight.array, B = names.length, body = names.map((b) => !/^(up|lo|hand)/.test(b)), A = 24, Y0 = 0.84, DY = 0.02, H = 31, G = new Float32Array(A * H * B), S = new Float32Array(A * H);
  const az = (i) => (Math.atan2(P[i * 3], P[i * 3 + 2] * 1.4) / 6.283185 + 1) * A, W = new Float64Array(B), arm = new Float32Array(n);
  for (let i = 0; i < n; i++) { let a = 0; for (let k = 0; k < 4; k++) if (!body[si[i * 4 + k]]) a += sw[i * 4 + k]; arm[i] = a; const h = (P[i * 3 + 1] - Y0) / DY; if (a > 0.6 || h < 0 || h >= H - 1) continue;
    const u = az(i), a0 = Math.floor(u), fa = u - a0, h0 = Math.floor(h), fh = h - h0; for (let x = 0; x < 2; x++) for (let y = 0; y < 2; y++) { const v = (x ? fa : 1 - fa) * (y ? fh : 1 - fh), c = ((a0 + x) % A) * H + h0 + y; S[c] += v * (1 - a); for (let k = 0; k < 4; k++) if (body[si[i * 4 + k]]) G[c * B + si[i * 4 + k]] += v * sw[i * 4 + k]; } }
  const R = new Float32Array(G.length), m = Math.ceil(blur * 2.5 / DY), K = Array.from({ length: m + 1 }, (_, d) => Math.exp(-0.5 * (d * DY / blur) ** 2));
  for (let a = 0; a < A; a++) for (let h = 0; h < H; h++) { let t = 0; const c = (a * H + h) * B; for (let d = -m; d <= m; d++) { const q = Math.min(H - 1, Math.max(0, h + d)), e = a * H + q; if (S[e] < 1e-6) continue; const v = K[Math.abs(d)]; t += v; for (let b = 0; b < B; b++) R[c + b] += G[e * B + b] / S[e] * v; } if (t) for (let b = 0; b < B; b++) R[c + b] /= t; }
  for (let i = 0; i < n; i++) { const y = P[i * 3 + 1], k = ss(0.9, 0.98, y) * ss(1.4, 1.3, y); if (!k || arm[i] > 0.995) continue; const u = az(i), a0 = Math.floor(u), fa = u - a0, h = Math.min(H - 1.001, Math.max(0, (y - Y0) / DY)), h0 = Math.floor(h), fh = h - h0; W.fill(0); for (let q = 0; q < 4; q++) { const b = si[i * 4 + q]; W[b] += sw[i * 4 + q] * (body[b] ? 1 - k : 1); }
    for (let b = 0; b < B; b++) { if (!body[b]) continue; let v = 0; for (let x = 0; x < 2; x++) for (let z = 0; z < 2; z++) v += (x ? fa : 1 - fa) * (z ? fh : 1 - fh) * R[(((a0 + x) % A) * H + h0 + z) * B + b]; W[b] += v * k * (1 - arm[i]); } four(W, 0, B, si, sw, i); }
  return g;
}
