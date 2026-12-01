import assert from 'node:assert/strict';
import {chromium} from '../src/Heimdall.Web/node_modules/playwright-core/index.mjs';
const browser=await chromium.launch({executablePath:process.env.HEIMDALL_EDGE||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
const buttons=Array.from({length:12},(_,i)=>({id:'macro-'+i,label:'MACRO '+(i+1),kind:'macro',icon:'keyboard',builtin:null,quick:i<4,color:i===0?'#c6a3ff':null}));
const profiles=[{id:'gaming',name:'Gaming',buttons},{id:'work',name:'Work',buttons:[{id:'clock',label:'CLOCK MODE',icon:'clock',kind:'builtin',builtin:'clock',quick:true}]}];
try{
 for(const [width,height] of [[320,740],[360,800],[390,844],[412,915],[844,390],[1280,800],[1440,900]]){
  const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});const errors=[],requests=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/api/v1/session',r=>r.fulfill({json:{paired:true,control:true,csrf:'fixture'}}));
  await page.route('**/api/v1/actions/**',async r=>{requests.push({url:r.request().url(),body:r.request().postDataJSON()});await r.fulfill({json:{status:'success',reason:'macro_started',state:null}});});
  await page.addInitScript(profiles=>{
   window.demoMacro=null;if(!localStorage.getItem('heimdall.preferences.v1'))localStorage.setItem('heimdall.preferences.v1',JSON.stringify({title:'MY MACRO HUD',node:'TEST',timeZone:'UTC',idleMinutes:0,splash:false}));
   window.EventSource=class{constructor(){this.timer=setInterval(()=>{const at=new Date().toISOString();this.onmessage?.({data:JSON.stringify({sentAt:at,buttons:profiles[0].buttons,profiles,defaultProfile:'gaming',telemetry:{collectedAt:at,metrics:{},volumes:[],history:{}},game:{status:'inactive'},desktop:{status:'live',buttonProtocol:window.oldHelper?1:2,collectedAt:at,volume:50,muted:false,displays:[],macro:window.demoMacro}})});},100);}close(){clearInterval(this.timer);}};
  },profiles);
  await page.goto('http://127.0.0.1:5177');await page.getByRole('button',{name:'MACRO 1',exact:true}).waitFor();
  if(width<=1000){
   await page.getByRole('button',{name:/FPS/}).click();await page.locator('#game-metrics').waitFor();
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`Expanded phone overflow ${width}x${height}`);
   await page.getByRole('button',{name:'Collapse game metrics',exact:true}).click();
  }
  if(width>1000){for(const expanded of [false,true]){if(expanded)await page.getByRole('button',{name:/FPS/}).click();assert.ok(await page.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+1),`Overview profile overflow ${width}/${expanded}`);if(expanded)await page.getByRole('button',{name:'Collapse game metrics',exact:true}).click();}}
  assert.equal(await page.locator('.system-buttons button').count(),4);await page.getByRole('button',{name:'MACRO 1',exact:true}).click();assert.deepEqual(requests[0].body,{action:'macro-0',profile:'gaming'});
  await page.getByLabel('Button profile').selectOption('work');await page.getByRole('button',{name:'CLOCK MODE',exact:true}).waitFor();
  await page.reload();await page.getByLabel('Button profile').waitFor();assert.equal(await page.getByLabel('Button profile').inputValue(),'work');
  await page.getByLabel('Button profile').selectOption('gaming');await page.getByRole('button',{name:'Settings',exact:true}).click();await page.getByLabel('Dashboard layout',{exact:true}).selectOption('controls');await page.getByRole('button',{name:'Save settings',exact:true}).click();
  assert.equal(await page.locator('.system-buttons button').count(),12);
  await page.evaluate(()=>window.demoMacro={id:'a'.repeat(32),button:'macro-0',profile:'gaming',status:'running',step:2,total:5,reason:null,updatedAt:new Date().toISOString()});
  await page.getByRole('button',{name:'Cancel macro',exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'MACRO 2',exact:true}).isDisabled(),true);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`Deck horizontal overflow ${width}`);
  if(width>1000)assert.ok(await page.evaluate(()=>document.documentElement.scrollHeight<=innerHeight+1),`Deck vertical overflow ${width}`);
  const sizes=await page.locator('.system-buttons button').evaluateAll(items=>items.map(el=>Math.min(el.clientWidth,el.clientHeight)));assert.ok(sizes.every(n=>n>=44));
  await page.screenshot({path:`runtime/screenshots/macro-deck-${width}.png`,fullPage:true});
  await page.getByRole('button',{name:'Cancel macro',exact:true}).click();assert.deepEqual(requests.at(-1).body,{action:'a'.repeat(32)});assert.ok(requests.at(-1).url.endsWith('/actions/macro'));
  await page.evaluate(()=>window.demoMacro={...window.demoMacro,status:'unknown',reason:'shortcut_sent_result_unverified'});await page.locator('.macro-progress').filter({hasText:'unverified'}).waitFor();
  await page.evaluate(()=>window.oldHelper=true);await page.getByText('Update the Windows desktop helper to use profiles',{exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'MACRO 1',exact:true}).isDisabled(),true);
  assert.deepEqual(errors,[]);await page.close();
 }
 const page=await browser.newPage();await page.route('**/api/v1/session',r=>r.fulfill({json:{paired:true,control:false,csrf:'read'}}));await page.goto('http://127.0.0.1:5177');await page.getByRole('button',{name:'CLOCK MODE',exact:true}).waitFor();assert.equal(await page.getByRole('button',{name:'CLOCK MODE',exact:true}).isDisabled(),false);
 console.log('Four quick actions, twelve-button responsive deck, per-display profiles, ID/profile-only requests, progress, duplicate prevention, cancellation and read-only clock passed.');
}finally{await browser.close();}
