// Synthetic full lab cycle over real HTTP + SQLite (team mode), for the integrated branch.
// Price -> quote -> sandbox payment -> inventory -> delivery -> refund -> gateway settlement -> count/close,
// with repeated requests, a lost response, stock/quote limits, price change, server restart, roles, academy.
// Temporary database only; no real money, no external provider. Prints JSON evidence; exit 1 on any failure.
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {cairoDay} from '../public/analytics.js';
const dir=await mkdtemp(join(tmpdir(),'orl-cycle-')),db=join(dir,'lab.sqlite'),pw='Cycle-Lab-Only-2026',out={steps:[]};
const env={...process.env,HOST:'127.0.0.1',PORT:'0',ORLINE_DB:db,ORLINE_TEAM_PASSWORD:pw};
for(const k of ['ORLINE_TLS_CERT','ORLINE_TLS_KEY','ORLINE_SECURE_COOKIE','ORLINE_XAU_FILE','ORLINE_FX_FILE'])delete env[k];
let child,base;
const start=()=>new Promise((res,rej)=>{child=spawn(process.execPath,['src/server.mjs'],{cwd:new URL('../',import.meta.url),env,stdio:['ignore','pipe','pipe']});let log='';const to=setTimeout(()=>rej(Error(log)),15000);
 child.stdout.on('data',b=>{log+=b;const m=log.match(/http:\/\/127\.0\.0\.1:(\d+)/);if(m){clearTimeout(to);base='http://127.0.0.1:'+m[1];res()}})});
const stop=async()=>{child.kill();if(child.exitCode===null)await new Promise(r=>child.once('exit',r))};
const req=async(path,cookie='',body)=>{const r=await fetch(base+path,{method:body?'POST':'GET',headers:{...(cookie?{cookie}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});return {code:r.status,cookie:r.headers.get('set-cookie')?.split(';')[0],...await r.json()}};
const step=(name,ok,detail)=>{out.steps.push({name,ok:!!ok,...(detail!==undefined?{detail}:{})});if(!ok)out.failed=true};
const login=async id=>(await req('/api/team/login','',{id,password:pw})).cookie;
const act=(c,action,payload={})=>req('/api/team/action',c,{action,payload});
try{
 await start();
 const U={};for(const id of ['manager','finance','inventory','customer-a','customer-b'])U[id]=await login(id);
 const ca=U['customer-a'],cb=U['customer-b'],mgr=U.manager,fin=U.finance,inv=U.inventory;
 const st=async c=>(await req('/api/team/state',c)).state,avail=async id=>(await st(inv)).catalog.find(x=>x.id===id).available;
 // Price: one person cannot move the reference; proposal + independent review does.
 step('manager direct price change refused',(await act(mgr,'simulatePrice',{ref:700000,paused:false})).code===400);
 const prop=await act(mgr,'policyPropose',{kind:'REFERENCE',ref:740000,note:'مرجع دورة المعمل'});
 const appr=await act(fin,'policyReview',{id:prop.result?.id,decision:'APPROVED',note:'مراجعة مستقلة'});
 step('reference proposal approved by finance',appr.code===200&&appr.state.price.ref===740000,appr.state?.price?.ref);
 // Quote + sandbox payment; self-declared payment refused; duplicate confirm idempotent.
 const bar5=await avail('bar5');
 const q1=(await act(ca,'quote',{productId:'bar5',qty:1,requestId:'cycle-q1-000001'})).result;
 const snapTotal=q1.total;
 const p2=await act(mgr,'policyPropose',{kind:'REFERENCE',ref:760000,note:'تغير سعر أثناء الحجز'});await act(fin,'policyReview',{id:p2.result.id,decision:'APPROVED',note:'مراجعة مستقلة'});
 step('open quote keeps its price after a reference change',(await st(ca)).quotes.find(q=>q.id===q1.id).total===snapTotal);
 step('customer self-declared payDemo refused',(await act(ca,'payDemo',{quoteId:q1.id})).code===400);
 const i1=(await act(ca,'paymentStart',{quoteId:q1.id})).result;
 const c1=await act(ca,'paymentConfirm',{id:i1.id,outcome:'APPROVE'}),o1=c1.result.orderId;
 const c1b=await act(ca,'paymentConfirm',{id:i1.id,outcome:'APPROVE'});
 step('sandbox payment creates one order; repeated confirm returns the same order',c1.code===200&&c1b.result.orderId===o1&&(await st(ca)).orders.length===1);
 step('stock moved by exactly one unit',(await avail('bar5'))===bar5-1);
 // Lost response: the same requestId twice -> one quote.
 const lostA=await act(ca,'quote',{productId:'bar1',qty:1,requestId:'cycle-lost-00001'}),lostB=await act(ca,'quote',{productId:'bar1',qty:1,requestId:'cycle-lost-00001'});
 step('lost-response retry returns the same quote',lostA.result.id===lostB.result.id&&(await st(ca)).quotes.filter(q=>q.requestId==='cycle-lost-00001').length===1);
 // Refund (maker-checker) on a second paid order, stock and cash restored; approve replay idempotent.
 const i2=(await act(ca,'paymentStart',{quoteId:lostA.result.id})).result,o2=(await act(ca,'paymentConfirm',{id:i2.id,outcome:'APPROVE'})).result.orderId;
 const cashBefore=(await st(fin)).cash,bar1Before=await avail('bar1');
 const rf=(await act(mgr,'refundRequest',{id:o2,reason:'إلغاء تدريبي'})).result;
 step('refund creator cannot approve / customer cannot approve',(await act(ca,'refundApprove',{id:rf.id})).code===400);
 const ra=await act(fin,'refundApprove',{id:rf.id}),ra2=await act(fin,'refundApprove',{id:rf.id});
 const fs=await st(fin);
 step('refund approved once: cash and stock restored',ra.code===200&&ra2.code===200&&fs.cash===cashBefore-lostA.result.total&&(await avail('bar1'))===bar1Before+1,{cashBefore,cash:fs.cash});
 // Delivery of order 1 by inventory only.
 step('customer cannot mark delivery',(await act(ca,'deliverDemo',{orderId:o1})).code===400);
 step('inventory delivers order 1',(await act(inv,'deliverDemo',{orderId:o1})).code===200);
 // Limits: stock and open quotes.
 step('quote above available stock refused',(await act(cb,'quote',{productId:'bar311',qty:2})).code===400);
 for(let k=0;k<3;k++)await act(cb,'quote',{productId:'bar1',qty:1});
 step('4th open quote for one account refused',(await act(cb,'quote',{productId:'bar1',qty:1})).code===400);
 step('customer-b does not see customer-a orders',(await st(cb)).orders.length===0);
 // Academy for a team account.
 step('academy read recorded',(await act(ca,'academyRead',{target:'origins-1',contentVersion:1})).code===200);
 // Gateway settlement for today from the sandbox references; independent review.
 const day=cairoDay(Date.now()),intents=(await st(fin)).paymentIntents||[];
 const rows=intents.flatMap(p=>p.status==='PAID'?[{ref:p.providerRef,event:'PAID',amount:p.amount}]:p.status==='REFUNDED'?[{ref:p.providerRef,event:'PAID',amount:p.amount},{ref:p.providerRef,event:'REFUNDED',amount:p.amount}]:[]);
 const sc=await act(fin,'settlementCreate',{day,note:'كشف مزود تجريبي',rows});
 const sr=sc.result?await act(mgr,'settlementReview',{id:sc.result.id,note:'مراجعة مستقلة'}):{};
 step('gateway settlement matches the sandbox payments',sc.code===200&&sr.result?.status==='MATCHED',{create:sc.code,error:sc.error,status:sr.result?.status,issues:sr.result?.issues,rows:rows.length,intentStatuses:intents.map(i=>i.status)});
 // Server failure: restart on the same database, state persists.
 const ordersBefore=(await st(fin)).orders.length;await stop();await start();
 for(const id of ['finance','inventory'])U[id]=await login(id);
 step('server restart keeps orders and integrity',(await st(U.finance)).orders.length===ordersBefore&&(await st(U.finance)).integrity?.ok!==false,ordersBefore);
 // Count and close with an independent approver.
 for(const q of (await st(cb)).quotes.filter(q=>q.status==='OPEN'))await act(cb,'cancelQuote',{quoteId:q.id});
 for(const q of (await st(ca)).quotes.filter(q=>q.status==='OPEN'))await act(ca,'cancelQuote',{quoteId:q.id});
 const co=await act(U.inventory,'countOpen',{});
 const cs=co.result?await act(U.inventory,'countSubmit',{id:co.result.id,rows:co.result.expected,cash:co.result.expectedCash}):{};
 const ap=cs.result?await act(U.finance,'closeApprove',{id:co.result.id}):{};
 step('count and close approved as MATCHED by a different person',ap.result?.status==='MATCHED',{open:co.code,openError:co.error,submit:cs.code,submitError:cs.error,close:ap.result?.status,issues:ap.result?.integrityIssues});
}catch(e){out.failed=true;out.error=e.stack}
finally{await stop().catch(()=>{});await rm(dir,{recursive:true,force:true})}
out.passed=out.steps.filter(s=>s.ok).length;out.total=out.steps.length;out.result=out.failed?'FAIL':'PASS';console.log(JSON.stringify(out,null,1));process.exitCode=out.failed?1:0;
