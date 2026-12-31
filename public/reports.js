// Business reporting on the already authorized state projection only.
import {customerStatement,executiveMetrics} from './analytics.js';
import {metalValue,fineMg} from './core.js';
export function csvCell(v){
 if(typeof v==='number'){if(!Number.isFinite(v))throw Error('Invalid numeric CSV cell');return String(v);}
 const raw=String(v??'');const safe=/^[\s\uFEFF]*[=+\-@]|^[\t\r\n]/.test(raw)?"'"+raw:raw;
 return '"'+safe.replace(/"/g,'""')+'"';
}
export function csvReport(headers,rows){
 return '\uFEFF'+[headers,...rows].map(row=>row.map(csvCell).join(',')).join('\r\n')+'\r\n';
}
export function compareGold(catalog){
 return catalog.map(p=>{
  const fine=p.mg*p.purity/1000000000; // precise fine grams before integer display rounding
  if(!Number.isFinite(fine)||fine<=0||!Number.isSafeInteger(p.sell)||p.sell<=0||!Number.isSafeInteger(p.buyback))throw Error('بيانات المنتج غير صالحة');
  return {...p,fineG:fine,perFineGram:Math.round(p.sell/fine),gap:p.sell-p.buyback,gapPct:(p.sell-p.buyback)/p.sell*100};
 });
}
export function portfolioDetails(s){
 return s.portfolio.map(p=>{
  const value=metalValue(p.mg,p.purity,s.price.bid),fine=p.mg*p.purity/1000000000;
  return {id:p.id,name:p.name,mg:p.mg,purity:p.purity,fineG:fine,cost:p.cost,value,difference:value-p.cost,breakEven:fine>0?Math.round(p.cost/fine):null,source:p.source};
 });
}
const reportRoles={policies:['demo','manager','finance','auditor'],settlements:['demo','manager','finance','auditor'],statement:['demo','customer','merchant'],executive:['demo','manager','finance','auditor'],research:['demo','buyer','manager','finance','auditor'],custody:['demo','inventory','manager','finance','auditor'],payments:['demo','customer','merchant','finance','manager','auditor'],portfolio:['demo','customer','merchant'],orders:['demo','customer','merchant','cashier','inventory','finance','manager','auditor'],stock:['demo','inventory','finance','manager','auditor'],journal:['demo','finance','manager','auditor'],counts:['demo','inventory','finance','manager','auditor'],audit:['demo','manager','compliance','auditor'],procurement:['demo','buyer','supplier','inventory','finance','manager','auditor']};
export const reportNames={policies:'سياسات السعر والمخاطر',settlements:'مطابقة كشوف الدفع التدريبية',statement:'كشف حساب العميل التدريبي',executive:'لوحة المالك اليومية',research:'سجل ملاحظات السوق',custody:'طلبات نقل القطع والعهدة',payments:'تسويات الدفع التجريبي',portfolio:'سجل مقتنياتي',orders:'الطلبات',stock:'جرد القطع',journal:'القيود اليومية',counts:'دورات الجرد',audit:'سجل النشاط',procurement:'أوامر التوريد'};
export function availableReports(s){return Object.keys(reportRoles).filter(k=>reportRoles[k].includes(s.actor?.role||'demo'));}
export function makeReport(s,key){
 if(!availableReports(s).includes(key))throw Error('التقرير غير متاح لهذا الدور');
 let headers,rows;
 const money=v=>Number.isSafeInteger(v)?v/100:'';
 const dt=v=>Number.isFinite(v)?new Date(v).toISOString():'';
 if(key==='policies'){headers=['ID','Policy_kind','Values','State','Maker','Reviewer','UTC'];rows=(s.policyProposals||[]).map(x=>[x.id,x.kind,JSON.stringify(x.values),x.status,x.createdBy,x.reviewedBy,dt(x.at)]);}
 else if(key==='settlements'){headers=['ID','Cairo_day','Status','Expected_gross_EGP','Reported_gross_EGP','Fees_EGP','Estimated_net_EGP','Issues','Maker','Reviewer'];rows=(s.gatewaySettlements||[]).map(x=>[x.id,x.day,x.status,money(x.expectedGross),money(x.actualGross),money(x.fees),money(x.estimatedNet),JSON.stringify(x.issues),x.createdBy,x.reviewedBy]);}
 else if(key==='statement'){headers=['Event','Reference','UTC','Cash_delta_EGP','Delivered_g','Description'];rows=customerStatement(s).events.map(e=>[e.kind,e.ref,e.at===null?'UNKNOWN':dt(e.at),money(e.amount),e.weight/1000,e.description]);}
 else if(key==='executive'){headers=['Cairo_day','Paid_orders','Receipts_EGP','Delivered_orders','Revenue_EGP','Gross_EGP','Expense_EGP','Result_proxy_EGP','Refund_EGP','Buyback_EGP','Free_cash_EGP','Unrecorded_dates','Risk_codes'];const m=executiveMetrics(s);rows=[[m.day,m.paidCount,money(m.received),m.deliveredCount,money(m.revenue),money(m.gross),money(m.expenses),money(m.operatingProxy),money(m.refundCash),money(m.buybackCash),money(m.free),m.unknownEventDates,m.issues.map(i=>i.code).join('|')]];}
 else if(key==='research'){headers=['ID','Type','Name','Observation_date','Evidence_reference','Metrics','Score','Practice_status'];rows=s.researchRecords.map(r=>[r.id,r.type,r.name,r.observedOn,r.evidence,JSON.stringify(r.metrics),r.score,r.status]);}
 else if(key==='custody'){headers=['ID','Unit','Source_branch','Target_branch','Maker','Reviewer','State','Created_UTC','Reviewed_UTC','Practice_note'];rows=s.custodyTransfers.map(t=>[t.id,t.unitId,t.from,t.to,t.createdBy,t.reviewedBy,t.status,dt(t.at),dt(t.reviewedAt),t.note]);}
 else if(key==='payments'){headers=['Payment_ID','Provider_ref','Order_ID','Quote_ID','Amount_EGP','Status','Created_UTC','Updated_UTC'];rows=(s.paymentIntents||[]).map(p=>[p.id,p.providerRef,p.orderId,p.quoteId,money(p.amount),p.status,dt(p.at),dt(p.updatedAt)]);}
 else if(key==='portfolio'){headers=['ID','Name','Gross_g','Purity_ppm','Fine_g','Cost_EGP','Indicative_sale_EGP','Difference_EGP','Break_even_fine_g_EGP','Source'];rows=portfolioDetails(s).map(p=>[p.id,p.name,p.mg/1000,p.purity,p.fineG,money(p.cost),money(p.value),money(p.difference),money(p.breakEven),p.source]);}
 else if(key==='orders'){headers=['Order_ID','Product','Qty','Status','Total_EGP','Channel','Branch','Refund_status','Delivery_status','Created_UTC'];rows=s.orders.map(o=>[o.id,o.name,o.qty,o.status,money(o.total),o.channel||'APP_DEMO',o.branchName||'UNKNOWN',o.refundStatus||'',o.deliveryStatus||'',dt(o.at)]);}
 else if(key==='stock'){headers=['Serial','Product','Gross_g','Purity_ppm','Status','Branch','Book_cost_EGP'];rows=s.units.map(u=>[u.id,u.productId,u.mg/1000,u.purity,u.status,u.branchId,money(u.cost)]);}
 else if(key==='journal'){headers=['Entry','Type','Reference','Account','Debit_EGP','Credit_EGP','UTC'];rows=s.journal.flatMap(j=>j.lines.map(l=>[j.id,j.type,j.ref,l.account,money(l.debit),money(l.credit),dt(j.at)]));}
 else if(key==='counts'){headers=['Count_ID','Status','Expected_cash_EGP','Actual_cash_EGP','Cash_variance_EGP','Item_discrepancies','Created_UTC'];rows=s.counts.map(c=>[c.id,c.status,money(c.expectedCash),money(c.actualCash),money(c.cashVariance),Array.isArray(c.variance)?c.variance.length:'',dt(c.at)]);}
 else if(key==='audit'){headers=['Event_ID','Type','Actor_role','UTC'];rows=s.audit.map(a=>[a.id,a.type,a.role,dt(a.at)]);}
 else if(key==='procurement'){headers=['PO_ID','Product','Quantity','Status','Total_EGP','Supplier','Created_UTC'];rows=s.purchaseOrders.map(p=>[p.id,p.productId,p.qty,p.status,money(p.total),p.supplierId,dt(p.at)]);}
 return {filename:'ORLINE_DEMO_'+key+'.csv',count:rows.length,csv:csvReport(['Environment',...headers],rows.map(row=>['DEMO_ONLY',...row]))};
}
export const launchRequirements=[
 ['legal','رأي قانوني وترخيص مكتوب','تحديد نوع ملكية العميل، التغطية، الاسترداد، والتزامات الجهات المختصة.'],
 ['supplier','ثلاثة عروض أسعار فعلية','موردون معتمدون، عقود، دمغة وفواتير وإجراءات فحص.'],
 ['security','اختبار وقبول الأمن','مراجعة مستقلة، النسخ الاحتياطي، استعادة، حماية بيانات وأجهزة.'],
 ['payments','مقدم دفع وتسوية','عقد وتكامل sandbox، مطابقة، استرداد وتسوية يومية.'],
 ['digital','التغطية والملكية الرقمية','موافقة خاصة، حفظ منفصل وتدقيق مستقل. لا إصدار أرصدة في هذه النسخة.'],
 ['pricing','مزود سعر مرجعي','اتفاق استخدام بيانات ومراقبة حداثة السعر وانقطاعه.'],
 ['insurance','تأمين ومخزن','عقد تغطية ونقل ومخزن وفصل عهدة.'],
 ['finance','التمويل الفعلي','اعتماد رأس المال والتدفقات واختبار ضغط الاسترداد.'],
 ['mobile','نشر الهاتف','بناء موقّع واختبارات أجهزة فعلية وسياسات المتاجر.'],
 ['fieldwork','بحث العملاء والمنافسين والمواقع','ملاحظات ميدانية موثقة وعينات فعلية، لا بيانات مصطنعة.'],
 ['economics','اقتصاديات كل SKU','تكلفة شاملة وشروط دفع وتوريد ومساهمة موثقة.'],
 ['operations','التشغيل والجرد والنقل','SOP وتدقيق عهدة وتسليم وفحص وتعامل مع الفروق.'],
 ['identity','الامتثال والهوية','KYC وAML وسياسة بيانات وقبول مزود مرخص حسب النموذج.'],
 ['resilience','استمرارية الأعمال','اختبار أداء واستعادة ومراقبة وإدارة وقائع على بيئة النشر.'],
 ['pilot','Pilot والتوسع','اختبار محدود مع اعتماد فعلي للعمليات ومؤشرات قبل التوسع.']
];
export function demoReceipt(s,id){
 const o=s.orders.find(x=>x.id===id);if(!o)throw Error('الطلب غير متاح لهذا الحساب');
 return {id:o.id,product:o.name,qty:o.qty,total:o.total,status:o.status,method:o.method,created:o.at,channel:o.channel||'APP_DEMO',label:'DEMO ONLY — ليس فاتورة ضريبية أو إثبات ملكية أو دفع'};
}
