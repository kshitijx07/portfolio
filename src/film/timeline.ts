import { Color, Vector3 } from 'three';
import { S, BRIDGE_Y, HALL, stairAt, stepCount, treeSpanX, wordView } from './states';

/**
 * Film time T = chapter + progress through that chapter's section (0 = title ... 8 = accepted, 9 = credits).
 * Everything below is a function of T, so scrolling back rewinds the film exactly.
 */
export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/* ------------------------------------------------------------------ which layout becomes which, and when */
interface Move { at: [number, number]; a: number; b: number; stagger: number; fall: number; spin: number; flip: number; part: number; t: number }
const go = (from: number, to: number, a: number, b: number, stagger: number, o: Partial<Move> = {}): Move => ({ at: [from, to], a, b, stagger, fall: 0, spin: 0, flip: 0, part: 0, t: 0, ...o });
export const MOVES: Move[] = [
  go(0.52, 1.14, S.INCURSION, S.HOUSE, 0.9, { spin: 1, part: 5 }),
  go(1.72, 2.2, S.HOUSE, S.RUIN, 0.7, { fall: 1, part: 3.4 }),
  go(2.74, 3.42, S.RUIN, S.TOWERS, 1.6, { part: 3 }),
  go(3.76, 4.2, S.TOWERS, S.STAIRS, 1.4, { part: 7 }),
  go(4.86, 5.2, S.STAIRS, S.HALL, 1.2, { spin: 1, flip: 1, part: 5 }),
  go(5.84, 6.24, S.HALL, S.BRIDGE, 1.3, { spin: 1, flip: 1, part: 5 }),
  go(6.78, 7.18, S.BRIDGE, S.CROWD, 0.8, { part: 5 }),
  go(7.66, 8.42, S.CROWD, S.CLOUD, 1.1, { spin: 1, part: 5 }),
];
export function moveAt(T: number) {
  let m = MOVES[0];
  for (const x of MOVES) if (T >= x.at[0]) m = x;
  m.t = clamp((T - m.at[0]) / (m.at[1] - m.at[0]));
  return m;
}

/* ------------------------------------------------------------------ the sky is the verdict */
const hex = (h: string, k = 1) => { const c = new Color(h); return [c.r * k, c.g * k, c.b * k]; };
export interface Look {
  horizon: number[]; zenith: number[]; glow: number[]; glowDir: number[]; glowSize: number[]; fog: number[];
  key: number[]; keyDir: number[]; ambient: number[]; slab: number[]; no: number[]; yes: number[];
  exposure: number[]; vignette: number[]; float: number[]; wet: number[]; stamp: number[]; grain: number[]; scrim: number[];
}
const RED: Look = {
  // Image 2 Cobalt + Image 1 Queens Crimson & Venom Trace
  horizon: hex('#0a3b82'), zenith: hex('#07152e'), glow: [2.8, 0.28, 0.24], glowDir: [-0.55, 0.16, -0.82], glowSize: [6], fog: [0.012],
  key: [3.2, 1.35, 1.15], keyDir: [-0.55, 0.42, -0.6], ambient: [0.48], slab: hex('#1e2230'), no: [3.1, 0.36, 0.3], yes: [0.35, 1.35, 2.7],
  exposure: [1.06], vignette: [0.38], float: [1], wet: [1], stamp: [0.9], grain: [0.048], scrim: [0.42],
};
const ASH: Look = { ...RED,
  // Dawn Hills: Alley Brick + Amber sunrise + Webline White
  horizon: hex('#e8a87c'), zenith: hex('#2b4a86'), glow: [2.1, 1.35, 0.55], glowDir: [0.5, 0.16, -0.85], glowSize: [8], fog: [0.0098],
  key: [6.8, 5.5, 4.2], keyDir: [0.86, 0.42, 0.1], ambient: [0.36], slab: hex('#78403c'), no: [2.8, 0.52, 0.22], yes: [3.2, 2.2, 0.85],
  vignette: [0.24], float: [0], wet: [0.78], stamp: [0.35], exposure: [1.12], scrim: [0.55] };
const BAD: Look = { ...RED,
  // Shatter: Queens Crimson fire & Alley Brick rubble
  glowDir: [0.25, 0.1, -0.96], fog: [0.0185], float: [0], horizon: hex('#eb453c'), zenith: hex('#141316'), glow: [3.4, 0.55, 0.24], keyDir: [0.35, 0.3, -0.75], slab: hex('#2c2d32'), no: [3.6, 0.42, 0.26], yes: [3.1, 1.5, 0.32] };
const SPARK: Look = { ...RED,
  // Weaver: Deep Responsibility Blue storm
  horizon: hex('#2371bb'), zenith: hex('#0c1733'), glow: [3.4, 0.55, 0.45], glowDir: [0, 0.075, -1], glowSize: [20], fog: [0.014], float: [0],
  key: [2.0, 2.6, 4.2], keyDir: [0.04, 0.24, -0.95], slab: hex('#1f283a'), no: [3.1, 0.38, 0.3], yes: [0.42, 1.55, 2.95] };
const CLIMB: Look = { ...RED,
  // Multiverse Slate + Responsibility Blue
  horizon: hex('#2c2d32'), zenith: hex('#141316'), glow: [2.6, 0.42, 0.36], glowDir: [0.62, 0.3, -0.72], glowSize: [8], fog: [0.0112],
  key: [3.8, 1.4, 1.3], keyDir: [0.35, 0.62, -0.35], float: [0], ambient: [0.62], slab: hex('#2c2d32') };
const CLIMB2: Look = { ...CLIMB, horizon: hex('#eb453c'), glow: [3.2, 0.55, 0.28], fog: [0.0086], keyDir: [0.6, 0.5, 0.35] };
const HALLS: Look = { ...RED,
  // DSA Studio: Venom Trace darkness + Cobalt monitors
  horizon: hex('#153366'), zenith: hex('#141316'), glow: [0.45, 1.1, 2.1], glowDir: [0, 0.05, -1], glowSize: [10], fog: [0.0138],
  key: [0.6, 1.0, 1.8], keyDir: [0.2, 0.9, 0.3], ambient: [0.48], no: [3.0, 0.36, 0.3], yes: [0.45, 1.55, 2.85], float: [0], stamp: [0] };
const DUSK: Look = { ...RED,
  // HostelHub: Alley Brick + Amber Sunset
  horizon: hex('#eb453c'), zenith: hex('#2371bb'), glow: [3.2, 1.45, 0.55], glowDir: [0.36, 0.06, -0.93], glowSize: [12], fog: [0.0108],
  key: [4.8, 2.2, 1.4], keyDir: [0.62, 0.34, -0.5], float: [0], ambient: [0.58], slab: hex('#2c2d32') };
const NIGHT: Look = { ...RED,
  // Colgate GBS: Crisp Cosmic Night framing the 1,794-block Timeline World Tree (zero white blowout!)
  horizon: hex('#163160'), zenith: hex('#0b0c16'), glow: [0.35, 0.92, 1.85], glowSize: [8], fog: [0.0095],
  key: [1.45, 1.65, 2.35], keyDir: [0.45, 0.62, 0.55], ambient: [0.58], slab: hex('#282d3f'), float: [0], stamp: [0.35], yes: [0.45, 1.48, 2.75] };
const GREEN: Look = { ...RED,
  // Finale: Image 2 deep cobalt Responsibility Blue + Queens Crimson + Webline White KSHITIJ!
  horizon: hex('#0a3b82'), zenith: hex('#051b40'), glow: [2.8, 0.34, 0.28], glowDir: [0, 0.22, -0.98], glowSize: [6], fog: [0.0066],
  key: [2.4, 2.2, 2.6], keyDir: [-0.45, 0.6, -0.5], slab: hex('#161b26'), no: [3.0, 0.36, 0.3], yes: [0.45, 1.5, 2.85], float: [0], ambient: [0.56], vignette: [0.28], scrim: [0.34] };
const TITLE = RED;
const LOOKS: [number, Look][] = [
  [0, TITLE], [0.6, TITLE], [0.98, ASH], [1.7, ASH], [1.96, BAD], [2.7, BAD], [3.2, SPARK], [3.74, SPARK], [4.12, CLIMB], [4.5, CLIMB], [4.8, CLIMB2],
  [4.9, CLIMB2], [5.14, HALLS], [5.84, HALLS], [6.16, DUSK], [6.76, DUSK], [7.08, NIGHT], [7.6, NIGHT], [7.9, GREEN], [9.5, GREEN],
];
const KEYS = Object.keys(RED) as (keyof Look)[];
export function lookAt_(T: number, out: Look): Look {
  let i = 0;
  while (i < LOOKS.length - 2 && T > LOOKS[i + 1][0]) i++;
  const [ta, a] = LOOKS[i], [tb, b] = LOOKS[i + 1], t = smooth(ta, tb, T);
  for (const k of KEYS) { const o = out[k], p = a[k], q = b[k]; for (let j = 0; j < o.length; j++) o[j] = p[j] + (q[j] - p[j]) * t; }
  return out;
}
export const blankLook = () => structuredClone(RED);

/* ------------------------------------------------------------------ the climb */
export const climbK = (T: number) => { const u = clamp((T - 4.14) / 0.7); return (stepCount() + 3) * (1 - Math.pow(1 - u, 1.25)) * 0.999; };

/* ------------------------------------------------------------------ camera */
type Key = [T: number, pos: number[], look: number[], fov: number, tall?: { pos?: number[]; look?: number[]; fov?: number }];
export class CameraPath {
  private keys: { T: number; v: number[] }[] = [];
  constructor(aspect: number) { this.build(aspect); }
  build(aspect: number) {
    const w = wordView(aspect), e = w.eye, tall = aspect < 1;
    const K: Key[] = [
      // Screen 0: Two-World Incursion colliding across X / Y / Z axes (desktop & portrait mobile framed above title)
      [-0.2, [17.2, 7.6, 27.5], [0, 10.2, 0], 46, { pos: [13.5, 9.2, 39], look: [0, 11.4, 0], fov: 52 }],
      [0.32, [14.2, 6.8, 22.8], [0, 10.4, 0], 44, { pos: [11.5, 8.8, 34], look: [0, 11.2, 0], fov: 50 }],
      [0.62, [18.5, 4.6, 26.5], [-0.5, 8.4, -3], 40, { pos: [20, 7.2, 33], look: [-0.5, 10.5, -3], fov: 44 }],
      // Issue #1: Sweeping crane shot over the comic rooftop skyline & diagonal cable
      [1.04, [-18, 12.5, 22], [1, 7.5, -2], 42, { pos: [-22, 15, 32], look: [0, 7, -2] }],
      [1.42, [4, 14.5, 21], [0, 7.2, -3], 40, { pos: [4, 17, 30], look: [0, 6.8, -3] }],
      [1.72, [19, 11.2, 19], [-2, 8.0, -3], 40, { pos: [22, 14, 28], look: [-1, 7, -3] }],
      // Issue #2: Shattered mid-air energy vortex core
      [2.05, [-11, 5.2, 22], [0, 7.0, -4], 44],
      [2.42, [3, 7.6, 21], [0, 7.2, -4], 44],
      [2.78, [12, 6.2, 20], [0, 6.8, -4], 44],
      // Issue #3: Twin monumental angled portal gates framing the center horizon
      [3.12, [0, 5.6, 22], [0, 6.2, -6], 46, { pos: [0, 6.5, 28] }],
      [3.48, [0, 6.2, 13.5], [0, 6.8, -6], 44, { pos: [0, 7.2, 19] }],
      [3.82, [0, 6.8, 5.0], [0, 7.0, -10], 46, { pos: [0, 7.4, 10] }],
    ];
    // Issue #4: Soaring orbit up the Double-Helix Training Ascent
    K.push([3.95, [-18, 5, 14], [0, 8, -4], 48]);
    for (let T = 4.12; T <= 4.74; T += 0.08) {
      const u = clamp((T - 4.12) / 0.62);
      const ang = u * Math.PI * 1.9 - 0.6;
      const rx = Math.cos(ang) * (tall ? 26 : 20);
      const rz = Math.sin(ang) * (tall ? 26 : 20) - 4;
      const cy = 5 + u * 16;
      K.push([T, [rx, cy, rz], [0, cy + 1.5, -4], 48]);
    }
    // Issue #5: DSA Studio — 3 Floating LangGraph Reactor Islands (9, 7, 4 nodes)
    K.push(
      [5.1, [-15, 7.8, 17], [0, 5.8, -5], 44],
      [5.35, [-2, 8.6, 16], [0, 6.0, -5], 42],
      [5.62, [1.5, 7.2, 11], [0, 6.2, -6], 44],
      [5.86, [13, 7.6, 14], [0, 5.8, -5], 44]
    );
    // Issue #6: HostelHub — Dramatic rising hero shot of 5-Wing Skyscraper + Crane
    K.push(
      [6.1, [-15, 7.2, 28], [2.5, 8.8, -4], 44, { pos: [-14, 9.5, 36] }],
      [6.48, [2.0, 11.2, 31], [2.5, 9.4, -4], 44, { pos: [2.0, 13.0, 38] }],
      [6.82, [16, 13.2, 26], [2.0, 8.6, -4], 44]
    );
    // Issue #7: Colgate GBS — Responsive camera framing wide 1,794-block World Tree at ~60% of every viewport!
    const sx = treeSpanX(aspect);
    const treeFov = tall ? 54 : 48;
    const tanH = Math.tan((treeFov * Math.PI) / 360);
    const treeW = 19.2 * sx;
    const treeH = 17.2;
    const dW = treeW / ((tall ? 0.72 : 0.60) * 2 * tanH * aspect);
    const dH = treeH / (0.72 * 2 * tanH);
    const treeD = Math.min(54, Math.max(25, Math.max(dW, dH)));
    const orbX = tall ? 3.2 : 8.5;
    const tZ = -10 + treeD;
    const lookY = tall ? 7.4 : 8.6;
    K.push(
      [7.08, [-orbX, 7.2, tZ * 1.01], [0.4, lookY, -10], treeFov, { pos: [-orbX * 0.6, 8.0, tZ], look: [0, lookY, -10], fov: treeFov }],
      [7.40, [-1.4, 9.2, tZ], [0, lookY + 0.1, -10], treeFov, { pos: [0, 8.8, tZ], look: [0, lookY + 0.1, -10], fov: treeFov }],
      [7.68, [orbX, 10.6, -10 + treeD * 0.92], [-0.4, lookY + 0.1, -10], treeFov, { pos: [orbX * 0.65, 9.8, tZ * 0.96], look: [0, lookY, -10], fov: treeFov }],
      [7.86, [orbX * 1.15, 11.8, -10 + treeD * 1.02], [0, lookY - 0.3, -8.5], treeFov - 2, { fov: treeFov - 2 }]
    );
    // Screen 8: Sunrise anamorphic KSHITIJ finale!
    K.push([8.04, [15, 15, 35], [0, 7.4, -3], 40, { pos: [16, 19, 36], look: [0, 12, -3] }]);
    K.push([8.26, [9.5, e.y + 1.2, e.z - 2.5], [0, e.y - 0.4, 0], w.fov + 3, { fov: w.fov + 3 }]);
    for (const T of [8.5, 8.62, 8.8, 9.3]) K.push([T, [e.x, e.y, e.z], [0, e.y, 0], w.fov, { fov: w.fov }]);
    this.keys = K.map(([T, pos, look, fov, t]) => {
      const wideScale = aspect > 1.85 ? 0.92 : aspect >= 0.92 && aspect < 1.2 ? 1.1 : 1;
      const f = t?.fov && tall ? t.fov : tall && T < 8.4 ? fov * 1.32 : fov * wideScale;
      return { T, v: [...(tall && t?.pos ? t.pos : pos), ...(tall && t?.look ? t.look : look), f] };
    });
  }
  /** Monotone-ish cubic through the keys: no overshoot on holds, no corners on moves. */
  at(T: number, out: number[]) {
    const K = this.keys; let i = 0;
    while (i < K.length - 2 && T > K[i + 1].T) i++;
    const a = K[i], b = K[i + 1], z = K[Math.max(0, i - 1)], c = K[Math.min(K.length - 1, i + 2)];
    const h = b.T - a.T, t = clamp((T - a.T) / h), t2 = t * t, t3 = t2 * t;
    for (let j = 0; j < 7; j++) {
      const d = (b.v[j] - a.v[j]) / h, d0 = i ? (a.v[j] - z.v[j]) / (a.T - z.T) : d, d1 = c === b ? d : (c.v[j] - b.v[j]) / (c.T - b.T);
      const slope = (m: number, n: number) => (m * n <= 0 ? 0 : (2 * m * n) / (m + n));
      const m0 = slope(d0, d) * h, m1 = slope(d, d1) * h;
      out[j] = (2 * t3 - 3 * t2 + 1) * a.v[j] + (t3 - 2 * t2 + t) * m0 + (-2 * t3 + 3 * t2) * b.v[j] + (t3 - t2) * m1;
    }
    return out;
  }
}

/* ------------------------------------------------------------------ power, wave, alignment */
export const CUT: [number, number] = [5.5, 5.74];                       // the power is out between these two
export function powerAt(T: number) {
  if (T < 4.9) return 1;
  if (T < CUT[0]) return smooth(4.98, 5.16, T);
  if (T < CUT[1]) return 0;
  return clamp((T - CUT[1]) / 0.09);
}
export const isCut = (T: number) => T >= CUT[0] && T < CUT[1];
export const waveAt = (T: number) => (T < 7.6 ? 0 : Math.pow(clamp((T - 7.6) / 0.34), 1.6) * 90);
export const flatAt = (T: number) => smooth(8.4, 8.52, T);

/* ------------------------------------------------------------------ three lights: one person, then three */
const mixV = (a: Vector3, b: Vector3, t: number) => a.lerp(b, t);
export interface Lamp { pos: Vector3; on: number }
const tmp = new Vector3();
const side = [0, -1.5, 1.45], ahead = [0, -1.1, -0.5], at = new Vector3();
const HX = [0.12, -1.02, 1.3], HY = [1.72, 1.62, 1.66], HZ = [-3.4, -3.0, -3.1], BX = [0, -0.9, 0.85], PX = [0.05, -6, 7], PZ = [0.2, -14, -9], EX = [0, -1, 1.05], EZ = [12, 11.4, 11.7];
const SPOTS: [number, Vector3][] = [
  [0.9, new Vector3(9, 0.5, 11)],
  [2.0, new Vector3(-1, 1.2, 4)],
  [2.7, new Vector3(1.6, 0.5, 1)],
  [3.4, new Vector3(0, 0.55, -1)],
  [3.95, new Vector3(0, 0.6, 8)],
];
/** `narrow`: a phone held upright. The three stay closer together there, and a step higher, so all of them are in the frame. */
export function lampsAt(T: number, time: number, out: Lamp[], narrow = false) {
  for (let i = 0; i < 3; i++) {
    const L = out[i], friend = i > 0;
    const k = climbK(T) + ahead[i] * (1 - 0.6 * smooth(4.5, 4.75, T)) + (narrow ? 1.1 : 0);
    const p = at.copy(SPOTS[0][1]);
    for (let s = 1; s < SPOTS.length; s++) mixV(p, SPOTS[s][1], smooth(SPOTS[s - 1][0], SPOTS[s][0], T));
    stairAt(Math.max(0, k), tmp, side[i] * (narrow ? 0.52 : 1)); tmp.y += 0.55 + Math.abs(Math.sin(k * Math.PI)) * 0.12;
    mixV(p, tmp, smooth(3.95, 4.18, T));
    mixV(p, tmp.set(HX[i], HY[i], HZ[i]), smooth(4.86, 5.16, T));
    mixV(p, tmp.set(BX[i], BRIDGE_Y + 0.75, 6 - (T - 6.1) * 62 + ahead[i] * 1.3), smooth(5.84, 6.12, T));
    mixV(p, tmp.set(PX[i], 1.9, PZ[i]), smooth(6.84, 7.1, T));
    mixV(p, tmp.set(EX[i], 0.5, EZ[i]), smooth(7.75, 8.2, T));
    L.pos.copy(p);
    const joined = smooth(4.36, 4.5, T) * (1 - smooth(6.8, 6.95, T)) + smooth(8.0, 8.3, T);
    const alone = 1 - smooth(6.95, 7.1, T) + smooth(7.8, 8.1, T);
    L.on = (friend ? joined : alone) * (0.9 + 0.1 * Math.sin(time * (1.3 + i * 0.37) + i * 2));
  }
}
export const HALL_FRONT = HALL.z0;
