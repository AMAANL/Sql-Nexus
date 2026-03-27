import StitchShell from "../components/StitchShell";
import {
  buildQueryPayload,
  buildResultColumnLabel,
  buildResultExplanation,
  datasetNeedsBetterLabels,
  downloadBlob,
  getSqlHighlightedParts,
} from "../lib/reportBuilder";
import { executeQuery, exportQuery } from "../services/api";

export default function StitchResultsPage({ onNavigate, result, builderState, setBuilderState, setResult }) {
  const payload = buildQueryPayload(builderState);
  const sqlParts = getSqlHighlightedParts(result?.sql);
  const weakColumns = datasetNeedsBetterLabels(result?.columns?.map((columnName) => ({ column_name: columnName })) ?? []);
  const explanation = buildResultExplanation({
    builderState,
    activeTable: builderState.baseTable ? { table_schema: builderState.baseTable.split(".")[0], table_name: builderState.baseTable.split(".")[1] } : null,
  });

  async function handleExport(format) {
    const blob = await exportQuery({ query: payload, format });
    downloadBlob(blob, `dynamic-results.${format === "xlsx" ? "xlsx" : "csv"}`);
  }

  async function changePage(nextPage) {
    const nextResult = await executeQuery({
      ...payload,
      page: nextPage,
      page_size: builderState.pageSize,
    });
    setBuilderState((current) => ({ ...current, page: nextPage }));
    setResult(nextResult);
  }

  return (
    <StitchShell
      currentPage="results"
      onNavigate={onNavigate}
      topActions={
        <div className="flex items-center gap-2 md:gap-6 overflow-x-auto scrollbar-hide">
          <div className="flex items-center bg-white/5 border border-white/10 px-4 py-2 rounded-xl backdrop-blur-md">
            <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-500 mr-3">Compute Risk:</span>
            <span className={`flex items-center text-[10px] font-black uppercase tracking-widest ${result?.risk?.risk_level === "HIGH" ? "text-red-400" : "text-emerald-400"}`}>
              <span className={`w-1.5 h-1.5 rounded-full mr-2 shadow-[0_0_8px] ${result?.risk?.risk_level === "HIGH" ? "bg-red-400 shadow-red-400/50" : "bg-emerald-400 shadow-emerald-400/50"}`}></span>
              {result?.risk?.risk_level ?? "LOW"}
            </span>
          </div>
          <button className="px-5 py-2.5 text-[11px] font-bold uppercase tracking-widest border border-white/10 rounded-xl bg-white/5 hover:bg-white/10 text-zinc-300 transition-all disabled:opacity-30" onClick={() => handleExport("csv")} disabled={!result}>
            Export CSV
          </button>
          <button className="px-5 py-2.5 text-[11px] font-bold uppercase tracking-widest bg-gradient-to-br from-blue-600 to-violet-600 text-white rounded-xl shadow-xl shadow-blue-500/20 hover:scale-[1.02] active:scale-[0.98] transition-all disabled:opacity-50" onClick={() => handleExport("xlsx")} disabled={!result}>
            Export XLSX
          </button>
        </div>
      }
    >
      <main className="flex-1 overflow-y-auto p-4 md:p-10 bg-transparent min-w-0">
        <div className="max-w-7xl mx-auto space-y-10">
          <div className="space-y-1">
            <h1 className="text-4xl font-black tracking-tighter text-white">Execution Result</h1>
            <p className="text-zinc-500 text-sm font-medium tracking-wide">Structured output from the FastAPI reporting engine.</p>
          </div>

          <div className="glass-card rounded-2xl p-8 border-blue-500/10 bg-blue-500/[0.02]">
            <h3 className="text-[10px] font-bold uppercase tracking-[0.2em] text-blue-400 mb-3">Analysis Logic</h3>
            <p className="text-sm text-zinc-300 leading-relaxed font-medium">{explanation}</p>
          </div>

          {weakColumns ? (
            <div className="rounded-2xl border border-amber-500/20 bg-amber-500/10 px-6 py-4 text-sm font-medium text-amber-400 backdrop-blur-md">
              Dataset naming detected as non-descriptive. AI mapping may be required for deeper insights.
            </div>
          ) : null}

          {!result ? (
            <div className="glass-card rounded-2xl p-10 text-center space-y-4">
              <span className="material-symbols-outlined text-4xl text-zinc-600">query_stats</span>
              <p className="text-sm font-bold text-zinc-500 uppercase tracking-widest">No Active Telemetry</p>
            </div>
          ) : (
            <>
              <div className="glass-card rounded-2xl overflow-x-auto min-w-0">
                <table className="w-full text-left border-collapse min-w-[600px]">
                  <thead>
                    <tr className="bg-white/5 border-b border-white/5">
                      {result.columns.map((column) => (
                        <th key={column} className="px-8 py-5 text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-500">
                          <div className="text-zinc-300">{buildResultColumnLabel(column)}</div>
                          {buildResultColumnLabel(column) !== column ? <div className="mt-1 normal-case opacity-40 font-mono text-[9px]">{column}</div> : null}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.02]">
                    {result.data.length === 0 ? (
                      <tr>
                        <td colSpan={result.columns.length || 1} className="px-8 py-10 text-sm text-zinc-500 italic text-center uppercase tracking-widest">
                          Null Response Vector
                        </td>
                      </tr>
                    ) : (
                      result.data.map((row, index) => (
                        <tr key={index} className="hover:bg-white/[0.02] transition-colors group">
                          {result.columns.map((column) => (
                            <td key={`${index}-${column}`} className="px-8 py-6 text-sm text-zinc-400 group-hover:text-white transition-colors">
                              {String(row[column] ?? "")}
                            </td>
                          ))}
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <div className="flex items-center justify-between px-2">
                <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-500">
                  Buffer: {result.pagination.page} <span className="mx-2">/</span> {result.pagination.total_rows} Records <span className="mx-2">/</span> {result.cache.hit ? "Cached" : "Live"}
                </div>
                <div className="flex gap-4">
                  <button className="px-5 py-2.5 bg-white/5 border border-white/10 rounded-xl text-[10px] font-black uppercase tracking-widest text-zinc-400 hover:text-white transition-all disabled:opacity-20" onClick={() => changePage(Math.max(1, result.pagination.page - 1))} disabled={result.pagination.page <= 1}>
                    Previous
                  </button>
                  <button className="px-5 py-2.5 bg-white/5 border border-white/10 rounded-xl text-[10px] font-black uppercase tracking-widest text-zinc-400 hover:text-white transition-all disabled:opacity-20" onClick={() => changePage(result.pagination.page + 1)} disabled={result.pagination.page * result.pagination.page_size >= result.pagination.total_rows}>
                    Next
                  </button>
                </div>
              </div>

              <div className="glass-card rounded-2xl p-8 space-y-6">
                <div className="flex items-center justify-between border-b border-white/5 pb-4">
                  <h3 className="text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-500">System Trace</h3>
                  <div className="px-3 py-1 bg-white/5 rounded-full text-[9px] font-black uppercase tracking-widest text-blue-400">{result.risk.risk_level} Operation</div>
                </div>
                <div className="space-y-2">
                  <p className="text-[11px] font-bold text-zinc-400 leading-relaxed uppercase tracking-widest">{result.risk.reasons.join(" ")}</p>
                  <div className="p-6 bg-black/40 rounded-xl border border-white/5 font-mono text-[11px] leading-relaxed text-blue-400/80">
                    <pre className="whitespace-pre-wrap break-words">
                      {sqlParts.length > 0
                        ? sqlParts.map((part, index) => (
                            <span key={`${part.text}-${index}`} className={part.highlighted ? "text-blue-400 font-bold" : ""}>
                              {part.text}
                            </span>
                          ))
                        : result.sql}
                    </pre>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </main>
    </StitchShell>
  );
}
