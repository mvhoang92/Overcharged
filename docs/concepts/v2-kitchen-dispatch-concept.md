# Bếp Xanh Bão Táp (Overcharged v2) — Concept & Design Spec

> **Cập nhật (2026-11-28 — Đã chốt):** Chuyển sang spec chính thức tại [`docs/superpowers/specs/2026-11-28-bep-xanh-2d-design.md`](../superpowers/specs/2026-11-28-bep-xanh-2d-design.md) theo hướng **Cách 1 (Tài xế tự tấp lề đòi đơn; trễ mới phải bấm Gọi lại xe chờ `d` giây)** và đồ họa **2D góc 3/4 (Y-sort 2.5D)**. Tài liệu dưới đây giữ lại để tham khảo ý tưởng canh nhịp gọi trước ban đầu.

## 1. High Concept (Ý tưởng cốt lõi)

Người chơi điều hành một quán ăn đường phố Việt Nam (Phở, Cơm tấm, Bánh mì, Trà sữa) hợp tác giao hàng bằng đội xe điện (**Bike / VF 5**).

Khác với Overcooked truyền thống (làm xong món là đặt lên băng chuyền qua màn), ở đây người chơi phải **cân bằng 2 nhịp đồng hồ song song**:
1. **Nhịp nấu ăn:** Sơ chế → Nấu / Chiên → Đóng hộp (trước khi món cháy hoặc khách hủy đơn).
2. **Nhịp gọi xe (`d` giây chuẩn bị đến):** Bấm **Gọi xe** *trong lúc đang nấu* để tài xế chạy từ ngoài phố vào lề quán đúng lúc món ăn vừa hoàn thành.

### Tại sao hướng này mạnh hơn v1?
- **Chơi sâu & không bị tuyến tính:** Nhiều trạm bếp chạy song song (thái thịt, ninh nước dùng, chiên trứng, đóng gói, rửa khay) thay vì chỉ nối đuôi `Rửa → Sạc → Xuất`.
- **Rủi ro thương hiệu bằng 0:** Bỏ cơ chế xe điện cháy/nổ khi quá sạc; thay bằng tình huống đời thường hài hước của tài xế công nghệ.
- **Đúng tâm lý quán ăn Việt:** Chủ quán gọi shipper sớm quá thì shipper tới đợi bỏ đi; gọi muộn quá thì đồ ăn nguội, mất điểm nóng hổi.

---

## 2. Core Loop & Cơ chế "Chờ xe"

```
[Nhận đơn trên bảng]
       │
       ├──► (Bếp) Sơ chế ─► Nấu/Chế biến ─► Đóng hộp ─► Món nóng (Hot) ─► (Nếu đợi lâu) Nguội (Cold)
       │
       └──► (Lề đường) Bấm GỌI XE ─► Xe đang tới (ETA: d giây) ─► Xe đậu chờ (Patience: p giây)
                                                                       │
                                           ┌───────────────────────────┤
                                           ▼                           ▼
                              Giao kịp trước khi p = 0      Hết kiên nhẫn (p = 0)
                              (Perfect Sync nếu vừa khớp)   Xe chạy mất! Phải GỌI LẠI
```

### Quy tắc chi tiết
1. **Giai đoạn làm quen (Màn 1 — Nấu xong rồi gọi):**
   - Thời gian xe tới ngắn (`d = 2–3s`), thời gian tài xế chờ dài (`p = 15s`).
   - Người chơi làm quen việc nấu món, đóng hộp, đặt ra quầy giao rồi bấm gọi xe.
2. **Giai đoạn chính (Màn 2+ — Canh thời gian `d` để gọi trước):**
   - Mỗi loại xe có thời gian tới khác nhau:
     - **Xe máy (Bike):** `d = 6s`, chờ tối đa `p = 9s`, chở đơn 1–2 món.
     - **Ô tô (VF 5):** `d = 10s`, chờ tối đa `p = 11s`, chở đơn nhóm/tiệc 3–4 món (hoặc món cồng kềnh).
   - **3 kết quả khi khớp nhịp:**
     - **Giao Chuẩn Nhịp (Perfect Handover):** Món vừa ra hộp và đặt/ném lên xe trong vòng **±2 giây** kể từ khi xe tấp lề → **+50% điểm thưởng, giữ/tăng Combo, món đạt trạng thái Nóng hổi**.
     - **Món xong trước xe (Đợi xe):** Món nằm trên quầy giao quá **6 giây** bị chuyển thành **Nguội** → mất bonus nóng hổi (vẫn giao được).
     - **Xe tới trước món (Tài xế chờ):** Đồng hồ kiên nhẫn của tài xế bắt đầu đếm ngược (`p` giây) kèm tiếng còi nhắc. Nếu hết `p` mà chưa nhận đủ món → **tài xế hủy cuốc chạy đi** (reset Combo, trừ nhẹ điểm cước). **Đơn hàng vẫn giữ nguyên** trên bảng (nếu chưa hết giờ tổng của khách) để người chơi **bấm gọi lại xe khác**.

---

## 3. Thiết kế UX tránh rối trên Mobile

1. **Tách rõ 2 trạng thái ngoài lề đường (2–3 Ô Đón Xe / Pickup Bays):**
   - **Chưa gọi:** Ô trống, có nút chạm trực tiếp hoặc nút `GỌI XE` theo loại xe yêu cầu.
   - **Đang tới (`d` giây):** Hiện bóng xe + thanh tiến trình xanh lá (`ĐANG TỚI · 4s`) và xe chạy dọc theo làn đường từ xa lại.
   - **Đã tới & Đang chờ (`p` giây):** Tài xế tấp vào ô, hiện icon món cần lấy + vòng tròn kiên nhẫn vàng→đỏ (`8s`).
2. **Không khóa ID phức tạp:**
   - Tài xế Bike đậu ở lề sẵn sàng nhận **bất kỳ món đã đóng hộp nào khớp đơn Bike** trên bảng (hoặc ném thẳng hộp đồ ăn từ bếp vào thùng xe).
3. **Bù thời gian chết:**
   - Bảng đơn luôn duy trì **3–4 đơn song song** để nếu lỡ bị tài xế hủy 1 đơn và phải gọi lại, người chơi luôn có việc ở bếp cho các đơn còn lại trong lúc chờ `d` giây.

---

## 4. Layout & Thành phần Bếp (Trạm Quận 1 — Mẫu đề xuất)

- **Phía trên (Lề đường & Giao hàng):**
  - Làn đường có xe máy/ô tô chạy qua lại (và xe ship tới đậu).
  - 2–3 **Ô Đón Xe** sát quầy giao hàng (nơi đặt hộp đồ ăn hoặc ném thẳng ra thùng xe).
- **Khu vực Bếp (Phía dưới & Hai bên):**
  - **Tủ nguyên liệu:** Thịt, rau/bánh phở, bánh mì, trà/sữa (bốc vô hạn).
  - **Thớt sơ chế:** Tap/giữ để thái (3–4s).
  - **Bếp nấu / Chảo chiên (2–3 bếp):** Tự nấu trong 6–8s; để quên quá 4s sau khi chín → cháy khét (phải đổ thùng rác & rửa nồi).
  - **Quầy Đóng Hộp (Packaging):** Cho món chín vào hộp Xanh (1–2 tap) để mang/ném ra xe.
  - **Bồn rửa:** Rửa khay/nồi (nếu dùng cơ chế trả đĩa/nồi).

---

## 5. Biến cố & Độ khó (Map 2–3)

| Map | Món chủ đạo | Biến cố đặc trưng |
|---|---|---|
| **1. Quán Phố Quận 1** | Bánh mì, Cơm sườn | Nhịp cơ bản `d = 6s`, giao thông nhẹ |
| **2. Ngõ Ẩm Thực Chợ Đêm** | Phở bò, Trà sữa | Bếp chia 2 bên ngõ (có làn xe máy chạy ngang giữa bếp) |
| **3. Giờ Cao Điểm Văn Phòng** | Combo tiệc VF 5 + Đơn lẻ | **Kẹt xe / Mưa rào:** thời gian `d` nhảy vọt (+3–4s) theo đợt, buộc gọi xe sớm hơn |

---

## 6. Tái sử dụng từ codebase hiện tại

- **Giữ nguyên:** Nền tảng Three.js + Vite + Vitest, Virtual Joystick + nút bấm mobile, cơ chế ném projectile (`flying`), hệ thống Combo/Score, character & vehicle GLB (`character.glb`, `motorcycle.glb`, `truck-green.glb`).
- **Thay thế:** Module `VehicleStateMachine` (rửa/sạc) đổi thành `DispatchBay` (ETA `d` + Patience `p`) và `KitchenStation` (sơ chế/nấu/đóng hộp/cháy).

---

## 7. Concept Art tham khảo

- [`docs/concepts/generated/v2-kitchen-dispatch-map.jpg`](generated/v2-kitchen-dispatch-map.jpg) — Bố cục quán ăn Việt + làn đón xe 3 ô ngoài lề
- [`docs/concepts/generated/v2-chefs-and-drivers.jpg`](generated/v2-chefs-and-drivers.jpg) — Lineup đầu bếp & tài xế (trạng thái sẵn sàng / sốt ruột chờ)
- [`docs/concepts/generated/v2-ui-dispatch-loop.jpg`](generated/v2-ui-dispatch-loop.jpg) — Mockup giao diện HUD & nút Gọi Xe trên mobile
