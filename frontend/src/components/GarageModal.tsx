import React, { useState } from 'react';
import { Truck, Lock, CheckCircle2, Coins, Shield, Droplets, Users, X } from 'lucide-react';
import { EMERGENCY_VEHICLES, VehicleCategoryId } from '../data/vehicles';
import { PlayerProfile } from '../network/apiClient';

interface Props {
  profile: PlayerProfile;
  equippedVehicleId: string;
  onClose: () => void;
  onDeployVehicle: (vehicleId: string) => void;
  onPurchaseVehicle: (vehicleId: string, priceCoins: number) => void;
}

export const GarageModal: React.FC<Props> = ({
  profile,
  equippedVehicleId,
  onClose,
  onDeployVehicle,
  onPurchaseVehicle,
}) => {
  const [filter, setFilter] = useState<'all' | VehicleCategoryId>('all');

  const filtered = EMERGENCY_VEHICLES.filter((v) => filter === 'all' || v.category === filter);

  return (
    <div className="modal-backdrop">
      <div className="modal-panel modal-xl">
        <div className="modal-header">
          <div>
            <h2 className="modal-title">
              <Truck size={20} className="accent-amber" /> Emergency Fleet Garage &amp; Deployment (18 Units)
            </h2>
            <p className="modal-subtitle">
              Medical · Fire Brigade · Police Tactical · Heavy Disaster &amp; Amphibious Flood Rescue
            </p>
          </div>
          <div className="row-gap-sm">
            <span className="coin-badge">
              <Coins size={15} /> {profile.coins.toLocaleString()} Coins
            </span>
            <button className="btn-icon" onClick={onClose} aria-label="Close garage">
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="tab-row">
          {([
            ['all', `All Fleet (${EMERGENCY_VEHICLES.length})`],
            ['medical', 'Medical (4)'],
            ['fire', 'Fire Brigade (4)'],
            ['police', 'Police & Security (4)'],
            ['disaster', 'Disaster Response (6)'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              className={`tab-btn ${filter === id ? 'active' : ''}`}
              onClick={() => setFilter(id)}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="vehicle-grid">
          {filtered.map((v) => {
            const isUnlocked = profile.unlockedVehicles.includes(v.id);
            const isEquipped = equippedVehicleId === v.id;
            const canAfford = profile.coins >= v.priceCoins;

            return (
              <div key={v.id} className={`vehicle-card ${isEquipped ? 'equipped' : ''}`}>
                <div className="row-between">
                  <span
                    className="color-swatch"
                    style={{
                      background: `linear-gradient(135deg, ${v.primaryColor} 50%, ${v.secondaryColor} 50%)`,
                    }}
                  />
                  <span className="badge-pill">{v.categoryLabel}</span>
                </div>

                <h3 className="vehicle-card-title">{v.name}</h3>
                <div className="ability-pill">{v.abilityName}</div>
                <p className="muted-xs">{v.abilityDescription}</p>

                <div className="vehicle-specs-row">
                  <span>{v.topSpeedKmh} km/h</span>
                  <span>
                    <Shield size={12} /> {v.maxHealth} HP
                  </span>
                  {v.patientCapacity > 0 && (
                    <span>
                      <Users size={12} /> {v.patientCapacity} Berths
                    </span>
                  )}
                  {v.waterCapacityLiters > 0 && (
                    <span>
                      <Droplets size={12} /> {v.waterCapacityLiters}L
                    </span>
                  )}
                  {v.waterCapable && <span className="accent-cyan">Amphibious</span>}
                </div>

                <div style={{ marginTop: 'auto', paddingTop: 10 }}>
                  {isUnlocked ? (
                    <button
                      className={isEquipped ? 'btn-success-outline full-w' : 'btn-primary full-w'}
                      onClick={() => {
                        onDeployVehicle(v.id);
                        onClose();
                      }}
                    >
                      <CheckCircle2 size={15} /> {isEquipped ? 'Active Unit (Redeploy)' : 'Deploy Vehicle'}
                    </button>
                  ) : (
                    <button
                      className="btn-secondary full-w"
                      disabled={!canAfford}
                      onClick={() => onPurchaseVehicle(v.id, v.priceCoins)}
                    >
                      <Lock size={14} /> Requisition ({v.priceCoins.toLocaleString()} Coins · Free at Lvl {v.unlockLevel})
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
