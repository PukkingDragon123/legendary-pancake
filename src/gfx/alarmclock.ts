// [alarm2] The game's alarm clock: a real worn aqua twin-bell bedside clock (Poly Haven "Alarm Clock 01", CC0, see
// docs/credits/alarm2.md) loaded through glb.ts, with its hands set to any time. Its own hour and minute hands tell the
// time; its red hand is the alarm hand (shortened like a real alarm-set hand) and points at the wake time.
// Used live by the onboarding cards (src/onboard/props.ts), and baked by src/dev/alarmbake.ts into the 2D clock the
// interface draws (src/ui/alarmart.ts) and by src/dev/iconbake.ts into the `alarm` icon.
import * as THREE from 'three';
import { instanceGLB } from './glb.ts';

export const ALARM_GLB = 'items/alarm_clock.glb';
/** where the hands turn, in the model's metres (its face looks down +z) */
export const ALARM_PIVOT = new THREE.Vector2(0, 0.064597);
/** the red alarm hand's length against the model's own (full-length) seconds hand */
export const ALARM_HAND = 0.7;

export type HandName = 'hour' | 'minute' | 'alarm';
const NODES: Record<HandName, string> = { hour: 'houd_hand', minute: 'minute_hand', alarm: 'second_hand' };

export interface AlarmClockModel {
  root: THREE.Object3D;
  /** the case and dial (everything but the hands and the glass) */
  body: THREE.Object3D[];
  /** the domed glass over the dial */
  glass: THREE.Object3D[];
  /** each hand's pivot group (turn it with `set`, or hide it) */
  hands: Record<HandName, THREE.Group>;
  /** hands at `min` minutes past midnight, the alarm hand at `alarm` (hidden when undefined) */
  set(min: number, alarm?: number): void;
}

/** clockwise angle from 12 o'clock of a hand's tip (the vertex farthest from the pivot) */
function tipAngle(o: THREE.Object3D): number {
  let best = -1, ang = 0;
  const v = new THREE.Vector3();
  o.updateWorldMatrix(true, true);
  o.traverse((n) => {
    const m = n as THREE.Mesh;
    if (!m.isMesh) return;
    const p = m.geometry.attributes.position;
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld);
      const dx = v.x - ALARM_PIVOT.x, dy = v.y - ALARM_PIVOT.y, d = dx * dx + dy * dy;
      if (d > best) { best = d; ang = Math.atan2(dx, dy); }
    }
  });
  return ang;
}

/** A fresh copy of the alarm clock with settable hands. */
export async function alarmClockModel(o: { shadows?: boolean } = {}): Promise<AlarmClockModel> {
  return rigAlarmClock((await instanceGLB(ALARM_GLB, o)).root);
}

/** Hang the hands of a copy of the loaded model (`loadGLB(ALARM_GLB)`'s scene, cloned) on their pivots. */
export function rigAlarmClock(root: THREE.Object3D): AlarmClockModel {
  root.updateMatrixWorld(true);
  const hands = {} as Record<HandName, THREE.Group>, zero = {} as Record<HandName, number>;
  for (const k of Object.keys(NODES) as HandName[]) {
    const node = root.getObjectByName(NODES[k]);
    if (!node) throw new Error(`alarm clock: no ${NODES[k]}`);
    zero[k] = tipAngle(node);
    // hang the hand from a pivot on the clock's axis, so turning (and shortening) it happens about that axis
    const pivot = new THREE.Group();
    pivot.name = `${k}_pivot`;
    pivot.position.set(ALARM_PIVOT.x, ALARM_PIVOT.y, 0);
    node.parent!.add(pivot);
    pivot.attach(node);
    if (k === 'alarm') pivot.scale.set(ALARM_HAND, ALARM_HAND, 1);
    hands[k] = pivot;
  }
  const glass: THREE.Object3D[] = [], body: THREE.Object3D[] = [];
  root.traverse((n) => {
    const m = n as THREE.Mesh;
    if (!m.isMesh || Object.values(NODES).some((h) => m.name.startsWith(h) || m.parent?.name.startsWith(h))) return;
    const mat = m.material as THREE.Material;
    (/glass/i.test(mat.name) ? glass : body).push(m);
  });
  // [fix25] The model's glass is meant to take its transparency from the texture's alpha, but the packed (webp) texture
  // has none, so the dome came out an opaque dark lid over the dial: the "black" clock face. Real clear glass instead.
  const clear = new THREE.MeshStandardMaterial({ name: 'alarm_clock_glass_clear', color: 0xf4fbff, transparent: true, opacity: 0.12, roughness: 0.06, metalness: 0, depthWrite: false, envMapIntensity: 1.5 });
  for (const g of glass) { const m = g as THREE.Mesh; m.material = clear; m.renderOrder = 2; m.castShadow = false; m.userData.glass = true; }
  const turn = (k: HandName, a: number) => { hands[k].rotation.z = -(a - zero[k]); };
  const set = (min: number, alarm?: number) => {
    const m12 = ((min % 720) + 720) % 720;
    turn('hour', (m12 / 720) * Math.PI * 2);
    turn('minute', ((m12 % 60) / 60) * Math.PI * 2);
    hands.alarm.visible = alarm !== undefined;
    if (alarm !== undefined) turn('alarm', ((((alarm % 720) + 720) % 720) / 720) * Math.PI * 2);
  };
  set(10 * 60 + 10, 7 * 60);
  return { root, body, glass, hands, set };
}
