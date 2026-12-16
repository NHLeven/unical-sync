# UniCal Sync — Chuyển Lịch Học & Lịch Thi Portal ĐH sang Google Calendar

Công cụ dành cho sinh viên Việt Nam đọc lịch học & lịch thi trực tiếp từ trang portal của trường (không cần chia sẻ mật khẩu), tự động quy đổi **tiết bắt đầu + số tiết → khung giờ thực tế** và **số tín chỉ → số tuần học**, sau đó đẩy trực tiếp lên **Google Calendar** (phân màu từng môn, tạo lịch học kỳ riêng, cài thông báo nhắc trước giờ học/thi).

- **Web App (GitHub Pages):** https://nhleven.github.io/unical-sync/

## Tính năng chính

- **Đọc trực tiếp từ portal khi đang đăng nhập**: Đi kèm **Chrome / Edge Extension (Manifest V3)** (hỗ trợ gom cả Lịch học + Lịch thi qua nhiều trang, xử lý bảng gộp dòng `rowspan` và lịch lưới tuần) + **Bookmarklet 1 chạm** + dán bảng / tải `.html`, `.xls`, `.csv`, `.json`.
- **Quy đổi số tiết & số tín chỉ chính xác**:
  - 6 khung giờ đại học Việt Nam có sẵn (45 phút từ 07:00, 45 phút từ 07:30, 50 phút từ 07:00, Bách Khoa TP.HCM HCMUT, Bách Khoa Hà Nội HUST, hệ Ca/Slot FPT–UEH) + trình chỉnh sửa từng tiết.
  - Tự tính số tuần theo số tín chỉ (**15 tiết/TC lý thuyết**, **30 tiết/TC thực hành**) khi portal không có chuỗi tuần; tự tách các chuỗi nghỉ lễ kiểu Edusoft (`12345--8901234567`) thành từng đoạn lặp `RRULE` gọn gàng.
  - Cảnh báo trùng lịch học / trùng lịch thi tự động.
- **Đẩy trực tiếp vào Google Calendar (OAuth 2.0 + Calendar API v3)**:
  - Tạo lịch riêng theo học kỳ hoặc đẩy vào lịch chính.
  - Tự gán 11 màu chuẩn Google Calendar theo môn, đánh dấu đỏ lịch thi, cài thông báo nhắc linh hoạt, chống tạo trùng sự kiện khi đồng bộ lại + xuất file `.ics` dự phòng.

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
