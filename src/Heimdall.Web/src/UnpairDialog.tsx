import { useLayoutEffect, useRef } from 'preact/hooks';
import { useModalIsolation } from './useModalIsolation';

export function UnpairDialog({ busy, error, cancel, confirm }: { busy: boolean; error: string; cancel(): void; confirm(): void }) {
  const overlay = useRef<HTMLDivElement>(null);
  const safe = useRef<HTMLButtonElement>(null);
  useModalIsolation(overlay);
  useLayoutEffect(() => { if (busy) overlay.current?.focus(); else safe.current?.focus(); }, [busy]);
  return <div ref={overlay} tabIndex={-1} class="settings-overlay" role="alertdialog" aria-modal="true" aria-labelledby="unpair-title" aria-describedby="unpair-description"
    onKeyDown={event => {
      if (event.key === 'Escape' && !busy) cancel();
      if (event.key !== 'Tab') return;
      const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'));
      if (!buttons.length) { event.preventDefault(); return; }
      const next = event.shiftKey ? buttons[buttons.length - 1] : buttons[0];
      const edge = event.shiftKey ? buttons[0] : buttons[buttons.length - 1];
      if (document.activeElement === edge) { event.preventDefault(); next.focus(); }
    }}>
    <section class="panel settings-panel unpair-panel">
      <h2 id="unpair-title">Unpair this display?</h2>
      <p id="unpair-description">You will need a new code from your PC to reconnect. Your appearance settings will stay saved.</p>
      {error && <p role="alert">{error}</p>}
      <div class="settings-actions"><button ref={safe} class="control" disabled={busy} onClick={cancel}>Keep paired</button><button class="control" disabled={busy} onClick={confirm}>{busy ? 'Unpairing…' : 'Unpair display'}</button></div>
    </section>
  </div>;
}
