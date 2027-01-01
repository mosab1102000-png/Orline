import test from 'node:test';
import assert from 'node:assert/strict';
import {sandboxPay} from './sandbox-pay.mjs';
import {readFile} from 'node:fs/promises';
import {passportQR,normalizePassport,passportSVG} from '../public/qr.js';
import {compareGold,portfolioDetails,makeReport,csvReport,demoReceipt} from '../public/reports.js';
import {enterpriseState,ensureEnterprise,operate,viewEnterprise,verifyPassport} from '../public/enterprise.js';
const actor=(id,role)=>({id,role,name:id});
test('QR v2-L exactly matches independent reference matrices, including max length',async()=>{
 const vectors=JSON.parse(await readFile(new URL('./fixtures/qr_reference.json',import.meta.url),'utf8'));
 for(const [id,matrix] of Object.entries(vectors))assert.deepEqual(passportQR(id).map(r=>r.map(Number).join('')),matrix);
 assert.equal(normalizePassport(' orl-bar1-001 '),'ORL-BAR1-001');assert.throws(()=>passportQR('https://example.org'));assert.throws(()=>passportQR('ORL-'+'A'.repeat(29)));
 assert.match(passportSVG('ORL-BAR1-001'),/viewBox="0 0 33 33"/);
});
test('catalog comparison uses fine gold grams, and buyback gap correctly',()=>{
 const row=compareGold([{mg:8000,purity:875000,sell:5600000,buyback:5400000}])[0];
 assert.equal(row.fineG,7);assert.equal(row.perFineGram,800000);assert.equal(row.gap,200000);assert.ok(Math.abs(row.gapPct-3.571428)<.00001);
});
test('CSV preserves unicode and escapes formulas, delimiters, quotes and negative numbers',()=>{
 const csv=csvReport(['Name','Value'],[['=1+1',-42],['  @test',1],['نص,"مميز"',2],['\tcommand',3]]);
 assert.ok(csv.startsWith('\uFEFF'));assert.match(csv,/"'=1\+1",-42/);assert.match(csv,/"'  @test"/);assert.match(csv,/"نص,""مميز"""/);assert.match(csv,/"'\tcommand"/);
});
test('customer report and receipt cannot expose another account and never contain acquisition cost of inventory',()=>{
 const s=enterpriseState(),a=actor('a','customer'),b=actor('b','customer'),inv=actor('inventory','inventory'),now=Date.now();
 const q=operate(s,'quote',{productId:'bar1',qty:1},now,a),o=sandboxPay(s,q.id,a,now);
 assert.equal(verifyPassport(s,o.unitIds[0]),null);
 operate(s,'deliverDemo',{orderId:o.id},now,inv);
 const own=viewEnterprise(s,a,now),other=viewEnterprise(s,b,now);
 assert.equal(demoReceipt(own,o.id).id,o.id);assert.throws(()=>demoReceipt(other,o.id));
 assert.match(makeReport(own,'orders').csv,new RegExp(o.id));assert.equal(makeReport(other,'orders').count,0);
 assert.throws(()=>makeReport(own,'stock'));assert.throws(()=>makeReport(own,'journal'));
 assert.equal(makeReport(own,'portfolio').count,1);assert.equal(portfolioDetails(own)[0].difference,portfolioDetails(own)[0].value-portfolioDetails(own)[0].cost);
 const passport=verifyPassport(s,o.unitIds[0]);assert.ok(passport);assert.equal(passport.ownerId,undefined);assert.equal(passport.cost,undefined);
});
test('v0.2 migration preserves records, does not enable launch gates',()=>{
 const s=enterpriseState();s.version='0.2.0';delete s.launchEvidence;s.profile.name='سجل موجود';const units=s.units.length;
 ensureEnterprise(s);assert.equal(s.version,'0.8.0');assert.equal(s.units.length,units);assert.equal(s.profile.name,'سجل موجود');assert.deepEqual(s.launchEvidence,[]);assert.ok(Object.values(s.gates).every(x=>x===false));
});
test('launch exercise requires role separation, hides evidence from customers, and cannot activate gates',()=>{
 const s=enterpriseState(),manager=actor('manager','manager'),fin=actor('finance','finance'),customer=actor('customer','customer');
 const r=operate(s,'readinessSubmit',{key:'legal',ref:'DEMO-LEGAL-001'},Date.now(),manager);
 assert.throws(()=>operate(s,'readinessReview',{id:r.id,decision:'PRACTICE_REVIEWED',note:'review'},Date.now(),manager));
 assert.throws(()=>operate(s,'readinessSubmit',{key:'legal',ref:'DEMO-LEGAL-002'},Date.now(),manager));
 assert.throws(()=>operate(s,'readinessReview',{id:r.id,decision:'REAL_APPROVED',note:'review'},Date.now(),fin));
 operate(s,'readinessReview',{id:r.id,decision:'PRACTICE_REVIEWED',note:'training review'},Date.now(),fin);
 assert.equal(s.launchEvidence[0].status,'PRACTICE_REVIEWED');
 assert.equal(viewEnterprise(s,customer).launchEvidence.length,0);assert.equal(viewEnterprise(s,fin).launchEvidence.length,1);assert.ok(Object.values(s.gates).every(x=>x===false));
 assert.throws(()=>operate(s,'enableProduction',{},Date.now(),manager));
});
