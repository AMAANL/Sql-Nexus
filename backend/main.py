from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from api.routes import router
from core.config import get_settings
from services.dataset_service import DatasetService
from services.job_service import JobService
from services.logging_service import LoggingService
from services.report_service import ReportService
from services.user_service import UserService
from utils.errors import ApplicationError


settings = get_settings()

app = FastAPI(
    title="Dynamic Report Builder & Analytics Engine",
    version="1.0.0",
    description="Metadata-driven analytics engine for building safe SQL reports.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router)


@app.on_event("startup")
def initialize_reporting_tables() -> None:
    UserService().ensure_tables()
    DatasetService().ensure_tables()
    ReportService().ensure_tables()
    JobService().ensure_tables()
    LoggingService().ensure_tables()


@app.exception_handler(ApplicationError)
async def application_error_handler(_: Request, exc: ApplicationError) -> JSONResponse:
    return JSONResponse(status_code=exc.status_code, content={"detail": exc.message})


@app.get("/health", tags=["health"])
def healthcheck() -> dict[str, str]:
    return {"status": "ok"}
