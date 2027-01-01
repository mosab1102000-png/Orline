import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {webcrypto} from 'node:crypto';
import {ACADEMY_CONTENT_VERSION,ACADEMY_MODULES,ACADEMY_FINAL,ACADEMY_SOURCES} from '../public/academy-content.js';
import {ACADEMY_LESSONS,ACADEMY_TERMS,ACADEMY_LABS,acGrade,acQuiz,acRecord,acSummary,acEligible,acSearch,acCalculate} from '../public/academy-engine.js';
import {acRender} from '../public/academy-ui.js';
import {enterpriseState,operate,viewEnterprise,ensureEnterprise,reconcileEnterprise} from '../public/enterprise.js';
const T=Date.UTC(2026,11,12,10),v=ACADEMY_CONTENT_VERSION;
const customer={id:'customer-test-a',role:'customer',name:'متعلم أ'},other={id:'customer-test-b',role:'customer',name:'متعلم ب'};
const good=target=>Object.fromEntries(acQuiz(target).questions.map(q=>[q.id,q.correct]));
const bad=target=>Object.fromEntries(acQuiz(target).questions.map(q=>[q.id,(q.correct+1)%3]));
const op=(s,actor,action,target,extra={})=>operate(s,action,{target,contentVersion:v,...extra},T,actor);
const own=(s,a=customer)=>viewEnterprise(s,a,T).academyProgress;
const finishLesson=(s,a,l)=>{op(s,a,'academyRead',l.id);return op(s,a,'academyQuiz',l.id,{choices:good(l.id)});};
test('curriculum has 13 modules, 39 substantive lessons and 130 distinct questions, unique IDs, complete citations',()=>{
 assert.equal(ACADEMY_MODULES.length,13);assert.equal(ACADEMY_LESSONS.length,39);assert.equal(ACADEMY_TERMS.length,78);assert.equal(ACADEMY_FINAL.length,13);
 const questions=[...ACADEMY_LESSONS.flatMap(l=>l.questions),...ACADEMY_FINAL];assert.equal(questions.length,130);assert.equal(new Set(questions.map(q=>q.id)).size,130);assert.equal(new Set(questions.map(q=>q.text)).size,130);
 for(const m of ACADEMY_MODULES){assert.equal(m.lessons.length,3);assert.ok(m.art&&m.description);}
 for(const l of ACADEMY_LESSONS){assert.equal(l.sections.length,4);assert.ok(l.sections.every(([h,b])=>h.length>2&&b.length>90),l.id);assert.ok(l.activity[1].length>30);assert.ok(l.sources.every(k=>Object.hasOwn(ACADEMY_SOURCES,k)));assert.equal(l.questions.length,3);assert.ok(l.labels.length>=3);}
 for(const q of questions){assert.equal(new Set(q.options).size,3);assert.ok(q.correct>=0&&q.correct<3);assert.ok(q.explanation.length>12);}
 const counts=[0,1,2].map(i=>questions.filter(q=>q.correct===i).length);assert.ok(counts.every(n=>n>25),counts.join(','));
});
test('lesson quiz rejects absent or invalid answer maps and computes score from actual answers',()=>{
 const id='karats-1',q=acQuiz(id);assert.throws(()=>acGrade(id,{}));assert.throws(()=>acGrade(id,{...good(id),unknown:1}));assert.throws(()=>acGrade(id,{...good(id),[q.questions[0].id]:3}));
 assert.equal(acGrade(id,good(id)).passed,true);assert.equal(acGrade(id,bad(id)).passed,false);
 const partial={...good(id),[q.questions[0].id]:(q.questions[0].correct+1)%3};const g=acGrade(id,partial);assert.equal(g.correct,2);assert.equal(g.percent,67);assert.equal(g.passed,false);assert.equal(g.details[0].ok,false);
});
test('read and quiz actions enforce version, valid target, prerequisites and score, not client claims',()=>{
 const s=enterpriseState(T);assert.throws(()=>op(s,customer,'academyQuiz','karats-1',{choices:good('karats-1'),score:100}));
 assert.throws(()=>op(s,customer,'academyRead','invalid'));assert.throws(()=>operate(s,'academyRead',{target:'karats-1',contentVersion:0},T,customer));
 op(s,customer,'academyRead','karats-1');op(s,customer,'academyRead','karats-1');assert.equal(own(s).length,1);
 const res=op(s,customer,'academyQuiz','karats-1',{choices:bad('karats-1'),passed:true,correct:3});assert.equal(res.passed,false);assert.equal(acSummary(own(s)).passed,0);
 assert.throws(()=>op(s,customer,'academyQuiz','module:karats',{choices:good('module:karats')}));assert.throws(()=>op(s,customer,'academyQuiz','final',{choices:good('final')}));
});
test('attempts, best score, past completion, bookmarks and explanations persist and do not duplicate',()=>{
 const s=enterpriseState(T);const id='origins-1';finishLesson(s,customer,acQuiz(id));op(s,customer,'academyQuiz',id,{choices:bad(id)});op(s,customer,'academyBookmark',id,{bookmarked:true});
 const r=acRecord(own(s),id);assert.equal(r.bestCorrect,3);assert.equal(r.attempts,2);assert.equal(r.passedAt,T);assert.equal(r.last.percent,0);assert.equal(r.bookmarked,true);assert.equal(acSummary(own(s)).passed,1);assert.equal(acSummary(own(s)).bookmarks,1);assert.equal(own(s).length,1);
 op(s,customer,'academyBookmark',id,{bookmarked:false});assert.equal(acSummary(own(s)).bookmarks,0);assert.throws(()=>op(s,customer,'academyBookmark',id,{bookmarked:'yes'}));
});
test('each customer, staff role, and standalone demo can access only own educational state',()=>{
 const s=enterpriseState(T);finishLesson(s,customer,ACADEMY_LESSONS[0]);op(s,other,'academyBookmark','origins-2',{bookmarked:true});
 const staff={id:'manager-test',role:'manager',name:'مدير'};op(s,staff,'academyRead','risk-3');
 assert.equal(own(s).length,1);assert.equal(own(s,other)[0].target,'origins-2');assert.equal(own(s,staff)[0].target,'risk-3');assert.equal(viewEnterprise(s,undefined,T).academyProgress.length,0);
 assert.throws(()=>op(s,{id:'invalid',role:'no-role'},'academyRead','origins-1'));
});
test('module and final exam completion is only earned by passing all prerequisite assessments',()=>{
 const s=enterpriseState(T);for(const l of ACADEMY_LESSONS)finishLesson(s,customer,l);assert.equal(acSummary(own(s)).passed,39);assert.equal(acSummary(own(s)).finalUnlocked,false);
 for(const m of ACADEMY_MODULES){const id='module:'+m.id,q=acQuiz(id);assert.equal(q.questions.length,6);assert.equal(q.passCount,5);assert.equal(acEligible(own(s),id),true);assert.equal(op(s,customer,'academyQuiz',id,{choices:good(id)}).passed,true);}
 assert.equal(acSummary(own(s)).finalUnlocked,true);assert.equal(acSummary(own(s)).certified,false);assert.equal(acQuiz('final').passCount,11);
 const low=good('final');for(const q of acQuiz('final').questions.slice(0,3))low[q.id]=(q.correct+1)%3;assert.equal(op(s,customer,'academyQuiz','final',{choices:low}).passed,false);assert.equal(acSummary(own(s)).certified,false);
 const pass=good('final');for(const q of acQuiz('final').questions.slice(0,2))pass[q.id]=(q.correct+1)%3;assert.equal(op(s,customer,'academyQuiz','final',{choices:pass}).correct,11);assert.equal(acSummary(own(s)).certified,true);assert.match(acRender(own(s),{page:'certificate'},customer.name),/academy-certificate/);
});
test('education remains separate from gold, price, balances and ledger, including when trading is frozen',()=>{
 const s=enterpriseState(T);s.frozen=true;const before=JSON.stringify([s.units,s.cash,s.price,s.journal,s.orders,s.gates]);finishLesson(s,customer,ACADEMY_LESSONS[0]);op(s,customer,'academyBookmark','origins-2',{bookmarked:true});assert.equal(JSON.stringify([s.units,s.cash,s.price,s.journal,s.orders,s.gates]),before);assert.ok(reconcileEnterprise(s).balanced);
});
test('v0.7 and legacy reading records survive without granting new curriculum credit',()=>{
 const s=enterpriseState(T);s.version='0.7.0';delete s.academyProgress;s.lessons.push({ownerId:customer.id,lesson:1,at:T});s.profile.name='اسم قديم';const units=s.units.length;
 ensureEnterprise(s);assert.equal(s.version,'0.8.0');assert.equal(s.units.length,units);assert.equal(s.profile.name,'اسم قديم');assert.equal(s.lessons.length,1);assert.equal(acSummary(own(s)).passed,0);assert.deepEqual(s.academyProgress,[]);
});
test('Arabic normalized search finds local heritage, costs and purity; unrelated query returns zero',()=>{
 assert.ok(acSearch('ابيدوس').some(l=>l.id==='sohag-2'));
 assert.ok(acSearch('المصنعية').some(l=>l.id==='cost-1'));assert.ok(acSearch('الخالص عيار').length>0);assert.equal(acSearch('zzzznonexistent999').length,0);
 // Common spelling variants match the same lessons: taa marbuta/haa, hamza seats, alef wasla.
 for(const [a,b] of [['القيمة','القيمه'],['سبيكة','سبيكه'],['الفاتورة','الفاتوره'],['مسؤولية','مسئولية'],['الذهب','ٱلذهب']]){
  const x=acSearch(a).map(l=>l.id),y=acSearch(b).map(l=>l.id);assert.ok(x.length>0,a);assert.deepEqual(y,x,a+' / '+b);
 }
});
test('five learning labs match the documented examples and reject invalid input',()=>{
 assert.equal(ACADEMY_LABS.length,5);const calc=(id,fields)=>Object.fromEntries(acCalculate(id,fields).map(([t,v])=>[t,v]));
 assert.equal(calc('fine',{gross:12,other:2,karat:21})['الذهب الخالص النظري'],8.75);
 assert.equal(calc('fx',{ounce:2000,fx:50,karat:21})['الجرام بالعيار المختار'],2813.19);
 assert.equal(calc('quote',{weight:10,karat:21,ref:5000,premium:1500,fees:250})['الإجمالي'],45500);
 const out=calc('outcome',{paid:50000,sale:48000,fees:500});assert.equal(out['نتيجة سيناريو -10%'],-7300);assert.equal(out['نتيجة سيناريو +10%'],2300);
 const cov=calc('coverage',{gold:1050,obligation:1000,cash:200000,payout:300000});assert.equal(cov['الغطاء المعدني الحسابي'],105);assert.equal(cov['فائض/عجز النقد الحر'],-100000);
 assert.throws(()=>acCalculate('fine',{gross:10,other:10,karat:21}));assert.throws(()=>acCalculate('coverage',{gold:10,obligation:0,cash:0,payout:1}));assert.throws(()=>acCalculate('fx',{ounce:' ',fx:50,karat:24}));
});
test('all lesson screens and learning views contain full content, accessible SVGs, references and transitions',()=>{
 const landing=acRender([],{page:'catalog'});assert.match(landing,/130 سؤالًا فريدًا/);assert.equal((landing.match(/class="ac-module"/g)||[]).length,13);assert.match(landing,/role="progressbar"/);
 for(const l of ACADEMY_LESSONS){const html=acRender([],{page:'lesson',id:l.id});assert.match(html,/role="img"/);assert.match(html,/ac-article/);assert.match(html,/المصادر والمراجعة/);assert.match(html,/data-action="academyRead"/);assert.equal((html.match(/class="ac-section-no"/g)||[]).length,4);}
 for(const m of ACADEMY_MODULES){const html=acRender([],{page:'module',id:m.id});assert.equal((html.match(/class="ac-lessonrow"/g)||[]).length,3);assert.match(html,/اختبار المسار/);}
 for(const page of ['saved','glossary','flash','lab','certificate','quiz','search'])assert.match(acRender([],{page,id:'final',query:'أبيدوس'}),/class="ac-shell"/);
 assert.doesNotMatch(acRender([],{page:'certificate'},'<script>'),/id="academy-certificate"/);
});
test('standalone interactive lesson and quiz navigation persists progress on reload and retains earlier account data',async()=>{
 const html=await readFile(new URL('../ORLINE_Demo.html',import.meta.url),'utf8');const js=html.match(/<script type="module">([\s\S]*)<\/script>/)[1];
 const storage=new Map();const prior=enterpriseState(T);prior.version='0.7.0';prior.profile.name='اسم محفوظ';storage.set('orline-demo-v2',JSON.stringify(prior));
 const app={innerHTML:''},modal={addEventListener(){},showModal(){},close(){}},toast={classList:{add(){},remove(){}}};
 const make=()=>vm.createContext({document:{querySelector:s=>s==='#app'?app:s==='#modal'?modal:toast,addEventListener(){}},crypto:webcrypto,Intl,Date,Number,Math,BigInt,JSON,structuredClone,console,setTimeout,clearTimeout,setInterval,clearInterval,location:{protocol:'file:'},navigator:{},window:{scrollTo(){}},localStorage:{getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)}});
 let ctx=make();vm.runInContext(js,ctx);assert.match(app.innerHTML,/ac-home-promo/);vm.runInContext("go('academy');acMove('lesson','origins-1')",ctx);assert.match(app.innerHTML,/كيف نشأ الذهب/);await vm.runInContext("actions.academyRead({dataset:{id:'origins-1'}})",ctx);assert.match(app.innerHTML,/data-form="academyQuiz"/);await vm.runInContext("act('academyQuiz',{target:'origins-1',contentVersion:ACADEMY_CONTENT_VERSION,choices:Object.fromEntries(acQuiz('origins-1').questions.map(q=>[q.id,q.correct]))})",ctx);vm.runInContext("acMove('result','origins-1')",ctx);assert.match(app.innerHTML,/3 \/ 3 إجابات صحيحة/);
 ctx=make();vm.runInContext(js,ctx);vm.runInContext("go('academy')",ctx);assert.match(app.innerHTML,/1<small> \/ 39/);assert.equal(vm.runInContext('state.profile.name',ctx),'اسم محفوظ');
});
test('direct #academy route loads, unavailable browser storage is clearly disclosed',async()=>{
 const html=await readFile(new URL('../ORLINE_Demo.html',import.meta.url),'utf8'),js=html.match(/<script type="module">([\s\S]*)<\/script>/)[1];
 const app={innerHTML:''},modal={addEventListener(){},showModal(){},close(){}};
 const ctx=vm.createContext({document:{querySelector:s=>s==='#app'?app:modal,addEventListener(){}},crypto:webcrypto,Intl,Date,Number,Math,BigInt,JSON,structuredClone,console,setTimeout,clearTimeout,setInterval,clearInterval,location:{protocol:'file:',hash:'#academy'},navigator:{},window:{scrollTo(){}},localStorage:{getItem(){throw Error('disabled')},setItem(){throw Error('disabled')}}});
 vm.runInContext(js,ctx);assert.match(app.innerHTML,/حفظ البيانات محليًا غير متاح/);assert.match(app.innerHTML,/منهج الأكاديمية/);
});
