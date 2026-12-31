import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
test('HTTP API, isolated demo session, persisted state and end-to-end physical simulation',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'orline-'));
 const port=19000+Math.floor(Math.random()*5000),base='http://127.0.0.1:'+port;
 const launch=()=>spawn(process.execPath,['src/server.mjs'],{cwd:new URL('../',import.meta.url),env:{...process.env,PORT:String(port),ORLINE_DB:join(dir,'demo.sqlite')},stdio:['ignore','pipe','pipe']});
 let child=launch();
 async function ready(){for(let i=0;i<50;i++){try{if((await fetch(base+'/api/health')).ok)return}catch{}await sleep(100)}throw Error('server did not start')}
 async function stop(){if(child.exitCode===null){child.kill();await new Promise(r=>child.once('exit',r))}}
 let cookie='';
 const access=async(path,body,withCookie=true)=>{
  const res=await fetch(base+path,{method:body?'POST':'GET',headers:{...(withCookie&&cookie?{cookie}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
  if(res.headers.get('set-cookie')&&withCookie)cookie=res.headers.get('set-cookie').split(';')[0];
  return {status:res.status,...await res.json()};
 };
 const act=(action,payload)=>access('/api/action',{action,payload});
 try{
  await ready();
  const html=await fetch(base+'/');assert.equal(html.status,200);assert.match(await html.text(),/ORLINE/);
  const begin=await access('/api/state');assert.equal(begin.mode,'DEMO');assert.equal(begin.state.orders.length,0);
  const {result:q}=await act('quote',{productId:'bar5',qty:1});
  const payment=await act('payDemo',{quoteId:q.id});assert.equal(payment.status,200);assert.equal(payment.result.status,'PAID_DEMO');
  const duplicate=await act('payDemo',{quoteId:q.id});assert.equal(duplicate.state.orders.length,1);assert.equal(duplicate.result.id,payment.result.id);
  const delivery=await act('deliverDemo',{orderId:payment.result.id});assert.equal(delivery.state.portfolio.length,1);
  const bb=await act('buybackRequest',{mg:5000,purity:875000,appointment:'2026-12-20'});
  await act('inspectDemo',{id:bb.result.id,mg:5000,purity:875000});
  await act('acceptBuyback',{id:bb.result.id});
  const settled=await act('settleBuybackDemo',{id:bb.result.id});assert.equal(settled.result.status,'PAID_DEMO');
  const expected=settled.state.units.filter(u=>u.status!=='DELIVERED').reduce((a,u)=>a+u.mg,0);
  const close=await act('closeDay',{actualMg:expected,actualCash:settled.state.cash,maker:'A',checker:'B'});assert.equal(close.result.status,'MATCHED_DEMO');
  const second=await access('/api/state',undefined,false);assert.equal(second.state.orders.length,0);
  const forbidden=await act('issueDigitalGold',{});assert.equal(forbidden.status,400);
  await stop();child=launch();await ready();
  const saved=await access('/api/state');assert.equal(saved.state.orders[0].id,payment.result.id);assert.equal(saved.state.closes.length,1);assert.equal(saved.state.buybacks[0].status,'PAID_DEMO');
 }finally{await stop();await rm(dir,{recursive:true,force:true})}
});
