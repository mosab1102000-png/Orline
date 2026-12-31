import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {mkdtemp,writeFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
const run=promisify(execFile);
let pending=false;
function dimensions(buf){
 if(buf.length>=24&&buf.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return {format:'png',width:buf.readUInt32BE(16),height:buf.readUInt32BE(20)};
 if(buf[0]===0xff&&buf[1]===0xd8){let i=2;while(i+4<buf.length){if(buf[i++]!==255)break;while(buf[i]===255)i++;const marker=buf[i++];if(marker===0xda||marker===0xd9)break;const len=buf.readUInt16BE(i);if(len<2||i+len>buf.length)break;if([0xc0,0xc1,0xc2,0xc3].includes(marker)&&len>=8)return {format:'jpg',height:buf.readUInt16BE(i+3),width:buf.readUInt16BE(i+5)};i+=len;}}
 throw Error('صيغة PNG أو JPEG صالحة مطلوبة');
}
export async function extractTrainingText(data){
 if(pending)throw Error('انتظر انتهاء القراءة الحالية');
 if(typeof data!=='string'||data.length>940000||!/^[a-zA-Z0-9+/]+={0,2}$/.test(data))throw Error('صورة تدريبية صغيرة مطلوبة');
 const b=Buffer.from(data,'base64');if(!b.length||b.length>700000)throw Error('حجم الصورة غير صالح');
 const {format,width,height}=dimensions(b);
 if(!width||!height||width>2500||height>2500||width*height>4000000)throw Error('أبعاد الصورة كبيرة جدًا');
 pending=true;let dir;try{
  dir=await mkdtemp(join(tmpdir(),'orline-ocr-'));const p=join(dir,'training.'+format);await writeFile(p,b,{mode:0o600});
  const {stdout}=await run('tesseract',[p,'stdout','-l','eng','--psm','6'],{timeout:12000,maxBuffer:128000,env:{...process.env,OMP_THREAD_LIMIT:'1'}});
  return stdout.trim().slice(0,12000);
 }catch(e){if(e.code==='ENOENT')throw Error('محرك OCR المحلي غير مثبت');throw Error('تعذرت قراءة الصورة التدريبية')}finally{if(dir)await rm(dir,{recursive:true,force:true});pending=false}
}
