import { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Play } from 'lucide-react';
import { apiPost, fmtNum, type GlobalFilters, type MetaVenue } from '../lib/api';
import {
  AXIS_TICK,
  CHART,
  CsvButton,
  EditorialTooltip,
  ErrorBanner,
  PageIntro,
  Panel,
  PanelHeader,
} from './ui';

interface BuilderResult {
  dimensionLabel: string;
  metricLabel: string;
  rows: Array<{ label: string | number; value: number; matches: number; deliveries: number }>;
}

export function BuilderView({ filters, venues }: { filters: GlobalFilters; venues: MetaVenue[] }) {
  const [dimension, setDimension] = useState('season');
  const [metric, setMetric] = useState('sixes');
  const [phase, setPhase] = useState('All');
  const [venue, setVenue] = useState('ALL');
  const [chartType, setChartType] = useState<'bar' | 'line' | 'area'>('bar');
  const [limit, setLimit] = useState(20);
  const [result, setResult] = useState<BuilderResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runQuery = () => {
    setLoading(true);
    setError(null);
    apiPost<BuilderResult>('/api/builder/query', {
      dimension,
      metric,
      phase,
      venue,
      limit,
      seasonFrom: filters.seasonFrom,
      seasonTo: filters.seasonTo,
      team: filters.team,
    })
      .then(setResult)
      .catch((e) => setError((e as Error).message))
      .finally(() => setLoading(false));
  };

  useEffect(runQuery, [filters.seasonFrom, filters.seasonTo, filters.team]);

  return (
    <div className="space-y-6">
      <PageIntro
        kicker={`Interactive SQL workbench · ${filters.seasonFrom}–${filters.seasonTo}`}
        title="Custom analysis builder"
        description="Assemble custom aggregations directly over the 295,732-row ball-by-ball database and export any result set."
      />

      <div className="bg-white border border-[#E2E6ED] p-4">
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3 items-end">
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Dimension</label>
            <select value={dimension} onChange={(e) => setDimension(e.target.value)} className="editorial-select w-full text-[12px] border border-[#CBD2DE] pl-2.5 py-2 bg-white">
              <option value="season">Season</option>
              <option value="team">Batting Team</option>
              <option value="bowling_team">Bowling Team</option>
              <option value="phase">Innings Phase</option>
              <option value="over_num">Over Number (1–20)</option>
              <option value="batter">Batter</option>
              <option value="bowler">Bowler</option>
              <option value="venue">Venue</option>
              <option value="dismissal_type">Dismissal Type</option>
              <option value="toss_decision">Toss Decision</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Metric</label>
            <select value={metric} onChange={(e) => setMetric(e.target.value)} className="editorial-select w-full text-[12px] border border-[#CBD2DE] pl-2.5 py-2 bg-white">
              <option value="runs">Total Runs</option>
              <option value="batter_runs">Batter Runs</option>
              <option value="wickets">Wickets</option>
              <option value="sixes">Sixes</option>
              <option value="fours">Fours</option>
              <option value="run_rate">Run Rate</option>
              <option value="strike_rate">Strike Rate</option>
              <option value="dot_pct">Dot Ball %</option>
              <option value="extras">Extra Runs</option>
              <option value="matches">Match Count</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Phase</label>
            <select value={phase} onChange={(e) => setPhase(e.target.value)} className="editorial-select w-full text-[12px] border border-[#CBD2DE] pl-2.5 py-2 bg-white">
              <option value="All">All overs</option>
              <option value="Powerplay">Powerplay (1–6)</option>
              <option value="Middle">Middle (7–15)</option>
              <option value="Death">Death (16–20)</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Venue</label>
            <select value={venue} onChange={(e) => setVenue(e.target.value)} className="editorial-select w-full text-[12px] border border-[#CBD2DE] pl-2.5 py-2 bg-white">
              <option value="ALL">All venues</option>
              {venues.slice(0, 25).map((v) => (
                <option key={v.venue_id} value={v.canonical_name}>{v.canonical_name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">Visual / Top N</label>
            <div className="flex gap-1.5">
              <select value={chartType} onChange={(e) => setChartType(e.target.value as typeof chartType)} className="editorial-select flex-1 text-[12px] border border-[#CBD2DE] pl-2 py-2 bg-white">
                <option value="bar">Bar</option>
                <option value="line">Line</option>
                <option value="area">Area</option>
              </select>
              <select value={limit} onChange={(e) => setLimit(Number(e.target.value))} className="editorial-select w-16 text-[12px] border border-[#CBD2DE] pl-2 py-2 bg-white font-mono">
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={35}>35</option>
              </select>
            </div>
          </div>
          <button
            type="button"
            onClick={runQuery}
            disabled={loading}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-[12px] font-medium text-white bg-[#0B1220] hover:bg-[#192842] disabled:opacity-50 transition-colors cursor-pointer"
          >
            <Play className="w-3.5 h-3.5 text-[#F2B705]" />
            <span>{loading ? 'Running…' : 'Run query'}</span>
          </button>
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={runQuery} />}

      {result && (
        <>
          <Panel>
            <PanelHeader
              title={`${result.metricLabel} by ${result.dimensionLabel}`}
              subtitle={`Live aggregation · ${filters.seasonFrom}–${filters.seasonTo}`}
              action={
                <CsvButton
                  filename={`ipl-custom-${dimension}-${metric}.csv`}
                  rows={result.rows.map((r) => ({
                    [result.dimensionLabel]: r.label,
                    [result.metricLabel]: r.value,
                    matches: r.matches,
                    deliveries: r.deliveries,
                  }))}
                />
              }
            />
            <div className="px-5 pt-5 pb-4 h-[340px]">
              <ResponsiveContainer width="100%" height="100%">
                {chartType === 'bar' ? (
                  <BarChart data={result.rows} margin={{ top: 8, right: 12, left: -10, bottom: 26 }}>
                    <CartesianGrid stroke={CHART.grid} vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#475569', fontFamily: 'DM Sans, sans-serif' }} angle={result.rows.length > 10 ? -25 : 0} textAnchor={result.rows.length > 10 ? 'end' : 'middle'} interval={0} axisLine={{ stroke: CHART.axis }} tickLine={false} />
                    <YAxis tick={AXIS_TICK} axisLine={false} tickLine={false} />
                    <Tooltip content={<EditorialTooltip formatter={(v) => fmtNum(Number(v))} />} />
                    <Bar dataKey="value" name={result.metricLabel} fill={CHART.ink} />
                  </BarChart>
                ) : chartType === 'line' ? (
                  <LineChart data={result.rows} margin={{ top: 8, right: 12, left: -10, bottom: 24 }}>
                    <CartesianGrid stroke={CHART.grid} vertical={false} />
                    <XAxis dataKey="label" tick={AXIS_TICK} axisLine={{ stroke: CHART.axis }} tickLine={false} />
                    <YAxis tick={AXIS_TICK} axisLine={false} tickLine={false} />
                    <Tooltip content={<EditorialTooltip formatter={(v) => fmtNum(Number(v))} />} />
                    <Line type="monotone" dataKey="value" name={result.metricLabel} stroke={CHART.ochre} strokeWidth={2.4} dot={{ r: 2.5, fill: CHART.ochre }} />
                  </LineChart>
                ) : (
                  <AreaChart data={result.rows} margin={{ top: 8, right: 12, left: -10, bottom: 24 }}>
                    <CartesianGrid stroke={CHART.grid} vertical={false} />
                    <XAxis dataKey="label" tick={AXIS_TICK} axisLine={{ stroke: CHART.axis }} tickLine={false} />
                    <YAxis tick={AXIS_TICK} axisLine={false} tickLine={false} />
                    <Tooltip content={<EditorialTooltip formatter={(v) => fmtNum(Number(v))} />} />
                    <Area type="monotone" dataKey="value" name={result.metricLabel} stroke={CHART.ink} fill={CHART.ink} fillOpacity={0.12} strokeWidth={2} />
                  </AreaChart>
                )}
              </ResponsiveContainer>
            </div>
          </Panel>

          <Panel>
            <div className="overflow-x-auto">
              <table className="w-full text-[12px]">
                <thead className="bg-[#F8F9FB] border-b border-[#E2E6ED] text-slate-500">
                  <tr>
                    <th className="text-left pl-5 pr-3 py-2.5 font-medium">{result.dimensionLabel}</th>
                    <th className="text-right px-3 py-2.5 font-medium">{result.metricLabel}</th>
                    <th className="text-right px-3 py-2.5 font-medium">Matches</th>
                    <th className="text-right pr-5 pl-3 py-2.5 font-medium">Deliveries</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF0F4]">
                  {result.rows.map((r, i) => (
                    <tr key={i} className="hover:bg-[#F8F9FB]">
                      <td className="pl-5 pr-3 py-2 font-medium text-[#0B1220]">{r.label}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold text-[#B88204]">{fmtNum(r.value)}</td>
                      <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-600">{fmtNum(r.matches)}</td>
                      <td className="pr-5 pl-3 py-2 text-right font-mono tabular-nums text-slate-600">{fmtNum(r.deliveries)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </>
      )}
    </div>
  );
}
