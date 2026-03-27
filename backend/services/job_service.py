import uuid
from pathlib import Path

from fastapi import BackgroundTasks
from fastapi.responses import FileResponse
from sqlalchemy import insert, select, update

from core.database import get_engine
from core.reporting_tables import report_jobs_table, reporting_metadata
from models.schema import ExportFormat, QueryRequest, UserContext
from services.export_service import ExportService
from services.logging_service import LoggingService
from services.query_service import QueryService
from services.report_service import ReportService
from services.user_service import UserService
from utils.errors import ApplicationError


class JobService:
    def __init__(self) -> None:
        self.engine = get_engine()
        self.export_service = ExportService()
        self.report_service = ReportService()
        self.query_service = QueryService()
        self.user_service = UserService()
        self.logging_service = LoggingService()
        self.output_dir = Path(__file__).resolve().parents[1] / "generated_reports"
        self.output_dir.mkdir(exist_ok=True)

    def ensure_tables(self) -> None:
        reporting_metadata.create_all(self.engine, tables=[report_jobs_table], checkfirst=True)

    def queue_report_job(
        self,
        user: UserContext,
        report_id: str,
        output_format: ExportFormat,
        background_tasks: BackgroundTasks,
    ) -> dict:
        report = self.report_service.get_report(user, report_id)
        self.user_service.require_role(
            user,
            {"admin", "analyst", "viewer"},
            "You do not have permission to run report jobs.",
        )
        job_id = str(uuid.uuid4())
        with self.engine.begin() as connection:
            connection.execute(
                insert(report_jobs_table).values(
                    job_id=job_id,
                    report_id=report_id,
                    owner_user_id=user.id,
                    status="pending",
                    output_format=output_format,
                )
            )

        self.logging_service.log_audit(
            user,
            "job_started",
            {"job_id": job_id, "report_id": report_id, "format": output_format},
        )
        background_tasks.add_task(self._run_report_job, user.model_dump(), job_id, report["config"], output_format)
        return self.get_job(user, job_id)

    def get_job(self, user: UserContext, job_id: str) -> dict:
        with self.engine.connect() as connection:
            row = connection.execute(
                select(report_jobs_table).where(report_jobs_table.c.job_id == job_id)
            ).mappings().first()
        if row is None:
            raise ApplicationError("Job not found.", status_code=404)

        job = dict(row)
        if user.role != "admin" and job["owner_user_id"] != user.id:
            raise ApplicationError("You do not have permission to view this job.", status_code=403)
        return job

    def download_job_result(self, user: UserContext, job_id: str) -> FileResponse:
        job = self.get_job(user, job_id)
        if job["status"] != "completed" or not job["result_file_path"]:
            raise ApplicationError("Job result is not ready.", status_code=409)
        path = Path(job["result_file_path"])
        if not path.exists():
            raise ApplicationError("Generated file is no longer available.", status_code=404)
        return FileResponse(path, filename=path.name)

    def _run_report_job(
        self,
        user_payload: dict,
        job_id: str,
        config: dict,
        output_format: ExportFormat,
    ) -> None:
        user = UserContext(**user_payload)
        file_path = self.output_dir / f"{job_id}.{output_format}"
        with self.engine.begin() as connection:
            connection.execute(
                update(report_jobs_table)
                .where(report_jobs_table.c.job_id == job_id)
                .values(status="running")
            )

        try:
            request = QueryRequest(**config)
            self.export_service.write_to_file(request, output_format, file_path)
            execution_result = self.query_service.execute(request, user)
            with self.engine.begin() as connection:
                connection.execute(
                    update(report_jobs_table)
                    .where(report_jobs_table.c.job_id == job_id)
                    .values(status="completed", result_file_path=str(file_path))
                )

            self.logging_service.log_audit(
                user,
                "job_completed",
                {
                    "job_id": job_id,
                    "result_file_path": str(file_path),
                    "rows_returned": execution_result.pagination.total_rows,
                },
            )
        except Exception as exc:  # pragma: no cover
            with self.engine.begin() as connection:
                connection.execute(
                    update(report_jobs_table)
                    .where(report_jobs_table.c.job_id == job_id)
                    .values(status="failed", error_message=str(exc))
                )
            self.logging_service.log_audit(
                user,
                "job_failed",
                {"job_id": job_id, "error": str(exc)},
            )
