import { useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { Sample } from './wire';

export function Graph({ points, at, scale = 100, grid = false }: {
  points?: Sample[] | null; at?: string; scale?: number; grid?: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const update = useRef<() => void>();
  const latest = useRef({ points, at, scale, grid });
  latest.current = { points, at, scale, grid };
  const [max, setMax] = useState(grid ? 40 : scale);

  useLayoutEffect(() => {
    const visible = canvas.current!;
    const visibleContext = visible.getContext('2d', { alpha: false });
    const buffer = document.createElement('canvas');
    const bufferContext = buffer.getContext('2d', { alpha: false });
    if (!visibleContext || !bufferContext) return;
    const context: CanvasRenderingContext2D = visibleContext;
    const brush: CanvasRenderingContext2D = bufferContext;
    let timer = 0, lastPaint = -Infinity, previousLast = NaN, previousCount = 0;

    function paint() {
      if (timer) { clearTimeout(timer); timer = 0; }
      if (document.hidden) return;
      const input = latest.current;
      const end = input.at ? Date.parse(input.at) : NaN;
      const samples = input.points ?? [];
      const rect = visible.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      const width = Math.max(1, Math.round(rect.width * ratio));
      const height = Math.max(1, Math.round(rect.height * ratio));
      // Resizing clears a canvas: only do it for an actual layout/DPI change.
      if (buffer.width !== width || buffer.height !== height) { buffer.width = width; buffer.height = height; }
      const style = getComputedStyle(visible);
      // Opaque full-frame paints avoid transparent SRC_COPY artifacts on older
      // Android WebView/GPU combinations, including ghosted sibling controls.
      brush.fillStyle = style.backgroundColor;
      brush.fillRect(0, 0, width, height);
      if (input.grid) {
        brush.strokeStyle = getComputedStyle(document.documentElement).getPropertyValue('--theme-edge').trim() || '#2f5849';
        brush.lineWidth = Math.max(.5, ratio * .5);
        brush.beginPath();
        for (let i = 0; i <= 8; i++) { brush.moveTo(i * width / 8, 0); brush.lineTo(i * width / 8, height); }
        for (let i = 0; i <= 4; i++) { brush.moveTo(0, i * height / 4); brush.lineTo(width, i * height / 4); }
        brush.stroke();
      }
      const ceiling = input.grid ? Math.max(40, Math.ceil(Math.max(0, ...samples.map(p => p.value)) / 10) * 10) : input.scale;
      setMax(value => value === ceiling ? value : ceiling);
      let previous = -Infinity;
      brush.beginPath();
      for (const point of samples) {
        const stamp = Date.parse(point.at);
        const x = width - ratio - (end - stamp) * (width - 2 * ratio) / 60000;
        if (!Number.isFinite(x) || !Number.isFinite(point.value) || x < 0 || stamp > end) continue;
        const y = height - 2 * ratio - Math.min(1, Math.max(0, point.value / ceiling)) * (height - 4 * ratio);
        if (stamp - previous > (input.grid ? 2200 : 3500)) brush.moveTo(x, y);
        else brush.lineTo(x, y);
        previous = stamp;
      }
      brush.strokeStyle = style.color;
      brush.lineWidth = 1.2 * ratio;
      brush.lineJoin = 'round';
      brush.stroke();
      if (visible.width !== width || visible.height !== height) { visible.width = width; visible.height = height; }
      // The complete opaque frame replaces the trace in one draw, without a
      // visible clear or the WebView's problematic transparent copy blend.
      context.drawImage(buffer, 0, 0);
      lastPaint = performance.now();
      previousLast = samples.length ? Date.parse(samples[samples.length - 1].at) : NaN;
      previousCount = samples.length;
    }
    function queue() {
      const input = latest.current;
      const samples = input.points ?? [];
      const first = samples.length ? Date.parse(samples[0].at) : NaN;
      const last = samples.length ? Date.parse(samples[samples.length - 1].at) : NaN;
      // Expired data and process/history resets must never linger on screen.
      const reset = !samples.length || !Number.isFinite(previousLast) || first > previousLast || last < previousLast
        || (previousCount < 2 && samples.length >= 2);
      const remaining = 5000 - (performance.now() - lastPaint);
      if (reset || remaining <= 0) paint();
      else if (!timer && !document.hidden) timer = window.setTimeout(paint, remaining);
    }
    update.current = queue;
    const resize = new ResizeObserver(paint);
    resize.observe(visible);
    const theme = new MutationObserver(paint);
    theme.observe(document.documentElement, { attributes: true, attributeFilter: ['style', 'data-palette'] });
    const visibility = () => { if (document.hidden) { clearTimeout(timer); timer = 0; } else paint(); };
    document.addEventListener('visibilitychange', visibility);
    paint();
    return () => { if (timer) clearTimeout(timer); resize.disconnect(); theme.disconnect(); document.removeEventListener('visibilitychange', visibility); update.current = undefined; };
  }, []);
  useLayoutEffect(() => { update.current?.(); }, [points, at, scale, grid]);

  const values = (points ?? []).map(point => point.value).filter(Number.isFinite);
  const summary = values.length ? `${grid ? 'Frame time' : 'Utilization'} history: ${values.length} samples, minimum ${Math.min(...values).toFixed(1)}, maximum ${Math.max(...values).toFixed(1)} ${grid ? 'milliseconds' : 'percent'}. Charts refresh every five seconds.` : 'History unavailable.';
  return <div role="img" aria-label={summary} class={grid ? 'graph frame-graph' : 'graph'} title="History updates every five seconds">
    <canvas ref={canvas} aria-hidden="true" />
    {grid && <div class="axis"><span>{max} ms</span><span>{(max / 2).toFixed(0)} ms</span><span>0 ms</span></div>}
  </div>;
}
