import type { DatabaseSync } from 'node:sqlite';

export interface SeasonFilter {
  seasonFrom: number;
  seasonTo: number;
  team?: string;
}

export function parseSeasonFilter(query: Record<string, unknown>): SeasonFilter {
  const sf = Number(query.seasonFrom);
  const st = Number(query.seasonTo);
  const seasonFrom = Number.isFinite(sf) && sf >= 2008 && sf <= 2030 ? Math.floor(sf) : 2008;
  const seasonTo = Number.isFinite(st) && st >= 2008 && st <= 2030 ? Math.floor(st) : 2026;
  const team = typeof query.team === 'string' && query.team.trim() && query.team !== 'ALL' ? query.team.trim().toUpperCase() : undefined;
  return {
    seasonFrom: Math.min(seasonFrom, seasonTo),
    seasonTo: Math.max(seasonFrom, seasonTo),
    team,
  };
}

export function getMeta(db: DatabaseSync) {
  const seasons = db.prepare(`SELECT season, matches_count, deliveries_count, champion, data_status FROM seasons ORDER BY season`).all();
  const teams = db.prepare(`SELECT team_id, canonical_name, short_name, primary_color, is_active, first_season, last_season FROM teams ORDER BY is_active DESC, canonical_name ASC`).all();
  const venues = db.prepare(`SELECT venue_id, canonical_name, city, country, matches_count FROM venues ORDER BY matches_count DESC`).all();
  const src = db.prepare(`SELECT name, url, license, download_date, source_last_modified, seasons_covered, match_count, delivery_count FROM data_sources WHERE id = 'cricsheet_ipl_json'`).get();
  return { seasons, teams, venues, source: src };
}

export function getOverview(db: DatabaseSync, f: SeasonFilter) {
  const whereMatch: string[] = ['season BETWEEN ? AND ?'];
  const paramsMatch: unknown[] = [f.seasonFrom, f.seasonTo];
  if (f.team) {
    whereMatch.push('(team1_id = ? OR team2_id = ?)');
    paramsMatch.push(f.team, f.team);
  }
  const wm = whereMatch.join(' AND ');

  const matchTotals = db.prepare(`
    SELECT
      COUNT(*) AS total_matches,
      SUM(CASE WHEN result_type = 'winner' THEN 1 ELSE 0 END) AS decided_matches,
      SUM(CASE WHEN result_type = 'tie' THEN 1 ELSE 0 END) AS tied_matches,
      SUM(CASE WHEN result_type = 'no result' THEN 1 ELSE 0 END) AS nr_matches,
      MAX(CASE WHEN inn1_runs IS NOT NULL THEN inn1_runs ELSE 0 END) AS highest_inn1,
      MAX(CASE WHEN inn2_runs IS NOT NULL THEN inn2_runs ELSE 0 END) AS highest_inn2,
      ROUND(AVG(CASE WHEN inn1_balls >= 114 OR inn1_wickets = 10 THEN inn1_runs END), 1) AS avg_first_innings,
      SUM(CASE WHEN toss_winner_id = winner_id THEN 1 ELSE 0 END) AS toss_match_wins
    FROM matches
    WHERE ${wm}
  `).get(...paramsMatch) as Record<string, number | null>;

  const whereDel: string[] = ['season BETWEEN ? AND ?', 'is_super_over = 0'];
  const paramsDel: unknown[] = [f.seasonFrom, f.seasonTo];
  if (f.team) {
    whereDel.push('batting_team_id = ?');
    paramsDel.push(f.team);
  }
  const wd = whereDel.join(' AND ');

  const delTotals = db.prepare(`
    SELECT
      COUNT(*) AS total_deliveries,
      SUM(total_runs) AS total_runs,
      SUM(CASE WHEN is_wicket = 1 AND dismissal_type != 'retired hurt' THEN 1 ELSE 0 END) AS total_wickets,
      SUM(CASE WHEN batter_runs = 4 THEN 1 ELSE 0 END) AS total_fours,
      SUM(CASE WHEN batter_runs = 6 THEN 1 ELSE 0 END) AS total_sixes,
      SUM(CASE WHEN is_legal_ball = 1 THEN 1 ELSE 0 END) AS legal_balls
    FROM deliveries
    WHERE ${wd}
  `).get(...paramsDel) as Record<string, number | null>;

  const seasonTrends = db.prepare(`
    SELECT
      s.season,
      s.matches_count,
      s.deliveries_count,
      s.total_runs,
      s.total_wickets,
      s.total_fours,
      s.total_sixes,
      s.avg_first_innings,
      s.highest_team_score,
      s.champion,
      s.runner_up,
      s.data_status,
      ROUND(s.total_runs * 6.0 / NULLIF((SELECT SUM(legal_balls) FROM match_team_stats m WHERE m.season = s.season), 0), 2) AS run_rate
    FROM seasons s
    WHERE s.season BETWEEN ? AND ?
    ORDER BY s.season
  `).all(f.seasonFrom, f.seasonTo);

  const phaseTrends = db.prepare(`
    SELECT
      season,
      ROUND(SUM(pp_runs) * 6.0 / NULLIF(COUNT(*) * 36, 0), 2) AS pp_rr,
      ROUND(SUM(mid_runs) * 6.0 / NULLIF(COUNT(*) * 54, 0), 2) AS mid_rr,
      ROUND(SUM(death_runs) * 6.0 / NULLIF(COUNT(*) * 30, 0), 2) AS death_rr
    FROM match_team_stats
    WHERE season BETWEEN ? AND ? ${f.team ? 'AND team_id = ?' : ''}
    GROUP BY season
    ORDER BY season
  `).all(...(f.team ? [f.seasonFrom, f.seasonTo, f.team] : [f.seasonFrom, f.seasonTo]));

  const topBatWhere = f.team ? 'season BETWEEN ? AND ? AND team_id = ?' : 'season BETWEEN ? AND ?';
  const topBatParams = f.team ? [f.seasonFrom, f.seasonTo, f.team] : [f.seasonFrom, f.seasonTo];

  const topBatters = db.prepare(`
    SELECT
      player_id,
      MAX(player_name) AS player_name,
      SUM(innings) AS innings,
      SUM(runs) AS runs,
      SUM(balls) AS balls,
      SUM(fours) AS fours,
      SUM(sixes) AS sixes,
      MAX(highest_score) AS highest_score,
      ROUND(SUM(runs) * 1.0 / NULLIF(SUM(innings) - SUM(not_outs), 0), 2) AS average,
      ROUND(SUM(runs) * 100.0 / NULLIF(SUM(balls), 0), 2) AS strike_rate
    FROM player_season_batting
    WHERE ${topBatWhere}
    GROUP BY player_id
    ORDER BY runs DESC
    LIMIT 8
  `).all(...topBatParams);

  const topBowlers = db.prepare(`
    SELECT
      player_id,
      MAX(player_name) AS player_name,
      SUM(innings) AS innings,
      SUM(wickets) AS wickets,
      SUM(legal_balls) AS legal_balls,
      SUM(runs_conceded) AS runs_conceded,
      ROUND(SUM(runs_conceded) * 6.0 / NULLIF(SUM(legal_balls), 0), 2) AS economy,
      ROUND(SUM(runs_conceded) * 1.0 / NULLIF(SUM(wickets), 0), 2) AS average
    FROM player_season_bowling
    WHERE ${topBatWhere}
    GROUP BY player_id
    ORDER BY wickets DESC
    LIMIT 8
  `).all(...topBatParams);

  const champions = db.prepare(`
    SELECT champion, COUNT(*) AS titles, GROUP_CONCAT(season, ', ') AS seasons
    FROM seasons
    WHERE champion IS NOT NULL AND season BETWEEN ? AND ?
    GROUP BY champion
    ORDER BY titles DESC, champion ASC
  `).all(f.seasonFrom, f.seasonTo);

  const latestSeason = db.prepare(`
    SELECT * FROM seasons WHERE season <= ? ORDER BY season DESC LIMIT 1
  `).get(f.seasonTo);

  const highestRecord = db.prepare(`
    SELECT match_id, season, date, venue_canonical, inn1_team_id, inn1_runs, inn1_wickets, inn2_team_id, inn2_runs, inn2_wickets
    FROM matches
    WHERE ${wm}
    ORDER BY MAX(COALESCE(inn1_runs, 0), COALESCE(inn2_runs, 0)) DESC
    LIMIT 1
  `).get(...paramsMatch);

  return {
    summary: {
      total_matches: matchTotals.total_matches || 0,
      decided_matches: matchTotals.decided_matches || 0,
      tied_matches: matchTotals.tied_matches || 0,
      nr_matches: matchTotals.nr_matches || 0,
      total_deliveries: delTotals.total_deliveries || 0,
      total_runs: delTotals.total_runs || 0,
      total_wickets: delTotals.total_wickets || 0,
      total_fours: delTotals.total_fours || 0,
      total_sixes: delTotals.total_sixes || 0,
      run_rate: delTotals.legal_balls ? Number(((delTotals.total_runs || 0) * 6 / delTotals.legal_balls).toFixed(2)) : 0,
      avg_first_innings: matchTotals.avg_first_innings || 0,
      highest_score: Math.max(matchTotals.highest_inn1 || 0, matchTotals.highest_inn2 || 0),
      toss_win_pct: matchTotals.decided_matches ? Number((((matchTotals.toss_match_wins || 0) * 100) / matchTotals.decided_matches).toFixed(1)) : 0,
    },
    latestSeason,
    highestRecord,
    seasonTrends,
    phaseTrends,
    topBatters,
    topBowlers,
    champions,
  };
}

export function getTeams(db: DatabaseSync, f: SeasonFilter) {
  const teams = db.prepare(`SELECT * FROM teams ORDER BY is_active DESC, canonical_name ASC`).all() as Array<Record<string, unknown>>;
  const titlesRows = db.prepare(`SELECT champion, COUNT(*) AS titles FROM seasons WHERE champion IS NOT NULL AND season BETWEEN ? AND ? GROUP BY champion`).all(f.seasonFrom, f.seasonTo) as Array<{ champion: string; titles: number }>;
  const titlesByTeam = new Map(titlesRows.map((r) => [r.champion, r.titles]));

  const finalsRows = db.prepare(`SELECT team1_id, team2_id, winner_id FROM matches WHERE stage = 'Final' AND season BETWEEN ? AND ?`).all(f.seasonFrom, f.seasonTo) as Array<{ team1_id: string; team2_id: string; winner_id: string }>;
  const finalsCount = new Map<string, number>();
  for (const r of finalsRows) {
    finalsCount.set(r.team1_id, (finalsCount.get(r.team1_id) || 0) + 1);
    finalsCount.set(r.team2_id, (finalsCount.get(r.team2_id) || 0) + 1);
  }

  const results = teams.map((t) => {
    const tid = String(t.team_id);
    const stat = db.prepare(`
      SELECT
        COUNT(*) AS matches,
        SUM(CASE WHEN winner_id = ? THEN 1 ELSE 0 END) AS wins,
        SUM(CASE WHEN result_type = 'winner' AND winner_id != ? THEN 1 ELSE 0 END) AS losses,
        SUM(CASE WHEN result_type = 'tie' THEN 1 ELSE 0 END) AS ties,
        SUM(CASE WHEN result_type = 'no result' THEN 1 ELSE 0 END) AS no_results,
        SUM(CASE WHEN winner_id = ? AND inn1_team_id = ? THEN 1 ELSE 0 END) AS wins_bat_first,
        SUM(CASE WHEN inn1_team_id = ? AND result_type = 'winner' THEN 1 ELSE 0 END) AS bat_first_matches,
        SUM(CASE WHEN winner_id = ? AND inn2_team_id = ? THEN 1 ELSE 0 END) AS wins_chasing,
        SUM(CASE WHEN inn2_team_id = ? AND result_type = 'winner' THEN 1 ELSE 0 END) AS chase_matches,
        MAX(CASE WHEN inn1_team_id = ? THEN inn1_runs WHEN inn2_team_id = ? THEN inn2_runs END) AS highest_score
      FROM matches
      WHERE (team1_id = ? OR team2_id = ?) AND season BETWEEN ? AND ?
    `).get(tid, tid, tid, tid, tid, tid, tid, tid, tid, tid, tid, tid, f.seasonFrom, f.seasonTo) as Record<string, number | null>;

    const scoring = db.prepare(`
      SELECT
        ROUND(AVG(runs), 1) AS avg_score,
        ROUND(SUM(runs) * 6.0 / NULLIF(SUM(legal_balls), 0), 2) AS run_rate,
        SUM(fours) AS fours,
        SUM(sixes) AS sixes,
        ROUND(SUM(pp_runs) * 6.0 / NULLIF(COUNT(*) * 36, 0), 2) AS pp_rr,
        ROUND(SUM(death_runs) * 6.0 / NULLIF(COUNT(*) * 30, 0), 2) AS death_rr
      FROM match_team_stats
      WHERE team_id = ? AND season BETWEEN ? AND ?
    `).get(tid, f.seasonFrom, f.seasonTo) as Record<string, number | null>;

    const matches = stat.matches || 0;
    const wins = stat.wins || 0;
    const decided = wins + (stat.losses || 0);
    return {
      team_id: tid,
      canonical_name: t.canonical_name,
      short_name: t.short_name,
      primary_color: t.primary_color,
      is_active: Boolean(t.is_active),
      first_season: t.first_season,
      last_season: t.last_season,
      aliases: JSON.parse(String(t.aliases_json || '[]')),
      notes: t.notes,
      matches,
      wins,
      losses: stat.losses || 0,
      ties: stat.ties || 0,
      no_results: stat.no_results || 0,
      win_pct: decided > 0 ? Number(((wins * 100) / decided).toFixed(1)) : 0,
      titles: titlesByTeam.get(String(t.canonical_name)) || 0,
      finals: finalsCount.get(tid) || 0,
      bat_first_win_pct: stat.bat_first_matches ? Number((((stat.wins_bat_first || 0) * 100) / stat.bat_first_matches).toFixed(1)) : 0,
      chase_win_pct: stat.chase_matches ? Number((((stat.wins_chasing || 0) * 100) / stat.chase_matches).toFixed(1)) : 0,
      highest_score: stat.highest_score || 0,
      avg_score: scoring.avg_score || 0,
      run_rate: scoring.run_rate || 0,
      fours: scoring.fours || 0,
      sixes: scoring.sixes || 0,
      pp_rr: scoring.pp_rr || 0,
      death_rr: scoring.death_rr || 0,
    };
  }).filter((r) => r.matches > 0);

  results.sort((a, b) => b.titles - a.titles || b.win_pct - a.win_pct);
  return results;
}

export function getHeadToHead(db: DatabaseSync, teamA: string, teamB: string, f: SeasonFilter) {
  const matches = db.prepare(`
    SELECT match_id, season, date, stage, venue_canonical, winner_id, winner, result_type, result_method,
           win_by_runs, win_by_wickets, inn1_team_id, inn1_runs, inn1_wickets, inn2_team_id, inn2_runs, inn2_wickets, player_of_match
    FROM matches
    WHERE ((team1_id = ? AND team2_id = ?) OR (team1_id = ? AND team2_id = ?))
      AND season BETWEEN ? AND ?
    ORDER BY date DESC
  `).all(teamA, teamB, teamB, teamA, f.seasonFrom, f.seasonTo) as Array<Record<string, unknown>>;

  let winsA = 0;
  let winsB = 0;
  let ties = 0;
  let nr = 0;
  const bySeason = new Map<number, { season: number; winsA: number; winsB: number }>();

  for (const m of matches) {
    const s = Number(m.season);
    if (!bySeason.has(s)) bySeason.set(s, { season: s, winsA: 0, winsB: 0 });
    if (m.winner_id === teamA) {
      winsA++;
      bySeason.get(s)!.winsA++;
    } else if (m.winner_id === teamB) {
      winsB++;
      bySeason.get(s)!.winsB++;
    } else if (m.result_type === 'tie') ties++;
    else nr++;
  }

  return {
    teamA,
    teamB,
    total: matches.length,
    winsA,
    winsB,
    ties,
    no_results: nr,
    bySeason: [...bySeason.values()].sort((a, b) => a.season - b.season),
    recentMatches: matches.slice(0, 10),
  };
}

export function getBattingLeaderboard(db: DatabaseSync, query: Record<string, unknown>) {
  const f = parseSeasonFilter(query);
  const phase = typeof query.phase === 'string' ? query.phase : 'All';
  const venue = typeof query.venue === 'string' && query.venue !== 'ALL' ? query.venue : undefined;
  const minBalls = Math.max(0, Number(query.minBalls) || 60);
  const sort = typeof query.sort === 'string' ? query.sort : 'runs';
  const limit = Math.min(200, Math.max(10, Number(query.limit) || 50));

  const sortColMap: Record<string, string> = {
    runs: 'runs DESC',
    strike_rate: 'strike_rate DESC',
    average: 'average DESC',
    sixes: 'sixes DESC',
    fours: 'fours DESC',
    boundary_pct: 'boundary_pct DESC',
    dot_pct: 'dot_pct ASC',
  };
  const orderBy = sortColMap[sort] || 'runs DESC';

  let rows: Array<Record<string, unknown>> = [];

  if (venue || (phase !== 'All' && ['Powerplay', 'Middle', 'Death'].includes(phase))) {
    const conds = ['d.season BETWEEN ? AND ?', 'd.is_super_over = 0'];
    const params: unknown[] = [f.seasonFrom, f.seasonTo];
    if (f.team) {
      conds.push('d.batting_team_id = ?');
      params.push(f.team);
    }
    if (phase !== 'All' && ['Powerplay', 'Middle', 'Death'].includes(phase)) {
      conds.push('d.phase = ?');
      params.push(phase);
    }
    if (venue) {
      conds.push('m.venue_canonical = ?');
      params.push(venue);
    }
    const sql = `
      SELECT
        d.batter_id AS player_id,
        MAX(d.batter) AS player_name,
        MAX(d.batting_team_id) AS team_id,
        COUNT(DISTINCT d.match_id) AS innings,
        SUM(d.batter_runs) AS runs,
        SUM(CASE WHEN d.is_wide = 0 THEN 1 ELSE 0 END) AS balls,
        SUM(CASE WHEN d.batter_runs = 4 THEN 1 ELSE 0 END) AS fours,
        SUM(CASE WHEN d.batter_runs = 6 THEN 1 ELSE 0 END) AS sixes,
        SUM(CASE WHEN d.batter_runs = 0 AND d.is_wide = 0 THEN 1 ELSE 0 END) AS dots,
        SUM(CASE WHEN d.player_dismissed_id = d.batter_id AND d.dismissal_type != 'retired hurt' THEN 1 ELSE 0 END) AS outs,
        ROUND(SUM(d.batter_runs) * 1.0 / NULLIF(SUM(CASE WHEN d.player_dismissed_id = d.batter_id AND d.dismissal_type != 'retired hurt' THEN 1 ELSE 0 END), 0), 2) AS average,
        ROUND(SUM(d.batter_runs) * 100.0 / NULLIF(SUM(CASE WHEN d.is_wide = 0 THEN 1 ELSE 0 END), 0), 2) AS strike_rate,
        ROUND((SUM(CASE WHEN d.batter_runs = 4 THEN 4 WHEN d.batter_runs = 6 THEN 6 ELSE 0 END)) * 100.0 / NULLIF(SUM(d.batter_runs), 0), 1) AS boundary_pct,
        ROUND(SUM(CASE WHEN d.batter_runs = 0 AND d.is_wide = 0 THEN 1 ELSE 0 END) * 100.0 / NULLIF(SUM(CASE WHEN d.is_wide = 0 THEN 1 ELSE 0 END), 0), 1) AS dot_pct
      FROM deliveries d
      ${venue ? 'JOIN matches m ON m.match_id = d.match_id' : ''}
      WHERE ${conds.join(' AND ')}
      GROUP BY d.batter_id
      HAVING balls >= ?
      ORDER BY ${orderBy}
      LIMIT ?
    `;
    rows = db.prepare(sql).all(...params, minBalls, limit);
  } else {
    const conds = ['season BETWEEN ? AND ?'];
    const params: unknown[] = [f.seasonFrom, f.seasonTo];
    if (f.team) {
      conds.push('team_id = ?');
      params.push(f.team);
    }
    rows = db.prepare(`
      SELECT
        player_id,
        MAX(player_name) AS player_name,
        GROUP_CONCAT(DISTINCT team_id) AS teams,
        SUM(innings) AS innings,
        SUM(not_outs) AS not_outs,
        SUM(runs) AS runs,
        SUM(balls) AS balls,
        SUM(fours) AS fours,
        SUM(sixes) AS sixes,
        SUM(dots) AS dots,
        MAX(highest_score) AS highest_score,
        SUM(fifties) AS fifties,
        SUM(hundreds) AS hundreds,
        ROUND(SUM(runs) * 1.0 / NULLIF(SUM(innings) - SUM(not_outs), 0), 2) AS average,
        ROUND(SUM(runs) * 100.0 / NULLIF(SUM(balls), 0), 2) AS strike_rate,
        ROUND((SUM(fours) * 4 + SUM(sixes) * 6) * 100.0 / NULLIF(SUM(runs), 0), 1) AS boundary_pct,
        ROUND(SUM(dots) * 100.0 / NULLIF(SUM(balls), 0), 1) AS dot_pct,
        ROUND(SUM(pp_runs) * 100.0 / NULLIF(SUM(pp_balls), 0), 1) AS pp_sr,
        ROUND(SUM(mid_runs) * 100.0 / NULLIF(SUM(mid_balls), 0), 1) AS mid_sr,
        ROUND(SUM(death_runs) * 100.0 / NULLIF(SUM(death_balls), 0), 1) AS death_sr
      FROM player_season_batting
      WHERE ${conds.join(' AND ')}
      GROUP BY player_id
      HAVING balls >= ?
      ORDER BY ${orderBy}
      LIMIT ?
    `).all(...params, minBalls, limit);
  }

  const dismissals = db.prepare(`
    SELECT dismissal_type, COUNT(*) AS count
    FROM deliveries
    WHERE is_wicket = 1 AND is_super_over = 0 AND season BETWEEN ? AND ? ${f.team ? 'AND batting_team_id = ?' : ''}
    GROUP BY dismissal_type
    ORDER BY count DESC
  `).all(...(f.team ? [f.seasonFrom, f.seasonTo, f.team] : [f.seasonFrom, f.seasonTo]));

  return { leaders: rows, dismissals };
}

export function getBowlingLeaderboard(db: DatabaseSync, query: Record<string, unknown>) {
  const f = parseSeasonFilter(query);
  const phase = typeof query.phase === 'string' ? query.phase : 'All';
  const venue = typeof query.venue === 'string' && query.venue !== 'ALL' ? query.venue : undefined;
  const minBalls = Math.max(0, Number(query.minBalls) || 60);
  const sort = typeof query.sort === 'string' ? query.sort : 'wickets';
  const limit = Math.min(200, Math.max(10, Number(query.limit) || 50));

  const sortColMap: Record<string, string> = {
    wickets: 'wickets DESC',
    economy: 'economy ASC',
    average: 'CASE WHEN wickets = 0 THEN 9999 ELSE average END ASC',
    strike_rate: 'CASE WHEN wickets = 0 THEN 9999 ELSE strike_rate END ASC',
    dot_pct: 'dot_pct DESC',
  };
  const orderBy = sortColMap[sort] || 'wickets DESC';

  let rows: Array<Record<string, unknown>> = [];
  if (venue || (phase !== 'All' && ['Powerplay', 'Middle', 'Death'].includes(phase))) {
    const conds = ['d.season BETWEEN ? AND ?', 'd.is_super_over = 0'];
    const params: unknown[] = [f.seasonFrom, f.seasonTo];
    if (f.team) {
      conds.push('d.bowling_team_id = ?');
      params.push(f.team);
    }
    if (phase !== 'All' && ['Powerplay', 'Middle', 'Death'].includes(phase)) {
      conds.push('d.phase = ?');
      params.push(phase);
    }
    if (venue) {
      conds.push('m.venue_canonical = ?');
      params.push(venue);
    }
    rows = db.prepare(`
      SELECT
        d.bowler_id AS player_id,
        MAX(d.bowler) AS player_name,
        GROUP_CONCAT(DISTINCT d.bowling_team_id) AS teams,
        COUNT(DISTINCT d.match_id) AS innings,
        SUM(d.is_legal_ball) AS legal_balls,
        SUM(CASE WHEN d.is_bye = 0 AND d.is_legbye = 0 AND d.is_penalty = 0 THEN d.total_runs ELSE 0 END) AS runs_conceded,
        SUM(d.is_bowler_wicket) AS wickets,
        SUM(CASE WHEN d.is_legal_ball = 1 AND d.is_bye = 0 AND d.is_legbye = 0 AND d.total_runs = 0 THEN 1 ELSE 0 END) AS dots,
        SUM(d.is_wide) AS wides,
        SUM(d.is_noball) AS noballs,
        ROUND(SUM(CASE WHEN d.is_bye = 0 AND d.is_legbye = 0 AND d.is_penalty = 0 THEN d.total_runs ELSE 0 END) * 6.0 / NULLIF(SUM(d.is_legal_ball), 0), 2) AS economy,
        ROUND(SUM(CASE WHEN d.is_bye = 0 AND d.is_legbye = 0 AND d.is_penalty = 0 THEN d.total_runs ELSE 0 END) * 1.0 / NULLIF(SUM(d.is_bowler_wicket), 0), 2) AS average,
        ROUND(SUM(d.is_legal_ball) * 1.0 / NULLIF(SUM(d.is_bowler_wicket), 0), 2) AS strike_rate,
        ROUND(SUM(CASE WHEN d.is_legal_ball = 1 AND d.is_bye = 0 AND d.is_legbye = 0 AND d.total_runs = 0 THEN 1 ELSE 0 END) * 100.0 / NULLIF(SUM(d.is_legal_ball), 0), 1) AS dot_pct
      FROM deliveries d
      ${venue ? 'JOIN matches m ON m.match_id = d.match_id' : ''}
      WHERE ${conds.join(' AND ')}
      GROUP BY d.bowler_id
      HAVING legal_balls >= ?
      ORDER BY ${orderBy}
      LIMIT ?
    `).all(...params, minBalls, limit);
  } else {
    const conds = ['season BETWEEN ? AND ?'];
    const params: unknown[] = [f.seasonFrom, f.seasonTo];
    if (f.team) {
      conds.push('team_id = ?');
      params.push(f.team);
    }
    rows = db.prepare(`
      SELECT
        player_id,
        MAX(player_name) AS player_name,
        GROUP_CONCAT(DISTINCT team_id) AS teams,
        SUM(innings) AS innings,
        SUM(legal_balls) AS legal_balls,
        SUM(runs_conceded) AS runs_conceded,
        SUM(wickets) AS wickets,
        SUM(dots) AS dots,
        SUM(wides) AS wides,
        SUM(noballs) AS noballs,
        SUM(four_fers) AS four_fers,
        SUM(five_fers) AS five_fers,
        ROUND(SUM(runs_conceded) * 6.0 / NULLIF(SUM(legal_balls), 0), 2) AS economy,
        ROUND(SUM(runs_conceded) * 1.0 / NULLIF(SUM(wickets), 0), 2) AS average,
        ROUND(SUM(legal_balls) * 1.0 / NULLIF(SUM(wickets), 0), 2) AS strike_rate,
        ROUND(SUM(dots) * 100.0 / NULLIF(SUM(legal_balls), 0), 1) AS dot_pct,
        ROUND(SUM(pp_runs) * 6.0 / NULLIF(SUM(pp_balls), 0), 2) AS pp_econ,
        ROUND(SUM(mid_runs) * 6.0 / NULLIF(SUM(mid_balls), 0), 2) AS mid_econ,
        ROUND(SUM(death_runs) * 6.0 / NULLIF(SUM(death_balls), 0), 2) AS death_econ
      FROM player_season_bowling
      WHERE ${conds.join(' AND ')}
      GROUP BY player_id
      HAVING legal_balls >= ?
      ORDER BY ${orderBy}
      LIMIT ?
    `).all(...params, minBalls, limit);
  }

  const extras = db.prepare(`
    SELECT
      SUM(is_wide) AS wides,
      SUM(is_noball) AS noballs,
      SUM(is_bye) AS byes,
      SUM(is_legbye) AS legbyes,
      SUM(is_penalty) AS penalties
    FROM deliveries
    WHERE is_super_over = 0 AND season BETWEEN ? AND ? ${f.team ? 'AND bowling_team_id = ?' : ''}
  `).get(...(f.team ? [f.seasonFrom, f.seasonTo, f.team] : [f.seasonFrom, f.seasonTo]));

  const wicketKinds = db.prepare(`
    SELECT dismissal_type, COUNT(*) AS count
    FROM deliveries
    WHERE is_bowler_wicket = 1 AND is_super_over = 0 AND season BETWEEN ? AND ? ${f.team ? 'AND bowling_team_id = ?' : ''}
    GROUP BY dismissal_type
    ORDER BY count DESC
  `).all(...(f.team ? [f.seasonFrom, f.seasonTo, f.team] : [f.seasonFrom, f.seasonTo]));

  return { leaders: rows, extras, wicketKinds };
}

export function getPlayerDirectory(db: DatabaseSync, search: string, limit = 50) {
  const q = `%${search.trim().toLowerCase()}%`;
  return db.prepare(`
    SELECT
      p.player_id,
      p.name,
      COALESCE(b.runs, 0) AS runs,
      COALESCE(b.bat_inns, 0) AS bat_inns,
      COALESCE(b.sr, 0) AS sr,
      COALESCE(bw.wickets, 0) AS wickets,
      COALESCE(bw.bowl_inns, 0) AS bowl_inns,
      COALESCE(bw.econ, 0) AS econ,
      COALESCE(b.last_team, bw.last_team) AS last_team,
      COALESCE(b.first_season, bw.first_season) AS first_season,
      COALESCE(b.last_season, bw.last_season) AS last_season
    FROM players p
    LEFT JOIN (
      SELECT player_id, SUM(runs) AS runs, SUM(innings) AS bat_inns,
             ROUND(SUM(runs) * 100.0 / NULLIF(SUM(balls), 0), 1) AS sr,
             MAX(team_id) AS last_team, MIN(season) AS first_season, MAX(season) AS last_season
      FROM player_season_batting GROUP BY player_id
    ) b ON b.player_id = p.player_id
    LEFT JOIN (
      SELECT player_id, SUM(wickets) AS wickets, SUM(innings) AS bowl_inns,
             ROUND(SUM(runs_conceded) * 6.0 / NULLIF(SUM(legal_balls), 0), 2) AS econ,
             MAX(team_id) AS last_team, MIN(season) AS first_season, MAX(season) AS last_season
      FROM player_season_bowling GROUP BY player_id
    ) bw ON bw.player_id = p.player_id
    WHERE (b.runs > 0 OR bw.wickets > 0 OR b.bat_inns > 0)
      ${search.trim() ? 'AND LOWER(p.name) LIKE ?' : ''}
    ORDER BY (COALESCE(b.runs, 0) + COALESCE(bw.wickets, 0) * 28) DESC
    LIMIT ?
  `).all(...(search.trim() ? [q, limit] : [limit]));
}

export function getPlayerProfile(db: DatabaseSync, playerId: string) {
  const player = db.prepare(`SELECT * FROM players WHERE player_id = ?`).get(playerId) as Record<string, unknown> | undefined;
  if (!player) return null;

  const batting = db.prepare(`
    SELECT
      SUM(innings) AS innings, SUM(not_outs) AS not_outs, SUM(runs) AS runs, SUM(balls) AS balls,
      SUM(fours) AS fours, SUM(sixes) AS sixes, SUM(dots) AS dots, MAX(highest_score) AS highest_score,
      SUM(fifties) AS fifties, SUM(hundreds) AS hundreds,
      ROUND(SUM(runs) * 1.0 / NULLIF(SUM(innings) - SUM(not_outs), 0), 2) AS average,
      ROUND(SUM(runs) * 100.0 / NULLIF(SUM(balls), 0), 2) AS strike_rate,
      SUM(pp_runs) AS pp_runs, SUM(pp_balls) AS pp_balls,
      SUM(mid_runs) AS mid_runs, SUM(mid_balls) AS mid_balls,
      SUM(death_runs) AS death_runs, SUM(death_balls) AS death_balls,
      GROUP_CONCAT(DISTINCT team_id) AS teams
    FROM player_season_batting WHERE player_id = ?
  `).get(playerId);

  const bowling = db.prepare(`
    SELECT
      SUM(innings) AS innings, SUM(legal_balls) AS legal_balls, SUM(runs_conceded) AS runs_conceded,
      SUM(wickets) AS wickets, SUM(dots) AS dots, SUM(four_fers) AS four_fers, SUM(five_fers) AS five_fers,
      ROUND(SUM(runs_conceded) * 6.0 / NULLIF(SUM(legal_balls), 0), 2) AS economy,
      ROUND(SUM(runs_conceded) * 1.0 / NULLIF(SUM(wickets), 0), 2) AS average,
      ROUND(SUM(legal_balls) * 1.0 / NULLIF(SUM(wickets), 0), 2) AS strike_rate,
      SUM(pp_runs) AS pp_runs, SUM(pp_balls) AS pp_balls, SUM(pp_wickets) AS pp_wickets,
      SUM(mid_runs) AS mid_runs, SUM(mid_balls) AS mid_balls, SUM(mid_wickets) AS mid_wickets,
      SUM(death_runs) AS death_runs, SUM(death_balls) AS death_balls, SUM(death_wickets) AS death_wickets,
      GROUP_CONCAT(DISTINCT team_id) AS teams
    FROM player_season_bowling WHERE player_id = ?
  `).get(playerId);

  const battingBySeason = db.prepare(`
    SELECT season, GROUP_CONCAT(DISTINCT team_id) AS team_id, SUM(innings) AS innings,
           SUM(runs) AS runs, SUM(balls) AS balls, SUM(fours) AS fours, SUM(sixes) AS sixes,
           MAX(highest_score) AS highest_score, SUM(fifties) AS fifties, SUM(hundreds) AS hundreds,
           ROUND(SUM(runs) * 100.0 / NULLIF(SUM(balls), 0), 2) AS strike_rate
    FROM player_season_batting WHERE player_id = ?
    GROUP BY season ORDER BY season
  `).all(playerId);

  const bowlingBySeason = db.prepare(`
    SELECT season, GROUP_CONCAT(DISTINCT team_id) AS team_id, SUM(innings) AS innings,
           SUM(wickets) AS wickets, SUM(legal_balls) AS legal_balls, SUM(runs_conceded) AS runs_conceded,
           ROUND(SUM(runs_conceded) * 6.0 / NULLIF(SUM(legal_balls), 0), 2) AS economy
    FROM player_season_bowling WHERE player_id = ?
    GROUP BY season ORDER BY season
  `).all(playerId);

  const vsOpponents = db.prepare(`
    SELECT bowling_team_id AS opponent, COUNT(DISTINCT match_id) AS matches,
           SUM(batter_runs) AS runs, SUM(CASE WHEN is_wide = 0 THEN 1 ELSE 0 END) AS balls,
           ROUND(SUM(batter_runs) * 100.0 / NULLIF(SUM(CASE WHEN is_wide = 0 THEN 1 ELSE 0 END), 0), 1) AS strike_rate
    FROM deliveries WHERE batter_id = ? AND is_super_over = 0
    GROUP BY bowling_team_id ORDER BY runs DESC LIMIT 10
  `).all(playerId);

  const topBowlerVictims = db.prepare(`
    SELECT batter AS victim, COUNT(*) AS dismissals,
           SUM(batter_runs) AS runs_conceded,
           SUM(CASE WHEN is_wide = 0 THEN 1 ELSE 0 END) AS balls
    FROM deliveries
    WHERE bowler_id = ? AND is_bowler_wicket = 1 AND is_super_over = 0
    GROUP BY batter_id ORDER BY dismissals DESC, runs_conceded ASC LIMIT 8
  `).all(playerId);

  const nemesisBowlers = db.prepare(`
    SELECT bowler, SUM(CASE WHEN is_bowler_wicket = 1 AND player_dismissed_id = ? THEN 1 ELSE 0 END) AS dismissals,
           SUM(batter_runs) AS runs, SUM(CASE WHEN is_wide = 0 THEN 1 ELSE 0 END) AS balls
    FROM deliveries
    WHERE batter_id = ? AND is_super_over = 0
    GROUP BY bowler_id HAVING dismissals >= 3 ORDER BY dismissals DESC, balls ASC LIMIT 8
  `).all(playerId, playerId);

  const pom = db.prepare(`SELECT COUNT(*) AS count FROM matches WHERE player_of_match_id = ?`).get(playerId) as { count: number };

  return {
    player_id: player.player_id,
    name: player.name,
    aliases: JSON.parse(String(player.aliases_json || '[]')),
    pom_awards: pom.count || 0,
    batting,
    bowling,
    battingBySeason,
    bowlingBySeason,
    vsOpponents,
    topBowlerVictims,
    nemesisBowlers,
  };
}

export function getMatchup(db: DatabaseSync, playerA: string, playerB: string) {
  const aBatVsB = db.prepare(`
    SELECT COUNT(*) AS balls,
           SUM(batter_runs) AS runs,
           SUM(CASE WHEN batter_runs = 4 THEN 1 ELSE 0 END) AS fours,
           SUM(CASE WHEN batter_runs = 6 THEN 1 ELSE 0 END) AS sixes,
           SUM(CASE WHEN batter_runs = 0 AND is_wide = 0 THEN 1 ELSE 0 END) AS dots,
           SUM(CASE WHEN is_bowler_wicket = 1 AND player_dismissed_id = ? THEN 1 ELSE 0 END) AS dismissals,
           ROUND(SUM(batter_runs) * 100.0 / NULLIF(SUM(CASE WHEN is_wide = 0 THEN 1 ELSE 0 END), 0), 1) AS sr
    FROM deliveries WHERE batter_id = ? AND bowler_id = ? AND is_super_over = 0
  `).get(playerA, playerA, playerB);

  const bBatVsA = db.prepare(`
    SELECT COUNT(*) AS balls,
           SUM(batter_runs) AS runs,
           SUM(CASE WHEN batter_runs = 4 THEN 1 ELSE 0 END) AS fours,
           SUM(CASE WHEN batter_runs = 6 THEN 1 ELSE 0 END) AS sixes,
           SUM(CASE WHEN batter_runs = 0 AND is_wide = 0 THEN 1 ELSE 0 END) AS dots,
           SUM(CASE WHEN is_bowler_wicket = 1 AND player_dismissed_id = ? THEN 1 ELSE 0 END) AS dismissals,
           ROUND(SUM(batter_runs) * 100.0 / NULLIF(SUM(CASE WHEN is_wide = 0 THEN 1 ELSE 0 END), 0), 1) AS sr
    FROM deliveries WHERE batter_id = ? AND bowler_id = ? AND is_super_over = 0
  `).get(playerB, playerB, playerA);

  return {
    playerA: getPlayerProfile(db, playerA),
    playerB: getPlayerProfile(db, playerB),
    aBatVsB,
    bBatVsA,
  };
}

export function getVenues(db: DatabaseSync, f: SeasonFilter) {
  const rows = db.prepare(`
    SELECT
      v.venue_id,
      v.canonical_name,
      v.city,
      v.country,
      v.aliases_json,
      COUNT(m.match_id) AS matches,
      SUM(CASE WHEN m.result_type = 'winner' THEN 1 ELSE 0 END) AS decided,
      ROUND(AVG(CASE WHEN m.inn1_balls >= 114 OR m.inn1_wickets = 10 THEN m.inn1_runs END), 1) AS avg_first_innings,
      ROUND(AVG(CASE WHEN m.inn2_runs IS NOT NULL AND m.result_type = 'winner' THEN m.inn2_runs END), 1) AS avg_second_innings,
      MAX(CASE WHEN COALESCE(m.inn1_runs, 0) >= COALESCE(m.inn2_runs, 0) THEN m.inn1_runs ELSE m.inn2_runs END) AS highest_score,
      SUM(CASE WHEN m.result_type = 'winner' AND m.winner_id = m.inn1_team_id THEN 1 ELSE 0 END) AS bat_first_wins,
      SUM(CASE WHEN m.result_type = 'winner' AND m.winner_id = m.inn2_team_id THEN 1 ELSE 0 END) AS chase_wins,
      SUM(CASE WHEN m.toss_decision = 'field' THEN 1 ELSE 0 END) AS toss_field_count
    FROM venues v
    JOIN matches m ON m.venue_id = v.venue_id
    WHERE m.season BETWEEN ? AND ?
    GROUP BY v.venue_id
    ORDER BY matches DESC
  `).all(f.seasonFrom, f.seasonTo) as Array<Record<string, unknown>>;

  return rows.map((r) => {
    const decided = Number(r.decided) || 0;
    const matches = Number(r.matches) || 0;
    return {
      ...r,
      aliases: JSON.parse(String(r.aliases_json || '[]')),
      bat_first_win_pct: decided > 0 ? Number(((Number(r.bat_first_wins) * 100) / decided).toFixed(1)) : 0,
      chase_win_pct: decided > 0 ? Number(((Number(r.chase_wins) * 100) / decided).toFixed(1)) : 0,
      toss_field_pct: matches > 0 ? Number(((Number(r.toss_field_count) * 100) / matches).toFixed(1)) : 0,
    };
  });
}

export function getTossAnalytics(db: DatabaseSync, f: SeasonFilter) {
  const conds = ['season BETWEEN ? AND ?'];
  const params: unknown[] = [f.seasonFrom, f.seasonTo];
  if (f.team) {
    conds.push('toss_winner_id = ?');
    params.push(f.team);
  }
  const where = conds.join(' AND ');

  const overall = db.prepare(`
    SELECT
      COUNT(*) AS total_matches,
      SUM(CASE WHEN toss_decision = 'field' THEN 1 ELSE 0 END) AS field_first,
      SUM(CASE WHEN toss_decision = 'bat' THEN 1 ELSE 0 END) AS bat_first,
      SUM(CASE WHEN result_type = 'winner' THEN 1 ELSE 0 END) AS decided,
      SUM(CASE WHEN result_type = 'winner' AND toss_winner_id = winner_id THEN 1 ELSE 0 END) AS toss_won_match,
      SUM(CASE WHEN result_type = 'winner' AND toss_decision = 'field' AND toss_winner_id = winner_id THEN 1 ELSE 0 END) AS field_decision_wins,
      SUM(CASE WHEN result_type = 'winner' AND toss_decision = 'field' THEN 1 ELSE 0 END) AS field_decision_decided,
      SUM(CASE WHEN result_type = 'winner' AND toss_decision = 'bat' AND toss_winner_id = winner_id THEN 1 ELSE 0 END) AS bat_decision_wins,
      SUM(CASE WHEN result_type = 'winner' AND toss_decision = 'bat' THEN 1 ELSE 0 END) AS bat_decision_decided,
      SUM(CASE WHEN result_type = 'winner' AND winner_id = inn2_team_id THEN 1 ELSE 0 END) AS chasing_wins_all,
      SUM(CASE WHEN result_type = 'winner' AND winner_id = inn1_team_id THEN 1 ELSE 0 END) AS defending_wins_all
    FROM matches WHERE ${where}
  `).get(...params) as Record<string, number>;

  const bySeason = db.prepare(`
    SELECT
      season,
      COUNT(*) AS matches,
      ROUND(SUM(CASE WHEN toss_decision = 'field' THEN 1 ELSE 0 END) * 100.0 / COUNT(*), 1) AS field_pct,
      ROUND(SUM(CASE WHEN result_type = 'winner' AND toss_winner_id = winner_id THEN 1 ELSE 0 END) * 100.0 / NULLIF(SUM(CASE WHEN result_type = 'winner' THEN 1 ELSE 0 END), 0), 1) AS toss_win_pct,
      ROUND(SUM(CASE WHEN result_type = 'winner' AND winner_id = inn2_team_id THEN 1 ELSE 0 END) * 100.0 / NULLIF(SUM(CASE WHEN result_type = 'winner' THEN 1 ELSE 0 END), 0), 1) AS chase_win_pct
    FROM matches WHERE ${where}
    GROUP BY season ORDER BY season
  `).all(...params);

  const byTeam = db.prepare(`
    SELECT
      toss_winner_id AS team_id,
      MAX(toss_winner) AS team_name,
      COUNT(*) AS tosses_won,
      ROUND(SUM(CASE WHEN toss_decision = 'field' THEN 1 ELSE 0 END) * 100.0 / COUNT(*), 1) AS field_pct,
      ROUND(SUM(CASE WHEN result_type = 'winner' AND toss_winner_id = winner_id THEN 1 ELSE 0 END) * 100.0 / NULLIF(SUM(CASE WHEN result_type = 'winner' THEN 1 ELSE 0 END), 0), 1) AS win_pct_after_toss
    FROM matches
    WHERE season BETWEEN ? AND ? AND toss_winner_id IS NOT NULL
    GROUP BY toss_winner_id
    ORDER BY tosses_won DESC
  `).all(f.seasonFrom, f.seasonTo);

  return { overall, bySeason, byTeam };
}

export function getMatchesList(db: DatabaseSync, query: Record<string, unknown>) {
  const f = parseSeasonFilter(query);
  const stage = typeof query.stage === 'string' && query.stage !== 'ALL' ? query.stage : undefined;
  const venue = typeof query.venue === 'string' && query.venue !== 'ALL' ? query.venue : undefined;
  const search = typeof query.search === 'string' ? query.search.trim().toLowerCase() : '';
  const page = Math.max(1, Number(query.page) || 1);
  const pageSize = Math.min(100, Math.max(10, Number(query.pageSize) || 25));

  const conds = ['season BETWEEN ? AND ?'];
  const params: unknown[] = [f.seasonFrom, f.seasonTo];
  if (f.team) {
    conds.push('(team1_id = ? OR team2_id = ?)');
    params.push(f.team, f.team);
  }
  if (stage) {
    conds.push(stage === 'Playoffs' ? "stage != 'League'" : 'stage = ?');
    if (stage !== 'Playoffs') params.push(stage);
  }
  if (venue) {
    conds.push('venue_canonical = ?');
    params.push(venue);
  }
  if (search) {
    conds.push('(LOWER(team1_canonical) LIKE ? OR LOWER(team2_canonical) LIKE ? OR LOWER(venue_canonical) LIKE ? OR LOWER(COALESCE(player_of_match, "")) LIKE ? OR CAST(match_id AS TEXT) LIKE ?)');
    const like = `%${search}%`;
    params.push(like, like, like, like, like);
  }
  const where = conds.join(' AND ');
  const totalRow = db.prepare(`SELECT COUNT(*) AS cnt FROM matches WHERE ${where}`).get(...params) as { cnt: number };
  const items = db.prepare(`
    SELECT match_id, season, date, stage, city, venue_canonical,
           team1_id, team1_canonical, team2_id, team2_canonical,
           toss_winner, toss_decision, winner_id, winner, result_type, result_method,
           win_by_runs, win_by_wickets, player_of_match, is_super_over,
           inn1_team_id, inn1_runs, inn1_wickets, inn1_balls,
           inn2_team_id, inn2_runs, inn2_wickets, inn2_balls
    FROM matches
    WHERE ${where}
    ORDER BY date DESC, match_id DESC
    LIMIT ? OFFSET ?
  `).all(...params, pageSize, (page - 1) * pageSize);

  return { total: totalRow.cnt, page, pageSize, items };
}

export function getMatchDetail(db: DatabaseSync, matchId: number) {
  const match = db.prepare(`SELECT * FROM matches WHERE match_id = ?`).get(matchId);
  if (!match) return null;

  const overSummary = db.prepare(`
    SELECT
      innings, is_super_over, batting_team_id, over_num + 1 AS over_display,
      SUM(total_runs) AS runs,
      SUM(CASE WHEN is_wicket = 1 AND dismissal_type != 'retired hurt' THEN 1 ELSE 0 END) AS wickets,
      SUM(CASE WHEN batter_runs = 4 THEN 1 ELSE 0 END) AS fours,
      SUM(CASE WHEN batter_runs = 6 THEN 1 ELSE 0 END) AS sixes
    FROM deliveries
    WHERE match_id = ?
    GROUP BY innings, over_num
    ORDER BY innings, over_num
  `).all(matchId);

  const battingCard = db.prepare(`
    SELECT
      innings, batting_team_id, batter_id, batter,
      SUM(batter_runs) AS runs,
      SUM(CASE WHEN is_wide = 0 THEN 1 ELSE 0 END) AS balls,
      SUM(CASE WHEN batter_runs = 4 THEN 1 ELSE 0 END) AS fours,
      SUM(CASE WHEN batter_runs = 6 THEN 1 ELSE 0 END) AS sixes,
      ROUND(SUM(batter_runs) * 100.0 / NULLIF(SUM(CASE WHEN is_wide = 0 THEN 1 ELSE 0 END), 0), 1) AS sr,
      MAX(CASE WHEN player_dismissed_id = batter_id THEN dismissal_type || COALESCE(' (' || bowler || ')', '') END) AS dismissal
    FROM deliveries
    WHERE match_id = ? AND is_super_over = 0
    GROUP BY innings, batter_id
    ORDER BY innings, MIN(id)
  `).all(matchId);

  const bowlingCard = db.prepare(`
    SELECT
      innings, bowling_team_id, bowler_id, bowler,
      SUM(is_legal_ball) AS legal_balls,
      SUM(CASE WHEN is_bye = 0 AND is_legbye = 0 AND is_penalty = 0 THEN total_runs ELSE 0 END) AS runs_conceded,
      SUM(is_bowler_wicket) AS wickets,
      SUM(CASE WHEN is_legal_ball = 1 AND total_runs = 0 THEN 1 ELSE 0 END) AS dots,
      ROUND(SUM(CASE WHEN is_bye = 0 AND is_legbye = 0 AND is_penalty = 0 THEN total_runs ELSE 0 END) * 6.0 / NULLIF(SUM(is_legal_ball), 0), 2) AS economy
    FROM deliveries
    WHERE match_id = ? AND is_super_over = 0
    GROUP BY innings, bowler_id
    ORDER BY innings, MIN(id)
  `).all(matchId);

  const deliveriesSample = db.prepare(`
    SELECT innings, is_super_over, over_num, ball_num, batting_team_id, batter, bowler,
           batter_runs, extra_runs, total_runs, extra_type, is_wicket, dismissal_type, player_dismissed
    FROM deliveries
    WHERE match_id = ?
    ORDER BY innings, over_num, ball_num
  `).all(matchId);

  return { match, overSummary, battingCard, bowlingCard, deliveries: deliveriesSample };
}

export function getAdvancedAnalytics(db: DatabaseSync, f: SeasonFilter) {
  // Run rate by over across three IPL eras
  const overProfile = db.prepare(`
    SELECT
      over_num + 1 AS over_display,
      ROUND(SUM(CASE WHEN season BETWEEN 2008 AND 2013 THEN total_runs ELSE 0 END) * 6.0 / NULLIF(SUM(CASE WHEN season BETWEEN 2008 AND 2013 AND is_legal_ball = 1 THEN 1 ELSE 0 END), 0), 2) AS era_2008_2013,
      ROUND(SUM(CASE WHEN season BETWEEN 2014 AND 2021 THEN total_runs ELSE 0 END) * 6.0 / NULLIF(SUM(CASE WHEN season BETWEEN 2014 AND 2021 AND is_legal_ball = 1 THEN 1 ELSE 0 END), 0), 2) AS era_2014_2021,
      ROUND(SUM(CASE WHEN season BETWEEN 2022 AND 2026 THEN total_runs ELSE 0 END) * 6.0 / NULLIF(SUM(CASE WHEN season BETWEEN 2022 AND 2026 AND is_legal_ball = 1 THEN 1 ELSE 0 END), 0), 2) AS era_2022_2026,
      ROUND(SUM(CASE WHEN season BETWEEN ? AND ? THEN is_wicket ELSE 0 END) * 100.0 / NULLIF(SUM(CASE WHEN season BETWEEN ? AND ? AND is_legal_ball = 1 THEN 1 ELSE 0 END), 0), 2) AS wicket_pct
    FROM deliveries
    WHERE is_super_over = 0
    GROUP BY over_num
    ORDER BY over_num
  `).all(f.seasonFrom, f.seasonTo, f.seasonFrom, f.seasonTo);

  const phaseComparison = db.prepare(`
    SELECT
      phase,
      COUNT(*) AS deliveries,
      SUM(total_runs) AS runs,
      SUM(is_wicket) AS wickets,
      SUM(CASE WHEN batter_runs = 4 THEN 1 ELSE 0 END) AS fours,
      SUM(CASE WHEN batter_runs = 6 THEN 1 ELSE 0 END) AS sixes,
      ROUND(SUM(total_runs) * 6.0 / NULLIF(SUM(is_legal_ball), 0), 2) AS run_rate,
      ROUND(SUM(CASE WHEN is_legal_ball = 1 AND total_runs = 0 THEN 1 ELSE 0 END) * 100.0 / NULLIF(SUM(is_legal_ball), 0), 1) AS dot_pct,
      ROUND(SUM(CASE WHEN batter_runs IN (4, 6) THEN 1 ELSE 0 END) * 100.0 / NULLIF(SUM(is_legal_ball), 0), 1) AS boundary_ball_pct
    FROM deliveries
    WHERE is_super_over = 0 AND season BETWEEN ? AND ?
    GROUP BY phase
    ORDER BY CASE phase WHEN 'Powerplay' THEN 1 WHEN 'Middle' THEN 2 ELSE 3 END
  `).all(f.seasonFrom, f.seasonTo);

  const topRivalries = db.prepare(`
    SELECT
      batter,
      bowler,
      SUM(is_bowler_wicket) AS dismissals,
      SUM(batter_runs) AS runs,
      SUM(CASE WHEN is_wide = 0 THEN 1 ELSE 0 END) AS balls,
      ROUND(SUM(batter_runs) * 100.0 / NULLIF(SUM(CASE WHEN is_wide = 0 THEN 1 ELSE 0 END), 0), 1) AS sr
    FROM deliveries
    WHERE is_super_over = 0 AND season BETWEEN ? AND ?
    GROUP BY batter_id, bowler_id
    HAVING dismissals >= 5
    ORDER BY dismissals DESC, balls ASC
    LIMIT 18
  `).all(f.seasonFrom, f.seasonTo);

  const boundaryVsDot = db.prepare(`
    SELECT
      team_id,
      COUNT(*) AS innings,
      ROUND(SUM(runs) * 6.0 / NULLIF(SUM(legal_balls), 0), 2) AS run_rate,
      ROUND(SUM(dots) * 100.0 / NULLIF(SUM(legal_balls), 0), 1) AS dot_pct,
      ROUND((SUM(fours) * 4 + SUM(sixes) * 6) * 100.0 / NULLIF(SUM(runs), 0), 1) AS boundary_run_pct
    FROM match_team_stats
    WHERE season BETWEEN ? AND ?
    GROUP BY team_id
    ORDER BY run_rate DESC
  `).all(f.seasonFrom, f.seasonTo);

  return { overProfile, phaseComparison, topRivalries, boundaryVsDot };
}

export function runCustomBuilderQuery(db: DatabaseSync, body: Record<string, unknown>) {
  const dimension = String(body.dimension || 'season');
  const metric = String(body.metric || 'runs');
  const f = parseSeasonFilter(body);
  const phase = typeof body.phase === 'string' && body.phase !== 'All' ? body.phase : undefined;
  const venue = typeof body.venue === 'string' && body.venue !== 'ALL' ? body.venue : undefined;
  const limit = Math.min(50, Math.max(5, Number(body.limit) || 15));

  const dimSql: Record<string, { expr: string; label: string; joinMatch?: boolean }> = {
    season: { expr: 'd.season', label: 'Season' },
    team: { expr: 'd.batting_team_id', label: 'Batting Team' },
    bowling_team: { expr: 'd.bowling_team_id', label: 'Bowling Team' },
    phase: { expr: 'd.phase', label: 'Innings Phase' },
    over_num: { expr: '(d.over_num + 1)', label: 'Over Number' },
    batter: { expr: 'd.batter', label: 'Batter' },
    bowler: { expr: 'd.bowler', label: 'Bowler' },
    venue: { expr: 'm.venue_canonical', label: 'Venue', joinMatch: true },
    dismissal_type: { expr: 'd.dismissal_type', label: 'Dismissal Type' },
    toss_decision: { expr: 'm.toss_decision', label: 'Toss Decision', joinMatch: true },
  };

  const metricSql: Record<string, { expr: string; label: string; order: string }> = {
    runs: { expr: 'SUM(d.total_runs)', label: 'Total Runs', order: 'DESC' },
    batter_runs: { expr: 'SUM(d.batter_runs)', label: 'Batter Runs', order: 'DESC' },
    wickets: { expr: 'SUM(d.is_wicket)', label: 'Wickets', order: 'DESC' },
    sixes: { expr: 'SUM(CASE WHEN d.batter_runs = 6 THEN 1 ELSE 0 END)', label: 'Sixes', order: 'DESC' },
    fours: { expr: 'SUM(CASE WHEN d.batter_runs = 4 THEN 1 ELSE 0 END)', label: 'Fours', order: 'DESC' },
    run_rate: { expr: 'ROUND(SUM(d.total_runs) * 6.0 / NULLIF(SUM(d.is_legal_ball), 0), 2)', label: 'Run Rate', order: 'DESC' },
    strike_rate: { expr: 'ROUND(SUM(d.batter_runs) * 100.0 / NULLIF(SUM(CASE WHEN d.is_wide = 0 THEN 1 ELSE 0 END), 0), 2)', label: 'Strike Rate', order: 'DESC' },
    dot_pct: { expr: 'ROUND(SUM(CASE WHEN d.is_legal_ball = 1 AND d.total_runs = 0 THEN 1 ELSE 0 END) * 100.0 / NULLIF(SUM(d.is_legal_ball), 0), 1)', label: 'Dot Ball %', order: 'DESC' },
    extras: { expr: 'SUM(d.extra_runs)', label: 'Extra Runs', order: 'DESC' },
    matches: { expr: 'COUNT(DISTINCT d.match_id)', label: 'Matches', order: 'DESC' },
  };

  const dim = dimSql[dimension] || dimSql.season;
  const met = metricSql[metric] || metricSql.runs;

  const conds = ['d.is_super_over = 0', 'd.season BETWEEN ? AND ?'];
  const params: unknown[] = [f.seasonFrom, f.seasonTo];
  if (dimension === 'dismissal_type') conds.push('d.is_wicket = 1');
  if (f.team) {
    conds.push('d.batting_team_id = ?');
    params.push(f.team);
  }
  if (phase && ['Powerplay', 'Middle', 'Death'].includes(phase)) {
    conds.push('d.phase = ?');
    params.push(phase);
  }
  if (venue) {
    conds.push('m.venue_canonical = ?');
    params.push(venue);
  }

  const needsJoin = Boolean(dim.joinMatch || venue);
  const having = metric === 'strike_rate' || metric === 'run_rate' || metric === 'dot_pct' ? 'HAVING SUM(d.is_legal_ball) >= 60' : '';
  const orderClause = dimension === 'season' || dimension === 'over_num' ? 'label ASC' : `value ${met.order}`;

  const rows = db.prepare(`
    SELECT
      ${dim.expr} AS label,
      ${met.expr} AS value,
      COUNT(DISTINCT d.match_id) AS matches,
      COUNT(*) AS deliveries
    FROM deliveries d
    ${needsJoin ? 'JOIN matches m ON m.match_id = d.match_id' : ''}
    WHERE ${conds.join(' AND ')} AND ${dim.expr} IS NOT NULL
    GROUP BY ${dim.expr}
    ${having}
    ORDER BY ${orderClause}
    LIMIT ?
  `).all(...params, limit);

  return {
    dimensionLabel: dim.label,
    metricLabel: met.label,
    rows,
  };
}

export function getDataCenterReport(db: DatabaseSync) {
  const sources = db.prepare(`SELECT * FROM data_sources ORDER BY id`).all().map((s) => ({
    ...s,
    available_columns: JSON.parse(String(s.available_columns || '[]')),
  }));
  const seasons = db.prepare(`SELECT * FROM seasons ORDER BY season DESC`).all();
  const validationChecks = db.prepare(`SELECT * FROM validation_checks ORDER BY id`).all();
  const logs = db.prepare(`SELECT * FROM ingestion_logs ORDER BY id DESC LIMIT 20`).all();
  const teams = db.prepare(`SELECT team_id, canonical_name, is_active, first_season, last_season, aliases_json, notes FROM teams ORDER BY is_active DESC, canonical_name`).all().map((t) => ({
    ...t,
    aliases: JSON.parse(String(t.aliases_json || '[]')),
  }));
  const venuesRenamed = db.prepare(`SELECT canonical_name, city, country, aliases_json, matches_count FROM venues ORDER BY matches_count DESC`).all()
    .map((v) => ({ ...v, aliases: JSON.parse(String(v.aliases_json || '[]')) }))
    .filter((v) => (v.aliases as string[]).length > 1);

  const summary = db.prepare(`
    SELECT
      (SELECT COUNT(*) FROM matches) AS matches,
      (SELECT COUNT(*) FROM deliveries) AS deliveries,
      (SELECT COUNT(*) FROM players) AS players,
      (SELECT COUNT(*) FROM teams) AS teams,
      (SELECT COUNT(*) FROM venues) AS venues,
      (SELECT COUNT(*) FROM seasons) AS seasons,
      (SELECT MAX(season) FROM seasons) AS latest_season,
      (SELECT MIN(season) FROM seasons) AS earliest_season
  `).get();

  return { summary, sources, seasons, validationChecks, logs, teams, venuesRenamed };
}
