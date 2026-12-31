import React, { useMemo, useState } from 'react';
import { Award, Star, Play, Lock, Download, Upload, Trophy, X } from 'lucide-react';
import { getDisasterMeta } from '../data/disasters';
import { findDistrictById } from '../data/districts';
import { ACHIEVEMENTS_CATALOG, CAMPAIGN_STAGES, getCampaignLevel } from '../data/levels';
import { getVehicleById } from '../data/vehicles';
import { PlayerProfile } from '../network/apiClient';

interface Props {
  profile: PlayerProfile;
  currentLevel: number;
  onClose: () => void;
  onSelectLevel: (levelNumber: number) => void;
  onImportSave: (snapshot: Partial<PlayerProfile>) => void;
}

export const LevelSelectorModal: React.FC<Props> = ({
  profile,
  currentLevel,
  onClose,
  onSelectLevel,
  onImportSave,
}) => {
  const initialStage = Math.max(1, Math.min(9, Math.floor(((currentLevel || 1) - 1) / 100) + 1));
  const [selectedStage, setSelectedStage] = useState<number>(initialStage);
  const [pageInStage, setPageInStage] = useState<number>(0); // 4 pages of 25 levels per stage = 100 levels
  const [jumpInput, setJumpInput] = useState<string>('');
  const [subTab, setSubTab] = useState<'levels' | 'achievements' | 'save'>('levels');

  const stageMeta = CAMPAIGN_STAGES[selectedStage - 1];

  const visibleLevels = useMemo(() => {
    const start = stageMeta.minLevel + pageInStage * 25;
    const list = [];
    for (let l = start; l < start + 25 && l <= stageMeta.maxLevel; l++) {
      list.push(getCampaignLevel(l));
    }
    return list;
  }, [selectedStage, pageInStage]);

  const totalStarsEarned = Object.values(profile.completedLevels).reduce((acc, v) => acc + v.stars, 0);

  const handleJump = (e: React.FormEvent) => {
    e.preventDefault();
    const num = Math.max(1, Math.min(900, Number(jumpInput) || 1));
    const st = Math.floor((num - 1) / 100) + 1;
    const pg = Math.floor(((num - 1) % 100) / 25);
    setSelectedStage(st);
    setPageInStage(pg);
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(profile, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `drc-mumbai-save-${profile.callsign.toLowerCase()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        onImportSave(parsed);
      } catch {
        alert('Invalid save file JSON.');
      }
    };
    reader.readAsText(file);
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-panel modal-xl">
        <div className="modal-header">
          <div>
            <h2 className="modal-title">
              <Trophy size={20} className="accent-amber" /> 900-Level Campaign Operations &amp; Records
            </h2>
            <p className="modal-subtitle">
              Unlocked Up To Level {profile.highestUnlockedLevel} / 900 · {totalStarsEarned} Total Stars · {profile.xp.toLocaleString()} XP
            </p>
          </div>
          <div className="row-gap-sm">
            <button
              className={`tab-btn ${subTab === 'levels' ? 'active' : ''}`}
              onClick={() => setSubTab('levels')}
            >
              900 Levels
            </button>
            <button
              className={`tab-btn ${subTab === 'achievements' ? 'active' : ''}`}
              onClick={() => setSubTab('achievements')}
            >
              Achievements ({profile.achievements.length}/{ACHIEVEMENTS_CATALOG.length})
            </button>
            <button
              className={`tab-btn ${subTab === 'save' ? 'active' : ''}`}
              onClick={() => setSubTab('save')}
            >
              Save / Load
            </button>
            <button className="btn-icon" onClick={onClose} aria-label="Close levels">
              <X size={18} />
            </button>
          </div>
        </div>

        {subTab === 'levels' && (
          <>
            {/* 9 Difficulty Stage Tabs */}
            <div className="stage-strip">
              {CAMPAIGN_STAGES.map((st) => (
                <button
                  key={st.stageNumber}
                  className={`stage-pill ${selectedStage === st.stageNumber ? 'active' : ''}`}
                  style={{
                    borderColor: selectedStage === st.stageNumber ? st.badgeColor : undefined,
                  }}
                  onClick={() => {
                    setSelectedStage(st.stageNumber);
                    setPageInStage(0);
                  }}
                >
                  <span className="stage-num" style={{ color: st.badgeColor }}>
                    Stage {st.stageNumber} ({st.minLevel}–{st.maxLevel})
                  </span>
                  <span className="stage-lbl">{st.title}</span>
                </button>
              ))}
            </div>

            <div className="row-between" style={{ marginBottom: 12, flexWrap: 'wrap', gap: 10 }}>
              <div>
                <strong style={{ color: stageMeta.badgeColor }}>
                  Stage {stageMeta.stageNumber}: {stageMeta.title}
                </strong>{' '}
                <span className="muted-xs">— {stageMeta.subtitle}</span>
              </div>

              <div className="row-gap-sm">
                {[0, 1, 2, 3].map((p) => {
                  const s = stageMeta.minLevel + p * 25;
                  return (
                    <button
                      key={p}
                      className={`btn-secondary btn-xs ${pageInStage === p ? 'active-outline' : ''}`}
                      onClick={() => setPageInStage(p)}
                    >
                      {s}–{s + 24}
                    </button>
                  );
                })}
                <form onSubmit={handleJump} className="row-gap-sm">
                  <input
                    type="number"
                    min={1}
                    max={900}
                    placeholder="Jump 1-900"
                    value={jumpInput}
                    onChange={(e) => setJumpInput(e.target.value)}
                    className="input-sm"
                    style={{ width: 108 }}
                  />
                  <button type="submit" className="btn-secondary btn-xs">
                    Go
                  </button>
                </form>
              </div>
            </div>

            <div className="level-grid">
              {visibleLevels.map((lvl) => {
                const record = profile.completedLevels[lvl.levelNumber];
                const isUnlocked = lvl.levelNumber <= profile.highestUnlockedLevel;
                const dist = findDistrictById(lvl.districtId);

                return (
                  <div key={lvl.levelNumber} className={`level-card ${isUnlocked ? '' : 'locked-card'}`}>
                    <div className="row-between">
                      <span className="level-num-badge">LVL {lvl.levelNumber}</span>
                      <span className="stars-row">
                        {[1, 2, 3].map((s) => (
                          <Star
                            key={s}
                            size={13}
                            fill={(record?.stars ?? 0) >= s ? '#facc15' : 'transparent'}
                            color={(record?.stars ?? 0) >= s ? '#facc15' : '#475569'}
                          />
                        ))}
                      </span>
                    </div>

                    <div className="level-title">{lvl.missionTitle}</div>
                    <div className="muted-xs">
                      {dist.shortName} · {lvl.weather.toUpperCase()} · {Math.round(lvl.timeLimitSec / 60)}m limit
                    </div>

                    <div className="row-gap-xs" style={{ marginTop: 6, flexWrap: 'wrap' }}>
                      {lvl.disasters.slice(0, 2).map((d) => {
                        const m = getDisasterMeta(d);
                        return (
                          <span key={d} className="badge-tag" style={{ background: m.badgeColor }}>
                            {m.shortLabel}
                          </span>
                        );
                      })}
                      <span className="badge-pill">Target {lvl.rescueTarget}/{lvl.totalPatients}</span>
                    </div>

                    {lvl.unlockVehicleId && (
                      <div className="unlock-note">
                        Unlocks: {getVehicleById(lvl.unlockVehicleId).shortName}
                      </div>
                    )}

                    <div style={{ marginTop: 'auto', paddingTop: 8 }}>
                      <button
                        className={isUnlocked ? 'btn-primary btn-xs full-w' : 'btn-secondary btn-xs full-w'}
                        onClick={() => {
                          onSelectLevel(lvl.levelNumber);
                          onClose();
                        }}
                      >
                        {isUnlocked ? (
                          <>
                            <Play size={13} /> Deploy (+{lvl.rewardCoins}c)
                          </>
                        ) : (
                          <>
                            <Lock size={12} /> Sim Drill Lvl {lvl.levelNumber}
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {subTab === 'achievements' && (
          <div className="vehicle-grid">
            {ACHIEVEMENTS_CATALOG.map((ach) => {
              const earned = profile.achievements.includes(ach.id);
              return (
                <div key={ach.id} className={`vehicle-card ${earned ? 'equipped' : ''}`}>
                  <div className="row-between">
                    <Award size={22} className={earned ? 'accent-amber' : 'muted-text'} />
                    <span className="badge-pill">{earned ? 'UNLOCKED' : 'LOCKED'}</span>
                  </div>
                  <h3 className="vehicle-card-title">{ach.title}</h3>
                  <p className="muted-xs">{ach.description}</p>
                </div>
              );
            })}
          </div>
        )}

        {subTab === 'save' && (
          <div className="save-panel">
            <div className="card-block">
              <h3 className="panel-heading">Database &amp; Local Backup Synchronization</h3>
              <p className="muted-text">
                Your 900-level progression, coins, XP, statistics, and unlocked vehicles automatically persist to the SQLite backend database AND browser cache. You can also export or restore portable JSON save files anytime.
              </p>
              <div className="stat-grid-2" style={{ margin: '14px 0' }}>
                <div className="mini-stat">
                  <div>
                    <div className="mini-stat-val">{profile.stats.totalRescued}</div>
                    <div className="mini-stat-lbl">Total Patients Admitted</div>
                  </div>
                </div>
                <div className="mini-stat">
                  <div>
                    <div className="mini-stat-val">{profile.stats.totalMissionsWon}</div>
                    <div className="mini-stat-lbl">Missions Completed</div>
                  </div>
                </div>
              </div>
              <div className="row-gap-sm">
                <button className="btn-primary" onClick={handleExportJson}>
                  <Download size={16} /> Export Save File (.json)
                </button>
                <label className="btn-secondary" style={{ cursor: 'pointer' }}>
                  <Upload size={16} /> Import Save File (.json)
                  <input type="file" accept=".json" onChange={handleImportFile} style={{ display: 'none' }} />
                </label>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
