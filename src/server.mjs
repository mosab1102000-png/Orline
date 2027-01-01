import http from 'node:http';
import https from 'node:https';
import {readFileSync} from 'node:fs';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import {randomUUID,randomBytes,scryptSync,timingSafeEqual,createHash} from 'node:crypto';
import {createAuditChain} from './audit-chain.mjs';
import {createVerificationLab} from './verification-lab.mjs';
import {readReference} from './reference-feed.mjs';
import {extractTrainingText} from './ocr.mjs';
import {VERSION} from '../public/core.js';
import {enterpriseState,operate,viewEnterprise,safeResult,verifyPassport,roleNames,ensureEnterprise} from '../public/enterprise.js';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'../public');
const db=new DatabaseSync(process.env.ORLINE_DB||'./orline-demo.sqlite');
// busy_timeout: a second process on the same file waits for the write lock (BEGIN IMMEDIATE) instead of failing with 'database is locked'.
db.exec(`PRAGMA journal_mode=WAL;
PRAGMA busy_timeout=5000;
CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY, state TEXT NOT NULL, updated INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS workspaces(id TEXT PRIMARY KEY, state TEXT NOT NULL, updated INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS accounts(id TEXT PRIMARY KEY, role TEXT NOT NULL, name TEXT NOT NULL, salt TEXT NOT NULL, password_hash TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS team_sessions(token_hash TEXT PRIMARY KEY, account_id TEXT NOT NULL, expires INTEGER NOT NULL);
`);
const verification=createVerificationLab(db);
const auditChain=createAuditChain(db);
const get=db.prepare('SELECT state FROM sessions WHERE id=?');
const save=db.prepare('INSERT INTO sessions VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET state=excluded.state,updated=excluded.updated');
const getWorkspace=db.prepare('SELECT state FROM workspaces WHERE id=?');
const saveWorkspace=db.prepare('INSERT INTO workspaces VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET state=excluded.state,updated=excluded.updated');
const getAccount=db.prepare('SELECT * FROM accounts WHERE id=?');
const createAccount=db.prepare('INSERT OR IGNORE INTO accounts VALUES(?,?,?,?,?)');
const hash=v=>createHash('sha256').update(v).digest('hex');
const passHash=(v,salt)=>scryptSync(v,salt,64).toString('hex');
const getSession=db.prepare('SELECT accounts.id,accounts.role,accounts.name,team_sessions.expires FROM team_sessions JOIN accounts ON accounts.id=team_sessions.account_id WHERE token_hash=?');
const addSession=db.prepare('INSERT INTO team_sessions VALUES(?,?,?)');
const removeSession=db.prepare('DELETE FROM team_sessions WHERE token_hash=?');
const teamAccounts=[
 ['customer-a','customer','عميل تدريبي أ'],['customer-b','customer','عميل تدريبي ب'],
 ['merchant-a','merchant','تاجر تدريبي'],['supplier-a','supplier','مورد تدريبي A'],['supplier-b','supplier','مورد تدريبي B'],['supplier-c','supplier','مورد تدريبي C'],
 ['cashier','cashier','كاشير الفرع'],['buyer','buyer','المشتريات'],['inventory','inventory','المخزون'],['finance','finance','المالية'],['manager','manager','الإدارة'],['compliance','compliance','الامتثال'],['auditor','auditor','المراجعة']
];
const host=process.env.HOST||'127.0.0.1',port=Number(process.env.PORT||8080);
const tlsCert=process.env.ORLINE_TLS_CERT,tlsKey=process.env.ORLINE_TLS_KEY;
if(Boolean(tlsCert)!==Boolean(tlsKey))throw Error('Configure both TLS certificate and key files');
const tlsEnabled=Boolean(tlsCert),secureCookie=tlsEnabled||process.env.ORLINE_SECURE_COOKIE==='1';
const loopback=['127.0.0.1','localhost','::1'].includes(host);
if(!loopback&&(!tlsEnabled||!process.env.ORLINE_TEAM_PASSWORD))throw Error('Non-loopback lab requires HTTPS and an explicit training password');
if(!loopback&&process.env.ORLINE_PRIVATE_LAB!=='1')throw Error('This demo is local-only by default. Configure a private lab, never public production.');
const teamPass=process.env.ORLINE_TEAM_PASSWORD||(loopback?'ORLINE-Training-2026':null);
const teamEnabled=Boolean(teamPass);
if(teamEnabled){
 if(teamPass.length<12)throw Error('ORLINE_TEAM_PASSWORD must be at least 12 characters');
 for(const [id,role,name] of teamAccounts){const salt=randomBytes(16).toString('hex');createAccount.run(id,role,name,salt,passHash(teamPass,salt))}
}
if(!getWorkspace.get('ORLINE'))saveWorkspace.run('ORLINE',JSON.stringify(enterpriseState()),Date.now());
const attempts=new Map();
const types={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.jpeg':'image/jpeg','.jpg':'image/jpeg','.svg':'image/svg+xml','.json':'application/json','.webmanifest':'application/manifest+json','.png':'image/png','.md':'text/plain; charset=utf-8'};
const send=(res,status,data)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});res.end(JSON.stringify(data))};
async function body(req){let s='';for await(const chunk of req){s+=chunk;if(s.length>1000000)throw Error('الطلب كبير');}return JSON.parse(s||'{}')}
function cookie(req,name){return(req.headers.cookie||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(name+'='))?.slice(name.length+1)||''}
function setCookie(res,name,value,age=''){res.setHeader('Set-Cookie',name+'='+value+'; Path=/; HttpOnly; SameSite=Strict'+(age?'; Max-Age='+age:'')+(secureCookie?'; Secure':''))}
function authenticated(req){const token=cookie(req,'orline_team');if(!/^[a-f0-9]{64}$/.test(token))return null;const account=getSession.get(hash(token));if(!account||account.expires<Date.now())return null;const {expires,...actor}=account;return actor}
function transact(fn){db.exec('BEGIN IMMEDIATE');try{const r=fn();db.exec('COMMIT');return r}catch(e){db.exec('ROLLBACK');throw e}}
const handler=async(req,res)=>{
 res.setHeader('X-Content-Type-Options','nosniff');res.setHeader('Referrer-Policy','no-referrer');
 res.setHeader('Content-Security-Policy',"default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
 try{
 const url=new URL(req.url,'http://localhost');
 if(url.pathname==='/api/market/reference'&&req.method==='GET')return send(res,200,await readReference());
 if(url.pathname==='/api/health')return send(res,200,{ok:true,mode:'DEMO',version:VERSION,teamEnabled,features:{payments:'SANDBOX_ONLY',notifications:'IN_APP_ONLY',identity:'TRAINING_ONLY',market:'REFERENCE_ONLY'}});
 if(url.pathname.startsWith('/api/')){
  if(req.method==='POST'&&req.headers['content-type']?.split(';')[0]!=='application/json')return send(res,415,{error:'JSON required'});
  if(req.method==='POST'&&req.headers.origin){const origin=new URL(req.headers.origin);if(origin.host!==req.headers.host||origin.protocol!==(secureCookie?'https:':'http:'))return send(res,403,{error:'Origin not allowed'});}
  const input=req.method==='POST'?await body(req):{};
  if(url.pathname==='/api/ocr'&&req.method==='POST'){try{return send(res,200,{text:await extractTrainingText(input.image),mode:'DEMO',language:'eng'});}catch(e){return send(res,400,{error:e.message})}}
  if(url.pathname.startsWith('/api/team/')){
   if(!teamEnabled)return send(res,503,{error:'معمل الفريق مغلق'});
   if(url.pathname==='/api/team/register'&&req.method==='POST'){
    const key=req.socket.remoteAddress||'local',time=Date.now();let a=attempts.get(key);if(!a||time-a.start>60000){a={start:time,count:0};attempts.set(key,a)}if(++a.count>15)return send(res,429,{error:'انتظر دقيقة قبل إعادة المحاولة'});
    const alias=String(input.alias||'').toLowerCase(),name=String(input.name||'').trim().slice(0,40),password=String(input.password||'');
    if(!/^[a-z0-9_-]{3,25}$/.test(alias)||!name||password.length<12||password.length>100)return send(res,400,{error:'اختر معرفًا لاتينيًا من 3–25 حرفًا وكلمة مرور من 12 حرفًا على الأقل'});
    const id='demo-user-'+alias;if(getAccount.get(id))return send(res,409,{error:'المعرف مستخدم'});
    const salt=randomBytes(16).toString('hex');createAccount.run(id,'customer',name,salt,passHash(password,salt));return send(res,201,{id,role:'customer',note:'حساب اختباري فقط'});
   }
   if(url.pathname==='/api/team/login'&&req.method==='POST'){
    const key=req.socket.remoteAddress||'local',time=Date.now();let a=attempts.get(key);if(!a||time-a.start>60000){a={start:time,count:0};attempts.set(key,a)}if(++a.count>15)return send(res,429,{error:'انتظر دقيقة قبل إعادة المحاولة'});
    const id=String(input.id||'').slice(0,60),password=String(input.password||'');if(password.length>200)return send(res,400,{error:'بيانات غير صالحة'});
    const account=getAccount.get(id);const salt=account?.salt||'00000000000000000000000000000000',computed=Buffer.from(passHash(password,salt),'hex'),expected=Buffer.from(account?.password_hash||'00'.repeat(64),'hex');
    if(!account||!timingSafeEqual(computed,expected))return send(res,401,{error:'بيانات الدخول غير صحيحة'});
    const token=randomBytes(32).toString('hex');addSession.run(hash(token),account.id,time+8*3600000);setCookie(res,'orline_team',token,'28800');
    const actor={id:account.id,role:account.role,name:account.name};return send(res,200,{actor,roleName:roleNames[actor.role]});
   }
   if(url.pathname==='/api/team/logout'&&req.method==='POST'){
    const t=cookie(req,'orline_team');if(/^[a-f0-9]{64}$/.test(t))removeSession.run(hash(t));setCookie(res,'orline_team','deleted','0');return send(res,200,{ok:true});
   }
   const actor=authenticated(req);if(!actor)return send(res,401,{error:'سجل الدخول أولاً'});
   if(url.pathname==='/api/team/verification'&&req.method==='GET'){
    const r=verification.state(actor);const {status,...payload}=r;return send(res,status,payload);
   }
   if(url.pathname==='/api/team/verification/start'&&req.method==='POST'){
    const r=transact(()=>verification.start(actor));const {status,...payload}=r;return send(res,status,payload);
   }
   if(url.pathname==='/api/team/verification/confirm'&&req.method==='POST'){
    const r=transact(()=>verification.confirm(actor,input.challengeId,input.code));const {status,...payload}=r;return send(res,status,payload);
   }
   if(url.pathname==='/api/team/audit-chain'&&req.method==='GET'){
    if(!['manager','finance','auditor'].includes(actor.role))return send(res,403,{error:'تقرير السلسلة متاح للمراجعين والإدارة فقط'});
    return send(res,200,{audit:auditChain.verify('TEAM:ORLINE'),note:'سلسلة تجريبية للأعمال المعتمدة منذ إنشاء السجل؛ لا إثبات خارجي أو تخزين غير قابل للتعديل'});
   }
   if(url.pathname==='/api/team/me'&&req.method==='GET')return send(res,200,{actor,roleName:roleNames[actor.role]});
   if(url.pathname==='/api/team/passport'&&req.method==='GET'){const st=JSON.parse(getWorkspace.get('ORLINE').state);return send(res,200,{passport:verifyPassport(st,url.searchParams.get('id')||'')});}
   try{
    const out=transact(()=>{
     const state=ensureEnterprise(JSON.parse(getWorkspace.get('ORLINE').state));let result=null;
     if(url.pathname==='/api/team/state'&&req.method==='GET'){}
     else if(url.pathname==='/api/team/action'&&req.method==='POST'){
      if(input.action==='profile'){
       const name=String(input.payload?.name||'').trim().slice(0,40);if(!name)throw Error('اسم غير صالح');db.prepare('UPDATE accounts SET name=? WHERE id=?').run(name,actor.id);actor.name=name;result={ok:true};
      }else{
        if(input.action==='posQuote'){const customer=getAccount.get(String(input.payload?.customerId||''));if(!customer||!['customer','merchant'].includes(customer.role))throw Error('حساب العميل التدريبي غير موجود');}
        result=operate(state,input.action,input.payload||{},Date.now(),actor);
       }
     }else throw Error('المسار غير موجود');
     const stOut=viewEnterprise(state,actor);if(url.pathname==='/api/team/action'&&req.method==='POST')auditChain.append('TEAM:ORLINE',{at:Date.now(),actor:actor.id,role:actor.role,action:input.action,state});saveWorkspace.run('ORLINE',JSON.stringify(state),Date.now());return {state:stOut,result:safeResult(result,actor),mode:'DEMO'};
    });return send(res,200,out)
   }catch(e){return send(res,400,{error:e.message})}
  }
  let id=cookie(req,'orline_demo');if(!/^[a-f0-9-]{36}$/.test(id)||!get.get(id)){id=randomUUID();save.run(id,JSON.stringify(enterpriseState()),Date.now());setCookie(res,'orline_demo',id);}
  try{
   const out=transact(()=>{
    const state=ensureEnterprise(JSON.parse(get.get(id).state));let result=null;
    if(url.pathname==='/api/state'&&req.method==='GET'){}
    else if(url.pathname==='/api/action'&&req.method==='POST')result=operate(state,input.action,input.payload||{});
    else throw Error('غير موجود');
    const stateOut=viewEnterprise(state);if(url.pathname==='/api/action'&&req.method==='POST')auditChain.append('DEMO:'+id,{at:Date.now(),actor:'demo',role:'demo',action:input.action,state});save.run(id,JSON.stringify(state),Date.now());return {state:stateOut,result,mode:'DEMO'};
   });return send(res,200,out);
  }catch(e){return send(res,400,{error:e.message});}
 }
 if(req.method!=='GET'&&req.method!=='HEAD')return send(res,405,{error:'Method not allowed'});
 const file=path.resolve(root,'.'+(url.pathname==='/'?'/index.html':decodeURIComponent(url.pathname)));
 if(!file.startsWith(root+path.sep))return send(res,403,{error:'Forbidden'});
 const bytes=await fs.readFile(file);res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-cache'});res.end(req.method==='HEAD'?undefined:bytes);
 }catch(e){if(!res.headersSent)send(res,e.code==='ENOENT'?404:400,{error:e.code==='ENOENT'?'غير موجود':'تعذر تنفيذ الطلب'});}
};
const server=tlsEnabled?https.createServer({cert:readFileSync(tlsCert),key:readFileSync(tlsKey),minVersion:'TLSv1.2'},handler):http.createServer(handler);
server.requestTimeout=15000;server.headersTimeout=10000;
server.listen(port,host,()=>console.log('ORLINE DEMO '+VERSION+': '+(tlsEnabled?'https':'http')+'://'+host+':'+server.address().port));
