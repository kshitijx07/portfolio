import { Matrix4, Quaternion, Vector3, Euler } from 'three';
import type { Record_ } from './data';

/**
 * 100% ORIGINAL COMIC-MOVIE 3D FORMATIONS FOR KSHITIJ (1,794 bevelled slabs):
 *   0 CLOUD      — Anamorphic "KSHITIJ" wordmark (oblique hero opening & sunrise finale)
 *   1 HOUSE      — Issue #1: Stepped city rooftops & twin dawn water towers (Satara → Pune)
 *   2 RUIN       — Issue #2: Suspended shattered energy-core vortex (The Shatter / Overload)
 *   3 TOWERS     — Issue #3: Twin angled monumental portal gates (Cloud & GenAI)
 *   4 STAIRS     — Issue #4: Soaring double-helix training ascent (LeetCode & GitHub climb)
 *   5 HALL       — Issue #5: Three floating LangGraph reactor islands (9 / 7 / 4 nodes)
 *   6 BRIDGE     — Issue #6: Five-wing HostelHub skyscraper cluster + crane (AWS EKS 2→5)
 *   7 CROWD      — Issue #7: High-speed perspective tunnel of racing gates (17.3s → 6.9s)
 *   8 INCURSION  — Opening: Two colliding fractured 3D worlds across X / Y / Z axes
 */
export const S = { CLOUD: 0, HOUSE: 1, RUIN: 2, TOWERS: 3, STAIRS: 4, HALL: 5, BRIDGE: 6, CROWD: 7, INCURSION: 8 } as const;
export const STATE_COUNT = 9;

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ------------------------------------------------------------------ shared helpers for camera & lights */
let climb: number[] = [0];
export const stepCount = () => Math.max(1, climb.length - 1);
export const heightOf = (rating: number) => Math.max(0, ((rating - 300) / 1300) * 22);

/** Point along the rising double-helix training ramp. */
export function stairAt(k: number, out = new Vector3(), side = 0) {
  const maxK = Math.max(1, stepCount());
  const u = clamp01(k / maxK);
  const angle = u * Math.PI * 3.1 - 0.8;
  const r = 10.5 - side;
  const y = 1.2 + u * 21.5;
  return out.set(Math.cos(angle) * r, y, Math.sin(angle) * r - 4);
}
export const stairYaw = (k: number) => (k / Math.max(1, stepCount())) * Math.PI * 3.1;

export const BRIDGE_Y = 8.4;
export const HALL = { cols: 39, rows: 46, dx: 2.35, dz: 2.7, z0: 22 };

/* ------------------------------------------------------------------ anamorphic "KSHITIJ" word */
const W = 9, H = 22, K = 3;
const GLYPH: Record<string, number[][]> = {
  K: [[0, 0, K, 22], [6, 0, K, 8], [3, 8, 3, 4], [6, 12, K, 10], [3, 10, 2, 2]],
  S: [[0, 0, 9, 3], [0, 3, K, 7], [0, 9, 9, 3], [6, 12, K, 7], [0, 19, 9, 3]],
  H: [[0, 0, K, 22], [6, 0, K, 22], [3, 9, 3, 4]],
  I: [[0, 0, 9, 3], [3, 3, K, 16], [0, 19, 9, 3]],
  T: [[0, 0, 9, 3], [3, 3, K, 19]],
  J: [[6, 0, K, 19], [0, 15, K, 4], [0, 19, 9, 3]],
};
const GAP_X = 2, GAP_Y = 4;

export interface WordView { eye: Vector3; dist: number; fov: number; lines: string[] }
export function wordView(aspect: number): WordView {
  const tall = aspect < 0.92;
  const square = aspect >= 0.92 && aspect < 1.2;
  const wide = aspect > 1.85;
  const fov = tall ? 48 : square ? 40 : wide ? 31 : 34;
  const dist = tall ? 42 : square ? 42 : wide ? 44 : 40;
  return {
    fov,
    dist,
    lines: tall ? ['KSHI', 'TIJ'] : ['KSHITIJ'],
    eye: new Vector3(0, tall ? 17 : square ? 12.2 : 10.5, dist),
  };
}

function wordCells(lines: string[]) {
  const cells: [number, number][] = [];
  const cols = Math.max(...lines.map((l) => l.length)) * (W + GAP_X) - GAP_X;
  const rows = lines.length * (H + GAP_Y) - GAP_Y;
  lines.forEach((line, li) => [...line].forEach((ch, ci) => {
    const seen = new Set<number>();
    for (const [x, y, w, h] of GLYPH[ch]) for (let i = x; i < x + w; i++) for (let j = y; j < y + h; j++) seen.add(j * 100 + i);
    for (const v of seen) cells.push([ci * (W + GAP_X) + (v % 100) + 0.5 - cols / 2, rows / 2 - (li * (H + GAP_Y) + Math.floor(v / 100) + 0.5)]);
  }));
  return { cells, cols, rows };
}

/* ------------------------------------------------------------------ layouts */
export class Layouts {
  readonly n: number;
  readonly data: Float32Array;
  readonly ok: Uint8Array;
  constructor(readonly rec: Record_, aspect: number) {
    this.n = rec.s.length;
    this.data = new Float32Array(this.n * 4 * 3 * STATE_COUNT);
    this.ok = Uint8Array.from(rec.s, (x) => (x[0] === 0 ? 1 : 0));
    climb = [0, ...rec.c.map((c) => heightOf(c[1]))];
    this.rooftops();     // S.HOUSE (1)
    this.vortexCore();   // S.RUIN (2)
    this.portalGates();  // S.TOWERS (3)
    this.doubleHelix();  // S.STAIRS (4)
    this.langGraph();    // S.HALL (5)
    this.hostelCity();   // S.BRIDGE (6)
    this.speedTunnel();      // S.CROWD (7)
    this.incursionWorlds();  // S.INCURSION (8)
    this.cloud(aspect);      // S.CLOUD (0)
  }

  private set(state: number, i: number, p: Vector3 | number[], q: Quaternion, h: number[], delay: number, glow = 0) {
    const P = Array.isArray(p) ? p : [p.x, p.y, p.z];
    const row = this.n * 4, at = state * 3 * row + i * 4;
    this.data.set([P[0], P[1], P[2], glow], at);
    this.data.set([q.x, q.y, q.z, q.w], at + row);
    this.data.set([h[0], h[1], h[2], delay], at + row * 2);
  }
  get(state: number, i: number, p: Vector3, q: Quaternion, h: Vector3) {
    const row = this.n * 4, at = state * 3 * row + i * 4, d = this.data;
    p.set(d[at], d[at + 1], d[at + 2]);
    q.set(d[at + row], d[at + row + 1], d[at + row + 2], d[at + row + 3]);
    h.set(d[at + row * 2], d[at + row * 2 + 1], d[at + row * 2 + 2]);
    return d[at + row * 2 + 3]; // morph delay (b2.w)
  }

  private shuffled(r: () => number, n: number) {
    const o = Array.from({ length: n }, (_, i) => i);
    for (let i = n - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [o[i], o[j]] = [o[j], o[i]];
    }
    return o;
  }

  private flow(state: number, slabs: number[], places: number[][], bands: number) {
    const d = this.data, row = state * 3 * this.n * 4, out = new Array<number>(places.length), per = Math.ceil(places.length / bands);
    const src = slabs.slice().sort((a, b) => d[row + b * 4 + 2] - d[row + a * 4 + 2]);
    const dst = places.map((_, j) => j).sort((a, b) => places[b][2] - places[a][2]);
    for (let k = 0; k < dst.length; k += per) {
      const s = src.slice(k, k + per).sort((a, b) => d[row + a * 4] - d[row + b * 4]);
      dst.slice(k, k + per).sort((a, b) => places[a][0] - places[b][0]).forEach((j, m) => { out[j] = s[m]; });
    }
    return out;
  }

  /** State 0: Anamorphic "KSHITIJ" wordmark. */
  cloud(aspect: number) {
    const v = wordView(aspect), r = rng(8), { cells, cols } = wordCells(v.lines);
    const frameW = 2 * v.dist * Math.tan((v.fov * Math.PI) / 360) * aspect;
    const cell = (frameW * (aspect < 1 ? 0.84 : 0.8)) / cols;
    const m = new Matrix4(), up = new Vector3(0, 1, 0), p = new Vector3(), q = new Quaternion(), e = new Euler();
    const order = this.shuffled(r, cells.length), all = Array.from({ length: this.n }, (_, i) => i);
    const ink: { p: number[]; q: Quaternion; h: number[] }[] = [], litter: typeof ink = [];
    let a = 0;
    for (let i = 0; i < this.n; i++) {
      if (this.ok[i]) {
        const twin = a >= cells.length;
        const [cx, cy] = cells[twin ? a - cells.length : order[a]];
        const k = twin ? 1.9 + r() * 0.3 : 0.45 + Math.pow(r(), 1.25) * 1.35;
        a++;
        p.set(cx * cell, v.eye.y + cy * cell, 0).sub(v.eye).multiplyScalar(k).add(v.eye);
        m.lookAt(v.eye, p, up); q.setFromRotationMatrix(m);
        const half = cell * k * (twin ? 0.4 : 0.482);
        ink.push({ p: [p.x, p.y, p.z], q: q.clone(), h: [half, half, cell * (0.25 + Math.pow(r(), 3) * 5) * k] });
      } else {
        const z = 26 - Math.pow(r(), 0.8) * 74, x = (r() - 0.5) * (30 + (26 - z) * 1.1);
        const h = [0.35 + r() * 0.75, 0.3 + r() * 0.5, 0.09 + r() * 0.12];
        q.setFromEuler(e.set(-Math.PI / 2 + (r() - 0.5) * 0.5, (r() - 0.5) * 0.4, r() * 6.28));
        litter.push({ p: [x, h[2] + r() * r() * 0.8, z], q: q.clone(), h });
      }
    }
    for (const [set, ok] of [[ink, 1], [litter, 0]] as const) {
      const who = this.flow(S.CROWD, all.filter((i) => this.ok[i] === ok), set.map((x) => x.p), 12);
      set.forEach((x, j) => {
        if (who[j] === undefined) return;
        this.set(S.CLOUD, who[j], x.p, x.q, x.h, r() * 0.65);
      });
    }
  }

  /** State 1 — Issue #1: Comic Rooftop Skyline & Twin Water Towers (Satara → Pune). */
  private rooftops() {
    const r = rng(101), q = new Quaternion(), e = new Euler();
    const parts: { p: number[]; q: Quaternion; h: number[]; glow: number; d: number }[] = [];

    const buildings = [
      { x: -12, z: -2, w: 6, d: 6, h: 11 },
      { x: -4.2, z: 2, w: 5.5, d: 5, h: 7.5 },
      { x: 4.5, z: -1, w: 7, d: 6.5, h: 13 },
      { x: 13.5, z: 1, w: 5, d: 5, h: 9.2 },
      { x: -1.5, z: -12, w: 9, d: 6, h: 15.5 },
      { x: 10.5, z: -13, w: 6.5, d: 6, h: 12 },
      { x: -15, z: -12, w: 6, d: 6, h: 10 },
    ];
    for (const b of buildings) {
      const cols = Math.max(3, Math.round(b.w / 1.1));
      const rows = Math.max(4, Math.round(b.h / 1.05));
      for (let y = 0; y < rows; y++) {
        for (let cx = 0; cx < cols; cx++) {
          const px = b.x + (cx / Math.max(1, cols - 1) - 0.5) * b.w;
          const pz = b.z + b.d / 2;
          const lit = y > 0 && (cx + y) % 3 === 0;
          parts.push({ p: [px, y * 1.05 + 0.55, pz], q: q.clone(), h: [0.56, 0.48, 0.35], glow: lit ? 1 : 0, d: y / rows });
          // Side facade slabs for 3D depth
          if (cx === 0 || cx === cols - 1) {
            parts.push({ p: [px, y * 1.05 + 0.55, b.z - b.d / 2], q: q.clone(), h: [0.56, 0.48, 0.35], glow: 0, d: y / rows });
          }
        }
      }
      // Roof parapet
      parts.push({ p: [b.x, b.h + 0.4, b.z], q: new Quaternion(), h: [b.w * 0.52, 0.25, b.d * 0.52], glow: 0.35, d: 0.9 });
    }
    // Diagonal skyline zipline / cable spanning rooftops
    for (let k = 0; k < 44; k++) {
      const t = k / 43;
      const x = -12 + t * 25.5;
      const y = 11.4 + t * 2.2 - Math.sin(t * Math.PI) * 1.9;
      const z = -2 + t * 3;
      parts.push({ p: [x, y, z], q: new Quaternion().setFromEuler(e.set(0, 0, -0.08 + Math.cos(t * Math.PI) * 0.14)), h: [0.42, 0.08, 0.08], glow: 1, d: t });
    }
    // Ground blocks
    while (parts.length < this.n) {
      parts.push({ p: [(r() - 0.5) * 48, 0.18, (r() - 0.5) * 34 - 4], q: q.clone(), h: [0.7 + r() * 0.7, 0.16, 0.7 + r() * 0.7], glow: r() > 0.85 ? 0.6 : 0, d: r() * 0.4 });
    }
    const order = this.shuffled(r, this.n);
    parts.slice(0, this.n).forEach((x, j) => this.set(S.HOUSE, order[j], x.p, x.q, x.h, x.d, x.glow));
  }

  /** State 2 — Issue #2: Shattered Mid-Air Energy Vortex (Exploded Comic Core!). */
  private vortexCore() {
    const r = rng(202), q = new Quaternion(), e = new Euler();
    for (let i = 0; i < this.n; i++) {
      const ring = i < 650;
      if (ring) {
        // Two tilted fractured orbital rings ripping apart around a bright hollow center
        const band = i % 2;
        const a = (i / 650) * Math.PI * 2 * 3 + r() * 0.15;
        const rad = 5.5 + (r() - 0.5) * 2.8 + Math.pow(r(), 2) * 5;
        const tilt = band === 0 ? 0.55 : -0.68;
        const x = Math.cos(a) * rad;
        const y0 = Math.sin(a) * rad * 0.35;
        const z0 = Math.sin(a) * rad;
        const y = 7.4 + y0 * Math.cos(tilt) - z0 * Math.sin(tilt) * 0.6;
        const z = -4 + z0 * Math.cos(tilt) + y0 * Math.sin(tilt);
        q.setFromEuler(e.set(r() * 3.14, a, r() * 3.14));
        const sz = 0.25 + r() * 0.55;
        this.set(S.RUIN, i, [x, Math.max(0.4, y), z], q, [sz * 1.6, sz * 0.45, sz * 0.32], r() * 0.5, r() > 0.35 ? 1 : 0.25);
      } else {
        // Blasted kinetic radial shards flying outward
        const theta = r() * Math.PI * 2;
        const phi = Math.acos(2 * r() - 1);
        const rad = 8.5 + Math.pow(r(), 1.2) * 24;
        const x = Math.sin(phi) * Math.cos(theta) * rad;
        const y = Math.max(0.3, 6.8 + Math.cos(phi) * rad * 0.72);
        const z = -4 + Math.sin(phi) * Math.sin(theta) * rad * 0.8;
        q.setFromEuler(e.set(phi, theta, r() * 3.14));
        const sz = 0.35 + r() * 0.75;
        this.set(S.RUIN, i, [x, y, z], q, [sz * 0.5, sz * 0.3, sz * 1.9], 0.2 + r() * 0.7, r() > 0.68 ? 1 : 0.08);
      }
    }
  }

  /** State 3 — Issue #3: Twin Angled Monumental Portal Gates (Cloud & GenAI). */
  private portalGates() {
    const r = rng(303), q = new Quaternion(), e = new Euler();
    const parts: { p: number[]; q: Quaternion; h: number[]; glow: number; d: number }[] = [];

    for (const [gx, tilt, gz] of [[-7.2, 0.2, -5], [7.2, -0.2, -5]] as const) {
      // Giant angular arch made of thick interlocking monolith slabs
      for (let k = 0; k <= 44; k++) {
        const a = (k / 44) * Math.PI;
        const px = gx + Math.cos(a) * 4.5;
        const py = 1.2 + Math.sin(a) * 11.5;
        for (let ring = 0; ring < 6; ring++) {
          const offX = (r() - 0.5) * 1.1;
          const offZ = (r() - 0.5) * 2.2;
          q.setFromEuler(e.set(0, tilt, a - Math.PI / 2));
          parts.push({ p: [px + offX, py, gz + offZ], q: q.clone(), h: [0.65, 0.42, 0.62], glow: ring === 0 ? 1 : 0.15, d: k / 44 });
        }
      }
    }
    // Glowing horizon runway between the twin gates
    for (let z = 18; z >= -26; z -= 1.2) {
      for (const sx of [-2.4, 0, 2.4]) {
        parts.push({ p: [sx, 0.18, z], q: new Quaternion(), h: [0.9, 0.12, 0.46], glow: sx === 0 ? 0.9 : 0.25, d: clamp01((18 - z) / 44) });
      }
    }
    while (parts.length < this.n) {
      parts.push({ p: [(r() - 0.5) * 44, 0.18 + r() * r() * 14, (r() - 0.5) * 34 - 8], q: q.setFromEuler(e.set(0, r() * 6.28, 0)).clone(), h: [0.42, 0.18, 0.72], glow: r() > 0.72 ? 1 : 0, d: r() });
    }
    const order = this.shuffled(r, this.n);
    parts.slice(0, this.n).forEach((x, j) => this.set(S.TOWERS, order[j], x.p, x.q, x.h, x.d, x.glow));
  }

  /** State 4 — Issue #4: Soaring Double-Helix Ascent (LeetCode 279 / GitHub 40). */
  private doubleHelix() {
    const r = rng(404), q = new Quaternion(), e = new Euler();
    const parts: { p: number[]; q: Quaternion; h: number[]; glow: number; d: number }[] = [];
    const maxK = Math.max(1, stepCount());

    const rungs = 640;
    for (let i = 0; i < rungs; i++) {
      const u = i / (rungs - 1);
      const a = u * Math.PI * 3.1 - 0.8;
      const rad = 10.5;
      const y = 1.0 + u * 21.5;
      const strand = i % 2 === 0 ? 1 : -1;
      const px = Math.cos(a) * rad * strand;
      const pz = Math.sin(a) * rad * strand - 4;
      q.setFromEuler(e.set(0, -a, 0));
      parts.push({ p: [px, y, pz], q: q.clone(), h: [1.05, 0.24, 0.55], glow: 1, d: u });
      // Cross-rung connector bar
      if (i % 8 === 0) {
        for (let b = -4; b <= 4; b++) {
          const t = b / 4;
          parts.push({ p: [px * t, y, -4 + (pz + 4) * t], q: q.clone(), h: [0.55, 0.14, 0.24], glow: b === 0 ? 1 : 0.3, d: u });
        }
      }
    }
    // Central vertical glowing energy spine
    for (let s = 0; s < 220; s++) {
      const u = s / 219;
      parts.push({ p: [(r() - 0.5) * 0.9, 0.8 + u * 23, -4 + (r() - 0.5) * 0.9], q: new Quaternion(), h: [0.28, 0.48, 0.28], glow: 1, d: u });
    }
    // Orbital milestone slabs referencing stepCount()
    for (let m = 0; m < maxK * 14 && parts.length < this.n; m++) {
      const k = (m / 14) % maxK;
      const pt = stairAt(k, new Vector3(), (r() - 0.5) * 5.5);
      parts.push({ p: [pt.x, pt.y - 0.8, pt.z], q: new Quaternion().setFromEuler(e.set(0, r() * 6.28, 0)), h: [0.45, 0.18, 0.45], glow: r() > 0.6 ? 0.8 : 0, d: k / maxK });
    }
    while (parts.length < this.n) {
      parts.push({ p: [(r() - 0.5) * 44, 0.2 + r() * 2, (r() - 0.5) * 34 - 4], q: new Quaternion(), h: [0.65, 0.15, 0.65], glow: 0, d: r() });
    }
    const order = this.shuffled(r, this.n);
    parts.slice(0, this.n).forEach((x, j) => this.set(S.STAIRS, order[j], x.p, x.q, x.h, x.d, x.glow));
  }

  /** State 5 — Issue #5: DSA Studio — Three Floating LangGraph Reactor Islands (9, 7, 4 nodes). */
  private langGraph() {
    const r = rng(505), q = new Quaternion(), e = new Euler();
    const parts: { p: number[]; q: Quaternion; h: number[]; glow: number; d: number }[] = [];

    const islands = [
      { cx: -9.5, cy: 5.5, cz: -4, nodes: 9, rad: 4.1 }, // 9-node Swarm
      { cx: 0,    cy: 7.4, cz: -9, nodes: 7, rad: 3.4 }, // 7-node Coach
      { cx: 9.8,  cy: 5.2, cz: -3, nodes: 4, rad: 2.6 }, // 4-node Brief
    ];
    for (const isl of islands) {
      for (let n = 0; n < isl.nodes; n++) {
        const a = (n / isl.nodes) * Math.PI * 2;
        const nx = n === 0 ? isl.cx : isl.cx + Math.cos(a) * isl.rad;
        const ny = n === 0 ? isl.cy + 0.6 : isl.cy + Math.sin(a * 2) * 0.9;
        const nz = n === 0 ? isl.cz : isl.cz + Math.sin(a) * isl.rad * 0.72;
        // Dense reactor cube cluster per node
        for (let b = 0; b < 36; b++) {
          q.setFromEuler(e.set(0, r() * 0.15, 0));
          parts.push({
            p: [nx + (r() - 0.5) * 1.35, ny + (r() - 0.5) * 1.15, nz + (r() - 0.5) * 1.35],
            q: q.clone(),
            h: [0.34, 0.28, 0.34],
            glow: b < 14 ? 1 : 0.2,
            d: clamp01((isl.cz + 14) / 20),
          });
        }
      }
    }
    // Floating laser interconnect links between the 3 islands
    for (let k = 0; k < 60; k++) {
      const t = k / 59;
      parts.push({ p: [-9.5 + t * 9.5, 5.5 + t * 1.9 + Math.sin(t * Math.PI) * 1.5, -4 - t * 5], q: new Quaternion(), h: [0.22, 0.14, 0.14], glow: 1, d: 0.4 + t * 0.3 });
      parts.push({ p: [t * 9.8, 7.4 - t * 2.2 + Math.sin(t * Math.PI) * 1.5, -9 + t * 6], q: new Quaternion(), h: [0.22, 0.14, 0.14], glow: 1, d: 0.4 + t * 0.3 });
    }
    while (parts.length < this.n) {
      const x = (r() - 0.5) * 46, z = (r() - 0.5) * 32 - 6;
      parts.push({ p: [x, 0.22 + r() * 0.6, z], q: new Quaternion(), h: [0.65, 0.16, 0.65], glow: r() > 0.78 ? 1 : 0, d: r() });
    }
    const order = this.shuffled(r, this.n);
    parts.slice(0, this.n).forEach((x, j) => this.set(S.HALL, order[j], x.p, x.q, x.h, x.d, x.glow));
  }

  /** State 6 — Issue #6: HostelHub — 5-Wing Skyscraper Cluster & Crane (AWS EKS HPA 2→5). */
  private hostelCity() {
    const r = rng(606), q = new Quaternion();
    const parts: { p: number[]; q: Quaternion; h: number[]; glow: number; d: number }[] = [];

    const wingX = [-8.4, -4.2, 0, 4.2, 8.4];
    wingX.forEach((wx, wIdx) => {
      const floors = 9 + (wIdx % 2 === 0 ? 3 : 1);
      for (let f = 0; f < floors; f++) {
        for (let sx = -1; sx <= 1; sx++) {
          for (let sz = -1; sz <= 1; sz++) {
            if (sx === 0 && sz === 0) continue;
            const win = f > 0 && sz === 1 && sx !== 0;
            parts.push({
              p: [wx + sx * 1.0, 0.7 + f * 1.12, sz * 1.0 - 4],
              q: q.clone(),
              h: [0.46, 0.52, 0.46],
              glow: win || f === floors - 1 ? 1 : 0.08,
              d: wIdx < 2 ? f * 0.04 : 0.25 + (wIdx - 2) * 0.2 + f * 0.02,
            });
          }
        }
      }
    });
    // Soaring articulated crane
    for (let y = 0; y < 18; y++) parts.push({ p: [13.2, 0.7 + y * 1.0, -3], q: q.clone(), h: [0.44, 0.48, 0.44], glow: 0.9, d: y * 0.03 });
    for (let x = -9; x <= 6; x++) parts.push({ p: [13.2 + x * 0.96, 18.8, -3], q: q.clone(), h: [0.45, 0.34, 0.34], glow: 1, d: 0.65 });

    while (parts.length < this.n) {
      parts.push({ p: [(r() - 0.5) * 48, 0.16, (r() - 0.5) * 30 - 4], q: q.clone(), h: [0.7, 0.16, 0.7], glow: 0, d: r() * 0.3 });
    }
    const order = this.shuffled(r, this.n);
    parts.slice(0, this.n).forEach((x, j) => this.set(S.BRIDGE, order[j], x.p, x.q, x.h, clamp01(x.d), x.glow));
  }

  /** State 7 — Issue #7: Colgate GBS — High-Speed Perspective Tunnel of Racing Gates (17.3s → 6.9s). */
  private speedTunnel() {
    const r = rng(707), q = new Quaternion(), e = new Euler();
    const parts: { p: number[]; q: Quaternion; h: number[]; glow: number; d: number }[] = [];

    const gates = 26;
    for (let g = 0; g < gates; g++) {
      const z = 18 - g * 3.1;
      const rad = 5.4 + (g % 3) * 0.45;
      for (let k = 0; k < 44; k++) {
        const a = (k / 44) * Math.PI * 2;
        const x = Math.cos(a) * rad;
        const y = 4.6 + Math.sin(a) * rad * 0.68;
        if (y < 0.3) continue;
        q.setFromEuler(e.set(0, 0, a));
        parts.push({ p: [x, y, z], q: q.clone(), h: [0.28, 0.65, 0.32], glow: k % 4 === 0 ? 1 : 0.25, d: g / gates });
      }
    }
    // Dual speed lanes down the center
    for (let z = 20; z >= -60; z -= 1.0) {
      parts.push({ p: [-1.4, 0.35, z], q: new Quaternion(), h: [0.26, 0.14, 0.45], glow: 1, d: clamp01((20 - z) / 80) });
      parts.push({ p: [1.4, 0.35, z], q: new Quaternion(), h: [0.26, 0.14, 0.45], glow: 1, d: clamp01((20 - z) / 80) });
    }
    while (parts.length < this.n) {
      const side = r() < 0.5 ? -1 : 1;
      parts.push({ p: [side * (7.5 + r() * 16), 0.2 + r() * 8, 18 - r() * 78], q: new Quaternion(), h: [0.3, 0.22, 1.4], glow: r() > 0.55 ? 1 : 0, d: r() });
    }
    const order = this.shuffled(r, this.n);
    parts.slice(0, this.n).forEach((x, j) => this.set(S.CROWD, order[j], x.p, x.q, x.h, x.d, x.glow));
  }

  /**
   * State 8 — Opening Two-World Incursion (1,794 slabs colliding across X / Y / Z axes):
   *   0..679     World A (upper-left-front): fractured Fibonacci sphere shell + protruding city spires
   *   680..1359  World B (lower-right-back): counter-tilted hemisphere shell + broken orbital ring
   *   1360..end  Fault seam & radial impact shards exploding outward from (0, 10.6, 0)
   */
  private incursionWorlds() {
    const r = rng(808);
    const q = new Quaternion();
    const up = new Vector3(0, 1, 0);
    const nVec = new Vector3();
    const core = new Vector3(0, 10.6, 0);

    // Axis perpendicular to the collision plane between World A and World B
    const wACenter = new Vector3(-6.4, 13.4, 2.6);
    const wBCenter = new Vector3(6.4, 7.8, -2.6);
    const tiltA = new Quaternion().setFromEuler(new Euler(0.35, -0.45, 0.25));
    const tiltB = new Quaternion().setFromEuler(new Euler(-0.28, 0.52, -0.34));

    const worldACount = 680;
    const worldBCount = 680;

    // 1) World A — Fibonacci curved tectonic crust plates + outward planetary city towers
    for (let i = 0; i < worldACount; i++) {
      const isSpire = i >= 500;
      const idx = isSpire ? i - 500 : i;
      const total = isSpire ? 180 : 500;
      const y = 1 - (idx / (total - 1)) * 2;
      const radXY = Math.sqrt(Math.max(0, 1 - y * y));
      const th = idx * 2.3999632;
      nVec.set(Math.cos(th) * radXY, y, Math.sin(th) * radXY).applyQuaternion(tiltA).normalize();

      // Carve a slight flat/jagged crush bias on the face pointing straight at World B
      const toB = core.clone().sub(wACenter).normalize();
      const faceDot = nVec.dot(toB);
      const R = (isSpire ? 5.65 : 4.85) + (r() - 0.5) * 0.55 - Math.max(0, faceDot - 0.4) * 0.9;
      const px = wACenter.x + nVec.x * R;
      const py = Math.max(0.8, wACenter.y + nVec.y * R);
      const pz = wACenter.z + nVec.z * R;

      q.setFromUnitVectors(up, nVec);
      if (isSpire) {
        const hLen = 0.55 + r() * 1.15;
        this.set(S.INCURSION, i, [px, py, pz], q, [0.22 + r() * 0.14, hLen, 0.22 + r() * 0.14], r() * 0.5, faceDot > 0.35 || r() > 0.72 ? 1 : 0.16);
      } else {
        const sz = 0.46 + r() * 0.38;
        this.set(S.INCURSION, i, [px, py, pz], q, [sz, 0.16 + r() * 0.1, sz * (0.7 + r() * 0.6)], r() * 0.5, faceDot > 0.5 ? 0.95 : r() > 0.84 ? 0.7 : 0.08);
      }
    }

    // 2) World B — counter-tilted fractured hemisphere + broken planetary ring arc
    for (let j = 0; j < worldBCount; j++) {
      const i = worldACount + j;
      const isRing = j >= 470;
      if (!isRing) {
        const y = 1 - (j / 469) * 2;
        const radXY = Math.sqrt(Math.max(0, 1 - y * y));
        const th = j * 2.3999632 + 1.1;
        nVec.set(Math.cos(th) * radXY, y, Math.sin(th) * radXY).applyQuaternion(tiltB).normalize();
        const toA = core.clone().sub(wBCenter).normalize();
        const faceDot = nVec.dot(toA);
        const R = 4.95 + (r() - 0.5) * 0.65 - Math.max(0, faceDot - 0.38) * 1.0;
        const px = wBCenter.x + nVec.x * R;
        const py = Math.max(0.8, wBCenter.y + nVec.y * R);
        const pz = wBCenter.z + nVec.z * R;
        q.setFromUnitVectors(up, nVec);
        const sz = 0.44 + r() * 0.42;
        this.set(S.INCURSION, i, [px, py, pz], q, [sz, 0.17 + r() * 0.12, sz * (0.65 + r() * 0.6)], 0.1 + r() * 0.5, faceDot > 0.45 ? 1 : r() > 0.82 ? 0.78 : 0.1);
      } else {
        // Broken diagonal planetary ring wrapping World B
        const rk = j - 470;
        const a = (rk / 210) * Math.PI * 1.82 + 0.3;
        const rad = 6.9 + (r() - 0.5) * 1.7;
        nVec.set(Math.cos(a), (r() - 0.5) * 0.14, Math.sin(a)).applyQuaternion(tiltB);
        const px = wBCenter.x + nVec.x * rad;
        const py = Math.max(0.8, wBCenter.y + nVec.y * rad);
        const pz = wBCenter.z + nVec.z * rad;
        q.setFromEuler(new Euler(r() * 0.5, -a, r() * 0.5));
        this.set(S.INCURSION, i, [px, py, pz], q, [0.55 + r() * 0.35, 0.11, 0.24 + r() * 0.16], 0.2 + r() * 0.5, r() > 0.58 ? 0.92 : 0.22);
      }
    }

    // 3) Collision Fault Seam & Exploding 3D Radial Impact Debris (all remaining slabs)
    const seamAxis = wBCenter.clone().sub(wACenter).normalize();
    const seamQ = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), seamAxis);
    for (let i = worldACount + worldBCount; i < this.n; i++) {
      const k = i - (worldACount + worldBCount);
      const isCrushRing = k < 170;
      if (isCrushRing) {
        const a = (k / 170) * Math.PI * 2 + r() * 0.15;
        const rad = 2.6 + r() * 2.4;
        nVec.set(Math.cos(a) * rad, Math.sin(a) * rad, (r() - 0.5) * 0.7).applyQuaternion(seamQ);
        q.setFromEuler(new Euler(r() * 3.14, r() * 3.14, a));
        this.set(S.INCURSION, i, [core.x + nVec.x, Math.max(0.6, core.y + nVec.y), core.z + nVec.z], q, [0.22 + r() * 0.28, 0.12 + r() * 0.16, 0.65 + r() * 0.65], r() * 0.4, 1);
      } else {
        // Jagged debris blasted across ALL X / Y / Z directions from the impact seam
        const theta = r() * Math.PI * 2;
        const phi = Math.acos(2 * r() - 1);
        const rad = 3.2 + Math.pow(r(), 1.15) * 14.5;
        const px = core.x + Math.sin(phi) * Math.cos(theta) * rad;
        const py = Math.max(0.4, core.y + Math.cos(phi) * rad * 0.78);
        const pz = core.z + Math.sin(phi) * Math.sin(theta) * rad * 0.9;
        q.setFromEuler(new Euler(phi + r(), theta + r(), r() * 3.14));
        const sz = 0.22 + r() * 0.48;
        this.set(S.INCURSION, i, [px, py, pz], q, [sz * 0.48, sz * 0.34, sz * 1.45], r() * 0.6, r() > 0.5 ? 1 : 0.2);
      }
    }
  }
}
