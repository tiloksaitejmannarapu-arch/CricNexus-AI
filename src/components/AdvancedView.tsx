import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiGet, filterParams, fmtNum, type GlobalFilters } from '../lib/api';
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

interface AdvancedResponse {
  overProfile: Array<{
    over_display: number;
    era_2008_2013: number;
    era_2014_2021: number;
    era_2022_2026: number;
    wicket_pct: number;
  }>;
  phaseComparison: Array<{
    phase: string;
    deliveries: number;
    runs: number;
    wickets: number;
    fours: number;
    sixes: number;
    run_rate: number;
    dot_pct: number;
    boundary_ball_pct: number;
  }>;
  topRivalries: Array<{
    batter: string;
    bowler: string;
    dismissals: number;
    runs: number;
    balls: number;
    sr: number;
  }>;
  boundaryVsDot: Array<{
    team_id: string;
    innings: number;
    run_rate: number;
    dot_pct: number;
    boundary_run_pct: number;
  }>;
}

export function AdvancedView({ filters }: { filters: GlobalFilters }) {
  const [data, setData] = useState<AdvancedResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    setError(null);
    apiGet<AdvancedResponse>(`/api/advanced?${filterParams(filters)}`)
      .then(setData)
      .catch((e) => setError((e as Error).message))
      .finally(() => setLoading(false));
  };

  useEffect(load, [filters.seasonFrom, filters.seasonTo]);

  if (loading) return <LoadingGrid rows={6} />;
  if (error) return <ErrorBanner message={error} onRetry={load} />;
  if (!data) return null;

  return (
    <div className="space-y-6">
      <PageIntro
        kicker={`Delivery-level research · ${filters.seasonFrom}–${filters.seasonTo}`}
        title="Era evolution, over profiles & tactical rivalries"
        description="Direct ball-by-ball computation examining how T20 scoring velocity, wicket hazard, and matchup dominance transformed over 19 seasons."
      />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <Panel className="xl:col-span-7">
          <PanelHeader
            title="Scoring pace by over across three eras"
            subtitle="Runs per over comparing 2008–2013, 2014–2021, and 2022–2026"
          />
          <div className="px-5 pt-5 pb-4 h-[310px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.overProfile} margin={{ top: 8, right: 12, left: -14, bottom: 0 }}>
                <CartesianGrid stroke={CHART.grid} vertical={false} />
                <XAxis dataKey="over_display" tick={AXIS_TICK} axisLine={{ stroke: CHART.axis }} tickLine={false} />
                <YAxis domain={[5, 13]} tick={AXIS_TICK} axisLine={false} tickLine={false} />
                <Tooltip content={<EditorialTooltip formatter={(v) => `${v} rpo`} />} />
                <Legend wrapperStyle={{ fontSize: 11 }} iconType="plainline" />
                <Line type="monotone" dataKey="era_2022_2026" name="2022–2026" stroke={CHART.ochre} strokeWidth={2.5} dot={false} activeDot={{ r: 3.5 }} />
                <Line type="monotone" dataKey="era_2014_2021" name="2014–2021" stroke={CHART.ink} strokeWidth={2} dot={false} activeDot={{ r: 3.5 }} />
                <Line type="monotone" dataKey="era_2008_2013" name="2008–2013" stroke={CHART.slateLight} strokeWidth={1.6} strokeDasharray="4 3" dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel className="xl:col-span-5">
          <PanelHeader
            title="Wicket probability by over"
            subtitle="Share of legal deliveries resulting in a dismissal"
          />
          <div className="px-5 pt-5 pb-4 h-[310px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.overProfile} margin={{ top: 8, right: 10, left: -16, bottom: 0 }}>
                <CartesianGrid stroke={CHART.grid} vertical={false} />
                <XAxis dataKey="over_display" tick={AXIS_TICK} axisLine={{ stroke: CHART.axis }} tickLine={false} />
                <YAxis tick={AXIS_TICK} axisLine={false} tickLine={false} />
                <Tooltip content={<EditorialTooltip formatter={(v) => `${v}%`} />} />
                <Bar dataKey="wicket_pct" name="Wicket % / ball" fill={CHART.ink} barSize={14} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      <Panel>
        <PanelHeader title="Innings phase efficiency matrix" subtitle="Direct aggregation over regular-innings deliveries" />
        <div className="overflow-x-auto">
          <table className="w-full text-[12px]">
            <thead className="bg-[#F8F9FB] border-b border-[#E2E6ED] text-slate-500">
              <tr>
                <th className="text-left pl-5 pr-3 py-2.5 font-medium">Phase</th>
                <th className="text-right px-3 py-2.5 font-medium">Deliveries</th>
                <th className="text-right px-3 py-2.5 font-medium">Runs</th>
                <th className="text-right px-3 py-2.5 font-medium">Wickets</th>
                <th className="text-right px-3 py-2.5 font-medium">Run rate</th>
                <th className="text-right px-3 py-2.5 font-medium">Dot %</th>
                <th className="text-right px-3 py-2.5 font-medium">Boundary ball %</th>
                <th className="text-right px-3 py-2.5 font-medium">4s</th>
                <th className="text-right pr-5 pl-3 py-2.5 font-medium">6s</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF0F4]">
              {data.phaseComparison.map((p) => (
                <tr key={p.phase} className="hover:bg-[#F8F9FB]">
                  <td className="pl-5 pr-3 py-2.5 font-semibold text-[#0B1220]">{p.phase}</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-600">{fmtNum(p.deliveries)}</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums font-medium text-[#0B1220]">{fmtNum(p.runs)}</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700">{fmtNum(p.wickets)}</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums font-semibold text-[#B88204]">{p.run_rate}</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-600">{p.dot_pct}%</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-600">{p.boundary_ball_pct}%</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-600">{fmtNum(p.fours)}</td>
                  <td className="pr-5 pl-3 py-2.5 text-right font-mono tabular-nums text-slate-600">{fmtNum(p.sixes)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <Panel className="xl:col-span-6">
          <PanelHeader title="Team boundary share vs dot-ball pressure" subtitle="Upper-left quadrant reflects assertive, low-dot batting" />
          <div className="px-5 pt-5 pb-4 h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <ScatterChart margin={{ top: 10, right: 16, left: -14, bottom: 0 }}>
                <CartesianGrid stroke={CHART.grid} />
                <XAxis type="number" dataKey="dot_pct" name="Dot %" domain={['auto', 'auto']} tick={AXIS_TICK} axisLine={{ stroke: CHART.axis }} tickLine={false} />
                <YAxis type="number" dataKey="boundary_run_pct" name="Boundary %" domain={['auto', 'auto']} tick={AXIS_TICK} axisLine={false} tickLine={false} />
                <Tooltip
                  cursor={{ stroke: CHART.slateLight, strokeDasharray: '2 2' }}
                  content={({ payload }) => {
                    const r = payload?.[0]?.payload as { team_id: string; run_rate: number; dot_pct: number; boundary_run_pct: number } | undefined;
                    if (!r) return null;
                    return (
                      <div className="bg-[#0B1220] text-white border border-slate-700 px-3.5 py-2.5 text-[11.5px]">
                        <div className="font-semibold text-[#F2B705]">{r.team_id}</div>
                        <div className="font-mono tabular-nums mt-0.5 text-slate-200">
                          RR {r.run_rate} · Dot {r.dot_pct}% · Bdy {r.boundary_run_pct}%
                        </div>
                      </div>
                    );
                  }}
                />
                <Scatter data={data.boundaryVsDot} fill={CHART.ochre} stroke="#fff" strokeWidth={1} />
              </ScatterChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel className="xl:col-span-6">
          <PanelHeader title="Most lopsided bowler–batter rivalries" subtitle="Minimum 5 bowler-credited dismissals in selected span" />
          <div className="overflow-x-auto max-h-[300px] overflow-y-auto">
            <table className="w-full text-[12px]">
              <thead className="bg-[#F8F9FB] border-b border-[#E2E6ED] text-slate-500 sticky top-0">
                <tr>
                  <th className="text-left pl-5 pr-3 py-2 font-medium">Bowler</th>
                  <th className="text-left px-3 py-2 font-medium">Batter</th>
                  <th className="text-right px-3 py-2 font-medium">Outs</th>
                  <th className="text-right px-3 py-2 font-medium">Runs</th>
                  <th className="text-right pr-5 pl-3 py-2 font-medium">SR</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EEF0F4]">
                {data.topRivalries.map((r, i) => (
                  <tr key={i} className="hover:bg-[#F8F9FB]">
                    <td className="pl-5 pr-3 py-2 font-medium text-[#0B1220]">{r.bowler}</td>
                    <td className="px-3 py-2 text-slate-700">{r.batter}</td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold text-[#B91C1C]">{r.dismissals}</td>
                    <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-600">{r.runs} ({r.balls}b)</td>
                    <td className="pr-5 pl-3 py-2 text-right font-mono tabular-nums text-slate-600">{r.sr}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>
    </div>
  );
}
