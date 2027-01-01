import test from 'node:test';
import assert from 'node:assert/strict';
import {sandboxPay} from './sandbox-pay.mjs';
import {enterpriseState,operate,viewEnterprise,cashPosition,operationalReview,projectFinance,reconcileEnterprise,ensureEnterprise} from '../public/enterprise.js';
const T=1700000000000, actor=(role,id=role)=>({role,id,name:id});
const A={c:actor('customer','customer-a'),m:actor('manager'),i:actor('inventory'),f:actor('finance'),p:actor('cashier'),b:actor('buyer'),s:actor('supplier','supplier-a'),t:actor('merchant','merchant-a')};
const op=(s,key,p={},a=A.c,dt=0)=>operate(s,key,p,T+dt,a);
function order(s,role=A.c){const q=op(s,'quote',{productId:'bar1',qty:1},role);return sandboxPay(s,q.id,role,T)}
function rf(s,o){return op(s,'refundRequest',{id:o.id,reason:'اختبار مراجعة الطلب'},A.m)}
test('pending refund blocks delivery, delivery selection and dispatch; independent rejection reopens fulfillment',()=>{
 const s=enterpriseState(T),o=order(s);op(s,'deliverySelect',{id:o.id,mode:'DELIVERY'});const f=rf(s,o);
 assert.equal(o.refundStatus,'PENDING');assert.throws(()=>op(s,'dispatchDelivery',{id:o.id},A.i),/استرداد/);
 assert.throws(()=>op(s,'deliverySelect',{id:o.id,mode:'PICKUP'}),/استرداد/);
 assert.throws(()=>op(s,'deliverDemo',{orderId:o.id},A.i),/استرداد/);
 op(s,'refundReject',{id:f.id,note:'رفض تدريبي بعد التحقق'},A.f);
 assert.equal(o.refundStatus,'REJECTED');assert.equal(f.status,'REJECTED');
 assert.throws(()=>op(s,'refundApprove',{id:f.id},A.f),/لا ينتظر/);
 op(s,'dispatchDelivery',{id:o.id},A.i);op(s,'deliverDemo',{orderId:o.id},A.i);assert.equal(o.status,'DELIVERED_DEMO');assert.ok(operationalReview(s).ok);
});
test('dispatched order cannot be refunded until a documented simulated return',()=>{
 const s=enterpriseState(T),o=order(s);op(s,'deliverySelect',{id:o.id,mode:'DELIVERY'});op(s,'dispatchDelivery',{id:o.id},A.i);
 const id=o.dispatchId;assert.throws(()=>rf(s,o),/أعد الشحنة/);
 op(s,'deliveryReturn',{id:o.id,note:'عاد الطرد إلى الفرع للتدريب'},A.i);
 assert.equal(o.deliveryReturns[0].dispatchId,id);assert.equal(o.deliveryStatus,'READY');
 const f=rf(s,o);op(s,'refundApprove',{id:f.id},A.f);op(s,'refundApprove',{id:f.id},A.f);
 assert.equal(o.status,'REFUNDED_DEMO');assert.equal(o.deliveryStatus,'CANCELLED');assert.ok(operationalReview(s).ok);
});
test('all unfulfilled advances remain committed, including orders without refund request',()=>{
 const s=enterpriseState(T),free=cashPosition(s).free,o=order(s);
 assert.equal(cashPosition(s).advances,o.total);assert.equal(cashPosition(s).free,free);
 const before=s.cash;assert.throws(()=>op(s,'expense',{amount:free+1,reason:'صرف تدريبي'},A.f),/نقد غير كاف/);assert.equal(s.cash,before);
 op(s,'expense',{amount:free,reason:'صرف تدريبي'},A.f);assert.equal(cashPosition(s).free,0);
 const f=rf(s,o);assert.equal(cashPosition(s).free,0);op(s,'refundApprove',{id:f.id},A.f);assert.equal(s.cash,s.limits.minCash);assert.equal(cashPosition(s).free,0);
 assert.equal(viewEnterprise(s,A.c,T).liquidity,null);assert.ok(operationalReview(s).ok);
});
test('repeat POS payment preserves selected delivery and order channel',()=>{
 const s=enterpriseState(T),q=op(s,'posQuote',{customerId:A.c.id,productId:'bar1',qty:1},A.p);
 assert.throws(()=>op(s,'paymentStart',{quoteId:q.id}),/قناة/);
 const o=op(s,'posPay',{id:q.id},A.p);op(s,'deliverySelect',{id:o.id,mode:'DELIVERY'});
 op(s,'dispatchDelivery',{id:o.id},A.i);const d=o.dispatchId,cash=s.cash;
 assert.equal(op(s,'posPay',{id:q.id},A.p).id,o.id);assert.equal(o.deliveryMode,'DELIVERY');assert.equal(o.dispatchId,d);assert.equal(o.deliveryStatus,'DISPATCHED');assert.equal(s.cash,cash);assert.ok(operationalReview(s).ok);
});
test('cashier may cancel own reservation, freeing allocated physical stock',()=>{
 const s=enterpriseState(T),q=op(s,'posQuote',{customerId:A.c.id,productId:'bar5',qty:1},A.p);
 op(s,'posCancel',{id:q.id},A.p);assert.equal(q.status,'CANCELLED');assert.equal(s.units.find(u=>u.id===q.unitIds[0]).status,'AVAILABLE');
});
test('trade quote expiration and cancellation allow reissue; refund cannot be reverted by repeated acceptance',()=>{
 const s=enterpriseState(T),t=op(s,'tradeRequest',{productId:'bar1',qty:1},A.t);op(s,'tradeOffer',{id:t.id},A.m);
 viewEnterprise(s,A.t,T+61000);assert.equal(t.status,'EXPIRED');
 op(s,'tradeOffer',{id:t.id},A.m,62000);op(s,'cancelQuote',{quoteId:t.quoteId},A.t,63000);assert.equal(t.status,'CANCELLED');
 op(s,'tradeOffer',{id:t.id},A.m,64000);const o=op(s,'tradeAccept',{id:t.id},A.t,65000);
 const f=op(s,'refundRequest',{id:o.id,reason:'إلغاء تدريبي'},A.m,66000);op(s,'refundApprove',{id:f.id},A.f,67000);
 assert.equal(t.status,'REFUNDED');assert.equal(op(s,'tradeAccept',{id:t.id},A.t,68000).status,'REFUNDED_DEMO');assert.equal(t.status,'REFUNDED');assert.ok(operationalReview(s).ok);
});
test('buyback expiry is explicit, inspection can be refreshed and customer can cancel before acceptance',()=>{
 const s=enterpriseState(T),b=op(s,'buybackRequest',{mg:5000,purity:875000});
 op(s,'inspectDemo',{id:b.id,mg:5000,purity:875000},A.i);
 viewEnterprise(s,A.c,T+300001);assert.equal(b.status,'EXPIRED_DEMO');
 op(s,'inspectDemo',{id:b.id,mg:5001,purity:875000},A.i,300002);assert.equal(b.status,'OFFERED_DEMO');
 op(s,'buybackCancel',{id:b.id},A.c,300003);assert.equal(b.status,'CANCELLED_DEMO');assert.ok(operationalReview(s).ok);
});
test('count prevents fresh financial commitments and requires actual count cash',()=>{
 const s=enterpriseState(T),b=op(s,'buybackRequest',{mg:1000,purity:875000});op(s,'inspectDemo',{id:b.id,mg:1000,purity:875000},A.i);
 const c=op(s,'countOpen',{},A.i);assert.throws(()=>op(s,'acceptBuyback',{id:b.id}),/متوقفة/);assert.throws(()=>op(s,'countSubmit',{id:c.id,rows:c.expected,cash:NaN},A.i));
 op(s,'countSubmit',{id:c.id,rows:c.expected,cash:c.expectedCash},A.i);op(s,'closeApprove',{id:c.id},A.f);op(s,'acceptBuyback',{id:b.id});assert.ok(operationalReview(s).ok);
});
test('ledger discrepancy persists count incident and freeze rather than rolling back oversight record',()=>{
 const s=enterpriseState(T);s.cash+=123;assert.equal(operationalReview(s).ok,false);
 const c=op(s,'countOpen',{},A.i);op(s,'countSubmit',{id:c.id,rows:c.expected,cash:c.expectedCash},A.i);op(s,'closeApprove',{id:c.id},A.f);
 assert.equal(c.status,'INVESTIGATE');assert.equal(s.frozen,true);assert.ok(c.integrityIssues.some(x=>x.code==='LEDGER_VARIANCE'));
 assert.throws(()=>op(s,'quote',{productId:'bar1',qty:1}),/متوقفة/);
});
test('legacy weight closing discrepancy also requires fresh detailed matching count',()=>{
 const s=enterpriseState(T),demo=actor('demo','demo');const mg=s.units.reduce((n,u)=>n+u.mg,0);
 const c=op(s,'closeDay',{actualMg:mg-1,actualCash:s.cash,maker:'test A',checker:'test B'},demo);
 assert.equal(c.status,'INVESTIGATE_DEMO');assert.equal(s.frozen,true);op(s,'incidentResolve',{id:s.incidents[0].id,reason:'مراجعة فرق المحاكاة'},A.m);
 assert.throws(()=>op(s,'freezeOps',{frozen:false},A.m),/جرد جديد/);
 const reco=op(s,'countOpen',{},A.i);op(s,'countSubmit',{id:reco.id,rows:reco.expected,cash:reco.expectedCash},A.i);op(s,'closeApprove',{id:reco.id},A.f);op(s,'freezeOps',{frozen:false},A.m);assert.equal(s.frozen,false);
});
test('structural review catches orphaned order allocation and prevents new movement',()=>{
 const s=enterpriseState(T),o=order(s);const u=s.units.find(x=>x.id===o.unitIds[0]);u.orderId='MISSING';
 assert.ok(operationalReview(s).issues.some(i=>i.code==='ORPHAN_FULFILLMENT'));assert.throws(()=>op(s,'deliverDemo',{orderId:o.id},A.i),/فروق/);
});
test('three-month weekly budget reconciles to cents at weeks 4, 8 and 13',()=>{
 const r=projectFinance({capital:15000000,capex:2000000,openingInventory:900,cost:7280,sell:7400,buyPrice:7240,volume:2000,growth:.03,fixed:350000.51,variable:45.12,marketing:100000.12,buyShare:.25,stockDays:7});
 for(const [week,m] of [[3,0],[7,1],[12,2]])assert.ok(Math.abs(r.weeks[week].cash-r.rows[m].cash)<.011);
});
test('v0.3 migration preserves paid orders and pending refund without enabling production',()=>{
 const s=enterpriseState(T),o=order(s),f=rf(s,o);
 s.version='0.3.0';delete o.channel;delete o.refundStatus;ensureEnterprise(s);
 assert.equal(s.version,'0.8.0');assert.equal(o.channel,'APP_DEMO');assert.equal(o.refundStatus,'PENDING');assert.equal(s.refunds[0].id,f.id);
 assert.ok(Object.values(s.gates).every(v=>v===false));
});
test('multiple mixed sales and refunds keep ledger and serial allocation reconciled',()=>{
 const s=enterpriseState(T);
 for(let i=0;i<25;i++){const o=order(s);if(i%3===0){const f=rf(s,o);op(s,'refundApprove',{id:f.id},A.f);}else{op(s,'deliverDemo',{orderId:o.id},A.i);}assert.ok(operationalReview(s).ok);assert.equal(reconcileEnterprise(s).cashVariance,0);}
 assert.equal(s.orders.length,25);assert.equal(s.portfolio.length,16);assert.equal(s.units.filter(u=>u.status==='DELIVERED').length,16);
});
test('simulated liquidity separates suppliers, buyback payouts and customer advances',()=>{
 const s=enterpriseState(T),o=order(s),req=op(s,'createRFQ',{productId:'bar1',qty:2},A.b);
 const q=op(s,'submitSupplierQuote',{rfqId:req.id,unitCost:700000,delivery:100,days:1},A.s),po=op(s,'createPO',{quoteId:q.id},A.b);
 op(s,'approvePO',{id:po.id},A.m);const b=op(s,'buybackRequest',{mg:2000,purity:875000});op(s,'inspectDemo',{id:b.id,mg:2000,purity:875000},A.i);op(s,'acceptBuyback',{id:b.id});
 const p=cashPosition(s);assert.equal(p.suppliers,po.total);assert.equal(p.buybacks,b.final);assert.equal(p.advances,o.total);assert.equal(p.free,p.cash-p.reserve-po.total-b.final-o.total);
 op(s,'receivePO',{id:po.id,serials:['TRAIN-A','TRAIN-B']},A.i);op(s,'payPO',{id:po.id},A.f);op(s,'settleBuybackDemo',{id:b.id},A.f);
 assert.equal(cashPosition(s).free,p.free);assert.equal(cashPosition(s).suppliers,0);assert.equal(cashPosition(s).buybacks,0);assert.ok(operationalReview(s).ok);
});
