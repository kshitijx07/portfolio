/**
 * COMIC-DNA IN 3D GLSL SHADERS
 * Every visual comic trait lives directly INSIDE the 3D shader pipeline:
 *  - 3-band quantized cel-shaded lighting (smooth rim + comic light steps)
 *  - Mathematical Fresnel ink outlines & crisp bevel ink edges on every 3D slab
 *  - Rotated 45° Ben-Day halftone dots embedded inside 3D shadow bands & sky gradients
 *  - Camera-velocity radial speed lines & subtle chromatic split on high-speed scrolls
 *  - Exact Image 1 color grading (Webline White, Queens Crimson, Responsibility Blue, Alley Brick, Venom Trace)
 */

export const COMMON = /* glsl */ `
precision highp float;
uniform vec3 uHorizon, uZenith, uGlow, uGlowDir;
uniform float uGlowSize, uFog, uTime, uBeat, uDoom;
uniform vec3 uEye;

float hash1(float n){ return fract(sin(n * 91.3458) * 47453.5453); }
float hash2(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash2(i), hash2(i+vec2(1,0)), f.x), mix(hash2(i+vec2(0,1)), hash2(i+vec2(1,1)), f.x), f.y); }

// Rotated 45-degree comic Ben-Day halftone pattern
float halftone(vec2 p, float scale, float coverage){
  vec2 rp = mat2(0.7071, -0.7071, 0.7071, 0.7071) * p;
  vec2 g = fract(rp / scale) - 0.5;
  float r = clamp(coverage, 0.0, 1.0) * 0.44;
  return smoothstep(r + 0.06, r - 0.06, length(g));
}

vec3 sky(vec3 d){
  float up = smoothstep(-.04, .68, d.y);
  vec3 c = mix(uHorizon, uZenith, up);
  float g = max(dot(d, uGlowDir), 0.);
  // Stepped atmospheric halo like hand-painted comic backgrounds
  float glowStep = pow(g, uGlowSize) * .58 + pow(g, uGlowSize * 9.) * .95;
  c += uGlow * mix(glowStep, floor(glowStep * 5.) / 5., 0.25);
  // Secret forest-green incursion grade baked directly into 3D sky shader
  if (uDoom > .001) {
    vec3 dSky = mix(vec3(.02, .16, .085), vec3(.004, .028, .014), up);
    dSky += vec3(.22, 1.35, .62) * pow(g, uGlowSize * .9) * .68;
    c = mix(c, dSky, uDoom);
  }
  return c;
}
float fogAmount(vec3 p){
  float d = distance(p, uEye) * uFog;
  float low = exp(-max(p.y, 0.) * .13);
  return 1. - exp(-pow(d, 1.6) * mix(.62, 1.25, low));
}
vec3 applyFog(vec3 c, vec3 p){
  vec3 v = normalize(p - uEye);
  v.y = max(v.y, 0.);
  return mix(c, sky(v), fogAmount(p));
}
`;

const SLAB_XF = /* glsl */ `
precision highp float;
precision highp sampler2D;
uniform sampler2D uLayout;
uniform int uA, uB;
uniform float uT, uStagger, uFall, uSpin, uFlip, uPart, uFloat, uTimeV, uIncursion, uIncursionOn, uIncursionT, uTreeOn, uTreeT;
uniform vec3 uCenter, uAim, uShrinePos;
in vec3 position; in vec3 axis;

float hashV(float n){ return fract(sin(n * 91.3458) * 47453.5453); }
vec4 qmul(vec4 a, vec4 b){ return vec4(a.w*b.xyz + b.w*a.xyz + cross(a.xyz, b.xyz), a.w*b.w - dot(a.xyz, b.xyz)); }
vec3 qrot(vec4 q, vec3 v){ return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }
float bounce(float t){
  if (t < .62) return (t/.62)*(t/.62);
  if (t < .84) { float u = (t-.73)/.11; return 1. - .07*(1.-u*u); }
  float u = (t-.92)/.08; return 1. - .015*(1.-u*u);
}

struct Slab { vec3 p; vec4 q; vec3 h; float glow; float t; };
Slab slab(){
  int i = gl_InstanceID;
  vec4 a0 = texelFetch(uLayout, ivec2(i, uA*3), 0), b0 = texelFetch(uLayout, ivec2(i, uB*3), 0);
  vec4 a1 = texelFetch(uLayout, ivec2(i, uA*3+1), 0), b1 = texelFetch(uLayout, ivec2(i, uB*3+1), 0);
  vec4 a2 = texelFetch(uLayout, ivec2(i, uA*3+2), 0), b2 = texelFetch(uLayout, ivec2(i, uB*3+2), 0);
  float r = hashV(float(i) + 3.7), t = clamp(uT * (1. + uStagger) - b2.w * uStagger, 0., 1.);
  float e = t*t*t*(t*(t*6.-15.)+10.);
  Slab s; s.t = e;
  vec3 mid = mix(a0.xyz, b0.xyz, e);
  float travel = distance(a0.xyz, b0.xyz);
  mid.y += sin(3.14159 * e) * min(travel * .16, 5.2) * (.4 + r);
  vec3 fall = vec3(mix(a0.xz, b0.xz, 1. - (1.-t)*(1.-t)), 0.).xzy;
  fall.y = mix(a0.y, b0.y, bounce(t));
  s.p = mix(mid, fall, uFall);
  if (dot(a1, b1) < 0.) b1 = -b1;
  s.q = normalize(mix(a1, b1, mix(e, min(1., t*1.35), uFall)));
  float turn = 6.28318 * e * uSpin * step(.35, r + uFlip) * step(.02, travel);
  vec3 ax = normalize(vec3(hashV(float(i)+.1), hashV(float(i)+.2), hashV(float(i)+.3)) - .5);
  ax = normalize(mix(ax, vec3(1,0,0), uFlip));
  s.q = qmul(vec4(ax * sin(turn*.5), cos(turn*.5)), s.q);
  s.h = mix(a2.xyz, b2.xyz, e);
  s.glow = mix(a0.w, b0.w, smoothstep(.6, 1., e));
  // Part slabs gracefully around the camera ray while morphing
  vec3 off = s.p - uCenter; float along = dot(off, uAim); vec3 side = off - uAim * along; float gap = length(side) + .001;
  float clear = uPart * smoothstep(0., .12, t) * smoothstep(1., .8, t) * smoothstep(-7., -2., along) * smoothstep(20., 9., along);
  s.p += side / gap * (sqrt(gap * gap + clear * clear) - gap);
  s.p.y = max(s.p.y, min(s.h.z, max(a0.y, b0.y)));
  s.p += qrot(s.q, vec3(0,0,1)) * sin(uTimeV * (.25 + r*.3) + r * 40.) * uFloat * (.4 + r) * s.h.z;

  // Multi-axis X / Y / Z Two-World Incursion dynamics (active ONLY on Screen 0 opening)
  if (uIncursionOn > .001) {
    vec3 core = vec3(0., 10.6, 0.);
    vec3 axisA = normalize(vec3(0.42, 0.84, 0.28));
    vec3 axisB = normalize(vec3(-0.36, -0.82, 0.34));
    vec3 pushDir = normalize(vec3(6.4, -2.8, -2.6));
    float slam = uIncursion;
    if (i < 680) {
      vec3 cA = vec3(-6.4, 13.4, 2.6);
      float ang = uIncursionT * 0.22 + slam * 0.65;
      vec4 spinQ = vec4(axisA * sin(ang * .5), cos(ang * .5));
      vec3 relA = qrot(spinQ, s.p - cA);
      vec3 targetA = cA + pushDir * (slam * 3.15) + relA;
      s.p = mix(s.p, targetA, uIncursionOn);
      s.q = normalize(mix(s.q, qmul(spinQ, s.q), uIncursionOn));
    } else if (i < 1360) {
      vec3 cB = vec3(6.4, 7.8, -2.6);
      float ang = -(uIncursionT * 0.26 + slam * 0.72);
      vec4 spinQ = vec4(axisB * sin(ang * .5), cos(ang * .5));
      vec3 relB = qrot(spinQ, s.p - cB);
      vec3 targetB = cB - pushDir * (slam * 3.15) + relB;
      s.p = mix(s.p, targetB, uIncursionOn);
      s.q = normalize(mix(s.q, qmul(spinQ, s.q), uIncursionOn));
    } else {
      vec3 radDir = normalize(s.p - core + vec3(.001, .002, .001));
      float burst = slam * (1.1 + r * 3.6) + sin(uIncursionT * 2.2 + r * 12.) * .22;
      float spinD = uIncursionT * (0.45 + r * 0.9) + slam * 2.8;
      vec3 dAx = normalize(vec3(hashV(float(i)+1.1)-.5, hashV(float(i)+2.3)-.5, hashV(float(i)+3.7)-.5));
      vec4 spinQ = vec4(dAx * sin(spinD * .5), cos(spinD * .5));
      s.p += radDir * burst * uIncursionOn;
      s.q = normalize(mix(s.q, qmul(spinQ, s.q), uIncursionOn));
    }
  }

  // Organic sway, paper-leaf flutter, crate bob, halo orbit & secret monolith beacon on Act 07 World Tree
  if (uTreeOn > .001) {
    if (i >= 460 && i < 1340) {
      float bIdx = floor(float(i - 460) / 110.);
      float local = float(i - 460) - bIdx * 110.;
      float isLeaf = step(62., local);
      float sway = (0.05 + isLeaf * 0.18) * uTreeOn;
      s.p.x += sin(uTreeT * (0.95 + isLeaf * 0.55) + bIdx * 1.7 + r * 5.) * sway;
      s.p.y += cos(uTreeT * (0.85 + isLeaf * 0.6) + bIdx * 2.1 + r * 4.) * sway * 0.72;
      if (isLeaf > 0.5) {
        float fl = sin(uTreeT * (1.8 + r * 1.6) + r * 20.) * 0.36 * uTreeOn;
        vec4 lq = vec4(normalize(vec3(0.4, 0.9, 0.2)) * sin(fl * .5), cos(fl * .5));
        s.q = normalize(qmul(lq, s.q));
      }
    } else if (i >= 1480 && i < 1600) {
      s.p.y += sin(uTreeT * 1.15 + r * 24.) * 0.22 * uTreeOn;
      float rot = sin(uTreeT * 0.55 + r * 12.) * 0.18 * uTreeOn;
      vec4 cq = vec4(0., sin(rot * .5), 0., cos(rot * .5));
      s.q = normalize(qmul(cq, s.q));
    } else if (i >= 1600 && i < 1780) {
      vec3 tCenter = vec3(0., 8.2, -10.);
      float isLoose = step(1708., float(i));
      float orbitSpeed = mix(0.14, 0.22, isLoose);
      float ang = uTreeT * orbitSpeed * (mod(float(i), 2.) > .5 ? 1. : -0.78);
      vec4 oq = vec4(0., sin(ang * .5), 0., cos(ang * .5));
      vec3 rel = qrot(oq, s.p - tCenter);
      if (isLoose > 0.5) {
        rel.y += sin(uTreeT * 1.05 + r * 22.) * 0.52;
        float pf = sin(uTreeT * 2.1 + r * 18.) * 0.48 * uTreeOn;
        s.q = normalize(qmul(vec4(normalize(vec3(0.6, 0.4, 0.7)) * sin(pf * .5), cos(pf * .5)), s.q));
      }
      s.p = mix(s.p, tCenter + rel, uTreeOn);
      s.q = normalize(mix(s.q, qmul(oq, s.q), uTreeOn));
    } else if (i >= 1790 && i <= 1792) {
      float ang = uTreeT * 1.25;
      vec4 rq = vec4(0., sin(ang * .5), 0., cos(ang * .5));
      vec3 rel = qrot(rq, s.p - uShrinePos);
      rel.y += sin(uTreeT * 2.2 + float(i) * 2.1) * 0.22;
      s.p = mix(s.p, uShrinePos + rel, uTreeOn);
      s.q = normalize(mix(s.q, qmul(rq, s.q), uTreeOn));
    } else if (i == 1793) {
      s.p.y += sin(uTreeT * 1.9) * 0.2 * uTreeOn;
      float spin = uTreeT * 0.9 * uTreeOn;
      s.q = normalize(qmul(vec4(0., sin(spin * .5), 0., cos(spin * .5)), s.q));
    }
  }
  return s;
}
vec3 local(Slab s){
  float b = min(min(s.h.x, min(s.h.y, s.h.z)) * .42, .048);
  return position * (s.h - b * (1. - axis));
}
`;

export const SLAB_VERT = SLAB_XF + /* glsl */ `
uniform mat4 viewProj, uShadowMat;
uniform float uClip;
out vec3 vPos, vNormal, vLocal, vHalf, vFace, vShadow;
flat out int vId; flat out float vGlow; out float vClip;
void main(){
  Slab s = slab();
  vec3 l = local(s), n = position * axis;
  vPos = s.p + qrot(s.q, l);
  vNormal = qrot(s.q, n); vLocal = l; vHalf = s.h; vFace = n; vGlow = s.glow; vId = gl_InstanceID;
  vec4 sh = uShadowMat * vec4(vPos + vNormal * .05, 1.); vShadow = sh.xyz;
  vClip = uClip > 0. ? vPos.y : 1.;
  gl_Position = viewProj * vec4(vPos, 1.);
}`;

export const DEPTH_VERT = SLAB_XF + /* glsl */ `
uniform mat4 viewProj;
void main(){ Slab s = slab(); gl_Position = viewProj * vec4(s.p + qrot(s.q, local(s)), 1.); }`;
export const DEPTH_FRAG = /* glsl */ `precision mediump float; out vec4 o; void main(){ o = vec4(1.); }`;

const SHADOW = /* glsl */ `
precision highp sampler2DShadow;
uniform sampler2DShadow uShadow;
uniform float uShadowTexel, uShadowOn;
float shadowAt(vec3 s, vec2 seed){
  if (uShadowOn < .5 || s.x < .01 || s.x > .99 || s.y < .01 || s.y > .99 || s.z > 1.) return 1.;
  float a = hash2(seed) * 6.283, sum = 0.; vec2 e = vec2(cos(a), sin(a)) * uShadowTexel;
  s.z -= .0012;
  sum += texture(uShadow, vec3(s.xy + e * .7, s.z)); sum += texture(uShadow, vec3(s.xy - e * .7, s.z));
  sum += texture(uShadow, vec3(s.xy + e.yx * vec2(-1.7,1.7), s.z)); sum += texture(uShadow, vec3(s.xy + e.yx * vec2(1.7,-1.7), s.z));
  vec2 edge = smoothstep(vec2(0.), vec2(.08), s.xy) * smoothstep(vec2(0.), vec2(.08), 1. - s.xy);
  return mix(1., sum * .25, edge.x * edge.y);
}
uniform vec4 uLamp[4];
uniform vec3 uLampColor[4];
vec3 lamps(vec3 p, vec3 n){
  vec3 c = vec3(0.);
  for (int i = 0; i < 4; i++) {
    vec3 d = uLamp[i].xyz - p; float r2 = dot(d, d), k = 1. - smoothstep(0., uLamp[i].w * uLamp[i].w, r2);
    c += uLampColor[i] * k * k * (.25 + .75 * max(dot(n, d) / sqrt(r2 + .001), 0.)) / (1. + r2 * .35);
  }
  return c;
}
`;

export const SLAB_FRAG = COMMON + SHADOW + /* glsl */ `
in vec3 vPos, vNormal, vLocal, vHalf, vFace, vShadow;
flat in int vId; flat in float vGlow; in float vClip;
uniform sampler2D uInfo;
uniform sampler2D uAtlas;
uniform vec3 uKey, uKeyDir, uSlab, uNo, uYes, uWaveColor;
uniform float uAmbient, uPower, uStamp, uWave, uHover, uFlat, uCheap, uIncursionOn, uTreeOn, uHoverGroup;
layout(location = 0) out vec4 o;

float glyph(float c, vec2 uv, vec2 gx, vec2 gy){
  if (uv.x < 0. || uv.x > 1. || uv.y < 0. || uv.y > 1. || c < .5) return 0.;
  vec2 cell = vec2(mod(c, 8.), floor(c / 8.));
  return textureGrad(uAtlas, (cell + vec2(uv.x, 1. - uv.y)) / 8., gx / 8., gy / 8.).r;
}
float stamp(vec2 p, vec2 half_, vec2 dx, vec2 dy){
  float size = min(half_.y * .62, half_.x * .5), n = 0.;
  vec4 a = texelFetch(uInfo, ivec2(vId, 1), 0) * 255., b = texelFetch(uInfo, ivec2(vId, 2), 0) * 255., c = texelFetch(uInfo, ivec2(vId, 3), 0) * 255.;
  float len = 0.; for (int i = 0; i < 4; i++) if (a[i] > .5) len += 1.;
  vec2 cs = vec2(size * .66, size);
  vec2 q = vec2(p.x + len * cs.x * .5, p.y + size * .22) / cs;
  int i = int(floor(q.x));
  if (i >= 0 && i < 4) n = max(n, glyph(a[i], vec2(fract(q.x), q.y), dx / cs, dy / cs));
  float clen = 0.; for (int k = 0; k < 4; k++) { if (b[k] > .5) clen += 1.; if (c[k] > .5) clen += 1.; }
  vec2 cs2 = cs * .4;
  vec2 q2 = vec2(p.x + clen * cs2.x * .5, p.y + size * .74) / cs2;
  int j = int(floor(q2.x));
  if (j >= 0 && j < 8) n = max(n, .8 * glyph(j < 4 ? b[j] : c[j-4], vec2(fract(q2.x), q2.y), dx / cs2, dy / cs2));
  return n;
}

void main(){
  if (vClip < 0.) discard;
  float r = hash1(float(vId) + 1.3);
  vec4 info = texelFetch(uInfo, ivec2(vId, 0), 0);
  float ok = info.r;
  vec3 n = normalize(vNormal), v = normalize(uEye - vPos);

  vec2 uv = abs(vFace.z) > .5 ? vLocal.xy : abs(vFace.y) > .5 ? vLocal.xz : vLocal.zy;
  uv += r * 37.;
  float grain = uCheap > .5 ? .5 : noise(uv * 7.) * .55 + noise(uv * 31.) * .45;

  // Give slabs cohesive crimson, cobalt & slate suit-palette tint variation
  vec3 suitTint = mix(uSlab, mix(vec3(.09, .24, .48), vec3(.48, .11, .10), step(.55, r)), .28);
  // Distinct two-world identity during the Screen 0 incursion collision (World A crimson/cobalt vs World B slate/amber-cyan or emerald/silver!)
  if (uIncursionOn > .01) {
    vec3 wATint = mix(vec3(.08, .22, .56), vec3(.62, .12, .11), step(.48, r));
    vec3 wBTint = mix(vec3(.12, .14, .22), vec3(.72, .38, .12), step(.58, r));
    vec3 coreTint = vec3(.95, .62, .22);
    vec3 incTint = vId < 680 ? wATint : vId < 1360 ? wBTint : coreTint;
    suitTint = mix(suitTint, incTint, uIncursionOn * .78);
  }
  vec3 doomTint = mix(vec3(.04, .14, .08), vec3(.14, .21, .18), step(.58, r));
  if (uIncursionOn > .01) {
    doomTint = mix(doomTint, vId < 680 ? vec3(.06, .18, .12) : vId < 1360 ? vec3(.28, .36, .34) : vec3(.22, .92, .52), uIncursionOn * .75);
  }
  // Act 07 1,794-block Timeline World Tree coloring + procedural bark/paper/stone/monolith micro-textures
  float groupMatch = 0.;
  float isShrine = 0.;
  vec3 shrineEmissive = vec3(0.);
  if (uTreeOn > .01) {
    vec2 faceRaw = abs(vFace.z) > .5 ? vLocal.xy : abs(vFace.y) > .5 ? vLocal.xz : vLocal.zy;
    vec2 faceHalf = max(abs(vFace.z) > .5 ? vHalf.xy : abs(vFace.y) > .5 ? vHalf.xz : vHalf.zy, vec2(.02));
    vec2 fuv = faceRaw / faceHalf; // clean centered -1..1 face coordinates
    float border = max(abs(fuv.x), abs(fuv.y));

    vec3 treeCol = vec3(.22, .10, .10);
    vec3 dTreeCol = vec3(.05, .14, .09);
    float myGroup = -1.;

    if (vId < 460) {
      // Sculpted bark trunk (0..279) & grounded roots (280..459): vertical fluted bark grooves + glowing sap fissures
      float bark = 0.5 + 0.5 * sin(fuv.x * 16.0 + (uCheap > .5 ? 0. : noise(uv * 6.5) * 4.2));
      float fissure = smoothstep(.78, .96, bark) * (vId < 280 ? 1. : .75);
      vec3 darkBark = vId < 280 ? vec3(.14, .06, .08) : vec3(.20, .09, .07);
      vec3 ridgeBark = vId < 280 ? vec3(.48, .15, .13) : vec3(.66, .24, .13);
      vec3 sapCol = vId < 280 ? vec3(.98, .58, .22) : vec3(.26, .74, .96);
      treeCol = mix(darkBark, ridgeBark, bark * .78);
      treeCol = mix(treeCol, sapCol, fissure * .46);
      vec3 dBark = mix(vec3(.03, .11, .07), vec3(.15, .36, .24), bark * .8);
      dTreeCol = mix(dBark, vec3(.26, .88, .52), fissure * .48);
    } else if (vId < 1340) {
      // 8 wide Timeline Branches (110 blocks each: 0..33 limb, 34..61 sub-twigs, 62..109 flat paper-leaf tiles)
      float bIdx = floor(float(vId - 460) / 110.);
      float local = float(vId - 460) - bIdx * 110.;
      float isLeaf = step(62., local);
      myGroup = bIdx;
      vec3 bLimb = mod(bIdx, 2.) < .5 ? vec3(.10, .25, .52) : vec3(.48, .11, .13);
      vec3 bLeaf = bIdx < 2. ? vec3(.92, .28, .24)
                 : bIdx < 4. ? vec3(.18, .62, .98)
                 : bIdx < 6. ? vec3(.98, .68, .16)
                 : vec3(.22, .82, .96);
      if (isLeaf < .5) {
        // Wood-metal segmented branch limb & sub-twig seams
        float seam = 1. - smoothstep(.04, .14, abs(fract(fuv.y * 2.5 + .5) - .5));
        float bGrain = 0.5 + 0.5 * sin(fuv.x * 14. + fuv.y * 3.);
        treeCol = bLimb * (.78 + .32 * bGrain) + vec3(.14, .22, .30) * seam * .35;
        dTreeCol = mix(vec3(.07, .24, .16), vec3(.22, .56, .38), bGrain * .65 + seam * .2);
      } else {
        // Flat printed comic-paper leaf sheet: warm paper base + crisp center fold crease + faint note lines & stipple
        vec3 paperCol = mix(bLeaf, vec3(.95, .92, .86), .42);
        float fold = exp(-abs(fuv.x) * 18.);
        float inkRule = step(.72, fract(fuv.y * 3.8 + .15)) * (1. - step(.82, abs(fuv.x)));
        float fiber = uCheap > .5 ? .5 : noise(uv * 18.);
        float stipple = halftone(fuv * 14., 2.2, .32);
        treeCol = paperCol * (.88 + .16 * fiber);
        treeCol = mix(treeCol, bLeaf * .62, inkRule * .26 + stipple * .16);
        treeCol = mix(treeCol, vec3(.99, .97, .92), fold * .28);
        vec3 dPaper = mix(vec3(.24, .76, .48), vec3(.72, .80, .78), step(.48, r));
        dTreeCol = mix(dPaper, vec3(.08, .28, .18), inkRule * .28 + stipple * .14) + fold * .16;
      }
    } else if (vId < 1400) {
      // 4 Corner Obelisk Pillars (15 blocks each): carved stone panel border + inlaid glowing seams
      float obIdx = floor(float(vId - 1340) / 15.);
      myGroup = 10. + obIdx;
      float frame = smoothstep(.62, .76, border) * (1. - smoothstep(.82, .92, border));
      float inner = step(.52, abs(fuv.x)) < .5 ? 0. : 1.;
      vec3 stone = mix(vec3(.13, .16, .24), vec3(.28, .20, .24), step(.5, mod(obIdx, 2.)));
      vec3 trim = mod(obIdx, 2.) < .5 ? vec3(.24, .78, .98) : vec3(.95, .42, .24);
      treeCol = mix(stone, trim, frame * .72 + (1. - inner) * .12);
      dTreeCol = mix(vec3(.07, .14, .11), vec3(.32, .88, .58), frame * .72);
    } else if (vId < 1480) {
      // 2 Stepped Basin Arch Plinths: carved slab inlays
      float pIdx = floor(float(vId - 1400) / 40.);
      myGroup = 14. + pIdx;
      float panel = smoothstep(.58, .72, border) * (1. - smoothstep(.80, .92, border));
      treeCol = mix(vec3(.14, .16, .22), pIdx < .5 ? vec3(.24, .64, .96) : vec3(.96, .58, .22), panel * .62);
      dTreeCol = mix(vec3(.06, .13, .10), vec3(.30, .78, .52), panel * .62);
    } else if (vId < 1600) {
      // 120 Floating Data Crates: X-brace tech panel + glowing corner runes
      myGroup = 16.;
      float xBrace = smoothstep(.86, .95, 1. - abs(abs(fuv.x) - abs(fuv.y)));
      float frame = smoothstep(.66, .78, border) * (1. - smoothstep(.84, .94, border));
      vec3 crateBase = mix(vec3(.14, .22, .36), vec3(.34, .15, .18), step(.55, r));
      vec3 crateGlow = step(.55, r) < .5 ? vec3(.24, .82, .98) : vec3(.98, .60, .20);
      treeCol = mix(crateBase, crateGlow, max(frame * .7, xBrace * .42));
      dTreeCol = mix(vec3(.07, .16, .12), vec3(.36, .88, .58), max(frame * .68, xBrace * .4));
    } else if (vId < 1780) {
      // Orbital halo ring & fluttering loose paper sparks
      float isPaper = step(1708., float(vId));
      if (isPaper > .5) {
        float fold = exp(-abs(fuv.x) * 16.);
        vec3 baseP = mix(vec3(.22, .62, .96), vec3(.98, .62, .22), step(.5, r));
        treeCol = mix(baseP, vec3(.96, .93, .88), .44 + fold * .28);
        dTreeCol = mix(vec3(.28, .82, .52), vec3(.72, .80, .76), step(.5, r));
      } else {
        float seam = smoothstep(.68, .84, border);
        treeCol = mix(vec3(.18, .44, .86), vec3(.96, .58, .18), step(.52, r)) + seam * .2;
        dTreeCol = mix(vec3(.24, .68, .44), vec3(.68, .76, .72), step(.5, r)) + seam * .18;
      }
    } else {
      // 1780..1793: SECRET EMERALD CITADEL MONOLITH EASTER EGG (pulses emerald even in normal mode!)
      isShrine = 1.;
      myGroup = 20.;
      float sigilA = smoothstep(.82, .95, 1. - abs(abs(fuv.x) - abs(fuv.y) * .85));
      float sigilB = smoothstep(.78, .92, 1. - abs(fuv.x));
      float ring = smoothstep(.62, .76, border) * (1. - smoothstep(.80, .92, border));
      float pulse = .65 + .35 * sin(uTime * 3.1 + float(vId) * .45);
      float rune = max(max(sigilA * .75, sigilB * .55), ring);
      treeCol = mix(vec3(.05, .09, .08), vec3(.14, .28, .22), border * .5);
      dTreeCol = mix(vec3(.04, .12, .08), vec3(.18, .38, .28), border * .5);
      shrineEmissive = vec3(.14, 1.05, .52) * (0.28 + rune * 1.15) * pulse;
    }

    suitTint = mix(suitTint, treeCol, uTreeOn * .88);
    doomTint = mix(doomTint, dTreeCol, uTreeOn * .88);
    if (uHoverGroup > -.5 && myGroup > -.5 && abs(myGroup - uHoverGroup) < .5) groupMatch = 1.;
  }
  vec3 base = mix(suitTint, doomTint, uDoom) * (.65 + .45 * r) * (.8 + .4 * grain);
  float rough = mix(.32, .56, grain);

  float sh = shadowAt(vShadow, gl_FragCoord.xy);
  float nl = dot(n, uKeyDir);
  // TRUE 3-BAND COMIC CEL SHADING mixed smoothly with PBR shading
  float cel = smoothstep(.02, .12, nl) * .58 + smoothstep(.46, .56, nl) * .42;
  float diff = mix(max(nl, 0.), cel, .62) * sh;

  // Embed Ben-Day halftone dots directly inside the 3D SHADOW BANDS!
  float shadowBand = (1. - smoothstep(.05, .42, max(nl, 0.) * sh)) * (1. - uFlat);
  float dots = halftone(gl_FragCoord.xy, 6.2, shadowBand * .78);

  vec3 ambient = mix(uHorizon * .58, uZenith * .85 + uHorizon * .25, n.y * .5 + .5) * uAmbient;
  ambient *= mix(.48, 1., smoothstep(0., 2.2, vPos.y));
  vec3 c = base * (uKey * diff + ambient * 2.2 + lamps(vPos, n) * 6.);
  // Carve crisp dark halftone ink dots inside the shadow regions
  c *= mix(1., .62, dots * .68);

  // Dual Comic Rim Lights: Cobalt Blue (left) + Crimson (right) — shifts to Emerald + Steel in Doom mode
  float fres = pow(1. - max(dot(n, v), 0.), 3.1);
  vec3 comicRim = mix(vec3(.14, .46, .92), vec3(.95, .24, .20), smoothstep(-.25, .35, n.x));
  vec3 doomRim = mix(vec3(.14, .92, .48), vec3(.68, .78, .72), smoothstep(-.25, .35, n.x));
  float sharpRim = smoothstep(.32, .52, fres);
  c += mix(comicRim, doomRim, uDoom) * sharpRim * (.55 + .45 * sh) * (1. - uFlat);

  // Specular comic highlight pop
  vec3 h = normalize(uKeyDir + v);
  float specPop = smoothstep(.86, .93, max(dot(n, h), 0.)) * sh * mix(1., .4, rough);
  c += vec3(.96, .96, .94) * specPop * .65;

  // Crisp comic ink bevel line drawn on every 3D chamfer edge
  vec3 rel = abs(vLocal) / max(vHalf, vec3(.01));
  float bevel = max(max(rel.x * rel.y, rel.y * rel.z), rel.x * rel.z);
  float inkLine = smoothstep(.87, .96, bevel) * (1. - uFlat * .75);

  // Stamped submission / project code on slab front
  float face = step(.5, abs(vFace.z));
  vec2 sp = vec2(vLocal.x * sign(vFace.z), vLocal.y);
  float lit = step(hash1(float(vId) + 9.1) * .16 + clamp((22. - vPos.z) / 124., 0., 1.) * .83, uPower - .001);
  vec3 tint = mix(uNo, uYes, ok);
  tint = mix(tint, mix(vec3(.65, .74, .68), vec3(.22, 1.75, .78), ok), uDoom);
  float wave = uWave > 0. ? smoothstep(uWave, uWave - 7., length(vPos.xz)) : 0.;
  tint = mix(tint, mix(uNo * .35, uWaveColor, ok), wave);
  float st = 0.;
  if (face > .5 && (uStamp > 0. || vGlow > .01)) st = stamp(sp, vHalf.xy, dFdx(sp), dFdy(sp));
  c = mix(c, c * .28 + tint * .58, st * uStamp * (1. - vGlow));
  float front = step(.5, vFace.z);
  float scan = .86 + .14 * sin(vLocal.y * 95. + uTime * 3.);
  vec2 edge = smoothstep(vec2(0.), vec2(.05), vHalf.xy - abs(vLocal.xy));
  vec3 screen = tint * mix(.45 + .25 * r, 1.9, st) * scan * edge.x * edge.y * (1. + uBeat * .35);
  c = mix(c, screen, vGlow * front * lit);
  c += tint * wave * (.1 * smoothstep(90., 55., uWave) + 1.5 * exp(-abs(length(vPos.xz) - uWave + 3.) * .42)) * (.06 + .94 * ok) * (.12 + exp(-vPos.y * .55)) * (.55 + .45 * grain);

  // Apply crisp Venom-Trace comic ink outline around chamfered bevels
  c = mix(c, vec3(.02, .018, .028), inkLine * .82);

  // Secret Monolith self-illuminates emerald sigils even before Doom mode is unlocked!
  if (isShrine > .5) c += shrineEmissive * uTreeOn * mix(.85, 1.45, uDoom);

  // Whole-group luminous amber/emerald highlight while hovering any branch, obelisk, plinth, crate, or monolith!
  if (groupMatch > .5) {
    vec3 hl = isShrine > .5
      ? vec3(.32, 1.82, .96)
      : mix(vec3(1.55, 1.05, .28), vec3(.42, 1.48, .92), uDoom);
    c = mix(c, hl, isShrine > .5 ? .58 : .48);
  }
  if (abs(float(vId) - uHover) < .5) c = mix(c, vec3(1.9, 1.55, .45), .82);
  c = applyFog(c, vPos);

  // At the finale, KSHITIJ locks crisp as Webline White / Deep Venom ink!
  vec3 ink = mix(vec3(.02, .018, .035), vec3(.96, .95, .93), .82) * (.85 + .15 * r) + st * uHorizon * .35;
  if (abs(float(vId) - uHover) < .5) ink = vec3(1.6, 1.2, .3);
  c = mix(c, ink, uFlat * ok * smoothstep(.28, .9, vFace.z));
  o = vec4(c, 1.);
}`;

export const FLOOR_VERT = /* glsl */ `
precision highp float;
in vec3 position; uniform mat4 viewProj, uShadowMat; uniform vec3 uCenter;
out vec3 vPos, vShadow; out vec4 vClipPos;
void main(){ vPos = position + vec3(uCenter.x, 0., uCenter.z); vShadow = (uShadowMat * vec4(vPos, 1.)).xyz;
  vClipPos = viewProj * vec4(vPos, 1.); gl_Position = vClipPos; }`;
export const FLOOR_FRAG = COMMON + SHADOW + /* glsl */ `
in vec3 vPos, vShadow; in vec4 vClipPos;
uniform sampler2D uMirror; uniform float uMirrorOn, uAmbient, uWave, uWet; uniform vec3 uKey, uKeyDir, uSlab, uWaveColor;
layout(location = 0) out vec4 o;
void main(){
  vec3 toEye = uEye - vPos; float dist = length(toEye); vec3 v = toEye / dist;
  float near = exp(-dist * .035);
  float puddle = smoothstep(.36, .62, noise(vPos.xz * .16) * .7 + noise(vPos.xz * .53 + 9.) * .3);
  float fine = noise(vPos.xz * 5.) * .6 + noise(vPos.xz * 19.) * .4;
  float wet = mix(.35, 1., puddle) * uWet;
  vec2 ripple = (vec2(noise(vPos.xz * 1.7 + uTime * .16), noise(vPos.zx * 1.7 - uTime * .13)) - .5) * mix(.05, .008, puddle);
  vec3 n = normalize(vec3(ripple.x, 1., ripple.y));
  vec3 rd = reflect(-v, n); rd.y = abs(rd.y);
  vec3 mirror = sky(rd);
  if (uMirrorOn > .5) {
    vec2 uv = vClipPos.xy / vClipPos.w * .5 + .5;
    uv += ripple * vec2(.9, 1.6) * (.25 + near);
    vec3 m = texture(uMirror, uv).rgb;
    float sp = mix(.012, .003, puddle);
    m = m * .4 + .15 * (texture(uMirror, uv + vec2(0., sp)).rgb + texture(uMirror, uv - vec2(0., sp)).rgb
      + texture(uMirror, uv + vec2(sp * .5, sp * 2.)).rgb + texture(uMirror, uv - vec2(sp * .5, sp * 2.)).rgb);
    mirror = m;
  }
  float sh = shadowAt(vShadow, gl_FragCoord.xy);
  float fres = mix(.14, 1., pow(1. - max(v.y, 0.), 3.));
  vec3 base = uSlab * (.35 + .4 * fine) * mix(1., .45, puddle);
  vec3 c = base * (uKey * max(uKeyDir.y, 0.) * sh + uHorizon * uAmbient + lamps(vPos, vec3(0,1,0)) * 5.);
  c += mirror * fres * wet * mix(.72, 1., sh);
  float w = uWave > 0. ? exp(-abs(length(vPos.xz) - uWave) * .55) : 0.;
  c += uWaveColor * w * .38;
  // Subtle geometric comic street-grid etched into the wet floor (emerald incursion veins in Doom mode)
  vec2 grid = abs(fract(vPos.xz * .25) - .5);
  float gl = 1. - smoothstep(.01, .04, min(grid.x, grid.y));
  vec3 gridCol = mix(vec3(.12, .42, .85), vec3(.9, .22, .2), step(.5, fract(vPos.x * .08)));
  gridCol = mix(gridCol, mix(vec3(.14, .9, .46), vec3(.52, .68, .58), step(.5, fract(vPos.x * .08))), uDoom);
  c += gridCol * gl * (.06 + uDoom * .09) * near;
  o = vec4(applyFog(c, vPos), 1.);
}`;

export const SKY_VERT = /* glsl */ `
precision highp float; in vec3 position; uniform mat4 uInvViewProj; out vec3 vDir;
void main(){ vec4 a = uInvViewProj * vec4(position.xy, 1., 1.), b = uInvViewProj * vec4(position.xy, -1., 1.); vDir = a.xyz/a.w - b.xyz/b.w; gl_Position = vec4(position.xy, 1., 1.); }`;
export const SKY_FRAG = COMMON + /* glsl */ `
in vec3 vDir; layout(location = 0) out vec4 o;
void main(){
  vec3 d = normalize(vDir); d.y = max(d.y, 0.);
  float drift = noise(vec2(d.x * 3. + uTime * .012, d.z * 3. + d.y * 5.)) * .6 + noise(vec2(d.x * 9. - uTime * .02, d.z * 9. + d.y * 13.)) * .4;
  vec3 c = sky(d) * (.9 + .2 * drift);
  // Hand-printed diagonal comic halftone shading sweeping up the backdrop sky!
  float band = smoothstep(.06, .58, d.y);
  float skyDot = halftone(gl_FragCoord.xy, 11.0, (1. - band) * .52);
  c = mix(c, c * 1.18 + uGlow * .07, skyDot * .42);
  // Dramatic movie intro diagonal spotlight shaft
  float shaft = exp(-abs(d.x * .72 - d.y * .48 + .15) * 9.) * .16;
  vec3 shaftCol = mix(vec3(.14, .45, .92), vec3(.92, .25, .22), smoothstep(-.3, .4, d.x));
  c += mix(shaftCol, vec3(.14, .95, .48), uDoom) * shaft;
  o = vec4(c, 1.);
}`;

export const POINT_VERT = /* glsl */ `
precision highp float;
in vec3 position; in vec4 look; uniform mat4 viewProj; uniform float uScale, uDust, uTimeP; uniform vec3 uEyeP;
out vec4 vLook;
void main(){
  vec3 p = position;
  if (uDust > .5) { p += vec3(sin(uTimeP * .11 + look.x * 60.), sin(uTimeP * .07 + look.y * 50.), cos(uTimeP * .09 + look.z * 40.)) * 1.4; p = mod(p - uEyeP + 14., 28.) - 14. + uEyeP; }
  gl_Position = viewProj * vec4(p, 1.);
  float d = max(gl_Position.w, .1);
  gl_PointSize = clamp(uScale * look.w / d, 0., uDust > .5 ? 22. : 420.);
  vLook = vec4(look.rgb, uDust > .5 ? smoothstep(.3, 3., d) * smoothstep(20., 7., d) : 1.);
  if (uDust > .5 && p.y < .05) vLook.a = 0.;
}`;
export const POINT_FRAG = COMMON + /* glsl */ `
in vec4 vLook; uniform float uDustF; layout(location = 0) out vec4 o;
void main(){ float d = length(gl_PointCoord - .5) * 2.; if (d > 1.) discard;
  if (uDustF > .5) { o = vec4((uHorizon + uGlow) * (.35 + vLook.r * .5) * smoothstep(1., .1, d) * vLook.a * .5, 1.); return; }
  float core = smoothstep(.09, .05, d), halo = pow(1. - d, 3.2);
  o = vec4(vLook.rgb * (core * 7. + halo * .55), 1.); }`;

export const PHONE_VERT = /* glsl */ `
precision highp float; in vec3 position; in vec2 uv; uniform mat4 viewProj, uModel; out vec2 vUv; out vec3 vPos;
void main(){ vUv = uv; vec4 p = uModel * vec4(position, 1.); vPos = p.xyz; gl_Position = viewProj * p; }`;
export const PHONE_FRAG = COMMON + /* glsl */ `
in vec2 vUv; in vec3 vPos; uniform sampler2D uTex; uniform float uOn; uniform vec3 uTint; layout(location = 0) out vec4 o;
void main(){ vec4 t = texture(uTex, vUv); if (t.a < .5) discard; o = vec4(applyFog(mix(vec3(.012), t.rgb * 1.5 * uTint, uOn), vPos), 1.); }`;

export const WEB_VERT = /* glsl */ `
precision highp float;
in vec3 position; in vec3 color;
uniform mat4 viewProj; uniform float uWebPulse;
out vec3 vCol;
void main(){
  vec3 p = position;
  p.y += sin(p.x * 0.14 + uWebPulse) * 0.18;
  vCol = color;
  gl_Position = viewProj * vec4(p, 1.);
}`;
export const WEB_FRAG = /* glsl */ `
precision highp float;
in vec3 vCol; uniform float uWebAlpha, uDoom;
out vec4 o;
void main(){
  vec3 dCol = mix(vec3(.12, .92, .48), vec3(.66, .76, .7), step(.4, vCol.r));
  o = vec4(mix(vCol, dCol, uDoom) * uWebAlpha * 1.55, uWebAlpha);
}`;

/* Dimensional fracture seam shader sitting directly between World A and World B on Screen 0 */
export const RIFT_VERT = /* glsl */ `
precision highp float;
in vec3 position; in vec2 uv;
uniform mat4 viewProj, uModel;
out vec2 vUv;
void main(){ vUv = uv; gl_Position = viewProj * uModel * vec4(position, 1.); }`;
export const RIFT_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv;
uniform float uTime, uRiftAlpha, uIncursion, uDoom, uBeat;
out vec4 o;
float hash2r(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float nr(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash2r(i), hash2r(i+vec2(1,0)), f.x), mix(hash2r(i+vec2(0,1)), hash2r(i+vec2(1,1)), f.x), f.y); }
void main(){
  vec2 p = vUv - .5;
  float r = length(p) * 2.;
  if (r > 1.) discard;
  float ang = atan(p.y, p.x);
  // Radial jagged fracture lightning veins radiating out of the impact core
  float n1 = nr(vec2(ang * 5. + uTime * .9, r * 6. - uTime * 2.2));
  float n2 = nr(vec2(p.x * 11. + uTime * 1.4, p.y * 11. - uTime * .8));
  float crack = exp(-abs(n1 - .5) * 26.) * smoothstep(1., .12, r);
  float crack2 = exp(-abs(p.y - (n2 - .5) * .38) * 18.) * smoothstep(.95, .05, abs(p.x) * 2.);
  float core = exp(-r * r * (9. - uIncursion * 4.2));
  float halo = exp(-r * 2.4) * .55;
  float pulse = 1. + uBeat * .42 + uIncursion * .85;

  vec3 hot = mix(vec3(1.5, .42, .18), vec3(.22, 1.5, .82), uDoom);
  vec3 edgeCol = mix(vec3(.22, .72, 1.45), vec3(.65, .78, .72), uDoom);
  vec3 c = hot * (core * 2.1 + crack * 1.35 + crack2 * 1.1) + edgeCol * (halo * .55 + crack * .65);
  float a = clamp((core + halo + crack * .7 + crack2 * .6) * smoothstep(1., .42, r) * uRiftAlpha, 0., 1.);
  o = vec4(c * pulse * a, a);
}`;

export const FS_VERT = /* glsl */ `precision highp float; in vec3 position; out vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`;
export const DOWN_FRAG = /* glsl */ `
precision highp float; in vec2 vUv; uniform sampler2D uTex; uniform vec2 uTexel; uniform float uFirst; out vec4 o;
void main(){ vec3 c = texture(uTex, vUv).rgb * .5;
  c += .125 * (texture(uTex, vUv + uTexel * vec2(1,1)).rgb + texture(uTex, vUv + uTexel * vec2(-1,1)).rgb + texture(uTex, vUv + uTexel * vec2(1,-1)).rgb + texture(uTex, vUv - uTexel).rgb);
  if (uFirst > .5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(.75, 1.7, l); c = min(c, vec3(8.)); }
  o = vec4(c, 1.); }`;
export const UP_FRAG = /* glsl */ `
precision highp float; in vec2 vUv; uniform sampler2D uTex; uniform vec2 uTexel; uniform float uGain; out vec4 o;
void main(){ vec3 c = texture(uTex, vUv).rgb * 4.; vec2 t = uTexel;
  c += 2. * (texture(uTex, vUv + vec2(t.x,0)).rgb + texture(uTex, vUv - vec2(t.x,0)).rgb + texture(uTex, vUv + vec2(0,t.y)).rgb + texture(uTex, vUv - vec2(0,t.y)).rgb);
  c += texture(uTex, vUv + t).rgb + texture(uTex, vUv - t).rgb + texture(uTex, vUv + vec2(t.x,-t.y)).rgb + texture(uTex, vUv + vec2(-t.x,t.y)).rgb;
  o = vec4(c / 16. * uGain, 1.); }`;

export const FINAL_FRAG = /* glsl */ `
precision highp float; in vec2 vUv;
uniform sampler2D uTex, uBloom;
uniform float uBloomOn, uExposure, uGrain, uSeed, uJolt, uVignette, uFade, uScrim, uBloomGain, uSpeed, uDoomPost;
uniform vec2 uRes;
out vec4 o;
float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main(){
  vec2 uv = vUv;
  // Scroll-velocity & power-cut chromatic aberration split!
  float ca = max(uJolt * .018, uSpeed * .007);
  float band = step(.91, h(vec2(floor(uv.y * 34.), floor(uSeed * 24.))));
  uv.x += band * uJolt * .042 * (h(vec2(uSeed, floor(uv.y * 34.))) - .5);
  vec2 off = (uv - .5) * ca;
  vec3 c = ca > .0008 ? vec3(texture(uTex, uv + off).r, texture(uTex, uv).g, texture(uTex, uv - off).b) : texture(uTex, uv).rgb;
  if (uBloomOn > .5) c += texture(uBloom, uv).rgb * uBloomGain;
  c *= uExposure;
  c = c * (1. + c * .06) / (1. + c * .92);
  c = pow(max(c, 0.), vec3(1. / 2.2));

  // Kinetic radial ACTION SPEED LINES radiating from center during fast scroll!
  vec2 p = uv - .5;
  float ang = atan(p.y, p.x);
  float dist = length(p);
  float spoke = step(.94, h(vec2(floor(ang * 38.), floor(uSeed * 10.))));
  float speedMask = spoke * smoothstep(.26, .62, dist) * clamp(uSpeed * 1.4, 0., 1.);
  vec3 speedCol = mix(mix(vec3(.14, .44, .92), vec3(.95, .28, .22), step(0., p.x)), vec3(.16, .95, .5), uDoomPost);
  c += speedCol * speedMask * .38;
  // Subtle forest-green atmospheric tint when secret protocol is active
  if (uDoomPost > .001) c = mix(c, c * vec3(.78, 1.08, .86), uDoomPost * .58);

  vec2 d = p * vec2(uRes.x / uRes.y > 1. ? 1. : .8, 1.);
  float vig = smoothstep(.26, .88, length(d));
  c *= 1. - uVignette * vig;
  c *= 1. - uScrim * smoothstep(1., .1, length((vUv - vec2(.5, .17)) / vec2(.7, .27)));
  float g = h(floor(vUv * uRes) + floor(uSeed * 24.) * 17.) - .5;
  c += g * uGrain * (1. - .5 * dot(c, vec3(.33)));
  o = vec4(c * uFade, 1.);
}`;
