# Hướng dẫn Deploy **DAT's English Class** lên Railway hoặc Render

Ứng dụng đã được cấu hình sẵn **Dockerfile (Node.js 22)**, **`render.yaml`**, **`railway.json`** và đường dẫn ổ đĩa bền vững `/data` để giữ nguyên 100% cơ sở dữ liệu SQLite, file ghi âm Speaking và file Word (`.docx`) sửa bài sau mỗi lần cập nhật.

---

## Bước 1: Đẩy mã nguồn lên GitHub

1. Tạo một repository mới trên [github.com/new](https://github.com/new) (ví dụ: `dat-english-class`, để **Private** hoặc **Public** đều được).
2. Mở Terminal trong thư mục dự án và chạy 2 lệnh sau (thay `<URL_REPO_CUA_BAN>` bằng link repo vừa tạo):

```powershell
git remote add origin <URL_REPO_CUA_BAN>
git push -u origin main
```

---

## Bước 2A: Deploy lên **Railway** (Nhanh & dễ nhất)

1. Vào [railway.com](https://railway.com) → Đăng nhập bằng GitHub → **New Project** → **Deploy from GitHub repo** → chọn `dat-english-class`.
2. Railway sẽ tự đọc `Dockerfile` và `railway.json` để build ứng dụng.
3. Trong tab **Volumes** của service vừa tạo → bấm **Add Volume** → nhập Mount Path: `/data`.
4. Trong tab **Variables**, thêm biến môi trường:
   - `DATABASE_PATH` = `/data/dat-english-class.db`
   - `PRIVATE_STORAGE_DIR` = `/data/private`
   - `SESSION_SECRET` = *(chuỗi ngẫu nhiên dài 32+ ký tự)*
5. Vào tab **Settings → Networking → Generate Domain** để nhận link HTTPS miễn phí (`https://dat-english-class-xxxx.up.railway.app`).

---

## Bước 2B: Deploy lên **Render** (Tự động 100% theo `render.yaml`)

1. Vào [dashboard.render.com](https://dashboard.render.com) → **New +** → **Blueprint**.
2. Chọn repo `dat-english-class` → bấm **Apply**.
3. Render sẽ tự đọc file `render.yaml` để:
   - Build Docker Node 22 tại cụm **Singapore** (tốc độ nhanh nhất cho Việt Nam).
   - Tự gắn Persistent Disk `/data` (5GB) cho SQLite + file ghi âm/Word.
   - Tự sinh khóa bảo mật `SESSION_SECRET` và cấp domain HTTPS `https://dat-english-class.onrender.com`.

---

## Tài khoản mẫu có sẵn sau khi deploy

- **Giáo viên (Thầy Đạt):** `teacher@datenglish.vn` / `demo1234`
- **Học sinh (Nguyễn Thùy Linh):** `linh@student.vn` / `demo1234`
