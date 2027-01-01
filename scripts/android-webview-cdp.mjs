// Drives the ORLINE debug APK's WebView on an Android emulator through the
// WebView DevTools protocol (enabled for debuggable builds only) and records
// what actually rendered. Offline synthetic demo only: no server, no money.
//   node scripts/android-webview-cdp.mjs <evidence-dir> <adb-serial> [port]
// Expects `adb forward tcp:<port> localabstract:webview_devtools_remote_<pid>`.
import {execFileSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';

const [dir = 'evidence/android', serial = 'emulator-5554', port = '9222'] = process.argv.slice(2);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const shot = name => { try { writeFileSync(join(dir, name + '.png'), execFileSync('adb', ['-s', serial, 'exec-out', 'screencap', '-p'], {timeout: 20000, maxBuffer: 64 << 20})); return name + '.png'; } catch (e) { return 'screenshot failed: ' + e.message; } };

async function target() {
  for (let i = 0; i < 30; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
      const page = list.find(t => t.type === 'page' && String(t.url).startsWith('https://orline.local'));
      if (page) return page;
    } catch {}
    await sleep(1000);
  }
  throw Error('No ORLINE WebView page exposed over DevTools');
}

const page = await target();
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(Error('DevTools socket failed')); });
let seq = 0; const pending = new Map();
ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } };
const send = (method, params = {}) => new Promise(r => { const id = ++seq; pending.set(id, r); ws.send(JSON.stringify({id, method, params})); });
async function evaluate(expression) {
  const r = await send('Runtime.evaluate', {expression, returnByValue: true, awaitPromise: true});
  if (r.result?.exceptionDetails) throw Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text);
  return r.result?.result?.value;
}
async function waitFor(expression, ms = 20000) {
  const end = Date.now() + ms; let last;
  while (Date.now() < end) { try { last = await evaluate(expression); if (last) return last; } catch (e) { last = e.message; } await sleep(500); }
  throw Error('Timed out waiting for: ' + expression + ' (last: ' + last + ')');
}
const h1 = `document.querySelector('h1')?.textContent`;
const click = sel => evaluate(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)throw Error('missing '+${JSON.stringify(sel)});e.click();return true})()`);

const results = [];
async function step(name, fn) {
  const row = {name};
  try { row.detail = await fn(); row.pass = true; } catch (e) { row.pass = false; row.error = e.message; }
  row.screenshot = shot('step-' + String(results.length + 1).padStart(2, '0') + '-' + name);
  results.push(row);
  console.log((row.pass ? 'PASS ' : 'FAIL ') + name + (row.error ? ' — ' + row.error : ''));
}

await step('home', async () => {
  await waitFor(`${h1}==='الرئيسية'`, 30000);
  return {h1: await evaluate(h1), boot: await evaluate(`window.ORLINE_BOOT&&window.ORLINE_BOOT.state`), url: await evaluate('location.href'), userAgent: await evaluate('navigator.userAgent')};
});
await step('academy', async () => {
  await click('.bottom [data-nav=academy]');
  await waitFor(`${h1}==='أكاديمية الذهب'`);
  return {h1: await evaluate(h1), modules: await evaluate(`document.querySelectorAll('.ac-module').length`), has130: await evaluate(`document.body.innerText.includes('130')`)};
});
await step('wallet', async () => {
  await click('.bottom [data-nav=portfolio]');
  await waitFor(`${h1}==='ذهبي'`);
  return {h1: await evaluate(h1)};
});
await step('offline-demo-purchase', async () => {
  await click('.bottom [data-nav=gold]');
  await waitFor(`document.querySelectorAll('.product').length>0`);
  await click('[data-action=product][data-id=bar5]');
  await waitFor(`!!document.querySelector('form[data-form=quote] button')`);
  await click('form[data-form=quote] button');
  await waitFor(`!!document.querySelector('[data-action=payDemo]')`);
  await click('[data-action=payDemo]');
  // The demo button opens the sandbox payment dialog; approve it there.
  await waitFor(`!!document.querySelector('dialog [data-action=paymentApprove]')`);
  await click('dialog [data-action=paymentApprove]');
  await waitFor(`${h1}==='طلباتي'`);
  return {h1: await evaluate(h1), paidDemo: await evaluate(`document.body.innerText.includes('مدفوع تجريبيًا')`)};
});
await step('retry-from-guard-screen', async () => {
  await evaluate(`window.ORLINE_BOOT.fail('emulator-retry-test'),true`);
  const shown = await waitFor(`document.querySelector('#orline-boot-retry')?.textContent`);
  shot('retry-screen');
  await click('#orline-boot-retry');
  await sleep(1500);
  await waitFor(`${h1}==='الرئيسية'`, 30000);
  return {retryButton: shown, afterRetry: await evaluate(h1), boot: await evaluate(`window.ORLINE_BOOT&&window.ORLINE_BOOT.state`),
    orderKeptAfterReload: await evaluate(`(()=>{try{return JSON.parse(localStorage.getItem('orline-demo-v2')).orders.length}catch{return null}})()`)};
});
await step('static-fallback-reopen-link', async () => {
  // The offline bundle inlines the guard, so the HTML fallback cannot appear on its own here; force it and follow its plain link.
  await evaluate(`document.querySelector('#app').innerHTML='<div id="orline-static-fallback" style="visibility:visible"><a href="">إعادة فتح الصفحة</a></div>';true`);
  await click('#orline-static-fallback a');
  await sleep(1500);
  await waitFor(`${h1}==='الرئيسية'`, 30000);
  return {afterReopen: await evaluate(h1), url: await evaluate('location.href')};
});

ws.close();
const report = {when: new Date().toISOString(), serial, passed: results.filter(r => r.pass).length, total: results.length, results};
writeFileSync(join(dir, 'cdp-results.json'), JSON.stringify(report, null, 1));
console.log(report.passed + '/' + report.total + ' WebView checks passed');
process.exit(report.passed === report.total ? 0 : 1);
