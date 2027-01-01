import {ACADEMY_CONTENT_VERSION,ACADEMY_MODULES,ACADEMY_FINAL} from './academy-content.js';
// Educational state only; no points with financial value, asset claims, or payment side effects.
export const ACADEMY_LESSONS=ACADEMY_MODULES.flatMap(m=>m.lessons.map(l=>({...l,moduleId:m.id})));
export const ACADEMY_TERMS=ACADEMY_LESSONS.flatMap(l=>l.terms.map(([term,definition])=>({term,definition,lessonId:l.id})));
export function acLesson(id){return ACADEMY_LESSONS.find(l=>l.id===id)||null;}
export function acModule(id){return ACADEMY_MODULES.find(m=>m.id===id)||null;}
export function acQuiz(target){
 const l=acLesson(target);if(l)return {id:target,title:l.title,kind:'lesson',questions:l.questions,passCount:l.questions.length};
 if(typeof target!=='string')return null;
 const m=target.startsWith('module:')?acModule(target.slice(7)):null;
 if(m){const questions=m.lessons.flatMap(l=>[l.questions[0],l.questions[2]]);return {id:target,title:'اختبار مسار '+m.title,kind:'module',questions,passCount:Math.ceil(questions.length*.8)};}
 if(target==='final')return {id:'final',title:'اختبار التخرج الشامل',kind:'final',questions:ACADEMY_FINAL,passCount:Math.ceil(ACADEMY_FINAL.length*.8)};
 return null;
}
const acRequire=(v,msg)=>{if(!v)throw Error(msg)};
export function acGrade(target,choices){
 const q=acQuiz(target);acRequire(q,'اختبار غير موجود');acRequire(choices&&typeof choices==='object'&&!Array.isArray(choices),'الإجابات غير صالحة');
 const keys=Object.keys(choices);acRequire(keys.length===q.questions.length&&q.questions.every(x=>Object.hasOwn(choices,x.id)),'أجب عن كل الأسئلة مرة واحدة');
 const details=q.questions.map(x=>{const chosen=choices[x.id];acRequire(Number.isInteger(chosen)&&chosen>=0&&chosen<x.options.length,'اختيار غير صالح');return {questionId:x.id,chosen,correct:x.correct,ok:chosen===x.correct};});
 const score=details.filter(x=>x.ok).length;
 return {target,correct:score,total:details.length,percent:Math.round(score/details.length*100),passed:score>=q.passCount,details};
}
export function acRecord(records,id){return (records||[]).find(x=>x.contentVersion===ACADEMY_CONTENT_VERSION&&x.target===id)||null;}
export function acSummary(records){
 const read=ACADEMY_LESSONS.filter(l=>acRecord(records,l.id)?.readAt!=null).length;
 const passed=ACADEMY_LESSONS.filter(l=>acRecord(records,l.id)?.passedAt!=null).length;
 const modules=ACADEMY_MODULES.filter(m=>acRecord(records,'module:'+m.id)?.passedAt!=null).length;
 const final=acRecord(records,'final');
 const eligible=passed===ACADEMY_LESSONS.length&&modules===ACADEMY_MODULES.length;
 return {read,passed,modules,total:ACADEMY_LESSONS.length,moduleCount:ACADEMY_MODULES.length,percent:Math.round(passed/ACADEMY_LESSONS.length*100),finalUnlocked:eligible,certified:eligible&&final?.passedAt!=null,certificateAt:eligible?final?.passedAt??null:null,bookmarks:(records||[]).filter(x=>x.contentVersion===ACADEMY_CONTENT_VERSION&&x.bookmarked&&acLesson(x.target)).length};
}
export function acEligible(records,target){const q=acQuiz(target);if(!q)return false;
 if(q.kind==='lesson')return acRecord(records,target)?.readAt!=null;
 if(q.kind==='module')return acModule(target.slice(7)).lessons.every(l=>acRecord(records,l.id)?.passedAt!=null);
 return acSummary(records).finalUnlocked;
}
export function acProgressAction(s,action,p,now,actor){
 s.academyProgress??=[];const records=s.academyProgress.filter(x=>x.ownerId===actor.id);
 const target=p.target;acRequire(typeof target==='string'&&target.length<=80,'معرف غير صالح');acRequire(p.contentVersion===ACADEMY_CONTENT_VERSION,'تغير إصدار المنهج؛ أعد فتح الدرس أو الاختبار');
 let result=null;if(action==='academyQuiz'){acRequire(acEligible(records,target),'أكمل المتطلبات السابقة أولًا');result=acGrade(target,p.choices);}
 else{acRequire(['academyRead','academyBookmark'].includes(action)&&acLesson(target),'درس غير موجود');if(action==='academyBookmark')acRequire(typeof p.bookmarked==='boolean','حالة الحفظ غير صالحة');}
 let row=acRecord(records,target);
 if(!row){row={ownerId:actor.id,target,contentVersion:ACADEMY_CONTENT_VERSION,readAt:null,bookmarked:false,attempts:0,bestCorrect:0,passedAt:null,lastAt:null,last:null};s.academyProgress.push(row);}
 if(action==='academyRead')row.readAt??=now;
 if(action==='academyBookmark')row.bookmarked=p.bookmarked;
 if(result){row.attempts=Math.min(1000000,row.attempts+1);row.bestCorrect=Math.max(row.bestCorrect,result.correct);row.lastAt=now;row.last=result;if(result.passed)row.passedAt??=now;}
 return result||{target,ok:true};
}
export function acSearch(q,lessons=ACADEMY_LESSONS){
 const normalize=v=>String(v??'').normalize('NFKC').toLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g,'').replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه').replace(/[ؤئ]/g,'ء');
 const words=normalize(q).trim().split(/\s+/).filter(Boolean).slice(0,12);
 return lessons.filter(l=>{const text=normalize([l.title,l.objective,acModule(l.moduleId)?.title,...l.sections.flat(),...l.terms.flat()].join(' '));return words.every(w=>text.includes(w));});
}
const acNumber=(v,label,min,max)=>{acRequire(v!==null&&v!==undefined&&String(v).trim()!=='',label+' مطلوب');const n=Number(v);acRequire(Number.isFinite(n)&&n>=min&&n<=max,label+' خارج النطاق');return n;};
const acRound=(v,n=2)=>Math.round(v*10**n)/10**n;
export const ACADEMY_LABS=[
 {id:'fine',title:'معمل الوزن والعيار',desc:'احسب الذهب الخالص من الوزن المعدني، لا الغلاف والأحجار.',fields:[['gross','الوزن الكلي (جم)',12,0.001,1e6,0.001],['other','مكونات غير ذهبية (جم)',2,0,1e6,0.001],['karat','العيار (من 24)',21,0.01,24,0.01]]},
 {id:'fx',title:'معمل الأونصة وسعر الصرف',desc:'تحويل حسابي دون API أو سعر حي أو عرض شراء.',fields:[['ounce','دولار/أونصة تروي',2000,0.01,1e7,0.01],['fx','جنيه/دولار',50,0.01,1e6,0.01],['karat','العيار',21,0.01,24,0.01]]},
 {id:'quote',title:'معمل إجمالي الفاتورة',desc:'قيمة مرجعية + مصنعية القطعة + رسوم افتراضية؛ لا يحدد الضرائب الحالية.',fields:[['weight','وزن المعدن (جم)',10,0.001,1e6,0.001],['karat','العيار',21,0.01,24,0.01],['ref','سعر مرجع الجرام الخالص (ج.م)',5000,0.01,1e7,0.01],['premium','مصنعية للقطعة كلها (ج.م)',1500,0,1e9,0.01],['fees','رسوم غير مدرجة (ج.م)',250,0,1e9,0.01]]},
 {id:'outcome',title:'معمل الربح والخسارة',desc:'صافي بيع ناقص التكلفة، وسيناريوهات ±10% لسعر البيع قبل رسوم ثابتة.',fields:[['paid','إجمالي تكلفة الاقتناء (ج.م)',50000,0.01,1e10,0.01],['sale','قيمة بيع قبل رسوم إضافية (ج.م)',48000,0,1e10,0.01],['fees','رسوم بيع غير مدرجة (ج.م)',500,0,1e10,0.01]]},
 {id:'coverage',title:'معمل الغطاء والسيولة',desc:'اختبار كمي مستقل، ليس إثبات احتياطي أو ملكية أو ترخيصًا.',fields:[['gold','ذهب مؤهل غير مرهون (جم)',1050,0,1e9,0.001],['obligation','التزامات ذهبية (جم)',1000,0.001,1e9,0.001],['cash','نقد حر بعد الالتزامات والاحتياطي (ج.م)',200000,0,1e12,0.01],['payout','طلبات صرف إضافية متوقعة (ج.م)',300000,0,1e12,0.01]]}
];
export function acCalculate(id,input){
 const lab=ACADEMY_LABS.find(x=>x.id===id);acRequire(lab,'معمل غير موجود');const v=Object.fromEntries(lab.fields.map(([key,label,_,min,max])=>[key,acNumber(input[key],label,min,max)]));
 if(id==='fine'){acRequire(v.other<v.gross,'المكونات غير الذهبية يجب أن تكون أقل من الوزن الكلي');return [['وزن المعدن',acRound(v.gross-v.other,6),'جم'],['الذهب الخالص النظري',acRound((v.gross-v.other)*v.karat/24,6),'جم'],['النقاء النظري',acRound(v.karat/24*100,4),'%']];}
 if(id==='fx'){const g=v.ounce/31.1034768*v.fx;return [['الجرام الخالص المرجعي',acRound(g),'ج.م'],['الجرام بالعيار المختار',acRound(g*v.karat/24),'ج.م']];}
 if(id==='quote'){const fine=v.weight*v.karat/24,metal=fine*v.ref,total=metal+v.premium+v.fees;return [['الذهب الخالص النظري',acRound(fine,6),'جم'],['مرجع المعدن',acRound(metal),'ج.م'],['الإجمالي',acRound(total),'ج.م'],['التكلفة لكل جرام خالص',acRound(total/fine),'ج.م/جم']];}
 if(id==='outcome'){const diff=v.sale-v.fees-v.paid;return [['صافي متحصل البيع',acRound(v.sale-v.fees),'ج.م'],['الفرق الصافي',acRound(diff),'ج.م'],['العائد الاسمي على التكلفة',acRound(diff/v.paid*100),'%'],...[-.1,0,.1].map(c=>['نتيجة سيناريو '+(c>0?'+':'')+c*100+'%',acRound(v.sale*(1+c)-v.fees-v.paid),'ج.م'])];}
 return [['الغطاء المعدني الحسابي',acRound(v.gold/v.obligation*100),'%'],['فائض/عجز الذهب المؤهل',acRound(v.gold-v.obligation,3),'جم'],['فائض/عجز النقد الحر',acRound(v.cash-v.payout),'ج.م'],['عجز عند طلبات ×2',acRound(Math.max(0,2*v.payout-v.cash)),'ج.م']];
}
