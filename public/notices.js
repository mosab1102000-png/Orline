// In-app training inbox built exclusively from the authorized account projection.
// No phone numbers, external delivery, push tokens, or actual KYC are processed.
export function noticeFeed(s){
 const items=[],add=(kind,id,status,at,title,body)=>{if(!id||!status)return;items.push({id:kind+':'+id+':'+status,kind,ref:id,status,at:Number.isFinite(at)?at:0,title,body});};
 const orderText={PAID_DEMO:'تم تأكيد دفع طلب تدريبي',DELIVERED_DEMO:'تم تسجيل تسليم طلب تدريبي',REFUNDED_DEMO:'تم تسجيل استرداد تدريبي'};
 for(const o of s.orders||[]){if(orderText[o.status])add('order',o.id,o.status,o.refundedAt||o.deliveredAt||o.at,orderText[o.status],o.name+' · '+o.id);
  if(o.refundStatus==='PENDING')add('refund',o.id,'PENDING',o.at,'الاسترداد قيد المراجعة','أوقف التسليم لحين القرار المالي.');
  if(o.deliveryStatus==='DISPATCHED')add('delivery',o.id,'DISPATCHED:'+o.dispatchId,o.dispatchedAt||o.at,'خرجت شحنة تدريبية','راجع حالة الطلب في التطبيق.');}
 const bText={REQUESTED:'طلب تقييم الذهب مسجل',OFFERED_DEMO:'عرض فحص تدريبي متاح',ACCEPTED_DEMO:'تم قبول عرض تدريبي',PAID_DEMO:'تم تسجيل الصرف التدريبي',EXPIRED_DEMO:'عرض الفحص منتهٍ',CANCELLED_DEMO:'أُلغي طلب التقييم'};
 for(const b of s.buybacks||[])if(bText[b.status])add('buyback',b.id,b.status,b.updatedAt||b.at,bText[b.status],b.id);
 for(const a of s.alerts||[])if(a.triggered)add('alert',a.id,'TRIGGERED',a.triggeredAt||a.at,'تحقق تنبيه السعر التجريبي','راجع السعر المرجعي في السوق؛ لا توصية شراء أو بيع.');
 for(const r of s.supportReplies||[])add('support',r.id,'REPLIED',r.at,'رد جديد من الدعم التدريبي',r.ticketId);
 for(const k of s.kyc||[])add('kyc',k.id,k.status,k.at,'حالة مراجعة الحساب التدريبية',k.status==='DEMO_APPROVED'?'مراجعة تمرين فقط، لا إثبات هوية.':'راجع صفحة الحساب.');
 const payText={DECLINED:'لم يتم قبول الدفع التجريبي',EXPIRED:'انتهت صلاحية جلسة الدفع التجريبية',CANCELLED:'ألغيت جلسة الدفع التجريبية',REFUNDED:'تسوية استرداد تدريبية'};
 for(const p of s.paymentIntents||[])if(payText[p.status])add('payment',p.id,p.status,p.updatedAt||p.at,payText[p.status],p.id);
 for(const t of s.tradeRequests||[])if(['OFFERED','EXPIRED','PAID','DELIVERED','REFUNDED'].includes(t.status))add('trade',t.id,t.status,t.expiresAt||t.at,'تحديث طلب تاجر تدريبي',t.id+' · '+t.status);
 const read=new Set((s.noticeReads||[]).map(x=>typeof x==='string'?x:x.id));
 return items.sort((a,b)=>b.at-a.at||a.id.localeCompare(b.id)).slice(0,100).map(n=>({...n,read:read.has(n.id)}));
}
