// The transitions with things drifting through the air in front of the camera: the oak's leaves the real camera
// pushes through, and owl feathers drifting down as the scene softens.
import * as THREE from 'three';
import { cells, done, ease, hh, hide, hvAt, hwAt, instanced, type Kit, paint, place, rig, type Set3D, tint, translucent, TAU } from './kit.ts';
import { passPose, screenPass } from './screen.ts';


/** four leaves in a 2 x 2 atlas (oak, maple, beech, birch), painted pale so the instance colour tints them */
function leafAtlas(): THREE.Texture {
  return paint('leaves', 512, 512, (g) => {
    g.scale(2, 2);
    for (let c = 0; c < 4; c++) {
      const ox = (c % 2) * 128, oy = (1 - Math.floor(c / 2)) * 128; // cell c at uv ((c%2)/2, floor(c/2)/2): canvas rows are flipped
      g.save(); g.translate(ox, oy);
      const path = new Path2D();
      if (c === 1) {
        // maple: five pointed lobes, serrated, a notch at the stalk
        for (let k = 0; k <= 160; k++) {
          const th = (k / 160) * TAU - Math.PI / 2, a = th - Math.PI / 2;
          const lobe = Math.pow(Math.abs(Math.cos(2.5 * a)), 2.5), ser = Math.abs(Math.sin(k * 1.9)) * 0.05;
          const r = 54 * (0.42 + 0.58 * lobe + ser) * (Math.abs(th - Math.PI / 2) < 0.18 ? 0.5 : 1);
          const x = 64 + Math.cos(th) * r, y = 66 - Math.sin(th) * r * 0.96;
          if (k) path.lineTo(x, y); else path.moveTo(x, y);
        }
      } else {
        const w = (t: number) => c === 0 ? 0.36 * Math.pow(Math.sin(Math.PI * t), 0.9) * (0.62 + 0.38 * Math.abs(Math.sin(t * Math.PI * 4.5))) + 0.02
          : c === 2 ? 0.3 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.85)), 0.75) * (1 + 0.06 * Math.abs(Math.sin(t * 60)))
            : 0.4 * Math.pow(Math.sin(Math.PI * Math.pow(t, 0.7)), 1.1) * (1 + 0.04 * Math.abs(Math.sin(t * 80)));
        const y0 = 118, y1 = 8;
        path.moveTo(64, y0);
        for (let k = 0; k <= 60; k++) { const t = k / 60; path.lineTo(64 - w(t) * 128, y0 + (y1 - y0) * t); }
        for (let k = 60; k >= 0; k--) { const t = k / 60; path.lineTo(64 + w(t) * 128, y0 + (y1 - y0) * t); }
      }
      path.closePath();
      const gr = g.createRadialGradient(60, 60, 4, 64, 64, 64);
      gr.addColorStop(0, '#fff6d8'); gr.addColorStop(0.6, '#eadcc0'); gr.addColorStop(1, '#b8a080');
      g.fillStyle = gr; g.fill(path);
      g.save(); g.clip(path);
      // blotches and a darker, drier rim
      for (let i = 0; i < 9; i++) { g.fillStyle = `rgba(${hh(i, c) > 0.5 ? '120,60,20' : '255,240,200'},0.22)`; g.beginPath(); g.arc(20 + hh(i, c + 4) * 88, 14 + hh(i, c + 7) * 100, 3 + hh(i, c + 9) * 9, 0, TAU); g.fill(); }
      g.strokeStyle = 'rgba(90,60,20,0.22)'; g.lineWidth = 2.5; g.stroke(path);
      // veins: a pale midrib and paired side veins
      g.strokeStyle = 'rgba(255,250,230,0.7)'; g.lineWidth = 2.4; g.lineCap = 'round';
      g.beginPath(); g.moveTo(64, 124); g.lineTo(64, c === 1 ? 18 : 12); g.stroke();
      g.lineWidth = 1.2;
      if (c === 1) for (const a of [0.35, -0.35, 1.25, -1.25]) { g.beginPath(); g.moveTo(64, 70); g.lineTo(64 + Math.sin(a) * 46, 70 - Math.cos(a) * 42); g.stroke(); }
      else for (let k = 0; k < 6; k++) { const y = 104 - k * 15; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(64, y); g.quadraticCurveTo(64 + s * 14, y - 6, 64 + s * 30 * (1 - k * 0.08), y - 16); g.stroke(); } }
      g.restore();
      // the stalk
      g.strokeStyle = '#a08060'; g.lineWidth = 3; g.beginPath(); g.moveTo(64, 112); g.lineTo(65, 127); g.stroke();
      g.restore();
    }
  });
}
/** a leaf: a small plane, curled along its length and cupped across */
function leafGeo(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(1, 1, 4, 5);
  const p = geo.attributes.position as THREE.BufferAttribute;
  for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k); p.setZ(k, -0.22 * (y + 0.5) * (y + 0.5) + 0.3 * x * x + 0.08 * x * y); }
  geo.computeVertexNormals();
  return geo;
}
/** feathers in a 4 x 1 atlas: two barred wing feathers, a cream contour feather, a white down fluff */
function featherAtlas(): THREE.Texture {
  const tones: [string, string, string][] = [['#e0bc86', '#a8703a', '#5e3a18'], ['#cfa06a', '#8e5a2a', '#4a2a10'], ['#f6eedc', '#e0d0b4', '#b8a284'], ['#ffffff', '#f4eee6', '#d8d0c4']];
  return paint('feathers', 512, 256, (g) => {
    for (let c = 0; c < 4; c++) {
      g.save(); g.translate(c * 128, 0);
      const tone = tones[c], fluff = c === 3;
      const shape = (y: number) => { const t = y / 256; return fluff ? Math.sin(Math.min(1, t * 1.05) * Math.PI) * 52 + 6 : Math.sin(Math.min(1, t * 1.15) * Math.PI) * 48 * (t < 0.15 ? t / 0.15 : 1) + 4; };
      for (let y = 6; y < 240; y += fluff ? 2.2 : 1.6) {
        const w = shape(y), soft = fluff || y > 190;
        for (const side of [-1, 1]) {
          const ang = -0.55 - (y / 256) * 0.35, len = w * (0.85 + hh(y, c + side) * 0.2) * (side > 0 ? 1 : 0.82);
          const gr = g.createLinearGradient(64, y, 64 + side * len, y + ang * len * 0.6);
          gr.addColorStop(0, tone[0]); gr.addColorStop(0.55, tone[1]); gr.addColorStop(1, soft ? 'rgba(255,255,255,0)' : tone[2]);
          g.strokeStyle = gr; g.globalAlpha = soft ? 0.45 : 0.88 - hh(y, c) * 0.25; g.lineWidth = soft ? 1.6 : 1.1;
          g.beginPath(); g.moveTo(64, y);
          if (fluff) g.bezierCurveTo(64 + side * len * 0.3, y - 10, 64 + side * len * 0.8, y + 6 * Math.sin(y), 64 + side * len, y + ang * len * 0.3 + Math.sin(y * 0.3) * 6);
          else g.quadraticCurveTo(64 + side * len * 0.5, y + ang * len * 0.15, 64 + side * len, y + ang * len * 0.55);
          g.stroke();
        }
        if (!fluff && hh(y, c + 9) > 0.985) g.clearRect(64 + (hh(y, 2) > 0.5 ? 6 : -40), y - 2, 34, 3);
      }
      if (c < 2) {
        g.globalCompositeOperation = 'source-atop';
        for (let y = 18; y < 190; y += 22 + c * 4) { g.fillStyle = 'rgba(48,26,10,0.5)'; g.beginPath(); g.ellipse(64, y, 60, 4.5, -0.25, 0, TAU); g.fill(); }
        g.globalCompositeOperation = 'source-over';
      }
      g.globalAlpha = 1;
      const q = g.createLinearGradient(60, 0, 68, 0); q.addColorStop(0, '#cfc2a8'); q.addColorStop(0.5, '#fbf3e2'); q.addColorStop(1, '#b8a888');
      g.strokeStyle = q; g.lineWidth = fluff ? 1.5 : 3; g.beginPath(); g.moveTo(64, fluff ? 40 : 4); g.quadraticCurveTo(66, 130, 63, 252); g.stroke();
      g.restore();
    }
  });
}

// ------------------------------------------------------------------ leaves: the camera pushes through the oak's canopy

const OAK = [0x4f7e2a, 0x6a9a36, 0x3f6a24, 0x86ac44, 0x5a8a2e, 0x96b44c, 0xb0a840];

export function leaves(k: Kit): Set3D {
  const scene = new THREE.Scene();
  rig(scene, k, { key: 0xfff0c8, keyI: 2.6, fill: 0.8, sky: 0x9ab8a0, ground: 0x1a2a10, rimI: 1.6 });
  const N = 300;
  const geo = leafGeo();
  cells(geo, N, (i) => (hh(i, 11) < 0.7 ? 0 : hh(i, 11) < 0.85 ? 2 : 3) + hh(i, 12) * 0.99);
  const mat = translucent(leafAtlas(), 2, 2, { trans: 1.3 });
  const mesh = instanced(geo, mat, N);
  tint(mesh, OAK, 5, 0.18);
  // the canopy closing round the lens: the dark of the crown, and over it three layers of whole leaves, each with a
  // tone of its own, folded along its midrib and lit on its sunward half; they come in leaf by leaf from the edges
  const canopy = screenPass(k, /* glsl */ `
    float cl = T < 1.0 ? ease(T / 0.95) : 1.0 - ease((T - 1.0) / 0.9);
    float R = mix(1.3, -0.5, cl);
    float r = length(p * vec2(1.0, 0.85));
    float edgeN = (fbmA(p * 1.4 + T * 0.3) - 0.5) * 0.35 + (fbmB(p * 4.0 + 0.4) - 0.5) * 0.12;
    float A = max(smoothstep(R + 0.06, R + 0.18, r + edgeN), smoothstep(0.92, 1.0, cl));
    vec3 g = vec3(0.005, 0.013, 0.004) + vec3(0.016, 0.034, 0.007) * fbmA(p * 2.0 + 0.3);
    float fleck = smoothstep(0.78, 0.88, fbmB(p * 5.5 + vec2(T * 0.4, 1.3))) * (1.0 - smoothstep(0.4, 0.6, fbmA(p * 1.7 + 4.0)));
    g += vec3(1.0, 0.8, 0.42) * fleck * 0.3;
    vec2 sun = normalize(vec2(-0.5, 0.85));
    for (int L = 0; L < 3; L++) {
      float fl = float(L), S = 11.0 - fl * 2.6, zoom = 1.0 + T * 0.1 * (1.0 + fl);
      vec2 sh0 = vec2(fl * 7.3, fl * 3.1);
      vec2 q = p * S / zoom + sh0;
      vec2 id = floor(q), f = fract(q);
      float best = -1.0; vec3 lcol = vec3(0.0); float lm = 0.0;
      for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
        vec2 cc = id + vec2(float(i), float(j));
        vec2 h = h22(cc + fl * 17.0); float h3 = h21(cc * 1.7 + fl * 5.0);
        vec2 ctr = vec2(float(i), float(j)) + 0.15 + 0.7 * h;
        vec2 pc = (id + ctr - sh0) * zoom / S;
        if (length(pc * vec2(1.0, 0.85)) < R + (h3 - 0.5) * 0.14 + 0.05 * fl) continue;
        float ang = h.x * 6.2832 + sin(uTime * 1.1 + h3 * 30.0) * 0.06;
        float ca = cos(ang), sa = sin(ang);
        vec2 d = f - ctr; d = vec2(ca * d.x + sa * d.y, -sa * d.x + ca * d.y);
        float u = d.x / 0.72, v = d.y / 0.34, w = 1.0 - u * u;
        if (w <= 0.0) continue;
        float shp = abs(v) / pow(w, 0.75);
        float mk = smoothstep(1.0, 0.86, shp);
        if (mk <= 0.0 || h3 < best) continue;
        best = h3;
        // which half it is on decides how it faces the sun
        vec2 nrm = vec2(-sa, ca) * sign(v);
        float lit = 0.62 + 0.38 * dot(nrm, sun);
        vec3 base = mix(vec3(0.028, 0.066, 0.011), vec3(0.085, 0.15, 0.028), h.y) * (0.6 + 0.22 * fl);
        base = mix(base, vec3(0.2, 0.31, 0.045), step(0.82, h3) * 0.55);
        vec3 lc = base * lit * (0.7 + 0.3 * (1.0 - shp * shp));
        float rib = smoothstep(0.07, 0.0, abs(v)) * step(abs(u), 0.92);
        float vein = smoothstep(0.82, 1.0, sin((u * 3.4 - abs(v) * 1.7) * 6.2832)) * (1.0 - shp) * step(abs(u), 0.85);
        lc += base * (rib * 0.55 + vein * 0.22);
        lcol = lc; lm = mk;
      }
      g = mix(g, lcol, lm);
      A = max(A, lm);
    }
    col = g; a = A;`);
  scene.add(canopy, mesh);
  return {
    scene, px: 1.25,
    game: (T, f) => {
      if (T < 1) { f.push = 0.75 * ease(T); f.ui = 1 - ease(T / 0.7); }
      else { f.push = -0.55 * (1 - ease((T - 1) / 0.95)); f.ui = ease((T - 1.3) / 0.65); }
    },
    pose(T, time) {
      passPose(canopy, k, T, time);
      (mat.userData.u as { uTime: { value: number } }).uTime.value = time;
      const cover = T < 1 ? ease(T) : 1 - ease((T - 1) / 0.9);
      for (let i = 0; i < N; i++) {
        // a tunnel of leaves round the lens, flying past as the camera pushes through
        const on = hh(i, 1) < 0.15 * Math.min(1, T / 0.15, (2 - T) / 0.3) + cover * 0.95;
        const z = -26 + 27 * ((hh(i, 2) + T * 0.85 + time * 0.02) % 1);
        if (!on || z > -0.9) { hide(mesh, i); continue; }
        const a = hh(i, 3) * TAU + T * 0.4 * (hh(i, 4) - 0.5);
        const hv = hvAt(k, -z), hw = hwAt(k, -z);
        const rr = (0.1 + Math.sqrt(hh(i, 5)) * 1.25) * Math.max(hv, hw) * (T < 1 ? 1 : 1 + ease((T - 1) / 0.9) * 0.8);
        // near the lens a leaf is kept small, so none passes as a giant flat blade
        const s = (0.28 + hh(i, 6) * 0.32) * (0.35 + 0.65 * Math.min(1, Math.max(0, (-z - 0.9) / 4)));
        place(mesh, i, Math.cos(a) * rr, Math.sin(a) * rr * 0.9, z,
          0.6 + Math.sin(time * 1.3 + i) * 0.5, hh(i, 7) * 6 + T * (1 + hh(i, 8) * 2), hh(i, 9) * TAU + time * 0.3 * (hh(i, 10) - 0.5), s);
      }
      done(mesh);
    },
  };
}

// ------------------------------------------------------------------ feathers: down and barred feathers, the scene softening

export function feathers(k: Kit): Set3D {
  const scene = new THREE.Scene();
  rig(scene, k, { key: 0xfff0dc, keyI: 2.2, fill: 1.0, sky: 0xe8dcc8, rimI: 1.0 });
  const N = 60;
  const geo = new THREE.PlaneGeometry(0.55, 1.1, 3, 8);
  { const p = geo.attributes.position as THREE.BufferAttribute; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i); p.setZ(i, x * x * 0.7 - y * y * 0.12); } geo.computeVertexNormals(); }
  cells(geo, N, (i) => (hh(i, 12) > 0.6 ? 3 : hh(i, 12) > 0.3 ? 2 : Math.floor(hh(i, 13) * 2)) + hh(i, 14) * 0.99);
  const mat = translucent(featherAtlas(), 4, 1, { trans: 0.55, flutter: 0.12, alphaTest: 0.04, transparent: true });
  const mesh = instanced(geo, mat, N);
  // the scene softening to a warm cream, as if seen through a sleepy eye
  const soft = screenPass(k, /* glsl */ `
    float K = T < 1.0 ? ease(T) : 1.0 - ease((T - 1.0) / 0.95);
    vec3 s = stillBlur(uv, K * 4.8, smoothstep(1.0, 1.25, T));
    vec3 cream = vec3(0.86, 0.80, 0.70);
    col = mix(s, s * 0.45 + cream * 0.62, K * 0.82);
    col *= 1.0 - 0.12 * K * dot(p, p);
    a = smoothstep(0.0, 0.22, K);`);
  scene.add(soft, mesh);
  return {
    scene, px: 1.25,
    game: (T, f) => { f.blur = T < 1 ? ease(T) : 1 - ease((T - 1) / 0.95); },
    pose(T, time) {
      passPose(soft, k, T, time);
      (mat.userData.u as { uTime: { value: number } }).uTime.value = time;
      for (let i = 0; i < N; i++) {
        // each drifts down across the screen in its own window of the clock, swaying and turning
        const t0 = -0.6 + hh(i, 1) * 2.0, t = (T - t0) / (1.3 + hh(i, 2) * 0.5);
        if (t < 0 || t > 1) { hide(mesh, i); continue; }
        const z = -(4 + hh(i, 3) * 9), hv = hvAt(k, -z), hw = hwAt(k, -z);
        const s = 0.75 + hh(i, 4) * 0.8;
        const sw = Math.sin(t * 6 + hh(i, 5) * 6) * 0.5 * (0.6 + hh(i, 6));
        const x = (hh(i, 7) * 2.2 - 1.1) * hw + sw;
        const y = hv + s - t * (2 * hv + 2 * s);
        place(mesh, i, x, y, z, Math.sin(t * 5 + i) * 0.6 + 0.3, t * 2 + hh(i, 8) * 6, hh(i, 9) * TAU + sw * 0.4, s);
      }
      done(mesh);
    },
  };
}
