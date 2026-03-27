import { useEffect, useState } from "react";
import { Clock3, Download, PlayCircle, SaveAll, Trash2 } from "lucide-react";

import Button from "../components/Button";
import {
  deleteReport,
  executeSavedReport,
  getJob,
  getJobDownloadUrl,
  listReports,
  runSavedReportAsync,
} from "../services/api";

export default function SavedReportsPage({ refreshToken, onLoadReport, currentUser }) {
  const [reports, setReports] = useState([]);
  const [jobs, setJobs] = useState({});
  const [results, setResults] = useState({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadReports() {
    try {
      setLoading(true);
      setError("");
      const payload = await listReports();
      setReports(payload);
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadReports();
  }, [refreshToken]);

  useEffect(() => {
    const pendingJobs = Object.values(jobs).filter((job) => job?.status === "pending" || job?.status === "running");
    if (pendingJobs.length === 0) return undefined;

    const interval = setInterval(async () => {
      const nextJobs = {};
      for (const job of pendingJobs) {
        nextJobs[job.job_id] = await getJob(job.job_id);
      }
      setJobs((current) => ({ ...current, ...nextJobs }));
    }, 3000);

    return () => clearInterval(interval);
  }, [jobs]);

  async function handleDelete(reportId) {
    await deleteReport(reportId);
    await loadReports();
  }

  async function handleRun(report) {
    const result = await executeSavedReport(report.id);
    setResults((current) => ({ ...current, [report.id]: result }));
  }

  async function handleRunAsync(report, format = "csv") {
    const job = await runSavedReportAsync(report.id, format);
    setJobs((current) => ({ ...current, [job.job_id]: job }));
  }

  return (
    <section id="saved-reports" className="mx-auto max-w-7xl px-6 py-10 lg:px-10">
      <div className="mb-8 flex items-center justify-between">
        <div>
          <p className="text-sm uppercase tracking-[0.3em] text-brand-300">Saved Reports</p>
          <h2 className="mt-3 font-display text-4xl font-semibold text-white">Reusable reporting templates and background jobs</h2>
        </div>
        <Button variant="secondary" onClick={loadReports}>
          Refresh
        </Button>
      </div>

      {error ? (
        <div className="mb-5 rounded-3xl border border-rose-400/20 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          {error}
        </div>
      ) : null}

      {loading ? (
        <div className="panel px-6 py-10 text-sm text-slate-400">Loading saved reports...</div>
      ) : (
        <div className="space-y-5">
          {reports.length === 0 ? (
            <div className="panel px-6 py-10 text-sm text-slate-400">
              Save a report from the workspace to make it reusable for background jobs and repeat runs.
            </div>
          ) : null}

          {reports.map((report) => {
            const reportResult = results[report.id];
            const activeJobs = Object.values(jobs).filter((job) => job.report_id === report.id);
            return (
              <div key={report.id} className="panel p-5">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div>
                    <div className="flex items-center gap-3">
                      <SaveAll size={18} className="text-brand-300" />
                      <h3 className="text-lg font-semibold text-white">{report.name}</h3>
                    </div>
                    <p className="mt-2 text-sm text-slate-400">Created at {new Date(report.created_at).toLocaleString()}</p>
                    {report.schedule ? (
                      <p className="mt-2 inline-flex items-center gap-2 text-sm text-brand-200">
                        <Clock3 size={14} />
                        Schedule: {report.schedule}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap gap-3">
                    <Button variant="secondary" onClick={() => onLoadReport(report.config)}>
                      Load Into Builder
                    </Button>
                    <Button onClick={() => handleRun(report)}>
                      <PlayCircle size={14} className="mr-2" />
                      Run Now
                    </Button>
                    <Button variant="secondary" onClick={() => handleRunAsync(report, "csv")}>
                      Background CSV
                    </Button>
                    {currentUser.role !== "viewer" ? (
                      <Button variant="ghost" onClick={() => handleDelete(report.id)}>
                        <Trash2 size={14} className="mr-2" />
                        Delete
                      </Button>
                    ) : null}
                  </div>
                </div>

                <pre className="mt-4 overflow-auto whitespace-pre-wrap break-words rounded-2xl border border-white/10 bg-slate-950/70 p-4 text-xs text-slate-400">
                  {JSON.stringify(report.config, null, 2)}
                </pre>

                {reportResult ? (
                  <div className="mt-4 rounded-2xl border border-emerald-400/20 bg-emerald-500/10 p-4 text-sm text-emerald-100">
                    Ran successfully. Page {reportResult.pagination.page} of {Math.max(1, Math.ceil(reportResult.pagination.total_rows / reportResult.pagination.page_size))}.
                    Cache: {reportResult.cache.hit ? " hit" : " miss"}.
                  </div>
                ) : null}

                {activeJobs.length > 0 ? (
                  <div className="mt-4 space-y-3">
                    {activeJobs.map((job) => (
                      <div key={job.job_id} className="rounded-2xl border border-white/10 bg-white/[0.03] p-4 text-sm text-slate-300">
                        <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
                          <div>
                            <p>Job {job.job_id}</p>
                            <p className="text-slate-500">Status: {job.status}</p>
                            {job.error_message ? <p className="text-rose-300">{job.error_message}</p> : null}
                          </div>
                          {job.status === "completed" ? (
                            <a
                              href={getJobDownloadUrl(job.job_id)}
                              className="inline-flex items-center gap-2 rounded-2xl bg-brand-500 px-4 py-2 text-sm font-semibold text-white"
                            >
                              <Download size={14} />
                              Download
                            </a>
                          ) : null}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
