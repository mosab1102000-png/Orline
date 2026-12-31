import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {webcrypto} from 'node:crypto';
import {enterpriseState} from '../public/enterprise.js';
const src=async()=> (await readFile(new URL('../ORLINE_Demo.html',import.meta.url),'utf8')).match(/<script type="module">([\s\S]*)<\/script>/)[1];
function context(data,protocol='file:',fetchImpl){
 const app={innerHTML:''},modal={open:false,showModal(){this.open=true},close(){this.open=false},addEventListener(){},querySelector(){return null}},toast={classList:{add(){},remove(){}}};
 const store=new Map(),session=new Map();if(data!=null)store.set('orline-demo-v2',data);
 const document={querySelector:s=>s==='#app'?app:s==='#modal'?modal:s==='#toast'?toast:null,addEventListener(){}};
 const ctx=vm.createContext({document,crypto:webcrypto,Intl,Date,Number,Math,BigInt,JSON,structuredClone,console,setTimeout,clearTimeout,setInterval,clearInterval,AbortSignal,fetch:fetchImpl,location:{protocol},navigator:{},window:{scrollTo(){}},localStorage:{getItem:k=>store.get(k),setItem:(k,v)=>store.set(k,v)},sessionStorage:{getItem:k=>session.get(k),setItem:(k,v)=>session.set(k,v),removeItem:k=>session.delete(k)}});
 return {ctx,app,modal,store,session};
}
test('standalone preserves v0.3 storage, displays recoverable reservations; refund workflow renders status and hides delivery',async()=>{
 const prev=enterpriseState();prev.version='0.3.0';prev.profile.name='عميل سابق';
 const {ctx,app,store}=context(JSON.stringify(prev));vm.runInContext(await src(),ctx);assert.match(app.innerHTML,/الرئيسية/);
 assert.equal(JSON.parse(store.get('orline-demo-v2')).profile.name,'عميل سابق');
 await vm.runInContext("act('quote',{productId:'bar5',qty:1})",ctx);vm.runInContext("go('orders')",ctx);assert.match(app.innerHTML,/استكمال الحجز/);
 await vm.runInContext("act('payDemo',{quoteId:state.quotes[0].id})",ctx);
 await vm.runInContext("act('refundRequest',{id:state.orders[0].id,reason:'تمرين إلغاء'})",ctx);vm.runInContext("go('orders')",ctx);
 assert.match(app.innerHTML,/موقوف لحين مراجعة استرداد المبلغ/);assert.doesNotMatch(app.innerHTML,/data-key="deliveryOrder"/);
 vm.runInContext("go('business');enterpriseTab='refunds';render()",ctx);assert.match(app.innerHTML,/رفض مسبب وإعادة فتح التسليم/);
 vm.runInContext("enterpriseTab='risk';render()",ctx);assert.match(app.innerHTML,/النقد الحر بعد جميع الالتزامات والاحتياطي/);assert.match(app.innerHTML,/متطابقة إلكترونيًا/);
});
test('malformed stored data is not silently overwritten',async()=>{
 const raw='{"broken":', {ctx,app,store}=context(raw);vm.runInContext(await src(),ctx);
 assert.match(app.innerHTML,/السجل المحلي يحتاج مراجعة/);assert.equal(store.get('orline-demo-v2'),raw);
});
test('HTTP mode disconnected from API never silently falls back to anonymous local demo',async()=>{
 const old=JSON.stringify(enterpriseState()),{ctx,app,store}=context(old,'http:',async()=>{throw Error('offline')});
 vm.runInContext((await src()).replace('globalThis.ORLINE_STANDALONE=true','globalThis.ORLINE_STANDALONE=false'),ctx);
 await vm.runInContext('init()',ctx);assert.match(app.innerHTML,/الاتصال بالخادم غير متاح/);assert.equal(store.get('orline-demo-v2'),old);
 assert.equal(vm.runInContext('connected',ctx),false);assert.equal(vm.runInContext('serverMode',ctx),true);
});

test('connected team expiry requires explicit reauthentication rather than switching to guest',async()=>{
 const {ctx,app,session}=context(null,'https:',async url=>url.includes('health')?{ok:true,json:async()=>({mode:'DEMO',version:'0.8.0',teamEnabled:true})}:{ok:false,status:401});
 session.set('orline-connected-team','1');vm.runInContext((await src()).replace('globalThis.ORLINE_STANDALONE=true','globalThis.ORLINE_STANDALONE=false'),ctx);
 await vm.runInContext('init()',ctx);assert.match(app.innerHTML,/جلسة الفريق تحتاج تسجيل الدخول/);assert.equal(vm.runInContext('connected',ctx),false);
});
test('sandbox payment and notices render in standalone mode',async()=>{
 const {ctx,app,modal}=context(null);vm.runInContext(await src(),ctx);
 await vm.runInContext("act('quote',{productId:'bar1',qty:1})",ctx);
 await vm.runInContext("actions.payDemo({dataset:{id:state.quotes[0].id}})",ctx);assert.match(modal.innerHTML,/ORLINE PAY LAB/);assert.match(modal.innerHTML,/محاكاة رفض الدفع/);
 await vm.runInContext("actions.paymentApprove({dataset:{id:state.paymentIntents[0].id}})",ctx);assert.match(app.innerHTML,/نجاح تدريبي/);
 vm.runInContext("go('notifications')",ctx);assert.match(app.innerHTML,/تم تأكيد دفع طلب تدريبي/);
 await vm.runInContext("actions.noticeReadAll()",ctx);assert.match(app.innerHTML,/0 غير مقروء/);
 vm.runInContext("go('verification')",ctx);assert.match(app.innerHTML,/خادم المعمل/);
});
