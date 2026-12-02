// PNG masks keep the existing icon vocabulary and inherit every custom palette.
const names = ["keyboard","launch","tree","cpu","gpu","ram","temp","disk","game","music","settings","volume","mute","down","up","previous","next","play","pause","screen","home","network","services","history","chevron","clock","fullscreen"] as const;
export type IconName = typeof names[number];
export function Icon({ name }: { name: IconName }) {
  const safe = names.includes(name) ? name : 'keyboard';
  return <span class="hud-icon" aria-hidden="true" data-icon={safe} style={{ '--icon-art': `url("/ui/icons/${safe}.png")` }} />;
}
