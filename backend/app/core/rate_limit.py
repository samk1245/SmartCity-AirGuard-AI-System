import time
import threading
from collections import defaultdict, deque
from typing import Deque, Dict, Any


class SlidingWindowRateLimiter:
    """Thread-safe in-memory sliding-window rate limiter and API telemetry tracker."""

    def __init__(self, limit_per_minute: int = 180):
        self.limit_per_minute = max(10, limit_per_minute)
        self._requests: Dict[str, Deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()
        self.started_at = time.time()
        self.total_requests = 0
        self.error_4xx = 0
        self.error_5xx = 0
        self.rate_limited_count = 0

    def allow(self, key: str) -> tuple[bool, int]:
        """Return (allowed, retry_after_seconds)."""
        now = time.time()
        cutoff = now - 60.0
        with self._lock:
            q = self._requests[key]
            while q and q[0] < cutoff:
                q.popleft()
            if len(q) >= self.limit_per_minute:
                self.rate_limited_count += 1
                retry_after = max(1, int(60 - (now - q[0])))
                return False, retry_after
            q.append(now)
            return True, 0

    def record_response(self, status_code: int) -> None:
        with self._lock:
            self.total_requests += 1
            if 400 <= status_code < 500:
                self.error_4xx += 1
            elif status_code >= 500:
                self.error_5xx += 1

    def stats(self) -> Dict[str, Any]:
        with self._lock:
            uptime = max(1.0, time.time() - self.started_at)
            err_rate = round(((self.error_4xx + self.error_5xx) / max(1, self.total_requests)) * 100.0, 2)
            return {
                "uptime_seconds": round(uptime, 1),
                "total_requests": self.total_requests,
                "error_4xx": self.error_4xx,
                "error_5xx": self.error_5xx,
                "error_rate_percent": err_rate,
                "rate_limited_count": self.rate_limited_count,
                "limit_per_minute": self.limit_per_minute,
            }


rate_limiter = SlidingWindowRateLimiter()
