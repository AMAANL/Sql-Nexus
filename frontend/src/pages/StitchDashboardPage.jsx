import { useEffect, useMemo, useState } from "react";

import StitchShell from "../components/StitchShell";
import Button from "../components/Button";
import { fetchHistory, listReports } from "../services/api";
import { TypingText, PulseBadge, FadeIn } from "../components/MicroInteractions";

export default function StitchDashboardPage({ onNavigate, onOpenBuilder }) {
  const [history, setHistory] = useState([]);
  const [reports, setReports] = useState([]);
  const [error, setError] = useState("");

  useEffect(() => {
    async function load() {
      try {
        const [historyPayload, reportsPayload] = await Promise.all([fetchHistory(), listReports()]);
        setHistory(historyPayload);
        setReports(reportsPayload);
      } catch (loadError) {
        setError(loadError.message);
      }
    }
    load();
  }, []);

  const metrics = useMemo(() => {
    const totalRows = history.reduce((sum, item) => sum + item.rows_returned, 0);
    const avgExecution = history.length
      ? Math.round((history.reduce((sum, item) => sum + item.execution_time, 0) / history.length) * 1000)
      : 0;
    return {
      totalRows,
      avgExecution,
    };
  }, [history]);

  return (
    <StitchShell
      currentPage="dashboard"
      onNavigate={onNavigate}
      topActions={
        <div className="flex items-center gap-4">
          <button className="text-zinc-400 font-bold text-[10px] uppercase tracking-widest px-4 py-2 bg-white/5 rounded-xl border border-white/10 hover:border-white/20 transition-all" onClick={onOpenBuilder}>
            Action Center
          </button>
        </div>
      }
    >
      <main className="flex-1 overflow-y-auto p-4 md:p-10 bg-transparent min-w-0">
        <div className="max-w-7xl mx-auto space-y-10">
          <div className="flex flex-col md:flex-row justify-between items-end gap-6">
            <div className="space-y-1">
              <h1 className="text-4xl font-black tracking-tighter text-white">
                <TypingText text="System Insight" />
              </h1>
              <p className="text-zinc-500 text-sm font-medium tracking-wide">Live operational metrics and engine telemetry.</p>
            </div>
            <div className="flex gap-4">
              <button className="px-6 py-3 bg-gradient-to-br from-blue-600 to-violet-600 text-white rounded-xl text-xs font-bold uppercase tracking-widest shadow-xl shadow-blue-500/20 hover:scale-[1.02] active:scale-[0.98] transition-all" onClick={onOpenBuilder}>
                Generate Report
              </button>
            </div>
          </div>

          {error ? <div className="rounded-2xl border border-red-500/20 bg-red-500/10 px-6 py-4 text-sm font-medium text-red-400 backdrop-blur-md">{error}</div> : null}

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <FadeIn delay={200} className="md:col-span-2">
              <div className="p-8 h-full glass-card rounded-2xl flex flex-col justify-between group">
                <div className="flex justify-between items-start">
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-500 mb-2">Total Vectors Processed</div>
                    <div className="text-5xl font-black tracking-tighter text-white group-hover:accent-gradient-text transition-all duration-500">{metrics.totalRows || 0}</div>
                  </div>
                  <div className="p-3 bg-blue-500/10 text-blue-400 rounded-2xl border border-blue-500/20">
                    <span className="material-symbols-outlined text-[24px]">database</span>
                  </div>
                </div>
                <div className="mt-6 flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-emerald-400">
                  <span className="material-symbols-outlined text-sm">trending_up</span>
                  Dynamic Throughput
                </div>
              </div>
            </FadeIn>
            <FadeIn delay={300}>
              <div className="h-full p-8 glass-card rounded-2xl flex flex-col justify-between">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-500 mb-2">Latency</div>
                  <div className="text-3xl font-bold tracking-tight text-white">{metrics.avgExecution}<span className="text-blue-400 ml-1 text-xl">ms</span></div>
                </div>
                <div className="mt-6 flex items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-zinc-500">
                  <PulseBadge>
                    <span className="material-symbols-outlined text-sm">bolt</span>
                  </PulseBadge>
                  P99 Response
                </div>
              </div>
            </FadeIn>

          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 items-start min-w-0">
            <div className="lg:col-span-2 space-y-6 min-w-0">
              <div className="flex justify-between items-center px-2">
                <h3 className="text-xs font-bold uppercase tracking-[0.2em] text-zinc-400">Recent Telemetry</h3>
              </div>
              <div className="glass-card rounded-2xl overflow-x-auto min-w-0">
                <table className="w-full text-left border-collapse min-w-[600px]">
                  <thead>
                    <tr className="bg-white/5 border-b border-white/5">
                      <th className="px-8 py-5 text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-500">Operation</th>
                      <th className="px-8 py-5 text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-500">Status</th>
                      <th className="px-8 py-5 text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-500">Execution</th>
                      <th className="px-8 py-5 text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-500 text-right">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/[0.02]">
                    {history.slice(0, 4).map((item) => (
                      <tr key={item.id} className="hover:bg-white/[0.02] transition-colors group">
                        <td className="px-4 py-6 whitespace-nowrap">
                          <div className="text-sm font-bold text-white group-hover:text-blue-400 transition-colors uppercase tracking-tight">Query Executed</div>
                          <div className="text-[10px] text-zinc-500 uppercase font-bold tracking-widest mt-1">{item.query_config.base_table}</div>
                        </td>
                        <td className="px-4 py-6 whitespace-nowrap">
                          <span className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-[9px] font-black uppercase tracking-widest border ${
                            item.risk_level === "HIGH" ? "bg-red-500/10 text-red-400 border-red-500/20" : item.risk_level === "MEDIUM" ? "bg-amber-500/10 text-amber-400 border-amber-500/20" : "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                          }`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${
                              item.risk_level === "HIGH" ? "bg-red-400 shadow-[0_0_8px_rgba(248,113,113,0.5)]" : item.risk_level === "MEDIUM" ? "bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.5)]" : "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.5)]"
                            }`}></span>
                            {item.risk_level} Risk
                          </span>
                        </td>
                        <td className="px-4 py-6 text-sm font-mono text-zinc-400 whitespace-nowrap">{(item.execution_time * 1000).toFixed(0)}ms</td>
                        <td className="px-4 py-6 text-[10px] font-bold text-zinc-500 text-right uppercase tracking-widest whitespace-nowrap">{new Date(item.created_at).toLocaleTimeString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="space-y-6">
              <div className="flex justify-between items-center px-2">
                <h3 className="text-xs font-bold uppercase tracking-[0.2em] text-zinc-400">Stored Nodes</h3>
              </div>
              <div className="glass-card rounded-2xl p-4 space-y-2">
                {reports.slice(0, 4).map((report) => (
                  <div key={report.id} className="p-4 hover:bg-white/5 rounded-xl transition-all cursor-pointer group border border-transparent hover:border-white/5" onClick={onOpenBuilder}>
                    <div className="flex items-start gap-4">
                      <div className="p-2.5 bg-white/5 text-zinc-400 rounded-lg group-hover:bg-blue-500/10 group-hover:text-blue-400 transition-colors">
                        <span className="material-symbols-outlined text-[20px]">dataset</span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="text-xs font-bold text-white group-hover:text-blue-400 transition-colors break-words uppercase tracking-widest">{report.name}</div>
                        <div className="text-[10px] text-zinc-500 font-bold uppercase tracking-widest mt-1">Saved Report</div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </main>
    </StitchShell>
  );
}
