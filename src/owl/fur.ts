// Soft downy plumage: shell fur over the painted owl. Each furry part (body, head, feathered legs) gets one instanced
// mesh of its own geometry drawn SHELLS times, each copy pushed a little further out along the normal and combed down
// the feather flow (and swayed by breath and a breeze). In every shell a strand field (a tiny random texture, crisp
// texels) keeps only the strands that reach that far, thinning toward the tips; the strands take the atlas colour,
// darker at their roots and paler at the tips, and the fur-length mask the owl builder bakes into the roughness map's
// red channel (art/blender/owls/plume.py fur_len) decides where fluff grows: full on the body, finer on the facial
// disc, none on the bill, the talons, the scaled toes or round the eyes (the ink dots stay clear).
// One extra draw call per part; shells cast no shadows.
import * as THREE from 'three';
import { inkHull, inkMaterial } from '../gfx/ink.ts'; // [outline9]
import { SOFT_PARS, softPatch, type SoftUniforms } from './soft.ts';

/** The most shells a part can draw (its instanced mesh is allocated for this many). */
export const SHELLS = 8;

/** The shell count before the scene says otherwise (Scene.setTier -> setFurQuality keeps it in step with look4's cost
 * tier, auto-downgrades included): look4's deviceTier rule, phones and small machines medium (5), the rest high (8). */
function deviceShells(): number {
  try {
    const nav = navigator as Navigator & { deviceMemory?: number };
    const touch = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
    const small = typeof screen !== 'undefined' && Math.min(screen.width, screen.height) < 820;
    const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(nav.userAgent || '') || (touch && small);
    return mobile || (nav.hardwareConcurrency ?? 8) <= 4 || (nav.deviceMemory ?? 8) <= 4 ? 5 : 8;
  } catch { return 5; }
}
let shellCount = deviceShells();
const live = new Set<THREE.InstancedMesh>();
const shellUniform = { value: shellCount };
/** Set the fur's shell count (1..SHELLS) for every owl now and later, e.g. from the scene's quality tier
 * ('high' 8, 'medium' 5, 'low' 3). Fewer shells keep the same fluff length, only coarser. */
export function setFurShells(n: number) {
  shellCount = Math.max(1, Math.min(SHELLS, Math.round(n)));
  shellUniform.value = shellCount;
  for (const im of live) im.count = shellCount;
}
export const furShellCount = () => shellCount;
/** Forget the shells under an owl that is being thrown away (the live set only tracks owls on screen). */
export function dropFur(root: THREE.Object3D) {
  root.traverse((o) => { if ((o as THREE.InstancedMesh).isInstancedMesh) live.delete(o as THREE.InstancedMesh); });
}
export function setFurQuality(tier: 'low' | 'medium' | 'high') { setFurShells(tier === 'high' ? 8 : tier === 'medium' ? 5 : 3); }

export interface FurUniforms {
  uLen: { value: number };
  uScale: { value: number };
  uWind: { value: THREE.Vector3 };
  uComb: { value: THREE.Vector3 };
  uStrands: { value: THREE.Texture };
  uMask: { value: THREE.Texture | null };
}

let strandTex: THREE.DataTexture | null = null;
/** The strand field: each texel one strand's height (0..1), a little clumped so tips gather like real down. */
function strands(): THREE.DataTexture {
  if (strandTex) return strandTex;
  const n = 64, d = new Uint8Array(n * n * 4);
  let s = 0x2f6b1d;
  const rnd = () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; };
  const raw = new Float32Array(n * n);
  for (let i = 0; i < n * n; i++) raw[i] = rnd();
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    // clumps: a strand leans toward its neighbourhood's average (soft tufts), most strands long, a few short
    let acc = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) acc += raw[((y + dy + n) % n) * n + ((x + dx + n) % n)];
    const v = Math.min(1, Math.max(0, 0.55 * raw[y * n + x] + 0.45 * (acc / 9) * 1.15));
    const i = (y * n + x) * 4;
    d[i] = d[i + 1] = d[i + 2] = Math.round(v * 255); d[i + 3] = 255;
  }
  strandTex = new THREE.DataTexture(d, n, n, THREE.RGBAFormat);
  strandTex.wrapS = strandTex.wrapT = THREE.RepeatWrapping;
  strandTex.magFilter = THREE.NearestFilter;
  strandTex.minFilter = THREE.NearestFilter;
  strandTex.generateMipmaps = false;
  strandTex.needsUpdate = true;
  return strandTex;
}

// [owl27] Real-looking down: every strand is a round fibre (not a square texel), tapering to a fine tip, a little longer
// or shorter than its neighbours, and leaning with its clump as it rises, so the fluff gathers into soft tufts. The
// roots sit in the shade of the down round them, the tips catch the light, and the fluff's edge glows: a rim of the sky's
// light through the down and a whisper of warmth, like light scattering in real feathers.
const FUR_FRAG_HEAD = /* glsl */ `
float furHash(vec2 p) { p = fract(p * vec2(234.34, 435.345)); p += dot(p, p + 34.23); return fract(p.x * p.y); }
vec2 furHash2(vec2 p) { return vec2(furHash(p), furHash(p + 19.19)); }
`;
const FUR_FRAG_STRANDS = /* glsl */ `
float furLen = texture2D(uMask, vMapUv).r;
if (furLen < 0.02 || vShell > furLen) discard;   // (bare skin and past the longest strand here: no work)
vec2 sp = vMapUv * vec2(uScale * 1.18, uScale * 0.74) * 64.0;
// the nearest strand among the four cells round this point (so a strand can wander anywhere in its cell: no grid)
vec2 base = floor(sp - 0.5);
float best = 1e9, sh = 0.0, rise = 0.0;
vec2 bcell = vec2(0.0);
for (int j = 0; j < 2; j++) for (int i = 0; i < 2; i++) {
  vec2 cell = base + vec2(float(i), float(j));
  float h = furHash(cell);
  float reach = 0.45 + 0.55 * h;                    // most strands long, a few short
  float ri = vShell / max(0.02, furLen * reach);   // 0 at the root .. 1 at this strand's tip
  if (ri > 1.0) continue;
  vec2 clump = floor(cell / 3.0);
  vec2 cc = (clump + 0.2 + 0.6 * furHash2(clump)) * 3.0;
  vec2 lean = clamp((cc - (cell + 0.5)) * 0.25, -0.35, 0.35) * vShell;
  vec2 c = cell + 0.5 + (furHash2(cell + 7.3) - 0.5) * 0.85 + lean;
  float rad = mix(0.66, 0.1, ri) * (0.8 + 0.4 * furHash(cell + 1.7));
  float d = length(sp - c) / rad;
  if (d < best) { best = d; sh = h; bcell = cell; rise = ri; }
}
if (best > 1.0) discard;
// roots in the shade of the down round them, tips catching the light; each strand its own shade; a round fibre
diffuseColor.rgb *= mix(0.6, 1.1, vShell) * (0.92 + 0.16 * sh) * (0.95 + 0.1 * furHash(bcell + 3.1));
diffuseColor.rgb *= mix(1.0, 0.84, smoothstep(0.25, 1.0, best));
`;
const FUR_FRAG_LIGHT = /* glsl */ `
{
  float rimK = pow(1.0 - saturate(dot(geometryNormal, geometryViewDir)), 2.2) * (0.3 + 0.7 * vShell);
  reflectedLight.indirectDiffuse += reflectedLight.indirectDiffuse * rimK * 1.7;
  reflectedLight.directDiffuse *= mix(vec3(1.0), vec3(1.07, 1.0, 0.9), vShell);
  reflectedLight.directDiffuse += reflectedLight.directDiffuse * rimK * vec3(0.5, 0.36, 0.22);
}
`;

/** The shell material for a painted part (its atlas and its fur mask), sharing `u` (the owl's fur uniforms). */
export function furMaterial(src: THREE.MeshStandardMaterial, u: FurUniforms, soft?: SoftUniforms | null): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map: src.map, roughness: 0.95, metalness: 0, side: THREE.FrontSide, emissive: 0xffffff, emissiveMap: src.map, emissiveIntensity: 0.07 });
  m.name = 'fur';
  m.defines = { ...src.defines }; // [light7] the coat's cel knobs (rim) carry over to its fluff
  if (soft) m.defines.OWL_SOFT = '';
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u, { uShells: shellUniform }, soft ?? {});
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nuniform float uLen; uniform float uShells; uniform vec3 uWind; uniform vec3 uComb; varying float vShell;\n#ifdef OWL_SOFT\n' + SOFT_PARS + '\n#endif')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        float shf = (float(gl_InstanceID) + 1.0) / uShells;
        vec3 fn = normalize(objectNormal);
        vec3 comb = uComb - fn * dot(uComb, fn);
        #ifdef OWL_SOFT
        // [owl27] the soft body (src/owl/soft.ts): the shells ride the coat's wobble, and part where a finger presses
        comb += owlPokeComb(transformed, fn) * 0.5;
        transformed = owlSoft(transformed, fn);
        #endif
        transformed += fn * (shf * uLen) + comb * (shf * shf * uLen) + uWind * (shf * shf);
        vShell = shf;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uScale; uniform sampler2D uMask; varying float vShell;\n' + FUR_FRAG_HEAD)
      .replace('#include <map_fragment>', '#include <map_fragment>\n' + FUR_FRAG_STRANDS)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\n' + FUR_FRAG_LIGHT);
  };
  m.customProgramCacheKey = () => 'owl-fur-27';
  return m;
}

/** [look12] The coat's material for its furry parts only (the wings, bill and feet share the original and keep their
 * screen-space ink): the same material that draws no ink (one twin per coat, shared by every owl wearing it). */
const twins = new WeakMap<THREE.Material, THREE.MeshStandardMaterial>();
function inklessTwin(src: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  let m = twins.get(src);
  if (!m) {
    m = src.clone();
    m.defines = { ...src.defines };
    m.onBeforeCompile = src.onBeforeCompile;
    m.customProgramCacheKey = src.customProgramCacheKey;
    twins.set(src, inkMaterial(m, 'none'));
  }
  return m;
}

/** [owl27] One owl's own coat material for a soft part (the soft body's uniforms are per owl; the program is shared):
 * the coat as it is, deforming with the soft body; `ink` false for a furry part (its hull outlines it). */
export function softTwin(src: THREE.MeshStandardMaterial, soft: SoftUniforms, ink: boolean): THREE.MeshStandardMaterial {
  const m = src.clone();
  m.defines = { ...src.defines };
  const prev = src.onBeforeCompile, prevKey = src.customProgramCacheKey;
  m.onBeforeCompile = (sh, r) => { prev.call(m, sh, r); softPatch(sh, soft); };
  m.customProgramCacheKey = () => prevKey.call(src) + '|soft27';
  return ink ? m : inkMaterial(m, 'none');
}

/** Shells for one painted mesh (null when the part has no fur mask to read). `soft`: the part's soft body (body, head). */
export function furShells(mesh: THREE.Mesh, u: FurUniforms, soft: SoftUniforms | null = null): THREE.InstancedMesh | null {
  const src = mesh.material as THREE.MeshStandardMaterial;
  if (!src?.map || !src.roughnessMap || !mesh.geometry.attributes.normal) return null;
  if (!u.uMask.value) u.uMask.value = src.roughnessMap;
  mesh.material = soft ? softTwin(src, soft, false) : inklessTwin(src); // [look12] the hull alone outlines a furry part: no second contour along its bare edge inside the fluff
  const im = new THREE.InstancedMesh(mesh.geometry, inkMaterial(furMaterial(src, u, soft), 'none'), SHELLS); // [outline9] fluff draws no ink
  for (let i = 0; i < SHELLS; i++) im.setMatrixAt(i, new THREE.Matrix4());
  im.instanceMatrix.needsUpdate = true;
  im.name = mesh.name + ':fur';
  im.castShadow = false;
  im.receiveShadow = true;
  im.frustumCulled = false;
  im.count = shellCount;
  live.add(im);
  im.position.copy(mesh.position); im.quaternion.copy(mesh.quaternion); im.scale.copy(mesh.scale);
  const hull = inkHull(mesh, u); // [outline9] the part's outline: an ink hull at the fluff's edge
  if (soft) {
    // [owl27] the hull follows the soft body too, so the outline never parts from a wobbling belly
    const hm = hull.material as THREE.ShaderMaterial;
    Object.assign(hm.uniforms, soft);
    hm.vertexShader = SOFT_PARS + hm.vertexShader.replace('vec3 p = position + n * (len * 0.9)', 'vec3 p = owlSoft(position, n) + n * (len * 0.9)');
  }
  im.add(hull);
  return im;
}

export function furUniforms(len: number, scale: number): FurUniforms {
  return {
    uLen: { value: len }, uScale: { value: scale }, uWind: { value: new THREE.Vector3() }, uComb: { value: new THREE.Vector3(0, -0.55, -0.12) },
    uStrands: { value: strands() }, uMask: { value: null },
  };
}
