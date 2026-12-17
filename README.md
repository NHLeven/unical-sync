# UniCal Sync — Chuyển Lịch Học & Lịch Thi Portal ĐH sang Google Calendar

Công cụ dành cho sinh viên Việt Nam đọc lịch học & lịch thi trực tiếp từ trang portal của trường (không cần chia sẻ mật khẩu), tự động quy đổi **tiết bắt đầu + số tiết → khung giờ thực tế** và **số tín chỉ → số tuần học**, sau đó đẩy trực tiếp lên **Google Calendar** (phân màu từng môn, tạo lịch học kỳ riêng, cài thông báo nhắc trước giờ học/thi).

- **Web App (GitHub Pages):** https://nhleven.github.io/unical-sync/

## Tính năng chính

- **Chế độ chuyên biệt cho ĐH Khoa học Tự nhiên — ĐHQG-HCM (HCMUS / `portal.hcmus.edu.vn`)**:
  - Đọc trực tiếp cú pháp cột `Lịch Học` của HCMUS (`T2(1-5)-P.cs2:E106`, `T4(1-2.5)-P.cs2:PM_D202`, `T5(8.5-10)-P.cs2:PM_B4-2_5.2`, `T4(3.5-5)-P.cs2:PM_D202`…) và cột `Tuần bắt đầu` riêng cho từng môn.
  - Khung giờ chính thức chuẩn cho cả **Cơ sở 2 — Linh Trung** (`Tiết 1: 07:30`, chiều `Tiết 6: 12:40`, 4 ca thực hành `2.5 tiết`: `1–2.5` `07:30–09:35`, `3.5–5` `09:45–11:50`, `6–7.5` `12:40–14:45`, `8.5–10` `14:55–17:00`) và **Cơ sở 1 — 227 Nguyễn Văn Cừ** (`Tiết 1: 07:00`, chiều `Tiết 7: 12:50`, tối `Tiết 13: 18:00`), tự nhận diện cơ sở theo từng môn qua tiền tố `P.cs1:` / `P.cs2:`.
  - Khi quét bằng Bookmarklet/Extension hoặc `Ctrl+A → Ctrl+C` toàn trang *Kết Quả Đăng Ký Học Phần*, tự động bỏ qua môn chưa xếp lịch (như `BAA00030`) và gộp thông minh 2 bảng (*đã được duyệt* + *đã đăng ký*) không bị nhân đôi môn.
- **Đọc trực tiếp từ portal mọi trường khi đang đăng nhập**: Đi kèm **Chrome / Edge Extension (Manifest V3)** (hỗ trợ gom cả Lịch học + Lịch thi qua nhiều trang, xử lý bảng gộp dòng `rowspan` và lịch lưới tuần) + **Bookmarklet 1 chạm** + dán bảng / tải `.html`, `.xls`, `.csv`, `.json`.
- **Quy đổi số tiết & số tín chỉ chính xác**:
  - 8 khung giờ đại học Việt Nam có sẵn (HCMUS CS2 Linh Trung, HCMUS CS1 Nguyễn Văn Cừ, 45 phút từ 07:00, 45 phút từ 07:30, 50 phút từ 07:00, Bách Khoa TP.HCM HCMUT, Bách Khoa Hà Nội HUST, hệ Ca/Slot FPT–UEH) + trình chỉnh sửa từng tiết.
  - Tự tính số tuần theo số tín chỉ (**15 tiết/TC lý thuyết**, **30 tiết/TC thực hành**) khi portal không có chuỗi tuần; tự tách các chuỗi nghỉ lễ kiểu Edusoft (`12345--8901234567`) thành từng đoạn lặp `RRULE` gọn gàng.
  - Cảnh báo trùng lịch học / trùng lịch thi tự động.
- **Đồng bộ Google Calendar KHÔNG cần Google Cloud / OAuth Client ID**:
  - **Cách 1 — Google Apps Script (30 giây + tùy chọn Webhook 1 chạm)**: Copy mã `Code.gs` tự sinh dán vào `script.google.com` và bấm **▶ Run** (hoặc Deploy Web App `/exec` để các kỳ sau đẩy 1 chạm thẳng từ Web App) — tự tạo lịch riêng theo học kỳ, giữ đủ **11 màu chuẩn Google Calendar** cho từng môn, đánh dấu đỏ lịch thi, cài nhắc nhở popup và tự dọn sự kiện cũ không bị trùng; tương thích mượt với cả Gmail cá nhân lẫn email trường (`@student.hcmus.edu.vn`…).
  - **Cách 2 — File `.ics` chuẩn RFC 5545 (15 giây)**: Tự gập dòng 75-byte UTF-8 và sinh `UID` độc nhất chống lỗi import trên Google Calendar, Apple Calendar (iPhone/Mac) & Outlook, kèm nút `+ Thêm lẻ` từng môn.

## Cấu trúc dự án

```
unical-sync/
├── .github/workflows/deploy-pages.yml  # Tự động test, build & deploy lên GitHub Pages
├── web/                                # Web App (Vite + React + Vanilla CSS)
│   ├── src/core/                       # Parser đa portal, quy đổi tiết & tín chỉ, Google Calendar API v3, ICS & Bookmarklet
│   └── tests/                          # Unit tests (node --test)
└── extension/                          # Chrome / Edge Extension (Manifest V3)
```

## Bật GitHub Pages (chỉ cần 1 lần)

1. Vào **Settings → Pages** trong repository này.
2. Ở mục **Build and deployment → Source**, chọn **GitHub Actions**.
3. Sau khi workflow `Deploy UniCal Sync to GitHub Pages` chạy xong, mở `https://nhleven.github.io/unical-sync/`.

## Cài Chrome / Edge Extension để quét trực tiếp portal

1. Tải mã nguồn về máy (`git clone https://github.com/NHLeven/unical-sync.git` hoặc **Code → Download ZIP**).
2. Mở `chrome://extensions` (hoặc `edge://extensions`), bật **Developer mode**.
3. Chọn **Load unpacked** và trỏ vào thư mục `unical-sync/extension`.
4. Đăng nhập portal trường → mở **Thời khóa biểu** → bấm icon **UniCal Sync** → **Quét trang này**.
5. Chuyển sang trang **Lịch thi** → bấm **Quét trang này** lần nữa để gom chung cả hai → bấm **Mở UniCal Web App**.

## Chạy cục bộ & Kiểm thử

```bash
cd web
npm install
node --test tests/core.test.mjs
npm run dev
```
