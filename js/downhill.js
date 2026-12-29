// The downhill tracks: plan, features and mountains around them. s = straight, c = turn (degrees, + is left, radius),
// everything else is a feature on its own straight. g = grade, w = width (drawn half as broad again, see trail.js), bank = height of the slopes beside it. How long a jump is follows from the pace he comes with (v, if it is not the usual one): see makeFeature()
import { fbm, smoothstep } from './noise.js';
import { mountains } from './land.js';


// ---- pieces for a long ride. Each of them ends in the direction in which it began
const row = (n, h, o = {}, kind = 'table') => Array.from({ length: n }, (_, i) => [kind, { h: Math.round((h + i * 0.15) * 100) / 100, ang: 35 + i, down: 26, pre: i ? 9 : 14, ...(i && { v: 16 }), ...o }]); // one jump after the other, each a little bigger
const drops = (n, h, o = {}) => Array.from({ length: n }, (_, i) => ['drop', { h, up: 10, deck: 4, pre: i ? 9 : 12, g: -0.13, ...o }]);
const snake = (a, r, n = 4, o = {}) => Array.from({ length: n }, (_, i) => ['c', a * (i % 2 ? -1 : 1) * (i === 0 || i === n - 1 ? 1 : 2), r, o]); // from one bank into the next
const shot = (len, o = {}) => [['s', len, { g: -0.23 }], ['gap', { h: 3.3, ang: 41, down: 31, pre: 12, post: 9, g: -0.16, big: 1, mega: 1, v: 17, dig: 2, w: 6.4, ...o }]]; // steep and straight, then the longest jump of the track
const WALL = { berm: 1.4 }, LANE = { berm: 0.75 };

/** seq: the track. more: [[before which piece of seq, pieces], ...] what was put in later to make it longer; see Trail.old() */
export const TRAILS = {
  dh_wald: {
    bank: 7, ground: 'forest', width: 4.6, steep: 1.1, rough: 7, macro: mountains({ tile: 'alp', k: 0.42, lift: 34, near: 60, wide: 800, open: 260, ox: 900, oz: 2600 }), grade: -0.1,
    more: [
      [2, [...row(2, 1.2), ['whale', { h: 1.6, len: 31 }]]],
      [28, [['c', 45, 17], ...row(3, 1.6, { g: -0.12 }), ['c', -110, 13], ['roots', { len: 16, amp: 0.08 }], ...drops(2, 1.6), ['c', 130, 13, WALL], ['whale', { h: 1.8, len: 32 }], ['gap', { h: 2, ang: 36, down: 27, pre: 9, g: -0.12 }], ['c', -65, 15], ...shot(30, { wood: 8 }), ...snake(60, 13.5), ['table', { h: 1.8, ang: 35, down: 26, pre: 12 }], ['roll', { n: 3 }], ['gap', { h: 2.2, ang: 36, down: 27, pre: 11, g: -0.13 }], ['s', 8]]],
    ],
    seq: [
      ['s', 24, { g: -0.05 }], ['roll', { n: 2, g: -0.11 }], ['c', 55, 17], ['table', { h: 1.1, ang: 30, down: 22 }], ['c', -110, 14], ['roots', { len: 16, amp: 0.07 }], ['c', 100, 13], ['s', 6],
      ['bridge', { len: 20, deep: 2.6, w: 2.6, pre: 6, post: 6 }], ['c', -45, 18, { w: 4.2 }], ['table', { h: 1.6, ang: 34, down: 24, g: -0.12, pre: 9 }], ['rocks', { len: 14, amp: 0.12 }], ['c', 80, 13], ['s', 10], ['c', -160, 12], ['drop', { h: 1.5, up: 8, deck: 4, pre: 8, g: -0.12 }], ['c', 150, 12], ['roll', { n: 3 }],
      ['c', -70, 15], ['gap', { h: 1.8, ang: 36, down: 26, pre: 10, g: -0.12 }], ['roots', { len: 14, amp: 0.08 }], ['c', -60, 14], ['table', { h: 1.4, ang: 33, down: 24, pre: 9 }], ['c', 130, 12.5], ['s', 8], ['c', -130, 12.5], ['whale', { h: 1.5, len: 30 }], ['c', 60, 16], ['bridge', { len: 16, deep: 2, w: 2.4, pre: 6, post: 7 }],
      ['drop', { h: 1.9, up: 9, deck: 4, pre: 10, w: 4.4, g: -0.13 }], ['c', 75, 14], ['rocks', { len: 16, amp: 0.13 }], ['c', -75, 14], ['gap', { h: 2.1, ang: 36, down: 27, pre: 14, g: -0.13, big: 1 }], ['s', 16, { g: -0.08 }], ['table', { h: 1.8, ang: 34, down: 25, w: 6, g: -0.1 }], ['s', 30, { g: -0.02, w: 7 }], ['s', 24, { g: 0.0, w: 8 }],
    ],
  },
  dh_alp: {
    bank: 10, ground: 'alpine', crag: 0.85, layer: 2.4, width: 4.8, rough: 9, macro: mountains({ tile: 'alp', k: 1.05, lift: 120, near: 40, wide: 760, open: 420, ox: 2300, oz: 1500 }), grade: -0.12, above: 260,
    more: [
      [2, [['gap', { h: 1.7, ang: 35, down: 26, pre: 9 }], ['whale', { h: 1.7, len: 32 }], ['table', { h: 1.8, ang: 35, down: 25, pre: 7 }]]],
      [31, [['c', -50, 18], ...row(2, 2, { g: -0.14 }, 'gap'), ['c', 115, 15, WALL], ['rocks', { len: 18, amp: 0.14 }], ...drops(2, 2, { g: -0.14 }), ['c', -130, 14], ['whale', { h: 2, len: 34 }], ['table', { h: 2, ang: 35, down: 26, pre: 9 }], ['c', 65, 17], ...shot(38, { h: 3.7 }), ...snake(-62, 15), ...row(3, 1.9, { g: -0.13 }), ['s', 10]]],
    ],
    seq: [
      ['s', 26, { g: -0.06 }], ['table', { h: 1.4, ang: 32, down: 24, g: -0.13 }], ['c', -60, 20], ['s', 10], ['c', 120, 16], ['rocks', { len: 18, amp: 0.13 }], ['c', -110, 16], ['gap', { h: 2, ang: 35, down: 26, pre: 14, g: -0.14 }], ['roll', { n: 3 }], ['c', 110, 15], ['s', 8], ['c', -140, 14],
      ['drop', { h: 2.0, up: 10, deck: 4, pre: 12, g: -0.14 }], ['s', 8], ['c', 150, 14], ['table', { h: 1.9, ang: 35, down: 25, pre: 13 }], ['c', -150, 14], ['whale', { h: 1.8, len: 33 }], ['c', 80, 18], ['gap', { h: 2.4, ang: 37, down: 28, pre: 18, g: -0.15, big: 1 }], ['rocks', { len: 20, amp: 0.15 }], ['c', 70, 16], ['s', 12], ['c', -140, 14],
      ['bridge', { len: 24, deep: 4.5, w: 2.8, pre: 8, post: 8, arch: 0.5 }], ['c', 70, 18, { w: 4.8 }], ['table', { h: 2, ang: 35, down: 26, pre: 16 }], ['table', { h: 2, ang: 35, down: 26, pre: 9, v: 16.1 }], ['c', -90, 15], ['s', 6], ['c', 90, 15], ['gap', { h: 2.6, ang: 37, down: 28, pre: 20, g: -0.15, big: 1 }], ['s', 14, { g: -0.09, w: 6 }], ['table', { h: 1.8, ang: 34, down: 25, w: 7, g: -0.1 }], ['s', 30, { g: -0.02, w: 8 }], ['s', 26, { g: 0 }],
    ],
  },
  dh_canyon: {
    bank: 3, ground: 'canyon', crag: 1, layer: 1.9, width: 4.6, rough: 5, grade: -0.12, above: 60, below: 3,
    macro: mountains({ tile: 'canyon', k: 0.95, lift: 16, near: 80, wide: 420, open: 120, ox: 1500, oz: 1000 }),
    // walls of rock along the track, in steps like real layers
    side: (T, x, z, d) => { const n = fbm(x * 0.017 + 9, z * 0.017, 3), h = smoothstep(9, 46, d + n * 16) * (15 + 13 * n), st = 4.2, q = h / st, f = q - Math.floor(q); return (Math.floor(q) + smoothstep(0.5, 0.95, f)) * st; },
    more: [
      [2, [...row(2, 1.6), ['roll', { n: 2 }]]],
      [29, [['c', -60, 18], ...shot(36, { h: 3.8 }), ['c', 125, 14, WALL], ...drops(3, 1.9, { g: -0.14 }), ['c', -135, 13], ['rocks', { len: 16, amp: 0.12 }], ['whale', { h: 2, len: 34 }], ['table', { h: 2, ang: 35, down: 26, pre: 9 }], ['c', 70, 16], ...row(2, 2.1, { g: -0.14 }, 'gap'), ...snake(60, 14), ['bridge', { len: 24, deep: 5, w: 2.8, pre: 8, post: 9, arch: 0.6 }], ...row(2, 1.9, { w: 4.6 }), ['s', 8]]],
    ],
    seq: [
      ['s', 24, { g: -0.06 }], ['drop', { h: 1.7, up: 9, deck: 4, g: -0.13, pre: 8 }], ['c', 70, 16], ['gap', { h: 2, ang: 36, down: 27, pre: 13 }], ['c', -140, 13], ['s', 8], ['c', 125, 13], ['table', { h: 1.9, ang: 35, down: 26, pre: 13 }], ['roll', { n: 3 }], ['c', -100, 14], ['drop', { h: 2.4, up: 11, deck: 4, pre: 12, g: -0.15 }], ['c', 45, 20], ['gap', { h: 2.6, ang: 38, down: 29, pre: 20, g: -0.15, big: 1 }],
      ['s', 10], ['c', 140, 13], ['rocks', { len: 16, amp: 0.12 }], ['c', -150, 13], ['bridge', { len: 28, deep: 6, w: 2.8, pre: 8, post: 8, arch: 0.6 }], ['c', 110, 14, { w: 4.8 }], ['whale', { h: 2, len: 34 }], ['c', -80, 15], ['table', { h: 2.1, ang: 36, down: 26, pre: 16 }], ['gap', { h: 2.3, ang: 36, down: 27, pre: 12, v: 15.9 }], ['c', -70, 14], ['s', 6], ['c', 150, 13], ['drop', { h: 2.2, up: 10, deck: 4, pre: 12 }], ['c', -100, 14], ['s', 5], ['c', 40, 20],
      ['gap', { h: 3, ang: 40, down: 30, pre: 24, g: -0.16, big: 1 }], ['s', 16, { g: -0.1, w: 6 }], ['table', { h: 1.8, ang: 34, down: 25, w: 7, g: -0.09 }], ['s', 30, { g: -0.02, w: 8 }], ['s', 24, { g: 0 }],
    ],
  },
  dh_kueste: {
    bank: 8, ground: 'coast', crag: 0.8, layer: 1.7, width: 4.6, rough: 5, grade: -0.09, above: 120, below: 5, sea: -3.2,
    macro: mountains({ tile: 'alp', k: 0.36, lift: 36, near: 110, wide: 780, open: 0, ox: 3100, oz: 700, down: 14 }),
    more: [
      [2, [['whale', { h: 1.6, len: 31 }], ...row(2, 1.4)]],
      [26, [['c', 55, 17], ...row(3, 1.7, { g: -0.11 }), ['c', -120, 14, WALL], ['whale', { h: 1.8, len: 32 }], ['whale', { h: 1.8, len: 32 }], ['c', 130, 14], ...drops(2, 1.8, { g: -0.12 }), ['c', -65, 16], ...snake(58, 15), ...shot(28, { h: 3.1, g: -0.14 }), ['roll', { n: 3 }], ['gap', { h: 2.1, ang: 36, down: 27, pre: 10, g: -0.12 }], ['s', 10]]],
    ],
    seq: [
      ['s', 24, { g: -0.05 }], ['roll', { n: 3, g: -0.1 }], ['c', -60, 18], ['table', { h: 1.5, ang: 33, down: 24 }], ['c', 120, 15], ['s', 8], ['c', -130, 14], ['whale', { h: 1.6, len: 31 }], ['c', 130, 14], ['table', { h: 1.8, ang: 34, down: 25, pre: 12 }], ['c', -60, 18], ['gap', { h: 2, ang: 35, down: 26, pre: 14, g: -0.12 }], ['c', -70, 15], ['roll', { n: 2 }], ['c', 150, 13],
      ['bridge', { len: 22, deep: 3.5, w: 2.8, pre: 8, post: 8 }], ['c', -80, 16, { w: 4.8 }], ['drop', { h: 1.9, up: 9, deck: 4, pre: 12, g: -0.12 }], ['c', -60, 15], ['s', 8], ['c', 60, 15], ['table', { h: 2, ang: 35, down: 26, pre: 16 }], ['table', { h: 1.8, ang: 34, down: 26, pre: 9, v: 15.9 }], ['c', 80, 15], ['s', 6], ['c', -80, 15], ['gap', { h: 2.4, ang: 36, down: 28, pre: 20, g: -0.13, big: 1 }], ['s', 20, { g: -0.06, w: 7 }], ['s', 34, { g: -0.015, w: 8 }],
    ],
  },
  // ---- lava, moss and hills in all colours
  dh_island: {
    bank: 6, ground: 'lava', crag: 0.7, layer: 2.2, width: 4.8, rough: 6, grade: -0.115, above: 200, below: 4,
    macro: mountains({ tile: 'alp', k: 0.62, lift: 46, near: 70, wide: 640, open: 700, ox: 700, oz: 3300, peak: { x: 330, z: 1580, h: 380, r: 700 } }),
    more: [
      [2, [...row(2, 1.5), ['whale', { h: 1.7, len: 32 }]]],
      [25, [['c', 60, 18], ...shot(34, { h: 3.6 }), ['c', -115, 15, WALL], ...row(3, 1.8, { g: -0.13 }), ['c', 120, 14], ['rocks', { len: 18, amp: 0.12 }], ...drops(2, 2), ['c', -65, 17], ...snake(-60, 15), ['whale', { h: 1.9, len: 33 }], ['gap', { h: 2.2, ang: 36, down: 27, pre: 10, g: -0.13 }], ['roll', { n: 2 }], ['s', 6]]],
    ],
    seq: [
      ['s', 26, { g: -0.06 }], ['roll', { n: 3, g: -0.12 }], ['c', 50, 22], ['table', { h: 1.6, ang: 33, down: 24, pre: 9 }], ['c', -115, 16], ['s', 8], ['c', 135, 14], ['gap', { h: 2, ang: 35, down: 26, pre: 14, g: -0.13 }], ['c', -60, 20], ['rocks', { len: 18, amp: 0.12 }], ['c', -75, 15], ['whale', { h: 1.8, len: 33 }], ['c', 140, 13.5],
      ['table', { h: 1.9, ang: 35, down: 25, pre: 12 }], ['table', { h: 1.9, ang: 35, down: 26, pre: 9, v: 16 }], ['c', -120, 14], ['bridge', { len: 26, deep: 4, w: 2.8, pre: 8, post: 8, arch: 0.5 }], ['c', 60, 18, { w: 4.8 }], ['drop', { h: 2.1, up: 10, deck: 4, pre: 12, g: -0.14 }], ['c', -70, 16], ['roll', { n: 2 }], ['c', 95, 15],
      ['gap', { h: 2.5, ang: 37, down: 28, pre: 20, g: -0.15, big: 1 }], ['s', 10], ['c', -60, 18], ['table', { h: 2, ang: 35, down: 26, pre: 14 }], ['s', 16, { g: -0.08, w: 6 }], ['table', { h: 1.8, ang: 34, down: 25, w: 7, g: -0.1 }], ['s', 30, { g: -0.02, w: 8 }], ['s', 24, { g: 0 }],
    ],
  },
  // ---- cherry trees and red gates below the volcano
  dh_fuji: {
    bank: 6, ground: 'sakura', width: 4.8, rough: 5, grade: -0.095, above: 90, below: 5,
    macro: mountains({ tile: 'alp', k: 0.2, lift: 12, near: 90, wide: 700, open: 900, ox: 900, oz: 2600, peak: { x: -150, z: 2650, h: 760, r: 2300 } }),
    more: [
      [2, [['whale', { h: 1.5, len: 31 }], ['table', { h: 1.5, ang: 33, down: 25, pre: 8 }]]],
      [27, [['c', -60, 17], ...row(3, 1.5, { g: -0.11 }), ['c', 120, 14, WALL], ['bridge', { len: 18, deep: 2.6, w: 2.8, pre: 7, post: 8, arch: 0.9 }], ['whale', { h: 1.7, len: 32, w: 4.8 }], ['c', -120, 14], ['gap', { h: 2, ang: 35, down: 26, pre: 13, g: -0.12 }], ...drops(2, 1.6, { g: -0.12 }), ['c', 60, 17], ...snake(-60, 15), ...shot(28, { h: 3, g: -0.14, wood: 8 }), ['roll', { n: 3 }], ['table', { h: 1.8, ang: 34, down: 26, pre: 9 }], ['s', 8]]],
    ],
    seq: [
      ['s', 26, { g: -0.05 }], ['table', { h: 1.2, ang: 31, down: 23, pre: 8, g: -0.11 }], ['c', -65, 18], ['roll', { n: 3 }], ['c', 120, 15], ['s', 6], ['c', -115, 14], ['s', 46, { g: -0.09 }], ['table', { h: 1.7, ang: 34, down: 25, pre: 6, g: -0.11 }], ['c', 85, 16], ['bridge', { len: 20, deep: 2.8, w: 2.8, pre: 7, post: 7, arch: 0.9 }], ['c', -60, 18, { w: 4.8 }],
      ['whale', { h: 1.6, len: 31 }], ['c', -80, 15], ['gap', { h: 1.9, ang: 35, down: 26, pre: 14, g: -0.12 }], ['c', 150, 13], ['table', { h: 1.8, ang: 34, down: 25, pre: 11 }], ['c', -140, 13], ['s', 10], ['drop', { h: 1.8, up: 9, deck: 4, pre: 10, g: -0.12 }], ['c', 70, 16], ['roll', { n: 3 }], ['c', 75, 15],
      ['table', { h: 1.8, ang: 34, down: 26, pre: 12 }], ['c', -90, 15], ['s', 6], ['c', 60, 17], ['gap', { h: 2.3, ang: 36, down: 28, pre: 18, g: -0.13, big: 1 }], ['s', 18, { g: -0.07, w: 6 }], ['table', { h: 1.7, ang: 34, down: 25, w: 7, g: -0.09 }], ['s', 30, { g: -0.02, w: 8 }], ['s', 24, { g: 0 }],
    ],
  },
  // ---- down through a village on bare earth, between houses of painted brick
  dh_chile: {
    ground: 'barrio', width: 4.6, shoulder: 3, rough: 3, grade: -0.12, above: 70, below: 4, sea: -3.2,
    macro: mountains({ tile: 'alp', k: 0.24, lift: 26, near: 120, wide: 800, open: 0, ox: 2100, oz: 3300, down: 14 }),
    more: [
      [2, [['table', { h: 1.5, ang: 33, down: 25, pre: 11, g: -0.12 }], ['drop', { wood: 0, h: 1.7, up: 9, deck: 4, pre: 9, g: -0.12 }]]],
      [25, [['c', 82, 14, LANE], ['whale', { h: 1.4, len: 26, g: -0.19, pre: 5 }], ...row(2, 1.7, { g: -0.12 }), ['c', -88, 14, LANE], ...drops(2, 1.8, { wood: 0, g: -0.12 }), ['c', 90, 14, LANE], ['whale', { h: 1.6, len: 36, g: -0.2, pre: 5 }], ['roll', { n: 2, g: -0.12 }], ['c', -84, 14, LANE], ...shot(24, { h: 3, w: 5.6, g: -0.14 }), ['c', 75, 15, { ...LANE, w: 4.6 }], ['whale', { h: 1.4, len: 28, g: -0.2, pre: 5 }], ['gap', { h: 2.1, ang: 35, down: 27, pre: 13, g: -0.13 }], ['c', -75, 15, LANE], ['table', { h: 1.9, ang: 34, down: 26, pre: 12, g: -0.12 }], ['s', 8]]],
    ],
    seq: [
      ['s', 24, { g: -0.05 }], ['slope', { len: 22, g: -0.16, pre: 2 }], ['c', 85, 14, { berm: 0.75 }], ['s', 8, { g: -0.12 }], ['table', { h: 1.4, ang: 32, down: 24, pre: 9 }], ['c', -88, 13, { berm: 0.75 }], ['whale', { h: 1.5, len: 32, g: -0.2, pre: 5 }], ['drop', { wood: 0, h: 1.7, up: 9, deck: 4, pre: 9, g: -0.12 }], ['c', -90, 14, { berm: 0.75 }], ['s', 10], ['c', 86, 13, { berm: 0.75 }],
      ['gap', { h: 1.9, ang: 35, down: 26, pre: 15, g: -0.13 }], ['s', 6], ['c', 95, 13, { berm: 0.75 }], ['slope', { len: 26, g: -0.19, pre: 4 }], ['c', -100, 13, { berm: 0.75 }], ['roll', { n: 2 }], ['table', { h: 1.8, ang: 34, down: 25, pre: 8 }], ['c', -75, 14, { berm: 0.75 }], ['whale', { h: 1.6, len: 38, g: -0.2, pre: 5 }], ['c', 80, 14, { berm: 0.75 }],
      ['drop', { wood: 0, h: 2, up: 10, deck: 4, pre: 12, g: -0.13 }], ['c', 70, 15, { berm: 0.75 }], ['s', 8], ['c', -72, 14, { berm: 0.75 }], ['whale', { h: 1.5, len: 30, g: -0.2, pre: 5 }], ['gap', { h: 2.4, ang: 36, down: 28, pre: 20, g: -0.13, big: 1 }], ['s', 18, { g: -0.07, w: 6 }], ['table', { h: 1.7, ang: 34, down: 25, w: 7, g: -0.09 }], ['s', 34, { g: -0.015, w: 8 }], ['s', 20, { g: 0 }],
    ],
  },
  // ---- high up in the snow
  dh_nepal: {
    bank: 9, ground: 'snow', crag: 0.9, layer: 2.6, width: 4.8, rough: 8, grade: -0.125, above: 260, below: 10,
    gorge: { no: 0, deep: 24, long: 75 }, macro: mountains({ tile: 'alp', k: 2.1, lift: 90, near: 70, wide: 900, open: 300, ox: 2300, oz: 1500 }),
    more: [
      [2, [...row(2, 1.6), ['whale', { h: 1.7, len: 32 }]]],
      [23, [['c', 65, 17], ...row(2, 2, { g: -0.14 }, 'gap'), ['c', -125, 14, WALL], ['rocks', { len: 16, amp: 0.13 }], ...drops(3, 2, { g: -0.14 }), ['c', 120, 15], ['whale', { h: 2, len: 34 }], ['table', { h: 2.1, ang: 36, down: 26, pre: 9 }], ['c', -60, 17], ...shot(38, { h: 3.8 }), ...snake(62, 15), ...row(3, 1.8, { g: -0.13 }), ['s', 8]]],
    ],
    seq: [
      ['s', 26, { g: -0.06 }], ['drop', { h: 1.7, up: 9, deck: 4, pre: 8, g: -0.13 }], ['c', 60, 18], ['rocks', { len: 16, amp: 0.12 }], ['c', -120, 15], ['gap', { h: 2, ang: 35, down: 27, pre: 14, g: -0.14 }], ['c', 95, 15], ['s', 8], ['c', -90, 15], ['bridge', { len: 40, deep: 9, w: 2.8, pre: 9, post: 9, arch: -0.7 }], ['c', 110, 15, { w: 4.8 }],
      ['table', { h: 1.9, ang: 35, down: 26, pre: 13 }], ['roll', { n: 3 }], ['c', -150, 13], ['whale', { h: 1.9, len: 34 }], ['c', 80, 17], ['drop', { h: 2.4, up: 11, deck: 4, pre: 13, g: -0.15 }], ['c', 70, 16], ['s', 10], ['c', -130, 14], ['rocks', { len: 18, amp: 0.13 }], ['table', { h: 2.1, ang: 36, down: 26, pre: 14 }], ['c', 55, 18],
      ['gap', { h: 2.8, ang: 38, down: 29, pre: 22, g: -0.155, big: 1 }], ['s', 16, { g: -0.09, w: 6 }], ['table', { h: 1.8, ang: 34, down: 25, w: 7, g: -0.1 }], ['s', 30, { g: -0.02, w: 8 }], ['s', 24, { g: 0 }],
    ],
  },
  // ---- from a ridge above the fjord down to a fishing village, over the water on a long pier
  dh_fjord: {
    bank: 8, ground: 'fjord', crag: 0.95, layer: 2.1, width: 4.8, rough: 6, grade: -0.115, above: 170, below: 3, sea: -3.2, seaIn: 260,
    gorge: { no: 0, deep: 9, long: 96 }, macro: mountains({ tile: 'alp', k: 1.05, lift: 70, near: 70, wide: 620, open: 0, ox: 1700, oz: 2900, down: 16, shore: [14, 46, 7] }),
    more: [
      [2, [['whale', { h: 1.7, len: 32 }], ...row(2, 1.6)]],
      [21, [['c', 75, 16], ...row(3, 1.8, { g: -0.13 }), ['c', -120, 15, WALL], ['whale', { h: 1.9, len: 33 }], ['gap', { h: 2.2, ang: 36, down: 27, pre: 9, g: -0.14 }], ['c', 110, 15], ['rocks', { len: 18, amp: 0.12 }], ...drops(2, 2.1, { g: -0.14 }), ['c', -65, 17], ...shot(36, { h: 3.6 }), ...snake(60, 15), ...row(2, 1.9), ['s', 8]]],
    ],
    seq: [
      ['s', 26, { g: -0.06 }], ['table', { h: 1.5, ang: 33, down: 24, pre: 8, g: -0.13 }], ['c', 55, 20], ['rocks', { len: 18, amp: 0.12 }], ['c', -120, 15], ['drop', { h: 2, up: 10, deck: 4, pre: 11, g: -0.14 }], ['c', 100, 15], ['whale', { h: 1.9, len: 34 }], ['c', -95, 15],
      ['gap', { h: 2.2, ang: 36, down: 27, pre: 16, g: -0.14 }], ['s', 8], ['c', 130, 13.5], ['roll', { n: 3 }], ['c', -80, 16], ['table', { h: 2, ang: 35, down: 26, pre: 14 }], ['table', { h: 2, ang: 35, down: 26, pre: 9, v: 16.1 }], ['c', -85, 15], ['s', 6], ['c', 125, 14],
      ['drop', { h: 2.3, up: 11, deck: 4, pre: 13, g: -0.145 }], ['c', -60, 17], ['gap', { h: 2.6, ang: 37, down: 28, pre: 21, g: -0.15, big: 1 }], ['c', 85, 17], ['s', 6, { g: -0.06 }],
      ['bridge', { len: 46, deep: 6, w: 3.6, pre: 12, post: 8, arch: 0.35, g: -0.02 }], ['table', { h: 1.5, ang: 33, down: 24, w: 6.5, pre: 6, g: -0.03 }], ['s', 30, { g: -0.012, w: 7.5 }], ['s', 22, { g: 0 }],
    ],
  },
  // ---- red earth, ferns and palms, over a river on ropes, down to the beach
  dh_kauai: {
    bank: 13, ground: 'jungle', width: 4.8, rough: 6, grade: -0.105, above: 140, below: 3, sea: -3.2,
    gorge: { no: 0, deep: 19, long: 92 }, macro: mountains({ tile: 'alp', k: 1.0, lift: 60, near: 80, wide: 640, open: 0, ox: 3300, oz: 1500, down: 16, shore: [10, 40, 6] }),
    more: [
      [2, [['table', { h: 1.5, ang: 33, down: 25, pre: 9 }], ['whale', { h: 1.7, len: 32 }]]],
      [17, [['c', -80, 16], ...row(3, 1.7, { g: -0.12 }), ['c', 115, 14, WALL], ['roots', { len: 16, amp: 0.08 }], ...drops(2, 1.8, { g: -0.125 }), ['c', -110, 14.5], ['whale', { h: 1.8, len: 33 }], ['gap', { h: 2.1, ang: 36, down: 27, pre: 9, g: -0.13 }], ['c', 75, 16], ...snake(-60, 14.5), ...shot(28, { h: 3.2, g: -0.14 }), ['roll', { n: 3 }], ['table', { h: 1.9, ang: 35, down: 26, pre: 9 }], ['s', 6]]],
    ],
    seq: [
      ['s', 26, { g: -0.05 }], ['roll', { n: 3, g: -0.11 }], ['c', -70, 17], ['table', { h: 1.6, ang: 33, down: 24, pre: 10 }], ['c', 125, 14], ['roots', { len: 18, amp: 0.08 }], ['c', -110, 14], ['gap', { h: 2, ang: 35, down: 26, pre: 14, g: -0.13 }], ['s', 8], ['c', 65, 16],
      ['bridge', { len: 40, deep: 8, w: 2.8, pre: 9, post: 9, arch: -0.6 }], ['c', 80, 15, { w: 4.8 }], ['whale', { h: 1.8, len: 33 }], ['c', -140, 13.5], ['table', { h: 1.9, ang: 35, down: 25, pre: 12 }], ['table', { h: 1.9, ang: 35, down: 26, pre: 9, v: 16 }], ['c', 75, 15],
      ['drop', { h: 2, up: 10, deck: 4, pre: 12, g: -0.13 }], ['roots', { len: 14, amp: 0.08 }], ['c', -70, 16], ['roll', { n: 2 }], ['c', 105, 14.5], ['gap', { h: 2.4, ang: 36, down: 28, pre: 20, g: -0.135, big: 1 }], ['c', -110, 16], ['s', 12, { g: -0.06, w: 6 }],
      ['table', { h: 1.7, ang: 34, down: 25, w: 7, g: -0.07 }], ['s', 34, { g: -0.012, w: 9 }], ['s', 24, { g: 0 }],
    ],
  },
  // ---- through the lanes of a town of clay, from roof to roof, out to the palms by the river
  dh_maroc: {
    dunes: 1, ground: 'clay', width: 4.6, shoulder: 3, rough: 3, grade: -0.12, above: 60, below: 5, crag: 0.6, layer: 1.8,
    gorge: { no: 0, deep: 5, long: 130 }, macro: mountains({ tile: 'alp', k: 0.62, lift: 22, near: 130, wide: 900, open: 420, ox: 2600, oz: 500 }),
    more: [
      [2, [['drop', { h: 1.7, up: 9, deck: 4, pre: 10, g: -0.12 }], ['table', { h: 1.6, ang: 33, down: 25, wood: 6, pre: 9 }]]],
      [25, [['c', -80, 15, LANE], ['whale', { h: 1.4, len: 28, g: -0.19, pre: 5 }], ...row(2, 1.8, { g: -0.125 }, 'gap'), ['c', 85, 15, LANE], ...row(2, 1.7, { g: -0.12 }), ['c', -90, 14, LANE], ['whale', { h: 1.6, len: 34, g: -0.2, pre: 5 }], ...drops(2, 1.9, { wood: 0 }), ['c', 85, 15, LANE], ...shot(24, { h: 3, w: 5.6, g: -0.14 }), ['c', -70, 15, { ...LANE, w: 4.6 }], ['slope', { len: 26, g: -0.19, pre: 4 }], ['table', { h: 1.9, ang: 34, down: 26, pre: 12, g: -0.12 }], ['c', 70, 16, LANE], ['roll', { n: 2 }], ['s', 8]]],
    ],
    seq: [
      ['s', 26, { g: -0.05 }], ['table', { h: 1.4, ang: 32, down: 24, pre: 9, g: -0.12 }], ['c', -75, 16, { berm: 0.8 }], ['slope', { len: 26, g: -0.18, pre: 4 }], ['c', 90, 14, { berm: 0.75 }], ['drop', { h: 1.8, up: 9, deck: 4, pre: 10, g: -0.12 }], ['c', 85, 14, { berm: 0.75 }], ['s', 8],
      ['c', -95, 13, { berm: 0.75 }], ['gap', { h: 1.9, ang: 35, down: 26, wood: 6, pre: 14, g: -0.13 }], ['s', 6], ['c', -80, 14, { berm: 0.75 }], ['whale', { h: 1.6, len: 34, g: -0.2, pre: 5 }], ['roll', { n: 2 }], ['c', 95, 13, { berm: 0.75 }], ['table', { h: 1.9, ang: 34, down: 25, wood: 6, pre: 12 }],
      ['table', { h: 1.9, ang: 34, down: 26, wood: 6, pre: 9, v: 15.9 }], ['c', 80, 14, { berm: 0.75 }], ['s', 8], ['c', -90, 14, { berm: 0.75 }], ['whale', { h: 1.4, len: 28, g: -0.19, pre: 4 }], ['drop', { h: 2.1, up: 10, deck: 4, pre: 12, g: -0.13 }], ['c', -70, 15, { berm: 0.75 }], ['s', 6], ['c', 85, 15, { berm: 0.8 }],
      ['gap', { h: 2.4, ang: 36, down: 28, pre: 21, g: -0.13, big: 1 }], ['c', -45, 20], ['bridge', { len: 26, deep: 3, w: 3.4, pre: 8, post: 8, arch: 0.6, g: -0.04 }], ['s', 10, { g: -0.04, w: 6 }], ['table', { h: 1.7, ang: 34, down: 25, w: 7, g: -0.06 }], ['s', 30, { g: -0.015, w: 8 }], ['s', 22, { g: 0 }],
    ],
  },
};
