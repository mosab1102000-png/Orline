import test from 'node:test';
import assert from 'node:assert/strict';
import {enterpriseState,operate} from '../public/enterprise.js';
const T=1700000000000,a=(role,id=role)=>({role,id,name:id});
const ca=a('customer','customer-a'),cb=a('customer','customer-b'),cashier=a('cashier'),demo=a('demo');
const reserved=s=>s.units.filter(u=>u.status==='RESERVED').length;

test('one account holds at most 3 open self-service quotes; cancel or expiry frees a slot; others unaffected',()=>{
 const s=enterpriseState(T),qs=[1,2,3].map(i=>operate(s,'quote',{productId:'bar1',qty:1},T+i,ca));
 const before=reserved(s);
 assert.throws(()=>operate(s,'quote',{productId:'bar1',qty:1},T+4,ca),/حجوزات مفتوحة/);
 assert.throws(()=>operate(s,'giftQuote',{productId:'bar1',qty:1,recipient:'هدية'},T+4,ca),/حجوزات مفتوحة/);
 assert.equal(reserved(s),before,'refused request reserves nothing');
 assert.ok(operate(s,'quote',{productId:'bar1',qty:1},T+5,cb).id,'another customer is not blocked');
 operate(s,'cancelQuote',{quoteId:qs[0].id},T+6,ca);
 assert.ok(operate(s,'quote',{productId:'bar1',qty:1},T+7,ca).id,'cancel frees a slot');
 const later=Math.max(...s.quotes.map(q=>q.expiresAt))+1;
 assert.ok(operate(s,'quote',{productId:'bar1',qty:1},later,ca).id,'expiry frees slots');
});

test('the same requestId returns the same quote without a second reservation',()=>{
 const s=enterpriseState(T),rid='req-0001-abcd';
 const q1=operate(s,'quote',{productId:'bar5',qty:1,requestId:rid},T,ca),r1=reserved(s),n=s.quotes.length;
 const q2=operate(s,'quote',{productId:'bar5',qty:1,requestId:rid},T+100,ca);
 assert.equal(q2.id,q1.id);assert.equal(q1.requestId,rid);assert.equal(reserved(s),r1);assert.equal(s.quotes.length,n);
 assert.throws(()=>operate(s,'quote',{productId:'bar1',qty:1,requestId:rid},T+200,ca),/مختلف/);
 assert.notEqual(operate(s,'quote',{productId:'bar5',qty:1,requestId:rid},T+300,cb).id,q1.id,'request ids are per account');
 assert.throws(()=>operate(s,'quote',{productId:'bar5',qty:1,requestId:'bad id!'},T,ca),/معرّف الطلب/);
});

test('POS quotes and the single-user simulation are not capped',()=>{
 const s=enterpriseState(T);
 for(let i=0;i<4;i++)operate(s,'posQuote',{customerId:ca.id,productId:'bar1',qty:1},T+i,cashier);
 assert.ok(operate(s,'quote',{productId:'bar1',qty:1},T+10,ca).id,'POS quotes do not count against the customer');
 for(let i=0;i<5;i++)operate(s,'quote',{productId:'bar1',qty:1},T+20+i,demo);
});
