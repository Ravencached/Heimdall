import assert from 'node:assert/strict';
import {chromium} from '../src/Heimdall.Web/node_modules/playwright-core/index.mjs';
const browser=await chromium.launch({executablePath:process.env.HEIMDALL_EDGE||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
try {
 const page=await browser.newPage({viewport:{width:1280,height:800},reducedMotion:'no-preference'});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/api/v1/session',r=>r.fulfill({json:{paired:true,control:false,csrf:null}}));
 await page.addInitScript(()=>{
  localStorage.setItem('heimdall.preferences.v1',JSON.stringify({splash:false,idleMinutes:0}));
  window.chartHasTrace=c=>{const bg=getComputedStyle(c).backgroundColor.match(/[\d.]+/g).slice(0,3).map(Number);return c.getContext('2d').getImageData(0,0,c.width,c.height).data.some((v,i)=>i%4<3&&Math.abs(v-bg[i%4])>25);};
  window.chartMissing=false;window.chartZero=false;window.chartEnd=Date.now();
  window.EventSource=class{constructor(){window.chartTick=()=>{
   window.chartEnd+=1000;const at=new Date(window.chartEnd).toISOString();
   const points=Array.from({length:60},(_,i)=>({at:new Date(window.chartEnd-(59-i)*1000).toISOString(),value:window.chartZero?0:40+Math.sin((window.chartEnd/1000+i)/4)*20}));
   const metrics={},history={};for(const id of ['cpu','gpu','ram']){metrics[id+'.load']={value:window.chartMissing?null:points.at(-1).value,unit:'%',collectedAt:at,status:window.chartMissing?'stale':'live'};history[id+'.load']=points;}
   this.onmessage?.({data:JSON.stringify({sentAt:at,telemetry:{collectedAt:at,metrics,history,volumes:[]},game:{status:'inactive'},desktop:{}})});
  };setTimeout(()=>window.chartTick(),0);}close(){}};
 });
 await page.goto('http://127.0.0.1:5177');
 await page.waitForFunction(()=>{const c=document.querySelector('.primary .graph canvas');return c&&window.chartHasTrace(c);});
 await page.waitForTimeout(150);
 const continuity=await page.evaluate(async()=>{
  const chart=document.querySelector('.primary .graph canvas');let blank=0,frames=0,resets=0,replaced=false;
  const context=chart.getContext('2d'),before=context.getImageData(0,0,chart.width,chart.height).data.slice();
  let changed=false;window.chartCommits=0;const copy=context.drawImage.bind(context);context.drawImage=(...args)=>{window.chartCommits++;return copy(...args);};
  const observer=new MutationObserver(records=>{resets+=records.length;});observer.observe(chart,{attributes:true,attributeFilter:['width','height']});
  let active=true;
  function inspect(){if(!active)return;const data=chart.getContext('2d').getImageData(0,0,chart.width,chart.height).data;frames++;if(!window.chartHasTrace(chart))blank++;if(data.some((v,i)=>v!==before[i]))changed=true;if(chart!==document.querySelector('.primary .graph canvas'))replaced=true;requestAnimationFrame(inspect);}
  inspect();for(let i=0;i<16;i++){window.chartTick();await new Promise(r=>setTimeout(r,90));}await new Promise(r=>setTimeout(r,250));active=false;observer.disconnect();return{blank,frames,resets,replaced,changed,commits:window.chartCommits};
 });
 assert.ok(continuity.frames>10);assert.equal(continuity.blank,0,'Live updates must never present a blank chart frame');
 assert.equal(continuity.resets,0,'Data updates must not resize/clear the visible canvas');assert.equal(continuity.replaced,false);
 assert.equal(continuity.changed,false,'Chart pixels stay steady between five-second updates');assert.equal(continuity.commits,0);
 await page.waitForFunction(()=>window.chartCommits>0,{},{timeout:6500});
 await page.evaluate(()=>{window.chartZero=true;window.chartTick();});
 await page.waitForFunction(()=>document.querySelector('.primary-reading strong').textContent==='0%');
 await page.emulateMedia({reducedMotion:'reduce'});
 await page.evaluate(()=>{window.chartMissing=true;window.chartTick();});
 await page.waitForFunction(()=>{const c=document.querySelector('.primary .graph canvas');return !window.chartHasTrace(c);});
 assert.equal(await page.locator('.primary-reading strong').first().textContent(),'STALE');
 await page.evaluate(()=>{window.chartMissing=false;window.chartTick();});
 await page.waitForFunction(()=>{const c=document.querySelector('.primary .graph canvas');return window.chartHasTrace(c);});
 assert.deepEqual(errors,[]);
 console.log('Steady five-second chart cadence, no blank/reset frames, live numerical stats, stale clearing and recovery passed.');
} finally {await browser.close();}
