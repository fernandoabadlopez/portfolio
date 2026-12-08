/**
 * The contact card on About: a trading card kept in a clear sleeve.
 *
 * A click lifts the card straight up until it clears the sleeve's mouth, then
 * carries it on an arc to rest beside the sleeve (or in front of it on narrow
 * screens). Out of the sleeve it tilts towards the pointer and turns over when
 * dragged sideways, showing its back. Another click carries it back along the
 * same path, so a click mid-flight simply reverses it.
 *
 * Text in a 3D layer is stretched from a cached raster and looks soft, so 3D is
 * used only while something moves. In the sleeve the card is plain 2D, and out
 * of it, still and face up, it takes an equivalent 2D transform. Under reduced
 * motion the card jumps between its two places, does not tilt, and snaps when
 * turned.
 */

type State = 'in' | 'out';
type Mode = 'pointer' | 'touch' | 'keys';
type HintKey = 'in' | 'inTouch' | 'inKeys' | 'out' | 'outTouch' | 'outKeys';

interface Vec {
  x: number;
  y: number;
  z: number;
}

interface Path {
  /** Rise that takes the card's bottom edge above the sleeve's mouth, px. */
  clear: number;
  /** Share of the eased progress spent on the straight lift. */
  split: number;
  /** Arc from above the mouth to the resting place out of the sleeve. */
  arc: [Vec, Vec, Vec, Vec];
  /** Card roll at rest out of the sleeve, degrees. */
  roll: number;
  /** Depth the card is lifted to, px. */
  lift: number;
  /** One em of the card's print, px. */
  em: number;
}

/**
 * Must match `perspective` on .pocket. The origin is a share of the stage's
 * box; measure() writes it onto the pocket in px.
 */
const PERSPECTIVE = 1400;
const PERSPECTIVE_ORIGIN_X = 0.5;
const PERSPECTIVE_ORIGIN_Y = 0.4;
const TRAVEL_MS = 900;
const SPIN_PER_PX = 0.5;
const SPIN_STIFFNESS = 140;
const SPIN_DAMPING = 18;
const TILT_X = 8;
const TILT_Y = 10;

let controller: AbortController | null = null;
let frameId = 0;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const smooth = (t: number) => t * t * (3 - 2 * t);
/** Frame-rate independent approach factor for an exponential follow. */
const follow = (dt: number, rate: number) => 1 - Math.exp(-dt * rate);

function bezier([a, b, c, d]: [Vec, Vec, Vec, Vec], t: number): Vec {
  const u = 1 - t;
  const w0 = u * u * u;
  const w1 = 3 * u * u * t;
  const w2 = 3 * u * t * t;
  const w3 = t * t * t;
  return {
    x: w0 * a.x + w1 * b.x + w2 * c.x + w3 * d.x,
    y: w0 * a.y + w1 * b.y + w2 * c.y + w3 * d.y,
    z: w0 * a.z + w1 * b.z + w2 * c.z + w3 * d.z,
  };
}

function arcLength(arc: [Vec, Vec, Vec, Vec]): number {
  let length = 0;
  let prev = arc[0];
  for (let i = 1; i <= 16; i++) {
    const p = bezier(arc, i / 16);
    length += Math.hypot(p.x - prev.x, p.y - prev.y, p.z - prev.z);
    prev = p;
  }
  return length;
}

/**
 * The share button opens the system share sheet with the contact file, or
 * with the page where files can't be shared, and only shows where there is a
 * share sheet. The file is fetched ahead: Safari opens the sheet only straight
 * from the tap, not after a wait.
 */
function setUpShare(button: HTMLButtonElement, signal: AbortSignal) {
  if (!('share' in navigator)) return;
  const { vcf = '', file: name = '', title = '' } = button.dataset;
  let file: File | null = null;
  if ('canShare' in navigator) {
    fetch(vcf, { signal })
      .then((res) => (res.ok ? res.blob() : null))
      .then((blob) => {
        if (!blob) return;
        const candidate = new File([blob], name, { type: 'text/vcard' });
        if (navigator.canShare({ files: [candidate] })) file = candidate;
      })
      .catch(() => {});
  }
  button.hidden = false;
  button.addEventListener(
    'click',
    () => {
      const data: ShareData = file ? { files: [file], title } : { title, url: location.href };
      navigator.share(data).catch(() => {});
    },
    { signal },
  );
}

export function initContactCard() {
  controller?.abort();
  controller = null;
  cancelAnimationFrame(frameId);

  const root = document.querySelector<HTMLElement>('[data-cardholder]');
  if (!root) return;
  const stage = root.querySelector<HTMLElement>('[data-stage]');
  const pocket = root.querySelector<HTMLElement>('[data-pocket]');
  const travel = root.querySelector<HTMLElement>('[data-travel]');
  const tilt = root.querySelector<HTMLElement>('[data-tilt]');
  const spinner = root.querySelector<HTMLElement>('[data-spin]');
  const sleeve = root.querySelector<HTMLElement>('[data-sleeve]');
  const shadow = root.querySelector<HTMLElement>('[data-shadow]');
  const toggle = root.querySelector<HTMLButtonElement>('[data-card-toggle]');
  const hint = root.querySelector<HTMLElement>('.cardholder-hint');
  const art = root.querySelector<HTMLElement>('[data-art]');
  const back = root.querySelector<HTMLElement>('.card-back');
  if (!stage || !pocket || !travel || !tilt || !spinner || !sleeve || !shadow || !toggle || !hint) {
    return;
  }

  const ac = new AbortController();
  controller = ac;
  const { signal } = ac;

  const share = root.querySelector<HTMLButtonElement>('[data-card-share]');
  if (share) setUpShare(share, signal);

  const reducedQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const fineQuery = window.matchMedia('(hover: hover) and (pointer: fine)');
  const hints = JSON.parse(hint.dataset.hints ?? '{}') as Record<HintKey, string>;

  let state: State = 'in';
  /** 0 is in the sleeve, 1 is out. */
  let progress = 0;
  let direction = 0;
  let mode: Mode = fineQuery.matches ? 'pointer' : 'touch';
  let path = measure();
  /** The card's box at rest out of the sleeve, relative to the stage. */
  let outBox: DOMRect | null = null;

  let hovering = false;
  let rise = 0;
  let riseTarget = 0;
  let tiltX = 0;
  let tiltY = 0;
  let tiltTargetX = 0;
  let tiltTargetY = 0;
  let spin = 0;
  let spinVelocity = 0;
  let spinTarget = 0;
  let drag: {
    id: number;
    x0: number;
    from: number;
    moved: boolean;
    lastX: number;
    lastT: number;
    velocity: number;
  } | null = null;
  let suppressClick = false;
  let running = false;
  let last = 0;

  function measure(): Path {
    const w = travel!.offsetWidth;
    const h = travel!.offsetHeight;
    const em = parseFloat(getComputedStyle(pocket!).fontSize);
    const clear = sleeve!.offsetHeight + 0.25 * em;
    const restLeft = pocket!.offsetLeft + travel!.offsetLeft;
    const lift = Math.min(110, w * 0.32);
    const grow = PERSPECTIVE / (PERSPECTIVE - lift);
    const needed = w * grow + 0.5 * em;
    const stageStyle = getComputedStyle(stage!);

    // Beside the sleeve if the holder is wide enough, else beside the holder
    // if its section has room, else in front of the sleeve.
    const besideSleeve = pocket!.offsetLeft + pocket!.offsetWidth + 1.75 * em;
    const insideRoom = stage!.clientWidth - parseFloat(stageStyle.paddingRight) - besideSleeve;
    const host = (root!.parentElement ?? root!).getBoundingClientRect();
    const tray = stage!.getBoundingClientRect();
    const besideHolder = stage!.offsetWidth + 1.5 * em;
    const outsideRoom = host.right - tray.left - besideHolder;
    const sideLeft = insideRoom >= needed ? besideSleeve : outsideRoom >= needed ? besideHolder : 0;

    let end: Vec;
    let roll: number;
    if (sideLeft > 0) {
      end = { x: sideLeft - restLeft + (w * (grow - 1)) / 2, y: -0.04 * h, z: lift };
      roll = 2.5;
    } else {
      // In front of the sleeve, raised only as far as the space above the
      // card allows, so it never covers a heading over the holder.
      const z = lift * 0.8;
      const restTop = pocket!.offsetTop + travel!.offsetTop;
      const origin = stage!.offsetHeight * PERSPECTIVE_ORIGIN_Y;
      const growth = (origin - restTop) * (PERSPECTIVE / (PERSPECTIVE - z) - 1);
      const free = parseFloat(stageStyle.paddingTop) - growth - 0.75 * em;
      end = { x: 0, y: -clamp(free, 0, 0.07 * h), z };
      roll = -1.5;
    }

    // The pocket holds the perspective, so its origin is the stage's, moved
    // into the pocket's own box.
    pocket!.style.perspectiveOrigin =
      `${stage!.offsetWidth * PERSPECTIVE_ORIGIN_X - pocket!.offsetLeft}px ` +
      `${stage!.offsetHeight * PERSPECTIVE_ORIGIN_Y - pocket!.offsetTop}px`;

    const arc: [Vec, Vec, Vec, Vec] = [
      { x: 0, y: -clear, z: 0 },
      // Leaves the mouth still heading up, so the lift flows into the arc.
      { x: 0, y: -clear * 1.15, z: end.z * 0.15 },
      { x: end.x, y: end.y - clear * 0.35, z: end.z },
      end,
    ];
    return {
      clear,
      split: clear / (clear + arcLength(arc)),
      arc,
      roll,
      lift: end.z,
      em,
    };
  }

  function pose(p: number) {
    const e = easeInOut(p);
    if (e <= path.split) {
      const s = path.split > 0 ? e / path.split : 1;
      return { x: 0, y: -path.clear * s, z: 0, roll: 0, pitch: 0 };
    }
    const s = (e - path.split) / (1 - path.split);
    const at = bezier(path.arc, s);
    // It leans back a little on the way out, as a hand would carry it.
    return { ...at, roll: path.roll * smooth(s), pitch: 9 * Math.sin(Math.PI * s) };
  }

  /**
   * The card and the sleeve are never sorted by depth, which would let a
   * turning card cut through the sleeve's plane. Stacking order decides: the
   * sleeve covers the card until its bottom edge has cleared the mouth, and
   * from then on the card is in front, whatever it does.
   */
  function setLayer(mode: 'flat' | '3d' | 'settled', clear: boolean) {
    root!.toggleAttribute('data-3d', mode === '3d');
    root!.toggleAttribute('data-settled', mode === 'settled');
    root!.toggleAttribute('data-clear', clear);
  }

  /**
   * The foil on the art. `angle` is how far the card is turned from square
   * to the screen, in degrees; the band of light sits further along the
   * print the more it turns, and grows stronger. `sweep` (0 to 1) carries it
   * across once on the way out of the sleeve.
   */
  function shine(angle: number, sweep = 0) {
    if (!art) return;
    const turned = smooth(clamp((Math.abs(angle) - 1) / 9, 0, 1));
    const swept = sweep > 0 && sweep < 1 ? Math.sin(Math.PI * sweep) : 0;
    const at = swept > turned ? 112 - 124 * sweep : 50 + angle * 3.4;
    art.style.setProperty('--foil', `${at.toFixed(1)}%`);
    art.style.setProperty('--foil-o', Math.max(turned, 0.85 * swept).toFixed(3));
  }

  /**
   * The velvet on the back. Its pile lights up at grazing angles, so as the
   * card leans the dark centre slides across the face and the rim of light
   * grows. `leanX` and `leanY` are the back's own tilt in degrees.
   */
  function nap(leanX: number, leanY: number) {
    if (!back) return;
    const x = clamp(leanY, -20, 20);
    const y = clamp(leanX, -20, 20);
    const strength = reducedQuery.matches ? 0 : smooth(clamp(Math.hypot(x, y) / 12, 0, 1));
    back.style.setProperty('--nap-x', `${(50 - x * 2.5).toFixed(1)}%`);
    back.style.setProperty('--nap-y', `${(46 + y * 2.5).toFixed(1)}%`);
    back.style.setProperty('--nap-o', strength.toFixed(3));
  }

  function render() {
    const needs3d = progress > 0 || spin !== 0 || tiltX !== 0 || tiltY !== 0;
    if (!needs3d) {
      // In the sleeve, at most lifted a little: plain 2D, so the print is crisp.
      setLayer('flat', false);
      shine(0);
      for (const el of [travel!, spinner!, shadow!]) el.style.transform = '';
      shadow!.style.opacity = '';
      tilt!.style.transform = rise ? `translateY(${rise}px)` : '';
      return;
    }

    setLayer('3d', easeInOut(progress) > path.split);
    const at = pose(progress);
    travel!.style.transform =
      `translate3d(${at.x}px, ${at.y}px, ${at.z}px) ` +
      `rotateZ(${at.roll}deg) rotateX(${at.pitch}deg)`;
    tilt!.style.transform = `translateY(${rise}px) rotateX(${tiltX}deg) rotateY(${tiltY}deg)`;
    spinner!.style.transform = `rotateY(${spin}deg)`;
    const e = easeInOut(progress);
    const facing = ((((spin + 180) % 360) + 360) % 360) - 180;
    shine(
      tiltY + 0.5 * facing - 0.4 * tiltX,
      e > path.split ? (e - path.split) / (1 - path.split) : 0,
    );
    // The back faces the viewer when the front is half a turn away.
    const backFacing = (((spin % 360) + 360) % 360) - 180;
    nap(tiltX, -(tiltY + backFacing));

    const lifted = path.lift > 0 ? clamp(at.z / path.lift, 0, 1) : 0;
    shadow!.style.opacity = (0.3 * lifted).toFixed(3);
    shadow!.style.transform =
      `translate3d(${at.x + lifted * 12}px, ${at.y + lifted * 24}px, 1px) ` +
      `rotateZ(${at.roll}deg)`;
  }

  /**
   * Out of the sleeve, face up and still: the same picture drawn with a 2D
   * transform. A plane parallel to the screen at depth z projects to a scale
   * of d / (d - z) about the perspective origin, so nothing moves, but the
   * text is rasterized at its real size instead of being stretched.
   */
  function settle() {
    const at = pose(1);
    const depth = at.z + 0.09 * path.em;
    const s = PERSPECTIVE / (PERSPECTIVE - depth);
    const ox = stage!.offsetWidth * PERSPECTIVE_ORIGIN_X;
    const oy = stage!.offsetHeight * PERSPECTIVE_ORIGIN_Y;
    const cx = pocket!.offsetLeft + travel!.offsetLeft + travel!.offsetWidth / 2;
    const cy = pocket!.offsetTop + travel!.offsetTop + travel!.offsetHeight / 2;
    const tx = (cx + at.x - ox) * s + ox - cx;
    const ty = (cy + at.y - oy) * s + oy - cy;

    setLayer('settled', true);
    shine(0);
    travel!.style.transform = `translate(${tx}px, ${ty}px) rotate(${at.roll}deg) scale(${s})`;
    for (const el of [tilt!, spinner!]) el.style.transform = '';
    shadow!.style.transform = `translate(${at.x + 12}px, ${at.y + 24}px) rotate(${at.roll}deg)`;
  }

  function busy() {
    return (
      direction !== 0 ||
      (drag !== null && drag.moved) ||
      Math.abs(rise - riseTarget) > 0.1 ||
      Math.abs(tiltX - tiltTargetX) > 0.02 ||
      Math.abs(tiltY - tiltTargetY) > 0.02 ||
      spin !== spinTarget ||
      spinVelocity !== 0
    );
  }

  function frame(now: number) {
    const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
    last = now;
    const reduced = reducedQuery.matches;

    if (direction !== 0) {
      progress = clamp(progress + (direction * dt * 1000) / TRAVEL_MS, 0, 1);
      // Only the end the card is heading for counts as arriving: a first frame
      // with no elapsed time leaves it at the end it is leaving from.
      if (direction > 0 ? progress === 1 : progress === 0) {
        direction = 0;
        if (progress === 1) outBox = boxOut();
      }
    }

    riseTarget = state === 'in' && progress === 0 && hovering && !reduced ? -0.55 * path.em : 0;
    rise += (riseTarget - rise) * follow(dt, 16);
    tiltX += (tiltTargetX - tiltX) * follow(dt, 12);
    tiltY += (tiltTargetY - tiltY) * follow(dt, 12);

    if (!drag?.moved) {
      if (reduced) {
        spin = spinTarget;
        spinVelocity = 0;
      } else {
        const accel = -SPIN_STIFFNESS * (spin - spinTarget) - SPIN_DAMPING * spinVelocity;
        spinVelocity += accel * dt;
        spin += spinVelocity * dt;
        if (Math.abs(spin - spinTarget) < 0.05 && Math.abs(spinVelocity) < 0.5) {
          spin = spinTarget;
          spinVelocity = 0;
        }
      }
    }

    if (busy()) {
      render();
      frameId = requestAnimationFrame(frame);
      return;
    }

    running = false;
    rise = riseTarget;
    tiltX = tiltTargetX;
    tiltY = tiltTargetY;
    // Back in the sleeve the card shows its face; any whole turns are moot.
    if (state === 'in' && progress === 0) spin = spinTarget = 0;
    if (state === 'out' && progress === 1 && tiltX === 0 && tiltY === 0 && spin % 360 === 0) {
      settle();
    } else {
      render();
    }
  }

  function kick() {
    if (running) return;
    running = true;
    last = performance.now();
    frameId = requestAnimationFrame(frame);
  }

  function boxOut(): DOMRect {
    const card = travel!.getBoundingClientRect();
    const tray = stage!.getBoundingClientRect();
    return new DOMRect(card.left - tray.left, card.top - tray.top, card.width, card.height);
  }

  function updateText() {
    root!.dataset.state = state;
    toggle!.setAttribute('aria-pressed', String(state === 'out'));
    const suffix = mode === 'touch' ? 'Touch' : mode === 'keys' ? 'Keys' : '';
    const text = hints[`${state}${suffix}` as HintKey];
    if (text && hint!.textContent !== text) hint!.textContent = text;
  }

  function setMode(next: Mode) {
    if (next === mode) return;
    mode = next;
    updateText();
  }

  function faceUp() {
    spinTarget = Math.round(spin / 360) * 360;
  }

  function toggleCard() {
    if (progress === 0 && direction === 0) path = measure();
    state = state === 'in' ? 'out' : 'in';
    direction = state === 'out' ? 1 : -1;
    if (state === 'in') faceUp();
    tiltTargetX = 0;
    tiltTargetY = 0;
    outBox = null;
    if (reducedQuery.matches) {
      progress = state === 'out' ? 1 : 0;
      direction = 0;
      spin = spinTarget;
      spinVelocity = 0;
      rise = riseTarget = 0;
    }
    updateText();
    kick();
  }

  function endDrag(event: PointerEvent) {
    if (!drag || event.pointerId !== drag.id) return;
    if (drag.moved) {
      // The click that ends a drag must not also put the card away.
      suppressClick = true;
      window.setTimeout(() => {
        suppressClick = false;
      }, 0);
      const velocity = clamp(drag.velocity, -1600, 1600);
      spinTarget = Math.round((spin + velocity * 0.15) / 180) * 180;
      spinVelocity = velocity * 0.5;
      root!.removeAttribute('data-dragging');
    }
    drag = null;
    kick();
  }

  stage.addEventListener(
    'click',
    (event) => {
      if (suppressClick) {
        suppressClick = false;
        event.preventDefault();
        return;
      }
      const target = event.target as Element;
      if (!target.closest('[data-travel], [data-sleeve]')) return;
      if (target.closest('a')) {
        // A link on the card in hand opens; through the sleeve it can't be reached.
        if (state === 'out' && progress === 1) return;
        event.preventDefault();
      }
      toggleCard();
    },
    { signal },
  );

  stage.addEventListener(
    'pointerenter',
    (event) => {
      if (event.pointerType !== 'mouse') return;
      hovering = true;
      kick();
    },
    { signal },
  );

  stage.addEventListener(
    'pointerleave',
    () => {
      hovering = false;
      tiltTargetX = 0;
      tiltTargetY = 0;
      kick();
    },
    { signal },
  );

  stage.addEventListener(
    'pointermove',
    (event) => {
      setMode(event.pointerType === 'touch' ? 'touch' : 'pointer');
      if (drag || event.pointerType !== 'mouse' || reducedQuery.matches) return;
      if (state !== 'out' || progress !== 1 || !outBox) return;
      const tray = stage.getBoundingClientRect();
      const nx = ((event.clientX - tray.left - outBox.x) / outBox.width) * 2 - 1;
      const ny = ((event.clientY - tray.top - outBox.y) / outBox.height) * 2 - 1;
      const inside = Math.abs(nx) <= 1.15 && Math.abs(ny) <= 1.15;
      // The side under the pointer gives way, as if pressed.
      tiltTargetX = inside ? -clamp(ny, -1, 1) * TILT_X : 0;
      tiltTargetY = inside ? clamp(nx, -1, 1) * TILT_Y : 0;
      kick();
    },
    { signal },
  );

  travel.addEventListener(
    'pointerdown',
    (event) => {
      if (state !== 'out' || progress !== 1 || event.button !== 0) return;
      // The addresses stay selectable; a drag that starts on them selects text.
      if ((event.target as Element).closest('.card-params dd')) return;
      // Anywhere else a drag turns the card, so it must not select or drag text.
      if (event.pointerType === 'mouse') event.preventDefault();
      drag = {
        id: event.pointerId,
        x0: event.clientX,
        from: spin,
        moved: false,
        lastX: event.clientX,
        lastT: event.timeStamp,
        velocity: 0,
      };
    },
    { signal },
  );

  window.addEventListener(
    'pointermove',
    (event) => {
      if (!drag || event.pointerId !== drag.id) return;
      const dx = event.clientX - drag.x0;
      if (!drag.moved) {
        if (Math.abs(dx) < 6) return;
        drag.moved = true;
        travel.setPointerCapture(event.pointerId);
        root.setAttribute('data-dragging', '');
        tiltTargetX = 0;
        tiltTargetY = 0;
      }
      const elapsed = (event.timeStamp - drag.lastT) / 1000;
      if (elapsed > 0) {
        const instant = ((event.clientX - drag.lastX) * SPIN_PER_PX) / elapsed;
        drag.velocity = drag.velocity * 0.6 + instant * 0.4;
      }
      drag.lastX = event.clientX;
      drag.lastT = event.timeStamp;
      spin = spinTarget = drag.from + dx * SPIN_PER_PX;
      spinVelocity = 0;
      kick();
    },
    { signal },
  );

  window.addEventListener('pointerup', endDrag, { signal });
  window.addEventListener('pointercancel', endDrag, { signal });

  toggle.addEventListener(
    'keydown',
    (event) => {
      setMode('keys');
      if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
      if (state !== 'out' || progress !== 1) return;
      event.preventDefault();
      spinTarget += event.key === 'ArrowRight' ? 180 : -180;
      kick();
    },
    { signal },
  );

  toggle.addEventListener(
    'focus',
    () => {
      if (toggle.matches(':focus-visible')) setMode('keys');
    },
    { signal },
  );

  // Tabbing onto a link takes the card out, face up, so the focus is visible.
  travel.addEventListener(
    'focusin',
    (event) => {
      if (!(event.target as Element).closest('a')) return;
      setMode('keys');
      if (state === 'in') toggleCard();
      else if (Math.round(spin / 180) % 2 !== 0) {
        faceUp();
        kick();
      }
    },
    { signal },
  );

  const resize = new ResizeObserver(() => {
    path = measure();
    if (root.hasAttribute('data-settled')) settle();
    else render();
    if (state === 'out' && progress === 1) outBox = boxOut();
  });
  resize.observe(stage);
  signal.addEventListener('abort', () => resize.disconnect());

  root.setAttribute('data-ready', '');
  updateText();
}
