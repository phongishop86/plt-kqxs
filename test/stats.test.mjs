import fs from 'node:fs'; import assert from 'node:assert';
import * as S from '../js/stats.js';
const db = JSON.parse(fs.readFileSync(process.argv[2]||'/tmp/fake.json','utf8'));
const m = S.byStation(db);
console.log('đài', Object.keys(m).length, 'kỳ', Object.values(m).reduce((a,h)=>a+h.length,0));
console.log('kỳ vọng ngẫu nhiên /10 số:', S.expectedRandom(m).toFixed(3));
for (const k of Object.keys(S.STRATEGIES)) { const r=S.backtest(m,k); console.log(k.padEnd(7), r.n, r.mean.toFixed(3),'±',r.ci.toFixed(3), (r.anyHit*100).toFixed(1)+'%'); }
console.log('chi2 VL', S.chiSquare(S.freq(m['Vĩnh Long'])));
// dò vé
const g=[['55'],['055'],['0000','1111','2222'],['3333'],['11111','22222','33333','44444','55555','66666','77777'],['88888','99999'],['12345'],['54321'],['830055']];
assert.deepEqual(S.checkTicket('830055',g).map(w=>w.name),['Giải tám','Giải bảy','Giải Đặc biệt']);
assert.equal(S.checkTicket('930055',g)[2].name,'Giải phụ Đặc biệt');
assert.equal(S.checkTicket('830056',g).map(w=>w.name).join(),'Giải khuyến khích');
assert.equal(S.checkTicket('812345',g)[0].name,'Giải nhì');
assert.equal(S.checkTicket('987650',g).length,0);
assert.deepEqual(S.dailyPicks('2026-11-27','Vĩnh Long'),S.dailyPicks('2026-11-27','Vĩnh Long'));
console.log('picks', S.dailyPicks('2026-11-27','Vĩnh Long'), S.stationsOn(db,'2026-11-28'));
console.log('ALL OK');
