// Small physics kit for the home factory: vectors, a damped spring, a pinhole
// camera and an XPBD cloth (distance constraints with compliance, a sphere
// collider with friction and a floor).

export type Vec3 = [number, number, number];

export const vec = {
  add: (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  sub: (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  mul: (a: Vec3, s: number): Vec3 => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a: Vec3, b: Vec3): Vec3 => [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ],
  len: (a: Vec3) => Math.hypot(a[0], a[1], a[2]),
  norm: (a: Vec3): Vec3 => {
    const l = Math.hypot(a[0], a[1], a[2]) || 1;
    return [a[0] / l, a[1] / l, a[2] / l];
  },
};

/** A mass on a spring with viscous damping, sub-stepped semi-implicitly. */
export class Spring {
  x: number;
  v = 0;
  target: number;
  constructor(
    public stiffness = 180,
    public damping = 22,
    value = 0,
  ) {
    this.x = value;
    this.target = value;
  }
  step(dt: number) {
    const n = Math.max(1, Math.ceil(dt / (1 / 240)));
    const h = dt / n;
    for (let i = 0; i < n; i++) {
      this.v += (-this.stiffness * (this.x - this.target) - this.damping * this.v) * h;
      this.x += this.v * h;
    }
    return this.x;
  }
  snap(value: number) {
    this.x = this.target = value;
    this.v = 0;
  }
}

/** A pinhole camera looking at a target, y up. */
export class Camera {
  position: Vec3;
  target: Vec3;
  fov: number;
  cx = 0;
  cy = 0;
  focal = 1;
  private f: Vec3 = [0, 0, -1];
  private r: Vec3 = [1, 0, 0];
  private u: Vec3 = [0, 1, 0];
  constructor(position: Vec3, target: Vec3, fov = 34) {
    this.position = position;
    this.target = target;
    this.fov = fov;
    this.update();
  }
  update() {
    this.f = vec.norm(vec.sub(this.target, this.position));
    this.r = vec.norm(vec.cross(this.f, [0, 1, 0]));
    this.u = vec.cross(this.r, this.f);
  }
  resize(width: number, height: number, cx: number, cy: number) {
    this.cx = cx;
    this.cy = cy;
    this.focal = height / 2 / Math.tan((this.fov * Math.PI) / 360);
  }
  /** Screen x, screen y and depth along the view direction. */
  project(p: Vec3): Vec3 {
    const d = vec.sub(p, this.position);
    const z = vec.dot(d, this.f);
    const s = this.focal / z;
    return [this.cx + vec.dot(d, this.r) * s, this.cy - vec.dot(d, this.u) * s, z];
  }
}

export interface Sphere {
  center: Vec3;
  radius: number;
  friction: number;
  /** Where the sphere was on the previous step; it sweeps from here. */
  from?: Vec3;
}

/**
 * A rectangular cloth solved with XPBD: structural and shear distance
 * constraints, each with its own compliance and a fresh lambda per substep.
 * It can also run as plain PBD, where each correction is scaled by a
 * stiffness instead, so how stiff it looks depends on the step count.
 */
export class Cloth {
  readonly n: number;
  readonly x: Float64Array;
  readonly tris: number[] = [];
  pins: number[];
  anchors: Vec3[];
  sphere: Sphere | null = null;
  floor: number | null = null;
  maxSpeed = 6;
  /** Asleep: settled and untouched, so it is not stepped and cannot shimmer. */
  asleep = false;
  mode: 'xpbd' | 'pbd' = 'xpbd';
  /** PBD stiffness per constraint type, per step. */
  stiffness: [number, number, number] = [0.01, 0.008, 0.001];
  /** A particle held by the pointer, and where it is pulled to. */
  grab = -1;
  grabTo: Vec3 = [0, 0, 0];
  private still = 0;
  private idle = 0;
  private p: Float64Array;
  private v: Float64Array;
  private w: Float64Array;
  private c: number[] = [];
  private lambda: Float64Array;

  constructor(
    readonly cols: number,
    readonly rows: number,
    width: number,
    height: number,
    origin: Vec3,
    pins: number[],
    // Bending stays soft: stiffer skip-one links fight the stiff structure
    // and the cloth never comes to rest.
    private compliance: [number, number, number] = [1e-8, 2e-6, 1e-2],
    private damping = 0.8,
    public substeps = 10,
    mass = 0.25,
  ) {
    const n = (this.n = cols * rows);
    this.x = new Float64Array(n * 3);
    this.p = new Float64Array(n * 3);
    this.v = new Float64Array(n * 3);
    this.w = new Float64Array(n).fill(n / mass);
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const k = (j * cols + i) * 3;
        this.x[k] = origin[0] + (i / (cols - 1)) * width;
        this.x[k + 1] = origin[1] - (j / (rows - 1)) * height;
        this.x[k + 2] = origin[2] + Math.sin(i * 0.9) * 0.004;
      }
    }
    this.pins = pins;
    for (const i of pins) this.w[i] = 0;
    this.anchors = pins.map((i) => this.at(i));
    const link = (i: number, j: number, type: number) => {
      const d = vec.len(vec.sub(this.at(i), this.at(j)));
      this.c.push(i, j, d, type);
    };
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const a = j * cols + i;
        if (i < cols - 1) link(a, a + 1, 0);
        if (j < rows - 1) link(a, a + cols, 0);
        // Bending: skip one particle, so folds round off instead of creasing.
        if (i < cols - 2) link(a, a + 2, 2);
        if (j < rows - 2) link(a, a + 2 * cols, 2);
        if (i < cols - 1 && j < rows - 1) {
          link(a, a + cols + 1, 1);
          link(a + 1, a + cols, 1);
          this.tris.push(a, a + 1, a + cols, a + 1, a + cols + 1, a + cols);
        }
      }
    }
    this.lambda = new Float64Array(this.c.length / 4);
  }

  at(i: number): Vec3 {
    return [this.x[i * 3], this.x[i * 3 + 1], this.x[i * 3 + 2]];
  }

  wake() {
    this.asleep = false;
    this.still = 0;
    this.idle = 0;
  }

  /** Moves every particle (and the anchors) through a rigid remap. */
  remap(fn: (p: Vec3) => Vec3) {
    for (let i = 0; i < this.n; i++) {
      const [a, b, c] = fn(this.at(i));
      this.x[i * 3] = a;
      this.x[i * 3 + 1] = b;
      this.x[i * 3 + 2] = c;
    }
    this.anchors = this.pins.map((i) => this.at(i));
  }

  step(dt: number) {
    // Two callbacks on one timestamp would divide by zero below.
    if (!(dt > 0)) return;
    dt = Math.min(dt, 1 / 30);
    const h = dt / this.substeps;
    const { x, p, v, w, c } = this;
    // A moving sphere that reaches it wakes it. A ball resting against it does
    // not: once the cloth has settled around it, it sleeps.
    const sp = this.sphere;
    const moved =
      sp && sp.from
        ? Math.hypot(
            sp.center[0] - sp.from[0],
            sp.center[1] - sp.from[1],
            sp.center[2] - sp.from[2],
          ) > 1e-4
        : false;
    if (this.sphere && moved) {
      const reach = this.sphere.radius + 0.2;
      const centres = [this.sphere.center, this.sphere.from ?? this.sphere.center];
      for (let i = 0; i < this.n && this.asleep; i++) {
        const k = i * 3;
        for (const q of centres)
          if (Math.hypot(x[k] - q[0], x[k + 1] - q[1], x[k + 2] - q[2]) < reach)
            this.asleep = false;
      }
    }
    if (this.grab >= 0) this.wake();
    this.idle = moved || this.grab >= 0 ? 0 : this.idle + dt;
    if (this.asleep) return;
    const held = this.grab;
    const heldW = held >= 0 ? w[held] : 0;
    if (held >= 0) w[held] = 0;
    const damp = Math.max(0, 1 - this.damping * h);
    for (let s = 0; s < this.substeps; s++) {
      for (let i = 0; i < this.n; i++) {
        if (w[i] === 0) continue;
        const k = i * 3;
        v[k + 1] -= 9.81 * h;
        v[k] *= damp;
        v[k + 1] *= damp;
        v[k + 2] *= damp;
        p[k] = x[k];
        p[k + 1] = x[k + 1];
        p[k + 2] = x[k + 2];
        x[k] += v[k] * h;
        x[k + 1] += v[k + 1] * h;
        x[k + 2] += v[k + 2] * h;
      }
      this.pins.forEach((i, n) => {
        const k = i * 3;
        [x[k], x[k + 1], x[k + 2]] = this.anchors[n];
        p[k] = x[k];
        p[k + 1] = x[k + 1];
        p[k + 2] = x[k + 2];
      });
      if (held >= 0) {
        // The held particle eases to the pointer over the substeps.
        const k = held * 3;
        const f = 1 / (this.substeps - s);
        for (let d = 0; d < 3; d++) x[k + d] += (this.grabTo[d] - x[k + d]) * f;
      }
      this.lambda.fill(0);
      for (let q = 0; q < c.length; q += 4) {
        const i = c[q],
          j = c[q + 1],
          rest = c[q + 2];
        const wi = w[i],
          wj = w[j];
        if (wi + wj === 0) continue;
        const ki = i * 3,
          kj = j * 3;
        const dx = x[ki] - x[kj],
          dy = x[ki + 1] - x[kj + 1],
          dz = x[ki + 2] - x[kj + 2];
        const len = Math.hypot(dx, dy, dz) || 1e-9;
        let dl: number;
        if (this.mode === 'pbd') dl = (-(len - rest) / (wi + wj)) * this.stiffness[c[q + 3]];
        else {
          const alpha = this.compliance[c[q + 3]] / (h * h);
          const l = q / 4;
          dl = (-(len - rest) - alpha * this.lambda[l]) / (wi + wj + alpha);
          this.lambda[l] += dl;
        }
        const gx = (dx / len) * dl,
          gy = (dy / len) * dl,
          gz = (dz / len) * dl;
        x[ki] += gx * wi;
        x[ki + 1] += gy * wi;
        x[ki + 2] += gz * wi;
        x[kj] -= gx * wj;
        x[kj + 1] -= gy * wj;
        x[kj + 2] -= gz * wj;
      }
      if (this.sphere) {
        // The sphere sweeps across the substeps instead of jumping a whole
        // frame at once, so the cloth is pushed at the ball's own speed.
        const { radius, friction } = this.sphere;
        const to = this.sphere.center;
        const from = this.sphere.from ?? to;
        const f = (s + 1) / this.substeps;
        const center: Vec3 = [
          from[0] + (to[0] - from[0]) * f,
          from[1] + (to[1] - from[1]) * f,
          from[2] + (to[2] - from[2]) * f,
        ];
        const r = radius + 0.006;
        for (let i = 0; i < this.n; i++) {
          const k = i * 3;
          const dx = x[k] - center[0],
            dy = x[k + 1] - center[1],
            dz = x[k + 2] - center[2];
          const len = Math.hypot(dx, dy, dz);
          if (len >= r || len === 0) continue;
          x[k] = center[0] + (dx / len) * r;
          x[k + 1] = center[1] + (dy / len) * r;
          x[k + 2] = center[2] + (dz / len) * r;
          // Pushed down into the floor, a particle would be squeezed between
          // the two and buzz. Keep it on the floor and push it aside instead.
          if (this.floor !== null && x[k + 1] < this.floor) {
            const fy = this.floor - center[1];
            const need = Math.sqrt(Math.max(0, r * r - fy * fy));
            let hx = dx,
              hz = dz;
            let hl = Math.hypot(hx, hz);
            if (hl < 1e-6) {
              hx = 1;
              hz = 0;
              hl = 1;
            }
            x[k] = center[0] + (hx / hl) * need;
            x[k + 1] = this.floor;
            x[k + 2] = center[2] + (hz / hl) * need;
          }
          for (let d = 0; d < 3; d++) x[k + d] -= (x[k + d] - p[k + d]) * friction;
        }
      }
      if (this.floor !== null) {
        for (let i = 0; i < this.n; i++) {
          const k = i * 3;
          if (x[k + 1] < this.floor) {
            x[k + 1] = this.floor;
            x[k] = p[k] + (x[k] - p[k]) * 0.5;
            x[k + 2] = p[k + 2] + (x[k + 2] - p[k + 2]) * 0.5;
          }
        }
      }
      for (let i = 0; i < this.n * 3; i++) v[i] = (x[i] - p[i]) / h;
    }
    // A cap on particle speed keeps a hard scroll from whipping the cloth.
    let fastest = 0;
    for (let i = 0; i < this.n; i++) {
      const k = i * 3;
      const sp = Math.hypot(v[k], v[k + 1], v[k + 2]);
      fastest = Math.max(fastest, sp);
      if (sp > this.maxSpeed) {
        const f = this.maxSpeed / sp;
        v[k] *= f;
        v[k + 1] *= f;
        v[k + 2] *= f;
      }
    }
    if (held >= 0) w[held] = heldW;
    this.still = fastest < 0.12 && held < 0 ? this.still + dt : 0;
    // Pressed against a ball that has stopped, the contact keeps a faint
    // buzz going; once the swing has died down, it sleeps where it is.
    if (this.still > 0.4 || (this.idle > 1.2 && fastest < 0.8)) {
      this.asleep = true;
      v.fill(0);
    }
  }
}
