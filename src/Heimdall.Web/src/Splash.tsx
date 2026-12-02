import { useEffect, useRef, useState } from 'preact/hooks';
import { Icon } from './icons';

export function Splash({ dismiss }: { dismiss(): void }) {
  const video = useRef<HTMLVideoElement>(null);
  const overlay = useRef<HTMLButtonElement>(null);
  const [playing, setPlaying] = useState(false);
  const close = useRef(dismiss);
  close.current = dismiss;

  useEffect(() => {
    try { window.HeimdallAppearance?.splashPlayback?.(true); } catch { /* Older clients keep their current renderer. */ }
    const previous = document.activeElement;
    overlay.current?.focus({ preventScroll: true });
    const player = video.current;
    const timeout = window.setTimeout(() => close.current(), import.meta.env.VITE_RELEASE_THEME === 'true' ? 8000 : 15000);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close.current();
      if (event.key === 'Tab') { event.preventDefault(); overlay.current?.focus(); }
    };
    const onVisibility = () => {
      if (document.visibilityState !== 'visible') close.current();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('visibilitychange', onVisibility);
    if (player) {
      player.muted = true;
      void player.play()?.catch(() => close.current());
    }
    return () => {
      window.clearTimeout(timeout);
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', onVisibility);
      player?.pause();
      try { window.HeimdallAppearance?.splashPlayback?.(false); } catch { /* Compatibility remains optional. */ }
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);

  if (import.meta.env.VITE_RELEASE_THEME === 'true') return <button ref={overlay} type="button" class="splash protocol-splash" onClick={dismiss} aria-label="Skip Heimdall animation">
    <span class="protocol-emblem" aria-hidden="true"><img src="/ui/clock-dial.png" alt="" width="1080" height="1080" /><Icon name="tree" /></span><strong>HEIMDALL</strong><small>WATCHER ONLINE // PROTOCOL INITIALIZED</small><span>Skip</span>
  </button>;
  return <button ref={overlay} type="button" class="splash" onClick={dismiss} aria-label="Skip Heimdall video">
    <video ref={video} src="/heimdall-splash.mp4" poster="/heimdall-splash-poster.jpg" muted playsInline preload="auto"
      style={{ opacity: playing ? 1 : 0 }} onPlaying={() => setPlaying(true)}
      aria-hidden="true" onEnded={dismiss} onError={dismiss} />
    <span>Skip</span>
  </button>;
}
