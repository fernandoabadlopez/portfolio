// The four stops on the belt, one per case study, each with something to
// touch while the ball waits there: a bulb to drive past the bloom
// threshold, a curtain to pull with either solver, a target for an IK arm
// with a camera for a hand, and a terrain model on a turntable.

import { Camera, Cloth, Spring, vec, type Vec3 } from './sim';
import {
  BELT,
  DARK,
  LIME,
  R,
  clamp,
  css,
  lerp,
  mix3,
  smooth,
  type Gfx,
  type Lamp,
  type Rgb,
  type Station,
} from './kit';

export interface StationLabels {
  passes: string[];
  heightMap: string;
}

// ── Pointer → world ──────────────────────────────────────────────────────
const ray = (cam: Camera, sx: number, sy: number) => {
  const f = vec.norm(vec.sub(cam.target, cam.position));
  const r = vec.norm(vec.cross(f, [0, 1, 0]));
  const u = vec.cross(r, f);
  const d = vec.norm(
    vec.add(vec.mul(f, cam.focal), vec.add(vec.mul(r, sx - cam.cx), vec.mul(u, cam.cy - sy))),
  );
  return { o: cam.position, d, f };
};
const hitPlane = (o: Vec3, d: Vec3, p0: Vec3, n: Vec3): Vec3 | null => {
  const den = vec.dot(d, n);
  if (Math.abs(den) < 1e-6) return null;
  const t = vec.dot(vec.sub(p0, o), n) / den;
  return t > 0 ? vec.add(o, vec.mul(d, t)) : null;
};
/** Where the pointer meets the plane through p facing the camera. */
const onPlane = (cam: Camera, x: number, y: number, p: Vec3) => {
  const { o, d, f } = ray(cam, x, y);
  return hitPlane(o, d, p, vec.mul(f, -1));
};

// ── Card controls ────────────────────────────────────────────────────────
type Off = () => void;
const listen = (offs: Off[], el: EventTarget, type: string, fn: EventListener) => {
  el.addEventListener(type, fn);
  offs.push(() => el.removeEventListener(type, fn));
};
const range = (
  offs: Off[],
  card: HTMLElement,
  name: string,
  comma: boolean,
  on: (v: number) => void,
) => {
  const el = card.querySelector<HTMLInputElement>(`[data-ctl="${name}"]`);
  if (!el) return;
  const out = card.querySelector<HTMLOutputElement>(`[data-out="${name}"]`);
  const set = () => {
    const v = Number(el.value);
    if (out) {
      const s = el.dataset.fmt === 'int' ? String(Math.round(v)) : v.toFixed(2);
      out.value = comma ? s.replace('.', ',') : s;
    }
    el.style.setProperty('--p', String((v - Number(el.min)) / (Number(el.max) - Number(el.min))));
    on(v);
  };
  listen(offs, el, 'input', set);
  set();
};

// ═════════════════════════════ Bloom ═════════════════════════════════════
// A bulb on a cord. The fader drives it in HDR units; whatever passes the
// 0.85 threshold is blurred twice and added back, as in the project's five
// passes, which play on five screens hung from the portal.
export function bloomStation(
  S: number,
  card: HTMLElement,
  labels: StationLabels,
  comma: boolean,
): Station {
  const offs: Off[] = [];
  let I = 1.4;
  range(offs, card, 'intensity', comma, (x) => (I = x));
  const pivot: Vec3 = [S + 0.6, 5.4, 0.15];
  const L = 1.95;
  let bob: Vec3 = [pivot[0], pivot[1] - L, pivot[2]];
  let vel: Vec3 = [0, 0, 0];
  let grab: Vec3 | null = null;
  let cam: Camera | null = null;
  const bulb: Lamp = { pos: bob, power: 0, on: 0, at: 0, wide: false, bare: true };
  const PW = 160,
    PH = 90;
  const mk = () => {
    const c = document.createElement('canvas');
    c.width = PW;
    c.height = PH;
    return c;
  };
  const passes = [mk(), mk(), mk(), mk(), mk()];
  const pctx = passes.map((c) => c.getContext('2d')!);
  const thin = document.createElement('canvas');
  const tctx = thin.getContext('2d')!;
  const SW = 0.78,
    SH = SW * 0.5625,
    SG = 0.08,
    SY = 5.3,
    SZ = 1.05;
  const screens = labels.passes.map((_, i) => {
    const x = S - 2.12 + i * (SW + SG);
    return [
      [x, SY, SZ],
      [x + SW, SY, SZ],
      [x + SW, SY - SH, SZ],
      [x, SY - SH, SZ],
    ] as Vec3[];
  });
  let live = false;
  let halo: { x: number; y: number; u: number; b: number } | null = null;
  const bright = () => Math.max(0, I - 0.85);

  return {
    park: -1.3,
    pose: (narrow) =>
      narrow
        ? { pos: [-0.5, 3.9, 13.5], tgt: [-0.4, 3.3, -1.5] }
        : { pos: [-0.7, 3.8, 10.6], tgt: [-0.6, 3.4, -1.5] },
    lamps: [bulb],
    hit(x, y) {
      if (!cam) return false;
      const s = cam.project(bob);
      return Math.hypot(x - s[0], y - s[1]) < (0.4 * cam.focal) / s[2] + 16 ? 'grab' : false;
    },
    down(x, y) {
      this.move!(x, y);
    },
    move(x, y) {
      if (cam) grab = onPlane(cam, x, y, bob);
    },
    up() {
      grab = null;
    },
    update(dt, _t, _ball, _near, camX) {
      live = Math.abs(camX - S) < 18;
      // Spherical pendulum by position projection; a grab pulls the bulb.
      if (dt > 0 && live) {
        const h = dt / 4;
        for (let k = 0; k < 4; k++) {
          const prev = bob;
          let a: Vec3 = [0, -9.81, 0];
          if (grab) a = vec.add(a, vec.mul(vec.sub(grab, bob), 90));
          vel = vec.mul(vec.add(vel, vec.mul(a, h)), Math.max(0, 1 - (grab ? 9 : 0.35) * h));
          let next = vec.add(bob, vec.mul(vel, h));
          const off = vec.sub(next, pivot);
          next = vec.add(pivot, vec.mul(off, L / (vec.len(off) || 1)));
          vel = vec.mul(vec.sub(next, prev), 1 / h);
          bob = next;
        }
      }
      bulb.pos = bob;
      bulb.power = 4.5 * I;
    },
    lightBall(ball, near) {
      // What of the bulb reaches the ball: its power over the squared
      // distance, so it warms the near side and never turns it white.
      const d = vec.len(vec.sub(bob, [ball.x, ball.y, 0]));
      return { pos: bob, k: near * clamp((0.32 * I) / Math.max(1, (d * d) / 4.5), 0, 0.85) };
    },
    draw(g) {
      cam = g.cam;
      if (!live) return;
      const ctx = g.ctx;
      screens.forEach((q, i) => {
        const [a, , c] = q;
        g.box(a[0] - 0.04, c[1] - 0.04, SZ - 0.12, c[0] + 0.04, 5.4, SZ - 0.01, DARK);
        g.image(q, passes[i], PW, PH, -0.03);
        g.label(
          [a[0] + 0.03, c[1] - 0.08, SZ],
          labels.passes[i],
          0.075,
          i === 1 ? '#c6f432' : '#c4cad0',
          c[0] - a[0] - 0.06,
        );
      });
      const sp = g.P(pivot),
        sb = g.P(bob);
      if (sb[2] < 0.4) {
        halo = null;
        return;
      }
      // u: one glass radius on screen. The bulb hangs along its cord.
      const u = g.px(0.24, sb[2]);
      const lit = I / (1 + I);
      const b = bright();
      halo = { x: sb[0], y: sb[1], u, b };
      g.push(sb[2] - 0.01, () => {
        const ang = Math.atan2(sb[1] - sp[1], sb[0] - sp[0]);
        const along = (k: number): [number, number] => [
          sb[0] + Math.cos(ang) * k * u,
          sb[1] + Math.sin(ang) * k * u,
        ];
        // Cord, to the top of the socket.
        const top = along(-2.55);
        ctx.strokeStyle = '#15171a';
        ctx.lineWidth = Math.max(1.5, g.px(0.022, sb[2]));
        ctx.beginPath();
        ctx.moveTo(sp[0], sp[1]);
        ctx.lineTo(top[0], top[1]);
        ctx.stroke();

        ctx.save();
        ctx.translate(sb[0], sb[1]);
        ctx.rotate(ang);
        ctx.scale(u, u);
        ctx.lineJoin = 'round';
        // Local frame: +x runs from the cap to the tip of the glass.
        const pear = (c: CanvasRenderingContext2D) => {
          c.beginPath();
          c.moveTo(-1.15, -0.36);
          c.bezierCurveTo(-0.78, -0.38, -0.62, -1, 0, -1);
          c.arc(0, 0, 1, -Math.PI / 2, Math.PI / 2);
          c.bezierCurveTo(-0.62, 1, -0.78, 0.38, -1.15, 0.36);
          c.closePath();
        };
        // Socket: a black bakelite shell with a ring.
        const sock = ctx.createLinearGradient(0, -0.5, 0, 0.5);
        sock.addColorStop(0, '#2c3036');
        sock.addColorStop(0.35, '#181a1e');
        sock.addColorStop(1, '#0c0d0f');
        ctx.fillStyle = sock;
        ctx.beginPath();
        ctx.roundRect(-2.6, -0.46, 0.9, 0.92, 0.12);
        ctx.fill();
        ctx.fillStyle = '#2f3339';
        ctx.fillRect(-1.9, -0.5, 0.12, 1);
        // Screw cap: brushed metal with its thread.
        const cap = ctx.createLinearGradient(0, -0.38, 0, 0.38);
        cap.addColorStop(0, '#8d8a80');
        cap.addColorStop(0.3, '#d9d4c6');
        cap.addColorStop(0.6, '#9a958a');
        cap.addColorStop(1, '#4f4c46');
        ctx.fillStyle = cap;
        ctx.fillRect(-1.8, -0.38, 0.68, 0.76);
        ctx.strokeStyle = 'rgb(40 38 34 / 0.65)';
        ctx.lineWidth = 0.05;
        for (let k = 0; k < 4; k++) {
          const x = -1.72 + k * 0.16;
          ctx.beginPath();
          ctx.moveTo(x, -0.38);
          ctx.quadraticCurveTo(x + 0.07, 0, x, 0.38);
          ctx.stroke();
        }
        // Glass: clear, a little cool when off, warm from inside when lit.
        pear(ctx);
        const glass = ctx.createRadialGradient(-0.05, 0, 0.05, -0.05, 0, 1.1);
        glass.addColorStop(0, `rgb(255 236 190 / ${0.05 + 0.55 * lit * lit})`);
        glass.addColorStop(0.6, `rgb(255 214 150 / ${0.04 + 0.28 * lit * lit})`);
        glass.addColorStop(1, `rgb(200 214 222 / ${0.16 + 0.1 * lit})`);
        ctx.fillStyle = glass;
        ctx.fill();
        // Stem and lead wires inside.
        ctx.strokeStyle = `rgb(210 220 226 / ${0.35 + 0.2 * lit})`;
        ctx.lineWidth = 0.08;
        ctx.beginPath();
        ctx.moveTo(-1.1, 0);
        ctx.lineTo(-0.45, 0);
        ctx.stroke();
        ctx.strokeStyle = `rgb(150 150 146 / 0.8)`;
        ctx.lineWidth = 0.035;
        ctx.beginPath();
        ctx.moveTo(-0.5, -0.06);
        ctx.lineTo(-0.12, -0.42);
        ctx.moveTo(-0.5, 0.06);
        ctx.lineTo(-0.12, 0.42);
        ctx.stroke();
        // Filament: a coil between the leads, dull when low, white-hot high.
        const coil = new Path2D();
        for (let k = 0; k <= 64; k++) {
          const tt = k / 64;
          const y = -0.42 + tt * 0.84;
          const a = tt * Math.PI * 2 * 9;
          const x = -0.12 + Math.cos(a) * 0.05 + Math.sin(tt * Math.PI) * 0.12;
          const yy = y + Math.sin(a) * 0.025;
          if (k) coil.lineTo(x, yy);
          else coil.moveTo(x, yy);
        }
        ctx.lineWidth = 0.045;
        ctx.strokeStyle = css(mix3([96, 70, 52], mix3([255, 170, 80], [255, 250, 236], lit), lit));
        ctx.stroke(coil);
        // Rim and highlight: the glass's edge and one window reflection.
        pear(ctx);
        ctx.strokeStyle = 'rgb(225 232 236 / 0.4)';
        ctx.lineWidth = 0.05;
        ctx.stroke();
        ctx.strokeStyle = 'rgb(255 255 255 / 0.55)';
        ctx.lineWidth = 0.1;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(0, 0, 0.74, Math.PI * 1.12, Math.PI * 1.42);
        ctx.stroke();
        ctx.restore();

        // The bright pass: the filament and the glass it lights, only past
        // the threshold, and only this bulb.
        if (b > 0) {
          const gc = g.gctx;
          gc.save();
          gc.scale(0.25, 0.25);
          gc.translate(sb[0], sb[1]);
          gc.rotate(ang);
          gc.scale(u, u);
          pear(gc);
          const gg = gc.createRadialGradient(-0.1, 0, 0, -0.1, 0, 1);
          gg.addColorStop(0, `rgb(255 246 220 / ${Math.min(0.9, b * 0.7)})`);
          gg.addColorStop(1, `rgb(255 214 150 / ${Math.min(0.4, b * 0.2)})`);
          gc.fillStyle = gg;
          gc.fill();
          gc.restore();
        }
      });
    },
    beforeBloom(canvas, glow) {
      if (!live) return;
      // Pass 1: the frame before bloom. Pass 2: the bright pass. Then the
      // two blurs: squeezed one way and stretched back.
      pctx[0].drawImage(canvas, 0, 0, PW, PH);
      pctx[1].fillStyle = '#000';
      pctx[1].fillRect(0, 0, PW, PH);
      pctx[1].drawImage(glow, 0, 0, PW, PH);
      thin.width = 20;
      thin.height = PH;
      tctx.drawImage(passes[1], 0, 0, 20, PH);
      pctx[2].imageSmoothingQuality = 'high';
      pctx[2].drawImage(thin, 0, 0, PW, PH);
      thin.width = PW;
      thin.height = 11;
      tctx.drawImage(passes[2], 0, 0, PW, 11);
      pctx[3].drawImage(thin, 0, 0, PW, PH);
    },
    afterBloom(canvas) {
      if (!live) return;
      // The bulb's own bloom, wider and stronger as it is driven past the
      // threshold. Nothing else in the hall gains glow from the fader.
      if (halo && halo.b > 0) {
        const c = canvas.getContext('2d')!;
        const { x, y, u, b } = halo;
        c.save();
        c.globalCompositeOperation = 'lighter';
        const s = Math.min(1, b / 1.2);
        for (const [rad, a] of [
          [1.4 + 0.7 * b, 0.6],
          [2.4 + 2 * b, 0.26],
          [4 + 4 * b, 0.1],
        ]) {
          const r = u * rad;
          const hg = c.createRadialGradient(x, y, 0, x, y, r);
          hg.addColorStop(0, `rgb(255 240 205 / ${a * s})`);
          hg.addColorStop(0.3, `rgb(255 214 150 / ${a * s * 0.4})`);
          hg.addColorStop(1, 'rgb(255 200 130 / 0)');
          c.fillStyle = hg;
          c.fillRect(x - r, y - r, r * 2, r * 2);
        }
        c.restore();
      }
      pctx[4].drawImage(canvas, 0, 0, PW, PH);
    },
    reset() {
      grab = null;
    },
    destroy() {
      offs.forEach((f) => f());
    },
  };
}

// ═════════════════════════════ XPBD ══════════════════════════════════════
// The curtain across the belt, with both solvers behind one switch. PBD
// scales each correction by a stiffness, so more steps make the cloth
// stiffer; XPBD solves for a compliance with physical units, so the
// material stays the same.
export function xpbdStation(
  S: number,
  card: HTMLElement,
  comma: boolean,
  narrow: boolean,
): Station {
  const offs: Off[] = [];
  const CC = 20;
  const cloth = new Cloth(
    CC,
    16,
    2.0,
    1.75,
    [-1.0, 2.65, 0],
    Array.from({ length: CC }, (_, i) => i),
    undefined,
    3.2,
  );
  cloth.remap(([x, y, z]) => [S + z, y, x]);
  cloth.floor = BELT + 0.02;
  cloth.substeps = narrow ? 8 : 10;
  const N: Vec3[] = Array.from({ length: cloth.n }, () => [0, 0, 0]);
  // A test grid printed on the cloth, as simulators texture it to show
  // stretch: squares two cells a side, ink on lime. Each triangle takes the
  // square of its quad, so the print follows the particles.
  const INK: Rgb = [30, 33, 30];
  const inked = (() => {
    const t = cloth.tris;
    const out: boolean[] = [];
    for (let k = 0; k < t.length; k += 3) {
      const ids = [t[k], t[k + 1], t[k + 2]];
      const c = Math.min(...ids.map((i) => i % CC));
      const r = Math.min(...ids.map((i) => Math.floor(i / CC)));
      out.push(((c >> 1) + (r >> 1)) % 2 === 1);
    }
    return out;
  })();
  range(offs, card, 'iters', comma, (x) => {
    cloth.substeps = Math.round(x);
    cloth.wake();
  });
  const modes = [...card.querySelectorAll<HTMLButtonElement>('[data-mode]')];
  const setMode = (m: 'pbd' | 'xpbd') => {
    cloth.mode = m;
    cloth.wake();
    modes.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === m)));
  };
  modes.forEach((b) => listen(offs, b, 'click', () => setMode(b.dataset.mode as 'pbd' | 'xpbd')));
  setMode('xpbd');
  // Rolled through: the ball crosses to the far side and waits there.
  let launched = false;
  const launchBtn = card.querySelector('[data-launch]');
  if (launchBtn) listen(offs, launchBtn, 'click', () => (launched = !launched));
  let plane: Vec3 = [0, 0, 0];
  let cam: Camera | null = null;
  let ballX = S - 2.3;
  const ballHit = (x: number, y: number) => {
    if (!cam) return false;
    const b = cam.project([ballX, BELT + R, 0]);
    return Math.hypot(x - b[0], y - b[1]) < (R * cam.focal) / b[2] + 8;
  };
  const nearest = (x: number, y: number) => {
    if (!cam) return -1;
    let best = -1,
      bd = 46;
    for (let i = CC; i < cloth.n; i++) {
      const s = cam.project(cloth.at(i));
      const d = Math.hypot(x - s[0], y - s[1]);
      if (s[2] > 0.3 && d < bd) {
        bd = d;
        best = i;
      }
    }
    return best;
  };
  let tapBall = false;

  return {
    park: -2.3,
    pose: (narrow) =>
      narrow
        ? { pos: [-6.4, 3.8, 10.4], tgt: [0, 1.9, -0.3] }
        : { pos: [-4.8, 3.1, 7.2], tgt: [0.3, 1.8, -0.3] },
    ballTarget(x, reached) {
      if (!reached) launched = false;
      return launched ? Math.max(x, S + 2.3) : x;
    },
    hit(x, y) {
      return ballHit(x, y) || nearest(x, y) >= 0 ? 'grab' : false;
    },
    down(x, y) {
      tapBall = ballHit(x, y);
      if (tapBall) {
        launched = !launched;
        return;
      }
      const best = nearest(x, y);
      if (best < 0) return;
      cloth.grab = best;
      plane = cloth.at(best);
      cloth.grabTo = plane;
    },
    move(x, y) {
      if (tapBall || cloth.grab < 0 || !cam) return;
      const hit = onPlane(cam, x, y, plane);
      if (hit) cloth.grabTo = [hit[0], Math.max(BELT + 0.05, hit[1]), hit[2]];
    },
    up() {
      cloth.grab = -1;
      tapBall = false;
    },
    reset() {
      cloth.grab = -1;
    },
    update(dt, _t, ball) {
      ballX = ball.x;
      // The curtain only runs while the ball is near or someone holds it;
      // elsewhere it hangs at rest, so it never shimmers on its own.
      if (Math.abs(ball.x - S) < 5 || cloth.grab >= 0 || !cloth.asleep) {
        cloth.sphere = {
          center: [ball.x, ball.y, 0],
          from: [ball.lastX, ball.y, 0],
          radius: R + 0.04,
          friction: 0.25,
        };
        cloth.step(dt);
      }
    },
    draw(g, ball, camX) {
      cam = g.cam;
      if (S - camX < -26) return;
      const ctx = g.ctx;
      // One piece in the painter's queue, sorted inside: per-triangle sorting
      // against the rest of the scene made neighbouring triangles swap order
      // and side from frame to frame, which read as flicker.
      const t = cloth.tris;
      const V = Array.from({ length: cloth.n }, (_, i) => cloth.at(i));
      const Sx = V.map((p) => g.P(p));
      if (Sx.every((q) => q[2] > 0.3)) {
        for (const n of N) n.fill(0);
        for (let k = 0; k < t.length; k += 3) {
          const a = V[t[k]];
          const fn = vec.cross(vec.sub(V[t[k + 1]], a), vec.sub(V[t[k + 2]], a));
          for (let j = 0; j < 3; j++) N[t[k + j]] = vec.add(N[t[k + j]], fn);
        }
        // Light the side the camera is on, decided once for the whole cloth.
        const mid = V[Math.floor(cloth.n / 2)];
        const sum = N.reduce((acc, n) => vec.add(acc, n), [0, 0, 0] as Vec3);
        const flip = vec.dot(sum, vec.sub(g.cam.position, mid)) < 0 ? -1 : 1;
        // One pass of neighbour smoothing keeps grid-scale ripples out of
        // the shading.
        const rows = cloth.n / CC;
        const Ns = N.map((n, i) => {
          const c = i % CC,
            r = (i - c) / CC;
          let acc = vec.mul(n, 2);
          if (c > 0) acc = vec.add(acc, N[i - 1]);
          if (c < CC - 1) acc = vec.add(acc, N[i + 1]);
          if (r > 0) acc = vec.add(acc, N[i - CC]);
          if (r < rows - 1) acc = vec.add(acc, N[i + CC]);
          return vec.mul(vec.norm(acc), flip);
        });
        const C = V.map((v, i) => g.shadeRgb(Ns[i], v, LIME, 0.2));
        const D = V.map((v, i) => g.shadeRgb(Ns[i], v, INK, 0.2));
        const order: number[] = [];
        for (let k = 0; k < t.length; k += 3) order.push(k);
        const depth = (k: number) => Sx[t[k]][2] + Sx[t[k + 1]][2] + Sx[t[k + 2]][2];
        order.sort((a, b) => depth(b) - depth(a));
        // Gouraud by hand: a linear gradient across each triangle, from its
        // darkest vertex to its brightest along the screen-space brightness
        // gradient.
        const luma = (c: Rgb) => c[0] * 0.3 + c[1] * 0.6 + c[2] * 0.1;
        const lumL = C.map(luma);
        const lumD = D.map(luma);
        // Far down the line the cloth is a few pixels tall: flat fills will do.
        const farCloth = S - camX > 16;
        const fills = order.map((k) => {
          const [i0, i1, i2] = [t[k], t[k + 1], t[k + 2]];
          const ink = inked[k / 3];
          const col = ink ? D : C;
          const lum = ink ? lumD : lumL;
          const p0 = Sx[i0],
            e1x = Sx[i1][0] - p0[0],
            e1y = Sx[i1][1] - p0[1],
            e2x = Sx[i2][0] - p0[0],
            e2y = Sx[i2][1] - p0[1];
          const d1 = lum[i1] - lum[i0],
            d2 = lum[i2] - lum[i0];
          const det = e1x * e2y - e1y * e2x;
          const lo = [i0, i1, i2].reduce((a, b) => (lum[b] < lum[a] ? b : a));
          const hi = [i0, i1, i2].reduce((a, b) => (lum[b] > lum[a] ? b : a));
          if (farCloth || Math.abs(det) < 1e-6 || lum[hi] - lum[lo] < 1) return css(col[hi]);
          const gx = (d1 * e2y - d2 * e1y) / det,
            gy = (d2 * e1x - d1 * e2x) / det;
          const g2 = gx * gx + gy * gy;
          const at = (v: number) => [
            p0[0] + (gx * (v - lum[i0])) / g2,
            p0[1] + (gy * (v - lum[i0])) / g2,
          ];
          const [ax, ay] = at(lum[lo]);
          const [bx, by] = at(lum[hi]);
          const grad = ctx.createLinearGradient(ax, ay, bx, by);
          grad.addColorStop(0, css(col[lo]));
          grad.addColorStop(1, css(col[hi]));
          return grad;
        });
        const draw = (part: number[]) => () => {
          for (const i of part) {
            const k = order[i];
            g.path(ctx, [Sx[t[k]], Sx[t[k + 1]], Sx[t[k + 2]]]);
            ctx.fillStyle = fills[i];
            ctx.fill();
            ctx.strokeStyle = fills[i];
            ctx.lineWidth = 0.8;
            ctx.stroke();
          }
          for (const i of part) {
            const k = order[i];
            g.occlude([Sx[t[k]], Sx[t[k + 1]], Sx[t[k + 2]]]);
          }
        };
        const all = order.map((_, i) => i);
        // While the ball is in the cloth, the cloth wraps it: triangles
        // nearer the lens than the ball's centre lie on its near side and
        // paint over it, the rest under it.
        if (Math.abs(ball.x - S) < R + 1.6) {
          const bz = g.P([ball.x, ball.y, 0])[2];
          g.push(bz + 0.005, draw(all.filter((i) => depth(order[i]) / 3 >= bz)));
          g.push(bz - 0.005, draw(all.filter((i) => depth(order[i]) / 3 < bz)));
        } else g.push(g.P(mid)[2], draw(all));
        if (cloth.grab >= 0) {
          const s = g.P(cloth.at(cloth.grab));
          g.push(s[2] - 0.3, () => {
            ctx.strokeStyle = '#e9ebe6';
            ctx.lineWidth = 2;
            g.dot(ctx, s[0], s[1], 9);
            ctx.stroke();
          });
        }
      }
      g.box(S - 0.08, 2.65, -1.2, S + 0.08, 2.8, 1.2, DARK);
    },
    destroy() {
      offs.forEach((f) => f());
    },
  };
}

// ═════════════════════════════ IK ════════════════════════════════════════
// A four-link arm with a camera for a hand. Nobody touches the arm: you
// move the target, and FABRIK decides how every joint bends so the camera
// stands back from it and keeps it in frame. Its feed plays on a screen on
// the back wall.
export function ikStation(S: number): Station {
  const LENS = [1.25, 1.05, 0.9, 0.55];
  const REACH = LENS.reduce((a, b) => a + b, 0);
  // How far the camera stands back from what it films.
  const STANDOFF = 1.7;
  const base: Vec3 = [S + 0.3, 5.4, 0.35];
  const arm: Vec3[] = [base];
  for (const l of LENS) arm.push([base[0], arm[arm.length - 1][1] - l, base[2]]);
  let prev: Vec3[] = arm.map((p) => [...p] as Vec3);
  const glow = [0, 0, 0, 0, 0];
  let aim: Vec3 = [S - 3, BELT + R, 0];
  // Until someone moves it, the target rides on the ball.
  let moved = false;
  // The hand eases into each new pose and settles, slightly underdamped, so
  // the arm reads as answering a decision rather than following the cursor.
  const hand = [0, 1, 2].map((i) => new Spring(14, 6, arm[4][i]));
  const look = aim.map((x) => new Spring(30, 10, x));
  let held = false;
  let plane: Vec3 = aim;
  let cam: Camera | null = null;
  let live = false;
  let close = 0;
  // The feed: a second camera into a small canvas, double-buffered so the
  // screen can show itself.
  const FW = 320,
    FH = 180;
  const feedA = document.createElement('canvas');
  const feedB = document.createElement('canvas');
  for (const c of [feedA, feedB]) {
    c.width = FW;
    c.height = FH;
  }
  let front = feedA,
    back = feedB;
  const feedGlow = document.createElement('canvas');
  feedGlow.width = FW / 4;
  feedGlow.height = FH / 4;
  const feedG = feedGlow.getContext('2d')!;
  const feedCam = new Camera([S, 3, 1], [S, 1, 0], 52);
  feedCam.resize(FW, FH, FW / 2, FH / 2);
  const MON = { x0: S - 5.9, x1: S - 2.6, y0: 2.4, y1: 4.25, z: -5.9 };
  const monitor = (g: Gfx, img: HTMLCanvasElement) => {
    g.box(MON.x0 - 0.1, MON.y0 - 0.1, -6, MON.x1 + 0.1, MON.y1 + 0.1, MON.z - 0.02, DARK);
    g.image(
      [
        [MON.x0, MON.y1, MON.z],
        [MON.x1, MON.y1, MON.z],
        [MON.x1, MON.y0, MON.z],
        [MON.x0, MON.y0, MON.z],
      ],
      img,
      FW,
      FH,
    );
  };
  const fabrik = (t: Vec3) => {
    const d = vec.sub(t, base);
    const far = vec.len(d);
    if (far >= REACH) t = vec.add(base, vec.mul(d, (REACH - 1e-3) / far));
    for (let it = 0; it < 12; it++) {
      arm[4] = [...t];
      for (let i = 3; i >= 0; i--) {
        const e = vec.sub(arm[i], arm[i + 1]);
        arm[i] = vec.add(arm[i + 1], vec.mul(e, LENS[i] / (vec.len(e) || 1)));
      }
      arm[0] = [...base];
      for (let i = 1; i < 5; i++) {
        const e = vec.sub(arm[i], arm[i - 1]);
        arm[i] = vec.add(arm[i - 1], vec.mul(e, LENS[i - 1] / (vec.len(e) || 1)));
      }
    }
  };
  /** Where the hand should be: back from the target, towards the base. */
  const goalFor = (t: Vec3): Vec3 => {
    const b = vec.sub(base, t);
    return vec.add(t, vec.mul(b, STANDOFF / (vec.len(b) || 1)));
  };
  let goal = goalFor(aim);
  let still = false;

  return {
    park: -0.7,
    pose: (narrow) =>
      narrow
        ? { pos: [-1.3, 3.9, 14.2], tgt: [-1.3, 3.3, -1.5] }
        : { pos: [-0.9, 3.6, 10.6], tgt: [-0.8, 3.3, -1.5] },
    hit(x, y) {
      if (!cam) return false;
      const a = cam.project(aim);
      return Math.hypot(x - a[0], y - a[1]) < (0.55 * cam.focal) / a[2] + 22 ? 'grab' : false;
    },
    down() {
      held = true;
      moved = true;
      plane = aim;
    },
    move(x, y) {
      if (!cam) return;
      const hit = onPlane(cam, x, y, plane);
      if (hit)
        aim = [
          clamp(hit[0], S - 3.8, S + 3.8),
          clamp(hit[1], BELT + 0.2, 5.0),
          clamp(hit[2], -1.4, 2.0),
        ];
    },
    up() {
      held = false;
    },
    reset() {
      moved = false;
      held = false;
    },
    update(dt, _t, ball, _near, camX) {
      live = Math.abs(camX - S) < 24;
      close = smooth(1 - (Math.abs(ball.x - S) - 3) / 2);
      if (!live) return;
      if (!moved) aim = [clamp(ball.x, S - 3.8, S + 3.8), ball.y, 0];
      goal = goalFor(aim);
      hand.forEach((s, i) => {
        s.target = goal[i];
        if (still) s.snap(goal[i]);
        else s.step(dt);
      });
      look.forEach((s, i) => {
        s.target = aim[i];
        if (still) s.snap(aim[i]);
        else s.step(dt);
      });
      fabrik([hand[0].x, hand[1].x, hand[2].x]);
      // Joints light up while the solver is moving them.
      for (let i = 1; i < 5; i++) {
        const sp = dt > 0 ? vec.len(vec.sub(arm[i], prev[i])) / dt : 0;
        glow[i] = lerp(glow[i], clamp(sp / 1.2), 0.25);
      }
      prev = arm.map((p) => [...p] as Vec3);
    },
    draw(g, ball, camX, t) {
      cam = g.cam;
      still = g.still;
      if (!live) return;
      const head = arm[4];
      const seen: Vec3 = [look[0].x, look[1].x, look[2].x];
      const f = vec.norm(vec.sub(seen, head));
      const r = vec.norm(vec.cross(f, [0, 1, 0]));
      const u = vec.cross(r, f);
      const unreachable = vec.len(vec.sub(goal, base)) > REACH - 0.02;

      // The feed first, so the screen shows this frame (and the last one
      // inside it).
      if (Math.abs(camX - S) < 16) {
        feedCam.position = vec.add(head, vec.mul(f, 0.26));
        feedCam.target = seen;
        feedCam.update();
        const fx = back.getContext('2d')!;
        g.view({ cam: feedCam, ctx: fx, gctx: feedG, dpr: 1, W: FW, H: FH }, S - 14, S + 14, () =>
          monitor(g, front),
        );
        fx.setTransform(1, 0, 0, 1, 0, 0);
        fx.strokeStyle = 'rgb(198 244 50 / 0.7)';
        fx.lineWidth = 1;
        fx.beginPath();
        fx.moveTo(FW / 2 - 9, FH / 2);
        fx.lineTo(FW / 2 + 9, FH / 2);
        fx.moveTo(FW / 2, FH / 2 - 9);
        fx.lineTo(FW / 2, FH / 2 + 9);
        fx.stroke();
        fx.fillStyle = 'rgb(0 0 0 / 0.18)';
        for (let y = 0; y < FH; y += 3) fx.fillRect(0, y, FW, 1);
        fx.font = '600 11px "Martian Mono", monospace';
        fx.fillStyle = '#e9ebe6';
        fx.fillText('CAM 1', 12, 20);
        if (Math.floor(t * 1.6) % 2 === 0 || g.still) {
          fx.fillStyle = '#ff4d3d';
          g.dot(fx, FW - 16, 16, 4);
          fx.fill();
        }
        [front, back] = [back, front];
      }

      monitor(g, front);
      const ctx = g.ctx;
      g.box(base[0] - 0.4, 5.4, base[2] - 0.4, base[0] + 0.4, 5.7, base[2] + 0.4, DARK);
      // Links and joints.
      for (let i = 0; i < 4; i++) {
        const a = g.P(arm[i]),
          b = g.P(arm[i + 1]);
        const col = css(g.shadeRgb(vec.norm([0.2, 0.6, 0.8]), arm[i], [150, 156, 164], 0.25));
        g.push((a[2] + b[2]) / 2, () => {
          for (const [c, k] of [
            [ctx, 1],
            [g.gctx, 0.25],
          ] as const) {
            c.save();
            c.scale(k, k);
            c.strokeStyle = k === 1 ? col : '#000';
            c.lineCap = 'round';
            c.lineWidth = Math.max(3, g.px(0.13, (a[2] + b[2]) / 2));
            c.beginPath();
            c.moveTo(a[0], a[1]);
            c.lineTo(b[0], b[1]);
            c.stroke();
            c.restore();
          }
        });
      }
      for (let i = 0; i < 4; i++) {
        const s = g.P(arm[i]);
        const k = glow[i];
        g.push(s[2] - 0.05, () => {
          const rr = Math.max(3, g.px(0.11, s[2])) * (1 + 0.35 * k);
          g.dot(ctx, s[0], s[1], rr, css(mix3([150, 180, 40], [236, 255, 170], k)));
          if (k > 0.05) {
            const gc = g.gctx;
            gc.save();
            gc.scale(0.25, 0.25);
            g.dot(gc, s[0], s[1], rr * 1.6, `rgb(198 244 50 / ${0.8 * k})`);
            gc.restore();
          }
        });
      }
      // The camera head: a box along the line of sight, lens at the front.
      g.obox(
        vec.add(head, vec.mul(f, 0.08)),
        vec.mul(f, 0.24),
        vec.mul(u, 0.12),
        vec.mul(r, 0.14),
        [44, 48, 54],
        {
          cull: true,
          amb: 0.3,
        },
      );
      const lens = g.P(vec.add(head, vec.mul(f, 0.33)));
      const toCam = vec.dot(f, vec.norm(vec.sub(g.cam.position, head)));
      if (toCam > -0.2)
        g.push(lens[2] - 0.02, () => {
          const lr = g.px(0.09, lens[2]);
          ctx.fillStyle = '#0b0c0e';
          ctx.strokeStyle = '#c6f432';
          ctx.lineWidth = Math.max(1, lr * 0.25);
          ctx.beginPath();
          ctx.ellipse(lens[0], lens[1], lr, lr * (0.4 + 0.6 * Math.abs(toCam)), 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        });
      // Out of reach: the arm stretches as far as it can, and a dashed line
      // runs on to the target, with a mark where the hand should have stood.
      if (unreachable && (moved || close > 0.5)) {
        const a = g.P(head),
          b = g.P(goal),
          c = g.P(aim);
        g.push(Math.min(a[2], c[2]) - 1.4, () => {
          ctx.strokeStyle = 'rgb(198 244 50 / 0.9)';
          ctx.setLineDash([7, 6]);
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(a[0], a[1]);
          ctx.lineTo(c[0], c[1]);
          ctx.stroke();
          ctx.setLineDash([]);
          g.dot(ctx, b[0], b[1], 7);
          ctx.stroke();
        });
      }
      // The target: a sight over everything near it, with its shadow on the
      // floor below so its depth reads. It pulses until someone takes it.
      const tp = g.P(aim);
      const shown = moved ? 1 : close;
      if (tp[2] < 0.5 || shown < 0.02) return;
      const floorY = Math.abs(aim[2]) < 0.9 && aim[1] > BELT ? BELT + 0.01 : 0.01;
      const fp = g.P([aim[0], floorY, aim[2]]);
      const pulse = held || moved || g.still ? 0 : 0.5 + 0.5 * Math.sin(t * 3.2);
      const rr = g.px(0.5, tp[2]);
      // The shadow and its drop line lie on the floor: they sort there, just
      // behind anything standing on that spot (the ball), not over it.
      if (moved)
        // Under the ball it must also sort behind the ball itself.
        g.push(
          Math.abs(aim[0] - ball.x) < R * 2 && floorY > 0.5
            ? Math.max(fp[2], g.P([ball.x, ball.y, 0])[2]) + 0.02
            : fp[2] + 0.02,
          () => {
            ctx.save();
            ctx.globalAlpha = shown;
            ctx.strokeStyle = 'rgb(198 244 50 / 0.35)';
            ctx.setLineDash([2, 4]);
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(tp[0], tp[1]);
            ctx.lineTo(fp[0], fp[1]);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.fillStyle = 'rgb(198 244 50 / 0.25)';
            ctx.beginPath();
            ctx.ellipse(fp[0], fp[1], rr * 0.8, rr * 0.25, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          },
        );
      g.push(tp[2] - 1.5, () => {
        ctx.save();
        ctx.globalAlpha = shown;
        ctx.strokeStyle = '#c6f432';
        ctx.lineWidth = 2;
        g.dot(ctx, tp[0], tp[1], rr);
        ctx.stroke();
        ctx.beginPath();
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ]) {
          ctx.moveTo(tp[0] + dx * rr * 0.55, tp[1] + dy * rr * 0.55);
          ctx.lineTo(tp[0] + dx * rr * 1.3, tp[1] + dy * rr * 1.3);
        }
        ctx.stroke();
        if (pulse > 0) {
          ctx.strokeStyle = `rgb(198 244 50 / ${0.5 * (1 - pulse)})`;
          g.dot(ctx, tp[0], tp[1], rr * (1.3 + pulse * 0.8));
          ctx.stroke();
        }
        ctx.restore();
      });
    },
  };
}

// ═════════════════════════════ Terrain ═══════════════════════════════════
// The terrain as a model on a turntable: spin it, erode it, flood it, or
// draw a new seed. The screen behind shows the height map it is built from.
// It rises out of the drum as the ball comes up the line.
export function terrainStation(
  S: number,
  card: HTMLElement,
  labels: StationLabels,
  comma: boolean,
  narrow: boolean,
): Station {
  const offs: Off[] = [];
  const TN = narrow ? 16 : 32;
  const C: Vec3 = [S + 0.4, 0, -3.2];
  const SZ = 3.0,
    HS = 1.5,
    TOP = 0.9,
    RD = 2.25;
  const I = (i: number, j: number) => j * (TN + 1) + i;
  let seed = 7;
  let erosion = 12,
    water = 0.22;
  const gen = (sd: number) => {
    const h = new Float32Array((TN + 1) * (TN + 1));
    let s = sd * 7919 + 13;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1;
    h[I(0, 0)] = 0.2 + rnd() * 0.2;
    h[I(TN, 0)] = 0.3 + rnd() * 0.2;
    h[I(0, TN)] = 0.3 + rnd() * 0.2;
    h[I(TN, TN)] = 0.2 + rnd() * 0.2;
    let size = TN,
      amp = 0.6;
    while (size > 1) {
      const half = size / 2;
      for (let j = 0; j < TN; j += size)
        for (let i = 0; i < TN; i += size)
          h[I(i + half, j + half)] =
            (h[I(i, j)] + h[I(i + size, j)] + h[I(i, j + size)] + h[I(i + size, j + size)]) / 4 +
            rnd() * amp;
      for (let j = 0; j <= TN; j += half)
        for (let i = (j / half) % 2 === 0 ? half : 0; i <= TN; i += size) {
          let sum = 0,
            n = 0;
          for (const [di, dj] of [
            [-half, 0],
            [half, 0],
            [0, -half],
            [0, half],
          ]) {
            const a = i + di,
              b = j + dj;
            if (a >= 0 && a <= TN && b >= 0 && b <= TN) {
              sum += h[I(a, b)];
              n++;
            }
          }
          h[I(i, j)] = sum / n + rnd() * amp * 0.8;
        }
      size = half;
      amp *= 0.52;
    }
    return h;
  };
  // Thermal erosion: material above the talus slides to lower neighbours.
  const erode = (src: Float32Array, steps: number) => {
    const h = Float32Array.from(src);
    const c = 0.3,
      T = 0.012;
    for (let s = 0; s < steps; s++)
      for (let j = 1; j < TN; j++)
        for (let i = 1; i < TN; i++)
          for (const [a, b] of [
            [i + 1, j],
            [i, j + 1],
            [i - 1, j],
            [i, j - 1],
          ]) {
            const d = h[I(i, j)] - h[I(a, b)];
            if (d > T) {
              const m = (c * (d - T)) / 2;
              h[I(i, j)] -= m;
              h[I(a, b)] += m;
            }
          }
    let lo = Infinity,
      hi = -Infinity;
    for (const x of h) {
      lo = Math.min(lo, x);
      hi = Math.max(hi, x);
    }
    for (let i = 0; i < h.length; i++) h[i] = (h[i] - lo) / (hi - lo || 1);
    return h;
  };
  let raw = gen(seed);
  let goal = erode(raw, erosion);
  const shown = new Float32Array(goal.length);
  const rebuild = () => (goal = erode(raw, erosion));
  range(offs, card, 'erosion', comma, (x) => {
    erosion = Math.round(x);
    rebuild();
  });
  range(offs, card, 'water', comma, (x) => (water = x));
  const seedBtn = card.querySelector('[data-seed]');
  if (seedBtn)
    listen(offs, seedBtn, 'click', () => {
      seed++;
      raw = gen(seed);
      rebuild();
      shown.fill(0);
    });
  const map = document.createElement('canvas');
  map.width = TN + 1;
  map.height = TN + 1;
  const mctx = map.getContext('2d')!;
  const img = mctx.createImageData(TN + 1, TN + 1);
  // Turntable with inertia.
  let th = 0.5,
    om = 0,
    grabX = 0,
    grabTh = 0,
    held = false,
    lastX = 0,
    lastT = 0,
    rising = false,
    still = false;
  let cam: Camera | null = null;

  return {
    park: -3.2,
    pose: (narrow) =>
      narrow
        ? { pos: [-1.0, 6.0, 12.4], tgt: [-0.9, 1.5, -2.9] }
        : { pos: [-0.8, 4.6, 8.0], tgt: [-0.6, 2.1, -2.9] },
    hit(x, y) {
      if (!cam) return false;
      const c = cam.project([C[0], TOP + 0.6, C[2]]);
      return Math.hypot(x - c[0], y - c[1]) < (2.6 * cam.focal) / c[2] ? 'sweep' : false;
    },
    down(x) {
      held = true;
      grabX = lastX = x;
      grabTh = th;
      lastT = performance.now();
      om = 0;
    },
    move(x) {
      const now = performance.now();
      th = grabTh + (x - grabX) * 0.012;
      const dtm = Math.max(1, now - lastT) / 1000;
      om = lerp(om, ((x - lastX) * 0.012) / dtm, 0.5);
      lastX = x;
      lastT = now;
    },
    up() {
      held = false;
    },
    update(dt, _t, ball, _near, camX) {
      if (S - camX < -30 || S - camX > 46) return;
      // The relief rises once the ball is on its way, and sinks back if it
      // is sent back up the line.
      rising = ball.x > S - 9;
      if (!held) {
        om *= Math.exp(-1.6 * dt);
        th += om * dt;
        if (!still) th += 0.08 * dt;
      }
      const to = rising ? goal : null;
      const k = still ? 1 : 1 - Math.exp(-(rising ? 4 : 6) * dt);
      for (let i = 0; i < shown.length; i++) shown[i] += ((to ? to[i] : 0) - shown[i]) * k;
    },
    draw(g, _ball, camX) {
      cam = g.cam;
      still = g.still;
      if (S - camX < -30) return;
      const cs = Math.cos(th),
        sn = Math.sin(th);
      const rot = (lx: number, ly: number, lz: number): Vec3 => [
        C[0] + lx * cs - lz * sn,
        ly,
        C[2] + lx * sn + lz * cs,
      ];
      // Under the water line the surface is the water itself, so each cell
      // sorts on its own instead of one big plane cutting the relief.
      const grown = smooth(shown.reduce((a, b) => Math.max(a, b), 0));
      const wl = water * grown;
      const lvl = (i: number, j: number) => Math.max(shown[I(i, j)], wl);
      const P = (i: number, j: number): Vec3 =>
        rot((i / TN - 0.5) * SZ, TOP + lvl(i, j) * HS, (j / TN - 0.5) * SZ);
      // Pedestal: a 16-sided drum with a lime ring.
      for (let s = 0; s < 16; s++) {
        const a0 = (s / 16) * Math.PI * 2 + th,
          a1 = ((s + 1) / 16) * Math.PI * 2 + th;
        const p = (a: number, y: number): Vec3 => [
          C[0] + Math.cos(a) * RD,
          y,
          C[2] + Math.sin(a) * RD,
        ];
        g.face(
          [p(a0, 0), p(a1, 0), p(a1, TOP - 0.06), p(a0, TOP - 0.06)],
          s % 2 ? [30, 33, 37] : [36, 39, 44],
          {
            amb: 0.2,
          },
        );
        g.face([p(a0, TOP - 0.06), p(a1, TOP - 0.06), p(a1, TOP - 0.01), p(a0, TOP - 0.01)], LIME, {
          amb: 0.4,
        });
        g.face([p(a1, TOP - 0.01), p(a0, TOP - 0.01), [C[0], TOP - 0.01, C[2]]], [22, 24, 27], {
          amb: 0.2,
          bias: 0.4,
        });
      }
      // Relief, coloured by height and slope.
      for (let j = 0; j < TN; j++)
        for (let i = 0; i < TN; i++) {
          const a = shown[I(i, j)],
            b = shown[I(i + 1, j)],
            c = shown[I(i, j + 1)],
            d = shown[I(i + 1, j + 1)];
          const avg = (a + b + c + d) / 4;
          const slope = (Math.abs(b - a) + Math.abs(c - a)) * TN * 0.12;
          let col: Rgb;
          const wet = wl > 0.01 && Math.max(a, b, c, d) <= wl + 0.004;
          if (wet) col = mix3([52, 104, 128], [34, 70, 96], clamp((wl - avg) * 6));
          else if (avg < wl + 0.03) col = [156, 142, 112];
          else if (avg > 0.78 && slope < 0.5) col = [236, 240, 244];
          else if (slope > 0.55 || avg > 0.6)
            col = mix3([122, 114, 104], [146, 138, 126], clamp(avg));
          else col = mix3([78, 100, 64], [104, 118, 80], clamp((avg - wl) * 2));
          g.face([P(i, j + 1), P(i + 1, j + 1), P(i + 1, j), P(i, j)], col, {
            cull: false,
            amb: wet ? 0.4 : 0.22,
          });
        }
      // Cut sides: the block reads as a slice of ground.
      const side = (pts: (s: number) => [number, number]) => {
        for (let s = 0; s < TN; s++) {
          const [i0, j0] = pts(s),
            [i1, j1] = pts(s + 1);
          const a = P(i0, j0),
            b = P(i1, j1);
          g.face([[a[0], TOP, a[2]], [b[0], TOP, b[2]], b, a], [86, 72, 58], {
            cull: false,
            amb: 0.2,
          });
        }
      };
      side((s) => [s, 0]);
      side((s) => [TN, s]);
      side((s) => [TN - s, TN]);
      side((s) => [0, TN - s]);
      // The height map on the wall: the plan the model rises to.
      if (S - camX < 22) {
        for (let i = 0; i < goal.length; i++) {
          const v = clamp(goal[i]) * 255;
          img.data[i * 4] = v;
          img.data[i * 4 + 1] = v;
          img.data[i * 4 + 2] = v;
          img.data[i * 4 + 3] = 255;
        }
        mctx.putImageData(img, 0, 0);
        const mx0 = S - 5.6,
          mx1 = S - 3.0,
          my1 = 4.85,
          my0 = my1 - 2.4;
        g.box(mx0 - 0.08, my0 - 0.08, -6, mx1 + 0.08, my1 + 0.08, -5.93, DARK);
        g.image(
          [
            [mx0, my1, -5.9],
            [mx1, my1, -5.9],
            [mx1, my0, -5.9],
            [mx0, my0, -5.9],
          ],
          map,
          TN + 1,
          TN + 1,
          -0.02,
          false,
        );
        g.label([mx0, my0 - 0.14, -5.92], labels.heightMap, 0.13, '#c4cad0');
      }
    },
    reset() {
      held = false;
    },
    destroy() {
      offs.forEach((f) => f());
    },
  };
}
