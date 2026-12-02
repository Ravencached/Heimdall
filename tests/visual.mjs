import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from '../src/Heimdall.Web/node_modules/playwright-core/index.mjs';

const browser = await chromium.launch({
  executablePath: process.env.HEIMDALL_EDGE || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  headless: true
});
await mkdir('runtime/screenshots', { recursive: true });
try {
  for (const [width, height] of [[1280, 800], [1440, 900], [962, 602], [390, 844]]) {
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
    const errors = [];
    page.on('pageerror', error => errors.push(error));
    await page.goto('http://127.0.0.1:5177', { waitUntil: 'domcontentloaded' });
    await page.getByText('ONLINE', { exact: true }).waitFor();
    assert.ok(await page.locator('.primary-reading strong').first().textContent());
    await page.locator('.primary-reading strong').first().filter({ hasText: /\d+%/ }).waitFor();
    for (const view of ['collapsed', 'expanded']) {
      if (view === 'expanded') await page.getByRole('button', { name: /FPS/ }).click();
      if (view === 'expanded') await page.locator('#game-metrics').waitFor();
      const sizes = await page.evaluate(() => {
        const root = document.documentElement;
        const controls = [...document.querySelectorAll('.media-buttons button, .system-buttons button')];
        const clippedPanels = [...document.querySelectorAll('.game-panel, .control-panel, .primary, .temp-panel')]
          .filter(panel => panel.scrollHeight > panel.clientHeight + 1).map(panel => panel.className);
        return { scrollWidth: root.scrollWidth, scrollHeight: root.scrollHeight, clippedPanels,
          smallestTarget: Math.min(...controls.map(el => Math.min(el.offsetWidth, el.offsetHeight))) };
      });
      assert.ok(sizes.scrollWidth <= width, `Horizontal overflow at ${width} × ${height} in ${view}`);
      assert.ok(sizes.smallestTarget >= 44, `Small touch target at ${width} × ${height}: ${sizes.smallestTarget}`);
      await page.screenshot({ path: `runtime/screenshots/${width}x${height}-${view}.png`, fullPage: true });
      assert.deepEqual(sizes.clippedPanels, [], `Clipped panel at ${width} × ${height} in ${view}`);
      if (width >= 1000 || (width >= 701 && view === 'expanded')) assert.ok(sizes.scrollHeight <= height, `Vertical overflow at ${width} × ${height} in ${view}: ${sizes.scrollHeight}`);
    }
    if (width === 1280) {
      const context = page.context();
      try {
        await context.setOffline(true);
        await page.getByText('CONNECTION LOST', { exact: true }).waitFor({ timeout: 12000 });
        assert.equal(await page.locator('.primary-reading strong').first().textContent(), 'N/A');
      } finally {
        await context.setOffline(false);
      }
      await page.getByText('ONLINE', { exact: true }).waitFor({ timeout: 15000 });
      await page.locator('.primary-reading strong').first().filter({ hasText: /\d+%/ }).waitFor();
    }
    assert.deepEqual(errors, []);
    await page.close();
  }
} finally {
  await browser.close();
}
console.log('Live Overview checked in Edge at all four sizes, in both FPS states, with disconnect and recovery.');
