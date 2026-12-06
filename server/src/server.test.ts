import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { io as createClient, Socket as ClientSocket } from 'socket.io-client';
import { AddressInfo } from 'node:net';
import { createServerApp } from './index.js';

describe('DRC Backend, C++17 Bridge, SQLite & Real-Time Socket.IO Multiplayer', () => {
  let serverInstance: ReturnType<typeof createServerApp>;
  let baseUrl = '';

  beforeAll(async () => {
    serverInstance = createServerApp(':memory:');
    await new Promise<void>((resolve) => {
      serverInstance.httpServer.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = serverInstance.httpServer.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    await serverInstance.close();
  });

  it('connects to C++17 native engine and reports 500,000+ Mumbai homes', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    const data = (await res.json()) as any;
    expect(data.ok).toBe(true);
    expect(data.cppNativeActive).toBe(true);
    expect(data.city.totalDistricts).toBe(12);
    expect(data.city.totalResidentialHomes).toBeGreaterThanOrEqual(500000);
  });

  it('persists 900-level completions, stars, and vehicle unlocks in SQLite', async () => {
    const lvlRes = await fetch(`${baseUrl}/api/levels/850`);
    const lvlData = (await lvlRes.json()) as any;
    expect(lvlData.ok).toBe(true);
    expect(lvlData.level.stageNumber).toBe(9);

    const compRes = await fetch(`${baseUrl}/api/missions/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        playerId: 'tester-alpha',
        levelNumber: 1,
        rescuedPatients: 3,
        deceasedPatients: 0,
        hazardsResolved: 2,
        elapsedSec: 75,
        averagePatientHealth: 90,
      }),
    });
    const compData = (await compRes.json()) as any;
    expect(compData.ok).toBe(true);
    expect(compData.evaluation.passed).toBe(true);
    expect(compData.evaluation.stars).toBe(3);
    expect(compData.profile.highestUnlockedLevel).toBe(2);
    expect(compData.profile.completedLevels[1].stars).toBe(3);
  });

  it('runs a real two-client online multiplayer co-op session via Room Code with reconnect', async () => {
    const hostClient: ClientSocket = createClient(baseUrl, { path: '/socket.io', transports: ['websocket'] });
    const friendClient: ClientSocket = createClient(baseUrl, { path: '/socket.io', transports: ['websocket'] });

    await Promise.all([
      new Promise<void>((r) => hostClient.on('connect', () => r())),
      new Promise<void>((r) => friendClient.on('connect', () => r())),
    ]);

    // 1. Host creates room
    const createAck = await new Promise<any>((resolve) => {
      hostClient.emit(
        'room:create',
        {
          playerId: 'host-p1',
          callsign: 'Aarav',
          levelNumber: 205,
          role: 'medical',
          vehicleId: 'ambulance_als',
        },
        resolve
      );
    });
    expect(createAck.ok).toBe(true);
    const roomCode: string = createAck.room.roomCode;
    expect(roomCode).toHaveLength(6);

    // 2. Friend joins using the unique room code
    const joinAck = await new Promise<any>((resolve) => {
      friendClient.emit(
        'room:join',
        {
          roomCode,
          playerId: 'friend-p2',
          callsign: 'Rohan',
          role: 'fire',
          vehicleId: 'ladder_fire_truck',
        },
        resolve
      );
    });
    expect(joinAck.ok).toBe(true);
    expect(joinAck.room.players).toHaveLength(2);

    // 3. Host starts cooperative mission; friend receives mission:started
    const friendStartedPromise = new Promise<any>((resolve) => {
      friendClient.once('mission:started', resolve);
    });
    const startAck = await new Promise<any>((resolve) => {
      hostClient.emit('room:start', {}, resolve);
    });
    expect(startAck.ok).toBe(true);

    const startedState = await friendStartedPromise;
    expect(startedState.status).toBe('active');
    expect(startedState.patients.length).toBeGreaterThanOrEqual(3);
    expect(startedState.hazards.length).toBeGreaterThanOrEqual(2);

    // 4. Synchronize player movement and building door toggle
    const movePromise = new Promise<any>((resolve) => {
      hostClient.once('player:moved', resolve);
    });
    friendClient.emit('player:state', {
      x: -680,
      y: 0,
      z: 1290,
      heading: 1.57,
      speed: 22,
      mode: 'driving',
      sirenOn: true,
    });
    const moved = await movePromise;
    expect(moved.playerId).toBe('friend-p2');
    expect(moved.sirenOn).toBe(true);

    const doorPromise = new Promise<any>((resolve) => {
      friendClient.once('door:updated', resolve);
    });
    hostClient.emit('door:toggle', { doorId: 'bldg-0-0-1', open: true });
    const doorEvt = await doorPromise;
    expect(doorEvt.doorId).toBe('bldg-0-0-1');
    expect(doorEvt.open).toBe(true);

    // 5. Friend extinguishes shared fire hazard
    const firstHazardId = startedState.hazards[0].id;
    const hazPromise = new Promise<any>((resolve) => {
      hostClient.once('hazard:updated', resolve);
    });
    friendClient.emit('hazard:action', { hazardId: firstHazardId, amount: 100 });
    const hazEvt = await hazPromise;
    expect(hazEvt.hazard.intensity).toBe(0);
    expect(hazEvt.teamScore).toBeGreaterThanOrEqual(200);

    // 6. Atomic patient pickup ownership check
    const firstPatientId = startedState.patients[0].id;
    const p1Pickup = await new Promise<any>((resolve) => {
      hostClient.emit('patient:action', { patientId: firstPatientId, action: 'pickup' }, resolve);
    });
    expect(p1Pickup.ok).toBe(true);

    const p2Conflict = await new Promise<any>((resolve) => {
      friendClient.emit('patient:action', { patientId: firstPatientId, action: 'pickup' }, resolve);
    });
    expect(p2Conflict.ok).toBe(false);

    // 7. Disconnect & Reconnect preserves player slot & score
    friendClient.disconnect();
    await new Promise((r) => setTimeout(r, 80));

    const friendReconnected: ClientSocket = createClient(baseUrl, { path: '/socket.io', transports: ['websocket'] });
    await new Promise<void>((r) => friendReconnected.on('connect', () => r()));
    const rejoinAck = await new Promise<any>((resolve) => {
      friendReconnected.emit(
        'room:join',
        { roomCode, playerId: 'friend-p2', callsign: 'Rohan' },
        resolve
      );
    });
    expect(rejoinAck.ok).toBe(true);
    const rohanSlot = rejoinAck.room.players.find((p: any) => p.playerId === 'friend-p2');
    expect(rohanSlot.score).toBeGreaterThanOrEqual(200);

    hostClient.disconnect();
    friendReconnected.disconnect();
  });
});
