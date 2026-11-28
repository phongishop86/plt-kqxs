// Lấy kết quả XSMN, XSMT, XSMB từ minhngoc.net.vn -> data/xsmn.json, xsmt.json, xsmb.json
// Chạy: node scripts/crawl.mjs              (cả 3 miền, bù ngày còn thiếu + hôm nay)
//       REGION=mb START=2024-01-01 node scripts/crawl.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const START = process.env.START || '2024-01-01';
const MAX = Number(process.env.MAX || 2000);     // số ngày tối đa xét mỗi lần chạy
const CONC = Number(process.env.CONC || 1);      // 1 luồng: mỗi trang đã có 7 ngày
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36';
const PRIZES = ['giai8', 'giai7', 'giai6', 'giai5', 'giai4', 'giai3', 'giai2', 'giai1', 'giaidb'];
const COUNT = [1, 1, 3, 1, 7, 2, 1, 1, 1];        // 18 số / đài
const LEN = [2, 3, 4, 4, 5, 5, 5, 5, 6];
// Miền Bắc: lưu theo thứ tự G7 -> ĐB (giống miền Nam: giải nhỏ trước, ĐB cuối)
const MB_PRIZES = ['giai7', 'giai6', 'giai5', 'giai4', 'giai3', 'giai2', 'giai1', 'giaidb'];
const MB_COUNT = [4, 3, 6, 4, 6, 2, 1, 1];        // 27 số
const MB_LEN = [2, 3, 4, 4, 5, 5, 5, 5];
export const REGIONS = {
  mn: { slug: 'mien-nam', file: 'xsmn', ready: 16 * 60 + 45 },
  mt: { slug: 'mien-trung', file: 'xsmt', ready: 17 * 60 + 45 },
  mb: { slug: 'mien-bac', file: 'xsmb', ready: 18 * 60 + 45 },
};

const pad = n => String(n).padStart(2, '0');
const iso = d => `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Giờ Việt Nam hiện tại
function vnNow() { return new Date(Date.now() + 7 * 3600e3); }

function parseBlock(block, lenient = false) {
  const ngay = block.match(/class="ngay"[^>]*>\s*<a[^>]*>([^<]+)</);
  if (!ngay) return null;
  const [d, m, y] = ngay[1].trim().split('/');
  const out = [];
  for (const p of block.split('class="rightcl"').slice(1)) {
    const name = (p.match(/class="tinh"[^>]*>\s*<a[^>]*>([^<]+)</) || [])[1];
    const code = ((p.match(/class="matinh"[^>]*>\s*([^<]+)</) || [])[1] || '').split('-')[0].trim();
    if (!name) continue;
    const g = [];
    let ok = true;
    PRIZES.forEach((cls, i) => {
      const cell = p.match(new RegExp(`class="${cls}"[^>]*>([\\s\\S]*?)</td>`));
      const nums = cell ? [...cell[1].matchAll(/<div[^>]*>\s*(\d+)\s*<\/div>/g)].map(x => x[1]) : [];
      if (nums.length !== COUNT[i] || nums.some(n => n.length !== LEN[i])) ok = false;
      g.push(nums);
    });
    if (ok) out.push({ n: name.trim(), c: code, g });
    else if (lenient) out.push({ n: name.trim(), c: code, g, p: 1 }); // đang quay dở
  }
  return out.length ? { date: `${y}-${m}-${d}`, stations: out } : null;
}

function parseBlockMB(block, lenient = false) {
  const ngay = block.match(/class="tngay"[\s\S]*?<a[^>]*>([^<]+)</);
  if (!ngay) return null;
  const [d, m, y] = ngay[1].trim().split('/');
  const kh = ((block.match(/class="loaive_content">([^<]*)</) || [])[1] || '').trim();
  const g = [];
  let ok = true;
  MB_PRIZES.forEach((cls, i) => {
    const cell = block.match(new RegExp(`class="${cls}"[^>]*>([\\s\\S]*?)</td>`));
    const nums = cell ? [...cell[1].matchAll(/<div[^>]*>\s*(\d+)\s*<\/div>/g)].map(x => x[1]) : [];
    if (nums.length !== MB_COUNT[i] || nums.some(n => n.length !== MB_LEN[i])) ok = false;
    g.push(nums);
  });
  if (!ok && !lenient) return null;
  const st = { n: 'Miền Bắc', c: 'XSMB', g };
  if (!ok) st.p = 1; // đang quay dở
  if (kh) st.kh = kh;
  return { date: `${y}-${m}-${d}`, stations: [st] };
}

// Trả về { 'YYYY-MM-DD': [đài...] } cho mọi bảng KQ trên trang (thường 7 ngày)
// lenient = true: giữ cả đài đang quay dở (đánh dấu p:1) – dùng cho API trực tiếp
export function parseAll(html, region = 'mn', lenient = false) {
  const res = {};
  const idx = [];
  const mark = region === 'mb' ? 'class="bkqtinhmienbac"' : 'class="bkqmiennam"';
  let i = -1;
  while ((i = html.indexOf(mark, i + 1)) >= 0) idx.push(i);
  idx.forEach((s, k) => {
    const blk = html.slice(s, idx[k + 1] ?? s + 60000);
    const r = region === 'mb' ? parseBlockMB(blk, lenient) : parseBlock(blk, lenient);
    if (r && !res[r.date]) res[r.date] = r.stations;
  });
  return res;
}

export function parsePage(html, isoDate, region = 'mn') {
  return parseAll(html, region)[isoDate] || null;
}

export async function fetchDay(isoDate, region, lenient = false) {
  const [y, m, d] = isoDate.split('-');
  const url = `https://www.minhngoc.net.vn/ket-qua-xo-so/${REGIONS[region].slug}/${d}-${m}-${y}.html`;
  for (let t = 0; t < 3; t++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': UA, 'Accept-Language': 'vi' } });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return parseAll(await res.text(), region, lenient);
    } catch (e) {
      if (t === 2) { console.warn('Lỗi', isoDate, e.message); return undefined; }
      await sleep(1500 * (t + 1));
    }
  }
}

async function main(region) {
  const FILE = path.join(ROOT, 'data', REGIONS[region].file + '.json');
  const db = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : { draws: {} };
  db.draws ||= {};
  db.none ||= {};                        // ngày không quay (Tết...) đã xác nhận, khỏi tải lại
  const now = vnNow();
  const afterDraw = now.getUTCHours() * 60 + now.getUTCMinutes() >= REGIONS[region].ready;
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - (afterDraw ? 0 : 1)));
  const todo = [];
  for (let d = new Date(START + 'T00:00:00Z'); d <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    const k = iso(d);
    if (!db.draws[k] && !db.none[k]) todo.push(k);
  }
  todo.reverse(); // ưu tiên ngày mới nhất
  const batch = todo.slice(0, MAX);
  console.log(`[${region}] Còn thiếu ${todo.length} ngày, chạy ${batch.length} ngày.`);
  let added = 0, i = 0, req = 0;
  async function worker() {
    while (i < batch.length) {
      const k = batch[i++];
      if (db.draws[k]) continue;          // đã có nhờ trang trước (mỗi trang 7 ngày)
      req++;
      const r = await fetchDay(k, region);
      for (const [day, st] of Object.entries(r || {})) {
        if (day >= START && day <= iso(end) && !db.draws[day]) { db.draws[day] = st; added++; }
      }
      // Trang ngày k chỉ có các ngày cũ hơn k => ngày k không quay (trừ ngày mới nhất, có thể nguồn chưa cập nhật)
      const days = Object.keys(r || {}).sort();
      if (days.length && !r[k] && days.at(-1) < k && k < iso(end)) db.none[k] = 1;
      await sleep(400);
    }
  }
  await Promise.all(Array.from({ length: CONC }, worker));
  console.log(`[${region}] Đã gửi ${req} request.`);
  const sorted = {};
  Object.keys(db.draws).sort().forEach(k => (sorted[k] = db.draws[k]));
  db.draws = sorted;
  if (added) db.updated = new Date().toISOString();
  db.source = 'minhngoc.net.vn';
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE, JSON.stringify(db));
  console.log(`[${region}] Đã thêm ${added} ngày. Tổng ${Object.keys(sorted).length} ngày.`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const list = process.env.REGION ? process.env.REGION.split(',') : Object.keys(REGIONS);
  for (const r of list) await main(r);
}
