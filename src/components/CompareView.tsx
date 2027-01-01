import { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { apiGet, fmtNum, fmtOvers } from '../lib/api';
import {
  AXIS_TICK,
  AXIS_TICK_TEXT,
  CHART,
  EditorialTooltip,
  ErrorBanner,
  LoadingGrid,
  PageIntro,
  Panel,
  PanelHeader,
} from './ui';

interface DirectoryItem {
  player_id: string;
  name: string;
  runs: number;
  wickets: number;
}

interface CompareResponse {
  playerA: {
    name: string;
    pom_awards: number;
    batting: Record<string, number | null>;
    bowling: Record<string, number | null>;
  };
  playerB: {
    name: string;
    pom_awards: number;
    batting: Record<string, number | null>;
    bowling: Record<string, number | null>;
  };
  aBatVsB: { balls: number; runs: number; fours: number; sixes: number; dots: number; dismissals: number; sr: number };
  bBatVsA: { balls: number; runs: number; fours: number; sixes: number; dots: number; dismissals: number; sr: number };
}

export function CompareView() {
  const [directory, setDirectory] = useState<DirectoryItem[]>([]);
  const [playerA, setPlayerA] = useState('');
  const [playerB, setPlayerB] = useState('');
  const [data, setData] = useState<CompareResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiGet<DirectoryItem[]>('/api/players?limit=120').then((rows) => {
      setDirectory(rows);
      if (rows.length >= 2) {
        const kohli = rows.find((r) => r.name.includes('Kohli'));
        const bumrah = rows.find((r) => r.name.includes('Bumrah'));
        setPlayerA(kohli?.player_id || rows[0].player_id);
        setPlayerB(bumrah?.player_id || rows[1].player_id);
      }
    });
  }, []);

  useEffect(() => {
    if (!playerA || !playerB || playerA === playerB) return;
    setLoading(true);
    setError(null);
    apiGet<CompareResponse>(`/api/compare?playerA=${encodeURIComponent(playerA)}&playerB=${encodeURIComponent(playerB)}`)
      .then(setData)
      .catch((e) => setError((e as Error).message))
      .finally(() => setLoading(false));
  }, [playerA, playerB]);

  const phaseChart = data
    ? [
        {
          phase: 'Powerplay SR',
          A: data.playerA.batting.pp_balls ? Number(((data.playerA.batting.pp_runs || 0) * 100 / data.playerA.batting.pp_balls).toFixed(1)) : 0,
          B: data.playerB.batting.pp_balls ? Number(((data.playerB.batting.pp_runs || 0) * 100 / data.playerB.batting.pp_balls).toFixed(1)) : 0,
        },
        {
          phase: 'Middle SR',
          A: data.playerA.batting.mid_balls ? Number(((data.playerA.batting.mid_runs || 0) * 100 / data.playerA.batting.mid_balls).toFixed(1)) : 0,
          B: data.playerB.batting.mid_balls ? Number(((data.playerB.batting.mid_runs || 0) * 100 / data.playerB.batting.mid_balls).toFixed(1)) : 0,
        },
        {
          phase: 'Death SR',
          A: data.playerA.batting.death_balls ? Number(((data.playerA.batting.death_runs || 0) * 100 / data.playerA.batting.death_balls).toFixed(1)) : 0,
          B: data.playerB.batting.death_balls ? Number(((data.playerB.batting.death_runs || 0) * 100 / data.playerB.batting.death_balls).toFixed(1)) : 0,
        },
      ]
    : [];

  return (
    <div className="space-y-6">
      <PageIntro
        kicker="Direct matchup studio"
        title="Head-to-head player comparison"
        description="Compare career totals, phase scoring rates, and exact ball-by-ball encounters between any two IPL players."
      />

      <div className="bg-white border border-[#E2E6ED] p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="block text-[11px] font-medium text-slate-500 mb-1">Player A (Midnight)</label>
          <select
            value={playerA}
            onChange={(e) => setPlayerA(e.target.value)}
            className="editorial-select w-full text-[12.5px] border border-[#CBD2DE] pl-3 py-2 bg-white text-[#0B1220]"
          >
            {directory.map((p) => (
              <option key={p.player_id} value={p.player_id}>
                {p.name} — {fmtNum(p.runs)} runs · {p.wickets} wkts
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-500 mb-1">Player B (Ochre)</label>
          <select
            value={playerB}
            onChange={(e) => setPlayerB(e.target.value)}
            className="editorial-select w-full text-[12.5px] border border-[#CBD2DE] pl-3 py-2 bg-white text-[#0B1220]"
          >
            {directory.map((p) => (
              <option key={p.player_id} value={p.player_id}>
                {p.name} — {fmtNum(p.runs)} runs · {p.wickets} wkts
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <LoadingGrid rows={4} />
      ) : error ? (
        <ErrorBanner message={error} />
      ) : data ? (
        <>
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            <Panel className="xl:col-span-7">
              <PanelHeader title="Career statistical ledger" subtitle="Side-by-side verified totals across all completed seasons" />
              <table className="w-full text-[12px]">
                <thead className="bg-[#F8F9FB] border-b border-[#E2E6ED] text-slate-500">
                  <tr>
                    <th className="text-left pl-5 pr-3 py-2.5 font-medium">Measure</th>
                    <th className="text-right px-4 py-2.5 font-medium text-[#0B1220]">{data.playerA.name}</th>
                    <th className="text-right pr-5 pl-4 py-2.5 font-medium text-[#B88204]">{data.playerB.name}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF0F4]">
                  {[
                    ['Batting runs', fmtNum(data.playerA.batting.runs || 0), fmtNum(data.playerB.batting.runs || 0)],
                    ['Batting average', String(data.playerA.batting.average ?? '—'), String(data.playerB.batting.average ?? '—')],
                    ['Batting strike rate', String(data.playerA.batting.strike_rate ?? '—'), String(data.playerB.batting.strike_rate ?? '—')],
                    ['Sixes / Fours', `${fmtNum(data.playerA.batting.sixes || 0)} / ${fmtNum(data.playerA.batting.fours || 0)}`, `${fmtNum(data.playerB.batting.sixes || 0)} / ${fmtNum(data.playerB.batting.fours || 0)}`],
                    ['Bowling wickets', String(data.playerA.bowling.wickets || 0), String(data.playerB.bowling.wickets || 0)],
                    ['Overs bowled', fmtOvers(data.playerA.bowling.legal_balls || 0), fmtOvers(data.playerB.bowling.legal_balls || 0)],
                    ['Bowling economy', String(data.playerA.bowling.economy ?? '—'), String(data.playerB.bowling.economy ?? '—')],
                    ['Player of the Match', String(data.playerA.pom_awards), String(data.playerB.pom_awards)],
                  ].map(([label, a, b]) => (
                    <tr key={label} className="hover:bg-[#F8F9FB]">
                      <td className="pl-5 pr-3 py-2.5 text-slate-600">{label}</td>
                      <td className="px-4 py-2.5 text-right font-mono tabular-nums font-semibold text-[#0B1220]">{a}</td>
                      <td className="pr-5 pl-4 py-2.5 text-right font-mono tabular-nums font-semibold text-[#B88204]">{b}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Panel>

            <Panel className="xl:col-span-5">
              <PanelHeader title="Direct ball-by-ball encounter" subtitle="Exact deliveries faced against each other" />
              <div className="divide-y divide-[#E2E6ED]">
                <div className="p-5">
                  <div className="text-[12px] font-semibold text-[#0B1220]">
                    {data.playerA.name} <span className="font-normal text-slate-500">batting vs</span> {data.playerB.name}
                  </div>
                  {data.aBatVsB.balls > 0 ? (
                    <div className="grid grid-cols-4 gap-3 mt-3.5">
                      <div><div className="text-[10.5px] text-slate-500">Runs</div><div className="font-display text-2xl font-semibold tabular-nums mt-0.5">{data.aBatVsB.runs || 0}</div></div>
                      <div><div className="text-[10.5px] text-slate-500">Balls</div><div className="font-display text-2xl font-semibold tabular-nums mt-0.5">{data.aBatVsB.balls}</div></div>
                      <div><div className="text-[10.5px] text-slate-500">SR</div><div className="font-display text-2xl font-semibold tabular-nums mt-0.5">{data.aBatVsB.sr ?? 0}</div></div>
                      <div><div className="text-[10.5px] text-slate-500">Outs</div><div className="font-display text-2xl font-semibold tabular-nums text-[#B91C1C] mt-0.5">{data.aBatVsB.dismissals || 0}</div></div>
                    </div>
                  ) : (
                    <div className="text-[12px] text-slate-500 mt-1.5">No deliveries recorded for this matchup.</div>
                  )}
                </div>

                <div className="p-5">
                  <div className="text-[12px] font-semibold text-[#0B1220]">
                    {data.playerB.name} <span className="font-normal text-slate-500">batting vs</span> {data.playerA.name}
                  </div>
                  {data.bBatVsA.balls > 0 ? (
                    <div className="grid grid-cols-4 gap-3 mt-3.5">
                      <div><div className="text-[10.5px] text-slate-500">Runs</div><div className="font-display text-2xl font-semibold tabular-nums mt-0.5">{data.bBatVsA.runs || 0}</div></div>
                      <div><div className="text-[10.5px] text-slate-500">Balls</div><div className="font-display text-2xl font-semibold tabular-nums mt-0.5">{data.bBatVsA.balls}</div></div>
                      <div><div className="text-[10.5px] text-slate-500">SR</div><div className="font-display text-2xl font-semibold tabular-nums mt-0.5">{data.bBatVsA.sr ?? 0}</div></div>
                      <div><div className="text-[10.5px] text-slate-500">Outs</div><div className="font-display text-2xl font-semibold tabular-nums text-[#B91C1C] mt-0.5">{data.bBatVsA.dismissals || 0}</div></div>
                    </div>
                  ) : (
                    <div className="text-[12px] text-slate-500 mt-1.5">No deliveries recorded for this matchup.</div>
                  )}
                </div>
              </div>
            </Panel>
          </div>

          <Panel>
            <PanelHeader title="Phase strike rate profile" subtitle="Scoring pace comparison across Powerplay, Middle, and Death overs" />
            <div className="px-5 pt-5 pb-4 h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={phaseChart} margin={{ top: 8, right: 12, left: -14, bottom: 0 }}>
                  <CartesianGrid stroke={CHART.grid} vertical={false} />
                  <XAxis dataKey="phase" tick={AXIS_TICK_TEXT} tickLine={false} axisLine={{ stroke: CHART.axis }} />
                  <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} />
                  <Tooltip content={<EditorialTooltip formatter={(v) => `SR ${v}`} />} />
                  <Legend wrapperStyle={{ fontSize: 11 }} iconType="square" />
                  <Bar dataKey="A" name={data.playerA.name} fill={CHART.ink} barSize={28} />
                  <Bar dataKey="B" name={data.playerB.name} fill={CHART.ochre} barSize={28} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Panel>
        </>
      ) : null}
    </div>
  );
}
