from dataclasses import dataclass

from models.schema import AggregationField, FilterCondition, QueryRequest, SchemaResponse, SelectedField
from utils.errors import ApplicationError


NUMERIC_TYPES = {
    "smallint",
    "integer",
    "bigint",
    "numeric",
    "decimal",
    "real",
    "double precision",
    "int2",
    "int4",
    "int8",
    "float4",
    "float8",
}
TEXT_TYPES = {"text", "varchar", "character varying", "char", "bpchar", "uuid"}
BOOLEAN_TYPES = {"boolean", "bool"}


@dataclass
class ValidationContext:
    schema: SchemaResponse
    table_lookup: dict[str, dict[str, object]]
    column_lookup: dict[str, dict[str, object]]


class QueryValidationService:
    def __init__(self, schema: SchemaResponse) -> None:
        self.schema = schema
        self.context = self._build_context(schema)

    def validate(self, request: QueryRequest) -> None:
        base_table = self.resolve_table_key(request.base_table)

        referenced_non_aggregated = [
            *request.selected_fields,
            *request.group_by,
        ]
        for field in referenced_non_aggregated:
            self.assert_column_exists(field.table, field.column)

        for aggregation in request.aggregations:
            self.assert_column_exists(aggregation.table, aggregation.column)
            self._validate_aggregation(aggregation)

        for filter_condition in request.filters:
            self.assert_column_exists(filter_condition.table, filter_condition.column)
            self._validate_filter(filter_condition)

        for sort in request.order_by:
            self.assert_column_exists(sort.table, sort.column)

        self._validate_group_by_consistency(request)
        self._validate_conflicting_query_shape(request, base_table)

    def resolve_table_key(self, table_name: str) -> str:
        if table_name in self.context.table_lookup:
            return table_name

        matches = [key for key in self.context.table_lookup if key.endswith(f".{table_name}")]
        if len(matches) == 1:
            return matches[0]
        if not matches:
            raise ApplicationError("Table does not exist.", status_code=404)
        raise ApplicationError(
            "Table name is ambiguous. Use schema-qualified table name.",
            status_code=422,
        )

    def assert_column_exists(self, table_name: str, column_name: str) -> None:
        table_key = self.resolve_table_key(table_name)
        column_map = self.context.column_lookup[table_key]
        if column_name not in column_map:
            raise ApplicationError("Column does not exist.", status_code=404)

    def column_metadata(self, table_name: str, column_name: str):
        table_key = self.resolve_table_key(table_name)
        return self.context.column_lookup[table_key][column_name]

    def _validate_aggregation(self, aggregation: AggregationField) -> None:
        column = self.column_metadata(aggregation.table, aggregation.column)
        column_type = {column.data_type.lower(), column.udt_name.lower()}
        if aggregation.function in {"sum", "avg"} and not (column_type & NUMERIC_TYPES):
            raise ApplicationError("Invalid aggregation usage.", status_code=422)

    def _validate_filter(self, filter_condition: FilterCondition) -> None:
        column = self.column_metadata(filter_condition.table, filter_condition.column)
        column_types = {column.data_type.lower(), column.udt_name.lower()}
        value = filter_condition.value

        if filter_condition.operator in {"is_null", "not_null"}:
            return
        if value is None:
            raise ApplicationError("Filter value is required for the selected operator.", status_code=422)

        if filter_condition.operator == "in" and not isinstance(value, list):
            raise ApplicationError("The 'in' operator requires a list value.", status_code=422)

        scalar_value = value[0] if isinstance(value, list) and value else value
        if scalar_value is None:
            return

        if column_types & NUMERIC_TYPES and not isinstance(scalar_value, (int, float)):
            raise ApplicationError("Invalid data type for numeric filter.", status_code=422)
        if column_types & BOOLEAN_TYPES and not isinstance(scalar_value, bool):
            raise ApplicationError("Invalid data type for boolean filter.", status_code=422)
        if filter_condition.operator in {"contains", "starts_with", "ends_with"} and not (column_types & TEXT_TYPES):
            raise ApplicationError("String operators require a text column.", status_code=422)

    def _validate_group_by_consistency(self, request: QueryRequest) -> None:
        if not request.aggregations:
            return

        group_by_set = {
            (self.resolve_table_key(field.table), field.column)
            for field in request.group_by
        }
        missing = []
        for field in request.selected_fields:
            normalized = (self.resolve_table_key(field.table), field.column)
            if normalized not in group_by_set:
                missing.append(f"{normalized[0]}.{normalized[1]}")

        if missing:
            raise ApplicationError(
                f"Missing GROUP BY fields for non-aggregated selections: {', '.join(missing)}",
                status_code=422,
            )

    def _validate_conflicting_query_shape(self, request: QueryRequest, base_table: str) -> None:
        if not request.selected_fields and not request.aggregations:
            raise ApplicationError("Query must include selected fields or aggregations.", status_code=422)
        if request.limit is not None and request.limit <= 0:
            raise ApplicationError("Limit must be greater than zero.", status_code=422)
        if request.offset < 0:
            raise ApplicationError("Offset cannot be negative.", status_code=422)
        self.resolve_table_key(base_table)

    def _build_context(self, schema: SchemaResponse) -> ValidationContext:
        table_lookup: dict[str, dict[str, object]] = {}
        column_lookup: dict[str, dict[str, object]] = {}
        for table in schema.tables:
            table_key = f"{table.table_schema}.{table.table_name}"
            table_lookup[table_key] = {"table": table}
            column_lookup[table_key] = {column.column_name: column for column in table.columns}
        return ValidationContext(schema=schema, table_lookup=table_lookup, column_lookup=column_lookup)
