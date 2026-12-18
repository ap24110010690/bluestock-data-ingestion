const API_BASE = "/api";
async function requestJson(url, options) {
  const res = await fetch(`${API_BASE}${url}`, options);
  const contentType = res.headers.get("content-type") || "";
  if (!contentType.includes("application/json")) {
    const text = await res.text();
    throw new Error(text || `HTTP ${res.status} error from ${url}`);
  }
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || `Request failed with status ${res.status}`);
  }
  return data;
}
const api = {
  getHealth: () => requestJson("/health"),
  getOverview: () => requestJson("/overview"),
  getDatasets: () => requestJson("/datasets"),
  loadAllDatasets: () => requestJson("/datasets/load", { method: "POST" }),
  uploadDatasets: async (files, datasetKey) => {
    const formData = new FormData();
    Array.from(files).forEach((file) => {
      formData.append("files", file);
    });
    if (datasetKey) {
      formData.append("dataset_key", datasetKey);
    }
    const res = await fetch(`${API_BASE}/datasets/upload`, {
      method: "POST",
      body: formData
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || "CSV upload failed");
    }
    return data;
  },
  inspectDataset: (datasetName, limit = 100) => requestJson(
    `/datasets/inspect/${encodeURIComponent(datasetName)}?limit=${limit}`
  ),
  getFundMasterAnalysis: () => requestJson("/fund-master/analysis"),
  fetchAllNav: () => requestJson("/nav/fetch-all", { method: "POST" }),
  fetchSingleNav: (schemeCode) => requestJson(
    `/nav/fetch/${encodeURIComponent(schemeCode)}`,
    { method: "POST" }
  ),
  getNavSchemes: () => requestJson("/nav/schemes"),
  getNavDetail: (schemeCode, limit = 365) => requestJson(
    `/nav/${encodeURIComponent(schemeCode)}?limit=${limit}`
  ),
  runValidation: () => requestJson("/validation/run", { method: "POST" }),
  getValidationReport: () => requestJson("/validation/report"),
  getInspectionReport: () => requestJson("/reports/inspection"),
  downloadUrl: (path) => `${API_BASE}${path}`
};
function formatUtcTimestamp(ts) {
  if (!ts) return "\u2014";
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return ts;
  return d.toLocaleString("en-IN", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false
  });
}
export {
  api,
  formatUtcTimestamp
};
