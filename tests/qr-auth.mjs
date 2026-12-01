import assert from 'node:assert/strict';
import {request} from 'node:https';
import {readFile} from 'node:fs/promises';
import {X509Certificate} from 'node:crypto';
const origin=process.env.HEIMDALL_ORIGIN;
if(!origin||!process.env.HEIMDALL_TEST_CA||!process.env.HEIMDALL_TEST_CODE)throw new Error('Isolated QR authorization test configuration required');
const ca=new X509Certificate(await readFile(process.env.HEIMDALL_TEST_CA)).toString();
function call(path,payload,extra={}){return new Promise((resolve,reject)=>{
 const req=request(origin+path,{method:'POST',ca,headers:{Origin:origin,'Content-Type':'application/json',...extra}},res=>{let body='';res.on('data',c=>body+=c);res.on('end',()=>resolve({status:res.statusCode,headers:res.headers,body}));});
 req.setTimeout(8000,()=>req.destroy(new Error('QR authorization timed out')));req.on('error',reject);req.end(JSON.stringify(payload));
});}
const payload={code:process.env.HEIMDALL_TEST_CODE,requestedControl:false};
const paired=await call('/api/v1/pair',payload);
if(process.env.HEIMDALL_TEST_QR_EXPIRED==='true'){
 assert.equal(paired.status,401);console.log('Expired QR code rejected by the server.');
}else{
 assert.equal(paired.status,200);const granted=JSON.parse(paired.body);assert.equal(granted.control,false,'QR read-only request must cap a Windows control grant');
 const headers={Cookie:paired.headers['set-cookie'][0].split(';')[0],'X-Heimdall-CSRF':granted.csrf};
 assert.equal((await call('/api/v1/actions/audio',{action:'up'},headers)).status,403);
 assert.equal((await call('/api/v1/pair',payload)).status,401);
 assert.equal((await call('/api/v1/session/revoke',{},headers)).status,204);
 console.log('QR read-only ceiling, forbidden control actions, one-time consumption and revocation passed.');
}
