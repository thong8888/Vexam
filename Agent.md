# Agent.md — Kế hoạch nâng cấp vExam

> Tài liệu giao việc cho AI agent (Antigravity, Claude Code, v.v.) làm việc trên repo **vExam**.
> Nguồn: so sánh README của vExam với README của hệ thống tham chiếu **UMP Exam Room** (hệ thống thi offline, 500 máy thi đồng thời, có khoá máy, sao lưu tự động, cập nhật qua web).
>
> **Lưu ý quan trọng:** nội dung dưới đây dựa trên **README**, chưa dựa trên code. Với mỗi mục, agent **phải kiểm tra code hiện tại trước**: nếu đã có thì chỉ bổ sung tài liệu/test, nếu chưa có thì mới triển khai. Đánh dấu kết quả kiểm tra vào cột "Hiện trạng".

---

## 0. Quy tắc làm việc cho agent

1. **Đọc trước, sửa sau.** Quét `docker-compose.yml`, `.env.example`, `setup.sh`, `setup.bat`, thư mục `backend/`, `frontend-*`, `Caddyfile` trước khi đề xuất.
2. **Không phá dữ liệu.** Mọi migration phải có `upgrade` và `downgrade`, chạy thử trên DB có dữ liệu mẫu. Không bao giờ chạy `docker compose down -v` trên máy có dữ liệu thi.
3. **Không đổi hành vi đang chạy khi có ca thi.** Script nào có thể dừng hệ thống (cập nhật, khôi phục, restart) phải kiểm tra "đang có thí sinh làm bài" và từ chối, trừ khi có `--force`.
4. **Mỗi thay đổi = một commit nhỏ**, kèm test hoặc cách kiểm chứng. Không gộp refactor với tính năng.
5. **Không đưa secret vào git.** Mật khẩu, khoá JWT, khoá mã hoá chỉ nằm trong `.env` (đã nằm trong `.gitignore`).
6. Sau mỗi giai đoạn, **cập nhật README** tương ứng và ghi lại những gì đã làm vào mục "Nhật ký thay đổi" cuối file này.

---

## 1. Bảng so sánh

| Hạng mục | UMP Exam Room | vExam (theo README) | Đánh giá |
|---|---|---|---|
| Triển khai | `install.sh` idempotent, tự sinh mật khẩu ngẫu nhiên, tự chỉnh tham số theo RAM/CPU | `setup.sh` / `setup.bat`, tạo `.env` từ mẫu, **chỉ khuyến nghị** đổi secret | Thiếu sinh secret tự động |
| Mật khẩu mặc định | Có (`admin123`...) nhưng có cảnh báo bắt đổi | Có (`admin123`, `hoidong123`), cảnh báo yếu | Cần ép đổi lần đăng nhập đầu |
| Yêu cầu phần cứng / dung lượng | Có bảng tối thiểu và khuyến nghị cho 400–500 máy | **Không có** | Thiếu |
| Khoá máy thí sinh (kiosk) | Có phần mềm riêng, chặn trình duyệt thường | **Không đề cập** | Khác biệt lớn, xem mục 3.1 |
| Sao lưu | Tự động 10 phút/lần, giữ 48 bản, giới hạn 10 GB, dừng khi đĩa < 2 GB, ra USB | **Không có** | Thiếu nghiêm trọng |
| Khôi phục | `restore.sh`, hướng dẫn khôi phục sang máy khác | **Không có** | Thiếu nghiêm trọng |
| Cập nhật | Qua web + `update.sh`, tự từ chối khi đang thi | Không có quy trình | Thiếu |
| Mã hoá đề | Đề `.qenc` mã hoá khi lưu, có hạn dùng, **xoá khỏi máy chủ khi đóng buổi** | Không đề cập | Cần xem xét |
| Tải đề trước khi thi | Chỉ cho "Bắt đầu" khi mọi máy báo đã tải đủ, đếm ngược 30 giây đồng bộ | Phòng chờ rồi giám thị bấm Bắt đầu | Cần kiểm tra đồng bộ khi 500 máy |
| Thí sinh đến muộn | Giám thị "Duyệt vào thi" | Chưa nêu | Cần kiểm tra |
| Tự nộp bài khi hết giờ | Có, tự chấm | Chưa nêu | Cần kiểm tra |
| Báo cáo / xuất kết quả | Excel 2 sheet (Kết quả + Đáp án), ZIP mã hoá mật khẩu | Chưa nêu | Thiếu |
| Ảnh thí sinh | Upload ZIP theo CCCD | Chưa nêu | Tuỳ chọn |
| Công cụ quản trị CLI | `reset_password`, `check_candidate`, `set_license` | Không có | Thiếu |
| Health check / nhật ký | `/api/health`, hướng dẫn xem log | Healthcheck container, chưa có hướng dẫn log | Thiếu tài liệu |
| Xử lý sự cố | Bảng triệu chứng → nguyên nhân → cách xử lý | **Không có** | Thiếu |
| Checklist bảo mật trước kỳ thi | Có | Chỉ một câu khuyến nghị | Thiếu |
| Giấy phép | Dùng thử 90 ngày + key | File `LICENSE` bản quyền | Khác mô hình, không cần sao chép |
| Câu hỏi tự luận có barem | Không đề cập | **Có** | vExam mạnh hơn |
| Import đề đa định dạng | Chỉ `.qenc` | Excel, văn bản, **QTI, Aiken, GIFT**, ảnh trong câu hỏi | vExam mạnh hơn |
| Rate limiting, security headers | Không nêu | Có (Redis, Caddy) | vExam mạnh hơn |
| Tài liệu kiến trúc | Ít | Bảng công nghệ rõ | vExam tốt hơn |
| Hỗ trợ Windows Server | Không | Có (`setup.bat`) | vExam linh hoạt hơn |

**Điểm mạnh nên giữ và quảng bá:** tự luận có barem, import QTI/Aiken/GIFT, rate limit, tài liệu kiến trúc, chạy được cả Windows.

---

## 2. Ưu tiên

- **P0 — Bắt buộc trước khi dùng cho kỳ thi thật:** mục 3.2 (sao lưu/khôi phục), 3.3 (secret và mật khẩu), 3.4 (không mất bài khi sự cố), 3.5 (kiểm tra tải), và phần P0 của 3.12 (máy trạng thái ca thi, nhật ký kiểm toán, một phiên một thí sinh, giờ máy chủ).
- **P1 — Nên có:** 3.6 (cập nhật an toàn), 3.7 (báo cáo), 3.8 (vận hành), 3.9 (tài liệu), phần P1 của 3.12, 3.13–3.15 (giao diện thân thiện), 3.16 (CI/CD, e2e, PWA, realtime).
- **P2 — Tuỳ nhu cầu:** 3.1 (khoá máy), 3.10 (mã hoá đề), 3.11 (tính năng thêm), phần P2 của 3.16 (monitoring, dark mode, đa ngôn ngữ).

---

## 3. Danh sách việc

### 3.1 Chống gian lận phía thí sinh (P2, nhưng cần quyết định sớm)

**Vấn đề:** README không nói thí sinh được chặn thoát tab, mở ứng dụng khác, copy/paste hay không. Hệ thống tham chiếu giải quyết bằng phần mềm khoá máy cài riêng.

**Việc cần làm:**
- [ ] Ghi rõ vào README: vExam **không** khoá máy, thí sinh thi bằng trình duyệt, và mức bảo vệ tới đâu.
- [ ] Hướng dẫn cấu hình trình duyệt chế độ kiosk (Chrome `--kiosk`, Edge kiosk mode) kèm chính sách chặn trên Windows (Group Policy) như một phương án tối thiểu.
- [ ] Bổ sung phát hiện hành vi phía web: ghi nhận sự kiện rời tab (`visibilitychange`), thoát toàn màn hình, mất focus; gửi lên server, hiển thị cho giám thị, lưu vào nhật ký. **Chỉ cảnh báo, không tự khoá bài**, trừ khi hội đồng bật.
- [ ] Tuỳ chọn: chặn chuột phải, copy/paste trong màn làm bài (nhớ rằng đây là rào cản mềm, không thay thế khoá máy thật).
- [ ] Nếu sau này cần khoá cứng: ghi đề xuất làm client Electron/kiosk riêng, **không làm trong đợt này** nếu chưa có yêu cầu.

**Nghiệm thu:** README có mục "Mức độ chống gian lận"; giám thị thấy được số lần thí sinh rời tab.

### 3.2 Sao lưu và khôi phục (P0)

**Vấn đề:** README không đề cập. Mất DB giữa kỳ thi là sự cố không cứu được.

**Việc cần làm:**
- [ ] `scripts/backup.sh`: dump PostgreSQL (`pg_dump | gzip`), kèm `.env` và thư mục upload (ảnh câu hỏi). Đặt tên theo thời điểm. Kiểm tra dump không rỗng.
- [ ] Tự động hoá bằng **systemd timer** (Linux) hoặc Task Scheduler (Windows, nếu hỗ trợ). Mặc định **mỗi 10 phút** khi có ca thi, thưa hơn khi không có ca.
- [ ] Chính sách giữ bản: giữ N bản gần nhất **và** thêm 1 bản mỗi ngày trong 14 ngày (tránh trường hợp hỏng âm thầm quá cửa sổ giữ).
- [ ] Giới hạn dung lượng tổng, **tự ngừng sao lưu khi ổ đĩa còn dưới 2 GB** và ghi cảnh báo.
- [ ] `scripts/restore.sh <file>`: dừng backend, tạo lại DB, nạp dump, bật lại. **Từ chối chạy khi có ca thi đang diễn ra** (kiểm tra qua API hoặc truy vấn DB), trừ khi `--force`.
- [ ] Hỗ trợ sao lưu ra ổ ngoài (biến `BACKUP_DIR`), ghi hướng dẫn.
- [ ] **Lưu ý bảo mật:** sao lưu chứa `.env` (JWT secret, mật khẩu DB). Mã hoá bản sao lưu (ví dụ `age` hoặc `gpg` với passphrase riêng) hoặc tách `.env` ra khỏi bản sao lưu thường xuyên.
- [ ] **Kiểm thử khôi phục thật**: sao lưu, xoá DB, khôi phục, so sánh số bản ghi. Viết thành script test, chạy trong CI nếu có.
- [ ] Trong README: mục "Sao lưu và khôi phục" gồm cách kiểm tra đang chạy, sao lưu tay, khôi phục cùng máy, khôi phục sang máy khác.

**Nghiệm thu:** rút nguồn máy giữa ca thi giả lập, khôi phục từ bản gần nhất, mất tối đa vài phút dữ liệu.

### 3.3 Secret, mật khẩu, tài khoản (P0)

**Vấn đề:** `.env` chỉ "khuyến nghị đổi" `JWT_SECRET` và mật khẩu DB; tài khoản mặc định công khai trong README.

**Việc cần làm:**
- [ ] `setup.sh` / `setup.bat` **tự sinh** `JWT_SECRET`, mật khẩu Postgres, Redis (nếu có) bằng nguồn ngẫu nhiên an toàn (`openssl rand -hex 32`). Chạy lại không được ghi đè `.env` đã có.
- [ ] Từ chối khởi động (hoặc cảnh báo đỏ ở giao diện) nếu `JWT_SECRET` vẫn là giá trị mẫu.
- [ ] **Bắt đổi mật khẩu ở lần đăng nhập đầu** cho `admin` và `hoidong1` (cờ `must_change_password`).
- [ ] Mật khẩu PIN giám thị: sinh ngẫu nhiên 6 số, hội đồng bấm "Đặt lại" để lấy, không để PIN mặc định cố định.
- [ ] Chính sách mật khẩu tối thiểu (độ dài, không trùng mặc định).
- [ ] Giới hạn thời hạn JWT hợp lý, có cơ chế đăng xuất/thu hồi khi đổi mật khẩu.
- [ ] CLI quản trị: `python -m app.reset_password <user> <pass>`, `python -m app.check_candidate <CCCD>` (tra cứu toàn bộ bài thi của một thí sinh).
- [ ] Xoá thông tin mật khẩu mặc định khỏi README công khai, hoặc để chỉ trong tài liệu cài đặt kèm cảnh báo.

**Nghiệm thu:** cài mới trên máy sạch, không có secret mặc định nào còn hiệu lực sau lần đăng nhập đầu.

### 3.4 Chống mất bài khi sự cố (P0)

**Vấn đề:** README nói "tự động lưu bài" nhưng không nói rõ cơ chế khi rớt mạng, F5, tắt trình duyệt, mất điện máy thí sinh.

**Việc cần làm (kiểm tra code, thiếu thì làm):**
- [ ] **Đồng hồ do server quyết định.** Thời gian còn lại tính từ server, client chỉ hiển thị. Chống chỉnh giờ máy.
- [ ] Lưu đáp án lên server ngay khi chọn (hoặc theo lô vài giây), có hàng đợi cục bộ và **thử lại** khi mất mạng; hiển thị trạng thái "đã lưu / chưa lưu".
- [ ] Mở lại trang/F5 phải **vào lại đúng phiên và đúng câu**, đáp án cũ còn nguyên, thời gian không reset.
- [ ] WebSocket tự kết nối lại có backoff; giám thị thấy trạng thái Online/Offline từng thí sinh.
- [ ] Hết giờ: server **tự nộp và chấm** các phiên chưa nộp (không phụ thuộc client).
- [ ] Nộp bài idempotent: bấm nộp 2 lần hoặc rớt mạng giữa chừng không tạo bản ghi trùng.
- [ ] Thí sinh đăng nhập từ máy thứ hai khi máy đầu còn phiên: chặn hoặc giám thị phải duyệt; ghi nhật ký.
- [ ] Giám thị: tạm dừng từng thí sinh, cho tiếp tục, bù giờ, **duyệt thí sinh vào muộn**.
- [ ] Viết test tích hợp cho các kịch bản trên.

**Nghiệm thu:** rút cáp mạng 2 phút khi đang làm bài rồi cắm lại: không mất đáp án, thời gian đúng.

### 3.5 Kiểm tra tải và tối ưu cho số lượng lớn máy (P0)

**Vấn đề:** README không nêu sức chứa. Hệ thống tham chiếu công bố 500 máy thi đồng thời và có cơ chế tải đề trước, chỉ bắt đầu khi mọi máy sẵn sàng.

**Việc cần làm:**
- [ ] Viết kịch bản tải (k6 hoặc Locust): N thí sinh đăng nhập, vào phòng chờ, bắt đầu cùng lúc, lưu đáp án liên tục, nộp bài. Thử N = 100, 300, 500.
- [ ] Đo: độ trễ p95 của lưu đáp án, số kết nối WebSocket giữ được, RAM/CPU backend và Postgres, số kết nối DB.
- [ ] Chỉnh theo kết quả: số worker uvicorn/gunicorn, `pool_size` SQLAlchemy, `max_connections` Postgres, `shared_buffers`, giới hạn file descriptor, `worker_connections` Caddy.
- [ ] **Cơ chế bắt đầu đồng bộ:** thí sinh tải **toàn bộ đề về trước** (giai đoạn phòng chờ), giám thị chỉ bấm Bắt đầu khi đa số máy báo "đã tải đủ", rồi đếm ngược đồng bộ theo giờ server. Tránh 500 máy cùng gọi API lấy đề đúng giây đầu.
- [ ] **Rà lại rate limit trong môi trường LAN:** 120 request/phút/IP và 15 lần đăng nhập/phút/IP có thể chặn nhầm nếu nhiều máy thi chung một IP (NAT, proxy phòng máy, hoặc Caddy không đọc đúng `X-Forwarded-For`). Cấu hình lấy IP thật, nới hạn cho đường lưu đáp án và WebSocket, và cho phép danh sách IP/dải mạng tin cậy.
- [ ] Ghi bảng sức chứa đã đo vào README (RAM/CPU khuyến nghị theo số máy).

**Nghiệm thu:** báo cáo tải kèm trong `docs/load-test.md`, có số liệu thật.

### 3.6 Cập nhật an toàn (P1)

**Việc cần làm:**
- [ ] `update.sh`: `git pull`, build lại, chạy migration, khởi động lại. **Từ chối khi đang có thí sinh làm bài** (`--force` mới bỏ qua).
- [ ] Sao lưu DB tự động **trước** khi migration.
- [ ] Có cách quay lại bản trước (tag/phiên bản image, `downgrade` migration).
- [ ] Ghi phiên bản hệ thống hiển thị ở trang quản trị.
- [ ] README: mục "Cập nhật hệ thống", nhấn mạnh **không cập nhật/khởi động lại khi đang thi**.

### 3.7 Báo cáo và xuất kết quả (P1)

**Việc cần làm:**
- [ ] Xuất Excel gồm sheet **Kết quả** (điểm, số câu đúng, thời gian nộp) và sheet **Đáp án** (từng câu thí sinh chọn, kèm đáp án đúng).
- [ ] Với tự luận: sheet riêng cho điểm từng ý theo barem, người chấm, thời điểm chấm.
- [ ] Tuỳ chọn nén ZIP có mật khẩu khi tải về (kết quả thi là dữ liệu nhạy cảm).
- [ ] Nhật ký sự kiện ca thi: tạm dừng, bù giờ, cấm thi, thí sinh vào muộn, rời tab. Xuất được cho khiếu nại.
- [ ] Đóng ca thi: chấm nốt bài còn lại, khoá chỉnh sửa. Đóng kỳ thi để lưu trữ.

### 3.8 Vận hành và giám sát (P1)

**Việc cần làm:**
- [ ] Endpoint `GET /api/health` kiểm tra DB và Redis, dùng cho healthcheck và `curl`.
- [ ] Healthcheck cho **mọi** service trong `docker-compose.yml`, `restart: unless-stopped`.
- [ ] Redis: bật persistence (AOF) nếu dùng cho trạng thái ca thi; nếu chỉ cache/pub-sub thì ghi rõ mất Redis thì mất gì.
- [ ] Log có cấu trúc, xoay vòng (giới hạn dung lượng log Docker: `max-size`, `max-file`) để không đầy đĩa.
- [ ] Nhật ký kiểm toán (audit log): ai đăng nhập, ai đổi mật khẩu, ai sửa điểm, ai bù giờ, từ IP nào.
- [ ] Trang "Tình trạng hệ thống" cho quản trị: số kết nối, tải CPU/RAM, dung lượng đĩa, thời điểm sao lưu gần nhất.
- [ ] Khuyến nghị và hướng dẫn **IP tĩnh** cho máy chủ; nếu có thể, mDNS hoặc trang thông báo địa chỉ.
- [ ] **HTTPS trong LAN:** hiện README dùng `http://`. Nếu có trường hợp ra ngoài LAN hoặc yêu cầu bảo mật, hướng dẫn chứng chỉ nội bộ (Caddy internal CA) và cách cài vào máy thi.

### 3.9 Tài liệu (P1)

Bổ sung vào README (hoặc thư mục `docs/`), theo cấu trúc của hệ thống tham chiếu nhưng viết cho vExam:

- [ ] **Yêu cầu phần cứng** (bảng tối thiểu/khuyến nghị theo số máy thi, dựa trên số liệu mục 3.5).
- [ ] **Quy trình tổ chức một kỳ thi** từng bước: tạo kỳ thi, nhập thí sinh, phân phòng, gán giám thị, nạp đề, giám sát, đóng ca, báo cáo. Hiện README chỉ liệt kê tính năng, chưa có luồng thao tác.
- [ ] **Sao lưu/khôi phục**, **cập nhật** (mục 3.2, 3.6).
- [ ] **Xử lý sự cố** dạng bảng *Triệu chứng → Nguyên nhân → Cách xử lý*: cổng 80/443 bị chiếm, container unhealthy, quên mật khẩu, thí sinh không vào được, máy thí sinh mất kết nối giữa chừng, đĩa đầy, DB không khởi động.
- [ ] **Lệnh quản trị** thường dùng (reset mật khẩu, tra cứu thí sinh, xem log, restart).
- [ ] **Checklist trước kỳ thi:** đổi mật khẩu, kiểm tra sao lưu, thi thử trên máy thật, kiểm tra giờ máy chủ (NTP), kiểm tra dung lượng đĩa.
- [ ] **Checklist ngày thi** và **checklist sau thi**.
- [ ] Sơ đồ kiến trúc (mermaid) và sơ đồ mạng phòng thi.
- [ ] Tách README thành bản ngắn (giới thiệu, cài nhanh) và `docs/` chi tiết.
- [ ] Đưa thông tin repo/bản quyền nhất quán (xem `LICENSE`).

### 3.10 Bảo vệ đề thi (P2, tuỳ yêu cầu)

Hệ thống tham chiếu mã hoá đề khi lưu, đặt hạn sử dụng cho file đề, và xoá đề khỏi máy chủ khi đóng buổi thi. Nếu vExam dùng cho thi nghiêm túc:

- [ ] Quyết định mô hình đe doạ: ai được xem đề trước giờ thi? Quản trị DB có được đọc đề không?
- [ ] Mã hoá nội dung đề trong DB (khoá nằm trong `.env`, **không** nằm cùng bản sao lưu chưa mã hoá).
- [ ] Đề chỉ được gửi xuống client khi ca thi bắt đầu (hoặc ở phòng chờ dạng mã hoá, mở khoá bằng khoá giải phát lúc bắt đầu).
- [ ] Xáo trộn thứ tự câu hỏi và đáp án mỗi thí sinh (nếu chưa có), lưu hạt giống để chấm đúng.
- [ ] Không bao giờ gửi đáp án đúng xuống client trong lúc thi.
- [ ] Tuỳ chọn: định dạng đề đóng gói có mật khẩu mở đề do người ra đề giữ.

### 3.11 Tính năng bổ sung nên cân nhắc (P2)

- [ ] Nhập ảnh thí sinh hàng loạt (ZIP đặt tên theo CCCD), hiển thị ảnh cho giám thị đối chiếu.
- [ ] Nhận diện loại định danh (CCCD 12 số hay hộ chiếu).
- [ ] Ngân hàng câu hỏi và sinh đề ngẫu nhiên theo cấu trúc (số câu theo chủ đề/độ khó).
- [ ] Xem lại bài làm sau thi (bật/tắt theo kỳ thi) và chức năng khiếu nại.
- [ ] Hỗ trợ công thức toán (KaTeX) trong câu hỏi, nếu chưa có.
- [ ] Thông báo từ hội đồng tới toàn bộ phòng/thí sinh trong giờ thi.
- [ ] Đa ngôn ngữ giao diện (vi/en).

---

### 3.12 Chặt chẽ: toàn vẹn dữ liệu, kiểm toán, tài khoản (P0/P1)

**Mục tiêu:** mọi điểm số và mọi thao tác nhạy cảm đều giải trình được khi có khiếu nại.

- [ ] **Máy trạng thái cho ca thi** (P0): `nháp → sẵn sàng → đang thi ⇄ tạm dừng → đã đóng`. Mỗi trạng thái chỉ cho phép một tập thao tác xác định; chuyển trạng thái sai trả lỗi 409 rõ ràng. Ca đã đóng thì **khoá ghi** (không sửa bài, không sửa điểm, không nạp lại đề).
- [ ] **Nhật ký kiểm toán không sửa được** (P0): bảng `audit_log` chỉ thêm, không sửa/xoá (quyền DB của user ứng dụng không có `UPDATE/DELETE` trên bảng này). Ghi: người thực hiện, vai trò, hành động, đối tượng, giá trị trước/sau, IP, thời điểm. Bắt buộc ghi cho: đăng nhập thất bại/thành công, đổi/đặt lại mật khẩu, bù giờ, tạm dừng, cấm thi, duyệt vào muộn, sửa điểm, đóng ca, xuất báo cáo, nạp/xoá đề.
- [ ] **Chống sửa nhật ký âm thầm** (P1): mỗi bản ghi lưu `hash = SHA256(bản_ghi + hash_bản_trước)`; thêm lệnh `verify_audit` kiểm tra chuỗi.
- [ ] **Chấm lại có kiểm soát** (P1): sửa điểm bắt buộc nhập lý do, lưu điểm cũ, chỉ vai trò được phép; hiển thị lịch sử điểm của từng bài.
- [ ] **Chấm tự luận hai người độc lập** (P1, tuỳ chọn theo kỳ thi): hai người chấm riêng, hệ thống cảnh báo khi lệch quá ngưỡng, người thứ ba phúc khảo.
- [ ] **Một thí sinh một phiên** (P0): đăng nhập thứ hai khi phiên đầu còn sống thì chặn hoặc chờ giám thị duyệt; ghi nhật ký. Ràng buộc duy nhất ở DB, không chỉ ở code.
- [ ] **Ràng buộc DB**: khoá ngoại, `UNIQUE` (kỳ thi, ca thi, thí sinh), `CHECK` cho trạng thái; không dựa hoàn toàn vào code ứng dụng.
- [ ] **Không gửi đáp án đúng xuống client khi đang thi**; chấm hoàn toàn phía server (xem thêm 3.10).
- [ ] **2FA (TOTP)** cho `admin` và hội đồng thi (P1); khoá tài khoản tạm thời sau N lần sai; mã khôi phục cất riêng.
- [ ] **Phân quyền theo đối tượng**: giám thị chỉ truy cập được phòng mình ở **mọi** endpoint (kiểm thử riêng, tránh lỗi IDOR: đổi ID trong URL xem phòng khác).
- [ ] **Import có xem trước (dry-run)** (P1): tải Excel/đề lên → trả báo cáo từng dòng (hợp lệ, cảnh báo, lỗi, trùng CCCD) → người dùng xác nhận mới ghi. Ghi được vào một transaction, lỗi thì rollback toàn bộ.
- [ ] **Kiểm thử bảo mật** (P1): test phân quyền cho từng vai trò × từng endpoint; quét thư viện (`pip-audit`, `npm audit`, Trivy cho image Docker) trong CI; kiểm tra upload file (loại, kích thước, tên file, nội dung thật chứ không chỉ đuôi).
- [ ] **Giờ máy chủ đồng bộ** (P0): hướng dẫn NTP/chrony; trang quản trị cảnh báo khi giờ lệch.

**Nghiệm thu:** thử sửa điểm không lý do thì bị từ chối; thử `UPDATE audit_log` bằng user ứng dụng thì lỗi; giám thị phòng A gọi API phòng B nhận 403; import file lỗi không để lại bản ghi nào.

### 3.13 Thân thiện: giao diện thí sinh (P1)

- [ ] **Trang kiểm tra máy trước giờ thi**: kết nối mạng, độ trễ tới máy chủ, kích thước màn hình, giờ máy so với giờ server, trình duyệt có được hỗ trợ không. Báo kết quả bằng màu và lời, kèm cách khắc phục.
- [ ] **Màn hình xác nhận thông tin**: họ tên, CCCD, ca thi, phòng, ảnh (nếu có); nút "Thông tin chưa đúng" báo giám thị.
- [ ] **Phòng chờ rõ ràng**: hiển thị trạng thái (đã tải đề, chờ giám thị), đếm ngược đồng bộ theo giờ server, hướng dẫn ngắn.
- [ ] **Lưới câu hỏi**: mỗi ô một câu, màu theo trạng thái (đã làm / chưa làm / đánh dấu xem lại / câu hiện tại); bấm nhảy tới câu.
- [ ] **Chỉ báo lưu đáp án**: "Đã lưu lúc hh:mm:ss" hoặc "Đang lưu…" hoặc "Mất kết nối, sẽ tự lưu lại" (nối với hàng đợi ở 3.4).
- [ ] **Đồng hồ** luôn thấy; đổi màu và nhấp nháy nhẹ khi còn 10 phút, 5 phút, 1 phút; không che nội dung.
- [ ] **Nộp bài an toàn**: màn xác nhận liệt kê số câu chưa làm và số câu đánh dấu; yêu cầu bấm xác nhận hai bước; sau khi nộp hiện biên nhận (mã nộp, giờ nộp).
- [ ] **Phím tắt và bàn phím**: chọn đáp án A–D bằng phím, mũi tên đổi câu, hiển thị gợi ý phím tắt.
- [ ] **Tiếp cận (WCAG AA)**: độ tương phản, cỡ chữ chỉnh được (A−/A/A+), nhãn cho trình đọc màn hình, không chỉ dựa vào màu để phân biệt trạng thái.
- [ ] **Thông báo lỗi tiếng Việt dễ hiểu**, không hiện mã lỗi kỹ thuật; luôn có hướng dẫn "gọi giám thị" khi không tự xử lý được.
- [ ] **Hiển thị tốt** trên màn hình 1366×768 (máy phòng thi cũ) và có ảnh/công thức lớn không vỡ bố cục.

**Nghiệm thu:** thử nghiệm với 5 người chưa từng dùng hệ thống, không cần hướng dẫn mà làm xong một bài thi mẫu và biết trạng thái lưu của mình.

### 3.14 Thân thiện: giao diện giám thị (P1)

- [ ] **Sơ đồ phòng thi**: mỗi thí sinh một ô, tô màu theo trạng thái (chưa vào, sẵn sàng, đang làm, mất kết nối, tạm dừng, bị cấm, đã nộp); bấm vào ô xem chi tiết và thao tác.
- [ ] **Bộ lọc và tìm nhanh** theo tên/CCCD/trạng thái; đếm tổng theo từng trạng thái ở đầu trang.
- [ ] **Thao tác hàng loạt**: tạm dừng/tiếp tục/bù giờ cho nhiều thí sinh đã chọn; có xác nhận.
- [ ] **Âm báo và cảnh báo nổi bật** khi: thí sinh mất kết nối quá X giây, rời tab nhiều lần, đăng nhập trùng, bài tự nộp.
- [ ] **Bắt nhập lý do** khi cấm thi, khoá bài, bù giờ; lý do vào nhật ký (3.12).
- [ ] **Biên bản sự cố** ngay trong app: ghi nhanh sự việc theo thí sinh, in hoặc xuất cùng báo cáo.
- [ ] **Dùng được trên tablet** (cảm ứng, nút đủ lớn) vì giám thị di chuyển trong phòng.
- [ ] Khi giám thị mất kết nối tới server, giao diện **báo rõ** thay vì hiển thị dữ liệu cũ như thể còn mới.

**Nghiệm thu:** giám thị phát hiện và xử lý một thí sinh mất kết nối giả lập trong dưới 30 giây mà không rời trang.

### 3.15 Thân thiện: giao diện hội đồng thi và quản trị (P1)

- [ ] **Trình hướng dẫn tạo kỳ thi** từng bước (kỳ thi → ca thi → thí sinh → phòng → giám thị → đề), mỗi bước có kiểm tra hợp lệ và có thể quay lại.
- [ ] **Checklist trước giờ thi ngay trong app**: đã nạp đề đủ cho mọi ca, đã gán giám thị mọi phòng, sao lưu gần nhất, giờ máy chủ đúng, dung lượng đĩa đủ, đã thi thử. Mục nào chưa xong thì chặn hoặc cảnh báo nút "Bắt đầu".
- [ ] **Trang tổng quan ca thi**: số thí sinh theo trạng thái, theo phòng, tiến độ nộp bài, tiến độ tải đề.
- [ ] **In ấn**: danh sách phòng, phiếu đăng nhập có mã QR, biên bản coi thi, bảng điểm.
- [ ] **Thông báo** của hội đồng tới tất cả phòng hoặc một phòng trong giờ thi (hiện ở giám thị, tuỳ chọn ở thí sinh).
- [ ] **Hoàn tác an toàn**: xoá kỳ thi/ca thi/thí sinh là "lưu trữ" (soft delete) có thể khôi phục; xoá hẳn cần gõ lại tên để xác nhận.
- [ ] **Hướng dẫn trong app**: gợi ý ngắn ở từng trang (tooltip), link tới tài liệu.
- [ ] **Thông báo lỗi và xác nhận bằng tiếng Việt** thống nhất thuật ngữ (đặt bảng thuật ngữ: kỳ thi, ca thi, buổi thi, phòng thi…).

**Nghiệm thu:** người mới tạo xong một kỳ thi có 2 ca, 3 phòng, 30 thí sinh chỉ bằng trình hướng dẫn, trong dưới 15 phút.

### 3.16 Hiện đại hoá kỹ thuật (P1/P2)

- [ ] **Thí sinh offline-first (PWA)** (P1): tải đề về trình duyệt ở phòng chờ, lưu đáp án vào IndexedDB rồi đồng bộ lên server; service worker giữ trang chạy khi rớt mạng ngắn. Giảm tải đột biến lúc bắt đầu và tăng độ bền (nối với 3.4 và 3.5).
- [ ] **Giám sát realtime bằng WebSocket** (P1): đẩy sự kiện thay vì polling; có kiểm thử khi 500 kết nối.
- [ ] **Theo dõi hệ thống** (P2): xuất metrics Prometheus từ backend (số phiên, độ trễ, lỗi), dashboard Grafana mẫu hoặc trang tình trạng trong app; cảnh báo đĩa, RAM, sao lưu thất bại.
- [ ] **CI/CD** (P1): GitHub Actions chạy lint, type check, test backend/frontend, quét lỗ hổng, build image gắn tag phiên bản; không merge khi test đỏ.
- [ ] **Phát hành có phiên bản** (P1): `CHANGELOG.md`, tag semver, ghi phiên bản ở chân trang quản trị; script cập nhật kéo đúng tag.
- [ ] **Test e2e (Playwright)** (P0/P1): luồng thí sinh vào → làm bài → rớt mạng → nối lại → nộp; luồng giám thị tạm dừng/bù giờ; luồng hội đồng đóng ca và xuất báo cáo.
- [ ] **Giao diện** (P2): dark mode, responsive, đa ngôn ngữ vi/en (tách chuỗi ra file ngôn ngữ), hệ thống thiết kế dùng chung giữa các portal (một bộ component).
- [ ] **Tài liệu API** (P2): bật `/docs` của FastAPI cho quản trị (hoặc tắt hẳn ở production nếu không cần), mô tả schema đầy đủ.
- [ ] **Tách cấu hình theo môi trường**: dev, test, production, mặc định an toàn cho production (tắt debug, không hot-reload).

**Nghiệm thu:** CI xanh trên nhánh chính; kịch bản e2e rớt mạng chạy tự động và đạt; phiên bản hiển thị đúng sau khi cập nhật.

---

## 4. Kế hoạch thực hiện gợi ý

| Giai đoạn | Nội dung | Mục |
|---|---|---|
| 1 | Audit hiện trạng: điền cột "Hiện trạng" cho từng mục, liệt kê chỗ đã có | tất cả |
| 2 | Secret và mật khẩu, bắt đổi mật khẩu lần đầu, CLI quản trị | 3.3 |
| 3 | Sao lưu, khôi phục, test khôi phục | 3.2 |
| 4 | Độ bền phiên thi: lưu đáp án, vào lại, tự nộp | 3.4 |
| 5 | Kiểm tra tải, chỉnh tham số, rà rate limit | 3.5 |
| 6 | Cập nhật an toàn, báo cáo, vận hành | 3.6–3.8 |
| 7 | Viết lại tài liệu | 3.9 |
| 8 | Máy trạng thái ca thi, nhật ký kiểm toán, ràng buộc DB, import dry-run, phân quyền theo đối tượng | 3.12 |
| 9 | Giao diện thí sinh: kiểm tra máy, lưới câu hỏi, chỉ báo lưu, nộp bài an toàn | 3.13 |
| 10 | Giao diện giám thị và hội đồng: sơ đồ phòng, checklist, trình hướng dẫn, in ấn | 3.14, 3.15 |
| 11 | CI/CD, test e2e, PWA offline-first, realtime, theo dõi hệ thống | 3.16 |
| 12 | Các mục P2 theo yêu cầu thực tế | 3.1, 3.10, 3.11 |

---

## 5. Định nghĩa hoàn thành (Definition of Done)

Một mục chỉ được đánh dấu xong khi:

1. Code đã merge, có test hoặc kịch bản kiểm chứng chạy được.
2. Đã thử trên **cài mới** và trên **bản nâng cấp từ dữ liệu cũ**.
3. README/`docs/` đã cập nhật.
4. Không làm hỏng ca thi đang chạy (có kiểm tra thủ công hoặc tự động).
5. Ghi một dòng vào "Nhật ký thay đổi".

---

## Nhật ký thay đổi

| Ngày | Mục | Mô tả | Người/agent |
|---|---|---|---|
| 2026-12-03 | 3.2, 3.3, 3.5, 3.6, 3.7, 3.9, 3.1 | Thêm `backup.sh`/`restore.sh`/`update.sh`, CLI `reset_password`/`check_candidate`, miễn rate-limit `/ws`, API xuất Excel 2 sheet, cảnh báo rời tab `visibilitychange`, cập nhật `README.md` | Antigravity |
| 2026-12-03 | 3.8, 3.9 | Thêm log rotation `docker-compose.yml` (`10m x 5`), endpoint `GET /api/health` (DB + Redis), Checklist trước kỳ thi & bảng phần cứng trong `README.md` | Antigravity |
| 2026-12-03 | 3.5, 3.16 | Thêm kịch bản test tải 500 máy (`scripts/load_test.js`) và GitHub Actions CI (`.github/workflows/ci.yml`) | Antigravity |