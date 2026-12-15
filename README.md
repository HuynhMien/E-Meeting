# e-Cabinet (GitHub Pages + Google Apps Script + Google Sheets)

Hệ thống Phòng họp không giấy tách Frontend chạy trên `github.io` và Backend API + Database trên Google Apps Script / Google Sheets.

## Cấu trúc thư mục

- `index.html`, `style.css`, `app.js`, `config.js`: Mã nguồn Frontend triển khai trên GitHub Pages.
- `.nojekyll`: Tắt Jekyll trên GitHub Pages để phục vụ file tĩnh nhanh nhất.
- `.github/workflows/pages.yml`: GitHub Actions tự động deploy lên GitHub Pages khi push nhánh `main`.
- `backend_appscript/Code.gs` & `backend_appscript/appsscript.json`: Mã nguồn API & hàm khởi tạo database dán vào Google Apps Script.

## Hướng dẫn triển khai

1. **Tạo Database & Backend trên Google Apps Script:**
   - Tạo Google Sheets mới -> **Tiện ích mở rộng** -> **Apps Script**.
   - Dán nội dung `backend_appscript/Code.gs` vào `Code.gs`.
   - Chạy hàm `setupDatabase()` một lần để tạo 6 sheet (`Users`, `Meetings`, `Documents`, `Opinions`, `Polls`, `Votes`) và 3 tài khoản mẫu (`admin`, `thuky`, `daibieu1` — mật khẩu `123456`).
   - Bấm **Triển khai (Deploy)** -> **Tùy chọn triển khai mới** -> **Ứng dụng web** (Execute as: `Me`, Who has access: `Anyone`) -> copy URL `/exec`.

2. **Cấu hình & Triển khai lên GitHub Pages:**
   - Mở `config.js`, thay `YOUR_DEPLOYMENT_ID` bằng URL `/exec` vừa copy.
   - Đẩy toàn bộ thư mục gốc lên repository GitHub nhánh `main`.
   - Vào **Settings** -> **Pages** -> **Source**: chọn **GitHub Actions** (hoặc **Deploy from a branch** `main` `/ (root)`).
