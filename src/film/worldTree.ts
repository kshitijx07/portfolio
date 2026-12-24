import {
  AddEquation, AdditiveBlending, BufferAttribute, BufferGeometry, CustomBlending,
  Group, LineSegments, Mesh, OneFactor, PlaneGeometry, Points, Quaternion,
  ShaderMaterial, Vector3,
} from 'three';
import { rng } from './states';

/** Shared anchor coordinates (world space) aligned directly to the 1,794-block World Tree's left/right hero boughs. */
export const TREE_POS = new Vector3(0, 0.0, -10);
export const TREE_ANCHORS: [Vector3, Vector3] = [
  new Vector3(-6.8, 10.6, -9.2), // Branch I / II left hero fork
  new Vector3(6.8, 10.8, -9.2),  // Branch III / VII right hero fork
];

interface BranchSpec {
  pts: Vector3[];
  radius0: number;
  radius1: number;
  phase: number;
  role: number; // 0 = root, 0.5 = trunk core, 1.0 = canopy bough
}

/** Build smooth cubic/polyline tube ribbons merged into 1 single draw call. */
function buildBranchTubes(specs: BranchSpec[], radial = 5): BufferGeometry {
  const pos: number[] = [];
  const meta: number[] = []; // (u along strand, role, phase, cross-ridge 0..1)
  const idx: number[] = [];
  const tangent = new Vector3();
  const ref = new Vector3();
  const right = new Vector3();
  const up = new Vector3();
  let vBase = 0;

  for (const s of specs) {
    const n = s.pts.length;
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      const p = s.pts[i];
      if (i < n - 1) tangent.copy(s.pts[i + 1]).sub(p).normalize();
      else tangent.copy(p).sub(s.pts[i - 1]).normalize();
      ref.set(Math.abs(tangent.y) > 0.9 ? 1 : 0, Math.abs(tangent.y) > 0.9 ? 0 : 1, 0);
      right.crossVectors(tangent, ref).normalize();
      up.crossVectors(right, tangent).normalize();
      const rad = s.radius0 + (s.radius1 - s.radius0) * u;

      for (let j = 0; j < radial; j++) {
        const a = (j / radial) * Math.PI * 2;
        const ca = Math.cos(a), sa = Math.sin(a);
        pos.push(
          p.x + (right.x * ca + up.x * sa) * rad,
          p.y + (right.y * ca + up.y * sa) * rad,
          p.z + (right.z * ca + up.z * sa) * rad,
        );
        meta.push(u, s.role, s.phase, 0.5 + 0.5 * ca);
      }
    }
    for (let i = 0; i < n - 1; i++) {
      for (let j = 0; j < radial; j++) {
        const jn = (j + 1) % radial;
        const a = vBase + i * radial + j;
        const b = vBase + i * radial + jn;
        const c = vBase + (i + 1) * radial + j;
        const d = vBase + (i + 1) * radial + jn;
        idx.push(a, c, b, b, c, d);
      }
    }
    vBase += n * radial;
  }

  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('aMeta', new BufferAttribute(new Float32Array(meta), 4));
  g.setIndex(idx);
  return g;
}

/** Generate organic twisted hourglass World Tree filaments, sweeping roots, sprawling crown, & fine sub-twigs. */
function generateTreeData() {
  const r = rng(777);
  const tubes: BranchSpec[] = [];
  const twigVerts: number[] = [];
  const twigMeta: number[] = []; // (role, phase)
  const canopyPts: number[] = [];
  const canopyMeta: number[] = []; // (size, phase, role, alpha)

  const pushTwigSeg = (a: Vector3, b: Vector3, role: number, phase: number) => {
    twigVerts.push(a.x, a.y, a.z, b.x, b.y, b.z);
    twigMeta.push(role, phase, role, phase);
  };

  // 1) 34 twisted helical core filaments flowing roots -> narrow trunk waist -> sweeping canopy
  const coreCount = 34;
  for (let i = 0; i < coreCount; i++) {
    const baseAngle = (i / coreCount) * Math.PI * 2 + (r() - 0.5) * 0.14;
    const twistDir = i % 3 === 0 ? -1 : 1;
    const twistAmt = twistDir * (1.25 + r() * 0.95);
    const rootSpread = 4.2 + r() * 3.8;
    const crownSpread = 5.4 + r() * 4.4;
    const height = 10.6 + r() * 3.2;
    const pts: Vector3[] = [];
    const steps = 20;
    for (let k = 0; k <= steps; k++) {
      const u = k / steps;
      const y = 0.12 + u * height;
      // Hourglass waist pinches sharply near y = 4.8 (u ~ 0.42), flares wide at roots & crown!
      const waist = Math.pow(Math.abs(u - 0.41) / 0.59, 1.55);
      const rad = u < 0.41
        ? 0.92 + waist * rootSpread * (0.72 + 0.28 * r())
        : 0.92 + waist * crownSpread;
      const a = baseAngle + (u - 0.41) * twistAmt;
      const wobble = Math.sin(u * Math.PI * 3 + i) * 0.24 * waist;
      pts.push(new Vector3(Math.cos(a) * rad + wobble, y, Math.sin(a) * rad * 0.68));
    }
    tubes.push({
      pts,
      radius0: 0.095 + r() * 0.06,
      radius1: 0.04 + r() * 0.03,
      phase: r() * Math.PI * 2,
      role: 0.5,
    });

    // Spawn luminous canopy nebula puffs & fine outer twigs right off the top of every core strand
    const tip = pts[pts.length - 1];
    const mid = pts[pts.length - 4];
    for (let t = 0; t < 3; t++) {
      const offAngle = baseAngle + (r() - 0.5) * 1.1;
      const len = 1.4 + r() * 2.2;
      const end = new Vector3(
        tip.x + Math.cos(offAngle) * len,
        tip.y + 0.6 + r() * 1.8,
        tip.z + Math.sin(offAngle) * len * 0.65,
      );
      pushTwigSeg(t === 0 ? mid : tip, end, 1.0, r() * 6.28);
      canopyPts.push(end.x, end.y, end.z);
      canopyMeta.push(1.8 + r() * 2.6, r() * 6.28, 1.0, 0.36 + r() * 0.28);
    }

    // Spawn sweeping floor root tendrils flaring outward across the wet mirror
    const r0 = pts[0];
    const rEnd = new Vector3(
      r0.x * (1.28 + r() * 0.42),
      0.18 + r() * 0.35,
      r0.z * (1.2 + r() * 0.45),
    );
    pushTwigSeg(r0, rEnd, 0.0, r() * 6.28);
  }

  // 2) Two dramatic hero boughs anchored precisely at TREE_ANCHORS so Act 6->7 silk webs grip real 3D geometry!
  for (const side of [-1, 1] as const) {
    const bPts: Vector3[] = [];
    for (let k = 0; k <= 14; k++) {
      const u = k / 14;
      const x = side * (0.85 + Math.pow(u, 0.85) * 6.4);
      const y = 4.6 + u * 5.6 + Math.sin(u * Math.PI) * 0.45;
      const z = 0.2 + u * 0.65;
      bPts.push(new Vector3(x, y, z));
    }
    tubes.push({ pts: bPts, radius0: 0.22, radius1: 0.075, phase: side > 0 ? 0 : 1.7, role: 0.85 });
    // Add luminous nebula crown clusters around each hero anchor branch tip
    for (let c = 0; c < 18; c++) {
      canopyPts.push(
        side * (3.2 + r() * 6.2),
        8.2 + r() * 4.4,
        (r() - 0.5) * 4.5,
      );
      canopyMeta.push(1.6 + r() * 2.8, r() * 6.28, 0.92, 0.35 + r() * 0.25);
    }
  }

  // 3) Secondary sprawling horizontal canopy & swirling root branches (fine organic silhouette depth)
  for (let i = 0; i < 90; i++) {
    const isRoot = i < 36;
    const a = r() * Math.PI * 2;
    const rad = isRoot ? 1.8 + r() * 6.5 : 2.2 + r() * 8.2;
    const y0 = isRoot ? 0.8 + r() * 2.2 : 7.6 + r() * 2.6;
    const y1 = isRoot ? 0.14 : y0 + 1.2 + r() * 3.1;
    const p0 = new Vector3(Math.cos(a) * (rad * 0.38), y0, Math.sin(a) * (rad * 0.28));
    const p1 = new Vector3(Math.cos(a + (r() - 0.5) * 0.6) * rad, y1, Math.sin(a + (r() - 0.5) * 0.6) * rad * 0.65);
    pushTwigSeg(p0, p1, isRoot ? 0.0 : 1.0, r() * 6.28);
  }

  // 4) Luminous timeline core dust & canopy nebula sprites (~520 soft glowing puffs matching Image 3!)
  for (let i = 0; i < 380; i++) {
    const inCore = i < 120;
    if (inCore) {
      const u = r();
      const a = r() * Math.PI * 2;
      const rad = 0.25 + r() * (0.95 + Math.abs(u - 0.42) * 3.6);
      canopyPts.push(Math.cos(a) * rad, 0.8 + u * 9.8, Math.sin(a) * rad * 0.72);
      canopyMeta.push(1.1 + r() * 2.1, r() * 6.28, 0.45, 0.45 + r() * 0.3);
    } else {
      const a = r() * Math.PI * 2;
      const rad = Math.pow(r(), 0.75) * 10.6;
      const y = 8.4 + Math.pow(r(), 0.8) * 5.8 - rad * 0.12;
      canopyPts.push(Math.cos(a) * rad, y, Math.sin(a) * rad * 0.66);
      canopyMeta.push(2.0 + r() * 3.4, r() * 6.28, 0.85 + r() * 0.15, 0.22 + r() * 0.26);
    }
  }

  const twigGeo = new BufferGeometry();
  twigGeo.setAttribute('position', new BufferAttribute(new Float32Array(twigVerts), 3));
  twigGeo.setAttribute('aMeta', new BufferAttribute(new Float32Array(twigMeta), 2));

  const ptGeo = new BufferGeometry();
  ptGeo.setAttribute('position', new BufferAttribute(new Float32Array(canopyPts), 3));
  ptGeo.setAttribute('aMeta', new BufferAttribute(new Float32Array(canopyMeta), 4));

  return { tubeGeo: buildBranchTubes(tubes, 5), twigGeo, ptGeo };
}

export class WorldTreeRig {
  readonly group = new Group();
  private tubeMat: ShaderMaterial;
  private twigMat: ShaderMaterial;
  private ptMat: ShaderMaterial;
  private coreMat: ShaderMaterial;
  private corePlane: Mesh;

  constructor() {
    this.group.position.copy(TREE_POS);
    const { tubeGeo, twigGeo, ptGeo } = generateTreeData();
    const addBlend = {
      transparent: true,
      depthWrite: false,
      blending: CustomBlending,
      blendEquation: AddEquation,
      blendSrc: OneFactor,
      blendDst: OneFactor,
    };

    // Layer A: Braided glowing trunk & hero boughs
    this.tubeMat = new ShaderMaterial({
      ...addBlend,
      uniforms: { uTime: { value: 0 }, uAlpha: { value: 0 }, uDoom: { value: 0 }, uBeat: { value: 0 } },
      vertexShader: /* glsl */ `
        attribute vec4 aMeta; // (u, role, phase, ridge)
        uniform float uTime;
        varying float vU, vRole, vPhase, vRidge;
        void main() {
          vec3 p = position;
          // Gentle cosmic breathing sway strongest out on canopy tips
          float sway = smoothstep(0.35, 1.0, aMeta.x) * 0.14;
          p.x += sin(uTime * 0.95 + aMeta.z + aMeta.x * 3.0) * sway;
          vU = aMeta.x; vRole = aMeta.y; vPhase = aMeta.z; vRidge = aMeta.w;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime, uAlpha, uDoom, uBeat;
        varying float vU, vRole, vPhase, vRidge;
        void main() {
          if (uAlpha < 0.01) discard;
          // Luminous energy pulse climbing roots -> waist core -> sprawling canopy
          float flow = 0.55 + 0.45 * sin(vU * 14.0 - uTime * 2.8 + vPhase);
          float waistGlow = exp(-pow((vU - 0.41) * 4.2, 2.0));
          // Normal Spider-verse palette: Crimson/Amber roots -> blazing White-Cyan waist -> Responsibility Blue/Violet crown!
          vec3 colRoot = vec3(1.05, 0.22, 0.24);
          vec3 colCore = vec3(1.35, 1.05, 0.62);
          vec3 colCrown = vec3(0.24, 0.72, 1.48);
          vec3 spider = mix(colRoot, colCore, smoothstep(0.05, 0.42, vU));
          spider = mix(spider, colCrown, smoothstep(0.45, 0.92, vU));
          // Secret Emerald Protocol: exact glowing forest-green / mint / silver tree!
          vec3 doom = mix(vec3(0.08, 0.42, 0.24), vec3(0.45, 1.38, 0.78), waistGlow * 0.7 + flow * 0.3);
          doom = mix(doom, vec3(0.68, 0.84, 0.78), smoothstep(0.65, 1.0, vU) * 0.45);
          vec3 col = mix(spider, doom, uDoom);
          float lum = (0.38 + 0.62 * vRidge) * (0.48 + 0.34 * flow + waistGlow * 0.36 + uBeat * 0.16);
          float a = uAlpha * (0.18 + waistGlow * 0.16);
          gl_FragColor = vec4(col * lum * a, a);
        }
      `,
    });
    const tubes = new Mesh(tubeGeo, this.tubeMat);
    tubes.frustumCulled = false;
    tubes.renderOrder = 3;

    // Layer B: Fine branching twigs & curling root rivers
    this.twigMat = new ShaderMaterial({
      ...addBlend,
      uniforms: { uTime: { value: 0 }, uAlpha: { value: 0 }, uDoom: { value: 0 } },
      vertexShader: /* glsl */ `
        attribute vec2 aMeta;
        varying float vRole, vPhase;
        void main() {
          vRole = aMeta.x; vPhase = aMeta.y;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime, uAlpha, uDoom;
        varying float vRole, vPhase;
        void main() {
          if (uAlpha < 0.01) discard;
          float shimmer = 0.55 + 0.45 * sin(uTime * 2.2 + vPhase);
          vec3 spider = mix(vec3(0.95, 0.28, 0.28), vec3(0.28, 0.74, 1.35), vRole);
          vec3 doom = mix(vec3(0.14, 0.65, 0.36), vec3(0.65, 0.86, 0.76), vRole);
          vec3 col = mix(spider, doom, uDoom) * shimmer;
          gl_FragColor = vec4(col * uAlpha * 0.24, uAlpha * 0.24);
        }
      `,
    });
    const twigs = new LineSegments(twigGeo, this.twigMat);
    twigs.frustumCulled = false;
    twigs.renderOrder = 3;

    // Layer C: Luminous canopy nebula puffs & drifting core sparks
    this.ptMat = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
      uniforms: { uTime: { value: 0 }, uAlpha: { value: 0 }, uDoom: { value: 0 }, uBeat: { value: 0 }, uScale: { value: 900 } },
      vertexShader: /* glsl */ `
        attribute vec4 aMeta; // (size, phase, role, alpha)
        uniform float uTime, uScale, uBeat;
        varying vec2 vMeta;
        void main() {
          vec3 p = position;
          p.y += sin(uTime * 0.75 + aMeta.y) * 0.22;
          p.x += cos(uTime * 0.6 + aMeta.y * 1.4) * 0.14;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          float d = max(-mv.z, 1.0);
          gl_PointSize = clamp(uScale * aMeta.x * (0.28 + uBeat * 0.08) / d, 2.0, 140.0);
          vMeta = vec2(aMeta.z, aMeta.w);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uAlpha, uDoom;
        varying vec2 vMeta;
        void main() {
          float d = length(gl_PointCoord - 0.5) * 2.0;
          if (d > 1.0) discard;
          float soft = pow(1.0 - d, 2.4);
          // Canopy mixes Responsibility Blue + Violet + Cyan; Core glows Amber-White (or Emerald-Mint in Doom!)
          vec3 spiderCore = vec3(1.15, 0.78, 0.36);
          vec3 spiderCrown = mix(vec3(0.24, 0.62, 1.38), vec3(0.68, 0.26, 1.15), step(0.92, vMeta.x));
          vec3 spider = mix(spiderCore, spiderCrown, smoothstep(0.45, 0.9, vMeta.x));
          vec3 doom = mix(vec3(0.25, 1.25, 0.68), vec3(0.45, 0.78, 0.85), smoothstep(0.5, 0.95, vMeta.x));
          vec3 col = mix(spider, doom, uDoom);
          float a = soft * vMeta.y * uAlpha * 0.22;
          gl_FragColor = vec4(col * a, a);
        }
      `,
    });
    const puffs = new Points(ptGeo, this.ptMat);
    puffs.frustumCulled = false;
    puffs.renderOrder = 2;

    // Layer D: Inner radiant trunk core glow billboard (gives the backlit trunk radiance from Image 2!)
    this.coreMat = new ShaderMaterial({
      ...addBlend,
      side: 2,
      uniforms: { uTime: { value: 0 }, uAlpha: { value: 0 }, uDoom: { value: 0 }, uBeat: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime, uAlpha, uDoom, uBeat;
        varying vec2 vUv;
        void main() {
          vec2 p = vUv - 0.5;
          float sx = p.x * 2.8, sy = p.y * 1.9;
          float core = exp(-(sx * sx * 3.8 + sy * sy * 2.4));
          float halo = exp(-(sx * sx * 1.2 + sy * sy * 1.1)) * 0.48;
          float pulse = 0.88 + 0.14 * sin(uTime * 2.6) + uBeat * 0.22;
          vec3 spider = mix(vec3(1.1, 0.28, 0.26), vec3(0.32, 0.82, 1.35), smoothstep(0.3, 0.85, vUv.y));
          spider = mix(spider, vec3(1.35, 1.12, 0.72), core * 0.8);
          vec3 doom = mix(vec3(0.14, 0.85, 0.42), vec3(0.75, 1.28, 0.92), core);
          vec3 col = mix(spider, doom, uDoom) * (core * 0.42 + halo * 0.48) * pulse * uAlpha * 0.48;
          gl_FragColor = vec4(col, clamp(core * 0.45 + halo * 0.45, 0.0, 1.0) * uAlpha * 0.38);
        }
      `,
    });
    this.corePlane = new Mesh(new PlaneGeometry(11, 14), this.coreMat);
    this.corePlane.position.set(0, 6.2, -0.4);
    this.corePlane.frustumCulled = false;
    this.corePlane.renderOrder = 2;

    this.group.add(this.corePlane, puffs, twigs, tubes);
    this.group.visible = false;
  }

  update(
    camQuat: Quaternion,
    time: number,
    alpha: number,
    doom: number,
    beat: number,
    scalePx: number,
    pullReveal: number,
    spanX = 1,
  ) {
    if (alpha < 0.01) {
      this.group.visible = false;
      return;
    }
    this.group.visible = true;
    const sc = 0.84 + 0.16 * pullReveal;
    // Scale atmospheric filament backing horizontally to hug the responsive wide tree crown!
    this.group.scale.set(sc * (0.85 + 0.25 * spanX), sc, sc);
    this.corePlane.quaternion.copy(camQuat);

    this.tubeMat.uniforms.uTime.value = time;
    this.tubeMat.uniforms.uAlpha.value = alpha;
    this.tubeMat.uniforms.uDoom.value = doom;
    this.tubeMat.uniforms.uBeat.value = beat;

    this.twigMat.uniforms.uTime.value = time;
    this.twigMat.uniforms.uAlpha.value = alpha;
    this.twigMat.uniforms.uDoom.value = doom;

    this.ptMat.uniforms.uTime.value = time;
    this.ptMat.uniforms.uAlpha.value = alpha;
    this.ptMat.uniforms.uDoom.value = doom;
    this.ptMat.uniforms.uBeat.value = beat;
    this.ptMat.uniforms.uScale.value = scalePx;

    this.coreMat.uniforms.uTime.value = time;
    this.coreMat.uniforms.uAlpha.value = alpha;
    this.coreMat.uniforms.uDoom.value = doom;
    this.coreMat.uniforms.uBeat.value = beat;

    this.group.updateMatrixWorld(true);
  }
}
