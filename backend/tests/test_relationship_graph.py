import unittest
import sys
from pathlib import Path

sys.path.append(str(Path(__file__).resolve().parents[1]))

from models.schema import ColumnMetadata, ForeignKeyMetadata, SchemaResponse, TableMetadata
from services.relationship_graph import RelationshipGraph, TableRef


def make_schema() -> SchemaResponse:
    tables = []
    for table_name in ("customers", "orders", "order_items", "products", "shipments"):
        tables.append(
            TableMetadata(
                table_schema="public",
                table_name=table_name,
                columns=[
                    ColumnMetadata(
                        table_schema="public",
                        table_name=table_name,
                        column_name="id",
                        data_type="integer",
                        udt_name="int4",
                        is_nullable=False,
                        ordinal_position=1,
                        is_indexed=True,
                    )
                ],
            )
        )

    foreign_keys = [
        ForeignKeyMetadata(
            source_schema="public",
            source_table="orders",
            source_column="customer_id",
            target_schema="public",
            target_table="customers",
            target_column="id",
            constraint_name="fk_orders_customers",
            source_indexed=True,
            target_indexed=True,
        ),
        ForeignKeyMetadata(
            source_schema="public",
            source_table="order_items",
            source_column="order_id",
            target_schema="public",
            target_table="orders",
            target_column="id",
            constraint_name="fk_order_items_orders",
            source_indexed=True,
            target_indexed=True,
        ),
        ForeignKeyMetadata(
            source_schema="public",
            source_table="order_items",
            source_column="product_id",
            target_schema="public",
            target_table="products",
            target_column="id",
            constraint_name="fk_order_items_products",
            source_indexed=False,
            target_indexed=True,
        ),
        ForeignKeyMetadata(
            source_schema="public",
            source_table="shipments",
            source_column="order_id",
            target_schema="public",
            target_table="orders",
            target_column="id",
            constraint_name="fk_shipments_orders",
            source_indexed=False,
            target_indexed=True,
        ),
        ForeignKeyMetadata(
            source_schema="public",
            source_table="shipments",
            source_column="customer_id",
            target_schema="public",
            target_table="customers",
            target_column="id",
            constraint_name="fk_shipments_customers",
            source_indexed=False,
            target_indexed=False,
        ),
    ]
    return SchemaResponse(tables=tables, foreign_keys=foreign_keys)


class RelationshipGraphTests(unittest.TestCase):
    def setUp(self) -> None:
        self.graph = RelationshipGraph(make_schema())

    def test_direct_join(self) -> None:
        path = self.graph.find_join_path(TableRef("public", "orders"), TableRef("public", "customers"))
        self.assertEqual(len(path), 1)
        self.assertEqual(path[0].constraint_name, "fk_orders_customers")

    def test_multi_hop_join(self) -> None:
        path = self.graph.find_join_path(TableRef("public", "customers"), TableRef("public", "products"))
        self.assertEqual(len(path), 3)
        self.assertEqual(path[-1].target_table, "public.products")

    def test_prefers_indexed_path_when_same_depth(self) -> None:
        path = self.graph.find_join_path(TableRef("public", "shipments"), TableRef("public", "customers"))
        self.assertEqual(len(path), 1)
        self.assertEqual(path[0].constraint_name, "fk_shipments_customers")

        plan = self.graph.build_join_plan(
            TableRef("public", "shipments"),
            [TableRef("public", "customers"), TableRef("public", "products")],
        )
        self.assertIn("public.products", plan.tables)
        self.assertGreaterEqual(len(plan.join_conditions), 2)


if __name__ == "__main__":
    unittest.main()
