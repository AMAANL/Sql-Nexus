import { Database, Link2 } from "lucide-react";

import { formatLabel } from "../lib/utils";

export default function SchemaPanel({
  schema,
  selectedBaseTable,
  onSelectBaseTable,
  onToggleField,
  selectedFields,
}) {
  return (
    <section className="panel p-5">
      <div className="mb-4 flex items-center gap-3">
        <Database size={18} className="text-brand-300" />
        <div>
          <h3 className="text-sm font-semibold text-white">Schema Explorer</h3>
          <p className="text-xs text-slate-400">Choose a base table and add dimensions to your report.</p>
        </div>
      </div>

      <div className="space-y-4">
        {schema.tables.map((table) => {
          const tableKey = `${table.table_schema}.${table.table_name}`;
          return (
            <div
              key={tableKey}
              className={`rounded-2xl border p-4 transition ${
                selectedBaseTable === tableKey
                  ? "border-brand-400/60 bg-brand-500/10"
                  : "border-white/10 bg-white/[0.02]"
              }`}
            >
              <div className="flex items-center justify-between gap-3">
                <div>
                  <button
                    type="button"
                    className="text-left text-sm font-semibold text-white"
                    onClick={() => onSelectBaseTable(tableKey)}
                  >
                    {formatLabel(tableKey)}
                  </button>
                  <p className="mt-1 text-xs text-slate-400">{table.columns.length} fields</p>
                </div>
                <Link2 size={16} className="text-slate-500" />
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                {table.columns.map((column) => {
                  const fieldKey = `${tableKey}.${column.column_name}`;
                  const isActive = selectedFields.some(
                    (field) => field.table === tableKey && field.column === column.column_name,
                  );

                  return (
                    <button
                      key={fieldKey}
                      type="button"
                      onClick={() => onToggleField(tableKey, column.column_name)}
                      className={`field-chip ${isActive ? "border-brand-400/60 bg-brand-500/15 text-white" : ""}`}
                    >
                      {column.column_name}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
