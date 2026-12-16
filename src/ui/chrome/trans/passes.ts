// The transitions that work on the picture itself: full-screen passes over the stills of the old and the new screen
// (grab.ts), each also leaning on the live world (its depth of field, its light, its camera) where it shows through.
// In every one the still is drawn untouched at the very start and the very end, so the hand-over to the live screen is
// seamless; under full cover (T = 1) the old still gives way to the new one.
import * as THREE from 'three';
import { clamp01, ease, hh, type Kit, type Set3D, TAU } from './kit.ts';
import { passSet } from './screen.ts';
import { iconCanvas } from '../iconset.ts';

const easeOut = (x: number) => 1 - (1 - clamp01(x)) ** 3;

// ------------------------------------------------------------------ focus: a rack focus with bokeh

export function focus(k: Kit): Set3D {
  return passSet(k, /* glsl */ `
    float K = T < 1.0 ? ease(T) : 1.0 - ease((T - 1.0) / 0.95);
    float isNew = smoothstep(1.0, 1.28, T);
    // the lens breathes a touch as it racks
    vec2 q = (uv - 0.5) / (1.0 + 0.04 * K) + 0.5;
    float lod = K * 5.4;
    col = stillBlur(q, lod, isNew);
    // highlights bloom into soft hexagonal discs (the lens's six blades), lit by the scene's own colours
    vec3 bok = vec3(0.0);
    vec2 g = p * 11.0; vec2 id = floor(g);
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      vec2 cid = id + vec2(float(i), float(j)); vec2 o = h22(cid);
      vec2 cp = (cid + 0.15 + o * 0.7) / 11.0;
      vec2 cuv = vec2(cp.x / uAspect + 0.5, cp.y + 0.5);
      vec3 s = stillAt(cuv, 1.5, isNew);
      float w = smoothstep(0.55, 0.95, lum(s)) * (0.25 + o.x * 0.6);
      float R = (0.012 + 0.03 * o.y) * K + 1e-4;
      vec2 d = p - cp;
      float hex = max(abs(d.x) * 0.866 + abs(d.y) * 0.5, abs(d.y));
      float disc = smoothstep(R, R * 0.8, hex);
      bok += s * w * disc * (0.4 + 0.6 * smoothstep(R * 0.4, R * 0.9, hex));
    }
    col += bok * K * 0.7;
    col *= 1.0 - 0.22 * K * dot(p, p);
    a = smoothstep(0.0, 0.2, K);`, {
    px: 1,
    game: (T, f) => { f.blur = T < 1 ? ease(T) : 1 - ease((T - 1) / 0.95); },
  });
}

// ------------------------------------------------------------------ moon: the scene falls to night under a rising moon

export function moon(k: Kit): Set3D {
  const mu = { tMoon: { value: null as THREE.Texture | null }, uHasMoon: { value: 0 } };
  const set = passSet(k, /* glsl */ `
    float n = T < 1.0 ? ease(T / 0.85) : 1.0 - ease((T - 1.1) / 0.9);
    float deep = T < 1.0 ? smoothstep(0.55, 1.0, T) : 1.0 - smoothstep(1.0, 1.4, T);
    vec3 s = stillAt(uv, 0.0, smoothstep(1.0, 1.18, T));
    // day for night: moonlit blue, little colour, the lamps and windows still burning warm
    float L = lum(s);
    vec3 night = vec3(L) * vec3(0.28, 0.40, 0.85) * 0.5;
    float lamp = smoothstep(0.5, 0.95, L) * smoothstep(0.02, 0.2, s.r - s.b);
    night += s * lamp * 0.85;
    vec3 g = mix(s, night, n);
    // the sky deepens from the top
    float top = smoothstep(0.1, 1.0, uv.y);
    vec3 sky = mix(vec3(0.010, 0.018, 0.065), vec3(0.002, 0.004, 0.02), uv.y);
    g = mix(g, sky + g * 0.15, top * n * 0.9);
    g *= 1.0 - deep * 0.55 * (1.0 - top * 0.3);
    // stars, twinkling
    vec2 sg = p * 70.0; vec2 si = floor(sg); vec2 so = h22(si);
    float st = smoothstep(0.93, 1.0, so.x);
    float sd = length(fract(sg) - 0.2 - so * 0.6);
    float tw = 0.6 + 0.4 * sin(uTime * (2.0 + so.y * 4.0) + so.x * 40.0);
    g += vec3(0.85, 0.9, 1.0) * st * smoothstep(0.09, 0.0, sd) * tw * top * n * 1.4;
    // the moon: a lit sphere, its seas and craters, rising on the right
    float rise = T < 1.0 ? easeOut(T / 0.95) : 1.0 + (T - 1.0) * 0.6;
    vec2 mc = vec2(0.22 * min(uAspect, 1.4) - 0.05, -0.62 + rise * 0.86);
    float R = 0.082;
    vec2 d = (p - mc) / R; float r2 = dot(d, d);
    float halo = exp(-max(0.0, sqrt(r2) - 1.0) * 1.6);
    g += vec3(0.35, 0.45, 0.8) * halo * 0.16 * n + vec3(0.8, 0.85, 1.0) * exp(-max(0.0, sqrt(r2) - 1.0) * 9.0) * 0.12 * n;
    if (r2 < 1.0) {
      vec3 mcol;
      if (uHasMoon > 0.5) {
        // the game's own moon (the baked lunar globe every moon in the interface is), inside its ink line
        mcol = texture2D(tMoon, vec2(0.498, 0.501) + d * 0.45).rgb * 1.15;
      } else {
        vec3 N = vec3(d, sqrt(1.0 - r2));
        float lam = max(dot(N, normalize(vec3(-0.45, 0.3, 0.85))), 0.0);
        vec2 mp = N.xy * 0.55 + 0.37;
        float maria = smoothstep(0.42, 0.62, fbmA(mp * 0.9));
        mcol = vec3(1.0, 0.97, 0.9) * (0.82 - maria * 0.28) * (0.05 + 1.15 * pow(lam, 0.8));
      }
      g = mix(g, mcol, smoothstep(1.0, 0.95, r2) * n);
    }
    col = g;
    a = smoothstep(0.0, 0.18, n);`, {
    px: 1.25, head: 'uniform sampler2D tMoon; uniform float uHasMoon;', uniforms: mu,
    game: (T, f) => { f.night = T < 1 ? ease(T / 0.85) : 1 - ease((T - 1.1) / 0.9); },
  });
  const pose0 = set.pose;
  set.pose = (T, time) => {
    if (!mu.uHasMoon.value) {
      const c = iconCanvas('moon_full', 512);
      if (c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; mu.tMoon.value = t; mu.uHasMoon.value = 1; }
    }
    pose0(T, time);
  };
  return set;
}

// ------------------------------------------------------------------ sunrise: light shafts through the scene's silhouettes

export function sunrise(k: Kit): Set3D {
  return passSet(k, /* glsl */ `
    float rise = T < 1.0 ? easeOut(T) : 1.0 + (T - 1.0) * 0.5;
    float glow = T < 1.0 ? ease(T) : 1.0 - ease((T - 1.0) / 0.95);
    float fl = T < 1.0 ? smoothstep(0.5, 1.0, T) : 1.0 - smoothstep(1.0, 1.6, T);
    bool isNew = T >= 1.0;
    vec3 s = isNew ? newAt(uv, 0.0) : oldAt(uv, 0.0);
    vec2 sp = vec2(c.x, -0.64 + rise * 0.42);
    vec2 suv = vec2(sp.x / uAspect + 0.5, sp.y + 0.5);
    // march towards the sun through the scene: its bright sky passes light, its dark shapes cast shafts
    vec2 dl = (suv - uv) / 10.0; vec2 q = uv + dl * h21(gl_FragCoord.xy); float acc = 0.0, w = 1.0;
    if (glow * (1.0 - fl) > 0.004) for (int i = 0; i < 10; i++) {
      q += dl;
      vec3 m = isNew ? newAt(q, 3.5) : oldAt(q, 3.5);
      acc += smoothstep(0.42, 0.9, lum(m)) * w; w *= 0.88;
    }
    acc /= 5.0;
    float dist = length(p - sp);
    float sun = exp(-dist * 11.0) * 2.0 + exp(-dist * 2.6) * 0.45;
    vec3 warm = vec3(1.0, 0.6, 0.26);
    vec3 g = s * mix(vec3(1.0), vec3(1.16, 0.96, 0.78), glow * 0.85) + warm * 0.035 * glow;
    g += warm * (acc * 0.6 + sun) * glow;
    float ang = atan(p.y - sp.y, p.x - sp.x);
    float rays = pow(fbmA(vec2(ang / TAU * 5.0, 0.37 + uTime * 0.004)), 2.5) * 2.0 + pow(fbmB(vec2(ang / TAU * 9.0, 0.71)), 3.0) * 0.45;  // broad soft shafts, not a starburst
    vec3 sky = mix(vec3(0.9, 0.38, 0.11), vec3(0.32, 0.2, 0.3), smoothstep(-0.55, 0.65, p.y));
    sky = mix(sky, vec3(1.0, 0.7, 0.36), exp(-dist * 3.2) * 0.85);
    sky += vec3(1.0, 0.66, 0.3) * rays * exp(-dist * 2.0) * 0.22;
    sky += vec3(1.0, 0.82, 0.55) * (fbmA(p * vec2(0.6, 2.4) + vec2(uTime * 0.01, 0.0)) - 0.4) * 0.12 * smoothstep(0.5, -0.2, p.y - sp.y);
    // the sun itself: a soft-limbed disc swimming in its own bloom (never a hard white coin)
    sky += vec3(1.0, 0.9, 0.74) * (1.0 - smoothstep(0.03, 0.062, dist)) * 0.95 + vec3(1.0, 0.78, 0.5) * exp(-dist * 16.0) * 0.7 + warm * exp(-dist * 7.0) * 0.6;
    g = mix(g, sky, fl);
    col = g;
    a = T < 1.0 ? smoothstep(0.0, 0.15, T) : 1.0 - smoothstep(0.8, 1.0, T - 1.0);`, { px: 1 });
}

// ------------------------------------------------------------------ candle: lights down to one candle, snuffed, relit

export function candle(k: Kit): Set3D {
  return passSet(k, /* glsl */ `
    float amb = T < 1.0 ? 1.0 - ease(T / 0.62) : ease((T - 1.25) / 0.72);
    amb *= amb; // (light falls off in what the eye sees, not in linear light)
    float lit = T < 1.0 ? 1.0 - smoothstep(0.7, 0.8, T) : smoothstep(1.04, 1.14, T);
    float flick = 0.92 + 0.05 * sin(uTime * 13.0) + 0.03 * sin(uTime * 23.7 + 1.3);
    float show = T < 1.0 ? smoothstep(0.0, 0.25, T) : 1.0 - smoothstep(1.7, 1.95, T);
    float lift = (1.0 - show) * 0.25;
    vec2 fp = vec2(0.0, -0.21 - lift);
    vec3 s = stillAt(uv, 0.0, smoothstep(1.0, 1.06, T));
    // the scene lit by the candle (warm, falling off) and the moon from the window once the lamps are down
    float d = length((p - fp) * vec2(1.0, 0.85));
    float cl = lit * flick * show;
    vec3 candleL = vec3(1.0, 0.56, 0.22) * (0.62 / (1.0 + d * d * 34.0) + 0.05 / (1.0 + d * d * 4.0)) * cl;
    vec3 moonL = vec3(0.07, 0.10, 0.19) * (0.7 + 0.3 * uv.y);
    vec3 g = s * (vec3(amb) + candleL * 1.7 + moonL * (1.0 - amb));
    // snuffed: the room goes almost black for the moment the old place gives way to the new (only the smoke in the moonlight)
    float black = T < 1.0 ? smoothstep(0.8, 0.97, T) : 1.0 - smoothstep(1.04, 1.22, T);
    g *= 1.0 - 0.85 * black;
    // the candle: ivory wax, glowing through near the flame, its top pooled; it rises in from below
    float cw = 0.032;
    float base = fp.y - 0.15;
    if (abs(p.x) < cw && p.y < fp.y - 0.006 && p.y > base) {
      float nx = p.x / cw; float nzz = sqrt(max(0.0, 1.0 - nx * nx));
      float up = fp.y - p.y;
      vec3 wax = vec3(0.86, 0.74, 0.55);
      // the flame lights its own wax from inside near the top and warms the whole stick
      float sss = (exp(-up * 7.0) * 1.1 + 0.22) * cl;
      vec3 wc = wax * (amb * (0.3 + 0.7 * nzz) * 0.85 + moonL * 1.4 * (1.0 - amb) * (0.2 + 0.8 * pow(max(0.0, -nx * 0.7 + nzz * 0.5), 2.0)) + vec3(1.0, 0.62, 0.32) * sss * (0.55 + 0.45 * nzz));
      // drips running down from the pooled top, and a soft sheen down one side
      float drip = smoothstep(0.55, 0.8, fbmA(vec2(p.x * 9.0 + 0.3, 0.2))) * smoothstep(0.02 + fbmB(vec2(p.x * 7.0, 0.5)) * 0.12, 0.0, up);
      wc *= 0.9 + 0.1 * fbmA(vec2(p.x * 3.0, p.y * 0.7)) + drip * 0.15;
      wc += vec3(1.0, 0.85, 0.65) * pow(max(0.0, 1.0 - abs(nx + 0.45) * 3.0), 3.0) * 0.06 * (amb + cl);
      wc *= 0.55 + 0.45 * pow(nzz, 0.6);
      float rim = smoothstep(1.0, 0.92, abs(nx));
      g = mix(g, wc, rim * show);
    }
    // the chamberstick: a brass dish and a cup round the foot, lit by the flame and the moon
    {
      vec2 dq = (p - vec2(0.0, base)) / vec2(0.095, 0.02);
      float dish = smoothstep(1.0, 0.92, length(dq)) * step(p.y, base + 0.002);
      float lip = smoothstep(1.0, 0.9, length(dq)) * smoothstep(0.7, 0.95, length(dq));
      vec2 cq = vec2(p.x / (cw * 1.3), (p.y - base) / 0.026);
      float cup = step(abs(cq.x), 1.0) * step(0.0, cq.y) * step(cq.y, 1.0);
      float cn = sqrt(max(0.0, 1.0 - cq.x * cq.x));
      vec3 GOLD = vec3(0.72, 0.46, 0.16);
      vec3 br = GOLD * (amb * 0.35 + cl * 0.5) * (0.4 + 0.6 * max(-dq.y, 0.0)) + GOLD * moonL * 2.0 * (1.0 - amb);
      br += vec3(1.0, 0.8, 0.5) * lip * (cl * 0.6 + amb * 0.2) * pow(max(0.0, -dq.x * 0.3 + 0.7 + dq.y * 0.3), 3.0);
      vec3 bc = GOLD * ((amb * 0.3 + cl * 0.6) * (0.2 + 0.8 * pow(cn, 1.5)) + moonL * 2.0 * (1.0 - amb) * (0.3 + 0.7 * cn)) + vec3(1.0, 0.85, 0.6) * pow(max(0.0, 1.0 - abs(cq.x + 0.35) * 4.0), 4.0) * (cl * 0.5 + amb * 0.15);
      g = mix(g, br, dish * show);
      g = mix(g, bc, cup * show);
      // its shadow on the scene below
      g *= 1.0 - 0.35 * show * smoothstep(0.2, 0.0, length((p - vec2(0.02, base - 0.02)) / vec2(0.14, 0.03))) * (1.0 - dish);
    }
    // the wick
    float wick = smoothstep(0.004, 0.002, abs(p.x)) * step(fp.y - 0.008, p.y) * step(p.y, fp.y + 0.006);
    g = mix(g, vec3(0.02) + vec3(1.0, 0.3, 0.05) * 0.6 * (1.0 - lit) * smoothstep(1.0, 0.7, T) * step(T, 1.3), wick * show);
    // the flame: a blue root, a white-gold core, a sway
    vec2 q = p - fp;
    float fy = q.y / (0.058 * flick + 0.004);
    q.x += sin(q.y * 70.0 - uTime * 9.0) * 0.0025 * clamp(fy, 0.0, 1.0);
    float fw = 0.0165 * sqrt(max(fy, 0.0)) * pow(max(1.0 - fy, 0.0), 0.7) + 1e-4;
    float inF = step(0.0, fy) * step(fy, 1.0);
    float body = smoothstep(1.0, 0.55, abs(q.x) / fw) * inF;
    float core = smoothstep(0.8, 0.0, abs(q.x) / fw) * smoothstep(0.05, 0.35, fy) * (1.0 - smoothstep(0.45, 0.85, fy)) * inF;
    vec3 fc = mix(vec3(1.0, 0.42, 0.08), vec3(1.0, 0.92, 0.72), core) * body * 2.2 + vec3(0.15, 0.25, 1.0) * smoothstep(0.22, 0.0, fy) * body * 0.8;
    float halo = exp(-length(q * vec2(1.0, 0.65)) * 26.0) * 0.55 + exp(-length(q) * 7.0) * 0.08;
    g += (fc * show + vec3(1.0, 0.65, 0.3) * halo) * cl;
    // a match flare as it is relit
    float flare = smoothstep(1.0, 1.05, T) * (1.0 - smoothstep(1.05, 1.22, T));
    g += vec3(1.0, 0.7, 0.35) * exp(-length(q - vec2(0.012, 0.02)) * 30.0) * flare * 2.0;
    // smoke rising from the snuffed wick, lit by the moon
    float sm = T < 1.0 ? smoothstep(0.74, 0.84, T) : 1.0 - smoothstep(1.05, 1.3, T);
    float up = q.y;
    if (up > 0.0 && sm > 0.001) {
      float x = q.x - 0.03 * sin(up * 12.0 - uTime * 1.6) * up * 3.0 - (fbmA(vec2(up * 1.5, uTime * 0.05)) - 0.5) * up * 0.5;
      float wdt = 0.004 + up * 0.06;
      float dens = exp(-x * x / (wdt * wdt)) * exp(-up * 2.2) * (0.6 + 0.8 * fbmB(vec2(x * 8.0, up * 3.0 - uTime * 0.3)));
      g += vec3(0.45, 0.5, 0.62) * dens * sm * 0.35;
    }
    col = g;
    a = T < 1.0 ? smoothstep(0.0, 0.12, T) : 1.0 - smoothstep(1.82, 2.0, T);`, {
    px: 1.25,
    game: (T, f) => { f.night = T < 1 ? ease(T / 0.62) : 1 - ease((T - 1.25) / 0.72); },
  });
}

// ------------------------------------------------------------------ fireflies: dusk, warm pools of light, a gathering glow

const NF = 24;
export function fireflies(k: Kit): Set3D {
  const F = Array.from({ length: NF }, () => new THREE.Vector4());
  const set = passSet(k, /* glsl */ `
    float dusk = T < 1.0 ? ease(T / 0.7) : 1.0 - ease((T - 1.15) / 0.85);
    vec3 s = stillAt(uv, 0.0, smoothstep(1.0, 1.12, T));
    // (the colours are linear: 0.05 reads as a real dusk; 0.15 only as a dimmer day)
    vec3 g = s * mix(vec3(1.0), vec3(0.045, 0.06, 0.13), dusk);
    vec3 pool = vec3(0.0), glow = vec3(0.0);
    for (int i = 0; i < ${NF}; i++) {
      vec4 f = uF[i]; vec2 d = p - f.xy; float r2 = dot(d, d);
      pool += f.z * exp(-r2 / 0.006);  // a small warm pool round each (a long tail would light the whole screen back up)
      float sz = f.w;
      glow += f.z * (exp(-r2 / (sz * sz * 0.02)) * 1.6 + exp(-r2 / (sz * sz * 0.5)) * 0.04);
    }
    g += s * min(pool, 1.5) * vec3(1.0, 0.72, 0.32) * dusk * 0.9;
    // the night closes in round the gathered swarm: a deep blue dark with a warm lantern pool of light at its heart
    float fill = T < 1.0 ? smoothstep(0.6, 1.0, T) : 1.0 - smoothstep(1.0, 1.45, T);
    float dc = length(p - c);
    float wv = smoothstep(fill * 2.6, fill * 0.6, dc) * fill;
    vec3 dark = vec3(0.003, 0.005, 0.012) + vec3(0.009, 0.014, 0.032) * fbmA(p * 0.8 + uTime * 0.01);
    dark += vec3(1.0, 0.6, 0.24) * (exp(-dc * 6.5) * 0.14 + exp(-dc * 1.6) * 0.008);
    g = mix(g, dark, wv);
    g += min(glow, vec3(3.0)) * vec3(0.95, 1.0, 0.5) * (1.0 - 0.45 * fill);
    g += vec3(1.0, 0.82, 0.5) * exp(-dc * 18.0) * fill * 0.12;
    col = g;
    a = T < 1.0 ? smoothstep(0.0, 0.15, T) : 1.0 - smoothstep(0.85, 1.0, T - 1.0);`, {
    px: 1.25, head: `uniform vec4 uF[${NF}];`, uniforms: { uF: { value: F } },
    game: (T, f) => { f.night = 0.6 * (T < 1 ? ease(T / 0.7) : 1 - ease((T - 1.15) / 0.85)); },
  });
  const pose0 = set.pose;
  set.pose = (T, time) => {
    pose0(T, time);
    const asp = k.cam.aspect, cx = (k.run.cx - 0.5) * asp, cy = 0.5 - k.run.cy;
    for (let i = 0; i < NF; i++) {
      // each wanders a slow loop of its own, then is drawn in round the centre
      const bx = (hh(i, 1) - 0.5) * asp * 1.1, by = (hh(i, 2) - 0.5) * 1.0, ph = hh(i, 3) * TAU, sp = 0.6 + hh(i, 4) * 0.8;
      const wx = bx + Math.sin(time * sp + ph) * 0.05 + Math.sin(time * 0.37 * sp + ph * 2) * 0.04;
      const wy = by + Math.cos(time * sp * 0.8 + ph) * 0.04 + Math.sin(time * 0.5 + ph) * 0.03;
      let x = wx, y = wy, b = 0;
      if (T < 1) {
        const g = ease(clamp01((T - hh(i, 5) * 0.2) / 0.75)), ang = (1 - g) * 2.2 + ph;
        const r = (1 - g) * Math.hypot(wx - cx, wy - cy) + g * 0.085 * (0.35 + hh(i, 6));  // a loose swarm, each still its own spark
        const a0 = Math.atan2(wy - cy, wx - cx) + ang * g;
        x = (1 - g) * wx + g * (cx + Math.cos(a0) * r); y = (1 - g) * wy + g * (cy + Math.sin(a0) * r);
        b = clamp01(T / 0.3 - hh(i, 7)) * (0.55 + 0.45 * Math.sin(time * 5 + ph));
      } else {
        const s = easeOut((T - 1) / 0.9), a0 = ph + (T - 1) * 1.5, R = s * (0.3 + hh(i, 8) * 0.9);
        x = cx + Math.cos(a0) * R + (wx - bx) * s; y = cy + Math.sin(a0) * R * 0.8 + s * 0.15 + (wy - by) * s;
        b = (1 - clamp01((T - 1.3) / 0.7)) * (0.6 + 0.4 * Math.sin(time * 5 + ph));
      }
      F[i].set(x, y, Math.max(0, b), 0.04 + hh(i, 9) * 0.05 + (hh(i, 10) > 0.85 ? 0.12 : 0));
    }
  };
  return set;
}

// ------------------------------------------------------------------ clouds: climbing into lit cumulus and down through them

export function clouds(k: Kit): Set3D {
  return passSet(k, /* glsl */ `
    // four banks of cumulus, flown through towards the camera (each recycled far away once it has passed); they gather
    // from the edges in, close completely, and part from the middle out onto the new place
    float cov = T < 1.0 ? 1.0 - pow(1.0 - T, 2.0) : 1.0 - pow(ease((T - 1.0) / 0.95), 0.6);
    float fly = T * 0.45 + uTime * 0.03;
    float f4 = fly * 4.0, base = floor(f4), fr = f4 - base;
    vec2 sun = normalize(vec2(-0.55, 0.85));
    float edgeBias = (length(p - c * 0.3) - 0.32) * 0.4 * (1.0 - cov * 0.6);
    // (the banks never melt into one slab: deep in, it is the mist between them that hides the screen)
    float th0 = mix(0.86, 0.3, cov) - edgeBias;
    vec3 C = vec3(0.0); float A = 0.0;
    for (int i = 0; i < 4; i++) {
      float z = (float(i) + fr) / 4.0;             // 0 far .. 1 at the camera
      float id = float(i) - base;
      vec2 off = vec2(fract(id * 0.618) * 7.0, fract(id * 0.382) * 5.0);
      float sc = mix(0.32, 2.8, z * z);
      vec2 q = (p - c * 0.3) / sc + off;
      vec2 qs = q + sun * 0.05;
      float n = fbmA(q * 0.42) * 0.55 + fbmB(q * 1.05 + 0.3) * 0.3 + fbmA(q * 2.7 + 1.7) * 0.15;
      float n2 = fbmA(qs * 0.42) * 0.55 + fbmB(qs * 1.05 + 0.3) * 0.3 + fbmA(qs * 2.7 + 1.7) * 0.15;
      float w = smoothstep(0.0, 0.22, z) * smoothstep(1.0, 0.72, z);
      float dens = smoothstep(th0, th0 + 0.13, n) * w;
      // lit where the cloud thins towards the sun, blue-grey in its own shade, a warm silver lining at thin edges
      float lit = clamp(0.6 + (n - n2) * 8.0, 0.0, 1.0);
      vec3 cc = mix(vec3(0.47, 0.52, 0.63), vec3(1.0, 0.965, 0.9), lit);
      float thin = 1.0 - smoothstep(th0, th0 + 0.07, n);
      cc += vec3(1.0, 0.88, 0.7) * thin * 0.35 * lit;
      cc *= 0.9 + 0.12 * smoothstep(-0.4, 0.5, p.y);
      cc = mix(cc, vec3(0.78, 0.82, 0.92), (1.0 - z) * 0.35);
      C = C * (1.0 - dens) + cc * dens; A = A * (1.0 - dens) + dens;
    }
    // the mist inside the cloud: pale blue-grey, brighter towards the sun; it gathers and clears with the banks
    vec3 mist = mix(vec3(0.6, 0.66, 0.77), vec3(0.86, 0.88, 0.92), smoothstep(-0.6, 0.6, dot(p, sun)));
    mist *= 0.94 + 0.1 * fbmB(p * 0.9 + fly * 0.3);
    float mA = smoothstep(0.5, 0.9, cov - edgeBias * 0.8);
    col = mix(mist, C / max(A, 1e-3), A);
    a = max(max(A, mA), smoothstep(0.95, 0.995, cov));`, {
    px: 1,
    game: (T, f) => { if (T < 1) { f.push = 0.55 * ease(T); f.ui = 1 - ease(T / 0.8); } else { f.push = -0.45 * (1 - ease((T - 1) / 0.95)); f.ui = ease((T - 1.35) / 0.6); } },
  });
}

// ------------------------------------------------------------------ snow: frost creeping over the glass

// One layer of frost ferns: in each cell a stem rooted somewhere in it, pointing in towards the middle of the pane,
// with barbs swept forward off both sides, shorter towards the tip. Returns how bright the ice is there.
const FERN = /* glsl */ `
float fern(vec2 p, float S, float seed){
  vec2 q = p * S + seed, id = floor(q), f = fract(q); float b = 0.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 cc = id + vec2(float(i), float(j));
    vec2 h = h22(cc + seed); float h3 = h21(cc * 1.3 + seed), h4 = h21(cc * 2.7 - seed);
    vec2 o = vec2(float(i), float(j)) + 0.1 + 0.8 * h;
    vec2 pc = (cc + 0.1 + 0.8 * h - seed) / S;
    float ang = atan(-pc.y, -pc.x) + (h3 - 0.5) * 1.3;
    float ca = cos(ang), sa = sin(ang);
    vec2 d = f - o; float x = ca * d.x + sa * d.y, y = -sa * d.x + ca * d.y;
    float L = 0.6 + 0.42 * h.y;  // (kept within the cells looked at, so no fern is ever cut off square)
    if (x < -0.03 || x > L + 0.03 || abs(y) > 0.42) continue;
    y -= x * x * (h4 - 0.5) * 0.5;  // each stem curves a little its own way
    float fade = (0.55 + 0.45 * h4) * (1.0 - 0.55 * clamp(x / L, 0.0, 1.0));
    float stem = smoothstep(0.022, 0.006, abs(y)) * step(0.0, x) * step(x, L);
    float sb = x - abs(y) * (0.55 + 0.4 * h3), sp = 0.05 + 0.04 * h.x;
    float dd = abs(fract(sb / sp + 0.5) - 0.5) * sp;
    float lb = 0.3 * (1.0 - sb / L) * (0.55 + 0.45 * h.x);
    float barb = smoothstep(0.012, 0.004, dd) * step(abs(y), lb) * step(0.0, sb) * step(sb, L) * (1.0 - 0.5 * abs(y) / max(lb, 0.01));
    // the ice is thicker along the stem: a soft frosted halo round it
    float halo = smoothstep(0.09, 0.0, abs(y)) * step(0.0, x) * step(x, L) * 0.22;
    b = max(b, max(max(stem, barb * 0.75), halo) * fade);
  }
  return b;
}`;

export function snow(k: Kit): Set3D {
  return passSet(k, /* glsl */ `
    float fr = T < 1.0 ? ease(T) : 1.0 - ease((T - 1.05) / 0.9);
    float ed = min(min(uv.x, 1.0 - uv.x) * uAspect, min(uv.y, 1.0 - uv.y));
    // the growth front: in from the frame, ragged with the crystals that lead it
    vec2 r1 = mat2(0.82, 0.57, -0.57, 0.82) * p, r2 = mat2(0.39, -0.92, 0.92, 0.39) * p;
    float n1 = fbmA(p * 1.1 + 3.1), n2 = fbmB(r1 * 3.4);
    float rid = 1.0 - abs(2.0 * fbmA(r2 * 2.2 + 0.7) - 1.0);
    float gd = ed * 2.0 - (n1 - 0.5) * 0.55 - (n2 - 0.5) * 0.16 - pow(rid, 4.0) * 0.12;
    float front = fr * 1.75 - 0.06;
    float m = smoothstep(front + 0.006, front - 0.03, gd);
    float depth = clamp((front - gd) / 0.5, 0.0, 1.0);
    // how thick it lies: heavy against the frame, a thin bloom over the middle (the scene still shows through there)
    float thick = 1.0 - smoothstep(0.0, 0.62, gd + (n2 - 0.5) * 0.25);
    float amt = m * mix(0.34, 0.72, thick) * (0.6 + 0.4 * depth);
    // the pane: the scene behind diffused through the cold glass
    vec2 rf = (vec2(fbmA(p * 2.0), fbmB(p * 2.0)) - 0.5) * 0.025 * m;
    vec3 s = stillBlur(uv + rf, 1.5 + 4.0 * m, smoothstep(1.0, 1.2, T));
    vec3 pane = s * mix(vec3(1.0), vec3(0.86, 0.93, 1.04), m) + vec3(0.015, 0.02, 0.03) * m;
    // the frost film: a fine crystalline grain, whiter where it is thick
    float grain = nz(p * 23.0 + 0.13).b;
    vec3 white = vec3(0.8, 0.86, 0.93) * (0.92 + 0.12 * grain);
    vec3 frost = mix(pane, white, amt * (0.85 + 0.15 * fbmB(p * 6.0 + 1.7)));
    // the ferns: big ones grown in from the frame, small ones leading the front; few over the thin middle
    float lead = (1.0 - smoothstep(0.0, 0.25, abs(gd - front + 0.08))) * step(fr, 0.98);
    float zone = m * max(thick, lead * 0.7);
    float fe = max(max(fern(p, 4.2, 3.1) * smoothstep(0.45, 0.85, thick), fern(p, 7.0, 0.0) * smoothstep(0.15, 0.6, thick)), fern(p, 12.0, 7.3) * 0.8);
    frost = mix(frost, vec3(0.93, 0.96, 1.0), fe * zone * 0.85);
    float sp = smoothstep(0.9, 0.98, nz(r1 * 19.0 + 0.37).b) * (0.5 + 0.5 * sin(uTime * 3.0 + p.x * 40.0)) * (0.3 + 0.7 * thick);
    frost += vec3(1.0) * sp * 0.45 * m;
    // the growing edge: fresh crystals (never a drawn line)
    float rim = (1.0 - smoothstep(0.0, 0.02, abs(gd - front))) * step(0.02, fr) * step(fr, 0.98) * (0.3 + 0.7 * grain);
    col = frost + vec3(0.9, 0.95, 1.0) * rim * 0.22;
    a = m;
    // flakes drifting down in front of the glass (near ones larger and soft)
    for (int L = 0; L < 2; L++) {
      float sz = L == 0 ? 9.0 : 4.5;
      vec2 fq = p * sz + vec2(sin(uTime * 0.4 + float(L)) * 0.3, uTime * (0.35 + float(L) * 0.25) + T * 1.5);
      vec2 id = floor(fq); vec2 o = h22(id + float(L) * 7.0);
      float on = step(1.0 - (T < 1.0 ? T : 2.0 - T) * 0.8, o.x);
      float dd = length(fract(fq) - 0.25 - o * 0.5);
      float fl = smoothstep(L == 0 ? 0.06 : 0.11, L == 0 ? 0.0 : 0.02, dd) * on * (L == 0 ? 0.85 : 0.5);
      col = mix(col, vec3(0.95, 0.97, 1.0), fl); a = max(a, fl);
    }`, {
    px: 1.25, head: FERN,
    game: (T, f) => { f.blur = T < 1 ? ease(T) : 1 - ease((T - 1.05) / 0.9); },
  });
}

// ------------------------------------------------------------------ rain: drops on the window, the glass fogging

export function rain(k: Kit): Set3D {
  return passSet(k, /* glsl */ `
    float wet = T < 1.0 ? ease(T) : 1.0 - ease((T - 1.05) / 0.92);
    float tt = uTime + T * 2.0;
    vec2 off = vec2(0.0); float dm = 0.0, rim = 0.0;
    // still drops beading on the glass
    for (int L = 0; L < 2; L++) {
      float gs = L == 0 ? 11.0 : 24.0;
      vec2 g = p * gs + float(L) * 3.7; vec2 id = floor(g); vec2 f = fract(g) - 0.5;
      vec2 o = h22(id); float h = h21(id + 9.1);
      vec2 cp = (o - 0.5) * 0.6;
      float r = (L == 0 ? 0.28 : 0.22) * (0.5 + h * 0.6) * step(h, wet * (L == 0 ? 0.9 : 0.6));
      vec2 d = (f - cp) / max(r, 1e-3); float q = dot(d, d);
      float msk = smoothstep(1.0, 0.8, q) * step(1e-3, r);
      // a drop is a small lens: it shows the scene round it, flipped and shrunk, darker at its rim
      off -= d * msk * r / gs * 2.2; dm = max(dm, msk); rim = max(rim, msk * smoothstep(0.35, 0.95, q));
    }
    // drops running down in their columns, trailing beads
    {
      vec2 g = p * vec2(7.0, 2.0); float col0 = floor(g.x); float h = h21(vec2(col0, 3.3));
      float sp = 0.25 + h * 0.35;
      float y = fract(-tt * sp * 0.5 + h * 7.0) * 2.0 - 0.6;
      vec2 d = vec2((fract(g.x) - 0.5 - sin(p.y * 14.0 + h * 6.0) * 0.12) * 1.4, (p.y + 0.5) * 2.0 - 1.0 - y);
      float dr = length(d * vec2(1.0, 0.75)) / 0.13;
      float msk = smoothstep(1.0, 0.7, dr) * step(h, wet * 0.95);
      off -= d * msk * 0.035; dm = max(dm, msk); rim = max(rim, msk * smoothstep(0.75, 1.0, dr));
      float trail = smoothstep(0.06, 0.0, abs(d.x)) * step(0.0, d.y) * smoothstep(0.9, 0.0, d.y) * step(h, wet * 0.95);
      dm = max(dm, trail * 0.4); off.x += d.x * trail * 0.02;
    }
    float isNew = smoothstep(1.0, 1.15, T);
    float fog = wet * 4.6;
    vec3 bg = stillBlur(uv, fog, isNew);
    bg = mix(bg, bg * vec3(0.82, 0.88, 0.98) + vec3(0.03, 0.035, 0.045), wet);
    vec2 ruv = uv + vec2(off.x / uAspect, off.y);
    vec3 drop = stillAt(ruv, 1.2, isNew) * 1.05 + 0.015;
    float spec = pow(clamp(dot(normalize(vec3(off * 60.0, 1.0)), normalize(vec3(-0.4, 0.6, 0.7))), 0.0, 1.0), 60.0);
    col = mix(bg, drop * (1.0 - rim * 0.55), dm) + vec3(0.95, 0.97, 1.0) * spec * dm * 0.5;
    a = smoothstep(0.0, 0.2, wet) * max(0.92, dm) + dm * 0.08 * wet;
    a = min(1.0, a);`, {
    px: 1.25,
    game: (T, f) => { f.blur = 0.8 * (T < 1 ? ease(T) : 1 - ease((T - 1.05) / 0.92)); },
  });
}

// ------------------------------------------------------------------ ripple: a drop into a still pond holding the scene

export function ripple(k: Kit): Set3D {
  return passSet(k, /* glsl */ `
    float wat = T < 1.0 ? ease(T / 0.95) : 1.0 - ease((T - 1.05) / 0.92);
    float dh = 0.0;
    vec2 grad = vec2(0.0);
    for (int i = 0; i < 3; i++) {
      float t0 = float(i) * 0.55;
      float tt = T - t0;
      if (tt <= 0.0) continue;
      vec2 cc = c + vec2(float(i) * 0.07 - 0.05, float(i) * -0.05) * float(min(i, 1));
      vec2 d = p - cc; float r = length(d) + 1e-4;
      float R = tt * 0.62;
      float x = r - R;
      float env = exp(-x * x * 26.0) * exp(-tt * 1.15) * smoothstep(0.0, 0.05, tt);
      float k2 = 70.0 - tt * 18.0;
      dh += sin(x * k2) * env;
      grad += d / r * cos(x * k2) * env;
    }
    float amp = 0.016 * (T < 1.0 ? 1.0 : 1.0 - smoothstep(1.15, 1.75, T));
    vec2 n = grad * amp;
    vec2 ruv = uv + n;
    vec3 s = stillAt(ruv, wat * 1.3, smoothstep(1.0, 1.12, T));
    // the water: clear, the scene under it bent by the rings; the sky's soft light on the crests, a glint of sun
    vec3 N = normalize(vec3(-grad * 0.9, 1.0));
    vec3 refl = mix(vec3(0.10, 0.12, 0.16), vec3(0.42, 0.48, 0.56), sat(uv.y * 0.6 + 0.2 + N.y * 4.0));
    float fres = 0.03 + 0.16 * sat(length(grad) * 0.6);  // mostly the scene bent under the water; the sky only grazes the crests
    float sp = pow(max(dot(N, normalize(vec3(-0.3, 0.55, 0.78))), 0.0), 40.0) * smoothstep(0.0, 0.5, length(grad));
    vec2 mp = vec2(-0.16 * uAspect, 0.3);
    float glit = exp(-length((p + n * 18.0 - mp) * vec2(3.0, 1.3)) * 14.0) * wat;
    col = mix(s, refl, wat * fres) * (1.0 + dh * 0.08) + vec3(1.0, 0.97, 0.9) * sp * 0.35 * (0.3 + wat) + vec3(1.0, 0.95, 0.82) * glit * 0.5;
    col = mix(col, s, (1.0 - wat) * (1.0 - smoothstep(0.0, 0.2, length(n) * 200.0)) * step(1.0, T));
    a = T < 1.0 ? smoothstep(0.0, 0.08, T) : 1.0 - smoothstep(0.82, 1.0, T - 1.0);`, { px: 1.25 });
}

// ------------------------------------------------------------------ ink: an indigo bloom in water

export function ink(k: Kit): Set3D {
  return passSet(k, /* glsl */ `
    float tk = T;
    vec2 d = p - c;
    vec2 w1 = vec2(fbmA(p * 0.8 + vec2(0.0, -tk * 0.1)), fbmB(p * 0.8 + vec2(tk * 0.08, 0.0))) - 0.5;
    vec2 w2 = vec2(fbmB(p * 2.1 + w1 * 1.5 + tk * 0.05), fbmA(p * 2.1 - w1 * 1.5)) - 0.5;
    vec2 q = d + w1 * (0.18 + 0.4 * min(tk, 1.0)) + w2 * 0.08;
    float r = length(q * vec2(1.0, 0.9));
    float fil = fbmA(q * 2.6 + tk * 0.15);
    // one field for the cloud's reach: it blooms out from the drop with curling lobes, and on the way out the water
    // clears from the middle the same way, the last of the ink drawn off to the corners
    float g = r + (fil - 0.5) * 0.22 + (fbmB(q * 1.4 + tk * 0.2) - 0.5) * 0.3;
    float dens;
    if (T < 1.0) {
      float R = easeOut(T) * (0.8 + 0.5 * uAspect);
      dens = smoothstep(R, R * 0.6 - 0.04, g);
      dens = max(dens, smoothstep(0.78, 1.0, T));
    } else {
      float Rc = ease((T - 1.04) / 0.9) * (1.3 + 0.6 * uAspect) - 0.36;  // (starts below the field's least, so no hole at the swap)
      dens = smoothstep(Rc - 0.02, Rc + 0.16, g) * (1.0 - smoothstep(0.92, 1.0, T - 1.0));
    }
    vec2 refr = w2 * 0.04 * dens;
    vec3 s = stillAt(uv + refr, 0.5 + dens * 2.0, smoothstep(1.0, 1.1, T));
    // the ink soaks the light out of the water, red and green first: the scene through its thin edge turns blue
    vec3 thru = s * exp(-dens * 3.0 * vec3(2.4, 1.7, 0.75));
    // where it is thick: a deep, quiet indigo with soft billows; curling threads only where it thins at the edge
    float edge = dens * (1.0 - dens) * 4.0;
    float th = pow(1.0 - abs(2.0 * fbmB(q * 3.2 + tk * 0.12) - 1.0), 5.0);
    float th2 = pow(1.0 - abs(2.0 * fbmA(q * 7.0 - tk * 0.08 + w1) - 1.0), 7.0);
    float bil = fbmA(q * 1.1 + w1 * 0.6 + tk * 0.06);
    vec3 deep = vec3(0.006, 0.008, 0.032) + vec3(0.016, 0.024, 0.085) * smoothstep(0.3, 0.8, bil);
    deep += vec3(0.03, 0.045, 0.16) * (th * 0.7 + th2 * 0.3) * (0.15 + 0.85 * edge);
    col = mix(thru, deep, smoothstep(0.3, 0.95, dens));
    col += vec3(0.07, 0.1, 0.3) * edge * (0.3 + 0.7 * th) * 0.3;
    a = smoothstep(0.0, 0.08, dens);`, { px: 1 });
}

// ------------------------------------------------------------------ dream: the scene caught in a glass bubble

export function dream(k: Kit): Set3D {
  return passSet(k, /* glsl */ `
    float Rfit = 0.5 * sqrt(uAspect * uAspect + 1.0);
    float R0 = Rfit * 1.35;
    vec2 ctr; float R; bool isNew = T >= 1.0;
    if (!isNew) {
      float e = ease(T / 0.72);
      R = mix(R0, 0.2, e);
      ctr = mix(vec2(0.0), vec2(c.x * 0.5, 0.04), e);
      float up = smoothstep(0.62, 1.0, T);
      ctr.y += up * up * 0.85; R *= 1.0 - up * 0.45;
    } else {
      float e = ease((T - 1.0) / 0.95);
      R = mix(0.12, R0, e);
      ctr = mix(vec2(c.x * 0.4, -0.85), vec2(0.0), easeOut((T - 1.0) / 0.8));
    }
    // the dream around it: indigo and violet haze, soft lights drifting up
    vec3 bgc = mix(vec3(0.004, 0.006, 0.02), vec3(0.035, 0.04, 0.11), fbmA(p * 0.6 + vec2(0.0, -uTime * 0.01)));
    bgc += vec3(0.06, 0.04, 0.12) * smoothstep(0.5, 0.9, fbmB(p * 1.3 + uTime * 0.02)) * 0.5;
    bgc += vec3(0.05, 0.03, 0.015) * smoothstep(0.1, -0.6, p.y);
    vec2 bg = p * 5.0 + vec2(0.0, -uTime * 0.12); vec2 bid = floor(bg); vec2 bo = h22(bid);
    float bk = smoothstep(0.2, 0.12, length(fract(bg) - 0.3 - bo * 0.4)) * step(0.72, bo.x);
    bgc += mix(vec3(1.0, 0.78, 0.45), vec3(0.75, 0.8, 1.0), bo.y) * bk * 0.12;
    vec2 q = (p - ctr) / R; float rr = length(q);
    col = bgc; a = 1.0;
    if (rr < 1.0) {
      float z = sqrt(1.0 - rr * rr);
      float dist = smoothstep(R0, R0 * 0.55, R);
      // the scene inside, lensed by the glass (a touch of colour fringing towards the rim)
      // a fisheye through the sphere: large, it is the screen itself; small, the whole screen bulges inside it
      vec2 base = q * mix(R0, Rfit * 0.98, dist) / mix(1.0, 0.58 + 0.42 * z, dist);
      vec2 cs = vec2(base.x / uAspect + 0.5, base.y + 0.5);
      float fr = dist * 0.012 * rr * rr;
      vec3 sc;
      if (isNew) sc = vec3(newAt(cs * (1.0 + fr) - fr * 0.5, 0.0).r, newAt(cs, 0.0).g, newAt(cs * (1.0 - fr) + fr * 0.5, 0.0).b);
      else sc = vec3(oldAt(cs * (1.0 + fr) - fr * 0.5, 0.0).r, oldAt(cs, 0.0).g, oldAt(cs * (1.0 - fr) + fr * 0.5, 0.0).b);
      float outside = 1.0 - step(abs(base.x), uAspect * 0.5) * step(abs(base.y), 0.5);
      // glass: a fresnel sheen of the violet sky, a thin film's colours swirling at the rim, a window highlight
      float fres = pow(1.0 - z, 2.6) * dist;
      vec3 env = mix(vec3(0.08, 0.09, 0.2), vec3(0.8, 0.82, 0.95), smoothstep(-0.2, 0.8, q.y));
      sc = mix(sc, env * 0.35 + bgc, outside);
      vec3 g = mix(sc, env, fres * 0.7);
      float film = rr * 2.6 + q.y * 0.8 + fbmA(q * 0.7 + uTime * 0.03) * 1.6 + uTime * 0.05;
      g += (0.5 + 0.5 * cos(TAU * (film + vec3(0.0, 0.33, 0.67)))) * pow(1.0 - z, 1.6) * dist * 0.16;
      float hl = exp(-length(q - vec2(-0.38, 0.45)) * 9.0) * 0.9 + exp(-length(q - vec2(0.42, -0.5)) * 14.0) * 0.25;
      g += vec3(1.0) * hl * dist;
      g *= 1.0 - smoothstep(0.9, 1.0, rr) * 0.5 * dist;
      col = mix(bgc, g, smoothstep(1.0, 0.985, rr));
    } else {
      // the glow the glass throws on the haze below it
      col += vec3(0.35, 0.38, 0.7) * exp(-(rr - 1.0) * 4.0) * 0.08;
    }
    a = T < 1.0 ? smoothstep(0.0, 0.04, T) : 1.0 - smoothstep(1.86, 2.0, T);`, { px: 1.25 });
}

// ------------------------------------------------------------------ blueprint: the screen redrawn as a cyanotype of itself

export function blueprint(k: Kit): Set3D {
  return passSet(k, /* glsl */ `
    float isNew = smoothstep(1.0, 1.14, T);
    float ly = T < 1.0 ? 1.04 - ease(T) * 1.1 : 1.04 - ease((T - 1.0) / 0.95) * 1.1;
    // the screen redrawn as a cyanotype: fine white ink lines on its edges (a crisp Sobel at full sharpness), a faint wash of its tones
    vec2 e = 1.0 / uRes;
    #define LS(o) lum(stillAt(uv + o, 0.0, isNew))
    float l = LS(vec2(0.0));
    float a1 = LS(vec2(-e.x, e.y)), a2 = LS(vec2(0.0, e.y)), a3 = LS(vec2(e.x, e.y));
    float b1 = LS(vec2(-e.x, 0.0)), b3 = LS(vec2(e.x, 0.0));
    float c1 = LS(vec2(-e.x, -e.y)), c2 = LS(vec2(0.0, -e.y)), c3 = LS(vec2(e.x, -e.y));
    float gx = (a3 + 2.0 * b3 + c3) - (a1 + 2.0 * b1 + c1), gy = (a1 + 2.0 * a2 + a3) - (c1 + 2.0 * c2 + c3);
    float ed = length(vec2(gx, gy)) * 0.25;
    float ln = smoothstep(0.035, 0.12, ed);
    // the paper: deep prussian blue, mottled where the solution pooled, a fine fibre, a faint drafting grid
    vec3 base = mix(vec3(0.006, 0.030, 0.115), vec3(0.016, 0.062, 0.19), fbmA(p * 1.3)) * (0.88 + 0.24 * fbmB(p * 7.0));
    base *= 0.92 + 0.12 * nz(gl_FragCoord.xy / 256.0).b;
    vec2 gp = gl_FragCoord.xy / (uRes.y / 40.0);
    float gl1 = max(1.0 - smoothstep(0.0, 0.035, abs(fract(gp.x) - 0.5) - 0.46), 1.0 - smoothstep(0.0, 0.035, abs(fract(gp.y) - 0.5) - 0.46));
    vec2 gq = gp / 5.0;
    float gl5 = max(1.0 - smoothstep(0.0, 0.012, abs(fract(gq.x) - 0.5) - 0.49), 1.0 - smoothstep(0.0, 0.012, abs(fract(gq.y) - 0.5) - 0.49));
    vec3 bp = base * (0.85 + 0.35 * l) + vec3(0.55, 0.75, 1.0) * (gl1 * 0.035 + gl5 * 0.06);
    // the sheet's ruled border and title block
    vec2 px = uv * uRes / max(uRes.y / 844.0, 0.5);
    vec2 sz = uRes / max(uRes.y / 844.0, 0.5);
    vec2 bd = min(px, sz - px);
    float frame = (1.0 - smoothstep(0.6, 1.4, abs(min(bd.x, bd.y) - 12.0))) + (1.0 - smoothstep(0.3, 0.9, abs(min(bd.x, bd.y) - 16.0))) * 0.6;
    vec2 tb = vec2(sz.x - px.x, px.y);
    float block = step(tb.x, 150.0) * step(tb.y, 58.0) * step(16.0, tb.x) * step(16.0, tb.y);
    float blockL = block * max(1.0 - smoothstep(0.3, 0.9, abs(tb.y - 37.0)), 1.0 - smoothstep(0.3, 0.9, abs(tb.x - 96.0)) * step(tb.y, 37.0));
    float edgeB = (1.0 - smoothstep(0.3, 1.0, abs(tb.x - 150.0))) * step(16.0, tb.y) * step(tb.y, 58.0) + (1.0 - smoothstep(0.3, 1.0, abs(tb.y - 58.0))) * step(16.0, tb.x) * step(tb.x, 150.0);
    bp += vec3(0.8, 0.9, 1.0) * clamp(frame + blockL + edgeB, 0.0, 1.0) * 0.55;
    bp = mix(bp, vec3(0.80, 0.90, 1.0), ln * 0.78);
    // the scan line, laying the paper as it goes (a soft shadow just ahead of it)
    float dy = uv.y - ly;
    float drawn = T < 1.0 ? smoothstep(-0.002, 0.002, dy) : smoothstep(0.002, -0.002, dy);
    float lineG = exp(-abs(dy) * 180.0) * 1.1 + exp(-abs(dy) * 28.0) * 0.16;
    float on = step(-0.04, ly) * step(ly, 1.04);
    col = bp + vec3(0.5, 0.85, 1.0) * lineG * on;
    float sh = (T < 1.0 ? smoothstep(0.0, -0.03, dy) : smoothstep(0.0, 0.03, dy)) * 0.3 * on;
    a = max(drawn, lineG * on * 0.8);
    col *= a > 0.0 ? 1.0 : 0.0;
    shadeIn(col, a, sh);`, { px: 1.25 });
}
