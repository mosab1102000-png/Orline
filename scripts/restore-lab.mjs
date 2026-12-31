import {acQuiz} from '../public/academy-engine.js';
// Disposable full-state backup and restore drill, no real data and no overwrite.
import {spawn,spawnSync} from 'node:child_process';
import {mkdtemp,rm,copyFile,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {constants} from 'node:fs';
import {performance} from 'node:perf_hooks';
import assert from 'node:assert/strict';
const dir=await mkdtemp(join(tmpdir(),'orline-restore-')),output=process.argv[2];let child,base,cookie;
async function launch(db){
 const env={...process.env,HOST:'127.0.0.1',PORT:'0',ORLINE_DB:db,ORLINE_TEAM_PASSWORD:'Restore-Training-Only-2026'};for(const k of ['ORLINE_TLS_CERT','ORLINE_TLS_KEY','ORLINE_SECURE_COOKIE'])delete env[k];
 child=spawn(process.execPath,['src/server.mjs'],{cwd:new URL('../',import.meta.url),env,stdio:['ignore','pipe','pipe']});
 base=await new Promise((resolve,reject)=>{let log='';const timer=setTimeout(()=>reject(Error('Startup timeout')),10000);child.stdout.on('data',b=>{log+=b;const m=log.match(/http:\/\/127\.0\.0\.1:\d+/);if(m){clearTimeout(timer);resolve(m[0])}});child.once('exit',()=>{clearTimeout(timer);reject(Error('Child exited'))})});
}
async function stop(){if(child&&child.exitCode===null){child.kill();await new Promise(r=>child.once('exit',r))}}
async function req(path,payload){const res=await fetch(base+path,{method:payload?'POST':'GET',headers:{...(cookie?{cookie}:{}),...(payload?{'Content-Type':'application/json'}:{})},body:payload?JSON.stringify(payload):undefined});assert.equal(res.status,200);const c=res.headers.get('set-cookie');if(c)cookie=c.split(';')[0];return await res.json()}
const act=(action,payload)=>req('/api/action',{action,payload});
try{
 const src=join(dir,'source.sqlite'),bak=join(dir,'backup.sqlite'),restored=join(dir,'restored.sqlite');
 await launch(src);await req('/api/state');const q=(await act('quote',{productId:'bar5',qty:1})).result,p=(await act('paymentStart',{quoteId:q.id})).result;
 const paid=await act('paymentConfirm',{id:p.id,outcome:'APPROVE'});await act('deliverDemo',{orderId:paid.result.orderId});await act('academyRead',{target:'origins-1',contentVersion:1});await act('academyQuiz',{target:'origins-1',contentVersion:1,choices:Object.fromEntries(acQuiz('origins-1').questions.map(q=>[q.id,q.correct]))});await act('academyBookmark',{target:'origins-1',contentVersion:1,bookmarked:true});const before=(await req('/api/state')).state;
 const started=performance.now(),r=spawnSync(process.execPath,['scripts/backup.mjs',src,bak],{cwd:new URL('../',import.meta.url),encoding:'utf8'});assert.equal(r.status,0,r.stderr);const backupMs=performance.now()-started;
 await stop();const resume=performance.now();await copyFile(bak,restored,constants.COPYFILE_EXCL);await launch(restored);
 const after=(await req('/api/state')).state;
 assert.deepEqual(after.academyProgress,before.academyProgress);assert.equal(after.academyProgress[0].last.passed,true);assert.equal(after.orders[0].id,before.orders[0].id);assert.equal(after.portfolio[0].passport,before.portfolio[0].passport);assert.equal(after.paymentIntents[0].status,'PAID');assert.equal(after.cash,before.cash);assert.ok(after.integrity.ok);assert.equal(after.reconciliation.cashVariance,0);
 const result={environment:'DISPOSABLE_LOCAL_DRILL',status:'PASSED',backupMs:+backupMs.toFixed(1),restoreAndStartupMs:+(performance.now()-resume).toFixed(1),verified:['order','payment intent','portfolio/passport','cash','ledger reconciliation','session continuity','academy progress and bookmark'],note:'Not a production RTO/RPO guarantee, no real data.'};
 console.log(JSON.stringify(result,null,2));if(output)await writeFile(output,JSON.stringify(result,null,2)+'\n',{flag:'wx'});
}finally{await stop();await rm(dir,{recursive:true,force:true});}
