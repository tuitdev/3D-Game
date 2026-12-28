export type SlotCode = 'A1' | 'B2' | 'C3' | 'D4';

export type CameraMode = 'first' | 'shop' | 'follow' | 'editor';

export type LightingPreset = 'day' | 'sunset' | 'night';

export type CityPlaceId = 'shop' | 'plaza' | 'market' | 'arcade' | 'cafe';

export type SmoothArchetype =
  | 'smooth_pop_idol'
  | 'smooth_action_hero'
  | 'smooth_rapper'
  | 'smooth_sports_star'
  | 'smooth_fashion_designer'
  | 'smooth_standup_comic'
  | 'smooth_film_director'
  | 'smooth_influencer'
  | 'smooth_rock_guitarist'
  | 'smooth_chess_champion'
  | 'smooth_astronaut'
  | 'smooth_tv_chef'
  | 'smooth_race_driver'
  | 'smooth_magician'
  | 'smooth_nurse'
  | 'smooth_pilot_f'
  | 'smooth_chemist'
  | 'smooth_baker_f'
  | 'smooth_florist'
  | 'smooth_teacher_f'
  | 'smooth_photographer'
  | 'smooth_architect'
  | 'smooth_barista'
  | 'smooth_gardener_f'
  | 'smooth_dancer'
  | 'smooth_surgeon'
  | 'smooth_judge'
  | 'smooth_farmer_f'
  | 'smooth_firefighter_f'
  | 'smooth_journalist_f'
  | 'smooth_violinist'
  | 'smooth_veterinarian'
  | 'smooth_detective_f'
  | 'smooth_astronomer_f'
  | 'smooth_doctor'
  | 'smooth_pilot_m'
  | 'smooth_firefighter_m'
  | 'smooth_farmer_m'
  | 'smooth_mechanic'
  | 'smooth_sailor'
  | 'smooth_police_officer'
  | 'smooth_postman'
  | 'smooth_barber'
  | 'smooth_baker_m'
  | 'smooth_lumberjack'
  | 'smooth_drummer'
  | 'smooth_painter'
  | 'smooth_teacher_m'
  | 'smooth_journalist_m'
  | 'smooth_detective_m'
  | 'smooth_waiter'
  | 'smooth_cyclist'
  | 'smooth_gardener_m'
  | 'smooth_astronomer_m';

export type CharacterArchetype =
  | 'shopkeeper'
  | 'cashier'
  | 'security'
  | 'manager'
  | 'delivery'
  | 'chef'
  | 'cleaner'
  | 'customer'
  | 'vip'
  | 'student'
  | 'worker'
  | 'scientist'
  | 'tourist'
  | 'alien'
  | 'pop_idol'
  | 'action_hero'
  | 'rapper'
  | 'sports_star'
  | 'fashion_designer'
  | 'standup_comic'
  | 'film_director'
  | 'influencer'
  | 'rock_guitarist'
  | 'chess_champion'
  | 'astronaut'
  | 'tv_chef'
  | 'race_driver'
  | 'magician'
  | SmoothArchetype
  | 'my_character';

export interface CharacterRosterItem {
  id: CharacterArchetype;
  name: string;
  role: string;
  homeLabel: string;
  accentHex: string;
  bodyHex: string;
  detailHex: string;
  group?: 'city' | 'voxel' | 'smooth';
  sex?: 'm' | 'f';
}

export type InteractiveTarget =
  | 'machine'
  | 'crate'
  | 'tipjar'
  | 'jukebox'
  | 'litter'
  | 'customer'
  | 'door'
  | 'fountain'
  | 'market'
  | 'arcade'
  | 'cafe'
  | 'kiosk'
  | 'home'
  | 'building_door'
  | 'interior_door'
  | 'mystery_crate';

export type ProximityZone =
  | 'machine'
  | 'crate'
  | 'tipjar'
  | 'jukebox'
  | 'door'
  | 'fountain'
  | 'market'
  | 'arcade'
  | 'cafe'
  | 'home'
  | 'home_exit'
  | 'building_door'
  | 'interior_exit'
  | 'mystery_crate'
  | null;

export type DockTab =
  | 'play'
  | 'hybrid'
  | 'myshop'
  | 'stock'
  | 'quests'
  | 'city'
  | 'crew'
  | 'chars'
  | 'upgrades'
  | 'history'
  | 'admin';

export type HistoryKind = 'earned' | 'spent' | 'event';

export type CabinetFinishId = 'cobalt' | 'crimson' | 'graphite' | 'gold' | 'mint' | 'rose';

export type UpgradeId =
  | 'chiller'
  | 'patienceBox'
  | 'expressCoils'
  | 'vipSign'
  | 'tipBoost'
  | 'espressoBar';

export type StaffId = 'clerk' | 'cleaner' | 'runner' | 'host';

export type DailyQuestMetric =
  | 'served'
  | 'earnedCents'
  | 'restocks'
  | 'litterCleaned'
  | 'vipsServed'
  | 'tipCollects'
  | 'marketRuns'
  | 'jobsDone';

export interface DailyQuestItem {
  id: string;
  title: string;
  description: string;
  metric: DailyQuestMetric;
  target: number;
  progress: number;
  rewardCashCents: number;
  rewardGems: number;
  claimed: boolean;
}

export interface CityPlaceConfig {
  id: CityPlaceId;
  name: string;
  shortLabel: string;
  description: string;
  position: [number, number, number];
  lookYaw: number;
  kioskCostCents?: number;
  kioskIncomeCents?: number; // per cycle
  accentHex: string;
}

export interface CabinetFinishConfig {
  id: CabinetFinishId;
  name: string;
  priceCents: number;
  gemPrice?: number;
  swatchHex: string;
  colorHex: number;
  metalness: number;
  roughness: number;
}

export interface UpgradeConfig {
  id: UpgradeId;
  name: string;
  description: string;
  effectLabel: string;
  priceCents: number;
}

export interface StaffConfig {
  id: StaffId;
  name: string;
  role: string;
  description: string;
  hireCostCents: number;
  upgradeCostBaseCents: number;
  maxLevel: number;
  accentHex: string;
}

export interface ActiveContract {
  id: string;
  code: SlotCode;
  target: number;
  progress: number;
  rewardCents: number;
  xpReward: number;
}

export interface HistoryEntry {
  id: string;
  kind: HistoryKind;
  title: string;
  detail: string;
  amountCents: number;
  gemDelta?: number;
  timestamp: string;
}

export interface QuickJobConfig {
  id: string;
  title: string;
  description: string;
  rewardCents: number;
  cooldownSec: number;
}

export interface GoalConfig {
  id: string;
  title: string;
  description: string;
  target: number;
  rewardCents: number;
  rewardGems: number;
  metric:
    | 'served'
    | 'restocks'
    | 'lifetimeEarnedCents'
    | 'bestStreak'
    | 'jobsDone'
    | 'vipsServed'
    | 'litterCleaned';
}

export interface VendingItemConfig {
  code: SlotCode;
  name: string;
  priceCents: number;
  singleRestockCents: number;
  wholesaleRestockCents: number;
  initialStock: number;
  maxStock: number;
  colorHex: number;
  accentHex: string;
  kind: 'can' | 'bag' | 'bar' | 'bottle';
}

export type OccupationId =
  | 'shopkeeper'
  | 'cashier'
  | 'sales_assistant'
  | 'stock_worker'
  | 'restaurant_worker'
  | 'chef'
  | 'bartender'
  | 'hotel_receptionist'
  | 'housekeeping'
  | 'police_officer'
  | 'firefighter'
  | 'doctor'
  | 'nurse'
  | 'teacher'
  | 'security_guard'
  | 'taxi_driver'
  | 'bus_driver'
  | 'delivery_driver'
  | 'logistics_worker'
  | 'mechanic'
  | 'construction_worker'
  | 'factory_worker'
  | 'warehouse_worker'
  | 'accountant'
  | 'manager'
  | 'administrator'
  | 'office_worker'
  | 'museum_guide'
  | 'gardener'
  | 'janitor'
  | 'swiss_guard'
  | 'unemployed';

export type DistrictId =
  | 'commercial'
  | 'residential'
  | 'business'
  | 'historic'
  | 'vatican'
  | 'industrial'
  | 'entertainment'
  | 'government'
  | 'recreation'
  | 'landmarks';

export type ArchitecturalStyle =
  | 'historic_european'
  | 'renaissance'
  | 'baroque'
  | 'mediterranean'
  | 'modern_european'
  | 'industrial'
  | 'luxury_residential'
  | 'vatican_monumental';

export type InteriorCategory =
  | 'none'
  | 'home'
  | 'retail'
  | 'restaurant'
  | 'office'
  | 'hotel'
  | 'public'
  | 'industrial'
  | 'vatican_basilica'
  | 'vatican_chapel'
  | 'museum';

export type HomeQualityTier = 'basic' | 'standard' | 'premium' | 'luxury';
export type RoofStyle = 'flat' | 'pitched' | 'mansard' | 'dome' | 'sawtooth' | 'terrace';

export type BuildingKind = 'shop' | 'workplace' | 'service' | 'home' | 'transit' | 'landmark' | 'recreation' | 'religious';

export type CoreBuildingId =
  | 'shop'
  | 'market'
  | 'arcade'
  | 'cafe'
  | 'restaurant'
  | 'hospital'
  | 'police'
  | 'school'
  | 'office'
  | 'garage'
  | 'site'
  | 'busstop'
  | 'home_maple'
  | 'home_oak'
  | 'home_pine'
  | 'home_cedar'
  | 'home_birch'
  | 'home_elm';

export type BuildingId = CoreBuildingId | (string & {});

export interface BuildingDef {
  id: BuildingId;
  name: string;
  shortLabel: string;
  kind: BuildingKind;
  districtId: DistrictId;
  openHour: number;
  closeHour: number;
  is24h?: boolean;
  doorPos: [number, number];
  bodyPos: [number, number];
  size: [number, number, number];
  floors: number;
  style: ArchitecturalStyle;
  roofStyle: RoofStyle;
  interiorCategory: InteriorCategory;
  homeTier?: HomeQualityTier;
  residentialCapacity?: number;
  enterable: boolean;
  isLandmark?: boolean;
  hasBalconies?: boolean;
  hasColumns?: boolean;
  hasCourtyard?: boolean;
  hasFence?: boolean;
  hasChimney?: boolean;
  hasGarden?: boolean;
  maintenanceCondition?: number; // 0..100
  ownerName?: string;
  bodyColor: number;
  accentColor: number;
  signFg: string;
  signText: string;
  desiredStaff: number;
  facingYaw: number;
  hasKiosk?: CityPlaceId;
}

export interface DistrictMeta {
  id: DistrictId;
  name: string;
  shortName: string;
  description: string;
  accentHex: string;
  teleportPos: [number, number, number];
  teleportYaw: number;
  targetBuildings: number;
}

export interface RoadRect {
  id: string;
  name: string;
  kind: 'avenue' | 'street' | 'pedestrian' | 'plaza';
  xMin: number;
  xMax: number;
  zMin: number;
  zMax: number;
}

export interface BuildingValidationRow {
  id: string;
  name: string;
  districtId: DistrictId;
  hasCollision: boolean;
  entranceAccessible: boolean;
  hasCategory: boolean;
  overlapsRoad: boolean;
  overlapsBuilding: boolean;
  interiorValidated: boolean;
  errors: string[];
}

export interface WorldValidationReport {
  totalBuildings: number;
  districtCounts: Record<DistrictId, number>;
  validBuildings: number;
  missingCollisionCount: number;
  inaccessibleEntranceCount: number;
  roadOverlapCount: number;
  buildingOverlapCount: number;
  duplicateIdCount: number;
  criticalErrorCount: number;
  rows: BuildingValidationRow[];
}

export interface LiveCollisionMetrics {
  charChecks: number;
  vehChecks: number;
  charSeparations: number;
  vehCollisions: number;
  pedContacts: number;
  staticClamps: number;
  tunnelPreventions: number;
  stuckEscapes: number;
  lastStepMs: number;
  avgStepMs: number;
  substepsExecuted: number;
  colliderCount: number;
}

export interface WorldPerfMetrics {
  fps: number;
  frameMs: number;
  drawCalls: number;
  triangles: number;
  totalBuildings: number;
  visibleBuildings: number;
  totalCitizens: number;
  activeRigs: number;
  loadedInteriors: number;
  collision?: LiveCollisionMetrics;
}

export interface InteriorStateRecord {
  buildingId: string;
  frontDoorOpen: boolean;
  frontDoorLocked: boolean;
  innerDoorsOpen: Record<string, boolean>;
  visitCount: number;
  lightsOn: boolean;
  customTint?: number;
  lastVisitedMinute: number;
}

export interface OccupationDef {
  id: OccupationId;
  title: string;
  shortTitle: string;
  archetype: CharacterArchetype;
  workplaceId: BuildingId | null;
  shiftStartHour: number;
  shiftEndHour: number;
  accentHex: string;
  activityLabel: string;
}

export type CitizenRoutineState =
  | 'at_home'
  | 'sleeping'
  | 'commuting_to_work'
  | 'working'
  | 'visiting_shop'
  | 'shopping_vending'
  | 'returning_home'
  | 'arriving_city'
  | 'leaving_city'
  | 'patrolling'
  | 'errand_walk'
  | 'alien_visiting';

export type AgeCategory = 'child' | 'student' | 'adult' | 'senior';
export type HousingTier = 'affordable' | 'standard' | 'luxury' | 'house';
export type TransportMode = 'walk' | 'bus' | 'taxi' | 'car' | 'bicycle';
export type CitizenPersonality =
  | 'frugal'
  | 'balanced'
  | 'social'
  | 'ambitious'
  | 'homebody'
  | 'introverted'
  | 'extroverted'
  | 'romantic'
  | 'shy'
  | 'jealous'
  | 'aggressive'
  | 'caring'
  | 'independent';

export interface CitizenNeeds {
  hunger: number;                 // 0..100
  energy: number;                 // 0..100
  health: number;                 // 0..100
  financialSecurity: number;      // 0..100
  social: number;                 // 0..100
  happiness: number;              // 0..100
  housingSatisfaction: number;    // 0..100
  employmentSatisfaction: number; // 0..100
}

export interface CitizenRecord {
  id: string;
  name: string;
  archetype: CharacterArchetype;
  occupation: OccupationId;
  homeId: BuildingId | null;
  workplaceId: BuildingId | null;
  shiftStartHour: number;
  shiftEndHour: number;
  state: CitizenRoutineState;
  targetBuildingId: BuildingId | null;
  activityLabel: string;
  x: number;
  z: number;
  speed: number;
  isAlien: boolean;
  isVip: boolean;
  isVisitor?: boolean;
  activeInCity: boolean;
  insideBuilding: boolean;
  wantShopCode: SlotCode | null;
  stateTimer: number;
  shopCooldown: number;
  departAfterDay: number;
  routeWaypoints: [number, number][];
  balanceCents?: number;
  dailyIncomeCents?: number;
  dailyExpenseCents?: number;
  lifetimeEarnedCents?: number;
  lifetimeSpentCents?: number;
  lastPayDay?: number;
  lastExpenseDay?: number;
  economyNote?: string;
  isBusinessOwner?: boolean;
  ownedBusinessId?: BuildingId | null;
  // Autonomous society fields
  ageCategory?: AgeCategory;
  genderPresentation?: 'male' | 'female' | 'neutral';
  householdId?: string;
  housingTier?: HousingTier;
  dailyRentCents?: number;
  dailySalaryCents?: number;
  lastRentDay?: number;
  lastTransitDay?: number;
  personality?: CitizenPersonality;
  transportMode?: TransportMode;
  needs?: CitizenNeeds;
}

export interface BuildingFinanceState {
  treasuryCents: number;
  dailyRevenueCents: number;
  dailyWagesPaidCents: number;
  customersServedToday: number;
  inventory?: number;
  maxInventory?: number;
  priceMultiplier?: number;
  operatingCostDailyCents?: number;
  dailyProfitCents?: number;
  dailyTaxPaidCents?: number;
  requiredStaff?: number;
  activeStaff?: number;
  lossStreakDays?: number;
  closedForBusiness?: boolean;
  closedReason?: string;
}

export interface MunicipalServiceBudget {
  healthcare: number;
  education: number;
  police: number;
  fire: number;
  sanitation: number;
  transit: number;
  infrastructure: number;
}

export interface MunicipalGovernmentState {
  treasuryCents: number;
  incomeTaxRate: number;
  businessTaxRate: number;
  propertyTaxRate: number;
  salesTaxRate: number;
  dailyTaxRevenueCents: number;
  dailyPublicWagesCents: number;
  dailyInfrastructureSpendCents: number;
  serviceBudgets: MunicipalServiceBudget;
  serviceFundingRatio: number;
  surplusOrDeficitCents: number;
  lastFiscalDay: number;
}

export interface SupplyChainState {
  deliveriesCompletedToday: number;
  shortagesCount: number;
  avgPriceIndex: number;
  totalWholesaleFlowCents: number;
  lastDeliveryNote: string;
}

export interface TransitNetworkState {
  busPassengersToday: number;
  taxiRidesToday: number;
  busFareCents: number;
  taxiFareCents: number;
  transitRevenueCents: number;
  fuelConsumedLiters: number;
  congestionIndex: number;
}

export interface CityHistoryPoint {
  day: number;
  population: number;
  totalMoneyCents: number;
  govTreasuryCents: number;
  avgBalanceCents: number;
  unemploymentRate: number;
  businessRevenueCents: number;
  householdSpendingCents: number;
  taxRevenueCents: number;
  avgHappiness: number;
  priceIndex: number;
  trafficCongestion: number;
}

export interface AutonomousCitySnapshot {
  householdCount: number;
  employedCount: number;
  unemployedCount: number;
  studentCount: number;
  unemploymentRate: number;
  avgSalaryCents: number;
  avgHappiness: number;
  avgHunger: number;
  avgHealth: number;
  totalMoneyCirculationCents: number;
  dailyHouseholdSpendingCents: number;
  dailyBusinessRevenueCents: number;
  activeBusinesses: number;
  closedBusinesses: number;
  profitableBusinesses: number;
  unprofitableBusinesses: number;
  openJobSlots: number;
  inflationPct: number;
  government: MunicipalGovernmentState;
  supplyChain: SupplyChainState;
  transit: TransitNetworkState;
  serviceMetrics: {
    hospitalCapacityPct: number;
    schoolCapacityPct: number;
    policeCoveragePct: number;
    fireReadinessPct: number;
    sanitationPct: number;
  };
  history: CityHistoryPoint[];
  activeCityEvent: string | null;
  // Multi-year civilization & conservation ledger
  calendarYear: number;
  season: 'Spring' | 'Summer' | 'Autumn' | 'Winter';
  dayOfYear: number;
  economicPhase: 'expansion' | 'peak' | 'contraction' | 'recovery';
  totalMoneyBaselineCents: number;
  moneyDriftCents: number;
  conservationPct: number;
}

export interface PersistedSocietyState {
  government: MunicipalGovernmentState;
  supplyChain: SupplyChainState;
  transit: TransitNetworkState;
  history: CityHistoryPoint[];
  lastSocietyDay: number;
  nextEventDay: number;
  activeCityEvent: string | null;
  totalMoneyBaselineCents?: number;
}

export interface CitizenEconomySummary {
  totalCitizenWealthCents: number;
  averageBalanceCents: number;
  totalBusinessTreasuryCents: number;
  dailyWagesPaidCents: number;
  dailySpendingCents: number;
  richestName: string;
  richestBalanceCents: number;
  lowBalanceCount: number;
}

export interface BuildingLiveState {
  id: BuildingId;
  isOpen: boolean;
  assignedStaffCount: number;
  workingStaffCount: number;
  visitorCount: number;
  businessTreasuryCents?: number;
  dailyRevenueCents?: number;
  dailyWagesPaidCents?: number;
  customersServedToday?: number;
}

export interface PopulationStats {
  currentPopulation: number;
  permanentResidents: number;
  visitorsCount: number;
  insideCityCount: number;
  atHomeCount: number;
  atWorkCount: number;
  shoppingCount: number;
  travelingCount: number;
  arrivedTotal: number;
  departedTotal: number;
  aliensActive: number;
}

export type SimSpeed = 0 | 1 | 2 | 4 | 5 | 10 | 50;

export interface CitySimEvent {
  id: string;
  timeLabel: string;
  text: string;
  kind: 'arrival' | 'departure' | 'shop_open' | 'shop_close' | 'alien' | 'shift' | 'economy' | 'gov' | 'supply' | 'event';
}

export type ShopScheduleMode = 'auto' | 'manual_open' | 'manual_close';

export type ShopThemeId = 'cyber_slate' | 'warm_oak' | 'pastel_mint' | 'obsidian_gold' | 'studio_white';

export type ShopDecorId =
  | 'neon_sign'
  | 'tall_plants'
  | 'velvet_rug'
  | 'snack_rack'
  | 'display_table'
  | 'coffee_cart'
  | 'mini_arcade'
  | 'gallery_art'
  | 'pendant_lights';

export interface ShopDecorPlacement {
  enabled: boolean;
  offsetX: number; // -2.4 .. +2.4 nudge
  rotY: number;    // 0, 90, 180, 270 deg in radians
}

export interface PlayerShopSettings {
  scheduleMode: ShopScheduleMode;
  openHour: number;  // 0..23
  closeHour: number; // 1..24
  themeId: ShopThemeId;
  decorLayout: Record<ShopDecorId, ShopDecorPlacement>;
}

export type PlayerRole =
  | 'citizen'
  | 'business_owner'
  | 'real_estate_investor'
  | 'entrepreneur'
  | 'city_admin'
  | 'mayor'
  | 'developer';

export type RealismPreset = 'realistic' | 'relaxed' | 'sandbox';

export interface SandboxConfig {
  realismPreset: RealismPreset;
  unlimitedFunds: boolean; // Explicit developer / sandbox cheat
  instantConstruction: boolean; // Explicit developer / sandbox cheat
  autonomousDevelopmentEnabled: boolean;
  populationGrowthRate: number; // 0.5 .. 2.0
  difficulty: 'casual' | 'normal' | 'hard';
  aiIntensity: 'low' | 'normal' | 'high';
}

export interface PlayerLoan {
  id: string;
  lenderName: string;
  principalCents: number;
  remainingCents: number;
  dailyInterestRate: number;
  dailyPaymentCents: number;
  takenDay: number;
}

export interface PlayerInvestment {
  buildingId: BuildingId;
  buildingName: string;
  investedCents: number;
  equityShare: number; // 0..0.5
  dividendsEarnedCents: number;
}

export interface PlayerOwnedBusiness {
  buildingId: BuildingId;
  name: string;
  category: CustomBuildingCategory;
  foundedDay: number;
  investedCapitalCents: number;
  totalProfitEarnedCents: number;
  customWageCents?: number;
}

export interface PlayerVehicleRecord {
  id: string;
  name: string;
  kind: 'ev_coupe' | 'sedan' | 'van' | 'truck';
  purchasePriceCents: number;
  dailyIncomeCents: number;
  dailyUpkeepCents: number;
  purchasedDay: number;
}

export interface PlayerFinanceEntry {
  id: string;
  day: number;
  category:
    | 'wage'
    | 'business'
    | 'rent'
    | 'dividend'
    | 'loan'
    | 'construction'
    | 'property'
    | 'living'
    | 'interaction'
    | 'cheat';
  description: string;
  amountCents: number;
}

export type CustomBuildingCategory =
  | 'residential'
  | 'commercial'
  | 'industrial'
  | 'hospitality'
  | 'service'
  | 'public';

export interface CustomBuildingBlueprint {
  id: string;
  name: string;
  category: CustomBuildingCategory;
  kind: BuildingKind;
  defaultDistrictId: DistrictId;
  size: [number, number, number];
  floors: number;
  style: ArchitecturalStyle;
  roofStyle: RoofStyle;
  interiorCategory: InteriorCategory;
  costCents: number;
  buildDurationSec: number;
  upkeepDailyCents: number;
  desiredStaff: number;
  residentialCapacity: number;
  bodyColor: number;
  accentColor: number;
  description: string;
}

export interface CustomBuildingRecord {
  id: BuildingId;
  blueprintId: string;
  name: string;
  category: CustomBuildingCategory;
  kind: BuildingKind;
  districtId: DistrictId;
  x: number;
  z: number;
  size: [number, number, number];
  floors: number;
  style: ArchitecturalStyle;
  roofStyle: RoofStyle;
  interiorCategory: InteriorCategory;
  bodyColor: number;
  accentColor: number;
  desiredStaff: number;
  residentialCapacity: number;
  owner: 'player' | 'ai_city';
  costCents: number;
  upkeepDailyCents: number;
  builtDay: number;
  status: 'under_construction' | 'active';
  buildProgress: number; // 0..1
  buildTotalSec: number;
  upgradedLevel: number;
}

export interface CustomRoadRecord {
  id: string;
  name: string;
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  width: number;
  kind: 'street' | 'avenue' | 'path';
  costCents: number;
  builtDay: number;
}

export interface CitizenRelationRecord {
  citizenId: string;
  affinity: number; // -100..100
  interactionsCount: number;
  lastTalkText: string;
  isFriend: boolean;
  lastInteractionDay: number;
}

export interface CitizenInteractionResult {
  ok: boolean;
  message: string;
  citizenName: string;
  affinity: number;
  cashDeltaCents: number;
}

export interface HybridSandboxSnapshot {
  role: PlayerRole;
  playerBalanceCents: number;
  savingsCents: number;
  bankReserveCents: number;
  netWorthCents: number;
  dailyIncomeCents: number;
  dailyExpenseCents: number;
  playerJobOccupation: OccupationId | null;
  playerJobBuildingId: BuildingId | null;
  playerHomeId: BuildingId | null;
  playerHealth: number;
  playerEnergy: number;
  playerHunger: number;
  playerHappiness: number;
  ownedPropertyIds: BuildingId[];
  ownedBusinesses: PlayerOwnedBusiness[];
  investments: PlayerInvestment[];
  loans: PlayerLoan[];
  vehicles: PlayerVehicleRecord[];
  customBuildings: CustomBuildingRecord[];
  customRoads: CustomRoadRecord[];
  relations: Record<string, CitizenRelationRecord>;
  financeHistory: PlayerFinanceEntry[];
  sandboxConfig: SandboxConfig;
  activeConstructionCount: number;
  completedCustomCount: number;
  totalDailyRentIncomeCents: number;
  totalBusinessDailyProfitCents: number;
}

export interface PersistedHybridState {
  role: PlayerRole;
  playerBalanceCents: number;
  savingsCents: number;
  bankReserveCents: number;
  dailyIncomeCents: number;
  dailyExpenseCents: number;
  lastHybridDay: number;
  playerJobOccupation: OccupationId | null;
  playerJobBuildingId: BuildingId | null;
  playerHomeId: BuildingId | null;
  playerHealth: number;
  playerEnergy: number;
  playerHunger: number;
  playerHappiness: number;
  ownedPropertyIds: BuildingId[];
  ownedBusinesses: PlayerOwnedBusiness[];
  investments: PlayerInvestment[];
  loans: PlayerLoan[];
  vehicles: PlayerVehicleRecord[];
  customBuildings: CustomBuildingRecord[];
  customRoads: CustomRoadRecord[];
  relations: Record<string, CitizenRelationRecord>;
  financeHistory: PlayerFinanceEntry[];
  sandboxConfig: SandboxConfig;
  nextCustomSeq: number;
}

export interface CitySimSnapshot {
  day: number;
  minuteOfDay: number;
  timeLabel: string;
  speed: SimSpeed;
  playerShopAlwaysOpen: boolean;
  playerShopMode: ShopScheduleMode;
  playerShopOpenHour: number;
  playerShopCloseHour: number;
  playerShopOpen: boolean;
  population: PopulationStats;
  buildings: BuildingLiveState[];
  citizens: CitizenRecord[];
  recentEvents: CitySimEvent[];
  economySummary?: CitizenEconomySummary;
  society?: AutonomousCitySnapshot;
  hybrid?: HybridSandboxSnapshot;
  social?: any;
}

export type WorldAssetCategory =
  | 'buildings'
  | 'vehicles'
  | 'vegetation'
  | 'infrastructure'
  | 'decorations'
  | 'furniture';

export type MaterialPresetId =
  | 'concrete'
  | 'brick'
  | 'marble'
  | 'limestone'
  | 'stucco'
  | 'wood'
  | 'metal'
  | 'glass';

export type PlacedColliderKind =
  | 'building'
  | 'wall'
  | 'fence'
  | 'tree'
  | 'furniture'
  | 'lamp'
  | 'fountain'
  | 'vehicle_parked'
  | 'none';

export interface WorldAssetDefinition {
  id: string;
  name: string;
  category: WorldAssetCategory;
  subcategory: string;
  description: string;
  defaultSize: [number, number, number];
  defaultColor: number;
  accentColor: number;
  materialPreset: MaterialPresetId;
  colliderKind: PlacedColliderKind;
  costCents: number;
  blueprintId?: string;
  vehicleKind?: 'taxi' | 'bus' | 'van' | 'car' | 'police';
  buildingKind?: BuildingKind;
  roofStyle?: RoofStyle;
  floors?: number;
  interiorCategory?: InteriorCategory;
  desiredStaff?: number;
  residentialCapacity?: number;
  tags: string[];
  custom?: boolean;
}

export interface PlacedWorldObject {
  id: string;
  assetId: string;
  category: WorldAssetCategory;
  name: string;
  x: number;
  y: number;
  z: number;
  rotY: number;
  scale: [number, number, number];
  size: [number, number, number];
  colorHex: number;
  accentHex: number;
  materialPreset: MaterialPresetId;
  colliderKind: PlacedColliderKind;
  locked: boolean;
  createdAtDay: number;
  tags?: string[];
}

export interface BuildingOverridePatch {
  id: BuildingId;
  deleted?: boolean;
  locked?: boolean;
  name?: string;
  shortLabel?: string;
  kind?: BuildingKind;
  districtId?: DistrictId;
  x?: number;
  z?: number;
  rotY?: number;
  size?: [number, number, number];
  floors?: number;
  bodyColor?: number;
  accentColor?: number;
  materialPreset?: MaterialPresetId;
  roofStyle?: RoofStyle;
  openHour?: number;
  closeHour?: number;
  is24h?: boolean;
  desiredStaff?: number;
  residentialCapacity?: number;
  ownerName?: string;
  interiorCategory?: InteriorCategory;
  maintenanceCondition?: number;
  enterable?: boolean;
}

export interface CityVehicleSpec {
  id: string;
  kind: 'taxi' | 'bus' | 'van' | 'car' | 'police';
  colorHex: number;
  cabColorHex: number;
  speed: number;
  isParked: boolean;
  x: number;
  z: number;
  axis: 'x' | 'z';
  dir: 1 | -1;
  rotY: number;
  conditionPct: number;
  ownerName?: string;
  locked?: boolean;
  deleted?: boolean;
  custom?: boolean;
}

export type WorldEditorTool = 'select' | 'move' | 'rotate' | 'scale' | 'place';
export type WorldEditorTargetKind = 'building' | 'object' | 'vehicle';

export interface WorldEditorSelectionItem {
  kind: WorldEditorTargetKind;
  id: string;
  label?: string;
}

export interface WorldLayoutSnapshot {
  id: string;
  name: string;
  savedAt: string;
  day: number;
  placedObjects: PlacedWorldObject[];
  buildingOverrides: Record<string, BuildingOverridePatch>;
  vehicleOverrides: Record<string, Partial<CityVehicleSpec>>;
  customVehicles: CityVehicleSpec[];
  customBuildings: CustomBuildingRecord[];
  customRoads: CustomRoadRecord[];
}

export interface PersistedWorldEditorState {
  placedObjects: PlacedWorldObject[];
  buildingOverrides: Record<string, BuildingOverridePatch>;
  vehicleOverrides: Record<string, Partial<CityVehicleSpec>>;
  customVehicles: CityVehicleSpec[];
  savedLayouts: WorldLayoutSnapshot[];
  customAssets: WorldAssetDefinition[];
  nextObjectSeq: number;
  nextVehicleSeq: number;
  gridEnabled: boolean;
  snapEnabled: boolean;
  gridSize: number;
  angleSnapDeg: number;
}

export interface WorldEditorUiSnapshot {
  editorActive: boolean;
  activeTool: WorldEditorTool;
  armedAssetId: string | null;
  gridEnabled: boolean;
  snapEnabled: boolean;
  gridSize: number;
  angleSnapDeg: number;
  selection: WorldEditorSelectionItem[];
  primaryLabel: string | null;
  primaryWarnings: string[];
  canUndo: boolean;
  canRedo: boolean;
  clipboardCount: number;
  placedObjectCount: number;
  editedBuildingCount: number;
  customVehicleCount: number;
  savedLayouts: Array<{
    id: string;
    name: string;
    savedAt: string;
    day: number;
  }>;
}

export interface PersistedCitySim {
  day: number;
  minuteOfDay: number;
  playerShopAlwaysOpen: boolean;
  playerShopMode?: ShopScheduleMode;
  playerShopOpenHour?: number;
  playerShopCloseHour?: number;
  nextCitizenSeq: number;
  arrivedTotal: number;
  departedTotal: number;
  countedArrivalIds: string[];
  countedDepartureIds: string[];
  citizens: CitizenRecord[];
  businessFinances?: Record<string, BuildingFinanceState>;
  economyDayStats?: {
    day: number;
    wagesPaidCents: number;
    spendingCents: number;
  };
  society?: PersistedSocietyState;
  hybrid?: PersistedHybridState;
  worldEditor?: PersistedWorldEditorState;
  social?: any;
}

export interface ShopSnapshot {
  queueCount: number;
  frontWantCode: SlotCode | null;
  frontIsVip: boolean;
  frontIsAlien: boolean;
  frontArchetype: CharacterArchetype | null;
  frontPatience: number;
  proximity: ProximityZone;
  aimTarget: InteractiveTarget | null;
  aimPlaceId: CityPlaceId | null;
  aimHomeId?: BuildingId | null;
  aimBuildingId?: BuildingId | null;
  aimDoorLabel?: string | null;
  aimCitizenId?: string | null;
  selectedCitizenId?: string | null;
  followCitizenId?: string | null;
  controlledCitizenId?: string | null;
  placementModeBlueprintId?: string | null;
  currentHomeId?: BuildingId | null;
  currentBuildingId?: BuildingId | null;
  flyMode?: boolean;
  flyAltitude?: number;
  mysteryCrateActive?: boolean;
  litterCount: number;
  currentPlace: CityPlaceId;
  currentDistrictId?: DistrictId;
  workerStatus: Record<StaffId, string>;
  citySim?: CitySimSnapshot;
  perf?: WorldPerfMetrics;
  worldEditor?: WorldEditorUiSnapshot;
}

export type CustomHairStyle = 'short' | 'spiky' | 'bun' | 'long' | 'slick' | 'buzz';
export type CustomHatId = 'none' | 'cap' | 'crown' | 'top_hat' | 'headphones' | 'hard_hat' | 'antennae';
export type CustomFaceId = 'normal' | 'sunglasses' | 'glasses' | 'blush';
export type CustomHeldId = 'none' | 'mic' | 'trophy' | 'guitar' | 'wand' | 'coffee';

export interface PlayerAvatarConfig {
  displayName: string;
  bodyStyle: 'voxel' | 'chibi';
  skinHex: string;
  hairStyle: CustomHairStyle;
  hairHex: string;
  shirtHex: string;
  pantsHex: string;
  shoesHex: string;
  hat: CustomHatId;
  face: CustomFaceId;
  held: CustomHeldId;
}

export interface PersistedShopState {
  cashCents: number;
  gems: number;
  lifetimeEarnedCents: number;
  totalSpentCents: number;
  tipJarCents: number;
  cityIncomeBankCents: number;
  served: number;
  vipsServed: number;
  litterCleaned: number;
  marketRuns: number;
  leftCount: number;
  bag: number;
  restocks: number;
  jobsDone: number;
  contractsDone: number;
  streak: number;
  bestStreak: number;
  xp: number;
  level: number;
  cleanliness: number;
  boostEndsAt: number; // 2x earnings gem boost timer
  ownedUpgrades: UpgradeId[];
  ownedFinishes: CabinetFinishId[];
  ownedKiosks: CityPlaceId[];
  activeFinish: CabinetFinishId;
  playerArchetype: CharacterArchetype;
  lightingPreset: LightingPreset;
  musicEnabled: boolean;
  rushReadyAt: number;
  fountainReadyAt: number;
  cafeAdReadyAt: number;
  capsuleReadyAt: number;
  dailyDateKey: string;
  dailyStreak: number;
  dailyLoginClaimed: boolean;
  dailyQuests: DailyQuestItem[];
  claimedGoalIds: string[];
  jobReadyAt: Record<string, number>;
  history: HistoryEntry[];
  stockByCode: Record<SlotCode, number>;
  priceByCode: Record<SlotCode, number>;
  soldByCode: Record<SlotCode, number>;
  staffLevels: Record<StaffId, number>;
  staffEnabled: Record<StaffId, boolean>;
  contract: ActiveContract;
  soundEnabled: boolean;
  citySim?: PersistedCitySim;
  shopSettings?: PlayerShopSettings;
  customAvatar?: PlayerAvatarConfig;
}

export interface TelegramWebApp {
  version?: string;
  isVersionAtLeast?: (version: string) => boolean;
  ready: () => void;
  expand: () => void;
  disableVerticalSwipes?: () => void;
  setHeaderColor?: (color: string) => void;
  initDataUnsafe?: {
    user?: {
      first_name?: string;
      last_name?: string;
      username?: string;
    };
  };
  CloudStorage?: {
    setItem?: (key: string, value: string, cb?: (err: unknown, ok?: boolean) => void) => void;
    getItem?: (key: string, cb: (err: unknown, value?: string | null) => void) => void;
  };
  HapticFeedback?: {
    impactOccurred?: (style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft') => void;
    notificationOccurred?: (type: 'error' | 'success' | 'warning') => void;
  };
}

declare global {
  interface Window {
    Telegram?: {
      WebApp?: TelegramWebApp;
    };
  }
}
