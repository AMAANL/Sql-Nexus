from typing import Any

from sqlalchemy.engine import Connection, Engine
from sqlalchemy.sql import Select

from models.schema import QueryDebugRepresentation, RiskAnalysisResponse


class QueryRiskAnalyzer:
    def __init__(self, engine: Engine) -> None:
        self.engine = engine

    def analyze(
        self,
        connection: Connection,
        statement: Select,
        params: dict[str, Any],
        debug: QueryDebugRepresentation,
        table_column_counts: dict[str, int] | None = None,
    ) -> RiskAnalysisResponse:
        compiled = statement.compile(connection, compile_kwargs={"render_postcompile": True})
        
        if self.engine.dialect.name == "sqlite":
            reasons = ["SQLite query execution plan check bypassed."]
            reasons.extend(self._shape_safeguards(debug, [], len(debug.joins.join_conditions), table_column_counts or {}))
            return RiskAnalysisResponse(
                risk_level="LOW",
                reasons=list(dict.fromkeys(reasons)),
                estimated_cost=1.0,
                estimated_rows=10,
                scan_types=["SQLite Scan"],
                join_count=len(debug.joins.join_conditions),
            )

        explain_sql = f"EXPLAIN (FORMAT JSON) {compiled}"
        explain_payload = connection.exec_driver_sql(explain_sql, params).scalar_one()
        plan_wrapper = explain_payload[0]
        plan = plan_wrapper["Plan"]

        scan_types = sorted(self._collect_scan_types(plan))
        join_count = self._count_joins(plan)
        estimated_cost = float(plan_wrapper.get("Total Cost", plan.get("Total Cost", 0.0)))
        estimated_rows = int(plan.get("Plan Rows", 0))

        reasons: list[str] = []
        if estimated_cost >= 10000:
            reasons.append("Execution plan cost is high.")
        if estimated_rows >= 100000:
            reasons.append("Estimated row count is high.")
        if any(scan == "Seq Scan" for scan in scan_types) and estimated_rows >= 10000:
            reasons.append("Sequential scan detected on a large result set.")
        if join_count >= 3 and not debug.filters:
            reasons.append("Multiple joins detected without filters.")
        if {"Index Scan", "Index Only Scan"} & set(scan_types) and estimated_rows < 5000 and estimated_cost < 2000:
            reasons.append("Indexed access paths and low estimated rows detected.")

        reasons.extend(self._shape_safeguards(debug, scan_types, join_count, table_column_counts or {}))
        reasons = list(dict.fromkeys(reasons))

        risk_level = self._classify_risk(estimated_cost, estimated_rows, scan_types, join_count, debug)
        if not reasons:
            reasons.append("Execution plan appears within normal operating thresholds.")

        return RiskAnalysisResponse(
            risk_level=risk_level,
            reasons=reasons,
            estimated_cost=estimated_cost,
            estimated_rows=estimated_rows,
            scan_types=scan_types,
            join_count=join_count,
        )

    def _classify_risk(
        self,
        estimated_cost: float,
        estimated_rows: int,
        scan_types: list[str],
        join_count: int,
        debug: QueryDebugRepresentation,
    ):
        if estimated_cost >= 10000 or (estimated_rows >= 100000 and "Seq Scan" in scan_types):
            return "HIGH"
        if join_count >= 3 and not debug.filters:
            return "HIGH"
        if {"Index Scan", "Index Only Scan"} & set(scan_types) and estimated_rows < 5000 and estimated_cost < 2000:
            return "LOW"
        if estimated_cost >= 3000 or estimated_rows >= 20000 or join_count >= 2:
            return "MEDIUM"
        return "LOW"

    def _collect_scan_types(self, plan: dict[str, Any]) -> set[str]:
        node_type = plan.get("Node Type")
        scans = {node_type} if node_type and "Scan" in node_type else set()
        for child in plan.get("Plans", []):
            scans |= self._collect_scan_types(child)
        return scans

    def _count_joins(self, plan: dict[str, Any]) -> int:
        count = 1 if "Join" in str(plan.get("Node Type", "")) else 0
        for child in plan.get("Plans", []):
            count += self._count_joins(child)
        return count

    def _shape_safeguards(
        self,
        debug: QueryDebugRepresentation,
        scan_types: list[str],
        join_count: int,
        table_column_counts: dict[str, int],
    ) -> list[str]:
        reasons: list[str] = []
        if debug.limit <= 0:
            reasons.append("Query has no effective LIMIT safeguard.")
        if not debug.filters:
            reasons.append("Missing filters may cause broader scans.")
        if join_count >= 3 and not debug.filters:
            reasons.append("Large join graph is being executed without filter conditions.")
        if debug.aggregations and not debug.group_by and len(debug.select_fields) > 0:
            reasons.append("Aggregation with raw columns requires GROUP BY.")
        base_column_count = table_column_counts.get(debug.base_table, 0)
        if base_column_count and len(debug.select_fields) >= base_column_count and not debug.aggregations:
            reasons.append("Wide projection detected across all visible columns; avoid SELECT * style reports.")
        if "Seq Scan" in scan_types:
            reasons.append("Execution plan includes a sequential scan.")
        return reasons
