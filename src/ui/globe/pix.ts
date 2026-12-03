// Small colour and noise helpers for the globe screen's smooth canvas art (art.ts, placephoto.ts): a hash, value
// noise, mixing packed 0xRRGGBB colours, and the device scale to paint at. [globe26] The pixel-art painter that lived
// here (stepped shapes, Bayer dither, a 3x5 pixel font) is gone: nothing on the globe screen is pixel-built any more.
// [globe] OWNED BY THE GLOBE BUILDER.

export type C = number; // 0xRRGGBB

export function hash(x: number, y: number, s = 0): number {
  let h = (x * 374761393 + y * 668265263 + s * 144665) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
export function vnoise(x: number, y: number, s = 0): number {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy, s), b = hash(ix + 1, iy, s), c = hash(ix, iy + 1, s), d = hash(ix + 1, iy + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export const fbm1 = (x: number, s = 0, oct = 3) => { let t = 0, a = 0.5, f = 1; for (let i = 0; i < oct; i++) { t += a * vnoise(x * f, 0.5, s + i * 13); a *= 0.5; f *= 2.1; } return t / (1 - Math.pow(0.5, oct)); };

export const mix = (a: C, b: C, t: number): C => {
  const m = (sh: number) => Math.round(((a >> sh) & 255) + (((b >> sh) & 255) - ((a >> sh) & 255)) * t);
  return (m(16) << 16) | (m(8) << 8) | m(0);
};
export const mul = (a: C, k: number): C => {
  const m = (sh: number) => Math.max(0, Math.min(255, Math.round(((a >> sh) & 255) * k)));
  return (m(16) << 16) | (m(8) << 8) | m(0);
};
export const css = (c: C) => '#' + c.toString(16).padStart(6, '0');

/** Device-crisp scale for a sprite shown at `css` CSS px per art pixel. */
export const devScale = (cssPx: number) => Math.max(1, Math.round(cssPx * Math.min(3, devicePixelRatio || 1)));
