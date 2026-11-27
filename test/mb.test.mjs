import assert from 'node:assert';
import { parseAll } from '../scripts/crawl.mjs';
const cell = (c, arr) => `<tr><td class="${c}l">x</td><td class="${c}">${arr.map(n => `<div>${n}</div>`).join('')}</td></tr>`;
const html = `<table class="bkqtinhmienbac"><tr><td class="thu">Thứ sáu</td><td class="ngay"><span class="tngay">Ng&agrave;y: <a href="/x">27/11/2026</a></span><div class="loaive_content">14LV-2LV</div></td></tr>
${cell('giaidb',['75334'])}${cell('giai1',['98392'])}${cell('giai2',['77142','47771'])}${cell('giai3',['03636','97037','06339','72795','36741','83567'])}
${cell('giai4',['6801','1221','7343','4164'])}${cell('giai5',['3918','4305','0947','8993','3899','1553'])}${cell('giai6',['416','815','602'])}${cell('giai7',['01','50','83','56'])}</table>`;
const r = parseAll(html, 'mb')['2026-11-27'][0];
assert.equal(r.g.flat().length, 27); assert.equal(r.g[7][0], '75334'); assert.deepEqual(r.g[0], ['01','50','83','56']); assert.equal(r.kh, '14LV-2LV');
console.log('mb parse OK');
