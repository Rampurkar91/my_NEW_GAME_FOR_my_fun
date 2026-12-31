#pragma once

#include "Types.hpp"
#include <cstdint>
#include <string>
#include <vector>

namespace drc {

struct DistrictNode {
    int index{0};
    std::string id;
    std::string name;
    std::string zoneType;
    Vec2 center;
    Vec2 hospitalPos;
    Vec2 fireStationPos;
    Vec2 policeStationPos;
    int baseDensity{1}; // residential units multiplier
    bool coastalOrWater{false};
};

struct GraphEdge {
    int to{0};
    double distanceMeters{0.0};
    double speedFactor{1.0}; // >1.0 = highway/bridge
    bool isWaterChannel{false};
    bool hazardAffected{false};
};

struct RouteResult {
    bool reachable{false};
    double totalCostSeconds{0.0};
    double totalDistanceMeters{0.0};
    std::vector<std::string> districtSequence;
    std::vector<Vec2> waypoints;
};

struct CitySummary {
    int chunkGridSize{50};
    double worldSizeMeters{8000.0};
    int totalDistricts{12};
    std::int64_t totalResidentialHomes{0};
    int totalCommercialProperties{0};
    int totalEmergencyFacilities{0};
};

class CityGraph {
public:
    CityGraph();

    const std::vector<DistrictNode>& districts() const { return districts_; }
    const DistrictNode* findDistrict(const std::string& id) const;
    int findNearestDistrictIndex(const Vec2& pos) const;

    void setDistrictHazard(const std::string& districtId, bool active);

    RouteResult computeOptimalRoute(
        const Vec2& start,
        const Vec2& goal,
        RouteMode mode = RouteMode::FASTEST) const;

    static int chunkResidentialUnits(int cx, int cz);
    CitySummary computeCitySummary() const;

private:
    std::vector<DistrictNode> districts_;
    std::vector<std::vector<GraphEdge>> adjacency_;

    void addBidirectionalEdge(int a, int b, double speedFactor, bool isWater = false);
};

} // namespace drc
