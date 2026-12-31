#pragma once

#include "Types.hpp"
#include <string>
#include <vector>

namespace drc {

struct LevelDefinition {
    int levelNumber{1};       // 1..900
    int stageNumber{1};       // 1..9
    std::string stageTitle;
    std::string missionTitle;
    std::string districtId;
    std::vector<DisasterType> disasters;
    int totalPatients{2};
    int criticalPatients{0};
    int hazardCount{1};
    int timeLimitSec{240};
    int rescueTarget{2};
    double minSurvivalRate{0.75};
    std::string weather;      // clear, overcast, rain, storm
    std::string timeOfDay;    // dawn, day, sunset, night
    int rewardCoins{500};
    int rewardXp{200};
    std::string unlockVehicleId; // non-empty on milestone levels
};

struct MissionOutcomeInput {
    int levelNumber{1};
    int rescuedPatients{0};
    int deceasedPatients{0};
    int hazardsResolved{0};
    int elapsedSec{0};
    double averagePatientHealth{80.0};
    bool alreadyCompletedBefore{false};
};

struct MissionEvaluation {
    bool passed{false};
    int stars{0};            // 0..3
    int score{0};
    int coinsAwarded{0};
    int xpAwarded{0};
    std::string unlockedVehicleId;
    std::string summaryReason;
};

class LevelCampaign {
public:
    static constexpr int MAX_LEVELS = 900;

    static LevelDefinition generateLevel(int levelNumber);
    static MissionEvaluation evaluateOutcome(const MissionOutcomeInput& input);
    static std::string stageTitleFor(int stageNumber);
};

} // namespace drc
