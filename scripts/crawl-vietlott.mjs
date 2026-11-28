// Lấy kết quả Vietlott Mega 6/45 và Power 6/55 từ minhngoc.net.vn
// Mỗi trang ngày D chứa 10 kỳ gần nhất tính tới D -> lùi dần tới START.
// Lưu: data/mega645.json, data/power655.json
//   { draws: { 'YYYY-MM-DD': { k:'01594', n:[6 số], b:<số đặc biệt Power>, p:[[sốGiải, giáTrị], ...] } } }
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const START = process.env.START || '2024-01-01';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';
export const GAMES = {
  mega645: { slug: 'mega-6x45', main: 6, bonus: false },
  power655: { slug: 'power-6x55', main: 6, bonus: true },
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
const iso = d => d.toISOString().slice(0, 10);

export function parseVietlott(html, game) {
  const g = GAMES[game];
  const out = {};
  for (const p of html.split(/Kỳ vé:\s*<span[^>]*>/).slice(1)) {
    const end = p.indexOf('In vé dò');
    const b = end > 0 ? p.slice(0, end) : p.slice(0, 8000);
    const k = (b.match(/^#?(\d+)/) || [])[1];
    const dt = b.match(/quay thưởng\s*(\d{2})\/(\d{2})\/(\d{4})/);
    const nums = [...b.matchAll(/class="finnish(\d) bool">\s*(\d+)\s*</g)].map(m => +m[2]);
    const rows = [...b.matchAll(/giai_thuong_text">\s*[^<]+?\s*<\/td>[\s\S]*?<td[^>]*>\s*([\d,.]+)\s*<\/td>\s*<td class="giai_thuong_gia_tri">\s*<b[^>]*>([\d,.]+)/g)]
      .map(m => [+m[1].replace(/\D/g, ''), +m[2].replace(/\D/g, '')]);
    const need = g.main + (g.bonus ? 1 : 0);
    if (!k || !dt || nums.length !== need || rows.length < 4) continue;
    const date = `${dt[3]}-${dt[2]}-${dt[1]}`;
    const rec = { k, n: nums.slice(0, g.main), p: rows };
    if (g.bonus) rec.b = nums[g.main];
    out[date] = rec;
  }
  return out;
}

export async function fetchPage(game, isoDate) {
  const [y, m, d] = isoDate.split('-');
  const url = `https://www.minhngoc.net.vn/ket-qua-xo-so/dien-toan-vietlott/${GAMES[game].slug}/${d}-${m}-${y}.html`;
  for (let t = 0; t < 3; t++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'vi' } });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return parseVietlott(await res.text(), game);
    } catch (e) {
      if (t === 2) { console.warn('Lỗi', game, isoDate, e.message); return null; }
      await sleep(1500 * (t + 1));
    }
  }
}

async function crawl(game) {
  const file = path.join(ROOT, 'data', game + '.json');
  const db = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : { draws: {} };
  db.draws ||= {};
  const have = () => Object.keys(db.draws).sort();
  let cursor = iso(new Date(Date.now() + 7 * 3600e3)); // hôm nay giờ VN
  let added = 0;
  for (let page = 0; page < 80 && cursor >= START; page++) {
    const r = await fetchPage(game, cursor);
    if (!r || !Object.keys(r).length) break;
    let fresh = 0;
    for (const [d, rec] of Object.entries(r)) {
      if (d < START) continue;
      if (!db.draws[d] || JSON.stringify(db.draws[d]) !== JSON.stringify(rec)) { if (!db.draws[d]) fresh++; db.draws[d] = rec; }
    }
    added += fresh;
    const oldest = Object.keys(r).sort()[0];
    // Không còn kỳ mới và lịch sử phía trước đã đủ -> dừng
    if (!fresh && have()[0] <= addDays(START, 7)) break;
    // Nhảy tới chỗ còn thiếu: nếu trang này toàn kỳ đã có thì lùi về trước kỳ cũ nhất đang lưu
    const earliestKnown = have()[0];
    cursor = addDays(fresh ? oldest : (earliestKnown < oldest ? earliestKnown : oldest), -1);
    await sleep(500);
  }
  const sorted = {};
  have().forEach(k => (sorted[k] = db.draws[k]));
  db.draws = sorted;
  db.game = game;
  db.source = 'minhngoc.net.vn';
  if (added) db.updated = new Date().toISOString();
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(db));
  console.log(`${game}: thêm ${added} kỳ, tổng ${Object.keys(sorted).length} kỳ.`);
}

function addDays(isoDate, n) {
  const d = new Date(isoDate + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return iso(d);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  for (const g of Object.keys(GAMES)) await crawl(g);
}
