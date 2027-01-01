import { GoogleGenAI } from '@google/genai';
import type { DatabaseSync } from 'node:sqlite';

function getGeminiClient() {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function gatherGroundingContext(db: DatabaseSync, question: string): { contextText: string; tablesUsed: string[] } {
  const q = question.toLowerCase();
  const tablesUsed: string[] = ['seasons', 'matches', 'player_season_batting', 'player_season_bowling'];
  const chunks: string[] = [];

  // Always include compact dataset summary
  const summary = db.prepare(`
    SELECT COUNT(*) AS matches, MIN(season) AS first_season, MAX(season) AS last_season,
           (SELECT COUNT(*) FROM deliveries) AS deliveries
    FROM matches
  `).get() as { matches: number; first_season: number; last_season: number; deliveries: number };
  chunks.push(`DATASET: IPL ${summary.first_season}–${summary.last_season} (${summary.matches} matches, ${summary.deliveries} deliveries, source: Cricsheet JSON v1.3.0, ODC-By).`);

  // Season champions
  const champs = db.prepare(`SELECT season, champion, runner_up, avg_first_innings, highest_team_score FROM seasons ORDER BY season`).all();
  chunks.push(`SEASONS & CHAMPIONS: ${JSON.stringify(champs)}`);

  // Detect specific seasons mentioned (e.g., 2024, 2025, 2026)
  const years = [...new Set((q.match(/\b(200[89]|201\d|202[0-6])\b/g) || []).map(Number))];
  for (const yr of years.slice(0, 3)) {
    const batYr = db.prepare(`SELECT player_name, team_id, runs, balls, ROUND(runs*100.0/NULLIF(balls,0),1) AS sr, sixes FROM player_season_batting WHERE season = ? ORDER BY runs DESC LIMIT 5`).all(yr);
    const bowlYr = db.prepare(`SELECT player_name, team_id, wickets, ROUND(runs_conceded*6.0/NULLIF(legal_balls,0),2) AS econ FROM player_season_bowling WHERE season = ? ORDER BY wickets DESC LIMIT 5`).all(yr);
    chunks.push(`IPL ${yr} TOP BATTERS: ${JSON.stringify(batYr)}`);
    chunks.push(`IPL ${yr} TOP BOWLERS: ${JSON.stringify(bowlYr)}`);
  }

  // Top career leaders
  const topBat = db.prepare(`
    SELECT MAX(player_name) AS player, SUM(runs) AS runs, SUM(innings) AS inns,
           ROUND(SUM(runs)*100.0/NULLIF(SUM(balls),0),1) AS sr, SUM(sixes) AS sixes, SUM(hundreds) AS hundreds
    FROM player_season_batting GROUP BY player_id ORDER BY runs DESC LIMIT 10
  `).all();
  const topBowl = db.prepare(`
    SELECT MAX(player_name) AS player, SUM(wickets) AS wickets, SUM(innings) AS inns,
           ROUND(SUM(runs_conceded)*6.0/NULLIF(SUM(legal_balls),0),2) AS econ
    FROM player_season_bowling GROUP BY player_id ORDER BY wickets DESC LIMIT 10
  `).all();
  chunks.push(`ALL-TIME TOP BATTERS: ${JSON.stringify(topBat)}`);
  chunks.push(`ALL-TIME TOP BOWLERS: ${JSON.stringify(topBowl)}`);

  // Search for mentioned players by surname tokens (min 4 chars)
  const stopWords = new Set(['that', 'with', 'from', 'have', 'what', 'when', 'where', 'which', 'about', 'best', 'most', 'runs', 'wickets', 'team', 'teams', 'season', 'seasons', 'compare', 'against', 'between', 'highest', 'lowest', 'average', 'strike', 'rate', 'death', 'overs', 'powerplay', 'batting', 'bowling', 'ipl', 'score', 'scores', 'won', 'win', 'champions', 'final', 'finals', 'venue', 'venues', 'stadium', 'toss', 'chasing', 'defending', 'who', 'did', 'has', 'how', 'many', 'more', 'better']);
  const tokens = [...new Set(q.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter((t) => t.length >= 4 && !stopWords.has(t)))].slice(0, 6);

  const matchedPlayers: Array<{ player_id: string; name: string }> = [];
  for (const tok of tokens) {
    const found = db.prepare(`
      SELECT p.player_id, p.name
      FROM players p
      LEFT JOIN (SELECT player_id, SUM(runs) AS r FROM player_season_batting GROUP BY player_id) b ON b.player_id = p.player_id
      LEFT JOIN (SELECT player_id, SUM(wickets) AS w FROM player_season_bowling GROUP BY player_id) bw ON bw.player_id = p.player_id
      WHERE LOWER(p.name) LIKE ? AND (COALESCE(b.r, 0) > 200 OR COALESCE(bw.w, 0) > 15)
      ORDER BY (COALESCE(b.r, 0) + COALESCE(bw.w, 0) * 28) DESC
      LIMIT 2
    `).all(`%${tok}%`) as Array<{ player_id: string; name: string }>;
    for (const fp of found) {
      if (!matchedPlayers.some((mp) => mp.player_id === fp.player_id)) matchedPlayers.push(fp);
    }
  }

  for (const mp of matchedPlayers.slice(0, 4)) {
    const bs = db.prepare(`
      SELECT SUM(innings) AS inns, SUM(runs) AS runs, SUM(balls) AS balls, SUM(fours) AS fours, SUM(sixes) AS sixes,
             MAX(highest_score) AS hs, SUM(fifties) AS fifties, SUM(hundreds) AS hundreds,
             ROUND(SUM(runs)*1.0/NULLIF(SUM(innings)-SUM(not_outs),0),2) AS avg,
             ROUND(SUM(runs)*100.0/NULLIF(SUM(balls),0),2) AS sr,
             ROUND(SUM(death_runs)*100.0/NULLIF(SUM(death_balls),0),1) AS death_sr
      FROM player_season_batting WHERE player_id = ?
    `).get(mp.player_id);
    const bws = db.prepare(`
      SELECT SUM(innings) AS inns, SUM(wickets) AS wickets, SUM(legal_balls) AS balls,
             ROUND(SUM(runs_conceded)*6.0/NULLIF(SUM(legal_balls),0),2) AS econ,
             ROUND(SUM(death_runs)*6.0/NULLIF(SUM(death_balls),0),2) AS death_econ,
             SUM(death_wickets) AS death_wickets
      FROM player_season_bowling WHERE player_id = ?
    `).get(mp.player_id);
    chunks.push(`PLAYER ${mp.name}: batting=${JSON.stringify(bs)}, bowling=${JSON.stringify(bws)}`);
  }

  // If 2+ players matched, include direct head-to-head delivery matchups
  if (matchedPlayers.length >= 2) {
    tablesUsed.push('deliveries');
    const a = matchedPlayers[0];
    const b = matchedPlayers[1];
    const h1 = db.prepare(`SELECT COUNT(*) AS balls, SUM(batter_runs) AS runs, SUM(CASE WHEN is_bowler_wicket=1 AND player_dismissed_id=? THEN 1 ELSE 0 END) AS outs FROM deliveries WHERE batter_id=? AND bowler_id=? AND is_super_over=0`).get(a.player_id, a.player_id, b.player_id);
    const h2 = db.prepare(`SELECT COUNT(*) AS balls, SUM(batter_runs) AS runs, SUM(CASE WHEN is_bowler_wicket=1 AND player_dismissed_id=? THEN 1 ELSE 0 END) AS outs FROM deliveries WHERE batter_id=? AND bowler_id=? AND is_super_over=0`).get(b.player_id, b.player_id, a.player_id);
    chunks.push(`MATCHUP ${a.name} batting vs ${b.name}: ${JSON.stringify(h1)}; ${b.name} batting vs ${a.name}: ${JSON.stringify(h2)}`);
  }

  // Team win/loss summary
  const teamsSummary = db.prepare(`
    SELECT t.team_id, t.canonical_name,
           SUM(CASE WHEN m.team1_id = t.team_id OR m.team2_id = t.team_id THEN 1 ELSE 0 END) AS matches,
           SUM(CASE WHEN m.winner_id = t.team_id THEN 1 ELSE 0 END) AS wins
    FROM teams t
    LEFT JOIN matches m ON m.team1_id = t.team_id OR m.team2_id = t.team_id
    GROUP BY t.team_id ORDER BY wins DESC
  `).all();
  chunks.push(`FRANCHISE TOTALS: ${JSON.stringify(teamsSummary)}`);

  // If venues mentioned or toss/chasing mentioned
  if (/toss|chase|chasing|defend|venue|stadium|wankhede|chinnaswamy|eden|chepauk|ahmedabad|jaipur|hyderabad|delhi/i.test(q)) {
    tablesUsed.push('venues');
    const venues = db.prepare(`
      SELECT v.canonical_name, COUNT(m.match_id) AS matches,
             ROUND(AVG(CASE WHEN m.inn1_balls>=114 OR m.inn1_wickets=10 THEN m.inn1_runs END),1) AS avg_1st,
             ROUND(SUM(CASE WHEN m.result_type='winner' AND m.winner_id=m.inn2_team_id THEN 1 ELSE 0 END)*100.0/NULLIF(SUM(CASE WHEN m.result_type='winner' THEN 1 ELSE 0 END),0),1) AS chase_win_pct
      FROM venues v JOIN matches m ON m.venue_id = v.venue_id
      GROUP BY v.venue_id ORDER BY matches DESC LIMIT 12
    `).all();
    chunks.push(`TOP VENUES: ${JSON.stringify(venues)}`);
  }

  if (/death|powerplay|middle|phase|over/i.test(q)) {
    tablesUsed.push('deliveries');
    const phases = db.prepare(`
      SELECT phase, SUM(total_runs) AS runs, SUM(is_wicket) AS wickets,
             ROUND(SUM(total_runs)*6.0/NULLIF(SUM(is_legal_ball),0),2) AS run_rate
      FROM deliveries WHERE is_super_over = 0 GROUP BY phase
    `).all();
    chunks.push(`PHASE STATS: ${JSON.stringify(phases)}`);
  }

  return { contextText: chunks.join('\n'), tablesUsed: [...new Set(tablesUsed)] };
}

export async function askAiCricketAnalyst(db: DatabaseSync, question: string) {
  const ai = getGeminiClient();
  const { contextText, tablesUsed } = gatherGroundingContext(db, question);

  const systemInstruction = [
    'You are the IPL Insights Pro Cricket Analyst.',
    'Answer ONLY using the verified historical IPL data (2008–2026) provided in the context block.',
    'If a specific granular fact is not present in the context, state clearly that it is not in the retrieved summary rather than guessing or inventing a statistic.',
    'Be concise, crisp, editorial, and data-driven. Cite exact figures (runs, strike rates, wickets, economies, win %, seasons). Use clean markdown bullet points or a compact table when comparing entities.',
    'Distinguish clearly between defunct franchises (e.g., Deccan Chargers vs Sunrisers Hyderabad; Gujarat Lions vs Gujarat Titans).',
    'Keep answers well-structured and under 280 words unless the user asks for an exhaustive breakdown.',
  ].join(' ');

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction: systemInstruction,
    input: `VERIFIED HISTORICAL IPL DATA CONTEXT:\n${contextText}\n\nUSER QUESTION:\n${question}`,
    generation_config: { thinking_level: 'low' },
    store: false,
  });

  const answer = interaction.output_text?.trim();
  if (!answer) {
    throw new Error('The AI analyst returned an empty response.');
  }

  return {
    answer,
    tablesUsed,
    groundedRange: 'IPL 2008–2026 (Cricsheet Archive)',
  };
}
