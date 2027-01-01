import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const swift=await readFile(new URL('../native/ios/ORLINE/AppDelegate.swift',import.meta.url),'utf8');
const debugBlocks=[...swift.matchAll(/#if DEBUG([\s\S]*?)#endif/g)].map(m=>m[1]).join('\n');

test('iOS shell: connected-mode HTTP errors show retry; own cancellations do not; crash reloads',()=>{
 assert.match(swift,/decidePolicyFor navigationResponse: WKNavigationResponse/);
 assert.match(swift,/isForMainFrame[\s\S]{0,200}statusCode >= 400[\s\S]{0,200}decisionHandler\(\.cancel\)[\s\S]{0,80}showRetry\(status: http\.statusCode\)/);
 assert.match(swift,/NSURLErrorCancelled/);assert.match(swift,/"WebKitErrorDomain" && e\.code == 102/);
 assert.match(swift,/webViewWebContentProcessDidTerminate/);
 assert.match(swift,/guard let url = lab, !retryShowing/,'retry alert stays connected-mode only');
});

test('iOS shell: inspector and native markers are debug-only and never log URLs or content',()=>{
 assert.match(debugBlocks,/isInspectable = true/);assert.doesNotMatch(swift.replace(/#if DEBUG[\s\S]*?#endif/g,''),/isInspectable|NSLog/);
 for(const m of swift.matchAll(/trace\("([^"]*)"\)/g))assert.doesNotMatch(m[1],/url|request|absoluteString|\\\((?!http\.statusCode|e\.domain|e\.code|lastStatus)/i,m[1]);
});

test('iOS project: DEBUG compilation condition only in the Debug configuration',async()=>{
 const pbx=await readFile(new URL('../native/ios/ORLINE.xcodeproj/project.pbxproj',import.meta.url),'utf8');
 const cfg=name=>pbx.split('\n').filter(l=>l.includes('isa = XCBuildConfiguration')&&l.includes('name = '+name+';')).join('\n');
 assert.match(cfg('Debug'),/SWIFT_ACTIVE_COMPILATION_CONDITIONS = DEBUG;/);
 assert.doesNotMatch(cfg('Release'),/SWIFT_ACTIVE_COMPILATION_CONDITIONS/);
});
