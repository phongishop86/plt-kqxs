import fs from 'node:fs'; import assert from 'node:assert';
import { parsePage } from '../scripts/crawl.mjs';
const html = fs.readFileSync(new URL('./fixture.html', import.meta.url), 'utf8');
const r = parsePage(html, '2026-11-27');
assert.equal(r.length, 1); assert.equal(r[0].n, 'Vĩnh Long'); assert.equal(r[0].c, 'XSVL');
assert.deepEqual(r[0].g[8], ['830055']); assert.equal(r[0].g.flat().length, 18);
assert.equal(parsePage(html, '2026-11-30'), null);
console.log('parse OK', JSON.stringify(r[0]));
