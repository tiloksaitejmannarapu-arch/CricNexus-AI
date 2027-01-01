import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import {
  getAdvancedAnalytics,
  getBattingLeaderboard,
  getBowlingLeaderboard,
  getDataCenterReport,
  getHeadToHead,
  getMatchDetail,
  getMatchesList,
  getMatchup,
  getMeta,
  getOverview,
  getPlayerDirectory,
  getPlayerProfile,
  getTeams,
  getTossAnalytics,
  getVenues,
  parseSeasonFilter,
  runCustomBuilderQuery,
} from './server/analytics.ts';
import { askAiCricketAnalyst } from './server/ai.ts';
import { closeDbForWrite, getDb, reloadDb } from './server/db.ts';
import { CRICSHEET_IPL_CSV2_URL, CRICSHEET_IPL_JSON_URL, runCricsheetIngestion } from './server/ingest.ts';
import { clearMlCache, estimateChaseProbability, predictMatchup } from './server/ml.ts';

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '1mb' }));

  // Ensure DB is ready at startup
  await getDb();

  // ---- API ROUTES ----

  app.get('/api/meta', async (_req, res) => {
    try {
      const db = await getDb();
      res.json(getMeta(db));
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.get('/api/overview', async (req, res) => {
    try {
      const db = await getDb();
      res.json(getOverview(db, parseSeasonFilter(req.query as Record<string, unknown>)));
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.get('/api/teams', async (req, res) => {
    try {
      const db = await getDb();
      res.json(getTeams(db, parseSeasonFilter(req.query as Record<string, unknown>)));
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.get('/api/teams/h2h', async (req, res) => {
    try {
      const db = await getDb();
      const teamA = String(req.query.teamA || 'MI').toUpperCase();
      const teamB = String(req.query.teamB || 'CSK').toUpperCase();
      res.json(getHeadToHead(db, teamA, teamB, parseSeasonFilter(req.query as Record<string, unknown>)));
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.get('/api/players', async (req, res) => {
    try {
      const db = await getDb();
      const search = String(req.query.search || '');
      const limit = Math.min(200, Math.max(10, Number(req.query.limit) || 60));
      res.json(getPlayerDirectory(db, search, limit));
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.get('/api/players/:id', async (req, res) => {
    try {
      const db = await getDb();
      const profile = getPlayerProfile(db, req.params.id);
      if (!profile) return res.status(404).json({ error: 'Player not found' });
      res.json(profile);
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.get('/api/batting', async (req, res) => {
    try {
      const db = await getDb();
      res.json(getBattingLeaderboard(db, req.query as Record<string, unknown>));
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.get('/api/bowling', async (req, res) => {
    try {
      const db = await getDb();
      res.json(getBowlingLeaderboard(db, req.query as Record<string, unknown>));
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.get('/api/venues', async (req, res) => {
    try {
      const db = await getDb();
      res.json(getVenues(db, parseSeasonFilter(req.query as Record<string, unknown>)));
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.get('/api/toss', async (req, res) => {
    try {
      const db = await getDb();
      res.json(getTossAnalytics(db, parseSeasonFilter(req.query as Record<string, unknown>)));
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.get('/api/matches', async (req, res) => {
    try {
      const db = await getDb();
      res.json(getMatchesList(db, req.query as Record<string, unknown>));
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.get('/api/matches/:id', async (req, res) => {
    try {
      const db = await getDb();
      const matchId = Number(req.params.id);
      if (!Number.isFinite(matchId)) return res.status(400).json({ error: 'Invalid match ID' });
      const detail = getMatchDetail(db, matchId);
      if (!detail) return res.status(404).json({ error: 'Match not found' });
      res.json(detail);
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.get('/api/compare', async (req, res) => {
    try {
      const db = await getDb();
      const playerA = String(req.query.playerA || '');
      const playerB = String(req.query.playerB || '');
      if (!playerA || !playerB) return res.status(400).json({ error: 'Both playerA and playerB IDs are required.' });
      res.json(getMatchup(db, playerA, playerB));
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.get('/api/advanced', async (req, res) => {
    try {
      const db = await getDb();
      res.json(getAdvancedAnalytics(db, parseSeasonFilter(req.query as Record<string, unknown>)));
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post('/api/ml/predict', async (req, res) => {
    try {
      const db = await getDb();
      const { teamA, teamB, venue, tossWinner, tossDecision } = req.body || {};
      if (!teamA || !teamB || teamA === teamB) {
        return res.status(400).json({ error: 'Please select two distinct teams.' });
      }
      const prediction = predictMatchup(db, {
        teamA: String(teamA).toUpperCase(),
        teamB: String(teamB).toUpperCase(),
        venue: String(venue || ''),
        tossWinner: String(tossWinner || teamA).toUpperCase(),
        tossDecision: String(tossDecision || 'field'),
      });
      res.json(prediction);
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post('/api/ml/chase', async (req, res) => {
    try {
      const db = await getDb();
      const target = Math.max(1, Number(req.body?.target) || 180);
      const currentScore = Math.max(0, Number(req.body?.currentScore) || 0);
      const wicketsLost = Math.min(10, Math.max(0, Number(req.body?.wicketsLost) || 0));
      const oversBowled = Math.min(20, Math.max(0, Number(req.body?.oversBowled) || 0));
      res.json(estimateChaseProbability(db, { target, currentScore, wicketsLost, oversBowled }));
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post('/api/builder/query', async (req, res) => {
    try {
      const db = await getDb();
      res.json(runCustomBuilderQuery(db, (req.body || {}) as Record<string, unknown>));
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post('/api/ai/analyze', async (req, res) => {
    try {
      const question = String(req.body?.question || '').trim();
      if (!question || question.length < 3) {
        return res.status(400).json({ error: 'Please enter a valid cricket analytics question.' });
      }
      if (question.length > 1000) {
        return res.status(400).json({ error: 'Question must be under 1,000 characters.' });
      }
      const db = await getDb();
      const result = await askAiCricketAnalyst(db, question);
      res.json(result);
    } catch (err) {
      const msg = (err as Error).message || 'AI analysis failed.';
      res.status(500).json({ error: msg });
    }
  });

  app.get('/api/datacenter', async (_req, res) => {
    try {
      const db = await getDb();
      res.json(getDataCenterReport(db));
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post('/api/datacenter/check-updates', async (_req, res) => {
    try {
      const db = await getDb();
      const localSrc = db.prepare(`SELECT source_last_modified, download_date FROM data_sources WHERE id = 'cricsheet_ipl_json'`).get() as {
        source_last_modified: string | null;
        download_date: string;
      } | undefined;

      const probes = await Promise.all(
        [
          { id: 'cricsheet_ipl_json', label: 'Cricsheet IPL JSON v1.3.0', url: CRICSHEET_IPL_JSON_URL },
          { id: 'cricsheet_ipl_csv2', label: 'Cricsheet IPL CSV v2', url: CRICSHEET_IPL_CSV2_URL },
        ].map(async (s) => {
          try {
            const head = await fetch(s.url, { method: 'HEAD', headers: { 'User-Agent': 'IPL-Insights-Pro/1.0' } });
            const lm = head.headers.get('last-modified');
            const cl = head.headers.get('content-length');
            const hasNewer = Boolean(lm && localSrc?.source_last_modified && new Date(lm).getTime() > new Date(localSrc.source_last_modified).getTime());
            return { ...s, reachable: head.ok, statusCode: head.status, lastModified: lm, contentLengthBytes: cl ? Number(cl) : null, hasNewer };
          } catch (e) {
            return { ...s, reachable: false, statusCode: 0, lastModified: null, contentLengthBytes: null, hasNewer: false, error: (e as Error).message };
          }
        })
      );
      res.json({ checkedAt: new Date().toISOString(), localLastModified: localSrc?.source_last_modified ?? null, sources: probes });
    } catch (err) {
      res.status(500).json({ error: (err as Error).message });
    }
  });

  app.post('/api/datacenter/refresh', async (_req, res) => {
    try {
      closeDbForWrite();
      const summary = await runCricsheetIngestion({ forceDownload: true });
      reloadDb();
      clearMlCache();
      res.json(summary);
    } catch (err) {
      // Ensure db handle is reopened even on error
      try {
        reloadDb();
      } catch {
        // ignore
      }
      res.status(500).json({ error: (err as Error).message });
    }
  });

  // ---- FRONTEND SERVING ----
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`IPL Insights Pro server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
