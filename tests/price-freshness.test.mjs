import test from 'node:test';
import assert from 'node:assert/strict';
import {enterpriseState,operate} from '../public/enterprise.js';
const T=1700000000000,ca={role:'customer',id:'customer-a',name:'a'};
const reserved=s=>s.units.filter(u=>u.status==='RESERVED').length;

test('payment session is not opened on a reference older than the policy allows',()=>{
 const s=enterpriseState(T);s.price.maxAgeSeconds=60;assert.equal(s.price.at,T);
 const q=operate(s,'quote',{productId:'bar1',qty:1},T+30000,ca);
 const intents=s.paymentIntents.length,cash=s.cash;
 assert.throws(()=>operate(s,'paymentStart',{quoteId:q.id},T+61000,ca),/حدّث سعر/);
 assert.equal(s.paymentIntents.length,intents);assert.equal(s.cash,cash);assert.equal(q.status,'OPEN');
});

test('a session opened on a fresh reference cannot be confirmed once the reference is stale',()=>{
 const s=enterpriseState(T);s.price.maxAgeSeconds=60;
 const q=operate(s,'quote',{productId:'bar1',qty:1},T+30000,ca),before=reserved(s),cash=s.cash,journal=s.journal.length;
 const i=operate(s,'paymentStart',{quoteId:q.id},T+50000,ca);
 assert.throws(()=>operate(s,'paymentConfirm',{id:i.id,outcome:'APPROVE'},T+61000,ca),/حدّث سعر/);
 assert.equal(s.cash,cash);assert.equal(s.journal.length,journal);assert.equal(s.orders.length,0);assert.equal(reserved(s),before);
 // Fresh reference again (manager enters two matching sources) lets the same session complete exactly once.
 operate(s,'feedPair',{a:s.price.ref,b:s.price.ref},T+62000,{role:'manager',id:'manager',name:'m'});
 const paid=operate(s,'paymentConfirm',{id:i.id,outcome:'APPROVE'},T+63000,ca);
 assert.equal(paid.status,'PAID');assert.equal(s.cash,cash+q.total);assert.equal(s.orders.length,1);
});
