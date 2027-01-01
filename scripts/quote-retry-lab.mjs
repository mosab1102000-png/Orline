// Synthetic UI regression for PR #14: the server commits a reservation, its HTTP response is lost,
// the customer reconnects and submits the same reservation again. Expected: the same requestId is sent,
// exactly one quote and one reserved unit. Temporary SQLite data only; prints JSON evidence.
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)('playwright');
const shot=process.argv[2]||'';
const dir=await mkdtemp(join(tmpdir(),'orl-retry-')),pw='Retry-Lab-Only-2026';
const env={...process.env,HOST:'127.0.0.1',PORT:'0',ORLINE_DB:join(dir,'lab.sqlite'),ORLINE_TEAM_PASSWORD:pw};
for(const k of ['ORLINE_TLS_CERT','ORLINE_TLS_KEY','ORLINE_SECURE_COOKIE','ORLINE_XAU_FILE','ORLINE_FX_FILE'])delete env[k];
const child=spawn(process.execPath,['src/server.mjs'],{cwd:new URL('../',import.meta.url),env,stdio:['ignore','pipe','pipe']});
const out={scenario:'quote response lost after server commit, then UI retry',steps:[]},step=(name,ok,detail)=>{out.steps.push({name,ok,...(detail?{detail}:{})});if(!ok)out.failed=true};
let browser;
try{
 const base=await new Promise((res,rej)=>{let log='';const to=setTimeout(()=>rej(Error(log)),15000);child.stdout.on('data',b=>{log+=b;const m=log.match(/http:\/\/127\.0\.0\.1:(\d+)/);if(m){clearTimeout(to);res('http://127.0.0.1:'+m[1])}})});
 browser=await chromium.launch();const ctx=await browser.newContext({viewport:{width:420,height:900}}),page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 step('team login (customer-a)',(await ctx.request.post(base+'/api/team/login',{data:{id:'customer-a',password:pw}})).ok());
 const avail=async()=>(await (await ctx.request.get(base+'/api/team/state')).json()).state.catalog.find(x=>x.id==='bar5').available;
 const start=await avail();
 const sent=[];let dropped=false;
 await page.route('**/api/team/action',async route=>{const body=JSON.parse(route.request().postData()||'{}');
  if(body.action==='quote'){sent.push(body.payload.requestId);
   if(!dropped){dropped=true;await route.fetch();await route.abort('connectionreset');return;}}// server committed; client never sees the answer
  await route.continue();});
 const click=sel=>page.evaluate(s=>document.querySelector(s).click(),sel);
 const reserveBar5=async()=>{await page.waitForSelector('[data-nav="gold"]',{state:'attached',timeout:20000});await click('[data-nav="gold"]');
  await page.waitForSelector('[data-action="product"][data-id="bar5"]',{state:'attached'});await click('[data-action="product"][data-id="bar5"]');
  await page.waitForSelector('form[data-form="quote"] button',{state:'attached'});await click('form[data-form="quote"] button');};
 await page.goto(base);await page.waitForFunction(()=>document.body.innerText.includes('حسابي')||document.querySelector('[data-nav]'),{timeout:20000});
 step('app opened in team mode',await page.evaluate(async()=>(await fetch('./api/team/me')).ok));
 await reserveBar5();
 await page.waitForSelector('[data-action="retry"]',{state:'attached',timeout:15000});
 step('lost response shows the reconnect screen (ambiguous, not a false success)',true,await page.evaluate(()=>document.querySelector('.card h3')?.textContent||''));
 step('pending requestId kept in storage while outcome unknown',await page.evaluate(()=>Object.keys(JSON.parse(localStorage.getItem('orline.pendingRequests')||'{}')).length===1));
 await click('[data-action="retry"]');
 await reserveBar5();
 await page.waitForSelector('#countdown',{timeout:15000});
 step('retry shows the reservation',true);
 if(shot)await page.screenshot({path:shot});
 const st=(await (await ctx.request.get(base+'/api/team/state')).json()).state,mine=st.quotes.filter(q=>q.requestId===sent[0]);
 step('same requestId sent on both attempts',sent.length===2&&sent[0]===sent[1],sent);
 step('exactly one quote for that requestId',mine.length===1,mine.length);
 step('exactly one unit reserved',(await avail())===start-1,{start,now:await avail()});
 step('pending requestId cleared after terminal outcome',await page.evaluate(()=>Object.keys(JSON.parse(localStorage.getItem('orline.pendingRequests')||'{}')).length===0));
 step('no page errors',errors.length===0,errors);
}catch(e){out.failed=true;out.error=e.message}
finally{await browser?.close();child.kill();if(child.exitCode===null)await new Promise(r=>child.once('exit',r));await rm(dir,{recursive:true,force:true})}
out.result=out.failed?'FAIL':'PASS';console.log(JSON.stringify(out,null,1));process.exitCode=out.failed?1:0;
