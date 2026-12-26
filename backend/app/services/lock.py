import logging
import uuid
from contextlib import contextmanager
from functools import lru_cache

import redis

from ..core.config import get_settings

logger = logging.getLogger(__name__)


@lru_cache
def get_redis() -> redis.Redis:
    # Timeout ngắn: Redis chết thì báo lỗi ngay (lock bypass xuống DB) thay vì treo request
    return redis.from_url(
        get_settings().REDIS_URL,
        decode_responses=True,
        socket_connect_timeout=2,
        socket_timeout=2,
    )

RELEASE_LOCK_LUA = """
if redis.call("get", KEYS[1]) == ARGV[1] then
    return redis.call("del", KEYS[1])
else
    return 0
end
"""

class RedisLock:
    def __init__(self, key: str, timeout: int = 15):
        self.key = key
        self.timeout = timeout
        self.token = str(uuid.uuid4())
        self.bypassed = False  
    def acquire(self) -> bool:
        """SET key value NX EX timeout: chỉ set nếu key chưa tồn tại, tự hết hạn sau `timeout` giây."""
        try:
            return bool(get_redis().set(self.key, self.token, nx=True, ex=self.timeout))
        except Exception as e:
            logger.warning('Redis lock lỗi, bỏ qua lock (DB vẫn chặn trùng): %s', e)
            self.bypassed = True
            return True

    def release(self) -> None:
        """Giải phóng lock qua Lua script (chỉ xoá khi đúng token của mình)."""
        if self.bypassed:
            return  # không giữ lock nào trên Redis -> không cần gọi Redis lần nữa
        try:
            get_redis().eval(RELEASE_LOCK_LUA, 1, self.key, self.token)
        except Exception as e:
            logger.warning('Không giải phóng được Redis lock %s: %s', self.key, e)


@contextmanager
def acquire_lock(key: str, timeout: int = 15):
    """Dùng với `with acquire_lock(key) as acquired:`."""
    lock = RedisLock(key, timeout)
    acquired = lock.acquire()
    try:
        yield acquired
    finally:
        if acquired:
            lock.release()
