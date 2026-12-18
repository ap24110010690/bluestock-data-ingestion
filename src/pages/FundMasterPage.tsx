import { useEffect, useMemo, useState } from 'react';
import { Info, Search } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { StatusText } from '../components/StatusText';
import { api, formatUtcTimestamp } from '../services/api';
import type { DimensionAnalysis, FundMasterAnalysisResponse } from '../types/api';

function DimensionChartCard({
  title,
  dimension,
  horizontal = false,
}: {
  title: string;
  dimension?: DimensionAnalysis;
  horizontal?: boolean;
}) {
  if (!dimension || !dimension.available) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-6">
        <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
        <div className="mt-4 h-56 flex items-center justify-center border border-dashed border-slate-200 rounded-md text-xs text-slate-500 p-4 text-center">
          {dimension?.message || 'Column unavailable in 01_fund_master.csv.'}
        </div>
      </div>
    );
  }

  const data = dimension.distribution.slice(0, 12);

  return (
    <div className="bg-white border border-slate-200 rounded-lg p-6">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
          <p className="text-xs text-slate-500">
            Column: <code className="font-mono-tabular">{dimension.column_name}</code> ·{' '}
            {dimension.unique_count} unique
          </p>
        </div>
      </div>
      <div className="h-64">
        <ResponsiveContainer width="100%" height="100%">
          {horizontal ? (
            <BarChart data={data} layout="vertical" margin={{ left: 10, right: 20 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
              <XAxis type="number" tick={{ fontSize: 11, fill: '#64748b' }} />
              <YAxis
                dataKey="name"
                type="category"
                width={140}
                tick={{ fontSize: 11, fill: '#334155' }}
              />
              <Tooltip />
              <Bar dataKey="count" fill="#2563eb" radius={[0, 4, 4, 0]} />
            </BarChart>
          ) : (
            <BarChart data={data} margin={{ top: 10, right: 20, left: 0, bottom: 25 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
              <XAxis
                dataKey="name"
                tick={{ fontSize: 11, fill: '#334155' }}
                interval={0}
                angle={data.length > 5 ? -15 : 0}
                textAnchor={data.length > 5 ? 'end' : 'middle'}
              />
              <YAxis tick={{ fontSize: 11, fill: '#64748b' }} />
              <Tooltip />
              <Bar dataKey="count" fill="#2563eb" radius={[4, 4, 0, 0]} />
            </BarChart>
          )}
        </ResponsiveContainer>
      </div>
    </div>
  );
}

export function FundMasterPage() {
  const [data, setData] = useState<FundMasterAnalysisResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('');

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await api.getFundMasterAnalysis();
        if (active) setData(res);
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Failed loading Fund Master analysis');
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  const filteredSchemes = useMemo(() => {
    const rows = data?.schemes ?? [];
    const catCol = data?.detected_columns?.category;
    return rows.filter((row) => {
      if (selectedCategory && catCol && String(row[catCol] || '') !== selectedCategory) {
        return false;
      }
      if (!search.trim()) return true;
      const q = search.toLowerCase();
      return Object.values(row).some((v) => v !== null && String(v).toLowerCase().includes(q));
    });
  }, [data, search, selectedCategory]);

  if (loading && !data) {
    return <div className="h-64 bg-white border border-slate-200 rounded-lg animate-pulse" />;
  }

  if (error) {
    return (
      <div className="bg-white border border-red-200 rounded-lg p-6 text-xs text-red-700">{error}</div>
    );
  }

  if (!data) return null;

  return (
    <div className="space-y-6">
      {/* AMFI Scheme Code Info */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex items-start gap-3">
        <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
        <div className="text-xs text-slate-600 leading-relaxed">
          <span className="font-semibold text-slate-900">About AMFI Scheme Codes: </span>
          {data.amfi_explanation}
        </div>
      </div>

      {!data.available ? (
        <div className="bg-white border border-slate-200 rounded-lg p-8 text-center">
          <div className="inline-flex mb-2">
            <StatusText status={data.status} />
          </div>
          <h2 className="text-base font-semibold text-slate-900">Fund Master Analysis Unavailable</h2>
          <p className="mt-1 text-xs text-slate-500 max-w-lg mx-auto">{data.message}</p>
        </div>
      ) : (
        <>
          {/* Summary Header */}
          <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Fund Master Exploration (<span className="font-mono-tabular">{data.actual_filename}</span>)
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Total records: <span className="font-mono-tabular text-slate-700">{data.total_rows?.toLocaleString()}</span>
                {' · '}Analyzed: <span className="font-mono-tabular text-slate-700">{formatUtcTimestamp(data.analysis_timestamp)}</span>
              </p>
            </div>
            <StatusText status={data.status} />
          </div>

          {/* 5 Summary Cards */}
          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs text-slate-500">Unique Fund Houses</div>
              <div className="mt-1.5 text-2xl font-semibold text-slate-900 font-mono-tabular">
                {data.fund_houses?.available ? data.fund_houses.unique_count.toLocaleString() : 'Unavailable'}
              </div>
              <div className="mt-1 text-[11px] text-slate-400 font-mono-tabular">
                {data.fund_houses?.column_name || 'Column missing'}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs text-slate-500">Unique Categories</div>
              <div className="mt-1.5 text-2xl font-semibold text-slate-900 font-mono-tabular">
                {data.categories?.available ? data.categories.unique_count.toLocaleString() : 'Unavailable'}
              </div>
              <div className="mt-1 text-[11px] text-slate-400 font-mono-tabular">
                {data.categories?.column_name || 'Column missing'}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs text-slate-500">Unique Sub-Categories</div>
              <div className="mt-1.5 text-2xl font-semibold text-slate-900 font-mono-tabular">
                {data.sub_categories?.available ? data.sub_categories.unique_count.toLocaleString() : 'Unavailable'}
              </div>
              <div className="mt-1 text-[11px] text-slate-400 font-mono-tabular">
                {data.sub_categories?.column_name || 'Column missing'}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs text-slate-500">Unique Risk Grades</div>
              <div className="mt-1.5 text-2xl font-semibold text-slate-900 font-mono-tabular">
                {data.risk_grades?.available ? data.risk_grades.unique_count.toLocaleString() : 'Unavailable'}
              </div>
              <div className="mt-1 text-[11px] text-slate-400 font-mono-tabular">
                {data.risk_grades?.column_name || 'Column missing'}
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs text-slate-500">Total Unique Scheme Codes</div>
              <div className="mt-1.5 text-2xl font-semibold text-blue-700 font-mono-tabular">
                {data.total_unique_scheme_codes !== null && data.total_unique_scheme_codes !== undefined
                  ? data.total_unique_scheme_codes.toLocaleString()
                  : 'Unavailable'}
              </div>
              <div className="mt-1 text-[11px] text-slate-400 font-mono-tabular">
                {data.detected_columns?.scheme_code || 'Column missing'}
              </div>
            </div>
          </div>

          {/* Distribution Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <DimensionChartCard title="Scheme Count by Category" dimension={data.categories} horizontal />
            <DimensionChartCard title="Scheme Count by Risk Grade" dimension={data.risk_grades} />
          </div>

          <DimensionChartCard
            title="Scheme Count by Fund House (Top 12)"
            dimension={data.fund_houses}
            horizontal
          />

          {/* Interactive Tables: Fund House & Category Counts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200">
                <h3 className="text-sm font-semibold text-slate-900">Scheme Count by Fund House</h3>
              </div>
              {data.fund_houses?.available ? (
                <div className="overflow-x-auto max-h-72">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <tr>
                        <th className="py-2 px-4">Fund House</th>
                        <th className="py-2 px-4 text-right">Schemes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.fund_houses.distribution.map((row) => (
                        <tr key={row.name} className="hover:bg-slate-50">
                          <td className="py-2 px-4 text-slate-800">{row.name}</td>
                          <td className="py-2 px-4 text-right font-mono-tabular font-medium text-slate-900">
                            {row.count.toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-6 text-xs text-slate-500">Fund house column unavailable.</div>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200">
                <h3 className="text-sm font-semibold text-slate-900">Scheme Count by Category &amp; Risk Grade</h3>
              </div>
              {data.categories?.available ? (
                <div className="overflow-x-auto max-h-72">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                      <tr>
                        <th className="py-2 px-4">Category</th>
                        <th className="py-2 px-4 text-right">Schemes</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.categories.distribution.map((row) => (
                        <tr key={row.name} className="hover:bg-slate-50">
                          <td className="py-2 px-4 text-slate-800">{row.name}</td>
                          <td className="py-2 px-4 text-right font-mono-tabular font-medium text-slate-900">
                            {row.count.toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="p-6 text-xs text-slate-500">Category column unavailable.</div>
              )}
            </div>
          </div>

          {/* Interactive Scheme Browser */}
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <h3 className="text-sm font-semibold text-slate-900">
                Scheme Master Records (Showing {filteredSchemes.length} of {data.schemes?.length || 0} loaded)
              </h3>
              <div className="flex flex-wrap items-center gap-2.5">
                {data.categories?.available && (
                  <select
                    value={selectedCategory}
                    onChange={(e) => setSelectedCategory(e.target.value)}
                    className="px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                  >
                    <option value="">All Categories</option>
                    {data.categories.unique_values.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                )}
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search scheme or code..."
                    className="pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
              </div>
            </div>

            <div className="overflow-x-auto max-h-96">
              <table className="w-full text-left border-collapse text-xs">
                <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <tr>
                    {(data.table_columns ?? []).map((col) => (
                      <th key={col} className="py-2.5 px-4 whitespace-nowrap">
                        {col}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredSchemes.slice(0, 200).map((row, idx) => (
                    <tr key={idx} className="hover:bg-slate-50">
                      {(data.table_columns ?? []).map((col) => (
                        <td key={col} className="py-2 px-4 font-mono-tabular text-slate-700 whitespace-nowrap">
                          {row[col] ?? '—'}
                        </td>
                      ))}
                    </tr>
                  ))}
                  {filteredSchemes.length === 0 && (
                    <tr>
                      <td colSpan={data.table_columns?.length || 1} className="py-6 text-center text-slate-500">
                        No matching schemes found.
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
  );
}
