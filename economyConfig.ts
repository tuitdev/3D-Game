import { BuildingId, CitizenRecord, OccupationId, SmoothArchetype } from '../types/vending';

export interface OccupationEconomyConfig {
  startMinCents: number;
  startMaxCents: number;
  dailyWageCents: number;
  dailyExpenseCents: number;
  deliveryBonusCents?: number;
  businessOwnerShareCents?: number;
}

export const OCCUPATION_ECONOMY: Record<OccupationId, OccupationEconomyConfig> = {
  shopkeeper: { startMinCents: 140000, startMaxCents: 320000, dailyWageCents: 24000, dailyExpenseCents: 11000, businessOwnerShareCents: 18000 },
  cashier: { startMinCents: 65000, startMaxCents: 130000, dailyWageCents: 14000, dailyExpenseCents: 8000 },
  sales_assistant: { startMinCents: 60000, startMaxCents: 125000, dailyWageCents: 13500, dailyExpenseCents: 7800 },
  stock_worker: { startMinCents: 55000, startMaxCents: 110000, dailyWageCents: 13000, dailyExpenseCents: 7500 },
  restaurant_worker: { startMinCents: 58000, startMaxCents: 118000, dailyWageCents: 14200, dailyExpenseCents: 8000 },
  chef: { startMinCents: 120000, startMaxCents: 250000, dailyWageCents: 22000, dailyExpenseCents: 10500 },
  bartender: { startMinCents: 72000, startMaxCents: 145000, dailyWageCents: 15500, dailyExpenseCents: 8500 },
  hotel_receptionist: { startMinCents: 80000, startMaxCents: 155000, dailyWageCents: 16500, dailyExpenseCents: 8800 },
  housekeeping: { startMinCents: 50000, startMaxCents: 98000, dailyWageCents: 12500, dailyExpenseCents: 7200 },
  police_officer: { startMinCents: 115000, startMaxCents: 220000, dailyWageCents: 23000, dailyExpenseCents: 10200 },
  firefighter: { startMinCents: 110000, startMaxCents: 210000, dailyWageCents: 22500, dailyExpenseCents: 10000 },
  doctor: { startMinCents: 240000, startMaxCents: 480000, dailyWageCents: 42000, dailyExpenseCents: 16500 },
  nurse: { startMinCents: 110000, startMaxCents: 210000, dailyWageCents: 22000, dailyExpenseCents: 9800 },
  teacher: { startMinCents: 95000, startMaxCents: 185000, dailyWageCents: 19500, dailyExpenseCents: 9000 },
  security_guard: { startMinCents: 72000, startMaxCents: 140000, dailyWageCents: 15000, dailyExpenseCents: 8200 },
  taxi_driver: { startMinCents: 68000, startMaxCents: 142000, dailyWageCents: 16500, dailyExpenseCents: 8400, deliveryBonusCents: 2400 },
  bus_driver: { startMinCents: 78000, startMaxCents: 155000, dailyWageCents: 17500, dailyExpenseCents: 8600 },
  delivery_driver: { startMinCents: 62000, startMaxCents: 128000, dailyWageCents: 13800, dailyExpenseCents: 7800, deliveryBonusCents: 3500 },
  logistics_worker: { startMinCents: 70000, startMaxCents: 145000, dailyWageCents: 15800, dailyExpenseCents: 8200 },
  mechanic: { startMinCents: 85000, startMaxCents: 175000, dailyWageCents: 19000, dailyExpenseCents: 9000 },
  construction_worker: { startMinCents: 78000, startMaxCents: 160000, dailyWageCents: 18200, dailyExpenseCents: 8800 },
  factory_worker: { startMinCents: 64000, startMaxCents: 130000, dailyWageCents: 15200, dailyExpenseCents: 8000 },
  warehouse_worker: { startMinCents: 60000, startMaxCents: 125000, dailyWageCents: 14800, dailyExpenseCents: 7800 },
  accountant: { startMinCents: 150000, startMaxCents: 300000, dailyWageCents: 28000, dailyExpenseCents: 12000 },
  manager: { startMinCents: 190000, startMaxCents: 390000, dailyWageCents: 34000, dailyExpenseCents: 14000, businessOwnerShareCents: 14000 },
  administrator: { startMinCents: 125000, startMaxCents: 245000, dailyWageCents: 24500, dailyExpenseCents: 10800 },
  office_worker: { startMinCents: 92000, startMaxCents: 195000, dailyWageCents: 20500, dailyExpenseCents: 9600 },
  museum_guide: { startMinCents: 72000, startMaxCents: 140000, dailyWageCents: 15500, dailyExpenseCents: 8200 },
  gardener: { startMinCents: 58000, startMaxCents: 115000, dailyWageCents: 14000, dailyExpenseCents: 7600 },
  janitor: { startMinCents: 48000, startMaxCents: 95000, dailyWageCents: 12800, dailyExpenseCents: 7200 },
  swiss_guard: { startMinCents: 135000, startMaxCents: 260000, dailyWageCents: 26000, dailyExpenseCents: 10500 },
  unemployed: { startMinCents: 38000, startMaxCents: 95000, dailyWageCents: 4500, dailyExpenseCents: 6200 },
};

export const MIN_SPEND_BALANCE_CENTS = 1500; // $15 minimum safety buffer before skipping discretionary shops

export const DEFAULT_SHOP_PURCHASE_RANGE_CENTS: Record<string, [number, number]> = {
  shop: [350, 950],
  market: [1400, 4200],
  cafe: [550, 1450],
  restaurant: [1800, 4800],
  arcade: [600, 1800],
  default: [900, 2600],
};

export const RANDOM_ECONOMIC_EVENTS: Array<{
  title: string;
  deltaMinCents: number;
  deltaMaxCents: number;
  isPositive: boolean;
}> = [
  { title: 'City Festival Bonus', deltaMinCents: 3500, deltaMaxCents: 9500, isPositive: true },
  { title: 'Performance Stipend', deltaMinCents: 4000, deltaMaxCents: 12000, isPositive: true },
  { title: 'Unexpected Transit Fee', deltaMinCents: 1200, deltaMaxCents: 3200, isPositive: false },
  { title: 'Local Rebate Payout', deltaMinCents: 2500, deltaMaxCents: 6500, isPositive: true },
  { title: 'Home Utility Adjustment', deltaMinCents: 1800, deltaMaxCents: 4800, isPositive: false },
  { title: 'Freelance Side Commission', deltaMinCents: 5000, deltaMaxCents: 14000, isPositive: true },
];

export const OCCUPATION_TO_SMOOTH_ARCHETYPES: Partial<Record<OccupationId, SmoothArchetype[]>> = {
  shopkeeper: ['smooth_florist', 'smooth_barber', 'smooth_fashion_designer'],
  cashier: ['smooth_barista', 'smooth_influencer'],
  sales_assistant: ['smooth_photographer', 'smooth_fashion_designer'],
  stock_worker: ['smooth_postman', 'smooth_lumberjack'],
  restaurant_worker: ['smooth_waiter', 'smooth_baker_f', 'smooth_baker_m'],
  chef: ['smooth_tv_chef', 'smooth_baker_m', 'smooth_baker_f'],
  bartender: ['smooth_barista', 'smooth_waiter'],
  hotel_receptionist: ['smooth_journalist_f', 'smooth_dancer'],
  housekeeping: ['smooth_gardener_f', 'smooth_florist'],
  police_officer: ['smooth_police_officer', 'smooth_detective_f', 'smooth_detective_m'],
  firefighter: ['smooth_firefighter_f', 'smooth_firefighter_m'],
  doctor: ['smooth_doctor', 'smooth_surgeon', 'smooth_veterinarian'],
  nurse: ['smooth_nurse', 'smooth_chemist'],
  teacher: ['smooth_teacher_f', 'smooth_teacher_m', 'smooth_astronomer_f', 'smooth_astronomer_m'],
  security_guard: ['smooth_action_hero', 'smooth_detective_m'],
  taxi_driver: ['smooth_race_driver', 'smooth_pilot_m'],
  bus_driver: ['smooth_pilot_f', 'smooth_sailor'],
  delivery_driver: ['smooth_postman', 'smooth_cyclist'],
  logistics_worker: ['smooth_sailor', 'smooth_pilot_m'],
  mechanic: ['smooth_mechanic', 'smooth_race_driver'],
  construction_worker: ['smooth_lumberjack', 'smooth_architect'],
  factory_worker: ['smooth_mechanic', 'smooth_farmer_m'],
  warehouse_worker: ['smooth_farmer_f', 'smooth_postman'],
  accountant: ['smooth_chess_champion', 'smooth_judge'],
  manager: ['smooth_film_director', 'smooth_architect', 'smooth_judge'],
  administrator: ['smooth_journalist_m', 'smooth_astronaut'],
  office_worker: ['smooth_photographer', 'smooth_journalist_f', 'smooth_chemist'],
  museum_guide: ['smooth_painter', 'smooth_violinist', 'smooth_magician'],
  gardener: ['smooth_gardener_f', 'smooth_gardener_m', 'smooth_farmer_f'],
  janitor: ['smooth_painter', 'smooth_barber'],
  swiss_guard: ['smooth_pilot_m', 'smooth_action_hero'],
  unemployed: ['smooth_pop_idol', 'smooth_rapper', 'smooth_sports_star', 'smooth_standup_comic', 'smooth_rock_guitarist', 'smooth_drummer', 'smooth_dancer'],
};

export function hashCitizenSeed(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h >>> 0);
}

export function seededRangeInt(seed: number, min: number, max: number): number {
  const t = (seed % 10000) / 10000;
  return Math.round(min + (max - min) * t);
}

export function computeInitialCitizenBalanceCents(id: string, occupation: OccupationId, isVip: boolean): number {
  const cfg = OCCUPATION_ECONOMY[occupation] ?? OCCUPATION_ECONOMY.office_worker;
  const seed = hashCitizenSeed(id);
  const base = seededRangeInt(seed, cfg.startMinCents, cfg.startMaxCents);
  const vipBonus = isVip ? 220000 : 0;
  return Math.round((base + vipBonus) / 100) * 100;
}

export function ensureCitizenEconomyFields(c: CitizenRecord, day: number): CitizenRecord {
  const cfg = OCCUPATION_ECONOMY[c.occupation] ?? OCCUPATION_ECONOMY.office_worker;
  if (typeof c.balanceCents !== 'number' || Number.isNaN(c.balanceCents)) {
    const start = computeInitialCitizenBalanceCents(c.id, c.occupation, c.isVip);
    c.balanceCents = start;
    c.lifetimeEarnedCents = c.lifetimeEarnedCents ?? start;
    c.lifetimeSpentCents = c.lifetimeSpentCents ?? 0;
  }
  if (typeof c.dailyIncomeCents !== 'number') c.dailyIncomeCents = 0;
  if (typeof c.dailyExpenseCents !== 'number') c.dailyExpenseCents = 0;
  if (typeof c.lifetimeEarnedCents !== 'number') c.lifetimeEarnedCents = c.balanceCents;
  if (typeof c.lifetimeSpentCents !== 'number') c.lifetimeSpentCents = 0;
  if (typeof c.lastPayDay !== 'number') c.lastPayDay = day - 1;
  if (typeof c.lastExpenseDay !== 'number') c.lastExpenseDay = day - 1;
  if (!c.economyNote) {
    c.economyNote = c.isAlien ? 'Intergalactic stipend active' : `Daily pay ${formatWholeDollars(cfg.dailyWageCents)}`;
  }
  return c;
}

export function getShopPurchaseCents(buildingId: BuildingId, seed: number): number {
  const range = DEFAULT_SHOP_PURCHASE_RANGE_CENTS[buildingId] ?? DEFAULT_SHOP_PURCHASE_RANGE_CENTS.default;
  return Math.round(seededRangeInt(seed, range[0], range[1]) / 50) * 50;
}

export function formatWholeDollars(cents: number): string {
  const rounded = Math.round(cents / 100);
  const sign = rounded < 0 ? '-' : '';
  return `${sign}$${Math.abs(rounded).toLocaleString('en-US')}`;
}

export function formatSignedDollars(cents: number): string {
  const rounded = Math.round(cents / 100);
  const sign = rounded > 0 ? '+' : rounded < 0 ? '-' : '';
  return `${sign}$${Math.abs(rounded).toLocaleString('en-US')}`;
}
