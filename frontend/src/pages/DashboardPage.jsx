import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { LoaderCircle } from "lucide-react";

import BuilderPanel from "../components/BuilderPanel";
import ResultsPanel from "../components/ResultsPanel";
import SchemaPanel from "../components/SchemaPanel";
import Sidebar from "../components/Sidebar";
import Button from "../components/Button";
import { buildQuery, executeQuery, exportQuery, fetchSchema, saveReport } from "../services/api";

function parseScalarValue(rawValue, dataType) {
  if (rawValue === "") {
    return rawValue;
  }
  const type = (dataType ?? "").toLowerCase();
  if (["smallint", "integer", "bigint", "numeric", "decimal", "real", "double precision"].includes(type)) {
    const asNumber = Number(rawValue);
    return Number.isNaN(asNumber) ? rawValue : asNumber;
  }
  if (["boolean", "bool"].includes(type)) {
    if (rawValue === "true") return true;
    if (rawValue === "false") return false;
  }
  return rawValue;
}

function parseFilterValue(operator, value, dataType) {
  if (operator === "is_null" || operator === "not_null") {
    return null;
  }
  if (operator === "in") {
    return value
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean)
      .map((item) => parseScalarValue(item, dataType));
  }
  return parseScalarValue(value, dataType);
}

export default function DashboardPage({ loadedReportConfig, onReportSaved, currentUser }) {
  const [schema, setSchema] = useState({ tables: [], foreign_keys: [] });
  const [selectedBaseTable, setSelectedBaseTable] = useState("");
  const [selectedFields, setSelectedFields] = useState([]);
  const [groupBy, setGroupBy] = useState([]);
  const [filters, setFilters] = useState([]);
  const [aggregations, setAggregations] = useState([]);
  const [queryMeta, setQueryMeta] = useState({ page: 1, pageSize: 50 });
  const [builtQuery, setBuiltQuery] = useState(null);
  const [result, setResult] = useState(null);
  const [loadingSchema, setLoadingSchema] = useState(true);
  const [building, setBuilding] = useState(false);
  const [running, setRunning] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [savingReport, setSavingReport] = useState(false);
  const [error, setError] = useState("");
  const [schemaError, setSchemaError] = useState("");

  useEffect(() => {
    async function loadSchema() {
      try {
        setLoadingSchema(true);
        const payload = await fetchSchema();
        setSchema(payload);
        if (payload.tables.length > 0) {
          setSelectedBaseTable(`${payload.tables[0].table_schema}.${payload.tables[0].table_name}`);
        }
      } catch (loadError) {
        setSchemaError(loadError.message);
      } finally {
        setLoadingSchema(false);
      }
    }

    loadSchema();
  }, []);

  useEffect(() => {
    if (!loadedReportConfig) return;
    setSelectedBaseTable(loadedReportConfig.base_table ?? "");
    setSelectedFields(loadedReportConfig.selected_fields ?? []);
    setFilters(loadedReportConfig.filters ?? []);
    setAggregations(loadedReportConfig.aggregations ?? []);
    setGroupBy(loadedReportConfig.group_by ?? []);
    setQueryMeta({
      page: loadedReportConfig.page ?? 1,
      pageSize: loadedReportConfig.page_size ?? 50,
    });
    setResult(null);
    setError("");
  }, [loadedReportConfig]);

  const fieldOptions = useMemo(
    () =>
      schema.tables.flatMap((table) => {
        const tableKey = `${table.table_schema}.${table.table_name}`;
        return table.columns.map((column) => ({
          value: `${table.table_schema}.${table.table_name}.${column.column_name}`,
          label: `${tableKey}.${column.column_name}`,
        }));
      }),
    [schema],
  );

  const columnMetaLookup = useMemo(() => {
    const lookup = {};
    schema.tables.forEach((table) => {
      const tableKey = `${table.table_schema}.${table.table_name}`;
      table.columns.forEach((column) => {
        lookup[`${tableKey}.${column.column_name}`] = column;
      });
    });
    return lookup;
  }, [schema]);

  const payload = useMemo(
    () => ({
      base_table: selectedBaseTable,
      selected_fields: selectedFields,
      filters: filters.map((filter) => ({
        ...filter,
        value: parseFilterValue(
          filter.operator,
          filter.value ?? "",
          columnMetaLookup[`${filter.table}.${filter.column}`]?.data_type,
        ),
      })),
      aggregations,
      group_by: groupBy,
      order_by: [],
      page: queryMeta.page,
      page_size: queryMeta.pageSize,
    }),
    [aggregations, filters, groupBy, queryMeta.page, queryMeta.pageSize, selectedBaseTable, selectedFields],
  );

  const canBuild =
    currentUser.role !== "viewer" && Boolean(selectedBaseTable) && (selectedFields.length > 0 || aggregations.length > 0);
  const canRun = canBuild && !building && !error && Boolean(builtQuery);

  useEffect(() => {
    if (!canBuild) {
      setBuiltQuery(null);
      return;
    }

    async function previewQuery() {
      try {
        setBuilding(true);
        setError("");
        const nextBuiltQuery = await buildQuery(payload);
        setBuiltQuery(nextBuiltQuery);
      } catch (buildError) {
        setBuiltQuery(null);
        setError(buildError.message);
      } finally {
        setBuilding(false);
      }
    }

    previewQuery();
  }, [canBuild, payload, selectedBaseTable]);

  function handleToggleField(table, column) {
    setQueryMeta((current) => ({ ...current, page: 1 }));
    setSelectedFields((current) => {
      const exists = current.some((field) => field.table === table && field.column === column);
      if (exists) {
        return current.filter((field) => !(field.table === table && field.column === column));
      }
      return [...current, { table, column, alias: `${table}_${column}` }];
    });
  }

  function handleRemoveField(field) {
    setQueryMeta((current) => ({ ...current, page: 1 }));
    setSelectedFields((current) =>
      current.filter((item) => !(item.table === field.table && item.column === field.column)),
    );
    setGroupBy((current) => current.filter((item) => !(item.table === field.table && item.column === field.column)));
  }

  function handleToggleGroupBy(field) {
    setQueryMeta((current) => ({ ...current, page: 1 }));
    setGroupBy((current) => {
      const exists = current.some((item) => item.table === field.table && item.column === field.column);
      if (exists) {
        return current.filter((item) => !(item.table === field.table && item.column === field.column));
      }
      return [...current, { table: field.table, column: field.column, alias: field.alias }];
    });
  }

  function handleAddFilter() {
    if (fieldOptions.length === 0) return;
    setQueryMeta((current) => ({ ...current, page: 1 }));
    const [tableSchema, tableName, column] = fieldOptions[0].value.split(".");
    setFilters((current) => [
      ...current,
      { table: `${tableSchema}.${tableName}`, column, operator: "eq", value: "", logical: "AND" },
    ]);
  }

  function handleUpdateFilter(index, patch) {
    setQueryMeta((current) => ({ ...current, page: 1 }));
    setFilters((current) => current.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item)));
  }

  function handleRemoveFilter(index) {
    setQueryMeta((current) => ({ ...current, page: 1 }));
    setFilters((current) => current.filter((_, itemIndex) => itemIndex !== index));
  }

  function handleAddAggregation() {
    if (fieldOptions.length === 0) return;
    setQueryMeta((current) => ({ ...current, page: 1 }));
    const [tableSchema, tableName, column] = fieldOptions[0].value.split(".");
    setAggregations((current) => [
      ...current,
      { table: `${tableSchema}.${tableName}`, column, function: "count", alias: `${column}_count` },
    ]);
  }

  function handleUpdateAggregation(index, patch) {
    setQueryMeta((current) => ({ ...current, page: 1 }));
    setAggregations((current) => current.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item)));
  }

  function handleRemoveAggregation(index) {
    setQueryMeta((current) => ({ ...current, page: 1 }));
    setAggregations((current) => current.filter((_, itemIndex) => itemIndex !== index));
  }

  async function handleRun() {
    if (!canRun) return;
    try {
      setRunning(true);
      setError("");
      const response = await executeQuery(payload);
      setResult(response);
    } catch (runError) {
      setError(runError.message);
    } finally {
      setRunning(false);
    }
  }

  async function handleExport(format) {
    if (!canRun) return;
    try {
      setExporting(true);
      setError("");
      const blob = await exportQuery({ query: payload, format });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `dynamic-report.${format === "xlsx" ? "xlsx" : "csv"}`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (exportError) {
      setError(exportError.message);
    } finally {
      setExporting(false);
    }
  }

  async function handleSaveReport() {
    if (!canBuild || currentUser.role === "viewer") return;
    const name = window.prompt("Report name");
    if (!name) return;
    const schedule = window.prompt("Optional schedule label (leave blank if not scheduled)") || null;
    try {
      setSavingReport(true);
      setError("");
      await saveReport({ name, config: payload, schedule });
      onReportSaved?.();
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setSavingReport(false);
    }
  }

  function handlePreviousPage() {
    setQueryMeta((current) => ({ ...current, page: Math.max(1, current.page - 1) }));
  }

  function handleNextPage() {
    setQueryMeta((current) => ({ ...current, page: current.page + 1 }));
  }

  function handlePageSizeChange(event) {
    setQueryMeta({ page: 1, pageSize: Number(event.target.value) });
  }

  useEffect(() => {
    if (result && canRun) {
      handleRun();
    }
  }, [queryMeta.page, queryMeta.pageSize]);

  return (
    <section id="workspace" className="mx-auto max-w-7xl px-6 py-10 lg:px-10">
      <div className="mb-8 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-sm uppercase tracking-[0.3em] text-brand-300">Workspace</p>
          <h2 className="mt-3 font-display text-4xl font-semibold text-white">Build governed reports on top of live schema metadata</h2>
        </div>
        <div className="flex items-center gap-3">
          {building && (
            <div className="inline-flex items-center gap-2 rounded-full border border-brand-400/20 bg-brand-500/10 px-4 py-2 text-sm text-brand-200">
              <LoaderCircle size={14} className="animate-spin" />
              Regenerating query
            </div>
          )}
          <div className="flex items-center gap-3">
            <label className="text-sm text-slate-400">
              Page Size
              <select
                className="ml-3 rounded-xl border border-white/10 bg-slate-950/70 px-3 py-2 text-sm text-white"
                value={queryMeta.pageSize}
                onChange={handlePageSizeChange}
              >
                {[25, 50, 100, 250].map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </select>
            </label>
            <Button variant="secondary" onClick={() => setQueryMeta((current) => ({ ...current, page: 1 }))}>
              Reset Pagination
            </Button>
            <Button onClick={handleSaveReport} disabled={!canBuild || savingReport || currentUser.role === "viewer"}>
              {savingReport ? "Saving..." : "Save Report"}
            </Button>
          </div>
        </div>
      </div>

      {schemaError || error ? (
        <div className="mb-5 rounded-3xl border border-rose-400/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          {schemaError || error}
        </div>
      ) : null}

      {loadingSchema ? (
        <div className="panel flex min-h-[20rem] items-center justify-center">
          <div className="inline-flex items-center gap-3 text-slate-300">
            <LoaderCircle size={20} className="animate-spin text-brand-300" />
            Inspecting database schema...
          </div>
        </div>
      ) : (
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.2 }}
          transition={{ duration: 0.5 }}
          className="grid gap-6 xl:grid-cols-[280px_1.1fr_1.2fr]"
        >
          <div className="xl:sticky xl:top-6 xl:self-start">
            <Sidebar />
          </div>

          <SchemaPanel
            schema={schema}
            selectedBaseTable={selectedBaseTable}
            onSelectBaseTable={(table) => {
              setSelectedBaseTable(table);
              setSelectedFields([]);
              setGroupBy([]);
              setFilters([]);
              setAggregations([]);
              setResult(null);
            }}
            onToggleField={handleToggleField}
            selectedFields={selectedFields}
          />

          <div className="space-y-6">
            <BuilderPanel
              selectedFields={selectedFields}
              filters={filters}
              aggregations={aggregations}
              groupBy={groupBy}
              availableFieldOptions={fieldOptions}
              disabled={!selectedBaseTable || fieldOptions.length === 0 || currentUser.role === "viewer"}
              onRemoveField={handleRemoveField}
              onAddFilter={handleAddFilter}
              onUpdateFilter={handleUpdateFilter}
              onRemoveFilter={handleRemoveFilter}
              onAddAggregation={handleAddAggregation}
              onUpdateAggregation={handleUpdateAggregation}
              onRemoveAggregation={handleRemoveAggregation}
              onToggleGroupBy={handleToggleGroupBy}
            />

            <ResultsPanel
              result={result}
              builtQuery={builtQuery}
              loading={running}
              exportLoading={exporting}
              canRun={canRun}
              pageSize={queryMeta.pageSize}
              onRun={handleRun}
              onExport={handleExport}
              onPreviousPage={handlePreviousPage}
              onNextPage={handleNextPage}
            />
          </div>
        </motion.div>
      )}
    </section>
  );
}
