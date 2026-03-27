from collections import defaultdict, deque
from dataclasses import dataclass

from models.schema import ForeignKeyMetadata, JoinConditionDebug, JoinPlanDebug, SchemaResponse
from utils.errors import ApplicationError


@dataclass(frozen=True)
class TableRef:
    schema: str
    table: str

    @property
    def fqtn(self) -> str:
        return f"{self.schema}.{self.table}"


@dataclass(frozen=True)
class GraphEdge:
    source_table: str
    target_table: str
    source_column: str
    target_column: str
    constraint_name: str
    indexed_preference: bool

    @property
    def score(self) -> int:
        return 0 if self.indexed_preference else 1


class RelationshipGraph:
    def __init__(self, schema: SchemaResponse) -> None:
        self._adjacency: dict[str, list[GraphEdge]] = defaultdict(list)
        self._tables = {f"{table.table_schema}.{table.table_name}" for table in schema.tables}

        for fk in schema.foreign_keys:
            source_table = f"{fk.source_schema}.{fk.source_table}"
            target_table = f"{fk.target_schema}.{fk.target_table}"

            forward = GraphEdge(
                source_table=source_table,
                target_table=target_table,
                source_column=fk.source_column,
                target_column=fk.target_column,
                constraint_name=fk.constraint_name,
                indexed_preference=fk.source_indexed or fk.target_indexed,
            )
            reverse = GraphEdge(
                source_table=target_table,
                target_table=source_table,
                source_column=fk.target_column,
                target_column=fk.source_column,
                constraint_name=fk.constraint_name,
                indexed_preference=fk.source_indexed or fk.target_indexed,
            )
            self._adjacency[source_table].append(forward)
            self._adjacency[target_table].append(reverse)

    def find_join_path(self, start: TableRef, goal: TableRef) -> list[GraphEdge]:
        start_key = start.fqtn
        goal_key = goal.fqtn
        if start_key == goal_key:
            return []
        if start_key not in self._tables or goal_key not in self._tables:
            raise ApplicationError("Join path not found: one or more tables do not exist.", status_code=404)

        queue: deque[tuple[str, list[GraphEdge], int]] = deque([(start_key, [], 0)])
        best_seen: dict[str, tuple[int, int]] = {start_key: (0, 0)}
        candidate_paths: list[list[GraphEdge]] = []

        while queue:
            current_table, path, indexed_penalty = queue.popleft()
            current_depth = len(path)

            if candidate_paths and current_depth > len(candidate_paths[0]):
                continue

            for edge in self._adjacency.get(current_table, []):
                next_table = edge.target_table
                next_path = [*path, edge]
                next_depth = len(next_path)
                next_penalty = indexed_penalty + edge.score

                if next_table == goal_key:
                    candidate_paths.append(next_path)
                    continue

                previous = best_seen.get(next_table)
                state = (next_depth, next_penalty)
                if previous is not None and previous <= state:
                    continue

                best_seen[next_table] = state
                queue.append((next_table, next_path, next_penalty))

        if not candidate_paths:
            raise ApplicationError(
                f"Join path not found between {start_key} and {goal_key}.",
                status_code=422,
            )

        candidate_paths.sort(key=lambda path: (len(path), sum(edge.score for edge in path)))
        return candidate_paths[0]

    def build_join_plan(self, start: TableRef, targets: list[TableRef]) -> JoinPlanDebug:
        join_order = [start.fqtn]
        seen_tables = {start.fqtn}
        seen_conditions: set[tuple[str, str, str]] = set()
        conditions: list[JoinConditionDebug] = []

        for target in targets:
            path = self.find_join_path(start, target)
            for edge in path:
                if edge.target_table not in seen_tables:
                    seen_tables.add(edge.target_table)
                    join_order.append(edge.target_table)

                signature = (edge.source_table, edge.target_table, edge.constraint_name)
                if signature in seen_conditions:
                    continue

                seen_conditions.add(signature)
                conditions.append(
                    JoinConditionDebug(
                        left_table=edge.source_table,
                        left_column=edge.source_column,
                        right_table=edge.target_table,
                        right_column=edge.target_column,
                        constraint_name=edge.constraint_name,
                        indexed_preference=edge.indexed_preference,
                    )
                )

        return JoinPlanDebug(
            tables=join_order,
            join_order=join_order,
            join_conditions=conditions,
        )


EXAMPLE_SCHEMA = {
    "tables": [
        "public.orders",
        "public.customers",
        "public.order_items",
        "public.products",
    ],
    "relationships": [
        "public.orders.customer_id -> public.customers.id",
        "public.order_items.order_id -> public.orders.id",
        "public.order_items.product_id -> public.products.id",
    ],
}
