import {DatabaseSync} from 'node:sqlite';
import {existsSync} from 'node:fs';
import path from 'node:path';
const [source,destination]=process.argv.slice(2);
if(!source||!destination||!existsSync(source)||existsSync(destination)||path.resolve(source)===path.resolve(destination)){
 console.error('Usage: node scripts/backup.mjs existing.sqlite new-backup.sqlite (destination must not exist)');process.exit(1);
}
const db=new DatabaseSync(source);
try {db.prepare('VACUUM INTO ?').run(path.resolve(destination));} finally {db.close();}
const backup=new DatabaseSync(destination,{readOnly:true});
try{const result=backup.prepare('PRAGMA integrity_check').get();if(result.integrity_check!=='ok')throw Error('Integrity check failed');console.log('Verified SQLite backup created; no source data modified.');}finally{backup.close();}
