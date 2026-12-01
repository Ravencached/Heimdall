// Render existing project artwork to true PNGs. No generated SVG or private artwork.
import {readFile,mkdir} from 'node:fs/promises';
import {chromium} from '../src/Heimdall.Web/node_modules/playwright-core/index.mjs';
const output='docs/screenshots';
await mkdir(output,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.HEIMDALL_EDGE||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
try {
  const page=await browser.newPage({viewport:{width:1024,height:500},deviceScaleFactor:1});
  const iconSource=await readFile('src/Heimdall.Android/res/drawable/heimdall.xml','utf8');
  const data=iconSource.match(/android:pathData="([^"]+)"/g).at(-1).match(/"([^"]+)"/)[1];
  await page.setContent('<canvas width="512" height="512"></canvas>');
  await page.evaluate(data=>{
    document.body.style.margin='0';
    const c=document.querySelector('canvas'),x=c.getContext('2d');
    x.fillStyle='#0a1915';x.fillRect(0,0,512,512);
    x.translate(76,76);x.scale(15,15);x.strokeStyle='#b8dfc8';x.lineWidth=1.15;x.lineCap='round';x.lineJoin='round';x.stroke(new Path2D(data));
  },data);
  await page.locator('canvas').screenshot({path:output+'/play-icon.png'});
  const shot=await readFile(output+'/overview.png');
  await page.setContent(`<style>*{box-sizing:border-box}body{margin:0;background:#05100d;color:#d0e4d6;font-family:Consolas,monospace}.graphic{width:1024px;height:500px;padding:54px;display:flex;align-items:center;gap:32px;border:12px ridge #987746}.copy{width:360px;flex:none}h1{font-size:52px;letter-spacing:4px;margin:0 0 20px;color:#71e7d4}p{font-size:25px;line-height:1.35;margin:0 0 24px}small{font-size:16px;color:#a3bbae}img{width:500px;border:1px solid #987746;border-radius:12px;box-shadow:0 10px 35px #000}</style><div class="graphic"><div class="copy"><h1>HEIMDALL</h1><p>Your PC.<br>Your companion screen.</p><small>Windows companion required<br>Phones · Tablets · Custom controls</small></div><img alt="Actual Heimdall dashboard" src="data:image/png;base64,${shot.toString('base64')}"></div>`);
  await page.locator('img').evaluate(image=>image.decode());
  await page.screenshot({path:output+'/play-feature.png'});
  await page.close();
  for(const layout of ['overview','controls']) {
    const phone=await browser.newPage({viewport:{width:360,height:720},deviceScaleFactor:3,reducedMotion:'reduce'});
    await phone.route('**/api/**',route=>route.fulfill({status:403,json:{status:'failure'}}));
    await phone.route('**/api/v1/session',route=>route.fulfill({json:{paired:true,control:false,csrf:null}}));
    await phone.addInitScript(layout=>{
      document.addEventListener('DOMContentLoaded',()=>document.documentElement.dataset.theme='release',{once:true});
      localStorage.setItem('heimdall.preferences.v1',JSON.stringify({title:'HEIMDALL',node:'DEMO',timeZone:'UTC',idleMinutes:0,splash:false,layout}));
      window.EventSource=class {
        constructor(){this.timer=setInterval(()=>{
          const at=new Date().toISOString();
          const metric=(value,unit)=>({value,unit,collectedAt:at,source:'Demonstration',status:'live',sensorId:null,reason:null});
          const metrics={};
          for(const [key,value,unit] of [['cpu.load',18,'%'],['cpu.temperature',48,'°C'],['cpu.clock',3800,'MHz'],['gpu.load',42,'%'],['gpu.temperature',55,'°C'],['gpu.clock',2100,'MHz'],['gpu.vram.used',4096,'MiB'],['gpu.vram.total',8192,'MiB'],['ram.load',38,'%'],['ram.used',12*2**30,'B'],['ram.total',32*2**30,'B']])metrics[key]=metric(value,unit);
          const buttons=layout==='controls'?Array.from({length:12},(_,i)=>({id:'demo'+i,label:['GAME SETUP','VOICE MUTE','OPEN CHAT','CAPTURE','WORK SETUP','FOCUS','OPEN NOTES','OPEN MUSIC','LIGHTS','BROWSER','HDR','CLOCK MODE'][i],icon:i===11?'clock':'keyboard',kind:i===11?'builtin':'macro',builtin:i===11?'clock':null,quick:i<4})):[{id:'hdr',label:'HDR',icon:'screen',kind:'builtin',builtin:'hdr'},{id:'clock',label:'CLOCK MODE',icon:'clock',kind:'builtin',builtin:'clock'}];
          this.onmessage?.({data:JSON.stringify({sentAt:at,buttons,telemetry:{collectedAt:at,cpu:'Example CPU',gpu:'Example GPU',metrics,volumes:[],history:{}},game:{status:'inactive',reason:null},desktop:{collectedAt:at,status:'live',volume:50,muted:false,displays:[{id:'demo',name:'Example display',hdrSupported:true,hdrEnabled:true}],buttonProtocol:2}})});
        },100);}
        close(){clearInterval(this.timer);}
      };
    },layout);
    await phone.goto(process.env.HEIMDALL_PREVIEW_ORIGIN||'http://127.0.0.1:5177');
    await phone.getByText('ONLINE',{exact:true}).waitFor();
    if(await phone.evaluate(()=>document.documentElement.dataset.theme)!=='release')throw new Error('Store screenshots require the release theme.');
    await phone.screenshot({path:output+`/play-phone-${layout}.png`});
    await phone.close();
  }
  console.log('512×512 PNG icon and 1024×500 PNG feature graphic prepared from existing public artwork.');
} finally {await browser.close();}
