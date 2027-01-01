import { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight } from 'lucide-react';
import { apiGet, filterParams, fmtNum, fmtOvers, type GlobalFilters } from '../lib/api';
import {
  AXIS_TICK,
  AXIS_TICK_TEXT,
  CHART,
  EditorialTooltip,
  ErrorBanner,
  InlineBar,
  LoadingGrid,
  MetricLedger,
  Panel,
  PanelHeader,
} from './ui';

interface OverviewResponse {
  summary: {
    total_matches: number;
    decided_matches: number;
    tied_matches: number;
    nr_matches: number;
    total_deliveries: number;
    total_runs: number;
    total_wickets: number;
    total_fours: number;
    total_sixes: number;
    run_rate: number;
    avg_first_innings: number;
    highest_score: number;
    toss_win_pct: number;
  };
  latestSeason: {
    season: number;
    champion: string | null;
    runner_up: string | null;
    matches_count: number;
    deliveries_count: number;
    avg_first_innings: number;
  } | null;
  highestRecord: {
    match_id: number;
    season: number;
    date: string;
    venue_canonical: string;
    inn1_team_id: string;
    inn1_runs: number;
    inn1_wickets: number;
    inn2_team_id: string;
    inn2_runs: number;
    inn2_wickets: number;
  } | null;
  seasonTrends: Array<{
    season: number;
    matches_count: number;
    total_runs: number;
    total_sixes: number;
    avg_first_innings: number;
    highest_team_score: number;
    run_rate: number;
    champion: string | null;
  }>;
  phaseTrends: Array<{
    season: number;
    pp_rr: number;
    mid_rr: number;
    death_rr: number;
  }>;
  topBatters: Array<{
    player_id: string;
    player_name: string;
    innings: number;
    runs: number;
    average: number;
    strike_rate: number;
    sixes: number;
  }>;
  topBowlers: Array<{
    player_id: string;
    player_name: string;
    innings: number;
    wickets: number;
    legal_balls: number;
    economy: number;
    average: number;
  }>;
  champions: Array<{
    champion: string;
    titles: number;
    seasons: string;
  }>;
}

export function OverviewView({
  filters,
  onNavigate,
  onSelectPlayer,
}: {
  filters: GlobalFilters;
  onNavigate: (tab: string) => void;
  onSelectPlayer: (playerId: string) => void;
}) {
  const [data, setData] = useState<OverviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    setError(null);
    apiGet<OverviewResponse>(`/api/overview?${filterParams(filters)}`)
      .then(setData)
      .catch((e) => setError((e as Error).message))
      .finally(() => setLoading(false));
  };

  useEffect(load, [filters.seasonFrom, filters.seasonTo, filters.team]);

  if (loading) {
    return (
      <div className="px-4 sm:px-7 py-6 max-w-[1440px] mx-auto">
        <LoadingGrid rows={6} />
      </div>
    );
  }
  if (error) {
    return (
      <div className="px-4 sm:px-7 py-6 max-w-[1440px] mx-auto">
        <ErrorBanner message={error} onRetry={load} />
      </div>
    );
  }
  if (!data) return null;

  const s = data.summary;
  const maxBatRuns = data.topBatters[0]?.runs || 1;
  const maxBowlWkts = data.topBowlers[0]?.wickets || 1;

  return (
    <div className="pb-10">
      {/* Full-bleed Architectural Masthead */}
      <div className="relative overflow-hidden bg-[#0B1220] border-b border-[#1E2A40]">
        <img
          src="/src/assets/images/stadium_night_hero_1798819296407.jpg"
          alt="Cricket stadium illuminated under floodlights at dusk"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-[center_58%] opacity-42"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#0B1220]/96 via-[#0B1220]/84 to-[#0B1220]/50" />
        <div className="relative z-10 max-w-[1440px] mx-auto px-4 sm:px-7 py-9 sm:py-11 flex flex-col lg:flex-row lg:items-end justify-between gap-8">
          <div className="max-w-2xl">
            <div className="text-[11.5px] font-mono text-[#F2B705] tracking-[0.02em]">
              Indian Premier League · {filters.seasonFrom}–{filters.seasonTo}
              {filters.team !== 'ALL' ? ` · ${filters.team}` : ''}
            </div>
            <h1
              className="font-display text-3xl sm:text-[38px] font-semibold text-white tracking-[-0.03em] leading-[1.08] mt-2"
              style={{ textWrap: 'balance' }}
            >
              Historical match intelligence from every recorded delivery
            </h1>
            <p className="text-[13.5px] text-slate-300 mt-3 max-w-xl leading-relaxed">
              Verified Cricsheet ball-by-ball archive covering {fmtNum(s.total_matches)} matches across 19 completed seasons with franchise-identity normalization and zero synthetic data.
            </p>
          </div>

          <div className="flex flex-wrap items-end gap-7 lg:border-l lg:border-slate-600/50 lg:pl-7 shrink-0">
            {data.latestSeason?.champion && (
              <div>
                <div className="text-[11px] text-slate-400">Reigning champion ({data.latestSeason.season})</div>
                <div className="font-display text-lg font-semibold text-white mt-0.5 whitespace-nowrap">
                  {data.latestSeason.champion}
                </div>
                {data.latestSeason.runner_up && (
                  <div className="text-[11px] text-slate-400 mt-0.5">
                    Runner-up: {data.latestSeason.runner_up}
                  </div>
                )}
              </div>
            )}
            <button
              type="button"
              onClick={() => onNavigate('datacenter')}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-[12px] font-medium text-[#0B1220] bg-[#F2B705] hover:bg-[#ffca2c] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Audit archive</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Content Grid */}
      <div className="max-w-[1440px] mx-auto px-4 sm:px-7 pt-6 space-y-6">
        {/* Hairline-divided KPI Ledger */}
        <MetricLedger
          items={[
            {
              label: 'Matches',
              value: fmtNum(s.total_matches),
              sublabel: `${fmtNum(s.decided_matches)} decided · ${s.tied_matches} tied`,
            },
            {
              label: 'Deliveries',
              value: fmtNum(s.total_deliveries),
              sublabel: 'Ball-by-ball records',
            },
            {
              label: 'Aggregate runs',
              value: fmtNum(s.total_runs),
              sublabel: `${fmtNum(s.total_fours)} fours · ${fmtNum(s.total_sixes)} sixes`,
            },
            {
              label: 'Avg 1st innings',
              value: String(s.avg_first_innings),
              sublabel: `Overall RR ${s.run_rate}`,
              accent: true,
            },
            {
              label: 'Highest total',
              value: String(s.highest_score),
              sublabel: data.highestRecord
                ? `${data.highestRecord.inn1_team_id} v ${data.highestRecord.inn2_team_id} · ${data.highestRecord.season}`
                : undefined,
            },
          ]}
        />

        {/* Asymmetric Editorial Chart Split (7/5 ratio) */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <Panel className="xl:col-span-7">
            <PanelHeader
              title="First-innings scoring inflation"
              subtitle="Completed 1st-innings average score by IPL season"
              action={
                <span className="font-mono text-[11px] tabular-nums text-slate-500">
                  Peak: {Math.max(...data.seasonTrends.map((t) => t.avg_first_innings || 0))}
                </span>
              }
            />
            <div className="px-5 pt-5 pb-4 h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.seasonTrends} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <defs>
                    <linearGradient id="editorialScoreFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={CHART.ink} stopOpacity={0.14} />
                      <stop offset="100%" stopColor={CHART.ink} stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid stroke={CHART.grid} vertical={false} />
                  <XAxis dataKey="season" tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: CHART.axis }} />
                  <YAxis domain={['auto', 'auto']} tick={AXIS_TICK} tickLine={false} axisLine={false} />
                  <Tooltip content={<EditorialTooltip formatter={(v) => `${v} runs`} />} />
                  <Area
                    type="monotone"
                    dataKey="avg_first_innings"
                    name="Avg 1st Innings"
                    stroke={CHART.ink}
                    strokeWidth={2.2}
                    fill="url(#editorialScoreFill)"
                    activeDot={{ r: 4, fill: CHART.ochre, stroke: '#fff', strokeWidth: 2 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </Panel>

          <Panel className="xl:col-span-5">
            <PanelHeader
              title="Phase scoring pace"
              subtitle="Runs per over: Powerplay, Middle, Death"
            />
            <div className="px-5 pt-5 pb-4 h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={data.phaseTrends} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid stroke={CHART.grid} vertical={false} />
                  <XAxis dataKey="season" tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: CHART.axis }} />
                  <YAxis domain={[5.5, 13]} tick={AXIS_TICK} tickLine={false} axisLine={false} />
                  <Tooltip content={<EditorialTooltip formatter={(v) => `${v} rpo`} />} />
                  <Legend wrapperStyle={{ fontSize: 11, fontFamily: 'DM Sans, sans-serif' }} iconType="plainline" />
                  <Line type="monotone" dataKey="death_rr" name="Death (16–20)" stroke={CHART.ochre} strokeWidth={2.2} dot={false} activeDot={{ r: 3.5 }} />
                  <Line type="monotone" dataKey="pp_rr" name="Powerplay (1–6)" stroke={CHART.ink} strokeWidth={2} dot={false} activeDot={{ r: 3.5 }} />
                  <Line type="monotone" dataKey="mid_rr" name="Middle (7–15)" stroke={CHART.teal} strokeWidth={1.8} dot={false} activeDot={{ r: 3.5 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Panel>
        </div>

        {/* Leaderboards & Champions Ledger */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <Panel className="xl:col-span-4">
            <PanelHeader
              title="Leading batters"
              subtitle="Select any row to open dossier"
              action={
                <button
                  type="button"
                  onClick={() => onNavigate('batting')}
                  className="text-[11.5px] font-medium text-[#B88204] hover:text-[#926700] cursor-pointer whitespace-nowrap"
                >
                  All batters →
                </button>
              }
            />
            <table className="w-full text-[12px]">
              <thead className="bg-[#F8F9FB] border-b border-[#E2E6ED] text-slate-500">
                <tr>
                  <th className="text-left pl-5 pr-2 py-2.5 font-medium w-8">#</th>
                  <th className="text-left px-2 py-2.5 font-medium">Batter</th>
                  <th className="text-right px-3 py-2.5 font-medium">Runs</th>
                  <th className="text-right pr-5 pl-2 py-2.5 font-medium">SR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF0F4]">
                {data.topBatters.map((b, i) => (
                  <tr
                    key={b.player_id}
                    onClick={() => onSelectPlayer(b.player_id)}
                    className="hover:bg-[#F8F9FB] cursor-pointer transition-colors"
                  >
                    <td className="pl-5 pr-2 py-2.5 font-mono tabular-nums text-[11px] text-slate-400">{i + 1}</td>
                    <td className="px-2 py-2.5">
                      <div className="font-medium text-[#0B1220] leading-tight">{b.player_name}</div>
                      <InlineBar value={b.runs} max={maxBatRuns} color="bg-[#0F1F3D]" />
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums font-semibold text-[#0B1220]">
                      {fmtNum(b.runs)}
                    </td>
                    <td className="pr-5 pl-2 py-2.5 text-right font-mono tabular-nums text-slate-600">
                      {b.strike_rate}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>

          <Panel className="xl:col-span-4">
            <PanelHeader
              title="Leading bowlers"
              subtitle="Bowler-credited dismissals"
              action={
                <button
                  type="button"
                  onClick={() => onNavigate('bowling')}
                  className="text-[11.5px] font-medium text-[#B88204] hover:text-[#926700] cursor-pointer whitespace-nowrap"
                >
                  All bowlers →
                </button>
              }
            />
            <table className="w-full text-[12px]">
              <thead className="bg-[#F8F9FB] border-b border-[#E2E6ED] text-slate-500">
                <tr>
                  <th className="text-left pl-5 pr-2 py-2.5 font-medium w-8">#</th>
                  <th className="text-left px-2 py-2.5 font-medium">Bowler</th>
                  <th className="text-right px-3 py-2.5 font-medium">Wkts</th>
                  <th className="text-right pr-5 pl-2 py-2.5 font-medium">Econ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF0F4]">
                {data.topBowlers.map((b, i) => (
                  <tr
                    key={b.player_id}
                    onClick={() => onSelectPlayer(b.player_id)}
                    className="hover:bg-[#F8F9FB] cursor-pointer transition-colors"
                  >
                    <td className="pl-5 pr-2 py-2.5 font-mono tabular-nums text-[11px] text-slate-400">{i + 1}</td>
                    <td className="px-2 py-2.5">
                      <div className="font-medium text-[#0B1220] leading-tight">{b.player_name}</div>
                      <InlineBar value={b.wickets} max={maxBowlWkts} color="bg-[#B88204]" />
                      <div className="text-[10px] font-mono text-slate-400 mt-0.5">{fmtOvers(b.legal_balls)} ov</div>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono tabular-nums font-semibold text-[#0B1220]">
                      {b.wickets}
                    </td>
                    <td className="pr-5 pl-2 py-2.5 text-right font-mono tabular-nums text-slate-600">
                      {b.economy}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Panel>

          <Panel className="xl:col-span-4 flex flex-col">
            <PanelHeader
              title="Championship honours"
              subtitle={`Title winners · ${filters.seasonFrom}–${filters.seasonTo}`}
            />
            <div className="px-5 pt-4 h-[196px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.champions} layout="vertical" margin={{ top: 0, right: 16, left: 0, bottom: 0 }}>
                  <XAxis type="number" allowDecimals={false} tick={AXIS_TICK} axisLine={false} tickLine={false} />
                  <YAxis type="category" dataKey="champion" width={132} tick={{ ...AXIS_TICK_TEXT, fontSize: 10.5 }} axisLine={false} tickLine={false} />
                  <Tooltip content={<EditorialTooltip formatter={(v) => `${v} title(s)`} />} />
                  <Bar dataKey="titles" name="Titles" fill={CHART.ochre} barSize={14} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-2 px-5 pb-4 divide-y divide-[#EEF0F4] border-t border-[#E2E6ED] flex-1">
              {data.champions.map((c) => (
                <div key={c.champion} className="flex items-baseline justify-between gap-3 py-2 text-[11.5px]">
                  <span className="font-medium text-[#0B1220] truncate">{c.champion}</span>
                  <span className="font-mono tabular-nums text-slate-500 text-[10.5px] shrink-0">{c.seasons}</span>
                </div>
              ))}
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
