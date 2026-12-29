// Saves pictures and sound as a video file: the browser's own encoders do the work, this file finds one that fits and writes the MP4 around it.

// ---------------------------------------------------------------- boxes
const cat = (l) => { let n = 0; for (const a of l) n += a.length; const o = new Uint8Array(n); n = 0; for (const a of l) { o.set(a, n); n += a.length; } return o; };
const u8 = (...v) => Uint8Array.from(v), u16 = (...v) => cat(v.map((n) => u8((n >> 8) & 255, n & 255))), u32 = (...v) => cat(v.map((n) => u8((n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255)));
const txt = (s) => Uint8Array.from(s, (c) => c.charCodeAt(0)), zero = (n) => new Uint8Array(n);
const box = (name, ...p) => { const b = cat(p); return cat([u32(b.length + 8), txt(name), b]); }, full = (name, v, f, ...p) => box(name, u32(v * 0x1000000 + f), ...p);
const UNIT = cat([u32(0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000)]);
const bytes = (d) => (d instanceof ArrayBuffer ? new Uint8Array(d) : new Uint8Array(d.buffer, d.byteOffset, d.byteLength)).slice();
const PRI = { bt709: 1, bt470bg: 5, smpte170m: 6, bt2020: 9 }, TRC = { bt709: 1, smpte170m: 6, 'iec61966-2-1': 13 }, MTX = { rgb: 0, bt709: 1, bt470bg: 5, smpte170m: 6, 'bt2020-ncl': 9 };

export class Mp4 {
  /** video: { w, h, fps }, sound: { rate, ch } or null */
  constructor(video, sound = null) { this.V = { ...video, list: [] }; this.A = sound && { ...sound, list: [] }; }
  add(track, chunk, meta) {
    const k = track === 'v' ? this.V : this.A, c = meta?.decoderConfig; if (c && !k.codec) { k.codec = c.codec; k.desc = c.description && bytes(c.description); k.color = c.colorSpace; }
    const d = new Uint8Array(chunk.byteLength); chunk.copyTo(d); k.list.push({ d, key: chunk.type === 'key', ts: chunk.timestamp, dur: chunk.duration });
  }
  entry(v) {
    const color = () => { const c = v.color || {}; return box('colr', txt('nclx'), u16(PRI[c.primaries] ?? 1, TRC[c.transfer] ?? 1, MTX[c.matrix] ?? 1), u8(c.fullRange ? 128 : 0)); };
    const look = (name, ...p) => box(name, zero(6), u16(1), zero(16), u16(v.w, v.h), u32(0x480000, 0x480000, 0), u16(1), zero(32), u16(0x18, 0xffff), ...p);
    if (/^avc/.test(v.codec)) return look('avc1', box('avcC', v.desc), color(), box('pasp', u32(1, 1)));
    if (/^(hvc|hev)/.test(v.codec)) return look('hvc1', box('hvcC', v.desc), color(), box('pasp', u32(1, 1)));
    const [, pr, lv, bd] = v.codec.split('.').map((x) => parseInt(x, 10)), c = v.color || {}; return look('vp09', full('vpcC', 1, 0, u8(pr || 0, lv || 40, ((bd || 8) << 4) | (1 << 1) | (c.fullRange ? 1 : 0), PRI[c.primaries] ?? 1, TRC[c.transfer] ?? 1, MTX[c.matrix] ?? 1), u16(0)), color());
  }
  voice(a) {
    const head = [zero(6), u16(1), zero(8), u16(a.ch, 16, 0, 0), u32(a.rate * 65536)];
    if (/^mp4a/.test(a.codec)) { const D = (tag, ...p) => { const b = cat(p); return cat([u8(tag, 0x80, 0x80, 0x80, b.length), b]); }; return box('mp4a', ...head, full('esds', 0, 0, D(3, u16(2), u8(0), D(4, u8(0x40, 0x15, 0, 0, 0), u32(a.bits || 192000, a.bits || 192000), D(5, a.desc)), D(6, u8(2))))); }
    const h = a.desc && a.desc.length > 18 ? new DataView(a.desc.buffer) : null; return box('Opus', ...head, box('dOps', u8(0, a.ch), u16(h ? h.getUint16(10, true) : 312), u32(48000), u16(0), u8(0)));
  }
  finish() {
    const { V, A } = this, vs = V.fps * 512, step = 512, n = V.list.length, off = V.list.map((s, i) => Math.round(s.ts * vs / 1e6 / step) * step - i * step), low = -Math.min(0, ...off), swap = off.some((o) => o); // pictures may be stored in another order than shown
    const as = A?.rate, al = A && (/^mp4a/.test(A.codec) ? 1024 : 960), len = Math.round(n / V.fps * 1000);
    // half a second of pictures, then the sound that belongs to it
    const parts = []; let i = 0, j = 0; while (i < n || (A && j < A.list.length)) { const e = Math.min(n, i + Math.round(V.fps / 2)); if (e > i) { parts.push(['v', i, e]); i = e; } if (A) { const t = i >= n ? 1e9 : i / V.fps * as; let k = j; while (k < A.list.length && k * al < t) k++; if (k > j) { parts.push(['a', j, k]); j = k; } } }
    const size = (l, a, b) => { let s = 0; for (let q = a; q < b; q++) s += l[q].d.length; return s; };
    const table = (id, l, entry, stts, extra, base) => { let o = base, at = []; const runs = []; let c = 0; for (const [t, a, b] of parts) { const L = t === 'v' ? V.list : A.list; if (t === id) { at.push(o); c++; if (!runs.length || runs[runs.length - 1][1] !== b - a) runs.push([c, b - a]); } o += size(L, a, b); }
      return box('stbl', full('stsd', 0, 0, u32(1), entry), full('stts', 0, 0, u32(1, l.length, stts)), ...extra, full('stsc', 0, 0, u32(runs.length), ...runs.map(([a, b]) => u32(a, b, 1))), full('stsz', 0, 0, u32(0, l.length), ...l.map((s) => u32(s.d.length))), full('stco', 0, 0, u32(at.length), ...at.map((x) => u32(x)))); };
    const dinf = box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1))), keys = V.list.map((s, q) => (s.key ? q + 1 : 0)).filter(Boolean);
    const moov = (base) => box('moov', full('mvhd', 0, 0, u32(0, 0, 1000, len, 0x10000), u16(0x100), zero(10), UNIT, zero(24), u32(3)),
      box('trak', full('tkhd', 0, 3, u32(0, 0, 1, 0, len), zero(8), u16(0, 0, 0, 0), UNIT, u32(V.w * 65536, V.h * 65536)), box('edts', full('elst', 0, 0, u32(1, len, low), u16(1, 0))),
        box('mdia', full('mdhd', 0, 0, u32(0, 0, vs, n * step), u16(0x55c4, 0)), full('hdlr', 0, 0, u32(0), txt('vide'), zero(12), txt('Video\0')), box('minf', full('vmhd', 0, 1, zero(8)), dinf, table('v', V.list, this.entry(V), step, [full('stss', 0, 0, u32(keys.length), ...keys.map((k) => u32(k))), ...(swap ? [full('ctts', 0, 0, u32(n), ...off.map((o) => u32(1, o + low)))] : [])], base)))),
      ...(A && A.list.length ? [box('trak', full('tkhd', 0, 3, u32(0, 0, 2, 0, len), zero(8), u16(0, 0, 0x100, 0), UNIT, u32(0, 0)), box('edts', full('elst', 0, 0, u32(1, len, 0), u16(1, 0))),
        box('mdia', full('mdhd', 0, 0, u32(0, 0, as, A.list.length * al), u16(0x55c4, 0)), full('hdlr', 0, 0, u32(0), txt('soun'), zero(12), txt('Sound\0')), box('minf', full('smhd', 0, 0, zero(4)), dinf, table('a', A.list, this.voice(A), al, [], base))))] : []));
    const ftyp = box('ftyp', txt('isom'), u32(512), txt('isomiso2avc1mp41')), body = parts.flatMap(([t, a, b]) => (t === 'v' ? V.list : A.list).slice(a, b).map((s) => s.d)), total = body.reduce((s, d) => s + d.length, 0), head = moov(0).length;
    return new Blob([ftyp, moov(ftyp.length + head + 8), u32(total + 8), txt('mdat'), ...body], { type: 'video/mp4' });
  }
}

// ---------------------------------------------------------------- encoders
export const canFilm = () => typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined';
async function videoSetups(width, height, framerate, bitrate) {
  const big = width * height > 2.3e6, H = big ? ['640034', '640033', '4d0033'] : framerate > 31 ? ['64002a', '640033', '4d002a', '42e02a'] : ['640028', '64002a', '4d0028', '42e028'], L = [];
  const all = [...H.map((c) => `avc1.${c}`), ...(big ? ['hvc1.1.6.L153.B0'] : []), big ? 'vp09.00.51.08' : 'vp09.00.41.08'];
  for (const codec of all) for (const hardwareAcceleration of ['prefer-hardware', 'no-preference']) { const c = { codec, width, height, framerate, bitrate, hardwareAcceleration, latencyMode: 'quality', ...(/^avc/.test(codec) ? { avc: { format: 'avc' } } : {}) }; try { if ((await VideoEncoder.isConfigSupported(c)).supported) L.push(c); } catch {} }
  return L;
}
async function audioSetup(sampleRate, numberOfChannels) { if (typeof AudioEncoder === 'undefined') return null; for (const [codec, bitrate] of [['mp4a.40.2', 192000], ['opus', 160000]]) { const c = { codec, sampleRate, numberOfChannels, bitrate }; try { if ((await AudioEncoder.isConfigSupported(c)).supported) return c; } catch {} } return null; }
const breath = () => new Promise((r) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); r(); }; c.port2.postMessage(0); }); // lets the page draw and react, also in a tab that is not in front

/** o: { canvas, w, h, fps, frames, draw(i), sound: AudioBuffer or null, bits, step(share), stop() }. draw(i) puts picture i on the canvas. Resolves with a Blob, or null when stopped */
export async function film(o) {
  const setups = await videoSetups(o.w, o.h, o.fps, o.bits); if (!setups.length) throw new Error('Dieser Browser kann keine Videos schreiben.'); const ac = o.sound && await audioSetup(o.sound.sampleRate, 2); let err = null;
  for (const cfg of setups) {
    const mp4 = new Mp4({ w: o.w, h: o.h, fps: o.fps }, ac && { rate: o.sound.sampleRate, ch: 2, bits: ac.bitrate }); err = null;
    const enc = new VideoEncoder({ output: (c, m) => mp4.add('v', c, m), error: (e) => { err = e; } });
    try {
      enc.configure(cfg);
      for (let i = 0; i < o.frames; i++) {
        if (o.stop?.()) { enc.close(); return null; } if (err) throw err;
        o.draw(i); const f = new VideoFrame(o.canvas, { timestamp: Math.round(i * 1e6 / o.fps), duration: Math.round(1e6 / o.fps) }); enc.encode(f, { keyFrame: i % o.fps === 0 }); f.close();
        while (enc.encodeQueueSize > 3 && !err) await new Promise((r) => setTimeout(r, 2)); if (i % 2 === 0) { o.step?.(i / o.frames); await breath(); }
      }
      await enc.flush(); if (err) throw err; enc.close();
      if (ac) {
        let bad = null; const ae = new AudioEncoder({ output: (c, m) => mp4.add('a', c, m), error: (e) => { bad = e; } }), B = o.sound, L = B.getChannelData(0), R = B.getChannelData(B.numberOfChannels > 1 ? 1 : 0), end = Math.min(B.length, Math.ceil(o.frames / o.fps * B.sampleRate)), n = 1024 * 8;
        try { ae.configure(ac); for (let p = 0; p < end; p += n) { const m = Math.min(n, end - p), d = new Float32Array(m * 2); d.set(L.subarray(p, p + m), 0); d.set(R.subarray(p, p + m), m); const a = new AudioData({ format: 'f32-planar', sampleRate: B.sampleRate, numberOfFrames: m, numberOfChannels: 2, timestamp: Math.round(p * 1e6 / B.sampleRate), data: d }); ae.encode(a); a.close(); if (ae.encodeQueueSize > 20) await breath(); } await ae.flush(); ae.close(); } catch (e) { bad = e; }
        if (bad || !mp4.A.list.length) { console.warn('Ton', bad); mp4.A = null; }
      }
      o.step?.(1); return mp4.finish();
    } catch (e) { err = e; console.warn('Video', cfg.codec, cfg.hardwareAcceleration, e); try { enc.close(); } catch {} }
  }
  throw err || new Error('Video ging nicht');
}
