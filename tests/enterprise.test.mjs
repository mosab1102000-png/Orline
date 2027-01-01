import test from 'node:test';
import assert from 'node:assert/strict';
import {sandboxPay} from './sandbox-pay.mjs';
import {enterpriseState,operate,viewEnterprise,reconcileEnterprise,trialBalance,projectFinance,verifyPassport} from '../public/enterprise.js';
const T=1700000000000;
const a=(role,id=role)=>({role,id,name:id});
const go=(s,action,p={},actor=a('demo'),offset=0)=>operate(s,action,p,T+offset,actor);
const balanced=s=>{const r=reconcileEnterprise(s);assert.equal(r.balanced,true);for(const [k,v] of Object.entries(r))if(k!=='balanced')assert.equal(v,0,k)};
test('multi-role procurement: request, supplier responses, independent approval, receipt, QC and settlement',()=>{
 const s=enterpriseState(T),buyer=a('buyer'),supplier=a('supplier','supplier-a'),manager=a('manager'),inventory=a('inventory'),finance=a('finance');
 const req=go(s,'createRFQ',{productId:'bar1',qty:3},buyer);
 const q=go(s,'submitSupplierQuote',{rfqId:req.id,unitCost:725000,delivery:101,days:2},supplier);
 go(s,'submitSupplierQuote',{rfqId:req.id,unitCost:726000,delivery:50,days:1},a('supplier','supplier-b'));
 assert.equal(viewEnterprise(s,supplier,T).supplierQuotes.length,1);
 assert.equal(viewEnterprise(s,buyer,T).supplierQuotes.length,2);
 const po=go(s,'createPO',{quoteId:q.id},buyer);
 assert.throws(()=>go(s,'approvePO',{id:po.id},buyer),/الصلاحية/);
 go(s,'approvePO',{id:po.id},manager);
 go(s,'receivePO',{id:po.id,serials:['T-1','T-2','T-3'],branchId:'SOHAG'},inventory);
 assert.equal(po.total,2175101);
 const units=s.units.filter(u=>u.poId===po.id);assert.equal(units.length,3);assert.equal(units.reduce((n,u)=>n+u.cost,0),po.total);assert.ok(units.every(u=>u.status==='QUARANTINE'));
 assert.throws(()=>go(s,'receivePO',{id:po.id,serials:['B-1','B-2','B-3']},inventory));
 go(s,'qcRelease',{id:units[0].id,pass:true,note:'تدريب مطابق'},inventory);assert.equal(units[0].status,'AVAILABLE');
 const cash=s.cash;go(s,'payPO',{id:po.id},finance);go(s,'payPO',{id:po.id},finance);assert.equal(s.cash,cash-po.total);
 balanced(s);assert.equal(trialBalance(s).supplierPayable,0);assert.equal(s.journal.filter(j=>j.ref===po.id).length,2);
});
test('physical sale, owner privacy and accounting, customer advance then revenue recognition',()=>{
 const s=enterpriseState(T),customer=a('customer','customer-a'),other=a('customer','customer-b'),inventory=a('inventory');
 const q=go(s,'quote',{productId:'bar5',qty:2},customer);
 assert.throws(()=>go(s,'paymentStart',{quoteId:q.id},other),/لا يخص/);
 assert.throws(()=>go(s,'payDemo',{quoteId:q.id},customer),/جلسة الدفع/);
 const o=sandboxPay(s,q.id,customer,T);
 assert.equal(trialBalance(s).customerAdvance,-o.total);assert.equal(trialBalance(s).revenue,0);
 assert.throws(()=>go(s,'deliverDemo',{orderId:o.id},customer),/الصلاحية/);
 go(s,'deliverDemo',{orderId:o.id},inventory);go(s,'deliverDemo',{orderId:o.id},inventory);
 const c=viewEnterprise(s,customer,T),b=viewEnterprise(s,other,T);
 assert.equal(c.portfolio.length,2);assert.equal(b.portfolio.length,0);assert.equal(b.orders.length,0);assert.equal(c.units.length,0);assert.equal(c.cash,0);assert.equal(c.orders[0].cost,undefined);assert.equal(c.catalog[0].supplyPremium,undefined);
 assert.equal(trialBalance(s).revenue,-o.total);assert.equal(trialBalance(s).customerAdvance,0);balanced(s);assert.ok(verifyPassport(s,o.unitIds[0]));assert.equal(verifyPassport(s,'unknown'),null);
});
test('merchant request and gift flow use reserved physical stock and preserve owner',()=>{
 const s=enterpriseState(T),m=a('merchant','merchant-a'),customer=a('customer','customer-a'),manager=a('manager');
 const t=go(s,'tradeRequest',{productId:'bar1',qty:2},m);go(s,'tradeOffer',{id:t.id},manager);const o=go(s,'tradeAccept',{id:t.id},m);
 assert.equal(o.ownerId,m.id);assert.equal(o.channel,'B2B_DEMO');assert.equal(viewEnterprise(s,customer,T).tradeRequests.length,0);
 const q=go(s,'giftQuote',{productId:'bar5',qty:1,recipient:'هدية للأسرة',message:'مع تحياتي'},customer);const gift=sandboxPay(s,q.id,customer,T);assert.equal(gift.gift.recipient,'هدية للأسرة');balanced(s);
});
test('refund maker checker, restores stock and cash exactly once',()=>{
 const s=enterpriseState(T),customer=a('customer','customer-a'),manager=a('manager'),finance=a('finance');
 const opening=s.cash,q=go(s,'quote',{productId:'bar5',qty:1},customer),o=sandboxPay(s,q.id,customer,T);
 const f=go(s,'refundRequest',{id:o.id,reason:'إلغاء تدريبي'},manager);
 assert.throws(()=>go(s,'refundApprove',{id:f.id},manager),/الصلاحية/);
 go(s,'refundApprove',{id:f.id},finance);go(s,'refundApprove',{id:f.id},finance);
 assert.equal(s.cash,opening);assert.equal(s.units.find(u=>u.id===q.unitIds[0]).status,'AVAILABLE');balanced(s);
});
test('buyback commitments preserve cash buffer; accepted transaction posts once',()=>{
 const s=enterpriseState(T),c=a('customer','customer-a'),inventory=a('inventory'),finance=a('finance');
 const b=go(s,'buybackRequest',{mg:5000,purity:875000},c);go(s,'inspectDemo',{id:b.id,mg:5000,purity:875000},inventory);go(s,'acceptBuyback',{id:b.id},c);go(s,'settleBuybackDemo',{id:b.id},finance);go(s,'settleBuybackDemo',{id:b.id},finance);
 assert.equal(s.units.find(u=>u.id===b.unitId).branchId,'SOHAG');balanced(s);
 const big=go(s,'buybackRequest',{mg:500000,purity:999900},c);go(s,'inspectDemo',{id:big.id,mg:500000,purity:999900},inventory);
 assert.throws(()=>go(s,'acceptBuyback',{id:big.id},c),/السيولة/);
});
test('item-level count identifies wrong purity, same-weight substitution and independent review',()=>{
 const s=enterpriseState(T),inventory=a('inventory'),finance=a('finance'),manager=a('manager'),c=a('customer','customer-a');
 const count=go(s,'countOpen',{},inventory);
 assert.throws(()=>go(s,'quote',{productId:'bar1',qty:1},c),/متوقفة/);
 const rows=count.expected.map(x=>({...x}));rows[0].purity--;rows[1].id='EXTERNAL-SAMPLE';
 go(s,'countSubmit',{id:count.id,rows,cash:count.expectedCash},inventory);
 assert.throws(()=>go(s,'closeApprove',{id:count.id},inventory));
 go(s,'closeApprove',{id:count.id},finance);assert.equal(count.status,'INVESTIGATE');assert.equal(count.variance.length,3);assert.equal(s.frozen,true);
 assert.throws(()=>go(s,'freezeOps',{frozen:false},manager),/إغلاق/);
 go(s,'incidentResolve',{id:s.incidents[0].id,reason:'تمت مراجعة الفرق التدريبي بدقة'},manager);assert.throws(()=>go(s,'freezeOps',{frozen:false},manager),/جرد جديد/);const recount=go(s,'countOpen',{},inventory);go(s,'countSubmit',{id:recount.id,rows:recount.expected,cash:recount.expectedCash},inventory);go(s,'closeApprove',{id:recount.id},finance);go(s,'freezeOps',{frozen:false},manager);balanced(s);
});
test('matching count supports reopening without discrepancy',()=>{
 const s=enterpriseState(T),inv=a('inventory'),fin=a('finance');
 const c=go(s,'countOpen',{},inv);go(s,'countSubmit',{id:c.id,rows:c.expected,cash:c.expectedCash},inv);go(s,'closeApprove',{id:c.id},fin);assert.equal(c.status,'MATCHED');assert.equal(s.frozen,false);
});
test('dual simulated sources pause new quotes on divergence',()=>{
 const s=enterpriseState(T),manager=a('manager'),c=a('customer','customer-a');
 const q=go(s,'quote',{productId:'bar1',qty:1},c);go(s,'feedPair',{a:730000,b:900000},manager);
 assert.equal(s.price.paused,true);assert.equal(q.status,'CANCELLED');assert.throws(()=>go(s,'quote',{productId:'bar1',qty:1},c),/متوقفة/);
 go(s,'feedPair',{a:730000,b:730200},manager);assert.equal(s.price.paused,false);
 balanced(s);
});
test('identity and support training records isolated by owner',()=>{
 const s=enterpriseState(T),ca=a('customer','customer-a'),cb=a('customer','customer-b'),co=a('compliance'),manager=a('manager');
 const k=go(s,'kycRequest',{},ca);go(s,'kycReview',{id:k.id,decision:'DEMO_APPROVED'},co);assert.equal(viewEnterprise(s,ca,T).kyc[0].status,'DEMO_APPROVED');assert.equal(viewEnterprise(s,cb,T).kyc.length,0);
 const t=go(s,'ticket',{body:'تجربة الدعم'},ca);go(s,'supportReply',{id:t.id,message:'تمت مراجعة التدريب'},manager);assert.equal(viewEnterprise(s,ca,T).supportReplies.length,1);assert.equal(viewEnterprise(s,cb,T).supportReplies.length,0);
 go(s,'familyGoal',{name:'أسرة',target:10000,current:1000},ca);assert.equal(viewEnterprise(s,cb,T).familyGoals.length,0);assert.throws(()=>go(s,'issueDigitalGold',{},ca));
});
test('forecast 36 months, 13 weeks, inventory and balance identity',()=>{
 const r=projectFinance({capital:15000000,capex:2000000,openingInventory:900,cost:7280,sell:7400,buyPrice:7240,volume:2000,growth:.03,fixed:350000,variable:45,marketing:100000,buyShare:.25,stockDays:7});
 assert.equal(r.rows.length,36);assert.equal(r.weeks.length,13);assert.equal(r.years.length,3);assert.ok(r.rows.every(x=>x.stock>=0));assert.ok(r.rows.every(x=>Math.abs(x.accountingVariance)<=.1));assert.ok(r.maxGap>0);
 assert.ok(projectFinance({capital:5000,capex:1000,openingInventory:0,cost:100,sell:120,buyPrice:95,volume:5,growth:0,fixed:0,variable:0,marketing:0,buyShare:0,stockDays:0}).rows[0].profit===100);
});
test('branch POS belongs to customer, cashier cannot deliver, and courier simulation must dispatch',()=>{
 const s=enterpriseState(T),cashier=a('cashier'),customer=a('customer','customer-a'),inventory=a('inventory');
 const q=go(s,'posQuote',{customerId:customer.id,productId:'bar1',qty:1},cashier);
 const o=go(s,'posPay',{id:q.id},cashier);assert.equal(o.channel,'POS_DEMO');assert.equal(o.ownerId,customer.id);assert.equal(viewEnterprise(s,customer,T).orders.length,1);
 assert.equal(viewEnterprise(s,cashier,T).orders[0].cost,undefined);
 go(s,'deliverySelect',{id:o.id,mode:'DELIVERY'},customer);assert.throws(()=>go(s,'deliverDemo',{orderId:o.id},inventory),/الشحن/);
 go(s,'dispatchDelivery',{id:o.id},inventory);go(s,'deliverDemo',{orderId:o.id},inventory);assert.equal(o.deliveryStatus,'DELIVERED');balanced(s);
});
