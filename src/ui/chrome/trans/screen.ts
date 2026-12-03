// Full-screen passes over the stills of the screen (grab.ts): the GLSL every screen set shares (sampling the old and
// the new screen sharp or blurred, noise from a tiling texture, easing) and the material factory. A pass writes linear
// colour `col` and coverage `a`; the stills are sRGB textures, so a still drawn at full coverage with no change looks
// exactly like the screen it was taken from.
import * as THREE from 'three';
import type { Kit } from './kit.ts';

let noiseTex: THREE.DataTexture | null = null;
/** a 256 px tiling noise: r, g value-noise fbm (two seeds), b fine grain, a soft cells (distance to the nearest point) */
export function noise(): THREE.DataTexture {
  if (noiseTex) return noiseTex;
  const N = 256, d = new Uint8Array(N * N * 4);
  const lat = (seed: number, P: number) => { const a = new Float32Array(P * P); let s = seed * 9301 + 49297; for (let i = 0; i < a.length; i++) { s = (s * 9301 + 49297) % 233280; a[i] = s / 233280; } return a; };
  const fbm = (seed: number, base: number, oct: number) => {
    const out = new Float32Array(N * N); let amp = 0.5, tot = 0;
    for (let o = 0; o < oct; o++) {
      const P = base << o, L = lat(seed + o * 17, P), k = P / N;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const fx = x * k, fy = y * k, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
        const sx = tx * tx * (3 - 2 * tx), sy = ty * ty * (3 - 2 * ty);
        const x0 = ix % P, x1 = (ix + 1) % P, y0 = iy % P, y1 = (iy + 1) % P;
        const v = (L[y0 * P + x0] * (1 - sx) + L[y0 * P + x1] * sx) * (1 - sy) + (L[y1 * P + x0] * (1 - sx) + L[y1 * P + x1] * sx) * sy;
        out[y * N + x] += v * amp;
      }
      tot += amp; amp *= 0.5;
    }
    for (let i = 0; i < out.length; i++) out[i] /= tot;
    return out;
  };
  const a = fbm(3, 4, 5), b = fbm(11, 4, 5), c = fbm(29, 64, 2);
  // soft cells: 64 points on a tiling 8 x 8 grid
  const pts: number[] = []; let s = 77;
  for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { s = (s * 9301 + 49297) % 233280; const u = s / 233280; s = (s * 9301 + 49297) % 233280; pts.push((i + 0.15 + u * 0.7) * 32, (j + 0.15 + (s / 233280) * 0.7) * 32); }
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    let m = 1e9;
    const ci = Math.floor(x / 32), cj = Math.floor(y / 32);
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const ii = (ci + di + 8) % 8, jj = (cj + dj + 8) % 8, px = pts[(jj * 8 + ii) * 2] + (ci + di - ii) * 32, py = pts[(jj * 8 + ii) * 2 + 1] + (cj + dj - jj) * 32;
      const dd = (px - x) * (px - x) + (py - y) * (py - y); if (dd < m) m = dd;
    }
    const i = y * N + x, o = i * 4;
    const st = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)));
    d[o] = st((a[i] - 0.5) * 1.6 + 0.5); d[o + 1] = st((b[i] - 0.5) * 1.6 + 0.5); d[o + 2] = st(c[i]); d[o + 3] = st(Math.sqrt(m) / 26);
  }
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.needsUpdate = true;
  noiseTex = t;
  return t;
}

/** the GLSL every screen pass shares */
export const SCREEN_LIB = /* glsl */ `
uniform sampler2D tOld; uniform sampler2D tNew; uniform sampler2D tNoise;
uniform float uHasOld; uniform float uHasNew; uniform vec2 uRes;
uniform float uT; uniform float uTime; uniform float uAspect; uniform float uRev; uniform vec2 uC;
#define TAU 6.2831853
#define PI 3.14159265
float sat(float x){ return clamp(x, 0.0, 1.0); }
float ease(float x){ x = sat(x); return x < 0.5 ? 4.0 * x * x * x : 1.0 - pow(-2.0 * x + 2.0, 3.0) * 0.5; }
float easeOut(float x){ x = sat(x); return 1.0 - pow(1.0 - x, 3.0); }
float easeIn(float x){ x = sat(x); return x * x * x; }
float lum(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec3 S2L(vec3 c){ return pow(c, vec3(2.2)); }
const vec3 DUSK = vec3(0.012, 0.014, 0.026);
// the stills: lod is a mip bias (0 sharp, each +1 twice as soft)
vec3 oldAt(vec2 uv, float lod){ return uHasOld > 0.5 ? texture2D(tOld, uv, lod).rgb : (uHasNew > 0.5 ? texture2D(tNew, uv, lod).rgb : DUSK); }
vec3 newAt(vec2 uv, float lod){ return uHasNew > 0.5 ? texture2D(tNew, uv, lod).rgb : (uHasOld > 0.5 ? texture2D(tOld, uv, lod).rgb : DUSK); }
// soft blur: five taps round the point at the mip level (smooth where a plain mip is blocky)
vec3 blurOld(vec2 uv, float lod){
  vec2 o = exp2(lod) * 0.9 / uRes;
  return (oldAt(uv, lod) * 2.0 + oldAt(uv + vec2(o.x, o.y * 0.4), lod) + oldAt(uv + vec2(-o.x * 0.4, o.y), lod) + oldAt(uv - vec2(o.x, o.y * 0.4), lod) + oldAt(uv - vec2(-o.x * 0.4, o.y), lod)) / 6.0;
}
vec3 blurNew(vec2 uv, float lod){
  vec2 o = exp2(lod) * 0.9 / uRes;
  return (newAt(uv, lod) * 2.0 + newAt(uv + vec2(o.x, o.y * 0.4), lod) + newAt(uv + vec2(-o.x * 0.4, o.y), lod) + newAt(uv - vec2(o.x, o.y * 0.4), lod) + newAt(uv - vec2(-o.x * 0.4, o.y), lod)) / 6.0;
}
// the screen between the two: k 0 the old, 1 the new; only the still(s) in use are sampled
vec3 stillAt(vec2 uv, float lod, float k){ return k <= 0.0 ? oldAt(uv, lod) : (k >= 1.0 ? newAt(uv, lod) : mix(oldAt(uv, lod), newAt(uv, lod), k)); }
vec3 stillBlur(vec2 uv, float lod, float k){ return k <= 0.0 ? blurOld(uv, lod) : (k >= 1.0 ? blurNew(uv, lod) : mix(blurOld(uv, lod), blurNew(uv, lod), k)); }
// the noise texture: fbm (two seeds), grain, cells; p in tiles (1 = one 256 px tile)
vec4 nz(vec2 p){ return texture2D(tNoise, p); }
float fbmA(vec2 p){ return texture2D(tNoise, p).r; }
float fbmB(vec2 p){ return texture2D(tNoise, p).g; }
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
vec2 h22(vec2 p){ float a = h21(p); return vec2(a, h21(p + a * 17.3)); }
/** lay a soft black shadow s under a cover (c, a) */
void shadeIn(inout vec3 c, inout float a, float s){ s *= 1.0 - a; float A = a + s; c *= a / max(A, 1e-4); a = A; }
`;

/**
 * A full-screen pass: `body` sets `vec3 col` (linear) and `float a` (coverage) from `uv` (screen 0..1, y up), `p`
 * (centred, aspect-corrected: x in +-aspect/2, y in +-0.5), `c` (the run's centre in p) and T (0..2).
 */
export function screenPass(k: Kit, body: string, o: { uniforms?: Record<string, THREE.IUniform>; head?: string; order?: number; additive?: boolean } = {}): THREE.Mesh & { material: THREE.ShaderMaterial } {
  const sh = k.shots;
  const mat = new THREE.ShaderMaterial({
    vertexShader: /* glsl */ `void main(){ gl_Position = vec4(position.xy, 1.0, 1.0); }`,
    fragmentShader: `${SCREEN_LIB}
${o.head ?? ''}
void main(){
  vec2 uv = gl_FragCoord.xy / uRes;
  vec2 p = vec2((uv.x - 0.5) * uAspect, uv.y - 0.5);
  vec2 c = vec2((uC.x - 0.5) * uAspect, uC.y - 0.5);
  float T = uT; vec3 col = vec3(0.0); float a = 0.0;
  ${body}
  gl_FragColor = vec4(max(col, 0.0), clamp(a, 0.0, 1.0));
  #include <colorspace_fragment>
}`,
    uniforms: {
      tOld: sh.tOld, tNew: sh.tNew, tNoise: sh.tNoise, uHasOld: sh.uHasOld, uHasNew: sh.uHasNew, uRes: sh.uRes,
      uT: { value: 0 }, uTime: { value: 0 }, uAspect: { value: 1 }, uRev: { value: 0 }, uC: { value: new THREE.Vector2(0.5, 0.5) },
      ...(o.uniforms ?? {}),
    },
    transparent: true, depthWrite: false, depthTest: true, toneMapped: false,
  });
  if (o.additive) { mat.blending = THREE.AdditiveBlending; }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat) as THREE.Mesh & { material: THREE.ShaderMaterial };
  m.frustumCulled = false;
  m.renderOrder = o.order ?? -100;
  return m;
}
/** set a pass's common uniforms */
export function passPose(m: { material: THREE.ShaderMaterial }, k: Kit, T: number, time: number) {
  const u = m.material.uniforms;
  u.uT.value = T; u.uTime.value = time; u.uAspect.value = k.cam.aspect; u.uRev.value = k.run.rev ? 1 : 0;
  (u.uC.value as THREE.Vector2).set(k.run.cx, 1 - k.run.cy);
}
/** a set that is one full-screen pass (plus whatever `extra` adds to its scene) */
export function passSet(k: Kit, body: string, o: Parameters<typeof screenPass>[2] & { game?: (T: number, f: import('./kit.ts').GameAsk) => void; px?: number; extra?: (scene: THREE.Scene) => (T: number, time: number) => void } = {}) {
  const scene = new THREE.Scene();
  const m = screenPass(k, body, o);
  scene.add(m);
  const more = o.extra?.(scene);
  return { scene, mat: m.material, game: o.game, px: o.px, pose(T: number, time: number) { passPose(m, k, T, time); more?.(T, time); } };
}
