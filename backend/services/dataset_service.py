import csv
import io
import re
import uuid
from datetime import datetime
from pathlib import Path
from typing import Any

from openpyxl import load_workbook
from sqlalchemy import Boolean, DateTime, Float, Integer, MetaData, Table, Text, delete, insert, select, text

from core.database import get_engine
from core.reporting_tables import reporting_metadata, uploaded_datasets_table
from models.schema import UploadedDatasetResponse, UserContext
from services.logging_service import LoggingService
from services.user_service import UserService
from utils.errors import ApplicationError


class DatasetService:
    def __init__(self) -> None:
        self.engine = get_engine()
        self.user_service = UserService()
        self.logging_service = LoggingService()
        self.upload_schema = "uploads" if self.engine.dialect.name == "postgresql" else "main"

    def ensure_tables(self) -> None:
        reporting_metadata.create_all(self.engine, tables=[uploaded_datasets_table], checkfirst=True)
        if self.engine.dialect.name == "postgresql":
            with self.engine.begin() as connection:
                connection.execute(text(f'CREATE SCHEMA IF NOT EXISTS "{self.upload_schema}"'))

    def list_datasets(self, user: UserContext) -> list[UploadedDatasetResponse]:
        query = select(uploaded_datasets_table).where(uploaded_datasets_table.c.is_active.is_(True))
        if user.role != "admin":
            query = query.where(uploaded_datasets_table.c.owner_user_id == user.id)

        with self.engine.connect() as connection:
            rows = connection.execute(query.order_by(uploaded_datasets_table.c.created_at.desc())).mappings().all()
        return [UploadedDatasetResponse(**dict(row)) for row in rows]

    def ingest_upload(self, user: UserContext, file_name: str, content: bytes, dataset_name: str | None = None) -> list[UploadedDatasetResponse]:
        self.user_service.require_role(
            user,
            {"admin", "analyst"},
            "You do not have permission to upload datasets.",
        )

        parsed_sheets = self._parse_sources(file_name, content)
        if not parsed_sheets:
            raise ApplicationError("Uploaded file is empty.", status_code=422)

        created_datasets: list[UploadedDatasetResponse] = []
        for sheet_name, rows in parsed_sheets:
            if not rows:
                continue

            headers = [self._sanitize_identifier(header, f"column_{index + 1}") for index, header in enumerate(rows[0].keys())]
            typed_rows = [{headers[index]: value for index, value in enumerate(row.values())} for row in rows]
            inferred_types = self._infer_column_types(typed_rows)

            dataset_id = str(uuid.uuid4())
            display_name = self._compose_dataset_name(file_name, dataset_name, sheet_name, len(parsed_sheets))
            base_name = self._sanitize_identifier(display_name, "dataset")
            table_name = f"{base_name}_{dataset_id.split('-')[0]}".lower()

            self._create_dataset_table(table_name, inferred_types)
            self._insert_rows(table_name, typed_rows)

            payload = {
                "id": dataset_id,
                "owner_user_id": user.id,
                "name": display_name,
                "table_schema": self.upload_schema,
                "table_name": table_name,
                "source_file_name": file_name,
                "row_count": len(typed_rows),
                "column_count": len(headers),
                "is_active": True,
            }
            with self.engine.begin() as connection:
                connection.execute(insert(uploaded_datasets_table).values(**payload))
                row = connection.execute(
                    select(uploaded_datasets_table).where(uploaded_datasets_table.c.id == dataset_id)
                ).mappings().one()

            self.logging_service.log_audit(
                user,
                "dataset_uploaded",
                {
                    "dataset_id": dataset_id,
                    "table_schema": self.upload_schema,
                    "table_name": table_name,
                    "rows": len(typed_rows),
                    "sheet_name": sheet_name,
                },
            )
            created_datasets.append(UploadedDatasetResponse(**dict(row)))

        if not created_datasets:
            raise ApplicationError("No non-empty sheets were found in the uploaded workbook.", status_code=422)
        return created_datasets

    def delete_dataset(self, user: UserContext, dataset_id: str) -> dict[str, str]:
        with self.engine.begin() as connection:
            row = connection.execute(
                select(uploaded_datasets_table).where(uploaded_datasets_table.c.id == dataset_id)
            ).mappings().first()
            if row is None:
                raise ApplicationError("Dataset not found.", status_code=404)
            if user.role != "admin" and row["owner_user_id"] != user.id:
                raise ApplicationError("You do not have permission to delete this dataset.", status_code=403)

            table = Table(row["table_name"], MetaData(), autoload_with=self.engine, schema=row["table_schema"])
            table.drop(connection, checkfirst=True)
            connection.execute(
                delete(uploaded_datasets_table).where(uploaded_datasets_table.c.id == dataset_id)
            )

        self.logging_service.log_audit(
            user,
            "dataset_deleted",
            {
                "dataset_id": dataset_id,
                "table_schema": row["table_schema"],
                "table_name": row["table_name"],
            },
        )
        return {"status": "deleted"}

    def _parse_sources(self, file_name: str, content: bytes) -> list[tuple[str, list[dict[str, Any]]]]:
        suffix = Path(file_name).suffix.lower()
        if suffix == ".csv":
            return [(Path(file_name).stem, self._parse_csv(content))]
        if suffix in {".xlsx", ".xlsm"}:
            return self._parse_xlsx(content)
        raise ApplicationError("Only CSV and XLSX files are supported.", status_code=422)

    def _parse_csv(self, content: bytes) -> list[dict[str, Any]]:
        text_content = content.decode("utf-8-sig")
        reader = csv.DictReader(io.StringIO(text_content))
        return [dict(row) for row in reader if any(value not in (None, "") for value in row.values())]

    def _parse_xlsx(self, content: bytes) -> list[tuple[str, list[dict[str, Any]]]]:
        workbook = load_workbook(io.BytesIO(content), read_only=True, data_only=True)
        parsed: list[tuple[str, list[dict[str, Any]]]] = []
        for sheet in workbook.worksheets:
            rows = list(sheet.iter_rows(values_only=True))
            if not rows:
                continue
            headers = [str(value).strip() if value is not None else f"column_{index + 1}" for index, value in enumerate(rows[0])]
            sheet_rows: list[dict[str, Any]] = []
            for row in rows[1:]:
                record = {headers[index]: row[index] for index in range(len(headers))}
                if any(value not in (None, "") for value in record.values()):
                    sheet_rows.append(record)
            if sheet_rows:
                parsed.append((sheet.title, sheet_rows))
        workbook.close()
        return parsed

    def _compose_dataset_name(self, file_name: str, dataset_name: str | None, sheet_name: str, sheet_count: int) -> str:
        base_name = dataset_name or Path(file_name).stem
        if sheet_count <= 1:
            return base_name
        return f"{base_name} - {sheet_name}"

    def _infer_column_types(self, rows: list[dict[str, Any]]) -> dict[str, Any]:
        inferred: dict[str, Any] = {}
        for column in rows[0].keys():
            values = [row[column] for row in rows if row[column] not in (None, "")]
            inferred[column] = self._infer_type(values)
        return inferred

    def _infer_type(self, values: list[Any]):
        if not values:
            return Text
        if all(self._is_bool(value) for value in values):
            return Boolean
        if all(self._is_int(value) for value in values):
            return Integer
        if all(self._is_float(value) for value in values):
            return Float
        if all(self._is_datetime(value) for value in values):
            return DateTime
        return Text

    def _create_dataset_table(self, table_name: str, inferred_types: dict[str, Any]) -> None:
        metadata = MetaData()
        table = Table(
            table_name,
            metadata,
            *[
                self._build_column(column_name, column_type)
                for column_name, column_type in inferred_types.items()
            ],
            schema=self.upload_schema,
        )
        metadata.create_all(self.engine, tables=[table], checkfirst=True)

    def _build_column(self, column_name: str, column_type):
        from sqlalchemy import Column

        if column_type is Integer:
            return Column(column_name, Integer)
        if column_type is Float:
            return Column(column_name, Float)
        if column_type is Boolean:
            return Column(column_name, Boolean)
        if column_type is DateTime:
            return Column(column_name, DateTime(timezone=False))
        return Column(column_name, Text)

    def _insert_rows(self, table_name: str, rows: list[dict[str, Any]]) -> None:
        metadata = MetaData()
        table = Table(table_name, metadata, autoload_with=self.engine, schema=self.upload_schema)
        prepared_rows = [self._normalize_row(row, table.columns.keys()) for row in rows]
        with self.engine.begin() as connection:
            for index in range(0, len(prepared_rows), 500):
                connection.execute(insert(table), prepared_rows[index : index + 500])

    def _normalize_row(self, row: dict[str, Any], column_names) -> dict[str, Any]:
        normalized = {}
        for column_name in column_names:
            value = row.get(column_name)
            normalized[column_name] = self._coerce_scalar(value)
        return normalized

    def _coerce_scalar(self, value: Any) -> Any:
        if value in ("", None):
            return None
        if self._is_bool(value):
            if isinstance(value, bool):
                return value
            return str(value).strip().lower() in {"true", "1", "yes", "y"}
        if self._is_int(value):
            return int(value)
        if self._is_float(value):
            return float(value)
        if self._is_datetime(value):
            if isinstance(value, datetime):
                return value
            return datetime.fromisoformat(str(value).strip())
        return str(value)

    def _sanitize_identifier(self, value: str | None, fallback: str) -> str:
        if not value:
            return fallback
        normalized = re.sub(r"[^a-zA-Z0-9_]+", "_", value.strip().lower()).strip("_")
        return normalized or fallback

    def _is_bool(self, value: Any) -> bool:
        if isinstance(value, bool):
            return True
        return str(value).strip().lower() in {"true", "false", "1", "0", "yes", "no", "y", "n"}

    def _is_int(self, value: Any) -> bool:
        if isinstance(value, bool):
            return False
        if isinstance(value, int):
            return True
        try:
            return str(int(str(value).strip())) == str(value).strip()
        except Exception:
            return False

    def _is_float(self, value: Any) -> bool:
        if self._is_int(value) or isinstance(value, bool):
            return True
        try:
            float(str(value).strip())
            return True
        except Exception:
            return False

    def _is_datetime(self, value: Any) -> bool:
        if isinstance(value, datetime):
            return True
        try:
            datetime.fromisoformat(str(value).strip())
            return True
        except Exception:
            return False
