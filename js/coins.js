// What everything pays. One place, so the balance can be tuned without searching.
export const COINS = { tut: 30, lose: 10, duel: [100, 200, 450], stars: [60, 150, 350, 700], run: [15, 1], record: [40, 8] };
// a combo pays less and less per point: 6 for one good trick, about 40 for a long line, never more than 150
export const comboCoins = (pts, big = false) => Math.min(150, Math.floor(Math.max(0, pts) ** 0.6 / 8 * (big ? 0.45 : 1))); // big: the giant line, where every jump is worth three elsewhere
