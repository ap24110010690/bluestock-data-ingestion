import { useState } from 'react';
import { Database, Eye, RefreshCw, Upload } from 'lucide-react';
import { StatusText } from '../components/StatusText';
import { UploadCsvModal } from '../components/UploadCsvModal';
import { api, formatUtcTimestamp } from '../services/api';
import type { DatasetInfo, DatasetsResponse } from '../types/api';

interface DataIngestionPageProps {
  data: DatasetsResponse | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => Promise<void>;
}

export function DataIngestionPage({ data, loading, error, onRefresh }: DataIngestionPageProps) {
  const [selectedKey, setSelectedKey] = useState<string>('01_fund_master');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleLoadAll = async (label: string) => {
    setBusyAction(true);
    setBanner(null);
    try {
      const res = await api.loadAllDatasets();
      setBanner({
        type: 'ok',
        text: `${label}: ${res.loaded_count}/${res.expected_datasets} loaded, ${res.failed_count} failed, ${res.not_loaded_count} not loaded.`,
      });
      await onRefresh();
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Dataset load failed',
      });
    } finally {
      setBusyAction(false);
    }
  };

  if (loading && !data) {
    return <div className="h-64 bg-white border border-slate-200 rounded-lg animate-pulse" />;
  }

  if (error && !data) {
    return (
      <div className="bg-white border border-red-200 rounded-lg p-6 text-sm text-red-700">
        {error}
      </div>
    );
  }

  if (!data) return null;

  const selectedDataset: DatasetInfo | undefined =
    data.datasets.find((d) => d.key === selectedKey) || data.datasets[0];

  return (
    <div className="space-y-6">
      {/* Summary Header & Action Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">CSV Dataset Ingestion Console</h2>
          <p className="mt-1 text-xs text-slate-500">
            Raw source directory: <code className="font-mono-tabular bg-slate-100 px-1.5 py-0.5 rounded">{data.raw_datasets_dir}</code>
            {' · '}Originals are never overwritten.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setUploadOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Upload CSV</span>
          </button>
          <button
            type="button"
            disabled={busyAction}
            onClick={() => void handleLoadAll('Load All Datasets')}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Database className="w-3.5 h-3.5" />
            <span>{busyAction ? 'Processing...' : 'Load All Datasets'}</span>
          </button>
          <button
            type="button"
            disabled={busyAction}
            onClick={() => void handleLoadAll('Reload Datasets')}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${busyAction ? 'animate-spin' : ''}`} />
            <span>Reload Datasets</span>
          </button>
        </div>
      </div>

      {banner && (
        <div
          className={`px-4 py-3 text-xs rounded-md border ${
            banner.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {banner.text}
        </div>
      )}

      {/* Ingestion KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Expected Datasets</div>
          <div className="mt-1.5 text-xl font-semibold text-slate-900 font-mono-tabular">
            {data.expected_datasets}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Successfully Loaded</div>
          <div className="mt-1.5 text-xl font-semibold text-emerald-700 font-mono-tabular">
            {data.loaded_count}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Failed Datasets</div>
          <div className="mt-1.5 text-xl font-semibold text-red-700 font-mono-tabular">
            {data.failed_count}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Total Rows Ingested</div>
          <div className="mt-1.5 text-xl font-semibold text-slate-900 font-mono-tabular">
            {data.total_rows.toLocaleString()}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Total Columns</div>
          <div className="mt-1.5 text-xl font-semibold text-slate-900 font-mono-tabular">
            {data.total_columns}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Last Ingestion</div>
          <div className="mt-1.5 text-xs font-medium text-slate-900 font-mono-tabular">
            {formatUtcTimestamp(data.last_ingestion_timestamp)}
          </div>
        </div>
      </div>

      {/* Dataset Status Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">Dataset Status Table</h3>
          <span className="text-xs text-slate-500">Select a row to inspect schema, head(5), missing values &amp; duplicates</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <th className="py-2.5 px-4">#</th>
                <th className="py-2.5 px-4">Canonical Dataset</th>
                <th className="py-2.5 px-4">Actual File</th>
                <th className="py-2.5 px-4">Status</th>
                <th className="py-2.5 px-4 text-right">Rows</th>
                <th className="py-2.5 px-4 text-right">Cols</th>
                <th className="py-2.5 px-4 text-right">Missing</th>
                <th className="py-2.5 px-4 text-right">Duplicates</th>
                <th className="py-2.5 px-4 text-right">Memory (MB)</th>
                <th className="py-2.5 px-4">Ingested At</th>
                <th className="py-2.5 px-4 text-right">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {data.datasets.map((ds) => {
                const isSelected = ds.key === selectedDataset?.key;
                return (
                  <tr
                    key={ds.key}
                    onClick={() => setSelectedKey(ds.key)}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="py-2.5 px-4 font-mono-tabular text-slate-500">{ds.index}</td>
                    <td className="py-2.5 px-4">
                      <div className="font-mono-tabular font-medium text-slate-900">
                        {ds.canonical_filename}
                      </div>
                      <div className="text-[11px] text-slate-500">{ds.display_name}</div>
                    </td>
                    <td className="py-2.5 px-4 font-mono-tabular text-slate-600">
                      {ds.actual_filename || '—'}
                    </td>
                    <td className="py-2.5 px-4">
                      <StatusText status={ds.status} />
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono-tabular text-slate-800">
                      {ds.status === 'SUCCESS' ? ds.rows.toLocaleString() : '—'}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono-tabular text-slate-800">
                      {ds.status === 'SUCCESS' ? ds.columns : '—'}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono-tabular text-slate-800">
                      {ds.status === 'SUCCESS' ? ds.total_missing_values.toLocaleString() : '—'}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono-tabular text-slate-800">
                      {ds.status === 'SUCCESS' ? ds.duplicate_rows.toLocaleString() : '—'}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono-tabular text-slate-600">
                      {ds.status === 'SUCCESS' ? ds.memory_usage_mb.toFixed(3) : '—'}
                    </td>
                    <td className="py-2.5 px-4 font-mono-tabular text-slate-500 whitespace-nowrap">
                      {formatUtcTimestamp(ds.ingestion_timestamp)}
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedKey(ds.key);
                        }}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-blue-600 hover:text-blue-700"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>View</span>
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Selected Dataset Inspection Preview */}
      {selectedDataset && (
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Dataset Inspection: <span className="font-mono-tabular">{selectedDataset.canonical_filename}</span>
              </h3>
              <p className="mt-1 text-xs text-slate-500">{selectedDataset.description}</p>
            </div>
            <StatusText status={selectedDataset.status} />
          </div>

          {selectedDataset.status !== 'SUCCESS' ? (
            <div className="p-5 bg-slate-50 border border-dashed border-slate-300 rounded-md text-xs text-slate-600 space-y-2">
              <div className="font-semibold text-slate-800">
                {selectedDataset.status === 'FAILED' ? 'Dataset Failed to Parse' : 'Dataset Not Loaded'}
              </div>
              <p>{selectedDataset.error}</p>
              <button
                type="button"
                onClick={() => setUploadOpen(true)}
                className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 rounded-md hover:bg-blue-700"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Upload {selectedDataset.canonical_filename}</span>
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                <div className="p-3 bg-slate-50 rounded-md">
                  <div className="text-slate-500">Shape (df.shape)</div>
                  <div className="mt-1 font-mono-tabular font-semibold text-slate-900">
                    ({selectedDataset.rows.toLocaleString()}, {selectedDataset.columns})
                  </div>
                </div>
                <div className="p-3 bg-slate-50 rounded-md">
                  <div className="text-slate-500">Duplicate Rows</div>
                  <div className="mt-1 font-mono-tabular font-semibold text-slate-900">
                    {selectedDataset.duplicate_rows.toLocaleString()}
                  </div>
                </div>
                <div className="p-3 bg-slate-50 rounded-md">
                  <div className="text-slate-500">Total Missing Cells</div>
                  <div className="mt-1 font-mono-tabular font-semibold text-slate-900">
                    {selectedDataset.total_missing_values.toLocaleString()}
                  </div>
                </div>
                <div className="p-3 bg-slate-50 rounded-md">
                  <div className="text-slate-500">Memory Usage</div>
                  <div className="mt-1 font-mono-tabular font-semibold text-slate-900">
                    {selectedDataset.memory_usage_mb.toFixed(4)} MB
                  </div>
                </div>
              </div>

              {/* Schema: dtypes, missing, unique */}
              <div>
                <h4 className="text-xs font-semibold text-slate-700 mb-2">
                  Column Data Types &amp; Missing Value Summary
                </h4>
                <div className="overflow-x-auto border border-slate-200 rounded-md">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                        <th className="py-2 px-3">Column Name</th>
                        <th className="py-2 px-3">Pandas dtype</th>
                        <th className="py-2 px-3 text-right">Missing Values</th>
                        <th className="py-2 px-3 text-right">Unique Values</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selectedDataset.column_names.map((col) => (
                        <tr key={col}>
                          <td className="py-2 px-3 font-mono-tabular font-medium text-slate-900">{col}</td>
                          <td className="py-2 px-3 font-mono-tabular text-slate-600">
                            {selectedDataset.dtypes[col]}
                          </td>
                          <td className="py-2 px-3 text-right font-mono-tabular text-slate-800">
                            {(selectedDataset.missing_values[col] ?? 0).toLocaleString()}
                          </td>
                          <td className="py-2 px-3 text-right font-mono-tabular text-slate-800">
                            {(selectedDataset.unique_values[col] ?? 0).toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* First 5 rows (df.head()) */}
              <div>
                <h4 className="text-xs font-semibold text-slate-700 mb-2">First 5 Rows (df.head())</h4>
                <div className="overflow-x-auto border border-slate-200 rounded-md">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                        {selectedDataset.column_names.map((col) => (
                          <th key={col} className="py-2 px-3 whitespace-nowrap">
                            {col}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {selectedDataset.head.map((row, rIdx) => (
                        <tr key={rIdx} className="hover:bg-slate-50/70">
                          {selectedDataset.column_names.map((col) => (
                            <td key={col} className="py-2 px-3 font-mono-tabular text-slate-700 whitespace-nowrap">
                              {row[col] === null || row[col] === undefined ? (
                                <span className="text-amber-600 italic">NULL</span>
                              ) : (
                                String(row[col])
                              )}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* Ingestion Activity Log */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">Ingestion Activity Log</h3>
          <span className="text-xs text-slate-500 font-mono-tabular">
            {data.activity_log.length} log entries
          </span>
        </div>
        {data.activity_log.length === 0 ? (
          <div className="p-6 text-xs text-slate-500">
            No activity recorded yet. Use Load All Datasets or Upload CSV to generate logs.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
            {data.activity_log.map((entry, idx) => (
              <div key={idx} className="px-6 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs">
                <div className="flex items-center gap-3 min-w-0">
                  <StatusText status={entry.status} />
                  <span className="font-mono-tabular font-medium text-slate-900 shrink-0">
                    {entry.canonical_filename}
                  </span>
                  <span className="text-slate-600 truncate">{entry.message}</span>
                </div>
                <span className="font-mono-tabular text-slate-400 shrink-0">
                  {formatUtcTimestamp(entry.timestamp)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <UploadCsvModal
        open={uploadOpen}
        onClose={() => setUploadOpen(false)}
        datasets={data.datasets}
        onUploaded={(msg) => {
          setBanner({ type: 'ok', text: msg });
          void onRefresh();
        }}
      />
    </div>
  );
}
