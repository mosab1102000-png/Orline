import {existsSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
const isWin=process.platform==='win32';
function run(args){const r=spawnSync(isWin?'npx.cmd':'npx',args,{stdio:'inherit',shell:isWin});if(r.status!==0)process.exit(r.status||1)}
if(!existsSync('node_modules/@capacitor/cli')){console.error('Install development dependencies with npm install first.');process.exit(1)}
const target=process.argv[2]||'android';
if(!['android','ios'].includes(target))throw Error('Use android or ios');
if(!existsSync(target))run(['cap','add',target]);
run(['cap','sync',target]);
console.log(target==='ios'?'Open ios/App/App.xcworkspace in Xcode on macOS.':'Open android in Android Studio and build a debug APK.');
