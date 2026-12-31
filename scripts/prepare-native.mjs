import {copyFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
const r=spawnSync(process.execPath,['scripts/build-preview.mjs'],{stdio:'inherit'});if(r.status!==0)process.exit(r.status||1);
await Promise.all([copyFile('ORLINE_Demo.html','native/android/app/src/main/assets/ORLINE_Demo.html'),copyFile('ORLINE_Demo.html','native/ios/ORLINE/ORLINE_Demo.html')]);
console.log('Bundled offline web application into Android Studio and Xcode source projects. Not compiled.');
