import assert from 'node:assert/strict';
import { chromium } from '../src/Heimdall.Web/node_modules/playwright-core/index.mjs';
const browser = await chromium.launch({ executablePath: process.env.HEIMDALL_EDGE || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.addInitScript(() => { window.renderTransitions=[]; window.HeimdallAppearance={exportPack(){},splashPlayback(active){window.renderTransitions.push(active);}}; });
  await page.clock.install();
  await page.goto('http://127.0.0.1:5177');
  const splash = page.getByRole('button', { name: 'Skip Heimdall animation' });
  await splash.waitFor();
  assert.equal(await splash.evaluate(button => document.activeElement === button), true);
  await page.keyboard.press('Tab');
  assert.equal(await splash.evaluate(button => document.activeElement === button), true, 'Splash keeps keyboard focus off background controls');
  assert.equal(await page.locator('video').count(), 0);
  await page.screenshot({ path: 'runtime/screenshots/release-splash.png' });
  await splash.click();
  await splash.waitFor({ state: 'detached' });
  assert.deepEqual(await page.evaluate(()=>window.renderTransitions),[true,false],'Native renderer returns to its configured mode after the splash');
  await page.clock.fastForward(3601000);
  await splash.waitFor();
  await page.clock.runFor(8100);
  await splash.waitFor({ state: 'detached' });
  const reduced = await browser.newPage({ reducedMotion: 'reduce' });
  await reduced.goto('http://127.0.0.1:5177');
  await reduced.getByText('ONLINE', { exact: true }).waitFor();
  assert.equal(await reduced.locator('.splash').count(), 0);
  console.log('Code-drawn splash, skip, hourly replay, automatic dismissal and reduced motion passed.');
} finally { await browser.close(); }
