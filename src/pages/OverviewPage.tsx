import { useState } from 'react';
import {
  Activity,
  ArrowRight,
  Database,
  FileCheck2,
  Play,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { StatusText } from '../components/StatusText';
import type { NavRoute } from '../components/Sidebar';
import { api, formatUtcTimestamp } from '../services/api';
import type { OverviewResponse } from '../types/api';

interface OverviewPageProps {
  data: OverviewResponse | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => Promise<void>;
  onNavigate: (route: NavRoute) => void;
}

const CHART_COLORS = ['#2563eb', '#1d4ed8', '#3b82f6', '#0284c7', '#0f766e', '#475569'];

export function OverviewPage({ data, loading, error, onRefresh, onNavigate }: OverviewPageProps) {
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [actionBanner, setActionBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const runAction = async (key: string, fn: () => Promise<string>) => {
    setBusyAction(key);
    setActionBanner(null);
    try {
      const msg = await fn();
      setActionBanner({ type: 'ok', text: msg });
      await onRefresh();
    } catch (err) {
      setActionBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Operation failed',
      });
    } finally {
      setBusyAction(null);
    }
  };

  if (loading && !data) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 bg-white border border-slate-200 rounded-lg animate-pulse" />
          ))}
        </div>
        <div className="h-64 bg-white border border-slate-200 rounded-lg animate-pulse" />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="bg-white border border-red-200 rounded-lg p-6">
        <h2 className="text-base font-semibold text-red-800">Backend Connection Error</h2>
        <p className="mt-1 text-sm text-red-700">{error}</p>
        <button
          type="button"
          onClick={() => void onRefresh()}
          className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-md hover:bg-blue-700"
        >
          Retry Connection
        </button>
      </div>
    );
  }

  if (!data) return null;

  const { kpis } = data;
  const catDist = data.fund_master.categories?.distribution ?? [];
  const riskDist = data.fund_master.risk_grades?.distribution ?? [];

  return (
    <div className="space-y-6">
      {/* Quick Pipeline Controls */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Day 1 Data Ingestion &amp; Quality Pipeline
          </h2>
          <p className="mt-1 text-xs text-slate-500 flex flex-wrap items-center gap-2">
            <span>Last Ingestion: <span className="font-mono-tabular text-slate-700">{formatUtcTimestamp(kpis.last_ingestion_timestamp)}</span></span>
            <span aria-hidden="true">·</span>
            <span>Last Live NAV Fetch: <span className="font-mono-tabular text-slate-700">{formatUtcTimestamp(kpis.last_nav_fetch_timestamp)}</span></span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() =>
              void runAction('load', async () => {
                const res = await api.loadAllDatasets();
                return res.message || `Loaded ${res.loaded_count}/${res.expected_datasets} datasets.`;
              })
            }
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Database className="w-3.5 h-3.5" />
            <span>{busyAction === 'load' ? 'Loading CSVs...' : 'Load All Datasets'}</span>
          </button>
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() =>
              void runAction('nav', async () => {
                const res = await api.fetchAllNav();
                return res.message || `Fetched ${res.fetched_success_count}/${res.total_target_schemes} live NAVs.`;
              })
            }
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Activity className="w-3.5 h-3.5" />
            <span>{busyAction === 'nav' ? 'Fetching mfapi.in...' : 'Fetch All Live NAV'}</span>
          </button>
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() =>
              void runAction('validate', async () => {
                const res = await api.runValidation();
                return res.available
                  ? `AMFI Validation completed: ${res.overall_validation_status}`
                  : res.message || 'Validation unavailable.';
              })
            }
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Play className="w-3.5 h-3.5" />
            <span>{busyAction === 'validate' ? 'Validating...' : 'Run Validation'}</span>
          </button>
        </div>
      </div>

      {actionBanner && (
        <div
          className={`px-4 py-3 text-xs rounded-md border ${
            actionBanner.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {actionBanner.text}
        </div>
      )}

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-7 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Expected Datasets</div>
          <div className="mt-2 text-2xl font-semibold text-slate-900 font-mono-tabular">
            {kpis.expected_datasets}
          </div>
          <div className="mt-1 text-xs text-slate-400">Canonical CSVs</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Datasets Loaded</div>
          <div className="mt-2 text-2xl font-semibold text-slate-900 font-mono-tabular">
            {kpis.datasets_loaded} / {kpis.expected_datasets}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {kpis.datasets_failed > 0 ? `${kpis.datasets_failed} failed` : `${kpis.datasets_not_loaded} pending`}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Total Records</div>
          <div className="mt-2 text-2xl font-semibold text-slate-900 font-mono-tabular">
            {kpis.total_records.toLocaleString()}
          </div>
          <div className="mt-1 text-xs text-slate-400">{kpis.total_columns} total cols</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Total Fund Houses</div>
          <div className="mt-2 text-2xl font-semibold text-slate-900 font-mono-tabular">
            {kpis.total_fund_houses !== null ? kpis.total_fund_houses.toLocaleString() : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            {kpis.total_fund_houses !== null ? 'From 01_fund_master' : 'Master not loaded'}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Total Schemes</div>
          <div className="mt-2 text-2xl font-semibold text-slate-900 font-mono-tabular">
            {kpis.total_schemes !== null ? kpis.total_schemes.toLocaleString() : '—'}
          </div>
          <div className="mt-1 text-xs text-slate-400">
            {kpis.total_schemes !== null ? 'Unique AMFI codes' : 'Master not loaded'}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">NAV Schemes Fetched</div>
          <div className="mt-2 text-2xl font-semibold text-slate-900 font-mono-tabular">
            {kpis.nav_schemes_fetched} / {kpis.nav_target_schemes}
          </div>
          <div className="mt-1 text-xs text-slate-400">Via mfapi.in</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-medium text-slate-500">Data Quality Status</div>
          <div className="mt-2.5">
            <StatusText status={kpis.data_quality_status} />
          </div>
          <div className="mt-2 text-xs text-slate-400">AMFI Cross-Check</div>
        </div>
      </div>

      {/* Charts Row: Category & Risk Grade Distribution */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Fund Category Distribution</h3>
              <p className="text-xs text-slate-500">Source: 01_fund_master.csv</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('fund-master')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
            >
              <span>Explore</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {catDist.length > 0 ? (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={catDist.slice(0, 8)} layout="vertical" margin={{ left: 10, right: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 11, fill: '#64748b' }} />
                  <YAxis
                    dataKey="name"
                    type="category"
                    width={130}
                    tick={{ fontSize: 11, fill: '#334155' }}
                  />
                  <Tooltip />
                  <Bar dataKey="count" radius={[0, 4, 4, 0]}>
                    {catDist.slice(0, 8).map((_, idx) => (
                      <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-64 flex flex-col items-center justify-center text-center border border-dashed border-slate-200 rounded-md p-6">
              <p className="text-sm font-medium text-slate-700">
                Fund Category Data Unavailable
              </p>
              <p className="mt-1 text-xs text-slate-500 max-w-sm">
                {data.fund_master.message ||
                  'Load or upload 01_fund_master.csv in Data Ingestion to view real category distributions.'}
              </p>
              <button
                type="button"
                onClick={() => onNavigate('ingestion')}
                className="mt-4 px-3.5 py-2 text-xs font-semibold text-blue-600 bg-blue-50 rounded-md hover:bg-blue-100"
              >
                Go to Data Ingestion
              </button>
            </div>
          )}
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Risk Grade Distribution</h3>
              <p className="text-xs text-slate-500">Source: 01_fund_master.csv</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('validation')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
            >
              <span>Validation</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {riskDist.length > 0 ? (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={riskDist} margin={{ top: 10, right: 20, left: 0, bottom: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#334155' }} />
                  <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#2563eb" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-64 flex flex-col items-center justify-center text-center border border-dashed border-slate-200 rounded-md p-6">
              <p className="text-sm font-medium text-slate-700">
                Risk Grade Data Unavailable
              </p>
              <p className="mt-1 text-xs text-slate-500 max-w-sm">
                Load or upload 01_fund_master.csv to inspect scheme counts by risk grade.
              </p>
              <button
                type="button"
                onClick={() => onNavigate('ingestion')}
                className="mt-4 px-3.5 py-2 text-xs font-semibold text-blue-600 bg-blue-50 rounded-md hover:bg-blue-100"
              >
                Upload CSV Datasets
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Dataset Ingestion Status + Live NAV Status */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Dataset Ingestion Status (10 CSVs)</h3>
            <button
              type="button"
              onClick={() => onNavigate('ingestion')}
              className="text-xs font-semibold text-blue-600 hover:text-blue-700"
            >
              Manage Datasets
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 px-4">Dataset</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Rows</th>
                  <th className="py-2.5 px-4 text-right">Cols</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {data.datasets.map((ds) => (
                  <tr key={ds.key} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4">
                      <div className="font-mono-tabular font-medium text-slate-900">
                        {ds.canonical_filename}
                      </div>
                      {ds.actual_filename && ds.actual_filename !== ds.canonical_filename && (
                        <div className="text-[11px] text-slate-500 font-mono-tabular">
                          File: {ds.actual_filename}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-4">
                      <StatusText status={ds.status} />
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono-tabular text-slate-700">
                      {ds.status === 'SUCCESS' ? ds.rows.toLocaleString() : '—'}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono-tabular text-slate-700">
                      {ds.status === 'SUCCESS' ? ds.columns : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
            <h3 className="text-sm font-semibold text-slate-900">Live NAV Fetch Status (mfapi.in)</h3>
            <button
              type="button"
              onClick={() => onNavigate('live-nav')}
              className="text-xs font-semibold text-blue-600 hover:text-blue-700"
            >
              Open NAV Tracker
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 px-4">Scheme</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Latest NAV</th>
                  <th className="py-2.5 px-4 text-right">NAV Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {data.nav_schemes.map((s) => (
                  <tr key={s.scheme_code} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4">
                      <div className="font-medium text-slate-900">{s.scheme_name}</div>
                      <div className="text-[11px] text-slate-500 font-mono-tabular">
                        AMFI {s.scheme_code}
                      </div>
                    </td>
                    <td className="py-2.5 px-4">
                      <StatusText status={s.fetch_status} />
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono-tabular font-semibold text-slate-900">
                      {s.latest_nav !== null ? `₹${s.latest_nav.toFixed(4)}` : '—'}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono-tabular text-slate-600">
                      {s.latest_nav_date || '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Recent Ingestion Activity */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileCheck2 className="w-4 h-4 text-slate-500" />
            <h3 className="text-sm font-semibold text-slate-900">Recent Ingestion Activity</h3>
          </div>
          <span className="text-xs text-slate-500 font-mono-tabular">
            {data.activity_log.length} event(s)
          </span>
        </div>
        {data.activity_log.length === 0 ? (
          <div className="p-6 text-xs text-slate-500">
            No ingestion runs logged yet. Click <span className="font-semibold text-slate-700">Load All Datasets</span> or upload CSV files to begin.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {data.activity_log.slice(0, 8).map((entry, idx) => (
              <div key={idx} className="px-6 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs">
                <div className="flex items-center gap-3 min-w-0">
                  <StatusText status={entry.status} />
                  <span className="font-mono-tabular font-medium text-slate-800 truncate">
                    {entry.canonical_filename}
                  </span>
                  <span className="text-slate-500 truncate">{entry.message}</span>
                </div>
                <span className="font-mono-tabular text-slate-400 shrink-0">
                  {formatUtcTimestamp(entry.timestamp)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
