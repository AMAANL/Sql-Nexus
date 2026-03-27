import hashlib
import json
from dataclasses import dataclass
from typing import Any

from models.schema import QueryRequest


@dataclass
class CacheEntry:
    payload: dict[str, Any]


class QueryCacheService:
    def __init__(self) -> None:
        self._store: dict[str, CacheEntry] = {}

    def build_cache_key(self, request: QueryRequest) -> str:
        normalized = request.model_dump(
            mode="json",
            exclude={"offset", "limit"},
        )
        normalized["page"] = 1
        normalized["page_size"] = request.page_size or request.limit
        serialized = json.dumps(normalized, sort_keys=True, separators=(",", ":"))
        return hashlib.sha256(serialized.encode("utf-8")).hexdigest()

    def get(self, key: str) -> dict[str, Any] | None:
        entry = self._store.get(key)
        return entry.payload if entry else None

    def set(self, key: str, payload: dict[str, Any]) -> None:
        self._store[key] = CacheEntry(payload=payload)
