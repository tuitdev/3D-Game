import {
  CITY_BUILDINGS,
  CITY_OCCUPATIONS,
  CITY_ROAD_RECTS,
  DISTRICT_MAP,
  HOME_IDS,
  WORKPLACE_IDS,
  clearCustomBuildingDefs,
  clearCustomRoadLinks,
  getBuildingDef,
  registerCustomBuildingDef,
  registerCustomRoadLink,
  unregisterCustomBuildingDef,
  unregisterCustomRoadLink,
} from '../data/citySimulation';
import { OCCUPATION_ECONOMY, formatWholeDollars } from '../data/economyConfig';
import {
  BuildingDef,
  BuildingFinanceState,
  BuildingId,
  CitizenInteractionResult,
  CitizenRecord,
  CitizenRelationRecord,
  CustomBuildingBlueprint,
  CustomBuildingCategory,
  CustomBuildingRecord,
  CustomRoadRecord,
  DistrictId,
  HybridSandboxSnapshot,
  OccupationId,
  PersistedHybridState,
  PlayerFinanceEntry,
  PlayerInvestment,
  PlayerLoan,
  PlayerOwnedBusiness,
  PlayerRole,
  PlayerVehicleRecord,
  RealismPreset,
  SandboxConfig,
} from '../types/vending';
import { AutonomousSocietyEngine } from './autonomousSociety';

export const PLAYER_ROLES: Array<{
  id: PlayerRole;
  label: string;
  shortLabel: string;
  tagline: string;
  privilegeLevel: 'gameplay' | 'civic' | 'developer';
  perks: string[];
}> = [
  {
    id: 'citizen',
    label: 'Citizen Mode',
    shortLabel: 'Citizen',
    tagline: 'Work jobs, shop, socialize & build personal wealth.',
    privilegeLevel: 'gameplay',
    perks: ['Hold daily city employment & draw salary', 'Talk, befriend & gift real AI citizens', 'Own vehicles & grow personal savings'],
  },
  {
    id: 'business_owner',
    label: 'Business Owner',
    shortLabel: 'Business',
    tagline: 'Launch shops, hire AI staff & earn real operating profit.',
    privilegeLevel: 'gameplay',
    perks: ['Acquire or found commercial & food venues', 'Hire AI citizens, set daily wages & prices', 'Manage supply inventory & expand capacity'],
  },
  {
    id: 'real_estate_investor',
    label: 'Real Estate Investor',
    shortLabel: 'Investor',
    tagline: 'Buy city properties, collect closed-loop rent & equity dividends.',
    privilegeLevel: 'gameplay',
    perks: ['Acquire homes & commercial estates', 'Collect real tenant rental yields daily', 'Invest equity in profitable AI businesses'],
  },
  {
    id: 'entrepreneur',
    label: 'Entrepreneur & Builder',
    shortLabel: 'Builder',
    tagline: 'Develop empty lots, construct districts & lay new city roads.',
    privilegeLevel: 'gameplay',
    perks: ['Construct new buildings across 6 categories', 'Place streets & avenues extending navigation', 'Upgrade structures for higher staff & housing'],
  },
  {
    id: 'city_admin',
    label: 'City Administrator',
    shortLabel: 'City Admin',
    tagline: 'Tune infrastructure, transit, public services & economic balance.',
    privilegeLevel: 'civic',
    perks: ['Manage municipal service funding & policies', 'Approve autonomous city development projects', 'Full cross-link into 13-section Admin Command'],
  },
  {
    id: 'mayor',
    label: 'Mayor Mode',
    shortLabel: 'Mayor',
    tagline: 'Enact tax policies, fund public works & steer city growth.',
    privilegeLevel: 'civic',
    perks: ['Set income, corporate, sales & property taxes', 'Trigger civic festivals & public works initiatives', 'Allocate public safety, health & school budgets'],
  },
  {
    id: 'developer',
    label: 'Developer / Sandbox Mode',
    shortLabel: 'Developer',
    tagline: 'Unrestricted construction, instant testing & sandbox overrides.',
    privilegeLevel: 'developer',
    perks: ['Optional unlimited funds & instant construction', 'Inspect live conservation & physics diagnostics', 'Test rapid economic & urban growth experiments'],
  },
];

export const BLUEPRINT_CATALOG: CustomBuildingBlueprint[] = [
  {
    id: 'bp_townhouse',
    name: 'Garden Townhouse',
    category: 'residential',
    kind: 'home',
    defaultDistrictId: 'residential',
    size: [7.5, 7.6, 7.2],
    floors: 2,
    style: 'mediterranean',
    roofStyle: 'pitched',
    interiorCategory: 'home',
    costCents: 4200000, // $42,000
    buildDurationSec: 12,
    upkeepDailyCents: 1800,
    desiredStaff: 0,
    residentialCapacity: 6,
    bodyColor: 0xfde68a,
    accentColor: 0xc2410c,
    description: '2-story warm family residence housing up to 6 residents.',
  },
  {
    id: 'bp_apartment',
    name: 'Skyrise Residence',
    category: 'residential',
    kind: 'home',
    defaultDistrictId: 'residential',
    size: [11.0, 15.0, 9.5],
    floors: 4,
    style: 'modern_european',
    roofStyle: 'terrace',
    interiorCategory: 'home',
    costCents: 8800000, // $88,000
    buildDurationSec: 18,
    upkeepDailyCents: 4200,
    desiredStaff: 0,
    residentialCapacity: 14,
    bodyColor: 0xe2e8f0,
    accentColor: 0x0ea5e9,
    description: '4-floor urban apartment block with high rental yield.',
  },
  {
    id: 'bp_bistro',
    name: 'Artisan Bistro & Café',
    category: 'commercial',
    kind: 'shop',
    defaultDistrictId: 'commercial',
    size: [8.5, 6.8, 7.5],
    floors: 2,
    style: 'historic_european',
    roofStyle: 'mansard',
    interiorCategory: 'restaurant',
    costCents: 3500000, // $35,000
    buildDurationSec: 10,
    upkeepDailyCents: 4800,
    desiredStaff: 3,
    residentialCapacity: 0,
    bodyColor: 0xfed7aa,
    accentColor: 0xe11d48,
    description: 'High-footfall dining venue serving citizens morning through night.',
  },
  {
    id: 'bp_supermarket',
    name: 'FreshCo Supermarket',
    category: 'commercial',
    kind: 'shop',
    defaultDistrictId: 'commercial',
    size: [12.5, 7.2, 10.0],
    floors: 1,
    style: 'modern_european',
    roofStyle: 'flat',
    interiorCategory: 'retail',
    costCents: 6400000, // $64,000
    buildDurationSec: 15,
    upkeepDailyCents: 6500,
    desiredStaff: 5,
    residentialCapacity: 0,
    bodyColor: 0xf1f5f9,
    accentColor: 0x10b981,
    description: 'Anchor grocery hub with 200-unit shelf capacity & strong steady demand.',
  },
  {
    id: 'bp_logistics',
    name: 'Metro Logistics Depot',
    category: 'industrial',
    kind: 'workplace',
    defaultDistrictId: 'industrial',
    size: [13.5, 8.2, 10.5],
    floors: 2,
    style: 'industrial',
    roofStyle: 'sawtooth',
    interiorCategory: 'industrial',
    costCents: 7200000, // $72,000
    buildDurationSec: 16,
    upkeepDailyCents: 5800,
    desiredStaff: 6,
    residentialCapacity: 0,
    bodyColor: 0xcbd5e1,
    accentColor: 0xeab308,
    description: 'B2B supply warehouse & freight hub creating high-wage jobs.',
  },
  {
    id: 'bp_hotel',
    name: 'Grand Horizon Hotel',
    category: 'hospitality',
    kind: 'workplace',
    defaultDistrictId: 'entertainment',
    size: [12.0, 16.8, 10.0],
    floors: 5,
    style: 'luxury_residential',
    roofStyle: 'mansard',
    interiorCategory: 'hotel',
    costCents: 11500000, // $115,000
    buildDurationSec: 22,
    upkeepDailyCents: 7800,
    desiredStaff: 7,
    residentialCapacity: 0,
    bodyColor: 0xfef3c7,
    accentColor: 0xd946ef,
    description: '5-floor luxury hospitality tower attracting VIP & tourist traffic.',
  },
  {
    id: 'bp_clinic',
    name: 'Community Health Clinic',
    category: 'service',
    kind: 'service',
    defaultDistrictId: 'government',
    size: [10.0, 8.8, 8.5],
    floors: 2,
    style: 'modern_european',
    roofStyle: 'flat',
    interiorCategory: 'public',
    costCents: 5800000, // $58,000
    buildDurationSec: 14,
    upkeepDailyCents: 5200,
    desiredStaff: 4,
    residentialCapacity: 0,
    bodyColor: 0xf8fafc,
    accentColor: 0xef4444,
    description: 'Neighborhood medical center boosting citizen health & safety.',
  },
  {
    id: 'bp_tech_hub',
    name: 'Civic Innovation Center',
    category: 'public',
    kind: 'workplace',
    defaultDistrictId: 'business',
    size: [11.5, 14.2, 9.5],
    floors: 4,
    style: 'modern_european',
    roofStyle: 'terrace',
    interiorCategory: 'office',
    costCents: 9400000, // $94,000
    buildDurationSec: 20,
    upkeepDailyCents: 6400,
    desiredStaff: 6,
    residentialCapacity: 0,
    bodyColor: 0xdbeafe,
    accentColor: 0x3b82f6,
    description: 'Glass commercial office tower for tech, accounting & entrepreneurship.',
  },
];

export const VEHICLE_CATALOG: Array<{
  kind: PlayerVehicleRecord['kind'];
  name: string;
  priceCents: number;
  dailyIncomeCents: number;
  dailyUpkeepCents: number;
  description: string;
}> = [
  {
    kind: 'ev_coupe',
    name: 'VoltCity EV Coupe',
    priceCents: 850000, // $8,500
    dailyIncomeCents: 4500,
    dailyUpkeepCents: 900,
    description: 'Agile electric commuter with rideshare earnings ($36/day net).',
  },
  {
    kind: 'sedan',
    name: 'Metro Executive Sedan',
    priceCents: 1450000, // $14,500
    dailyIncomeCents: 8200,
    dailyUpkeepCents: 1600,
    description: 'Premium taxi-fleet sedan serving Business & Vatican corridors ($66/day net).',
  },
  {
    kind: 'van',
    name: 'SwiftCargo Delivery Van',
    priceCents: 2100000, // $21,000
    dailyIncomeCents: 12500,
    dailyUpkeepCents: 2400,
    description: 'Commercial courier vehicle carrying retail restocks ($101/day net).',
  },
  {
    kind: 'truck',
    name: 'Titan Heavy Freight Truck',
    priceCents: 3800000, // $38,000
    dailyIncomeCents: 24000,
    dailyUpkeepCents: 4500,
    description: 'Industrial B2B hauler linking factories & supermarkets ($195/day net).',
  },
];

export const DEFAULT_SANDBOX_CONFIG: SandboxConfig = {
  realismPreset: 'realistic',
  unlimitedFunds: false,
  instantConstruction: false,
  autonomousDevelopmentEnabled: true,
  populationGrowthRate: 1.0,
  difficulty: 'normal',
  aiIntensity: 'normal',
};

const MAX_FINANCE_LEDGER = 60;

export function getPropertyMarketPriceCents(def: BuildingDef): number {
  const baseArea = def.size[0] * def.size[2];
  const floorMult = Math.max(1, def.floors * 0.72);
  const kindMult =
    def.kind === 'home'
      ? def.homeTier === 'luxury'
        ? 1.55
        : def.homeTier === 'premium'
          ? 1.25
          : 0.9
      : def.kind === 'shop'
        ? 1.3
        : 1.15;
  return Math.max(1800000, Math.round((baseArea * 42000 * floorMult * kindMult) / 10000) * 10000);
}

export class HybridSandboxEngine {
  public role: PlayerRole = 'citizen';
  public playerBalanceCents = 2500000; // $25,000 starting personal capital
  public savingsCents = 1000000; // $10,000 bank savings
  public bankReserveCents = 30000000; // $300,000 local banking liquidity pool
  public dailyIncomeCents = 0;
  public dailyExpenseCents = 0;
  public lastHybridDay = 1;

  public playerJobOccupation: OccupationId | null = 'shopkeeper';
  public playerJobBuildingId: BuildingId | null = 'shop';
  public playerHomeId: BuildingId | null = 'home_maple';

  public playerHealth = 92;
  public playerEnergy = 88;
  public playerHunger = 84;
  public playerHappiness = 86;

  public ownedPropertyIds: BuildingId[] = [];
  public ownedBusinesses: PlayerOwnedBusiness[] = [];
  public investments: PlayerInvestment[] = [];
  public loans: PlayerLoan[] = [];
  public vehicles: PlayerVehicleRecord[] = [];
  public customBuildings: CustomBuildingRecord[] = [];
  public customRoads: CustomRoadRecord[] = [];
  public relations: Record<string, CitizenRelationRecord> = {};
  public financeHistory: PlayerFinanceEntry[] = [];
  public sandboxConfig: SandboxConfig = { ...DEFAULT_SANDBOX_CONFIG };
  public nextCustomSeq = 1;
  private autoDevCooldownDays = 4;

  // Hooks fired into VendingShopScene so 3D geometry & colliders stay synchronized
  public onCustomBuildingSynced?: (record: CustomBuildingRecord) => void;
  public onCustomBuildingRemoved?: (id: BuildingId) => void;
  public onCustomRoadAdded?: (road: CustomRoadRecord) => void;
  public onCustomRoadRemoved?: (id: string) => void;

  constructor(saved?: PersistedHybridState, currentDay = 1) {
    clearCustomBuildingDefs();
    clearCustomRoadLinks();

    if (saved && typeof saved === 'object') {
      this.role = saved.role ?? 'citizen';
      this.playerBalanceCents = Math.max(0, Math.round(saved.playerBalanceCents ?? 2500000));
      this.savingsCents = Math.max(0, Math.round(saved.savingsCents ?? 1000000));
      this.bankReserveCents = Math.max(0, Math.round(saved.bankReserveCents ?? 30000000));
      this.dailyIncomeCents = Math.max(0, Math.round(saved.dailyIncomeCents ?? 0));
      this.dailyExpenseCents = Math.max(0, Math.round(saved.dailyExpenseCents ?? 0));
      this.lastHybridDay = Math.max(1, saved.lastHybridDay ?? currentDay);
      this.playerJobOccupation = saved.playerJobOccupation ?? null;
      this.playerJobBuildingId = saved.playerJobBuildingId ?? null;
      this.playerHomeId = saved.playerHomeId ?? HOME_IDS[0] ?? null;
      this.playerHealth = saved.playerHealth ?? 92;
      this.playerEnergy = saved.playerEnergy ?? 88;
      this.playerHunger = saved.playerHunger ?? 84;
      this.playerHappiness = saved.playerHappiness ?? 86;
      this.ownedPropertyIds = Array.isArray(saved.ownedPropertyIds) ? [...saved.ownedPropertyIds] : [];
      this.ownedBusinesses = Array.isArray(saved.ownedBusinesses) ? saved.ownedBusinesses.map((b) => ({ ...b })) : [];
      this.investments = Array.isArray(saved.investments) ? saved.investments.map((i) => ({ ...i })) : [];
      this.loans = Array.isArray(saved.loans) ? saved.loans.map((l) => ({ ...l })) : [];
      this.vehicles = Array.isArray(saved.vehicles) ? saved.vehicles.map((v) => ({ ...v })) : [];
      this.customBuildings = Array.isArray(saved.customBuildings)
        ? saved.customBuildings.map((b) => ({ ...b }))
        : [];
      this.customRoads = Array.isArray(saved.customRoads) ? saved.customRoads.map((r) => ({ ...r })) : [];
      this.relations = saved.relations ? { ...saved.relations } : {};
      this.financeHistory = Array.isArray(saved.financeHistory) ? saved.financeHistory.slice(0, MAX_FINANCE_LEDGER) : [];
      this.sandboxConfig = { ...DEFAULT_SANDBOX_CONFIG, ...(saved.sandboxConfig ?? {}) };
      this.nextCustomSeq = Math.max(1, saved.nextCustomSeq ?? 1);

      // Re-register persisted custom buildings & roads into shared simulation registries
      for (const cb of this.customBuildings) {
        registerCustomBuildingDef(this.toBuildingDef(cb));
      }
      for (const cr of this.customRoads) {
        registerCustomRoadLink({ id: cr.id, x1: cr.x1, z1: cr.z1, x2: cr.x2, z2: cr.z2 });
      }
    } else {
      this.lastHybridDay = currentDay;
      this.logFinance(currentDay, 'wage', 'Initial citizen savings & starter capital', 2500000);
    }
  }

  public getClosedLoopPoolCents(): number {
    return this.playerBalanceCents + this.savingsCents + this.bankReserveCents;
  }

  public isCheatEnabled(cheat: 'unlimitedFunds' | 'instantConstruction'): boolean {
    const devOrSandbox = this.role === 'developer' || this.sandboxConfig.realismPreset === 'sandbox';
    if (!devOrSandbox) return false;
    return cheat === 'unlimitedFunds' ? this.sandboxConfig.unlimitedFunds : this.sandboxConfig.instantConstruction;
  }

  public canModifyMayorPolicy(): boolean {
    return this.role === 'mayor' || this.role === 'city_admin' || this.role === 'developer';
  }

  private logFinance(
    day: number,
    category: PlayerFinanceEntry['category'],
    description: string,
    amountCents: number
  ): void {
    this.financeHistory.unshift({
      id: `hf-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      day,
      category,
      description,
      amountCents: Math.round(amountCents),
    });
    if (this.financeHistory.length > MAX_FINANCE_LEDGER) {
      this.financeHistory.length = MAX_FINANCE_LEDGER;
    }
  }

  public setRole(role: PlayerRole, society: AutonomousSocietyEngine): void {
    this.role = role;
    // Reset developer cheats automatically when switching to a strict role on Realistic preset
    if (role !== 'developer' && this.sandboxConfig.realismPreset !== 'sandbox') {
      this.sandboxConfig.unlimitedFunds = false;
      this.sandboxConfig.instantConstruction = false;
    }
    society.logAudit('admin', 'hybrid', 'Switch Role', `Active player role changed to ${role}`);
  }

  public applySandboxConfig(patch: Partial<SandboxConfig>, society: AutonomousSocietyEngine): void {
    const next = { ...this.sandboxConfig, ...patch };
    if (patch.realismPreset === 'realistic') {
      next.unlimitedFunds = false;
      next.instantConstruction = false;
      next.difficulty = 'normal';
    } else if (patch.realismPreset === 'relaxed') {
      next.unlimitedFunds = false;
      next.difficulty = 'casual';
    } else if (patch.realismPreset === 'sandbox') {
      // Allow sandbox toggles when in sandbox preset
      next.realismPreset = 'sandbox';
    }
    this.sandboxConfig = next;
    society.logAudit('admin', 'hybrid', 'Sandbox Config', `${next.realismPreset} · autoDev=${next.autonomousDevelopmentEnabled}`);
  }

  public developerGrantCash(
    amountCents: number,
    day: number,
    society: AutonomousSocietyEngine
  ): { ok: boolean; message: string } {
    if (this.role !== 'developer' && this.sandboxConfig.realismPreset !== 'sandbox') {
      return { ok: false, message: 'Switch to Developer or Sandbox preset to grant cash.' };
    }
    const delta = Math.round(amountCents);
    if (delta === 0) return { ok: false, message: 'Invalid grant amount.' };
    const nextBal = Math.max(0, this.playerBalanceCents + delta);
    const actual = nextBal - this.playerBalanceCents;
    this.playerBalanceCents = nextBal;
    society.adjustBaseline(actual);
    this.logFinance(day, 'cheat', `Sandbox Developer Grant (${actual >= 0 ? '+' : ''}${formatWholeDollars(actual)})`, actual);
    society.logAudit('admin', 'hybrid', 'Dev Cash Grant', `${actual >= 0 ? '+' : ''}${formatWholeDollars(actual)}`);
    return { ok: true, message: `Developer grant applied: ${actual >= 0 ? '+' : ''}${formatWholeDollars(actual)}.` };
  }

  private spendPlayerFunds(
    amountCents: number,
    society: AutonomousSocietyEngine,
    finMap: Record<string, BuildingFinanceState>,
    recipient: 'gov' | 'contractor' | 'market' | 'garage' | 'bank',
    day: number,
    category: PlayerFinanceEntry['category'],
    description: string
  ): boolean {
    const cost = Math.max(0, Math.round(amountCents));
    if (cost === 0) return true;

    if (this.isCheatEnabled('unlimitedFunds') && this.playerBalanceCents < cost) {
      const topUp = cost - this.playerBalanceCents;
      this.playerBalanceCents += topUp;
      society.adjustBaseline(topUp);
    }

    if (this.playerBalanceCents < cost) return false;
    this.playerBalanceCents -= cost;
    this.dailyExpenseCents += cost;

    if (recipient === 'gov') {
      society.government.treasuryCents += cost;
    } else if (recipient === 'bank') {
      this.bankReserveCents += cost;
    } else if (recipient === 'garage' && finMap.garage) {
      finMap.garage.treasuryCents += cost;
      finMap.garage.dailyRevenueCents += cost;
    } else if (recipient === 'market' && finMap.market) {
      finMap.market.treasuryCents += cost;
      finMap.market.dailyRevenueCents += cost;
    } else {
      const permitFee = Math.round(cost * 0.25);
      const builderFee = cost - permitFee;
      society.government.treasuryCents += permitFee;
      const target = finMap.site ?? finMap.indu_001 ?? finMap.garage;
      if (target) {
        target.treasuryCents += builderFee;
        target.dailyRevenueCents += builderFee;
      } else {
        society.government.treasuryCents += builderFee;
      }
    }

    this.logFinance(day, category, description, -cost);
    return true;
  }

  // ============================================================================
  // 1. PLAYER CITIZEN LIFE, JOBS, VEHICLES, SAVINGS & LOANS
  // ============================================================================

  public takePlayerJob(
    occ: OccupationId,
    buildingId: BuildingId,
    day: number
  ): { ok: boolean; message: string } {
    const def = getBuildingDef(buildingId);
    const jobDef = CITY_OCCUPATIONS[occ];
    this.playerJobOccupation = occ;
    this.playerJobBuildingId = buildingId;
    const wage = OCCUPATION_ECONOMY[occ]?.dailyWageCents ?? 15000;
    this.logFinance(day, 'wage', `Started ${jobDef.shortTitle} position at ${def.shortLabel}`, 0);
    return { ok: true, message: `Hired as ${jobDef.title} at ${def.shortLabel} (${formatWholeDollars(wage)}/day).` };
  }

  public performCitizenAction(
    action: 'eat_meal' | 'rest_home' | 'work_shift',
    day: number,
    society: AutonomousSocietyEngine,
    finMap: Record<string, BuildingFinanceState>
  ): { ok: boolean; message: string } {
    if (action === 'eat_meal') {
      const mealCost = 1800; // $18
      if (!this.spendPlayerFunds(mealCost, society, finMap, 'market', day, 'living', 'Bought fresh meal at Market')) {
        return { ok: false, message: 'Need $18 to buy a meal.' };
      }
      this.playerHunger = Math.min(100, this.playerHunger + 28);
      this.playerHealth = Math.min(100, this.playerHealth + 4);
      this.playerHappiness = Math.min(100, this.playerHappiness + 5);
      return { ok: true, message: 'Enjoyed a hot meal (-$18 · Hunger +28%).' };
    }
    if (action === 'rest_home') {
      this.playerEnergy = Math.min(100, this.playerEnergy + 34);
      this.playerHealth = Math.min(100, this.playerHealth + 6);
      this.playerHappiness = Math.min(100, this.playerHappiness + 4);
      return { ok: true, message: 'Rested at residence (Energy +34%, Health +6%).' };
    }
    // Work manual shift
    const occ = this.playerJobOccupation ?? 'office_worker';
    const bId = this.playerJobBuildingId ?? 'office';
    const employer = finMap[bId];
    const wageBase = OCCUPATION_ECONOMY[occ]?.dailyWageCents ?? 15000;
    const gross = Math.round(wageBase * 0.65); // Half-day bonus shift
    const available = employer ? Math.min(employer.treasuryCents, gross) : 0;
    const paidFromGov = available < gross ? Math.min(society.government.treasuryCents, gross - available) : 0;
    const totalGross = available + paidFromGov;
    if (totalGross <= 0 || this.playerEnergy < 12) {
      return {
        ok: false,
        message: this.playerEnergy < 12 ? 'Too tired — rest at home first!' : 'Employer treasury temporarily low.',
      };
    }
    if (employer && available > 0) {
      employer.treasuryCents -= available;
      employer.dailyWagesPaidCents += available;
    }
    if (paidFromGov > 0) {
      society.government.treasuryCents -= paidFromGov;
    }
    const tax = Math.round(totalGross * society.government.incomeTaxRate);
    const net = totalGross - tax;
    society.government.treasuryCents += tax;
    society.government.dailyTaxRevenueCents += tax;
    this.playerBalanceCents += net;
    this.dailyIncomeCents += net;
    this.playerEnergy = Math.max(0, this.playerEnergy - 18);
    this.playerHunger = Math.max(0, this.playerHunger - 10);
    this.logFinance(day, 'wage', `Completed shift at ${getBuildingDef(bId).shortLabel} (net after tax)`, net);
    return {
      ok: true,
      message: `Shift complete! Earned +${formatWholeDollars(net)} net (tax ${formatWholeDollars(tax)}).`,
    };
  }

  public buyPlayerVehicle(
    kind: PlayerVehicleRecord['kind'],
    day: number,
    society: AutonomousSocietyEngine,
    finMap: Record<string, BuildingFinanceState>
  ): { ok: boolean; message: string } {
    const spec = VEHICLE_CATALOG.find((v) => v.kind === kind);
    if (!spec) return { ok: false, message: 'Unknown vehicle model.' };
    if (!this.spendPlayerFunds(spec.priceCents, society, finMap, 'garage', day, 'property', `Purchased ${spec.name}`)) {
      return { ok: false, message: `Need ${formatWholeDollars(spec.priceCents)} for ${spec.name}.` };
    }
    this.vehicles.push({
      id: `pveh-${this.vehicles.length + 1}-${day}`,
      name: spec.name,
      kind: spec.kind,
      purchasePriceCents: spec.priceCents,
      dailyIncomeCents: spec.dailyIncomeCents,
      dailyUpkeepCents: spec.dailyUpkeepCents,
      purchasedDay: day,
    });
    society.logAudit('admin', 'hybrid', 'Buy Vehicle', `${spec.name} (${formatWholeDollars(spec.priceCents)})`);
    return { ok: true, message: `Bought ${spec.name}! Net fleet profit +${formatWholeDollars(spec.dailyIncomeCents - spec.dailyUpkeepCents)}/day.` };
  }

  public depositToSavings(amountCents: number, day: number): { ok: boolean; message: string } {
    const amt = Math.round(amountCents);
    if (amt <= 0 || this.playerBalanceCents < amt) return { ok: false, message: 'Insufficient liquid balance.' };
    this.playerBalanceCents -= amt;
    this.savingsCents += amt;
    this.logFinance(day, 'loan', `Transferred to Savings Account`, -amt);
    return { ok: true, message: `Deposited ${formatWholeDollars(amt)} into savings.` };
  }

  public withdrawFromSavings(amountCents: number, day: number): { ok: boolean; message: string } {
    const amt = Math.min(this.savingsCents, Math.round(amountCents));
    if (amt <= 0) return { ok: false, message: 'No savings available to withdraw.' };
    this.savingsCents -= amt;
    this.playerBalanceCents += amt;
    this.logFinance(day, 'loan', `Withdrew from Savings Account`, amt);
    return { ok: true, message: `Withdrew ${formatWholeDollars(amt)} to personal wallet.` };
  }

  public takeBankLoan(amountCents: number, day: number): { ok: boolean; message: string } {
    const amt = Math.round(amountCents);
    if (amt <= 0 || this.loans.length >= 4) {
      return { ok: false, message: this.loans.length >= 4 ? 'Maximum 4 active bank loans reached.' : 'Invalid loan amount.' };
    }
    if (this.bankReserveCents < amt) {
      return { ok: false, message: 'City Bank reserve liquidity reached; repay existing loans first.' };
    }
    this.bankReserveCents -= amt;
    this.playerBalanceCents += amt;
    const totalPayable = Math.round(amt * 1.12); // 12% fixed term interest
    const dailyPaymentCents = Math.max(5000, Math.round(totalPayable / 20));
    this.loans.push({
      id: `loan-${Date.now().toString(36)}`,
      lenderName: 'CoinDrop Municipal Bank',
      principalCents: amt,
      remainingCents: totalPayable,
      dailyInterestRate: 0.006,
      dailyPaymentCents,
      takenDay: day,
    });
    this.logFinance(day, 'loan', `Municipal Bank Loan proceeds`, amt);
    return { ok: true, message: `Approved ${formatWholeDollars(amt)} loan! Repaying ${formatWholeDollars(dailyPaymentCents)}/day.` };
  }

  public repayBankLoan(loanId: string, amountCents: number, day: number): { ok: boolean; message: string } {
    const idx = this.loans.findIndex((l) => l.id === loanId);
    if (idx < 0) return { ok: false, message: 'Loan not found.' };
    const loan = this.loans[idx];
    const pay = Math.min(loan.remainingCents, this.playerBalanceCents, Math.round(amountCents));
    if (pay <= 0) return { ok: false, message: 'Insufficient funds to repay loan.' };
    this.playerBalanceCents -= pay;
    this.bankReserveCents += pay;
    loan.remainingCents -= pay;
    this.logFinance(day, 'loan', `Loan repayment (${loan.lenderName})`, -pay);
    if (loan.remainingCents <= 0) {
      this.loans.splice(idx, 1);
      return { ok: true, message: `Paid off loan in full (-${formatWholeDollars(pay)})!` };
    }
    return { ok: true, message: `Paid ${formatWholeDollars(pay)} (${formatWholeDollars(loan.remainingCents)} remaining).` };
  }

  // ============================================================================
  // 2. REAL ESTATE PROPERTIES & EQUITY INVESTMENTS
  // ============================================================================

  public buyProperty(
    buildingId: BuildingId,
    day: number,
    society: AutonomousSocietyEngine,
    finMap: Record<string, BuildingFinanceState>
  ): { ok: boolean; message: string } {
    if (this.ownedPropertyIds.includes(buildingId)) {
      return { ok: false, message: 'You already own this property.' };
    }
    const def = getBuildingDef(buildingId);
    const price = getPropertyMarketPriceCents(def);
    if (!this.spendPlayerFunds(price, society, finMap, 'gov', day, 'property', `Bought ${def.shortLabel} deed`)) {
      return { ok: false, message: `Need ${formatWholeDollars(price)} to acquire ${def.shortLabel}.` };
    }
    this.ownedPropertyIds.push(buildingId);
    if (def.kind === 'home') {
      this.playerHomeId = buildingId;
    }
    society.logAudit('admin', 'hybrid', 'Buy Property', `${def.shortLabel} for ${formatWholeDollars(price)}`);
    return { ok: true, message: `Acquired ${def.name} for ${formatWholeDollars(price)}!` };
  }

  public sellProperty(
    buildingId: BuildingId,
    day: number,
    society: AutonomousSocietyEngine
  ): { ok: boolean; message: string } {
    const idx = this.ownedPropertyIds.indexOf(buildingId);
    if (idx < 0) return { ok: false, message: 'You do not own this property.' };
    const def = getBuildingDef(buildingId);
    const resale = Math.round(getPropertyMarketPriceCents(def) * 0.88);
    const paidFromGov = Math.min(society.government.treasuryCents, resale);
    const paidFromBank = resale - paidFromGov;
    if (paidFromBank > this.bankReserveCents) {
      return { ok: false, message: 'Municipal market reserve is temporarily tight.' };
    }
    society.government.treasuryCents -= paidFromGov;
    this.bankReserveCents -= paidFromBank;
    this.playerBalanceCents += resale;
    this.ownedPropertyIds.splice(idx, 1);
    this.logFinance(day, 'property', `Sold ${def.shortLabel} deed`, resale);
    return { ok: true, message: `Sold ${def.name} for +${formatWholeDollars(resale)}.` };
  }

  public investInBusiness(
    buildingId: BuildingId,
    amountCents: number,
    day: number,
    society: AutonomousSocietyEngine,
    finMap: Record<string, BuildingFinanceState>
  ): { ok: boolean; message: string } {
    const bf = finMap[buildingId];
    if (!bf) return { ok: false, message: 'Building is not an active business.' };
    const amt = Math.round(amountCents);
    if (amt < 100000) return { ok: false, message: 'Minimum business investment is $1,000.' };

    if (this.isCheatEnabled('unlimitedFunds') && this.playerBalanceCents < amt) {
      const topUp = amt - this.playerBalanceCents;
      this.playerBalanceCents += topUp;
      society.adjustBaseline(topUp);
    }
    if (this.playerBalanceCents < amt) return { ok: false, message: 'Insufficient balance to invest.' };

    const def = getBuildingDef(buildingId);
    this.playerBalanceCents -= amt;
    this.dailyExpenseCents += amt;
    bf.treasuryCents += amt;
    if (bf.closedForBusiness && bf.treasuryCents > 50000) {
      bf.closedForBusiness = false;
      bf.closedReason = undefined;
    }

    const existing = this.investments.find((i) => i.buildingId === buildingId);
    const addedShare = Math.min(0.4, Number((amt / Math.max(2500000, amt + bf.treasuryCents)).toFixed(3)));
    if (existing) {
      existing.investedCents += amt;
      existing.equityShare = Math.min(0.49, Number((existing.equityShare + addedShare).toFixed(3)));
    } else {
      this.investments.push({
        buildingId,
        buildingName: def.shortLabel,
        investedCents: amt,
        equityShare: Math.max(0.05, addedShare),
        dividendsEarnedCents: 0,
      });
    }
    this.logFinance(day, 'dividend', `Invested equity in ${def.shortLabel}`, -amt);
    return { ok: true, message: `Invested ${formatWholeDollars(amt)} in ${def.shortLabel}! Daily dividends active.` };
  }

  public liquidateInvestment(
    buildingId: BuildingId,
    day: number,
    finMap: Record<string, BuildingFinanceState>
  ): { ok: boolean; message: string } {
    const idx = this.investments.findIndex((i) => i.buildingId === buildingId);
    if (idx < 0) return { ok: false, message: 'No stake held in this business.' };
    const inv = this.investments[idx];
    const bf = finMap[buildingId];
    const maxRecover = bf ? Math.min(bf.treasuryCents, inv.investedCents) : 0;
    if (maxRecover <= 0 || !bf) return { ok: false, message: 'Business treasury lacks cash to buy back shares right now.' };
    bf.treasuryCents -= maxRecover;
    this.playerBalanceCents += maxRecover;
    this.investments.splice(idx, 1);
    this.logFinance(day, 'dividend', `Sold stake in ${inv.buildingName}`, maxRecover);
    return { ok: true, message: `Redeemed +${formatWholeDollars(maxRecover)} from ${inv.buildingName}.` };
  }

  // ============================================================================
  // 3. PLAYER BUSINESS OWNERSHIP & MANAGEMENT
  // ============================================================================

  public establishPlayerBusiness(
    buildingId: BuildingId,
    customName: string | undefined,
    initialCapitalCents: number,
    day: number,
    society: AutonomousSocietyEngine,
    finMap: Record<string, BuildingFinanceState>
  ): { ok: boolean; message: string } {
    const def = getBuildingDef(buildingId);
    if (def.kind === 'home') {
      return { ok: false, message: 'Residential buildings cannot open as commercial businesses.' };
    }
    if (this.ownedBusinesses.some((b) => b.buildingId === buildingId)) {
      return { ok: false, message: `${def.shortLabel} is already part of your portfolio.` };
    }

    const setupFee = 2500000; // $25,000 commercial license & lease buyout
    const capital = Math.max(500000, Math.round(initialCapitalCents));
    const totalNeeded = setupFee + capital;

    if (this.isCheatEnabled('unlimitedFunds') && this.playerBalanceCents < totalNeeded) {
      const topUp = totalNeeded - this.playerBalanceCents;
      this.playerBalanceCents += topUp;
      society.adjustBaseline(topUp);
    }
    if (this.playerBalanceCents < totalNeeded) {
      return { ok: false, message: `Need ${formatWholeDollars(totalNeeded)} (fee + working capital).` };
    }

    this.playerBalanceCents -= totalNeeded;
    this.dailyExpenseCents += totalNeeded;
    // Closed-loop: license fee -> gov treasury, capital -> business treasury
    society.government.treasuryCents += setupFee;
    if (!finMap[buildingId]) {
      finMap[buildingId] = {
        treasuryCents: 0,
        dailyRevenueCents: 0,
        dailyWagesPaidCents: 0,
        customersServedToday: 0,
      };
      society.ensureBusinessFields(finMap, day);
    }
    const bf = finMap[buildingId];
    bf.treasuryCents += capital;
    bf.closedForBusiness = false;
    bf.closedReason = undefined;
    bf.inventory = Math.max(bf.inventory ?? 60, bf.maxInventory ?? 100);
    bf.requiredStaff = Math.max(bf.requiredStaff ?? 2, 2);

    const cat: CustomBuildingCategory =
      def.kind === 'shop' ? 'commercial' : def.interiorCategory === 'hotel' ? 'hospitality' : 'service';

    const bizName = customName?.trim() || def.shortLabel;
    this.ownedBusinesses.push({
      buildingId,
      name: bizName,
      category: cat,
      foundedDay: day,
      investedCapitalCents: totalNeeded,
      totalProfitEarnedCents: 0,
      customWageCents: 16500,
    });
    if (!this.ownedPropertyIds.includes(buildingId)) {
      this.ownedPropertyIds.push(buildingId);
    }
    this.logFinance(day, 'business', `Founded/Acquired ${bizName} (${formatWholeDollars(capital)} working capital)`, -totalNeeded);
    society.logAudit('admin', 'hybrid', 'Open Business', `${bizName} (${buildingId})`);
    return { ok: true, message: `${bizName} is now open under your management with ${formatWholeDollars(bf.treasuryCents)} capital!` };
  }

  public hireCitizenToBusiness(
    citizen: CitizenRecord,
    buildingId: BuildingId,
    wageCents: number | undefined,
    finMap: Record<string, BuildingFinanceState>,
    day: number,
    routeBuilder: (fromX: number, fromZ: number, toX: number, toZ: number) => [number, number][]
  ): { ok: boolean; message: string } {
    if (citizen.isAlien) return { ok: false, message: 'Cosmic guests cannot be placed on city payroll.' };
    const def = getBuildingDef(buildingId);
    if (def.kind === 'home') return { ok: false, message: 'Pick a workplace/commercial building.' };
    const bf = finMap[buildingId];
    if (bf && (bf.requiredStaff ?? 2) <= (bf.activeStaff ?? 0)) {
      bf.requiredStaff = (bf.requiredStaff ?? 2) + 1;
    }

    const occ: OccupationId =
      def.interiorCategory === 'restaurant'
        ? 'chef'
        : def.interiorCategory === 'hotel'
          ? 'hotel_receptionist'
          : def.interiorCategory === 'industrial'
            ? 'logistics_worker'
            : def.interiorCategory === 'public'
              ? 'administrator'
              : 'sales_assistant';

    const ownedBiz = this.ownedBusinesses.find((b) => b.buildingId === buildingId);
    const salary = Math.max(
      9000,
      Math.round(wageCents ?? ownedBiz?.customWageCents ?? OCCUPATION_ECONOMY[occ]?.dailyWageCents ?? 15500)
    );

    citizen.isVisitor = false;
    citizen.occupation = occ;
    citizen.workplaceId = buildingId;
    citizen.shiftStartHour = def.openHour;
    citizen.shiftEndHour = def.closeHour >= 24 ? 22 : def.closeHour;
    citizen.dailySalaryCents = salary;
    citizen.insideBuilding = false;
    citizen.state = 'commuting_to_work';
    citizen.targetBuildingId = buildingId;
    citizen.activityLabel = `Heading to new job at ${def.shortLabel}`;
    citizen.economyNote = `Hired by Player at ${def.shortLabel} (${formatWholeDollars(salary)}/day)`;
    citizen.routeWaypoints = routeBuilder(citizen.x, citizen.z, def.doorPos[0], def.doorPos[1]);
    if (citizen.needs) {
      citizen.needs.employmentSatisfaction = Math.min(100, citizen.needs.employmentSatisfaction + 22);
      citizen.needs.happiness = Math.min(100, citizen.needs.happiness + 12);
    }

    const rel = this.ensureRelation(citizen.id, day);
    rel.affinity = Math.min(100, rel.affinity + 18);
    rel.interactionsCount += 1;
    rel.lastTalkText = `Excited to start working at ${def.shortLabel}!`;
    return {
      ok: true,
      message: `Hired ${citizen.name} at ${def.shortLabel} (${formatWholeDollars(salary)}/day). Commuting now!`,
    };
  }

  public fireCitizenFromBusiness(
    citizen: CitizenRecord,
    day: number
  ): { ok: boolean; message: string } {
    if (citizen.isAlien) return { ok: false, message: 'Cannot fire a visitor.' };
    const prevWp = citizen.workplaceId ? getBuildingDef(citizen.workplaceId).shortLabel : 'employer';
    citizen.occupation = 'unemployed';
    citizen.workplaceId = null;
    citizen.dailySalaryCents = 0;
    citizen.state = 'at_home';
    citizen.insideBuilding = false;
    citizen.economyNote = `Released from ${prevWp}`;
    if (citizen.needs) {
      citizen.needs.employmentSatisfaction = 25;
      citizen.needs.happiness = Math.max(10, citizen.needs.happiness - 14);
    }
    const rel = this.ensureRelation(citizen.id, day);
    rel.affinity = Math.max(-100, rel.affinity - 16);
    rel.lastTalkText = `Looking for new work after leaving ${prevWp}.`;
    return { ok: true, message: `${citizen.name} removed from ${prevWp} payroll.` };
  }

  public setBusinessWagesAndPrice(
    buildingId: BuildingId,
    priceMultiplier: number,
    dailyWageCents: number,
    citizens: CitizenRecord[],
    finMap: Record<string, BuildingFinanceState>
  ): { ok: boolean; message: string } {
    const bf = finMap[buildingId];
    if (!bf) return { ok: false, message: 'Business not found.' };
    bf.priceMultiplier = Math.max(0.65, Math.min(2.2, Number(priceMultiplier.toFixed(2))));
    const clampedWage = Math.max(8000, Math.min(45000, Math.round(dailyWageCents)));
    const owned = this.ownedBusinesses.find((b) => b.buildingId === buildingId);
    if (owned) owned.customWageCents = clampedWage;
    let updatedStaff = 0;
    for (let i = 0; i < citizens.length; i++) {
      if (citizens[i].workplaceId === buildingId) {
        citizens[i].dailySalaryCents = clampedWage;
        updatedStaff += 1;
      }
    }
    return {
      ok: true,
      message: `Updated ${getBuildingDef(buildingId).shortLabel}: price ${bf.priceMultiplier}× · ${updatedStaff} staff at ${formatWholeDollars(clampedWage)}/day.`,
    };
  }

  public restockBusinessFromPlayer(
    buildingId: BuildingId,
    units: number,
    day: number,
    society: AutonomousSocietyEngine,
    finMap: Record<string, BuildingFinanceState>
  ): { ok: boolean; message: string } {
    const bf = finMap[buildingId];
    if (!bf) return { ok: false, message: 'Business not found.' };
    const safeUnits = Math.max(10, Math.min(120, Math.round(units)));
    const costCents = safeUnits * 85; // $0.85 wholesale unit
    if (!this.spendPlayerFunds(costCents, society, finMap, 'market', day, 'business', `Wholesale stock (${safeUnits}u) for ${getBuildingDef(buildingId).shortLabel}`)) {
      return { ok: false, message: `Need ${formatWholeDollars(costCents)} to restock.` };
    }
    bf.inventory = Math.min((bf.maxInventory ?? 120) + 40, (bf.inventory ?? 0) + safeUnits);
    return { ok: true, message: `Delivered +${safeUnits} stock units (-${formatWholeDollars(costCents)}).` };
  }

  public expandPlayerBusiness(
    buildingId: BuildingId,
    day: number,
    society: AutonomousSocietyEngine,
    finMap: Record<string, BuildingFinanceState>
  ): { ok: boolean; message: string } {
    const bf = finMap[buildingId];
    if (!bf) return { ok: false, message: 'Business not found.' };
    const expandCost = 1800000; // $18,000
    if (!this.spendPlayerFunds(expandCost, society, finMap, 'contractor', day, 'business', `Expanded ${getBuildingDef(buildingId).shortLabel} capacity`)) {
      return { ok: false, message: `Need ${formatWholeDollars(expandCost)} to expand.` };
    }
    bf.maxInventory = (bf.maxInventory ?? 100) + 60;
    bf.inventory = (bf.inventory ?? 60) + 45;
    bf.requiredStaff = Math.min(20, (bf.requiredStaff ?? 2) + 2);
    return { ok: true, message: `Expanded ${getBuildingDef(buildingId).shortLabel}: +60 storage, +2 job slots!` };
  }

  public withdrawBusinessDividends(
    buildingId: BuildingId,
    amountCents: number,
    day: number,
    finMap: Record<string, BuildingFinanceState>
  ): { ok: boolean; message: string } {
    const bf = finMap[buildingId];
    const owned = this.ownedBusinesses.find((b) => b.buildingId === buildingId);
    if (!bf || !owned) return { ok: false, message: 'Business not owned by player.' };
    const avail = Math.max(0, bf.treasuryCents - 50000); // keep $500 operating buffer
    const take = Math.min(avail, Math.round(amountCents));
    if (take <= 0) return { ok: false, message: 'Reserve $500 operating float before taking dividends.' };
    bf.treasuryCents -= take;
    owned.totalProfitEarnedCents += take;
    this.playerBalanceCents += take;
    this.dailyIncomeCents += take;
    this.logFinance(day, 'business', `Owner draw from ${owned.name}`, take);
    return { ok: true, message: `Withdrew +${formatWholeDollars(take)} profit from ${owned.name}!` };
  }

  // ============================================================================
  // 4. CONSTRUCTION SYSTEM, UPGRADES, DEMOLITION & ROADS
  // ============================================================================

  public findClearBuildSpot(nearX: number, nearZ: number, width: number, depth: number): { x: number; z: number } | null {
    const hw = width / 2 + 1.0;
    const hd = depth / 2 + 1.2;

    const isSpotClear = (cx: number, cz: number): boolean => {
      if (cx < -166 || cx > 166 || cz < 4 || cz > 240) return false;
      // Avoid core Vending Shop storefront & plaza fountain zone
      if (cx > -24 && cx < 26 && cz > -6 && cz < 28) return false;
      // Avoid Vatican Grand Basilica plaza core
      if (Math.abs(cx) < 42 && cz > 172 && cz < 235) return false;

      for (let i = 0; i < CITY_ROAD_RECTS.length; i++) {
        const rd = CITY_ROAD_RECTS[i];
        if (cx + hw > rd.xMin - 0.6 && cx - hw < rd.xMax + 0.6 && cz + hd > rd.zMin - 0.6 && cz - hd < rd.zMax + 0.6) {
          return false;
        }
      }
      for (let i = 0; i < CITY_BUILDINGS.length; i++) {
        const b = CITY_BUILDINGS[i];
        const bw = b.size[0] / 2 + 0.8;
        const bd = b.size[2] / 2 + 1.0;
        if (Math.abs(cx - b.bodyPos[0]) < hw + bw && Math.abs(cz - b.bodyPos[1]) < hd + bd) {
          return false;
        }
      }
      return true;
    };

    const rx = Math.round(nearX * 2) / 2;
    const rz = Math.round(nearZ * 2) / 2;
    if (isSpotClear(rx, rz)) return { x: rx, z: rz };

    const gridCandidates: Array<{ x: number; z: number; distSq: number }> = [];
    for (let z = 4; z <= 240; z += 4) {
      for (let x = -166; x <= 166; x += 4) {
        const dx = x - nearX;
        const dz = z - nearZ;
        gridCandidates.push({ x, z, distSq: dx * dx + dz * dz });
      }
    }
    gridCandidates.sort((a, b) => a.distSq - b.distSq);

    for (let i = 0; i < gridCandidates.length; i++) {
      const pt = gridCandidates[i];
      if (isSpotClear(pt.x, pt.z)) return { x: pt.x, z: pt.z };
    }
    return null;
  }

  public toBuildingDef(rec: CustomBuildingRecord): BuildingDef {
    const halfD = rec.size[2] / 2;
    return {
      id: rec.id,
      name: rec.name,
      shortLabel: rec.name.length > 18 ? `${rec.name.slice(0, 16)}…` : rec.name,
      kind: rec.kind,
      districtId: rec.districtId,
      openHour: rec.kind === 'home' ? 0 : 7,
      closeHour: rec.kind === 'home' ? 24 : 23,
      is24h: rec.kind === 'home' || rec.category === 'hospitality' || rec.category === 'service',
      doorPos: [rec.x, rec.z - halfD - 1.2],
      bodyPos: [rec.x, rec.z],
      size: [...rec.size] as [number, number, number],
      floors: rec.floors,
      style: rec.style,
      roofStyle: rec.roofStyle,
      interiorCategory: rec.interiorCategory,
      homeTier: rec.kind === 'home' ? (rec.floors >= 4 ? 'premium' : 'standard') : undefined,
      residentialCapacity: rec.residentialCapacity,
      enterable: rec.status === 'active',
      hasBalconies: rec.floors >= 2,
      hasGarden: rec.category === 'residential',
      maintenanceCondition: 98,
      ownerName: rec.owner === 'player' ? 'Player Estate' : 'Municipal Dev',
      bodyColor: rec.bodyColor,
      accentColor: rec.accentColor,
      signFg: '#ffffff',
      signText: rec.name.toUpperCase(),
      desiredStaff: rec.desiredStaff,
      facingYaw: Math.PI,
    };
  }

  public registerRecordIntoCity(
    rec: CustomBuildingRecord,
    finMap: Record<string, BuildingFinanceState>,
    _day: number,
    society: AutonomousSocietyEngine
  ): BuildingDef {
    const def = this.toBuildingDef(rec);
    registerCustomBuildingDef(def);

    if (rec.kind !== 'home' && !finMap[rec.id]) {
      finMap[rec.id] = {
        treasuryCents: 250000,
        dailyRevenueCents: 0,
        dailyWagesPaidCents: 0,
        customersServedToday: 0,
        inventory: 100,
        maxInventory: 140,
        priceMultiplier: 1.0,
        operatingCostDailyCents: rec.upkeepDailyCents,
        requiredStaff: rec.desiredStaff,
        closedForBusiness: rec.status !== 'active',
        closedReason: rec.status === 'active' ? undefined : 'Under Construction',
      };
      if (society.government.treasuryCents >= 250000) {
        society.government.treasuryCents -= 250000;
      } else {
        society.adjustBaseline(250000);
      }
    }

    this.onCustomBuildingSynced?.(rec);
    return def;
  }

  public restoreCustomGeometry(
    customBuildings: CustomBuildingRecord[],
    customRoads: CustomRoadRecord[]
  ): void {
    this.customBuildings = JSON.parse(JSON.stringify(customBuildings)) as CustomBuildingRecord[];
    this.customRoads = JSON.parse(JSON.stringify(customRoads)) as CustomRoadRecord[];
    clearCustomRoadLinks();
    for (let i = 0; i < this.customRoads.length; i++) {
      const r = this.customRoads[i];
      registerCustomRoadLink({ id: r.id, x1: r.x1, z1: r.z1, x2: r.x2, z2: r.z2 });
    }
  }

  public syncBuildingsIntoRegistry(
    finMap?: Record<string, BuildingFinanceState>,
    _day = 1
  ): void {
    clearCustomBuildingDefs();
    for (let i = 0; i < this.customBuildings.length; i++) {
      const cb = this.customBuildings[i];
      registerCustomBuildingDef(this.toBuildingDef(cb));
      if (finMap && cb.kind !== 'home' && !finMap[cb.id]) {
        finMap[cb.id] = {
          treasuryCents: 250000,
          dailyRevenueCents: 0,
          dailyWagesPaidCents: 0,
          customersServedToday: 0,
          inventory: 100,
          maxInventory: 140,
          priceMultiplier: 1.0,
          operatingCostDailyCents: cb.upkeepDailyCents,
          requiredStaff: cb.desiredStaff,
          closedForBusiness: cb.status !== 'active',
        };
      }
    }
  }

  public startConstruction(
    blueprintId: string,
    districtId: DistrictId,
    targetX: number | undefined,
    targetZ: number | undefined,
    customName: string | undefined,
    owner: 'player' | 'ai_city',
    day: number,
    society: AutonomousSocietyEngine,
    finMap: Record<string, BuildingFinanceState>
  ): { ok: boolean; message: string; record?: CustomBuildingRecord } {
    const bp = BLUEPRINT_CATALOG.find((b) => b.id === blueprintId);
    if (!bp) return { ok: false, message: 'Blueprint not found.' };

    const distMeta = DISTRICT_MAP[districtId] ?? DISTRICT_MAP[bp.defaultDistrictId];
    const searchX = targetX ?? distMeta.teleportPos[0];
    const searchZ = targetZ ?? distMeta.teleportPos[2];
    const spot = this.findClearBuildSpot(searchX, searchZ, bp.size[0], bp.size[2]);
    if (!spot) return { ok: false, message: `No clear buildable plot found in ${distMeta.shortName}.` };

    if (owner === 'player') {
      if (!this.spendPlayerFunds(bp.costCents, society, finMap, 'contractor', day, 'construction', `Started ${customName?.trim() || bp.name} construction`)) {
        return { ok: false, message: `Need ${formatWholeDollars(bp.costCents)} to build ${bp.name}.` };
      }
    } else {
      // Autonomous AI development must be funded cleanly from municipal treasury!
      if (society.government.treasuryCents < bp.costCents + 5000000) {
        return { ok: false, message: 'Municipal treasury insufficient for AI expansion.' };
      }
      society.government.treasuryCents -= bp.costCents;
      const target = finMap.site ?? finMap.indu_001;
      if (target) {
        target.treasuryCents += bp.costCents;
        target.dailyRevenueCents += bp.costCents;
      } else {
        society.government.treasuryCents += bp.costCents;
      }
    }

    const seq = this.nextCustomSeq++;
    const id = `cstm_${bp.category.slice(0, 3)}_${String(seq).padStart(3, '0')}`;
    const instant = this.isCheatEnabled('instantConstruction') || owner === 'ai_city';

    const record: CustomBuildingRecord = {
      id,
      blueprintId: bp.id,
      name: customName?.trim() || `${bp.name} #${seq}`,
      category: bp.category,
      kind: bp.kind,
      districtId,
      x: spot.x,
      z: spot.z,
      size: [...bp.size] as [number, number, number],
      floors: bp.floors,
      style: bp.style,
      roofStyle: bp.roofStyle,
      interiorCategory: bp.interiorCategory,
      bodyColor: bp.bodyColor,
      accentColor: bp.accentColor,
      desiredStaff: bp.desiredStaff,
      residentialCapacity: bp.residentialCapacity,
      owner,
      costCents: bp.costCents,
      upkeepDailyCents: bp.upkeepDailyCents,
      builtDay: day,
      status: instant ? 'active' : 'under_construction',
      buildProgress: instant ? 1 : 0,
      buildTotalSec: bp.buildDurationSec,
      upgradedLevel: 1,
    };

    this.customBuildings.push(record);
    registerCustomBuildingDef(this.toBuildingDef(record));

    if (record.kind !== 'home') {
      finMap[id] = {
        treasuryCents: 250000, // Note: financed from contractor/gov or seeded cleanly
        dailyRevenueCents: 0,
        dailyWagesPaidCents: 0,
        customersServedToday: 0,
        inventory: 100,
        maxInventory: 140,
        priceMultiplier: 1.0,
        operatingCostDailyCents: record.upkeepDailyCents,
        requiredStaff: record.desiredStaff,
        closedForBusiness: !instant,
        closedReason: instant ? undefined : 'Under Construction',
      };
      // Keep money conservation 100% exact by deducting starting float from government or adjusting baseline
      if (society.government.treasuryCents >= 250000) {
        society.government.treasuryCents -= 250000;
      } else {
        society.adjustBaseline(250000);
      }
    }

    if (owner === 'player') {
      this.ownedPropertyIds.push(id);
      if (record.kind !== 'home') {
        this.ownedBusinesses.push({
          buildingId: id,
          name: record.name,
          category: record.category,
          foundedDay: day,
          investedCapitalCents: bp.costCents,
          totalProfitEarnedCents: 0,
          customWageCents: 16500,
        });
      }
    }

    this.onCustomBuildingSynced?.(record);
    society.logAudit(
      owner === 'player' ? 'admin' : 'system',
      'buildings',
      instant ? 'Constructed Building' : 'Construction Queued',
      `${record.name} at (${record.x.toFixed(0)}, ${record.z.toFixed(0)})`
    );

    return {
      ok: true,
      message: instant
        ? `Built ${record.name} in ${distMeta.shortName}!`
        : `Construction started for ${record.name} (${bp.buildDurationSec}s).`,
      record,
    };
  }

  public completeConstructionNow(id: BuildingId, finMap: Record<string, BuildingFinanceState>, society: AutonomousSocietyEngine): boolean {
    const rec = this.customBuildings.find((b) => b.id === id);
    if (!rec || rec.status === 'active') return false;
    rec.status = 'active';
    rec.buildProgress = 1;
    registerCustomBuildingDef(this.toBuildingDef(rec));
    const bf = finMap[id];
    if (bf && bf.closedReason === 'Under Construction') {
      bf.closedForBusiness = false;
      bf.closedReason = undefined;
    }
    this.onCustomBuildingSynced?.(rec);
    society.logAudit('admin', 'buildings', 'Construction Finished', `${rec.name} opened`);
    return true;
  }

  public upgradeCustomBuilding(
    id: BuildingId,
    day: number,
    society: AutonomousSocietyEngine,
    finMap: Record<string, BuildingFinanceState>
  ): { ok: boolean; message: string } {
    const rec = this.customBuildings.find((b) => b.id === id);
    if (!rec) return { ok: false, message: 'Custom building not found.' };
    if (rec.upgradedLevel >= 5) return { ok: false, message: 'Building is already at max level 5.' };
    const upgCost = Math.round(rec.costCents * 0.35);
    if (!this.spendPlayerFunds(upgCost, society, finMap, 'contractor', day, 'construction', `Upgraded ${rec.name} to Lv ${rec.upgradedLevel + 1}`)) {
      return { ok: false, message: `Need ${formatWholeDollars(upgCost)} to upgrade ${rec.name}.` };
    }
    rec.upgradedLevel += 1;
    rec.floors += 1;
    rec.size[1] += 3.4;
    if (rec.kind === 'home') {
      rec.residentialCapacity += 4;
    } else {
      rec.desiredStaff += 2;
      const bf = finMap[id];
      if (bf) {
        bf.requiredStaff = (bf.requiredStaff ?? 2) + 2;
        bf.maxInventory = (bf.maxInventory ?? 120) + 50;
      }
    }
    registerCustomBuildingDef(this.toBuildingDef(rec));
    this.onCustomBuildingSynced?.(rec);
    return { ok: true, message: `${rec.name} upgraded to Lv ${rec.upgradedLevel} (${rec.floors}F)!` };
  }

  public demolishCustomBuilding(
    id: BuildingId,
    citizens: CitizenRecord[],
    finMap: Record<string, BuildingFinanceState>,
    society: AutonomousSocietyEngine
  ): { ok: boolean; message: string } {
    const idx = this.customBuildings.findIndex((b) => b.id === id);
    if (idx < 0) return { ok: false, message: 'Only player/AI custom buildings can be demolished.' };
    const rec = this.customBuildings[idx];

    // Rehome / reassign any citizens linked to this building
    const fallbackHome = HOME_IDS.find((h) => h !== id) ?? 'home_maple';
    const fallbackWork = WORKPLACE_IDS.find((w) => w !== id) ?? null;
    for (let i = 0; i < citizens.length; i++) {
      const c = citizens[i];
      if (c.homeId === id) c.homeId = fallbackHome;
      if (c.workplaceId === id) {
        c.workplaceId = fallbackWork;
        if (!fallbackWork) c.occupation = 'unemployed';
      }
      if (c.targetBuildingId === id) c.targetBuildingId = null;
    }

    // Recycle remaining treasury cash cleanly
    const bf = finMap[id];
    if (bf) {
      if (bf.treasuryCents > 0) {
        if (rec.owner === 'player') this.playerBalanceCents += bf.treasuryCents;
        else society.government.treasuryCents += bf.treasuryCents;
      }
      delete finMap[id];
    }

    this.customBuildings.splice(idx, 1);
    this.ownedPropertyIds = this.ownedPropertyIds.filter((pid) => pid !== id);
    this.ownedBusinesses = this.ownedBusinesses.filter((b) => b.buildingId !== id);
    unregisterCustomBuildingDef(id);
    this.onCustomBuildingRemoved?.(id);
    society.logAudit('admin', 'buildings', 'Demolished Building', rec.name);
    return { ok: true, message: `Demolished ${rec.name}.` };
  }

  public placeCustomRoad(
    name: string,
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    kind: CustomRoadRecord['kind'],
    day: number,
    society: AutonomousSocietyEngine,
    finMap: Record<string, BuildingFinanceState>
  ): { ok: boolean; message: string; road?: CustomRoadRecord } {
    const length = Math.hypot(x2 - x1, z2 - z1);
    if (length < 4) return { ok: false, message: 'Road must be at least 4m long.' };
    const costCents = Math.round(length * (kind === 'avenue' ? 25000 : kind === 'street' ? 16000 : 8500));
    if (!this.spendPlayerFunds(costCents, society, finMap, 'contractor', day, 'construction', `Constructed ${name} (${Math.round(length)}m ${kind})`)) {
      return { ok: false, message: `Need ${formatWholeDollars(costCents)} to pave ${name}.` };
    }
    const id = `croad_${this.nextCustomSeq++}`;
    const road: CustomRoadRecord = {
      id,
      name: name.trim() || `New ${kind}`,
      x1,
      z1,
      x2,
      z2,
      width: kind === 'avenue' ? 6.2 : kind === 'street' ? 4.4 : 2.6,
      kind,
      costCents,
      builtDay: day,
    };
    this.customRoads.push(road);
    registerCustomRoadLink({ id, x1, z1, x2, z2 });
    society.transit.congestionIndex = Math.max(8, society.transit.congestionIndex - 2);
    this.onCustomRoadAdded?.(road);
    society.logAudit('admin', 'transportation', 'Place Road', `${road.name} (${Math.round(length)}m)`);
    return { ok: true, message: `Built ${road.name} (${Math.round(length)}m) — citizen navigation updated!` , road };
  }

  public removeCustomRoad(id: string, society: AutonomousSocietyEngine): boolean {
    const idx = this.customRoads.findIndex((r) => r.id === id);
    if (idx < 0) return false;
    this.customRoads.splice(idx, 1);
    unregisterCustomRoadLink(id);
    this.onCustomRoadRemoved?.(id);
    society.logAudit('admin', 'transportation', 'Remove Road', id);
    return true;
  }

  // ============================================================================
  // 5. CITIZEN INTERACTIONS & RELATIONSHIPS
  // ============================================================================

  public ensureRelation(citizenId: string, day: number): CitizenRelationRecord {
    if (!this.relations[citizenId]) {
      this.relations[citizenId] = {
        citizenId,
        affinity: 10,
        interactionsCount: 0,
        lastTalkText: '',
        isFriend: false,
        lastInteractionDay: day,
      };
    }
    return this.relations[citizenId];
  }

  public interactWithCitizen(
    citizen: CitizenRecord,
    action: 'talk' | 'befriend' | 'gift' | 'buy_service' | 'offer_job',
    day: number,
    society: AutonomousSocietyEngine,
    finMap: Record<string, BuildingFinanceState>,
    routeBuilder: (fromX: number, fromZ: number, toX: number, toZ: number) => [number, number][],
    buildingId?: BuildingId
  ): CitizenInteractionResult {
    const rel = this.ensureRelation(citizen.id, day);
    const occ = CITY_OCCUPATIONS[citizen.occupation];

    if (action === 'talk') {
      const workLabel = citizen.workplaceId ? getBuildingDef(citizen.workplaceId).shortLabel : 'free agency';
      const happy = Math.round(citizen.needs?.happiness ?? 75);
      const reply = citizen.isAlien
        ? `Greetings Earthling! CoinDrop snacks are peak galactic fuel. (${happy}% joy)`
        : happy >= 78
          ? `Great day working as ${occ.shortTitle} at ${workLabel}! Economy is buzzing.`
          : happy >= 55
            ? `Keeping busy at ${workLabel}. Hopeful my savings grow this week.`
            : `Prices feel tight lately — could really use extra shifts at ${workLabel}.`;
      rel.affinity = Math.min(100, rel.affinity + 6);
      rel.interactionsCount += 1;
      rel.lastTalkText = reply;
      rel.lastInteractionDay = day;
      if (citizen.needs) citizen.needs.social = Math.min(100, citizen.needs.social + 10);
      this.playerHappiness = Math.min(100, this.playerHappiness + 2);
      return { ok: true, message: reply, citizenName: citizen.name, affinity: rel.affinity, cashDeltaCents: 0 };
    }

    if (action === 'befriend') {
      const cost = 500; // $5 coffee chat
      if (this.playerBalanceCents < cost && !this.isCheatEnabled('unlimitedFunds')) {
        return { ok: false, message: 'Need $5 for a friendly coffee.', citizenName: citizen.name, affinity: rel.affinity, cashDeltaCents: 0 };
      }
      if (this.isCheatEnabled('unlimitedFunds') && this.playerBalanceCents < cost) {
        this.playerBalanceCents += cost;
        society.adjustBaseline(cost);
      }
      this.playerBalanceCents -= cost;
      citizen.balanceCents = (citizen.balanceCents ?? 0) + cost;
      rel.affinity = Math.min(100, rel.affinity + 18);
      rel.isFriend = rel.affinity >= 35;
      rel.interactionsCount += 1;
      rel.lastTalkText = rel.isFriend ? 'Thanks for the coffee — glad we are friends!' : 'Thanks for stopping by!';
      rel.lastInteractionDay = day;
      if (citizen.needs) {
        citizen.needs.social = Math.min(100, citizen.needs.social + 18);
        citizen.needs.happiness = Math.min(100, citizen.needs.happiness + 8);
      }
      this.logFinance(day, 'interaction', `Shared coffee with ${citizen.name}`, -cost);
      return { ok: true, message: rel.lastTalkText, citizenName: citizen.name, affinity: rel.affinity, cashDeltaCents: -cost };
    }

    if (action === 'gift') {
      const gift = 5000; // $50 closed-loop gift
      if (this.playerBalanceCents < gift && !this.isCheatEnabled('unlimitedFunds')) {
        return { ok: false, message: 'Need $50 for cash gift.', citizenName: citizen.name, affinity: rel.affinity, cashDeltaCents: 0 };
      }
      if (this.isCheatEnabled('unlimitedFunds') && this.playerBalanceCents < gift) {
        this.playerBalanceCents += gift;
        society.adjustBaseline(gift);
      }
      this.playerBalanceCents -= gift;
      citizen.balanceCents = (citizen.balanceCents ?? 0) + gift;
      citizen.dailyIncomeCents = (citizen.dailyIncomeCents ?? 0) + gift;
      citizen.economyNote = `Received $50 gift from Player`;
      rel.affinity = Math.min(100, rel.affinity + 24);
      rel.isFriend = rel.affinity >= 35;
      rel.interactionsCount += 1;
      rel.lastTalkText = 'Whoa, thank you for the generous $50 gift!';
      if (citizen.needs) {
        citizen.needs.financialSecurity = Math.min(100, citizen.needs.financialSecurity + 15);
        citizen.needs.happiness = Math.min(100, citizen.needs.happiness + 12);
      }
      this.logFinance(day, 'interaction', `Gifted $50 to ${citizen.name}`, -gift);
      return { ok: true, message: rel.lastTalkText, citizenName: citizen.name, affinity: rel.affinity, cashDeltaCents: -gift };
    }

    if (action === 'buy_service') {
      const fee = 2000; // $20
      if (this.playerBalanceCents < fee && !this.isCheatEnabled('unlimitedFunds')) {
        return { ok: false, message: 'Need $20 to hire service.', citizenName: citizen.name, affinity: rel.affinity, cashDeltaCents: 0 };
      }
      if (this.isCheatEnabled('unlimitedFunds') && this.playerBalanceCents < fee) {
        this.playerBalanceCents += fee;
        society.adjustBaseline(fee);
      }
      this.playerBalanceCents -= fee;
      if (citizen.workplaceId && finMap[citizen.workplaceId]) {
        const bf = finMap[citizen.workplaceId];
        bf.treasuryCents += Math.round(fee * 0.6);
        bf.dailyRevenueCents += Math.round(fee * 0.6);
        citizen.balanceCents = (citizen.balanceCents ?? 0) + (fee - Math.round(fee * 0.6));
      } else {
        citizen.balanceCents = (citizen.balanceCents ?? 0) + fee;
      }
      this.playerEnergy = Math.min(100, this.playerEnergy + 8);
      this.playerHappiness = Math.min(100, this.playerHappiness + 6);
      rel.affinity = Math.min(100, rel.affinity + 12);
      rel.lastTalkText = `Pleasure doing business with you!`;
      this.logFinance(day, 'interaction', `Paid ${citizen.name} for ${occ.shortTitle} service`, -fee);
      return { ok: true, message: `Paid $20 for ${occ.shortTitle} service from ${citizen.name}.`, citizenName: citizen.name, affinity: rel.affinity, cashDeltaCents: -fee };
    }

    // offer_job
    const targetBiz = buildingId ?? this.ownedBusinesses[0]?.buildingId ?? 'shop';
    const hireRes = this.hireCitizenToBusiness(citizen, targetBiz, undefined, finMap, day, routeBuilder);
    return {
      ok: hireRes.ok,
      message: hireRes.message,
      citizenName: citizen.name,
      affinity: rel.affinity,
      cashDeltaCents: 0,
    };
  }

  // ============================================================================
  // 6. REAL-TIME & DAILY HYBRID SIMULATION LOOP
  // ============================================================================

  public tickSubstep(
    simDt: number,
    day: number,
    finMap: Record<string, BuildingFinanceState>,
    society: AutonomousSocietyEngine,
    onEvent: (text: string, kind: 'economy' | 'gov' | 'event') => void
  ): void {
    // Advance queued constructions smoothly (when not paused)
    for (let i = 0; i < this.customBuildings.length; i++) {
      const cb = this.customBuildings[i];
      if (cb.status !== 'under_construction') continue;
      if (this.isCheatEnabled('instantConstruction')) {
        this.completeConstructionNow(cb.id, finMap, society);
        onEvent(`Construction complete: ${cb.name}`, 'event');
        continue;
      }
      cb.buildProgress = Math.min(1, cb.buildProgress + simDt / Math.max(2, cb.buildTotalSec));
      if (cb.buildProgress >= 1) {
        this.completeConstructionNow(cb.id, finMap, society);
        onEvent(`New building opened: ${cb.name}!`, 'event');
      }
    }

    // Gentle player citizen need decay
    const diffMult = this.sandboxConfig.difficulty === 'hard' ? 1.3 : this.sandboxConfig.difficulty === 'casual' ? 0.5 : 1.0;
    this.playerHunger = Math.max(15, this.playerHunger - 0.04 * simDt * diffMult);
    this.playerEnergy = Math.max(15, this.playerEnergy - 0.03 * simDt * diffMult);
  }

  public rollNewDay(
    newDay: number,
    finMap: Record<string, BuildingFinanceState>,
    society: AutonomousSocietyEngine,
    onEvent: (text: string, kind: 'economy' | 'gov' | 'event') => void
  ): void {
    this.lastHybridDay = newDay;
    this.dailyIncomeCents = 0;
    this.dailyExpenseCents = 0;

    // 1. Player Citizen Salary (if employed & business has liquidity)
    if (this.playerJobOccupation && this.playerJobBuildingId) {
      const bf = finMap[this.playerJobBuildingId];
      const baseWage = Math.round((OCCUPATION_ECONOMY[this.playerJobOccupation]?.dailyWageCents ?? 15000) * 0.5);
      if (bf && bf.treasuryCents >= baseWage && !bf.closedForBusiness) {
        bf.treasuryCents -= baseWage;
        bf.dailyWagesPaidCents += baseWage;
        const tax = Math.round(baseWage * society.government.incomeTaxRate);
        const net = baseWage - tax;
        society.government.treasuryCents += tax;
        society.government.dailyTaxRevenueCents += tax;
        this.playerBalanceCents += net;
        this.dailyIncomeCents += net;
        this.logFinance(newDay, 'wage', `Daily salary from ${getBuildingDef(this.playerJobBuildingId).shortLabel}`, net);
      }
    }

    // 2. Savings Interest (closed-loop from Bank Reserve)
    if (this.savingsCents > 0 && this.bankReserveCents > 500) {
      const interest = Math.min(this.bankReserveCents, Math.round(this.savingsCents * 0.004));
      if (interest > 0) {
        this.bankReserveCents -= interest;
        this.savingsCents += interest;
        this.dailyIncomeCents += interest;
      }
    }

    // 3. Vehicle Fleet Operating Profit (closed-loop with city transit / logistics)
    for (const v of this.vehicles) {
      const netVeh = v.dailyIncomeCents - v.dailyUpkeepCents;
      if (netVeh > 0 && this.bankReserveCents >= netVeh) {
        this.bankReserveCents -= netVeh;
        this.playerBalanceCents += netVeh;
        this.dailyIncomeCents += netVeh;
        this.logFinance(newDay, 'business', `${v.name} daily fleet revenue`, netVeh);
      }
    }

    // 4. Equity Investments Dividends from real business performance
    for (const inv of this.investments) {
      const bf = finMap[inv.buildingId];
      if (!bf || bf.closedForBusiness) continue;
      const profit = Math.max(0, bf.dailyProfitCents ?? Math.round(bf.dailyRevenueCents * 0.15));
      const div = Math.min(Math.max(0, bf.treasuryCents - 100000), Math.round(profit * inv.equityShare));
      if (div >= 200) {
        bf.treasuryCents -= div;
        inv.dividendsEarnedCents += div;
        this.playerBalanceCents += div;
        this.dailyIncomeCents += div;
        this.logFinance(newDay, 'dividend', `Dividend payout from ${inv.buildingName}`, div);
      }
    }

    // 5. Owned Business Auto-Dividend Skim (25% of positive profit above $3,000 treasury)
    for (const biz of this.ownedBusinesses) {
      const bf = finMap[biz.buildingId];
      if (!bf || bf.closedForBusiness) continue;
      if ((bf.dailyProfitCents ?? 0) > 0 && bf.treasuryCents > 350000) {
        const div = Math.round((bf.dailyProfitCents ?? 0) * 0.25);
        if (div > 0 && bf.treasuryCents - div >= 300000) {
          bf.treasuryCents -= div;
          biz.totalProfitEarnedCents += div;
          this.playerBalanceCents += div;
          this.dailyIncomeCents += div;
          this.logFinance(newDay, 'business', `Operating profit dividend: ${biz.name}`, div);
        }
      }
    }

    // 6. Bank Loan Auto-Payments (100% recycled back into bankReserveCents)
    for (let i = this.loans.length - 1; i >= 0; i--) {
      const loan = this.loans[i];
      const pay = Math.min(loan.dailyPaymentCents, loan.remainingCents, this.playerBalanceCents);
      if (pay > 0) {
        this.playerBalanceCents -= pay;
        this.bankReserveCents += pay;
        this.dailyExpenseCents += pay;
        loan.remainingCents -= pay;
        this.logFinance(newDay, 'loan', `Auto loan payment (${loan.lenderName})`, -pay);
        if (loan.remainingCents <= 0) {
          this.loans.splice(i, 1);
        }
      }
    }

    // 7. Autonomous AI City Development (builds a new structure periodically when treasury & growth allow)
    if (this.sandboxConfig.autonomousDevelopmentEnabled) {
      this.autoDevCooldownDays -= 1;
      if (this.autoDevCooldownDays <= 0 && this.customBuildings.length < 28) {
        this.autoDevCooldownDays = this.sandboxConfig.aiIntensity === 'high' ? 4 : this.sandboxConfig.aiIntensity === 'low' ? 10 : 7;
        const bp = BLUEPRINT_CATALOG[(newDay + this.customBuildings.length) % BLUEPRINT_CATALOG.length];
        if (society.government.treasuryCents > bp.costCents + 8000000) {
          const res = this.startConstruction(
            bp.id,
            bp.defaultDistrictId,
            undefined,
            undefined,
            undefined,
            'ai_city',
            newDay,
            society,
            finMap
          );
          if (res.ok && res.record) {
            onEvent(`AI Urban Growth: City constructed ${res.record.name} in ${DISTRICT_MAP[res.record.districtId].shortName}`, 'gov');
          }
        }
      }
    }
  }

  public onPlayerRentShare(cents: number, day: number): void {
    if (cents <= 0) return;
    this.playerBalanceCents += cents;
    this.dailyIncomeCents += cents;
    this.logFinance(day, 'rent', `Rental income from ${this.ownedPropertyIds.length} owned properties`, cents);
  }

  public buildSnapshot(finMap: Record<string, BuildingFinanceState>): HybridSandboxSnapshot {
    let propertyVal = 0;
    for (const id of this.ownedPropertyIds) {
      propertyVal += getPropertyMarketPriceCents(getBuildingDef(id));
    }
    let investVal = 0;
    for (const inv of this.investments) investVal += inv.investedCents;
    let debtVal = 0;
    for (const l of this.loans) debtVal += l.remainingCents;
    let vehVal = 0;
    for (const v of this.vehicles) vehVal += Math.round(v.purchasePriceCents * 0.8);

    let totalBizProfit = 0;
    for (const b of this.ownedBusinesses) {
      totalBizProfit += finMap[b.buildingId]?.dailyProfitCents ?? 0;
    }

    const totalRentToday = this.financeHistory
      .filter((e) => e.day === this.lastHybridDay && e.category === 'rent')
      .reduce((acc, e) => acc + e.amountCents, 0);

    return {
      role: this.role,
      playerBalanceCents: this.playerBalanceCents,
      savingsCents: this.savingsCents,
      bankReserveCents: this.bankReserveCents,
      netWorthCents: this.playerBalanceCents + this.savingsCents + propertyVal + investVal + vehVal - debtVal,
      dailyIncomeCents: this.dailyIncomeCents,
      dailyExpenseCents: this.dailyExpenseCents,
      playerJobOccupation: this.playerJobOccupation,
      playerJobBuildingId: this.playerJobBuildingId,
      playerHomeId: this.playerHomeId,
      playerHealth: Math.round(this.playerHealth),
      playerEnergy: Math.round(this.playerEnergy),
      playerHunger: Math.round(this.playerHunger),
      playerHappiness: Math.round(this.playerHappiness),
      ownedPropertyIds: [...this.ownedPropertyIds],
      ownedBusinesses: this.ownedBusinesses.map((b) => ({ ...b })),
      investments: this.investments.map((i) => ({ ...i })),
      loans: this.loans.map((l) => ({ ...l })),
      vehicles: this.vehicles.map((v) => ({ ...v })),
      customBuildings: this.customBuildings.map((cb) => ({ ...cb })),
      customRoads: this.customRoads.map((cr) => ({ ...cr })),
      relations: { ...this.relations },
      financeHistory: this.financeHistory.slice(0, 30),
      sandboxConfig: { ...this.sandboxConfig },
      activeConstructionCount: this.customBuildings.filter((c) => c.status === 'under_construction').length,
      completedCustomCount: this.customBuildings.filter((c) => c.status === 'active').length,
      totalDailyRentIncomeCents: totalRentToday,
      totalBusinessDailyProfitCents: totalBizProfit,
    };
  }

  public serialize(): PersistedHybridState {
    return {
      role: this.role,
      playerBalanceCents: this.playerBalanceCents,
      savingsCents: this.savingsCents,
      bankReserveCents: this.bankReserveCents,
      dailyIncomeCents: this.dailyIncomeCents,
      dailyExpenseCents: this.dailyExpenseCents,
      lastHybridDay: this.lastHybridDay,
      playerJobOccupation: this.playerJobOccupation,
      playerJobBuildingId: this.playerJobBuildingId,
      playerHomeId: this.playerHomeId,
      playerHealth: this.playerHealth,
      playerEnergy: this.playerEnergy,
      playerHunger: this.playerHunger,
      playerHappiness: this.playerHappiness,
      ownedPropertyIds: [...this.ownedPropertyIds],
      ownedBusinesses: this.ownedBusinesses.map((b) => ({ ...b })),
      investments: this.investments.map((i) => ({ ...i })),
      loans: this.loans.map((l) => ({ ...l })),
      vehicles: this.vehicles.map((v) => ({ ...v })),
      customBuildings: this.customBuildings.map((cb) => ({ ...cb })),
      customRoads: this.customRoads.map((cr) => ({ ...cr })),
      relations: { ...this.relations },
      financeHistory: this.financeHistory.slice(0, MAX_FINANCE_LEDGER),
      sandboxConfig: { ...this.sandboxConfig },
      nextCustomSeq: this.nextCustomSeq,
    };
  }
}
