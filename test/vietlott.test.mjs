import assert from 'node:assert';
import { parseVietlott } from '../scripts/crawl-vietlott.mjs';
const row = (name, c, v) => `<tr><td class="giai_thuong_text">\r\n ${name}</td><td class="circle-num"><i>&nbsp;</i></td><td id="x">\r\n ${c}</td><td class="giai_thuong_gia_tri">\r\n <b  id="y">${v}<sup>đ</sup></b></td></tr>`;
const html = `<td align="center">Kỳ vé: <span id="DT6X45_KY_VE">#01429</span> | Ng&agrave;y quay thưởng 26/11/2026</td>
<ul>${[14,18,24,28,34,55,32].map((n,i)=>`<li><div class="finnish${i+1} bool">${n}</div></li>`).join('')}</ul>
${row('Jackpot 1',0,'51,820,878,000')}${row('Jackpot 2',1,'3,992,642,500')}${row('Giải nhất',12,'40,000,000')}${row('Giải nh&igrave;',764,'500,000')}${row('Giải ba','16,978','50,000')} In vé dò`;
const r = parseVietlott(html, 'power655');
assert.deepEqual(r['2026-11-26'], { k: '01429', n: [14,18,24,28,34,55], b: 32, p: [[0,51820878000],[1,3992642500],[12,40000000],[764,500000],[16978,50000]] });
assert.deepEqual(parseVietlott(html, 'mega645'), {}); // sai số lượng số -> bỏ
console.log('vietlott parse OK');
