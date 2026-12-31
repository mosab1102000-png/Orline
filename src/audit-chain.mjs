// Tamper-evident hash chain for committed lab actions. Not immutable storage or a production attestation.
import {createHash} from 'node:crypto';
const sha=x=>createHash('sha256').update(x).digest('hex');
const zero='0'.repeat(64);
const eventHash=r=>sha(JSON.stringify([r.stream,r.seq,r.at,r.actor,r.role,r.action,r.state_digest,r.prev_hash]));
export function createAuditChain(db){
 db.exec(`CREATE TABLE IF NOT EXISTS audit_chain(stream TEXT NOT NULL,seq INTEGER NOT NULL,at INTEGER NOT NULL,actor TEXT NOT NULL,role TEXT NOT NULL,action TEXT NOT NULL,state_digest TEXT NOT NULL,prev_hash TEXT NOT NULL,event_hash TEXT NOT NULL,PRIMARY KEY(stream,seq));`);
 const rows=db.prepare('SELECT * FROM audit_chain WHERE stream=? ORDER BY seq');
 const insert=db.prepare('INSERT INTO audit_chain VALUES(?,?,?,?,?,?,?,?,?)');
 function verify(stream){
  let prev=zero,seq=0;
  for(const r of rows.all(stream)){seq++;if(r.seq!==seq||r.prev_hash!==prev||eventHash(r)!==r.event_hash)return {ok:false,count:seq-1,head:prev,firstMismatch:seq,scope:'COMMITTED_LAB_ACTIONS'};prev=r.event_hash;}
  return {ok:true,count:seq,head:prev,firstMismatch:null,scope:'COMMITTED_LAB_ACTIONS'};
 }
 function append(stream,{at,actor,role,action,state}){
  const current=verify(stream);if(!current.ok)throw Error('سلسلة مراجعة المعمل غير مطابقة؛ يلزم تحقيق مستقل');
  const r={stream,seq:current.count+1,at,actor:String(actor).slice(0,80),role:String(role).slice(0,32),action:String(action).slice(0,80),state_digest:sha(JSON.stringify(state)),prev_hash:current.head};
  r.event_hash=eventHash(r);insert.run(r.stream,r.seq,r.at,r.actor,r.role,r.action,r.state_digest,r.prev_hash,r.event_hash);return {seq:r.seq,head:r.event_hash};
 }
 return {verify,append};
}
