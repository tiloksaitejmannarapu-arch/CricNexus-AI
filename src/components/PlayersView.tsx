import { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Search } from 'lucide-react';
import { apiGet, fmtNum, fmtOvers } from '../lib/api';
import {
  AXIS_TICK,
  AXIS_TICK_TEXT,
  CHART,
  EditorialTooltip,
  EmptyState,
  ErrorBanner,
  LoadingGrid,
  MetricLedger,
  PageIntro,
  Panel,
  PanelHeader,
} from './ui';

interface DirectoryItem {
  player_id: string;
  name: string;
  runs: number;
  bat_inns: number;
  sr: number;
  wickets: number;
  bowl_inns: number;
  econ: number;
  last_team: string;
  first_season: number;
  last_season: number;
}

interface PlayerProfile {
  player_id: string;
  name: string;
  aliases: string[];
  pom_awards: number;
  batting: {
    innings: number | null;
    runs: number | null;
    balls: number | null;
    fours: number | null;
    sixes: number | null;
    highest_score: number | null;
    fifties: number | null;
    hundreds: number | null;
    average: number | null;
    strike_rate: number | null;
    pp_runs: number | null;
    pp_balls: number | null;
    mid_runs: number | null;
    mid_balls: number | null;
    death_runs: number | null;
    death_balls: number | null;
    teams: string | null;
  };
  bowling: {
    innings: number | null;
    legal_balls: number | null;
    runs_conceded: number | null;
    wickets: number | null;
    economy: number | null;
    average: number | null;
    strike_rate: number | null;
    four_fers: number | null;
    five_fers: number | null;
  };
  battingBySeason: Array<{ season: number; runs: number; strike_rate: number; team_id: string; innings: number }>;
  bowlingBySeason: Array<{ season: number; wickets: number; economy: number; team_id: string; legal_balls: number }>;
  vsOpponents: Array<{ opponent: string; matches: number; runs: number; balls: number; strike_rate: number }>;
  topBowlerVictims: Array<{ victim: string; dismissals: number; runs_conceded: number; balls: number }>;
  nemesisBowlers: Array<{ bowler: string; dismissals: number; runs: number; balls: number }>;
}

export function PlayersView({
  selectedPlayerId,
  onSelectPlayer,
}: {
  selectedPlayerId: string | null;
  onSelectPlayer: (id: string) => void;
}) {
  const [search, setSearch] = useState('');
  const [directory, setDirectory] = useState<DirectoryItem[]>([]);
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      apiGet<DirectoryItem[]>(`/api/players?search=${encodeURIComponent(search)}&limit=40`)
        .then((rows) => {
          setDirectory(rows);
          if (!selectedPlayerId && rows.length > 0 && !search) {
            onSelectPlayer(rows[0].player_id);
          }
        })
        .catch(() => undefined);
    }, 180);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    if (!selectedPlayerId) return;
    setLoadingProfile(true);
    setError(null);
    apiGet<PlayerProfile>(`/api/players/${encodeURIComponent(selectedPlayerId)}`)
      .then(setProfile)
      .catch((e) => setError((e as Error).message))
      .finally(() => setLoadingProfile(false));
  }, [selectedPlayerId]);

  const phaseBat = profile?.batting?.balls
    ? [
        { phase: 'Powerplay', sr: profile.batting.pp_balls ? Number(((profile.batting.pp_runs || 0) * 100 / profile.batting.pp_balls).toFixed(1)) : 0 },
        { phase: 'Middle', sr: profile.batting.mid_balls ? Number(((profile.batting.mid_runs || 0) * 100 / profile.batting.mid_balls).toFixed(1)) : 0 },
        { phase: 'Death', sr: profile.batting.death_balls ? Number(((profile.batting.death_runs || 0) * 100 / profile.batting.death_balls).toFixed(1)) : 0 },
      ]
    : [];

  return (
    <div className="space-y-6">
      <PageIntro
        kicker="Canonical player registry"
        title="Individual career dossiers"
        description="Every player is keyed to their unique Cricsheet Register identifier, unifying spelling variants across all seasons."
      />

      <div className="grid grid-cols-1 lg:grid-cols-[290px_1fr] gap-6 items-start">
        <Panel className="overflow-hidden">
          <div className="p-3 border-b border-[#E2E6ED]">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Find player…"
                className="w-full pl-8 pr-3 py-1.5 text-[12px] border border-[#CBD2DE] bg-white text-[#0B1220]"
              />
            </div>
          </div>
          <div className="max-h-[660px] overflow-y-auto divide-y divide-[#EEF0F4]">
            {directory.map((p) => {
              const active = selectedPlayerId === p.player_id;
              return (
                <button
                  key={p.player_id}
                  type="button"
                  onClick={() => onSelectPlayer(p.player_id)}
                  className={`w-full text-left px-4 py-2.5 transition-colors cursor-pointer ${
                    active ? 'bg-[#0B1220] text-white' : 'hover:bg-[#F8F9FB] text-[#0B1220]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12.5px] font-medium truncate">{p.name}</span>
                    <span className={`text-[10.5px] font-mono tabular-nums shrink-0 ${active ? 'text-[#F2B705]' : 'text-slate-400'}`}>
                      {p.last_team}
                    </span>
                  </div>
                  <div className={`text-[11px] font-mono tabular-nums mt-0.5 ${active ? 'text-slate-300' : 'text-slate-500'}`}>
                    {fmtNum(p.runs)} r · {p.wickets} w · {p.first_season}–{p.last_season}
                  </div>
                </button>
              );
            })}
          </div>
        </Panel>

        <div className="space-y-6 min-w-0">
          {loadingProfile ? (
            <LoadingGrid rows={5} />
          ) : error ? (
            <ErrorBanner message={error} />
          ) : !profile ? (
            <Panel><EmptyState title="Select a player" description="Choose any player from the directory to open their career dossier." /></Panel>
          ) : (
            <>
              <div className="bg-[#0B1220] text-white px-6 py-5 border border-[#1E2A40] flex flex-wrap items-end justify-between gap-4">
                <div>
                  <div className="text-[11px] font-mono text-[#F2B705]">
                    Register ID {profile.player_id} · Clubs: {profile.batting.teams || '—'}
                  </div>
                  <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-[-0.025em] mt-1">
                    {profile.name}
                  </h2>
                  {profile.aliases.length > 1 && (
                    <div className="text-[11.5px] text-slate-400 mt-1">
                      Observed variants: {profile.aliases.join(', ')}
                    </div>
                  )}
                </div>
                <div className="text-right">
                  <div className="text-[11px] text-slate-400">Player of the Match</div>
                  <div className="font-display text-3xl font-semibold tabular-nums text-[#F2B705] leading-none mt-1">
                    {profile.pom_awards}
                  </div>
                </div>
              </div>

              <MetricLedger
                items={[
                  { label: 'Career runs', value: fmtNum(profile.batting.runs || 0), sublabel: `${profile.batting.innings || 0} inns · HS ${profile.batting.highest_score || 0}` },
                  { label: 'Average / Strike rate', value: `${profile.batting.average ?? '—'} / ${profile.batting.strike_rate ?? '—'}`, sublabel: `${profile.batting.fifties || 0}×50 · ${profile.batting.hundreds || 0}×100` },
                  { label: 'Career wickets', value: String(profile.bowling.wickets || 0), sublabel: `${fmtOvers(profile.bowling.legal_balls || 0)} overs`, accent: true },
                  { label: 'Economy / Average', value: `${profile.bowling.economy ?? '—'} / ${profile.bowling.average ?? '—'}`, sublabel: `${profile.bowling.four_fers || 0}×4W · ${profile.bowling.five_fers || 0}×5W` },
                ]}
              />

              {profile.battingBySeason.length > 0 && (
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                  <Panel className="xl:col-span-7">
                    <PanelHeader title="Season batting output" subtitle="Regular innings runs per season" />
                    <div className="px-5 pt-5 pb-4 h-[260px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={profile.battingBySeason} margin={{ top: 8, right: 8, left: -14, bottom: 0 }}>
                          <CartesianGrid stroke={CHART.grid} vertical={false} />
                          <XAxis dataKey="season" tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: CHART.axis }} />
                          <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} />
                          <Tooltip content={<EditorialTooltip formatter={(v) => `${fmtNum(Number(v))} runs`} />} />
                          <Bar dataKey="runs" name="Runs" fill={CHART.ink} barSize={18} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </Panel>

                  <Panel className="xl:col-span-5">
                    <PanelHeader title="Phase strike rate" subtitle="Tempo split by innings phase" />
                    <div className="px-5 pt-5 pb-4 h-[260px]">
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={phaseBat} margin={{ top: 8, right: 8, left: -14, bottom: 0 }}>
                          <CartesianGrid stroke={CHART.grid} vertical={false} />
                          <XAxis dataKey="phase" tick={AXIS_TICK_TEXT} tickLine={false} axisLine={{ stroke: CHART.axis }} />
                          <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} />
                          <Tooltip content={<EditorialTooltip formatter={(v) => `SR ${v}`} />} />
                          <Bar dataKey="sr" name="Strike Rate" fill={CHART.ochre} barSize={32} />
                        </BarChart>
                      </ResponsiveContainer>
                    </div>
                  </Panel>
                </div>
              )}

              {profile.bowlingBySeason.length > 0 && (
                <Panel>
                  <PanelHeader title="Season bowling wickets" subtitle="Regular innings bowler-credited dismissals" />
                  <div className="px-5 pt-5 pb-4 h-[230px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={profile.bowlingBySeason} margin={{ top: 8, right: 8, left: -14, bottom: 0 }}>
                        <CartesianGrid stroke={CHART.grid} vertical={false} />
                        <XAxis dataKey="season" tick={AXIS_TICK} tickLine={false} axisLine={{ stroke: CHART.axis }} />
                        <YAxis tick={AXIS_TICK} tickLine={false} axisLine={false} />
                        <Tooltip content={<EditorialTooltip formatter={(v) => `${v} wickets`} />} />
                        <Bar dataKey="wickets" name="Wickets" fill={CHART.ochre} barSize={18} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </Panel>
              )}

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
                {profile.vsOpponents.length > 0 && (
                  <Panel>
                    <PanelHeader title="Batting vs franchises" subtitle="Runs and strike rate by opponent" />
                    <table className="w-full text-[12px]">
                      <thead className="bg-[#F8F9FB] border-b border-[#E2E6ED] text-slate-500">
                        <tr>
                          <th className="text-left pl-5 pr-3 py-2 font-medium">Opponent</th>
                          <th className="text-right px-3 py-2 font-medium">Mat</th>
                          <th className="text-right px-3 py-2 font-medium">Runs</th>
                          <th className="text-right pr-5 pl-3 py-2 font-medium">SR</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EEF0F4]">
                        {profile.vsOpponents.map((o) => (
                          <tr key={o.opponent}>
                            <td className="pl-5 pr-3 py-2 font-medium text-[#0B1220]">{o.opponent}</td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-600">{o.matches}</td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold text-[#0B1220]">{fmtNum(o.runs)}</td>
                            <td className="pr-5 pl-3 py-2 text-right font-mono tabular-nums text-slate-600">{o.strike_rate}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </Panel>
                )}

                {profile.nemesisBowlers.length > 0 && (
                  <Panel>
                    <PanelHeader title="Frequent dismissals vs bowlers" subtitle="Bowlers with 3+ dismissals in this matchup" />
                    <table className="w-full text-[12px]">
                      <thead className="bg-[#F8F9FB] border-b border-[#E2E6ED] text-slate-500">
                        <tr>
                          <th className="text-left pl-5 pr-3 py-2 font-medium">Bowler</th>
                          <th className="text-right px-3 py-2 font-medium">Outs</th>
                          <th className="text-right px-3 py-2 font-medium">Runs</th>
                          <th className="pr-5 pl-3 text-right py-2 font-medium">Balls</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EEF0F4]">
                        {profile.nemesisBowlers.map((n) => (
                          <tr key={n.bowler}>
                            <td className="pl-5 pr-3 py-2 font-medium text-[#0B1220]">{n.bowler}</td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold text-[#B91C1C]">{n.dismissals}</td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-600">{n.runs}</td>
                            <td className="pr-5 pl-3 text-right font-mono tabular-nums text-slate-600">{n.balls}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </Panel>
                )}

                {profile.topBowlerVictims.length > 0 && (
                  <Panel>
                    <PanelHeader title="Top bowling victims" subtitle="Batters dismissed most frequently" />
                    <table className="w-full text-[12px]">
                      <thead className="bg-[#F8F9FB] border-b border-[#E2E6ED] text-slate-500">
                        <tr>
                          <th className="text-left pl-5 pr-3 py-2 font-medium">Batter</th>
                          <th className="text-right px-3 py-2 font-medium">Wkts</th>
                          <th className="text-right pr-5 pl-3 py-2 font-medium">Runs</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#EEF0F4]">
                        {profile.topBowlerVictims.map((v) => (
                          <tr key={v.victim}>
                            <td className="pl-5 pr-3 py-2 font-medium text-[#0B1220]">{v.victim}</td>
                            <td className="px-3 py-2 text-right font-mono tabular-nums font-semibold text-[#B88204]">{v.dismissals}</td>
                            <td className="pr-5 pl-3 text-right font-mono tabular-nums text-slate-600">{v.runs_conceded}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </Panel>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
