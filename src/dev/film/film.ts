// [film21] "ฝันดี" · the 2:30 pitch film (dev-film21.html). A premium product film around the app itself: the real
// screens of the game (captured on a paused clock by scripts/story/film/stills.cjs) inside a generic graphite phone
// floating in a dark, softly lit space, between a few graded 3D plates of the game's world. Every frame is drawn on
// demand: window.seek(t) renders time t (0..150 s) and resolves once its pictures are loaded, so the render script can
// screenshot it. window.__sfx lists the sound cues for the soundtrack.
//   picture   1920 x 872 (about 2.2:1) between black bars, three.js: plates (full-frame stills with a slow camera,
//             grade, light) and phone shots (a 3D phone, its screen showing the UI, on a navy stage with soft motes)
//   cuts      a crafted transition at nearly every cut, never the same twice in a row: dissolve, light leak, rack
//             focus, zoom-through, soft wipe along a gold rule, parallax glide, split
//   type      Itim (Thai) and Fuzzy Bubbles (Latin), ivory and soft gold, one phrase at a time, revealed by a fade and
//             a soft mask; thin gold callout lines from the screen to a short label
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import itimUrl from '../../assets/fonts/itim-thai-400.woff2?url';
import fuzzyUrl from '../../assets/fonts/fuzzy-bubbles-700.woff2?url';
import fuzzy4Url from '../../assets/fonts/fuzzy-bubbles-400.woff2?url';
import { SHOTS, TEXTS, SFX, type Shot, type Tx } from './timeline.ts';

import { W, H, PH, BAR, cl, sm, eio, eo } from './util.ts';
const MEDIA = '/_story/';

// ------------------------------------------------------------------ page
document.body.style.cssText = 'margin:0;background:#000;overflow:hidden;width:1920px;height:1080px;position:relative';
const css = document.createElement('style');
css.textContent = `
@font-face { font-family: 'F Thai'; src: url(${itimUrl}) format('woff2'); unicode-range: U+0E01-0E5B, U+200C-200D, U+25CC; }
@font-face { font-family: 'F Thai'; src: url(${fuzzyUrl}) format('woff2'); unicode-range: U+0000-0DFF, U+0E80-FFFF; }
@font-face { font-family: 'F Latin'; src: url(${fuzzyUrl}) format('woff2'); font-weight: 700; }
@font-face { font-family: 'F Latin'; src: url(${fuzzy4Url}) format('woff2'); font-weight: 400; }
@font-face { font-family: 'F ThaiOnly'; src: url(${itimUrl}) format('woff2'); }
`;
document.head.appendChild(css);
const glCanvas = document.createElement('canvas');
glCanvas.width = W; glCanvas.height = PH;
glCanvas.style.cssText = `position:absolute;left:0;top:${BAR}px;width:${W}px;height:${PH}px`;
const ov = document.createElement('canvas');
ov.width = W; ov.height = H;
ov.style.cssText = 'position:absolute;left:0;top:0;width:1920px;height:1080px';
document.body.append(glCanvas, ov);
const g = ov.getContext('2d')!;

const renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.setSize(W, PH, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;

// ------------------------------------------------------------------ easing
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;

// ------------------------------------------------------------------ images
const imgs = new Map<string, Promise<HTMLImageElement>>();
const texs = new Map<string, THREE.Texture>();
function loadImg(src: string): Promise<HTMLImageElement> {
  let p = imgs.get(src);
  if (!p) {
    p = new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('img ' + src)); im.src = MEDIA + src; });
    imgs.set(src, p);
  }
  return p;
}
async function tex(src: string): Promise<THREE.Texture> {
  const have = texs.get(src);
  if (have) return have;
  const im = await loadImg(src);
  const t = new THREE.Texture(im);
  t.colorSpace = THREE.SRGBColorSpace;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = 8;
  t.needsUpdate = true;
  texs.set(src, t);
  return t;
}

// ------------------------------------------------------------------ render targets
const mkRT = () => {
  const rt = new THREE.WebGLRenderTarget(W, PH, { type: THREE.HalfFloatType, samples: 4, generateMipmaps: false });
  rt.texture.colorSpace = THREE.LinearSRGBColorSpace;
  return rt;
};
// resolved copies with mip chains (blur, glow)
const mkMip = () => {
  const rt = new THREE.WebGLRenderTarget(W, PH, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
  return rt;
};
const RT = [mkRT(), mkRT()];
const MIP = [mkMip(), mkMip()];
const quadGeo = new THREE.PlaneGeometry(2, 2);
const orth = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
function pass(mat: THREE.Material, target: THREE.WebGLRenderTarget | null) {
  const sc = new THREE.Scene();
  const m = new THREE.Mesh(quadGeo, mat);
  sc.add(m);
  renderer.setRenderTarget(target);
  renderer.render(sc, orth);
}
const copyMat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: 'uniform sampler2D t; varying vec2 vUv; void main(){ gl_FragColor = texture2D(t, vUv); }', uniforms: { t: { value: null } }, depthTest: false, depthWrite: false, toneMapped: false });

// ------------------------------------------------------------------ plates: a still of the 3D world, filmed with a slow camera
const plateMat = new THREE.ShaderMaterial({
  vertexShader: VERT, toneMapped: false, depthTest: false, depthWrite: false,
  uniforms: {
    t: { value: null }, uAsp: { value: 1 }, uScale: { value: 1 }, uCenter: { value: new THREE.Vector2(0.5, 0.5) }, uBlur: { value: 0 },
    uExp: { value: 1 }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uSat: { value: 1 }, uLift: { value: new THREE.Vector3(0, 0, 0) },
    uGlowPos: { value: new THREE.Vector2(0.5, 0.5) }, uGlowCol: { value: new THREE.Vector3(0, 0, 0) }, uGlowR: { value: 0.2 },
    uBand: { value: new THREE.Vector4(0, 0, 0, 0) }, uBandCol: { value: new THREE.Vector3(0, 0, 0) }, uContrast: { value: 1 }, uScrim: { value: new THREE.Vector3(0, 0, 0) },
  },
  fragmentShader: /* glsl */ `
  uniform sampler2D t; uniform float uAsp, uScale, uBlur, uExp, uSat, uGlowR, uContrast; uniform vec2 uCenter, uGlowPos; uniform vec3 uTint, uLift, uGlowCol, uBandCol; uniform vec4 uBand; uniform vec3 uScrim;
  varying vec2 vUv;
  vec3 toLin(vec3 c){ return pow(c, vec3(2.2)); }
  vec3 samp(vec2 uv, float lod){
    if (lod < 0.05) return texture2D(t, uv).rgb;
    vec3 s = vec3(0.0); float w = 0.0;
    for (int i = 0; i < 12; i++) {
      float a = float(i) * 2.39996; float r = sqrt(float(i) + 0.5) / 3.5;
      vec2 o = vec2(cos(a), sin(a)) * r * exp2(lod) / vec2(1920.0, 872.0) * 1.6;
      s += textureLod(t, uv + o, lod * 0.85).rgb; w += 1.0;
    }
    return s / w;
  }
  void main(){
    // cover the picture (texture aspect uAsp vs the frame's 1920/872), then the camera's scale about its centre
    vec2 uv = vUv;
    float fa = 1920.0 / 872.0;
    vec2 k = uAsp > fa ? vec2(fa / uAsp, 1.0) : vec2(1.0, uAsp / fa);
    uv = (uv - 0.5) * k / uScale + uCenter;
    vec3 c = samp(uv, uBlur);
    // the colour is graded in linear light
    c = c * uTint * uExp;
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = mix(vec3(l), c, uSat);
    c = pow(max(c, 0.0), vec3(1.0)) ;
    c = mix(c, c * c * (3.0 - 2.0 * c), uContrast - 1.0);
    c += uLift;
    // a light in the picture (a phone's glow, morning sun)
    float d = length((vUv - uGlowPos) * vec2(fa, 1.0));
    c += uGlowCol * exp(-d * d / (uGlowR * uGlowR));
    // a band of light sweeping through (moonlight through a window): uBand = (x, width, angle, strength)
    if (uBand.w > 0.0) {
      float x = dot(vUv - vec2(0.5), vec2(cos(uBand.z), sin(uBand.z))) + 0.5;
      float b = exp(-pow((x - uBand.x) / uBand.y, 2.0));
      c += uBandCol * b * uBand.w * (0.6 + 0.4 * smoothstep(0.0, 0.6, l));
    }
    // a soft darkening behind the type (uScrim = (x where it ends, width, strength); negative x: from the right)
    if (uScrim.z > 0.0) { float sx = uScrim.x > 0.0 ? vUv.x : 1.0 - vUv.x; c *= 1.0 - uScrim.z * (1.0 - smoothstep(abs(uScrim.x) - uScrim.y, abs(uScrim.x), sx)); }
    gl_FragColor = vec4(c, 1.0);
  }`,
});
plateMat.glslVersion = null;

// ------------------------------------------------------------------ the phone stage
const stage = new THREE.Scene();
const cam = new THREE.PerspectiveCamera(30, W / PH, 0.05, 100);
const pm = new THREE.PMREMGenerator(renderer);
const env = pm.fromScene(new RoomEnvironment(), 0.03).texture;
stage.environment = env;
stage.environmentIntensity = 0.55;
const key = new THREE.DirectionalLight(0xffe2b8, 1.4); key.position.set(-3, 4, 5);
const rim = new THREE.DirectionalLight(0x9fb8ff, 1.2); rim.position.set(4, 2, -4);
const rim2 = new THREE.DirectionalLight(0xffd59a, 1.0); rim2.position.set(-4, -1, -3);
stage.add(key, rim, rim2, new THREE.AmbientLight(0x2a3550, 0.4));

// background: a deep navy room with a soft glow behind the phone and drifting motes
const bgMat = new THREE.ShaderMaterial({
  toneMapped: false, depthWrite: false,
  uniforms: { uTime: { value: 0 }, uGlow: { value: new THREE.Vector2(0.5, 0.55) }, uWarm: { value: 0.5 }, uPlate: { value: null }, uPlateK: { value: 0 }, uPlateAsp: { value: 2.18 }, uDim: { value: 1 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */ `
  uniform float uTime, uWarm, uPlateK, uPlateAsp, uDim; uniform vec2 uGlow; uniform sampler2D uPlate; varying vec2 vUv;
  float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  void main(){
    vec2 p = vUv;
    float d = length((p - uGlow) * vec2(1.6, 1.0));
    vec3 deep = vec3(0.006, 0.010, 0.026);
    vec3 navy = vec3(0.020, 0.034, 0.085);
    vec3 gold = vec3(0.16, 0.10, 0.04);
    vec3 c = mix(navy, deep, smoothstep(0.0, 0.85, d));
    c += gold * exp(-d * d * 7.0) * uWarm;
    if (uPlateK > 0.0) {
      vec2 uv = (p - 0.5) * vec2(1.0, 2.18 / uPlateAsp) * 0.92 + 0.5;
      vec3 pc = vec3(0.0); float w = 0.0;
      for (int i = 0; i < 16; i++) { float a = float(i) * 2.39996; float r = sqrt(float(i) + 0.5) / 4.0; pc += pow(textureLod(uPlate, uv + vec2(cos(a), sin(a)) * r * 0.035, 6.0).rgb, vec3(2.2)); w += 1.0; }
      pc /= w;
      c = mix(c, pc * 0.42, uPlateK);
    }
    // a fine dither against banding
    c += (h(p * 1000.0 + uTime) - 0.5) / 255.0;
    gl_FragColor = vec4(c * uDim, 1.0);
  }`,
});
const bg = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), bgMat);
bg.renderOrder = -10;
stage.add(bg);

// motes: out-of-focus specks of warm light far behind the phone
const moteTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d')!;
  const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.55, 'rgba(255,255,255,0.55)'); gr.addColorStop(0.8, 'rgba(255,255,255,0.12)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c); return t;
})();
const motes: THREE.Sprite[] = [];
const rr = (i: number, s = 1) => { const v = Math.sin(i * 127.1 + s * 311.7) * 43758.5453; return v - Math.floor(v); };
for (let i = 0; i < 22; i++) {
  const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: moteTex, color: rr(i, 3) < 0.7 ? 0xffcf8a : 0xdfe6ff, transparent: true, opacity: 0.0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }));
  m.userData = { x: (rr(i, 1) - 0.5) * 9, y: (rr(i, 2) - 0.5) * 5, z: -3 - rr(i, 4) * 4, s: 0.06 + rr(i, 5) * 0.22, a: 0.025 + rr(i, 6) * 0.08, v: 0.02 + rr(i, 7) * 0.05, ph: rr(i, 8) * 6.28 };
  motes.push(m); stage.add(m);
}

// the phone: a graphite slab with a thin black glass bezel; the screen is a plane showing the UI
const SW = 0.4621, SH = 1.0; // screen 390 x 844
const BZ = 0.02, BW = SW + BZ * 2, BH = SH + BZ * 2, DEPTH = 0.05;
function rrect(w: number, h: number, r: number) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r); s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
function planeUV(geo: THREE.BufferGeometry, w: number, h: number) {
  const pos = geo.attributes.position, uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) { uv[i * 2] = pos.getX(i) / w + 0.5; uv[i * 2 + 1] = pos.getY(i) / h + 0.5; }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}
const phone = new THREE.Group();
{
  const body = new THREE.ExtrudeGeometry(rrect(BW - 0.012, BH - 0.012, 0.072), { depth: DEPTH - 0.012, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 6, curveSegments: 28 });
  body.translate(0, 0, -(DEPTH - 0.012) / 2);
  const metal = new THREE.MeshPhysicalMaterial({ color: 0x2a2c31, metalness: 0.92, roughness: 0.3, clearcoat: 0.4, clearcoatRoughness: 0.25, envMapIntensity: 1.1 });
  const back = new THREE.MeshPhysicalMaterial({ color: 0x1a1c20, metalness: 0.5, roughness: 0.45, envMapIntensity: 0.8 });
  const m = new THREE.Mesh(body, [back, metal]);
  phone.add(m);
  const glass = new THREE.Mesh(new THREE.ShapeGeometry(rrect(BW - 0.016, BH - 0.016, 0.066), 28), new THREE.MeshPhysicalMaterial({ color: 0x030305, roughness: 0.08, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.05, envMapIntensity: 0.9 }));
  glass.position.z = DEPTH / 2 + 0.0008;
  phone.add(glass);
  // side buttons
  const btnM = metal;
  for (const [y, h, side] of [[0.22, 0.12, 1], [0.27, 0.07, -1], [0.16, 0.07, -1]] as const) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.008, h, 0.018), btnM);
    b.position.set(side * (BW / 2 + 0.002), y, 0); phone.add(b);
  }
}
const screenMat = new THREE.ShaderMaterial({
  toneMapped: false,
  uniforms: { tA: { value: null }, tB: { value: null }, uMix: { value: 0 }, uMode: { value: 0 }, uRip: { value: new THREE.Vector4(0, 0, 0, 0) }, uBright: { value: 1 }, uHi: { value: new THREE.Vector4(0, 0, 0, 0) }, uHiCol: { value: new THREE.Vector3(1.0, 0.62, 0.2) } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: /* glsl */ `
  uniform sampler2D tA, tB; uniform float uMix, uMode, uBright; uniform vec4 uRip, uHi; uniform vec3 uHiCol; varying vec2 vUv;
  vec3 lin(vec3 c){ return pow(c, vec3(2.2)); }
  void main(){
    vec2 uv = vUv;
    vec3 a, b;
    if (uMode < 0.5) { a = lin(texture2D(tA, uv).rgb); b = lin(texture2D(tB, uv).rgb); a = mix(a, b, uMix); }
    else if (uMode < 1.5) {
      // the next screen slides up over the last (a sheet opening), the last dims a little
      float k = uMix; vec2 ub = uv + vec2(0.0, 1.0 - k);
      a = lin(texture2D(tA, uv + vec2(0.0, -k * 0.12)).rgb) * (1.0 - 0.5 * k);
      if (ub.y <= 1.0) a = lin(texture2D(tB, ub).rgb);
    } else {
      // a scroll: the page moves up
      float k = uMix; a = mix(lin(texture2D(tA, uv + vec2(0.0, -k * 0.25)).rgb), lin(texture2D(tB, uv + vec2(0.0, (1.0 - k) * 0.25)).rgb), smoothstep(0.2, 0.8, k));
    }
    // a soft highlight on part of the screen (the early warning): uHi = (u, v, radius, strength)
    if (uHi.w > 0.0) { float d = length((uv - uHi.xy) * vec2(0.4621, 1.0)); a += uHiCol * uHi.w * 0.35 * exp(-d * d / (uHi.z * uHi.z)); }
    // a finger's touch: a soft ring that spreads and fades (uRip = (u, v, progress, strength))
    if (uRip.w > 0.0) {
      float d = length((uv - uRip.xy) * vec2(0.4621, 1.0));
      float r = 0.012 + uRip.z * 0.05;
      float ring = exp(-pow((d - r) / 0.006, 2.0)) * (1.0 - uRip.z);
      float dot_ = exp(-pow(d / 0.016, 2.0)) * (1.0 - smoothstep(0.0, 0.5, uRip.z)) * 0.5;
      a += vec3(1.0, 0.96, 0.9) * (ring * 0.55 + dot_ * 0.6) * uRip.w;
    }
    gl_FragColor = vec4(a * uBright, 1.0);
  }`,
});
const screen = new THREE.Mesh(planeUV(new THREE.ShapeGeometry(rrect(SW, SH, 0.055), 28), SW, SH), screenMat);
screen.position.z = DEPTH / 2 + 0.0016;
phone.add(screen);
// the cover glass: only its reflections show (additive)
const cover = new THREE.Mesh(new THREE.ShapeGeometry(rrect(BW - 0.016, BH - 0.016, 0.066), 28), new THREE.MeshPhysicalMaterial({ color: 0x000000, roughness: 0.12, metalness: 0, transparent: true, blending: THREE.AdditiveBlending, envMapIntensity: 0.35, depthWrite: false }));
cover.position.z = DEPTH / 2 + 0.003;
phone.add(cover);
stage.add(phone);
// a second phone for two-phone layouts (research plates)
const phone2 = phone.clone(true);
const screenMat2 = screenMat.clone();
(phone2.children.find((c) => (c as THREE.Mesh).material === screenMat) as THREE.Mesh).material = screenMat2;
phone2.visible = false;
stage.add(phone2);

/** where a point on the screen (uv) lands in the overlay, in px */
export function screenPt(u: number, v: number, which = phone): [number, number] {
  const p = new THREE.Vector3((u - 0.5) * SW, (0.5 - v) * SH, DEPTH / 2 + 0.002);
  which.localToWorld(p);
  p.project(cam);
  return [(p.x * 0.5 + 0.5) * W, BAR + (-p.y * 0.5 + 0.5) * PH];
}

// ------------------------------------------------------------------ shots
export interface PhonePose { x: number; y: number; z: number; rx: number; ry: number; rz: number }
export interface CamPose { x: number; y: number; z: number; tx: number; ty: number; tz: number; fov: number }
const tmpCam = new THREE.Vector3();

async function renderShot(s: Shot, t: number, target: THREE.WebGLRenderTarget) {
  const lt = t - s.t0, dur = s.t1 - s.t0, k = cl(lt / dur);
  if (s.kind === 'plate') {
    const p = s.plate!;
    const tx = await tex(p.src);
    const u = plateMat.uniforms;
    u.t.value = tx; u.uAsp.value = (tx.image as HTMLImageElement).width / (tx.image as HTMLImageElement).height;
    const e = p.ease === 'linear' ? k : eio(k);
    u.uScale.value = lerp(p.s0, p.s1, e);
    u.uCenter.value.set(lerp(p.c0[0], p.c1[0], e), lerp(p.c0[1], p.c1[1], e));
    u.uBlur.value = p.blur ? p.blur(lt) : 0;
    u.uExp.value = p.exp ?? 1; u.uTint.value.set(...(p.tint ?? [1, 1, 1])); u.uSat.value = p.sat ?? 1; u.uLift.value.set(...(p.lift ?? [0, 0, 0]));
    u.uContrast.value = p.contrast ?? 1;
    u.uScrim.value.set(...(p.scrim ?? [0, 0, 0]));
    const gl = p.glow?.(lt);
    if (gl) { u.uGlowPos.value.set(gl.x, gl.y); u.uGlowCol.value.set(...gl.col); u.uGlowR.value = gl.r; } else u.uGlowCol.value.set(0, 0, 0);
    const b = p.band?.(lt);
    if (b) { u.uBand.value.set(b.x, b.w, b.a, b.k); u.uBandCol.value.set(...b.col); } else u.uBand.value.set(0, 0, 0, 0);
    pass(plateMat, target);
    return;
  }
  // phone / card shots on the stage
  const ph = s.phone!;
  const pose = ph.pose(lt, k), cp = ph.cam(lt, k);
  phone.visible = !ph.hide;
  phone.position.set(pose.x, pose.y, pose.z); phone.rotation.set(pose.rx, pose.ry, pose.rz);
  cam.position.set(cp.x, cp.y, cp.z); cam.fov = cp.fov; cam.updateProjectionMatrix(); cam.lookAt(tmpCam.set(cp.tx, cp.ty, cp.tz));
  phone.updateMatrixWorld(true);
  // screen content
  const sc = ph.screen(lt);
  const su = screenMat.uniforms;
  su.tA.value = await tex(sc.a); su.tB.value = await tex(sc.b ?? sc.a); su.uMix.value = sc.mix ?? 0; su.uMode.value = sc.mode ?? 0;
  su.uBright.value = sc.bright ?? 1;
  const rip = sc.rip; su.uRip.value.set(rip?.[0] ?? 0, rip?.[1] ?? 0, rip?.[2] ?? 0, rip ? 1 : 0);
  const hi = sc.hi; su.uHi.value.set(hi?.[0] ?? 0, hi?.[1] ?? 0, hi?.[2] ?? 0, hi?.[3] ?? 0);
  if (ph.second) {
    const p2 = ph.second(lt, k);
    phone2.visible = true;
    phone2.position.set(p2.pose.x, p2.pose.y, p2.pose.z); phone2.rotation.set(p2.pose.rx, p2.pose.ry, p2.pose.rz);
    const u2 = screenMat2.uniforms; u2.tA.value = await tex(p2.img); u2.tB.value = u2.tA.value; u2.uMix.value = 0; u2.uMode.value = 0; u2.uBright.value = 1; u2.uRip.value.set(0, 0, 0, 0); u2.uHi.value.set(0, 0, 0, 0);
    phone2.updateMatrixWorld(true);
  } else phone2.visible = false;
  // background in front of the camera, filling the view at a distance
  const dist = 9;
  const dir = new THREE.Vector3(); cam.getWorldDirection(dir);
  bg.position.copy(cam.position).addScaledVector(dir, dist);
  bg.quaternion.copy(cam.quaternion);
  const hh = 2 * dist * Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
  bg.scale.set(hh * (W / PH) * 1.02, hh * 1.02, 1);
  bgMat.uniforms.uTime.value = t;
  bgMat.uniforms.uWarm.value = ph.warm ?? 0.55;
  bgMat.uniforms.uDim.value = ph.dim ?? 1;
  if (ph.bgPlate) { bgMat.uniforms.uPlate.value = await tex(ph.bgPlate); bgMat.uniforms.uPlateK.value = ph.bgPlateK ?? 1; const im = bgMat.uniforms.uPlate.value.image as HTMLImageElement; bgMat.uniforms.uPlateAsp.value = im.width / im.height; } else bgMat.uniforms.uPlateK.value = 0;
  const gp = screenPt(0.5, 0.5);
  bgMat.uniforms.uGlow.value.set(gp[0] / W, 1 - (gp[1] - BAR) / PH);
  for (const m of motes) {
    const d = m.userData as { x: number; y: number; z: number; s: number; a: number; v: number; ph: number };
    m.position.set(d.x + Math.sin(t * 0.07 + d.ph) * 0.3, d.y + ((t * d.v + d.ph) % 5) - 2.5, d.z);
    m.position.applyMatrix4(new THREE.Matrix4().makeRotationFromQuaternion(cam.quaternion)).add(cam.position).addScaledVector(dir, 4);
    m.scale.setScalar(d.s);
    (m.material as THREE.SpriteMaterial).opacity = d.a * (ph.motes ?? 1);
  }
  phone.visible = !ph.hide;
  renderer.setRenderTarget(target);
  renderer.render(stage, cam);
}

// ------------------------------------------------------------------ the composite: transitions, glow, grade, grain
const compMat = new THREE.ShaderMaterial({
  vertexShader: VERT, toneMapped: false, depthTest: false, depthWrite: false,
  uniforms: { tA: { value: null }, tB: { value: null }, uP: { value: 0 }, uMode: { value: 0 }, uTime: { value: 0 }, uFade: { value: 1 }, uDir: { value: 1 }, uEdge: { value: 0.5 }, uLeak: { value: new THREE.Vector3(1.0, 0.72, 0.42) } },
  fragmentShader: /* glsl */ `
  uniform sampler2D tA, tB; uniform float uP, uMode, uTime, uFade, uDir, uEdge; uniform vec3 uLeak; varying vec2 vUv;
  float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
  vec3 blurS(sampler2D t, vec2 uv, float lod){
    if (lod < 0.05) return texture2D(t, uv).rgb;
    vec3 s = vec3(0.0);
    for (int i = 0; i < 12; i++) { float a = float(i) * 2.39996; float r = sqrt(float(i) + 0.5) / 3.5; s += textureLod(t, uv + vec2(cos(a), sin(a)) * r * exp2(lod) / vec2(1920.0, 872.0) * 1.5, lod * 0.85).rgb; }
    return s / 12.0;
  }
  vec3 S(sampler2D t, vec2 uv, float lod){ return blurS(t, uv, lod); }
  vec3 tone(vec3 c){
    // filmic shoulder (ACES-ish), then the grade: deep navy shadows, warm candle highlights
    c = (c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14);
    c = clamp(c, 0.0, 1.0);
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c += vec3(-0.004, 0.0, 0.012) * (1.0 - smoothstep(0.0, 0.35, l));
    c *= mix(vec3(1.0), vec3(1.03, 1.0, 0.95), smoothstep(0.45, 1.0, l));
    return c;
  }
  void main(){
    vec2 uv = vUv; float p = uP; vec3 c;
    vec3 A, B;
    if (uMode < 0.5) { c = S(tA, uv, 0.0); }
    else if (uMode < 1.5) { // dissolve
      c = mix(S(tA, uv, 0.0), S(tB, uv, 0.0), smoothstep(0.0, 1.0, p));
    } else if (uMode < 2.5) { // light leak: a warm bloom of light carries the cut
      float m = smoothstep(0.3, 0.7, p);
      c = mix(S(tA, uv, 2.5 * sin(p * 3.14159)), S(tB, uv, 2.5 * sin(p * 3.14159)), m);
      float bump = sin(p * 3.14159);
      vec2 o = vec2(mix(-0.2, 1.2, p), 0.62);
      float d = length((uv - o) * vec2(1.4, 1.0));
      c += uLeak * bump * (0.42 * exp(-d * d * 3.0) + 0.04);
    } else if (uMode < 3.5) { // rack focus: A goes soft, B comes into focus
      float m = smoothstep(0.35, 0.65, p);
      c = mix(S(tA, uv, 4.5 * smoothstep(0.0, 0.6, p)), S(tB, uv, 4.5 * (1.0 - smoothstep(0.4, 1.0, p))), m);
    } else if (uMode < 4.5) { // zoom-through: push into A, B settles from a little closer
      float e = p * p * (3.0 - 2.0 * p);
      vec2 ua = (uv - 0.5) / (1.0 + 0.9 * e * e) + 0.5;
      vec2 ub = (uv - 0.5) / (1.0 + 0.18 * (1.0 - e)) + 0.5;
      float m = smoothstep(0.35, 0.75, p);
      c = mix(S(tA, ua, 3.0 * smoothstep(0.2, 0.7, p)), S(tB, ub, 3.0 * (1.0 - smoothstep(0.35, 0.95, p))), m);
    } else if (uMode < 5.5) { // a soft wipe along a gold rule (the rule is drawn on the type layer)
      float x = uDir > 0.0 ? uv.x : 1.0 - uv.x;
      float edge = mix(-0.08, 1.08, p);
      float m = 1.0 - smoothstep(edge - 0.06, edge + 0.06, x);
      c = mix(S(tA, uv, 0.0), S(tB, uv, 0.0), m);
      c += vec3(1.0, 0.8, 0.45) * exp(-pow((x - edge) / 0.012, 2.0)) * 0.25 * sin(p * 3.14159);
    } else if (uMode < 6.5) { // parallax glide: A slides away, B glides in
      float e = p * p * (3.0 - 2.0 * p);
      vec2 ua = uv + vec2(uDir * 0.18 * e, 0.0);
      vec2 ub = uv - vec2(uDir * 0.18 * (1.0 - e), 0.0);
      float m = smoothstep(0.2, 0.8, p);
      c = mix(S(tA, ua, 1.5 * e), S(tB, ub, 1.5 * (1.0 - e)), m);
    } else { // split: B wipes in from the right and holds at uEdge (a gold rule between)
      float edge = mix(1.04, uEdge, p * p * (3.0 - 2.0 * p));
      float m = smoothstep(edge - 0.002, edge + 0.002, uv.x);
      c = mix(S(tA, uv, 0.0), S(tB, uv, 0.0), m);
    }
    // a soft glow from what is bright
    vec3 gsum = (textureLod(tA, uv, 4.0).rgb + textureLod(tA, uv, 6.0).rgb) * 0.5;
    if (uMode > 0.5) gsum = mix(gsum, (textureLod(tB, uv, 4.0).rgb + textureLod(tB, uv, 6.0).rgb) * 0.5, smoothstep(0.3, 0.7, p));
    c += max(gsum - 0.55, 0.0) * 0.35;
    c = tone(c * 1.0);
    // vignette, fade and film grain
    vec2 q = (uv - 0.5) * vec2(1.0, 0.62);
    c *= 1.0 - 0.38 * smoothstep(0.18, 0.62, length(q));
    c *= uFade;
    float gr = h(uv * vec2(1920.0, 872.0) + fract(uTime * 7.31) * 100.0) - 0.5;
    c += gr * 0.028 * (0.4 + 0.6 * (1.0 - dot(c, vec3(0.33))));
    gl_FragColor = vec4(pow(max(c, 0.0), vec3(1.0 / 2.2)), 1.0);
  }`,
});
const MODES: Record<string, number> = { cut: 0, dissolve: 1, leak: 2, rack: 3, zoom: 4, wipe: 5, glide: 6, split: 7 };

async function renderFrame(t: number) {
  // the shot(s) on screen: the current one, and the one coming in during its transition
  const from = (s: Shot) => (s.tin?.hold ? s.t0 : s.t0 - (s.tin?.d ?? 0) / 2);
  const cur = SHOTS.filter((s) => t >= from(s) && t < s.t1 + 0.0001);
  const inShot = cur.find((s) => s.tin && t >= from(s) && (s.tin.hold ? t < s.t1 : t < s.t0 + s.tin.d / 2));
  let a: Shot, b: Shot | null = null, p = 0, mode = 0, dir = 1, edge = 0.5;
  if (inShot) {
    const prev = SHOTS[SHOTS.indexOf(inShot) - 1];
    a = prev ?? inShot; b = inShot;
    p = cl((t - (inShot.t0 - inShot.tin!.d / 2)) / inShot.tin!.d);
    mode = MODES[inShot.tin!.kind]; dir = inShot.tin!.dir ?? 1; edge = inShot.tin!.edge ?? 0.5;
    if (inShot.tin!.kind === 'split') { p = cl((t - inShot.t0) / inShot.tin!.d); }
  } else {
    a = cur[cur.length - 1] ?? SHOTS[SHOTS.length - 1];
  }
  // plates need no multisampling: they draw straight into the mip-mapped target
  if (a.kind === 'plate') await renderShot(a, t, MIP[0]); else { await renderShot(a, t, RT[0]); copy(RT[0], MIP[0]); }
  if (b) { if (b.kind === 'plate') await renderShot(b, t, MIP[1]); else { await renderShot(b, t, RT[1]); copy(RT[1], MIP[1]); } }
  const u = compMat.uniforms;
  u.tA.value = MIP[0].texture; u.tB.value = b ? MIP[1].texture : MIP[0].texture; u.uP.value = p; u.uMode.value = b ? mode : 0; u.uDir.value = dir; u.uEdge.value = edge;
  u.uTime.value = t;
  u.uFade.value = Math.min(sm(t / 1.6), sm((150 - t) / 1.2), sm(Math.abs(t - 145) / 0.6));
  pass(compMat, null);
  return { a, b, p };
}
function copy(src: THREE.WebGLRenderTarget, dst: THREE.WebGLRenderTarget) { copyMat.uniforms.t.value = src.texture; pass(copyMat, dst); }

// ------------------------------------------------------------------ type
export const GOLD = ['#f6e7bd', '#dcb877', '#b98d4c'];
export const IVORY = '#f3ecdf';
export function goldFill(x0: number, y0: number, y1: number) {
  const gr = g.createLinearGradient(x0, y0, x0, y1);
  gr.addColorStop(0, GOLD[0]); gr.addColorStop(0.55, GOLD[1]); gr.addColorStop(1, GOLD[2]);
  return gr;
}
/** reveal: a soft mask moving left to right (k 0..1) with a fade */
function masked(k: number, x0: number, x1: number, draw: () => void) {
  if (k <= 0) return;
  if (k >= 1) { draw(); return; }
  g.save();
  const edge = lerp(x0 - 80, x1 + 80, eo(k));
  // draw into a temp layer and erase beyond the edge with a gradient
  const tmp = TMP; const tg = tmp.getContext('2d')!;
  tg.clearRect(0, 0, W, H);
  const prev = gctx; gctx = tg; draw(); gctx = prev;
  tg.globalCompositeOperation = 'destination-in';
  const gr = tg.createLinearGradient(edge - 120, 0, edge, 0);
  gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
  tg.fillStyle = gr; tg.fillRect(0, 0, W, H);
  tg.globalCompositeOperation = 'source-over';
  g.globalAlpha = Math.min(1, k * 2.2) * g.globalAlpha;
  g.drawImage(tmp, 0, 0);
  g.restore();
}
const TMP = document.createElement('canvas'); TMP.width = W; TMP.height = H;
let gctx: CanvasRenderingContext2D = g;
export const ctx = () => gctx;

export interface TextStyle { size: number; font?: 'thai' | 'latin' | 'latin4'; color?: 'gold' | 'ivory' | 'dim' | string; align?: CanvasTextAlign; track?: number; glow?: number }
export function text(s: string, x: number, y: number, st: TextStyle) {
  const c = gctx;
  const fam = st.font === 'latin' ? "700 SIZEpx 'F Latin'" : st.font === 'latin4' ? "400 SIZEpx 'F Latin'" : "400 SIZEpx 'F Thai'";
  c.font = fam.replace('SIZE', String(st.size));
  c.textAlign = st.align ?? 'left';
  c.textBaseline = 'alphabetic';
  (c as unknown as { letterSpacing: string }).letterSpacing = `${st.track ?? 0}px`;
  const col = st.color ?? 'ivory';
  if (col === 'gold') c.fillStyle = goldFill(x, y - st.size * 0.8, y + st.size * 0.1);
  else if (col === 'ivory') c.fillStyle = IVORY;
  else if (col === 'dim') c.fillStyle = 'rgba(243,236,223,0.62)';
  else c.fillStyle = col;
  if (st.glow) { c.shadowColor = col === 'gold' ? 'rgba(230,180,100,0.45)' : 'rgba(255,240,220,0.3)'; c.shadowBlur = st.glow; }
  c.fillText(s, x, y);
  c.shadowBlur = 0;
  (c as unknown as { letterSpacing: string }).letterSpacing = '0px';
  return c.measureText(s).width;
}
export function rule(x: number, y: number, len: number, k: number, alpha = 1, vertical = false) {
  if (k <= 0) return;
  const c = gctx;
  c.save();
  c.globalAlpha *= alpha;
  const gr = vertical ? c.createLinearGradient(x, y, x, y + len) : c.createLinearGradient(x, y, x + len, y);
  gr.addColorStop(0, 'rgba(220,184,119,0)'); gr.addColorStop(0.15, 'rgba(226,192,128,0.95)'); gr.addColorStop(0.85, 'rgba(226,192,128,0.95)'); gr.addColorStop(1, 'rgba(220,184,119,0)');
  c.fillStyle = gr;
  const L = len * eo(k);
  if (vertical) c.fillRect(x - 0.75, y, 1.5, L); else c.fillRect(x, y - 0.75, L, 1.5);
  c.restore();
}
export { masked };

// draw the type for time t
function drawType(t: number) {
  g.clearRect(0, 0, W, H);
  for (const tx of TEXTS as Tx[]) {
    if (t < tx.t0 - 0.01 || t > tx.t1 + 0.01) continue;
    const lt = t - tx.t0, d = tx.t1 - tx.t0;
    const fin = tx.fin ?? 0.9, fout = tx.fout ?? 0.7;
    const a = Math.min(sm(lt / fin), sm((d - lt) / fout));
    g.save();
    g.globalAlpha = a;
    tx.draw(lt, a, d);
    g.restore();
  }
}

// ------------------------------------------------------------------ the API for the render script
const w = window as unknown as Record<string, unknown>;
w.__sfx = SFX;
w.seek = async (t: number) => {
  await renderFrame(t);
  drawType(t);
  return true;
};
await document.fonts.load("400 40px 'F Thai'", 'ฝันดี');
await document.fonts.load("700 40px 'F Latin'", 'Hoot');
await document.fonts.load("400 40px 'F Latin'", 'Hoot');
await document.fonts.ready;
// preload every picture
await Promise.all(SHOTS.flatMap((s) => s.media ?? []).map((m) => tex(m).catch((e) => console.error(String(e)))));
w.__ready = true;
const tq = new URLSearchParams(location.search).get('t');
if (tq) void (w.seek as (t: number) => Promise<boolean>)(+tq);
