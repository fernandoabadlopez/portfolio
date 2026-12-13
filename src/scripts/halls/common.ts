// Shared pieces of the Experiments and GPU halls: springs, scroll progress,
// the rail and the console keys.

export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const phase = (p: number, a: number, b: number) => clamp((p - a) / (b - a), 0, 1);
export const smooth = (t: number) => t * t * (3 - 2 * t);

export const prefersReduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * A damped spring chasing a target: mass 1, stiffness k, damping ratio z,
 * with a speed cap so a hard flick of the wheel never yanks it.
 */
export class Follower {
  v = 0;
  target: number;
  constructor(
    public x: number,
    private k = 60,
    private z = 1,
    private cap = Infinity,
  ) {
    this.target = x;
  }
  step(dt: number, snap = false): number {
    if (snap) {
      this.x = this.target;
      this.v = 0;
      return this.x;
    }
    const c = 2 * this.z * Math.sqrt(this.k);
    const n = Math.ceil(Math.min(dt, 1 / 30) / (1 / 240));
    const h = Math.min(dt, 1 / 30) / n;
    for (let i = 0; i < n; i++) {
      this.v += (this.k * (this.target - this.x) - c * this.v) * h;
      this.v = clamp(this.v, -this.cap, this.cap);
      this.x += this.v * h;
    }
    return this.x;
  }
}

/** Scroll progress 0..1 through a tall track element. */
export function progress(track: HTMLElement): number {
  const r = track.getBoundingClientRect();
  return clamp(-r.top / Math.max(1, r.height - innerHeight), 0, 1);
}

export function scrollToProgress(track: HTMLElement, p: number, reduced: boolean) {
  const top = track.getBoundingClientRect().top + scrollY;
  scrollTo({
    top: top + p * (track.offsetHeight - innerHeight),
    behavior: reduced ? 'auto' : 'smooth',
  });
}

/** Marks the rail: the current stop lit, the ones behind it done. */
/** How far into the current stop the scroll is, drawn along its rail part. */
export function fillRail(buttons: HTMLElement[], active: number, fill: number) {
  buttons.forEach((b, i) => {
    const f = i === active ? clamp(fill, 0, 1).toFixed(3) : '0';
    if (b.style.getPropertyValue('--fill') !== f) b.style.setProperty('--fill', f);
  });
}

export function setRail(buttons: HTMLElement[], active: number) {
  buttons.forEach((b, i) => {
    b.classList.toggle('is-on', i === active);
    b.classList.toggle('is-done', i < active);
    if (i === active) b.setAttribute('aria-current', 'step');
    else b.removeAttribute('aria-current');
  });
}

export interface KeyEntry {
  at: number;
  text: string;
  off?: boolean;
}

interface Part {
  key: string | null;
  label: string;
  add: boolean;
}
interface Slot {
  chip: HTMLElement;
  label: HTMLElement;
  text: string;
}
interface Console {
  entries: { at: number; parts: Part[] }[];
  slots: Map<string, Slot>;
  on: number;
}

const slotId = (p: Part) => p.key ?? `text:${p.label}`;

/**
 * The console has one cap per real key. A key that cycles through modes
 * ([S] gouraud, [S] flat, [S] phong…) is one cap whose label changes each
 * time it is pressed; "[C] + colour map" adds to what is already on.
 * Entries without a key ("local light") are the starting state, a plain label.
 */
export function buildConsole(list: HTMLElement, keys: KeyEntry[]): Console {
  list.replaceChildren();
  const entries = keys.map((k) => ({
    at: k.at,
    parts: k.text.split(' · ').map((part): Part => {
      const m = part.match(/^\[([^\]]+)\]\s*(.*)$/);
      const raw = m ? m[2] : part;
      return { key: m ? m[1] : null, label: raw.replace(/^\+\s*/, ''), add: /^\+/.test(raw) };
    }),
  }));
  const slots = new Map<string, Slot>();
  for (const e of entries)
    for (const pt of e.parts) {
      const id = slotId(pt);
      if (slots.has(id)) continue;
      const chip = document.createElement('span');
      chip.className = 'hall-key';
      if (pt.key) {
        const cap = document.createElement('b');
        cap.textContent = pt.key;
        chip.append(cap);
      }
      const label = document.createElement('span');
      label.className = 'hall-key-label';
      label.textContent = pt.label;
      chip.append(label);
      list.append(chip);
      slots.set(id, { chip, label, text: pt.label });
    }
  return { entries, slots, on: -2 };
}

/** Lights the caps the capture has pressed by time t. */
export function syncConsole(c: Console, t: number, reduced: boolean) {
  let on = -1;
  c.entries.forEach((e, i) => {
    if (t >= e.at) on = i;
  });
  if (on === c.on) return;
  const first = c.on === -2;
  c.on = on;
  // Each cap shows the label of the last time it was pressed.
  c.slots.forEach((s, id) => {
    let text: string | null = null;
    for (let i = 0; i <= on; i++)
      for (const pt of c.entries[i].parts) if (slotId(pt) === id) text = pt.label;
    if (text === null)
      for (const e of c.entries)
        for (const pt of e.parts) if (text === null && slotId(pt) === id) text = pt.label;
    if (text !== null && text !== s.text) {
      s.text = text;
      s.label.textContent = text;
      if (!reduced) {
        s.label.classList.remove('is-swap');
        void s.label.offsetWidth;
        s.label.classList.add('is-swap');
      }
    }
  });
  const lit = new Set<string>();
  for (let i = on; i >= 0; i--) {
    const parts = c.entries[i].parts;
    for (const pt of parts) if (pt.key || i === on) lit.add(slotId(pt));
    if (!parts.some((pt) => pt.add)) break;
  }
  c.slots.forEach((s, id) => {
    const isOn = lit.has(id);
    s.chip.classList.toggle('is-on', isOn);
    const fresh = on >= 0 && c.entries[on].parts.some((pt) => pt.key !== null && pt.key === id);
    if (isOn && fresh && !first && !reduced) {
      s.chip.classList.remove('is-press');
      void s.chip.offsetWidth;
      s.chip.classList.add('is-press');
    }
  });
}
