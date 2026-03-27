import unittest
import sys
from pathlib import Path

from sqlalchemy import create_engine

sys.path.append(str(Path(__file__).resolve().parents[1]))

from models.schema import JoinPlanDebug, QueryDebugRepresentation, RiskAnalysisResponse
from services.risk_analyzer import QueryRiskAnalyzer


class RiskAnalyzerTests(unittest.TestCase):
    def test_classifies_low_risk_from_indexed_shape(self) -> None:
        analyzer = QueryRiskAnalyzer(create_engine("sqlite:///:memory:"))
        debug = QueryDebugRepresentation(
            base_table="public.orders",
            select_fields=[],
            joins=JoinPlanDebug(tables=["public.orders"], join_order=["public.orders"], join_conditions=[]),
            filters=[],
            aggregations=[],
            group_by=[],
            order_by=[],
            limit=100,
            offset=0,
        )
        risk = analyzer._classify_risk(1000, 1000, ["Index Scan"], 0, debug)
        self.assertEqual(risk, "LOW")

    def test_classifies_high_risk_for_large_seq_scan(self) -> None:
        analyzer = QueryRiskAnalyzer(create_engine("sqlite:///:memory:"))
        debug = QueryDebugRepresentation(
            base_table="public.orders",
            select_fields=[],
            joins=JoinPlanDebug(tables=["public.orders"], join_order=["public.orders"], join_conditions=[]),
            filters=[],
            aggregations=[],
            group_by=[],
            order_by=[],
            limit=100,
            offset=0,
        )
        risk = analyzer._classify_risk(15000, 200000, ["Seq Scan"], 1, debug)
        self.assertEqual(risk, "HIGH")


if __name__ == "__main__":
    unittest.main()
