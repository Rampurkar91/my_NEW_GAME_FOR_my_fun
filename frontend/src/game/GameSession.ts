import { DisasterTypeId, getDisasterMeta } from '../data/disasters';
import {
  findDistrictById,
  findNearestDistrict,
  isPointInNaturalWater,
  MUMBAI_DISTRICTS,
  MumbaiDistrict,
} from '../data/districts';
import { CampaignLevel, getCampaignLevel } from '../data/levels';
import { EMERGENCY_VEHICLES, getVehicleById, VehicleDefinition } from '../data/vehicles';
import { BuildingRecord, CHUNK_SIZE, CityWorldCache, WORLD_HALF_SIZE } from '../world/CityGenerator';

export type PatientSeverity = 'critical' | 'severe' | 'moderate' | 'minor';

export interface PatientEntity {
  id: string;
  name: string;
  severity: PatientSeverity;
  priority: 1 | 2 | 3 | 4;
  injuryLabel: string;
  pulseBpm: number;
  spo2Percent: number;
  health: number; // 0..100
  x: number;
  z: number;
  insideBuildingId: string | null;
  trappedUnderHazardId: string | null; // requires clearing collapse/wreckage first!
  inspected: boolean;
  treatmentStep: number; // 0..3 (Airway -> Dressing -> Stabilize)
  status: 'waiting' | 'treated' | 'carried' | 'onboard' | 'admitted' | 'deceased';
  carriedByPlayerId: string | null;
  onboardVehicleInstanceId: string | null;
}

export interface HazardEntity {
  id: string;
  type: DisasterTypeId;
  title: string;
  x: number;
  z: number;
  radius: number;
  intensity: number; // 0..100 (0 = extinguished / cleared)
  maxIntensity: number;
  buildingId: string | null;
  isFloodZone: boolean;
}

export interface DeployedUnit {
  instanceId: string;
  vehicleId: string;
  def: VehicleDefinition;
  x: number;
  z: number;
  heading: number;
  speed: number; // m/s
  fuel: number;
  health: number;
  waterLiters: number;
  sirenOn: boolean;
  abilityActive: boolean;
  abilityTimer: number;
  onboardPatientIds: string[];
  aiControlled: boolean;
  aiTargetHazardId: string | null;
  aiStatusText: string;
}

export interface TrafficCar {
  id: string;
  x: number;
  z: number;
  axis: 'x' | 'z';
  dir: 1 | -1;
  speed: number;
  baseSpeed: number;
  pullOffset: number;
  color: string;
}

export interface SuburbanTrain {
  id: string;
  railX: number;
  z: number;
  dir: 1 | -1;
  speed: number;
}

export interface RemotePeerState {
  playerId: string;
  callsign: string;
  role: string;
  vehicleId: string;
  x: number;
  y: number;
  z: number;
  heading: number;
  speed: number;
  mode: 'driving' | 'on_foot';
  sirenOn: boolean;
  abilityActive: boolean;
  insideBuildingId: string | null;
  carryingPatientId: string | null;
}

export interface InputControls {
  forward: boolean;
  backward: boolean;
  left: boolean;
  right: boolean;
  brake: boolean;
  ability: boolean;
}

export interface NotificationItem {
  id: string;
  type: 'emergency' | 'dispatch' | 'medical' | 'success' | 'warning';
  text: string;
  timestamp: number;
}

const CITIZEN_NAMES = [
  'Aarav Kulkarni', 'Priya Deshmukh', 'Rohan Sawant', 'Meera Joshi',
  'Vikram Patil', 'Ananya Nair', 'Siddharth Rao', 'Kavita Sharma',
  'Devendra More', 'Neha Chavan', 'Farhan Shaikh', 'Sunita Gokhale',
  'Rajesh Tendulkar', 'Pooja Gaikwad', 'Nikhil Bhosale', 'Shalini Iyer',
];

const TRAFFIC_COLORS = ['#fde047', '#38bdf8', '#cbd5e1', '#fb7185', '#a3e635', '#f8fafc'];

export class GameSession {
  public readonly world = new CityWorldCache();
  public mode: 'campaign' | 'freeroam' | 'multiplayer' = 'campaign';
  public levelDef: CampaignLevel = getCampaignLevel(1);
  public currentDistrict: MumbaiDistrict = findDistrictById('dadar');

  public weather: 'clear' | 'overcast' | 'rain' | 'storm' = 'clear';
  public timeOfDayHours = 10.5; // 0..24
  public autoDayNight = true;

  public controlMode: 'driving' | 'on_foot' = 'driving';
  public activeUnitId = 'unit-player-1';
  public units: DeployedUnit[] = [];

  // Rescuer on-foot state
  public rescuer = {
    x: -700,
    z: 1300,
    heading: 0,
    insideBuilding: null as BuildingRecord | null,
    carryingPatientId: null as string | null,
    medkits: 6,
  };

  public doorsOpen: Record<string, boolean> = {};
  public doorAnimProgress: Record<string, number> = {}; // 0..1 smooth hinge animation

  public patients: PatientEntity[] = [];
  public hazards: HazardEntity[] = [];
  public traffic: TrafficCar[] = [];
  public trains: SuburbanTrain[] = [
    { id: 'train-west-1', railX: -720, z: 900, dir: 1, speed: 24 },
    { id: 'train-cent-1', railX: 1120, z: -600, dir: -1, speed: 24 },
  ];
  public remotePeers = new Map<string, RemotePeerState>();
  public dispatchWaypoint: { x: number; z: number; label: string } | null = null;

  public elapsedSec = 0;
  public score = 0;
  public hazardsResolvedCount = 0;
  public radarRevealActiveTimer = 0;
  public quakeShakeIntensity = 0;
  public paused = false;
  public finished = false;
  public passed = false;

  public notifications: NotificationItem[] = [];

  // Callbacks for multiplayer outgoing events
  public onDoorToggled?: (doorId: string, open: boolean) => void;
  public onHazardDamaged?: (hazardId: string, amount: number) => void;
  public onPatientAction?: (patientId: string, action: 'treat' | 'pickup' | 'load_vehicle' | 'admit_hospital') => void;

  constructor() {
    this.startCampaignLevel(1, 'ambulance_basic');
  }

  public pushNotification(type: NotificationItem['type'], text: string): void {
    this.notifications.unshift({
      id: `n-${Date.now()}-${Math.random()}`,
      type,
      text,
      timestamp: Date.now(),
    });
    if (this.notifications.length > 10) {
      this.notifications.length = 10;
    }
  }

  public getActiveUnit(): DeployedUnit {
    return this.units.find((u) => u.instanceId === this.activeUnitId) ?? this.units[0];
  }

  public getPlayerPosition(): { x: number; z: number; heading: number } {
    if (this.controlMode === 'on_foot') {
      return { x: this.rescuer.x, z: this.rescuer.z, heading: this.rescuer.heading };
    }
    const u = this.getActiveUnit();
    return { x: u.x, z: u.z, heading: u.heading };
  }

  private alignToNearestStreet(x: number, z: number): { x: number; z: number } {
    // Snap near chunk perimeter avenue (multiple of 160 + 7) so vehicles always spawn cleanly on asphalt
    const roadX = Math.round(x / CHUNK_SIZE) * CHUNK_SIZE + 5;
    const roadZ = Math.round(z / CHUNK_SIZE) * CHUNK_SIZE + 5;
    return { x: roadX, z: roadZ };
  }

  public startCampaignLevel(levelNumber: number, primaryVehicleId = 'ambulance_basic'): void {
    this.mode = 'campaign';
    this.levelDef = getCampaignLevel(levelNumber);
    this.currentDistrict = findDistrictById(this.levelDef.districtId);
    this.weather = this.levelDef.weather;
    this.timeOfDayHours =
      this.levelDef.timeOfDay === 'dawn'
        ? 6.3
        : this.levelDef.timeOfDay === 'day'
        ? 11.5
        : this.levelDef.timeOfDay === 'sunset'
        ? 18.0
        : 22.0;

    this.resetWorldState(primaryVehicleId);
    this.spawnMissionDisastersAndPatients();

    const mainDisaster = getDisasterMeta(this.levelDef.disasters[0]);
    this.pushNotification(
      'emergency',
      `LEVEL ${this.levelDef.levelNumber} (${this.levelDef.stageTitle}): ${mainDisaster.alertMessage}`
    );
  }

  public startFreeRoam(districtId = 'dadar', primaryVehicleId = 'ambulance_basic'): void {
    this.mode = 'freeroam';
    this.levelDef = {
      ...getCampaignLevel(1),
      levelNumber: 0,
      stageTitle: 'Mumbai Open-World Free Roam',
      missionTitle: 'Metropolitan Patrol & Dynamic Emergencies',
      districtId,
      disasters: ['building_fire', 'road_accident', 'flood'],
      totalPatients: 4,
      criticalPatients: 1,
      hazardCount: 3,
      timeLimitSec: 99999,
      rescueTarget: 999,
    };
    this.currentDistrict = findDistrictById(districtId);
    this.weather = 'clear';
    this.timeOfDayHours = 11.0;

    this.resetWorldState(primaryVehicleId);
    this.spawnMissionDisastersAndPatients();
    this.pushNotification(
      'dispatch',
      `Free Roam active in ${this.currentDistrict.name}. Explore 560,416 Mumbai homes, enter buildings, or open Control Room (Tab)!`
    );
  }

  public syncFromMultiplayerMission(roomData: {
    levelNumber: number;
    districtId: string;
    weather: string;
    timeOfDay: string;
    missionTitle: string;
    disasters: string[];
    timeLimitSec: number;
    rescueTarget: number;
    doorsOpen: Record<string, boolean>;
    hazards: Array<{ id: string; type: string; x: number; z: number; intensity: number; maxIntensity: number }>;
    patients: Array<{
      id: string;
      name: string;
      severity: PatientSeverity;
      injuryType: string;
      health: number;
      x: number;
      z: number;
      insideBuildingId: string | null;
      status: string;
      treatmentStep: number;
    }>;
    myVehicleId: string;
  }): void {
    this.mode = 'multiplayer';
    this.levelDef = {
      ...getCampaignLevel(roomData.levelNumber || 1),
      missionTitle: roomData.missionTitle,
      districtId: roomData.districtId,
      disasters: (roomData.disasters as DisasterTypeId[]) || ['building_fire'],
      timeLimitSec: roomData.timeLimitSec,
      rescueTarget: roomData.rescueTarget,
      totalPatients: roomData.patients.length,
    };
    this.currentDistrict = findDistrictById(roomData.districtId);
    this.weather = (roomData.weather as GameSession['weather']) || 'clear';
    this.resetWorldState(roomData.myVehicleId);
    this.doorsOpen = { ...roomData.doorsOpen };

    this.hazards = roomData.hazards.map((h) => {
      const roadPos = this.alignToNearestStreet(h.x, h.z);
      const meta = getDisasterMeta(h.type);
      return {
        id: h.id,
        type: (h.type as DisasterTypeId) || 'building_fire',
        title: meta.name,
        x: roadPos.x + 12,
        z: roadPos.z + 12,
        radius: meta.causesFlooding ? 34 : 18,
        intensity: h.intensity,
        maxIntensity: h.maxIntensity,
        buildingId: null,
        isFloodZone: meta.causesFlooding,
      };
    });

    this.patients = roomData.patients.map((p, idx) => {
      const roadPos = this.alignToNearestStreet(p.x, p.z);
      return {
        id: p.id,
        name: p.name,
        severity: p.severity,
        priority: p.severity === 'critical' ? 1 : p.severity === 'severe' ? 2 : p.severity === 'moderate' ? 3 : 4,
        injuryLabel: p.injuryType,
        pulseBpm: p.severity === 'critical' ? 132 : 98,
        spo2Percent: p.severity === 'critical' ? 86 : 95,
        health: p.health,
        x: roadPos.x + 8 + (idx % 3) * 3,
        z: roadPos.z + 8,
        insideBuildingId: p.insideBuildingId,
        trappedUnderHazardId: null,
        inspected: p.treatmentStep > 0,
        treatmentStep: p.treatmentStep,
        status: (p.status === 'in_vehicle' ? 'onboard' : (p.status as PatientEntity['status'])) || 'waiting',
        carriedByPlayerId: null,
        onboardVehicleInstanceId: null,
      };
    });

    this.pushNotification('dispatch', `Multiplayer Co-Op Live: ${roomData.missionTitle}!`);
  }

  private resetWorldState(primaryVehicleId: string): void {
    this.elapsedSec = 0;
    this.score = 0;
    this.hazardsResolvedCount = 0;
    this.radarRevealActiveTimer = 0;
    this.quakeShakeIntensity = 0;
    this.paused = false;
    this.finished = false;
    this.passed = false;
    this.controlMode = 'driving';
    this.doorsOpen = {};
    this.doorAnimProgress = {};
    this.patients = [];
    this.hazards = [];
    this.units = [];

    const spawn = this.alignToNearestStreet(this.currentDistrict.center.x, this.currentDistrict.center.z);
    const vDef = getVehicleById(primaryVehicleId);

    const playerUnit: DeployedUnit = {
      instanceId: 'unit-player-1',
      vehicleId: vDef.id,
      def: vDef,
      x: spawn.x,
      z: spawn.z,
      heading: 0,
      speed: 0,
      fuel: vDef.fuelCapacity,
      health: vDef.maxHealth,
      waterLiters: vDef.waterCapacityLiters,
      sirenOn: false,
      abilityActive: false,
      abilityTimer: 0,
      onboardPatientIds: [],
      aiControlled: false,
      aiTargetHazardId: null,
      aiStatusText: 'Direct Commander Control',
    };

    this.units.push(playerUnit);
    this.activeUnitId = playerUnit.instanceId;
    this.rescuer = {
      x: spawn.x + 3,
      z: spawn.z,
      heading: 0,
      insideBuilding: null,
      carryingPatientId: null,
      medkits: 6,
    };

    this.spawnDistrictTraffic(spawn.x, spawn.z);
  }

  private spawnDistrictTraffic(cx: number, cz: number): void {
    this.traffic = [];
    const baseChunkX = Math.round(cx / CHUNK_SIZE) * CHUNK_SIZE;
    const baseChunkZ = Math.round(cz / CHUNK_SIZE) * CHUNK_SIZE;

    for (let i = 0; i < 18; i++) {
      const axis = i % 2 === 0 ? 'x' : 'z';
      const dir = i % 4 < 2 ? 1 : -1;
      const laneOffset = dir === 1 ? -3.2 : 3.2;
      const avenueShift = ((i % 3) - 1) * CHUNK_SIZE;
      const along = ((i * 57) % 360) - 180;

      this.traffic.push({
        id: `traf-${i}`,
        x: axis === 'x' ? baseChunkX + along : baseChunkX + avenueShift + laneOffset,
        z: axis === 'z' ? baseChunkZ + along : baseChunkZ + avenueShift + laneOffset,
        axis,
        dir,
        speed: 11 + (i % 5) * 1.6,
        baseSpeed: 11 + (i % 5) * 1.6,
        pullOffset: 0,
        color: TRAFFIC_COLORS[i % TRAFFIC_COLORS.length],
      });
    }
  }

  private spawnMissionDisastersAndPatients(): void {
    const center = this.currentDistrict.center;
    const nearbyBuildings = this.world
      .getBuildingsNear(center.x, center.z, 2)
      .filter((b) => b.enterable && b.archetype !== 'hospital' && b.archetype !== 'fire_station' && b.archetype !== 'police_station');

    // Spawn hazards matching the level's disaster types
    for (let i = 0; i < this.levelDef.hazardCount; i++) {
      const dtype = this.levelDef.disasters[i % this.levelDef.disasters.length];
      const meta = getDisasterMeta(dtype);
      const targetBldg = nearbyBuildings[(i * 3 + 1) % Math.max(1, nearbyBuildings.length)];

      let hx = center.x + (i + 1) * 65;
      let hz = center.z + (i % 2 === 0 ? 55 : -55);
      let linkedBldgId: string | null = null;

      if (
        targetBldg &&
        (dtype === 'building_fire' ||
          dtype === 'building_collapse' ||
          dtype === 'industrial_accident' ||
          dtype === 'gas_leakage')
      ) {
        hx = targetBldg.doorX;
        hz = targetBldg.doorZ + (targetBldg.doorSide === 'south' ? 4 : -4);
        linkedBldgId = targetBldg.id;
      } else if (dtype === 'train_accident') {
        hx = -720;
        hz = center.z + i * 45;
      } else {
        const streetPos = this.alignToNearestStreet(
          center.x + Math.cos(i * 1.7 + 0.5) * 140,
          center.z + Math.sin(i * 1.7 + 0.5) * 140
        );
        hx = streetPos.x;
        hz = streetPos.z;
      }

      this.hazards.push({
        id: `haz-${i + 1}`,
        type: dtype,
        title: `${meta.name} (${this.currentDistrict.shortName})`,
        x: hx,
        z: hz,
        radius: meta.causesFlooding ? 38 : 18,
        intensity: 100,
        maxIntensity: 100,
        buildingId: linkedBldgId,
        isFloodZone: meta.causesFlooding,
      });
    }

    // Spawn patients (some indoors inside enterable houses/shops/malls, some at road/disaster scenes!)
    const severities: PatientSeverity[] = ['critical', 'severe', 'moderate', 'minor'];
    for (let i = 0; i < this.levelDef.totalPatients; i++) {
      const sev: PatientSeverity =
        i < this.levelDef.criticalPatients ? 'critical' : severities[(i + 1) % severities.length];
      const priority = sev === 'critical' ? 1 : sev === 'severe' ? 2 : sev === 'moderate' ? 3 : 4;
      const relatedHazard = this.hazards[i % Math.max(1, this.hazards.length)];
      const placeIndoors = i % 2 === 0 && nearbyBuildings.length > 0;
      const homeBldg = placeIndoors ? nearbyBuildings[(i * 2) % nearbyBuildings.length] : null;

      let px = relatedHazard ? relatedHazard.x + 7 : center.x + 40;
      let pz = relatedHazard ? relatedHazard.z + 7 : center.z + 40;
      let insideId: string | null = null;
      let trappedBy: string | null = null;

      if (homeBldg) {
        px = homeBldg.x + ((i % 3) - 1) * 2.5;
        pz = homeBldg.z;
        insideId = homeBldg.id;
      } else if (
        relatedHazard &&
        (relatedHazard.type === 'building_collapse' || relatedHazard.type === 'train_accident')
      ) {
        trappedBy = relatedHazard.id;
      }

      const dtype = relatedHazard?.type ?? 'building_fire';
      const injuryMap: Record<DisasterTypeId, string> = {
        building_fire: 'Acute Smoke Inhalation & Thermal Burns',
        road_accident: 'Compound Femur Fracture & Concussion',
        train_accident: 'Rail Coach Crush Injury & Hemorrhage',
        flood: 'Severe Hypothermia & Water Aspiration',
        earthquake: 'Masonry Impact Trauma & Spinal Shock',
        building_collapse: 'Structural Entrapment & Crush Syndrome',
        industrial_accident: 'Chemical/Steam Burn & Airway Edema',
        gas_leakage: 'Hypoxic Syncope & Gas Poisoning',
        chemical_emergency: 'Corrosive Exposure & Respiratory Distress',
        multi_vehicle_pileup: 'High-Velocity Polytrauma',
        storm_weather: 'Storm Debris Laceration & Shock',
        mega_city_emergency: 'Critical Multi-Organ Emergency Trauma',
      };

      this.patients.push({
        id: `pat-${i + 1}`,
        name: CITIZEN_NAMES[i % CITIZEN_NAMES.length],
        severity: sev,
        priority,
        injuryLabel: injuryMap[dtype],
        pulseBpm: sev === 'critical' ? 136 : sev === 'severe' ? 114 : 92,
        spo2Percent: sev === 'critical' ? 84 : sev === 'severe' ? 91 : 97,
        health: sev === 'critical' ? 74 : sev === 'severe' ? 84 : 94,
        x: px,
        z: pz,
        insideBuildingId: insideId,
        trappedUnderHazardId: trappedBy,
        inspected: false,
        treatmentStep: 0,
        status: 'waiting',
        carriedByPlayerId: null,
        onboardVehicleInstanceId: null,
      });
    }

    if (this.hazards[0]) {
      this.dispatchWaypoint = {
        x: this.hazards[0].x,
        z: this.hazards[0].z,
        label: this.hazards[0].title,
      };
    }
  }

  public travelToDistrict(districtId: string): boolean {
    const dist = findDistrictById(districtId);
    this.currentDistrict = dist;
    const roadPos = this.alignToNearestStreet(dist.center.x, dist.center.z);
    const active = this.getActiveUnit();
    active.x = roadPos.x;
    active.z = roadPos.z;
    active.speed = 0;
    this.controlMode = 'driving';
    this.rescuer.insideBuilding = null;
    this.spawnDistrictTraffic(roadPos.x, roadPos.z);

    if (this.mode === 'freeroam') {
      this.hazards = [];
      this.patients = [];
      this.levelDef.districtId = districtId;
      this.spawnMissionDisastersAndPatients();
    }
    this.pushNotification('dispatch', `Relocated command unit to ${dist.name}.`);
    return true;
  }

  public deployOrSwitchVehicle(vehicleId: string, asAiDispatch = false, targetHazardId?: string): DeployedUnit {
    const def = getVehicleById(vehicleId);
    const stationBase =
      def.category === 'fire'
        ? this.currentDistrict.fireStation
        : def.category === 'police'
        ? this.currentDistrict.policeStation
        : this.currentDistrict.hospital;

    const spawnPos = asAiDispatch
      ? this.alignToNearestStreet(stationBase.x, stationBase.z)
      : this.alignToNearestStreet(this.getPlayerPosition().x + 6, this.getPlayerPosition().z + 6);

    if (!asAiDispatch) {
      // Swap player's primary vehicle in-place while preserving onboard patients if capacity permits
      const current = this.getActiveUnit();
      if (current.onboardPatientIds.length <= def.patientCapacity) {
        current.vehicleId = def.id;
        current.def = def;
        current.fuel = def.fuelCapacity;
        current.health = def.maxHealth;
        current.waterLiters = def.waterCapacityLiters;
        this.controlMode = 'driving';
        this.pushNotification('dispatch', `Deployed ${def.name} (${def.abilityName}).`);
        return current;
      }
    }

    const unit: DeployedUnit = {
      instanceId: `unit-${Date.now()}-${Math.floor(Math.random() * 999)}`,
      vehicleId: def.id,
      def,
      x: spawnPos.x + (this.units.length % 4) * 5,
      z: spawnPos.z,
      heading: 0,
      speed: 0,
      fuel: def.fuelCapacity,
      health: def.maxHealth,
      waterLiters: def.waterCapacityLiters,
      sirenOn: asAiDispatch,
      abilityActive: false,
      abilityTimer: 0,
      onboardPatientIds: [],
      aiControlled: asAiDispatch,
      aiTargetHazardId: targetHazardId ?? (this.hazards.find((h) => h.intensity > 0)?.id ?? null),
      aiStatusText: asAiDispatch ? 'En route to emergency scene' : 'Direct Commander Control',
    };

    this.units.push(unit);
    if (!asAiDispatch) {
      this.activeUnitId = unit.instanceId;
      this.controlMode = 'driving';
    } else {
      this.pushNotification('dispatch', `Control Room dispatched ${def.name} from ${stationBase.name}!`);
    }
    return unit;
  }

  public takeControlOfUnit(instanceId: string): void {
    const target = this.units.find((u) => u.instanceId === instanceId);
    if (!target) return;
    target.aiControlled = false;
    target.aiStatusText = 'Direct Commander Control';
    this.activeUnitId = target.instanceId;
    this.controlMode = 'driving';
    this.rescuer.insideBuilding = null;
    this.pushNotification('dispatch', `Assumed direct 3D control of ${target.def.name}.`);
  }

  public toggleSiren(): boolean {
    const u = this.getActiveUnit();
    u.sirenOn = !u.sirenOn;
    return u.sirenOn;
  }

  // Toggle nearby building door (F key or UI button)
  public toggleNearestDoor(): { toggled: boolean; opened: boolean; building?: BuildingRecord } {
    const pos = this.getPlayerPosition();
    const buildings = this.world.getBuildingsNear(pos.x, pos.z, 1);
    let nearest: BuildingRecord | null = null;
    let bestDist = 9.5;

    for (const b of buildings) {
      if (!b.enterable) continue;
      const d = Math.hypot(b.doorX - pos.x, b.doorZ - pos.z);
      if (d < bestDist) {
        bestDist = d;
        nearest = b;
      }
    }

    if (!nearest) return { toggled: false, opened: false };

    const nextOpen = !this.doorsOpen[nearest.id];
    this.doorsOpen[nearest.id] = nextOpen;
    this.onDoorToggled?.(nearest.id, nextOpen);
    this.pushNotification(
      'dispatch',
      `${nextOpen ? 'Opened' : 'Closed'} entrance door at ${nearest.label} (${nearest.address}).`
    );
    return { toggled: true, opened: nextOpen, building: nearest };
  }

  // Step inside or exit building doorway directly (G key or walking through open door)
  public enterOrExitNearestBuilding(): boolean {
    if (this.controlMode !== 'on_foot') {
      // Automatically step out of vehicle first if parked near a door
      const u = this.getActiveUnit();
      if (Math.abs(u.speed) < 3.5) {
        this.controlMode = 'on_foot';
        this.rescuer.x = u.x + 2.8;
        this.rescuer.z = u.z;
      } else {
        return false;
      }
    }

    if (this.rescuer.insideBuilding) {
      const b = this.rescuer.insideBuilding;
      this.doorsOpen[b.id] = true;
      this.rescuer.x = b.doorX;
      this.rescuer.z = b.doorZ + (b.doorSide === 'south' ? 2.6 : -2.6);
      this.rescuer.insideBuilding = null;
      this.pushNotification('dispatch', `Exited ${b.label} onto street.`);
      return true;
    }

    const buildings = this.world.getBuildingsNear(this.rescuer.x, this.rescuer.z, 1);
    for (const b of buildings) {
      if (!b.enterable) continue;
      const d = Math.hypot(b.doorX - this.rescuer.x, b.doorZ - this.rescuer.z);
      if (d < 8.5) {
        this.doorsOpen[b.id] = true;
        this.onDoorToggled?.(b.id, true);
        this.rescuer.x = b.doorX;
        this.rescuer.z = b.doorZ + (b.doorSide === 'south' ? -3.0 : 3.0);
        this.rescuer.insideBuilding = b;
        this.pushNotification(
          'dispatch',
          `Entered ${b.label} (${b.residentialHomes > 0 ? `${b.residentialHomes} residential homes` : 'Commercial/Civic interior'}).`
        );
        return true;
      }
    }
    return false;
  }

  public getNearestPatient(maxRange = 6.5): PatientEntity | null {
    const pos = this.getPlayerPosition();
    let best: PatientEntity | null = null;
    let bestDist = maxRange;
    for (const p of this.patients) {
      if (p.status === 'admitted' || p.status === 'deceased' || p.status === 'onboard') continue;
      if (p.id === this.rescuer.carryingPatientId) continue;
      const d = Math.hypot(p.x - pos.x, p.z - pos.z);
      if (d < bestDist) {
        bestDist = d;
        best = p;
      }
    }
    return best;
  }

  public performTriageStep(patientId: string, expectedStep?: number): boolean {
    const pat = this.patients.find((p) => p.id === patientId);
    if (!pat || pat.status === 'admitted' || pat.status === 'deceased') return false;
    if (pat.trappedUnderHazardId) {
      const trap = this.hazards.find((h) => h.id === pat.trappedUnderHazardId);
      if (trap && trap.intensity > 25) {
        this.pushNotification('warning', `Clear ${trap.title} wreckage/rubble (<25%) before extracting ${pat.name}!`);
        return false;
      }
      pat.trappedUnderHazardId = null;
    }
    if (expectedStep !== undefined && pat.treatmentStep !== expectedStep) {
      return false;
    }

    pat.inspected = true;
    pat.treatmentStep = Math.min(3, pat.treatmentStep + 1);
    pat.health = Math.min(100, pat.health + 10);
    this.onPatientAction?.(pat.id, 'treat');

    if (pat.treatmentStep >= 3 && pat.status === 'waiting') {
      pat.status = 'treated';
      this.score += 65;
      this.pushNotification('medical', `${pat.name} stabilized! Press E to carry patient to ambulance.`);
    }
    return true;
  }

  // Contextual E action: exit/enter vehicle, interact with indoor object, inspect/pickup patient, load ambulance, admit at hospital
  public performContextualAction(): string {
    const unit = this.getActiveUnit();

    // 1. If driving and near a Hospital Emergency Bay with onboard patients -> Admit to Hospital!
    const nearestDistrictHosp = MUMBAI_DISTRICTS.reduce((best, d) => {
      const dist = Math.hypot(d.hospital.x - unit.x, d.hospital.z - unit.z);
      return dist < best.dist ? { d, dist } : best;
    }, { d: this.currentDistrict, dist: Infinity });

    if (
      this.controlMode === 'driving' &&
      unit.onboardPatientIds.length > 0 &&
      nearestDistrictHosp.dist < 32 &&
      Math.abs(unit.speed) < 5
    ) {
      let admittedNow = 0;
      for (const pid of [...unit.onboardPatientIds]) {
        const pat = this.patients.find((p) => p.id === pid);
        if (pat) {
          pat.status = 'admitted';
          pat.onboardVehicleInstanceId = null;
          const bonus = pat.severity === 'critical' ? 500 : pat.severity === 'severe' ? 350 : 220;
          this.score += bonus;
          admittedNow++;
          this.onPatientAction?.(pat.id, 'admit_hospital');
        }
      }
      unit.onboardPatientIds = [];
      this.pushNotification(
        'success',
        `Admitted ${admittedNow} patient(s) at ${nearestDistrictHosp.d.hospital.name}!`
      );
      this.evaluateWinLoseState();
      return 'hospital_admitted';
    }

    // 2. If driving -> Stop & Step Out on foot (unless flooded boat extracts directly!)
    if (this.controlMode === 'driving') {
      if (unit.def.waterCapable) {
        const waterPat = this.getNearestPatient(14);
        if (waterPat && unit.onboardPatientIds.length < unit.def.patientCapacity) {
          waterPat.status = 'onboard';
          waterPat.treatmentStep = 3;
          waterPat.onboardVehicleInstanceId = unit.instanceId;
          unit.onboardPatientIds.push(waterPat.id);
          this.onPatientAction?.(waterPat.id, 'load_vehicle');
          this.pushNotification('medical', `Rescued ${waterPat.name} aboard Flood Rescue Boat!`);
          return 'boat_pickup';
        }
      }
      if (Math.abs(unit.speed) > 4.5) {
        this.pushNotification('warning', 'Slow down (<15 km/h) before stepping out of the vehicle.');
        return 'too_fast';
      }
      this.controlMode = 'on_foot';
      this.rescuer.x = unit.x + Math.cos(unit.heading) * 3.0;
      this.rescuer.z = unit.z - Math.sin(unit.heading) * 3.0;
      return 'exited_vehicle';
    }

    // 3. On foot while carrying a patient -> Load into nearby medical/rescue vehicle!
    if (this.rescuer.carryingPatientId) {
      const carrierTarget = this.units.find(
        (u) =>
          u.def.patientCapacity > u.onboardPatientIds.length &&
          Math.hypot(u.x - this.rescuer.x, u.z - this.rescuer.z) < 8.5
      );
      if (carrierTarget) {
        const pat = this.patients.find((p) => p.id === this.rescuer.carryingPatientId);
        if (pat) {
          pat.status = 'onboard';
          pat.carriedByPlayerId = null;
          pat.insideBuildingId = null;
          pat.onboardVehicleInstanceId = carrierTarget.instanceId;
          carrierTarget.onboardPatientIds.push(pat.id);
          this.rescuer.carryingPatientId = null;
          this.onPatientAction?.(pat.id, 'load_vehicle');
          this.pushNotification(
            'medical',
            `Loaded ${pat.name} into ${carrierTarget.def.name} (${carrierTarget.onboardPatientIds.length}/${carrierTarget.def.patientCapacity}). Drive to Hospital!`
          );
          return 'loaded_patient';
        }
      } else {
        this.pushNotification(
          'warning',
          'Carry patient to an Ambulance, Transport Van, Mobile Clinic, or Rescue Boat with free berths!'
        );
        return 'need_ambulance';
      }
    }

    // 4. On foot inside a building -> Check interactive interior objects!
    if (this.rescuer.insideBuilding) {
      for (const prop of this.rescuer.insideBuilding.interiorProps) {
        if (!prop.activated && Math.hypot(prop.x - this.rescuer.x, prop.z - this.rescuer.z) < 4.2) {
          prop.activated = true;
          this.score += 50;
          if (prop.kind === 'medkit_cabinet') {
            this.rescuer.medkits += 3;
            this.pushNotification('medical', `Restocked +3 Trauma Kits from ${prop.label}.`);
          } else {
            // Reduce hazard on this building!
            const bHaz = this.hazards.find((h) => h.buildingId === this.rescuer.insideBuilding?.id && h.intensity > 0);
            if (bHaz) {
              bHaz.intensity = Math.max(0, bHaz.intensity - 45);
              this.onHazardDamaged?.(bHaz.id, 45);
            }
            this.pushNotification('success', `Activated ${prop.label} — indoor hazard reduced!`);
          }
          return 'used_interior_prop';
        }
      }
    }

    // 5. On foot near an injured patient -> Inspect / Triage / Pick Up!
    const nearPat = this.getNearestPatient(5.5);
    if (nearPat) {
      if (nearPat.treatmentStep < 3) {
        this.performTriageStep(nearPat.id);
        return 'triaged_patient';
      }
      nearPat.status = 'carried';
      nearPat.insideBuildingId = null;
      this.rescuer.carryingPatientId = nearPat.id;
      this.onPatientAction?.(nearPat.id, 'pickup');
      this.pushNotification('medical', `Carrying ${nearPat.name} on stretcher — walk outside to your ambulance!`);
      return 'picked_up_patient';
    }

    // 6. On foot near active vehicle -> Re-enter driver's seat!
    if (Math.hypot(unit.x - this.rescuer.x, unit.z - this.rescuer.z) < 7.0 && !this.rescuer.insideBuilding) {
      this.controlMode = 'driving';
      return 'entered_vehicle';
    }

    return 'none';
  }

  // Trigger vehicle-specific active equipment (Space/R/X or Ability button)
  public activateVehicleAbility(dt: number): void {
    const u = this.getActiveUnit();
    u.abilityActive = true;
    u.abilityTimer = 0.35;

    const ability = u.def.abilityId;
    if (ability === 'command_radar' || ability === 'life_sonar') {
      this.radarRevealActiveTimer = 18;
    }

    // Medical abilities stabilize/heal nearby & onboard patients
    if (u.def.category === 'medical') {
      for (const p of this.patients) {
        if (p.status === 'admitted' || p.status === 'deceased') continue;
        if (Math.hypot(p.x - u.x, p.z - u.z) < 28 || p.onboardVehicleInstanceId === u.instanceId) {
          p.health = Math.min(100, p.health + 18 * dt);
          if (ability === 'als_stabilize' || ability === 'field_clinic') {
            if (p.treatmentStep < 3 && Math.random() < dt * 1.4) {
              p.treatmentStep = Math.min(3, p.treatmentStep + 1);
              if (p.treatmentStep >= 3 && p.status === 'waiting') p.status = 'treated';
            }
          }
        }
      }
    }

    // Fire, Police, and Disaster vehicle equipment clears matching hazards!
    for (const h of this.hazards) {
      if (h.intensity <= 0) continue;
      const dist = Math.hypot(h.x - u.x, h.z - u.z);
      const maxReach = ability === 'aerial_ladder' || ability === 'deluge_tanker' ? 42 : 30;
      if (dist > maxReach) continue;

      let suppressionRate = 0;
      if (u.def.category === 'fire') {
        if (u.waterLiters <= 0) continue;
        u.waterLiters = Math.max(0, u.waterLiters - 85 * dt);
        if (
          h.type === 'building_fire' ||
          h.type === 'industrial_accident' ||
          h.type === 'gas_leakage' ||
          h.type === 'chemical_emergency'
        ) {
          suppressionRate = ability === 'deluge_tanker' || ability === 'aerial_ladder' ? 48 : 36;
        } else if (ability === 'jaws_foam') {
          suppressionRate = 34;
        } else {
          suppressionRate = 18;
        }
      } else if (u.def.category === 'police') {
        if (
          h.type === 'road_accident' ||
          h.type === 'multi_vehicle_pileup' ||
          h.type === 'gas_leakage' ||
          h.type === 'chemical_emergency'
        ) {
          suppressionRate = 36;
        } else {
          suppressionRate = 14;
        }
      } else if (u.def.category === 'disaster') {
        if (
          h.type === 'earthquake' ||
          h.type === 'building_collapse' ||
          h.type === 'train_accident' ||
          h.type === 'multi_vehicle_pileup' ||
          h.type === 'storm_weather' ||
          h.type === 'flood' ||
          h.type === 'mega_city_emergency'
        ) {
          suppressionRate = ability === 'hydraulic_crane' || ability === 'seismic_breaker' ? 46 : 34;
        } else {
          suppressionRate = 18;
        }
      }

      if (suppressionRate > 0) {
        const delta = suppressionRate * dt;
        const prev = h.intensity;
        h.intensity = Math.max(0, h.intensity - delta);
        this.onHazardDamaged?.(h.id, delta);
        if (prev > 0 && h.intensity === 0) {
          this.hazardsResolvedCount++;
          this.score += 220;
          this.pushNotification('success', `${h.title} neutralized by ${u.def.name}! (+220 pts)`);
        }
      }
    }
  }

  public step(dtRaw: number, input: InputControls): void {
    if (this.paused || this.finished) return;
    const dt = Math.min(0.05, Math.max(0.001, dtRaw));
    this.elapsedSec += dt;

    if (this.autoDayNight) {
      this.timeOfDayHours = (this.timeOfDayHours + dt * 0.035) % 24;
    }

    if (this.radarRevealActiveTimer > 0) {
      this.radarRevealActiveTimer = Math.max(0, this.radarRevealActiveTimer - dt);
    }

    // Smooth door opening/closing hinge animations
    const nearPos = this.getPlayerPosition();
    for (const b of this.world.getBuildingsNear(nearPos.x, nearPos.z, 1)) {
      const target = this.doorsOpen[b.id] ? 1 : 0;
      const cur = this.doorAnimProgress[b.id] ?? 0;
      if (Math.abs(target - cur) > 0.005) {
        this.doorAnimProgress[b.id] = cur + Math.sign(target - cur) * Math.min(Math.abs(target - cur), dt * 3.8);
      } else {
        this.doorAnimProgress[b.id] = target;
      }
    }

    // Update player driving or on-foot physics
    if (this.controlMode === 'driving') {
      this.updatePlayerDriving(dt, input);
    } else {
      this.updateRescuerWalking(dt, input);
    }

    if (input.ability && this.controlMode === 'driving') {
      this.activateVehicleAbility(dt);
    }

    // Decay ability visual timer & update AI dispatched units
    for (const u of this.units) {
      if (u.abilityTimer > 0) {
        u.abilityTimer = Math.max(0, u.abilityTimer - dt);
        if (u.abilityTimer === 0) u.abilityActive = false;
      }
      if (u.aiControlled) {
        this.updateAiUnit(u, dt);
      }

      // Station pit-stop: refuel, refill water & repair near district Fire Station or Hospital
      const nearStation =
        Math.hypot(u.x - this.currentDistrict.fireStation.x, u.z - this.currentDistrict.fireStation.z) < 28 ||
        Math.hypot(u.x - this.currentDistrict.hospital.x, u.z - this.currentDistrict.hospital.z) < 28;
      if (nearStation && Math.abs(u.speed) < 4) {
        u.fuel = Math.min(u.def.fuelCapacity, u.fuel + 18 * dt);
        u.health = Math.min(u.def.maxHealth, u.health + 15 * dt);
        if (u.def.waterCapacityLiters > 0) {
          u.waterLiters = Math.min(u.def.waterCapacityLiters, u.waterLiters + 600 * dt);
        }
      }
    }

    this.updateTrafficAndTrains(dt);
    this.updateDisastersAndPatients(dt);
    this.currentDistrict = findNearestDistrict(nearPos.x, nearPos.z);
    this.evaluateWinLoseState();
  }

  private updatePlayerDriving(dt: number, input: InputControls): void {
    const u = this.getActiveUnit();
    const maxSpeedMps = (u.def.topSpeedKmh / 3.6) * (0.55 + 0.45 * (u.health / u.def.maxHealth));
    const wetGrip = this.weather === 'storm' ? 0.74 : this.weather === 'rain' ? 0.84 : 1.0;

    if (u.fuel > 0) {
      if (input.forward) {
        u.speed += u.def.acceleration * wetGrip * dt;
      } else if (input.backward) {
        u.speed -= u.def.acceleration * 0.72 * wetGrip * dt;
      } else {
        u.speed *= Math.pow(0.28, dt);
      }
    } else {
      u.speed *= Math.pow(0.2, dt);
    }

    if (input.brake) {
      const decel = 28 * wetGrip * dt;
      if (Math.abs(u.speed) <= decel) u.speed = 0;
      else u.speed -= Math.sign(u.speed) * decel;
    }

    // Flood slowdown for non-amphibious vehicles
    const inFloodHazard = this.hazards.some(
      (h) => h.isFloodZone && h.intensity > 20 && Math.hypot(h.x - u.x, h.z - u.z) < h.radius
    );
    const speedCap = inFloodHazard && !u.def.waterCapable ? maxSpeedMps * 0.42 : maxSpeedMps;
    u.speed = Math.max(-speedCap * 0.42, Math.min(speedCap, u.speed));

    if (Math.abs(u.speed) > 0.35) {
      const steerSign = (input.left ? 1 : 0) - (input.right ? 1 : 0);
      const dirFactor = u.speed >= 0 ? 1 : -1;
      u.heading += steerSign * dirFactor * u.def.turnRate * wetGrip * dt;
      u.fuel = Math.max(0, u.fuel - Math.abs(u.speed) * 0.018 * dt);
    }

    const nx = Math.max(-WORLD_HALF_SIZE + 20, Math.min(WORLD_HALF_SIZE - 20, u.x + Math.sin(u.heading) * u.speed * dt));
    const nz = Math.max(-WORLD_HALF_SIZE + 20, Math.min(WORLD_HALF_SIZE - 20, u.z + Math.cos(u.heading) * u.speed * dt));

    // Check natural water bodies (only amphibious flood_rescue_boat can enter lakes/rivers/bay off-bridge)
    const waterCheck = isPointInNaturalWater(nx, nz);
    if (waterCheck.inWater && !u.def.waterCapable) {
      u.speed = -u.speed * 0.35;
      return;
    }

    const hitBuilding = this.world.checkVehicleBuildingCollision(nx, nz, u.def.dimensions.width * 0.48);
    if (hitBuilding) {
      if (Math.abs(u.speed) > 8) {
        u.health = Math.max(20, u.health - Math.abs(u.speed) * 0.45);
      }
      u.speed = -u.speed * 0.3;
      return;
    }

    u.x = nx;
    u.z = nz;

    // Sync carried onboard patients coordinates with their transport vehicle
    for (const pid of u.onboardPatientIds) {
      const pat = this.patients.find((p) => p.id === pid);
      if (pat) {
        pat.x = u.x;
        pat.z = u.z;
      }
    }
  }

  private updateRescuerWalking(dt: number, input: InputControls): void {
    const moveX = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const moveZ = (input.backward ? 1 : 0) - (input.forward ? 1 : 0);
    const len = Math.hypot(moveX, moveZ);
    if (len < 0.01) return;

    const walkSpeed = this.rescuer.carryingPatientId ? 6.4 : 8.6;
    const vx = (moveX / len) * walkSpeed;
    const vz = (moveZ / len) * walkSpeed;
    this.rescuer.heading = Math.atan2(vx, vz);

    const tryX = this.rescuer.x + vx * dt;
    const tryZ = this.rescuer.z + vz * dt;

    const colBoth = this.world.checkPedestrianCollision(tryX, tryZ, 0.55, this.doorsOpen);
    if (!colBoth.blocked) {
      this.rescuer.x = tryX;
      this.rescuer.z = tryZ;
      this.rescuer.insideBuilding = colBoth.insideBuilding;
    } else {
      // Slide along X or Z wall smoothly
      const colX = this.world.checkPedestrianCollision(tryX, this.rescuer.z, 0.55, this.doorsOpen);
      if (!colX.blocked) {
        this.rescuer.x = tryX;
        this.rescuer.insideBuilding = colX.insideBuilding;
      } else {
        const colZ = this.world.checkPedestrianCollision(this.rescuer.x, tryZ, 0.55, this.doorsOpen);
        if (!colZ.blocked) {
          this.rescuer.z = tryZ;
          this.rescuer.insideBuilding = colZ.insideBuilding;
        }
      }
    }

    if (this.rescuer.carryingPatientId) {
      const pat = this.patients.find((p) => p.id === this.rescuer.carryingPatientId);
      if (pat) {
        pat.x = this.rescuer.x - Math.sin(this.rescuer.heading) * 1.1;
        pat.z = this.rescuer.z - Math.cos(this.rescuer.heading) * 1.1;
      }
    }
  }

  private updateAiUnit(u: DeployedUnit, dt: number): void {
    let target = this.hazards.find((h) => h.id === u.aiTargetHazardId && h.intensity > 0);
    if (!target) {
      target = this.hazards.find((h) => h.intensity > 0);
      u.aiTargetHazardId = target?.id ?? null;
    }

    if (!target) {
      u.speed = 0;
      u.abilityActive = false;
      u.aiStatusText = 'Scene Clear — Standing By';
      return;
    }

    const dx = target.x - u.x;
    const dz = target.z - u.z;
    const dist = Math.hypot(dx, dz);

    if (dist > 20) {
      u.heading = Math.atan2(dx, dz);
      u.speed = 22;
      u.x += (dx / dist) * u.speed * dt;
      u.z += (dz / dist) * u.speed * dt;
      u.abilityActive = false;
      u.aiStatusText = `Responding to ${target.title} (${Math.round(dist)}m)`;
    } else {
      u.speed = 0;
      u.abilityActive = true;
      u.abilityTimer = 0.4;
      u.aiStatusText = `Suppressing ${target.title} (${Math.round(target.intensity)}%)`;
      const prev = target.intensity;
      target.intensity = Math.max(0, target.intensity - 16 * dt);
      if (prev > 0 && target.intensity === 0) {
        this.hazardsResolvedCount++;
        this.score += 180;
        this.pushNotification('success', `AI Unit (${u.def.shortName}) cleared ${target.title}!`);
      }
    }
  }

  private updateTrafficAndTrains(dt: number): void {
    const activeUnit = this.getActiveUnit();
    for (const car of this.traffic) {
      const sirenDist = activeUnit.sirenOn ? Math.hypot(car.x - activeUnit.x, car.z - activeUnit.z) : 999;
      if (sirenDist < 42) {
        car.speed = Math.max(2.5, car.speed - 14 * dt);
        car.pullOffset = Math.min(2.6, car.pullOffset + 3.5 * dt);
      } else {
        car.speed = Math.min(car.baseSpeed, car.speed + 8 * dt);
        car.pullOffset = Math.max(0, car.pullOffset - 2.0 * dt);
      }

      if (car.axis === 'x') {
        car.x += car.dir * car.speed * dt;
        if (car.x - activeUnit.x > 240) car.x -= 480;
        if (car.x - activeUnit.x < -240) car.x += 480;
      } else {
        car.z += car.dir * car.speed * dt;
        if (car.z - activeUnit.z > 240) car.z -= 480;
        if (car.z - activeUnit.z < -240) car.z += 480;
      }
    }

    for (const tr of this.trains) {
      tr.z += tr.dir * tr.speed * dt;
      if (tr.z > 3200) tr.dir = -1;
      if (tr.z < -3200) tr.dir = 1;
    }
  }

  private updateDisastersAndPatients(dt: number): void {
    // Periodic seismic tremor during Earthquake missions
    const hasQuake = this.hazards.some((h) => h.type === 'earthquake' && h.intensity > 0);
    if (hasQuake && Math.floor(this.elapsedSec) % 16 === 8) {
      this.quakeShakeIntensity = 0.65;
    } else {
      this.quakeShakeIntensity = Math.max(0, this.quakeShakeIntensity - dt * 1.4);
    }

    // Dynamic fire / flood / gas spread
    for (const h of this.hazards) {
      if (h.intensity <= 0) continue;
      const meta = getDisasterMeta(h.type);
      if (meta.spreadsOverTime && this.mode !== 'freeroam') {
        h.intensity = Math.min(100, h.intensity + 0.55 * dt);
      }
      if (h.isFloodZone) {
        h.radius = 28 + (h.intensity / 100) * 18;
      }
    }

    // Patient health decay (only in timed campaign missions; halted by ALS Ambulance / Mobile Clinic!)
    if (this.mode === 'campaign') {
      for (const p of this.patients) {
        if (p.status === 'admitted' || p.status === 'deceased') continue;
        let decayRate =
          p.severity === 'critical'
            ? 0.28
            : p.severity === 'severe'
            ? 0.16
            : p.severity === 'moderate'
            ? 0.08
            : 0.03;

        if (p.treatmentStep >= 3) decayRate *= 0.25;
        if (p.status === 'onboard') {
          const hostUnit = this.units.find((u) => u.instanceId === p.onboardVehicleInstanceId);
          if (hostUnit?.vehicleId === 'ambulance_als' || hostUnit?.vehicleId === 'mobile_medical_unit') {
            decayRate = 0;
          } else {
            decayRate *= 0.2;
          }
        }

        p.health = Math.max(0, p.health - decayRate * dt);
        if (p.health <= 0) {
          p.status = 'deceased';
          this.pushNotification('warning', `CRITICAL LOSS: Patient ${p.name} succumbed to injuries!`);
        }
      }
    }
  }

  private evaluateWinLoseState(): void {
    if (this.mode !== 'campaign' || this.finished) return;

    const admitted = this.patients.filter((p) => p.status === 'admitted').length;
    const deceased = this.patients.filter((p) => p.status === 'deceased').length;
    const remaining = this.patients.length - admitted - deceased;

    if (admitted >= this.levelDef.rescueTarget && remaining === 0) {
      this.finished = true;
      this.passed = true;
      return;
    }

    if (remaining === 0 && admitted < this.levelDef.rescueTarget) {
      this.finished = true;
      this.passed = false;
      return;
    }

    if (this.elapsedSec >= this.levelDef.timeLimitSec) {
      this.finished = true;
      this.passed = admitted >= this.levelDef.rescueTarget;
    }
  }
}
