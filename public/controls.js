// Independent training controls; no provider charges, real claims or digital balances.
import {cairoDay} from './analytics.js';
export function integerControl(v,min,max,label){if(!Number.isSafeInteger(v)||v<min||v>max)throw Error(label+' غير صالح');return v;}
export function loyaltySummary(s){
 const orders=(s.orders||[]).filter(o=>o.status==='DELIVERED_DEMO'),mg=orders.reduce((n,o)=>n+o.mg,0);
 const points=orders.length*10;return {orders:orders.length,weightMg:mg,points,tier:points>=100?'PLATINUM':points>=50?'GOLD':points>=20?'SILVER':'STARTER',next:points>=100?null:points>=50?100:points>=20?50:20};
}
export function expectedSettlement(s,day){
 const date=t=>Number.isFinite(t)?cairoDay(t):null,rows=[],unknown=[];
 for(const p of s.paymentIntents||[]){
  if(!['PAID','REFUNDED'].includes(p.status))continue;
  const o=(s.orders||[]).find(x=>x.id===p.orderId);
  if(!o){unknown.push(p.providerRef+':ORDER');continue;}
  const at=date(o.at);if(!at)unknown.push(p.providerRef+':PAID');else if(at===day)rows.push({ref:p.providerRef,event:'PAID',amount:p.amount});
  if(p.status==='REFUNDED'){const rt=date(o.refundedAt);if(!rt)unknown.push(p.providerRef+':REFUNDED');else if(rt===day)rows.push({ref:p.providerRef,event:'REFUNDED',amount:p.amount});}
 }
 return {rows,unknown};
}
export function reconcileGateway(s,day,actual){
 if(typeof day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(Date.parse(day))||new Date(day).toISOString().slice(0,10)!==day)throw Error('تاريخ غير صالح');
 if(!Array.isArray(actual)||actual.length>10000)throw Error('صفوف مزود الاختبار غير صالحة');
 const expected=expectedSettlement(s,day),map=new Map(expected.rows.map(r=>[r.ref+'|'+r.event,r])),seen=new Set(),issues=[],rows=[];
 for(const r of actual){
  const ref=String(r.ref||'').trim(),event=r.event;
  if(!/^SIM-[A-Z0-9-]{4,80}$/i.test(ref)||!['PAID','REFUNDED'].includes(event))throw Error('مرجع مزود أو حالة غير صالحة');
  const amount=integerControl(r.amount,1,1e12,'مبلغ'),fee=integerControl(r.fee??0,0,amount,'رسوم');
  const key=ref+'|'+event,e=map.get(key);
  if(seen.has(key))issues.push({code:'DUPLICATE',ref,event});
  else if(!e)issues.push({code:'UNEXPECTED',ref,event});
  else if(e.amount!==amount)issues.push({code:'AMOUNT_MISMATCH',ref,event,expected:e.amount,actual:amount});
  seen.add(key);rows.push({ref,event,amount,fee});
 }
 for(const [key,r] of map)if(!seen.has(key))issues.push({code:'MISSING',ref:r.ref,event:r.event,expected:r.amount});
 for(const ref of expected.unknown)issues.push({code:'UNKNOWN_EVENT_DATE',ref});
 const gross=xs=>xs.reduce((n,r)=>n+(r.event==='PAID'?r.amount:-r.amount),0),fees=rows.reduce((n,r)=>n+r.fee,0);
 return {day,rows,expected:expected.rows,unknownDates:expected.unknown.length,issues,matched:issues.length===0,expectedGross:gross(expected.rows),actualGross:gross(rows),fees,estimatedNet:gross(rows)-fees};
}

// Canonical intent of a self-service reservation: the fields that make two requests "the same operation".
// Shared by the server (requestId replay check) and the app (keeping one requestId across ambiguous retries).
export function quoteIntent(action,p={}){
 const t=(v,max)=>String(v??'').trim().slice(0,max),gift=action==='giftQuote';
 return JSON.stringify([action,t(p.productId,40),Number(p.qty),t(p.branchId||'SOHAG',40),gift?t(p.recipient,60):'',gift?t(p.message,180):'']);
}
// Client-side: one requestId per intent until a terminal outcome (success or a definite server answer).
// An ambiguous failure (no response / unreadable response) keeps the id, so a retry cannot reserve twice.
export function pendingRequests(store,newId,now=()=>Date.now(),key='orline.pendingRequests',ttlMs=15*60*1000){
 const read=()=>{try{const m=JSON.parse(store.getItem(key)||'{}');return m&&typeof m==='object'?m:{}}catch{return {}}};
 const write=m=>{try{store.setItem(key,JSON.stringify(m))}catch{}};
 return {
  idFor(intent){const m=read(),t=now();for(const [k,v] of Object.entries(m))if(!v||t-v.at>ttlMs)delete m[k];
   if(!m[intent])m[intent]={id:newId(),at:t};write(m);return m[intent].id;},
  settle(intent){const m=read();delete m[intent];write(m);},
  pending(){return Object.keys(read()).length;}
 };
}
