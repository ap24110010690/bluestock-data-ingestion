import { useCallback, useEffect, useState } from 'react';
import { Sidebar, type NavRoute } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { DataIngestionPage } from './pages/DataIngestionPage';
import { DatasetExplorerPage } from './pages/DatasetExplorerPage';
import { DataValidationPage } from './pages/DataValidationPage';
import { FundMasterPage } from './pages/FundMasterPage';
import { LiveNavPage } from './pages/LiveNavPage';
import { OverviewPage } from './pages/OverviewPage';
import { ReportsPage } from './pages/ReportsPage';
import { api } from './services/api';
import type { DatasetsResponse, NavSchemesResponse, OverviewResponse } from './types/api';

const PAGE_TITLES: Record<NavRoute, string> = {
  overview: 'Overview',
  ingestion: 'Data Ingestion',
  'live-nav': 'Live NAV Tracker',
  explorer: 'Dataset Explorer',
  'fund-master': 'Fund Master Analysis',
  validation: 'Data Validation',
  reports: 'Reports',
};

export default function App() {
  const [activeRoute, setActiveRoute] = useState<NavRoute>('overview');
  const [mobileOpen, setMobileOpen] = useState(false);

  const [overview, setOverview] = useState<OverviewResponse | null>(null);
  const [datasetsData, setDatasetsData] = useState<DatasetsResponse | null>(null);
  const [navSchemesData, setNavSchemesData] = useState<NavSchemesResponse | null>(null);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refreshAll = useCallback(async (isInitial = false) => {
    if (isInitial) {
      setLoading(true);
    } else {
      setRefreshing(true);
    }
    setError(null);
    try {
      const [ov, ds, nav] = await Promise.all([
        api.getOverview(),
        api.getDatasets(),
        api.getNavSchemes(),
      ]);
      setOverview(ov);
      setDatasetsData(ds);
      setNavSchemesData(nav);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to communicate with Flask backend API.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void refreshAll(true);
  }, [refreshAll]);

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <Sidebar
        activeRoute={activeRoute}
        onNavigate={setActiveRoute}
        mobileOpen={mobileOpen}
        onCloseMobile={() => setMobileOpen(false)}
      />

      <div className="flex-1 flex flex-col min-w-0">
        <TopBar
          pageTitle={PAGE_TITLES[activeRoute]}
          onOpenMobileMenu={() => setMobileOpen(true)}
          onRefresh={() => void refreshAll(false)}
          refreshing={refreshing}
        />

        <main className="flex-1 p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {activeRoute === 'overview' && (
            <OverviewPage
              data={overview}
              loading={loading}
              error={error}
              onRefresh={() => refreshAll(false)}
              onNavigate={setActiveRoute}
            />
          )}
          {activeRoute === 'ingestion' && (
            <DataIngestionPage
              data={datasetsData}
              loading={loading}
              error={error}
              onRefresh={() => refreshAll(false)}
            />
          )}
          {activeRoute === 'live-nav' && (
            <LiveNavPage
              schemesData={navSchemesData}
              onRefreshList={() => refreshAll(false)}
            />
          )}
          {activeRoute === 'explorer' && (
            <DatasetExplorerPage datasetsOverview={datasetsData} />
          )}
          {activeRoute === 'fund-master' && <FundMasterPage />}
          {activeRoute === 'validation' && (
            <DataValidationPage onValidationUpdated={() => refreshAll(false)} />
          )}
          {activeRoute === 'reports' && <ReportsPage />}
        </main>
      </div>
    </div>
  );
}
