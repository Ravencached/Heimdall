import { UnpairDialog } from './UnpairDialog';
import { render, type ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { applyTheme } from './Theme';
import { consumePairingFragment } from './Link';
import { Icon, type IconName } from './icons';
import { Splash } from './Splash';
import { Graph } from './Graph';
import { ClockScreen } from './ClockScreen';
import { Settings, loadPreferences, type Preferences } from './Preferences';
import type { ActionReply, Desktop, Game, Metric, Session, Snapshot, Telemetry, SystemButton } from './wire';
import './hud.css';
import './theme.css';
import './polish.css';
if (import.meta.env.VITE_RELEASE_THEME === 'true') document.documentElement.dataset.theme = 'release';

const base = '/api/v1';
const scannedLink = consumePairingFragment();
const immersiveLauncher = new URLSearchParams(window.location.search).get('display') === 'immersive';
const defaults = { title: 'HEIMDALL // COMMAND HUD', node: 'WORKSTATION' };
const available = (at: string | null | undefined, now: number, seconds: number) => {
  if (!at) return false;
  const age = now - Date.parse(at);
  return age >= -2500 && age < seconds * 1000;
};
function text(metric: Metric | undefined, digits = 0, suffix?: string) {
  if (!metric || metric.status !== 'live' || metric.value === null) {
    return metric?.status === 'stale' ? 'STALE' : metric?.status === 'unsupported' ? 'UNSUPPORTED' : 'N/A';
  }
  return metric.value.toFixed(digits) + (suffix ?? (metric.unit === '%' ? '%' : ' ' + metric.unit));
}
function bytes(value: number | null | undefined) {
  if (value === null || value === undefined) return 'N/A';
  if (value >= 2 ** 40) return (value / 2 ** 40).toFixed(2) + ' TiB';
  if (value >= 2 ** 30) return (value / 2 ** 30).toFixed(1) + ' GiB';
  if (value >= 2 ** 20) return (value / 2 ** 20).toFixed(1) + ' MiB';
  if (value >= 2 ** 10) return (value / 2 ** 10).toFixed(1) + ' KiB';
  return value.toFixed(0) + ' B';
}

function Heading({ icon, children }: { icon: IconName; children: ComponentChildren }) {
  return <h2><Icon name={icon} />{children}</h2>;
}
function Meter({ metric }: { metric?: Metric }) {
  const value = metric?.status === 'live' ? metric.value : null;
  return <span class="meter" aria-hidden="true">
    {Array.from({ length: 16 }, (_, i) => <i class={value !== null && value !== undefined && value >= (i + 1) * 6.25 - 3.125 ? 'lit' : ''} key={i} />)}
  </span>;
}

function Primary({ id, data }: { id: 'cpu' | 'gpu' | 'ram'; data?: Telemetry }) {
  const get = (name: string) => data?.metrics[name];
  const load = get(id + '.load');
  const temp = get(id + '.temperature');
  const clock = get(id + '.clock');
  const model = id === 'cpu' ? data?.cpu : data?.gpu;
  const vramUsed = get('gpu.vram.used')?.value;
  const vramTotal = get('gpu.vram.total')?.value;
  return <section class="panel primary">
    <Heading icon={id}>{id.toUpperCase()}</Heading>
    <div class="primary-reading">
      <strong class={load?.value == null ? 'missing' : ''}>{text(load)}</strong>
      <Meter metric={load} />
      {id !== 'ram' && <span class="temperature">{text(temp)}</span>}
    </div>
    <div class="primary-detail">
      {id === 'ram' ? <span>{bytes(get('ram.used')?.value)} / {bytes(get('ram.total')?.value)}</span> :
        <span class="ellipsize" title={id === 'cpu' ? 'Reported average core clock' : model ?? ''}>
          {model ?? 'Device unavailable'} <b class="divider">|</b> {text(clock, 0)}
          {id === 'cpu' && clock?.value != null ? ' avg' : ''}</span>}
      {id === 'gpu' && <span>VRAM {bytes(vramUsed == null ? null : vramUsed * 2 ** 20)} / {bytes(vramTotal == null ? null : vramTotal * 2 ** 20)}</span>}
    </div>
    <Graph points={load?.status === 'live' ? data?.history[id + '.load'] : null} at={data?.collectedAt} />
  </section>;
}

function Rows({ values }: { values: [string, string][] }) {
  return <dl class="readings">{values.map(([key, value]) => <div key={key}>
    <dt>{key}</dt><span aria-hidden="true" /><dd>{value}</dd>
  </div>)}</dl>;
}
function GamePanel({ game, data, close }: { game?: Game; data?: Telemetry; close(): void }) {
  const display = (value?: number | null, digits = 0, unit = '') => value == null ? '—' : value.toFixed(digits) + unit;
  const metric = (id: string) => data?.metrics[id];
  const vram = metric('gpu.vram.used')?.value;
  const maxVram = metric('gpu.vram.total')?.value;
  return <section class="panel game-panel" id="game-metrics">
    <button class="game-heading" aria-label="Collapse game metrics" onClick={close}>
      <Heading icon="game">Game performance <b>·</b> <span>{game?.process ?? (game?.status === 'inactive' ? 'No active game' : 'Capture unavailable')}</span></Heading>
      <Icon name="chevron" />
    </button>
    <div class="game-columns">
      <Rows values={[
        ['FPS (current)', display(game?.fps)], ['FPS (avg 60s)', display(game?.average, 1)],
        ['1% low', display(game?.low1)], ['0.1% low', display(game?.low01)], ['Frame time', display(game?.frameTime, 1, ' ms')]
      ]} />
      <Rows values={[
        ['GPU load', text(metric('gpu.load'))], ['GPU power', text(metric('gpu.power'))], ['GPU clock', text(metric('gpu.clock'))],
        ['VRAM', bytes(vram == null ? null : vram * 2 ** 20) + ' / ' + bytes(maxVram == null ? null : maxVram * 2 ** 20)],
        ['CPU load', text(metric('cpu.load'))]
      ]} />
      <div class="game-chart">
        <Graph points={game?.history} at={game?.collectedAt ?? undefined} grid />
        <span>{game?.reason ? game.reason.replace(/_/g, ' ') : 'Frame time (60s)'} <b>·</b> System-wide hardware</span>
      </div>
    </div>
  </section>;
}

function Control({ label, icon, disabled, active, onClick }: {
  label: string; icon: IconName; disabled?: boolean; active?: boolean; onClick?(): void;
}) {
  return <button class={'control' + (active ? ' active' : '')} aria-label={label} title={label} aria-pressed={active}
    disabled={disabled} onClick={onClick}><Icon name={icon} /><span class="media-label">{label === 'Play or pause' ? 'Play / pause' : label === 'Volume down' ? 'Quieter' : label === 'Volume up' ? 'Louder' : label}</span></button>;
}

function App() {
  const [session, setSession] = useState<Session>();
  const [hud, setHud] = useState(defaults);
  const [initialButtons, setInitialButtons] = useState<SystemButton[]>([
    { id: 'hdr', label: 'HDR', icon: 'screen', kind: 'builtin', builtin: 'hdr' },
    { id: 'clock', label: 'CLOCK MODE', icon: 'clock', kind: 'builtin', builtin: 'clock' }
  ]);
  const [preferences, setPreferences] = useState<Preferences>(loadPreferences);
  useLayoutEffect(() => { applyTheme(preferences.theme); document.documentElement.dataset.layout = preferences.layout; }, [preferences.theme, preferences.layout]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [unpairOpen, setUnpairOpen] = useState(false);
  const [unpairing, setUnpairing] = useState(false);
  const [unpairError, setUnpairError] = useState('');
  const title = preferences.title || hud.title;
  const node = preferences.node || hud.node;
  useEffect(() => { document.title = title; }, [title]);
  const [snapshot, setSnapshot] = useState<Snapshot>();
  const [received, setReceived] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [expanded, setExpanded] = useState(false);
  const [link, setLink] = useState(scannedLink.link);
  const [linkError, setLinkError] = useState(scannedLink.error ?? '');
  const [code, setCode] = useState(scannedLink.link?.code ?? '');
  const [pairError, setPairError] = useState(scannedLink.error ?? '');
  const [actionMessage, setActionMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [splash, setSplash] = useState(false);
  const [clockMode, setClockMode] = useState<'manual' | 'idle' | null>(null);
  const lastSplash = useRef<number | null>(null);
  const lastInteraction = useRef(Date.now());
  const lastSnapshotReceived = useRef(0);
  const stableSince = useRef<number | null>(null);
  useEffect(() => {
    const consume = () => {
      const scanned = consumePairingFragment(); setLink(scanned.link); setCode(scanned.link?.code ?? ''); setLinkError(scanned.error ?? '');
    };
    window.addEventListener('hashchange', consume);
    return () => window.removeEventListener('hashchange', consume);
  }, []);

  async function refreshSession() {
    const abort = new AbortController();
    const timeout = window.setTimeout(() => abort.abort(), 5000);
    try {
      const response = await fetch(base + '/session', { cache: 'no-store', signal: abort.signal });
      if (!response.ok) throw new Error();
      setSession(await response.json() as Session);
      setPairError('');
    } catch { setPairError('Heimdall is unreachable. Check the connection and retry.'); }
    finally { clearTimeout(timeout); }
  }
  useEffect(() => {
    if (session !== undefined) return;
    const retry = window.setInterval(() => void refreshSession(), 10000);
    return () => clearInterval(retry);
  }, [session]);
  useEffect(() => {
    void refreshSession();
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!session?.paired) { setSnapshot(undefined); setReceived(0); return; }
    let closed = false;
    void fetch(base + '/capabilities').then(r => r.ok ? r.json() : null)
      .then(data => { if (data && !closed) { setHud(data); if (data.buttons) setInitialButtons(data.buttons); } }).catch(() => {});
    let stream: EventSource | undefined;
    let lastMessage = Date.now();
    let nextSessionCheck = 0;
    function offline() {
      stream?.close();
      stream = undefined;
      setReceived(0);
    }
    function connect() {
      if (closed || stream || !navigator.onLine) return;
      lastMessage = Date.now();
      const current = new EventSource(base + '/telemetry/stream');
      stream = current;
      current.onmessage = event => {
        if (closed || stream !== current) return;
        try {
          const value = JSON.parse(event.data) as Snapshot;
          const at = Date.now();
          lastMessage = at;
          setSnapshot(value);
          lastSnapshotReceived.current = at;
          setReceived(at);
          setNow(at);
        } catch { /* A malformed event must never mark stale telemetry live. */ }
      };
      current.onerror = () => {
        if (closed || stream !== current) return;
        setReceived(0);
        if (Date.now() < nextSessionCheck) return;
        nextSessionCheck = Date.now() + 10000;
        const controller = new AbortController();
        const timeout = window.setTimeout(() => controller.abort(), 5000);
        void fetch(base + '/session', { cache: 'no-store', signal: controller.signal }).then(r => r.ok ? r.json() as Promise<Session> : null)
          .then(value => { if (!closed && value && !value.paired) setSession(value); }).catch(() => {})
          .finally(() => clearTimeout(timeout));
      };
    }
    function reconnect() { offline(); connect(); }
    function visible() { if (document.visibilityState === 'visible') reconnect(); }
    const watchdog = window.setInterval(() => {
      if (!closed && navigator.onLine && (!stream || Date.now() - lastMessage > 12000)) reconnect();
    }, 3000);
    window.addEventListener('offline', offline);
    window.addEventListener('online', reconnect);
    document.addEventListener('visibilitychange', visible);
    window.addEventListener('pageshow', reconnect);
    connect();
    return () => {
      closed = true;
      stream?.close();
      clearInterval(watchdog);
      window.removeEventListener('offline', offline);
      window.removeEventListener('online', reconnect);
      document.removeEventListener('visibilitychange', visible);
      window.removeEventListener('pageshow', reconnect);
    };
  }, [session?.paired]);

  async function pair(event: SubmitEvent) {
    event.preventDefault();
    if (link && link.expires <= Date.now()) { setPairError('This QR expired. Generate a new one in Windows Companion.'); return; }
    setPairError('');
    try {
      const result = await fetch(base + '/pair', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, ...(link ? { requestedControl: link.scope === 'control' } : {}) }) });
      if (!result.ok) {
        setPairError(result.status === 429 ? 'Too many attempts. Try again in a minute.' : 'Invalid or expired pairing code.');
        return;
      }
      const granted = await result.json();
      if (link?.scope === 'read' && granted.control) {
        const revoked = await fetch(base + '/session/revoke', { method: 'POST', headers: { 'X-Heimdall-CSRF': granted.csrf } });
        setPairError(revoked.ok ? 'The PC returned broader access than requested. Session revoked; update its Heimdall host.' : 'The PC returned broader access than requested. Stop Heimdall and revoke this session on Windows.');
        return;
      }
      setSession({ ...granted, paired: true });
      setCode('');
      setLink(undefined);
    } catch { setPairError('Could not reach Heimdall.'); }
  }

  async function act(category: string, action: string, label: string) {
    if (!session?.control || !session.csrf || busy) return;
    setBusy(true);
    setActionMessage(label + '…');
    const abort = new AbortController();
    const timeout = window.setTimeout(() => abort.abort(), 10000);
    try {
      const result = await fetch(base + '/actions/' + category, { method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Heimdall-CSRF': session.csrf },
        body: JSON.stringify({ action, ...(category === 'button' && activeProfile ? { profile: activeProfile } : {}) }), signal: abort.signal });
      if (!result.ok) {
        if (result.status === 403) void refreshSession();
        setActionMessage(result.status === 429 ? 'Too many requests. Wait a few seconds.' : label + ' failed');
        return;
      }
      const reply = await result.json() as ActionReply;
      const state = reply.state;
      if (state) setSnapshot(prev => prev && ({ ...prev, desktop: state }));
      const reason = reply.reason?.replace(/_/g, ' ');
      setActionMessage(reply.status === 'success' ? label + ' accepted' : reason ?? label + ' outcome unknown');
    } catch { setActionMessage(label + ' outcome unknown'); }
    finally { clearTimeout(timeout); setBusy(false); }
  }

  async function unpair() {
    if (unpairing) return;
    setUnpairing(true); setUnpairError('');
    const abort = new AbortController();
    const timeout = window.setTimeout(() => abort.abort(), 10000);
    const response = await fetch(base + '/session/revoke', { method: 'POST', signal: abort.signal, headers: { 'X-Heimdall-CSRF': session?.csrf ?? '' } }).catch(() => null);
    clearTimeout(timeout);
    setUnpairing(false);
    if (response?.ok) {
      setUnpairOpen(false);
      setSession(undefined);
      void refreshSession();
    } else setUnpairError('Could not unpair. Check the connection and try again.');
  }

  const connected = received > 0 && now - received < 5000;
  const hostNow = snapshot ? Date.parse(snapshot.sentAt) + now - lastSnapshotReceived.current : NaN;
  const displayNow = Number.isFinite(hostNow) ? hostNow : now;
  const data = connected && available(snapshot?.telemetry.collectedAt, hostNow, 15) ? snapshot?.telemetry : undefined;
  const game = connected && (snapshot?.game.status !== 'live' || available(snapshot.game.collectedAt, hostNow, 4)) ? snapshot?.game : undefined;
  const desktop: Desktop | undefined = connected && available(snapshot?.desktop.collectedAt, hostNow, 8) ? snapshot?.desktop : undefined;
  const hdrDisplays = desktop?.displays?.filter(d => d.hdrSupported === true);
  const hdr = !hdrDisplays?.length ? (desktop?.displays?.length && desktop.displays.every(d => d.hdrSupported === false) ? 'Unsupported' : 'State unknown')
    : hdrDisplays.some(d => d.hdrEnabled === null) ? 'State unknown'
      : hdrDisplays.every(d => d.hdrEnabled) ? 'ON' : hdrDisplays.every(d => !d.hdrEnabled) ? 'OFF' : 'Mixed';
  const macro = desktop?.macro;
  const macroRunning = macro?.status === 'running' || macro?.status === 'cancelling';
  const control = !!session?.control && !!desktop && !busy && !macroRunning;
  const profiles = snapshot?.profiles ?? [];
  const selectedProfile = profiles.find(p => p.id === preferences.profile) ?? profiles.find(p => p.id === snapshot?.defaultProfile) ?? profiles[0];
  const activeProfile = selectedProfile?.id;
  const deckButtons = selectedProfile?.buttons ?? snapshot?.buttons ?? initialButtons;
  const systemButtons = preferences.layout === 'controls' ? deckButtons : deckButtons.filter(b => b.quick !== false).slice(0, 4);
  function selectProfile(profile: string) {
    const next = { ...preferences, profile };
    try { localStorage.setItem('heimdall.preferences.v1', JSON.stringify(next)); setPreferences(next); }
    catch { setActionMessage('Could not save the selected profile on this display'); }
  }
  function buttonDisabled(button: SystemButton) {
    if (button.builtin === 'clock') return false;
    if (activeProfile && desktop?.buttonProtocol !== 2) return true;
    if (!control) return true;
    switch (button.builtin) {
      case 'hdr': case 'hdr-on': case 'hdr-off': return hdr === 'Unsupported' || hdr === 'State unknown';
      case 'previous': return !desktop?.canPrevious;
      case 'play-pause': return !desktop?.canToggle;
      case 'next': return !desktop?.canNext;
      case 'mute': return desktop?.muted == null;
      case 'volume-up': case 'volume-down': return desktop?.volume == null;
      default: return false;
    }
  }

  useEffect(() => {
    if (!preferences.splash || settingsOpen || unpairOpen || !session?.paired || !connected || splash || busy || macroRunning || game?.status === 'live'
      || document.visibilityState !== 'visible' || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const shown = lastSplash.current;
    if (shown !== null && (now - shown < 60 * 60 * 1000 || now - lastInteraction.current < 60 * 1000)) return;
    lastSplash.current = now;
    setSplash(true);
  }, [session?.paired, connected, splash, busy, macroRunning, game?.status, now, preferences.splash, settingsOpen, unpairOpen]);

  function dismissSplash() {
    lastInteraction.current = Date.now();
    setSplash(false);
  }

  const stable = !!session?.paired && !!data && !busy && !macroRunning && !settingsOpen && !unpairOpen && game?.status === 'inactive';
  useEffect(() => {
    if (!session?.paired) {
      stableSince.current = null;
      setClockMode(null);
      return;
    }
    if (!stable) {
      stableSince.current = null;
      if (clockMode === 'idle') setClockMode(null);
      return;
    }
    stableSince.current ??= now;
    const idleFor = now - Math.max(stableSince.current, lastInteraction.current);
    if (preferences.idleMinutes > 0 && !clockMode && !splash && idleFor >= preferences.idleMinutes * 60 * 1000 && document.visibilityState === 'visible')
      setClockMode('idle');
  }, [session?.paired, stable, clockMode, splash, now, preferences.idleMinutes]);

  function dismissClock() {
    lastInteraction.current = Date.now();
    setClockMode(null);
  }

  return <main class={'hud' + (expanded ? ' expanded' : '')}
    onPointerDown={() => { lastInteraction.current = Date.now(); }}
    onKeyDown={() => { lastInteraction.current = Date.now(); }}>

    <header class="hud-header">
      <div class="brand"><Icon name="tree" /><h1 title={title}>{title}</h1></div>
      <div class="node">NODE: {node} <i /> <span class={connected ? 'online' : 'offline'}>{connected ? 'ONLINE' : session?.paired ? 'CONNECTION LOST' : 'PAIRING'} <b /></span>
        <i /> <time>{new Date(displayNow).toLocaleTimeString([], { timeZone: preferences.timeZone, hour12: false })}</time>
        {!immersiveLauncher && document.fullscreenEnabled && <button class="fullscreen" aria-label="Toggle fullscreen" onClick={() => {
          void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => {});
        }}><Icon name="fullscreen" /></button>}
      </div>
    </header>

    {!session?.paired ? <section class="panel pairing">
      <Heading icon="tree">Pair Heimdall</Heading>
      {session ? <form onSubmit={pair}>
        {link && <p class="link-offer">Scanned PC: {location.host}. Requested access: <strong>{link.scope === 'control' ? 'read and Windows controls' : 'read-only'}</strong>.
          {' '}{now >= link.expires ? 'QR expired. Generate another on the PC.' : 'Confirm below to link this display. Only scan a QR shown by your own PC.'}</p>}
        <label for="pair-code">Enter the pairing code generated on {node}.</label>
        <input id="pair-code" value={code} onInput={event => { setCode(event.currentTarget.value); setPairError(''); setLink(undefined); setLinkError(''); }} autoComplete="one-time-code"
          inputMode="numeric" maxLength={10} pattern="[0-9]{10}" aria-describedby="pair-help pair-result" aria-invalid={pairError.startsWith('Invalid or expired') ? true : undefined} required />
        <button class="control" disabled={!!link && now >= link.expires}>Pair device</button>
      </form> : pairError ? <button class="control" onClick={refreshSession}>Retry connection</button> : <p>Connecting…</p>}
      <p id="pair-result" role="status">{pairError || linkError}</p>
      <p id="pair-help">On Windows, open Heimdall Companion → Connect tablet → Pair. Codes are one-time and expire after ten minutes. Choose read-only for a display without Windows controls.</p>
    </section> : <>
      <div class="primary-grid">
        <Primary id="cpu" data={data} /><Primary id="gpu" data={data} /><Primary id="ram" data={data} />
      </div>
      <div class="secondary-grid">
        <section class="panel temp-panel">
          <Heading icon="temp">Temperatures</Heading>
          <Rows values={[
            ['CPU package', text(data?.metrics['cpu.temperature'])], ['GPU edge', text(data?.metrics['gpu.temperature'])],
            ['GPU hotspot', text(data?.metrics['gpu.hotspot'])], ['VRAM temp', text(data?.metrics['gpu.junction'])]
          ]} />
        </section>
        <section class="panel disk-panel">
          <Heading icon="disk">Storage</Heading>
          <div class="volumes">
            {!data?.volumes.length && <span class="missing">Volumes unavailable</span>}
            {data?.volumes.map(volume => <div class="volume" key={volume.name}>
              <div class="volume-title"><span class="ellipsize">{volume.name} {volume.label}</span><strong>{text(volume.used, 1)}</strong></div>
              <div class="volume-detail">
                {volume.used.value === null ? <span class="disk-unavailable">N/A</span>
                  : <progress max={100} value={volume.used.value} aria-label={volume.name + ' used'} />}
                <span>{bytes(volume.free.value)} free</span>
              </div>
              {(volume.read.value !== null || volume.write.value !== null) && <small>R {bytes(volume.read.value)}/s &nbsp; W {bytes(volume.write.value)}/s</small>}
            </div>)}
          </div>
        </section>
        <button class="panel fps" aria-controls="game-metrics" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          <span class="fps-heading"><Icon name="game" /> FPS</span>
          <strong>{game?.fps == null ? '—' : game.fps.toFixed(0)}</strong>
          <Icon name="chevron" />
          <small title={game?.reason?.replace(/_/g, ' ') ?? undefined}>{game?.process ?? (game?.status === 'inactive' ? 'No active game' : 'Capture unavailable')}</small>
        </button>
      </div>
      {expanded && <GamePanel game={game} data={data} close={() => setExpanded(false)} />}
      <div class="ornament" aria-hidden="true"><span /><img class="ornament-art" src="/ui/ornament.png" alt="" width="54" height="14" /><span /></div>
      <div class="control-grid">
        <section class="panel control-panel">
          <Heading icon="music">Media controls</Heading>
          <div class="media-buttons">
            <Control label="Previous" icon="previous" disabled={!control || !desktop?.canPrevious} onClick={() => void act('media', 'previous', 'Previous')} />
            <Control label="Play or pause" icon={desktop?.playback === 'Playing' ? 'pause' : 'play'} active={desktop?.playback === 'Playing'}
              disabled={!control || !desktop?.canToggle} onClick={() => void act('media', 'toggle', 'Play/pause')} />
            <Control label="Next" icon="next" disabled={!control || !desktop?.canNext} onClick={() => void act('media', 'next', 'Next')} />
            <Control label="Volume down" icon="down" disabled={!control || desktop?.volume == null} onClick={() => void act('audio', 'down', 'Volume down')} />
            <Control label="Volume up" icon="up" disabled={!control || desktop?.volume == null} onClick={() => void act('audio', 'up', 'Volume up')} />
            <Control label={desktop?.muted ? 'Unmute' : 'Mute'} icon={desktop?.muted ? 'mute' : 'volume'} active={desktop?.muted === true}
              disabled={!control || desktop?.muted == null} onClick={() => void act('audio', 'mute', 'Mute')} />
          </div>
          <div class="control-caption"><span class="ellipsize" title={desktop?.app ?? ''}>
            {!desktop ? snapshot?.desktop.reason?.replace(/_/g, ' ') ?? 'Desktop session unavailable' : desktop.app ? [desktop.track, desktop.artist].filter(Boolean).join(' · ') || desktop.app : 'No compatible media session'}
          </span><span>{desktop?.volume == null ? '' : (desktop.muted ? 'Muted ' : '') + desktop.volume + '%'}</span></div>
        </section>
        <section class="panel control-panel">
          <Heading icon="settings">System controls</Heading>
          {profiles.length > 1 && <label class="profile-picker">Profile <select aria-label="Button profile" value={activeProfile} onChange={e => selectProfile(e.currentTarget.value)}>{profiles.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>}
          <div class={'system-buttons' + (preferences.layout === 'controls' ? ' macro-deck' : '')} style={preferences.layout === 'controls' ? { '--deck-columns': String(Math.max(1, Math.min(4, systemButtons.length))) } : { gridTemplateColumns: `repeat(${Math.max(1, systemButtons.length)}, minmax(0, 1fr))` }}>
            {systemButtons.map(button => <button key={button.id} aria-label={button.label}
              class={'control' + (button.builtin === 'hdr' ? ' hdr' + (hdr === 'ON' ? ' active' : '') : '')}
              disabled={buttonDisabled(button)} title={button.label}
              aria-pressed={button.builtin === 'hdr' && (hdr === 'ON' || hdr === 'OFF') ? hdr === 'ON' : undefined}
              aria-describedby={button.builtin === 'hdr' ? 'button-state-' + button.id : undefined}
              style={button.color && /^#[0-9a-f]{6}$/i.test(button.color) ? { borderColor: button.color } : {}}
              onClick={() => button.builtin === 'clock' ? setClockMode('manual') : void act('button', button.id, button.label)}>
              <span><Icon name={button.icon as IconName} />{button.label}</span>
              {button.builtin === 'hdr' && <b id={'button-state-' + button.id}>{hdr}</b>}
            </button>)}
          </div>
          {!systemButtons.length && <p>No Overview quick actions assigned. Choose the Controls layout to see this profile's deck.</p>}
          {macro && <div class="macro-progress" role="status">
            <span>Macro {macro.status}: step {macro.step}/{macro.total}{macro.reason ? ' · ' + macro.reason.replace(/_/g, ' ') : ''}</span>
            {macroRunning && session?.control && <button class="control" disabled={busy || macro.status === 'cancelling'} onClick={() => void act('macro', macro.id, 'Cancel macro')}>Cancel macro</button>}
          </div>}
          <div class="control-caption" role="status">{snapshot?.buttonsError ? 'Button configuration invalid — check Windows Setup' : activeProfile && desktop && desktop.buttonProtocol !== 2 ? 'Update the Windows desktop helper to use profiles' : actionMessage || desktop?.reason?.replace(/_/g, ' ') || (!session.control ? 'Read-only session' : '')}</div>
        </section>
      </div>
    </>}
    <footer class="hud-footer">
      <button onClick={() => setSettingsOpen(true)}><Icon name="settings" /> Settings</button>
      <div class="footer-status"><span class={connected ? 'online' : 'offline'}><b /> {node}</span>
        {session?.csrf && <button onClick={() => { setUnpairError(''); setUnpairOpen(true); }}>Unpair</button>}</div>
    </footer>
    {unpairOpen && <UnpairDialog busy={unpairing} error={unpairError} cancel={() => setUnpairOpen(false)} confirm={() => void unpair()} />}
    {clockMode && <ClockScreen now={displayNow} node={node} timeZone={preferences.timeZone} online={connected} dismiss={dismissClock} />}
    {splash && <Splash dismiss={dismissSplash} />}
    {settingsOpen && <Settings preferences={preferences} host={hud}
      health={{ paired: !!session?.paired, connected, control: !!session?.control, network: navigator.onLine, lastUpdate: received, desktop: !!desktop, sensors: !!data, game: game?.status ?? 'unavailable' }}
      reconnect={() => window.dispatchEvent(new Event('pageshow'))} save={setPreferences} close={() => {
      lastInteraction.current = Date.now();
      setSettingsOpen(false);
    }} />}
  </main>;
}
render(<App />, document.getElementById('app')!);
