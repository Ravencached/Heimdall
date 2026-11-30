import assert from 'node:assert/strict';
import { chromium } from '../src/Heimdall.Web/node_modules/playwright-core/index.mjs';
const browser = await chromium.launch({ executablePath: process.env.HEIMDALL_EDGE || 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', headless: true });
const buttons = [
  {id:'hdr',label:'HDR',icon:'screen',kind:'builtin',builtin:'hdr'},
  {id:'voice',label:'VOICE MUTE',icon:'keyboard',kind:'shortcut'},
  {id:'launch',label:'OPEN APP',icon:'launch',kind:'application'},
  {id:'clock',label:'CLOCK MODE',icon:'clock',kind:'builtin',builtin:'clock'}
];
try {
  for (const [width,height] of [[1280,800],[1440,900],[390,844]]) {
    const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
    const errors=[]; page.on('pageerror',e=>errors.push(e.message));
    await page.route('**/api/v1/session',route=>route.fulfill({json:{paired:true,control:true,csrf:'fixture'}}));
    await page.addInitScript(buttons=>{
      window.testButtons=buttons;
      window.EventSource=class {
        constructor(){this.timer=setInterval(()=>{
          const at=new Date().toISOString();
          this.onmessage?.({data:JSON.stringify({sentAt:at,buttons:window.testButtons,
            telemetry:{collectedAt:at,metrics:{},volumes:[],history:{}},game:{status:'inactive'},
            desktop:{status:'live',collectedAt:at,volume:50,muted:false,displays:[{name:'Test',hdrSupported:true,hdrEnabled:false}]}})});
        },100);}
        close(){clearInterval(this.timer);}
      };
    },buttons);
    let requested;
    await page.route('**/api/v1/actions/button',async route=>{
      requested=route.request().postDataJSON();
      await route.fulfill({json:{status:'success',reason:null,state:null}});
    });
    await page.goto('http://127.0.0.1:5177');
    const group=page.locator('.system-buttons');
    await group.getByRole('button',{name:'VOICE MUTE',exact:true}).waitFor();
    assert.equal(await group.locator('button').count(),4);
    await group.getByRole('button',{name:'VOICE MUTE',exact:true}).click();
    assert.deepEqual(requested,{action:'voice'});
    await group.getByRole('button',{name:'OPEN APP',exact:true}).click();
    assert.deepEqual(requested,{action:'launch'});
    const sizes=await group.locator('button').evaluateAll(items=>items.map(item=>({w:item.clientWidth,h:item.clientHeight})));
    assert.ok(sizes.every(s=>s.w>=44&&s.h>=44),JSON.stringify(sizes));
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await page.screenshot({path:`runtime/screenshots/buttons-${width}.png`,fullPage:true});
    await page.evaluate(()=>{window.testButtons=window.testButtons.filter(b=>b.id!=='voice');});
    await group.getByRole('button',{name:'VOICE MUTE',exact:true}).waitFor({state:'detached'});
    await page.reload();
    await group.getByRole('button',{name:'OPEN APP',exact:true}).waitFor();
    assert.equal(await group.getByRole('button',{name:'OPEN APP',exact:true}).count(),1);
    assert.deepEqual(errors,[]);
    await page.close();
  }
  const readOnly=await browser.newPage({reducedMotion:'reduce'});
  await readOnly.goto('http://127.0.0.1:5177');
  await readOnly.getByText('ONLINE',{exact:true}).waitFor();
  assert.equal(await readOnly.locator('.system-buttons').getByRole('button',{name:'HDR',exact:true}).isDisabled(),true);
  await readOnly.getByRole('button',{name:'CLOCK MODE',exact:true}).click();
  await readOnly.getByRole('button',{name:'Return to Heimdall dashboard'}).waitFor();
  console.log('Four configured slots, metadata-only dispatch, hot removal, touch layouts and read-only Clock Mode passed.');
} finally {await browser.close();}
