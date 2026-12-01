import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from '../src/Heimdall.Web/node_modules/playwright-core/index.mjs';
const browser=await chromium.launch({executablePath:process.env.HEIMDALL_EDGE||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
await mkdir('runtime/screenshots',{recursive:true});
try {
 const page=await browser.newPage({viewport:{width:1280,height:800},reducedMotion:'reduce',acceptDownloads:true});
 const errors=[],posts=[];page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(r.method()==='POST')posts.push(r.url());});
 await page.goto('http://127.0.0.1:5177');await page.getByText('ONLINE',{exact:true}).waitFor();
 const open=async()=>{await page.getByRole('button',{name:'Settings',exact:true}).click();};
 await open();await page.getByLabel('Header name').fill('KEEP MY NAME');await page.getByLabel('Timezone').fill('America/New_York');
 await page.getByRole('button',{name:'Save settings',exact:true}).click();
 for(const [width,height] of [[1280,800],[1440,900],[390,844]]) {
  await page.setViewportSize({width,height});
  for(const layout of ['overview','gaming','compact','controls']) {
   await open();await page.getByLabel('Dashboard layout',{exact:true}).selectOption(layout);
   await page.locator('.theme-designer summary').click();await page.getByRole('button',{name:'Preview dashboard',exact:true}).click();
   assert.equal(await page.locator('html').getAttribute('data-layout'),layout);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${layout}/${width} horizontal overflow`);
   if(width>1000) assert.ok(await page.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+1),`${layout}/${width} vertical overflow`);
   if(layout==='controls') { assert.equal(await page.locator('.primary-grid').isVisible(),false); assert.ok(await page.locator('.control-grid').isVisible()); }
   if(layout==='compact') assert.equal(await page.locator('.secondary-grid').isVisible(),false);
   if(layout==='gaming') assert.equal(await page.locator('.temp-panel').isVisible(),false);
   await page.screenshot({path:`runtime/screenshots/layout-${layout}-${width}.png`,fullPage:true});
   await page.getByRole('button',{name:'Save look',exact:true}).click();
   await page.reload();await page.getByRole('button',{name:'Settings',exact:true}).waitFor();assert.equal(await page.locator('html').getAttribute('data-layout'),layout);
  }
 }
 await page.setViewportSize({width:1280,height:800});await open();
 await page.getByLabel('Dashboard layout',{exact:true}).selectOption('gaming');await page.locator('.theme-designer summary').click();
 await page.getByRole('button',{name:'Bifrost',exact:true}).click();await page.getByLabel('Frame style',{exact:true}).selectOption('runes');
 const downloadEvent=page.waitForEvent('download');await page.getByRole('button',{name:'Export appearance',exact:true}).click();
 const download=await downloadEvent;const stream=await download.createReadStream();const chunks=[];for await(const c of stream)chunks.push(c);
 const pack=JSON.parse(Buffer.concat(chunks).toString());assert.deepEqual(Object.keys(pack).sort(),['format','layout','theme','version']);
 assert.equal(pack.layout,'gaming');assert.equal(pack.theme.frame,'runes');assert.equal(JSON.stringify(pack).includes('KEEP MY NAME'),false);
 await page.getByRole('button',{name:'Reset appearance',exact:true}).click();
 const upload=page.getByLabel('Import appearance pack',{exact:true});
 await upload.setInputFiles({name:'appearance.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(pack))});
 await page.waitForFunction(()=>document.documentElement.dataset.frame==='runes');
 assert.equal(await page.getByLabel('Header name').inputValue(),'KEEP MY NAME');assert.equal(await page.getByLabel('Timezone').inputValue(),'America/New_York');
 await page.getByRole('button',{name:'Cancel',exact:true}).click();assert.equal(await page.locator('html').getAttribute('data-layout'),'controls');
 await open();await page.locator('.theme-designer summary').click();
 for(const bad of [{...pack,version:99},{...pack,buttons:[{command:'cmd.exe'}]},{...pack,layout:'../../evil'},{...pack,theme:{...pack.theme,image:'https://invalid.example/frame.png'}}]) {
  await upload.setInputFiles({name:'bad.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(bad))});await page.getByRole('alert').waitFor();assert.equal(await page.locator('html').getAttribute('data-frame'),'original');
 }
 await upload.setInputFiles({name:'big.json',mimeType:'application/json',buffer:Buffer.alloc(1_100_001)});await page.getByRole('alert').filter({hasText:'smaller than'}).waitFor();
 const image=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=64;return c.toDataURL();});
 await upload.setInputFiles({name:'image.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...pack,theme:{...pack.theme,frame:'image',image,imageName:'Shared frame'}}))});
 await page.waitForFunction(()=>document.documentElement.dataset.frame==='image');
 await page.getByRole('button',{name:'Save settings',exact:true}).click();await page.reload();await page.getByRole('button',{name:'Settings',exact:true}).waitFor();
 assert.equal(await page.locator('html').getAttribute('data-frame'),'image');assert.equal(await page.locator('html').getAttribute('data-layout'),'gaming');
 await open();await page.locator('.connection-health summary').click();await page.getByText('Live connection to the PC.',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Reconnect now',exact:true}).click();await page.getByText('Live connection to the PC.',{exact:true}).waitFor();
 assert.deepEqual(posts,[]);assert.deepEqual(errors,[]);
 console.log('Appearance export/import/privacy, invalid and oversized packs, embedded raster validation, all four responsive layouts, persistence/cancel and connection health passed.');
} finally {await browser.close();}
