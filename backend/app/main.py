from contextlib import asynccontextmanager

import socketio
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .api import api_router
from .core.config import get_settings
from .core.errors import register_error_handlers
from .db.database import close_pool, init_pool
from .services.realtime import set_server
from .services.sockets import create_socket_server


def create_app(database_url: str | None = None, manage_pool: bool = True) -> FastAPI:
    """
    :param database_url: trỏ sang DB khác DATABASE_URL (vd DB test).
    :param manage_pool:  False khi pool do nơi khác quản lý (test), app sẽ không mở/đóng pool.
    """
    settings = get_settings()

    @asynccontextmanager
    async def lifespan(_: FastAPI):
        if manage_pool:
            init_pool(database_url)
        try:
            yield
        finally:
            if manage_pool:
                close_pool()

    app = FastAPI(
        title='Clinic Appointment API',
        version='3.0.0',
        description='Đặt lịch khám, quản lý bác sĩ và thanh toán đặt cọc VNPay.',
        lifespan=lifespan,
    )
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=['*'],
        allow_headers=['*'],
    )
    register_error_handlers(app)
    app.include_router(api_router, prefix='/api')
    return app


def create_asgi_app(database_url: str | None = None, manage_pool: bool = True) -> socketio.ASGIApp:
    """Gộp Socket.IO vào trước FastAPI: /socket.io/* do Socket.IO xử lý, còn lại đi vào FastAPI
    (kể cả sự kiện khởi động/tắt -> pool database vẫn được mở/đóng như cũ)."""
    sio = create_socket_server(get_settings().cors_origins)
    set_server(sio)
    return socketio.ASGIApp(sio, other_asgi_app=create_app(database_url, manage_pool),
                            socketio_path='socket.io')


app = create_asgi_app()
