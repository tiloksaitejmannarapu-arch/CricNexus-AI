import { useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  Bot,
  Compass,
  Database,
  GitCompareArrows,
  LayoutDashboard,
  MapPin,
  Menu,
  Shield,
  SlidersHorizontal,
  Target,
  TrendingUp,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { apiGet, type GlobalFilters, type MetaData } from './lib/api';
import { OverviewView } from './components/OverviewView';
import { TeamsView } from './components/TeamsView';
import { BattingView, BowlingView } from './components/BattingBowlingViews';
import { PlayersView } from './components/PlayersView';
import { VenuesView } from './components/VenuesView';
import { TossView } from './components/TossView';
import { MatchesView } from './components/MatchesView';
import { CompareView } from './components/CompareView';
import { AdvancedView } from './components/AdvancedView';
import { MlLabView } from './components/MlLabView';
import { BuilderView } from './components/BuilderView';
import { AiAnalystView } from './components/AiAnalystView';
import { DataCenterView } from './components/DataCenterView';
import { ErrorBanner } from './components/ui';

type TabId =
  | 'overview'
  | 'teams'
  | 'players'
  | 'batting'
  | 'bowling'
  | 'venues'
  | 'matches'
  | 'toss'
  | 'compare'
  | 'advanced'
  | 'ai'
  | 'ml'
  | 'builder'
  | 'datacenter';

const NAV_GROUPS: Array<{ label: string; items: Array<{ id: TabId; label: string; icon: typeof LayoutDashboard }> }> = [
  {
    label: 'Intelligence',
    items: [
      { id: 'overview', label: 'Overview', icon: LayoutDashboard },
      { id: 'teams', label: 'Teams', icon: Shield },
      { id: 'players', label: 'Players', icon: Users },
      { id: 'batting', label: 'Batting', icon: TrendingUp },
      { id: 'bowling', label: 'Bowling', icon: Target },
      { id: 'venues', label: 'Venues', icon: MapPin },
      { id: 'matches', label: 'Matches', icon: Trophy },
      { id: 'toss', label: 'Toss Trends', icon: Compass },
    ],
  },
  {
    label: 'Research Lab',
    items: [
      { id: 'compare', label: 'Compare Players', icon: GitCompareArrows },
      { id: 'advanced', label: 'Era & Phases', icon: BarChart3 },
      { id: 'builder', label: 'Query Builder', icon: SlidersHorizontal },
      { id: 'ml', label: 'Prediction Lab', icon: Activity },
      { id: 'ai', label: 'AI Research Desk', icon: Bot },
    ],
  },
  {
    label: 'Archive',
    items: [{ id: 'datacenter', label: 'Data Center', icon: Database }],
  },
];

const TAB_TITLES: Record<TabId, string> = {
  overview: 'Overview',
  teams: 'Team Intelligence',
  players: 'Player Dossiers',
  batting: 'Batting Analytics',
  bowling: 'Bowling Analytics',
  venues: 'Venue Profiles',
  matches: 'Match Archive',
  toss: 'Toss Strategy',
  compare: 'Player Comparison',
  advanced: 'Era & Phase Analytics',
  ai: 'AI Research Desk',
  ml: 'Prediction Lab',
  builder: 'Custom Query Builder',
  datacenter: 'Data Center',
};

const TABS_WITHOUT_GLOBAL_SEASON = new Set<TabId>(['players', 'compare', 'ai', 'ml', 'datacenter']);

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [meta, setMeta] = useState<MetaData | null>(null);
  const [metaError, setMetaError] = useState<string | null>(null);
  const [filters, setFilters] = useState<GlobalFilters>({ seasonFrom: 2008, seasonTo: 2026, team: 'ALL' });
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  const [selectedMatchId, setSelectedMatchId] = useState<number | null>(null);

  const loadMeta = () => {
    setMetaError(null);
    apiGet<MetaData>('/api/meta')
      .then((m) => {
        setMeta(m);
        if (m.seasons.length > 0) {
          const minS = m.seasons[0].season;
          const maxS = m.seasons[m.seasons.length - 1].season;
          setFilters((prev) => ({
            ...prev,
            seasonFrom: Math.max(minS, prev.seasonFrom),
            seasonTo: Math.min(maxS, prev.seasonTo === 2026 ? maxS : prev.seasonTo),
          }));
        }
      })
      .catch((e) => setMetaError((e as Error).message));
  };

  useEffect(loadMeta, []);

  const handleSelectPlayer = (playerId: string) => {
    setSelectedPlayerId(playerId);
    setActiveTab('players');
  };

  const handleSelectMatch = (matchId: number) => {
    setSelectedMatchId(matchId);
    setActiveTab('matches');
  };

  const seasonOptions = meta?.seasons.map((s) => s.season) || [];
  const latestSeason = seasonOptions[seasonOptions.length - 1] ?? 2026;
  const isFiltered =
    filters.seasonFrom !== 2008 || filters.seasonTo !== latestSeason || filters.team !== 'ALL';

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#0B1220] text-slate-300 border-r border-[#182235]">
      <div className="px-5 h-14 border-b border-[#182235] flex items-center justify-between shrink-0">
        <button
          type="button"
          onClick={() => {
            setActiveTab('overview');
            setMobileMenuOpen(false);
          }}
          className="text-left cursor-pointer"
        >
          <div className="font-display text-[16px] font-semibold text-white tracking-[-0.02em] whitespace-nowrap">
            IPL Insights Pro
          </div>
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1 text-slate-400 hover:text-white cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-6">
        {NAV_GROUPS.map((group) => (
          <div key={group.label}>
            <div className="px-2.5 mb-2 text-[10.5px] font-medium text-slate-500 tracking-[0.04em]">
              {group.label}
            </div>
            <div className="space-y-px">
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-[7px] text-[13px] transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-[#162238] text-white font-medium'
                        : 'text-slate-400 hover:text-slate-100 hover:bg-[#111B2E]'
                    }`}
                  >
                    <Icon className={`w-[15px] h-[15px] shrink-0 ${active ? 'text-[#F2B705]' : 'text-slate-500'}`} />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="px-5 py-4 border-t border-[#182235] text-[11px] space-y-1 shrink-0">
        <div className="text-slate-300 font-medium">Cricsheet Archive</div>
        {meta?.source && (
          <div className="font-mono tabular-nums text-slate-500 text-[10.5px]">
            {meta.seasons[0]?.season ?? 2008}–{latestSeason} · {meta.source.match_count.toLocaleString()} matches
          </div>
        )}
        <div className="text-[10.5px] text-slate-600">ODC-By License</div>
      </div>
    </div>
  );

  const filterBarVisible = !TABS_WITHOUT_GLOBAL_SEASON.has(activeTab) && seasonOptions.length > 0;

  return (
    <div className="min-h-screen flex bg-[#F4F5F7] text-[#0B1220]">
      {/* Desktop Rail */}
      <aside className="hidden lg:block w-[236px] shrink-0 sticky top-0 h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-[248px] h-full shrink-0">{sidebarContent}</div>
          <div className="flex-1 bg-[#0B1220]/70" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-[#E2E6ED] px-4 sm:px-7 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-1.5 -ml-1.5 text-slate-600 hover:text-[#0B1220] cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-[12.5px] min-w-0">
              <span className="hidden sm:inline text-slate-400 whitespace-nowrap">Archive</span>
              <span className="hidden sm:inline text-slate-300">/</span>
              <span className="font-medium text-[#0B1220] truncate whitespace-nowrap">
                {TAB_TITLES[activeTab]}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {filterBarVisible && (
              <div className="hidden md:flex items-center gap-2">
                <div className="flex items-center border border-[#CBD2DE] bg-white">
                  <select
                    aria-label="Season from"
                    value={filters.seasonFrom}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setFilters((prev) => ({ ...prev, seasonFrom: v, seasonTo: Math.max(v, prev.seasonTo) }));
                    }}
                    className="editorial-select text-[11.5px] font-mono tabular-nums pl-2.5 py-1.5 bg-transparent text-[#0B1220] cursor-pointer"
                  >
                    {seasonOptions.map((y) => (
                      <option key={y} value={y}>{y}</option>
                    ))}
                  </select>
                  <span className="text-[11px] text-slate-400 px-0.5">—</span>
                  <select
                    aria-label="Season to"
                    value={filters.seasonTo}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      setFilters((prev) => ({ ...prev, seasonTo: v, seasonFrom: Math.min(prev.seasonFrom, v) }));
                    }}
                    className="editorial-select text-[11.5px] font-mono tabular-nums pl-1.5 py-1.5 bg-transparent text-[#0B1220] cursor-pointer"
                  >
                    {seasonOptions.map((y) => (
                      <option key={y} value={y}>{y}</option>
                    ))}
                  </select>
                </div>

                {activeTab !== 'teams' && activeTab !== 'venues' && activeTab !== 'advanced' && (
                  <select
                    aria-label="Franchise filter"
                    value={filters.team}
                    onChange={(e) => setFilters((prev) => ({ ...prev, team: e.target.value }))}
                    className="editorial-select text-[11.5px] border border-[#CBD2DE] pl-2.5 py-1.5 bg-white text-[#0B1220] max-w-[160px] cursor-pointer"
                  >
                    <option value="ALL">All franchises</option>
                    {meta?.teams.map((t) => (
                      <option key={t.team_id} value={t.team_id}>
                        {t.short_name} — {t.canonical_name}
                      </option>
                    ))}
                  </select>
                )}

                {isFiltered && (
                  <button
                    type="button"
                    onClick={() => setFilters({ seasonFrom: 2008, seasonTo: latestSeason, team: 'ALL' })}
                    className="text-[11.5px] font-medium text-[#B88204] hover:text-[#926700] px-1.5 whitespace-nowrap cursor-pointer"
                  >
                    Reset
                  </button>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={() => setActiveTab('ai')}
              className={`px-3 py-1.5 text-[11.5px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer border ${
                activeTab === 'ai'
                  ? 'bg-[#0B1220] text-white border-[#0B1220]'
                  : 'bg-white text-[#0B1220] border-[#CBD2DE] hover:border-[#0B1220]'
              }`}
            >
              Ask Analyst
            </button>
          </div>
        </header>

        {/* Responsive Mobile Season Filter Strip */}
        {filterBarVisible && (
          <div className="md:hidden bg-white border-b border-[#E2E6ED] px-4 py-2 flex items-center gap-2 overflow-x-auto">
            <select
              aria-label="Season from mobile"
              value={filters.seasonFrom}
              onChange={(e) => {
                const v = Number(e.target.value);
                setFilters((prev) => ({ ...prev, seasonFrom: v, seasonTo: Math.max(v, prev.seasonTo) }));
              }}
              className="editorial-select text-[11.5px] font-mono border border-[#CBD2DE] pl-2 py-1 bg-white shrink-0"
            >
              {seasonOptions.map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
            <span className="text-[11px] text-slate-400">to</span>
            <select
              aria-label="Season to mobile"
              value={filters.seasonTo}
              onChange={(e) => {
                const v = Number(e.target.value);
                setFilters((prev) => ({ ...prev, seasonTo: v, seasonFrom: Math.min(prev.seasonFrom, v) }));
              }}
              className="editorial-select text-[11.5px] font-mono border border-[#CBD2DE] pl-2 py-1 bg-white shrink-0"
            >
              {seasonOptions.map((y) => (
                <option key={y} value={y}>{y}</option>
              ))}
            </select>
            {activeTab !== 'teams' && activeTab !== 'venues' && activeTab !== 'advanced' && (
              <select
                aria-label="Team filter mobile"
                value={filters.team}
                onChange={(e) => setFilters((prev) => ({ ...prev, team: e.target.value }))}
                className="editorial-select text-[11.5px] border border-[#CBD2DE] pl-2 py-1 bg-white max-w-[140px] shrink-0"
              >
                <option value="ALL">All teams</option>
                {meta?.teams.map((t) => (
                  <option key={t.team_id} value={t.team_id}>{t.short_name}</option>
                ))}
              </select>
            )}
          </div>
        )}

        <main className="flex-1 w-full">
          {metaError && (
            <div className="p-6 max-w-[1440px] mx-auto">
              <ErrorBanner message={metaError} onRetry={loadMeta} />
            </div>
          )}

          {activeTab === 'overview' ? (
            <OverviewView
              filters={filters}
              onNavigate={(tab) => setActiveTab(tab as TabId)}
              onSelectPlayer={handleSelectPlayer}
            />
          ) : (
            <div className="px-4 sm:px-7 py-6 sm:py-7 max-w-[1440px] mx-auto w-full">
              {activeTab === 'teams' && (
                <TeamsView
                  filters={filters}
                  teamsMeta={meta?.teams || []}
                  onSelectMatch={handleSelectMatch}
                />
              )}
              {activeTab === 'players' && (
                <PlayersView
                  selectedPlayerId={selectedPlayerId}
                  onSelectPlayer={setSelectedPlayerId}
                />
              )}
              {activeTab === 'batting' && (
                <BattingView
                  filters={filters}
                  venues={meta?.venues || []}
                  onSelectPlayer={handleSelectPlayer}
                />
              )}
              {activeTab === 'bowling' && (
                <BowlingView
                  filters={filters}
                  venues={meta?.venues || []}
                  onSelectPlayer={handleSelectPlayer}
                />
              )}
              {activeTab === 'venues' && <VenuesView filters={filters} />}
              {activeTab === 'matches' && (
                <MatchesView
                  filters={filters}
                  venues={meta?.venues || []}
                  externalMatchId={selectedMatchId}
                  onClearExternalMatch={() => setSelectedMatchId(null)}
                />
              )}
              {activeTab === 'toss' && <TossView filters={filters} />}
              {activeTab === 'compare' && <CompareView />}
              {activeTab === 'advanced' && <AdvancedView filters={filters} />}
              {activeTab === 'ml' && <MlLabView teams={meta?.teams || []} venues={meta?.venues || []} />}
              {activeTab === 'builder' && <BuilderView filters={filters} venues={meta?.venues || []} />}
              {activeTab === 'ai' && <AiAnalystView />}
              {activeTab === 'datacenter' && <DataCenterView onDataRefreshed={loadMeta} />}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
