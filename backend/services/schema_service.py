from collections import defaultdict
from sqlalchemy import text
from core.database import get_engine
from models.schema import (
    ColumnMetadata,
    ForeignKeyMetadata,
    SchemaResponse,
    TableMetadata,
)

EXCLUDED_TABLES = {
    "report_templates",
    "users",
    "report_jobs",
    "query_history",
    "audit_logs",
    "uploaded_datasets",
}

class SchemaService:
    def get_schema(self) -> SchemaResponse:
        engine = get_engine()
        dialect = engine.dialect.name

        if dialect == "postgresql":
            return self._get_postgresql_schema(engine)
        elif dialect == "sqlite":
            return self._get_sqlite_schema(engine)
        else:
            raise Exception(f"Unsupported database dialect: {dialect}")

    def _get_sqlite_schema(self, engine) -> SchemaResponse:
        tables = []
        foreign_keys = []
        
        with engine.connect() as conn:
            # 1. Get all tables
            table_names_query = text("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")
            table_names = [row[0] for row in conn.execute(table_names_query)]
            
            for table_name in table_names:
                if table_name in EXCLUDED_TABLES:
                    continue
                
                # 2. Get columns for each table
                columns = []
                # pragma_table_info returns: cid, name, type, notnull, dflt_value, pk
                columns_info = conn.execute(text(f"PRAGMA table_info('{table_name}')"))
                for col in columns_info:
                    columns.append(ColumnMetadata(
                        table_schema="main",
                        table_name=table_name,
                        column_name=col[1],
                        data_type=col[2],
                        udt_name=col[2].lower(),
                        is_nullable=not bool(col[3]),
                        ordinal_position=col[0] + 1,
                        is_indexed=bool(col[5])  # Primary keys are indexed
                    ))
                
                tables.append(TableMetadata(
                    table_schema="main",
                    table_name=table_name,
                    columns=columns
                ))
                
                # 3. Get foreign keys
                # pragma_foreign_key_list returns: id, seq, table, from, to, on_update, on_delete, match
                fk_info = conn.execute(text(f"PRAGMA foreign_key_list('{table_name}')"))
                for fk in fk_info:
                    foreign_keys.append(ForeignKeyMetadata(
                        source_schema="main",
                        source_table=table_name,
                        source_column=fk[3],
                        target_schema="main",
                        target_table=fk[2],
                        target_column=fk[4],
                        constraint_name=f"fk_{table_name}_{fk[2]}",
                        source_indexed=True,
                        target_indexed=True
                    ))
                    
        return SchemaResponse(tables=tables, foreign_keys=foreign_keys)

    def _get_postgresql_schema(self, engine) -> SchemaResponse:
        columns_query = text(
            """
            WITH indexed_columns AS (
                SELECT
                    ns.nspname AS table_schema,
                    tbl.relname AS table_name,
                    attr.attname AS column_name,
                    TRUE AS is_indexed
                FROM pg_class tbl
                JOIN pg_namespace ns ON ns.oid = tbl.relnamespace
                JOIN pg_index idx ON idx.indrelid = tbl.oid
                JOIN pg_attribute attr ON attr.attrelid = tbl.oid AND attr.attnum = ANY(idx.indkey)
                WHERE ns.nspname NOT IN ('information_schema', 'pg_catalog')
            )
            SELECT
                c.table_schema,
                c.table_name,
                c.column_name,
                c.data_type,
                c.udt_name,
                c.is_nullable = 'YES' AS is_nullable,
                c.ordinal_position,
                COALESCE(i.is_indexed, FALSE) AS is_indexed
            FROM information_schema.columns c
            LEFT JOIN indexed_columns i ON i.table_schema = c.table_schema AND i.table_name = c.table_name AND i.column_name = c.column_name
            WHERE c.table_schema NOT IN ('information_schema', 'pg_catalog')
              AND c.table_name NOT IN ('report_templates', 'users', 'report_jobs', 'query_history', 'audit_logs', 'uploaded_datasets')
            ORDER BY c.table_schema, c.table_name, c.ordinal_position
            """
        )

        foreign_keys_query = text(
            """
            WITH indexed_columns AS (
                SELECT
                    ns.nspname AS table_schema,
                    tbl.relname AS table_name,
                    attr.attname AS column_name,
                    TRUE AS is_indexed
                FROM pg_class tbl
                JOIN pg_namespace ns ON ns.oid = tbl.relnamespace
                JOIN pg_index idx ON idx.indrelid = tbl.oid
                JOIN pg_attribute attr ON attr.attrelid = tbl.oid AND attr.attnum = ANY(idx.indkey)
                WHERE ns.nspname NOT IN ('information_schema', 'pg_catalog')
            )
            SELECT
                tc.constraint_name,
                tc.table_schema AS source_schema,
                tc.table_name AS source_table,
                kcu.column_name AS source_column,
                ccu.table_schema AS target_schema,
                ccu.table_name AS target_table,
                ccu.column_name AS target_column,
                COALESCE(src_idx.is_indexed, FALSE) AS source_indexed,
                COALESCE(tgt_idx.is_indexed, FALSE) AS target_indexed
            FROM information_schema.table_constraints tc
            JOIN information_schema.key_column_usage kcu ON tc.constraint_name = kcu.constraint_name AND tc.table_schema = kcu.table_schema
            JOIN information_schema.constraint_column_usage ccu ON ccu.constraint_name = tc.constraint_name AND ccu.table_schema = tc.table_schema
            LEFT JOIN indexed_columns src_idx ON src_idx.table_schema = tc.table_schema AND src_idx.table_name = tc.table_name AND src_idx.column_name = kcu.column_name
            LEFT JOIN indexed_columns tgt_idx ON tgt_idx.table_schema = ccu.table_schema AND tgt_idx.table_name = ccu.table_name AND tgt_idx.column_name = ccu.column_name
            WHERE tc.constraint_type = 'FOREIGN KEY'
              AND tc.table_name NOT IN ('report_templates', 'users', 'report_jobs', 'query_history', 'audit_logs', 'uploaded_datasets')
              AND ccu.table_name NOT IN ('report_templates', 'users', 'report_jobs', 'query_history', 'audit_logs', 'uploaded_datasets')
            ORDER BY tc.table_schema, tc.table_name, kcu.ordinal_position
            """
        )

        with engine.connect() as connection:
            column_rows = connection.execute(columns_query).mappings().all()
            fk_rows = connection.execute(foreign_keys_query).mappings().all()

        grouped_tables = defaultdict(list)
        for row in column_rows:
            column = ColumnMetadata(**row)
            grouped_tables[(column.table_schema, column.table_name)].append(column)

        tables = [
            TableMetadata(table_schema=schema, table_name=table, columns=columns)
            for (schema, table), columns in grouped_tables.items()
        ]
        foreign_keys = [ForeignKeyMetadata(**row) for row in fk_rows]

        return SchemaResponse(tables=tables, foreign_keys=foreign_keys)
