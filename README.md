# Clinic Appointment System - Group 9

Hệ thống đặt lịch khám bệnh đa chuyên khoa trực tuyến cho **Bệnh nhân**, **Bác sĩ** và **Quản trị viên**.

## Công nghệ

| Phần | Công nghệ |
|---|---|
| Backend | Python 3.13, **FastAPI** + Uvicorn, Pydantic v2, pydantic-settings |
| Realtime | python-socketio (ASGI), chạy cùng cổng với API |
| Database | PostgreSQL 16 (psycopg2, SQL thuần, connection pool) |
| Cache / khoá | Redis (khoá khi đặt lịch; Redis lỗi thì DB vẫn chặn trùng giờ) |
| Xác thực | JWT HS256, phân quyền `PATIENT` / `DOCTOR` / `ADMIN` |
| Thanh toán | VNPay sandbox (đặt cọc 20.000đ, IPN cập nhật DB) |
| Frontend | React 18 + Vite + TypeScript, socket.io-client (nhánh `feat/frontend-new`) |

## Cấu trúc

```
backend/
  app/
    main.py        dựng app: FastAPI (/api) + Socket.IO (/socket.io)
    api/           route REST: auth, doctors, appointments, admin, payment
    core/          config (.env), security (JWT, mật khẩu), errors
    db/            pool kết nối, câu SQL
    schemas/       kiểm tra body gửi lên (Pydantic)
    services/      Redis lock, Socket.IO, realtime, VNPay
  scripts/seed.py  tạo bảng + dữ liệu mẫu
  tests/           pytest
  run.py           chạy server
database/          schema_pg.sql, seed_pg.sql
docker-compose.yml Postgres + Redis cho máy local
```

## Chạy backend ở máy local

Yêu cầu: Python 3.13, Docker (để chạy Postgres và Redis).

```bash
# 1. Biến môi trường: copy file mẫu ra thư mục gốc dự án rồi điền giá trị
cp backend/.env.example .env

# 2. Postgres + Redis
docker compose up -d

# 3. Cài thư viện
cd backend
python3.13 -m venv .venv
.venv/bin/pip install -r requirements.txt

# 4. Tạo bảng + dữ liệu mẫu (chạy lại được nhiều lần: dữ liệu đã có thì giữ nguyên)
.venv/bin/python scripts/seed.py

# 5. Chạy server (http://localhost:5005)
.venv/bin/python run.py
# hoặc: .venv/bin/uvicorn app.main:app --port 5005
```

- Tài liệu API (Swagger): http://localhost:5005/docs. Bấm **Authorize** rồi dán token lấy từ `POST /api/login`.
- Kiểm tra server: http://localhost:5005/api/health
- Frontend chạy bằng `npm run dev` (cổng 5173), Vite tự chuyển `/api` và `/socket.io` sang cổng 5005.

## Biến môi trường

Xem đầy đủ trong [`backend/.env.example`](backend/.env.example). Backend đọc `.env` ở thư mục gốc và ở `backend/`. Biến môi trường thật thì luôn được ưu tiên.

| Biến | Bắt buộc | Ghi chú |
|---|---|---|
| `DATABASE_URL` | ✔ | `postgresql://...` (`postgres://...` cũng được, sẽ tự đổi) |
| `JWT_SECRET_KEY` | ✔ | Chuỗi ngẫu nhiên dài |
| `REDIS_URL` | | Mặc định `redis://localhost:6379/0` |
| `CORS_ORIGINS` | | Các origin frontend, cách nhau bằng dấu phẩy |
| `FRONTEND_URL` | | Nơi VNPay return chuyển về, mặc định là origin CORS đầu tiên |
| `VNPAY_TMN_CODE`, `VNPAY_HASH_SECRET`, `VNPAY_RETURN_URL` | | Thiếu thì API tạo thanh toán trả 503 |
| `PORT`, `HOST`, `DEBUG` | | Mặc định `5005`, `0.0.0.0`, `false` |

## Tài khoản dùng thử (dữ liệu mẫu)

| Vai trò | Email | Mật khẩu |
|---|---|---|
| Quản trị viên | `admin@clinic.com` | `Admin@123` |
| Bác sĩ | `doctor.an@clinic.com` | `Doctor@123` |
| Bệnh nhân | `patient.hung@gmail.com` | `Patient@123` |

Các bác sĩ khác (`doctor.mai@`, `doctor.cuong@`...) dùng chung mật khẩu `Doctor@123`. Bệnh nhân `patient.lan@gmail.com` dùng `Patient@123`.

## Test

```bash
cd backend

# Không cần DB: chỉ chạy test cấu hình, schema, auth... (test cần DB sẽ bị skip)
.venv/bin/python -m pytest -q tests

# Đầy đủ: cần một database RIÊNG cho test, vì test sẽ XOÁ SẠCH dữ liệu trong đó
docker exec app_postgres createdb -U postgres clinic_test_db   # chỉ cần làm một lần
TEST_DATABASE_URL=postgresql://postgres:<mật khẩu>@localhost:5432/clinic_test_db \
  .venv/bin/python -m pytest -q tests
```

Không trỏ `TEST_DATABASE_URL` vào database thật (Neon). CI trên GitHub Actions (`.github/workflows/ci.yml`) chạy đầy đủ test với Postgres + Redis, và sẽ báo lỗi nếu có test bị skip.

## Lưu ý khi deploy backend

- Lệnh chạy: `uvicorn app.main:app --host 0.0.0.0 --port $PORT` (thư mục `backend`).
- **Chỉ chạy 1 worker**: room Socket.IO nằm trong bộ nhớ của tiến trình, chạy nhiều worker thì thông báo realtime sẽ bị thất lạc.
- Nền tảng phải hỗ trợ WebSocket (Socket.IO tự chuyển sang long-polling nếu không có).
- Đặt `CORS_ORIGINS` / `FRONTEND_URL` thành domain frontend thật, và `VNPAY_RETURN_URL` thành `https://<backend>/api/payment/vnpay/return`.
- Frontend (Vercel) đặt `VITE_API_URL=https://<backend>/api` và `VITE_SOCKET_URL=https://<backend>`.
