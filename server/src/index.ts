import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import cors from 'cors';
import { Server as SocketIOServer } from 'socket.io';
import { cppBridge } from './cppBridge.js';
import { GameDatabase } from './db.js';
import { MultiplayerManager } from './multiplayer.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FRONTEND_DIST = path.resolve(__dirname, '..', '..', 'frontend', 'dist');

export function createServerApp(dbPath?: string) {
  const app = express();
  app.use(cors({ origin: true, credentials: true }));
  app.use(express.json({ limit: '1mb' }));

  const db = new GameDatabase(dbPath);
  const httpServer = http.createServer(app);
  const io = new SocketIOServer(httpServer, {
    path: '/socket.io',
    cors: { origin: true, methods: ['GET', 'POST'] },
  });

  const mp = new MultiplayerManager(io, db);

  app.get('/api/health', async (_req, res) => {
    const city = await cppBridge.getCitySummary();
    res.json({
      ok: true,
      cppNativeActive: cppBridge.isNativeActive(),
      city,
      multiplayer: mp.getPublicRoomStats(),
    });
  });

  app.get('/api/profile/:playerId', (req, res) => {
    const profile = db.getOrCreatePlayer(req.params.playerId, String(req.query.callsign || 'Commander'));
    res.json({ ok: true, profile });
  });

  app.post('/api/profile/:playerId/settings', (req, res) => {
    const profile = db.updatePlayerSettings(
      req.params.playerId,
      req.body?.callsign,
      req.body?.settings
    );
    res.json({ ok: true, profile });
  });

  app.post('/api/profile/:playerId/purchase-vehicle', (req, res) => {
    const vehicleId = String(req.body?.vehicleId || '');
    const priceCoins = Math.max(0, Number(req.body?.priceCoins) || 0);
    if (!vehicleId) {
      res.status(400).json({ ok: false, error: 'vehicleId is required' });
      return;
    }
    const result = db.unlockOrPurchaseVehicle(req.params.playerId, vehicleId, priceCoins);
    res.status(result.ok ? 200 : 400).json(result);
  });

  app.post('/api/profile/:playerId/import', (req, res) => {
    const profile = db.importSaveSnapshot(req.params.playerId, req.body ?? {});
    res.json({ ok: true, profile });
  });

  app.get('/api/levels/:level', async (req, res) => {
    const lvl = Math.max(1, Math.min(900, Number(req.params.level) || 1));
    const def = await cppBridge.getLevel(lvl);
    res.json({ ok: true, level: def });
  });

  app.post('/api/missions/complete', async (req, res) => {
    const playerId = String(req.body?.playerId || 'local-commander');
    const level = Math.max(1, Math.min(900, Number(req.body?.levelNumber) || 1));
    const rescued = Math.max(0, Number(req.body?.rescuedPatients) || 0);
    const deceased = Math.max(0, Number(req.body?.deceasedPatients) || 0);
    const hazardsResolved = Math.max(0, Number(req.body?.hazardsResolved) || 0);
    const elapsedSec = Math.max(1, Number(req.body?.elapsedSec) || 60);
    const avgHealth = Math.max(0, Math.min(100, Number(req.body?.averagePatientHealth ?? 80)));

    const existingProfile = db.getOrCreatePlayer(playerId);
    const alreadyCompleted = Boolean(existingProfile.completedLevels[level]);

    const evaluation = await cppBridge.evaluateOutcome({
      level,
      rescued,
      deceased,
      hazardsResolved,
      elapsedSec,
      avgHealth,
      alreadyCompleted,
    });

    const updatedProfile = db.recordMissionCompletion({
      playerId,
      levelNumber: level,
      passed: evaluation.passed,
      stars: evaluation.stars,
      score: evaluation.score,
      elapsedSec,
      rescuedCount: rescued,
      hazardsCleared: hazardsResolved,
      coinsAwarded: evaluation.coinsAwarded,
      xpAwarded: evaluation.xpAwarded,
      unlockedVehicleId: evaluation.unlockedVehicleId || undefined,
      isMultiplayer: Boolean(req.body?.isMultiplayer),
    });

    res.json({
      ok: true,
      evaluation,
      profile: updatedProfile,
    });
  });

  app.post('/api/dispatch/recommend', async (req, res) => {
    const disaster = String(req.body?.disaster || 'building_fire');
    const patients = Math.max(1, Number(req.body?.patients) || 3);
    const flooded = Boolean(req.body?.flooded);
    const recommendations = await cppBridge.recommendDispatch(disaster, patients, flooded);
    res.json({ ok: true, recommendations });
  });

  app.post('/api/dispatch/route', async (req, res) => {
    const sx = Number(req.body?.sx || 0);
    const sz = Number(req.body?.sz || 0);
    const gx = Number(req.body?.gx || 0);
    const gz = Number(req.body?.gz || 0);
    const mode = String(req.body?.mode || 'fastest');
    const route = await cppBridge.computeRoute(sx, sz, gx, gz, mode);
    res.json({ ok: true, route });
  });

  app.get('/api/multiplayer/recent', (_req, res) => {
    res.json({ ok: true, matches: db.getRecentMultiplayerMatches(15) });
  });

  // Serve built frontend static files in production single-server deployments
  if (fs.existsSync(FRONTEND_DIST)) {
    app.use(express.static(FRONTEND_DIST));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) {
        next();
        return;
      }
      res.sendFile(path.join(FRONTEND_DIST, 'index.html'));
    });
  }

  return {
    app,
    httpServer,
    io,
    db,
    mp,
    close: async () => {
      mp.shutdown();
      await new Promise<void>((resolve) => io.close(() => resolve()));
    },
  };
}

const isDirectRun =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  const port = Number(process.env.PORT || 3001);
  const host = process.env.HOST || '0.0.0.0';
  const { httpServer } = createServerApp();
  httpServer.listen(port, host, () => {
    console.log(`[DRC Multiplayer & C++17 Server] Listening on http://${host}:${port}`);
  });
}
