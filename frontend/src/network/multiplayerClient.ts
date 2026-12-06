import { io, Socket } from 'socket.io-client';
import { GameSession } from '../game/GameSession';

export interface MultiplayerRoomState {
  roomCode: string;
  status: 'lobby' | 'active' | 'completed';
  hostPlayerId: string;
  levelNumber: number;
  districtId: string;
  weather: string;
  timeOfDay: string;
  missionTitle: string;
  disasters: string[];
  timeLimitSec: number;
  elapsedSec: number;
  rescueTarget: number;
  teamScore: number;
  players: Array<{
    playerId: string;
    callsign: string;
    isHost: boolean;
    connected: boolean;
    ready: boolean;
    role: 'medical' | 'fire' | 'police' | 'disaster';
    vehicleId: string;
    score: number;
    rescues: number;
    hazardsCleared: number;
  }>;
  doorsOpen: Record<string, boolean>;
  hazards: Array<{
    id: string;
    type: string;
    x: number;
    z: number;
    intensity: number;
    maxIntensity: number;
  }>;
  patients: Array<{
    id: string;
    name: string;
    severity: 'critical' | 'severe' | 'moderate' | 'minor';
    injuryType: string;
    health: number;
    x: number;
    z: number;
    insideBuildingId: string | null;
    status: string;
    treatmentStep: number;
  }>;
  chatLog: Array<{ id: string; sender: string; text: string; ts: number }>;
}

export class MultiplayerClient {
  private socket: Socket | null = null;
  private playerId: string;
  public currentRoom: MultiplayerRoomState | null = null;
  public onRoomChanged?: (room: MultiplayerRoomState | null) => void;
  public onMissionStarted?: (room: MultiplayerRoomState) => void;
  public onMissionCompleted?: (summary: any) => void;

  constructor(playerId: string) {
    this.playerId = playerId;
  }

  public ensureConnected(): Socket {
    if (this.socket) return this.socket;
    // Relative path '/socket.io' works through Vite proxy AND single-origin production hosts!
    this.socket = io({
      path: '/socket.io',
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 15,
    });

    this.socket.on('connect', () => {
      // Automatic room rejoin on transient network reconnect!
      if (this.currentRoom) {
        const me = this.currentRoom.players.find((p) => p.playerId === this.playerId);
        this.socket?.emit('room:join', {
          roomCode: this.currentRoom.roomCode,
          playerId: this.playerId,
          callsign: me?.callsign ?? 'Commander',
          role: me?.role ?? 'medical',
          vehicleId: me?.vehicleId ?? 'ambulance_basic',
        });
      }
    });

    this.socket.on('room:updated', (room: MultiplayerRoomState) => {
      this.currentRoom = room;
      this.onRoomChanged?.(room);
    });

    this.socket.on('mission:started', (room: MultiplayerRoomState) => {
      this.currentRoom = room;
      this.onRoomChanged?.(room);
      this.onMissionStarted?.(room);
    });

    this.socket.on('chat:new', (entry) => {
      if (this.currentRoom) {
        this.currentRoom = {
          ...this.currentRoom,
          chatLog: [...this.currentRoom.chatLog.slice(-29), entry],
        };
        this.onRoomChanged?.(this.currentRoom);
      }
    });

    this.socket.on('mission:completed', (summary) => {
      this.onMissionCompleted?.(summary);
    });

    return this.socket;
  }

  public attachSessionListeners(session: GameSession): void {
    const s = this.ensureConnected();

    s.off('player:moved');
    s.on('player:moved', (peer) => {
      if (peer.playerId === this.playerId) return;
      session.remotePeers.set(peer.playerId, peer);
    });

    s.off('door:updated');
    s.on('door:updated', ({ doorId, open }) => {
      session.doorsOpen[doorId] = open;
    });

    s.off('hazard:updated');
    s.on('hazard:updated', ({ hazard, teamScore }) => {
      const localHaz = session.hazards.find((h) => h.id === hazard.id);
      if (localHaz) {
        localHaz.intensity = hazard.intensity;
      }
      if (this.currentRoom) {
        this.currentRoom.teamScore = teamScore;
        this.onRoomChanged?.({ ...this.currentRoom });
      }
    });

    s.off('patient:updated');
    s.on('patient:updated', ({ patient, teamScore }) => {
      const localPat = session.patients.find((p) => p.id === patient.id);
      if (localPat) {
        localPat.treatmentStep = patient.treatmentStep;
        localPat.health = patient.health;
        if (patient.status === 'admitted') localPat.status = 'admitted';
        else if (patient.status === 'treated' && localPat.status === 'waiting') localPat.status = 'treated';
      }
      if (this.currentRoom) {
        this.currentRoom.teamScore = teamScore;
        this.onRoomChanged?.({ ...this.currentRoom });
      }
    });

    s.off('dispatch:pinged');
    s.on('dispatch:pinged', (ping) => {
      session.dispatchWaypoint = { x: ping.x, z: ping.z, label: `${ping.by}: ${ping.label}` };
      session.pushNotification('dispatch', `[TEAM PING] ${ping.by}: ${ping.label}`);
    });

    // Outgoing session hooks
    session.onDoorToggled = (doorId, open) => {
      if (this.currentRoom?.status === 'active') {
        s.emit('door:toggle', { doorId, open });
      }
    };
    session.onHazardDamaged = (hazardId, amount) => {
      if (this.currentRoom?.status === 'active') {
        s.emit('hazard:action', { hazardId, amount });
      }
    };
    session.onPatientAction = (patientId, action) => {
      if (this.currentRoom?.status === 'active') {
        s.emit('patient:action', { patientId, action });
      }
    };
  }

  public sendLocalTransform(session: GameSession): void {
    if (!this.socket || !this.currentRoom || this.currentRoom.status !== 'active') return;
    const u = session.getActiveUnit();
    const pos = session.getPlayerPosition();
    this.socket.emit('player:state', {
      x: pos.x,
      y: 0,
      z: pos.z,
      heading: pos.heading,
      speed: session.controlMode === 'driving' ? u.speed : 5,
      mode: session.controlMode,
      vehicleId: u.vehicleId,
      sirenOn: u.sirenOn,
      abilityActive: u.abilityActive,
      insideBuildingId: session.rescuer.insideBuilding?.id ?? null,
      carryingPatientId: session.rescuer.carryingPatientId,
    });
  }

  public createRoom(params: {
    callsign: string;
    levelNumber: number;
    districtId: string;
    role: 'medical' | 'fire' | 'police' | 'disaster';
    vehicleId: string;
  }): Promise<{ ok: boolean; error?: string; room?: MultiplayerRoomState }> {
    const s = this.ensureConnected();
    return new Promise((resolve) => {
      s.emit('room:create', { ...params, playerId: this.playerId }, (ack: any) => {
        if (ack?.ok && ack.room) {
          this.currentRoom = ack.room;
          this.onRoomChanged?.(ack.room);
        }
        resolve(ack);
      });
    });
  }

  public joinRoom(params: {
    roomCode: string;
    callsign: string;
    role: 'medical' | 'fire' | 'police' | 'disaster';
    vehicleId: string;
  }): Promise<{ ok: boolean; error?: string; room?: MultiplayerRoomState }> {
    const s = this.ensureConnected();
    return new Promise((resolve) => {
      s.emit('room:join', { ...params, playerId: this.playerId }, (ack: any) => {
        if (ack?.ok && ack.room) {
          this.currentRoom = ack.room;
          this.onRoomChanged?.(ack.room);
        }
        resolve(ack);
      });
    });
  }

  public updateLoadout(params: {
    role?: 'medical' | 'fire' | 'police' | 'disaster';
    vehicleId?: string;
    ready?: boolean;
    callsign?: string;
  }): void {
    this.socket?.emit('room:select_loadout', params);
  }

  public configureRoom(params: { levelNumber?: number; districtId?: string; weather?: string }): void {
    this.socket?.emit('room:configure', params);
  }

  public startMission(): Promise<{ ok: boolean; error?: string }> {
    if (!this.socket) return Promise.resolve({ ok: false, error: 'Not connected' });
    return new Promise((resolve) => {
      this.socket!.emit('room:start', {}, resolve);
    });
  }

  public sendChat(text: string): void {
    this.socket?.emit('chat:message', { text });
  }

  public sendDispatchPing(x: number, z: number, label: string): void {
    this.socket?.emit('dispatch:ping', { x, z, label });
  }

  public leaveRoom(): void {
    this.socket?.emit('room:leave');
    this.currentRoom = null;
    this.onRoomChanged?.(null);
  }
}
