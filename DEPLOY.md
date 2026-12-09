# Hướng dẫn Deploy miễn phí 0đ: **Vercel + Supabase**

Ứng dụng đã hỗ trợ chạy song song **Supabase PostgreSQL + Supabase Storage** trên Vercel (khi có biến môi trường) và tự động dùng SQLite cục bộ khi chạy ở máy cá nhân.

---

## Bước 1: Tạo dự án miễn phí trên **Supabase**

1. Vào [supabase.com](https://supabase.com) → Đăng nhập bằng GitHub → bấm **New project**.
2. Đặt tên `dat-english-class`, chọn **Region: Southeast Asia (Singapore)**, tạo mật khẩu Database (nhớ lưu lại mật khẩu này) → bấm **Create new project**.
3. Sau khi project khởi tạo xong (~1 phút), lấy **3 thông tin** sau:
   - **`DATABASE_URL`**: Bấm nút **Connect** trên thanh trên cùng → chọn tab **Transaction pooler** (hoặc **Session pooler**) → chép chuỗi `postgresql://...` và thay `[YOUR-PASSWORD]` bằng mật khẩu Database bạn vừa tạo.
   - **`SUPABASE_URL`**: Vào **Project Settings → Data API** → chép **Project URL** (`https://xxxx.supabase.co`).
   - **`SUPABASE_SERVICE_ROLE_KEY`**: Vào **Project Settings → API Keys** → chép khóa **`service_role`** (secret key dùng ở server để lưu/tải file ghi âm & file Word riêng tư).

> **Lưu ý:** Bạn **không cần** chạy SQL thủ công hay tạo Storage Bucket thủ công — lần mở web đầu tiên trên Vercel, ứng dụng sẽ tự động tạo đủ 13 bảng PostgreSQL, tự tạo bucket riêng tư `private-files` và khởi tạo sẵn dữ liệu mẫu! (Nếu muốn xem trước schema, xem tại `supabase/schema.sql`.)

---

## Bước 2: Deploy miễn phí lên **Vercel**

1. Vào [vercel.com](https://vercel.com) → Đăng nhập bằng GitHub → bấm **Add New → Project**.
2. Chọn repo **`datenglishclass/dat-english-class`** → bấm **Import**.
3. Mở mục **Environment Variables** và thêm **4 biến**:
   - `DATABASE_URL` = *(chuỗi pooler từ Bước 1)*
   - `SUPABASE_URL` = *(Project URL từ Bước 1)*
   - `SUPABASE_SERVICE_ROLE_KEY` = *(service_role key từ Bước 1)*
   - `SESSION_SECRET` = *(gõ 1 chuỗi ngẫu nhiên bất kỳ dài 32+ ký tự, ví dụ: `dat-ielts-class-2026-secret-key-987654321`)*
4. Bấm **Deploy** → chờ ~1 phút là có link HTTPS miễn phí (`https://dat-english-class.vercel.app`)!

---

## Bước 3: Kiểm tra sau khi deploy

1. Mở `https://<domain-cua-ban>.vercel.app/api/health` → thấy `"dbMode": "supabase-postgres"` và `"storageMode": "supabase-storage"` là kết nối hoàn hảo!
2. Mở trang chủ và đăng nhập thử:
   - **Giáo viên (Thầy Đạt):** `teacher@datenglish.vn` / `demo1234`
   - **Học sinh (Nguyễn Thùy Linh):** `linh@student.vn` / `demo1234`
