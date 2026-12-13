// Experiments hall: three bays painted on the floor, each running the
// experiment's algorithm live (flocking, A* routing, tabular Q-learning).
// They are small re-creations for the page; each card carries the capture of
// the original program.

import {
  Follower,
  clamp,
  lerp,
  phase,
  prefersReduced,
  progress,
  scrollToProgress,
  setRail,
} from './common';

const BW = 960;
const BH = 560;
const GAP = 240;
const SEG0 = 0.12;
const LIME = '#c6f432';
const INK = '#e9ebe6';
const FLOOR = '#121417';

interface Sim {
  step(dt: number): void;
  draw(c: CanvasRenderingContext2D, dt: number): void;
  down?(x: number, y: number): void;
  move?(x: number, y: number): void;
  up?(): void;
}

// ---------- Flocking: two teams racing on a looping road ----------
function flocking(): Sim {
  const road = { y0: 110, y1: 450 };
  const mid = (road.y0 + road.y1) / 2;
  const cones = [
    { x: 330, y: 250 },
    { x: 640, y: 330 },
  ];
  const teams = [
    { color: LIME, max: 200, force: 420, size: 9, coh: 1.0, ali: 1.0 },
    { color: INK, max: 170, force: 520, size: 7, coh: 1.3, ali: 1.4 },
  ];
  const boids = Array.from({ length: 100 }, (_, i) => ({
    t: i % 2,
    x: Math.random() * BW,
    y: lerp(road.y0 + 20, road.y1 - 20, Math.random()),
    vx: 120,
    vy: 0,
  }));
  const wrap = (dx: number) => (dx > BW / 2 ? dx - BW : dx < -BW / 2 ? dx + BW : dx);
  let dash = 0;
  return {
    step(dt) {
      for (const b of boids) {
        const T = teams[b.t];
        let sx = 0,
          sy = 0,
          ax = 0,
          ay = 0,
          cx = 0,
          cy = 0,
          na = 0;
        for (const o of boids) {
          if (o === b) continue;
          const dx = wrap(o.x - b.x);
          const dy = o.y - b.y;
          const d2 = dx * dx + dy * dy;
          if (d2 > 2500) continue;
          const d = Math.sqrt(d2) || 1;
          // Separation from everyone, harder from the other team.
          if (d < 18 || (o.t !== b.t && d < 26)) {
            const w = (o.t !== b.t ? 1.6 : 1) / d;
            sx -= dx * w;
            sy -= dy * w;
          }
          if (o.t === b.t) {
            ax += o.vx;
            ay += o.vy;
            cx += dx;
            cy += dy;
            na++;
          }
        }
        let fx = sx * 260;
        let fy = sy * 260;
        if (na) {
          fx += (ax / na - b.vx) * 1.2 * T.ali + (cx / na) * 2.2 * T.coh;
          fy += (ay / na - b.vy) * 1.2 * T.ali + (cy / na) * 2.2 * T.coh;
        }
        // Seek a point 100 px ahead on the centre line.
        const ty = mid - b.y;
        const tl = Math.hypot(100, ty);
        fx += ((100 / tl) * T.max - b.vx) * 1.4;
        fy += ((ty / tl) * T.max - b.vy) * 1.4;
        for (const k of cones) {
          const dx = wrap(k.x - b.x);
          const dy = k.y - b.y;
          if (dx > -10 && dx < 70 && Math.abs(dy) < 34)
            fy -= Math.sign(dy || 1) * (34 - Math.abs(dy)) * 30;
        }
        if (b.y < road.y0 + 26) fy += (road.y0 + 26 - b.y) * 40;
        if (b.y > road.y1 - 26) fy -= (b.y - road.y1 + 26) * 40;
        const fl = Math.hypot(fx, fy);
        if (fl > T.force) {
          fx *= T.force / fl;
          fy *= T.force / fl;
        }
        b.vx += fx * dt;
        b.vy += fy * dt;
        const sp = Math.hypot(b.vx, b.vy);
        if (sp > T.max) {
          b.vx *= T.max / sp;
          b.vy *= T.max / sp;
        }
        b.x = (b.x + b.vx * dt + BW) % BW;
        b.y += b.vy * dt;
      }
    },
    draw(c, dt) {
      c.fillStyle = FLOOR;
      c.fillRect(0, 0, BW, BH);
      c.fillStyle = '#1a1d21';
      c.fillRect(0, road.y0, BW, road.y1 - road.y0);
      c.fillStyle = 'rgb(233 235 230 / 0.5)';
      c.fillRect(0, road.y0, BW, 3);
      c.fillRect(0, road.y1 - 3, BW, 3);
      dash = (dash + dt * 40) % 60;
      c.fillStyle = 'rgb(198 244 50 / 0.45)';
      for (let x = -60 + dash; x < BW; x += 60) c.fillRect(x, mid - 2, 30, 4);
      for (const k of cones) {
        c.fillStyle = 'rgb(0 0 0 / 0.45)';
        c.beginPath();
        c.ellipse(k.x + 4, k.y + 6, 12, 8, 0, 0, 7);
        c.fill();
        for (const [r, col] of [
          [11, INK],
          [7, LIME],
          [3.2, INK],
        ] as const) {
          c.fillStyle = col;
          c.beginPath();
          c.arc(k.x, k.y, r, 0, 7);
          c.fill();
        }
      }
      for (const b of boids) {
        const s = teams[b.t].size;
        c.save();
        c.translate(b.x, b.y);
        c.rotate(Math.atan2(b.vy, b.vx));
        c.fillStyle = 'rgb(0 0 0 / 0.4)';
        c.beginPath();
        c.moveTo(s + 3, 4);
        c.lineTo(-s + 3, -s * 0.6 + 4);
        c.lineTo(-s + 3, s * 0.6 + 4);
        c.fill();
        c.fillStyle = teams[b.t].color;
        c.beginPath();
        c.moveTo(s, 0);
        c.lineTo(-s, -s * 0.6);
        c.lineTo(-s * 0.6, 0);
        c.lineTo(-s, s * 0.6);
        c.fill();
        c.restore();
      }
    },
    down(x, y) {
      if (y < road.y0 || y > road.y1) return;
      cones.push({ x, y });
      if (cones.length > 7) cones.shift();
    },
  };
}

// ---------- Pathfinding: agents routed with A* on a grid ----------
function pathfinding(onBlocked: (n: number) => void): Sim {
  const GC = 24,
    GR = 14,
    CS = 40;
  const goal = { c: 21, r: 6 };
  const walls = new Uint8Array(GC * GR);
  const plan = [
    [6, 2, 6, 9],
    [12, 4, 12, 13],
    [17, 0, 17, 8],
    [7, 9, 10, 9],
    [13, 4, 15, 4],
    [18, 10, 21, 10],
  ];
  for (const [x0, y0, x1, y1] of plan)
    for (let x = x0; x <= x1; x++) for (let y = y0; y <= y1; y++) walls[y * GC + x] = 1;
  const D8 = [
    [1, 0, 1],
    [-1, 0, 1],
    [0, 1, 1],
    [0, -1, 1],
    [1, 1, Math.SQRT2],
    [1, -1, Math.SQRT2],
    [-1, 1, Math.SQRT2],
    [-1, -1, Math.SQRT2],
  ];
  const cx = (i: number) => i % GC;
  const cy = (i: number) => (i / GC) | 0;
  const centre = (i: number): [number, number] => [(cx(i) + 0.5) * CS, (cy(i) + 0.5) * CS];
  const cellOf = (x: number, y: number) =>
    clamp((y / CS) | 0, 0, GR - 1) * GC + clamp((x / CS) | 0, 0, GC - 1);
  // Diagonal moves may not cut a wall's corner.
  const blocked = (c: number, r: number, dx: number, dy: number) =>
    dx !== 0 && dy !== 0 && (walls[r * GC + c + dx] === 1 || walls[(r + dy) * GC + c] === 1);

  function astar(start: number, end: number) {
    const N = GC * GR;
    const g = new Float32Array(N).fill(Infinity);
    const f = new Float32Array(N).fill(Infinity);
    const from = new Int32Array(N).fill(-1);
    const closed = new Uint8Array(N);
    const h = (i: number) => Math.hypot(cx(i) - cx(end), cy(i) - cy(end));
    const open = [start];
    const expanded: number[] = [];
    g[start] = 0;
    f[start] = h(start);
    while (open.length) {
      let bi = 0;
      for (let i = 1; i < open.length; i++) if (f[open[i]] < f[open[bi]]) bi = i;
      const cur = open.splice(bi, 1)[0];
      if (cur === end) break;
      if (closed[cur]) continue;
      closed[cur] = 1;
      expanded.push(cur);
      const c = cx(cur),
        r = cy(cur);
      for (const [dx, dy, w] of D8) {
        const nc = c + dx,
          nr = r + dy;
        if (nc < 0 || nr < 0 || nc >= GC || nr >= GR) continue;
        const ni = nr * GC + nc;
        if (walls[ni] || closed[ni] || blocked(c, r, dx, dy)) continue;
        if (g[cur] + w < g[ni]) {
          g[ni] = g[cur] + w;
          from[ni] = cur;
          f[ni] = g[ni] + h(ni);
          open.push(ni);
        }
      }
    }
    if (start !== end && from[end] < 0) return { path: null, expanded };
    const path: number[] = [];
    for (let i = end; i !== -1; i = from[i]) path.unshift(i);
    return { path, expanded };
  }
  // Cells joined to a start cell, by the same moves A* may take.
  function region(start: number) {
    const seen = new Uint8Array(GC * GR);
    if (walls[start]) return seen;
    const st = [start];
    seen[start] = 1;
    while (st.length) {
      const i = st.pop()!;
      const c = cx(i),
        r = cy(i);
      for (const [dx, dy] of D8) {
        const nc = c + dx,
          nr = r + dy;
        if (nc < 0 || nr < 0 || nc >= GC || nr >= GR) continue;
        const j = nr * GC + nc;
        if (seen[j] || walls[j] || blocked(c, r, dx, dy)) continue;
        seen[j] = 1;
        st.push(j);
      }
    }
    return seen;
  }
  function freeNear(i: number) {
    const seen = new Uint8Array(GC * GR);
    const q = [i];
    seen[i] = 1;
    while (q.length) {
      const j = q.shift()!;
      if (!walls[j]) return j;
      for (const [dx, dy] of D8) {
        const nc = cx(j) + dx,
          nr = cy(j) + dy;
        if (nc < 0 || nr < 0 || nc >= GC || nr >= GR) continue;
        const k = nr * GC + nc;
        if (!seen[k]) {
          seen[k] = 1;
          q.push(k);
        }
      }
    }
    return i;
  }

  const goalCell = goal.r * GC + goal.c;
  let reach = region(goalCell);
  let flash: number[] = [];
  let flashT = 0;
  let nBlocked = 0;
  let clock = 0;
  interface Agent {
    x: number;
    y: number;
    vx: number;
    vy: number;
    path: number[];
    step: number;
    blocked: boolean;
  }
  const agents: Agent[] = [];

  // Route to the goal. If it is walled off, walk to the cell of our own
  // region closest to it and wait there until a gap opens.
  function route(a: Agent) {
    let i = cellOf(a.x, a.y);
    if (walls[i]) {
      i = freeNear(i);
      [a.x, a.y] = centre(i);
    }
    const res = astar(i, goalCell);
    flash = res.expanded;
    flashT = 1;
    a.step = 1;
    if (res.path) {
      a.path = res.path;
      a.blocked = false;
      return;
    }
    const mine = region(i);
    let best = i;
    let bd = Infinity;
    for (let j = 0; j < GC * GR; j++) {
      if (!mine[j]) continue;
      const d = Math.hypot(cx(j) - goal.c, cy(j) - goal.r);
      if (d < bd) {
        bd = d;
        best = j;
      }
    }
    a.path = astar(i, best).path ?? [i];
    a.blocked = true;
  }
  function spawn(a: Agent) {
    const free: number[] = [];
    const open: number[] = [];
    for (let c = 0; c < 5; c++)
      for (let r = 0; r < GR; r++) {
        const i = r * GC + c;
        if (walls[i]) continue;
        free.push(i);
        if (reach[i]) open.push(i);
      }
    const pool = open.length ? open : free.length ? free : [freeNear(0)];
    [a.x, a.y] = centre(pool[(Math.random() * pool.length) | 0]);
    a.vx = a.vy = 0;
    route(a);
  }
  function rerouteAll() {
    reach = region(goalCell);
    agents.forEach(route);
    nBlocked = agents.filter((a) => a.blocked).length;
    onBlocked(nBlocked);
  }
  for (let i = 0; i < 25; i++) {
    const a: Agent = { x: 0, y: 0, vx: 0, vy: 0, path: [], step: 1, blocked: false };
    spawn(a);
    agents.push(a);
  }

  const solid = (x: number, y: number) =>
    x < 0 || y < 0 || x >= BW || y >= BH || walls[cellOf(x, y)] === 1;
  let paint: number | null = null;
  const paintAt = (x: number, y: number) => {
    const q = (x / CS) | 0,
      r = (y / CS) | 0;
    if (q < 0 || r < 0 || q >= GC || r >= GR) return;
    const i = r * GC + q;
    if (i === goalCell) return;
    if (paint === null) paint = walls[i] ? 0 : 1;
    if (walls[i] === paint) return;
    walls[i] = paint;
    rerouteAll();
  };

  return {
    step(dt) {
      flashT = Math.max(0, flashT - dt * 1.4);
      for (const a of agents) {
        const last = a.step >= a.path.length - 1;
        const [tx, ty] = centre(a.path[Math.min(a.step, a.path.length - 1)]);
        const dx = tx - a.x,
          dy = ty - a.y,
          d = Math.hypot(dx, dy);
        if (d < 8 && !last) a.step++;
        if (d < 8 && last && !a.blocked) {
          spawn(a);
          continue;
        }
        // Waiting agents hold their spot and only jostle.
        const want = a.blocked && last ? Math.min(150, d * 3) : 150;
        let fx = (dx / (d || 1)) * want - a.vx;
        let fy = (dy / (d || 1)) * want - a.vy;
        for (const o of agents) {
          if (o === a) continue;
          const ex = a.x - o.x,
            ey = a.y - o.y,
            e2 = ex * ex + ey * ey;
          if (e2 < 400 && e2 > 0) {
            fx += ex * 6;
            fy += ey * 6;
          }
        }
        a.vx += fx * dt * 4;
        a.vy += fy * dt * 4;
        const sp = Math.hypot(a.vx, a.vy);
        if (sp > 150) {
          a.vx *= 150 / sp;
          a.vy *= 150 / sp;
        }
        // Walls are solid: slide along them.
        const nx = a.x + a.vx * dt,
          ny = a.y + a.vy * dt;
        if (solid(nx + Math.sign(a.vx) * 8, a.y)) a.vx = 0;
        else a.x = nx;
        if (solid(a.x, ny + Math.sign(a.vy) * 8)) a.vy = 0;
        else a.y = ny;
      }
    },
    draw(c, dt) {
      clock += dt;
      c.fillStyle = FLOOR;
      c.fillRect(0, 0, BW, BH);
      c.strokeStyle = 'rgb(255 255 255 / 0.05)';
      c.lineWidth = 1;
      for (let x = 0; x <= GC; x++) {
        c.beginPath();
        c.moveTo(x * CS + 0.5, 0);
        c.lineTo(x * CS + 0.5, BH);
        c.stroke();
      }
      for (let y = 0; y <= GR; y++) {
        c.beginPath();
        c.moveTo(0, y * CS + 0.5);
        c.lineTo(BW, y * CS + 0.5);
        c.stroke();
      }
      // Floor the goal can no longer be reached from is hatched.
      c.save();
      c.beginPath();
      for (let i = 0; i < GC * GR; i++)
        if (!walls[i] && !reach[i]) c.rect(cx(i) * CS, cy(i) * CS, CS, CS);
      c.clip();
      c.strokeStyle = 'rgb(233 235 230 / 0.07)';
      c.lineWidth = 6;
      for (let k = -BH; k < BW; k += 18) {
        c.beginPath();
        c.moveTo(k, BH);
        c.lineTo(k + BH, 0);
        c.stroke();
      }
      c.restore();
      if (flashT > 0) {
        c.fillStyle = `rgb(198 244 50 / ${0.07 * flashT})`;
        for (const i of flash) c.fillRect(cx(i) * CS + 1, cy(i) * CS + 1, CS - 2, CS - 2);
      }
      // Goal pad: it pulses while someone is shut out.
      const pulse = nBlocked ? 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(clock * 6)) : 1;
      c.fillStyle = `rgb(198 244 50 / ${pulse})`;
      c.fillRect(goal.c * CS + 4, goal.r * CS + 4, CS - 8, CS - 8);
      c.fillStyle = FLOOR;
      c.fillRect(goal.c * CS + 12, goal.r * CS + 12, CS - 24, CS - 24);
      // Paths: solid to the goal, dashed to the waiting spot.
      c.lineWidth = 2;
      for (const a of agents) {
        c.strokeStyle = a.blocked ? 'rgb(233 235 230 / 0.25)' : 'rgb(198 244 50 / 0.28)';
        c.setLineDash(a.blocked ? [5, 6] : []);
        c.beginPath();
        c.moveTo(a.x, a.y);
        for (let k = a.step; k < a.path.length; k++) c.lineTo(...centre(a.path[k]));
        c.stroke();
      }
      c.setLineDash([]);
      // Walls: blocks with their front face toward the camera.
      c.fillStyle = '#060708';
      for (let i = 0; i < GC * GR; i++)
        if (walls[i]) c.fillRect(cx(i) * CS, cy(i) * CS + 8, CS, CS);
      for (let i = 0; i < GC * GR; i++) {
        if (!walls[i]) continue;
        c.fillStyle = '#3a3f45';
        c.fillRect(cx(i) * CS, cy(i) * CS - 6, CS, CS);
        c.fillStyle = '#23272b';
        c.fillRect(cx(i) * CS, cy(i) * CS + CS - 6, CS, 10);
      }
      for (const a of agents) {
        c.fillStyle = 'rgb(0 0 0 / 0.45)';
        c.beginPath();
        c.arc(a.x + 3, a.y + 5, 9, 0, 7);
        c.fill();
        if (a.blocked) {
          // Shut out: grey, crossed, with a ring that keeps calling for a way through.
          const t = (clock * 1.2 + (a.x + a.y) * 0.01) % 1;
          c.strokeStyle = `rgb(233 235 230 / ${0.5 * (1 - t)})`;
          c.lineWidth = 2;
          c.beginPath();
          c.arc(a.x, a.y, 10 + t * 14, 0, 7);
          c.stroke();
          c.fillStyle = '#7d858d';
          c.beginPath();
          c.arc(a.x, a.y, 9, 0, 7);
          c.fill();
          c.strokeStyle = FLOOR;
          c.lineWidth = 2.2;
          c.beginPath();
          c.moveTo(a.x - 3.5, a.y - 3.5);
          c.lineTo(a.x + 3.5, a.y + 3.5);
          c.moveTo(a.x + 3.5, a.y - 3.5);
          c.lineTo(a.x - 3.5, a.y + 3.5);
          c.stroke();
          continue;
        }
        c.fillStyle = INK;
        c.beginPath();
        c.arc(a.x, a.y, 9, 0, 7);
        c.fill();
        c.fillStyle = FLOOR;
        c.beginPath();
        c.arc(a.x + (a.vx / 150) * 4, a.y + (a.vy / 150) * 4, 3.5, 0, 7);
        c.fill();
      }
    },
    down(x, y) {
      paint = null;
      paintAt(x, y);
    },
    move: paintAt,
    up() {
      paint = null;
    },
  };
}

// ---------- Q-learning on a slippery frozen lake ----------
export interface QLabels {
  success: string;
  episode: string;
  explore: string;
  hole: string;
  goal: string;
  policy: string;
}
function qLearning(labels: QLabels, comma: boolean): Sim {
  const L = 8,
    LC = 58,
    LX = 40,
    LY = (BH - L * LC) / 2 - 14;
  const ACT = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ];
  // Episodes per frame: slow enough to watch it learn in about ten seconds.
  const PER_FRAME = 2;
  // After this many episodes the run starts over on a new lake.
  const RUN = 2600;
  let lake = new Uint8Array(L * L); // 0 ice, 1 hole, 2 goal
  let Q = new Float32Array(L * L * 4);
  let eps = 1,
    episode = 0,
    wins = 0,
    tally = 0;
  let curve: number[] = [];
  let runner = { s: 0, t: 0, trail: [0], fell: 0 };
  // Slippery ice: a 20% chance to slide to one side.
  const move = (s: number, a: number) => {
    const roll = Math.random();
    if (roll < 0.1) a = (a + 1) % 4;
    else if (roll < 0.2) a = (a + 3) % 4;
    const x = clamp((s % L) + ACT[a][0], 0, L - 1),
      y = clamp(((s / L) | 0) + ACT[a][1], 0, L - 1);
    return y * L + x;
  };
  // Ties are broken at random: with a fixed order an untrained agent only
  // ever tries one direction and never finds the goal.
  const greedy = (q: Float32Array, s: number) => {
    let b = 0,
      n = 1;
    for (let a = 1; a < 4; a++) {
      const d = q[s * 4 + a] - q[s * 4 + b];
      if (d > 1e-9) {
        b = a;
        n = 1;
      } else if (d > -1e-9 && Math.random() * ++n < 1) b = a;
    }
    return b;
  };
  /** The arrow drawn in a cell: the best action, ties to the first. */
  const best = (s: number) => {
    let b = 0;
    for (let a = 1; a < 4; a++) if (Q[s * 4 + a] > Q[s * 4 + b] + 1e-9) b = a;
    return b;
  };
  // One episode of epsilon-greedy Q-learning: the hole costs 20, the goal
  // pays 1, alpha 0.1, gamma 0.95.
  const train = (q: Float32Array, l: Uint8Array, e: number) => {
    let s = 0;
    for (let t = 0; t < 120; t++) {
      const a = Math.random() < e ? (Math.random() * 4) | 0 : greedy(q, s);
      const s2 = move(s, a);
      const cell = l[s2];
      const r = cell === 2 ? 1 : cell === 1 ? -20 : 0;
      const next = cell ? 0 : q[s2 * 4 + greedy(q, s2)];
      q[s * 4 + a] += 0.1 * (r + 0.95 * next - q[s * 4 + a]);
      s = s2;
      if (cell) return cell === 2;
    }
    return false;
  };
  // A lake has a path, and the agent can learn it: a quick run behind the
  // scenes has to reach the goal most of the time before the lake is used.
  const learnable = (l: Uint8Array) => {
    const q = new Float32Array(L * L * 4);
    for (let e = 0; e < 1500; e++) train(q, l, Math.max(0.05, 1 - e / 1200));
    let ok = 0;
    for (let k = 0; k < 120; k++) {
      let s = 0;
      for (let t = 0; t < 100 && !l[s]; t++) s = move(s, greedy(q, s));
      if (l[s] === 2) ok++;
    }
    return ok / 120 > 0.75;
  };
  const connected = (l: Uint8Array) => {
    const seen = new Uint8Array(L * L);
    const st = [0];
    seen[0] = 1;
    while (st.length) {
      const i = st.pop()!;
      for (const [dx, dy] of ACT) {
        const x = (i % L) + dx,
          y = ((i / L) | 0) + dy;
        if (x < 0 || y < 0 || x >= L || y >= L) continue;
        const j = y * L + x;
        if (!seen[j] && l[j] !== 1) {
          seen[j] = 1;
          st.push(j);
        }
      }
    }
    return seen[L * L - 1] === 1;
  };
  function reset() {
    for (let k = 0; k < 40; k++) {
      lake = new Uint8Array(L * L);
      for (let i = 1; i < L * L - 1; i++) if (Math.random() < 0.15) lake[i] = 1;
      lake[L * L - 1] = 2;
      if (connected(lake) && learnable(lake)) break;
    }
    Q = new Float32Array(L * L * 4);
    eps = 1;
    episode = wins = tally = 0;
    curve = [];
    runner = { s: 0, t: 0, trail: [0], fell: 0 };
  }
  reset();
  const fmt = (v: number) => (comma ? v.toFixed(2).replace('.', ',') : v.toFixed(2));
  const thousands = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, comma ? ' ' : ',');
  return {
    step(dt) {
      for (let e = 0; e < PER_FRAME; e++) {
        if (train(Q, lake, eps)) wins++;
        episode++;
        tally++;
        eps = Math.max(0.05, 1 - episode / 1200);
        if (tally === 40) {
          curve.push(wins / 40);
          wins = tally = 0;
          if (curve.length > 60) curve.shift();
        }
      }
      if (episode >= RUN) reset();
      // A puck walks the agent's current behaviour (exploration included),
      // so it wanders at first and heads for the goal once it has learnt.
      runner.t += dt;
      if (runner.fell > 0) {
        runner.fell -= dt;
        if (runner.fell <= 0) runner = { s: 0, t: 0, trail: [0], fell: 0 };
        return;
      }
      if (runner.t < 0.16) return;
      runner.t = 0;
      if (lake[runner.s] || runner.trail.length > 40) {
        runner.fell = 0.5;
        return;
      }
      const a = Math.random() < eps ? (Math.random() * 4) | 0 : greedy(Q, runner.s);
      runner.s = move(runner.s, a);
      runner.trail.push(runner.s);
    },
    draw(c) {
      c.fillStyle = FLOOR;
      c.fillRect(0, 0, BW, BH);
      let vmax = 1e-6;
      for (let s = 0; s < L * L; s++) vmax = Math.max(vmax, Q[s * 4 + best(s)]);
      for (let s = 0; s < L * L; s++) {
        const x = LX + (s % L) * LC,
          y = LY + ((s / L) | 0) * LC;
        if (lake[s] === 1) {
          c.fillStyle = '#030304';
          c.fillRect(x + 2, y + 2, LC - 4, LC - 4);
          c.fillStyle = 'rgb(255 255 255 / 0.05)';
          c.fillRect(x + 2, y + LC - 8, LC - 4, 6);
          continue;
        }
        c.fillStyle = '#3d444c';
        c.fillRect(x + 2, y + 2, LC - 4, LC - 4);
        c.fillStyle = 'rgb(255 255 255 / 0.06)';
        c.fillRect(x + 2, y + 2, LC - 4, 5);
        // What the agent has learnt the cell is worth, as a lime glow.
        const v = clamp(Q[s * 4 + best(s)] / vmax, 0, 1);
        if (v > 0) {
          c.fillStyle = `rgb(198 244 50 / ${0.55 * Math.sqrt(v)})`;
          c.fillRect(x + 2, y + 2, LC - 4, LC - 4);
        }
        if (lake[s] === 2) {
          c.fillStyle = LIME;
          c.fillRect(x + 10, y + 10, LC - 20, LC - 20);
          continue;
        }
        if (v > 0.02) {
          // The greedy action, as an arrow.
          const [dx, dy] = ACT[best(s)];
          const mx = x + LC / 2,
            my = y + LC / 2;
          c.strokeStyle = 'rgb(233 235 230 / 0.8)';
          c.lineWidth = 2.5;
          c.beginPath();
          c.moveTo(mx - dx * 12, my - dy * 12);
          c.lineTo(mx + dx * 12, my + dy * 12);
          c.moveTo(mx + dx * 6 - dy * 6, my + dy * 6 + dx * 6);
          c.lineTo(mx + dx * 12, my + dy * 12);
          c.lineTo(mx + dx * 6 + dy * 6, my + dy * 6 - dx * 6);
          c.stroke();
        }
      }
      const at = (s: number): [number, number] => [
        LX + ((s % L) + 0.5) * LC,
        LY + (((s / L) | 0) + 0.5) * LC,
      ];
      c.strokeStyle = 'rgb(233 235 230 / 0.35)';
      c.lineWidth = 3;
      c.beginPath();
      runner.trail.forEach((s, i) => (i ? c.lineTo(...at(s)) : c.moveTo(...at(s))));
      c.stroke();
      const [px, py] = at(runner.s);
      // A puck that went into a hole sinks out of sight.
      const sink = runner.fell > 0 && lake[runner.s] === 1 ? runner.fell / 0.5 : 1;
      c.fillStyle = `rgb(0 0 0 / ${0.5 * sink})`;
      c.beginPath();
      c.arc(px + 3, py + 5, 13 * sink, 0, 7);
      c.fill();
      c.fillStyle = INK;
      c.beginPath();
      c.arc(px, py, 13 * sink, 0, 7);
      c.fill();
      c.fillStyle = LIME;
      c.beginPath();
      c.arc(px, py, 5 * sink, 0, 7);
      c.fill();

      // Legend under the lake.
      c.font = '500 19px "Martian Mono", monospace';
      c.textBaseline = 'middle';
      c.textAlign = 'left';
      const ly = LY + L * LC + 30;
      let lx = LX + 2;
      const key = (draw: () => void, text: string) => {
        draw();
        c.fillStyle = 'rgb(233 235 230 / 0.7)';
        c.fillText(text, lx + 28, ly);
        lx += 28 + c.measureText(text).width + 30;
      };
      key(() => {
        c.fillStyle = '#030304';
        c.fillRect(lx, ly - 10, 20, 20);
      }, labels.hole);
      key(() => {
        c.fillStyle = LIME;
        c.fillRect(lx + 3, ly - 7, 14, 14);
      }, labels.goal);
      key(() => {
        c.strokeStyle = 'rgb(233 235 230 / 0.8)';
        c.lineWidth = 2.5;
        c.beginPath();
        c.moveTo(lx, ly);
        c.lineTo(lx + 20, ly);
        c.moveTo(lx + 13, ly - 7);
        c.lineTo(lx + 20, ly);
        c.lineTo(lx + 13, ly + 7);
        c.stroke();
      }, labels.policy);

      // The learning curve (success rate per 40 episodes), painted beside
      // the lake, with what it measures and how far training has got.
      const gx = LX + L * LC + 60,
        gw = BW - gx - 40,
        gy = LY + 44,
        gh = L * LC - 120;
      c.fillStyle = INK;
      c.font = '600 22px "Martian Mono", monospace';
      c.textBaseline = 'alphabetic';
      c.fillText(labels.success, gx, gy - 16);
      c.strokeStyle = 'rgb(255 255 255 / 0.12)';
      c.lineWidth = 2;
      c.strokeRect(gx, gy, gw, gh);
      c.strokeStyle = 'rgb(255 255 255 / 0.06)';
      c.lineWidth = 1;
      for (let k = 1; k < 4; k++) {
        c.beginPath();
        c.moveTo(gx, gy + (gh * k) / 4);
        c.lineTo(gx + gw, gy + (gh * k) / 4);
        c.stroke();
      }
      c.font = '500 17px "Martian Mono", monospace';
      c.fillStyle = 'rgb(233 235 230 / 0.5)';
      c.textAlign = 'right';
      c.textBaseline = 'middle';
      c.fillText('100 %', gx + gw - 8, gy + 16);
      c.fillText('0 %', gx + gw - 8, gy + gh - 14);
      c.textAlign = 'left';
      c.strokeStyle = LIME;
      c.lineWidth = 3;
      c.beginPath();
      curve.forEach((v, i) => {
        const x = gx + (i / 59) * gw,
          y = gy + gh - v * gh;
        if (i) c.lineTo(x, y);
        else c.moveTo(x, y);
      });
      c.stroke();
      // Exploration: epsilon falls from 1 to 0.05 as the episodes go by.
      const ey = gy + gh + 34;
      c.fillStyle = 'rgb(255 255 255 / 0.1)';
      c.fillRect(gx, ey, gw, 6);
      c.fillStyle = 'rgb(233 235 230 / 0.6)';
      c.fillRect(gx, ey, gw * eps, 6);
      c.font = '500 19px "Martian Mono", monospace';
      c.fillStyle = 'rgb(233 235 230 / 0.7)';
      c.textBaseline = 'alphabetic';
      c.fillText(`${labels.explore} ${fmt(eps)}`, gx, ey + 32);
      c.fillStyle = 'rgb(233 235 230 / 0.5)';
      c.fillText(`${labels.episode} ${thousands(episode)}`, gx, ey + 60);
    },
    down: reset,
  };
}

// Screen point -> bay pixel, through the projective map of the bay's corners.
function unproject(q: [number, number][]): (x: number, y: number) => [number, number] {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q;
  const dx1 = x1 - x2,
    dx2 = x3 - x2,
    dy1 = y1 - y2,
    dy2 = y3 - y2;
  const sx = x0 - x1 + x2 - x3,
    sy = y0 - y1 + y2 - y3;
  const den = dx1 * dy2 - dx2 * dy1;
  const g = (sx * dy2 - dx2 * sy) / den,
    h = (dx1 * sy - sx * dy1) / den;
  const a = x1 - x0 + g * x1,
    b = x3 - x0 + h * x3,
    c = x0;
  const d = y1 - y0 + g * y1,
    e = y3 - y0 + h * y3,
    f = y0;
  const A = e - f * h,
    B = c * h - b,
    C = b * f - c * e;
  const D = f * g - d,
    E = a - c * g,
    F = c * d - a * f;
  const G = d * h - e * g,
    H = b * g - a * h,
    I = a * e - b * d;
  return (x, y) => {
    const w = G * x + H * y + I;
    return [((A * x + B * y + C) / w) * BW, ((D * x + E * y + F) / w) * BH];
  };
}

export function initExperimentsHall(root: HTMLElement): () => void {
  const reduced = prefersReduced();
  // The stage becomes a 100svh sticky frame first, so it measures right.
  root.classList.add('is-ready');
  const stage = root.querySelector<HTMLElement>('.hall-stage')!;
  const view = root.querySelector<HTMLElement>('.hall-view')!;
  const floor = root.querySelector<HTMLElement>('[data-floor]')!;
  const hero = root.querySelector<HTMLElement>('[data-hero]')!;
  const room = root.querySelector<HTMLCanvasElement>('.hall-room')!;
  const rctx = room.getContext('2d')!;
  const cards = [...root.querySelectorAll<HTMLElement>('[data-card]')];
  const stops = [...root.querySelectorAll<HTMLButtonElement>('[data-stop]')];
  const blockedText = root.dataset.blocked ?? '{n}';
  const qLabels = JSON.parse(root.dataset.ql ?? '{}') as QLabels;
  const comma = (document.documentElement.lang || 'es').startsWith('es');

  const offs: (() => void)[] = [];
  const on = <T extends EventTarget>(el: T, type: string, fn: (e: Event) => void) => {
    el.addEventListener(type, fn);
    offs.push(() => el.removeEventListener(type, fn));
  };

  const bays = [...root.querySelectorAll<HTMLElement>('[data-bay]')].map((el, i) => {
    const canvas = el.querySelector('canvas')!;
    const slug = el.dataset.bay!;
    const hint = cards[i]?.querySelector<HTMLElement>('[data-hint]');
    const hintText = hint?.textContent?.trim() ?? '';
    const sim =
      slug === 'pathfinding'
        ? pathfinding((n) => {
            if (hint) hint.textContent = n ? blockedText.replace('{n}', String(n)) : hintText;
          })
        : slug === 'q-learning'
          ? qLearning(qLabels, comma)
          : flocking();
    return {
      el,
      canvas,
      ctx: canvas.getContext('2d')!,
      marks: [...el.querySelectorAll<HTMLElement>('.hall-mark')],
      pool: el.querySelector<HTMLElement>('.hall-pool')!,
      x: i * (BW + GAP) + BW / 2,
      sim,
    };
  });
  const N = bays.length;
  const segW = (1 - SEG0) / N;

  const local = (b: (typeof bays)[number], e: PointerEvent) => {
    const q = b.marks.map((m): [number, number] => {
      const r = m.getBoundingClientRect();
      return [r.left, r.top];
    });
    return unproject(q)(e.clientX, e.clientY);
  };
  bays.forEach((b, i) => {
    let held = false;
    on(b.canvas, 'pointerdown', (ev) => {
      const e = ev as PointerEvent;
      if (i !== active) return;
      held = true;
      if (b.sim.move) b.canvas.setPointerCapture(e.pointerId);
      b.sim.down?.(...local(b, e));
    });
    on(b.canvas, 'pointermove', (ev) => {
      if (held) b.sim.move?.(...local(b, ev as PointerEvent));
    });
    const end = () => {
      held = false;
      b.sim.up?.();
    };
    on(b.canvas, 'pointerup', end);
    on(b.canvas, 'pointercancel', end);
  });

  // Phones: the capture opens inside the card on demand.
  cards.forEach((card) => {
    const btn = card.querySelector<HTMLButtonElement>('[data-watch]');
    const video = card.querySelector<HTMLVideoElement>('video');
    if (!btn || !video) return;
    on(btn, 'click', () => {
      const open = btn.getAttribute('aria-expanded') !== 'true';
      btn.setAttribute('aria-expanded', String(open));
      btn.textContent = open ? (btn.dataset.hide ?? '') : (btn.dataset.show ?? '');
      card.classList.toggle('is-watching', open);
      if (open) {
        video.controls = true;
        if (video.error) video.load();
        video.play().catch(() => {});
      } else video.pause();
    });
  });

  const goTo = (i: number) => scrollToProgress(root, SEG0 + (i + 0.5) * segW, reduced);
  stops.forEach((b, i) => on(b, 'click', () => goTo(i)));

  const cam = {
    x: new Follower(bays[0].x - 400, 22, 0.9, 3000),
    tilt: new Follower(62, 22, 0.9, 80),
    s: new Follower(0.5, 22, 0.9, 3),
  };
  let W = 0,
    H = 0,
    narrow = false,
    dpr = 1;
  const resize = () => {
    W = stage.clientWidth;
    H = stage.clientHeight;
    narrow = W < 760;
    dpr = Math.min(devicePixelRatio || 1, 2);
    room.width = Math.round(W * dpr);
    room.height = Math.round(H * dpr);
  };
  resize();
  on(window, 'resize', resize);

  let active = -2;
  let raf = 0;
  let last = performance.now();

  const frame = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const p = progress(root);
    const lights = reduced ? 1 : phase(p, 0, 0.08);
    const k = p < SEG0 ? -1 : Math.min(N - 1, Math.floor((p - SEG0) / segW));

    // Overview: the bays at a low angle. Close-up: one bay from above.
    const span = N * BW + (N - 1) * GAP;
    if (k < 0) {
      cam.x.target = bays[Math.floor(N / 2)].x;
      cam.tilt.target = 64;
      cam.s.target = ((W * (narrow ? 1.1 : 1.05)) / span) * (narrow ? 1.6 : 1.7);
    } else {
      cam.x.target = bays[k].x;
      cam.tilt.target = narrow ? 30 : 50;
      cam.s.target = narrow ? (W * 1.1) / BW : Math.min((W * 0.6) / BW, (H * 0.95) / BH);
    }
    const cx = cam.x.step(dt, reduced);
    const tilt = cam.tilt.step(dt, reduced);
    const s = cam.s.step(dt, reduced);
    const sx = k < 0 || narrow ? W / 2 : W * 0.37;
    const sy = k < 0 ? H * (narrow ? 0.68 : 0.66) : H * (narrow ? 0.4 : 0.48);
    floor.style.transform = `translate3d(${sx}px, ${sy}px, 0) rotateX(${tilt}deg) scale(${s}) translate(${-cx}px, ${-BH / 2}px)`;
    view.style.perspectiveOrigin = `${sx}px ${sy - H * 0.25}px`;

    // Simulate the bays near the camera; the rest hold their last frame.
    bays.forEach((b, i) => {
      b.pool.style.opacity = String((k < 0 ? 0.6 : i === k ? 1 : 0.25) * lights);
      const near = k < 0 || Math.abs(cx - b.x) < BW * 1.2;
      if (!near || (reduced && i !== k && b.el.dataset.drawn)) return;
      const h = reduced ? 0 : dt;
      if (!reduced) b.sim.step(h);
      b.sim.draw(b.ctx, h);
      b.el.dataset.drawn = '1';
    });

    if (k !== active) {
      active = k;
      setRail(stops, k);
      cards.forEach((c, i) => {
        c.classList.toggle('is-on', i === k);
        const v = c.querySelector('video');
        if (!v) return;
        if (i !== k) {
          v.pause();
          return;
        }
        if (narrow && !c.classList.contains('is-watching')) return;
        if (v.error) v.load();
        if (reduced) v.controls = true;
        else v.play().catch(() => (v.controls = true));
      });
    }
    hero.classList.toggle('is-gone', p > 0.07);
    drawRoom(lights);
    raf = requestAnimationFrame(frame);
  };

  // A lamp above each bay, where the bay sits on screen.
  function drawRoom(lights: number) {
    rctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const g = rctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, `rgb(${14 + 12 * lights} ${15 + 13 * lights} ${18 + 14 * lights})`);
    g.addColorStop(1, '#050506');
    rctx.fillStyle = g;
    rctx.fillRect(0, 0, W, H);
    const top = stage.getBoundingClientRect();
    bays.forEach((b, i) => {
      const r = b.marks[0].getBoundingClientRect();
      const r2 = b.marks[1].getBoundingClientRect();
      const x = (r.left + r2.left) / 2 - top.left;
      const half = (r2.left - r.left) * 0.35;
      if (x < -200 || x > W + 200) return;
      const t = phase(lights, i * 0.2, i * 0.2 + 0.5);
      if (t <= 0) return;
      rctx.fillStyle = `rgb(240 242 236 / ${t})`;
      rctx.fillRect(x - 30, 56, 60, 6);
      const y = Math.max(r.top - top.top, 80);
      const beam = rctx.createLinearGradient(0, 62, 0, y);
      beam.addColorStop(0, `rgb(235 238 230 / ${0.14 * t})`);
      beam.addColorStop(1, 'rgb(235 238 230 / 0)');
      rctx.fillStyle = beam;
      rctx.beginPath();
      rctx.moveTo(x - 26, 62);
      rctx.lineTo(x + 26, 62);
      rctx.lineTo(x + half, y);
      rctx.lineTo(x - half, y);
      rctx.fill();
    });
  }

  raf = requestAnimationFrame(frame);
  return () => {
    cancelAnimationFrame(raf);
    offs.forEach((f) => f());
    cards.forEach((c) => c.querySelector('video')?.pause());
    root.classList.remove('is-ready');
  };
}
