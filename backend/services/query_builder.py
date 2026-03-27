from collections import OrderedDict
from dataclasses import dataclass

from sqlalchemy import MetaData, Table, and_, bindparam, func, or_, select
from sqlalchemy.engine import Engine
from sqlalchemy.sql import Select
from sqlalchemy.sql.elements import ClauseElement

from core.config import get_settings
from models.schema import (
    AggregationField,
    BuiltQueryResponse,
    DebugFieldRef,
    DebugFilterNode,
    FilterCondition,
    QueryDebugRepresentation,
    QueryRequest,
    SelectedField,
    SortField,
)
from services.relationship_graph import RelationshipGraph, TableRef
from services.validation_service import QueryValidationService


@dataclass
class QueryAST:
    base_table: str
    select_fields: list[SelectedField]
    joins: list[str]
    filters: list[FilterCondition]
    aggregations: list[AggregationField]
    group_by: list[SelectedField]
    order_by: list[SortField]
    limit: int
    offset: int


@dataclass
class BuiltQuery:
    ast: QueryAST
    statement: Select
    debug: QueryDebugRepresentation


class QueryBuilderService:
    def __init__(self, engine: Engine, schema) -> None:
        self.engine = engine
        self.schema = schema
        self.validator = QueryValidationService(schema)
        self.graph = RelationshipGraph(schema)
        self.metadata = MetaData()
        self.tables = {
            f"{table.table_schema}.{table.table_name}": Table(
                table.table_name,
                self.metadata,
                schema=table.table_schema,
                autoload_with=self.engine,
            )
            for table in schema.tables
        }

    def build(self, request: QueryRequest) -> BuiltQuery:
        self.validator.validate(request)
        ast = self._build_ast(request)
        join_plan = self._build_join_plan(ast)
        statement = self._build_statement(ast, join_plan)
        debug = self._build_debug_representation(ast, join_plan)
        return BuiltQuery(ast=ast, statement=statement, debug=debug)

    def serialize(self, built_query: BuiltQuery, risk) -> BuiltQueryResponse:
        compiled = built_query.statement.compile(
            self.engine,
            compile_kwargs={"render_postcompile": True},
        )
        return BuiltQueryResponse(
            sql=str(compiled),
            params=dict(compiled.params),
            debug=built_query.debug,
            risk=risk,
        )

    def _build_ast(self, request: QueryRequest) -> QueryAST:
        settings = get_settings()
        base_table = self.validator.resolve_table_key(request.base_table)
        limit = min(request.limit or settings.default_query_limit, settings.max_query_limit)

        referenced_tables = OrderedDict({base_table: True})
        for collection in (request.selected_fields, request.group_by, request.order_by):
            for item in collection:
                referenced_tables[self.validator.resolve_table_key(item.table)] = True
        for aggregation in request.aggregations:
            referenced_tables[self.validator.resolve_table_key(aggregation.table)] = True
        for filter_condition in request.filters:
            referenced_tables[self.validator.resolve_table_key(filter_condition.table)] = True

        return QueryAST(
            base_table=base_table,
            select_fields=[
                SelectedField(
                    table=self.validator.resolve_table_key(field.table),
                    column=field.column,
                    alias=field.alias,
                )
                for field in request.selected_fields
            ],
            joins=[table for table in referenced_tables if table != base_table],
            filters=[
                FilterCondition(
                    table=self.validator.resolve_table_key(item.table),
                    column=item.column,
                    operator=item.operator,
                    value=item.value,
                    logical=item.logical,
                )
                for item in request.filters
            ],
            aggregations=[
                AggregationField(
                    table=self.validator.resolve_table_key(item.table),
                    column=item.column,
                    function=item.function,
                    alias=item.alias,
                )
                for item in request.aggregations
            ],
            group_by=[
                SelectedField(
                    table=self.validator.resolve_table_key(field.table),
                    column=field.column,
                    alias=field.alias,
                )
                for field in request.group_by
            ],
            order_by=[
                SortField(
                    table=self.validator.resolve_table_key(sort.table),
                    column=sort.column,
                    direction=sort.direction,
                )
                for sort in request.order_by
            ],
            limit=limit,
            offset=request.offset,
        )

    def _build_join_plan(self, ast: QueryAST):
        base_table = self._table_ref_from_key(ast.base_table)
        targets = [self._table_ref_from_key(table_key) for table_key in ast.joins]
        return self.graph.build_join_plan(base_table, targets)

    def _build_statement(self, ast: QueryAST, join_plan) -> Select:
        from_clause = self._build_from_clause(ast.base_table, join_plan)
        select_clauses = self._build_select_clauses(ast.select_fields, ast.aggregations)
        statement = select(*select_clauses).select_from(from_clause)

        filter_expression = self._build_filter_expression(ast.filters)
        if filter_expression is not None:
            statement = statement.where(filter_expression)

        if ast.group_by:
            statement = statement.group_by(*[self._column_ref(item.table, item.column) for item in ast.group_by])

        if ast.order_by:
            statement = statement.order_by(*[self._build_order(item) for item in ast.order_by])

        return statement.limit(ast.limit).offset(ast.offset)

    def _build_from_clause(self, base_table_key: str, join_plan) -> ClauseElement:
        from_clause: ClauseElement = self.tables[base_table_key]
        joined = {base_table_key}

        for condition in join_plan.join_conditions:
            if condition.right_table in joined:
                continue

            left_table = self.tables[condition.left_table]
            right_table = self.tables[condition.right_table]
            from_clause = from_clause.join(
                right_table,
                left_table.c[condition.left_column] == right_table.c[condition.right_column],
            )
            joined.add(condition.right_table)

        return from_clause

    def _build_select_clauses(self, fields: list[SelectedField], aggregations: list[AggregationField]):
        field_clauses = [self._build_projection(field) for field in fields]
        aggregation_clauses = [self._build_aggregation(aggregation) for aggregation in aggregations]
        return [*field_clauses, *aggregation_clauses]

    def _build_projection(self, item: SelectedField):
        column = self._column_ref(item.table, item.column)
        return column.label(item.alias or f"{item.table}.{item.column}")

    def _build_aggregation(self, item: AggregationField):
        column = self._column_ref(item.table, item.column)
        aggregate_map = {
            "sum": func.sum,
            "count": func.count,
            "avg": func.avg,
        }
        return aggregate_map[item.function](column).label(item.alias)

    def _build_order(self, item: SortField):
        column = self._column_ref(item.table, item.column)
        return column.asc() if item.direction == "asc" else column.desc()

    def _build_filter_expression(self, filters: list[FilterCondition]):
        if not filters:
            return None

        expressions = [self._condition_to_expression(index, condition) for index, condition in enumerate(filters)]
        combined = expressions[0]
        for index, expression in enumerate(expressions[1:], start=1):
            logical = filters[index].logical
            combined = and_(combined, expression) if logical == "AND" else or_(combined, expression)
        return combined

    def _condition_to_expression(self, index: int, condition: FilterCondition):
        column = self._column_ref(condition.table, condition.column)
        bind_name = f"filter_{index}"

        if condition.operator == "eq":
            return column == bindparam(bind_name, condition.value)
        if condition.operator == "neq":
            return column != bindparam(bind_name, condition.value)
        if condition.operator == "gt":
            return column > bindparam(bind_name, condition.value)
        if condition.operator == "gte":
            return column >= bindparam(bind_name, condition.value)
        if condition.operator == "lt":
            return column < bindparam(bind_name, condition.value)
        if condition.operator == "lte":
            return column <= bindparam(bind_name, condition.value)
        if condition.operator == "contains":
            return column.ilike(bindparam(bind_name, f"%{condition.value}%"))
        if condition.operator == "starts_with":
            return column.ilike(bindparam(bind_name, f"{condition.value}%"))
        if condition.operator == "ends_with":
            return column.ilike(bindparam(bind_name, f"%{condition.value}"))
        if condition.operator == "in":
            return column.in_(bindparam(bind_name, condition.value, expanding=True))
        if condition.operator == "is_null":
            return column.is_(None)
        return column.is_not(None)

    def _column_ref(self, table_name: str, column_name: str):
        return self.tables[table_name].c[column_name]

    def _table_ref_from_key(self, key: str) -> TableRef:
        schema, table = key.split(".", maxsplit=1)
        return TableRef(schema=schema, table=table)

    def _build_debug_representation(self, ast: QueryAST, join_plan) -> QueryDebugRepresentation:
        return QueryDebugRepresentation(
            base_table=ast.base_table,
            select_fields=[
                DebugFieldRef(table=item.table, column=item.column, alias=item.alias)
                for item in ast.select_fields
            ],
            joins=join_plan,
            filters=[
                DebugFilterNode(
                    logical=item.logical if index > 0 else None,
                    table=item.table,
                    column=item.column,
                    operator=item.operator,
                    value=item.value,
                )
                for index, item in enumerate(ast.filters)
            ],
            aggregations=ast.aggregations,
            group_by=[
                DebugFieldRef(table=item.table, column=item.column, alias=item.alias)
                for item in ast.group_by
            ],
            order_by=ast.order_by,
            limit=ast.limit,
            offset=ast.offset,
        )
