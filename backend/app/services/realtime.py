import logging
from typing import Any

logger = logging.getLogger(__name__)
_server: Any = None


def user_room(user_id) -> str:
    """Room riêng của từng user: chỉ user đó nhận được event của mình."""
    return f"user:{user_id}"


def set_server(server: Any) -> None:
    global _server
    _server = server

async def emit_to_user(user_id: int, event: str, payload: dict) -> None:
    if _server is None:
        logger.debug('Realtime chưa bật, bỏ qua event %s tới user %s', event, user_id)
        return
    try:
        await _server.emit(event, payload, to=user_room(user_id))
    except Exception:
        logger.exception('Gửi event %s tới user %s thất bại', event, user_id)
