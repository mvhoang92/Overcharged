# Overcharged — Lộ trình MVP 1 → MVP 2

- **Ngày:** 2026-11-30
- **Trạng thái:** MVP 1 (bản chơi thử) đã deploy; MVP 2 là kế hoạch, chưa làm.
- **Bản chơi thử:** https://overcharged-hoang-c3b5.vercel.app (thêm `?all=1` để mở hết màn)
- **Code:** `src/overcharged/` — `sim.ts` (luật chơi thuần, có test), `kit.ts` (model chibi), `main.ts` (hiển thị, điều khiển, giao diện)

---

## MVP 1 — đã có (bản chơi thử)

**Vòng chơi:** khách đặt xe qua app → lấy đúng mẫu xe ở bãi → xử lý lỗi (rửa / sạc / sửa) → gắn đồ theo đơn → đưa ra đúng cổng điểm đến. Thiếu gì cổng không cho xuất.

- **1 bản đồ duy nhất**, dùng chung cho 5 màn, luồng đi một chiều từ dưới lên: bãi xe ở dưới, trạm xử lý hai mép, kệ đồ gắn giữa sân, cổng ở trên.
- **5 màn**, mỗi màn mở 1 món mới: Trạm Quận 1 (học việc) · Kho Express (thùng giữ lạnh) · Bãi biển (ghế trẻ em) · Ngày mưa (áo mưa) · Chợ Tết (cành đào, cây quất).
- **Cơ chế:**
  - Rửa và sửa đều bấm liên tục. Sạc tự chạy; sạc quá lâu thì bốc khói, rồi cháy.
  - Có bình cứu hỏa. Xe cháy rụi thì đưa ra xe cẩu.
  - Có ô đỗ tạm và khu sọc cho xe cẩu kéo xe đi.
  - Xe chở được nhiều món: xe máy 2, VF 5 2, VF 9 3.
- **Điểm:** tối đa 5 sao mỗi ván, đạt 1 sao thì mở màn sau.
- **Điều khiển:** joystick + 3 nút, nút đổi icon và chữ theo tình huống. Rung điện thoại trên Android. LƯỚT có vòng hồi chiêu.
- **Phong cách:** chibi 3D kiểu game Switch. Các trạm phải tự nói lên công dụng (show, don't tell). Kích thước xe và đồ giữ đồng bộ ở mọi chỗ.

---

## MVP 2 — nhiều bản đồ, mỗi bản đồ một "chiêu"

**Mục tiêu:** giống Overcooked, mỗi bản đồ có bố cục riêng và **một cơ chế đặc trưng** làm nên sự hỗn loạn vui, chứ không chỉ thêm đơn hay thêm cổng. Luật lõi (lấy xe → xử lý → gắn đồ → xuất cổng) giữ nguyên để người chơi không phải học lại từ đầu.

### Nguyên tắc thiết kế bản đồ (bắt buộc)
1. **Thử thách nhưng hợp lý, không đánh đố gây ức chế.** Mọi nguy cơ đều phải có báo trước (đèn, còi, mũi tên, rung) từ 2 giây trở lên.
2. **Mỗi bản đồ một chiêu chính.** Chiêu mới xuất hiện nhẹ ở đầu màn, rồi tăng dần.
3. **Không phạt nặng vì xui.** Va chạm hay chướng ngại làm mất thời gian, nhưng không làm mất xe hoặc đơn ngay lập tức.
4. **Đi tới được mọi trạm.** Lối đi rộng ít nhất 1,1 ô. Có test tự động kiểm tra (đã có cho bản đồ MVP 1).
5. **Đọc được trên điện thoại dọc.** Tối đa 4 cổng, tối đa 6 thùng đồ, trạm không che nhau.

### Danh sách chiêu bản đồ (học từ Overcooked, đổi sang bối cảnh trạm xe điện Việt Nam)

| Chiêu | Kiểu Overcooked | Cách làm trong Overcharged | Báo trước / giữ công bằng |
|---|---|---|---|
| **Người đi bộ băng qua** | Khách / NPC đi ngang bếp | Vạch qua đường giữa sân; nhóm người đi bộ (có cả cụ già, học sinh, người dắt chó) băng qua theo chu kỳ, chắn đường | Đèn tín hiệu đổi màu + còi 2 giây trước; người đi bộ không làm rơi đồ, chỉ chắn lối |
| **Băng chuyền mũi tên** | Băng chuyền đưa nguyên liệu | Sàn băng chuyền có mũi tên chạy: xe từ bãi được băng chuyền đưa vào, hoặc đồ gắn trôi tới kệ; người đứng lên cũng bị trôi | Mũi tên sáng chỉ hướng; tốc độ chậm và cố định |
| **Xe máy chạy cắt ngang** | Chướng ngại di chuyển | Làn xe giữa trạm, xe máy / shipper chạy ngang theo chu kỳ; va vào thì bị đẩy lùi | Mũi tên + còi bíp trước 2 giây ở đầu làn |
| **Phà / bản đồ chia đôi** | Bếp chia hai bờ, bè di chuyển | Trạm hai bờ sông, phà đưa người qua lại theo nhịp; ném đồ gắn qua sông | Phà có đồng hồ đếm; luôn có cách ném đồ qua thay vì phải chờ phà |
| **Sàn trơn** | Sàn băng | Sàn ướt khi mưa / vệt dầu: đi bị trượt quán tính | Vùng trơn có màu khác rõ ràng, không đặt sát cổng hay trạm sạc |
| **Cúp điện luân phiên** | Bếp đổi trạng thái | Trụ sạc thay phiên mất điện vài giây; xe trên đó tạm dừng sạc, không bị phạt | Đèn trụ nhấp nháy trước khi tắt |
| **Bản đồ đổi giữa ca** | Bếp rung, tách đôi giữa màn | Giữa ca có rào công trình dựng lên, một trạm chuyển chỗ hoặc mở lối mới | Thông báo "Sắp sửa đường!" 3 giây; trạm mới có mũi tên chỉ |
| **Bàn xoay / bãi xe tầng** | Trạm di chuyển | Mâm xoay đưa trụ sạc vòng quanh, hoặc bãi xe tầng có thang nâng | Nhịp đều, có đếm ngược |
| **Cổng đổi điểm đến** | — (chiêu riêng) | Biển cổng đổi điểm đến mỗi 30–40 giây | Biển cổng nháy và đếm ngược trước khi đổi |

### Đề xuất 6 bản đồ cho MVP 2

| # | Bản đồ | Chiêu chính | Chiêu phụ (mở dần) |
|---|---|---|---|
| 1 | Ngã tư trung tâm | Người đi bộ băng qua theo đèn tín hiệu | Xe máy chạy cắt ngang |
| 2 | Kho Express băng chuyền | Băng chuyền mũi tên đưa xe và đồ gắn | Đổi chiều băng chuyền giữa ca |
| 3 | Trạm bến phà | Bản đồ chia đôi bởi sông, phà qua lại | Ném đồ qua sông |
| 4 | Trạm cao tốc mưa bão | Sàn trơn + mưa | Cúp điện luân phiên |
| 5 | Bãi xe tầng | Thang nâng đưa xe giữa 2 tầng | Bàn xoay trụ sạc |
| 6 | Phố đêm sửa đường | Bản đồ đổi giữa ca (rào công trình) | Cổng đổi điểm đến |

Mỗi bản đồ có 3–5 màn: màn đầu dạy chiêu ở cường độ thấp, các màn sau tăng nhịp và kết hợp món đồ gắn đã học.

### Việc kỹ thuật cần cho MVP 2
- Chuyển bố cục bản đồ thành **dữ liệu theo từng map** (hiện `layout()` đang viết cứng 1 bản đồ, chỉ đổi cổng và thùng theo màn).
- Thêm **hệ thống vật thể động** trong `sim.ts`: NPC đi theo đường, vùng sàn đẩy (băng chuyền), vùng trơn, nền di chuyển (phà, thang nâng), sự kiện theo lịch (đèn, cúp điện, đổi bản đồ). Tất cả vẫn là logic thuần, có test.
- Test chung cho mọi bản đồ:
  - đi tới được mọi trạm ở mọi trạng thái của chiêu;
  - mọi đơn đều làm được trong thời gian cho phép (kể cả lúc phà ở bờ bên kia).
- Kiểm tra tốc độ khung hình trên Android tầm trung trước khi thêm chiêu nặng (nhiều NPC, băng chuyền).

---

## Tồn đọng / để sau

- **Đơn combo** (một chuyến chở khách + thú cưng, khách + hàng): đã có nền xe chở nhiều món; cần phiếu đơn nhiều hàng hóa và điểm thưởng combo.
- **Bảo hiểm chuyến đi:** tạm bỏ; có thể quay lại làm món thưởng (gắn thêm thì được tip). Tên thương hiệu (Vinmec…) cần phía thương hiệu đồng ý.
- **Tên địa danh:** "Trạm Quận 1" đi với cổng "Phố cổ" bị lệch vùng miền. Cần chốt: đổi tên màn thành "Trạm Hoàn Kiếm", hoặc đổi cổng thành "Phố đi bộ Nguyễn Huệ" / "Chợ Bến Thành".
- **Cân chỉnh số:** ngưỡng 5 sao, thời gian đơn, nhịp ra đơn theo dữ liệu chơi thật.
- **Hiệu năng:** đo khung hình trên máy thật (màn 4–5 nhiều trang trí hơn).
- **Sau MVP 2:** co-op 2–4 người, bảng xếp hạng, voucher, analytics, VI/EN (theo design doc gốc `docs/superpowers/specs/2026-11-27-overcharged-design.md`).
