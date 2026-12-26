export type SlotCode = 'A1' | 'B2' | 'C3' | 'D4';

export type CameraMode = 'first' | 'shop' | 'follow';

export type LightingPreset = 'day' | 'sunset' | 'night';

export type CityPlaceId = 'shop' | 'plaza' | 'market' | 'arcade' | 'cafe';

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
  | 'my_character';

export interface CharacterRosterItem {
  id: CharacterArchetype;
  name: string;
  role: string;
  homeLabel: string;
  accentHex: string;
  bodyHex: string;
  detailHex: string;
  group?: 'city' | 'voxel';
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
  | 'mystery_crate'
  | null;

export type DockTab = 'play' | 'myshop' | 'stock' | 'quests' | 'city' | 'crew' | 'chars' | 'upgrades' | 'history';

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
  | 'restaurant_worker'
  | 'chef'
  | 'police_officer'
  | 'doctor'
  | 'nurse'
  | 'construction_worker'
  | 'delivery_driver'
  | 'taxi_driver'
  | 'bus_driver'
  | 'teacher'
  | 'office_worker'
  | 'mechanic'
  | 'janitor'
  | 'security_guard'
  | 'unemployed';

export type BuildingKind = 'shop' | 'workplace' | 'service' | 'home' | 'transit';

export type BuildingId =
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

export interface BuildingDef {
  id: BuildingId;
  name: string;
  shortLabel: string;
  kind: BuildingKind;
  openHour: number;
  closeHour: number;
  is24h?: boolean;
  doorPos: [number, number];
  bodyPos: [number, number];
  size: [number, number, number];
  bodyColor: number;
  accentColor: number;
  signFg: string;
  signText: string;
  desiredStaff: number;
  facingYaw: number;
  hasKiosk?: CityPlaceId;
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
  activeInCity: boolean;
  insideBuilding: boolean;
  wantShopCode: SlotCode | null;
  stateTimer: number;
  shopCooldown: number;
  departAfterDay: number;
  routeWaypoints: [number, number][];
}

export interface BuildingLiveState {
  id: BuildingId;
  isOpen: boolean;
  assignedStaffCount: number;
  workingStaffCount: number;
  visitorCount: number;
}

export interface PopulationStats {
  currentPopulation: number;
  insideCityCount: number;
  atHomeCount: number;
  arrivedTotal: number;
  departedTotal: number;
  aliensActive: number;
}

export type SimSpeed = 0 | 1 | 2 | 4;

export interface CitySimEvent {
  id: string;
  timeLabel: string;
  text: string;
  kind: 'arrival' | 'departure' | 'shop_open' | 'shop_close' | 'alien' | 'shift';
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
  currentHomeId?: BuildingId | null;
  mysteryCrateActive?: boolean;
  litterCount: number;
  currentPlace: CityPlaceId;
  workerStatus: Record<StaffId, string>;
  citySim?: CitySimSnapshot;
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
