export const layouts = {
  overview: { name: 'Overview', description: 'All hardware, storage, game performance and controls.' },
  gaming: { name: 'Gaming', description: 'CPU, GPU, memory and game performance, with media and system controls.' },
  compact: { name: 'Compact', description: 'Essential hardware readings and controls with less visual detail.' },
  controls: { name: 'Controls', description: 'Large media and system controls for a dedicated touch deck.' }
};
export type Layout = keyof typeof layouts;
export function validateLayout(value: unknown): Layout {
  if (typeof value !== 'string' || !Object.prototype.hasOwnProperty.call(layouts, value)) throw new Error('Choose a supported dashboard layout.');
  return value as Layout;
}
