import { describe, expect, it } from 'vitest';
import { BREATHE, bankFor, FLY, FLY_TOTAL, flightRoute, flightSpeed, LAUNCH, lastFlight, launchLift } from './flightpath.ts';

const H = -2.49; // the moon's heading from the tree house

describe('the flight choice', () => {
  it('offers breathing first until "Just fly" was chosen, then remembers it', () => {
    expect(lastFlight(undefined)).toBe('breathe');
    expect(lastFlight({})).toBe('breathe');
    expect(lastFlight({ flight: 'breathe' })).toBe('breathe');
    expect(lastFlight({ flight: 'fly' })).toBe('fly');
    expect(lastFlight({ flight: 'nonsense' })).toBe('breathe');
  });

  it('"Just fly" lasts a short while, from the push to the goodnight', () => {
    expect(FLY_TOTAL).toBeGreaterThanOrEqual(20);
    expect(FLY_TOTAL).toBeLessThanOrEqual(30);
    expect(FLY.hold).toBeLessThan(FLY.away);
  });
});

describe('the launch from the tree-house top', () => {
  it('ruffles, looks out and spreads its wings before the push', () => {
    expect(LAUNCH.ruffle).toBeLessThan(LAUNCH.look);
    expect(LAUNCH.look).toBeLessThan(LAUNCH.spread);
    expect(LAUNCH.spread).toBeLessThan(LAUNCH.push);
  });

  it('pushes up, dips below the perch, then climbs to cruising height', () => {
    const climbTo = 6;
    expect(launchLift(0, climbTo)).toBe(0);
    expect(launchLift(0.42, climbTo)).toBeGreaterThan(0.4);
    const low = Math.min(...Array.from({ length: 40 }, (_, i) => launchLift(0.5 + i * 0.05, climbTo)));
    expect(low).toBeLessThan(-1);
    expect(launchLift(LAUNCH.climb, climbTo)).toBeCloseTo(climbTo, 5);
    expect(launchLift(LAUNCH.climb + 5, climbTo)).toBeCloseTo(climbTo, 5);
    // smooth: no jumps between frames
    for (let u = 0; u < LAUNCH.climb; u += 1 / 60) expect(Math.abs(launchLift(u + 1 / 60, climbTo) - launchLift(u, climbTo))).toBeLessThan(0.12);
  });

  it('does not move before the push and speeds up smoothly after it', () => {
    expect(flightSpeed('fly', 0)).toBe(0);
    expect(flightSpeed('breathe', -1)).toBe(0);
    expect(flightSpeed('fly', 6)).toBeGreaterThan(flightSpeed('fly', 0.5));
    expect(flightSpeed('breathe', 10)).toBeCloseTo(BREATHE.speed, 1);
    // "Just fly" picks up speed as it heads off toward the moon
    expect(flightSpeed('fly', FLY.away)).toBeGreaterThan(flightSpeed('fly', FLY.hold));
  });
});

describe('the routes over the woods', () => {
  it('"Just fly" heads out toward the moon and keeps going', () => {
    const r = flightRoute('fly', 0.9, -7.4, H);
    expect(r.len).toBeGreaterThan(FLY.speed * 1.35 * FLY.away);
    const far = r.at(r.len * 0.9);
    const dir = [Math.sin(H), Math.cos(H)];
    expect((far.x - 0.9) * dir[0] + (far.z + 7.4) * dir[1]).toBeGreaterThan(200);
    let prev = 0;
    for (let s = 5; s < r.len; s += 5) {
      const p = r.at(s);
      const d = Math.hypot(p.x - 0.9, p.z + 7.4);
      expect(d).toBeGreaterThan(prev);
      prev = d;
      expect(Math.abs(p.yaw - H)).toBeLessThan(0.35);
    }
  });

  it('the breathing flight spirals out into a wide circle, always turning left', () => {
    const r = flightRoute('breathe', 0, 0, H);
    expect(r.len).toBeGreaterThan(BREATHE.speed * 60 * 6);
    let lastYaw = r.at(0).yaw;
    for (let s = 2; s < r.len; s += 2) {
      const p = r.at(s);
      expect(p.yaw).toBeGreaterThanOrEqual(lastYaw - 1e-6);
      expect(p.yaw - lastYaw).toBeLessThan(0.2);
      lastYaw = p.yaw;
      expect(p.curve).toBeGreaterThanOrEqual(-1e-6);
    }
    const out = r.at(r.len * 0.5);
    expect(Math.hypot(out.x, out.z)).toBeCloseTo(BREATHE.radius, 0);
  });
});

describe('the bank', () => {
  it('leans into the turn: right turns lower the right wing (+roll), left turns the left (-roll)', () => {
    expect(bankFor(-0.1, 5)).toBeGreaterThan(0);
    expect(bankFor(0.1, 5)).toBeLessThan(0);
    expect(bankFor(0, 5)).toBeCloseTo(0, 10);
    expect(Math.abs(bankFor(0.04, 6))).toBeGreaterThan(Math.abs(bankFor(0.04, 3)));
    expect(Math.abs(bankFor(5, 9))).toBeLessThanOrEqual(0.62);
  });

  it('the breathing circle banks steadily to the left', () => {
    const r = flightRoute('breathe', 0, 0, H);
    const p = r.at(r.len * 0.5);
    const roll = bankFor(p.curve * BREATHE.speed, BREATHE.speed);
    expect(roll).toBeLessThan(-0.05);
    expect(roll).toBeGreaterThan(-0.62);
  });
});
