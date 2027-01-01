import { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { apiPost, type MetaTeam, type MetaVenue } from '../lib/api';
import {
  AXIS_TICK,
  AXIS_TICK_TEXT,
  CHART,
  EditorialTooltip,
  ErrorBanner,
  PageIntro,
  Panel,
  PanelHeader,
} from './ui';

interface PredictResponse {
  teamA: string;
  teamB: string;
  probA: number;
  probB: number;
  inputs: {
    teamAWinRate: number;
    teamBWinRate: number;
    teamARecentForm: number;
    teamBRecentForm: number;
    teamAVenueRate: number;
    teamBVenueRate: number;
    h2hSummary: string;
    venueChaseBias: number;
  };
  model: {
    algorithm: string;
    trainedOnMatches: number;
    trainAccuracy: number;
    holdoutSeason: number;
    holdoutMatches: number;
    holdoutAccuracy: number;
    holdoutBrier: number;
    featureImportance: Array<{ name: string; weight: number; impact: string }>;
  };
}

interface ChaseResponse {
  chaseWinPct: number;
  sampleSize: number;
  requiredRR: number;
  runsNeeded: number;
  ballsLeft: number;
  wicketsInHand: number;
  basis: string;
}

export function MlLabView({ teams, venues }: { teams: MetaTeam[]; venues: MetaVenue[] }) {
  const activeTeams = teams.filter((t) => t.is_active);
  const [teamA, setTeamA] = useState(activeTeams[0]?.team_id || 'MI');
  const [teamB, setTeamB] = useState(activeTeams[1]?.team_id || 'CSK');
  const [venue, setVenue] = useState(venues[0]?.canonical_name || 'Wankhede Stadium, Mumbai');
  const [tossWinner, setTossWinner] = useState(activeTeams[0]?.team_id || 'MI');
  const [tossDecision, setTossDecision] = useState('field');
  const [pred, setPred] = useState<PredictResponse | null>(null);
  const [predError, setPredError] = useState<string | null>(null);

  const [target, setTarget] = useState(192);
  const [currentScore, setCurrentScore] = useState(105);
  const [wicketsLost, setWicketsLost] = useState(3);
  const [oversBowled, setOversBowled] = useState(12.0);
  const [chase, setChase] = useState<ChaseResponse | null>(null);

  useEffect(() => {
    if (teamA && teamB && teamA !== teamB) {
      setPredError(null);
      apiPost<PredictResponse>('/api/ml/predict', { teamA, teamB, venue, tossWinner, tossDecision })
        .then(setPred)
        .catch((e) => setPredError((e as Error).message));
    }
  }, [teamA, teamB, venue, tossWinner, tossDecision]);

  useEffect(() => {
    apiPost<ChaseResponse>('/api/ml/chase', { target, currentScore, wicketsLost, oversBowled })
      .then(setChase)
      .catch(() => undefined);
  }, [target, currentScore, wicketsLost, oversBowled]);

  return (
    <div className="space-y-6">
      <PageIntro
        kicker="Quantitative modeling"
        title="Win probability & chase estimator"
        description="Statistical estimates trained strictly via walk-forward chronological split (2008–2025) and evaluated on 2026 holdout fixtures. Estimates are never presented as official outcomes."
      />

      <Panel>
        <PanelHeader
          title="Pre-match outcome model"
          subtitle="L2-regularized logistic regression over historical team, venue, form, head-to-head, and toss priors"
        />
        <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] divide-y lg:divide-y-0 lg:divide-x divide-[#E2E6ED]">
          <div className="p-5 space-y-3.5 bg-[#F8F9FB]">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Team A</label>
              <select
                value={teamA}
                onChange={(e) => {
                  setTeamA(e.target.value);
                  if (tossWinner !== e.target.value && tossWinner !== teamB) setTossWinner(e.target.value);
                }}
                className="editorial-select w-full text-[12px] border border-[#CBD2DE] pl-3 py-2 bg-white"
              >
                {teams.map((t) => (
                  <option key={t.team_id} value={t.team_id}>{t.canonical_name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Team B</label>
              <select value={teamB} onChange={(e) => setTeamB(e.target.value)} className="editorial-select w-full text-[12px] border border-[#CBD2DE] pl-3 py-2 bg-white">
                {teams.map((t) => (
                  <option key={t.team_id} value={t.team_id}>{t.canonical_name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Venue</label>
              <select value={venue} onChange={(e) => setVenue(e.target.value)} className="editorial-select w-full text-[12px] border border-[#CBD2DE] pl-3 py-2 bg-white">
                {venues.map((v) => (
                  <option key={v.venue_id} value={v.canonical_name}>{v.canonical_name}</option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Toss winner</label>
                <select value={tossWinner} onChange={(e) => setTossWinner(e.target.value)} className="editorial-select w-full text-[12px] border border-[#CBD2DE] pl-2.5 py-2 bg-white">
                  <option value={teamA}>{teamA}</option>
                  <option value={teamB}>{teamB}</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Decision</label>
                <select value={tossDecision} onChange={(e) => setTossDecision(e.target.value)} className="editorial-select w-full text-[12px] border border-[#CBD2DE] pl-2.5 py-2 bg-white">
                  <option value="field">Field first</option>
                  <option value="bat">Bat first</option>
                </select>
              </div>
            </div>
          </div>

          <div className="p-6 space-y-6">
            {predError ? (
              <ErrorBanner message={predError} />
            ) : pred ? (
              <>
                <div>
                  <div className="flex items-end justify-between mb-2.5">
                    <div>
                      <div className="text-[11px] font-medium text-slate-500">{pred.teamA} win estimate</div>
                      <div className="font-display text-4xl font-semibold tabular-nums tracking-[-0.03em] text-[#0B1220]">
                        {pred.probA}%
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="text-[11px] font-medium text-slate-500">{pred.teamB} win estimate</div>
                      <div className="font-display text-4xl font-semibold tabular-nums tracking-[-0.03em] text-[#B88204]">
                        {pred.probB}%
                      </div>
                    </div>
                  </div>
                  <div className="h-3 w-full flex bg-slate-100 overflow-hidden">
                    <div className="bg-[#0F1F3D] transition-all duration-300" style={{ width: `${pred.probA}%` }} />
                    <div className="bg-[#B88204] transition-all duration-300" style={{ width: `${pred.probB}%` }} />
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 py-4 border-y border-[#E2E6ED] text-[12px]">
                  <div>
                    <div className="text-[11px] text-slate-500">Historical Win %</div>
                    <div className="font-mono tabular-nums font-medium mt-1">{pred.inputs.teamAWinRate}% / {pred.inputs.teamBWinRate}%</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Last 10 Form</div>
                    <div className="font-mono tabular-nums font-medium mt-1">{pred.inputs.teamARecentForm}% / {pred.inputs.teamBRecentForm}%</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Venue Win %</div>
                    <div className="font-mono tabular-nums font-medium mt-1">{pred.inputs.teamAVenueRate}% / {pred.inputs.teamBVenueRate}%</div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">Head-to-Head</div>
                    <div className="font-mono tabular-nums font-medium mt-1">{pred.inputs.h2hSummary}</div>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-center">
                  <div className="h-[185px]">
                    <div className="text-[11.5px] font-medium text-slate-700 mb-2">Model coefficient weights</div>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={pred.model.featureImportance} layout="vertical" margin={{ top: 0, right: 12, left: 0, bottom: 0 }}>
                        <CartesianGrid stroke={CHART.grid} horizontal={false} />
                        <XAxis type="number" tick={AXIS_TICK} axisLine={false} tickLine={false} />
                        <YAxis type="category" dataKey="name" width={142} tick={{ ...AXIS_TICK_TEXT, fontSize: 10.5 }} axisLine={false} tickLine={false} />
                        <Tooltip content={<EditorialTooltip />} />
                        <Bar dataKey="weight" name="Weight" fill={CHART.ink} barSize={14} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="divide-y divide-[#EEF0F4] text-[12px]">
                    <div className="flex justify-between py-2">
                      <span className="text-slate-500">Training matches</span>
                      <span className="font-mono tabular-nums font-medium">{pred.model.trainedOnMatches}</span>
                    </div>
                    <div className="flex justify-between py-2">
                      <span className="text-slate-500">In-sample accuracy</span>
                      <span className="font-mono tabular-nums font-medium">{pred.model.trainAccuracy}%</span>
                    </div>
                    <div className="flex justify-between py-2">
                      <span className="text-slate-500">Holdout season ({pred.model.holdoutSeason})</span>
                      <span className="font-mono tabular-nums font-semibold text-[#B88204]">
                        {pred.model.holdoutAccuracy}% ({pred.model.holdoutMatches} m)
                      </span>
                    </div>
                    <div className="flex justify-between py-2">
                      <span className="text-slate-500">Holdout Brier score</span>
                      <span className="font-mono tabular-nums font-medium">{pred.model.holdoutBrier}</span>
                    </div>
                  </div>
                </div>
              </>
            ) : null}
          </div>
        </div>
      </Panel>

      <Panel>
        <PanelHeader
          title="Second-innings chase estimator"
          subtitle="Empirical lookup against comparable historical IPL run-chase game states"
        />
        <div className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0 lg:divide-x divide-[#E2E6ED]">
          <div className="p-6 grid grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Target score</label>
              <input type="number" min={50} max={320} value={target} onChange={(e) => setTarget(Number(e.target.value))} className="w-full text-[13px] font-mono border border-[#CBD2DE] px-3 py-2 bg-white" />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Current score</label>
              <input type="number" min={0} max={target} value={currentScore} onChange={(e) => setCurrentScore(Number(e.target.value))} className="w-full text-[13px] font-mono border border-[#CBD2DE] px-3 py-2 bg-white" />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Wickets lost (0–10)</label>
              <input type="number" min={0} max={10} value={wicketsLost} onChange={(e) => setWicketsLost(Number(e.target.value))} className="w-full text-[13px] font-mono border border-[#CBD2DE] px-3 py-2 bg-white" />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Overs bowled (1–19.5)</label>
              <input type="number" min={1} max={19.5} step={0.1} value={oversBowled} onChange={(e) => setOversBowled(Number(e.target.value))} className="w-full text-[13px] font-mono border border-[#CBD2DE] px-3 py-2 bg-white" />
            </div>
          </div>

          {chase && (
            <div className="p-6 flex flex-col justify-center space-y-3">
              <div className="flex items-end justify-between">
                <span className="text-[12px] text-slate-500">Chasing side win estimate</span>
                <span className="font-display text-4xl font-semibold tabular-nums tracking-[-0.03em] text-[#B88204]">
                  {chase.chaseWinPct}%
                </span>
              </div>
              <div className="h-3 w-full bg-slate-100 overflow-hidden flex">
                <div className="bg-[#B88204] transition-all duration-300" style={{ width: `${chase.chaseWinPct}%` }} />
                <div className="bg-[#0F1F3D] transition-all duration-300" style={{ width: `${100 - chase.chaseWinPct}%` }} />
              </div>
              <div className="text-[12px] font-mono tabular-nums text-[#0B1220]">
                Need {chase.runsNeeded} off {chase.ballsLeft} balls · RRR {chase.requiredRR} · {chase.wicketsInHand} wkts in hand
              </div>
              <div className="text-[11px] text-slate-500">
                Basis: {chase.basis === 'empirical_historical_states' ? `${chase.sampleSize} matched historical IPL 2nd-innings states` : 'Calibrated logistic curve (sparse historical state sample)'}
              </div>
            </div>
          )}
        </div>
      </Panel>
    </div>
  );
}
