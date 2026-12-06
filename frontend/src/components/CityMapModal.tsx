import React, { useState } from 'react';
import { MapPin, Navigation, ZoomIn, ZoomOut, Home, Building2, X } from 'lucide-react';
import { MUMBAI_DISTRICTS, MumbaiDistrict, WATER_ZONES } from '../data/districts';
import { GameSession } from '../game/GameSession';
import { computeTotalCityHomes } from '../world/CityGenerator';

interface Props {
  session: GameSession;
  onClose: () => void;
  onTravelDistrict: (districtId: string) => void;
  onSetWaypoint: (x: number, z: number, label: string) => void;
}

const CITY_STATS = computeTotalCityHomes();

export const CityMapModal: React.FC<Props> = ({
  session,
  onClose,
  onTravelDistrict,
  onSetWaypoint,
}) => {
  const [zoom, setZoom] = useState(1.0);
  const [selectedDistrict, setSelectedDistrict] = useState<MumbaiDistrict>(session.currentDistrict);

  const playerPos = session.getPlayerPosition();
  // Map [-4000, 4000] -> [0, 800] SVG space
  const toSvg = (wx: number, wz: number) => ({
    x: ((wx + 4000) / 8000) * 800,
    y: ((wz + 4000) / 8000) * 800,
  });

  const pSvg = toSvg(playerPos.x, playerPos.z);

  return (
    <div className="modal-backdrop">
      <div className="modal-panel modal-xl">
        <div className="modal-header">
          <div>
            <h2 className="modal-title">
              <MapPin size={20} className="accent-cyan" /> Mumbai Metropolitan Mega-Map &amp; District Atlas
            </h2>
            <p className="modal-subtitle">
              {CITY_STATS.totalHomes.toLocaleString()} Addressable Residential Homes · 12 Districts · {CITY_STATS.totalChunks.toLocaleString()} Streamed Chunks
            </p>
          </div>
          <div className="row-gap-sm">
            <button className="btn-secondary btn-sm" onClick={() => setZoom((z) => Math.max(0.8, +(z - 0.25).toFixed(2)))}>
              <ZoomOut size={15} />
            </button>
            <span className="badge-pill">{Math.round(zoom * 100)}%</span>
            <button className="btn-secondary btn-sm" onClick={() => setZoom((z) => Math.min(2.5, +(z + 0.25).toFixed(2)))}>
              <ZoomIn size={15} />
            </button>
            <button className="btn-icon" onClick={onClose} aria-label="Close map">
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="city-map-layout">
          <div className="city-map-viewport">
            <svg
              viewBox="0 0 800 800"
              style={{
                width: `${100 * zoom}%`,
                height: `${100 * zoom}%`,
                minWidth: '100%',
                minHeight: '100%',
              }}
            >
              <rect x={0} y={0} width={800} height={800} fill="#0f172a" />

              {/* Grid lines */}
              {Array.from({ length: 16 }).map((_, i) => (
                <g key={i}>
                  <line x1={i * 50} y1={0} x2={i * 50} y2={800} stroke="#1e293b" strokeWidth={1} />
                  <line x1={0} y1={i * 50} x2={800} y2={i * 50} stroke="#1e293b" strokeWidth={1} />
                </g>
              ))}

              {/* Water bodies */}
              {WATER_ZONES.map((wz) => {
                const p0 = toSvg(wz.minX, wz.minZ);
                const p1 = toSvg(wz.maxX, wz.maxZ);
                return (
                  <rect
                    key={wz.id}
                    x={p0.x}
                    y={p0.y}
                    width={p1.x - p0.x}
                    height={p1.y - p0.y}
                    fill="#0369a1"
                    opacity={0.65}
                    rx={6}
                  />
                );
              })}

              {/* Suburban Rail Corridors */}
              <line x1={toSvg(-720, 0).x} y1={0} x2={toSvg(-720, 0).x} y2={800} stroke="#f59e0b" strokeDasharray="6 5" strokeWidth={2.2} />
              <line x1={toSvg(1120, 0).x} y1={0} x2={toSvg(1120, 0).x} y2={800} stroke="#f59e0b" strokeDasharray="6 5" strokeWidth={2.2} />

              {/* Major Arterial & Bridge Connections */}
              {MUMBAI_DISTRICTS.map((d, idx) => {
                const next = MUMBAI_DISTRICTS[(idx + 1) % MUMBAI_DISTRICTS.length];
                const a = toSvg(d.center.x, d.center.z);
                const b = toSvg(next.center.x, next.center.z);
                return <line key={d.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#334155" strokeWidth={2.5} />;
              })}

              {/* Active Hazards */}
              {session.hazards
                .filter((h) => h.intensity > 0)
                .map((h) => {
                  const pt = toSvg(h.x, h.z);
                  return (
                    <g key={h.id} onClick={() => onSetWaypoint(h.x, h.z, h.title)} style={{ cursor: 'pointer' }}>
                      <circle cx={pt.x} cy={pt.y} r={12} fill="#ef4444" opacity={0.32} />
                      <circle cx={pt.x} cy={pt.y} r={5.5} fill="#ef4444" stroke="#ffffff" strokeWidth={1.5} />
                    </g>
                  );
                })}

              {/* Active Patients */}
              {session.patients
                .filter((p) => p.status !== 'admitted' && p.status !== 'deceased')
                .map((p) => {
                  const pt = toSvg(p.x, p.z);
                  return <circle key={p.id} cx={pt.x} cy={pt.y} r={4} fill="#fde047" stroke="#0f172a" strokeWidth={1} />;
                })}

              {/* District Markers */}
              {MUMBAI_DISTRICTS.map((d) => {
                const pt = toSvg(d.center.x, d.center.z);
                const hPt = toSvg(d.hospital.x, d.hospital.z);
                const isSelected = selectedDistrict.id === d.id;
                return (
                  <g key={d.id} onClick={() => setSelectedDistrict(d)} style={{ cursor: 'pointer' }}>
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={isSelected ? 18 : 13}
                      fill={d.accentColor}
                      opacity={isSelected ? 0.35 : 0.18}
                    />
                    <circle
                      cx={pt.x}
                      cy={pt.y}
                      r={6.5}
                      fill={d.accentColor}
                      stroke="#ffffff"
                      strokeWidth={isSelected ? 2.5 : 1.2}
                    />
                    <rect x={hPt.x - 4} y={hPt.y - 4} width={8} height={8} rx={2} fill="#22c55e" />
                    <text
                      x={pt.x}
                      y={pt.y - 12}
                      textAnchor="middle"
                      fill="#f8fafc"
                      fontSize={11}
                      fontWeight={700}
                    >
                      {d.shortName}
                    </text>
                  </g>
                );
              })}

              {/* Multiplayer Remote Peers */}
              {[...session.remotePeers.values()].map((peer) => {
                const pt = toSvg(peer.x, peer.z);
                return (
                  <g key={peer.playerId}>
                    <circle cx={pt.x} cy={pt.y} r={6} fill="#22d3ee" stroke="#0f172a" strokeWidth={1.5} />
                    <text x={pt.x} y={pt.y + 14} textAnchor="middle" fill="#22d3ee" fontSize={10} fontWeight={600}>
                      {peer.callsign}
                    </text>
                  </g>
                );
              })}

              {/* Player Marker */}
              <circle cx={pSvg.x} cy={pSvg.y} r={11} fill="#38bdf8" opacity={0.35} />
              <circle cx={pSvg.x} cy={pSvg.y} r={6} fill="#38bdf8" stroke="#ffffff" strokeWidth={2} />
            </svg>
          </div>

          <div className="city-map-sidebar">
            <div className="card-block">
              <span className="eyebrow" style={{ color: selectedDistrict.accentColor }}>
                SELECTED METROPOLITAN SECTOR
              </span>
              <h3 className="panel-heading">{selectedDistrict.name}</h3>
              <p className="muted-text">{selectedDistrict.description}</p>

              <div className="stat-grid-2">
                <div className="mini-stat">
                  <Home size={15} className="accent-cyan" />
                  <div>
                    <div className="mini-stat-val">{selectedDistrict.estimatedHomes.toLocaleString()}</div>
                    <div className="mini-stat-lbl">Residential Homes</div>
                  </div>
                </div>
                <div className="mini-stat">
                  <Building2 size={15} className="accent-amber" />
                  <div>
                    <div className="mini-stat-val">{selectedDistrict.landmark.split('&')[0]}</div>
                    <div className="mini-stat-lbl">Key Landmark</div>
                  </div>
                </div>
              </div>

              <div className="facility-list">
                <div><strong>Hospital:</strong> {selectedDistrict.hospital.name}</div>
                <div><strong>Fire HQ:</strong> {selectedDistrict.fireStation.name}</div>
                <div><strong>Police HQ:</strong> {selectedDistrict.policeStation.name}</div>
              </div>

              <div className="col-gap-sm" style={{ marginTop: 12 }}>
                <button
                  className="btn-primary"
                  onClick={() => {
                    onTravelDistrict(selectedDistrict.id);
                    onClose();
                  }}
                >
                  <Navigation size={16} /> Fast-Deploy to {selectedDistrict.shortName}
                </button>
                <button
                  className="btn-secondary"
                  onClick={() => {
                    onSetWaypoint(
                      selectedDistrict.hospital.x,
                      selectedDistrict.hospital.z,
                      selectedDistrict.hospital.name
                    );
                    onClose();
                  }}
                >
                  Set GPS to {selectedDistrict.shortName} Hospital
                </button>
              </div>
            </div>

            <div className="card-block">
              <div className="eyebrow">ALL 12 MUMBAI DISTRICTS</div>
              <div className="district-chip-grid">
                {MUMBAI_DISTRICTS.map((d) => (
                  <button
                    key={d.id}
                    className={`district-chip ${selectedDistrict.id === d.id ? 'active' : ''}`}
                    onClick={() => setSelectedDistrict(d)}
                  >
                    <span className="dot" style={{ background: d.accentColor }} />
                    {d.shortName}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
