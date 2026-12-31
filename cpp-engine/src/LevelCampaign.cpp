#include "../include/LevelCampaign.hpp"
#include <algorithm>
#include <array>
#include <cmath>

namespace drc {

namespace {
constexpr std::array<const char*, 12> DISTRICT_IDS = {
    "colaba", "marine_drive", "worli_sealink", "dharavi",
    "dadar", "bkc", "juhu", "andheri_air",
    "powai", "mithi_river", "chembur_ind", "navi_mumbai"
};

constexpr std::array<const char*, 4> TIMES_OF_DAY = {
    "day", "sunset", "night", "dawn"
};

std::string unlockMilestoneForLevel(int lvl) {
    switch (lvl) {
        case 5:   return "rescue_truck";
        case 12:  return "ambulance_als";
        case 15:  return "flood_rescue_boat";
        case 20:  return "police_van";
        case 25:  return "patient_transport";
        case 30:  return "search_rescue_suv";
        case 35:  return "water_tanker";
        case 40:  return "traffic_control";
        case 50:  return "rescue_fire_truck";
        case 60:  return "mobile_medical_unit";
        case 75:  return "ladder_fire_truck";
        case 90:  return "police_erv";
        case 110: return "heavy_rescue";
        case 130: return "crane_recovery";
        case 150: return "disaster_command";
        default:  return "";
    }
}
} // namespace

std::string LevelCampaign::stageTitleFor(int stageNumber) {
    switch (stageNumber) {
        case 1: return "Basic Rescue Operations";
        case 2: return "Traffic and Road Accidents";
        case 3: return "Fire and Building Rescue";
        case 4: return "Medical Emergency Operations";
        case 5: return "Flood and Water Rescue";
        case 6: return "Earthquake and Building Collapse";
        case 7: return "Industrial and Chemical Disasters";
        case 8: return "Multiple Simultaneous Disasters";
        case 9: return "Mega City Emergency Challenges";
        default: return "Basic Rescue Operations";
    }
}

LevelDefinition LevelCampaign::generateLevel(int rawLevel) {
    const int lvl = std::clamp(rawLevel, 1, MAX_LEVELS);
    const int stage = ((lvl - 1) / 100) + 1; // 1..9
    const int indexInStage = (lvl - 1) % 100; // 0..99

    LevelDefinition def;
    def.levelNumber = lvl;
    def.stageNumber = stage;
    def.stageTitle = stageTitleFor(stage);
    def.districtId = DISTRICT_IDS[static_cast<std::size_t>((lvl * 5 + stage * 3) % DISTRICT_IDS.size())];
    def.timeOfDay = TIMES_OF_DAY[static_cast<std::size_t>((lvl + stage) % TIMES_OF_DAY.size())];
    def.unlockVehicleId = unlockMilestoneForLevel(lvl);

    // Weather selection aligned with stage & progression
    if (stage == 5) {
        def.weather = (indexInStage % 2 == 0) ? "rain" : "storm";
        if (indexInStage % 3 == 0) def.districtId = "mithi_river";
        else if (indexInStage % 3 == 1) def.districtId = "powai";
    } else if (stage == 7) {
        if (indexInStage % 2 == 0) def.districtId = "chembur_ind";
        def.weather = (indexInStage % 4 == 3) ? "rain" : "overcast";
    } else if (lvl % 7 == 0) {
        def.weather = "storm";
    } else if (lvl % 4 == 0) {
        def.weather = "rain";
    } else if (lvl % 3 == 0) {
        def.weather = "overcast";
    } else {
        def.weather = "clear";
    }

    // Disasters by stage
    switch (stage) {
        case 1: // 1-100: Basic Rescue Operations
            def.disasters = { (indexInStage % 3 == 0) ? DisasterType::ROAD_ACCIDENT : DisasterType::BUILDING_FIRE };
            def.totalPatients = 2 + (indexInStage / 35);
            def.criticalPatients = (indexInStage >= 25) ? 1 : 0;
            def.hazardCount = 1 + (indexInStage / 50);
            def.missionTitle = "Sector Response #" + std::to_string(lvl);
            break;
        case 2: // 101-200: Traffic and Road Accidents
            if (indexInStage % 5 == 4) {
                def.disasters = { DisasterType::TRAIN_ACCIDENT, DisasterType::ROAD_ACCIDENT };
                def.districtId = "dadar";
            } else if (indexInStage % 3 == 2) {
                def.disasters = { DisasterType::MULTI_VEHICLE_PILEUP };
            } else {
                def.disasters = { DisasterType::ROAD_ACCIDENT };
            }
            def.totalPatients = 3 + (indexInStage / 30);
            def.criticalPatients = 1 + (indexInStage / 50);
            def.hazardCount = 2 + (indexInStage / 40);
            def.missionTitle = "Expressway Alert #" + std::to_string(lvl);
            break;
        case 3: // 201-300: Fire and Building Rescue
            def.disasters = { DisasterType::BUILDING_FIRE };
            if (indexInStage >= 60) def.disasters.push_back(DisasterType::GAS_LEAKAGE);
            def.totalPatients = 3 + (indexInStage / 25);
            def.criticalPatients = 1 + (indexInStage / 40);
            def.hazardCount = 2 + (indexInStage / 30);
            def.missionTitle = "Inferno Extraction #" + std::to_string(lvl);
            break;
        case 4: // 301-400: Medical Emergency Operations
            def.disasters = { DisasterType::ROAD_ACCIDENT };
            if (indexInStage % 2 == 1) def.disasters.push_back(DisasterType::BUILDING_FIRE);
            def.totalPatients = 4 + (indexInStage / 20);
            def.criticalPatients = 2 + (indexInStage / 35);
            def.hazardCount = 2 + (indexInStage / 40);
            def.missionTitle = "Code Red Mass Triage #" + std::to_string(lvl);
            break;
        case 5: // 401-500: Flood and Water Rescue
            def.disasters = { DisasterType::FLOOD };
            if (indexInStage >= 40) def.disasters.push_back(DisasterType::STORM_WEATHER);
            def.totalPatients = 4 + (indexInStage / 25);
            def.criticalPatients = 1 + (indexInStage / 35);
            def.hazardCount = 3 + (indexInStage / 35);
            def.missionTitle = "Monsoon Flood Surge #" + std::to_string(lvl);
            break;
        case 6: // 501-600: Earthquake and Building Collapse
            def.disasters = { DisasterType::EARTHQUAKE, DisasterType::BUILDING_COLLAPSE };
            def.totalPatients = 5 + (indexInStage / 22);
            def.criticalPatients = 2 + (indexInStage / 30);
            def.hazardCount = 3 + (indexInStage / 28);
            def.missionTitle = "Seismic Collapse Response #" + std::to_string(lvl);
            break;
        case 7: // 601-700: Industrial and Chemical Disasters
            if (indexInStage % 3 == 0) def.disasters = { DisasterType::INDUSTRIAL_ACCIDENT, DisasterType::GAS_LEAKAGE };
            else if (indexInStage % 3 == 1) def.disasters = { DisasterType::CHEMICAL_EMERGENCY };
            else def.disasters = { DisasterType::GAS_LEAKAGE, DisasterType::BUILDING_FIRE };
            def.totalPatients = 5 + (indexInStage / 20);
            def.criticalPatients = 2 + (indexInStage / 28);
            def.hazardCount = 4 + (indexInStage / 30);
            def.missionTitle = "Hazmat Containment #" + std::to_string(lvl);
            break;
        case 8: // 701-800: Multiple Simultaneous Disasters
            def.disasters = {
                DisasterType::BUILDING_FIRE,
                DisasterType::MULTI_VEHICLE_PILEUP,
                (indexInStage % 2 == 0) ? DisasterType::FLOOD : DisasterType::BUILDING_COLLAPSE
            };
            def.totalPatients = 6 + (indexInStage / 20);
            def.criticalPatients = 3 + (indexInStage / 30);
            def.hazardCount = 4 + (indexInStage / 25);
            def.missionTitle = "Multi-Sector Crisis #" + std::to_string(lvl);
            break;
        case 9: // 801-900: Mega City Emergency Challenges
        default:
            def.disasters = {
                DisasterType::MEGA_CITY_EMERGENCY,
                DisasterType::EARTHQUAKE,
                DisasterType::BUILDING_FIRE,
                DisasterType::CHEMICAL_EMERGENCY
            };
            def.totalPatients = 7 + (indexInStage / 18);
            def.criticalPatients = 3 + (indexInStage / 25);
            def.hazardCount = 5 + (indexInStage / 22);
            def.missionTitle = "Mumbai Omega Protocol #" + std::to_string(lvl);
            break;
    }

    def.rescueTarget = std::max(1, static_cast<int>(std::ceil(def.totalPatients * 0.8)));
    def.minSurvivalRate = std::min(0.95, 0.68 + stage * 0.025);
    // Generous but challenging time budget scaling with patient/hazard count
    def.timeLimitSec = std::clamp(210 + def.totalPatients * 48 + def.hazardCount * 24 - stage * 8, 180, 720);
    def.rewardCoins = 400 + stage * 180 + indexInStage * 8;
    def.rewardXp = 150 + stage * 95 + indexInStage * 5;
    return def;
}

MissionEvaluation LevelCampaign::evaluateOutcome(const MissionOutcomeInput& input) {
    const LevelDefinition def = generateLevel(input.levelNumber);
    MissionEvaluation eval;

    const double survivalRate = (def.totalPatients > 0)
        ? static_cast<double>(input.rescuedPatients) / static_cast<double>(def.totalPatients)
        : 1.0;

    const bool metTarget = input.rescuedPatients >= def.rescueTarget;
    const bool withinTime = input.elapsedSec <= def.timeLimitSec;
    const bool metSurvival = survivalRate + 1e-6 >= def.minSurvivalRate;

    eval.passed = metTarget && withinTime && metSurvival;

    const int baseRescueScore = input.rescuedPatients * 300;
    const int hazardScore = input.hazardsResolved * 180;
    const int healthBonus = static_cast<int>(std::round(std::clamp(input.averagePatientHealth, 0.0, 100.0) * 3.5));
    const int timeRemaining = std::max(0, def.timeLimitSec - input.elapsedSec);
    const int speedBonus = timeRemaining * 4;
    const int casualtyPenalty = input.deceasedPatients * 250;

    eval.score = std::max(0, baseRescueScore + hazardScore + healthBonus + speedBonus - casualtyPenalty);

    if (!eval.passed) {
        eval.stars = 0;
        eval.coinsAwarded = std::max(40, input.rescuedPatients * 35);
        eval.xpAwarded = std::max(25, input.rescuedPatients * 20);
        if (!withinTime) eval.summaryReason = "Mission timer expired before rescue target was achieved.";
        else if (!metTarget) eval.summaryReason = "Insufficient patients admitted to hospital.";
        else eval.summaryReason = "Patient survival rate fell below stage threshold.";
        return eval;
    }

    eval.stars = 1;
    if (input.deceasedPatients == 0 && input.averagePatientHealth >= 60.0) {
        eval.stars += 1;
    }
    if (input.elapsedSec <= static_cast<int>(def.timeLimitSec * 0.75) &&
        input.hazardsResolved >= std::max(1, def.hazardCount - 1)) {
        eval.stars += 1;
    }

    const double starMultiplier = 0.7 + eval.stars * 0.2;
    if (input.alreadyCompletedBefore) {
        // Replay awards 25% operational stipend; full XP
        eval.coinsAwarded = static_cast<int>(std::round(def.rewardCoins * 0.25 * starMultiplier));
    } else {
        eval.coinsAwarded = static_cast<int>(std::round(def.rewardCoins * starMultiplier));
        eval.unlockedVehicleId = def.unlockVehicleId;
    }
    eval.xpAwarded = static_cast<int>(std::round(def.rewardXp * starMultiplier));
    eval.summaryReason = "All primary emergency objectives accomplished.";
    return eval;
}

} // namespace drc
