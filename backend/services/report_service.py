import uuid

from sqlalchemy import delete, insert, select

from core.database import get_engine
from core.reporting_tables import report_templates_table, reporting_metadata
from models.schema import QueryRequest, UserContext
from services.logging_service import LoggingService
from services.user_service import UserService
from utils.errors import ApplicationError


class ReportService:
    def __init__(self) -> None:
        self.engine = get_engine()
        self.user_service = UserService()
        self.logging_service = LoggingService()

    def ensure_tables(self) -> None:
        reporting_metadata.create_all(self.engine, tables=[report_templates_table], checkfirst=True)

    def save_report(
        self,
        user: UserContext,
        name: str,
        config: QueryRequest,
        schedule: str | None = None,
    ) -> dict:
        self.user_service.require_role(
            user,
            {"admin", "analyst"},
            "You do not have permission to create report templates.",
        )
        report_id = str(uuid.uuid4())
        payload = {
            "id": report_id,
            "name": name,
            "owner_user_id": user.id,
            "config": config.model_dump(mode="json"),
            "schedule": schedule,
        }
        with self.engine.begin() as connection:
            connection.execute(insert(report_templates_table).values(**payload))
            created = connection.execute(
                select(report_templates_table).where(report_templates_table.c.id == report_id)
            ).mappings().one()

        created_dict = dict(created)
        self.logging_service.log_audit(
            user,
            "report_created",
            {"report_id": report_id, "name": name},
        )
        return created_dict

    def list_reports(self, user: UserContext) -> list[dict]:
        query = select(report_templates_table).order_by(report_templates_table.c.created_at.desc())

        with self.engine.connect() as connection:
            rows = connection.execute(query).mappings().all()
        return [dict(row) for row in rows]

    def get_report(self, user: UserContext, report_id: str) -> dict:
        with self.engine.connect() as connection:
            row = connection.execute(
                select(report_templates_table).where(report_templates_table.c.id == report_id)
            ).mappings().first()
        if row is None:
            raise ApplicationError("Report template not found.", status_code=404)

        report = dict(row)
        return report

    def delete_report(self, user: UserContext, report_id: str) -> dict[str, str]:
        report = self.get_report(user, report_id)
        if user.role == "viewer":
            raise ApplicationError("You do not have permission to delete reports.", status_code=403)
        if user.role == "analyst" and report["owner_user_id"] != user.id:
            raise ApplicationError("Analysts cannot delete other users' reports.", status_code=403)

        with self.engine.begin() as connection:
            deleted = connection.execute(
                delete(report_templates_table).where(report_templates_table.c.id == report_id)
            )
        if deleted.rowcount == 0:
            raise ApplicationError("Report template not found.", status_code=404)

        self.logging_service.log_audit(
            user,
            "report_deleted",
            {"report_id": report_id, "owner_user_id": report["owner_user_id"]},
        )
        return {"status": "deleted"}
