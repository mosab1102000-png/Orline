import test from 'node:test';
import assert from 'node:assert/strict';
import {enterpriseState,operate} from '../public/enterprise.js';
import {reconcileGateway} from '../public/controls.js';
import {cairoDay} from '../public/analytics.js';
import {sandboxPay} from './sandbox-pay.mjs';
const T=1700000000000,a=(role,id=role)=>({role,id,name:id});
const ca=a('customer','customer-a'),merchant=a('merchant','merchant-a'),demo=a('demo');

test('team customer cannot self-declare payDemo; sandbox session pays once and settlement matches it',()=>{
 const s=enterpriseState(T),cash0=s.cash,journal0=s.journal.length;
 const q=operate(s,'quote',{productId:'bar5',qty:1},T,ca);
 assert.throws(()=>operate(s,'payDemo',{quoteId:q.id},T,ca),/جلسة الدفع/);
 assert.equal(s.cash,cash0);assert.equal(s.orders.length,0);assert.equal(q.status,'OPEN');
 assert.equal(s.journal.length,journal0,'no journal entry for a refused self-declared payment');
 const o=sandboxPay(s,q.id,ca,T);
 assert.equal(s.cash,cash0+q.total);assert.equal(s.orders.length,1);assert.ok(s.journal.length>journal0);assert.equal(o.channel,'APP_DEMO');assert.ok(o.paymentIntentId);
 const intent=s.paymentIntents.find(i=>i.id===o.paymentIntentId);
 const rec=reconcileGateway(s,cairoDay(T),[{ref:intent.providerRef,event:'PAID',amount:q.total}]);
 assert.equal(rec.matched,true);assert.equal(rec.expected.length,1);
});

test('merchant accounts are held to the same rule; the single-user simulation keeps direct payDemo',()=>{
 const s=enterpriseState(T);
 const mq=operate(s,'quote',{productId:'bar1',qty:1},T,merchant);
 assert.throws(()=>operate(s,'payDemo',{quoteId:mq.id},T,merchant),/جلسة الدفع/);
 const dq=operate(s,'quote',{productId:'bar1',qty:1},T,demo),paid=operate(s,'payDemo',{quoteId:dq.id},T,demo);
 assert.equal(paid.status,'PAID_DEMO');assert.equal(s.orders.length,1);
});
