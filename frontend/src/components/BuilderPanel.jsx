import { Plus, Sigma, Trash2 } from "lucide-react";

import Button from "./Button";

const operators = [
  "eq",
  "neq",
  "gt",
  "gte",
  "lt",
  "lte",
  "contains",
  "starts_with",
  "ends_with",
  "in",
  "is_null",
  "not_null",
];

const aggregationOptions = ["sum", "count", "avg"];

export default function BuilderPanel({
  selectedFields,
  filters,
  aggregations,
  groupBy,
  availableFieldOptions,
  disabled,
  onRemoveField,
  onAddFilter,
  onUpdateFilter,
  onRemoveFilter,
  onAddAggregation,
  onUpdateAggregation,
  onRemoveAggregation,
  onToggleGroupBy,
}) {
  return (
    <section className="space-y-5">
      <div className="panel p-5">
        <div className="mb-4 flex items-center gap-3">
          <Sigma size={18} className="text-brand-300" />
          <div>
            <h3 className="text-sm font-semibold text-white">Projection & Grouping</h3>
            <p className="text-xs text-slate-400">Selected columns form the visible dataset and grouping keys.</p>
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {selectedFields.length === 0 ? (
            <p className="text-sm text-slate-400">Select fields from the schema panel to start building a report.</p>
          ) : (
            selectedFields.map((field) => {
              const key = `${field.table}.${field.column}`;
              const grouped = groupBy.some((item) => item.table === field.table && item.column === field.column);
              return (
                <div key={key} className="rounded-2xl border border-white/10 bg-white/[0.03] px-3 py-2">
                  <div className="flex items-center gap-2 text-sm text-slate-200">
                    <span>{field.table}.{field.column}</span>
                    <button type="button" onClick={() => onToggleGroupBy(field)} className="text-xs text-brand-300">
                      {grouped ? "Grouped" : "Group"}
                    </button>
                    <button type="button" onClick={() => onRemoveField(field)} className="text-slate-500">
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      <div className="panel p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-white">Aggregations</h3>
            <p className="text-xs text-slate-400">Compute metrics using safe server-side SQL generation.</p>
          </div>
          <Button variant="secondary" className="gap-2" onClick={onAddAggregation} disabled={disabled}>
            <Plus size={14} />
            Add Metric
          </Button>
        </div>

        <div className="space-y-3">
          {aggregations.map((aggregation, index) => (
            <div key={`${aggregation.table}-${aggregation.column}-${index}`} className="grid gap-3 md:grid-cols-4">
              <select
                className="rounded-2xl border border-white/10 bg-slate-950/70 px-3 py-3 text-sm text-white"
                value={`${aggregation.table}.${aggregation.column}`}
                disabled={disabled}
                onChange={(event) => {
                  const [tableSchema, tableName, column] = event.target.value.split(".");
                  onUpdateAggregation(index, {
                    table: `${tableSchema}.${tableName}`,
                    column,
                  });
                }}
              >
                {availableFieldOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <select
                className="rounded-2xl border border-white/10 bg-slate-950/70 px-3 py-3 text-sm text-white"
                value={aggregation.function}
                disabled={disabled}
                onChange={(event) => onUpdateAggregation(index, { function: event.target.value })}
              >
                {aggregationOptions.map((option) => (
                  <option key={option} value={option}>
                    {option.toUpperCase()}
                  </option>
                ))}
              </select>
              <input
                className="rounded-2xl border border-white/10 bg-slate-950/70 px-3 py-3 text-sm text-white"
                value={aggregation.alias}
                disabled={disabled}
                onChange={(event) => onUpdateAggregation(index, { alias: event.target.value })}
                placeholder="metric_alias"
              />
              <Button variant="ghost" onClick={() => onRemoveAggregation(index)} disabled={disabled}>
                Remove
              </Button>
            </div>
          ))}
        </div>
      </div>

      <div className="panel p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-white">Filters</h3>
            <p className="text-xs text-slate-400">Chain predicates with AND / OR logic across joined tables.</p>
          </div>
          <Button variant="secondary" className="gap-2" onClick={onAddFilter} disabled={disabled}>
            <Plus size={14} />
            Add Filter
          </Button>
        </div>

        <div className="space-y-3">
          {filters.map((filter, index) => (
            <div key={`${filter.table}-${filter.column}-${index}`} className="grid gap-3 md:grid-cols-5">
              <select
                className="rounded-2xl border border-white/10 bg-slate-950/70 px-3 py-3 text-sm text-white"
                value={`${filter.table}.${filter.column}`}
                disabled={disabled}
                onChange={(event) => {
                  const [tableSchema, tableName, column] = event.target.value.split(".");
                  onUpdateFilter(index, {
                    table: `${tableSchema}.${tableName}`,
                    column,
                  });
                }}
              >
                {availableFieldOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>

              <select
                className="rounded-2xl border border-white/10 bg-slate-950/70 px-3 py-3 text-sm text-white"
                value={filter.operator}
                disabled={disabled}
                onChange={(event) => onUpdateFilter(index, { operator: event.target.value })}
              >
                {operators.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>

              <input
                className="rounded-2xl border border-white/10 bg-slate-950/70 px-3 py-3 text-sm text-white"
                value={Array.isArray(filter.value) ? filter.value.join(",") : filter.value ?? ""}
                disabled={disabled}
                onChange={(event) => onUpdateFilter(index, { value: event.target.value })}
                placeholder="value"
              />

              <select
                className="rounded-2xl border border-white/10 bg-slate-950/70 px-3 py-3 text-sm text-white"
                value={filter.logical}
                disabled={disabled}
                onChange={(event) => onUpdateFilter(index, { logical: event.target.value })}
              >
                <option value="AND">AND</option>
                <option value="OR">OR</option>
              </select>

              <Button variant="ghost" onClick={() => onRemoveFilter(index)} disabled={disabled}>
                Remove
              </Button>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
