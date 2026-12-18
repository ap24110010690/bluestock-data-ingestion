import { useEffect, useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { StatusText } from '../components/StatusText';
import { api, formatUtcTimestamp } from '../services/api';
import type { DatasetInfo, DatasetsResponse } from '../types/api';

interface DatasetExplorerPageProps {
  datasetsOverview: DatasetsResponse | null;
}

export function DatasetExplorerPage({ datasetsOverview }: DatasetExplorerPageProps) {
  const [selectedName, setSelectedName] = useState<string>('01_fund_master');
  const [detail, setDetail] = useState<DatasetInfo | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await api.inspectDataset(selectedName, 200);
        if (active) setDetail(res.dataset);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Failed inspecting dataset');
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, [selectedName]);

  const filteredRows = useMemo(() => {
    const rows = detail?.preview_rows ?? [];
    if (!searchQuery.trim()) return rows;
    const q = searchQuery.toLowerCase();
    return rows.filter((row) =>
      Object.values(row).some((v) => v !== null && String(v).toLowerCase().includes(q))
    );
  }, [detail, searchQuery]);

  const datasets = datasetsOverview?.datasets ?? [];

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">Dataset Explorer</h2>
          <p className="mt-1 text-xs text-slate-500">
            Inspect raw CSV schemas, column types, missingness, uniqueness, and sample records.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <label htmlFor="explorer-dataset-select" className="text-xs font-medium text-slate-600">
            Dataset:
          </label>
          <select
            id="explorer-dataset-select"
            value={selectedName}
            onChange={(e) => {
              setSelectedName(e.target.value);
              setSearchQuery('');
            }}
            className="px-3 py-2 text-xs font-medium bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            {datasets.map((ds) => (
              <option key={ds.key} value={ds.key}>
                {ds.canonical_filename} ({ds.status})
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading && <div className="h-64 bg-white border border-slate-200 rounded-lg animate-pulse" />}

      {error && (
        <div className="bg-white border border-red-200 rounded-lg p-5 text-xs text-red-700">{error}</div>
      )}

      {!loading && detail && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-lg p-6">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-200">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 font-mono-tabular">
                  {detail.canonical_filename}
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  Actual file: <span className="font-mono-tabular">{detail.actual_filename || 'None'}</span>
                  {' · '}Ingested: <span className="font-mono-tabular">{formatUtcTimestamp(detail.ingestion_timestamp)}</span>
                </p>
              </div>
              <StatusText status={detail.status} />
            </div>

            {detail.status !== 'SUCCESS' ? (
              <div className="mt-4 p-6 bg-slate-50 border border-dashed border-slate-300 rounded-md text-xs text-slate-600">
                {detail.error || 'Dataset is not loaded yet.'}
              </div>
            ) : (
              <>
                <div className="mt-4 grid grid-cols-2 sm:grid-cols-5 gap-4 text-xs">
                  <div className="p-3 bg-slate-50 rounded-md">
                    <div className="text-slate-500">Rows</div>
                    <div className="mt-1 font-mono-tabular font-semibold text-slate-900">
                      {detail.rows.toLocaleString()}
                    </div>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-md">
                    <div className="text-slate-500">Columns</div>
                    <div className="mt-1 font-mono-tabular font-semibold text-slate-900">
                      {detail.columns}
                    </div>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-md">
                    <div className="text-slate-500">Missing Values</div>
                    <div className="mt-1 font-mono-tabular font-semibold text-slate-900">
                      {detail.total_missing_values.toLocaleString()}
                    </div>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-md">
                    <div className="text-slate-500">Duplicates</div>
                    <div className="mt-1 font-mono-tabular font-semibold text-slate-900">
                      {detail.duplicate_rows.toLocaleString()}
                    </div>
                  </div>
                  <div className="p-3 bg-slate-50 rounded-md">
                    <div className="text-slate-500">Memory Usage</div>
                    <div className="mt-1 font-mono-tabular font-semibold text-slate-900">
                      {detail.memory_usage_mb.toFixed(3)} MB
                    </div>
                  </div>
                </div>

                {/* Schema Summary */}
                <div className="mt-6">
                  <h4 className="text-xs font-semibold text-slate-700 mb-2">Column Profile</h4>
                  <div className="overflow-x-auto border border-slate-200 rounded-md">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                          <th className="py-2 px-3">Column</th>
                          <th className="py-2 px-3">Type</th>
                          <th className="py-2 px-3 text-right">Unique Values</th>
                          <th className="py-2 px-3 text-right">Missing Values</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {detail.column_names.map((col) => (
                          <tr key={col}>
                            <td className="py-2 px-3 font-mono-tabular font-medium text-slate-900">{col}</td>
                            <td className="py-2 px-3 font-mono-tabular text-slate-600">{detail.dtypes[col]}</td>
                            <td className="py-2 px-3 text-right font-mono-tabular text-slate-800">
                              {(detail.unique_values[col] ?? 0).toLocaleString()}
                            </td>
                            <td className="py-2 px-3 text-right font-mono-tabular text-slate-800">
                              {(detail.missing_values[col] ?? 0).toLocaleString()}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Data Grid Preview */}
                <div className="mt-6">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-3">
                    <h4 className="text-xs font-semibold text-slate-700">
                      Record Preview (up to {detail.preview_limit || 200} rows)
                    </h4>
                    <div className="relative w-full sm:w-64">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Filter preview rows..."
                        className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                    </div>
                  </div>
                  <div className="overflow-x-auto border border-slate-200 rounded-md max-h-[420px]">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                        <tr>
                          {detail.column_names.map((col) => (
                            <th key={col} className="py-2 px-3 whitespace-nowrap">
                              {col}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {filteredRows.map((row, idx) => (
                          <tr key={idx} className="hover:bg-slate-50">
                            {detail.column_names.map((col) => (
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
                        {filteredRows.length === 0 && (
                          <tr>
                            <td
                              colSpan={detail.column_names.length || 1}
                              className="py-6 text-center text-slate-500"
                            >
                              No matching preview rows found.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
