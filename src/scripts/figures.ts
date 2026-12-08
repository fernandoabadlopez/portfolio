let observer: IntersectionObserver | null = null;

type FrameCallback = (now: number, meta: { mediaTime: number }) => void;
type FrameVideo = HTMLVideoElement & {
  requestVideoFrameCallback?: (callback: FrameCallback) => number;
};

/**
 * A gallery capture's key chips: the one whose time has come is shown, and
 * only once a frame of the video is on screen, never over the poster. Frame
 * callbacks give the presented frame's own time, so a chip changes on the
 * exact frame its key was pressed; timeupdate is the coarse fallback.
 */
export function syncKeys(video: FrameVideo, list: HTMLElement) {
  if (list.dataset.synced) return;
  list.dataset.synced = '';
  const chips = Array.from(list.children) as HTMLElement[];
  const times = chips.map((chip) => Number(chip.dataset.at));
  let current = -1;

  const show = (time: number) => {
    let i = 0;
    while (i + 1 < times.length && times[i + 1] <= time) i++;
    if (i === current) return;
    chips[current]?.removeAttribute('data-current');
    chips[i].setAttribute('data-current', '');
    current = i;
  };

  if (video.requestVideoFrameCallback) {
    const onFrame: FrameCallback = (_, meta) => {
      show(meta.mediaTime);
      video.requestVideoFrameCallback!(onFrame);
    };
    video.requestVideoFrameCallback(onFrame);
  } else {
    const onTime = () => {
      if (video.currentTime > 0 || !video.paused) show(video.currentTime);
    };
    video.addEventListener('timeupdate', onTime);
    video.addEventListener('seeked', onTime);
  }
}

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
            target.play().catch((error: unknown) => {
              // Autoplay refused (iOS Low Power Mode, data saver): hand the
              // video to the visitor instead of leaving a still frame.
              if (error instanceof DOMException && error.name === 'NotAllowedError') {
                target.controls = true;
              }
            });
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
    // After a client-side navigation the page is parsed in a detached
    // document first; a video that tried to load there has given up with
    // "no source" and never retries on its own.
    if (video.error || video.networkState === HTMLMediaElement.NETWORK_NO_SOURCE) video.load();
    const keys = video.parentElement?.querySelector<HTMLElement>('[data-keys]');
    if (keys) syncKeys(video, keys);
    if (reduced) {
      video.removeAttribute('autoplay');
      video.pause();
      video.controls = true;
    }
    observer.observe(video);
  }

  for (const box of cooking) observer.observe(box);
}
