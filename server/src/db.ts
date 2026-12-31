import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_DB_DIR = path.resolve(__dirname, '..', 'data');

export interface PlayerProfileRecord {
  id: string;
  callsign: string;
  xp: number;
  coins: number;
  highestUnlockedLevel: number;
  unlockedVehicles: string[];
  achievements: string[];
  settings: {
    soundEnabled: boolean;
    graphicsQuality: 'high' | 'balanced' | 'performance';
    cameraFollowSpeed: number;
    dayNightAutoCycle: boolean;
  };
  stats: {
    totalRescued: number;
    totalHazardsCleared: number;
    totalMissionsWon: number;
    multiplayerMissions: number;
  };
  completedLevels: Record<number, { stars: number; bestScore: number; bestTimeSec: number }>;
}

const STARTER_VEHICLES = [
  'ambulance_basic',
  'fire_engine',
  'police_car',
];

export class GameDatabase {
  private db: DatabaseSync;

  constructor(customPath?: string) {
    if (customPath === ':memory:') {
      this.db = new DatabaseSync(':memory:');
    } else {
      fs.mkdirSync(DEFAULT_DB_DIR, { recursive: true });
      const dbFile = customPath ?? path.join(DEFAULT_DB_DIR, 'drc.sqlite');
      this.db = new DatabaseSync(dbFile);
    }
    this.initSchema();
  }

  private initSchema(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS players (
        id TEXT PRIMARY KEY,
        callsign TEXT NOT NULL,
        xp INTEGER NOT NULL DEFAULT 0,
        coins INTEGER NOT NULL DEFAULT 1500,
        highest_unlocked_level INTEGER NOT NULL DEFAULT 1,
        unlocked_vehicles_json TEXT NOT NULL,
        achievements_json TEXT NOT NULL,
        settings_json TEXT NOT NULL,
        total_rescued INTEGER NOT NULL DEFAULT 0,
        total_hazards_cleared INTEGER NOT NULL DEFAULT 0,
        total_missions_won INTEGER NOT NULL DEFAULT 0,
        multiplayer_missions INTEGER NOT NULL DEFAULT 0,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS level_progress (
        player_id TEXT NOT NULL,
        level_number INTEGER NOT NULL,
        stars INTEGER NOT NULL,
        best_score INTEGER NOT NULL,
        best_time_sec INTEGER NOT NULL,
        completed_at INTEGER NOT NULL,
        PRIMARY KEY (player_id, level_number)
      );

      CREATE TABLE IF NOT EXISTS multiplayer_matches (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        room_code TEXT NOT NULL,
        level_number INTEGER NOT NULL,
        district_id TEXT NOT NULL,
        team_score INTEGER NOT NULL,
        rescued_count INTEGER NOT NULL,
        players_json TEXT NOT NULL,
        completed_at INTEGER NOT NULL
      );
    `);
  }

  public getOrCreatePlayer(playerId: string, defaultCallsign = 'Commander'): PlayerProfileRecord {
    const cleanId = playerId.trim().slice(0, 64) || 'local-commander';
    const row = this.db
      .prepare('SELECT * FROM players WHERE id = ?')
      .get(cleanId) as Record<string, unknown> | undefined;

    if (!row) {
      const defaultSettings = {
        soundEnabled: true,
        graphicsQuality: 'high' as const,
        cameraFollowSpeed: 1.0,
        dayNightAutoCycle: true,
      };
      const now = Date.now();
      this.db
        .prepare(
          `INSERT INTO players (
            id, callsign, xp, coins, highest_unlocked_level,
            unlocked_vehicles_json, achievements_json, settings_json,
            total_rescued, total_hazards_cleared, total_missions_won, multiplayer_missions, updated_at
          ) VALUES (?, ?, 0, 1800, 1, ?, '[]', ?, 0, 0, 0, 0, ?)`
        )
        .run(cleanId, defaultCallsign.slice(0, 28), JSON.stringify(STARTER_VEHICLES), JSON.stringify(defaultSettings), now);
      return this.getOrCreatePlayer(cleanId, defaultCallsign);
    }

    const levelRows = this.db
      .prepare('SELECT level_number, stars, best_score, best_time_sec FROM level_progress WHERE player_id = ?')
      .all(cleanId) as Array<Record<string, unknown>>;

    const completedLevels: Record<number, { stars: number; bestScore: number; bestTimeSec: number }> = {};
    for (const lr of levelRows) {
      completedLevels[Number(lr.level_number)] = {
        stars: Number(lr.stars),
        bestScore: Number(lr.best_score),
        bestTimeSec: Number(lr.best_time_sec),
      };
    }

    return {
      id: String(row.id),
      callsign: String(row.callsign),
      xp: Number(row.xp),
      coins: Number(row.coins),
      highestUnlockedLevel: Number(row.highest_unlocked_level),
      unlockedVehicles: JSON.parse(String(row.unlocked_vehicles_json || '[]')) as string[],
      achievements: JSON.parse(String(row.achievements_json || '[]')) as string[],
      settings: JSON.parse(String(row.settings_json || '{}')),
      stats: {
        totalRescued: Number(row.total_rescued),
        totalHazardsCleared: Number(row.total_hazards_cleared),
        totalMissionsWon: Number(row.total_missions_won),
        multiplayerMissions: Number(row.multiplayer_missions),
      },
      completedLevels,
    };
  }

  public updatePlayerSettings(
    playerId: string,
    callsign?: string,
    settings?: Partial<PlayerProfileRecord['settings']>
  ): PlayerProfileRecord {
    const current = this.getOrCreatePlayer(playerId);
    const nextCallsign = callsign ? callsign.trim().slice(0, 28) || current.callsign : current.callsign;
    const nextSettings = { ...current.settings, ...(settings ?? {}) };

    this.db
      .prepare('UPDATE players SET callsign = ?, settings_json = ?, updated_at = ? WHERE id = ?')
      .run(nextCallsign, JSON.stringify(nextSettings), Date.now(), current.id);

    return this.getOrCreatePlayer(current.id);
  }

  public unlockOrPurchaseVehicle(
    playerId: string,
    vehicleId: string,
    priceCoins: number
  ): { ok: boolean; error?: string; profile: PlayerProfileRecord } {
    const profile = this.getOrCreatePlayer(playerId);
    if (profile.unlockedVehicles.includes(vehicleId)) {
      return { ok: true, profile };
    }
    if (profile.coins < priceCoins) {
      return { ok: false, error: 'Insufficient coins for vehicle requisition.', profile };
    }
    const updatedVehicles = [...profile.unlockedVehicles, vehicleId];
    const nextCoins = profile.coins - priceCoins;
    const achievements = new Set(profile.achievements);
    if (updatedVehicles.length >= 8) achievements.add('fleet_commander');
    if (updatedVehicles.length >= 18) achievements.add('full_arsenal_18');

    this.db
      .prepare('UPDATE players SET coins = ?, unlocked_vehicles_json = ?, achievements_json = ?, updated_at = ? WHERE id = ?')
      .run(nextCoins, JSON.stringify(updatedVehicles), JSON.stringify([...achievements]), Date.now(), profile.id);

    return { ok: true, profile: this.getOrCreatePlayer(profile.id) };
  }

  public recordMissionCompletion(params: {
    playerId: string;
    levelNumber: number;
    passed: boolean;
    stars: number;
    score: number;
    elapsedSec: number;
    rescuedCount: number;
    hazardsCleared: number;
    coinsAwarded: number;
    xpAwarded: number;
    unlockedVehicleId?: string;
    isMultiplayer?: boolean;
  }): PlayerProfileRecord {
    const profile = this.getOrCreatePlayer(params.playerId);
    const lvl = Math.max(1, Math.min(900, Math.floor(params.levelNumber)));

    const nextCoins = profile.coins + Math.max(0, params.coinsAwarded);
    const nextXp = profile.xp + Math.max(0, params.xpAwarded);
    const nextRescued = profile.stats.totalRescued + Math.max(0, params.rescuedCount);
    const nextHazards = profile.stats.totalHazardsCleared + Math.max(0, params.hazardsCleared);
    const nextWins = profile.stats.totalMissionsWon + (params.passed ? 1 : 0);
    const nextMp = profile.stats.multiplayerMissions + (params.isMultiplayer ? 1 : 0);

    let nextHighest = profile.highestUnlockedLevel;
    if (params.passed && lvl >= nextHighest && lvl < 900) {
      nextHighest = lvl + 1;
    }

    const vehicles = new Set(profile.unlockedVehicles);
    if (params.passed && params.unlockedVehicleId) {
      vehicles.add(params.unlockedVehicleId);
    }

    const achievements = new Set(profile.achievements);
    if (params.passed) achievements.add('first_rescue_shift');
    if (params.stars === 3) achievements.add('three_star_gold');
    if (nextRescued >= 50) achievements.add('lifesaver_50');
    if (nextRescued >= 250) achievements.add('mumbai_guardian_250');
    if (nextHighest > 100) achievements.add('stage_1_cleared');
    if (nextHighest > 500) achievements.add('monsoon_veteran_500');
    if (lvl === 900 && params.passed) achievements.add('grand_marshal_900');
    if (params.isMultiplayer && params.passed) achievements.add('coop_responder');

    this.db
      .prepare(
        `UPDATE players SET
          xp = ?, coins = ?, highest_unlocked_level = ?,
          unlocked_vehicles_json = ?, achievements_json = ?,
          total_rescued = ?, total_hazards_cleared = ?,
          total_missions_won = ?, multiplayer_missions = ?, updated_at = ?
        WHERE id = ?`
      )
      .run(
        nextXp,
        nextCoins,
        nextHighest,
        JSON.stringify([...vehicles]),
        JSON.stringify([...achievements]),
        nextRescued,
        nextHazards,
        nextWins,
        nextMp,
        Date.now(),
        profile.id
      );

    if (params.passed) {
      const existing = profile.completedLevels[lvl];
      const bestStars = Math.max(existing?.stars ?? 0, params.stars);
      const bestScore = Math.max(existing?.bestScore ?? 0, params.score);
      const bestTime = existing ? Math.min(existing.bestTimeSec, params.elapsedSec) : params.elapsedSec;

      this.db
        .prepare(
          `INSERT INTO level_progress (player_id, level_number, stars, best_score, best_time_sec, completed_at)
           VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT(player_id, level_number) DO UPDATE SET
             stars = excluded.stars,
             best_score = excluded.best_score,
             best_time_sec = excluded.best_time_sec,
             completed_at = excluded.completed_at`
        )
        .run(profile.id, lvl, bestStars, bestScore, bestTime, Date.now());
    }

    return this.getOrCreatePlayer(profile.id);
  }

  public importSaveSnapshot(playerId: string, snapshot: Partial<PlayerProfileRecord>): PlayerProfileRecord {
    const profile = this.getOrCreatePlayer(playerId);
    const coins = typeof snapshot.coins === 'number' ? Math.max(0, Math.floor(snapshot.coins)) : profile.coins;
    const xp = typeof snapshot.xp === 'number' ? Math.max(0, Math.floor(snapshot.xp)) : profile.xp;
    const highest =
      typeof snapshot.highestUnlockedLevel === 'number'
        ? Math.max(1, Math.min(900, Math.floor(snapshot.highestUnlockedLevel)))
        : profile.highestUnlockedLevel;
    const vehicles = Array.isArray(snapshot.unlockedVehicles)
      ? [...new Set([...STARTER_VEHICLES, ...snapshot.unlockedVehicles.map(String)])]
      : profile.unlockedVehicles;

    this.db
      .prepare(
        `UPDATE players SET coins = ?, xp = ?, highest_unlocked_level = ?, unlocked_vehicles_json = ?, updated_at = ? WHERE id = ?`
      )
      .run(coins, xp, highest, JSON.stringify(vehicles), Date.now(), profile.id);

    if (snapshot.completedLevels && typeof snapshot.completedLevels === 'object') {
      for (const [k, val] of Object.entries(snapshot.completedLevels)) {
        const lvl = Number(k);
        if (Number.isInteger(lvl) && lvl >= 1 && lvl <= 900 && val) {
          this.db
            .prepare(
              `INSERT INTO level_progress (player_id, level_number, stars, best_score, best_time_sec, completed_at)
               VALUES (?, ?, ?, ?, ?, ?)
               ON CONFLICT(player_id, level_number) DO UPDATE SET
                 stars = MAX(level_progress.stars, excluded.stars),
                 best_score = MAX(level_progress.best_score, excluded.best_score),
                 best_time_sec = MIN(level_progress.best_time_sec, excluded.best_time_sec)`
            )
            .run(
              profile.id,
              lvl,
              Math.max(1, Math.min(3, Number(val.stars) || 1)),
              Math.max(0, Number(val.bestScore) || 0),
              Math.max(1, Number(val.bestTimeSec) || 120),
              Date.now()
            );
        }
      }
    }

    return this.getOrCreatePlayer(profile.id);
  }

  public recordMultiplayerMatch(params: {
    roomCode: string;
    levelNumber: number;
    districtId: string;
    teamScore: number;
    rescuedCount: number;
    players: Array<{ playerId: string; callsign: string; role: string; score: number }>;
  }): void {
    this.db
      .prepare(
        `INSERT INTO multiplayer_matches (room_code, level_number, district_id, team_score, rescued_count, players_json, completed_at)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        params.roomCode,
        params.levelNumber,
        params.districtId,
        params.teamScore,
        params.rescuedCount,
        JSON.stringify(params.players),
        Date.now()
      );
  }

  public getRecentMultiplayerMatches(limit = 10) {
    const rows = this.db
      .prepare('SELECT * FROM multiplayer_matches ORDER BY completed_at DESC LIMIT ?')
      .all(limit) as Array<Record<string, unknown>>;
    return rows.map((r) => ({
      roomCode: String(r.room_code),
      levelNumber: Number(r.level_number),
      districtId: String(r.district_id),
      teamScore: Number(r.team_score),
      rescuedCount: Number(r.rescued_count),
      players: JSON.parse(String(r.players_json || '[]')),
      completedAt: Number(r.completed_at),
    }));
  }
}
