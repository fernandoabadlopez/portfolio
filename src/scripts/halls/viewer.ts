// The capture viewer: a card's "Watch capture" link opens the program's own
// recording large, in a modal over the hall. GPU captures bring their console,
// whose caps light as the recording presses them. Without script the link
// opens the file itself.

import { buildConsole, prefersReduced, syncConsole, type KeyEntry } from './common';

export function initViewer(root: HTMLElement, keys: Record<string, KeyEntry[]> = {}): () => void {
  const dialog = root.querySelector<HTMLDialogElement>('[data-viewer]');
  if (!dialog) return () => {};
  const video = dialog.querySelector<HTMLVideoElement>('video')!;
  const title = dialog.querySelector<HTMLElement>('[data-viewer-title]')!;
  const list = dialog.querySelector<HTMLElement>('[data-viewer-keys]');
  const reduced = prefersReduced();
  let con: ReturnType<typeof buildConsole> | null = null;
  let raf = 0;
  const offs: (() => void)[] = [];
  const on = (el: EventTarget, type: string, fn: (e: Event) => void) => {
    el.addEventListener(type, fn);
    offs.push(() => el.removeEventListener(type, fn));
  };

  const tick = () => {
    if (con) syncConsole(con, video.currentTime, reduced);
    raf = requestAnimationFrame(tick);
  };

  const open = (link: HTMLAnchorElement) => {
    title.textContent = link.dataset.title ?? '';
    const src = link.getAttribute('href') ?? '';
    if (video.getAttribute('src') !== src) {
      video.poster = link.dataset.poster ?? '';
      video.src = src;
    } else if (video.error) video.load();
    const k = keys[link.dataset.slug ?? ''] ?? [];
    if (list) {
      list.hidden = k.length === 0;
      con = k.length ? buildConsole(list, k) : null;
    }
    dialog.showModal();
    if (!reduced) video.play().catch(() => {});
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(tick);
  };

  root.querySelectorAll<HTMLAnchorElement>('[data-watch]').forEach((link) =>
    on(link, 'click', (e) => {
      const ev = e as MouseEvent;
      if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.button !== 0) return;
      ev.preventDefault();
      open(link);
    }),
  );
  dialog
    .querySelectorAll('[data-viewer-close]')
    .forEach((b) => on(b, 'click', () => dialog.close()));
  // A click on the backdrop lands on the dialog itself.
  on(dialog, 'click', (e) => {
    if (e.target === dialog) dialog.close();
  });
  on(dialog, 'close', () => {
    video.pause();
    cancelAnimationFrame(raf);
  });

  return () => {
    offs.forEach((f) => f());
    cancelAnimationFrame(raf);
    video.pause();
    if (dialog.open) dialog.close();
  };
}
