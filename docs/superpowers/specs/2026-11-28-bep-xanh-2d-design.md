# Bếp Xanh Bão Táp — Game Design Spec (v2 · 2D Overcooked)

- **Ngày chốt:** 2026-11-28
- **Hướng gameplay:** Thuần **Overcooked Drive-thru** — Tài xế Xanh SM tự tấp vào lề đường đóng vai trò **đơn hàng** (hiện bong bóng món + thanh thời gian); giao kịp ăn điểm + combo, trễ thì tài xế phóng đi (mất combo) và xe mới tự động vào tiếp.
- **Hướng đồ họa (Chính thức):** **Cel-Shaded Arcade / Hoạt hình Viền Đậm 9:16** (tham chiếu chuẩn: `docs/concepts/generated/v2-portrait-ingame.jpg`)
  - Góc nhìn 2D 3/4 (Y-sort 2.5D), viền mực tối dày `#15121d` (2.6–3px), `devicePixelRatio` HD canvas (up to `2x`) giúp đường nét sắc lẹm trên màn hình điện thoại 6 inch.
  - Độ tương phản cao kiểu Overcooked / Brawl Stars: tủ bếp 2.5D có viền sáng mặt trên & ngăn kéo mặt trước, **vòng tiến độ tròn (`drawRadialRing`)** trên chảo/nồi/máy pha cà phê và quanh icon món của tài xế, thanh HUD dạng pill Arcade, cụm nút chạm tròn nổi 3D kèm icon SVG trực quan (`ĐỔI`, `LƯỚT`, `THÁI/NÉM`, `CẦM/ĐẶT`).

---

## 1. Mục tiêu & Trải nghiệm cốt lõi

- **Dễ hiểu trong 5 giây đầu:** Tài xế Xanh SM chạy vào lề đường, dựng xe hiện bong bóng món cần lấy → 2 đầu bếp phối hợp sơ chế, nấu, đóng hộp → đặt hoặc ném thẳng hộp vào xe (y hệt *Overcooked*).
- **Áp lực thuần bếp núc:** Không thêm nút gọi xe rườm rà; toàn bộ nhịp căng thẳng dồn vào phối hợp 2 đầu bếp, quản lý nhiều món song song, canh lửa tránh cháy bếp, và ném đồ kịp trước khi tài xế hết giờ chờ.

---

## 2. Core Loop & State Machine Ô Đón Xe (Pickup Bay)

Trên lề đường phía trên bếp có **3 Ô Đón Xe** (`Bay 1..3`). Mỗi ô hoạt động giống hệt **hàng đơn hàng trong *Overcooked***:

```
[EMPTY] ──(Spawn theo nhịp màn)──► [ARRIVING: 1.5s] ──► [WAITING: Hiện bong bóng món + Timer p giây]
   ▲                                                          │
   │                         ┌────────────────────────────────┴────────────────────────────────┐
   │                         ▼                                                                 ▼
   └──(Giao đủ món: +Điểm, +Combo, xe đi)───[SERVED]                     (Hết p giây: mất đơn, reset Combo, xe đi)
```

### Luật chi tiết
1. **Trạng thái `WAITING` (Tài xế đóng vai đơn hàng):**
   - Tài xế tấp vào ô, trên đầu hiện **bong bóng món ăn** + **icon các nguyên liệu cần ghép** + **thanh thời gian `p` giây** (22–30s tùy độ khó món).
   - Loại xe phản ánh quy mô đơn: **Xe máy** (1 món), **Ô tô VF 5** (đơn tiệc 2–3 món, điểm cao).
2. **Giao thành công (`SERVED`):**
   - Đặt hộp đồ ăn tại quầy đối diện ô hoặc **ném thẳng** hộp trúng vào thùng/cốp xe.
   - Thưởng **Giao nhanh** nếu còn >50% thời gian chờ; tăng Combo (`1x → 1.5x → 2x → 3x → 5x`).
   - Ô trống ra và tự đón tài xế mới sau 2–3s.
3. **Hết giờ chờ (`MISSED`):**
   - Tài xế lắc đầu phóng xe đi (**reset Combo**, trừ điểm nhẹ).
   - Ô tự giải phóng để đón đơn mới sau vài giây — giữ nhịp chơi liên tục không bị khựng.

---

## 3. Hệ thống Công thức kiểu Overcooked (`A + B → C`) — Bánh Mì · Cơm Tấm · Đồ Chiên · Quán Nước

Học theo triết lý thiết kế của **Overcooked 1 & 2**: dùng **cây công thức tổ hợp (Modular Combinatorial Recipes)**. Cùng một nền (`Bánh mì`, `Cơm tấm`, `Đồ chiên`, `Cà phê`, `Trà + Đá`) khi ghép thêm/thay nguyên liệu sẽ ra biến thể khác nhau, buộc người chơi phối hợp nhịp nhàng tránh ghép nhầm.

### 3.1 Nguyên liệu gốc & Chế biến trung gian

| # | Nguyên liệu gốc | Cách chế biến (`A → A'`) | Vai trò trong công thức |
|---|---|---|---|
| 1 | **Sườn heo** | Thớt (`Thái`) → Chảo (`Rán 4s`) = **Sườn rán** | Dùng cho *Cơm Sườn*, *Cơm Tấm* |
| 2 | **Đòn chả** | Thớt (`Thái`) = **Chả thái lát** | Nhân cho *Bánh Mì Chả*, *Bánh Mì Thập Cẩm* |
| 3 | **Trứng gà** | Chảo (`Rán 4s`) = **Trứng ốp la** | Dùng chéo cho *B.Mì Ốp La*, *B.Mì Thập Cẩm*, *Cơm Tấm* |
| 4 | **Dưa chuột & Rau** | Thớt (`Thái`) = **Dưa rau thái** | Topping dùng chung cho *Bánh Mì*, *Cơm Tấm*, *Set Gà Khoai* |
| 5 | **Khoai tây & Đùi gà** | Khoai (Thớt → Chiên 3.5s) · Đùi gà (Chiên 5s) | *Khoai Chiên*, *Gà Rán*, *Set Gà Khoai* |
| 6 | **Chanh & Đào** | Thớt (`Thái lát`) = **Chanh lát / Đào lát** | Topping cho *Trà Chanh*, *Trà Đào*, *Trà Nhiệt Đới* |
| 7 | **Bánh mì / Cơm tấm** | Dùng trực tiếp làm **Nền (Base)** | Nền dòng *Bánh Mì* & *Cơm Tấm* |
| 8 | **Cà phê hạt / Trà lá** | Ủ tại **Máy pha (2s)** = **Cốt Cà phê / Cốt Trà** | Nền dòng *Đồ uống* |
| 9 | **Sữa đặc & Đá viên** | Ghép trực tiếp vào **Máy pha** | Bắt buộc có **Đá viên** (+ **Sữa đặc**) để hoàn thành ly nước |

### 3.2 Ma trận Công thức `A + B → C` (14 Món · 4 Dòng)

#### Dòng 1: Bánh Mì (Nền = `Ổ bánh mì`)
| Công thức (`A + B + ...`) | Món thành phẩm (`C`) | Giá bán |
|---|---|---|
| `Bánh mì` + `Ốp la` + `Dưa rau thái` | **Bánh Mì Ốp La** | 20k |
| `Bánh mì` + `Chả thái` + `Dưa rau thái` | **Bánh Mì Chả** | 25k |
| `Bánh mì` + `Chả thái` + `Ốp la` + `Dưa rau thái` | **Bánh Mì Thập Cẩm** | 35k |

#### Dòng 2: Cơm Tấm & Đồ Chiên
| Công thức (`A + B + ...`) | Món thành phẩm (`C`) | Giá bán |
|---|---|---|
| `Cơm tấm` + `Sườn rán` + `Dưa rau thái` | **Cơm Sườn** | 35k |
| `Cơm tấm` + `Sườn rán` + `Ốp la` + `Dưa rau thái` | **Cơm Tấm** | 45k |
| `Khoai tây` (Thớt → Chảo 3.5s) → Hộp | **Khoai Tây Chiên** | 20k |
| `Đùi gà` (Chảo 5s) → Hộp | **Gà Rán Giòn** | 35k |
| `Gà rán` + `Khoai chiên` + `Dưa rau thái` | **Set Gà Khoai** | 50k |

#### Dòng 3: Cà Phê & Trà Đường Phố (Ủ Máy 2s + Đá viên bắt buộc)
| Công thức (`A + B + ...`) | Món thành phẩm (`C`) | Giá bán |
|---|---|---|
| `Cà phê` (ủ 2s) + `Đá viên` | **Cà Phê Đen Đá** | 15k |
| `Cà phê` (ủ 2s) + `Sữa đặc` + `Đá viên` | **Cà Phê Sữa Đá** | 20k |
| `Trà lá` (ủ 2s) + `Chanh lát` + `Đá viên` | **Trà Chanh** | 15k |
| `Trà lá` (ủ 2s) + `Đào lát` + `Đá viên` | **Trà Đào** | 25k |
| `Trà lá` (ủ 2s) + `Sữa đặc` + `Đá viên` | **Trà Sữa** | 25k |
| `Trà lá` (ủ 2s) + `Chanh lát` + `Đào lát` + `Đá viên` | **Trà Nhiệt Đới** | 30k |

### 3.3 Hệ thống Combo 2 tầng (Meal Combo + Streak Combo)

1. **Tầng 1 — Đơn Combo Nhiều Món (`Meal Combo`):**
   - **Combo Sáng:** `[B.Mì Ốp La]` + `[CF Sữa Đá]` → Thưởng **+10k**
   - **Combo B.Mì:** `[B.Mì Chả]` + `[CF Đen Đá]` → Thưởng **+10k**
   - **Combo Trà Chanh:** `[Khoai Chiên]` + `[Trà Chanh]` → Thưởng **+10k**
   - **Combo Cơm Tấm:** `[Cơm Tấm]` + `[Trà Đào]` → Thưởng **+15k**
   - **Combo Văn Phòng:** `[B.Mì Thập Cẩm]` + `[Trà Sữa]` → Thưởng **+15k**
   - **Combo Đại Tiệc Gà (3 món):** `[Gà Rán]` + `[Khoai Chiên]` + `[Trà Chanh]` → Thưởng **+15k**
   - **Combo Nhiệt Đới:** `[Set Gà Khoai]` + `[Trà Nhiệt Đới]` → Thưởng **+20k**

2. **Tầng 2 — Chuỗi Giao Liên Tiếp (`Combo Streak Multiplier`):**
   - Giao hoàn chỉnh liên tiếp → **`1x → 1.5x → 2x → 3x → 5x`**. Giao còn >50% kiên nhẫn thưởng **+10k Tips**; quá giờ reset Streak & trừ `10k`.

3. **Luật chống tắc bếp (Overcooked Fail-safe):**
   - Nhặt đồ hỏng/cháy từ chảo mang hoặc **ném `[E]` thẳng tới Cậu Vàng** góc trái để dọn ngay.

### 3.4 Lộ trình mở khóa 4 Màn

| Màn | Tên màn | Thời lượng | Món & Cơ chế mở khóa | Bay hoạt động | Ngưỡng 1–3 ★ |
|---|---|---|---|---|---|
| **Màn 1** | **Bánh Mì Chả & CF Sáng** | 90s | `B.Mì Ốp La (20k)`, `B.Mì Chả (25k)`, `B.Mì Thập Cẩm (35k)`, `CF Đen/Sữa Đá`, `Combo Sáng` | 2 Bay | 90k / 175k / 260k |
| **Màn 2** | **Trà Chanh & Khoai Chiên** | 105s | Mở **Khoai Chiên (20k)**, **Trà Chanh (15k)**, Chảo 3 & Máy pha 2 | 3 Bay | 130k / 250k / 370k |
| **Màn 3** | **Cơm Tấm & Trà Đào** | 110s | Mở **Cơm Sườn (35k)**, **Cơm Tấm (45k)** (`Sườn rán + Ốp la + Dưa rau`) & **Trà Đào (25k)** | 3 Bay | 170k / 320k / 470k |
| **Màn 4** | **Siêu Tiệm Full · Gà Rán** | 120s | Mở **Gà Rán (35k)**, **Set Gà Khoai (50k)**, **Trà Sữa (25k)**, **Trà Nhiệt Đới (30k)** & Combo 3 món | 3 Bay | 220k / 410k / 600k |

- **Bố cục chuẩn (theo `v2-portrait-ingame.jpg`):**
  - **Hàng trên:** Làn đường phố + 3 Ô Đón Xe + Quầy trả món mở ra vỉa hè.
  - **Khu giữa & dưới:** Bếp lưới 9×7 với 2 đảo giữa (Thớt, Chảo, Nồi Phở, Bàn chuyền), thùng nguyên liệu 2 bên & hàng dưới (kèm Máy pha cà phê), Bình chữa cháy và **Cậu Vàng** ở góc trái dưới.

---

## 4. Bố cục Màn dọc (Portrait 9:16) & Điều khiển Mobile

- **Màn hình:** **Màn dọc (Portrait 9:16)** là mặc định (khớp thói quen cầm điện thoại 1–2 tay khi mở link từ Zalo/FB/Messenger; trên desktop căn giữa khung dọc 9:16).
- **Phân tầng không gian theo chiều dọc (từ trên xuống dưới):**
  1. **Thanh HUD trên cùng (~8%):** Điểm, Combo, Đồng hồ đếm ngược, 3 ô trạng thái Bay thu gọn.
  2. **Làn đường & Ô Đón Xe (~24%):** Đường nhựa + vỉa hè + 3 Ô Đón Xe (`Bay 1..3`) xếp ngang sát mép trên bếp.
  3. **Sân Bếp (~50%):** Bố trí 2 tầng gọn theo chiều ngang (bếp đảo ở giữa có thớt, chảo, nồi phở, đóng hộp; thùng nguyên liệu & **bát ăn Cậu Vàng** để đổ đồ thừa dọc mép dưới/hai bên) với lối đi thoáng để ném thẳng đồ lên 3 Bay phía trên.
  4. **Khu vực điều khiển đáy màn hình (~18%):** Tách khỏi sân bếp để ngón tay không che mất nhân vật và quầy nguyên liệu.
- **Cụm nút điều khiển (thuần Overcooked 2 đầu bếp):**
  - **Bên trái:** Dynamic Virtual Joystick.
  - **Bên phải:**
    1. **`CẦM / ĐẶT` (to nhất):** Nhặt/đặt nguyên liệu, chảo, nồi, hộp; bỏ đồ vào hộp; múc món từ chảo/nồi vào hộp; giao hộp lên xe.
    2. **`THÁI / NÉM / XỊT` (vừa):** Đứng trước thớt = thái; cầm đồ/hộp = **ném bay vòng cung** về hướng nhìn; cầm bình chữa cháy = xịt dập lửa.
    3. **`ĐỔI` (nhỏ):** Đổi nhanh giữa 2 đầu bếp (*Tí Điện* & *Na Nước*) trong chế độ solo.
    4. **`LƯỚT` (nhỏ):** Lướt nhanh (Dash) qua hành lang bếp.
- **Selection Highlight:** Luôn tô viền sáng ô/trạm/xe mục tiêu đang trong tầm tương tác trước khi người chơi bấm nút.

---

## 5. Kiến trúc Kỹ thuật 2D (Lựa chọn A)

- **Engine đề xuất:** **Phaser 3 + TypeScript + Vite** (hoặc PixiJS 8 nếu muốn tự viết loop siêu nhẹ). *Phaser 3* được ưu tiên vì tích hợp sẵn Scene, Arcade/hit-box, Tween (squash & stretch), Particle (khói/lửa/hơi nước), Audio, và Input đa điểm.
- **Kỹ thuật 2.5D trên nền 2D:**
  - **Góc nhìn:** 3/4 top-down cố định (cùng góc với [v2-kitchen-dispatch-map.jpg](../../concepts/generated/v2-kitchen-dispatch-map.jpg)).
  - **Y-sorting:** Cập nhật `sprite.depth = sprite.y` cho toàn bộ nhân vật, bàn bếp, hộp và xe để tự động che khuất đúng chiều sâu.
  - **Ném đồ vòng cung 2D:** Vật bay giữ tọa độ mặt đất `(x, groundY)` và độ cao giả lập `zHeight` theo đường parabol: vẽ vật ở `(x, groundY - zHeight)`, vẽ bóng tròn cố định tại `(x, groundY)` co giãn theo `zHeight`.
  - **Animation gọn:** Nhân vật chỉ cần sprite 2 hướng (trái/phải lật gương) + tween nhún chạy/thái + overlay vật phẩm cầm trên tay.
- **Tái sử dụng từ codebase hiện có:**
  - Giữ lại hoàn toàn logic thuần TypeScript & Vitest trong `src/core/`: `ComboSystem`, `ScoreSystem`, `EventBus`, `nearestWithin`.
  - Bỏ tầng 3D Three.js (`src/map1/`, `src/game/`, `public/models/`) khi chuyển sang codebase 2D sạch sẽ (hoặc tách nhánh mới).

---

## 6. Concept Art & Playable Preview (đã tạo)

- **Preview chơi thử 2D Hoạt hình (màn dọc 9:16, 4 màn):** [bep-xanh-preview.html](../../concepts/bep-xanh-preview.html)
- **Bộ Nhân vật & Xe Hoạt hình 2D (tương tác):** [cartoon-characters.html](../../concepts/cartoon-characters.html)
- **Screenshot mockup màn dọc 9:16 như game thật:** [v2-portrait-ingame.jpg](../../concepts/generated/v2-portrait-ingame.jpg)
- **Sprite Sheet Cậu Vàng & Tài xế Xanh SM (nền trắng):** [v2-art-cauvang-drivers.jpg](../../concepts/generated/v2-art-cauvang-drivers.jpg)
- **Sprite Sheet Dụng cụ bếp, Chảo/Nồi, Bình chữa cháy & Hộp (nền trắng 4×3):** [v2-art-kitchen-items.jpg](../../concepts/generated/v2-art-kitchen-items.jpg)
- **Bảng sprite Nguyên liệu & Món ăn:** [v2-ingredients-dishes.jpg](../../concepts/generated/v2-ingredients-dishes.jpg)
- **Lineup Đầu bếp & Tài xế:** [v2-chefs-and-drivers.jpg](../../concepts/generated/v2-chefs-and-drivers.jpg)
- **Map bếp + Làn đón xe:** [v2-kitchen-dispatch-map.jpg](../../concepts/generated/v2-kitchen-dispatch-map.jpg)
- **Screenshot mockup bản ngang tham khảo:** [v2-ingame-shot.jpg](../../concepts/generated/v2-ingame-shot.jpg)
- **Mockup UI & Vòng lặp mobile:** [v2-ui-dispatch-loop.jpg](../../concepts/generated/v2-ui-dispatch-loop.jpg)
