/**
 * CITADEL GLSL 300 es SHADERS (adapted directly from the shivam.app multi-pass WebGL2 core architecture):
 *   - GPU DataTexture morphing of 1,400 chamfered obsidian-iron slabs across 6 sovereign formations
 *   - Texel-snapped PCF shadows + half-res wet-obsidian planar floor mirror + HDR dual-pass bloom
 *   - Unified Dark Sovereign Palette across all 6 acts:
 *       Emerald Green #315C43 · Forest Green #142C24 · Metallic Silver #A7B2B0 · Obsidian Black #101411
 */

export const COMMON = /* glsl */ `
precision highp float;
uniform vec3 uHorizon, uZenith, uGlow, uGlowDir, uEye;
uniform float uGlowSize, uFog, uTime, uRift, uBeat;

float hash1(float n){ return fract(sin(n * 91.3458) * 47453.5453); }
float hash2(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p){
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash2(i), hash2(i + vec2(1,0)), f.x), mix(hash2(i + vec2(0,1)), hash2(i + vec2(1,1)), f.x), f.y);
}
vec3 sky(vec3 d){
  float up = smoothstep(-.06, .62, d.y);
  vec3 c = mix(uHorizon, uZenith, up);
  float g = max(dot(d, uGlowDir), 0.);
  c += uGlow * (pow(g, uGlowSize) * .22 + pow(g, uGlowSize * 7.5) * (.68 + uBeat * .45));
  // Fractured emerald & metallic-silver storm rift cutting the obsidian sky
  float jag = sin(d.y * 20. + uTime * .48) * .022 + sin(d.y * 52. - uTime * .92) * .009;
  float mask = smoothstep(-.12, .35, -d.z) * smoothstep(.03, .26, d.y);
  float rift = exp(-abs(d.x - jag) * 90.) * mask;
  float riftHalo = exp(-abs(d.x - jag) * 11.) * .38 * mask;
  float pulse = 1. + uBeat * .55;
  c += (uGlow * 1.1 * rift + uHorizon * 2.1 * riftHalo) * uRift * pulse;
  return c;
}
float fogAmt(vec3 p){
  float d = distance(p, uEye) * uFog;
  float low = exp(-max(p.y, 0.) * .13);
  return 1. - exp(-pow(d, 1.55) * mix(.68, 1.32, low));
}
vec3 applyFog(vec3 c, vec3 p){
  vec3 v = normalize(p - uEye); v.y = max(v.y, 0.);
  return mix(c, sky(v), fogAmt(p));
}
`;

const SLAB_XF = /* glsl */ `
precision highp float;
precision highp sampler2D;
uniform sampler2D uLayout;
uniform int uA, uB;
uniform float uT, uStagger, uSpin, uPart, uFloat, uTimeV;
uniform vec3 uCenter, uAim;
in vec3 position; in vec3 axis;

float hashV(float n){ return fract(sin(n * 91.3458) * 47453.5453); }
vec4 qmul(vec4 a, vec4 b){ return vec4(a.w*b.xyz + b.w*a.xyz + cross(a.xyz, b.xyz), a.w*b.w - dot(a.xyz, b.xyz)); }
vec3 qrot(vec4 q, vec3 v){ return v + 2. * cross(q.xyz, cross(q.xyz, v) + q.w * v); }

struct Slab { vec3 p; vec4 q; vec3 h; float glow; };
Slab slab(){
  int i = gl_InstanceID;
  vec4 a0 = texelFetch(uLayout, ivec2(i, uA*3), 0), b0 = texelFetch(uLayout, ivec2(i, uB*3), 0);
  vec4 a1 = texelFetch(uLayout, ivec2(i, uA*3+1), 0), b1 = texelFetch(uLayout, ivec2(i, uB*3+1), 0);
  vec4 a2 = texelFetch(uLayout, ivec2(i, uA*3+2), 0), b2 = texelFetch(uLayout, ivec2(i, uB*3+2), 0);
  float r = hashV(float(i) + 4.1);
  float t = clamp(uT * (1. + uStagger) - b2.w * uStagger, 0., 1.);
  float e = t * t * t * (t * (t * 6. - 15.) + 10.);
  Slab s;
  vec3 mid = mix(a0.xyz, b0.xyz, e);
  float travel = distance(a0.xyz, b0.xyz);
  mid.y += sin(3.14159 * e) * min(travel * .15, 5.0) * (.4 + r);
  s.p = mid;
  if (dot(a1, b1) < 0.) b1 = -b1;
  s.q = normalize(mix(a1, b1, e));
  float turn = 6.28318 * e * uSpin * step(.45, r) * step(.05, travel);
  vec3 ax = normalize(vec3(hashV(float(i)+.3), hashV(float(i)+.7), hashV(float(i)+.9)) - .5);
  s.q = qmul(vec4(ax * sin(turn * .5), cos(turn * .5)), s.q);
  s.h = mix(a2.xyz, b2.xyz, e);
  s.glow = mix(a0.w, b0.w, smoothstep(.5, 1., e));
  vec3 off = s.p - uCenter;
  float along = dot(off, uAim);
  vec3 side = off - uAim * along;
  float gap = length(side) + .001;
  float clear = uPart * smoothstep(0., .15, t) * smoothstep(1., .8, t) * smoothstep(-6., -2., along) * smoothstep(18., 8., along);
  s.p += side / gap * (sqrt(gap * gap + clear * clear) - gap);
  s.p.y += sin(uTimeV * (.32 + r * .36) + r * 32.) * uFloat * (.35 + r);
  return s;
}
vec3 local(Slab s){
  float b = min(min(s.h.x, min(s.h.y, s.h.z)) * .42, .052);
  return position * (s.h - b * (1. - axis));
}
`;

export const SLAB_VERT = SLAB_XF + /* glsl */ `
uniform mat4 viewProj, uShadowMat;
uniform float uClip;
out vec3 vPos, vNormal, vLocal, vHalf, vShadow;
flat out int vId; flat out float vGlow; out float vClip;
void main(){
  Slab s = slab();
  vec3 l = local(s), n = position * axis;
  vPos = s.p + qrot(s.q, l);
  vNormal = qrot(s.q, n); vLocal = l; vHalf = s.h; vGlow = s.glow; vId = gl_InstanceID;
  vShadow = (uShadowMat * vec4(vPos + vNormal * .06, 1.)).xyz;
  vClip = uClip > 0. ? vPos.y : 1.;
  gl_Position = viewProj * vec4(vPos, 1.);
}`;

export const DEPTH_VERT = SLAB_XF + /* glsl */ `
uniform mat4 viewProj;
void main(){ Slab s = slab(); gl_Position = viewProj * vec4(s.p + qrot(s.q, local(s)), 1.); }`;
export const DEPTH_FRAG = /* glsl */ `precision mediump float; out vec4 o; void main(){ o = vec4(1.); }`;

export const SLAB_FRAG = COMMON + /* glsl */ `
precision highp sampler2DShadow;
uniform sampler2DShadow uShadow;
uniform float uShadowTexel, uShadowOn, uAmbient;
uniform vec3 uKey, uKeyDir, uSlab, uAccent, uAccent2;
in vec3 vPos, vNormal, vLocal, vHalf, vShadow;
flat in int vId; flat in float vGlow; in float vClip;
layout(location = 0) out vec4 o;

float shadowAt(vec3 s, vec2 seed){
  if (uShadowOn < .5 || s.x < .01 || s.x > .99 || s.y < .01 || s.y > .99 || s.z > 1.) return 1.;
  float a = hash2(seed) * 6.283, sum = 0.; vec2 e = vec2(cos(a), sin(a)) * uShadowTexel;
  s.z -= .0014;
  sum += texture(uShadow, vec3(s.xy + e * .7, s.z));
  sum += texture(uShadow, vec3(s.xy - e * .7, s.z));
  sum += texture(uShadow, vec3(s.xy + e.yx * vec2(-1.6,1.6), s.z));
  sum += texture(uShadow, vec3(s.xy + e.yx * vec2(1.6,-1.6), s.z));
  vec2 edge = smoothstep(vec2(0.), vec2(.08), s.xy) * smoothstep(vec2(0.), vec2(.08), 1. - s.xy);
  return mix(1., sum * .25, edge.x * edge.y);
}

void main(){
  if (vClip < 0.) discard;
  float r = hash1(float(vId) + 2.7);
  vec3 n = normalize(vNormal), v = normalize(uEye - vPos);
  float sh = shadowAt(vShadow, gl_FragCoord.xy);
  float nl = max(dot(n, uKeyDir), 0.);
  // Deep forest-green & obsidian iron plates with occasional emerald forged slabs
  vec3 base = mix(uSlab, uAccent2 * .52, step(.68, r) * .48) * (.58 + .42 * r);
  vec3 ambient = mix(uHorizon * .55, uZenith + uHorizon * .26, n.y * .5 + .5) * uAmbient;
  vec3 c = base * (uKey * nl * sh + ambient * 1.9);

  // Sharp brushed metallic-silver & emerald rim lighting (chiaroscuro edge glint)
  float fres = pow(1. - max(dot(n, v), 0.), 2.7);
  c += mix(uAccent2 * 1.15, uAccent, smoothstep(-.25, .42, n.x)) * fres * (.78 + .45 * sh);

  vec3 h = normalize(uKeyDir + v);
  float spec = pow(max(dot(n, h), 0.), 42.) * sh * 1.05;
  c += uAccent * spec * .55;

  // Inner chamfered bevel seams catching emerald/silver energy, pulsing gently to the score
  vec3 rel = abs(vLocal) / max(vHalf, vec3(.01));
  float bevel = max(max(rel.x * rel.y, rel.y * rel.z), rel.x * rel.z);
  float bPulse = 1. + uBeat * .48;
  c = mix(c, uAccent * 1.12, vGlow * smoothstep(.42, .95, r) * .28 * (1. - smoothstep(.85, .98, bevel)));
  c += mix(uAccent2 * 1.4, uAccent * .9, r) * vGlow * .52 * bPulse;
  c = mix(c, uZenith * .3, smoothstep(.88, .98, bevel) * .78);

  o = vec4(applyFog(c, vPos), 1.);
}`;

export const FLOOR_VERT = /* glsl */ `
precision highp float;
in vec3 position; uniform mat4 viewProj, uShadowMat; uniform vec3 uCenter;
out vec3 vPos, vShadow; out vec4 vClipPos;
void main(){ vPos = position + vec3(uCenter.x, 0., uCenter.z); vShadow = (uShadowMat * vec4(vPos, 1.)).xyz;
  vClipPos = viewProj * vec4(vPos, 1.); gl_Position = vClipPos; }`;

export const FLOOR_FRAG = COMMON + /* glsl */ `
in vec3 vPos, vShadow; in vec4 vClipPos;
uniform sampler2D uMirror; uniform float uMirrorOn, uAmbient;
uniform vec3 uKey, uKeyDir, uSlab, uAccent, uAccent2;
layout(location = 0) out vec4 o;
void main(){
  vec3 toEye = uEye - vPos; float dist = length(toEye); vec3 v = toEye / dist;
  float near = exp(-dist * .034);
  vec2 ripple = (vec2(noise(vPos.xz * 1.3 + uTime * .19), noise(vPos.zx * 1.3 - uTime * .15)) - .5) * .016;
  vec3 n = normalize(vec3(ripple.x, 1., ripple.y));
  vec3 rd = reflect(-v, n); rd.y = abs(rd.y);
  vec3 mirror = sky(rd);
  if (uMirrorOn > .5) {
    vec2 uv = vClipPos.xy / vClipPos.w * .5 + .5 + ripple * vec2(.8, 1.5) * (.25 + near);
    vec3 m = texture(uMirror, uv).rgb * .5;
    m += .25 * (texture(uMirror, uv + vec2(0., .005)).rgb + texture(uMirror, uv - vec2(0., .005)).rgb);
    mirror = m;
  }
  float fres = mix(.18, 1., pow(1. - max(v.y, 0.), 2.9));
  vec3 base = uSlab * .28;
  vec3 c = base * (uKey * max(uKeyDir.y, 0.) * .75 + uHorizon * uAmbient);
  c += mirror * fres * .92;
  // Subtle sovereign emerald-and-silver etched stone grid across the obsidian basin
  vec2 grid = abs(fract(vPos.xz * .22) - .5);
  float gl = 1. - smoothstep(.007, .028, min(grid.x, grid.y));
  c += mix(uAccent2, uAccent, step(.5, fract(vPos.x * .09)) * .65) * gl * (.2 + uBeat * .12) * near;
  o = vec4(applyFog(c, vPos), 1.);
}`;

export const SKY_VERT = /* glsl */ `
precision highp float; in vec3 position; uniform mat4 uInvViewProj; out vec3 vDir;
void main(){ vec4 a = uInvViewProj * vec4(position.xy, 1., 1.), b = uInvViewProj * vec4(position.xy, -1., 1.); vDir = a.xyz/a.w - b.xyz/b.w; gl_Position = vec4(position.xy, 1., 1.); }`;
export const SKY_FRAG = COMMON + /* glsl */ `
in vec3 vDir; layout(location = 0) out vec4 o;
void main(){
  vec3 d = normalize(vDir); d.y = max(d.y, 0.);
  float drift = noise(vec2(d.x * 3. + uTime * .016, d.z * 3. + d.y * 5.)) * .6 + noise(vec2(d.x * 9. - uTime * .022, d.z * 9. + d.y * 12.)) * .4;
  vec3 c = sky(d) * (.82 + .32 * drift);
  o = vec4(c, 1.);
}`;

export const FS_VERT = /* glsl */ `precision highp float; in vec3 position; out vec2 vUv; void main(){ vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }`;
export const DOWN_FRAG = /* glsl */ `
precision highp float; in vec2 vUv; uniform sampler2D uTex; uniform vec2 uTexel; uniform float uFirst; out vec4 o;
void main(){
  vec3 c = texture(uTex, vUv).rgb * .5;
  c += .125 * (texture(uTex, vUv + uTexel * vec2(1,1)).rgb + texture(uTex, vUv + uTexel * vec2(-1,1)).rgb + texture(uTex, vUv + uTexel * vec2(1,-1)).rgb + texture(uTex, vUv - uTexel).rgb);
  if (uFirst > .5) { float l = max(c.r, max(c.g, c.b)); c *= smoothstep(.72, 1.55, l); c = min(c, vec3(7.)); }
  o = vec4(c, 1.);
}`;
export const UP_FRAG = /* glsl */ `
precision highp float; in vec2 vUv; uniform sampler2D uTex; uniform vec2 uTexel; uniform float uGain; out vec4 o;
void main(){
  vec3 c = texture(uTex, vUv).rgb * 4.; vec2 t = uTexel;
  c += 2. * (texture(uTex, vUv + vec2(t.x,0)).rgb + texture(uTex, vUv - vec2(t.x,0)).rgb + texture(uTex, vUv + vec2(0,t.y)).rgb + texture(uTex, vUv - vec2(0,t.y)).rgb);
  c += texture(uTex, vUv + t).rgb + texture(uTex, vUv - t).rgb + texture(uTex, vUv + vec2(t.x,-t.y)).rgb + texture(uTex, vUv + vec2(-t.x,t.y)).rgb;
  o = vec4(c / 16. * uGain, 1.);
}`;
export const FINAL_FRAG = /* glsl */ `
precision highp float; in vec2 vUv;
uniform sampler2D uTex, uBloom;
uniform float uBloomOn, uExposure, uGrain, uSeed, uVignette, uBloomGain;
uniform vec2 uRes;
out vec4 o;
float h(vec2 p){ vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
void main(){
  vec3 c = texture(uTex, vUv).rgb;
  if (uBloomOn > .5) c += texture(uBloom, vUv).rgb * uBloomGain;
  c *= uExposure;
  c = c * (1. + c * .08) / (1. + c * .94);
  // Subtle dark obsidian shadow crush so blacks stay velvety #101411
  c = max(c - vec3(.004), vec3(0.));
  c = pow(c, vec3(1. / 2.2));
  vec2 p = vUv - .5;
  float vig = smoothstep(.24, .9, length(p * vec2(uRes.x / max(uRes.y, 1.) > 1. ? 1. : .78, 1.)));
  c *= 1. - uVignette * vig;
  float g = h(floor(vUv * uRes) + floor(uSeed * 24.) * 17.) - .5;
  c += g * uGrain * (1. - .5 * dot(c, vec3(.33)));
  o = vec4(c, 1.);
}`;
