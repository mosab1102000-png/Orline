// A local training channel, NOT proof of identity, SMS, or a second authentication factor.
import {randomBytes,randomInt,createHmac,timingSafeEqual} from 'node:crypto';
export function createVerificationLab(db,{clock=()=>Date.now(),codeFactory=()=>String(randomInt(0,1000000)).padStart(6,'0')}={}){
 const key=randomBytes(32); // pending challenges intentionally invalidated on process restart
 db.exec(`CREATE TABLE IF NOT EXISTS verification_lab(
 account_id TEXT PRIMARY KEY, challenge_id TEXT NOT NULL, digest TEXT NOT NULL,
 issued INTEGER NOT NULL, expires INTEGER NOT NULL, attempts INTEGER NOT NULL,
 verified_at INTEGER, status TEXT NOT NULL, window_start INTEGER NOT NULL, sent INTEGER NOT NULL);
 UPDATE verification_lab SET status='EXPIRED', digest='' WHERE status='PENDING';`);
 const get=db.prepare('SELECT * FROM verification_lab WHERE account_id=?');
 const upsert=db.prepare(`INSERT INTO verification_lab VALUES(?,?,?,?,?,?,?,?,?,?)
 ON CONFLICT(account_id) DO UPDATE SET challenge_id=excluded.challenge_id,digest=excluded.digest,issued=excluded.issued,expires=excluded.expires,attempts=excluded.attempts,verified_at=excluded.verified_at,status=excluded.status,window_start=excluded.window_start,sent=excluded.sent`);
 const update=db.prepare('UPDATE verification_lab SET attempts=?, status=?, verified_at=?, digest=? WHERE account_id=?');
 const digest=(id,challenge,code)=>createHmac('sha256',key).update(JSON.stringify([id,challenge,code])).digest('hex');
 function allowed(actor){return actor&&['customer','merchant'].includes(actor.role);}
 function state(actor){
  if(!allowed(actor))return {status:403,error:'التمرين متاح لحسابات العملاء والتجار فقط'};
  const r=get.get(actor.id),now=clock();if(!r)return {status:200,verification:{status:'NOT_STARTED',simulation:true}};
  if(r.status==='PENDING'&&now>=r.expires){update.run(r.attempts,'EXPIRED',null,'',actor.id);r.status='EXPIRED';}
  return {status:200,verification:{status:r.status,challengeId:r.status==='PENDING'?r.challenge_id:null,expiresAt:r.expires,attemptsRemaining:Math.max(0,5-r.attempts),verifiedAt:r.verified_at,simulation:true}};
 }
 function start(actor){
  if(!allowed(actor))return {status:403,error:'الدور غير متاح'};
  const now=clock(),r=get.get(actor.id);
  if(r?.status==='VERIFIED_DEMO')return state(actor);
  if(r&&now-r.issued<30000)return {status:429,error:'انتظر 30 ثانية قبل إنشاء رمز جديد'};
  const validWindow=r&&now-r.window_start<3600000,windowStart=validWindow?r.window_start:now,sent=validWindow?r.sent:0;
  if(sent>=4)return {status:429,error:'بلغت الحد التدريبي لإعادة الإرسال خلال الساعة'};
  const challengeId=randomBytes(16).toString('hex'),code=codeFactory();
  if(!/^\d{6}$/.test(code))throw Error('Invalid training code');
  upsert.run(actor.id,challengeId,digest(actor.id,challengeId,code),now,now+120000,0,null,'PENDING',windowStart,sent+1);
  return {status:200,verification:{status:'PENDING',challengeId,expiresAt:now+120000,attemptsRemaining:5,simulation:true},
   testInbox:{channel:'LOCAL_TEST_ONLY',code,note:'رمز اختبار ظاهر هنا عمدًا؛ لا رسالة أو تحقق هوية حقيقي'}};
 }
 function confirm(actor,challengeId,code){
  if(!allowed(actor))return {status:403,error:'الدور غير متاح'};
  const r=get.get(actor.id),now=clock();
  if(r?.status==='VERIFIED_DEMO')return state(actor);
  if(!r||r.status!=='PENDING'||r.challenge_id!==challengeId)return {status:400,error:'طلب التحقق غير متاح لهذا الحساب'};
  if(now>=r.expires){update.run(r.attempts,'EXPIRED',null,'',actor.id);return {status:400,error:'انتهت صلاحية الرمز التدريبي'};}
  if(typeof code!=='string'||!/^\d{6}$/.test(code))return {status:400,error:'أدخل ستة أرقام'};
  const valid=timingSafeEqual(Buffer.from(r.digest,'hex'),Buffer.from(digest(actor.id,challengeId,code),'hex'));
  if(!valid){const n=r.attempts+1,locked=n>=5;update.run(n,locked?'LOCKED':'PENDING',null,locked?'':r.digest,actor.id);return {status:400,error:locked?'تم قفل الطلب التدريبي':'الرمز غير مطابق',attemptsRemaining:Math.max(0,5-n)};}
  update.run(r.attempts,'VERIFIED_DEMO',now,'',actor.id);return state(actor);
 }
 return {state,start,confirm};
}
