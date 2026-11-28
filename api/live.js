// API lấy kết quả trực tiếp từ minhngoc.net.vn (chạy trên Vercel, miễn phí)
// GET /api/live?type=mn|mt|mb|mega645|power655[&date=YYYY-MM-DD]
// Trả về các kỳ trên trang (XS 3 miền: 7 ngày gần nhất; Vietlott: 10 kỳ gần nhất), kể cả đài đang quay dở (p:1)
import { fetchDay } from '../scripts/crawl.mjs';
import { fetchPage } from '../scripts/crawl-vietlott.mjs';

const DRAW = { mn: [16 * 60 + 10, 16 * 60 + 50], mt: [17 * 60 + 10, 17 * 60 + 50], mb: [18 * 60 + 10, 18 * 60 + 45], mega645: [18 * 60, 18 * 60 + 50], power655: [18 * 60, 18 * 60 + 50] };

export default async function handler(req, res) {
  const url = new URL(req.url, 'http://x');
  const type = url.searchParams.get('type') || 'mn';
  if (!DRAW[type]) { res.status(400).json({ error: 'type không hợp lệ' }); return; }
  const now = new Date(Date.now() + 7 * 3600e3);
  const today = now.toISOString().slice(0, 10);
  let date = url.searchParams.get('date') || today;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date > today) date = today;
  const min = now.getUTCHours() * 60 + now.getUTCMinutes();
  const live = date === today && min >= DRAW[type][0] - 5 && min <= DRAW[type][1] + 30;
  try {
    const days = type in { mn: 1, mt: 1, mb: 1 } ? await fetchDay(date, type, true) : await fetchPage(type, date);
    if (!days) throw new Error('Không đọc được nguồn');
    const partial = type in { mn: 1, mt: 1, mb: 1 } && (days[today] || []).some(s => s.p);
    // Trong giờ quay: cache 20 giây để cập nhật nhanh; ngoài giờ: 5 phút
    res.setHeader('Cache-Control', live || partial ? 'public, s-maxage=20, stale-while-revalidate=20' : 'public, s-maxage=300, stale-while-revalidate=600');
    res.status(200).json({ type, today, live, partial, fetched: new Date().toISOString(), days });
  } catch (e) {
    res.setHeader('Cache-Control', 'public, s-maxage=15');
    res.status(502).json({ error: String(e.message || e) });
  }
}
