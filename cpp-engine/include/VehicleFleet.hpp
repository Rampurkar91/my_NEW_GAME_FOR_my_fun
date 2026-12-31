#pragma once

#include "Types.hpp"
#include <memory>
#include <string>
#include <vector>

namespace drc {

struct VehicleSpec {
    std::string id;
    std::string name;
    VehicleCategory category;
    double topSpeedKmh{110.0};
    double fuelCapacity{100.0};
    double maxHealth{100.0};
    int patientCapacity{0};
    int waterCapacityLiters{0};
    int unlockLevel{1};
    int priceCoins{0};
    bool waterCapable{false};
    std::string specialAbility;
};

struct DispatchRecommendation {
    std::string vehicleId;
    std::string vehicleName;
    std::string roleReason;
    int priorityRank{1};
    double suitabilityScore{0.0};
};

class EmergencyVehicle {
public:
    explicit EmergencyVehicle(VehicleSpec spec) : spec_(std::move(spec)) {}
    virtual ~EmergencyVehicle() = default;

    const VehicleSpec& spec() const { return spec_; }
    virtual double evaluateSuitability(DisasterType disaster, int patientCount, bool flooded) const = 0;
    virtual std::string roleDescription(DisasterType disaster) const = 0;

protected:
    VehicleSpec spec_;
};

class MedicalVehicle final : public EmergencyVehicle {
public:
    using EmergencyVehicle::EmergencyVehicle;
    double evaluateSuitability(DisasterType disaster, int patientCount, bool flooded) const override;
    std::string roleDescription(DisasterType disaster) const override;
};

class FireVehicle final : public EmergencyVehicle {
public:
    using EmergencyVehicle::EmergencyVehicle;
    double evaluateSuitability(DisasterType disaster, int patientCount, bool flooded) const override;
    std::string roleDescription(DisasterType disaster) const override;
};

class PoliceVehicle final : public EmergencyVehicle {
public:
    using EmergencyVehicle::EmergencyVehicle;
    double evaluateSuitability(DisasterType disaster, int patientCount, bool flooded) const override;
    std::string roleDescription(DisasterType disaster) const override;
};

class DisasterResponseVehicle final : public EmergencyVehicle {
public:
    using EmergencyVehicle::EmergencyVehicle;
    double evaluateSuitability(DisasterType disaster, int patientCount, bool flooded) const override;
    std::string roleDescription(DisasterType disaster) const override;
};

class VehicleFleetCatalog {
public:
    VehicleFleetCatalog();

    const std::vector<std::unique_ptr<EmergencyVehicle>>& vehicles() const { return fleet_; }
    const EmergencyVehicle* findById(const std::string& id) const;

    std::vector<DispatchRecommendation> recommendSquad(
        DisasterType disaster,
        int patientCount,
        bool flooded) const;

private:
    std::vector<std::unique_ptr<EmergencyVehicle>> fleet_;
};

} // namespace drc
