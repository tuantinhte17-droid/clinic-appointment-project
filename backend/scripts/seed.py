"""Tạo / nâng cấp schema rồi nạp dữ liệu mẫu (chạy trong thư mục backend):  python scripts/seed.py"""
import sys
from pathlib import Path
from urllib.parse import urlsplit

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))   # để import được package app

from app.core.config import get_settings  # noqa: E402
from app.db.database import init_db, seed_db  # noqa: E402


def _safe_db_label(url: str) -> str:
    """host:port/dbname – không in user / mật khẩu ra màn hình."""
    parts = urlsplit(url)
    port = f":{parts.port}" if parts.port else ''
    return f"{parts.hostname}{port}{parts.path}"


if __name__ == '__main__':
    print(f"Connecting to PostgreSQL: {_safe_db_label(get_settings().DATABASE_URL)}")

    print("Initializing Schema (PostgreSQL)...")
    init_db()
    print("✓ Schema initialized.")

    print("Seeding Initial Data (PostgreSQL)...")
    seed_db()
    print("✓ Data seeded successfully.")
