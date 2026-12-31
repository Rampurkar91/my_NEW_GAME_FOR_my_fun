import React, { useEffect, useRef, useState } from 'react';
import {
  Play,
  Compass,
  Users,
  Trophy,
  Truck,
  Radio,
  Settings,
  Star,
  ShieldCheck,
  MapPin,
} from 'lucide-react';
import { CityMapModal } from './components/CityMapModal';
import { ControlRoomModal } from './components/ControlRoomModal';
import { GameHUD } from './components/GameHUD';
import { GarageModal } from './components/GarageModal';
import { LevelSelectorModal } from './components/LevelSelectorModal';
import { MultiplayerModal } from './components/MultiplayerModal';
import { getVehicleById } from './data/vehicles';
import { AudioEngine } from './game/AudioEngine';
import { GameSession, InputControls } from './game/GameSession';
import {
  createFallbackProfile,
  fetchPlayerProfile,
  fetchServerHealth,
  getPersistentPlayerId,
  importSaveProfileApi,
  PlayerProfile,
  purchaseVehicleApi,
  savePlayerSettings,
  submitMissionCompletionApi,
} from './network/apiClient';
import { MultiplayerClient, MultiplayerRoomState } from './network/multiplayerClient';
import { computeTotalCityHomes } from './world/CityGenerator';
import { WorldRenderer } from './world/WorldRenderer';

type ActiveModal =
  | 'menu'
  | 'map'
  | 'control_room'
  | 'garage'
  | 'levels'
  | 'multiplayer'
  | 'settings'
  | null;

const CITY_TOTALS = computeTotalCityHomes();

export const App: React.FC = () => {
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const sessionRef = useRef<GameSession>(new GameSession());
  const rendererRef = useRef<WorldRenderer | null>(null);
  const audioRef = useRef<AudioEngine>(new AudioEngine());
  const inputRef = useRef<InputControls>({
    forward: false,
    backward: false,
    left: false,
    right: false,
    brake: false,
    ability: false,
  });

  const [playerId] = useState<string>(() => getPersistentPlayerId());
  const mpClientRef = useRef<MultiplayerClient>(new MultiplayerClient(playerId));

  const [profile, setProfile] = useState<PlayerProfile>(() => createFallbackProfile(playerId));
  const [activeModal, setActiveModal] = useState<ActiveModal>('menu');
  const [mpRoom, setMpRoom] = useState<MultiplayerRoomState | null>(null);
  const [equippedVehicleId, setEquippedVehicleId] = useState<string>('ambulance_basic');
  const [serverStatus, setServerStatus] = useState<{ cppNative: boolean; homes: number } | null>(null);
  const [, setHudTick] = useState<number>(0);

  const [missionResult, setMissionResult] = useState<{
    passed: boolean;
    stars: number;
    score: number;
    coinsAwarded: number;
    xpAwarded: number;
    unlockedVehicleId: string;
    summaryReason: string;
    isMultiplayer?: boolean;
  } | null>(null);

  const gradedRunRef = useRef<boolean>(false);

  // Load player profile & backend C++17 health
  useEffect(() => {
    fetchPlayerProfile(playerId).then((loaded) => {
      setProfile(loaded);
      audioRef.current.setEnabled(loaded.settings.soundEnabled);
      sessionRef.current.autoDayNight = loaded.settings.dayNightAutoCycle;
      rendererRef.current?.setQuality(loaded.settings.graphicsQuality);
    });

    fetchServerHealth().then((h) => {
      if (h?.ok) {
        setServerStatus({
          cppNative: Boolean(h.cppNativeActive),
          homes: Number(h.city?.totalResidentialHomes || CITY_TOTALS.totalHomes),
        });
      }
    });
  }, [playerId]);

  // Bind Multiplayer Client callbacks
  useEffect(() => {
    const mp = mpClientRef.current;
    mp.attachSessionListeners(sessionRef.current);

    mp.onRoomChanged = (room) => {
      setMpRoom(room ? { ...room } : null);
    };

    mp.onMissionStarted = (room) => {
      const me = room.players.find((p) => p.playerId === playerId);
      const myVeh = me?.vehicleId ?? equippedVehicleId;
      setEquippedVehicleId(myVeh);
      gradedRunRef.current = false;
      setMissionResult(null);
      sessionRef.current.syncFromMultiplayerMission({
        ...room,
        myVehicleId: myVeh,
      });
      setActiveModal(null);
    };

    mp.onMissionCompleted = (summary) => {
      setMissionResult({
        passed: Boolean(summary.passed),
        stars: summary.passed ? 3 : 0,
        score: Number(summary.teamScore || 0),
        coinsAwarded: summary.passed ? 750 : 80,
        xpAwarded: summary.passed ? 350 : 40,
        unlockedVehicleId: '',
        summaryReason: `Cooperative Room ${summary.roomCode} completed (${summary.admittedCount} rescued).`,
        isMultiplayer: true,
      });
      fetchPlayerProfile(playerId).then(setProfile);
    };
  }, [playerId, equippedVehicleId]);

  // Mount Three.js WorldRenderer & Game Loop
  useEffect(() => {
    if (!canvasHostRef.current) return;
    const renderer = new WorldRenderer(canvasHostRef.current);
    rendererRef.current = renderer;

    let animId = 0;
    let lastTime = performance.now();
    let uiRefreshAccum = 0;
    let mpSyncAccum = 0;

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const session = sessionRef.current;
      session.paused = activeModal === 'menu' || activeModal === 'settings' || missionResult !== null;

      session.step(dt, inputRef.current);
      renderer.renderFrame(session);

      // Sync multiplayer transform at ~15 Hz
      mpSyncAccum += dt;
      if (mpSyncAccum >= 0.066) {
        mpSyncAccum = 0;
        mpClientRef.current.sendLocalTransform(session);
      }

      // Check single-player campaign completion grading once per shift
      if (session.mode === 'campaign' && session.finished && !gradedRunRef.current) {
        gradedRunRef.current = true;
        audioRef.current.stopSiren();
        const rescued = session.patients.filter((p) => p.status === 'admitted').length;
        const deceased = session.patients.filter((p) => p.status === 'deceased').length;
        const avgHp =
          session.patients.reduce((acc, p) => acc + p.health, 0) / Math.max(1, session.patients.length);

        submitMissionCompletionApi({
          playerId,
          levelNumber: session.levelDef.levelNumber,
          rescuedPatients: rescued,
          deceasedPatients: deceased,
          hazardsResolved: session.hazardsResolvedCount,
          elapsedSec: Math.round(session.elapsedSec),
          averagePatientHealth: avgHp,
        }).then(({ evaluation, profile: updatedProfile }) => {
          setProfile(updatedProfile);
          setMissionResult(evaluation);
        });
      }

      // Refresh React HUD at ~10 Hz so 3D loop stays ultra-light
      uiRefreshAccum += dt;
      if (uiRefreshAccum >= 0.1) {
        uiRefreshAccum = 0;
        setHudTick((t) => (t + 1) % 1000000);
      }

      animId = requestAnimationFrame(frame);
    };

    animId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(animId);
      renderer.dispose();
      rendererRef.current = null;
      audioRef.current.dispose();
    };
  }, [activeModal, missionResult, playerId]);

  // Keyboard Controls
  useEffect(() => {
    const isTypingInInput = (el: EventTarget | null) => {
      if (!(el instanceof HTMLElement)) return false;
      const tag = el.tagName.toLowerCase();
      return tag === 'input' || tag === 'textarea' || tag === 'select';
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingInInput(e.target)) return;
      const key = e.key.toLowerCase();
      const session = sessionRef.current;

      if (key === 'w' || e.key === 'ArrowUp') inputRef.current.forward = true;
      if (key === 's' || e.key === 'ArrowDown') inputRef.current.backward = true;
      if (key === 'a' || e.key === 'ArrowLeft') inputRef.current.left = true;
      if (key === 'd' || e.key === 'ArrowRight') inputRef.current.right = true;
      if (e.code === 'Space') inputRef.current.brake = true;
      if (key === 'x' || key === 'r') inputRef.current.ability = true;

      if (e.repeat) return;

      if (e.key === 'Escape') {
        setActiveModal((cur) => (cur ? null : 'menu'));
        return;
      }
      if (e.key === 'Tab') {
        e.preventDefault();
        setActiveModal((cur) => (cur === 'control_room' ? null : 'control_room'));
        return;
      }
      if (key === 'm') setActiveModal((cur) => (cur === 'map' ? null : 'map'));
      if (key === 'v') setActiveModal((cur) => (cur === 'garage' ? null : 'garage'));
      if (key === 'l') setActiveModal((cur) => (cur === 'levels' ? null : 'levels'));
      if (key === 'p') setActiveModal((cur) => (cur === 'multiplayer' ? null : 'multiplayer'));

      if (activeModal) return;

      if (key === 'q') {
        const on = session.toggleSiren();
        if (on) audioRef.current.startSiren(session.getActiveUnit().def.category);
        else audioRef.current.stopSiren();
      } else if (key === 'e') {
        const res = session.performContextualAction();
        if (res === 'hospital_admitted') audioRef.current.playHospitalAdmit();
        else if (res === 'triaged_patient') audioRef.current.playTriageStep(1);
      } else if (key === 'f') {
        const res = session.toggleNearestDoor();
        if (res.toggled) audioRef.current.playDoorToggle(res.opened);
      } else if (key === 'g') {
        session.enterOrExitNearestBuilding();
      } else if (key === '1' || key === '2' || key === '3') {
        const pat = session.getNearestPatient(6.0);
        if (pat && session.performTriageStep(pat.id, Number(key) - 1)) {
          audioRef.current.playTriageStep(Number(key));
        }
      } else if (key === 'c' && rendererRef.current) {
        const modes: Array<'chase' | 'aerial' | 'hood'> = ['chase', 'aerial', 'hood'];
        rendererRef.current.cameraMode =
          modes[(modes.indexOf(rendererRef.current.cameraMode) + 1) % modes.length];
      } else if ((e.key === '+' || e.key === '=') && rendererRef.current) {
        rendererRef.current.cameraZoom = Math.max(0.6, rendererRef.current.cameraZoom - 0.15);
      } else if (e.key === '-' && rendererRef.current) {
        rendererRef.current.cameraZoom = Math.min(1.8, rendererRef.current.cameraZoom + 0.15);
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (key === 'w' || e.key === 'ArrowUp') inputRef.current.forward = false;
      if (key === 's' || e.key === 'ArrowDown') inputRef.current.backward = false;
      if (key === 'a' || e.key === 'ArrowLeft') inputRef.current.left = false;
      if (key === 'd' || e.key === 'ArrowRight') inputRef.current.right = false;
      if (e.code === 'Space') inputRef.current.brake = false;
      if (key === 'x' || key === 'r') inputRef.current.ability = false;
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [activeModal]);

  const launchLevel = (lvl: number) => {
    gradedRunRef.current = false;
    setMissionResult(null);
    audioRef.current.stopSiren();
    sessionRef.current.startCampaignLevel(lvl, equippedVehicleId);
    setActiveModal(null);
  };

  const launchFreeRoam = (districtId = 'dadar') => {
    gradedRunRef.current = false;
    setMissionResult(null);
    audioRef.current.stopSiren();
    sessionRef.current.startFreeRoam(districtId, equippedVehicleId);
    setActiveModal(null);
  };

  const session = sessionRef.current;

  return (
    <div className="app-shell">
      {/* FULL-VIEWPORT 3D WEBGL MUMBAI CITY CANVAS */}
      <div ref={canvasHostRef} className="webgl-canvas-host" />

      {/* IN-GAME TACTICAL HUD */}
      {activeModal !== 'menu' && (
        <GameHUD
          session={session}
          room={mpRoom}
          soundEnabled={profile.settings.soundEnabled}
          onToggleSound={() => {
            const next = !profile.settings.soundEnabled;
            audioRef.current.setEnabled(next);
            savePlayerSettings(playerId, profile.callsign, { soundEnabled: next }).then(setProfile);
          }}
          onOpenControlRoom={() => setActiveModal('control_room')}
          onOpenCityMap={() => setActiveModal('map')}
          onOpenGarage={() => setActiveModal('garage')}
          onOpenLevels={() => setActiveModal('levels')}
          onOpenMultiplayer={() => setActiveModal('multiplayer')}
          onOpenMainMenu={() => setActiveModal('menu')}
          onCycleCamera={() => {
            if (!rendererRef.current) return;
            const modes: Array<'chase' | 'aerial' | 'hood'> = ['chase', 'aerial', 'hood'];
            rendererRef.current.cameraMode =
              modes[(modes.indexOf(rendererRef.current.cameraMode) + 1) % modes.length];
          }}
          onTouchInput={(patch) => {
            inputRef.current = { ...inputRef.current, ...patch };
          }}
          onActionE={() => {
            const r = session.performContextualAction();
            if (r === 'hospital_admitted') audioRef.current.playHospitalAdmit();
            else if (r === 'triaged_patient') audioRef.current.playTriageStep(1);
          }}
          onToggleDoor={() => {
            const r = session.toggleNearestDoor();
            if (r.toggled) audioRef.current.playDoorToggle(r.opened);
          }}
          onEnterBuilding={() => session.enterOrExitNearestBuilding()}
          onTriageStep={(pid, step) => {
            if (session.performTriageStep(pid, step)) audioRef.current.playTriageStep(step + 1);
          }}
          onToggleSiren={() => {
            const on = session.toggleSiren();
            if (on) audioRef.current.startSiren(session.getActiveUnit().def.category);
            else audioRef.current.stopSiren();
          }}
        />
      )}

      {/* MAIN COMMAND MENU OVERLAY */}
      {activeModal === 'menu' && (
        <div className="hero-overlay">
          <div className="hero-card">
            <div className="hero-top-badges">
              <span className="badge-tag" style={{ background: '#ef4444' }}>
                MEGA CITY &amp; MULTIPLAYER EDITION
              </span>
              <span className="badge-pill">
                {(serverStatus?.homes ?? CITY_TOTALS.totalHomes).toLocaleString()} Mumbai Homes
              </span>
              <span className="badge-pill">900 Playable Levels</span>
              <span className="badge-pill">18 Emergency Vehicles</span>
              {serverStatus?.cppNative && (
                <span className="badge-pill accent-green">
                  <ShieldCheck size={13} style={{ verticalAlign: 'middle' }} /> C++17 Engine Active
                </span>
              )}
            </div>

            <h1 className="hero-title">DISASTER RESCUE COMMANDER</h1>
            <p className="hero-subtitle">
              Command ambulances, fire brigades, aerial ladders, cranes, police units, and amphibious rescue boats across a 12-district 3D open-world Mumbai metropolis — solo or online with friends via unique room codes.
            </p>

            <div className="hero-actions-grid">
              <button
                className="hero-tile hero-tile-primary"
                onClick={() => launchLevel(profile.highestUnlockedLevel)}
              >
                <Play size={22} />
                <div>
                  <div className="tile-title">Continue Campaign (Level {profile.highestUnlockedLevel})</div>
                  <div className="tile-sub">Progress through 900 levels across 9 disaster stages</div>
                </div>
              </button>

              <button className="hero-tile hero-tile-coop" onClick={() => setActiveModal('multiplayer')}>
                <Users size={22} />
                <div>
                  <div className="tile-title">Online Multiplayer (Room Codes)</div>
                  <div className="tile-sub">Create a room code or join friends in real time</div>
                </div>
              </button>

              <button className="hero-tile" onClick={() => launchFreeRoam('dadar')}>
                <Compass size={20} />
                <div>
                  <div className="tile-title">Mumbai Open-World Free Roam</div>
                  <div className="tile-sub">Explore 12 districts, open doors &amp; enter buildings</div>
                </div>
              </button>

              <button className="hero-tile" onClick={() => setActiveModal('levels')}>
                <Trophy size={20} />
                <div>
                  <div className="tile-title">900 Levels &amp; Achievements</div>
                  <div className="tile-sub">Browse Stages 1–9, stars &amp; save/load backups</div>
                </div>
              </button>

              <button className="hero-tile" onClick={() => setActiveModal('garage')}>
                <Truck size={20} />
                <div>
                  <div className="tile-title">Emergency Fleet Garage (18 Units)</div>
                  <div className="tile-sub">Equipped: {getVehicleById(equippedVehicleId).name}</div>
                </div>
              </button>

              <button className="hero-tile" onClick={() => setActiveModal('control_room')}>
                <Radio size={20} />
                <div>
                  <div className="tile-title">112 Central Control Room</div>
                  <div className="tile-sub">AI dispatch recommendations &amp; live fleet tracking</div>
                </div>
              </button>
            </div>

            <div className="hero-footer-bar">
              <div className="muted-xs">
                <strong>Controls:</strong> <kbd>WASD</kbd> Drive/Walk · <kbd>E</kbd> Exit/Triage/Carry/Admit · <kbd>F</kbd> Open Door · <kbd>G</kbd> Enter Building · <kbd>X</kbd> Equipment · <kbd>Q</kbd> Siren · <kbd>Tab</kbd> Dispatch · <kbd>M</kbd> Map
              </div>
              <div className="row-gap-sm">
                <button className="btn-secondary btn-sm" onClick={() => setActiveModal('map')}>
                  <MapPin size={15} /> City Atlas
                </button>
                <button className="btn-secondary btn-sm" onClick={() => setActiveModal('settings')}>
                  <Settings size={15} /> Settings
                </button>
                {session.elapsedSec > 1 && (
                  <button className="btn-primary btn-sm" onClick={() => setActiveModal(null)}>
                    Resume Shift
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODALS */}
      {activeModal === 'map' && (
        <CityMapModal
          session={session}
          onClose={() => setActiveModal(null)}
          onTravelDistrict={(did) => session.travelToDistrict(did)}
          onSetWaypoint={(x, z, label) => {
            session.dispatchWaypoint = { x, z, label };
            session.pushNotification('dispatch', `GPS locked onto ${label}.`);
          }}
        />
      )}

      {activeModal === 'control_room' && (
        <ControlRoomModal
          session={session}
          unlockedVehicles={profile.unlockedVehicles}
          onClose={() => setActiveModal(null)}
          onDispatchAiUnit={(vid, hid) => session.deployOrSwitchVehicle(vid, true, hid)}
          onTakeControlUnit={(uid) => session.takeControlOfUnit(uid)}
          onPingTeammates={(x, z, label) => mpClientRef.current.sendDispatchPing(x, z, label)}
        />
      )}

      {activeModal === 'garage' && (
        <GarageModal
          profile={profile}
          equippedVehicleId={equippedVehicleId}
          onClose={() => setActiveModal(null)}
          onDeployVehicle={(vid) => {
            setEquippedVehicleId(vid);
            session.deployOrSwitchVehicle(vid, false);
          }}
          onPurchaseVehicle={async (vid, price) => {
            const res = await purchaseVehicleApi(playerId, vid, price);
            if (res.ok) {
              setProfile(res.profile);
              setEquippedVehicleId(vid);
              session.deployOrSwitchVehicle(vid, false);
            } else if (res.error) {
              alert(res.error);
            }
          }}
        />
      )}

      {activeModal === 'levels' && (
        <LevelSelectorModal
          profile={profile}
          currentLevel={session.levelDef.levelNumber || profile.highestUnlockedLevel}
          onClose={() => setActiveModal(null)}
          onSelectLevel={(lvl) => launchLevel(lvl)}
          onImportSave={async (snap) => {
            const updated = await importSaveProfileApi(playerId, snap);
            setProfile(updated);
          }}
        />
      )}

      {activeModal === 'multiplayer' && (
        <MultiplayerModal
          mpClient={mpClientRef.current}
          room={mpRoom}
          playerId={playerId}
          defaultCallsign={profile.callsign}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'settings' && (
        <div className="modal-backdrop">
          <div className="modal-panel modal-md">
            <div className="modal-header">
              <h2 className="modal-title">
                <Settings size={20} /> Commander Profile &amp; Graphics Settings
              </h2>
              <button className="btn-icon" onClick={() => setActiveModal('menu')}>
                ✕
              </button>
            </div>
            <div className="col-gap-sm">
              <label className="field-label">Commander Callsign</label>
              <input
                className="input-full"
                value={profile.callsign}
                onChange={(e) => setProfile({ ...profile, callsign: e.target.value })}
              />

              <label className="field-label">3D WebGL Graphics Quality</label>
              <select
                className="input-full"
                value={profile.settings.graphicsQuality}
                onChange={(e) => {
                  const q = e.target.value as PlayerProfile['settings']['graphicsQuality'];
                  rendererRef.current?.setQuality(q);
                  setProfile({
                    ...profile,
                    settings: { ...profile.settings, graphicsQuality: q },
                  });
                }}
              >
                <option value="high">High (Dynamic Shadows + High DPI)</option>
                <option value="balanced">Balanced (60 FPS Standard)</option>
                <option value="performance">Performance (Low-Spec Laptop Mode)</option>
              </select>

              <label className="row-gap-sm" style={{ marginTop: 8, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={profile.settings.soundEnabled}
                  onChange={(e) => {
                    audioRef.current.setEnabled(e.target.checked);
                    setProfile({
                      ...profile,
                      settings: { ...profile.settings, soundEnabled: e.target.checked },
                    });
                  }}
                />
                <span>Enable Synthesized Emergency Sirens &amp; Triage Audio</span>
              </label>

              <label className="row-gap-sm" style={{ cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={profile.settings.dayNightAutoCycle}
                  onChange={(e) => {
                    sessionRef.current.autoDayNight = e.target.checked;
                    setProfile({
                      ...profile,
                      settings: { ...profile.settings, dayNightAutoCycle: e.target.checked },
                    });
                  }}
                />
                <span>Dynamic Mumbai Day / Sunset / Night Cycle</span>
              </label>

              <button
                className="btn-primary full-w"
                style={{ marginTop: 12 }}
                onClick={async () => {
                  const saved = await savePlayerSettings(playerId, profile.callsign, profile.settings);
                  setProfile(saved);
                  setActiveModal('menu');
                }}
              >
                Save Settings to Database
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MISSION COMPLETION / DEBRIEF MODAL */}
      {missionResult && (
        <div className="modal-backdrop">
          <div className="modal-panel modal-md" style={{ textAlign: 'center' }}>
            <span
              className="badge-tag"
              style={{ background: missionResult.passed ? '#16a34a' : '#dc2626', fontSize: 13 }}
            >
              {missionResult.passed ? 'EMERGENCY SHIFT ACCOMPLISHED' : 'SHIFT FAILED'}
            </span>
            <h2 className="modal-title" style={{ justifyContent: 'center', marginTop: 10, fontSize: 24 }}>
              {session.levelDef.missionTitle}
            </h2>
            <p className="muted-text">{missionResult.summaryReason}</p>

            <div className="row-gap-sm" style={{ justifyContent: 'center', margin: '14px 0' }}>
              {[1, 2, 3].map((s) => (
                <Star
                  key={s}
                  size={34}
                  fill={missionResult.stars >= s ? '#facc15' : 'transparent'}
                  color={missionResult.stars >= s ? '#facc15' : '#475569'}
                />
              ))}
            </div>

            <div className="stat-grid-2">
              <div className="mini-stat">
                <div>
                  <div className="mini-stat-val">{missionResult.score.toLocaleString()}</div>
                  <div className="mini-stat-lbl">Mission Score</div>
                </div>
              </div>
              <div className="mini-stat">
                <div>
                  <div className="mini-stat-val">
                    +{missionResult.coinsAwarded} Coins · +{missionResult.xpAwarded} XP
                  </div>
                  <div className="mini-stat-lbl">Rewards Credited</div>
                </div>
              </div>
            </div>

            {missionResult.unlockedVehicleId && (
              <div className="unlock-banner">
                NEW FLEET VEHICLE UNLOCKED:{' '}
                <strong>{getVehicleById(missionResult.unlockedVehicleId).name}</strong>!
              </div>
            )}

            <div className="row-gap-sm" style={{ marginTop: 18 }}>
              <button
                className="btn-secondary"
                style={{ flex: 1 }}
                onClick={() => launchLevel(session.levelDef.levelNumber || 1)}
              >
                Replay Level
              </button>
              {missionResult.passed && (session.levelDef.levelNumber || 1) < 900 && (
                <button
                  className="btn-primary"
                  style={{ flex: 1 }}
                  onClick={() => launchLevel((session.levelDef.levelNumber || 1) + 1)}
                >
                  Next Level ({(session.levelDef.levelNumber || 1) + 1})
                </button>
              )}
              <button className="btn-secondary" onClick={() => { setMissionResult(null); setActiveModal('menu'); }}>
                HQ Menu
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
