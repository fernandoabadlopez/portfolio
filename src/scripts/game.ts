// Desmontaje: a block-breaker where every block is a pixel of a word (NaN,
// XPBD, GPU, IK) and every block the ball hits falls away as a rigid body.

const WORDS = ['NaN', 'XPBD', 'GPU', 'IK'];
const INK = '#0b0c0e';
const LIME = '#c6f432';
const PAPER = '#e9ebe6';

interface Strings {
  paused: string;
  resume: string;
  over: string;
  again: string;
  next: string;
  level: string;
  play: string;
}

interface Brick {
  x: number;
  y: number;
  w: number;
  h: number;
  alive: boolean;
}

interface Debris {
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  a: number;
  va: number;
  life: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

/**
 * Rasterises the word large, one letter at a time on whole cells, so the same
 * letter always lands on the grid the same way, then keeps every cell that is
 * at least half ink.
 */
function bricksFor(word: string, vw: number): Brick[] {
  const c = document.createElement('canvas');
  const t = c.getContext('2d', { willReadFrequently: true });
  if (!t) return [];
  const font = '800 200px "Martian Grotesk", system-ui, sans-serif';
  const cell = 18;
  t.font = font;
  const chars = [...word];
  const adv = chars.map((ch) => Math.ceil(t.measureText(ch).width / cell) * cell);
  c.width = adv.reduce((a, b) => a + b, 0) + cell * 2;
  c.height = 220;
  t.font = font;
  let x = cell;
  chars.forEach((ch, i) => {
    t.fillText(ch, x, 180);
    x += adv[i];
  });
  const data = t.getImageData(0, 0, c.width, c.height).data;
  const cols = Math.floor(c.width / cell);
  const rows = Math.floor(c.height / cell);
  const cells: [number, number][] = [];
  let minR = rows,
    maxR = 0,
    minC = cols,
    maxC = 0;
  for (let r = 0; r < rows; r++) {
    for (let q = 0; q < cols; q++) {
      // Coverage on a 6×6 sample of the cell.
      let ink = 0;
      for (let j = 0; j < 6; j++) {
        for (let k = 0; k < 6; k++) {
          const sx = Math.floor((q + (k + 0.5) / 6) * cell);
          const sy = Math.floor((r + (j + 0.5) / 6) * cell);
          if (data[(sy * c.width + sx) * 4 + 3] > 127) ink++;
        }
      }
      if (ink >= 18) {
        cells.push([q, r]);
        minR = Math.min(minR, r);
        maxR = Math.max(maxR, r);
        minC = Math.min(minC, q);
        maxC = Math.max(maxC, q);
      }
    }
  }
  const gw = maxC - minC + 1;
  const gh = maxR - minR + 1;
  const areaW = vw - 120;
  const areaH = vw * 0.27;
  const size = Math.min(areaW / gw, areaH / gh);
  const ox = (vw - gw * size) / 2;
  const oy = 48 + (areaH - gh * size) / 2;
  return cells.map(([q, r]) => ({
    x: ox + (q - minC) * size,
    y: oy + (r - minR) * size,
    w: size,
    h: size,
    alive: true,
  }));
}

/** Mounts the game on its markup; returns a cleanup for page swaps. */
export function initGame(root: HTMLElement): () => void {
  const canvas = root.querySelector('canvas');
  const ctx = canvas?.getContext('2d');
  const q = <T extends Element>(s: string) => root.querySelector<T>(s);
  const hud = {
    score: q<HTMLElement>('[data-score]'),
    lives: q<HTMLElement>('[data-lives]'),
    level: q<HTMLElement>('[data-level]'),
    best: q<HTMLElement>('[data-best]'),
  };
  const overlay = q<HTMLElement>('[data-overlay]');
  const overlayTitle = q<HTMLElement>('[data-overlay-title]');
  const overlayText = q<HTMLElement>('[data-overlay-text]');
  const overlayGo = q<HTMLElement>('[data-overlay-go]');
  const status = q<HTMLElement>('[data-status]');
  if (!canvas || !ctx || !overlay || !overlayTitle || !overlayText || !overlayGo || !status) {
    return () => {};
  }
  const s: Strings = JSON.parse(root.dataset.strings ?? '{}');
  const locale = document.documentElement.lang || 'en';
  const fmt = (n: number) => n.toLocaleString(locale);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const ac = new AbortController();
  const on = { signal: ac.signal };

  // Logical units: 800 wide on a landscape board, 480 wide on a portrait one,
  // with the height following the board's aspect ratio.
  let VW = 800,
    VH = 500,
    scale = 1,
    dpr = 1;

  let best = Number(localStorage.getItem('nan-game-best') || 0);
  const g = {
    mode: 'ready' as 'ready' | 'playing' | 'paused' | 'over',
    level: 0,
    score: 0,
    lives: 3,
    bricks: [] as Brick[],
    debris: [] as Debris[],
    sparks: [] as Spark[],
    trail: [] as [number, number][],
    ball: { x: 400, y: 440, vx: 0, vy: 0, r: 7, stuck: true },
    paddle: { x: 400, v: 0, target: 400, w: 116, h: 14, y: 458 },
    speed: 360,
    shake: { x: 0, v: 0 },
    keys: 0,
    banner: 0,
  };

  const resize = () => {
    dpr = Math.min(devicePixelRatio || 1, 2);
    const r = canvas.getBoundingClientRect();
    if (!r.width) return;
    canvas.width = Math.round(r.width * dpr);
    canvas.height = Math.round(r.height * dpr);
    const portrait = r.height > r.width * 0.9;
    const nextVW = portrait ? 480 : 800;
    const relayout = nextVW !== VW;
    VW = nextVW;
    VH = (VW * r.height) / r.width;
    scale = r.width / VW;
    g.paddle.w = portrait ? 104 : 116;
    g.ball.r = portrait ? 8 : 7;
    g.paddle.y = VH - (portrait ? 56 : 42);
    g.paddle.x = g.paddle.target = Math.min(
      VW - g.paddle.w / 2,
      Math.max(g.paddle.w / 2, g.paddle.x),
    );
    if (relayout) {
      g.bricks = bricksFor(WORDS[g.level % WORDS.length], VW);
      resetBall();
    }
    draw();
  };

  const setHud = () => {
    // The record follows the score as soon as it is beaten, so leaving
    // mid-game keeps it.
    if (g.score > best) {
      best = g.score;
      try {
        localStorage.setItem('nan-game-best', String(best));
      } catch {
        /* private mode: the record lasts the visit */
      }
    }
    if (hud.score) hud.score.textContent = fmt(g.score);
    if (hud.lives)
      hud.lives.textContent = '●'.repeat(g.lives) + '○'.repeat(Math.max(0, 3 - g.lives));
    if (hud.level) hud.level.textContent = WORDS[g.level % WORDS.length];
    if (hud.best) hud.best.textContent = fmt(best);
  };
  const show = (title: string, text: string) => {
    overlayTitle.textContent = title;
    overlayText.textContent = text;
    overlayGo.textContent = s.play;
    overlay.hidden = false;
  };
  const resetBall = () => {
    Object.assign(g.ball, {
      x: g.paddle.x,
      y: g.paddle.y - g.ball.r - 4,
      vx: 0,
      vy: 0,
      stuck: true,
    });
    g.trail.length = 0;
  };
  const baseSpeed = () => (VW < 800 ? 300 : 360) + Math.min(4, g.level) * 28;
  const loadLevel = () => {
    g.bricks = bricksFor(WORDS[g.level % WORDS.length], VW);
    g.speed = baseSpeed();
    resetBall();
    g.banner = 1.6;
    setHud();
  };
  const launch = () => {
    if (!g.ball.stuck) return;
    const a = ((-90 + (Math.random() * 30 - 15)) * Math.PI) / 180;
    g.ball.vx = Math.cos(a) * g.speed;
    g.ball.vy = Math.sin(a) * g.speed;
    g.ball.stuck = false;
  };
  const start = () => {
    if (g.mode === 'over' || g.mode === 'ready') {
      Object.assign(g, { level: 0, score: 0, lives: 3 });
      g.debris.length = 0;
      loadLevel();
    }
    g.mode = 'playing';
    overlay.hidden = true;
    canvas.style.touchAction = 'none';
    root.focus({ preventScroll: true });
    // Bring the whole board into view before the first serve.
    const r = root.getBoundingClientRect();
    if (r.top < 0 || r.bottom > innerHeight) {
      root.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' });
    }
    ensureLoop();
  };
  const pause = () => {
    if (g.mode !== 'playing') return;
    g.mode = 'paused';
    g.keys = 0;
    canvas.style.touchAction = '';
    show(s.paused, s.resume);
  };

  // Input. A mouse aims the paddle at the pointer; a finger drags it by its
  // own movement, so touching the board never makes the paddle jump.
  const toLogical = (clientX: number) => {
    const r = canvas.getBoundingClientRect();
    return ((clientX - r.left) / r.width) * VW;
  };
  let drag: { id: number; from: number; paddle: number } | null = null;
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (g.mode !== 'playing') {
        start();
        return;
      }
      if (e.pointerType === 'mouse') g.paddle.target = toLogical(e.clientX);
      else drag = { id: e.pointerId, from: toLogical(e.clientX), paddle: g.paddle.target };
      launch();
    },
    on,
  );
  canvas.addEventListener(
    'pointermove',
    (e) => {
      if (g.mode !== 'playing') return;
      if (e.pointerType === 'mouse') g.paddle.target = toLogical(e.clientX);
      else if (drag && drag.id === e.pointerId) {
        g.paddle.target = drag.paddle + (toLogical(e.clientX) - drag.from) * 1.4;
      }
    },
    on,
  );
  const endDrag = (e: PointerEvent) => {
    if (drag && drag.id === e.pointerId) drag = null;
  };
  canvas.addEventListener('pointerup', endDrag, on);
  canvas.addEventListener('pointercancel', endDrag, on);
  overlay.addEventListener('click', start, on);
  root.addEventListener(
    'keydown',
    (e) => {
      if (e.key === 'ArrowLeft') {
        g.keys = -1;
        e.preventDefault();
      } else if (e.key === 'ArrowRight') {
        g.keys = 1;
        e.preventDefault();
      } else if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        if (g.mode === 'playing') launch();
        else start();
      } else if (e.key === 'p' || e.key === 'P' || e.key === 'Escape') pause();
    },
    on,
  );
  root.addEventListener(
    'keyup',
    (e) => {
      if (e.key === 'ArrowLeft' && g.keys < 0) g.keys = 0;
      if (e.key === 'ArrowRight' && g.keys > 0) g.keys = 0;
    },
    on,
  );

  const kick = (amount: number) => {
    if (!reduced) g.shake.v += amount;
  };
  const burst = (x: number, y: number, n: number, power: number) => {
    for (let i = 0; i < (reduced ? n / 3 : n); i++) {
      const a = Math.random() * Math.PI * 2;
      const v = power * (0.3 + Math.random());
      g.sparks.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 60,
        life: 0.35 + Math.random() * 0.35,
      });
    }
  };

  const hitBrick = (b: Brick, nx: number, ny: number) => {
    b.alive = false;
    // The block leaves as a rigid body: some of the ball's momentum, and a spin.
    g.debris.push({
      x: b.x + b.w / 2,
      y: b.y + b.h / 2,
      w: b.w,
      h: b.h,
      vx: g.ball.vx * 0.35 - nx * 60 + (Math.random() - 0.5) * 80,
      vy: g.ball.vy * 0.2 - ny * 60 - 80 - Math.random() * 60,
      a: 0,
      va: (Math.random() - 0.5) * 14,
      life: 2.4,
    });
    burst(b.x + b.w / 2, b.y + b.h / 2, 10, 220);
    kick(40);
    g.score += 10 * (g.level + 1);
    g.speed = Math.min(baseSpeed() * 1.7, g.speed * 1.012);
    const v = Math.hypot(g.ball.vx, g.ball.vy);
    g.ball.vx *= g.speed / v;
    g.ball.vy *= g.speed / v;
    setHud();
    if (!g.bricks.some((q) => q.alive)) {
      g.level++;
      g.score += 250;
      status.textContent = s.next.replace('{word}', WORDS[g.level % WORDS.length]);
      loadLevel();
    }
  };

  const step = (dt: number) => {
    const p = g.paddle;
    const b = g.ball;
    if (g.keys) p.target = p.x + g.keys * VW * 0.12;
    p.target = Math.min(VW - p.w / 2, Math.max(p.w / 2, p.target));
    // The paddle has mass: a damped spring towards its target, with a top
    // speed, so a far jump of the pointer reads as a fast glide.
    p.v += (500 * (p.target - p.x) - 44 * p.v) * dt;
    const vmax = VW * 2.2;
    p.v = Math.max(-vmax, Math.min(vmax, p.v));
    p.x += p.v * dt;
    if (p.x < p.w / 2 || p.x > VW - p.w / 2) {
      p.x = Math.min(VW - p.w / 2, Math.max(p.w / 2, p.x));
      p.v = 0;
    }
    if (b.stuck) {
      b.x = p.x;
      b.y = p.y - b.r - 4;
      return;
    }

    // Small steps so the ball never tunnels through a block.
    const n = Math.max(1, Math.ceil((Math.hypot(b.vx, b.vy) * dt) / (b.r * 0.5)));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      b.x += b.vx * h;
      b.y += b.vy * h;
      if (b.x < b.r) {
        b.x = b.r;
        b.vx = Math.abs(b.vx);
        kick(10);
      }
      if (b.x > VW - b.r) {
        b.x = VW - b.r;
        b.vx = -Math.abs(b.vx);
        kick(10);
      }
      if (b.y < b.r) {
        b.y = b.r;
        b.vy = Math.abs(b.vy);
        kick(10);
      }
      if (
        b.vy > 0 &&
        b.y + b.r > p.y &&
        b.y - b.r < p.y + p.h &&
        Math.abs(b.x - p.x) < p.w / 2 + b.r
      ) {
        const off = Math.max(-1, Math.min(1, (b.x - p.x) / (p.w / 2)));
        const a = off * ((62 * Math.PI) / 180);
        const vx = Math.sin(a) * g.speed + p.v * 0.18;
        const vy = -Math.cos(a) * g.speed;
        const v = Math.hypot(vx, vy);
        b.vx = (vx / v) * g.speed;
        b.vy = Math.min(-0.35 * g.speed, (vy / v) * g.speed);
        b.y = p.y - b.r;
        burst(b.x, p.y, 6, 120);
        kick(18);
      }
      for (const q of g.bricks) {
        if (!q.alive) continue;
        const cx = Math.max(q.x, Math.min(b.x, q.x + q.w));
        const cy = Math.max(q.y, Math.min(b.y, q.y + q.h));
        const dx = b.x - cx;
        const dy = b.y - cy;
        if (dx * dx + dy * dy > b.r * b.r) continue;
        // Reflect on the axis of least penetration.
        const px = b.r - Math.abs(dx);
        const py = b.r - Math.abs(dy);
        let nx = 0,
          ny = 0;
        if (dx === 0 && dy === 0) ny = b.vy > 0 ? -1 : 1;
        else if (px < py) nx = Math.sign(dx);
        else ny = Math.sign(dy);
        if (nx) {
          b.vx = Math.abs(b.vx) * nx;
          b.x += nx * px;
        }
        if (ny) {
          b.vy = Math.abs(b.vy) * ny;
          b.y += ny * py;
        }
        hitBrick(q, nx, ny);
        break;
      }
      if (b.y > VH + 30) {
        g.lives--;
        kick(120);
        setHud();
        if (g.lives <= 0) {
          g.mode = 'over';
          canvas.style.touchAction = '';
          setHud();
          show(s.over, s.again.replace('{score}', fmt(g.score)));
          status.textContent = s.again.replace('{score}', fmt(g.score));
        }
        resetBall();
        break;
      }
    }
    g.trail.push([b.x, b.y]);
    if (g.trail.length > 12) g.trail.shift();
  };

  const physics = (dt: number) => {
    for (const d of g.debris) {
      d.vy += 1400 * dt;
      d.x += d.vx * dt;
      d.y += d.vy * dt;
      d.a += d.va * dt;
      if (d.y > VH - d.h / 2) {
        d.y = VH - d.h / 2;
        d.vy *= -0.32;
        d.vx *= 0.7;
        d.va *= 0.6;
      }
      d.life -= dt;
    }
    g.debris = g.debris.filter((d) => d.life > 0);
    for (const sp of g.sparks) {
      sp.vy += 600 * dt;
      sp.x += sp.vx * dt;
      sp.y += sp.vy * dt;
      sp.life -= dt;
    }
    g.sparks = g.sparks.filter((sp) => sp.life > 0);
    g.shake.v += (-500 * g.shake.x - 18 * g.shake.v) * dt;
    g.shake.x += g.shake.v * dt;
    g.banner = Math.max(0, g.banner - dt);
  };

  const block = (x: number, y: number, w: number, h: number, alpha = 1) => {
    ctx.globalAlpha = alpha;
    ctx.fillStyle = PAPER;
    ctx.fillRect(x + 1, y + 1, w - 2, h - 2);
    ctx.fillStyle = 'rgb(255 255 255 / 0.9)';
    ctx.fillRect(x + 1, y + 1, w - 2, 2);
    ctx.fillStyle = 'rgb(0 0 0 / 0.28)';
    ctx.fillRect(x + 1, y + h - 3, w - 2, 2);
    ctx.globalAlpha = 1;
  };

  function draw() {
    if (!ctx) return;
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, 0, 0);
    ctx.fillStyle = INK;
    ctx.fillRect(0, 0, VW, VH);
    ctx.save();
    ctx.translate(0, g.shake.x * 0.04);
    ctx.strokeStyle = 'rgb(255 255 255 / 0.04)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= VW; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, VH);
      ctx.stroke();
    }
    for (let y = 0; y <= VH; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(VW, y);
      ctx.stroke();
    }
    for (const q of g.bricks) if (q.alive) block(q.x, q.y, q.w, q.h);
    for (const d of g.debris) {
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(d.a);
      block(-d.w / 2, -d.h / 2, d.w, d.h, Math.min(1, d.life));
      ctx.restore();
    }

    // Paddle: a hazard-striped beam.
    const p = g.paddle;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(p.x - p.w / 2, p.y, p.w, p.h, 4);
    ctx.clip();
    ctx.fillStyle = LIME;
    ctx.fillRect(p.x - p.w / 2, p.y, p.w, p.h);
    ctx.fillStyle = INK;
    for (let x = p.x - p.w / 2 - 20; x < p.x + p.w / 2 + 20; x += 18) {
      ctx.beginPath();
      ctx.moveTo(x, p.y + p.h);
      ctx.lineTo(x + p.h, p.y);
      ctx.lineTo(x + p.h + 8, p.y);
      ctx.lineTo(x + 8, p.y + p.h);
      ctx.fill();
    }
    ctx.restore();

    ctx.globalCompositeOperation = 'lighter';
    g.trail.forEach(([x, y], i) => {
      const k = i / g.trail.length;
      ctx.fillStyle = `rgb(198 244 50 / ${k * 0.25})`;
      ctx.beginPath();
      ctx.arc(x, y, g.ball.r * (0.4 + k * 0.6), 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.lineWidth = 2;
    for (const sp of g.sparks) {
      ctx.strokeStyle = `rgb(220 255 120 / ${Math.min(1, sp.life * 2)})`;
      ctx.beginPath();
      ctx.moveTo(sp.x, sp.y);
      ctx.lineTo(sp.x - sp.vx * 0.03, sp.y - sp.vy * 0.03);
      ctx.stroke();
    }
    const b = g.ball;
    const glow = ctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r * 5);
    glow.addColorStop(0, 'rgb(198 244 50 / 0.45)');
    glow.addColorStop(1, 'rgb(198 244 50 / 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r * 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = '#f1ffc4';
    ctx.beginPath();
    ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
    ctx.fill();

    if (g.banner > 0 && g.mode === 'playing') {
      ctx.globalAlpha = Math.min(1, g.banner);
      ctx.fillStyle = LIME;
      ctx.font = '500 14px "Martian Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText(
        s.level
          .replace('{n}', String(g.level + 1))
          .replace('{word}', WORDS[g.level % WORDS.length]),
        VW / 2,
        p.y - 48,
      );
      ctx.textAlign = 'start';
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  // Run only while the board is on screen and the tab is visible.
  let visible = false,
    raf = 0,
    last = 0;
  const tick = (now: number) => {
    const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
    last = now;
    if (g.mode === 'playing') step(dt);
    physics(dt);
    draw();
    raf = visible ? requestAnimationFrame(tick) : 0;
  };
  const ensureLoop = () => {
    if (!raf && visible) {
      last = 0;
      raf = requestAnimationFrame(tick);
    }
  };
  const io = new IntersectionObserver(
    ([e]) => {
      visible = e.isIntersecting;
      if (!visible) pause();
      else ensureLoop();
    },
    { threshold: 0.2 },
  );
  io.observe(canvas);
  document.addEventListener(
    'visibilitychange',
    () => {
      if (document.hidden) pause();
    },
    on,
  );
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);

  resize();
  loadLevel();
  g.banner = 0;
  // Everyone knows a block breaker: the first card is only the button.
  show('', '');
  draw();

  return () => {
    ac.abort();
    io.disconnect();
    ro.disconnect();
    cancelAnimationFrame(raf);
    raf = 0;
    visible = false;
  };
}
