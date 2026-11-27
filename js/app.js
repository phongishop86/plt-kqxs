import * as S from './stats.js';
import * as V from './vietlott.js';

const $ = id => document.getElementById(id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = v => v.toLocaleString('vi-VN') + 'đ';
const DOW = ['Chủ nhật', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy'];
const vnDate = iso => { const [y, m, d] = iso.split('-'); return `${d}/${m}/${y}`; };
const fullDate = iso => `${DOW[S.weekday(iso)]}, ${vnDate(iso)}`;
const todayVN = () => new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);

let db, MAP, DATES, TODAY;

async function init() {
  try {
    db = await fetch('/data/xsmn.json', { cache: 'no-cache' }).then(r => r.json());
  } catch { db = { draws: {} }; }
  MAP = S.byStation(db);
  DATES = Object.keys(db.draws).sort();
  TODAY = todayVN();
  $('loading').hidden = true;
  if (!DATES.length) {
    $('loading').hidden = false;
    $('loading').textContent = 'Chưa có dữ liệu. Hệ thống đang tải kết quả lần đầu, vui lòng quay lại sau ít phút.';
    return;
  }
  if (db.updated) $('updated').textContent = 'Cập nhật: ' + new Date(db.updated).toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh', hour: '2-digit', minute: '2-digit', day: '2-digit', month: '2-digit' });
  renderToday();
  initCheck();
  initResults();
  initStats();
  initProof();
  setupTabs();
}

// ---------- Tabs ----------
function setupTabs() {
  const show = name => {
    if (!$('tab-' + name)) name = 'today';
    document.querySelectorAll('.tab').forEach(t => (t.hidden = t.id !== 'tab-' + name));
    document.querySelectorAll('.tabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
    if (name === 'proof') renderProof();
    if (name === 'vietlott') initVietlott();
  };
  document.querySelectorAll('[data-tab],[data-go]').forEach(b => b.addEventListener('click', e => {
    e.preventDefault(); const n = b.dataset.tab || b.dataset.go; history.replaceState(null, '', '#' + n); show(n); scrollTo(0, 0);
  }));
  addEventListener('hashchange', () => show(location.hash.slice(1)));
  show(location.hash.slice(1) || 'today');
}

const histBefore = (name, date) => (MAP[name] || []).filter(h => h.date < date);
const topK = (obj, k, dir = -1) => Object.entries(obj).sort((a, b) => dir * (a[1] - b[1]) || a[0].localeCompare(b[0])).slice(0, k);

// ---------- Hôm nay ----------
function renderToday() {
  const names = S.stationsOn(db, TODAY);
  const res = db.draws[TODAY];
  $('todayTitle').textContent = 'Hôm nay ' + fullDate(TODAY);
  $('todayStations').textContent = names.length ? (res ? '✅ Đã có kết quả' : '⏰ Quay lúc 16h15') : '';
  const share = [`🎲 PLT Xổ Số – ${fullDate(TODAY)}`];
  $('todayCards').innerHTML = names.map(name => {
    const hist = histBefore(name, TODAY);
    const p = S.dailyPicks(TODAY, name);
    const hot = topK(S.freq(hist.slice(-52)), 4);
    const gan = topK(S.gan(hist), 3);
    const r = res && res.find(s => s.n === name);
    const set = r ? new Set(S.tails(r.g)) : null;
    const hit = n => (set && set.has(n) ? 'hit' : '');
    share.push(`• ${name}: ${p.lucky.join(' ')} | vé ${p.ticket}`);
    return `<div class="card st-card">
      <div class="row between"><h3>${esc(name)} <span class="code">${esc(hist.at(-1)?.c || '')}</span></h3><span class="ticket" title="Vé gợi ý">🎫 ${p.ticket}</span></div>
      <div class="chips">${p.lucky.map(n => `<span class="chip lucky ${hit(n)}">${n}</span>`).join('')}</div>
      <div class="mini"><span title="Về nhiều 52 kỳ gần">🔥 ${hot.map(([n]) => `<b class="${hit(n)}">${n}</b>`).join(' ')}</span>
        <span title="Lâu chưa về">⏳ ${gan.map(([n, c]) => `<b class="${hit(n)}">${n}</b><sub>${c}</sub>`).join(' ')}</span></div>
      ${r ? `<div class="mini">KQ: G8 <b>${r.g[0][0]}</b> · ĐB <b class="db">${r.g[8][0]}</b></div>` : ''}
    </div>`;
  }).join('');
  share.push('Dò vé & xem thống kê miễn phí: ' + location.origin, 'Gợi ý mang tính giải trí. Phát Lộc Tech – 0932 685 794');
  $('shareText').value = share.join('\n');
  $('copyShare').onclick = async () => {
    try { await navigator.clipboard.writeText($('shareText').value); } catch { $('shareText').select(); document.execCommand('copy'); }
    $('copyShare').textContent = '✅ Đã chép';
    setTimeout(() => ($('copyShare').textContent = '📋 Sao chép'), 1500);
  };
  renderTomorrow();
  renderYesterday();
}

// Gợi ý vui cho ngày mai: cùng thuật toán bốc ngẫu nhiên theo ngày => mai mở trang sẽ thấy đúng các số này
function renderTomorrow() {
  const d = S.addDays(TODAY, 1);
  const names = S.stationsOn(db, d);
  $('tmrTitle').textContent = '🔮 Gợi ý vui ngày mai';
  $('tmrStations').textContent = fullDate(d);
  $('tmrCards').innerHTML = names.length ? `<table class="tmr">${names.map(name => {
    const p = S.dailyPicks(d, name);
    return `<tr><td class="nm">${esc(name)}</td><td>${p.lucky.map(n => `<span class="chip">${n}</span>`).join('')}</td><td class="tk">${p.ticket}</td></tr>`;
  }).join('')}</table>` : '<p class="muted small">Chưa xác định lịch quay ngày mai.</p>';
}

function renderYesterday() {
  const prev = DATES.filter(d => d < TODAY);
  const last = prev.at(-1);
  if (!last) { $('yesterday').textContent = 'Chưa có dữ liệu.'; return; }
  const rows = db.draws[last].map(s => {
    const p = S.dailyPicks(last, s.n).lucky;
    const set = new Set(S.tails(s.g));
    const h = p.filter(n => set.has(n));
    return `<tr><td>${esc(s.n)}</td><td>${p.map(n => `<span class="chip ${set.has(n) ? 'hit' : ''}">${n}</span>`).join(' ')}</td><td><b>${h.length}/5</b></td></tr>`;
  }).join('');
  // Thành tích 30 ngày gần nhất của "số may mắn" so với kỳ vọng ngẫu nhiên
  let hit = 0, n = 0;
  for (const d of prev.slice(-30)) for (const s of db.draws[d]) {
    const set = new Set(S.tails(s.g));
    hit += S.dailyPicks(d, s.n).lucky.filter(x => set.has(x)).length; n++;
  }
  const exp = S.expectedRandom(MAP, 5);
  $('yesterday').innerHTML = `<p class="muted">${fullDate(last)}</p>
    <div class="scroll"><table><tr><th>Đài</th><th>Số may mắn đã gợi ý</th><th>Trúng</th></tr>${rows}</table></div>
    <p class="small">30 ngày gần nhất: trung bình <b>${(hit / (n || 1)).toFixed(2)}</b>/5 số trúng mỗi đài — đúng như kỳ vọng bốc bừa (~${exp.toFixed(2)}). Minh bạch, không tô vẽ.</p>`;
}

// ---------- Dò vé ----------
// Ô chọn ngày dạng lịch, giới hạn trong khoảng có dữ liệu
function setupDate(input, dowEl, onChange) {
  input.min = DATES[0]; input.max = DATES.at(-1); input.value = DATES.at(-1);
  const upd = () => {
    const v = input.value;
    dowEl.textContent = !v ? '' : db.draws[v] ? DOW[S.weekday(v)] : '⚠ Chưa có kết quả ngày này';
    dowEl.classList.toggle('warn', !!v && !db.draws[v]);
    onChange(v);
  };
  input.addEventListener('change', upd);
  upd();
}

function initCheck() {
  setupDate($('ckDate'), $('ckDow'), d => {
    $('ckStation').innerHTML = '<option value="">Tất cả đài trong ngày</option>' +
      (db.draws[d] || []).map(s => `<option>${esc(s.n)}</option>`).join('');
  });
  $('ckBtn').onclick = () => {
    const tickets = [...$('ckTickets').value.matchAll(/\d+/g)].map(x => x[0]);
    const out = $('ckResult');
    if (!tickets.length) { out.innerHTML = '<div class="lose">Đại ca nhập số vé 6 chữ số nhé.</div>'; return; }
    const date = $('ckDate').value, st = $('ckStation').value;
    if (!db.draws[date]) { out.innerHTML = '<div class="lose">Ngày này chưa có kết quả, đại ca chọn ngày khác trên lịch nhé.</div>'; return; }
    const list = db.draws[date].filter(s => !st || s.n === st);
    out.innerHTML = tickets.map(t => {
      if (t.length !== 6) return `<div class="lose"><b>${esc(t)}</b>: số vé phải đủ 6 chữ số.</div>`;
      const wins = list.flatMap(s => S.checkTicket(t, s.g).map(w => ({ ...w, st: s.n })));
      if (!wins.length) return `<div class="lose"><b>${t}</b> – Chưa trúng giải nào (${esc(st || 'tất cả đài')}, ${vnDate(date)}). Chúc may mắn lần sau!</div>`;
      const total = wins.reduce((a, w) => a + w.value, 0);
      return `<div class="win">🎉 <b>${t}</b> trúng ${wins.length} giải – tổng ~<b>${money(total)}</b><ul>${wins.map(w =>
        `<li>${esc(w.st)}: <b>${w.name}</b> (${w.num}) – ${money(w.value)}</li>`).join('')}</ul></div>`;
    }).join('');
  };
}

// ---------- Kết quả ----------
function initResults() {
  const step = k => {
    const cur = $('rsDate').value, i = DATES.indexOf(cur);
    const next = i >= 0 ? DATES[i + k] : (k < 0 ? DATES.filter(d => d < cur).at(-1) : DATES.find(d => d > cur));
    if (next) { $('rsDate').value = next; $('rsDate').dispatchEvent(new Event('change')); }
  };
  $('rsPrev').onclick = () => step(-1);
  $('rsNext').onclick = () => step(1);
  setupDate($('rsDate'), $('rsDow'), renderResults);
}
function renderResults() {
  const list = db.draws[$('rsDate').value];
  if (!list) { $('rsTable').innerHTML = '<p class="muted">Ngày này chưa có kết quả.</p>'; $('rsLoto').innerHTML = ''; return; }
  const cls = ['g8', '', '', '', '', '', '', '', 'db'];
  $('rsTable').innerHTML = `<table class="kq"><tr><th></th>${list.map(s => `<th>${esc(s.n)}<br><small>${esc(s.c)}</small></th>`).join('')}</tr>` +
    S.PRIZE_NAMES.map((p, i) => `<tr class="${cls[i]}"><td class="prize">${p}</td>${list.map(s => `<td>${s.g[i].map(n => `<div>${n}</div>`).join('')}</td>`).join('')}</tr>`).join('') + '</table>';
  $('rsLoto').innerHTML = `<h2>Lô tô (2 số cuối) theo đầu</h2><table><tr><th>Đầu</th>${list.map(s => `<th>${esc(s.n)}</th>`).join('')}</tr>` +
    Array.from({ length: 10 }, (_, h) => `<tr><td><b>${h}</b></td>${list.map(s => `<td>${S.tails(s.g).filter(t => t[0] == h).map(t => t[1]).sort().join(', ')}</td>`).join('')}</tr>`).join('') + '</table>';
}

// ---------- Thống kê ----------
function initStats() {
  const names = Object.keys(MAP).sort((a, b) => a.localeCompare(b, 'vi'));
  const todayNames = S.stationsOn(db, TODAY);
  $('stStation').innerHTML = names.map(n => `<option ${n === todayNames[0] ? 'selected' : ''}>${esc(n)}</option>`).join('');
  $('stStation').onchange = $('stWindow').onchange = $('stSort').onchange = renderStats;
  document.querySelectorAll('#stView button').forEach(b => b.onclick = () => {
    document.querySelectorAll('#stView button').forEach(x => x.classList.toggle('on', x === b));
    const bar = b.dataset.v === 'bar';
    $('stHeat').hidden = bar; $('stBar').hidden = !bar; $('stSort').hidden = !bar;
    renderStats();
  });
  renderStats();
}
function renderStats() {
  const name = $('stStation').value, w = +$('stWindow').value;
  const all = MAP[name] || [];
  const hist = w ? all.slice(-w) : all;
  const f = S.freq(hist), g = S.gan(all);
  const vals = Object.values(f), max = Math.max(...vals), min = Math.min(...vals);
  $('stInfo').textContent = `${hist.length} kỳ quay (${vnDate(hist[0]?.date || '0000-00-00')} → ${vnDate(hist.at(-1)?.date || '0000-00-00')}), ${hist.length * 18} lô. Trung bình mỗi số về ${(hist.length * 18 / 100).toFixed(1)} lần.`;
  $('stHeat').innerHTML = S.NUMS.map(n => {
    const t = max === min ? 0.5 : (f[n] - min) / (max - min);
    const bg = `hsl(${220 - t * 200},70%,${92 - t * 42}%)`;
    return `<div style="background:${bg};color:${t > .6 ? '#fff' : '#1d2433'}" title="${n}: ${f[n]} lần, ${g[n]} kỳ chưa về">${n}<small>${f[n]}</small></div>`;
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
      ? `<span class="good">Phân bố các cặp số giống hệt ngẫu nhiên</span> – chênh lệch nhiều/ít ở trên chỉ là dao động bình thường, không phải "cầu".`
      : `<span class="bad">Có độ lệch đáng chú ý</span> – nhưng với 21 đài × nhiều phạm vi, thỉnh thoảng gặp p nhỏ là bình thường; cần thêm dữ liệu trước khi kết luận.`);
}

// Biểu đồ cột 100 số (SVG). 5 số cao nhất tô cam, đường nét đứt = mức trung bình
function barChart(f, g, sort, keys = S.NUMS) {
  const rows = keys.map(n => [n, f[n]]);
  if (sort === 'desc') rows.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const max = Math.max(...rows.map(r => r[1])) || 1;
  const avg = rows.reduce((a, r) => a + r[1], 0) / rows.length;
  const top = new Set(rows.slice().sort((a, b) => b[1] - a[1]).slice(0, 5).map(r => r[0]));
  const bw = 15, gap = 3, H = 160, top0 = 18, W = rows.length * (bw + gap) + 30;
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

// ---------- Kiểm chứng ----------
let proofCache = {};
function initProof() {
  Object.keys(MAP).sort((a, b) => a.localeCompare(b, 'vi')).forEach(n => $('pfStation').insertAdjacentHTML('beforeend', `<option>${esc(n)}</option>`));
  $('pfStation').onchange = renderProof;
}
function renderProof() {
  const st = $('pfStation').value;
  const map = st ? { [st]: MAP[st] } : MAP;
  if (!proofCache[st]) {
    $('pfTable').innerHTML = '<p class="muted">Đang tính…</p>';
    setTimeout(() => {
      const exp = S.expectedRandom(map, 10);
      const rows = Object.entries(S.STRATEGIES).map(([k, s]) => ({ k, name: s.name, ...S.backtest(map, k, 10) }));
      proofCache[st] = { exp, rows };
      renderProof();
    }, 30);
    return;
  }
  const { exp, rows } = proofCache[st];
  $('pfTable').innerHTML = `<table><tr><th>Chiến lược (chọn 10 số/kỳ)</th><th>Số kỳ thử</th><th>TB trúng / 10 số</th><th>Kỳ có ≥1 số trúng</th><th>So với bốc bừa</th></tr>` +
    rows.map(r => {
      const diff = r.mean - exp, same = Math.abs(diff) <= r.ci;
      return `<tr><td style="text-align:left">${r.name}</td><td>${r.n.toLocaleString('vi-VN')}</td><td><b>${r.mean.toFixed(2)}</b> ± ${r.ci.toFixed(2)}</td><td>${(r.anyHit * 100).toFixed(1)}%</td>
        <td class="${same ? '' : diff > 0 ? 'good' : 'bad'}">${same ? 'Ngang nhau' : (diff > 0 ? 'Hơn ' : 'Kém ') + Math.abs(diff).toFixed(2)}</td></tr>`;
    }).join('') + `<tr><td style="text-align:left"><i>Lý thuyết: bốc bừa 10 số</i></td><td>–</td><td><b>${exp.toFixed(2)}</b></td><td>~${((1 - (1 - exp / 10) ** 10) * 100).toFixed(0)}%</td><td>Mốc chuẩn</td></tr></table>`;
  const beaters = rows.filter(r => r.k !== 'random' && r.mean - exp > r.ci);
  $('pfVerdict').innerHTML = beaters.length
    ? `Có chiến lược nhỉnh hơn bốc bừa trong mẫu này (${beaters.map(r => r.name).join(', ')}). Với nhiều chiến lược × nhiều đài, chuyện này có thể xảy ra do may rủi – cần theo dõi thêm trước khi tin.`
    : `<b>Kết luận:</b> Không chiến lược thống kê nào trúng nhiều hơn bốc bừa một cách đáng kể (khoảng ± là sai số 95%). Vì vậy, "số may mắn" trên trang được bốc ngẫu nhiên – trung thực và nhanh gọn như mọi phương pháp khác.`;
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
    $('vlDate').addEventListener('change', updVlDow);
    $('vlBtn').onclick = checkVl;
  }
  renderVietlott();
}
const balls = (nums, bonus) => nums.map(n => `<span class="ball">${V.p2(n)}</span>`).join('') + (bonus ? `<span class="ball bonus" title="Số đặc biệt">${V.p2(bonus)}</span>` : '');
function updVlDow() {
  const list = VL.data[VL.game] || [], v = $('vlDate').value;
  const ok = list.some(d => d.date === v);
  $('vlDow').textContent = !v ? '' : ok ? DOW[S.weekday(v)] : '⚠ Không có kỳ quay ngày này';
  $('vlDow').classList.toggle('warn', !!v && !ok);
}
async function renderVietlott() {
  const game = VL.game, g = V.GAMES[game];
  const list = await loadGame(game);
  if (!list.length) { $('vlLatest').innerHTML = '<p class="muted">Đang tải dữ liệu Vietlott lần đầu, vui lòng quay lại sau ít phút.</p>'; $('vlNext').innerHTML = ''; return; }
  const last = list.at(-1);
  $('vlInfo').textContent = `${list.length} kỳ · quay ${g.days.map(d => (d ? 'T' + (d + 1) : 'CN')).join(', ')} lúc 18h`;
  $('vlLatest').innerHTML = `<div class="row between"><h2 style="margin:0">Kỳ #${last.k}</h2><span class="small muted">${fullDate(last.date)}</span></div>
    <div class="balls">${balls(last.n, last.b)}</div>
    <table class="list small">${last.p.map((r, i) => `<tr><td style="text-align:left">${g.prizes[i]}</td><td>${r[0].toLocaleString('vi-VN')} vé</td><td style="text-align:right"><b>${money(r[1])}</b></td></tr>`).join('')}</table>`;
  const next = V.nextDraw(game, TODAY, last.date === TODAY);
  const sets = [0, 1, 2].map(i => V.pick(`${next}|${game}|${i}`, g.max));
  $('vlNext').innerHTML = `<div class="row between"><h2 style="margin:0">🔮 Gợi ý vui kỳ tới</h2><span class="small muted">${fullDate(next)}</span></div>
    ${sets.map(s => `<div class="balls sm">${balls(s)}</div>`).join('')}
    <p class="small muted">${last.p[0][0] ? `Kỳ #${last.k} có ${last.p[0][0]} vé trúng Jackpot, quỹ kỳ tới quay về mức khởi điểm.` : `Jackpot đang ở <b>${money(last.p[0][1])}</b>, chưa ai trúng.`} · Xác suất trúng Jackpot: <b>1/${V.oneIn(g.max).toLocaleString('vi-VN')}</b>. Số bốc ngẫu nhiên, chỉ để vui.</p>`;
  const vd = $('vlDate');
  vd.min = list[0].date; vd.max = last.date; vd.value = last.date; updVlDow();
  $('vlResult').innerHTML = '';
  renderVlStats();
}
function checkVl() {
  const game = VL.game, g = V.GAMES[game];
  const draw = (VL.data[game] || []).find(d => d.date === $('vlDate').value);
  const out = $('vlResult');
  if (!draw) { out.innerHTML = '<div class="lose">Ngày này không có kỳ quay ' + g.name + ', đại ca chọn ngày khác trên lịch nhé.</div>'; return; }
  const lines = $('vlTickets').value.split('\n').map(l => [...l.matchAll(/\d+/g)].map(x => +x[0])).filter(a => a.length);
  if (!lines.length) { out.innerHTML = '<div class="lose">Nhập dãy 6 số nhé.</div>'; return; }
  out.innerHTML = lines.map(nums => {
    const label = nums.map(V.p2).join(' ');
    if (nums.length !== 6 || new Set(nums).size !== 6 || nums.some(n => n < 1 || n > g.max))
      return `<div class="lose"><b>${esc(label)}</b>: cần đúng 6 số khác nhau từ 01 đến ${g.max}.</div>`;
    const r = V.checkTicket(game, nums, draw);
    const set = new Set(draw.n);
    const show = nums.map(n => `<span class="chip ${set.has(n) ? 'hit' : ''}">${V.p2(n)}</span>`).join('');
    return r.name ? `<div class="win">🎉 ${show} – trùng ${r.match} số: <b>${r.name}</b> – ${money(r.value)}</div>`
      : `<div class="lose">${show} – trùng ${r.match} số, chưa trúng giải (kỳ #${draw.k}).</div>`;
  }).join('');
}
const vlProofCache = {};
function renderVlStats() {
  const game = VL.game, g = V.GAMES[game], all = VL.data[game] || [];
  if (!all.length) return;
  const w = +$('vlWin').value, list = w ? all.slice(-w) : all;
  const keys = V.keysOf(g.max), f = V.freq(list, g.max), ga = V.gan(all, g.max);
  $('vlBar').innerHTML = barChart(f, ga, $('vlSort').value, keys);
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

init();
