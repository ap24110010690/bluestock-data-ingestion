import type {
  DatasetInfo,
  DatasetsResponse,
  FundMasterAnalysisResponse,
  NavSchemeDetail,
  NavSchemesResponse,
  OverviewResponse,
  ValidationReportResponse,
} from '../types/api';

const API_BASE = '/api';

async function requestJson<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${url}`, options);
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    const text = await res.text();
    throw new Error(text || `HTTP ${res.status} error from ${url}`);
  }
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.message || `Request failed with status ${res.status}`);
  }
  return data as T;
}

export const api = {
  getHealth: () => requestJson<{ status: string; timestamp: string }>('/health'),

  getOverview: () => requestJson<OverviewResponse>('/overview'),

  getDatasets: () => requestJson<DatasetsResponse>('/datasets'),

  loadAllDatasets: () =>
    requestJson<DatasetsResponse>('/datasets/load', { method: 'POST' }),

  uploadDatasets: async (files: FileList | File[], datasetKey?: string) => {
    const formData = new FormData();
    Array.from(files).forEach((file) => {
      formData.append('files', file);
    });
    if (datasetKey) {
      formData.append('dataset_key', datasetKey);
    }
    const res = await fetch(`${API_BASE}/datasets/upload`, {
      method: 'POST',
      body: formData,
    });
    const data = await res.json();
    if (!res.ok) {
      throw new Error(data.message || 'CSV upload failed');
    }
    return data as {
      status: string;
      message: string;
      uploads: Array<{
        status: string;
        actual_filename: string;
        matched_dataset_key?: string;
        rows?: number;
        columns?: number;
        error?: string;
      }>;
      datasets_overview: DatasetsResponse;
    };
  },

  inspectDataset: (datasetName: string, limit = 100) =>
    requestJson<{ status: string; dataset: DatasetInfo }>(
      `/datasets/inspect/${encodeURIComponent(datasetName)}?limit=${limit}`
    ),

  getFundMasterAnalysis: () =>
    requestJson<FundMasterAnalysisResponse>('/fund-master/analysis'),

  fetchAllNav: () =>
    requestJson<NavSchemesResponse>('/nav/fetch-all', { method: 'POST' }),

  fetchSingleNav: (schemeCode: string) =>
    requestJson<{ status: string; scheme: NavSchemeDetail }>(
      `/nav/fetch/${encodeURIComponent(schemeCode)}`,
      { method: 'POST' }
    ),

  getNavSchemes: () => requestJson<NavSchemesResponse>('/nav/schemes'),

  getNavDetail: (schemeCode: string, limit = 365) =>
    requestJson<{ status: string; scheme: NavSchemeDetail }>(
      `/nav/${encodeURIComponent(schemeCode)}?limit=${limit}`
    ),

  runValidation: () =>
    requestJson<ValidationReportResponse>('/validation/run', { method: 'POST' }),

  getValidationReport: () =>
    requestJson<ValidationReportResponse>('/validation/report'),

  getInspectionReport: () =>
    requestJson<DatasetsResponse>('/reports/inspection'),

  downloadUrl: (path: string) => `${API_BASE}${path}`,
};

export function formatUtcTimestamp(ts: string | null | undefined): string {
  if (!ts) return '—';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return ts;
  return d.toLocaleString('en-IN', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
}
