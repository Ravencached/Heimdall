// Deterministic raster artwork from the project's existing MIT icon paths.
// Run in the repository root. No SVG assets or external artwork are used.
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {chromium} from '../src/Heimdall.Web/node_modules/playwright-core/index.mjs';
const paths=JSON.parse(await readFile('packaging/artwork/icon-paths.json','utf8'));
const output='src/Heimdall.Web/public/ui';
await mkdir(output+'/icons',{recursive:true});
const browser=await chromium.launch({executablePath:process.env.HEIMDALL_EDGE||'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',headless:true});
try {
 const page=await browser.newPage();
 async function draw(file,width,height,kind,path){
  const data=await page.evaluate(({width,height,kind,path})=>{
   const c=document.createElement('canvas');c.width=width;c.height=height;const x=c.getContext('2d');
   if(kind==='icon'){
    x.scale(width/24,height/24);x.strokeStyle='#fff';x.fillStyle='#fff';x.lineWidth=1.45;x.lineCap='round';x.lineJoin='round';
    x.stroke(new Path2D(path));
   } else if(kind==='solid'){
    x.scale(width/24,height/24);x.fillStyle='#fff';x.fill(new Path2D(path));
   } else if(kind==='ornament'){
    x.scale(width/54,height/14);x.fillStyle='#17251d';x.strokeStyle='#b69961';x.lineWidth=1;
    const p=new Path2D('M1 7 12 2 22 7 12 12ZM53 7 42 2 32 7 42 12ZM18 7 27 2 36 7 27 12Z');x.fill(p);x.stroke(p);
   } else {
    x.translate(width/2,height/2);x.scale(width/360,height/360);
    const ring=(radius,color,line=1)=>{x.beginPath();x.arc(0,0,radius,0,Math.PI*2);x.strokeStyle=color;x.lineWidth=line;x.stroke();};
    ring(169,'#90774b',1.3);ring(164,'#3c3828',2);ring(160,'#645637',.7);ring(138,'#345746',1);
    for(let i=0;i<60;i++){x.save();x.rotate(i*Math.PI/30);x.beginPath();x.moveTo(0,-156);x.lineTo(0,i%5===0?-142:-150);x.strokeStyle=i%5===0?'#ad9665':'#49614b';x.lineWidth=i%5===0?2:1;x.stroke();x.restore();}
    for(let i=0;i<4;i++){x.save();x.rotate(i*Math.PI/2);x.beginPath();x.moveTo(0,-178);x.lineTo(6,-171);x.lineTo(0,-164);x.lineTo(-6,-171);x.closePath();x.fillStyle='#ad8952';x.fill();x.restore();}
   }
   return c.toDataURL('image/png').split(',')[1];
  },{width,height,kind,path});
  await writeFile(output+'/'+file,Buffer.from(data,'base64'));
 }
 for(const [name,path] of Object.entries(paths))await draw('icons/'+name+'.png',192,192,['play','pause','previous','next'].includes(name)?'solid':'icon',path);
 await draw('ornament.png',216,56,'ornament');
 await draw('clock-dial.png',1080,1080,'dial');
 console.log(`Rendered ${Object.keys(paths).length} icon masks, clock dial and divider as PNG.`);
} finally {await browser.close();}
