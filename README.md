# Ghép Mảnh

Game xếp hình nhẹ nhàng, chơi một mình: kéo các mảnh nhiều ô vào bảng cho kín, cắt mảnh dư để dành cho màn sau, qua màn để mở khoá hình to và rối hơn. 30 màn, tự lưu tiến độ trong trình duyệt.

## Chơi

Mở `dist/ghep-manh.html` bằng Chrome / Edge / Firefox (máy tính hoặc điện thoại). Chỉ một file, không cần cài đặt, gửi cho bạn bè được.

## Luật

- **Xếp kín bảng:** kéo mảnh vào các ô trống. Ô sọc sẫm là ô khoá.
- **Xoay / lật:** chạm vào mảnh trong khay để xoay; nút Xoay, Lật hoặc phím `R`, `F`. Đang kéo thì lăn chuột để xoay. Chạm mảnh trên bảng để lấy ra. `Z` để hoàn tác.
- **Cắt:** có màn cho mảnh dư ô. Bấm **Cắt**, chọn mảnh, chọn một đường cắt thẳng. Mỗi màn có số nhát chuẩn; cắt quá thì mất sao.
- **Túi mảnh thừa:** mảnh không dùng tới khi qua màn sẽ vào Túi (tối đa 8 mảnh) và theo sang màn sau. Một số màn cố tình thiếu mảnh để dùng đồ trong Túi.
- **Mảnh vụn:** bí thì xin mảnh 1 ô, mỗi mảnh trừ 1 sao — nên màn nào cũng qua được.
- **Mở khoá:** qua màn 5, 12, 20 sẽ mở hình 5, 6, 7 ô; bảng lớn dần từ 4×4 lên 5×5, 6×6, 7×7. Các hình đã gặp nằm trong Bộ sưu tập.

## Code

```
index.html        khung trang
src/logic.js      hình (xoay, lật, cắt, dạng chuẩn) + bộ sinh màn từ lời giải có thật
src/ui.js         giao diện: kéo thả, cắt, túi, chọn màn, bộ sưu tập, âm thanh
src/style.css     giao diện pastel
tools/test.js     kiểm tra 30 màn đều giải được với đúng số nhát cắt chuẩn:  node tools/test.js
tools/build.js    đóng gói ra dist/ghep-manh.html:                           node tools/build.js
```

Thêm / sửa màn: bảng `DEFS` trong `src/logic.js` (cỡ bảng, cỡ mảnh, ô khoá, số mảnh dư cần cắt, màn thiếu mảnh), rồi chạy `node tools/test.js` và `node tools/build.js`.
