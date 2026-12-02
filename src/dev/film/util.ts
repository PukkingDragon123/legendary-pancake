// [film21] Shared numbers and easing for the film (film.ts, timeline.ts).
export const W = 1920, H = 1080, PH = 872, BAR = (H - PH) / 2;
export const cl = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const sm = (x: number) => { x = cl(x); return x * x * (3 - 2 * x); };
export const eio = (x: number) => { x = cl(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
export const eo = (x: number) => 1 - Math.pow(1 - cl(x), 3);
