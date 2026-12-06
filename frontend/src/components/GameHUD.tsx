import React from 'react';
import {
  Radio,
  Map as MapIcon,
  Truck,
  Trophy,
  Users,
  Volume2,
  VolumeX,
  Camera,
  DoorOpen,
  HeartPulse,
  Flame,
  Sun,
  CloudRain,
  Menu,
} from 'lucide-react';
import { GameSession, InputControls } from '../game/GameSession';
import { MultiplayerRoomState } from '../network/multiplayerClient';

interface Props {
  session: GameSession;
  room: MultiplayerRoomState | null;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onOpenControlRoom: () => void;
  onOpenCityMap: () => void;
  onOpenGarage: () => void;
  onOpenLevels: () => void;
  onOpenMultiplayer: () => void;
  onOpenMainMenu: () => void;
  onCycleCamera: () => void;
  onTouchInput: (patch: Partial<InputControls>) => void;
  onActionE: () => void;
  onToggleDoor: () => void;
  onEnterBuilding: () => void;
  onTriageStep: (patientId: string, step: number) => void;
  onToggleSiren: () => void;
}

export const GameHUD: React.FC<Props> = ({
  session,
  room,
  soundEnabled,
  onToggleSound,
  onOpenControlRoom,
  onOpenCityMap,
  onOpenGarage,
  onOpenLevels,
  onOpenMultiplayer,
  onOpenMainMenu,
  onCycleCamera,
  onTouchInput,
  onActionE,
  onToggleDoor,
  onEnterBuilding,
  onTriageStep,
  onToggleSiren,
}) => {
  const unit = session.getActiveUnit();
  const pos = session.getPlayerPosition();
  const speedKmh = Math.round(Math.abs(unit.speed) * 3.6);
  const admittedCount = session.patients.filter((p) => p.status === 'admitted').length;
  const activeHazards = session.hazards.filter((h) => h.intensity > 0);
  const remainingSec = Math.max(0, Math.ceil(session.levelDef.timeLimitSec - session.elapsedSec));

  // Nearby enterable building check
  const nearBuilding = session.world
    .getBuildingsNear(pos.x, pos.z, 1)
    .find((b) => b.enterable && Math.hypot(b.doorX - pos.x, b.doorZ - pos.z) < 9.0);

  const nearPatient = session.getNearestPatient(6.0);
  const carriedPatient = session.rescuer.carryingPatientId
    ? session.patients.find((p) => p.id === session.rescuer.carryingPatientId)
    : null;

  const formatClock = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <div className="hud-layer">
      {/* TOP COMMAND BAR */}
      <header className="hud-topbar">
        <div className="hud-brand-cluster">
          <button className="hud-btn" onClick={onOpenMainMenu} title="Main Menu (Esc)">
            <Menu size={16} /> Menu
          </button>
          <div className="hud-sector-chip">
            <span className="dot" style={{ background: session.currentDistrict.accentColor }} />
            <strong>{session.currentDistrict.shortName}</strong>
            <span className="muted-xs">
              {session.mode === 'freeroam'
                ? 'Free Roam'
                : `Lvl ${session.levelDef.levelNumber} · Stage ${session.levelDef.stageNumber}`}
            </span>
          </div>
          {room && (
            <button className="room-pill-btn" onClick={onOpenMultiplayer}>
              <Users size={13} /> Room <strong>{room.roomCode}</strong> ({room.players.length})
            </button>
          )}
        </div>

        <div className="hud-metrics-strip">
          {session.mode !== 'freeroam' && (
            <div className="hud-metric">
              <span className="hud-metric-lbl">TIME</span>
              <span className={`hud-metric-val ${remainingSec < 45 ? 'accent-red' : ''}`}>
                {formatClock(remainingSec)}
              </span>
            </div>
          )}
          <div className="hud-metric">
            <span className="hud-metric-lbl">RESCUED</span>
            <span className="hud-metric-val accent-green">
              {admittedCount}/{session.mode === 'freeroam' ? session.patients.length : session.levelDef.rescueTarget}
            </span>
          </div>
          <div className="hud-metric">
            <span className="hud-metric-lbl">HAZARDS</span>
            <span className="hud-metric-val accent-amber">{activeHazards.length}</span>
          </div>
          <div className="hud-metric">
            <span className="hud-metric-lbl">SCORE</span>
            <span className="hud-metric-val">{room ? room.teamScore : session.score}</span>
          </div>
          <button
            className="hud-weather-chip"
            onClick={() => {
              const order: Array<GameSession['weather']> = ['clear', 'overcast', 'rain', 'storm'];
              session.weather = order[(order.indexOf(session.weather) + 1) % order.length];
            }}
            title="Click to cycle weather"
          >
            {session.weather === 'rain' || session.weather === 'storm' ? (
              <CloudRain size={14} />
            ) : (
              <Sun size={14} />
            )}
            <span>{session.weather.toUpperCase()}</span>
          </button>
        </div>

        <div className="hud-actions-cluster">
          <button className="hud-btn hud-btn-alert" onClick={onOpenControlRoom}>
            <Radio size={15} /> Dispatch <kbd>Tab</kbd>
          </button>
          <button className="hud-btn" onClick={onOpenCityMap}>
            <MapIcon size={15} /> Map <kbd>M</kbd>
          </button>
          <button className="hud-btn" onClick={onOpenGarage}>
            <Truck size={15} /> Fleet <kbd>V</kbd>
          </button>
          <button className="hud-btn" onClick={onOpenLevels}>
            <Trophy size={15} /> 900 Lvls <kbd>L</kbd>
          </button>
          <button className="hud-btn" onClick={onOpenMultiplayer}>
            <Users size={15} /> Co-Op <kbd>P</kbd>
          </button>
          <button className="hud-btn-icon" onClick={onCycleCamera} title="Cycle Camera (C)">
            <Camera size={16} />
          </button>
          <button className="hud-btn-icon" onClick={onToggleSound} title="Toggle Siren & Audio">
            {soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
          </button>
        </div>
      </header>

      {/* NOTIFICATION FEED (TOP-LEFT) */}
      <div className="hud-notifications">
        {session.notifications.slice(0, 3).map((n) => (
          <div key={n.id} className={`hud-toast toast-${n.type}`}>
            {n.text}
          </div>
        ))}
      </div>

      {/* CONTEXTUAL INTERACTION & PATIENT TRIAGE CARDS (BOTTOM-CENTER) */}
      <div className="hud-center-prompts">
        {session.rescuer.insideBuilding && (
          <div className="hud-prompt-card indoor-card">
            <div className="row-between">
              <strong>
                <DoorOpen size={15} style={{ verticalAlign: 'middle', marginRight: 5 }} />
                Inside: {session.rescuer.insideBuilding.label}
              </strong>
              <button className="btn-secondary btn-xs" onClick={onEnterBuilding}>
                Exit Building [G]
              </button>
            </div>
            <div className="muted-xs">
              {session.rescuer.insideBuilding.address} · Walk to glowing valves/cabinets or injured residents &amp; press [E]
            </div>
          </div>
        )}

        {!session.rescuer.insideBuilding && nearBuilding && (
          <div className="hud-prompt-card">
            <div className="row-between" style={{ gap: 12 }}>
              <div>
                <strong>{nearBuilding.label}</strong>
                <div className="muted-xs">
                  {nearBuilding.address}
                  {nearBuilding.residentialHomes > 0 && ` · ${nearBuilding.residentialHomes} Homes`}
                </div>
              </div>
              <div className="row-gap-xs">
                <button className="btn-secondary btn-xs" onClick={onToggleDoor}>
                  {session.doorsOpen[nearBuilding.id] ? 'Close Door [F]' : 'Open Door [F]'}
                </button>
                <button className="btn-primary btn-xs" onClick={onEnterBuilding}>
                  Enter Interior [G]
                </button>
              </div>
            </div>
          </div>
        )}

        {nearPatient && (
          <div className="hud-prompt-card triage-card">
            <div className="row-between">
              <span>
                <HeartPulse size={16} className="accent-red" style={{ verticalAlign: 'middle', marginRight: 5 }} />
                <strong>{nearPatient.name}</strong> — Priority P{nearPatient.priority} ({nearPatient.severity.toUpperCase()})
              </span>
              <span className="mono-sm">{Math.round(nearPatient.health)}% HP</span>
            </div>
            <div className="muted-xs" style={{ marginTop: 3 }}>
              {nearPatient.injuryLabel} · Pulse {nearPatient.pulseBpm} BPM · SpO2 {nearPatient.spo2Percent}%
            </div>
            <div className="progress-track" style={{ margin: '6px 0' }}>
              <div
                className="progress-fill"
                style={{
                  width: `${nearPatient.health}%`,
                  background: nearPatient.health > 55 ? '#22c55e' : '#ef4444',
                }}
              />
            </div>

            {nearPatient.treatmentStep < 3 ? (
              <div className="row-gap-xs" style={{ flexWrap: 'wrap' }}>
                <button
                  className={`btn-xs ${nearPatient.treatmentStep === 0 ? 'btn-primary' : 'btn-secondary'}`}
                  disabled={nearPatient.treatmentStep !== 0}
                  onClick={() => onTriageStep(nearPatient.id, 0)}
                >
                  [1] Airway &amp; O2
                </button>
                <button
                  className={`btn-xs ${nearPatient.treatmentStep === 1 ? 'btn-primary' : 'btn-secondary'}`}
                  disabled={nearPatient.treatmentStep !== 1}
                  onClick={() => onTriageStep(nearPatient.id, 1)}
                >
                  [2] Trauma Dressing
                </button>
                <button
                  className={`btn-xs ${nearPatient.treatmentStep === 2 ? 'btn-primary' : 'btn-secondary'}`}
                  disabled={nearPatient.treatmentStep !== 2}
                  onClick={() => onTriageStep(nearPatient.id, 2)}
                >
                  [3] Stabilize Vitals
                </button>
              </div>
            ) : (
              <button className="btn-primary btn-sm full-w" onClick={onActionE}>
                Pick Up &amp; Carry Patient to Ambulance [E]
              </button>
            )}
          </div>
        )}

        {carriedPatient && (
          <div className="hud-prompt-card">
            <div className="row-between">
              <span>
                Carrying <strong>{carriedPatient.name}</strong> ({Math.round(carriedPatient.health)}% HP)
              </span>
              <button className="btn-primary btn-xs" onClick={onActionE}>
                Load Into Vehicle [E]
              </button>
            </div>
          </div>
        )}
      </div>

      {/* BOTTOM-LEFT MINI-MAP */}
      <div className="hud-minimap-box" onClick={onOpenCityMap} title="Click to open full Mumbai Mega-Map">
        <svg viewBox="-220 -220 440 440" className="minimap-svg">
          <rect x={-220} y={-220} width={440} height={440} fill="#0f172a" />
          <circle cx={0} cy={0} r={195} fill="none" stroke="#1e293b" strokeWidth={2} />
          <circle cx={0} cy={0} r={100} fill="none" stroke="#1e293b" strokeDasharray="4 4" />

          {/* Nearby Hospital */}
          {(() => {
            const hx = session.currentDistrict.hospital.x - pos.x;
            const hz = session.currentDistrict.hospital.z - pos.z;
            const cx = Math.max(-195, Math.min(195, hx * 0.55));
            const cz = Math.max(-195, Math.min(195, hz * 0.55));
            return (
              <g>
                <rect x={cx - 7} y={cz - 7} width={14} height={14} rx={3} fill="#22c55e" />
                <text x={cx} y={cz + 4} textAnchor="middle" fill="#0f172a" fontSize={10} fontWeight={900}>
                  H
                </text>
              </g>
            );
          })()}

          {/* Hazards */}
          {activeHazards.map((h) => {
            const dx = Math.max(-195, Math.min(195, (h.x - pos.x) * 0.55));
            const dz = Math.max(-195, Math.min(195, (h.z - pos.z) * 0.55));
            return <circle key={h.id} cx={dx} cy={dz} r={7} fill="#ef4444" stroke="#ffffff" strokeWidth={1.5} />;
          })}

          {/* Waiting Patients */}
          {session.patients
            .filter((p) => p.status === 'waiting' || p.status === 'treated')
            .map((p) => {
              const dx = Math.max(-195, Math.min(195, (p.x - pos.x) * 0.55));
              const dz = Math.max(-195, Math.min(195, (p.z - pos.z) * 0.55));
              return <circle key={p.id} cx={dx} cy={dz} r={4.5} fill="#fde047" />;
            })}

          {/* Teammates */}
          {[...session.remotePeers.values()].map((peer) => {
            const dx = Math.max(-195, Math.min(195, (peer.x - pos.x) * 0.55));
            const dz = Math.max(-195, Math.min(195, (peer.z - pos.z) * 0.55));
            return <circle key={peer.playerId} cx={dx} cy={dz} r={6} fill="#22d3ee" />;
          })}

          {/* Player heading arrow */}
          <g transform={`rotate(${(-pos.heading * 180) / Math.PI + 180})`}>
            <polygon points="0,-11 8,9 0,5 -8,9" fill="#38bdf8" stroke="#ffffff" strokeWidth={1.5} />
          </g>
        </svg>
        <div className="minimap-caption">
          <span>{session.controlMode === 'on_foot' ? 'ON FOOT' : unit.def.shortName}</span>
          <span>H = Hospital ER</span>
        </div>
      </div>

      {/* BOTTOM-RIGHT VEHICLE TELEMETRY & CONTROLS */}
      <div className="hud-vehicle-box">
        <div className="row-between">
          <div>
            <div className="eyebrow">{unit.def.categoryLabel.toUpperCase()}</div>
            <div className="telemetry-unit-name">{unit.def.name}</div>
          </div>
          <div className="speed-readout">
            <span className="speed-num">{speedKmh}</span>
            <span className="speed-unit">km/h</span>
          </div>
        </div>

        <div className="telemetry-bars">
          <div className="bar-item">
            <span>Fuel {Math.round((unit.fuel / unit.def.fuelCapacity) * 100)}%</span>
            <div className="progress-track">
              <div
                className="progress-fill"
                style={{ width: `${(unit.fuel / unit.def.fuelCapacity) * 100}%`, background: '#38bdf8' }}
              />
            </div>
          </div>
          <div className="bar-item">
            <span>Hull {Math.round((unit.health / unit.def.maxHealth) * 100)}%</span>
            <div className="progress-track">
              <div
                className="progress-fill"
                style={{ width: `${(unit.health / unit.def.maxHealth) * 100}%`, background: '#22c55e' }}
              />
            </div>
          </div>
          {unit.def.waterCapacityLiters > 0 && (
            <div className="bar-item">
              <span>Water {Math.round(unit.waterLiters)}L</span>
              <div className="progress-track">
                <div
                  className="progress-fill"
                  style={{
                    width: `${(unit.waterLiters / unit.def.waterCapacityLiters) * 100}%`,
                    background: '#0ea5e9',
                  }}
                />
              </div>
            </div>
          )}
        </div>

        {unit.def.patientCapacity > 0 && (
          <div className="onboard-strip">
            Onboard Berths: <strong>{unit.onboardPatientIds.length}/{unit.def.patientCapacity}</strong>
            {unit.onboardPatientIds.length > 0 && ' — Drive to Green [H] Hospital Zone & press [E]!'}
          </div>
        )}

        <div className="action-btn-row">
          <button
            className={`btn-secondary btn-xs ${unit.sirenOn ? 'siren-active' : ''}`}
            onClick={onToggleSiren}
          >
            Siren [Q]
          </button>
          <button
            className="btn-primary btn-xs"
            onMouseDown={() => onTouchInput({ ability: true })}
            onMouseUp={() => onTouchInput({ ability: false })}
            onTouchStart={() => onTouchInput({ ability: true })}
            onTouchEnd={() => onTouchInput({ ability: false })}
          >
            <Flame size={13} /> {unit.def.abilityName.split(' ')[0]} [X]
          </button>
          <button className="btn-secondary btn-xs" onClick={onActionE}>
            {session.controlMode === 'driving' ? 'Step Out / Admit [E]' : 'Interact / Board [E]'}
          </button>
        </div>

        {/* Touch / Mouse Quick Pedals */}
        <div className="touch-pad-row">
          <button
            className="pad-btn"
            onMouseDown={() => onTouchInput({ left: true })}
            onMouseUp={() => onTouchInput({ left: false })}
            onTouchStart={() => onTouchInput({ left: true })}
            onTouchEnd={() => onTouchInput({ left: false })}
          >
            ◀
          </button>
          <button
            className="pad-btn"
            onMouseDown={() => onTouchInput({ forward: true })}
            onMouseUp={() => onTouchInput({ forward: false })}
            onTouchStart={() => onTouchInput({ forward: true })}
            onTouchEnd={() => onTouchInput({ forward: false })}
          >
            ▲ Drive
          </button>
          <button
            className="pad-btn"
            onMouseDown={() => onTouchInput({ backward: true })}
            onMouseUp={() => onTouchInput({ backward: false })}
            onTouchStart={() => onTouchInput({ backward: true })}
            onTouchEnd={() => onTouchInput({ backward: false })}
          >
            ▼ Rev
          </button>
          <button
            className="pad-btn"
            onMouseDown={() => onTouchInput({ right: true })}
            onMouseUp={() => onTouchInput({ right: false })}
            onTouchStart={() => onTouchInput({ right: true })}
            onTouchEnd={() => onTouchInput({ right: false })}
          >
            ▶
          </button>
        </div>
      </div>
    </div>
  );
};
