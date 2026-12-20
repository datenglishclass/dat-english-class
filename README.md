# DAT English Class

Ứng dụng web tiếng Việt dành cho giáo viên IELTS giúp quản lý **Lớp học**, **Curriculum theo tiến độ thực tế** và **Hồ sơ học sinh với chu trình Feedback & Sửa bài Speaking / Writing**.

## Công nghệ sử dụng

- **Next.js 15 (App Router)** + **TypeScript** + **Tailwind CSS v4**
- **SQLite (`node:sqlite` trên Node 24+)** với đầy đủ khóa ngoại quan hệ (`foreign_keys = ON`) và chế độ WAL — dữ liệu lưu lâu dài tại `./data/dat-english-class.db`
- **Xác thực phía máy chủ**: Mật khẩu băm bằng `crypto.scryptSync`, phiên đăng nhập lưu trong bảng `sessions` + cookie `httpOnly` ký HMAC-SHA256
- **Lưu trữ file ghi âm riêng tư**: Lưu ngoài thư mục public tại `./storage/private`, chỉ phát qua endpoint `/api/files/[id]` có kiểm tra quyền truy cập phía máy chủ và hỗ trợ HTTP Range (tua tới mốc `0:42`)

## Cách chạy local

1. Sao chép biến môi trường mẫu (đã tạo sẵn `.env.local` để chạy ngay):
   ```bash
   cp .env.example .env.local
   ```
2. Cài đặt gói phụ thuộc:
   ```bash
   npm install
   ```
3. Khởi động máy chủ:
   ```bash
   npm run dev
   ```
   Mở `http://localhost:3000` (dữ liệu demo tự động được khởi tạo ở lần chạy đầu tiên).

## Tài khoản Demo (mật khẩu chung: `demo1234`)

- **Giáo viên:** `teacher@datenglish.vn` (Thầy Đạt)
- **Học sinh lớp IELTS 6.5 Intensive (`DAT-65T35`):**
  - `linh@student.vn` — Nguyễn Thùy Linh (Speaking Part 2 mốc `0:42` cần nộp bản sửa)
  - `minh@student.vn` — Trần Quang Minh (Writing Task 2 đã nộp bản sửa V2, đang chờ kiểm tra lại)
  - `an@student.vn` — Lê Hoàng An
  - `phuong@student.vn` — Phạm Mai Phương
- **Học sinh lớp IELTS 7.0 Evening (`DAT-70T24`):**
  - `khoa@student.vn` — Vũ Đăng Khoa
  - `ngoc@student.vn` — Đỗ Bảo Ngọc

## Kết nối Claude (MCP)

Thầy cô thêm `https://<tên-miền>/api/mcp` làm custom connector trong Claude, đăng nhập trên web rồi bấm **Cho phép**. Xem và ngắt kết nối ở trang Tài khoản.

- `src/app/api/mcp` là máy chủ MCP; các công cụ nằm ở `src/lib/mcp/tools-read.ts` và `tools-write.ts`, gọi lại đúng các route của web nên dùng chung quyền và kiểm tra.
- `src/lib/mcp/oauth.ts` lo đăng nhập (OAuth + PKCE), chỉ chấp nhận quay về `claude.ai`, `claude.com` hoặc máy của thầy cô. Không cần thêm biến môi trường; token ký bằng `SESSION_SECRET`.
- Cố ý không có công cụ xóa, mật khẩu, thêm/xóa tài khoản hay sao lưu.
