import * as S from './stats.js';
import * as V from './vietlott.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = v => v.toLocaleString('vi-VN') + 'đ';
const DOW = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];
const vnDate = iso => { const [y, m, d] = iso.split('-'); return `${d}/${m}/${y}`; };
const fullDate = iso => `${DOW[S.weekday(iso)]}, ${vnDate(iso)}`;
const nowVN = () => new Date(Date.now() + 7 * 3600e3);
const TODAY = nowVN().toISOString().slice(0, 10);
const minutesVN = () => nowVN().getUTCHours() * 60 + nowVN().getUTCMinutes();
const topK = (obj, k, dir = -1) => Object.entries(obj).sort((a, b) => dir * (a[1] - b[1]) || a[0].localeCompare(b[0])).slice(0, k);
const byName = (a, b) => a.localeCompare(b, 'vi');

// ---------- Dữ liệu 3 miền (tải khi cần) ----------
const REG = {};
async function loadRegion(r) {
  if (!REG[r]) {
    let db;
    try { db = await fetch(`/data/${S.REGIONS[r].file}.json`, { cache: 'no-cache' }).then(x => x.json()); } catch { db = { draws: {} }; }
    db.draws ||= {};
    REG[r] = { db, MAP: S.byStation(db), DATES: Object.keys(db.draws).sort() };
    if (db.updated) {
      const t = new Date(db.updated);
      if (!showUpdated.t || t > showUpdated.t) showUpdated(t);
    }
  }
  return REG[r];
}
function showUpdated(t) {
  showUpdated.t = t;
  $('updated').textContent = 'Cập nhật: ' + t.toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });
}

// Ô lịch: giới hạn trong khoảng có dữ liệu, hiện thứ / cảnh báo
function setDateRange(input, dates, value) {
  input.min = dates[0] || ''; input.max = dates.at(-1) > TODAY ? dates.at(-1) : TODAY; input.value = value || dates.at(-1) || TODAY;
}
function dowLabel(el, iso, ok, msg = '⚠ Không có kết quả ngày này') {
  el.textContent = !iso ? '' : ok ? DOW[S.weekday(iso)] : msg;
  el.classList.toggle('warn', !!iso && !ok);
}

// ---------- Tabs ----------
const TABS = ['mn', 'mt', 'mb', 'vietlott', 'stats', 'check'];
let CUR = 'mn';
function setupTabs() {
  const show = name => {
    if (!TABS.includes(name)) name = 'mn';
    $('loading').hidden = true;
    const sec = ['mn', 'mt', 'mb'].includes(name) ? 'kq' : name;
    document.querySelectorAll('.tab').forEach(t => (t.hidden = t.id !== 'tab-' + sec));
    document.querySelectorAll('.tabbtns button').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
    $('navDate').hidden = sec !== 'kq';
    $('navVL').hidden = name !== 'vietlott';
    if (sec === 'kq') openRegion(name);
    if (name === 'vietlott') initVietlott();
    if (name === 'stats') openStats();
    if (name === 'check') openCheck();
  };
  document.querySelectorAll('[data-tab],[data-go]').forEach(b => b.addEventListener('click', e => {
    e.preventDefault(); const n = b.dataset.tab || b.dataset.go; history.replaceState(null, '', '#' + n); show(n); scrollTo(0, 0);
  }));
  addEventListener('hashchange', () => show(location.hash.slice(1)));
  show(location.hash.slice(1) || 'mn');
}

// ---------- Kết quả từng miền ----------
async function openRegion(r) {
  CUR = r;
  const R = S.REGIONS[r], { DATES } = await loadRegion(r);
  $('loading').hidden = true;
  if (!DATES.length) { $('kqTable').innerHTML = '<p class="muted">Đang tải dữ liệu lần đầu, vui lòng quay lại sau ít phút.</p>'; return; }
  // Mặc định: hôm nay nếu có KQ, chưa có thì kỳ gần nhất
  const has = !!REG[r].db.draws[TODAY];
  setDateRange($('kqDate'), DATES, has ? TODAY : DATES.at(-1));
  REG[r].status = has ? '✅ Đã có KQ hôm nay' : minutesVN() < R.ready ? `⏰ Hôm nay quay ${R.time}` : '⏳ Đang cập nhật KQ hôm nay…';
  renderKQ();
  renderPicks();
}
function initKQ() {
  const step = k => {
    const { DATES } = REG[CUR], cur = $('kqDate').value, i = DATES.indexOf(cur);
    const next = i >= 0 ? DATES[i + k] : (k < 0 ? DATES.filter(d => d < cur).at(-1) : DATES.find(d => d > cur));
    if (next) { $('kqDate').value = next; renderKQ(); }
  };
  $('kqPrev').onclick = () => step(-1);
  $('kqNext').onclick = () => step(1);
  $('kqDate').addEventListener('change', renderKQ);
  // Bấm vào ô ngày là mở lịch (trình duyệt hỗ trợ showPicker); điện thoại tự mở khi chạm
  $('kqDate').addEventListener('click', e => { try { e.target.showPicker(); } catch {} });
  // Accordion cột phải: mở 1 mục thì đóng các mục còn lại
  document.querySelectorAll('.kqright').forEach(col => col.querySelectorAll('details.acc').forEach(d => d.addEventListener('toggle', () => {
    if (d.open) col.querySelectorAll('details.acc').forEach(o => { if (o !== d) o.open = false; });
  })));
  $('copyShare').onclick = async () => {
    try { await navigator.clipboard.writeText($('shareText').value); } catch { $('shareText').select(); document.execCommand('copy'); }
    $('copyShare').textContent = '✅ Đã chép';
    setTimeout(() => ($('copyShare').textContent = '📋 Sao chép'), 1500);
  };
}
function resultTable(list, r) {
  const R = S.REGIONS[r], n = R.prizes.length;
  const order = r === 'mb' ? [...Array(n).keys()].reverse() : [...Array(n).keys()];   // XSMB: ĐB ở trên cùng
  const cls = i => (i === n - 1 ? 'db' : i === 0 && r !== 'mb' ? 'g8' : '');
  const kh = r === 'mb' && list[0].kh ? `<tr><td class="prize">Ký hiệu ĐB</td><td class="small">${esc(list[0].kh)}</td></tr>` : '';
  return `<table class="kq ${r === 'mb' ? 'mb' : ''}"><tr><th></th>${list.map(s => `<th>${esc(s.n)}<br><small>${esc(s.c)}</small></th>`).join('')}</tr>${kh}` +
    order.map(i => `<tr class="${cls(i)}"><td class="prize">${R.prizes[i]}</td>${list.map(s => `<td>${s.g[i].map(x => `<div>${x}</div>`).join('')}</td>`).join('')}</tr>`).join('') + '</table>';
}
function renderKQ() {
  const r = CUR, R = S.REGIONS[r], d = $('kqDate').value, list = REG[r].db.draws[d];
  $('kqDateLbl').textContent = d ? `${DOW[S.weekday(d)]}, ${vnDate(d)}` : '';
  $('kqStatus').textContent = !list ? (d > REG[r].DATES.at(-1) ? '⏳ Chưa có KQ ngày này' : '⚠ Không quay ngày này')
    : d === TODAY ? REG[r].status : `${REG[r].status} · đang xem kỳ ${vnDate(d).slice(0, 5)}`;
  $('kqStatus').className = 'small ' + (list ? 'muted' : 'warn');
  if (!list) { $('kqTable').innerHTML = '<p class="muted">Ngày này chưa có kết quả.</p>'; $('kqLoto').innerHTML = ''; return; }
  $('kqTable').innerHTML = resultTable(list, r);
  $('kqLoto').innerHTML = `<table><tr><th>Đầu</th>${list.map(s => `<th>${esc(s.n)}</th>`).join('')}</tr>` +
    Array.from({ length: 10 }, (_, h) => `<tr><td><b>${h}</b></td>${list.map(s => `<td>${S.tails(s.g).filter(t => t[0] == h).map(t => t[1]).sort().join(', ')}</td>`).join('')}</tr>`).join('') + '</table>';
}

// Gợi ý vui hôm nay + ngày mai (bốc ngẫu nhiên theo ngày + đài => ai mở cũng thấy giống nhau)
function picksTable(date, names, res) {
  const len = S.REGIONS[CUR].len;
  return `<table class="tmr">${names.map(name => {
    const p = S.dailyPicks(date, name, 5, len);
    const st = res && res.find(s => s.n === name), set = st ? new Set(S.tails(st.g)) : null;
    return `<tr><td class="nm">${esc(name)}</td><td>${p.lucky.map(n => `<span class="chip ${set && set.has(n) ? 'hit' : ''}">${n}</span>`).join('')}</td><td class="tk">${p.ticket}</td></tr>`;
  }).join('')}</table>`;
}
function renderPicks() {
  const r = CUR, R = S.REGIONS[r], { db, MAP, DATES } = REG[r];
  const today = S.stationsOn(db, TODAY), res = db.draws[TODAY];
  $('kqToday').innerHTML = today.length ? picksTable(TODAY, today, res) + (res ? '<p class="small muted">Số xanh = đã về hôm nay.</p>' : '') : '<p class="muted small">Chưa rõ lịch quay hôm nay.</p>';
  const tmr = S.addDays(TODAY, 1), tn = S.stationsOn(db, tmr);
  $('kqTmrDate').textContent = fullDate(tmr);
  $('kqTmr').innerHTML = tn.length ? picksTable(tmr, tn) : '<p class="muted small">Chưa rõ lịch quay ngày mai.</p>';
  // Hôm qua trúng bao nhiêu + 30 ngày
  const prev = DATES.filter(d => d < TODAY), last = prev.at(-1);
  if (last) {
    const rows = db.draws[last].map(s => {
      const p = S.dailyPicks(last, s.n).lucky, set = new Set(S.tails(s.g));
      return `<tr><td>${esc(s.n)}</td><td>${p.map(n => `<span class="chip ${set.has(n) ? 'hit' : ''}">${n}</span>`).join(' ')}</td><td><b>${p.filter(n => set.has(n)).length}/5</b></td></tr>`;
    }).join('');
    let hit = 0, n = 0;
    for (const d of prev.slice(-30)) for (const s of db.draws[d]) {
      const set = new Set(S.tails(s.g)); hit += S.dailyPicks(d, s.n).lucky.filter(x => set.has(x)).length; n++;
    }
    $('yesterday').innerHTML = `<p class="muted small">${fullDate(last)}</p><div class="scroll"><table><tr><th>Đài</th><th>Số đã gợi ý</th><th>Trúng</th></tr>${rows}</table></div>
      <p class="small">30 ngày gần nhất: trung bình <b>${(hit / (n || 1)).toFixed(2)}</b>/5 số trúng mỗi đài — đúng mức bốc bừa (~${S.expectedRandom(MAP, 5).toFixed(2)}).</p>`;
  }
  const share = [`🎲 PLT Xổ Số – ${R.label} ${fullDate(TODAY)}`, ...today.map(n => { const p = S.dailyPicks(TODAY, n, 5, R.len); return `• ${n}: ${p.lucky.join(' ')} | vé ${p.ticket}`; }),
    'Xem KQ, dò vé miễn phí: ' + location.origin, 'Gợi ý mang tính giải trí. Phát Lộc Tech – 0932 685 794'];
  $('shareText').value = share.join('\n');
}

// ---------- Thống kê ----------
let ST_READY = false;
async function openStats() {
  if (!ST_READY) {
    ST_READY = true;
    $('stRegion').value = ['mn', 'mt', 'mb'].includes(CUR) ? CUR : 'mn';
    $('stRegion').onchange = () => fillStations();
    $('stStation').onchange = $('stWindow').onchange = $('stSort').onchange = renderStats;
    document.querySelectorAll('#stView button').forEach(b => b.onclick = () => {
      document.querySelectorAll('#stView button').forEach(x => x.classList.toggle('on', x === b));
      const bar = b.dataset.v === 'bar';
      $('stHeat').hidden = bar; $('stBar').hidden = !bar; $('stSort').hidden = !bar;
      renderStats();
    });
    $('pfStation').onchange = renderProof;
    $('proofBox').addEventListener('toggle', () => $('proofBox').open && renderProof());
  }
  await fillStations();
}
async function fillStations() {
  const r = $('stRegion').value, { db, MAP } = await loadRegion(r);
  const names = Object.keys(MAP).sort(byName), today = S.stationsOn(db, TODAY);
  $('stStation').innerHTML = names.map(n => `<option ${n === today[0] ? 'selected' : ''}>${esc(n)}</option>`).join('');
  $('pfStation').innerHTML = `<option value="">Tất cả đài ${S.REGIONS[r].full}</option>` + names.map(n => `<option>${esc(n)}</option>`).join('');
  renderStats();
  if ($('proofBox').open) renderProof();
}
function renderStats() {
  const r = $('stRegion').value, { MAP } = REG[r] || {};
  if (!MAP) return;
  const name = $('stStation').value, w = +$('stWindow').value;
  const all = MAP[name] || [], hist = w ? all.slice(-w) : all;
  if (!hist.length) { $('stInfo').textContent = 'Chưa có dữ liệu.'; return; }
  const f = S.freq(hist), g = S.gan(all);
  const lo = hist.reduce((a, h) => a + S.tails(h.g).length, 0);
  const vals = Object.values(f), max = Math.max(...vals), min = Math.min(...vals);
  $('stInfo').textContent = `${hist.length} kỳ quay (${vnDate(hist[0].date)} → ${vnDate(hist.at(-1).date)}), ${lo.toLocaleString('vi-VN')} lô. Trung bình mỗi số về ${(lo / 100).toFixed(1)} lần.`;
  $('stHeat').innerHTML = S.NUMS.map(n => {
    const t = max === min ? 0.5 : (f[n] - min) / (max - min);
    return `<div style="background:hsl(${220 - t * 200},70%,${92 - t * 42}%);color:${t > .6 ? '#fff' : '#1d2433'}" title="${n}: ${f[n]} lần, ${g[n]} kỳ chưa về">${n}<small>${f[n]}</small></div>`;
  }).join('');
  $('stBar').innerHTML = barChart(f, g, $('stSort').value);
  const tbl = rows => `<table class="list">${rows.map(([n, v, sub]) => `<tr><td><span class="chip">${n}</span></td><td>${v}</td><td class="muted small">${sub || ''}</td></tr>`).join('')}</table>`;
  $('stHot').innerHTML = tbl(topK(f, 8).map(([n, c]) => [n, c + ' lần', g[n] + ' kỳ chưa về']));
  $('stCold').innerHTML = tbl(topK(f, 8, 1).map(([n, c]) => [n, c + ' lần', g[n] + ' kỳ chưa về']));
  $('stGan').innerHTML = tbl(topK(g, 8).map(([n, c]) => [n, c + ' kỳ', f[n] + ' lần']));
  const head = Array(10).fill(0), tail = Array(10).fill(0);
  for (const n of S.NUMS) { head[n[0]] += f[n]; tail[n[1]] += f[n]; }
  const hmax = Math.max(...head, ...tail);
  $('stHeadTail').innerHTML = `<table class="list"><tr><th>Số</th><th>Đầu</th><th>Đuôi</th></tr>${head.map((h, i) =>
    `<tr><td><b>${i}</b></td><td><div class="bar" style="width:${h / hmax * 100}%"></div>${h}</td><td><div class="bar" style="width:${tail[i] / hmax * 100}%;background:var(--green)"></div>${tail[i]}</td></tr>`).join('')}</table>`;
  const c = S.chiSquare(f);
  $('stChi').innerHTML = c.total < 500 ? 'Cần thêm dữ liệu để kiểm tra độ ngẫu nhiên.' :
    `<b>Kiểm tra độ ngẫu nhiên (chi-bình phương):</b> p = ${c.p.toFixed(3)}. ` + (c.p > 0.05
      ? `<span class="good">Phân bố các cặp số giống hệt ngẫu nhiên</span> – chênh lệch nhiều/ít chỉ là dao động bình thường, không phải "cầu".`
      : `<span class="bad">Có độ lệch đáng chú ý</span> – nhưng với nhiều đài × nhiều phạm vi, thỉnh thoảng gặp p nhỏ là bình thường; cần thêm dữ liệu trước khi kết luận.`);
}

// Biểu đồ cột 100 số (SVG). 5 số cao nhất tô cam, đường nét đứt = mức trung bình
function barChart(f, g, sort, keys = S.NUMS, small = false) {
  const rows = keys.map(n => [n, f[n]]);
  if (sort === 'desc') rows.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const max = Math.max(...rows.map(r => r[1])) || 1;
  const avg = rows.reduce((a, r) => a + r[1], 0) / rows.length;
  const top = new Set(rows.slice().sort((a, b) => b[1] - a[1]).slice(0, 5).map(r => r[0]));
  const bw = small ? 11 : 15, gap = small ? 2 : 3, H = small ? 100 : 160, top0 = 16, W = rows.length * (bw + gap) + 30;
  const y = v => top0 + H - (v / max) * H;
  const bars = rows.map(([n, v], i) => {
    const x = 28 + i * (bw + gap), hot = top.has(n);
    return `<g><title>${n}: ${v} lần · ${g[n]} kỳ chưa về</title>
      <rect x="${x}" y="${y(v)}" width="${bw}" height="${top0 + H - y(v)}" rx="2" fill="${hot ? 'var(--orange)' : 'var(--navy)'}" opacity="${hot ? 1 : .75}"/>
      ${hot || (sort === 'desc' && i < 10) ? `<text x="${x + bw / 2}" y="${y(v) - 4}" class="bv">${v}</text>` : ''}
      <text x="${x + bw / 2}" y="${top0 + H + 13}" class="bl ${hot ? 'hot' : ''}">${n}</text></g>`;
  }).join('');
  const ticks = [0, .5, 1].map(t => Math.round(max * t)).map(v => `<text x="22" y="${y(v) + 3}" class="ax">${v}</text><line x1="26" x2="${W}" y1="${y(v)}" y2="${y(v)}" class="grid"/>`).join('');
  return `<svg class="barsvg" viewBox="0 0 ${W} ${top0 + H + 20}" width="${W}" height="${top0 + H + 20}">${ticks}${bars}
    <line x1="26" x2="${W}" y1="${y(avg)}" y2="${y(avg)}" class="avg"/><text x="${W - 4}" y="${y(avg) - 4}" class="ax" text-anchor="end">TB ${avg.toFixed(1)}</text></svg>
    <p class="muted small">🟧 5 số về nhiều nhất · nét đứt = mức trung bình. Vuốt ngang để xem hết ${rows.length} số.</p>`;
}

// ---------- Kiểm chứng (trong tab Thống kê) ----------
const proofCache = {};
function renderProof() {
  const r = $('stRegion').value, st = $('pfStation').value, key = r + '|' + st, { MAP } = REG[r] || {};
  if (!MAP) return;
  const map = st ? { [st]: MAP[st] } : MAP;
  if (!proofCache[key]) {
    $('pfTable').innerHTML = '<p class="muted">Đang tính…</p>';
    setTimeout(() => {
      proofCache[key] = { exp: S.expectedRandom(map, 10), rows: Object.entries(S.STRATEGIES).map(([k, s]) => ({ k, name: s.name, ...S.backtest(map, k, 10) })) };
      renderProof();
    }, 30);
    return;
  }
  const { exp, rows } = proofCache[key];
  $('pfTable').innerHTML = `<table class="small"><tr><th>Chiến lược (10 số/kỳ)</th><th>Số kỳ thử</th><th>TB trúng</th><th>Kỳ có ≥1 số</th><th>So với bốc bừa</th></tr>` +
    rows.map(x => {
      const diff = x.mean - exp, same = Math.abs(diff) <= x.ci;
      return `<tr><td style="text-align:left">${x.name}</td><td>${x.n.toLocaleString('vi-VN')}</td><td><b>${x.mean.toFixed(2)}</b> ± ${x.ci.toFixed(2)}</td><td>${(x.anyHit * 100).toFixed(1)}%</td>
        <td class="${same ? '' : diff > 0 ? 'good' : 'bad'}">${same ? 'Ngang nhau' : (diff > 0 ? 'Hơn ' : 'Kém ') + Math.abs(diff).toFixed(2)}</td></tr>`;
    }).join('') + `<tr><td style="text-align:left"><i>Lý thuyết: bốc bừa 10 số</i></td><td>–</td><td><b>${exp.toFixed(2)}</b></td><td>–</td><td>Mốc chuẩn</td></tr></table>`;
  const beaters = rows.filter(x => x.k !== 'random' && x.mean - exp > x.ci);
  $('pfVerdict').innerHTML = beaters.length
    ? `Có chiến lược nhỉnh hơn bốc bừa trong mẫu này (${beaters.map(x => x.name).join(', ')}). Với nhiều chiến lược × nhiều đài, chuyện này có thể xảy ra do may rủi – cần theo dõi thêm trước khi tin.`
    : `<b>Kết luận:</b> Không chiến lược thống kê nào trúng nhiều hơn bốc bừa một cách đáng kể (± là sai số 95%). Vì vậy số gợi ý trên trang được bốc ngẫu nhiên.`;
}

// ---------- Dò vé nhanh ----------
let CK_READY = false;
const isVL = t => t in V.GAMES;
async function openCheck() {
  if (!CK_READY) {
    CK_READY = true;
    $('ckType').value = ['mn', 'mt', 'mb'].includes(CUR) ? CUR : 'mn';
    $('ckType').onchange = prepCheck;
    $('ckDate').addEventListener('change', fillCkStations);
    $('ckBtn').onclick = runCheck;
  }
  await prepCheck();
}
async function ckDates(t) {
  if (isVL(t)) return (await loadGame(t)).map(d => d.date);
  return (await loadRegion(t)).DATES;
}
async function prepCheck() {
  const t = $('ckType').value, dates = await ckDates(t);
  setDateRange($('ckDate'), dates, dates.at(-1));
  $('ckStWrap').hidden = isVL(t);
  $('ckHint').textContent = isVL(t) ? `Dãy 6 số (01–${V.GAMES[t].max}), cách nhau bằng dấu cách – mỗi dòng 1 vé`
    : `Số vé ${S.REGIONS[t].len} chữ số – mỗi dòng 1 vé, dò nhiều vé cùng lúc`;
  $('ckTickets').placeholder = isVL(t) ? 'Ví dụ: 05 23 27 35 38 45' : t === 'mb' ? 'Ví dụ: 75334' : 'Ví dụ: 830055';
  $('ckResult').innerHTML = '';
  fillCkStations();
}
async function fillCkStations() {
  const t = $('ckType').value, d = $('ckDate').value;
  if (isVL(t)) { const ok = (await loadGame(t)).some(x => x.date === d); dowLabel($('ckDow'), d, ok, '⚠ Không có kỳ quay ngày này'); return; }
  const list = REG[t].db.draws[d];
  dowLabel($('ckDow'), d, !!list, '⚠ Chưa có kết quả ngày này');
  $('ckStation').innerHTML = '<option value="">Tất cả đài trong ngày</option>' + (list || []).map(s => `<option>${esc(s.n)}</option>`).join('');
}
async function runCheck() {
  const t = $('ckType').value, d = $('ckDate').value, out = $('ckResult');
  if (isVL(t)) return runCheckVL(t, d, out);
  const R = S.REGIONS[t], all = REG[t].db.draws[d];
  if (!all) { out.innerHTML = '<div class="lose">Ngày này chưa có kết quả, đại ca chọn ngày khác trên lịch nhé.</div>'; return; }
  const tickets = [...$('ckTickets').value.matchAll(/\d+/g)].map(x => x[0]);
  if (!tickets.length) { out.innerHTML = `<div class="lose">Nhập số vé ${R.len} chữ số nhé.</div>`; return; }
  const st = $('ckStation').value, list = all.filter(s => !st || s.n === st);
  out.innerHTML = tickets.map(tk => {
    if (tk.length !== R.len) return `<div class="lose"><b>${esc(tk)}</b>: vé ${R.label} phải đủ ${R.len} chữ số.</div>`;
    const wins = list.flatMap(s => S.checkTicket(tk, s.g, t).map(w => ({ ...w, st: s.n })));
    if (!wins.length) return `<div class="lose"><b>${tk}</b> – Chưa trúng giải nào (${esc(st || 'tất cả đài')}, ${vnDate(d)}).</div>`;
    const total = wins.reduce((a, w) => a + (w.value || 0), 0);
    return `<div class="win">🎉 <b>${tk}</b> trúng ${wins.length} giải${total ? ` – tổng ~<b>${money(total)}</b>` : ''}<ul>${wins.map(w =>
      `<li>${esc(w.st)}: <b>${w.name}</b> (${w.num})${w.value ? ' – ' + money(w.value) : ''}</li>`).join('')}</ul></div>`;
  }).join('');
}
async function runCheckVL(game, d, out) {
  const g = V.GAMES[game], draw = (await loadGame(game)).find(x => x.date === d);
  if (!draw) { out.innerHTML = `<div class="lose">Ngày này không có kỳ quay ${g.name}, đại ca chọn ngày khác trên lịch nhé.</div>`; return; }
  const lines = $('ckTickets').value.split('\n').map(l => [...l.matchAll(/\d+/g)].map(x => +x[0])).filter(a => a.length);
  if (!lines.length) { out.innerHTML = '<div class="lose">Nhập dãy 6 số nhé.</div>'; return; }
  const set = new Set(draw.n);
  out.innerHTML = `<p class="small muted">Kỳ #${draw.k}: ${draw.n.map(V.p2).join(' ')}${draw.b ? ' | ' + V.p2(draw.b) : ''}</p>` + lines.map(nums => {
    if (nums.length !== 6 || new Set(nums).size !== 6 || nums.some(n => n < 1 || n > g.max))
      return `<div class="lose"><b>${esc(nums.map(V.p2).join(' '))}</b>: cần đúng 6 số khác nhau từ 01 đến ${g.max}.</div>`;
    const r = V.checkTicket(game, nums, draw);
    const show = nums.map(n => `<span class="chip ${set.has(n) ? 'hit' : ''}">${V.p2(n)}</span>`).join('');
    return r.name ? `<div class="win">🎉 ${show} – trùng ${r.match} số: <b>${r.name}</b> – ${money(r.value)}</div>`
      : `<div class="lose">${show} – trùng ${r.match} số, chưa trúng giải.</div>`;
  }).join('');
}

// ---------- Vietlott ----------
const VL = { game: 'mega645', data: {}, ready: false };
async function loadGame(game) {
  if (!VL.data[game]) {
    try { VL.data[game] = V.toList(await fetch(`/data/${game}.json`, { cache: 'no-cache' }).then(r => r.json())); }
    catch { VL.data[game] = []; }
  }
  return VL.data[game];
}
async function initVietlott() {
  if (!VL.ready) {
    VL.ready = true;
    document.querySelectorAll('#vlGame button').forEach(b => b.onclick = () => {
      document.querySelectorAll('#vlGame button').forEach(x => x.classList.toggle('on', x === b));
      VL.game = b.dataset.g; renderVietlott();
    });
    $('vlWin').onchange = $('vlSort').onchange = renderVlStats;
    const step = k => {
      const list = VL.data[VL.game] || [], cur = $('vlDate').value;
      const i = list.findIndex(d => d.date === cur);
      const next = i >= 0 ? list[i + k] : (k < 0 ? list.filter(d => d.date < cur).at(-1) : list.find(d => d.date > cur));
      if (next) { $('vlDate').value = next.date; renderVlDraw(); }
    };
    $('vlPrev').onclick = () => step(-1);
    $('vlNext2').onclick = () => step(1);
    $('vlDate').addEventListener('change', renderVlDraw);
    $('vlDate').addEventListener('click', e => { try { e.target.showPicker(); } catch {} });
  }
  renderVietlott();
}
const balls = (nums, bonus) => nums.map(n => `<span class="ball">${V.p2(n)}</span>`).join('') + (bonus ? `<span class="ball bonus" title="Số đặc biệt">${V.p2(bonus)}</span>` : '');
async function renderVietlott() {
  const game = VL.game, g = V.GAMES[game];
  const list = await loadGame(game);
  if (!list.length) { $('vlLatest').innerHTML = '<p class="muted">Đang tải dữ liệu Vietlott lần đầu, vui lòng quay lại sau ít phút.</p>'; $('vlNext').innerHTML = ''; return; }
  const last = list.at(-1);
  setDateRange($('vlDate'), list.map(d => d.date), last.date);
  renderVlDraw();
  // Gợi ý vui kỳ tới
  const next = V.nextDraw(game, TODAY, last.date === TODAY);
  const sets = [0, 1, 2].map(i => V.pick(`${next}|${game}|${i}`, g.max));
  $('vlNextDate').textContent = '· ' + fullDate(next);
  $('vlNext').innerHTML = sets.map(s => `<div class="balls sm">${balls(s)}</div>`).join('') +
    `<p class="small muted">${last.p[0][0] ? `Kỳ #${last.k} có ${last.p[0][0]} vé trúng Jackpot, quỹ kỳ tới quay về mức khởi điểm.` : `Jackpot đang ở <b>${money(last.p[0][1])}</b>, chưa ai trúng.`}<br>Xác suất trúng Jackpot: <b>1/${V.oneIn(g.max).toLocaleString('vi-VN')}</b>. Số bốc ngẫu nhiên, chỉ để vui.</p>`;
  renderVlStats();
}
// Kết quả 1 kỳ (theo ngày chọn trên thanh tab)
function renderVlDraw() {
  const game = VL.game, g = V.GAMES[game], list = VL.data[game] || [], d = $('vlDate').value;
  const draw = list.find(x => x.date === d);
  $('vlDateLbl').textContent = d ? `${DOW[S.weekday(d)]}, ${vnDate(d)}` : '';
  const sched = g.days.map(x => (x ? 'T' + (x + 1) : 'CN')).join(', ');
  $('vlInfo').textContent = draw ? `Kỳ #${draw.k} · quay ${sched} lúc 18h` : `⚠ Không có kỳ quay ngày này (quay ${sched})`;
  $('vlInfo').className = 'small ' + (draw ? 'muted' : 'warn');
  if (!draw) { $('vlLatest').innerHTML = `<p class="muted">Ngày này không có kỳ quay ${g.name}.</p>`; return; }
  const isLast = draw === list.at(-1);
  $('vlLatest').innerHTML = `<div class="row between"><h2 style="margin:0">${g.name} · Kỳ #${draw.k}</h2><span class="small muted">${fullDate(draw.date)}${isLast ? ' · mới nhất' : ''}</span></div>
    <div class="balls big">${balls(draw.n, draw.b)}</div>
    <table class="list vlprize"><tr><th style="text-align:left">Giải</th><th>Trùng khớp</th><th>Số vé trúng</th><th style="text-align:right">Giá trị</th></tr>${draw.p.map((r, i) =>
      `<tr><td style="text-align:left"><b>${g.prizes[i]}</b></td><td class="small">${matchText(game, i)}</td><td>${r[0].toLocaleString('vi-VN')}</td><td style="text-align:right"><b>${money(r[1])}</b></td></tr>`).join('')}</table>
    <p class="small muted">${g.bonus ? 'Bóng đỏ là số đặc biệt, chỉ dùng cho Jackpot 2 (trùng 5 số + số đặc biệt). ' : ''}Giá trị Jackpot là số tiền của kỳ này. Xem kỳ khác: bấm ◀ ▶ hoặc chọn ngày trên thanh tab.</p>`;
}
function matchText(game, i) {
  const t = game === 'mega645' ? ['6 số', '5 số', '4 số', '3 số'] : ['6 số', '5 số + số ĐB', '5 số', '4 số', '3 số'];
  return t[i] || '';
}
const vlProofCache = {};
function renderVlStats() {
  const game = VL.game, g = V.GAMES[game], all = VL.data[game] || [];
  if (!all.length) return;
  const w = +$('vlWin').value, list = w ? all.slice(-w) : all;
  const keys = V.keysOf(g.max), f = V.freq(list, g.max), ga = V.gan(all, g.max);
  $('vlBar').innerHTML = barChart(f, ga, $('vlSort').value, keys, true);
  $('vlGan').innerHTML = `<table class="list">${Object.entries(ga).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([n, c]) =>
    `<tr><td><span class="ball sm1">${n}</span></td><td>${c} kỳ chưa về</td><td class="muted small">${f[n]} lần</td></tr>`).join('')}</table>`;
  if (!vlProofCache[game]) {
    const exp = 36 / g.max, ge3 = [3, 4, 5, 6].reduce((a, m) => a + V.probMatch(g.max, m), 0);
    vlProofCache[game] = { exp, ge3, rows: Object.entries(V.STRATS).map(([k, s]) => ({ k, name: s.name, ...V.backtest(all, g.max, k) })) };
  }
  const { exp, ge3, rows } = vlProofCache[game];
  $('vlProof').innerHTML = `<table class="small"><tr><th>Cách chọn</th><th>TB trùng</th><th>≥3 số</th></tr>${rows.map(r => {
    const same = Math.abs(r.mean - exp) <= r.ci;
    return `<tr><td style="text-align:left">${r.name}</td><td class="${same ? '' : r.mean > exp ? 'good' : 'bad'}">${r.mean.toFixed(2)} ± ${r.ci.toFixed(2)}</td><td>${(r.ge3 * 100).toFixed(1)}%</td></tr>`;
  }).join('')}<tr><td style="text-align:left"><i>Lý thuyết bốc bừa</i></td><td><b>${exp.toFixed(2)}</b></td><td>${(ge3 * 100).toFixed(1)}%</td></tr></table>
  <p class="small muted">${rows[0].n} kỳ thử. Mọi cách chọn đều quanh mức bốc bừa.</p>`;
  const c = S.chiSquare(f);
  $('vlChi').innerHTML = `<b>Kiểm tra độ ngẫu nhiên:</b> p = ${c.p.toFixed(3)} – ` + (c.p > 0.05
    ? '<span class="good">các số ra đều như ngẫu nhiên</span>, chênh lệch cao/thấp trên biểu đồ chỉ là dao động bình thường.'
    : '<span class="bad">có độ lệch</span>, nhưng với nhiều phạm vi thử thì thỉnh thoảng gặp p nhỏ là bình thường.');
}

initKQ();
setupTabs();
