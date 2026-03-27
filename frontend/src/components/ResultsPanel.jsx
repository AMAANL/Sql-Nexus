import { AlertTriangle, Download, FileSpreadsheet, Table2 } from "lucide-react";

import Button from "./Button";

const riskClasses = {
  LOW: "text-emerald-300 border-emerald-400/20 bg-emerald-500/10",
  MEDIUM: "text-amber-300 border-amber-400/20 bg-amber-500/10",
  HIGH: "text-rose-300 border-rose-400/20 bg-rose-500/10",
};

export default function ResultsPanel({
  result,
  builtQuery,
  loading,
  exportLoading,
  canRun,
  pageSize,
  onRun,
  onExport,
  onPreviousPage,
  onNextPage,
}) {
  const rows = result?.data ?? [];
  const pagination = result?.pagination;
  const hasRows = Boolean(rows.length);
  const risk = result?.risk ?? builtQuery?.risk;
  const riskLevel = risk?.risk_level ?? "LOW";
  const riskFactors = risk?.reasons ?? [];

  return (
    <section className="panel p-5">
      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
        <div>
          <div className="mb-3 flex items-center gap-3">
            <Table2 size={18} className="text-brand-300" />
            <h3 className="text-sm font-semibold text-white">Results & Query Plan</h3>
          </div>
          <p className="text-sm text-slate-400">
            Execute the generated query, review the risk signal, and export the resulting dataset.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <Button onClick={onRun} disabled={loading || !canRun}>
            {loading ? "Running..." : "Execute Query"}
          </Button>
          <Button
            variant="secondary"
            className="gap-2"
            onClick={() => onExport("csv")}
            disabled={exportLoading || !canRun}
          >
            <Download size={14} />
            CSV
          </Button>
          <Button
            variant="secondary"
            className="gap-2"
            onClick={() => onExport("xlsx")}
            disabled={exportLoading || !canRun}
          >
            <FileSpreadsheet size={14} />
            Excel
          </Button>
        </div>
      </div>

      <div className="mt-5 grid gap-5 xl:grid-cols-[1.5fr_1fr]">
        <div className="overflow-hidden rounded-3xl border border-white/10">
          <div className="max-h-[28rem] overflow-auto">
            <table className="min-w-full divide-y divide-white/10 text-sm">
              <thead className="bg-white/[0.03] text-left text-slate-300">
                <tr>
                  {(result?.columns ?? []).map((column) => (
                    <th key={column} className="px-4 py-3 font-medium">
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {hasRows ? (
                  rows.map((row, index) => (
                    <tr key={index} className="text-slate-200">
                      {result.columns.map((column) => (
                        <td key={`${index}-${column}`} className="px-4 py-3 align-top">
                          {String(row[column] ?? "")}
                        </td>
                      ))}
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={Math.max(result?.columns?.length ?? 1, 1)} className="px-4 py-12 text-center text-slate-500">
                      Run a query to see rows and exportable results.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {result && (
            <div className="flex items-center justify-between border-t border-white/10 px-4 py-3 text-sm text-slate-400">
              <span>
                Page {pagination.page} · {pagination.total_rows} total rows
              </span>
              <div className="flex gap-2">
                <Button variant="ghost" onClick={onPreviousPage} disabled={pagination.page <= 1 || loading}>
                  Previous
                </Button>
                <Button
                  variant="ghost"
                  onClick={onNextPage}
                  disabled={loading || pagination.page * pagination.page_size >= pagination.total_rows}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>

        <div className="space-y-4">
          <div className={`rounded-3xl border p-4 ${riskClasses[riskLevel]}`}>
            <div className="flex items-center gap-2">
              <AlertTriangle size={16} />
              <span className="text-sm font-semibold">Risk Level: {riskLevel}</span>
            </div>
            <div className="mt-3 space-y-2 text-sm">
              {riskFactors.length > 0 ? (
                riskFactors.map((factor) => <p key={factor}>{factor}</p>)
              ) : (
                <p>No material execution risks detected.</p>
              )}
            </div>
            {risk ? (
              <div className="mt-4 grid gap-2 text-xs opacity-90">
                <p>Estimated Cost: {risk.estimated_cost}</p>
                <p>Estimated Rows: {risk.estimated_rows}</p>
                <p>Scans: {risk.scan_types.join(", ") || "Unknown"}</p>
                <p>Join Count: {risk.join_count}</p>
                <p>Cache: {result?.cache?.hit ? "Hit" : "Miss"}</p>
                <p>Page Size: {pagination?.page_size ?? pageSize}</p>
              </div>
            ) : null}
          </div>

          <div className="rounded-3xl border border-white/10 bg-slate-950/70 p-4">
            <p className="text-xs uppercase tracking-[0.2em] text-slate-500">Generated SQL</p>
            <pre className="mt-3 overflow-auto whitespace-pre-wrap break-words text-xs leading-6 text-slate-300">
              {result?.sql ?? builtQuery?.sql ?? "Build a query to preview SQL output."}
            </pre>
            {builtQuery?.debug ? (
              <pre className="mt-4 overflow-auto whitespace-pre-wrap break-words text-[11px] leading-5 text-slate-500">
                {JSON.stringify(builtQuery.debug, null, 2)}
              </pre>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}
