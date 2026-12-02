import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {chromium} from '../src/Heimdall.Web/node_modules/playwright-core/index.mjs';
const browser=await chromium.launch({executablePath:process.env.HEIMDALL_EDGE||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
await mkdir('runtime/screenshots/ux',{recursive:true});
try {
 for(const [width,height] of [[1280,800],[1440,900],[962,602],[390,844],[360,800]]) {
  const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
  const errors=[],failed=[];page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.url().includes('/ui/')&&!r.ok())failed.push(r.url());});
  await page.goto('http://127.0.0.1:5177');await page.getByText('ONLINE',{exact:true}).waitFor();
  assert.equal(await page.locator('svg').count(),0,'Dashboard decoration and charts should not contain SVG');
  assert.ok(await page.locator('.hud-icon').count()>10);
  assert.ok(await page.locator('.hud-icon').first().evaluate(e=>getComputedStyle(e).webkitMaskImage.includes('/ui/icons/')));
  for(const expanded of [false,true]) {
   if(expanded)await page.getByRole('button',{name:/FPS/}).click();
   const footer=await page.getByRole('button',{name:'Settings',exact:true}).boundingBox();
   assert.ok(footer.height>=44&&footer.width>=44,`Footer touch target ${width}/${expanded}: ${JSON.stringify(footer)}`);
   const targets=await page.locator('.game-heading, .fullscreen, .profile-picker select').evaluateAll(items=>items.map(item=>{const r=item.getBoundingClientRect();return {name:item.className,width:r.width,height:r.height};}));
   assert.ok(targets.every(t=>t.width>=44&&t.height>=44),`Compact targets ${width}/${expanded}: ${JSON.stringify(targets)}`);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`Overflow ${width}/${expanded}`);
  }
  await page.getByRole('button',{name:'CLOCK MODE',exact:true}).click();
  const clock=page.getByRole('button',{name:'Return to Heimdall dashboard'});await clock.waitFor();
  await page.waitForFunction(()=>document.querySelector('img.clock-dial')?.naturalWidth===1080);
  assert.equal(await clock.locator('svg').count(),0);
  assert.equal(await clock.locator('img.clock-dial').evaluate(image=>image.complete&&image.naturalWidth===1080),true);
  if(width===1280)await page.screenshot({path:'runtime/screenshots/ux/clock-static.png'});
  await page.keyboard.press('Escape');await clock.waitFor({state:'detached'});
  await page.getByRole('button',{name:'Settings',exact:true}).click();
  await page.getByRole('button',{name:'Close settings',exact:true}).waitFor();
  if(width===1280)await page.screenshot({path:'runtime/screenshots/ux/settings.png'});
  await page.getByRole('button',{name:'Close settings',exact:true}).click();
  await page.getByRole('dialog').waitFor({state:'detached'});
  assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);await page.close();
 }
 const zone=await browser.newPage({reducedMotion:'reduce'});
 await zone.clock.install({time:new Date('2026-12-01T12:00:00Z')});
 await zone.route('**/api/v1/session',r=>r.fulfill({json:{paired:true,control:false,csrf:null}}));
 await zone.addInitScript(()=>{
  localStorage.setItem('heimdall.preferences.v1',JSON.stringify({timeZone:'Asia/Kolkata',splash:false,idleMinutes:0}));
  window.EventSource=class{constructor(){this.timer=setInterval(()=>{const at=new Date().toISOString();this.onmessage?.({data:JSON.stringify({sentAt:at,telemetry:{collectedAt:at,metrics:{},history:{},volumes:[]},game:{status:'inactive'},desktop:{}})});},100);}close(){clearInterval(this.timer);}};
 });
 await zone.goto('http://127.0.0.1:5177');await zone.getByText('ONLINE',{exact:true}).waitFor();
 await zone.getByRole('button',{name:'CLOCK MODE',exact:true}).click();
 assert.equal(await zone.locator('.clock-face time').textContent(),'17:30');
 const angle=await zone.locator('.clock-progress').evaluate(e=>parseFloat(e.style.getPropertyValue('--minute-angle')));
 assert.ok(angle>=180&&angle<181,'Minute ring follows the selected fractional-hour timezone');
 await zone.close();
 console.log('Raster UI, touch targets, settings/clock dismissal and fractional-timezone clock progress passed.');
} finally {await browser.close();}
