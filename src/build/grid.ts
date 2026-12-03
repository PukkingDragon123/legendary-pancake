// The blueprint grid drawn on the floor in build mode: chalk lines on every cell, a heavier line
// every two, the room's edge, hatching over fixed fittings (ladders, hatches, the door), and the
// footprint of whatever is being moved in green (fits) or red (doesn't).
// [fix25] Drawn analytically in a shader (anti-aliased lines at any distance and angle) instead of a 1-texel-per-px
// texture shown with nearest filtering, which made the lines and the room's edge break into pixel stairs.
import * as THREE from 'three';
import { PX } from '../gfx/box.ts';
import { CELL, cellKey, floorCells, FLOOR_Y, GN, R_IN, type FloorId } from '../world/house/plan.ts';

const N = GN * 2 * CELL; // house px across
const M = GN * 2; // cells across

const VERT = /* glsl */ `
varying vec2 vP;
void main() {
  vP = vec2(position.x, position.z) / ${PX.toFixed(6)};
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const FRAG = /* glsl */ `
uniform sampler2D uMask;
uniform float uOpacity;
uniform vec4 uFoot;   // x, z, w, d in cells (w = 0: none)
uniform float uFootOk;
varying vec2 vP;
vec3 lin(vec3 c) { return pow(c / 255.0, vec3(2.2)); }
// coverage of a line of half-width hw (in px) at distance d (in px), anti-aliased over one screen pixel
float lineAt(float d, float hw, float fw) { return 1.0 - smoothstep(hw - fw * 0.5, hw + fw * 0.5, d); }
void main() {
  vec2 p = vP;
  float r = length(p), fr = max(fwidth(r), 1e-4);
  vec2 fp = max(fwidth(p), vec2(1e-4));
  float rim = ${(R_IN - 1).toFixed(2)};
  // the room's edge
  float edge = lineAt(abs(r - rim), 0.75, fr);
  vec4 col = vec4(0.0);
  if (r < rim + fr) {
    vec2 c = floor(p / ${CELL.toFixed(1)});
    float inCell = texture2D(uMask, (c + ${GN.toFixed(1)} + 0.5) / ${M.toFixed(1)}).r;
    if (inCell > 0.5) {
      // chalk lines on every cell edge, heavier every two
      vec2 l = p - c * ${CELL.toFixed(1)};
      vec2 dl = min(l, ${CELL.toFixed(1)} - l);
      float minor = max(lineAt(dl.x, 0.5, fp.x), lineAt(dl.y, 0.5, fp.y));
      vec2 l2 = mod(p, ${(CELL * 2).toFixed(1)});
      vec2 d2 = min(l2, ${(CELL * 2).toFixed(1)} - l2);
      float major = max(lineAt(d2.x, 0.6, fp.x), lineAt(d2.y, 0.6, fp.y));
      float a = mix(52.0, 105.0, minor);
      a = mix(a, 190.0, major);
      col = vec4(mix(lin(vec3(70.0, 89.0, 106.0)), lin(vec3(244.0, 238.0, 221.0)), max(minor, major)), a / 255.0);
    } else {
      // fixed fittings: fine diagonal hatching
      float s = p.x + p.y, fs = max(fwidth(s), 1e-4);
      float h = lineAt(abs(mod(s, 5.0) - 2.5), 0.55, fs);
      col = vec4(mix(lin(vec3(46.0, 43.0, 36.0)), lin(vec3(220.0, 200.0, 160.0)), h), mix(60.0, 120.0, h) / 255.0);
    }
    // the footprint of what is being moved
    if (uFoot.z > 0.0) {
      vec2 lo = uFoot.xy * ${CELL.toFixed(1)}, hi = (uFoot.xy + uFoot.zw) * ${CELL.toFixed(1)};
      vec2 q = min(p - lo, hi - p);
      float inside = step(0.0, min(q.x, q.y));
      float rimF = inside * max(lineAt(q.x, 0.9, fp.x) * step(0.0, q.y), lineAt(q.y, 0.9, fp.y) * step(0.0, q.x));
      vec3 fc = uFootOk > 0.5 ? lin(vec3(167.0, 196.0, 120.0)) : lin(vec3(214.0, 122.0, 104.0));
      float fa = mix(0.4, 0.94, rimF) * inside;
      col = vec4(mix(col.rgb, fc, fa), max(col.a, fa));
    }
    col *= step(r, rim);
  }
  col = vec4(mix(col.rgb, lin(vec3(244.0, 238.0, 221.0)), edge), max(col.a, edge * 0.92));
  gl_FragColor = vec4(col.rgb, col.a * uOpacity);
  #include <colorspace_fragment>
}`;

export class BlueprintGrid {
  readonly mesh: THREE.Mesh;
  private mask: THREE.DataTexture;
  private data: Uint8Array<ArrayBuffer>;
  private fid: FloorId = 'f1';
  private mat: THREE.ShaderMaterial;
  private k = 0;

  constructor() {
    this.data = new Uint8Array(M * M * 4);
    this.mask = new THREE.DataTexture(this.data, M, M, THREE.RGBAFormat);
    this.mask.magFilter = this.mask.minFilter = THREE.NearestFilter;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uMask: { value: this.mask }, uOpacity: { value: 0 }, uFoot: { value: new THREE.Vector4() }, uFootOk: { value: 1 } },
      vertexShader: VERT, fragmentShader: FRAG, transparent: true, depthWrite: false, toneMapped: false,
    });
    const g = new THREE.PlaneGeometry(N * PX, N * PX);
    g.rotateX(-Math.PI / 2);
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.renderOrder = 3;
    this.mesh.name = 'blueprint-grid';
    this.paintBase('f1');
  }

  /** Mark which cells of a floor can be built on. */
  paintBase(fid: FloorId) {
    this.fid = fid;
    const cells = floorCells(fid);
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) {
      const on = cells.has(cellKey(i - GN, j - GN)) ? 255 : 0, k = (j * M + i) * 4;
      this.data[k] = on; this.data[k + 1] = on; this.data[k + 2] = on; this.data[k + 3] = 255;
    }
    this.mask.needsUpdate = true;
    this.mesh.position.set(0, (FLOOR_Y[fid] + 0.35) * PX, 0);
  }

  /** Show a footprint (cells) over the grid; null clears it. */
  footprint(rect: { x: number; z: number; w: number; d: number } | null, ok = true) {
    const u = this.mat.uniforms;
    if (rect) (u.uFoot.value as THREE.Vector4).set(rect.x, rect.z, rect.w, rect.d);
    else (u.uFoot.value as THREE.Vector4).set(0, 0, 0, 0);
    u.uFootOk.value = ok ? 1 : 0;
  }

  get floor() { return this.fid; }
  /** fade the grid in/out (0..1 target), called every frame */
  fade(target: number, dt: number) { this.k += (target - this.k) * Math.min(1, dt * 6); this.mat.uniforms.uOpacity.value = this.k; this.mesh.visible = this.k > 0.01; }
}
