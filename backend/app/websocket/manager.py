from __future__ import annotations

import asyncio
import json
import logging

from fastapi import WebSocket, WebSocketDisconnect
from app.core.redis import get_redis_pubsub

logger = logging.getLogger(__name__)

CHANNEL_ADMIN = "vexam:admin"
CHANNEL_EXAM_PREFIX = "vexam:exam:"


class ConnectionManager:
    def __init__(self):
        self._admin_connections: list[WebSocket] = []
        self._exam_connections: dict[str, list[WebSocket]] = {}

    async def connect_admin(self, ws: WebSocket):
        await ws.accept()
        self._admin_connections.append(ws)

    def disconnect_admin(self, ws: WebSocket):
        self._admin_connections = [c for c in self._admin_connections if c is not ws]

    async def connect_exam(self, session_id: str, ws: WebSocket):
        await ws.accept()
        self._exam_connections.setdefault(session_id, []).append(ws)

    def disconnect_exam(self, session_id: str, ws: WebSocket):
        conns = self._exam_connections.get(session_id, [])
        self._exam_connections[session_id] = [c for c in conns if c is not ws]

    async def broadcast_admin(self, message: dict):
        dead = []
        for ws in self._admin_connections:
            try:
                await ws.send_json(message)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect_admin(ws)

    async def broadcast_exam(self, session_id: str, message: dict):
        dead = []
        for ws in self._exam_connections.get(session_id, []):
            try:
                await ws.send_json(message)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect_exam(session_id, ws)

    async def redis_subscriber_loop(self):
        """Background task: subscribe to Redis pub/sub and fan out to WebSockets."""
        redis = get_redis_pubsub()
        while True:
            try:
                pubsub = redis.pubsub()
                await pubsub.psubscribe(f"{CHANNEL_EXAM_PREFIX}*", CHANNEL_ADMIN)
                async for message in pubsub.listen():
                    if message["type"] not in ("message", "pmessage"):
                        continue
                    channel = message.get("channel") or message.get("pattern", "")
                    try:
                        data = json.loads(message["data"])
                    except Exception:
                        continue
                    if channel == CHANNEL_ADMIN:
                        await self.broadcast_admin(data)
                    elif isinstance(channel, str) and channel.startswith(CHANNEL_EXAM_PREFIX):
                        session_id = channel[len(CHANNEL_EXAM_PREFIX):]
                        await self.broadcast_exam(session_id, data)
            except Exception as e:
                logger.warning(f"Redis subscriber error: {e}, reconnecting in 3s...")
                await asyncio.sleep(3)


manager = ConnectionManager()
