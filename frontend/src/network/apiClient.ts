export interface PlayerProfile {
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

const STORAGE_ID_KEY = 'drc-player-id-v2';
const STORAGE_CACHE_KEY = 'drc-profile-cache-v2';

export function getPersistentPlayerId(): string {
  try {
    let existing = localStorage.getItem(STORAGE_ID_KEY);
    if (!existing) {
      existing = `cmdr-${Math.random().toString(36).slice(2, 10)}-${Date.now().toString(36)}`;
      localStorage.setItem(STORAGE_ID_KEY, existing);
    }
    return existing;
  } catch {
    return 'cmdr-default';
  }
}

export function createFallbackProfile(id: string): PlayerProfile {
  try {
    const cached = localStorage.getItem(STORAGE_CACHE_KEY);
    if (cached) return JSON.parse(cached) as PlayerProfile;
  } catch {
    // ignore
  }
  return {
    id,
    callsign: 'Commander',
    xp: 0,
    coins: 1800,
    highestUnlockedLevel: 1,
    unlockedVehicles: ['ambulance_basic', 'fire_engine', 'police_car'],
    achievements: [],
    settings: {
      soundEnabled: true,
      graphicsQuality: 'high',
      cameraFollowSpeed: 1.0,
      dayNightAutoCycle: true,
    },
    stats: {
      totalRescued: 0,
      totalHazardsCleared: 0,
      totalMissionsWon: 0,
      multiplayerMissions: 0,
    },
    completedLevels: {},
  };
}

function cacheProfile(profile: PlayerProfile): void {
  try {
    localStorage.setItem(STORAGE_CACHE_KEY, JSON.stringify(profile));
  } catch {
    // ignore
  }
}

export async function fetchServerHealth() {
  try {
    const res = await fetch('/api/health');
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

export async function fetchPlayerProfile(playerId: string): Promise<PlayerProfile> {
  try {
    const res = await fetch(`/api/profile/${encodeURIComponent(playerId)}`);
    if (res.ok) {
      const data = await res.json();
      if (data.ok && data.profile) {
        cacheProfile(data.profile);
        return data.profile as PlayerProfile;
      }
    }
  } catch {
    // fallback to local cache
  }
  return createFallbackProfile(playerId);
}

export async function savePlayerSettings(
  playerId: string,
  callsign: string,
  settings: Partial<PlayerProfile['settings']>
): Promise<PlayerProfile> {
  try {
    const res = await fetch(`/api/profile/${encodeURIComponent(playerId)}/settings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ callsign, settings }),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.profile) {
        cacheProfile(data.profile);
        return data.profile;
      }
    }
  } catch {
    // fallback
  }
  const fb = createFallbackProfile(playerId);
  fb.callsign = callsign;
  fb.settings = { ...fb.settings, ...settings };
  cacheProfile(fb);
  return fb;
}

export async function purchaseVehicleApi(
  playerId: string,
  vehicleId: string,
  priceCoins: number
): Promise<{ ok: boolean; error?: string; profile: PlayerProfile }> {
  try {
    const res = await fetch(`/api/profile/${encodeURIComponent(playerId)}/purchase-vehicle`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ vehicleId, priceCoins }),
    });
    const data = await res.json();
    if (data.profile) cacheProfile(data.profile);
    return data;
  } catch {
    const fb = createFallbackProfile(playerId);
    if (fb.coins < priceCoins) return { ok: false, error: 'Not enough coins.', profile: fb };
    fb.coins -= priceCoins;
    if (!fb.unlockedVehicles.includes(vehicleId)) fb.unlockedVehicles.push(vehicleId);
    cacheProfile(fb);
    return { ok: true, profile: fb };
  }
}

export async function submitMissionCompletionApi(payload: {
  playerId: string;
  levelNumber: number;
  rescuedPatients: number;
  deceasedPatients: number;
  hazardsResolved: number;
  elapsedSec: number;
  averagePatientHealth: number;
}): Promise<{
  evaluation: {
    passed: boolean;
    stars: number;
    score: number;
    coinsAwarded: number;
    xpAwarded: number;
    unlockedVehicleId: string;
    summaryReason: string;
  };
  profile: PlayerProfile;
}> {
  try {
    const res = await fetch('/api/missions/complete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.profile) cacheProfile(data.profile);
      return { evaluation: data.evaluation, profile: data.profile };
    }
  } catch {
    // local fallback
  }
  const fb = createFallbackProfile(payload.playerId);
  const passed = payload.rescuedPatients >= 2;
  if (passed) {
    fb.coins += 650;
    fb.xp += 280;
    fb.highestUnlockedLevel = Math.max(fb.highestUnlockedLevel, Math.min(900, payload.levelNumber + 1));
    fb.completedLevels[payload.levelNumber] = {
      stars: 3,
      bestScore: payload.rescuedPatients * 350,
      bestTimeSec: payload.elapsedSec,
    };
  }
  cacheProfile(fb);
  return {
    evaluation: {
      passed,
      stars: passed ? 3 : 0,
      score: payload.rescuedPatients * 350,
      coinsAwarded: passed ? 650 : 40,
      xpAwarded: passed ? 280 : 25,
      unlockedVehicleId: '',
      summaryReason: passed ? 'Objectives accomplished.' : 'Rescue target missed.',
    },
    profile: fb,
  };
}

export async function fetchDispatchRecommendationsApi(
  disaster: string,
  patients: number,
  flooded: boolean
): Promise<Array<{ vehicleId: string; vehicleName: string; roleReason: string; priorityRank: number; score: number }>> {
  try {
    const res = await fetch('/api/dispatch/recommend', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ disaster, patients, flooded }),
    });
    if (res.ok) {
      const data = await res.json();
      return data.recommendations ?? [];
    }
  } catch {
    // ignore
  }
  return [];
}

export async function importSaveProfileApi(
  playerId: string,
  snapshot: Partial<PlayerProfile>
): Promise<PlayerProfile> {
  try {
    const res = await fetch(`/api/profile/${encodeURIComponent(playerId)}/import`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(snapshot),
    });
    if (res.ok) {
      const data = await res.json();
      if (data.profile) {
        cacheProfile(data.profile);
        return data.profile;
      }
    }
  } catch {
    // fallback
  }
  const fb = { ...createFallbackProfile(playerId), ...snapshot };
  cacheProfile(fb);
  return fb;
}
