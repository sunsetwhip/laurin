// What each park is made of. Colours are given as hex and used as linear light.
import { lin } from './surf.js';
const S = (h, k = 1) => lin(h).map((v) => v * k), WHITE = S(0xe9e8e2);
export const LOOKS = {
  get bau() { return this.park; }, get bau2() { return this.park; }, // the park one builds oneself looks like the one on the quay
  // plywood sheets in slate frames on grey concrete, under tall trees
  wald: { ramp: { type: 'ply', tone: [0.66, 0.565, 0.475], frame: S(0x434d61), deck: S(0x414a5c), side: S(0x343b4a), acc: [S(0x2257c4), S(0x15181e), S(0x2257c4), S(0x15181e), S(0xc2452b)], fw: 0.24, gloss: 0.5 },
    floor: { tone: 0xa9b0c4, slab: { a: 3, b: 3, vary: 0.08, mot: 0.2 } }, gi: [0.27, 0.28, 0.32], top: [0.25, 0.155, 0.08],
    marks: { ramp: [0xf1f0ea, 0xf1f0ea, 0x15181e], deck: [0xe9e8e2, 0xe9e8e2, 0x6f9be0], floor: [0x2257c4, 0xf4f3ee, 0x23262d], floorN: 7 }, deco: { towers: 15, railing: true } },
  // contest course on the quay: dark composite with white lines, pale tiles, coral and teal accents
  park: { ramp: { type: 'comp', tone: S(0x4a5466), frame: S(0x3c4554), deck: S(0x3d4453), side: S(0x2c313b), acc: [S(0x15171c), S(0xe0603f), S(0x15171c), S(0x128a8c), S(0xe9a32c)], fw: 0.2, sheet: [1.22, 2.44], gloss: 0.5, edge: 0.065, line: WHITE, lip: S(0x8d9096) },
    floor: { tone: 0xc9ccd4, slab: { a: 3, b: 3, vary: 0.07, mot: 0.17 } }, gi: [0.36, 0.36, 0.36], top: [0.07, 0.085, 0.115],
    marks: { ramp: [0xe9e8e2, 0xe9e8e2, 0xe9a32c, 0x2fb4b0], deck: [0xe9e8e2, 0xe0603f], floor: [0x128a8c, 0xe0603f, 0x23262d], floorN: 6 } },
  // glasshouse: teal paint, pale concrete, black boards
  kuppel: { ramp: { type: 'comp', tone: S(0x3a9a98), frame: S(0xb9b8b0), deck: S(0xb4b2aa), side: S(0x3b4043), acc: [S(0x14171a), S(0xf0b428), S(0x14171a), S(0xe8f0ee), S(0x1b6f72)], fw: 0.2, sheet: [1.22, 2.44], gloss: 0.42, lip: S(0x9a9a94) },
    floor: { tone: 0xcfd1d2, slab: { a: 2.4, b: 2.4, vary: 0.05 } }, bowl: { a: S(0x63c4ba), b: S(0x17707a) }, gi: [0.4, 0.4, 0.37], top: [0.05, 0.3, 0.3],
    marks: { ramp: [0xf3f2ec, 0xf3f2ec, 0x14171a, 0xf0b428], deck: [0x14171a, 0x1b6f72], floor: [0x1b6f72, 0x23262d], floorN: 6 } },
  // beach pools: pale blue going deep, warm slabs
  bowls: { ramp: { type: 'conc', tone: S(0xdcc8b0, 0.92), frame: S(0xc4beb2), deck: S(0xb8b1a4), side: S(0xa89c8a), acc: [S(0x1b4f9a), S(0xe66a45), S(0x1b4f9a), S(0xf0b045), S(0x1c8c92)], fw: 0.16, sheet: [2.6, 4], gloss: 0.72, edge: 0.05, line: S(0xf3efe4), lip: S(0xbdb6aa), sideGloss: 0.8 },
    floor: { tone: 0xdcd6cc, slab: { a: 3, b: 3, vary: 0.05 } }, bowl: { a: S(0x8fc6ea), b: S(0x1f5fae) }, gi: [0.5, 0.44, 0.35], top: [0.5, 0.42, 0.33],
    marks: { ramp: [0x1b4f9a, 0xe66a45, 0x23262d], deck: [0x1b4f9a, 0x1c8c92], floor: [0x1b4f9a, 0xe66a45, 0x1c8c92], floorN: 5 } },
  // indoor hall: pale birch and black steel on a floor painted slate grey
  halle: { ramp: { type: 'ply', tone: [1.12, 1.06, 0.98], frame: S(0x23262b), deck: S(0x6a4a30), side: S(0x2b2f36), acc: [S(0xf0b428), S(0x15171c), S(0xf0b428), S(0xc23a2a), S(0x15171c)], fw: 0.2, gloss: 0.36, line: S(0xf4f2ea) },
    floor: { tone: 0x8792a3, slab: { a: 2.44, b: 1.22, vary: 0.07, mot: 0.12, stagger: 1, sheet: 1 }, gloss: 0.62 }, gi: [0.26, 0.24, 0.22], top: [0.46, 0.35, 0.22],
    marks: { ramp: [0x17191d, 0x17191d, 0xf3f2ec, 0xc23a2a], deck: [0xf3f2ec, 0xf0b428], floor: [0xf3f2ec, 0xf0b428], floorN: 5 } },
  // hangar: brown composite in red steel, polished floor
  big: { ramp: { type: 'comp', tone: S(0x8a6646), frame: S(0x8a3426), deck: S(0x4b4e54), side: S(0x3b3f46), acc: [S(0x15171c), S(0xf0b428), S(0xb23a26), S(0x15171c), S(0xf0b428)], fw: 0.22, sheet: [1.22, 2.44], gloss: 0.34, line: S(0xf0eee6), lip: S(0x8d9096) },
    floor: { tone: 0xbfc2c4, slab: { a: 6, b: 6, vary: 0.04 }, gloss: 0.5 }, gi: [0.38, 0.38, 0.38], top: [0.24, 0.13, 0.065],
    marks: { ramp: [0xf3f2ec, 0xf3f2ec, 0xf0b428], deck: [0xf3f2ec, 0xf0b428], floor: [0x23262d, 0xb23a26, 0xf0b428], floorN: 6 } },
  // the giant line on the quay: birch ply on black steel, orange and teal boards
  mega: { ramp: { type: 'ply', tone: [0.8, 0.71, 0.6], frame: S(0x23272e), deck: S(0x2d323b), side: S(0x272c35), acc: [S(0xe0603f), S(0x15171c), S(0xf0b428), S(0x128a8c), S(0x15171c)], fw: 0.24, gloss: 0.46, line: S(0xf4f2ea), lip: S(0x8d9096) },
    floor: { tone: 0xc9ccd4, slab: { a: 3, b: 3, vary: 0.07, mot: 0.17 } }, gi: [0.36, 0.36, 0.35], top: [0.28, 0.2, 0.13],
    marks: { ramp: [0x17191d, 0x17191d, 0xe0603f, 0x128a8c], deck: [0xf3f2ec, 0xf0b428], floor: [0x128a8c, 0xe0603f, 0x23262d], floorN: 6 } },
  // downtown: granite and cast concrete, a few plywood kickers
  city: { ramp: { type: 'conc', tone: S(0xd0cdc6, 0.92), frame: S(0xaeaba3), deck: S(0xa09e99), side: S(0x8a8883), acc: [S(0x15171c), S(0xe0603f), S(0x15171c), S(0x2257c4), S(0xf0b428)], fw: 0.14, sheet: [2.4, 3.2], gloss: 0.7, lip: S(0xb2b0aa), sideGloss: 0.75 },
    kick: { type: 'ply', tone: [0.92, 0.82, 0.7], frame: S(0x2a2e36), deck: S(0x30343c), side: S(0x24272d), acc: [S(0xe0603f)], fw: 0.16, gloss: 0.44 },
    floor: { tone: 0xbfc1c5, slab: { a: 2.4, b: 1.2, vary: 0.08, stagger: 1 } }, gi: [0.33, 0.33, 0.33], top: [0.36, 0.35, 0.33],
    marks: { ramp: [0x23262d, 0xe0603f, 0xf3f2ec], deck: [0x23262d], floor: [0xf3f2ec, 0xf0b428], floorN: 3 } },
  // Paris: pale limestone with navy and red, plywood for the big line
  paris: { ramp: { type: 'conc', tone: S(0xe0d6c2, 0.94), frame: S(0xc9bda6), deck: S(0xbfb39c), side: S(0xb3a78f), acc: [S(0x1f3f80), S(0xb8382c), S(0x1f3f80), S(0xc79a35), S(0x23262d)], fw: 0.15, sheet: [2.4, 3.2], gloss: 0.68, line: S(0xf4f0e6), lip: S(0xb6ac98), sideGloss: 0.75 },
    kick: { type: 'ply', tone: [0.9, 0.8, 0.67], frame: S(0x1f3f80), deck: S(0x2b3a58), side: S(0x26304a), acc: [S(0xb8382c), S(0x1f3f80), S(0xe9e6dc)], fw: 0.22, gloss: 0.44, line: S(0xf4f2ea) },
    floor: { tone: [1.12, 1.05, 0.92], slab: { a: 3, b: 3, vary: 0.07, mot: 0.08 } }, bowl: { a: S(0xbfd6d6), b: S(0x5f97a6) }, gi: [0.44, 0.4, 0.32], top: [0.5, 0.45, 0.36],
    marks: { ramp: [0x1f3f80, 0xb8382c, 0x23262d], deck: [0x1f3f80, 0xf4f2ea], floor: [0x1f3f80, 0xb8382c, 0x23262d], floorN: 6 } },
  // Giza: sandstone with Egyptian blue, red and gold
  gizeh: { ramp: { type: 'conc', tone: S(0xe3c18c, 0.95), frame: S(0xc79e63), deck: S(0xc6a26c), side: S(0xb08a57), acc: [S(0x2c6f8f), S(0xb8412c), S(0xd29a35), S(0x2c6f8f), S(0x3a2a1e)], fw: 0.16, sheet: [1.6, 2.4], gloss: 0.8, line: S(0xf6e6c0), lip: S(0xc09a62), sideGloss: 0.85 },
    kick: { type: 'ply', tone: [0.92, 0.79, 0.6], frame: S(0x2c6f8f), deck: S(0x33505c), side: S(0x2c434d), acc: [S(0xb8412c), S(0xd29a35), S(0x2c6f8f)], fw: 0.22, gloss: 0.46, line: S(0xf6e6c0) },
    floor: { tone: [1.3, 1.02, 0.66], slab: { a: 2.4, b: 1.6, vary: 0.1, mot: 0.1, stagger: 0.5 } }, bowl: { a: S(0xe6c48c), b: S(0x2f7f96) }, gi: [0.5, 0.38, 0.22], top: [0.52, 0.4, 0.24],
    marks: { ramp: [0x2c6f8f, 0xb8412c, 0x3a2a1e], deck: [0x2c6f8f, 0xf6e6c0], floor: [0x2c6f8f, 0xb8412c, 0x3a2a1e], floorN: 5 } },
  // Santorini: whitewash and blue
  santorin: { dome: 0x2f78c8, ramp: { type: 'conc', tone: S(0xf0ece2, 0.95), frame: S(0xdad5c8), deck: S(0xd6d1c4), side: S(0xcfc9ba), acc: [S(0x1f5fae), S(0x1f5fae), S(0xe06a8c), S(0x1f5fae), S(0x2a9fb0)], fw: 0.15, sheet: [2.4, 3.2], gloss: 0.72, line: S(0x1f5fae), lip: S(0xb9b4a8), sideGloss: 0.8 },
    kick: { type: 'ply', tone: [0.9, 0.82, 0.7], frame: S(0x1f5fae), deck: S(0x24507e), side: S(0x1f4368), acc: [S(0xf1eee6), S(0x1f5fae), S(0xe06a8c)], fw: 0.22, gloss: 0.44, line: S(0xf4f2ea) },
    floor: { tone: [1.14, 1.12, 1.06], slab: { a: 1.6, b: 1.6, vary: 0.1, mot: 0.06, stagger: 0.5 } }, bowl: { a: S(0x9fd0e2), b: S(0x1f6fb4) }, gi: [0.56, 0.53, 0.47], top: [0.58, 0.56, 0.52],
    marks: { ramp: [0x1f5fae, 0x1f5fae, 0xe06a8c], deck: [0x1f5fae, 0xf4f2ea], floor: [0x1f5fae, 0x2a9fb0, 0xe06a8c], floorN: 5 } },
  // the Great Wall: grey bricks, red wood and gold
  mauer: { ramp: { type: 'conc', tone: S(0xd6c8ab, 0.95), frame: S(0x8c7a5e), deck: S(0xbfae90), side: S(0x94836a), acc: [S(0xb3261c), S(0xe0a83a), S(0x2f6a5a), S(0xb3261c), S(0x2b2320)], fw: 0.16, sheet: [1.2, 0.6], gloss: 0.82, line: S(0xf4e8cc), lip: S(0x9c8a6c), sideGloss: 0.88 },
    kick: { type: 'ply', tone: [0.98, 0.72, 0.56], frame: S(0xb3261c), deck: S(0x4a2018), side: S(0x3c1a14), acc: [S(0xe0a83a), S(0xf1e6cc), S(0x2f6a5a)], fw: 0.22, gloss: 0.46, line: S(0xf4e8cc) },
    floor: { tone: [1.12, 0.98, 0.76], slab: { a: 1.2, b: 0.6, vary: 0.16, mot: 0.14, stagger: 0.5 } }, bowl: { a: S(0xd9c8a4), b: S(0xa8321f) }, gi: [0.42, 0.36, 0.26], top: [0.44, 0.38, 0.28],
    marks: { ramp: [0xb3261c, 0xd99a2c, 0x2b2320], deck: [0xb3261c, 0xf4e8cc], floor: [0xb3261c, 0xc98f2c, 0x2b2320], floorN: 5 } },
  // Greenland: everything of ice, lines that glow
  eis: { ramp: { type: 'conc', tone: S(0xb9dfee, 0.95), frame: S(0x3f9fc4), deck: S(0xdcecf4), side: S(0x5fb0d0), acc: [S(0x18c9b0), S(0x2f7de0), S(0xe8f6fb), S(0x7a4de0), S(0x0f2c40)], fw: 0.16, sheet: [3, 2.2], gloss: 0.34, line: S(0xf4fcff), lip: S(0x8fd0e6), sideGloss: 0.3 },
    kick: { type: 'comp', tone: S(0x8ccbe4), frame: S(0x18c9b0), deck: S(0x17465c), side: S(0x123648), acc: [S(0x18c9b0), S(0xe8f6fb), S(0x7a4de0)], fw: 0.22, gloss: 0.4, line: S(0xf4fcff) },
    floor: { tone: [1.42, 1.66, 1.92], slab: { a: 5, b: 4, vary: 0.05, mot: 0.07, stagger: 0.4 }, gloss: 0.42 }, bowl: { a: S(0xc6e8f4), b: S(0x1f7fae) }, dome: S(0xe4f3f9), gi: [0.55, 0.68, 0.76], top: [0.6, 0.7, 0.78],
    marks: { ramp: [0x18c9b0, 0x2f7de0, 0x0f2c40], deck: [0x18c9b0, 0x0f2c40], floor: [0x18a8a0, 0x2f7de0, 0x0f2c40], floorN: 5 }, deco: { railing: 1 } },
  // Rome: travertine, red and gold
  rom: { ramp: { type: 'conc', tone: S(0xe6d3ae, 0.95), frame: S(0xb48a5c), deck: S(0xcbb48c), side: S(0xa87c54), acc: [S(0xa3231b), S(0xd9a441), S(0x7a1f1a), S(0xa3231b), S(0x2b2320)], fw: 0.16, sheet: [2, 1.6], gloss: 0.78, line: S(0xf6e9cc), lip: S(0xb08a5a), sideGloss: 0.85 },
    kick: { type: 'ply', tone: [0.92, 0.78, 0.6], frame: S(0xa3231b), deck: S(0x5a2a20), side: S(0x4a241c), acc: [S(0xd9a441), S(0xf1e6cc), S(0xa3231b)], fw: 0.22, gloss: 0.46, line: S(0xf6e9cc) },
    floor: { tone: [1.32, 1.1, 0.76], slab: { a: 3, b: 2, vary: 0.1, mot: 0.16, stagger: 0.5 } }, bowl: { a: S(0xe0c493), b: S(0x8f2a20) }, gi: [0.5, 0.4, 0.26], top: [0.5, 0.42, 0.28],
    marks: { ramp: [0xa3231b, 0xd9a441, 0x2b2320], deck: [0xa3231b, 0xf6e9cc], floor: [0xa3231b, 0xc98f2c, 0x2b2320], floorN: 5 } },
  // Tokyo: graphite on a roof at night, edges in pink and cyan
  tokio: { ramp: { type: 'comp', tone: S(0x7e8498), frame: S(0x2a2c36), deck: S(0x565b6b), side: S(0x2c2e39), acc: [S(0xff2d8a), S(0x21d6ff), S(0x14171a), S(0xffd23f), S(0x8a4dff)], fw: 0.2, sheet: [1.22, 2.44], gloss: 0.4, lip: S(0xa6aab4) },
    kick: { type: 'ply', tone: [0.8, 0.7, 0.62], frame: S(0x8a2f7a), deck: S(0x2a2c36), side: S(0x2c2e39), acc: [S(0x21d6ff), S(0xff2d8a), S(0xffd23f)], fw: 0.22, gloss: 0.42, line: S(0xf4f2ea) },
    floor: { tone: [0.5, 0.52, 0.61], slab: { a: 2.4, b: 2.4, vary: 0.08, mot: 0.14 }, gloss: 0.42 }, gi: [0.24, 0.25, 0.29], top: [0.24, 0.25, 0.3],
    marks: { ramp: [0xff2d8a, 0x21d6ff, 0xf2f3f6], deck: [0x21d6ff, 0xf2f3f6], floor: [0xff2d8a, 0x21d6ff, 0xf2f3f6], floorN: 6 }, deco: { railing: 1 } },
  // practice lane in the green: plywood, blue frames
  tutorial: { ramp: { type: 'ply', tone: [0.92, 0.82, 0.68], frame: S(0x2f5d9e), deck: S(0x3a4252), side: S(0x2f3644), acc: [S(0x2257c4), S(0xe0603f), S(0x15181e), S(0x2257c4), S(0xf0b428)], fw: 0.22, gloss: 0.44 },
    floor: { tone: 0xc6c9cf, slab: { a: 3, b: 3, vary: 0.06 } }, gi: [0.4, 0.39, 0.36], top: [0.32, 0.22, 0.13],
    marks: { ramp: [0xf1f0ea, 0x15181e], deck: [0xe9e8e2] } },
};
