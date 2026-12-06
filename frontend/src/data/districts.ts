export interface MumbaiDistrict {
  id: string;
  name: string;
  shortName: string;
  zoneType:
    | 'commercial_highrise'
    | 'coastal_residential'
    | 'bridge_towers'
    | 'high_density_slum'
    | 'rail_market_hub'
    | 'business_hq'
    | 'coastal_malls'
    | 'airport_highway'
    | 'lake_university'
    | 'river_floodplain'
    | 'industrial_factories'
    | 'planned_township';
  description: string;
  landmark: string;
  accentColor: string;
  center: { x: number; z: number };
  hospital: { name: string; x: number; z: number };
  fireStation: { name: string; x: number; z: number };
  policeStation: { name: string; x: number; z: number };
  estimatedHomes: number;
  hasWaterBody: boolean;
  hasRailStation: boolean;
}

export const MUMBAI_DISTRICTS: MumbaiDistrict[] = [
  {
    id: 'colaba',
    name: 'Colaba & Nariman Point',
    shortName: 'Colaba',
    zoneType: 'commercial_highrise',
    description: 'Southern financial skyline, heritage hotels, coastal promenade & high-rise towers.',
    landmark: 'Nariman Financial Towers & Harbour Pier',
    accentColor: '#38bdf8',
    center: { x: -2400, z: 2800 },
    hospital: { name: 'St. George Harbour Hospital', x: -2304, z: 2736 },
    fireStation: { name: 'Colaba Regional Fire HQ', x: -2464, z: 2864 },
    policeStation: { name: 'Colaba South Precinct', x: -2336, z: 2864 },
    estimatedHomes: 48200,
    hasWaterBody: true,
    hasRailStation: true,
  },
  {
    id: 'marine_drive',
    name: 'Marine Drive & Girgaon',
    shortName: 'Marine Drive',
    zoneType: 'coastal_residential',
    description: 'Iconic curved coastal boulevard, art-deco apartments, parks, beaches & markets.',
    landmark: 'Marine Promenade & Chowpatty Park',
    accentColor: '#06b6d4',
    center: { x: -2200, z: 1400 },
    hospital: { name: 'Bombay Marine Medical Centre', x: -2112, z: 1344 },
    fireStation: { name: 'Girgaon Coastal Fire Station', x: -2272, z: 1472 },
    policeStation: { name: 'Marine Drive Traffic HQ', x: -2144, z: 1488 },
    estimatedHomes: 44600,
    hasWaterBody: true,
    hasRailStation: true,
  },
  {
    id: 'worli_sealink',
    name: 'Bandra-Worli Sea Link & Worli',
    shortName: 'Worli Sea Link',
    zoneType: 'bridge_towers',
    description: 'Cable-stayed sea bridge corridor, luxury residential skyscrapers & shopping atriums.',
    landmark: 'Sea Link Cable Bridge & Sky Towers',
    accentColor: '#818cf8',
    center: { x: -2400, z: 0 },
    hospital: { name: 'Worli Seaface Trauma Hospital', x: -2304, z: -64 },
    fireStation: { name: 'Worli High-Rise Fire Tender Bay', x: -2464, z: 80 },
    policeStation: { name: 'Sea Link Coastal Security', x: -2320, z: 96 },
    estimatedHomes: 49800,
    hasWaterBody: true,
    hasRailStation: false,
  },
  {
    id: 'dharavi',
    name: 'Dharavi High-Density Zone',
    shortName: 'Dharavi',
    zoneType: 'high_density_slum',
    description: 'Ultra-dense residential lanes, small houses, workshops, clinics & bustling markets.',
    landmark: 'Central Junction & Community Markets',
    accentColor: '#f59e0b',
    center: { x: -600, z: 300 },
    hospital: { name: 'Sion General Emergency Hospital', x: -512, z: 240 },
    fireStation: { name: 'Dharavi Rapid Mini-Tender Station', x: -672, z: 368 },
    policeStation: { name: 'Dharavi Central Chowki', x: -528, z: 384 },
    estimatedHomes: 68500,
    hasWaterBody: false,
    hasRailStation: true,
  },
  {
    id: 'dadar',
    name: 'Dadar Central Rail Hub',
    shortName: 'Dadar Hub',
    zoneType: 'rail_market_hub',
    description: 'Major suburban railway junction, multi-track train lines, flower/retail markets & bus depot.',
    landmark: 'Dadar Terminus & Plaza Overpass',
    accentColor: '#ef4444',
    center: { x: -700, z: 1300 },
    hospital: { name: 'KEM Metro Trauma Centre', x: -608, z: 1232 },
    fireStation: { name: 'Dadar Brigade Headquarters', x: -768, z: 1376 },
    policeStation: { name: 'Dadar Railway & City Police', x: -640, z: 1392 },
    estimatedHomes: 53400,
    hasWaterBody: false,
    hasRailStation: true,
  },
  {
    id: 'bkc',
    name: 'Bandra Kurla Complex (BKC)',
    shortName: 'BKC',
    zoneType: 'business_hq',
    description: 'Modern corporate glass district, Disaster Control Headquarters, malls & wide boulevards.',
    landmark: 'Mumbai Emergency Command Centre & Diamond Bourse',
    accentColor: '#10b981',
    center: { x: -400, z: -800 },
    hospital: { name: 'Asian Heart & Trauma Institute', x: -304, z: -864 },
    fireStation: { name: 'BKC Hazmat & Aerial Station', x: -480, z: -736 },
    policeStation: { name: 'BKC Cyber & Tactical Precinct', x: -336, z: -720 },
    estimatedHomes: 36200,
    hasWaterBody: true,
    hasRailStation: false,
  },
  {
    id: 'juhu',
    name: 'Juhu & Versova Coastal',
    shortName: 'Juhu',
    zoneType: 'coastal_malls',
    description: 'Residential bungalows, apartment complexes, mega shopping malls, hotels & beachfront.',
    landmark: 'Grand Westside Mall & Juhu Promenade',
    accentColor: '#ec4899',
    center: { x: -2200, z: -1600 },
    hospital: { name: 'Cooper Coastal Hospital', x: -2112, z: -1664 },
    fireStation: { name: 'Juhu Rescue & Surf Station', x: -2272, z: -1536 },
    policeStation: { name: 'Versova West Police Station', x: -2144, z: -1504 },
    estimatedHomes: 45900,
    hasWaterBody: true,
    hasRailStation: false,
  },
  {
    id: 'andheri_air',
    name: 'Andheri & International Airport',
    shortName: 'Airport Zone',
    zoneType: 'airport_highway',
    description: 'International Airport Terminal, runway tarmac, expressway flyovers, hotels & bus hub.',
    landmark: 'T2 International Airport & Western Express Flyover',
    accentColor: '#a855f7',
    center: { x: -500, z: -2100 },
    hospital: { name: 'SevenHills Aero Medical Centre', x: -400, z: -2176 },
    fireStation: { name: 'Airport Crash & Rescue Fire Base', x: -576, z: -2032 },
    policeStation: { name: 'Airport Highway Patrol HQ', x: -432, z: -2000 },
    estimatedHomes: 41800,
    hasWaterBody: false,
    hasRailStation: true,
  },
  {
    id: 'powai',
    name: 'Powai Lake & University Campus',
    shortName: 'Powai Lake',
    zoneType: 'lake_university',
    description: 'Freshwater lake, scenic bridges, engineering university, schools, colleges & hillside towers.',
    landmark: 'Powai Lake Bridge & National Tech University',
    accentColor: '#22c55e',
    center: { x: 1100, z: -2200 },
    hospital: { name: 'Hiranandani Lakeside Hospital', x: 1184, z: -2272 },
    fireStation: { name: 'Powai Lake Boat & Fire Rescue', x: 1024, z: -2128 },
    policeStation: { name: 'Powai Campus Precinct', x: 1152, z: -2112 },
    estimatedHomes: 39400,
    hasWaterBody: true,
    hasRailStation: false,
  },
  {
    id: 'mithi_river',
    name: 'Mithi River & Thane Floodplain',
    shortName: 'Mithi River',
    zoneType: 'river_floodplain',
    description: 'River channel, multi-span road bridges, flood-sensitive neighborhoods & boat launch ramps.',
    landmark: 'Mithi Floodgate Bridge & Rescue Boat Dock',
    accentColor: '#0ea5e9',
    center: { x: 1100, z: -500 },
    hospital: { name: 'Rajawadi Flood Relief Hospital', x: 1184, z: -576 },
    fireStation: { name: 'Kurla Flood & Swiftwater Station', x: 1024, z: -432 },
    policeStation: { name: 'Eastern Riverfront Police', x: 1152, z: -400 },
    estimatedHomes: 43200,
    hasWaterBody: true,
    hasRailStation: true,
  },
  {
    id: 'chembur_ind',
    name: 'Chembur & Kurla Industrial Belt',
    shortName: 'Industrial Belt',
    zoneType: 'industrial_factories',
    description: 'Refineries, chemical plants, pressurized gas spheres, factories, warehouses & worker housing.',
    landmark: 'Trombay Petrochemical Complex & Logistics Yard',
    accentColor: '#f97316',
    center: { x: 1200, z: 1100 },
    hospital: { name: 'BARC Burn & Chemical Trauma Hospital', x: 1296, z: 1024 },
    fireStation: { name: 'Chembur Industrial Hazmat Fire HQ', x: 1120, z: 1168 },
    policeStation: { name: 'Industrial Security Command', x: 1264, z: 1184 },
    estimatedHomes: 33416,
    hasWaterBody: false,
    hasRailStation: true,
  },
  {
    id: 'navi_mumbai',
    name: 'Navi Mumbai Mega Township',
    shortName: 'Navi Mumbai',
    zoneType: 'planned_township',
    description: 'Planned wide avenues, high-capacity residential towers, malls, universities & trans-harbour link.',
    landmark: 'Vashi Creek Bridge & Palm Beach Towers',
    accentColor: '#14b8a6',
    center: { x: 2600, z: 400 },
    hospital: { name: 'Apollo Mega Super-Specialty Hospital', x: 2688, z: 320 },
    fireStation: { name: 'Navi Mumbai Central Disaster Depot', x: 2528, z: 464 },
    policeStation: { name: 'Navi Mumbai Commissionerate', x: 2656, z: 496 },
    estimatedHomes: 56000,
    hasWaterBody: true,
    hasRailStation: true,
  },
];

export interface WaterZoneRect {
  id: string;
  name: string;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  bridgeZIntervals?: Array<[number, number]>;
  bridgeXIntervals?: Array<[number, number]>;
}

// Deterministic major water bodies with drivable bridge spans
export const WATER_ZONES: WaterZoneRect[] = [
  {
    id: 'arabian_bay',
    name: 'Arabian Sea & Worli Bay',
    minX: -4000,
    maxX: -2620,
    minZ: -4000,
    maxZ: 4000,
    // Bandra-Worli Sea Link coastal viaduct corridor
    bridgeZIntervals: [[-90, 90]],
  },
  {
    id: 'powai_lake',
    name: 'Powai Freshwater Lake',
    minX: 780,
    maxX: 1020,
    minZ: -2520,
    maxZ: -2060,
    bridgeZIntervals: [[-2260, -2220]],
  },
  {
    id: 'mithi_channel',
    name: 'Mithi River & Thane Creek',
    minX: 1860,
    maxX: 2040,
    minZ: -1400,
    maxZ: 2400,
    // Vashi & Creek highway bridges every 640m
    bridgeZIntervals: [
      [-660, -610],
      [-20, 30],
      [380, 430],
      [1080, 1130],
    ],
  },
];

export function findDistrictById(id: string): MumbaiDistrict {
  return MUMBAI_DISTRICTS.find((d) => d.id === id) ?? MUMBAI_DISTRICTS[4]; // default Dadar
}

export function findNearestDistrict(x: number, z: number): MumbaiDistrict {
  let best = MUMBAI_DISTRICTS[0];
  let bestDist = Infinity;
  for (const d of MUMBAI_DISTRICTS) {
    const dist = Math.hypot(d.center.x - x, d.center.z - z);
    if (dist < bestDist) {
      bestDist = dist;
      best = d;
    }
  }
  return best;
}

export function isPointInNaturalWater(x: number, z: number): { inWater: boolean; onBridge: boolean; name?: string } {
  for (const wz of WATER_ZONES) {
    if (x >= wz.minX && x <= wz.maxX && z >= wz.minZ && z <= wz.maxZ) {
      if (wz.bridgeZIntervals) {
        for (const [b0, b1] of wz.bridgeZIntervals) {
          if (z >= b0 && z <= b1) {
            return { inWater: false, onBridge: true, name: wz.name };
          }
        }
      }
      if (wz.bridgeXIntervals) {
        for (const [b0, b1] of wz.bridgeXIntervals) {
          if (x >= b0 && x <= b1) {
            return { inWater: false, onBridge: true, name: wz.name };
          }
        }
      }
      return { inWater: true, onBridge: false, name: wz.name };
    }
  }
  return { inWater: false, onBridge: false };
}
