import { DisasterTypeId } from './disasters';
import { MUMBAI_DISTRICTS } from './districts';

export interface StageDefinition {
  stageNumber: number; // 1..9
  minLevel: number;
  maxLevel: number;
  title: string;
  subtitle: string;
  badgeColor: string;
}

export const CAMPAIGN_STAGES: StageDefinition[] = [
  {
    stageNumber: 1,
    minLevel: 1,
    maxLevel: 100,
    title: 'Basic Rescue Operations',
    subtitle: 'Foundational paramedic pickups, doorstep & home fires, siren navigation.',
    badgeColor: '#22c55e',
  },
  {
    stageNumber: 2,
    minLevel: 101,
    maxLevel: 200,
    title: 'Traffic and Road Accidents',
    subtitle: 'Expressway collisions, suburban train crashes & multi-lane gridlock.',
    badgeColor: '#eab308',
  },
  {
    stageNumber: 3,
    minLevel: 201,
    maxLevel: 300,
    title: 'Fire and Building Rescue',
    subtitle: 'Spreading apartment blazes, high-rise ladder extractions & shop rescues.',
    badgeColor: '#ef4444',
  },
  {
    stageNumber: 4,
    minLevel: 301,
    maxLevel: 400,
    title: 'Medical Emergency Operations',
    subtitle: 'High-volume critical triage, rapid health decay & mobile hospital deployment.',
    badgeColor: '#ec4899',
  },
  {
    stageNumber: 5,
    minLevel: 401,
    maxLevel: 500,
    title: 'Flood and Water Rescue',
    subtitle: 'Monsoon flash floods, submerged streets & amphibious rescue boat missions.',
    badgeColor: '#0ea5e9',
  },
  {
    stageNumber: 6,
    minLevel: 501,
    maxLevel: 600,
    title: 'Earthquake and Building Collapse',
    subtitle: 'Seismic tremors, collapsed rubble concrete breaking & sonar search.',
    badgeColor: '#a855f7',
  },
  {
    stageNumber: 7,
    minLevel: 601,
    maxLevel: 700,
    title: 'Industrial and Chemical Disasters',
    subtitle: 'Refinery blasts, pressurized gas leaks & toxic hazmat decontamination.',
    badgeColor: '#84cc16',
  },
  {
    stageNumber: 8,
    minLevel: 701,
    maxLevel: 800,
    title: 'Multiple Simultaneous Disasters',
    subtitle: 'Combined fire, flood & pileup emergencies demanding multi-vehicle dispatch.',
    badgeColor: '#f97316',
  },
  {
    stageNumber: 9,
    minLevel: 801,
    maxLevel: 900,
    title: 'Mega City Emergency Challenges',
    subtitle: 'Ultimate Mumbai Omega-level citywide crises under tight survival targets.',
    badgeColor: '#e11d48',
  },
];

export interface CampaignLevel {
  levelNumber: number;
  stageNumber: number;
  stageTitle: string;
  missionTitle: string;
  districtId: string;
  disasters: DisasterTypeId[];
  totalPatients: number;
  criticalPatients: number;
  hazardCount: number;
  timeLimitSec: number;
  rescueTarget: number;
  minSurvivalRate: number;
  weather: 'clear' | 'overcast' | 'rain' | 'storm';
  timeOfDay: 'day' | 'sunset' | 'night' | 'dawn';
  rewardCoins: number;
  rewardXp: number;
  unlockVehicleId: string;
}

const TIMES_OF_DAY: Array<CampaignLevel['timeOfDay']> = ['day', 'sunset', 'night', 'dawn'];

export const VEHICLE_UNLOCK_MILESTONES: Record<number, string> = {
  5: 'rescue_truck',
  12: 'ambulance_als',
  15: 'flood_rescue_boat',
  20: 'police_van',
  25: 'patient_transport',
  30: 'search_rescue_suv',
  35: 'water_tanker',
  40: 'traffic_control',
  50: 'rescue_fire_truck',
  60: 'mobile_medical_unit',
  75: 'ladder_fire_truck',
  90: 'police_erv',
  110: 'heavy_rescue',
  130: 'crane_recovery',
  150: 'disaster_command',
};

export function getCampaignLevel(rawLevel: number): CampaignLevel {
  const lvl = Math.max(1, Math.min(900, Math.floor(rawLevel)));
  const stage = Math.floor((lvl - 1) / 100) + 1;
  const indexInStage = (lvl - 1) % 100;
  const stageMeta = CAMPAIGN_STAGES[stage - 1];

  let districtId = MUMBAI_DISTRICTS[(lvl * 5 + stage * 3) % MUMBAI_DISTRICTS.length].id;
  const timeOfDay = TIMES_OF_DAY[(lvl + stage) % TIMES_OF_DAY.length];
  const unlockVehicleId = VEHICLE_UNLOCK_MILESTONES[lvl] ?? '';

  let weather: CampaignLevel['weather'] = 'clear';
  if (stage === 5) {
    weather = indexInStage % 2 === 0 ? 'rain' : 'storm';
    if (indexInStage % 3 === 0) districtId = 'mithi_river';
    else if (indexInStage % 3 === 1) districtId = 'powai';
  } else if (stage === 7) {
    if (indexInStage % 2 === 0) districtId = 'chembur_ind';
    weather = indexInStage % 4 === 3 ? 'rain' : 'overcast';
  } else if (lvl % 7 === 0) {
    weather = 'storm';
  } else if (lvl % 4 === 0) {
    weather = 'rain';
  } else if (lvl % 3 === 0) {
    weather = 'overcast';
  }

  let disasters: DisasterTypeId[] = ['building_fire'];
  let totalPatients = 2;
  let criticalPatients = 0;
  let hazardCount = 1;
  let missionTitle = `Sector Response #${lvl}`;

  switch (stage) {
    case 1:
      disasters = [indexInStage % 3 === 0 ? 'road_accident' : 'building_fire'];
      totalPatients = 2 + Math.floor(indexInStage / 35);
      criticalPatients = indexInStage >= 25 ? 1 : 0;
      hazardCount = 1 + Math.floor(indexInStage / 50);
      missionTitle = `Sector Response #${lvl}`;
      break;
    case 2:
      if (indexInStage % 5 === 4) {
        disasters = ['train_accident', 'road_accident'];
        districtId = 'dadar';
      } else if (indexInStage % 3 === 2) {
        disasters = ['multi_vehicle_pileup'];
      } else {
        disasters = ['road_accident'];
      }
      totalPatients = 3 + Math.floor(indexInStage / 30);
      criticalPatients = 1 + Math.floor(indexInStage / 50);
      hazardCount = 2 + Math.floor(indexInStage / 40);
      missionTitle = `Expressway Alert #${lvl}`;
      break;
    case 3:
      disasters = indexInStage >= 60 ? ['building_fire', 'gas_leakage'] : ['building_fire'];
      totalPatients = 3 + Math.floor(indexInStage / 25);
      criticalPatients = 1 + Math.floor(indexInStage / 40);
      hazardCount = 2 + Math.floor(indexInStage / 30);
      missionTitle = `Inferno Extraction #${lvl}`;
      break;
    case 4:
      disasters = indexInStage % 2 === 1 ? ['road_accident', 'building_fire'] : ['road_accident'];
      totalPatients = 4 + Math.floor(indexInStage / 20);
      criticalPatients = 2 + Math.floor(indexInStage / 35);
      hazardCount = 2 + Math.floor(indexInStage / 40);
      missionTitle = `Code Red Mass Triage #${lvl}`;
      break;
    case 5:
      disasters = indexInStage >= 40 ? ['flood', 'storm_weather'] : ['flood'];
      totalPatients = 4 + Math.floor(indexInStage / 25);
      criticalPatients = 1 + Math.floor(indexInStage / 35);
      hazardCount = 3 + Math.floor(indexInStage / 35);
      missionTitle = `Monsoon Flood Surge #${lvl}`;
      break;
    case 6:
      disasters = ['earthquake', 'building_collapse'];
      totalPatients = 5 + Math.floor(indexInStage / 22);
      criticalPatients = 2 + Math.floor(indexInStage / 30);
      hazardCount = 3 + Math.floor(indexInStage / 28);
      missionTitle = `Seismic Collapse Response #${lvl}`;
      break;
    case 7:
      if (indexInStage % 3 === 0) disasters = ['industrial_accident', 'gas_leakage'];
      else if (indexInStage % 3 === 1) disasters = ['chemical_emergency'];
      else disasters = ['gas_leakage', 'building_fire'];
      totalPatients = 5 + Math.floor(indexInStage / 20);
      criticalPatients = 2 + Math.floor(indexInStage / 28);
      hazardCount = 4 + Math.floor(indexInStage / 30);
      missionTitle = `Hazmat Containment #${lvl}`;
      break;
    case 8:
      disasters = [
        'building_fire',
        'multi_vehicle_pileup',
        indexInStage % 2 === 0 ? 'flood' : 'building_collapse',
      ];
      totalPatients = 6 + Math.floor(indexInStage / 20);
      criticalPatients = 3 + Math.floor(indexInStage / 30);
      hazardCount = 4 + Math.floor(indexInStage / 25);
      missionTitle = `Multi-Sector Crisis #${lvl}`;
      break;
    case 9:
    default:
      disasters = ['mega_city_emergency', 'earthquake', 'building_fire', 'chemical_emergency'];
      totalPatients = 7 + Math.floor(indexInStage / 18);
      criticalPatients = 3 + Math.floor(indexInStage / 25);
      hazardCount = 5 + Math.floor(indexInStage / 22);
      missionTitle = `Mumbai Omega Protocol #${lvl}`;
      break;
  }

  const rescueTarget = Math.max(1, Math.ceil(totalPatients * 0.8));
  const minSurvivalRate = Math.min(0.95, 0.68 + stage * 0.025);
  const timeLimitSec = Math.max(
    180,
    Math.min(720, 210 + totalPatients * 48 + hazardCount * 24 - stage * 8)
  );
  const rewardCoins = 400 + stage * 180 + indexInStage * 8;
  const rewardXp = 150 + stage * 95 + indexInStage * 5;

  return {
    levelNumber: lvl,
    stageNumber: stage,
    stageTitle: stageMeta.title,
    missionTitle,
    districtId,
    disasters,
    totalPatients,
    criticalPatients,
    hazardCount,
    timeLimitSec,
    rescueTarget,
    minSurvivalRate,
    weather,
    timeOfDay,
    rewardCoins,
    rewardXp,
    unlockVehicleId,
  };
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
}

export const ACHIEVEMENTS_CATALOG: AchievementDef[] = [
  { id: 'first_rescue_shift', title: 'First Responder', description: 'Complete your first emergency shift in Mumbai.' },
  { id: 'three_star_gold', title: 'Gold Star Commander', description: 'Earn a 3-Star rating with zero casualties.' },
  { id: 'lifesaver_50', title: '50 Lives Saved', description: 'Admit 50 injured patients safely to Mumbai hospitals.' },
  { id: 'mumbai_guardian_250', title: 'Guardian of Mumbai', description: 'Rescue 250 civilians across city districts.' },
  { id: 'fleet_commander', title: 'Multi-Agency Fleet', description: 'Unlock 8 specialized emergency vehicles.' },
  { id: 'full_arsenal_18', title: 'Complete 18-Unit Fleet', description: 'Unlock every Medical, Fire, Police & Disaster vehicle.' },
  { id: 'stage_1_cleared', title: 'Century Responder', description: 'Advance past Level 100 into Stage 2.' },
  { id: 'monsoon_veteran_500', title: 'Monsoon Veteran', description: 'Conquer Level 500 Flood & Water Rescue operations.' },
  { id: 'grand_marshal_900', title: 'Omega Grand Marshal', description: 'Complete Level 900 Mega City Challenge.' },
  { id: 'coop_responder', title: 'Brotherhood on Duty', description: 'Complete an online multiplayer rescue room with friends.' },
];
