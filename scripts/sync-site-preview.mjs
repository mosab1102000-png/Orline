// Copy standalone application into the already-owned buildless Sites checkout.
// Does not authorize or publish the Site; the Sites workflow owns publication.
import {readFile,writeFile,copyFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
const checkout=process.argv[2];if(!checkout)throw Error('Existing checkout required');
const dir=resolve(checkout,'dist'),html=await readFile('ORLINE_Demo.html','utf8'),version=JSON.parse(await readFile('package.json','utf8')).version,tag='v'+version.replaceAll('.','');
const script=html.match(/<script type="module">([\s\S]*?)<\/script>/)?.[1];if(!script)throw Error('Missing standalone bundle');
const source=script.replace(/^globalThis\.ORLINE_STANDALONE=true;globalThis\.ORLINE_ASSETS=.*?;\n/,'globalThis.ORLINE_STANDALONE=true;globalThis.ORLINE_ASSETS={};\n');
if(!source.includes('ORLINE_ASSETS={};'))throw Error('Inline asset substitution failed');
await writeFile(join(dir,'orline-'+tag+'.js'),"if (typeof globalThis.structuredClone !== 'function') { globalThis.structuredClone = value => JSON.parse(JSON.stringify(value)); }\n"+source);
await copyFile('public/style.css',join(dir,'style-'+tag+'.css'));
for(const f of ['icon.svg','icon-192.png','icon-512.png','bar.svg','coin.svg','brand.jpg'])await copyFile('public/'+f,join(dir,f));
let index=await readFile(join(dir,'index.html'),'utf8');
index=index.replace(/style-v\d+\.css/g,'style-'+tag+'.css').replace(/orline-v\d+\.js/g,'orline-'+tag+'.js').replace(/V\d+\.\d+\.\d+/g,'V'+version).replace('معمل ORLINE الخاص: أسعار ومخزون ومدفوعات افتراضية فقط','معمل ORLINE الخاص: أكاديمية الذهب والأسعار والمخزون والمدفوعات الافتراضية');
await writeFile(join(dir,'index.html'),index);
console.log('Prepared ORLINE '+version+' static site.');
