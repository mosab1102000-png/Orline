import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {extractTrainingText} from '../src/ocr.mjs';
test('local OCR reads a synthetic English invoice, when Tesseract is available',{skip:spawnSync('tesseract',['--version']).status!==0},async()=>{
 const b=await readFile(new URL('./fixtures/training_invoice.png',import.meta.url));const out=await extractTrainingText(b.toString('base64'));
 assert.match(out,/WEIGHT:\s*5\.00/i);assert.match(out,/35000/);
});
