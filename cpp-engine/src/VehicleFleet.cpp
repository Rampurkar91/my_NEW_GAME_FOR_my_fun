#include "../include/VehicleFleet.hpp"
#include <algorithm>

namespace drc {

double MedicalVehicle::evaluateSuitability(DisasterType disaster, int patientCount, bool flooded) const {
    if (flooded && !spec_.waterCapable) {
        return 62.0 + spec_.patientCapacity * 2.5;
    }
    double score = 68.0 + spec_.patientCapacity * 2.5;
    if (patientCount >= 4 && spec_.id == "mobile_medical_unit") score += 12.0;
    if (patientCount >= 3 && spec_.id == "patient_transport") score += 10.0;
    if (spec_.id == "ambulance_als" &&
        (disaster == DisasterType::CHEMICAL_EMERGENCY ||
         disaster == DisasterType::GAS_LEAKAGE ||
         disaster == DisasterType::BUILDING_FIRE ||
         disaster == DisasterType::INDUSTRIAL_ACCIDENT)) {
        score += 14.0;
    }
    if (spec_.id == "ambulance_basic" && disaster == DisasterType::ROAD_ACCIDENT) {
        score += 12.0;
    }
    return score;
}

std::string MedicalVehicle::roleDescription(DisasterType) const {
    if (spec_.id == "mobile_medical_unit") return "Deploy mobile field triage clinic & mass-casualty stabilization";
    if (spec_.id == "ambulance_als") return "Critical-care ICU transport & rapid trauma life-support";
    if (spec_.id == "patient_transport") return "Multi-patient hospital evacuation shuttle";
    return "Primary emergency paramedic pickup & ER transport";
}

double FireVehicle::evaluateSuitability(DisasterType disaster, int, bool) const {
    switch (disaster) {
        case DisasterType::BUILDING_FIRE:
            if (spec_.id == "ladder_fire_truck") return 99.0;
            if (spec_.id == "fire_engine") return 96.0;
            if (spec_.id == "water_tanker") return 90.0;
            return 88.0;
        case DisasterType::INDUSTRIAL_ACCIDENT:
        case DisasterType::GAS_LEAKAGE:
        case DisasterType::CHEMICAL_EMERGENCY:
            if (spec_.id == "water_tanker") return 95.0;
            if (spec_.id == "rescue_fire_truck") return 93.0;
            return 89.0;
        case DisasterType::ROAD_ACCIDENT:
        case DisasterType::MULTI_VEHICLE_PILEUP:
        case DisasterType::TRAIN_ACCIDENT:
            if (spec_.id == "rescue_fire_truck") return 91.0;
            return 68.0;
        case DisasterType::MEGA_CITY_EMERGENCY:
            return 94.0;
        default:
            return 45.0;
    }
}

std::string FireVehicle::roleDescription(DisasterType) const {
    if (spec_.id == "ladder_fire_truck") return "Aerial turntable ladder upper-floor extraction & elevated water monitor";
    if (spec_.id == "water_tanker") return "8,000L bulk water supply & wide-area chemical/fire suppression";
    if (spec_.id == "rescue_fire_truck") return "Hydraulic jaws-of-life extrication & fire suppression";
    return "High-pressure fire hose suppression & indoor entry support";
}

double PoliceVehicle::evaluateSuitability(DisasterType disaster, int, bool) const {
    switch (disaster) {
        case DisasterType::ROAD_ACCIDENT:
        case DisasterType::MULTI_VEHICLE_PILEUP:
            if (spec_.id == "traffic_control") return 95.0;
            if (spec_.id == "police_car") return 90.0;
            return 84.0;
        case DisasterType::CHEMICAL_EMERGENCY:
        case DisasterType::GAS_LEAKAGE:
        case DisasterType::INDUSTRIAL_ACCIDENT:
            if (spec_.id == "police_erv") return 92.0;
            if (spec_.id == "police_van") return 88.0;
            return 80.0;
        case DisasterType::MEGA_CITY_EMERGENCY:
        case DisasterType::TRAIN_ACCIDENT:
            return 86.0;
        default:
            return 60.0;
    }
}

std::string PoliceVehicle::roleDescription(DisasterType) const {
    if (spec_.id == "traffic_control") return "Highway corridor diversion & emergency lane clearance";
    if (spec_.id == "police_van") return "Civilian crowd evacuation & hazard perimeter cordon";
    if (spec_.id == "police_erv") return "Armored rapid hazard perimeter & tactical breach support";
    return "High-speed traffic escort & intersection siren clearance";
}

double DisasterResponseVehicle::evaluateSuitability(DisasterType disaster, int, bool flooded) const {
    if (spec_.id == "flood_rescue_boat") {
        if (flooded || disaster == DisasterType::FLOOD || disaster == DisasterType::STORM_WEATHER) {
            return 100.0;
        }
        return 20.0;
    }
    switch (disaster) {
        case DisasterType::EARTHQUAKE:
        case DisasterType::BUILDING_COLLAPSE:
            if (spec_.id == "heavy_rescue") return 99.0;
            if (spec_.id == "crane_recovery") return 96.0;
            if (spec_.id == "search_rescue_suv") return 94.0;
            return 88.0;
        case DisasterType::TRAIN_ACCIDENT:
        case DisasterType::MULTI_VEHICLE_PILEUP:
            if (spec_.id == "crane_recovery") return 98.0;
            if (spec_.id == "heavy_rescue") return 90.0;
            return 80.0;
        case DisasterType::STORM_WEATHER:
            if (spec_.id == "rescue_truck") return 91.0;
            if (spec_.id == "crane_recovery") return 89.0;
            return 82.0;
        case DisasterType::MEGA_CITY_EMERGENCY:
            if (spec_.id == "disaster_command") return 97.0;
            return 92.0;
        default:
            if (spec_.id == "disaster_command") return 78.0;
            return 65.0;
    }
}

std::string DisasterResponseVehicle::roleDescription(DisasterType) const {
    if (spec_.id == "flood_rescue_boat") return "Amphibious water navigation & stranded civilian flood extraction";
    if (spec_.id == "crane_recovery") return "Heavy hydraulic boom crane lifts train carriages, slabs & pileups";
    if (spec_.id == "heavy_rescue") return "Reinforced earthquake rubble clearance & structural shoring";
    if (spec_.id == "search_rescue_suv") return "Acoustic life-detector radar scan for trapped indoor/buried victims";
    if (spec_.id == "disaster_command") return "Mobile sector command radar & fleet coordination boost";
    return "All-terrain utility debris clearing & emergency extraction";
}

VehicleFleetCatalog::VehicleFleetCatalog() {
    // 1. Medical Emergency Vehicles (4)
    fleet_.push_back(std::make_unique<MedicalVehicle>(VehicleSpec{
        "ambulance_basic", "Standard Ambulance", VehicleCategory::MEDICAL,
        125.0, 100.0, 100.0, 2, 0, 1, 0, false, "Onboard Oxygen & Stretcher Bay"}));
    fleet_.push_back(std::make_unique<MedicalVehicle>(VehicleSpec{
        "ambulance_als", "ALS Critical Care Ambulance", VehicleCategory::MEDICAL,
        132.0, 110.0, 110.0, 2, 0, 12, 1500, false, "ICU Life Support (Halts Onboard Decay +40% Triage Speed)"}));
    fleet_.push_back(std::make_unique<MedicalVehicle>(VehicleSpec{
        "patient_transport", "Patient Transport Van", VehicleCategory::MEDICAL,
        112.0, 120.0, 115.0, 4, 0, 25, 2200, false, "4-Berth Mass-Casualty Evacuation Cabin"}));
    fleet_.push_back(std::make_unique<MedicalVehicle>(VehicleSpec{
        "mobile_medical_unit", "Mobile Medical Hospital Unit", VehicleCategory::MEDICAL,
        96.0, 150.0, 140.0, 6, 0, 60, 4500, false, "Deployable Field Triage Aura (Stabilizes Nearby Patients)"}));

    // 2. Fire Emergency Vehicles (4)
    fleet_.push_back(std::make_unique<FireVehicle>(VehicleSpec{
        "fire_engine", "Mumbai Fire Engine", VehicleCategory::FIRE,
        108.0, 130.0, 135.0, 0, 2500, 1, 0, false, "High-Pressure Water Cannon (2,500L)"}));
    fleet_.push_back(std::make_unique<FireVehicle>(VehicleSpec{
        "water_tanker", "Heavy Water Tanker", VehicleCategory::FIRE,
        92.0, 150.0, 150.0, 0, 8000, 35, 2800, false, "8,000L Deluge Monitor & Fleet Water Resupply"}));
    fleet_.push_back(std::make_unique<FireVehicle>(VehicleSpec{
        "rescue_fire_truck", "Rescue Fire Tender", VehicleCategory::FIRE,
        110.0, 135.0, 140.0, 1, 1800, 50, 3400, false, "Hydraulic Jaws-of-Life + Suppression Foam"}));
    fleet_.push_back(std::make_unique<FireVehicle>(VehicleSpec{
        "ladder_fire_truck", "Aerial Ladder Fire Truck", VehicleCategory::FIRE,
        98.0, 145.0, 145.0, 2, 2000, 75, 4800, false, "30m Turntable Aerial Ladder & High-Rise Rescue"}));

    // 3. Police & Security Vehicles (4)
    fleet_.push_back(std::make_unique<PoliceVehicle>(VehicleSpec{
        "police_car", "Mumbai Police Interceptor", VehicleCategory::POLICE,
        152.0, 100.0, 105.0, 1, 0, 1, 0, false, "High-Speed Corridor Siren & Crowd Megaphone"}));
    fleet_.push_back(std::make_unique<PoliceVehicle>(VehicleSpec{
        "police_van", "Police Tactical Evacuation Van", VehicleCategory::POLICE,
        116.0, 125.0, 130.0, 4, 0, 20, 1800, false, "Evacuate Civilians & Deploy Hazard Barricades"}));
    fleet_.push_back(std::make_unique<PoliceVehicle>(VehicleSpec{
        "police_erv", "Armored Emergency Response Vehicle", VehicleCategory::POLICE,
        124.0, 140.0, 175.0, 2, 0, 90, 5200, false, "Blast/Chemical Shielded Breach & Perimeter Seal"}));
    fleet_.push_back(std::make_unique<PoliceVehicle>(VehicleSpec{
        "traffic_control", "Highway Traffic Control Unit", VehicleCategory::POLICE,
        118.0, 120.0, 120.0, 0, 0, 40, 2400, false, "Digital Diversion Matrix (Clears Gridlock Instantly)"}));

    // 4. Disaster Response Vehicles (6)
    fleet_.push_back(std::make_unique<DisasterResponseVehicle>(VehicleSpec{
        "rescue_truck", "All-Terrain Utility Rescue Truck", VehicleCategory::DISASTER,
        114.0, 130.0, 135.0, 2, 0, 5, 800, false, "Winch & Chainsaw Storm Debris Clearance"}));
    fleet_.push_back(std::make_unique<DisasterResponseVehicle>(VehicleSpec{
        "heavy_rescue", "Heavy-Duty USAR Rescue Rig", VehicleCategory::DISASTER,
        96.0, 160.0, 180.0, 2, 0, 110, 6000, false, "Seismic Concrete Breaker & Collapse Extraction"}));
    fleet_.push_back(std::make_unique<DisasterResponseVehicle>(VehicleSpec{
        "disaster_command", "Mobile Disaster Command HQ", VehicleCategory::DISASTER,
        102.0, 160.0, 160.0, 2, 0, 150, 7500, false, "Wide-Area Thermal Victim Radar & AI Dispatch Boost"}));
    fleet_.push_back(std::make_unique<DisasterResponseVehicle>(VehicleSpec{
        "search_rescue_suv", "K9 & Acoustic Search 4x4", VehicleCategory::DISASTER,
        136.0, 115.0, 120.0, 2, 0, 30, 2600, false, "Life-Detector Sonar (Reveals Indoor/Buried Patients)"}));
    fleet_.push_back(std::make_unique<DisasterResponseVehicle>(VehicleSpec{
        "crane_recovery", "Heavy Hydraulic Crane & Recovery", VehicleCategory::DISASTER,
        88.0, 170.0, 190.0, 0, 0, 130, 6800, false, "40-Ton Hydraulic Crane (Lifts Trains, Pileups & Slabs)"}));
    fleet_.push_back(std::make_unique<DisasterResponseVehicle>(VehicleSpec{
        "flood_rescue_boat", "Amphibious Flood Rescue Boat", VehicleCategory::DISASTER,
        104.0, 130.0, 130.0, 6, 0, 15, 1600, true, "Full Water & Flooded-Street Navigation (6 Evacuees)"}));
}

const EmergencyVehicle* VehicleFleetCatalog::findById(const std::string& id) const {
    for (const auto& v : fleet_) {
        if (v->spec().id == id) return v.get();
    }
    return nullptr;
}

std::vector<DispatchRecommendation> VehicleFleetCatalog::recommendSquad(
    DisasterType disaster,
    int patientCount,
    bool flooded) const {
    std::vector<DispatchRecommendation> scored;
    scored.reserve(fleet_.size());

    for (const auto& v : fleet_) {
        const double s = v->evaluateSuitability(disaster, patientCount, flooded);
        scored.push_back({
            v->spec().id,
            v->spec().name,
            v->roleDescription(disaster),
            0,
            s
        });
    }

    std::sort(scored.begin(), scored.end(), [](const auto& a, const auto& b) {
        return a.suitabilityScore > b.suitabilityScore;
    });

    // Ensure at least one medical unit is in top 4 recommendations
    bool hasMedicalInTop4 = false;
    for (std::size_t i = 0; i < std::min<std::size_t>(4, scored.size()); ++i) {
        const auto* veh = findById(scored[i].vehicleId);
        if (veh && veh->spec().category == VehicleCategory::MEDICAL) {
            hasMedicalInTop4 = true;
            break;
        }
    }
    if (!hasMedicalInTop4 && scored.size() >= 4) {
        for (std::size_t i = 4; i < scored.size(); ++i) {
            const auto* veh = findById(scored[i].vehicleId);
            if (veh && veh->spec().category == VehicleCategory::MEDICAL) {
                std::swap(scored[3], scored[i]);
                break;
            }
        }
    }

    std::vector<DispatchRecommendation> top;
    const std::size_t count = std::min<std::size_t>(4, scored.size());
    for (std::size_t i = 0; i < count; ++i) {
        scored[i].priorityRank = static_cast<int>(i + 1);
        top.push_back(scored[i]);
    }
    return top;
}

} // namespace drc
