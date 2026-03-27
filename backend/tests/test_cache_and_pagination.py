import sys
import unittest
from pathlib import Path

sys.path.append(str(Path(__file__).resolve().parents[1]))

from models.schema import QueryRequest, SelectedField
from services.caching_service import QueryCacheService
from services.pagination_service import PaginationService


class CacheAndPaginationTests(unittest.TestCase):
    def test_cache_key_is_deterministic(self) -> None:
        request_a = QueryRequest(
            base_table="public.orders",
            selected_fields=[SelectedField(table="public.orders", column="id")],
            filters=[],
            page=1,
            page_size=50,
        )
        request_b = QueryRequest(
            base_table="public.orders",
            selected_fields=[SelectedField(table="public.orders", column="id")],
            filters=[],
            page=1,
            page_size=50,
        )
        cache = QueryCacheService()
        self.assertEqual(cache.build_cache_key(request_a), cache.build_cache_key(request_b))

    def test_pagination_window_uses_page_and_page_size(self) -> None:
        request = QueryRequest(
            base_table="public.orders",
            selected_fields=[SelectedField(table="public.orders", column="id")],
            page=3,
            page_size=25,
        )
        service = PaginationService()
        window = service.resolve(request)
        self.assertEqual(window.limit, 25)
        self.assertEqual(window.offset, 50)
        self.assertEqual(window.page, 3)


if __name__ == "__main__":
    unittest.main()
