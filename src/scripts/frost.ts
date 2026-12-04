/**
 * Frost for the snow technique of the home cloth.
 *
 * Rime crystals are seeded over every quad and ride the cloth surface. Each
 * crystal has its own adhesion. When the filtered motion of its quad exceeds
 * that adhesion, the crystal breaks off and becomes a free particle: it keeps
 * the local surface velocity, falls under gravity and drifts on the same wind
 * as the cloth. Shaken areas show the bare fabric until frost grows back,
 * spreading from frosted neighbours and from a few nucleation sites; the
 * cloth border counts as frosted, so a fresh coat also creeps in from the
 * edges. Snow still settles on faces that point up, as in the
 * procedural-terrain shader, and is shaken off as heavier clumps.
 */

export interface FrostView {
  /** Screen position and view depth of every cloth vertex, refreshed per frame. */
  sx: Float32Array;
  sy: Float32Array;
  depth: Float32Array;
  /** Writes the screen x, y and view depth of a world point into out. */
  project(x: number, y: number, z: number, out: Float32Array): void;
}

export interface FrostOptions {
  cols: number;
  rows: number;
  /** Live solver state shared with the cloth, in metres and metres per second. */
  pos: Float32Array;
  vel: Float32Array;
  /** Camera position in world space: crystals leave from the side it sees. */
  camera: readonly number[];
  view: FrostView;
  /** Under reduced motion crystals and snow vanish instead of flying off. */
  reducedMotion: boolean;
}

export interface Frost {
  /** Starts a fresh coat: drops every particle and lets frost grow back in. */
  reset(): void;
  /**
   * Advances one fixed solver frame. `gust` is the wind the cloth feels and
   * `held` the vertex under the pointer (-1 when nothing is held).
   */
  step(h: number, gust: number, held: number): void;
  /** The pointer just took hold of vertex k: frost around it breaks off. */
  touch(k: number): void;
  /**
   * Colour of quad q under its rime and snow, written into rgb (0-255).
   * `facingUp` is the y of the normal on the seen side, `sheen` its dot with
   * the half vector between light and eye.
   */
  tint(
    q: number,
    front: boolean,
    lambert: number,
    facingUp: number,
    sheen: number,
    rgb: Float32Array,
  ): void;
  /**
   * Projects and depth-sorts the free particles for this frame and maps the
   * nearest cloth surface over the screen.
   */
  beginDraw(focal: number): void;
  /** Draws the not yet drawn particles that sit farther than `beyond`. */
  drawParticles(g: CanvasRenderingContext2D, beyond: number): void;
  /**
   * Draws the crystals of quad q right over its fill, so nearer quads hide
   * them, and queues the glints that sit on the nearest surface.
   */
  drawCrystals(
    g: CanvasRenderingContext2D,
    q: number,
    nx: number,
    ny: number,
    nz: number,
    hx: number,
    hy: number,
    hz: number,
    lambert: number,
  ): void;
  /** Draws the queued glints over everything, so no nearer quad cuts them. */
  drawGlints(g: CanvasRenderingContext2D): void;
  /** Mean settled snow over the cloth, 0-1. */
  coverage(): number;
  /** Free particles in the air right now. */
  airborne(): number;
  /** True while anything still changes: regrowth, settling snow or particles. */
  busy(): boolean;
}

const GRAVITY = -9.81;
const CRYSTALS = 7;
const MAX_PARTICLES = 1200;
const MAX_GLINTS = 160;

// Quad motion that breaks frost off. Measured on this solver: under the home
// wind the low-passed quad acceleration stays under ~30 m/s^2 and its speed
// under ~0.8 m/s, while a drag or a shake goes well past both. Stress is the
// larger of the two ratios; each crystal holds up to its own adhesion
// (0.95-3.55), so gusts shake off the odd weak crystal and a drag many.
const ACCEL_REF = 30;
const SPEED_REF = 0.75;
// Where the pointer holds the cloth, contact alone breaks frost off.
const GRIP_STRESS = 2.2;
const GRIP_EDGE_STRESS = 1.15;
// The solver's velocities jitter from frame to frame; filter before measuring.
const FILTER_TAU = 0.047;
// Frost only grows back where the cloth has settled.
const CALM = 0.7;
// Growth per second next to fully frosted neighbours, and the wait (in growth
// units) before a fresh scar starts to frost over again.
const GROW_RATE = 2.2;
const COOLDOWN = 0.5;
const RIME_TAU = 0.08;
// Share of quads that nucleate frost on their own, ahead of the front.
const SEED_SHARE = 0.03;

// Glints are drawn after every quad, so each checks a coarse map of the
// nearest surface first: cells along the longer side of the cloth on screen,
// and how far behind that surface (in metres) still counts as on it.
const DEPTH_GRID = 64;
const GLINT_SLACK = 0.06;

// Snow settles on faces that point up, slides off steep ones and is shaken off.
const SNOW_RATE = 0.45;
const SNOW_SLIDE = 0.08;
const SNOW_GRIP = 1.1;
const CLUMPS_PER_QUAD = 6;

// World sizes in metres; screen size follows the camera's perspective.
const CRYSTAL_SIZE = 0.0042;

// Cold slate fabric so pale rime, white snow and glinting crystals all read.
const FABRIC_FRONT = [128, 142, 158];
const FABRIC_BACK = [96, 107, 121];
const RIME = [222, 233, 244];
const SNOW = [250, 251, 253];
const CRYSTAL = 'rgb(238,246,255)';
const CLUMP = 'rgb(244,247,251)';

function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/** True when (x, y) lies in triangle a b c, whichever way it winds. */
function inTriangle(
  x: number,
  y: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
): boolean {
  const e0 = (bx - ax) * (y - ay) - (by - ay) * (x - ax);
  const e1 = (cx - bx) * (y - by) - (cy - by) * (x - bx);
  const e2 = (ax - cx) * (y - cy) - (ay - cy) * (x - cx);
  return (e0 >= 0 && e1 >= 0 && e2 >= 0) || (e0 <= 0 && e1 <= 0 && e2 <= 0);
}

export function createFrost(options: FrostOptions): Frost {
  const { cols, rows, pos, vel, camera, view, reducedMotion } = options;
  const qc = cols - 1;
  const quads = qc * (rows - 1);
  const total = quads * CRYSTALS;

  // --- Crystals: fixed layout, live growth ----------------------------------

  const cu = new Float32Array(total);
  const cv = new Float32Array(total);
  const csize = new Float32Array(total);
  const adhesion = new Float32Array(total);
  const pace = new Float32Array(total);
  const bright = new Float32Array(total);
  // Each crystal is a small facet tilted off the cloth normal; it glints when
  // that facet lines up with the half vector between light and eye.
  const facet = new Float32Array(total * 3);
  const grow = new Float32Array(total);

  for (let ci = 0; ci < total; ci++) {
    cu[ci] = 0.04 + 0.92 * Math.random();
    cv[ci] = 0.04 + 0.92 * Math.random();
    // Mostly fine grains, a few coarse ones.
    const grain = Math.random();
    csize[ci] = 0.45 + 1.15 * grain * grain;
    // Most crystals are weak and go at the first tug; a few hold on.
    adhesion[ci] = 0.95 + 2.6 * Math.pow(Math.random(), 2.2);
    pace[ci] = 0.6 + 0.8 * Math.random();
    bright[ci] = 0.2 + 0.7 * Math.random();
    const theta = Math.random() * Math.PI * 2;
    const z = Math.random() * 2 - 1;
    const r = Math.sqrt(1 - z * z) * 0.9;
    facet[ci * 3] = Math.cos(theta) * r;
    facet[ci * 3 + 1] = Math.sin(theta) * r;
    facet[ci * 3 + 2] = z * 0.9;
  }

  // --- Per quad state --------------------------------------------------------

  const rime = new Float32Array(quads);
  const snow = new Float32Array(quads);
  // Rime and snow blurred over neighbours for shading, so flat quads do not tile.
  const rimeSoft = new Float32Array(quads);
  const snowSoft = new Float32Array(quads);
  // Unit normals across the diagonals, refreshed every step.
  const normal = new Float32Array(quads * 3);
  const filtered = new Float32Array(quads * 3);
  const budget = new Float32Array(quads);
  // How readily a quad frosts over on its own, and how fast it grows overall.
  // The pace drifts smoothly over the cloth, so frost forms in soft swathes.
  const seed = new Float32Array(quads);
  const quadPace = new Float32Array(quads);
  const drift0 = Math.random() * Math.PI * 2;
  const drift1 = Math.random() * Math.PI * 2;
  const drift2 = Math.random() * Math.PI * 2;
  for (let q = 0; q < quads; q++) {
    const i = q % qc;
    const j = (q / qc) | 0;
    seed[q] = Math.random() < SEED_SHARE ? 0.7 + 0.4 * Math.random() : 0.04;
    quadPace[q] =
      1 +
      0.16 * Math.sin(i * 0.5 + drift0) * Math.sin(j * 0.6 + drift1) +
      0.1 * Math.sin((i - j) * 0.33 + drift2);
  }
  let growing = false;
  let settling = false;

  // --- Free particles (struct of arrays, swap-remove) ------------------------

  const px = new Float32Array(MAX_PARTICLES);
  const py = new Float32Array(MAX_PARTICLES);
  const pz = new Float32Array(MAX_PARTICLES);
  const pvx = new Float32Array(MAX_PARTICLES);
  const pvy = new Float32Array(MAX_PARTICLES);
  const pvz = new Float32Array(MAX_PARTICLES);
  const age = new Float32Array(MAX_PARTICLES);
  const life = new Float32Array(MAX_PARTICLES);
  const size = new Float32Array(MAX_PARTICLES);
  const drag = new Float32Array(MAX_PARTICLES);
  const phase = new Float32Array(MAX_PARTICLES);
  const spin = new Float32Array(MAX_PARTICLES);
  const kind = new Uint8Array(MAX_PARTICLES);
  // Only some crystals have a face broad enough to flash a star.
  const faceted = new Uint8Array(MAX_PARTICLES);
  let live = 0;

  const psx = new Float32Array(MAX_PARTICLES);
  const psy = new Float32Array(MAX_PARTICLES);
  const pd = new Float32Array(MAX_PARTICLES);
  const order = new Uint16Array(MAX_PARTICLES);
  const projected = new Float32Array(3);
  let sorted = 0;
  let cursor = 0;
  let focal = 1;

  // Glints queued during the quad pass: x, y, size and strength.
  const glints = new Float32Array(MAX_GLINTS * 4);
  let glintCount = 0;

  // Nearest cloth depth per screen cell, over the cloth's box on screen.
  const nearest = new Float32Array(DEPTH_GRID * DEPTH_GRID);
  let gridX = 0;
  let gridY = 0;
  let gridCell = 1;
  let gridW = 0;
  let gridH = 0;

  /** First corner of quad q; the others are a + 1, a + cols + 1 and a + cols. */
  function cornerOf(q: number): number {
    return ((q / qc) | 0) * cols + (q % qc);
  }

  /** Spawns a particle; kind 0 is a rime crystal, kind 1 a snow clump. */
  function spawn(
    type: number,
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
  ) {
    if (live >= MAX_PARTICLES) return;
    const i = live++;
    px[i] = x;
    py[i] = y;
    pz[i] = z;
    pvx[i] = vx;
    pvy[i] = vy;
    pvz[i] = vz;
    age[i] = 0;
    kind[i] = type;
    faceted[i] = type === 0 && Math.random() < 0.3 ? 1 : 0;
    phase[i] = Math.random() * Math.PI * 2;
    spin[i] = 5 + Math.random() * 9;
    if (type === 0) {
      // Light crystals: terminal velocity 0.45-1 m/s, so they puff out and drift.
      life[i] = 2.2 + Math.random() * 1.8;
      size[i] = 0.0035 + Math.random() * 0.003;
      drag[i] = -GRAVITY / (0.45 + Math.random() * 0.55);
    } else {
      // Clumps fall faster, 1.3-2.2 m/s.
      life[i] = 1.6 + Math.random() * 1.2;
      size[i] = 0.006 + Math.random() * 0.005;
      drag[i] = -GRAVITY / (1.3 + Math.random() * 0.9);
    }
  }

  /**
   * Releases a particle from (u, v) on quad q with the surface velocity there,
   * pushed off along `n` (a unit world normal on the side it leaves from).
   */
  function release(
    type: number,
    q: number,
    u: number,
    v: number,
    nx: number,
    ny: number,
    nz: number,
    push: number,
  ) {
    const a = cornerOf(q);
    const w0 = (1 - u) * (1 - v);
    const w1 = u * (1 - v);
    const w2 = u * v;
    const w3 = (1 - u) * v;
    const ao = a * 3;
    const bo = ao + 3;
    const co = (a + cols + 1) * 3;
    const dO = (a + cols) * 3;
    const lift = type === 0 ? 0.004 : 0.008;
    const jitter = 0.12;
    spawn(
      type,
      w0 * pos[ao] + w1 * pos[bo] + w2 * pos[co] + w3 * pos[dO] + nx * lift,
      w0 * pos[ao + 1] + w1 * pos[bo + 1] + w2 * pos[co + 1] + w3 * pos[dO + 1] + ny * lift,
      w0 * pos[ao + 2] + w1 * pos[bo + 2] + w2 * pos[co + 2] + w3 * pos[dO + 2] + nz * lift,
      w0 * vel[ao] +
        w1 * vel[bo] +
        w2 * vel[co] +
        w3 * vel[dO] +
        nx * push +
        (Math.random() - 0.5) * jitter,
      w0 * vel[ao + 1] +
        w1 * vel[bo + 1] +
        w2 * vel[co + 1] +
        w3 * vel[dO + 1] +
        ny * push +
        (Math.random() - 0.5) * jitter,
      w0 * vel[ao + 2] +
        w1 * vel[bo + 2] +
        w2 * vel[co + 2] +
        w3 * vel[dO + 2] +
        nz * push +
        (Math.random() - 0.5) * jitter,
    );
  }

  function integrate(h: number, gust: number) {
    // Particles relax toward the local air velocity (linear drag, solved
    // exactly so heavy drag stays stable) and fall at their terminal speed.
    const windZ = gust * 0.4;
    let i = 0;
    while (i < live) {
      age[i] += h;
      if (age[i] >= life[i] || py[i] < -1.5) {
        live--;
        if (i !== live) {
          px[i] = px[live];
          py[i] = py[live];
          pz[i] = pz[live];
          pvx[i] = pvx[live];
          pvy[i] = pvy[live];
          pvz[i] = pvz[live];
          age[i] = age[live];
          life[i] = life[live];
          size[i] = size[live];
          drag[i] = drag[live];
          phase[i] = phase[live];
          spin[i] = spin[live];
          kind[i] = kind[live];
          faceted[i] = faceted[live];
        }
        continue;
      }
      const k = drag[i];
      const decay = Math.exp(-k * h);
      // Crystals flutter sideways as they tumble; clumps just fall.
      const flutter = kind[i] === 0 ? Math.sin(phase[i] + age[i] * 3.1) * 0.22 : 0;
      const tx = flutter;
      const ty = GRAVITY / k;
      const tz = windZ + flutter * 0.5;
      pvx[i] = tx + (pvx[i] - tx) * decay;
      pvy[i] = ty + (pvy[i] - ty) * decay;
      pvz[i] = tz + (pvz[i] - tz) * decay;
      px[i] += pvx[i] * h;
      py[i] += pvy[i] * h;
      pz[i] += pvz[i] * h;
      i++;
    }
  }

  function step(h: number, gust: number, held: number) {
    const gi = held >= 0 ? held % cols : -9;
    const gj = held >= 0 ? (held / cols) | 0 : -9;
    const blend = 1 - Math.exp(-h / FILTER_TAU);
    const rimeBlend = 1 - Math.exp(-h / RIME_TAU);
    growing = false;
    settling = false;

    // World normals from the diagonals: the solver's checkerboard ripple
    // cancels out instead of flipping alternate quads.
    for (let q = 0; q < quads; q++) {
      const ao = cornerOf(q) * 3;
      const bo = ao + 3;
      const co = ao + (cols + 1) * 3;
      const dO = co - 3;
      const d1x = pos[co] - pos[ao];
      const d1y = pos[co + 1] - pos[ao + 1];
      const d1z = pos[co + 2] - pos[ao + 2];
      const d2x = pos[dO] - pos[bo];
      const d2y = pos[dO + 1] - pos[bo + 1];
      const d2z = pos[dO + 2] - pos[bo + 2];
      const nx = d1y * d2z - d1z * d2y;
      const ny = d1z * d2x - d1x * d2z;
      const nz = d1x * d2y - d1y * d2x;
      const nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      normal[q * 3] = nx / nl;
      normal[q * 3 + 1] = ny / nl;
      normal[q * 3 + 2] = nz / nl;
    }

    for (let q = 0; q < quads; q++) {
      const a = cornerOf(q);
      const ao = a * 3;
      const bo = ao + 3;
      const co = (a + cols + 1) * 3;
      const dO = (a + cols) * 3;

      // Stress: filtered quad acceleration and speed against the wind's own.
      const o = q * 3;
      const vx = (vel[ao] + vel[bo] + vel[co] + vel[dO]) * 0.25;
      const vy = (vel[ao + 1] + vel[bo + 1] + vel[co + 1] + vel[dO + 1]) * 0.25;
      const vz = (vel[ao + 2] + vel[bo + 2] + vel[co + 2] + vel[dO + 2]) * 0.25;
      const ex = filtered[o] + (vx - filtered[o]) * blend;
      const ey = filtered[o + 1] + (vy - filtered[o + 1]) * blend;
      const ez = filtered[o + 2] + (vz - filtered[o + 2]) * blend;
      const ax = ex - filtered[o];
      const ay = ey - filtered[o + 1];
      const az = ez - filtered[o + 2];
      filtered[o] = ex;
      filtered[o + 1] = ey;
      filtered[o + 2] = ez;
      let stress = Math.max(
        Math.sqrt(ax * ax + ay * ay + az * az) / h / ACCEL_REF,
        Math.sqrt(ex * ex + ey * ey + ez * ez) / SPEED_REF,
      );

      const i = q % qc;
      const j = (q / qc) | 0;
      // Under the pointer, contact keeps the frost knocked off.
      const reach = Math.max(Math.abs(i + 0.5 - gi), Math.abs(j + 0.5 - gj));
      if (reach < 1) stress = Math.max(stress, GRIP_STRESS);
      else if (reach < 2) stress = Math.max(stress, GRIP_EDGE_STRESS);

      const nx = normal[o];
      const ny = normal[o + 1];
      const nz = normal[o + 2];
      // Snow judges the slope over the quad and its four neighbours, so it
      // settles in drifts along the folds rather than quad by quad.
      let ux = nx;
      let uy = ny;
      let uz = nz;
      if (i > 0) {
        ux += normal[o - 3];
        uy += normal[o - 2];
        uz += normal[o - 1];
      }
      if (i < qc - 1) {
        ux += normal[o + 3];
        uy += normal[o + 4];
        uz += normal[o + 5];
      }
      if (j > 0) {
        const p = o - qc * 3;
        ux += normal[p];
        uy += normal[p + 1];
        uz += normal[p + 2];
      }
      if (j < rows - 2) {
        const p = o + qc * 3;
        ux += normal[p];
        uy += normal[p + 1];
        uz += normal[p + 2];
      }
      const up = Math.abs(uy) / (Math.sqrt(ux * ux + uy * uy + uz * uz) || 1);

      // Snow on top. It slides off steep faces quietly, and what motion
      // shakes off leaves as clumps from the side that faces up.
      const was = snow[q];
      let s = Math.min(1, was + h * SNOW_RATE * smoothstep(0.3, 0.85, up));
      if (up < 0.2) s = Math.max(0, s - h * SNOW_SLIDE);
      const shaken = stress > SNOW_GRIP ? Math.min(s, h * 1.8 * (stress - SNOW_GRIP)) : 0;
      s -= shaken;
      if (Math.abs(s - was) > 1e-4) settling = true;
      snow[q] = s;
      if (shaken > 0 && !reducedMotion) {
        budget[q] += shaken * CLUMPS_PER_QUAD;
        const sign = ny >= 0 ? 1 : -1;
        while (budget[q] >= 1) {
          budget[q] -= 1;
          release(
            1,
            q,
            Math.random(),
            Math.random(),
            nx * sign,
            ny * sign,
            nz * sign,
            0.05 + 0.15 * Math.random(),
          );
        }
      }

      // Crystals leave from the side the camera sees.
      const cx = (pos[ao] + pos[co]) * 0.5;
      const cy = (pos[ao + 1] + pos[co + 1]) * 0.5;
      const cz = (pos[ao + 2] + pos[co + 2]) * 0.5;
      const facing = (camera[0] - cx) * nx + (camera[1] - cy) * ny + (camera[2] - cz) * nz;
      const side = facing >= 0 ? 1 : -1;

      // Frost spreads from frosted neighbours (the cloth border counts as
      // one) and nucleates on its own at a few seed quads. Each crystal
      // listens to the neighbours on its own side, so the front creeps
      // across a quad instead of filling it at once.
      const left = i > 0 ? rime[q - 1] : 1;
      const right = i < qc - 1 ? rime[q + 1] : 1;
      const top = j > 0 ? rime[q - qc] : 1;
      const bottom = j < rows - 2 ? rime[q + qc] : 1;
      const rate = GROW_RATE * quadPace[q] * h;

      let sum = 0;
      const base = q * CRYSTALS;
      for (let k = 0; k < CRYSTALS; k++) {
        const ci = base + k;
        let g = grow[ci];
        if (g > 0.6 && stress > adhesion[ci]) {
          if (!reducedMotion) {
            release(
              0,
              q,
              cu[ci],
              cv[ci],
              nx * side,
              ny * side,
              nz * side,
              0.12 + 0.3 * Math.random(),
            );
          }
          g = -COOLDOWN;
        } else if (g < 1 && stress < CALM) {
          const u = cu[ci];
          const v = cv[ci];
          const around = ((1 - u) * left + u * right + (1 - v) * top + v * bottom) * 0.5;
          g = Math.min(1, g + rate * pace[ci] * (seed[q] + 1.6 * around * around));
        }
        if (g < 1) growing = true;
        grow[ci] = g;
        if (g > 0) sum += g;
      }
      rime[q] += (sum / CRYSTALS - rime[q]) * rimeBlend;
    }

    soften(rime, rimeSoft);
    soften(snow, snowSoft);
    if (live > 0) integrate(h, gust);
  }

  /** 3x3 binomial blur over the quad grid, edges clamped, for shading. */
  function soften(src: Float32Array, dst: Float32Array) {
    const last = rows - 2;
    for (let j = 0; j <= last; j++) {
      const above = (j > 0 ? j - 1 : 0) * qc;
      const row = j * qc;
      const below = (j < last ? j + 1 : last) * qc;
      for (let i = 0; i < qc; i++) {
        const l = i > 0 ? i - 1 : 0;
        const r = i < qc - 1 ? i + 1 : i;
        dst[row + i] =
          (src[above + l] +
            2 * src[above + i] +
            src[above + r] +
            2 * src[row + l] +
            4 * src[row + i] +
            2 * src[row + r] +
            src[below + l] +
            2 * src[below + i] +
            src[below + r]) /
          16;
      }
    }
  }

  function touch(k: number) {
    // A pinch knocks the frost around the fingertip loose in one puff.
    const gi = k % cols;
    const gj = (k / cols) | 0;
    for (let qj = Math.max(0, gj - 2); qj <= Math.min(rows - 2, gj + 1); qj++) {
      for (let qi = Math.max(0, gi - 2); qi <= Math.min(qc - 1, gi + 1); qi++) {
        const q = qj * qc + qi;
        const near = Math.max(Math.abs(qi + 0.5 - gi), Math.abs(qj + 0.5 - gj)) < 1;
        const odds = near ? 0.9 : 0.35;
        const a = cornerOf(q);
        const ao = a * 3;
        const co = (a + cols + 1) * 3;
        const dO = (a + cols) * 3;
        const bo = ao + 3;
        const d1x = pos[co] - pos[ao];
        const d1y = pos[co + 1] - pos[ao + 1];
        const d1z = pos[co + 2] - pos[ao + 2];
        const d2x = pos[dO] - pos[bo];
        const d2y = pos[dO + 1] - pos[bo + 1];
        const d2z = pos[dO + 2] - pos[bo + 2];
        let nx = d1y * d2z - d1z * d2y;
        let ny = d1z * d2x - d1x * d2z;
        let nz = d1x * d2y - d1y * d2x;
        const nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
        const facing =
          (camera[0] - pos[ao]) * nx +
          (camera[1] - pos[ao + 1]) * ny +
          (camera[2] - pos[ao + 2]) * nz;
        const side = facing >= 0 ? 1 / nl : -1 / nl;
        nx *= side;
        ny *= side;
        nz *= side;
        for (let c = 0; c < CRYSTALS; c++) {
          const ci = q * CRYSTALS + c;
          if (grow[ci] <= 0.6 || Math.random() > odds) continue;
          if (!reducedMotion) {
            release(0, q, cu[ci], cv[ci], nx, ny, nz, 0.25 + 0.4 * Math.random());
          }
          grow[ci] = -COOLDOWN;
        }
      }
    }
  }

  function reset() {
    live = 0;
    budget.fill(0);
    // Prime the velocity filter so the first frames do not read as a jolt.
    for (let q = 0; q < quads; q++) {
      const ao = cornerOf(q) * 3;
      const co = ao + (cols + 1) * 3;
      for (let axis = 0; axis < 3; axis++) {
        filtered[q * 3 + axis] =
          (vel[ao + axis] + vel[ao + 3 + axis] + vel[co + axis] + vel[co - 3 + axis]) * 0.25;
      }
    }
    if (reducedMotion) {
      // Already frosted and snowed on: nothing grows in on screen.
      grow.fill(1);
      rime.fill(1);
      for (let q = 0; q < quads; q++) {
        const ao = cornerOf(q) * 3;
        const bo = ao + 3;
        const co = ao + (cols + 1) * 3;
        const dO = co - 3;
        const d1x = pos[co] - pos[ao];
        const d1y = pos[co + 1] - pos[ao + 1];
        const d1z = pos[co + 2] - pos[ao + 2];
        const d2x = pos[dO] - pos[bo];
        const d2y = pos[dO + 1] - pos[bo + 1];
        const d2z = pos[dO + 2] - pos[bo + 2];
        const nx = d1y * d2z - d1z * d2y;
        const ny = d1z * d2x - d1x * d2z;
        const nz = d1x * d2y - d1y * d2x;
        const up = Math.abs(ny) / (Math.sqrt(nx * nx + ny * ny + nz * nz) || 1);
        snow[q] = smoothstep(0.3, 0.85, up);
      }
    } else {
      grow.fill(0);
      rime.fill(0);
      snow.fill(0);
    }
    soften(rime, rimeSoft);
    soften(snow, snowSoft);
  }

  function tint(
    q: number,
    front: boolean,
    lambert: number,
    facingUp: number,
    sheen: number,
    rgb: Float32Array,
  ) {
    const fabric = front ? FABRIC_FRONT : FABRIC_BACK;
    const shade = 0.38 + 0.62 * lambert;
    let r = fabric[0] * shade;
    let g = fabric[1] * shade;
    let b = fabric[2] * shade;
    // Rime: a pale, slightly blue coat with a soft frosted sheen where the
    // surface turns toward the light.
    const coat = rimeSoft[q] * 0.85;
    const glow = sheen > 0 ? sheen * sheen * sheen * sheen : 0;
    const light = 0.46 + 0.62 * lambert + 0.25 * glow * glow;
    r += (RIME[0] * light - r) * coat;
    g += (RIME[1] * light - g) * coat;
    b += (RIME[2] * light - b) * coat;
    // Settled snow only shows on the side that faces up, and keeps enough
    // shading to read the folds under it.
    const cover = snowSoft[q] * smoothstep(0, 0.35, facingUp);
    const white = 0.6 + 0.4 * lambert;
    r += (SNOW[0] * white - r) * cover;
    g += (SNOW[1] * white - g) * cover;
    b += (SNOW[2] * white - b) * cover;
    rgb[0] = r < 255 ? r : 255;
    rgb[1] = g < 255 ? g : 255;
    rgb[2] = b < 255 ? b : 255;
  }

  /** Rasterises every quad's mean depth into the coarse nearest-surface map. */
  function mapDepth() {
    const { sx, sy, depth } = view;
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (let k = 0; k < cols * rows; k++) {
      const x = sx[k];
      const y = sy[k];
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    gridX = x0;
    gridY = y0;
    gridCell = Math.max(x1 - x0, y1 - y0, 1) / DEPTH_GRID;
    gridW = Math.min(DEPTH_GRID, Math.max(1, Math.ceil((x1 - x0) / gridCell)));
    gridH = Math.min(DEPTH_GRID, Math.max(1, Math.ceil((y1 - y0) / gridCell)));
    nearest.fill(Infinity, 0, gridW * gridH);

    for (let q = 0; q < quads; q++) {
      const a = cornerOf(q);
      const b = a + 1;
      const c = a + cols + 1;
      const d = a + cols;
      const ax = sx[a];
      const ay = sy[a];
      const bx = sx[b];
      const by = sy[b];
      const cx = sx[c];
      const cy = sy[c];
      const dx = sx[d];
      const dy = sy[d];
      const z = (depth[a] + depth[b] + depth[c] + depth[d]) * 0.25;
      // Cells whose centre falls inside the quad's screen box.
      const i0 = Math.max(0, Math.ceil((Math.min(ax, bx, cx, dx) - gridX) / gridCell - 0.5));
      const i1 = Math.min(
        gridW - 1,
        Math.floor((Math.max(ax, bx, cx, dx) - gridX) / gridCell - 0.5),
      );
      const j0 = Math.max(0, Math.ceil((Math.min(ay, by, cy, dy) - gridY) / gridCell - 0.5));
      const j1 = Math.min(
        gridH - 1,
        Math.floor((Math.max(ay, by, cy, dy) - gridY) / gridCell - 0.5),
      );
      for (let gj = j0; gj <= j1; gj++) {
        const y = gridY + (gj + 0.5) * gridCell;
        for (let gi = i0; gi <= i1; gi++) {
          const x = gridX + (gi + 0.5) * gridCell;
          const cell = gj * gridW + gi;
          if (
            z < nearest[cell] &&
            (inTriangle(x, y, ax, ay, bx, by, cx, cy) || inTriangle(x, y, ax, ay, cx, cy, dx, dy))
          ) {
            nearest[cell] = z;
          }
        }
      }
    }
  }

  /** True when a point at view depth z is on the nearest cloth surface there. */
  function onTop(x: number, y: number, z: number): boolean {
    const gi = Math.floor((x - gridX) / gridCell);
    const gj = Math.floor((y - gridY) / gridCell);
    if (gi < 0 || gj < 0 || gi >= gridW || gj >= gridH) return true;
    return z <= nearest[gj * gridW + gi] + GLINT_SLACK;
  }

  function beginDraw(nextFocal: number) {
    focal = nextFocal;
    glintCount = 0;
    mapDepth();
    for (let i = 0; i < live; i++) {
      view.project(px[i], py[i], pz[i], projected);
      psx[i] = projected[0];
      psy[i] = projected[1];
      pd[i] = projected[2];
      order[i] = i;
    }
    // Far to near, so they merge into the quads' painter's order.
    order.subarray(0, live).sort((x, y) => pd[y] - pd[x]);
    sorted = live;
    cursor = 0;
  }

  function drawParticles(g: CanvasRenderingContext2D, beyond: number) {
    if (cursor >= sorted) return;
    let style = -1;
    while (cursor < sorted) {
      const i = order[cursor];
      const d = pd[i];
      if (d <= beyond) break;
      cursor++;
      if (d < 0.05) continue;
      const t = age[i];
      let alpha = Math.min(1, t / 0.06) * Math.min(1, (life[i] - t) / 0.7);
      let s = (size[i] * focal) / d;
      let flash = 0;
      if (kind[i] === 0) {
        // A tumbling crystal flashes when a face turns to the light.
        const turn = 0.5 + 0.5 * Math.sin(phase[i] + t * spin[i]);
        flash = turn * turn * turn;
        alpha *= 0.35 + 0.65 * flash;
        s *= 1 + 0.5 * flash;
      } else {
        alpha *= 0.9;
      }
      if (alpha <= 0.01) continue;
      if (kind[i] !== style) {
        style = kind[i];
        g.fillStyle = style === 0 ? CRYSTAL : CLUMP;
      }
      if (s < 1) s = 1;
      const x = psx[i];
      const y = psy[i];
      g.globalAlpha = alpha;
      if (style === 0 || s < 3) {
        g.fillRect(x - s / 2, y - s / 2, s, s);
      } else {
        g.beginPath();
        g.arc(x, y, s / 2, 0, Math.PI * 2);
        g.fill();
      }
      if (faceted[i] && flash > 0.85) {
        // Caught full on, a broad face throws a small four-point star.
        const k = (flash - 0.85) / 0.15;
        star(g, x, y, s * (1.2 + 2.4 * k), Math.max(1, s * 0.28), alpha * k);
      }
    }
    g.globalAlpha = 1;
  }

  function drawCrystals(
    g: CanvasRenderingContext2D,
    q: number,
    nx: number,
    ny: number,
    nz: number,
    hx: number,
    hy: number,
    hz: number,
    lambert: number,
  ) {
    const a = cornerOf(q);
    const b = a + 1;
    const c = a + cols + 1;
    const d = a + cols;
    const { sx, sy, depth } = view;
    const unit = (CRYSTAL_SIZE * focal * 2) / (depth[a] + depth[c]);
    const z = (depth[a] + depth[b] + depth[c] + depth[d]) * 0.25;
    const base = q * CRYSTALS;
    let started = false;
    for (let k = 0; k < CRYSTALS; k++) {
      const ci = base + k;
      const grown = grow[ci];
      if (grown <= 0.02) continue;
      if (!started) {
        started = true;
        g.fillStyle = CRYSTAL;
      }
      const u = cu[ci];
      const v = cv[ci];
      const w0 = (1 - u) * (1 - v);
      const w1 = u * (1 - v);
      const w2 = u * v;
      const w3 = (1 - u) * v;
      const x = w0 * sx[a] + w1 * sx[b] + w2 * sx[c] + w3 * sx[d];
      const y = w0 * sy[a] + w1 * sy[b] + w2 * sy[c] + w3 * sy[d];

      const fx = nx + facet[ci * 3];
      const fy = ny + facet[ci * 3 + 1];
      const fz = nz + facet[ci * 3 + 2];
      let glint = (fx * hx + fy * hy + fz * hz) / (Math.sqrt(fx * fx + fy * fy + fz * fz) || 1);
      glint = glint > 0 ? glint : 0;
      glint *= glint;
      glint *= glint;
      glint *= glint;
      glint *= glint;
      glint *= glint;

      const amount = grown < 1 ? grown : 1;
      const s = unit * csize[ci] * (1 + 0.9 * glint);
      g.globalAlpha = Math.min(1, amount * (bright[ci] * (0.3 + 0.5 * lambert) + 0.9 * glint));
      g.fillRect(x - s / 2, y - s / 2, s, s);

      if (glint > 0.55 && amount > 0.8 && glintCount < MAX_GLINTS && onTop(x, y, z)) {
        // The brightest facets throw a star, drawn after every quad so the
        // next quad over cannot clip its arms.
        const o = glintCount++ * 4;
        glints[o] = x;
        glints[o + 1] = y;
        glints[o + 2] = s;
        glints[o + 3] = ((glint - 0.55) / 0.45) * amount;
      }
    }
    if (started) g.globalAlpha = 1;
  }

  function drawGlints(g: CanvasRenderingContext2D) {
    if (glintCount === 0) return;
    g.fillStyle = CRYSTAL;
    for (let n = 0; n < glintCount; n++) {
      const o = n * 4;
      const s = glints[o + 2];
      const k = glints[o + 3];
      star(g, glints[o], glints[o + 1], s * (2 + 3.5 * k), Math.max(1, s * 0.25), k);
    }
    g.globalAlpha = 1;
  }

  /** Four-point star whose arms fade out: a faint long cross over a bright short one. */
  function star(
    g: CanvasRenderingContext2D,
    x: number,
    y: number,
    reach: number,
    thick: number,
    strength: number,
  ) {
    g.globalAlpha = strength * 0.3;
    g.fillRect(x - reach, y - thick / 2, reach * 2, thick);
    g.fillRect(x - thick / 2, y - reach, thick, reach * 2);
    const core = reach * 0.45;
    g.globalAlpha = Math.min(1, strength * 0.9);
    g.fillRect(x - core, y - thick / 2, core * 2, thick);
    g.fillRect(x - thick / 2, y - core, thick, core * 2);
  }

  function coverage(): number {
    let sum = 0;
    for (let q = 0; q < quads; q++) sum += snow[q];
    return sum / quads;
  }

  return {
    reset,
    step,
    touch,
    tint,
    beginDraw,
    drawParticles,
    drawCrystals,
    drawGlints,
    coverage,
    airborne: () => live,
    busy: () => live > 0 || growing || settling,
  };
}
