import {acProgressAction} from './academy-engine.js';
import {initialState,snapshot,dispatch,portfolioSummary,metalValue,fineMg,products,uid,VERSION,expire,defaultPricePolicy,applyPricePolicy} from './core.js';
import {researchMetrics,cairoDay} from './analytics.js';
import {launchRequirements} from './reports.js';
import {integerControl,reconcileGateway,quoteIntent} from './controls.js';
import {noticeFeed} from './notices.js';
// All records are training data, not real gold, payments, identity verification or regulatory approval.
const eMust=(v,msg)=>{if(!v)throw new Error(msg)};
const eInt=(v,min,max,label)=>{eMust(Number.isSafeInteger(v)&&v>=min&&v<=max,label+' غير صالح');return v};
const eTxt=(v,max=120)=>String(v??'').trim().slice(0,max);
const eId=prefix=>prefix+'-'+uid().replace(/-/g,'').slice(0,12).toUpperCase();
const eLocal={id:'demo',role:'demo',name:'مستخدم المحاكاة'};
const MAX_OPEN_QUOTES=3;
export const roleNames={demo:'محاكاة حرة',cashier:'كاشير الفرع',customer:'عميل',merchant:'تاجر',supplier:'مورد',buyer:'مشتريات',inventory:'مراقب مخزون',finance:'مالية',manager:'مدير',compliance:'امتثال',auditor:'مراجع'};
const retailActions=['profile','quote','cancelQuote','paymentStart','paymentConfirm','paymentCancel','addGold','removeGold','buybackRequest','acceptBuyback','buybackCancel','alert','deleteAlert','goal','deleteGoal','ticket','giftQuote','familyGoal','learn','invoiceImport','deleteFamilyGoal','kycRequest','deliverySelect'];
const roleActions={
 customer:retailActions,
 merchant:[...retailActions,'tradeRequest','tradeAccept'],
 supplier:['profile','submitSupplierQuote'],
 buyer:['researchCreate','createRFQ','createPO'],
 cashier:['posQuote','posPay','posCancel'],
 inventory:['deliveryReturn','dispatchDelivery','deliverDemo','inspectDemo','receivePO','countOpen','countSubmit','qcRelease','moveStock'],
 finance:['policyReview','settlementCreate','researchReview','transferReview','refundReject','readinessReview','settleBuybackDemo','payPO','refundApprove','closeApprove','expense'],
 manager:['policyPropose','settlementReview','researchCreate','researchReview','transferReview','readinessSubmit','simulatePrice','feedPair','approvePO','tradeOffer','refundRequest','incidentResolve','supportReply','branchCreate','marketingRecord','freezeOps'],
 compliance:['readinessReview','kycReview','complianceCase','complianceResolve'],
 auditor:[]
};
export function permitted(actor,action){return action==='noticeRead'||action==='noticeReadAll'||(Object.hasOwn(roleNames,actor.role)&&['academyRead','academyBookmark','academyQuiz'].includes(action))||actor.role==='demo'||(roleActions[actor.role]||[]).includes(action)}
const financeAccounts=['cash','inventory','receivable','supplierPayable','customerAdvance','revenue','cogs','expense','equity'];
export function ensureEnterprise(s){
 if(s.enterpriseVersion===1){s.version=VERSION;s.academyProgress??=[];s.launchEvidence??=[];s.paymentIntents??=[];s.noticeReads??=[];s.researchRecords??=[];s.custodyTransfers??=[];s.pricePolicy??=defaultPricePolicy();s.policyProposals??=[];s.gatewaySettlements??=[];s.limits.minGrossMarginBps??=0;if(s.limits.minGrossMarginBps<0)s.limits.minGrossMarginBps=0;
  for(const o of s.orders){o.refundStatus??=s.refunds.find(f=>f.orderId===o.id&&['PENDING','REFUNDED'].includes(f.status))?.status||null;o.channel??=s.quotes.find(q=>q.id===o.quoteId)?.channel||'APP_DEMO';}
  return s;}
 s.enterpriseVersion=1;s.version=VERSION;s.academyProgress=[];s.launchEvidence=[];s.paymentIntents=[];s.noticeReads=[];s.researchRecords=[];s.custodyTransfers=[];s.pricePolicy??=defaultPricePolicy();s.policyProposals=[];s.gatewaySettlements=[];
 s.suppliers=[{id:'supplier-a',name:'مورد تدريبي A',verified:false},{id:'supplier-b',name:'مورد تدريبي B',verified:false},{id:'supplier-c',name:'مورد تدريبي C',verified:false}];
 s.branches=[{id:'SOHAG',name:'سوهاج — تدريبي'}];
 s.rfqs=[];s.supplierQuotes=[];s.purchaseOrders=[];s.tradeRequests=[];s.refunds=[];s.counts=[];s.incidents=[];s.journal=[];s.familyGoals=[];s.lessons=[];s.kyc=[];s.cases=[];s.supportReplies=[];s.marketing=[];s.priceHistory=[{at:s.price.at,ref:s.price.ref}];s.goldMovements=[];s.limits={minCash:50000000,maxSupplierPct:60,maxDivergenceBps:100,minGrossMarginBps:0};s.frozen=false;
 const inv=s.units.filter(x=>x.status!=='DELIVERED').reduce((a,u)=>a+u.cost,0);
 const advance=s.orders.filter(o=>o.status==='PAID_DEMO').reduce((a,o)=>a+o.total,0);
 ePost(s,'OPENING_DEMO','OPENING',[
 ['cash',s.cash,0],['inventory',inv,0],['customerAdvance',0,advance],['equity',Math.max(0,advance-s.cash-inv),Math.max(0,s.cash+inv-advance)]
 ],s.price.at,eLocal);
 for(const list of ['orders','portfolio','quotes','buybacks','alerts','goals','tickets'])for(const item of s[list])item.ownerId??='demo';
 for(const u of s.units)u.branchId??='SOHAG';
 return s;
}
function ePost(s,type,ref,lines,at,actor){
 let deb=0,cred=0;
 for(const [account,d,c] of lines){eMust(financeAccounts.includes(account),'حساب غير معروف');eInt(d,0,100000000000000,'مدين');eInt(c,0,100000000000000,'دائن');eMust(!d||!c,'القيد غير صحيح');deb+=d;cred+=c;}
 eMust(deb===cred&&Number.isSafeInteger(deb),'قيد غير متوازن');
 eMust(!s.journal.some(j=>j.type===type&&j.ref===ref),'قيد مكرر');
 s.journal.push({id:eId('JRN'),type,ref,lines:lines.map(([account,debit,credit])=>({account,debit,credit})),at,actor:actor.id});
}
function eLog(s,type,details,at,actor){s.audit.unshift({id:uid(),type,details,at,actor:actor.id,role:actor.role})}
function eMove(s,unit,from,to,ref,at,actor){s.goldMovements.push({id:eId('MOV'),unitId:unit.id,mg:unit.mg,purity:unit.purity,from,to,ref,at,actor:actor.id})}
export function trialBalance(s){
 ensureEnterprise(s);const result=Object.fromEntries(financeAccounts.map(k=>[k,0]));
 for(const j of s.journal)for(const l of j.lines)result[l.account]+=l.debit-l.credit;
 return result;
}
export function reconcileEnterprise(s){
 const b=trialBalance(s),inv=s.units.filter(u=>u.status!=='DELIVERED').reduce((a,u)=>a+u.cost,0);
 const advance=s.orders.filter(o=>o.status==='PAID_DEMO').reduce((a,o)=>a+o.total,0);
 const payable=s.purchaseOrders.filter(p=>p.status==='RECEIVED').reduce((a,p)=>a+p.total,0);
 return {balanced:Object.values(b).reduce((a,v)=>a+v,0)===0,cashVariance:s.cash-b.cash,inventoryVariance:inv-b.inventory,advanceVariance:advance+b.customerAdvance,payableVariance:payable+b.supplierPayable};
}
// Read-only structural controls for a daily close. No claim of physical authenticity.
export function operationalReview(s){
 const issues=[],add=(code,ref)=>{if(issues.length<200)issues.push({code,ref:String(ref||'—')});};
 for(const key of ['units','quotes','orders','refunds','purchaseOrders','journal','buybacks']){
  const ids=new Set();for(const x of s[key]){if(!x.id||ids.has(x.id))add('DUPLICATE_ID',key);ids.add(x.id);}
 }
 const unitMap=new Map(s.units.map(u=>[u.id,u])),quoteMap=new Map(s.quotes.map(q=>[q.id,q])),orderMap=new Map(s.orders.map(o=>[o.id,o]));
 const matches=(ids,qty,test)=>Array.isArray(ids)&&ids.length===qty&&new Set(ids).size===qty&&ids.every(id=>unitMap.has(id)&&test(unitMap.get(id)));
 for(const q of s.quotes.filter(q=>q.status==='OPEN'))if(!matches(q.unitIds,q.qty,u=>u.status==='RESERVED'&&u.quoteId===q.id&&(!q.branchId||u.branchId===q.branchId)))add('QUOTE_UNIT_MISMATCH',q.id);
 for(const o of s.orders){
  if(['PAID_DEMO','DELIVERED_DEMO'].includes(o.status)&&!matches(o.unitIds,o.qty,u=>u.status===(o.status==='PAID_DEMO'?'SOLD_PENDING':'DELIVERED')&&u.orderId===o.id&&(!o.branchId||u.branchId===o.branchId)))add('ORDER_UNIT_MISMATCH',o.id);
  if(!quoteMap.has(o.quoteId))add('ORDER_QUOTE_MISSING',o.id);
 }
 for(const u of s.units){
  if(u.status==='RESERVED'&&!(quoteMap.get(u.quoteId)?.status==='OPEN'&&Array.isArray(quoteMap.get(u.quoteId).unitIds)&&quoteMap.get(u.quoteId).unitIds.includes(u.id)))add('ORPHAN_RESERVATION',u.id);
  if(['SOLD_PENDING','DELIVERED'].includes(u.status)){
   const o=orderMap.get(u.orderId);if(!(o&&Array.isArray(o.unitIds)&&o.unitIds.includes(u.id)&&o.status===(u.status==='SOLD_PENDING'?'PAID_DEMO':'DELIVERED_DEMO')))add('ORPHAN_FULFILLMENT',u.id);
  }
  if(!s.branches.some(b=>b.id===u.branchId))add('UNKNOWN_BRANCH',u.id);
 }
 for(const f of s.refunds.filter(f=>f.status==='PENDING')){
  const o=orderMap.get(f.orderId);if(!o||o.status!=='PAID_DEMO'||o.deliveryStatus==='DISPATCHED')add('REFUND_CONFLICT',f.id);
 }
 for(const pay of s.paymentIntents||[]){
  const q=quoteMap.get(pay.quoteId),o=orderMap.get(pay.orderId);
  if(pay.status==='OPEN'&&(!q||q.status!=='OPEN'||pay.amount!==q.total))add('PAYMENT_QUOTE_MISMATCH',pay.id);
  if(['PAID','REFUNDED'].includes(pay.status)&&(!o||o.paymentIntentId!==pay.id||o.total!==pay.amount||((pay.status==='REFUNDED')!==(o.status==='REFUNDED_DEMO'))))add('PAYMENT_ORDER_MISMATCH',pay.id);
 }
 for(const t of s.custodyTransfers||[])if(t.status==='PENDING'){
  const u=unitMap.get(t.unitId);if(!u||u.status!=='TRANSFER_HOLD'||u.transferId!==t.id||u.branchId!==t.from)add('CUSTODY_MISMATCH',t.id);
 }
 for(const u of s.units)if(u.status==='TRANSFER_HOLD'&&!(s.custodyTransfers||[]).some(t=>t.id===u.transferId&&t.unitId===u.id&&t.status==='PENDING'))add('CUSTODY_ORPHAN_HOLD',u.id);
 const references=new Set();
 for(const j of s.journal){
  const k=j.type+':'+j.ref;if(references.has(k))add('DUPLICATE_JOURNAL',j.id);references.add(k);
  let d=0,c=0;for(const l of j.lines){if(!financeAccounts.includes(l.account)||!Number.isSafeInteger(l.debit)||!Number.isSafeInteger(l.credit)||l.debit<0||l.credit<0||(l.debit&&l.credit))add('INVALID_JOURNAL_LINE',j.id);d+=l.debit;c+=l.credit;}
  if(d!==c||!Number.isSafeInteger(d))add('UNBALANCED_ENTRY',j.id);
 }
 const rec=reconcileEnterprise(s);if(!rec.balanced||Object.entries(rec).some(([k,v])=>k!=='balanced'&&v!==0))add('LEDGER_VARIANCE','RECONCILIATION');
 return {ok:issues.length===0,issues,count:issues.length,capped:issues.length===200};
}
function eCheckOwner(s,actor,list,id){
 const obj=s[list].find(x=>x.id===id);eMust(obj,'السجل غير موجود');
 eMust(actor.role==='demo'||obj.ownerId===actor.id,'السجل لا يخص هذا الحساب');return obj;
}
function eRisk(s,kind,message,at,ref){s.incidents.unshift({id:eId('INC'),kind,message,at,ref,status:'OPEN'});}
function syncTrade(s){
 for(const t of s.tradeRequests){
  const q=s.quotes.find(x=>x.id===t.quoteId),o=s.orders.find(x=>x.quoteId===t.quoteId);
  if(o){t.orderId=o.id;t.status=o.status==='REFUNDED_DEMO'?'REFUNDED':o.status==='DELIVERED_DEMO'?'DELIVERED':'PAID';}
  else if(t.status==='OFFERED'&&q&&['CANCELLED','EXPIRED'].includes(q.status))t.status=q.status;
 }
}
function syncPayments(s,now){
 for(const p of s.paymentIntents){
  const q=s.quotes.find(q=>q.id===p.quoteId),o=p.orderId?s.orders.find(o=>o.id===p.orderId):null;
  let next=p.status;
  if(p.status==='PAID'&&o?.status==='REFUNDED_DEMO')next='REFUNDED';
  if(p.status==='OPEN'&&q&&['CANCELLED','EXPIRED','CONSUMED'].includes(q.status))next=q.status==='EXPIRED'?'EXPIRED':q.status==='CANCELLED'?'CANCELLED':'CLOSED_OTHER';
  if(p.status!==next){p.status=next;p.updatedAt=now;}
 }
}
function expireEnterprise(s,now){
 const before=new Map(s.units.filter(u=>u.status==='RESERVED').map(u=>[u.id,u.quoteId]));
 expire(s,now);syncTrade(s);syncPayments(s,now);
 for(const u of s.units)if(before.has(u.id)&&u.status==='AVAILABLE')eMove(s,u,'RESERVED','AVAILABLE',before.get(u.id),now,eLocal);
}
export function cashPosition(s){
 const buybacks=s.buybacks.filter(b=>b.status==='ACCEPTED_DEMO').reduce((n,b)=>n+b.final,0);
 const suppliers=s.purchaseOrders.filter(p=>['APPROVED','RECEIVED'].includes(p.status)).reduce((n,p)=>n+p.total,0);
 const advances=s.orders.filter(o=>o.status==='PAID_DEMO').reduce((n,o)=>n+o.total,0);
 const reserve=s.limits.minCash,committed=buybacks+suppliers+advances,free=s.cash-committed-reserve;
 return {cash:s.cash,buybacks,suppliers,advances,committed,reserve,free,shortfall:Math.max(0,-free)};
}
function committedCash(s){return cashPosition(s).committed}
function pendingRefund(s,o){return s.refunds.some(f=>f.orderId===o.id&&f.status==='PENDING')}
function requireNoRefund(s,o){eMust(!pendingRefund(s,o),'الطلب موقوف لحين المراجعة المالية للاسترداد');}
export function gatewayHold(s){
 const latest=new Map();for(const b of s.gatewaySettlements||[])if(['MATCHED','INVESTIGATE'].includes(b.status))latest.set(b.day,b);
 return [...latest.values()].some(b=>b.status==='INVESTIGATE');
}
const controlsDuringReview=new Set(['settlementCreate','settlementReview','noticeRead','noticeReadAll','countOpen','countSubmit','closeApprove','incidentResolve','freezeOps','refundReject','closeDay']);
const countLockActions=new Set(['paymentStart','paymentConfirm','posQuote','posPay','deliveryReturn','acceptBuyback','approvePO','refundRequest','dispatchDelivery','quote','payDemo','deliverDemo','settleBuybackDemo','receivePO','qcRelease','moveStock','transferReview','payPO','refundApprove','expense','giftQuote','tradeOffer','tradeAccept']);
export function operate(s,action,p={},now=Date.now(),actor=eLocal){
 ensureEnterprise(s);expireEnterprise(s,now);eMust(s.mode==='DEMO','الإنتاج الحقيقي غير متاح');
 // Direct payDemo is a self-declared payment: only the single-user simulation may use it. Team accounts pay through a sandbox payment session so settlement can match it.
 eMust(action!=='payDemo'||actor.role==='demo','في وضع الفريق أكمل الدفع عبر جلسة الدفع التجريبية');
 eMust(permitted(actor,action),'هذه الصلاحية غير متاحة لهذا الدور');
 if(['academyRead','academyBookmark','academyQuiz'].includes(action))return acProgressAction(s,action,p,now,actor);
 if(countLockActions.has(action)){
  eMust(!s.frozen&&!s.counts.some(c=>['OPEN','SUBMITTED'].includes(c.status)),'حركة الذهب والنقد متوقفة للمراجعة أو الجرد');
  if(action!=='deliveryReturn')eMust(operationalReview(s).ok,'توجد فروق في السجل الإلكتروني؛ راجع الجرد والدفتر');
 }
 if(action==='simulatePrice'&&p.paused!==true&&(s.price.feedDivergenceHold===true||(s.price.paused&&Number.isFinite(s.price.divergenceBps)&&s.price.divergenceBps>s.limits.maxDivergenceBps)))throw Error('يلزم تحديث مصدرين متوافقين قبل استئناف السعر التجريبي');
 // Moving the reference price changes every quote: team accounts need a REFERENCE proposal and an independent reviewer. Pausing stays a one-person safety action.
 if(action==='simulatePrice'&&actor.role!=='demo'&&p.paused!==true)throw Error('تغيير السعر المرجعي يحتاج مقترحًا ومراجعًا مستقلًا');
 if(gatewayHold(s)&&['paymentStart','paymentConfirm','payDemo'].includes(action)){
  const i=s.paymentIntents.find(x=>x.id===p.id),already=s.orders.some(x=>x.quoteId===p.quoteId);
  if(action==='paymentStart'||(action==='paymentConfirm'&&i?.status==='OPEN'&&p.outcome==='APPROVE')||(action==='payDemo'&&!already))throw Error('الدفع التجريبي موقوف بسبب فرق تسوية يحتاج مراجعة');
 }
 const lists={cancelQuote:['quotes','quoteId'],payDemo:['quotes','quoteId'],removeGold:['portfolio','id'],acceptBuyback:['buybacks','id'],buybackCancel:['buybacks','id'],deleteAlert:['alerts','id'],deleteGoal:['goals','id'],deleteFamilyGoal:['familyGoals','id']};
 if(lists[action])eCheckOwner(s,actor,lists[action][0],p[lists[action][1]]);
 if(action==='payDemo'){const q=s.quotes.find(x=>x.id===p.quoteId);eMust(!['POS_DEMO','B2B_DEMO'].includes(q.channel),'أكمل الدفع من قناة الطلب الأصلية');eMust(!s.paymentIntents.some(i=>i.quoteId===q.id&&i.status==='OPEN'),'أكمل جلسة الدفع التجريبية المفتوحة');}
 if(['quote','giftQuote'].includes(action)&&actor.role!=='demo'){
  // Self-service reservations: a retried request returns the same quote, and one account cannot hold most of the stock.
  const requestId=p.requestId==null?null:eTxt(p.requestId,64);
  eMust(requestId===null||/^[A-Za-z0-9-]{8,64}$/.test(requestId),'معرّف الطلب غير صالح');
  if(requestId){const same=s.quotes.find(x=>x.ownerId===actor.id&&x.requestId===requestId);if(same){eMust(same.requestIntent?same.requestIntent===quoteIntent(action,p):same.productId===p.productId&&same.qty===Number(p.qty),'معرّف الطلب مستخدم لطلب مختلف');return same;}}
  const open=s.quotes.filter(x=>x.ownerId===actor.id&&x.status==='OPEN'&&now<x.expiresAt&&!['POS_DEMO','B2B_DEMO'].includes(x.channel)).length;
  eMust(open<(s.limits.maxOpenQuotes??MAX_OPEN_QUOTES),'لديك حجوزات مفتوحة كثيرة؛ أكمل أو ألغِ حجزًا قبل طلب جديد');
 }
 if(action==='acceptBuyback'){const b=s.buybacks.find(x=>x.id===p.id);eMust(s.cash-committedCash(s)-s.limits.minCash>=(b?.final??Infinity),'السيولة الحرة بعد الاحتياطي لا تكفي لاعتماد طلب جديد');}
 const beforeUnits=Object.fromEntries(s.units.map(u=>[u.id,u.status]));
 const beforeOrders=new Set(s.orders.map(o=>o.id));
 const beforePortfolio=new Set(s.portfolio.map(o=>o.id));
 const beforeBuybacks=new Set(s.buybacks.filter(b=>b.status==='PAID_DEMO').map(b=>b.id));
 const beforeDelivered=new Set(s.orders.filter(o=>o.status==='DELIVERED_DEMO').map(o=>o.id));
 const beforeIds=new Set(['quotes','orders','buybacks','portfolio','alerts','goals','tickets'].flatMap(k=>s[k].map(x=>x.id)));
 let r;
 switch(action){
 case 'policyPropose':{
  const kind=p.kind;eMust(['PRICING','RISK','REFERENCE'].includes(kind),'نوع السياسة غير صالح');
  eMust(!s.policyProposals.some(x=>x.kind===kind&&x.status==='PENDING'),'يوجد مقترح قائم لنفس السياسة');
  const note=eTxt(p.note,180);eMust(note.length>=5,'سجل سبب التعديل');
  let values;
  if(kind==='PRICING'){
   const sku=String(p.sku||''),premiums={...s.pricePolicy.skuPremiums};if(sku){eMust(products.some(x=>x.id===sku),'SKU غير موجود');premiums[sku]=eInt(p.premium,0,10000000,'علاوة القطعة');}
   values={localPremium:eInt(p.localPremium,0,1000000,'علاوة السوق للجرام'),sellMarkup:eInt(p.sellMarkup,0,1000000,'هامش البيع'),buybackDiscount:eInt(p.buybackDiscount,0,1000000,'خصم الشراء'),quoteSeconds:eInt(p.quoteSeconds,20,120,'صلاحية الحجز'),maxAgeSeconds:eInt(p.maxAgeSeconds,60,86400,'صلاحية المرجع'),skuPremiums:premiums};
  }else if(kind==='REFERENCE')values={ref:eInt(p.ref,100,100000000,'السعر المرجعي')};
  else values={minCash:eInt(p.minCash,0,1e12,'الاحتياطي'),maxSupplierPct:eInt(p.maxSupplierPct,1,100,'تركيز المورد'),maxDivergenceBps:eInt(p.maxDivergenceBps,1,5000,'فرق المصدرين'),minGrossMarginBps:eInt(p.minGrossMarginBps??0,0,5000,'حد هامش التكلفة')};
  const row={id:eId('POL'),kind,values,note,status:'PENDING',createdBy:actor.id,at:now,simulation:true};s.policyProposals.push(row);r=row;break;
 }
 case 'policyReview':{
  const row=s.policyProposals.find(x=>x.id===p.id&&x.status==='PENDING');eMust(row,'مقترح غير متاح');
  const reviewer=actor.role==='demo'?'demo-reviewer':actor.id,note=eTxt(p.note,180);eMust(row.createdBy!==reviewer&&note.length>=5&&['APPROVED','REJECTED'].includes(p.decision),'قرار مستقل وملاحظة مطلوبان');
  row.status=p.decision;row.reviewedBy=reviewer;row.reviewedAt=now;row.reviewNote=note;
  if(row.status==='APPROVED'){
   if(row.kind==='PRICING'){s.pricePolicy={id:row.id,...structuredClone(row.values)};s.price=applyPricePolicy(s.price,s.pricePolicy);}
   else if(row.kind==='REFERENCE'){
    // Same divergence hold as a direct update: an approved proposal cannot bypass a two-source mismatch.
    eMust(!(s.price.feedDivergenceHold===true||(s.price.paused&&Number.isFinite(s.price.divergenceBps)&&s.price.divergenceBps>s.limits.maxDivergenceBps)),'يلزم تحديث مصدرين متوافقين قبل استئناف السعر التجريبي');
    dispatch(s,'simulatePrice',{ref:row.values.ref,paused:false},now);s.price.source='مرجع معتمد · '+row.id;s.priceHistory.push({at:now,ref:s.price.ref,paused:false,proposalId:row.id});
   }
   else{s.limits={...s.limits,...row.values};if(Number.isFinite(s.price.divergenceBps)&&s.price.divergenceBps>s.limits.maxDivergenceBps){
    s.price.paused=true;s.price.feedDivergenceHold=true;for(const q of s.quotes.filter(x=>x.status==='OPEN'))dispatch(s,'cancelQuote',{quoteId:q.id},now);
   }}
  }
  r=row;break;
 }
 case 'settlementCreate':{
  const day=eTxt(p.day,10),note=eTxt(p.note,180);eMust(day<=cairoDay(now)&&note.length>=5,'تاريخ أو مرجع كشف تدريبي غير صالح');
  eMust(!s.gatewaySettlements.some(x=>x.day===day&&x.status==='PENDING'),'يوجد كشف قيد المراجعة لهذا اليوم');
  const check=reconcileGateway(s,day,p.rows);const row={id:eId('SET'),...check,note,status:'PENDING',createdBy:actor.id,at:now,simulation:true};s.gatewaySettlements.push(row);r=row;break;
 }
 case 'settlementReview':{
  const row=s.gatewaySettlements.find(x=>x.id===p.id&&x.status==='PENDING');eMust(row,'كشف غير متاح');
  const reviewer=actor.role==='demo'?'demo-reviewer':actor.id,note=eTxt(p.note,180);eMust(reviewer!==row.createdBy&&note.length>=5,'مراجع مستقل وملاحظة مطلوبان');
  const check=reconcileGateway(s,row.day,row.rows);Object.assign(row,check,{status:check.matched?'MATCHED':'INVESTIGATE',reviewedAt:now,reviewedBy:reviewer,reviewNote:note});r=row;break;
 }
 case 'researchCreate':{
  const type=eTxt(p.type,20),name=eTxt(p.name,100),evidence=eTxt(p.evidence,180),observedOn=eTxt(p.observedOn,10);
  eMust(name.length>=3&&evidence.length>=5,'اسم ومرجع ملاحظة غير حساس مطلوبان');
  eMust(/^\d{4}-\d{2}-\d{2}$/.test(observedOn)&&Number.isFinite(Date.parse(observedOn))&&new Date(observedOn).toISOString().slice(0,10)===observedOn&&observedOn<=cairoDay(now),'تاريخ الملاحظة غير صالح');
  const {metrics,score}=researchMetrics(type,p.metrics||{});const record={id:eId('RES'),type,name,evidence,observedOn,metrics,score,status:'PENDING',createdBy:actor.id,at:now,simulation:true};s.researchRecords.push(record);r=record;break;
 }
 case 'researchReview':{
  const record=s.researchRecords.find(x=>x.id===p.id&&x.status==='PENDING');eMust(record,'سجل لا ينتظر مراجعة');
  const reviewer=actor.role==='demo'?'demo-reviewer':actor.id;eMust(record.createdBy!==reviewer,'يلزم مراجع مستقل');
  const note=eTxt(p.note,180);eMust(note.length>=5&&['PRACTICE_REVIEWED','NEEDS_REWORK'].includes(p.decision),'قرار وملاحظة تدريبية مطلوبان');
  record.status=p.decision;record.reviewedBy=reviewer;record.reviewedAt=now;record.note=note;r=record;break;
 }
 case 'paymentStart':{
  const q=eCheckOwner(s,actor,'quotes',p.quoteId);eMust(q.status==='OPEN'&&now<q.expiresAt&&!s.price.paused,'انتهى الحجز أو توقف التسعير');
  eMust(!['POS_DEMO','B2B_DEMO'].includes(q.channel),'أكمل من قناة الطلب الأصلية');
  // Same freshness rule as quote and the final payment step: do not open a session on a reference older than the policy allows.
  eMust(now-s.price.at<(s.price.maxAgeSeconds??86400)*1000,'حدّث سعر المحاكاة أولاً');
  const existing=s.paymentIntents.find(i=>i.quoteId===q.id&&i.status==='OPEN');if(existing){r=existing;break;}
  const item={id:eId('PAY'),provider:'ORLINE_SANDBOX',providerRef:eId('SIM'),quoteId:q.id,ownerId:q.ownerId,amount:q.total,currency:'EGP',status:'OPEN',at:now,updatedAt:now,expiresAt:q.expiresAt,simulation:true};
  s.paymentIntents.push(item);r=item;break;
 }
 case 'paymentConfirm':{
  const item=eCheckOwner(s,actor,'paymentIntents',p.id);
  // Sandbox only: a simulated outcome, no browser supplied amount or provider credentials.
  eMust(['APPROVE','DECLINE'].includes(p.outcome),'اختر نتيجة اختبار صحيحة');
  if(item.status!=='OPEN'){r=item;break;}
  const q=eCheckOwner(s,actor,'quotes',item.quoteId);eMust(q.status==='OPEN'&&q.total===item.amount&&now<item.expiresAt,'انتهت صلاحية الحجز');
  if(p.outcome==='DECLINE'){item.status='DECLINED';item.updatedAt=now;r=item;break;}
  const o=dispatch(s,'payDemo',{quoteId:q.id},now);o.channel='APP_DEMO';o.paymentIntentId=item.id;o.paymentProvider='ORLINE_SANDBOX';
  item.status='PAID';item.orderId=o.id;item.updatedAt=now;r=item;break;
 }
 case 'paymentCancel':{
  const item=eCheckOwner(s,actor,'paymentIntents',p.id);if(item.status==='CANCELLED'){r=item;break;}eMust(item.status==='OPEN','جلسة الدفع غير مفتوحة');item.status='CANCELLED';item.updatedAt=now;r=item;break;
 }
 case 'noticeRead':
 case 'noticeReadAll':{
  const available=noticeFeed(viewEnterprise(s,actor,now));const ids=action==='noticeRead'?available.filter(x=>x.id===p.id).map(x=>x.id):available.map(x=>x.id);
  if(action==='noticeRead')eMust(ids.length===1,'إشعار غير متاح');
  for(const id of ids)if(!s.noticeReads.some(x=>x.actorId===actor.id&&x.id===id))s.noticeReads.push({id,actorId:actor.id,at:now});
  r={ok:true};break;
 }
 case 'readinessSubmit':{
  const key=eTxt(p.key,30),ref=eTxt(p.ref,120);eMust(launchRequirements.some(([id])=>id===key),'بوابة غير معروفة');
  eMust(ref.length>=5,'أدخل مرجع تدريب مختصرًا بلا معلومات حساسة');
  eMust(!s.launchEvidence.some(x=>x.key===key&&x.status==='PENDING'),'يوجد طلب مراجعة قائم لهذه البوابة');
  const item={id:eId('RDY'),key,ref,status:'PENDING',createdBy:actor.id,at:now,simulation:true};s.launchEvidence.push(item);r=item;break;
 }
 case 'readinessReview':{
  const item=s.launchEvidence.find(x=>x.id===p.id&&x.status==='PENDING');eMust(item,'مرجع تدريب لا ينتظر مراجعة');
  const reviewer=actor.role==='demo'?'demo-reviewer':actor.id;eMust(reviewer!==item.createdBy,'يلزم مراجع مستقل');
  eMust(['PRACTICE_REVIEWED','NEEDS_REWORK'].includes(p.decision),'قرار غير صالح');
  const note=eTxt(p.note,180);eMust(note.length>=5,'اكتب نتيجة مراجعة تدريبية');
  item.status=p.decision;item.note=note;item.reviewedBy=reviewer;item.reviewedAt=now;r=item;break;
 }
 case 'createRFQ':{
  const product=products.find(a=>a.id===p.productId);eMust(product,'منتج غير موجود');
  const q={id:eId('RFQ'),productId:product.id,qty:eInt(p.qty,1,1000,'الكمية'),createdBy:actor.id,at:now,status:'OPEN'};
  s.rfqs.push(q);r=q;break;
 }
 case 'submitSupplierQuote':{
  const rfq=s.rfqs.find(x=>x.id===p.rfqId&&x.status==='OPEN');eMust(rfq,'طلب عرض غير متاح');
  const supplierId=actor.role==='supplier'?actor.id:p.supplierId;eMust(s.suppliers.some(x=>x.id===supplierId),'مورد غير موجود');
  eMust(!s.supplierQuotes.some(q=>q.rfqId===rfq.id&&q.supplierId===supplierId),'عرض هذا المورد موجود بالفعل');
  const price=eInt(p.unitCost,1,10000000000,'تكلفة القطعة'),delivery=eInt(p.delivery,0,10000000000,'النقل'),days=eInt(p.days,0,365,'المدة');
  const q={id:eId('SQ'),rfqId:rfq.id,supplierId,unitCost:price,delivery,days,total:price*rfq.qty+delivery,at:now,expiresAt:now+86400000,simulation:true};
  s.supplierQuotes.push(q);r=q;break;
 }
 case 'createPO':{
  const q=s.supplierQuotes.find(x=>x.id===p.quoteId);eMust(q&&now<q.expiresAt,'عرض غير صالح أو منتهي');
  const rfq=s.rfqs.find(x=>x.id===q.rfqId);eMust(rfq&&rfq.status==='OPEN','تم إغلاق طلب التوريد');
  eMust(!s.purchaseOrders.some(x=>x.rfqId===rfq.id&&x.status!=='CANCELLED'),'يوجد أمر شراء لهذا الطلب');
  const po={id:eId('PO'),rfqId:rfq.id,quoteId:q.id,supplierId:q.supplierId,productId:rfq.productId,qty:rfq.qty,total:q.total,createdBy:actor.id,at:now,status:'PENDING'};
  s.purchaseOrders.push(po);r=po;break;
 }
 case 'approvePO':{
  const po=s.purchaseOrders.find(x=>x.id===p.id&&x.status==='PENDING');eMust(po,'أمر الشراء غير جاهز');
  const reviewer=actor.role==='demo'?eTxt(p.reviewer)||'demo-reviewer':actor.id;
  eMust(reviewer!==po.createdBy,'يجب اعتماد العملية من شخص مختلف');const quote=s.supplierQuotes.find(x=>x.id===po.quoteId);eMust(quote&&now<quote.expiresAt,'عرض المورد انتهى');
  eMust(s.cash-committedCash(s)-s.limits.minCash>=po.total,'الاحتياطي النقدي لا يسمح بإضافة التزام توريد');po.status='APPROVED';po.approvedBy=reviewer;po.approvedAt=now;s.rfqs.find(q=>q.id===po.rfqId).status='CLOSED';r=po;break;
 }
 case 'receivePO':{
  const po=s.purchaseOrders.find(x=>x.id===p.id&&x.status==='APPROVED');eMust(po,'أمر الشراء غير معتمد أو استلم سابقًا');
  const prod=products.find(x=>x.id===po.productId);const serials=Array.isArray(p.serials)?p.serials.map(x=>eTxt(x,60)):[];eMust(serials.length===po.qty&&serials.every(Boolean)&&new Set(serials).size===serials.length,'يجب إدخال رقم منفصل لكل قطعة');
  eMust(!serials.some(serial=>s.units.some(u=>u.serial===serial&&u.supplierId===po.supplierId)),'رقم قطعة مكرر لدى المورد');
  const branchId=eTxt(p.branchId)||'SOHAG';eMust(s.branches.some(x=>x.id===branchId),'الفرع غير موجود');
  const unitIds=[];
  serials.forEach((serial,i)=>{const u={id:eId('ORL'),productId:prod.id,mg:prod.mg,purity:prod.purity,cost:Math.floor(po.total/po.qty)+(i<po.total%po.qty?1:0),status:'QUARANTINE',location:s.branches.find(x=>x.id===branchId).name,branchId,serial,supplierId:po.supplierId,poId:po.id};s.units.push(u);unitIds.push(u.id);eMove(s,u,'IN_TRANSIT','QUARANTINE',po.id,now,actor)});
  po.status='RECEIVED';po.receivedAt=now;po.receivedBy=actor.id;po.unitIds=unitIds;ePost(s,'PROCUREMENT_RECEIPT',po.id,[['inventory',po.total,0],['supplierPayable',0,po.total]],now,actor);r=po;break;
 }
 case 'payPO':{
  const po=s.purchaseOrders.find(x=>x.id===p.id);eMust(po,'أمر غير موجود');if(po.status==='SETTLED')return po;eMust(po.status==='RECEIVED','الاستلام غير مكتمل');eMust(s.cash>=po.total,'السيولة غير كافية');
  s.cash-=po.total;po.status='SETTLED';po.paidAt=now;ePost(s,'SUPPLIER_PAYMENT',po.id,[['supplierPayable',po.total,0],['cash',0,po.total]],now,actor);r=po;break;
 }
 case 'qcRelease':{
  const u=s.units.find(x=>x.id===p.id&&x.status==='QUARANTINE'&&x.productId);eMust(u,'القطعة غير قابلة للإتاحة؛ الذهب المستعمل يحتاج معالجة مستقلة');
  eMust(p.pass===true&&eTxt(p.note).length>=3,'سجّل نتيجة فحص تدريبية واضحة');u.status='AVAILABLE';u.qcNote=eTxt(p.note,200);r=u;break;
 }
 case 'moveStock':{
  const u=s.units.find(x=>x.id===p.id&&['AVAILABLE','QUARANTINE'].includes(x.status));const branch=s.branches.find(x=>x.id===p.branchId);eMust(u&&branch&&u.branchId!==branch.id,'الحركة غير متاحة');
  const t={id:eId('CST'),unitId:u.id,from:u.branchId,to:branch.id,priorStatus:u.status,createdBy:actor.id,at:now,status:'PENDING',simulation:true};
  u.status='TRANSFER_HOLD';u.transferId=t.id;s.custodyTransfers.push(t);r=t;break;
 }
 case 'transferReview':{
  const t=s.custodyTransfers.find(x=>x.id===p.id&&x.status==='PENDING');eMust(t,'طلب النقل غير متاح');const reviewer=actor.role==='demo'?'demo-reviewer':actor.id;eMust(t.createdBy!==reviewer,'اعتماد مستقل مطلوب');
  const note=eTxt(p.note,180),u=s.units.find(x=>x.id===t.unitId&&x.status==='TRANSFER_HOLD'&&x.transferId===t.id&&x.branchId===t.from),branch=s.branches.find(b=>b.id===t.to);
  eMust(u&&branch&&note.length>=5&&['APPROVED','REJECTED'].includes(p.decision),'سجل حركة أو قرار أو ملاحظة غير صالحة');
  if(p.decision==='APPROVED'){eMove(s,u,t.from,t.to,t.id,now,actor);u.branchId=branch.id;u.location=branch.name;}
  u.status=t.priorStatus;delete u.transferId;t.status=p.decision;t.reviewedBy=reviewer;t.reviewedAt=now;t.note=note;r=t;break;
 }
 case 'branchCreate':{const name=eTxt(p.name);eMust(name.length>=3,'اسم الفرع مطلوب');eMust(!s.branches.some(b=>b.name===name),'الفرع موجود');const b={id:eId('BR'),name};s.branches.push(b);r=b;break;}
 case 'tradeRequest':{
  const prod=products.find(x=>x.id===p.productId);eMust(prod,'منتج غير موجود');
  const branchId=String(p.branchId||'SOHAG');eMust(s.branches.some(b=>b.id===branchId),'فرع غير موجود');
  const t={id:eId('TRD'),branchId,ownerId:actor.id,name:eTxt(p.name)||actor.name,productId:prod.id,qty:eInt(p.qty,1,10,'الكمية'),at:now,status:'REQUESTED'};s.tradeRequests.push(t);r=t;break;
 }
 case 'tradeOffer':{
  const t=s.tradeRequests.find(x=>x.id===p.id&&['REQUESTED','EXPIRED','CANCELLED'].includes(x.status));eMust(t,'طلب تاجر غير متاح');
  const q=dispatch(s,'quote',{productId:t.productId,qty:t.qty,branchId:t.branchId},now);q.ownerId=t.ownerId;q.channel='B2B_DEMO';t.quoteId=q.id;t.total=q.total;t.expiresAt=q.expiresAt;t.status='OFFERED';r=t;break;
 }
 case 'tradeAccept':{
  const t=eCheckOwner(s,actor,'tradeRequests',p.id);eMust(['OFFERED','PAID','DELIVERED','REFUNDED'].includes(t.status),'العرض غير متاح');
  if(t.orderId){r=s.orders.find(o=>o.id===t.orderId);eMust(r,'الطلب غير متاح');break;}
  const o=dispatch(s,'payDemo',{quoteId:t.quoteId},now);o.ownerId=t.ownerId;o.channel='B2B_DEMO';t.status='PAID';t.orderId=o.id;r=o;break;
 }
 case 'posQuote':{
  const owner=actor.role==='demo'?'demo':eTxt(p.customerId,80);eMust(owner,'معرف عميل التدريب مطلوب');
  const q=dispatch(s,'quote',{productId:p.productId,qty:p.qty,branchId:p.branchId},now);q.ownerId=owner;q.channel='POS_DEMO';q.posCashier=actor.id;r=q;break;
 }
 case 'posCancel':{
  const q=s.quotes.find(x=>x.id===p.id);eMust(q&&q.channel==='POS_DEMO'&&(actor.role==='demo'||q.posCashier===actor.id),'العرض لا يخص نقطة البيع');r=dispatch(s,'cancelQuote',{quoteId:q.id},now);break;
 }
 case 'posPay':{
  const q=s.quotes.find(x=>x.id===p.id);eMust(q&&q.channel==='POS_DEMO'&&(actor.role==='demo'||q.posCashier===actor.id),'العرض لا يخص نقطة البيع');
  const existing=s.orders.find(o=>o.quoteId===q.id);if(existing){r=existing;break;}
  const o=dispatch(s,'payDemo',{quoteId:q.id},now);o.ownerId=q.ownerId;o.channel='POS_DEMO';o.deliveryMode='PICKUP';r=o;break;
 }
 case 'deliverySelect':{
  const o=eCheckOwner(s,actor,'orders',p.id);eMust(o.status==='PAID_DEMO'&&o.deliveryStatus!=='DISPATCHED','الطلب غير قابل لتعديل الاستلام');
  requireNoRefund(s,o);eMust(['PICKUP','DELIVERY'].includes(p.mode),'طريقة غير صالحة');o.deliveryMode=p.mode;o.deliveryStatus=p.mode==='DELIVERY'?'READY':'PICKUP';o.method=p.mode==='DELIVERY'?'توصيل تجريبي مجاني':o.branchName?'استلام تجريبي من '+o.branchName:'استلام تجريبي من الفرع';r=o;break;
 }
 case 'dispatchDelivery':{
  const o=s.orders.find(x=>x.id===p.id&&x.status==='PAID_DEMO'&&x.deliveryMode==='DELIVERY'&&x.deliveryStatus==='READY');eMust(o,'التوصيل غير جاهز');
  requireNoRefund(s,o);o.deliveryStatus='DISPATCHED';o.dispatchedAt=now;o.dispatchId=eId('DELV');r=o;break;
 }
 case 'deliveryReturn':{
  const o=s.orders.find(x=>x.id===p.id&&x.status==='PAID_DEMO'&&x.deliveryStatus==='DISPATCHED');eMust(o,'لا يوجد شحن قائم');
  const note=eTxt(p.note,180);eMust(note.length>=5,'سجل سبب إعادة الشحنة إلى الفرع');o.deliveryReturns??=[];o.deliveryReturns.push({dispatchId:o.dispatchId,note,at:now,actor:actor.id});o.deliveryStatus='READY';delete o.dispatchId;r=o;break;
 }
 case 'deliverDemo':{
  const o=s.orders.find(x=>x.id===p.orderId);eMust(o,'الطلب غير موجود');
  if(o.status!=='DELIVERED_DEMO')requireNoRefund(s,o);
  if(o.status!=='DELIVERED_DEMO'&&o.deliveryMode==='DELIVERY')eMust(o.deliveryStatus==='DISPATCHED','يجب محاكاة الشحن أولاً');
  r=dispatch(s,action,p,now);if(o.deliveryMode==='DELIVERY')o.deliveryStatus='DELIVERED';break;
 }
 case 'giftQuote':{
  const recipient=eTxt(p.recipient,60);eMust(recipient,'اسم المستلم مطلوب');
  const q=dispatch(s,'quote',{productId:p.productId,qty:p.qty,branchId:p.branchId},now);q.gift={recipient,message:eTxt(p.message,180)};q.ownerId=actor.id;r=q;break;
 }
 case 'refundRequest':{
  const o=s.orders.find(x=>x.id===p.id&&x.status==='PAID_DEMO');eMust(o,'يقبل طلب الإلغاء قبل التسليم فقط');
  eMust(o.deliveryStatus!=='DISPATCHED','أعد الشحنة للفرع قبل طلب الاسترداد');eMust(!pendingRefund(s,o),'يوجد طلب استرداد قائم');const reason=eTxt(p.reason);eMust(reason.length>=3,'السبب مطلوب');
  const f={id:eId('REF'),orderId:o.id,createdBy:actor.id,reason,total:o.total,at:now,status:'PENDING'};s.refunds.push(f);o.refundStatus='PENDING';r=f;break;
 }
 case 'refundReject':{
  const f=s.refunds.find(x=>x.id===p.id&&x.status==='PENDING');eMust(f,'طلب الاسترداد لا ينتظر قرارًا');const reviewer=actor.role==='demo'?'demo-finance':actor.id;eMust(reviewer!==f.createdBy,'يلزم مراجع مستقل');
  const note=eTxt(p.note,180);eMust(note.length>=5,'سبب رفض الاسترداد مطلوب');f.status='REJECTED';f.reviewedBy=reviewer;f.reviewedAt=now;f.note=note;const o=s.orders.find(x=>x.id===f.orderId);if(o)o.refundStatus='REJECTED';r=f;break;
 }
 case 'refundApprove':{
  const f=s.refunds.find(x=>x.id===p.id);eMust(f,'طلب غير موجود');if(f.status==='REFUNDED')return f;eMust(f.status==='PENDING','طلب الاسترداد لا ينتظر اعتمادًا');
  const reviewer=actor.role==='demo'?eTxt(p.reviewer)||'demo-finance':actor.id;eMust(reviewer!==f.createdBy,'لا يعتمد المنشئ الاسترداد');
  const o=s.orders.find(x=>x.id===f.orderId);eMust(o&&o.status==='PAID_DEMO'&&o.deliveryStatus!=='DISPATCHED'&&s.cash>=o.total,'الاسترداد غير ممكن');const units=s.units.filter(u=>o.unitIds.includes(u.id));eMust(units.length===o.qty&&units.every(u=>u.status==='SOLD_PENDING'&&u.orderId===o.id),'حالة المخزون غير مناسبة');
  for(const u of s.units.filter(u=>o.unitIds.includes(u.id))){u.status='AVAILABLE';delete u.orderId}
  o.status='REFUNDED_DEMO';o.refundedAt=now;o.refundStatus='REFUNDED';o.deliveryStatus='CANCELLED';const tr=s.tradeRequests.find(t=>t.orderId===o.id);if(tr)tr.status='REFUNDED';s.cash-=o.total;f.status='REFUNDED';f.approvedBy=reviewer;f.approvedAt=now;ePost(s,'REFUND',o.id,[['customerAdvance',o.total,0],['cash',0,o.total]],now,actor);r=f;break;
 }
 case 'countOpen':{
  eMust(!s.counts.some(c=>['OPEN','SUBMITTED'].includes(c.status)),'يوجد جرد مفتوح');
  const count={id:eId('CNT'),status:'OPEN',createdBy:actor.id,at:now,expected:s.units.filter(u=>u.status!=='DELIVERED').map(u=>({id:u.id,mg:u.mg,purity:u.purity,branchId:u.branchId})),expectedCash:s.cash};
  s.counts.push(count);r=count;break;
 }
 case 'countSubmit':{
  const c=s.counts.find(x=>x.id===p.id&&x.status==='OPEN');eMust(c&&(actor.role==='demo'||actor.id===c.createdBy),'الجرد غير متاح');
  const rows=Array.isArray(p.rows)?p.rows:[];eMust(rows.length<=10000,'عدد القطع غير صالح');const seen=new Set();
  const actual=rows.map(v=>{const id=eTxt(v.id,80);eMust(id&&!seen.has(id),'رقم قطعة مكرر');seen.add(id);return {id,mg:eInt(v.mg,1,100000000,'الوزن'),purity:eInt(v.purity,1,1000000,'النقاء'),branchId:eTxt(v.branchId,80)}});
  const expected=new Map(c.expected.map(x=>[x.id,x])),actualBy=new Map(actual.map(x=>[x.id,x]));
  c.variance=c.expected.filter(x=>!actualBy.has(x.id)||['mg','purity','branchId'].some(k=>actualBy.get(x.id)[k]!==x[k])).map(x=>({id:x.id,expected:x,actual:actualBy.get(x.id)||null}));
  c.variance.push(...actual.filter(x=>!expected.has(x.id)).map(x=>({id:x.id,expected:null,actual:x})));
  c.actualCash=eInt(p.cash,0,1000000000000,'النقد');c.cashVariance=c.actualCash-c.expectedCash;c.actual=actual;c.status='SUBMITTED';c.submittedAt=now;r=c;break;
 }
 case 'closeApprove':{
  const c=s.counts.find(x=>x.id===p.id&&x.status==='SUBMITTED');eMust(c,'الجرد لا ينتظر اعتمادًا');
  const reviewer=actor.role==='demo'?eTxt(p.reviewer)||'demo-finance':actor.id;eMust(c.createdBy!==reviewer,'يجب مراجع مختلف عن منفذ الجرد');
  const rcn=reconcileEnterprise(s);const review=operationalReview(s);c.integrityIssues=review.issues;const clean=!c.variance.length&&!c.cashVariance&&review.ok&&rcn.balanced&&Object.entries(rcn).filter(([k])=>k!=='balanced').every(([,v])=>v===0);
  c.status=clean?'MATCHED':'INVESTIGATE';c.reviewedBy=reviewer;c.reviewedAt=now;
  if(!clean){s.frozen=true;eRisk(s,'RECONCILIATION','فرق جرد أو قيد. حركة الذهب والنقد متوقفة.',now,c.id);s.incidents[0].requireCountFrom=s.counts.length;}r=c;break;
 }
 case 'freezeOps':{
  eMust(p.frozen===true||p.frozen===false,'الحالة غير صالحة');
  if(!p.frozen){
   eMust(!s.incidents.some(x=>x.status==='OPEN'&&x.kind==='RECONCILIATION'),'يجب إغلاق واقعة الجرد أولاً');
   const lastMismatch=s.counts.findLastIndex(c=>c.status==='INVESTIGATE');
   eMust(lastMismatch<0||s.counts.slice(lastMismatch+1).some(c=>c.status==='MATCHED'),'يلزم جرد جديد مطابق واعتماد مستقل قبل الاستئناف');
   eMust(!s.counts.some(c=>['OPEN','SUBMITTED'].includes(c.status)),'أكمل الجرد المفتوح أولاً');
   eMust(!s.incidents.some(i=>i.kind==='RECONCILIATION'&&Number.isSafeInteger(i.requireCountFrom)&&!s.counts.slice(i.requireCountFrom).some(c=>c.status==='MATCHED')),'يلزم جرد جديد مطابق بعد آخر واقعة');
   eMust(operationalReview(s).ok,'لا يمكن الاستئناف قبل معالجة فروق السجل الإلكتروني');
  }
  s.frozen=p.frozen;break;
 }
 case 'incidentResolve':{const i=s.incidents.find(x=>x.id===p.id&&x.status==='OPEN');eMust(i&&eTxt(p.reason,400).length>=10,'مطلوب توثيق نتيجة التحقيق');i.status='RESOLVED';i.resolution=eTxt(p.reason,400);i.resolvedBy=actor.id;r=i;break;}
 case 'expense':{const amt=eInt(p.amount,1,100000000000,'المبلغ');eMust(s.cash-committedCash(s)-s.limits.minCash>=amt&&eTxt(p.reason).length>=3,'نقد غير كافٍ أو سبب غير موثق');s.cash-=amt;const id=eId('EXP');ePost(s,'EXPENSE',id,[['expense',amt,0],['cash',0,amt]],now,actor);r={id,amount:amt};break;}
 case 'familyGoal':{const g={id:eId('FAM'),ownerId:actor.id,name:eTxt(p.name,50)||'هدف عائلي',target:eInt(p.target,1,100000000,'الوزن'),current:eInt(p.current,0,100000000,'الوزن'),at:now};s.familyGoals.push(g);r=g;break;}
 case 'deleteFamilyGoal':s.familyGoals=s.familyGoals.filter(x=>x.id!==p.id);break;
 case 'learn':{const lesson=eInt(p.lesson,0,20,'الدرس');if(!s.lessons.some(x=>x.ownerId===actor.id&&x.lesson===lesson))s.lessons.push({ownerId:actor.id,lesson,at:now});break;}
 case 'invoiceImport':{
  // Confirmed manual fields from text; OCR is an optional, separate tool, never authenticity evidence.
  r=dispatch(s,'addGold',{name:eTxt(p.name),mg:p.mg,purity:p.purity,cost:p.cost},now);r.ownerId=actor.id;r.source='SELF_REPORTED';r.invoiceNote=eTxt(p.note,120);break;
 }
 case 'kycRequest':{eMust(!s.kyc.some(x=>x.ownerId===actor.id&&x.status==='PENDING'),'هناك طلب مراجعة مفتوح');const k={id:eId('KYC'),ownerId:actor.id,at:now,status:'PENDING',demoOnly:true};s.kyc.push(k);r=k;break;}
 case 'kycReview':{const k=s.kyc.find(x=>x.id===p.id&&x.status==='PENDING');eMust(k&&['DEMO_APPROVED','NEEDS_REVIEW'].includes(p.decision),'طلب أو قرار غير صالح');k.status=p.decision;k.reviewer=actor.id;r=k;break;}
 case 'complianceCase':{const c={id:eId('CMP'),ref:eTxt(p.ref,80),reason:eTxt(p.reason,300),status:'OPEN',at:now};eMust(c.reason.length>=3,'السبب مطلوب');s.cases.push(c);r=c;break;}
 case 'complianceResolve':{const c=s.cases.find(x=>x.id===p.id&&x.status==='OPEN');eMust(c&&eTxt(p.note,300).length>=3,'المراجعة مطلوبة');c.status='CLOSED_DEMO';c.note=eTxt(p.note,300);c.reviewer=actor.id;r=c;break;}
 case 'supportReply':{const t=s.tickets.find(x=>x.id===p.id&&x.status==='OPEN_DEMO');const message=eTxt(p.message,500);eMust(t&&message.length>=3,'الرد غير صالح');s.supportReplies.push({id:eId('REP'),ticketId:t.id,ownerId:t.ownerId,message,at:now});t.status='CLOSED_DEMO';r=t;break;}
 case 'marketingRecord':{const m={id:eId('MKT'),name:eTxt(p.name),spend:eInt(p.spend,0,100000000000,'الإنفاق'),buyers:eInt(p.buyers,0,1000000,'العملاء'),mg:eInt(p.mg,0,1000000000,'الوزن'),contribution:eInt(p.contribution,-100000000000,100000000000,'المساهمة'),at:now};eMust(m.name,'اسم الحملة مطلوب');s.marketing.push(m);r=m;break;}
 case 'feedPair':{
  const a=eInt(p.a,100,100000000,'المصدر A'),b=eInt(p.b,100,100000000,'المصدر B');const midpoint=Math.round((a+b)/2),gap=Math.round(Math.abs(a-b)*10000/midpoint);
  const paused=gap>s.limits.maxDivergenceBps;dispatch(s,'simulatePrice',{ref:paused?s.price.ref:midpoint,paused},now);
  s.price.feedDivergenceHold=paused;s.price.feedA=a;s.price.feedB=b;s.price.divergenceBps=gap;s.price.source='مصدران تجريبيان';if(paused)eRisk(s,'PRICE','اختلاف مصادر التسعير التجريبية',now,'FEEDS');r=s.price;break;
 }
 case 'simulatePrice':{
  const hold=s.price.feedDivergenceHold===true||(s.price.paused&&Number.isFinite(s.price.divergenceBps)&&s.price.divergenceBps>s.limits.maxDivergenceBps);
  r=dispatch(s,action,p,now);if(hold)s.price.feedDivergenceHold=true;break;
 }
 case 'closeDay':{
  r=dispatch(s,action,p,now);if(r.status!=='MATCHED_DEMO'){s.frozen=true;eRisk(s,'RECONCILIATION','فرق التقفيل الوزني أو النقدي التجريبي. يلزم جرد تفصيلي جديد.',now,r.id);s.incidents[0].requireCountFrom=s.counts.length;}break;
 }
 default:r=dispatch(s,action,p,now);
 }
 for(const k of ['quotes','orders','buybacks','portfolio','alerts','goals','tickets']){
  for(const x of s[k])if(!beforeIds.has(x.id)&&!x.ownerId)x.ownerId=actor.id;
 }
 if(['quote','giftQuote'].includes(action)&&actor.role!=='demo'&&p.requestId!=null){r.requestId=eTxt(p.requestId,64);r.requestIntent=quoteIntent(action,p);}
 for(const o of s.orders)if(!beforeOrders.has(o.id)){
  const q=s.quotes.find(x=>x.id===o.quoteId);o.ownerId=q?.ownerId||actor.id;if(q?.gift)o.gift=structuredClone(q.gift);o.deliveryMode??='PICKUP';o.channel??=q?.channel||'APP_DEMO';o.refundStatus??=null;
  ePost(s,'CUSTOMER_PAYMENT',o.id,[['cash',o.total,0],['customerAdvance',0,o.total]],now,actor);
 }
 for(const o of s.orders)if(o.status==='DELIVERED_DEMO'&&!beforeDelivered.has(o.id)){
  ePost(s,'SALE_RECOGNITION',o.id,[['customerAdvance',o.total,0],['revenue',0,o.total],['cogs',o.cost,0],['inventory',0,o.cost]],now,actor);
  for(const x of s.portfolio.filter(x=>!beforePortfolio.has(x.id)&&o.unitIds.includes(x.passport)))x.ownerId=o.ownerId;
 }
 for(const b of s.buybacks)if(b.status==='PAID_DEMO'&&!beforeBuybacks.has(b.id))ePost(s,'BUYBACK',b.id,[['inventory',b.final,0],['cash',0,b.final]],now,actor);
 for(const u of s.units){u.branchId??='SOHAG';if(beforeUnits[u.id]&&beforeUnits[u.id]!==u.status)eMove(s,u,beforeUnits[u.id],u.status,r?.id||action,now,actor);else if(!beforeUnits[u.id]&&u.buybackId)eMove(s,u,'CUSTOMER','QUARANTINE',u.buybackId,now,actor)}
 syncTrade(s);syncPayments(s,now);
 if(countLockActions.has(action)&&action!=='deliveryReturn')eMust(operationalReview(s).ok,'فشل تطابق سجلات العملية');
 if(['simulatePrice','feedPair'].includes(action))s.priceHistory.push({at:now,ref:s.price.ref,paused:s.price.paused});
 // All actions are recorded with their actor; no delete or edit API for journal.
 eLog(s,'ACTION_'+action,{ref:r?.id||null},now,actor);
 const check=reconcileEnterprise(s);if(!controlsDuringReview.has(action))eMust(check.balanced&&Object.entries(check).filter(([k])=>k!=='balanced').every(([,v])=>v===0),'فشل تطابق دفتر المحاكاة، لم تعتمد العملية');
 return r||{ok:true};
}
export function enterpriseState(now=Date.now()){return ensureEnterprise(initialState(now))}
export function viewEnterprise(s,actor=eLocal,now=Date.now()){
 ensureEnterprise(s);expireEnterprise(s,now);const snap=snapshot(s,now); if(actor.role==='demo')return {...snap,actor,academyProgress:s.academyProgress.filter(x=>x.ownerId===actor.id),gatewayHold:gatewayHold(s),noticeReads:s.noticeReads.filter(x=>x.actorId===actor.id),trial:trialBalance(s),reconciliation:reconcileEnterprise(s),liquidity:cashPosition(s),integrity:operationalReview(s)};
 const isStaff=['buyer','inventory','finance','manager','compliance','auditor','cashier'].includes(actor.role),own=x=>x.ownerId===actor.id;
 const role=actor.role;
 const out={...snap,actor,academyProgress:s.academyProgress.filter(own),profile:{name:actor.name},units:[],quotes:[],orders:[],buybacks:[],portfolio:[],alerts:[],goals:[],tickets:[],audit:[],closes:[],cash:0,suppliers:[],rfqs:[],supplierQuotes:[],purchaseOrders:[],tradeRequests:[],refunds:[],counts:[],incidents:[],journal:[],familyGoals:[],lessons:[],kyc:[],cases:[],supportReplies:[],marketing:[],goldMovements:[],launchEvidence:[],paymentIntents:[],researchRecords:[],custodyTransfers:[],policyProposals:[],gatewaySettlements:[],gatewayHold:gatewayHold(s),noticeReads:s.noticeReads.filter(x=>x.actorId===actor.id),trial:{},reconciliation:null,liquidity:null,integrity:null};
 if(role==='customer'||role==='merchant'){
  for(const k of ['quotes','orders','buybacks','portfolio','alerts','goals','tickets','familyGoals','lessons','kyc','supportReplies','tradeRequests','paymentIntents'])out[k]=snap[k].filter(own);
  out.orders=out.orders.map(({cost,...o})=>o);
  out.quotes=out.quotes.map(({unitIds,...q})=>q);
  out.catalog=out.catalog.map(({supplyPremium,...p})=>p);
 }else if(role==='supplier'){
  out.rfqs=s.rfqs.filter(x=>x.status==='OPEN'||s.supplierQuotes.some(q=>q.rfqId===x.id&&q.supplierId===actor.id));
  out.supplierQuotes=s.supplierQuotes.filter(x=>x.supplierId===actor.id);
  out.purchaseOrders=s.purchaseOrders.filter(x=>x.supplierId===actor.id);out.catalog=out.catalog.map(({supplyPremium,...p})=>p);
 }else if(isStaff){
  const allow={
   cashier:['quotes','orders'],
   buyer:['researchRecords','suppliers','rfqs','supplierQuotes','purchaseOrders'],
   inventory:['custodyTransfers','units','orders','buybacks','purchaseOrders','counts','goldMovements'],
   finance:['policyProposals','gatewaySettlements','goldMovements','researchRecords','custodyTransfers','paymentIntents','launchEvidence','units','cash','orders','buybacks','purchaseOrders','refunds','counts','journal','incidents'],
   manager:['policyProposals','gatewaySettlements','researchRecords','custodyTransfers','paymentIntents','launchEvidence','units','cash','orders','buybacks','suppliers','rfqs','supplierQuotes','purchaseOrders','tradeRequests','refunds','counts','incidents','marketing','tickets','supportReplies','audit','journal','goldMovements'],
   compliance:['launchEvidence','kyc','cases','audit'],
   auditor:['policyProposals','gatewaySettlements','researchRecords','custodyTransfers','paymentIntents','launchEvidence','units','cash','orders','buybacks','purchaseOrders','refunds','counts','journal','goldMovements','audit','incidents','marketing']
  }[role];
  for(const k of allow)out[k]=snap[k];
  if(role==='cashier'){out.quotes=out.quotes.filter(q=>q.posCashier===actor.id);out.orders=out.orders.filter(o=>o.channel==='POS_DEMO'&&s.quotes.some(q=>q.id===o.quoteId&&q.posCashier===actor.id)).map(({cost,...o})=>o);out.quotes=out.quotes.map(({unitIds,...q})=>q);out.catalog=out.catalog.map(({supplyPremium,...p})=>p);}
  if(['finance','manager','auditor'].includes(role)){out.trial=trialBalance(s);out.reconciliation=reconcileEnterprise(s);out.liquidity=cashPosition(s);out.integrity=operationalReview(s)}
 }
 return out;
}
export function safeResult(result,actor){
 if(actor.role==='demo'||['buyer','inventory','finance','manager','compliance','auditor','supplier'].includes(actor.role))return result;
 if(!result||typeof result!=='object')return result;
 const {cost,unitIds,...rest}=result;return rest;
}
export function verifyPassport(s,id){
 const u=s.units.find(x=>x.id===id&&x.status==='DELIVERED');return u?{id:u.id,mg:u.mg,purity:u.purity,status:'SIMULATED',note:'سجل تجربة فقط؛ لا يثبت الأصالة أو الملكية'}:null;
}
export function projectFinance(cfg){
 const v=(x,label,min=0,max=1e10)=>{eMust(Number.isFinite(x)&&x>=min&&x<=max,label+' غير صالح');return x};
 const capital=v(cfg.capital,'رأس المال'),capex=v(cfg.capex,'التأسيس'),openingInventory=v(cfg.openingInventory,'وزن البداية'),supplier=v(cfg.cost,'تكلفة الجرام',.01),sell=v(cfg.sell,'سعر البيع',.01),buyPrice=v(cfg.buyPrice,'سعر إعادة الشراء',.01),startVolume=v(cfg.volume,'حجم المبيعات',0,1000000),growth=v(cfg.growth,'النمو',-.9,.2),fixed=v(cfg.fixed,'الثابت'),variable=v(cfg.variable,'المتغير'),marketing=v(cfg.marketing,'التسويق'),buyShare=v(cfg.buyShare,'الشراء العكسي',0,1),stockDays=v(cfg.stockDays,'أيام المخزون',0,90);
 const round=x=>Math.round(x*100)/100;
 const rows=[];let cash=capital-capex-openingInventory*supplier,stock=openingInventory,stockCost=stock*supplier;
 const openingCash=cash;let cumulativeProfit=0;
 for(let m=1;m<=36;m++){
  const salesG=round(startVolume*(1+growth)**(m-1));const buybackG=round(salesG*buyShare),target=round(salesG*stockDays/30),purchaseG=round(Math.max(0,salesG+target-stock-buybackG));
  const openingStock=stock,openingValue=stockCost;
  const costs=round(purchaseG*supplier+buybackG*buyPrice),available=stock+purchaseG+buybackG,pool=stockCost+costs,avg=available?pool/available:0,cogs=round(salesG*avg);
  stock=Math.max(0,round(available-salesG));stockCost=round(pool-cogs);
  const revenue=round(salesG*sell),varCost=round(salesG*variable),opCost=fixed+marketing+varCost,profit=round(revenue-cogs-opCost),cashFlow=round(revenue-costs-opCost),cashOpen=cash;cash=round(cash+cashFlow);
  cumulativeProfit=round(cumulativeProfit+profit);const equity=round(capital+cumulativeProfit),fundingGap=Math.max(0,-cash),assets=round(Math.max(0,cash)+stockCost+capex);
  rows.push({m,salesG,buybackG,purchaseG,openingStock,openingValue,stock,stockCost,avg, revenue,cogs,variable:varCost,fixed,marketing,profit,cashOpen,cashFlow,cash,procurement:costs,shortfall:fundingGap,assets,equity,assumedFundingGap:fundingGap,accountingVariance:round(assets-equity-fundingGap)});
 }
 const years=[0,1,2].map(i=>{const items=rows.slice(i*12,i*12+12);return {year:i+1,salesG:round(items.reduce((s,x)=>s+x.salesG,0)),revenue:round(items.reduce((s,x)=>s+x.revenue,0)),profit:round(items.reduce((s,x)=>s+x.profit,0)),cash:items.at(-1).cash,stock:items.at(-1).stock}});
 const weeks=[];let weekCash=round(openingCash);for(let i=0;i<3;i++){
  const m=rows[i],n=i===2?5:4,totalOut=round(m.procurement+m.variable+m.fixed+m.marketing);
  let usedIn=0,usedOut=0;for(let j=0;j<n;j++){const inflow=j===n-1?round(m.revenue-usedIn):round(m.revenue/n),outflow=j===n-1?round(totalOut-usedOut):round(totalOut/n),start=weekCash;usedIn=round(usedIn+inflow);usedOut=round(usedOut+outflow);weekCash=round(start+inflow-outflow);weeks.push({w:weeks.length+1,m:i+1,start,inflow,outflow,cash:weekCash});}
 }
 const maxGap=Math.max(0,-openingCash,...rows.map(x=>x.shortfall));return {openingCash:round(openingCash),rows,years,weeks,maxGap,breakEven:sell-supplier-variable>0?Math.ceil((fixed+marketing)/(sell-supplier-variable)):null,caveat:'13 أسبوعًا موزعة تخطيطيًا 4+4+5 على الأشهر الثلاثة الأولى وليست تقويمًا فعليًا. نموذج نقدي توضيحي، لا آجال توريد أو ضرائب أو إهلاك أو مصروفات تمويل أو إعادة تقييم سعرية؛ رأس مال التأسيس يعامل كأصل في عرض الميزانية؛ فجوة التمويل ليست تمويلًا متاحًا؛ يفترض أن شراء الجمهور يصبح صالحًا للبيع بتكلفة مدخلة بعد الفحص.'};
}
