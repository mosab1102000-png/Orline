import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {enterpriseState,ensureEnterprise,operate,viewEnterprise,gatewayHold,operationalReview} from '../public/enterprise.js';
import {loyaltySummary,expectedSettlement,reconcileGateway} from '../public/controls.js';
import {cairoDay} from '../public/analytics.js';
import {makeReport} from '../public/reports.js';
import {createAuditChain} from '../src/audit-chain.mjs';
const T=1700000000000,a=(role,id=role)=>({role,id,name:id}),ca=a('customer','customer-a'),cb=a('customer','customer-b'),mgr=a('manager'),fin=a('finance'),inv=a('inventory');
const op=(s,k,p={},actor=ca,dt=0)=>operate(s,k,p,T+dt,actor);
const pValues={kind:'PRICING',localPremium:2000,sellMarkup:5000,buybackDiscount:8000,quoteSeconds:30,maxAgeSeconds:120,sku:'bar1',premium:25000,note:'تعديل تدريبي موثق'};
const review=(s,p,dt=0)=>op(s,'policyReview',{id:p.id,decision:'APPROVED',note:'مراجعة مالية مستقلة'},fin,dt);
function mockPay(s,dt=0){const q=op(s,'quote',{productId:'bar1',qty:1},ca,dt);const p=op(s,'paymentStart',{quoteId:q.id},ca,dt+1);op(s,'paymentConfirm',{id:p.id,outcome:'APPROVE'},ca,dt+2);return p;}
test('pricing policy is maker-checker, changes only new offers and does not refresh feed timestamp',()=>{
 const s=enterpriseState(T),old=op(s,'quote',{productId:'bar1',qty:1}),prev=old.total,p=op(s,'policyPropose',pValues,mgr,100);
 assert.equal(s.price.ask,734000);assert.throws(()=>op(s,'policyReview',{id:p.id,decision:'APPROVED',note:'تجربة'},mgr));
 review(s,p,1000);assert.equal(s.price.ask,737000);assert.equal(s.price.bid,724000);assert.equal(s.price.at,T);assert.equal(old.total,prev);assert.equal(old.expiresAt,T+60000);
 const q=op(s,'quote',{productId:'bar1',qty:1},ca,2000);assert.equal(q.expiresAt,T+32000);assert.equal(q.premium,25000);assert.equal(q.priceSnapshot.policyId,p.id);
 assert.throws(()=>op(s,'quote',{productId:'bar1',qty:1},ca,120001),/حدّث/);
 assert.equal(viewEnterprise(s,ca,T+3000).policyProposals.length,0);assert.equal(makeReport(viewEnterprise(s,fin,T+3000),'policies').count,1);
});
test('rejected price proposal does not change active price, and updates preserve approved rules',()=>{
 const s=enterpriseState(T),p=op(s,'policyPropose',pValues,mgr);
 op(s,'policyReview',{id:p.id,decision:'REJECTED',note:'رفض تدريبي'},fin);assert.equal(s.pricePolicy.id,'POL-BASE');
 const q=op(s,'policyPropose',pValues,mgr);review(s,q);const ref=op(s,'policyPropose',{kind:'REFERENCE',ref:760000,note:'تحديث المرجع'},mgr,2000);op(s,'policyReview',{id:ref.id,decision:'APPROVED',note:'اعتماد تدريبي'},fin,2000);
 assert.equal(s.price.ask,767000);assert.equal(s.price.skuPremiums.bar1,25000);assert.equal(s.pricePolicy.id,q.id);
});
test('risk policy can enforce gross acquisition floor and stricter price divergence',()=>{
 const s=enterpriseState(T);op(s,'feedPair',{a:730000,b:735000},mgr);
 const q=op(s,'quote',{productId:'bar1',qty:1});const p=op(s,'policyPropose',{kind:'RISK',minCash:50000000,maxSupplierPct:60,maxDivergenceBps:10,minGrossMarginBps:5000,note:'تحكم تدريبي'},mgr);
 review(s,p);assert.equal(s.price.paused,true);assert.equal(q.status,'CANCELLED');
 assert.throws(()=>op(s,'simulatePrice',{ref:730000,paused:false},mgr,200),/مصدرين/);op(s,'feedPair',{a:730000,b:730000},mgr,200);
 assert.throws(()=>op(s,'quote',{productId:'bar1',qty:1},ca,300),/حدود المراجعة/);
 assert.equal(s.limits.minGrossMarginBps,5000);
});
test('settlement computes one paid and one refund event with no financial projection rewrite',()=>{
 const s=enterpriseState(T),p=mockPay(s),f=op(s,'refundRequest',{id:p.orderId,reason:'تدريب'},mgr,5);op(s,'refundApprove',{id:f.id},fin,6);
 const day=cairoDay(T),expected=expectedSettlement(s,day);assert.equal(expected.rows.length,2);assert.equal(expected.rows.find(x=>x.event==='PAID').amount,p.amount);
 const result=reconcileGateway(s,day,expected.rows.map(x=>({...x,fee:100})));assert.equal(result.matched,true);assert.equal(result.actualGross,0);assert.equal(result.estimatedNet,-200);
 const cash=s.cash,b=op(s,'settlementCreate',{day,note:'كشف اختبار مستقل',rows:expected.rows},fin,10);op(s,'settlementReview',{id:b.id,note:'اعتماد نتيجة المقارنة'},mgr,11);
 assert.equal(b.status,'MATCHED');assert.equal(s.cash,cash);assert.ok(operationalReview(s).ok);
});
test('confirmed settlement discrepancy stops new app payments; clean replacement clears only same day',()=>{
 const s=enterpriseState(T);mockPay(s);const day=cairoDay(T),bad=op(s,'settlementCreate',{day,note:'كشف غير مطابق',rows:[]},fin,4);
 assert.equal(gatewayHold(s),false);op(s,'settlementReview',{id:bad.id,note:'تم رصد الفرق'},mgr,5);assert.equal(gatewayHold(s),true);
 const q=op(s,'quote',{productId:'bar1',qty:1},ca,6);assert.throws(()=>op(s,'paymentStart',{quoteId:q.id},ca,7),/فرق تسوية/);
 const good=op(s,'settlementCreate',{day,note:'كشف مصحح مستقل',rows:expectedSettlement(s,day).rows},fin,8);assert.equal(gatewayHold(s),true);
 op(s,'settlementReview',{id:good.id,note:'مراجعة الكشف البديل'},mgr,9);assert.equal(gatewayHold(s),false);assert.ok(op(s,'paymentStart',{quoteId:q.id},ca,10));
 assert.equal(viewEnterprise(s,cb,T+11).gatewaySettlements.length,0);assert.equal(makeReport(viewEnterprise(s,fin,T+11),'settlements').count,2);
});
test('settlement detects duplicated, missing, amounts and unrecorded event dates',()=>{
 const s=enterpriseState(T),p=mockPay(s),day=cairoDay(T),e=expectedSettlement(s,day).rows[0];
 const r=reconcileGateway(s,day,[{...e,amount:e.amount+100},{...e}]);assert.deepEqual(r.issues.map(x=>x.code),['AMOUNT_MISMATCH','DUPLICATE']);
 assert.ok(reconcileGateway(s,day,[]).issues.some(x=>x.code==='MISSING'));
 const f=op(s,'refundRequest',{id:p.orderId,reason:'تدريب'},mgr,5);op(s,'refundApprove',{id:f.id},fin,6);
 delete s.orders[0].refundedAt;assert.ok(reconcileGateway(s,day,[e]).issues.some(x=>x.code==='UNKNOWN_EVENT_DATE'));
});
test('settlement review recomputes expected events at review time, not stale draft',()=>{
 const s=enterpriseState(T),day=cairoDay(T),b=op(s,'settlementCreate',{day,note:'كشف ابتدائي',rows:[]},fin);
 mockPay(s,5);op(s,'settlementReview',{id:b.id,note:'تحديث المقارنة'},mgr,20);assert.equal(b.status,'INVESTIGATE');assert.ok(gatewayHold(s));
});
test('loyalty learning achievements count delivered orders once and remain scoped',()=>{
 const s=enterpriseState(T),p=mockPay(s);assert.equal(loyaltySummary(viewEnterprise(s,ca,T+5)).points,0);
 op(s,'deliverDemo',{orderId:p.orderId},inv,6);op(s,'deliverDemo',{orderId:p.orderId},inv,7);
 assert.equal(loyaltySummary(viewEnterprise(s,ca,T+8)).points,10);assert.equal(loyaltySummary(viewEnterprise(s,cb,T+8)).points,0);
});
test('server audit chain has segregated streams, stable verification and detects test record inconsistency',()=>{
 const db=new DatabaseSync(':memory:');try{const chain=createAuditChain(db);
 chain.append('LAB-A',{at:T,actor:'a',role:'demo',action:'quote',state:{mode:'DEMO'}});
 chain.append('LAB-A',{at:T+1,actor:'a',role:'demo',action:'payDemo',state:{mode:'DEMO',paid:true}});
 chain.append('LAB-B',{at:T,actor:'b',role:'demo',action:'quote',state:{mode:'DEMO'}});
 assert.equal(chain.verify('LAB-A').count,2);assert.equal(chain.verify('LAB-B').count,1);assert.equal(chain.verify('LAB-A').ok,true);
 // Synthetic integrity fixture, only in-memory database.
 db.prepare('UPDATE audit_chain SET action=? WHERE stream=? AND seq=?').run('TEST_CHANGED','LAB-A',1);
 assert.equal(chain.verify('LAB-A').ok,false);assert.equal(chain.verify('LAB-B').ok,true);
 }finally{db.close()}
});
test('v0.6 migration preserves historical quotes and state; initializes controls only',()=>{
 const s=enterpriseState(T),q=op(s,'quote',{productId:'bar1',qty:1});s.version='0.6.0';delete s.pricePolicy;delete s.policyProposals;delete s.gatewaySettlements;
 ensureEnterprise(s);assert.equal(s.version,'0.8.0');assert.equal(s.quotes[0].id,q.id);assert.deepEqual(s.policyProposals,[]);assert.deepEqual(s.gatewaySettlements,[]);assert.ok(Object.values(s.gates).every(x=>!x));
});
