import assert from 'node:assert/strict';
import { chromium } from '../src/Heimdall.Web/node_modules/playwright-core/index.mjs';

const browser = await chromium.launch({
  executablePath: process.env.HEIMDALL_EDGE || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  headless: true
});
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('http://127.0.0.1:5177');
  const host = await (await page.request.get('http://127.0.0.1:5177/api/v1/capabilities')).json();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByLabel('Header name').fill('RAVEN // WATCH');
  await page.getByLabel('Node label').fill('BIFROST');
  await page.getByLabel('Timezone').fill('Invalid/Timezone');
  await page.getByRole('button', { name: 'Save settings' }).click();
  await page.getByRole('alert').filter({ hasText: 'valid timezone' }).waitFor();
  await page.getByLabel('Timezone').fill('Europe/London');
  await page.getByLabel('Idle clock delay').fill('0');
  await page.getByLabel(/Startup and hourly (video|animation)/).uncheck();
  const support = page.getByRole('link', { name: 'Support Heimdall on Ko-fi' });
  assert.equal(await support.getAttribute('href'), 'https://ko-fi.com/ravencache');
  assert.equal(await page.getByRole('link', { name: 'Bugs and feature requests: Dev@ravencache.dev' }).getAttribute('href'), 'mailto:Dev@ravencache.dev');
  await page.getByRole('button', { name: 'Save settings' }).click();
  assert.equal(await page.locator('h1').textContent(), 'RAVEN // WATCH');
  await page.waitForFunction(() => document.title === 'RAVEN // WATCH');
  assert.equal(await page.title(), 'RAVEN // WATCH');
  await page.reload();
  await page.getByRole('heading', { name: 'RAVEN // WATCH' }).waitFor();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  assert.equal(await page.getByLabel('Node label').inputValue(), 'BIFROST');
  assert.equal(await page.getByLabel('Timezone').inputValue(), 'Europe/London');
  assert.equal(await page.getByLabel('Idle clock delay').inputValue(), '0');
  assert.equal(await page.getByLabel(/Startup and hourly (video|animation)/).isChecked(), false);
  await page.getByLabel('Header name').fill('');
  await page.getByLabel('Node label').fill('');
  await page.getByRole('button', { name: 'Save settings' }).click();
  assert.equal(await page.locator('h1').textContent(), host.title);
  assert.deepEqual(errors, []);
  console.log('Custom names, saved preferences, timezone validation, host fallback, and Ko-fi link passed.');
} finally {
  await browser.close();
}
