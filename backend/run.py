"""Chạy server dev: python run.py  (tương đương: uvicorn app.main:app --port 5005)"""
import uvicorn

from app.config import get_settings

if __name__ == '__main__':
    settings = get_settings()
    print("==================================================")
    print(" Clinic Appointment System - FastAPI Server")
    print(f" Server running at: http://localhost:{settings.PORT}")
    print(f" API docs:          http://localhost:{settings.PORT}/docs")
    print(f" Health check:      http://localhost:{settings.PORT}/api/health")
    print("==================================================")
    # 1 worker: Socket.IO (Giai đoạn 5) giữ room trong bộ nhớ của tiến trình
    uvicorn.run('app.main:app', host=settings.HOST, port=settings.PORT, reload=settings.DEBUG)
