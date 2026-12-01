export interface PairingLink { code: string; expires: number; scope: 'read' | 'control' }
export function parsePairingFragment(fragment: string, now = Date.now()): PairingLink | undefined {
  if (!fragment) return;
  if (fragment.length > 256) throw new Error('This linking QR is invalid. Generate a new one on the PC.');
  const values = new URLSearchParams(fragment.replace(/^#/, ''));
  const keys: string[] = []; values.forEach((_, key) => keys.push(key));
  if (values.get('heimdall') !== '1' || keys.length !== 4
    || keys.some(k => !['heimdall', 'code', 'expires', 'scope'].includes(k))
    || !/^\d{10}$/.test(values.get('code') ?? '') || !/^\d{10}$/.test(values.get('expires') ?? '')
    || !['read', 'control'].includes(values.get('scope') ?? '')) throw new Error('This linking QR is invalid. Generate a new one on the PC.');
  const expires = Number(values.get('expires')) * 1000;
  if (expires <= now || expires > now + 11 * 60 * 1000) throw new Error('This linking QR expired or the device clock is incorrect. Generate a new one on the PC.');
  return { code: values.get('code')!, expires, scope: values.get('scope') as PairingLink['scope'] };
}
// Fragments never reach HTTP logs. Remove the credential from browser history
// before making any requests, and keep it only in this page's memory.
export function consumePairingFragment() {
  const fragment = location.hash;
  if (!fragment) return {};
  history.replaceState(null, '', location.pathname + location.search);
  try { return { link: parsePairingFragment(fragment) }; }
  catch (error) { return { error: error instanceof Error ? error.message : 'Invalid linking QR.' }; }
}
