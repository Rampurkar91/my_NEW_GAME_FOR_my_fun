import { spawn, spawnSync, ChildProcessWithoutNullStreams } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '..', '..');
const BIN_PATH = path.join(REPO_ROOT, 'cpp-engine', 'bin', 'drc_engine');
const BUILD_SCRIPT = path.join(REPO_ROOT, 'cpp-engine', 'build.sh');

export interface DispatchRec {
  vehicleId: string;
  vehicleName: string;
  roleReason: string;
  priorityRank: number;
  score: number;
}

export interface CppRouteResponse {
  reachable: boolean;
  etaSeconds: number;
  distanceMeters: number;
  districts: string[];
  waypoints: Array<{ x: number; z: number }>;
}

export interface CppLevelResponse {
  levelNumber: number;
  stageNumber: number;
  stageTitle: string;
  missionTitle: string;
  districtId: string;
  totalPatients: number;
  criticalPatients: number;
  hazardCount: number;
  timeLimitSec: number;
  rescueTarget: number;
  minSurvivalRate: number;
  weather: string;
  timeOfDay: string;
  rewardCoins: number;
  rewardXp: number;
  unlockVehicleId: string;
  disasters: string[];
}

export interface CppEvaluationResponse {
  passed: boolean;
  stars: number;
  score: number;
  coinsAwarded: number;
  xpAwarded: number;
  unlockedVehicleId: string;
  summaryReason: string;
}

class CppEngineBridge {
  private proc: ChildProcessWithoutNullStreams | null = null;
  private reqCounter = 0;
  private pending = new Map<string, (val: Record<string, unknown>) => void>();
  private available = false;

  constructor() {
    this.ensureBinary();
    this.startProcess();
  }

  private ensureBinary(): void {
    if (fs.existsSync(BIN_PATH)) {
      this.available = true;
      return;
    }
    if (fs.existsSync(BUILD_SCRIPT)) {
      const res = spawnSync('bash', [BUILD_SCRIPT], { cwd: REPO_ROOT, stdio: 'pipe' });
      if (res.status === 0 && fs.existsSync(BIN_PATH)) {
        this.available = true;
      }
    }
  }

  private startProcess(): void {
    if (!this.available) return;
    try {
      this.proc = spawn(BIN_PATH, [], { cwd: REPO_ROOT, stdio: ['pipe', 'pipe', 'pipe'] });
      const rl = readline.createInterface({ input: this.proc.stdout });
      rl.on('line', (line) => {
        try {
          const parsed = JSON.parse(line) as Record<string, unknown>;
          const id = String(parsed.id ?? '');
          const resolver = this.pending.get(id);
          if (resolver) {
            this.pending.delete(id);
            resolver(parsed);
          }
        } catch {
          // ignore malformed debug output
        }
      });
      this.proc.on('exit', () => {
        this.proc = null;
        for (const [, resolve] of this.pending) {
          resolve({ ok: false });
        }
        this.pending.clear();
      });
    } catch {
      this.available = false;
      this.proc = null;
    }
  }

  public isNativeActive(): boolean {
    return Boolean(this.proc && this.available);
  }

  private async query(payload: Record<string, unknown>): Promise<Record<string, unknown>> {
    if (!this.proc && this.available) {
      this.startProcess();
    }
    if (!this.proc) {
      return { ok: false };
    }
    const id = String(++this.reqCounter);
    const line = JSON.stringify({ ...payload, id }) + '\n';

    return new Promise((resolve) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        resolve({ ok: false });
      }, 1500);

      this.pending.set(id, (res) => {
        clearTimeout(timer);
        resolve(res);
      });

      this.proc!.stdin.write(line);
    });
  }

  public async getCitySummary() {
    const res = await this.query({ cmd: 'city_summary' });
    if (res.ok) {
      return {
        engine: 'cpp17-native',
        totalDistricts: Number(res.totalDistricts),
        totalResidentialHomes: Number(res.totalResidentialHomes),
        totalCommercialProperties: Number(res.totalCommercialProperties),
        totalEmergencyFacilities: Number(res.totalEmergencyFacilities),
        worldSizeMeters: Number(res.worldSizeMeters),
      };
    }
    return {
      engine: 'ts-fallback',
      totalDistricts: 12,
      totalResidentialHomes: 560416,
      totalCommercialProperties: 23407,
      totalEmergencyFacilities: 48,
      worldSizeMeters: 8000,
    };
  }

  public async computeRoute(sx: number, sz: number, gx: number, gz: number, mode = 'fastest'): Promise<CppRouteResponse> {
    const res = await this.query({ cmd: 'route', sx, sz, gx, gz, mode });
    if (res.ok) {
      return {
        reachable: Boolean(res.reachable),
        etaSeconds: Number(res.etaSeconds),
        distanceMeters: Number(res.distanceMeters),
        districts: (res.districts as string[]) ?? [],
        waypoints: (res.waypoints as Array<{ x: number; z: number }>) ?? [],
      };
    }
    const dist = Math.hypot(gx - sx, gz - sz);
    return {
      reachable: true,
      etaSeconds: dist / 26,
      distanceMeters: dist,
      districts: ['dadar'],
      waypoints: [{ x: sx, z: sz }, { x: gx, z: gz }],
    };
  }

  public async recommendDispatch(disaster: string, patients: number, flooded: boolean): Promise<DispatchRec[]> {
    const res = await this.query({ cmd: 'recommend', disaster, patients, flooded });
    if (res.ok && Array.isArray(res.recommendations)) {
      return res.recommendations as DispatchRec[];
    }
    return [
      { vehicleId: 'fire_engine', vehicleName: 'Mumbai Fire Engine', roleReason: 'Hazard suppression', priorityRank: 1, score: 95 },
      { vehicleId: 'ambulance_basic', vehicleName: 'Standard Ambulance', roleReason: 'Patient transport', priorityRank: 2, score: 85 },
    ];
  }

  public async getLevel(level: number): Promise<CppLevelResponse> {
    const res = await this.query({ cmd: 'level', level });
    if (res.ok) {
      return {
        levelNumber: Number(res.levelNumber),
        stageNumber: Number(res.stageNumber),
        stageTitle: String(res.stageTitle),
        missionTitle: String(res.missionTitle),
        districtId: String(res.districtId),
        totalPatients: Number(res.totalPatients),
        criticalPatients: Number(res.criticalPatients),
        hazardCount: Number(res.hazardCount),
        timeLimitSec: Number(res.timeLimitSec),
        rescueTarget: Number(res.rescueTarget),
        minSurvivalRate: Number(res.minSurvivalRate),
        weather: String(res.weather),
        timeOfDay: String(res.timeOfDay),
        rewardCoins: Number(res.rewardCoins),
        rewardXp: Number(res.rewardXp),
        unlockVehicleId: String(res.unlockVehicleId ?? ''),
        disasters: (res.disasters as string[]) ?? ['building_fire'],
      };
    }
    const stage = Math.min(9, Math.max(1, Math.floor((level - 1) / 100) + 1));
    return {
      levelNumber: level,
      stageNumber: stage,
      stageTitle: 'Basic Rescue Operations',
      missionTitle: `Sector Response #${level}`,
      districtId: 'dadar',
      totalPatients: 3,
      criticalPatients: 1,
      hazardCount: 2,
      timeLimitSec: 300,
      rescueTarget: 3,
      minSurvivalRate: 0.75,
      weather: 'clear',
      timeOfDay: 'day',
      rewardCoins: 600,
      rewardXp: 250,
      unlockVehicleId: '',
      disasters: ['building_fire'],
    };
  }

  public async evaluateOutcome(input: {
    level: number;
    rescued: number;
    deceased: number;
    hazardsResolved: number;
    elapsedSec: number;
    avgHealth: number;
    alreadyCompleted: boolean;
  }): Promise<CppEvaluationResponse> {
    const res = await this.query({ cmd: 'evaluate', ...input });
    if (res.ok) {
      return {
        passed: Boolean(res.passed),
        stars: Number(res.stars),
        score: Number(res.score),
        coinsAwarded: Number(res.coinsAwarded),
        xpAwarded: Number(res.xpAwarded),
        unlockedVehicleId: String(res.unlockedVehicleId ?? ''),
        summaryReason: String(res.summaryReason ?? ''),
      };
    }
    const passed = input.rescued >= 2;
    return {
      passed,
      stars: passed ? 3 : 0,
      score: input.rescued * 300 + input.hazardsResolved * 180,
      coinsAwarded: passed ? 600 : 50,
      xpAwarded: passed ? 250 : 30,
      unlockedVehicleId: '',
      summaryReason: passed ? 'Objectives met.' : 'Insufficient rescues.',
    };
  }

  public shutdown(): void {
    if (this.proc) {
      this.proc.kill();
      this.proc = null;
    }
  }
}

export const cppBridge = new CppEngineBridge();
