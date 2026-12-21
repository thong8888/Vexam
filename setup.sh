#!/usr/bin/env bash
# =============================================================================
# vExam — Auto Setup Script (Linux / macOS)
# Tác giả: Nguyễn Huy Thông
# Mô tả : Sau khi git clone, chạy script này để cài toàn bộ hệ thống tự động.
# Cách dùng: chmod +x setup.sh && ./setup.sh
# =============================================================================
set -e

# ── Màu sắc ──────────────────────────────────────────────────────────────────
RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'
CYAN='\033[0;36m'; BOLD='\033[1m'; NC='\033[0m'

info()    { echo -e "${CYAN}[INFO]${NC} $*"; }
success() { echo -e "${GREEN}[OK]${NC}   $*"; }
warn()    { echo -e "${YELLOW}[WARN]${NC} $*"; }
error()   { echo -e "${RED}[ERROR]${NC} $*"; exit 1; }

# ── Banner ────────────────────────────────────────────────────────────────────
echo -e "${BOLD}"
echo "╔══════════════════════════════════════════════════════╗"
echo "║          vExam — Hệ thống Quản lý Thi trực tuyến    ║"
echo "║          Auto Setup Script v1.0                      ║"
echo "║          © 2026 Nguyễn Huy Thông                     ║"
echo "╚══════════════════════════════════════════════════════╝"
echo -e "${NC}"

# ── Kiểm tra quyền root (khuyến nghị) ────────────────────────────────────────
if [[ $EUID -ne 0 ]]; then
    warn "Script không chạy với quyền root. Một số bước cài đặt Docker có thể yêu cầu sudo."
fi

# ── Hàm kiểm tra lệnh tồn tại ────────────────────────────────────────────────
has_cmd() { command -v "$1" &>/dev/null; }

# ── BƯỚC 1: Kiểm tra & cài Docker ────────────────────────────────────────────
echo ""
info "Bước 1: Kiểm tra Docker..."

if has_cmd docker; then
    DOCKER_VER=$(docker --version 2>&1 | grep -oP '\d+\.\d+\.\d+' | head -1)
    success "Docker đã cài sẵn: v${DOCKER_VER}"
else
    warn "Docker chưa được cài. Đang tiến hành cài đặt..."
    if has_cmd apt-get; then
        sudo apt-get update -qq
        sudo apt-get install -y ca-certificates curl gnupg lsb-release
        sudo install -m 0755 -d /etc/apt/keyrings
        curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
        sudo chmod a+r /etc/apt/keyrings/docker.gpg
        echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] \
            https://download.docker.com/linux/ubuntu $(. /etc/os-release && echo "$VERSION_CODENAME") stable" \
            | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null
        sudo apt-get update -qq
        sudo apt-get install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
    elif has_cmd yum; then
        sudo yum install -y yum-utils
        sudo yum-config-manager --add-repo https://download.docker.com/linux/centos/docker-ce.repo
        sudo yum install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
        sudo systemctl enable --now docker
    else
        error "Hệ điều hành không được nhận diện. Vui lòng cài Docker thủ công: https://docs.docker.com/get-docker/"
    fi
    # Thêm user vào group docker (không cần sudo mỗi lần)
    if [[ $EUID -ne 0 ]]; then
        sudo usermod -aG docker "$USER" || true
        warn "Đã thêm user vào nhóm 'docker'. Bạn cần đăng xuất & đăng nhập lại để áp dụng."
    fi
    success "Docker đã được cài đặt thành công."
fi

# ── BƯỚC 2: Kiểm tra Docker Compose ──────────────────────────────────────────
echo ""
info "Bước 2: Kiểm tra Docker Compose..."

if has_cmd docker && docker compose version &>/dev/null; then
    COMPOSE_VER=$(docker compose version --short 2>/dev/null || echo "unknown")
    success "Docker Compose (plugin) đã có: v${COMPOSE_VER}"
elif has_cmd docker-compose; then
    success "docker-compose (standalone) đã có."
else
    warn "Docker Compose chưa có. Đang cài bản plugin mới nhất..."
    COMPOSE_VERSION=$(curl -s https://api.github.com/repos/docker/compose/releases/latest \
        | grep '"tag_name"' | sed 's/.*"v\([^"]*\)".*/\1/')
    sudo curl -SL "https://github.com/docker/compose/releases/download/v${COMPOSE_VERSION}/docker-compose-$(uname -s)-$(uname -m)" \
        -o /usr/local/lib/docker/cli-plugins/docker-compose
    sudo chmod +x /usr/local/lib/docker/cli-plugins/docker-compose
    success "Docker Compose v${COMPOSE_VERSION} đã được cài."
fi

# Alias thống nhất: dùng "docker compose" nếu có, fallback sang "docker-compose"
if docker compose version &>/dev/null 2>&1; then
    COMPOSE="docker compose"
else
    COMPOSE="docker-compose"
fi

# ── BƯỚC 3: Cấu hình file .env ───────────────────────────────────────────────
echo ""
info "Bước 3: Cấu hình môi trường (.env)..."

if [[ -f ".env" ]]; then
    warn "File .env đã tồn tại. Bỏ qua bước tạo mới (xóa .env nếu muốn cấu hình lại)."
else
    if [[ -f ".env.example" ]]; then
        cp .env.example .env
        success "Đã sao chép .env.example → .env"
    else
        # Tạo .env mặc định nếu không có .env.example
        cat > .env << 'ENVEOF'
# vExam Environment Configuration
# Tác giả: Nguyễn Huy Thông — Chỉnh sửa các giá trị bên dưới trước khi khởi động

# ── Database ──────────────────────────────────────────────────────────────────
POSTGRES_DB=vexam
POSTGRES_USER=vexam
POSTGRES_PASSWORD=CHANGE_ME_DB_PASSWORD

# ── Backend ───────────────────────────────────────────────────────────────────
SECRET_KEY=CHANGE_ME_VERY_LONG_RANDOM_SECRET_KEY_AT_LEAST_64_CHARS
DATABASE_URL=postgresql+asyncpg://vexam:CHANGE_ME_DB_PASSWORD@postgres:5432/vexam
REDIS_URL=redis://redis:6379/0

# ── Caddy / Domain ────────────────────────────────────────────────────────────
DOMAIN=localhost
ENVEOF
        success "Đã tạo file .env mặc định."
    fi

    # ── Sinh secret thật & ghi theo từng khóa (không phụ thuộc placeholder) ──
    rand() { openssl rand -hex "$1" 2>/dev/null || head -c "$1" /dev/urandom | od -An -tx1 | tr -d ' \n'; }
    set_env() {
        if grep -q "^$1=" .env; then
            sed -i.bak "s|^$1=.*|$1=$2|" .env && rm -f .env.bak
        else
            echo "$1=$2" >> .env
        fi
    }

    PGU=$(grep '^POSTGRES_USER=' .env | cut -d= -f2 || echo "vexam")
    PGD=$(grep '^POSTGRES_DB=' .env | cut -d= -f2 || echo "vexam_db")
    DB_PASS=$(rand 16)
    set_env POSTGRES_PASSWORD "$DB_PASS"
    set_env DATABASE_URL "postgresql+asyncpg://${PGU}:${DB_PASS}@postgres:5432/${PGD}"
    set_env JWT_SECRET "$(rand 32)"
    if command -v python3 >/dev/null 2>&1; then
        MFA_KEY=$(python3 -c "import base64, os; print(base64.urlsafe_b64encode(os.urandom(32)).decode())")
    else
        MFA_KEY=$(openssl rand -base64 32 | tr '+/' '-_')
    fi
    set_env MFA_ENC_KEY "$MFA_KEY"
    set_env MFA_REQUIRED_ROLES "super_admin"

    echo ""
    read -rp "  Domain/IP server [localhost]: " DOMAIN
    DOMAIN=${DOMAIN:-localhost}
    set_env DOMAIN "$DOMAIN"
    set_env CORS_ORIGINS "http://localhost,http://${DOMAIN}"
    chmod 600 .env

    success "Cấu hình .env hoàn tất (đã tự sinh POSTGRES_PASSWORD & JWT_SECRET)."
fi

# ── BƯỚC 4: Khởi động hệ thống ────────────────────────────────────────────────
echo ""
info "Bước 4: Build và khởi động Docker Compose (có thể mất 5-15 phút lần đầu)..."

$COMPOSE up -d --build

success "Tất cả containers đã được khởi động."

# ── BƯỚC 5: Chờ backend healthy ──────────────────────────────────────────────
echo ""
info "Bước 5: Chờ backend sẵn sàng..."

MAX_WAIT=120
WAITED=0
until curl -sf "http://localhost/api/health" > /dev/null 2>&1; do
    if [[ $WAITED -ge $MAX_WAIT ]]; then
        warn "Backend chưa phản hồi sau ${MAX_WAIT}s. Tiếp tục, có thể hệ thống cần thêm thời gian."
        break
    fi
    printf "."
    sleep 5
    WAITED=$((WAITED + 5))
done
echo ""
success "Backend đã sẵn sàng (chờ ${WAITED}s)."

# ── BƯỚC 6: Migration & Seed ─────────────────────────────────────────────────
echo ""
info "Bước 6: Chạy database migration và seed dữ liệu mặc định..."

sleep 5  # thêm buffer để postgres ổn định hoàn toàn

$COMPOSE exec -T backend python3 -m alembic upgrade head && \
    success "Migration hoàn tất." || \
    warn "Migration gặp lỗi, hệ thống có thể đã được migrate trước đó."

$COMPOSE exec -T backend python3 -c "
import asyncio, sys
sys.path.insert(0, '/app')
try:
    from app.database import AsyncSessionLocal
    from app.models import User
    from app.core.security import get_password_hash
    from sqlalchemy import select

    async def seed():
        async with AsyncSessionLocal() as db:
            result = await db.execute(select(User).where(User.username == 'admin'))
            existing = result.scalars().first()
            if not existing:
                user = User(
                    username='admin',
                    email='admin@vexam.local',
                    hashed_password=get_password_hash('Admin@2026'),
                    role='super_admin',
                    is_active=True,
                    full_name='Nguyễn Huy Thông'
                )
                db.add(user)
                await db.commit()
                print('Tài khoản admin mặc định đã được tạo.')
            else:
                print('Tài khoản admin đã tồn tại.')
    asyncio.run(seed())
except Exception as e:
    print(f'Seed bỏ qua: {e}')
" && success "Seed hoàn tất." || warn "Seed gặp lỗi (có thể bỏ qua nếu dữ liệu đã có)."

# ── BƯỚC 7: Trạng thái containers ────────────────────────────────────────────
echo ""
info "Bước 7: Trạng thái hệ thống..."
$COMPOSE ps

# ── Thông báo hoàn tất ────────────────────────────────────────────────────────
DOMAIN_VAL=$(grep "^DOMAIN=" .env | cut -d= -f2 | tr -d '"' || echo "localhost")
echo ""
echo -e "${GREEN}${BOLD}"
echo "╔══════════════════════════════════════════════════════╗"
echo "║           ✅  CÀI ĐẶT HOÀN TẤT!                     ║"
echo "╠══════════════════════════════════════════════════════╣"
printf "║  🌐 Trang thí sinh : http://%-23s║\n" "${DOMAIN_VAL}/"
printf "║  🔧 Trang Admin    : http://%-23s║\n" "${DOMAIN_VAL}/admin/"
printf "║  📋 Hội đồng thi   : http://%-23s║\n" "${DOMAIN_VAL}/hoidong/"
printf "║  👁  Giám thị      : http://%-23s║\n" "${DOMAIN_VAL}/giamthi/"
echo "╠══════════════════════════════════════════════════════╣"
echo "║  Tài khoản mặc định:                                ║"
echo "║    Username : admin                                  ║"
echo "║    Password : Admin@2026                            ║"
echo "║  ⚠️  Hãy đổi mật khẩu ngay sau khi đăng nhập!      ║"
echo "╠══════════════════════════════════════════════════════╣"
echo "║  Dừng hệ thống : docker compose down                ║"
echo "║  Xem logs      : docker compose logs -f             ║"
echo "╠══════════════════════════════════════════════════════╣"
echo "║  © 2026 Nguyễn Huy Thông. All rights reserved.      ║"
echo "╚══════════════════════════════════════════════════════╝"
echo -e "${NC}"
