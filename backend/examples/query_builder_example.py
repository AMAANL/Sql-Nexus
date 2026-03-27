import sys
from pathlib import Path

from sqlalchemy import Column, Integer, MetaData, String, Table, create_engine

sys.path.append(str(Path(__file__).resolve().parents[1]))

from models.schema import (
    AggregationField,
    ColumnMetadata,
    FilterCondition,
    ForeignKeyMetadata,
    QueryRequest,
    SchemaResponse,
    SelectedField,
    TableMetadata,
)
from services.query_builder import QueryBuilderService


def build_example_schema() -> SchemaResponse:
    return SchemaResponse(
        tables=[
            TableMetadata(
                table_schema="main",
                table_name="customers",
                columns=[
                    ColumnMetadata(
                        table_schema="main",
                        table_name="customers",
                        column_name="id",
                        data_type="integer",
                        udt_name="int4",
                        is_nullable=False,
                        ordinal_position=1,
                        is_indexed=True,
                    ),
                    ColumnMetadata(
                        table_schema="main",
                        table_name="customers",
                        column_name="name",
                        data_type="text",
                        udt_name="text",
                        is_nullable=False,
                        ordinal_position=2,
                        is_indexed=False,
                    ),
                ],
            ),
            TableMetadata(
                table_schema="main",
                table_name="orders",
                columns=[
                    ColumnMetadata(
                        table_schema="main",
                        table_name="orders",
                        column_name="id",
                        data_type="integer",
                        udt_name="int4",
                        is_nullable=False,
                        ordinal_position=1,
                        is_indexed=True,
                    ),
                    ColumnMetadata(
                        table_schema="main",
                        table_name="orders",
                        column_name="customer_id",
                        data_type="integer",
                        udt_name="int4",
                        is_nullable=False,
                        ordinal_position=2,
                        is_indexed=True,
                    ),
                    ColumnMetadata(
                        table_schema="main",
                        table_name="orders",
                        column_name="amount",
                        data_type="numeric",
                        udt_name="numeric",
                        is_nullable=False,
                        ordinal_position=3,
                        is_indexed=False,
                    ),
                ],
            ),
        ],
        foreign_keys=[
            ForeignKeyMetadata(
                source_schema="main",
                source_table="orders",
                source_column="customer_id",
                target_schema="main",
                target_table="customers",
                target_column="id",
                constraint_name="fk_orders_customer",
                source_indexed=True,
                target_indexed=True,
            )
        ],
    )


def main() -> None:
    engine = create_engine("sqlite:///:memory:", future=True)
    metadata = MetaData()
    Table("customers", metadata, Column("id", Integer, primary_key=True), Column("name", String), schema="main")
    Table(
        "orders",
        metadata,
        Column("id", Integer, primary_key=True),
        Column("customer_id", Integer),
        Column("amount", Integer),
        schema="main",
    )
    metadata.create_all(engine)

    builder = QueryBuilderService(engine, build_example_schema())
    request = QueryRequest(
        base_table="main.orders",
        selected_fields=[SelectedField(table="main.customers", column="name", alias="customer_name")],
        aggregations=[AggregationField(table="main.orders", column="amount", function="sum", alias="total_amount")],
        group_by=[SelectedField(table="main.customers", column="name")],
        filters=[FilterCondition(table="main.orders", column="amount", operator="gt", value=100)],
        page=1,
        page_size=50,
    )

    built_query = builder.build(request)
    compiled = built_query.statement.compile(engine, compile_kwargs={"render_postcompile": True})
    print("SQL:")
    print(compiled)
    print("Params:")
    print(dict(compiled.params))
    print("Debug:")
    print(built_query.debug.model_dump())


if __name__ == "__main__":
    main()
