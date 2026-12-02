import assert from 'node:assert/strict';
import {chromium} from '../src/Heimdall.Web/node_modules/playwright-core/index.mjs';
const browser=await chromium.launch({executablePath:process.env.HEIMDALL_EDGE||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
try {
 for(const [width,height] of [[1280,800],[962,602],[320,740]]) {
  const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
  await page.route('**/api/v1/session',r=>r.fulfill({json:{paired:true,control:true,csrf:'accessibility-fixture'}}));
  let revocations=0;
  await page.route('**/api/v1/session/revoke',r=>{revocations++;return r.fulfill({status:503});});
  await page.addInitScript(()=>localStorage.setItem('heimdall.preferences.v1',JSON.stringify({splash:false,idleMinutes:0})));
  await page.goto('http://127.0.0.1:5177');await page.getByText('ONLINE',{exact:true}).waitFor();
  const settings=page.getByRole('button',{name:'Settings',exact:true});await settings.focus();await page.keyboard.press('Enter');
  await page.getByRole('dialog').waitFor();
  assert.equal(await page.evaluate(()=>{const ids=Array.from(document.querySelectorAll('[id]')).map(e=>e.id);return ids.length===new Set(ids).size}),true,'IDs remain unique');
  assert.equal(await page.locator('.hud-header').getAttribute('aria-hidden'),'true');
  assert.equal(await page.locator('.hud-footer').getAttribute('inert'),'');
  await page.keyboard.press('Shift+Tab');
  assert.ok(await page.evaluate(()=>!!document.activeElement?.closest('[role="dialog"]')));
  await page.keyboard.press('Escape');await page.getByRole('dialog').waitFor({state:'detached'});
  assert.ok(await settings.evaluate(e=>e===document.activeElement),'Settings restores keyboard focus to opener');
  assert.equal(await page.locator('.hud-header').getAttribute('aria-hidden'),null);
  await page.getByRole('button',{name:'CLOCK MODE',exact:true}).focus();await page.keyboard.press('Enter');
  const clock=page.getByRole('button',{name:'Return to Heimdall dashboard'});await clock.waitFor();
  assert.equal(await clock.getAttribute('aria-describedby'),'clock-reading');
  assert.match(await page.locator('#clock-reading').innerText(),/\d{2}:\d{2}/);
  for(const key of ['Tab','Shift+Tab']){await page.keyboard.press(key);assert.ok(await clock.evaluate(e=>e===document.activeElement));}
  await page.keyboard.press('Escape');await clock.waitFor({state:'detached'});
  assert.ok(await page.getByRole('button',{name:'CLOCK MODE',exact:true}).evaluate(e=>e===document.activeElement));
  await page.getByRole('button',{name:'Unpair',exact:true}).click();await page.getByRole('alertdialog').waitFor();
  assert.ok(await page.getByRole('button',{name:'Keep paired',exact:true}).evaluate(e=>e===document.activeElement));
  await page.keyboard.press('Escape');await page.getByRole('alertdialog').waitFor({state:'detached'});assert.equal(revocations,0,'Cancel never revokes pairing');
  await page.getByRole('button',{name:'Unpair',exact:true}).click();await page.getByRole('button',{name:'Unpair display',exact:true}).click();
  await page.getByRole('alert').filter({hasText:'Could not unpair'}).waitFor();assert.equal(revocations,1);
  await page.keyboard.press('Escape');await page.getByRole('alertdialog').waitFor({state:'detached'});
  assert.equal(await page.locator('.hud-footer').getAttribute('aria-hidden'),null,'Unpair restores background accessibility');
  await settings.click();await page.getByText('Theme designer',{exact:false}).first().click();
  for(const palette of ['Original','Bifrost','Ember','Frost','Monochrome','Daylight']) {
   await page.getByRole('button',{name:palette,exact:true}).click();
   const ratios=await page.evaluate(()=>{
    const s=getComputedStyle(document.documentElement),get=k=>s.getPropertyValue(k).trim();
    function lum(hex){return hex.match(/[a-f\d]{2}/gi).map(v=>parseInt(v,16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0)}
    const ratio=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05)};
    return {text:ratio(get('--ink'),get('--theme-surface')||'#071512'),muted:ratio(get('--muted'),get('--theme-surface')||'#071512'),focus:ratio(get('--teal'),get('--theme-surface')||'#071512')};
   });
   assert.ok(ratios.text>=4.5&&ratios.muted>=4.5&&ratios.focus>=3,`${palette}: ${JSON.stringify(ratios)}`);
   const lowContrast=await page.locator('.settings-panel').evaluate(panel=>{
    function rgb(value){return (value.match(/[\d.]+/g)||[]).map(Number)}
    function lum(c){return c.slice(0,3).map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0)}
    return Array.from(panel.querySelectorAll('label,p,summary,button,output,input[type="text"],input:not([type]),select')).filter(e=>e.getClientRects().length&&!e.disabled).flatMap(e=>{
      const fg=rgb(getComputedStyle(e).color);let parent=e,bg=[];
      while(parent){const value=rgb(getComputedStyle(parent).backgroundColor);if(value.length===3||value[3]===1){bg=value;break}parent=parent.parentElement}
      if(!bg.length)return [];
      const x=lum(fg),y=lum(bg),ratio=(Math.max(x,y)+.05)/(Math.min(x,y)+.05);
      return ratio<4.5?[{text:e.textContent?.trim().slice(0,50)||e.getAttribute('aria-label')||e.tagName,ratio}]:[];
    });
   });
   assert.deepEqual(lowContrast,[],`${palette} rendered settings contrast`);
  }
  await page.getByRole('button',{name:'Preview border on dashboard',exact:true}).click();
  await page.keyboard.press('Escape');await page.getByRole('heading',{name:'Display settings',exact:true}).waitFor();
  assert.equal(await page.getByRole('dialog').count(),1,'Escape leaves preview before closing settings');
  await page.keyboard.press('Escape');
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.close();
 }
 console.log('Keyboard/modal isolation and focus return, clock description, safe unpair errors, palette contrast and 320px reflow passed.');
} finally {await browser.close();}
