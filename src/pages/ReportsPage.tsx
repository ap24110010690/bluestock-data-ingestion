import { useEffect, useState } from 'react';
import { Download, FileText } from 'lucide-react';
import { StatusText } from '../components/StatusText';
import { api, formatUtcTimestamp } from '../services/api';
import type { DatasetsResponse, ValidationReportResponse } from '../types/api';

export function ReportsPage() {
  const [inspection, setInspection] = useState<DatasetsResponse | null>(null);
  const [validation, setValidation] = useState<ValidationReportResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const [insp, val] = await Promise.all([
          api.getInspectionReport(),
          api.getValidationReport(),
        ]);
        if (active) {
          setInspection(insp);
          setValidation(val);
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Failed loading reports');
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  if (loading && !inspection) {
    return <div className="h-64 bg-white border border-slate-200 rounded-lg animate-pulse" />;
  }

  if (error) {
    return <div className="bg-white border border-red-200 rounded-lg p-6 text-xs text-red-700">{error}</div>;
  }

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-5">
        <h2 className="text-base font-semibold text-slate-900">Generated Audit &amp; Quality Reports</h2>
        <p className="mt-1 text-xs text-slate-500">
          Download Python-generated inspection and AMFI data quality reports saved in <code className="font-mono-tabular">reports/</code>.
        </p>
      </div>

      {/* Report Download Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Dataset Inspection Report */}
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <FileText className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Dataset Inspection Report</h3>
                <p className="mt-1 text-xs text-slate-500">
                  Shape, dtypes, missing value counts, duplicate rows, and memory footprint across all 10 datasets.
                </p>
              </div>
            </div>
          </div>

          {inspection && (
            <div className="grid grid-cols-3 gap-3 text-xs pt-2">
              <div className="p-3 bg-slate-50 rounded-md">
                <div className="text-slate-500">Loaded</div>
                <div className="mt-1 font-mono-tabular font-semibold text-slate-900">
                  {inspection.loaded_count} / {inspection.expected_datasets}
                </div>
              </div>
              <div className="p-3 bg-slate-50 rounded-md">
                <div className="text-slate-500">Total Rows</div>
                <div className="mt-1 font-mono-tabular font-semibold text-slate-900">
                  {inspection.total_rows.toLocaleString()}
                </div>
              </div>
              <div className="p-3 bg-slate-50 rounded-md">
                <div className="text-slate-500">Generated</div>
                <div className="mt-1 font-mono-tabular text-slate-700 text-[11px]">
                  {formatUtcTimestamp(inspection.last_ingestion_timestamp)}
                </div>
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-100">
            <a
              href={api.downloadUrl('/reports/inspection?download=txt')}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 rounded-md hover:bg-blue-700"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Report (.txt)</span>
            </a>
            <a
              href={api.downloadUrl('/reports/inspection?download=csv')}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download Summary (.csv)</span>
            </a>
            <a
              href={api.downloadUrl('/reports/inspection?download=json')}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Download JSON</span>
            </a>
          </div>
        </div>

        {/* Data Quality Report */}
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-start gap-3">
              <FileText className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-semibold text-slate-900">AMFI Data Quality Report</h3>
                <p className="mt-1 text-xs text-slate-500">
                  Cross-validation results comparing <code className="font-mono-tabular">01_fund_master.csv</code> and{' '}
                  <code className="font-mono-tabular">02_nav_history.csv</code>.
                </p>
              </div>
            </div>
            {validation && <StatusText status={validation.overall_validation_status} />}
          </div>

          {validation?.available && validation.metrics ? (
            <>
              <div className="grid grid-cols-3 gap-3 text-xs pt-2">
                <div className="p-3 bg-slate-50 rounded-md">
                  <div className="text-slate-500">Records Checked</div>
                  <div className="mt-1 font-mono-tabular font-semibold text-slate-900">
                    {validation.metrics.total_records_checked.toLocaleString()}
                  </div>
                </div>
                <div className="p-3 bg-slate-50 rounded-md">
                  <div className="text-slate-500">Matched Codes</div>
                  <div className="mt-1 font-mono-tabular font-semibold text-emerald-700">
                    {validation.metrics.valid_matched_scheme_codes.toLocaleString()}
                  </div>
                </div>
                <div className="p-3 bg-slate-50 rounded-md">
                  <div className="text-slate-500">Invalid NAVs</div>
                  <div className="mt-1 font-mono-tabular font-semibold text-slate-900">
                    {validation.metrics.invalid_nav_values_count.toLocaleString()}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-slate-100">
                <a
                  href={api.downloadUrl('/validation/report?download=csv')}
                  className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 rounded-md hover:bg-blue-700"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>data_quality_report.csv</span>
                </a>
                <a
                  href={api.downloadUrl('/validation/report?download=txt')}
                  className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>data_quality_summary.txt</span>
                </a>
              </div>
            </>
          ) : (
            <div className="p-4 bg-slate-50 border border-dashed border-slate-300 rounded-md text-xs text-slate-600">
              {validation?.message || 'Run AMFI Validation once 01_fund_master.csv and 02_nav_history.csv are loaded to enable report downloads.'}
            </div>
          )}
        </div>
      </div>

      {/* Live Inspection Table Preview */}
      {inspection && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-slate-900">Dataset Inspection Summary Matrix</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="py-2.5 px-4">Dataset</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4">Actual Filename</th>
                  <th className="py-2.5 px-4 text-right">Rows</th>
                  <th className="py-2.5 px-4 text-right">Columns</th>
                  <th className="py-2.5 px-4 text-right">Missing</th>
                  <th className="py-2.5 px-4 text-right">Duplicates</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {inspection.datasets.map((ds) => (
                  <tr key={ds.key} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-mono-tabular font-medium text-slate-900">
                      {ds.canonical_filename}
                    </td>
                    <td className="py-2.5 px-4">
                      <StatusText status={ds.status} />
                    </td>
                    <td className="py-2.5 px-4 font-mono-tabular text-slate-600">
                      {ds.actual_filename || '—'}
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
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
