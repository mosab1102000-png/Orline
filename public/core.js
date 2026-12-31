// Shared deterministic business rules. All values are SIMULATED. Money: integer piastres;
// weight: integer milligrams; purity: parts per million. No real-money integrations.
export const VERSION='0.8.0';
export const DEMO=true;
export const uid=()=>globalThis.crypto.randomUUID?.() || Array.from(globalThis.crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
const must=(condition,message)=>{if(!condition)throw new Error(message)};
const int=(n,min,max,label)=>{must(Number.isSafeInteger(n)&&n>=min&&n<=max,label+' غير صالح');return n};
const txt=(v,max=100)=>String(v??'').trim().slice(0,max);
const ratio=(a,b,c)=>Number((BigInt(a)*BigInt(b)+BigInt(c)/2n)/BigInt(c));
export const fineMg=(mg,purity)=>ratio(mg,purity,1000000);
export const metalValue=(mg,purity,price)=>Number((BigInt(mg)*BigInt(purity)*BigInt(price)+500000000n)/1000000000n);
export const products=[
 {id:'bar025',name:'سبيكة ربع جرام',mg:250,purity:999900,premium:10500,supplyPremium:4000,stock:12},
 {id:'bar05',name:'سبيكة نصف جرام',mg:500,purity:999900,premium:13500,supplyPremium:6500,stock:6},
 {id:'bar1',name:'سبيكة 1 جرام',mg:1000,purity:999900,premium:18000,supplyPremium:9000,stock:18},
 {id:'bar25',name:'سبيكة 2.5 جرام',mg:2500,purity:999900,premium:27000,supplyPremium:13000,stock:12},
 {id:'bar5',name:'سبيكة 5 جرام',mg:5000,purity:999900,premium:42000,supplyPremium:21000,stock:10},
 {id:'bar10',name:'سبيكة 10 جرام',mg:10000,purity:999900,premium:70000,supplyPremium:35000,stock:8},
 {id:'bar20',name:'سبيكة 20 جرام',mg:20000,purity:999900,premium:125000,supplyPremium:70000,stock:5},
 {id:'coin8',name:'جنيه ذهب · 21K',mg:8000,purity:875000,premium:38000,supplyPremium:18000,stock:10},
 {id:'bar311',name:'سبيكة 31.1 جرام',mg:31100,purity:999900,premium:180000,supplyPremium:100000,stock:1},
 {id:'bar50',name:'سبيكة 50 جرام',mg:50000,purity:999900,premium:270000,supplyPremium:160000,stock:2},
 {id:'bar100',name:'سبيكة 100 جرام',mg:100000,purity:999900,premium:480000,supplyPremium:290000,stock:0}
];
export function defaultPricePolicy(){return {id:'POL-BASE',localPremium:0,sellMarkup:4000,buybackDiscount:6000,quoteSeconds:60,maxAgeSeconds:86400,skuPremiums:{}};}
export function applyPricePolicy(price,policy){
 return {...price,bid:Math.max(1,price.ref+policy.localPremium-policy.buybackDiscount),ask:price.ref+policy.localPremium+policy.sellMarkup,policyId:policy.id,skuPremiums:{...policy.skuPremiums},quoteSeconds:policy.quoteSeconds,maxAgeSeconds:policy.maxAgeSeconds};
}
export function initialState(now=Date.now()){
 const price=730000, units=products.flatMap(p=>Array.from({length:p.stock},(_,i)=>({
 id:'ORL-'+p.id.toUpperCase()+'-'+String(i+1).padStart(3,'0'),productId:p.id,mg:p.mg,purity:p.purity,
 cost:metalValue(p.mg,p.purity,price-5000)+p.supplyPremium,status:'AVAILABLE',branchId:'SOHAG',location:'فرع سوهاج — تجريبي'
 })));
 return {version:VERSION,mode:'DEMO',pricePolicy:defaultPricePolicy(),price:applyPricePolicy({ref:price,at:now,paused:false,source:'محاكاة محلية'},defaultPricePolicy()),units,quotes:[],orders:[],buybacks:[],portfolio:[],alerts:[],goals:[],tickets:[],audit:[],closes:[],cash:150000000,profile:{name:'ضيف ORLINE'},gates:{legal:false,supplier:false,security:false,payments:false,digital:false}};
}
const log=(s,type,details,now)=>s.audit.unshift({id:uid(),type,details,at:now});
export function expire(s,now=Date.now()){
 for(const q of s.quotes)if(q.status==='OPEN'&&now>=q.expiresAt){
 q.status='EXPIRED';for(const u of s.units)if(u.quoteId===q.id&&u.status==='RESERVED'){u.status='AVAILABLE';delete u.quoteId;}
 log(s,'QUOTE_EXPIRED',{quoteId:q.id},now);
 }
 for(const b of s.buybacks)if(b.status==='OFFERED_DEMO'&&now>=b.finalExpires){b.status='EXPIRED_DEMO';log(s,'BUYBACK_OFFER_EXPIRED',{id:b.id},now);}
 return s;
}
export function pricing(p,price){
 const premium=price.skuPremiums?.[p.id]??p.premium;return {sell:metalValue(p.mg,p.purity,price.ask)+premium,buyback:metalValue(p.mg,p.purity,price.bid),premium};
}
export function snapshot(s,now=Date.now()){
 expire(s,now);
 const catalog=products.map(p=>({...p,...pricing(p,s.price),available:s.units.filter(u=>u.productId===p.id&&u.status==='AVAILABLE').length,availabilityByBranch:(s.branches||[{id:'SOHAG'}]).map(b=>({branchId:b.id,quantity:s.units.filter(u=>u.productId===p.id&&u.status==='AVAILABLE'&&(u.branchId||'SOHAG')===b.id).length}))}));
 return {...s,catalog,now};
}
export function dispatch(s,action,p={},now=Date.now()){
 must(s.mode==='DEMO','بيئة المعاملات الحقيقية غير متاحة');expire(s,now);
 const quoted=()=>{must(!s.price.paused,'الأسعار التجريبية متوقفة');must(now-s.price.at<(s.price.maxAgeSeconds??86400)*1000,'حدّث سعر المحاكاة أولاً');};
 switch(action){
 case 'profile':s.profile.name=txt(p.name,40)||'ضيف ORLINE';break;
 case 'quote':{
  quoted();const prod=products.find(x=>x.id===p.productId);must(prod,'منتج غير موجود');const qty=int(p.qty,1,10,'الكمية');
  const branchId=String(p.branchId||'SOHAG'),branch=(s.branches||[{id:'SOHAG',name:'فرع سوهاج — تجريبي'}]).find(b=>b.id===branchId);must(branch,'الفرع غير موجود');
  const available=s.units.filter(u=>u.productId===prod.id&&u.status==='AVAILABLE'&&(u.branchId||'SOHAG')===branchId).slice(0,qty);
  must(available.length===qty,'الكمية غير متاحة');
  const id=uid();const {sell,buyback,premium}=pricing(prod,s.price);
  const floor=s.limits?.minGrossMarginBps??-1,cost=available.reduce((n,u)=>n+u.cost,0);if(floor>=0)must(BigInt(sell*qty)*10000n>=BigInt(cost)*BigInt(10000+floor),'السعر غير متاح وفق حدود المراجعة؛ اطلب عرضًا لاحقًا');
  const q={id,productId:prod.id,name:prod.name,qty,branchId,branchName:branch.name,weightMg:prod.mg*qty,purity:prod.purity,total:sell*qty,buyback:buyback*qty,premium:premium*qty,priceRef:s.price.ref,priceSnapshot:{ref:s.price.ref,bid:s.price.bid,ask:s.price.ask,source:s.price.source,priceAt:s.price.at,feedA:s.price.feedA??null,feedB:s.price.feedB??null,divergenceBps:s.price.divergenceBps??null,policyId:s.price.policyId||null},breakdown:{metal:sell*qty-premium*qty,premium:premium*qty,total:sell*qty},createdAt:now,expiresAt:now+(s.price.quoteSeconds??60)*1000,status:'OPEN',unitIds:available.map(u=>u.id)};
  for(const u of available){u.status='RESERVED';u.quoteId=id;}
  s.quotes.unshift(q);log(s,'QUOTE_RESERVED',{id,weightMg:q.weightMg},now);return q;
 }
 case 'cancelQuote':{
  const q=s.quotes.find(x=>x.id===p.quoteId);must(q&&q.status==='OPEN','العرض غير متاح');q.status='CANCELLED';
  for(const u of s.units)if(u.quoteId===q.id&&u.status==='RESERVED'){u.status='AVAILABLE';delete u.quoteId;}
  log(s,'QUOTE_CANCELLED',{id:q.id},now);return q;
 }
 case 'payDemo':{
  const q=s.quotes.find(x=>x.id===p.quoteId);must(q,'العرض غير موجود');
  const existing=s.orders.find(o=>o.quoteId===q.id);if(existing)return existing;
  quoted();must(q.status==='OPEN'&&now<q.expiresAt,'انتهت صلاحية السعر؛ اطلب عرضًا جديدًا');
  const units=s.units.filter(u=>q.unitIds.includes(u.id));must(units.length===q.qty&&units.every(u=>u.status==='RESERVED'&&u.quoteId===q.id&&(!q.branchId||(u.branchId||'SOHAG')===q.branchId)),'الحجز غير صالح');
  const order={id:'ORD-'+uid().slice(0,8).toUpperCase(),quoteId:q.id,name:q.name,qty:q.qty,mg:q.weightMg,purity:q.purity,total:q.total,unitIds:q.unitIds,branchId:q.branchId??null,branchName:q.branchName??null,cost:units.reduce((n,u)=>n+u.cost,0),at:now,status:'PAID_DEMO',method:q.branchName?'استلام تجريبي من '+q.branchName:'استلام تجريبي من الفرع'};
  q.status='CONSUMED';for(const u of units){u.status='SOLD_PENDING';u.orderId=order.id;delete u.quoteId}
  s.cash+=q.total;s.orders.unshift(order);log(s,'DEMO_PAYMENT',{orderId:order.id,total:q.total},now);return order;
 }
 case 'deliverDemo':{
  const o=s.orders.find(x=>x.id===p.orderId);must(o,'الطلب غير موجود');if(o.status==='DELIVERED_DEMO')return o;
  must(o.status==='PAID_DEMO','الحالة غير صالحة');const units=s.units.filter(x=>o.unitIds.includes(x.id));must(units.length===o.qty&&units.every(u=>u.status==='SOLD_PENDING'&&u.orderId===o.id),'بيانات القطع غير متطابقة');o.status='DELIVERED_DEMO';o.deliveredAt=now;
  for(const u of units){u.status='DELIVERED';const pos={id:uid(),name:o.name,mg:u.mg,purity:u.purity,cost:Math.floor(o.total/o.qty)+(o.unitIds.indexOf(u.id)<o.total%o.qty?1:0),source:'ORLINE_SIM',passport:u.id,at:now};s.portfolio.unshift(pos);}
  log(s,'DEMO_DELIVERY',{orderId:o.id},now);return o;
 }
 case 'addGold':{
  const mg=int(p.mg,1,100000000,'الوزن'), purity=int(p.purity,1,1000000,'العيار'),cost=int(p.cost,0,100000000000,'التكلفة');
  const row={id:uid(),name:txt(p.name)||'ذهب مسجل يدويًا',mg,purity,cost,source:'SELF_REPORTED',at:now};
  s.portfolio.unshift(row);return row;
 }
 case 'removeGold':{const x=s.portfolio.find(x=>x.id===p.id);must(x&&x.source==='SELF_REPORTED','لا يمكن حذف سجل ORLINE');s.portfolio=s.portfolio.filter(x=>x.id!==p.id);break;}
 case 'buybackRequest':{
  quoted(); const mg=int(p.mg,1,1000000,'الوزن'),purity=int(p.purity,1,1000000,'العيار');
  const b={id:'BB-'+uid().slice(0,8).toUpperCase(),name:txt(p.name)||'ذهب خارجي',mg,purity,estimate:metalValue(mg,purity,s.price.bid),status:'REQUESTED',at:now,appointment:txt(p.appointment,50)};
  s.buybacks.unshift(b);log(s,'BUYBACK_REQUEST',{id:b.id},now);return b;
 }
 case 'inspectDemo':{
  quoted();const b=s.buybacks.find(x=>x.id===p.id);must(b&&['REQUESTED','EXPIRED_DEMO'].includes(b.status),'الطلب غير قابل للفحص');
  const inspectedMg=int(p.mg,1,1000000,'وزن الفحص'),inspectedPurity=int(p.purity,1,1000000,'عيار الفحص');b.inspectedMg=inspectedMg;b.inspectedPurity=inspectedPurity;
  b.final=metalValue(b.inspectedMg,b.inspectedPurity,s.price.bid);b.finalExpires=now+300000;b.status='OFFERED_DEMO';log(s,'SIMULATED_INSPECTION',{id:b.id},now);return b;
 }
 case 'buybackCancel':{
  const b=s.buybacks.find(x=>x.id===p.id);must(b&&['REQUESTED','OFFERED_DEMO','EXPIRED_DEMO'].includes(b.status),'لا يمكن إلغاء طلب مقبول أو مسوّى');b.status='CANCELLED_DEMO';log(s,'BUYBACK_CANCELLED',{id:b.id},now);return b;
 }
 case 'acceptBuyback':{
  const b=s.buybacks.find(x=>x.id===p.id);must(b&&b.status==='OFFERED_DEMO'&&now<b.finalExpires,'العرض غير متاح أو انتهت صلاحيته');b.status='ACCEPTED_DEMO';log(s,'BUYBACK_ACCEPTED_DEMO',{id:b.id},now);return b;
 }
 case 'settleBuybackDemo':{
  const b=s.buybacks.find(x=>x.id===p.id);must(b,'طلب غير موجود');if(b.status==='PAID_DEMO')return b;
  must(b.status==='ACCEPTED_DEMO','لم يقبل العميل العرض');must(s.cash>=b.final,'السيولة التجريبية غير كافية');s.cash-=b.final;
  const unit={id:'ORL-USED-'+uid().slice(0,8).toUpperCase(),productId:null,mg:b.inspectedMg,purity:b.inspectedPurity,cost:b.final,status:'QUARANTINE',location:'فحص تجريبي',buybackId:b.id};s.units.push(unit);b.status='PAID_DEMO';b.paidAt=now;b.unitId=unit.id;log(s,'DEMO_BUYBACK_SETTLED',{id:b.id,payout:b.final},now);return b;
 }
 case 'alert':{
  const target=int(p.target,1,100000000,'السعر');const a={id:uid(),target,direction:p.direction==='above'?'above':'below',triggered:false,at:now};s.alerts.unshift(a);break;
 }
 case 'deleteAlert':s.alerts=s.alerts.filter(a=>a.id!==p.id);break;
 case 'goal':{const g={id:uid(),name:txt(p.name)||'هدفي الذهبي',target:int(p.target,1,100000000,'الوزن'),months:int(p.months,1,360,'عدد الشهور'),at:now};s.goals.unshift(g);break;}
 case 'deleteGoal':s.goals=s.goals.filter(g=>g.id!==p.id);break;
 case 'ticket':{const body=txt(p.body,1000);must(body.length>=3,'اكتب وصف المشكلة');const t={id:'TKT-'+uid().slice(0,8).toUpperCase(),body,at:now,status:'OPEN_DEMO'};s.tickets.unshift(t);return t;}
 case 'simulatePrice':{
  const ref=int(p.ref,100,100000000,'السعر');s.price=applyPricePolicy({ref,at:now,paused:Boolean(p.paused),source:'محاكاة محلية'},s.pricePolicy||defaultPricePolicy());
  for(const a of s.alerts)if(!a.triggered&&(a.direction==='above'?s.price.ref>=a.target:s.price.ref<=a.target)){a.triggered=true;a.triggeredAt=now;}
  if(s.price.paused)for(const q of s.quotes.filter(q=>q.status==='OPEN')){q.status='CANCELLED';for(const u of s.units.filter(u=>u.quoteId===q.id)){u.status='AVAILABLE';delete u.quoteId}}
  log(s,'DEMO_PRICE_UPDATED',{ref,paused:s.price.paused},now);break;
 }
 case 'closeDay':{
  const expectedMg=s.units.filter(u=>u.status!=='DELIVERED').reduce((n,u)=>n+u.mg,0),actualMg=int(p.actualMg,0,1000000000,'الوزن الفعلي'),actualCash=int(p.actualCash,0,1000000000000,'النقد الفعلي');
  must(txt(p.maker)&&txt(p.checker)&&txt(p.maker)!==txt(p.checker),'حدد منفذًا ومراجعًا مختلفين');
  const c={id:uid(),at:now,expectedMg,actualMg,expectedCash:s.cash,actualCash,goldVariance:actualMg-expectedMg,cashVariance:actualCash-s.cash,maker:txt(p.maker),checker:txt(p.checker),status:actualMg===expectedMg&&actualCash===s.cash?'MATCHED_DEMO':'INVESTIGATE_DEMO'};
  s.closes.unshift(c);log(s,'DAILY_CLOSE_DEMO',{id:c.id,status:c.status},now);return c;
 }
 default:throw new Error('العملية غير متاحة في النسخة التجريبية');
 }
 return {ok:true};
}
export function portfolioSummary(s){
 return s.portfolio.reduce((acc,p)=>({mg:acc.mg+p.mg,fineMg:acc.fineMg+fineMg(p.mg,p.purity),cost:acc.cost+p.cost,value:acc.value+metalValue(p.mg,p.purity,s.price.bid)}),{mg:0,fineMg:0,cost:0,value:0});
}
