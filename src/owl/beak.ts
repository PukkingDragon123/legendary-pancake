// [owl27] A small hooked bill tucked into the facial disc: a curved, tapering horn (built in the head's toy-millimetre
// frame), the species' own bill colour, a darker hooked tip and a waxy cere where it leaves the feathers. It stands in
// for the toy's rounded bill on every real species; the special skins keep their own (a carrot, a kitten's nose...).
import * as THREE from 'three';

export interface BeakSpec {
  /** bill length along its curve, width and depth at the base (mm) */
  len: number; w: number; h: number;
  /** colours: the horn, its tip, the cere at the base */
  col: string; tip: string; cere: string;
}

/** The bill's geometry: base at the origin, reaching out along +z and curving down (-y) to a hooked point. */
export function beakGeometry(s: BeakSpec): THREE.BufferGeometry {
  const NS = 14, NR = 14;
  const pos: number[] = [], colr: number[] = [], idx: number[] = [];
  const c0 = new THREE.Color(s.col), c1 = new THREE.Color(s.tip), cc = new THREE.Color(s.cere);
  const reach = s.len * 0.62, drop = s.len * 0.86;
  const centre = (t: number) => new THREE.Vector3(0, -drop * t ** 1.75 + s.h * 0.08 * Math.sin(t * Math.PI), reach * Math.sin(t * 1.35) / Math.sin(1.35));
  const col = new THREE.Color();
  for (let i = 0; i <= NS; i++) {
    const t = i / NS;
    const c = centre(t);
    const ahead = centre(Math.min(1, t + 0.02)).sub(centre(Math.max(0, t - 0.02))).normalize();
    const side = new THREE.Vector3(1, 0, 0);
    const up = new THREE.Vector3().crossVectors(ahead, side).normalize().negate();
    if (up.y < 0) up.negate();
    // the section: wide and soft at the base, a ridged top (the culmen), narrowing fast to the hook
    const hw = (s.w / 2) * (1 - t) ** 0.72 * (1 - 0.1 * t) + 0.02;
    const hh = (s.h / 2) * (1 - t) ** 0.55 + 0.02;
    col.copy(c0).lerp(c1, THREE.MathUtils.smoothstep(t, 0.45, 0.95)).lerp(cc, (1 - THREE.MathUtils.smoothstep(t, 0.0, 0.18)) * 0.7);
    for (let j = 0; j < NR; j++) {
      const a = (j / NR) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      // a little keel on top, a flatter underside
      const yk = sa > 0 ? sa ** 0.8 * 1.08 : sa * 0.82;
      const p = c.clone().addScaledVector(side, ca * hw * (sa > 0 ? 1 - 0.18 * sa : 1)).addScaledVector(up, yk * hh);
      pos.push(p.x, p.y, p.z);
      colr.push(col.r, col.g, col.b);
    }
  }
  for (let i = 0; i < NS; i++) for (let j = 0; j < NR; j++) {
    const a = i * NR + j, b = i * NR + ((j + 1) % NR), c = a + NR, d = b + NR;
    idx.push(a, c, b, b, c, d);
  }
  // the tip closes on a point
  const tip = centre(1);
  const ti = pos.length / 3;
  pos.push(tip.x, tip.y, tip.z);
  colr.push(c1.r, c1.g, c1.b);
  for (let j = 0; j < NR; j++) idx.push(NS * NR + j, ti, NS * NR + ((j + 1) % NR));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const mats = new Map<string, THREE.MeshStandardMaterial>();
/** A bill: a glossy horn (one shared material per colour set). */
export function makeBeak(s: BeakSpec): THREE.Mesh {
  const key = 'beak';
  let m = mats.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.36, metalness: 0, envMapIntensity: 0.9 });
    m.name = 'owl-beak';
    mats.set(key, m);
  }
  const mesh = new THREE.Mesh(beakGeometry(s), m);
  mesh.name = 'beak27';
  mesh.castShadow = true;
  return mesh;
}
