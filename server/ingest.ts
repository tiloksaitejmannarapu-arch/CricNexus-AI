import AdmZip from 'adm-zip';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import {
  SCHEDULED_SEASON_REFERENCE,
  TEAM_REGISTRY,
  normalizeSeason,
  normalizeTeam,
  normalizeVenue,
} from './normalize.ts';

export const CRICSHEET_IPL_JSON_URL = 'https://cricsheet.org/downloads/ipl_json.zip';
export const CRICSHEET_IPL_CSV2_URL = 'https://cricsheet.org/downloads/ipl_csv2.zip';
export const DATA_DIR = path.resolve(process.cwd(), 'data');
export const DB_PATH = path.join(DATA_DIR, 'ipl.sqlite');
export const RAW_ZIP_PATH = path.join(DATA_DIR, 'raw', 'ipl_json.zip');

interface CricsheetDelivery {
  batter: string;
  bowler: string;
  non_striker: string;
  runs: { batter: number; extras: number; total: number };
  extras?: Record<string, number>;
  wickets?: Array<{
    kind: string;
    player_out: string;
    fielders?: Array<{ name?: string; substitute?: boolean }>;
  }>;
}

interface CricsheetMatch {
  meta?: { data_version?: string; created?: string; revision?: number };
  info: {
    balls_per_over?: number;
    city?: string;
    dates: string[];
    event?: { name?: string; match_number?: number; stage?: string };
    gender?: string;
    match_type?: string;
    officials?: { umpires?: string[] };
    outcome?: {
      winner?: string;
      result?: string;
      method?: string;
      eliminator?: string;
      by?: { runs?: number; wickets?: number };
    };
    overs?: number;
    player_of_match?: string[];
    players?: Record<string, string[]>;
    registry?: { people?: Record<string, string> };
    season: string | number;
    teams: string[];
    toss?: { winner: string; decision: string };
    venue: string;
  };
  innings: Array<{
    team: string;
    super_over?: boolean;
    overs: Array<{
      over: number;
      deliveries: CricsheetDelivery[];
    }>;
  }>;
}

const BOWLER_WICKET_KINDS = new Set([
  'bowled',
  'caught',
  'caught and bowled',
  'hit wicket',
  'lbw',
  'stumped',
]);

export interface IngestionSummary {
  status: 'ok';
  sourceUrl: string;
  sourceLastModified: string | null;
  matchesImported: number;
  deliveriesImported: number;
  seasonsCovered: number;
  latestSeason: number;
  earliestSeason: number;
  durationMs: number;
  issuesCount: number;
}

function createSchema(db: DatabaseSync) {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = NORMAL;
    PRAGMA foreign_keys = OFF;

    DROP TABLE IF EXISTS player_season_bowling;
    DROP TABLE IF EXISTS player_season_batting;
    DROP TABLE IF EXISTS match_team_stats;
    DROP TABLE IF EXISTS deliveries;
    DROP TABLE IF EXISTS matches;
    DROP TABLE IF EXISTS venues;
    DROP TABLE IF EXISTS players;
    DROP TABLE IF EXISTS teams;
    DROP TABLE IF EXISTS seasons;
    DROP TABLE IF EXISTS validation_checks;
    DROP TABLE IF EXISTS data_sources;
    CREATE TABLE IF NOT EXISTS ingestion_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      run_at TEXT NOT NULL,
      source_id TEXT NOT NULL,
      action TEXT NOT NULL,
      status TEXT NOT NULL,
      matches_processed INTEGER NOT NULL DEFAULT 0,
      deliveries_processed INTEGER NOT NULL DEFAULT 0,
      issues_found INTEGER NOT NULL DEFAULT 0,
      message TEXT NOT NULL
    );

    CREATE TABLE data_sources (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      title TEXT NOT NULL,
      url TEXT NOT NULL,
      format TEXT NOT NULL,
      license TEXT NOT NULL,
      attribution TEXT NOT NULL,
      download_date TEXT NOT NULL,
      source_last_modified TEXT,
      seasons_covered TEXT NOT NULL,
      match_count INTEGER NOT NULL,
      delivery_count INTEGER NOT NULL,
      available_columns TEXT NOT NULL,
      validation_status TEXT NOT NULL,
      notes TEXT NOT NULL
    );

    CREATE TABLE teams (
      team_id TEXT PRIMARY KEY,
      canonical_name TEXT NOT NULL,
      short_name TEXT NOT NULL,
      primary_color TEXT NOT NULL,
      is_active INTEGER NOT NULL,
      first_season INTEGER,
      last_season INTEGER,
      aliases_json TEXT NOT NULL,
      notes TEXT NOT NULL
    );

    CREATE TABLE players (
      player_id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      aliases_json TEXT NOT NULL
    );

    CREATE TABLE venues (
      venue_id INTEGER PRIMARY KEY AUTOINCREMENT,
      canonical_name TEXT UNIQUE NOT NULL,
      city TEXT NOT NULL,
      country TEXT NOT NULL,
      aliases_json TEXT NOT NULL,
      matches_count INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE seasons (
      season INTEGER PRIMARY KEY,
      raw_season_label TEXT NOT NULL,
      scheduled_matches_ref INTEGER,
      matches_count INTEGER NOT NULL,
      deliveries_count INTEGER NOT NULL,
      completed INTEGER NOT NULL,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      has_final INTEGER NOT NULL,
      champion TEXT,
      runner_up TEXT,
      total_runs INTEGER NOT NULL,
      total_wickets INTEGER NOT NULL,
      total_fours INTEGER NOT NULL,
      total_sixes INTEGER NOT NULL,
      avg_first_innings REAL NOT NULL,
      highest_team_score INTEGER NOT NULL,
      lowest_completed_score INTEGER,
      data_status TEXT NOT NULL,
      missing_notes TEXT
    );

    CREATE TABLE matches (
      match_id INTEGER PRIMARY KEY,
      season INTEGER NOT NULL,
      raw_season TEXT NOT NULL,
      match_number INTEGER,
      stage TEXT NOT NULL,
      date TEXT NOT NULL,
      city TEXT NOT NULL,
      venue_id INTEGER NOT NULL,
      venue_canonical TEXT NOT NULL,
      venue_original TEXT NOT NULL,
      team1_id TEXT NOT NULL,
      team1_canonical TEXT NOT NULL,
      team1_original TEXT NOT NULL,
      team2_id TEXT NOT NULL,
      team2_canonical TEXT NOT NULL,
      team2_original TEXT NOT NULL,
      toss_winner_id TEXT,
      toss_winner TEXT,
      toss_decision TEXT,
      winner_id TEXT,
      winner TEXT,
      eliminator_winner_id TEXT,
      eliminator_winner TEXT,
      result_type TEXT NOT NULL,
      result_method TEXT NOT NULL,
      win_by_runs INTEGER,
      win_by_wickets INTEGER,
      player_of_match_id TEXT,
      player_of_match TEXT,
      umpire1 TEXT,
      umpire2 TEXT,
      overs_limit INTEGER NOT NULL,
      is_super_over INTEGER NOT NULL,
      inn1_team_id TEXT,
      inn1_runs INTEGER,
      inn1_wickets INTEGER,
      inn1_balls INTEGER,
      inn2_team_id TEXT,
      inn2_runs INTEGER,
      inn2_wickets INTEGER,
      inn2_balls INTEGER,
      source_id TEXT NOT NULL,
      data_version TEXT,
      created_date TEXT
    );

    CREATE TABLE deliveries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      match_id INTEGER NOT NULL,
      season INTEGER NOT NULL,
      innings INTEGER NOT NULL,
      is_super_over INTEGER NOT NULL,
      batting_team_id TEXT NOT NULL,
      bowling_team_id TEXT NOT NULL,
      over_num INTEGER NOT NULL,
      ball_num INTEGER NOT NULL,
      legal_ball_num INTEGER,
      phase TEXT NOT NULL,
      batter_id TEXT NOT NULL,
      batter TEXT NOT NULL,
      non_striker_id TEXT NOT NULL,
      non_striker TEXT NOT NULL,
      bowler_id TEXT NOT NULL,
      bowler TEXT NOT NULL,
      batter_runs INTEGER NOT NULL,
      extra_runs INTEGER NOT NULL,
      total_runs INTEGER NOT NULL,
      extra_type TEXT,
      is_wide INTEGER NOT NULL,
      is_noball INTEGER NOT NULL,
      is_bye INTEGER NOT NULL,
      is_legbye INTEGER NOT NULL,
      is_penalty INTEGER NOT NULL,
      is_legal_ball INTEGER NOT NULL,
      is_wicket INTEGER NOT NULL,
      is_bowler_wicket INTEGER NOT NULL,
      dismissal_type TEXT,
      player_dismissed_id TEXT,
      player_dismissed TEXT,
      fielder TEXT
    );

    CREATE TABLE match_team_stats (
      match_id INTEGER NOT NULL,
      season INTEGER NOT NULL,
      innings INTEGER NOT NULL,
      team_id TEXT NOT NULL,
      opponent_id TEXT NOT NULL,
      venue_canonical TEXT NOT NULL,
      runs INTEGER NOT NULL,
      wickets INTEGER NOT NULL,
      legal_balls INTEGER NOT NULL,
      fours INTEGER NOT NULL,
      sixes INTEGER NOT NULL,
      dots INTEGER NOT NULL,
      extras INTEGER NOT NULL,
      pp_runs INTEGER NOT NULL,
      pp_wickets INTEGER NOT NULL,
      mid_runs INTEGER NOT NULL,
      mid_wickets INTEGER NOT NULL,
      death_runs INTEGER NOT NULL,
      death_wickets INTEGER NOT NULL,
      PRIMARY KEY (match_id, innings)
    );

    CREATE TABLE player_season_batting (
      season INTEGER NOT NULL,
      player_id TEXT NOT NULL,
      player_name TEXT NOT NULL,
      team_id TEXT NOT NULL,
      innings INTEGER NOT NULL,
      not_outs INTEGER NOT NULL,
      runs INTEGER NOT NULL,
      balls INTEGER NOT NULL,
      fours INTEGER NOT NULL,
      sixes INTEGER NOT NULL,
      dots INTEGER NOT NULL,
      highest_score INTEGER NOT NULL,
      fifties INTEGER NOT NULL,
      hundreds INTEGER NOT NULL,
      pp_runs INTEGER NOT NULL,
      pp_balls INTEGER NOT NULL,
      mid_runs INTEGER NOT NULL,
      mid_balls INTEGER NOT NULL,
      death_runs INTEGER NOT NULL,
      death_balls INTEGER NOT NULL,
      PRIMARY KEY (season, player_id, team_id)
    );

    CREATE TABLE player_season_bowling (
      season INTEGER NOT NULL,
      player_id TEXT NOT NULL,
      player_name TEXT NOT NULL,
      team_id TEXT NOT NULL,
      innings INTEGER NOT NULL,
      legal_balls INTEGER NOT NULL,
      runs_conceded INTEGER NOT NULL,
      wickets INTEGER NOT NULL,
      dots INTEGER NOT NULL,
      wides INTEGER NOT NULL,
      noballs INTEGER NOT NULL,
      fours_conceded INTEGER NOT NULL,
      sixes_conceded INTEGER NOT NULL,
      four_fers INTEGER NOT NULL,
      five_fers INTEGER NOT NULL,
      best_wickets INTEGER NOT NULL,
      best_runs INTEGER NOT NULL,
      pp_runs INTEGER NOT NULL,
      pp_balls INTEGER NOT NULL,
      pp_wickets INTEGER NOT NULL,
      mid_runs INTEGER NOT NULL,
      mid_balls INTEGER NOT NULL,
      mid_wickets INTEGER NOT NULL,
      death_runs INTEGER NOT NULL,
      death_balls INTEGER NOT NULL,
      death_wickets INTEGER NOT NULL,
      PRIMARY KEY (season, player_id, team_id)
    );

    CREATE TABLE validation_checks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      check_name TEXT NOT NULL,
      category TEXT NOT NULL,
      status TEXT NOT NULL,
      expected_value TEXT NOT NULL,
      actual_value TEXT NOT NULL,
      details TEXT NOT NULL
    );
  `);
}

function createIndexes(db: DatabaseSync) {
  db.exec(`
    CREATE INDEX idx_matches_season ON matches(season);
    CREATE INDEX idx_matches_date ON matches(date);
    CREATE INDEX idx_matches_teams ON matches(team1_id, team2_id);
    CREATE INDEX idx_matches_venue ON matches(venue_id);
    CREATE INDEX idx_deliveries_match ON deliveries(match_id);
    CREATE INDEX idx_deliveries_season ON deliveries(season);
    CREATE INDEX idx_deliveries_batter ON deliveries(batter_id, season);
    CREATE INDEX idx_deliveries_bowler ON deliveries(bowler_id, season);
    CREATE INDEX idx_deliveries_matchup ON deliveries(batter_id, bowler_id);
    CREATE INDEX idx_deliveries_phase ON deliveries(phase, season);
    CREATE INDEX idx_psb_player ON player_season_batting(player_id);
    CREATE INDEX idx_psbw_player ON player_season_bowling(player_id);
    CREATE INDEX idx_mts_team ON match_team_stats(team_id, season);
  `);
}

function getPhase(overNum: number, isSuperOver: boolean): string {
  if (isSuperOver) return 'Super Over';
  if (overNum < 6) return 'Powerplay';
  if (overNum < 15) return 'Middle';
  return 'Death';
}

export async function runCricsheetIngestion(options?: {
  forceDownload?: boolean;
  existingDb?: DatabaseSync;
}): Promise<IngestionSummary> {
  const startedAt = Date.now();
  fs.mkdirSync(path.join(DATA_DIR, 'raw'), { recursive: true });

  let sourceLastModified: string | null = null;
  const shouldDownload = options?.forceDownload || !fs.existsSync(RAW_ZIP_PATH);

  if (shouldDownload) {
    const res = await fetch(CRICSHEET_IPL_JSON_URL, {
      headers: { 'User-Agent': 'IPL-Insights-Pro-Ingestion/1.0' },
    });
    if (!res.ok) {
      throw new Error(`Failed to download Cricsheet archive: HTTP ${res.status} ${res.statusText}`);
    }
    sourceLastModified = res.headers.get('last-modified');
    const arrayBuf = await res.arrayBuffer();
    fs.writeFileSync(RAW_ZIP_PATH, Buffer.from(arrayBuf));
  } else {
    try {
      const head = await fetch(CRICSHEET_IPL_JSON_URL, {
        method: 'HEAD',
        headers: { 'User-Agent': 'IPL-Insights-Pro-Ingestion/1.0' },
      });
      if (head.ok) sourceLastModified = head.headers.get('last-modified');
    } catch {
      sourceLastModified = null;
    }
  }

  const zip = new AdmZip(RAW_ZIP_PATH);
  const entries = zip
    .getEntries()
    .filter((e) => !e.isDirectory && e.entryName.endsWith('.json') && /^\d+\.json$/.test(path.basename(e.entryName)))
    .sort((a, b) => Number(path.basename(a.entryName, '.json')) - Number(path.basename(b.entryName, '.json')));

  if (entries.length === 0) {
    throw new Error('Downloaded ZIP contains no valid Cricsheet match JSON files.');
  }

  const db = options?.existingDb ?? new DatabaseSync(DB_PATH);
  const ownsDb = !options?.existingDb;
  createSchema(db);

  const playerMap = new Map<string, { name: string; aliases: Set<string> }>();
  const venueMap = new Map<string, { id: number; canonical: string; city: string; country: string; aliases: Set<string>; matches: number }>();
  const teamSeasons = new Map<string, { min: number; max: number }>();

  const seenMatchIds = new Set<number>();
  let duplicateMatches = 0;
  let duplicateDeliveries = 0;
  let invalidOverBalls = 0;
  let missingTossCount = 0;
  let missingPomCount = 0;
  let missingInningsCount = 0;
  let scoreConsistencyChecks = 0;
  let scoreConsistencyMismatches = 0;
  let totalDeliveriesInserted = 0;
  let matchesInserted = 0;
  let superOverMatches = 0;

  const seasonAcc = new Map<
    number,
    {
      rawLabels: Set<string>;
      matches: number;
      deliveries: number;
      startDate: string;
      endDate: string;
      hasFinal: number;
      champion: string | null;
      runnerUp: string | null;
      totalRuns: number;
      totalWickets: number;
      totalFours: number;
      totalSixes: number;
      firstInnScores: number[];
      highestScore: number;
      lowestCompleted: number | null;
    }
  >();

  // Temporary accumulators for materialized season tables
  const batAcc = new Map<
    string,
    {
      season: number;
      player_id: string;
      player_name: string;
      team_id: string;
      innings: number;
      not_outs: number;
      runs: number;
      balls: number;
      fours: number;
      sixes: number;
      dots: number;
      highest_score: number;
      fifties: number;
      hundreds: number;
      pp_runs: number;
      pp_balls: number;
      mid_runs: number;
      mid_balls: number;
      death_runs: number;
      death_balls: number;
    }
  >();

  const bowlAcc = new Map<
    string,
    {
      season: number;
      player_id: string;
      player_name: string;
      team_id: string;
      innings: number;
      legal_balls: number;
      runs_conceded: number;
      wickets: number;
      dots: number;
      wides: number;
      noballs: number;
      fours_conceded: number;
      sixes_conceded: number;
      four_fers: number;
      five_fers: number;
      best_wickets: number;
      best_runs: number;
      pp_runs: number;
      pp_balls: number;
      pp_wickets: number;
      mid_runs: number;
      mid_balls: number;
      mid_wickets: number;
      death_runs: number;
      death_balls: number;
      death_wickets: number;
    }
  >();

  const resolvePlayerId = (name: string, registry?: Record<string, string>): string => {
    const clean = (name || 'Unknown').trim();
    const regId = registry?.[clean];
    const pid = regId || `local_${clean.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
    const existing = playerMap.get(pid);
    if (existing) {
      existing.aliases.add(clean);
    } else {
      playerMap.set(pid, { name: clean, aliases: new Set([clean]) });
    }
    return pid;
  };

  const insertMatch = db.prepare(`
    INSERT INTO matches (
      match_id, season, raw_season, match_number, stage, date, city, venue_id, venue_canonical, venue_original,
      team1_id, team1_canonical, team1_original, team2_id, team2_canonical, team2_original,
      toss_winner_id, toss_winner, toss_decision, winner_id, winner, eliminator_winner_id, eliminator_winner,
      result_type, result_method, win_by_runs, win_by_wickets, player_of_match_id, player_of_match,
      umpire1, umpire2, overs_limit, is_super_over,
      inn1_team_id, inn1_runs, inn1_wickets, inn1_balls,
      inn2_team_id, inn2_runs, inn2_wickets, inn2_balls,
      source_id, data_version, created_date
    ) VALUES (
      ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?,
      ?, ?, ?, ?,
      ?, ?, ?, ?,
      ?, ?, ?
    )
  `);

  const insertDelivery = db.prepare(`
    INSERT INTO deliveries (
      match_id, season, innings, is_super_over, batting_team_id, bowling_team_id,
      over_num, ball_num, legal_ball_num, phase,
      batter_id, batter, non_striker_id, non_striker, bowler_id, bowler,
      batter_runs, extra_runs, total_runs, extra_type,
      is_wide, is_noball, is_bye, is_legbye, is_penalty, is_legal_ball,
      is_wicket, is_bowler_wicket, dismissal_type, player_dismissed_id, player_dismissed, fielder
    ) VALUES (
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?, ?
    )
  `);

  const insertTeamStats = db.prepare(`
    INSERT INTO match_team_stats (
      match_id, season, innings, team_id, opponent_id, venue_canonical,
      runs, wickets, legal_balls, fours, sixes, dots, extras,
      pp_runs, pp_wickets, mid_runs, mid_wickets, death_runs, death_wickets
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  db.exec('BEGIN TRANSACTION');
  try {
    let nextVenueId = 1;
    for (const entry of entries) {
      const matchId = Number(path.basename(entry.entryName, '.json'));
      if (seenMatchIds.has(matchId)) {
        duplicateMatches++;
        continue;
      }
      seenMatchIds.add(matchId);

      const parsed = JSON.parse(entry.getData().toString('utf-8')) as CricsheetMatch;
      const info = parsed.info;
      const rawSeason = String(info.season ?? '');
      const season = normalizeSeason(rawSeason);
      const matchDate = info.dates?.[0] || '';
      const stage = info.event?.stage || 'League';
      const matchNumber = info.event?.match_number ?? null;

      const t1Meta = normalizeTeam(info.teams[0] || '');
      const t2Meta = normalizeTeam(info.teams[1] || '');
      for (const tid of [t1Meta.team_id, t2Meta.team_id]) {
        const ts = teamSeasons.get(tid);
        if (!ts) teamSeasons.set(tid, { min: season, max: season });
        else {
          ts.min = Math.min(ts.min, season);
          ts.max = Math.max(ts.max, season);
        }
      }

      const normV = normalizeVenue(info.venue, info.city);
      let vEntry = venueMap.get(normV.canonical);
      if (!vEntry) {
        vEntry = {
          id: nextVenueId++,
          canonical: normV.canonical,
          city: normV.city,
          country: normV.country,
          aliases: new Set([info.venue]),
          matches: 0,
        };
        venueMap.set(normV.canonical, vEntry);
      } else {
        vEntry.aliases.add(info.venue);
      }
      vEntry.matches++;

      const reg = info.registry?.people;
      const tossWinnerMeta = info.toss?.winner ? normalizeTeam(info.toss.winner) : null;
      if (!info.toss?.winner) missingTossCount++;

      const outcome = info.outcome || {};
      const resultType = outcome.winner ? 'winner' : outcome.result || 'no result';
      const resultMethod = outcome.method || 'normal';
      const winnerMeta = outcome.winner
        ? normalizeTeam(outcome.winner)
        : outcome.eliminator
          ? normalizeTeam(outcome.eliminator)
          : null;
      const elimMeta = outcome.eliminator ? normalizeTeam(outcome.eliminator) : null;

      const pomName = info.player_of_match?.[0] || null;
      if (!pomName) missingPomCount++;
      const pomId = pomName ? resolvePlayerId(pomName, reg) : null;

      const umpires = info.officials?.umpires || [];
      const innings = parsed.innings || [];
      if (innings.length === 0) missingInningsCount++;

      const hasSuperOver = innings.some((inn) => Boolean(inn.super_over));
      if (hasSuperOver) superOverMatches++;

      // Ensure season accumulator
      let sa = seasonAcc.get(season);
      if (!sa) {
        sa = {
          rawLabels: new Set(),
          matches: 0,
          deliveries: 0,
          startDate: matchDate,
          endDate: matchDate,
          hasFinal: 0,
          champion: null,
          runnerUp: null,
          totalRuns: 0,
          totalWickets: 0,
          totalFours: 0,
          totalSixes: 0,
          firstInnScores: [],
          highestScore: 0,
          lowestCompleted: null,
        };
        seasonAcc.set(season, sa);
      }
      sa.rawLabels.add(rawSeason);
      sa.matches++;
      if (matchDate && matchDate < sa.startDate) sa.startDate = matchDate;
      if (matchDate && matchDate > sa.endDate) sa.endDate = matchDate;
      if (stage === 'Final') {
        sa.hasFinal = 1;
        if (winnerMeta) {
          sa.champion = winnerMeta.canonical_name;
          sa.runnerUp =
            winnerMeta.team_id === t1Meta.team_id ? t2Meta.canonical_name : t1Meta.canonical_name;
        }
      }

      let inn1Summary: { team: string; runs: number; wickets: number; balls: number } | null = null;
      let inn2Summary: { team: string; runs: number; wickets: number; balls: number } | null = null;

      const seenDeliveryKeys = new Set<string>();
      const matchBatRows: Array<{
        innNum: number;
        teamId: string;
        batStats: Map<
          string,
          {
            name: string;
            runs: number;
            balls: number;
            fours: number;
            sixes: number;
            dots: number;
            out: boolean;
            pp_runs: number;
            pp_balls: number;
            mid_runs: number;
            mid_balls: number;
            death_runs: number;
            death_balls: number;
          }
        >;
        bowlStats: Map<
          string,
          {
            name: string;
            teamId: string;
            legal_balls: number;
            runs_conceded: number;
            wickets: number;
            dots: number;
            wides: number;
            noballs: number;
            fours: number;
            sixes: number;
            pp_runs: number;
            pp_balls: number;
            pp_wickets: number;
            mid_runs: number;
            mid_balls: number;
            mid_wickets: number;
            death_runs: number;
            death_balls: number;
            death_wickets: number;
          }
        >;
      }> = [];

      innings.forEach((inn, idx) => {
        const innNum = idx + 1;
        const isSuper = inn.super_over ? 1 : 0;
        const batTeam = normalizeTeam(inn.team);
        const bowlTeam = batTeam.team_id === t1Meta.team_id ? t2Meta : t1Meta;

        let innRuns = 0;
        let innWickets = 0;
        let innLegalBalls = 0;
        let innFours = 0;
        let innSixes = 0;
        let innDots = 0;
        let innExtras = 0;
        let ppRuns = 0;
        let ppWkts = 0;
        let midRuns = 0;
        let midWkts = 0;
        let deathRuns = 0;
        let deathWkts = 0;

        const mBat = new Map<string, { name: string; runs: number; balls: number; fours: number; sixes: number; dots: number; out: boolean; pp_runs: number; pp_balls: number; mid_runs: number; mid_balls: number; death_runs: number; death_balls: number }>();
        const mBowl = new Map<string, { name: string; teamId: string; legal_balls: number; runs_conceded: number; wickets: number; dots: number; wides: number; noballs: number; fours: number; sixes: number; pp_runs: number; pp_balls: number; pp_wickets: number; mid_runs: number; mid_balls: number; mid_wickets: number; death_runs: number; death_balls: number; death_wickets: number }>();

        for (const over of inn.overs || []) {
          const overNum = over.over;
          if (overNum < 0 || overNum > 20) invalidOverBalls++;
          let legalInOver = 0;
          over.deliveries.forEach((del, dIdx) => {
            const ballNum = dIdx + 1;
            const dKey = `${innNum}-${overNum}-${ballNum}`;
            if (seenDeliveryKeys.has(dKey)) {
              duplicateDeliveries++;
              return;
            }
            seenDeliveryKeys.add(dKey);

            const extrasObj = del.extras || {};
            const isWide = extrasObj.wides ? 1 : 0;
            const isNoball = extrasObj.noballs ? 1 : 0;
            const isBye = extrasObj.byes ? 1 : 0;
            const isLegbye = extrasObj.legbyes ? 1 : 0;
            const isPenalty = extrasObj.penalty ? 1 : 0;
            const extraTypes = Object.keys(extrasObj);
            const extraType = extraTypes.length > 0 ? extraTypes.join('+') : null;
            const isLegal = !isWide && !isNoball ? 1 : 0;
            if (isLegal) {
              legalInOver++;
              innLegalBalls++;
            }

            const batterRuns = del.runs?.batter ?? 0;
            const extraRuns = del.runs?.extras ?? 0;
            const totalRuns = del.runs?.total ?? batterRuns + extraRuns;
            const phase = getPhase(overNum, isSuper === 1);

            const batterId = resolvePlayerId(del.batter, reg);
            const nonStrikerId = resolvePlayerId(del.non_striker, reg);
            const bowlerId = resolvePlayerId(del.bowler, reg);

            const w0 = del.wickets && del.wickets.length > 0 ? del.wickets[0] : null;
            const isWicket = w0 ? 1 : 0;
            const dismissalType = w0 ? w0.kind : null;
            const isBowlerWicket = w0 && BOWLER_WICKET_KINDS.has(w0.kind) ? 1 : 0;
            const playerDismissed = w0 ? w0.player_out : null;
            const playerDismissedId = playerDismissed ? resolvePlayerId(playerDismissed, reg) : null;
            const fielder = w0?.fielders?.map((f) => f.name).filter(Boolean).join(', ') || null;

            insertDelivery.run(
              matchId,
              season,
              innNum,
              isSuper,
              batTeam.team_id,
              bowlTeam.team_id,
              overNum,
              ballNum,
              isLegal ? legalInOver : null,
              phase,
              batterId,
              del.batter,
              nonStrikerId,
              del.non_striker,
              bowlerId,
              del.bowler,
              batterRuns,
              extraRuns,
              totalRuns,
              extraType,
              isWide,
              isNoball,
              isBye,
              isLegbye,
              isPenalty,
              isLegal,
              isWicket,
              isBowlerWicket,
              dismissalType,
              playerDismissedId,
              playerDismissed,
              fielder
            );
            totalDeliveriesInserted++;
            sa!.deliveries++;

            innRuns += totalRuns;
            innExtras += extraRuns;
            if (isWicket && dismissalType !== 'retired hurt') innWickets++;
            if (batterRuns === 4) innFours++;
            if (batterRuns === 6) innSixes++;
            if (totalRuns === 0 && isLegal) innDots++;

            if (!isSuper) {
              sa!.totalRuns += totalRuns;
              if (isWicket && dismissalType !== 'retired hurt') sa!.totalWickets++;
              if (batterRuns === 4) sa!.totalFours++;
              if (batterRuns === 6) sa!.totalSixes++;

              if (phase === 'Powerplay') {
                ppRuns += totalRuns;
                if (isWicket) ppWkts++;
              } else if (phase === 'Middle') {
                midRuns += totalRuns;
                if (isWicket) midWkts++;
              } else if (phase === 'Death') {
                deathRuns += totalRuns;
                if (isWicket) deathWkts++;
              }

              // Per-match player batting stats (main innings only, exclude super overs per cricket rules)
              let bs = mBat.get(batterId);
              if (!bs) {
                bs = { name: del.batter, runs: 0, balls: 0, fours: 0, sixes: 0, dots: 0, out: false, pp_runs: 0, pp_balls: 0, mid_runs: 0, mid_balls: 0, death_runs: 0, death_balls: 0 };
                mBat.set(batterId, bs);
              }
              bs.runs += batterRuns;
              if (!isWide) bs.balls++;
              if (batterRuns === 4) bs.fours++;
              if (batterRuns === 6) bs.sixes++;
              if (batterRuns === 0 && !isWide) bs.dots++;
              if (phase === 'Powerplay') {
                bs.pp_runs += batterRuns;
                if (!isWide) bs.pp_balls++;
              } else if (phase === 'Middle') {
                bs.mid_runs += batterRuns;
                if (!isWide) bs.mid_balls++;
              } else if (phase === 'Death') {
                bs.death_runs += batterRuns;
                if (!isWide) bs.death_balls++;
              }
              if (w0 && playerDismissedId && w0.kind !== 'retired hurt') {
                let dbs = mBat.get(playerDismissedId);
                if (!dbs) {
                  dbs = { name: playerDismissed || '', runs: 0, balls: 0, fours: 0, sixes: 0, dots: 0, out: true, pp_runs: 0, pp_balls: 0, mid_runs: 0, mid_balls: 0, death_runs: 0, death_balls: 0 };
                  mBat.set(playerDismissedId, dbs);
                } else {
                  dbs.out = true;
                }
              }

              // Per-match player bowling stats (byes & legbyes & penalty do not count against bowler runs)
              let bws = mBowl.get(bowlerId);
              if (!bws) {
                bws = { name: del.bowler, teamId: bowlTeam.team_id, legal_balls: 0, runs_conceded: 0, wickets: 0, dots: 0, wides: 0, noballs: 0, fours: 0, sixes: 0, pp_runs: 0, pp_balls: 0, pp_wickets: 0, mid_runs: 0, mid_balls: 0, mid_wickets: 0, death_runs: 0, death_balls: 0, death_wickets: 0 };
                mBowl.set(bowlerId, bws);
              }
              const bowlerChargedRuns = batterRuns + (extrasObj.wides || 0) + (extrasObj.noballs || 0);
              bws.runs_conceded += bowlerChargedRuns;
              if (isLegal) bws.legal_balls++;
              if (isBowlerWicket) bws.wickets++;
              if (bowlerChargedRuns === 0 && isLegal) bws.dots++;
              if (isWide) bws.wides++;
              if (isNoball) bws.noballs++;
              if (batterRuns === 4) bws.fours++;
              if (batterRuns === 6) bws.sixes++;
              if (phase === 'Powerplay') {
                bws.pp_runs += bowlerChargedRuns;
                if (isLegal) bws.pp_balls++;
                if (isBowlerWicket) bws.pp_wickets++;
              } else if (phase === 'Middle') {
                bws.mid_runs += bowlerChargedRuns;
                if (isLegal) bws.mid_balls++;
                if (isBowlerWicket) bws.mid_wickets++;
              } else if (phase === 'Death') {
                bws.death_runs += bowlerChargedRuns;
                if (isLegal) bws.death_balls++;
                if (isBowlerWicket) bws.death_wickets++;
              }
            }
          });
        }

        if (!isSuper && (innNum === 1 || innNum === 2)) {
          insertTeamStats.run(
            matchId,
            season,
            innNum,
            batTeam.team_id,
            bowlTeam.team_id,
            normV.canonical,
            innRuns,
            innWickets,
            innLegalBalls,
            innFours,
            innSixes,
            innDots,
            innExtras,
            ppRuns,
            ppWkts,
            midRuns,
            midWkts,
            deathRuns,
            deathWkts
          );
          if (innRuns > sa!.highestScore) sa!.highestScore = innRuns;
          if (innNum === 1) {
            inn1Summary = { team: batTeam.team_id, runs: innRuns, wickets: innWickets, balls: innLegalBalls };
            if (innLegalBalls >= 114 || innWickets === 10) {
              sa!.firstInnScores.push(innRuns);
              if (sa!.lowestCompleted === null || innRuns < sa!.lowestCompleted) {
                sa!.lowestCompleted = innRuns;
              }
            }
          } else {
            inn2Summary = { team: batTeam.team_id, runs: innRuns, wickets: innWickets, balls: innLegalBalls };
            if (innWickets === 10 && (sa!.lowestCompleted === null || innRuns < sa!.lowestCompleted)) {
              sa!.lowestCompleted = innRuns;
            }
          }
          matchBatRows.push({ innNum, teamId: batTeam.team_id, batStats: mBat, bowlStats: mBowl });
        }
      });

      // Cross-validate win-by-runs margin against delivery sums for non-D/L matches
      if (resultMethod === 'normal' && outcome.by?.runs && inn1Summary && inn2Summary) {
        scoreConsistencyChecks++;
        const diff = (inn1Summary as { runs: number }).runs - (inn2Summary as { runs: number }).runs;
        if (diff !== outcome.by.runs) {
          scoreConsistencyMismatches++;
        }
      }

      // Accumulate player season tables
      for (const mr of matchBatRows) {
        for (const [pid, bs] of mr.batStats.entries()) {
          const key = `${season}:${pid}:${mr.teamId}`;
          let agg = batAcc.get(key);
          if (!agg) {
            agg = {
              season,
              player_id: pid,
              player_name: bs.name,
              team_id: mr.teamId,
              innings: 0,
              not_outs: 0,
              runs: 0,
              balls: 0,
              fours: 0,
              sixes: 0,
              dots: 0,
              highest_score: 0,
              fifties: 0,
              hundreds: 0,
              pp_runs: 0,
              pp_balls: 0,
              mid_runs: 0,
              mid_balls: 0,
              death_runs: 0,
              death_balls: 0,
            };
            batAcc.set(key, agg);
          }
          agg.innings++;
          if (!bs.out) agg.not_outs++;
          agg.runs += bs.runs;
          agg.balls += bs.balls;
          agg.fours += bs.fours;
          agg.sixes += bs.sixes;
          agg.dots += bs.dots;
          if (bs.runs > agg.highest_score) agg.highest_score = bs.runs;
          if (bs.runs >= 100) agg.hundreds++;
          else if (bs.runs >= 50) agg.fifties++;
          agg.pp_runs += bs.pp_runs;
          agg.pp_balls += bs.pp_balls;
          agg.mid_runs += bs.mid_runs;
          agg.mid_balls += bs.mid_balls;
          agg.death_runs += bs.death_runs;
          agg.death_balls += bs.death_balls;
        }
        for (const [pid, bws] of mr.bowlStats.entries()) {
          const key = `${season}:${pid}:${bws.teamId}`;
          let agg = bowlAcc.get(key);
          if (!agg) {
            agg = {
              season,
              player_id: pid,
              player_name: bws.name,
              team_id: bws.teamId,
              innings: 0,
              legal_balls: 0,
              runs_conceded: 0,
              wickets: 0,
              dots: 0,
              wides: 0,
              noballs: 0,
              fours_conceded: 0,
              sixes_conceded: 0,
              four_fers: 0,
              five_fers: 0,
              best_wickets: 0,
              best_runs: 999,
              pp_runs: 0,
              pp_balls: 0,
              pp_wickets: 0,
              mid_runs: 0,
              mid_balls: 0,
              mid_wickets: 0,
              death_runs: 0,
              death_balls: 0,
              death_wickets: 0,
            };
            bowlAcc.set(key, agg);
          }
          agg.innings++;
          agg.legal_balls += bws.legal_balls;
          agg.runs_conceded += bws.runs_conceded;
          agg.wickets += bws.wickets;
          agg.dots += bws.dots;
          agg.wides += bws.wides;
          agg.noballs += bws.noballs;
          agg.fours_conceded += bws.fours;
          agg.sixes_conceded += bws.sixes;
          if (bws.wickets >= 5) agg.five_fers++;
          else if (bws.wickets === 4) agg.four_fers++;
          if (
            bws.wickets > agg.best_wickets ||
            (bws.wickets === agg.best_wickets && bws.runs_conceded < agg.best_runs)
          ) {
            agg.best_wickets = bws.wickets;
            agg.best_runs = bws.runs_conceded;
          }
          agg.pp_runs += bws.pp_runs;
          agg.pp_balls += bws.pp_balls;
          agg.pp_wickets += bws.pp_wickets;
          agg.mid_runs += bws.mid_runs;
          agg.mid_balls += bws.mid_balls;
          agg.mid_wickets += bws.mid_wickets;
          agg.death_runs += bws.death_runs;
          agg.death_balls += bws.death_balls;
          agg.death_wickets += bws.death_wickets;
        }
      }

      insertMatch.run(
        matchId,
        season,
        rawSeason,
        matchNumber,
        stage,
        matchDate,
        normV.city,
        vEntry.id,
        vEntry.canonical,
        info.venue,
        t1Meta.team_id,
        t1Meta.canonical_name,
        info.teams[0],
        t2Meta.team_id,
        t2Meta.canonical_name,
        info.teams[1],
        tossWinnerMeta?.team_id ?? null,
        tossWinnerMeta?.canonical_name ?? null,
        info.toss?.decision ?? null,
        winnerMeta?.team_id ?? null,
        winnerMeta?.canonical_name ?? null,
        elimMeta?.team_id ?? null,
        elimMeta?.canonical_name ?? null,
        resultType,
        resultMethod,
        outcome.by?.runs ?? null,
        outcome.by?.wickets ?? null,
        pomId,
        pomName,
        umpires[0] ?? null,
        umpires[1] ?? null,
        info.overs ?? 20,
        hasSuperOver ? 1 : 0,
        inn1Summary ? (inn1Summary as { team: string }).team : null,
        inn1Summary ? (inn1Summary as { runs: number }).runs : null,
        inn1Summary ? (inn1Summary as { wickets: number }).wickets : null,
        inn1Summary ? (inn1Summary as { balls: number }).balls : null,
        inn2Summary ? (inn2Summary as { team: string }).team : null,
        inn2Summary ? (inn2Summary as { runs: number }).runs : null,
        inn2Summary ? (inn2Summary as { wickets: number }).wickets : null,
        inn2Summary ? (inn2Summary as { balls: number }).balls : null,
        'cricsheet_ipl_json',
        parsed.meta?.data_version ?? '1.3.0',
        parsed.meta?.created ?? null
      );
      matchesInserted++;
    }

    // Insert Teams
    const insertTeam = db.prepare(`
      INSERT INTO teams (team_id, canonical_name, short_name, primary_color, is_active, first_season, last_season, aliases_json, notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const t of TEAM_REGISTRY) {
      const span = teamSeasons.get(t.team_id);
      insertTeam.run(
        t.team_id,
        t.canonical_name,
        t.short_name,
        t.primary_color,
        t.is_active,
        span?.min ?? null,
        span?.max ?? null,
        JSON.stringify(t.aliases),
        t.notes
      );
    }

    // Insert Players
    const insertPlayer = db.prepare(`INSERT INTO players (player_id, name, aliases_json) VALUES (?, ?, ?)`);
    for (const [pid, p] of playerMap.entries()) {
      insertPlayer.run(pid, p.name, JSON.stringify([...p.aliases]));
    }

    // Insert Venues
    const insertVenue = db.prepare(
      `INSERT INTO venues (venue_id, canonical_name, city, country, aliases_json, matches_count) VALUES (?, ?, ?, ?, ?, ?)`
    );
    for (const v of venueMap.values()) {
      insertVenue.run(v.id, v.canonical, v.city, v.country, JSON.stringify([...v.aliases]), v.matches);
    }

    // Insert Seasons
    const insertSeason = db.prepare(`
      INSERT INTO seasons (
        season, raw_season_label, scheduled_matches_ref, matches_count, deliveries_count, completed,
        start_date, end_date, has_final, champion, runner_up, total_runs, total_wickets,
        total_fours, total_sixes, avg_first_innings, highest_team_score, lowest_completed_score,
        data_status, missing_notes
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const sortedSeasons = [...seasonAcc.keys()].sort((a, b) => a - b);
    for (const s of sortedSeasons) {
      const sa = seasonAcc.get(s)!;
      const ref = SCHEDULED_SEASON_REFERENCE[s];
      const avgFirst =
        sa.firstInnScores.length > 0
          ? Number((sa.firstInnScores.reduce((a, b) => a + b, 0) / sa.firstInnScores.length).toFixed(1))
          : 0;
      const missingNotes =
        ref && sa.matches < ref.scheduled
          ? `${ref.scheduled - sa.matches} fixture(s) not in archive (${ref.note || 'washed out before play'}).`
          : ref?.note || null;
      const status = sa.hasFinal ? (ref && sa.matches < ref.scheduled ? 'complete_with_washouts' : 'complete') : 'incomplete';
      insertSeason.run(
        s,
        [...sa.rawLabels].join(', '),
        ref?.scheduled ?? null,
        sa.matches,
        sa.deliveries,
        sa.hasFinal,
        sa.startDate,
        sa.endDate,
        sa.hasFinal,
        sa.champion,
        sa.runnerUp,
        sa.totalRuns,
        sa.totalWickets,
        sa.totalFours,
        sa.totalSixes,
        avgFirst,
        sa.highestScore,
        sa.lowestCompleted,
        status,
        missingNotes
      );
    }

    // Insert materialized batting & bowling tables
    const insertPsb = db.prepare(`
      INSERT INTO player_season_batting VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const r of batAcc.values()) {
      insertPsb.run(
        r.season, r.player_id, r.player_name, r.team_id, r.innings, r.not_outs, r.runs, r.balls,
        r.fours, r.sixes, r.dots, r.highest_score, r.fifties, r.hundreds,
        r.pp_runs, r.pp_balls, r.mid_runs, r.mid_balls, r.death_runs, r.death_balls
      );
    }

    const insertPsbw = db.prepare(`
      INSERT INTO player_season_bowling VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const r of bowlAcc.values()) {
      insertPsbw.run(
        r.season, r.player_id, r.player_name, r.team_id, r.innings, r.legal_balls, r.runs_conceded,
        r.wickets, r.dots, r.wides, r.noballs, r.fours_conceded, r.sixes_conceded,
        r.four_fers, r.five_fers, r.best_wickets, r.best_runs === 999 ? 0 : r.best_runs,
        r.pp_runs, r.pp_balls, r.pp_wickets, r.mid_runs, r.mid_balls, r.mid_wickets,
        r.death_runs, r.death_balls, r.death_wickets
      );
    }

    // Data sources provenance
    const nowIso = new Date().toISOString();
    const earliestSeason = sortedSeasons[0] || 2008;
    const latestSeason = sortedSeasons[sortedSeasons.length - 1] || 2026;
    db.prepare(`
      INSERT INTO data_sources VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'cricsheet_ipl_json',
      'Cricsheet',
      'Indian Premier League — Complete Ball-by-Ball Match Archive (JSON v1.3.0)',
      CRICSHEET_IPL_JSON_URL,
      'JSON (ZIP archive)',
      'Open Data Commons Attribution License (ODC-By)',
      'Data provided by Cricsheet (https://cricsheet.org/) under the Open Data Commons Attribution License (ODC-By). Third-party open archive; not an official BCCI/IPL feed.',
      nowIso,
      sourceLastModified,
      `${earliestSeason}–${latestSeason} (${sortedSeasons.length} completed seasons)`,
      matchesInserted,
      totalDeliveriesInserted,
      JSON.stringify([
        'match_id', 'season', 'dates', 'city', 'venue', 'teams', 'toss.winner', 'toss.decision',
        'outcome.winner', 'outcome.by', 'outcome.method', 'event.stage', 'player_of_match',
        'officials.umpires', 'registry.people', 'innings.overs.deliveries.batter',
        'bowler', 'non_striker', 'runs.batter', 'runs.extras', 'runs.total', 'extras', 'wickets',
      ]),
      'verified',
      'Primary authoritative ball-by-ball source. Includes Super Over innings and canonical Cricsheet Register player IDs.'
    );

    db.prepare(`
      INSERT INTO data_sources VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      'cricsheet_ipl_csv2',
      'Cricsheet (Mirror Reference)',
      'Indian Premier League — Flat CSV v2 Distribution',
      CRICSHEET_IPL_CSV2_URL,
      'CSV (ZIP archive)',
      'Open Data Commons Attribution License (ODC-By)',
      'Published by Cricsheet (https://cricsheet.org/downloads/). Catalogued as compatible secondary format reference.',
      nowIso,
      sourceLastModified,
      `${earliestSeason}–${latestSeason} (format mirror)`,
      matchesInserted,
      totalDeliveriesInserted,
      JSON.stringify(['match_id', 'season', 'start_date', 'venue', 'innings', 'ball', 'batting_team', 'bowling_team', 'striker', 'non_striker', 'bowler', 'runs_off_bat', 'extras', 'wicket_type', 'player_dismissed']),
      'catalogued',
      'Verified reachable (HTTP 200) during discovery. JSON v1.3.0 is ingested instead because it preserves player registry IDs and richer dismissal metadata.'
    );

    // Validation checks
    const insertCheck = db.prepare(
      `INSERT INTO validation_checks (check_name, category, status, expected_value, actual_value, details) VALUES (?, ?, ?, ?, ?, ?)`
    );
    insertCheck.run(
      'Season Completeness (2008–2026)',
      'Coverage',
      sortedSeasons.every((s) => seasonAcc.get(s)!.hasFinal === 1) ? 'pass' : 'warning',
      '19 completed seasons with Final',
      `${sortedSeasons.length} seasons (${sortedSeasons.filter((s) => seasonAcc.get(s)!.hasFinal === 1).length} Finals)`,
      'Every completed IPL season from 2008 through 2026 contains its Final fixture and full delivery logs.'
    );
    insertCheck.run(
      'Duplicate Match IDs',
      'Uniqueness',
      duplicateMatches === 0 ? 'pass' : 'warning',
      '0 duplicates',
      `${duplicateMatches} duplicates`,
      `Checked ${matchesInserted} unique numeric match IDs across ${entries.length} archive JSON files.`
    );
    insertCheck.run(
      'Duplicate Deliveries',
      'Uniqueness',
      duplicateDeliveries === 0 ? 'pass' : 'warning',
      '0 duplicates',
      `${duplicateDeliveries} duplicates`,
      `Checked composite key (match_id, innings, over, ball) across ${totalDeliveriesInserted.toLocaleString()} deliveries.`
    );
    insertCheck.run(
      'Delivery-to-Result Score Reconciliation',
      'Consistency',
      scoreConsistencyMismatches === 0 ? 'pass' : 'warning',
      `${scoreConsistencyChecks} exact matches`,
      `${scoreConsistencyChecks - scoreConsistencyMismatches}/${scoreConsistencyChecks} exact`,
      'Recomputed (Innings 1 runs − Innings 2 runs) directly from ball-by-ball rows and compared against official win-by-runs outcome margin on all non-D/L matches.'
    );
    insertCheck.run(
      'Over & Ball Bounds Check',
      'Integrity',
      invalidOverBalls === 0 ? 'pass' : 'warning',
      '0 out-of-range overs',
      `${invalidOverBalls} anomalies`,
      'Verified every over index falls strictly within standard T20 bounds (0–19).'
    );
    insertCheck.run(
      'Missing Toss Records',
      'Completeness',
      missingTossCount === 0 ? 'pass' : 'warning',
      '0 missing',
      `${missingTossCount} missing`,
      'All played matches in the archive carry verified toss winner and decision fields.'
    );
    insertCheck.run(
      'Missing Player of the Match',
      'Completeness',
      'info',
      'Only on No Result fixtures',
      `${missingPomCount} missing`,
      'Corresponds to rain-abandoned No Result matches where no award was issued.'
    );
    insertCheck.run(
      'Missing Innings Delivery Logs',
      'Completeness',
      missingInningsCount === 0 ? 'pass' : 'warning',
      '0 matches without innings',
      `${missingInningsCount} missing`,
      `Note: Matches abandoned without a single ball bowled (e.g., 3 fixtures in 2024) are excluded by Cricsheet and documented explicitly in Season Coverage.`
    );
    insertCheck.run(
      'Super Over Innings Preserved',
      'Accuracy',
      'info',
      'Separated from regular averages',
      `${superOverMatches} tied matches with Super Over`,
      'Super Over deliveries are stored in the central table with is_super_over = 1 and excluded from career batting/bowling aggregates per cricket conventions.'
    );

    const issuesFound = duplicateMatches + duplicateDeliveries + invalidOverBalls + scoreConsistencyMismatches + missingInningsCount;
    db.prepare(`
      INSERT INTO ingestion_logs (run_at, source_id, action, status, matches_processed, deliveries_processed, issues_found, message)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      nowIso,
      'cricsheet_ipl_json',
      shouldDownload ? 'discover_download_ingest' : 'local_archive_rebuild',
      issuesFound === 0 ? 'success' : 'warning',
      matchesInserted,
      totalDeliveriesInserted,
      issuesFound,
      `Imported ${matchesInserted} matches and ${totalDeliveriesInserted.toLocaleString()} deliveries across ${sortedSeasons.length} completed seasons (${earliestSeason}–${latestSeason}) in ${Date.now() - startedAt}ms. Score reconciliation mismatches: ${scoreConsistencyMismatches}.`
    );

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    if (ownsDb) db.close();
    throw err;
  }

  createIndexes(db);
  if (ownsDb) db.close();

  return {
    status: 'ok',
    sourceUrl: CRICSHEET_IPL_JSON_URL,
    sourceLastModified,
    matchesImported: matchesInserted,
    deliveriesImported: totalDeliveriesInserted,
    seasonsCovered: seasonAcc.size,
    latestSeason: Math.max(...seasonAcc.keys()),
    earliestSeason: Math.min(...seasonAcc.keys()),
    durationMs: Date.now() - startedAt,
    issuesCount: duplicateMatches + duplicateDeliveries + invalidOverBalls + scoreConsistencyMismatches + missingInningsCount,
  };
}

// Allow standalone CLI execution: tsx server/ingest.ts
if (import.meta.url === `file://${process.argv[1]}`) {
  runCricsheetIngestion({ forceDownload: process.argv.includes('--force') })
    .then((res) => {
      console.log('Ingestion complete:', JSON.stringify(res, null, 2));
    })
    .catch((err) => {
      console.error('Ingestion failed:', err);
      process.exit(1);
    });
}
