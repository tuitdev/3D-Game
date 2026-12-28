import {
  ALL_OCCUPATION_IDS,
  CITIZEN_FIRST_NAMES,
  CITIZEN_LAST_NAMES,
  CITY_BUILDINGS,
  CITY_OCCUPATIONS,
  CUSTOM_ROAD_LINKS,
  HOME_IDS,
  SHOP_IDS,
  WORKPLACE_IDS,
  formatGameTime,
  getBuildingDef,
  isHourInRange,
} from '../data/citySimulation';
import { SLOT_CODES } from '../data/inventory';
import {
  MIN_SPEND_BALANCE_CENTS,
  OCCUPATION_ECONOMY,
  OCCUPATION_TO_SMOOTH_ARCHETYPES,
  RANDOM_ECONOMIC_EVENTS,
  ensureCitizenEconomyFields,
  formatWholeDollars,
  getShopPurchaseCents,
  hashCitizenSeed,
  seededRangeInt,
} from '../data/economyConfig';
import { SMOOTH_ARCHETYPES } from '../three/smoothCharacters';
import { VOXEL_ARCHETYPES, VoxelArchetype } from '../three/voxelCharacters';
import {
  BuildingFinanceState,
  BuildingId,
  BuildingLiveState,
  CharacterArchetype,
  CitizenEconomySummary,
  CitizenInteractionResult,
  CitizenRecord,
  CitySimEvent,
  CitySimSnapshot,
  CustomRoadRecord,
  DistrictId,
  OccupationId,
  PersistedCitySim,
  PlayerRole,
  PlayerVehicleRecord,
  PopulationStats,
  SandboxConfig,
  ShopScheduleMode,
  SimSpeed,
  SlotCode,
} from '../types/vending';
import {
  AutonomousSocietyEngine,
  CITY_DYNAMIC_EVENTS,
  EconomyTuningConfig,
} from './autonomousSociety';
import { HybridSandboxEngine } from './hybridSandbox';
import { WorldEditorEngine } from './worldEditorEngine';
import { RelationshipEngine } from './relationshipEngine';

// Sidewalk Z & X highway lines across the 350m x 255m city grid
const SIDEWALK_Z_LANES = [11.4, 19.6, 30.2, 42.6, 51.4, 82.6, 91.4, 122.6, 131.4, 162.6, 171.4, 212.2, 242.6];
const SIDEWALK_X_LANES = [-169.2, -125.2, -81.2, -41.2, -19.2, 0.2, 19.6, 41.2, 81.2, 125.2, 169.2];

function nearestValue(v: number, arr: number[]): number {
  let best = arr[0];
  let bestD = Infinity;
  for (let i = 0; i < arr.length; i++) {
    const d = Math.abs(v - arr[i]);
    if (d < bestD) {
      bestD = d;
      best = arr[i];
    }
  }
  return best;
}

export function buildCityWaypoints(
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number
): [number, number][] {
  // Check if any player-constructed custom road offers a closer shortcut between endpoints
  if (CUSTOM_ROAD_LINKS.length > 0) {
    let bestCustom: [number, number][] | null = null;
    let bestCustomLen = Infinity;
    const directGridCost = Math.abs(toX - fromX) + Math.abs(toZ - fromZ);

    for (let i = 0; i < CUSTOM_ROAD_LINKS.length; i++) {
      const r = CUSTOM_ROAD_LINKS[i];
      const d1Start = Math.hypot(r.x1 - fromX, r.z1 - fromZ);
      const d2End = Math.hypot(r.x2 - toX, r.z2 - toZ);
      const fwdCost = d1Start + Math.hypot(r.x2 - r.x1, r.z2 - r.z1) + d2End;
      if (d1Start <= 34 && d2End <= 34 && fwdCost < directGridCost * 1.15 && fwdCost < bestCustomLen) {
        bestCustomLen = fwdCost;
        bestCustom = [
          [r.x1, r.z1],
          [r.x2, r.z2],
          [toX, toZ],
        ];
      }
      const d2Start = Math.hypot(r.x2 - fromX, r.z2 - fromZ);
      const d1End = Math.hypot(r.x1 - toX, r.z1 - toZ);
      const revCost = d2Start + Math.hypot(r.x2 - r.x1, r.z2 - r.z1) + d1End;
      if (d2Start <= 34 && d1End <= 34 && revCost < directGridCost * 1.15 && revCost < bestCustomLen) {
        bestCustomLen = revCost;
        bestCustom = [
          [r.x2, r.z2],
          [r.x1, r.z1],
          [toX, toZ],
        ];
      }
    }
    if (bestCustom) return bestCustom;
  }

  const fromLaneZ = nearestValue(fromZ, SIDEWALK_Z_LANES);
  const toLaneZ = nearestValue(toZ, SIDEWALK_Z_LANES);

  if (Math.abs(fromLaneZ - toLaneZ) < 0.6) {
    return [
      [fromX, fromLaneZ],
      [toX, toLaneZ],
      [toX, toZ],
    ];
  }

  let bestX = SIDEWALK_X_LANES[0];
  let bestCost = Infinity;
  for (let i = 0; i < SIDEWALK_X_LANES.length; i++) {
    const cx = SIDEWALK_X_LANES[i];
    // Avoid routing right through Vatican Basilica mass (z > 212 & |x| < 24)
    if (toZ > 208 && Math.abs(cx) < 22 && cx !== 0.2) continue;
    const cost = Math.abs(cx - fromX) + Math.abs(cx - toX);
    if (cost < bestCost) {
      bestCost = cost;
      bestX = cx;
    }
  }

  const pts: [number, number][] = [[fromX, fromLaneZ]];
  if (Math.abs(bestX - fromX) > 0.8) pts.push([bestX, fromLaneZ]);
  pts.push([bestX, toLaneZ]);
  if (Math.abs(toX - bestX) > 0.8) pts.push([toX, toLaneZ]);
  pts.push([toX, toZ]);
  return pts;
}

export interface SimCallbacks {
  onCitizenEnterVendingShop?: (citizen: CitizenRecord) => void;
  onAlienArrived?: (citizen: CitizenRecord) => void;
}

const DELIVERY_TARGETS: BuildingId[] = [
  'shop',
  'market',
  'cafe',
  'restaurant',
  'hospital',
  'school',
  'comm_001',
  'indu_001',
  'vat_post_office',
];

const PATROL_POINTS: [number, number][] = [
  [-12, 11.4],
  [0.2, 11.4],
  [15.6, 11.4],
  [41.2, 51.4],
  [-41.2, 51.4],
  [0.2, 171.4],
  [0.2, 192.0],
  [-81.2, 91.4],
  [81.2, 91.4],
];

const VATICAN_GUARD_POINTS: [number, number][] = [
  [-18, 171.4],
  [18, 171.4],
  [-8, 192.0],
  [8, 192.0],
  [0, 211.8],
];

const LANDMARK_TOUR_DESTS: BuildingId[] = [
  'vat_basilica',
  'vat_sistine',
  'vat_museums_main',
  'vat_colonnade_w',
  'vat_colonnade_e',
  'land_001',
  'hist_001',
  'recr_001',
  'shop',
  'market',
  'cafe',
  'arcade',
];

const TARGET_PERMANENT_POP = 152;
const TARGET_VISITORS = 14;

export class CitySimulation {
  public day = 1;
  public minuteOfDay = 7 * 60 + 30;
  public speed: SimSpeed = 1;
  public playerShopAlwaysOpen = false;
  public playerShopMode: ShopScheduleMode = 'auto';
  public playerShopOpenHour = 7;
  public playerShopCloseHour = 23;

  private nextCitizenSeq = 1;
  private countedArrivalIds = new Set<string>();
  private countedDepartureIds = new Set<string>();
  private arrivedTotal = 0;
  private departedTotal = 0;
  public citizens: CitizenRecord[] = [];
  private recentEvents: CitySimEvent[] = [];
  private prevOpenMap: Record<string, boolean> = {};
  private arrivalTimer = 26;
  private departureTimer = 54;
  private alienTimer = 78;
  private deliveryIdx = 0;
  private patrolIdx = 0;
  private guardIdx = 0;
  private smoothAssignIdx = 0;
  private businessFinances: Record<string, BuildingFinanceState> = {};
  private economyDay = 1;
  private dailyWagesPaidCents = 0;
  private dailySpendingCents = 0;
  private econEventTimer = 64;
  public readonly society: AutonomousSocietyEngine;
  public readonly hybrid: HybridSandboxEngine;
  public readonly worldEditor: WorldEditorEngine;
  public readonly social: RelationshipEngine;
  private activeVehicleCount = 16;
  private lastCheckedBuildingMinute = -1;
  private needsTimer = 0;
  private callbacks: SimCallbacks;

  constructor(saved?: PersistedCitySim, callbacks: SimCallbacks = {}) {
    this.callbacks = callbacks;
    this.society = new AutonomousSocietyEngine(saved?.society, saved?.day || 1);
    this.hybrid = new HybridSandboxEngine(saved?.hybrid, saved?.day || 1);
    this.worldEditor = new WorldEditorEngine(saved?.worldEditor);
    this.social = new RelationshipEngine(saved?.social);
    this.society.extraCirculationProvider = () => this.hybrid.getClosedLoopPoolCents();
    if (saved && saved.society && !saved.hybrid) {
      this.society.adjustBaseline(this.hybrid.getClosedLoopPoolCents());
    }
    if (saved && Array.isArray(saved.citizens) && saved.citizens.length > 0) {
      this.day = Math.max(1, saved.day || 1);
      this.minuteOfDay = Number.isFinite(saved.minuteOfDay) ? saved.minuteOfDay % 1440 : 450;
      this.playerShopAlwaysOpen = Boolean(saved.playerShopAlwaysOpen);
      this.playerShopMode =
        saved.playerShopMode === 'manual_open' || saved.playerShopMode === 'manual_close' || saved.playerShopMode === 'auto'
          ? saved.playerShopMode
          : saved.playerShopAlwaysOpen
          ? 'manual_open'
          : 'auto';
      this.playerShopOpenHour =
        typeof saved.playerShopOpenHour === 'number' && Number.isFinite(saved.playerShopOpenHour)
          ? Math.max(0, Math.min(23, Math.round(saved.playerShopOpenHour)))
          : 7;
      this.playerShopCloseHour =
        typeof saved.playerShopCloseHour === 'number' && Number.isFinite(saved.playerShopCloseHour)
          ? Math.max(1, Math.min(24, Math.round(saved.playerShopCloseHour)))
          : 23;
      this.nextCitizenSeq = Math.max(1, saved.nextCitizenSeq || saved.citizens.length + 1);
      this.countedArrivalIds = new Set(Array.isArray(saved.countedArrivalIds) ? saved.countedArrivalIds : []);
      this.countedDepartureIds = new Set(Array.isArray(saved.countedDepartureIds) ? saved.countedDepartureIds : []);
      this.arrivedTotal = this.countedArrivalIds.size;
      this.departedTotal = this.countedDepartureIds.size;
      this.businessFinances = saved.businessFinances ? { ...saved.businessFinances } : {};
      this.economyDay = saved.economyDayStats?.day ?? this.day;
      this.dailyWagesPaidCents = saved.economyDayStats?.wagesPaidCents ?? 0;
      this.dailySpendingCents = saved.economyDayStats?.spendingCents ?? 0;
      this.citizens = saved.citizens
        .filter((c) => !c.isAlien && c.activeInCity && !this.countedDepartureIds.has(c.id))
        .map((c) =>
          ensureCitizenEconomyFields(
            {
              ...c,
              routeWaypoints: Array.isArray(c.routeWaypoints) ? c.routeWaypoints : [],
            },
            this.day
          )
        );

      // Upgrade saved cities with < 140 citizens cleanly without wiping progress
      if (this.citizens.length < 140) {
        this.topUpScaledPopulation();
      }
      this.ensureAllSmoothCharactersRepresented();
      this.ensureBusinessFinances();
      for (let i = 0; i < this.citizens.length; i++) {
        this.society.ensureCitizenSocietyFields(this.citizens[i], this.day);
      }

      for (const b of CITY_BUILDINGS) {
        this.prevOpenMap[b.id] = this.isBuildingOpen(b.id);
      }
      this.society.buildSnapshot(this.day, this.citizens, this.businessFinances, this.activeVehicleCount);
    } else {
      this.seedInitialCity();
    }
    this.social.initializeDefaultSocialEcosystem(this.citizens, this.day);
  }

  private ensureBusinessFinances(): void {
    for (let i = 0; i < CITY_BUILDINGS.length; i++) {
      const b = CITY_BUILDINGS[i];
      if (b.kind === 'home') continue;
      if (!this.businessFinances[b.id]) {
        const seed = hashCitizenSeed(b.id);
        this.businessFinances[b.id] = {
          treasuryCents: seededRangeInt(seed, 450000, 1850000),
          dailyRevenueCents: 0,
          dailyWagesPaidCents: 0,
          customersServedToday: 0,
        };
      }
    }
    this.society.ensureBusinessFields(this.businessFinances, this.day);
  }

  private ensureAllSmoothCharactersRepresented(): void {
    const present = new Set<string>(this.citizens.map((c) => c.archetype));
    const missing = SMOOTH_ARCHETYPES.filter((id) => !present.has(id));
    if (missing.length === 0) return;

    // Assign missing smooth models to existing citizens so population stays balanced
    let replaceCursor = 0;
    for (let i = 0; i < missing.length; i++) {
      const arch = missing[i];
      let replaced = false;
      while (replaceCursor < this.citizens.length) {
        const c = this.citizens[replaceCursor++];
        if (c.isAlien) continue;
        if (c.archetype.startsWith('smooth_') || c.archetype === 'alien') continue;
        // Preserve some classic/voxel archetypes by only replacing basic duplicates
        if (c.archetype === 'customer' || c.archetype === 'worker' || c.archetype === 'office_worker' as string || c.archetype === 'tourist' || c.archetype === 'student' || replaceCursor > this.citizens.length - 60) {
          c.archetype = arch;
          c.isVip = c.isVip || arch === 'smooth_pop_idol' || arch === 'smooth_astronaut' || arch === 'smooth_race_driver';
          replaced = true;
          break;
        }
      }
      if (!replaced) {
        const homeId = HOME_IDS[i % HOME_IDS.length];
        const wpId = WORKPLACE_IDS.length > 0 ? WORKPLACE_IDS[(i * 5) % WORKPLACE_IDS.length] : null;
        const citizen = this.createCitizen('office_worker', homeId, false, false, arch, wpId, false);
        this.citizens.push(citizen);
      }
    }
  }

  private pickSmoothArchetypeForOccupation(occ: OccupationId): CharacterArchetype {
    // First cycle through every smooth character at least once
    if (this.smoothAssignIdx < SMOOTH_ARCHETYPES.length) {
      return SMOOTH_ARCHETYPES[this.smoothAssignIdx++];
    }
    const pool = OCCUPATION_TO_SMOOTH_ARCHETYPES[occ];
    if (pool && pool.length > 0) {
      return pool[this.smoothAssignIdx++ % pool.length];
    }
    return SMOOTH_ARCHETYPES[this.smoothAssignIdx++ % SMOOTH_ARCHETYPES.length];
  }

  private pushEvent(kind: CitySimEvent['kind'], text: string): void {
    this.recentEvents.unshift({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timeLabel: `D${this.day} ${formatGameTime(this.minuteOfDay)}`,
      text,
      kind,
    });
    if (this.recentEvents.length > 18) this.recentEvents.length = 18;
  }

  private makeName(seq: number): string {
    const fn = CITIZEN_FIRST_NAMES[(seq * 5) % CITIZEN_FIRST_NAMES.length];
    const ln = CITIZEN_LAST_NAMES[(seq * 7 + 3) % CITIZEN_LAST_NAMES.length];
    return `${fn} ${ln}`;
  }

  private createCitizen(
    occupation: OccupationId,
    homeId: BuildingId,
    startAtHome: boolean,
    isArrival: boolean,
    archetypeOverride?: CharacterArchetype,
    workplaceOverride?: BuildingId | null,
    isVisitor = false
  ): CitizenRecord {
    const seq = this.nextCitizenSeq++;
    const id = `cit-${String(seq).padStart(3, '0')}`;
    const def = CITY_OCCUPATIONS[occupation];
    const home = getBuildingDef(homeId);
    const transit = getBuildingDef('busstop');
    const workplaceId = workplaceOverride !== undefined ? workplaceOverride : def.workplaceId;
    const startX = isArrival ? transit.doorPos[0] : home.doorPos[0] + ((seq % 3) - 1) * 0.45;
    const startZ = isArrival ? transit.doorPos[1] : home.doorPos[1];
    const archetype = archetypeOverride ?? def.archetype;

    const record: CitizenRecord = {
      id,
      name: this.makeName(seq),
      archetype,
      occupation,
      homeId: isVisitor ? null : homeId,
      workplaceId: isVisitor ? null : workplaceId,
      shiftStartHour: def.shiftStartHour,
      shiftEndHour: def.shiftEndHour,
      state: isArrival ? 'arriving_city' : startAtHome ? 'at_home' : 'commuting_to_work',
      targetBuildingId: isArrival ? (isVisitor ? 'vat_basilica' : homeId) : workplaceId,
      activityLabel: isArrival
        ? isVisitor
          ? 'Visiting CoinDrop & Vatican City'
          : 'Arriving at Transit Hub'
        : startAtHome
        ? `Resting at ${home.shortLabel}`
        : `Heading to work`,
      x: startX,
      z: startZ,
      speed: 2.35 + (seq % 5) * 0.25,
      isAlien: false,
      isVip:
        archetype === 'pop_idol' ||
        archetype === 'astronaut' ||
        archetype === 'magician' ||
        archetype === 'smooth_pop_idol' ||
        archetype === 'smooth_astronaut' ||
        archetype === 'smooth_race_driver' ||
        (occupation === 'manager' && seq % 2 === 0),
      isVisitor,
      activeInCity: true,
      insideBuilding: !isArrival && startAtHome,
      wantShopCode: null,
      stateTimer: 1 + (seq % 5),
      shopCooldown: 8 + (seq % 12) * 2.5,
      departAfterDay: this.day + 2 + (seq % 5),
      routeWaypoints: isArrival
        ? buildCityWaypoints(
            startX,
            startZ,
            isVisitor ? 0 : home.doorPos[0],
            isVisitor ? 192 : home.doorPos[1]
          )
        : [],
      isBusinessOwner: occupation === 'shopkeeper' || (occupation === 'manager' && seq % 3 === 0),
      ownedBusinessId: occupation === 'shopkeeper' || (occupation === 'manager' && seq % 3 === 0) ? workplaceId : null,
    };
    ensureCitizenEconomyFields(record, this.day);
    this.society.ensureCitizenSocietyFields(record, this.day);

    if (isArrival && !this.countedArrivalIds.has(id)) {
      this.countedArrivalIds.add(id);
      this.arrivedTotal = this.countedArrivalIds.size;
      this.pushEvent('arrival', `${record.name} (${isVisitor ? 'Tourist' : def.shortTitle}) arrived in the city`);
    }

    return record;
  }

  private topUpScaledPopulation(): void {
    const hour = this.minuteOfDay / 60;
    const needed = Math.max(0, TARGET_PERMANENT_POP - this.citizens.filter((c) => !c.isVisitor && !c.isAlien).length);
    const workOccs = ALL_OCCUPATION_IDS.filter((o) => o !== 'unemployed');

    for (let i = 0; i < needed; i++) {
      const occ = workOccs[i % workOccs.length];
      const homeId = HOME_IDS[i % HOME_IDS.length];
      const customWorkplace =
        WORKPLACE_IDS.length > 0 && i % 3 !== 0 ? WORKPLACE_IDS[(i * 7) % WORKPLACE_IDS.length] : CITY_OCCUPATIONS[occ].workplaceId;
      // Showcase all 54 smooth characters plus HD Voxel and classic city residents
      let archOverride: CharacterArchetype | undefined;
      if (this.smoothAssignIdx < SMOOTH_ARCHETYPES.length) {
        archOverride = this.pickSmoothArchetypeForOccupation(occ);
      } else if (i % 4 === 0) {
        archOverride = VOXEL_ARCHETYPES[i % VOXEL_ARCHETYPES.length];
      } else if (i % 2 === 0) {
        archOverride = this.pickSmoothArchetypeForOccupation(occ);
      }
      const c = this.createCitizen(occ, homeId, true, false, archOverride, customWorkplace, false);

      if (c.workplaceId && isHourInRange(hour, c.shiftStartHour, c.shiftEndHour)) {
        const wp = getBuildingDef(c.workplaceId);
        // Distribute initial active commuters partway through the avenues or working at sites!
        if (i % 2 === 0) {
          c.state = c.occupation === 'police_officer' || c.occupation === 'swiss_guard' ? 'patrolling' : 'working';
          c.x = wp.doorPos[0];
          c.z = wp.doorPos[1];
          c.insideBuilding =
            c.occupation !== 'police_officer' &&
            c.occupation !== 'swiss_guard' &&
            c.occupation !== 'delivery_driver' &&
            c.occupation !== 'construction_worker';
          c.targetBuildingId = c.workplaceId;
          c.activityLabel = `${CITY_OCCUPATIONS[occ].activityLabel} · ${wp.shortLabel}`;
        } else {
          c.state = 'commuting_to_work';
          c.insideBuilding = false;
          c.targetBuildingId = c.workplaceId;
          c.activityLabel = `Commuting to ${wp.shortLabel}`;
          c.routeWaypoints = buildCityWaypoints(c.x, c.z, wp.doorPos[0], wp.doorPos[1]);
        }
      }
      this.citizens.push(c);
    }

    // Seed Visitors / Tourists around Vatican Square & City Plazas
    const existingVisitors = this.citizens.filter((c) => c.isVisitor).length;
    for (let v = existingVisitors; v < TARGET_VISITORS; v++) {
      const targetId = LANDMARK_TOUR_DESTS[v % LANDMARK_TOUR_DESTS.length];
      const dest = getBuildingDef(targetId);
      const guest = this.createCitizen('unemployed', HOME_IDS[0], false, false, 'tourist', null, true);
      guest.state = 'visiting_shop';
      guest.targetBuildingId = targetId;
      guest.insideBuilding = false;
      guest.x = dest.doorPos[0] + ((v % 3) - 1) * 2.2;
      guest.z = dest.doorPos[1] - 2.0;
      guest.activityLabel = `Touring ${dest.shortLabel}`;
      guest.routeWaypoints = buildCityWaypoints(guest.x, guest.z, dest.doorPos[0], dest.doorPos[1]);
      this.citizens.push(guest);
    }
  }

  private seedInitialCity(): void {
    this.day = 1;
    this.minuteOfDay = 7 * 60 + 30;
    this.nextCitizenSeq = 1;
    this.countedArrivalIds.clear();
    this.countedDepartureIds.clear();
    this.arrivedTotal = 0;
    this.departedTotal = 0;
    this.citizens = [];

    const hour = this.minuteOfDay / 60;
    const voxelCast: Partial<Record<number, CharacterArchetype>> = {
      3: 'tv_chef',
      4: 'action_hero',
      8: 'race_driver',
      11: 'chess_champion',
      12: 'fashion_designer',
      15: 'standup_comic',
      16: 'pop_idol',
      17: 'rock_guitarist',
      18: 'film_director',
      19: 'influencer',
    };

    const initialCoreOccs: OccupationId[] = [
      'shopkeeper', 'cashier', 'restaurant_worker', 'chef', 'police_officer',
      'doctor', 'nurse', 'construction_worker', 'delivery_driver', 'taxi_driver',
      'bus_driver', 'teacher', 'office_worker', 'mechanic', 'janitor',
      'security_guard', 'swiss_guard', 'museum_guide', 'accountant', 'bartender',
    ];

    initialCoreOccs.forEach((occ, idx) => {
      const homeId = HOME_IDS[idx % HOME_IDS.length];
      const citizen = this.createCitizen(occ, homeId, true, false, voxelCast[idx]);
      if (citizen.workplaceId && isHourInRange(hour, citizen.shiftStartHour, citizen.shiftEndHour)) {
        const wp = getBuildingDef(citizen.workplaceId);
        citizen.state = 'commuting_to_work';
        citizen.insideBuilding = false;
        citizen.targetBuildingId = citizen.workplaceId;
        citizen.activityLabel = `Commuting to ${wp.shortLabel}`;
        citizen.routeWaypoints = buildCityWaypoints(citizen.x, citizen.z, wp.doorPos[0], wp.doorPos[1]);
      } else {
        citizen.insideBuilding = true;
      }
      this.citizens.push(citizen);
    });

    this.topUpScaledPopulation();
    this.ensureAllSmoothCharactersRepresented();
    this.ensureBusinessFinances();

    for (const b of CITY_BUILDINGS) {
      this.prevOpenMap[b.id] = this.isBuildingOpen(b.id);
    }
    this.society.buildSnapshot(this.day, this.citizens, this.businessFinances, this.activeVehicleCount);
    this.pushEvent('shop_open', 'Morning rush across 10 districts! All 54 smooth & city residents active.');
  }

  public isBuildingOpen(id: BuildingId): boolean {
    if (id === 'shop') {
      if (this.playerShopMode === 'manual_open' || this.playerShopAlwaysOpen) return true;
      if (this.playerShopMode === 'manual_close') return false;
      return isHourInRange(this.minuteOfDay / 60, this.playerShopOpenHour, this.playerShopCloseHour);
    }
    if (this.businessFinances[id]?.closedForBusiness) return false;
    const b = getBuildingDef(id);
    if (b.is24h || (b.openHour === 0 && b.closeHour >= 24)) return true;
    return isHourInRange(this.minuteOfDay / 60, b.openHour, b.closeHour);
  }

  public setSpeed(speed: SimSpeed): void {
    this.speed = speed;
  }

  public setPlayerShopAlwaysOpen(alwaysOpen: boolean): void {
    this.setPlayerShopSchedule(alwaysOpen ? 'manual_open' : 'auto', this.playerShopOpenHour, this.playerShopCloseHour);
  }

  public setPlayerShopSchedule(mode: ShopScheduleMode, openHour: number, closeHour: number): void {
    this.playerShopMode = mode;
    this.playerShopAlwaysOpen = mode === 'manual_open';
    this.playerShopOpenHour = Math.max(0, Math.min(23, Math.round(openHour)));
    this.playerShopCloseHour = Math.max(1, Math.min(24, Math.round(closeHour)));
    const nowOpen = this.isBuildingOpen('shop');
    const wasOpen = this.prevOpenMap.shop;
    if (nowOpen !== wasOpen) {
      this.prevOpenMap.shop = nowOpen;
      this.pushEvent(
        nowOpen ? 'shop_open' : 'shop_close',
        nowOpen
          ? `CoinDrop Shop is now OPEN${mode === 'manual_open' ? ' (Manual)' : ''}`
          : `CoinDrop Shop CLOSED${mode === 'manual_close' ? ' (Manual)' : ''}`
      );
    }
  }

  public spawnVoxelVisitor(archetype: VoxelArchetype | CharacterArchetype): CitizenRecord {
    const homeId = HOME_IDS[Math.floor(Math.random() * HOME_IDS.length)];
    const citizen = this.createCitizen('unemployed', homeId, false, true, archetype, null, true);
    this.citizens.push(citizen);
    if (this.isBuildingOpen('shop')) {
      this.sendToShop(citizen, 'shop');
    }
    return citizen;
  }

  public getCitizenById(id: string): CitizenRecord | null {
    return this.citizens.find((c) => c.id === id) ?? null;
  }

  public canCitizenAfford(citizenId: string, amountCents: number): boolean {
    const c = this.citizens.find((it) => it.id === citizenId);
    if (!c) return true;
    if (c.isAlien) return true;
    ensureCitizenEconomyFields(c, this.day);
    return (c.balanceCents ?? 0) >= amountCents;
  }

  public chargeCitizenForVending(citizenId: string, amountCents: number): boolean {
    const c = this.citizens.find((it) => it.id === citizenId);
    if (!c) return true;
    if (c.isAlien) {
      c.economyNote = 'Paid with cosmic credit';
      return true;
    }
    ensureCitizenEconomyFields(c, this.day);
    this.society.ensureCitizenSocietyFields(c, this.day);
    const res = this.society.recordPurchase(c, 'shop', amountCents, this.businessFinances);
    if (!res.ok) {
      c.economyNote = `Insufficient funds for ${formatWholeDollars(amountCents)}`;
      return false;
    }
    c.economyNote = `Bought vending snack (${formatWholeDollars(res.chargedCents)})`;
    this.dailySpendingCents += res.chargedCents;
    return true;
  }

  private rollNewDayEconomy(): void {
    // Run society fiscal roll BEFORE clearing daily counters
    this.society.rollNewDay(
      this.day,
      this.citizens,
      this.businessFinances,
      (text, kind) => this.pushEvent(kind, text),
      this.hybrid.ownedPropertyIds.length,
      (rentCents) => this.hybrid.onPlayerRentShare(rentCents, this.day)
    );
    this.hybrid.rollNewDay(
      this.day,
      this.businessFinances,
      this.society,
      (text, kind) => this.pushEvent(kind, text)
    );
    this.economyDay = this.day;
    this.dailyWagesPaidCents = 0;
    this.dailySpendingCents = 0;
    for (const k of Object.keys(this.businessFinances)) {
      const bf = this.businessFinances[k];
      bf.dailyRevenueCents = 0;
      bf.dailyWagesPaidCents = 0;
      bf.customersServedToday = 0;
    }
    for (let i = 0; i < this.citizens.length; i++) {
      const c = this.citizens[i];
      if (!c.activeInCity || c.isAlien) continue;
      ensureCitizenEconomyFields(c, this.day);
      this.society.ensureCitizenSocietyFields(c, this.day);
      c.dailyIncomeCents = 0;
      c.dailyExpenseCents = 0;
    }
  }

  private applyWorkPayroll(c: CitizenRecord): void {
    if (c.isAlien || c.lastPayDay === this.day) return;
    ensureCitizenEconomyFields(c, this.day);
    this.society.ensureCitizenSocietyFields(c, this.day);
    const cfg = OCCUPATION_ECONOMY[c.occupation] ?? OCCUPATION_ECONOMY.office_worker;
    let gross = c.dailySalaryCents ?? cfg.dailyWageCents;
    if (c.isBusinessOwner && cfg.businessOwnerShareCents) {
      gross += cfg.businessOwnerShareCents;
    }
    const { netCents, taxCents } = this.society.recordPayroll(c, gross, this.businessFinances);
    c.balanceCents = (c.balanceCents ?? 0) + netCents;
    c.dailyIncomeCents = (c.dailyIncomeCents ?? 0) + netCents;
    c.lifetimeEarnedCents = (c.lifetimeEarnedCents ?? 0) + netCents;
    c.lastPayDay = this.day;
    c.economyNote = c.isBusinessOwner
      ? `Salary & share (+${formatWholeDollars(netCents)}, tax ${formatWholeDollars(taxCents)})`
      : `Paid shift wage (+${formatWholeDollars(netCents)}, tax ${formatWholeDollars(taxCents)})`;
    this.dailyWagesPaidCents += netCents;
  }

  private applyDailyLivingExpense(c: CitizenRecord): void {
    if (c.isAlien || c.lastExpenseDay === this.day) return;
    ensureCitizenEconomyFields(c, this.day);
    this.society.ensureCitizenSocietyFields(c, this.day);
    const cfg = OCCUPATION_ECONOMY[c.occupation] ?? OCCUPATION_ECONOMY.office_worker;
    const cost = Math.round(cfg.dailyExpenseCents * this.society.tuning.householdExpenseMultiplier);
    const actual = this.society.recordLivingExpense(c, cost, this.businessFinances);
    c.lastExpenseDay = this.day;
    c.economyNote = `Paid daily living costs (-${formatWholeDollars(actual)})`;
    this.dailySpendingCents += actual;
    if (c.needs) {
      c.needs.hunger = Math.min(100, c.needs.hunger + 18);
    }
  }

  private chargeCitizenAtCityShop(c: CitizenRecord, shopId: BuildingId): boolean {
    if (c.isAlien) return true;
    ensureCitizenEconomyFields(c, this.day);
    this.society.ensureCitizenSocietyFields(c, this.day);
    const seed = hashCitizenSeed(`${c.id}-${this.day}-${Math.floor(this.minuteOfDay)}`);
    const baseCost = getShopPurchaseCents(shopId, seed);
    if ((c.balanceCents ?? 0) < baseCost + MIN_SPEND_BALANCE_CENTS) {
      c.economyNote = `Saving cash · skipped ${getBuildingDef(shopId).shortLabel}`;
      return false;
    }
    const res = this.society.recordPurchase(c, shopId, baseCost, this.businessFinances);
    if (!res.ok) {
      c.economyNote = `Insufficient cash at ${getBuildingDef(shopId).shortLabel}`;
      return false;
    }
    c.economyNote = `Spent ${formatWholeDollars(res.chargedCents)} at ${getBuildingDef(shopId).shortLabel}`;
    this.dailySpendingCents += res.chargedCents;
    return true;
  }

  private triggerRandomEconomicEvent(): void {
    const eligible = this.citizens.filter((c) => !c.isAlien && c.activeInCity);
    if (eligible.length === 0) return;
    const c = eligible[Math.floor(Math.random() * eligible.length)];
    ensureCitizenEconomyFields(c, this.day);
    const ev = RANDOM_ECONOMIC_EVENTS[Math.floor(Math.random() * RANDOM_ECONOMIC_EVENTS.length)];
    const raw = seededRangeInt(
      hashCitizenSeed(`${c.id}-${this.day}-${this.minuteOfDay}`),
      ev.deltaMinCents,
      ev.deltaMaxCents
    );
    const delta = Math.round(raw / 100) * 100;
    if (ev.isPositive) {
      // Closed-loop bonus funded from employer treasury or municipal grant reserve
      const srcBiz = c.workplaceId ? this.businessFinances[c.workplaceId] : undefined;
      let funded = 0;
      if (srcBiz && srcBiz.treasuryCents >= delta) {
        srcBiz.treasuryCents -= delta;
        funded = delta;
      } else if (this.society.government.treasuryCents >= delta) {
        this.society.government.treasuryCents -= delta;
        funded = delta;
      }
      if (funded <= 0) return;
      c.balanceCents = (c.balanceCents ?? 0) + funded;
      c.dailyIncomeCents = (c.dailyIncomeCents ?? 0) + funded;
      c.lifetimeEarnedCents = (c.lifetimeEarnedCents ?? 0) + funded;
      c.economyNote = `${ev.title} (+${formatWholeDollars(funded)})`;
      this.pushEvent('economy', `${c.name}: ${ev.title} (+${formatWholeDollars(funded)})`);
    } else {
      // Closed-loop expense routed to local service business or municipal treasury
      const actual = Math.min(delta, Math.max(0, c.balanceCents ?? 0));
      if (actual <= 0) return;
      c.balanceCents = (c.balanceCents ?? 0) - actual;
      c.dailyExpenseCents = (c.dailyExpenseCents ?? 0) + actual;
      c.lifetimeSpentCents = (c.lifetimeSpentCents ?? 0) + actual;
      const recipient = this.businessFinances.hospital ?? this.businessFinances.garage;
      if (recipient) {
        recipient.treasuryCents += actual;
        recipient.dailyRevenueCents += actual;
      } else {
        this.society.government.treasuryCents += actual;
      }
      c.economyNote = `${ev.title} (-${formatWholeDollars(actual)})`;
      this.pushEvent('economy', `${c.name}: ${ev.title} (-${formatWholeDollars(actual)})`);
    }
  }

  public spawnAlienArrival(): CitizenRecord {
    const seq = this.nextCitizenSeq++;
    const alien: CitizenRecord = {
      id: `alien-${seq}`,
      name: `Zorp-${seq}`,
      archetype: 'alien',
      occupation: 'unemployed',
      homeId: null,
      workplaceId: null,
      shiftStartHour: 0,
      shiftEndHour: 0,
      state: 'alien_visiting',
      targetBuildingId: this.isBuildingOpen('shop') ? 'shop' : 'arcade',
      activityLabel: 'Arrived via UFO portal',
      x: 15.6,
      z: 9.8,
      speed: 2.8,
      isAlien: true,
      isVip: false,
      isVisitor: true,
      activeInCity: true,
      insideBuilding: false,
      wantShopCode: SLOT_CODES[Math.floor(Math.random() * SLOT_CODES.length)],
      stateTimer: 16,
      shopCooldown: 0,
      departAfterDay: 9999,
      routeWaypoints: buildCityWaypoints(15.6, 9.8, 0.2, 8.8),
      balanceCents: 0,
      dailyIncomeCents: 0,
      dailyExpenseCents: 0,
      lifetimeEarnedCents: 0,
      lifetimeSpentCents: 0,
    };
    this.citizens.push(alien);
    this.pushEvent('alien', `${alien.name} beamed down via UFO portal!`);
    this.callbacks.onAlienArrived?.(alien);
    return alien;
  }

  public finishVendingVisit(citizenId: string): void {
    const c = this.citizens.find((it) => it.id === citizenId);
    if (!c) return;
    if (c.isAlien) {
      c.state = 'alien_visiting';
      c.activityLabel = 'Returning to UFO portal';
      c.insideBuilding = false;
      c.routeWaypoints = buildCityWaypoints(0.2, 8.8, 15.6, 9.8);
      c.stateTimer = 2.0;
      c.targetBuildingId = null;
      return;
    }
    if (c.isVisitor || !c.homeId) {
      const dest = getBuildingDef(LANDMARK_TOUR_DESTS[Math.floor(Math.random() * LANDMARK_TOUR_DESTS.length)]);
      c.state = 'visiting_shop';
      c.targetBuildingId = dest.id;
      c.insideBuilding = false;
      c.wantShopCode = null;
      c.activityLabel = `Touring ${dest.shortLabel}`;
      c.routeWaypoints = buildCityWaypoints(c.x, c.z, dest.doorPos[0], dest.doorPos[1]);
      return;
    }
    this.sendHome(c, 'Returning home from shop');
  }

  public inviteShoppersToVending(count: number): number {
    if (!this.isBuildingOpen('shop')) return 0;
    const candidates = this.citizens.filter(
      (c) =>
        !c.isAlien &&
        c.activeInCity &&
        c.state !== 'leaving_city' &&
        c.state !== 'arriving_city' &&
        c.state !== 'shopping_vending' &&
        (c.state === 'at_home' || c.occupation === 'unemployed' || c.isVisitor)
    );
    let invited = 0;
    for (const c of candidates) {
      if (invited >= count) break;
      this.sendToShop(c, 'shop');
      invited += 1;
    }
    return invited;
  }

  private sendHome(c: CitizenRecord, label?: string): void {
    if (!c.homeId) {
      this.sendToShop(c, LANDMARK_TOUR_DESTS[Math.floor(Math.random() * LANDMARK_TOUR_DESTS.length)]);
      return;
    }
    const home = getBuildingDef(c.homeId);
    c.state = 'returning_home';
    c.targetBuildingId = c.homeId;
    c.insideBuilding = false;
    c.wantShopCode = null;
    c.activityLabel = label ?? `Walking home to ${home.shortLabel}`;
    c.routeWaypoints = buildCityWaypoints(c.x, c.z, home.doorPos[0], home.doorPos[1]);
  }

  private sendToWork(c: CitizenRecord): void {
    if (!c.workplaceId) return;
    const wp = getBuildingDef(c.workplaceId);
    c.state = 'commuting_to_work';
    c.targetBuildingId = c.workplaceId;
    c.insideBuilding = false;
    c.wantShopCode = null;
    c.activityLabel = `Commuting to ${wp.shortLabel}`;
    c.routeWaypoints = buildCityWaypoints(c.x, c.z, wp.doorPos[0], wp.doorPos[1]);
  }

  private sendToShop(c: CitizenRecord, shopId: BuildingId): void {
    const shop = getBuildingDef(shopId);
    c.state = shopId === 'shop' ? 'shopping_vending' : 'visiting_shop';
    c.targetBuildingId = shopId;
    c.insideBuilding = false;
    c.wantShopCode = shopId === 'shop' ? SLOT_CODES[Math.floor(Math.random() * SLOT_CODES.length)] : null;
    c.activityLabel = shopId === 'shop' ? 'Heading to CoinDrop Vending' : `Visiting ${shop.shortLabel}`;
    c.routeWaypoints = buildCityWaypoints(c.x, c.z, shop.doorPos[0], shop.doorPos[1]);
  }

  private pickRandomOpenShop(): BuildingId | null {
    const open = SHOP_IDS.filter((id) => this.isBuildingOpen(id));
    if (open.length === 0) return null;
    if (open.includes('shop') && Math.random() < 0.14) return 'shop';
    if (Math.random() < 0.25) {
      return LANDMARK_TOUR_DESTS[Math.floor(Math.random() * LANDMARK_TOUR_DESTS.length)];
    }
    return open[Math.floor(Math.random() * open.length)];
  }

  private advanceAlongRoute(c: CitizenRecord, dt: number): boolean {
    if (c.routeWaypoints.length === 0) return true;
    const [tx, tz] = c.routeWaypoints[0];
    const dx = tx - c.x;
    const dz = tz - c.z;
    const dist = Math.hypot(dx, dz);
    if (dist <= 0.18) {
      c.x = tx;
      c.z = tz;
      c.routeWaypoints.shift();
      return c.routeWaypoints.length === 0;
    }
    const step = Math.min(dist, c.speed * dt);
    c.x += (dx / dist) * step;
    c.z += (dz / dist) * step;
    return false;
  }

  public getPopulationStats(): PopulationStats {
    let permanentResidents = 0;
    let visitorsCount = 0;
    let insideCityCount = 0;
    let atHomeCount = 0;
    let atWorkCount = 0;
    let shoppingCount = 0;
    let travelingCount = 0;
    let aliensActive = 0;

    for (let i = 0; i < this.citizens.length; i++) {
      const c = this.citizens[i];
      if (c.isAlien) {
        if (c.activeInCity) aliensActive += 1;
        continue;
      }
      if (!c.activeInCity) continue;

      if (c.isVisitor) visitorsCount += 1;
      else permanentResidents += 1;

      if (c.state === 'at_home' || c.state === 'sleeping') {
        atHomeCount += 1;
      } else {
        insideCityCount += 1;
        if (c.state === 'working' || c.state === 'patrolling') atWorkCount += 1;
        else if (c.state === 'visiting_shop' || c.state === 'shopping_vending') shoppingCount += 1;
        else travelingCount += 1;
      }
    }

    return {
      currentPopulation: permanentResidents + visitorsCount,
      permanentResidents,
      visitorsCount,
      insideCityCount,
      atHomeCount,
      atWorkCount,
      shoppingCount,
      travelingCount,
      arrivedTotal: this.arrivedTotal,
      departedTotal: this.departedTotal,
      aliensActive,
    };
  }

  private handleArrivalEvent(): void {
    const humans = this.citizens.filter((c) => !c.isAlien && c.activeInCity);
    if (humans.length >= 186) return;
    const isVisitor = Math.random() < 0.35;
    const occ = isVisitor
      ? 'unemployed'
      : ALL_OCCUPATION_IDS[Math.floor(Math.random() * ALL_OCCUPATION_IDS.length)];
    const homeId = HOME_IDS[Math.floor(Math.random() * HOME_IDS.length)];
    const useVoxel = Math.random() < 0.45;
    const archOverride = useVoxel
      ? VOXEL_ARCHETYPES[Math.floor(Math.random() * VOXEL_ARCHETYPES.length)]
      : undefined;
    const newcomer = this.createCitizen(occ, homeId, false, true, archOverride, undefined, isVisitor);
    this.society.adjustBaseline(newcomer.balanceCents ?? 0);
    this.citizens.push(newcomer);
  }

  private handleDepartureEvent(): void {
    const humans = this.citizens.filter(
      (c) => !c.isAlien && c.activeInCity && c.state !== 'leaving_city' && c.state !== 'arriving_city' && c.state !== 'shopping_vending'
    );
    if (humans.length <= 155) return;
    const candidate = humans.find((c) => this.day >= c.departAfterDay) ?? humans[humans.length - 1];
    if (!candidate) return;
    const transit = getBuildingDef('busstop');
    candidate.state = 'leaving_city';
    candidate.targetBuildingId = 'busstop';
    candidate.insideBuilding = false;
    candidate.activityLabel = 'Leaving city via Transit Hub';
    candidate.routeWaypoints = buildCityWaypoints(candidate.x, candidate.z, transit.doorPos[0], transit.doorPos[1]);
  }

  public tick(realDt: number): void {
    if (this.speed === 0) return;
    const dt = Math.min(0.05, Math.max(0.001, realDt));
    const totalSimDt = dt * this.speed;
    // Sub-step cleanly at high simulation speeds (5x/10x/50x) to prevent skipping day boundaries or duplicate payouts
    const substeps = Math.max(1, Math.min(16, Math.ceil(totalSimDt / 0.16)));
    const stepDt = totalSimDt / substeps;
    for (let s = 0; s < substeps; s++) {
      this.tickSubstep(stepDt);
    }
  }

  private tickSubstep(simDt: number): void {
    if (!Number.isFinite(simDt) || simDt <= 0) return;

    this.minuteOfDay += simDt * 10;
    while (this.minuteOfDay >= 1440) {
      this.minuteOfDay -= 1440;
      this.day += 1;
      this.rollNewDayEconomy();
    }
    const hour = this.minuteOfDay / 60;

    // Update citizen needs throttled to 1s intervals to eliminate per-substep loop overhead
    this.needsTimer += simDt;
    if (this.needsTimer >= 1.0) {
      this.society.stepNeeds(this.citizens, this.needsTimer);
      this.needsTimer = 0;
    }

    this.hybrid.tickSubstep(
      simDt,
      this.day,
      this.businessFinances,
      this.society,
      (text, kind) => this.pushEvent(kind, text)
    );
    this.social.stepSocialCycle(
      this.citizens,
      this.day,
      this.minuteOfDay,
      simDt,
      (text, kind) => this.pushEvent(kind as any, text),
      (businessId, amountCents) => {
        const b = this.businessFinances[businessId];
        if (b) {
          b.dailyRevenueCents += amountCents;
          b.treasuryCents += amountCents;
          b.customersServedToday += 1;
        }
      }
    );

    // Periodic balanced economic events
    this.econEventTimer -= simDt;
    if (this.econEventTimer <= 0) {
      this.econEventTimer = 55 + Math.random() * 45;
      this.triggerRandomEconomicEvent();
    }

    // Detect Core/District schedule transitions on minute boundary rather than every micro-substep
    const currentMinuteInt = Math.floor(this.minuteOfDay);
    if (currentMinuteInt !== this.lastCheckedBuildingMinute) {
      this.lastCheckedBuildingMinute = currentMinuteInt;
      for (let i = 0; i < CITY_BUILDINGS.length; i++) {
        const b = CITY_BUILDINGS[i];
        if (b.kind === 'home' || b.is24h) continue;
        const nowOpen = this.isBuildingOpen(b.id);
        const wasOpen = this.prevOpenMap[b.id];
        if (wasOpen !== undefined && nowOpen !== wasOpen) {
          this.prevOpenMap[b.id] = nowOpen;
          if (b.isLandmark || b.id === 'market' || b.id === 'arcade' || b.id === 'cafe' || b.id === 'shop') {
            this.pushEvent(
              nowOpen ? 'shop_open' : 'shop_close',
              `${b.shortLabel} ${nowOpen ? 'opened' : 'closed'}`
            );
          }
        }
      }
    }

    if (this.isBuildingOpen('busstop')) {
      const growthRate = Math.max(0.5, Math.min(2.0, this.hybrid.sandboxConfig.populationGrowthRate));
      this.arrivalTimer -= simDt * growthRate;
      if (this.arrivalTimer <= 0) {
        this.arrivalTimer = 28 + Math.random() * 24;
        this.handleArrivalEvent();
      }
      this.departureTimer -= simDt;
      if (this.departureTimer <= 0) {
        this.departureTimer = 46 + Math.random() * 32;
        this.handleDepartureEvent();
      }
    }

    this.alienTimer -= simDt;
    if (this.alienTimer <= 0) {
      this.alienTimer = 85 + Math.random() * 55;
      if (this.citizens.filter((c) => c.isAlien && c.activeInCity).length < 1) {
        this.spawnAlienArrival();
      }
    }

    for (let i = this.citizens.length - 1; i >= 0; i--) {
      const c = this.citizens[i];
      if (this.society.pausedCitizenIds.has(c.id)) continue;
      if (c.shopCooldown > 0) c.shopCooldown -= simDt;

      if (c.isAlien) {
        if (c.routeWaypoints.length > 0) {
          const arrived = this.advanceAlongRoute(c, simDt * 0.9);
          if (arrived) {
            if (c.targetBuildingId === 'shop' && this.isBuildingOpen('shop')) {
              c.insideBuilding = true;
              c.activityLabel = 'Visiting CoinDrop Vending';
              this.callbacks.onCitizenEnterVendingShop?.(c);
            } else if (c.targetBuildingId === null) {
              this.citizens.splice(i, 1);
            } else {
              c.stateTimer = 3.0;
              c.targetBuildingId = null;
              c.routeWaypoints = buildCityWaypoints(c.x, c.z, 15.6, 9.8);
            }
          }
        } else if (!c.insideBuilding) {
          c.stateTimer -= simDt;
          if (c.stateTimer <= 0) {
            c.targetBuildingId = null;
            c.routeWaypoints = buildCityWaypoints(c.x, c.z, 15.6, 9.8);
          }
        }
        continue;
      }

      if (c.state === 'leaving_city') {
        if (this.advanceAlongRoute(c, simDt)) {
          c.activeInCity = false;
          c.insideBuilding = true;
          if (!this.countedDepartureIds.has(c.id)) {
            this.countedDepartureIds.add(c.id);
            this.departedTotal = this.countedDepartureIds.size;
            this.pushEvent('departure', `${c.name} departed via Transit Hub`);
          }
          this.society.adjustBaseline(-(c.balanceCents ?? 0));
          this.citizens.splice(i, 1);
        }
        continue;
      }

      if (c.state === 'arriving_city') {
        if (this.advanceAlongRoute(c, simDt)) {
          if (c.isVisitor) {
            this.sendToShop(c, LANDMARK_TOUR_DESTS[Math.floor(Math.random() * LANDMARK_TOUR_DESTS.length)]);
          } else {
            c.state = 'at_home';
            c.insideBuilding = true;
            c.stateTimer = 4;
            c.activityLabel = c.homeId ? `Settled at ${getBuildingDef(c.homeId).shortLabel}` : 'At home';
          }
        }
        continue;
      }

      const onShift =
        !c.isVisitor &&
        c.workplaceId !== null &&
        isHourInRange(hour, c.shiftStartHour, c.shiftEndHour) &&
        this.isBuildingOpen(c.workplaceId);

      if (c.state === 'at_home' || c.state === 'sleeping') {
        c.insideBuilding = true;
        c.stateTimer -= simDt;
        const nightTime = hour >= 22.5 || hour < 6.0;
        if (onShift) {
          this.sendToWork(c);
        } else if (nightTime) {
          if (c.lastExpenseDay !== this.day) this.applyDailyLivingExpense(c);
          c.state = 'sleeping';
          c.activityLabel = c.homeId ? `Sleeping in ${getBuildingDef(c.homeId).shortLabel}` : 'Sleeping';
        } else {
          if (c.state === 'sleeping') {
            c.state = 'at_home';
            c.activityLabel = c.homeId ? `Relaxing at ${getBuildingDef(c.homeId).shortLabel}` : 'At home';
          }
          if (c.stateTimer <= 0 && c.shopCooldown <= 0) {
            const shop = this.pickRandomOpenShop();
            const canAffordOuting = (c.balanceCents ?? 5000) >= MIN_SPEND_BALANCE_CENTS;
            if (shop && canAffordOuting && hour >= 7.5 && hour <= 22.0) {
              this.sendToShop(c, shop);
              c.shopCooldown = 26 + Math.random() * 26;
            } else {
              c.stateTimer = 6 + Math.random() * 6;
            }
          }
        }
        continue;
      }

      if (c.state === 'commuting_to_work') {
        if (!onShift) {
          this.sendHome(c, 'Shift closed — returning home');
          continue;
        }
        if (this.advanceAlongRoute(c, simDt)) {
          c.state =
            c.occupation === 'police_officer' || c.occupation === 'swiss_guard' ? 'patrolling' : 'working';
          c.insideBuilding =
            c.occupation !== 'police_officer' &&
            c.occupation !== 'swiss_guard' &&
            c.occupation !== 'delivery_driver' &&
            c.occupation !== 'construction_worker' &&
            c.occupation !== 'gardener';
          c.activityLabel = CITY_OCCUPATIONS[c.occupation].activityLabel;
          c.stateTimer = 6 + Math.random() * 6;
          this.society.recordTransitFare(c, this.day, this.businessFinances);
          this.applyWorkPayroll(c);
        }
        continue;
      }

      if (c.state === 'working' || c.state === 'patrolling') {
        if (!onShift) {
          this.applyWorkPayroll(c);
          this.sendHome(c, 'Shift complete — heading home');
          continue;
        }
        if (c.occupation === 'police_officer' || c.occupation === 'swiss_guard') {
          c.insideBuilding = false;
          c.activityLabel =
            c.occupation === 'swiss_guard' ? "Patrolling St. Peter's Square" : 'Patrolling city avenue';
          if (this.advanceAlongRoute(c, simDt * 0.78)) {
            if (c.occupation === 'swiss_guard') {
              const pt = VATICAN_GUARD_POINTS[this.guardIdx % VATICAN_GUARD_POINTS.length];
              this.guardIdx += 1;
              c.routeWaypoints = buildCityWaypoints(c.x, c.z, pt[0], pt[1]);
            } else {
              const pt = PATROL_POINTS[this.patrolIdx % PATROL_POINTS.length];
              this.patrolIdx += 1;
              c.routeWaypoints = buildCityWaypoints(c.x, c.z, pt[0], pt[1]);
            }
          }
        } else if (c.occupation === 'delivery_driver' || c.occupation === 'logistics_worker') {
          c.insideBuilding = false;
          if (this.advanceAlongRoute(c, simDt * 1.05)) {
            const fee = OCCUPATION_ECONOMY[c.occupation]?.deliveryBonusCents ?? 2800;
            ensureCitizenEconomyFields(c, this.day);
            const destId = DELIVERY_TARGETS[this.deliveryIdx % DELIVERY_TARGETS.length];
            this.deliveryIdx += 1;
            const dest = getBuildingDef(destId);
            // Closed-loop delivery fee paid by receiving business treasury
            const payer = this.businessFinances[destId];
            const paid = payer ? Math.min(payer.treasuryCents, fee) : 0;
            if (payer && paid > 0) {
              payer.treasuryCents -= paid;
              payer.dailyWagesPaidCents += paid;
            }
            if (paid > 0) {
              c.balanceCents = (c.balanceCents ?? 0) + paid;
              c.dailyIncomeCents = (c.dailyIncomeCents ?? 0) + paid;
              c.lifetimeEarnedCents = (c.lifetimeEarnedCents ?? 0) + paid;
              c.economyNote = `Delivery payout (+${formatWholeDollars(paid)})`;
            }
            c.activityLabel = `Delivering to ${dest.shortLabel}`;
            c.routeWaypoints = buildCityWaypoints(c.x, c.z, dest.doorPos[0], dest.doorPos[1]);
          }
        } else if (c.occupation === 'construction_worker' || c.occupation === 'gardener') {
          c.insideBuilding = false;
          c.activityLabel = CITY_OCCUPATIONS[c.occupation].activityLabel;
        } else {
          c.activityLabel = CITY_OCCUPATIONS[c.occupation].activityLabel;
        }
        continue;
      }

      if (c.state === 'visiting_shop') {
        if (c.targetBuildingId && !this.isBuildingOpen(c.targetBuildingId)) {
          this.sendHome(c, 'Closed — heading to next destination');
          continue;
        }
        if (c.routeWaypoints.length > 0) {
          if (this.advanceAlongRoute(c, simDt)) {
            c.insideBuilding = !c.isVisitor || Math.random() < 0.55;
            c.stateTimer = 5 + Math.random() * 6;
            if (c.targetBuildingId) {
              const def = getBuildingDef(c.targetBuildingId);
              if (def.kind === 'shop' || c.targetBuildingId === 'cafe' || c.targetBuildingId === 'restaurant' || c.targetBuildingId === 'arcade' || c.targetBuildingId === 'market') {
                this.chargeCitizenAtCityShop(c, c.targetBuildingId);
              }
              c.activityLabel = `Visiting ${def.shortLabel}`;
            }
          }
        } else {
          c.stateTimer -= simDt;
          if (c.stateTimer <= 0) {
            if (onShift) this.sendToWork(c);
            else if (c.isVisitor) {
              const nextDest = LANDMARK_TOUR_DESTS[Math.floor(Math.random() * LANDMARK_TOUR_DESTS.length)];
              this.sendToShop(c, nextDest);
            } else {
              this.sendHome(c, 'Finished outing — going home');
            }
          }
        }
        continue;
      }

      if (c.state === 'shopping_vending') {
        if (!this.isBuildingOpen('shop')) {
          this.sendHome(c, 'Vending Shop closed — going home');
          continue;
        }
        if (c.routeWaypoints.length > 0) {
          if (this.advanceAlongRoute(c, simDt)) {
            c.insideBuilding = true;
            c.activityLabel = 'Shopping at CoinDrop Vending';
            this.callbacks.onCitizenEnterVendingShop?.(c);
          }
        }
        continue;
      }

      if (c.state === 'returning_home') {
        if (this.advanceAlongRoute(c, simDt)) {
          c.state = 'at_home';
          c.insideBuilding = true;
          c.stateTimer = 5 + Math.random() * 8;
          c.activityLabel = c.homeId ? `At home (${getBuildingDef(c.homeId).shortLabel})` : 'At home';
        }
      }
    }
  }

  public getEconomySummary(): CitizenEconomySummary {
    let totalCitizenWealthCents = 0;
    let richestBalanceCents = -1;
    let richestName = '—';
    let lowBalanceCount = 0;
    let count = 0;
    for (let i = 0; i < this.citizens.length; i++) {
      const c = this.citizens[i];
      if (!c.activeInCity || c.isAlien) continue;
      const b = c.balanceCents ?? 0;
      totalCitizenWealthCents += b;
      count += 1;
      if (b < MIN_SPEND_BALANCE_CENTS) lowBalanceCount += 1;
      if (b > richestBalanceCents) {
        richestBalanceCents = b;
        richestName = c.name;
      }
    }
    let totalBusinessTreasuryCents = 0;
    for (const k of Object.keys(this.businessFinances)) {
      totalBusinessTreasuryCents += this.businessFinances[k].treasuryCents;
    }
    return {
      totalCitizenWealthCents,
      averageBalanceCents: count > 0 ? Math.round(totalCitizenWealthCents / count) : 0,
      totalBusinessTreasuryCents,
      dailyWagesPaidCents: this.dailyWagesPaidCents,
      dailySpendingCents: this.dailySpendingCents,
      richestName,
      richestBalanceCents: Math.max(0, richestBalanceCents),
      lowBalanceCount,
    };
  }

  // --- Admin Panel & Population Scaling API ---

  public getBusinessFinances(): Record<string, BuildingFinanceState> {
    return this.businessFinances;
  }

  public setActiveVehicleCount(count: number): void {
    this.activeVehicleCount = Math.max(0, Math.round(count));
  }

  public setTimeOfDay(hour: number, minute = 0): void {
    const h = ((Math.floor(hour) % 24) + 24) % 24;
    const m = Math.max(0, Math.min(59, Math.floor(minute)));
    this.minuteOfDay = h * 60 + m;
    this.society.logAudit('admin', 'world', 'Set Time', `Clock set to ${formatGameTime(this.minuteOfDay)}`);
  }

  public adminSpawnCitizenBatch(count: number, archetype?: CharacterArchetype): number {
    const safeCount = Math.max(1, Math.min(1000, Math.round(count)));
    const workOccs = ALL_OCCUPATION_IDS.filter((o) => o !== 'unemployed');
    let addedCash = 0;
    for (let i = 0; i < safeCount; i++) {
      const occ = workOccs[(this.nextCitizenSeq + i) % workOccs.length];
      const homeId = HOME_IDS[(this.nextCitizenSeq + i) % HOME_IDS.length];
      const wpId = WORKPLACE_IDS.length > 0 ? WORKPLACE_IDS[((this.nextCitizenSeq + i) * 7) % WORKPLACE_IDS.length] : null;
      const arch = archetype ?? this.pickSmoothArchetypeForOccupation(occ);
      const c = this.createCitizen(occ, homeId, true, false, arch, wpId, false);
      this.society.ensureCitizenSocietyFields(c, this.day);
      addedCash += c.balanceCents ?? 0;
      this.citizens.push(c);
    }
    this.society.adjustBaseline(addedCash);
    this.society.logAudit('admin', 'citizens', 'Spawn Batch', `Added ${safeCount} citizens (total ${this.citizens.length})`);
    return safeCount;
  }

  public scalePopulation(targetCount: number): number {
    const clamped = Math.max(40, Math.min(1000, Math.round(targetCount)));
    const humans = this.citizens.filter((c) => !c.isAlien && c.activeInCity);
    const diff = clamped - humans.length;
    if (diff > 0) {
      this.adminSpawnCitizenBatch(diff);
    } else if (diff < 0) {
      let toRemove = -diff;
      let removedCash = 0;
      for (let i = this.citizens.length - 1; i >= 0 && toRemove > 0; i--) {
        if (!this.citizens[i].isAlien) {
          removedCash += this.citizens[i].balanceCents ?? 0;
          this.citizens.splice(i, 1);
          toRemove -= 1;
        }
      }
      this.society.adjustBaseline(-removedCash);
      this.society.logAudit('admin', 'citizens', 'Scale Down', `Population scaled to ${clamped}`);
    }
    return this.citizens.filter((c) => !c.isAlien && c.activeInCity).length;
  }

  public adminRemoveCitizen(id: string): boolean {
    const idx = this.citizens.findIndex((c) => c.id === id);
    if (idx < 0) return false;
    const removed = this.citizens.splice(idx, 1)[0];
    this.society.adjustBaseline(-(removed.balanceCents ?? 0));
    this.countedDepartureIds.add(removed.id);
    this.departedTotal = this.countedDepartureIds.size;
    this.society.pausedCitizenIds.delete(id);
    this.society.logAudit('admin', 'citizens', 'Remove Citizen', `Removed ${removed.name} (${removed.id})`);
    return true;
  }

  public adminSetCitizenBalance(id: string, balanceCents: number): boolean {
    const c = this.citizens.find((it) => it.id === id);
    if (!c) return false;
    const prev = c.balanceCents ?? 0;
    const clamped = Math.max(0, Math.round(balanceCents));
    c.balanceCents = clamped;
    this.society.adjustBaseline(clamped - prev);
    c.economyNote = `Admin adjusted balance to ${formatWholeDollars(clamped)}`;
    this.society.logAudit('admin', 'economy', 'Set Balance', `${c.name} -> ${formatWholeDollars(clamped)}`);
    return true;
  }

  public adminSetCitizenOccupation(
    id: string,
    occ: OccupationId,
    workplaceId?: BuildingId | null,
    salaryCents?: number
  ): boolean {
    const c = this.citizens.find((it) => it.id === id);
    if (!c) return false;
    const def = CITY_OCCUPATIONS[occ];
    c.occupation = occ;
    c.workplaceId = workplaceId !== undefined ? workplaceId : def.workplaceId;
    c.shiftStartHour = def.shiftStartHour;
    c.shiftEndHour = def.shiftEndHour;
    c.dailySalaryCents =
      salaryCents !== undefined ? Math.max(0, Math.round(salaryCents)) : OCCUPATION_ECONOMY[occ]?.dailyWageCents ?? 0;
    c.economyNote = `Assigned ${def.shortTitle} (${formatWholeDollars(c.dailySalaryCents)}/day)`;
    this.society.logAudit('admin', 'citizens', 'Change Occupation', `${c.name} -> ${def.shortTitle}`);
    return true;
  }

  public adminSetCitizenHome(id: string, homeId: BuildingId): boolean {
    const c = this.citizens.find((it) => it.id === id);
    if (!c) return false;
    c.homeId = homeId;
    c.householdId = `hh_${homeId}`;
    this.society.logAudit('admin', 'citizens', 'Assign Home', `${c.name} -> ${homeId}`);
    return true;
  }

  public adminUpdateCitizenDetails(
    id: string,
    patch: {
      name?: string;
      archetype?: CharacterArchetype;
      occupation?: OccupationId;
      workplaceId?: BuildingId | null;
      homeId?: BuildingId;
      dailySalaryCents?: number;
      balanceCents?: number;
    }
  ): boolean {
    const c = this.citizens.find((it) => it.id === id);
    if (!c) return false;
    if (patch.name !== undefined && patch.name.trim()) c.name = patch.name.trim();
    if (patch.archetype !== undefined) c.archetype = patch.archetype;
    if (patch.homeId !== undefined) {
      c.homeId = patch.homeId;
      c.householdId = `hh_${patch.homeId}`;
    }
    if (patch.occupation !== undefined) {
      const def = CITY_OCCUPATIONS[patch.occupation];
      c.occupation = patch.occupation;
      c.workplaceId = patch.workplaceId !== undefined ? patch.workplaceId : def.workplaceId;
      c.shiftStartHour = def.shiftStartHour;
      c.shiftEndHour = def.shiftEndHour;
      if (patch.dailySalaryCents === undefined) {
        c.dailySalaryCents = OCCUPATION_ECONOMY[patch.occupation]?.dailyWageCents ?? 0;
      }
    } else if (patch.workplaceId !== undefined) {
      c.workplaceId = patch.workplaceId;
    }
    if (patch.dailySalaryCents !== undefined) {
      c.dailySalaryCents = Math.max(0, Math.round(patch.dailySalaryCents));
    }
    if (patch.balanceCents !== undefined) {
      const prev = c.balanceCents ?? 0;
      const clamped = Math.max(0, Math.round(patch.balanceCents));
      c.balanceCents = clamped;
      this.society.adjustBaseline(clamped - prev);
    }
    this.society.logAudit('admin', 'citizens', 'Edit Citizen', `Updated ${c.name} (${c.archetype})`);
    return true;
  }

  public adminTeleportCitizen(id: string, x: number, z: number): boolean {
    const c = this.citizens.find((it) => it.id === id);
    if (!c) return false;
    c.x = x;
    c.z = z;
    c.insideBuilding = false;
    c.routeWaypoints = [];
    this.society.logAudit('admin', 'citizens', 'Teleport', `${c.name} -> (${x.toFixed(1)}, ${z.toFixed(1)})`);
    return true;
  }

  public adminToggleCitizenAi(id: string): boolean {
    if (this.society.pausedCitizenIds.has(id)) {
      this.society.pausedCitizenIds.delete(id);
      this.society.logAudit('admin', 'citizens', 'Resume AI', id);
      return false;
    }
    this.society.pausedCitizenIds.add(id);
    this.society.logAudit('admin', 'citizens', 'Pause AI', id);
    return true;
  }

  public adminResetCitizenRoutine(id: string): boolean {
    const c = this.citizens.find((it) => it.id === id);
    if (!c) return false;
    this.society.pausedCitizenIds.delete(id);
    if (c.homeId) {
      const home = getBuildingDef(c.homeId);
      c.state = 'at_home';
      c.insideBuilding = true;
      c.x = home.doorPos[0];
      c.z = home.doorPos[1];
      c.routeWaypoints = [];
      c.activityLabel = `Resting at ${home.shortLabel}`;
    } else {
      c.state = 'visiting_shop';
      c.insideBuilding = false;
      c.routeWaypoints = [];
    }
    this.society.logAudit('admin', 'citizens', 'Reset Routine', c.name);
    return true;
  }

  public adminUpdateBusiness(
    id: BuildingId,
    patch: Partial<Pick<BuildingFinanceState, 'treasuryCents' | 'inventory' | 'priceMultiplier' | 'requiredStaff' | 'closedForBusiness' | 'closedReason'>>
  ): boolean {
    this.society.ensureBusinessFields(this.businessFinances, this.day);
    const bf = this.businessFinances[id];
    if (!bf) return false;
    if (patch.treasuryCents !== undefined) bf.treasuryCents = Math.max(0, Math.round(patch.treasuryCents));
    if (patch.inventory !== undefined) bf.inventory = Math.max(0, Math.min(bf.maxInventory ?? 200, Math.round(patch.inventory)));
    if (patch.priceMultiplier !== undefined) bf.priceMultiplier = Math.max(0.5, Math.min(2.5, Number(patch.priceMultiplier.toFixed(2))));
    if (patch.requiredStaff !== undefined) bf.requiredStaff = Math.max(0, Math.min(40, Math.round(patch.requiredStaff)));
    if (patch.closedForBusiness !== undefined) {
      bf.closedForBusiness = patch.closedForBusiness;
      bf.closedReason = patch.closedForBusiness ? patch.closedReason ?? 'Admin closed' : undefined;
    }
    this.society.logAudit('admin', 'businesses', 'Update Business', `${id}: ${JSON.stringify(patch)}`);
    return true;
  }

  public adminInjectEconomyCash(target: 'government' | 'citizens' | 'businesses', deltaCents: number): void {
    const amount = Math.round(deltaCents);
    let actualTotal = 0;
    if (target === 'government') {
      const next = Math.max(0, this.society.government.treasuryCents + amount);
      actualTotal = next - this.society.government.treasuryCents;
      this.society.government.treasuryCents = next;
    } else if (target === 'citizens') {
      for (let i = 0; i < this.citizens.length; i++) {
        const c = this.citizens[i];
        if (!c.isAlien && c.activeInCity) {
          const prev = c.balanceCents ?? 0;
          const next = Math.max(0, prev + amount);
          actualTotal += next - prev;
          c.balanceCents = next;
        }
      }
    } else {
      for (const bf of Object.values(this.businessFinances)) {
        const prev = bf.treasuryCents;
        const next = Math.max(0, prev + amount);
        actualTotal += next - prev;
        bf.treasuryCents = next;
      }
    }
    this.society.adjustBaseline(actualTotal);
    this.society.logAudit('admin', 'economy', 'Cash Injection', `${target}: ${amount >= 0 ? '+' : ''}${formatWholeDollars(amount)}`);
  }

  public adminUpdateTuning(patch: Partial<EconomyTuningConfig>): void {
    this.society.tuning = {
      ...this.society.tuning,
      ...patch,
      enabledServices: {
        ...this.society.tuning.enabledServices,
        ...(patch.enabledServices ?? {}),
      },
    };
    this.society.logAudit('admin', 'economy', 'Update Tuning', Object.keys(patch).join(', '));
  }

  public adminUpdateTaxRates(
    patch: Partial<Pick<typeof this.society.government, 'incomeTaxRate' | 'businessTaxRate' | 'propertyTaxRate' | 'salesTaxRate'>>
  ): void {
    const g = this.society.government;
    if (patch.incomeTaxRate !== undefined) g.incomeTaxRate = Math.max(0, Math.min(0.45, patch.incomeTaxRate));
    if (patch.businessTaxRate !== undefined) g.businessTaxRate = Math.max(0, Math.min(0.45, patch.businessTaxRate));
    if (patch.propertyTaxRate !== undefined) g.propertyTaxRate = Math.max(0, Math.min(0.15, patch.propertyTaxRate));
    if (patch.salesTaxRate !== undefined) g.salesTaxRate = Math.max(0, Math.min(0.25, patch.salesTaxRate));
    this.society.logAudit('admin', 'economy', 'Tax Policy', `Inc ${(g.incomeTaxRate * 100).toFixed(0)}% · Corp ${(g.businessTaxRate * 100).toFixed(0)}% · Sales ${(g.salesTaxRate * 100).toFixed(0)}%`);
  }

  public adminForceCityEvent(eventIndex?: number): string {
    const ev = CITY_DYNAMIC_EVENTS[(eventIndex ?? Math.floor(Math.random() * CITY_DYNAMIC_EVENTS.length)) % CITY_DYNAMIC_EVENTS.length];
    this.society.activeCityEvent = ev.title;
    this.pushEvent('event', `[EVENT] ${ev.title}: ${ev.summary}`);
    if (ev.effect === 'festival') {
      for (let i = 0; i < this.citizens.length; i++) {
        if (this.citizens[i].needs) this.citizens[i].needs!.happiness = Math.min(100, this.citizens[i].needs!.happiness + 10);
      }
    } else if (ev.effect === 'traffic') {
      this.society.transit.congestionIndex = Math.min(96, this.society.transit.congestionIndex + 18);
    } else if (ev.effect === 'infra') {
      this.society.transit.congestionIndex = Math.max(10, this.society.transit.congestionIndex - 12);
    } else if (ev.effect === 'boom') {
      this.adminInjectEconomyCash('businesses', 50000);
    } else if (ev.effect === 'shortage') {
      for (const bf of Object.values(this.businessFinances)) {
        if (bf.inventory !== undefined) bf.inventory = Math.max(5, Math.round(bf.inventory * 0.65));
      }
    }
    this.society.logAudit('admin', 'world', 'Force Event', ev.title);
    return ev.title;
  }

  public getBuildingLiveStates(): BuildingLiveState[] {
    const map = new Map<string, BuildingLiveState>();
    for (let i = 0; i < CITY_BUILDINGS.length; i++) {
      const b = CITY_BUILDINGS[i];
      const bf = this.businessFinances[b.id];
      if (bf) bf.activeStaff = 0;
      map.set(b.id, {
        id: b.id,
        isOpen: this.isBuildingOpen(b.id),
        assignedStaffCount: 0,
        workingStaffCount: 0,
        visitorCount: 0,
        businessTreasuryCents: bf?.treasuryCents,
        dailyRevenueCents: bf?.dailyRevenueCents,
        dailyWagesPaidCents: bf?.dailyWagesPaidCents,
        customersServedToday: bf?.customersServedToday,
      });
    }
    for (let i = 0; i < this.citizens.length; i++) {
      const c = this.citizens[i];
      if (!c.activeInCity) continue;
      if (!c.isAlien && c.workplaceId) {
        const st = map.get(c.workplaceId);
        if (st) {
          st.assignedStaffCount += 1;
          if (c.state === 'working' || c.state === 'patrolling') {
            st.workingStaffCount += 1;
            const bf = this.businessFinances[c.workplaceId];
            if (bf) bf.activeStaff = (bf.activeStaff ?? 0) + 1;
          }
        }
      }
      if (
        c.targetBuildingId &&
        c.insideBuilding &&
        (c.state === 'visiting_shop' || c.state === 'shopping_vending' || c.state === 'alien_visiting')
      ) {
        const st = map.get(c.targetBuildingId);
        if (st) st.visitorCount += 1;
      }
    }
    return Array.from(map.values());
  }

  // --- Hybrid Autonomous & Interactive Sandbox API ---

  public setPlayerRole(role: PlayerRole): void {
    this.hybrid.setRole(role, this.society);
    this.pushEvent('gov', `Role switched to ${role.replace(/_/g, ' ')}`);
  }

  public updateSandboxConfig(patch: Partial<SandboxConfig>): void {
    this.hybrid.applySandboxConfig(patch, this.society);
  }

  public grantDeveloperCash(amountCents: number): { ok: boolean; message: string } {
    return this.hybrid.developerGrantCash(amountCents, this.day, this.society);
  }

  public takePlayerJob(occ: OccupationId, buildingId: BuildingId): { ok: boolean; message: string } {
    return this.hybrid.takePlayerJob(occ, buildingId, this.day);
  }

  public performCitizenAction(action: 'eat_meal' | 'rest_home' | 'work_shift'): { ok: boolean; message: string } {
    return this.hybrid.performCitizenAction(action, this.day, this.society, this.businessFinances);
  }

  public buyPlayerVehicle(kind: PlayerVehicleRecord['kind']): { ok: boolean; message: string } {
    return this.hybrid.buyPlayerVehicle(kind, this.day, this.society, this.businessFinances);
  }

  public depositSavings(amountCents: number): { ok: boolean; message: string } {
    return this.hybrid.depositToSavings(amountCents, this.day);
  }

  public withdrawSavings(amountCents: number): { ok: boolean; message: string } {
    return this.hybrid.withdrawFromSavings(amountCents, this.day);
  }

  public takeBankLoan(amountCents: number): { ok: boolean; message: string } {
    return this.hybrid.takeBankLoan(amountCents, this.day);
  }

  public repayBankLoan(loanId: string, amountCents: number): { ok: boolean; message: string } {
    return this.hybrid.repayBankLoan(loanId, amountCents, this.day);
  }

  public buyProperty(buildingId: BuildingId): { ok: boolean; message: string } {
    return this.hybrid.buyProperty(buildingId, this.day, this.society, this.businessFinances);
  }

  public sellProperty(buildingId: BuildingId): { ok: boolean; message: string } {
    return this.hybrid.sellProperty(buildingId, this.day, this.society);
  }

  public investInBusiness(buildingId: BuildingId, amountCents: number): { ok: boolean; message: string } {
    return this.hybrid.investInBusiness(buildingId, amountCents, this.day, this.society, this.businessFinances);
  }

  public liquidateInvestment(buildingId: BuildingId): { ok: boolean; message: string } {
    return this.hybrid.liquidateInvestment(buildingId, this.day, this.businessFinances);
  }

  public establishPlayerBusiness(
    buildingId: BuildingId,
    customName?: string,
    initialCapitalCents = 1500000
  ): { ok: boolean; message: string } {
    return this.hybrid.establishPlayerBusiness(
      buildingId,
      customName,
      initialCapitalCents,
      this.day,
      this.society,
      this.businessFinances
    );
  }

  public hireCitizenToBusiness(
    citizenId: string,
    buildingId: BuildingId,
    wageCents?: number
  ): { ok: boolean; message: string } {
    const c = this.citizens.find((it) => it.id === citizenId);
    if (!c) return { ok: false, message: 'Citizen not found.' };
    return this.hybrid.hireCitizenToBusiness(c, buildingId, wageCents, this.businessFinances, this.day, buildCityWaypoints);
  }

  public fireCitizenFromBusiness(citizenId: string): { ok: boolean; message: string } {
    const c = this.citizens.find((it) => it.id === citizenId);
    if (!c) return { ok: false, message: 'Citizen not found.' };
    return this.hybrid.fireCitizenFromBusiness(c, this.day);
  }

  public setBusinessPolicy(buildingId: BuildingId, priceMultiplier: number, dailyWageCents: number): { ok: boolean; message: string } {
    return this.hybrid.setBusinessWagesAndPrice(buildingId, priceMultiplier, dailyWageCents, this.citizens, this.businessFinances);
  }

  public restockPlayerBusiness(buildingId: BuildingId, units: number): { ok: boolean; message: string } {
    return this.hybrid.restockBusinessFromPlayer(buildingId, units, this.day, this.society, this.businessFinances);
  }

  public expandPlayerBusiness(buildingId: BuildingId): { ok: boolean; message: string } {
    return this.hybrid.expandPlayerBusiness(buildingId, this.day, this.society, this.businessFinances);
  }

  public withdrawBusinessDividends(buildingId: BuildingId, amountCents: number): { ok: boolean; message: string } {
    return this.hybrid.withdrawBusinessDividends(buildingId, amountCents, this.day, this.businessFinances);
  }

  public startConstruction(
    blueprintId: string,
    districtId: DistrictId,
    targetX?: number,
    targetZ?: number,
    customName?: string,
    owner: 'player' | 'ai_city' = 'player'
  ) {
    return this.hybrid.startConstruction(
      blueprintId,
      districtId,
      targetX,
      targetZ,
      customName,
      owner,
      this.day,
      this.society,
      this.businessFinances
    );
  }

  public completeConstructionNow(id: BuildingId): boolean {
    return this.hybrid.completeConstructionNow(id, this.businessFinances, this.society);
  }

  public upgradeCustomBuilding(id: BuildingId): { ok: boolean; message: string } {
    return this.hybrid.upgradeCustomBuilding(id, this.day, this.society, this.businessFinances);
  }

  public demolishCustomBuilding(id: BuildingId): { ok: boolean; message: string } {
    return this.hybrid.demolishCustomBuilding(id, this.citizens, this.businessFinances, this.society);
  }

  public placeCustomRoad(
    name: string,
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    kind: CustomRoadRecord['kind'] = 'street'
  ) {
    return this.hybrid.placeCustomRoad(name, x1, z1, x2, z2, kind, this.day, this.society, this.businessFinances);
  }

  public removeCustomRoad(id: string): boolean {
    return this.hybrid.removeCustomRoad(id, this.society);
  }

  public interactWithCitizen(
    citizenId: string,
    action: 'talk' | 'befriend' | 'gift' | 'buy_service' | 'offer_job',
    buildingId?: BuildingId
  ): CitizenInteractionResult {
    const c = this.citizens.find((it) => it.id === citizenId);
    if (!c) {
      return { ok: false, message: 'Citizen not found.', citizenName: 'Unknown', affinity: 0, cashDeltaCents: 0 };
    }
    return this.hybrid.interactWithCitizen(
      c,
      action,
      this.day,
      this.society,
      this.businessFinances,
      buildCityWaypoints,
      buildingId
    );
  }

  public getSnapshot(): CitySimSnapshot {
    // Sync activeStaff before snapshot
    this.getBuildingLiveStates();
    return {
      day: this.day,
      minuteOfDay: this.minuteOfDay,
      timeLabel: formatGameTime(this.minuteOfDay),
      speed: this.speed,
      playerShopAlwaysOpen: this.playerShopAlwaysOpen,
      playerShopMode: this.playerShopMode,
      playerShopOpenHour: this.playerShopOpenHour,
      playerShopCloseHour: this.playerShopCloseHour,
      playerShopOpen: this.isBuildingOpen('shop'),
      population: this.getPopulationStats(),
      buildings: this.getBuildingLiveStates(),
      citizens: this.citizens.map((c) => ({ ...c })),
      recentEvents: [...this.recentEvents],
      economySummary: this.getEconomySummary(),
      society: this.society.buildSnapshot(this.day, this.citizens, this.businessFinances, this.activeVehicleCount),
      hybrid: this.hybrid.buildSnapshot(this.businessFinances),
      social: this.social.serialize(),
    };
  }

  public serialize(): PersistedCitySim {
    return {
      day: this.day,
      minuteOfDay: this.minuteOfDay,
      playerShopAlwaysOpen: this.playerShopAlwaysOpen,
      playerShopMode: this.playerShopMode,
      playerShopOpenHour: this.playerShopOpenHour,
      playerShopCloseHour: this.playerShopCloseHour,
      nextCitizenSeq: this.nextCitizenSeq,
      arrivedTotal: this.arrivedTotal,
      departedTotal: this.departedTotal,
      countedArrivalIds: Array.from(this.countedArrivalIds),
      countedDepartureIds: Array.from(this.countedDepartureIds),
      citizens: this.citizens
        .filter((c) => !c.isAlien && c.activeInCity)
        .map((c) => ({ ...c, routeWaypoints: c.routeWaypoints.map(([x, z]) => [x, z]) })),
      businessFinances: { ...this.businessFinances },
      economyDayStats: {
        day: this.economyDay,
        wagesPaidCents: this.dailyWagesPaidCents,
        spendingCents: this.dailySpendingCents,
      },
      society: this.society.serialize(),
      hybrid: this.hybrid.serialize(),
      worldEditor: this.worldEditor.serialize(),
      social: this.social.serialize(),
    };
  }
}
