// Connects players with each other. Three ways behind one interface: inside claude.ai the page's own room, on a website a direct line
// from browser to browser (WebRTC through PeerJS), and for trying things out two tabs of the same browser.
// Everybody has a code of five characters. It is the address friends dial, and the room of whoever invites.
// What comes in was written by somebody else: it is data, checked by party.js before anything is done with it.
const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', LIB = './vendor/peerjs.min.js', PRE = 'sunsetwhip-';
export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => ABC[b % ABC.length]).join('');
export const cleanCode = (s) => String(s ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5);
export const inClaude = () => !!globalThis.claude?.use;

const merge = (a, b) => { const o = { ...a }; for (const k of Object.keys(b).slice(0, 40)) if (b[k] === null) delete o[k]; else o[k] = b[k]; return o; };
const late = (ms, why) => new Promise((_, no) => setTimeout(() => no(new Error(why)), ms));

/** what everybody in a room is doing. set() changes my own state, others: Map id -> state */
class Room {
  constructor(code, id, host) { this.code = code; this.id = id; this.host = host; this.mine = {}; this.others = new Map(); this.onstate = this.onleft = this.onclosed = () => {}; this.open = true; }
  set(p) { this.mine = merge(this.mine, p); if (this.open) this.send(p); }
  got(id, p) { if (!this.open || id === this.id || typeof p !== 'object' || !p) return; const s = merge(this.others.get(id) || {}, p); this.others.set(id, s); this.onstate(id, s, p); }
  gone(id) { if (this.others.delete(id)) this.onleft(id); }
  close(why) { if (!this.open) return; this.open = false; this.onclosed(why); }
}

// ---------------------------------------------------------------- inside claude.ai
class ClaudeNet {
  constructor(lobby, o) {
    this.kind = 'claude'; this.lobby = lobby; this.o = o; this.code = o.code; this.seen = {}; this.friends = false;
    lobby.presence({ n: o.name, c: o.code, q: o.best() }).catch(() => {});
    lobby.onPeers(({ peers }) => {
      const l = []; for (const p of peers) { if (p.sameTab || p.kind !== 'viewer') continue; const c = cleanCode(p.presence.c); if (c.length !== 5) continue; l.push({ code: c, name: p.presence.n, by: p.by, on: true }); if (p.presence.q) o.onbest(c, p.presence.n, p.presence.q);
        const v = p.presence.v; if (v && v.to === this.code && v.at !== this.seen[p.peer]) { this.seen[p.peer] = v.at; if (Date.now() - v.at < 60000) o.oninvite({ code: cleanCode(v.c), name: p.presence.n }); } }
      this.people = l; o.onpeople(l);
    }, () => o.onpeople([]));
    this.people = [];
  }
  static async open(o) { const r = await Promise.race([globalThis.claude.use('room'), new Promise((r) => setTimeout(() => r(null), 20000))]); if (!r) throw new Error('raum'); return new ClaudeNet(r, o); }
  rename(name) { this.lobby.presence({ n: name }).catch(() => {}); }
  /** a new record: everybody who is here gets to know */
  tell() { this.lobby.presence({ q: this.o.best() }).catch(() => {}); }
  look() {}
  async invite(code, room) { await this.lobby.presence({ v: { to: code, c: room, at: Date.now() } }); return true; }
  async room(code, host) {
    const r = await this.lobby.join(`sw-${code.toLowerCase()}`), R = new Room(code, null, host);
    R.send = (p) => { r.presence(p).catch(() => {}); };
    R.leave = () => { R.open = false; r.leave().catch(() => {}); };
    const end = () => R.close('Verbindung getrennt');
    const had = new Map(); // what everybody showed last: only what is new goes on
    r.onPeers(({ peers }) => {
      const here = new Set(); for (const p of peers) {
        here.add(p.peer); if (p.sameTab) { R.id = p.peer; continue; } if (p.presence.c === undefined) continue; /* has not said yet who it is */ const old = had.get(p.peer) || {}, now = {}, d = {}; let any = !had.has(p.peer); for (const k in p.presence) if (p.presence[k] !== null) now[k] = JSON.stringify(p.presence[k]);
        for (const k in now) if (now[k] !== old[k]) { d[k] = JSON.parse(now[k]); any = true; } for (const k in old) if (!(k in now)) { d[k] = null; any = true; } had.set(p.peer, now); if (any) R.got(p.peer, d);
      }
      for (const k of had.keys()) if (!here.has(k)) { had.delete(k); R.gone(k); }
    }, end);
    if (!host) { for (let i = 0; i < 40 && !r.peers().some((p) => !p.sameTab); i++) await new Promise((q) => setTimeout(q, 150)); if (!r.peers().some((p) => !p.sameTab)) { R.leave(); throw new Error('leer'); } }
    return R;
  }
  close() {}
}

// ---------------------------------------------------------------- on a website: browser to browser
let lib = null;
const peerjs = () => (lib ||= new Promise((ok, no) => { if (globalThis.Peer) return ok(globalThis.Peer); const s = document.createElement('script'); s.src = LIB; s.crossOrigin = 'anonymous'; s.onload = () => ok(globalThis.Peer); s.onerror = () => { lib = null; no(new Error('netz')); }; document.head.appendChild(s); }));
class DirectNet {
  constructor(peer, o) {
    this.kind = 'direkt'; this.peer = peer; this.o = o; this.code = o.code; this.name = o.name; this.lines = new Map(); this.friends = true; this.now = null; this.people = [];
    addEventListener('pagehide', () => this.now?.bye?.()); peer.on('connection', (c) => this.incoming(c)); peer.on('disconnected', () => { if (!peer.destroyed) setTimeout(() => { try { peer.reconnect(); } catch {} }, 1500); });
    peer.on('error', (e) => { const m = /sunsetwhip-([A-Z0-9]{5})/.exec(e.message || ''); if (e.type === 'peer-unavailable' && m) { this.wait?.[m[1]]?.(new Error('offline')); this.mark(m[1], false); } });
  }
  static async open(o) {
    const Peer = await Promise.race([peerjs(), late(9000, 'netz')]), mk = (code) => new Promise((ok, no) => { const p = new Peer(PRE + code, { debug: 0, ...(globalThis.__PEER || {}) }); p.on('open', () => ok(p)); p.on('error', (e) => { if (!p.open) { p.destroy(); no(e); } }); });
    let p; try { p = await Promise.race([mk(o.code), late(12000, 'netz')]); } catch (e) { if (e.type !== 'unavailable-id') throw e; o.code = newCode(); p = await Promise.race([mk(o.code), late(12000, 'netz')]); } // the same code is in use in another tab
    return new DirectNet(p, o);
  }
  rename(name) { this.name = name; for (const [, c] of this.lines) if (c.open) c.send({ n: name }); }
  tell() { for (const [, c] of this.lines) if (c.open) c.send({ q: this.o.best() }); }
  mark(code, on, name) { const f = this.people.find((q) => q.code === code); if (f) { f.on = on; if (name) f.name = name; } else if (on) this.people.push({ code, on, name }); this.o.onpeople(this.people.slice()); }
  incoming(c) {
    const who = cleanCode(c.peer.slice(PRE.length)), m = c.metadata || {};
    c.on('open', () => {
      if (m.k === 'room') { if (this.now?.host && this.now.open && this.now.conns.size < 7) this.now.take(c, who); else { c.send({ no: 1 }); setTimeout(() => c.close(), 400); } return; }
      c.send({ n: this.name, q: this.o.best() }); this.line(who, c, m.n);
    });
  }
  line(who, c, name) { this.lines.set(who, c); this.mark(who, true, name); c.on('data', (d) => { if (d?.n !== undefined) this.mark(who, true, d.n); if (d?.q) this.o.onbest(who, d.n ?? this.people.find((p) => p.code === who)?.name, d.q); if (d?.inv) this.o.oninvite({ code: cleanCode(d.inv), name: d.by }); }); c.on('close', () => { if (this.lines.get(who) === c) { this.lines.delete(who); this.mark(who, false); } }); }
  dial(code, meta, ms = 9000) {
    return new Promise((ok, no) => { const c = this.peer.connect(PRE + code, { reliable: true, serialization: 'json', metadata: meta }), t = setTimeout(() => { c.close(); no(new Error('offline')); }, ms), w = (this.wait ||= {}); w[code] = (e) => { clearTimeout(t); no(e); }; c.on('open', () => { clearTimeout(t); delete w[code]; if (meta.k === 'hi') c.send({ q: this.o.best() }); ok(c); }); c.on('error', (e) => { clearTimeout(t); no(e); }); });
  }
  /** who of these friends is here now? */
  look(codes) { for (const q of codes) if (q !== this.code && !this.lines.has(q)) this.dial(q, { k: 'hi', n: this.name }).then((c) => this.line(q, c), () => this.mark(q, false)); }
  async invite(code, room) { let c = this.lines.get(code); if (!c?.open) { c = await this.dial(code, { k: 'hi', n: this.name }); this.line(code, c); } c.send({ inv: room, by: this.name }); return true; }
  async room(code, host) {
    const R = new Room(code, this.code, host); this.now = R;
    if (host) { // everybody is connected with me, and I pass on what they send
      R.conns = new Map(); const tell = (d, but) => { for (const [k, c] of R.conns) if (k !== but && c.open) c.send(d); };
      R.take = (c, who) => { R.conns.get(who)?.close(); R.conns.set(who, c); const all = { [this.code]: R.mine }; for (const [k, s] of R.others) all[k] = s; c.send({ all });
        const out = () => { if (R.conns.get(who) !== c) return; R.conns.delete(who); R.gone(who); tell({ f: who, bye: 1 }); }; c.on('data', (d) => { if (d?.out) return out(); if (R.conns.get(who) !== c || typeof d?.s !== 'object') return; R.got(who, d.s); tell({ f: who, s: d.s }, who); }); c.on('close', out); };
      R.bye = () => { for (const [k, c] of [...R.conns]) { if (c.open) c.send({ out: 1 }); R.conns.delete(k); R.gone(k); setTimeout(() => c.close(), 50); } };
      R.send = (p) => tell({ f: this.code, s: p }); R.leave = () => { R.open = false; for (const [, c] of R.conns) c.close(); R.conns.clear(); if (this.now === R) this.now = null; };
      return R;
    }
    const c = await this.dial(code, { k: 'room', n: this.name }, 12000);
    await Promise.race([new Promise((ok, no) => { c.on('data', (d) => { if (d?.no) return no(new Error('leer')); if (d?.out) return R.close('Der Raum ist zu'); if (d?.all) { for (const k in d.all) R.got(cleanCode(k), d.all[k]); ok(); } else if (d?.bye) R.gone(cleanCode(d.f)); else if (d?.s) R.got(cleanCode(d.f), d.s); }); c.on('close', () => { no(new Error('leer')); R.close('Der Raum ist zu'); }); }), late(8000, 'leer')]);
    R.send = (p) => { if (c.open) c.send({ s: p }); }; R.leave = () => { R.open = false; if (c.open) c.send({ out: 1 }); setTimeout(() => c.close(), 50); if (this.now === R) this.now = null; }; R.bye = () => { if (c.open) c.send({ out: 1 }); };
    return R;
  }
  close() { this.peer.destroy(); }
}

// ---------------------------------------------------------------- two tabs of one browser
class TabNet {
  constructor(o) {
    this.kind = 'tab'; this.o = o; this.code = o.code; this.name = o.name; this.friends = false; this.people = []; const ch = this.ch = new BroadcastChannel('sunsetwhip'), seen = new Map();
    ch.onmessage = ({ data: d }) => { if (d.k === 'hi') { seen.set(d.c, { code: d.c, name: d.n, on: true }); if (d.q) o.onbest(d.c, d.n, d.q); if (d.ask) this.hi(); this.people = [...seen.values()]; o.onpeople(this.people); } else if (d.k === 'bye') { seen.delete(d.c); this.people = [...seen.values()]; o.onpeople(this.people); } else if (d.k === 'inv' && d.to === this.code) o.oninvite({ code: d.c, name: d.n }); };
    this.hi(true); addEventListener('pagehide', () => ch.postMessage({ k: 'bye', c: this.code }));
  }
  static async open(o) { return new TabNet(o); }
  hi(ask) { this.ch.postMessage({ k: 'hi', c: this.code, n: this.name, q: this.o.best(), ask }); } tell() { this.hi(); } rename(n) { this.name = n; this.hi(); } look() { this.hi(true); }
  async invite(code, room) { this.ch.postMessage({ k: 'inv', to: code, c: room, n: this.name }); return true; }
  async room(code, host) {
    const ch = new BroadcastChannel(`sunsetwhip-${code}`), R = new Room(code, this.code, host); let any = host;
    ch.onmessage = ({ data: d }) => { any = true; if (d.bye) return R.gone(d.f); if (d.hi) ch.postMessage({ f: this.code, s: R.mine }); if (d.s) R.got(d.f, d.s); };
    R.send = (p) => ch.postMessage({ f: this.code, s: p }); R.leave = () => { if (R.open) ch.postMessage({ f: this.code, bye: 1 }); R.open = false; ch.close(); }; addEventListener('pagehide', () => R.leave());
    ch.postMessage({ f: this.code, hi: 1 }); for (let i = 0; i < 20 && !any; i++) await new Promise((r) => setTimeout(r, 100)); if (!any) { R.leave(); throw new Error('leer'); } return R;
  }
  close() { this.ch.close(); }
}

/** o: { code, name, best() -> my best runs, onpeople(list of { code, name, on }), oninvite({ code, name }), onbest(code, name, runs) } */
export const connect = (o) => (inClaude() ? ClaudeNet : /[?&]tabs\b/.test(location.search) ? TabNet : DirectNet).open(o);
