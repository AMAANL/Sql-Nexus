from functools import lru_cache

from fastapi import Depends, Header

from models.schema import UserContext
from services.dataset_service import DatasetService
from services.export_service import ExportService
from services.job_service import JobService
from services.logging_service import LoggingService
from services.query_service import QueryService
from services.report_service import ReportService
from services.schema_service import SchemaService
from services.user_service import UserService


@lru_cache
def get_schema_service() -> SchemaService:
    return SchemaService()


@lru_cache
def get_query_service() -> QueryService:
    return QueryService()


@lru_cache
def get_export_service() -> ExportService:
    return ExportService()


@lru_cache
def get_report_service() -> ReportService:
    return ReportService()


@lru_cache
def get_job_service() -> JobService:
    return JobService()


@lru_cache
def get_user_service() -> UserService:
    return UserService()


@lru_cache
def get_logging_service() -> LoggingService:
    return LoggingService()


@lru_cache
def get_dataset_service() -> DatasetService:
    return DatasetService()


def get_current_user(
    x_mock_user: str | None = Header(default="analyst"),
    x_mock_role: str | None = Header(default=None),
    user_service: UserService = Depends(get_user_service),
) -> UserContext:
    return user_service.get_or_create_user(x_mock_user or "analyst", x_mock_role)
