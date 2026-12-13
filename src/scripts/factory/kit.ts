// Shared pieces of the factory: units, palette, easing, and the drawing
// interface the scene hands to its stations.

import type { Camera, Vec3 } from './sim';

export type Rgb = [number, number, number];

// Metres; y up, the belt runs along +x.
export const BELT = 0.8;
export const R = 0.45;
export const STEEL: Rgb = [92, 98, 106];
export const DARK: Rgb = [24, 26, 29];
export const LIME: Rgb = [198, 244, 50];

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const smooth = (v: number) => {
  v = clamp(v);
  return v * v * (3 - 2 * v);
};
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const mix3 = (a: readonly number[], b: readonly number[], t: number): Rgb => [
  lerp(a[0], b[0], t),
  lerp(a[1], b[1], t),
  lerp(a[2], b[2], t),
];
export const phase = (u: number, a: number, b: number) => smooth((u - a) / (b - a));
export const css = (c: readonly number[], a = 1) =>
  a < 1
    ? `rgb(${c[0] | 0} ${c[1] | 0} ${c[2] | 0} / ${a})`
    : `rgb(${c[0] | 0} ${c[1] | 0} ${c[2] | 0})`;

export interface Lamp {
  pos: Vec3;
  power: number;
  on: number;
  at: number;
  wide: boolean;
  /** A bare bulb: it lights the hall but throws no cone and has no housing. */
  bare?: boolean;
}

export interface FaceOpts {
  cull?: boolean;
  amb?: number;
  bias?: number;
  occlude?: boolean;
}

/** One camera drawing into one canvas: the hall, or a screen inside it. */
export interface ViewTarget {
  cam: Camera;
  ctx: CanvasRenderingContext2D;
  gctx: CanvasRenderingContext2D;
  dpr: number;
  W: number;
  H: number;
}

/** What a station may draw with. Everything goes through the painter's queue
 * of whichever view is current. */
export interface Gfx {
  readonly ctx: CanvasRenderingContext2D;
  readonly gctx: CanvasRenderingContext2D;
  readonly cam: Camera;
  readonly narrow: boolean;
  readonly still: boolean;
  P(p: Vec3): Vec3;
  px(m: number, z: number): number;
  push(z: number, fn: () => void): void;
  path(c: CanvasRenderingContext2D, s: readonly (readonly number[])[]): void;
  occlude(s: readonly (readonly number[])[]): void;
  shadeRgb(n: Vec3, p: Vec3, base: Rgb, amb?: number): Rgb;
  face(pts: Vec3[], base: Rgb, o?: FaceOpts): void;
  box(
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    base: Rgb,
    o?: FaceOpts,
  ): void;
  obox(c: Vec3, ax: Vec3, ay: Vec3, az: Vec3, base: Rgb, o?: FaceOpts): void;
  image(
    q: Vec3[],
    img: CanvasImageSource,
    iw: number,
    ih: number,
    bias?: number,
    smoothing?: boolean,
  ): void;
  label(p: Vec3, text: string, size: number, color: string, maxW?: number): void;
  emit(fn: (c: CanvasRenderingContext2D) => void): void;
  dot(c: CanvasRenderingContext2D, x: number, y: number, r: number, style?: string): void;
  /** Draws the ball (and its shadow) into the queue. */
  ball(): void;
  /** Renders another view of the hall around x0..x1 into a target, with
   * extra drawing from the caller, then puts the main view back. */
  view(target: ViewTarget, x0: number, x1: number, extra: () => void): void;
}

export interface BallState {
  x: number;
  y: number;
  lastX: number;
}

/** A stop on the line: something to touch while the ball waits there. */
export interface Station {
  /** Offset from the station's centre at which the ball waits. */
  park: number;
  /** Where the camera stands while the ball waits, relative to the station. */
  pose(narrow: boolean): { pos: Vec3; tgt: Vec3 };
  lamps?: Lamp[];
  /** Physics, once a frame. near is 1 while the ball waits here. */
  update(dt: number, t: number, ball: BallState, near: number, camX: number): void;
  draw(g: Gfx, ball: BallState, camX: number, t: number): void;
  /** Where the ball should be, given where the scroll puts it. */
  ballTarget?(x: number, atStop: boolean): number;
  /** A light this station shines on the ball: where it is and how much of
   * it reaches the ball (0–1). The ball is lit by it, it does not glow. */
  lightBall?(ball: BallState, near: number): { pos: Vec3; k: number } | null;
  /** After the frame is drawn, before and after the bloom pass. */
  beforeBloom?(canvas: HTMLCanvasElement, glow: HTMLCanvasElement): void;
  afterBloom?(canvas: HTMLCanvasElement): void;
  /** Pointer input, in canvas pixels. 'grab' stops the page scrolling for
   * the gesture; 'sweep' only takes sideways drags. */
  hit?(x: number, y: number): 'grab' | 'sweep' | false;
  down?(x: number, y: number): void;
  move?(x: number, y: number): void;
  up?(): void;
  /** Leaves the stop: anything the visitor moved goes back. */
  reset?(): void;
  destroy?(): void;
}
