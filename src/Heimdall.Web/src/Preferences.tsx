import { useEffect, useRef, useState } from 'preact/hooks';

export interface Preferences {
  title: string;
  node: string;
  timeZone: string;
  idleMinutes: number;
  splash: boolean;
}

export const preferenceDefaults: Preferences = {
  title: '', node: '', timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', idleMinutes: 5, splash: true
};
const key = 'heimdall.preferences.v1';

export function loadPreferences(): Preferences {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? '{}');
    return validatePreferences({ ...preferenceDefaults, ...saved });
  } catch { return { ...preferenceDefaults }; }
}

function validatePreferences(value: Preferences): Preferences {
  if (typeof value.title !== 'string' || typeof value.node !== 'string' || typeof value.timeZone !== 'string'
    || value.title.trim().length > 48 || value.node.trim().length > 20
    || !Number.isInteger(value.idleMinutes) || value.idleMinutes < 0 || value.idleMinutes > 120
    || typeof value.splash !== 'boolean') throw new Error('Check the name lengths and choose an idle delay from 0 to 120 minutes.');
  try { new Intl.DateTimeFormat('en', { timeZone: value.timeZone }).format(); }
  catch { throw new Error('Enter a valid timezone, such as America/New_York or Europe/London.'); }
  return { ...value, title: value.title.trim(), node: value.node.trim() };
}

export function Settings({ preferences, host, save, close }: {
  preferences: Preferences;
  host: { title: string; node: string };
  save(value: Preferences): void;
  close(): void;
}) {
  const [draft, setDraft] = useState(preferences);
  const [error, setError] = useState('');
  const [diagnostics, setDiagnostics] = useState<string>();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const previous = document.activeElement;
    heading.current?.focus();
    return () => { if (previous instanceof HTMLElement && previous.isConnected) previous.focus(); };
  }, []);
  function submit(event: SubmitEvent) {
    event.preventDefault();
    try {
      const valid = validatePreferences(draft);
      localStorage.setItem(key, JSON.stringify(valid));
      save(valid);
      close();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not save these settings on this display.');
    }
  }
  return <div class="settings-overlay" role="dialog" aria-modal="true" aria-labelledby="settings-title"
    onKeyDown={event => {
      if (event.key === 'Escape') close();
      if (event.key !== 'Tab') return;
      const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('input, button, a[href]'));
      const first = items[0], last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }}>
    <section class="panel settings-panel">
      <h2 id="settings-title" tabIndex={-1} ref={heading}>DISPLAY SETTINGS</h2>
      <p>System button assignments are configured in Heimdall Setup → System buttons on Windows.</p>
      <form onSubmit={submit}>
        <label>Header name<input value={draft.title} placeholder={host.title} maxLength={48}
          onInput={event => setDraft({ ...draft, title: event.currentTarget.value })} /></label>
        <label>Node label<input value={draft.node} placeholder={host.node} maxLength={20}
          onInput={event => setDraft({ ...draft, node: event.currentTarget.value })} /></label>
        <label>Timezone<input value={draft.timeZone} required placeholder="America/New_York"
          onInput={event => setDraft({ ...draft, timeZone: event.currentTarget.value })} /></label>
        <label>Idle clock delay in minutes (0 disables)<input type="number" min={0} max={120} step={1} value={draft.idleMinutes}
          onInput={event => setDraft({ ...draft, idleMinutes: Number(event.currentTarget.value) })} /></label>
        <label class="settings-checkbox"><input type="checkbox" checked={draft.splash}
          onChange={event => setDraft({ ...draft, splash: event.currentTarget.checked })} /> {import.meta.env.VITE_RELEASE_THEME === 'true' ? 'Startup and hourly animation' : 'Startup and hourly video'}</label>
        <p>Saved on this display. Blank names use the workstation defaults.</p>
        {error && <p role="alert">{error}</p>}
        <div class="settings-actions">
          <button class="control" type="button" onClick={close}>Cancel</button>
          <button class="control" type="submit">Save settings</button>
        </div>
      </form>
      <button class="control diagnostics-button" type="button" onClick={async () => {
        setDiagnostics('Checking providers…');
        try {
          const responses = await Promise.all(['/capabilities', '/diagnostics', '/telemetry'].map(path => fetch('/api/v1' + path, { cache: 'no-store' })));
          if (responses.some(response => !response.ok)) throw new Error('Pair this display and reconnect to check providers.');
          const [capabilities, providers, telemetry] = await Promise.all(responses.map(response => response.json()));
          const problems = Object.entries(telemetry.metrics as Record<string, { status: string; reason?: string }> )
            .filter(([, metric]) => metric.status !== 'live').map(([id, metric]) => id + ': ' + metric.status + ' (' + (metric.reason || 'not available') + ')');
          setDiagnostics('Heimdall ' + capabilities.version + '\nGame capture: ' + providers.capture.status + (providers.capture.reason ? ' · ' + providers.capture.reason : '')
            + '\nWindows controls: ' + providers.desktop.status + (providers.desktop.reason ? ' · ' + providers.desktop.reason : '')
            + '\n' + (problems.length ? problems.join('\n') : 'All reported metrics are live.'));
        } catch (failure) { setDiagnostics(failure instanceof Error ? failure.message : 'Provider check failed.'); }
      }}>Check providers</button>
      {diagnostics && <pre class="provider-report" role="status">{diagnostics}</pre>}
      <a class="support-link" href="https://ko-fi.com/ravencache" rel="noreferrer">Support Heimdall on Ko-fi ↗</a>
    </section>
  </div>;
}
