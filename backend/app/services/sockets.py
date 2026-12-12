import socketio
from ..core.security import decode_token
from .realtime import user_room

def create_socket_server(cors_origins: list[str]) -> socketio.AsyncServer:
    sio = socketio.AsyncServer(
        async_mode='asgi',
        cors_allowed_origins=cors_origins,
        logger=False,
        engineio_logger=False )

    @sio.event
    async def connect(sid, environ, auth=None):
        token = auth.get('token') if isinstance(auth, dict) else None
        payload = decode_token(token) if isinstance(token, str) and token else None
        if not payload:
            raise socketio.exceptions.ConnectionRefusedError('unauthorized')
        await sio.save_session(sid, {'user_id': payload['user_id'], 'role': payload['role']})
        await sio.enter_room(sid, user_room(payload['user_id']))

    return sio
