import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
const BentoChartsSection = lazy(() =>
  import('./components/dashboard/BentoChartsSection').then((m) => ({ default: m.BentoChartsSection }))
);
import { LiveCounterGrid } from './components/dashboard/LiveCounterGrid';
import { CountryDetailDrawer } from './components/drawer/CountryDetailDrawer';
import { TopBar } from './components/layout/TopBar';
import { WorldMapStage } from './components/map/WorldMapStage';
import { computeRankings, statsApi } from './services/statsApi';
import type {
  MetricId,
  StatsDatasetSnapshot,
  YearKey,
} from './types/statistics';

export function App() {
  const [snapshot, setSnapshot] = useState<StatsDatasetSnapshot | null>(null);
  const [activeMetricId, setActiveMetricId] = useState<MetricId>('population');
  const [selectedYear, setSelectedYear] = useState<YearKey>(2025);
  const [searchQuery, setSearchQuery] = useState('');
  const [isTurkiyeFocused, setIsTurkiyeFocused] = useState(false);
  const [drawerCountryIso3, setDrawerCountryIso3] = useState<string | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    statsApi
      .getSnapshot()
      .then((data) => {
        if (cancelled) return;
        setSnapshot(data);
        // Varsayılan gösterge (nüfus) için en güncel, yeterli kapsamlı veri yılı
        setSelectedYear(data.preferredYearByMetric[data.metrics[0]?.id ?? 'population'] ?? 2025);
      })
      .catch((err) => {
        console.error('Veri seti yüklenemedi:', err);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable;
      if (e.key === '/' && !isTyping) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  const activeMetric = useMemo(() => {
    if (!snapshot) return null;
    return (
      snapshot.metrics.find((m) => m.id === activeMetricId) ??
      snapshot.metrics[0] ??
      null
    );
  }, [snapshot, activeMetricId]);

  const allRankingsUnfiltered = useMemo(() => {
    if (!snapshot || !activeMetric) return [];
    return computeRankings(snapshot.countries, activeMetric.id, selectedYear);
  }, [snapshot, activeMetric, selectedYear]);

  const rankings = useMemo(() => {
    if (!snapshot || !activeMetric) return [];
    return computeRankings(
      snapshot.countries,
      activeMetric.id,
      selectedYear,
      searchQuery
    );
  }, [snapshot, activeMetric, selectedYear, searchQuery]);

  const handleToggleTurkiyeFocus = () => {
    setIsTurkiyeFocused((prev) => {
      const next = !prev;
      if (next) {
        setDrawerCountryIso3('TUR');
      }
      return next;
    });
  };

  const handleResetHome = () => {
    setActiveMetricId('population');
    setSelectedYear(snapshot?.preferredYearByMetric.population ?? 2025);
    setSearchQuery('');
    setIsTurkiyeFocused(false);
    setDrawerCountryIso3(null);
  };

  /**
   * Gösterge değiştirildiğinde, seçili yıl o gösterge için çok az veri içeriyorsa
   * (ör. yenilenebilir pay 2024'te neredeyse boş) en güncel kapsamlı yıla geç.
   */
  const handleSelectMetric = (metricId: MetricId) => {
    setActiveMetricId(metricId);
    if (!snapshot) return;
    const coverage = snapshot.coverageByMetric[metricId];
    const preferred = snapshot.preferredYearByMetric[metricId];
    const preferredCount = coverage[preferred] ?? 0;
    const currentCount = coverage[selectedYear] ?? 0;
    if (preferredCount > 0 && currentCount < preferredCount * 0.5) {
      setSelectedYear(preferred);
    }
  };

  if (!snapshot || !activeMetric) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#090d16] text-[#f3f4f6]">
        <div className="h-9 w-9 animate-spin rounded-full border-2 border-white/10 border-t-[#06b6d4]" />
        <p className="mt-3 text-sm text-[#9ca3af]">HerŞeyİstatistik yükleniyor...</p>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col">
      <TopBar
        globalTickers={snapshot.globalLiveTickers}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        searchInputRef={searchInputRef}
        countries={snapshot.countries}
        onSelectCountry={(iso3) => setDrawerCountryIso3(iso3)}
        isTurkiyeFocused={isTurkiyeFocused}
        onToggleTurkiyeFocus={handleToggleTurkiyeFocus}
        onResetHome={handleResetHome}
      />

      <main className="mx-auto grid w-full max-w-[1440px] flex-1 gap-4 px-5 pb-10 pt-4">
        {/* 1) Live KPI Cards Row */}
        <LiveCounterGrid
          globalTickers={snapshot.globalLiveTickers}
          turkiyeTickers={snapshot.turkiyeLiveTickers}
        />

        {/* 2) Full-Width Interactive 2D World Map */}
        <WorldMapStage
          rankings={rankings}
          allRankingsUnfiltered={allRankingsUnfiltered}
          metrics={snapshot.metrics}
          activeMetric={activeMetric}
          onSelectMetric={handleSelectMetric}
          years={snapshot.years}
          selectedYear={selectedYear}
          onSelectYear={setSelectedYear}
          searchQuery={searchQuery}
          isTurkiyeFocused={isTurkiyeFocused}
          selectedCountryIso3={drawerCountryIso3}
          onSelectCountry={(iso3) => setDrawerCountryIso3(iso3)}
          worldCountryNamesTr={snapshot.worldCountryNamesTr}
        />

        {/* 3) Charts & Summary Table Bento — Recharts tembel yüklenir */}
        <Suspense
          fallback={
            <div className="flex h-64 items-center justify-center rounded-2xl border border-white/10 bg-[#111827]/80 text-sm text-slate-400">
              Grafikler yükleniyor...
            </div>
          }
        >
          <BentoChartsSection
            countries={snapshot.countries}
            rankings={rankings}
            allRankingsUnfiltered={allRankingsUnfiltered}
            activeMetric={activeMetric}
            years={snapshot.years}
            selectedYear={selectedYear}
            selectedCountryIso3={drawerCountryIso3}
            onSelectCountry={(iso3) => setDrawerCountryIso3(iso3)}
            preferredYearByMetric={snapshot.preferredYearByMetric}
            coverageByMetric={snapshot.coverageByMetric}
          />
        </Suspense>
      </main>

      <footer className="px-4 py-5 text-center text-[0.75rem] text-[#9ca3af]">
        HerŞeyİstatistik • {snapshot.countries.length} ülke • {snapshot.years[0]}–
        {snapshot.years[snapshot.years.length - 1]} • Kaynak:{' '}
        <a
          href={snapshot.source.webUrl}
          target="_blank"
          rel="noreferrer"
          className="text-[#06b6d4] underline decoration-dotted underline-offset-2"
        >
          Dünya Bankası WDI
        </a>{' '}
        ({snapshot.source.license}) •{' '}
        <span className="text-[#06b6d4]">
          {statsApi.mode === 'rest' ? 'REST API' : 'yerel anlık görüntü'}
        </span>{' '}
        • Son WDI güncellemesi: {snapshot.source.lastUpdated}
      </footer>

      <CountryDetailDrawer
        countryIso3={drawerCountryIso3}
        countries={snapshot.countries}
        activeMetric={activeMetric}
        years={snapshot.years}
        selectedYear={selectedYear}
        onClose={() => setDrawerCountryIso3(null)}
      />
    </div>
  );
}

export default App;
