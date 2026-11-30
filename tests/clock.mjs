import assert from 'node:assert/strict';
import { chromium } from '../src/Heimdall.Web/node_modules/playwright-core/index.mjs';

const browser = await chromium.launch({
  executablePath: process.env.HEIMDALL_EDGE || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  headless: true
});
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  await page.clock.install();
  await page.addInitScript(() => {
    window.clockTestGame = 'inactive';
    window.EventSource = class {
      constructor() {
        this.timer = setInterval(() => {
          const stamp = new Date().toISOString();
          this.onmessage?.({ data: JSON.stringify({ sentAt: stamp,
            telemetry: { collectedAt: stamp, metrics: {}, volumes: [], history: {} },
            game: { status: window.clockTestGame, collectedAt: stamp }, desktop: {}
          }) });
        }, 1000);
      }
      close() { clearInterval(this.timer); }
    };
  });
  await page.goto('http://127.0.0.1:5177');
  await page.getByText('ONLINE', { exact: true }).waitFor();
  const clock = page.getByRole('button', { name: 'Return to Heimdall dashboard' });
  await page.getByRole('button', { name: 'CLOCK MODE' }).click();
  await clock.waitFor();
  assert.match(await clock.locator('time').textContent(), /^\d\d:\d\d$/);
  await page.evaluate(() => window.dispatchEvent(new Event('offline')));
  await page.clock.runFor(2000);
  const shownAt = await clock.locator('time').getAttribute('datetime');
  const browserNow = await page.evaluate(() => Date.now());
  assert.ok(Math.abs(Date.parse(shownAt) - browserNow) < 4000, 'Clock retains a sane date during disconnection');
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await clock.click();
  await clock.waitFor({ state: 'detached' });

  await page.clock.runFor(4 * 60 * 1000);
  assert.equal(await clock.count(), 0);
  await page.evaluate(() => { window.clockTestGame = 'live'; });
  await page.clock.runFor(90 * 1000);
  assert.equal(await clock.count(), 0);
  await page.evaluate(() => { window.clockTestGame = 'inactive'; });
  await page.clock.runFor(299 * 1000);
  assert.equal(await clock.count(), 0);
  await page.clock.runFor(3000);
  await clock.waitFor();
  await page.evaluate(() => { window.clockTestGame = 'live'; });
  await page.clock.runFor(2000);
  await clock.waitFor({ state: 'detached' });
  console.log('Manual wake, idle timing, game suppression, and automatic wake passed.');
} finally {
  await browser.close();
}
