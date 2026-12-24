import {
  BufferAttribute, BufferGeometry, Group, LineBasicMaterial,
  LineSegments, Mesh, Quaternion, ShaderMaterial, Vector3,
} from 'three';
import { S, type Layouts } from './states';
import { clamp, MOVES, smooth } from './timeline';
import { TREE_ANCHORS } from './worldTree';

/** Exact GLSL hashV() mirror so CPU slab anchor tracks GPU SLAB_XF vertex morphing to the millimeter. */
function hashV(n: number) {
  const s = Math.sin(n * 91.3458) * 47453.5453;
  return s - Math.floor(s);
}
function bounce(t: number) {
  if (t < 0.62) return (t / 0.62) * (t / 0.62);
  if (t < 0.84) { const u = (t - 0.73) / 0.11; return 1 - 0.07 * (1 - u * u); }
  const u = (t - 0.92) / 0.08;
  return 1 - 0.015 * (1 - u * u);
}

interface GrabbedSlab {
  idx: number;
  splatScale: number; // proportional to the grabbed object's actual half-size
}

/**
 * Deterministic selection of 2 real prominent 3D slabs inside each incoming formation
 * (left flank & right flank, elevated, solid block size — never flat floor litter).
 */
function pickAnchorSlabs(layouts: Layouts): [GrabbedSlab, GrabbedSlab][] {
  const p = new Vector3(), q = new Quaternion(), h = new Vector3();
  return MOVES.map((move, mIdx) => {
    const pickSide = (side: -1 | 1): GrabbedSlab => {
      // Deterministic pseudo-random offset per transition so grabs vary naturally across pages
      const seed = (mIdx + 1) * 73 + (side < 0 ? 19 : 53);
      let bestIdx = 0;
      let bestScore = -Infinity;
      let bestH = 0.7;
      for (let i = 0; i < layouts.n; i++) {
        layouts.get(move.b, i, p, q, h);
        // Must sit clearly on the requested flank, elevated off the floor, and not tiny dust
        const onSide = side < 0 ? p.x < -1.2 && p.x > -14 : p.x > 1.2 && p.x < 14;
        const size = Math.max(h.x, h.y, h.z);
        if (!onSide || p.y < 3.2 || p.y > 16 || size < 0.3) continue;
        // Prefer prominent mid-ground slabs with natural deterministic variety
        const randBias = hashV(i * 1.13 + seed) * 2.4;
        const distPenalty = Math.abs(p.z + 4) * 0.25 + Math.abs(Math.abs(p.x) - 5.2) * 0.35;
        const score = size * 1.8 + randBias - distPenalty;
        if (score > bestScore) {
          bestScore = score;
          bestIdx = i;
          bestH = Math.max(h.x, h.y);
        }
      }
      // Fallback if a layout is extra tight (rare)
      if (bestScore === -Infinity) {
        bestIdx = Math.floor(hashV(seed) * layouts.n);
        layouts.get(move.b, bestIdx, p, q, h);
        bestH = Math.max(h.x, h.y, 0.55);
      }
      // Scale splat proportionally to the real grabbed object's face size
      const splatScale = clamp(bestH * 1.38, 0.48, 1.55);
      return { idx: bestIdx, splatScale };
    };
    return [pickSide(-1), pickSide(1)];
  });
}

export interface WebSwingState {
  active: boolean;
  moveIdx: number;
  roll: number;          // subtle pendulum camera bank (radians)
  sway: number;          // subtle lateral swing sway
  fovKick: number;       // subtle tension FOV stretch during fast tail pull
  bgDepth: number;       // camera pull-back distance (>0 pushes incoming page deep into BG)
  bgPull: number;        // 1 = incoming HTML cue far in BG, 0 = snapped crisp in front
  shoot: number;         // 0..1 silk launch progress
  fade: number;          // 0..1 envelope (multiplied by scrollActive)
  sag: number;           // natural gravity catenary droop while launching
  vib: number;           // crisp damped snap vibration ripple
  tension: number;       // taut sheen while pulling fast
  splat: number;         // 0..1 splat bloom on grabbed slab
  progress: number;
  sideBias: -1 | 1;
}

/**
 * Evaluate deterministic scroll-synced POV dual-web page-pull state from film time T.
 * Page starts pulled far back in deep background, grips 2 real morphing slabs,
 * and whips forward fast at the end!
 */
export function evaluateWebSwing(T: number, still: boolean, out: WebSwingState): WebSwingState {
  out.active = false;
  out.moveIdx = -1;
  out.roll = 0;
  out.sway = 0;
  out.fovKick = 0;
  out.bgDepth = 0;
  out.bgPull = 0;
  out.shoot = 0;
  out.fade = 0;
  out.sag = 0;
  out.vib = 0;
  out.tension = 0;
  out.splat = 0;
  out.progress = 0;

  if (still) return out;

  let idx = -1;
  let p = 0;
  for (let i = 0; i < MOVES.length; i++) {
    const m = MOVES[i];
    const start = m.at[0] - 0.06;
    const end = m.at[1] + 0.1;
    if (T >= start && T <= end) {
      idx = i;
      p = clamp((T - start) / (end - start));
      break;
    }
  }
  if (idx < 0) return out;

  const bias: -1 | 1 = idx % 2 === 0 ? -1 : 1;
  out.active = true;
  out.moveIdx = idx;
  out.sideBias = bias;
  out.progress = p;

  // 0.00..0.20: fast organic silk shot from bottom off-screen corners onto the 2 real slabs
  out.shoot = smooth(0.0, 0.2, p);
  // 0.16..0.88: small sticky web-splat opens cleanly right onto each slab face
  out.splat = smooth(0.16, 0.28, p) * (1 - smooth(0.84, 0.99, p));
  // Real-life gravity droop on launch -> snaps dead-taut while hauling -> mild slack on release
  out.sag = (1 - smooth(0.18, 0.3, p)) * 0.65 + smooth(0.86, 1.0, p) * 0.28;
  // Subtle damped elastic whip right as anchor sticks
  out.vib = p > 0.18 && p < 0.52 ? Math.exp(-(p - 0.18) * 10.5) : 0;

  // Accelerating end-pull curve: hold far back -> FAST whip-pull rush straight toward viewer!
  const tail = clamp((p - 0.48) / 0.46);
  const fastRush = tail * tail * tail;
  out.tension = smooth(0.18, 0.34, p) * (0.45 + 0.55 * fastRush) * (1 - smooth(0.92, 1.0, p));

  // Page emerging from DEEP background: stays pushed back then rapidly snaps to 0!
  out.bgPull = (1 - smooth(0.14, 0.92, p)) * (1 - 0.76 * fastRush);
  // Pull camera noticeably back at start of transition so the whole incoming 3D scene rushes forward from far behind!
  out.bgDepth = smooth(0.0, 0.18, p) * (1 - smooth(0.55, 0.96, p)) * 9.5;

  out.fade = smooth(0.0, 0.05, p) * (1 - smooth(0.88, 1.0, p));

  const arc = Math.sin(p * Math.PI);
  out.roll = -bias * arc * 0.028;
  out.sway = bias * arc * 0.65;
  out.fovKick = fastRush * 3.4 * (1 - smooth(0.9, 1.0, p));
  return out;
}

/**
 * Slim real-life braided spider silk geometry:
 *   - Core load-bearing fiber (r = 0.019)
 *   - 3 fine helical twisting outer silk filaments (r = 0.010, tight 0.072 braid radius)
 */
function buildRealSilkGeometry(): BufferGeometry {
  const segs = 60;
  const radial = 6;
  const strands = [
    { radius: 0.019, twistTurns: 0, twistR: 0, phase: 0, core: 1.0 },
    { radius: 0.01, twistTurns: 10.5, twistR: 0.072, phase: 0, core: 0.0 },
    { radius: 0.01, twistTurns: 10.5, twistR: 0.072, phase: (Math.PI * 2) / 3, core: 0.0 },
    { radius: 0.01, twistTurns: 10.5, twistR: 0.072, phase: (Math.PI * 4) / 3, core: 0.0 },
  ];

  const pos: number[] = [];
  const meta: number[] = [];
  const radVec: number[] = [];
  const idx: number[] = [];
  let vBase = 0;

  for (const s of strands) {
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const twistAng = t * Math.PI * 2 * s.twistTurns + s.phase;
      for (let j = 0; j < radial; j++) {
        const a = (j / radial) * Math.PI * 2;
        pos.push(t, 0, 0);
        meta.push(t, twistAng, s.radius, s.core);
        radVec.push(Math.cos(a), Math.sin(a), s.twistR);
      }
    }
    for (let i = 0; i < segs; i++) {
      for (let j = 0; j < radial; j++) {
        const jn = (j + 1) % radial;
        const a = vBase + i * radial + j;
        const b = vBase + i * radial + jn;
        const c = vBase + (i + 1) * radial + j;
        const d = vBase + (i + 1) * radial + jn;
        idx.push(a, c, b, b, c, d);
      }
    }
    vBase += (segs + 1) * radial;
  }

  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('aMeta', new BufferAttribute(new Float32Array(meta), 4));
  g.setAttribute('aRad', new BufferAttribute(new Float32Array(radVec), 3));
  g.setIndex(idx);
  return g;
}

/** Unit-radius (1.0) sticky organic web-splat — scaled directly to the grabbed slab's real dimensions! */
function buildSplatGeometry(): BufferGeometry {
  const verts: number[] = [];
  const spokes = 8;
  const rings = [0.34, 0.64, 0.96];
  const push = (x0: number, y0: number, x1: number, y1: number) => {
    verts.push(x0, y0, 0, x1, y1, 0);
  };
  for (let s = 0; s < spokes; s++) {
    const a = (s / spokes) * Math.PI * 2;
    const len = 1.0 + (s % 2 === 0 ? 0.22 : -0.05);
    push(0, 0, Math.cos(a) * len, Math.sin(a) * len);
  }
  for (const r of rings) {
    for (let s = 0; s < spokes; s++) {
      const a0 = (s / spokes) * Math.PI * 2;
      const a1 = ((s + 1) / spokes) * Math.PI * 2;
      const x0 = Math.cos(a0) * r, y0 = Math.sin(a0) * r;
      const x1 = Math.cos(a1) * r, y1 = Math.sin(a1) * r;
      // Subtle inward catenary pull like sticky real web silk hugging a brick
      const xm = (x0 + x1) * 0.5 * 0.86;
      const ym = (y0 + y1) * 0.5 * 0.86;
      push(x0, y0, xm, ym);
      push(xm, ym, x1, y1);
    }
  }
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(verts), 3));
  return g;
}

function makeSilkMaterial() {
  return new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: true,
    uniforms: {
      uOrigin: { value: new Vector3() },
      uTarget: { value: new Vector3() },
      uRight: { value: new Vector3(1, 0, 0) },
      uUp: { value: new Vector3(0, 1, 0) },
      uShoot: { value: 0 },
      uSag: { value: 0 },
      uVib: { value: 0 },
      uTension: { value: 0 },
      uFade: { value: 0 },
      uTime: { value: 0 },
      uDoom: { value: 0 },
    },
    vertexShader: /* glsl */ `
      attribute vec4 aMeta; // (t, twistAngle, strandRadius, coreFlag)
      attribute vec3 aRad;  // (cosA, sinA, twistRadius)
      uniform vec3 uOrigin, uTarget, uRight, uUp;
      uniform float uSag, uVib, uTime;
      varying float vT, vCore, vSide;
      void main() {
        float t = aMeta.x;
        // Slight organic irregularity in twist so it feels spun in mid-air rather than machine-extruded
        float tw = aMeta.y + sin(t * 16.0) * 0.45 + uTime * 1.4;
        float sr = aMeta.z;
        float core = aMeta.w;
        float pinch = sin(t * 3.14159);
        float tr = aRad.z * pinch;
        float sagOff = -uSag * pinch * 1.25;
        float vibOff = sin(t * 24.0 - uTime * 40.0) * pinch * uVib * 0.32;

        vec3 center = mix(uOrigin, uTarget, t)
          + uRight * (cos(tw) * tr + vibOff * 0.28)
          + uUp * (sin(tw) * tr + sagOff + vibOff);

        vec3 offset = (uRight * aRad.x + uUp * aRad.y) * (sr * (0.85 + 0.55 * smoothstep(0.0, 0.22, t)));
        vT = t;
        vCore = core;
        vSide = aRad.x * 0.5 + 0.5;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(center + offset, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uShoot, uTension, uFade, uTime, uDoom;
      varying float vT, vCore, vSide;
      void main() {
        if (vT > uShoot || uFade < 0.01) discard;
        // Subtle natural specular pearl-ivory spider silk (realistic matte-gloss sheen, zero neon beam look)
        float tip = smoothstep(max(0.0, uShoot - 0.06), uShoot, vT);
        float tensionGlint = 0.5 + 0.5 * sin(vT * 26.0 + uTime * 18.0);
        float cylShade = 0.32 + 0.68 * vSide;
        vec3 baseSilk = mix(vec3(0.46, 0.50, 0.56), vec3(0.95, 0.96, 0.98), vCore * 0.52 + cylShade * 0.48);
        vec3 doomSilk = mix(vec3(0.32, 0.38, 0.36), vec3(0.76, 0.86, 0.80), vCore * 0.45 + cylShade * 0.55);
        vec3 col = mix(baseSilk, doomSilk, uDoom);
        col += vec3(0.98, 0.99, 1.0) * (tip * 0.32 + uTension * tensionGlint * 0.14);
        float alpha = clamp(uFade * (0.56 + vCore * 0.3 + tip * 0.26 + uTension * 0.12), 0.0, 0.95);
        gl_FragColor = vec4(col, alpha);
      }
    `,
  });
}

interface StrandPair {
  mesh: Mesh;
  mat: ShaderMaterial;
  splat: LineSegments;
  splatMat: LineBasicMaterial;
  origin: Vector3;
  target: Vector3;
  side: -1 | 1;
}

/**
 * Real-life style dual POV web-pull rig glued directly onto 2 real morphing 3D slabs
 * inside each incoming chapter formation!
 */
export class WebSwingRig {
  readonly group = new Group();
  readonly state: WebSwingState = {
    active: false, moveIdx: -1, roll: 0, sway: 0, fovKick: 0, bgDepth: 0, bgPull: 0,
    shoot: 0, fade: 0, sag: 0, vib: 0, tension: 0, splat: 0, progress: 0, sideBias: -1,
  };
  private anchors: [GrabbedSlab, GrabbedSlab][];
  private pairs: StrandPair[] = [];
  private right = new Vector3();
  private up = new Vector3();
  private fwd = new Vector3();
  private dir = new Vector3();
  private orthoR = new Vector3();
  private orthoU = new Vector3();
  private tmpQ = new Quaternion();
  private pA = new Vector3(); private pB = new Vector3();
  private qTmp = new Quaternion(); private hTmp = new Vector3();
  private toCam = new Vector3();

  constructor(private layouts: Layouts) {
    this.anchors = pickAnchorSlabs(layouts);
    const silkGeo = buildRealSilkGeometry();
    const splatGeo = buildSplatGeometry();
    for (const side of [-1, 1] as const) {
      const mat = makeSilkMaterial();
      const mesh = new Mesh(silkGeo, mat);
      mesh.frustumCulled = false;
      mesh.renderOrder = 6;

      // Natural pearly-white organic splat with subtle normal-blended translucency (NOT neon additive star!)
      const splatMat = new LineBasicMaterial({
        color: 0xeef1f5, transparent: true, opacity: 0, depthWrite: false, depthTest: true,
      });
      const splat = new LineSegments(splatGeo, splatMat);
      splat.frustumCulled = false;
      splat.renderOrder = 7;

      this.group.add(mesh, splat);
      this.pairs.push({ mesh, mat, splat, splatMat, origin: new Vector3(), target: new Vector3(), side });
    }
    this.group.visible = false;
  }

  /** Recompute exact live world position of a morphing slab matching GLSL SLAB_XF. */
  private sampleSlabPos(
    stateA: number,
    stateB: number,
    uT: number,
    stagger: number,
    fallAmt: number,
    slabIdx: number,
    out: Vector3,
  ) {
    this.layouts.get(stateA, slabIdx, this.pA, this.qTmp, this.hTmp);
    const delay = this.layouts.get(stateB, slabIdx, this.pB, this.qTmp, this.hTmp);
    const r = hashV(slabIdx + 3.7);
    const t = clamp(uT * (1 + stagger) - delay * stagger);
    const e = t * t * t * (t * (t * 6 - 15) + 10);

    let mx = this.pA.x + (this.pB.x - this.pA.x) * e;
    let my = this.pA.y + (this.pB.y - this.pA.y) * e;
    let mz = this.pA.z + (this.pB.z - this.pA.z) * e;
    const travel = this.pA.distanceTo(this.pB);
    my += Math.sin(Math.PI * e) * Math.min(travel * 0.16, 5.2) * (0.4 + r);

    if (fallAmt > 0.001) {
      const fxz = 1 - (1 - t) * (1 - t);
      const fx = this.pA.x + (this.pB.x - this.pA.x) * fxz;
      const fz = this.pA.z + (this.pB.z - this.pA.z) * fxz;
      const fy = this.pA.y + (this.pB.y - this.pA.y) * bounce(t);
      mx = mx + (fx - mx) * fallAmt;
      my = my + (fy - my) * fallAmt;
      mz = mz + (fz - mz) * fallAmt;
    }

    out.set(mx, Math.max(my, 0.3), mz);
  }

  /**
   * Call inside World.render AFTER camera matrix is updated.
   */
  update(
    camPos: Vector3,
    camQuat: Quaternion,
    time: number,
    doom: number,
    scrollActive: number,
    morph: { a: number; b: number; t: number; stagger: number; fall: number },
  ) {
    const s = this.state;
    const vis = s.fade * scrollActive;
    if (!s.active || s.moveIdx < 0 || vis < 0.015) {
      this.group.visible = false;
      return;
    }
    this.group.visible = true;

    this.right.set(1, 0, 0).applyQuaternion(camQuat);
    this.up.set(0, 1, 0).applyQuaternion(camQuat);
    this.fwd.set(0, 0, -1).applyQuaternion(camQuat);
    this.tmpQ.copy(camQuat);

    const grabbedPair = this.anchors[s.moveIdx];
    const moveTargetState = MOVES[s.moveIdx]?.b;
    const isTreePull = moveTargetState === S.CROWD;
    this.pairs.forEach((pair, pIdx) => {
      const grab = grabbedPair[pIdx];
      let splatScale = grab.splatScale;
      if (isTreePull) {
        // Map Act 6 -> 7 silk webs directly onto the Cosmic World Tree's left & right primary hero boughs!
        pair.target.copy(TREE_ANCHORS[pIdx]);
        splatScale = 1.25;
      } else {
        // Track the REAL live morphing 3D slab in world space!
        this.sampleSlabPos(morph.a, morph.b, morph.t, morph.stagger, morph.fall, grab.idx, pair.target);
        // Nudge anchor slightly toward the camera so the web-splat hugs the slab's front face cleanly without z-fighting
        this.toCam.copy(camPos).sub(pair.target).normalize();
        pair.target.addScaledVector(this.toCam, 0.65);
      }

      // Off-screen bottom-corner POV hand origin (no floating shooter ring!)
      pair.origin.copy(camPos)
        .addScaledVector(this.right, pair.side * 2.2)
        .addScaledVector(this.up, -1.52)
        .addScaledVector(this.fwd, 1.45);

      this.dir.copy(pair.target).sub(pair.origin).normalize();
      const refAxis = Math.abs(this.dir.y) > 0.9 ? this.right : this.up;
      this.orthoR.crossVectors(this.dir, refAxis).normalize();
      this.orthoU.crossVectors(this.orthoR, this.dir).normalize();

      const u = pair.mat.uniforms;
      u.uOrigin.value.copy(pair.origin);
      u.uTarget.value.copy(pair.target);
      u.uRight.value.copy(this.orthoR);
      u.uUp.value.copy(this.orthoU);
      u.uShoot.value = s.shoot;
      u.uSag.value = s.sag;
      u.uVib.value = s.vib;
      u.uTension.value = s.tension;
      u.uFade.value = vis;
      u.uTime.value = time;
      u.uDoom.value = doom;

      // Splat size scales relative to the ACTUAL grabbed slab/branch dimensions!
      pair.splat.position.copy(pair.target);
      pair.splat.quaternion.copy(this.tmpQ);
      pair.splat.scale.setScalar((0.25 + s.splat * 0.75) * splatScale);
      pair.splatMat.color.setHex(doom > 0.5 ? 0xb4cec0 : 0xeef1f5);
      pair.splatMat.opacity = s.splat * scrollActive * 0.74;
    });

    this.group.updateMatrixWorld(true);
  }
}
