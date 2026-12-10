from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import get_settings
from .database import close_pool, init_pool
from .errors import register_error_handlers
from .routes import router as api_router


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

app = create_app()
