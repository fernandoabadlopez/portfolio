// The idea that rides the line: a mesh the stations work on. It starts as a
// rough lump of clay; the bloom station lights it, the cloth polishes it
// smooth, the IK station marks it up for capture, and the terrain station
// shapes it into a small world. Every stage is a blend, so scrolling back
// undoes it.

import { R, clamp, lerp, mix3, type Rgb } from './kit';
import { vec, type Vec3 } from './sim';

export interface Mold {
  light: number; // bloom: clay → lit lime
  polish: number; // cloth: facets → smooth, glossy
  mark: number; // IK: capture markers
  shape: number; // terrain: a small world
}

const CLAY: Rgb = [104, 100, 96];
const LIME: Rgb = [198, 244, 50];
const SEA: Rgb = [38, 86, 132];
const SHORE: Rgb = [196, 186, 132];
const GRASS: Rgb = [84, 132, 64];
const ROCK: Rgb = [116, 102, 88];
const SNOW: Rgb = [236, 240, 242];

// An icosphere, subdivided three times: 642 vertices, 1280 faces.
function icosphere(levels: number) {
  const t = (1 + Math.sqrt(5)) / 2;
  const v: Vec3[] = [
    [-1, t, 0],
    [1, t, 0],
    [-1, -t, 0],
    [1, -t, 0],
    [0, -1, t],
    [0, 1, t],
    [0, -1, -t],
    [0, 1, -t],
    [t, 0, -1],
    [t, 0, 1],
    [-t, 0, -1],
    [-t, 0, 1],
  ].map((p) => vec.norm(p as Vec3));
  let f: [number, number, number][] = [
    [0, 11, 5],
    [0, 5, 1],
    [0, 1, 7],
    [0, 7, 10],
    [0, 10, 11],
    [1, 5, 9],
    [5, 11, 4],
    [11, 10, 2],
    [10, 7, 6],
    [7, 1, 8],
    [3, 9, 4],
    [3, 4, 2],
    [3, 2, 6],
    [3, 6, 8],
    [3, 8, 9],
    [4, 9, 5],
    [2, 4, 11],
    [6, 2, 10],
    [8, 6, 7],
    [9, 8, 1],
  ];
  for (let l = 0; l < levels; l++) {
    const mid = new Map<string, number>();
    const m = (a: number, b: number) => {
      const k = a < b ? `${a},${b}` : `${b},${a}`;
      let i = mid.get(k);
      if (i === undefined) {
        i = v.length;
        v.push(vec.norm(vec.mul(vec.add(v[a], v[b]), 0.5)));
        mid.set(k, i);
      }
      return i;
    };
    const g: typeof f = [];
    for (const [a, b, c] of f) {
      const ab = m(a, b),
        bc = m(b, c),
        ca = m(c, a);
      g.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
    }
    f = g;
  }
  // Wind every face outward.
  f = f.map(([a, b, c]) => {
    const n = vec.cross(vec.sub(v[b], v[a]), vec.sub(v[c], v[a]));
    return vec.dot(n, v[a]) < 0 ? [a, c, b] : [a, b, c];
  });
  return { v, f };
}

// A smooth field on the sphere: a few seeded waves summed.
function field(seed: number, waves: number, f0: number, f1: number) {
  let s = seed;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const ws = Array.from({ length: waves }, (_, i) => {
    const d = vec.norm([rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1]);
    const k = lerp(f0, f1, i / Math.max(1, waves - 1));
    return { d, k, ph: rnd() * Math.PI * 2, a: 1 / Math.sqrt(k) };
  });
  const norm = ws.reduce((a, w) => a + w.a, 0);
  return (p: Vec3) =>
    ws.reduce((a, w) => a + w.a * Math.sin(w.k * vec.dot(p, w.d) + w.ph), 0) / norm;
}

export function idea() {
  const { v, f } = icosphere(3);
  const lump = field(11, 7, 1.6, 4.2);
  const land = field(29, 14, 2.2, 11);
  const rough = v.map((d) => lump(d));
  const height = v.map((d) => land(d));
  // Capture markers: six points spread over the sphere.
  const markers: Vec3[] = [
    [0.2, 0.95, 0.25],
    [0.9, 0.2, 0.4],
    [-0.85, 0.3, 0.42],
    [0.1, -0.4, 0.9],
    [-0.3, -0.9, -0.3],
    [0.5, 0.1, -0.86],
  ].map((p) => vec.norm(p as Vec3));
  const SEA_LEVEL = 0.02;

  const pos: Vec3[] = v.map(() => [0, 0, 0]);
  const order: { z: number; i: number; c: Rgb; s: Vec3[] }[] = [];

  /** Where a surface direction sits, rolled and in the world. */
  const radius = (i: number, m: Mold) => {
    const h = Math.max(height[i], SEA_LEVEL);
    return R * (1 + 0.3 * rough[i] * (1 - m.polish) + 0.24 * m.shape * h - 0.03 * m.shape);
  };

  return {
    /**
     * Paints the idea centred at c, rolled by the angle a about z. P projects,
     * eye is the camera, key is the light direction, lamp an optional nearby
     * light, emissive whether to write the glow buffer.
     */
    draw(
      ctx: CanvasRenderingContext2D,
      c: Vec3,
      a: number,
      m: Mold,
      P: (p: Vec3) => Vec3,
      eye: Vec3,
      key: Vec3,
      lamp: { pos: Vec3; k: number } | null,
      sq = 1,
    ) {
      const ca = Math.cos(a),
        sa = Math.sin(a);
      const roll = (d: Vec3): Vec3 => [d[0] * ca - d[1] * sa, d[0] * sa + d[1] * ca, d[2]];
      for (let i = 0; i < v.length; i++) {
        const r = radius(i, m);
        const d = roll(v[i]);
        // Squash about the contact point, keeping the volume.
        const w = 1 / Math.sqrt(sq);
        pos[i] = [c[0] + d[0] * r * w, c[1] - R * (1 - sq) + d[1] * r * sq, c[2] + d[2] * r * w];
      }
      order.length = 0;
      const smoothN = m.polish * (1 - 0.8 * m.shape);
      // The ignition: a flash while the light comes on, then a lit lime.
      const flash = Math.sin(Math.PI * clamp(m.light)) * 0.55;
      for (let k = 0; k < f.length; k++) {
        const [i0, i1, i2] = f[k];
        const p0 = pos[i0],
          p1 = pos[i1],
          p2 = pos[i2];
        const cen: Vec3 = [
          (p0[0] + p1[0] + p2[0]) / 3,
          (p0[1] + p1[1] + p2[1]) / 3,
          (p0[2] + p1[2] + p2[2]) / 3,
        ];
        const toEye = vec.sub(eye, cen);
        const nf = vec.norm(vec.cross(vec.sub(p1, p0), vec.sub(p2, p0)));
        if (vec.dot(nf, toEye) <= 0) continue;
        const nr = vec.norm(vec.sub(cen, c));
        const n = vec.norm(vec.add(vec.mul(nf, 1 - smoothN), vec.mul(nr, smoothN)));
        // Colour: clay, lit lime, then land by height.
        const h = (height[i0] + height[i1] + height[i2]) / 3;
        let base = mix3(CLAY, LIME, clamp(m.light));
        if (m.shape > 0) {
          const ground: Rgb =
            h <= SEA_LEVEL ? SEA : h < 0.06 ? SHORE : h < 0.22 ? GRASS : h < 0.34 ? ROCK : SNOW;
          base = mix3(base, ground, m.shape);
        }
        // Light: ambient, a key from the hall, a nearby lamp, a gloss.
        let k1 = 0.28 + 0.62 * Math.max(0, vec.dot(n, key));
        let warm = 0;
        if (lamp && lamp.k > 0.01) {
          const L = vec.norm(vec.sub(lamp.pos, cen));
          warm = lamp.k * Math.max(0, vec.dot(n, L));
        }
        k1 += flash;
        const H = vec.norm(vec.add(key, vec.norm(toEye)));
        const gloss = (0.15 + 0.85 * m.polish) * (1 - 0.6 * m.shape);
        const spec = Math.pow(Math.max(0, vec.dot(n, H)), 10 + 70 * m.polish) * gloss;
        const col: Rgb = [
          Math.min(255, base[0] * k1 + warm * 120 + spec * 255),
          Math.min(255, base[1] * k1 + warm * 90 + spec * 255),
          Math.min(255, base[2] * k1 + warm * 50 + spec * 245),
        ];
        const s0 = P(p0),
          s1 = P(p1),
          s2 = P(p2);
        order.push({ z: s0[2] + s1[2] + s2[2], i: k, c: col, s: [s0, s1, s2] });
      }
      order.sort((x, y) => y.z - x.z);
      ctx.lineJoin = 'round';
      ctx.lineWidth = 0.6;
      for (const o of order) {
        const [s0, s1, s2] = o.s;
        const fill = `rgb(${o.c[0] | 0} ${o.c[1] | 0} ${o.c[2] | 0})`;
        ctx.beginPath();
        ctx.moveTo(s0[0], s0[1]);
        ctx.lineTo(s1[0], s1[1]);
        ctx.lineTo(s2[0], s2[1]);
        ctx.closePath();
        ctx.fillStyle = fill;
        ctx.strokeStyle = fill;
        ctx.fill();
        ctx.stroke();
      }
      // Capture markers, one by one, retro-reflective.
      if (m.mark > 0.01) {
        const fade = 1 - m.shape;
        markers.forEach((d0, j) => {
          const on = clamp(m.mark * markers.length - j);
          if (on <= 0) return;
          const d = roll(d0);
          const q: Vec3 = [c[0] + d[0] * R * 1.06, c[1] + d[1] * R * 1.06, c[2] + d[2] * R * 1.06];
          if (vec.dot(d, vec.sub(eye, q)) <= 0) return;
          const s = P(q);
          const s1 = P([q[0] + R * 0.09, q[1], q[2]]);
          const rr = Math.abs(s1[0] - s[0]) * (0.6 + 0.4 * on);
          ctx.beginPath();
          ctx.arc(s[0], s[1], rr * 1.9, 0, Math.PI * 2);
          ctx.strokeStyle = `rgb(198 244 50 / ${0.8 * on * fade})`;
          ctx.lineWidth = Math.max(1, rr * 0.35);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(s[0], s[1], rr, 0, Math.PI * 2);
          ctx.fillStyle = `rgb(246 248 244 / ${on * fade})`;
          ctx.fill();
        });
      }
    },
  };
}
