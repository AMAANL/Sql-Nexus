import uuid

from sqlalchemy import insert, select

from core.database import get_engine
from core.reporting_tables import audit_logs_table, query_history_table, reporting_metadata
from models.schema import AuditLogResponse, QueryHistoryResponse, UserContext


class LoggingService:
    def __init__(self) -> None:
        self.engine = get_engine()

    def ensure_tables(self) -> None:
        reporting_metadata.create_all(
            self.engine,
            tables=[query_history_table, audit_logs_table],
            checkfirst=True,
        )

    def log_query_execution(
        self,
        user: UserContext,
        query_config: dict,
        execution_time: float,
        rows_returned: int,
        risk_level: str,
    ) -> None:
        payload = {
            "id": str(uuid.uuid4()),
            "user_id": user.id,
            "query_config": query_config,
            "execution_time": execution_time,
            "rows_returned": rows_returned,
            "risk_level": risk_level,
        }
        with self.engine.begin() as connection:
            connection.execute(insert(query_history_table).values(**payload))

    def log_audit(self, user: UserContext, action: str, metadata: dict) -> None:
        payload = {
            "id": str(uuid.uuid4()),
            "user_id": user.id,
            "action": action,
            "metadata": metadata,
        }
        with self.engine.begin() as connection:
            connection.execute(insert(audit_logs_table).values(**payload))

    def get_user_history(self, user: UserContext) -> list[QueryHistoryResponse]:
        with self.engine.connect() as connection:
            rows = connection.execute(
                select(query_history_table)
                .where(query_history_table.c.user_id == user.id)
                .order_by(query_history_table.c.created_at.desc())
            ).mappings().all()
        return [QueryHistoryResponse(**dict(row)) for row in rows]

    def get_audit_logs(self) -> list[AuditLogResponse]:
        with self.engine.connect() as connection:
            rows = connection.execute(
                select(audit_logs_table).order_by(audit_logs_table.c.timestamp.desc())
            ).mappings().all()
        return [AuditLogResponse(**dict(row)) for row in rows]
