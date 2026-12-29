// The wheels of the scooter on the ground, for the ride (audio.js) and for the film (score.js). sound.js lays out 31 m of ground as two hard wheels of 110 mm feel it,
// and it is played as fast as he rides over it: slow is dark and turns slowly, fast is brighter and hums. Behind it deck, fork and ramp ring, always at their own pitch.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
/** the speed (m/s) at which the ground is played as it was made */
export const PACE = 10;
/** what sounds along with it: [filter, Hz, Q, dB] */
const BODY = {
  rollc: [['highpass', 85, 0.7], ['peaking', 270, 1.3, 5], ['peaking', 590, 1.7, 5], ['peaking', 1240, 2, 3], ['lowpass', 2700, 0.55]],
  rollw: [['highpass', 58, 0.7], ['peaking', 104, 1.6, 6], ['peaking', 168, 1.8, 6], ['peaking', 262, 1.8, 5], ['peaking', 520, 1.6, 4], ['lowpass', 1650, 0.55]],
};
export const ROLLS = { concrete: 'rollc', wood: 'rollw' };
/** a ground of `kind`, silent and rolling: { s: the source, g: its loudness } */
export function wheels(c, buffer, kind, to, at = 0) {
  const s = c.createBufferSource(), g = c.createGain(); s.buffer = buffer; s.loop = true; g.gain.value = 0; let q = s;
  for (const [type, f, Q, dB] of BODY[kind]) { const b = c.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = Q; if (dB) b.gain.value = dB; q.connect(b); q = b; }
  q.connect(g); g.connect(to); s.start(0, at); return { s, g };
}
/** how loud (1 at 10 m/s, hardly more above) and how fast the ground is played at v m/s */
export const rollGain = (v) => clamp((v - 0.15) * 1.4, 0, 1) * clamp(v / PACE, 0, 1.15) ** 0.62, rollRate = (v) => clamp(v / PACE, 0.06, 1.9);
