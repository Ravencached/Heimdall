import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
import { chromium } from '../src/Heimdall.Web/node_modules/playwright-core/index.mjs';
const browser=await chromium.launch({executablePath:process.env.HEIMDALL_EDGE||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
await mkdir('runtime/screenshots',{recursive:true});
const key='heimdall.preferences.v1';
try{
 const page=await browser.newPage({viewport:{width:1280,height:800},reducedMotion:'reduce'});
 const errors=[];const posts=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(r.method()==='POST')posts.push(r.url());});
 await page.addInitScript(key=>{if(!localStorage.getItem(key))localStorage.setItem(key,JSON.stringify({title:'MY HUD',node:'TEST',timeZone:'America/New_York',idleMinutes:5,splash:false}));},key);
 await page.goto('http://127.0.0.1:5177');await page.getByText('ONLINE',{exact:true}).waitFor();
 assert.equal(await page.locator('h1').textContent(),'MY HUD');
 async function open(){await page.getByRole('button',{name:'Settings',exact:true}).click();await page.locator('.theme-designer summary').click();}
 async function attr(name){return page.locator('html').getAttribute('data-'+name);}
 await open();await page.getByRole('button',{name:'Bifrost',exact:true}).click();
 await page.getByLabel('Frame style',{exact:true}).selectOption('runes');
 assert.equal(await attr('palette'),'custom');assert.equal(await attr('frame'),'runes');
 await page.getByRole('button',{name:'Preview dashboard',exact:true}).click();
 await page.getByRole('group',{name:'Appearance preview',exact:true}).waitFor();
 await page.screenshot({path:'runtime/screenshots/theme-bifrost-runes.png'});
 await page.getByRole('button',{name:'Save look',exact:true}).click();await page.getByRole('dialog').waitFor({state:'detached'});
 await page.reload();await page.getByRole('button',{name:'Settings',exact:true}).waitFor();
 assert.equal(await attr('frame'),'runes');
 let saved=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
 assert.equal(saved.theme.palette,'bifrost');assert.equal(saved.title,'MY HUD');assert.equal(saved.timeZone,'America/New_York');
 await open();await page.getByRole('button',{name:'Ember',exact:true}).click();await page.getByLabel('Frame style',{exact:true}).selectOption('neon');
 await page.getByRole('button',{name:'Cancel',exact:true}).click();assert.equal(await attr('frame'),'runes');
 assert.equal(await page.evaluate(()=>document.documentElement.style.getPropertyValue('--teal')),'#c6a3ff');
 await open();await page.getByRole('button',{name:'Frost',exact:true}).click();
 await page.getByRole('button',{name:'Preview dashboard',exact:true}).click();await page.getByRole('button',{name:'Cancel',exact:true}).click();
 assert.equal(await page.evaluate(()=>document.documentElement.style.getPropertyValue('--teal')),'#c6a3ff');
 await open();const accent=page.getByRole('textbox',{name:'Accent hex',exact:true});
 await accent.fill('#xyz');await page.getByRole('button',{name:'Save settings',exact:true}).click();
 assert.equal(await page.getByRole('dialog').count(),1);assert.equal(await accent.evaluate(el=>el.validity.valid),false);
 await page.getByRole('button',{name:'Daylight',exact:true}).click();
 assert.equal(await page.getByRole('textbox',{name:'Text hex',exact:true}).inputValue(),'#16252a');
 await page.getByRole('textbox',{name:'Text hex',exact:true}).fill('#f3f7f7');await page.locator('.contrast-warning').waitFor();
 await page.getByRole('button',{name:'Choose readable text',exact:true}).click();
 assert.equal(await page.getByRole('textbox',{name:'Text hex',exact:true}).inputValue(),'#101419');
 const upload=page.getByLabel('Use my frame image',{exact:true});
 await upload.setInputFiles({name:'bad.svg',mimeType:'image/svg+xml',buffer:Buffer.from('<svg/>')});await page.getByRole('alert').filter({hasText:'PNG, JPEG or WebP'}).waitFor();
 await upload.setInputFiles({name:'too-large.png',mimeType:'image/png',buffer:Buffer.alloc(5*1024*1024+1)});await page.getByRole('alert').filter({hasText:'5 MiB'}).waitFor();
 const png=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=512;c.height=320;const x=c.getContext('2d');x.strokeStyle='#42ddff';x.lineWidth=30;x.strokeRect(15,15,482,290);return c.toDataURL('image/png').split(',')[1];});
 await page.evaluate(()=>{const read=FileReader.prototype.readAsDataURL;FileReader.prototype.readAsDataURL=function(file){setTimeout(()=>read.call(this,file),250);};});
 await upload.setInputFiles({name:'my-frame.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
 await page.getByRole('button',{name:'Ember',exact:true}).click();
 await page.waitForFunction(()=>document.documentElement.dataset.frame==='image');
 assert.equal(await page.evaluate(()=>document.documentElement.style.getPropertyValue('--teal')),'#ffc56b','Image completion must preserve newer palette changes');
 await page.getByRole('button',{name:'Daylight',exact:true}).click();
 await page.getByRole('slider',{name:'Image edge slice',exact:true}).evaluate(el=>{el.value='12';el.dispatchEvent(new Event('input',{bubbles:true}));});
 await page.getByRole('slider',{name:'Border thickness',exact:true}).evaluate(el=>{el.value='32';el.dispatchEvent(new Event('input',{bubbles:true}));});
 await page.getByRole('button',{name:'Save settings',exact:true}).click();await page.getByRole('dialog').waitFor({state:'detached'});
 await page.reload();await page.getByRole('button',{name:'Settings',exact:true}).waitFor();
 saved=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);
 assert.equal(saved.theme.frame,'image');assert.equal(saved.theme.slice,12);assert.equal(saved.theme.width,32);assert.match(saved.theme.image,/^data:image\/(webp|png);base64,/);
 assert.ok(saved.theme.image.length<1_000_000);assert.equal(saved.title,'MY HUD');
 for(const [width,height]of[[1280,800],[1440,900],[962,602],[390,844]]){
  await page.setViewportSize({width,height});
  for(const expanded of [false,true]){
  if(expanded)await page.getByRole('button',{name:/FPS/}).click();
  await open();
  await page.getByRole('slider',{name:'Border thickness',exact:true}).evaluate(el=>{el.value='40';el.dispatchEvent(new Event('input',{bubbles:true}));});
  for(const frame of ['original','metal','runes','neon','minimal','none','image']){
   await page.getByLabel('Frame style',{exact:true}).selectOption(frame);
   await page.getByRole('button',{name:'Preview dashboard',exact:true}).click();
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`Theme overflow at ${width}/${frame}`);
   if(width>=1000||(width>=701&&expanded))assert.ok(await page.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+1),`Vertical overflow at ${width}/${frame}/${expanded}`);
   const buttons=await page.locator('.appearance-preview-toolbar button').evaluateAll(items=>items.map(el=>Math.min(el.offsetWidth,el.offsetHeight)));
   assert.ok(buttons.every(size=>size>=44));
   if(frame==='image')await page.screenshot({path:`runtime/screenshots/theme-image-${width}-${expanded?'expanded':'collapsed'}.png`,fullPage:true});
   await page.getByRole('button',{name:'Back to designer',exact:true}).click();
  }
  await page.getByRole('button',{name:'Cancel',exact:true}).click();
  if(expanded)await page.getByRole('button',{name:'Collapse game metrics',exact:true}).click();
  }
 }
 await page.setViewportSize({width:1280,height:800});await open();
 await page.getByRole('button',{name:'Remove frame image',exact:true}).click();assert.equal(await attr('frame'),'original');
 await upload.setInputFiles({name:'reset-during-load.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
 await page.getByRole('button',{name:'Reset appearance',exact:true}).click();
 await page.waitForTimeout(400);assert.equal(await attr('frame'),'original','Reset must cancel pending image processing');
 await page.getByRole('button',{name:'Save settings',exact:true}).click();await page.getByRole('dialog').waitFor({state:'detached'});
 saved=await page.evaluate(key=>JSON.parse(localStorage.getItem(key)),key);assert.equal(saved.theme.image,null);assert.equal(saved.theme.palette,'original');assert.equal(saved.title,'MY HUD');
 await page.evaluate(key=>{const p=JSON.parse(localStorage.getItem(key));p.theme.colors.accent='url(https://invalid.example/frame)';localStorage.setItem(key,JSON.stringify(p));},key);
 await page.reload();await page.getByRole('button',{name:'Settings',exact:true}).waitFor();assert.equal(await attr('frame'),'original');assert.equal(await attr('palette'),null);assert.equal(await page.locator('h1').textContent(),'MY HUD');
 await open();await page.getByRole('button',{name:'Ember',exact:true}).click();
 await page.evaluate(()=>{Storage.prototype.setItem=()=>{throw new DOMException('Full','QuotaExceededError');};});
 await page.getByRole('button',{name:'Save settings',exact:true}).click();await page.getByRole('alert').filter({hasText:'insufficient storage'}).waitFor();
 await page.getByRole('button',{name:'Cancel',exact:true}).click();assert.equal(await attr('palette'),null);
 assert.deepEqual(errors,[]);assert.deepEqual(posts,[]);
 console.log('Theme migration, palettes/colors, full preview/save/cancel, contrast help, safe local raster frames, persistence, reset, corruption/quota handling and all frame layouts passed.');
}finally{await browser.close();}
