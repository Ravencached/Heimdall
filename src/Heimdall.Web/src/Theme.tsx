import { useEffect, useRef, useState } from 'preact/hooks';
import { validateLayout, type Layout } from './Layouts';

export const frameNames = { original: 'Original', metal: 'Brushed metal', runes: 'Runic', neon: 'Neon', minimal: 'Minimal', none: 'No frame', image: 'My image' };
export type FrameStyle = keyof typeof frameNames;
export interface ThemeColors { accent: string; trim: string; background: string; surface: string; text: string; status: string }
export interface ThemeSettings { palette: string; colors: ThemeColors; frame: FrameStyle; image: string | null; imageName: string; slice: number; width: number }
const originalColors: ThemeColors = { accent: '#71e7d4', trim: '#a87b43', background: '#050c0b', surface: '#071512', text: '#d0e4d6', status: '#86eb58' };
export const defaultTheme: ThemeSettings = { palette: 'original', colors: originalColors, frame: 'original', image: null, imageName: '', slice: 10, width: 28 };
export const palettes: { id: string; name: string; colors: ThemeColors }[] = [
  { id: 'original', name: 'Original', colors: originalColors },
  { id: 'bifrost', name: 'Bifrost', colors: { accent: '#c6a3ff', trim: '#9673d8', background: '#0b0814', surface: '#161024', text: '#ede4ff', status: '#9ce8b1' } },
  { id: 'ember', name: 'Ember', colors: { accent: '#ffc56b', trim: '#cf8740', background: '#100a07', surface: '#21140d', text: '#ffecd6', status: '#b9e77e' } },
  { id: 'frost', name: 'Frost', colors: { accent: '#80d4ff', trim: '#629fc7', background: '#050d16', surface: '#0a1b2a', text: '#dcefff', status: '#7ce6c5' } },
  { id: 'mono', name: 'Monochrome', colors: { accent: '#e4e4e4', trim: '#929292', background: '#080808', surface: '#171717', text: '#eeeeee', status: '#c8e8c8' } },
  { id: 'daylight', name: 'Daylight', colors: { accent: '#075b78', trim: '#856126', background: '#dce6e8', surface: '#f3f7f7', text: '#16252a', status: '#23672c' } }
];
const hex = /^#[0-9a-f]{6}$/i;
const colorKeys = Object.keys(originalColors) as (keyof ThemeColors)[];
export function validateTheme(value: unknown): ThemeSettings {
  const t = value as ThemeSettings;
  if (!t || !Object.prototype.hasOwnProperty.call(frameNames, t.frame) || typeof t.palette !== 'string'
    || !['custom', ...palettes.map(p => p.id)].includes(t.palette) || !t.colors
    || colorKeys.some(key => !hex.test(t.colors[key])) || !Number.isInteger(t.slice) || t.slice < 2 || t.slice > 30
    || !Number.isInteger(t.width) || t.width < 6 || t.width > 40
    || typeof t.imageName !== 'string' || t.imageName.length > 80
    || (t.image !== null && (typeof t.image !== 'string' || t.image.length > 1_000_000 || !/^data:image\/(png|jpeg|webp);base64,[a-z0-9+/]+={0,2}$/i.test(t.image)))
    || t.frame === 'image' && !t.image) throw new Error('Choose a supported frame and valid six-digit hex colors.');
  return { palette: t.palette, colors: Object.fromEntries(colorKeys.map(key => [key, t.colors[key].toLowerCase()])) as unknown as ThemeColors,
    frame: t.frame, image: t.image, imageName: t.imageName, slice: t.slice, width: t.width };
}
function rgb(color: string) { return [1, 3, 5].map(i => parseInt(color.slice(i, i + 2), 16)); }
function mix(a: string, b: string, amount: number) { const x = rgb(a), y = rgb(b); return '#' + x.map((v, i) => Math.round(v * (1 - amount) + y[i] * amount).toString(16).padStart(2, '0')).join(''); }
function luminance(color: string) { return rgb(color).map(v => { const n = v / 255; return n <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4; }).reduce((sum, v, i) => sum + v * [.2126, .7152, .0722][i], 0); }
export function contrast(a: string, b: string) { const x = luminance(a), y = luminance(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); }
export function readableText(background: string) { return contrast('#f5f7fa', background) > contrast('#101419', background) ? '#f5f7fa' : '#101419'; }
const variables = ['ink', 'mint', 'muted', 'teal', 'brass', 'green', 'panel', 'theme-bg', 'theme-surface', 'theme-raised', 'theme-edge', 'theme-soft', 'theme-trim-soft', 'theme-accent-soft', 'theme-status-ink', 'theme-dim', 'theme-shadow'];
let appliedImage: string | null | undefined;
export function applyTheme(theme: ThemeSettings) {
  const root = document.documentElement;
  root.dataset.frame = theme.frame;
  root.style.setProperty('--theme-frame-width', theme.width + 'px');
  root.style.setProperty('--theme-frame-slice', theme.slice + '%');
  if (appliedImage !== theme.image) {
    if (theme.image) root.style.setProperty('--theme-frame-art', `url("${theme.image}")`); else root.style.removeProperty('--theme-frame-art');
    appliedImage = theme.image;
  }
  if (theme.palette === 'original') {
    delete root.dataset.palette;
    for (const key of variables) root.style.removeProperty('--' + key);
    return;
  }
  root.dataset.palette = 'custom';
  const c = theme.colors;
  const muted = mix(c.text, c.surface, .25);
  const values: Record<string, string> = {
    ink: c.text, mint: mix(c.text, c.accent, .18), muted: contrast(muted, c.surface) >= 4.5 ? muted : c.text, teal: c.accent, brass: c.trim, green: c.status, panel: c.surface,
    'theme-bg': c.background, 'theme-surface': c.surface, 'theme-raised': mix(c.surface, c.accent, .08),
    'theme-edge': mix(c.accent, c.surface, .45), 'theme-soft': mix(c.surface, c.text, .12),
    'theme-trim-soft': c.trim + '60', 'theme-accent-soft': c.accent + '50', 'theme-status-ink': readableText(c.status),
    'theme-dim': mix(c.background, c.surface, .35), 'theme-shadow': readableText(c.surface) === '#101419' ? '#00000020' : '#000000a0'
  };
  for (const [key, value] of Object.entries(values)) if (root.style.getPropertyValue('--' + key) !== value) root.style.setProperty('--' + key, value);
}

async function frameImage(file: File) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 5 * 1024 * 1024) throw new Error('Choose a PNG, JPEG or WebP image up to 5 MiB.');
  const url = await new Promise<string>((resolve, reject) => { const reader = new FileReader(); reader.onload = () => resolve(String(reader.result)); reader.onerror = () => reject(new Error('This image could not be read.')); reader.readAsDataURL(file); });
  {
    const image = new Image();
    await new Promise<void>((resolve, reject) => { image.onload = () => resolve(); image.onerror = () => reject(new Error('This image could not be read.')); image.src = url; });
    if (image.naturalWidth > 4096 || image.naturalHeight > 4096 || image.naturalWidth < 16 || image.naturalHeight < 16) throw new Error('Use an image between 16 and 4096 pixels on each side.');
    const scale = Math.min(1, 2048 / image.naturalWidth, 2048 / image.naturalHeight);
    const canvas = document.createElement('canvas'); canvas.width = Math.round(image.naturalWidth * scale); canvas.height = Math.round(image.naturalHeight * scale);
    const context = canvas.getContext('2d'); if (!context) throw new Error('Image processing is unavailable on this display.');
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL('image/webp', .88);
    if (data.length > 1_000_000) throw new Error('This frame is too detailed to save locally. Use a smaller or simpler image.');
    return data;
  }
}

export function encodeAppearance(theme: ThemeSettings, layout: Layout) {
  return JSON.stringify({ format: 'heimdall-appearance', version: 1, theme: validateTheme(theme), layout: validateLayout(layout) }, null, 2);
}
export async function decodeAppearance(file: File): Promise<{ theme: ThemeSettings; layout: Layout }> {
  if (file.size > 1_100_000) throw new Error('Appearance packs must be smaller than 1.1 MB.');
  const pack = JSON.parse(await file.text());
  if (!pack || pack.format !== 'heimdall-appearance' || pack.version !== 1
    || Object.keys(pack).some(k => !['format', 'version', 'theme', 'layout'].includes(k))) throw new Error('Use a supported Heimdall appearance pack (version 1).');
  const theme = validateTheme(pack.theme);
  const layout = validateLayout(pack.layout);
  if (theme.image) {
    const [header, encoded] = theme.image.split(',');
    const bytes = Uint8Array.from(atob(encoded), c => c.charCodeAt(0));
    theme.image = await frameImage(new File([bytes], 'frame', { type: header.slice(5, header.indexOf(';')) }));
  }
  return { theme, layout };
}
export function ThemeDesigner({ theme, layout, importLook, change, preview }: { theme: ThemeSettings; layout: Layout; importLook(theme: ThemeSettings, layout: Layout): void; change(value: ThemeSettings): void; preview(): void }) {
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false); const [hexDrafts, setHexDrafts] = useState<Partial<ThemeColors>>({});
  const alive = useRef(true); const imageJob = useRef(0); const latest = useRef(theme); latest.current = theme;
  useEffect(() => () => { alive.current = false; }, []);
  useEffect(() => { setHexDrafts({}); }, [theme.palette]);
  const textContrast = Math.min(contrast(theme.colors.text, theme.colors.surface), contrast(theme.colors.text, theme.colors.background));
  const accentContrast = contrast(theme.colors.accent, theme.colors.surface);
  const statusContrast = contrast(theme.colors.status, theme.colors.surface);
  const labels: Record<keyof ThemeColors, string> = { accent: 'Accent', trim: 'Frame and trim', background: 'Background', surface: 'Panel', text: 'Text', status: 'Live status' };
  function color(key: keyof ThemeColors, value: string) { if (hex.test(value)) { change({ ...theme, palette: 'custom', colors: { ...theme.colors, [key]: value.toLowerCase() } }); setHexDrafts(old => ({ ...old, [key]: value.toLowerCase() })); } }
  return <details class="theme-designer">
    <summary>Theme designer <span>Frames · palettes · custom colors</span></summary>
    <p>Changes preview immediately. Save to keep them; Cancel restores your saved look.</p>
    <div class="appearance-pack-actions">
      <button class="control" type="button" onClick={() => {
        try {
          const content = encodeAppearance(theme, layout);
          if (window.HeimdallAppearance) { window.HeimdallAppearance.exportPack(content); return; }
          const url = URL.createObjectURL(new Blob([content], { type: 'application/json' }));
          const link = document.createElement('a'); link.href = url; link.download = 'Heimdall-appearance.json'; document.body.appendChild(link); link.click(); link.remove();
          window.setTimeout(() => URL.revokeObjectURL(url), 30000);
        } catch { setError('Could not export this appearance.'); }
      }}>Export appearance</button>
      <label>Import appearance pack<input aria-label="Import appearance pack" type="file" accept="application/json,.json" disabled={busy} onChange={async e => {
        const input = e.currentTarget; const file = input.files?.[0]; if (!file) return;
        const job = ++imageJob.current; setBusy(true); setError('');
        try { const pack = await decodeAppearance(file); if (alive.current && job === imageJob.current) { setHexDrafts({}); importLook(pack.theme, pack.layout); } }
        catch (failure) { if (alive.current && job === imageJob.current) setError(failure instanceof SyntaxError ? 'This is not a valid JSON appearance pack.' : failure instanceof Error ? failure.message : 'Could not import appearance.'); }
        finally { input.value = ''; if (alive.current && job === imageJob.current) setBusy(false); }
      }} /></label>
    </div>
    <p>Packs contain only appearance and layout. Names, pairing, credentials and executable buttons are excluded. Import previews first; Save keeps it.</p>
    <div class="palette-presets" aria-label="Color palettes">{palettes.map(palette => <button type="button" class={'palette-choice' + (theme.palette === palette.id ? ' selected' : '')}
      aria-pressed={theme.palette === palette.id} onClick={() => { setHexDrafts({}); change({ ...theme, palette: palette.id, colors: { ...palette.colors } }); }} key={palette.id}>
      <span class="palette-swatches" aria-hidden="true">{[palette.colors.background, palette.colors.accent, palette.colors.trim].map(c => <i style={{ backgroundColor: c }} />)}</span>{palette.name}
    </button>)}</div>
    <div class="theme-colors">{colorKeys.map(key => <div class="theme-color" key={key}><label for={'color-' + key}>{labels[key]}</label><div>
      <input id={'color-' + key} type="color" aria-label={labels[key] + ' color picker'} value={theme.colors[key]} onInput={e => color(key, e.currentTarget.value)} />
      <input aria-label={labels[key] + ' hex'} value={hexDrafts[key] ?? theme.colors[key]} maxLength={7} pattern="#[a-fA-F0-9]{6}" required spellcheck={false}
        onInput={e => { const value = e.currentTarget.value; setHexDrafts(old => ({ ...old, [key]: value })); color(key, value); }} />
    </div></div>)}</div>
    <p class={textContrast < 4.5 || accentContrast < 3 || statusContrast < 3 ? 'contrast-warning' : ''} role="status">Text contrast {textContrast.toFixed(1)}:1 · accent {accentContrast.toFixed(1)}:1 · live status {statusContrast.toFixed(1)}:1
      {(textContrast < 4.5 || accentContrast < 3 || statusContrast < 3) && ' — low contrast; try lighter colors on dark panels or darker colors on light panels.'}</p>
    <button class="control theme-small-button" type="button" onClick={() => { setHexDrafts({}); change({ ...theme, palette: 'custom', colors: { ...theme.colors, text: readableText(theme.colors.surface) } }); }}>Choose readable text</button>
    <h3 class="settings-section-title">Dashboard border</h3>
    <p>Choose the edge artwork, then set its thickness. Preview shows the full dashboard before saving.</p>
    <label>Frame style<select aria-label="Frame style" value={theme.frame} onChange={e => {
      const frame = e.currentTarget.value as FrameStyle;
      if (frame === 'image' && !theme.image) { setError('Choose a frame image below first.'); return; }
      imageJob.current++; setBusy(false);
      setError(''); change({ ...theme, frame });
    }}>{Object.entries(frameNames).map(([key, name]) => <option value={key} key={key}>{name}</option>)}</select></label>
    <div class="frame-gallery" aria-label="Frame previews">{(['metal', 'runes', 'neon', 'minimal'] as const).map(frame =>
      <button type="button" aria-pressed={theme.frame === frame} class={theme.frame === frame ? 'selected' : ''} key={frame}
        onClick={() => { imageJob.current++; setBusy(false); setError(''); change({ ...theme, frame }); }}>
        <img src={'/frames/' + frame + '.png'} alt="" loading="lazy" /><span>{frameNames[frame]}</span>
      </button>)}</div>
    {theme.frame !== 'none' && <div class="border-sizing">
      <label>Border thickness <output>{theme.width}px</output><input aria-label="Border thickness" type="range" min={6} max={40} value={theme.width} onInput={e => change({ ...theme, width: Number(e.currentTarget.value) })} /></label>
      <div class="border-presets" role="group" aria-label="Border thickness presets">{[[16, 'Subtle'], [28, 'Balanced'], [40, 'Bold']].map(([width, name]) => <button class="control" type="button" aria-pressed={theme.width === width} onClick={() => change({ ...theme, width: Number(width) })} key={width}>{name}<small>{width}px</small></button>)}</div>
      <p>The dashboard keeps space inside the border. Smaller displays fit the expanded view automatically.</p>
      <button class="control theme-small-button" type="button" onClick={preview}>Preview border on dashboard</button>
    </div>}
    <label>Use my frame image<input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={async e => {
      const input = e.currentTarget; const file = input.files?.[0]; if (!file) return;
      const job = ++imageJob.current;
      setBusy(true); setError('');
      try { const image = await frameImage(file); if (alive.current && imageJob.current === job) change({ ...latest.current, frame: 'image', image, imageName: file.name.slice(0, 80) }); }
      catch (failure) { if (alive.current && imageJob.current === job) setError(failure instanceof Error ? failure.message : 'Could not load the frame.'); }
      finally { input.value = ''; if (alive.current && imageJob.current === job) setBusy(false); }
    }} /></label>
    <p>PNG, JPEG or WebP. The outer edges become the frame; the center is left open. Images stay on this display and are never uploaded.</p>
    <p>If no image picker opens in the Android app, update the client to the current release.</p>
    {busy && <p role="status">Preparing frame…</p>}
    {theme.image && <><p>{theme.imageName || 'Custom frame image'}</p>
      <label>Image edge slice: {theme.slice}%<input aria-label="Image edge slice" type="range" min={2} max={30} value={theme.slice} onInput={e => change({ ...theme, slice: Number(e.currentTarget.value) })} /></label>
      <button class="control theme-small-button" type="button" onClick={() => { imageJob.current++; setBusy(false); setError(''); change({ ...theme, image: null, imageName: '', frame: theme.frame === 'image' ? 'original' : theme.frame }); }}>Remove frame image</button>
    </>}
    {error && <p role="alert">{error}</p>}
    <button class="control theme-small-button" type="button" onClick={preview}>Preview dashboard</button>
    <button class="control theme-small-button" type="button" onClick={() => { imageJob.current++; setBusy(false); setError(''); setHexDrafts({}); change({ ...defaultTheme, colors: { ...defaultTheme.colors } }); }}>Reset appearance</button>
  </details>;
}

