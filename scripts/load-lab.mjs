// Bounded load exercise on a child instance of THIS private lab only.
// No arbitrary target URL; temporary SQLite data are removed after completion.
import {spawn} from 'node:child_process';
import {mkdtemp,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {performance} from 'node:perf_hooks';
import assert from 'node:assert/strict';
const clients=Number(process.argv[2]||100),output=process.argv[3];
if(!Number.isInteger(clients)||clients<1||clients>120)throw Error('clients must be 1..120');
const folder=await mkdtemp(join(tmpdir(),'orline-load-')),pw='Local-Load-Lab-Only-2026';
const env={...process.env,HOST:'127.0.0.1',PORT:'0',ORLINE_DB:join(folder,'lab.sqlite'),ORLINE_TEAM_PASSWORD:pw};
for(const k of ['ORLINE_TLS_CERT','ORLINE_TLS_KEY','ORLINE_SECURE_COOKIE','ORLINE_XAU_FILE','ORLINE_FX_FILE'])delete env[k];
const child=spawn(process.execPath,['src/server.mjs'],{cwd:new URL('../',import.meta.url),env,stdio:['ignore','pipe','pipe']});
let base,log='',errors=[],samples=[];const percentile=(a,p)=>a[Math.max(0,Math.ceil(p*a.length)-1)]??0;
async function call(path,cookie='',payload){
 const start=performance.now();
 const r=await fetch(base+path,{method:payload?'POST':'GET',headers:{...(cookie?{cookie}:{}),...(payload?{'Content-Type':'application/json'}:{})},body:payload?JSON.stringify(payload):undefined,signal:AbortSignal.timeout(20000)});
 const j=await r.json();samples.push({path,ms:performance.now()-start,status:r.status});
 return {code:r.status,cookie:r.headers.get('set-cookie')?.split(';')[0],...j};
}
async function one(index){
 try{
  const first=await call('/api/state');assert.equal(first.code,200);const cookie=first.cookie;
  const act=async(action,payload)=>{const r=await call('/api/action',cookie,{action,payload});assert.equal(r.code,200,r.error);return r;};
  const q=(await act('quote',{productId:'bar1',qty:1})).result;
  const p=(await act('paymentStart',{quoteId:q.id})).result;
  const paid=(await act('paymentConfirm',{id:p.id,outcome:'APPROVE'})).result;
  const duplicate=(await act('paymentConfirm',{id:p.id,outcome:'APPROVE'})).result;assert.equal(duplicate.orderId,paid.orderId);
  await act('deliverDemo',{orderId:paid.orderId});
  const state=(await call('/api/state',cookie)).state;
  assert.equal(state.orders.length,1);assert.equal(state.portfolio.length,1);assert.equal(state.integrity.ok,true);assert.equal(state.reconciliation.cashVariance,0);
 }catch(e){errors.push({client:index,message:e.message});}
}
try{
 await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Lab start timed out')),10000);child.stdout.on('data',b=>{log+=b.toString();const m=log.match(/http:\/\/127\.0\.0\.1:(\d+)/);if(m){base='http://127.0.0.1:'+m[1];clearTimeout(timer);resolve()}});child.once('exit',code=>{clearTimeout(timer);reject(Error('Lab exited '+code))})});
 const started=performance.now(),parallel=Math.min(clients,25);
 let next=0;await Promise.all(Array.from({length:parallel},async()=>{while(next<clients){const i=next++;await one(i)}}));
 const elapsed=performance.now()-started,transactions=samples.length,sorted=samples.map(s=>s.ms).sort((a,b)=>a-b);
 // Two known training accounts exercise contention of the same 2-item reserve stock.
 const login=async id=>{const r=await call('/api/team/login','',{id,password:pw});assert.equal(r.code,200);return r.cookie};
 const [a,b]=await Promise.all([login('customer-a'),login('customer-b')]);
 const results=await Promise.all([a,b].map(c=>call('/api/team/action',c,{action:'quote',payload:{productId:'bar50',qty:2}})));
 assert.equal(results.filter(x=>x.code===200).length,1);assert.equal(results.filter(x=>x.code===400).length,1);
 const winner=results.findIndex(x=>x.code===200),cancel=await call('/api/team/action',[a,b][winner],{action:'cancelQuote',payload:{quoteId:results[winner].result.id}});
 assert.equal(cancel.code,200);assert.equal(cancel.state.catalog.find(x=>x.id==='bar50').available,2);
 const report={environment:'LOCAL_PRIVATE_SYNTHETIC_HTTP_SQLITE',date:new Date().toISOString(),node:process.version,clients,parallel,completed:clients-errors.length,unexpectedErrors:errors.length,errors,measuredRequests:transactions,elapsedMs:+elapsed.toFixed(1),requestsPerSecond:+(transactions/(elapsed/1000)).toFixed(1),latencyMs:{p50:+percentile(sorted,.5).toFixed(1),p95:+percentile(sorted,.95).toFixed(1),max:+(sorted.at(-1)||0).toFixed(1)},sharedStockContention:{requests:2,approved:1,rejected:1,stockRestored:2},limitations:'Local single process, isolated synthetic accounts, capped parallelism; not production scalability or mobile network measurement.'};
 console.log(JSON.stringify(report,null,2));if(output)await writeFile(output,JSON.stringify(report,null,2)+'\n',{flag:'wx'});if(errors.length)process.exitCode=1;
}finally{child.kill();if(child.exitCode===null)await new Promise(r=>child.once('exit',r));await rm(folder,{recursive:true,force:true})}
