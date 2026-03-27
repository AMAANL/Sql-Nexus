from typing import Any, Literal

from pydantic import BaseModel, Field, model_validator


AggregationType = Literal["sum", "count", "avg"]
OperatorType = Literal[
    "eq",
    "neq",
    "gt",
    "gte",
    "lt",
    "lte",
    "in",
    "contains",
    "starts_with",
    "ends_with",
    "is_null",
    "not_null",
]
LogicalType = Literal["AND", "OR"]
SortDirection = Literal["asc", "desc"]
RiskLevel = Literal["LOW", "MEDIUM", "HIGH"]
ExportFormat = Literal["csv", "xlsx"]
JobStatus = Literal["pending", "running", "completed", "failed"]
UserRole = Literal["admin", "analyst", "viewer"]


class ColumnMetadata(BaseModel):
    table_schema: str
    table_name: str
    column_name: str
    data_type: str
    udt_name: str
    is_nullable: bool
    ordinal_position: int
    is_indexed: bool = False


class ForeignKeyMetadata(BaseModel):
    source_schema: str
    source_table: str
    source_column: str
    target_schema: str
    target_table: str
    target_column: str
    constraint_name: str
    source_indexed: bool = False
    target_indexed: bool = False


class TableMetadata(BaseModel):
    table_schema: str
    table_name: str
    columns: list[ColumnMetadata]


class SchemaResponse(BaseModel):
    tables: list[TableMetadata]
    foreign_keys: list[ForeignKeyMetadata]


class SelectedField(BaseModel):
    table: str
    column: str
    alias: str | None = None


class AggregationField(BaseModel):
    table: str
    column: str
    function: AggregationType
    alias: str


class FilterCondition(BaseModel):
    table: str
    column: str
    operator: OperatorType
    value: str | int | float | bool | list[str | int | float | bool] | None = None
    logical: LogicalType = "AND"


class SortField(BaseModel):
    table: str
    column: str
    direction: SortDirection = "asc"


class QueryRequest(BaseModel):
    base_table: str
    selected_fields: list[SelectedField] = Field(default_factory=list)
    aggregations: list[AggregationField] = Field(default_factory=list)
    filters: list[FilterCondition] = Field(default_factory=list)
    group_by: list[SelectedField] = Field(default_factory=list)
    order_by: list[SortField] = Field(default_factory=list)
    page: int = 1
    page_size: int | None = None
    limit: int | None = None
    offset: int = 0

    @model_validator(mode="after")
    def validate_projection(self) -> "QueryRequest":
        if not self.selected_fields and not self.aggregations:
            raise ValueError("At least one selected field or aggregation is required.")
        if self.page < 1:
            raise ValueError("Page must be 1 or greater.")
        if self.page_size is not None and self.page_size < 1:
            raise ValueError("Page size must be 1 or greater.")
        return self


class DebugFieldRef(BaseModel):
    table: str
    column: str
    alias: str | None = None


class DebugFilterNode(BaseModel):
    logical: LogicalType | None = None
    table: str
    column: str
    operator: OperatorType
    value: Any = None


class JoinConditionDebug(BaseModel):
    left_table: str
    left_column: str
    right_table: str
    right_column: str
    constraint_name: str
    indexed_preference: bool = False


class JoinPlanDebug(BaseModel):
    tables: list[str]
    join_order: list[str]
    join_conditions: list[JoinConditionDebug]


class QueryDebugRepresentation(BaseModel):
    base_table: str
    select_fields: list[DebugFieldRef]
    joins: JoinPlanDebug
    filters: list[DebugFilterNode]
    aggregations: list[AggregationField]
    group_by: list[DebugFieldRef]
    order_by: list[SortField]
    limit: int
    offset: int


class CacheStatus(BaseModel):
    hit: bool
    key: str | None = None


class PaginationMetadata(BaseModel):
    page: int
    page_size: int
    total_rows: int


class RiskAnalysisResponse(BaseModel):
    risk_level: RiskLevel
    reasons: list[str]
    estimated_cost: float
    estimated_rows: int
    scan_types: list[str]
    join_count: int


class BuiltQueryResponse(BaseModel):
    sql: str
    params: dict[str, Any]
    debug: QueryDebugRepresentation
    risk: RiskAnalysisResponse


class QueryResultResponse(BaseModel):
    data: list[dict[str, Any]]
    columns: list[str]
    pagination: PaginationMetadata
    cache: CacheStatus
    sql: str
    params: dict[str, Any]
    debug: QueryDebugRepresentation
    risk: RiskAnalysisResponse


class ExportRequest(BaseModel):
    query: QueryRequest
    format: ExportFormat


class SaveReportRequest(BaseModel):
    name: str
    config: QueryRequest
    schedule: str | None = None


class ReportTemplateResponse(BaseModel):
    id: str
    name: str
    owner_user_id: str
    config: dict[str, Any]
    schedule: str | None = None
    created_at: Any


class ReportJobResponse(BaseModel):
    job_id: str
    report_id: str
    owner_user_id: str
    status: JobStatus
    output_format: ExportFormat
    result_file_path: str | None = None
    error_message: str | None = None
    created_at: Any


class UserContext(BaseModel):
    id: str
    username: str
    role: UserRole


class QueryHistoryResponse(BaseModel):
    id: str
    user_id: str
    query_config: dict[str, Any]
    execution_time: float
    rows_returned: int
    risk_level: RiskLevel
    created_at: Any


class AuditLogResponse(BaseModel):
    id: str
    user_id: str
    action: str
    metadata: dict[str, Any]
    timestamp: Any


class UploadedDatasetResponse(BaseModel):
    id: str
    owner_user_id: str
    name: str
    table_schema: str
    table_name: str
    source_file_name: str
    row_count: int
    column_count: int
    is_active: bool
    created_at: Any
