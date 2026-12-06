export type DisasterTypeId =
  | 'building_fire'
  | 'road_accident'
  | 'train_accident'
  | 'flood'
  | 'earthquake'
  | 'building_collapse'
  | 'industrial_accident'
  | 'gas_leakage'
  | 'chemical_emergency'
  | 'multi_vehicle_pileup'
  | 'storm_weather'
  | 'mega_city_emergency';

export interface DisasterScenarioMeta {
  id: DisasterTypeId;
  name: string;
  shortLabel: string;
  badgeColor: string;
  alertMessage: string;
  mechanicsSummary: string;
  effectiveVehicleCategories: Array<'medical' | 'fire' | 'police' | 'disaster'>;
  recommendedVehicles: string[];
  spreadsOverTime: boolean;
  causesFlooding: boolean;
}

export const DISASTER_SCENARIOS: DisasterScenarioMeta[] = [
  {
    id: 'building_fire',
    name: 'Building Fire',
    shortLabel: 'FIRE',
    badgeColor: '#ef4444',
    alertMessage: 'Structural blaze reported with civilians trapped inside apartments & shops!',
    mechanicsSummary: 'Flames intensify & spread if unchecked. Suppress with Fire Engine / Ladder / Tanker, enter building & evacuate patients.',
    effectiveVehicleCategories: ['fire', 'medical'],
    recommendedVehicles: ['ladder_fire_truck', 'fire_engine', 'ambulance_als'],
    spreadsOverTime: true,
    causesFlooding: false,
  },
  {
    id: 'road_accident',
    name: 'Road Accident',
    shortLabel: 'CRASH',
    badgeColor: '#f59e0b',
    alertMessage: 'High-speed vehicle collision blocking arterial roadway; injured commuters on scene.',
    mechanicsSummary: 'Clear wreckage with Police / Rescue Fire Jaws-of-Life, stabilize trauma patients & transport to ER.',
    effectiveVehicleCategories: ['police', 'medical', 'fire'],
    recommendedVehicles: ['police_car', 'rescue_fire_truck', 'ambulance_basic'],
    spreadsOverTime: false,
    causesFlooding: false,
  },
  {
    id: 'train_accident',
    name: 'Suburban Train Accident',
    shortLabel: 'RAIL CRASH',
    badgeColor: '#dc2626',
    alertMessage: 'Suburban commuter carriage derailment near rail corridor! Mass-casualty response!',
    mechanicsSummary: 'Lift derailed coach wreckage with Crane & Recovery, deploy Mobile Medical / Ambulances for passengers.',
    effectiveVehicleCategories: ['disaster', 'medical', 'fire'],
    recommendedVehicles: ['crane_recovery', 'rescue_fire_truck', 'mobile_medical_unit'],
    spreadsOverTime: false,
    causesFlooding: false,
  },
  {
    id: 'flood',
    name: 'Monsoon Urban Flood',
    shortLabel: 'FLOOD',
    badgeColor: '#0ea5e9',
    alertMessage: 'Flash floodwaters submerging low-lying streets! Vehicles stranded & families trapped!',
    mechanicsSummary: 'Deploy Amphibious Flood Rescue Boat across submerged streets, rescue stranded civilians & ferry to dry hospital.',
    effectiveVehicleCategories: ['disaster', 'medical'],
    recommendedVehicles: ['flood_rescue_boat', 'rescue_truck', 'patient_transport'],
    spreadsOverTime: true,
    causesFlooding: true,
  },
  {
    id: 'earthquake',
    name: 'Seismic Earthquake',
    shortLabel: 'QUAKE',
    badgeColor: '#a855f7',
    alertMessage: 'Tremors & aftershocks across district! Cracked roadways, falling masonry & multiple casualties!',
    mechanicsSummary: 'Periodic aftershocks shake sector; clear seismic debris with Heavy Rescue & extract critical trauma patients.',
    effectiveVehicleCategories: ['disaster', 'medical', 'police'],
    recommendedVehicles: ['heavy_rescue', 'search_rescue_suv', 'ambulance_als'],
    spreadsOverTime: false,
    causesFlooding: false,
  },
  {
    id: 'building_collapse',
    name: 'Building Structural Collapse',
    shortLabel: 'COLLAPSE',
    badgeColor: '#d97706',
    alertMessage: 'Multi-storey structure collapsed into rubble! Survivors detected beneath concrete!',
    mechanicsSummary: 'Scan with Search & Rescue Sonar, break slabs with Heavy Rescue / Crane, then stabilize & transport victims.',
    effectiveVehicleCategories: ['disaster', 'medical'],
    recommendedVehicles: ['heavy_rescue', 'crane_recovery', 'search_rescue_suv', 'ambulance_als'],
    spreadsOverTime: false,
    causesFlooding: false,
  },
  {
    id: 'industrial_accident',
    name: 'Industrial Factory Blast',
    shortLabel: 'FACTORY',
    badgeColor: '#f97316',
    alertMessage: 'Explosion & chemical fire at industrial plant! Workers trapped inside!',
    mechanicsSummary: 'Douse industrial blaze with Water Tanker / Fire Engine, shut indoor valves & rush burn patients to hospital.',
    effectiveVehicleCategories: ['fire', 'medical', 'police'],
    recommendedVehicles: ['water_tanker', 'fire_engine', 'ambulance_als'],
    spreadsOverTime: true,
    causesFlooding: false,
  },
  {
    id: 'gas_leakage',
    name: 'Pressurized Gas Leakage',
    shortLabel: 'GAS LEAK',
    badgeColor: '#eab308',
    alertMessage: 'High-pressure pipeline gas leak expanding across block — extreme ignition risk!',
    mechanicsSummary: 'Seal gas valves indoors or deploy Police ERV / Water Tanker mist curtain before vapor cloud ignites.',
    effectiveVehicleCategories: ['fire', 'police', 'medical'],
    recommendedVehicles: ['police_erv', 'water_tanker', 'ambulance_als'],
    spreadsOverTime: true,
    causesFlooding: false,
  },
  {
    id: 'chemical_emergency',
    name: 'Hazardous Chemical Spill',
    shortLabel: 'HAZMAT',
    badgeColor: '#84cc16',
    alertMessage: 'Toxic chemical tanker spill releasing corrosive fumes across district!',
    mechanicsSummary: 'Wash down toxic zone with Deluge Water Tanker / Hazmat ERV, cordon area & treat exposed civilians.',
    effectiveVehicleCategories: ['fire', 'police', 'medical'],
    recommendedVehicles: ['water_tanker', 'police_erv', 'mobile_medical_unit'],
    spreadsOverTime: true,
    causesFlooding: false,
  },
  {
    id: 'multi_vehicle_pileup',
    name: 'Major Multi-Vehicle Pileup',
    shortLabel: 'PILEUP',
    badgeColor: '#fb7185',
    alertMessage: '6-vehicle highway pileup with secondary car fires & severe traffic gridlock!',
    mechanicsSummary: 'Deploy Traffic Control + Crane Recovery + Rescue Fire Tender to clear highway & extract motorists.',
    effectiveVehicleCategories: ['police', 'disaster', 'fire', 'medical'],
    recommendedVehicles: ['traffic_control', 'crane_recovery', 'rescue_fire_truck', 'patient_transport'],
    spreadsOverTime: false,
    causesFlooding: false,
  },
  {
    id: 'storm_weather',
    name: 'Cyclonic Monsoon Storm',
    shortLabel: 'CYCLONE',
    badgeColor: '#38bdf8',
    alertMessage: 'Severe cyclone gusts uprooting trees, flooding underpasses & injuring pedestrians!',
    mechanicsSummary: 'Reduced road grip; clear fallen trees with Utility Rescue Truck & rescue stranded citizens.',
    effectiveVehicleCategories: ['disaster', 'medical', 'police'],
    recommendedVehicles: ['rescue_truck', 'flood_rescue_boat', 'ambulance_basic'],
    spreadsOverTime: false,
    causesFlooding: true,
  },
  {
    id: 'mega_city_emergency',
    name: 'Mega City Cascading Emergency',
    shortLabel: 'OMEGA ALERT',
    badgeColor: '#e11d48',
    alertMessage: 'CITY-WIDE CODE OMEGA: Simultaneous fires, collapses, hazmat & mass casualties!',
    mechanicsSummary: 'Coordinate full multi-agency fleet from Control Room + direct field rescues against the clock!',
    effectiveVehicleCategories: ['disaster', 'fire', 'medical', 'police'],
    recommendedVehicles: ['disaster_command', 'ladder_fire_truck', 'heavy_rescue', 'mobile_medical_unit'],
    spreadsOverTime: true,
    causesFlooding: false,
  },
];

export function getDisasterMeta(id: string): DisasterScenarioMeta {
  return DISASTER_SCENARIOS.find((d) => d.id === id) ?? DISASTER_SCENARIOS[0];
}
