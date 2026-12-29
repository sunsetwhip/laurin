// The way back up: whoever rides through the gate stands at the top of the big ramp again.
import * as P from './park.js';
import { arch, resetArch } from './arch.js';

const HW = 1.7;
/** MAP.lifts: [x, z, yaw, id of the start point it leads to, half its width, one: only when he rides through it forwards (1) or backwards (-1)] */
export function lifts(root) {
  if (!P.MAP.lifts) return; if (!P.MAP.starts) resetArch();
  for (const [x, z, yaw, , hw = HW] of P.MAP.lifts) { const y = P.heightAt(x, z), c = Math.cos(yaw), s = Math.sin(yaw); arch(root, { x, y, z, yaw, hw, H: hw > 3 ? 5 : 3.35, r: hw > 3 ? 0.6 : 0.36, col: 0xd9573a, text: 'LIFT', brand: 2, foot: (l) => P.heightAt(x + c * l, z - s * l) }); }
}
/** the start point the gate leads to that p is in right now, or null */
export function liftAt(p, v) {
  for (const [x, z, yaw, to, hw = HW, one] of P.MAP.lifts || []) { const dx = p.x - x, dz = p.z - z, c = Math.cos(yaw), s = Math.sin(yaw); if (one && (v.x * s + v.z * c) * one < 0.3) continue; if (Math.abs(dx * c - dz * s) < hw && Math.abs(dx * s + dz * c) < 0.6) return to; }
  return null;
}
