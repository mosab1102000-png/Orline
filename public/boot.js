/* ORLINE startup guard.
 * Classic (non-module) script loaded before app.js. The app's own error
 * handling only exists once the module graph has loaded and run, so this
 * guard covers what happens before that: a module that fails to download,
 * a module that throws or cannot be parsed, a browser without module
 * support, or a load that never finishes. In each case the splash is
 * replaced by a clear Arabic message and a retry button.
 * Written in ES5 on purpose so that it still runs where app.js cannot.
 * app.js calls ORLINE_BOOT.ready() once its modules have been evaluated. */
(function(){
 'use strict';
 var w=window,d=document,ready=false,shown=false,timer=null;
 var WAIT=typeof w.ORLINE_BOOT_TIMEOUT_MS==='number'?w.ORLINE_BOOT_TIMEOUT_MS:15000;
 var TEXT={
  load:['تعذر تحميل ملفات التطبيق','تحقق من الاتصال بالشبكة ثم أعد المحاولة. لم تُنفذ أي عملية ولم تتغير بياناتك.'],
  script:['تعذر تشغيل واجهة ORLINE','قد تكون ملفات التطبيق غير مكتملة أو المتصفح لا يدعم بعض مكوناتها. أعد المحاولة، وإذا تكررت المشكلة حدّث المتصفح أو نظام الجهاز.'],
  timeout:['التحميل يستغرق وقتًا أطول من المعتاد','قد يكون الاتصال بطيئًا أو متوقفًا. أعد المحاولة بعد التأكد من الشبكة.'],
  unsupported:['هذا المتصفح لا يدعم تشغيل ORLINE','استخدم إصدارًا حديثًا من Safari أو Chrome ثم افتح الصفحة مرة أخرى.'],
  init:['تعذر تشغيل ORLINE','حدث خطأ أثناء تجهيز التجربة. أعد المحاولة.']
 };
 function base(u){u=String(u||'');var q=u.split(/[?#]/)[0];return q.slice(q.lastIndexOf('/')+1);}
 function el(tag,cls,text){var e=d.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e;}
 function render(kind,detail){
  var app=d.getElementById('app');if(!app)return false;
  var t=TEXT[kind]||TEXT.script;
  var main=el('main','main');main.setAttribute('role','alert');main.style.maxWidth='620px';main.style.margin='32px auto';
  var hero=el('div','hero-brand');hero.appendChild(el('h2',null,'ORLINE'));hero.appendChild(el('p',null,'تعذر إكمال فتح التطبيق'));
  var card=el('div','card');card.appendChild(el('h3',null,t[0]));card.appendChild(el('p',null,t[1]));
  var b=el('button','btn gold full','إعادة المحاولة');b.type='button';b.id='orline-boot-retry';
  b.addEventListener('click',function(){b.disabled=true;b.textContent='جارٍ إعادة التحميل...';w.location.reload();});
  card.appendChild(b);
  if(detail)card.appendChild(el('p','smalltext','مرجع فني: '+String(detail).slice(0,120)));
  while(app.firstChild)app.removeChild(app.firstChild);
  main.appendChild(hero);main.appendChild(card);app.appendChild(main);
  try{b.focus();}catch(e){}
  return true;
 }
 function show(kind,detail,force){
  if(shown||(ready&&!force))return;
  if(d.readyState==='loading'){d.addEventListener('DOMContentLoaded',function(){show(kind,detail,force);});return;}
  if(timer){clearTimeout(timer);timer=null;}
  shown=render(kind,detail);
 }
 // Resource errors (script/link) do not bubble: listen in the capture phase.
 w.addEventListener('error',function(e){
  if(ready)return;
  var t=e&&e.target;
  if(t&&t!==w&&t.tagName){if(String(t.tagName).toUpperCase()==='SCRIPT')show('load',base(t.src)||'script');return;}
  show('script',e&&e.filename?base(e.filename)+(e.lineno?':'+e.lineno:''):'');
 },true);
 w.addEventListener('unhandledrejection',function(){if(!ready)show('script','');});
 if(!('noModule' in d.createElement('script')))show('unsupported','');
 else timer=setTimeout(function(){if(!ready)show('timeout','');},WAIT);
 w.ORLINE_BOOT={
  ready:function(){ready=true;if(timer){clearTimeout(timer);timer=null;}},
  fail:function(detail){show('init',detail,true);},
  get state(){return shown?'failed':ready?'ready':'waiting';}
 };
})();
