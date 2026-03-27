from sqlalchemy import Boolean, Float, Integer, JSON, Column, DateTime, MetaData, String, Table, Text, func


reporting_metadata = MetaData()

report_templates_table = Table(
    "report_templates",
    reporting_metadata,
    Column("id", String(36), primary_key=True),
    Column("name", String(255), nullable=False),
    Column("owner_user_id", String(36), nullable=False),
    Column("config", JSON, nullable=False),
    Column("schedule", String(255), nullable=True),
    Column("created_at", DateTime(timezone=True), nullable=False, server_default=func.now()),
)

users_table = Table(
    "users",
    reporting_metadata,
    Column("id", String(36), primary_key=True),
    Column("username", String(255), nullable=False, unique=True),
    Column("role", String(32), nullable=False),
)

report_jobs_table = Table(
    "report_jobs",
    reporting_metadata,
    Column("job_id", String(36), primary_key=True),
    Column("report_id", String(36), nullable=False),
    Column("owner_user_id", String(36), nullable=False),
    Column("status", String(32), nullable=False),
    Column("output_format", String(16), nullable=False),
    Column("result_file_path", Text, nullable=True),
    Column("error_message", Text, nullable=True),
    Column("created_at", DateTime(timezone=True), nullable=False, server_default=func.now()),
)

query_history_table = Table(
    "query_history",
    reporting_metadata,
    Column("id", String(36), primary_key=True),
    Column("user_id", String(36), nullable=False),
    Column("query_config", JSON, nullable=False),
    Column("execution_time", Float, nullable=False),
    Column("rows_returned", Integer, nullable=False),
    Column("risk_level", String(16), nullable=False),
    Column("created_at", DateTime(timezone=True), nullable=False, server_default=func.now()),
)

audit_logs_table = Table(
    "audit_logs",
    reporting_metadata,
    Column("id", String(36), primary_key=True),
    Column("user_id", String(36), nullable=False),
    Column("action", String(64), nullable=False),
    Column("metadata", JSON, nullable=False),
    Column("timestamp", DateTime(timezone=True), nullable=False, server_default=func.now()),
)

uploaded_datasets_table = Table(
    "uploaded_datasets",
    reporting_metadata,
    Column("id", String(36), primary_key=True),
    Column("owner_user_id", String(36), nullable=False),
    Column("name", String(255), nullable=False),
    Column("table_schema", String(128), nullable=False),
    Column("table_name", String(255), nullable=False),
    Column("source_file_name", String(255), nullable=False),
    Column("row_count", Integer, nullable=False, default=0),
    Column("column_count", Integer, nullable=False, default=0),
    Column("is_active", Boolean, nullable=False, default=True),
    Column("created_at", DateTime(timezone=True), nullable=False, server_default=func.now()),
)
