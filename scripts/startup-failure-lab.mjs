// Startup failure lab: opens ORLINE in headless Chromium while forcing the
// front-end to fail before init(), then checks that the user sees a clear
// message with a retry button, and that retry recovers once the cause is gone.
// Local synthetic data only. Needs Playwright with a Chromium build:
//   node scripts/startup-failure-lab.mjs [screenshot-dir]
// Exit code is non-zero if any scenario fails.
import {spawn} from 'node:child_process';
import {mkdtemp, readFile, rm, mkdir} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createRequire} from 'node:module';

const require = createRequire(import.meta.url);
let chromium;
try { ({chromium} = require('playwright')); } catch { console.error('Playwright is not installed; install it locally to run this lab.'); process.exit(2); }

const shots = process.argv[2] || null;
if (shots) await mkdir(shots, {recursive: true});
const FALLBACK_WAIT = 25000; // must exceed the boot watchdog
const retryButton = '#orline-boot-retry';
const READY = 'h1:text("الرئيسية")';

const dir = await mkdtemp(join(tmpdir(), 'orline-startup-'));
const server = spawn(process.execPath, ['src/server.mjs'], {env: {...process.env, PORT: '0', HOST: '127.0.0.1', ORLINE_DB: join(dir, 'lab.sqlite')}, stdio: ['ignore', 'pipe', 'inherit']});
const base = await new Promise((resolve, reject) => {
  server.stdout.on('data', d => { const m = String(d).match(/http:\/\/127\.0\.0\.1:\d+/); if (m) resolve(m[0]); });
  server.on('exit', c => reject(Error('server exited ' + c)));
});
const standalone = await readFile(new URL('../ORLINE_Demo.html', import.meta.url), 'utf8');

const browser = await chromium.launch();
const results = [];

async function scenario(name, setup, opts = {}) {
  const context = await browser.newContext({viewport: {width: 390, height: 844}});
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.message || e)));
  const ctl = {broken: true};
  const started = Date.now();
  const row = {name};
  try {
    await setup(page, ctl);
    await page.goto(opts.url || base + '/', {waitUntil: 'commit'});
    const outcome = await Promise.race([
      page.waitForSelector(retryButton, {state: 'visible', timeout: FALLBACK_WAIT}).then(() => 'fallback'),
      page.waitForSelector(READY, {timeout: FALLBACK_WAIT}).then(() => 'app-ready'),
    ]).catch(() => 'stuck');
    row.firstScreenSeconds = +((Date.now() - started) / 1000).toFixed(1);
    row.outcome = outcome;
    row.splashStillVisible = await page.locator('.splash').isVisible().catch(() => false);
    row.visibleText = (await page.locator('#app').innerText().catch(() => '')).replace(/\s+/g, ' ').trim().slice(0, 160);
    if (shots) await page.screenshot({path: join(shots, name + '-1-failure.png')});
    if (outcome === 'fallback') {
      ctl.broken = false;
      await page.click(retryButton);
      row.afterRetry = await page.waitForSelector(READY, {timeout: 15000}).then(() => 'app-ready').catch(() => 'not-recovered');
      if (shots) await page.screenshot({path: join(shots, name + '-2-after-retry.png')});
    }
    row.pass = opts.expectReadyWithoutRetry ? outcome === 'app-ready' : outcome === 'fallback' && row.afterRetry === 'app-ready';
  } catch (e) {
    row.outcome = 'error'; row.error = String(e.message || e); row.pass = false;
  }
  row.pageErrors = errors.slice(0, 3);
  results.push(row);
  await context.close();
}

// 1. Network failure on the entry module.
await scenario('app-js-network-failure', async (page, ctl) => {
  await page.route('**/app.js', r => ctl.broken ? r.abort('internetdisconnected') : r.continue());
});
// 2. A dependency module is missing (HTTP 404).
await scenario('core-js-404', async (page, ctl) => {
  await page.route('**/core.js', r => ctl.broken ? r.fulfill({status: 404, body: 'not found'}) : r.continue());
});
// 3. A dependency throws while the module graph is evaluated (before init).
await scenario('module-evaluation-error', async (page, ctl) => {
  await page.route('**/analytics.js', async r => {
    if (!ctl.broken) return r.continue();
    const res = await r.fetch();
    await r.fulfill({response: res, body: 'throw new Error("injected evaluation failure");\n' + await res.text()});
  });
});
// 4. Syntax the browser cannot parse (as an older WebView would see modern syntax).
await scenario('syntax-error', async (page, ctl) => {
  await page.route('**/controls.js', async r => {
    if (!ctl.broken) return r.continue();
    const res = await r.fetch();
    await r.fulfill({response: res, body: (await res.text()) + '\nconst broken = ;\n'});
  });
});
// 5. Entry module never arrives (stalled connection).
await scenario('app-js-stalled', async (page, ctl) => {
  await page.route('**/app.js', r => { if (!ctl.broken) return r.continue(); /* never answer */ });
});
// 6. Standalone single-file preview (the file the Android/iOS shells load) with a broken bundle.
await scenario('standalone-bundle-error', async (page, ctl) => {
  await page.route('http://standalone.orline.test/**', r => r.fulfill({contentType: 'text/html; charset=utf-8',
    body: ctl.broken ? standalone.replace('<script type="module">', '<script type="module">throw new Error("injected bundle failure");') : standalone}));
}, {url: 'http://standalone.orline.test/ORLINE_Demo.html'});
// 7. Browser without AbortSignal.timeout (Safari/iOS before 16): should still open normally.
await scenario('no-abortsignal-timeout', async page => {
  await page.addInitScript(() => { delete AbortSignal.timeout; });
}, {expectReadyWithoutRetry: true});

await browser.close();
server.kill();
await rm(dir, {recursive: true, force: true});
const report = {when: new Date().toISOString(), node: process.version, chromium: browser.version(), passed: results.filter(r => r.pass).length, total: results.length, results};
console.log(JSON.stringify(report, null, 1));
process.exit(report.passed === report.total ? 0 : 1);
