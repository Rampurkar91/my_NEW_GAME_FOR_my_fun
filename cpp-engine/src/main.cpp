#include "../include/CityGraph.hpp"
#include "../include/LevelCampaign.hpp"
#include "../include/VehicleFleet.hpp"

#include <cstdlib>
#include <iomanip>
#include <iostream>
#include <sstream>
#include <string>

namespace {

std::string jsonEscape(const std::string& s) {
    std::ostringstream oss;
    for (char c : s) {
        switch (c) {
            case '"': oss << "\\\""; break;
            case '\\': oss << "\\\\"; break;
            case '\n': oss << "\\n"; break;
            case '\r': oss << "\\r"; break;
            case '\t': oss << "\\t"; break;
            default: oss << c; break;
        }
    }
    return oss.str();
}

// Lightweight flat JSON field extractors for fast IPC queries
std::string extractString(const std::string& json, const std::string& key, const std::string& defVal = "") {
    const std::string needle = "\"" + key + "\"";
    auto pos = json.find(needle);
    if (pos == std::string::npos) return defVal;
    pos = json.find(':', pos + needle.size());
    if (pos == std::string::npos) return defVal;
    pos = json.find('"', pos + 1);
    if (pos == std::string::npos) return defVal;
    const auto end = json.find('"', pos + 1);
    if (end == std::string::npos) return defVal;
    return json.substr(pos + 1, end - pos - 1);
}

double extractNumber(const std::string& json, const std::string& key, double defVal = 0.0) {
    const std::string needle = "\"" + key + "\"";
    auto pos = json.find(needle);
    if (pos == std::string::npos) return defVal;
    pos = json.find(':', pos + needle.size());
    if (pos == std::string::npos) return defVal;
    ++pos;
    while (pos < json.size() && (json[pos] == ' ' || json[pos] == '\t')) ++pos;
    char* endPtr = nullptr;
    const double v = std::strtod(json.c_str() + pos, &endPtr);
    if (endPtr == json.c_str() + pos) return defVal;
    return v;
}

bool extractBool(const std::string& json, const std::string& key, bool defVal = false) {
    const std::string needle = "\"" + key + "\"";
    auto pos = json.find(needle);
    if (pos == std::string::npos) return defVal;
    pos = json.find(':', pos + needle.size());
    if (pos == std::string::npos) return defVal;
    const auto sub = json.substr(pos + 1, 12);
    if (sub.find("true") != std::string::npos) return true;
    if (sub.find("false") != std::string::npos) return false;
    return defVal;
}

} // namespace

int main(int argc, char** argv) {
    drc::CityGraph city;
    drc::VehicleFleetCatalog fleet;

    if (argc > 1 && std::string(argv[1]) == "--summary") {
        const auto summary = city.computeCitySummary();
        std::cout << "{\"engine\":\"cpp17\",\"totalDistricts\":" << summary.totalDistricts
                  << ",\"totalResidentialHomes\":" << summary.totalResidentialHomes
                  << ",\"totalCommercialProperties\":" << summary.totalCommercialProperties
                  << ",\"totalEmergencyFacilities\":" << summary.totalEmergencyFacilities
                  << ",\"maxLevels\":" << drc::LevelCampaign::MAX_LEVELS
                  << ",\"totalVehicles\":" << fleet.vehicles().size() << "}\n";
        return 0;
    }

    std::string line;
    while (std::getline(std::cin, line)) {
        if (line.empty()) continue;
        const std::string cmd = extractString(line, "cmd");
        const std::string reqId = extractString(line, "id", "0");
        std::ostringstream out;
        out << std::fixed << std::setprecision(2);

        if (cmd == "city_summary") {
            const auto s = city.computeCitySummary();
            out << "{\"id\":\"" << jsonEscape(reqId) << "\",\"ok\":true"
                << ",\"totalDistricts\":" << s.totalDistricts
                << ",\"totalResidentialHomes\":" << s.totalResidentialHomes
                << ",\"totalCommercialProperties\":" << s.totalCommercialProperties
                << ",\"totalEmergencyFacilities\":" << s.totalEmergencyFacilities
                << ",\"worldSizeMeters\":" << s.worldSizeMeters << "}";
        } else if (cmd == "route") {
            const drc::Vec2 start{extractNumber(line, "sx"), extractNumber(line, "sz")};
            const drc::Vec2 goal{extractNumber(line, "gx"), extractNumber(line, "gz")};
            const std::string modeStr = extractString(line, "mode", "fastest");
            drc::RouteMode mode = drc::RouteMode::FASTEST;
            if (modeStr == "safest") mode = drc::RouteMode::SAFEST;
            else if (modeStr == "water") mode = drc::RouteMode::WATER_CAPABLE;
            else if (modeStr == "heavy") mode = drc::RouteMode::HEAVY_CLEARANCE;

            const auto r = city.computeOptimalRoute(start, goal, mode);
            out << "{\"id\":\"" << jsonEscape(reqId) << "\",\"ok\":true"
                << ",\"reachable\":" << (r.reachable ? "true" : "false")
                << ",\"etaSeconds\":" << r.totalCostSeconds
                << ",\"distanceMeters\":" << r.totalDistanceMeters
                << ",\"districts\":[";
            for (std::size_t i = 0; i < r.districtSequence.size(); ++i) {
                if (i > 0) out << ",";
                out << "\"" << jsonEscape(r.districtSequence[i]) << "\"";
            }
            out << "],\"waypoints\":[";
            for (std::size_t i = 0; i < r.waypoints.size(); ++i) {
                if (i > 0) out << ",";
                out << "{\"x\":" << r.waypoints[i].x << ",\"z\":" << r.waypoints[i].z << "}";
            }
            out << "]}";
        } else if (cmd == "recommend") {
            const auto dtype = drc::disasterTypeFromId(extractString(line, "disaster", "building_fire"));
            const int patients = static_cast<int>(extractNumber(line, "patients", 3));
            const bool flooded = extractBool(line, "flooded", false);
            const auto squad = fleet.recommendSquad(dtype, patients, flooded);

            out << "{\"id\":\"" << jsonEscape(reqId) << "\",\"ok\":true,\"recommendations\":[";
            for (std::size_t i = 0; i < squad.size(); ++i) {
                if (i > 0) out << ",";
                out << "{\"vehicleId\":\"" << jsonEscape(squad[i].vehicleId) << "\""
                    << ",\"vehicleName\":\"" << jsonEscape(squad[i].vehicleName) << "\""
                    << ",\"roleReason\":\"" << jsonEscape(squad[i].roleReason) << "\""
                    << ",\"priorityRank\":" << squad[i].priorityRank
                    << ",\"score\":" << squad[i].suitabilityScore << "}";
            }
            out << "]}";
        } else if (cmd == "level") {
            const int lvl = static_cast<int>(extractNumber(line, "level", 1));
            const auto def = drc::LevelCampaign::generateLevel(lvl);
            out << "{\"id\":\"" << jsonEscape(reqId) << "\",\"ok\":true"
                << ",\"levelNumber\":" << def.levelNumber
                << ",\"stageNumber\":" << def.stageNumber
                << ",\"stageTitle\":\"" << jsonEscape(def.stageTitle) << "\""
                << ",\"missionTitle\":\"" << jsonEscape(def.missionTitle) << "\""
                << ",\"districtId\":\"" << jsonEscape(def.districtId) << "\""
                << ",\"totalPatients\":" << def.totalPatients
                << ",\"criticalPatients\":" << def.criticalPatients
                << ",\"hazardCount\":" << def.hazardCount
                << ",\"timeLimitSec\":" << def.timeLimitSec
                << ",\"rescueTarget\":" << def.rescueTarget
                << ",\"minSurvivalRate\":" << def.minSurvivalRate
                << ",\"weather\":\"" << jsonEscape(def.weather) << "\""
                << ",\"timeOfDay\":\"" << jsonEscape(def.timeOfDay) << "\""
                << ",\"rewardCoins\":" << def.rewardCoins
                << ",\"rewardXp\":" << def.rewardXp
                << ",\"unlockVehicleId\":\"" << jsonEscape(def.unlockVehicleId) << "\""
                << ",\"disasters\":[";
            for (std::size_t i = 0; i < def.disasters.size(); ++i) {
                if (i > 0) out << ",";
                out << "\"" << drc::disasterTypeToId(def.disasters[i]) << "\"";
            }
            out << "]}";
        } else if (cmd == "evaluate") {
            drc::MissionOutcomeInput inp;
            inp.levelNumber = static_cast<int>(extractNumber(line, "level", 1));
            inp.rescuedPatients = static_cast<int>(extractNumber(line, "rescued", 0));
            inp.deceasedPatients = static_cast<int>(extractNumber(line, "deceased", 0));
            inp.hazardsResolved = static_cast<int>(extractNumber(line, "hazardsResolved", 0));
            inp.elapsedSec = static_cast<int>(extractNumber(line, "elapsedSec", 120));
            inp.averagePatientHealth = extractNumber(line, "avgHealth", 80.0);
            inp.alreadyCompletedBefore = extractBool(line, "alreadyCompleted", false);

            const auto ev = drc::LevelCampaign::evaluateOutcome(inp);
            out << "{\"id\":\"" << jsonEscape(reqId) << "\",\"ok\":true"
                << ",\"passed\":" << (ev.passed ? "true" : "false")
                << ",\"stars\":" << ev.stars
                << ",\"score\":" << ev.score
                << ",\"coinsAwarded\":" << ev.coinsAwarded
                << ",\"xpAwarded\":" << ev.xpAwarded
                << ",\"unlockedVehicleId\":\"" << jsonEscape(ev.unlockedVehicleId) << "\""
                << ",\"summaryReason\":\"" << jsonEscape(ev.summaryReason) << "\"}";
        } else {
            out << "{\"id\":\"" << jsonEscape(reqId) << "\",\"ok\":false,\"error\":\"Unknown command\"}";
        }

        std::cout << out.str() << std::endl;
    }

    return 0;
}
