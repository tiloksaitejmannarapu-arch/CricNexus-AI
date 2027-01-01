import { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { apiGet, filterParams, fmtNum, type GlobalFilters, type MetaTeam } from '../lib/api';
import {
  AXIS_TICK,
  AXIS_TICK_TEXT,
  CHART,
  CsvButton,
  EditorialTooltip,
  ErrorBanner,
  InlineBar,
  LoadingGrid,
  MetricLedger,
  PageIntro,
  Panel,
  PanelHeader,
} from './ui';

interface TeamRow {
  team_id: string;
  canonical_name: string;
  short_name: string;
  primary_color: string;
  is_active: boolean;
  first_season: number;
  last_season: number;
  aliases: string[];
  notes: string;
  matches: number;
  wins: number;
  losses: number;
  ties: number;
  no_results: number;
  win_pct: number;
  titles: number;
  finals: number;
  bat_first_win_pct: number;
  chase_win_pct: number;
  highest_score: number;
  avg_score: number;
  run_rate: number;
  fours: number;
  sixes: number;
  pp_rr: number;
  death_rr: number;
}

interface H2HResponse {
  teamA: string;
  teamB: string;
  total: number;
  winsA: number;
  winsB: number;
  ties: number;
  no_results: number;
  bySeason: Array<{ season: number; winsA: number; winsB: number }>;
  recentMatches: Array<{
    match_id: number;
    season: number;
    date: string;
    stage: string;
    venue_canonical: string;
    winner: string | null;
    result_type: string;
    win_by_runs: number | null;
    win_by_wickets: number | null;
    inn1_team_id: string;
    inn1_runs: number;
    inn1_wickets: number;
    inn2_team_id: string;
    inn2_runs: number;
    inn2_wickets: number;
  }>;
}

export function TeamsView({
  filters,
  teamsMeta,
  onSelectMatch,
}: {
  filters: GlobalFilters;
  teamsMeta: MetaTeam[];
  onSelectMatch: (matchId: number) => void;
}) {
  const [teams, setTeams] = useState<TeamRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [teamA, setTeamA] = useState('MI');
  const [teamB, setTeamB] = useState('CSK');
  const [h2h, setH2h] = useState<H2HResponse | null>(null);

  const load = () => {
    setLoading(true);
    setError(null);
    apiGet<TeamRow[]>(`/api/teams?${filterParams(filters)}`)
      .then(setTeams)
      .catch((e) => setError((e as Error).message))
      .finally(() => setLoading(false));
  };

  useEffect(load, [filters.seasonFrom, filters.seasonTo]);

  useEffect(() => {
    if (!teamA || !teamB || teamA === teamB) return;
    apiGet<H2HResponse>(
      `/api/teams/h2h?teamA=${encodeURIComponent(teamA)}&teamB=${encodeURIComponent(teamB)}&seasonFrom=${filters.seasonFrom}&seasonTo=${filters.seasonTo}`
    )
      .then(setH2h)
      .catch(() => setH2h(null));
  }, [teamA, teamB, filters.seasonFrom, filters.seasonTo]);

  if (loading) return <LoadingGrid rows={6} />;
  if (error) return <ErrorBanner message={error} onRetry={load} />;

  const activeTeams = teams.filter((t) => t.is_active);
  const defunctTeams = teams.filter((t) => !t.is_active);
  const topWinPct = [...teams].sort((a, b) => b.win_pct - a.win_pct)[0];
  const topScoreTeam = [...teams].sort((a, b) => b.highest_score - a.highest_score)[0];

  return (
    <div className="space-y-6">
      <PageIntro
        kicker={`Franchise ledger · ${filters.seasonFrom}–${filters.seasonTo}`}
        title="Team performance & historical rivalries"
        description="Official rebrands of the same legal franchise are unified while defunct clubs remain strictly separated."
        action={
          <CsvButton
            filename={`ipl-teams-${filters.seasonFrom}-${filters.seasonTo}.csv`}
            rows={teams.map((t) => ({
              team: t.canonical_name,
              status: t.is_active ? 'Active' : 'Defunct',
              matches: t.matches,
              wins: t.wins,
              losses: t.losses,
              win_pct: t.win_pct,
              titles: t.titles,
              finals: t.finals,
              avg_score: t.avg_score,
              run_rate: t.run_rate,
              highest_score: t.highest_score,
            }))}
          />
        }
      />

      <MetricLedger
        items={[
          { label: 'Active franchises', value: String(activeTeams.length), sublabel: `${defunctTeams.length} defunct kept separate` },
          { label: 'Highest win %', value: `${topWinPct?.win_pct ?? 0}%`, sublabel: topWinPct?.canonical_name, accent: true },
          { label: 'Highest innings', value: String(topScoreTeam?.highest_score ?? 0), sublabel: topScoreTeam?.canonical_name },
          { label: 'Most finals', value: String(Math.max(...teams.map((t) => t.finals), 0)), sublabel: [...teams].sort((a, b) => b.finals - a.finals)[0]?.short_name },
        ]}
      />

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <Panel>
          <PanelHeader title="Win percentage" subtitle="Decided fixtures only · active clubs" />
          <div className="px-5 pt-5 pb-4 h-[290px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={activeTeams} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid stroke={CHART.grid} vertical={false} />
                <XAxis dataKey="short_name" tick={AXIS_TICK_TEXT} tickLine={false} axisLine={{ stroke: CHART.axis }} />
                <YAxis domain={[35, 68]} tick={AXIS_TICK} tickLine={false} axisLine={false} />
                <Tooltip content={<EditorialTooltip formatter={(v) => `${v}%`} />} />
                <Bar dataKey="win_pct" name="Win %" fill={CHART.ink} barSize={24} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel>
          <PanelHeader title="Defending vs chasing success" subtitle="Win percentage batting first vs batting second" />
          <div className="px-5 pt-5 pb-4 h-[290px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={activeTeams} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid stroke={CHART.grid} vertical={false} />
                <XAxis dataKey="short_name" tick={AXIS_TICK_TEXT} tickLine={false} axisLine={{ stroke: CHART.axis }} />
                <YAxis domain={[0, 80]} tick={AXIS_TICK} tickLine={false} axisLine={false} />
                <Tooltip content={<EditorialTooltip formatter={(v) => `${v}%`} />} />
                <Legend wrapperStyle={{ fontSize: 11 }} iconType="square" />
                <Bar dataKey="bat_first_win_pct" name="Bat 1st Win %" fill={CHART.slateLight} barSize={13} />
                <Bar dataKey="chase_win_pct" name="Chase Win %" fill={CHART.ochre} barSize={13} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      {/* Franchise Ledger Table */}
      <Panel>
        <PanelHeader
          title="All franchises"
          subtitle="Ranked by championships won and historical win percentage"
        />
        <div className="overflow-x-auto">
          <table className="w-full text-[12px]">
            <thead className="bg-[#F8F9FB] border-b border-[#E2E6ED] text-slate-500">
              <tr>
                <th className="text-left pl-5 pr-3 py-2.5 font-medium">Franchise</th>
                <th className="text-left px-3 py-2.5 font-medium">Era</th>
                <th className="text-right px-3 py-2.5 font-medium">Mat</th>
                <th className="text-right px-3 py-2.5 font-medium">W–L</th>
                <th className="text-right px-3 py-2.5 font-medium w-[112px]">Win %</th>
                <th className="text-right px-3 py-2.5 font-medium">Titles</th>
                <th className="text-right px-3 py-2.5 font-medium">Finals</th>
                <th className="text-right px-3 py-2.5 font-medium">Avg</th>
                <th className="text-right px-3 py-2.5 font-medium">PP</th>
                <th className="text-right px-3 py-2.5 font-medium">Death</th>
                <th className="text-right pr-5 pl-3 py-2.5 font-medium">High</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF0F4]">
              {[...activeTeams, ...defunctTeams].sort((a, b) => b.titles - a.titles || b.win_pct - a.win_pct).map((t) => (
                <tr key={t.team_id} className="hover:bg-[#F8F9FB] transition-colors">
                  <td className="pl-5 pr-3 py-2.5">
                    <div className="font-medium text-[#0B1220]">
                      {t.canonical_name}
                      {!t.is_active && <span className="text-slate-400 font-normal ml-1.5">· Defunct</span>}
                    </div>
                    {t.aliases.length > 1 && (
                      <div className="text-[11px] text-slate-500">
                        Previously: {t.aliases.filter((a) => a !== t.canonical_name).join(', ')}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2.5 font-mono tabular-nums text-[11px] text-slate-500 whitespace-nowrap">
                    {t.first_season}–{t.last_season}
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700">{fmtNum(t.matches)}</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-600 whitespace-nowrap">
                    {t.wins}–{t.losses}
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <div className="font-mono tabular-nums font-semibold text-[#0B1220]">{t.win_pct}%</div>
                    <InlineBar value={t.win_pct} max={70} color={t.is_active ? 'bg-[#0F1F3D]' : 'bg-slate-400'} />
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums font-semibold text-[#B88204]">{t.titles}</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-600">{t.finals}</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700">{t.avg_score}</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-600">{t.pp_rr}</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-600">{t.death_rr}</td>
                  <td className="pr-5 pl-3 py-2.5 text-right font-mono tabular-nums font-medium text-[#0B1220]">{t.highest_score}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {/* Head-to-Head Explorer */}
      <Panel>
        <PanelHeader
          title="Head-to-head series"
          subtitle="Direct historical meetings between any two clubs"
          action={
            <div className="flex items-center gap-2">
              <select
                value={teamA}
                onChange={(e) => setTeamA(e.target.value)}
                className="editorial-select text-[11.5px] border border-[#CBD2DE] pl-2.5 py-1.5 bg-white text-[#0B1220]"
              >
                {teamsMeta.map((t) => (
                  <option key={t.team_id} value={t.team_id}>{t.canonical_name}</option>
                ))}
              </select>
              <span className="text-[11px] font-mono text-slate-400">vs</span>
              <select
                value={teamB}
                onChange={(e) => setTeamB(e.target.value)}
                className="editorial-select text-[11.5px] border border-[#CBD2DE] pl-2.5 py-1.5 bg-white text-[#0B1220]"
              >
                {teamsMeta.map((t) => (
                  <option key={t.team_id} value={t.team_id}>{t.canonical_name}</option>
                ))}
              </select>
            </div>
          }
        />
        {teamA === teamB ? (
          <div className="p-6 text-[13px] text-slate-500">Choose two distinct franchises to view their head-to-head ledger.</div>
        ) : h2h ? (
          <div>
            <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#E2E6ED] border-b border-[#E2E6ED]">
              <div className="px-5 py-4">
                <div className="text-[11px] text-slate-500">Meetings</div>
                <div className="font-display text-2xl font-semibold tabular-nums mt-1">{h2h.total}</div>
              </div>
              <div className="px-5 py-4">
                <div className="text-[11px] text-slate-500">{teamA} wins</div>
                <div className="font-display text-2xl font-semibold tabular-nums text-[#0B1220] mt-1">{h2h.winsA}</div>
              </div>
              <div className="px-5 py-4">
                <div className="text-[11px] text-slate-500">{teamB} wins</div>
                <div className="font-display text-2xl font-semibold tabular-nums text-[#B88204] mt-1">{h2h.winsB}</div>
              </div>
              <div className="px-5 py-4">
                <div className="text-[11px] text-slate-500">Ties / No result</div>
                <div className="font-display text-2xl font-semibold tabular-nums text-slate-600 mt-1">
                  {h2h.ties} / {h2h.no_results}
                </div>
              </div>
            </div>

            {h2h.total > 0 && (
              <div className="h-[5px] w-full flex bg-slate-100">
                <div className="bg-[#0F1F3D]" style={{ width: `${(h2h.winsA / Math.max(1, h2h.winsA + h2h.winsB)) * 100}%` }} />
                <div className="bg-[#B88204]" style={{ width: `${(h2h.winsB / Math.max(1, h2h.winsA + h2h.winsB)) * 100}%` }} />
              </div>
            )}

            <div className="overflow-x-auto">
              <table className="w-full text-[12px]">
                <thead className="bg-[#F8F9FB] border-b border-[#E2E6ED] text-slate-500">
                  <tr>
                    <th className="text-left pl-5 pr-3 py-2.5 font-medium">Date</th>
                    <th className="text-left px-3 py-2.5 font-medium">Stage</th>
                    <th className="text-left px-3 py-2.5 font-medium">Scorecard</th>
                    <th className="text-left px-3 py-2.5 font-medium">Venue</th>
                    <th className="text-left pr-5 pl-3 py-2.5 font-medium">Outcome</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF0F4]">
                  {h2h.recentMatches.map((m) => (
                    <tr key={m.match_id} onClick={() => onSelectMatch(m.match_id)} className="hover:bg-[#F8F9FB] cursor-pointer">
                      <td className="pl-5 pr-3 py-2.5 font-mono tabular-nums text-slate-600 whitespace-nowrap">{m.date}</td>
                      <td className="px-3 py-2.5 text-slate-700 whitespace-nowrap">{m.stage}</td>
                      <td className="px-3 py-2.5 font-mono tabular-nums text-[#0B1220] whitespace-nowrap">
                        {m.inn1_team_id} {m.inn1_runs}/{m.inn1_wickets} — {m.inn2_team_id} {m.inn2_runs}/{m.inn2_wickets}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600 truncate max-w-[240px]">{m.venue_canonical}</td>
                      <td className="pr-5 pl-3 py-2.5 font-medium text-[#0B1220] whitespace-nowrap">
                        {m.winner
                          ? `${m.winner} (${m.win_by_runs ? `${m.win_by_runs}r` : m.win_by_wickets ? `${m.win_by_wickets}w` : m.result_type})`
                          : m.result_type}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="p-6 text-[13px] text-slate-500">Loading series ledger…</div>
        )}
      </Panel>
    </div>
  );
}
