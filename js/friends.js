// The panel "Mit Freunden": my code, joining, who is here, the match. Names of others are only ever set as text.
import { cleanCode, inClaude } from './net.js';
import { clean } from './party.js';
import { googleButton } from './account.js';
import { RUN_MAPS } from './run.js';
import { ranking } from './board.js';
import * as P from './park.js';

const $ = (id) => document.getElementById(id), el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
const fmt = (v) => Math.round(v).toLocaleString('de-CH').replace(/’/g, "'");
/** h: { map() -> name, id() -> map, trail() -> a downhill, ride(), toast } */
export function friendsPanel(party, h) {
  const box = $('party'), inp = $('ptIn'), nm = $('ptName'); let note = 0, rk = null; // rk: the map whose ranking is open
  const link = () => `${location.origin}${location.pathname}?mit=${party.code}`;
  const draw = () => {
    h.joined(); if (box.classList.contains('hide')) return; const on = !!party.net && !!party.room, tog = party.together; $('ptCode').textContent = party.code || '·····'; if (document.activeElement !== nm) nm.value = party.save.nick || '';
    $('ptMine').classList.toggle('hide', tog); $('ptJoinRow').classList.toggle('hide', tog); $('ptRoom').classList.toggle('hide', !tog); $('ptWait').textContent = party.busy ? 'Verbinde …' : on ? 'Sag deinem Freund diesen Code. Er tippt ihn bei sich unter „Mit Freunden“ ein.' : ''; $('ptErr').textContent = party.err; $('ptCopy').disabled = $('ptLink').disabled = !on; $('ptJoin').disabled = party.busy; $('ptLink').classList.toggle('hide', inClaude());
    if (tog) {
      const l = $('ptList'); l.textContent = ''; const w = party.waiting, row = (n, t, c) => { const r = el('div', 'ptp ' + c); r.append(el('b', '', n), el('span', '', t)); l.append(r); }; row(party.name, party.host ? 'Du, wählst die Map' : 'Du', 'me');
      for (const [, s] of party.others) { const n = clean(s.n), f = party.friend(cleanCode(s.c)); row(n, `${s.h ? 'Wählt die Map' : w.includes(n) ? 'Lädt noch' : 'Bereit'}${f && f.w + f.l ? ` · Du ${f.w} : ${f.l}` : ''}`, w.includes(n) ? 'wait' : ''); }
      $('ptMap').textContent = party.host ? `Map: ${h.map()}. Eine andere wählst du in der Lobby mit „Spielen“, deine Freunde kommen automatisch mit.` : `Map: ${h.map()}. Dein Freund entscheidet, wo gefahren wird.`; $('ptGo').classList.toggle('hide', !party.host); $('ptGo').disabled = $('ptGo2').disabled = w.length > 0; $('ptGo2').classList.toggle('hide', !party.host || h.trail()); $('ptGo').lastChild.textContent = party.others.length > 1 ? `90 Sekunden, ${party.others.length + 1} Fahrer` : '90 Sekunden, mehr Punkte gewinnt'; $('ptHint').textContent = party.host ? '' : 'Das Duell startet dein Freund. Bis dahin könnt ihr zusammen frei fahren.';
    }
    { const k = tog && h.keep(), b = $('ptKeep'); b.classList.toggle('hide', !k); b.onclick = k || null; }
    if (!rk) rk = RUN_MAPS.includes(h.id()) ? h.id() : 'park'; { const l = ranking(party.save, rk, clean(party.save.nick || 'Du')), R = $('rkList'), others = Object.keys(party.save.board || {}).length; R.textContent = ''; $('rkMap').textContent = P.MAPS.find((m) => m.id === rk).name; l.forEach((r, i) => { const d = el('div', 'rk' + (r.me ? ' me' : '')); d.append(el('i', '', i + 1), el('b', '', r.me ? `${r.name} (du)` : r.name), el('span', '', fmt(r.v))); R.append(d); });
      $('rkHint').textContent = !others ? 'Hier stehen die besten Läufe von dir und deinen Freunden. Sobald ihr das Spiel zur gleichen Zeit offen habt, tauscht es die Rekorde aus.' : l.length ? 'Neue Rekorde kommen an, wenn ihr das Spiel zur gleichen Zeit offen habt.' : 'Auf dieser Map ist von euch noch niemand einen Lauf gefahren.'; }
    const L = $('ptFriends'); L.textContent = ''; const seen = new Map(party.people.map((p) => [p.code, p])), known = party.save.friends || [], all = [...known.map((f) => ({ code: f.c, name: f.n, f, on: seen.get(f.c)?.on })), ...party.people.filter((p) => p.on && !known.some((f) => f.c === p.code)).map((p) => ({ code: p.code, name: p.name, on: true }))].sort((a, b) => !!b.on - !!a.on), inside = new Set(party.others.map(([, s]) => cleanCode(s.c)));
    for (const p of all) { const r = el('div', 'ptf' + (p.on ? ' on' : '')), b = el('button', 'chip', inside.has(p.code) ? 'Ist dabei' : 'Einladen'); r.append(el('i'), el('b', '', clean(p.name)), el('span', '', `${p.code}${p.f && p.f.w + p.f.l ? ` · ${p.f.w} : ${p.f.l}` : ''}`), b); b.disabled = !p.on || inside.has(p.code); b.onclick = () => party.invite(p.code); if (p.f) { const x = el('button', 'x', '×'); x.setAttribute('aria-label', 'Aus der Liste nehmen'); x.onclick = () => party.forget(p.code); r.append(x); } L.append(r); }
    if (!all.length) L.append(el('div', 'small', 'Noch niemand. Wer einmal mit dir gefahren ist, steht danach hier.'));
  };
  party.onchange = () => { if (!note) { note = 1; requestAnimationFrame(() => { note = 0; draw(); }); } };
  nm.onchange = () => { party.rename(nm.value); draw(); }; nm.onkeydown = inp.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); if (e.target === inp) go(); } }; nm.onkeyup = inp.onkeyup = (e) => e.stopPropagation(); inp.oninput = () => { const c = cleanCode(inp.value); if (inp.value !== c) inp.value = c; };
  const go = async () => { if (await party.join(inp.value)) inp.value = ''; }; $('ptJoin').onclick = go;
  const copy = (t, b) => { const old = b.textContent; (navigator.clipboard?.writeText(t) ?? Promise.reject()).then(() => { b.textContent = 'Kopiert'; }, () => { b.textContent = 'Geht hier nicht'; }).then(() => setTimeout(() => { b.textContent = old; }, 1600)); };
  $('ptCopy').onclick = () => copy(party.code, $('ptCopy')); $('ptLink').onclick = () => copy(link(), $('ptLink')); $('ptLeave').onclick = () => party.leave(); $('ptGo').onclick = () => { h.close(); party.begin(); }; $('ptGo2').onclick = () => { h.close(); party.begin(1); }; for (const [id, d] of [['rkL', -1], ['rkR', 1]]) $(id).onclick = () => { rk = RUN_MAPS[(RUN_MAPS.indexOf(rk) + d + RUN_MAPS.length) % RUN_MAPS.length]; draw(); }; $('ptRide').onclick = () => { h.close(); h.ride(); }; $('ptClose').onclick = () => h.close(true);
  googleButton($('ptGoogle'), (n) => { party.rename(n); });
  let watch = 0; return { open() { rk = null; box.classList.remove('hide'); party.start(); draw(); clearInterval(watch); watch = setInterval(() => party.look(), 15000); }, close() { box.classList.add('hide'); clearInterval(watch); }, draw };
}
