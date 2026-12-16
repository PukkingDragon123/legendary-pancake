// [owl27] Huge soft owl eyes with real depth. Each eye is a lens-shaped dome set into the facial disc, drawn by one
// physical material whose colour is computed in the shader (nothing is painted on a canvas, so blinks cost nothing):
//   - a layered iris: a pale collarette round the pupil, radial fibres, a deeper outer ring and a dark limbal edge; it
//     sits a little behind the cornea, so it shifts with the view (parallax) and the upper lid's shadow falls across it;
//   - a big soft pupil (dilating in the dark and when delighted; a cat's slit for the Meowl);
//   - a wet cornea: a clear coat over the open eye (the scene's lights and sky gleam in it) and two soft catchlights;
//   - soft feathered eyelids: the upper lid comes down to blink and for sleepy, sad or cross looks (its slant follows
//     `tilt`), the lower lid rises for a smile (owls close their eyes from below when content), and the third eyelid
//     (the owl's milky nictitating membrane) wipes across now and then.
// The expression state is the same EyeState the old ink-dot eyes took (eyes.ts), so every caller keeps working.
import * as THREE from 'three';
import type { EyeState } from './eyes.ts';

export interface OwlEyeLook {
  /** iris colour (hex) */
  iris: string;
  /** feathers round the eye (the lid's colour) */
  lid: string;
  /** the lid's margin */
  rim: string;
  /** the iris glows (the celestial owl) */
  glow?: boolean;
  /** a cat's slit pupil (the Meowl) */
  slit?: boolean;
  /** a glossy bead with no iris to speak of (dough, coal) */
  bead?: boolean;
}

const VERT_HEAD = /* glsl */ `
varying vec3 vEyeP;
varying vec3 vEyeV;
`;
const VERT_BODY = /* glsl */ `
vEyeP = position;
{
  vec3 camL = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz;
  vEyeV = camL - position;
}
`;
const FRAG_HEAD = /* glsl */ `
varying vec3 vEyeP;
varying vec3 vEyeV;
uniform float uSide, uLid, uLow, uTilt, uPupilR, uNict, uTear, uSpark, uTime, uSlit, uBead, uGlow, uWide;
uniform vec2 uLook;
uniform vec3 uIrisA, uIrisB, uRing, uLidCol, uRimCol;
// smoothstep that also runs downhill (GLSL leaves edge0 >= edge1 undefined)
float ess(float a, float b, float x) { float t = clamp((x - a) / (b - a), 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
float eyeHash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
// value noise, periodic in x with period px (so the iris fibres wrap round without a seam)
float eyeNoise(vec2 p, float px) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = eyeHash(vec2(mod(i.x, px), i.y)), b = eyeHash(vec2(mod(i.x + 1.0, px), i.y));
  float c = eyeHash(vec2(mod(i.x, px), i.y + 1.0)), d = eyeHash(vec2(mod(i.x + 1.0, px), i.y + 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
`;
const FRAG_MAP = /* glsl */ `
float eyeOpen;
vec3 eyeGlow = vec3(0.0);
{
  vec3 P = normalize(vEyeP);
  vec3 V = normalize(vEyeV);
  vec2 q = P.xy;
  float xi = -q.x * uSide;            // + toward the inner corner (the bill)
  float aw = 0.012 + fwidth(q.y) * 1.2;
  // the lids: the upper one comes down (curving a touch as it closes, slanted by tilt), the lower one rises in a soft
  // arch for a smile
  float tl = clamp(abs(uTilt), 0.0, 1.0);
  // (closed, the lids meet a little below the middle in a soft, contented curve)
  float up = 1.04 + uWide * 0.1 - 1.32 * uLid + 0.24 * uLid * q.x * q.x - 0.5 * tl * (0.45 + 0.55 * xi * sign(uTilt)) * (1.0 - uLid);
  // (a smile: the lower lid rises in a high round arch, leaving a crescent of eye above it)
  float lo = -1.04 + 1.22 * uLow + 0.95 * uLow * (1.0 - q.x * q.x);
  lo = max(lo, -1.04 + 0.8 * ess(0.55, 1.0, uLid) + 0.06 * ess(0.55, 1.0, uLid) * (1.0 - q.x * q.x));
  float openU = ess(up + aw, up - aw, q.y);
  float openL = ess(lo - aw, lo + aw, q.y);
  // the round opening itself (the lids meet the disc's feathers just inside the dome's edge)
  float rr = length(q);
  float ring = ess(0.985, 0.94, rr);
  eyeOpen = openU * openL * ring;

  // ---- the eye: iris behind the cornea (parallax), the pupil, the lid's shadow
  vec2 ic = q - uLook * vec2(0.13, 0.1) + V.xy / max(0.3, V.z) * 0.075;
  float r = length(ic);
  float ang = atan(ic.y, ic.x) / 6.2831853 + 0.5;
  float IR = 0.9;
  float t = r / IR;
  float pr = uPupilR;
  // a cat's slit: the pupil narrows sideways (it rounds out in the dark)
  float pr2 = length(vec2(ic.x / mix(1.0, clamp((pr - 0.12) * 1.6, 0.16, 1.0), uSlit), ic.y));
  float fib = eyeNoise(vec2(ang * 72.0, r * 5.0), 72.0) * 0.6 + eyeNoise(vec2(ang * 180.0, r * 11.0), 180.0) * 0.4;
  float blot = eyeNoise(vec2(ang * 14.0, r * 3.0), 14.0);
  float k = ess(pr / IR, 1.0, t);
  vec3 iris = mix(uIrisA, uIrisB, ess(0.0, 0.9, k));
  iris *= 0.72 + 0.56 * fib;
  iris *= 0.88 + 0.24 * blot;
  // the collarette: a pale crinkled ring round the pupil
  float col = (1.0 - ess(0.0, 0.1, abs(t - pr / IR - 0.08))) * (0.6 + 0.4 * fib);
  iris = mix(iris, uIrisA * 1.35 + 0.04, col * 0.45);
  // the limbal ring: the iris darkens to its edge
  iris = mix(iris, uRing, ess(0.74, 0.97, t));
  vec3 eye = mix(iris, uRing * 0.6, ess(0.97, 1.04, t));
  // the pupil: deep, a breath of blue in its black, a soft edge
  float pe = ess(pr + 0.025, pr - 0.025, mix(r, pr2, uSlit));
  eye = mix(eye, vec3(0.010, 0.011, 0.016) + 0.02 * ess(pr, 0.0, r) * vec3(0.1, 0.12, 0.2), pe);
  // a bead (dough, coal): one dark glossy colour
  eye = mix(eye, uIrisB * (0.85 + 0.3 * fib), uBead);
  // depth: the upper lid's soft shadow across the top of the eye, and the socket darkening its rim
  float shade = mix(0.32, 1.0, ess(0.0, 0.34, up - q.y));
  shade *= mix(0.55, 1.0, ess(1.0, 0.78, rr));
  eye *= shade;
  // the third eyelid: a milky film wiping across from the inner corner
  float nm = ess(1.25 - 2.7 * uNict, 1.15 - 2.7 * uNict, xi * 0.8 - q.y * 0.35);
  // (a thin translucent sheen: the iris still shows through, so it never reads as a blank white eye)
  if (uNict > 0.001) eye = mix(eye, eye * 0.62 + vec3(0.15, 0.17, 0.21) * shade, nm * 0.6);

  // ---- the lids: rounded, feathered (fine streaks radiating from the eye like the disc's own feathers), lit on their
  // swell and shaded into their margin, a fine dark rim at the edge
  float dU = q.y - up, dL = lo - q.y;
  float la = atan(q.y, q.x) / 6.2831853 + 0.5;
  // (fine feathers lying along the lid, the way a lid's feathers lie, with a whisper of the disc's radiating ones)
  float dm = dU > 0.0 ? dU : dL;
  float fe = eyeNoise(vec2(q.x * 9.0 + 3.7, dm * 30.0), 64.0) * 0.6 + eyeNoise(vec2(la * 140.0, rr * 4.0), 140.0) * 0.4;
  vec3 lidc = uLidCol * (0.84 + 0.26 * fe);
  float sw = dU > 0.0 ? ess(0.0, 0.5, dU) : ess(0.0, 0.32, dL);   // 0 at the margin .. 1 up on the swell
  lidc *= mix(0.66, 1.06, sw) * (dU > 0.0 ? mix(1.0, 0.88, ess(0.2, 0.95, q.y)) : 1.0);
  // (the margin line thickens as a lid comes over, so a smile or a blink still reads at a glance on a pale face)
  float rw = 1.0 + 0.6 * max(uLid, uLow);
  float rim = max(ess(0.08 * rw, 0.02, abs(dU)) * step(-0.02, dU), ess(0.07 * rw, 0.015, abs(dL)) * step(-0.02, dL));
  lidc = mix(lidc, uRimCol, rim * 0.92);
  // the closed lids' seam: a soft dark crease where they meet
  lidc = mix(lidc, uRimCol * 0.8, ess(0.1, 0.0, abs(q.y - up)) * ess(0.8, 1.0, uLid) * 0.85);
  // the outer ring where the dome meets the disc: the disc's colour
  lidc = mix(lidc, uLidCol * 0.78, ess(0.93, 1.0, rr));

  diffuseColor.rgb = mix(lidc, eye, eyeOpen);

  // ---- catchlights on the cornea (they stay put while the iris moves), sparkling when delighted; a tear's wet line
  float c1 = ess(0.17, 0.1, length(q - vec2(-0.3, 0.38)));
  float c2 = ess(0.075, 0.035, length(q - vec2(0.27, -0.27)));
  float tw = 0.5 + 0.5 * sin(uTime * 7.0 + uSide * 2.0);
  float c3 = uSpark * ess(0.06, 0.02, length(q - vec2(0.36, 0.3))) * (0.5 + 0.5 * tw);
  float c4 = uSpark * ess(0.045, 0.012, length(q - vec2(-0.12, -0.42))) * (1.0 - 0.5 * tw);
  float cl = (c1 * 0.95 + c2 * 0.7 + c3 + c4) * eyeOpen * (1.0 - nm * 0.6);
  float tear = uTear * ess(0.07, 0.0, abs(q.y - lo - 0.05)) * eyeOpen;
  eyeGlow = vec3(1.0, 0.985, 0.96) * (cl * 1.6 + tear * 0.8);
  eyeGlow += iris * uGlow * eyeOpen * (1.0 - pe) * 0.9;
}
`;

let sharedGeo: THREE.BufferGeometry | null = null;
/** The dome: the front of a unit sphere facing +z (the face's normal), out to 84 degrees. */
export function eyeGeometry(): THREE.BufferGeometry {
  if (sharedGeo) return sharedGeo;
  const g = new THREE.SphereGeometry(1, 40, 18, 0, Math.PI * 2, 0, 1.47);
  g.rotateX(Math.PI / 2);
  sharedGeo = g;
  return g;
}

const lin = (hex: string) => new THREE.Color(hex);
const lum = (c: THREE.Color) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;

/** One owl eye. `draw` takes the same EyeState the ink-dot eyes did. */
export class OwlEye {
  readonly mesh: THREE.Mesh;
  readonly material: THREE.MeshPhysicalMaterial;
  readonly u = {
    uSide: { value: 1 }, uLid: { value: 0 }, uLow: { value: 0 }, uTilt: { value: 0 }, uPupilR: { value: 0.42 }, uNict: { value: 0 },
    uTear: { value: 0 }, uSpark: { value: 0 }, uTime: { value: 0 }, uSlit: { value: 0 }, uBead: { value: 0 }, uGlow: { value: 0 }, uWide: { value: 0 },
    uLook: { value: new THREE.Vector2() },
    uIrisA: { value: new THREE.Color() }, uIrisB: { value: new THREE.Color() }, uRing: { value: new THREE.Color() },
    uLidCol: { value: new THREE.Color() }, uRimCol: { value: new THREE.Color() },
  };
  /** the dome's radius and depth (world units); `draw` flattens it a touch as the lids close */
  radius = 0.1;
  depth = 0.56;
  /** a host's own scale (legacy: callers set it on the old ink-dot eyes) */
  scale = 1;
  /** (legacy) the old eyes' canvas texture: a 1 px stand-in so code that disposes it keeps working */
  readonly tex: THREE.Texture = new THREE.Texture();

  /** side: -1 for the eye at -x, +1 for the eye at +x */
  constructor(readonly side: number, look: OwlEyeLook) {
    this.u.uSide.value = side;
    this.setLook(look);
    const m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.4, metalness: 0, specularIntensity: 0.35, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 0.8, emissive: 0xffffff, emissiveIntensity: 1 });
    m.name = 'owl-eye';
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.u);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + VERT_HEAD).replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT_BODY);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\n' + FRAG_HEAD)
        .replace('#include <map_fragment>', FRAG_MAP)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.86, 0.34, eyeOpen);')
        .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = eyeGlow;')
        .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat *= eyeOpen * smoothstep(0.08, 0.55, dot(normal, normalize(vViewPosition)));\n#endif');
    };
    m.customProgramCacheKey = () => 'owl-eye-27';
    this.material = m;
    this.mesh = new THREE.Mesh(eyeGeometry(), m);
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
  }

  setLook(look: OwlEyeLook) {
    const u = this.u, c = lin(look.iris);
    const dark = lum(c) < 0.12;
    // light irises glow paler round the pupil and deepen outwards; dark ones show warm brown fibres
    if (dark) { u.uIrisA.value.setRGB(0.2, 0.11, 0.06).lerp(c, 0.25); u.uIrisB.value.copy(c).multiplyScalar(0.7); }
    else { u.uIrisA.value.copy(c).lerp(new THREE.Color(1, 0.93, 0.6), 0.16); u.uIrisB.value.copy(c).multiplyScalar(0.78); }
    u.uRing.value.copy(c).multiplyScalar(dark ? 0.35 : 0.22);
    u.uLidCol.value.set(look.lid);
    u.uRimCol.value.set(look.rim).multiplyScalar(0.85);
    u.uGlow.value = look.glow ? 1 : 0;
    u.uSlit.value = look.slit ? 1 : 0;
    u.uBead.value = look.bead ? 1 : 0;
  }

  /** The eye's expression (the same state the ink-dot eyes took). */
  draw(s: EyeState): boolean {
    const u = this.u;
    const mode = s.mode;
    let lid = s.lid, low = s.low, pupil = s.pupil, spark = 0, wide = 0;
    if (mode === 'closed') lid = 1;
    else if (mode === 'happy' || mode === 'heart') { low = Math.max(low, 0.66); lid = Math.max(lid, 0.14); }
    else if (mode === 'half') lid = Math.max(lid, 0.48);
    else if (mode === 'squint') { lid = Math.max(lid, 0.42); low = Math.max(low, 0.42); }
    else if (mode === 'wide' || mode === 'shock') { lid = Math.min(lid, 0); wide = 1; if (mode === 'shock') pupil = 2.5; }
    if (mode === 'sparkle' || mode === 'sparkly' || mode === 'star' || mode === 'heart') { spark = 1; pupil = Math.max(pupil, 6.4); }
    const nict = s.nict ?? 0;
    lid = Math.min(1, Math.max(lid, nict * 0.12));
    u.uLid.value = lid;
    u.uLow.value = Math.min(0.9, low);
    u.uTilt.value = s.tilt;
    u.uPupilR.value = 0.2 + (Math.min(8, Math.max(2.5, pupil)) - 2.5) * 0.072;
    u.uNict.value = nict;
    u.uTear.value = s.tear || mode === 'teary' ? 1 : 0;
    u.uSpark.value = spark;
    u.uWide.value = wide;
    u.uTime.value = s.t ?? 0;
    u.uLook.value.set(s.lx, s.ly);
    // the dome settles a touch as the lids close over it
    const R = this.radius * this.scale;
    this.mesh.scale.set(R, R, R * this.depth * (1 - 0.1 * Math.max(lid, low * 0.6)));
    return true;
  }

  dispose() { this.material.dispose(); this.tex.dispose(); }
}
