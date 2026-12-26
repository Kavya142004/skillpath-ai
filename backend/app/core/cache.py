"""Cache and rate limiting.

Redis is used when REDIS_URL is set. If it is not set (or Redis is down) we keep
the data in memory, so the application still works on a laptop without Redis.
"""

import json
import logging
import time
from functools import lru_cache

import redis

from app.core.config import get_settings
from app.core.errors import RateLimited

logger = logging.getLogger(__name__)


class Cache:
    def __init__(self, url: str | None):
        self.redis = None
        if url:
            self.redis = redis.Redis.from_url(url, socket_timeout=1, socket_connect_timeout=1)
        self.memory = {}  # key -> (expiry time, value as JSON)

    def get(self, key: str):
        if self.redis:
            try:
                value = self.redis.get(key)
                return json.loads(value) if value else None
            except redis.RedisError as error:
                logger.warning("Redis is not available: %s", error)
        expires, value = self.memory.get(key, (0, None))
        return json.loads(value) if expires > time.time() else None

    def set(self, key: str, value, seconds: int) -> None:
        text = json.dumps(value)
        if self.redis:
            try:
                self.redis.set(key, text, ex=seconds)
                return
            except redis.RedisError as error:
                logger.warning("Redis is not available: %s", error)
        self.remove_expired()
        self.memory[key] = (time.time() + seconds, text)

    def delete(self, key: str) -> None:
        self.memory.pop(key, None)
        if self.redis:
            try:
                self.redis.delete(key)
            except redis.RedisError as error:
                logger.warning("Redis is not available: %s", error)

    def count(self, key: str, seconds: int) -> int:
        """Add one to a counter that resets every ``seconds`` and return its value."""
        key = f"{key}:{int(time.time()) // seconds}"
        if self.redis:
            try:
                value = self.redis.incr(key)
                self.redis.expire(key, seconds)
                return value
            except redis.RedisError as error:
                logger.warning("Redis is not available: %s", error)
        self.remove_expired()
        _, value = self.memory.get(key, (0, "0"))
        value = int(value) + 1
        self.memory[key] = (time.time() + seconds, str(value))
        return value

    def remove_expired(self) -> None:
        if len(self.memory) > 5000:
            now = time.time()
            self.memory = {k: v for k, v in self.memory.items() if v[0] > now}

    def status(self) -> str:
        if not self.redis:
            return "memory"
        try:
            self.redis.ping()
            return "redis"
        except redis.RedisError:
            return "redis unavailable"


@lru_cache
def get_cache() -> Cache:
    return Cache(get_settings().redis_url)


def check_rate_limit(key: str, limit: int, seconds: int) -> None:
    if get_cache().count(f"rate:{key}", seconds) > limit:
        raise RateLimited("Too many requests. Please wait and try again.")
