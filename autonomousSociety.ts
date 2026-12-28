import { CITY_BUILDINGS, getBuildingDef } from '../data/citySimulation';
import { OCCUPATION_ECONOMY, hashCitizenSeed, seededRangeInt } from '../data/economyConfig';
import {
  AgeCategory,
  AutonomousCitySnapshot,
  BuildingDef,
  BuildingFinanceState,
  BuildingId,
  CitizenNeeds,
  CitizenPersonality,
  CitizenRecord,
  CityHistoryPoint,
  HousingTier,
  MunicipalGovernmentState,
  PersistedSocietyState,
  SupplyChainState,
  TransitNetworkState,
  TransportMode,
} from '../types/vending';

export interface AdminAuditEntry {
  id: string;
  timestamp: string;
  actor: 'admin' | 'system' | 'error';
  category: string;
  action: string;
  detail: string;
}

export interface EconomyTuningConfig {
  salaryMultiplier: number;
  priceMultiplier: number;
  rentMultiplier: number;
  operatingCostMultiplier: number;
  householdExpenseMultiplier: number;
  enabledServices: {
    healthcare: boolean;
    education: boolean;
    police: boolean;
    fire: boolean;
    sanitation: boolean;
    transit: boolean;
  };
  weather: 'clear' | 'rain' | 'fog' | 'storm';
  trafficDensity: number;
}

export const DEFAULT_ECONOMY_TUNING: EconomyTuningConfig = {
  salaryMultiplier: 1.0,
  priceMultiplier: 1.0,
  rentMultiplier: 1.0,
  operatingCostMultiplier: 1.0,
  householdExpenseMultiplier: 1.0,
  enabledServices: {
    healthcare: true,
    education: true,
    police: true,
    fire: true,
    sanitation: true,
    transit: true,
  },
  weather: 'clear',
  trafficDensity: 1.0,
};

const PERSONALITIES: CitizenPersonality[] = ['frugal', 'balanced', 'social', 'ambitious', 'homebody'];
const PUBLIC_SERVICE_OCCUPATIONS = new Set([
  'police_officer',
  'firefighter',
  'doctor',
  'nurse',
  'teacher',
  'bus_driver',
  'administrator',
  'swiss_guard',
  'gardener',
  'janitor',
]);

export function classifyHousingTier(def: BuildingDef): HousingTier {
  const s = (def.style + ' ' + def.name).toLowerCase();
  if (s.includes('villa') || s.includes('palazzo') || s.includes('estate') || s.includes('luxury') || s.includes('penthouse')) {
    return 'luxury';
  }
  if (s.includes('house') || s.includes('cottage') || s.includes('townhouse')) {
    return 'house';
  }
  if (def.floors <= 2) return 'affordable';
  return 'standard';
}

export function getDailyRentCentsForTier(tier: HousingTier): number {
  switch (tier) {
    case 'affordable':
      return 3200;
    case 'standard':
      return 5200;
    case 'house':
      return 6800;
    case 'luxury':
      return 11500;
  }
}

export function isPublicServiceWorker(c: CitizenRecord): boolean {
  return PUBLIC_SERVICE_OCCUPATIONS.has(c.occupation);
}

function clamp100(v: number): number {
  return Math.max(0, Math.min(100, v));
}

export function createInitialNeeds(seed: number): CitizenNeeds {
  return {
    hunger: seededRangeInt(seed, 58, 92),
    energy: seededRangeInt(seed + 13, 62, 95),
    health: seededRangeInt(seed + 29, 76, 98),
    financialSecurity: 65,
    social: seededRangeInt(seed + 41, 48, 86),
    happiness: seededRangeInt(seed + 59, 60, 88),
    housingSatisfaction: seededRangeInt(seed + 71, 62, 92),
    employmentSatisfaction: seededRangeInt(seed + 83, 55, 90),
  };
}

export const CITY_DYNAMIC_EVENTS: Array<{
  title: string;
  effect: 'boom' | 'shortage' | 'festival' | 'downturn' | 'infra' | 'expansion' | 'traffic';
  summary: string;
}> = [
  { title: 'Commercial District Boom', effect: 'boom', summary: 'Customer demand & shop revenue surge +18%' },
  { title: 'Regional Supply Shortage', effect: 'shortage', summary: 'Wholesale costs & retail prices climb temporarily' },
  { title: 'City Square Festival', effect: 'festival', summary: 'Citizen happiness & social satisfaction rise +8' },
  { title: 'Road Maintenance Project', effect: 'infra', summary: 'Transit routes optimized, congestion drops' },
  { title: 'Retail Expansion Wave', effect: 'expansion', summary: 'Active businesses open new hiring slots' },
  { title: 'Heavy Rush-Hour Traffic', effect: 'traffic', summary: 'Avenue congestion rises across central corridors' },
  { title: 'Mild Economic Downturn', effect: 'downturn', summary: 'Households trim discretionary spending' },
];

export class AutonomousSocietyEngine {
  public government: MunicipalGovernmentState;
  public supplyChain: SupplyChainState;
  public transit: TransitNetworkState;
  public history: CityHistoryPoint[] = [];
  public tuning: EconomyTuningConfig = {
    ...DEFAULT_ECONOMY_TUNING,
    enabledServices: { ...DEFAULT_ECONOMY_TUNING.enabledServices },
  };
  public activeCityEvent: string | null = null;
  public pausedCitizenIds = new Set<string>();
  public auditLog: AdminAuditEntry[] = [];

  private lastSocietyDay = 1;
  private nextEventDay = 3;
  private eventIdx = 0;
  private baselineTotalMoneyCents = 0;
  private lastHouseholdSpendToday = 0;
  private lastBusinessRevToday = 0;
  public extraCirculationProvider?: () => number;

  constructor(saved?: PersistedSocietyState, startDay = 1) {
    if (saved) {
      this.government = {
        ...saved.government,
        serviceBudgets: { ...saved.government.serviceBudgets },
      };
      this.supplyChain = { ...saved.supplyChain };
      this.transit = { ...saved.transit };
      this.history = Array.isArray(saved.history) ? saved.history.slice(-60) : [];
      this.lastSocietyDay = saved.lastSocietyDay || startDay;
      this.nextEventDay = saved.nextEventDay || startDay + 2;
      this.activeCityEvent = saved.activeCityEvent ?? null;
      this.baselineTotalMoneyCents = saved.totalMoneyBaselineCents ?? 0;
    } else {
      this.government = {
        treasuryCents: 18500000, // $185,000 starting municipal budget
        incomeTaxRate: 0.12,
        businessTaxRate: 0.10,
        propertyTaxRate: 0.015,
        salesTaxRate: 0.07,
        dailyTaxRevenueCents: 0,
        dailyPublicWagesCents: 0,
        dailyInfrastructureSpendCents: 0,
        serviceBudgets: {
          healthcare: 140000,
          education: 120000,
          police: 110000,
          fire: 85000,
          sanitation: 75000,
          transit: 90000,
          infrastructure: 110000,
        },
        serviceFundingRatio: 1.0,
        surplusOrDeficitCents: 0,
        lastFiscalDay: startDay,
      };
      this.supplyChain = {
        deliveriesCompletedToday: 0,
        shortagesCount: 0,
        avgPriceIndex: 1.0,
        totalWholesaleFlowCents: 0,
        lastDeliveryNote: 'Supply lines initialized',
      };
      this.transit = {
        busPassengersToday: 0,
        taxiRidesToday: 0,
        busFareCents: 300,
        taxiFareCents: 1200,
        transitRevenueCents: 0,
        fuelConsumedLiters: 0,
        congestionIndex: 22,
      };
      this.lastSocietyDay = startDay;
      this.nextEventDay = startDay + 2;
      this.logAudit('system', 'society', 'Initialized', 'Autonomous economy & municipal treasury online');
    }
  }

  public adjustBaseline(deltaCents: number): void {
    if (!Number.isFinite(deltaCents) || deltaCents === 0) return;
    this.baselineTotalMoneyCents = Math.max(0, this.baselineTotalMoneyCents + Math.round(deltaCents));
  }

  public getCalendarInfo(day: number): {
    calendarYear: number;
    season: 'Spring' | 'Summer' | 'Autumn' | 'Winter';
    dayOfYear: number;
    economicPhase: 'expansion' | 'peak' | 'contraction' | 'recovery';
    demandFactor: number;
  } {
    const safeDay = Math.max(1, Math.floor(day));
    const calendarYear = Math.floor((safeDay - 1) / 360) + 1;
    const dayOfYear = ((safeDay - 1) % 360) + 1;
    const seasons: Array<'Spring' | 'Summer' | 'Autumn' | 'Winter'> = ['Spring', 'Summer', 'Autumn', 'Winter'];
    const season = seasons[Math.floor((dayOfYear - 1) / 90) % 4];
    const cycleDay = (safeDay - 1) % 120;
    let economicPhase: 'expansion' | 'peak' | 'contraction' | 'recovery';
    let demandFactor: number;
    if (cycleDay < 35) {
      economicPhase = 'expansion';
      demandFactor = 1.08;
    } else if (cycleDay < 60) {
      economicPhase = 'peak';
      demandFactor = 1.15;
    } else if (cycleDay < 90) {
      economicPhase = 'contraction';
      demandFactor = 0.92;
    } else {
      economicPhase = 'recovery';
      demandFactor = 1.02;
    }
    return { calendarYear, season, dayOfYear, economicPhase, demandFactor };
  }

  public logAudit(actor: AdminAuditEntry['actor'], category: string, action: string, detail: string): void {
    this.auditLog.unshift({
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      timestamp: new Date().toLocaleTimeString(),
      actor,
      category,
      action,
      detail,
    });
    if (this.auditLog.length > 120) this.auditLog.length = 120;
  }

  public ensureCitizenSocietyFields(c: CitizenRecord, day: number): void {
    const seed = hashCitizenSeed(c.id) >>> 0;
    if (!c.ageCategory) {
      const r = seed % 20;
      c.ageCategory = c.archetype === 'student' ? 'student' : r === 0 ? 'child' : r < 4 ? 'student' : r >= 18 ? 'senior' : 'adult';
    }
    if (!c.genderPresentation) {
      c.genderPresentation = c.archetype.endsWith('_f') || ['smooth_nurse', 'smooth_florist', 'smooth_dancer', 'smooth_violinist'].includes(c.archetype)
        ? 'female'
        : c.archetype.endsWith('_m')
        ? 'male'
        : (seed % 2 === 0 ? 'female' : 'male');
    }
    if (!c.householdId) {
      c.householdId = c.homeId ? `hh_${c.homeId}` : `hh_solo_${c.id}`;
    }
    if (!c.housingTier) {
      c.housingTier = c.homeId ? classifyHousingTier(getBuildingDef(c.homeId)) : 'affordable';
    }
    if (c.dailyRentCents === undefined) {
      c.dailyRentCents = c.isVisitor || c.isAlien ? 0 : getDailyRentCentsForTier(c.housingTier);
    }
    if (c.dailySalaryCents === undefined) {
      c.dailySalaryCents = OCCUPATION_ECONOMY[c.occupation]?.dailyWageCents ?? 0;
    }
    if (!c.personality) {
      c.personality = PERSONALITIES[seed % PERSONALITIES.length];
    }
    if (!c.transportMode) {
      const modes: TransportMode[] = ['walk', 'bus', 'bus', 'taxi', 'car', 'bicycle'];
      c.transportMode = modes[(seed >>> 2) % modes.length];
    }
    if (!c.needs) {
      c.needs = createInitialNeeds(seed);
    }
    if (c.lastRentDay === undefined) c.lastRentDay = day - 1;
    if (c.lastTransitDay === undefined) c.lastTransitDay = day - 1;
  }

  public ensureBusinessFields(finMap: Record<string, BuildingFinanceState>, _day: number): void {
    for (let i = 0; i < CITY_BUILDINGS.length; i++) {
      const b = CITY_BUILDINGS[i];
      if (b.kind === 'home') continue;
      if (!finMap[b.id]) {
        finMap[b.id] = {
          treasuryCents: b.isLandmark ? 3200000 : 1200000,
          dailyRevenueCents: 0,
          dailyWagesPaidCents: 0,
          customersServedToday: 0,
        };
      }
      const f = finMap[b.id];
      if (f.maxInventory === undefined) f.maxInventory = b.id === 'market' ? 240 : 100;
      if (f.inventory === undefined) f.inventory = Math.round(f.maxInventory * 0.78);
      if (f.priceMultiplier === undefined) f.priceMultiplier = 1.0;
      if (f.operatingCostDailyCents === undefined) f.operatingCostDailyCents = b.isLandmark ? 45000 : 16000;
      if (f.dailyProfitCents === undefined) f.dailyProfitCents = 0;
      if (f.dailyTaxPaidCents === undefined) f.dailyTaxPaidCents = 0;
      if (f.requiredStaff === undefined) f.requiredStaff = b.isLandmark ? 4 : 2;
      if (f.activeStaff === undefined) f.activeStaff = 0;
      if (f.lossStreakDays === undefined) f.lossStreakDays = 0;
      if (f.closedForBusiness === undefined) f.closedForBusiness = false;
    }
  }

  public recordPayroll(c: CitizenRecord, grossCents: number, finMap: Record<string, BuildingFinanceState>): { netCents: number; taxCents: number } {
    const adjustedGross = Math.max(0, Math.round(grossCents * this.tuning.salaryMultiplier));
    const taxCents = Math.round(adjustedGross * this.government.incomeTaxRate);
    const netCents = Math.max(0, adjustedGross - taxCents);

    // Closed-loop source: public workers paid by gov treasury, private paid by employer treasury
    if (isPublicServiceWorker(c)) {
      const paid = Math.min(this.government.treasuryCents, adjustedGross);
      this.government.treasuryCents -= paid;
      this.government.dailyPublicWagesCents += paid;
      const pTax = Math.round(paid * this.government.incomeTaxRate);
      this.government.treasuryCents += pTax;
      this.government.dailyTaxRevenueCents += pTax;
      return { netCents: Math.max(0, paid - pTax), taxCents: pTax };
    }

    if (c.workplaceId && finMap[c.workplaceId]) {
      const bf = finMap[c.workplaceId];
      const paid = Math.min(bf.treasuryCents, adjustedGross);
      bf.treasuryCents -= paid;
      bf.dailyWagesPaidCents += paid;
      const pTax = Math.round(paid * this.government.incomeTaxRate);
      this.government.treasuryCents += pTax;
      this.government.dailyTaxRevenueCents += pTax;
      return { netCents: Math.max(0, paid - pTax), taxCents: pTax };
    }

    // Strict conservation: no unpaid fallback minting if no employer treasury exists
    return { netCents: 0, taxCents: 0 };
  }

  public recordPurchase(c: CitizenRecord, buildingId: string, basePriceCents: number, finMap: Record<string, BuildingFinanceState>): { chargedCents: number; ok: boolean } {
    const bf = finMap[buildingId];
    const dynMult = (bf?.priceMultiplier ?? 1.0) * this.tuning.priceMultiplier;
    const totalPrice = Math.max(100, Math.round(basePriceCents * dynMult));
    const bal = c.balanceCents ?? 0;
    if (bal < totalPrice) return { chargedCents: 0, ok: false };

    const salesTax = Math.round(totalPrice * this.government.salesTaxRate);
    const bizRev = Math.max(0, totalPrice - salesTax);

    c.balanceCents = bal - totalPrice;
    c.dailyExpenseCents = (c.dailyExpenseCents ?? 0) + totalPrice;
    c.lifetimeSpentCents = (c.lifetimeSpentCents ?? 0) + totalPrice;
    this.lastHouseholdSpendToday += totalPrice;
    this.lastBusinessRevToday += bizRev;

    this.government.treasuryCents += salesTax;
    this.government.dailyTaxRevenueCents += salesTax;

    if (bf) {
      bf.treasuryCents += bizRev;
      bf.dailyRevenueCents += bizRev;
      bf.customersServedToday += 1;
      if (bf.inventory !== undefined && bf.inventory > 0) bf.inventory -= 1;
    }

    if (c.needs) {
      c.needs.hunger = clamp100(c.needs.hunger + 16);
      c.needs.happiness = clamp100(c.needs.happiness + 4);
      c.needs.social = clamp100(c.needs.social + 3);
    }

    return { chargedCents: totalPrice, ok: true };
  }

  public recordTransitFare(c: CitizenRecord, day: number, finMap?: Record<string, BuildingFinanceState>): void {
    if (c.isAlien || c.lastTransitDay === day) return;
    if (!this.tuning.enabledServices.transit) return;
    if (c.transportMode === 'bus') {
      const fare = this.transit.busFareCents;
      if ((c.balanceCents ?? 0) >= fare) {
        c.balanceCents = (c.balanceCents ?? 0) - fare;
        c.dailyExpenseCents = (c.dailyExpenseCents ?? 0) + fare;
        c.lifetimeSpentCents = (c.lifetimeSpentCents ?? 0) + fare;
        this.government.treasuryCents += fare;
        this.transit.busPassengersToday += 1;
        this.transit.transitRevenueCents += fare;
        this.transit.fuelConsumedLiters += 0.4;
      }
      c.lastTransitDay = day;
    } else if (c.transportMode === 'taxi') {
      const fare = this.transit.taxiFareCents;
      if ((c.balanceCents ?? 0) >= fare) {
        c.balanceCents = (c.balanceCents ?? 0) - fare;
        c.dailyExpenseCents = (c.dailyExpenseCents ?? 0) + fare;
        c.lifetimeSpentCents = (c.lifetimeSpentCents ?? 0) + fare;
        const licenseFee = Math.round(fare * 0.15);
        const depotShare = fare - licenseFee;
        this.government.treasuryCents += licenseFee;
        if (finMap?.garage) {
          finMap.garage.treasuryCents += depotShare;
          finMap.garage.dailyRevenueCents += depotShare;
        } else {
          // Strict conservation fallback: route into government transit reserve if no depot map provided
          this.government.treasuryCents += depotShare;
        }
        this.transit.taxiRidesToday += 1;
        this.transit.transitRevenueCents += fare;
        this.transit.fuelConsumedLiters += 1.2;
      }
      c.lastTransitDay = day;
    }
  }

  private retailCursor = 0;

  public recordLivingExpense(
    c: CitizenRecord,
    amountCents: number,
    finMap: Record<string, BuildingFinanceState>
  ): number {
    const actual = Math.min(Math.max(0, Math.round(amountCents)), Math.max(0, c.balanceCents ?? 0));
    if (actual <= 0) return 0;

    c.balanceCents = (c.balanceCents ?? 0) - actual;
    c.dailyExpenseCents = (c.dailyExpenseCents ?? 0) + actual;
    c.lifetimeSpentCents = (c.lifetimeSpentCents ?? 0) + actual;
    this.lastHouseholdSpendToday += actual;

    // Closed-loop split: sales tax + municipal utilities -> government, retail share -> local businesses
    const salesTax = Math.round(actual * this.government.salesTaxRate);
    const utilities = Math.round(actual * 0.22);
    const retailPool = Math.max(0, actual - salesTax - utilities);

    this.government.treasuryCents += salesTax + utilities;
    this.government.dailyTaxRevenueCents += salesTax;

    // Distribute retail living costs across open non-player businesses (keeps neighborhood commerce alive!)
    const keys = Object.keys(finMap).filter((k) => k !== 'shop' && !finMap[k].closedForBusiness);
    if (keys.length > 0 && retailPool > 0) {
      const targetId = keys[this.retailCursor++ % keys.length];
      const bf = finMap[targetId];
      bf.treasuryCents += retailPool;
      bf.dailyRevenueCents += retailPool;
      bf.customersServedToday += 1;
      this.lastBusinessRevToday += retailPool;
      if (bf.inventory !== undefined && bf.inventory > 0 && (this.retailCursor % 3 === 0)) {
        bf.inventory -= 1;
      }
    } else if (retailPool > 0) {
      this.government.treasuryCents += retailPool;
    }
    return actual;
  }

  public stepNeeds(citizens: CitizenRecord[], simDt: number): void {
    const hungerDecay = 0.045 * simDt;
    const energyDecay = 0.04 * simDt;
    const socialDecay = 0.025 * simDt;

    for (let i = 0; i < citizens.length; i++) {
      const c = citizens[i];
      if (c.isAlien || !c.needs) continue;
      const n = c.needs;
      if (c.state === 'at_home' || c.state === 'sleeping') {
        n.energy = clamp100(n.energy + 0.14 * simDt);
      } else {
        n.energy = clamp100(n.energy - energyDecay);
      }
      n.hunger = clamp100(n.hunger - hungerDecay);
      if (c.state === 'visiting_shop' || c.state === 'shopping_vending') {
        n.social = clamp100(n.social + 0.08 * simDt);
      } else {
        n.social = clamp100(n.social - socialDecay);
      }

      const bal = c.balanceCents ?? 0;
      n.financialSecurity = clamp100(bal >= 250000 ? 92 : bal >= 80000 ? 74 : bal >= 25000 ? 52 : 28);
      n.employmentSatisfaction = c.occupation === 'unemployed' ? 28 : clamp100(68 + (this.tuning.salaryMultiplier - 1) * 20);
      if (!this.tuning.enabledServices.healthcare) {
        n.health = clamp100(n.health - 0.03 * simDt);
      } else {
        n.health = clamp100(n.health + 0.015 * simDt * this.government.serviceFundingRatio);
      }
      n.happiness = clamp100(
        n.hunger * 0.22 +
        n.energy * 0.18 +
        n.health * 0.18 +
        n.financialSecurity * 0.16 +
        n.social * 0.10 +
        n.housingSatisfaction * 0.08 +
        n.employmentSatisfaction * 0.08
      );
    }
  }

  public rollNewDay(
    newDay: number,
    citizens: CitizenRecord[],
    finMap: Record<string, BuildingFinanceState>,
    onEvent: (text: string, kind: 'gov' | 'supply' | 'event' | 'economy') => void,
    playerOwnedPropertiesCount = 0,
    onPlayerRentPayout?: (cents: number) => void
  ): void {
    const prevDay = this.lastSocietyDay;
    this.lastSocietyDay = newDay;

    // 1. Collect household rent & property tax (100% closed-loop: tax -> gov, net rent -> landlords / player owners)
    let rentCollected = 0;
    let totalNetRent = 0;
    const landlords = citizens.filter((it) => !it.isAlien && !it.isVisitor && it.isBusinessOwner);
    for (let i = 0; i < citizens.length; i++) {
      const c = citizens[i];
      if (c.isAlien || c.isVisitor || c.lastRentDay === prevDay) continue;
      const rent = Math.round((c.dailyRentCents ?? 4500) * this.tuning.rentMultiplier);
      const actual = Math.min(rent, Math.max(0, c.balanceCents ?? 0));
      c.balanceCents = (c.balanceCents ?? 0) - actual;
      c.dailyExpenseCents = (c.dailyExpenseCents ?? 0) + actual;
      c.lifetimeSpentCents = (c.lifetimeSpentCents ?? 0) + actual;
      c.lastRentDay = prevDay;
      rentCollected += actual;
      const propTax = Math.round(actual * (0.18 + this.government.propertyTaxRate));
      const netRent = Math.max(0, actual - propTax);
      this.government.treasuryCents += propTax;
      this.government.dailyTaxRevenueCents += propTax;
      totalNetRent += netRent;
    }
    if (totalNetRent > 0) {
      let remainingRent = totalNetRent;
      if (playerOwnedPropertiesCount > 0 && onPlayerRentPayout) {
        const playerFrac = Math.min(0.45, Math.max(0.06, playerOwnedPropertiesCount / Math.max(12, landlords.length + playerOwnedPropertiesCount * 2)));
        const playerRentShare = Math.min(remainingRent, Math.round(totalNetRent * playerFrac));
        if (playerRentShare > 0) {
          onPlayerRentPayout(playerRentShare);
          remainingRent -= playerRentShare;
        }
      }
      if (remainingRent > 0) {
        if (landlords.length > 0) {
          const share = Math.floor(remainingRent / landlords.length);
          const remainder = remainingRent - share * landlords.length;
          for (let i = 0; i < landlords.length; i++) {
            const payout = share + (i === 0 ? remainder : 0);
            landlords[i].balanceCents = (landlords[i].balanceCents ?? 0) + payout;
            landlords[i].dailyIncomeCents = (landlords[i].dailyIncomeCents ?? 0) + payout;
          }
        } else {
          this.government.treasuryCents += remainingRent;
        }
      }
    }

    // 2. Build B2B supplier/contractor pools so ZERO wholesale/opCost cents ever vanish
    const allBizKeys = Object.keys(finMap).filter((k) => k !== 'shop');
    const supplierKeys = allBizKeys.filter(
      (k) => k.startsWith('indu_') || k === 'site' || k === 'market' || k === 'garage' || k === 'busstop'
    );
    const activeSuppliers = supplierKeys.length > 0 ? supplierKeys : allBizKeys;
    let supplierCursor = 0;
    let contractorCursor = 0;

    // 3. Business operating costs, corporate tax, supply chain restock & dynamic pricing
    const cal = this.getCalendarInfo(newDay);
    let deliveries = 0;
    let shortages = 0;
    let wholesaleTotal = 0;
    let priceSum = 0;
    let priceCount = 0;

    for (const [bId, bf] of Object.entries(finMap)) {
      if (bId === 'shop') continue;
      const maxInv = bf.maxInventory ?? 100;
      const inv = bf.inventory ?? maxInv;
      const ratio = inv / Math.max(1, maxInv);

      // Dynamic retail pricing reacting gradually to scarcity/surplus & economic cycle
      if (ratio < 0.25) {
        shortages += 1;
        bf.priceMultiplier = Math.min(1.45, Number(((bf.priceMultiplier ?? 1.0) + 0.04).toFixed(2)));
      } else if (ratio > 0.75) {
        bf.priceMultiplier = Math.max(0.85, Number(((bf.priceMultiplier ?? 1.0) - 0.02).toFixed(2)));
      }
      priceSum += bf.priceMultiplier ?? 1.0;
      priceCount += 1;

      // Supply restock delivery when inventory drops below 45% (100% paid to local B2B suppliers)
      if (ratio < 0.45 && !bf.closedForBusiness) {
        const orderUnits = maxInv - inv;
        const wholesaleCost = Math.round(orderUnits * 75);
        const paid = Math.min(bf.treasuryCents, wholesaleCost);
        bf.treasuryCents -= paid;
        bf.inventory = Math.min(maxInv, inv + Math.round(orderUnits * (paid / Math.max(1, wholesaleCost))));
        if (paid > 0) {
          if (activeSuppliers.length > 0) {
            const supId = activeSuppliers[supplierCursor++ % activeSuppliers.length];
            finMap[supId].treasuryCents += paid;
            finMap[supId].dailyRevenueCents += paid;
          } else {
            this.government.treasuryCents += paid;
          }
        }
        deliveries += 1;
        wholesaleTotal += paid;
      }

      // Daily operating costs scaled modestly (100% recycled: 30% gov utilities/permits, 70% local contractors)
      const baseOpCost = Math.min(bf.operatingCostDailyCents ?? 8500, 12000);
      const opCost = Math.round(baseOpCost * this.tuning.operatingCostMultiplier * (bf.closedForBusiness ? 0.15 : 1.0));
      const opPaid = Math.min(bf.treasuryCents, opCost);
      bf.treasuryCents -= opPaid;
      if (opPaid > 0) {
        const govFee = Math.round(opPaid * 0.30);
        const contractorFee = opPaid - govFee;
        this.government.treasuryCents += govFee;
        const contractorPool = allBizKeys.filter((k) => k !== bId && !finMap[k].closedForBusiness && finMap[k].treasuryCents > 0);
        if (contractorPool.length > 0) {
          const contId = contractorPool[contractorCursor++ % contractorPool.length];
          finMap[contId].treasuryCents += contractorFee;
          finMap[contId].dailyRevenueCents += contractorFee;
        } else {
          this.government.treasuryCents += contractorFee;
        }
      }

      // Daily profit & corporate tax
      const profit = bf.dailyRevenueCents - bf.dailyWagesPaidCents - opPaid;
      bf.dailyProfitCents = profit;
      if (profit > 0) {
        const corpTax = Math.round(profit * this.government.businessTaxRate);
        const actualTax = Math.min(bf.treasuryCents, corpTax);
        bf.treasuryCents -= actualTax;
        bf.dailyTaxPaidCents = actualTax;
        this.government.treasuryCents += actualTax;
        this.government.dailyTaxRevenueCents += actualTax;
        bf.lossStreakDays = 0;
        if (bf.closedForBusiness && bf.closedReason === 'Insolvency') {
          bf.closedForBusiness = false;
          bf.closedReason = undefined;
        }
      } else {
        bf.dailyTaxPaidCents = 0;
        bf.lossStreakDays = (bf.lossStreakDays ?? 0) + 1;
        if (bf.treasuryCents <= 0 && bf.lossStreakDays >= 5 && !bf.closedForBusiness) {
          bf.closedForBusiness = true;
          bf.closedReason = 'Insolvency';
          onEvent(`${bId} closed temporarily due to sustained losses`, 'economy');
        }
      }
    }

    // 4. Entrepreneurial & municipal revitalization (reopens closed businesses after a 3-day recovery window)
    const closedInsolvent = Object.entries(finMap).filter(
      ([id, f]) => id !== 'shop' && f.closedForBusiness && f.closedReason === 'Insolvency' && (f.lossStreakDays ?? 0) >= 8
    );
    if (closedInsolvent.length > 0) {
      const grantPerBiz = 120000; // $1,200 working capital
      let reopened = 0;
      for (let i = 0; i < closedInsolvent.length && reopened < 4; i++) {
        const [cid, cfin] = closedInsolvent[i];
        // Source 1: wealthy business investor consortium; Source 2: municipal development grant
        const donor = Object.values(finMap).find((d) => d.treasuryCents > 1500000);
        if (donor) {
          donor.treasuryCents -= grantPerBiz;
          cfin.treasuryCents += grantPerBiz;
          cfin.closedForBusiness = false;
          cfin.closedReason = undefined;
          cfin.lossStreakDays = 0;
          reopened += 1;
          onEvent(`Local investors reopened ${cid}`, 'economy');
        } else if (this.government.treasuryCents > 2500000) {
          this.government.treasuryCents -= grantPerBiz;
          cfin.treasuryCents += grantPerBiz;
          cfin.closedForBusiness = false;
          cfin.closedReason = undefined;
          cfin.lossStreakDays = 0;
          reopened += 1;
          onEvent(`City development grant reopened ${cid}`, 'gov');
        }
      }
    }

    // 5. Municipal infrastructure spend (100% recycled back into local businesses / public works!)
    const infraBudget = Math.round(this.government.serviceBudgets.infrastructure * cal.demandFactor);
    const actualInfra = Math.min(this.government.treasuryCents, Math.min(infraBudget, Math.round(this.government.treasuryCents * 0.15)));
    this.government.treasuryCents -= actualInfra;
    this.government.dailyInfrastructureSpendCents = actualInfra;
    if (actualInfra > 0 && allBizKeys.length > 0) {
      const infraTargets = ['site', 'garage', 'hospital', 'school', 'police', 'indu_001'].filter((id) => Boolean(finMap[id]));
      const recipients = infraTargets.length > 0 ? infraTargets : allBizKeys.slice(0, 6);
      const share = Math.floor(actualInfra / recipients.length);
      const rem = actualInfra - share * recipients.length;
      for (let i = 0; i < recipients.length; i++) {
        const pay = share + (i === 0 ? rem : 0);
        finMap[recipients[i]].treasuryCents += pay;
        finMap[recipients[i]].dailyRevenueCents += pay;
      }
    } else if (actualInfra > 0) {
      this.government.treasuryCents += actualInfra;
    }

    this.government.surplusOrDeficitCents =
      this.government.dailyTaxRevenueCents - this.government.dailyPublicWagesCents - actualInfra;
    this.government.serviceFundingRatio =
      this.government.treasuryCents > 5000000
        ? 1.0
        : this.government.treasuryCents > 1500000
        ? 0.85
        : this.government.treasuryCents > 400000
        ? 0.65
        : 0.45;
    this.government.lastFiscalDay = prevDay;

    this.supplyChain.deliveriesCompletedToday = deliveries;
    this.supplyChain.shortagesCount = shortages;
    this.supplyChain.avgPriceIndex = priceCount > 0 ? Number((priceSum / priceCount).toFixed(3)) : 1.0;
    this.supplyChain.totalWholesaleFlowCents = wholesaleTotal;
    this.supplyChain.lastDeliveryNote =
      deliveries > 0
        ? `${deliveries} shipments delivered ($${Math.round(wholesaleTotal / 100)})`
        : 'Stock levels steady across city';

    // 6. Record historical point for interactive dashboard charts
    const snap = this.buildSnapshot(prevDay, citizens, finMap, 16);
    this.history.push({
      day: prevDay,
      population: citizens.length,
      totalMoneyCents: snap.totalMoneyCirculationCents,
      govTreasuryCents: this.government.treasuryCents,
      avgBalanceCents: Math.round(snap.totalMoneyCirculationCents / Math.max(1, citizens.length)),
      unemploymentRate: snap.unemploymentRate,
      businessRevenueCents: snap.dailyBusinessRevenueCents,
      householdSpendingCents: snap.dailyHouseholdSpendingCents,
      taxRevenueCents: this.government.dailyTaxRevenueCents,
      avgHappiness: snap.avgHappiness,
      priceIndex: this.supplyChain.avgPriceIndex,
      trafficCongestion: this.transit.congestionIndex,
    });
    if (this.history.length > 60) this.history.shift();

    // 7. Autonomous hiring wave
    const openBiz = Object.entries(finMap).filter(
      ([id, f]) => id !== 'shop' && !f.closedForBusiness && (f.activeStaff ?? 0) < (f.requiredStaff ?? 2)
    );
    if (openBiz.length > 0) {
      let hired = 0;
      for (let i = 0; i < citizens.length && hired < 3; i++) {
        const c = citizens[i];
        if (!c.isAlien && !c.isVisitor && c.ageCategory === 'adult' && c.occupation === 'unemployed') {
          const [bId, bFin] = openBiz[hired % openBiz.length];
          c.workplaceId = bId as BuildingId;
          c.occupation = 'sales_assistant';
          c.dailySalaryCents = OCCUPATION_ECONOMY.sales_assistant.dailyWageCents;
          bFin.activeStaff = (bFin.activeStaff ?? 0) + 1;
          c.economyNote = `Hired at ${bId}`;
          hired += 1;
        }
      }
      if (hired > 0) onEvent(`Employment market filled ${hired} open role${hired > 1 ? 's' : ''}!`, 'economy');
    }

    // 8. Periodic dynamic city events
    if (newDay >= this.nextEventDay) {
      const ev = CITY_DYNAMIC_EVENTS[this.eventIdx % CITY_DYNAMIC_EVENTS.length];
      this.eventIdx += 1;
      this.activeCityEvent = ev.title;
      this.nextEventDay = newDay + 2 + (this.eventIdx % 2);
      onEvent(`${ev.title}: ${ev.summary}`, 'event');
      if (ev.effect === 'festival') {
        for (let i = 0; i < citizens.length; i++) {
          if (citizens[i].needs) citizens[i].needs!.happiness = clamp100(citizens[i].needs!.happiness + 8);
        }
      } else if (ev.effect === 'traffic') {
        this.transit.congestionIndex = Math.min(92, this.transit.congestionIndex + 18);
      } else if (ev.effect === 'infra') {
        this.transit.congestionIndex = Math.max(12, this.transit.congestionIndex - 10);
      }
    }

    // Reset daily counters
    this.government.dailyTaxRevenueCents = 0;
    this.government.dailyPublicWagesCents = 0;
    this.government.dailyInfrastructureSpendCents = 0;
    this.transit.busPassengersToday = 0;
    this.transit.taxiRidesToday = 0;
    this.transit.transitRevenueCents = 0;
    this.lastHouseholdSpendToday = 0;
    this.lastBusinessRevToday = 0;

    onEvent(`Y${cal.calendarYear} ${cal.season} D${cal.dayOfYear} (${cal.economicPhase}) · Rent $${Math.round(rentCollected / 100)} · Gov $${Math.round(this.government.treasuryCents / 100)}`, 'gov');
  }

  public buildSnapshot(
    _day: number,
    citizens: CitizenRecord[],
    finMap: Record<string, BuildingFinanceState>,
    activeVehiclesCount: number,
    extraCirculationCents = 0
  ): AutonomousCitySnapshot {
    const households = new Set<string>();
    let employed = 0;
    let unemployed = 0;
    let students = 0;
    let salarySum = 0;
    let happySum = 0;
    let hungerSum = 0;
    let healthSum = 0;
    let citizenWealth = 0;

    for (let i = 0; i < citizens.length; i++) {
      const c = citizens[i];
      if (c.isAlien) continue;
      if (c.householdId) households.add(c.householdId);
      citizenWealth += c.balanceCents ?? 0;
      if (c.ageCategory === 'student') students += 1;
      if (c.occupation === 'unemployed') unemployed += 1;
      else {
        employed += 1;
        salarySum += c.dailySalaryCents ?? 15000;
      }
      if (c.needs) {
        happySum += c.needs.happiness;
        hungerSum += c.needs.hunger;
        healthSum += c.needs.health;
      } else {
        happySum += 72;
        hungerSum += 78;
        healthSum += 86;
      }
    }

    const totalPeople = Math.max(1, employed + unemployed);
    let bizTreasury = 0;
    let activeBiz = 0;
    let closedBiz = 0;
    let profBiz = 0;
    let unprofBiz = 0;
    let openSlots = 0;
    let revToday = 0;
    let priceSum = 0;
    let priceCnt = 0;

    const bizEntries = Object.values(finMap);
    for (let i = 0; i < bizEntries.length; i++) {
      const f = bizEntries[i];
      bizTreasury += f.treasuryCents;
      revToday += f.dailyRevenueCents;
      priceSum += f.priceMultiplier ?? 1.0;
      priceCnt += 1;
      if (f.closedForBusiness) closedBiz += 1;
      else activeBiz += 1;
      if ((f.dailyProfitCents ?? 0) >= 0) profBiz += 1;
      else unprofBiz += 1;
      const gap = (f.requiredStaff ?? 2) - (f.activeStaff ?? 0);
      if (gap > 0) openSlots += gap;
    }

    const extra = extraCirculationCents || (this.extraCirculationProvider ? this.extraCirculationProvider() : 0);
    const totalCirculation = citizenWealth + bizTreasury + this.government.treasuryCents + Math.max(0, Math.round(extra));
    if (this.baselineTotalMoneyCents <= 0) this.baselineTotalMoneyCents = totalCirculation;

    const congestion = Math.max(8, Math.min(98, Math.round(activeVehiclesCount * 1.45 * this.tuning.trafficDensity)));
    this.transit.congestionIndex = congestion;

    const fundRatio = this.government.serviceFundingRatio;
    return {
      householdCount: households.size,
      employedCount: employed,
      unemployedCount: unemployed,
      studentCount: students,
      unemploymentRate: Number(((unemployed / totalPeople) * 100).toFixed(1)),
      avgSalaryCents: employed > 0 ? Math.round(salarySum / employed) : 0,
      avgHappiness: Math.round(happySum / totalPeople),
      avgHunger: Math.round(hungerSum / totalPeople),
      avgHealth: Math.round(healthSum / totalPeople),
      totalMoneyCirculationCents: totalCirculation,
      dailyHouseholdSpendingCents: this.lastHouseholdSpendToday,
      dailyBusinessRevenueCents: Math.max(this.lastBusinessRevToday, revToday),
      activeBusinesses: activeBiz,
      closedBusinesses: closedBiz,
      profitableBusinesses: profBiz,
      unprofitableBusinesses: unprofBiz,
      openJobSlots: openSlots,
      inflationPct: Number((((priceCnt > 0 ? priceSum / priceCnt : 1.0) - 1.0) * 100).toFixed(1)),
      government: {
        ...this.government,
        serviceBudgets: { ...this.government.serviceBudgets },
      },
      supplyChain: { ...this.supplyChain },
      transit: { ...this.transit },
      serviceMetrics: {
        hospitalCapacityPct: this.tuning.enabledServices.healthcare ? Math.round(88 * fundRatio) : 0,
        schoolCapacityPct: this.tuning.enabledServices.education ? Math.round(92 * fundRatio) : 0,
        policeCoveragePct: this.tuning.enabledServices.police ? Math.round(84 * fundRatio) : 0,
        fireReadinessPct: this.tuning.enabledServices.fire ? Math.round(91 * fundRatio) : 0,
        sanitationPct: this.tuning.enabledServices.sanitation ? Math.round(86 * fundRatio) : 0,
      },
      history: this.history.slice(-60),
      activeCityEvent: this.activeCityEvent,
      ...(() => {
        const cal = this.getCalendarInfo(_day);
        const moneyDriftCents = totalCirculation - this.baselineTotalMoneyCents;
        const conservationPct =
          this.baselineTotalMoneyCents > 0
            ? Number(((totalCirculation / this.baselineTotalMoneyCents) * 100).toFixed(2))
            : 100.0;
        return {
          calendarYear: cal.calendarYear,
          season: cal.season,
          dayOfYear: cal.dayOfYear,
          economicPhase: cal.economicPhase,
          totalMoneyBaselineCents: this.baselineTotalMoneyCents,
          moneyDriftCents,
          conservationPct,
        };
      })(),
    };
  }

  public serialize(): PersistedSocietyState {
    return {
      government: {
        ...this.government,
        serviceBudgets: { ...this.government.serviceBudgets },
      },
      supplyChain: { ...this.supplyChain },
      transit: { ...this.transit },
      history: this.history.slice(-60),
      lastSocietyDay: this.lastSocietyDay,
      nextEventDay: this.nextEventDay,
      activeCityEvent: this.activeCityEvent,
      totalMoneyBaselineCents: this.baselineTotalMoneyCents,
    };
  }
}
