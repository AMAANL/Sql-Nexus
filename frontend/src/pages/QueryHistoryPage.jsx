import { useEffect, useState } from "react";
import { History } from "lucide-react";

import Button from "../components/Button";
import { fetchHistory } from "../services/api";

const riskClasses = {
  LOW: "text-emerald-300",
  MEDIUM: "text-amber-300",
  HIGH: "text-rose-300",
};

export default function QueryHistoryPage() {
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadHistory() {
    try {
      setLoading(true);
      setError("");
      setHistory(await fetchHistory());
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadHistory();
  }, []);

  return (
    <section id="query-history" className="mx-auto max-w-7xl px-6 py-10 lg:px-10">
      <div className="mb-8 flex items-center justify-between">
        <div>
          <p className="text-sm uppercase tracking-[0.3em] text-brand-300">Query History</p>
          <h2 className="mt-3 flex items-center gap-3 font-display text-4xl font-semibold text-white">
            <History className="text-brand-300" />
            Past query activity
          </h2>
        </div>
        <Button variant="secondary" onClick={loadHistory}>
          Refresh
        </Button>
      </div>

      {error ? <div className="panel px-6 py-4 text-sm text-rose-300">{error}</div> : null}
      {loading ? (
        <div className="panel px-6 py-10 text-sm text-slate-400">Loading query history...</div>
      ) : (
        <div className="panel overflow-hidden">
          <table className="min-w-full divide-y divide-white/10 text-sm">
            <thead className="bg-white/[0.03] text-left text-slate-300">
              <tr>
                <th className="px-4 py-3">When</th>
                <th className="px-4 py-3">Execution Time</th>
                <th className="px-4 py-3">Rows</th>
                <th className="px-4 py-3">Risk</th>
                <th className="px-4 py-3">Query</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {history.map((entry) => (
                <tr key={entry.id} className="text-slate-200">
                  <td className="px-4 py-3">{new Date(entry.created_at).toLocaleString()}</td>
                  <td className="px-4 py-3">{entry.execution_time.toFixed(3)}s</td>
                  <td className="px-4 py-3">{entry.rows_returned}</td>
                  <td className={`px-4 py-3 font-semibold ${riskClasses[entry.risk_level]}`}>{entry.risk_level}</td>
                  <td className="px-4 py-3">
                    <pre className="max-w-xl overflow-auto whitespace-pre-wrap break-words text-xs text-slate-400">
                      {JSON.stringify(entry.query_config, null, 2)}
                    </pre>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
