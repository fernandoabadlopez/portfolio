/**
 * Live XPBD cloth for the home viewer.
 *
 * A small, self-contained position-based cloth: distance constraints solved
 * with the XPBD compliance formulation over several substeps, projected with a
 * fixed perspective camera onto a 2D canvas. The same simulation can be drawn
 * through four techniques that echo the case studies (constraint strain,
 * orientation-based snow under a rime of frost that sheds as particles, a
 * bright-pass bloom and per-joint positional error). These are illustrations
 * of each technique on this cloth, not project output.
 */

import { createFrost } from './frost';

export type ClothMode = 'xpbd' | 'snow' | 'bloom' | 'ik';

export interface ClothStats {
  mode: ClothMode;
  /** Primary live reading for the mode, already scaled to its display unit. */
  value: number;
  /**
   * Secondary reading: max joint error in ik mode, particles in the air in
   * snow mode, max strain otherwise.
   */
  secondary: number;
}

export interface ClothOptions {
  reducedMotion: boolean;
  onStats?: (stats: ClothStats) => void;
}

export interface ClothHandle {
  setMode(mode: ClothMode): void;
  destroy(): void;
}

const COLS = 22;
const ROWS = 16;
const SPACING = 1 / (COLS - 1);
const N = COLS * ROWS;
const FRAME_DT = 1 / 60;
// Two Gauss-Seidel sweeps per substep. With a single sweep the stiff bending
// constraints, compressed where the top edge gathers at the pins, fought the
// structural ones and the cloth shivered there. Same 20 sweeps per frame.
const SUBSTEPS = 10;
const ITERATIONS = 2;
const GRAVITY = -9.81;

/** Solver settings, exposed so the viewer can print what it actually runs. */
export const SOLVER = {
  substeps: SUBSTEPS,
  iterations: ITERATIONS,
  dtMs: FRAME_DT * 1000,
} as const;
// Two top corners, pulled inward after rest lengths are measured so the cloth
// hangs with slack and folds instead of a flat curtain.
const PINS = [0, COLS - 1];
const PIN_X = 0.36;

// Compliance in m/N. Structural edges are near-inextensible, bending is soft.
const COMPLIANCE = [1e-8, 1e-7, 5e-7];

// The pointer holds a particle through a stiff but compliant attachment, not a
// kinematic snap, so the cloth can pull back instead of inverting.
const GRAB_COMPLIANCE = 2e-7;
// Reach limit: a held particle may not be pulled further from any pin than
// its rest distance times this factor.
const GRAB_REACH = 1.08;
const MAX_SPEED = 6;

const IK_JOINTS = [3, 10, 18].flatMap((i) => [3, 8, 14].map((j) => j * COLS + i));

// Camera: target, yaw/pitch around it, distance along the view axis.
const TARGET = [0, 0.12, 0.05];
const YAW = -0.5;
const PITCH = 0.16;
const DISTANCE = 2.15;
const LIGHT = normalize([-0.45, 0.75, 0.55]);

function normalize(v: number[]): number[] {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

/** Wind gust along +z at time t, shared by the cloth and its frost particles. */
function gustAt(t: number): number {
  return 0.9 * Math.sin(t * 0.8) + 0.45 * Math.sin(t * 2.1);
}

export function mountCloth(canvas: HTMLCanvasElement, options: ClothOptions): ClothHandle {
  const ctx = canvas.getContext('2d');
  if (!ctx) return { setMode() {}, destroy() {} };
  const context: CanvasRenderingContext2D = ctx;

  const style = getComputedStyle(canvas);
  const ground = style.getPropertyValue('--viewer-ground').trim() || '#101214';
  const accent = style.getPropertyValue('--accent').trim() || '#c6f432';

  // --- Simulation state -----------------------------------------------------

  const pos = new Float32Array(N * 3);
  const prev = new Float32Array(N * 3);
  const vel = new Float32Array(N * 3);
  const invMass = new Float32Array(N);
  const rest0 = new Float32Array(N * 3);

  const pairs: number[] = [];
  const kinds: number[] = [];

  for (let j = 0; j < ROWS; j++) {
    for (let i = 0; i < COLS; i++) {
      const k = j * COLS + i;
      // Start horizontal, reaching toward the camera, so the first frames drop
      // and swing. A tiny offset breaks the symmetry.
      pos[k * 3] = -0.5 + i * SPACING;
      pos[k * 3 + 1] = 0.45 + Math.sin(i * 1.7) * 0.002;
      pos[k * 3 + 2] = j * SPACING;
      invMass[k] = 1;

      if (i < COLS - 1) pairs.push(k, k + 1), kinds.push(0);
      if (j < ROWS - 1) pairs.push(k, k + COLS), kinds.push(0);
      if (i < COLS - 1 && j < ROWS - 1) {
        pairs.push(k, k + COLS + 1), kinds.push(1);
        pairs.push(k + 1, k + COLS), kinds.push(1);
      }
      if (i < COLS - 2) pairs.push(k, k + 2), kinds.push(2);
      if (j < ROWS - 2) pairs.push(k, k + COLS * 2), kinds.push(2);
    }
  }
  // Flat layout before the pins are pulled in: the source of rest distances
  // for the grab reach limit.
  const restFlat = Float32Array.from(pos);
  for (const p of PINS) invMass[p] = 0;

  const constraintCount = kinds.length;
  const restLength = new Float32Array(constraintCount);
  const lambda = new Float32Array(constraintCount);
  for (let c = 0; c < constraintCount; c++) {
    const a = pairs[c * 2] * 3;
    const b = pairs[c * 2 + 1] * 3;
    restLength[c] = Math.hypot(pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]);
  }
  pos[PINS[0] * 3] = -PIN_X;
  pos[PINS[1] * 3] = PIN_X;

  let time = 0;
  let hasReference = false;
  let grabbed = -1;
  const grabTarget = [0, 0, 0];
  let grabDepth = 0;

  function substep(h: number) {
    const windOn = !options.reducedMotion;
    const gust = windOn ? gustAt(time) : 0;

    for (let k = 0; k < N; k++) {
      const o = k * 3;
      prev[o] = pos[o];
      prev[o + 1] = pos[o + 1];
      prev[o + 2] = pos[o + 2];
      if (invMass[k] === 0) continue;
      vel[o + 1] += GRAVITY * h;
      if (windOn) vel[o + 2] += (gust + 0.35 * Math.sin(time * 3 + pos[o] * 5)) * 0.9 * h;
      pos[o] += vel[o] * h;
      pos[o + 1] += vel[o + 1] * h;
      pos[o + 2] += vel[o + 2] * h;
    }

    // XPBD distance projection. The Lagrange multiplier accumulates over the
    // iterations of a substep: delta lambda = (-C - alpha~ * lambda) / (w + alpha~),
    // with alpha~ = alpha / h^2.
    const h2 = h * h;
    lambda.fill(0);
    for (let it = 0; it < ITERATIONS; it++) {
      for (let c = 0; c < constraintCount; c++) {
        const ia = pairs[c * 2];
        const ib = pairs[c * 2 + 1];
        const wa = invMass[ia];
        const wb = invMass[ib];
        const w = wa + wb;
        if (w === 0) continue;
        const a = ia * 3;
        const b = ib * 3;
        const dx = pos[b] - pos[a];
        const dy = pos[b + 1] - pos[a + 1];
        const dz = pos[b + 2] - pos[a + 2];
        const len = Math.hypot(dx, dy, dz);
        if (len < 1e-9) continue;
        const C = len - restLength[c];
        const alpha = COMPLIANCE[kinds[c]] / h2;
        const dLambda = (-C - alpha * lambda[c]) / (w + alpha);
        lambda[c] += dLambda;
        const s = dLambda / len;
        pos[a] -= wa * s * dx;
        pos[a + 1] -= wa * s * dy;
        pos[a + 2] -= wa * s * dz;
        pos[b] += wb * s * dx;
        pos[b + 1] += wb * s * dy;
        pos[b + 2] += wb * s * dz;
      }
    }

    // Pointer attachment as a zero-rest-length XPBD constraint to the target.
    if (grabbed >= 0) {
      const o = grabbed * 3;
      const w = invMass[grabbed];
      const k = w / (w + GRAB_COMPLIANCE / h2);
      pos[o] += (grabTarget[0] - pos[o]) * k;
      pos[o + 1] += (grabTarget[1] - pos[o + 1]) * k;
      pos[o + 2] += (grabTarget[2] - pos[o + 2]) * k;
    }

    const damping = 1 - 0.8 * h;
    for (let k = 0; k < N; k++) {
      const o = k * 3;
      let vx = (pos[o] - prev[o]) / h;
      let vy = (pos[o + 1] - prev[o + 1]) / h;
      let vz = (pos[o + 2] - prev[o + 2]) / h;
      const speed = Math.hypot(vx, vy, vz);
      if (speed > MAX_SPEED) {
        const s = MAX_SPEED / speed;
        vx *= s;
        vy *= s;
        vz *= s;
      }
      vel[o] = vx * damping;
      vel[o + 1] = vy * damping;
      vel[o + 2] = vz * damping;
    }
    time += h;
  }

  function simulateFrame() {
    const h = FRAME_DT / SUBSTEPS;
    for (let s = 0; s < SUBSTEPS; s++) substep(h);
    if (mode === 'snow') frost.step(FRAME_DT, options.reducedMotion ? 0 : gustAt(time), grabbed);
    if (!hasReference && time > 3) captureReference();
    frameCount++;
  }

  function captureReference() {
    rest0.set(pos);
    hasReference = true;
  }

  function kineticEnergy(): number {
    let e = 0;
    for (let k = 0; k < N * 3; k++) e += vel[k] * vel[k];
    return e / N;
  }

  // --- Camera ---------------------------------------------------------------

  const cy = Math.cos(YAW);
  const sy = Math.sin(YAW);
  const cp = Math.cos(PITCH);
  const sp = Math.sin(PITCH);

  // Camera position in world space: inverse-rotate (0, 0, DISTANCE).
  const camPos = (() => {
    const qz = DISTANCE;
    const y1 = sp * qz;
    const z1 = cp * qz;
    return [TARGET[0] - sy * z1, TARGET[1] + y1, TARGET[2] + cy * z1];
  })();

  let width = 0;
  let height = 0;
  let dpr = 1;
  let focal = 1;

  const sx = new Float32Array(N);
  const sy2 = new Float32Array(N);
  const depth = new Float32Array(N);

  function project() {
    for (let k = 0; k < N; k++) {
      const o = k * 3;
      const x = pos[o] - TARGET[0];
      const y = pos[o + 1] - TARGET[1];
      const z = pos[o + 2] - TARGET[2];
      const x1 = cy * x + sy * z;
      const z1 = -sy * x + cy * z;
      const y2 = cp * y - sp * z1;
      const z2 = sp * y + cp * z1;
      const d = DISTANCE - z2;
      depth[k] = d;
      sx[k] = width / 2 + (x1 * focal) / d;
      sy2[k] = height / 2 - (y2 * focal) / d;
    }
  }

  /** Writes the screen x, y and view depth of a world point into out. */
  function projectTo(x0: number, y0: number, z0: number, out: Float32Array) {
    const x = x0 - TARGET[0];
    const y = y0 - TARGET[1];
    const z = z0 - TARGET[2];
    const x1 = cy * x + sy * z;
    const z1 = -sy * x + cy * z;
    const y2 = cp * y - sp * z1;
    const z2 = sp * y + cp * z1;
    const d = DISTANCE - z2;
    out[0] = width / 2 + (x1 * focal) / d;
    out[1] = height / 2 - (y2 * focal) / d;
    out[2] = d;
  }

  function unproject(px: number, py: number, d: number): number[] {
    const x1 = ((px - width / 2) * d) / focal;
    const y2 = (-(py - height / 2) * d) / focal;
    const z2 = DISTANCE - d;
    const y = cp * y2 + sp * z2;
    const z1 = -sp * y2 + cp * z2;
    const x = cy * x1 - sy * z1;
    const z = sy * x1 + cy * z1;
    return [x + TARGET[0], y + TARGET[1], z + TARGET[2]];
  }

  // --- Rendering ------------------------------------------------------------

  const QUADS = (COLS - 1) * (ROWS - 1);
  const quadDepth = new Float32Array(QUADS);
  const order: number[] = Array.from({ length: QUADS }, (_, i) => i);
  const frost = createFrost({
    cols: COLS,
    rows: ROWS,
    pos,
    vel,
    camera: camPos,
    view: { sx, sy: sy2, depth, project: projectTo },
    reducedMotion: options.reducedMotion,
  });
  const tinted = new Float32Array(3);
  const projected = new Float32Array(3);
  const vertexNormal = new Float32Array(N * 3);

  /**
   * Area-weighted quad normals (across the diagonals, where the solver's
   * checkerboard ripple cancels) summed onto their four vertices.
   */
  function smoothNormals() {
    vertexNormal.fill(0);
    for (let q = 0; q < QUADS; q++) {
      const a = ((q / (COLS - 1)) | 0) * COLS + (q % (COLS - 1));
      const ao = a * 3;
      const bo = ao + 3;
      const co = (a + COLS + 1) * 3;
      const dO = (a + COLS) * 3;
      const d1x = pos[co] - pos[ao];
      const d1y = pos[co + 1] - pos[ao + 1];
      const d1z = pos[co + 2] - pos[ao + 2];
      const d2x = pos[dO] - pos[bo];
      const d2y = pos[dO + 1] - pos[bo + 1];
      const d2z = pos[dO + 2] - pos[bo + 2];
      const nx = d1y * d2z - d1z * d2y;
      const ny = d1z * d2x - d1x * d2z;
      const nz = d1x * d2y - d1y * d2x;
      addNormal(ao, nx, ny, nz);
      addNormal(bo, nx, ny, nz);
      addNormal(co, nx, ny, nz);
      addNormal(dO, nx, ny, nz);
    }
  }

  function addNormal(o: number, nx: number, ny: number, nz: number) {
    vertexNormal[o] += nx;
    vertexNormal[o + 1] += ny;
    vertexNormal[o + 2] += nz;
  }

  const bright = document.createElement('canvas');
  const brightCtx = bright.getContext('2d');
  const blur = document.createElement('canvas');
  const blurCtx = blur.getContext('2d');

  let mode: ClothMode = 'xpbd';
  let frameCount = 0;
  let lastStats = 0;

  function resize() {
    const rect = canvas.getBoundingClientRect();
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = Math.max(1, Math.round(rect.width * dpr));
    height = Math.max(1, Math.round(rect.height * dpr));
    canvas.width = width;
    canvas.height = height;
    focal = 1.6 * Math.min(width, height * 1.35);
    bright.width = Math.max(1, Math.round(width / 6));
    bright.height = Math.max(1, Math.round(height / 6));
    blur.width = Math.max(1, Math.round(width / 18));
    blur.height = Math.max(1, Math.round(height / 18));
    requestFrame();
  }

  function render() {
    project();
    const g = context;
    g.globalCompositeOperation = 'source-over';
    g.globalAlpha = 1;
    g.fillStyle = ground;
    g.fillRect(0, 0, width, height);

    for (let q = 0; q < QUADS; q++) {
      const i = q % (COLS - 1);
      const j = (q / (COLS - 1)) | 0;
      const a = j * COLS + i;
      quadDepth[q] = depth[a] + depth[a + 1] + depth[a + COLS] + depth[a + COLS + 1];
    }
    order.sort((x, y) => quadDepth[y] - quadDepth[x]);

    const doBloom = mode === 'bloom' && brightCtx && blurCtx;
    if (doBloom) {
      brightCtx.globalCompositeOperation = 'source-over';
      brightCtx.fillStyle = '#000';
      brightCtx.fillRect(0, 0, bright.width, bright.height);
    }

    let brightCount = 0;
    const bs = bright.width / width;
    const snowMode = mode === 'snow';
    if (snowMode) {
      smoothNormals();
      frost.beginDraw(focal);
    }

    for (let n = 0; n < QUADS; n++) {
      const q = order[n];
      const i = q % (COLS - 1);
      const j = (q / (COLS - 1)) | 0;
      const a = j * COLS + i;
      const b = a + 1;
      const c = a + COLS + 1;
      const d = a + COLS;

      // Frost particles farther than this quad go first, in painter's order.
      if (snowMode) frost.drawParticles(context, quadDepth[q] / 4);

      const ao = a * 3;
      let nx: number;
      let ny: number;
      let nz: number;
      if (snowMode) {
        // Normals smoothed over neighbouring quads: frost shades the folds,
        // not the solver's grid-scale ripple.
        nx = vertexNormal[ao] + vertexNormal[b * 3] + vertexNormal[c * 3] + vertexNormal[d * 3];
        ny =
          vertexNormal[ao + 1] +
          vertexNormal[b * 3 + 1] +
          vertexNormal[c * 3 + 1] +
          vertexNormal[d * 3 + 1];
        nz =
          vertexNormal[ao + 2] +
          vertexNormal[b * 3 + 2] +
          vertexNormal[c * 3 + 2] +
          vertexNormal[d * 3 + 2];
      } else {
        const ux = pos[b * 3] - pos[ao];
        const uy = pos[b * 3 + 1] - pos[ao + 1];
        const uz = pos[b * 3 + 2] - pos[ao + 2];
        const vx = pos[d * 3] - pos[ao];
        const vy = pos[d * 3 + 1] - pos[ao + 1];
        const vz = pos[d * 3 + 2] - pos[ao + 2];
        nx = uy * vz - uz * vy;
        ny = uz * vx - ux * vz;
        nz = ux * vy - uy * vx;
      }
      const nl = Math.hypot(nx, ny, nz) || 1;
      nx /= nl;
      ny /= nl;
      nz /= nl;

      const cxw = (pos[ao] + pos[c * 3]) / 2;
      const cyw = (pos[ao + 1] + pos[c * 3 + 1]) / 2;
      const czw = (pos[ao + 2] + pos[c * 3 + 2]) / 2;
      let vdx = camPos[0] - cxw;
      let vdy = camPos[1] - cyw;
      let vdz = camPos[2] - czw;
      const vl = Math.hypot(vdx, vdy, vdz) || 1;
      vdx /= vl;
      vdy /= vl;
      vdz /= vl;

      const front = nx * vdx + ny * vdy + nz * vdz >= 0;
      if (!front) {
        nx = -nx;
        ny = -ny;
        nz = -nz;
      }

      const lambert = Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]);
      const shade = 0.34 + 0.66 * lambert;
      let r = (front ? 236 : 150) * shade;
      let gr = (front ? 240 : 158) * shade;
      let bl = (front ? 244 : 168) * shade;

      // Half vector between light and eye: bloom's highlight, frost's glints.
      let hx = 0;
      let hy = 0;
      let hz = 0;
      if (mode === 'bloom' || snowMode) {
        hx = LIGHT[0] + vdx;
        hy = LIGHT[1] + vdy;
        hz = LIGHT[2] + vdz;
        const hl = Math.hypot(hx, hy, hz) || 1;
        hx /= hl;
        hy /= hl;
        hz /= hl;
      }

      if (snowMode) {
        // Cold fabric under rime, with snow settled on faces that point up.
        frost.tint(q, front, lambert, ny, nx * hx + ny * hy + nz * hz, tinted);
        r = tinted[0];
        gr = tinted[1];
        bl = tinted[2];
      }

      let spec = 0;
      if (mode === 'bloom') {
        spec = Math.pow(Math.max(0, nx * hx + ny * hy + nz * hz), 48);
        r = r * 0.62 + spec * 255;
        gr = gr * 0.62 + spec * 255;
        bl = bl * 0.62 + spec * 255;
      }

      context.fillStyle = `rgb(${r | 0},${gr | 0},${bl | 0})`;
      context.beginPath();
      context.moveTo(sx[a], sy2[a]);
      context.lineTo(sx[b], sy2[b]);
      context.lineTo(sx[c], sy2[c]);
      context.lineTo(sx[d], sy2[d]);
      context.closePath();
      context.fill();
      // Hairline in the fill colour hides anti-aliasing seams between quads.
      context.strokeStyle = context.fillStyle;
      context.lineWidth = 1;
      context.stroke();

      if (snowMode) frost.drawCrystals(context, q, nx, ny, nz, hx, hy, hz, lambert);

      if (doBloom && spec > 0.3) {
        brightCount++;
        const k = Math.min(1, (spec - 0.3) / 0.7);
        brightCtx.fillStyle = `rgba(244,247,238,${k})`;
        brightCtx.beginPath();
        brightCtx.moveTo(sx[a] * bs, sy2[a] * bs);
        brightCtx.lineTo(sx[b] * bs, sy2[b] * bs);
        brightCtx.lineTo(sx[c] * bs, sy2[c] * bs);
        brightCtx.lineTo(sx[d] * bs, sy2[d] * bs);
        brightCtx.closePath();
        brightCtx.fill();
      }
    }
    if (snowMode) {
      frost.drawParticles(context, -Infinity);
      frost.drawGlints(context);
    }

    let maxStrain = 0;
    for (let cIdx = 0; cIdx < constraintCount; cIdx++) {
      if (kinds[cIdx] !== 0) continue;
      const a = pairs[cIdx * 2] * 3;
      const b = pairs[cIdx * 2 + 1] * 3;
      const len = Math.hypot(pos[b] - pos[a], pos[b + 1] - pos[a + 1], pos[b + 2] - pos[a + 2]);
      // Cloth only resists stretching; compression is slack, not strain.
      const strain = Math.max(0, len - restLength[cIdx]) / restLength[cIdx];
      if (strain > maxStrain) maxStrain = strain;
      if (mode === 'xpbd' && strain > 0.004) {
        const ia = pairs[cIdx * 2];
        const ib = pairs[cIdx * 2 + 1];
        context.strokeStyle = `rgba(255,255,255,${Math.min(0.95, strain * 60)})`;
        context.lineWidth = dpr;
        context.beginPath();
        context.moveTo(sx[ia], sy2[ia]);
        context.lineTo(sx[ib], sy2[ib]);
        context.stroke();
      }
    }

    if (doBloom) {
      // Downsample twice and back up: a cheap separable-ish blur at reduced
      // resolution, then additive composition over the scene.
      blurCtx.imageSmoothingEnabled = true;
      blurCtx.clearRect(0, 0, blur.width, blur.height);
      blurCtx.drawImage(bright, 0, 0, blur.width, blur.height);
      brightCtx.globalCompositeOperation = 'lighter';
      brightCtx.drawImage(blur, 0, 0, bright.width, bright.height);
      context.imageSmoothingEnabled = true;
      context.globalCompositeOperation = 'lighter';
      context.globalAlpha = 0.85;
      context.drawImage(bright, 0, 0, width, height);
      context.globalAlpha = 0.6;
      context.drawImage(blur, 0, 0, width, height);
      context.globalCompositeOperation = 'source-over';
      context.globalAlpha = 1;
    }

    let meanError = 0;
    let maxError = 0;
    if (mode === 'ik' && hasReference) {
      const ref = new Float32Array(3);
      for (const k of IK_JOINTS) {
        const o = k * 3;
        ref[0] = rest0[o];
        ref[1] = rest0[o + 1];
        ref[2] = rest0[o + 2];
        const err = Math.hypot(pos[o] - ref[0], pos[o + 1] - ref[1], pos[o + 2] - ref[2]);
        meanError += err;
        if (err > maxError) maxError = err;

        projectTo(ref[0], ref[1], ref[2], projected);
        const rx = projected[0];
        const ry = projected[1];
        context.strokeStyle = 'rgba(255,255,255,0.55)';
        context.lineWidth = 1.5 * dpr;
        context.beginPath();
        context.arc(rx, ry, 5 * dpr, 0, Math.PI * 2);
        context.stroke();
        context.beginPath();
        context.moveTo(rx, ry);
        context.lineTo(sx[k], sy2[k]);
        context.stroke();
        context.fillStyle = '#ffffff';
        context.beginPath();
        context.arc(sx[k], sy2[k], 3 * dpr, 0, Math.PI * 2);
        context.fill();
      }
      meanError /= IK_JOINTS.length;
    }

    // Pins and the grabbed particle.
    context.fillStyle = 'rgba(255,255,255,0.8)';
    for (const p of PINS) context.fillRect(sx[p] - 3 * dpr, sy2[p] - 3 * dpr, 6 * dpr, 6 * dpr);
    if (grabbed >= 0) {
      context.fillStyle = accent;
      context.beginPath();
      context.arc(sx[grabbed], sy2[grabbed], 6 * dpr, 0, Math.PI * 2);
      context.fill();
    }

    const now = performance.now();
    if (options.onStats && now - lastStats > 200) {
      lastStats = now;
      let value = 0;
      let secondary = maxStrain * 100;
      if (mode === 'xpbd') value = maxStrain * 100;
      if (mode === 'snow') {
        value = frost.coverage() * 100;
        secondary = frost.airborne();
      }
      if (mode === 'bloom') value = (brightCount / QUADS) * 100;
      if (mode === 'ik') {
        value = meanError * 1000;
        secondary = maxError * 1000;
      }
      options.onStats({ mode, value, secondary });
    }
  }

  // --- Loop -----------------------------------------------------------------

  let raf = 0;
  let visible = true;
  let last = performance.now();
  let accumulator = 0;
  let destroyed = false;

  function awake(): boolean {
    if (!options.reducedMotion) return true;
    // Frost keeps stepping until its scars have grown back and snow settles.
    return grabbed >= 0 || kineticEnergy() > 1e-5 || (mode === 'snow' && frost.busy());
  }

  function frame(now: number) {
    raf = 0;
    if (destroyed) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const simulate = awake();
    if (simulate) {
      accumulator += dt;
      let steps = 0;
      while (accumulator >= FRAME_DT && steps < 3) {
        simulateFrame();
        accumulator -= FRAME_DT;
        steps++;
      }
      if (steps === 3) accumulator = 0;
    }
    render();
    if (simulate) requestFrame();
  }

  function requestFrame() {
    if (raf || !visible || destroyed || document.hidden) return;
    last = performance.now();
    raf = requestAnimationFrame(frame);
  }

  if (options.reducedMotion) {
    // Settle offline so the first frame is already at rest.
    for (let f = 0; f < 420; f++) simulateFrame();
    for (let k = 0; k < N * 3; k++) vel[k] = 0;
    captureReference();
  }

  // --- Input ----------------------------------------------------------------

  function pointerPosition(e: PointerEvent): [number, number] {
    const rect = canvas.getBoundingClientRect();
    return [(e.clientX - rect.left) * dpr, (e.clientY - rect.top) * dpr];
  }

  function onDown(e: PointerEvent) {
    project();
    const [px, py] = pointerPosition(e);
    let best = -1;
    let bestDist = (e.pointerType === 'mouse' ? 36 : 56) * dpr;
    for (let k = 0; k < N; k++) {
      if (invMass[k] === 0) continue;
      const dd = Math.hypot(sx[k] - px, sy2[k] - py);
      if (dd < bestDist) {
        bestDist = dd;
        best = k;
      }
    }
    if (best < 0) return;
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    grabbed = best;
    grabDepth = depth[best];
    if (mode === 'snow') frost.touch(best);
    const o = best * 3;
    grabTarget[0] = pos[o];
    grabTarget[1] = pos[o + 1];
    grabTarget[2] = pos[o + 2];
    canvas.dataset.dragging = '';
    requestFrame();
  }

  function onMove(e: PointerEvent) {
    if (grabbed < 0) return;
    const [px, py] = pointerPosition(e);
    const target = unproject(px, py, grabDepth);
    // Keep the target within what the cloth can physically reach from every
    // pin, so a fast or far drag cannot overstretch and fold the mesh.
    for (let pass = 0; pass < 2; pass++) {
      for (const pin of PINS) {
        const po = pin * 3;
        const go = grabbed * 3;
        const reach =
          GRAB_REACH *
          Math.hypot(
            restFlat[go] - restFlat[po],
            restFlat[go + 1] - restFlat[po + 1],
            restFlat[go + 2] - restFlat[po + 2],
          );
        const dx = target[0] - pos[po];
        const dy = target[1] - pos[po + 1];
        const dz = target[2] - pos[po + 2];
        const len = Math.hypot(dx, dy, dz);
        if (len > reach && len > 0) {
          const s = reach / len;
          target[0] = pos[po] + dx * s;
          target[1] = pos[po + 1] + dy * s;
          target[2] = pos[po + 2] + dz * s;
        }
      }
    }
    grabTarget[0] = target[0];
    grabTarget[1] = target[1];
    grabTarget[2] = target[2];
    requestFrame();
  }

  function onUp() {
    if (grabbed < 0) return;
    grabbed = -1;
    delete canvas.dataset.dragging;
    requestFrame();
  }

  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('pointermove', onMove);
  canvas.addEventListener('pointerup', onUp);
  canvas.addEventListener('pointercancel', onUp);

  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);

  const intersection = new IntersectionObserver((entries) => {
    visible = entries.some((entry) => entry.isIntersecting);
    if (visible) requestFrame();
  });
  intersection.observe(canvas);

  function onVisibility() {
    if (!document.hidden) requestFrame();
  }
  document.addEventListener('visibilitychange', onVisibility);

  resize();

  return {
    setMode(next) {
      if (next === mode) return;
      mode = next;
      if (mode === 'snow') frost.reset();
      requestFrame();
    },
    destroy() {
      destroyed = true;
      if (raf) cancelAnimationFrame(raf);
      resizeObserver.disconnect();
      intersection.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      canvas.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('pointermove', onMove);
      canvas.removeEventListener('pointerup', onUp);
      canvas.removeEventListener('pointercancel', onUp);
    },
  };
}
