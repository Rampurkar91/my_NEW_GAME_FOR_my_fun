#pragma once

#include <cmath>
#include <string>
#include <vector>

namespace drc {

struct Vec2 {
    double x{0.0};
    double z{0.0};

    double distanceTo(const Vec2& other) const {
        const double dx = x - other.x;
        const double dz = z - other.z;
        return std::sqrt(dx * dx + dz * dz);
    }
};

enum class VehicleCategory {
    MEDICAL = 0,
    FIRE = 1,
    POLICE = 2,
    DISASTER = 3
};

enum class DisasterType {
    BUILDING_FIRE = 0,
    ROAD_ACCIDENT = 1,
    TRAIN_ACCIDENT = 2,
    FLOOD = 3,
    EARTHQUAKE = 4,
    BUILDING_COLLAPSE = 5,
    INDUSTRIAL_ACCIDENT = 6,
    GAS_LEAKAGE = 7,
    CHEMICAL_EMERGENCY = 8,
    MULTI_VEHICLE_PILEUP = 9,
    STORM_WEATHER = 10,
    MEGA_CITY_EMERGENCY = 11
};

enum class RouteMode {
    FASTEST = 0,
    SAFEST = 1,
    WATER_CAPABLE = 2,
    HEAVY_CLEARANCE = 3
};

inline std::string disasterTypeToId(DisasterType t) {
    switch (t) {
        case DisasterType::BUILDING_FIRE: return "building_fire";
        case DisasterType::ROAD_ACCIDENT: return "road_accident";
        case DisasterType::TRAIN_ACCIDENT: return "train_accident";
        case DisasterType::FLOOD: return "flood";
        case DisasterType::EARTHQUAKE: return "earthquake";
        case DisasterType::BUILDING_COLLAPSE: return "building_collapse";
        case DisasterType::INDUSTRIAL_ACCIDENT: return "industrial_accident";
        case DisasterType::GAS_LEAKAGE: return "gas_leakage";
        case DisasterType::CHEMICAL_EMERGENCY: return "chemical_emergency";
        case DisasterType::MULTI_VEHICLE_PILEUP: return "multi_vehicle_pileup";
        case DisasterType::STORM_WEATHER: return "storm_weather";
        case DisasterType::MEGA_CITY_EMERGENCY: return "mega_city_emergency";
    }
    return "building_fire";
}

inline DisasterType disasterTypeFromId(const std::string& id) {
    if (id == "building_fire") return DisasterType::BUILDING_FIRE;
    if (id == "road_accident") return DisasterType::ROAD_ACCIDENT;
    if (id == "train_accident") return DisasterType::TRAIN_ACCIDENT;
    if (id == "flood") return DisasterType::FLOOD;
    if (id == "earthquake") return DisasterType::EARTHQUAKE;
    if (id == "building_collapse") return DisasterType::BUILDING_COLLAPSE;
    if (id == "industrial_accident") return DisasterType::INDUSTRIAL_ACCIDENT;
    if (id == "gas_leakage") return DisasterType::GAS_LEAKAGE;
    if (id == "chemical_emergency") return DisasterType::CHEMICAL_EMERGENCY;
    if (id == "multi_vehicle_pileup") return DisasterType::MULTI_VEHICLE_PILEUP;
    if (id == "storm_weather") return DisasterType::STORM_WEATHER;
    if (id == "mega_city_emergency") return DisasterType::MEGA_CITY_EMERGENCY;
    return DisasterType::BUILDING_FIRE;
}

} // namespace drc
