import { useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";

import Button from "../components/Button";
import { fetchAuditLogs } from "../services/api";

export default function AuditLogsPage({ visible }) {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function loadLogs() {
    try {
      setLoading(true);
      setError("");
      setLogs(await fetchAuditLogs());
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (visible) {
      loadLogs();
    }
  }, [visible]);

  if (!visible) return null;

  return (
    <section id="audit-logs" className="mx-auto max-w-7xl px-6 py-10 lg:px-10">
      <div className="mb-8 flex items-center justify-between">
        <div>
          <p className="text-sm uppercase tracking-[0.3em] text-brand-300">Admin Audit</p>
          <h2 className="mt-3 flex items-center gap-3 font-display text-4xl font-semibold text-white">
            <ShieldCheck className="text-brand-300" />
            Audit trail
          </h2>
        </div>
        <Button variant="secondary" onClick={loadLogs}>
          Refresh
        </Button>
      </div>

      {error ? <div className="panel px-6 py-4 text-sm text-rose-300">{error}</div> : null}
      {loading ? (
        <div className="panel px-6 py-10 text-sm text-slate-400">Loading audit logs...</div>
      ) : (
        <div className="panel overflow-hidden">
          <table className="min-w-full divide-y divide-white/10 text-sm">
            <thead className="bg-white/[0.03] text-left text-slate-300">
              <tr>
                <th className="px-4 py-3">Timestamp</th>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">Action</th>
                <th className="px-4 py-3">Metadata</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5">
              {logs.map((entry) => (
                <tr key={entry.id} className="text-slate-200">
                  <td className="px-4 py-3">{new Date(entry.timestamp).toLocaleString()}</td>
                  <td className="px-4 py-3">{entry.user_id}</td>
                  <td className="px-4 py-3">{entry.action}</td>
                  <td className="px-4 py-3">
                    <pre className="max-w-xl overflow-auto whitespace-pre-wrap break-words text-xs text-slate-400">
                      {JSON.stringify(entry.metadata, null, 2)}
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
