import { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import { apiGet, filterParams, fmtNum, fmtOvers, type GlobalFilters, type MetaVenue } from '../lib/api';
import {
  AXIS_TICK,
  CHART,
  EditorialTooltip,
  ErrorBanner,
  LoadingGrid,
  PageIntro,
  Panel,
  PanelHeader,
} from './ui';

interface MatchRow {
  match_id: number;
  season: number;
  date: string;
  stage: string;
  city: string;
  venue_canonical: string;
  team1_id: string;
  team1_canonical: string;
  team2_id: string;
  team2_canonical: string;
  toss_winner: string;
  toss_decision: string;
  winner: string | null;
  result_type: string;
  result_method: string;
  win_by_runs: number | null;
  win_by_wickets: number | null;
  player_of_match: string | null;
  is_super_over: number;
  inn1_team_id: string;
  inn1_runs: number;
  inn1_wickets: number;
  inn1_balls: number;
  inn2_team_id: string;
  inn2_runs: number;
  inn2_wickets: number;
  inn2_balls: number;
}

interface MatchDetail {
  match: MatchRow & { venue_original: string; team1_original: string; team2_original: string; umpire1: string | null; umpire2: string | null; data_version: string };
  overSummary: Array<{ innings: number; is_super_over: number; batting_team_id: string; over_display: number; runs: number; wickets: number }>;
  battingCard: Array<{ innings: number; batting_team_id: string; batter: string; runs: number; balls: number; fours: number; sixes: number; sr: number; dismissal: string | null }>;
  bowlingCard: Array<{ innings: number; bowling_team_id: string; bowler: string; legal_balls: number; runs_conceded: number; wickets: number; dots: number; economy: number }>;
  deliveries: Array<{ innings: number; is_super_over: number; over_num: number; ball_num: number; batting_team_id: string; batter: string; bowler: string; batter_runs: number; extra_runs: number; total_runs: number; extra_type: string | null; is_wicket: number; dismissal_type: string | null; player_dismissed: string | null }>;
}

export function MatchesView({
  filters,
  venues,
  externalMatchId,
  onClearExternalMatch,
}: {
  filters: GlobalFilters;
  venues: MetaVenue[];
  externalMatchId: number | null;
  onClearExternalMatch: () => void;
}) {
  const [search, setSearch] = useState('');
  const [stage, setStage] = useState('ALL');
  const [venue, setVenue] = useState('ALL');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ total: number; items: MatchRow[] } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<MatchDetail | null>(null);
  const [detailTab, setDetailTab] = useState<'scorecard' | 'overs' | 'balls'>('scorecard');

  const load = () => {
    setLoading(true);
    setError(null);
    apiGet<{ total: number; items: MatchRow[] }>(
      `/api/matches?${filterParams(filters, { stage, venue, search, page, pageSize: 25 })}`
    )
      .then(setData)
      .catch((e) => setError((e as Error).message))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    setPage(1);
  }, [filters.seasonFrom, filters.seasonTo, filters.team, stage, venue, search]);

  useEffect(load, [filters.seasonFrom, filters.seasonTo, filters.team, stage, venue, search, page]);

  const openMatch = (id: number) => {
    setDetailTab('scorecard');
    apiGet<MatchDetail>(`/api/matches/${id}`)
      .then(setDetail)
      .catch(() => undefined);
  };

  useEffect(() => {
    if (externalMatchId) {
      openMatch(externalMatchId);
      onClearExternalMatch();
    }
  }, [externalMatchId]);

  const manhattanData = detail
    ? Array.from({ length: 20 }).map((_, idx) => {
        const ov = idx + 1;
        const i1 = detail.overSummary.find((o) => o.innings === 1 && o.over_display === ov);
        const i2 = detail.overSummary.find((o) => o.innings === 2 && o.over_display === ov);
        return {
          over: ov,
          [detail.match.inn1_team_id || 'Inn 1']: i1?.runs ?? 0,
          [detail.match.inn2_team_id || 'Inn 2']: i2?.runs ?? 0,
        };
      })
    : [];

  return (
    <div className="space-y-6">
      <PageIntro
        kicker={`Match archive · ${filters.seasonFrom}–${filters.seasonTo}`}
        title="Complete fixture ledger & scorecards"
        description="Inspect any IPL fixture with full batting/bowling cards, over-by-over scoring progression, and raw delivery-by-delivery logs."
      />

      <div className="flex flex-wrap items-center gap-2.5 bg-white border border-[#E2E6ED] p-3">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search club, venue, PoM, match ID…"
            className="w-full pl-8 pr-3 py-1.5 text-[12px] border border-[#CBD2DE] bg-white text-[#0B1220]"
          />
        </div>
        <select value={stage} onChange={(e) => setStage(e.target.value)} className="editorial-select text-[12px] border border-[#CBD2DE] pl-2.5 py-1.5 bg-white">
          <option value="ALL">All stages</option>
          <option value="League">League</option>
          <option value="Playoffs">All playoffs</option>
          <option value="Final">Finals only</option>
        </select>
        <select value={venue} onChange={(e) => setVenue(e.target.value)} className="editorial-select text-[12px] border border-[#CBD2DE] pl-2.5 py-1.5 bg-white max-w-[240px]">
          <option value="ALL">All venues</option>
          {venues.map((v) => (
            <option key={v.venue_id} value={v.canonical_name}>{v.canonical_name}</option>
          ))}
        </select>
      </div>

      {loading ? (
        <LoadingGrid rows={8} />
      ) : error ? (
        <ErrorBanner message={error} onRetry={load} />
      ) : data ? (
        <Panel>
          <PanelHeader
            title={`${fmtNum(data.total)} fixtures matched`}
            subtitle="Select any row to open the full scorecard and delivery record"
          />
          <div className="overflow-x-auto">
            <table className="w-full text-[12px]">
              <thead className="bg-[#F8F9FB] border-b border-[#E2E6ED] text-slate-500">
                <tr>
                  <th className="text-left pl-5 pr-3 py-2.5 font-medium">Date</th>
                  <th className="text-left px-3 py-2.5 font-medium">Stage</th>
                  <th className="text-left px-3 py-2.5 font-medium">Innings ledger</th>
                  <th className="text-left px-3 py-2.5 font-medium">Result</th>
                  <th className="text-left px-3 py-2.5 font-medium">Venue</th>
                  <th className="text-left pr-5 pl-3 py-2.5 font-medium">PoM</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF0F4]">
                {data.items.map((m) => (
                  <tr key={m.match_id} onClick={() => openMatch(m.match_id)} className="hover:bg-[#F8F9FB] cursor-pointer transition-colors">
                    <td className="pl-5 pr-3 py-2.5 font-mono tabular-nums text-slate-600 whitespace-nowrap">{m.date}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <span className={m.stage === 'Final' ? 'text-[#B88204] font-semibold' : 'text-slate-600'}>
                        {m.stage}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-mono tabular-nums text-[#0B1220] whitespace-nowrap">
                      {m.inn1_team_id} {m.inn1_runs ?? '—'}/{m.inn1_wickets ?? '—'}
                      <span className="text-slate-300 mx-1.5">|</span>
                      {m.inn2_team_id || m.team2_id} {m.inn2_runs ?? '—'}/{m.inn2_wickets ?? '—'}
                    </td>
                    <td className="px-3 py-2.5 text-slate-800 whitespace-nowrap">
                      {m.winner ? (
                        <span className="font-medium">
                          {m.winner}
                          <span className="text-slate-500 font-normal">
                            {m.win_by_runs ? ` · ${m.win_by_runs}r` : m.win_by_wickets ? ` · ${m.win_by_wickets}w` : ''}
                            {m.result_method === 'D/L' ? ' (D/L)' : ''}
                            {m.is_super_over ? ' (SO)' : ''}
                          </span>
                        </span>
                      ) : (
                        <span className="text-slate-500">{m.result_type}</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-slate-600 truncate max-w-[200px]">{m.venue_canonical}</td>
                    <td className="pr-5 pl-3 py-2.5 text-slate-700 whitespace-nowrap">{m.player_of_match || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between px-5 py-3 border-t border-[#E2E6ED] text-[12px] text-slate-600">
            <span className="font-mono tabular-nums">
              Page {page} of {Math.max(1, Math.ceil(data.total / 25))}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="inline-flex items-center gap-1 px-3 py-1 border border-[#CBD2DE] hover:border-[#0B1220] disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" /> Prev
              </button>
              <button
                type="button"
                disabled={page >= Math.ceil(data.total / 25)}
                onClick={() => setPage((p) => p + 1)}
                className="inline-flex items-center gap-1 px-3 py-1 border border-[#CBD2DE] hover:border-[#0B1220] disabled:opacity-40 cursor-pointer"
              >
                Next <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </Panel>
      ) : null}

      {/* Match Scorecard Modal */}
      {detail && (
        <div className="fixed inset-0 z-50 bg-[#0B1220]/70 backdrop-blur-[2px] flex items-center justify-center p-4" onClick={() => setDetail(null)}>
          <div className="bg-white border border-[#CBD2DE] w-full max-w-4xl max-h-[88vh] flex flex-col overflow-hidden shadow-2xl" onClick={(e) => e.stopPropagation()}>
            <div className="px-6 py-5 border-b border-[#1E2A40] flex items-start justify-between gap-4 bg-[#0B1220] text-white">
              <div>
                <div className="text-[11px] text-[#F2B705] font-mono">
                  Match #{detail.match.match_id} · IPL {detail.match.season} · {detail.match.stage} · {detail.match.date}
                </div>
                <h3 className="font-display text-xl font-semibold tracking-[-0.02em] mt-1">
                  {detail.match.team1_canonical} vs {detail.match.team2_canonical}
                </h3>
                <div className="text-[12px] text-slate-300 mt-1">
                  {detail.match.venue_canonical} · Toss: {detail.match.toss_winner} elected to {detail.match.toss_decision}
                  {detail.match.umpire1 ? ` · Umpires: ${detail.match.umpire1}${detail.match.umpire2 ? `, ${detail.match.umpire2}` : ''}` : ''}
                </div>
              </div>
              <button type="button" onClick={() => setDetail(null)} className="p-1 text-slate-400 hover:text-white cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="px-6 py-2.5 border-b border-[#E2E6ED] bg-[#F8F9FB] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center border border-[#CBD2DE] bg-white">
                {[
                  { id: 'scorecard', label: 'Scorecard' },
                  { id: 'overs', label: 'Over progression' },
                  { id: 'balls', label: `Ball log (${detail.deliveries.length})` },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setDetailTab(t.id as typeof detailTab)}
                    className={`px-3.5 py-1.5 text-[11.5px] font-medium transition-colors cursor-pointer ${
                      detailTab === t.id ? 'bg-[#0B1220] text-white' : 'text-slate-600 hover:text-[#0B1220]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <div className="text-[12px] font-medium text-[#0B1220]">
                {detail.match.winner ? `Winner: ${detail.match.winner}` : `Result: ${detail.match.result_type}`}
                {detail.match.player_of_match ? ` · PoM: ${detail.match.player_of_match}` : ''}
              </div>
            </div>

            <div className="p-6 overflow-y-auto flex-1 space-y-6">
              {detailTab === 'scorecard' && (
                <>
                  {[1, 2].map((inn) => {
                    const batRows = detail.battingCard.filter((b) => b.innings === inn);
                    const bowlRows = detail.bowlingCard.filter((b) => b.innings === inn);
                    if (!batRows.length) return null;
                    const teamId = inn === 1 ? detail.match.inn1_team_id : detail.match.inn2_team_id;
                    const runs = inn === 1 ? detail.match.inn1_runs : detail.match.inn2_runs;
                    const wkts = inn === 1 ? detail.match.inn1_wickets : detail.match.inn2_wickets;
                    const balls = inn === 1 ? detail.match.inn1_balls : detail.match.inn2_balls;
                    return (
                      <div key={inn} className="space-y-3">
                        <div className="flex items-baseline justify-between border-b-2 border-[#0B1220] pb-1.5">
                          <h4 className="font-display text-[15px] font-semibold text-[#0B1220]">Innings {inn} — {teamId}</h4>
                          <span className="font-mono tabular-nums text-[15px] font-semibold text-[#0B1220]">
                            {runs}/{wkts} <span className="text-[12px] font-normal text-slate-500">({fmtOvers(balls)} ov)</span>
                          </span>
                        </div>
                        <table className="w-full text-[12px]">
                          <thead className="text-slate-500 border-b border-[#E2E6ED]">
                            <tr>
                              <th className="text-left py-1.5 font-medium">Batter</th>
                              <th className="text-left py-1.5 font-medium">Dismissal</th>
                              <th className="text-right py-1.5 font-medium">R</th>
                              <th className="text-right py-1.5 font-medium">B</th>
                              <th className="text-right py-1.5 font-medium">4s</th>
                              <th className="text-right py-1.5 font-medium">6s</th>
                              <th className="text-right py-1.5 font-medium">SR</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#EEF0F4]">
                            {batRows.map((b) => (
                              <tr key={b.batter}>
                                <td className="py-1.5 font-medium text-[#0B1220]">{b.batter}</td>
                                <td className="py-1.5 text-slate-500">{b.dismissal || 'not out'}</td>
                                <td className="py-1.5 text-right font-mono tabular-nums font-semibold text-[#0B1220]">{b.runs}</td>
                                <td className="py-1.5 text-right font-mono tabular-nums text-slate-600">{b.balls}</td>
                                <td className="py-1.5 text-right font-mono tabular-nums text-slate-600">{b.fours}</td>
                                <td className="py-1.5 text-right font-mono tabular-nums text-slate-600">{b.sixes}</td>
                                <td className="py-1.5 text-right font-mono tabular-nums text-slate-600">{b.sr}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>

                        <table className="w-full text-[12px] mt-2 bg-[#F8F9FB] border border-[#E2E6ED]">
                          <thead className="text-slate-500 border-b border-[#E2E6ED]">
                            <tr>
                              <th className="text-left px-3 py-1.5 font-medium">Bowler</th>
                              <th className="text-right px-2 py-1.5 font-medium">O</th>
                              <th className="text-right px-2 py-1.5 font-medium">R</th>
                              <th className="text-right px-2 py-1.5 font-medium">W</th>
                              <th className="text-right px-2 py-1.5 font-medium">Dots</th>
                              <th className="text-right px-3 py-1.5 font-medium">Econ</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-[#EEF0F4]">
                            {bowlRows.map((bw) => (
                              <tr key={bw.bowler}>
                                <td className="px-3 py-1.5 font-medium text-[#0B1220]">{bw.bowler}</td>
                                <td className="px-2 py-1.5 text-right font-mono tabular-nums text-slate-600">{fmtOvers(bw.legal_balls)}</td>
                                <td className="px-2 py-1.5 text-right font-mono tabular-nums text-slate-600">{bw.runs_conceded}</td>
                                <td className="px-2 py-1.5 text-right font-mono tabular-nums font-semibold text-[#B88204]">{bw.wickets}</td>
                                <td className="px-2 py-1.5 text-right font-mono tabular-nums text-slate-600">{bw.dots}</td>
                                <td className="px-3 py-1.5 text-right font-mono tabular-nums text-slate-600">{bw.economy}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    );
                  })}
                </>
              )}

              {detailTab === 'overs' && (
                <div className="h-[340px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={manhattanData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                      <CartesianGrid stroke={CHART.grid} vertical={false} />
                      <XAxis dataKey="over" tick={AXIS_TICK} axisLine={{ stroke: CHART.axis }} tickLine={false} />
                      <YAxis tick={AXIS_TICK} axisLine={false} tickLine={false} />
                      <Tooltip content={<EditorialTooltip formatter={(v) => `${v} runs`} />} />
                      <Legend wrapperStyle={{ fontSize: 11 }} iconType="square" />
                      <Bar dataKey={detail.match.inn1_team_id || 'Inn 1'} fill={CHART.ink} />
                      <Bar dataKey={detail.match.inn2_team_id || 'Inn 2'} fill={CHART.ochre} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}

              {detailTab === 'balls' && (
                <table className="w-full text-[12px]">
                  <thead className="bg-[#F8F9FB] border-b border-[#E2E6ED] text-slate-500">
                    <tr>
                      <th className="text-left px-3 py-2 font-medium">Inn</th>
                      <th className="text-left px-3 py-2 font-medium">Over</th>
                      <th className="text-left px-3 py-2 font-medium">Batter</th>
                      <th className="text-left px-3 py-2 font-medium">Bowler</th>
                      <th className="text-center px-3 py-2 font-medium w-12">Ball</th>
                      <th className="text-left px-3 py-2 font-medium">Outcome</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF0F4]">
                    {detail.deliveries.map((d, i) => {
                      const marker = d.is_wicket
                        ? 'W'
                        : d.batter_runs === 6
                          ? '6'
                          : d.batter_runs === 4
                            ? '4'
                            : d.total_runs === 0
                              ? '·'
                              : String(d.total_runs);
                      const markerStyle = d.is_wicket
                        ? 'bg-[#B91C1C] text-white'
                        : d.batter_runs === 6
                          ? 'bg-[#B88204] text-white'
                          : d.batter_runs === 4
                            ? 'bg-[#0F1F3D] text-white'
                            : 'bg-slate-100 text-slate-700';
                      return (
                        <tr key={i} className="hover:bg-[#F8F9FB]">
                          <td className="px-3 py-1.5 font-mono text-slate-500">{d.is_super_over ? 'SO' : d.innings}</td>
                          <td className="px-3 py-1.5 font-mono tabular-nums text-slate-700">{d.over_num}.{d.ball_num}</td>
                          <td className="px-3 py-1.5 font-medium text-[#0B1220]">{d.batter}</td>
                          <td className="px-3 py-1.5 text-slate-600">{d.bowler}</td>
                          <td className="px-3 py-1.5 text-center">
                            <span className={`inline-flex items-center justify-center w-6 h-5 text-[10.5px] font-mono font-semibold ${markerStyle}`}>
                              {marker}
                            </span>
                          </td>
                          <td className="px-3 py-1.5 text-slate-600">
                            {d.is_wicket
                              ? `${d.dismissal_type} (${d.player_dismissed})`
                              : d.extra_type
                                ? `${d.extra_type} (+${d.extra_runs})`
                                : d.total_runs === 0
                                  ? 'Dot delivery'
                                  : `${d.batter_runs} run(s)`}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
