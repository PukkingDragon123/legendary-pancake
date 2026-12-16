// [flight27] Moonlit mist for the bedtime flight: one soft sheet laid over the woods a little under the tree tops, so
// the crowns stand up out of it. It lies thickest in the valleys and hollows (lower than the ground round about),
// thins away on the hill crests, drifts slowly in two layers of noise, fades out close to the camera (no hard sheet
// under your owl) and melts into the distance fog. One draw call; the noise is a few octaves in the fragment shader.
import * as THREE from 'three';
import { HALF } from './layout.ts';
import { outerY } from './terrain.ts';

const VS = /* glsl */ `
attribute float aValley;
varying float vValley; varying vec3 vW;
#include <fog_pars_vertex>
void main() {
  vValley = aValley;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vec4 mvPosition = viewMatrix * w;
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const FS = /* glsl */ `
uniform vec3 uCol; uniform float uTime; uniform float uAlpha; uniform vec3 uCam;
varying float vValley; varying vec3 vW;
#include <fog_pars_fragment>
float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y); }
float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += vn(p) * a; p = p * 2.07 + 13.7; a *= 0.5; } return v; }
void main() {
  vec2 p = vW.xz;
  // none close to the camera: the mist lies in the distance, over the far hollows (and costs nothing elsewhere)
  float d = distance(uCam.xz, p);
  float near = smoothstep(30.0, 95.0, d) * vValley;
  if (near < 0.01) discard;
  float a = fbm(p / 46.0 + vec2(uTime * 0.011, uTime * 0.006));
  float b = fbm(p / 17.0 - vec2(uTime * 0.017, -uTime * 0.009) + 5.3);
  float m = smoothstep(0.46, 0.86, a * 0.72 + b * 0.36) * near;
  gl_FragColor = vec4(uCol * (0.94 + b * 0.12), m * uAlpha);
  #include <fog_fragment>
}`;

export class NightMist {
  readonly mesh: THREE.Mesh;
  private mat: THREE.ShaderMaterial;

  constructor() {
    // a polar grid from the clearing's edge out past the far woods
    const R0 = HALF + 2, R1 = 300, rings = 46, segs = 120;
    const pos: number[] = [], val: number[] = [], idx: number[] = [];
    const ground = (x: number, z: number) => outerY(x, z);
    for (let k = 0; k <= rings; k++) {
      const r = R0 + (R1 - R0) * Math.pow(k / rings, 1.5);
      for (let i = 0; i < segs; i++) {
        const a = (i / segs) * Math.PI * 2, x = Math.sin(a) * r, z = Math.cos(a) * r;
        const y = ground(x, z);
        // the ground round about, to find the hollows
        let around = 0;
        for (let j = 0; j < 6; j++) { const b = (j / 6) * Math.PI * 2; around += ground(x + Math.sin(b) * 16, z + Math.cos(b) * 16); }
        around /= 6;
        around = (around * 6 + y) / 7;
        const hollow = Math.max(0.35, Math.min(1, 0.7 + (around - y) * 0.4));
        // level over the lie of the land, so it pools in the hollows (over the trees there) and the crowns on the
        // rises stand up out of it; a touch higher in the far woods (their trees are taller)
        pos.push(x, around + 5.9 + Math.min(3.5, r * 0.014), z);
        // the sheet fades in from the clearing's edge
        val.push(hollow * Math.min(1, (r - R0) / 14));
        if (k < rings) { const a0 = k * segs + i, b0 = k * segs + ((i + 1) % segs); idx.push(a0, b0, b0 + segs, a0, b0 + segs, a0 + segs); }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aValley', new THREE.Float32BufferAttribute(val, 1));
    g.setIndex(idx);
    g.computeBoundingSphere();
    this.mat = new THREE.ShaderMaterial({
      vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide,
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uCol: { value: new THREE.Color(0x9fb4e0) }, uTime: { value: 0 }, uAlpha: { value: 0.4 }, uCam: { value: new THREE.Vector3() } }]),
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.name = 'flight:mist';
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
  }

  /** the mist's colour: the night fog brightened by the moon */
  setLight(fog: THREE.Color, moon: THREE.Color) {
    (this.mat.uniforms.uCol.value as THREE.Color).copy(fog).lerp(moon, 0.12); // the haze itself, a breath lighter: a veil, never a floor
  }

  update(t: number, cam: THREE.Vector3) {
    this.mat.uniforms.uTime.value = t;
    (this.mat.uniforms.uCam.value as THREE.Vector3).copy(cam);
  }

  dispose() {
    this.mesh.removeFromParent();
    this.mesh.geometry.dispose();
    this.mat.dispose();
  }
}
