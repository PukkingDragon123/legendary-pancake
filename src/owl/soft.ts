// [owl27] The owl's soft body: one vertex deformation shared by every layer of a furry part (the painted coat, its fluff
// shells and its ink hull), so the fat belly can wobble, breathe and dent under a finger and every layer moves together.
// The actor (src/owl/actor.ts) drives the uniforms each frame from its springs:
//   uJig      the belly's mass offset (part mm): it lags and sloshes as the owl hops, lands and turns
//   uBreathe  how far the belly front swells with a breath (mm)
//   uPokeA/B  up to four dents where the owl was touched: centre (part mm) and depth, push direction and radius; the
//             fluff round a dent is combed aside (the shells read the same uniforms)
//   uSBox     the part's extent: bottom and top (part mm, y) that the wobble's weight runs between
// Positions are in the part's toy-millimetre frame (the GLB joint's frame, where the part's vertices live).
import * as THREE from 'three';

export const POKES = 4;

export interface SoftUniforms {
  uJig: { value: THREE.Vector3 };
  uBreathe: { value: number };
  uSBox: { value: THREE.Vector4 };
  uPokeA: { value: THREE.Vector4[] };
  uPokeB: { value: THREE.Vector4[] };
}

export function softUniforms(y0: number, y1: number): SoftUniforms {
  return {
    uJig: { value: new THREE.Vector3() },
    uBreathe: { value: 0 },
    uSBox: { value: new THREE.Vector4(y0, y1, 0, 0) },
    uPokeA: { value: Array.from({ length: POKES }, () => new THREE.Vector4()) },
    uPokeB: { value: Array.from({ length: POKES }, () => new THREE.Vector4(0, 0, 0, 1)) },
  };
}

/** GLSL: the uniforms and `vec3 owlSoft(vec3 p, vec3 n)` (the deformed position) and `vec3 owlPokeComb(vec3 p, vec3 n)`
 * (how the fluff is pushed aside round the dents, in part mm). */
export const SOFT_PARS = /* glsl */ `
uniform vec3 uJig; uniform float uBreathe; uniform vec4 uSBox; uniform vec4 uPokeA[${POKES}]; uniform vec4 uPokeB[${POKES}];
float owlSoftW(vec3 p) {
  float k = clamp((p.y - uSBox.x) / max(1.0, uSBox.y - uSBox.x), 0.0, 1.0);
  return sin(k * 3.14159265);
}
vec3 owlSoft(vec3 p, vec3 n) {
  float w = owlSoftW(p);
  float front = smoothstep(-0.3, 0.9, n.z);
  vec3 q = p + uJig * w * (0.55 + 0.45 * front) + n * (uBreathe * w * w * front);
  for (int i = 0; i < ${POKES}; i++) {
    vec3 d = p - uPokeA[i].xyz;
    float r = max(0.05, uPokeB[i].w);
    q += uPokeB[i].xyz * (uPokeA[i].w * exp(-dot(d, d) / (r * r)));
  }
  return q;
}
vec3 owlPokeComb(vec3 p, vec3 n) {
  vec3 c = vec3(0.0);
  for (int i = 0; i < ${POKES}; i++) {
    vec3 d = p - uPokeA[i].xyz;
    float r = max(0.05, uPokeB[i].w) * 1.5;
    vec3 t = d - n * dot(d, n);
    float l = length(t);
    if (l > 1e-4) c += (t / l) * (abs(uPokeA[i].w) * 1.4 * exp(-dot(d, d) / (r * r)));
  }
  return c;
}
`;

/** Patch a built-in material's vertex shader (after its own onBeforeCompile) to deform with the soft body. */
export function softPatch(sh: { vertexShader: string; uniforms: Record<string, THREE.IUniform> }, u: SoftUniforms) {
  Object.assign(sh.uniforms, u);
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\n' + SOFT_PARS)
    .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = owlSoft(transformed, normalize(objectNormal));');
}
