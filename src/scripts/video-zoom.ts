import { syncKeys } from './figures';

let controller: AbortController | null = null;

const OPEN_MS = 420;
const CLOSE_MS = 320;
const EASE_OUT = 'cubic-bezier(0.23, 1, 0.32, 1)';
/** Below this gain over the capture's own width, the dialog is not worth it. */
const MIN_GAIN = 1.25;

type FullscreenVideo = HTMLVideoElement & { webkitEnterFullscreen?: () => void };

/**
 * How wide the dialog's capture can be on this screen, mirroring the CSS:
 * the page padding, an 80rem cap and a 4:3 box under the head strip.
 */
function room() {
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const pad = Math.min(Math.max(0.75 * rem, 0.03 * window.innerWidth), 2 * rem);
  const height = ((window.innerHeight - 2 * pad - 3 * rem) * 4) / 3;
  return Math.min(window.innerWidth - 2 * pad, 80 * rem, height) - rem - 2;
}

/**
 * The system's own full-screen player: on a phone it also turns sideways.
 * The standard API where it exists, Safari's own on an iPhone, which has only
 * that. Resolves false when neither is there or the browser refuses.
 */
async function fullscreen(video: FullscreenVideo, play: boolean) {
  try {
    if (video.requestFullscreen) await video.requestFullscreen();
    else if (video.webkitEnterFullscreen) video.webkitEnterFullscreen();
    else return false;
  } catch {
    if (!video.webkitEnterFullscreen) return false;
    video.webkitEnterFullscreen();
  }
  if (play) video.play().catch(() => {});
  return true;
}

/**
 * A gallery capture enlarged in a dialog. It grows out of its place in the
 * gallery and shrinks back into it, picks up at the moment the capture had
 * reached, keeps its key chips and gets native controls. The capture in the
 * gallery waits while it is open. Under reduced motion it opens and closes
 * without moving, and nothing plays on its own.
 */
export function initVideoZoom() {
  controller?.abort();
  controller = null;

  const dialogs = document.querySelectorAll<HTMLDialogElement>('[data-zoom-dialog]');
  if (dialogs.length === 0) return;
  const ac = new AbortController();
  controller = ac;
  const { signal } = ac;

  for (const dialog of dialogs) {
    const gallery = dialog.closest<HTMLElement>('.gallery');
    const frame = dialog.querySelector<HTMLElement>('[data-zoom-frame]');
    const stage = dialog.querySelector<HTMLElement>('[data-zoom-media]');
    const name = dialog.querySelector<HTMLElement>('[data-zoom-name]');
    if (!gallery || !frame || !stage || !name) continue;

    let source: HTMLElement | null = null;
    let sourceVideo: HTMLVideoElement | null = null;
    let wasPlaying = false;
    let closing = false;

    const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    /** The transform that lays the dialog's media box over `rect`. */
    const from = (rect: DOMRect) => {
      const f = frame.getBoundingClientRect();
      const m = stage.getBoundingClientRect();
      const s = rect.width / m.width;
      const x = rect.left - f.left - (m.left - f.left) * s;
      const y = rect.top - f.top - (m.top - f.top) * s;
      return `translate(${x}px, ${y}px) scale(${s})`;
    };

    const onScreen = (rect: DOMRect) =>
      rect.bottom > 0 && rect.top < window.innerHeight && rect.width > 0;

    const open = (media: HTMLElement) => {
      const video = media.querySelector('video');
      if (!video || dialog.open) return;
      // On a narrow screen the dialog would barely grow the capture, so the
      // system player takes it; the dialog only if that is refused.
      if (room() < media.getBoundingClientRect().width * MIN_GAIN) {
        fullscreen(video, !reduced()).then((done) => done || enlarge(media, video));
      } else {
        enlarge(media, video);
      }
    };

    const enlarge = (media: HTMLElement, video: HTMLVideoElement) => {
      if (dialog.open) return;
      source = media;
      sourceVideo = video;
      wasPlaying = !video.paused;
      const still = reduced();

      const big = document.createElement('video');
      big.src = video.currentSrc || video.src;
      if (video.poster) big.poster = video.poster;
      big.muted = true;
      big.loop = true;
      big.playsInline = true;
      big.controls = true;
      big.preload = 'auto';
      const at = video.currentTime;
      big.addEventListener(
        'loadedmetadata',
        () => {
          if (at > 0) big.currentTime = at;
          if (!still) big.play().catch(() => {});
        },
        { once: true },
      );

      const parts: Node[] = [big];
      const keys = media.querySelector<HTMLElement>('[data-keys]');
      if (keys) {
        const list = keys.cloneNode(true) as HTMLElement;
        delete list.dataset.synced;
        for (const chip of list.children) chip.removeAttribute('data-current');
        syncKeys(big, list);
        parts.push(list);
      }
      stage.replaceChildren(...parts);
      name.textContent =
        media.closest('.gallery-node')?.querySelector('.node-name')?.textContent ?? '';

      video.pause();
      dialog.showModal();
      if (still) return;

      const rect = media.getBoundingClientRect();
      frame.animate([{ transform: from(rect) }, { transform: 'none' }], {
        duration: OPEN_MS,
        easing: EASE_OUT,
      });
      dialog.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: OPEN_MS * 0.6,
        easing: 'ease-out',
        pseudoElement: '::backdrop',
      });
      dialog
        .querySelector('.zoom-head')
        ?.animate([{ opacity: 0 }, { opacity: 1 }], { duration: OPEN_MS, easing: 'ease-in' });
    };

    const finish = () => {
      dialog.close();
      closing = false;
      const big = stage.querySelector('video');
      if (big) {
        big.pause();
        big.removeAttribute('src');
        big.load();
      }
      stage.replaceChildren();
      if (sourceVideo && wasPlaying && !reduced()) sourceVideo.play().catch(() => {});
      source = sourceVideo = null;
    };

    const close = () => {
      if (!dialog.open || closing) return;
      closing = true;
      const rect = source?.getBoundingClientRect();
      if (reduced() || !rect || !onScreen(rect)) {
        finish();
        return;
      }
      const shrink = frame.animate([{ transform: 'none' }, { transform: from(rect) }], {
        duration: CLOSE_MS,
        easing: EASE_OUT,
        fill: 'forwards',
      });
      dialog.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: CLOSE_MS,
        easing: 'ease-out',
        fill: 'forwards',
        pseudoElement: '::backdrop',
      });
      dialog
        .querySelector('.zoom-head')
        ?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: CLOSE_MS * 0.5, fill: 'forwards' });
      shrink.finished
        .catch(() => {})
        .then(() => {
          finish();
          for (const a of dialog.getAnimations({ subtree: true })) a.cancel();
        });
    };

    gallery.addEventListener(
      'click',
      (event) => {
        const target = event.target as Element;
        const button = target.closest('[data-zoom]');
        const video = target.closest('.gallery-node video');
        // A video showing its own controls keeps its clicks for them.
        if (button || (video instanceof HTMLVideoElement && !video.controls)) {
          const media = target.closest<HTMLElement>('.gallery-media');
          if (media && !dialog.contains(media)) open(media);
        }
      },
      { signal },
    );

    dialog.querySelector('[data-zoom-close]')?.addEventListener('click', close, { signal });
    // Esc and a click on the dim backdrop close it the same animated way.
    dialog.addEventListener(
      'cancel',
      (event) => {
        event.preventDefault();
        close();
      },
      { signal },
    );
    dialog.addEventListener(
      'click',
      (event) => {
        if (event.target === dialog) close();
      },
      { signal },
    );
  }
}
