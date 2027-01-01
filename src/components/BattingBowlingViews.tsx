import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { apiGet, filterParams, fmtNum, fmtOvers, type GlobalFilters, type MetaVenue } from '../lib/api';
import {
  AXIS_TICK,
  AXIS_TICK_TEXT,
  CHART,
  CsvButton,
  EditorialTooltip,
  ErrorBanner,
  InlineBar,
  LoadingGrid,
  PageIntro,
  Panel,
  PanelHeader,
} from './ui';

interface BattingRow {
  player_id: string;
  player_name: string;
  teams?: string;
  innings: number;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  average: number;
  strike_rate: number;
  boundary_pct: number;
  dot_pct: number;
}

export function BattingView({
  filters,
  venues,
  onSelectPlayer,
}: {
  filters: GlobalFilters;
  venues: MetaVenue[];
  onSelectPlayer: (playerId: string) => void;
}) {
  const [phase, setPhase] = useState('All');
  const [venue, setVenue] = useState('ALL');
  const [minBalls, setMinBalls] = useState(120);
  const [sort, setSort] = useState('runs');
  const [data, setData] = useState<{ leaders: BattingRow[]; dismissals: Array<{ dismissal_type: string; count: number }> } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    setError(null);
    apiGet<{ leaders: BattingRow[]; dismissals: Array<{ dismissal_type: string; count: number }> }>(
      `/api/batting?${filterParams(filters, { phase, venue, minBalls, sort, limit: 60 })}`
    )
      .then(setData)
      .catch((e) => setError((e as Error).message))
      .finally(() => setLoading(false));
  };

  useEffect(load, [filters.seasonFrom, filters.seasonTo, filters.team, phase, venue, minBalls, sort]);

  const maxRuns = Math.max(...(data?.leaders.map((l) => l.runs) || [1]), 1);

  return (
    <div className="space-y-6">
      <PageIntro
        kicker={`Batting intelligence · ${filters.seasonFrom}–${filters.seasonTo}`}
        title="Run production, tempo & dismissal patterns"
        description="Filter across innings phases and venues to separate powerplay aggressors, middle-overs anchors, and death-overs finishers."
        action={
          <CsvButton
            filename={`ipl-batting-${phase.toLowerCase()}.csv`}
            rows={(data?.leaders || []) as unknown as Array<Record<string, unknown>>}
          />
        }
      />

      {/* Sharp Architectural Toolbar */}
      <div className="flex flex-wrap items-center gap-2.5 bg-white border border-[#E2E6ED] p-3">
        <div className="flex items-center border border-[#CBD2DE]">
          {['All', 'Powerplay', 'Middle', 'Death'].map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPhase(p)}
              className={`px-3 py-1.5 text-[11.5px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                phase === p ? 'bg-[#0B1220] text-white' : 'bg-white text-slate-600 hover:text-[#0B1220]'
              }`}
            >
              {p}
            </button>
          ))}
        </div>
        <select
          value={venue}
          onChange={(e) => setVenue(e.target.value)}
          className="editorial-select text-[12px] border border-[#CBD2DE] pl-2.5 py-1.5 bg-white text-[#0B1220] max-w-[230px]"
        >
          <option value="ALL">All venues</option>
          {venues.map((v) => (
            <option key={v.venue_id} value={v.canonical_name}>{v.canonical_name}</option>
          ))}
        </select>
        <select
          value={minBalls}
          onChange={(e) => setMinBalls(Number(e.target.value))}
          className="editorial-select text-[12px] border border-[#CBD2DE] pl-2.5 py-1.5 bg-white text-[#0B1220]"
        >
          <option value={30}>Min 30 balls</option>
          <option value={120}>Min 120 balls</option>
          <option value={300}>Min 300 balls</option>
          <option value={600}>Min 600 balls</option>
        </select>
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          className="editorial-select text-[12px] border border-[#CBD2DE] pl-2.5 py-1.5 bg-white text-[#0B1220]"
        >
          <option value="runs">Rank: Runs</option>
          <option value="strike_rate">Rank: Strike Rate</option>
          <option value="average">Rank: Average</option>
          <option value="sixes">Rank: Sixes</option>
          <option value="boundary_pct">Rank: Boundary %</option>
          <option value="dot_pct">Rank: Lowest Dot %</option>
        </select>
      </div>

      {loading ? (
        <LoadingGrid rows={6} />
      ) : error ? (
        <ErrorBanner message={error} onRetry={load} />
      ) : data ? (
        <>
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            <Panel className="xl:col-span-7">
              <PanelHeader title="Scoring tempo vs consistency" subtitle="Strike rate vs batting average · bubble area scales with runs" />
              <div className="px-5 pt-5 pb-4 h-[290px]">
                <ResponsiveContainer width="100%" height="100%">
                  <ScatterChart margin={{ top: 10, right: 16, left: -14, bottom: 0 }}>
                    <CartesianGrid stroke={CHART.grid} />
                    <XAxis type="number" dataKey="average" name="Average" tick={AXIS_TICK} domain={['auto', 'auto']} axisLine={{ stroke: CHART.axis }} tickLine={false} />
                    <YAxis type="number" dataKey="strike_rate" name="Strike Rate" tick={AXIS_TICK} domain={['auto', 'auto']} axisLine={false} tickLine={false} />
                    <ZAxis type="number" dataKey="runs" range={[45, 340]} name="Runs" />
                    <Tooltip
                      cursor={{ stroke: CHART.slateLight, strokeDasharray: '2 2' }}
                      content={({ payload }) => {
                        const row = payload?.[0]?.payload as BattingRow | undefined;
                        if (!row) return null;
                        return (
                          <div className="bg-[#0B1220] text-white border border-slate-700 px-3.5 py-2.5 text-[11.5px]">
                            <div className="font-semibold text-[#F2B705]">{row.player_name}</div>
                            <div className="mt-1 font-mono tabular-nums text-slate-200">
                              {fmtNum(row.runs)} runs · Avg {row.average} · SR {row.strike_rate}
                            </div>
                          </div>
                        );
                      }}
                    />
                    <Scatter data={data.leaders.slice(0, 40)} fill={CHART.ink} fillOpacity={0.72} stroke="#fff" strokeWidth={1} />
                  </ScatterChart>
                </ResponsiveContainer>
              </div>
            </Panel>

            <Panel className="xl:col-span-5">
              <PanelHeader title="Dismissal modes" subtitle="Derived directly from delivery wicket records" />
              <div className="px-5 pt-5 pb-4 h-[290px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.dismissals.slice(0, 7)} layout="vertical" margin={{ top: 0, right: 16, left: 0, bottom: 0 }}>
                    <XAxis type="number" tick={AXIS_TICK} axisLine={false} tickLine={false} />
                    <YAxis type="category" dataKey="dismissal_type" width={120} tick={{ ...AXIS_TICK_TEXT, fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip content={<EditorialTooltip formatter={(v) => `${fmtNum(Number(v))} wickets`} />} />
                    <Bar dataKey="count" name="Wickets" barSize={16}>
                      {data.dismissals.slice(0, 7).map((_, idx) => (
                        <Cell key={idx} fill={idx === 0 ? CHART.ink : idx === 1 ? CHART.ochre : CHART.slateLight} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>
          </div>

          <Panel>
            <PanelHeader title="Qualifying batters" subtitle={`${data.leaders.length} players · Phase: ${phase} · Select any row for dossier`} />
            <div className="overflow-x-auto">
              <table className="w-full text-[12px]">
                <thead className="bg-[#F8F9FB] border-b border-[#E2E6ED] text-slate-500">
                  <tr>
                    <th className="text-left pl-5 pr-2 py-2.5 font-medium w-9">#</th>
                    <th className="text-left px-3 py-2.5 font-medium">Batter</th>
                    <th className="text-right px-3 py-2.5 font-medium">Inns</th>
                    <th className="text-right px-3 py-2.5 font-medium w-[112px]">Runs</th>
                    <th className="text-right px-3 py-2.5 font-medium">Balls</th>
                    <th className="text-right px-3 py-2.5 font-medium">Avg</th>
                    <th className="text-right px-3 py-2.5 font-medium">SR</th>
                    <th className="text-right px-3 py-2.5 font-medium">4s</th>
                    <th className="text-right px-3 py-2.5 font-medium">6s</th>
                    <th className="text-right px-3 py-2.5 font-medium">Bdy %</th>
                    <th className="text-right pr-5 pl-3 py-2.5 font-medium">Dot %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF0F4]">
                  {data.leaders.map((b, idx) => (
                    <tr
                      key={b.player_id}
                      onClick={() => onSelectPlayer(b.player_id)}
                      className="hover:bg-[#F8F9FB] cursor-pointer transition-colors"
                    >
                      <td className="pl-5 pr-2 py-2 font-mono tabular-nums text-[11px] text-slate-400">{idx + 1}</td>
                      <td className="px-3 py-2 font-medium text-[#0B1220] whitespace-nowrap">{b.player_name}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-600">{b.innings}</td>
                      <td className="px-3 py-2 text-right">
                        <div className="font-mono tabular-nums font-semibold text-[#0B1220]">{fmtNum(b.runs)}</div>
                        <InlineBar value={b.runs} max={maxRuns} color="bg-[#0F1F3D]" />
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-600">{fmtNum(b.balls)}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-700">{b.average ?? '—'}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums font-medium text-[#0B1220]">{b.strike_rate}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-600">{fmtNum(b.fours)}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-[#B88204] font-medium">{fmtNum(b.sixes)}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-600">{b.boundary_pct}%</td>
                      <td className="pr-5 pl-3 py-2 text-right font-mono tabular-nums text-slate-600">{b.dot_pct}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </>
      ) : null}
    </div>
  );
}

interface BowlingRow {
  player_id: string;
  player_name: string;
  teams?: string;
  innings: number;
  legal_balls: number;
  runs_conceded: number;
  wickets: number;
  dots: number;
  economy: number;
  average: number;
  strike_rate: number;
  dot_pct: number;
}

export function BowlingView({
  filters,
  venues,
  onSelectPlayer,
}: {
  filters: GlobalFilters;
  venues: MetaVenue[];
  onSelectPlayer: (playerId: string) => void;
}) {
  const [phase, setPhase] = useState('All');
  const [venue, setVenue] = useState('ALL');
  const [minBalls, setMinBalls] = useState(120);
  const [sort, setSort] = useState('wickets');
  const [data, setData] = useState<{
    leaders: BowlingRow[];
    extras: { wides: number; noballs: number; byes: number; legbyes: number; penalties: number };
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    setError(null);
    apiGet<typeof data>(
      `/api/bowling?${filterParams(filters, { phase, venue, minBalls, sort, limit: 60 })}`
    )
      .then(setData)
      .catch((e) => setError((e as Error).message))
      .finally(() => setLoading(false));
  };

  useEffect(load, [filters.seasonFrom, filters.seasonTo, filters.team, phase, venue, minBalls, sort]);

  const maxWkts = Math.max(...(data?.leaders.map((l) => l.wickets) || [1]), 1);
  const extrasChart = data?.extras
    ? [
        { name: 'Wides', count: data.extras.wides || 0 },
        { name: 'Leg Byes', count: data.extras.legbyes || 0 },
        { name: 'No Balls', count: data.extras.noballs || 0 },
        { name: 'Byes', count: data.extras.byes || 0 },
        { name: 'Penalty', count: data.extras.penalties || 0 },
      ]
    : [];

  return (
    <div className="space-y-6">
      <PageIntro
        kicker={`Bowling intelligence · ${filters.seasonFrom}–${filters.seasonTo}`}
        title="Wicket efficiency, economy & control"
        description="Analyze bowler-credited dismissals, dot-ball pressure, and conceded extras across every phase and stadium."
        action={
          <CsvButton
            filename={`ipl-bowling-${phase.toLowerCase()}.csv`}
            rows={(data?.leaders || []) as unknown as Array<Record<string, unknown>>}
          />
        }
      />

      <div className="flex flex-wrap items-center gap-2.5 bg-white border border-[#E2E6ED] p-3">
        <div className="flex items-center border border-[#CBD2DE]">
          {['All', 'Powerplay', 'Middle', 'Death'].map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPhase(p)}
              className={`px-3 py-1.5 text-[11.5px] font-medium transition-colors whitespace-nowrap cursor-pointer ${
                phase === p ? 'bg-[#0B1220] text-white' : 'bg-white text-slate-600 hover:text-[#0B1220]'
              }`}
            >
              {p}
            </button>
          ))}
        </div>
        <select
          value={venue}
          onChange={(e) => setVenue(e.target.value)}
          className="editorial-select text-[12px] border border-[#CBD2DE] pl-2.5 py-1.5 bg-white text-[#0B1220] max-w-[230px]"
        >
          <option value="ALL">All venues</option>
          {venues.map((v) => (
            <option key={v.venue_id} value={v.canonical_name}>{v.canonical_name}</option>
          ))}
        </select>
        <select
          value={minBalls}
          onChange={(e) => setMinBalls(Number(e.target.value))}
          className="editorial-select text-[12px] border border-[#CBD2DE] pl-2.5 py-1.5 bg-white text-[#0B1220]"
        >
          <option value={60}>Min 10 overs</option>
          <option value={120}>Min 20 overs</option>
          <option value={300}>Min 50 overs</option>
          <option value={600}>Min 100 overs</option>
        </select>
        <select
          value={sort}
          onChange={(e) => setSort(e.target.value)}
          className="editorial-select text-[12px] border border-[#CBD2DE] pl-2.5 py-1.5 bg-white text-[#0B1220]"
        >
          <option value="wickets">Rank: Wickets</option>
          <option value="economy">Rank: Economy</option>
          <option value="average">Rank: Average</option>
          <option value="strike_rate">Rank: Strike Rate</option>
          <option value="dot_pct">Rank: Dot %</option>
        </select>
      </div>

      {loading ? (
        <LoadingGrid rows={6} />
      ) : error ? (
        <ErrorBanner message={error} onRetry={load} />
      ) : data ? (
        <>
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            <Panel className="xl:col-span-7">
              <PanelHeader title="Economy rate vs wickets" subtitle="Lower-right quadrant reflects economical, high-volume wicket takers" />
              <div className="px-5 pt-5 pb-4 h-[290px]">
                <ResponsiveContainer width="100%" height="100%">
                  <ScatterChart margin={{ top: 10, right: 16, left: -14, bottom: 0 }}>
                    <CartesianGrid stroke={CHART.grid} />
                    <XAxis type="number" dataKey="wickets" name="Wickets" tick={AXIS_TICK} axisLine={{ stroke: CHART.axis }} tickLine={false} />
                    <YAxis type="number" dataKey="economy" name="Economy" domain={['auto', 'auto']} tick={AXIS_TICK} axisLine={false} tickLine={false} />
                    <ZAxis type="number" dataKey="legal_balls" range={[45, 340]} />
                    <Tooltip
                      cursor={{ stroke: CHART.slateLight, strokeDasharray: '2 2' }}
                      content={({ payload }) => {
                        const row = payload?.[0]?.payload as BowlingRow | undefined;
                        if (!row) return null;
                        return (
                          <div className="bg-[#0B1220] text-white border border-slate-700 px-3.5 py-2.5 text-[11.5px]">
                            <div className="font-semibold text-[#F2B705]">{row.player_name}</div>
                            <div className="mt-1 font-mono tabular-nums text-slate-200">
                              {row.wickets} wkts · Econ {row.economy} · Dot {row.dot_pct}%
                            </div>
                          </div>
                        );
                      }}
                    />
                    <Scatter data={data.leaders.slice(0, 40)} fill={CHART.ochre} fillOpacity={0.82} stroke="#fff" strokeWidth={1} />
                  </ScatterChart>
                </ResponsiveContainer>
              </div>
            </Panel>

            <Panel className="xl:col-span-5">
              <PanelHeader title="Extras distribution" subtitle="Wides, leg byes, no balls, byes, and penalties" />
              <div className="px-5 pt-5 pb-4 h-[290px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={extrasChart} margin={{ top: 8, right: 12, left: -10, bottom: 0 }}>
                    <CartesianGrid stroke={CHART.grid} vertical={false} />
                    <XAxis dataKey="name" tick={AXIS_TICK_TEXT} tickLine={false} axisLine={{ stroke: CHART.axis }} />
                    <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} />
                    <Tooltip content={<EditorialTooltip formatter={(v) => `${fmtNum(Number(v))} balls`} />} />
                    <Bar dataKey="count" name="Deliveries" fill={CHART.ink} barSize={28} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Panel>
          </div>

          <Panel>
            <PanelHeader title="Qualifying bowlers" subtitle={`${data.leaders.length} players · Phase: ${phase} · Select any row for dossier`} />
            <div className="overflow-x-auto">
              <table className="w-full text-[12px]">
                <thead className="bg-[#F8F9FB] border-b border-[#E2E6ED] text-slate-500">
                  <tr>
                    <th className="text-left pl-5 pr-2 py-2.5 font-medium w-9">#</th>
                    <th className="text-left px-3 py-2.5 font-medium">Bowler</th>
                    <th className="text-right px-3 py-2.5 font-medium">Inns</th>
                    <th className="text-right px-3 py-2.5 font-medium">Overs</th>
                    <th className="text-right px-3 py-2.5 font-medium">Runs</th>
                    <th className="text-right px-3 py-2.5 font-medium w-[100px]">Wkts</th>
                    <th className="text-right px-3 py-2.5 font-medium">Econ</th>
                    <th className="text-right px-3 py-2.5 font-medium">Avg</th>
                    <th className="text-right px-3 py-2.5 font-medium">SR</th>
                    <th className="text-right pr-5 pl-3 py-2.5 font-medium">Dot %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF0F4]">
                  {data.leaders.map((b, idx) => (
                    <tr
                      key={b.player_id}
                      onClick={() => onSelectPlayer(b.player_id)}
                      className="hover:bg-[#F8F9FB] cursor-pointer transition-colors"
                    >
                      <td className="pl-5 pr-2 py-2 font-mono tabular-nums text-[11px] text-slate-400">{idx + 1}</td>
                      <td className="px-3 py-2 font-medium text-[#0B1220] whitespace-nowrap">{b.player_name}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-600">{b.innings}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-600">{fmtOvers(b.legal_balls)}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-600">{fmtNum(b.runs_conceded)}</td>
                      <td className="px-3 py-2 text-right">
                        <div className="font-mono tabular-nums font-semibold text-[#0B1220]">{b.wickets}</div>
                        <InlineBar value={b.wickets} max={maxWkts} color="bg-[#B88204]" />
                      </td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums font-medium text-[#B88204]">{b.economy}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-700">{b.average ?? '—'}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-600">{b.strike_rate ?? '—'}</td>
                      <td className="pr-5 pl-3 py-2 text-right font-mono tabular-nums text-slate-600">{b.dot_pct}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </>
      ) : null}
    </div>
  );
}
