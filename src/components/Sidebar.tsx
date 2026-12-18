import {
  Activity,
  BarChart3,
  Database,
  FileCheck2,
  FileSpreadsheet,
  LayoutDashboard,
  PieChart,
  X,
} from 'lucide-react';

export type NavRoute =
  | 'overview'
  | 'ingestion'
  | 'live-nav'
  | 'explorer'
  | 'fund-master'
  | 'validation'
  | 'reports';

interface SidebarProps {
  activeRoute: NavRoute;
  onNavigate: (route: NavRoute) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{ id: NavRoute; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'ingestion', label: 'Data Ingestion', icon: Database },
  { id: 'live-nav', label: 'Live NAV Tracker', icon: Activity },
  { id: 'explorer', label: 'Dataset Explorer', icon: FileSpreadsheet },
  { id: 'fund-master', label: 'Fund Master Analysis', icon: PieChart },
  { id: 'validation', label: 'Data Validation', icon: FileCheck2 },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
];

export function Sidebar({ activeRoute, onNavigate, mobileOpen, onCloseMobile }: SidebarProps) {
  const navContent = (
    <div className="flex flex-col h-full bg-[#0B1528] text-slate-200 select-none">
      <div className="px-6 py-6 border-b border-slate-800/80 flex items-start justify-between gap-3">
        <div>
          <div className="text-sm font-bold tracking-wider text-white font-display whitespace-nowrap">
            BLUESTOCK MF ANALYTICS
          </div>
          <p className="mt-1 text-xs text-slate-400 leading-relaxed">
            Mutual Fund Data Ingestion &amp; Quality Platform
          </p>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden p-1.5 text-slate-400 hover:text-white rounded-md"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav aria-label="Primary Sidebar" className="flex-1 px-3 py-5 space-y-1 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeRoute === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onNavigate(item.id);
                onCloseMobile();
              }}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-sm font-medium rounded-md transition-colors whitespace-nowrap ${
                isActive
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-white' : 'text-slate-400'}`} />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="px-6 py-4 border-t border-slate-800/80 text-xs text-slate-400 space-y-1">
        <div className="font-medium text-slate-300">Day 1 Ingestion Scope</div>
        <div className="text-slate-500">Flask API · Pandas · mfapi.in</div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-[260px] shrink-0 border-r border-slate-800 bg-[#0B1528]">
        <div className="sticky top-0 h-screen">{navContent}</div>
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative w-[260px] max-w-[85vw] h-full z-10">{navContent}</div>
        </div>
      )}
    </>
  );
}
