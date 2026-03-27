import { useEffect, useMemo, useRef, useState } from "react";

import StitchShell from "../components/StitchShell";
import { buildQuery, deleteDataset, executeQuery, exportQuery, fetchSchema, listDatasets, uploadDataset } from "../services/api";
import {
  buildGuidanceHints,
  buildQueryPayload,
  buildQueryUsefulnessWarning,
  datasetNeedsBetterLabels,
  downloadBlob,
  formatColumnLabel,
  getColumnKind,
  getSqlHighlightedParts,
  getStepStatus,
  humanizeName,
  isGenericColumnName,
  parseNaturalLanguageQuery,
} from "../lib/reportBuilder";

const operators = [
  { value: "eq", label: "equals" },
  { value: "gt", label: "is greater than" },
  { value: "lt", label: "is less than" },
  { value: "contains", label: "contains" },
  { value: "in", label: "equals one of" },
];

const aggregateOptions = [
  { value: "field", label: "Identity" },
  { value: "sum", label: "SUM" },
  { value: "count", label: "COUNT" },
  { value: "avg", label: "AVG" },
];

export default function StitchBuilderPage({
  builderState,
  setBuilderState,
  preview,
  setPreview,
  onNavigate,
  onExecutionComplete,
}) {
  const [schema, setSchema] = useState({ tables: [], foreign_keys: [] });
  const [loadingSchema, setLoadingSchema] = useState(true);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [columnSearch, setColumnSearch] = useState("");
  const [draggingColumn, setDraggingColumn] = useState(null);
  const [isDropActive, setIsDropActive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [datasets, setDatasets] = useState([]);
  const [naturalLanguageQuery, setNaturalLanguageQuery] = useState("");
  const [naturalLanguageMessage, setNaturalLanguageMessage] = useState("");
  const [naturalLanguageExplanation, setNaturalLanguageExplanation] = useState("");
  const [naturalLanguageWarning, setNaturalLanguageWarning] = useState("");
  const fileInputRef = useRef(null);

  useEffect(() => {
    async function loadDataSources() {
      try {
        setLoadingSchema(true);
        setError("");
        const [schemaPayload, datasetPayload] = await Promise.all([fetchSchema(), listDatasets()]);
        setSchema(schemaPayload);
        setDatasets(datasetPayload);
        if (!builderState.baseTable && schemaPayload.tables.length > 0) {
          const firstTable = `${schemaPayload.tables[0].table_schema}.${schemaPayload.tables[0].table_name}`;
          setBuilderState((current) => ({ ...current, baseTable: firstTable, activeTable: firstTable }));
        }
      } catch (loadError) {
        setError(loadError.message);
      } finally {
        setLoadingSchema(false);
      }
    }

    loadDataSources();
  }, []);

  const filteredTables = useMemo(
    () =>
      schema.tables.filter((table) => {
        const label = `${table.table_schema}.${table.table_name}`.toLowerCase();
        const columnLabel = table.columns.map((column) => column.column_name).join(" ").toLowerCase();
        const term = search.toLowerCase();
        return label.includes(term) || columnLabel.includes(term);
      }),
    [schema, search],
  );

  const groupedSchemas = useMemo(
    () =>
      filteredTables.reduce((accumulator, table) => {
        const key = table.table_schema;
        if (!accumulator[key]) {
          accumulator[key] = [];
        }
        accumulator[key].push(table);
        return accumulator;
      }, {}),
    [filteredTables],
  );

  const activeTable = useMemo(
    () => schema.tables.find((table) => `${table.table_schema}.${table.table_name}` === builderState.activeTable),
    [schema, builderState.activeTable],
  );

  const selectedColumnMeta = useMemo(
    () => activeTable?.columns?.find((column) => column.column_name === builderState.selected[0]?.column) ?? null,
    [activeTable, builderState.selected],
  );
  const numericColumns = useMemo(
    () => activeTable?.columns?.filter((column) => getColumnKind(column) === "numeric") ?? [],
    [activeTable],
  );
  const textColumns = useMemo(
    () => activeTable?.columns?.filter((column) => getColumnKind(column) === "text") ?? [],
    [activeTable],
  );
  const dateColumns = useMemo(
    () => activeTable?.columns?.filter((column) => getColumnKind(column) === "date") ?? [],
    [activeTable],
  );

  const datasetWarning = useMemo(
    () =>
      datasetNeedsBetterLabels(activeTable?.columns)
        ? "This dataset lacks meaningful column names. Consider renaming columns for better insights."
        : "",
    [activeTable],
  );
  const filteredColumns = useMemo(() => {
    const columns = activeTable?.columns ?? [];
    if (!columnSearch.trim()) return columns;
    const term = columnSearch.toLowerCase();
    return columns.filter((column) => column.column_name.toLowerCase().includes(term));
  }, [activeTable, columnSearch]);
  const joinedTables = useMemo(
    () => [...new Set(builderState.selected.map((item) => item.table).filter(Boolean))],
    [builderState.selected],
  );

  const payload = useMemo(() => buildQueryPayload(builderState), [builderState]);
  const canPreview = Boolean(payload.base_table) && (payload.selected_fields.length > 0 || payload.aggregations.length > 0);
  const suggestionField = builderState.selected.find((item) => item.mode === "field") ?? null;
  const previewSqlParts = useMemo(() => getSqlHighlightedParts(preview?.sql), [preview?.sql]);
  const stepStatus = useMemo(() => getStepStatus({ builderState, activeTable }), [builderState, activeTable]);
  const guidanceHints = useMemo(() => buildGuidanceHints({ builderState, activeTable }), [builderState, activeTable]);
  const usefulnessWarning = useMemo(() => buildQueryUsefulnessWarning({ builderState }), [builderState]);
  const typeDrivenSuggestion = useMemo(() => {
    if (!selectedColumnMeta) return "";
    const kind = getColumnKind(selectedColumnMeta);
    if (kind === "numeric") {
      return `Tip: ${formatColumnLabel(selectedColumnMeta.column_name)} is numeric, so AVG or SUM can quickly surface insights.`;
    }
    if (kind === "date") {
      return `Tip: ${formatColumnLabel(selectedColumnMeta.column_name)} looks like a date, so a trend over time is a strong starting point.`;
    }
    return `Tip: ${formatColumnLabel(selectedColumnMeta.column_name)} is a category-like field, so COUNT plus GROUP BY can reveal patterns.`;
  }, [selectedColumnMeta]);

  useEffect(() => {
    if (!canPreview) {
      setPreview(null);
      return;
    }

    async function runPreview() {
      try {
        setLoadingPreview(true);
        setError("");
        setPreview(await buildQuery(payload));
      } catch (previewError) {
        setError(previewError.message);
      } finally {
        setLoadingPreview(false);
      }
    }

    runPreview();
  }, [payload, canPreview]);

  function getColumnMeta(columnName) {
    return activeTable?.columns?.find((column) => column.column_name === columnName) ?? null;
  }

  function addField(columnName) {
    const table = builderState.activeTable || builderState.baseTable;
    setBuilderState((current) => {
      const exists = current.selected.some((item) => item.table === table && item.column === columnName);
      if (exists) return current;
      return {
        ...current,
        baseTable: current.baseTable || table,
        selected: [...current.selected, { table, column: columnName, alias: columnName, mode: "field" }],
      };
    });
  }

  function replaceSelected(nextSelected) {
    setBuilderState((current) => ({
      ...current,
      selected: nextSelected,
      page: 1,
    }));
  }

  function handleDragStart(column) {
    setDraggingColumn({
      table: builderState.activeTable || builderState.baseTable,
      column: column.column_name,
    });
  }

  function handleDropSelectedFields(event) {
    event.preventDefault();
    setIsDropActive(false);
    const dropped = draggingColumn;
    if (!dropped?.table || !dropped?.column) return;
    addField(dropped.column);
    setDraggingColumn(null);
  }

  function handleDragEnd() {
    setDraggingColumn(null);
    setIsDropActive(false);
  }

  function updateSelected(index, patch) {
    setBuilderState((current) => ({
      ...current,
      selected: current.selected.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item)),
    }));
  }

  function removeSelected(index) {
    setBuilderState((current) => ({
      ...current,
      selected: current.selected.filter((_, itemIndex) => itemIndex !== index),
    }));
  }

  function addFilter() {
    if (!activeTable?.columns?.length) return;
    const column = activeTable.columns[0];
    setBuilderState((current) => ({
      ...current,
      filters: [
        ...current.filters,
        {
          table: current.activeTable,
          column: column.column_name,
          operator: "eq",
          value: "",
          logical: "AND",
        },
      ],
    }));
  }

  function updateFilter(index, patch) {
    setBuilderState((current) => ({
      ...current,
      filters: current.filters.map((item, itemIndex) => (itemIndex === index ? { ...item, ...patch } : item)),
    }));
  }

  function applyCountRows() {
    const table = builderState.activeTable || builderState.baseTable;
    if (!table) return;
    replaceSelected([
      {
        table,
        column: activeTable?.columns?.[0]?.column_name ?? "id",
        alias: "row_count",
        mode: "count",
      },
    ]);
  }

  function applyAverageValue() {
    const target = numericColumns[0];
    if (!target) return;
    replaceSelected([
      {
        table: builderState.activeTable || builderState.baseTable,
        column: target.column_name,
        alias: `avg_${target.column_name}`,
        mode: "avg",
      },
    ]);
  }

  function applyTopCategories() {
    const target = textColumns[0] ?? activeTable?.columns?.[0];
    if (!target) return;
    replaceSelected([
      {
        table: builderState.activeTable || builderState.baseTable,
        column: target.column_name,
        alias: target.column_name,
        mode: "field",
      },
      {
        table: builderState.activeTable || builderState.baseTable,
        column: target.column_name,
        alias: `${target.column_name}_count`,
        mode: "count",
      },
    ]);
    setBuilderState((current) => ({ ...current, orderDirection: "desc" }));
  }

  function applyTrendOverTime() {
    const dateColumn = dateColumns[0];
    if (!dateColumn) return;
    replaceSelected([
      {
        table: builderState.activeTable || builderState.baseTable,
        column: dateColumn.column_name,
        alias: dateColumn.column_name,
        mode: "field",
      },
      {
        table: builderState.activeTable || builderState.baseTable,
        column: dateColumn.column_name,
        alias: `${dateColumn.column_name}_count`,
        mode: "count",
      },
    ]);
    setBuilderState((current) => ({ ...current, orderDirection: "asc" }));
  }

  async function handleUploadSelection(event) {
    const file = event.target.files?.[0];
    if (!file) return;

    try {
      setUploading(true);
      setError("");
      const uploadedDatasets = await uploadDataset({ file });
      const [schemaPayload, datasetPayload] = await Promise.all([fetchSchema(), listDatasets()]);
      const firstDataset = uploadedDatasets[0];
      const tableKey = firstDataset ? `${firstDataset.table_schema}.${firstDataset.table_name}` : "";

      setSchema(schemaPayload);
      setDatasets(datasetPayload);
      setBuilderState((current) => ({
        ...current,
        baseTable: tableKey,
        activeTable: tableKey,
        selected: [],
        filters: [],
        page: 1,
      }));
      setNaturalLanguageMessage(
        uploadedDatasets.length > 1
          ? `Imported ${uploadedDatasets.length} sheets. Each sheet is now available as a separate dataset.`
          : "Dataset uploaded successfully.",
      );
    } catch (uploadError) {
      setError(uploadError.message);
    } finally {
      setUploading(false);
      if (event.target) {
        event.target.value = "";
      }
    }
  }

  async function handleDeleteDataset(datasetId) {
    try {
      setError("");
      await deleteDataset(datasetId);
      const [schemaPayload, datasetPayload] = await Promise.all([fetchSchema(), listDatasets()]);
      setSchema(schemaPayload);
      setDatasets(datasetPayload);
      if (builderState.activeTable && !schemaPayload.tables.some((table) => `${table.table_schema}.${table.table_name}` === builderState.activeTable)) {
        const fallbackTable = schemaPayload.tables[0] ? `${schemaPayload.tables[0].table_schema}.${schemaPayload.tables[0].table_name}` : "";
        setBuilderState((current) => ({
          ...current,
          activeTable: fallbackTable,
          baseTable: fallbackTable,
          selected: current.selected.filter((item) => item.table !== current.activeTable),
        }));
      }
    } catch (deleteError) {
      setError(deleteError.message);
    }
  }

  async function handleNaturalLanguageBuild() {
    try {
      const parsed = parseNaturalLanguageQuery({
        question: naturalLanguageQuery,
        schema,
        builderState,
      });

      if (!parsed.success) {
        setNaturalLanguageExplanation("");
        setNaturalLanguageWarning("");
        setNaturalLanguageMessage(parsed.message);
        return;
      }

      let nextBuilderState = parsed.builderState;

      if (parsed.deferredAverageComparisons?.length) {
        const resolvedFilters = [...nextBuilderState.filters];
        for (const deferred of parsed.deferredAverageComparisons) {
          const averagePayload = {
            base_table: nextBuilderState.baseTable,
            selected_fields: [],
            aggregations: [
              {
                table: nextBuilderState.baseTable,
                column: deferred.column,
                function: "avg",
                alias: `avg_${deferred.column}`,
              },
            ],
            filters: nextBuilderState.filters,
            group_by: [],
            order_by: [],
            page: 1,
            page_size: 1,
          };
          const averageResult = await executeQuery(averagePayload);
          const averageValue = averageResult?.data?.[0]?.[`avg_${deferred.column}`];
          if (averageValue !== undefined && averageValue !== null && averageValue !== "") {
            resolvedFilters.push({
              table: nextBuilderState.baseTable,
              column: deferred.column,
              operator: deferred.operator,
              value: Number(averageValue),
              logical: "AND",
            });
          }
        }
        nextBuilderState = {
          ...nextBuilderState,
          filters: resolvedFilters,
        };
      }

      setNaturalLanguageMessage([parsed.message, ...(parsed.notes ?? [])].join(" "));
      setNaturalLanguageExplanation(parsed.explanation);
      setNaturalLanguageWarning(parsed.warning ?? "");
      setBuilderState(nextBuilderState);
      setError("");
    } catch (buildError) {
      setNaturalLanguageExplanation("");
      setNaturalLanguageWarning("");
      setNaturalLanguageMessage("I couldn't fully translate that question into a safe query. Try simplifying it or use the manual builder.");
      setError(buildError.message);
    }
  }

  async function handleRunQuery() {
    try {
      setRunning(true);
      setError("");
      const result = await executeQuery(payload);
      onExecutionComplete(result, payload);
      onNavigate("results");
    } catch (runError) {
      setError(runError.message);
    } finally {
      setRunning(false);
    }
  }

  async function handleExport(format) {
    try {
      const blob = await exportQuery({ query: payload, format });
      downloadBlob(blob, `dynamic-report.${format === "xlsx" ? "xlsx" : "csv"}`);
    } catch (exportError) {
      setError(exportError.message);
    }
  }

  return (
    <StitchShell
      currentPage="builder"
      onNavigate={onNavigate}
      topActions={
        <div className="flex items-center gap-2 md:gap-6 overflow-x-auto scrollbar-hide">
          <div className="flex items-center bg-white/5 border border-white/10 px-4 py-2 rounded-xl backdrop-blur-md">
            <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-500 mr-3">Compute Risk:</span>
            <span className={`flex items-center text-[10px] font-black uppercase tracking-widest ${preview?.risk?.risk_level === "HIGH" ? "text-red-400" : "text-emerald-400"}`}>
              <span className={`w-1.5 h-1.5 rounded-full mr-2 shadow-[0_0_8px] ${preview?.risk?.risk_level === "HIGH" ? "bg-red-400 shadow-red-400/50" : "bg-emerald-400 shadow-emerald-400/50"}`}></span>
              {preview?.risk?.risk_level ?? "LOW"}
            </span>
          </div>
          <button className="px-5 py-2.5 text-[11px] font-bold uppercase tracking-widest border border-white/10 rounded-xl bg-white/5 hover:bg-white/10 text-zinc-300 transition-all disabled:opacity-30" onClick={() => handleExport("csv")} disabled={!canPreview}>
            Export
          </button>
          <button className="px-5 py-2.5 text-[11px] font-bold uppercase tracking-widest bg-gradient-to-br from-blue-600 to-violet-600 text-white rounded-xl shadow-xl shadow-blue-500/20 hover:scale-[1.02] active:scale-[0.98] transition-all disabled:opacity-50" onClick={handleRunQuery} disabled={!canPreview || running}>
            {running ? "Processing..." : "Execute Query"}
          </button>
          <input ref={fileInputRef} className="hidden" type="file" accept=".csv,.xlsx,.xlsm" onChange={handleUploadSelection} />
        </div>
      }
    >
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
        <aside className="w-full lg:w-72 lg:h-full h-48 bg-white/[0.01] flex flex-col border-b lg:border-b-0 lg:border-r border-white/5 shrink-0 backdrop-blur-sm">
          <div className="p-6 border-b border-white/5 space-y-4">
            <div className="relative group">
              <input className="w-full bg-white/5 border border-white/10 text-[11px] py-3 pl-10 pr-4 rounded-xl focus:ring-1 focus:ring-blue-500/50 focus:border-blue-500/50 text-white placeholder-zinc-500 transition-all" placeholder="Search parameters..." type="text" value={search} onChange={(event) => setSearch(event.target.value)} />
              <span className="material-symbols-outlined absolute left-3.5 top-3 text-[18px] text-zinc-500 group-focus-within:text-blue-400 transition-colors">search</span>
            </div>
            <button className="w-full py-3 px-4 bg-white/5 border border-white/10 rounded-xl text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-400 hover:bg-white/10 transition-all flex items-center justify-center gap-2" onClick={() => fileInputRef.current?.click()}>
              <span className="material-symbols-outlined text-[18px]">cloud_upload</span>
              Mount Dataset
            </button>
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-8 scrollbar-hide">
            <div className="space-y-4">
              <div className="flex items-center px-2 text-[10px] font-black text-zinc-600 uppercase tracking-[0.2em]">Core Datastores</div>
              <div className="space-y-2">
                {Object.entries(groupedSchemas).map(([schemaName, tables]) => (
                  <div key={schemaName} className="space-y-1">
                    <div className="flex items-center gap-2 px-2 py-1 text-[11px] font-bold text-zinc-400">
                      <span className="material-symbols-outlined text-[16px] text-blue-500">grid_guides</span>
                      {humanizeName(schemaName)}
                    </div>
                    {tables.map((table) => {
                      const tableKey = `${table.table_schema}.${table.table_name}`;
                      const isActive = builderState.activeTable === tableKey;
                      return (
                        <button
                          key={tableKey}
                          className={`flex rotate-0 w-full items-center gap-3 px-3 py-2.5 text-[11px] rounded-xl transition-all duration-300 text-left ${
                            isActive ? "text-white bg-white/10 border border-white/5 shadow-lg" : "text-zinc-500 hover:text-zinc-300 hover:bg-white/5 border border-transparent"
                          }`}
                          onClick={() =>
                            setBuilderState((current) => ({
                              ...current,
                              activeTable: tableKey,
                              baseTable: current.baseTable || tableKey,
                            }))
                          }
                        >
                          <span className={`material-symbols-outlined text-[18px] ${isActive ? "text-blue-400 animate-pulse" : ""}`}>table_chart</span>
                          <span className="font-bold tracking-tight">{humanizeName(table.table_name)}</span>
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              <div className="flex items-center justify-between px-2 text-[10px] font-black text-zinc-600 uppercase tracking-[0.2em]">
                <span>Volatile Memory</span>
                <span className="text-[9px] bg-white/5 px-2 py-0.5 rounded-full">{datasets.length}</span>
              </div>
              <div className="space-y-2">
                {datasets.length === 0 ? (
                  <div className="px-2 py-4 text-[11px] text-zinc-600 leading-relaxed italic">No active data mounts in this workspace.</div>
                ) : (
                  datasets.map((dataset) => {
                    const tableKey = `${dataset.table_schema}.${dataset.table_name}`;
                    const isActive = builderState.activeTable === tableKey;
                    return (
                      <button
                        key={dataset.id}
                        className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-3 text-left transition-all border ${
                          isActive ? "bg-blue-500/10 border-blue-500/20 text-white" : "text-zinc-500 hover:text-zinc-300 hover:bg-white/5 border-transparent"
                        }`}
                        onClick={() =>
                          setBuilderState((current) => ({
                            ...current,
                            activeTable: tableKey,
                            baseTable: tableKey,
                          }))
                        }
                      >
                        <div className="min-w-0 flex-1">
                          <div className="break-all font-bold text-[11px] tracking-tight">{dataset.name}</div>
                          <div className="text-[9px] font-bold text-zinc-500 uppercase tracking-widest mt-1">{dataset.row_count} Vectors</div>
                        </div>
                        <span
                          className="material-symbols-outlined text-[18px] text-zinc-600 hover:text-red-400 transition-colors"
                          onClick={(event) => {
                            event.preventDefault();
                            event.stopPropagation();
                            handleDeleteDataset(dataset.id);
                          }}
                        >
                          delete_sweep
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>

            <div className="space-y-4">
              <div className="flex items-center px-2 text-[10px] font-black text-zinc-600 uppercase tracking-[0.2em]">Vector Schema</div>
              <div className="px-2">
                <input
                  className="w-full bg-white/5 border border-white/5 text-[10px] py-2.5 px-4 rounded-lg focus:ring-1 focus:ring-blue-500/30 text-white placeholder-zinc-600 font-bold uppercase tracking-widest transition-all"
                  placeholder="Filter keys..."
                  type="text"
                  value={columnSearch}
                  onChange={(event) => setColumnSearch(event.target.value)}
                />
              </div>
              <div className="space-y-1 mt-2">
                {filteredColumns.map((column) => (
                  <button
                    key={column.column_name}
                    draggable
                    onDragStart={() => handleDragStart(column)}
                    onDragEnd={handleDragEnd}
                    className="flex w-full items-center justify-between px-3 py-2.5 group hover:bg-white/5 rounded-xl transition-all cursor-grab active:cursor-grabbing border border-transparent hover:border-white/5"
                  >
                    <div className="flex items-center gap-3">
                      <span className="material-symbols-outlined text-[18px] text-blue-400/60 group-hover:text-blue-400">key_visualizer</span>
                      <div className="flex flex-col items-start translate-y-0.5">
                        <span className="text-[11px] font-bold text-zinc-300 tracking-tight">{formatColumnLabel(column.column_name)}</span>
                        <span className="text-[9px] font-black text-zinc-500 uppercase tracking-widest leading-none mt-0.5">{getColumnKind(column)}</span>
                      </div>
                    </div>
                    <span className="material-symbols-outlined text-xs opacity-0 group-hover:opacity-40 text-blue-400">add_circle</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </aside>

        <div className="flex-1 flex flex-col bg-transparent min-w-0 overflow-y-auto scrollbar-hide">
          <div className="p-4 md:p-10 max-w-5xl mx-auto w-full space-y-8 md:space-y-12">
            {error ? <div className="rounded-2xl border border-red-500/20 bg-red-500/10 px-6 py-4 text-sm font-medium text-red-400 backdrop-blur-md">{error}</div> : null}
            {datasetWarning ? <div className="rounded-2xl border border-amber-500/20 bg-amber-500/10 px-6 py-4 text-sm font-medium text-amber-400 backdrop-blur-md">{datasetWarning}</div> : null}

            <section className="glass-card rounded-3xl p-8 border-blue-500/10 bg-gradient-to-br from-blue-600/[0.03] to-violet-600/[0.03]">
              <div className="flex items-center gap-4 mb-6">
                <div className="w-10 h-10 rounded-2xl bg-blue-500/10 flex items-center justify-center">
                  <span className="material-symbols-outlined text-blue-400 text-[20px]">auto_awesome</span>
                </div>
                <div>
                  <h3 className="text-[10px] font-black text-zinc-400 uppercase tracking-[0.2em]">Neural Query Engine</h3>
                  <p className="text-[11px] text-zinc-500 font-bold uppercase tracking-widest mt-0.5">Translate business intent to relational logic</p>
                </div>
              </div>
              <div className="relative group">
                <input
                  className="w-full bg-black/20 border border-white/5 text-sm py-5 pl-6 pr-32 rounded-2xl focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500/30 text-white placeholder-zinc-600 transition-all font-medium"
                  placeholder="e.g. 'Show me monthly growth rate for the last 6 months'"
                  type="text"
                  value={naturalLanguageQuery}
                  onChange={(event) => setNaturalLanguageQuery(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") {
                      handleNaturalLanguageBuild();
                    }
                  }}
                />
                <button className="absolute right-3 top-3 bottom-3 px-6 bg-blue-600 hover:bg-blue-500 text-white text-[10px] font-black uppercase tracking-widest rounded-xl shadow-lg shadow-blue-600/20 transition-all active:scale-95" onClick={handleNaturalLanguageBuild}>
                  Synthesize
                </button>
              </div>
              {naturalLanguageExplanation ? (
                <div className="mt-6 p-5 bg-white/[0.02] border border-white/5 rounded-2xl text-sm text-zinc-400 italic leading-relaxed">
                  <span className="text-blue-400 font-bold not-italic mr-2">LOGIC:</span> {naturalLanguageExplanation}
                </div>
              ) : null}
            </section>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <section className="glass-card rounded-3xl p-8 border-white/5">
                <h3 className="text-[10px] font-black text-zinc-500 uppercase tracking-[0.2em] mb-6">Execution Status</h3>
                <div className="space-y-3">
                  {stepStatus.map((step) => (
                    <div
                      key={step.id}
                      className={`flex items-center gap-3 p-3 rounded-2xl transition-all border ${
                        step.active
                          ? "bg-blue-600/10 border-blue-500/20 text-blue-400"
                          : step.complete
                            ? "bg-emerald-500/5 border-emerald-500/10 text-emerald-500"
                            : "bg-white/[0.01] border-transparent text-zinc-600"
                      }`}
                    >
                      <span className="material-symbols-outlined text-[18px]">
                        {step.complete ? "check_circle" : step.active ? "pending" : "radio_button_unchecked"}
                      </span>
                      <span className="text-[11px] font-black uppercase tracking-widest">
                        {step.title}{step.optional ? " (Opt)" : ""}
                      </span>
                    </div>
                  ))}
                </div>
              </section>

              <section className="glass-card rounded-3xl p-8 border-white/5">
                <h3 className="text-[10px] font-black text-zinc-500 uppercase tracking-[0.2em] mb-6">Heuristic Guidance</h3>
                <div className="space-y-4">
                  {guidanceHints.slice(0, 2).map((hint) => (
                    <div key={hint} className="text-[11px] font-medium text-zinc-400 leading-relaxed pl-4 border-l-2 border-blue-500/30">
                      {hint}
                    </div>
                  ))}
                </div>
              </section>
            </div>

            <section className="glass-card rounded-3xl p-8 border-white/5">
              <div className="flex items-center justify-between mb-8">
                <div>
                  <h3 className="text-[10px] font-black text-zinc-500 uppercase tracking-[0.2em]">Logic Blueprints</h3>
                  <p className="text-[10px] text-zinc-600 font-bold uppercase tracking-widest mt-1">Accelerate query construction with presets</p>
                </div>
                <div className="flex flex-wrap gap-3">
                  <button className="px-5 py-2.5 bg-white/5 border border-white/10 rounded-xl text-[10px] font-black uppercase tracking-widest text-zinc-400 hover:text-white transition-all disabled:opacity-20 hover:bg-white/10" onClick={applyCountRows} disabled={!activeTable}>
                    Frequency
                  </button>
                  <button className="px-5 py-2.5 bg-white/5 border border-white/10 rounded-xl text-[10px] font-black uppercase tracking-widest text-zinc-400 hover:text-white transition-all disabled:opacity-20 hover:bg-white/10" onClick={applyAverageValue} disabled={numericColumns.length === 0}>
                    Mean Vector
                  </button>
                  <button className="px-5 py-2.5 bg-white/5 border border-white/10 rounded-xl text-[10px] font-black uppercase tracking-widest text-zinc-400 hover:text-white transition-all disabled:opacity-20 hover:bg-white/10" onClick={applyTopCategories} disabled={!activeTable}>
                    Segment Heat
                  </button>
                  <button className="px-5 py-2.5 bg-white/5 border border-white/10 rounded-xl text-[10px] font-black uppercase tracking-widest text-zinc-400 hover:text-white transition-all disabled:opacity-20 hover:bg-white/10" onClick={applyTrendOverTime} disabled={dateColumns.length === 0}>
                    Temporality
                  </button>
                </div>
              </div>
            </section>

            {joinedTables.length > 1 ? (
              <section className="rounded-xl border border-primary/20 bg-primary/5 p-6">
                <h3 className="text-[10px] font-bold uppercase tracking-widest text-primary">Automatic Join Plan</h3>
                <p className="mt-2 text-sm text-on-surface">
                  This query spans multiple tables. The backend will automatically resolve joins across the selected sources.
                </p>
                <div className="mt-4 flex flex-wrap gap-2">
                  {joinedTables.map((tableName) => (
                    <span key={tableName} className="rounded-full bg-surface-container-low px-3 py-1 text-xs font-semibold text-on-surface">
                      {humanizeName(tableName.split(".")[1] ?? tableName)}
                    </span>
                  ))}
                </div>
              </section>
            ) : null}

            <section className="space-y-6">
              <div className="flex items-center gap-4">
                <h3 className="text-[10px] font-black text-white uppercase tracking-[0.3em]">Projection Schema</h3>
                <div className="h-px flex-1 bg-white/5"></div>
              </div>
              <div
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6"
                onDragOver={(event) => {
                  event.preventDefault();
                  setIsDropActive(true);
                }}
                onDragLeave={() => setIsDropActive(false)}
                onDrop={handleDropSelectedFields}
              >
                {builderState.selected.map((item, index) => (
                  <div key={`${item.table}.${item.column}`} className="glass-card flex items-center justify-between p-6 rounded-2xl border-white/5 hover:border-blue-500/30 transition-all group active:scale-[0.98]">
                    <div className="flex flex-col min-w-0">
                      <span className="text-[9px] text-zinc-500 font-black uppercase tracking-widest mb-1 truncate">{item.column}</span>
                      <span className="text-[13px] font-bold text-white tracking-tight">{formatColumnLabel(item.column)}</span>
                      <div className="flex items-center gap-2 mt-3">
                        <div className="relative">
                          <select className="appearance-none bg-white/5 border border-white/10 rounded-lg px-3 py-1.5 text-[10px] font-black uppercase tracking-widest text-blue-400 focus:ring-0 cursor-pointer pr-8 hover:bg-white/10 transition-colors" value={item.mode} onChange={(event) => updateSelected(index, { mode: event.target.value })}>
                            {aggregateOptions.map((option) => (
                              <option key={option.value} value={option.value} className="bg-zinc-900 border-none">
                                {option.label}
                              </option>
                            ))}
                          </select>
                          <span className="material-symbols-outlined absolute right-2 top-1/2 -translate-y-1/2 text-[14px] pointer-events-none text-blue-500/50">expand_more</span>
                        </div>
                      </div>
                    </div>
                    <button className="w-8 h-8 rounded-full flex items-center justify-center text-zinc-600 hover:text-red-400 hover:bg-red-400/10 transition-all opacity-0 group-hover:opacity-100" onClick={() => removeSelected(index)}>
                      <span className="material-symbols-outlined text-[18px]">close</span>
                    </button>
                  </div>
                ))}
                <div className={`flex flex-col items-center justify-center border-2 border-dashed rounded-2xl p-8 transition-all duration-500 ${isDropActive ? "border-blue-500/50 bg-blue-500/10 scale-105" : "border-white/5 bg-white/[0.01]"}`}>
                  <span className="material-symbols-outlined text-2xl text-zinc-700 animate-pulse mb-2">add_circle</span>
                  <span className="text-[10px] font-black text-zinc-500 uppercase tracking-widest">Drop Field Here</span>
                </div>
              </div>
            </section>

            <section className="glass-card rounded-3xl p-8 border-white/5 bg-white/[0.01]">
              <div className="flex items-center justify-between mb-8">
                <div className="flex items-center gap-4">
                  <h3 className="text-[10px] font-black text-white uppercase tracking-[0.3em]">Logic Filters</h3>
                  <div className="w-1.5 h-1.5 rounded-full bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.5)]"></div>
                </div>
                <button className="flex items-center gap-2 px-4 py-2 bg-blue-500/10 hover:bg-blue-500/20 rounded-xl text-[10px] font-black text-blue-400 uppercase tracking-widest transition-all" onClick={addFilter}>
                  <span className="material-symbols-outlined text-[18px]">add</span>
                  Add Variable
                </button>
              </div>
              <div className="space-y-4 relative pl-8 before:absolute before:left-3 before:top-4 before:bottom-4 before:w-px before:bg-white/5">
                {builderState.filters.length === 0 ? (
                  <p className="text-[11px] text-zinc-600 font-bold uppercase tracking-widest italic py-4">No constraints active for this projection</p>
                ) : (
                  builderState.filters.map((filter, index) => (
                    <div key={`${filter.table}.${filter.column}.${index}`} className="flex flex-col md:flex-row items-stretch md:items-center gap-4 bg-white/[0.02] p-4 rounded-2xl border border-white/5 transition-all hover:bg-white/[0.04]">
                      <div className="relative w-full md:w-auto">
                        <select className="w-full appearance-none bg-white/5 border border-white/10 rounded-lg px-4 py-2 text-[11px] font-bold text-zinc-300 focus:ring-0 cursor-pointer pr-10 hover:bg-white/10 transition-colors" value={filter.column} onChange={(event) => updateFilter(index, { column: event.target.value })}>
                          {activeTable?.columns?.map((column) => (
                            <option key={column.column_name} value={column.column_name} className="bg-zinc-900">
                              {formatColumnLabel(column.column_name)}
                            </option>
                          ))}
                        </select>
                        <span className="material-symbols-outlined absolute right-3 top-1/2 -translate-y-1/2 text-[14px] pointer-events-none text-zinc-500">expand_more</span>
                      </div>
                      <div className="relative w-full md:w-auto">
                        <select className="w-full appearance-none bg-white/5 border border-white/10 rounded-lg px-4 py-2 text-[11px] font-black uppercase tracking-widest text-blue-400 focus:ring-0 cursor-pointer pr-10 hover:bg-white/10 transition-colors" value={filter.operator} onChange={(event) => updateFilter(index, { operator: event.target.value })}>
                          {operators.map((operator) => (
                            <option key={operator.value} value={operator.value} className="bg-zinc-900">
                              {operator.label}
                            </option>
                          ))}
                        </select>
                        <span className="material-symbols-outlined absolute right-3 top-1/2 -translate-y-1/2 text-[14px] pointer-events-none text-blue-500/50">expand_more</span>
                      </div>
                      <div className="flex gap-2 w-full md:w-auto flex-1 items-center">
                        <input className="flex-1 w-full bg-black/20 border border-white/5 text-[11px] py-2 px-4 rounded-lg focus:ring-1 focus:ring-blue-500/30 text-white placeholder-zinc-700 font-medium transition-all" type="text" placeholder="Entry value..." value={Array.isArray(filter.value) ? filter.value.join(", ") : filter.value ?? ""} onChange={(event) => updateFilter(index, { value: filter.operator === "in" ? event.target.value.split(",").map((value) => value.trim()).filter(Boolean) : event.target.value })} />
                        <button className="w-9 h-9 shrink-0 flex items-center justify-center text-zinc-600 hover:text-red-400 transition-colors" onClick={() => setBuilderState((current) => ({ ...current, filters: current.filters.filter((_, itemIndex) => itemIndex !== index) }))}>
                          <span className="material-symbols-outlined text-[20px]">delete_sweep</span>
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
              <section className="glass-card rounded-3xl p-8 border-white/5">
                <h3 className="text-[10px] font-black text-zinc-500 uppercase tracking-[0.2em] mb-6">Grouping Vector</h3>
                <div className="space-y-3">
                  {builderState.selected.filter((item) => item.mode === "field").length === 0 ? (
                    <p className="text-[11px] text-zinc-600 font-bold uppercase tracking-widest italic p-4 bg-white/[0.01] rounded-2xl border border-dashed border-white/5 text-center">No segments defined</p>
                  ) : (
                    builderState.selected.filter((item) => item.mode === "field").map((item) => (
                      <div key={`group-${item.column}`} className="flex items-center justify-between p-4 bg-white/[0.02] border border-white/5 rounded-2xl">
                        <div className="flex items-center gap-3">
                          <span className="material-symbols-outlined text-blue-400 text-[18px]">account_tree</span>
                          <span className="text-[11px] font-bold text-zinc-300 tracking-tight">{formatColumnLabel(item.column)}</span>
                        </div>
                        <span className="material-symbols-outlined text-zinc-600 text-[18px]">drag_indicator</span>
                      </div>
                    ))
                  )}
                </div>
              </section>
              <section className="glass-card rounded-3xl p-8 border-white/5">
                <h3 className="text-[10px] font-black text-zinc-500 uppercase tracking-[0.2em] mb-6">Sort Priority</h3>
                <div className="bg-white/[0.02] border border-white/5 rounded-2xl p-4 flex items-center justify-between">
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="material-symbols-outlined text-blue-400 text-[18px]">sort</span>
                    <span className="text-[11px] font-bold text-zinc-300 truncate tracking-tight">{payload.aggregations[0]?.alias ?? formatColumnLabel(payload.selected_fields[0]?.column) ?? "Index Default"}</span>
                  </div>
                  <button className="group px-4 py-2 bg-blue-500/10 rounded-xl flex items-center gap-2 transition-all active:scale-95" onClick={() => setBuilderState((current) => ({ ...current, orderDirection: current.orderDirection === "desc" ? "asc" : "desc" }))}>
                    <span className="text-[10px] font-black text-blue-400 uppercase tracking-widest leading-none">{builderState.orderDirection}</span>
                    <span className="material-symbols-outlined text-[16px] text-blue-400 transform transition-transform group-active:rotate-180">{builderState.orderDirection === "desc" ? "SOUTH" : "NORTH"}</span>
                  </button>
                </div>
              </section>
            </div>

            <section className="glass-card rounded-3xl p-8 border-white/5 space-y-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4">
                  <h3 className="text-[10px] font-black text-white uppercase tracking-[0.3em]">SQL Manifest</h3>
                  <div className={`w-2 h-2 rounded-full animate-pulse shadow-[0_0_10px] ${loadingPreview ? "bg-amber-400 shadow-amber-400/50" : "bg-blue-400 shadow-blue-400/50"}`}></div>
                </div>
                <div className="px-3 py-1 bg-white/5 rounded-full text-[9px] font-black text-zinc-500 uppercase tracking-widest shadow-inner">{loadingPreview ? "Computing Graph..." : preview?.risk?.risk_level ?? "Idle State"}</div>
              </div>
              <div className="p-6 bg-black/40 rounded-2xl border border-white/5 font-mono text-[11px] leading-relaxed text-blue-400/70 shadow-inner group transition-all">
                <pre className="whitespace-pre-wrap break-words">
                  {previewSqlParts.length > 0
                    ? previewSqlParts.map((part, index) => (
                        <span key={`${part.text}-${index}`} className={part.highlighted ? "text-blue-400 font-bold" : ""}>
                          {part.text}
                        </span>
                      ))
                    : "Awaiting projection telemetry to generate SQL map."}
                </pre>
              </div>
              {preview?.risk ? (
                <div className="pt-4 border-t border-white/5 flex items-start gap-4">
                  <span className="material-symbols-outlined text-[20px] text-blue-500/50">info</span>
                  <p className="text-[11px] font-bold text-zinc-500 leading-relaxed uppercase tracking-widest">{preview.risk.reasons.join(" ")}</p>
                </div>
              ) : null}
            </section>
          </div>
        </div>
      </div>
    </StitchShell>
  );
}
