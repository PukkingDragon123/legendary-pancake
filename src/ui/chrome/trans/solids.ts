// The transitions made of things in front of the screen: the screen itself as a page that turns over, walnut
// shutters, velvet curtains, a steel iris, walnut tiles carrying the old and the new screen, and a brass clock hand
// over an enamel dial. Wood, paper and velvet are the interface's own scanned materials (ui/real/tex.ts).
import * as THREE from 'three';
import { cloth } from '../paint3d.ts';
import { texCanvas, type TexName } from '../../real/tex.ts';
import { brass, clamp01, done, ease, hh, hide, hvAt, hwAt, instanced, type Kit, patch, place, rig, type Set3D, smooth, TAU } from './kit.ts';
import { passPose, passSet, screenPass, SCREEN_LIB } from './screen.ts';

const easeOut = (x: number) => 1 - (1 - clamp01(x)) ** 3;
const photos = new Map<string, THREE.Texture>();
/** one of the interface's scanned tiles as a repeating texture (a plain painted stand-in until they are loaded) */
function photo(n: TexName, tint?: string, fb = '#7a5236'): THREE.Texture {
  const key = n + (tint ?? '');
  const have = photos.get(key);
  if (have) return have;
  let c: HTMLCanvasElement | null = texCanvas(n, tint);
  if (!c) {
    c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d')!; g.fillStyle = tint ?? fb; g.fillRect(0, 0, 64, 64);
    for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(0,0,0,${0.05 + hh(i, 2) * 0.08})`; g.fillRect(0, hh(i, 1) * 64, 64, 1 + hh(i, 3) * 2); }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  if (texCanvas(n, tint)) photos.set(key, t);
  return t;
}
const shotU = (k: Kit) => ({ tOld: k.shots.tOld, tNew: k.shots.tNew, uHasOld: k.shots.uHasOld, uHasNew: k.shots.uHasNew, uRes: k.shots.uRes, tNoise: k.shots.tNoise });
const LIGHT = /* glsl */ `
float lum(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
const vec3 KEY = vec3(-0.45, 0.55, 0.70);
/** light relative to a flat sheet facing the camera (1 = as the screen looks) */
float rel(vec3 N){ vec3 L = normalize(KEY); return (0.32 + 0.68 * max(dot(N, L), 0.0)) / (0.32 + 0.68 * L.z); }
`;

// ------------------------------------------------------------------ page: the screen turns over as a paper leaf

export function page(k: Kit): Set3D {
  const scene = new THREE.Scene();
  const D = 10;
  const u = {
    ...shotU(k), uLine: { value: 0 }, uN: { value: new THREE.Vector2(1, 0) }, uRho: { value: 0.5 }, uHalf: { value: new THREE.Vector2(1, 1) },
    uFade: { value: 1 }, tPaper: { value: photo('paper', undefined, '#efe6d2') },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: u, side: THREE.DoubleSide, transparent: true, toneMapped: false, depthWrite: true, depthTest: true,
    vertexShader: /* glsl */ `
uniform float uLine; uniform vec2 uN; uniform float uRho; uniform vec2 uHalf;
varying vec2 vUv; varying vec3 vPos; varying float vCurl;
void main(){
  vec2 P = position.xy * 2.0 * uHalf;
  float s = dot(P, uN) - uLine;
  vec3 Q = vec3(P, 0.0); float cu = 0.0;
  if (s > 0.0) {
    vec2 base = P - uN * s; float th = s / uRho;
    if (th < 3.14159265) { Q.xy = base + uN * uRho * sin(th); Q.z = uRho * (1.0 - cos(th)); }
    else { Q.xy = base - uN * (s - 3.14159265 * uRho); Q.z = 2.0 * uRho; }
    cu = min(th / 3.14159265, 1.0);
  }
  vUv = uv; vCurl = cu;
  vec4 mv = modelViewMatrix * vec4(Q, 1.0); vPos = mv.xyz;
  gl_Position = projectionMatrix * mv;
}`,
    fragmentShader: /* glsl */ `
uniform sampler2D tOld; uniform float uHasOld; uniform sampler2D tPaper; uniform float uFade; uniform vec2 uHalf;
varying vec2 vUv; varying vec3 vPos; varying float vCurl;
${LIGHT}
void main(){
  vec3 N = normalize(cross(dFdx(vPos), dFdy(vPos)));
  vec3 V = normalize(-vPos);
  if (dot(N, V) < 0.0) N = -N;
  float sh = rel(N);
  float bend = smoothstep(0.0, 0.12, vCurl);
  vec3 col; float a = 1.0;
  if (gl_FrontFacing) {
    vec3 s = uHasOld > 0.5 ? texture2D(tOld, vUv).rgb : vec3(0.72, 0.68, 0.6);
    col = s * mix(1.0, sh, bend) * (1.0 - 0.22 * sin(vCurl * 3.14159) * bend);
    a = max(uFade, bend);
  } else {
    // the back: laid paper, the print showing through it mirrored, light coming through where it bends
    vec3 pap = texture2D(tPaper, vUv * vec2(uHalf.x / uHalf.y, 1.0) * 1.6).rgb * vec3(1.02, 0.99, 0.93);
    vec3 thru = uHasOld > 0.5 ? texture2D(tOld, vUv, 2.5).rgb : vec3(0.8);
    pap *= 1.0 - 0.16 * (1.0 - lum(thru));
    vec3 L = normalize(KEY);
    float spec = pow(max(dot(reflect(-L, N), V), 0.0), 16.0) * 0.08;
    float glow = (1.0 - max(dot(N, V), 0.0)) * 0.25;
    col = pap * (0.2 + 0.82 * sh) + vec3(1.0, 0.92, 0.78) * (spec + glow * 0.3);
    // the roll: darker deep in the bend where it turns from the light, a soft occlusion along the fold
    float roll = sin(vCurl * 3.14159);
    col *= (0.62 + 0.38 * smoothstep(0.15, 0.95, vCurl)) * (1.0 - 0.18 * roll * roll);
  }
  gl_FragColor = vec4(col, a);
  #include <colorspace_fragment>
}`,
  });
  const leaf = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 56, 84), mat);
  leaf.frustumCulled = false;
  leaf.position.z = -D;
  // under the leaf: the shadow it throws (and, while covering, the dark gap under its lifted corner)
  const under = screenPass(k, /* glsl */ `
    vec2 P = (uv - 0.5) * 2.0 * uHalf;
    float s = dot(P, uN) - uLine;
    float rev = smoothstep(uRho * 0.9, uRho * 1.1, s);
    float sh = exp(-max(0.0, s - uRho) / (uRho * 1.4 + 0.05));
    if (T < 1.0) { col = oldAt(uv, 1.5) * (0.16 + 0.1 * (1.0 - sh)); a = rev; }
    else { float k0 = 1.0 - smoothstep(1.0, 1.15, T); col = vec3(0.02, 0.012, 0.004); a = rev * mix(0.62 * sh + 0.06, 0.84, k0); }`, {
    uniforms: { uLine: u.uLine, uN: u.uN, uRho: u.uRho, uHalf: u.uHalf },
    head: 'uniform float uLine; uniform vec2 uN; uniform float uRho; uniform vec2 uHalf;',
  });
  scene.add(under, leaf);
  return {
    scene, px: 1.5,
    pose(T, time) {
      passPose(under, k, T, time);
      const hw = hwAt(k, D), hv = hvAt(k, D);
      u.uHalf.value.set(hw, hv);
      const n = u.uN.value.set(k.run.rev ? -1 : 1, -0.3).normalize();
      const smax = hw * Math.abs(n.x) + hv * Math.abs(n.y);
      const m = Math.min(hw, hv), lift = 0.42 * hw * Math.abs(n.x) + 0.1 * m;
      let line: number, prog: number;
      if (T < 1) { const e = ease(T); line = smax - e * lift; prog = e * 0.12; }
      else {
        const e = ease((T - 1) * 1.02);
        const rhoMax = 0.2 * m;
        line = smax - lift - e * (2 * smax - lift + Math.PI * rhoMax + 0.3);
        prog = 0.12 + e * 0.88;
      }
      if (T > 0.995 && T < 1.005) line += Math.sin(time * 2.2) * 0.012 * hw; // breathing while it waits for the turn
      u.uLine.value = line;
      u.uRho.value = m * (0.07 + 0.13 * Math.sin(Math.PI * Math.min(1, prog * 1.05)) + 0.04 * prog);
      u.uFade.value = T < 1 ? smooth(T / 0.3) : 1;
    },
  };
}

// ------------------------------------------------------------------ shutters: walnut louvred shutters on brass hinges

export function shutters(k: Kit): Set3D {
  const scene = new THREE.Scene();
  rig(scene, k, { key: 0xffe2b8, keyI: 2.4, fill: 0.85, rimI: 0.9 });
  const D = 6;
  const wood = new THREE.MeshStandardMaterial({ map: photo('walnut'), roughness: 0.48, metalness: 0, envMap: k.env, envMapIntensity: 0.45 });
  const MAXP = 220;
  const pieces = instanced(new THREE.BoxGeometry(1, 1, 1), wood, MAXP);
  const metal = brass(k, 0.26);
  const hinges = instanced(new THREE.CylinderGeometry(1, 1, 1, 16), metal, 8);
  const knobs = instanced(new THREE.SphereGeometry(1, 20, 14), metal, 2);
  // behind the louvres: the world outside, bright and soft (the old place while closing, the new one while opening)
  const backU = { uSide: { value: 0 }, uLight: { value: 1 } };
  const backMat = new THREE.ShaderMaterial({
    uniforms: { ...shotU(k), ...backU },
    vertexShader: 'void main(){ gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: /* glsl */ `${SCREEN_LIB}
uniform float uSide; uniform float uLight;
void main(){ vec2 uv = gl_FragCoord.xy / uRes; vec3 s = uSide < 0.5 ? blurOld(uv, 3.5) : blurNew(uv, 3.5);
  gl_FragColor = vec4(s * 1.25 * uLight + vec3(0.25, 0.18, 0.1) * uLight, 1.0);
  #include <colorspace_fragment>
}`,
    toneMapped: false,
  });
  const backs = [new THREE.Mesh(new THREE.PlaneGeometry(1, 1), backMat), new THREE.Mesh(new THREE.PlaneGeometry(1, 1), backMat)];
  for (const b of backs) { b.matrixAutoUpdate = false; b.frustumCulled = false; scene.add(b); }
  // the shadow the leaves throw on the screen as they swing in
  const shadowU = { uEL: { value: -1 }, uER: { value: 2 }, uK: { value: 0 } };
  const shade = screenPass(k, /* glsl */ `
    float dl = uv.x - uEL, dr = uER - uv.x;
    float s = (step(0.0, dl) * exp(-dl * 9.0) + step(0.0, dr) * exp(-dr * 9.0)) * uK;
    col = vec3(0.03, 0.015, 0.0); a = clamp(s, 0.0, 0.7);`, { uniforms: shadowU, head: 'uniform float uEL; uniform float uER; uniform float uK;' });
  scene.add(shade, pieces, hinges, knobs);
  let local: { m: THREE.Matrix4; leaf: number }[] = [];
  let aspect = 0;
  const build = (hw: number, hv: number) => {
    local = [];
    const H = hv * 2 + 0.3, W = hw + 0.012, st = Math.min(0.16, W * 0.12), rl = 0.17, dp = 0.07;
    for (let leaf = 0; leaf < 2; leaf++) {
      const sx = leaf === 0 ? 1 : -1; // the leaf runs from its hinge towards the middle
      const add = (x: number, y: number, z: number, w: number, h: number, d: number, rx = 0) => {
        const m = new THREE.Matrix4().compose(new THREE.Vector3(sx * x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, 0)), new THREE.Vector3(w, h, d));
        local.push({ m, leaf });
      };
      add(st / 2, 0, 0, st, H, dp); add(W - st / 2, 0, 0, st, H, dp); // stiles
      add(W / 2, H / 2 - rl / 2, 0, W - st * 2, rl, dp); add(W / 2, -H / 2 + rl / 2, 0, W - st * 2, rl, dp); add(W / 2, 0, 0, W - st * 2, rl * 0.8, dp); // rails
      const pitch = Math.max(0.12, Math.min(0.16, H / 34)), bay = H / 2 - rl * 1.4;
      for (const side of [1, -1]) {
        const n = Math.floor(bay / pitch);
        for (let i = 0; i < n; i++) {
          const y = side * (rl * 0.55 + (i + 0.5) * (bay / n));
          add(W / 2, y, -0.005, W - st * 2 + 0.01, pitch * 1.28, 0.022, -0.78);
        }
      }
    }
  };
  const hingeM = [new THREE.Matrix4(), new THREE.Matrix4()], tmp = new THREE.Matrix4(), v = new THREE.Vector3(), Q0 = new THREE.Quaternion(), S = new THREE.Vector3();
  const backLocal = [new THREE.Matrix4(), new THREE.Matrix4()];
  const ang = (e: number, open: boolean) => {
    // a heavy leaf: eased, with a small rebound as it meets its stop
    const c = ease(e);
    return open ? c : 1 - c + Math.sin(Math.PI * clamp01((e - 0.78) / 0.22)) * 0.035;
  };
  return {
    scene, px: 1.5,
    game: (T, f) => { f.night = 0.25 * (T < 1 ? ease(T) : 1 - ease(T - 1)); },
    pose(T, time) {
      passPose(shade, k, T, time);
      const hw = hwAt(k, D), hv = hvAt(k, D);
      if (k.cam.aspect !== aspect) { aspect = k.cam.aspect; build(hw, hv); }
      const W = hw + 0.012, H = hv * 2 + 0.3;
      const OPEN = 1.85;
      const th = [0, 0];
      for (let leaf = 0; leaf < 2; leaf++) {
        const lag = leaf === (k.run.rev ? 0 : 1) ? 0.1 : 0;
        const e = T < 1 ? clamp01((T - lag) / 0.9) : clamp01((T - 1 - lag) / 0.9);
        th[leaf] = OPEN * (T < 1 ? ang(e, false) : ang(e, true));
        const sx = leaf === 0 ? 1 : -1;
        hingeM[leaf].makeRotationY(-sx * th[leaf]).setPosition(-sx * hw, 0, -D);
        backLocal[leaf].compose(v.set(sx * W / 2, 0, -0.03), Q0, S.set(W - 0.05, H - 0.1, 1));
        backs[leaf].matrix.multiplyMatrices(hingeM[leaf], backLocal[leaf]);
        backs[leaf].matrixWorldNeedsUpdate = true;
      }
      let i = 0;
      for (const p of local) { if (i >= MAXP) break; pieces.setMatrixAt(i++, tmp.multiplyMatrices(hingeM[p.leaf], p.m)); }
      for (; i < MAXP; i++) hide(pieces, i);
      // three hinges a leaf on its outer edge, a knob on each inner stile
      let j = 0;
      for (let leaf = 0; leaf < 2; leaf++) {
        const sx = leaf === 0 ? 1 : -1;
        for (const y of [-0.78, 0, 0.78]) {
          tmp.compose(v.set(0, y * hv, 0.045), Q0, S.set(0.05, 0.42, 0.05));
          hinges.setMatrixAt(j++, tmp.premultiply(hingeM[leaf]));
        }
        tmp.compose(v.set(sx * (W - 0.09), 0, 0.075), Q0, S.set(0.055, 0.055, 0.04));
        knobs.setMatrixAt(leaf, tmp.premultiply(hingeM[leaf]));
      }
      hide(hinges, 6); hide(hinges, 7);
      done(pieces, hinges, knobs);
      backU.uSide.value = T < 1 ? 0 : 1;
      // the inner edges on screen (for the shadow ahead of them)
      const edge = (leaf: number) => {
        const sx = leaf === 0 ? 1 : -1;
        v.set(sx * W, 0, 0).applyMatrix4(hingeM[leaf]).project(k.cam);
        return (v.x + 1) / 2;
      };
      const cl = Math.min(th[0], th[1]);
      shadowU.uEL.value = th[0] < 1.5 ? edge(0) : -1; shadowU.uER.value = th[1] < 1.5 ? edge(1) : 2;
      shadowU.uK.value = 0.55 * smooth((OPEN - cl) / OPEN);
    },
  };
}

// ------------------------------------------------------------------ curtain: velvet drawn on a brass rail

/** a soft shadow strip: black, darkest along its left edge (uv.x = 0), fading to the right */
function strip(k0 = 0.45): THREE.Mesh & { material: THREE.ShaderMaterial } {
  const mat = new THREE.ShaderMaterial({
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: 'uniform float uK; varying vec2 vUv; void main(){ float e = 1.0 - vUv.x; float y = smoothstep(0.0, 0.08, vUv.y) * smoothstep(1.0, 0.92, vUv.y); gl_FragColor = vec4(0.06, 0.03, 0.0, e * e * uK * y); }',
    uniforms: { uK: { value: k0 } }, transparent: true, depthWrite: false, toneMapped: false,
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat) as THREE.Mesh & { material: THREE.ShaderMaterial };
  m.frustumCulled = false;
  return m;
}
function setStrip(m: THREE.Mesh, x: number, y: number, z: number, a: number, w: number, h: number) {
  m.position.set(x + Math.cos(a) * w / 2, y + Math.sin(a) * w / 2, z);
  m.rotation.set(0, 0, a);
  m.scale.set(w, h, 1);
}

export function curtain(k: Kit): Set3D {
  const scene = new THREE.Scene();
  rig(scene, k, { key: 0xffd8a8, keyI: 2.8, fill: 0.55, rimI: 1.8 });
  const D = 9;
  const vel = cloth('#74182c', 'velvet', 6);
  vel.map.repeat.set(2, 3);
  const mk = (side: number) => {
    const u = { uX0: { value: 0 }, uW: { value: 1 }, uA: { value: 0.2 }, uNF: { value: 5.5 }, uLag: { value: 0 }, uTop: { value: 1 }, uH: { value: 2 }, uSide: { value: side }, uPh: { value: side > 0 ? 0 : 1.3 } };
    const mat = new THREE.MeshLambertMaterial({ map: vel.map });
    patch(mat, 'velvet', (s) => {
      Object.assign(s.uniforms, u);
      s.vertexShader = s.vertexShader
        .replace('#include <common>', `#include <common>
uniform float uX0; uniform float uW; uniform float uA; uniform float uNF; uniform float uLag; uniform float uTop; uniform float uH; uniform float uSide; uniform float uPh;
varying float vFold;
void drape(vec3 pos, out vec3 P, out vec3 N){
  float u = uSide > 0.0 ? pos.x + 0.5 : 0.5 - pos.x, v = 0.5 - pos.y;
  float ph = u * uNF * 6.2832 + uPh + 0.9 * sin(u * 9.1 + uPh * 3.0) + v * 0.5;
  float A = uA * (0.75 + 0.5 * v) * (0.6 + 0.4 * smoothstep(0.0, 0.08, u));
  float x = uX0 + uSide * (u * uW + uLag * v * v * u);
  P = vec3(x, uTop - v * uH, A * sin(ph));
  float dzdu = A * (uNF * 6.2832 + 0.9 * 9.1 * cos(u * 9.1 + uPh * 3.0)) * cos(ph);
  N = normalize(vec3(-uSide * dzdu / max(0.01, uW), 0.12 * cos(ph), 1.0));
  vFold = sin(ph);
}`)
        .replace('#include <beginnormal_vertex>', 'vec3 cP, cN; drape(position, cP, cN); vec3 objectNormal = cN;')
        .replace('#include <begin_vertex>', 'vec3 transformed = cP;');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vFold;')
        .replace('#include <map_fragment>', '#include <map_fragment>\n  diffuseColor.rgb = mix(vec3(0.13, 0.012, 0.022), diffuseColor.rgb, 0.4) * (0.5 + 0.5 * smoothstep(-1.0, 0.9, vFold));')
        .replace('#include <opaque_fragment>', `{ float g = 1.0 - abs(normal.z); outgoingLight += vec3(0.6, 0.16, 0.2) * pow(g, 2.5) * 0.22 + diffuseColor.rgb * pow(g, 4.0) * 0.5; }
#include <opaque_fragment>`);
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 64, 12), mat);
    m.frustumCulled = false;
    return { m, u };
  };
  const L = mk(1), Rt = mk(-1);
  scene.add(L.m, Rt.m);
  const rail = new THREE.Group();
  const br = brass(k, 0.28);
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 14), br); bar.rotation.z = Math.PI / 2;
  const fin = new THREE.SphereGeometry(1, 16, 12);
  const f1 = new THREE.Mesh(fin, br), f2 = new THREE.Mesh(fin, br);
  rail.add(bar, f1, f2);
  const nR = 9;
  const rings = instanced(new THREE.TorusGeometry(1, 0.22, 6, 16), br, nR * 2);
  scene.add(rail, rings);
  const shL = strip(0.5), shR = strip(0.5);
  scene.add(shL, shR);
  return {
    scene,
    game: (T, f) => { f.night = 0.35 * (T < 1 ? ease(T) : 1 - ease(T - 1)); },
    pose(T) {
      const hw = hwAt(k, D), hv = hvAt(k, D);
      const cov = (t: number) => (t < 1 ? ease(t) : 1 - ease(t - 1));
      const c = cov(T), vel0 = (cov(T + 0.01) - cov(T - 0.01)) / 0.02;
      // the rail drops in first and lifts away last
      const railIn = T < 1 ? smooth(T / 0.25) : 1 - smooth((T - 1.75) / 0.25);
      const railY = hv - 0.26 + (1 - railIn) * 0.9, rr = Math.min(hw, hv) * 0.016 + 0.03;
      rail.position.set(0, railY, -D + 0.35);
      bar.scale.set(rr, hw * 2.4, rr);
      f1.position.set(-hw * 1.2, 0, 0); f2.position.set(hw * 1.2, 0, 0); f1.scale.setScalar(rr * 2.2); f2.scale.setScalar(rr * 2.2);
      const edge = hw + 0.3, full = edge + 0.18;
      const stack = Math.min(hw, hv) * 0.2;
      const w = stack + (full - stack) * c;
      const A0 = full / 5.5;
      const amp = Math.sqrt(Math.max(0, A0 * A0 * 1.5 - (w / 5.5) * (w / 5.5))) * 0.55 + 0.07;
      for (const [P, side, z] of [[L, 1, 0.02], [Rt, -1, 0]] as const) {
        P.u.uX0.value = -side * edge; P.u.uW.value = w; P.u.uA.value = amp; P.u.uLag.value = -vel0 * 0.18 * side * side;
        P.u.uTop.value = railY + 0.25; P.u.uH.value = railY + 0.25 + hv + 0.4;
        P.m.position.set(0, 0, -D + z);
      }
      for (let i = 0; i < nR * 2; i++) {
        const side = i < nR ? 1 : -1, j = i % nR, uu = (j + 0.2) / nR;
        place(rings, i, -side * edge + side * uu * w, railY, -D + 0.35, 0, Math.PI / 2, 0, rr * 2.6);
      }
      done(rings);
      rail.visible = rings.visible = railIn > 0.001;
      // the leading edges shadow the screen beyond them
      const lx = -edge + w, k0 = 0.32 * Math.min(1, c * 5) * (c < 0.98 ? 1 : 0);
      setStrip(shL, lx - 0.1, 0, -D - 0.25, 0, 1.4, hv * 2.4); shL.material.uniforms.uK.value = k0;
      setStrip(shR, -lx + 0.1, 0, -D - 0.25, Math.PI, 1.4, hv * 2.4); shR.material.uniforms.uK.value = k0;
    },
  };
}

// ------------------------------------------------------------------ iris: brushed steel blades closing over the frame

export function iris(k: Kit): Set3D {
  return passSet(k, /* glsl */ `
    float cl = T < 1.0 ? ease(T) : 1.0 - ease((T - 1.0) / 0.95);
    float far = length(vec2(max(c.x + uAspect * 0.5, uAspect * 0.5 - c.x), max(c.y + 0.5, 0.5 - c.y)));
    float r = mix(far * 1.08, -0.02, cl);
    vec2 d = p - c; float rho = length(d);
    float rot = cl * 1.1 + (T < 1.0 ? 0.0 : 0.0);
    float best = -1e9, second = -1e9; float bi = 0.0;
    for (int i = 0; i < 9; i++) {
      float ph = float(i) / 9.0 * TAU + rot + rho * 1.6;
      vec2 u = vec2(cos(ph), sin(ph));
      float di = dot(d, u) - r;
      if (di > best) { second = best; best = di; bi = float(i); } else if (di > second) second = di;
    }
    if (best <= 0.0) {
      // the frame through the aperture, with the blades' soft shadow round its edge
      col = vec3(0.0); a = (1.0 - smoothstep(0.0, 0.05, -best)) * 0.5 * smoothstep(0.0, 0.05, cl);
    } else {
      // a blade: dark blued steel brushed along its length, a polished brass leading edge, seams in shadow
      float ph = bi / 9.0 * TAU + rot + rho * 1.6;
      vec2 u = vec2(cos(ph), sin(ph)), t = vec2(-u.y, u.x);
      float along = dot(d, t), across = best;
      float brush = fbmA(vec2(along * 0.6, across * 40.0 + bi * 3.1)) * 0.5 + fbmB(vec2(along * 2.0, across * 140.0)) * 0.5;
      float sheen = pow(0.5 + 0.5 * cos(atan(t.y, t.x) * 2.0 - 1.9), 3.0);
      vec3 steel = mix(vec3(0.020, 0.024, 0.032), vec3(0.11, 0.12, 0.14), sheen) * (0.75 + 0.5 * brush);
      steel += vec3(0.25, 0.27, 0.3) * pow(sheen, 6.0) * (0.4 + 0.6 * brush) * 0.5;
      float edge = 1.0 - smoothstep(0.004, 0.012, across);
      vec3 gold = vec3(0.95, 0.66, 0.28) * (0.5 + 0.7 * pow(0.5 + 0.5 * cos(atan(u.y, u.x) - 2.2), 2.0));
      vec3 bc = mix(steel, gold, edge * 0.85);
      float seam = 1.0 - smoothstep(0.0, 0.012, best - second);
      bc *= 1.0 - 0.55 * seam;
      bc *= 1.0 - 0.35 * smoothstep(0.03, 0.0, across) * (1.0 - edge);
      col = bc; a = 1.0;
      // the blades come in over the screen as a ring, softly shadowed at their outer reach
      a *= smoothstep(0.0, 0.004, across);
    }`, {
    px: 1.5,
    game: (T, f) => { const c = T < 1 ? ease(T) : 1 - ease((T - 1) / 0.95); f.zoom = 0.22 * c; },
  });
}

// ------------------------------------------------------------------ mosaic: thick walnut tiles carrying the screen

export function mosaic(k: Kit): Set3D {
  const scene = new THREE.Scene();
  const D = 10, MAX = 320;
  const u = { ...shotU(k), uGrid: { value: new THREE.Vector2(6, 10) }, uSide: { value: 0 }, tWood: { value: photo('walnut') } };
  const geo = new THREE.BoxGeometry(1, 1, 1);
  const cell = new Float32Array(MAX * 2);
  geo.setAttribute('aCell', new THREE.InstancedBufferAttribute(cell, 2));
  const mat = new THREE.ShaderMaterial({
    uniforms: u, toneMapped: false,
    vertexShader: /* glsl */ `
attribute vec2 aCell;
varying vec3 vObjN; varying vec2 vFace; varying vec2 vCell; varying vec3 vN; varying vec3 vPos;
void main(){
  vObjN = normal; vFace = uv; vCell = aCell;
  mat4 mm = modelViewMatrix * instanceMatrix;
  vN = normalize(mat3(mm) * normal);
  vec4 mv = mm * vec4(position, 1.0); vPos = mv.xyz;
  gl_Position = projectionMatrix * mv;
}`,
    fragmentShader: /* glsl */ `
uniform sampler2D tOld; uniform sampler2D tNew; uniform float uHasOld; uniform float uHasNew; uniform vec2 uGrid; uniform float uSide; uniform sampler2D tWood;
varying vec3 vObjN; varying vec2 vFace; varying vec2 vCell; varying vec3 vN; varying vec3 vPos;
${LIGHT}
void main(){
  vec3 N = normalize(vN), V = normalize(-vPos), L = normalize(KEY);
  vec2 e = min(vFace, 1.0 - vFace); float bev = smoothstep(0.0, 0.05, min(e.x, e.y));
  vec3 col;
  if (vObjN.z > 0.5) {
    vec2 suv = (vCell + vFace) / uGrid;
    vec3 s = uSide < 0.5 ? (uHasOld > 0.5 ? texture2D(tOld, suv).rgb : vec3(0.5)) : (uHasNew > 0.5 ? texture2D(tNew, suv).rgb : vec3(0.5));
    col = s * rel(N) * (0.7 + 0.3 * bev);
  } else {
    vec2 wuv = (vCell + vec2(1.0 - vFace.x, vFace.y)) / uGrid * vec2(uGrid.x / uGrid.y, 1.0) * 1.3;
    vec3 w = texture2D(tWood, wuv).rgb;
    if (abs(vObjN.z) < 0.5) w *= 0.5;
    float dif = 0.28 + 0.9 * max(dot(N, L), 0.0);
    float sp = pow(max(dot(normalize(L + V), N), 0.0), 60.0) * 0.35;
    float fr = pow(1.0 - max(dot(N, V), 0.0), 4.0) * 0.25;
    col = w * dif * (0.6 + 0.4 * bev) + vec3(1.0, 0.9, 0.75) * (sp + fr) * bev + vec3(0.9, 0.7, 0.45) * (1.0 - bev) * max(dot(N, L), 0.0) * 0.12;
  }
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`,
  });
  const tiles = instanced(geo, mat, MAX);
  // the bed under a tile in flight: a dark recess
  const bed = screenPass(k, /* glsl */ `
    vec2 g = vec2(uv.x, 1.0 - uv.y) * uGrid; vec2 id = floor(g); vec2 f = fract(g);
    float dl = ((id.x + 0.5) / uGrid.x * 0.55 + (id.y + 0.5) / uGrid.y * 0.45);
    if (uRev > 0.5) dl = 1.0 - dl;
    dl *= 0.55;
    float fi = clamp((T - dl) / 0.45, 0.0, 1.0), fo = clamp((T - 1.0 - dl) / 0.45, 0.0, 1.0);
    float on = T < 1.0 ? step(0.0001, fi) : 1.0 - step(0.9999, fo);
    vec2 e = min(f, 1.0 - f); float ao = smoothstep(0.0, 0.3, min(e.x, e.y));
    col = vec3(0.016, 0.009, 0.005) * (0.5 + 0.5 * ao); a = on * 0.94;`, { uniforms: { uGrid: u.uGrid } , head: 'uniform vec2 uGrid;' });
  scene.add(bed, tiles);
  let cols = 0, rows = 0, aspect = 0;
  return {
    scene, px: 1.5,
    pose(T, time) {
      passPose(bed, k, T, time);
      const hw = hwAt(k, D), hv = hvAt(k, D);
      if (aspect !== k.cam.aspect) {
        aspect = k.cam.aspect;
        const t = Math.min(hw, hv) * 2 / 5.2;
        cols = Math.min(16, Math.max(3, Math.round((2 * hw) / t))); rows = Math.min(20, Math.max(3, Math.round((2 * hv) / t)));
        let i = 0;
        for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) { cell[i * 2] = c; cell[i * 2 + 1] = rows - 1 - r; i++; }
        (geo.attributes.aCell as THREE.InstancedBufferAttribute).needsUpdate = true;
        u.uGrid.value.set(cols, rows);
      }
      const cw = (2 * hw) / cols, ch = (2 * hv) / rows, dep = Math.min(cw, ch) * 0.16;
      u.uSide.value = T < 1 ? 0 : 1;
      let i = 0;
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        let dl = ((c + 0.5) / cols) * 0.55 + ((r + 0.5) / rows) * 0.45;
        if (k.run.rev) dl = 1 - dl;
        dl *= 0.55;
        const f = T < 1 ? clamp01((T - dl) / 0.45) : clamp01((T - 1 - dl) / 0.45);
        if ((T < 1 && f <= 0) || (T >= 1 && f >= 1) || i >= MAX) { hide(tiles, i++); continue; }
        const e = ease(f), ang = (T < 1 ? 0 : Math.PI) + Math.PI * e;
        const lift = Math.sin(Math.PI * e) * Math.min(cw, ch) * 0.75;
        place(tiles, i++, -hw + (c + 0.5) * cw, hv - (r + 0.5) * ch, -D - dep / 2 + lift, 0, ang, 0, cw, ch, dep);
      }
      tiles.count = Math.min(MAX, i);
      done(tiles);
    },
  };
}

// ------------------------------------------------------------------ clock: a brass hand sweeping a guilloche dial

function handGeo(): THREE.BufferGeometry {
  const sh: THREE.Shape[] = [];
  const poly = (pts: [number, number][]) => { const s = new THREE.Shape(); pts.forEach(([x, y], i) => (i ? s.lineTo(x, y) : s.moveTo(x, y))); s.closePath(); sh.push(s); };
  // shaft (tapered), a Breguet moon near the tip, the spear point, a counterweight and the boss
  poly([[-0.024, -0.16], [0.024, -0.16], [0.013, 0.74], [-0.013, 0.74]]);
  const ring = new THREE.Shape(); ring.absarc(0, 0.79, 0.068, 0, TAU, false);
  const hole = new THREE.Path(); hole.absarc(0, 0.79, 0.044, 0, TAU, true); ring.holes.push(hole); sh.push(ring);
  poly([[-0.026, 0.85], [0.026, 0.85], [0.0, 1.0]]);
  const cw = new THREE.Shape(); cw.absarc(0, -0.17, 0.058, 0, TAU, false); sh.push(cw);
  const boss = new THREE.Shape(); boss.absarc(0, 0, 0.055, 0, TAU, false); sh.push(boss);
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.012, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.006, bevelSegments: 3, curveSegments: 28 });
  g.computeVertexNormals();
  return g;
}

export function clock(k: Kit): Set3D {
  const D = 8;
  const hu = { uPhi: { value: 0 }, uLen: { value: 1 } };
  const set = passSet(k, /* glsl */ `
    float phi = uPhi;
    vec2 d = p - c; float r = length(d);
    float ang = atan(d.x, d.y); if (ang < 0.0) ang += TAU;
    if (uRev > 0.5) ang = TAU - ang;
    float aa = 1.5 / (uRes.y * max(r, 0.02));
    float swept = smoothstep(phi + aa, phi - aa, ang) * step(0.0005, phi);
    if (phi >= TAU - 0.0001) swept = 1.0;
    float Rd = 0.42 * min(uAspect, 1.0);
    vec3 g;
    vec3 GOLD = vec3(1.0, 0.70, 0.30);
    float lightA = 5.2;
    if (r < Rd) {
      // guilloche enamel: midnight blue, engine-turned waves, a radial sheen that swings with the light
      float th = atan(d.y, d.x);
      float sheen = pow(0.5 + 0.5 * cos(2.0 * (th - lightA)), 3.0);
      float wav = sin(r / Rd * 210.0 + sin(th * 24.0) * 2.4);
      g = vec3(0.006, 0.012, 0.05) * (0.55 + 1.6 * sheen) * (0.86 + 0.14 * wav) + vec3(0.04, 0.07, 0.2) * pow(sheen, 8.0) * 0.6;
      // minute track and hour batons, gilt
      float rr = r / Rd;
      float a60 = fract(th / TAU * 60.0 + 0.5) - 0.5, a12 = fract(th / TAU * 12.0 + 0.5) - 0.5;
      float track = smoothstep(0.004, 0.0, abs(rr - 0.9)) + smoothstep(0.004, 0.0, abs(rr - 0.955)) ;
      float tick = step(0.9, rr) * step(rr, 0.955) * smoothstep(0.012, 0.004, abs(a60) * r * TAU / 60.0 * 60.0 / Rd);
      float bat = step(0.66, rr) * step(rr, 0.86) * smoothstep(0.016, 0.01, abs(a12) * TAU * r / 12.0 * 12.0 / Rd);
      float bs = 0.6 + 0.4 * sign(a12) * sin(th - lightA);
      g = mix(g, GOLD * (0.55 + 0.45 * sheen), clamp(track + tick, 0.0, 1.0) * 0.9);
      g = mix(g, GOLD * bs, bat);
    } else if (r < Rd * 1.07) {
      // the polished bezel
      float t = (r - Rd) / (Rd * 0.07);
      float th = atan(d.y, d.x);
      float prof = sin(t * PI);
      g = GOLD * (0.25 + 0.75 * prof * (0.55 + 0.45 * cos(th - 2.3))) + vec3(1.0, 0.9, 0.7) * pow(prof, 12.0) * 0.4;
    } else {
      // clous de Paris: a hobnail grid in blue-black, each pyramid catching the light
      vec2 q = mat2(0.7071, -0.7071, 0.7071, 0.7071) * d * 60.0;
      vec2 f = fract(q) - 0.5;
      vec2 nn = abs(f.x) > abs(f.y) ? vec2(sign(f.x), 0.0) : vec2(0.0, sign(f.y));
      vec2 nW = mat2(0.7071, 0.7071, -0.7071, 0.7071) * nn;
      float lit = 0.5 + 0.5 * dot(nW, normalize(vec2(-0.6, 0.8)));
      g = vec3(0.008, 0.012, 0.03) * (0.5 + 1.4 * lit) + vec3(0.05, 0.08, 0.16) * pow(lit, 6.0) * 0.5;
    }
    // the hand's shadow
    vec2 sd = d - vec2(0.012, -0.016);
    float ha = (uRev > 0.5 ? -1.0 : 1.0) * phi;
    vec2 hd = vec2(sin(ha), cos(ha));
    float along = dot(sd, hd), across = abs(dot(sd, vec2(-hd.y, hd.x)));
    float shd = smoothstep(0.045, 0.008, across) * step(-0.05, along) * step(along, uLen) * 0.55;
    float dial = T < 1.0 ? swept : 1.0 - swept;
    col = g * (1.0 - shd); a = dial;
    shadeIn(col, a, shd * (1.0 - dial) * step(0.001, phi));`, { px: 1.5, uniforms: hu, head: 'uniform float uPhi; uniform float uLen;' });
  rig(set.scene, k, { key: 0xfff0d8, keyI: 2.6, fill: 0.6, rimI: 1.2 });
  const hm = brass(k, 0.26); hm.color.set(0xe0a848); hm.envMapIntensity = 1.6;
  const hand = new THREE.Mesh(handGeo(), hm);
  hand.frustumCulled = false;
  set.scene.add(hand);
  const pose0 = set.pose;
  set.pose = (T, time) => {
    // the sweep: round once covering, once more uncovering (at T = 1 the dial is whole and the hand at twelve)
    const phi = (T < 1 ? ease(T) : ease((T - 1) / 0.95)) * TAU;
    hu.uPhi.value = phi;
    const hw = hwAt(k, D), hv = hvAt(k, D);
    const x = (k.run.cx - 0.5) * 2 * hw, y = (0.5 - k.run.cy) * 2 * hv;
    const L = Math.max(Math.hypot(hw + Math.abs(x), hv + Math.abs(y)), 0.5) * 1.04;
    hu.uLen.value = (L / (2 * hv)) * 1.0;
    pose0(T, time);
    hand.position.set(x, y, -D + 0.25);
    hand.rotation.set(0, 0, (k.run.rev ? 1 : -1) * phi);
    hand.scale.set(L * 0.55, L, L * 0.6);
    hand.visible = T > 0.002 && T < 1.998;
  };
  return set;
}
