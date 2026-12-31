// Reports current tooling honestly; a successful local lab never authorizes production.
import {existsSync,readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {join} from 'node:path';
const has=cmd=>{const r=spawnSync(process.platform==='win32'?'where':'which',[cmd],{encoding:'utf8'});return r.status===0;};
const sdk=process.env.ANDROID_HOME||process.env.ANDROID_SDK_ROOT||'';
const android={java:has('java'),javac:has('javac')||Boolean(process.env.JAVA_HOME&&existsSync(join(process.env.JAVA_HOME,'bin','javac'))),gradle:has('gradle')||existsSync('native/android/gradlew'),sdk35:Boolean(sdk&&existsSync(join(sdk,'platforms','android-35','android.jar')))};
const ios={macOS:process.platform==='darwin',xcodebuild:has('xcodebuild')};
const browser=spawnSync('chromium',['--version'],{encoding:'utf8',timeout:3000});
const pkg=JSON.parse(readFileSync('package.json','utf8'));
const config={version:pkg.version,android,androidBuildAvailable:Object.values(android).every(Boolean),ios,iosBuildAvailable:Object.values(ios).every(Boolean),chromiumExecutable:browser.status===0,connectedOriginConfigured:Boolean(process.env.ORLINE_SERVER_URL),externalProviderStatus:'NOT_CONNECTED',actualDeviceTests:'NOT_RUN',signingCredentials:'NOT_INSPECTED_OR_USED',productionReady:false};
console.log(JSON.stringify(config,null,2));
