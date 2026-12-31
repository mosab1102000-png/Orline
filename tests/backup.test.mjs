import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {spawnSync} from 'node:child_process';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
test('SQLite backup is a consistent new copy and does not overwrite an existing backup',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'orl-backup-')),dbPath=join(dir,'source.sqlite'),bak=join(dir,'backup.sqlite');
 try{const db=new DatabaseSync(dbPath);db.exec("CREATE TABLE test(v TEXT); INSERT INTO test VALUES('demo');");db.close();
 const run=()=>spawnSync(process.execPath,['scripts/backup.mjs',dbPath,bak],{cwd:new URL('../',import.meta.url)});
 const r=run();assert.equal(r.status,0,r.stderr.toString());assert.notEqual(run().status,0);
 const restored=new DatabaseSync(bak,{readOnly:true});assert.equal(restored.prepare('SELECT v FROM test').get().v,'demo');restored.close();
 }finally{await rm(dir,{recursive:true,force:true})}
});
