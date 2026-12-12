"""
Clinic Appointment System – backend (FastAPI).

  api/       route REST (/api/...) + dependency dùng chung
  core/      cấu hình, bảo mật (mật khẩu, JWT), định dạng lỗi
  db/        kết nối PostgreSQL và truy vấn (models)
  schemas/   kiểm tra dữ liệu gửi lên (Pydantic)
  services/  VNPay, Redis lock, Socket.IO, gửi event realtime
  main.py    dựng app (FastAPI + Socket.IO)
"""
