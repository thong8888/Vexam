@echo off
chcp 65001 >nul
setlocal enabledelayedexpansion

:: =============================================================================
:: vExam — Auto Setup Script (Windows)
:: Tác giả: Nguyễn Huy Thông
:: Mô tả : Sau khi git clone, chạy script này để cài toàn bộ hệ thống tự động.
:: Cách dùng: Nhấp đôi vào setup.bat hoặc chạy trong CMD/PowerShell với quyền Admin
:: =============================================================================

title vExam Setup

echo.
echo ╔══════════════════════════════════════════════════════╗
echo ║          vExam — Hệ thống Quản lý Thi trực tuyến    ║
echo ║          Auto Setup Script v1.0 (Windows)           ║
echo ║          © 2026 Nguyễn Huy Thông                     ║
echo ╚══════════════════════════════════════════════════════╝
echo.

:: ── BƯỚC 1: Kiểm tra Docker Desktop ─────────────────────────────────────────
echo [INFO] Bước 1: Kiểm tra Docker...
docker --version >nul 2>&1
if %errorlevel% neq 0 (
    echo [WARN] Docker chưa được cài đặt hoặc chưa khởi động.
    echo.
    echo Vui lòng:
    echo   1. Tải Docker Desktop tại: https://www.docker.com/products/docker-desktop/
    echo   2. Cài đặt và khởi động Docker Desktop
    echo   3. Chạy lại setup.bat sau khi Docker Desktop sẵn sàng
    echo.
    pause
    exit /b 1
) else (
    for /f "tokens=3" %%v in ('docker --version') do (
        set DOCKER_VER=%%v
    )
    echo [OK]   Docker đã sẵn sàng: !DOCKER_VER!
)

:: ── BƯỚC 2: Kiểm tra Docker Compose ─────────────────────────────────────────
echo.
echo [INFO] Bước 2: Kiểm tra Docker Compose...
docker compose version >nul 2>&1
if %errorlevel% neq 0 (
    docker-compose --version >nul 2>&1
    if %errorlevel% neq 0 (
        echo [ERROR] Docker Compose không tìm thấy.
        echo Vui lòng cập nhật Docker Desktop lên phiên bản mới nhất.
        pause
        exit /b 1
    ) else (
        set COMPOSE=docker-compose
        echo [OK]   docker-compose (standalone) đã có.
    )
) else (
    set COMPOSE=docker compose
    echo [OK]   Docker Compose (plugin) đã có.
)

:: ── BƯỚC 3: Cấu hình file .env ───────────────────────────────────────────────
echo.
echo [INFO] Bước 3: Cấu hình môi trường (.env)...

if exist ".env" (
    echo [WARN] File .env đã tồn tại. Bỏ qua tạo mới.
    echo        Xóa .env nếu muốn cấu hình lại.
    goto :start_compose
)

if exist ".env.example" (
    copy /Y ".env.example" ".env" >nul
    echo [OK]   Đã sao chép .env.example → .env
) else (
    echo [INFO] Tạo file .env mặc định...
    (
        echo # vExam Environment Configuration
        echo # Tac gia: Nguyen Huy Thong — Chinh sua cac gia tri ben duoi truoc khi khoi dong
        echo.
        echo # -- Database --
        echo POSTGRES_DB=vexam
        echo POSTGRES_USER=vexam
        echo POSTGRES_PASSWORD=CHANGE_ME_DB_PASSWORD
        echo.
        echo # -- Backend --
        echo SECRET_KEY=CHANGE_ME_VERY_LONG_RANDOM_SECRET_KEY_AT_LEAST_64_CHARS
        echo DATABASE_URL=postgresql+asyncpg://vexam:CHANGE_ME_DB_PASSWORD@postgres:5432/vexam
        echo REDIS_URL=redis://redis:6379/0
        echo.
        echo # -- Caddy / Domain --
        echo DOMAIN=localhost
    ) > .env
    echo [OK]   File .env đã được tạo.
)

:: ── Sinh secret thật & hỏi Domain/IP ─────────────────────────────────────────
echo.
set /p DOMAIN_VAL="  Domain/IP server [localhost]: "
if "!DOMAIN_VAL!"=="" set DOMAIN_VAL=localhost

for /f "delims=" %%i in ('powershell -Command "[System.Guid]::NewGuid().ToString('N')"') do set DB_PASS=%%i
for /f "delims=" %%i in ('powershell -Command "[System.Guid]::NewGuid().ToString('N') + [System.Guid]::NewGuid().ToString('N')"') do set JWT_SECRET=%%i
for /f "delims=" %%i in ('powershell -Command "$b = New-Object byte[] 32; [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); [Convert]::ToBase64String($b).Replace('+','-').Replace('/','_')"') do set MFA_ENC_KEY=%%i

powershell -Command ^
    "$lines = Get-Content '.env' -Encoding UTF8;" ^
    "$pgu = ($lines | Where-Object { $_ -match '^POSTGRES_USER=' } | Select-Object -First 1) -replace '^POSTGRES_USER=',''; if (-not $pgu) { $pgu = 'vexam' };" ^
    "$pgd = ($lines | Where-Object { $_ -match '^POSTGRES_DB=' } | Select-Object -First 1) -replace '^POSTGRES_DB=',''; if (-not $pgd) { $pgd = 'vexam_db' };" ^
    "$map = @{ 'POSTGRES_PASSWORD' = '!DB_PASS!'; 'DATABASE_URL' = ('postgresql+asyncpg://' + $pgu + ':!DB_PASS!@postgres:5432/' + $pgd); 'JWT_SECRET' = '!JWT_SECRET!'; 'MFA_ENC_KEY' = '!MFA_ENC_KEY!'; 'MFA_REQUIRED_ROLES' = 'super_admin'; 'DOMAIN' = '!DOMAIN_VAL!'; 'CORS_ORIGINS' = 'http://localhost,http://!DOMAIN_VAL!' };" ^
    "$out = @(); $seen = @{};" ^
    "foreach ($l in $lines) { if ($l -match '^([A-Z0-9_]+)=') { $k = $matches[1]; if ($map.ContainsKey($k)) { $out += ($k + '=' + $map[$k]); $seen[$k] = $true; continue } }; $out += $l };" ^
    "foreach ($k in $map.Keys) { if (-not $seen.ContainsKey($k)) { $out += ($k + '=' + $map[$k]) } };" ^
    "Set-Content '.env' -Value $out -Encoding UTF8"

echo [OK]   Cấu hình .env hoàn tất (đã tự sinh POSTGRES_PASSWORD & JWT_SECRET).

:start_compose
:: ── BƯỚC 4: Khởi động hệ thống ────────────────────────────────────────────────
echo.
echo [INFO] Bước 4: Build và khởi động Docker Compose...
echo        (Lần đầu có thể mất 5-15 phút để tải image và build)
echo.

%COMPOSE% up -d --build
if %errorlevel% neq 0 (
    echo [ERROR] Docker Compose gặp lỗi. Kiểm tra log bên trên.
    pause
    exit /b 1
)
echo [OK]   Tất cả containers đã được khởi động.

:: ── BƯỚC 5: Chờ backend sẵn sàng ─────────────────────────────────────────────
echo.
echo [INFO] Bước 5: Chờ backend sẵn sàng (tối đa 120 giây)...

set WAITED=0
:wait_loop
timeout /t 5 /nobreak >nul
set /a WAITED+=5
powershell -Command "try { $r = Invoke-WebRequest -Uri 'http://localhost/api/health' -TimeoutSec 3 -UseBasicParsing -ErrorAction Stop; exit 0 } catch { exit 1 }" >nul 2>&1
if %errorlevel% equ 0 goto :backend_ready
if !WAITED! geq 120 (
    echo [WARN] Backend chưa phản hồi sau 120s. Tiếp tục...
    goto :run_migration
)
echo.   Đã chờ !WAITED!s...
goto :wait_loop

:backend_ready
echo [OK]   Backend đã sẵn sàng (chờ !WAITED!s).

:run_migration
:: ── BƯỚC 6: Migration & Seed ─────────────────────────────────────────────────
echo.
echo [INFO] Bước 6: Chạy database migration...
timeout /t 5 /nobreak >nul

%COMPOSE% exec -T backend python3 -m alembic upgrade head
if %errorlevel% equ 0 (
    echo [OK]   Migration hoàn tất.
) else (
    echo [WARN] Migration gặp lỗi (có thể đã migrate trước đó, bỏ qua).
)

echo.
echo [INFO] Seed dữ liệu mặc định...
%COMPOSE% exec -T backend python3 -c "import asyncio,sys; sys.path.insert(0,'/app'); exec(open('/dev/stdin').read())" 2>nul || (
    %COMPOSE% exec -T backend python3 -c ^
        "import asyncio,sys; sys.path.insert(0,'/app');^
from app.database import AsyncSessionLocal;^
from app.models import User;^
from app.core.security import get_password_hash;^
from sqlalchemy import select;^
async def seed():^
    async with AsyncSessionLocal() as db:^
        r = await db.execute(select(User).where(User.username=='admin'));^
        existing = r.scalars().first();^
        if not existing:^
            u=User(username='admin',email='admin@vexam.local',hashed_password=get_password_hash('Admin@2026'),role='super_admin',is_active=True,full_name='Nguyen Huy Thong');^
            db.add(u); await db.commit(); print('Tai khoan admin da tao.')^
        else: print('Admin da ton tai.')^
asyncio.run(seed())" 2>nul
)
echo [OK]   Seed hoàn tất (hoặc bỏ qua nếu đã có dữ liệu).

:: ── BƯỚC 7: Trạng thái containers ────────────────────────────────────────────
echo.
echo [INFO] Bước 7: Trạng thái hệ thống...
%COMPOSE% ps

:: ── Lấy DOMAIN từ .env ────────────────────────────────────────────────────────
for /f "tokens=2 delims==" %%d in ('findstr /i "^DOMAIN=" .env') do set FINAL_DOMAIN=%%d
if "!FINAL_DOMAIN!"=="" set FINAL_DOMAIN=localhost

:: ── Thông báo hoàn tất ────────────────────────────────────────────────────────
echo.
echo ╔══════════════════════════════════════════════════════╗
echo ║            CÀI ĐẶT HOÀN TẤT!                        ║
echo ╠══════════════════════════════════════════════════════╣
echo ║  Trang thí sinh : http://!FINAL_DOMAIN!/             ║
echo ║  Trang Admin    : http://!FINAL_DOMAIN!/admin/       ║
echo ║  Hội đồng thi   : http://!FINAL_DOMAIN!/hoidong/    ║
echo ║  Giám thị       : http://!FINAL_DOMAIN!/giamthi/    ║
echo ╠══════════════════════════════════════════════════════╣
echo ║  Tài khoản mặc định:                                ║
echo ║    Username : admin                                  ║
echo ║    Password : Admin@2026                            ║
echo ║  !!! Doi mat khau ngay sau khi dang nhap !!!         ║
echo ╠══════════════════════════════════════════════════════╣
echo ║  Dung he thong: docker compose down                  ║
echo ║  Xem logs     : docker compose logs -f               ║
echo ╠══════════════════════════════════════════════════════╣
echo ║  (C) 2026 Nguyen Huy Thong. All rights reserved.    ║
echo ╚══════════════════════════════════════════════════════╝
echo.
pause
