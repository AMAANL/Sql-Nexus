from dataclasses import dataclass

from core.config import get_settings
from models.schema import PaginationMetadata, QueryRequest
from utils.errors import ApplicationError


@dataclass(frozen=True)
class PaginationWindow:
    page: int
    page_size: int
    limit: int
    offset: int


class PaginationService:
    def resolve(self, request: QueryRequest) -> PaginationWindow:
        settings = get_settings()
        page_size = request.page_size or request.limit or settings.default_query_limit
        page_size = min(page_size, settings.max_query_limit)
        if page_size <= 0:
            raise ApplicationError("Page size must be greater than zero.", status_code=422)

        page = request.page if request.page >= 1 else 1
        offset = (page - 1) * page_size
        return PaginationWindow(page=page, page_size=page_size, limit=page_size, offset=offset)

    def metadata(self, window: PaginationWindow, total_rows: int) -> PaginationMetadata:
        return PaginationMetadata(page=window.page, page_size=window.page_size, total_rows=total_rows)
