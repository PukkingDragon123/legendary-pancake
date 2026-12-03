// The bedroom's living light and air (world/bedtime/room.ts): steam curling off the cup, the candle's flame and halo,
// the moonbeam through the window with dust drifting in it, soft contact shadows, and the window itself, a portal onto
// the real world outside (the live forest, oak and sky of world/scene.ts, rendered from where the window would be).
// All shaders here are small and cheap: a few quads and one point cloud.
import * as THREE from 'three';

const NOISE = /* glsl */ `
float bh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float bn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(bh(i), bh(i + vec2(1.0, 0.0)), f.x), mix(bh(i + vec2(0.0, 1.0)), bh(i + vec2(1.0, 1.0)), f.x), f.y); }
float bfbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * bn(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; } return s; }
`;

/** A quad turned round the vertical axis to face the camera (steam) or fully to the camera (flame, halo). */
const BILLBOARD = (cyl: boolean) => /* glsl */ `
uniform vec2 uSize;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec3 c = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
  vec3 toCam = cameraPosition - c;
  ${cyl ? 'toCam.y = 0.0;' : ''}
  toCam = normalize(toCam);
  vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), toCam));
  vec3 up = ${cyl ? 'vec3(0.0, 1.0, 0.0)' : 'normalize(cross(toCam, right))'};
  vec3 p = c + right * position.x * uSize.x + up * position.y * uSize.y;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
}`;

function quad(bottom = true) {
  const g = new THREE.PlaneGeometry(1, 1);
  if (bottom) g.translate(0, 0.5, 0);
  return g;
}

/**
 * Steam: three soft plumes of domain-warped noise that rise, curl and thin out, drawn on camera-facing ribbons with
 * premultiplied alpha (no sprite edges anywhere: every edge is a smooth falloff of the noise).
 */
export class Steam {
  readonly group = new THREE.Group();
  private mats: THREE.ShaderMaterial[] = [];
  /** 0..1 how much steam (a fresh cup steams most) */
  amount = 1;
  constructor(radius: number) {
    const geo = quad();
    const plumes: [number, number, number, number][] = [[0, 0.11, 0.34, 0.2], [radius * 0.35, 0.09, 0.27, 2.7], [-radius * 0.3, 0.1, 0.3, 5.1]];
    for (const [x, w, h, seed] of plumes) {
      const m = new THREE.ShaderMaterial({
        uniforms: { uSize: { value: new THREE.Vector2(w, h) }, uTime: { value: 0 }, uSeed: { value: seed }, uAmt: { value: 1 }, uCol: { value: new THREE.Color(0.86, 0.82, 0.78) } },
        vertexShader: BILLBOARD(true),
        fragmentShader: /* glsl */ `
          uniform float uTime, uSeed, uAmt; uniform vec3 uCol; varying vec2 vUv;
          ${NOISE}
          void main() {
            float y = vUv.y, t = uTime * 0.55 + uSeed * 7.0;
            // the plume's centre line wanders further the higher it rises, and it widens as it cools
            float cx = 0.5 + (sin(y * 4.6 - t * 1.2 + uSeed * 6.0) * 0.13 + sin(y * 10.0 - t * 2.0 + uSeed) * 0.05) * y;
            float w = mix(0.06, 0.3, smoothstep(0.0, 1.0, y));
            float dx = (vUv.x - cx) / w;
            vec2 q = vec2(vUv.x * 2.6 + uSeed, y * 2.4 - t * 0.8);
            vec2 warp = vec2(bfbm(q + vec2(0.0, t * 0.25)), bfbm(q + vec2(5.2, 1.3 - t * 0.2)));
            float d = bfbm(q * 1.7 + warp * 2.1);
            float wisp = smoothstep(0.42, 0.78, d);
            // thin bright filaments where the warped noise folds
            wisp *= 0.7 + 0.6 * smoothstep(0.55, 0.7, bfbm(q * 3.1 + warp * 3.0));
            float core = exp(-dx * dx * 1.8);
            float fade = smoothstep(0.0, 0.1, y) * (1.0 - smoothstep(0.35, 1.0, y));
            float a = clamp(core * wisp * fade * uAmt * 0.55, 0.0, 1.0);
            gl_FragColor = vec4(uCol * a, a);
          }`,
        transparent: true, depthWrite: false, premultipliedAlpha: true, side: THREE.DoubleSide,
      });
      this.mats.push(m);
      const me = new THREE.Mesh(geo, m);
      me.position.x = x;
      me.frustumCulled = false;
      me.renderOrder = 6;
      this.group.add(me);
    }
  }
  /** `light`: the colour the steam catches from the lamps */
  update(t: number, light: THREE.Color) {
    for (const m of this.mats) { m.uniforms.uTime.value = t; m.uniforms.uAmt.value = this.amount; (m.uniforms.uCol.value as THREE.Color).copy(light); }
  }
  dispose() { for (const m of this.mats) m.dispose(); (this.group.children[0] as THREE.Mesh)?.geometry.dispose(); }
}

/** The candle's flame: a flickering teardrop (blue at the wick, gold at the tip) with a soft halo round it. */
export class Flame {
  readonly group = new THREE.Group();
  private mat: THREE.ShaderMaterial;
  private halo: THREE.ShaderMaterial;
  on = 1;
  constructor(h = 0.045) {
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uSize: { value: new THREE.Vector2(h * 0.5, h) }, uTime: { value: 0 }, uOn: { value: 1 } },
      vertexShader: BILLBOARD(false),
      fragmentShader: /* glsl */ `
        uniform float uTime, uOn; varying vec2 vUv;
        ${NOISE}
        void main() {
          float t = uTime;
          float flick = bn(vec2(t * 7.0, 0.0)) * 0.6 + bn(vec2(t * 17.0, 3.0)) * 0.4;
          float hgt = 0.78 + flick * 0.22;
          float y = vUv.y / hgt;
          float sway = (bn(vec2(t * 1.6, 7.0)) - 0.5) * 0.35 + (bn(vec2(t * 9.0, 2.0)) - 0.5) * 0.08;
          float x = (vUv.x - 0.5) - sway * y * y * 0.35;
          float wid = 0.5 * pow(max(y, 0.0), 0.45) * pow(max(1.0 - y, 0.0), 0.8) * 1.6;
          float d = abs(x) / max(wid, 1e-3);
          float body = smoothstep(1.0, 0.45, d) * smoothstep(0.0, 0.04, y) * smoothstep(1.02, 0.8, y);
          float core = smoothstep(0.75, 0.0, d) * smoothstep(0.8, 0.2, y);
          vec3 col = mix(vec3(1.0, 0.42, 0.08), vec3(1.0, 0.86, 0.6), core);
          col = mix(col, vec3(0.3, 0.42, 1.0), smoothstep(0.22, 0.0, y) * 0.7);
          float a = body * uOn;
          gl_FragColor = vec4(col * a * (3.2 + core * 4.0), a);
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    });
    const f = new THREE.Mesh(quad(), this.mat);
    f.frustumCulled = false; f.renderOrder = 7;
    this.halo = new THREE.ShaderMaterial({
      uniforms: { uSize: { value: new THREE.Vector2(h * 5, h * 5) }, uA: { value: 0.5 } },
      vertexShader: BILLBOARD(false),
      fragmentShader: /* glsl */ `
        uniform float uA; varying vec2 vUv;
        void main() { float d = length(vUv - 0.5) * 2.0; float a = exp(-d * d * 7.0) * uA; gl_FragColor = vec4(vec3(1.0, 0.62, 0.26) * a, a); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    });
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.halo);
    halo.position.y = h * 0.5; halo.frustumCulled = false; halo.renderOrder = 7;
    this.group.add(halo, f);
  }
  update(t: number, flick: number) {
    this.mat.uniforms.uTime.value = t;
    this.mat.uniforms.uOn.value = this.on;
    this.halo.uniforms.uA.value = this.on * (0.32 + flick * 0.12);
  }
  dispose() { this.mat.dispose(); this.halo.dispose(); for (const c of this.group.children) (c as THREE.Mesh).geometry.dispose(); }
}

/** The beam of moon (or sun) light from the window to the floor, with dust motes turning slowly in it. */
export class Beam {
  readonly group = new THREE.Group();
  private cone: THREE.Mesh;
  private coneMat: THREE.ShaderMaterial;
  private motes: THREE.Points;
  private moteMat: THREE.ShaderMaterial;
  constructor(count: number) {
    const geo = new THREE.CylinderGeometry(0.42, 0.62, 1, 28, 1, true).translate(0, -0.5, 0);
    this.coneMat = new THREE.ShaderMaterial({
      uniforms: { uCol: { value: new THREE.Color(0.6, 0.72, 1) }, uA: { value: 0.1 }, uTime: { value: 0 } },
      vertexShader: /* glsl */ `varying vec3 vN; varying vec3 vV; varying float vT; varying vec3 vP;
        void main() { vT = -position.y; vP = position; vec4 w = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `uniform vec3 uCol; uniform float uA, uTime; varying vec3 vN; varying vec3 vV; varying float vT; varying vec3 vP;
        ${NOISE}
        void main() {
          float edge = pow(abs(dot(normalize(vN), vV)), 1.8);
          float along = smoothstep(0.0, 0.1, vT) * (1.0 - smoothstep(0.6, 1.0, vT));
          float a = atan(vP.x, vP.z);
          float streak = 0.7 + 0.3 * bfbm(vec2(a * 2.0, vT * 1.5 - uTime * 0.03));
          gl_FragColor = vec4(uCol * uA * edge * along * streak, 1.0);
        }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
    });
    this.cone = new THREE.Mesh(geo, this.coneMat);
    this.cone.frustumCulled = false; this.cone.renderOrder = 5;
    // the motes live in the beam's own frame: t along it (0 window .. 1 floor), (r, a) across it
    const pos = new Float32Array(count * 3), ph = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const t = 0.08 + Math.random() * 0.85, r = Math.sqrt(Math.random()) * (0.42 + 0.2 * t) * 0.95, a = Math.random() * Math.PI * 2;
      pos[i * 3] = Math.cos(a) * r; pos[i * 3 + 1] = -t; pos[i * 3 + 2] = Math.sin(a) * r;
      ph[i] = Math.random();
    }
    const mg = new THREE.BufferGeometry();
    mg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    mg.setAttribute('ph', new THREE.BufferAttribute(ph, 1));
    this.moteMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uA: { value: 1 }, uCol: { value: new THREE.Color(0.8, 0.86, 1) }, uPx: { value: 1 } },
      vertexShader: /* glsl */ `attribute float ph; uniform float uTime, uPx; varying float vA;
        void main() {
          vec3 p = position;
          float t = uTime * 0.05 + ph * 40.0;
          p += vec3(sin(t * 1.3 + ph * 9.0) * 0.06, sin(t * 0.9 + ph * 3.0) * 0.05 + fract(uTime * 0.004 + ph) * 0.04, cos(t * 1.1 + ph * 5.0) * 0.06);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = uPx * (2.2 + ph * 2.6) / max(0.2, -mv.z);
          vA = (0.35 + 0.65 * (0.5 + 0.5 * sin(uTime * (0.4 + ph) + ph * 30.0))) * smoothstep(0.0, 0.15, -position.y);
        }`,
      fragmentShader: /* glsl */ `uniform vec3 uCol; uniform float uA; varying float vA;
        void main() { float d = length(gl_PointCoord - 0.5) * 2.0; float a = exp(-d * d * 4.0) * vA * uA; gl_FragColor = vec4(uCol * a, a); }`,
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
    });
    this.motes = new THREE.Points(mg, this.moteMat);
    this.motes.frustumCulled = false; this.motes.renderOrder = 6;
    this.group.add(this.cone, this.motes);
  }
  /** Lay the beam from `top` (the window) to `foot` (the floor). */
  aim(top: THREE.Vector3, foot: THREE.Vector3) {
    const len = top.distanceTo(foot);
    this.group.position.copy(top);
    this.group.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), foot.clone().sub(top).normalize());
    this.cone.scale.set(1, len, 1);
    this.motes.scale.set(1, len, 1);
  }
  update(t: number, col: THREE.Color, a: number, pxScale: number) {
    this.coneMat.uniforms.uTime.value = t;
    (this.coneMat.uniforms.uCol.value as THREE.Color).copy(col);
    this.coneMat.uniforms.uA.value = a;
    this.moteMat.uniforms.uTime.value = t;
    (this.moteMat.uniforms.uCol.value as THREE.Color).copy(col).lerp(new THREE.Color(1, 1, 1), 0.4);
    this.moteMat.uniforms.uA.value = Math.min(1, a * 9);
    this.moteMat.uniforms.uPx.value = pxScale;
    this.group.visible = a > 0.002;
  }
  dispose() { this.coneMat.dispose(); this.moteMat.dispose(); this.cone.geometry.dispose(); this.motes.geometry.dispose(); }
}

/** shared by every contact shadow, kept for the session (128 px) */
let blobTex: THREE.Texture | null = null;
/** Soft contact shadows: the "ambient occlusion" under and round things (a soft dark blob or a rounded box). */
export function contact(w: number, d: number, strength = 0.55): THREE.Mesh {
  if (!blobTex) {
    const c = document.createElement('canvas'); c.width = c.height = 128;
    const g = c.getContext('2d')!, gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.45, 'rgba(0,0,0,0.6)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
    blobTex = new THREE.CanvasTexture(c);
  }
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blobTex, color: 0x000000, transparent: true, opacity: strength, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  m.renderOrder = 1;
  m.userData.blob = true;
  return m;
}

/** A strip of soft darkness where a wall meets the floor or another wall (cheap ambient occlusion). */
export function aoStrip(len: number, width: number, strength = 0.4): THREE.Mesh {
  const c = document.createElement('canvas'); c.width = 4; c.height = 64;
  const g = c.getContext('2d')!, gr = g.createLinearGradient(0, 0, 0, 64);
  gr.addColorStop(0, `rgba(0,0,0,${strength})`); gr.addColorStop(0.35, `rgba(0,0,0,${strength * 0.45})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 4, 64);
  const t = new THREE.CanvasTexture(c);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(len, width), new THREE.MeshBasicMaterial({ map: t, color: 0x000000, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  m.renderOrder = 1;
  return m;
}

/** What the window needs from the live world (world/scene.ts Scene). */
export interface WorldPort {
  renderView(camera: THREE.Camera, target: THREE.WebGLRenderTarget): void;
  viewTarget(w: number, h: number): THREE.WebGLRenderTarget;
  readonly renderer: THREE.WebGLRenderer;
}
export interface WindowRect { cx: number; y0: number; y1: number; w: number; z: number }

/**
 * The window as a true portal onto the real world: each frame the room's camera is carried out to the matching place
 * on the oak (room metres -> world units through `map`), and the world is drawn with an off-axis frustum whose near
 * plane is the glass, so the forest and sky outside move with real parallax as the camera drifts. The render target's
 * picture maps 1:1 onto the glass rectangle.
 */
export class WindowView {
  readonly cam = new THREE.PerspectiveCamera();
  readonly rt: THREE.WebGLRenderTarget | null;
  private origin = new THREE.Vector3();
  private right = new THREE.Vector3();
  private out = new THREE.Vector3();
  private up = new THREE.Vector3(0, 1, 0);
  private frame = 0;
  constructor(private world: WorldPort | null, private rect: WindowRect, at: { x: number; y: number; z: number; dir: THREE.Vector3; scale: number }, res: [number, number], private every = 1) {
    this.rt = world ? world.viewTarget(res[0], res[1]) : null;
    if (this.rt) { this.rt.texture.minFilter = THREE.LinearFilter; this.rt.texture.magFilter = THREE.LinearFilter; }
    this.origin.set(at.x, at.y, at.z);
    this.out.copy(at.dir).setY(0).normalize();
    this.right.set(-this.out.z, 0, this.out.x);
    this.scale = at.scale;
  }
  private scale: number;
  /** a room point to the world */
  map(p: THREE.Vector3, o = new THREE.Vector3()) {
    const r = this.rect, s = this.scale;
    return o.copy(this.origin).addScaledVector(this.right, (p.x - r.cx) * s).addScaledVector(this.up, (p.y - (r.y0 + r.y1) / 2) * s).addScaledVector(this.out, -(p.z - r.z) * s);
  }
  /** Draw the world through the glass as seen from the room camera at `eye` (room space). */
  update(eye: THREE.Vector3, force = false) {
    if (!this.world || !this.rt) return;
    if (!force && (this.frame++ % this.every) !== 0) return;
    const r = this.rect;
    const pa = this.map(new THREE.Vector3(r.cx - r.w / 2, r.y0, r.z)), pb = this.map(new THREE.Vector3(r.cx + r.w / 2, r.y0, r.z)), pc = this.map(new THREE.Vector3(r.cx - r.w / 2, r.y1, r.z));
    const E = this.map(eye);
    const vr = this.right, vu = this.up, vn = this.out.clone().negate();
    const va = pa.clone().sub(E), vb = pb.clone().sub(E), vc = pc.clone().sub(E);
    const d = -va.dot(vn);
    if (d < 0.05) return;
    const near = d * 0.999;
    const k = near / d;
    const l = vr.dot(va) * k, rr = vr.dot(vb) * k, b = vu.dot(va) * k, t = vu.dot(vc) * k;
    const cam = this.cam;
    cam.position.copy(E);
    cam.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(vr, vu, vn));
    cam.updateMatrixWorld(true);
    cam.projectionMatrix.makePerspective(l, rr, t, b, near, 900);
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
    const R = this.world.renderer, au = R.shadowMap.autoUpdate;
    R.shadowMap.autoUpdate = false; // the world's shadows stay as they were: only its picture is wanted
    try { this.world.renderView(cam, this.rt); } finally { R.shadowMap.autoUpdate = au; }
  }
  dispose() { this.rt?.dispose(); }
}

/** A painted night sky for the window when there is no live world to look at (no WebGL world, dev pages). */
export function skyTexture(night: number): THREE.Texture {
  const c = document.createElement('canvas'); c.width = 256; c.height = 320;
  const g = c.getContext('2d')!;
  const gr = g.createLinearGradient(0, 0, 0, 320);
  if (night > 0.5) { gr.addColorStop(0, '#0b1230'); gr.addColorStop(0.7, '#1d2a55'); gr.addColorStop(1, '#2c3560'); } else { gr.addColorStop(0, '#6fa4d8'); gr.addColorStop(0.75, '#b9d4ea'); gr.addColorStop(1, '#e8dcc0'); }
  g.fillStyle = gr; g.fillRect(0, 0, 256, 320);
  if (night > 0.5) {
    for (let i = 0; i < 90; i++) { g.fillStyle = `rgba(255,255,240,${0.3 + Math.random() * 0.7})`; const s = Math.random() < 0.1 ? 2 : 1; g.fillRect(Math.random() * 256, Math.random() * 220, s, s); }
    const mg = g.createRadialGradient(180, 70, 0, 180, 70, 40); mg.addColorStop(0, 'rgba(255,250,225,1)'); mg.addColorStop(0.3, 'rgba(255,245,210,1)'); mg.addColorStop(0.34, 'rgba(200,210,255,0.35)'); mg.addColorStop(1, 'rgba(200,210,255,0)');
    g.fillStyle = mg; g.fillRect(130, 20, 100, 100);
  }
  // a dark line of treetops
  g.fillStyle = night > 0.5 ? '#070a18' : '#3e5a3a';
  g.beginPath(); g.moveTo(0, 320);
  for (let x = 0; x <= 256; x += 8) g.lineTo(x, 250 + Math.sin(x * 0.11) * 14 + Math.sin(x * 0.37) * 8 - (x % 40 < 8 ? 18 : 0));
  g.lineTo(256, 320); g.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
