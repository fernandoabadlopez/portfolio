// GPU hall: a control room. Seven monitors switch on one by one as the
// lights come up, the camera dollies to each on a spring, and a console
// under the live monitor presses the keys the capture is pressing.

import {
  Follower,
  buildConsole,
  clamp,
  lerp,
  phase,
  prefersReduced,
  progress,
  scrollToProgress,
  fillRail,
  setRail,
  smooth,
  syncConsole,
  type KeyEntry,
} from './common';
import { initViewer } from './viewer';

const MW = 348; // monitor width in world px (bezel included)
const GLASS = 320 * 0.75; // screen height
const MH = 28 + GLASS + 34; // bezel + screen + plate
const GAP = 40;
const SEG0 = 0.14; // scroll share of the opening wide shot

export function initGpuHall(root: HTMLElement): () => void {
  const reduced = prefersReduced();
  // The stage becomes a 100svh sticky frame first, so it measures right.
  root.classList.add('is-ready');
  const stage = root.querySelector<HTMLElement>('.hall-stage')!;
  const view = root.querySelector<HTMLElement>('.hall-view')!;
  const world = root.querySelector<HTMLElement>('[data-world]')!;
  const hero = root.querySelector<HTMLElement>('[data-hero]')!;
  const consoleEl = root.querySelector<HTMLElement>('[data-console]')!;
  const keysEl = root.querySelector<HTMLElement>('[data-keys]')!;
  const canvas = root.querySelector<HTMLCanvasElement>('.hall-room')!;
  const ctx = canvas.getContext('2d')!;
  const cards = [...root.querySelectorAll<HTMLElement>('[data-card]')];
  const stops = [...root.querySelectorAll<HTMLButtonElement>('[data-stop]')];
  const keyData = JSON.parse(
    document.querySelector('[data-hall-keys]')?.textContent ?? '{}',
  ) as Record<string, KeyEntry[]>;
  const slugs = Object.keys(keyData);
  const stopViewer = initViewer(root, keyData);

  const mons = [...root.querySelectorAll<HTMLElement>('[data-mon]')].map((el) => ({
    el,
    glass: el.querySelector<HTMLElement>('.hall-mon-glass')!,
    tube: el.querySelector<HTMLElement>('.hall-mon-tube')!,
    dim: el.querySelector<HTMLElement>('.hall-mon-dim')!,
    video: el.querySelector<HTMLVideoElement>('video'),
  }));
  const N = mons.length;
  const segW = (1 - SEG0) / N;

  // The bank: four above, three below, on a gentle curve.
  const slots = mons.map((_, i) => {
    const row = i < 4 ? 0 : 1;
    const col = row ? i - 4 : i;
    return { x: (row ? (MW + GAP) / 2 : 0) + col * (MW + GAP), y: row * (MH + 70) };
  });
  const WW = 4 * MW + 3 * GAP;
  const WH = 2 * MH + 70;
  world.style.width = `${WW}px`;
  world.style.height = `${WH}px`;
  mons.forEach((m, i) => {
    const s = slots[i];
    const turn = ((s.x + MW / 2) / WW - 0.5) * -16;
    m.el.style.left = `${s.x}px`;
    m.el.style.top = `${s.y}px`;
    m.el.style.transform = `rotateY(${turn}deg) translateZ(${Math.abs(turn) * 4}px)`;
  });

  const goTo = (i: number) => scrollToProgress(root, SEG0 + (i + 0.5) * segW, reduced);
  const offs: (() => void)[] = [];
  const on = <K extends keyof HTMLElementEventMap>(
    el: HTMLElement,
    type: K,
    fn: (e: HTMLElementEventMap[K]) => void,
  ) => {
    el.addEventListener(type, fn);
    offs.push(() => el.removeEventListener(type, fn));
  };
  stops.forEach((b, i) => on(b, 'click', () => goTo(i)));
  mons.forEach((m, i) => on(m.el, 'click', () => goTo(i)));

  const cam = {
    x: new Follower(WW / 2, 26, 0.86, 2600),
    y: new Follower(WH / 2, 26, 0.86, 2600),
    s: new Follower(0.3, 26, 0.86, 3),
  };
  let W = 0;
  let H = 0;
  let narrow = false;
  let dpr = 1;
  let navH = 56;
  /** Top of card k in stage pixels, ignoring its entrance slide. */
  const cardTop = (k: number) => {
    const c = cards[k];
    const top = c.getBoundingClientRect().top - stage.getBoundingClientRect().top;
    return c.classList.contains('is-on') ? top : top - 14;
  };
  const resize = () => {
    navH = document.querySelector('.site-head')?.getBoundingClientRect().height ?? 56;
    W = stage.clientWidth;
    H = stage.clientHeight;
    narrow = W < 760;
    dpr = Math.min(devicePixelRatio || 1, narrow ? 1.5 : 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
  };
  resize();
  addEventListener('resize', resize);

  let active = -2;
  let keys: ReturnType<typeof buildConsole> | null = null;
  let raf = 0;
  let last = performance.now();

  const frame = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const p = progress(root);
    const lights = reduced ? 1 : phase(p, 0, 0.08);
    const k = p < SEG0 ? -1 : Math.min(N - 1, Math.floor((p - SEG0) / segW));
    fillRail(stops, k, (p - SEG0 - k * segW) / segW);

    if (k < 0) {
      cam.s.target = Math.min((W * (narrow ? 0.96 : 0.8)) / WW, (H * (narrow ? 0.4 : 0.62)) / WH);
      cam.x.target = WW / 2;
      cam.y.target = WH / 2;
    } else if (narrow) {
      // Phones stack monitor, label and console above the card, so the
      // monitor shrinks to whatever room the card leaves.
      const room = cardTop(k) - (navH + 16) - consoleEl.offsetHeight - 22;
      cam.s.target = Math.max(0.4, Math.min((W * 0.94) / MW, room / MH));
      cam.x.target = slots[k].x + MW / 2;
      cam.y.target = slots[k].y + (MH - 34) / 2;
    } else {
      cam.s.target = (H * 0.54) / (MH - 34);
      cam.x.target = slots[k].x + MW / 2;
      cam.y.target = slots[k].y + (MH - 34) / 2;
    }
    const sx = k < 0 || narrow ? W / 2 : W * 0.39;
    const cs = cam.s.step(dt, reduced);
    const sy =
      k < 0 ? H * (narrow ? 0.62 : 0.6) : narrow ? navH + 16 + ((MH - 34) / 2) * cs : H * 0.42;
    const cx = cam.x.step(dt, reduced);
    const cy = cam.y.step(dt, reduced);
    world.style.transform = `translate3d(${sx - cx * cs}px, ${sy - cy * cs}px, 0) scale(${cs})`;
    view.style.perspectiveOrigin = `${sx}px ${sy}px`;

    // Power: each tube switches on in turn as the lights come up.
    mons.forEach((m, i) => {
      const pw = reduced ? 1 : phase(p, 0.03 + i * 0.008, 0.045 + i * 0.008);
      const y = pw < 0.5 ? lerp(0.008, 0.04, pw * 2) : lerp(0.04, 1, smooth((pw - 0.5) * 2));
      const x = pw < 0.5 ? smooth(pw * 2) : 1;
      m.tube.style.transform = `scale(${x}, ${y})`;
      m.tube.style.filter = pw < 1 ? `brightness(${1 + (1 - pw) * 3})` : '';
      m.dim.style.opacity = String(k < 0 ? 0.25 * (1 - pw) : i === k ? 0 : 0.62);
    });

    if (k !== active) {
      if (active >= 0) mons[active].video?.pause();
      active = k;
      setRail(stops, k);
      mons.forEach((m, i) => m.el.classList.toggle('is-live', i === k));
      cards.forEach((c, i) => c.classList.toggle('is-on', i === k));
      consoleEl.classList.toggle('is-on', k >= 0);
      keys = null;
      if (k >= 0) {
        keys = buildConsole(keysEl, keyData[slugs[k]] ?? []);
        const v = mons[k].video;
        if (v) {
          if (v.error) v.load();
          if (reduced) v.controls = true;
          else v.play().catch(() => (v.controls = true));
        }
      }
    }
    hero.classList.toggle('is-gone', k >= 0 || p > 0.1);

    // The console sits under the live monitor.
    if (k >= 0) {
      const r = mons[k].el.getBoundingClientRect();
      const s = stage.getBoundingClientRect();
      const cw = consoleEl.offsetWidth;
      consoleEl.style.left = `${clamp(r.left - s.left + r.width / 2 - cw / 2, 12, W - cw - 12)}px`;
      consoleEl.style.top = `${Math.min(r.bottom - s.top + 10, H - consoleEl.offsetHeight - (narrow ? 12 : 70))}px`;
      if (keys) syncConsole(keys, mons[k].video?.currentTime ?? 0, reduced);
    }

    drawRoom(lights, cx / WW, k >= 0 ? mons[k].glass.getBoundingClientRect() : null);
    raf = requestAnimationFrame(frame);
  };

  // The room behind the bank: ceiling lamps with a start-up flicker, their
  // cones, and a floor that catches the lime of the live tube.
  function drawRoom(lights: number, camU: number, live: DOMRect | null) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const wall = ctx.createLinearGradient(0, 0, 0, H);
    wall.addColorStop(0, `rgb(${20 + 10 * lights} ${22 + 11 * lights} ${25 + 12 * lights})`);
    wall.addColorStop(0.7, `rgb(${12 + 8 * lights} ${13 + 9 * lights} ${15 + 10 * lights})`);
    wall.addColorStop(1, '#060708');
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, W, H);
    const off = -(camU - 0.5) * 120;
    ctx.strokeStyle = `rgb(255 255 255 / ${0.025 + 0.03 * lights})`;
    ctx.lineWidth = 1;
    for (let x = (((off % 160) + 160) % 160) - 160; x < W + 160; x += 160) {
      ctx.beginPath();
      ctx.moveTo(x, 56);
      ctx.lineTo(x, H * 0.78);
      ctx.stroke();
    }
    const fy = H * 0.8;
    const floor = ctx.createLinearGradient(0, fy, 0, H);
    floor.addColorStop(0, `rgb(${18 + 14 * lights} ${20 + 15 * lights} ${22 + 16 * lights})`);
    floor.addColorStop(1, '#050506');
    ctx.fillStyle = floor;
    ctx.fillRect(0, fy, W, H - fy);
    ctx.fillStyle = `rgb(198 244 50 / ${0.08 * lights})`;
    for (let x = ((((off * 1.6) % 48) + 48) % 48) - 48; x < W; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, fy);
      ctx.lineTo(x + 24, fy);
      ctx.lineTo(x + 18, fy + 6);
      ctx.lineTo(x - 6, fy + 6);
      ctx.fill();
    }
    const n = narrow ? 3 : 5;
    for (let i = 0; i < n; i++) {
      const lx = W * ((i + 0.5) / n) + off * 0.6;
      const t = phase(lights, i * 0.12, i * 0.12 + 0.4);
      const fl = t <= 0 ? 0 : t >= 1 ? 1 : Math.sin(t * 40 + i) > -0.2 ? t : t * 0.2;
      ctx.fillStyle = `rgb(${60 + 180 * fl} ${62 + 180 * fl} ${60 + 175 * fl})`;
      ctx.fillRect(lx - 22, 56, 44, 6);
      if (fl <= 0) continue;
      const g = ctx.createLinearGradient(0, 62, 0, H);
      g.addColorStop(0, `rgb(235 238 230 / ${0.16 * fl})`);
      g.addColorStop(1, 'rgb(235 238 230 / 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.moveTo(lx - 20, 62);
      ctx.lineTo(lx + 20, 62);
      ctx.lineTo(lx + W * 0.16, H);
      ctx.lineTo(lx - W * 0.16, H);
      ctx.fill();
      const pool = ctx.createRadialGradient(lx, fy + 30, 4, lx, fy + 30, W * 0.14);
      pool.addColorStop(0, `rgb(235 238 230 / ${0.1 * fl})`);
      pool.addColorStop(1, 'rgb(235 238 230 / 0)');
      ctx.fillStyle = pool;
      ctx.fillRect(lx - W * 0.2, fy, W * 0.4, H - fy);
    }
    if (live) {
      const top = stage.getBoundingClientRect().left;
      const x = live.left - top + live.width / 2;
      const g = ctx.createRadialGradient(x, fy + 20, 10, x, fy + 20, live.width * 0.8);
      g.addColorStop(0, 'rgb(198 244 50 / 0.07)');
      g.addColorStop(1, 'rgb(198 244 50 / 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, fy, W, H - fy);
    }
  }

  raf = requestAnimationFrame(frame);
  return () => {
    cancelAnimationFrame(raf);
    removeEventListener('resize', resize);
    offs.forEach((f) => f());
    mons.forEach((m) => m.video?.pause());
    stopViewer();
    root.classList.remove('is-ready');
  };
}
