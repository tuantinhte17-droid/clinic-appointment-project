from flask_socketio import SocketIO
import os
import redis

socket_io = SocketIO(cors_allowed_origins="*", async_mode="threading")
REDIS_URL = os.getenv("REDIS_URL", "redis://localhost:6379/0")
redis_client = redis.from_url(REDIS_URL, decode_responses= True)
