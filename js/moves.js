// Air tricks that can sit on the five trick keys. Every trick is either a turn (whip, bar, scooter flip) or a pose that is held.
export const KEYS5 = [
  { id: 'whip', key: 'Q' }, { id: 'bar', key: 'E' }, { id: 'heel', key: 'T' }, { id: 'superman', key: 'F' }, { id: 'nohander', key: 'X' },
];
export const DEFAULT_MOVES = { whip: 'tailwhip', bar: 'barspin', heel: 'heelwhip', superman: 'superman', nohander: 'nohander' };

// kind: turn = goes round while the key is held, hold = a pose while the key is held · pts: points for one · short: label on the touch button
export const MOVES = [
  { id: 'tailwhip', name: 'Tailwhip', short: 'Whip', kind: 'turn', price: 0, pts: 400, text: 'Das Deck dreht um den Lenker, solange du drückst', btext: 'Der Rahmen dreht um den Lenker, solange du drückst' },
  { id: 'heelwhip', name: 'Heelwhip', bike: 'Oppo Whip', short: 'Heel', bshort: 'Oppo', kind: 'turn', price: 0, pts: 480, text: 'Tailwhip in die andere Richtung' },
  { id: 'barspin', name: 'Barspin', short: 'Bar', kind: 'turn', price: 0, pts: 280, text: 'Der Lenker dreht, solange du drückst, Hände weg und wieder dran' },
  { id: 'superman', name: 'Superman', short: 'Super<br>man', kind: 'hold', price: 0, pts: 320, text: 'Beine gestreckt nach hinten' },
  { id: 'nohander', name: 'No Hander', short: 'No<br>Hand', kind: 'hold', price: 0, pts: 240, text: 'Beide Hände weg vom Lenker' },
  { id: 'onefoot', name: 'One Footer', short: 'One<br>Foot', kind: 'hold', price: 0, pts: 200, text: 'Ein Bein zur Seite raus' },
  { id: 'nofoot', name: 'No Footer', short: 'No<br>Foot', kind: 'hold', price: 0, pts: 280, text: 'Beide Beine zur Seite raus' },
  { id: 'oppobar', name: 'Oppo Barspin', short: 'Oppo<br>Bar', kind: 'turn', price: 400, pts: 320, text: 'Barspin in die andere Richtung' },
  { id: 'xup', name: 'X-Up', short: 'X-Up', kind: 'hold', price: 600, pts: 280, text: 'Lenker um 180 Grad verdreht, Arme gekreuzt' },
  { id: 'cancan', name: 'Can Can', short: 'Can<br>Can', kind: 'hold', price: 800, pts: 320, text: 'Ein Bein auf die andere Seite' },
  { id: 'grab', name: 'Deck Grab', bike: 'Toboggan', short: 'Grab', bshort: 'Tobog<br>gan', kind: 'hold', price: 1000, pts: 360, text: 'Eine Hand greift hinten ans Deck', btext: 'Eine Hand greift an den Sattel' },
  { id: 'table', name: 'Tabletop', short: 'Table', kind: 'hold', price: 1300, pts: 400, text: 'Der Scooter liegt flach in der Luft', btext: 'Das Bike liegt flach in der Luft' },
  { id: 'tuckno', name: 'Tuck No Hander', short: 'Tuck<br>No', kind: 'hold', price: 1600, pts: 440, text: 'Lenker an der Hüfte, Arme nach hinten' },
  { id: 'full', name: 'Full Whip', short: 'Full<br>Whip', kind: 'turn', price: 2000, pts: 640, text: 'Der ganze Scooter dreht, solange du drückst, Lenker und Deck zusammen', btext: 'Das ganze Bike dreht einmal unter dir' },
  { id: 'nothing', name: 'Nothing', short: 'No<br>thing', kind: 'hold', price: 2400, pts: 560, text: 'Hände und Füsse weg, du fliegst frei' },
  { id: 'sflip', name: 'Scooter Flip', bike: 'Bike Flip', short: 'Scoot<br>Flip', bshort: 'Bike<br>Flip', kind: 'turn', price: 3200, pts: 800, text: 'Der Scooter macht unter dir einen Salto', btext: 'Das Bike macht unter dir einen Salto' },
];
const BY = Object.fromEntries(MOVES.map((m) => [m.id, m]));
export const move = (id) => BY[id];
export const moveName = (id, bike) => (bike && BY[id].bike) || BY[id].name;
export const moveShort = (id, bike) => (bike && BY[id].bshort) || BY[id].short;
export const moveText = (id, bike) => (bike && BY[id].btext) || BY[id].text;
export const HOLDS = MOVES.filter((m) => m.kind === 'hold').map((m) => m.id);
// poses that leave nothing to land on when they are still held at touchdown / poses that only make it shaky
export const RISKY = ['superman', 'nofoot', 'nothing', 'table', 'nohander', 'tuckno'], SHAKY = ['grab', 'onefoot', 'cancan', 'xup'];

// a saved set is only used where every trick exists, is owned and sits on one key
export function cleanMoves(m, owned) {
  const out = {}, used = new Set();
  for (const k of KEYS5) { const id = m?.[k.id]; if (BY[id] && owned(id) && !used.has(id)) { out[k.id] = id; used.add(id); } }
  for (const k of KEYS5) if (!out[k.id]) { const id = [DEFAULT_MOVES[k.id], ...MOVES.map((q) => q.id)].find((q) => !used.has(q) && owned(q)); out[k.id] = id; used.add(id); }
  return out;
}
// put a trick on a key; if it already sits on another key the two change places
export function assign(moves, key, id) {
  const out = { ...moves }, from = KEYS5.find((k) => moves[k.id] === id);
  if (from) out[from.id] = moves[key];
  out[key] = id; return out;
}
