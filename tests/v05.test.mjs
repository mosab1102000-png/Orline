import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {enterpriseState,ensureEnterprise,operate,viewEnterprise,operationalReview,cashPosition} from '../public/enterprise.js';
import {noticeFeed} from '../public/notices.js';
import {makeReport} from '../public/reports.js';
import {createVerificationLab} from '../src/verification-lab.mjs';
import {evaluateReference} from '../src/reference-feed.mjs';
const t=1700000000000,a=(role,id=role)=>({role,id,name:id});
const ca=a('customer','customer-a'),cb=a('customer','customer-b'),inv=a('inventory'),fin=a('finance'),mgr=a('manager');
const act=(s,k,p={},actor=ca,dt=0)=>operate(s,k,p,t+dt,actor);
const reserve=s=>act(s,'quote',{productId:'bar1',qty:1});
test('sandbox payment decline, retry and exact-once approval preserve amount and ledger',()=>{
 const s=enterpriseState(t),q=reserve(s),cash=s.cash,first=act(s,'paymentStart',{quoteId:q.id,amount:1});
 assert.equal(first.amount,q.total);assert.equal(first.provider,'ORLINE_SANDBOX');assert.equal(act(s,'paymentStart',{quoteId:q.id}).id,first.id);
 act(s,'paymentConfirm',{id:first.id,outcome:'DECLINE'});assert.equal(s.cash,cash);assert.equal(s.orders.length,0);assert.equal(q.status,'OPEN');
 const second=act(s,'paymentStart',{quoteId:q.id});assert.notEqual(second.id,first.id);
 assert.throws(()=>act(s,'payDemo',{quoteId:q.id}),/جلسة الدفع/);
 const result=act(s,'paymentConfirm',{id:second.id,outcome:'APPROVE',amount:1});assert.equal(result.status,'PAID');
 assert.equal(s.cash,cash+q.total);assert.equal(act(s,'paymentConfirm',{id:second.id,outcome:'APPROVE'}).orderId,result.orderId);
 assert.equal(s.orders.length,1);assert.equal(s.cash,cash+q.total);assert.ok(operationalReview(s).ok);assert.equal(cashPosition(s).advances,q.total);
});
test('sandbox intent cannot finalize when reservation expired or canceled',()=>{
 const s=enterpriseState(t),q=reserve(s),p=act(s,'paymentStart',{quoteId:q.id}),cash=s.cash;
 viewEnterprise(s,ca,t+60000);assert.equal(p.status,'EXPIRED');
 assert.equal(act(s,'paymentConfirm',{id:p.id,outcome:'APPROVE'},ca,60001).status,'EXPIRED');assert.equal(s.cash,cash);assert.equal(s.orders.length,0);
 const q2=act(s,'quote',{productId:'bar1',qty:1},ca,61000),p2=act(s,'paymentStart',{quoteId:q2.id},ca,61001);act(s,'cancelQuote',{quoteId:q2.id},ca,61002);
 assert.equal(p2.status,'CANCELLED');assert.equal(act(s,'paymentConfirm',{id:p2.id,outcome:'APPROVE'},ca,61003).status,'CANCELLED');assert.ok(operationalReview(s).ok);
});
test('owner-specific payment history, notification and read markers',()=>{
 const s=enterpriseState(t),q=reserve(s),p=act(s,'paymentStart',{quoteId:q.id});act(s,'paymentConfirm',{id:p.id,outcome:'APPROVE'});
 const own=viewEnterprise(s,ca,t),other=viewEnterprise(s,cb,t);assert.equal(own.paymentIntents.length,1);assert.equal(other.paymentIntents.length,0);
 const notices=noticeFeed(own);assert.ok(notices.some(n=>n.kind==='order'));assert.equal(noticeFeed(other).length,0);
 assert.equal(makeReport(own,'payments').count,1);assert.equal(makeReport(other,'payments').count,0);
 act(s,'noticeRead',{id:notices[0].id});assert.equal(noticeFeed(viewEnterprise(s,ca,t)).find(n=>n.id===notices[0].id).read,true);
 assert.equal(viewEnterprise(s,cb,t).noticeReads.length,0);
 act(s,'deliverDemo',{orderId:p.orderId},inv);assert.ok(noticeFeed(viewEnterprise(s,ca,t)).some(n=>n.status==='DELIVERED_DEMO'&&!n.read));
 act(s,'noticeReadAll');assert.ok(noticeFeed(viewEnterprise(s,ca,t)).every(n=>n.read));
});
test('sandbox refund updates intent exactly once and preserves customer advance reconciliation',()=>{
 const s=enterpriseState(t),q=reserve(s),p=act(s,'paymentStart',{quoteId:q.id});act(s,'paymentConfirm',{id:p.id,outcome:'APPROVE'});
 const f=act(s,'refundRequest',{id:p.orderId,reason:'تدريب'},mgr);act(s,'refundApprove',{id:f.id},fin);
 assert.equal(p.status,'REFUNDED');assert.equal(cashPosition(s).advances,0);assert.ok(operationalReview(s).ok);
 assert.equal(act(s,'paymentConfirm',{id:p.id,outcome:'APPROVE'}).status,'REFUNDED');
});
test('sandbox intent cancellation leaves quote for another session; no charges',()=>{
 const s=enterpriseState(t),q=reserve(s),p=act(s,'paymentStart',{quoteId:q.id});act(s,'paymentCancel',{id:p.id});
 assert.equal(q.status,'OPEN');assert.equal(p.status,'CANCELLED');assert.notEqual(act(s,'paymentStart',{quoteId:q.id}).id,p.id);assert.equal(s.orders.length,0);
});
test('migration from v0.4 preserves orders and gates',()=>{
 const s=enterpriseState(t),q=reserve(s);act(s,'payDemo',{quoteId:q.id},a('demo'));s.version='0.4.0';delete s.paymentIntents;delete s.noticeReads;ensureEnterprise(s);
 assert.equal(s.version,'0.8.0');assert.equal(s.orders.length,1);assert.deepEqual(s.paymentIntents,[]);assert.deepEqual(s.noticeReads,[]);assert.ok(Object.values(s.gates).every(x=>!x));
});
test('verification sandbox expires, persists completed practice marker and enforces resend window',()=>{
 const db=new DatabaseSync(':memory:');let now=t;const svc=createVerificationLab(db,{clock:()=>now,codeFactory:()=> '012345'});
 try{
  const x=svc.start(ca);assert.equal(x.status,200);assert.equal(x.testInbox.code,'012345');assert.equal(svc.start(ca).status,429);
  assert.equal(svc.state(cb).verification.status,'NOT_STARTED');assert.equal(svc.state(mgr).status,403);
  assert.equal(svc.confirm(ca,x.verification.challengeId,'123456').attemptsRemaining,4);
  assert.equal(svc.confirm(ca,x.verification.challengeId,'012345').verification.status,'VERIFIED_DEMO');
  assert.equal(svc.start(ca).verification.status,'VERIFIED_DEMO');
  assert.equal(svc.state(ca).testInbox,undefined);
  const y=svc.start(cb);now+=120001;assert.equal(svc.confirm(cb,y.verification.challengeId,'012345').status,400);assert.equal(svc.state(cb).verification.status,'EXPIRED');
  const restarted=createVerificationLab(db,{clock:()=>now});assert.equal(restarted.state(ca).verification.status,'VERIFIED_DEMO');
 }finally{db.close()}
});
test('verification sandbox locks after failed challenge attempts and does not reuse challenge after restart',()=>{
 const db=new DatabaseSync(':memory:');let now=t;const svc=createVerificationLab(db,{clock:()=>now,codeFactory:()=> '123456'});
 try{const x=svc.start(ca);for(let i=0;i<5;i++)assert.equal(svc.confirm(ca,x.verification.challengeId,'000000').status,400);
 assert.equal(svc.state(ca).verification.status,'LOCKED');now+=31000;svc.start(ca);
 const restart=createVerificationLab(db,{clock:()=>now});assert.equal(restart.state(ca).verification.status,'EXPIRED');
 }finally{db.close()}
});
test('reference fixture status is clearly synthetic, mixed source and wrong units are rejected',()=>{
 const x={schema:'orline-xau-quote-v1',environment:'SANDBOX',unit:'USD_PER_TROY_OUNCE',bid:4000,ask:4002,timestampMs:t},f={schema:'orline-fx-quote-v1',environment:'SANDBOX',unit:'EGP_PER_USD',bid:50,ask:50.1,timestampMs:t};
 assert.equal(evaluateReference(x,f,t).status,'SANDBOX_REFERENCE_ONLY');assert.equal(evaluateReference(x,{...f,environment:'CONFIGURED_REFERENCE'},t).status,'INVALID');assert.equal(evaluateReference({...x,unit:'USD_PER_GRAM'},f,t).status,'INVALID');assert.equal(evaluateReference(x,f,t+120001).status,'STALE');
});
