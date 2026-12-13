// The home page: a night factory driven by scroll. A gantry crane builds NaN
// out of extruded letters (each load swings as a real pendulum), then a ball
// rides a belt and stops at one station per case study, each with something
// to touch: a bulb past the bloom threshold, an XPBD curtain, a FABRIK arm
// with a camera for a hand, a diamond-square terrain. Canvas 2D with a
// painter's queue; no dependencies.

import {
  BELT,
  DARK,
  LIME,
  R,
  STEEL,
  clamp,
  css,
  lerp,
  mix3,
  phase,
  smooth,
  type FaceOpts,
  type Gfx,
  type Lamp,
  type Rgb,
  type Station,
  type ViewTarget,
} from './kit';
import { Camera, Spring, vec, type Vec3 } from './sim';
import { bloomStation, ikStation, terrainStation, xpbdStation } from './stations';

// Metres; y up, the belt runs along +x.
const BEAM = 7.4;
const PLINTH = 0.6;
const HOPPER = 7;
// Left end of the heap the letters wait in before the crane lifts them.
const HEAP = -9.8;
const RAIL0 = -12.6;
const BALL_END = 53;
const STATION_X = [15, 25, 35, 45];
// The share of the scroll the ball spends waiting at each station.
const DWELL = 0.05;
const T = {
  lights: 0.05,
  crane0: 0.06,
  crane1: 0.31,
  cascade: 0.315,
  drop: 0.355,
  run0: 0.4,
  run1: 0.94,
};
const MOON = vec.norm([-0.3, 0.6, 0.75]);
const FONT = '800 200px "Martian Grotesk"';

export function initFactory(root: HTMLElement): () => void {
  const canvas = root.querySelector('canvas');
  const ctx0 = canvas?.getContext('2d');
  const glow = document.createElement('canvas');
  const gctx0 = glow.getContext('2d');
  const heroEl = root.querySelector<HTMLElement>('[data-hero]');
  if (!canvas || !ctx0 || !gctx0 || !heroEl) return () => {};
  // The view being drawn: the hall, or for a moment a screen inside it.
  let ctx: CanvasRenderingContext2D = ctx0;
  let gctx: CanvasRenderingContext2D = gctx0;
  const cards = [...root.querySelectorAll<HTMLElement>('[data-station]')];
  const rails = [...root.querySelectorAll<HTMLElement>('[data-rail]')];
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const canBloom = 'filter' in CanvasRenderingContext2D.prototype;

  // One station per case study, in the order the cards are listed.
  const comma = (document.documentElement.lang || 'es').startsWith('es');
  const labels = {
    passes: (root.dataset.passes ?? '').split('|'),
    heightMap: root.dataset.heightmap ?? '',
  };
  const narrow0 = canvas.getBoundingClientRect().width < 760;
  const make = (id: string, x: number, card: HTMLElement): Station | null => {
    if (id === 'bloom') return bloomStation(x, card, labels, comma);
    if (id === 'xpbd') return xpbdStation(x, card, comma, narrow0);
    if (id === 'ik-validation') return ikStation(x);
    if (id === 'procedural-terrain') return terrainStation(x, card, labels, comma, narrow0);
    return null;
  };
  const stations = cards.map((el, i) => {
    const id = el.dataset.station ?? '';
    const x = STATION_X[i] ?? 15 + i * 10;
    const ctl = make(id, x, el);
    return { id, x, ctl, park: x + (ctl?.park ?? -1), near: 0, dwell: 0, a: 0, b: 0 };
  });

  const lamps: Lamp[] = [];
  [-4.5, -0.6, 3.2].forEach((x, k) =>
    lamps.push({ pos: [x, 10.5, 2.4], power: 18, on: 0, at: 0.006 + k * 0.014, wide: true }),
  );
  for (let x = 9; x <= 52; x += 5) {
    lamps.push({
      pos: [x, 8.2, 2.2],
      power: 16,
      on: 0,
      at: T.cascade + (x - 9) * 0.0011,
      wide: false,
    });
  }
  for (const s of stations) {
    const at = T.cascade + (s.x - 9) * 0.0011 + 0.004;
    lamps.push({
      pos: [s.x, 5.0, s.id === 'procedural-terrain' ? -2.4 : 0],
      power: 18,
      on: 0,
      at,
      wide: false,
    });
    for (const l of s.ctl?.lamps ?? []) {
      l.at = at;
      lamps.push(l);
    }
  }

  // The run: the ball travels from the hopper to each station's stop, waits
  // there for a stretch of scroll, and goes on to the end of the line. It
  // eases into and out of every stop.
  {
    const pts = [HOPPER, ...stations.map((s) => s.park), BALL_END];
    let dist = 0;
    for (let i = 0; i + 1 < pts.length; i++) dist += Math.abs(pts[i + 1] - pts[i]);
    const travel = T.run1 - T.run0 - DWELL * stations.length;
    let u = T.run0;
    stations.forEach((s, i) => {
      u += (travel * Math.abs(pts[i + 1] - pts[i])) / dist;
      s.a = u;
      s.b = u += DWELL;
    });
  }
  const lineAt = (p: number) => {
    let from = HOPPER,
      u0 = T.run0;
    for (const s of stations) {
      if (p < s.a) return lerp(from, s.park, smooth((p - u0) / (s.a - u0)));
      if (p <= s.b) return s.park;
      from = s.park;
      u0 = s.b;
    }
    return lerp(from, BALL_END, smooth((p - u0) / (T.run1 - u0)));
  };

  // ── Canvas, camera ─────────────────────────────────────────────────────────
  const mainCam = new Camera([-1.2, 5.2, 21], [-1.2, 4, 0], 34);
  let cam = mainCam;
  let vdpr = 1;
  const camS = cam.position.map((v) => new Spring(26, 10, v));
  const tgtS = cam.target.map((v) => new Spring(26, 10, v));
  const shake = new Spring(260, 9);
  // The lens shift that clears the card moves with the camera's own spring.
  const lensS = new Spring(26, 10, 0.5);
  let W = 0,
    H = 0,
    dpr = 1,
    narrow = false;
  const resize = () => {
    const r = canvas.getBoundingClientRect();
    narrow = r.width < 760;
    dpr = Math.min(devicePixelRatio || 1, narrow ? 1.5 : 2);
    W = r.width;
    H = r.height;
    canvas.width = Math.max(1, Math.round(W * dpr));
    canvas.height = Math.max(1, Math.round(H * dpr));
    mainCam.fov = narrow ? 52 : 34;
    mainCam.resize(W, H, W / 2, H * (narrow ? 0.42 : 0.5));
    glow.width = Math.max(1, Math.ceil(W / 4));
    glow.height = Math.max(1, Math.ceil(H / 4));
  };

  // ── Lighting: a weak moon plus every lamp, inverse-square, tone-mapped ────
  const shadeRgb = (n: Vec3, p: Vec3, base: Rgb, amb = 0.1): Rgb => {
    let k = amb + Math.max(0, vec.dot(n, MOON)) * 0.12;
    let warm = 0;
    for (const l of lamps) {
      if (l.on <= 0.01) continue;
      const L = vec.sub(l.pos, p);
      const d2 = vec.dot(L, L);
      if (d2 > 260) continue;
      const lam = Math.max(0, vec.dot(n, L) / Math.sqrt(d2));
      const e = (l.on * l.power * lam) / (1 + 0.9 * d2);
      k += e;
      warm += e;
    }
    // Roll the highlights off instead of clipping to white.
    k = (k / (1 + 0.5 * k)) * 1.5;
    warm = warm / (1 + 0.5 * warm);
    const c = (i: number, w: number) => Math.min(255, base[i] * k + warm * w);
    return [c(0, 22), c(1, 18), c(2, 8)];
  };
  const shade = (n: Vec3, p: Vec3, base: Rgb, amb = 0.1) => css(shadeRgb(n, p, base, amb));

  // ── Painter's queue ───────────────────────────────────────────────────────
  // Every solid also paints black into the glow buffer, so a light behind a
  // post is hidden from the bloom too.
  let Q: [number, () => void][] = [];
  const P = (p: Vec3) => cam.project(p);
  const px = (meters: number, z: number) => (meters * cam.focal) / z;
  const push = (z: number, fn: () => void) => {
    if (z > 0.3) Q.push([z, fn]);
  };
  const path = (c: CanvasRenderingContext2D, s: readonly (readonly number[])[]) => {
    c.beginPath();
    s.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])));
    c.closePath();
  };
  const occlude = (s: readonly (readonly number[])[]) => {
    gctx.save();
    gctx.scale(0.25, 0.25);
    path(gctx, s);
    gctx.fillStyle = '#000';
    gctx.fill();
    gctx.restore();
  };
  /** Clips a polygon to the near plane, so a face reaching behind the lens
   * is cut where it crosses instead of vanishing whole. */
  const NEAR = 0.32;
  const clipNear = (pts: Vec3[]): Vec3[] => {
    const d = pts.map((q) => P(q)[2]);
    if (d.every((v) => v >= NEAR)) return pts;
    const out: Vec3[] = [];
    pts.forEach((a, i) => {
      const j = (i + 1) % pts.length;
      if (d[i] >= NEAR) out.push(a);
      if (d[i] >= NEAR !== d[j] >= NEAR) {
        const k = (NEAR - d[i]) / (d[j] - d[i]);
        out.push(vec.add(a, vec.mul(vec.sub(pts[j], a), k)));
      }
    });
    return out;
  };
  const face = (pts: Vec3[], base: Rgb, opts: FaceOpts = {}) => {
    const kept = clipNear(pts);
    if (kept.length < 3) return;
    const s = kept.map(P);
    let n = vec.norm(vec.cross(vec.sub(pts[1], pts[0]), vec.sub(pts[pts.length - 1], pts[0])));
    const c = vec.mul(
      pts.reduce((a, q) => vec.add(a, q), [0, 0, 0] as Vec3),
      1 / pts.length,
    );
    const facing = vec.dot(n, vec.sub(cam.position, c)) >= 0;
    if (!facing && opts.cull !== false) return;
    // Two-sided surfaces are lit on the side the camera sees.
    if (vec.dot(n, vec.sub(cam.position, c)) < 0) n = vec.mul(n, -1);
    const color = shade(n, c, base, opts.amb);
    const z = s.reduce((a, q) => a + q[2], 0) / s.length + (opts.bias ?? 0);
    push(z, () => {
      path(ctx, s);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 0.6;
      ctx.stroke();
      if (opts.occlude !== false) occlude(s);
    });
  };
  const box = (
    x0: number,
    y0: number,
    z0: number,
    x1: number,
    y1: number,
    z1: number,
    base: Rgb,
    opts?: FaceOpts,
  ) => {
    face(
      [
        [x0, y0, z1],
        [x1, y0, z1],
        [x1, y1, z1],
        [x0, y1, z1],
      ],
      base,
      opts,
    );
    face(
      [
        [x1, y0, z0],
        [x0, y0, z0],
        [x0, y1, z0],
        [x1, y1, z0],
      ],
      base,
      opts,
    );
    face(
      [
        [x0, y1, z1],
        [x1, y1, z1],
        [x1, y1, z0],
        [x0, y1, z0],
      ],
      base,
      opts,
    );
    face(
      [
        [x0, y0, z0],
        [x1, y0, z0],
        [x1, y0, z1],
        [x0, y0, z1],
      ],
      base,
      opts,
    );
    face(
      [
        [x1, y0, z1],
        [x1, y0, z0],
        [x1, y1, z0],
        [x1, y1, z1],
      ],
      base,
      opts,
    );
    face(
      [
        [x0, y0, z0],
        [x0, y0, z1],
        [x0, y1, z1],
        [x0, y1, z0],
      ],
      base,
      opts,
    );
  };
  /** An oriented box from a centre and three half-axes. */
  const obox = (c: Vec3, ax: Vec3, ay: Vec3, az: Vec3, base: Rgb, o?: FaceOpts) => {
    const v = (i: number, j: number, k: number): Vec3 =>
      vec.add(c, vec.add(vec.mul(ax, i), vec.add(vec.mul(ay, j), vec.mul(az, k))));
    const F = (a: Vec3[]) => face(a, base, o);
    F([v(-1, -1, 1), v(1, -1, 1), v(1, 1, 1), v(-1, 1, 1)]);
    F([v(1, -1, -1), v(-1, -1, -1), v(-1, 1, -1), v(1, 1, -1)]);
    F([v(-1, 1, 1), v(1, 1, 1), v(1, 1, -1), v(-1, 1, -1)]);
    F([v(-1, -1, -1), v(1, -1, -1), v(1, -1, 1), v(-1, -1, 1)]);
    F([v(1, -1, 1), v(1, -1, -1), v(1, 1, -1), v(1, 1, 1)]);
    F([v(-1, -1, -1), v(-1, -1, 1), v(-1, 1, 1), v(-1, 1, -1)]);
  };
  /** An image mapped onto a planar quad (tl, tr, br, bl), affine. */
  const image = (
    q: Vec3[],
    img: CanvasImageSource,
    iw: number,
    ih: number,
    bias = -0.02,
    smoothing = true,
  ) => {
    const s = q.map(P);
    if (s.some((v) => v[2] < 0.35)) return;
    const z = s.reduce((a, v) => a + v[2], 0) / 4 + bias;
    const c = ctx,
      d = vdpr;
    push(z, () => {
      c.save();
      path(c, s);
      c.clip();
      c.setTransform(
        ((s[1][0] - s[0][0]) / iw) * d,
        ((s[1][1] - s[0][1]) / iw) * d,
        ((s[3][0] - s[0][0]) / ih) * d,
        ((s[3][1] - s[0][1]) / ih) * d,
        s[0][0] * d,
        s[0][1] * d,
      );
      c.imageSmoothingEnabled = smoothing;
      c.drawImage(img, 0, 0, iw, ih);
      c.restore();
      occlude(s);
    });
  };
  /** A world-anchored caption in the mono face, as printed on a screen. */
  const label = (p: Vec3, text: string, size: number, color: string) => {
    const s = P(p);
    if (s[2] < 0.5) return;
    const c = ctx;
    // Saved and restored: the letters of NaN are drawn on their baseline.
    push(s[2] - 0.05, () => {
      c.save();
      c.font = `500 ${Math.max(7, px(size, s[2]))}px "Martian Mono", monospace`;
      c.textAlign = 'left';
      c.textBaseline = 'top';
      c.fillStyle = color;
      c.fillText(text, s[0], s[1]);
      c.restore();
    });
  };
  // Emissive drawing goes to the frame and to the glow buffer.
  const emit = (fn: (c: CanvasRenderingContext2D) => void) => {
    fn(ctx);
    gctx.save();
    gctx.scale(0.25, 0.25);
    fn(gctx);
    gctx.restore();
  };
  /** A disc; with no style it only traces the path, for a gradient fill after. */
  const dot = (c: CanvasRenderingContext2D, x: number, y: number, r: number, style = '') => {
    c.beginPath();
    c.arc(x, y, r, 0, Math.PI * 2);
    if (!style) return;
    c.fillStyle = style;
    c.fill();
  };

  // ── The word: N, a, N as extruded letters ─────────────────────────────────
  const glyphs = ['N', 'a', 'N'].map((ch) => ({ ch, l: 0, r: 0, asc: 1 }));
  let U = 0.01;
  let slots = [-1.8, 0, 1.8];
  // The plinth runs half a metre past the outer letters.
  let plinth = [-3.4, 3.0];
  // Each heaped letter hangs from its lifting point a, turned by th, exactly
  // as it will once the hook takes it there.
  let heap: { a: Vec3; th: number; z: number }[] = [];
  const measure = () => {
    ctx.save();
    ctx.font = FONT;
    ctx.fontStretch = 'expanded';
    for (const g of glyphs) {
      const m = ctx.measureText(g.ch);
      Object.assign(g, {
        l: m.actualBoundingBoxLeft,
        r: m.actualBoundingBoxRight,
        asc: m.actualBoundingBoxAscent,
      });
    }
    ctx.restore();
    U = 2.4 / glyphs[0].asc;
    const widths = glyphs.map((g) => (g.r + g.l) * U);
    const gap = 0.3;
    let x = -(widths.reduce((a, b) => a + b, 0) + gap * 2) / 2 - 0.2;
    slots = widths.map((w) => {
      const c = x + w / 2;
      x += w + gap;
      return c;
    });
    plinth = [slots[0] - widths[0] / 2 - 0.5, slots[2] + widths[2] / 2 + 0.5];
    // The heap, at three depths: the last N lies on its side at the back, the
    // a lies on its side in front of its far end, and the first N lies across
    // the top. Each hangs from its lifting point, turned by th, as it will
    // once the hook takes it; place() sets that point from the turned box.
    const h = glyphs.map((g) => g.asc * U);
    const box = (i: number, th: number) => {
      const c = Math.cos(th),
        s = Math.sin(th);
      const pts = [
        [-widths[i] / 2, -0.15],
        [widths[i] / 2, -0.15],
        [-widths[i] / 2, -0.15 - h[i]],
        [widths[i] / 2, -0.15 - h[i]],
      ].map(([x, y]) => [x * c - y * s, x * s + y * c]);
      const xs = pts.map((q) => q[0]),
        ys = pts.map((q) => q[1]);
      return { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys) };
    };
    const nB = box(2, Math.PI / 2);
    const right = HEAP + nB.x1;
    const aTh = -Math.PI / 2 + 0.12;
    const aB = box(1, aTh);
    const tTh = Math.PI / 2 + 0.12;
    const tB = box(0, tTh);
    heap = [
      { a: [HEAP - 0.3 - tB.x0, widths[2] + 0.03 - tB.y0, 0], th: tTh, z: 0.05 },
      { a: [right + 0.5 - aB.x1, -aB.y0 + 0.01, 0], th: aTh, z: 0.62 },
      { a: [HEAP, -nB.y0, 0], th: Math.PI / 2, z: -0.3 },
    ];
  };
  const glyph = (
    g: (typeof glyphs)[number],
    cx: number,
    by: number,
    zf: number,
    th = 0,
    pivot: Vec3 | null = null,
  ) => {
    const DEPTH = 0.55;
    const layers = narrow ? 8 : 14;
    const rot = (p: Vec3): Vec3 => {
      if (!th || !pivot) return p;
      const dx = p[0] - pivot[0],
        dy = p[1] - pivot[1];
      return [
        pivot[0] + dx * Math.cos(th) - dy * Math.sin(th),
        pivot[1] + dx * Math.sin(th) + dy * Math.cos(th),
        p[2],
      ];
    };
    const ex: Vec3 = [U * Math.cos(th), U * Math.sin(th), 0];
    const ey: Vec3 = [U * Math.sin(th), -U * Math.cos(th), 0];
    const ox = cx - ((g.r - g.l) / 2) * U;
    const center = rot([cx, by + g.asc * U * 0.5, zf - DEPTH / 2]);
    const front = shade([0, 0, 1], center, [233, 235, 230], 0.16);
    const side = shade(vec.norm([0.4, 0.5, 0.2]), center, [120, 126, 132], 0.12);
    // The letters are drawn as affine slices. Once the camera has moved on
    // down the line it sees them edge-on, where depth varies so much across
    // a letter that the approximation blows it up to fill the screen, so
    // they are left out.
    const cz = P(center)[2];
    const corners = [
      rot([ox - g.l * U, by, zf]),
      rot([ox + g.r * U, by, zf]),
      rot([ox - g.l * U, by + g.asc * U, zf - DEPTH]),
      rot([ox + g.r * U, by + g.asc * U, zf - DEPTH]),
    ].map((q) => P(q)[2]);
    const zMin = Math.min(...corners);
    if (zMin < 1.5 || Math.max(...corners) / zMin > 1.4) return;
    push(cz, () => {
      for (const c of [ctx, gctx]) {
        c.save();
        c.font = FONT;
        c.fontStretch = 'expanded';
        const k0 = c === ctx ? dpr : 0.25;
        for (let k = c === ctx ? 0 : layers; k <= layers; k++) {
          const O = rot([ox, by, zf - DEPTH * (1 - k / layers)]);
          // Screen-space basis from a short finite difference (4 font px).
          const s0 = P(O),
            s1 = P(vec.add(O, vec.mul(ex, 4))),
            s2 = P(vec.add(O, vec.mul(ey, 4)));
          c.setTransform(
            (k0 * (s1[0] - s0[0])) / 4,
            (k0 * (s1[1] - s0[1])) / 4,
            (k0 * (s2[0] - s0[0])) / 4,
            (k0 * (s2[1] - s0[1])) / 4,
            k0 * s0[0],
            k0 * s0[1],
          );
          c.fillStyle = c === ctx ? (k === layers ? front : side) : '#000';
          c.fillText(g.ch, 0, 0);
        }
        c.restore();
      }
    });
  };

  // ── Physics state ─────────────────────────────────────────────────────────
  // The crane runs on its own clock that follows the scroll like a heavy
  // machine: a critically damped follower with a speed limit, so a fast
  // scroll never yanks the load.
  const craneQ = { x: 0, v: 0 };
  const trolley = { x: 0, v: 0 };
  const pend = { th: 0, w: 0 };
  const landed = [false, false, false];
  const ball = { x: HOPPER, vx: 0, y: 6.4, vy: 0, dropped: false };
  let ballLight: { pos: Vec3; k: number } | null = null;
  const sparks: { p: Vec3; v: Vec3; life: number }[] = [];
  const dust: { p: Vec3; r: number; life: number }[] = [];
  const sparkBurst = (p: Vec3, n: number, power: number, up = 2.5) => {
    if (still) return;
    for (let i = 0; i < (narrow ? n / 2 : n); i++) {
      const a = Math.random() * Math.PI * 2;
      const s = power * (0.3 + Math.random());
      sparks.push({
        p: [...p],
        v: [Math.cos(a) * s, up + Math.random() * up, Math.sin(a) * s * 0.6],
        life: 0.5 + Math.random() * 0.6,
      });
    }
  };
  const dustPuff = (p: Vec3, n: number) => {
    if (still) return;
    for (let i = 0; i < n; i++) {
      dust.push({
        p: [p[0] + (Math.random() - 0.5) * 2.2, p[1], p[2] + (Math.random() - 0.5)],
        r: 0.2,
        life: 1.4 + Math.random(),
      });
    }
  };

  // ── Scroll → story ────────────────────────────────────────────────────────
  const progress = () => {
    const r = root.getBoundingClientRect();
    return clamp(-r.top / Math.max(1, r.height - innerHeight));
  };
  // Crane schedule for clock q: letter k is lifted off the heap while
  // k ≤ q < k + 1, and q in [3, 3.5] parks the trolley out of the way.
  const crane = (q: number) => {
    const rest = 1.2;
    if (q >= 3) {
      return {
        k: 3,
        u: 1,
        tx: lerp(slots[2], 6, smooth((q - 3) / 0.5)),
        rope: rest,
        attached: false,
        rot: 0,
      };
    }
    const k = Math.floor(q);
    const u = q - k;
    const top = glyphs[k].asc * U;
    const reach = (bottom: number) => BEAM - 0.25 - (bottom + top) - 0.15;
    const from0 = heap[k].a;
    const pick = BEAM - 0.25 - from0[1];
    const carry = reach(3.4);
    const land = reach(PLINTH);
    const from = k === 0 ? 0 : slots[k - 1];
    let tx = from0[0],
      rope = rest;
    if (u < 0.18) tx = lerp(from, from0[0], phase(u, 0, 0.18));
    else if (u < 0.32) rope = lerp(rest, pick, phase(u, 0.18, 0.32));
    else if (u < 0.44) rope = lerp(pick, carry, phase(u, 0.32, 0.42));
    else if (u < 0.7) {
      tx = lerp(from0[0], slots[k], phase(u, 0.44, 0.7));
      rope = carry;
    } else if (u < 0.86) {
      tx = slots[k];
      rope = lerp(carry, land, phase(u, 0.7, 0.86));
    } else {
      tx = slots[k];
      rope = lerp(land, rest, phase(u, 0.86, 1));
    }
    // Once clear of the heap, the letter swings round to hang upright.
    const rot = heap[k].th * (1 - phase(u, 0.38, 0.52));
    return { k, u, tx, rope, attached: u >= 0.32 && u < 0.86, rot };
  };
  /** Where letter i is on clock q: 0 on the floor, 1 on the hook, 2 placed. */
  const letterState = (i: number, q: number) => {
    const u = q - i;
    return u < 0.32 ? 0 : u < 0.86 ? 1 : 2;
  };
  const camFor = (p: number, bx: number) => {
    const zoom = narrow ? 1.3 : 1;
    type Pose = { pos: Vec3; tgt: Vec3 };
    const ix = narrow ? -3.8 : -2.6;
    const intro: Pose = { pos: [ix, 5.2, 21 * zoom], tgt: [ix, 4.0, 0] };
    // Phones pull back to a wide shot that holds the heap, the plinth and
    // the whole word at once, and barely follow the trolley.
    const follow = narrow ? 0.15 : 0.3;
    const bx0 = narrow ? -4 : -1.2;
    const build: Pose = {
      pos: [lerp(bx0, trolley.x, follow), 4.6, narrow ? 25 : 16.5],
      tgt: [lerp(bx0, trolley.x, follow * 0.75), 3.6, 0],
    };
    const drop: Pose = { pos: [3.2, 3.4, 10 * zoom], tgt: [HOPPER + 0.5, 2.4, 0] };
    // A steady tracking shot: no dolly or reframing per station, so the
    // hall slides past at exactly the ball's speed.
    const run: Pose = {
      pos: [bx - (narrow ? 2.4 : 3.4), 2.85, 6.9 * zoom],
      tgt: [bx + (narrow ? 0.8 : 1.8), 2.1, -0.6],
    };
    const end: Pose = { pos: [bx - 1.5, 6.5, 12 * zoom], tgt: [bx + 1, 1.2, 0] };
    const blend = (a: Pose, b: Pose, t: number): Pose => ({
      pos: mix3(a.pos, b.pos, t),
      tgt: mix3(a.tgt, b.tgt, t),
    });
    let c = blend(intro, build, phase(p, T.lights, T.crane0 + 0.04));
    c = blend(c, drop, phase(p, T.crane1 + 0.01, T.drop));
    c = blend(c, run, phase(p, T.drop + 0.02, T.run0 + 0.03));
    // At a stop the camera leaves the line and faces the station.
    for (const s of stations) {
      if (s.dwell <= 0 || !s.ctl) continue;
      const q = s.ctl.pose(narrow);
      c = blend(c, { pos: vec.add(q.pos, [s.x, 0, 0]), tgt: vec.add(q.tgt, [s.x, 0, 0]) }, s.dwell);
    }
    return blend(c, end, phase(p, T.run1, 1));
  };

  // ── Pointer: at a stop, the station takes the gesture ──────────────────
  // A press on something the station can move holds it and keeps the page
  // from scrolling; a 'sweep' (the turntable) only takes sideways drags, so
  // a vertical drag over it still scrolls the page.
  let heldBy: string | null = null;
  let held: Station | null = null;
  let sweep: { x: number; y: number; ctl: Station; id: number } | null = null;
  const local = (e: { clientX: number; clientY: number }) => {
    const r = canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top] as const;
  };
  const activeCtl = () => stations.find((s) => s.id === activeId)?.ctl ?? null;
  const release = () => {
    held?.up?.();
    held = null;
    heldBy = null;
    sweep = null;
    canvas.classList.remove('is-grabbing');
  };
  const take = (ctl: Station, e: PointerEvent, x: number, y: number) => {
    held = ctl;
    heldBy = activeId;
    ctl.down?.(x, y);
    canvas.setPointerCapture(e.pointerId);
    canvas.classList.add('is-grabbing');
  };
  const offs: (() => void)[] = [];
  const on = (
    el: EventTarget,
    type: string,
    fn: (e: Event) => void,
    opts?: AddEventListenerOptions,
  ) => {
    el.addEventListener(type, fn, opts);
    offs.push(() => el.removeEventListener(type, fn, opts));
  };
  on(canvas, 'pointerdown', (ev) => {
    const e = ev as PointerEvent;
    const ctl = activeCtl();
    if (!ctl?.hit || e.button > 0) return;
    const [x, y] = local(e);
    const kind = ctl.hit(x, y);
    if (!kind) return;
    if (kind === 'sweep' && e.pointerType === 'touch') {
      sweep = { x, y, ctl, id: e.pointerId };
      return;
    }
    e.preventDefault();
    take(ctl, e, x, y);
  });
  on(canvas, 'pointermove', (ev) => {
    const e = ev as PointerEvent;
    const [x, y] = local(e);
    if (held) {
      held.move?.(x, y);
      return;
    }
    if (sweep) {
      const dx = x - sweep.x,
        dy = y - sweep.y;
      if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy)) {
        const { ctl } = sweep;
        sweep = null;
        take(ctl, e, x - dx, y - dy);
        ctl.move?.(x, y);
      } else if (Math.abs(dy) > 8) sweep = null;
      return;
    }
    if (e.pointerType === 'mouse') {
      const ctl = activeCtl();
      canvas.classList.toggle('is-grabbable', !!ctl?.hit?.(x, y));
    }
  });
  on(canvas, 'pointerup', release);
  on(canvas, 'pointercancel', release);
  // A touch on something movable must not scroll the page.
  on(
    canvas,
    'touchstart',
    (ev) => {
      const e = ev as TouchEvent;
      const ctl = activeCtl();
      const tp = e.touches[0];
      if (!ctl?.hit || !tp || e.touches.length > 1) return;
      const [x, y] = local(tp);
      if (ctl.hit(x, y) === 'grab') e.preventDefault();
    },
    { passive: false },
  );

  // ── Frame ─────────────────────────────────────────────────────────────────
  let raf = 0,
    last = 0,
    t = 0,
    lastBx = HOPPER,
    activeId: string | null = null,
    visible = true;

  const frame = (now: number) => {
    raf = 0;
    const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
    last = now;
    t += dt;
    const p = progress();

    // Lamps switch on with a cold-start flicker.
    for (const l of lamps) {
      const raw = clamp((p - l.at) / 0.012);
      const flick =
        still || raw >= 1 || raw <= 0
          ? 1
          : 0.55 + 0.45 * Math.sign(Math.sin(t * 40 + l.pos[0] * 7));
      l.on = raw * flick;
    }

    // Crane clock, then the trolley rides its schedule.
    const qT =
      clamp((p - T.crane0) / (T.crane1 - T.crane0)) * 3 +
      smooth(clamp((p - T.crane1) / 0.04)) * 0.5;
    if (still) {
      craneQ.x = qT;
      craneQ.v = 0;
    } else {
      craneQ.v += (60 * (qT - craneQ.x) - 2 * Math.sqrt(60) * craneQ.v) * dt;
      craneQ.v = clamp(craneQ.v, -0.55, 0.55);
      craneQ.x += craneQ.v * dt;
    }
    const cr = crane(craneQ.x);
    const v0 = trolley.v;
    trolley.v = (cr.tx - trolley.x) / Math.max(dt, 1e-4);
    trolley.x = cr.tx;

    // The load: a heavy pendulum, θ'' = −(g sinθ + a cosθ) / L − c θ'. It
    // only swings while a letter hangs on it, and the rigger steadies it as
    // it is lowered, so it lands square.
    const acc = still ? 0 : clamp((trolley.v - v0) / Math.max(dt, 1e-4), -4, 4);
    const L = Math.max(0.6, cr.rope);
    if (still || !cr.attached) {
      pend.th = 0;
      pend.w = 0;
    } else {
      for (let i = 0; i < 4; i++) {
        const h = dt / 4;
        pend.w += (-(9.81 * Math.sin(pend.th) + acc * Math.cos(pend.th)) / L - 1.3 * pend.w) * h;
        pend.th = clamp(pend.th + pend.w * h, -0.35, 0.35);
      }
      const steady = 1 - phase(cr.u, 0.66, 0.84);
      pend.th *= steady;
      pend.w *= steady;
    }
    const hook: Vec3 = [trolley.x + Math.sin(pend.th) * L, BEAM - 0.25 - Math.cos(pend.th) * L, 0];

    // Landings: sparks, dust and a jolt through the hall.
    glyphs.forEach((_, i) => {
      const down = letterState(i, craneQ.x) === 2;
      if (down && !landed[i]) {
        sparkBurst([slots[i], PLINTH, 0.3], 60, 4.5);
        dustPuff([slots[i], PLINTH, 0.2], narrow ? 5 : 10);
        if (!still) shake.v += 9;
      }
      landed[i] = down;
    });

    // Ball: falls from the hopper, bounces on the belt, then rides it.
    if (p < T.drop) {
      ball.dropped = false;
      ball.y = 6.4;
      ball.vy = 0;
    } else if (!ball.dropped) {
      ball.dropped = true;
      if (still) ball.y = BELT + R;
    }
    if (ball.dropped && !still) {
      ball.vy -= 9.81 * dt;
      ball.y += ball.vy * dt;
      if (ball.y < BELT + R) {
        if (ball.vy < -1.5) {
          sparkBurst([ball.x, BELT, 0.4], Math.min(40, -ball.vy * 6), 2.5, 1.5);
          shake.v += -ball.vy * 0.6;
        }
        ball.y = BELT + R;
        ball.vy = -ball.vy * 0.45;
        if (Math.abs(ball.vy) < 0.4) ball.vy = 0;
      }
    }
    // The belt follows the scroll with inertia and a speed limit, so a wheel
    // notch never teleports the ball through a station. A station may send
    // it on (the curtain's ball, rolled through).
    let bx = lineAt(p);
    for (const s of stations) if (s.ctl?.ballTarget) bx = s.ctl.ballTarget(bx, p >= s.a);
    lastBx = ball.x;
    if (still) {
      ball.x = bx;
      ball.vx = 0;
    } else {
      ball.vx += (40 * (bx - ball.x) - 2 * Math.sqrt(40) * ball.vx) * dt;
      ball.vx = clamp(ball.vx, -5, 5);
      ball.x += ball.vx * dt;
    }
    const belt = ball.x - HOPPER;

    // Each stop: dwell is how far the camera has turned to the station,
    // near how close the ball is to where it waits.
    activeId = null;
    for (const s of stations) {
      s.dwell = phase(p, s.a - 0.016, s.a + 0.008) * (1 - phase(p, s.b - 0.008, s.b + 0.016));
      const near = smooth(1 - Math.abs(ball.x - s.park) / 4) || 0;
      // Leaving a stop puts back whatever the visitor moved there.
      if (near === 0 && s.near > 0) s.ctl?.reset?.();
      s.near = near;
      if (s.dwell > 0.35) activeId = s.id;
    }
    if (activeId !== heldBy) release();

    // Camera with mass, plus the jolt.
    const cp = camFor(p, ball.x);
    camS.forEach((s, i) => {
      s.target = cp.pos[i];
      if (still) s.snap(cp.pos[i]);
      else s.step(dt);
    });
    tgtS.forEach((s, i) => {
      s.target = cp.tgt[i];
      if (still) s.snap(cp.tgt[i]);
      else s.step(dt);
    });
    shake.target = 0;
    shake.step(dt);
    const sh = still ? 0 : shake.x * 0.02;
    mainCam.position = [
      camS[0].x + Math.sin(t * 61) * sh,
      camS[1].x + Math.cos(t * 53) * sh,
      camS[2].x,
    ];
    mainCam.target = [tgtS[0].x, tgtS[1].x, tgtS[2].x];
    // On wide screens a project card covers the right third, so the lens
    // shifts the station left of it.
    // Wide screens keep the ball left of where the cards open for the whole
    // run, rather than shifting the lens as each card comes and goes.
    const onLine = phase(p, T.drop + 0.02, T.run0 + 0.03) * (1 - phase(p, T.run1, 1));
    lensS.target = narrow ? 0.5 : 0.5 - 0.11 * onLine;
    if (still) lensS.snap(lensS.target);
    else lensS.step(dt);
    mainCam.cx = W * lensS.x;
    // Phones frame the crane low under the name, then lift the line above the card.
    if (narrow) {
      const lift = phase(p, T.lights, T.crane0 + 0.04);
      // At a stop the card grows with its controls, so the station rides
      // higher still.
      const stop = stations.reduce((m, s) => Math.max(m, s.dwell), 0);
      mainCam.cy =
        H * lerp(lerp(lerp(0.62, 0.5, lift), 0.42, phase(p, T.crane1, T.run0)), 0.3, stop);
    }
    mainCam.update();
    const camX = mainCam.position[0];

    const bs = { x: ball.x, y: ball.y, lastX: lastBx };
    for (const s of stations) s.ctl?.update(dt, t, bs, s.near, camX);

    for (const s of sparks) {
      s.v[1] -= 9.81 * dt;
      s.p = vec.add(s.p, vec.mul(s.v, dt));
      if (s.p[1] < 0.02) {
        s.p[1] = 0.02;
        s.v[1] *= -0.3;
        s.v[0] *= 0.6;
      }
      s.life -= dt;
    }
    for (let i = sparks.length - 1; i >= 0; i--) if (sparks[i].life <= 0) sparks.splice(i, 1);
    for (const d of dust) {
      d.r += dt * 0.9;
      d.p[1] += dt * 0.25;
      d.life -= dt;
    }
    for (let i = dust.length - 1; i >= 0; i--) if (dust[i].life <= 0) dust.splice(i, 1);

    render(p, cr, hook, belt, camX);
    updateDom(p);
    if (visible) raf = requestAnimationFrame(frame);
  };

  // ── The hall: shared by the main view and the screens inside it ─────────
  // Back wall and floor, flushed at once so the light cones sit over them.
  let beltAt = 0,
    progressAt = 0;
  const hallBack = (xa: number, xb: number) => {
    for (let x = Math.floor(xa / 4) * 4; x < xb; x += 4) {
      face(
        [
          [x, 0, -6],
          [x + 4, 0, -6],
          [x + 4, 13, -6],
          [x, 13, -6],
        ],
        [52, 56, 62],
        { amb: 0.12, occlude: false },
      );
    }
    const tile = narrow ? 4 : 3;
    for (let x = Math.floor((xa + 2) / tile) * tile; x < xb; x += tile) {
      for (let z = -6; z < 9; z += tile) {
        face(
          [
            [x, 0, z + tile],
            [x + tile, 0, z + tile],
            [x + tile, 0, z],
            [x, 0, z],
          ],
          [40, 43, 47],
          { amb: 0.14, occlude: false },
        );
      }
    }
    Q.sort((a, b) => b[0] - a[0]);
    for (const [, fn] of Q) fn();
    Q = [];

    ctx.globalCompositeOperation = 'lighter';
    for (const l of lamps) {
      if (l.on < 0.02 || l.bare) continue;
      const s = P(l.pos);
      const f = P([l.pos[0], 0, l.pos[2]]);
      // A lamp passing beside the lens would throw a cone over the whole
      // screen and then vanish at the near plane, so cones fade out as they
      // come close instead of popping.
      const fade = l.on * smooth(clamp((Math.min(s[2], f[2]) - 1.2) / 3));
      if (fade < 0.01) continue;
      const reachM = l.wide ? 3.4 : 2.3;
      const rr = px(reachM, f[2]);
      const rz = (Math.abs(P([l.pos[0], 0, l.pos[2] + 1.5])[1] - f[1]) / 1.5) * reachM;
      const cone = ctx.createLinearGradient(s[0], s[1], f[0], f[1]);
      cone.addColorStop(0, `rgb(255 246 220 / ${0.16 * fade})`);
      cone.addColorStop(1, 'rgb(255 246 220 / 0)');
      ctx.fillStyle = cone;
      ctx.beginPath();
      ctx.moveTo(s[0] - 2, s[1]);
      ctx.lineTo(s[0] + 2, s[1]);
      ctx.lineTo(f[0] + rr, f[1]);
      ctx.lineTo(f[0] - rr, f[1]);
      ctx.closePath();
      ctx.fill();
      ctx.save();
      ctx.translate(f[0], f[1]);
      ctx.scale(1, Math.max(0.05, rz / rr));
      const pool = ctx.createRadialGradient(0, 0, 0, 0, 0, rr);
      pool.addColorStop(0, `rgb(255 240 205 / ${0.2 * fade})`);
      pool.addColorStop(1, 'rgb(255 240 205 / 0)');
      dot(ctx, 0, 0, rr);
      ctx.fillStyle = pool;
      ctx.fill();
      ctx.restore();
    }
    ctx.globalCompositeOperation = 'source-over';
  };
  const hallFront = (xa: number, xb: number) => {
    // Belt in 2 m segments. Its faces sort as if slightly farther away, so
    // whatever rides on it is always drawn on top.
    const beltBias = { bias: 0.9 };
    for (let x = Math.max(HOPPER - 2, Math.floor(xa / 2) * 2); x < Math.min(58, xb); x += 2) {
      box(x, BELT - 0.25, -0.9, x + 2, BELT, 0.9, [34, 37, 41], beltBias);
      box(x + 0.9, 0, -0.75, x + 1.1, BELT - 0.25, -0.55, STEEL, beltBias);
      box(x + 0.9, 0, 0.55, x + 1.1, BELT - 0.25, 0.75, STEEL, beltBias);
      const off = ((beltAt % 0.5) + 0.5) % 0.5;
      for (let sx = x + off; sx < x + 2; sx += 0.5) {
        const a = P([sx, BELT + 0.005, -0.88]);
        const b = P([sx, BELT + 0.005, 0.88]);
        push((a[2] + b[2]) / 2 + 0.85, () => {
          ctx.strokeStyle = 'rgb(255 255 255 / 0.08)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(a[0], a[1]);
          ctx.lineTo(b[0], b[1]);
          ctx.stroke();
        });
      }
      const ledOn = clamp((progressAt - (T.cascade + (x - 9) * 0.0011)) / 0.01);
      if (ledOn > 0) {
        const s = P([x + 1, BELT - 0.12, 0.91]);
        push(s[2] - 0.1, () =>
          emit((c) =>
            dot(c, s[0], s[1], Math.max(1.5, px(0.05, s[2])), `rgb(198 244 50 / ${ledOn})`),
          ),
        );
      }
    }

    // Station portals: back legs only, so nothing stands between the camera
    // and the ball.
    for (const s of stations) {
      box(s.x - 2.1, 0, -1.72, s.x - 1.86, 5.4, -1.48, STEEL);
      box(s.x + 1.86, 0, -1.72, s.x + 2.1, 5.4, -1.48, STEEL);
      box(s.x - 2.2, 5.4, -1.75, s.x + 2.2, 5.75, 1.2, DARK);
      for (let x = s.x - 2.2, k = 0; x < s.x + 2.2 - 0.01; x += 0.55, k++) {
        face(
          [
            [x, 5.4, 1.21],
            [x + 0.55, 5.4, 1.21],
            [x + 0.55, 5.75, 1.21],
            [x, 5.75, 1.21],
          ],
          k % 2 ? LIME : [20, 22, 24],
          { amb: 0.35 },
        );
      }
    }
    for (const l of lamps) {
      const s = P(l.pos);
      if (s[2] < 0.3 || l.bare) continue;
      box(
        l.pos[0] - 0.3,
        l.pos[1] + 0.05,
        l.pos[2] - 0.3,
        l.pos[0] + 0.3,
        l.pos[1] + 0.3,
        l.pos[2] + 0.3,
        DARK,
      );
      if (l.on > 0.02)
        push(s[2] - 0.2, () =>
          emit((c) =>
            dot(c, s[0], s[1], Math.max(2, px(0.16, s[2])), `rgb(255 250 225 / ${l.on})`),
          ),
        );
    }
  };
  const drawBall = () => {
    const s = P([ball.x, ball.y, 0]);
    const r = px(R, s[2]);
    const lit = ballLight;
    push(s[2], () => {
      const g = ctx.createRadialGradient(s[0] - r * 0.35, s[1] - r * 0.4, r * 0.08, s[0], s[1], r);
      g.addColorStop(0, '#f1ffc4');
      g.addColorStop(0.45, 'rgb(198 244 50)');
      g.addColorStop(1, 'rgb(70 90 12)');
      dot(ctx, s[0], s[1], r);
      ctx.fillStyle = g;
      ctx.fill();
      // A nearby light warms the side that faces it: diffuse, falling off
      // across the sphere, with a small specular glint. Lit, not glowing.
      if (lit && lit.k > 0.01) {
        const l = P(lit.pos);
        let dx = l[0] - s[0],
          dy = l[1] - s[1];
        const dl = Math.hypot(dx, dy) || 1;
        dx /= dl;
        dy /= dl;
        ctx.save();
        dot(ctx, s[0], s[1], r);
        ctx.clip();
        ctx.globalCompositeOperation = 'lighter';
        const d = ctx.createRadialGradient(
          s[0] + dx * r * 0.55,
          s[1] + dy * r * 0.55,
          0,
          s[0] + dx * r * 0.2,
          s[1] + dy * r * 0.2,
          r * 1.15,
        );
        d.addColorStop(0, `rgb(255 214 150 / ${0.55 * lit.k})`);
        d.addColorStop(0.55, `rgb(255 190 110 / ${0.18 * lit.k})`);
        d.addColorStop(1, 'rgb(255 190 110 / 0)');
        ctx.fillStyle = d;
        ctx.fillRect(s[0] - r, s[1] - r, r * 2, r * 2);
        dot(ctx, s[0] + dx * r * 0.62, s[1] + dy * r * 0.62, r * 0.1);
        ctx.fillStyle = `rgb(255 248 230 / ${0.7 * lit.k})`;
        ctx.fill();
        ctx.restore();
      }
      gctx.save();
      gctx.scale(0.25, 0.25);
      dot(gctx, s[0], s[1], r * 0.85, 'rgb(198 244 50 / 0.2)');
      gctx.restore();
    });
    const f = P([ball.x, BELT + 0.005, 0]);
    // The contact shadow sorts just behind the ball, so no belt segment
    // nearer the lens can paint over it.
    push(s[2] + 0.01, () => {
      const lift = clamp((ball.y - BELT - R) / 4);
      const rr = px(R * 1.3, f[2]);
      ctx.save();
      ctx.translate(f[0], f[1]);
      ctx.scale(1, 0.3);
      const sg = ctx.createRadialGradient(0, 0, 0, 0, 0, rr);
      sg.addColorStop(0, `rgb(0 0 0 / ${0.6 * (1 - lift)})`);
      sg.addColorStop(1, 'rgb(0 0 0 / 0)');
      dot(ctx, 0, 0, rr);
      ctx.fillStyle = sg;
      ctx.fill();
      ctx.restore();
    });
  };
  const gfx: Gfx = {
    get ctx() {
      return ctx;
    },
    get gctx() {
      return gctx;
    },
    get cam() {
      return cam;
    },
    get narrow() {
      return narrow;
    },
    still,
    P,
    px,
    push,
    path,
    occlude,
    shadeRgb,
    face,
    box,
    obox,
    image,
    label,
    emit,
    dot,
    ball: drawBall,
    view(target: ViewTarget, x0: number, x1: number, extra: () => void) {
      const saved = { cam, ctx, gctx, vdpr, Q };
      cam = target.cam;
      ctx = target.ctx;
      gctx = target.gctx;
      vdpr = target.dpr;
      Q = [];
      ctx.setTransform(target.dpr, 0, 0, target.dpr, 0, 0);
      ctx.fillStyle = '#08090b';
      ctx.fillRect(0, 0, target.W, target.H);
      gctx.setTransform(1, 0, 0, 1, 0, 0);
      gctx.clearRect(0, 0, target.W, target.H);
      hallBack(x0, x1);
      hallFront(x0, x1);
      extra();
      drawBall();
      Q.sort((a, b) => b[0] - a[0]);
      for (const [, fn] of Q) fn();
      ({ cam, ctx, gctx, vdpr, Q } = saved);
    },
  };

  const render = (
    p: number,
    cr: ReturnType<typeof crane>,
    hook: Vec3,
    belt: number,
    camX: number,
  ) => {
    beltAt = belt;
    progressAt = p;
    vdpr = dpr;
    // The bloom station drives the bloom while the ball is near it.
    // Bloom is the same all along the hall; a station's own light source
    // makes its own halo. A station may light the ball.
    const bloom = { k: 0.5 };
    ballLight = null;
    for (const st of stations)
      if (st.ctl?.lightBall && st.near > 0)
        ballLight = st.ctl.lightBall({ x: ball.x, y: ball.y, lastX: ball.x }, st.near);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    gctx.setTransform(1, 0, 0, 1, 0, 0);
    gctx.clearRect(0, 0, glow.width, glow.height);
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, '#060708');
    bg.addColorStop(1, '#0d0f12');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);
    Q = [];

    hallBack(camX - 26, camX + 56);

    // Crane: four legs, two rails, a hazard-striped beam, trolley, rope, hook.
    // Once the camera has gone down the line, the front legs would stand
    // right beside the lens, so only the back ones are drawn.
    for (const x of [RAIL0 + 0.4, 4.6])
      for (const z of camX > 3 ? [-1.7] : [-1.7, 1.7])
        box(x - 0.15, 0, z - 0.15, x + 0.15, BEAM + 0.6, z + 0.15, STEEL);
    box(RAIL0, BEAM, -1.85, 5, BEAM + 0.35, -1.55, STEEL);
    box(RAIL0, BEAM, 1.55, 5, BEAM + 0.35, 1.85, STEEL);
    for (let x = RAIL0, k = 0; x < 5; x += 0.6, k++) {
      face(
        [
          [x, BEAM + 0.35, 1.86],
          [x + 0.6, BEAM + 0.35, 1.86],
          [x + 0.6, BEAM + 0.75, 1.86],
          [x, BEAM + 0.75, 1.86],
        ],
        k % 2 ? LIME : [20, 22, 24],
        { amb: 0.35 },
      );
    }
    box(RAIL0, BEAM + 0.35, 1.55, 5, BEAM + 0.75, 1.85, [30, 33, 37]);
    box(trolley.x - 0.45, BEAM - 0.25, -1.7, trolley.x + 0.45, BEAM + 0.1, 1.7, [20, 22, 24]);
    {
      const a = P([trolley.x, BEAM - 0.25, 0]);
      const b = P(hook);
      push((a[2] + b[2]) / 2, () => {
        ctx.strokeStyle = '#2a2e33';
        ctx.lineWidth = Math.max(1, px(0.04, b[2]));
        ctx.beginPath();
        ctx.moveTo(a[0], a[1]);
        ctx.lineTo(b[0], b[1]);
        ctx.stroke();
        dot(ctx, b[0], b[1], Math.max(2, px(0.12, b[2])), '#c6f432');
      });
    }
    // The plinth sorts as if well behind, so the letters on it always win.
    box(plinth[0], 0, -0.7, plinth[1], PLINTH, 0.7, [62, 66, 72], { bias: 2.5 });
    glyphs.forEach((g, i) => {
      const state = letterState(i, craneQ.x);
      if (state === 2) glyph(g, slots[i], PLINTH, 0.28);
      else if (state === 0) {
        const { a, th, z } = heap[i];
        glyph(g, a[0], a[1] - 0.15 - g.asc * U, z, th, a);
      } else {
        // Lifted clear, it swings back into the line of the plinth.
        const z = lerp(heap[i].z, 0.28, phase(cr.u, 0.32, 0.5));
        glyph(g, hook[0], hook[1] - 0.15 - g.asc * U, z, pend.th + cr.rot, hook);
      }
    });

    // Hopper.
    box(HOPPER - 0.8, 6.0, -0.8, HOPPER + 0.8, 7.0, 0.8, [40, 44, 48]);
    box(HOPPER - 0.82, 6.65, -0.82, HOPPER + 0.82, 6.8, 0.82, LIME, { amb: 0.5 });
    box(HOPPER - 0.1, 7.0, -0.1, HOPPER + 0.1, BEAM + 1.5, 0.1, STEEL);

    hallFront(camX - 22, camX + 56);

    // The stations.
    const bs = { x: ball.x, y: ball.y, lastX: lastBx };
    for (const st of stations) st.ctl?.draw(gfx, bs, camX, t);

    drawBall();

    Q.sort((a, b) => b[0] - a[0]);
    for (const [, fn] of Q) fn();

    for (const d of dust) {
      // Dust is drawn unsorted over the scene; a mote right beside the lens
      // would grow into a screen-wide veil, so near ones fade out.
      const s = P(d.p);
      const fade = clamp((s[2] - 2) / 3);
      if (fade <= 0) continue;
      dot(ctx, s[0], s[1], px(d.r, s[2]), `rgb(180 186 192 / ${0.12 * clamp(d.life) * fade})`);
    }
    emit((c) => {
      c.lineCap = 'round';
      for (const s of sparks) {
        const a = P(s.p);
        const b = P(vec.sub(s.p, vec.mul(s.v, 0.025)));
        if (a[2] < 0.3) continue;
        c.strokeStyle = `rgb(235 255 150 / ${clamp(s.life * 2)})`;
        c.lineWidth = Math.max(1, px(0.025, a[2]));
        c.beginPath();
        c.moveTo(a[0], a[1]);
        c.lineTo(b[0], b[1]);
        c.stroke();
      }
    });

    // Bloom: blur what glows and add it back. At the bloom station the bulb
    // drives it, and its screens show the passes.
    for (const st of stations) st.ctl?.beforeBloom?.(canvas, glow);
    if (canBloom) {
      const k = bloom.k;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.filter = `blur(${narrow ? 6 : 10}px)`;
      ctx.globalAlpha = Math.min(1, k);
      ctx.drawImage(glow, 0, 0, W, H);
      if (!narrow) {
        ctx.filter = 'blur(28px)';
        ctx.globalAlpha = Math.min(1, k * 0.8);
        ctx.drawImage(glow, 0, 0, W, H);
      }
      ctx.restore();
    }
    for (const st of stations) st.ctl?.afterBloom?.(canvas);
    const vg = ctx.createRadialGradient(
      W / 2,
      H / 2,
      Math.min(W, H) * 0.35,
      W / 2,
      H / 2,
      Math.max(W, H) * 0.75,
    );
    vg.addColorStop(0, 'rgb(0 0 0 / 0)');
    vg.addColorStop(1, 'rgb(0 0 0 / 0.55)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, W, H);
  };

  // ── DOM: hero, cards, rail ──────────────────────────────────────
  const updateDom = (p: number) => {
    const heroOut = smooth((p - 0.035) / 0.03);
    heroEl.style.opacity = String(1 - heroOut);
    heroEl.style.translate = `0 ${-heroOut * 30}px`;
    heroEl.style.visibility = heroOut >= 1 ? 'hidden' : '';
    for (const el of cards) {
      const on = el.dataset.station === activeId;
      if (on === el.classList.contains('is-on')) continue;
      el.classList.toggle('is-on', on);
      el.inert = !on;
      const v = el.querySelector('video');
      // Phones hide the capture, so it is neither fetched nor played there.
      if (!v || !v.offsetParent) continue;
      if (on && !still) {
        if (v.error || v.networkState === HTMLMediaElement.NETWORK_NO_SOURCE) v.load();
        v.play().catch(() => (v.controls = true));
      } else v.pause();
      if (on && still) v.controls = true;
    }
    root.classList.toggle('has-card', !!activeId);
    // Each part of the rail is a stretch of scroll: NaN until the drop, a
    // station from the stop before up to the end of its own, the game after.
    // The current one fills as the page scrolls, whatever the camera does.
    const ends = [T.drop, ...stations.map((s) => s.b), 1];
    rails.forEach((r, i) => {
      const a = i ? ends[i - 1] : 0;
      const fill = clamp((p - a) / (ends[i] - a), 0, 1);
      const on = p >= a && (p < ends[i] || i === rails.length - 1);
      r.classList.toggle('is-on', on);
      r.classList.toggle('is-done', !on && fill >= 1);
      const f = on ? fill.toFixed(3) : '0';
      if (r.style.getPropertyValue('--fill') !== f) r.style.setProperty('--fill', f);
    });
  };

  // ── Lifecycle ─────────────────────────────────────────────────────────────
  for (const el of cards) el.inert = true;
  resize();
  measure();
  document.fonts.ready.then(measure);
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);
  const io = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible && !raf) {
      last = 0;
      raf = requestAnimationFrame(frame);
    }
  });
  io.observe(root);
  raf = requestAnimationFrame(frame);

  return () => {
    offs.forEach((f) => f());
    for (const s of stations) s.ctl?.destroy?.();
    ro.disconnect();
    io.disconnect();
    cancelAnimationFrame(raf);
    raf = 0;
    visible = false;
  };
}
