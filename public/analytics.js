// Deterministic, read-only analytics on authorized training projections. Not an AI forecast or real asset certificate.
import {metalValue,fineMg} from './core.js';
export function cairoDay(ts){
 if(!Number.isFinite(ts))return null;
 const p=new Intl.DateTimeFormat('en-GB',{timeZone:'Africa/Cairo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(ts);
 const get=k=>p.find(v=>v.type===k)?.value;return get('year')+'-'+get('month')+'-'+get('day');
}
export function customerStatement(s){
 const events=[],add=(kind,ref,at,amount,weight,description)=>events.push({kind,ref,at:Number.isFinite(at)?at:null,amount,weight,description});
 for(const o of s.orders||[]){
  add('PAYMENT',o.id,o.at,-o.total,0,o.name);
  if(o.status==='DELIVERED_DEMO')add('DELIVERY',o.id,o.deliveredAt,0,o.mg,o.name);
  if(o.status==='REFUNDED_DEMO')add('REFUND',o.id,o.refundedAt,o.total,0,o.name);
 }
 for(const b of s.buybacks||[])if(b.status==='PAID_DEMO')add('BUYBACK_PAYOUT',b.id,b.paidAt,b.final,0,b.name);
 events.sort((a,b)=>(a.at??Infinity)-(b.at??Infinity)||a.ref.localeCompare(b.ref));
 return {events,netCash:events.reduce((n,x)=>n+x.amount,0),deliveredMg:events.reduce((n,x)=>n+x.weight,0),unknownDates:events.filter(x=>x.at===null).length,pending:(s.orders||[]).filter(o=>o.status==='PAID_DEMO').reduce((n,o)=>n+o.total,0)};
}
export function executiveMetrics(s,day=cairoDay(s.now||Date.now())){
 const on=t=>cairoDay(t)===day,orders=s.orders||[],paid=orders.filter(o=>on(o.at)),delivered=orders.filter(o=>o.status==='DELIVERED_DEMO'&&on(o.deliveredAt)),refund=orders.filter(o=>o.status==='REFUNDED_DEMO'&&on(o.refundedAt)),buy=(s.buybacks||[]).filter(b=>b.status==='PAID_DEMO'&&on(b.paidAt));
 const sum=(a,key)=>a.reduce((n,x)=>n+(Number.isFinite(x[key])?x[key]:0),0),units=(s.units||[]).filter(u=>u.status!=='DELIVERED'),byStatus={};
 for(const u of units){const x=byStatus[u.status]??={pieces:0,grossMg:0,fineMg:0,cost:0};x.pieces++;x.grossMg+=u.mg;x.fineMg+=fineMg(u.mg,u.purity);x.cost+=u.cost;}
 const suppliers={};for(const p of s.purchaseOrders||[])if(['APPROVED','RECEIVED','SETTLED'].includes(p.status))suppliers[p.supplierId]=(suppliers[p.supplierId]||0)+p.total;
 const supplierTotal=Object.values(suppliers).reduce((n,v)=>n+v,0),concentration=supplierTotal?Math.max(...Object.values(suppliers))/supplierTotal*100:null;
 const customers=new Map();for(const o of orders.filter(o=>o.status==='DELIVERED_DEMO'))customers.set(o.ownerId,(customers.get(o.ownerId)||0)+1);
 const buyers=customers.size,repeat=[...customers.values()].filter(n=>n>=2).length;
 const paidAttempts=(s.paymentIntents||[]).filter(p=>['PAID','REFUNDED','DECLINED'].includes(p.status)&&on(p.updatedAt)),failed=paidAttempts.filter(p=>p.status==='DECLINED').length;
 const expenses=(s.journal||[]).filter(j=>on(j.at)).flatMap(j=>j.lines).filter(l=>l.account==='expense').reduce((n,l)=>n+l.debit-l.credit,0);
 const gross=sum(delivered,'total')-sum(delivered,'cost'),marketingSpend=sum(s.marketing||[],'spend'),marketingBuyers=sum(s.marketing||[],'buyers');
 const inventoryFine=units.reduce((n,u)=>n+fineMg(u.mg,u.purity),0),metal=units.reduce((n,u)=>n+metalValue(u.mg,u.purity,s.price.bid),0);
 const issues=[],add=(severity,code,message)=>issues.push({severity,code,message});
 if(s.frozen)add('HIGH','FROZEN','حركة الذهب والنقد موقوفة للمراجعة');
 if(!s.integrity?.ok)add('HIGH','RECON','فحص سلامة السجل غير مطابق أو غير متاح');
 if(s.price.paused||((s.now||Date.now())-s.price.at>=(s.price.maxAgeSeconds??86400)*1000))add('HIGH','PRICE','مرجع المحاكاة متوقف أو منتهي الصلاحية');
 if(s.gatewayHold)add('HIGH','GATEWAY_SETTLEMENT','فرق تسوية مؤكد؛ الدفع التجريبي الجديد موقوف');
 if(s.liquidity?.free<0)add('HIGH','CASH','النقد الحر سالب بعد الالتزامات والاحتياطي');
 if(concentration!==null&&concentration>(s.limits?.maxSupplierPct??60))add('MEDIUM','SUPPLIER','تركيز قيمة أوامر الشراء يتجاوز الحد التدريبي');
 if((s.custodyTransfers||[]).some(x=>x.status==='PENDING'))add('MEDIUM','CUSTODY','طلبات نقل تنتظر مراجعة مستقلة');
 if((s.incidents||[]).some(x=>x.status==='OPEN'))add('MEDIUM','INCIDENT','توجد وقائع مفتوحة للمراجعة');
 return {day,paidCount:paid.length,received:sum(paid,'total'),deliveredCount:delivered.length,revenue:sum(delivered,'total'),deliveredMg:sum(delivered,'mg'),gross,expenses,operatingProxy:gross-expenses,refundCount:refund.length,refundCash:sum(refund,'total'),buybackCount:buy.length,buybackCash:sum(buy,'final'),unknownEventDates:orders.filter(o=>(o.status==='REFUNDED_DEMO'&&!Number.isFinite(o.refundedAt))||(o.status==='DELIVERED_DEMO'&&!Number.isFinite(o.deliveredAt))).length+(s.buybacks||[]).filter(b=>b.status==='PAID_DEMO'&&!Number.isFinite(b.paidAt)).length,
  byStatus,inventoryFine,inventoryCost:sum(units,'cost'),metalReference:metal,metalStress:[-.10,.15].map(p=>({change:p,illustrativeDelta:Math.round(metal*p)})),
  buyers,repeat,repeatPct:buyers?repeat/buyers*100:null,marketingSpend,marketingBuyers,cac:marketingBuyers?Math.round(marketingSpend/marketingBuyers):null,
  concentration,supplierTotal,failed,paidAttempts:paidAttempts.length,issues,cash:s.cash,free:s.liquidity?.free??null,advances:s.liquidity?.advances??null,digitalCoverage:null};
}
export function skuEconomics(p){
 const check=(x,min,max,label)=>{if(!Number.isSafeInteger(x)||x<min||x>max)throw Error(label+' غير صالح');return x;};
 const mg=check(p.mg,1,1000000,'وزن'),sale=check(p.sale,1,1e12,'بيع'),cost=check(p.cost,0,1e12,'شراء'),bps=check(p.bps,0,10000,'رسوم دفع');
 const fee=Number((BigInt(sale)*BigInt(bps)+5000n)/10000n),keys=['fixedFee','packing','inspection','delivery','loss','cac','taxReserve'],costs=Object.fromEntries(keys.map(k=>[k,check(p[k]??0,0,1e12,k)]));
 const variable=fee+Object.values(costs).reduce((n,v)=>n+v,0),contribution=sale-cost-variable,fixed=check(p.fixed??0,0,1e11,'ثابت شهري'),pieces=contribution>0?Math.ceil(fixed/contribution):null;
 // Optional purity (ppm, as in core.js): contribution per fine gram next to per gross gram. Absent purity keeps the previous output.
 const purity=p.purity==null?null:check(p.purity,1,1000000,'عيار'),fine=purity===null?null:fineMg(mg,purity),perGrossGram=Math.round(contribution*1000/mg);
 return {mg,purity,fineMg:fine,sale,cost,fee,...costs,variable,contribution,perGram:perGrossGram,perGrossGram,perFineGram:fine>0?Math.round(contribution*1000/fine):null,contributionPct:contribution/sale*100,breakEvenPieces:pieces,breakEvenGrams:pieces===null?null:pieces*mg/1000,breakEvenFineGrams:pieces===null||fine===null?null:pieces*fine/1000};
}
export function scenarioMatrix(cfg,project){
 return [5000000,10000000,15000000,20000000].flatMap(capital=>[['CONSERVATIVE',.75,.75],['BASE',1,1],['UPSIDE',1.25,1]].map(([name,vol,spread])=>{
  const model=project({...cfg,capital,volume:Math.min(1000000,cfg.volume*vol),sell:cfg.cost+(cfg.sell-cfg.cost)*spread});
  const minCash=Math.min(model.openingCash,...model.rows.map(m=>m.cash)),negative=model.rows.find(m=>m.cash<0);
  return {capital,name,openingCash:model.openingCash,year1:model.years[0].profit,profit36:model.years.reduce((n,y)=>n+y.profit,0),closingCash:model.rows.at(-1).cash,minCash,maxGap:model.maxGap,firstGapMonth:model.openingCash<0?0:negative?.m??null,breakEven:model.breakEven};
 }));
}
// Fieldwork schema, all evidence remains unverified until external acceptance.
export const researchWeights={supplier:[['price',20],['availability',15],['quality',15],['buyback',15],['credit',10],['speed',10],['documents',5],['reputation',5],['flexibility',5]],site:[['footfall',20],['security',20],['accessibility',15],['rent',15],['parking',10],['visibility',10],['commerce',5],['expansion',5]]};
export function researchMetrics(type,p){
 const n=(x,min,max,k)=>{if(!Number.isSafeInteger(x)||x<min||x>max)throw Error('قيمة غير صالحة: '+k);return x;};
 if(researchWeights[type]){const metrics={};let score=0;for(const [k,w] of researchWeights[type]){metrics[k]=n(p[k],0,5,k);score+=metrics[k]*w/5;}return {metrics,score};}
 if(type==='competitor'){
  const metrics={mg:n(p.mg,1,1000000,'وزن'),sell:n(p.sell,1,1e12,'بيع'),buyback:n(p.buyback,0,1e12,'إعادة شراء'),fee:n(p.fee,0,1e12,'رسوم'),deliveryDays:n(p.deliveryDays,0,365,'تسليم')};
  return {metrics,score:null};
 }
 if(type==='customer'){
  const segments=['EMPLOYEE','BUSINESS','SAVER','YOUTH','MERCHANT','OTHER'],barriers=['TRUST','PRICE','BUYBACK','DELIVERY','PAYMENT','OTHER'];
  if(!segments.includes(p.segment)||!barriers.includes(p.barrier))throw Error('الفئة أو العائق غير صالح');
  return {metrics:{segment:p.segment,barrier:p.barrier,responses:n(p.responses,1,10000,'عدد الإجابات')},score:null};
 }
 throw Error('نوع دراسة غير صالح');
}
// Hypothetical future obligation/coverage stress only, independent of company stock.
// No digital balances or trades are created.
export function coverageStress(p){
 const check=(x,min,max,label)=>{if(!Number.isSafeInteger(x)||x<min||x>max)throw Error(label+' غير صالح');return x;};
 const obligation=check(p.obligationMg,0,1e10,'التزام'),cover=check(p.coveredMg,0,1e10,'غطاء'),price=check(p.price,1,1e8,'سعر'),cash=check(p.cash,0,1e12,'نقد حر');
 const ratio=obligation?cover/obligation*100:null;
 const higherPrice=Math.round(price*108/100);
 const lowerPrice=Math.round(price*92/100);
 const scenarios=[['1_DAY',10],['3_DAYS',25],['7_DAYS',40],['FULL',100]].map(([period,pct])=>{
  const mg=Math.round(obligation*pct/100);
  const payout=metalValue(mg,1000000,price);
  return {
   period,pct,mg,payout,weightGap:Math.max(0,mg-cover),
   cashSurplus:cash-payout,
   priceUp8Surplus:cash-metalValue(mg,1000000,higherPrice),
   priceDown8Surplus:cash-metalValue(mg,1000000,lowerPrice),
  };
 });
 return {ratio,coverageGap:Math.max(0,obligation-cover),scenarios};
}
