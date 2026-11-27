// Thống kê & dò vé Vietlott (Mega 6/45, Power 6/55)
import { hash, rng } from './stats.js';

export const GAMES = {
  mega645: { name: 'Mega 6/45', max: 45, days: [3, 5, 0], time: '18:00', prizes: ['Jackpot', 'Giải nhất', 'Giải nhì', 'Giải ba'] },
  power655: { name: 'Power 6/55', max: 55, days: [2, 4, 6], time: '18:00', bonus: true, prizes: ['Jackpot 1', 'Jackpot 2', 'Giải nhất', 'Giải nhì', 'Giải ba'] },
};
export const keysOf = max => Array.from({ length: max }, (_, i) => String(i + 1).padStart(2, '0'));
export const p2 = n => String(n).padStart(2, '0');

// list: [{date, k, n, b, p}] tăng dần
export const toList = db => Object.entries(db.draws || {}).sort().map(([date, r]) => ({ date, ...r }));

export function freq(list, max) {
  const c = Object.fromEntries(keysOf(max).map(k => [k, 0]));
  for (const d of list) for (const n of d.n) c[p2(n)]++;
  return c;
}
export function gan(list, max) {
  const last = Object.fromEntries(keysOf(max).map(k => [k, -1]));
  list.forEach((d, i) => d.n.forEach(n => (last[p2(n)] = i)));
  return Object.fromEntries(keysOf(max).map(k => [k, list.length - 1 - last[k]]));
}

// Bộ số ngẫu nhiên theo hạt giống (cùng kỳ => cùng gợi ý cho mọi người)
export function pick(seedStr, max, k = 6) {
  const r = rng(hash(seedStr));
  const a = Array.from({ length: max }, (_, i) => i + 1);
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a.slice(0, k).sort((x, y) => x - y);
}

// Ngày quay kế tiếp (tính cả hôm nay nếu hôm nay có quay mà chưa có kết quả)
export function nextDraw(game, todayIso, hasToday) {
  const g = GAMES[game];
  for (let i = hasToday ? 1 : 0; i < 8; i++) {
    const d = new Date(todayIso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + i);
    if (g.days.includes(d.getUTCDay())) return d.toISOString().slice(0, 10);
  }
}

// Dò 1 vé: trả về {name, value} hoặc null
export function checkTicket(game, nums, draw) {
  const set = new Set(draw.n);
  const m = nums.filter(n => set.has(n)).length;
  const g = GAMES[game];
  const at = i => ({ name: g.prizes[i], value: draw.p[i]?.[1] || 0, match: m });
  if (game === 'mega645') return m === 6 ? at(0) : m === 5 ? at(1) : m === 4 ? at(2) : m === 3 ? at(3) : { match: m };
  const bonus = nums.includes(draw.b);
  return m === 6 ? at(0) : m === 5 && bonus ? at(1) : m === 5 ? at(2) : m === 4 ? at(3) : m === 3 ? at(4) : { match: m };
}

const top = (obj, k, dir) => Object.entries(obj).sort((a, b) => dir * (a[1] - b[1]) || a[0].localeCompare(b[0])).slice(0, k).map(x => +x[0]);
export const STRATS = {
  hot: { name: 'Về nhiều nhất 50 kỳ gần', pick: (h, max) => top(freq(h.slice(-50), max), 6, -1) },
  hotAll: { name: 'Về nhiều nhất toàn bộ lịch sử', pick: (h, max) => top(freq(h, max), 6, -1) },
  cold: { name: 'Về ít nhất 50 kỳ gần', pick: (h, max) => top(freq(h.slice(-50), max), 6, 1) },
  gan: { name: 'Lâu chưa về nhất', pick: (h, max) => top(gan(h, max), 6, -1) },
  random: { name: 'Chọn ngẫu nhiên (đối chứng)', pick: (h, max, seed) => pick(seed, max) },
};

export function backtest(list, max, key, minHist = 30) {
  const hits = [];
  for (let t = minHist; t < list.length; t++) {
    const p = STRATS[key].pick(list.slice(0, t), max, `${list[t].date}|bt|${max}`);
    const set = new Set(list[t].n);
    hits.push(p.filter(x => set.has(x)).length);
  }
  const n = hits.length, mean = n ? hits.reduce((a, b) => a + b, 0) / n : 0;
  const sd = n > 1 ? Math.sqrt(hits.reduce((a, b) => a + (b - mean) ** 2, 0) / (n - 1)) : 0;
  return { n, mean, ci: 1.96 * sd / Math.sqrt(n || 1), ge3: n ? hits.filter(h => h >= 3).length / n : 0 };
}

// Xác suất lý thuyết trúng đúng m số khi chọn 6 trong N (phân phối siêu bội)
const C = (n, k) => { if (k < 0 || k > n) return 0; let r = 1; for (let i = 1; i <= k; i++) r = r * (n - k + i) / i; return r; };
export const probMatch = (max, m) => C(6, m) * C(max - 6, 6 - m) / C(max, 6);
export const oneIn = max => Math.round(C(max, 6));
