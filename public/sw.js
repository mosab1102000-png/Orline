const cacheName='orline-demo-v9';
const assets=['./','./index.html','./boot.js','./style.css','./app.js','./core.js','./enterprise.js','./qr.js','./reports.js','./notices.js','./analytics.js','./controls.js','./academy-content.js','./academy-engine.js','./academy-art.js','./academy-ui.js','./icon.svg','./bar.svg','./coin.svg','./brand.jpg','./icon-192.png','./icon-512.png','./manifest.webmanifest'];
self.addEventListener('install',e=>e.waitUntil(caches.open(cacheName).then(c=>c.addAll(assets)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith('orline-demo-')&&k!==cacheName).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||new URL(e.request.url).pathname.startsWith('/api/'))return;e.respondWith(fetch(e.request).catch(()=>caches.match(e.request)));});
