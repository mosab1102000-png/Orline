// Generates *synthetic* local feed fixtures in a new directory only.
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
const dir=process.argv[2];if(!dir)throw Error('Usage: node scripts/mock-reference.mjs NEW_DIRECTORY');
const base=resolve(dir);await mkdir(base);const now=Date.now();
const files=[
 ['xau.json',{schema:'orline-xau-quote-v1',environment:'SANDBOX',unit:'USD_PER_TROY_OUNCE',source:'ORLINE synthetic market lab',bid:4000,ask:4002,timestampMs:now}],
 ['fx.json',{schema:'orline-fx-quote-v1',environment:'SANDBOX',unit:'EGP_PER_USD',source:'ORLINE synthetic FX lab',bid:50,ask:50.1,timestampMs:now}]
];for(const [f,v] of files)await writeFile(join(base,f),JSON.stringify(v,null,2),{flag:'wx'});
console.log('Synthetic fixtures written:',base,'(expire within 120 seconds; no live data)');
