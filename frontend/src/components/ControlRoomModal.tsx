import React, { useEffect, useState } from 'react';
import { Radio, ShieldAlert, Send, Crosshair, Truck, X } from 'lucide-react';
import { getDisasterMeta } from '../data/disasters';
import { getVehicleById } from '../data/vehicles';
import { GameSession, HazardEntity } from '../game/GameSession';
import { fetchDispatchRecommendationsApi } from '../network/apiClient';

interface Props {
  session: GameSession;
  unlockedVehicles: string[];
  onClose: () => void;
  onDispatchAiUnit: (vehicleId: string, hazardId?: string) => void;
  onTakeControlUnit: (instanceId: string) => void;
  onPingTeammates?: (x: number, z: number, label: string) => void;
}

export const ControlRoomModal: React.FC<Props> = ({
  session,
  unlockedVehicles,
  onClose,
  onDispatchAiUnit,
  onTakeControlUnit,
  onPingTeammates,
}) => {
  const activeHazards = session.hazards.filter((h) => h.intensity > 0);
  const [selectedHazard, setSelectedHazard] = useState<HazardEntity | null>(activeHazards[0] ?? null);
  const [recommendations, setRecommendations] = useState<
    Array<{ vehicleId: string; vehicleName: string; roleReason: string; priorityRank: number; score: number }>
  >([]);

  useEffect(() => {
    const h = selectedHazard ?? activeHazards[0];
    if (!h) return;
    const waitingPatients = session.patients.filter(
      (p) => p.status !== 'admitted' && p.status !== 'deceased'
    ).length;
    fetchDispatchRecommendationsApi(h.type, Math.max(1, waitingPatients), h.isFloodZone).then((recs) => {
      if (recs.length > 0) {
        setRecommendations(recs);
      } else {
        const meta = getDisasterMeta(h.type);
        setRecommendations(
          meta.recommendedVehicles.map((vid, idx) => {
            const v = getVehicleById(vid);
            return {
              vehicleId: v.id,
              vehicleName: v.name,
              roleReason: v.abilityDescription,
              priorityRank: idx + 1,
              score: 96 - idx * 5,
            };
          })
        );
      }
    });
  }, [selectedHazard?.id, activeHazards.length]);

  return (
    <div className="modal-backdrop">
      <div className="modal-panel modal-xl">
        <div className="modal-header">
          <div>
            <h2 className="modal-title">
              <Radio size={20} className="accent-red" /> Mumbai 112 Central Emergency Control Room
            </h2>
            <p className="modal-subtitle">
              Real-time Emergency Calls · C++17 Intelligent Fleet Recommendations · Multi-Unit Dispatch &amp; Tracking
            </p>
          </div>
          <button className="btn-icon" onClick={onClose} aria-label="Close control room">
            <X size={18} />
          </button>
        </div>

        <div className="control-room-grid">
          {/* Column 1: Incoming Emergency Calls & Active Disasters */}
          <div className="card-block scroll-col">
            <div className="eyebrow">INCOMING EMERGENCY CALLS ({activeHazards.length} ACTIVE)</div>
            {activeHazards.length === 0 ? (
              <div className="empty-box">
                All sector hazards neutralized! Transport remaining patients to hospital ER.
              </div>
            ) : (
              activeHazards.map((h) => {
                const meta = getDisasterMeta(h.type);
                const isSel = selectedHazard?.id === h.id;
                return (
                  <div
                    key={h.id}
                    className={`call-card ${isSel ? 'selected' : ''}`}
                    onClick={() => setSelectedHazard(h)}
                  >
                    <div className="row-between">
                      <span className="badge-tag" style={{ background: meta.badgeColor }}>
                        {meta.shortLabel}
                      </span>
                      <span className="mono-sm">{Math.round(h.intensity)}% Intensity</span>
                    </div>
                    <div className="call-title">{h.title}</div>
                    <div className="muted-xs">{meta.alertMessage}</div>
                    <div className="progress-track" style={{ marginTop: 6 }}>
                      <div
                        className="progress-fill"
                        style={{ width: `${h.intensity}%`, background: meta.badgeColor }}
                      />
                    </div>
                    <div className="row-gap-sm" style={{ marginTop: 8 }}>
                      <button
                        className="btn-secondary btn-xs"
                        onClick={(e) => {
                          e.stopPropagation();
                          session.dispatchWaypoint = { x: h.x, z: h.z, label: h.title };
                          onPingTeammates?.(h.x, h.z, h.title);
                        }}
                      >
                        <Crosshair size={13} /> Mark GPS / Ping Team
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Column 2: C++17 Recommended Response Squad */}
          <div className="card-block scroll-col">
            <div className="eyebrow">AI &amp; C++17 RECOMMENDED RESPONSE UNITS</div>
            {selectedHazard ? (
              <>
                <p className="muted-xs" style={{ marginBottom: 10 }}>
                  Optimal vehicle lineup for <strong>{selectedHazard.title}</strong>:
                </p>
                {recommendations.map((rec) => {
                  const isUnlocked = unlockedVehicles.includes(rec.vehicleId);
                  return (
                    <div key={rec.vehicleId} className="rec-card">
                      <div className="row-between">
                        <strong>
                          #{rec.priorityRank} {rec.vehicleName}
                        </strong>
                        <span className="badge-pill">Match {Math.round(rec.score)}%</span>
                      </div>
                      <p className="muted-xs">{rec.roleReason}</p>
                      <div className="row-gap-sm" style={{ marginTop: 8 }}>
                        <button
                          className="btn-primary btn-xs"
                          onClick={() => onDispatchAiUnit(rec.vehicleId, selectedHazard.id)}
                        >
                          <Send size={13} /> Dispatch Unit
                        </button>
                        {!isUnlocked && (
                          <span className="muted-xs">(Temporary Emergency Mutual-Aid Unit)</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </>
            ) : (
              <div className="empty-box">Select an emergency call to view recommended vehicles.</div>
            )}
          </div>

          {/* Column 3: Live Fleet Tracking & Direct Takeover */}
          <div className="card-block scroll-col">
            <div className="eyebrow">DEPLOYED FLEET TRACKER ({session.units.length} UNITS)</div>
            {session.units.map((u) => {
              const isCurrent = u.instanceId === session.activeUnitId;
              return (
                <div key={u.instanceId} className={`rec-card ${isCurrent ? 'selected' : ''}`}>
                  <div className="row-between">
                    <span>
                      <Truck size={14} style={{ marginRight: 5, verticalAlign: 'middle' }} />
                      <strong>{u.def.name}</strong>
                    </span>
                    <span className="badge-pill">{u.aiControlled ? 'AI DISPATCH' : 'YOU'}</span>
                  </div>
                  <div className="muted-xs" style={{ marginTop: 4 }}>
                    {u.aiStatusText}
                  </div>
                  <div className="row-between muted-xs" style={{ marginTop: 6 }}>
                    <span>Fuel: {Math.round((u.fuel / u.def.fuelCapacity) * 100)}%</span>
                    <span>Patients: {u.onboardPatientIds.length}/{u.def.patientCapacity}</span>
                    {u.def.waterCapacityLiters > 0 && <span>Water: {Math.round(u.waterLiters)}L</span>}
                  </div>
                  {!isCurrent && (
                    <button
                      className="btn-secondary btn-xs"
                      style={{ marginTop: 8, width: '100%' }}
                      onClick={() => {
                        onTakeControlUnit(u.instanceId);
                        onClose();
                      }}
                    >
                      <ShieldAlert size={13} /> Take Direct 3D Control
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
