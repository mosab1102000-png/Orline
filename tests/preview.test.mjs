import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {webcrypto} from 'node:crypto';
test('standalone preview loads and renders all twenty-six screen modules and enterprise subpanels with a simulated DOM',async()=>{
 const html=await readFile(new URL('../ORLINE_Demo.html',import.meta.url),'utf8');
 const src=html.match(/<script type="module">([\s\S]*)<\/script>/)[1];
 const app={innerHTML:''},modal={showModal(){this.open=true},close(){this.open=false}},toast={classList:{add(){},remove(){}}};
 const document={querySelector:s=>s==='#app'?app:s==='#modal'?modal:toast,addEventListener(){}};
 modal.addEventListener=()=>{};
 const stateStore=new Map();
 const ctx=vm.createContext({document,crypto:webcrypto,Intl,Date,Number,Math,BigInt,JSON,structuredClone,console,setTimeout,clearTimeout,setInterval,clearInterval,location:{protocol:'file:'},navigator:{},window:{scrollTo(){}},localStorage:{getItem:k=>stateStore.get(k),setItem:(k,v)=>stateStore.set(k,v)}});
 vm.runInContext(src,ctx);
 assert.match(app.innerHTML,/الرئيسية/);
 for(const page of ['home','gold','portfolio','market','profile','calc','buyback','orders','alerts','goals','academy','support','admin','gifts','family','scanner','business','team','compare','insights','reports','readiness','notifications','verification','statement','loyalty']){
  vm.runInContext('go('+JSON.stringify(page)+')',ctx);
  assert.match(app.innerHTML,/class="main"/);
  assert.match(app.innerHTML,/نسخة محاكاة/);
 }
 vm.runInContext("go('admin');adminTab='finance';render()",ctx);assert.match(app.innerHTML,/مختبر ربحية الجرام/);
 for(const tab of ['pos','crm','overview','procure','trade','stock','counts','journal','refunds','compliance','marketing','support','forecast','risk','ceo','economics','research','policies','settlement']){
  vm.runInContext("go('business');enterpriseTab="+JSON.stringify(tab)+";render()",ctx);
  assert.match(app.innerHTML,/ORLINE BUSINESS/);
 }
 vm.runInContext("enterpriseTab='risk';render()",ctx);assert.match(app.innerHTML,/تغطية والاسترداد/);
 // Populate a quote, order, and procurement RFQ and render affected pages.
 vm.runInContext("const testQ=operate(state,'quote',{productId:'bar1',qty:1});operate(state,'payDemo',{quoteId:testQ.id});const testRFQ=operate(state,'createRFQ',{productId:'bar5',qty:2});operate(state,'submitSupplierQuote',{rfqId:testRFQ.id,supplierId:'supplier-a',unitCost:3650000,delivery:0,days:2});state=viewEnterprise(state);go('orders')",ctx);
 assert.match(app.innerHTML,/مدفوع تجريبيًا/);assert.match(app.innerHTML,/عرض إيصال الطلب/);
 vm.runInContext("showReceipt(state.orders[0].id)",ctx);assert.match(modal.innerHTML,/ليس فاتورة ضريبية/);
 vm.runInContext("operate(state,'deliverDemo',{orderId:state.orders[0].id}); state=viewEnterprise(state);showPassport(state.portfolio[0].id)",ctx);assert.match(modal.innerHTML,/viewBox="0 0 33 33"/);
 vm.runInContext("go('compare')",ctx);assert.match(app.innerHTML,/لكل جرام خالص/);
 vm.runInContext("go('insights')",ctx);assert.match(app.innerHTML,/متوسط تكلفة الجرام الخالص/);
 vm.runInContext("go('reports')",ctx);assert.match(app.innerHTML,/CSV UTF-8/);
 vm.runInContext("go('readiness')",ctx);assert.match(app.innerHTML,/لم يتم التحقق فعليًا/);
 vm.runInContext("go('business');enterpriseTab='procure';render()",ctx);assert.match(app.innerHTML,/أمر شراء/);
 vm.runInContext("go('statement')",ctx);assert.match(app.innerHTML,/دفع طلب/);assert.match(app.innerHTML,/تسليم مادي/);
 vm.runInContext("go('business');enterpriseTab='ceo';render()",ctx);assert.match(app.innerHTML,/ORLINE CEO/);assert.match(app.innerHTML,/إيراد تسليمات اليوم/);
 vm.runInContext("enterpriseTab='economics';render()",ctx);assert.match(app.innerHTML,/SKU ECONOMICS/);
 vm.runInContext("enterpriseTab='research';render()",ctx);assert.match(app.innerHTML,/ORLINE INTELLIGENCE/);
 vm.runInContext("showProduct('bar1')",ctx);assert.match(modal.innerHTML,/فرع الاستلام/);
 vm.runInContext("go('loyalty')",ctx);assert.match(app.innerHTML,/ORLINE JOURNEY/);
 vm.runInContext("go('business');enterpriseTab='policies';render()",ctx);assert.match(app.innerHTML,/ORLINE CONTROL/);
 vm.runInContext("enterpriseTab='settlement';render()",ctx);assert.match(app.innerHTML,/ORLINE SETTLEMENT LAB/);
 vm.runInContext("go('profile')",ctx);assert.match(app.innerHTML,/data-service-search/);


 
});
