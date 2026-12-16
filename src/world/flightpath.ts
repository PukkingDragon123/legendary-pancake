// [flight27] The bedtime flight's plan, as plain numbers (no three.js, so the tests can check it):
//   - the two flights the player chooses between after the globe: "Breathe with your owl" (the long breathing flight)
//     or "Just fly" (a short flight with no prompts, then the night starts), and which one was chosen last;
//   - the launch from the top of the tree house: a ruffle, a look out, wings spread, a push, a dip and a climb;
//   - the routes over the woods: "Just fly" heads out toward the moon with a gentle S-bend; the breathing flight
//     spirals out from the tree house into a wide, slow circle round it, always turning the same way, so a camera on
//     the inside of the turn looks out over the forest (never back at the clearing);
//   - the bank: your owl leans INTO every turn, as much as the turn asks for.
// Yaw follows the scene's convention: yaw = atan2(dx, dz) (0 faces +z, +pi/2 faces +x). Your owl's right is its -x.

export type FlightMode = 'breathe' | 'fly';

/** The flight to offer first: the one chosen last time (breathing when there is none yet). */
export function lastFlight(b: { flight?: string } | null | undefined): FlightMode {
  return b?.flight === 'fly' ? 'fly' : 'breathe';
}

/** The launch beats, in seconds after launch(). */
export const LAUNCH = {
  /** a shake of the feathers */
  ruffle: 0.15,
  /** your owl turns its head to look out toward the moon */
  look: 1.05,
  /** the wings open and it crouches */
  spread: 1.95,
  /** the push off the perch */
  push: 3.0,
  /** the bottom of the dip after the push (seconds after the push) */
  dip: 1.5,
  /** back up to cruising height (seconds after the push) */
  climb: 6.2,
} as const;

/** "Just fly": seconds after the push. The camera lets your owl go at `hold`; it is gone toward the moon at `away`. */
export const FLY = { hold: 14.5, away: 20.5, speed: 5.6 } as const;
/** The breathing flight's cruising speed (blocks a second) and the radius of its circle round the tree house. */
export const BREATHE = { speed: 4.6, radius: 105, spin: 1.15 } as const;
/** From choosing to the night screen for "Just fly" (s): the launch, the flight, the goodnight. */
export const FLY_TOTAL = LAUNCH.push + FLY.away + 2.6;

export interface RoutePoint { x: number; z: number; yaw: number; /** heading change per block (+ = turning left) */ curve: number }
export interface Route { len: number; at(s: number, out?: RoutePoint): RoutePoint }

const sm = (a: number, b: number, t: number) => { const k = Math.max(0, Math.min(1, (t - a) / (b - a))); return k * k * (3 - 2 * k); };

/** A route sampled every `step` blocks from a list of points (arc length, heading and curvature by differences). */
function table(pts: [number, number][]): Route {
  const n = pts.length, S = new Float64Array(n), Y = new Float64Array(n), C = new Float64Array(n);
  for (let i = 1; i < n; i++) S[i] = S[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    Y[i] = Math.atan2(b[0] - a[0], b[1] - a[1]);
  }
  // unwrap the heading so it changes smoothly
  for (let i = 1; i < n; i++) { while (Y[i] - Y[i - 1] > Math.PI) Y[i] -= Math.PI * 2; while (Y[i] - Y[i - 1] < -Math.PI) Y[i] += Math.PI * 2; }
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 2), b = Math.min(n - 1, i + 2);
    C[i] = S[b] > S[a] ? (Y[b] - Y[a]) / (S[b] - S[a]) : 0;
  }
  const len = S[n - 1];
  return {
    len,
    at(s, out = { x: 0, z: 0, yaw: 0, curve: 0 }) {
      s = Math.max(0, Math.min(len, s));
      let lo = 0, hi = n - 1;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (S[m] <= s) lo = m; else hi = m; }
      const k = S[hi] > S[lo] ? (s - S[lo]) / (S[hi] - S[lo]) : 0;
      out.x = pts[lo][0] + (pts[hi][0] - pts[lo][0]) * k;
      out.z = pts[lo][1] + (pts[hi][1] - pts[lo][1]) * k;
      out.yaw = Y[lo] + (Y[hi] - Y[lo]) * k;
      out.curve = C[lo] + (C[hi] - C[lo]) * k;
      return out;
    },
  };
}

/**
 * The route from the perch (x0, z0), setting out along `heading` (toward the moon).
 *   fly:     out toward the moon with a gentle S-bend (about 320 blocks, more than the flight needs)
 *   breathe: a spiral out from the tree house into a circle of BREATHE.radius round it, turning left, for ~40 laps
 */
export function flightRoute(mode: FlightMode, x0: number, z0: number, heading: number): Route {
  const pts: [number, number][] = [];
  if (mode === 'fly') {
    let x = x0, z = z0;
    const ds = 0.5;
    for (let s = 0; s <= 320; s += ds) {
      pts.push([x, z]);
      const yaw = heading + 0.3 * Math.sin((s / 150) * Math.PI * 2 - 0.6) * sm(10, 45, s);
      x += Math.sin(yaw) * ds; z += Math.cos(yaw) * ds;
    }
  } else {
    // r(phi) = R (1 - e^(-phi / spin)): straight out along the heading at first, then round into the circle
    const R = BREATHE.radius, k = BREATHE.spin;
    for (let ph = 0; ph <= Math.PI * 2 * 40; ) {
      const r = R * (1 - Math.exp(-ph / k));
      const a = heading + ph;
      pts.push([x0 + Math.sin(a) * r, z0 + Math.cos(a) * r]);
      // about half a block between samples
      const dr = (R / k) * Math.exp(-ph / k);
      ph += 0.5 / Math.max(1, Math.hypot(dr, r));
    }
  }
  return table(pts);
}

/**
 * How far your owl rolls (radians about its forward axis) for a turn: + lowers its right wing (-x), so a right turn
 * (yaw falling) gives a positive roll and a left turn a negative one; it always leans INTO the turn, more when faster.
 */
export function bankFor(yawRate: number, speed: number): number {
  const lateral = -yawRate * speed; // + = turning right
  return Math.max(-0.62, Math.min(0.62, lateral * 1.35));
}

/** Height above the perch during the launch (blocks), u = seconds after the push: up off the perch, a dip, a climb. */
export function launchLift(u: number, climbTo: number): number {
  if (u <= 0) return 0;
  const up = 0.55 * Math.sin(Math.min(1, u / 0.42) * Math.PI * 0.5);
  const dip = -2.4 * sm(0.42, LAUNCH.dip, u);
  const climb = (climbTo + 1.85) * sm(LAUNCH.dip, LAUNCH.climb, u);
  return up + dip + climb;
}

/** Forward speed (blocks a second), u = seconds after the push. */
export function flightSpeed(mode: FlightMode, u: number): number {
  if (u <= 0) return 0;
  const cruise = mode === 'fly' ? FLY.speed : BREATHE.speed;
  // the push throws your owl forward, the dip carries it, the climb brings it up to speed
  const v = 2.6 + (cruise - 2.6) * sm(0.2, 4.5, u);
  return mode === 'fly' && u > FLY.hold ? v * (1 + 0.35 * sm(FLY.hold, FLY.away, u)) : v;
}
