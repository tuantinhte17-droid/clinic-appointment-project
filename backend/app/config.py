from functools import lru_cache
from pathlib import Path

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent   # .../backend
PROJECT_DIR = BACKEND_DIR.parent                        # .../clinic-appointment-project

# File sau ghi đè file trước: .env ở gốc dự án, rồi backend/.env (nếu có)
ENV_FILES = (PROJECT_DIR / '.env', BACKEND_DIR / '.env')

DEFAULT_CORS_ORIGINS = 'http://localhost:5173,http://127.0.0.1:5173'


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=ENV_FILES,
        env_file_encoding='utf-8',
        extra='ignore',          # .env dùng chung với frontend (VITE_*), docker (POSTGRES_*)...
        case_sensitive=True,
    )

    # --- Bắt buộc ---
    DATABASE_URL: str
    JWT_SECRET_KEY: str

    # --- Tuỳ chọn ---
    SECRET_KEY: str | None = None
    REDIS_URL: str = 'redis://localhost:6379/0'
    # Chuỗi phân tách bằng dấu phẩy (giữ nguyên định dạng .env cũ); dùng .cors_origins để lấy list
    CORS_ORIGINS: str = DEFAULT_CORS_ORIGINS
    FRONTEND_URL: str | None = None
    JWT_EXPIRE_HOURS: int = 24

    # --- Chạy server ---
    HOST: str = '0.0.0.0'
    PORT: int = 5005
    DEBUG: bool = False

    @field_validator('DATABASE_URL', 'JWT_SECRET_KEY')
    @classmethod
    def _not_blank(cls, v: str, info) -> str:
        if not v or not v.strip():
            raise ValueError(f'{info.field_name} is required')
        return v.strip()

    @field_validator('DATABASE_URL')
    @classmethod
    def _normalize_db_url(cls, v: str) -> str:
        # postgres:// (Heroku/Render/Neon cũ) -> postgresql:// cho psycopg2
        return 'postgresql://' + v[len('postgres://'):] if v.startswith('postgres://') else v

    @property
    def cors_origins(self) -> list[str]:
        origins = [o.strip().rstrip('/') for o in self.CORS_ORIGINS.split(',') if o.strip()]
        return origins or DEFAULT_CORS_ORIGINS.split(',')

    @property
    def frontend_url(self) -> str:
        """Nơi VNPay return redirect về; mặc định lấy origin CORS đầu tiên."""
        return (self.FRONTEND_URL or self.cors_origins[0]).rstrip('/')


@lru_cache
def get_settings() -> Settings:
    """Đọc cấu hình 1 lần. Test muốn đổi env thì gọi get_settings.cache_clear()."""
    return Settings()
