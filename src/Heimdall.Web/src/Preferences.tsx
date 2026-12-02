import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { ThemeDesigner, applyTheme, defaultTheme, validateTheme, type ThemeSettings } from './Theme';
import { layouts, validateLayout, type Layout } from './Layouts';

export interface Preferences {
  title: string;
  node: string;
  timeZone: string;
  idleMinutes: number;
  splash: boolean;
  theme: ThemeSettings;
  layout: Layout;
  profile: string;
}

export const preferenceDefaults: Preferences = {
  title: '', node: '', timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC', idleMinutes: 5, splash: true, theme: defaultTheme, layout: 'overview', profile: ''
};
const key = 'heimdall.preferences.v1';

export function loadPreferences(): Preferences {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? '{}');
    try { saved.theme = validateTheme(saved.theme ?? defaultTheme); } catch { saved.theme = defaultTheme; }
    try { saved.layout = validateLayout(saved.layout ?? 'overview'); } catch { saved.layout = 'overview'; }
    if (typeof saved.profile !== 'string' || saved.profile !== '' && !/^[a-z][a-z0-9-]{0,31}$/.test(saved.profile)) saved.profile = '';
    return validatePreferences({ ...preferenceDefaults, ...saved });
  } catch { return { ...preferenceDefaults }; }
}

function validatePreferences(value: Preferences): Preferences {
  if (typeof value.title !== 'string' || typeof value.node !== 'string' || typeof value.timeZone !== 'string'
    || value.title.trim().length > 48 || value.node.trim().length > 20
    || !Number.isInteger(value.idleMinutes) || value.idleMinutes < 0 || value.idleMinutes > 120
    || typeof value.splash !== 'boolean' || typeof value.profile !== 'string' || value.profile !== '' && !/^[a-z][a-z0-9-]{0,31}$/.test(value.profile)) throw new Error('Check the name lengths, profile and idle delay.');
  try { new Intl.DateTimeFormat('en', { timeZone: value.timeZone }).format(); }
  catch { throw new Error('Enter a valid timezone, such as America/New_York or Europe/London.'); }
  return { ...value, title: value.title.trim(), node: value.node.trim(), theme: validateTheme(value.theme), layout: validateLayout(value.layout) };
}

export interface ConnectionHealth { paired: boolean; connected: boolean; control: boolean; network: boolean; lastUpdate: number; desktop: boolean; sensors: boolean; game: string }
export function Settings({ preferences, host, health, reconnect, save, close }: {
  preferences: Preferences;
  host: { title: string; node: string };
  health: ConnectionHealth;
  reconnect(): void;
  save(value: Preferences): void;
  close(): void;
}) {
  const [draft, setDraft] = useState(preferences);
  const [error, setError] = useState('');
  const [diagnostics, setDiagnostics] = useState<string>();
  const [preview, setPreview] = useState(false);
  const persistedTheme = useRef(preferences.theme);
  const form = useRef<HTMLFormElement>(null);
  const previewBack = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => { applyTheme(draft.theme); document.documentElement.dataset.layout = draft.layout; }, [draft.theme, draft.layout]);
  const persistedLayout = useRef(preferences.layout);
  useLayoutEffect(() => () => { applyTheme(persistedTheme.current); document.documentElement.dataset.layout = persistedLayout.current; }, []);
  useLayoutEffect(() => { if (preview) previewBack.current?.focus({ preventScroll: true }); else heading.current?.focus({ preventScroll: true }); }, [preview]);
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
      persistedTheme.current = valid.theme;
      persistedLayout.current = valid.layout;
      save(valid);
      close();
    } catch (failure) {
      setPreview(false);
      setError(failure instanceof DOMException && failure.name === 'QuotaExceededError' ? 'This display has insufficient storage. Try a smaller frame image or remove it.' : failure instanceof Error ? failure.message : 'Could not save these settings on this display.');
    }
  }
  return <div class={'settings-overlay' + (preview ? ' appearance-preview' : '')} role="dialog" aria-modal="true" aria-labelledby={preview ? 'appearance-preview-title' : 'settings-title'}
    onKeyDown={event => {
      if (event.key === 'Escape') close();
      if (event.key !== 'Tab') return;
      const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('input, select, summary, button, a[href]')).filter(item => item.getClientRects().length > 0 && !item.hasAttribute('disabled'));
      const first = items[0], last = items[items.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === heading.current)) { event.preventDefault(); last?.focus(); }
      if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    }}>
    <section class="panel settings-panel">
      <div class="settings-heading"><h2 id="settings-title" tabIndex={-1} ref={heading}>DISPLAY SETTINGS</h2><button type="button" class="settings-close" aria-label="Close settings" onClick={close}>×</button></div>
      <details class="connection-health">
        <summary>Connection health</summary>
        <p role="status">{!health.network ? 'This display reports that its network is offline.' : !health.paired ? 'Pair this display using the code in Heimdall Companion → Connect tablet.' : !health.connected ? 'Waiting for the PC. Check Wi-Fi, whether the PC is awake and whether the Heimdall desktop account is logged in.' : 'Live connection to the PC.'}</p>
        <dl>
          <dt>Permission</dt><dd>{!health.paired ? 'Not paired' : health.control ? 'Read and control' : 'Read-only — Windows actions are disabled'}</dd>
          <dt>Last update</dt><dd>{health.lastUpdate ? Math.max(0, Math.floor((Date.now() - health.lastUpdate) / 1000)) + ' seconds ago' : 'No live update received'}</dd>
          <dt>Hardware feed</dt><dd>{health.sensors ? 'Recent readings received; individual sensors can be unsupported' : 'No recent readings — use Check providers below'}</dd>
          <dt>Windows controls</dt><dd>{health.desktop ? 'Desktop helper responding' : 'Desktop helper unavailable or expired; keep the PC user logged in'}</dd>
          <dt>Game capture</dt><dd>{health.game === 'live' ? 'Capturing' : health.game === 'inactive' ? 'Ready; no active game' : 'Unavailable — use Check providers below'}</dd>
        </dl>
        <button class="control" type="button" onClick={reconnect}>Reconnect now</button>
        <p>Reconnect preserves pairing and appearance. An unreachable PC cannot reliably be distinguished from a sleeping PC or blocked network.</p>
      </details>
      <p>System button assignments are configured in Heimdall Setup → System buttons on Windows.</p>
      <form id="display-settings-form" ref={form} onSubmit={submit}>
        <h3 class="settings-section-title">Layout & appearance</h3>
        <label>Dashboard layout<select aria-label="Dashboard layout" value={draft.layout} onChange={e => setDraft({ ...draft, layout: validateLayout(e.currentTarget.value) })}>
          {Object.entries(layouts).map(([id, layout]) => <option value={id} key={id}>{layout.name}</option>)}
        </select></label>
        <p>{layouts[draft.layout].description}</p>
        <ThemeDesigner theme={draft.theme} layout={draft.layout} importLook={(theme, layout) => setDraft(old => ({ ...old, theme, layout }))} change={theme => setDraft(old => ({ ...old, theme }))} preview={() => { if (form.current?.reportValidity()) setPreview(true); }} />
        <h3 class="settings-section-title">Identity & clock</h3>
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
      <a class="support-link" href="mailto:Dev@ravencache.dev">Bugs and feature requests: Dev@ravencache.dev</a>
    </section>
    {preview && <div class="appearance-preview-toolbar" role="group" aria-label="Appearance preview">
      <span id="appearance-preview-title">Appearance preview</span>
      <button ref={previewBack} type="button" onClick={() => setPreview(false)}>Back to designer</button>
      <button type="submit" form="display-settings-form">Save look</button>
      <button type="button" onClick={close}>Cancel</button>
    </div>}
  </div>;
}
