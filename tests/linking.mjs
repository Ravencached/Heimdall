import assert from 'node:assert/strict';
import { chromium } from '../src/Heimdall.Web/node_modules/playwright-core/index.mjs';
const browser=await chromium.launch({executablePath:process.env.HEIMDALL_EDGE||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
try {
 const page=await browser.newPage({viewport:{width:1280,height:800},reducedMotion:'reduce'});
 const posts=[],urls=[],errors=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{urls.push(r.url());if(r.method()==='POST')posts.push(r);});
 await page.route('**/api/v1/session',r=>r.fulfill({json:{paired:false,control:false,csrf:null}}));
 let pairControl=false;
 await page.route('**/api/v1/pair',r=>r.fulfill({json:{control:pairControl,csrf:'test-only'}}));
 await page.route('**/api/v1/session/revoke',r=>r.fulfill({status:204}));
 const expires=Math.floor(Date.now()/1000)+600;
 const fragment=`#heimdall=1&code=0123456789&expires=${expires}&scope=control`;
 await page.goto('http://127.0.0.1:5177/'+fragment);await page.getByRole('button',{name:'Pair device',exact:true}).waitFor();
 assert.equal(new URL(page.url()).hash,'');assert.equal(await page.getByLabel(/Enter the pairing code/).inputValue(),'0123456789');
 await page.getByText('read and Windows controls',{exact:true}).waitFor();assert.equal(posts.length,0,'Scanning must not pair automatically');
 assert.equal(urls.some(url=>url.includes('0123456789')),false,'QR code leaked into request URL');
 await page.getByRole('button',{name:'Pair device',exact:true}).click();await page.locator('.primary-grid').waitFor();
 assert.equal(posts.length,1);assert.equal(posts[0].postDataJSON().code,'0123456789');
 // Server permissions override the advertised QR scope.
 await page.getByRole('button',{name:'Settings',exact:true}).click();await page.locator('.connection-health summary').click();await page.getByText('Read-only — Windows actions are disabled',{exact:true}).waitFor();
 await page.reload();await page.getByRole('button',{name:'Pair device',exact:true}).waitFor();assert.equal(await page.getByLabel(/Enter the pairing code/).inputValue(),'');
 for(const hash of [`#heimdall=2&code=0123456789&expires=${expires}&scope=read`,fragment+'&extra=1',fragment.replace('0123456789','bad'),fragment.replace('scope=control','scope=admin'),fragment.replace(String(expires),String(expires-9999)),fragment.replace(String(expires),String(expires+99999))]) {
  await page.goto('http://127.0.0.1:5177/'+hash);await page.getByRole('button',{name:'Pair device',exact:true}).waitFor();
  await page.waitForFunction(()=>location.hash==='');
  assert.equal(await page.getByLabel(/Enter the pairing code/).inputValue(),'');assert.equal(new URL(page.url()).hash,'');await page.getByRole('status').filter({hasText:/QR|clock/}).waitFor();
 }
 await page.goto('about:blank');await page.clock.install({time:new Date()});
 await page.goto(`http://127.0.0.1:5177/#heimdall=1&code=0123456789&expires=${Math.floor(Date.now()/1000)+3}&scope=read`);
 await page.getByText('read-only',{exact:true}).waitFor();await page.clock.fastForward(5000);await page.clock.runFor(100);
 assert.equal(await page.getByRole('button',{name:'Pair device',exact:true}).isDisabled(),true);
 await page.getByLabel(/Enter the pairing code/).fill('9876543210');assert.equal(await page.getByRole('button',{name:'Pair device',exact:true}).isDisabled(),false);
 assert.equal(posts.length,1);
 pairControl=true;
 await page.goto(`http://127.0.0.1:5177/#heimdall=1&code=0123456789&expires=${Math.floor(Date.now()/1000)+600}&scope=read`);
 await page.waitForFunction(()=>document.querySelector('#pair-code')?.value==='0123456789');
 await page.getByRole('button',{name:'Pair device',exact:true}).click();await page.getByRole('status').filter({hasText:'Session revoked'}).waitFor();
 assert.equal(posts.length,3);assert.equal(posts[2].url().endsWith('/session/revoke'),true);assert.equal(posts[1].postDataJSON().requestedControl,false);
 assert.deepEqual(errors,[]);
 console.log('QR fragment removal, no pre-confirmation pairing, prefill, server scope authority, invalid/version/expiry handling and manual fallback passed.');
}finally{await browser.close();}
