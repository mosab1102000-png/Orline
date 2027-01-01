import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {enterpriseState,operate} from '../public/enterprise.js';
import {quoteIntent,pendingRequests} from '../public/controls.js';
const T=1700000000000,ca={role:'customer',id:'customer-a',name:'a'};
const snap=s=>JSON.stringify({units:s.units.map(u=>u.status),journal:s.journal.length,quotes:s.quotes.length,cash:s.cash});

test('a reused requestId with a different branch, action or gift details is refused with no stock or ledger change',()=>{
 const s=enterpriseState(T),rid='req-intent-0001';
 const g=operate(s,'giftQuote',{productId:'bar1',qty:1,branchId:'SOHAG',recipient:'أمي',message:'كل سنة وانت طيبة',requestId:rid},T,ca);
 assert.equal(g.requestIntent,quoteIntent('giftQuote',{productId:'bar1',qty:1,branchId:'SOHAG',recipient:'أمي',message:'كل سنة وانت طيبة'}));
 const before=snap(s);
 assert.equal(operate(s,'giftQuote',{productId:'bar1',qty:1,recipient:' أمي ',message:'كل سنة وانت طيبة',requestId:rid},T+1,ca).id,g.id,'same canonical intent (default branch, trimmed text) replays');
 for(const p of [{action:'giftQuote',productId:'bar1',qty:1,recipient:'أختي',message:'كل سنة وانت طيبة'},{action:'giftQuote',productId:'bar1',qty:1,recipient:'أمي',message:'رسالة أخرى'},
                 {action:'giftQuote',productId:'bar1',qty:1,branchId:'OTHER',recipient:'أمي',message:'كل سنة وانت طيبة'},{action:'quote',productId:'bar1',qty:1}]){
  const {action,...payload}=p;
  assert.throws(()=>operate(s,action,{...payload,requestId:rid},T+2,ca),/مستخدم لطلب مختلف/,JSON.stringify(p));
  assert.equal(snap(s),before,'refusal leaves stock, journal, quotes and cash unchanged');
 }
});

test('app-side request ids: kept across an ambiguous failure, replaced after a terminal outcome, expire',()=>{
 const mem=new Map(),store={getItem:k=>mem.get(k)??null,setItem:(k,v)=>mem.set(k,v),removeItem:k=>mem.delete(k)};
 let n=0,t=0;const ids=pendingRequests(store,()=>'id-'+(++n)+'-xxxxxxxx',()=>t);
 const a=quoteIntent('quote',{productId:'bar5',qty:1}),b=quoteIntent('quote',{productId:'bar5',qty:2});
 const first=ids.idFor(a);assert.equal(ids.idFor(a),first,'retry after ambiguous failure reuses the id');
 assert.notEqual(ids.idFor(b),first,'a different operation gets its own id');
 const again=pendingRequests(store,()=>'other',()=>t);assert.equal(again.idFor(a),first,'survives a reload (persisted)');
 ids.settle(a);assert.notEqual(ids.idFor(a),first,'after a terminal outcome the next operation is new');
 t=16*60*1000;assert.equal(ids.pending()>=1,true);const fresh=ids.idFor(b);assert.notEqual(fresh,'id-2-xxxxxxxx','stale ids expire');
 const broken=pendingRequests({getItem(){throw Error('blocked')},setItem(){throw Error('blocked')}},()=>'z-12345678');assert.equal(broken.idFor(a),'z-12345678','storage failure does not break reservations');
});

test('HTTP: response lost after commit, retry with the same id returns the same quote and reserves once',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'orl-idem-')),pw='Idempotency-Tests-Only-2026';
 const env={...process.env,HOST:'127.0.0.1',PORT:'0',ORLINE_DB:join(dir,'lab.sqlite'),ORLINE_TEAM_PASSWORD:pw};
 for(const k of ['ORLINE_TLS_CERT','ORLINE_TLS_KEY','ORLINE_SECURE_COOKIE','ORLINE_XAU_FILE','ORLINE_FX_FILE'])delete env[k];
 const child=spawn(process.execPath,['src/server.mjs'],{cwd:new URL('../',import.meta.url),env,stdio:['ignore','pipe','pipe']});
 try{
  const base=await new Promise((res,rej)=>{let log='';const to=setTimeout(()=>rej(Error(log)),15000);child.stdout.on('data',b=>{log+=b;const m=log.match(/http:\/\/127\.0\.0\.1:(\d+)/);if(m){clearTimeout(to);res('http://127.0.0.1:'+m[1])}})});
  const req=async(path,cookie='',body)=>{const r=await fetch(base+path,{method:body?'POST':'GET',headers:{...(cookie?{cookie}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});return {code:r.status,cookie:r.headers.get('set-cookie')?.split(';')[0],...await r.json()}};
  const c=(await req('/api/team/login','',{id:'customer-a',password:pw})).cookie;
  const avail=async()=>(await req('/api/team/state',c)).state.catalog.find(x=>x.id==='bar5').available;
  const start=await avail(),payload={productId:'bar5',qty:1,branchId:'SOHAG',requestId:'http-retry-0001'};
  const lost=await req('/api/team/action',c,{action:'quote',payload});assert.equal(lost.code,200);// response treated as lost by the client
  const retry=await req('/api/team/action',c,{action:'quote',payload});assert.equal(retry.code,200);
  assert.equal(retry.result.id,lost.result.id);assert.equal(await avail(),start-1,'exactly one unit reserved');
  assert.equal(retry.state.quotes.filter(q=>q.requestId==='http-retry-0001').length,1);
  const other=await req('/api/team/action',c,{action:'quote',payload:{...payload,branchId:'ASSIUT'}});assert.equal(other.code,400);assert.match(other.error,/مختلف/);
  assert.equal(await avail(),start-1,'refusal reserves nothing');
 }finally{child.kill();if(child.exitCode===null)await new Promise(r=>child.once('exit',r));await rm(dir,{recursive:true,force:true});}
});
