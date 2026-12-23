# HATI — Backup & khôi phục database (miễn phí, tương thích Supabase Free)

## Cơ chế
- Workflow `.github/workflows/hati-db-backup.yml` (GitHub Actions, miễn phí): hằng ngày 02:23 (giờ VN)
  1. Đếm chính xác số dòng các bảng (Production, role chỉ đọc `hati_backup`).
  2. `supabase db dump`: `roles.sql`, `schema.sql`, `data.sql` (COPY).
  3. **Khôi phục thử** vào một Supabase local mới trên máy chạy GitHub (độc lập với Production), đếm lại và so sánh
     từng bảng (`ops/backup/compare_counts.py`). Bảng thay đổi trong lúc dump được ghi riêng, không tính là lỗi.
  4. Nén + mã hoá AES-256 (`gpg`, passphrase bí mật) → artifact `hati-db-<run>` lưu 14 ngày.
  5. Báo kết quả về Production (`hati_ops.backup_report`). Watchdog DB báo sự cố `backup` khi lần chạy gần nhất lỗi
     hoặc 26 giờ không có lần thành công (chỉ bắt đầu theo dõi sau lần báo cáo đầu tiên).
- Role `hati_backup`: đăng nhập, `pg_read_all_data` + BYPASSRLS, mặc định read-only, tối đa 4 kết nối, không ghi được
  bảng nào (chỉ gọi được `hati_ops.backup_report`). Không đọc được giá trị Vault (đã kiểm: 42501).

**Không nằm trong backup** (phải dựng lại khi khôi phục sang project mới):
Vault secrets (khóa mã hoá theo project), định nghĩa cron job, hàng đợi pg_net, file Storage (~461 MB ảnh/tài liệu —
chỉ có metadata `storage.objects`), cấu hình Auth/SMTP/API key, biến môi trường Vercel.

## Cài đặt một lần (Admin)
1. Supabase → project **HATI-LIVING-PRODUCTION** (`hlqwcifhjgvuljbpafgl`) → SQL Editor, chạy (tự tạo mật khẩu ≥ 32 ký tự,
   chỉ chữ và số, lưu trong trình quản lý mật khẩu; **không gửi qua chat**):
   `alter role hati_backup with password '<MẬT_KHẨU>';`
2. Supabase → **Connect** → *Session pooler* → copy URI dạng
   `postgresql://postgres.hlqwcifhjgvuljbpafgl:[YOUR-PASSWORD]@aws-…pooler.supabase.com:5432/postgres`
   rồi đổi `postgres.` thành `hati_backup.` và `[YOUR-PASSWORD]` thành mật khẩu ở bước 1.
3. GitHub → repo `livo-living` → Settings → Secrets and variables → Actions → *New repository secret*:
   - `HATI_BACKUP_DB_URL` = URI ở bước 2
   - `HATI_BACKUP_PASSPHRASE` = passphrase mạnh khác (lưu kèm trong trình quản lý mật khẩu — **mất passphrase thì
     không giải mã được backup**).
4. Báo Claude: chạy thử trên nhánh `ops/hati-db-backup` → kiểm tra `select * from hati_ops.backup_runs order by id desc`.
5. Sau khi chạy thử thành công: đưa workflow lên nhánh mặc định (`main`) để lịch hằng ngày hoạt động.
   (Push vào `main` không deploy: Ignored Build Step của Vercel bỏ qua mọi build từ git cho `main`.)

## Khôi phục
1. GitHub → Actions → *HATI DB backup* → lần chạy cần dùng → Artifacts → tải `hati-db-<run>` (zip), giải nén, rồi:
   ```
   gpg -d hati-db.tar.gz.gpg | tar -xz
   sha256sum -c SHA256SUMS
   ```
2. Đích khôi phục: project Supabase **mới** (khuyến nghị; không ghi đè Production đang chạy). Lấy URI (user `postgres`):
   ```
   psql --single-transaction -v ON_ERROR_STOP=1 -f roles.sql -f schema.sql \
     -c 'SET session_replication_role = replica' -f data.sql "$TARGET_DB_URL"
   ```
3. Dựng lại phần không có trong backup:
   - Vault: tạo secret worker mới (`select vault.create_secret('<hex 64>','hati_telegram_worker_v1');`), đặt cùng giá trị
     vào `HATI_TELEGRAM_WORKER_SECRET` trên Vercel; cập nhật uuid secret trong lệnh cron job 2.
   - Cron: tạo lại job 1 `hati-telegram-retry-v1`, job 2 `hati-v3-telegram-delivery` (lệnh trong PROJECT_STATUS.md §4 /
     migrations), job 5 `hati-finance-telegram-delivery` (ops/supabase/migrations/20261219080000_hati_finance_delivery_cron.sql), job `hati-ops-watchdog` (`select hati_ops.tick()` mỗi phút). Watchdog tự đồng bộ token Telegram ở lần ping đầu.
   - Vercel: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`,
     `HATI_TELEGRAM_EXPECTED_SUPABASE_ORIGIN` trỏ sang project mới → redeploy.
   - Storage: tải lại file (không có trong backup DB). Auth: SMTP, Site URL, Redirect URLs.
4. Kiểm tra: chạy `ops/backup/counts.sql` trên DB mới và so với `counts.after` trong backup
   (`compare_counts.py` dùng `counts.before`, `counts.after`, `counts.restored`).

## Kiểm thử đã làm
- Local (PG16): `counts.sql` + `compare_counts.py` — dump/restore sạch → `ok:true`; xoá 1 dòng trong bản khôi phục →
  phát hiện `mismatches` và exit 1. `gpg` mã hoá/giải mã khứ hồi đúng. `report.sh` bằng role `hati_backup` → ghi được
  `backup_runs` (thành công và thất bại); INSERT trực tiếp bị chặn (read-only).
- Chưa chạy được `supabase db dump` thật: cần secret ở bước 3 (máy Claude không kết nối TCP tới Supabase).
