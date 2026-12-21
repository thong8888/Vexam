# vExam — Hệ thống quản lý phòng thi và giám sát trực tuyến

vExam giúp nhà trường và hội đồng thi tổ chức kỳ thi, nạp đề đa định dạng và giám sát thí sinh theo thời gian thực ngay trên mạng nội bộ.

## Features
- Tách biệt 4 cổng truy cập theo vai trò: Quản trị, Hội đồng, Giám thị và Thí sinh
- Bảo mật tài khoản quản trị với 2FA (TOTP), 10 mã khôi phục dùng 1 lần và khóa 15 phút khi nhập sai 5 lần
- Nạp đề thi trắc nghiệm, tự luận từ Excel, QTI/Aiken/GIFT kèm ảnh, GIF và video
- Giám sát làm bài trực tiếp qua WebSocket: duyệt vào phòng, tạm dừng, bù giờ, chấm điểm và khóa bài
- Trung tâm giám sát hệ thống theo dõi độ trễ PostgreSQL, Redis, RAM/CPU và nhật ký Audit Log

## Cài đặt
```bash
git clone https://github.com/thong8888/Vexam.git
cd Vexam
bash setup.sh
```

## Vận hành
```bash
bash deploy.sh
docker compose ps
```

---

> **Bản quyền © 2026 Nguyễn Huy Thông.** Mọi quyền được bảo lưu.

---

## 1. Kiến trúc hệ thống

| Thành phần | Công nghệ | Vai trò |
|------------|-----------|---------|
| **Backend API** | FastAPI (Python 3.12), SQLAlchemy Async, Alembic | Xử lý nghiệp vụ, phân quyền JWT, chấm điểm, WebSocket |
| **Database** | PostgreSQL 16 | Lưu trữ kỳ thi, ca thi, thí sinh, phiên thi, bài làm |
| **Cache & Rate Limit** | Redis 7 | Pub/Sub WebSocket, chống DoS / Brute-force |
| **Frontend Quản trị** | React 18, TypeScript, Vite, TailwindCSS | Giao diện cho Admin, Hội đồng thi, Giám thị |
| **Frontend Thí sinh** | React 18, TypeScript, Vite, TailwindCSS | Giao diện làm bài thi, đếm ngược, tự động lưu bài |
| **Reverse Proxy** | Caddy 2 | Định tuyến các portal, Security Headers, nén Gzip |

---

## 2. Các cổng truy cập (Portals) & Tài khoản mặc định

| Vai trò | Đường dẫn | Tài khoản mặc định | Chức năng chính |
|---------|-----------|-------------------|-----------------|
| **Quản trị viên (Admin)** | `http://localhost/admin/` | `admin` / `admin123` | Toàn quyền: Kỳ thi, Thí sinh, Phòng thi, Nạp đề, Tổ chức thi, Giám sát, Cấp tài khoản, Giấy phép |
| **Hội đồng thi** | `http://localhost/hoidong/` | `hoidong1` / `hoidong123` | Quản lý Kỳ thi, Phòng thi, Nạp đề, Tổ chức thi, Giám sát |
| **Giám thị phòng** | `http://localhost/giamthi/` | `giamthi1` .. `giamthi10` (PIN) | Dashboard, Giám sát làm bài, Tạm dừng / Bù giờ / Cấm thi |
| **Thí sinh** | `http://localhost/` | Đăng nhập bằng **CCCD** + **Chọn Ca thi** | Vào phòng chờ, làm bài trắc nghiệm/tự luận, nộp bài |

---

## 3. Tính năng nổi bật

- **Quản lý Thí sinh (Import Excel thông minh)**:
  - Hỗ trợ import danh sách thí sinh từ `.xlsx` (hỗ trợ chuẩn Unicode tiếng Việt, tự động tạo phòng thi, chế độ UPSERT cập nhật khi trùng CCCD).
- **Nạp đề thi đa dạng (`/admin/questions`)**:
  - **Trắc nghiệm & Tự luận (Lý thuyết)**: Hỗ trợ câu hỏi trắc nghiệm nhiều đáp án và câu hỏi tự luận có barem chấm điểm.
  - **Hình ảnh trong câu hỏi**: Upload ảnh trực tiếp (`.png`, `.jpg`, `.jpeg`, `.gif`, `.webp`, tối đa 5MB).
  - **Import từ Excel**: Hỗ trợ file `.xlsx` theo mẫu [`de_thi_mau.xlsx`](de_thi_mau.xlsx).
  - **Import từ văn bản**: Dán trực tiếp từ Word/Notepad theo định dạng `Câu 1: ... A. ... Đáp án: B`.
  - **Import chuẩn quốc tế**: Hỗ trợ **IMS QTI (`.xml` / `.zip`)**, **Aiken (`.txt`)**, và **GIFT (`.txt`)**.
- **Tổ chức thi & Điều khiển ca thi (`/admin/organize`, `/admin/monitor`)**:
  - Phân phiên thi theo từng phòng hoặc tất cả phòng.
  - Duyệt thí sinh vào phòng (`Cho vào phòng`) → thí sinh vào màn hình chờ cho tới khi giám thị bấm **Bắt đầu ca thi**.
  - Tự động kích hoạt Kỳ thi khi bắt đầu ca thi.
  - **Tạm dừng / Tiếp tục ca thi**, **Bù giờ (+phút)** trực tiếp khi có sự cố, và **Khoá bài / Cấm thi** thí sinh vi phạm.
- **Bảo mật & Chống tấn công DoS**:
  - Mã hoá mật khẩu bằng `bcrypt` (12 rounds), xác thực JWT (`HS256`).
  - **Rate Limiting bằng Redis**: Giới hạn 15 req/phút/IP cho API đăng nhập (chống brute-force) và 120 req/phút/IP cho API chung (chống DoS).
  - **HTTP Security Headers** trên Caddy (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`) và giới hạn kích thước request `25MB`.

---

## 4. Hướng dẫn cài đặt & Chạy hệ thống

### Yêu cầu
- Máy có kết nối Internet ở lần cài đầu (để tải Docker và các image).
- Docker & Docker Compose. Nếu máy chưa có, làm theo mục bên dưới trước khi chạy script.

### Máy chưa cài Docker

vExam chạy bên trong Docker. Máy chưa cài Docker thì chưa chạy được hệ thống. Làm đúng theo hệ điều hành của máy, đợi Docker sẵn sàng, rồi mới chạy `setup.bat` hoặc `setup.sh`.

#### Windows

1. Dùng Windows 10 hoặc Windows 11 bản 64-bit. Trong BIOS/UEFI, bật **Virtualization** (Intel VT-x hoặc AMD-V) nếu mục này đang tắt.
2. Tải **Docker Desktop** tại [https://www.docker.com/products/docker-desktop/](https://www.docker.com/products/docker-desktop/).
3. Chạy file cài đặt. Khi được hỏi, chọn dùng **WSL 2**. Khởi động lại máy nếu Windows yêu cầu.
4. Mở **Docker Desktop** và đợi đến khi trạng thái là **Engine running** (biểu tượng cá voi không còn xoay).
5. Mở thư mục vExam, chuột phải `setup.bat` → **Run as administrator**.
6. Lần đầu thường mất 5–15 phút để tải và dựng hệ thống. Khi cửa sổ báo cài đặt hoàn tất, mở trình duyệt:
   - Thí sinh: `http://localhost/`
   - Quản trị: `http://localhost/admin/`
   - Hội đồng thi: `http://localhost/hoidong/`
   - Giám thị: `http://localhost/giamthi/`

Nếu `setup.bat` báo *Docker chưa được cài đặt hoặc chưa khởi động*: mở Docker Desktop, đợi Engine running, rồi chạy lại `setup.bat`. Không cần cài PostgreSQL, Redis hay Python riêng.

#### Linux

Trên Ubuntu/Debian và CentOS/RHEL, `setup.sh` tự cài Docker và Docker Compose nếu máy chưa có. Cần quyền `sudo` và Internet:

```bash
chmod +x setup.sh && sudo ./setup.sh
```

Sau khi script thêm user vào nhóm `docker`, hãy đăng xuất rồi đăng nhập lại trước khi chạy lệnh `docker` không cần `sudo`.

Nếu hệ điều hành không được script nhận ra, cài Docker theo [https://docs.docker.com/engine/install/](https://docs.docker.com/engine/install/) rồi chạy lại `./setup.sh`.

#### macOS

1. Tải **Docker Desktop for Mac** tại [https://www.docker.com/products/docker-desktop/](https://www.docker.com/products/docker-desktop/) (bản Apple Silicon hoặc Intel đúng với máy).
2. Kéo Docker vào thư mục Applications, mở ứng dụng và đợi **Engine running**.
3. Trong thư mục vExam, chạy `chmod +x setup.sh && ./setup.sh`.

### Cài đặt tự động (Khuyến nghị)

Khi Docker đã sẵn sàng, script tạo `.env`, build, migrate và khởi chạy toàn bộ hệ thống. Trên Linux, script còn tự cài Docker nếu chưa có. Trên Windows, Docker Desktop phải được cài và đang chạy trước.

- **Linux / macOS:**
  ```bash
  git clone https://github.com/thong8888/Vexam.git && cd Vexam
  chmod +x setup.sh && ./setup.sh
  ```
- **Windows Server:**
  ```powershell
  git clone https://github.com/thong8888/Vexam.git
  cd Vexam
  .\setup.bat
  ```

### Các bước triển khai thủ công
1. Tạo file `.env` từ mẫu:
   ```powershell
   copy .env.example .env
   ```
   *(Khuyến nghị đổi `JWT_SECRET` và mật khẩu database trong `.env` trước khi chạy thực tế.)*

2. Khởi chạy toàn bộ hệ thống:
   ```powershell
   docker compose up -d --build
   ```

3. Kiểm tra trạng thái các container:
   ```powershell
   docker ps
   ```
   Tất cả service (`backend`, `frontend-admin`, `frontend-exam`, `postgres`, `redis`, `caddy`) ở trạng thái `Up (healthy)` là sẵn sàng sử dụng.

---

## 5. Vận hành, Sao lưu & Xử lý sự cố

### Sao lưu và khôi phục
- **Sao lưu thủ công:** `./scripts/backup.sh` (tự dừng nếu ổ đĩa còn dưới 2 GB, lưu ra `backups/` hoặc `BACKUP_DIR=/mnt/usb ./scripts/backup.sh`).
- **Khôi phục:** `./scripts/restore.sh backups/db_YYYYMMDD_HHMMSS.sql.gz` (từ chối chạy nếu đang có thí sinh làm bài, trừ khi thêm `--force`).
- **Cập nhật an toàn:** `./scripts/update.sh` (tự sao lưu trước khi `git pull`, build và chạy migration; từ chối nếu đang thi).

### Lệnh quản trị CLI
```bash
# Đặt lại mật khẩu tài khoản quản trị/giám thị
docker exec -it vexam-backend-1 python3 -m app.reset_password <username> <new_password>

# Tra cứu thông tin & bài thi của thí sinh theo CCCD
docker exec -it vexam-backend-1 python3 -m app.check_candidate <CCCD>
```

### Xử lý sự cố nhanh
| Triệu chứng | Nguyên nhân thường gặp | Cách xử lý |
|---|---|---|
| Không truy cập được cổng 80/443 | Dịch vụ web khác (IIS/Nginx/Apache) chiếm cổng | Tắt dịch vụ chiếm cổng rồi chạy `docker compose up -d` |
| Container `unhealthy` | DB chưa kịp khởi động hoặc thiếu biến `.env` | Xem log: `docker compose logs -f backend` |
| Hết hạn dùng thử 30 ngày (HTTP 402) | Chưa kích hoạt License Key | Đăng nhập `/admin/` → mục **Giấy phép** → nhập key `VEXAM-...` |

### Checklist trước kỳ thi
- [ ] Đổi mật khẩu mặc định tài khoản `admin` (dùng giao diện hoặc `python3 -m app.reset_password`).
- [ ] Kiểm tra đồng bộ giờ máy chủ (NTP) và cấu hình IP tĩnh trong LAN.
- [ ] Kiểm tra `GET /api/health` trả về `{"status": "ok", "db": true, "redis": true}`.
- [ ] Chạy thử `./scripts/backup.sh` và kiểm tra dung lượng đĩa trống (> 2 GB).
- [ ] Thi thử 1 ca mẫu trên máy thật trước giờ G.

### Yêu cầu phần cứng tham khảo
| Quy mô phòng thi | CPU | RAM | Ổ đĩa trống |
|---|---|---|---|
| Dưới 100 máy | 2 vCPU | 4 GB | 20 GB SSD |
| 100 – 300 máy | 4 vCPU | 8 GB | 40 GB SSD |
| 300 – 500 máy | 8 vCPU | 16 GB | 80 GB NVMe |

---

## 6. Bản quyền

## Kiến trúc hệ thống

```mermaid
flowchart LR
  C["Máy Thí sinh / Giám thị / Hội đồng"] -->|HTTP :80| P["Caddy Reverse Proxy"]
  P -->|/admin, /hoidong, /giamthi| FA["frontend-admin (Nginx)"]
  P -->|/| FE["frontend-exam (Nginx)"]
  P -->|/api, /ws| BE["FastAPI Backend"]
  BE --> PG[("PostgreSQL 16")]
  BE --> RD[("Redis 7")]
```

## vExam Kiosk (`exam-kiosk/`)

- Ứng dụng Electron chạy toàn màn hình (`kiosk: true`), chặn `Alt+Tab`, `Alt+F4`, `Ctrl+W`, `Ctrl+R`, `F5`, `F11`, `F12`.
- Cấu hình qua file `kiosk-config.json` đặt cạnh file `.exe` (không cần sửa code):
  ```json
  { "examUrl": "http://192.168.1.50", "exitShortcut": "Ctrl+Shift+Q" }
  ```

## Hiện trạng và hạn chế

- **HTTPS nội bộ**: Hiện chạy HTTP `:80` trong mạng LAN; chưa bật TLS nội bộ (`tls internal`).
- **Kiểm thử tải**: Có sẵn kịch bản `scripts/load_test.js` (`k6`), các thông số phần cứng là ước tính và chưa đo trên 500 máy vật lý.
- **Kiosk**: Chặn phím tắt ở cấp ứng dụng, chưa chặn `Ctrl+Alt+Del` ở cấp hệ điều hành Windows (cần kết hợp Group Policy nếu thi nghiêm ngặt).

Phần mềm thuộc bản quyền của **Nguyễn Huy Thông** (xem chi tiết tại file [`LICENSE`](LICENSE)). Nghiêm cấm sao chép, phân phối hoặc sử dụng thương mại khi chưa có sự đồng ý bằng văn bản của tác giả.


## Cập nhật gần nhất (12/2026)
- **Tối ưu chuyển trang & Hiệu năng**: Tích hợp `@tanstack/react-query` (`staleTime: 15s`, `keepPreviousData`, tự hủy `GET` khi rời trang, `clear()` khi đăng xuất, dừng polling khi ẩn tab), miễn trừ rate limit cho `GET` điều hướng và gộp endpoint `GET /api/admin/system/dashboard`.
- **Trung tâm Giám sát Hệ thống (`/admin/system`)**: Theo dõi thời gian hoạt động Backend API, độ trễ PostgreSQL, Redis Cache, CPU/RAM server và nhật ký lỗi HTTP 5xx theo thời gian thực.
- **Giao diện & Trải nghiệm (UI/UX)**: Hỗ trợ chế độ Sáng/Tối toàn trang (`ThemeSwitch`), thanh menu thu gọn/ghim (`SidebarPinToggle`), thẻ hồ sơ (`ProfileCard`), nút Import Excel, ô tìm kiếm kính lúp, checkbox nét vẽ, loader Hamster và lật thẻ 3D cho mini-game phòng chờ.
- **Nghiệp vụ thi**: Cho phép chọn/điều chuyển phòng thi trực tiếp kèm lý do (tự động đồng bộ phiên thi và thông báo bên Tổ chức thi), tự động đánh số ghế và sửa lỗi đồng hồ đếm ngược chạy sớm khi thí sinh đang ở phòng chờ.


## Bảo mật, 2FA (TOTP), Đồng bộ giờ & HTTPS nội bộ
- **Bắt buộc 2FA (`MFA_REQUIRED_ROLES`)**: Mặc định `super_admin` bắt buộc bật 2FA (TOTP). Khoá mã hoá secret lưu tại biến môi trường `MFA_ENC_KEY` (tự sinh bởi `setup.sh` / `setup.bat`).
- **Khôi phục khi mất thiết bị 2FA**:
  ```bash
  docker exec -it vexam-backend-1 python3 -m app.reset_2fa <username>
  ```
- **Đặt lại mật khẩu qua CLI**:
  ```bash
  docker exec -it vexam-backend-1 python3 -m app.reset_password <username> <new_password>
  ```
- **Đồng bộ thời gian (quan trọng cho TOTP)**: Máy ảo VMware cần bật đồng bộ giờ (`chrony` hoặc `systemd-timesyncd` + VMware Tools time sync) và kiểm tra bằng `timedatectl`.
- **HTTPS nội bộ (LAN)**: Mặc định Caddy chạy HTTP cổng 80. Khi triển khai thực tế, nên bật `tls internal` trong `caddy/Caddyfile` và cài root CA của Caddy lên máy quản trị để mã hoá mật khẩu và mã OTP trên đường truyền.


## Tính năng nổi bật của hệ thống vExam
- **4 cổng phân quyền tách biệt (`/admin`, `/hoidong`, `/giamthi`, `/`)**: Giao diện và màu sắc nhận diện riêng theo vai trò (`super_admin`, `admin`, `proctor`, `room_proctor`, thí sinh).
- **Bảo mật cấp cao (2FA TOTP & Chính sách mật khẩu)**:
  - Bắt buộc xác thực 2 bước (TOTP) cho `super_admin` (cấu hình qua `MFA_REQUIRED_ROLES`), tạo mã QR offline ngay trên trình duyệt, kèm 10 mã khôi phục dùng 1 lần.
  - Chính sách mật khẩu mạnh (12–64 ký tự), tự động khóa tài khoản 15 phút khi nhập sai quá 5 lần, ghi đầy đủ `audit_logs`, và CLI khôi phục `reset_password` / `reset_2fa`.
- **Quản lý kỳ thi & Ca thi linh hoạt**:
  - Hỗ trợ hẹn giờ mở ca thi tự động (`scheduled_start_at`) hoặc điều khiển thủ công (Bắt đầu, Tạm dừng, Tiếp tục, Bù giờ, Kết thúc).
  - Lưu lịch sử kỳ thi và xuất báo cáo kết quả ra file Excel.
- **Nạp đề thi đa định dạng & Đa phương tiện**:
  - Hỗ trợ Trắc nghiệm, Tự luận, Import từ Excel (`.xlsx`), QTI / Aiken / GIFT, văn bản, và đính kèm hình ảnh, GIF, video (`.mp4`, `.webm`, `.mov`).
- **Tổ chức thi & Giám sát thời gian thực (WebSocket)**:
  - Điều chuyển phòng thi trực tiếp kèm lý do và thông báo đồng bộ sang Tổ chức thi.
  - Theo dõi trạng thái làm bài, đếm số lần rời tab, duyệt vào phòng, chấm điểm tự luận, xem bài làm chi tiết (kèm ảnh/video), trừ điểm, khóa bài / cấm thi.
- **Trung tâm Giám sát Hệ thống (`/admin/system`)**:
  - Theo dõi uptime Backend API, độ trễ PostgreSQL, Redis Cache, CPU/RAM máy chủ và nhật ký lỗi HTTP 5xx theo thời gian thực.
- **Hiệu năng & Trải nghiệm hiện đại**:
  - Tối ưu điều hướng với TanStack Query (`staleTime: 15s`, tự hủy request cũ khi chuyển trang), hỗ trợ chế độ Sáng/Tối toàn trang, thanh menu thu gọn/ghim, và mini-game lật thẻ 3D thư giãn cho thí sinh ở phòng chờ.
