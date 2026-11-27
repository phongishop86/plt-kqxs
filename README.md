# PLT Xổ Số – Miền Nam

Repo: `phongishop86/plt-kqxs` · Tên miền: **https://kqxs.phatloctech.vn**

Web dò vé số, kết quả, thống kê và gợi ý con số hằng ngày cho Xổ số 3 miền (XSMN, XSMT, XSMB) và Vietlott (Mega 6/45, Power 6/55) – by **Phát Lộc Tech** (phatloctech.vn).

## Cấu trúc
- `index.html`, `css/`, `js/` – trang tĩnh, chạy trên Vercel (không cần build).
- `js/stats.js` – toàn bộ thuật toán: tần suất, lô gan, kiểm chứng (backtest), chi-bình phương, dò vé.
- `data/xsmn.json` – dữ liệu kết quả (tự cập nhật).
- `scripts/crawl.mjs` – lấy kết quả từ minhngoc.net.vn (mỗi trang có 7 ngày).
- `.github/workflows/update.yml` – GitHub Actions chạy 16:50, 17:30 và 08:00 (giờ VN), commit dữ liệu mới → Vercel tự deploy.

## Chạy tay
```bash
node scripts/crawl.mjs              # bù dữ liệu còn thiếu từ 2024-01-01
START=2023-01-01 node scripts/crawl.mjs
npm test
```

## Ghi chú
Gợi ý "số may mắn" là bốc ngẫu nhiên theo ngày + đài (mọi người thấy giống nhau). Tab **Kiểm chứng** chạy thử các chiến lược thống kê trên toàn bộ dữ liệu quá khứ và so với bốc bừa.
