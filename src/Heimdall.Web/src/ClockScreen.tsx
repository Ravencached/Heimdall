import { useModalIsolation } from './useModalIsolation';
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
  useModalIsolation(button);
  useEffect(() => {
    button.current?.focus({ preventScroll: true });
  }, []);

  const date = new Date(now);
  const secondsAngle = date.getSeconds() * 6;
  const minutes = new Intl.DateTimeFormat('en', { timeZone, minute: '2-digit' }).formatToParts(date).find(part => part.type === 'minute')?.value ?? '0';
  const elapsedMinutes = Number(minutes) + date.getSeconds() / 60;
  return <button ref={button} type="button" class={'clock-screen clock-position-' + (Math.floor(now / 60000) % 4)}
    aria-label="Return to Heimdall dashboard" aria-describedby="clock-reading" onClick={dismiss}
    onKeyDown={event => { if (event.key === 'Escape') dismiss(); if (event.key === 'Tab') { event.preventDefault(); button.current?.focus(); } }}>
    <span class="clock-face" id="clock-reading">
      <img class="clock-dial" src="/ui/clock-dial.png" alt="" width="1080" height="1080" />
      <span class="clock-progress" aria-hidden="true" style={{ '--minute-angle': elapsedMinutes * 6 + 'deg' }} />
      <span class="clock-second" aria-hidden="true" style={{ transform: `rotate(${secondsAngle}deg)` }} />
      <Icon name="tree" />
      <time dateTime={date.toISOString()}>{date.toLocaleTimeString([], { timeZone, hour: '2-digit', minute: '2-digit', hour12: false })}</time>
      <span class="clock-date">{date.toLocaleDateString([], { timeZone, weekday: 'short', month: 'short', day: 'numeric' })}</span>
      <span class={'clock-node ' + (online ? 'online' : 'offline')}><b /> {node} {online ? 'ONLINE' : 'OFFLINE'}</span>
    </span>
  </button>;
}
