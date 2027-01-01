// Simulator lab only: HTTPS front for the local ORLINE server with switchable faults.
// Modes: ok (forward), 503 (every request answers 503), drop (connection closed without a response).
// Control: plain HTTP on 127.0.0.1 only (GET /mode?set=ok|503|drop). Logs method, path, mode, status; no bodies or headers.
import https from 'node:https';
import http from 'node:http';
import {readFileSync,appendFileSync} from 'node:fs';
const arg=k=>{const i=process.argv.indexOf('--'+k);if(i<0||!process.argv[i+1])throw Error('missing --'+k);return process.argv[i+1]};
const port=Number(arg('port')),control=Number(arg('control')),upstream=new URL(arg('upstream')),log=arg('log');
if(upstream.hostname!=='127.0.0.1')throw Error('upstream must be 127.0.0.1');
let mode='ok';
const note=(req,status)=>appendFileSync(log,JSON.stringify({at:new Date().toISOString(),mode,method:req.method,path:req.url.split('?')[0],status})+'\n');
https.createServer({cert:readFileSync(arg('cert')),key:readFileSync(arg('key')),minVersion:'TLSv1.2'},(req,res)=>{
 if(mode==='drop'){note(req,'dropped');req.socket.destroy();return}
 if(mode==='503'){note(req,503);res.writeHead(503,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'});res.end('<h1>503 lab fault</h1>');return}
 const up=http.request({host:'127.0.0.1',port:upstream.port,method:req.method,path:req.url,headers:{...req.headers,host:'127.0.0.1:'+upstream.port}},r=>{note(req,r.statusCode);res.writeHead(r.statusCode,r.headers);r.pipe(res)});
 up.on('error',()=>{note(req,502);if(!res.headersSent)res.writeHead(502);res.end()});req.pipe(up);
}).listen(port,'127.0.0.1',()=>console.log('lab proxy https://localhost:'+port));
http.createServer((req,res)=>{const u=new URL(req.url,'http://127.0.0.1');const m=u.searchParams.get('set');
 if(u.pathname==='/mode'&&['ok','503','drop'].includes(m)){mode=m;res.end(m);return}res.writeHead(400);res.end('bad')}).listen(control,'127.0.0.1');
