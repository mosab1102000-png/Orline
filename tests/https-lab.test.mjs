import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync,spawn} from 'node:child_process';
import {mkdtemp,readFile,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import https from 'node:https';
test('HTTPS private lab with trusted test certificate, Secure cookie, sandbox flows',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'orline-tls-')),cert=join(dir,'cert.pem'),key=join(dir,'key.pem');
 let child;
 try{
  execFileSync('openssl',['req','-x509','-newkey','rsa:2048','-nodes','-keyout',key,'-out',cert,'-days','1','-subj','/CN=localhost','-addext','subjectAltName=DNS:localhost,IP:127.0.0.1'],{stdio:'ignore'});
  const ca=await readFile(cert),stamp=Date.now(),xau=join(dir,'xau.json'),fx=join(dir,'fx.json');
  await writeFile(xau,JSON.stringify({schema:'orline-xau-quote-v1',environment:'SANDBOX',unit:'USD_PER_TROY_OUNCE',bid:4000,ask:4002,timestampMs:stamp}));
  await writeFile(fx,JSON.stringify({schema:'orline-fx-quote-v1',environment:'SANDBOX',unit:'EGP_PER_USD',bid:50,ask:50.1,timestampMs:stamp}));
  const env={...process.env,HOST:'127.0.0.1',PORT:'0',ORLINE_DB:join(dir,'api.sqlite'),ORLINE_TLS_CERT:cert,ORLINE_TLS_KEY:key,ORLINE_XAU_FILE:xau,ORLINE_FX_FILE:fx,ORLINE_TEAM_PASSWORD:'Training-TLS-2026'};
  child=spawn(process.execPath,['src/server.mjs'],{cwd:new URL('../',import.meta.url),env,stdio:['ignore','pipe','pipe']});
  const port=await new Promise((res,rej)=>{let log='';const timeout=setTimeout(()=>rej(Error('TLS lab did not start')),10000);child.stdout.on('data',b=>{log+=b.toString();const m=log.match(/https:\/\/127\.0\.0\.1:(\d+)/);if(m){clearTimeout(timeout);res(Number(m[1]));}});child.once('exit',()=>{clearTimeout(timeout);rej(Error('TLS lab exited'))})});
  let cookie='';const req=(path,payload)=>new Promise((resolve,reject)=>{
   const data=payload?JSON.stringify(payload):null;
   const r=https.request({hostname:'127.0.0.1',port,path,method:payload?'POST':'GET',ca,headers:{...(cookie?{cookie}:{}),...(payload?{'Content-Type':'application/json','Content-Length':Buffer.byteLength(data),origin:'https://127.0.0.1:'+port}:{})}},res=>{
    let body='';res.on('data',b=>body+=b);res.on('end',()=>resolve({code:res.statusCode,cookies:res.headers['set-cookie']||[],...JSON.parse(body)}));
   });r.on('error',reject);r.end(data);
  });
  const h=await req('/api/health');assert.equal(h.features.payments,'SANDBOX_ONLY');const market=await req('/api/market/reference');assert.equal(market.status,'SANDBOX_REFERENCE_ONLY');assert.ok(market.theoretical.bid>0);
  const login=await req('/api/team/login',{id:'customer-a',password:env.ORLINE_TEAM_PASSWORD});assert.equal(login.code,200);assert.match(login.cookies[0],/; Secure/);cookie=login.cookies[0].split(';')[0];
  const otp=await req('/api/team/verification/start',{});assert.equal(otp.code,200);assert.equal(otp.testInbox.channel,'LOCAL_TEST_ONLY');
  const verified=await req('/api/team/verification/confirm',{challengeId:otp.verification.challengeId,code:otp.testInbox.code});assert.equal(verified.verification.status,'VERIFIED_DEMO');
  const action=(action,payload)=>req('/api/team/action',{action,payload});
  const q=await action('quote',{productId:'bar1',qty:1});assert.equal(q.code,200);
  const p=await action('paymentStart',{quoteId:q.result.id});assert.equal(p.code,200);
  const paid=await action('paymentConfirm',{id:p.result.id,outcome:'APPROVE'});assert.equal(paid.result.status,'PAID');assert.equal(paid.state.orders.length,1);
  const repeat=await action('paymentConfirm',{id:p.result.id,outcome:'APPROVE'});assert.equal(repeat.state.orders.length,1);
  assert.equal(paid.state.integrity,null);assert.equal(paid.state.paymentIntents.length,1);
 }finally{if(child&&child.exitCode===null){child.kill();await new Promise(r=>child.once('exit',r));}await rm(dir,{recursive:true,force:true})}
});
