// Các hàm thống kê thuần (dùng được cả trên trình duyệt lẫn Node để test)

export const PRIZE_NAMES = ['Giải tám', 'Giải bảy', 'Giải sáu', 'Giải năm', 'Giải tư', 'Giải ba', 'Giải nhì', 'Giải nhất', 'Đặc biệt'];
// Cơ cấu giải vé 10.000đ (tham khảo)
export const PRIZE_VALUE = [100000, 200000, 400000, 1000000, 3000000, 10000000, 15000000, 30000000, 2000000000];
export const PHU_DB = 50000000;
export const KHUYEN_KHICH = 6000000;

// Thông tin 3 miền. Dữ liệu mỗi đài lưu giải nhỏ trước, ĐB cuối cùng.
export const REGIONS = {
  mn: { label: 'XSMN', full: 'Miền Nam', file: 'xsmn', time: '16h15', start: 16 * 60 + 10, ready: 16 * 60 + 40, count: [1, 1, 3, 1, 7, 2, 1, 1, 1], prizes: PRIZE_NAMES, values: PRIZE_VALUE, len: 6 },
  mt: { label: 'XSMT', full: 'Miền Trung', file: 'xsmt', time: '17h15', start: 17 * 60 + 10, ready: 17 * 60 + 40, count: [1, 1, 3, 1, 7, 2, 1, 1, 1], prizes: PRIZE_NAMES, values: PRIZE_VALUE, len: 6 },
  mb: { label: 'XSMB', full: 'Miền Bắc', file: 'xsmb', time: '18h15', start: 18 * 60 + 10, ready: 18 * 60 + 40, len: 5, count: [4, 3, 6, 4, 6, 2, 1, 1],
    prizes: ['Giải bảy', 'Giải sáu', 'Giải năm', 'Giải tư', 'Giải ba', 'Giải nhì', 'Giải nhất', 'Đặc biệt'],
    values: [40000, 100000, 200000, 400000, 1000000, 5000000, 10000000, null] },
};

export const pad2 = n => String(n).padStart(2, '0');
export const NUMS = Array.from({ length: 100 }, (_, i) => pad2(i));

// 18 cặp số cuối (lô) của một đài
export const tails = g => g.flat().map(x => x.slice(-2));

// Gom dữ liệu theo đài: { 'Vĩnh Long': [{date, c, g}, ...tăng dần] }
export function byStation(db) {
  const map = {};
  for (const [date, list] of Object.entries(db.draws || {})) {
    for (const s of list) if (!s.p) (map[s.n] ||= []).push({ date, c: s.c, g: s.g }); // bỏ đài đang quay dở
  }
  for (const k in map) map[k].sort((a, b) => a.date.localeCompare(b.date));
  return map;
}

export function weekday(iso) { return new Date(iso + 'T00:00:00Z').getUTCDay(); }
export function addDays(iso, n) {
  const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

// Các đài quay ngày `iso`: lấy theo dữ liệu thật nếu có, không thì theo lịch tuần gần nhất
export function stationsOn(db, iso) {
  if (db.draws[iso]) return db.draws[iso].map(s => s.n);
  for (let k = 1; k <= 8; k++) {
    const d = addDays(iso, -7 * k);
    if (db.draws[d]) return db.draws[d].map(s => s.n);
  }
  return [];
}

// Đếm tần suất 100 cặp số trong danh sách kỳ
export function freq(hist) {
  const c = Object.fromEntries(NUMS.map(n => [n, 0]));
  for (const h of hist) for (const t of tails(h.g)) c[t]++;
  return c;
}

// Số kỳ chưa về của mỗi cặp số (tính tới kỳ cuối trong hist)
export function gan(hist) {
  const last = Object.fromEntries(NUMS.map(n => [n, -1]));
  hist.forEach((h, i) => { for (const t of tails(h.g)) last[t] = i; });
  return Object.fromEntries(NUMS.map(n => [n, hist.length - 1 - last[n]]));
}

// Bộ sinh số ngẫu nhiên có hạt giống (cùng ngày + cùng đài => cùng kết quả cho mọi người)
export function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function pickRandom(seedStr, k) {
  const r = rng(hash(seedStr));
  const arr = NUMS.slice();
  for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
  return arr.slice(0, k);
}
export function luckyTicket(seedStr) {
  const r = rng(hash(seedStr + '#ve'));
  return Array.from({ length: 6 }, () => Math.floor(r() * 10)).join('');
}

// Gợi ý trong ngày cho 1 đài
export function dailyPicks(date, station, k = 5, len = 6) {
  return { lucky: pickRandom(`${date}|${station}`, k), ticket: luckyTicket(`${date}|${station}`).slice(6 - len) };
}

const topBy = (obj, k, dir = -1) =>
  Object.entries(obj).sort((a, b) => dir * (a[1] - b[1]) || a[0].localeCompare(b[0])).slice(0, k).map(x => x[0]);

// ===== Các chiến lược chọn số để kiểm chứng =====
export const STRATEGIES = {
  hot: { name: 'Về nhiều nhất 52 kỳ gần (số "nóng")', pick: (hist, k) => topBy(freq(hist.slice(-52)), k, -1) },
  hotAll: { name: 'Về nhiều nhất toàn bộ lịch sử (cách trang cũ dùng)', pick: (hist, k) => topBy(freq(hist), k, -1) },
  cold: { name: 'Về ít nhất 52 kỳ gần (số "lạnh")', pick: (hist, k) => topBy(freq(hist.slice(-52)), k, 1) },
  gan: { name: 'Lâu chưa về nhất (lô gan)', pick: (hist, k) => topBy(gan(hist), k, -1) },
  random: { name: 'Chọn ngẫu nhiên (đối chứng)', pick: (hist, k, seed) => pickRandom(seed, k) },
};

// Thử lại chiến lược trên dữ liệu quá khứ: mỗi kỳ chỉ dùng dữ liệu TRƯỚC kỳ đó
export function backtest(stationsMap, key, k = 10, minHist = 20) {
  const s = STRATEGIES[key];
  const hits = [];
  for (const [name, hist] of Object.entries(stationsMap)) {
    for (let t = minHist; t < hist.length; t++) {
      const picks = s.pick(hist.slice(0, t), k, `${hist[t].date}|${name}|bt`);
      const set = new Set(tails(hist[t].g));
      hits.push(picks.filter(p => set.has(p)).length);
    }
  }
  const n = hits.length;
  const mean = n ? hits.reduce((a, b) => a + b, 0) / n : 0;
  const sd = n > 1 ? Math.sqrt(hits.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1)) : 0;
  const anyHit = n ? hits.filter(h => h > 0).length / n : 0;
  return { n, mean, ci: 1.96 * sd / Math.sqrt(n || 1), anyHit };
}

// Kỳ vọng lý thuyết nếu chọn bừa k số: k × (tỉ lệ cặp số khác nhau xuất hiện mỗi kỳ)
export function expectedRandom(stationsMap, k = 10) {
  let sum = 0, n = 0;
  for (const hist of Object.values(stationsMap)) for (const h of hist) { sum += new Set(tails(h.g)).size; n++; }
  return n ? (k * sum) / n / 100 : k * (1 - 0.99 ** 18);
}

// Kiểm định chi-bình phương: các cặp số có ra đều như ngẫu nhiên không?
export function chiSquare(counts) {
  const vals = Object.values(counts);
  const total = vals.reduce((a, b) => a + b, 0);
  const e = total / vals.length;
  const x2 = vals.reduce((a, o) => a + (o - e) ** 2 / e, 0);
  const df = vals.length - 1;
  const z = (Math.cbrt(x2 / df) - (1 - 2 / (9 * df))) / Math.sqrt(2 / (9 * df)); // Wilson–Hilferty
  return { x2, df, p: 1 - normCdf(z), total };
}
function normCdf(z) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const d = 0.3989423 * Math.exp(-z * z / 2);
  const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - p : p;
}

// ===== Dò vé =====
// Miền Bắc: vé 5 số; ĐB còn phụ thuộc ký hiệu vé nên không ghi tiền
function checkTicketMB(ticket, g) {
  const R = REGIONS.mb, wins = [], db = g[7][0];
  g.forEach((nums, i) => {
    if (i === 7) return;
    for (const num of nums) if (ticket.endsWith(num)) wins.push({ name: R.prizes[i], num, value: R.values[i] });
  });
  if (ticket === db) wins.push({ name: 'Trùng 5 số Đặc biệt – ĐB hoặc phụ ĐB tùy ký hiệu vé, đối chiếu tại đại lý', num: db, value: 0 });
  else if (ticket.slice(-2) === db.slice(-2)) wins.push({ name: 'Giải khuyến khích (2 số cuối ĐB)', num: db, value: 40000 });
  return wins;
}

export function checkTicket(ticket, g, region = 'mn') {
  if (region === 'mb') return checkTicketMB(ticket, g);
  const wins = [];
  const db = g[8][0];
  g.forEach((nums, i) => {
    if (i === 8) return;
    for (const num of nums) if (ticket.endsWith(num)) wins.push({ name: PRIZE_NAMES[i], num, value: PRIZE_VALUE[i] });
  });
  if (ticket === db) wins.push({ name: 'Giải Đặc biệt', num: db, value: PRIZE_VALUE[8] });
  else if (ticket.slice(1) === db.slice(1)) wins.push({ name: 'Giải phụ Đặc biệt', num: db, value: PHU_DB });
  else if (ticket[0] === db[0]) {
    let diff = 0;
    for (let i = 1; i < 6; i++) if (ticket[i] !== db[i]) diff++;
    if (diff === 1) wins.push({ name: 'Giải khuyến khích', num: db, value: KHUYEN_KHICH });
  }
  return wins;
}
