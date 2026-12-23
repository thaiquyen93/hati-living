# Hướng dẫn chạy HATI Living trên Localhost (Windows & Docker)

Hệ thống gồm 3 thành phần chạy tách biệt:
1. **PostgreSQL 17** (Docker local ở cổng `5432` hoặc kết nối Supabase Cloud PostgreSQL)
2. **Backend Spring Boot 3.4 (Java 21)** ở cổng `8080`
3. **Frontend Next.js 15 + BFF Proxy** ở cổng `3000`

---

## Cách 1: Chạy toàn bộ bằng Docker Compose (Khuyên dùng)

Yêu cầu: đã cài **Docker Desktop** và đang ở trạng thái *Engine running*.

```powershell
# Tại thư mục gốc dự án
copy .env.example .env
# Mở .env điền BOOTSTRAP_ADMIN_EMAIL và BOOTSTRAP_ADMIN_PASSWORD (>= 10 ký tự) cho lần khởi tạo DB đầu tiên
docker compose up --build
```

Sau khi các container khởi động xong:
- Mở trình duyệt: `http://localhost:3000`
- Đăng nhập bằng tài khoản Admin bạn vừa cấu hình trong `.env`, rồi vào `/employees/premium` để tạo tài khoản Saler / CTV.
- Kiểm tra API Health: `http://localhost:8080/actuator/health`

---

## Cách 2: Chạy phát triển từng tầng trên Windows (Developer Mode)

### 1. Chuẩn bị môi trường
- **Java 21** (Maven Wrapper `backend\mvnw.cmd` tự tải Maven nếu chưa có)
- **Node.js 22 LTS**
- **PostgreSQL 17 / 18** (có thể bật container `postgres` bằng `docker compose up -d postgres` hoặc dùng PostgreSQL cài sẵn trên máy)

### 2. Chạy Backend Spring Boot (cổng 8080)

```powershell
$env:BOOTSTRAP_ADMIN_EMAIL="admin@yourdomain.local"
$env:BOOTSTRAP_ADMIN_PASSWORD="<mat_khau_admin_it_nhat_10_ky_tu>"
cd backend
.\mvnw.cmd spring-boot:run
```

> Spring Boot tự động chạy **Flyway** (`V1__hati_3nf_schema.sql` & `V2__seed_defaults.sql`). Tài khoản Admin đầu tiên chỉ được tạo khi bảng `hati.users` còn trống và đủ cặp biến môi trường `BOOTSTRAP_ADMIN_EMAIL` / `BOOTSTRAP_ADMIN_PASSWORD`.

### 3. Chạy Frontend Next.js (cổng 3000)

```powershell
copy .env.example .env.local
npm install
npm run dev
```

Mở http://localhost:3000 (mọi request API `/api/v1/*` được BFF Proxy trong Next.js tự động chuyển tiếp qua `http://127.0.0.1:8080`).

---

## Triển khai Production với Supabase Cloud (Managed PostgreSQL + S3 Storage)

Hệ thống không dùng Supabase Auth/RLS/Edge Functions mà chỉ dùng PostgreSQL + S3-compatible bucket:
1. Đặt `JWT_SECURE_COOKIE=true`, tạo `JWT_SECRET` ngẫu nhiên dài tối thiểu 32 ký tự.
2. Trỏ `SPRING_DATASOURCE_URL` về Supabase Pooler JDBC URL (`?sslmode=require&stringtype=unspecified`).
3. Đặt `STORAGE_MODE=s3` và điền `S3_ENDPOINT`, `S3_BUCKET`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`.
4. Trên Vercel/Frontend, chỉ cần cấu hình `BACKEND_INTERNAL_URL=https://<domain-backend-spring-boot>`.
