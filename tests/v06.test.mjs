import test from 'node:test';
import assert from 'node:assert/strict';
import {sandboxPay} from './sandbox-pay.mjs';
import {enterpriseState,ensureEnterprise,operate,viewEnterprise,operationalReview,projectFinance} from '../public/enterprise.js';
import {cairoDay,customerStatement,executiveMetrics,skuEconomics,scenarioMatrix,researchMetrics,researchWeights,coverageStress} from '../public/analytics.js';
import {makeReport} from '../public/reports.js';
const T=1700000000000,a=(role,id=role)=>({role,id,name:id});
const ca=a('customer','customer-a'),cb=a('customer','customer-b'),inv=a('inventory'),fin=a('finance'),mgr=a('manager'),buyer=a('buyer');
const op=(s,k,p={},actor=ca,dt=0)=>operate(s,k,p,T+dt,actor);
const goldOrder=s=>{const q=op(s,'quote',{productId:'bar1',qty:1});return sandboxPay(s,q.id,ca,T);};
test('catalog covers 0.25–100 g and quote retains exact source price breakdown',()=>{
 const s=enterpriseState(T),view=viewEnterprise(s,ca,T);assert.equal(view.catalog.length,11);
 assert.ok(['bar05','bar311','bar100'].every(id=>view.catalog.some(p=>p.id===id)));
 assert.equal(view.catalog.find(p=>p.id==='bar100').available,0);
 const q=op(s,'quote',{productId:'bar05',qty:1}),original=q.total,snap=structuredClone(q.priceSnapshot);
 assert.equal(q.breakdown.metal+q.breakdown.premium,q.total);
 const ref=op(s,'policyPropose',{kind:'REFERENCE',ref:750000,note:'تحديث المرجع'},mgr,1000);op(s,'policyReview',{id:ref.id,decision:'APPROVED',note:'اعتماد تدريبي'},fin,1000);assert.equal(s.price.ref,750000);
 assert.deepEqual(q.priceSnapshot,snap);assert.equal(q.total,original);
 const order=sandboxPay(s,q.id,ca,T+2000);assert.equal(order.total,original);
});
test('customer statement derives payments, deliveries, external buyback and refund with actual event timestamps',()=>{
 const s=enterpriseState(T),o=goldOrder(s);op(s,'deliverDemo',{orderId:o.id},inv,1000);
 const q=op(s,'quote',{productId:'bar1',qty:1},ca,2000),o2=sandboxPay(s,q.id,ca,T+2100);
 const f=op(s,'refundRequest',{id:o2.id,reason:'تمرين رد'},mgr,2200);op(s,'refundApprove',{id:f.id},fin,2300);
 const b=op(s,'buybackRequest',{mg:3000,purity:875000},ca,2400);op(s,'inspectDemo',{id:b.id,mg:3000,purity:875000},inv,2500);op(s,'acceptBuyback',{id:b.id},ca,2600);op(s,'settleBuybackDemo',{id:b.id},fin,2700);
 const own=viewEnterprise(s,ca,T+3000),other=viewEnterprise(s,cb,T+3000),r=customerStatement(own);
 assert.equal(r.events.length,5);assert.equal(r.netCash,b.final-o.total);assert.equal(r.deliveredMg,o.mg);assert.equal(r.pending,0);assert.equal(r.unknownDates,0);
 assert.equal(customerStatement(other).events.length,0);assert.equal(makeReport(own,'statement').count,5);
 delete b.paidAt;assert.equal(customerStatement(viewEnterprise(s,ca,T+3000)).unknownDates,1);
});
test('Cairo daily CEO metrics separate payment and delivery and retain current liquidity context',()=>{
 assert.equal(cairoDay(Date.UTC(2026,11,11,22,1)),'2026-12-12');
 const s=enterpriseState(T),o=goldOrder(s);op(s,'deliverDemo',{orderId:o.id},inv,1000);
 op(s,'expense',{amount:10000,reason:'تكلفة تدريبية'},fin,1200);
 const view=viewEnterprise(s,mgr,T+2000),m=executiveMetrics(view);
 assert.equal(m.received,o.total);assert.equal(m.revenue,o.total);assert.equal(m.gross,o.total-o.cost);assert.equal(m.expenses,10000);assert.equal(m.operatingProxy,m.gross-10000);
 assert.equal(m.digitalCoverage,null);assert.equal(m.free,view.liquidity.free);assert.equal(makeReport(view,'executive').count,1);
 assert.equal(executiveMetrics(view,'2000-01-01').revenue,0);
});
test('SKU economics includes percentage fee, variable extras, negative margin and exact break-even',()=>{
 const x=skuEconomics({mg:1000,sale:100000,cost:80000,bps:200,packing:500,inspection:500,delivery:500,loss:100,cac:400,taxReserve:100,fixedFee:100,fixed:100000});
 assert.equal(x.fee,2000);assert.equal(x.variable,4200);assert.equal(x.contribution,15800);assert.equal(x.perGram,15800);assert.equal(x.breakEvenPieces,7);
 assert.equal(skuEconomics({mg:500,sale:100,cost:200,bps:0,fixed:1000}).breakEvenPieces,null);
 assert.throws(()=>skuEconomics({mg:0,sale:100,cost:80,bps:0}));
});
test('capital scenario matrix covers 4 capital levels x 3 scenarios and reports opening funding gap',()=>{
 const cfg={capital:15000000,capex:2000000,openingInventory:900,cost:7280,sell:7400,buyPrice:7240,volume:2000,growth:.03,fixed:350000,variable:45,marketing:100000,buyShare:.25,stockDays:7};
 const matrix=scenarioMatrix(cfg,projectFinance);
 assert.equal(matrix.length,12);assert.deepEqual([...new Set(matrix.map(x=>x.capital))],[5000000,10000000,15000000,20000000]);
 assert.equal(matrix.find(x=>x.capital===5000000&&x.name==='BASE').firstGapMonth,0);
 assert.ok(matrix.every(x=>Number.isFinite(x.profit36)&&x.maxGap>=0));
 const r=matrix.find(x=>x.capital===15000000&&x.name==='BASE'),expected=projectFinance(cfg);assert.equal(r.maxGap,expected.maxGap);
});
test('research score weights match study and records are independently reviewed, not market verified',()=>{
 const s=enterpriseState(T),metrics=Object.fromEntries(researchWeights.supplier.map(([k])=>[k,5]));assert.equal(researchMetrics('supplier',metrics).score,100);
 const site=Object.fromEntries(researchWeights.site.map(([k])=>[k,3]));assert.equal(researchMetrics('site',site).score,60);
 const item=op(s,'researchCreate',{type:'supplier',name:'مورد تدريبي',evidence:'DEMO-01',observedOn:cairoDay(T),metrics},buyer);
 assert.equal(item.status,'PENDING');assert.equal(item.score,100);
 assert.throws(()=>op(s,'researchReview',{id:item.id,decision:'PRACTICE_REVIEWED',note:'تم الفحص التدريبي'},buyer));
 op(s,'researchReview',{id:item.id,decision:'PRACTICE_REVIEWED',note:'تم فحص التمرين'},mgr);
 assert.equal(item.simulation,true);assert.equal(viewEnterprise(s,ca,T).researchRecords.length,0);assert.equal(makeReport(viewEnterprise(s,mgr,T),'research').count,1);
 assert.throws(()=>op(s,'researchCreate',{type:'site',name:'موقع تدريبي',evidence:'DEMO-02',observedOn:'2099-01-01',metrics:site},buyer));
 assert.throws(()=>researchMetrics('competitor',{mg:1000,sell:0,buyback:1,fee:0,deliveryDays:1}));
});
test('transfer puts the only available unit on hold until an independent review and preserves accounting',()=>{
 const s=enterpriseState(T),branch=op(s,'branchCreate',{name:'فرع تدريبي جديد'},mgr);
 const u=s.units.find(x=>x.productId==='bar311'),t=op(s,'moveStock',{id:u.id,branchId:branch.id},inv);
 assert.equal(t.status,'PENDING');assert.equal(u.branchId,'SOHAG');assert.equal(u.status,'TRANSFER_HOLD');
 assert.throws(()=>op(s,'quote',{productId:'bar311',qty:1}),/غير متاحة/);
 assert.throws(()=>op(s,'transferReview',{id:t.id,decision:'APPROVED',note:'استلام تدريبي'},inv));
 op(s,'transferReview',{id:t.id,decision:'APPROVED',note:'استلام تدريبي موثق'},mgr);
 assert.equal(u.branchId,branch.id);assert.equal(u.status,'AVAILABLE');assert.ok(operationalReview(s).ok);
 assert.equal(viewEnterprise(s,ca,T).custodyTransfers.length,0);assert.equal(makeReport(viewEnterprise(s,mgr,T),'custody').count,1);
});
test('rejected transfer restores prior location and availability, and review is frozen during count',()=>{
 const s=enterpriseState(T),branch=op(s,'branchCreate',{name:'فرع تدريبي جديد'},mgr),u=s.units.find(x=>x.productId==='bar311'),t=op(s,'moveStock',{id:u.id,branchId:branch.id},inv);
 const c=op(s,'countOpen',{},inv);assert.throws(()=>op(s,'transferReview',{id:t.id,decision:'REJECTED',note:'رفض تدريبي'},fin),/متوقفة/);
 op(s,'countSubmit',{id:c.id,rows:c.expected,cash:c.expectedCash},inv);op(s,'closeApprove',{id:c.id},fin);
 op(s,'transferReview',{id:t.id,decision:'REJECTED',note:'رفض الحركة التدريبية'},fin);
 assert.equal(u.branchId,'SOHAG');assert.equal(u.status,'AVAILABLE');assert.ok(operationalReview(s).ok);
});
test('v0.5 migration introduces new arrays without creating physical units or enabling digital gates',()=>{
 const s=enterpriseState(T);s.version='0.5.0';delete s.researchRecords;delete s.custodyTransfers;const count=s.units.length;ensureEnterprise(s);
 assert.equal(s.version,'0.8.0');assert.deepEqual(s.researchRecords,[]);assert.deepEqual(s.custodyTransfers,[]);assert.equal(s.units.length,count);assert.ok(Object.values(s.gates).every(v=>!v));
});
test('branch allocation never mixes locations; after approved transfer only destination can quote that unit',()=>{
 const s=enterpriseState(T),br=op(s,'branchCreate',{name:'فرع جديد تدريبي'},mgr),u=s.units.find(x=>x.productId==='bar311'),t=op(s,'moveStock',{id:u.id,branchId:br.id},inv);
 op(s,'transferReview',{id:t.id,decision:'APPROVED',note:'استلام تدريبي مؤكد'},mgr);
 assert.throws(()=>op(s,'quote',{productId:'bar311',qty:1,branchId:'SOHAG'}),/غير متاحة/);
 const q=op(s,'quote',{productId:'bar311',qty:1,branchId:br.id});assert.equal(q.branchId,br.id);
 const o=sandboxPay(s,q.id,ca,T);assert.equal(o.branchName,br.name);assert.ok(o.method.includes(br.name));assert.equal(o.unitIds.length,1);
});

test('hypothetical coverage stress does not treat gold as cash and separates 1/3/7 day cases',()=>{
 const r=coverageStress({obligationMg:1000000,coveredMg:750000,price:730000,cash:70000000});
 assert.equal(r.ratio,75);assert.equal(r.coverageGap,250000);assert.equal(r.scenarios[0].payout,73000000);assert.equal(r.scenarios[0].cashSurplus,-3000000);assert.equal(r.scenarios[3].weightGap,250000);
 assert.equal(coverageStress({obligationMg:0,coveredMg:0,price:730000,cash:0}).ratio,null);assert.throws(()=>coverageStress({obligationMg:-1,coveredMg:0,price:730000,cash:0}));
});
test('hypothetical coverage stress calculates both price shocks for all study periods', () => {
 const result = coverageStress({
  obligationMg: 1000000,
  coveredMg: 850000,
  price: 727700,
  cash: 150000000,
 });

 assert.equal(result.ratio, 85);
 assert.equal(result.coverageGap, 150000);
 assert.deepEqual(result.scenarios.map(s => [
  s.period, s.mg, s.weightGap, s.cashSurplus, s.priceUp8Surplus, s.priceDown8Surplus,
 ]), [
  ['1_DAY', 100000, 0, 77230000, 71408400, 83051600],
  ['3_DAYS', 250000, 0, -31925000, -46479000, -17371000],
  ['7_DAYS', 400000, 0, -141080000, -164366400, -117793600],
  ['FULL', 1000000, 150000, -577700000, -635916000, -519484000],
 ]);
});

test('new launch evidence for fieldwork is reviewable but cannot enable operating gates',()=>{
 const s=enterpriseState(T),r=op(s,'readinessSubmit',{key:'fieldwork',ref:'DEMO-FIELDWORK'},mgr);
 op(s,'readinessReview',{id:r.id,decision:'PRACTICE_REVIEWED',note:'مراجعة تدريبية للمراجع'},fin);
 assert.equal(r.status,'PRACTICE_REVIEWED');assert.ok(Object.values(s.gates).every(x=>x===false));
});

test('SKU economics reports contribution per fine gram next to per gross gram (21K, 18K, gold pound)',()=>{
 const base={mg:1000,sale:100000,cost:80000,bps:200,packing:500,inspection:500,delivery:500,loss:100,cac:400,taxReserve:100,fixedFee:100,fixed:100000};
 const plain=skuEconomics(base);assert.equal(plain.contribution,15800);assert.equal(plain.perGram,15800);assert.equal(plain.perFineGram,null);assert.equal(plain.fineMg,null);
 const k21=skuEconomics({...base,purity:875000});
 assert.equal(k21.fineMg,875);assert.equal(k21.perGrossGram,15800);assert.equal(k21.perGram,15800);assert.equal(k21.perFineGram,18057);
 assert.equal(k21.breakEvenPieces,7);assert.equal(k21.breakEvenGrams,7);assert.equal(k21.breakEvenFineGrams,6.125);
 const k18=skuEconomics({...base,purity:750000});assert.equal(k18.fineMg,750);assert.equal(k18.perFineGram,21067);assert.equal(k18.breakEvenFineGrams,5.25);
 const pound=skuEconomics({...base,mg:8000,purity:875000});assert.equal(pound.fineMg,7000);assert.equal(pound.perGrossGram,1975);assert.equal(pound.perFineGram,2257);assert.equal(pound.breakEvenFineGrams,49);
 // Negative contribution stays negative per fine gram (UI defaults: 1 g at 7,400 vs 7,280, 1.5% fee).
 const ui=skuEconomics({mg:1000,purity:875000,sale:740000,cost:728000,bps:150,packing:1500,inspection:1000,loss:500,cac:2500});
 assert.equal(ui.contribution,-4600);assert.equal(ui.perFineGram,-5257);
 assert.throws(()=>skuEconomics({...base,purity:0}),/عيار/);assert.throws(()=>skuEconomics({...base,purity:1000001}),/عيار/);
});
