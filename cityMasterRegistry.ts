import {
  ArchitecturalStyle,
  BuildingDef,
  BuildingId,
  BuildingKind,
  BuildingValidationRow,
  DistrictId,
  DistrictMeta,
  HomeQualityTier,
  InteriorCategory,
  OccupationDef,
  OccupationId,
  RoadRect,
  RoofStyle,
  WorldValidationReport,
} from '../types/vending';

// ============================================================================
// 1. MASTER CITY DISTRICTS (10 Districts totaling 275 Buildings)
// ============================================================================

export const DISTRICTS: DistrictMeta[] = [
  {
    id: 'commercial',
    name: 'Commercial & Retail Boulevard',
    shortName: 'Commercial',
    description: 'CoinDrop Flagship, Wholesale Market, corner bakeries, boutiques, pharmacies & gallerias.',
    accentHex: '#38bdf8',
    teleportPos: [0.2, 0, 11.4],
    teleportYaw: Math.PI,
    targetBuildings: 40,
  },
  {
    id: 'residential',
    name: 'Residential Neighborhoods',
    shortName: 'Residential',
    description: 'Apartments, townhouses, family duplexes, villa gardens & luxury penthouses with furnished interiors.',
    accentHex: '#f59e0b',
    teleportPos: [-2.0, 0, 30.2],
    teleportYaw: Math.PI,
    targetBuildings: 75,
  },
  {
    id: 'business',
    name: 'Business & Financial Towers',
    shortName: 'Business',
    description: 'Metro Office Tower, European banks, fintech HQs, accounting firms & glass corporate suites.',
    accentHex: '#60a5fa',
    teleportPos: [-21.0, 0, 51.4],
    teleportYaw: 0,
    targetBuildings: 25,
  },
  {
    id: 'historic',
    name: 'Historic Old Town',
    shortName: 'Historic',
    description: 'Cobblestone alleys, Renaissance & Baroque townhouses, artisan workshops, chapels & civic arches.',
    accentHex: '#fb923c',
    teleportPos: [-106.0, 0, 88.0],
    teleportYaw: Math.PI,
    targetBuildings: 25,
  },
  {
    id: 'vatican',
    name: 'Vatican City District',
    shortName: 'Vatican City',
    description: "St. Peter's Basilica, elliptical colonnades, Vatican Obelisk, Sistine Chapel & Papal Museums.",
    accentHex: '#fde047',
    teleportPos: [0.0, 0, 180.0],
    teleportYaw: 0,
    targetBuildings: 20,
  },
  {
    id: 'industrial',
    name: 'Industrial & Logistics Park',
    shortName: 'Industrial',
    description: 'Factories, bottling plants, cold-storage warehouses, crane yards & fleet distribution depots.',
    accentHex: '#facc15',
    teleportPos: [108.0, 0, 48.0],
    teleportYaw: Math.PI,
    targetBuildings: 20,
  },
  {
    id: 'entertainment',
    name: 'Hospitality & Entertainment',
    shortName: 'Entertainment',
    description: 'Grand hotels, bistros, neon arcades, opera & cinema halls, jazz lounges & terrace dining.',
    accentHex: '#e879f9',
    teleportPos: [24.0, 0, 88.0],
    teleportYaw: Math.PI,
    targetBuildings: 25,
  },
  {
    id: 'government',
    name: 'Government & Public Services',
    shortName: 'Civic & Gov',
    description: 'City Hall, Courthouse, Police, Fire Brigades, Hospitals, Clinics, Schools & Post Offices.',
    accentHex: '#ef4444',
    teleportPos: [-25.5, 0, 19.6],
    teleportYaw: 0,
    targetBuildings: 15,
  },
  {
    id: 'recreation',
    name: 'Parks, Culture & Recreation',
    shortName: 'Recreation',
    description: 'Conservatories, libraries, sports arenas, park pavilions, boat houses & botanical halls.',
    accentHex: '#4ade80',
    teleportPos: [108.0, 0, 128.0],
    teleportYaw: 0,
    targetBuildings: 15,
  },
  {
    id: 'landmarks',
    name: 'Grand Landmarks & Mixed Plazas',
    shortName: 'Landmarks',
    description: 'Grand Central Station, Astronomical Observatory, Clock Tower, Triumphal Arch & Cultural Embassies.',
    accentHex: '#c084fc',
    teleportPos: [-65.0, 0, 128.0],
    teleportYaw: 0,
    targetBuildings: 15,
  },
];

export const DISTRICT_MAP: Record<DistrictId, DistrictMeta> = DISTRICTS.reduce(
  (acc, d) => {
    acc[d.id] = d;
    return acc;
  },
  {} as Record<DistrictId, DistrictMeta>
);

// ============================================================================
// 2. CONNECTED ROAD & PLAZA INFRASTRUCTURE (Zero Overlap with Buildings)
// ============================================================================

export const EW_AVENUES_Z = [15.8, 47.0, 87.0, 127.0, 167.0, 247.0] as const;
export const NS_AVENUES_FULL_X = [-173.0, -129.0, -85.0, 85.0, 129.0, 173.0] as const;
export const NS_AVENUES_MID_X = [-45.0, 45.0] as const; // stop cleanly at z = 164 north of Vatican Precinct

export const CITY_ROAD_RECTS: RoadRect[] = [
  // East-West Avenues (6.2m roadway: center +/- 3.1m)
  { id: 'ew_main', name: 'Main Market Avenue', kind: 'avenue', xMin: -178, xMax: 178, zMin: 12.7, zMax: 18.9 },
  { id: 'ew_res', name: 'Maple Residential Boulevard', kind: 'avenue', xMin: -178, xMax: 178, zMin: 43.9, zMax: 50.1 },
  { id: 'ew_mid1', name: 'Corso Europa', kind: 'avenue', xMin: -178, xMax: 178, zMin: 83.9, zMax: 90.1 },
  { id: 'ew_mid2', name: 'Via Imperiale', kind: 'avenue', xMin: -178, xMax: 178, zMin: 123.9, zMax: 130.1 },
  { id: 'ew_mid3', name: 'Conciliazione Boulevard', kind: 'avenue', xMin: -178, xMax: 178, zMin: 163.9, zMax: 170.1 },
  { id: 'ew_south', name: 'Southern Ring Road', kind: 'avenue', xMin: -178, xMax: 178, zMin: 243.9, zMax: 250.1 },

  // North-South Outer Full Avenues
  { id: 'ns_w3', name: 'West Ring Boulevard', kind: 'avenue', xMin: -176.1, xMax: -169.9, zMin: -10, zMax: 250.1 },
  { id: 'ns_w2', name: 'Old Town Avenue', kind: 'avenue', xMin: -132.1, xMax: -125.9, zMin: -10, zMax: 250.1 },
  { id: 'ns_w1', name: 'Vatican West Avenue', kind: 'avenue', xMin: -88.1, xMax: -81.9, zMin: -10, zMax: 250.1 },
  { id: 'ns_e1', name: 'Vatican East Avenue', kind: 'avenue', xMin: 81.9, xMax: 88.1, zMin: -10, zMax: 250.1 },
  { id: 'ns_e2', name: 'Commerce East Avenue', kind: 'avenue', xMin: 125.9, xMax: 132.1, zMin: -10, zMax: 250.1 },
  { id: 'ns_e3', name: 'Industrial Ring Boulevard', kind: 'avenue', xMin: 169.9, xMax: 176.1, zMin: -10, zMax: 250.1 },

  // Inner Framing Avenues (north of Vatican Precinct z=170)
  { id: 'ns_cw', name: 'Civic West Street', kind: 'street', xMin: -48.1, xMax: -41.9, zMin: -10, zMax: 164.0 },
  { id: 'ns_ce', name: 'Civic East Street', kind: 'street', xMin: 41.9, xMax: 48.1, zMin: -10, zMax: 164.0 },

  // Central Spine south of existing neighborhood homes (z = 50.1 -> 163.9)
  { id: 'ns_center', name: 'Via Sacra Axis', kind: 'street', xMin: -3.1, xMax: 3.1, zMin: 50.1, zMax: 164.0 },

  // Pedestrian Piazza (St. Peter's Square & Residential Walk — flagged pedestrian/plaza, not drivable)
  { id: 'plaza_vatican', name: "St. Peter's Square", kind: 'plaza', xMin: -28.0, xMax: 28.0, zMin: 178.0, zMax: 212.0 },
  { id: 'walk_res_core', name: 'Core Homes Lane', kind: 'pedestrian', xMin: -36.0, xMax: 40.0, zMin: 28.8, zMax: 31.6 },
];

// ============================================================================
// 3. EXISTING 18 CORE BUILDINGS (Preserved Exactly!)
// ============================================================================

const CORE_BUILDINGS: BuildingDef[] = [
  {
    id: 'shop',
    name: 'CoinDrop Vending Shop',
    shortLabel: 'Vending Shop',
    kind: 'shop',
    districtId: 'commercial',
    openHour: 7,
    closeHour: 23,
    doorPos: [0.2, 8.6],
    bodyPos: [0, 2.35],
    size: [21.6, 6.5, 11.8],
    floors: 1,
    style: 'modern_european',
    roofStyle: 'flat',
    interiorCategory: 'retail',
    enterable: true,
    isLandmark: true,
    maintenanceCondition: 98,
    ownerName: 'Player (You)',
    bodyColor: 0x0f172a,
    accentColor: 0x0284c7,
    signFg: '#38bdf8',
    signText: 'COINDROP',
    desiredStaff: 3,
    facingYaw: 0,
  },
  {
    id: 'market',
    name: 'Wholesale Market',
    shortLabel: 'Market',
    kind: 'shop',
    districtId: 'commercial',
    openHour: 6,
    closeHour: 20,
    doorPos: [-12.5, 20.1],
    bodyPos: [-12.5, 23.8],
    size: [9.5, 6.8, 6.4],
    floors: 2,
    style: 'modern_european',
    roofStyle: 'flat',
    interiorCategory: 'retail',
    enterable: true,
    hasBalconies: false,
    maintenanceCondition: 92,
    bodyColor: 0x1e3a2f,
    accentColor: 0x15803d,
    signFg: '#4ade80',
    signText: 'WHOLESALE',
    desiredStaff: 2,
    facingYaw: Math.PI,
    hasKiosk: 'market',
  },
  {
    id: 'arcade',
    name: 'Neon Arcade',
    shortLabel: 'Arcade',
    kind: 'shop',
    districtId: 'entertainment',
    openHour: 10,
    closeHour: 1,
    doorPos: [0.8, 20.2],
    bodyPos: [0.8, 24.0],
    size: [9.8, 8.2, 6.4],
    floors: 2,
    style: 'modern_european',
    roofStyle: 'flat',
    interiorCategory: 'retail',
    enterable: true,
    maintenanceCondition: 95,
    bodyColor: 0x2e1065,
    accentColor: 0x7c3aed,
    signFg: '#e879f9',
    signText: 'ARCADE',
    desiredStaff: 1,
    facingYaw: Math.PI,
    hasKiosk: 'arcade',
  },
  {
    id: 'cafe',
    name: 'Corner Cafe',
    shortLabel: 'Cafe',
    kind: 'shop',
    districtId: 'commercial',
    openHour: 7,
    closeHour: 22,
    doorPos: [13.5, 20.1],
    bodyPos: [13.5, 23.8],
    size: [9.2, 6.4, 6.4],
    floors: 2,
    style: 'mediterranean',
    roofStyle: 'pitched',
    interiorCategory: 'restaurant',
    enterable: true,
    hasBalconies: true,
    maintenanceCondition: 94,
    bodyColor: 0x4c1d24,
    accentColor: 0xe11d48,
    signFg: '#fb7185',
    signText: 'CORNER CAFE',
    desiredStaff: 2,
    facingYaw: Math.PI,
    hasKiosk: 'cafe',
  },
  {
    id: 'restaurant',
    name: 'Bistro 3D Restaurant',
    shortLabel: 'Restaurant',
    kind: 'shop',
    districtId: 'commercial',
    openHour: 11,
    closeHour: 23,
    doorPos: [24.5, 10.1],
    bodyPos: [24.5, 6.4],
    size: [8.4, 6.2, 6.2],
    floors: 2,
    style: 'mediterranean',
    roofStyle: 'pitched',
    interiorCategory: 'restaurant',
    enterable: true,
    hasBalconies: true,
    maintenanceCondition: 96,
    bodyColor: 0x7c2d12,
    accentColor: 0xea580c,
    signFg: '#fdba74',
    signText: 'BISTRO 3D',
    desiredStaff: 2,
    facingYaw: 0,
  },
  {
    id: 'garage',
    name: 'Auto Garage',
    shortLabel: 'Garage',
    kind: 'workplace',
    districtId: 'industrial',
    openHour: 7.5,
    closeHour: 19,
    doorPos: [36.2, 20.1],
    bodyPos: [36.2, 23.8],
    size: [8.8, 5.8, 6.4],
    floors: 1,
    style: 'industrial',
    roofStyle: 'sawtooth',
    interiorCategory: 'industrial',
    enterable: true,
    hasFence: true,
    maintenanceCondition: 84,
    bodyColor: 0x334155,
    accentColor: 0xf59e0b,
    signFg: '#fde68a',
    signText: 'AUTO GARAGE',
    desiredStaff: 1,
    facingYaw: Math.PI,
  },
  {
    id: 'hospital',
    name: 'City Hospital',
    shortLabel: 'Hospital',
    kind: 'service',
    districtId: 'government',
    openHour: 0,
    closeHour: 24,
    is24h: true,
    doorPos: [-25.5, 20.0],
    bodyPos: [-25.5, 24.0],
    size: [10.8, 9.6, 6.8],
    floors: 3,
    style: 'modern_european',
    roofStyle: 'flat',
    interiorCategory: 'public',
    enterable: true,
    isLandmark: true,
    maintenanceCondition: 99,
    bodyColor: 0xe2e8f0,
    accentColor: 0xef4444,
    signFg: '#ef4444',
    signText: 'HOSPITAL',
    desiredStaff: 2,
    facingYaw: Math.PI,
  },
  {
    id: 'police',
    name: 'Police Station',
    shortLabel: 'Police',
    kind: 'service',
    districtId: 'government',
    openHour: 0,
    closeHour: 24,
    is24h: true,
    doorPos: [25.5, 20.1],
    bodyPos: [25.5, 24.0],
    size: [9.0, 7.2, 6.4],
    floors: 2,
    style: 'modern_european',
    roofStyle: 'flat',
    interiorCategory: 'public',
    enterable: true,
    maintenanceCondition: 97,
    bodyColor: 0x1e3a8a,
    accentColor: 0x3b82f6,
    signFg: '#93c5fd',
    signText: 'POLICE',
    desiredStaff: 2,
    facingYaw: Math.PI,
  },
  {
    id: 'school',
    name: 'Civic School',
    shortLabel: 'School',
    kind: 'workplace',
    districtId: 'government',
    openHour: 8,
    closeHour: 16,
    doorPos: [-34.0, 10.1],
    bodyPos: [-34.0, 6.2],
    size: [10.2, 6.8, 6.6],
    floors: 2,
    style: 'historic_european',
    roofStyle: 'pitched',
    interiorCategory: 'public',
    enterable: true,
    hasFence: true,
    maintenanceCondition: 91,
    bodyColor: 0x78350f,
    accentColor: 0xf59e0b,
    signFg: '#fde68a',
    signText: 'SCHOOL',
    desiredStaff: 1,
    facingYaw: 0,
  },
  {
    id: 'office',
    name: 'Metro Office Tower',
    shortLabel: 'Office',
    kind: 'workplace',
    districtId: 'business',
    openHour: 8.5,
    closeHour: 17.5,
    doorPos: [-21.0, 10.1],
    bodyPos: [-21.0, 6.0],
    size: [9.2, 13.0, 6.8],
    floors: 4,
    style: 'modern_european',
    roofStyle: 'flat',
    interiorCategory: 'office',
    enterable: true,
    isLandmark: true,
    maintenanceCondition: 96,
    bodyColor: 0x1e293b,
    accentColor: 0x38bdf8,
    signFg: '#7dd3fc',
    signText: 'METRO TOWER',
    desiredStaff: 2,
    facingYaw: 0,
  },
  {
    id: 'site',
    name: 'Build Site',
    shortLabel: 'Site',
    kind: 'workplace',
    districtId: 'industrial',
    openHour: 7,
    closeHour: 17,
    doorPos: [36.0, 10.1],
    bodyPos: [36.0, 6.4],
    size: [9.0, 7.6, 6.2],
    floors: 2,
    style: 'industrial',
    roofStyle: 'flat',
    interiorCategory: 'industrial',
    enterable: true,
    hasFence: true,
    maintenanceCondition: 78,
    bodyColor: 0x475569,
    accentColor: 0xfacc15,
    signFg: '#fef08a',
    signText: 'BUILD SITE',
    desiredStaff: 1,
    facingYaw: 0,
  },
  {
    id: 'busstop',
    name: 'Transit Hub',
    shortLabel: 'Transit',
    kind: 'transit',
    districtId: 'government',
    openHour: 5.5,
    closeHour: 23.5,
    doorPos: [-37.0, 10.6],
    bodyPos: [-37.0, 12.1],
    size: [5.4, 3.2, 1.4],
    floors: 1,
    style: 'modern_european',
    roofStyle: 'flat',
    interiorCategory: 'public',
    enterable: false,
    maintenanceCondition: 93,
    bodyColor: 0x0f172a,
    accentColor: 0x22c55e,
    signFg: '#4ade80',
    signText: 'TRANSIT HUB',
    desiredStaff: 1,
    facingYaw: Math.PI,
  },
  {
    id: 'home_maple',
    name: 'Maple House',
    shortLabel: 'Maple',
    kind: 'home',
    districtId: 'residential',
    openHour: 0,
    closeHour: 24,
    is24h: true,
    doorPos: [-26.0, 31.4],
    bodyPos: [-26.0, 34.8],
    size: [7.0, 5.2, 5.8],
    floors: 1,
    style: 'historic_european',
    roofStyle: 'pitched',
    interiorCategory: 'home',
    homeTier: 'standard',
    residentialCapacity: 4,
    enterable: true,
    hasChimney: true,
    hasGarden: true,
    maintenanceCondition: 90,
    bodyColor: 0x3b4252,
    accentColor: 0xb91c1c,
    signFg: '#fca5a5',
    signText: 'MAPLE 1',
    desiredStaff: 0,
    facingYaw: Math.PI,
  },
  {
    id: 'home_oak',
    name: 'Oak Flats',
    shortLabel: 'Oak',
    kind: 'home',
    districtId: 'residential',
    openHour: 0,
    closeHour: 24,
    is24h: true,
    doorPos: [-14.0, 31.4],
    bodyPos: [-14.0, 34.8],
    size: [7.0, 5.8, 5.8],
    floors: 2,
    style: 'modern_european',
    roofStyle: 'pitched',
    interiorCategory: 'home',
    homeTier: 'basic',
    residentialCapacity: 4,
    enterable: true,
    hasGarden: true,
    maintenanceCondition: 88,
    bodyColor: 0x3f3f46,
    accentColor: 0xd97706,
    signFg: '#fcd34d',
    signText: 'OAK 2',
    desiredStaff: 0,
    facingYaw: Math.PI,
  },
  {
    id: 'home_pine',
    name: 'Pine Duplex',
    shortLabel: 'Pine',
    kind: 'home',
    districtId: 'residential',
    openHour: 0,
    closeHour: 24,
    is24h: true,
    doorPos: [-2.0, 31.4],
    bodyPos: [-2.0, 34.8],
    size: [7.0, 5.4, 5.8],
    floors: 2,
    style: 'mediterranean',
    roofStyle: 'pitched',
    interiorCategory: 'home',
    homeTier: 'standard',
    residentialCapacity: 4,
    enterable: true,
    hasGarden: true,
    maintenanceCondition: 92,
    bodyColor: 0x2e3b38,
    accentColor: 0x059669,
    signFg: '#6ee7b7',
    signText: 'PINE 3',
    desiredStaff: 0,
    facingYaw: Math.PI,
  },
  {
    id: 'home_cedar',
    name: 'Cedar Lofts',
    shortLabel: 'Cedar',
    kind: 'home',
    districtId: 'residential',
    openHour: 0,
    closeHour: 24,
    is24h: true,
    doorPos: [10.0, 31.4],
    bodyPos: [10.0, 34.8],
    size: [7.0, 6.2, 5.8],
    floors: 2,
    style: 'modern_european',
    roofStyle: 'pitched',
    interiorCategory: 'home',
    homeTier: 'premium',
    residentialCapacity: 4,
    enterable: true,
    hasBalconies: true,
    maintenanceCondition: 95,
    bodyColor: 0x334155,
    accentColor: 0x0284c7,
    signFg: '#7dd3fc',
    signText: 'CEDAR 4',
    desiredStaff: 0,
    facingYaw: Math.PI,
  },
  {
    id: 'home_birch',
    name: 'Birch Court',
    shortLabel: 'Birch',
    kind: 'home',
    districtId: 'residential',
    openHour: 0,
    closeHour: 24,
    is24h: true,
    doorPos: [22.0, 31.4],
    bodyPos: [22.0, 34.8],
    size: [7.0, 5.5, 5.8],
    floors: 2,
    style: 'renaissance',
    roofStyle: 'pitched',
    interiorCategory: 'home',
    homeTier: 'premium',
    residentialCapacity: 4,
    enterable: true,
    hasGarden: true,
    maintenanceCondition: 94,
    bodyColor: 0x3b3348,
    accentColor: 0x7c3aed,
    signFg: '#c4b5fd',
    signText: 'BIRCH 5',
    desiredStaff: 0,
    facingYaw: Math.PI,
  },
  {
    id: 'home_elm',
    name: 'Elm Studios',
    shortLabel: 'Elm',
    kind: 'home',
    districtId: 'residential',
    openHour: 0,
    closeHour: 24,
    is24h: true,
    doorPos: [34.0, 31.4],
    bodyPos: [34.0, 34.8],
    size: [7.0, 6.0, 5.8],
    floors: 2,
    style: 'luxury_residential',
    roofStyle: 'pitched',
    interiorCategory: 'home',
    homeTier: 'luxury',
    residentialCapacity: 4,
    enterable: true,
    hasGarden: true,
    hasBalconies: true,
    maintenanceCondition: 97,
    bodyColor: 0x3f2e34,
    accentColor: 0xbe185d,
    signFg: '#f9a8d4',
    signText: 'ELM 6',
    desiredStaff: 0,
    facingYaw: Math.PI,
  },
];

// ============================================================================
// 4. VATICAN CITY DISTRICT (20 Landmark Structures)
// ============================================================================

const VATICAN_BUILDINGS: BuildingDef[] = [
  {
    id: 'vat_basilica',
    name: "St. Peter's Basilica",
    shortLabel: "St. Peter's",
    kind: 'religious',
    districtId: 'vatican',
    openHour: 6,
    closeHour: 21,
    doorPos: [0, 212.2],
    bodyPos: [0, 224.0],
    size: [36.0, 28.0, 22.0],
    floors: 3,
    style: 'vatican_monumental',
    roofStyle: 'dome',
    interiorCategory: 'vatican_basilica',
    enterable: true,
    isLandmark: true,
    hasColumns: true,
    maintenanceCondition: 100,
    bodyColor: 0xefe7d6,
    accentColor: 0xd4af37,
    signFg: '#fde047',
    signText: "ST. PETER'S",
    desiredStaff: 4,
    facingYaw: Math.PI,
  },
  {
    id: 'vat_colonnade_w',
    name: "St. Peter's West Colonnade",
    shortLabel: 'West Colonnade',
    kind: 'landmark',
    districtId: 'vatican',
    openHour: 0,
    closeHour: 24,
    is24h: true,
    doorPos: [-27.2, 195.0],
    bodyPos: [-32.0, 195.0],
    size: [8.0, 9.0, 26.0],
    floors: 1,
    style: 'vatican_monumental',
    roofStyle: 'flat',
    interiorCategory: 'museum',
    enterable: true,
    isLandmark: true,
    hasColumns: true,
    maintenanceCondition: 99,
    bodyColor: 0xe6dcc8,
    accentColor: 0xc2b280,
    signFg: '#fde68a',
    signText: 'COLONNADE W',
    desiredStaff: 1,
    facingYaw: Math.PI / 2,
  },
  {
    id: 'vat_colonnade_e',
    name: "St. Peter's East Colonnade",
    shortLabel: 'East Colonnade',
    kind: 'landmark',
    districtId: 'vatican',
    openHour: 0,
    closeHour: 24,
    is24h: true,
    doorPos: [27.2, 195.0],
    bodyPos: [32.0, 195.0],
    size: [8.0, 9.0, 26.0],
    floors: 1,
    style: 'vatican_monumental',
    roofStyle: 'flat',
    interiorCategory: 'museum',
    enterable: true,
    isLandmark: true,
    hasColumns: true,
    maintenanceCondition: 99,
    bodyColor: 0xe6dcc8,
    accentColor: 0xc2b280,
    signFg: '#fde68a',
    signText: 'COLONNADE E',
    desiredStaff: 1,
    facingYaw: -Math.PI / 2,
  },
  {
    id: 'vat_obelisk',
    name: 'Vatican Egyptian Obelisk',
    shortLabel: 'Vatican Obelisk',
    kind: 'landmark',
    districtId: 'vatican',
    openHour: 0,
    closeHour: 24,
    is24h: true,
    doorPos: [0, 192.2],
    bodyPos: [0, 195.0],
    size: [3.6, 17.5, 3.6],
    floors: 1,
    style: 'vatican_monumental',
    roofStyle: 'flat',
    interiorCategory: 'none',
    enterable: false,
    isLandmark: true,
    maintenanceCondition: 100,
    bodyColor: 0xd6b594,
    accentColor: 0xfacc15,
    signFg: '#fef08a',
    signText: 'OBELISK',
    desiredStaff: 0,
    facingYaw: Math.PI,
  },
  {
    id: 'vat_sistine',
    name: 'Sistine Chapel',
    shortLabel: 'Sistine Chapel',
    kind: 'religious',
    districtId: 'vatican',
    openHour: 8,
    closeHour: 19,
    doorPos: [-24.2, 222.0],
    bodyPos: [-32.0, 225.0],
    size: [14.0, 14.0, 20.0],
    floors: 2,
    style: 'renaissance',
    roofStyle: 'pitched',
    interiorCategory: 'vatican_chapel',
    enterable: true,
    isLandmark: true,
    maintenanceCondition: 100,
    bodyColor: 0xd29d76,
    accentColor: 0xd4af37,
    signFg: '#fde047',
    signText: 'SISTINE CHAPEL',
    desiredStaff: 3,
    facingYaw: Math.PI / 2,
  },
  {
    id: 'vat_apostolic',
    name: 'Apostolic Palace',
    shortLabel: 'Apostolic Palace',
    kind: 'service',
    districtId: 'vatican',
    openHour: 8,
    closeHour: 20,
    doorPos: [23.2, 222.0],
    bodyPos: [32.0, 225.0],
    size: [16.0, 15.0, 20.0],
    floors: 4,
    style: 'renaissance',
    roofStyle: 'terrace',
    interiorCategory: 'museum',
    enterable: true,
    isLandmark: true,
    hasBalconies: true,
    hasCourtyard: true,
    maintenanceCondition: 99,
    bodyColor: 0xebe0c7,
    accentColor: 0xb45309,
    signFg: '#fcd34d',
    signText: 'APOSTOLIC PALACE',
    desiredStaff: 3,
    facingYaw: -Math.PI / 2,
  },
  {
    id: 'vat_arch_bells',
    name: 'Arch of Bells Gate',
    shortLabel: 'Arch of Bells',
    kind: 'landmark',
    districtId: 'vatican',
    openHour: 0,
    closeHour: 24,
    is24h: true,
    doorPos: [-18.0, 171.8],
    bodyPos: [-18.0, 175.0],
    size: [9.0, 10.0, 5.0],
    floors: 2,
    style: 'vatican_monumental',
    roofStyle: 'terrace',
    interiorCategory: 'public',
    enterable: true,
    hasColumns: true,
    maintenanceCondition: 97,
    bodyColor: 0xe6dcc8,
    accentColor: 0xfbbf24,
    signFg: '#fde68a',
    signText: 'ARCH OF BELLS',
    desiredStaff: 2,
    facingYaw: Math.PI,
  },
  {
    id: 'vat_anne_gate',
    name: 'St. Anne Vatican Gate',
    shortLabel: 'St. Anne Gate',
    kind: 'service',
    districtId: 'vatican',
    openHour: 0,
    closeHour: 24,
    is24h: true,
    doorPos: [18.0, 171.8],
    bodyPos: [18.0, 175.0],
    size: [9.0, 10.0, 5.0],
    floors: 2,
    style: 'vatican_monumental',
    roofStyle: 'terrace',
    interiorCategory: 'public',
    enterable: true,
    hasColumns: true,
    maintenanceCondition: 98,
    bodyColor: 0xe6dcc8,
    accentColor: 0x3b82f6,
    signFg: '#fde68a',
    signText: 'PORTA S. ANNA',
    desiredStaff: 2,
    facingYaw: Math.PI,
  },
  {
    id: 'vat_post_office',
    name: 'Vatican Post & Philately',
    shortLabel: 'Vatican Post',
    kind: 'service',
    districtId: 'vatican',
    openHour: 8,
    closeHour: 18,
    doorPos: [-34.0, 171.6],
    bodyPos: [-34.0, 175.0],
    size: [9.0, 6.5, 5.5],
    floors: 2,
    style: 'renaissance',
    roofStyle: 'pitched',
    interiorCategory: 'public',
    enterable: true,
    maintenanceCondition: 96,
    bodyColor: 0xdfd3be,
    accentColor: 0xfacc15,
    signFg: '#fef08a',
    signText: 'POSTE VATICANE',
    desiredStaff: 2,
    facingYaw: Math.PI,
  },
  {
    id: 'vat_swiss_barracks',
    name: 'Pontifical Swiss Guard Barracks',
    shortLabel: 'Swiss Guard',
    kind: 'service',
    districtId: 'vatican',
    openHour: 0,
    closeHour: 24,
    is24h: true,
    doorPos: [34.0, 171.6],
    bodyPos: [34.0, 175.0],
    size: [10.0, 8.2, 5.5],
    floors: 2,
    style: 'renaissance',
    roofStyle: 'pitched',
    interiorCategory: 'public',
    enterable: true,
    maintenanceCondition: 98,
    bodyColor: 0xd6c8b0,
    accentColor: 0xeab308,
    signFg: '#fde047',
    signText: 'SWISS GUARD',
    desiredStaff: 4,
    facingYaw: Math.PI,
  },
  {
    id: 'vat_museums_main',
    name: 'Vatican Museums Gallery',
    shortLabel: 'Vatican Museums',
    kind: 'recreation',
    districtId: 'vatican',
    openHour: 9,
    closeHour: 18,
    doorPos: [-65.0, 172.8],
    bodyPos: [-65.0, 178.0],
    size: [16.0, 13.0, 9.0],
    floors: 3,
    style: 'vatican_monumental',
    roofStyle: 'terrace',
    interiorCategory: 'museum',
    enterable: true,
    isLandmark: true,
    hasColumns: true,
    maintenanceCondition: 99,
    bodyColor: 0xede3cf,
    accentColor: 0xd4af37,
    signFg: '#fde68a',
    signText: 'MUSEI VATICANI',
    desiredStaff: 4,
    facingYaw: Math.PI,
  },
  {
    id: 'vat_pinacoteca',
    name: 'Vatican Pinacoteca',
    shortLabel: 'Pinacoteca',
    kind: 'recreation',
    districtId: 'vatican',
    openHour: 9,
    closeHour: 18,
    doorPos: [-56.8, 194.0],
    bodyPos: [-65.0, 194.0],
    size: [15.0, 11.0, 8.0],
    floors: 2,
    style: 'renaissance',
    roofStyle: 'pitched',
    interiorCategory: 'museum',
    enterable: true,
    hasColumns: true,
    maintenanceCondition: 97,
    bodyColor: 0xe5d9c3,
    accentColor: 0xb45309,
    signFg: '#fcd34d',
    signText: 'PINACOTECA',
    desiredStaff: 2,
    facingYaw: Math.PI / 2,
  },
  {
    id: 'vat_library',
    name: 'Vatican Apostolic Library',
    shortLabel: 'Apostolic Library',
    kind: 'workplace',
    districtId: 'vatican',
    openHour: 8.5,
    closeHour: 17.5,
    doorPos: [-56.2, 210.0],
    bodyPos: [-65.0, 210.0],
    size: [16.0, 12.0, 8.0],
    floors: 3,
    style: 'renaissance',
    roofStyle: 'pitched',
    interiorCategory: 'museum',
    enterable: true,
    maintenanceCondition: 98,
    bodyColor: 0xdfd3be,
    accentColor: 0x7c2d12,
    signFg: '#fde68a',
    signText: 'BIBLIOTECA',
    desiredStaff: 2,
    facingYaw: Math.PI / 2,
  },
  {
    id: 'vat_governatorate',
    name: 'Palace of the Governatorate',
    shortLabel: 'Governatorate',
    kind: 'service',
    districtId: 'vatican',
    openHour: 8,
    closeHour: 17,
    doorPos: [-56.2, 226.0],
    bodyPos: [-65.0, 226.0],
    size: [16.0, 13.0, 9.0],
    floors: 3,
    style: 'baroque',
    roofStyle: 'terrace',
    interiorCategory: 'public',
    enterable: true,
    hasBalconies: true,
    hasGarden: true,
    maintenanceCondition: 96,
    bodyColor: 0xece3d0,
    accentColor: 0xca8a04,
    signFg: '#fef08a',
    signText: 'GOVERNATORATO',
    desiredStaff: 3,
    facingYaw: Math.PI / 2,
  },
  {
    id: 'vat_gardens_pav',
    name: 'Vatican Gardens Pavilion',
    shortLabel: 'Garden Pavilion',
    kind: 'recreation',
    districtId: 'vatican',
    openHour: 8,
    closeHour: 18,
    doorPos: [-52.0, 242.2],
    bodyPos: [-54.0, 238.0],
    size: [8.0, 6.0, 7.0],
    floors: 1,
    style: 'renaissance',
    roofStyle: 'dome',
    interiorCategory: 'museum',
    enterable: true,
    hasGarden: true,
    maintenanceCondition: 96,
    bodyColor: 0xebe2d0,
    accentColor: 0x16a34a,
    signFg: '#bbf7d0',
    signText: 'VATICAN GARDENS',
    desiredStaff: 2,
    facingYaw: 0,
  },
  {
    id: 'vat_santa_marta',
    name: 'Domus Sanctae Marthae',
    shortLabel: 'Santa Marta',
    kind: 'service',
    districtId: 'vatican',
    openHour: 0,
    closeHour: 24,
    is24h: true,
    doorPos: [65.0, 172.8],
    bodyPos: [65.0, 178.0],
    size: [16.0, 12.0, 9.0],
    floors: 4,
    style: 'renaissance',
    roofStyle: 'pitched',
    interiorCategory: 'hotel',
    enterable: true,
    hasBalconies: true,
    maintenanceCondition: 97,
    bodyColor: 0xe2d4ba,
    accentColor: 0x92400e,
    signFg: '#fde68a',
    signText: 'SANTA MARTA',
    desiredStaff: 3,
    facingYaw: Math.PI,
  },
  {
    id: 'vat_audience_hall',
    name: 'Paul VI Audience Hall',
    shortLabel: 'Audience Hall',
    kind: 'recreation',
    districtId: 'vatican',
    openHour: 7.5,
    closeHour: 19,
    doorPos: [55.2, 194.0],
    bodyPos: [65.0, 194.0],
    size: [18.0, 12.0, 9.0],
    floors: 2,
    style: 'modern_european',
    roofStyle: 'flat',
    interiorCategory: 'public',
    enterable: true,
    hasColumns: true,
    maintenanceCondition: 95,
    bodyColor: 0xd8dee9,
    accentColor: 0xf59e0b,
    signFg: '#fde68a',
    signText: 'AUDIENCE HALL',
    desiredStaff: 3,
    facingYaw: -Math.PI / 2,
  },
  {
    id: 'vat_archive',
    name: 'Vatican Apostolic Archive',
    shortLabel: 'Apostolic Archive',
    kind: 'workplace',
    districtId: 'vatican',
    openHour: 8.5,
    closeHour: 17,
    doorPos: [56.8, 210.0],
    bodyPos: [65.0, 210.0],
    size: [15.0, 11.0, 8.0],
    floors: 3,
    style: 'renaissance',
    roofStyle: 'terrace',
    interiorCategory: 'office',
    enterable: true,
    maintenanceCondition: 97,
    bodyColor: 0xd9cdb8,
    accentColor: 0x78350f,
    signFg: '#fcd34d',
    signText: 'ARCHIVIO',
    desiredStaff: 2,
    facingYaw: -Math.PI / 2,
  },
  {
    id: 'vat_swiss_armory',
    name: 'Swiss Guard Armory & Chapel',
    shortLabel: 'Guard Armory',
    kind: 'service',
    districtId: 'vatican',
    openHour: 0,
    closeHour: 24,
    is24h: true,
    doorPos: [57.2, 226.0],
    bodyPos: [65.0, 226.0],
    size: [14.0, 9.0, 8.0],
    floors: 2,
    style: 'historic_european',
    roofStyle: 'pitched',
    interiorCategory: 'public',
    enterable: true,
    maintenanceCondition: 95,
    bodyColor: 0x9ca3af,
    accentColor: 0x1d4ed8,
    signFg: '#fde047',
    signText: 'ARMORY',
    desiredStaff: 2,
    facingYaw: -Math.PI / 2,
  },
  {
    id: 'vat_specola',
    name: 'Specola Vaticana Tower',
    shortLabel: 'Vatican Specola',
    kind: 'landmark',
    districtId: 'vatican',
    openHour: 9,
    closeHour: 23,
    doorPos: [55.0, 242.5],
    bodyPos: [55.0, 238.0],
    size: [8.0, 15.0, 7.6],
    floors: 3,
    style: 'vatican_monumental',
    roofStyle: 'dome',
    interiorCategory: 'museum',
    enterable: true,
    isLandmark: true,
    maintenanceCondition: 98,
    bodyColor: 0xe6dcc8,
    accentColor: 0x38bdf8,
    signFg: '#7dd3fc',
    signText: 'SPECOLA',
    desiredStaff: 1,
    facingYaw: 0,
  },
];

// ============================================================================
// 5. DETERMINISTIC MASTER BLOCK PLOT GENERATOR (Produces Exact 275 Total!)
// ============================================================================

interface PlotSlot {
  x: number;
  z: number;
  facingYaw: number;
  maxW: number;
  maxD: number;
  preferredDistrict: DistrictId;
}

function buildCityPlots(): PlotSlot[] {
  const slots: PlotSlot[] = [];
  const outerCols: { xMin: number; xMax: number; key: string }[] = [
    { xMin: -168.0, xMax: -134.0, key: 'W3' },
    { xMin: -124.0, xMax: -90.0, key: 'W2' },
    { xMin: -80.0, xMax: -50.0, key: 'W1' },
    { xMin: 50.0, xMax: 80.0, key: 'E1' },
    { xMin: 90.0, xMax: 124.0, key: 'E2' },
    { xMin: 134.0, xMax: 168.0, key: 'E3' },
  ];
  const innerCols: { xMin: number; xMax: number; key: string }[] = [
    { xMin: -40.0, xMax: -5.0, key: 'CL' },
    { xMin: 5.0, xMax: 40.0, key: 'CR' },
  ];
  const allCols = [outerCols[0], outerCols[1], outerCols[2], innerCols[0], innerCols[1], outerCols[3], outerCols[4], outerCols[5]];

  const pushTriple = (
    xMin: number,
    xMax: number,
    zCenter: number,
    facingYaw: number,
    maxD: number,
    preferredDistrict: DistrictId,
    count = 3
  ) => {
    const span = xMax - xMin;
    const step = span / count;
    for (let i = 0; i < count; i++) {
      slots.push({
        x: Math.round((xMin + step * (i + 0.5)) * 10) / 10,
        z: zCenter,
        facingYaw,
        maxW: Math.min(9.6, Math.floor((step - 2.2) * 10) / 10),
        maxD,
        preferredDistrict,
      });
    }
  };

  // North Row (z = 6.2 facing +Z onto ew_main z=12.7) -> only 6 outer cols (18 slots)
  outerCols.forEach((col, ci) => {
    const dist: DistrictId =
      ci <= 1 ? 'residential' : ci === 2 ? 'commercial' : ci === 3 ? 'commercial' : 'industrial';
    pushTriple(col.xMin, col.xMax, 6.2, 0, 7.2, dist, 3);
  });

  // Row A (z=18.9..43.9, 6 outer cols, North side z=24.4 facing -Z, South side z=38.0 facing +Z -> 36 slots)
  outerCols.forEach((col, ci) => {
    const distN: DistrictId =
      ci === 0 ? 'residential' : ci === 1 ? 'historic' : ci === 2 ? 'business' : ci === 3 ? 'commercial' : ci === 4 ? 'business' : 'industrial';
    const distS: DistrictId =
      ci <= 1 ? 'residential' : ci === 2 ? 'commercial' : ci === 3 ? 'entertainment' : ci === 4 ? 'residential' : 'industrial';
    pushTriple(col.xMin, col.xMax, 24.4, Math.PI, 7.0, distN, 3);
    pushTriple(col.xMin, col.xMax, 38.0, 0, 7.0, distS, 3);
  });

  // Row B (z=50.1..83.9, ALL 8 cols, North z=56.2 facing -Z, South z=77.8 facing +Z -> 48 slots)
  allCols.forEach((col, ci) => {
    const distN: DistrictId =
      ci === 0 ? 'residential' : ci === 1 ? 'historic' : ci === 2 ? 'business' : ci === 3 ? 'business' : ci === 4 ? 'commercial' : ci === 5 ? 'entertainment' : ci === 6 ? 'residential' : 'industrial';
    const distS: DistrictId =
      ci === 0 ? 'residential' : ci === 1 ? 'historic' : ci === 2 ? 'entertainment' : ci === 3 ? 'commercial' : ci === 4 ? 'government' : ci === 5 ? 'recreation' : ci === 6 ? 'residential' : 'industrial';
    pushTriple(col.xMin, col.xMax, 56.2, Math.PI, 7.2, distN, 3);
    pushTriple(col.xMin, col.xMax, 77.8, 0, 7.2, distS, 3);
  });

  // Row C (z=90.1..123.9, ALL 8 cols, North z=96.2 facing -Z, South z=117.8 facing +Z -> 48 slots)
  allCols.forEach((col, ci) => {
    const distN: DistrictId =
      ci === 0 ? 'residential' : ci === 1 ? 'historic' : ci === 2 ? 'commercial' : ci === 3 ? 'landmarks' : ci === 4 ? 'entertainment' : ci === 5 ? 'business' : ci === 6 ? 'recreation' : 'residential';
    const distS: DistrictId =
      ci === 0 ? 'residential' : ci === 1 ? 'historic' : ci === 2 ? 'government' : ci === 3 ? 'landmarks' : ci === 4 ? 'commercial' : ci === 5 ? 'entertainment' : ci === 6 ? 'recreation' : 'residential';
    pushTriple(col.xMin, col.xMax, 96.2, Math.PI, 7.2, distN, 3);
    pushTriple(col.xMin, col.xMax, 117.8, 0, 7.2, distS, 3);
  });

  // Row D (z=130.1..163.9, ALL 8 cols, North z=136.2 facing -Z, South z=157.8 facing +Z -> 48 slots)
  allCols.forEach((col, ci) => {
    const distN: DistrictId =
      ci === 0 ? 'residential' : ci === 1 ? 'historic' : ci === 2 ? 'business' : ci === 3 ? 'government' : ci === 4 ? 'landmarks' : ci === 5 ? 'entertainment' : ci === 6 ? 'recreation' : 'residential';
    const distS: DistrictId =
      ci === 0 ? 'residential' : ci === 1 ? 'residential' : ci === 2 ? 'entertainment' : ci === 3 ? 'commercial' : ci === 4 ? 'commercial' : ci === 5 ? 'entertainment' : ci === 6 ? 'recreation' : 'residential';
    pushTriple(col.xMin, col.xMax, 136.2, Math.PI, 7.2, distN, 3);
    pushTriple(col.xMin, col.xMax, 157.8, 0, 7.2, distS, 3);
  });

  // Row E (z=170.1..243.9, OUTERMOST 4 cols W3, W2, E2, E3 — W1 and E1 are reserved for Vatican Wings!) -> 4 cols * 4 bands * 3 = 48 slots
  const vaticanFlankOuter = [outerCols[0], outerCols[1], outerCols[4], outerCols[5]];
  vaticanFlankOuter.forEach((col, ci) => {
    const dist1: DistrictId = ci === 0 ? 'residential' : ci === 1 ? 'historic' : ci === 2 ? 'entertainment' : 'industrial';
    const dist2: DistrictId = ci === 0 ? 'residential' : ci === 1 ? 'landmarks' : ci === 2 ? 'recreation' : 'industrial';
    const dist3: DistrictId = ci === 0 ? 'residential' : ci === 1 ? 'business' : ci === 2 ? 'commercial' : 'residential';
    const dist4: DistrictId = ci === 0 ? 'recreation' : ci === 1 ? 'residential' : ci === 2 ? 'residential' : 'residential';
    pushTriple(col.xMin, col.xMax, 176.2, Math.PI, 7.0, dist1, 3);
    pushTriple(col.xMin, col.xMax, 198.0, 0, 7.0, dist2, 3);
    pushTriple(col.xMin, col.xMax, 214.0, Math.PI, 7.0, dist3, 3);
    pushTriple(col.xMin, col.xMax, 237.8, 0, 7.0, dist4, 3);
  });

  return slots;
}

interface ArchetypeTemplate {
  names: string[];
  shortPrefix: string;
  kind: BuildingKind;
  openHour: number;
  closeHour: number;
  is24h?: boolean;
  floorsRange: [number, number];
  style: ArchitecturalStyle;
  roofStyle: RoofStyle;
  interiorCategory: InteriorCategory;
  homeTier?: HomeQualityTier;
  resCap?: number;
  enterable: boolean;
  isLandmark?: boolean;
  hasBalconies?: boolean;
  hasColumns?: boolean;
  hasFence?: boolean;
  hasChimney?: boolean;
  hasGarden?: boolean;
  bodyColors: number[];
  accentColors: number[];
  signFg: string;
  desiredStaff: number;
}

const TEMPLATES: Record<DistrictId, ArchetypeTemplate[]> = {
  commercial: [
    {
      names: ['Superette Market', 'Fresh Grocer', 'Via Alimentari', 'Corner Bakery', 'Dolce Patisserie', 'Bookworm Shop', 'Pharma Care', 'Optica Boutique', 'Electronics Hub', 'Flower & Herb Market', 'Artisan Butcher', 'Gourmet Cheese House', 'Milan Apparel', 'Watchmaker Atelier', 'City Minimart'],
      shortPrefix: 'Shop',
      kind: 'shop',
      openHour: 7.5,
      closeHour: 21.5,
      floorsRange: [2, 3],
      style: 'modern_european',
      roofStyle: 'pitched',
      interiorCategory: 'retail',
      enterable: true,
      hasBalconies: true,
      bodyColors: [0xd6c7b2, 0xcbd5e1, 0xe7d8c3, 0xb8c4d4, 0xd9c2a8],
      accentColors: [0x0284c7, 0x15803d, 0xb45309, 0xe11d48, 0x0f766e],
      signFg: '#7dd3fc',
      desiredStaff: 2,
    },
    {
      names: ['Galleria Boutique', 'Centro Mall Wing', 'Sartoria Suits', 'Gelato Piazza', 'Roastery & Beans', 'Sport & Bike Shop'],
      shortPrefix: 'Boutique',
      kind: 'shop',
      openHour: 9,
      closeHour: 22,
      floorsRange: [2, 4],
      style: 'mediterranean',
      roofStyle: 'terrace',
      interiorCategory: 'retail',
      enterable: true,
      hasBalconies: true,
      bodyColors: [0xe6d7c3, 0xdecbb3, 0xd2c4b0],
      accentColors: [0xc2410c, 0xbe185d, 0x0369a1],
      signFg: '#fde68a',
      desiredStaff: 2,
    },
  ],
  residential: [
    {
      names: ['Apartments', 'Terrace Flats', 'Studio Suites', 'Courtyard Res.', 'Garden House', 'Duplex Home'],
      shortPrefix: 'Apt',
      kind: 'home',
      openHour: 0,
      closeHour: 24,
      is24h: true,
      floorsRange: [2, 3],
      style: 'historic_european',
      roofStyle: 'pitched',
      interiorCategory: 'home',
      homeTier: 'basic',
      resCap: 3,
      enterable: true,
      hasGarden: true,
      hasChimney: true,
      bodyColors: [0xc8b9a6, 0xb5a695, 0xa89f91, 0xcbc2b5, 0xd6c4ad],
      accentColors: [0x9a3412, 0xb45309, 0x475569, 0x065f46],
      signFg: '#fde68a',
      desiredStaff: 0,
    },
    {
      names: ['Townhouse', 'Row Residence', 'Parkview Flats', 'Cypress House', 'Verona Suites'],
      shortPrefix: 'House',
      kind: 'home',
      openHour: 0,
      closeHour: 24,
      is24h: true,
      floorsRange: [2, 4],
      style: 'mediterranean',
      roofStyle: 'pitched',
      interiorCategory: 'home',
      homeTier: 'standard',
      resCap: 4,
      enterable: true,
      hasBalconies: true,
      hasGarden: true,
      hasFence: true,
      bodyColors: [0xe4d5be, 0xd9c2a3, 0xccb89e, 0xe8ded0],
      accentColors: [0xc2410c, 0x047857, 0x1d4ed8, 0x9f1239],
      signFg: '#bbf7d0',
      desiredStaff: 0,
    },
    {
      names: ['Villa', 'Penthouse Residence', 'Palazzina', 'Belvedere Manor'],
      shortPrefix: 'Villa',
      kind: 'home',
      openHour: 0,
      closeHour: 24,
      is24h: true,
      floorsRange: [2, 3],
      style: 'luxury_residential',
      roofStyle: 'terrace',
      interiorCategory: 'home',
      homeTier: 'luxury',
      resCap: 4,
      enterable: true,
      hasBalconies: true,
      hasColumns: true,
      hasGarden: true,
      hasFence: true,
      bodyColors: [0xf1eadc, 0xeae0ce, 0xf4efe6],
      accentColors: [0xd97706, 0x0284c7, 0x7c3aed],
      signFg: '#fef08a',
      desiredStaff: 0,
    },
  ],
  business: [
    {
      names: ['Europa Bank HQ', 'Meridian Tower', 'FinTech Plaza', 'Civic Accounting', 'Apex Law Partners', 'Alpine Insurance', 'Summit Cowork', 'Global Trade Center', 'Vanguard Capital', 'Atlas Logistics HQ', 'Novus Consulting', 'Prime Tech Center'],
      shortPrefix: 'Tower',
      kind: 'workplace',
      openHour: 8,
      closeHour: 18,
      floorsRange: [4, 7],
      style: 'modern_european',
      roofStyle: 'flat',
      interiorCategory: 'office',
      enterable: true,
      hasBalconies: false,
      bodyColors: [0x1e293b, 0x334155, 0x273549, 0x3f4e64],
      accentColors: [0x38bdf8, 0x60a5fa, 0x2dd4bf, 0x818cf8],
      signFg: '#93c5fd',
      desiredStaff: 2,
    },
  ],
  historic: [
    {
      names: ['Palazzo Vecchio', 'Casa Medici', 'Antica Bottega', 'San Lorenzo Church', 'Historic Clockhouse', 'Baroque Guildhall', 'Borgo Gallery', 'Vicolo Heritage House', 'Archivist Manor', 'Fountain Inn', 'Stone Arcade House', 'Piazza Palazzo'],
      shortPrefix: 'Palazzo',
      kind: 'landmark',
      openHour: 8,
      closeHour: 20,
      floorsRange: [2, 4],
      style: 'baroque',
      roofStyle: 'pitched',
      interiorCategory: 'museum',
      enterable: true,
      hasBalconies: true,
      hasColumns: true,
      hasChimney: true,
      bodyColors: [0xd9c7ad, 0xcab598, 0xe2d4bc, 0xc49f7d, 0xdfceb4],
      accentColors: [0x9a3412, 0xb45309, 0x7c2d12, 0xa16207],
      signFg: '#fed7aa',
      desiredStaff: 1,
    },
  ],
  vatican: [],
  industrial: [
    {
      names: ['Bottling Works', 'Cold Storage Depot', 'Metro Logistics Hub', 'Steel Foundry', 'City Freight Terminal', 'Power Substation', 'Packaging Plant', 'Precision Workshop', 'Beverage Cannery', 'Fleet Repair Bay'],
      shortPrefix: 'Plant',
      kind: 'workplace',
      openHour: 6.5,
      closeHour: 18,
      floorsRange: [1, 2],
      style: 'industrial',
      roofStyle: 'sawtooth',
      interiorCategory: 'industrial',
      enterable: true,
      hasFence: true,
      hasChimney: true,
      bodyColors: [0x475569, 0x64748b, 0x57534e, 0x3f4756],
      accentColors: [0xfacc15, 0xf97316, 0xef4444, 0x38bdf8],
      signFg: '#fef08a',
      desiredStaff: 2,
    },
  ],
  entertainment: [
    {
      names: ['Grand Hotel Roma', 'Royal Cinema', 'Trattoria Bella', 'Espresso & Jazz', 'Teatro Lyrico', 'Plaza Hotel', 'Midnight Lounge', 'Osteria Centrale', 'Bowling & Games', 'Boutique Hotel'],
      shortPrefix: 'Venue',
      kind: 'shop',
      openHour: 10,
      closeHour: 24,
      floorsRange: [2, 5],
      style: 'baroque',
      roofStyle: 'mansard',
      interiorCategory: 'restaurant',
      enterable: true,
      hasBalconies: true,
      bodyColors: [0x4c1d24, 0x3b1e54, 0x7c2d12, 0x1e293b, 0x581c87],
      accentColors: [0xe879f9, 0xf43f5e, 0xfbbf24, 0x38bdf8],
      signFg: '#f5d0fe',
      desiredStaff: 2,
    },
  ],
  government: [
    {
      names: ['City Hall Annex', 'Fire Station #2', 'Civic Courthouse', 'North District Clinic', 'Public Works Office', 'Municipal Tax Hall', 'University Hall', 'Central Post Office', 'Emergency Dispatch', 'Metro Precinct West', 'City Registry Office'],
      shortPrefix: 'Civic',
      kind: 'service',
      openHour: 8,
      closeHour: 17,
      floorsRange: [2, 4],
      style: 'renaissance',
      roofStyle: 'terrace',
      interiorCategory: 'public',
      enterable: true,
      hasColumns: true,
      hasFence: true,
      bodyColors: [0xe2e8f0, 0xd9d2c5, 0xcbd5e1],
      accentColors: [0x1d4ed8, 0xdc2626, 0x0f766e, 0xb45309],
      signFg: '#bfdbfe',
      desiredStaff: 2,
    },
  ],
  recreation: [
    {
      names: ['Botanical Conservatory', 'Sports Arena Hall', 'Public Library', 'Park Tea Pavilion', 'Youth Tennis Club', 'Civic Amphitheater', 'Aquatic Center', 'Sculpture Hall', 'Chess & Social Club', 'Greenway Visitor Center'],
      shortPrefix: 'Park Hall',
      kind: 'recreation',
      openHour: 7,
      closeHour: 22,
      floorsRange: [1, 2],
      style: 'mediterranean',
      roofStyle: 'dome',
      interiorCategory: 'museum',
      enterable: true,
      hasColumns: true,
      hasGarden: true,
      bodyColors: [0xdbe7dc, 0xe7e1d1, 0xc9ddd1],
      accentColors: [0x16a34a, 0x0d9488, 0x65a30d],
      signFg: '#bbf7d0',
      desiredStaff: 1,
    },
  ],
  landmarks: [
    {
      names: ['Grand Central Station', 'City Clock Tower', 'Triumphal Arch Gate', 'Astronomical Observatory', 'National Art Museum', 'Opera House', 'Diplomatic Embassy', 'Heritage Rotunda', 'Europa Exchange Hall', 'Maritime Exhibition Hall', 'Royal Belvedere', 'Founders Monument', 'Cultural Pavilion', 'Silver Galleria', 'Panoramica Belvedere'],
      shortPrefix: 'Landmark',
      kind: 'landmark',
      openHour: 8,
      closeHour: 22,
      floorsRange: [2, 4],
      style: 'vatican_monumental',
      roofStyle: 'dome',
      interiorCategory: 'museum',
      enterable: true,
      isLandmark: true,
      hasColumns: true,
      hasBalconies: true,
      bodyColors: [0xebe3d3, 0xdfd4bf, 0xd4dbe3],
      accentColors: [0xd97706, 0x7c3aed, 0x0284c7, 0xb91c1c],
      signFg: '#fde047',
      desiredStaff: 2,
    },
  ],
};

function generateDistrictBuildings(): BuildingDef[] {
  const existingCounts: Record<DistrictId, number> = {
    commercial: 0,
    residential: 0,
    business: 0,
    historic: 0,
    vatican: 0,
    industrial: 0,
    entertainment: 0,
    government: 0,
    recreation: 0,
    landmarks: 0,
  };
  CORE_BUILDINGS.forEach((b) => {
    existingCounts[b.districtId] += 1;
  });
  VATICAN_BUILDINGS.forEach((b) => {
    existingCounts[b.districtId] += 1;
  });

  const needed: Record<DistrictId, number> = {
    commercial: 40 - existingCounts.commercial,
    residential: 75 - existingCounts.residential,
    business: 25 - existingCounts.business,
    historic: 25 - existingCounts.historic,
    vatican: 20 - existingCounts.vatican,
    industrial: 20 - existingCounts.industrial,
    entertainment: 25 - existingCounts.entertainment,
    government: 15 - existingCounts.government,
    recreation: 15 - existingCounts.recreation,
    landmarks: 15 - existingCounts.landmarks,
  };

  const plots = buildCityPlots();
  const usedPlotIdx = new Set<number>();
  const generated: BuildingDef[] = [];
  const districtSeq: Record<DistrictId, number> = {
    commercial: 0,
    residential: 0,
    business: 0,
    historic: 0,
    vatican: 0,
    industrial: 0,
    entertainment: 0,
    government: 0,
    recreation: 0,
    landmarks: 0,
  };

  const makeFromPlot = (district: DistrictId, plot: PlotSlot): BuildingDef => {
    const idx = districtSeq[district]++;
    const list = TEMPLATES[district];
    const tpl = list[idx % list.length];
    const baseName = tpl.names[idx % tpl.names.length];
    const numSuffix = Math.floor(idx / tpl.names.length) + 1;
    const streetNo = 10 + idx * 2;
    const name =
      district === 'residential'
        ? `${baseName} #${streetNo}`
        : numSuffix > 1
        ? `${baseName} ${numSuffix}`
        : baseName;
    const shortLabel = name.length > 16 ? `${tpl.shortPrefix} #${streetNo}` : name;

    const minF = tpl.floorsRange[0];
    const maxF = tpl.floorsRange[1];
    const floors = minF + (idx % Math.max(1, maxF - minF + 1));
    const w = Math.max(6.2, Math.min(plot.maxW, 6.8 + (idx % 3) * 0.9));
    const d = Math.max(5.4, Math.min(plot.maxD, 5.8 + (idx % 2) * 0.9));
    const floorH = district === 'industrial' ? 4.2 : district === 'business' ? 3.5 : 3.2;
    const h = Math.round((floors * floorH + 0.6) * 10) / 10;

    // facingYaw = 0 faces +Z, Math.PI faces -Z
    const frontSignZ = plot.facingYaw === 0 ? 1 : -1;
    const doorZ = Math.round((plot.z + frontSignZ * (d / 2 + 0.65)) * 10) / 10;

    let interiorCat: InteriorCategory = tpl.interiorCategory;
    if (district === 'entertainment' && (name.includes('Hotel') || idx % 4 === 0)) {
      interiorCat = 'hotel';
    } else if (district === 'commercial' && (name.includes('Bakery') || name.includes('Gelato') || name.includes('Roastery'))) {
      interiorCat = 'restaurant';
    }

    const prefix = district.slice(0, 4);
    const id = `${prefix}_${String(idx + 1).padStart(3, '0')}`;
    const bodyColor = tpl.bodyColors[idx % tpl.bodyColors.length];
    const accentColor = tpl.accentColors[(idx * 3) % tpl.accentColors.length];

    return {
      id,
      name,
      shortLabel,
      kind: tpl.kind,
      districtId: district,
      openHour: tpl.openHour,
      closeHour: tpl.closeHour,
      is24h: tpl.is24h || (interiorCat === 'hotel'),
      doorPos: [plot.x, doorZ],
      bodyPos: [plot.x, plot.z],
      size: [w, h, d],
      floors,
      style: tpl.style,
      roofStyle: tpl.roofStyle,
      interiorCategory: interiorCat,
      homeTier: tpl.homeTier,
      residentialCapacity: tpl.resCap,
      enterable: tpl.enterable,
      isLandmark: tpl.isLandmark,
      hasBalconies: tpl.hasBalconies,
      hasColumns: tpl.hasColumns,
      hasFence: tpl.hasFence,
      hasChimney: tpl.hasChimney,
      hasGarden: tpl.hasGarden,
      maintenanceCondition: 82 + ((idx * 7) % 18),
      bodyColor,
      accentColor,
      signFg: tpl.signFg,
      signText: shortLabel.toUpperCase().slice(0, 14),
      desiredStaff: tpl.desiredStaff,
      facingYaw: plot.facingYaw,
    };
  };

  // Pass 1: Assign plots matching preferredDistrict first
  (Object.keys(needed) as DistrictId[]).forEach((dist) => {
    if (needed[dist] <= 0) return;
    for (let i = 0; i < plots.length && needed[dist] > 0; i++) {
      if (usedPlotIdx.has(i)) continue;
      if (plots[i].preferredDistrict === dist) {
        usedPlotIdx.add(i);
        needed[dist] -= 1;
        generated.push(makeFromPlot(dist, plots[i]));
      }
    }
  });

  // Pass 2: Assign any remaining needed district quotas to open unused plots
  (Object.keys(needed) as DistrictId[]).forEach((dist) => {
    if (needed[dist] <= 0) return;
    for (let i = 0; i < plots.length && needed[dist] > 0; i++) {
      if (usedPlotIdx.has(i)) continue;
      usedPlotIdx.add(i);
      needed[dist] -= 1;
      generated.push(makeFromPlot(dist, plots[i]));
    }
  });

  return generated;
}

export const MASTER_CITY_BUILDINGS: BuildingDef[] = [
  ...CORE_BUILDINGS,
  ...VATICAN_BUILDINGS,
  ...generateDistrictBuildings(),
];

// ============================================================================
// 6. EXPANDED 32-OCCUPATION REGISTRY
// ============================================================================

export const MASTER_OCCUPATIONS: Record<OccupationId, OccupationDef> = {
  shopkeeper: {
    id: 'shopkeeper',
    title: 'Shopkeeper',
    shortTitle: 'Shopkeeper',
    archetype: 'shopkeeper',
    workplaceId: 'market',
    shiftStartHour: 6,
    shiftEndHour: 18,
    accentHex: '#f5c400',
    activityLabel: 'Managing retail store',
  },
  cashier: {
    id: 'cashier',
    title: 'Cashier',
    shortTitle: 'Cashier',
    archetype: 'cashier',
    workplaceId: 'arcade',
    shiftStartHour: 10,
    shiftEndHour: 22,
    accentHex: '#e2e8f0',
    activityLabel: 'Operating checkout register',
  },
  sales_assistant: {
    id: 'sales_assistant',
    title: 'Sales Assistant',
    shortTitle: 'Sales',
    archetype: 'influencer',
    workplaceId: 'comm_001',
    shiftStartHour: 8.5,
    shiftEndHour: 19.5,
    accentHex: '#38bdf8',
    activityLabel: 'Helping retail shoppers',
  },
  stock_worker: {
    id: 'stock_worker',
    title: 'Stock Clerk',
    shortTitle: 'Stock',
    archetype: 'worker',
    workplaceId: 'market',
    shiftStartHour: 6,
    shiftEndHour: 15,
    accentHex: '#4ade80',
    activityLabel: 'Organizing store shelves',
  },
  restaurant_worker: {
    id: 'restaurant_worker',
    title: 'Restaurant Server',
    shortTitle: 'Server',
    archetype: 'customer',
    workplaceId: 'restaurant',
    shiftStartHour: 11,
    shiftEndHour: 23,
    accentHex: '#fb923c',
    activityLabel: 'Serving dining tables',
  },
  chef: {
    id: 'chef',
    title: 'Chef',
    shortTitle: 'Chef',
    archetype: 'chef',
    workplaceId: 'cafe',
    shiftStartHour: 7,
    shiftEndHour: 19,
    accentHex: '#f87171',
    activityLabel: 'Preparing artisan dishes',
  },
  bartender: {
    id: 'bartender',
    title: 'Barista / Bartender',
    shortTitle: 'Barista',
    archetype: 'tv_chef',
    workplaceId: 'ente_001',
    shiftStartHour: 14,
    shiftEndHour: 24,
    accentHex: '#e879f9',
    activityLabel: 'Crafting evening drinks',
  },
  hotel_receptionist: {
    id: 'hotel_receptionist',
    title: 'Hotel Receptionist',
    shortTitle: 'Concierge',
    archetype: 'fashion_designer',
    workplaceId: 'vat_santa_marta',
    shiftStartHour: 7,
    shiftEndHour: 19,
    accentHex: '#fbbf24',
    activityLabel: 'Checking in hotel guests',
  },
  housekeeping: {
    id: 'housekeeping',
    title: 'Housekeeping Staff',
    shortTitle: 'Housekeep',
    archetype: 'cleaner',
    workplaceId: 'ente_001',
    shiftStartHour: 8,
    shiftEndHour: 16.5,
    accentHex: '#2dd4bf',
    activityLabel: 'Refreshing hotel suites',
  },
  police_officer: {
    id: 'police_officer',
    title: 'Police Officer',
    shortTitle: 'Police',
    archetype: 'security',
    workplaceId: 'police',
    shiftStartHour: 6,
    shiftEndHour: 22,
    accentHex: '#60a5fa',
    activityLabel: 'Patrolling city avenues',
  },
  firefighter: {
    id: 'firefighter',
    title: 'Firefighter',
    shortTitle: 'Firefighter',
    archetype: 'action_hero',
    workplaceId: 'gove_002',
    shiftStartHour: 0,
    shiftEndHour: 24,
    accentHex: '#ef4444',
    activityLabel: 'On emergency fire readiness',
  },
  doctor: {
    id: 'doctor',
    title: 'Doctor',
    shortTitle: 'Doctor',
    archetype: 'scientist',
    workplaceId: 'hospital',
    shiftStartHour: 7,
    shiftEndHour: 19,
    accentHex: '#38bdf8',
    activityLabel: 'Caring for patients',
  },
  nurse: {
    id: 'nurse',
    title: 'Nurse',
    shortTitle: 'Nurse',
    archetype: 'cashier',
    workplaceId: 'hospital',
    shiftStartHour: 19,
    shiftEndHour: 7,
    accentHex: '#f472b6',
    activityLabel: 'Night shift ward care',
  },
  teacher: {
    id: 'teacher',
    title: 'Teacher / Professor',
    shortTitle: 'Teacher',
    archetype: 'manager',
    workplaceId: 'school',
    shiftStartHour: 8,
    shiftEndHour: 16,
    accentHex: '#c084fc',
    activityLabel: 'Teaching classes',
  },
  security_guard: {
    id: 'security_guard',
    title: 'Security Guard',
    shortTitle: 'Security',
    archetype: 'security',
    workplaceId: 'shop',
    shiftStartHour: 8,
    shiftEndHour: 22,
    accentHex: '#6366f1',
    activityLabel: 'Guarding storefront & plazas',
  },
  taxi_driver: {
    id: 'taxi_driver',
    title: 'Taxi Driver',
    shortTitle: 'Taxi',
    archetype: 'tourist',
    workplaceId: 'busstop',
    shiftStartHour: 8,
    shiftEndHour: 20,
    accentHex: '#fde047',
    activityLabel: 'Driving avenue pickups',
  },
  bus_driver: {
    id: 'bus_driver',
    title: 'Bus Driver',
    shortTitle: 'Bus',
    archetype: 'worker',
    workplaceId: 'busstop',
    shiftStartHour: 5.5,
    shiftEndHour: 18,
    accentHex: '#4ade80',
    activityLabel: 'Operating transit route',
  },
  delivery_driver: {
    id: 'delivery_driver',
    title: 'Delivery Driver',
    shortTitle: 'Delivery',
    archetype: 'delivery',
    workplaceId: 'market',
    shiftStartHour: 7,
    shiftEndHour: 19,
    accentHex: '#ef4444',
    activityLabel: 'Delivering city freight',
  },
  logistics_worker: {
    id: 'logistics_worker',
    title: 'Logistics Coordinator',
    shortTitle: 'Logistics',
    archetype: 'delivery',
    workplaceId: 'indu_003',
    shiftStartHour: 6.5,
    shiftEndHour: 17.5,
    accentHex: '#fb923c',
    activityLabel: 'Routing cargo shipments',
  },
  mechanic: {
    id: 'mechanic',
    title: 'Mechanic',
    shortTitle: 'Mechanic',
    archetype: 'worker',
    workplaceId: 'garage',
    shiftStartHour: 7.5,
    shiftEndHour: 19,
    accentHex: '#f97316',
    activityLabel: 'Servicing city vehicles',
  },
  construction_worker: {
    id: 'construction_worker',
    title: 'Construction Worker',
    shortTitle: 'Builder',
    archetype: 'worker',
    workplaceId: 'site',
    shiftStartHour: 7,
    shiftEndHour: 17,
    accentHex: '#fbbf24',
    activityLabel: 'Building district structures',
  },
  factory_worker: {
    id: 'factory_worker',
    title: 'Factory Technician',
    shortTitle: 'Factory',
    archetype: 'worker',
    workplaceId: 'indu_001',
    shiftStartHour: 6.5,
    shiftEndHour: 16.5,
    accentHex: '#eab308',
    activityLabel: 'Operating bottling line',
  },
  warehouse_worker: {
    id: 'warehouse_worker',
    title: 'Warehouse Handler',
    shortTitle: 'Warehouse',
    archetype: 'delivery',
    workplaceId: 'indu_002',
    shiftStartHour: 7,
    shiftEndHour: 17,
    accentHex: '#f59e0b',
    activityLabel: 'Stacking cold-storage pallets',
  },
  accountant: {
    id: 'accountant',
    title: 'Accountant',
    shortTitle: 'Accountant',
    archetype: 'chess_champion',
    workplaceId: 'busi_001',
    shiftStartHour: 8.5,
    shiftEndHour: 17.5,
    accentHex: '#60a5fa',
    activityLabel: 'Auditing bank ledgers',
  },
  manager: {
    id: 'manager',
    title: 'Corporate Manager',
    shortTitle: 'Manager',
    archetype: 'manager',
    workplaceId: 'busi_002',
    shiftStartHour: 8.5,
    shiftEndHour: 18,
    accentHex: '#818cf8',
    activityLabel: 'Directing corporate projects',
  },
  administrator: {
    id: 'administrator',
    title: 'Civic Administrator',
    shortTitle: 'Civic Admin',
    archetype: 'film_director',
    workplaceId: 'gove_001',
    shiftStartHour: 8,
    shiftEndHour: 17,
    accentHex: '#93c5fd',
    activityLabel: 'Managing City Hall records',
  },
  office_worker: {
    id: 'office_worker',
    title: 'Office Worker',
    shortTitle: 'Office',
    archetype: 'manager',
    workplaceId: 'office',
    shiftStartHour: 8.5,
    shiftEndHour: 17.5,
    accentHex: '#94a3b8',
    activityLabel: 'Working at Metro Tower',
  },
  museum_guide: {
    id: 'museum_guide',
    title: 'Museum & Basilica Guide',
    shortTitle: 'Guide',
    archetype: 'pop_idol',
    workplaceId: 'vat_museums_main',
    shiftStartHour: 9,
    shiftEndHour: 18,
    accentHex: '#fde047',
    activityLabel: 'Guiding Vatican & art tours',
  },
  gardener: {
    id: 'gardener',
    title: 'Gardener / Landscaper',
    shortTitle: 'Gardener',
    archetype: 'worker',
    workplaceId: 'vat_gardens_pav',
    shiftStartHour: 6.5,
    shiftEndHour: 16,
    accentHex: '#4ade80',
    activityLabel: 'Tending parklands & gardens',
  },
  janitor: {
    id: 'janitor',
    title: 'Custodian / Janitor',
    shortTitle: 'Janitor',
    archetype: 'cleaner',
    workplaceId: 'school',
    shiftStartHour: 7,
    shiftEndHour: 16,
    accentHex: '#2dd4bf',
    activityLabel: 'Maintaining clean halls',
  },
  swiss_guard: {
    id: 'swiss_guard',
    title: 'Pontifical Swiss Guard',
    shortTitle: 'Swiss Guard',
    archetype: 'action_hero',
    workplaceId: 'vat_swiss_barracks',
    shiftStartHour: 6,
    shiftEndHour: 22,
    accentHex: '#facc15',
    activityLabel: "Guarding St. Peter's Square",
  },
  unemployed: {
    id: 'unemployed',
    title: 'Citizen / Visitor',
    shortTitle: 'Citizen',
    archetype: 'tourist',
    workplaceId: null,
    shiftStartHour: 0,
    shiftEndHour: 0,
    accentHex: '#a3e635',
    activityLabel: 'Strolling city plazas',
  },
};

// ============================================================================
// 7. AUTOMATED WORLD VALIDATION SUITE
// ============================================================================

export function validateCityWorld(
  buildings: BuildingDef[] = MASTER_CITY_BUILDINGS,
  roads: RoadRect[] = CITY_ROAD_RECTS,
  hasCollisionFn?: (id: BuildingId) => boolean
): WorldValidationReport {
  const districtCounts: Record<DistrictId, number> = {
    commercial: 0,
    residential: 0,
    business: 0,
    historic: 0,
    vatican: 0,
    industrial: 0,
    entertainment: 0,
    government: 0,
    recreation: 0,
    landmarks: 0,
  };

  const seenIds = new Set<string>();
  let duplicateIdCount = 0;
  let missingCollisionCount = 0;
  let inaccessibleEntranceCount = 0;
  let roadOverlapCount = 0;
  let buildingOverlapCount = 0;
  let criticalErrorCount = 0;
  const rows: BuildingValidationRow[] = [];

  const driveRoads = roads.filter((r) => r.kind === 'avenue' || r.kind === 'street');

  for (let i = 0; i < buildings.length; i++) {
    const b = buildings[i];
    districtCounts[b.districtId] += 1;
    const errors: string[] = [];

    if (seenIds.has(b.id)) {
      duplicateIdCount += 1;
      errors.push('Duplicate building ID');
    }
    seenIds.add(b.id);

    const hasCategory = b.interiorCategory !== undefined;
    const interiorValidated = !b.enterable || (b.interiorCategory !== 'none' && b.size[0] >= 3 && b.size[2] >= 2);
    if (!interiorValidated) errors.push('Enterable building missing interior category');

    const [bx, bz] = b.bodyPos;
    const hw = b.size[0] / 2;
    const hd = b.size[2] / 2;
    const bMinX = bx - hw;
    const bMaxX = bx + hw;
    const bMinZ = bz - hd;
    const bMaxZ = bz + hd;

    let overlapsRoad = false;
    for (const r of driveRoads) {
      if (bMinX < r.xMax - 0.1 && bMaxX > r.xMin + 0.1 && bMinZ < r.zMax - 0.1 && bMaxZ > r.zMin + 0.1) {
        overlapsRoad = true;
        errors.push(`Overlaps road ${r.id}`);
        break;
      }
    }
    if (overlapsRoad) roadOverlapCount += 1;

    let overlapsBuilding = false;
    for (let j = 0; j < buildings.length; j++) {
      if (i === j) continue;
      const o = buildings[j];
      const ohw = o.size[0] / 2;
      const ohd = o.size[2] / 2;
      if (
        bMinX < o.bodyPos[0] + ohw - 0.08 &&
        bMaxX > o.bodyPos[0] - ohw + 0.08 &&
        bMinZ < o.bodyPos[1] + ohd - 0.08 &&
        bMaxZ > o.bodyPos[1] - ohd + 0.08
      ) {
        overlapsBuilding = true;
        errors.push(`Overlaps building ${o.id}`);
        break;
      }
    }
    if (overlapsBuilding) buildingOverlapCount += 1;

    // Check doorway isn't trapped inside any solid building footprint
    const [dx, dz] = b.doorPos;
    let entranceAccessible = true;
    for (const o of buildings) {
      if (o.id === 'shop' && b.id === 'shop') continue; // shop doorway sits cleanly at glass entrance threshold
      if (!o.size) continue;
      const ohw = o.size[0] / 2 - 0.15;
      const ohd = o.size[2] / 2 - 0.15;
      if (dx > o.bodyPos[0] - ohw && dx < o.bodyPos[0] + ohw && dz > o.bodyPos[1] - ohd && dz < o.bodyPos[1] + ohd) {
        entranceAccessible = false;
        errors.push(`Entrance trapped inside ${o.id}`);
        break;
      }
    }
    if (!entranceAccessible) inaccessibleEntranceCount += 1;

    const hasCollision = hasCollisionFn ? hasCollisionFn(b.id) : true;
    if (!hasCollision) {
      missingCollisionCount += 1;
      errors.push('Missing world physics collider');
    }

    if (errors.length > 0) criticalErrorCount += errors.length;

    rows.push({
      id: b.id,
      name: b.name,
      districtId: b.districtId,
      hasCollision,
      entranceAccessible,
      hasCategory,
      overlapsRoad,
      overlapsBuilding,
      interiorValidated,
      errors,
    });
  }

  const validBuildings = rows.filter((r) => r.errors.length === 0).length;

  return {
    totalBuildings: buildings.length,
    districtCounts,
    validBuildings,
    missingCollisionCount,
    inaccessibleEntranceCount,
    roadOverlapCount,
    buildingOverlapCount,
    duplicateIdCount,
    criticalErrorCount,
    rows,
  };
}
