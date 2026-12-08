# Tích hợp animation Adobe Mixamo (.glb) cho 3 Mascot

Trang chủ **DAT English Class** hiện tự động dựng và diễn hoạt 3 nhân vật 3D (Gấu Xanh, Củ Cải Tím, Cá Vàng) lấy trực tiếp từ bìa bộ sách IELTS Listening bằng Three.js/WebGL.

Nếu bạn muốn thay thế 1 hoặc cả 3 nhân vật bằng file đã gắn xương & animation từ **Adobe Mixamo** (`https://www.mixamo.com`):

1. Đăng nhập tài khoản Adobe của bạn trên `mixamo.com`, tải lên nhân vật 3D (`.fbx`/`.obj`) và chọn các animation chơi đùa (ví dụ: `Jumping`, `Waving`, `Silly Dancing`, `Cheering`).
2. Xuất file `.fbx` (chọn **With Skin**) rồi chuyển sang `.glb` bằng Blender (`File -> Export -> glTF 2.0 (.glb)`).
3. Chép các file `.glb` vào thư mục này (`public/models/`), ví dụ:
   - `mascot-radish.glb`
   - `mascot-bear.glb`
   - `mascot-goldfish.glb`
4. Cập nhật `public/models/mixamo-config.json`:

```json
{
  "radish": "/models/mascot-radish.glb",
  "bear": "/models/mascot-bear.glb",
  "goldfish": "/models/mascot-goldfish.glb"
}
```

`Mascot3DScene.tsx` sẽ tự động phát hiện, nạp bằng `GLTFLoader`, chuẩn hóa chiều cao lên đồi cỏ và chạy `AnimationMixer` theo đúng chuyển động từ Mixamo.
