import datetime
import threading
from contextlib import contextmanager
from pathlib import Path
from typing import Any, Iterator, Sequence

import psycopg2
from psycopg2.extensions import connection as Connection
from psycopg2.extras import RealDictCursor
from psycopg2.pool import ThreadedConnectionPool

from .config import PROJECT_DIR, get_settings

__all__ = [
    'Connection', 'get_pool', 'init_pool', 'close_pool', 'get_db', 'db_session',
    'query_db', 'execute_db', 'init_db', 'seed_db',
]

SCHEMA_FILE = PROJECT_DIR / 'database' / 'schema_pg.sql'
SEED_FILE = PROJECT_DIR / 'database' / 'seed_pg.sql'

POOL_MIN_CONN = 1
POOL_MAX_CONN = 20

_pool: ThreadedConnectionPool | None = None
_pool_lock = threading.RLock()


# ---------------------------------------------------------------------------
# Connection pool
# ---------------------------------------------------------------------------
def _normalize_dsn(dsn: str) -> str:
    return 'postgresql://' + dsn[len('postgres://'):] if dsn.startswith('postgres://') else dsn


def init_pool(dsn: str | None = None) -> ThreadedConnectionPool:
    """Tạo pool (đóng pool cũ nếu có). Gọi khi app khởi động, hoặc trong test để trỏ sang DB test."""
    global _pool
    with _pool_lock:
        if _pool is not None:
            _pool.closeall()
        _pool = ThreadedConnectionPool(
            minconn=POOL_MIN_CONN,
            maxconn=POOL_MAX_CONN,
            dsn=_normalize_dsn(dsn or get_settings().DATABASE_URL),
            cursor_factory=RealDictCursor,
        )
        return _pool


def get_pool() -> ThreadedConnectionPool:
    """Lấy pool hiện tại; tự tạo từ cấu hình nếu chưa có."""
    if _pool is None:
        with _pool_lock:              # RLock: init_pool lấy lại lock trong cùng thread được
            if _pool is None:         # kiểm tra lần 2: thread khác có thể vừa tạo xong
                init_pool()
    return _pool  # type: ignore[return-value]


def close_pool() -> None:
    """Đóng mọi connection (gọi khi app tắt / cuối phiên test)."""
    global _pool
    with _pool_lock:
        if _pool is not None:
            _pool.closeall()
            _pool = None


def _release(conn: Connection) -> None:
    """Trả connection về pool. Luôn rollback trước để connection không bị kẹt ở trạng thái
    'idle in transaction' hoặc 'current transaction is aborted' khi request sau mượn lại."""
    pool = _pool
    if pool is None:          # pool đã bị đóng (app shutdown) -> chỉ cần đóng connection
        conn.close()
        return
    try:
        if not conn.closed:
            conn.rollback()
    except Exception:
        pass
    # connection hỏng (server ngắt, mạng rớt) -> bỏ hẳn, pool sẽ mở connection mới
    pool.putconn(conn, close=bool(conn.closed))


@contextmanager
def db_session() -> Iterator[Connection]:
    """Mượn 1 connection ngoài request (script, test, background job)."""
    conn = get_pool().getconn()
    try:
        yield conn
    finally:
        _release(conn)


def get_db() -> Iterator[Connection]:
    """FastAPI dependency: 1 connection cho mỗi request, tự trả về pool khi xong."""
    with db_session() as conn:
        yield conn


# ---------------------------------------------------------------------------
# Truy vấn
# ---------------------------------------------------------------------------
def _to_pg(query: str) -> str:
    # Giữ cú pháp placeholder '?' của code cũ, đổi sang '%s' của psycopg2.
    # Lưu ý: KHÔNG viết dấu '?' hoặc '%' dạng literal trong câu SQL (vd LIKE '%a%');
    # hãy truyền chúng qua tham số.
    return query.replace('?', '%s')


def _jsonable(value: Any) -> Any:
    if isinstance(value, (datetime.date, datetime.datetime, datetime.time)):
        return value.isoformat()
    return value


def query_db(conn: Connection, query: str, args: Sequence[Any] = (), one: bool = False):
    """SELECT -> list[dict] (hoặc 1 dict / None khi one=True). date/datetime -> chuỗi ISO."""
    cur = conn.cursor()
    try:
        cur.execute(_to_pg(query), args)
        rows = cur.fetchall()
    except Exception:
        conn.rollback()
        raise
    finally:
        cur.close()

    results = [{k: _jsonable(v) for k, v in dict(r).items()} for r in rows]
    if one:
        return results[0] if results else None
    return results


def execute_db(conn: Connection, query: str, args: Sequence[Any] = (), commit: bool = True):
    """
    INSERT / UPDATE / DELETE -> (last_id, row_count).
    - INSERT tự thêm `RETURNING id` (nếu chưa có) để lấy id vừa tạo.
    - commit=False: để nơi gọi gom nhiều câu lệnh vào 1 transaction rồi tự conn.commit().
    - Lỗi -> rollback rồi ném lại cho nơi gọi xử lý.
    """
    pg_query = _to_pg(query)
    is_insert = pg_query.lstrip().upper().startswith('INSERT')
    if is_insert and 'RETURNING' not in pg_query.upper():
        pg_query += ' RETURNING id'

    cur = conn.cursor()
    try:
        cur.execute(pg_query, args)
        last_id = None
        if is_insert:
            row = cur.fetchone()      # None khi ON CONFLICT DO NOTHING bỏ qua
            if row and 'id' in row:
                last_id = row['id']
        row_count = cur.rowcount
        if commit:
            conn.commit()
        return last_id, row_count
    except Exception:
        conn.rollback()
        raise
    finally:
        cur.close()


# ---------------------------------------------------------------------------
# Khởi tạo schema / dữ liệu mẫu (dùng connection riêng, không qua pool)
# ---------------------------------------------------------------------------
def _run_sql_file(path: Path, dsn: str | None = None) -> None:
    sql = path.read_text(encoding='utf-8')
    conn = psycopg2.connect(_normalize_dsn(dsn or get_settings().DATABASE_URL))
    try:
        with conn, conn.cursor() as cur:   # `with conn`: commit nếu thành công, rollback nếu lỗi
            cur.execute(sql)
    finally:
        conn.close()


def init_db(dsn: str | None = None) -> None:
    """Tạo / nâng cấp schema từ database/schema_pg.sql (chạy lại nhiều lần vẫn an toàn)."""
    _run_sql_file(SCHEMA_FILE, dsn)


def seed_db(dsn: str | None = None) -> None:
    """Nạp dữ liệu mẫu từ database/seed_pg.sql (ON CONFLICT DO NOTHING)."""
    _run_sql_file(SEED_FILE, dsn)
