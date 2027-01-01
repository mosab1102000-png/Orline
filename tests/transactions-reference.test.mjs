import test from 'node:test';
import assert from 'node:assert/strict';
import {enterpriseState,operate,ensureEnterprise} from '../public/enterprise.js';
const T=1700000000000,a=(role,id=role)=>({role,id,name:id});
const mgr=a('manager'),fin=a('finance'),ca=a('customer','customer-a'),demo=a('demo');
const op=(s,k,p,actor,dt=0)=>operate(s,k,p,T+dt,actor);

test('reference price needs an independent reviewer; margin floor blocks quotes below cost',()=>{
 const s=enterpriseState(T);assert.equal(s.price.ref,730000);assert.equal(s.limits.minGrossMarginBps,0);
 assert.throws(()=>op(s,'simulatePrice',{ref:500000,paused:false},mgr),/مراجعًا مستقلًا/);assert.equal(s.price.ref,730000);
 const p=op(s,'policyPropose',{kind:'REFERENCE',ref:740000,note:'تحديث المرجع'},mgr,10);
 assert.throws(()=>op(s,'policyReview',{id:p.id,decision:'APPROVED',note:'اعتماد ذاتي'},mgr,20),/الصلاحية|مستقل/);assert.equal(s.price.ref,730000);
 op(s,'policyReview',{id:p.id,decision:'APPROVED',note:'اعتماد تدريبي'},fin,30);
 assert.equal(s.price.ref,740000);assert.equal(s.price.ask,744000);assert.equal(s.priceHistory.at(-1).proposalId,p.id);
 const low=op(s,'policyPropose',{kind:'REFERENCE',ref:600000,note:'مرجع منخفض'},mgr,40);op(s,'policyReview',{id:low.id,decision:'APPROVED',note:'اعتماد تدريبي'},fin,50);
 const reserved=s.units.filter(u=>u.status==='RESERVED').length;
 assert.throws(()=>op(s,'quote',{productId:'bar1',qty:1},ca,60),/حدود المراجعة/);assert.equal(s.units.filter(u=>u.status==='RESERVED').length,reserved);
 const back=op(s,'policyPropose',{kind:'REFERENCE',ref:730000,note:'عودة المرجع'},mgr,70);op(s,'policyReview',{id:back.id,decision:'APPROVED',note:'اعتماد تدريبي'},fin,80);
 assert.ok(op(s,'quote',{productId:'bar1',qty:1},ca,90).id);
 op(s,'simulatePrice',{ref:s.price.ref,paused:true},mgr,100);assert.equal(s.price.paused,true,'one person can still pause');
});

test('rejected reference proposal changes nothing; simulation keeps direct price; migration lifts a disabled floor to 0',()=>{
 const s=enterpriseState(T),p=op(s,'policyPropose',{kind:'REFERENCE',ref:800000,note:'اقتراح مرفوض'},mgr);
 op(s,'policyReview',{id:p.id,decision:'REJECTED',note:'رفض تدريبي'},fin,10);assert.equal(s.price.ref,730000);
 assert.throws(()=>op(s,'policyPropose',{kind:'REFERENCE',ref:50,note:'قيمة خاطئة'},mgr,20),/السعر المرجعي/);
 op(s,'simulatePrice',{ref:735000,paused:false},demo,30);assert.equal(s.price.ref,735000);
 const old=enterpriseState(T);old.limits.minGrossMarginBps=-1;ensureEnterprise(old);assert.equal(old.limits.minGrossMarginBps,0);
 assert.throws(()=>op(old,'policyPropose',{kind:'RISK',minCash:50000000,maxSupplierPct:60,maxDivergenceBps:100,minGrossMarginBps:-1,note:'تعطيل الحد'},mgr),/هامش/);
});
