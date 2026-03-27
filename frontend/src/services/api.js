const API_BASE = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:8000";
const MOCK_USER = import.meta.env.VITE_MOCK_USER ?? "analyst";
const MOCK_ROLE = import.meta.env.VITE_MOCK_ROLE ?? "";

async function request(path, options = {}) {
  const isFormData = options.body instanceof FormData;
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      "X-Mock-User": MOCK_USER,
      ...(MOCK_ROLE ? { "X-Mock-Role": MOCK_ROLE } : {}),
      ...(isFormData ? {} : { "Content-Type": "application/json" }),
      ...(options.headers ?? {}),
    },
  });

  if (!response.ok) {
    const payload = await response.json().catch(() => ({ detail: "Request failed" }));
    throw new Error(payload.detail ?? "Request failed");
  }

  return response;
}

export async function fetchSchema() {
  const response = await request("/schema");
  return response.json();
}

export async function listDatasets() {
  const response = await request("/datasets");
  return response.json();
}

export async function uploadDataset({ file, name }) {
  const formData = new FormData();
  formData.append("file", file);
  if (name?.trim()) {
    formData.append("name", name.trim());
  }
  const response = await request("/datasets/upload", {
    method: "POST",
    body: formData,
  });
  return response.json();
}

export async function deleteDataset(datasetId) {
  const response = await request(`/datasets/${datasetId}`, {
    method: "DELETE",
  });
  return response.json();
}

export async function buildQuery(payload) {
  const response = await request("/query/build", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return response.json();
}

export async function executeQuery(payload) {
  const response = await request("/query/execute", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return response.json();
}

export async function exportQuery(payload) {
  const response = await request("/export", {
    method: "POST",
    body: JSON.stringify(payload),
    headers: {},
  });
  return response.blob();
}

export async function saveReport(payload) {
  const response = await request("/reports/save", {
    method: "POST",
    body: JSON.stringify(payload),
  });
  return response.json();
}

export async function listReports() {
  const response = await request("/reports");
  return response.json();
}

export async function deleteReport(reportId) {
  const response = await request(`/reports/${reportId}`, {
    method: "DELETE",
  });
  return response.json();
}

export async function executeSavedReport(reportId) {
  const response = await request(`/reports/${reportId}/execute`, {
    method: "POST",
  });
  return response.json();
}

export async function runSavedReportAsync(reportId, format = "csv") {
  const response = await request(`/reports/${reportId}/run-async?format=${format}`, {
    method: "POST",
  });
  return response.json();
}

export async function getJob(jobId) {
  const response = await request(`/jobs/${jobId}`);
  return response.json();
}

export function getJobDownloadUrl(jobId) {
  return `${API_BASE}/jobs/${jobId}/download`;
}

export async function fetchHistory() {
  const response = await request("/history");
  return response.json();
}

export async function fetchAuditLogs() {
  const response = await request("/audit");
  return response.json();
}

export function getCurrentMockUser() {
  return {
    username: MOCK_USER,
    role: MOCK_ROLE || (MOCK_USER === "admin" ? "admin" : MOCK_USER === "viewer" ? "viewer" : "analyst"),
  };
}
