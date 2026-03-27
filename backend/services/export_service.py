import csv
import os
import tempfile
from collections.abc import Generator
from io import StringIO
from pathlib import Path

from fastapi.responses import StreamingResponse
from openpyxl import Workbook

from models.schema import ExportFormat, ExportRequest, QueryRequest
from services.query_service import QueryService
from utils.errors import ApplicationError


class ExportService:
    def __init__(self) -> None:
        self.query_service = QueryService()

    def export(self, request: ExportRequest) -> StreamingResponse:
        try:
            columns, rows, _ = self.query_service.stream_query_rows(request.query)
        except Exception as exc:  # pragma: no cover - defensive API boundary
            raise ApplicationError(f"Export failed: {exc}", status_code=500) from exc

        if request.format == "csv":
            return self._export_csv(columns, rows)
        if request.format == "xlsx":
            return self._export_xlsx(columns, rows)
        raise ApplicationError("Unsupported export format.", status_code=422)

    def write_to_file(self, request: QueryRequest, output_format: ExportFormat, file_path: Path) -> str:
        columns, row_chunks, _ = self.query_service.stream_query_rows(request)
        file_path.parent.mkdir(parents=True, exist_ok=True)
        if output_format == "csv":
            with file_path.open("w", newline="", encoding="utf-8") as handle:
                writer = csv.DictWriter(handle, fieldnames=columns)
                writer.writeheader()
                for chunk in row_chunks:
                    for row in chunk:
                        writer.writerow(row)
        elif output_format == "xlsx":
            workbook = Workbook(write_only=True)
            worksheet = workbook.create_sheet("Report")
            worksheet.append(columns)
            for chunk in row_chunks:
                for row in chunk:
                    worksheet.append([row.get(column) for column in columns])
            workbook.save(file_path)
            workbook.close()
        else:
            raise ApplicationError("Unsupported export format.", status_code=422)
        return str(file_path)

    def _export_csv(
        self,
        columns: list[str],
        row_chunks: Generator[list[dict[str, object]], None, None],
    ) -> StreamingResponse:
        def stream() -> Generator[str, None, None]:
            buffer = StringIO()
            writer = csv.DictWriter(buffer, fieldnames=columns)
            writer.writeheader()
            yield buffer.getvalue()
            buffer.seek(0)
            buffer.truncate(0)

            for chunk in row_chunks:
                for row in chunk:
                    writer.writerow(row)
                    yield buffer.getvalue()
                    buffer.seek(0)
                    buffer.truncate(0)

        return StreamingResponse(
            stream(),
            media_type="text/csv",
            headers={"Content-Disposition": "attachment; filename=report.csv"},
        )

    def _export_xlsx(
        self,
        columns: list[str],
        row_chunks: Generator[list[dict[str, object]], None, None],
    ) -> StreamingResponse:
        with tempfile.NamedTemporaryFile(delete=False, suffix=".xlsx") as tmp_file:
            temp_path = tmp_file.name

        workbook = Workbook(write_only=True)
        worksheet = workbook.create_sheet("Report")
        worksheet.append(columns)
        for chunk in row_chunks:
            for row in chunk:
                worksheet.append([row.get(column) for column in columns])
        workbook.save(temp_path)
        workbook.close()

        def file_iterator() -> Generator[bytes, None, None]:
            try:
                with open(temp_path, "rb") as handle:
                    while True:
                        data = handle.read(8192)
                        if not data:
                            break
                        yield data
            finally:
                if os.path.exists(temp_path):
                    os.remove(temp_path)

        return StreamingResponse(
            file_iterator(),
            media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
            headers={"Content-Disposition": "attachment; filename=report.xlsx"},
        )
