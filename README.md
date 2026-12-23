# HATI LIVING — Hệ thống Quản lý Kho phòng & Hoa hồng (Kiến trúc 3 Tầng)

Hệ thống vận hành theo mô hình **3-Tier Architecture** tách biệt hoàn toàn lớp hiển thị, lớp nghiệp vụ và cơ sở dữ liệu chuẩn 3NF:

```text
Browser / Mobile
   │  (HttpOnly Cookie: hati_session)
   ▼
Next.js 15 App Router (Frontend + BFF Proxy `/api/v1/*`)
   │  (Internal HTTP / REST JSON + Multipart)
   ▼
Spring Boot 3.4 REST API (Java 21 · Spring Security · Flyway · Telegram Worker)
   │  (JDBC / HikariCP)
   ▼
PostgreSQL 17 (Schema 3NF `hati` + `hati_ops`, Local Docker hoặc Supabase Cloud PostgreSQL)
```

## Tài liệu chi tiết

- [Kiến trúc CSDL 3NF & Quy trình nghiệp vụ](docs/DATABASE_3NF_ARCHITECTURE.md)
- [Hướng dẫn chạy Localhost trên Windows & Docker](docs/HUONG_DAN_LOCALHOST_WINDOWS.md)

## Khởi chạy nhanh bằng Docker Compose

```powershell
docker compose up --build
```

Sau khi container sẵn sàng:
- **Frontend:** http://localhost:3000
- **Backend API / Health:** http://localhost:8080/actuator/health

## Kiểm thử

```powershell
# Backend (Spring Boot + Flyway + H2 Integration Tests)
npm run test:backend

# Frontend (TypeScript + ESLint + Node Tests + Next Build)
npx tsc --noEmit
npm run lint
npm test
npm run build
```
