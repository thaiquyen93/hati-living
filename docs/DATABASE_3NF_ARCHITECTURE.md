# Kiến trúc CSDL 3NF — HATI LIVING (Spring Boot + PostgreSQL)

Tài liệu mô tả cấu trúc cơ sở dữ liệu chuẩn **1NF / 2NF / 3NF** cho mô hình **3 actor** (`admin`, `saler`, `ctv`), được quản lý phiên bản bằng **Flyway** trong Spring Boot Backend (`backend/src/main/resources/db/migration/`).

> Database chạy thuần trên **PostgreSQL** (Docker PostgreSQL ở local hoặc Managed Supabase PostgreSQL ở Production). Toàn bộ nghiệp vụ, phân quyền RBAC, upload ảnh/video, duyệt phòng, worker Telegram và tính lương chạy tại tầng **Spring Boot 3.4**, Frontend không kết nối trực tiếp xuống database.

## 1. Các vai trò (Actors) & Phân quyền (Spring Security JWT Cookie)

| Vai trò | Mô tả nghiệp vụ | Phạm vi dữ liệu API |
|---|---|---|
| `admin` | Quản trị & điều hành | Toàn quyền: phòng, tòa nhà, chủ nhà, hoa hồng chủ nhà, duyệt phòng/cọc, quản lý nhân sự Saler/CTV, cấu hình Level, phiên bản chính sách hoa hồng, kết sổ & tính lương |
| `saler` | Nhân viên dẫn khách & chốt phòng trực tiếp | Xem phòng trống đã duyệt, đăng phòng mới (chờ Admin duyệt), nhận ticket báo dẫn từ Telegram trên web (khóa hàng bi quan `PESSIMISTIC_WRITE`), báo kết quả dẫn khách, khai báo đặt cọc (nhận cọc từ khách, có vùng chữ ký khách hàng), xem bảng lương/thu nhập cá nhân |
| `ctv` | Cộng tác viên tìm khách | Tìm kiếm & xem phòng trống đã duyệt (API lọc bỏ `real_address`, thông tin chủ nhà và hoa hồng chủ nhà), báo dẫn khách / lên lịch xem phòng (đẩy `visit_ticket` vào hàng đợi Telegram), theo dõi lịch sử dẫn khách & hoa hồng cá nhân |

---

## 2. Sơ đồ quan hệ thực thể (ERD)

```mermaid
erDiagram
    commission_levels ||--o{ staff_profiles : "xep cap bac"
    users ||--o| staff_profiles : "saler / ctv"
    users ||--o{ user_level_history : "lich su len/xuong cap"
    commission_policy_versions ||--o{ commission_policy_rules : "quy tac % bat bien"
    commission_levels ||--o{ commission_policy_rules : "theo level & so phong chot"

    landlords ||--o{ buildings : "chu nha toa nha"
    buildings ||--o{ rooms : "bat buoc (phong le is_single_room=true)"
    rooms ||--o| room_private_details : "hoa hong chu nha & noi bo"
    rooms ||--o{ room_media : "1NF anh & video"

    customers ||--o{ visits : "khach xem phong"
    rooms ||--o{ visits : "phong duoc dan"
    users ||--o{ visits : "ctv_id / saler_id"

    visits ||--o| deposits : "1-1 visit_id (khong lap FK)"
    deposits ||--o{ deposit_ledger : "thu chi thuc te"

    commission_policy_versions ||--o{ payroll_periods : "chinh sach ky"
    payroll_periods ||--o{ payroll_adjustments : "thuong / khau tru"
    payroll_periods ||--o{ payroll_payments : "da chi tra"
    payroll_periods ||--o{ payroll_snapshots : "chot bat bien khi locked"
```

---

## 3. Các cải tiến chuẩn hóa 3NF đã áp dụng

1. **Loại bỏ trùng lặp giữa `rooms` và `buildings`:**
   - Mọi phòng gắn bắt buộc `building_id UUID NOT NULL REFERENCES hati.buildings(id)`. Phòng lẻ tự động tạo 1 bản ghi `hati.buildings` với `is_single_room = true`.
   - `city`, `district`, `ward`, `street`, `real_address`, `landlord_id` chỉ lưu ở `hati.buildings` và `hati.landlords`. Bảng `hati.rooms` không lặp lại các cột địa chỉ/chủ nhà.
2. **Chuẩn hóa 1NF cho ảnh/video ở `hati.room_media`:**
   - Tách riêng thành 1 dòng/tệp (`media_type`, `mime_type`, `storage_key`, `sort_order`, `is_cover`), loại bỏ hoàn toàn mảng lồng trong bảng `rooms`. `RoomMediaService` giới hạn tối đa 10 ảnh + 1 video/phòng, MIME whitelist (`image/jpeg`, `image/png`, `image/webp`, `video/mp4`, `video/webm`).
3. **Loại bỏ trùng lặp giữa `visits` và `deposits`:**
   - `hati.deposits` chỉ giữ khóa ngoại `visit_id UUID UNIQUE NOT NULL REFERENCES hati.visits(id)` (không lặp `room_id`, `customer_id`, `ctv_id`, `saler_id`). Lưu chữ ký xác nhận khách hàng (`customer_signature_data` + `customer_signed_at`).
   - Trường hợp Saler chốt trực tiếp không hẹn trước, `FinancePayrollService` tạo đồng thời bản ghi `visits` (`visit_source = 'saler_direct'`) và `deposits` trong cùng `@Transactional`.
4. **Lịch sử chính sách hoa hồng & Bảng lương 3NF:**
   - `hati.commission_policy_versions` + `hati.commission_policy_rules`: khóa không cho sửa khi đã kích hoạt (`active`/`retired`), hỗ trợ quy tắc bậc thang theo `level_id` và `min_closed_rooms`..`max_closed_rooms`. Chặn cấu hình khoảng giao nhau.
   - `hati.user_level_history`: ghi lại lịch sử nâng/hạ cấp bậc.
   - Trong kỳ mở (`open`/`reconciling`), `FinancePayrollService` tính động trực tiếp từ số phòng đã chốt (`confirmed` deposits). Chỉ khi Admin bấm **Kết sổ & Khóa kỳ** (`locked`), dữ liệu mới được lưu vào `hati.payroll_snapshots`.
5. **Quy trình Ticket báo dẫn & Chống nhận trùng (`Concurrency`):**
   - CTV tạo lịch dẫn (`visits` ở trạng thái `pending_claim`) → lưu hàng đợi `hati_ops.telegram_outbox` (`visit_ticket`).
   - `TelegramOutboxWorker` (`@Scheduled` trong Spring Boot) gửi tin nhắn Telegram; Saler bấm xác nhận trên web → `VisitService.claimVisit` khóa hàng (`LockModeType.PESSIMISTIC_WRITE`), ngăn 2 Saler cùng nhận 1 khách.

---

## 4. Tệp Flyway Migration & Backend Entities

- [`V1__hati_3nf_schema.sql`](../backend/src/main/resources/db/migration/V1__hati_3nf_schema.sql) — DDL đầy đủ các bảng `hati` và `hati_ops`, constraints và triggers.
- [`V2__seed_defaults.sql`](../backend/src/main/resources/db/migration/V2__seed_defaults.sql) — Dữ liệu danh mục mặc định (Level `SL-L1..L3`, `CTV-L1..L3`, Policy v1, Display Settings).
- [`ReferenceBootstrapRunner.java`](../backend/src/main/java/com/hatiliving/backend/service/ReferenceBootstrapRunner.java) — Khởi tạo danh mục cấp bậc/chính sách chuẩn khi bảng trống và tạo Admin đầu tiên nếu cấu hình `BOOTSTRAP_ADMIN_EMAIL` + `BOOTSTRAP_ADMIN_PASSWORD` trên DB trống (không chứa user/mật khẩu hardcode).
