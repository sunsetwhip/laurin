// Ground in several finenesses: up close a piece of hillside shows every knob, from afar large plain surfaces are enough.
// All stages of a piece share their corners, and its rim is the same in each of them, so no gap opens between two pieces.
import * as THREE from 'three';

/** from which distance on the stages 1, 2 and 3 are shown, in metres; from the last one on neighbours are drawn as one mesh in stage 4 */
const FAR = { low: [40, 100, 230, 400], mid: [50, 125, 280, 480], high: [70, 170, 380, 620], ultra: [100, 250, 560, 900] };
/** how far a stage may leave the true shape: in metres per metre of distance (about one pixel; more where the air is thick), and how far its light may turn */
const OFF = { low: 1 / 600, mid: 1 / 900, high: 1 / 1300, ultra: 1 / 1600 }, LESS = [1.2, 1.8, 3, 4], TURN = [0.18, 0.34, 0.6, 9];

/** triangles over a lattice that is covered by rectangles [x0, z0, x1, z1, ...]. Each is cut into a fan round its middle that uses every corner on its rim: so a large one can lie next to small ones without a gap.
 *  id: the corner at each lattice point; used: lattice points that must be kept; middle(x0, z0, x1, z1): the corner in the middle; y: heights */
function cover(rects, W, id, used, middle, y) {
  const ix = [], ring = [];
  for (let q = 0; q < rects.length; q += 4) { const a = rects[q], b = rects[q + 1] * W, c = rects[q + 2], d = rects[q + 3] * W; used[b + a] = used[b + c] = used[d + a] = used[d + c] = 1; }
  for (let q = 0; q < rects.length; q += 4) {
    const a = rects[q], b = rects[q + 1], c = rects[q + 2], d = rects[q + 3]; ring.length = 0;
    for (let j = b; j < d; j++) if (used[j * W + a]) ring.push(id[j * W + a]); for (let i = a; i < c; i++) if (used[d * W + i]) ring.push(id[d * W + i]);
    for (let j = d; j > b; j--) if (used[j * W + c]) ring.push(id[j * W + c]); for (let i = c; i > a; i--) if (used[b * W + i]) ring.push(id[b * W + i]);
    const [r, s, t, u] = ring; if (ring.length === 4) { // the diagonal that comes closer to the true middle
      const m = (a + c) % 2 || (b + d) % 2 ? -1 : id[(b + d) / 2 * W + (a + c) / 2], alt = m < 0 ? (a + b) & 1 : Math.abs((y(s) + y(u)) / 2 - y(m)) < Math.abs((y(r) + y(t)) / 2 - y(m)); if (alt) ix.push(r, s, u, u, s, t); else ix.push(r, s, t, r, t, u); continue; }
    const m = middle(a, b, c, d); for (let k = 0; k < ring.length; k++) ix.push(m, ring[k], ring[(k + 1) % ring.length]);
  }
  return ix;
}
/** one piece of ground that changes its fineness with the distance. lists: the triangles of each stage, the finest first */
function piece(group, mat, P, N, A, lists, name) {
  const at = { position: new THREE.Float32BufferAttribute(P, 3), normal: new THREE.Float32BufferAttribute(N, 3), aT: new THREE.Float32BufferAttribute(A, 3) }, big = P.length / 3 > 65535;
  const levels = lists.map((ix) => { const g = new THREE.BufferGeometry(); for (const k in at) g.setAttribute(k, at[k]); g.setIndex(new THREE.BufferAttribute(big ? new Uint32Array(ix) : new Uint16Array(ix), 1)); return g; });
  levels[0].computeBoundingBox(); levels[0].computeBoundingSphere(); for (const g of levels) { g.boundingBox = levels[0].boundingBox; g.boundingSphere = levels[0].boundingSphere; }
  const m = new THREE.Mesh(levels[0], mat); m.castShadow = m.receiveShadow = true; m.name = name; m.userData.own = levels; m.userData.levels = levels; m.userData.now = 0; group.add(m); return m;
}
/** far away, neighbours are drawn as one mesh in a stage of their own: fewer jobs for the processor. key: tells which pieces belong together */
function joined(group, mat, list, key) {
  const by = new Map(), out = []; for (const m of list) { const k = key(m); (by.get(k) || by.set(k, []).get(k)).push(m); }
  for (const own of by.values()) {
    const P = [], N = [], A = [], ix = [], box = new THREE.Box3();
    for (const m of own) { const g = m.userData.levels.pop(), q = g.index.array, no = new Map(), at = ['position', 'normal', 'aT'].map((k) => g.attributes[k].array); box.union(g.boundingBox); for (const v of q) { let n = no.get(v); if (n === undefined) { no.set(v, n = P.length / 3); for (let i = v * 3; i < v * 3 + 3; i++) { P.push(at[0][i]); N.push(at[1][i]); A.push(at[2][i]); } } ix.push(n); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aT', new THREE.Float32BufferAttribute(A, 3)); g.setIndex(ix); g.boundingBox = box; g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.visible = false; m.name = own[0].name; m.userData.levels = [g]; m.userData.joins = own; for (const o of own) o.userData.in = m; group.add(m); out.push(m);
  }
  return out;
}
/** the stage for each piece. A long lens brings things closer */
export function byDistance(list, Q) {
  const far = FAR[Q], some = list.filter((m) => m.userData.joins), each = list.filter((m) => !m.userData.joins); return (c, cam) => {
    const z = cam?.isPerspectiveCamera ? Math.min(1, Math.tan(cam.fov * 0.00873) / 0.55) : 1;
    for (const m of some) { const on = m.geometry.boundingBox.distanceToPoint(c) * z > far[3] * (m.visible ? 0.94 : 1); if (on !== m.visible) { m.visible = on; for (const o of m.userData.joins) o.visible = !on; } }
    for (const m of each) { if (!m.visible) continue; const h = m.userData.now, d = m.geometry.boundingBox.distanceToPoint(c) * z; let l = 0; while (l < 3 && d > far[l] * (h > l ? 0.94 : 1)) l++; if (l !== h) { m.userData.now = l; m.geometry = m.userData.levels[l]; } }
  };
}

// ---------------------------------------------------------------- the hillside
/** pos, nor, at: position, normal and marks of every corner of the 3 m grid of trail T. N0: pieces a crag cell is cut into (0: none), twice as many close to the track */
export function hillTiles(T, group, mat, N0, Q, pos, nor, at) {
  const W = T.hw, H = T.hh, c = T.hc, C = T.crag, S = 32, sub = N0 ? N0 * 2 : 1, L = S * sub + 1, id = new Int32Array(L * L), used = new Uint8Array(L * L), list = [], far = FAR[Q], off = OFF[Q];
  const cut = (k) => (Math.min(T.dist[k], T.dist[k + 1], T.dist[k + W], T.dist[k + W + 1]) < 30 ? N0 * 2 : N0), e = N0 ? c / N0 * 0.4 : 1, how = new Uint8Array(S * S), dY = new Float32Array(S * S), dN = new Float32Array(S * S), fY = new Float32Array(S * S), fN = new Float32Array(S * S);
  for (let b0 = 0; b0 < H - 1; b0 += S) for (let a0 = 0; a0 < W - 1; a0 += S) {
    const P = [], N = [], A = [], nx = Math.min(S, W - 1 - a0), nz = Math.min(S, H - 1 - b0), Y = (v) => P[v * 3 + 1]; id.fill(-1); how.fill(0); dY.fill(0); dN.fill(0); fY.fill(0); fN.fill(0);
    // a corner anywhere in a cell: the smooth hill, and on steep faces the ledges and knobs the wheels touch as well
    const put = (li, lj, k, a, b) => {
      const q = lj * L + li; if (id[q] >= 0) return; id[q] = P.length / 3; const w0 = (1 - a) * (1 - b), w1 = a * (1 - b), w2 = (1 - a) * b, w3 = a * b, k0 = k * 3, k1 = k0 + 3, k2 = (k + W) * 3, k3 = k2 + 3, mix = (o, i) => w0 * o[k0 + i] + (w1 && w1 * o[k1 + i]) + (w2 && w2 * o[k2 + i]) + (w3 && w3 * o[k3 + i]);
      const x = pos[k0] + a * c, z = pos[k0 + 2] + b * c, y = mix(pos, 1); let gx = mix(nor, 0), ny = mix(nor, 1), gz = mix(nor, 2), h = 0, beat = 0; const cr = w0 * C[k] + (w1 && w1 * C[k + 1]) + (w2 && w2 * C[k + W]) + (w3 && w3 * C[k + W + 1]); gx /= ny; gz /= ny;
      // the light knows of the knobs only: the steps are drawn by the material, sharp at any distance. It needs their rhythm and how much of a crag this is
      if (cr > 0 && N0) { h = cr * T.ledge(x, z, y); gx -= cr * (T.knobs(x + e, z) - T.knobs(x - e, z)) / (2 * e); gz -= cr * (T.knobs(x, z + e) - T.knobs(x, z - e)) / (2 * e); beat = -cr * T.knobs(x, z) / T.layer; }
      if (cr > 0 || C[k - 1] || C[k + 1] || C[k - W] || C[k + W] || C[k - W - 1] || C[k - W + 1] || C[k + W - 1] || C[k + W + 1]) beat += T.rhythm(x, z);
      const l = Math.hypot(gx, 1, gz); P.push(x, y + h, z); N.push(gx / l, 1 / l, gz / l); A.push(beat, cr, mix(at, 2));
    };
    const all = []; let any = false; // the finest stage
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const k = (b0 + j) * W + a0 + i, q = j * S + i, li = i * sub, lj = j * sub; if (at[k * 3 + 2] < 0 && at[k * 3 + 5] < 0 && at[(k + W) * 3 + 2] < 0 && at[(k + W) * 3 + 5] < 0) continue; any = true; // under the track
      const crag = N0 && C[k] + C[k + 1] + C[k + W] + C[k + W + 1] > 0, n = how[q] = crag ? cut(k) : 1, st = sub / n;
      for (let v = 0; v <= n; v++) for (let u = 0; u <= n; u++) put(li + u * st, lj + v * st, u < n ? (v < n ? k : k + W) : v < n ? k + 1 : k + W + 1, u < n ? u / n : 0, v < n ? v / n : 0);
      if (n > N0 && crag) { // towards a coarser neighbour every second point lies on its edge
        const flat = (v, s) => { P[id[v] * 3 + 1] = (Y(id[v - s]) + Y(id[v + s])) / 2; }, o = lj * L + li; for (let u = 1; u < n; u += 2) { if (cut(k - W) < n) flat(o + u, 1); if (cut(k + W) < n) flat(o + sub * L + u, 1); if (cut(k - 1) < n) flat(o + u * L, L); if (cut(k + 1) < n) flat(o + u * L + sub, L); } }
      for (let v = 0; v < n; v++) for (let u = 0; u < n; u++) { const o = (lj + v * st) * L + li + u * st, r = id[o], s = id[o + st * L], t = id[o + st * L + st], w = id[o + st]; if ((crag ? u + v : a0 + i + b0 + j) & 1) all.push(r, s, w, w, s, t); else all.push(r, s, t, r, t, w); }
      if (crag) { // how much would be lost with fewer pieces
        const bend = (r, s, t, w, f, g, v) => { r *= 3; s *= 3; t *= 3; w *= 3; v *= 3; const a = (1 - f) * (1 - g), b = f * (1 - g), c = (1 - f) * g, d = f * g, m = (o, i) => Math.abs(a * o[r + i] + b * o[s + i] + c * o[t + i] + d * o[w + i] - o[v + i]); return [m(P, 1), m(N, 0) + m(N, 1) + m(N, 2)]; }, o = lj * L + li, r = id[o], s = id[o + sub], t = id[o + sub * L], w = id[o + sub * L + sub];
        for (let v = 0; v <= n; v++) for (let u = 0; u <= n; u++) { const m = id[o + v * st * L + u * st], E = bend(r, s, t, w, u / n, v / n, m); dY[q] = Math.max(dY[q], E[0]); dN[q] = Math.max(dN[q], E[1]); if (n > N0 && ((u | v) & 1)) { const u0 = Math.min(u & ~1, n - 2), v0 = Math.min(v & ~1, n - 2), p = o + v0 * L + u0, F = bend(id[p], id[p + 2], id[p + 2 * L], id[p + 2 * L + 2], (u - u0) / 2, (v - v0) / 2, m); fY[q] = Math.max(fY[q], F[0]); fN[q] = Math.max(fN[q], F[1]); } }
      }
    }
    if (!any) continue;
    const middle = (a, b, c, d) => { const m = (a + c) % 2 || (b + d) % 2 ? -1 : id[(b + d) / 2 * L + (a + c) / 2]; if (m >= 0) return m; const v = [id[b * L + a], id[b * L + c], id[d * L + a], id[d * L + c]], mean = (o, i) => v.reduce((s, k) => s + o[k * 3 + i], 0) / 4, x = mean(N, 0), y = mean(N, 1), z = mean(N, 2), l = Math.hypot(x, y, z); P.push(mean(P, 0), mean(P, 1), mean(P, 2)); N.push(x / l, y / l, z / l); A.push(mean(A, 0), mean(A, 1), mean(A, 2)); return P.length / 3 - 1; };
    const lists = [all], near = (v) => Math.min(3, Math.max(-3, A[v * 3 + 2]));
    for (let l = 0; l < 4; l++) {
      const tolY = far[l] * off * LESS[l], tolN = TURN[l], most = [N0 * 2, N0, N0, 1][l] || 1, rects = [];
      const plain = (i, j, n) => { // may one rectangle stand for these n x n cells?
        if (i + n > nx || j + n > nz) return false; const r = id[j * sub * L + i * sub], s = id[j * sub * L + (i + n) * sub], t = id[(j + n) * sub * L + i * sub], w = id[(j + n) * sub * L + (i + n) * sub]; if (r < 0 || s < 0 || t < 0 || w < 0) return false; const nr = near(r), ns = near(s), nt = near(t), nw = near(w);
        for (let v = 0; v <= n; v++) for (let u = 0; u <= n; u++) {
          const m = id[(j + v) * sub * L + (i + u) * sub]; if (m < 0) return false; const f = u / n, g = v / n, a = (1 - f) * (1 - g), b = f * (1 - g), c = (1 - f) * g, d = f * g; if (Math.abs(a * P[r * 3 + 1] + b * P[s * 3 + 1] + c * P[t * 3 + 1] + d * P[w * 3 + 1] - P[m * 3 + 1]) > tolY) return false;
          if (Math.abs(a * N[r * 3] + b * N[s * 3] + c * N[t * 3] + d * N[w * 3] - N[m * 3]) + Math.abs(a * N[r * 3 + 2] + b * N[s * 3 + 2] + c * N[t * 3 + 2] + d * N[w * 3 + 2] - N[m * 3 + 2]) > tolN || Math.abs(a * nr + b * ns + c * nt + d * nw - near(m)) > 0.25) return false;
          if (u < n && v < n) { const q = (j + v) * S + i + u; if (!how[q] || dY[q] > tolY || dN[q] > tolN) return false; }
        }
        return true; };
      const visit = (i, j, n) => {
        if (i >= nx || j >= nz) return; if (n > 1) { if (plain(i, j, n)) rects.push(i * sub, j * sub, (i + n) * sub, (j + n) * sub); else { n /= 2; visit(i, j, n); visit(i + n, j, n); visit(i, j + n, n); visit(i + n, j + n, n); } return; }
        const q = j * S + i; let k = how[q]; if (!k) return; if (k > 1) { if (most < k && (k > N0 || most === 1)) k = most; if (k > N0 && fY[q] < tolY && fN[q] < tolN) k = N0; if (dY[q] < tolY && dN[q] < tolN) k = 1; }
        const st = sub / k; for (let v = 0; v < k; v++) for (let u = 0; u < k; u++) rects.push(i * sub + u * st, j * sub + v * st, i * sub + (u + 1) * st, j * sub + (v + 1) * st);
      };
      visit(0, 0, S); used.fill(0); const X = nx * sub, Z = nz * sub; for (let i = 0; i <= X; i++) for (const j of [0, Z]) if (id[j * L + i] >= 0) used[j * L + i] = 1; for (let j = 0; j <= Z; j++) for (const i of [0, X]) if (id[j * L + i] >= 0) used[j * L + i] = 1;
      lists.push(cover(rects, L, id, used, middle, Y));
    }
    const m = piece(group, mat, P, N, A, lists, 'hill'); m.userData.at = [a0 / S, b0 / S]; list.push(m);
  }
  return [...list, ...joined(group, mat, list, (m) => m.userData.at.map((v) => v >> 1).join())];
}

// ---------------------------------------------------------------- the track: a band of W corners across and one row per entry of `rows`
/** pos, nor, at: position, normal and marks of every corner; rows: metre of each row; cross: place of each column across; flip: which way round its triangles go */
export function bandTiles(group, mat, Q, pos, nor, at, rows, cross, flip) {
  const W = cross.length, S = 128, list = [], far = FAR[Q], off = OFF[Q], id = Int32Array.from({ length: W * (S + 1) }, (_, i) => i), used = new Uint8Array(W * (S + 1));
  for (let o = 0; o < rows.length - 1; o += S) {
    const n = Math.min(S, rows.length - 1 - o), from = o * W * 3, to = from + (n + 1) * W * 3, P = Array.from(pos.subarray(from, to)), N = Array.from(nor.subarray(from, to)), A = Array.from(at.subarray(from, to)), all = [], turn = (l) => { if (!flip) for (let i = 0; i < l.length; i += 3) { const t = l[i + 1]; l[i + 1] = l[i + 2]; l[i + 2] = t; } return l; };
    for (let r = 0; r < n; r++) for (let c = 0; c < W - 1; c++) { const k = r * W + c; all.push(k, k + W, k + 1, k + 1, k + W, k + W + 1); }
    const middle = (a, b, c, d) => { const f = (a + c) >> 1, g = (b + d) >> 1; if (f > a && g > b) return g * W + f; const v = [b * W + a, b * W + c, d * W + a, d * W + c], mean = (q, i) => v.reduce((s, k) => s + q[k * 3 + i], 0) / 4, x = mean(N, 0), y = mean(N, 1), z = mean(N, 2), l = Math.hypot(x, y, z); P.push(mean(P, 0), mean(P, 1), mean(P, 2)); N.push(x / l, y / l, z / l); A.push(mean(A, 0), mean(A, 1), mean(A, 2)); return P.length / 3 - 1; };
    const lists = [turn(all)];
    for (let l = 0; l < 4; l++) {
      const tY = 1 / (far[l] * off * LESS[l]), tN = 1 / TURN[l], rects = [];
      // how far a point leaves the line or the surface between some corners, in shares of what is allowed
      const miss = (m, v, w) => { let e = 0, x = 0, y = 0, z = 0, a = 0, b = 0, c = 0, d = 0, f = 0; for (let i = 0; i < v.length; i++) { const k = v[i] * 3, g = w[i]; x += P[k] * g; y += P[k + 1] * g; z += P[k + 2] * g; a += N[k] * g; b += N[k + 1] * g; c += N[k + 2] * g; d += A[k] * g; f += A[k + 1] * g; } m *= 3; e = Math.hypot(x - P[m], y - P[m + 1], z - P[m + 2]) * tY; return Math.max(e, (Math.abs(a - N[m]) + Math.abs(b - N[m + 1]) + Math.abs(c - N[m + 2])) * tN, Math.abs(d - A[m]) * 5, A[m] > 0.05 ? Math.abs(f - A[m + 1]) * 12 : 0); };
      const v4 = [0, 0, 0, 0], w4 = [0, 0, 0, 0], v2 = [0, 0], w2 = [0, 0];
      const visit = (a, b, c, d) => {
        if (c - a > 1 || d - b > 1) {
          let e = 0, along = 0, across = 0; const R0 = rows[o + b], R1 = rows[o + d], C0 = cross[a], C1 = cross[c], sr = Math.max(1, (d - b) >> 4), sc = c - a > 12 ? 2 : 1; v4[0] = b * W + a; v4[1] = b * W + c; v4[2] = d * W + a; v4[3] = d * W + c;
          for (let r = b; r <= d; r += sr) { const g = (rows[o + r] - R0) / (R1 - R0); for (let i = a; i <= c; i += sc) { const f = (cross[i] - C0) / (C1 - C0), m = r * W + i; w4[0] = (1 - f) * (1 - g); w4[1] = f * (1 - g); w4[2] = (1 - f) * g; w4[3] = f * g; e = Math.max(e, miss(m, v4, w4)); v2[0] = b * W + i; v2[1] = d * W + i; w2[0] = 1 - g; w2[1] = g; along = Math.max(along, miss(m, v2, w2)); v2[0] = r * W + a; v2[1] = r * W + c; w2[0] = 1 - f; w2[1] = f; across = Math.max(across, miss(m, v2, w2)); } }
          if (e > 1 || d - b > 64) { if (d - b > 64 || (d - b > 1 && (along >= across || c - a < 2))) { const m = (b + d) >> 1; visit(a, b, c, m); visit(a, m, c, d); } else if (c - a > 1) { const m = (a + c) >> 1; visit(a, b, m, d); visit(m, b, c, d); } else rects.push(a, b, c, d); return; }
        }
        rects.push(a, b, c, d);
      };
      visit(0, 0, W - 1, n); used.fill(0); for (let i = 0; i < W; i++) used[i] = used[n * W + i] = 1; lists.push(turn(cover(rects, W, id, used, middle, (v) => P[v * 3 + 1])));
    }
    list.push(piece(group, mat, P, N, A, lists, 'track'));
  }
  return [...list, ...joined(group, mat, list, (m) => Math.floor(list.indexOf(m) / 3))];
}
