// [owl27] The plump re-sculpt. Every owl model (public/models/owls/<id>.glb, built as a toy in Blender) is reshaped once
// when it loads, into a cuter, fatter, fluffier bird: a fat pear body (wider and deeper at the belly, a little squatter),
// a bigger round head sunk into the shoulders with almost no neck, legs shortened so only feathered stumps and toes
// peek out and short ear tufts. The head (with its hand-painted face, bill and eye patches) only grows as a whole, so
// the face keeps the toy's own proportions. The painted plumage keeps its UVs, so every species keeps its own markings.
//
// One smooth deformation field per part (body and wings and tail share the body's, so a folded wing still hugs the fatter
// flank; the head, its tufts, bill, brows and jaw share a similarity about the neck), applied to:
//   - the rig sheet (pivots, anchors, eyes, measurements) synchronously, so a model's joints are laid out before it loads
//     (sculptRig, cached per model);
//   - the loaded GLB's geometry, normals (through the field's Jacobian, so seams stay sharp) and the wings' 'spread'
//     morph target, and its outfit anchors' positions and scales (sculptScene, once per cached GLB).
// `?sculpt=0` in a dev URL shows the models as they were built (before/after comparisons).
import * as THREE from 'three';
import type { OwlRigData, V3 } from './rigtypes.ts';

export interface SculptParams {
  /** top of the toes (mm): the legs shorten above it */
  toeTop: number;
  /** how far the body, wings, tail and head sink (mm) as the legs shorten */
  drop: number;
  /** the legs' compression runs from toeTop to here (original mm); above it a leg just sinks by `drop` */
  legTo: number;
  /** body bottom and shoulders after the drop (mm) */
  y0: number; y1: number;
  /** the body's height squash about its bottom */
  sy: number;
  /** body axis depth (mm) and half depth */
  zc: number; hd: number;
  /** radial gains at the belly (x, z) and the belly's extra forward bulge (share of the half depth) */
  wide: number; deep: number; belly: number;
  /** head scale about the neck pivot and how far the head sinks into the shoulders (mm) */
  head: number; sink: number;
  /** ear tufts keep this share of their length */
  tuft: number;
  /** the bill keeps this share of its size (about its base) and tucks back this far (mm) */
  beak: number; tuck: number;
  /** original neck pivot (mm) */
  neck: V3;
}

/** Off in a dev URL with ?sculpt=0 (before/after shots). */
export const SCULPT_ON = !(typeof location !== 'undefined' && /[?&]sculpt=0\b/.test(location.search));

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** The re-sculpt's knobs for a model (from its rig sheet). */
export function sculptParams(id: string, r: OwlRigData): SculptParams {
  const d = r.dims;
  const toeTop = clamp(0.075 * d.bodyW, 1.4, 2.2);
  const bottom = d.bodyZ0 - 1.0;
  // long-legged birds (barn, burrowing) keep a touch more leg: a stump of feathered shin above the toes
  const target = toeTop + (id === 'burrowing' ? 2.4 : 1.5);
  const drop = SCULPT_ON ? Math.max(0, bottom - target) * 0.92 : 0;
  const y0 = bottom - drop;
  const special = id === 'gingerbread' || id === 'snowman';
  const on = SCULPT_ON ? 1 : 0;
  return {
    toeTop, drop, legTo: bottom + 2.2, y0, y1: d.bodyZ1 - drop, sy: 1 - 0.07 * on,
    zc: (r.pivots.body?.[2] ?? 0) + 0.8, hd: d.bodyD / 2,
    wide: (special ? 0.1 : 0.17) * on, deep: (special ? 0.08 : 0.14) * on, belly: (special ? 0.04 : 0.1) * on,
    head: 1 + 0.18 * on, sink: d.headH * 0.07 * on,
    tuft: id === 'meowl' || id === 'snowman' ? 1 : 1 - 0.3 * on,
    // (the painted bill is part of the hand-painted face: it keeps its size and place on the disc)
    beak: 1, tuck: 0,
    neck: r.pivots.head ?? [0, d.bodyZ1 - 1.5, 0],
  };
}

// ------------------------------------------------------------------ the fields (absolute toy mm, game frame)
export type Part = 'body' | 'head' | 'leg' | 'tuft' | 'beak';

/** The legs: toes untouched, the shin squeezed, everything above the squeeze sunk by `drop`. */
function legY(p: SculptParams, y: number): number {
  if (y <= p.toeTop || p.drop <= 0) return y;
  if (y >= p.legTo) return y - p.drop;
  const k = (p.legTo - p.drop - p.toeTop) / (p.legTo - p.toeTop);
  return p.toeTop + (y - p.toeTop) * k;
}

/** The body's bell: how much of the belly's fullness a height gets (0 bottom .. 1 shoulders after the drop). */
function bell(p: SculptParams, y: number): number {
  const k = (y - p.y0) / Math.max(1, (p.y1 - p.y0) * p.sy);
  return Math.exp(-(((k - 0.36) / 0.34) ** 2));
}

/** Body, wings and tail: sunk, squatted, fattened into a pear. */
export function bodyField(p: SculptParams, v: V3, out: V3 = [0, 0, 0]): V3 {
  let y = v[1] - p.drop;
  y = p.y0 + (y - p.y0) * p.sy;
  const b = bell(p, y);
  const dz = v[2] - p.zc;
  const front = dz > 0 ? smooth(0, p.hd, dz) ** 1.4 : 0;
  out[0] = v[0] * (1 + p.wide * b);
  out[1] = y;
  out[2] = p.zc + dz * (1 + p.deep * b) + p.belly * p.hd * b * front;
  return out;
}

/** The head's similarity: about the neck, which rides the body's field and sinks into the shoulders. */
export function headField(p: SculptParams, v: V3, out: V3 = [0, 0, 0]): V3 {
  const n = bodyField(p, p.neck, [0, 0, 0]);
  out[0] = n[0] + (v[0] - p.neck[0]) * p.head;
  out[1] = n[1] - p.sink + (v[1] - p.neck[1]) * p.head;
  out[2] = n[2] + (v[2] - p.neck[2]) * p.head;
  return out;
}

export function legField(p: SculptParams, v: V3, out: V3 = [0, 0, 0]): V3 {
  out[0] = v[0]; out[1] = legY(p, v[1]); out[2] = v[2];
  return out;
}

/** Map a point of a part. `about` is the part's own root (a tuft's pivot, the bill's base) for the parts that shrink. */
export function field(p: SculptParams, part: Part, v: V3, about?: V3, out: V3 = [0, 0, 0]): V3 {
  if (part === 'body') return bodyField(p, v, out);
  if (part === 'leg') return legField(p, v, out);
  if ((part === 'tuft' || part === 'beak') && about) {
    const k = part === 'tuft' ? p.tuft : p.beak;
    const w: V3 = [about[0] + (v[0] - about[0]) * k, about[1] + (v[1] - about[1]) * k, about[2] + (v[2] - about[2]) * k - (part === 'beak' ? p.tuck : 0)];
    return headField(p, w, out);
  }
  return headField(p, v, out);
}

/** The field's local stretch along x, y, z at a point (for an anchor's scale). */
function stretch(p: SculptParams, part: Part, v: V3): V3 {
  if (part === 'head' || part === 'tuft' || part === 'beak') return [p.head, p.head, p.head];
  if (part === 'leg') return [1, 1, 1];
  // the height: the field's own local stretch; across: how far the body's surface moved out at that height (the
  // forward belly bulge is no stretch of a band round the body, so a scarf or a satchel strap still fits snug)
  const e = 0.25, y = v[1], c = field(p, part, [0, y, p.zc]);
  const up = field(p, part, [v[0], v[1] + e, v[2]]), at = field(p, part, v);
  const side = field(p, part, [p.hd, y, p.zc]), back = field(p, part, [0, y, p.zc - p.hd]);
  const sx = (side[0] - c[0]) / p.hd, sz = (c[2] - back[2]) / p.hd;
  return [sx, Math.hypot(up[0] - at[0], up[1] - at[1], up[2] - at[2]) / e, sz];
}

// ------------------------------------------------------------------ the rig sheet
const JOINT_PART: Record<string, Part> = {
  root: 'body', body: 'body', wing_l: 'body', wing_r: 'body', hand_l: 'body', hand_r: 'body', tail: 'body',
  leg_l: 'leg', leg_r: 'leg', head: 'head', jaw: 'head', brow_l: 'head', brow_r: 'head', tuft_l: 'head', tuft_r: 'head',
};
export const partOfJoint = (name: string): Part => JOINT_PART[name] ?? 'body';

const rigs = new Map<string, { rig: OwlRigData; p: SculptParams }>();

/** The rig sheet of a model as re-sculpted (cached). */
export function sculptRig(id: string, r: OwlRigData): { rig: OwlRigData; p: SculptParams } {
  const hit = rigs.get(id);
  if (hit) return hit;
  const p = sculptParams(id, r);
  const pivots: Record<string, V3> = {};
  for (const [k, v] of Object.entries(r.pivots)) pivots[k] = field(p, partOfJoint(k), v);
  const anchors: OwlRigData['anchors'] = {};
  for (const [k, a] of Object.entries(r.anchors)) {
    const part = partOfJoint(a.bone);
    const s = stretch(p, part, a.at);
    anchors[k] = { at: field(p, part, a.at), bone: a.bone, scale: a.scale * (part === 'body' ? (s[0] + s[2]) / 2 : s[0]) };
  }
  const eyes: OwlRigData['eyes'] = {};
  for (const [k, e] of Object.entries(r.eyes)) eyes[k] = { at: headField(p, e.at), axis: e.axis, r: e.r * p.head, patch: e.patch * p.head };
  const d = r.dims;
  const bz0 = bodyField(p, [0, d.bodyZ0, 0])[1], bz1 = bodyField(p, [0, d.bodyZ1, 0])[1];
  const hc = headField(p, [0, d.headZ, 0]);
  const tuftTop = headField(p, [0, d.tuftTop, 0])[1];
  const top = Math.max(tuftTop, headField(p, [0, d.headZ + d.headH * 0.52, 0])[1]);
  const dims: OwlRigData['dims'] = {
    ...d, bodyZ0: bz0, bodyZ1: bz1, bodyW: d.bodyW * (1 + p.wide * 0.85), bodyD: d.bodyD * (1 + p.deep * 0.85 + p.belly * 0.4),
    headZ: hc[1], headW: d.headW * p.head, headH: d.headH * p.head, headD: d.headD * p.head,
    faceY: headField(p, [0, d.eyeZ, d.faceY])[2], eyeX: d.eyeX * p.head, eyeZ: headField(p, [0, d.eyeZ, 0])[1],
    tuftTop, chin: d.chin !== undefined ? headField(p, [0, d.chin, 0])[1] : undefined,
  };
  const height = top;
  const min: V3 = [r.min[0] * (1 + p.wide * 0.8), 0, r.min[2] * (1 + p.deep * 0.8)];
  const max: V3 = [r.max[0] * (1 + p.wide * 0.8), height, r.max[2] * (1 + p.deep * 0.8) + p.belly * p.hd];
  const out = { rig: { ...r, pivots, anchors, eyes, dims, height, min, max }, p };
  rigs.set(id, out);
  return out;
}

// ------------------------------------------------------------------ the loaded model
const GLB_PART = (joint: string, mesh: string): Part =>
  /^beak|^jaw_mesh/.test(mesh) ? 'beak' : /^tuft_/.test(mesh) && joint.startsWith('tuft') ? 'tuft' : partOfJoint(joint);

/**
 * Re-sculpt a loaded GLB scene in place (once, on the cached original every owl clones): its meshes' vertices, normals
 * and morph targets, and its anchors, from the original rig sheet `r0` to the re-sculpted one `r1`.
 */
export function sculptScene(id: string, scene: THREE.Object3D, r0: OwlRigData, r1: OwlRigData, p: SculptParams) {
  if (!SCULPT_ON) return;
  scene.updateMatrixWorld(true);
  const done = new Set<THREE.BufferGeometry>();
  const joints = new Set(Object.keys(r0.pivots));
  // the bill's base (the back of its top, where it leaves the disc), measured from its own geometry
  let beakBase: V3 | undefined;
  const beak = scene.getObjectByName('beak_mesh') as THREE.Mesh | undefined;
  if (beak?.isMesh) {
    const bb = new THREE.Box3().setFromObject(beak);
    beakBase = [(bb.min.x + bb.max.x) / 2, bb.min.y + (bb.max.y - bb.min.y) * 0.72, bb.min.z];
  }
  const tmp: V3 = [0, 0, 0], o: V3 = [0, 0, 0];
  scene.traverse((jn) => {
    if (!joints.has(jn.name) || jn.name === 'root') return;
    const J0 = r0.pivots[jn.name], J1 = r1.pivots[jn.name];
    if (!J0 || !J1) return;
    const jointWorldInv = jn.matrixWorld.clone().invert();
    for (const c of jn.children) {
      if (joints.has(c.name) || c.name === 'eye_l' || c.name === 'eye_r') continue;
      if (c.name.startsWith('anchor_')) {
        const part = partOfJoint(jn.name);
        const at: V3 = [J0[0] + c.position.x, J0[1] + c.position.y, J0[2] + c.position.z];
        const q = field(p, part, at);
        c.position.set(q[0] - J1[0], q[1] - J1[1], q[2] - J1[2]);
        const s = stretch(p, part, at);
        c.scale.multiply(new THREE.Vector3(s[0], s[1], s[2]));
        c.updateMatrix();
        continue;
      }
      c.traverse((n) => {
        const m = n as THREE.Mesh;
        if (!m.isMesh) return;
        const part = GLB_PART(jn.name, m.name);
        const about: V3 | undefined = part === 'tuft' ? J0 : part === 'beak' ? beakBase : undefined;
        let g = m.geometry;
        if (done.has(g)) { g = g.clone(); m.geometry = g; }
        done.add(g);
        // the mesh's frame relative to its joint (translation and the odd scale; the joint frames are translations)
        const rel = jointWorldInv.clone().multiply(m.matrixWorld), relInv = rel.clone().invert();
        const nrm = new THREE.Matrix3().getNormalMatrix(rel);
        const pos = g.getAttribute('position') as THREE.BufferAttribute;
        const nor = g.getAttribute('normal') as THREE.BufferAttribute | undefined;
        const morph = g.morphAttributes.position as THREE.BufferAttribute[] | undefined;
        const v = new THREE.Vector3(), w = new THREE.Vector3(), nn = new THREE.Vector3();
        const F = (x: number, y: number, z: number, into: THREE.Vector3) => {
          tmp[0] = x; tmp[1] = y; tmp[2] = z;
          field(p, part, tmp, about, o);
          return into.set(o[0] - J1[0], o[1] - J1[1], o[2] - J1[2]).applyMatrix4(relInv);
        };
        const base: THREE.Vector3[] = [];
        const e = 0.05;
        const a = new THREE.Vector3(), bx = new THREE.Vector3(), by = new THREE.Vector3(), bz = new THREE.Vector3();
        const Jm = new THREE.Matrix3();
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i).applyMatrix4(rel).add(new THREE.Vector3(J0[0], J0[1], J0[2]));
          F(v.x, v.y, v.z, a);
          base.push(a.clone());
          if (nor) {
            // normals through the inverse transpose of the field's Jacobian (finite differences)
            F(v.x + e, v.y, v.z, bx).sub(a).divideScalar(e);
            F(v.x, v.y + e, v.z, by).sub(a).divideScalar(e);
            F(v.x, v.y, v.z + e, bz).sub(a).divideScalar(e);
            Jm.set(bx.x, by.x, bz.x, bx.y, by.y, bz.y, bx.z, by.z, bz.z);
            const det = Jm.determinant();
            if (Math.abs(det) > 1e-6) {
              nn.fromBufferAttribute(nor, i).applyMatrix3(nrm);
              Jm.invert().transpose();
              nn.applyMatrix3(Jm).normalize();
              nor.setXYZ(i, nn.x, nn.y, nn.z);
            }
          }
        }
        if (morph) {
          const relative = g.morphTargetsRelative;
          for (const ma of morph) {
            for (let i = 0; i < ma.count; i++) {
              w.fromBufferAttribute(ma, i);
              if (relative) w.add(v.fromBufferAttribute(pos, i));
              w.applyMatrix4(rel).add(new THREE.Vector3(J0[0], J0[1], J0[2]));
              F(w.x, w.y, w.z, a);
              if (relative) a.sub(base[i]);
              ma.setXYZ(i, a.x, a.y, a.z);
            }
            ma.needsUpdate = true;
          }
        }
        for (let i = 0; i < pos.count; i++) pos.setXYZ(i, base[i].x, base[i].y, base[i].z);
        pos.needsUpdate = true;
        if (nor) nor.needsUpdate = true;
        g.computeBoundingBox();
        g.computeBoundingSphere();
      });
    }
  });
  void id;
}
