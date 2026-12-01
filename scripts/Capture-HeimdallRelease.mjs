import { request } from 'node:https';
import { readFile, mkdir, writeFile, appendFile } from 'node:fs/promises';
import { X509Certificate } from 'node:crypto';
import { checkServerIdentity } from 'node:tls';
import { chromium } from '../src/Heimdall.Web/node_modules/playwright-core/index.mjs';

const origin=process.env.HEIMDALL_ORIGIN;
if(!origin)throw new Error('Set HEIMDALL_ORIGIN to your configured workstation HTTPS origin.');
const preview=process.env.HEIMDALL_PREVIEW_ORIGIN || 'http://127.0.0.1:5177';
const output='docs/screenshots';
const ca=new X509Certificate(await readFile(process.env.HEIMDALL_TEST_CA || 'runtime/Heimdall-Tablet-CA.cer')).toString();
function call(path,method='GET',payload,cookie,csrf,stream=false){
  return new Promise((resolve,reject)=>{
    const req=request(origin+path,{method,ca,checkServerIdentity:(_,cert)=>checkServerIdentity(new URL(origin).hostname,cert),headers:{Origin:origin,...(payload?{'Content-Type':'application/json'}:{}),...(cookie?{Cookie:cookie}:{}),...(csrf?{'X-Heimdall-CSRF':csrf}:{})}},res=>{
      let body='';res.setEncoding('utf8');
      res.on('data',chunk=>{body+=chunk;if(stream&&body.includes('\n\n')){resolve({status:res.statusCode,headers:res.headers,body});res.destroy();}});
      res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body}));res.on('error',reject);
    });req.setTimeout(10000,()=>req.destroy(new Error('Capture timed out')));req.on('error',reject);req.end(payload?JSON.stringify(payload):undefined);
  });
}
if(!process.env.HEIMDALL_SCREENSHOT_CODE)throw new Error('Supply a fresh local pairing code through HEIMDALL_SCREENSHOT_CODE.');
const paired=await call('/api/v1/pair','POST',{code:process.env.HEIMDALL_SCREENSHOT_CODE});
if(paired.status!==200)throw new Error('Screenshot pairing failed.');
const cookie=paired.headers['set-cookie'][0].split(';')[0];
const csrf=JSON.parse(paired.body).csrf;
let browser;
try{
  const stream=await call('/api/v1/telemetry/stream','GET',undefined,cookie,undefined,true);
  if(stream.status!==200)throw new Error('Snapshot unavailable.');
  const snapshot=JSON.parse(stream.body.split('\n').find(line=>line.startsWith('data: ')).slice(6));
  // Keep measured values and capture timestamps. Replace identifying labels only.
  snapshot.desktop.track=null;snapshot.desktop.artist=null;
  if(snapshot.desktop.app)snapshot.desktop.app='Windows media session';
  snapshot.telemetry.volumes.forEach((volume,index)=>{volume.label=index===0?'System':'Storage';});
  await mkdir(output,{recursive:true});
  browser=await chromium.launch({executablePath:process.env.HEIMDALL_EDGE||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
  async function page(width=1280,height=800,{animation=false,buttons=snapshot.buttons}={}){
    const p=await browser.newPage({viewport:{width,height},reducedMotion:animation?'no-preference':'reduce'});
    await p.route('**/api/v1/session',route=>route.fulfill({json:{paired:true,control:true,csrf:'screenshot-only'}}));
    await p.route('**/api/v1/capabilities',route=>route.fulfill({json:{title:'HEIMDALL // COMMAND HUD',node:'WORKSTATION',buttons}}));
    await p.route('**/api/v1/actions/**',route=>route.fulfill({status:403,json:{status:'failure'}}));
    await p.addInitScript(({snapshot,buttons})=>{
      localStorage.setItem('heimdall.preferences.v1',JSON.stringify({title:'HEIMDALL // COMMAND HUD',node:'WORKSTATION',timeZone:'America/New_York',idleMinutes:5,splash:true}));
      window.EventSource=class{
        constructor(){this.timer=setInterval(()=>this.onmessage?.({data:JSON.stringify({...snapshot,buttons})}),250);}
        close(){clearInterval(this.timer);}
      };
    },{snapshot:animation?{...snapshot,game:{status:'inactive'}}:snapshot,buttons});
    await p.clock.install({time:new Date(snapshot.sentAt)});
    await p.goto(preview);
    await p.getByText('ONLINE',{exact:true}).waitFor();
    if(await p.evaluate(()=>document.documentElement.dataset.theme)!=='release')throw new Error('Private theme must not enter public screenshots.');
    return p;
  }
  let p=await page();
  await p.screenshot({path:output+'/overview.png'});
  await p.setViewportSize({width:1440,height:900});
  await p.getByRole('button',{name:/FPS/}).click();
  await p.locator('#game-metrics').waitFor();
  await p.screenshot({path:output+'/game-metrics.png'});await p.close();
  p=await page();await p.getByRole('button',{name:'CLOCK MODE',exact:true}).click();
  await p.getByRole('button',{name:'Return to Heimdall dashboard'}).waitFor();
  await p.screenshot({path:output+'/clock-mode.png'});await p.close();
  p=await page();await p.getByRole('button',{name:'Settings',exact:true}).click();
  await p.getByRole('dialog').waitFor();await p.screenshot({path:output+'/display-settings.png'});await p.close();
  for(const [name,layout,palette,frame] of [['gaming','gaming','Bifrost','runes'],['compact','compact','Frost','metal'],['controls','controls','Ember','neon']]) {
    p=await page();await p.getByRole('button',{name:'Settings',exact:true}).click();
    await p.getByLabel('Dashboard layout',{exact:true}).selectOption(layout);await p.locator('.theme-designer summary').click();
    await p.getByRole('button',{name:palette,exact:true}).click();await p.getByLabel('Frame style',{exact:true}).selectOption(frame);
    await p.getByRole('button',{name:'Save settings',exact:true}).click();
    await p.screenshot({path:output+'/layout-'+name+'.png'});await p.close();
  }
  p=await page();await p.getByRole('button',{name:'Settings',exact:true}).click();
  await p.locator('.theme-designer summary').click();
  await p.locator('.frame-gallery').scrollIntoViewIfNeeded();
  await p.screenshot({path:output+'/frame-picker.png'});await p.close();
  const examples=[{id:'hdr',label:'HDR',icon:'screen',kind:'builtin',builtin:'hdr'},{id:'voice',label:'VOICE MUTE',icon:'keyboard',kind:'shortcut'},{id:'app',label:'OPEN APP',icon:'launch',kind:'application'},{id:'clock',label:'CLOCK MODE',icon:'clock',kind:'builtin',builtin:'clock'}];
  p=await page(1280,800,{buttons:examples});await p.locator('.system-buttons').getByRole('button',{name:'VOICE MUTE',exact:true}).waitFor();
  await p.screenshot({path:output+'/custom-buttons-example.png'});await p.close();
  p=await page(390,844);await p.screenshot({path:output+'/narrow-layout.png',fullPage:true});await p.close();
  p=await page(1280,800,{animation:true});await p.getByRole('button',{name:'Skip Heimdall animation'}).waitFor();
  await p.screenshot({path:output+'/protocol-splash.png'});await p.close();
  await writeFile(output+'/README.md',`# Release screenshots\n\nCaptured from Heimdall 1.0.0-rc.3's raster-frame release UI. Hardware and game\nreadings come from a recorded Ygg snapshot captured at ${snapshot.sentAt}.\nThey are examples of an individual system, not benchmark claims. Generic header,\nnode, volume and media labels are used for presentation/privacy. The custom-buttons\nimage demonstrates example assignments; no shortcut or app was invoked or\nassigned on the live machine. Capture requests for Windows actions are blocked.\n\n- overview.png — Overview, 1280×800, with recorded hardware readings.\n- game-metrics.png — Expanded FPS/frame-time view, 1440×900; captured game state.\n- clock-mode.png — Clock Mode, 1280×800.\n- display-settings.png — Display customization, 1280×800.\n- custom-buttons-example.png — Four-slot example configuration, 1280×800.\n- narrow-layout.png — Responsive 390-pixel portrait layout (full page).\n- protocol-splash.png — Original CSS/SVG animation, 1280×800, inactive-game presentation.\n\nThe supplied private PNG/JPG/MP4 artwork is not used in these screenshots.\n`);
  await appendFile(output+'/README.md','\n## Gallery\n\n'+[['Overview','overview.png'],['Game metrics','game-metrics.png'],['Clock Mode','clock-mode.png'],['Example system buttons','custom-buttons-example.png'],['Display settings','display-settings.png'],['Protocol splash','protocol-splash.png']].map(([title,file])=>`### ${title}\n\n![${title}](${file})\n`).join('\n'));
  console.log('Eleven public-safe release screenshots captured.');
}finally{
  if(browser)await browser.close();
  const revoked=await call('/api/v1/session/revoke','POST',undefined,cookie,csrf);
  if(revoked.status!==204)throw new Error('Screenshot session revocation failed.');
}
