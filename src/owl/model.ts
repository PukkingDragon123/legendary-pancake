// Pip and every owl: hand-painted faceted toys, modelled in Blender in the style of the owner's Gacha Garage capsule
// toys (art/blender/owls/owl.py, docs/ART-STYLE.md). Each model is a GLB in public/models/owls/<id>.glb: a rigid-part
// hierarchy (body > head > tufts, jaw ...; wings, tail; legs) on one 2048 px brush-painted atlas, plus two eye decal
// patches cut from the head's own facets on which the game draws simple ink-dot eyes (src/owl/eyes.ts), so Pip can
// blink, smile and swoon. Anchor nodes (anchor_head / face / neck / chest / back / hold) carry outfit pieces
// (src/owl/outfits.ts), scaled to the wearer.
//
// buildOwl(look) returns at once: the joints are laid out from the rig sheet (src/owl/rig.gen.ts) so OwlActor can
// animate straight away, and the painted meshes drop in when the GLB has loaded (`ready`; instantly when it is
// already cached: preloadOwls()). Nothing is shown until then: no stand-in owl.
import * as THREE from 'three';
import { PX, type Vec3 } from '../gfx/box.ts';
import { col } from '../gfx/color.ts';
import { loadGLB } from '../gfx/glb.ts';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { OwlEye, type OwlEyeLook } from './eye3d.ts';
import { MEOWL_IRIS } from './meowl.ts';
import { makeBeak } from './beak.ts';
import { sculptRig, sculptScene } from './sculpt.ts';
import { geoOf, type Geo } from './geo.ts';
import { dropFur, furShells, furUniforms, softTwin, type FurUniforms } from './fur.ts';
import { softUniforms, type SoftUniforms } from './soft.ts';
import { dressModel, type Dressing } from './outfits.ts';
import { OWL_RIGS } from './rig.gen.ts';
import type { OwlRigData } from './rigtypes.ts';
import { SPECIAL_SKIN } from './skins.ts';
import { resolveSpecies, speciesOf, type SpeciesDef } from './species.ts';
export { owlBoxes } from './legacy.ts';

/** Model px (the old voxel unit, 16 per world unit) per toy millimetre: a tawny's ~44 mm is the old Pip's height. */
export const MM = 0.56;
/** World units per toy millimetre. */
export const MM_WORLD = MM * PX;

export type OutfitSlot = 'head' | 'face' | 'neck' | 'body' | 'back';

export interface OwlLook {
  /** 'owl' (plain species plumage), 'meowl' (kitten head), or a special skin id (gingerbread...) */
  skin?: string;
  /** real owl species the body is modelled on (see species registry). Source of truth. */
  species?: string;
  /** legacy coat id; still read for old saves and Meowl coats */
  palette: string;
  outfit: Partial<Record<OutfitSlot, string>>;
  /** Queen Neve's model (an elegant snowy owl lady with her regalia) */
  feminine?: boolean;
  /** something carried under the right wing ('scepter': part of the queen's model) */
  held?: string;
}

export type BoneName = 'body' | 'head' | 'tuftL' | 'tuftR' | 'browL' | 'browR' | 'jaw' | 'wingL' | 'wingR' | 'handL' | 'handR' | 'tail' | 'legL' | 'legR';
export const BONES: BoneName[] = ['body', 'head', 'tuftL', 'tuftR', 'browL', 'browR', 'jaw', 'wingL', 'wingR', 'handL', 'handR', 'tail', 'legL', 'legR'];
/** The GLB's joint node names. */
const GLB: Record<BoneName, string> = {
  body: 'body', head: 'head', tuftL: 'tuft_l', tuftR: 'tuft_r', browL: 'brow_l', browR: 'brow_r', jaw: 'jaw',
  wingL: 'wing_l', wingR: 'wing_r', handL: 'hand_l', handR: 'hand_r', tail: 'tail', legL: 'leg_l', legR: 'leg_r',
};
const PARENT: Partial<Record<BoneName, BoneName>> = {
  head: 'body', tuftL: 'head', tuftR: 'head', browL: 'head', browR: 'head', jaw: 'head', wingL: 'body', wingR: 'body',
  handL: 'wingL', handR: 'wingR', tail: 'body',
};
export type Pivots = Record<BoneName, Vec3>;
export type AnchorName = 'anchor_head' | 'anchor_face' | 'anchor_neck' | 'anchor_chest' | 'anchor_back' | 'anchor_hold';

export interface OwlRig {
  root: THREE.Group;
  /** one group per joint (the actor turns these); missing joints are empty groups */
  bones: Record<BoneName, THREE.Group>;
  /** world-unit height of the model */
  height: number;
  dispose(): void;
}

export interface OwlModel {
  /** the GLB this look shows (a species id, a skin id or 'queen') */
  id: string;
  rig: OwlRig;
  eyes: [OwlEye, OwlEye];
  /** [owl27] the 3D eyes (their position is the dome's centre in the head's frame; userData.eyeR its radius) */
  eyeMeshes: THREE.Mesh[];
  look: OwlLook;
  height: number;
  /** this owl's measurements in model px (legacy Geo, overridden from the toy's rig sheet) */
  g: Geo;
  /** joint pivots (model px, absolute) and the joints' rest offsets from their parents (model px) */
  pivots: Pivots;
  rest: Pivots;
  /** the head's centre above its pivot (model px) */
  headUp: number;
  species: SpeciesDef;
  /** outfit anchors (filled when the GLB is in) */
  anchors: Partial<Record<AnchorName, THREE.Object3D>>;
  /** resolves once the painted model is in place (and the outfit pieces that exist are on) */
  ready: Promise<void>;
  loaded: boolean;
  /** the wing meshes (left, right) whose 'spread' morph target opens the folded wing to its full span */
  spread: [THREE.Mesh[], THREE.Mesh[]];
  /** the downy fluff's shells (src/owl/fur.ts): body and legs, head; the actor sways them */
  fur: { body: FurUniforms; head: FurUniforms; /** [owl27] the ear tufts' own down */ tuft?: FurUniforms } | null;
  /** [owl27] the soft body of the body and the head (src/owl/soft.ts): the actor wobbles, breathes and dents them */
  soft: { body: SoftUniforms; head: SoftUniforms };
  /** [owl27] each joint's toy-millimetre frame (the part's vertices live here; soft-body positions are in it) */
  frames: Record<BoneName, THREE.Group>;
  dispose(): void;
}

/** Which GLB a look shows: the queen, a special skin, or the species (falling back to the tawny while a model is missing). */
export function modelIdOf(look: Pick<OwlLook, 'skin' | 'species' | 'palette' | 'feminine'>): string {
  const skin = look.skin && look.skin !== 'owl' ? look.skin : null;
  if (skin && OWL_RIGS[skin]) return skin;
  const sp = resolveSpecies(look).id;
  return OWL_RIGS[sp] ? sp : 'tawny';
}

export const owlPath = (id: string) => `owls/${id}.glb`;
/** [owl27] skins whose bill is their own (a carrot, a kitten's nose, a gilded beak, iced dough) */
const SKINNED_BILL = new Set(['gingerbread', 'snowman', 'meowl', 'celestial']);
/** a hex colour darkened toward a deep horn (the bill's tip) */
const shade = (hex: string, k: number) => '#' + new THREE.Color(hex).lerp(new THREE.Color(0x231d1a), k).getHexString();
const lidCache = new Map<string, string | null>();
/** [owl27] The coat's colour in a ring just round the left eye (sampled from the head's painted atlas), a shade deeper. */
function lidColourOf(id: string, head: THREE.Mesh | undefined, eye: THREE.Mesh, rMm: number): string | null {
  if (lidCache.has(id)) return lidCache.get(id)!;
  let out: string | null = null;
  try {
    const mat = head?.material as THREE.MeshStandardMaterial | undefined;
    const img = mat?.map?.image as CanvasImageSource & { width: number; height: number } | undefined;
    const pos = head?.geometry.getAttribute('position'), uv = head?.geometry.getAttribute('uv');
    if (head && img && pos && uv && typeof document !== 'undefined') {
      const N = 256, cv = document.createElement('canvas');
      cv.width = cv.height = N;
      const cx = cv.getContext('2d', { willReadFrequently: true })!;
      cx.drawImage(img, 0, 0, N, N);
      const px = cx.getImageData(0, 0, N, N).data;
      // the eye's centre in the head mesh's own (millimetre) frame
      let top: THREE.Object3D = head;
      while (top.parent) top = top.parent;
      top.updateMatrixWorld(true);
      const e = head.worldToLocal(eye.getWorldPosition(new THREE.Vector3()));
      const acc = new THREE.Color(0, 0, 0), c = new THREE.Color(), v = new THREE.Vector3();
      let n = 0;
      for (let i = 0; i < pos.count; i++) {
        const d = v.fromBufferAttribute(pos, i).distanceTo(e);
        if (d < rMm * 1.05 || d > rMm * 1.7) continue;
        const u = uv.getX(i), w = uv.getY(i);
        const x = Math.min(N - 1, Math.max(0, Math.floor(u * N))), y = Math.min(N - 1, Math.max(0, Math.floor(w * N)));
        const k = (y * N + x) * 4;
        c.setRGB(px[k] / 255, px[k + 1] / 255, px[k + 2] / 255, THREE.SRGBColorSpace);
        acc.r += c.r; acc.g += c.g; acc.b += c.b; n++;
      }
      if (n > 6) out = '#' + acc.multiplyScalar(0.86 / n).getHexString();
    }
  } catch { out = null; }
  lidCache.set(id, out);
  return out;
}

let white: THREE.DataTexture | null = null;
/** a fur mask that grows the same length everywhere */
function whiteMask(): THREE.DataTexture {
  if (!white) { white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.needsUpdate = true; }
  return white;
}
/** models without downy fluff (baked dough, packed snow) */
const NO_FUR = new Set(['gingerbread', 'snowman']);
/** the painted parts that grow fluff: the body, the head, the feathered legs, a kitten's ears */
const FURRY = /^(body|head|leg_[lr]k?|tuft_[lr])_mesh$/;

// ------------------------------------------------------------------ loading
type GLTFLike = { scene: THREE.Object3D };
const loaded = new Map<string, GLTFLike>();
const loading = new Map<string, Promise<GLTFLike | null>>();

function fetchOwl(id: string): Promise<GLTFLike | null> {
  let p = loading.get(id);
  if (!p) {
    p = loadGLB(owlPath(id)).then((g) => {
      prepare(g.scene);
      // [owl27] the plump re-sculpt (src/owl/sculpt.ts): once, on the cached original every owl clones
      const r0 = OWL_RIGS[id];
      if (r0) { const s = sculptRig(id, r0); sculptScene(id, g.scene, r0, s.rig, s.p); }
      loaded.set(id, g);
      return g;
    }, (e) => { console.warn('owl model failed', id, e); return null; });
    loading.set(id, p);
  }
  return p;
}

/** The owls are lit like everything else (v4: ACES, sun, sky fill, an environment map): a matte feathered coat whose
 * roughness map makes the bill and talons glossy, and whose normal map (the painted feathers' relief) catches the light.
 * The eye decals never cast shadows. (An old faceted toy shipped without normals is still shaded flat.) */
function prepare(scene: THREE.Object3D) {
  scene.traverse((n) => {
    const m = n as THREE.Mesh;
    if (!m.isMesh) return;
    if (m.name.startsWith('eye_')) { m.castShadow = false; m.receiveShadow = false; return; }
    const mat = m.material as THREE.MeshStandardMaterial;
    if (mat && !m.geometry.attributes.normal && !mat.flatShading) { mat.flatShading = true; mat.needsUpdate = true; }
    if (mat && mat.map && !mat.userData.owl) {
      mat.userData.owl = true;
      if (mat.roughnessMap) { mat.roughness = 1; mat.roughnessMap.magFilter = THREE.LinearFilter; } // (feathers ~0.86, bill and talons ~0.35)
      else mat.roughness = Math.max(mat.roughness ?? 1, 0.72);
      mat.metalness = 0;
      if (mat.normalMap) mat.normalMap.magFilter = THREE.LinearFilter;
      if (mat.emissiveMap) mat.emissiveMap.magFilter = THREE.NearestFilter; // (the celestial owl's stars)
      else { mat.emissive = new THREE.Color(0xffffff); mat.emissiveMap = mat.map; mat.emissiveIntensity = 0.07; } // (a whisper of fill: the face stays readable against a lamp at night)
      mat.needsUpdate = true;
    }
  });
}

/** Start loading these looks' models (e.g. Pip's during the loading clock); resolves when they are in. */
export function preloadOwls(looks: (Partial<OwlLook> | string)[]): Promise<unknown> {
  return Promise.all(looks.map((l) => fetchOwl(typeof l === 'string' ? l : modelIdOf({ palette: 'tawny', ...l }))));
}
/** Resolves when the model for this look is loaded (so a snapshot of `buildOwl(look)` shows the painted toy). */
export const owlReady = (look: OwlLook) => fetchOwl(modelIdOf(look)).then(() => undefined);

// ------------------------------------------------------------------ measurements
const toPx = (v: number[]): Vec3 => [v[0] * MM, v[1] * MM, v[2] * MM];

/** A model's rig sheet as re-sculpted (src/owl/sculpt.ts): the joints, anchors and eyes of the plump owl. */
function rigOf(id: string): OwlRigData | undefined {
  const r = OWL_RIGS[id];
  return r ? sculptRig(id, r).rig : undefined;
}

/** A Geo (the old voxel owl's anchor points, model px) for a model, overridden with the toy's own measurements. */
export function geoFor(id: string, species: SpeciesDef = speciesOf(id)): Geo {
  const g = geoOf(species.shape);
  const r = rigOf(id);
  if (!r) return g;
  const d = r.dims;
  // (v4 heads sink deep into the shoulders: what shows of the head starts at the chin)
  const headY = (d.chin ?? d.headZ - d.headH * 0.48) * MM, headTop = (d.headZ + d.headH * 0.52) * MM;
  const disc = d.faceY * MM;
  Object.assign(g, {
    bodyY: d.bodyZ0 * MM, bodyH: (d.bodyZ1 - d.bodyZ0) * MM, bodyTop: d.bodyZ1 * MM, bodyW: d.bodyW * MM, bodyD: d.bodyD * MM,
    chestZ: d.bodyD * 0.5 * MM, shoulderY: (d.bodyZ1 - 3) * MM,
    neckY: (r.pivots.head?.[1] ?? d.bodyZ1) * MM, headY, headH: d.headH * MM, headW: d.headW * MM, headD: d.headD * MM, headZ: 0,
    headTop, headFront: disc - 0.4, discFront: disc, faceFront: disc, rimFront: disc + 0.6,
    eyeX: d.eyeX * MM, eyeY: d.eyeZ * MM, eyeS: (r.eyes.eye_l?.r ?? 1.85) * 4 * MM,
    beakY: (d.eyeZ - 2.4) * MM, beakTip: (d.eyeZ - 5.2) * MM, noseY: (d.eyeZ - 3.2) * MM,
    wingX: (d.bodyW * 0.5 + 1.5) * MM, tuftTop: d.tuftTop * MM, legTop: d.bodyZ0 * MM,
  });
  return g;
}

/** The tawny's measurements (model px): framing code that predates the toys reads these. */
export const G: Geo = geoFor('tawny', speciesOf('tawny'));

function pivotsFor(id: string, g: Geo): { piv: Pivots; rest: Pivots } {
  const r = rigOf(id);
  const piv = {} as Pivots;
  const fallback: Pivots = {
    body: [0, g.bodyY, 0], head: [0, g.neckY, 0], tuftL: [-g.headW * 0.28, g.headTop - 1, 0], tuftR: [g.headW * 0.28, g.headTop - 1, 0],
    browL: [-g.eyeX, g.eyeY + 1.6, g.discFront], browR: [g.eyeX, g.eyeY + 1.6, g.discFront], jaw: [0, g.beakY - 1, g.discFront],
    wingL: [-(g.bodyW / 2), g.shoulderY, 0], wingR: [g.bodyW / 2, g.shoulderY, 0], handL: [-(g.bodyW / 2 + 0.5), g.bodyY + g.bodyH * 0.4, -1],
    handR: [g.bodyW / 2 + 0.5, g.bodyY + g.bodyH * 0.4, -1], tail: [0, g.bodyY + 1.5, -g.bodyD / 2], legL: [-2.8, g.bodyY + 1, 0.4], legR: [2.8, g.bodyY + 1, 0.4],
  };
  for (const b of BONES) {
    const p = r?.pivots[GLB[b]];
    piv[b] = p ? toPx(p) : fallback[b];
  }
  const rest = {} as Pivots;
  for (const b of BONES) {
    const par = PARENT[b];
    const pp = par ? piv[par] : [0, 0, 0];
    rest[b] = [piv[b][0] - pp[0], piv[b][1] - pp[1], piv[b][2] - pp[2]];
  }
  return { piv, rest };
}

// ------------------------------------------------------------------ the eyes
/** [owl27] The eyes' colours: the species' own iris, its disc feathers for the lids and its lid margin. */
function eyeLookFor(id: string, look: OwlLook, species: SpeciesDef): OwlEyeLook {
  if (id === 'celestial') return { iris: '#f2cf72', lid: '#2c3168', rim: '#12142e', glow: true };
  if (id === 'gingerbread') return { iris: '#3a2214', lid: '#c98446', rim: '#6e3414', bead: true };
  if (id === 'snowman') return { iris: '#1d1b1c', lid: '#eef2f6', rim: '#9aa4b0', bead: true };
  if (id === 'meowl') return { iris: MEOWL_IRIS[look.palette] ?? MEOWL_IRIS.tabby, lid: '#d0904f', rim: '#3a2418', slit: true };
  const p = species.plumage;
  // the lids a shade deeper than the disc round them, so a closing eye reads as a lid
  const lid = '#' + new THREE.Color(p.disc).lerp(new THREE.Color(p.discDark), 0.32).getHexString();
  return { iris: p.iris || species.eye, lid, rim: p.lidRim };
}
/** [owl27] Eye size: the dome's radius as a share of the head's width (huge, soft, owlet eyes). */
export const EYE_SHARE = 0.134;
/** how far the dome's centre sits behind the disc, in eye radii */
const EYE_SINK = 0.3;
const EYE_DROP = 0.16;

// ------------------------------------------------------------------ the model
export function buildOwl(look: OwlLook): OwlModel {
  const id = modelIdOf(look);
  const species = resolveSpecies(look);
  const g = geoFor(id, species);
  const { piv, rest } = pivotsFor(id, g);
  const r = rigOf(id);
  const root = new THREE.Group();
  root.name = 'owl';
  const bones = {} as Record<BoneName, THREE.Group>;
  const frames = {} as Record<BoneName, THREE.Group>;
  for (const b of BONES) {
    const j = new THREE.Group();
    j.name = b;
    j.position.set(rest[b][0] * PX, rest[b][1] * PX, rest[b][2] * PX);
    const f = new THREE.Group(); // the toy's millimetre frame inside the joint
    f.name = b + ':mm';
    f.scale.setScalar(MM_WORLD);
    j.add(f);
    bones[b] = j;
    frames[b] = f;
  }
  for (const b of BONES) (PARENT[b] ? bones[PARENT[b]!] : root).add(bones[b]);
  bones.jaw.visible = false;

  // [owl27] huge soft 3D eyes (src/owl/eye3d.ts), set into the facial disc where the toy's eye patches were
  const eLook = eyeLookFor(id, look, species);
  const eyes: [OwlEye, OwlEye] = [new OwlEye(-1, eLook), new OwlEye(1, eLook)];
  const eyeR = (r?.dims.headW ?? 23) * EYE_SHARE * MM_WORLD;
  const eyeMeshes = (['eye_l', 'eye_r'] as const).map((nm, i) => {
    const ey = eyes[i], m = ey.mesh;
    m.name = nm;
    ey.radius = eyeR;
    m.userData.eyeR = eyeR;
    const e = r?.eyes[nm];
    const hp = r?.pivots.head ?? [0, 0, 0];
    if (e) {
      const ax = new THREE.Vector3(...e.axis).normalize();
      // the dome's centre sits inside the head: its front stands a little proud of the disc
      m.position.set((e.at[0] - hp[0]) * MM_WORLD, (e.at[1] - hp[1]) * MM_WORLD, (e.at[2] - hp[2]) * MM_WORLD).addScaledVector(ax, -eyeR * EYE_SINK);
      // (a touch low and apart: the brow feathers then frame the dome instead of cutting its top flat, which reads cross)
      m.position.y -= eyeR * EYE_DROP;
      m.position.x += Math.sign(e.at[0]) * eyeR * 0.05;
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), ax);
    }
    return m;
  });
  for (const e of eyes) e.draw({ lid: 0, low: 0, tilt: 0, lx: 0, ly: 0, pupil: 5, mode: 'normal', tear: false });

  const anchors: OwlModel['anchors'] = {};
  let disposed = false;
  let dressing: Dressing | null = null;
  let bill: THREE.Mesh | null = null, bill2: THREE.Mesh | null = null;
  const model: OwlModel = {
    id, rig: { root, bones, height: (r?.height ?? 44) * MM_WORLD, dispose: () => model.dispose() }, eyes, eyeMeshes, look,
    height: (r?.height ?? 44) * MM_WORLD, g, pivots: piv, rest,
    headUp: r ? (r.dims.headZ - (r.pivots.head?.[1] ?? r.dims.headZ)) * MM : 5,
    species, anchors, ready: Promise.resolve(), loaded: false, spread: [[], []], fur: null, frames,
    soft: {
      body: softUniforms((r?.dims.bodyZ0 ?? 4) - 1.4 - piv.body[1] / MM, (r?.dims.bodyZ1 ?? 29) - piv.body[1] / MM),
      head: softUniforms((r?.dims.chin ?? 22) - piv.head[1] / MM, (r?.dims.headZ ?? 30) + (r?.dims.headH ?? 22) * 0.55 - piv.head[1] / MM),
    },
    dispose() {
      disposed = true;
      dressing?.dispose();
      bill?.geometry.dispose();
      bill2?.geometry.dispose();
      dropFur(root);
      eyes.forEach((e) => e.dispose());
      root.removeFromParent();
    },
  };

  const mount = (gl: GLTFLike) => {
    // (the eyes go in with the head they sit in: no pair of eyes floating in the air while the model loads, and a
    // window that frames the owl as it arrives frames the whole owl, not its eyes)
    if (disposed || model.loaded) return;
    for (const m of eyeMeshes) bones.head.add(m);
    const inst = cloneSkinned(gl.scene);
    inst.updateMatrixWorld(true);
    const joint = new Set(Object.values(GLB));
    for (const b of BONES) {
      const node = inst.getObjectByName(GLB[b]);
      if (!node) continue;
      for (const c of [...node.children]) {
        if (joint.has(c.name)) continue; // child joints are laid out by our own hierarchy
        if (c.name === 'eye_l' || c.name === 'eye_r') continue; // [owl27] (the toy's flat eye patches: the 3D eyes replace them)
        frames[b].add(c);
        if (c.name.startsWith('anchor_')) anchors[c.name as AnchorName] = c;
        // the wings open through their 'spread' morph target (the actor drives it)
        c.traverse((o) => {
          const mm = o as THREE.Mesh;
          if (mm.isMesh && mm.morphTargetInfluences?.length && (b === 'wingL' || b === 'wingR')) model.spread[b === 'wingL' ? 0 : 1].push(mm);
        });
      }
    }
    // the downy fluff: shells over the body, the feathered legs and the head (none on the dough or snow skins); shorter
    // under a garment or a hat, so a piece sits on the fluff rather than through it
    if (!NO_FUR.has(id) && r) {
      const s = (r.dims.bodyW / 26) * 0.7;
      const o = look.outfit ?? {};
      const fb = furUniforms(s * (o.neck || o.body || o.back ? 0.32 : 1), 11), fh = furUniforms(s * (o.head ? 0.3 : o.face ? 0.7 : 0.8), 11);
      model.fur = { body: fb, head: fh };
      // [owl27] soft ear tufts: the toy's feather spikes grow a short, even down of their own
      const ft = furUniforms(s * 0.62, 15);
      ft.uMask.value = whiteMask();
      let tufted = false;
      for (const b of ['tuftL', 'tuftR'] as const) {
        for (const c of [...frames[b].children]) {
          const mm = c as THREE.Mesh;
          if (!mm.isMesh || !/^tuft_[lr]\d_mesh$/.test(mm.name)) continue;
          const sh = furShells(mm, ft);
          if (sh) { mm.parent?.add(sh); tufted = true; }
        }
      }
      if (tufted) model.fur.tuft = ft;
      for (const [b, u] of [['body', fb], ['legL', fb], ['legR', fb], ['head', fh], ['tuftL', fh], ['tuftR', fh]] as const) {
        const soft = b === 'body' ? model.soft.body : b === 'head' ? model.soft.head : null;
        for (const c of [...frames[b].children]) {
          if (!FURRY.test(c.name)) continue;
          c.traverse((o2) => {
            const mm = o2 as THREE.Mesh;
            if (!mm.isMesh || (mm as THREE.InstancedMesh).isInstancedMesh) return;
            const sh = furShells(mm, u, soft);
            if (sh) mm.parent?.add(sh);
          });
        }
      }
    } else {
      // [owl27] no fluff (dough, snow): the body and head still wobble, dent and breathe
      for (const [b, soft] of [['body', model.soft.body], ['head', model.soft.head]] as const) {
        const c = frames[b].getObjectByName(b + '_mesh') as THREE.Mesh | undefined;
        if (c?.isMesh && (c.material as THREE.MeshStandardMaterial).isMeshStandardMaterial) c.material = softTwin(c.material as THREE.MeshStandardMaterial, soft, true);
      }
    }
    // [owl27] the lids take the very feathers round each eye (sampled from the painted coat), so a closing eye is a
    // feathered lid of the disc itself
    const lidHex = lidColourOf(id, frames.head.getObjectByName('head_mesh') as THREE.Mesh | undefined, eyeMeshes[0], eyeR / MM_WORLD);
    if (lidHex && !SKINNED_BILL.has(id)) for (const e of eyes) e.setLook({ ...eLook, lid: lidHex });
    // [owl27] a small hooked bill tucked into the disc, where the toy's rounded one was (real species only: the special
    // skins keep their own carrot, nose or gold)
    const toyBeak = frames.head.getObjectByName('beak_mesh') as THREE.Mesh | undefined;
    if (toyBeak?.isMesh && !SKINNED_BILL.has(id)) {
      toyBeak.geometry.computeBoundingBox();
      const bb = toyBeak.geometry.boundingBox!.clone().applyMatrix4(toyBeak.matrix);
      const sz = bb.getSize(new THREE.Vector3());
      const p = species.plumage;
      const spec = { len: Math.max(2.3, sz.y * 1.3), w: Math.max(1.4, sz.x * 1.2), h: Math.max(1.0, sz.z * 0.8), col: p.beak, tip: shade(p.beak, 0.55), cere: p.cere };
      const b = makeBeak(spec);
      b.position.set((bb.min.x + bb.max.x) / 2, bb.max.y - sz.y * 0.18, bb.min.z + sz.z * 0.3);
      toyBeak.visible = false;
      frames.head.add(b);
      bill = b;
      // the lower mandible, hinged on the jaw (it shows when the bill opens: a yawn, a sneeze, a hoot)
      const toyJaw = frames.jaw.getObjectByName('jaw_mesh');
      if (toyJaw) toyJaw.visible = false;
      const lj = makeBeak({ ...spec, len: spec.len * 0.52, w: spec.w * 0.8, h: spec.h * 0.55, tip: shade(p.beak, 0.4) });
      const jr = rest.jaw;
      lj.position.set(b.position.x - jr[0] / MM, b.position.y - jr[1] / MM - spec.h * 0.42, b.position.z - jr[2] / MM - 0.05);
      frames.jaw.add(lj);
      bill2 = lj;
    }
    model.loaded = true;
    if (look.outfit && Object.keys(look.outfit).length) dressing = dressModel(model, look);
  };

  const dressed = () => (dressing as Dressing | null)?.ready ?? Promise.resolve();
  const have = loaded.get(id);
  if (have) { mount(have); model.ready = dressed(); }
  else model.ready = fetchOwl(id).then((gl) => { if (gl) mount(gl); return dressed(); });
  return model;
}

/** Feather colour for particle puffs: accepts a look or a species / legacy palette id. */
export function featherColour(look: OwlLook | string): number {
  if (typeof look === 'string') {
    const sp = resolveSpecies({ palette: look, species: undefined });
    return col(sp.plumage.wing);
  }
  if (look.feminine) return 0xf4f6f2;
  if (look.skin && SPECIAL_SKIN[look.skin] && look.skin !== 'meowl') return col(SPECIAL_SKIN[look.skin].feather);
  return col(resolveSpecies(look).plumage.wing);
}
