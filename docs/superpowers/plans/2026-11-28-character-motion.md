# Character Motion Implementation Plan

> For agentic workers: execute the tasks in order; each uses the same rig and the preceding task's interface.

**Goal:** Mẫu Tí Điện dáng gọn có thể xem cận cảnh và chơi ở góc Map 1.

**Architecture:** Tách bộ khớp và pose ra khỏi mô phỏng tính điểm. Bộ dựng hình đọc trạng thái thực của người chơi; preview có thể tua lại chính các động tác đó.

**Tech stack:** Three.js, Vite, Vitest, Playwright.  
**Spec:** `docs/superpowers/specs/2026-11-28-character-motion-design.md`

## Global constraints

Giữ kích thước đơn; giữ màu đồng phục; không đổi tốc độ nhân viên, luật nhặt/đặt, thời gian sạc hoặc thời hạn đơn.

## Review focus

Kiểm tra lướt khi đang bê; đổi hướng giữa bước; đặt rồi nhặt ngay; đơn hết hạn khi đang cõng; nhấn Cọ khi không có xe trong bồn.

## Tasks

- [x] **Tạo bộ khớp.** Trong module `src/map1/characterMotion.js`, dựng thân, vai, khuỷu, cổ tay, hông, gối, cổ chân và hai điểm gắn tải trước/sau. Dùng cùng rig cho mẫu trong `docs/concepts/entity-preview.js` và sân trong `src/map1/playtest.js`. Kiểm tra tỉ lệ tải bằng world scale khi đổi cha trong Three.js.
- [x] **Tạo và nối chuyển động.** Dẫn nhịp bước theo quãng đường đi; giữ hai tay ở điểm đỡ khi có tải. Kích hoạt nhặt/đặt, lướt và cọ theo kết quả tương tác, không theo phím thô. Kiểm tra năm tình huống ở trên bằng trạng thái thật của `Map1Session`.
- [x] **Bàn duyệt mẫu.** Trong `docs/concepts/entity-preview.html`, cho chọn tay không, khách, rau hoặc bò và phát lại động tác tại hai góc nhìn đồng bộ. Trên Chrome 360 px kiểm tra tay có chạm tải, chân có chạm sàn, khách không che mặt Tí và hai chân không tiếp tục chạy khi nhả joystick. Chạy lại bộ test và production build trước khi đưa mẫu ra duyệt.
