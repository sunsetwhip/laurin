export { patternColor } from './patterns.js';
// Shop catalogue: fictional brands, cosmetic items, scooters with small stat bonuses.
export const SLOTS = [
  { id: 'scooter', name: 'Scooter', only: 'scooter' },
  { id: 'bike', name: 'Bike', only: 'bike' },
  { id: 'head', name: 'Kopf' },
  { id: 'top', name: 'Oberteil' },
  { id: 'pants', name: 'Hose' },
  { id: 'shoes', name: 'Schuhe' },
  { id: 'glasses', name: 'Brille' },
  { id: 'cut', name: 'Frisur' },
  { id: 'hair', name: 'Haarfarbe' },
  { id: 'extra', name: 'Extras' },
];

export const CATALOG = {
  bike: [
    { id: 'bk_record', name: 'Rekord DH', brand: 'Asphalt Club', price: 0, stars: 12, look: { bike: { frame: 0x101114, fork: 0x101114, stan: 0xd9a63b, spring: 0xd9a63b, accent: 0xd9a63b, rim: 0x141416, grip: 0x141416 } }, mods: { whip: 1.1, spin: 1.08, push: 1.05 } },
    { id: 'bk_start', name: 'Steinbock', brand: 'Kurbel', price: 0, look: { bike: { frame: 0xd8421a, fork: 0x17181b, stan: 0xb98a3c, spring: 0xf4f2ec, accent: 0x2a2c30, rim: 0x1a1b1e, grip: 0x1c1c1f } } },
    { id: 'bk_moss', name: 'Moos', brand: 'Nordlicht', price: 300, look: { bike: { frame: 0x3f5a3a, matt: true, fork: 0x1b1c1e, stan: 0x2a2b2e, spring: 0xe8a13a, accent: 0xe8a13a, wall: 0xa87c4c, grip: 0x3a2a1c } } },
    { id: 'bk_ice', name: 'Gletscher', brand: 'Nordlicht', price: 500, look: { bike: { frame: 0xbfe4f2, fork: 0xf2f4f6, stan: 0x30343a, spring: 0x2fb6ff, accent: 0x2fb6ff, rim: 0x202226, grip: 0x2a2c30 } }, mods: { push: 1.03 } },
    { id: 'bk_sand', name: 'Wüste', brand: 'Wellenbrecher', price: 700, look: { bike: { frame: 0xc9a06a, matt: true, fork: 0x2c2620, stan: 0xb98a3c, spring: 0xd8421a, accent: 0x7a4a28, wall: 0xb0824c, grip: 0x4a3020 } } },
    { id: 'bk_neon', name: 'Neon', brand: 'Moonkick', price: 900, look: { bike: { frame: 0xc8ff2e, fork: 0x141416, stan: 0x303338, spring: 0xff3d9a, accent: 0xff3d9a, rim: 0x141416, grip: 0xff3d9a } }, mods: { bar: 1.1 } },
    { id: 'bk_stealth', name: 'Stealth', brand: 'Moonkick', price: 1400, look: { bike: { frame: 0x1b1d21, matt: true, fork: 0x1b1d21, stan: 0x1b1c1f, spring: 0xe8442e, accent: 0x303338, rim: 0x141416, grip: 0x1b1d21, ink: '#3a3d44' } }, mods: { push: 1.05, whip: 1.06 } },
    { id: 'bk_sunset', name: 'Sunset', brand: 'Sunfade', price: 1900, look: { bike: { frame: 0xff6a4c, fork: 0xf4ece0, stan: 0xb98a3c, spring: 0xffd23f, accent: 0xffb03a, grip: 0x7a1f5d, wall: 0xb88a55, ink: '#fff3dc', pat: { t: 'fade', s: 1, ax: 'z', r: [-0.6, 0.3], c: [0x5b2a86, 0xff3d7f, 0xffb84c] } } }, mods: { spin: 1.08 } },
    { id: 'bk_carbon', name: 'Carbon DH', brand: 'Kantenwerk', price: 2600, look: { bike: { frame: 0xffffff, carbon: true, fork: 0x17181b, stan: 0xb98a3c, spring: 0xffd23f, accent: 0xffd23f, rim: 0x17181b, grip: 0x17181b, ink: '#ffd23f' } }, mods: { push: 1.06, whip: 1.08, spin: 1.05 } },
    { id: 'bk_chrome', name: 'Chrom', brand: 'Kantenwerk', price: 3400, look: { bike: { frame: 0xe6e9ee, chrome: true, fork: 0x17181b, stan: 0x1b1c1f, spring: 0xff5a1f, accent: 0xff5a1f, rim: 0xd5dade, grip: 0x17181b, ink: '#15151a' } }, mods: { whip: 1.12, bar: 1.12, push: 1.04 } },
    { id: 'bk_galaxy', name: 'Galaxy', brand: 'Moonkick', price: 4600, look: { bike: { frame: 0x2a1a5e, fork: 0x17132e, stan: 0x8a7bff, spring: 0x33f0ff, accent: 0x33f0ff, rim: 0x17132e, grip: 0x2a1a5e, pat: { t: 'galaxy', s: 12, ax: 'z', c: [0x0b0a24, 0x3a1f8a, 0xe04fc0, 0xffffff] } } }, mods: { whip: 1.12, bar: 1.1, spin: 1.1, push: 1.05 } },
  ],
  cut: [
    { id: 'ct_fade', name: 'Kurz rasiert', brand: 'Basic', price: 0, look: { hairStyle: 'fade' } },
    { id: 'ct_short', name: 'Kurz', brand: 'Basic', price: 0, look: { hairStyle: 'short' } },
    { id: 'ct_side', name: 'Seitenscheitel', brand: 'Basic', price: 100, look: { hairStyle: 'side' } },
    { id: 'ct_messy', name: 'Wuschelig', brand: 'Sunfade', price: 200, look: { hairStyle: 'messy' } },
    { id: 'ct_tail', name: 'Pferdeschwanz', brand: 'Sunfade', price: 200, look: { hairStyle: 'tail' } },
    { id: 'ct_afro', name: 'Afro', brand: 'Moonkick', price: 300, look: { hairStyle: 'afro' } },
  ],
  scooter: [
    { id: 'sc_record', name: 'Rekord', brand: 'Asphalt Club', price: 0, stars: 14, look: { deck: 0x101114, bar: 0xd9a63b, wheel: 0xd9a63b, grip: 0x101114 }, mods: { whip: 1.12, spin: 1.1, push: 1.05 } },
    { id: 'sc_start', name: 'Starter', brand: 'Kurbel', price: 0, look: { deck: 0xff4a1c, bar: 0x1a1a1d, wheel: 0xf2efe6, grip: 0x111111 } },
    { id: 'sc_ice', name: 'Ice', brand: 'Kurbel', price: 300, look: { deck: 0x2fb6ff, bar: 0xdfe3e8, wheel: 0x1c1c1f, grip: 0x2fb6ff } },
    { id: 'sc_gold', name: 'Gold', brand: 'Kurbel', price: 600, look: { deck: 0xd9a63b, bar: 0x17171a, wheel: 0xffffff, grip: 0x2a2a2a }, mods: { whip: 1.04 } },
    { id: 'sc_neon', name: 'Neon', brand: 'Moonkick', price: 900, look: { deck: 0x9b5cff, bar: 0xff3d9a, wheel: 0x33f0c5, grip: 0xff3d9a }, mods: { bar: 1.1 } },
    { id: 'sc_stealth', name: 'Stealth Pro', brand: 'Moonkick', price: 1400, look: { deck: 0x1d1f24, bar: 0x1d1f24, wheel: 0xe8442e, grip: 0xe8442e }, mods: { push: 1.05, whip: 1.06 } },
    { id: 'sc_carbon', name: 'Carbon X', brand: 'Kantenwerk', price: 2200, look: { deck: 0x2b2e33, bar: 0xc9ced4, wheel: 0xffd23f, grip: 0xffd23f, carbon: true }, mods: { whip: 1.1, spin: 1.05 } },
    { id: 'sc_chrome', name: 'Chrome Edition', brand: 'Kantenwerk', price: 3000, look: { deck: 0xe6e9ee, bar: 0xe6e9ee, wheel: 0xff5a1f, grip: 0x111111, chrome: true }, mods: { whip: 1.12, bar: 1.12, push: 1.04 } },
    { id: 'sc_mint', name: 'Mint', brand: 'Kurbel', price: 250, look: { deck: 0x7fe0c3, bar: 0xf4f4f4, wheel: 0x7fe0c3, grip: 0xffffff } },
    { id: 'sc_checker', name: 'Checker', brand: 'Kurbel', price: 700, look: { deck: 0xf4f4f4, bar: 0x151517, wheel: 0xffffff, grip: 0x151517, deckPat: { t: 'checker', s: 26, ax: 'z', c: [0xf4f4f4, 0x151517] } } },
    { id: 'sc_camo', name: 'Camo', brand: 'Kantenwerk', price: 950, look: { deck: 0x5a6338, bar: 0x1d1f1a, wheel: 0xb79f6b, grip: 0x2c301f, deckPat: { t: 'camo', s: 24, ax: 'z', c: [0x2c301f, 0x5a6338, 0x8a8455, 0xb79f6b] } }, mods: { push: 1.04 } },
    { id: 'sc_sunset', name: 'Sunset', brand: 'Sunfade', price: 1600, look: { deck: 0xff7a3c, bar: 0xffd23f, wheel: 0xff3d7f, grip: 0x7a1f5d, deckPat: { t: 'fade', s: 1, ax: 'z', r: [-0.27, 0.2], c: [0x5b2a86, 0xff3d7f, 0xffc04c] } }, mods: { spin: 1.08 } },
    { id: 'sc_flame', name: 'Flame', brand: 'Moonkick', price: 2600, look: { deck: 0x141416, bar: 0x141416, wheel: 0xff5a1f, grip: 0xff5a1f, deckPat: { t: 'flame', s: 14, ax: 'z', r: [0.24, -0.24], c: [0x141416, 0xe2332b, 0xff8a1f, 0xffd23f] } }, mods: { whip: 1.1, push: 1.04 } },
    { id: 'sc_leo', name: 'Leo', brand: 'Sunfade', price: 1900, look: { deck: 0xd9a05b, bar: 0x17171a, wheel: 0xffb0c8, grip: 0xff6fa8, deckPat: { t: 'leo', s: 26, ax: 'z', c: [0xe0ab66, 0x22160f, 0x9a5f2c] } }, mods: { bar: 1.1 } },
    { id: 'sc_galaxy', name: 'Galaxy', brand: 'Moonkick', price: 4200, look: { deck: 0x2a1a5e, bar: 0x8a7bff, wheel: 0x33f0ff, grip: 0x2a1a5e, deckPat: { t: 'galaxy', s: 16, ax: 'z', c: [0x0b0a24, 0x3a1f8a, 0xe04fc0, 0xffffff] } }, mods: { whip: 1.12, bar: 1.12, spin: 1.08 } },
    { id: 'sc_rosegold', name: 'Rosegold', brand: 'Kantenwerk', price: 5000, look: { deck: 0xe8a598, bar: 0xe8a598, wheel: 0xffffff, grip: 0xf4e4df, chrome: true }, mods: { whip: 1.12, bar: 1.12, push: 1.05, spin: 1.08 } },
  ],
  head: [
    { id: 'hd_record', name: 'Rekord Helm', brand: 'Asphalt Club', price: 0, stars: 9, look: { head: 'helmet', headColor: 0x101114, shiny: true, headPat: { t: 'band', s: 55, c: [0x101114, 0xd9a63b] } } },
    { id: 'hd_cap', name: 'Cap Orange', brand: 'Kurbel', price: 0, look: { head: 'cap', headColor: 0xff5a1f, mark: [0, 0xfff4e0, 0.043] } },
    { id: 'hd_capblk', name: 'Cap Schwarz', brand: 'Kantenwerk', price: 0, look: { head: 'cap', headColor: 0x1c1c1f, mark: [2, 0xf3efe6, 0.043] } },
    { id: 'hd_none', name: 'Ohne', brand: 'Basic', price: 0, look: { head: 'none' } },
    { id: 'hd_sfcap', name: 'Cap Pink', brand: 'Sunfade', price: 150, look: { head: 'cap', headColor: 0xff6fa8, mark: [3, 0xfff3d2, 0.062] } },
    { id: 'hd_beanie', name: 'Beanie', brand: 'Nordlicht', price: 200, look: { head: 'beanie', headColor: 0x2ec4b6, mark: [4, 0xf4f4f0, 0.026, 0x17324f] } },
    { id: 'hd_helm', name: 'Helm Matt', brand: 'Kantenwerk', price: 350, look: { head: 'helmet', headColor: 0x22252b } },
    { id: 'hd_helmsun', name: 'Helm Sunset', brand: 'Kantenwerk', price: 600, look: { head: 'helmet', headColor: 0xf6f2ea, headPat: { t: 'band', s: 55, c: [0xf6f2ea, 0xff5a1f] } } },
    { id: 'hd_helmgold', name: 'Helm Gold', brand: 'Kantenwerk', price: 1100, look: { head: 'helmet', headColor: 0xd9a63b, shiny: true, headPat: { t: 'band', s: 55, c: [0xd9a63b, 0x111111] } } },
    { id: 'hd_bucket', name: 'Bucket Beige', brand: 'Nordlicht', price: 220, look: { head: 'bucket', headColor: 0xcbb994, mark: [4, 0x12263a, 0.046] } },
    { id: 'hd_bucketleo', name: 'Bucket Leo', brand: 'Sunfade', price: 650, look: { head: 'bucket', headColor: 0xe0ab66, mark: [3, 0x0f0805, 0.052], headPat: { t: 'leo', s: 24, c: [0xe0ab66, 0x22160f, 0x9a5f2c] } } },
    { id: 'hd_capnavy', name: 'Cap Navy', brand: 'Wellenbrecher', price: 150, look: { head: 'cap', headColor: 0x1f3358, mark: [7, 0xf0f2ec, 0.064] } },
    { id: 'hd_capcamo', name: 'Cap Camo', brand: 'Asphalt Club', price: 320, look: { head: 'cap', headColor: 0x5a6338, mark: [5, 0xf4efdf, 0.056, 0x15161a], headPat: { t: 'camo', s: 18, c: [0x2c301f, 0x5a6338, 0x8a8455, 0xb79f6b] } } },
    { id: 'hd_beanred', name: 'Beanie Rot', brand: 'Nordlicht', price: 200, look: { head: 'beanie', headColor: 0xc22f2f, mark: [4, 0xf4f4f0, 0.026, 0x191a1e] } },
    { id: 'hd_beanstr', name: 'Beanie Streifen', brand: 'Gripkind', price: 380, look: { head: 'beanie', headColor: 0xf6f2ea, mark: [6, 0xf4f1ea, 0.034, 0xa92c28], headPat: { t: 'stripes', s: 30, c: [0x1f3358, 0xf6f2ea] } } },
    { id: 'hd_helmmint', name: 'Helm Mint', brand: 'Kantenwerk', price: 400, look: { head: 'helmet', headColor: 0x8fe3cc } },
    { id: 'hd_helmgal', name: 'Helm Galaxy', brand: 'Moonkick', price: 1500, look: { head: 'helmet', headColor: 0x2a1a5e, shiny: true, headPat: { t: 'galaxy', s: 14, c: [0x0b0a24, 0x3a1f8a, 0xe04fc0, 0xffffff] } } },
    { id: 'hd_fullwhite', name: 'Fullface Weiss', brand: 'Kantenwerk', price: 0, look: { head: 'full', headColor: 0xf0eee8, headPat: { t: 'band', s: 55, c: [0xf0eee8, 0xd8421a] } } },
    { id: 'hd_full', name: 'Fullface Schwarz', brand: 'Kantenwerk', price: 1300, look: { head: 'full', headColor: 0x1b1d21 } },
    { id: 'hd_fullfl', name: 'Fullface Flame', brand: 'Kantenwerk', price: 2400, look: { head: 'full', headColor: 0x141416, shiny: true, headPat: { t: 'flame', s: 16, r: [-0.1, 0.16], c: [0xffd23f, 0xff8a1f, 0xe2332b, 0x141416] } } },
  ],
  top: [
    { id: 'tp_record', name: 'Rekord Tee', brand: 'Asphalt Club', price: 0, stars: 3, look: { top: 0x101114, topStyle: 'tee', print: 'REKORD', printColor: '#e0b04a' } },
    { id: 'tp_black', name: 'Tee Schwarz', brand: 'Basic', price: 0, look: { top: 0x1c1c1f, topStyle: 'tee' } },
    { id: 'tp_tee', name: 'Tee Weiss', brand: 'Basic', price: 0, look: { top: 0xf6f2ea, topStyle: 'tee' } },
    { id: 'tp_sftee', name: 'Logo Tee', brand: 'Sunfade', price: 250, look: { top: 0xffb347, topStyle: 'tee', print: 'SUNFADE', printColor: '#7a1f3d' } },
    { id: 'tp_nlhood', name: 'Hoodie', brand: 'Nordlicht', price: 500, look: { top: 0x2b4a63, topStyle: 'hoodie', print: 'NORDLICHT', printColor: '#bfe3ff' } },
    { id: 'tp_achood', name: 'Club Hoodie', brand: 'Asphalt Club', price: 650, look: { top: 0x16181d, topStyle: 'hoodie', print: 'ASPHALT CLUB', printColor: '#ff5a1f' } },
    { id: 'tp_jersey', name: 'Jersey 98', brand: 'Wellenbrecher', price: 800, look: { top: 0x2ec4b6, topStyle: 'tee', print: '98', printColor: '#ffffff' } },
    { id: 'tp_prohood', name: 'Pro Hoodie', brand: 'Gripkind', price: 1200, look: { top: 0xff3d7f, topStyle: 'hoodie', print: 'GRIPKIND', printColor: '#fff3c4' } },
    { id: 'tp_red', name: 'Tee Rot', brand: 'Basic', price: 80, look: { top: 0xc22f2f, topStyle: 'tee' } },
    { id: 'tp_sage', name: 'Tee Salbei', brand: 'Basic', price: 80, look: { top: 0x8fa58a, topStyle: 'tee' } },
    { id: 'tp_stripe', name: 'Streifen Tee', brand: 'Wellenbrecher', price: 300, look: { top: 0xf6f2ea, topStyle: 'tee', topPat: { t: 'stripes', s: 14, c: [0xf6f2ea, 0x1f3358] } } },
    { id: 'tp_check', name: 'Karo Tee', brand: 'Gripkind', price: 350, look: { top: 0xf6f2ea, topStyle: 'tee', topPat: { t: 'checker', s: 12, c: [0xf6f2ea, 0x17171a] } } },
    { id: 'tp_flannel', name: 'Flanell', brand: 'Nordlicht', price: 600, look: { top: 0xb02a2a, topStyle: 'hoodie', topPat: { t: 'flannel', s: 11, c: [0xc23a33, 0x1b1414, 0xf0d9b0] } } },
    { id: 'tp_camohood', name: 'Camo Hoodie', brand: 'Asphalt Club', price: 850, look: { top: 0x5a6338, topStyle: 'hoodie', topPat: { t: 'camo', s: 9, c: [0x2c301f, 0x5a6338, 0x8a8455, 0xb79f6b] } } },
    { id: 'tp_tie', name: 'Batik Tee', brand: 'Sunfade', price: 700, look: { top: 0xffffff, topStyle: 'tee', topPat: { t: 'tie', s: 4, c: [0xff5a8a, 0xffc04c, 0x3fc9d6, 0x7a4fd0] } } },
    { id: 'tp_diag', name: 'Race Jersey', brand: 'Moonkick', price: 950, look: { top: 0x17171a, topStyle: 'tee', print: '07', printColor: '#ffffff', topPat: { t: 'diag', s: 5, c: [0x17171a, 0x2ec4b6, 0x24262c] } } },
    { id: 'tp_fade', name: 'Sunset Hoodie', brand: 'Sunfade', price: 1400, look: { top: 0xff7a5c, topStyle: 'hoodie', topPat: { t: 'fade', s: 1, r: [0.95, 1.5], c: [0x5b2a86, 0xff4f7f, 0xffc04c] } } },
    { id: 'tp_leo', name: 'Leo Tee', brand: 'Sunfade', price: 900, look: { top: 0xe0ab66, topStyle: 'tee', topPat: { t: 'leo', s: 16, c: [0xe0ab66, 0x22160f, 0x9a5f2c] } } },
    { id: 'tp_flame', name: 'Flame Hoodie', brand: 'Moonkick', price: 2000, look: { top: 0x141416, topStyle: 'hoodie', topPat: { t: 'flame', s: 7, r: [0.85, 1.5], c: [0xffd23f, 0xff8a1f, 0xe2332b, 0x141416] } } },
    { id: 'tp_galaxy', name: 'Galaxy Hoodie', brand: 'Moonkick', price: 3200, look: { top: 0x2a1a5e, topStyle: 'hoodie', topPat: { t: 'galaxy', s: 7, c: [0x0b0a24, 0x3a1f8a, 0xe04fc0, 0xffffff] } } },
  ],
  pants: [
    { id: 'pt_shorts', name: 'Shorts Braun', brand: 'Basic', price: 0, look: { pants: 0x5a3f2e, shorts: true } },
    { id: 'pt_jeans', name: 'Jeans Dunkel', brand: 'Basic', price: 0, look: { denim: true, pants: 0x2b3442 } },
    { id: 'pt_shortsblk', name: 'Shorts Schwarz', brand: 'Asphalt Club', price: 120, look: { pants: 0x18181b, shorts: true, sock: 0x18181b } },
    { id: 'pt_cargo', name: 'Cargo Beige', brand: 'Nordlicht', price: 150, look: { pants: 0xb9a887 } },
    { id: 'pt_black', name: 'Slim Schwarz', brand: 'Asphalt Club', price: 200, look: { pants: 0x18181b } },
    { id: 'pt_olive', name: 'Cargo Oliv', brand: 'Wellenbrecher', price: 250, look: { pants: 0x4f5a34 } },
    { id: 'pt_white', name: 'Weiss', brand: 'Sunfade', price: 300, look: { pants: 0xeae6dc } },
    { id: 'pt_shortsred', name: 'Shorts Rot', brand: 'Wellenbrecher', price: 120, look: { pants: 0xb8322c, shorts: true } },
    { id: 'pt_shortshaw', name: 'Badeshorts', brand: 'Sunfade', price: 350, look: { pants: 0x2ea3a8, shorts: true, pantsPat: { t: 'tie', s: 7, c: [0x1f8f9a, 0xffc04c, 0xff6f61, 0xf6f2ea] } } },
    { id: 'pt_blue', name: 'Jeans Hell', brand: 'Nordlicht', price: 150, look: { denim: true, pants: 0x7f9cbd } },
    { id: 'pt_camo', name: 'Cargo Camo', brand: 'Asphalt Club', price: 450, look: { pants: 0x5a6338, pantsPat: { t: 'camo', s: 9, c: [0x2c301f, 0x5a6338, 0x8a8455, 0xb79f6b] } } },
    { id: 'pt_grey', name: 'Jogger Grau', brand: 'Gripkind', price: 220, look: { pants: 0x8b8f96 } },
    { id: 'pt_flannel', name: 'Karohose', brand: 'Nordlicht', price: 500, look: { pants: 0x2f3a4d, pantsPat: { t: 'flannel', s: 12, c: [0x33425c, 0x14181f, 0xd8c37a] } } },
    { id: 'pt_check', name: 'Checker', brand: 'Gripkind', price: 650, look: { pants: 0xf4f4f4, pantsPat: { t: 'checker', s: 12, c: [0xf4f4f4, 0x151517] } } },
    { id: 'pt_flame', name: 'Flame Jogger', brand: 'Moonkick', price: 1600, look: { pants: 0x141416, pantsPat: { t: 'flame', s: 7, r: [0.05, 0.8], c: [0xffd23f, 0xff8a1f, 0xe2332b, 0x141416] } } },
  ],
  shoes: [
    { id: 'sh_record', name: 'Rekord High', brand: 'Asphalt Club', price: 0, stars: 6, look: { shoe: 0x141416, sole: 0xd9a63b, high: true } },
    { id: 'sh_white', name: 'Low Weiss', brand: 'Basic', price: 0, look: { shoe: 0xf4f4f4, sole: 0xe23b2e } },
    { id: 'sh_black', name: 'Low Schwarz', brand: 'Gripkind', price: 200, look: { shoe: 0x141414, sole: 0xffffff } },
    { id: 'sh_pastel', name: 'Pastell', brand: 'Sunfade', price: 350, look: { shoe: 0xbfe3d6, sole: 0xff9fb2 } },
    { id: 'sh_red', name: 'High Rot', brand: 'Gripkind', price: 400, look: { shoe: 0xe2332b, sole: 0xffffff, high: true } },
    { id: 'sh_navy', name: 'Low Navy', brand: 'Wellenbrecher', price: 180, look: { shoe: 0x1f3358, sole: 0xf6f2ea } },
    { id: 'sh_gum', name: 'Gum', brand: 'Gripkind', price: 260, look: { shoe: 0x3a3a3d, sole: 0xb9824a } },
    { id: 'sh_check', name: 'Slip Checker', brand: 'Gripkind', price: 420, look: { shoe: 0xf4f4f4, sole: 0xffffff, shoePat: { t: 'checker', s: 45, c: [0xf4f4f4, 0x151517] } } },
    { id: 'sh_highblk', name: 'High Schwarz', brand: 'Asphalt Club', price: 450, look: { shoe: 0x141414, sole: 0xffffff, high: true } },
    { id: 'sh_volt', name: 'High Volt', brand: 'Moonkick', price: 700, look: { shoe: 0xd4ff3a, sole: 0x17171a, high: true } },
    { id: 'sh_leo', name: 'High Leo', brand: 'Sunfade', price: 800, look: { shoe: 0xe0ab66, sole: 0x17171a, high: true, shoePat: { t: 'leo', s: 45, c: [0xe0ab66, 0x22160f, 0x9a5f2c] } } },
    { id: 'sh_gold', name: 'Gold High', brand: 'Kantenwerk', price: 1800, look: { shoe: 0xd9a63b, sole: 0xffffff, high: true, shoeMetal: true } },
  ],
  glasses: [
    { id: 'gl_black', name: 'Schwarz', brand: 'Basic', price: 0, look: { glass: 0x0b0b0d, frame: 0x141414 } },
    { id: 'gl_none', name: 'Ohne', brand: 'Basic', price: 0, look: { glass: null } },
    { id: 'gl_red', name: 'Rot', brand: 'Wellenbrecher', price: 150, look: { glass: 0x3a0a0a, frame: 0xd8322b } },
    { id: 'gl_ice', name: 'Ice verspiegelt', brand: 'Nordlicht', price: 400, look: { glass: 0x5fd0ff, frame: 0xf4f4f4, mirror: true } },
    { id: 'gl_sun', name: 'Sunset verspiegelt', brand: 'Sunfade', price: 600, look: { glass: 0xff7a2c, frame: 0x17171a, mirror: true } },
    { id: 'gl_gold', name: 'Gold verspiegelt', brand: 'Kantenwerk', price: 1000, look: { glass: 0xffc34a, frame: 0xd9a63b, mirror: true } },
  ],
  hair: [
    { id: 'hr_brown', name: 'Braun', brand: 'Basic', price: 0, look: { hair: 0x2a1b12 } },
    { id: 'hr_black', name: 'Schwarz', brand: 'Basic', price: 0, look: { hair: 0x0e0d0d } },
    { id: 'hr_blond', name: 'Blond', brand: 'Basic', price: 0, look: { hair: 0xb98f4c } },
    { id: 'hr_red', name: 'Rot', brand: 'Basic', price: 0, look: { hair: 0x8a3416 } },
    { id: 'hr_plat', name: 'Platin', brand: 'Sunfade', price: 250, look: { hair: 0xe9e0cc } },
    { id: 'hr_blue', name: 'Blau', brand: 'Moonkick', price: 400, look: { hair: 0x2b6cff } },
    { id: 'hr_pink', name: 'Pink', brand: 'Moonkick', price: 400, look: { hair: 0xff4fa0 } },
    { id: 'hr_green', name: 'Grün', brand: 'Moonkick', price: 400, look: { hair: 0x36c46a } },
  ],
  extra: [
    { id: 'ex_none', name: 'Nichts', brand: 'Basic', price: 0, look: { pack: null } },
    { id: 'ex_black', name: 'Rucksack Schwarz', brand: 'Asphalt Club', price: 300, look: { pack: 0x1a1b1f, packTrim: 0xff5a1f } },
    { id: 'ex_teal', name: 'Rucksack Türkis', brand: 'Wellenbrecher', price: 300, look: { pack: 0x1f8f8a, packTrim: 0xf6f2ea } },
    { id: 'ex_camo', name: 'Rucksack Camo', brand: 'Asphalt Club', price: 700, look: { pack: 0x5a6338, packTrim: 0x1d1f1a, packPat: { t: 'camo', s: 11, c: [0x2c301f, 0x5a6338, 0x8a8455, 0xb79f6b] } } },
    { id: 'ex_gal', name: 'Rucksack Galaxy', brand: 'Moonkick', price: 1600, look: { pack: 0x2a1a5e, packTrim: 0x33f0ff, packPat: { t: 'galaxy', s: 10, c: [0x0b0a24, 0x3a1f8a, 0xe04fc0, 0xffffff] } } },
  ],
};

export const SKINS = [0xc68a5f, 0xe2b08c, 0x8d5a3b, 0xf0c7a6, 0x5e3a24];
// build of each scooter: bar shape, wheel casting, pegs
const BUILD = { sc_record: ['Y', 'blade', 1], sc_ice: ['T', 'hollow'], sc_gold: ['T', 'tri'], sc_neon: ['Y', 'blade'], sc_stealth: ['Y', 'hollow'], sc_carbon: ['T', 'blade'], sc_chrome: ['Y', 'spoke'], sc_mint: ['T', 'hollow'], sc_checker: ['Y', 'spoke'], sc_camo: ['T', 'spoke', 1], sc_sunset: ['Y', 'tri'], sc_flame: ['T', 'blade'], sc_leo: ['Y', 'hollow'], sc_galaxy: ['Y', 'blade'] };
CATALOG.scooter.forEach((it) => { const [bars, wheelStyle, pegs] = BUILD[it.id] ?? ['T', 'spoke']; Object.assign(it.look, { bars, wheelStyle, pegs: !!pegs }); });

export const DEFAULT_EQUIP = { scooter: 'sc_start', head: 'hd_cap', top: 'tp_black', pants: 'pt_shorts', shoes: 'sh_white', glasses: 'gl_black', hair: 'hr_brown', extra: 'ex_none', cut: 'ct_fade', bike: 'bk_start' };
export const BIKE_EQUIP = { ...DEFAULT_EQUIP, head: 'hd_fullwhite', glasses: 'gl_none', pants: 'pt_jeans' };

export function itemById(id) {
  for (const s of Object.values(CATALOG)) for (const it of s) if (it.id === id) return it;
  return null;
}
export function lookFrom(equip, skin = 0, mode = 'scooter') {
  const look = { mode, skin: SKINS[skin % SKINS.length] };
  for (const slot of Object.keys(DEFAULT_EQUIP)) Object.assign(look, (itemById(equip[slot]) || itemById(DEFAULT_EQUIP[slot])).look);
  look.brandName = itemById(equip.scooter)?.brand ?? 'Kurbel'; look.bike = { ...look.bike, brandName: itemById(equip.bike)?.brand ?? 'Kurbel' };
  return look;
}
export function modsFrom(equip, mode = 'scooter') {
  const m = { push: 1, whip: 1, bar: 1, spin: 1 };
  Object.assign(m, (itemById(equip[mode]) || {}).mods || {});
  return m;
}
export function statText(it) {
  if (!it.mods) return '';
  const n = { whip: 'Whip', bar: 'Bar', push: 'Tempo', spin: 'Spin' };
  return Object.entries(it.mods).map(([k, v]) => `${n[k]} +${Math.round((v - 1) * 100)}%`).join(' · ');
}

export const rarity = (it) => it.stars ? ['Rekord', 'r3'] : it.price >= 2400 ? ['Legendär', 'r3'] : it.price >= 1200 ? ['Episch', 'r2'] : it.price >= 500 ? ['Selten', 'r1'] : ['Normal', 'r0'];
