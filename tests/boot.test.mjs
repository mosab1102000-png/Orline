import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';

const read = f => readFile(new URL('../' + f, import.meta.url), 'utf8');
const bootSrc = await read('public/boot.js');

// Minimal DOM: enough for boot.js, and a text dump to assert on.
function makeEl(tag) {
  const e = {tagName: tag.toUpperCase(), children: [], style: {}, attrs: {}, listeners: {}, className: '', textContent: '', disabled: false, type: '', id: '',
    get firstChild() { return this.children[0] || null; },
    appendChild(c) { this.children.push(c); return c; },
    removeChild(c) { this.children.splice(this.children.indexOf(c), 1); return c; },
    setAttribute(k, v) { this.attrs[k] = v; },
    addEventListener(t, f) { (this.listeners[t] ||= []).push(f); },
    focus() {},
    click() { for (const f of this.listeners.click || []) f({}); }};
  return e;
}
const text = e => [e.textContent, ...e.children.map(text)].filter(Boolean).join(' ');
const find = (e, pred) => pred(e) ? e : e.children.map(c => find(c, pred)).find(Boolean) || null;

function boot({noModule = true, timeout} = {}) {
  const app = makeEl('div'); app.children.push(Object.assign(makeEl('div'), {className: 'splash', textContent: 'ORLINE جاري تجهيز التجربة...'}));
  const listeners = {}, timers = [];
  const reloads = {count: 0};
  const document = {readyState: 'complete', getElementById: id => id === 'app' ? app : null,
    createElement: tag => { const e = makeEl(tag); if (tag === 'script' && noModule) e.noModule = false; return e; },
    addEventListener() {}};
  const window = {addEventListener: (t, f) => (listeners[t] ||= []).push(f), location: {reload() { reloads.count++; }}};
  if (timeout !== undefined) window.ORLINE_BOOT_TIMEOUT_MS = timeout;
  const ctx = vm.createContext({window, document, setTimeout: (f, ms) => { timers.push({f, ms}); return timers.length; }, clearTimeout: id => { if (timers[id - 1]) timers[id - 1].cleared = true; }, String});
  vm.runInContext(bootSrc, ctx);
  const fire = (t, ev) => (listeners[t] || []).forEach(f => f(ev));
  const runTimers = () => timers.filter(t => !t.cleared).forEach(t => t.f());
  return {app, window, fire, runTimers, timers, reloads, retry: () => find(app, e => e.id === 'orline-boot-retry')};
}

test('module download failure replaces the splash with a message and a retry button', () => {
  const b = boot();
  assert.equal(b.window.ORLINE_BOOT.state, 'waiting');
  b.fire('error', {target: {tagName: 'SCRIPT', src: 'http://127.0.0.1:8080/app.js?v=1'}});
  assert.equal(b.window.ORLINE_BOOT.state, 'failed');
  assert.doesNotMatch(text(b.app), /جاري تجهيز التجربة/);
  assert.match(text(b.app), /تعذر تحميل ملفات التطبيق/);
  assert.match(text(b.app), /مرجع فني: app\.js/);
  const r = b.retry();
  assert.ok(r, 'retry button rendered');
  r.click();
  assert.equal(b.reloads.count, 1);
  assert.equal(r.disabled, true, 'retry is not double-submitted');
});

test('an error while modules are evaluated or parsed shows the script failure screen', () => {
  const b = boot();
  b.fire('error', {target: b.window, message: 'SyntaxError', filename: 'http://x/controls.js', lineno: 7});
  assert.match(text(b.app), /تعذر تشغيل واجهة ORLINE/);
  assert.match(text(b.app), /controls\.js:7/);
  assert.ok(b.retry());
});

test('an unhandled rejection before the app is ready shows the failure screen', () => {
  const b = boot();
  b.fire('unhandledrejection', {reason: new Error('x')});
  assert.ok(b.retry());
});

test('a load that never finishes is caught by the watchdog, which is cancelled once ready', () => {
  const stalled = boot({timeout: 1000});
  assert.equal(stalled.timers[0].ms, 1000);
  stalled.runTimers();
  assert.match(text(stalled.app), /يستغرق وقتًا أطول/);
  assert.ok(stalled.retry());

  const ok = boot();
  assert.equal(ok.timers[0].ms, 15000, 'default watchdog');
  ok.window.ORLINE_BOOT.ready();
  ok.runTimers();
  ok.fire('error', {target: ok.window, message: 'later runtime error'});
  ok.fire('unhandledrejection', {});
  assert.equal(ok.window.ORLINE_BOOT.state, 'ready');
  assert.match(text(ok.app), /جاري تجهيز التجربة/, 'errors after start-up are left to the app');
});

test('the app can still report an init failure through the same retry screen', () => {
  const b = boot();
  b.window.ORLINE_BOOT.ready();
  b.window.ORLINE_BOOT.fail('init');
  assert.match(text(b.app), /حدث خطأ أثناء تجهيز التجربة/);
  assert.ok(b.retry());
});

test('a browser without module support is told so instead of hanging', () => {
  const b = boot({noModule: false});
  assert.match(text(b.app), /لا يدعم تشغيل ORLINE/);
  assert.equal(b.timers.length, 0);
});

test('only one failure screen is rendered even if several errors fire', () => {
  const b = boot();
  b.fire('error', {target: {tagName: 'SCRIPT', src: './app.js'}});
  b.fire('error', {target: b.window, message: 'second'});
  b.runTimers();
  assert.match(text(b.app), /تعذر تحميل ملفات التطبيق/);
  assert.equal(b.app.children.length, 1);
});

test('the guard is wired into the page, the service worker, the app and the standalone bundle', async () => {
  const html = await read('public/index.html');
  const bootTag = html.indexOf('<script src="./boot.js"></script>'), moduleTag = html.indexOf('<script type="module" src="./app.js">');
  assert.ok(bootTag > 0 && bootTag < moduleTag, 'classic guard runs before the module');
  assert.doesNotMatch(html.replace(/<script src="\.\/boot\.js"><\/script>|<script type="module" src="\.\/app\.js"><\/script>/g, ''), /<script/, 'no inline script: server CSP is script-src self');
  assert.match(await read('public/sw.js'), /'\.\/boot\.js'/);
  const app = await read('public/app.js');
  assert.match(app, /ORLINE_BOOT\?\.ready\(\)/);
  assert.match(app, /ORLINE_BOOT\.fail\(/);
  // Safari/iOS < 16 lacks AbortSignal.timeout: only the feature-detecting helper may call it.
  assert.equal(app.match(/AbortSignal\.timeout\(/g).length, 1);
  assert.match(app, /const timeoutSignal=ms=>\{if\(typeof AbortSignal\.timeout==='function'\)return AbortSignal\.timeout\(ms\);/);
  assert.ok(app.match(/timeoutSignal\(/g).length >= 6, 'all request timeouts use the helper');
  const demo = await read('ORLINE_Demo.html');
  const guard = demo.indexOf('ORLINE_BOOT={'), mod = demo.indexOf('<script type="module">');
  assert.ok(guard > 0 && guard < mod, 'standalone bundle inlines the guard before the module');
  for (const f of ['native/android/app/src/main/assets/ORLINE_Demo.html', 'native/ios/ORLINE/ORLINE_Demo.html']) assert.equal(await read(f), demo, f + ' matches the built preview');
});

test('the page carries its own HTML/CSS fallback for when boot.js itself cannot load', async () => {
  const html = await read('public/index.html');
  const app = html.slice(html.indexOf('<div id="app">'), html.indexOf('<noscript>'));
  assert.match(app, /<div id="orline-static-fallback">[\s\S]*<a href="">إعادة فتح الصفحة<\/a><\/div>/, 'reopen link works without JavaScript and sits inside #app, so any render removes it');
  // Inline CSS (allowed by style-src 'unsafe-inline'; style.css may be missing too) keeps it hidden until after the JS guard watchdog.
  const css = html.match(/<style>([\s\S]*?)<\/style>/)[1];
  assert.match(css, /#orline-static-fallback\{visibility:hidden;animation:orline-static-fallback 0s linear (\d+)s forwards/);
  const delay = Number(css.match(/orline-static-fallback 0s linear (\d+)s/)[1]);
  assert.ok(delay > 15, 'static fallback waits longer than the 15 s boot.js watchdog');
  assert.match(css, /@keyframes orline-static-fallback\{to\{visibility:visible\}\}/);
  const demo = await read('ORLINE_Demo.html');
  assert.match(demo, /id="orline-static-fallback"/, 'standalone bundle keeps the fallback');
});
