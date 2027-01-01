import type { DatabaseSync } from 'node:sqlite';

interface MatchSample {
  match_id: number;
  season: number;
  team1_id: string;
  team2_id: string;
  venue_canonical: string;
  toss_winner_id: string;
  toss_decision: string;
  winner_id: string;
}

interface ModelState {
  weights: number[]; // [bias, winRateDiff, formDiff, h2hDiff, venueDiff, tossBatFieldAdvantage]
  trainedOn: number;
  trainAccuracy: number;
  holdoutSeason: number;
  holdoutMatches: number;
  holdoutAccuracy: number;
  holdoutBrier: number;
  featureImportance: Array<{ name: string; weight: number; impact: string }>;
}

const sigmoid = (z: number) => 1 / (1 + Math.exp(-Math.max(-20, Math.min(20, z))));

let cachedModel: ModelState | null = null;

export function clearMlCache() {
  cachedModel = null;
}

function buildChronologicalFeatures(matches: MatchSample[]) {
  const teamTotal = new Map<string, { w: number; n: number }>();
  const teamRecent = new Map<string, number[]>(); // last 10 results
  const pairH2H = new Map<string, { a: number; b: number }>();
  const teamVenue = new Map<string, { w: number; n: number }>();
  const venueChase = new Map<string, { chaseWins: number; n: number }>();

  const rows: Array<{
    season: number;
    label: number; // 1 if team1 wins, 0 if team2 wins
    features: number[]; // [winRateDiff, formDiff, h2hDiff, venueDiff, tossAdv]
  }> = [];

  for (const m of matches) {
    const t1 = m.team1_id;
    const t2 = m.team2_id;
    const getWR = (map: Map<string, { w: number; n: number }>, k: string) => {
      const v = map.get(k);
      // Laplace smoothing toward 0.5
      return v ? (v.w + 2) / (v.n + 4) : 0.5;
    };
    const getForm = (tid: string) => {
      const arr = teamRecent.get(tid);
      if (!arr || arr.length === 0) return 0.5;
      return (arr.reduce((a, b) => a + b, 0) + 1) / (arr.length + 2);
    };
    const pKey = t1 < t2 ? `${t1}|${t2}` : `${t2}|${t1}`;
    const h2h = pairH2H.get(pKey);
    let h2hDiff = 0;
    if (h2h && h2h.a + h2h.b > 0) {
      const t1Wins = t1 < t2 ? h2h.a : h2h.b;
      h2hDiff = (t1Wins + 1) / (h2h.a + h2h.b + 2) - 0.5;
    }

    const winRateDiff = getWR(teamTotal, t1) - getWR(teamTotal, t2);
    const formDiff = getForm(t1) - getForm(t2);
    const venueDiff = getWR(teamVenue, `${t1}|${m.venue_canonical}`) - getWR(teamVenue, `${t2}|${m.venue_canonical}`);
    const tossSign = m.toss_winner_id === t1 ? 1 : m.toss_winner_id === t2 ? -1 : 0;
    const vChase = venueChase.get(m.venue_canonical);
    const chaseEdge = vChase ? (vChase.chaseWins + 2) / (vChase.n + 4) - 0.5 : 0;
    const tossAdv = tossSign * (m.toss_decision === 'field' ? 0.05 + chaseEdge * 0.4 : 0.02 - chaseEdge * 0.4);

    rows.push({
      season: m.season,
      label: m.winner_id === t1 ? 1 : 0,
      features: [winRateDiff, formDiff, h2hDiff, venueDiff, tossAdv],
    });

    // Update running historical priors strictly AFTER recording the match (zero leakage!)
    const t1Won = m.winner_id === t1 ? 1 : 0;
    const t2Won = 1 - t1Won;

    const u = (map: Map<string, { w: number; n: number }>, k: string, won: number) => {
      const cur = map.get(k) || { w: 0, n: 0 };
      cur.w += won;
      cur.n += 1;
      map.set(k, cur);
    };
    u(teamTotal, t1, t1Won);
    u(teamTotal, t2, t2Won);
    u(teamVenue, `${t1}|${m.venue_canonical}`, t1Won);
    u(teamVenue, `${t2}|${m.venue_canonical}`, t2Won);

    const r1 = teamRecent.get(t1) || [];
    r1.push(t1Won);
    if (r1.length > 10) r1.shift();
    teamRecent.set(t1, r1);

    const r2 = teamRecent.get(t2) || [];
    r2.push(t2Won);
    if (r2.length > 10) r2.shift();
    teamRecent.set(t2, r2);

    const h = pairH2H.get(pKey) || { a: 0, b: 0 };
    if (t1 < t2) {
      h.a += t1Won;
      h.b += t2Won;
    } else {
      h.a += t2Won;
      h.b += t1Won;
    }
    pairH2H.set(pKey, h);

    // Note: approximate chase advantage update using toss decision
    const vc = venueChase.get(m.venue_canonical) || { chaseWins: 0, n: 0 };
    if (m.toss_decision === 'field') vc.chaseWins += m.toss_winner_id === m.winner_id ? 1 : 0;
    else vc.chaseWins += m.toss_winner_id !== m.winner_id ? 1 : 0;
    vc.n += 1;
    venueChase.set(m.venue_canonical, vc);
  }

  return { rows, teamTotal, teamRecent, pairH2H, teamVenue, venueChase };
}

export function getOrTrainModel(db: DatabaseSync): ModelState {
  if (cachedModel) return cachedModel;
  const matches = db.prepare(`
    SELECT match_id, season, team1_id, team2_id, venue_canonical, toss_winner_id, toss_decision, winner_id
    FROM matches
    WHERE result_type = 'winner' AND winner_id IS NOT NULL
    ORDER BY date ASC, match_id ASC
  `).all() as unknown as MatchSample[];

  const { rows } = buildChronologicalFeatures(matches);
  const maxSeason = matches[matches.length - 1]?.season || 2026;
  const trainRows = rows.filter((r) => r.season < maxSeason);
  const testRows = rows.filter((r) => r.season === maxSeason);

  // Train L2-regularized logistic regression via batch gradient descent
  const w = [0, 0, 0, 0, 0, 0];
  const lr = 0.25;
  const reg = 0.015;
  for (let epoch = 0; epoch < 350; epoch++) {
    const grads = [0, 0, 0, 0, 0, 0];
    for (const r of trainRows) {
      const z = w[0] + w[1] * r.features[0] + w[2] * r.features[1] + w[3] * r.features[2] + w[4] * r.features[3] + w[5] * r.features[4];
      const err = sigmoid(z) - r.label;
      grads[0] += err;
      for (let i = 0; i < 5; i++) grads[i + 1] += err * r.features[i];
    }
    const n = Math.max(1, trainRows.length);
    w[0] -= lr * (grads[0] / n);
    for (let i = 1; i < 6; i++) {
      w[i] -= lr * (grads[i] / n + reg * w[i]);
    }
  }

  const evalSet = (set: typeof rows) => {
    let correct = 0;
    let brier = 0;
    for (const r of set) {
      const p = sigmoid(w[0] + w[1] * r.features[0] + w[2] * r.features[1] + w[3] * r.features[2] + w[4] * r.features[3] + w[5] * r.features[4]);
      if ((p >= 0.5 ? 1 : 0) === r.label) correct++;
      brier += (p - r.label) ** 2;
    }
    return {
      accuracy: set.length ? Number(((correct * 100) / set.length).toFixed(1)) : 0,
      brier: set.length ? Number((brier / set.length).toFixed(3)) : 0,
    };
  };

  const trainEval = evalSet(trainRows);
  const testEval = evalSet(testRows);

  cachedModel = {
    weights: w,
    trainedOn: trainRows.length,
    trainAccuracy: trainEval.accuracy,
    holdoutSeason: maxSeason,
    holdoutMatches: testRows.length,
    holdoutAccuracy: testEval.accuracy,
    holdoutBrier: testEval.brier,
    featureImportance: [
      { name: 'Historical Win Rate Gap', weight: Number(w[1].toFixed(3)), impact: 'Long-term franchise strength prior' },
      { name: 'Recent 10-Match Form Gap', weight: Number(w[2].toFixed(3)), impact: 'Rolling momentum entering fixture' },
      { name: 'Head-to-Head Record Gap', weight: Number(w[3].toFixed(3)), impact: 'Direct rivalry historical edge' },
      { name: 'Venue Win Rate Gap', weight: Number(w[4].toFixed(3)), impact: 'Ground-specific historical comfort' },
      { name: 'Toss & Chase Advantage', weight: Number(w[5].toFixed(3)), impact: 'Venue-adjusted bat/field decision edge' },
    ],
  };

  return cachedModel;
}

export function predictMatchup(
  db: DatabaseSync,
  input: {
    teamA: string;
    teamB: string;
    venue: string;
    tossWinner: string;
    tossDecision: string;
  }
) {
  const model = getOrTrainModel(db);
  const matches = db.prepare(`
    SELECT match_id, season, team1_id, team2_id, venue_canonical, toss_winner_id, toss_decision, winner_id
    FROM matches WHERE result_type = 'winner' AND winner_id IS NOT NULL ORDER BY date ASC, match_id ASC
  `).all() as unknown as MatchSample[];

  const { teamTotal, teamRecent, pairH2H, teamVenue, venueChase } = buildChronologicalFeatures(matches);

  const getWR = (map: Map<string, { w: number; n: number }>, k: string) => {
    const v = map.get(k);
    return v ? (v.w + 2) / (v.n + 4) : 0.5;
  };
  const getForm = (tid: string) => {
    const arr = teamRecent.get(tid);
    if (!arr || arr.length === 0) return 0.5;
    return (arr.reduce((a, b) => a + b, 0) + 1) / (arr.length + 2);
  };

  const t1 = input.teamA;
  const t2 = input.teamB;
  const pKey = t1 < t2 ? `${t1}|${t2}` : `${t2}|${t1}`;
  const h2h = pairH2H.get(pKey);
  const h2hT1 = h2h ? (t1 < t2 ? h2h.a : h2h.b) : 0;
  const h2hTotal = h2h ? h2h.a + h2h.b : 0;
  const h2hDiff = h2hTotal > 0 ? (h2hT1 + 1) / (h2hTotal + 2) - 0.5 : 0;

  const wr1 = getWR(teamTotal, t1);
  const wr2 = getWR(teamTotal, t2);
  const f1 = getForm(t1);
  const f2 = getForm(t2);
  const v1 = getWR(teamVenue, `${t1}|${input.venue}`);
  const v2 = getWR(teamVenue, `${t2}|${input.venue}`);
  const tossSign = input.tossWinner === t1 ? 1 : input.tossWinner === t2 ? -1 : 0;
  const vc = venueChase.get(input.venue);
  const chaseEdge = vc ? (vc.chaseWins + 2) / (vc.n + 4) - 0.5 : 0;
  const tossAdv = tossSign * (input.tossDecision === 'field' ? 0.05 + chaseEdge * 0.4 : 0.02 - chaseEdge * 0.4);

  const w = model.weights;
  const z = w[0] + w[1] * (wr1 - wr2) + w[2] * (f1 - f2) + w[3] * h2hDiff + w[4] * (v1 - v2) + w[5] * tossAdv;
  const probA = sigmoid(z);
  const probB = 1 - probA;

  return {
    teamA: t1,
    teamB: t2,
    probA: Number((probA * 100).toFixed(1)),
    probB: Number((probB * 100).toFixed(1)),
    inputs: {
      teamAWinRate: Number((wr1 * 100).toFixed(1)),
      teamBWinRate: Number((wr2 * 100).toFixed(1)),
      teamARecentForm: Number((f1 * 100).toFixed(1)),
      teamBRecentForm: Number((f2 * 100).toFixed(1)),
      teamAVenueRate: Number((v1 * 100).toFixed(1)),
      teamBVenueRate: Number((v2 * 100).toFixed(1)),
      h2hSummary: `${t1} ${h2hT1} – ${h2hTotal - h2hT1} ${t2}`,
      venueChaseBias: Number(((chaseEdge + 0.5) * 100).toFixed(1)),
    },
    model: {
      algorithm: 'L2-Regularized Logistic Regression (No-Leakage Walk-Forward Split)',
      trainedOnMatches: model.trainedOn,
      trainAccuracy: model.trainAccuracy,
      holdoutSeason: model.holdoutSeason,
      holdoutMatches: model.holdoutMatches,
      holdoutAccuracy: model.holdoutAccuracy,
      holdoutBrier: model.holdoutBrier,
      featureImportance: model.featureImportance,
    },
  };
}

export function estimateChaseProbability(
  db: DatabaseSync,
  input: { target: number; currentScore: number; wicketsLost: number; oversBowled: number }
) {
  const runsNeeded = Math.max(0, input.target - input.currentScore);
  const wholeOvers = Math.floor(input.oversBowled);
  const partialBalls = Math.round((input.oversBowled - wholeOvers) * 10);
  const ballsBowled = Math.min(120, Math.max(0, wholeOvers * 6 + partialBalls));
  const ballsLeft = Math.max(1, 120 - ballsBowled);
  const wicketsInHand = Math.max(0, 10 - input.wicketsLost);

  if (runsNeeded === 0) {
    return { chaseWinPct: 100, sampleSize: 0, requiredRR: 0, runsNeeded: 0, ballsLeft };
  }
  if (wicketsInHand === 0) {
    return { chaseWinPct: 0, sampleSize: 0, requiredRR: Number(((runsNeeded * 6) / ballsLeft).toFixed(2)), runsNeeded, ballsLeft };
  }

  const reqRR = (runsNeeded * 6) / ballsLeft;

  // Query actual historical 2nd-innings end-of-over states from matches with similar context
  const targetOver = Math.min(19, Math.max(0, wholeOvers));
  const rows = db.prepare(`
    WITH cum AS (
      SELECT
        d.match_id,
        d.batting_team_id,
        d.over_num,
        SUM(d.total_runs) AS over_runs,
        SUM(CASE WHEN d.is_wicket = 1 AND d.dismissal_type != 'retired hurt' THEN 1 ELSE 0 END) AS over_wkts
      FROM deliveries d
      WHERE d.innings = 2 AND d.is_super_over = 0 AND d.over_num < ?
      GROUP BY d.match_id, d.over_num
    ),
    snap AS (
      SELECT
        c.match_id,
        m.inn1_runs + 1 AS target,
        SUM(c.over_runs) AS runs_so_far,
        SUM(c.over_wkts) AS wkts_lost,
        CASE WHEN m.winner_id = c.batting_team_id THEN 1 ELSE 0 END AS won
      FROM cum c
      JOIN matches m ON m.match_id = c.match_id
      WHERE m.result_type = 'winner' AND m.result_method = 'normal' AND m.inn1_runs IS NOT NULL
      GROUP BY c.match_id
    )
    SELECT
      COUNT(*) AS sample_size,
      SUM(won) AS wins
    FROM snap
    WHERE (target - runs_so_far) BETWEEN ? AND ?
      AND wkts_lost BETWEEN ? AND ?
  `).get(
    targetOver || 1,
    Math.max(0, runsNeeded - 20),
    runsNeeded + 20,
    Math.max(0, input.wicketsLost - 1),
    Math.min(9, input.wicketsLost + 1)
  ) as { sample_size: number; wins: number | null };

  let chaseWinPct = 50;
  if (rows.sample_size >= 8 && rows.wins !== null) {
    chaseWinPct = Number(((rows.wins * 100) / rows.sample_size).toFixed(1));
  } else {
    // Fallback logistic calibration strictly reflecting required run rate and wickets in hand
    const z = 1.6 - 0.38 * reqRR + 0.32 * wicketsInHand;
    chaseWinPct = Number((sigmoid(z) * 100).toFixed(1));
  }

  return {
    chaseWinPct,
    sampleSize: rows.sample_size || 0,
    requiredRR: Number(reqRR.toFixed(2)),
    runsNeeded,
    ballsLeft,
    wicketsInHand,
    basis: rows.sample_size >= 8 ? 'empirical_historical_states' : 'calibrated_logistic_curve',
  };
}
