#include "../include/CityGraph.hpp"
#include <algorithm>
#include <cstdint>
#include <limits>
#include <queue>

namespace drc {

CityGraph::CityGraph() {
    districts_ = {
        {0,  "colaba",      "Colaba & Nariman Point",         "commercial_highrise", {-2400.0,  2800.0}, {-2280.0,  2720.0}, {-2480.0,  2880.0}, {-2340.0,  2900.0}, 280, true},
        {1,  "marine_drive","Marine Drive & Girgaon",         "coastal_residential", {-2200.0,  1400.0}, {-2080.0,  1340.0}, {-2280.0,  1480.0}, {-2140.0,  1520.0}, 240, true},
        {2,  "worli_sealink","Bandra-Worli Sea Link & Worli", "bridge_towers",       {-2400.0,     0.0}, {-2260.0,   -80.0}, {-2480.0,    90.0}, {-2320.0,   120.0}, 260, true},
        {3,  "dharavi",     "Dharavi High-Density Zone",      "high_density_slum",   { -600.0,   300.0}, { -480.0,   220.0}, { -690.0,   380.0}, { -520.0,   410.0}, 320, false},
        {4,  "dadar",       "Dadar Central Rail Hub",         "rail_market_hub",     { -700.0,  1300.0}, { -580.0,  1220.0}, { -790.0,  1380.0}, { -640.0,  1420.0}, 270, false},
        {5,  "bkc",         "Bandra Kurla Complex (BKC)",     "business_hq",         { -400.0,  -800.0}, { -280.0,  -880.0}, { -490.0,  -720.0}, { -340.0,  -690.0}, 210, false},
        {6,  "juhu",        "Juhu & Versova Coastal",         "coastal_malls",       {-2200.0, -1600.0}, {-2080.0, -1680.0}, {-2290.0, -1520.0}, {-2140.0, -1480.0}, 230, true},
        {7,  "andheri_air", "Andheri & International Airport","airport_highway",     { -500.0, -2100.0}, { -380.0, -2180.0}, { -590.0, -2020.0}, { -430.0, -1980.0}, 190, false},
        {8,  "powai",       "Powai Lake & University Campus", "lake_university",     { 1100.0, -2200.0}, { 1220.0, -2280.0}, { 1010.0, -2120.0}, { 1160.0, -2080.0}, 200, true},
        {9,  "mithi_river", "Mithi River & Thane Floodplain", "river_floodplain",    { 1100.0,  -500.0}, { 1220.0,  -580.0}, { 1010.0,  -420.0}, { 1160.0,  -380.0}, 220, true},
        {10, "chembur_ind", "Chembur & Kurla Industrial Belt","industrial_factories",{ 1200.0,  1100.0}, { 1320.0,  1020.0}, { 1110.0,  1180.0}, { 1260.0,  1220.0}, 160, false},
        {11, "navi_mumbai", "Navi Mumbai Mega Township",      "planned_township",    { 2600.0,   400.0}, { 2720.0,   320.0}, { 2510.0,   480.0}, { 2660.0,   520.0}, 300, true}
    };

    adjacency_.resize(districts_.size());

    // Coastal Western Freeway & Sea Link
    addBidirectionalEdge(0, 1, 1.35, false);
    addBidirectionalEdge(1, 2, 1.40, false);
    addBidirectionalEdge(2, 6, 1.45, false); // Sea Link north extension

    // Central Arterial & Eastern Express Highway
    addBidirectionalEdge(1, 4, 1.10, false);
    addBidirectionalEdge(4, 3, 1.00, false);
    addBidirectionalEdge(2, 3, 1.15, false);
    addBidirectionalEdge(3, 5, 1.25, false);
    addBidirectionalEdge(5, 7, 1.35, false);
    addBidirectionalEdge(6, 7, 1.20, false);
    addBidirectionalEdge(7, 8, 1.25, false);
    addBidirectionalEdge(8, 9, 1.15, false);
    addBidirectionalEdge(5, 9, 1.20, false);
    addBidirectionalEdge(3, 10, 1.10, false);
    addBidirectionalEdge(4, 10, 1.20, false);
    addBidirectionalEdge(9, 10, 1.15, false);

    // Trans-Harbour & Vashi Bridges to Navi Mumbai
    addBidirectionalEdge(10, 11, 1.45, false);
    addBidirectionalEdge(9, 11, 1.35, false);
    addBidirectionalEdge(0, 11, 1.50, false); // Mumbai Trans Harbour Link

    // Dedicated Marine / Creek / River Flood Boat Channels
    addBidirectionalEdge(0, 2, 1.25, true);
    addBidirectionalEdge(2, 6, 1.25, true);
    addBidirectionalEdge(5, 9, 1.30, true);
    addBidirectionalEdge(8, 9, 1.20, true);
    addBidirectionalEdge(9, 11, 1.35, true);
    addBidirectionalEdge(0, 11, 1.40, true);
}

void CityGraph::addBidirectionalEdge(int a, int b, double speedFactor, bool isWater) {
    const double dist = districts_[a].center.distanceTo(districts_[b].center);
    adjacency_[a].push_back({b, dist, speedFactor, isWater, false});
    adjacency_[b].push_back({a, dist, speedFactor, isWater, false});
}

const DistrictNode* CityGraph::findDistrict(const std::string& id) const {
    for (const auto& d : districts_) {
        if (d.id == id) return &d;
    }
    return nullptr;
}

int CityGraph::findNearestDistrictIndex(const Vec2& pos) const {
    int bestIdx = 0;
    double bestDist = std::numeric_limits<double>::max();
    for (std::size_t i = 0; i < districts_.size(); ++i) {
        const double d = districts_[i].center.distanceTo(pos);
        if (d < bestDist) {
            bestDist = d;
            bestIdx = static_cast<int>(i);
        }
    }
    return bestIdx;
}

void CityGraph::setDistrictHazard(const std::string& districtId, bool active) {
    const DistrictNode* node = findDistrict(districtId);
    if (!node) return;
    const int idx = node->index;
    for (auto& list : adjacency_) {
        for (auto& edge : list) {
            if (edge.to == idx) edge.hazardAffected = active;
        }
    }
    for (auto& edge : adjacency_[idx]) {
        edge.hazardAffected = active;
    }
}

RouteResult CityGraph::computeOptimalRoute(
    const Vec2& start,
    const Vec2& goal,
    RouteMode mode) const {
    RouteResult res;
    const int src = findNearestDistrictIndex(start);
    const int dst = findNearestDistrictIndex(goal);

    const std::size_t n = districts_.size();
    std::vector<double> distCost(n, std::numeric_limits<double>::infinity());
    std::vector<double> distMeters(n, 0.0);
    std::vector<int> parent(n, -1);

    using QItem = std::pair<double, int>;
    std::priority_queue<QItem, std::vector<QItem>, std::greater<QItem>> pq;

    distCost[src] = 0.0;
    pq.push({0.0, src});

    const double baseSpeedMps = (mode == RouteMode::HEAVY_CLEARANCE) ? 20.0 : 28.0;

    while (!pq.empty()) {
        const auto [cost, u] = pq.top();
        pq.pop();

        if (cost > distCost[u]) continue;
        if (u == dst) break;

        for (const auto& edge : adjacency_[u]) {
            if (edge.isWaterChannel && mode != RouteMode::WATER_CAPABLE) {
                continue;
            }
            double penalty = 1.0;
            if (edge.hazardAffected) {
                if (mode == RouteMode::SAFEST) penalty = 2.8;
                else if (mode == RouteMode::FASTEST) penalty = 1.45;
                else penalty = 1.15;
            }
            const double segSeconds = (edge.distanceMeters / (baseSpeedMps * edge.speedFactor)) * penalty;
            const double nextCost = cost + segSeconds;
            if (nextCost < distCost[edge.to]) {
                distCost[edge.to] = nextCost;
                distMeters[edge.to] = distMeters[u] + edge.distanceMeters;
                parent[edge.to] = u;
                pq.push({nextCost, edge.to});
            }
        }
    }

    if (!std::isfinite(distCost[dst])) {
        return res;
    }

    res.reachable = true;
    const double firstLeg = start.distanceTo(districts_[src].center);
    const double lastLeg = districts_[dst].center.distanceTo(goal);
    res.totalDistanceMeters = firstLeg + distMeters[dst] + lastLeg;
    res.totalCostSeconds = distCost[dst] + (firstLeg + lastLeg) / baseSpeedMps;

    std::vector<int> chain;
    for (int cur = dst; cur != -1; cur = parent[cur]) {
        chain.push_back(cur);
    }
    std::reverse(chain.begin(), chain.end());

    res.waypoints.push_back(start);
    for (int idx : chain) {
        res.districtSequence.push_back(districts_[idx].id);
        res.waypoints.push_back(districts_[idx].center);
    }
    res.waypoints.push_back(goal);
    return res;
}

int CityGraph::chunkResidentialUnits(int cx, int cz) {
    // 50 x 50 chunks: cx, cz in [-25, 24]
    // Deterministic hash matching frontend CityGenerator
    const std::uint32_t ux = static_cast<std::uint32_t>(cx + 100);
    const std::uint32_t uz = static_cast<std::uint32_t>(cz + 100);
    std::uint32_t h = (ux * 73856093u) ^ (uz * 19349663u) ^ 0x9e3779b9u;
    h ^= (h >> 13);
    h *= 1274126177u;
    h ^= (h >> 16);

    // Arabian Sea western coastal water strip (cx < -18 and certain z) has bridges/promenades
    if (cx < -20 && (cz > -10 && cz < 18)) {
        return 0;
    }
    // Thane Creek water strip (cx between 11 and 13)
    if (cx == 12 && (cz > -6 && cz < 16)) {
        return 0;
    }
    // Powai Lake basin
    if (cx >= 5 && cx <= 8 && cz >= -16 && cz <= -13) {
        return 24;
    }

    // Residential towers, apartments, small houses & high-density chawls/slums:
    // 140 to 330 residential homes per populated 160m x 160m metropolitan block
    const int base = 155 + static_cast<int>(h % 175u);
    return base;
}

CitySummary CityGraph::computeCitySummary() const {
    CitySummary s;
    std::int64_t homes = 0;
    int commercial = 0;
    for (int cx = -25; cx < 25; ++cx) {
        for (int cz = -25; cz < 25; ++cz) {
            const int units = chunkResidentialUnits(cx, cz);
            homes += units;
            if (units > 0) {
                commercial += 6 + ((std::abs(cx * 7 + cz * 13)) % 9);
            }
        }
    }
    s.totalResidentialHomes = homes;
    s.totalCommercialProperties = commercial;
    s.totalEmergencyFacilities = static_cast<int>(districts_.size()) * 4; // Hospital, Fire, Police, Dispatch Sub-hub
    return s;
}

} // namespace drc
