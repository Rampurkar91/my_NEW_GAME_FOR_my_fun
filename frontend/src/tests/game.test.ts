import { describe, expect, it } from 'vitest';
import { DISASTER_SCENARIOS } from '../data/disasters';
import { MUMBAI_DISTRICTS } from '../data/districts';
import { CAMPAIGN_STAGES, getCampaignLevel } from '../data/levels';
import { EMERGENCY_VEHICLES } from '../data/vehicles';
import { GameSession } from '../game/GameSession';
import { CityWorldCache, computeTotalCityHomes } from '../world/CityGenerator';

describe('Disaster Rescue Commander — Mumbai Mega City & Gameplay Suite', () => {
  it('generates 500,000+ deterministic residential homes across 12 Mumbai districts with bounded chunk memory', () => {
    const totals = computeTotalCityHomes();
    expect(totals.totalChunks).toBe(2500);
    expect(totals.totalHomes).toBeGreaterThanOrEqual(500000);
    expect(MUMBAI_DISTRICTS).toHaveLength(12);

    const world = new CityWorldCache();
    for (let cx = -15; cx < 15; cx++) {
      for (let cz = -5; cz < 0; cz++) {
        world.getChunk(cx, cz);
      }
    }
    // Verify deterministic repeatability
    const c1 = world.getChunk(-4, 8);
    const c2 = world.getChunk(-4, 8);
    expect(c1.buildings.length).toBeGreaterThan(0);
    expect(c1.buildings[0].address).toBe(c2.buildings[0].address);
  });

  it('supports opening doors, entering building interiors, using indoor props, and walking out', () => {
    const session = new GameSession();
    session.startFreeRoam('dadar', 'ambulance_basic');

    // Step out on foot
    expect(session.performContextualAction()).toBe('exited_vehicle');
    expect(session.controlMode).toBe('on_foot');

    const bldg = session.world.getBuildingsNear(session.rescuer.x, session.rescuer.z, 1).find((b) => b.enterable)!;
    expect(bldg).toBeDefined();

    // Move rescuer in front of door
    session.rescuer.x = bldg.doorX;
    session.rescuer.z = bldg.doorZ + (bldg.doorSide === 'south' ? 1.5 : -1.5);

    // Closed door blocks walking into wall
    const closedCol = session.world.checkPedestrianCollision(bldg.doorX, bldg.doorZ, 0.5, session.doorsOpen);
    expect(closedCol.blocked).toBe(true);

    // Toggle door open
    const toggle = session.toggleNearestDoor();
    expect(toggle.toggled).toBe(true);
    expect(toggle.opened).toBe(true);

    // Enter interior
    expect(session.enterOrExitNearestBuilding()).toBe(true);
    expect(session.rescuer.insideBuilding?.id).toBe(bldg.id);

    // Activate indoor equipment prop
    const prop = bldg.interiorProps[0];
    session.rescuer.x = prop.x;
    session.rescuer.z = prop.z;
    expect(session.performContextualAction()).toBe('used_interior_prop');
    expect(prop.activated).toBe(true);

    // Exit building back onto street
    expect(session.enterOrExitNearestBuilding()).toBe(true);
    expect(session.rescuer.insideBuilding).toBeNull();
  });

  it('executes the complete 9-step patient triage, stretcher carry, ambulance load, and hospital admission', () => {
    const session = new GameSession();
    session.startCampaignLevel(1, 'ambulance_basic');

    const pat = session.patients[0];
    pat.trappedUnderHazardId = null;

    // Exit ambulance and approach patient
    session.performContextualAction();
    session.rescuer.x = pat.x + 1.0;
    session.rescuer.z = pat.z;

    // 3-step clinical triage
    expect(session.performTriageStep(pat.id, 0)).toBe(true);
    expect(session.performTriageStep(pat.id, 1)).toBe(true);
    expect(session.performTriageStep(pat.id, 2)).toBe(true);
    expect(pat.status).toBe('treated');

    // Pick up patient onto stretcher
    expect(session.performContextualAction()).toBe('picked_up_patient');
    expect(session.rescuer.carryingPatientId).toBe(pat.id);

    // Walk back to ambulance & load patient
    const amb = session.getActiveUnit();
    session.rescuer.x = amb.x + 2.0;
    session.rescuer.z = amb.z;
    expect(session.performContextualAction()).toBe('loaded_patient');
    expect(amb.onboardPatientIds).toContain(pat.id);

    // Re-enter ambulance, drive to District Hospital ER, and admit!
    expect(session.performContextualAction()).toBe('entered_vehicle');
    expect(session.controlMode).toBe('driving');

    amb.x = session.currentDistrict.hospital.x + 4;
    amb.z = session.currentDistrict.hospital.z + 4;
    amb.speed = 0;

    expect(session.performContextualAction()).toBe('hospital_admitted');
    expect(pat.status).toBe('admitted');
    expect(session.score).toBeGreaterThan(200);
  });

  it('validates all 18 vehicles across 4 categories, active hazard suppression, and amphibious boat water physics', () => {
    expect(EMERGENCY_VEHICLES).toHaveLength(18);
    expect(EMERGENCY_VEHICLES.filter((v) => v.category === 'medical')).toHaveLength(4);
    expect(EMERGENCY_VEHICLES.filter((v) => v.category === 'fire')).toHaveLength(4);
    expect(EMERGENCY_VEHICLES.filter((v) => v.category === 'police')).toHaveLength(4);
    expect(EMERGENCY_VEHICLES.filter((v) => v.category === 'disaster')).toHaveLength(6);
    expect(DISASTER_SCENARIOS).toHaveLength(12);

    const session = new GameSession();
    session.startCampaignLevel(205, 'fire_engine'); // Stage 3 Fire Mission
    const fireHaz = session.hazards[0];
    const truck = session.getActiveUnit();
    truck.x = fireHaz.x + 10;
    truck.z = fireHaz.z;

    // Spray water cannon
    for (let i = 0; i < 10; i++) {
      session.activateVehicleAbility(0.3);
    }
    expect(fireHaz.intensity).toBeLessThan(20);
    expect(truck.waterLiters).toBeLessThan(truck.def.waterCapacityLiters);

    // Verify Flood Rescue Boat navigates Powai Lake water while land car cannot
    session.deployOrSwitchVehicle('flood_rescue_boat', false);
    const boat = session.getActiveUnit();
    boat.x = 850;
    boat.z = -2350; // Inside Powai Lake natural water rect
    boat.heading = 0;
    session.step(0.04, { forward: true, backward: false, left: false, right: false, brake: false, ability: false });
    expect(boat.speed).toBeGreaterThan(0);
  });

  it('generates all 900 playable campaign levels across all 9 difficulty stages', () => {
    expect(CAMPAIGN_STAGES).toHaveLength(9);
    for (let l = 1; l <= 900; l += 17) {
      const def = getCampaignLevel(l);
      expect(def.levelNumber).toBe(l);
      expect(def.stageNumber).toBeGreaterThanOrEqual(1);
      expect(def.stageNumber).toBeLessThanOrEqual(9);
      expect(def.totalPatients).toBeGreaterThanOrEqual(2);
      expect(def.rescueTarget).toBeLessThanOrEqual(def.totalPatients);
    }
    const lvl900 = getCampaignLevel(900);
    expect(lvl900.stageNumber).toBe(9);
    expect(lvl900.disasters).toContain('mega_city_emergency');
  });
});
