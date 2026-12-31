// Run only when native toolchains are installed. Produces debug/unsigned simulator artifacts,
// never store submission, never a signed production release.
import {spawnSync} from 'node:child_process';
import {existsSync} from 'node:fs';
import {resolve} from 'node:path';
const platform=process.argv[2];if(!['android','ios'].includes(platform))throw Error('Specify android or ios');
const origin=(process.env.ORLINE_SERVER_URL||'').trim();
if(origin){const u=new URL(origin);if(u.protocol!=='https:'||u.username||u.password||u.pathname!=='/'||u.search||u.hash)throw Error('Use a fixed HTTPS origin only')}
function run(cmd,args,opts={}){const r=spawnSync(cmd,args,{stdio:'inherit',...opts});if(r.error||r.status!==0){console.error('Build unavailable or failed:',r.error?.message||r.status);process.exit(1)}}
run(process.execPath,['scripts/prepare-native.mjs']);
if(platform==='android'){
 const cwd=resolve('native/android'),wrapper=process.platform==='win32'?'gradlew.bat':'gradlew';
 const cmd=existsSync(resolve(cwd,wrapper))?resolve(cwd,wrapper):'gradle';
 run(cmd,[':app:assembleDebug',...(origin?['-PORLINE_SERVER_URL='+origin]:[])],{cwd});
 console.log('Debug APK expected in native/android/app/build/outputs/apk/debug/.');
}else{
 if(process.platform!=='darwin')throw Error('iOS build requires macOS + Xcode');
 run('xcodebuild',['-project','native/ios/ORLINE.xcodeproj','-target','ORLINE','-configuration','Debug','-sdk','iphonesimulator','CODE_SIGNING_ALLOWED=NO','ORLINE_SERVER_URL='+origin,'SYMROOT='+resolve('native/ios/build'),'build']);
 console.log('Unsigned simulator app expected in native/ios/build/Debug-iphonesimulator/.');
}
