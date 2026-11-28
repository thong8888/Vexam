# vExam — Hệ thống quản lý phòng thi trực tuyến nội bộ

Hệ thống thi trắc nghiệm nội bộ (LAN) gồm:
- **Backend**: FastAPI + PostgreSQL 16 + Redis 7 + Alembic + WebSocket
- **Frontend Admin**: React 18 + TypeScript + Tailwind CSS (`/admin`)
- **Frontend Exam**: React 18 + TypeScript + Tailwind CSS (`/`)
- **Exam Kiosk**: Electron 32 (Windows kiosk mode)
- **Reverse Proxy**: Caddy 2

## Cài đặt & Khởi chạy nhanh

1. Tạo file `.env` từ mẫu:
   ```bash
   cp .env.example .env
   ```
   *(Chỉnh `POSTGRES_PASSWORD` và `JWT_SECRET` trước khi chạy production)*

2. Khởi chạy toàn bộ hệ thống bằng Docker Compose:
   ```bash
   docker compose up -d --build
   ```

3. Kiểm tra trạng thái các container:
   ```bash
   docker compose ps
   ```

4. Truy cập:
   - **Admin Panel**: `http://localhost/admin` (mặc định: `admin` / `admin123`)
   - **Phòng thi thí sinh**: `http://localhost`
   - **API Health**: `http://localhost/api/health` (hoặc `/health` nội bộ)

## Tài khoản mặc định

- **Super Admin**: `admin` / `admin123`
- **Giám thị phòng**: `giamthi1` – `giamthi10` / `giamthi1123` – `giamthi10123`

> ⚠️ Đổi mật khẩu mặc định ngay sau khi đăng nhập lần đầu.
