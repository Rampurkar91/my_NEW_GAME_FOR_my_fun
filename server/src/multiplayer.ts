import { Server, Socket } from 'socket.io';
import { cppBridge } from './cppBridge.js';
import { GameDatabase } from './db.js';

export interface RoomPlayer {
  playerId: string;
  socketId: string;
  callsign: string;
  isHost: boolean;
  connected: boolean;
  ready: boolean;
  role: 'medical' | 'fire' | 'police' | 'disaster';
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
  score: number;
  rescues: number;
  hazardsCleared: number;
}

export interface SharedHazard {
  id: string;
  type: string;
  x: number;
  z: number;
  intensity: number; // 0..100 (0 = resolved)
  maxIntensity: number;
  buildingId?: string;
  resolvedBy?: string;
}

export interface SharedPatient {
  id: string;
  name: string;
  severity: 'critical' | 'severe' | 'moderate' | 'minor';
  injuryType: string;
  health: number; // 0..100
  x: number;
  z: number;
  insideBuildingId: string | null;
  status: 'waiting' | 'treated' | 'carried' | 'in_vehicle' | 'admitted' | 'deceased';
  treatmentStep: number; // 0..3
  holderPlayerId: string | null;
}

export interface MultiplayerRoom {
  roomCode: string;
  status: 'lobby' | 'active' | 'completed';
  hostPlayerId: string;
  levelNumber: number; // 1..900
  districtId: string;
  weather: string;
  timeOfDay: string;
  missionTitle: string;
  disasters: string[];
  timeLimitSec: number;
  elapsedSec: number;
  rescueTarget: number;
  teamScore: number;
  players: Map<string, RoomPlayer>;
  doorsOpen: Record<string, boolean>;
  hazards: Map<string, SharedHazard>;
  patients: Map<string, SharedPatient>;
  chatLog: Array<{ id: string; sender: string; text: string; ts: number }>;
  createdAt: number;
}

const DISTRICT_CENTERS: Record<string, { x: number; z: number }> = {
  colaba: { x: -2400, z: 2800 },
  marine_drive: { x: -2200, z: 1400 },
  worli_sealink: { x: -2400, z: 0 },
  dharavi: { x: -600, z: 300 },
  dadar: { x: -700, z: 1300 },
  bkc: { x: -400, z: -800 },
  juhu: { x: -2200, z: -1600 },
  andheri_air: { x: -500, z: -2100 },
  powai: { x: 1100, z: -2200 },
  mithi_river: { x: 1100, z: -500 },
  chembur_ind: { x: 1200, z: 1100 },
  navi_mumbai: { x: 2600, z: 400 },
};

const PATIENT_NAMES = [
  'Aarav Kulkarni', 'Priya Deshmukh', 'Rohan Sawant', 'Meera Joshi',
  'Vikram Patil', 'Ananya Nair', 'Siddharth Rao', 'Kavita Sharma',
  'Devendra More', 'Neha Chavan', 'Farhan Shaikh', 'Sunita Gokhale',
];

const INJURY_LABELS: Record<string, string> = {
  building_fire: 'Smoke Inhalation & 2nd-Degree Burns',
  road_accident: 'Blunt Chest Trauma & Fracture',
  train_accident: 'Crush Syndrome & Lacerations',
  flood: 'Hypothermia & Near-Drowning',
  earthquake: 'Spinal Compression & Concussion',
  building_collapse: 'Rubble Entrapment & Limb Trauma',
  industrial_accident: 'Thermal Blast Burn & Shock',
  gas_leakage: 'Acute Hypoxia & Gas Exposure',
  chemical_emergency: 'Chemical Airway Irritation',
  multi_vehicle_pileup: 'Whiplash & Polytrauma',
  storm_weather: 'Flying Debris Contusion',
  mega_city_emergency: 'Critical Multi-System Trauma',
};

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function normalizeRoomCode(raw: string): string {
  return String(raw || '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);
}

export class MultiplayerManager {
  private io: Server;
  private db: GameDatabase;
  private rooms = new Map<string, MultiplayerRoom>();
  private socketToRoom = new Map<string, { roomCode: string; playerId: string }>();
  private tickTimer: NodeJS.Timeout;

  constructor(io: Server, db: GameDatabase) {
    this.io = io;
    this.db = db;
    this.bindHandlers();
    this.tickTimer = setInterval(() => this.serverTick(), 1000);
  }

  private generateUniqueCode(): string {
    for (let attempt = 0; attempt < 50; attempt++) {
      let code = '';
      for (let i = 0; i < 6; i++) {
        code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
      }
      if (!this.rooms.has(code)) return code;
    }
    return `DRC${Math.floor(100 + Math.random() * 899)}`;
  }

  private serializeRoom(room: MultiplayerRoom) {
    return {
      roomCode: room.roomCode,
      status: room.status,
      hostPlayerId: room.hostPlayerId,
      levelNumber: room.levelNumber,
      districtId: room.districtId,
      weather: room.weather,
      timeOfDay: room.timeOfDay,
      missionTitle: room.missionTitle,
      disasters: room.disasters,
      timeLimitSec: room.timeLimitSec,
      elapsedSec: room.elapsedSec,
      rescueTarget: room.rescueTarget,
      teamScore: room.teamScore,
      players: [...room.players.values()],
      doorsOpen: room.doorsOpen,
      hazards: [...room.hazards.values()],
      patients: [...room.patients.values()],
      chatLog: room.chatLog.slice(-30),
    };
  }

  private async populateMissionEntities(room: MultiplayerRoom): Promise<void> {
    const levelDef = await cppBridge.getLevel(room.levelNumber);
    room.missionTitle = levelDef.missionTitle;
    room.disasters = levelDef.disasters;
    room.timeLimitSec = levelDef.timeLimitSec;
    room.rescueTarget = levelDef.rescueTarget;
    room.elapsedSec = 0;
    room.teamScore = 0;
    room.doorsOpen = {};
    room.hazards.clear();
    room.patients.clear();

    const center = DISTRICT_CENTERS[room.districtId] ?? DISTRICT_CENTERS.dadar;

    // Generate deterministic shared hazards around the selected district
    for (let i = 0; i < levelDef.hazardCount; i++) {
      const angle = (i / Math.max(1, levelDef.hazardCount)) * Math.PI * 2 + 0.4;
      const radius = 55 + (i % 3) * 42;
      const hx = Math.round(center.x + Math.cos(angle) * radius);
      const hz = Math.round(center.z + Math.sin(angle) * radius);
      const dtype = levelDef.disasters[i % levelDef.disasters.length] ?? 'building_fire';
      const id = `mp-haz-${i + 1}`;
      room.hazards.set(id, {
        id,
        type: dtype,
        x: hx,
        z: hz,
        intensity: 100,
        maxIntensity: 100,
      });
    }

    // Generate deterministic shared patients
    const severities: Array<'critical' | 'severe' | 'moderate' | 'minor'> = [
      'critical',
      'severe',
      'moderate',
      'minor',
    ];
    for (let i = 0; i < levelDef.totalPatients; i++) {
      const angle = (i / Math.max(1, levelDef.totalPatients)) * Math.PI * 2 + 0.15;
      const radius = 48 + (i % 4) * 36;
      const px = Math.round(center.x + Math.cos(angle) * radius);
      const pz = Math.round(center.z + Math.sin(angle) * radius);
      const sev = i < levelDef.criticalPatients ? 'critical' : severities[(i + 1) % severities.length];
      const primaryDisaster = levelDef.disasters[i % levelDef.disasters.length] ?? 'building_fire';
      const id = `mp-pat-${i + 1}`;
      room.patients.set(id, {
        id,
        name: PATIENT_NAMES[i % PATIENT_NAMES.length],
        severity: sev,
        injuryType: INJURY_LABELS[primaryDisaster] ?? 'Emergency Trauma',
        health: sev === 'critical' ? 68 : sev === 'severe' ? 80 : 92,
        x: px,
        z: pz,
        insideBuildingId: null,
        status: 'waiting',
        treatmentStep: 0,
        holderPlayerId: null,
      });
    }

    // Place players around district emergency staging plaza
    let idx = 0;
    for (const p of room.players.values()) {
      p.x = center.x - 18 + idx * 10;
      p.y = 0;
      p.z = center.z - 22;
      p.heading = 0;
      p.speed = 0;
      p.mode = 'driving';
      p.carryingPatientId = null;
      p.insideBuildingId = null;
      p.score = 0;
      p.rescues = 0;
      p.hazardsCleared = 0;
      idx++;
    }
  }

  private bindHandlers(): void {
    this.io.on('connection', (socket: Socket) => {
      socket.on('room:create', async (payload, ack) => {
        try {
          const playerId = String(payload?.playerId || socket.id).slice(0, 64);
          const callsign = String(payload?.callsign || 'Host Commander').trim().slice(0, 28);
          const levelNumber = Math.max(1, Math.min(900, Number(payload?.levelNumber) || 1));
          const levelDef = await cppBridge.getLevel(levelNumber);
          const districtId = String(payload?.districtId || levelDef.districtId);
          const weather = String(payload?.weather || levelDef.weather);
          const role = (payload?.role as RoomPlayer['role']) || 'medical';
          const vehicleId = String(payload?.vehicleId || 'ambulance_basic');

          const roomCode = this.generateUniqueCode();
          const center = DISTRICT_CENTERS[districtId] ?? DISTRICT_CENTERS.dadar;

          const hostPlayer: RoomPlayer = {
            playerId,
            socketId: socket.id,
            callsign,
            isHost: true,
            connected: true,
            ready: true,
            role,
            vehicleId,
            x: center.x,
            y: 0,
            z: center.z,
            heading: 0,
            speed: 0,
            mode: 'driving',
            sirenOn: false,
            abilityActive: false,
            insideBuildingId: null,
            carryingPatientId: null,
            score: 0,
            rescues: 0,
            hazardsCleared: 0,
          };

          const room: MultiplayerRoom = {
            roomCode,
            status: 'lobby',
            hostPlayerId: playerId,
            levelNumber,
            districtId,
            weather,
            timeOfDay: levelDef.timeOfDay,
            missionTitle: levelDef.missionTitle,
            disasters: levelDef.disasters,
            timeLimitSec: levelDef.timeLimitSec,
            elapsedSec: 0,
            rescueTarget: levelDef.rescueTarget,
            teamScore: 0,
            players: new Map([[playerId, hostPlayer]]),
            doorsOpen: {},
            hazards: new Map(),
            patients: new Map(),
            chatLog: [
              {
                id: `sys-${Date.now()}`,
                sender: 'DISPATCH HQ',
                text: `Room ${roomCode} opened by ${callsign}. Share code with teammates!`,
                ts: Date.now(),
              },
            ],
            createdAt: Date.now(),
          };

          this.rooms.set(roomCode, room);
          this.socketToRoom.set(socket.id, { roomCode, playerId });
          await socket.join(roomCode);

          const serialized = this.serializeRoom(room);
          if (typeof ack === 'function') ack({ ok: true, room: serialized });
        } catch (err) {
          if (typeof ack === 'function') ack({ ok: false, error: (err as Error).message });
        }
      });

      socket.on('room:join', async (payload, ack) => {
        const roomCode = normalizeRoomCode(payload?.roomCode);
        const room = this.rooms.get(roomCode);
        if (!room) {
          if (typeof ack === 'function') {
            ack({ ok: false, error: `Room code "${roomCode || '?'}" not found. Check the code with your host.` });
          }
          return;
        }

        const playerId = String(payload?.playerId || socket.id).slice(0, 64);
        const callsign = String(payload?.callsign || 'Responder').trim().slice(0, 28);

        let player = room.players.get(playerId);
        if (player) {
          // Reconnect support: restore existing player slot, score, and vehicle!
          player.socketId = socket.id;
          player.connected = true;
          player.callsign = callsign || player.callsign;
        } else {
          if (room.players.size >= 8) {
            if (typeof ack === 'function') ack({ ok: false, error: 'Room is at maximum 8-responder capacity.' });
            return;
          }
          const defaultVehiclesBySlot = [
            'ambulance_basic',
            'fire_engine',
            'police_car',
            'heavy_rescue',
            'flood_rescue_boat',
            'ladder_fire_truck',
            'crane_recovery',
            'mobile_medical_unit',
          ];
          const defaultRolesBySlot: Array<RoomPlayer['role']> = ['medical', 'fire', 'police', 'disaster'];
          const slotIndex = room.players.size;
          const center = DISTRICT_CENTERS[room.districtId] ?? DISTRICT_CENTERS.dadar;

          player = {
            playerId,
            socketId: socket.id,
            callsign,
            isHost: false,
            connected: true,
            ready: true,
            role: (payload?.role as RoomPlayer['role']) || defaultRolesBySlot[slotIndex % 4],
            vehicleId: String(payload?.vehicleId || defaultVehiclesBySlot[slotIndex % defaultVehiclesBySlot.length]),
            x: center.x + slotIndex * 8,
            y: 0,
            z: center.z - 16,
            heading: 0,
            speed: 0,
            mode: 'driving',
            sirenOn: false,
            abilityActive: false,
            insideBuildingId: null,
            carryingPatientId: null,
            score: 0,
            rescues: 0,
            hazardsCleared: 0,
          };
          room.players.set(playerId, player);
        }

        this.socketToRoom.set(socket.id, { roomCode, playerId });
        await socket.join(roomCode);

        room.chatLog.push({
          id: `join-${Date.now()}-${Math.random()}`,
          sender: 'DISPATCH HQ',
          text: `${player.callsign} joined room ${roomCode} (${player.vehicleId}).`,
          ts: Date.now(),
        });

        const serialized = this.serializeRoom(room);
        this.io.to(roomCode).emit('room:updated', serialized);
        if (typeof ack === 'function') ack({ ok: true, room: serialized });
      });

      socket.on('room:select_loadout', (payload, ack) => {
        const ref = this.socketToRoom.get(socket.id);
        if (!ref) return;
        const room = this.rooms.get(ref.roomCode);
        if (!room) return;
        const player = room.players.get(ref.playerId);
        if (!player) return;

        if (payload?.role) player.role = payload.role;
        if (payload?.vehicleId) player.vehicleId = String(payload.vehicleId);
        if (typeof payload?.ready === 'boolean') player.ready = payload.ready;
        if (payload?.callsign) player.callsign = String(payload.callsign).trim().slice(0, 28) || player.callsign;

        const serialized = this.serializeRoom(room);
        this.io.to(room.roomCode).emit('room:updated', serialized);
        if (typeof ack === 'function') ack({ ok: true, room: serialized });
      });

      socket.on('room:configure', async (payload, ack) => {
        const ref = this.socketToRoom.get(socket.id);
        if (!ref) return;
        const room = this.rooms.get(ref.roomCode);
        if (!room || room.hostPlayerId !== ref.playerId) return;

        if (payload?.levelNumber !== undefined) {
          room.levelNumber = Math.max(1, Math.min(900, Number(payload.levelNumber) || 1));
          const levelDef = await cppBridge.getLevel(room.levelNumber);
          room.missionTitle = levelDef.missionTitle;
          room.disasters = levelDef.disasters;
          room.districtId = payload?.districtId ? String(payload.districtId) : levelDef.districtId;
          room.weather = payload?.weather ? String(payload.weather) : levelDef.weather;
        } else {
          if (payload?.districtId) room.districtId = String(payload.districtId);
          if (payload?.weather) room.weather = String(payload.weather);
        }

        const serialized = this.serializeRoom(room);
        this.io.to(room.roomCode).emit('room:updated', serialized);
        if (typeof ack === 'function') ack({ ok: true, room: serialized });
      });

      socket.on('room:start', async (_payload, ack) => {
        const ref = this.socketToRoom.get(socket.id);
        if (!ref) return;
        const room = this.rooms.get(ref.roomCode);
        if (!room || room.hostPlayerId !== ref.playerId) {
          if (typeof ack === 'function') ack({ ok: false, error: 'Only the host can start the mission.' });
          return;
        }

        await this.populateMissionEntities(room);
        room.status = 'active';
        room.chatLog.push({
          id: `start-${Date.now()}`,
          sender: 'DISPATCH HQ',
          text: `EMERGENCY ALERT: ${room.missionTitle} in ${room.districtId.toUpperCase()} — All units deploy!`,
          ts: Date.now(),
        });

        const serialized = this.serializeRoom(room);
        this.io.to(room.roomCode).emit('mission:started', serialized);
        if (typeof ack === 'function') ack({ ok: true, room: serialized });
      });

      socket.on('player:state', (state) => {
        const ref = this.socketToRoom.get(socket.id);
        if (!ref) return;
        const room = this.rooms.get(ref.roomCode);
        if (!room) return;
        const player = room.players.get(ref.playerId);
        if (!player) return;

        if (typeof state?.x === 'number') player.x = state.x;
        if (typeof state?.y === 'number') player.y = state.y;
        if (typeof state?.z === 'number') player.z = state.z;
        if (typeof state?.heading === 'number') player.heading = state.heading;
        if (typeof state?.speed === 'number') player.speed = state.speed;
        if (state?.mode === 'driving' || state?.mode === 'on_foot') player.mode = state.mode;
        if (typeof state?.vehicleId === 'string') player.vehicleId = state.vehicleId;
        if (typeof state?.sirenOn === 'boolean') player.sirenOn = state.sirenOn;
        if (typeof state?.abilityActive === 'boolean') player.abilityActive = state.abilityActive;
        if (state?.insideBuildingId !== undefined) player.insideBuildingId = state.insideBuildingId;
        if (state?.carryingPatientId !== undefined) player.carryingPatientId = state.carryingPatientId;

        socket.to(room.roomCode).emit('player:moved', {
          playerId: player.playerId,
          callsign: player.callsign,
          role: player.role,
          vehicleId: player.vehicleId,
          x: player.x,
          y: player.y,
          z: player.z,
          heading: player.heading,
          speed: player.speed,
          mode: player.mode,
          sirenOn: player.sirenOn,
          abilityActive: player.abilityActive,
          insideBuildingId: player.insideBuildingId,
          carryingPatientId: player.carryingPatientId,
        });
      });

      socket.on('door:toggle', (payload) => {
        const ref = this.socketToRoom.get(socket.id);
        if (!ref) return;
        const room = this.rooms.get(ref.roomCode);
        if (!room) return;
        const doorId = String(payload?.doorId || '');
        if (!doorId) return;
        const isOpen = typeof payload?.open === 'boolean' ? payload.open : !room.doorsOpen[doorId];
        room.doorsOpen[doorId] = isOpen;
        this.io.to(room.roomCode).emit('door:updated', { doorId, open: isOpen, by: ref.playerId });
      });

      socket.on('hazard:action', (payload) => {
        const ref = this.socketToRoom.get(socket.id);
        if (!ref) return;
        const room = this.rooms.get(ref.roomCode);
        if (!room) return;
        const player = room.players.get(ref.playerId);
        const hazard = room.hazards.get(String(payload?.hazardId || ''));
        if (!hazard || hazard.intensity <= 0) return;

        const delta = Math.max(1, Math.min(100, Number(payload?.amount) || 20));
        hazard.intensity = Math.max(0, hazard.intensity - delta);
        if (hazard.intensity === 0 && !hazard.resolvedBy) {
          hazard.resolvedBy = ref.playerId;
          room.teamScore += 200;
          if (player) {
            player.score += 200;
            player.hazardsCleared += 1;
          }
        }
        this.io.to(room.roomCode).emit('hazard:updated', {
          hazard,
          teamScore: room.teamScore,
          playerScore: player?.score ?? 0,
          playerId: ref.playerId,
        });
      });

      socket.on('patient:action', (payload, ack) => {
        const ref = this.socketToRoom.get(socket.id);
        if (!ref) return;
        const room = this.rooms.get(ref.roomCode);
        if (!room) return;
        const player = room.players.get(ref.playerId);
        const patient = room.patients.get(String(payload?.patientId || ''));
        if (!patient || !player) {
          if (typeof ack === 'function') ack({ ok: false });
          return;
        }

        const action = String(payload?.action || '');
        if (action === 'treat') {
          patient.treatmentStep = Math.min(3, patient.treatmentStep + 1);
          patient.health = Math.min(100, patient.health + 12);
          if (patient.treatmentStep >= 3 && patient.status === 'waiting') {
            patient.status = 'treated';
            player.score += 60;
            room.teamScore += 60;
          }
        } else if (action === 'pickup') {
          if (patient.holderPlayerId && patient.holderPlayerId !== player.playerId) {
            if (typeof ack === 'function') {
              ack({ ok: false, error: 'Another teammate is already assisting this patient.' });
            }
            return;
          }
          patient.holderPlayerId = player.playerId;
          patient.status = 'carried';
          player.carryingPatientId = patient.id;
        } else if (action === 'load_vehicle') {
          patient.holderPlayerId = player.playerId;
          patient.status = 'in_vehicle';
          player.carryingPatientId = null;
        } else if (action === 'admit_hospital') {
          if (patient.status !== 'admitted') {
            patient.status = 'admitted';
            patient.holderPlayerId = null;
            player.carryingPatientId = null;
            const pts = patient.severity === 'critical' ? 400 : patient.severity === 'severe' ? 300 : 220;
            player.score += pts;
            player.rescues += 1;
            room.teamScore += pts;
          }
        }

        this.io.to(room.roomCode).emit('patient:updated', {
          patient,
          teamScore: room.teamScore,
          player: {
            playerId: player.playerId,
            score: player.score,
            rescues: player.rescues,
          },
        });

        this.checkRoomCompletion(room);
        if (typeof ack === 'function') ack({ ok: true, patient });
      });

      socket.on('dispatch:ping', (payload) => {
        const ref = this.socketToRoom.get(socket.id);
        if (!ref) return;
        const room = this.rooms.get(ref.roomCode);
        if (!room) return;
        const player = room.players.get(ref.playerId);
        this.io.to(room.roomCode).emit('dispatch:pinged', {
          by: player?.callsign ?? 'Commander',
          x: Number(payload?.x || 0),
          z: Number(payload?.z || 0),
          label: String(payload?.label || 'Respond Here').slice(0, 60),
          vehicleId: payload?.vehicleId ? String(payload.vehicleId) : undefined,
          ts: Date.now(),
        });
      });

      socket.on('chat:message', (payload) => {
        const ref = this.socketToRoom.get(socket.id);
        if (!ref) return;
        const room = this.rooms.get(ref.roomCode);
        if (!room) return;
        const player = room.players.get(ref.playerId);
        const text = String(payload?.text || '').trim().slice(0, 200);
        if (!text) return;
        const entry = {
          id: `msg-${Date.now()}-${Math.random()}`,
          sender: player?.callsign ?? 'Responder',
          text,
          ts: Date.now(),
        };
        room.chatLog.push(entry);
        this.io.to(room.roomCode).emit('chat:new', entry);
      });

      socket.on('room:leave', () => {
        this.handleDisconnect(socket, true);
      });

      socket.on('disconnect', () => {
        this.handleDisconnect(socket, false);
      });
    });
  }

  private handleDisconnect(socket: Socket, explicitLeave: boolean): void {
    const ref = this.socketToRoom.get(socket.id);
    if (!ref) return;
    this.socketToRoom.delete(socket.id);

    const room = this.rooms.get(ref.roomCode);
    if (!room) return;
    const player = room.players.get(ref.playerId);
    if (!player) return;

    if (explicitLeave) {
      room.players.delete(ref.playerId);
    } else {
      // Keep slot for reconnect!
      player.connected = false;
    }

    // Release any carried patient back to waiting/treated so teammates aren't blocked
    for (const pat of room.patients.values()) {
      if (pat.holderPlayerId === ref.playerId && pat.status !== 'admitted') {
        pat.holderPlayerId = null;
        pat.status = pat.treatmentStep >= 3 ? 'treated' : 'waiting';
      }
    }

    // Reassign host if needed
    const connectedPlayers = [...room.players.values()].filter((p) => p.connected);
    if (connectedPlayers.length === 0 && explicitLeave) {
      this.rooms.delete(room.roomCode);
      return;
    }
    if (room.hostPlayerId === ref.playerId && connectedPlayers.length > 0) {
      for (const p of room.players.values()) p.isHost = false;
      connectedPlayers[0].isHost = true;
      room.hostPlayerId = connectedPlayers[0].playerId;
    }

    this.io.to(room.roomCode).emit('room:updated', this.serializeRoom(room));
  }

  private checkRoomCompletion(room: MultiplayerRoom): void {
    if (room.status !== 'active') return;
    const admittedCount = [...room.patients.values()].filter((p) => p.status === 'admitted').length;
    const activePatients = [...room.patients.values()].filter(
      (p) => p.status !== 'admitted' && p.status !== 'deceased'
    ).length;

    if (admittedCount >= room.rescueTarget && activePatients === 0) {
      this.finishRoomMission(room, true);
    }
  }

  private finishRoomMission(room: MultiplayerRoom, passed: boolean): void {
    if (room.status === 'completed') return;
    room.status = 'completed';

    const admittedCount = [...room.patients.values()].filter((p) => p.status === 'admitted').length;
    const clearedHazards = [...room.hazards.values()].filter((h) => h.intensity <= 0).length;

    const scoreboard = [...room.players.values()]
      .map((p) => ({
        playerId: p.playerId,
        callsign: p.callsign,
        role: p.role,
        vehicleId: p.vehicleId,
        score: p.score,
        rescues: p.rescues,
        hazardsCleared: p.hazardsCleared,
      }))
      .sort((a, b) => b.score - a.score);

    this.db.recordMultiplayerMatch({
      roomCode: room.roomCode,
      levelNumber: room.levelNumber,
      districtId: room.districtId,
      teamScore: room.teamScore,
      rescuedCount: admittedCount,
      players: scoreboard.map((s) => ({
        playerId: s.playerId,
        callsign: s.callsign,
        role: s.role,
        score: s.score,
      })),
    });

    for (const p of room.players.values()) {
      this.db.recordMissionCompletion({
        playerId: p.playerId,
        levelNumber: room.levelNumber,
        passed,
        stars: passed ? 3 : 0,
        score: room.teamScore,
        elapsedSec: room.elapsedSec,
        rescuedCount: p.rescues,
        hazardsCleared: p.hazardsCleared,
        coinsAwarded: passed ? 750 : 80,
        xpAwarded: passed ? 350 : 40,
        isMultiplayer: true,
      });
    }

    this.io.to(room.roomCode).emit('mission:completed', {
      passed,
      roomCode: room.roomCode,
      levelNumber: room.levelNumber,
      teamScore: room.teamScore,
      admittedCount,
      clearedHazards,
      elapsedSec: room.elapsedSec,
      scoreboard,
    });
  }

  private serverTick(): void {
    const now = Date.now();
    for (const [code, room] of this.rooms.entries()) {
      // Garbage collect abandoned rooms older than 2 hours with zero connected players
      const anyConnected = [...room.players.values()].some((p) => p.connected);
      if (!anyConnected && now - room.createdAt > 2 * 3600 * 1000) {
        this.rooms.delete(code);
        continue;
      }

      if (room.status !== 'active') continue;
      room.elapsedSec += 1;

      // Dynamic fire growth if uncontained
      for (const h of room.hazards.values()) {
        if (h.intensity > 0 && h.intensity < 100 && h.type === 'building_fire') {
          h.intensity = Math.min(100, h.intensity + 0.5);
        }
      }

      if (room.elapsedSec >= room.timeLimitSec) {
        const admittedCount = [...room.patients.values()].filter((p) => p.status === 'admitted').length;
        this.finishRoomMission(room, admittedCount >= room.rescueTarget);
      } else if (room.elapsedSec % 5 === 0) {
        this.io.to(code).emit('mission:timer', {
          elapsedSec: room.elapsedSec,
          timeLimitSec: room.timeLimitSec,
          teamScore: room.teamScore,
        });
      }
    }
  }

  public getPublicRoomStats() {
    let activePlayers = 0;
    for (const r of this.rooms.values()) {
      for (const p of r.players.values()) {
        if (p.connected) activePlayers++;
      }
    }
    return {
      activeRooms: this.rooms.size,
      activePlayers,
    };
  }

  public shutdown(): void {
    clearInterval(this.tickTimer);
  }
}
