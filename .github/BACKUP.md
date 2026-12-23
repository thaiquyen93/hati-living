# HATI — Sao lưu tự động (GitHub Actions, miễn phí)

| Workflow | Lịch (giờ VN) | Sao lưu gì | Lưu ở đâu |
|---|---|---|---|
| `hati-db-backup.yml` | Hằng ngày 02:23 | Toàn bộ database (schema + dữ liệu), khôi phục thử và đếm dòng từng bảng | Artifact GitHub 14 ngày, mã hoá |
| `hati-storage-backup.yml` | Chủ nhật 03:47 | Toàn bộ file Storage (ảnh phòng, tài liệu), kiểm SHA-256 từng file | rclone (R2 / Google Drive…) nếu có, nếu không thì artifact 3 ngày, mã hoá |

Lịch chạy tự động chỉ hoạt động khi workflow nằm trên **nhánh mặc định** của repo. Có thể chạy tay bất cứ lúc nào:
GitHub → Actions → chọn workflow → *Run workflow*. Khi thiếu secret, workflow tự bỏ qua (cảnh báo vàng, không báo lỗi).

## GitHub secrets cần thêm
GitHub → repo → Settings → Secrets and variables → Actions → *New repository secret*. **Không gửi giá trị qua chat,
không commit vào repo.**

| Secret | Bắt buộc | Giá trị |
|---|---|---|
| `HATI_BACKUP_DB_URL` | DB | URI Session pooler của role chỉ đọc `hati_backup` (cách lấy: `ops/backup/RESTORE.md`, mục *Cài đặt*) |
| `HATI_BACKUP_PASSPHRASE` | DB + Storage | Passphrase mạnh (≥ 32 ký tự). Lưu trong trình quản lý mật khẩu: **mất là không giải mã được backup** |
| `HATI_BACKUP_SUPABASE_URL` | Storage | `https://hlqwcifhjgvuljbpafgl.supabase.co` |
| `HATI_BACKUP_SUPABASE_KEY` | Storage | Supabase → Project Settings → API Keys → tạo **Secret key** riêng tên `github-backup` (`sb_secret_…`), để thu hồi riêng được. Workflow chỉ đọc (liệt kê + tải file), không ghi/xoá |
| `RCLONE_CONFIG` | Không | Nội dung tệp `rclone.conf` (chạy `rclone config` trên máy, ví dụ remote `r2` kiểu S3 Cloudflare R2 — 10 GB miễn phí) |
| `HATI_STORAGE_BACKUP_REMOTE` | Không | Đích, ví dụ `r2:hati-backup/storage` |

Vì sao nên có rclone: repo private gói Free chỉ có **500 MB** lưu artifact cho mọi workflow. Ảnh (~461 MB) gần chạm
mức này, nên khi không có rclone, bản Storage chỉ giữ 3 ngày (đủ để tải về máy). Với rclone, mỗi tuần thêm một bản
vào đích riêng và giữ lâu dài (tự xoá bản cũ bằng lifecycle rule của R2 nếu muốn).

## Khôi phục Storage
1. Tải `hati-storage-<run>.tar.gz.gpg` (từ artifact hoặc đích rclone).
2. `gpg -d hati-storage-<run>.tar.gz.gpg | tar -xz` → thư mục `storage/<bucket>/<đường dẫn>`, kèm `MANIFEST.tsv`.
3. Kiểm tra: `cd storage && tail -n +2 MANIFEST.tsv | awk -F'\t' '{print $4 "  " $1 "/" $2}' | sha256sum -c -`
4. Tải lên project Supabase đích (giữ nguyên tên bucket và đường dẫn), ví dụ bằng Supabase CLI
   `supabase storage cp -r storage/<bucket> ss:///<bucket> --experimental` hoặc rclone qua cổng S3 của Supabase Storage.

Khôi phục database: `ops/backup/RESTORE.md`.
