const paths = {
  keyboard: 'M2 5h20v14H2zM5 9h1m3 0h1m3 0h1m3 0h2M5 12h1m3 0h1m3 0h1m3 0h2M6 16h12',
  launch: 'M14 3h7v7m0-7L10 14M11 4H3v17h17v-8',
  tree: 'M12 2v20m0-4-6 4m6-4 6 4M12 13l-5-4-4 1m4-1-1-5m6 9 5-4 4 1m-4-1 1-5M12 8 9 4m3 4 3-4M4 13l3 2m13-2-3 2M3 6l2 1m16-1-2 1',
  cpu: 'M6 6h12v12H6zM9 2v4m6-4v4M9 18v4m6-4v4M2 9h4m-4 6h4m12-6h4m-4 6h4',
  gpu: 'M2 5h20v14H2zM1 3v18m6-9a3 3 0 1 0 6 0 3 3 0 1 0-6 0m9-2h3m-3 4h3',
  ram: 'M2 5h20v13H2zM5 8h3v6H5zm6 0h3v6h-3zm6 0h2v6h-2zM4 18v3m4-3v3m4-3v3m4-3v3m4-3v3',
  temp: 'M9 14V5a3 3 0 0 1 6 0v9a5 5 0 1 1-6 0Zm3-6v9m0 0a1 1 0 1 0 0 2 1 1 0 0 0 0-2m5-10h3m-3 4h2',
  disk: 'M3 6a9 3 0 1 0 18 0A9 3 0 1 0 3 6zm0 0v12c0 4 18 4 18 0V6M3 12c0 4 18 4 18 0',
  game: 'M7 6h10c3 0 4 3 5 8 1 5-2 5-5 1H7c-3 4-6 4-5-1 1-5 2-8 5-8Zm0 3v5m-2.5-2.5h5m6-1.5h.1m3 3h.1',
  music: 'M8 17V5l12-2v12M8 8l12-2M8 17c0 3-6 4-6 1s6-4 6-1Zm12-2c0 3-6 4-6 1s6-4 6-1Z',
  settings: 'M10 2h4l1 3 3-1 2 3-2 2 1 2 3 1v3l-3 1-1 2 1 2-3 2-2-2h-2l-2 2-3-2 1-2-1-2-3-1v-3l3-1 1-2-2-2 2-3 3 1zM9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
  volume: 'M3 9h4l5-5v16l-5-5H3zM15 8a5 5 0 0 1 0 8m3-11a9 9 0 0 1 0 14',
  mute: 'M3 9h4l5-5v16l-5-5H3zm13 0 5 6m0-6-5 6',
  down: 'M2 9h4l5-5v16l-5-5H2zm13 3h7',
  up: 'M2 9h4l5-5v16l-5-5H2zm13 3h7m-3.5-3.5v7',
  previous: 'M12 5 3 12l9 7zm9 0-9 7 9 7z',
  next: 'm3 5 9 7-9 7zm9 0 9 7-9 7z',
  play: 'M5 4v16l14-8z',
  pause: 'M6 5h4v14H6zm8 0h4v14h-4z',
  screen: 'M2 3h20v14H2zm10 14v4m-5 0h10',
  home: 'm2 11 10-8 10 8m-17-1v11h14V10m-10 11v-7h6v7',
  network: 'M12 3a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM4 16a2 2 0 1 0 0 4 2 2 0 0 0 0-4zm16 0a2 2 0 1 0 0 4 2 2 0 0 0 0-4zM12 7v5m0 0-8 4m8-4 8 4',
  services: 'M2 4h20v4H2zm0 6h20v4H2zm0 6h20v4H2zM5 6h1m-1 6h1m-1 6h1',
  history: 'M2 3v18h20M5 16l5-6 4 3 7-8',
  chevron: 'm5 9 7 7 7-7',
  clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Zm0-16v6l4 2',
  fullscreen: 'M9 3H3v6m12-6h6v6M3 15v6h6m12-6v6h-6'
};
export type IconName = keyof typeof paths;
export function Icon({ name }: { name: IconName }) {
  const solid = name === 'play' || name === 'pause' || name === 'previous' || name === 'next';
  return <svg viewBox="0 0 24 24" aria-hidden="true" fill={solid ? 'currentColor' : 'none'} stroke="currentColor"
    stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><path d={paths[name]} /></svg>;
}
