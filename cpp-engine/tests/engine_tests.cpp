#include "../include/CityGraph.hpp"
#include "../include/LevelCampaign.hpp"
#include "../include/VehicleFleet.hpp"

#include <cassert>
#include <iostream>
#include <set>

int main() {
    drc::CityGraph city;
    drc::VehicleFleetCatalog fleet;

    // 1. Verify 12 Mumbai Districts & >= 500,000 Residential Homes
    const auto summary = city.computeCitySummary();
    assert(summary.totalDistricts == 12);
    assert(summary.totalResidentialHomes >= 500000);
    std::cout << "[PASS] Mumbai Mega City capacity verified: "
              << summary.totalResidentialHomes << " residential homes across "
              << summary.totalDistricts << " districts.\n";

    // 2. Verify Dijkstra shortest-path & water-channel routing
    const auto roadRoute = city.computeOptimalRoute({-2400.0, 2800.0}, {2600.0, 400.0}, drc::RouteMode::FASTEST);
    assert(roadRoute.reachable);
    assert(roadRoute.totalDistanceMeters > 1000.0);
    assert(!roadRoute.districtSequence.empty());

    const auto boatRoute = city.computeOptimalRoute({-2400.0, 2800.0}, {-2200.0, -1600.0}, drc::RouteMode::WATER_CAPABLE);
    assert(boatRoute.reachable);
    std::cout << "[PASS] Dijkstra road & marine/flood water routing verified.\n";

    // 3. Verify all 18 Emergency Vehicles across 4 categories
    assert(fleet.vehicles().size() == 18);
    std::set<std::string> ids;
    for (const auto& v : fleet.vehicles()) {
        ids.insert(v->spec().id);
    }
    assert(ids.size() == 18);
    assert(fleet.findById("flood_rescue_boat") != nullptr);
    assert(fleet.findById("ladder_fire_truck") != nullptr);
    assert(fleet.findById("crane_recovery") != nullptr);
    assert(fleet.findById("mobile_medical_unit") != nullptr);

    // 4. Verify intelligent dispatch recommendations for Fire, Flood, Collapse & Pileup
    const auto fireRec = fleet.recommendSquad(drc::DisasterType::BUILDING_FIRE, 4, false);
    assert(fireRec.size() == 4);
    assert(fireRec[0].vehicleId == "ladder_fire_truck" || fireRec[0].vehicleId == "fire_engine");

    const auto floodRec = fleet.recommendSquad(drc::DisasterType::FLOOD, 5, true);
    assert(floodRec[0].vehicleId == "flood_rescue_boat");

    const auto trainRec = fleet.recommendSquad(drc::DisasterType::TRAIN_ACCIDENT, 6, false);
    assert(trainRec[0].vehicleId == "crane_recovery");
    std::cout << "[PASS] All 18 vehicles & polymorphic dispatch recommendations verified.\n";

    // 5. Verify all 900 Playable Levels across 9 Stages
    std::set<int> stagesSeen;
    for (int lvl = 1; lvl <= 900; ++lvl) {
        const auto def = drc::LevelCampaign::generateLevel(lvl);
        assert(def.levelNumber == lvl);
        assert(def.stageNumber >= 1 && def.stageNumber <= 9);
        stagesSeen.insert(def.stageNumber);
        assert(!def.disasters.empty());
        assert(def.totalPatients >= 2);
        assert(def.rescueTarget >= 1 && def.rescueTarget <= def.totalPatients);
        assert(def.timeLimitSec >= 180);
        assert(city.findDistrict(def.districtId) != nullptr);
    }
    assert(stagesSeen.size() == 9);

    // 6. Verify 3-Star Mission Evaluation & Anti-Farming Replay Policy
    const auto lvl12 = drc::LevelCampaign::generateLevel(12);
    const auto firstClear = drc::LevelCampaign::evaluateOutcome({
        12, lvl12.totalPatients, 0, lvl12.hazardCount, 90, 88.0, false
    });
    assert(firstClear.passed);
    assert(firstClear.stars == 3);
    assert(firstClear.unlockedVehicleId == "ambulance_als");

    const auto replayClear = drc::LevelCampaign::evaluateOutcome({
        12, lvl12.totalPatients, 0, lvl12.hazardCount, 90, 88.0, true
    });
    assert(replayClear.passed);
    assert(replayClear.coinsAwarded < firstClear.coinsAwarded);
    assert(replayClear.unlockedVehicleId.empty());

    std::cout << "[PASS] All 900 levels across 9 difficulty stages & evaluation verified.\n";
    return 0;
}
