import {
  ALL_OCCUPATION_IDS,
  CITIZEN_FIRST_NAMES,
  CITIZEN_LAST_NAMES,
  CITY_BUILDINGS,
  CITY_OCCUPATIONS,
  HOME_IDS,
  SHOP_IDS,
  formatGameTime,
  getBuildingDef,
  isHourInRange,
} from '../data/citySimulation';
import { SLOT_CODES } from '../data/inventory';
import { VOXEL_ARCHETYPES, VoxelArchetype } from '../three/voxelCharacters';
import {
  BuildingId,
  BuildingLiveState,
  CharacterArchetype,
  CitizenRecord,
  CitySimEvent,
  CitySimSnapshot,
  OccupationId,
  PersistedCitySim,
  ShopScheduleMode,
  SimSpeed,
  SlotCode,
} from '../types/vending';

// Sidewalk highway Z lines & crosswalk X connectors so citizens never walk through buildings
const NORTH_SIDEWALK_Z = 11.4;
const SOUTH_SIDEWALK_Z = 19.6;
const RESIDENTIAL_LANE_Z = 30.2;
const CROSSWALKS_X = [-19.2, 0.2, 19.6, 30.8];

function pickNearestCrosswalkX(xA: number, xB: number): number {
  let best = CROSSWALKS_X[0];
  let bestDist = Infinity;
  for (const cx of CROSSWALKS_X) {
    const d = Math.abs(cx - xA) + Math.abs(cx - xB);
    if (d < bestDist) {
      bestDist = d;
      best = cx;
    }
  }
  return best;
}

function getLaneZ(z: number): number {
  if (z < 15.6) return NORTH_SIDEWALK_Z;
  if (z < 26.5) return SOUTH_SIDEWALK_Z;
  return RESIDENTIAL_LANE_Z;
}

export function buildCityWaypoints(
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number
): [number, number][] {
  const fromLane = getLaneZ(fromZ);
  const toLane = getLaneZ(toZ);
  const pts: [number, number][] = [];

  if (Math.abs(fromLane - toLane) < 0.5) {
    pts.push([fromX, fromLane], [toX, toLane], [toX, toZ]);
  } else {
    const crossX = pickNearestCrosswalkX(fromX, toX);
    pts.push([fromX, fromLane]);
    if (Math.abs(crossX - fromX) > 0.6) pts.push([crossX, fromLane]);
    // Step smoothly through intermediate lanes if crossing between residential & north side
    if ((fromLane === RESIDENTIAL_LANE_Z && toLane === NORTH_SIDEWALK_Z) || (fromLane === NORTH_SIDEWALK_Z && toLane === RESIDENTIAL_LANE_Z)) {
      pts.push([crossX, SOUTH_SIDEWALK_Z]);
    }
    pts.push([crossX, toLane]);
    if (Math.abs(toX - crossX) > 0.6) pts.push([toX, toLane]);
    pts.push([toX, toZ]);
  }
  return pts;
}

export interface SimCallbacks {
  onCitizenEnterVendingShop?: (citizen: CitizenRecord) => void;
  onAlienArrived?: (citizen: CitizenRecord) => void;
}

// Initial balanced roster covering ALL 17 occupations + assigned homes
const INITIAL_OCCUPATIONS: OccupationId[] = [
  'shopkeeper',
  'cashier',
  'restaurant_worker',
  'chef',
  'police_officer',
  'doctor',
  'nurse',
  'construction_worker',
  'delivery_driver',
  'taxi_driver',
  'bus_driver',
  'teacher',
  'office_worker',
  'mechanic',
  'janitor',
  'security_guard',
  'unemployed',
  'unemployed',
  'office_worker',
  'restaurant_worker',
];

const DELIVERY_TARGETS: BuildingId[] = ['shop', 'market', 'cafe', 'restaurant', 'hospital', 'school'];
const PATROL_POINTS: [number, number][] = [
  [-12, NORTH_SIDEWALK_Z],
  [0.2, NORTH_SIDEWALK_Z],
  [15.6, 8.8],
  [19.6, SOUTH_SIDEWALK_Z],
  [0.8, SOUTH_SIDEWALK_Z],
  [-19.2, SOUTH_SIDEWALK_Z],
];

export class CitySimulation {
  public day = 1;
  public minuteOfDay = 7 * 60 + 30; // Start at 07:30 morning rush!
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
  private citizens: CitizenRecord[] = [];
  private recentEvents: CitySimEvent[] = [];
  private prevOpenMap: Record<string, boolean> = {};
  private arrivalTimer = 28;
  private departureTimer = 58;
  private alienTimer = 72;
  private deliveryIdx = 0;
  private patrolIdx = 0;
  private callbacks: SimCallbacks;

  constructor(saved?: PersistedCitySim, callbacks: SimCallbacks = {}) {
    this.callbacks = callbacks;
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
      // Ensure counts strictly match unique ID sets
      this.arrivedTotal = this.countedArrivalIds.size;
      this.departedTotal = this.countedDepartureIds.size;
      this.citizens = saved.citizens
        .filter((c) => !c.isAlien && c.activeInCity && !this.countedDepartureIds.has(c.id))
        .map((c) => ({
          ...c,
          routeWaypoints: Array.isArray(c.routeWaypoints) ? c.routeWaypoints : [],
        }));
      // Initialize open state map silently
      for (const b of CITY_BUILDINGS) {
        this.prevOpenMap[b.id] = this.isBuildingOpen(b.id);
      }
    } else {
      this.seedInitialCity();
    }
  }

  private pushEvent(kind: CitySimEvent['kind'], text: string): void {
    this.recentEvents.unshift({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timeLabel: `D${this.day} ${formatGameTime(this.minuteOfDay)}`,
      text,
      kind,
    });
    if (this.recentEvents.length > 14) this.recentEvents.length = 14;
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
    archetypeOverride?: CharacterArchetype
  ): CitizenRecord {
    const seq = this.nextCitizenSeq++;
    const id = `cit-${String(seq).padStart(3, '0')}`;
    const def = CITY_OCCUPATIONS[occupation];
    const home = getBuildingDef(homeId);
    const transit = getBuildingDef('busstop');
    const startX = isArrival ? transit.doorPos[0] : home.doorPos[0] + ((seq % 3) - 1) * 0.55;
    const startZ = isArrival ? transit.doorPos[1] : home.doorPos[1];
    const archetype = archetypeOverride ?? def.archetype;

    const record: CitizenRecord = {
      id,
      name: this.makeName(seq),
      archetype,
      occupation,
      homeId,
      workplaceId: def.workplaceId,
      shiftStartHour: def.shiftStartHour,
      shiftEndHour: def.shiftEndHour,
      state: isArrival ? 'arriving_city' : startAtHome ? 'at_home' : 'commuting_to_work',
      targetBuildingId: isArrival ? homeId : def.workplaceId,
      activityLabel: isArrival ? 'Arriving at Transit Hub' : startAtHome ? `Resting at ${home.shortLabel}` : `Heading to work`,
      x: startX,
      z: startZ,
      speed: 2.35 + (seq % 5) * 0.24,
      isAlien: false,
      isVip:
        archetype === 'pop_idol' ||
        archetype === 'astronaut' ||
        archetype === 'magician' ||
        (occupation === 'office_worker' && seq % 3 === 0),
      activeInCity: true,
      insideBuilding: !isArrival && startAtHome,
      wantShopCode: null,
      stateTimer: 1 + (seq % 4),
      shopCooldown: 12 + (seq % 10) * 3,
      departAfterDay: this.day + 2 + (seq % 4),
      routeWaypoints: isArrival
        ? buildCityWaypoints(startX, startZ, home.doorPos[0], home.doorPos[1])
        : [],
    };

    if (isArrival && !this.countedArrivalIds.has(id)) {
      this.countedArrivalIds.add(id);
      this.arrivedTotal = this.countedArrivalIds.size;
      this.pushEvent('arrival', `${record.name} (${def.shortTitle}) arrived in the city`);
    }

    return record;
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
    // Blend all 14 HD Voxel characters directly into the permanent city residents!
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

    INITIAL_OCCUPATIONS.forEach((occ, idx) => {
      const homeId = HOME_IDS[idx % HOME_IDS.length];
      const citizen = this.createCitizen(occ, homeId, true, false, voxelCast[idx]);
      // Citizens whose shifts are already active start commuting out of their assigned homes!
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

    for (const b of CITY_BUILDINGS) {
      this.prevOpenMap[b.id] = this.isBuildingOpen(b.id);
    }
    this.pushEvent('shop_open', 'Morning rush! Citizens leaving homes for work.');
  }

  public isBuildingOpen(id: BuildingId): boolean {
    if (id === 'shop') {
      if (this.playerShopMode === 'manual_open' || this.playerShopAlwaysOpen) return true;
      if (this.playerShopMode === 'manual_close') return false;
      return isHourInRange(this.minuteOfDay / 60, this.playerShopOpenHour, this.playerShopCloseHour);
    }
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

  public spawnVoxelVisitor(archetype: VoxelArchetype): CitizenRecord {
    const homeId = HOME_IDS[Math.floor(Math.random() * HOME_IDS.length)];
    const citizen = this.createCitizen('unemployed', homeId, false, true, archetype);
    this.citizens.push(citizen);
    if (this.isBuildingOpen('shop')) {
      this.sendToShop(citizen, 'shop');
    }
    return citizen;
  }

  public spawnAlienArrival(): CitizenRecord {
    const seq = this.nextCitizenSeq++;
    const alien: CitizenRecord = {
      id: `alien-${seq}`,
      name: `Zorp-${seq}`,
      archetype: 'alien',
      occupation: 'unemployed',
      homeId: null, // Aliens are explicitly exempt from homes!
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
      activeInCity: true,
      insideBuilding: false,
      wantShopCode: SLOT_CODES[Math.floor(Math.random() * SLOT_CODES.length)],
      stateTimer: 16,
      shopCooldown: 0,
      departAfterDay: 9999,
      routeWaypoints: buildCityWaypoints(15.6, 9.8, 0.2, 8.8),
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
        (c.state === 'at_home' || c.occupation === 'unemployed')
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
    if (!c.homeId) return;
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
    // Slight preference for the player's Vending Shop so gameplay stays lively
    if (open.includes('shop') && Math.random() < 0.42) return 'shop';
    return open[Math.floor(Math.random() * open.length)];
  }

  private advanceAlongRoute(c: CitizenRecord, dt: number): boolean {
    if (c.routeWaypoints.length === 0) return true;
    const [tx, tz] = c.routeWaypoints[0];
    const dx = tx - c.x;
    const dz = tz - c.z;
    const dist = Math.hypot(dx, dz);
    if (dist <= 0.16) {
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

  public getPopulationStats(): CitySimSnapshot['population'] {
    let currentPopulation = 0;
    let insideCityCount = 0;
    let atHomeCount = 0;
    let aliensActive = 0;

    for (const c of this.citizens) {
      if (c.isAlien) {
        if (c.activeInCity) aliensActive += 1;
        continue;
      }
      if (!c.activeInCity) continue;
      currentPopulation += 1;
      if (c.state === 'at_home' || c.state === 'sleeping') atHomeCount += 1;
      else insideCityCount += 1;
    }

    return {
      currentPopulation,
      insideCityCount,
      atHomeCount,
      arrivedTotal: this.arrivedTotal,
      departedTotal: this.departedTotal,
      aliensActive,
    };
  }

  private handleArrivalEvent(): void {
    const humans = this.citizens.filter((c) => !c.isAlien && c.activeInCity);
    if (humans.length >= 28) return; // soft cap keeps city crisp & smooth
    const occ = ALL_OCCUPATION_IDS[Math.floor(Math.random() * ALL_OCCUPATION_IDS.length)];
    const homeId = HOME_IDS[Math.floor(Math.random() * HOME_IDS.length)];
    // 55% chance newcomers arrive as one of the 14 HD Voxel celebrity characters!
    const useVoxel = Math.random() < 0.55;
    const archOverride = useVoxel
      ? VOXEL_ARCHETYPES[Math.floor(Math.random() * VOXEL_ARCHETYPES.length)]
      : undefined;
    const newcomer = this.createCitizen(occ, homeId, false, true, archOverride);
    this.citizens.push(newcomer);
  }

  private handleDepartureEvent(): void {
    const humans = this.citizens.filter(
      (c) => !c.isAlien && c.activeInCity && c.state !== 'leaving_city' && c.state !== 'arriving_city' && c.state !== 'shopping_vending'
    );
    if (humans.length <= 16) return;
    // Prefer citizens past their move-out day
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
    const simDt = dt * this.speed;

    // 10 game minutes per real second at 1× (1 game hour every 6s -> smooth, watchable routines!)
    this.minuteOfDay += simDt * 10;
    if (this.minuteOfDay >= 1440) {
      this.minuteOfDay -= 1440;
      this.day += 1;
    }
    const hour = this.minuteOfDay / 60;

    // Detect opening/closing schedule transitions & emit events
    for (const b of CITY_BUILDINGS) {
      if (b.kind === 'home' || b.is24h) continue;
      const nowOpen = this.isBuildingOpen(b.id);
      const wasOpen = this.prevOpenMap[b.id];
      if (wasOpen !== undefined && nowOpen !== wasOpen) {
        this.prevOpenMap[b.id] = nowOpen;
        this.pushEvent(
          nowOpen ? 'shop_open' : 'shop_close',
          `${b.shortLabel} ${nowOpen ? 'opened' : 'closed'} (${nowOpen ? 'shifts starting' : 'heading home'})`
        );
      }
    }

    // Natural city population arrivals & departures via Transit Hub
    if (this.isBuildingOpen('busstop')) {
      this.arrivalTimer -= simDt;
      if (this.arrivalTimer <= 0) {
        this.arrivalTimer = 30 + Math.random() * 24;
        this.handleArrivalEvent();
      }
      this.departureTimer -= simDt;
      if (this.departureTimer <= 0) {
        this.departureTimer = 50 + Math.random() * 34;
        this.handleDepartureEvent();
      }
    }

    // Rare natural Alien portal visitor (exempt from human home-origin & pop count!)
    this.alienTimer -= simDt;
    if (this.alienTimer <= 0) {
      this.alienTimer = 85 + Math.random() * 55;
      if (this.citizens.filter((c) => c.isAlien && c.activeInCity).length < 1) {
        this.spawnAlienArrival();
      }
    }

    // Advance every persistent citizen entity
    for (let i = this.citizens.length - 1; i >= 0; i--) {
      const c = this.citizens[i];
      if (c.shopCooldown > 0) c.shopCooldown -= simDt;

      // Special Alien portal lifecycle (exempt from homes!)
      if (c.isAlien) {
        if (c.routeWaypoints.length > 0) {
          const arrived = this.advanceAlongRoute(c, simDt * 0.9);
          if (arrived) {
            if (c.targetBuildingId === 'shop' && this.isBuildingOpen('shop')) {
              c.insideBuilding = true;
              c.activityLabel = 'Visiting CoinDrop Vending';
              this.callbacks.onCitizenEnterVendingShop?.(c);
            } else if (c.targetBuildingId === null) {
              // Beamed back up at UFO portal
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

      // Leaving city permanently via Transit Hub
      if (c.state === 'leaving_city') {
        if (this.advanceAlongRoute(c, simDt)) {
          c.activeInCity = false;
          c.insideBuilding = true;
          if (!this.countedDepartureIds.has(c.id)) {
            this.countedDepartureIds.add(c.id);
            this.departedTotal = this.countedDepartureIds.size;
            this.pushEvent('departure', `${c.name} departed via Transit Hub`);
          }
          this.citizens.splice(i, 1);
        }
        continue;
      }

      // Newly arrived citizen walks from Transit Hub to their assigned home
      if (c.state === 'arriving_city') {
        if (this.advanceAlongRoute(c, simDt)) {
          c.state = 'at_home';
          c.insideBuilding = true;
          c.stateTimer = 4;
          c.activityLabel = c.homeId ? `Settled at ${getBuildingDef(c.homeId).shortLabel}` : 'At home';
        }
        continue;
      }

      const onShift =
        c.workplaceId !== null &&
        isHourInRange(hour, c.shiftStartHour, c.shiftEndHour) &&
        this.isBuildingOpen(c.workplaceId);

      // Resting or sleeping at home
      if (c.state === 'at_home' || c.state === 'sleeping') {
        c.insideBuilding = true;
        c.stateTimer -= simDt;
        const nightTime = hour >= 22.5 || hour < 6.0;
        if (onShift) {
          this.sendToWork(c);
        } else if (nightTime) {
          c.state = 'sleeping';
          c.activityLabel = c.homeId
            ? `Sleeping in ${getBuildingDef(c.homeId).shortLabel}`
            : 'Sleeping';
        } else {
          if (c.state === 'sleeping') {
            c.state = 'at_home';
            c.activityLabel = c.homeId
              ? `Relaxing at ${getBuildingDef(c.homeId).shortLabel}`
              : 'At home';
          }
          if (c.stateTimer <= 0 && c.shopCooldown <= 0) {
            const shop = this.pickRandomOpenShop();
            if (shop && hour >= 8 && hour <= 22.0) {
              this.sendToShop(c, shop);
              c.shopCooldown = 28 + Math.random() * 25;
            } else {
              c.stateTimer = 6 + Math.random() * 6;
            }
          }
        }
        continue;
      }

      // Commuting to assigned workplace
      if (c.state === 'commuting_to_work') {
        if (!onShift) {
          this.sendHome(c, 'Shift closed — returning home');
          continue;
        }
        if (this.advanceAlongRoute(c, simDt)) {
          c.state = c.occupation === 'police_officer' ? 'patrolling' : 'working';
          c.insideBuilding = c.occupation !== 'police_officer' && c.occupation !== 'delivery_driver' && c.occupation !== 'construction_worker';
          c.activityLabel = CITY_OCCUPATIONS[c.occupation].activityLabel;
          c.stateTimer = 6 + Math.random() * 6;
        }
        continue;
      }

      // Working / patrolling / delivering according to occupation
      if (c.state === 'working' || c.state === 'patrolling') {
        if (!onShift) {
          this.sendHome(c, 'Shift complete — heading home');
          continue;
        }
        if (c.occupation === 'police_officer') {
          c.insideBuilding = false;
          c.activityLabel = 'Patrolling city avenue';
          if (this.advanceAlongRoute(c, simDt * 0.72)) {
            const pt = PATROL_POINTS[this.patrolIdx % PATROL_POINTS.length];
            this.patrolIdx += 1;
            c.routeWaypoints = buildCityWaypoints(c.x, c.z, pt[0], pt[1]);
          }
        } else if (c.occupation === 'delivery_driver') {
          c.insideBuilding = false;
          if (this.advanceAlongRoute(c, simDt * 1.05)) {
            const destId = DELIVERY_TARGETS[this.deliveryIdx % DELIVERY_TARGETS.length];
            this.deliveryIdx += 1;
            const dest = getBuildingDef(destId);
            c.activityLabel = `Delivering to ${dest.shortLabel}`;
            c.routeWaypoints = buildCityWaypoints(c.x, c.z, dest.doorPos[0], dest.doorPos[1]);
          }
        } else if (c.occupation === 'construction_worker') {
          c.insideBuilding = false;
          c.activityLabel = 'Working at Build Site';
        } else {
          // Occasional mid-shift break errand walk to another open shop? Keep workplace staffed mostly!
          c.activityLabel = CITY_OCCUPATIONS[c.occupation].activityLabel;
        }
        continue;
      }

      // Visiting another shop (Market/Cafe/Arcade/Restaurant)
      if (c.state === 'visiting_shop') {
        if (c.targetBuildingId && !this.isBuildingOpen(c.targetBuildingId)) {
          this.sendHome(c, 'Shop closed — heading home');
          continue;
        }
        if (c.routeWaypoints.length > 0) {
          if (this.advanceAlongRoute(c, simDt)) {
            c.insideBuilding = true;
            c.stateTimer = 5 + Math.random() * 5;
            if (c.targetBuildingId) {
              c.activityLabel = `Inside ${getBuildingDef(c.targetBuildingId).shortLabel}`;
            }
          }
        } else {
          c.stateTimer -= simDt;
          if (c.stateTimer <= 0) {
            if (onShift) this.sendToWork(c);
            else this.sendHome(c, 'Finished shopping — going home');
          }
        }
        continue;
      }

      // Walking specifically to the player's Vending Shop doorway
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

      // Returning to assigned home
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

  public getBuildingLiveStates(): BuildingLiveState[] {
    return CITY_BUILDINGS.map((b) => {
      const assigned = this.citizens.filter((c) => !c.isAlien && c.activeInCity && c.workplaceId === b.id);
      const working = assigned.filter((c) => c.state === 'working' || c.state === 'patrolling');
      const visitors = this.citizens.filter(
        (c) =>
          c.activeInCity &&
          c.targetBuildingId === b.id &&
          (c.state === 'visiting_shop' || c.state === 'shopping_vending' || c.state === 'alien_visiting') &&
          c.insideBuilding
      );
      return {
        id: b.id,
        isOpen: this.isBuildingOpen(b.id),
        assignedStaffCount: assigned.length,
        workingStaffCount: working.length,
        visitorCount: visitors.length,
      };
    });
  }

  public getSnapshot(): CitySimSnapshot {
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
    };
  }
}
