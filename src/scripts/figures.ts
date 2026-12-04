let observer: IntersectionObserver | null = null;

/**
 * Looping figure videos only play while on screen, and a figure still in
 * progress only flows its plate's wire while on screen. Under reduced motion
 * videos never autoplay and expose native controls instead, and the wire
 * stays still (its animation is gated in CSS).
 */
export function initFigures() {
  observer?.disconnect();
  observer = null;

  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const videos = document.querySelectorAll<HTMLVideoElement>('video[data-autopause]');
  const cooking = reduced ? [] : document.querySelectorAll<HTMLElement>('.fig-box.is-pending');
  if (videos.length === 0 && cooking.length === 0) return;

  observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        const target = entry.target;
        if (target instanceof HTMLVideoElement) {
          if (entry.isIntersecting && !reduced) {
            target.play().catch(() => {});
          } else {
            target.pause();
          }
        } else {
          target.toggleAttribute('data-live', entry.isIntersecting);
        }
      }
    },
    { rootMargin: '160px 0px' },
  );

  for (const video of videos) {
    if (reduced) {
      video.removeAttribute('autoplay');
      video.pause();
      video.controls = true;
    }
    observer.observe(video);
  }

  for (const box of cooking) observer.observe(box);
}
