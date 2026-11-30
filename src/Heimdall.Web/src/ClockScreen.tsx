import { useEffect, useRef } from 'preact/hooks';
import { Icon } from './icons';

export function ClockScreen({ now, node, timeZone, online, dismiss }: {
  now: number;
  node: string;
  timeZone: string;
  online: boolean;
  dismiss(): void;
}) {
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const previous = document.activeElement;
    button.current?.focus({ preventScroll: true });
    return () => {
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, []);

  const date = new Date(now);
  const secondsAngle = date.getSeconds() * 6;
  const elapsedMinutes = date.getMinutes() + date.getSeconds() / 60;
  return <button ref={button} type="button" class={'clock-screen clock-position-' + (Math.floor(now / 60000) % 4)}
    aria-label="Return to Heimdall dashboard" onClick={dismiss}
    onKeyDown={event => { if (event.key === 'Escape') dismiss(); }}>
    <span class="clock-face">
      <svg class="clock-dial" viewBox="0 0 360 360" aria-hidden="true">
        <circle class="dial-outer" cx="180" cy="180" r="169" />
        <circle class="dial-rim" cx="180" cy="180" r="160" />
        <circle class="dial-inner" cx="180" cy="180" r="138" />
        {Array.from({ length: 60 }, (_, i) => <line key={i}
          class={i % 5 === 0 ? 'dial-tick major' : 'dial-tick'}
          x1="180" x2="180" y1="24" y2={i % 5 === 0 ? 36 : 30} transform={`rotate(${i * 6} 180 180)`} />)}
        {[0, 90, 180, 270].map(angle => <path key={angle} class="dial-knot"
          d="M180 2l9 9-9 9-9-9zm0 4l5 5-5 5-5-5z" transform={`rotate(${angle} 180 180)`} />)}
        <circle class="dial-progress" cx="180" cy="180" r="138" pathLength="60"
          stroke-dasharray={`${elapsedMinutes} 60`} transform="rotate(-90 180 180)" />
        <g class="dial-second" transform={`rotate(${secondsAngle} 180 180)`}>
          <path d="M180 17l4 6-4 8-4-8z" />
        </g>
      </svg>
      <Icon name="tree" />
      <time dateTime={date.toISOString()}>{date.toLocaleTimeString([], { timeZone, hour: '2-digit', minute: '2-digit', hour12: false })}</time>
      <span class="clock-date">{date.toLocaleDateString([], { timeZone, weekday: 'short', month: 'short', day: 'numeric' })}</span>
      <span class={'clock-node ' + (online ? 'online' : 'offline')}><b /> {node} {online ? 'ONLINE' : 'OFFLINE'}</span>
    </span>
  </button>;
}
