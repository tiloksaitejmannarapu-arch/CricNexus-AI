import { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { apiGet, filterParams, fmtNum, type GlobalFilters } from '../lib/api';
import {
  AXIS_TICK,
  AXIS_TICK_TEXT,
  CHART,
  EditorialTooltip,
  ErrorBanner,
  LoadingGrid,
  MetricLedger,
  PageIntro,
  Panel,
  PanelHeader,
} from './ui';

interface TossResponse {
  overall: {
    total_matches: number;
    field_first: number;
    bat_first: number;
    decided: number;
    toss_won_match: number;
    field_decision_wins: number;
    field_decision_decided: number;
    bat_decision_wins: number;
    bat_decision_decided: number;
    chasing_wins_all: number;
    defending_wins_all: number;
  };
  bySeason: Array<{ season: number; matches: number; field_pct: number; toss_win_pct: number; chase_win_pct: number }>;
  byTeam: Array<{ team_id: string; team_name: string; tosses_won: number; field_pct: number; win_pct_after_toss: number }>;
}

export function TossView({ filters }: { filters: GlobalFilters }) {
  const [data, setData] = useState<TossResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    setError(null);
    apiGet<TossResponse>(`/api/toss?${filterParams(filters)}`)
      .then(setData)
      .catch((e) => setError((e as Error).message))
      .finally(() => setLoading(false));
  };

  useEffect(load, [filters.seasonFrom, filters.seasonTo, filters.team]);

  if (loading) return <LoadingGrid rows={5} />;
  if (error) return <ErrorBanner message={error} onRetry={load} />;
  if (!data) return null;

  const o = data.overall;
  const fieldPct = o.total_matches ? ((o.field_first * 100) / o.total_matches).toFixed(1) : '0';
  const tossWinPct = o.decided ? ((o.toss_won_match * 100) / o.decided).toFixed(1) : '0';
  const chaseWinPct = o.decided ? ((o.chasing_wins_all * 100) / o.decided).toFixed(1) : '0';
  const fieldDecWinPct = o.field_decision_decided ? ((o.field_decision_wins * 100) / o.field_decision_decided).toFixed(1) : '0';

  return (
    <div className="space-y-6">
      <PageIntro
        kicker={`Strategic trends · ${filters.seasonFrom}–${filters.seasonTo}`}
        title="Toss decisions & chasing advantage"
        description="Track how dew expectations and batting depth shifted IPL captains toward bowling first — and whether the data rewards them."
      />

      <MetricLedger
        items={[
          { label: 'Elected to field first', value: `${fieldPct}%`, sublabel: `${fmtNum(o.field_first)} of ${fmtNum(o.total_matches)} matches`, accent: true },
          { label: 'Toss winner won match', value: `${tossWinPct}%`, sublabel: `${fmtNum(o.toss_won_match)} of ${fmtNum(o.decided)} decided` },
          { label: 'Field-first win rate', value: `${fieldDecWinPct}%`, sublabel: 'When captain chose to bowl' },
          { label: 'Overall chasing win %', value: `${chaseWinPct}%`, sublabel: `${fmtNum(o.chasing_wins_all)} chase · ${fmtNum(o.defending_wins_all)} defend` },
        ]}
      />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <Panel className="xl:col-span-7">
          <PanelHeader title="Field-first preference vs actual chasing success" subtitle="Season-by-season divergence between captain preference and outcome" />
          <div className="px-5 pt-5 pb-4 h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.bySeason} margin={{ top: 8, right: 12, left: -14, bottom: 0 }}>
                <CartesianGrid stroke={CHART.grid} vertical={false} />
                <XAxis dataKey="season" tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: CHART.axis }} />
                <YAxis domain={[20, 95]} tick={AXIS_TICK} tickLine={false} axisLine={false} />
                <Tooltip content={<EditorialTooltip formatter={(v) => `${v}%`} />} />
                <Legend wrapperStyle={{ fontSize: 11 }} iconType="plainline" />
                <Line type="monotone" dataKey="field_pct" name="Chose Field %" stroke={CHART.ink} strokeWidth={2.2} dot={false} activeDot={{ r: 3.5 }} />
                <Line type="monotone" dataKey="chase_win_pct" name="Chasing Win %" stroke={CHART.ochre} strokeWidth={2.2} dot={false} activeDot={{ r: 3.5 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel className="xl:col-span-5">
          <PanelHeader title="Toss conversion by franchise" subtitle="Field-first inclination vs match win % after winning toss" />
          <div className="px-5 pt-5 pb-4 h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.byTeam.slice(0, 10)} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid stroke={CHART.grid} vertical={false} />
                <XAxis dataKey="team_id" tick={AXIS_TICK_TEXT} tickLine={false} axisLine={{ stroke: CHART.axis }} />
                <YAxis domain={[0, 90]} tick={AXIS_TICK} tickLine={false} axisLine={false} />
                <Tooltip content={<EditorialTooltip formatter={(v) => `${v}%`} />} />
                <Legend wrapperStyle={{ fontSize: 11 }} iconType="square" />
                <Bar dataKey="field_pct" name="Field First %" fill={CHART.slateLight} barSize={11} />
                <Bar dataKey="win_pct_after_toss" name="Win % After Toss" fill={CHART.ink} barSize={11} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>
    </div>
  );
}
