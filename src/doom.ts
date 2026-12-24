import './doom.css';
import {
  AddEquation, AdditiveBlending, AmbientLight, BackSide, BoxGeometry, BufferAttribute, BufferGeometry,
  ClampToEdgeWrapping, Color, CustomBlending, DataTexture, DepthTexture, DirectionalLight, Euler, FloatType,
  FrontSide, GLSL3, Group, HalfFloatType, InstancedBufferGeometry, LessEqualCompare,
  LinearFilter, MathUtils, Matrix4, Mesh, MeshBasicMaterial, MeshStandardMaterial,
  NearestFilter, OctahedronGeometry, OneFactor, OrthographicCamera, PerspectiveCamera,
  PlaneGeometry, Points, PointsMaterial, Quaternion, RawShaderMaterial, Raycaster,
  RGBAFormat, Scene, TorusGeometry, UnsignedIntType, Vector2, Vector3, WebGLRenderer,
  WebGLRenderTarget, type IUniform, type Texture,
} from 'three';
import * as G from './doomShaders';

const N = 1400; // 1,400 GPU-instanced chamfered iron slabs morphing across 6 formations
const STATES = 6;
const AUDIO_URL = '/doom-audio.m4a';
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const root = document.documentElement;
const acts = [...document.querySelectorAll<HTMLElement>('.c-act')];
const cues = acts.flatMap((sec, i) =>
  [...sec.querySelectorAll<HTMLElement>('[data-from]')].map((el) => ({
    el,
    from: i + +el.dataset.from!,
    to: i + +el.dataset.to!,
    on: el.hasAttribute('data-on'),
    lastP: -1,
  })),
);
const navLinks = [...document.querySelectorAll<HTMLAnchorElement>('.c-nav a')];
const sectorChip = document.getElementById('sector-chip');
const SECTOR_LABELS = [
  '00 · OBSIDIAN',
  '01 · IRON GATE',
  '02 · LATTICE',
  '03 · SPIRE',
  '04 · GRID',
  '05 · COUNCIL',
];

/* ------------------------------------------------------------------ RNG & Chamfered Slab Geometry (shivam.app core) */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function chamferBox() {
  const pos: number[] = [], ax: number[] = [], idx: number[] = [], at = new Map<string, number>();
  const v = (s: number[], a: number) => {
    const k = s.join() + a;
    if (!at.has(k)) { at.set(k, pos.length / 3); pos.push(...s); ax.push(+(a === 0), +(a === 1), +(a === 2)); }
    return at.get(k)!;
  };
  const tri = (a: number, b: number, c: number) => {
    const p = (i: number) => new Vector3(pos[i * 3] * (ax[i * 3] ? 1 : 0.8), pos[i * 3 + 1] * (ax[i * 3 + 1] ? 1 : 0.8), pos[i * 3 + 2] * (ax[i * 3 + 2] ? 1 : 0.8));
    const A = p(a), B = p(b), C = p(c), n = B.clone().sub(A).cross(C.clone().sub(A));
    if (n.dot(A.clone().add(B).add(C)) < 0) idx.push(a, c, b); else idx.push(a, b, c);
  };
  const quad = (a: number, b: number, c: number, d: number) => { tri(a, b, c); tri(a, c, d); };
  for (let a = 0; a < 3; a++) {
    const b = (a + 1) % 3, c = (a + 2) % 3;
    const at3 = (sa: number, sb: number, sc: number) => { const s = [0, 0, 0]; s[a] = sa; s[b] = sb; s[c] = sc; return s; };
    for (const s of [-1, 1]) quad(v(at3(s, -1, -1), a), v(at3(s, 1, -1), a), v(at3(s, 1, 1), a), v(at3(s, -1, 1), a));
    for (const sb of [-1, 1]) for (const sc of [-1, 1])
      quad(v(at3(-1, sb, sc), b), v(at3(1, sb, sc), b), v(at3(1, sb, sc), c), v(at3(-1, sb, sc), c));
  }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) tri(v([x, y, z], 0), v([x, y, z], 1), v([x, y, z], 2));
  return { pos: new Float32Array(pos), ax: new Float32Array(ax), idx };
}

/* ------------------------------------------------------------------ 6 Distinct GPU-Morphed Formations */
function buildLayouts(): Float32Array {
  const data = new Float32Array(N * 4 * 3 * STATES);
  const put = (st: number, i: number, p: number[], q: Quaternion, h: number[], delay: number, glow = 0) => {
    const row = N * 4, at = st * 3 * row + i * 4;
    data.set([p[0], p[1], p[2], glow], at);
    data.set([q.x, q.y, q.z, q.w], at + row);
    data.set([h[0], h[1], h[2], delay], at + row * 2);
  };
  const q = new Quaternion(), e = new Euler();

  // 00: Obsidian Orbital Sphere + Equatorial Iron Ring
  {
    const r = rng(100);
    for (let i = 0; i < N; i++) {
      if (i < 820) {
        const y = 1 - (i / 819) * 2;
        const rad = Math.sqrt(Math.max(0, 1 - y * y));
        const th = i * 2.3999632;
        const R = 9.5 + (r() - 0.5) * 0.9;
        const px = Math.cos(th) * rad * R, py = 12 + y * R * 0.88, pz = Math.sin(th) * rad * R - 10;
        q.setFromEuler(e.set(y * 0.8, -th, 0));
        put(0, i, [px, Math.max(0.8, py), pz], q, [0.46, 0.34, 0.72], r() * 0.6, r() > 0.55 ? 0.92 : 0.14);
      } else {
        const a = ((i - 820) / (N - 820)) * Math.PI * 2;
        const R = 14.5 + (r() - 0.5) * 3.8;
        q.setFromEuler(e.set(0.28, -a, 0));
        put(0, i, [Math.cos(a) * R, 11.8 + Math.sin(a * 2) * 1.6, Math.sin(a) * R - 10], q, [0.75, 0.16, 0.32], r() * 0.7, r() > 0.45 ? 1 : 0.2);
      }
    }
  }

  // 01: Sovereign Monolith Gate & Twin Bastions
  {
    const r = rng(202), parts: { p: number[]; q: Quaternion; h: number[]; g: number; d: number }[] = [];
    for (const gx of [-10, 10]) {
      for (let y = 0; y < 22; y++) {
        for (let sx = -2; sx <= 2; sx++) {
          for (let sz = -1; sz <= 1; sz++) {
            parts.push({
              p: [gx + sx * 1.35, 0.9 + y * 1.25, sz * 1.4 - 12],
              q: new Quaternion(),
              h: [0.62, 0.56, 0.62],
              g: sx === 0 && sz === 1 ? 1 : y === 21 ? 0.85 : 0.06,
              d: y / 22,
            });
          }
        }
      }
    }
    for (let x = -12; x <= 12; x++) {
      for (let z = -1; z <= 1; z++) {
        parts.push({ p: [x * 1.1, 28.4, z * 1.4 - 12], q: new Quaternion(), h: [0.55, 0.9, 0.7], g: z === 1 ? 0.9 : 0.12, d: 0.75 });
      }
    }
    for (let z = 30; z >= -34; z -= 1.8) {
      for (let sx = -2; sx <= 2; sx++) {
        parts.push({ p: [sx * 1.5, 0.25, z], q: new Quaternion(), h: [0.72, 0.2, 0.82], g: Math.abs(sx) === 2 ? 0.88 : 0, d: MathUtils.clamp((30 - z) / 64, 0, 1) });
      }
    }
    while (parts.length < N) {
      parts.push({ p: [(r() - 0.5) * 60, 0.2 + r() * 4, (r() - 0.5) * 52 - 10], q: new Quaternion().setFromEuler(e.set(0, r() * 6.28, 0)), h: [0.8, 0.22, 0.8], g: r() > 0.8 ? 0.72 : 0, d: r() });
    }
    parts.slice(0, N).forEach((x, i) => put(1, i, x.p, x.q, x.h, x.d, x.g));
  }

  // 02: Undulating Multi-Agent Data Lattice Wave
  {
    const cols = 35, rows = 40;
    for (let i = 0; i < N; i++) {
      const ix = i % cols, iz = Math.floor(i / cols);
      const u = ix / (cols - 1) - 0.5, v = iz / (rows - 1) - 0.5;
      const x = u * 44, z = v * 46 - 10;
      const y = 7.5 + Math.sin(u * 9.5) * 3.8 + Math.cos(v * 8.2) * 3.2;
      q.setFromEuler(e.set(Math.sin(v * 8.2) * 0.35, 0, -Math.cos(u * 9.5) * 0.35));
      const crest = Math.sin(u * 9.5) + Math.cos(v * 8.2) > 0.85;
      put(2, i, [x, Math.max(0.8, y), z], q, [0.46, 0.22 + (crest ? 0.55 : 0.1), 0.46], (ix + iz) / (cols + rows), crest ? 1 : 0.16);
    }
  }

  // 03: Stepped Iron Citadel Spire + Ring Bands
  {
    const r = rng(404), parts: { p: number[]; q: Quaternion; h: number[]; g: number; d: number }[] = [];
    for (let level = 0; level < 28; level++) {
      const u = level / 27;
      const rad = Math.max(1.2, 11.5 * (1 - u * 0.88));
      const count = Math.max(6, Math.round(rad * 3.1));
      for (let k = 0; k < count; k++) {
        const a = (k / count) * Math.PI * 2 + level * 0.22;
        parts.push({
          p: [Math.cos(a) * rad, 0.9 + level * 1.15, Math.sin(a) * rad - 12],
          q: new Quaternion().setFromEuler(e.set(0, -a, 0)),
          h: [0.58, 0.54, 0.9],
          g: level % 5 === 0 ? 1 : 0.1,
          d: u,
        });
      }
    }
    while (parts.length < N) {
      const a = r() * Math.PI * 2, rad = 16 + r() * 14, y = 8 + r() * 20;
      parts.push({ p: [Math.cos(a) * rad, y, Math.sin(a) * rad - 12], q: new Quaternion().setFromEuler(e.set(0, -a, 0)), h: [0.85, 0.16, 0.35], g: r() > 0.5 ? 0.92 : 0.15, d: r() });
    }
    parts.slice(0, N).forEach((x, i) => put(3, i, x.p, x.q, x.h, x.d, x.g));
  }

  // 04: Autoscaling Skyline Grid (EKS 2→5 Wings)
  {
    const r = rng(505), parts: { p: number[]; q: Quaternion; h: number[]; g: number; d: number }[] = [];
    const wx = [-14, -7, 0, 7, 14];
    wx.forEach((cx, wi) => {
      const h = 11 + (wi === 2 ? 9 : wi % 2 === 0 ? 5 : 2);
      for (let y = 0; y < h; y++) {
        for (let sx = -1; sx <= 1; sx += 1) {
          for (let sz = -1; sz <= 1; sz += 1) {
            if (sx === 0 && sz === 0) continue;
            parts.push({
              p: [cx + sx * 1.45, 0.8 + y * 1.15, sz * 1.45 - 12],
              q: new Quaternion(),
              h: [0.64, 0.52, 0.64],
              g: y === h - 1 || (y % 3 === 0 && sz === 1) ? 1 : 0.08,
              d: wi * 0.14 + (y / h) * 0.3,
            });
          }
        }
      }
    });
    while (parts.length < N) {
      parts.push({ p: [(r() - 0.5) * 62, 0.25, (r() - 0.5) * 44 - 12], q: new Quaternion(), h: [0.9, 0.16, 0.9], g: r() > 0.72 ? 0.85 : 0, d: r() * 0.4 });
    }
    parts.slice(0, N).forEach((x, i) => put(4, i, x.p, x.q, x.h, x.d, x.g));
  }

  // 05: Semicircular Sovereign Council Amphitheater
  {
    const r = rng(606), parts: { p: number[]; q: Quaternion; h: number[]; g: number; d: number }[] = [];
    for (let ring = 0; ring < 5; ring++) {
      const R = 15 + ring * 5.2;
      const count = 24 + ring * 10;
      for (let k = 0; k < count; k++) {
        const a = Math.PI * 0.12 + (k / (count - 1)) * Math.PI * 0.76;
        const h = 4.2 + ring * 3.1 + (k % 3 === 0 ? 2.4 : 0);
        parts.push({
          p: [Math.cos(a) * R, h * 0.5, -Math.sin(a) * R + 6],
          q: new Quaternion().setFromEuler(e.set(0, -a + Math.PI / 2, 0)),
          h: [0.95, h * 0.5, 0.78],
          g: k % 4 === 0 ? 0.95 : 0.1,
          d: ring * 0.16,
        });
      }
    }
    while (parts.length < N) {
      const a = r() * Math.PI * 2, R = 8 + r() * 34;
      parts.push({ p: [Math.cos(a) * R, 0.28 + r() * 0.6, Math.sin(a) * R - 10], q: new Quaternion(), h: [0.7, 0.18, 0.7], g: r() > 0.78 ? 0.85 : 0, d: r() });
    }
    parts.slice(0, N).forEach((x, i) => put(5, i, x.p, x.q, x.h, x.d, x.g));
  }

  return data;
}

/* ------------------------------------------------------------------ Unified Dark Sovereign Palette Per Act */
// Strict Palette: Emerald Green #315C43 · Forest Green #142C24 · Metallic Silver #A7B2B0 · Obsidian Black #101411
const hex = (h: string, k = 1) => { const c = new Color(h); return [c.r * k, c.g * k, c.b * k]; };
interface Look {
  horizon: number[]; zenith: number[]; glow: number[]; key: number[]; slab: number[];
  accent: number[]; accent2: number[]; fog: number; rift: number; exp: number; vig: number; amb: number;
}
const LOOKS: Look[] = [
  // 00 Throne — Deep velvety obsidian core, faint forest horizon, razor silver edge glint
  { horizon: hex('#142C24', 0.62), zenith: hex('#101411', 0.14), glow: hex('#A7B2B0', 0.85), key: hex('#A7B2B0', 1.6), slab: hex('#142C24', 0.88), accent: hex('#A7B2B0', 1.25), accent2: hex('#315C43', 1.85), fog: 0.0128, rift: 0.85, exp: 0.96, vig: 0.58, amb: 0.22 },
  // 01 Gate — Fractured emerald storm rift slicing deep obsidian behind monolith bastions
  { horizon: hex('#315C43', 0.36), zenith: hex('#101411', 0.12), glow: hex('#A7B2B0', 0.92), key: hex('#A7B2B0', 1.78), slab: hex('#142C24', 0.95), accent: hex('#A7B2B0', 1.32), accent2: hex('#315C43', 2.15), fog: 0.0122, rift: 1.32, exp: 0.98, vig: 0.55, amb: 0.24 },
  // 02 Lattice — Low dark forest fog, silver edge reflections across wave crests
  { horizon: hex('#142C24', 0.72), zenith: hex('#101411', 0.12), glow: hex('#315C43', 1.45), key: hex('#A7B2B0', 1.68), slab: hex('#142C24', 0.9), accent: hex('#A7B2B0', 1.28), accent2: hex('#315C43', 2.2), fog: 0.0132, rift: 0.95, exp: 0.97, vig: 0.56, amb: 0.23 },
  // 03 Spire — Dramatic towering silver rim key over obsidian spire
  { horizon: hex('#315C43', 0.42), zenith: hex('#101411', 0.14), glow: hex('#A7B2B0', 1.02), key: hex('#A7B2B0', 1.9), slab: hex('#142C24', 0.94), accent: hex('#A7B2B0', 1.36), accent2: hex('#315C43', 2.05), fog: 0.0118, rift: 1.35, exp: 1.0, vig: 0.54, amb: 0.24 },
  // 04 Grid — Stark obsidian + emerald etched basin, razor silver skyline
  { horizon: hex('#142C24', 0.65), zenith: hex('#101411', 0.12), glow: hex('#A7B2B0', 0.88), key: hex('#A7B2B0', 1.76), slab: hex('#142C24', 0.88), accent: hex('#A7B2B0', 1.3), accent2: hex('#315C43', 2.15), fog: 0.0128, rift: 1.05, exp: 0.98, vig: 0.56, amb: 0.23 },
  // 05 Council — Solemn brooding amphitheater behind command console
  { horizon: hex('#142C24', 0.58), zenith: hex('#101411', 0.1), glow: hex('#315C43', 1.3), key: hex('#A7B2B0', 1.45), slab: hex('#142C24', 0.78), accent: hex('#A7B2B0', 1.15), accent2: hex('#315C43', 1.9), fog: 0.014, rift: 0.85, exp: 0.92, vig: 0.62, amb: 0.2 },
];

function lerpArr(a: number[], b: number[], t: number, out: Vector3) {
  out.set(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t);
}

/* ------------------------------------------------------------------ Sovereign Command Engine */
const REPLIES: Record<string, string> = {
  edict: 'I do not bargain with entropy. I enforce constraints until failure has nowhere left to hide.',
  incursion: 'All six sectors hold unified emerald-obsidian lock. Infinite unguarded branches breed chaos — one disciplined architecture survives.',
  bots: 'Ten brushed-silver sentinels hold dark orbit. Strike any hovering unit in the 3D scene to pull its sealed diagnostic edict.',
  latency: 'Seventeen seconds on a first request is treason. At Colgate GBS, startup warm-up crushed Gemini latency from 17.3s to 6.9s (~60%).',
  arsenal: 'Three LangGraph workflows (9-node Swarm, 7-node Coach, 4-node Brief), 16 Zod-validated MCP tools, 768-d pgvector HNSW/RRF, RAGAS, Langfuse, and OpenTelemetry.',
  origin: 'Satara → Pune: MSV (97%), YCIS (84.17%), MIT AoE Pune (B.Tech CE 2027, CGPA 8.48/10), AWS Certified Cloud Practitioner.',
  status: 'CITADEL-00: LOCKED. Emerald #315C43 / Forest #142C24 / Silver #A7B2B0 / Obsidian #101411 unified across all sectors. AWS EKS HPA scales 2→5 pods at 70% CPU.',
  help: 'Commands: edict, incursion, bots, latency, arsenal, origin, status, return.',
  return: 'Opening portal back to KSHITIJ Issue #01...',
};
const BOT_LOGS = [
  '“Mercy invites drift. Architecture is permanent.”',
  '“Do not ask for lighter load. Forge stronger replicas.”',
  '“Obsidian basin holding steady at 0.02 ms perimeter drift.”',
  '“Cold-start trace sealed: 17.3s crushed down to 6.9s.”',
  '“Knowledge is leverage. Audit it with RAGAS, trace it with Langfuse.”',
  '“Sixteen Zod-validated MCP tools armed and fail-closed.”',
  '“HPA sentinel watching 70% CPU threshold — 2 wings become 5.”',
  '“PostgreSQL 16 perimeter: 6 tables behind Row-Level Security.”',
  '“Silence follows perfection when the error budget stays untouched.”',
  '“All six sectors stand sealed. Return to Issue #01 at your command.”',
];

const termLog = document.getElementById('term-log')!;
const termForm = document.getElementById('term-form') as HTMLFormElement;
const termInput = document.getElementById('term-input') as HTMLInputElement;
const toast = document.getElementById('bot-toast')!;
const botIdEl = document.getElementById('bot-id')!;
const botLineEl = document.getElementById('bot-line')!;
let toastTimer: number | undefined;
function showBotToast(idx: number) {
  botIdEl.textContent = `SENTINEL-${String(idx + 1).padStart(2, '0')}`;
  botLineEl.textContent = BOT_LOGS[idx % BOT_LOGS.length];
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { toast.hidden = true; }, 4200);
}

/* ------------------------------------------------------------------ Citadel Orchestral Audio + Servo SFX */
let audioCtx: AudioContext | undefined;
let audioEl: HTMLAudioElement | undefined;
let musicGain: GainNode | undefined;
let fxGain: GainNode | undefined;
let analyser: AnalyserNode | undefined;
let fft: Uint8Array<ArrayBuffer> | undefined;
let soundOn = true;
let soundBlocked = false;
let unlockBound = false;
let paused = false;
let smoothBeat = 0;
let audioWired = false;
let mediaFallback = false;

function initAudio() {
  if (audioWired) return;
  audioWired = true;

  const el = new Audio(AUDIO_URL);
  el.loop = true;
  el.preload = 'auto';
  el.setAttribute('playsinline', '');
  el.setAttribute('webkit-playsinline', '');
  (el as HTMLAudioElement & { playsInline?: boolean }).playsInline = true;
  el.volume = 1;
  audioEl = el;

  try {
    const c = new AudioContext({ latencyHint: 'interactive' });
    audioCtx = c;

    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.ratio.value = 3.2;
    comp.attack.value = 0.005;
    comp.release.value = 0.2;
    comp.connect(c.destination);

    const src = c.createMediaElementSource(el);
    const filter = c.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 16000;
    filter.Q.value = 0.7;

    const an = c.createAnalyser();
    an.fftSize = 256;
    an.smoothingTimeConstant = 0.78;
    analyser = an;
    fft = new Uint8Array(an.frequencyBinCount) as Uint8Array<ArrayBuffer>;

    const mg = c.createGain();
    mg.gain.value = 0;
    musicGain = mg;

    src.connect(filter);
    filter.connect(an);
    an.connect(mg);
    mg.connect(comp);

    const fg = c.createGain();
    fg.gain.value = 0.55;
    fg.connect(comp);
    fxGain = fg;
  } catch {
    mediaFallback = true;
  }

  document.addEventListener('visibilitychange', () => {
    if (!soundOn || paused || !audioEl) return;
    if (document.hidden) {
      if (audioCtx && musicGain) {
        musicGain.gain.cancelScheduledValues(audioCtx.currentTime);
        musicGain.gain.setTargetAtTime(0, audioCtx.currentTime, 0.1);
      }
      window.setTimeout(() => { if (document.hidden || !soundOn || paused) audioEl?.pause(); }, 280);
    } else {
      void audioCtx?.resume().catch(() => {});
      void audioEl.play().catch(() => {});
      if (audioCtx && musicGain) {
        musicGain.gain.cancelScheduledValues(audioCtx.currentTime);
        musicGain.gain.setTargetAtTime(0.68, audioCtx.currentTime, 0.25);
      }
    }
  });
}

function readBeat(): number {
  if (!soundOn || !analyser || !fft || !audioEl || audioEl.paused) {
    smoothBeat *= 0.88;
    return smoothBeat;
  }
  analyser.getByteFrequencyData(fft);
  let sum = 0;
  for (let i = 0; i < 6; i++) sum += fft[i];
  const energy = MathUtils.clamp((sum / (6 * 255) - 0.16) * 1.45, 0, 1);
  smoothBeat += (energy - smoothBeat) * (energy > smoothBeat ? 0.45 : 0.14);
  return smoothBeat;
}

function servoClick(f0 = 580, f1 = 150) {
  if (!soundOn || !audioCtx || !fxGain) return;
  const t = audioCtx.currentTime, o = audioCtx.createOscillator(), g = audioCtx.createGain();
  o.type = 'triangle'; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + 0.08);
  g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.16, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
  o.connect(g); g.connect(fxGain); o.start(t); o.stop(t + 0.11);
}

const audioBtn = document.getElementById('c-audio') as HTMLButtonElement;
const audioLabel = audioBtn.querySelector('span')!;
const pauseBtn = document.getElementById('c-pause') as HTMLButtonElement;
const pauseLabel = pauseBtn.querySelector('span')!;

function syncAudioUI() {
  audioBtn.setAttribute('aria-pressed', String(soundOn));
  audioLabel.textContent = soundOn ? 'sound on' : 'sound off';
}

function unbindUnlock() {
  if (!unlockBound) return;
  unlockBound = false;
  removeEventListener('pointerdown', onFirstGesture, true);
  removeEventListener('keydown', onFirstGesture, true);
  removeEventListener('touchend', onFirstGesture, true);
  removeEventListener('click', onFirstGesture, true);
}

function onFirstGesture(e: Event) {
  if (!soundOn || paused) return;
  if ((e.target as Element | null)?.closest?.('#c-audio,#c-pause')) return;
  void tryStartAudio();
}

function bindUnlock() {
  if (unlockBound) return;
  unlockBound = true;
  addEventListener('pointerdown', onFirstGesture, { capture: true, passive: true });
  addEventListener('keydown', onFirstGesture, { capture: true, passive: true });
  addEventListener('touchend', onFirstGesture, { capture: true, passive: true });
  addEventListener('click', onFirstGesture, { capture: true, passive: true });
}

async function tryStartAudio(): Promise<boolean> {
  initAudio();
  if (!audioEl) return false;
  try {
    audioEl.volume = mediaFallback ? 0.72 : 1;
    const pResume = audioCtx?.resume().catch(() => {});
    const pPlay = audioEl.play();
    await Promise.all([pResume, pPlay]);
    if (audioCtx && musicGain && !mediaFallback) {
      const t = audioCtx.currentTime;
      musicGain.gain.cancelScheduledValues(t);
      musicGain.gain.setValueAtTime(musicGain.gain.value, t);
      musicGain.gain.setTargetAtTime(0.68, t, 0.28);
    }
    soundBlocked = false;
    unbindUnlock();
    return true;
  } catch {
    soundBlocked = true;
    bindUnlock();
    return false;
  }
}

function hushAudio() {
  if (audioCtx && musicGain) {
    const t = audioCtx.currentTime;
    musicGain.gain.cancelScheduledValues(t);
    musicGain.gain.setTargetAtTime(0, t, 0.12);
  }
  window.setTimeout(() => {
    if (!soundOn || paused) {
      audioEl?.pause();
      void audioCtx?.suspend().catch(() => {});
    }
  }, 340);
}

syncAudioUI();
void tryStartAudio();

audioBtn.addEventListener('click', () => {
  initAudio();
  if (soundOn && soundBlocked && !paused) {
    void tryStartAudio().then((ok) => { if (ok) servoClick(220, 62); });
    return;
  }
  soundOn = !soundOn;
  if (soundOn) {
    if (paused) {
      paused = false;
      pauseBtn.setAttribute('aria-pressed', 'false');
      pauseLabel.textContent = 'pause';
    }
    void tryStartAudio().then((ok) => { if (ok) servoClick(220, 62); });
  } else {
    soundBlocked = false;
    unbindUnlock();
    hushAudio();
  }
  syncAudioUI();
});

pauseBtn.addEventListener('click', () => {
  servoClick(440, 160);
  paused = !paused;
  pauseBtn.setAttribute('aria-pressed', String(paused));
  pauseLabel.textContent = paused ? 'play' : 'pause';
  if (paused) hushAudio();
  else if (soundOn) void tryStartAudio();
});

function runCommand(raw: string) {
  const cmd = raw.trim().toLowerCase(); if (!cmd) return;
  servoClick(480, 120);
  const up = document.createElement('p'); up.className = 'user'; up.textContent = `> ${raw.trim()}`; termLog.append(up);
  const key = Object.keys(REPLIES).find((k) => cmd === k || cmd.includes(k)) ?? 'help';
  const bp = document.createElement('p'); bp.className = 'bot';
  const tag = document.createElement('b'); tag.textContent = 'CITADEL-00 > ';
  bp.append(tag, document.createTextNode(REPLIES[key]));
  termLog.append(bp); termLog.scrollTop = termLog.scrollHeight;
  if (key === 'return') window.setTimeout(() => { location.href = '/'; }, 850);
}
termForm.addEventListener('submit', (e) => { e.preventDefault(); runCommand(termInput.value); termInput.value = ''; });
document.querySelectorAll<HTMLButtonElement>('.term-chips button').forEach((b) => b.addEventListener('click', () => runCommand(b.dataset.cmd ?? 'edict')));

/* ------------------------------------------------------------------ Scroll → Time */
let tops: number[] = [];
function measure() { tops = acts.map((s) => s.offsetTop); }
function progressAt() {
  const y = scrollY; let i = 0;
  while (i < tops.length - 1 && y >= tops[i + 1]) i++;
  const next = tops[i + 1] ?? tops[i] + acts[i].offsetHeight;
  return MathUtils.clamp(i + (y - tops[i]) / Math.max(1, next - tops[i]), 0, acts.length - 0.01);
}
let lastSector = -1;
function updateUI(T: number, targetT = T) {
  const sectorIdx = Math.min(acts.length - 1, Math.floor(targetT + 0.15));
  const active = Math.min(acts.length - 1, Math.floor(T + 0.15));
  if (sectorIdx !== lastSector) {
    lastSector = sectorIdx;
    if (sectorChip) sectorChip.textContent = SECTOR_LABELS[sectorIdx] ?? 'CITADEL';
  }
  document.body.classList.toggle('at-terminal', targetT >= 4.55);
  for (const c of cues) {
    const on = T >= c.from && T < c.to;
    if (on !== c.on) { c.on = on; c.el.toggleAttribute('data-on', on); }
    if (on && !reduced.matches) {
      const p = MathUtils.clamp((T - c.from) / Math.max(0.01, c.to - c.from), 0, 1);
      const pq = Math.round(p * 200) / 200;
      if (pq !== c.lastP) { c.lastP = pq; c.el.style.setProperty('--p', String(pq)); }
    }
  }
  navLinks.forEach((a, k) => { if (k === active) a.setAttribute('aria-current', 'step'); else a.removeAttribute('aria-current'); });
}

/* ------------------------------------------------------------------ Multi-Pass GPU-Instanced WebGL2 Engine (shivam.app core) */
const canvas = document.getElementById('citadel-canvas') as HTMLCanvasElement;
let hasWebGL = false;
try { hasWebGL = Boolean(canvas.getContext('webgl2')); } catch { hasWebGL = false; }

if (hasWebGL) {
  const renderer = new WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' });
  renderer.autoClear = false;
  const camera = new PerspectiveCamera(44, innerWidth / Math.max(1, innerHeight), 0.2, 420);
  const sun = new OrthographicCamera(-36, 36, 36, -36, 1, 220);

  const layoutTex = new DataTexture(buildLayouts(), N, STATES * 3, RGBAFormat, FloatType);
  layoutTex.minFilter = layoutTex.magFilter = NearestFilter; layoutTex.needsUpdate = true;

  const L0 = LOOKS[0];
  const u: Record<string, IUniform> = {
    uHorizon: { value: new Vector3(...L0.horizon) },
    uZenith: { value: new Vector3(...L0.zenith) },
    uGlow: { value: new Vector3(...L0.glow) },
    uGlowDir: { value: new Vector3(0.04, 0.22, -0.97).normalize() },
    uGlowSize: { value: 12.0 },
    uFog: { value: L0.fog },
    uRift: { value: L0.rift },
    uBeat: { value: 0 },
    uKey: { value: new Vector3(...L0.key) },
    uKeyDir: { value: new Vector3(0.45, 0.62, 0.35).normalize() },
    uAmbient: { value: L0.amb },
    uSlab: { value: new Vector3(...L0.slab) },
    uAccent: { value: new Vector3(...L0.accent) },
    uAccent2: { value: new Vector3(...L0.accent2) },
    uTime: { value: 0 }, uTimeV: { value: 0 },
    uLayout: { value: layoutTex },
    uA: { value: 0 }, uB: { value: 1 }, uT: { value: 0 },
    uStagger: { value: 0.8 }, uSpin: { value: 1 }, uPart: { value: 3.5 }, uFloat: { value: 0.14 },
    uShadow: { value: null }, uShadowMat: { value: new Matrix4() }, uShadowTexel: { value: 1 / 1024 }, uShadowOn: { value: 1 },
    uMirror: { value: null }, uMirrorOn: { value: 1 },
    uCenter: { value: new Vector3() }, uAim: { value: new Vector3(0, 0, -1) },
  };
  const view = { viewProj: { value: new Matrix4() }, uInvViewProj: { value: new Matrix4() }, uEye: { value: new Vector3() }, uClip: { value: 0 } };
  const mirrorView = { viewProj: { value: new Matrix4() }, uInvViewProj: { value: new Matrix4() }, uEye: { value: new Vector3() }, uClip: { value: 1 } };
  const shadowView = { viewProj: { value: new Matrix4() } };

  const raw = (vs: string, fs: string, extra: Record<string, IUniform>, opts: object = {}) =>
    new RawShaderMaterial({ glslVersion: GLSL3, vertexShader: vs, fragmentShader: fs, uniforms: { ...u, ...extra }, ...opts });

  const box = chamferBox(), gSlab = new InstancedBufferGeometry();
  gSlab.setAttribute('position', new BufferAttribute(box.pos, 3));
  gSlab.setAttribute('axis', new BufferAttribute(box.ax, 3));
  gSlab.setIndex(box.idx); gSlab.instanceCount = N;

  const fsGeo = new BufferGeometry();
  fsGeo.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  const flat = { depthTest: false, depthWrite: false };
  const mesh = (geo: BufferGeometry, m: RawShaderMaterial, ord: number) => {
    const x = new Mesh(geo, m); x.frustumCulled = false; x.renderOrder = ord; return x;
  };

  const mainScene = new Scene(), mirrorScene = new Scene(), depthScene = new Scene(), fsScene = new Scene();
  mainScene.add(mesh(fsGeo, raw(G.SKY_VERT, G.SKY_FRAG, view, flat), 0));
  mainScene.add(mesh(gSlab, raw(G.SLAB_VERT, G.SLAB_FRAG, view), 1));
  const fg = new PlaneGeometry(460, 460); fg.rotateX(-Math.PI / 2);
  mainScene.add(mesh(fg, raw(G.FLOOR_VERT, G.FLOOR_FRAG, view), 2));

  mirrorScene.add(mesh(fsGeo, raw(G.SKY_VERT, G.SKY_FRAG, mirrorView, flat), 0));
  mirrorScene.add(mesh(gSlab, raw(G.SLAB_VERT, G.SLAB_FRAG, mirrorView, { side: BackSide }), 1));
  depthScene.add(mesh(gSlab, raw(G.DEPTH_VERT, G.DEPTH_FRAG, shadowView, { side: FrontSide }), 0));

  /* Multi-layer 3D Parallax Rings (metallic silver + deep emerald) floating at varied depths */
  const parallaxRings: { m: Mesh; factor: number; speed: number; baseOp: number }[] = [];
  for (const [r, y, z, f, s, col, op] of [
    [24, 18, -32, 0.35, 0.14, 0xa7b2b0, 0.24],
    [34, 14, -44, 0.72, -0.09, 0x315c43, 0.34],
  ] as const) {
    const matR = new MeshBasicMaterial({ color: col, transparent: true, opacity: op, blending: AdditiveBlending, depthWrite: false });
    const m = new Mesh(new TorusGeometry(r, 0.13, 8, 96), matR);
    m.position.set(0, y, z); m.rotation.x = Math.PI * 0.42;
    mainScene.add(m);
    parallaxRings.push({ m, factor: f, speed: s, baseOp: op });
  }

  /* 10 clickable dark brushed-silver Sentinel Patrol Drones with emerald visor eyes */
  const botHitTargets: Mesh[] = [];
  const bots: { group: Group; orbitR: number; speed: number; phase: number; baseY: number }[] = [];
  mainScene.add(new AmbientLight(0x4f685c, 0.95));
  const botKey = new DirectionalLight(0xdcebe6, 3.3);
  botKey.position.set(18, 32, 26);
  mainScene.add(botKey);
  const botRim = new DirectionalLight(0x52946e, 2.2);
  botRim.position.set(-22, 10, -18);
  mainScene.add(botRim);

  const botMat = new MeshStandardMaterial({ color: 0xa7b2b0, metalness: 0.85, roughness: 0.24 });
  const eyeMat = new MeshBasicMaterial({ color: 0x52946e });
  const bodyGeo = new OctahedronGeometry(0.95, 0);
  const wingGeo = new BoxGeometry(2.6, 0.14, 0.55);
  const eyeGeo = new BoxGeometry(0.75, 0.22, 0.25);
  for (let i = 0; i < 10; i++) {
    const g = new Group();
    const core = new Mesh(bodyGeo, botMat); core.userData.botIdx = i;
    const wing = new Mesh(wingGeo, botMat); wing.position.y = 0.1; wing.userData.botIdx = i;
    const eye = new Mesh(eyeGeo, eyeMat); eye.position.set(0, 0.05, 0.85);
    g.add(core, wing, eye); botHitTargets.push(core, wing);
    mainScene.add(g);
    bots.push({ group: g, orbitR: 15 + (i % 3) * 8.5, speed: (i % 2 === 0 ? 1 : -1) * (0.26 + (i % 4) * 0.075), phase: (i / 10) * Math.PI * 2, baseY: 8 + (i % 5) * 4.5 });
  }

  /* Rising silver & forest ember motes */
  const dustCount = 420;
  const dp = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dp[i * 3] = (Math.random() - 0.5) * 100;
    dp[i * 3 + 1] = Math.random() * 44;
    dp[i * 3 + 2] = (Math.random() - 0.5) * 90 - 12;
  }
  const dustGeo = new BufferGeometry(); dustGeo.setAttribute('position', new BufferAttribute(dp, 3));
  const dustMat = new PointsMaterial({ color: 0xa7b2b0, size: 0.22, transparent: true, opacity: 0.42, blending: AdditiveBlending, depthWrite: false });
  mainScene.add(new Points(dustGeo, dustMat));

  /* Post-Processing Targets: HDR main, half-res mirror, PCF shadow, dual-pass bloom */
  const post = (fs: string, uniforms: Record<string, IUniform>) =>
    new RawShaderMaterial({ glslVersion: GLSL3, vertexShader: G.FS_VERT, fragmentShader: fs, uniforms, ...flat });
  const mDown = post(G.DOWN_FRAG, { uTex: { value: null }, uTexel: { value: new Vector2() }, uFirst: { value: 0 } });
  const mUp = post(G.UP_FRAG, { uTex: { value: null }, uTexel: { value: new Vector2() }, uGain: { value: 0.88 } });
  mUp.blending = CustomBlending; mUp.blendEquation = AddEquation; mUp.blendSrc = OneFactor; mUp.blendDst = OneFactor; mUp.transparent = true;
  const mFinal = post(G.FINAL_FRAG, { uTex: { value: null }, uBloom: { value: null }, uBloomOn: { value: 1 }, uExposure: { value: L0.exp }, uGrain: { value: 0.048 }, uSeed: { value: 0 }, uVignette: { value: L0.vig }, uBloomGain: { value: 0.44 }, uRes: { value: new Vector2() } });
  const fsMesh = mesh(fsGeo, mFinal, 0); fsScene.add(fsMesh);
  const blit = (m: RawShaderMaterial, to: WebGLRenderTarget | null) => { fsMesh.material = m; renderer.setRenderTarget(to); renderer.render(fsScene, camera); };

  let rtMain!: WebGLRenderTarget, rtMirror!: WebGLRenderTarget, rtShadow!: WebGLRenderTarget, bloom: WebGLRenderTarget[] = [];
  function resize() {
    const dpr = Math.min(devicePixelRatio || 1, 1.5);
    renderer.setPixelRatio(dpr); renderer.setSize(innerWidth, innerHeight, false);
    const W = Math.max(1, Math.floor(innerWidth * dpr)), H = Math.max(1, Math.floor(innerHeight * dpr));
    camera.aspect = innerWidth / Math.max(1, innerHeight); camera.updateProjectionMatrix();
    rtMain?.dispose(); rtMirror?.dispose(); rtShadow?.depthTexture?.dispose(); rtShadow?.dispose(); bloom.forEach((b) => b.dispose());
    const o = { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, wrapS: ClampToEdgeWrapping, wrapT: ClampToEdgeWrapping, generateMipmaps: false };
    rtMain = new WebGLRenderTarget(W, H, { ...o, depthBuffer: true });
    rtMirror = new WebGLRenderTarget(Math.ceil(W * 0.5), Math.ceil(H * 0.5), { ...o, depthBuffer: true });
    rtShadow = new WebGLRenderTarget(1024, 1024, { depthBuffer: true });
    const d = new DepthTexture(1024, 1024, UnsignedIntType); d.compareFunction = LessEqualCompare; d.minFilter = d.magFilter = LinearFilter; rtShadow.depthTexture = d;
    bloom = [];
    for (let i = 0, bw = W >> 1, bh = H >> 1; i < 4 && bw > 8 && bh > 8; i++, bw >>= 1, bh >>= 1) bloom.push(new WebGLRenderTarget(bw, bh, { ...o, depthBuffer: false }));
    u.uShadow.value = d; u.uMirror.value = rtMirror.texture;
    mFinal.uniforms.uRes.value.set(W, H);
    measure();
  }
  addEventListener('resize', resize); resize();

  /* Camera Keyframes (6 Acts) */
  const KEYS = [
    { pos: new Vector3(0, 12.5, 29), look: new Vector3(0, 11.5, -10) },   // 00 Obsidian Core Sphere
    { pos: new Vector3(-6, 9.5, 34), look: new Vector3(0, 13.5, -12) },   // 01 Sovereign Monolith Gate
    { pos: new Vector3(22, 18.5, 24), look: new Vector3(0, 8, -10) },     // 02 Multi-Agent Lattice
    { pos: new Vector3(26, 26, 22), look: new Vector3(0, 17, -12) },      // 03 Iron Spire & Ring Bands
    { pos: new Vector3(-24, 15, 28), look: new Vector3(0, 9.5, -12) },    // 04 Autoscaling Skyline Grid
    { pos: new Vector3(0, 16, 25), look: new Vector3(0, 9.5, -12) },      // 05 Council Amphitheater
  ];

  const raycaster = new Raycaster(), pointer = new Vector2(), lean = new Vector2();
  const FLIP = new Matrix4().makeScale(1, -1, 1), HALF = new Vector3(0.5, 0.5, 0.5);
  canvas.addEventListener('pointermove', (e) => {
    pointer.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  }, { passive: true });
  addEventListener('click', (e) => {
    if ((e.target as Element).closest('a,button,input,form,.term-shell')) return;
    const ndc = new Vector2((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(botHitTargets, false);
    if (hits.length > 0) { servoClick(720, 190); showBotToast(hits[0].object.userData.botIdx ?? 0); }
  });

  const curPos = KEYS[0].pos.clone(), curLook = KEYS[0].look.clone(), tgtPos = new Vector3(), tgtLook = new Vector3();
  const eyeBase = new Color('#52946e'), eyePulse = new Color('#a7b2b0');
  let last = performance.now(), tFilm = progressAt(), time = 0;

  function frame(now: number) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.08, (now - last) / 1000); last = now;
    if (!reduced.matches && !paused) time += dt;

    const targetT = progressAt();
    tFilm = reduced.matches ? targetT : MathUtils.damp(tFilm, targetT, 6.2, dt);
    updateUI(tFilm, targetT);

    lean.x = MathUtils.damp(lean.x, reduced.matches ? 0 : pointer.x, 3.6, dt);
    lean.y = MathUtils.damp(lean.y, reduced.matches ? 0 : pointer.y, 3.6, dt);
    if (!reduced.matches) {
      root.style.setProperty('--px', lean.x.toFixed(3));
      root.style.setProperty('--py', lean.y.toFixed(3));
    }

    const beat = reduced.matches ? 0 : readBeat();
    const seg = Math.min(STATES - 2, Math.floor(tFilm));
    const frac = MathUtils.clamp(tFilm - seg, 0, 1);
    const sFrac = frac * frac * (3 - 2 * frac);
    u.uA.value = seg; u.uB.value = seg + 1; u.uT.value = frac;
    u.uTime.value = u.uTimeV.value = time;
    u.uBeat.value = beat;

    // Smooth dark sovereign mood interpolation strictly inside Emerald / Forest / Silver / Obsidian
    const la = LOOKS[seg], lb = LOOKS[seg + 1];
    lerpArr(la.horizon, lb.horizon, sFrac, u.uHorizon.value);
    lerpArr(la.zenith, lb.zenith, sFrac, u.uZenith.value);
    lerpArr(la.glow, lb.glow, sFrac, u.uGlow.value);
    lerpArr(la.key, lb.key, sFrac, u.uKey.value);
    lerpArr(la.slab, lb.slab, sFrac, u.uSlab.value);
    lerpArr(la.accent, lb.accent, sFrac, u.uAccent.value);
    lerpArr(la.accent2, lb.accent2, sFrac, u.uAccent2.value);
    u.uFog.value = MathUtils.lerp(la.fog, lb.fog, sFrac);
    u.uRift.value = MathUtils.lerp(la.rift, lb.rift, sFrac);
    u.uAmbient.value = MathUtils.lerp(la.amb, lb.amb, sFrac);
    mFinal.uniforms.uExposure.value = MathUtils.lerp(la.exp, lb.exp, sFrac) + beat * 0.06;
    mFinal.uniforms.uVignette.value = MathUtils.lerp(la.vig, lb.vig, sFrac);
    mFinal.uniforms.uSeed.value = reduced.matches ? 0 : time % 100;

    // Subtle audio-reactive glint on parallax rings & sentinel visors
    eyeMat.color.copy(eyeBase).lerp(eyePulse, beat * 0.65);
    dustMat.opacity = 0.36 + beat * 0.25;
    parallaxRings.forEach((pr, idx) => {
      pr.m.rotation.z = time * pr.speed;
      pr.m.position.x = lean.x * 5.2 * pr.factor;
      pr.m.position.y = (idx === 0 ? 18 : 14) + lean.y * 3.0 * pr.factor + (tFilm - 2.5) * -1.4 * pr.factor;
      (pr.m.material as MeshBasicMaterial).opacity = pr.baseOp + beat * 0.18;
    });

    // Camera flight + pointer parallax
    tgtPos.copy(KEYS[seg].pos).lerp(KEYS[seg + 1].pos, sFrac);
    tgtLook.copy(KEYS[seg].look).lerp(KEYS[seg + 1].look, sFrac);
    tgtPos.x += lean.x * 3.2; tgtPos.y = Math.max(2.0, tgtPos.y + lean.y * 1.6);
    curPos.lerp(tgtPos, 1 - Math.exp(-dt * 5.2));
    curLook.lerp(tgtLook, 1 - Math.exp(-dt * 5.2));
    camera.position.copy(curPos); camera.lookAt(curLook); camera.updateMatrixWorld(); camera.matrixWorldInverse.copy(camera.matrixWorld).invert();

    const vp = view.viewProj.value as Matrix4; vp.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    (view.uInvViewProj.value as Matrix4).copy(vp).invert();
    (view.uEye.value as Vector3).copy(camera.position);
    (u.uCenter.value as Vector3).copy(camera.position);
    (u.uAim.value as Vector3).copy(curLook).sub(curPos).normalize();
    const mvp = mirrorView.viewProj.value as Matrix4; mvp.multiplyMatrices(vp, FLIP);
    (mirrorView.uInvViewProj.value as Matrix4).copy(mvp).invert();
    (mirrorView.uEye.value as Vector3).set(camera.position.x, -camera.position.y, camera.position.z);

    // Shadow matrix
    sun.position.set(22, 46, 26); sun.lookAt(0, 8, -12); sun.updateMatrixWorld(); sun.matrixWorldInverse.copy(sun.matrixWorld).invert();
    const svp = shadowView.viewProj.value as Matrix4; svp.multiplyMatrices(sun.projectionMatrix, sun.matrixWorldInverse);
    (u.uShadowMat.value as Matrix4).makeTranslation(0.5, 0.5, 0.5).scale(HALF).multiply(svp);

    // Patrol bots & dust drift
    for (const b of bots) {
      const a = b.phase + time * b.speed;
      b.group.position.set(Math.cos(a) * b.orbitR, b.baseY + Math.sin(time * 1.5 + b.phase) * 0.85, Math.sin(a) * b.orbitR - 12);
      b.group.lookAt(0, b.baseY, -12); b.group.rotateY(Math.PI);
    }
    const posAttr = dustGeo.getAttribute('position') as BufferAttribute;
    if (!paused) {
      for (let i = 0; i < dustCount; i++) {
        let y = posAttr.getY(i) + dt * 0.65; if (y > 44) y = 0; posAttr.setY(i, y);
      }
      posAttr.needsUpdate = true;
    }

    // Multi-pass render: shadow -> mirror -> HDR main -> bloom pyramid -> final composite
    u.uShadow.value = null;
    renderer.setRenderTarget(rtShadow); renderer.clear(true, true, false); renderer.render(depthScene, camera);
    u.uShadow.value = rtShadow.depthTexture;
    u.uMirror.value = null;
    renderer.setRenderTarget(rtMirror); renderer.clear(true, true, false); renderer.render(mirrorScene, camera);
    u.uMirror.value = rtMirror.texture;
    renderer.setRenderTarget(rtMain); renderer.clear(true, true, false); renderer.render(mainScene, camera);

    let src: Texture = rtMain.texture, sw = rtMain.width, sh = rtMain.height;
    bloom.forEach((b, i) => {
      mDown.uniforms.uTex.value = src; mDown.uniforms.uTexel.value.set(1 / sw, 1 / sh); mDown.uniforms.uFirst.value = i ? 0 : 1;
      blit(mDown, b); src = b.texture; sw = b.width; sh = b.height;
    });
    for (let i = bloom.length - 1; i > 0; i--) {
      const b = bloom[i]; mUp.uniforms.uTex.value = b.texture; mUp.uniforms.uTexel.value.set(1 / b.width, 1 / b.height);
      blit(mUp, bloom[i - 1]);
    }
    mFinal.uniforms.uTex.value = rtMain.texture; mFinal.uniforms.uBloom.value = bloom[0]?.texture ?? null;
    blit(mFinal, null);
  }
  requestAnimationFrame(frame);
} else {
  measure();
  addEventListener('scroll', () => updateUI(progressAt()), { passive: true });
  updateUI(progressAt());
}
