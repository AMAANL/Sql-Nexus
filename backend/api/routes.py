from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, UploadFile

from api.dependencies import (
    get_current_user,
    get_dataset_service,
    get_export_service,
    get_job_service,
    get_logging_service,
    get_query_service,
    get_report_service,
    get_schema_service,
)
from models.schema import (
    AuditLogResponse,
    BuiltQueryResponse,
    ExportFormat,
    ExportRequest,
    QueryHistoryResponse,
    QueryRequest,
    QueryResultResponse,
    ReportJobResponse,
    ReportTemplateResponse,
    SaveReportRequest,
    SchemaResponse,
    UploadedDatasetResponse,
    UserContext,
)
from services.dataset_service import DatasetService
from services.export_service import ExportService
from services.job_service import JobService
from services.logging_service import LoggingService
from services.query_service import QueryService
from services.report_service import ReportService
from services.schema_service import SchemaService
from utils.errors import ApplicationError


router = APIRouter()


@router.get("/schema", response_model=SchemaResponse, tags=["schema"])
def get_schema(schema_service: SchemaService = Depends(get_schema_service)) -> SchemaResponse:
    return schema_service.get_schema()


@router.get("/datasets", response_model=list[UploadedDatasetResponse], tags=["datasets"])
def list_datasets(
    dataset_service: DatasetService = Depends(get_dataset_service),
    current_user: UserContext = Depends(get_current_user),
) -> list[UploadedDatasetResponse]:
    return dataset_service.list_datasets(current_user)


@router.post("/datasets/upload", response_model=list[UploadedDatasetResponse], tags=["datasets"])
async def upload_dataset(
    file: UploadFile = File(...),
    name: str | None = Form(default=None),
    dataset_service: DatasetService = Depends(get_dataset_service),
    current_user: UserContext = Depends(get_current_user),
) -> list[UploadedDatasetResponse]:
    if current_user.role == "viewer":
      raise ApplicationError("Viewers cannot upload datasets.", status_code=403)
    content = await file.read()
    return dataset_service.ingest_upload(current_user, file.filename or "upload.csv", content, name)


@router.delete("/datasets/{dataset_id}", tags=["datasets"])
def delete_dataset(
    dataset_id: str,
    dataset_service: DatasetService = Depends(get_dataset_service),
    current_user: UserContext = Depends(get_current_user),
) -> dict[str, str]:
    if current_user.role == "viewer":
        raise ApplicationError("Viewers cannot delete datasets.", status_code=403)
    return dataset_service.delete_dataset(current_user, dataset_id)


@router.post("/query/build", response_model=BuiltQueryResponse, tags=["query"])
def build_query(
    payload: QueryRequest,
    query_service: QueryService = Depends(get_query_service),
    current_user: UserContext = Depends(get_current_user),
) -> BuiltQueryResponse:
    if current_user.role == "viewer":
        raise ApplicationError("Viewers cannot build ad hoc queries.", status_code=403)
    built_query, builder, risk, _, _ = query_service.build_query(payload)
    return builder.serialize(built_query, risk)


@router.post("/query/execute", response_model=QueryResultResponse, tags=["query"])
def execute_query(
    payload: QueryRequest,
    query_service: QueryService = Depends(get_query_service),
    current_user: UserContext = Depends(get_current_user),
) -> QueryResultResponse:
    if current_user.role == "viewer":
        raise ApplicationError("Viewers can only execute saved reports.", status_code=403)
    return query_service.execute(payload, current_user)


@router.post("/export", tags=["export"])
def export_query(
    payload: ExportRequest,
    export_service: ExportService = Depends(get_export_service),
):
    return export_service.export(payload)


@router.post("/reports/save", response_model=ReportTemplateResponse, tags=["reports"])
def save_report(
    payload: SaveReportRequest,
    report_service: ReportService = Depends(get_report_service),
    current_user: UserContext = Depends(get_current_user),
) -> ReportTemplateResponse:
    return ReportTemplateResponse(**report_service.save_report(current_user, payload.name, payload.config, payload.schedule))


@router.get("/reports", response_model=list[ReportTemplateResponse], tags=["reports"])
def list_reports(
    report_service: ReportService = Depends(get_report_service),
    current_user: UserContext = Depends(get_current_user),
) -> list[ReportTemplateResponse]:
    return [ReportTemplateResponse(**item) for item in report_service.list_reports(current_user)]


@router.get("/reports/{report_id}", response_model=ReportTemplateResponse, tags=["reports"])
def get_report(
    report_id: str,
    report_service: ReportService = Depends(get_report_service),
    current_user: UserContext = Depends(get_current_user),
) -> ReportTemplateResponse:
    return ReportTemplateResponse(**report_service.get_report(current_user, report_id))


@router.delete("/reports/{report_id}", tags=["reports"])
def delete_report(
    report_id: str,
    report_service: ReportService = Depends(get_report_service),
    current_user: UserContext = Depends(get_current_user),
) -> dict[str, str]:
    return report_service.delete_report(current_user, report_id)


@router.post("/reports/{report_id}/execute", response_model=QueryResultResponse, tags=["reports"])
def execute_saved_report(
    report_id: str,
    query_service: QueryService = Depends(get_query_service),
    report_service: ReportService = Depends(get_report_service),
    current_user: UserContext = Depends(get_current_user),
) -> QueryResultResponse:
    report = report_service.get_report(current_user, report_id)
    return query_service.execute(QueryRequest(**report["config"]), current_user)


@router.post("/reports/{report_id}/run-async", response_model=ReportJobResponse, tags=["reports"])
def run_saved_report_async(
    report_id: str,
    background_tasks: BackgroundTasks,
    format: ExportFormat = "csv",
    job_service: JobService = Depends(get_job_service),
    current_user: UserContext = Depends(get_current_user),
) -> ReportJobResponse:
    return ReportJobResponse(**job_service.queue_report_job(current_user, report_id, format, background_tasks))


@router.get("/jobs/{job_id}", response_model=ReportJobResponse, tags=["jobs"])
def get_job(
    job_id: str,
    job_service: JobService = Depends(get_job_service),
    current_user: UserContext = Depends(get_current_user),
) -> ReportJobResponse:
    return ReportJobResponse(**job_service.get_job(current_user, job_id))


@router.get("/jobs/{job_id}/download", tags=["jobs"])
def download_job_result(
    job_id: str,
    job_service: JobService = Depends(get_job_service),
    current_user: UserContext = Depends(get_current_user),
):
    return job_service.download_job_result(current_user, job_id)


@router.get("/history", response_model=list[QueryHistoryResponse], tags=["history"])
def get_history(
    logging_service: LoggingService = Depends(get_logging_service),
    current_user: UserContext = Depends(get_current_user),
) -> list[QueryHistoryResponse]:
    return logging_service.get_user_history(current_user)


@router.get("/audit", response_model=list[AuditLogResponse], tags=["audit"])
def get_audit_logs(
    logging_service: LoggingService = Depends(get_logging_service),
    current_user: UserContext = Depends(get_current_user),
) -> list[AuditLogResponse]:
    if current_user.role != "admin":
        raise ApplicationError("Only admins can access audit logs.", status_code=403)
    return logging_service.get_audit_logs()
