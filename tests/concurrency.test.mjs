import test from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
// Contention on the single bar311 unit through real HTTP + SQLite, in one process and across two
// processes sharing the same database file. Temporary data only.
const pw='Concurrency-Tests-Only-2026';
function start(db){
 const env={...process.env,HOST:'127.0.0.1',PORT:'0',ORLINE_DB:db,ORLINE_TEAM_PASSWORD:pw};
 for(const k of ['ORLINE_TLS_CERT','ORLINE_TLS_KEY','ORLINE_SECURE_COOKIE','ORLINE_XAU_FILE','ORLINE_FX_FILE'])delete env[k];
 const child=spawn(process.execPath,['src/server.mjs'],{cwd:new URL('../',import.meta.url),env,stdio:['ignore','pipe','pipe']});
 return new Promise((resolve,reject)=>{let log='';const t=setTimeout(()=>reject(Error('start timeout '+log)),15000);
  child.stdout.on('data',b=>{log+=b;const m=log.match(/http:\/\/127\.0\.0\.1:(\d+)/);if(m){clearTimeout(t);resolve({child,base:'http://127.0.0.1:'+m[1]})}});
  child.once('exit',c=>{clearTimeout(t);reject(Error('exited '+c+' '+log))});});
}
async function req(base,path,cookie='',body){const r=await fetch(base+path,{method:body?'POST':'GET',headers:{...(cookie?{cookie}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});return {code:r.status,cookie:r.headers.get('set-cookie')?.split(';')[0],...await r.json()}}
const login=async(base,id)=>{const r=await req(base,'/api/team/login','',{id,password:pw});assert.equal(r.code,200,r.error);return r.cookie};
const stop=async c=>{c.kill();if(c.exitCode===null)await new Promise(r=>c.once('exit',r))};

async function contend(servers){
 const ids=['customer-a','customer-b','merchant-a'],calls=[];
 const cookies=await Promise.all(servers.flatMap(s=>ids.map(async id=>({base:s.base,cookie:await login(s.base,id)}))));
 for(let round=0;round<3;round++)for(const c of cookies)calls.push(c);
 const results=await Promise.all(calls.map(c=>req(c.base,'/api/team/action',c.cookie,{action:'quote',payload:{productId:'bar311',qty:1}})));
 const ok=results.filter(r=>r.code===200),refused=results.filter(r=>r.code!==200);
 assert.equal(ok.length,1,'exactly one reservation wins');
 for(const r of refused){assert.equal(r.code,400);assert.match(r.error,/الكمية غير متاحة/,'a loser sees the stock message, not a database error: '+r.error);}
 const inv=await login(servers[0].base,'inventory'),state=(await req(servers[0].base,'/api/team/state',inv)).state;
 assert.equal(state.catalog.find(x=>x.id==='bar311').available,0);
 return results.length;
}

test('parallel reservations of the only bar311 in one server: one wins, the rest get the stock message',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'orl-conc-'));const s=await start(join(dir,'lab.sqlite'));
 try{assert.equal(await contend([s]),9);}finally{await stop(s.child);await rm(dir,{recursive:true,force:true});}
});

test('two server processes on the same SQLite file: still one winner and no database-locked errors',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'orl-conc2-')),db=join(dir,'lab.sqlite');
 const a=await start(db),b=await start(db);
 try{assert.equal(await contend([a,b]),18);}finally{await stop(a.child);await stop(b.child);await rm(dir,{recursive:true,force:true});}
});
