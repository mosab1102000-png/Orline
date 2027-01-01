import fs from 'node:fs/promises';
const dir=new URL('../public/',import.meta.url);
const read=f=>fs.readFile(new URL(f,dir),'utf8');
const academyFiles=['academy-content.js','academy-engine.js','academy-art.js','academy-ui.js'];
const academyBundle=(await Promise.all(academyFiles.map(read))).map(x=>x.replace(/^import[^\n]*\n/gm,'').replace(/^export\s+/gm,'')).join('\n');
const core=(await read('core.js')).replace(/^export\s+/gm,'');
const notices=(await read('notices.js')).replace(/^export\s+/gm,'');
const analytics=(await read('analytics.js')).replace(/^import[^\n]*\n/gm,'').replace(/^export\s+/gm,'');
const controls=(await read('controls.js')).replace(/^import[^\n]*\n/gm,'').replace(/^export\s+/gm,'');
const enterprise=(await read('enterprise.js')).replace(/^import[^\n]*\n/gm,'').replace(/^export\s+/gm,'');
const qr=(await read('qr.js')).replace(/^export\s+/gm,'');
const reports=(await read('reports.js')).replace(/^import[^\n]*\n/gm,'').replace(/^export\s+/gm,'');
const app=(await read('app.js')).replace(/^import[^\n]*\n/gm,'');
const images={};
for(const [n,m] of [['icon.svg','image/svg+xml'],['bar.svg','image/svg+xml'],['coin.svg','image/svg+xml'],['brand.jpg','image/jpeg'],['icon-192.png','image/png']]){
 images[n]='data:'+m+';base64,'+(await fs.readFile(new URL(n,dir))).toString('base64');
}
let html=await read('index.html');
const css=(await read('style.css')).replace('url(brand.jpg)','url('+images['brand.jpg']+')');
html=html.replace(/<link rel="manifest"[^>]+>/,'').replace(/<link rel="apple-touch-icon"[^>]+>/,'').replace(/<link rel="icon"[^>]+>/,'').replace(/<link rel="stylesheet"[^>]+>/,'<style>'+css+'</style>');
const boot=await read('boot.js');if(boot.includes('</script'))throw Error('boot.js cannot be inlined');
html=html.replace('<script src="./boot.js"></script>',()=>'<script>'+boot+'</script>');
html=html.replace('<script type="module" src="./app.js"></script>',()=>'<script type="module">globalThis.ORLINE_STANDALONE=true;globalThis.ORLINE_ASSETS='+JSON.stringify(images)+';\n'+academyBundle+'\n'+core+'\n'+notices+'\n'+analytics+'\n'+controls+'\n'+enterprise+'\n'+qr+'\n'+reports+'\n'+app+'\n</script>');
await fs.writeFile(new URL('../ORLINE_Demo.html',import.meta.url),html);
console.log('Built ORLINE_Demo.html');
