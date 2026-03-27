import unittest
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
from utils.errors import ApplicationError


def build_schema() -> SchemaResponse:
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


class QueryBuilderTests(unittest.TestCase):
    def setUp(self) -> None:
        self.engine = create_engine("sqlite:///:memory:", future=True)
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
        metadata.create_all(self.engine)
        self.builder = QueryBuilderService(self.engine, build_schema())

    def test_builds_parameterized_query(self) -> None:
        request = QueryRequest(
            base_table="main.orders",
            selected_fields=[SelectedField(table="main.customers", column="name", alias="customer_name")],
            aggregations=[AggregationField(table="main.orders", column="amount", function="sum", alias="total_amount")],
            group_by=[SelectedField(table="main.customers", column="name")],
            filters=[FilterCondition(table="main.orders", column="amount", operator="gt", value=50)],
        )

        built = self.builder.build(request)
        compiled = built.statement.compile(self.engine, compile_kwargs={"render_postcompile": True})

        self.assertIn("sum", str(compiled).lower())
        self.assertIn("customer_name", str(compiled))
        self.assertIn("filter_0", compiled.params)
        self.assertEqual(compiled.params["filter_0"], 50)
        self.assertEqual(built.debug.base_table, "main.orders")

    def test_rejects_missing_group_by(self) -> None:
        request = QueryRequest(
            base_table="main.orders",
            selected_fields=[SelectedField(table="main.customers", column="name")],
            aggregations=[AggregationField(table="main.orders", column="amount", function="sum", alias="total_amount")],
        )

        with self.assertRaises(ApplicationError):
            self.builder.build(request)


if __name__ == "__main__":
    unittest.main()
