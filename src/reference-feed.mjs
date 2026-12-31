// Operator-provided local files only. This adapter is deliberately read-only and never feeds orders.
import {readFile,stat} from 'node:fs/promises';
const validNumber=x=>typeof x==='number'&&Number.isFinite(x)&&x>0;
async function parseFile(file){
 if(!file)return null;
 const meta=await stat(file);if(!meta.isFile()||meta.size>20000)throw Error('Invalid source');
 return JSON.parse(await readFile(file,'utf8'));
}
export function evaluateReference(xau,fx,now=Date.now(),maxAgeMs=120000){
 if(!xau||!fx)return {status:'UNAVAILABLE',note:'لم يتم إعداد المصدرين المحليين المرخصين'};
 if(xau.schema!=='orline-xau-quote-v1'||fx.schema!=='orline-fx-quote-v1')return {status:'INVALID',note:'صيغة مصدر غير صحيحة'};
 const sandbox=xau.environment==='SANDBOX'||fx.environment==='SANDBOX';
 if(sandbox&&!(xau.environment==='SANDBOX'&&fx.environment==='SANDBOX'))return {status:'INVALID',note:'لا يمكن خلط مصدر اختبار بمصدر مرجعي مهيأ'};
 if((xau.unit&&xau.unit!=='USD_PER_TROY_OUNCE')||(fx.unit&&fx.unit!=='EGP_PER_USD'))return {status:'INVALID',note:'وحدات سعر غير متوافقة'};
 const ok=q=>validNumber(q.bid)&&validNumber(q.ask)&&q.ask>=q.bid&&Number.isSafeInteger(q.timestampMs)&&q.timestampMs<=now+5000;
 if(!ok(xau)||!ok(fx))return {status:'INVALID',note:'أسعار أو توقيتات غير صالحة'};
 if(now-xau.timestampMs>maxAgeMs||now-fx.timestampMs>maxAgeMs)return {status:'STALE',note:'انتهت صلاحية أحد المصدرين؛ لا يعرض سعر حي'};
 const bid=xau.bid*fx.bid/31.1034768,ask=xau.ask*fx.ask/31.1034768;
 if(!Number.isFinite(bid)||!Number.isFinite(ask))return {status:'INVALID',note:'تعذر التحويل'};
 return {status:sandbox?'SANDBOX_REFERENCE_ONLY':'REFERENCE_ONLY',environment:sandbox?'SANDBOX':'CONFIGURED_REFERENCE',xau:{bid:xau.bid,ask:xau.ask,at:xau.timestampMs,source:String(xau.source||'Configured source').slice(0,80)},fx:{bid:fx.bid,ask:fx.ask,at:fx.timestampMs,source:String(fx.source||'Configured source').slice(0,80)},theoretical:{bid,ask},note:(sandbox?'بيانات اصطناعية بالكامل؛ ليست سعرًا حيًا. ':'')+'قيمة نظرية للذهب الخالص؛ لا تحتوي على علاوة السوق المصري أو سعر المورد أو رسوم المنتج. لا توجد صلة بمحرك المعاملات التجريبي.'};
}
export async function readReference(){
 if(!process.env.ORLINE_XAU_FILE||!process.env.ORLINE_FX_FILE)return evaluateReference(null,null);
 try{return evaluateReference(await parseFile(process.env.ORLINE_XAU_FILE),await parseFile(process.env.ORLINE_FX_FILE))}
 catch{return {status:'UNAVAILABLE',note:'تعذر قراءة ملف البيانات المعتمد'}}
}
