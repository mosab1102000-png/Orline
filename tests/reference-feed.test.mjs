import test from 'node:test';
import assert from 'node:assert/strict';
import {evaluateReference} from '../src/reference-feed.mjs';
test('configured reference data validated for schema, timestamp and conversion; no execution',()=>{
 const now=1700000000000,x={schema:'orline-xau-quote-v1',bid:4000,ask:4001,timestampMs:now},f={schema:'orline-fx-quote-v1',bid:50,ask:50.1,timestampMs:now};
 const r=evaluateReference(x,f,now);assert.equal(r.status,'REFERENCE_ONLY');assert.ok(Math.abs(r.theoretical.bid-200000/31.1034768)<1e-8);
 assert.equal(evaluateReference(x,f,now+120001).status,'STALE');assert.equal(evaluateReference({...x,ask:3999},f,now).status,'INVALID');assert.equal(evaluateReference(null,f,now).status,'UNAVAILABLE');
});
