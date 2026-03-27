from collections.abc import Generator
from time import perf_counter
from typing import Any

from sqlalchemy import func, select

from core.database import get_engine
from models.schema import CacheStatus, QueryRequest, QueryResultResponse, UserContext
from services.caching_service import QueryCacheService
from services.logging_service import LoggingService
from services.pagination_service import PaginationService
from services.query_builder import QueryBuilderService
from services.risk_analyzer import QueryRiskAnalyzer
from services.schema_service import SchemaService


class QueryService:
    def __init__(self) -> None:
        self.engine = get_engine()
        self.schema_service = SchemaService()
        self.risk_analyzer = QueryRiskAnalyzer(self.engine)
        self.pagination_service = PaginationService()
        self.cache_service = QueryCacheService()
        self.logging_service = LoggingService()

    def build_query(self, request: QueryRequest):
        schema = self.schema_service.get_schema()
        page_window = self.pagination_service.resolve(request)
        normalized_request = request.model_copy(
            update={
                "page": page_window.page,
                "page_size": page_window.page_size,
                "limit": page_window.limit,
                "offset": page_window.offset,
            }
        )

        builder = QueryBuilderService(self.engine, schema)
        built_query = builder.build(normalized_request)
        column_counts = {
            f"{table.table_schema}.{table.table_name}": len(table.columns)
            for table in schema.tables
        }
        with self.engine.connect() as connection:
            compiled = built_query.statement.compile(
                connection,
                compile_kwargs={"render_postcompile": True},
            )
            params = dict(compiled.params)
            risk = self.risk_analyzer.analyze(
                connection,
                built_query.statement,
                params,
                built_query.debug,
                column_counts,
            )
        return built_query, builder, risk, normalized_request, page_window

    def execute(self, request: QueryRequest, user: UserContext | None = None) -> QueryResultResponse:
        started = perf_counter()
        cache_key = self.cache_service.build_cache_key(request)
        page_window = self.pagination_service.resolve(request)
        if page_window.page == 1:
            cached = self.cache_service.get(cache_key)
            if cached is not None:
                response = QueryResultResponse(**cached, cache=CacheStatus(hit=True, key=cache_key))
                if user is not None:
                    self.logging_service.log_query_execution(
                        user,
                        request.model_dump(mode="json"),
                        perf_counter() - started,
                        len(response.data),
                        response.risk.risk_level,
                    )
                    self.logging_service.log_audit(
                        user,
                        "query_executed",
                        {"cache_hit": True, "rows_returned": len(response.data)},
                    )
                return response

        built_query, _, risk, _, page_window = self.build_query(request)
        statement = built_query.statement

        with self.engine.connect() as connection:
            rows = connection.execute(statement).mappings().all()
            countable = statement.limit(None).offset(None).order_by(None)
            total_statement = select(func.count()).select_from(countable.subquery())
            total_rows = connection.execute(total_statement).scalar_one()
            compiled = statement.compile(connection, compile_kwargs={"render_postcompile": True})

        response = QueryResultResponse(
            data=[dict(row) for row in rows],
            columns=list(rows[0].keys()) if rows else [column.key for column in statement.selected_columns],
            pagination=self.pagination_service.metadata(page_window, total_rows),
            cache=CacheStatus(hit=False, key=cache_key if page_window.page == 1 else None),
            sql=str(compiled),
            params=dict(compiled.params),
            debug=built_query.debug,
            risk=risk,
        )

        if page_window.page == 1:
            payload = response.model_dump()
            payload["cache"] = {"hit": False, "key": cache_key}
            self.cache_service.set(cache_key, payload)

        if user is not None:
            duration = perf_counter() - started
            self.logging_service.log_query_execution(
                user,
                request.model_dump(mode="json"),
                duration,
                len(response.data),
                response.risk.risk_level,
            )
            self.logging_service.log_audit(
                user,
                "query_executed",
                {
                    "cache_hit": False,
                    "rows_returned": len(response.data),
                    "risk_level": response.risk.risk_level,
                },
            )

        return response

    def stream_query_rows(
        self,
        request: QueryRequest,
        chunk_size: int = 1000,
    ) -> tuple[list[str], Generator[list[dict[str, Any]], None, None], str]:
        schema = self.schema_service.get_schema()
        builder = QueryBuilderService(self.engine, schema)
        export_request = request.model_copy(update={"limit": None, "offset": 0, "page": 1})
        built_query = builder.build(export_request)
        statement = built_query.statement.limit(None).offset(None)
        columns = [column.key for column in statement.selected_columns]
        compiled = statement.compile(self.engine, compile_kwargs={"render_postcompile": True})
        sql = str(compiled)

        def row_stream() -> Generator[list[dict[str, Any]], None, None]:
            with self.engine.connect().execution_options(stream_results=True) as connection:
                result = connection.execute(statement)
                while True:
                    chunk = result.mappings().fetchmany(chunk_size)
                    if not chunk:
                        break
                    yield [dict(row) for row in chunk]

        return columns, row_stream(), sql
