from __future__ import annotations

import redis.asyncio as aioredis
from app.core.config import get_settings

settings = get_settings()

_redis_client: aioredis.Redis | None = None
_redis_pubsub_client: aioredis.Redis | None = None


def get_redis() -> aioredis.Redis:
    global _redis_client
    if _redis_client is None:
        _redis_client = aioredis.from_url(settings.redis_url, decode_responses=True)
    return _redis_client


def get_redis_pubsub() -> aioredis.Redis:
    global _redis_pubsub_client
    if _redis_pubsub_client is None:
        _redis_pubsub_client = aioredis.from_url(settings.redis_url, decode_responses=True)
    return _redis_pubsub_client
