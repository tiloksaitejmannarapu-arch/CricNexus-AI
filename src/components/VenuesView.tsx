import { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { apiGet, filterParams, type GlobalFilters } from '../lib/api';
import {
  AXIS_TICK,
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

interface VenueRow {
  venue_id: number;
  canonical_name: string;
  city: string;
  country: string;
  aliases: string[];
  matches: number;
  avg_first_innings: number;
  avg_second_innings: number;
  highest_score: number;
  bat_first_win_pct: number;
  chase_win_pct: number;
  toss_field_pct: number;
}

export function VenuesView({ filters }: { filters: GlobalFilters }) {
  const [venues, setVenues] = useState<VenueRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = () => {
    setLoading(true);
    setError(null);
    apiGet<VenueRow[]>(`/api/venues?${filterParams(filters)}`)
      .then(setVenues)
      .catch((e) => setError((e as Error).message))
      .finally(() => setLoading(false));
  };

  useEffect(load, [filters.seasonFrom, filters.seasonTo]);

  if (loading) return <LoadingGrid rows={6} />;
  if (error) return <ErrorBanner message={error} onRetry={load} />;

  const top10 = venues.slice(0, 10).map((v) => ({
    ...v,
    short: v.canonical_name.split(',')[0].replace('Stadium', '').replace('Cricket', '').replace('International', '').trim().slice(0, 16),
  }));
  const maxMatches = Math.max(...venues.map((v) => v.matches), 1);

  return (
    <div className="space-y-6">
      <PageIntro
        kicker={`Stadium intelligence · ${filters.seasonFrom}–${filters.seasonTo}`}
        title="Venue scoring profiles & chase bias"
        description="Historical ground renames are unified under current names while preserving original venue strings in the archive."
        action={
          <CsvButton
            filename={`ipl-venues-${filters.seasonFrom}-${filters.seasonTo}.csv`}
            rows={venues.map((v) => ({
              venue: v.canonical_name,
              city: v.city,
              country: v.country,
              matches: v.matches,
              avg_1st: v.avg_first_innings,
              avg_2nd: v.avg_second_innings,
              highest_score: v.highest_score,
              bat_first_win_pct: v.bat_first_win_pct,
              chase_win_pct: v.chase_win_pct,
              toss_field_pct: v.toss_field_pct,
            }))}
          />
        }
      />

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <Panel>
          <PanelHeader title="First vs second innings scoring" subtitle="Completed innings averages across the 10 busiest grounds" />
          <div className="px-5 pt-5 pb-4 h-[310px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={top10} margin={{ top: 8, right: 10, left: -14, bottom: 32 }}>
                <CartesianGrid stroke={CHART.grid} vertical={false} />
                <XAxis dataKey="short" angle={-28} textAnchor="end" interval={0} tick={{ fontSize: 10, fill: '#475569', fontFamily: 'DM Sans, sans-serif' }} tickLine={false} axisLine={{ stroke: CHART.axis }} />
                <YAxis domain={[120, 'auto']} tick={AXIS_TICK} tickLine={false} axisLine={false} />
                <Tooltip content={<EditorialTooltip formatter={(v) => `${v} runs`} />} />
                <Legend wrapperStyle={{ fontSize: 11, paddingTop: 14 }} iconType="square" />
                <Bar dataKey="avg_first_innings" name="Avg 1st Inn" fill={CHART.ink} barSize={13} />
                <Bar dataKey="avg_second_innings" name="Avg 2nd Inn" fill={CHART.ochre} barSize={13} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel>
          <PanelHeader title="Defending vs chasing share" subtitle="Outcome split on decided matches at each major ground" />
          <div className="px-5 pt-5 pb-4 h-[310px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={top10} margin={{ top: 8, right: 10, left: -14, bottom: 32 }}>
                <CartesianGrid stroke={CHART.grid} vertical={false} />
                <XAxis dataKey="short" angle={-28} textAnchor="end" interval={0} tick={{ fontSize: 10, fill: '#475569', fontFamily: 'DM Sans, sans-serif' }} tickLine={false} axisLine={{ stroke: CHART.axis }} />
                <YAxis domain={[0, 100]} tick={AXIS_TICK} tickLine={false} axisLine={false} />
                <Tooltip content={<EditorialTooltip formatter={(v) => `${v}%`} />} />
                <Legend wrapperStyle={{ fontSize: 11, paddingTop: 14 }} iconType="square" />
                <Bar dataKey="bat_first_win_pct" name="Bat 1st %" stackId="a" fill={CHART.slateLight} barSize={22} />
                <Bar dataKey="chase_win_pct" name="Chase %" stackId="a" fill={CHART.ochre} barSize={22} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>
      </div>

      <Panel>
        <PanelHeader title={`All venues (${venues.length})`} subtitle="Sorted by total fixtures hosted" />
        <div className="overflow-x-auto">
          <table className="w-full text-[12px]">
            <thead className="bg-[#F8F9FB] border-b border-[#E2E6ED] text-slate-500">
              <tr>
                <th className="text-left pl-5 pr-3 py-2.5 font-medium">Venue</th>
                <th className="text-left px-3 py-2.5 font-medium">Location</th>
                <th className="text-right px-3 py-2.5 font-medium w-[92px]">Mat</th>
                <th className="text-right px-3 py-2.5 font-medium">Avg 1st</th>
                <th className="text-right px-3 py-2.5 font-medium">Avg 2nd</th>
                <th className="text-right px-3 py-2.5 font-medium">High</th>
                <th className="text-right px-3 py-2.5 font-medium">Bat 1st %</th>
                <th className="text-right px-3 py-2.5 font-medium">Chase %</th>
                <th className="text-right pr-5 pl-3 py-2.5 font-medium">Toss Field %</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF0F4]">
              {venues.map((v) => (
                <tr key={v.venue_id} className="hover:bg-[#F8F9FB]">
                  <td className="pl-5 pr-3 py-2.5">
                    <div className="font-medium text-[#0B1220]">{v.canonical_name}</div>
                    {v.aliases.length > 1 && (
                      <div className="text-[11px] text-slate-500">
                        Also logged as: {v.aliases.filter((a) => a !== v.canonical_name).join('; ')}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-slate-600 whitespace-nowrap">{v.city}, {v.country}</td>
                  <td className="px-3 py-2.5 text-right">
                    <div className="font-mono tabular-nums font-medium text-[#0B1220]">{v.matches}</div>
                    <InlineBar value={v.matches} max={maxMatches} color="bg-[#0F1F3D]" />
                  </td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-700">{v.avg_first_innings ?? '—'}</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-600">{v.avg_second_innings ?? '—'}</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums font-medium text-[#0B1220]">{v.highest_score ?? '—'}</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-slate-600">{v.bat_first_win_pct}%</td>
                  <td className="px-3 py-2.5 text-right font-mono tabular-nums text-[#B88204] font-semibold">{v.chase_win_pct}%</td>
                  <td className="pr-5 pl-3 py-2.5 text-right font-mono tabular-nums text-slate-600">{v.toss_field_pct}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
