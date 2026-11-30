import { useEffect, useRef, useState } from 'preact/hooks';

export function Splash({ dismiss }: { dismiss(): void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const close = useRef(dismiss);
  close.current = dismiss;

  useEffect(() => {
    if (import.meta.env.VITE_RELEASE_THEME === 'true') {
      const timer = window.setTimeout(() => close.current(), 8000);
      return () => window.clearTimeout(timer);
    }
    const player = video.current;
    if (!player) return;
    const timeout = window.setTimeout(() => close.current(), 15000);
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close.current();
    };
    const onVisibility = () => {
      if (document.visibilityState !== 'visible') close.current();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('visibilitychange', onVisibility);
    player.muted = true;
    void player.play()?.catch(() => close.current());
    return () => {
      window.clearTimeout(timeout);
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('visibilitychange', onVisibility);
      player.pause();
    };
  }, []);

  if (import.meta.env.VITE_RELEASE_THEME === 'true') return <button type="button" class="splash protocol-splash" onClick={dismiss} aria-label="Skip Heimdall animation">
    <svg viewBox="0 0 400 400" aria-hidden="true"><g fill="none" stroke="currentColor">
      <circle cx="200" cy="200" r="165" strokeDasharray="130 15 30 15" />
      <circle cx="200" cy="200" r="145" strokeDasharray="2 12" />
      <path d="M200 100V300M120 150L200 200L280 150M130 250L200 200L270 250M200 100L175 125M200 100L225 125" strokeWidth="3" />
    </g></svg><strong>HEIMDALL</strong><small>WATCHER ONLINE // PROTOCOL INITIALIZED</small><span>Skip</span>
  </button>;
  return <button type="button" class="splash" onClick={dismiss} aria-label="Skip Heimdall video">
    <video ref={video} src="/heimdall-splash.mp4" poster="/heimdall-splash-poster.jpg" muted playsInline preload="auto"
      style={{ opacity: playing ? 1 : 0 }} onPlaying={() => setPlaying(true)}
      aria-hidden="true" onEnded={dismiss} onError={dismiss} />
    <span>Skip</span>
  </button>;
}
