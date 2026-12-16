// [owl27] The plump re-sculpt and the physics layer: the sculpt keeps every owl standing on its toes with its parts in
// order, and the soft-body springs stay finite and come back to rest whatever the frame rate.
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { OWL_RIGS } from './rig.gen.ts';
import { bodyField, field, headField, sculptRig } from './sculpt.ts';
import { ACTION_LEN, OwlActor, type OwlAction } from './actor.ts';
import { POKES } from './soft.ts';
import type { OwlLook } from './model.ts';

const ids = Object.keys(OWL_RIGS).filter((id) => id !== 'queen');

// (the ink-dot eyes draw on a canvas: a do-nothing one stands in under node)
if (typeof document === 'undefined') {
  const ctx: Record<string, unknown> = new Proxy({}, { get: (t: Record<string, unknown>, k: string) => (k in t ? t[k] : () => undefined), set: (t, k: string, v) => { t[k] = v; return true; } });
  (globalThis as unknown as { document: unknown }).document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };
}
const finite = (v: number[]) => v.every((x) => Number.isFinite(x));

describe('owl sculpt', () => {
  it('keeps every owl on its feet: the body drops toward the toes, never through them', () => {
    for (const id of ids) {
      const r0 = OWL_RIGS[id], { rig, p } = sculptRig(id, r0);
      expect(finite([p.drop, p.y0, p.y1, p.sy, p.head]), id).toBe(true);
      expect(p.drop, id).toBeGreaterThanOrEqual(0);
      // (the body's bottom comes down to just above the toes; one that already sat lower stays where it was)
      expect(p.y0, id).toBeGreaterThanOrEqual(Math.min(p.toeTop, r0.dims.bodyZ0 - 1) - 1e-6);
      expect(rig.dims.bodyZ0, id).toBeLessThanOrEqual(r0.dims.bodyZ0 + 1e-6);
      expect(rig.min[1], id).toBe(0);
      // the feet stay where they were
      for (const leg of ['leg_l', 'leg_r']) if (r0.pivots[leg]) expect(rig.pivots[leg][0], id).toBeCloseTo(r0.pivots[leg][0], 5);
    }
  });

  it('makes them plumper: wider, deeper bodies and bigger heads, the head still above the body', () => {
    for (const id of ids) {
      const r0 = OWL_RIGS[id], { rig } = sculptRig(id, r0);
      expect(rig.dims.bodyW, id).toBeGreaterThan(r0.dims.bodyW);
      expect(rig.dims.bodyD, id).toBeGreaterThan(r0.dims.bodyD);
      expect(rig.dims.headW, id).toBeGreaterThan(r0.dims.headW);
      expect(rig.pivots.head[1], id).toBeGreaterThan(rig.pivots.body[1]);
      expect(rig.dims.eyeZ, id).toBeGreaterThan(rig.dims.bodyZ0);
    }
  });

  it('is a smooth, order-keeping deformation (no folds: height order is kept up the body and the head)', () => {
    for (const id of ids) {
      const r0 = OWL_RIGS[id], { p } = sculptRig(id, r0);
      let last = -Infinity;
      for (let y = r0.dims.bodyZ0 - 2; y <= r0.dims.bodyZ1 + 2; y += 0.25) {
        const q = bodyField(p, [2, y, 1]);
        expect(finite(q), id).toBe(true);
        expect(q[1], `${id} body y=${y}`).toBeGreaterThan(last);
        last = q[1];
      }
      last = -Infinity;
      for (let y = r0.dims.headZ - r0.dims.headH / 2; y <= r0.dims.headZ + r0.dims.headH / 2; y += 0.25) {
        const q = headField(p, [1, y, 2]);
        expect(q[1], `${id} head y=${y}`).toBeGreaterThan(last);
        last = q[1];
      }
      // and its parts agree where they meet: a leg's top and the body's bottom move together
      const a = field(p, 'body', [0, p.legTo, 0]), b = field(p, 'leg', [0, p.legTo, 0]);
      expect(Math.abs(a[1] - b[1]), id).toBeLessThan(1.6);
    }
  });

  it('keeps the hand-painted face as built: the head only grows as a whole, the bill and the dots keep their places', () => {
    for (const id of ids) {
      const r0 = OWL_RIGS[id], { rig, p } = sculptRig(id, r0);
      expect(p.beak, id).toBe(1);
      expect(p.tuck, id).toBe(0);
      const l0 = r0.eyes.eye_l, rr0 = r0.eyes.eye_r, l1 = rig.eyes.eye_l, rr1 = rig.eyes.eye_r;
      if (!l0 || !rr0) continue;
      // the dots' spacing, height on the head and size all scale with the head, nothing else
      expect(rr1.at[0] - l1.at[0], id).toBeCloseTo((rr0.at[0] - l0.at[0]) * p.head, 4);
      expect(l1.r, id).toBeCloseTo(l0.r * p.head, 5);
      const h0 = r0.pivots.head, h1 = rig.pivots.head;
      expect(l1.at[1] - h1[1], id).toBeCloseTo((l0.at[1] - h0[1]) * p.head, 4);
      expect(l1.at[2] - h1[2], id).toBeCloseTo((l0.at[2] - h0[2]) * p.head, 4);
    }
  });

  it('scales the outfit anchors with the body round them, so a scarf still fits', () => {
    for (const id of ids) {
      const r0 = OWL_RIGS[id], { rig } = sculptRig(id, r0);
      for (const [k, a] of Object.entries(r0.anchors)) {
        const s = rig.anchors[k].scale / a.scale;
        expect(s, `${id} ${k}`).toBeGreaterThan(0.95);
        expect(s, `${id} ${k}`).toBeLessThan(1.3);
      }
    }
  });
});

const tawny: OwlLook = { skin: 'owl', species: 'tawny', palette: 'tawny', outfit: {} };
const sane = (o: OwlActor) => {
  const v: number[] = [];
  o.node.updateMatrixWorld(true);
  o.node.traverse((n) => { v.push(...n.position.toArray(), ...n.scale.toArray(), n.rotation.x, n.rotation.y, n.rotation.z); });
  return finite(v) && v.every((x) => Math.abs(x) < 1e3);
};
const bodyScale = (o: OwlActor) => o.model.rig.bones.body.scale.y;

describe('owl physics', () => {
  it('lists a length for every action', () => {
    const acts = Object.keys(ACTION_LEN) as OwlAction[];
    for (const a of ['hop', 'flap', 'spin', 'wiggle', 'cuddle', 'bounce', 'flip', 'roll', 'highfive', 'bow', 'twirl', 'sneeze', 'puff'] as OwlAction[]) {
      expect(acts).toContain(a);
      expect(ACTION_LEN[a]).toBeGreaterThan(0);
    }
  });

  it('plays every action to its end and comes back to rest, at 60 fps', () => {
    const o = new OwlActor(tawny);
    o.still = true; o.settle();
    for (const a of Object.keys(ACTION_LEN) as OwlAction[]) {
      if (a === 'none') continue;
      o.play(a);
      expect(o.action, a).toBe(a);
      for (let t = 0; t < ACTION_LEN[a] + 0.5; t += 1 / 60) o.update(1 / 60);
      expect(o.action, a).toBe('none');
      expect(sane(o), a).toBe(true);
      for (let t = 0; t < 3; t += 1 / 60) o.update(1 / 60);
      expect(Math.abs(bodyScale(o) - 1), `${a} settles`).toBeLessThan(0.05);
      expect(o.node.position.y, `${a} lands`).toBeCloseTo(0, 2);
    }
    o.dispose();
  });

  it('never blows up on slow or uneven frames (a past bug made the owl vanish)', () => {
    const o = new OwlActor(tawny);
    o.settle();
    const dts = [0.5, 2, 1 / 240, 0.25, 5, 0.033, 0.1, 1 / 15];
    for (const a of ['flip', 'bounce', 'roll', 'puff', 'hop', 'twirl'] as OwlAction[]) {
      o.play(a);
      for (let i = 0; i < 40; i++) {
        o.node.position.x = Math.sin(i) * 3; // the world yanks it about too
        o.update(dts[i % dts.length]);
        expect(sane(o), `${a} frame ${i}`).toBe(true);
      }
    }
    o.dispose();
  });

  it('squashes when it lands from a hop and stretches as it takes off', () => {
    const o = new OwlActor(tawny);
    o.still = true; o.settle();
    o.play('hop');
    let minY = 1, maxY = 1;
    for (let t = 0; t < 1.2; t += 1 / 120) {
      o.update(1 / 120);
      minY = Math.min(minY, bodyScale(o)); maxY = Math.max(maxY, bodyScale(o));
    }
    expect(minY).toBeLessThan(0.97);
    expect(maxY).toBeGreaterThan(1.02);
    o.dispose();
  });

  it('jiggles its belly when the world moves it and settles again', () => {
    const o = new OwlActor(tawny);
    o.still = true; o.settle();
    const jig = o.model.soft.body.uJig.value as THREE.Vector3;
    for (let i = 0; i < 30; i++) { o.node.position.x += 0.08; o.update(1 / 60); }
    let peak = 0;
    for (let i = 0; i < 20; i++) { o.update(1 / 60); peak = Math.max(peak, jig.length()); }
    expect(peak).toBeGreaterThan(0);
    for (let i = 0; i < 300; i++) o.update(1 / 60);
    expect(jig.length()).toBeLessThan(peak * 0.2 + 1e-6);
    o.dispose();
  });

  it('dents where it is poked and springs back', () => {
    const o = new OwlActor(tawny);
    o.still = true; o.settle();
    const at = new THREE.Vector3(0, o.height * 0.35, 0.6);
    o.poke(at, 1);
    o.update(1 / 60);
    // (each dent's depth is uPokeA.w)
    const dent = () => Math.max(...(o.model.soft.body.uPokeA.value as THREE.Vector4[]).slice(0, POKES).map((v) => Math.abs(v.w)), ...(o.model.soft.head.uPokeA.value as THREE.Vector4[]).slice(0, POKES).map((v) => Math.abs(v.w)));
    let peak = 0;
    for (let i = 0; i < 10; i++) { o.update(1 / 60); peak = Math.max(peak, dent()); }
    expect(peak).toBeGreaterThan(0);
    for (let i = 0; i < 240; i++) o.update(1 / 60);
    expect(dent()).toBeLessThan(peak * 0.1 + 1e-6);
    expect(sane(o)).toBe(true);
    o.dispose();
  });

  it('follows a finger on the glass and lets go', () => {
    const o = new OwlActor(tawny);
    o.still = true; o.settle();
    o.lookAtScreen(0.9, 0.2);
    for (let i = 0; i < 90; i++) o.update(1 / 60);
    const yawR = o.model.rig.bones.head.rotation.y;
    o.lookAtScreen(-0.9, 0.2);
    for (let i = 0; i < 90; i++) o.update(1 / 60);
    const yawL = o.model.rig.bones.head.rotation.y;
    expect(Math.sign(yawR)).not.toBe(Math.sign(yawL));
    o.lookAtScreen(null);
    for (let i = 0; i < 30; i++) o.update(1 / 60);
    expect(sane(o)).toBe(true);
    o.dispose();
  });
});
