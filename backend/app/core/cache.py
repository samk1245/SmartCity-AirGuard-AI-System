import time
from threading import Lock
from typing import Any, Optional, Dict, Tuple


class TTLCache:
    """Lightweight in-memory TTL cache for read-heavy API responses."""

    def __init__(self, default_ttl: float = 30.0, max_items: int = 256):
        self._store: Dict[str, Tuple[float, Any]] = {}
        self._lock = Lock()
        self.default_ttl = default_ttl
        self.max_items = max_items

    def get(self, key: str) -> Optional[Any]:
        now = time.monotonic()
        with self._lock:
            entry = self._store.get(key)
            if not entry:
                return None
            expires_at, value = entry
            if now >= expires_at:
                self._store.pop(key, None)
                return None
            return value

    def set(self, key: str, value: Any, ttl: Optional[float] = None) -> None:
        expires_at = time.monotonic() + (ttl if ttl is not None else self.default_ttl)
        with self._lock:
            if len(self._store) >= self.max_items:
                # Evict oldest entry
                oldest_key = min(self._store, key=lambda k: self._store[k][0])
                self._store.pop(oldest_key, None)
            self._store[key] = (expires_at, value)

    def invalidate(self, prefix: Optional[str] = None) -> None:
        with self._lock:
            if prefix is None:
                self._store.clear()
            else:
                keys = [k for k in self._store if k.startswith(prefix)]
                for k in keys:
                    self._store.pop(k, None)


api_cache = TTLCache(default_ttl=30.0, max_items=256)
