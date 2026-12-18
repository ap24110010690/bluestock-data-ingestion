import { useEffect, useState } from 'react';
import { Download, Play } from 'lucide-react';
import { StatusText } from '../components/StatusText';
import { api, formatUtcTimestamp } from '../services/api';
import type { ValidationReportResponse } from '../types/api';

interface DataValidationPageProps {
  onValidationUpdated?: () => Promise<void>;
}

export function DataValidationPage({ onValidationUpdated }: DataValidationPageProps) {
  const [report, setReport] = useState<ValidationReportResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchReport = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getValidationReport();
      setReport(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed loading validation report');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchReport();
  }, []);

  const handleRunValidation = async () => {
    setRunning(true);
    setError(null);
    try {
      const res = await api.runValidation();
      setReport(res);
      if (onValidationUpdated) {
        await onValidationUpdated();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Validation execution failed');
    } finally {
      setRunning(false);
    }
  };

  if (loading && !report) {
    return <div className="h-64 bg-white border border-slate-200 rounded-lg animate-pulse" />;
  }

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            AMFI Scheme Code &amp; NAV Data Validation
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Cross-validates <code className="font-mono-tabular">01_fund_master.csv</code> against{' '}
            <code className="font-mono-tabular">02_nav_history.csv</code> and generates quality reports in{' '}
            <code className="font-mono-tabular">reports/</code>.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={running}
            onClick={() => void handleRunValidation()}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Play className="w-3.5 h-3.5" />
            <span>{running ? 'Running Checks...' : 'Run Validation'}</span>
          </button>

          {report?.available && (
            <>
              <a
                href={api.downloadUrl('/validation/report?download=csv')}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download CSV</span>
              </a>
              <a
                href={api.downloadUrl('/validation/report?download=txt')}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download TXT</span>
              </a>
            </>
          )}
        </div>
      </div>

      {error && (
        <div className="bg-white border border-red-200 rounded-lg p-4 text-xs text-red-700">{error}</div>
      )}

      {report && !report.available && (
        <div className="bg-white border border-slate-200 rounded-lg p-8 text-center">
          <div className="inline-flex mb-2">
            <StatusText status={report.overall_validation_status} />
          </div>
          <h3 className="text-base font-semibold text-slate-900">Validation Prerequisites Missing</h3>
          <p className="mt-1 text-xs text-slate-500 max-w-lg mx-auto">{report.message}</p>
        </div>
      )}

      {report && report.available && report.metrics && (
        <>
          {/* Status & Summary KPIs */}
          <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-4">
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs text-slate-500">Overall Status</div>
              <div className="mt-2">
                <StatusText status={report.overall_validation_status} />
              </div>
              <div className="mt-2 text-[11px] text-slate-400 font-mono-tabular">
                {formatUtcTimestamp(report.validation_timestamp)}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs text-slate-500">Total Records Checked</div>
              <div className="mt-1.5 text-xl font-semibold text-slate-900 font-mono-tabular">
                {report.metrics.total_records_checked.toLocaleString()}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs text-slate-500">Valid Matched Codes</div>
              <div className="mt-1.5 text-xl font-semibold text-emerald-700 font-mono-tabular">
                {report.metrics.valid_matched_scheme_codes.toLocaleString()}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs text-slate-500">Missing Scheme Codes</div>
              <div className="mt-1.5 text-xl font-semibold text-slate-900 font-mono-tabular">
                {report.metrics.missing_scheme_codes_count.toLocaleString()}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs text-slate-500">Extra NAV Codes</div>
              <div className="mt-1.5 text-xl font-semibold text-slate-900 font-mono-tabular">
                {report.metrics.extra_in_nav_history_count.toLocaleString()}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs text-slate-500">Duplicate Records</div>
              <div className="mt-1.5 text-xl font-semibold text-slate-900 font-mono-tabular">
                {(
                  report.metrics.duplicate_fund_master_schemes_count +
                  report.metrics.duplicate_nav_records_count
                ).toLocaleString()}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs text-slate-500">Invalid NAV Values</div>
              <div className="mt-1.5 text-xl font-semibold text-slate-900 font-mono-tabular">
                {report.metrics.invalid_nav_values_count.toLocaleString()}
              </div>
            </div>
          </div>

          {/* Detailed Checks Table */}
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-900">10-Point Data Quality Audit</h3>
              <span className="text-xs text-slate-500 font-mono-tabular">
                Master Col: {report.detected_columns?.fund_master_scheme_col} · NAV Col:{' '}
                {report.detected_columns?.nav_history_scheme_col}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                    <th className="py-2.5 px-4">Validation Check</th>
                    <th className="py-2.5 px-4">Status</th>
                    <th className="py-2.5 px-4 text-right">Count</th>
                    <th className="py-2.5 px-4">Explanation &amp; Sample Codes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.checks.map((chk) => (
                    <tr key={chk.check_id} className="hover:bg-slate-50">
                      <td className="py-3 px-4 font-medium text-slate-900">{chk.label}</td>
                      <td className="py-3 px-4">
                        <StatusText status={chk.status} />
                      </td>
                      <td className="py-3 px-4 text-right font-mono-tabular font-semibold text-slate-900">
                        {chk.count.toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-slate-600">
                        <div>{chk.detail}</div>
                        {chk.sample_codes && chk.sample_codes.length > 0 && (
                          <div className="mt-1 font-mono-tabular text-[11px] text-slate-500">
                            Sample: {chk.sample_codes.slice(0, 12).join(', ')}
                            {chk.sample_codes.length > 12 ? '…' : ''}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
