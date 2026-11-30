import assert from 'node:assert/strict';
import { chromium } from '../src/Heimdall.Web/node_modules/playwright-core/index.mjs';

const browser = await chromium.launch({
  executablePath: process.env.HEIMDALL_EDGE || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  headless: true
});
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  await page.clock.install();
  await page.goto('http://127.0.0.1:5177');
  const overlay = page.getByRole('button', { name: 'Skip Heimdall video' });
  const video = overlay.locator('video');
  await overlay.waitFor();
  await page.waitForFunction(() => {
    const player = document.querySelector('video');
    return player?.currentTime > 0;
  });
  assert.equal(await video.evaluate(player => player.muted && player.playsInline), true);
  await overlay.click();
  await overlay.waitFor({ state: 'detached' });

  await page.clock.fastForward(60 * 60 * 1000 + 1000);
  await overlay.waitFor();
  await page.waitForFunction(() => {
    const player = document.querySelector('video');
    return player?.currentTime > 0;
  });
  await video.evaluate(player => { player.currentTime = player.duration - 0.08; });
  await overlay.waitFor({ state: 'detached' });
  await page.getByText('ONLINE', { exact: true }).waitFor();

  const reduced = await browser.newPage({ reducedMotion: 'reduce' });
  await reduced.goto('http://127.0.0.1:5177');
  await reduced.getByText('ONLINE', { exact: true }).waitFor();
  assert.equal(await reduced.locator('video').count(), 0);
  console.log('Muted startup playback, skip, hourly replay, end-of-video return, and reduced motion passed.');
} finally {
  await browser.close();
}
