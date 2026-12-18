import { useEffect, useMemo, useState } from 'react';
import { Activity, AlertCircle, RefreshCw, TrendingDown, TrendingUp } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { StatusText } from '../components/StatusText';
import { api, formatUtcTimestamp } from '../services/api';
import type { NavSchemeDetail, NavSchemesResponse } from '../types/api';

interface LiveNavPageProps {
  schemesData: NavSchemesResponse | null;
  onRefreshList: () => Promise<void>;
}

type RangeOption = '30' | '90' | '365' | 'ALL';

export function LiveNavPage({ schemesData, onRefreshList }: LiveNavPageProps) {
  const [selectedCode, setSelectedCode] = useState<string>('119018');
  const [detail, setDetail] = useState<NavSchemeDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [fetchingAll, setFetchingAll] = useState(false);
  const [fetchingSingle, setFetchingSingle] = useState(false);
  const [range, setRange] = useState<RangeOption>('90');
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const loadSchemeDetail = async (code: string) => {
    setDetailLoading(true);
    try {
      const res = await api.getNavDetail(code, 2000);
      setDetail(res.scheme);
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed loading scheme history',
      });
    } finally {
      setDetailLoading(false);
    }
  };

  useEffect(() => {
    void loadSchemeDetail(selectedCode);
  }, [selectedCode]);

  const handleFetchAll = async () => {
    setFetchingAll(true);
    setBanner(null);
    try {
      const res = await api.fetchAllNav();
      setBanner({
        type: res.failed_count > 0 ? 'err' : 'ok',
        text: `mfapi.in batch complete: ${res.fetched_success_count}/${res.total_target_schemes} succeeded${
          res.failed_count > 0 ? `, ${res.failed_count} failed (cached files preserved)` : ''
        }.`,
      });
      await onRefreshList();
      await loadSchemeDetail(selectedCode);
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed fetching NAVs from mfapi.in',
      });
    } finally {
      setFetchingAll(false);
    }
  };

  const handleRefreshSingle = async () => {
    setFetchingSingle(true);
    setBanner(null);
    try {
      const res = await api.fetchSingleNav(selectedCode);
      setDetail(res.scheme);
      if (res.scheme.fetch_status === 'FAILED') {
        setBanner({
          type: 'err',
          text: `API request failed for ${selectedCode}: ${res.scheme.error || 'Unknown error'}. Previously downloaded files were preserved.`,
        });
      } else {
        setBanner({
          type: 'ok',
          text: `Updated NAV for ${res.scheme.scheme_name} (${selectedCode}) from mfapi.in.`,
        });
      }
      await onRefreshList();
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed refreshing scheme NAV',
      });
    } finally {
      setFetchingSingle(false);
    }
  };

  const chartSeries = useMemo(() => {
    if (!detail || !detail.history.length) return [];
    const sliceCount = range === 'ALL' ? detail.history.length : Number(range);
    // History from backend is newest-first; reverse for chronological chart
    return detail.history.slice(0, sliceCount).slice().reverse();
  }, [detail, range]);

  const schemesList = schemesData?.schemes ?? [];

  return (
    <div className="space-y-6">
      {/* Control Header */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h2 className="text-base font-semibold text-slate-900">
            Live NAV Tracker (api.mfapi.in)
          </h2>
          <p className="mt-1 text-xs text-slate-500">
            Official end-of-day AMFI NAV history retrieved via <code className="font-mono-tabular">GET https://api.mfapi.in/mf/&lt;scheme_code&gt;</code>. Historical NAV records are not real-time intraday ticks.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={fetchingAll || fetchingSingle}
            onClick={() => void handleFetchAll()}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 rounded-md hover:bg-blue-700 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Activity className="w-3.5 h-3.5" />
            <span>{fetchingAll ? 'Fetching All 6 Schemes...' : 'Fetch All NAV'}</span>
          </button>
          <button
            type="button"
            disabled={fetchingAll || fetchingSingle}
            onClick={() => void handleRefreshSingle()}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${fetchingSingle ? 'animate-spin' : ''}`} />
            <span>{fetchingSingle ? 'Refreshing...' : 'Refresh NAV'}</span>
          </button>
        </div>
      </div>

      {banner && (
        <div
          className={`px-4 py-3 text-xs rounded-md border flex items-start gap-2 ${
            banner.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{banner.text}</span>
        </div>
      )}

      {/* Scheme Selector Grid */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">Tracked AMFI Schemes (6 Target Funds)</h3>
          <span className="text-xs text-slate-500 font-mono-tabular">
            Last Batch Fetch: {formatUtcTimestamp(schemesData?.last_batch_fetch_timestamp)}
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                <th className="py-2.5 px-4">AMFI Code</th>
                <th className="py-2.5 px-4">Scheme Name</th>
                <th className="py-2.5 px-4">Fetch Status</th>
                <th className="py-2.5 px-4 text-right">Latest NAV</th>
                <th className="py-2.5 px-4 text-right">NAV Date</th>
                <th className="py-2.5 px-4 text-right">Previous NAV</th>
                <th className="py-2.5 px-4 text-right">NAV Change</th>
                <th className="py-2.5 px-4 text-right">% Change</th>
                <th className="py-2.5 px-4">API Fetch Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {schemesList.map((s) => {
                const isSelected = s.scheme_code === selectedCode;
                const pos = (s.nav_change ?? 0) >= 0;
                return (
                  <tr
                    key={s.scheme_code}
                    onClick={() => setSelectedCode(s.scheme_code)}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-blue-50/70' : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="py-3 px-4 font-mono-tabular font-semibold text-blue-700">
                      {s.scheme_code}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{s.scheme_name}</div>
                      {s.fund_house && <div className="text-[11px] text-slate-500">{s.fund_house}</div>}
                    </td>
                    <td className="py-3 px-4">
                      <StatusText status={s.fetch_status} />
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular font-semibold text-slate-900">
                      {s.latest_nav !== null ? `₹${s.latest_nav.toFixed(4)}` : '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular text-slate-600">
                      {s.latest_nav_date || '—'}
                    </td>
                    <td className="py-3 px-4 text-right font-mono-tabular text-slate-600">
                      {s.previous_nav !== null ? `₹${s.previous_nav.toFixed(4)}` : '—'}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono-tabular font-medium ${
                        s.nav_change === null
                          ? 'text-slate-400'
                          : pos
                          ? 'text-emerald-700'
                          : 'text-red-700'
                      }`}
                    >
                      {s.nav_change !== null
                        ? `${pos ? '+' : ''}${s.nav_change.toFixed(4)}`
                        : '—'}
                    </td>
                    <td
                      className={`py-3 px-4 text-right font-mono-tabular font-medium ${
                        s.pct_change === null
                          ? 'text-slate-400'
                          : pos
                          ? 'text-emerald-700'
                          : 'text-red-700'
                      }`}
                    >
                      {s.pct_change !== null ? `${pos ? '+' : ''}${s.pct_change.toFixed(2)}%` : '—'}
                    </td>
                    <td className="py-3 px-4 font-mono-tabular text-slate-500 whitespace-nowrap">
                      {formatUtcTimestamp(s.last_fetch_timestamp)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Selected Scheme Inspector & Historical Chart */}
      {detailLoading && !detail ? (
        <div className="h-80 bg-white border border-slate-200 rounded-lg animate-pulse" />
      ) : detail ? (
        <div className="space-y-6">
          {/* Selected Scheme Summary */}
          <div className="bg-white border border-slate-200 rounded-lg p-6">
            <div className="flex flex-col md:flex-row md:items-start md:justify-between gap-4 border-b border-slate-200 pb-4">
              <div>
                <div className="flex items-center gap-2 text-xs text-slate-500 font-mono-tabular">
                  <span>AMFI {detail.scheme_code}</span>
                  {detail.fund_house && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{detail.fund_house}</span>
                    </>
                  )}
                  {detail.scheme_category && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{detail.scheme_category}</span>
                    </>
                  )}
                </div>
                <h3 className="mt-1 text-lg font-semibold text-slate-900">{detail.scheme_name}</h3>
              </div>

              <div className="text-left md:text-right">
                <div className="text-xs text-slate-500">
                  Last Successful API Fetch: <span className="font-mono-tabular text-slate-700">{formatUtcTimestamp(detail.last_fetch_timestamp)}</span>
                </div>
                {detail.json_saved && (
                  <div className="mt-1 text-[11px] text-slate-400 font-mono-tabular">
                    Saved: data/raw/live_nav/{detail.scheme_code}.json &amp; .csv ({detail.total_records.toLocaleString()} records)
                  </div>
                )}
              </div>
            </div>

            {detail.error && (
              <div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-md text-xs text-red-800">
                Latest API Error: {detail.error} {detail.has_cached_data && '(Showing preserved previously downloaded NAV records.)'}
              </div>
            )}

            {!detail.has_cached_data ? (
              <div className="mt-6 p-8 border border-dashed border-slate-300 rounded-md text-center">
                <p className="text-sm font-medium text-slate-700">
                  No NAV history downloaded yet for scheme {detail.scheme_code}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Click <span className="font-semibold">Fetch All NAV</span> or{' '}
                  <span className="font-semibold">Refresh NAV</span> to retrieve live records from mfapi.in.
                </p>
              </div>
            ) : (
              <>
                <div className="mt-5 grid grid-cols-2 lg:grid-cols-5 gap-4">
                  <div className="p-3.5 bg-slate-50 rounded-md">
                    <div className="text-xs text-slate-500">Latest Available NAV</div>
                    <div className="mt-1 text-xl font-semibold text-slate-900 font-mono-tabular">
                      ₹{detail.latest_nav?.toFixed(4)}
                    </div>
                  </div>
                  <div className="p-3.5 bg-slate-50 rounded-md">
                    <div className="text-xs text-slate-500">NAV Date (AMFI Record)</div>
                    <div className="mt-1 text-base font-semibold text-slate-900 font-mono-tabular">
                      {detail.latest_nav_date || '—'}
                    </div>
                  </div>
                  <div className="p-3.5 bg-slate-50 rounded-md">
                    <div className="text-xs text-slate-500">Previous Available NAV</div>
                    <div className="mt-1 text-base font-semibold text-slate-900 font-mono-tabular">
                      {detail.previous_nav !== null ? `₹${detail.previous_nav.toFixed(4)}` : '—'}
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono-tabular">
                      {detail.previous_nav_date || ''}
                    </div>
                  </div>
                  <div className="p-3.5 bg-slate-50 rounded-md">
                    <div className="text-xs text-slate-500">NAV Change</div>
                    <div
                      className={`mt-1 text-base font-semibold font-mono-tabular flex items-center gap-1 ${
                        (detail.nav_change ?? 0) >= 0 ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {(detail.nav_change ?? 0) >= 0 ? (
                        <TrendingUp className="w-4 h-4" />
                      ) : (
                        <TrendingDown className="w-4 h-4" />
                      )}
                      <span>
                        {detail.nav_change !== null
                          ? `${detail.nav_change >= 0 ? '+' : ''}${detail.nav_change.toFixed(4)}`
                          : '—'}
                      </span>
                    </div>
                  </div>
                  <div className="p-3.5 bg-slate-50 rounded-md">
                    <div className="text-xs text-slate-500">Percentage Change</div>
                    <div
                      className={`mt-1 text-base font-semibold font-mono-tabular ${
                        (detail.pct_change ?? 0) >= 0 ? 'text-emerald-700' : 'text-red-700'
                      }`}
                    >
                      {detail.pct_change !== null
                        ? `${detail.pct_change >= 0 ? '+' : ''}${detail.pct_change.toFixed(2)}%`
                        : '—'}
                    </div>
                  </div>
                </div>

                {/* Historical NAV Chart */}
                <div className="mt-6">
                  <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                    <h4 className="text-sm font-semibold text-slate-900">Historical NAV Chart</h4>
                    <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
                      {(['30', '90', '365', 'ALL'] as RangeOption[]).map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => setRange(opt)}
                          className={`px-3 py-1 text-xs font-medium rounded transition-colors ${
                            range === opt
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {opt === 'ALL' ? 'All Records' : `${opt} Records`}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="h-72">
                    <ResponsiveContainer width="100%" height="100%">
                      <AreaChart data={chartSeries} margin={{ top: 10, right: 20, left: 10, bottom: 10 }}>
                        <defs>
                          <linearGradient id="navFill" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="5%" stopColor="#2563eb" stopOpacity={0.22} />
                            <stop offset="95%" stopColor="#2563eb" stopOpacity={0.01} />
                          </linearGradient>
                        </defs>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                        <XAxis
                          dataKey="date"
                          tick={{ fontSize: 11, fill: '#64748b' }}
                          minTickGap={35}
                        />
                        <YAxis
                          domain={['auto', 'auto']}
                          tick={{ fontSize: 11, fill: '#64748b' }}
                          tickFormatter={(v) => `₹${v}`}
                        />
                        <Tooltip
                          formatter={(val: unknown) => [`₹${Number(val).toFixed(4)}`, 'NAV']}
                        />
                        <Area
                          type="monotone"
                          dataKey="nav"
                          stroke="#2563eb"
                          strokeWidth={2}
                          fill="url(#navFill)"
                        />
                      </AreaChart>
                    </ResponsiveContainer>
                  </div>
                </div>

                {/* Historical NAV Table */}
                <div className="mt-6">
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="text-sm font-semibold text-slate-900">
                      Historical NAV Table (Latest 50 Records)
                    </h4>
                    <span className="text-xs text-slate-500 font-mono-tabular">
                      Showing {Math.min(detail.history.length, 50)} of {detail.total_records.toLocaleString()}
                    </span>
                  </div>
                  <div className="overflow-x-auto border border-slate-200 rounded-md max-h-80">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                        <tr>
                          <th className="py-2 px-4">NAV Date</th>
                          <th className="py-2 px-4">ISO Date</th>
                          <th className="py-2 px-4 text-right">NAV (INR)</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {detail.history.slice(0, 50).map((row) => (
                          <tr key={row.iso_date} className="hover:bg-slate-50">
                            <td className="py-2 px-4 font-mono-tabular text-slate-800">{row.date}</td>
                            <td className="py-2 px-4 font-mono-tabular text-slate-500">{row.iso_date}</td>
                            <td className="py-2 px-4 text-right font-mono-tabular font-medium text-slate-900">
                              ₹{row.nav.toFixed(4)}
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
        </div>
      ) : null}
    </div>
  );
}
