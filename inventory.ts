import {
  ActiveContract,
  CabinetFinishConfig,
  CabinetFinishId,
  CharacterArchetype,
  CharacterRosterItem,
  CityPlaceConfig,
  DailyQuestItem,
  GoalConfig,
  QuickJobConfig,
  SlotCode,
  StaffConfig,
  StaffId,
  UpgradeConfig,
  VendingItemConfig,
} from '../types/vending';
import { SMOOTH_CHARACTER_DEFS } from '../three/smoothCharacters';

export const SLOT_CODES: SlotCode[] = ['A1', 'B2', 'C3', 'D4'];

// Players start at $0.00 + 3 starter gems so they can experience both currencies right away
export const INITIAL_CASH_CENTS = 0;
export const INITIAL_GEMS = 3;
export const RESTOCK_COST_CENTS = 200;
export const RESTOCK_DISCOUNT_COST_CENTS = 125;
export const WHOLESALE_FULL_COST_CENTS = 110;
export const RESTOCK_TARGET_STOCK = 4;
export const RESTOCK_UPGRADED_STOCK = 5;
export const RUSH_COOLDOWN_SEC = 35;
export const FOUNTAIN_COOLDOWN_SEC = 45;
export const CAFE_AD_COOLDOWN_SEC = 60;
export const LITTER_CLEAN_REWARD_CENTS = 60;
export const QUEST_REROLL_GEM_COST = 2;
export const BOOST_GEM_COST = 4;
export const CAPSULE_GEM_COST = 3;
export const CAPSULE_CASH_COST_CENTS = 250;
export const CAPSULE_COOLDOWN_SEC = 15;
export const ALIEN_SUMMON_GEM_COST = 2;

export function rollArcadeCapsule(): { winCash: number; winGems: number; tier: string } {
  const roll = Math.random();
  // Balanced risk/reward (EV ~$2.06 on a $2.50 spin, preventing infinite money farming)
  if (roll < 0.48) return { winCash: 75, winGems: 0, tier: 'Common' };
  if (roll < 0.73) return { winCash: 175, winGems: 0, tier: 'Uncommon' };
  if (roll < 0.89) return { winCash: 325, winGems: 1, tier: 'Rare' };
  if (roll < 0.97) return { winCash: 550, winGems: 2, tier: 'Epic' };
  return { winCash: 1000, winGems: 3, tier: 'JACKPOT' };
}

export const CHARACTER_ROSTER: CharacterRosterItem[] = [
  { id: 'shopkeeper', name: 'Shopkeeper', role: 'Player', homeLabel: 'Vending Shop', accentHex: '#f5c400', bodyHex: '#161616', detailHex: '#f5c400', group: 'city' },
  { id: 'cashier', name: 'Cashier', role: 'Sam · Crew', homeLabel: 'Checkout', accentHex: '#e2e8f0', bodyHex: '#ffffff', detailHex: '#161616', group: 'city' },
  { id: 'security', name: 'Security', role: 'Patrol NPC', homeLabel: 'Storefront', accentHex: '#3b82f6', bodyHex: '#1f3262', detailHex: '#111111', group: 'city' },
  { id: 'manager', name: 'Manager', role: 'Zoe · Crew', homeLabel: 'Entrance', accentHex: '#b31b1b', bodyHex: '#161616', detailHex: '#b31b1b', group: 'city' },
  { id: 'delivery', name: 'Delivery Guy', role: 'Leo · Crew', homeLabel: 'Crate → Shop', accentHex: '#ef4444', bodyHex: '#d62b2b', detailHex: '#c8925a', group: 'city' },
  { id: 'chef', name: 'Chef', role: 'Resident NPC', homeLabel: 'Corner Cafe', accentHex: '#d62b2b', bodyHex: '#ffffff', detailHex: '#d62b2b', group: 'city' },
  { id: 'cleaner', name: 'Cleaner', role: 'Maya · Crew', homeLabel: 'Shop Floor', accentHex: '#2d7be0', bodyHex: '#2d7be0', detailHex: '#9aa0a8', group: 'city' },
  { id: 'customer', name: 'Customer', role: 'Shopper', homeLabel: 'City Walk-in', accentHex: '#cbd5e1', bodyHex: '#f1f1f6', detailHex: '#1c1f2e', group: 'city' },
  { id: 'vip', name: 'VIP', role: '2× Tip Guest', homeLabel: 'VIP Walk-in', accentHex: '#d4a017', bodyHex: '#141414', detailHex: '#d4a017', group: 'city' },
  { id: 'student', name: 'Student', role: 'Shopper', homeLabel: 'City Walk-in', accentHex: '#2b59c3', bodyHex: '#2b59c3', detailHex: '#e2e8f0', group: 'city' },
  { id: 'worker', name: 'Worker', role: 'Market NPC', homeLabel: 'Wholesale', accentHex: '#ff7a1a', bodyHex: '#ff7a1a', detailHex: '#f5c400', group: 'city' },
  { id: 'scientist', name: 'Scientist', role: 'Arcade NPC', homeLabel: 'Neon Arcade', accentHex: '#5ad0ff', bodyHex: '#ffffff', detailHex: '#5ad0ff', group: 'city' },
  { id: 'tourist', name: 'Tourist', role: 'Plaza NPC', homeLabel: 'City Plaza', accentHex: '#3aa0e0', bodyHex: '#3aa0e0', detailHex: '#e8c77a', group: 'city' },
  { id: 'alien', name: 'Alien', role: '3× Tip + 1◆', homeLabel: 'Rare Visitor', accentHex: '#7ed957', bodyHex: '#1a1f2e', detailHex: '#33ccff', group: 'city' },
  // 14 HD Voxel Characters
  { id: 'pop_idol', name: 'Pop Idol', role: 'HD Voxel · VIP', homeLabel: 'Birch Court', accentHex: '#f06fa0', bodyHex: '#f5b700', detailHex: '#6a2c91', group: 'voxel' },
  { id: 'action_hero', name: 'Action Hero', role: 'HD Voxel', homeLabel: 'Cedar Lofts', accentHex: '#ff7a1a', bodyHex: '#17181e', detailHex: '#5b6b3a', group: 'voxel' },
  { id: 'rapper', name: 'Rapper', role: 'HD Voxel', homeLabel: 'Oak Flats', accentHex: '#d7262b', bodyHex: '#171717', detailHex: '#f5b700', group: 'voxel' },
  { id: 'sports_star', name: 'Sports Star', role: 'HD Voxel', homeLabel: 'Pine Duplex', accentHex: '#38bdf8', bodyHex: '#2d6fd6', detailHex: '#ffffff', group: 'voxel' },
  { id: 'fashion_designer', name: 'Fashion Designer', role: 'HD Voxel', homeLabel: 'Elm Villa', accentHex: '#f472b6', bodyHex: '#d9c3a0', detailHex: '#6b1f2e', group: 'voxel' },
  { id: 'standup_comic', name: 'Stand-up Comic', role: 'HD Voxel', homeLabel: 'Maple House', accentHex: '#c084fc', bodyHex: '#1d2b4f', detailHex: '#f5c400', group: 'voxel' },
  { id: 'film_director', name: 'Film Director', role: 'HD Voxel', homeLabel: 'Cedar Lofts', accentHex: '#ef4444', bodyHex: '#2e3238', detailHex: '#d7262b', group: 'voxel' },
  { id: 'influencer', name: 'Influencer', role: 'HD Voxel', homeLabel: 'Birch Court', accentHex: '#f472b6', bodyHex: '#f06fa0', detailHex: '#b9a3e3', group: 'voxel' },
  { id: 'rock_guitarist', name: 'Rock Guitarist', role: 'HD Voxel', homeLabel: 'Oak Flats', accentHex: '#ef4444', bodyHex: '#14141a', detailHex: '#d7262b', group: 'voxel' },
  { id: 'chess_champion', name: 'Chess Champion', role: 'HD Voxel', homeLabel: 'Maple House', accentHex: '#4ade80', bodyHex: '#f1e6c8', detailHex: '#1e4d3a', group: 'voxel' },
  { id: 'astronaut', name: 'Astronaut', role: 'HD Voxel · VIP', homeLabel: 'Elm Villa', accentHex: '#38bdf8', bodyHex: '#eef0f3', detailHex: '#ff7a1a', group: 'voxel' },
  { id: 'tv_chef', name: 'TV Chef', role: 'HD Voxel', homeLabel: 'Pine Duplex', accentHex: '#fb7185', bodyHex: '#ffffff', detailHex: '#d7262b', group: 'voxel' },
  { id: 'race_driver', name: 'Race Driver', role: 'HD Voxel', homeLabel: 'Cedar Lofts', accentHex: '#f87171', bodyHex: '#d7262b', detailHex: '#ffffff', group: 'voxel' },
  { id: 'magician', name: 'Magician', role: 'HD Voxel · VIP', homeLabel: 'Elm Villa', accentHex: '#33e6ff', bodyHex: '#15151b', detailHex: '#6a2c91', group: 'voxel' },
  // 54 Smooth 3D Characters
  ...SMOOTH_CHARACTER_DEFS.map((d): CharacterRosterItem => {
    const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;
    const body = d.jacket ?? d.under;
    const detail = d.apron ?? d.scarf ?? d.hatColor ?? d.bottom;
    const accent = d.propColor ?? d.scarf ?? d.hatColor ?? d.jacket ?? d.under;
    return {
      id: d.id,
      name: d.name,
      role: `Smooth · ${d.role}`,
      homeLabel: d.homeLabel,
      accentHex: hex(accent),
      bodyHex: hex(body),
      detailHex: hex(detail),
      group: 'smooth',
      sex: d.sex,
    };
  }),
  { id: 'my_character', name: 'My Character', role: 'Custom Owner', homeLabel: 'Vending Shop', accentHex: '#38bdf8', bodyHex: '#7c3aed', detailHex: '#f5b700', group: 'city' },
];

export function getCharacterMeta(id: CharacterArchetype): CharacterRosterItem {
  return CHARACTER_ROSTER.find((c) => c.id === id) ?? CHARACTER_ROSTER[0];
}

export const MIN_ITEM_PRICE_CENTS = 75;
export const MAX_ITEM_PRICE_CENTS = 350;
export const PRICE_STEP_CENTS = 25;

export const COIN_DENOMINATIONS_CENTS = [50, 100, 200] as const;

export const CITY_PLACES: CityPlaceConfig[] = [
  {
    id: 'shop',
    name: 'Vending Shop',
    shortLabel: 'Shop',
    description: 'Home storefront with your main cabinet, counter & crew.',
    position: [0.2, 0, 4.1],
    lookYaw: 0.25,
    accentHex: '#38bdf8',
  },
  {
    id: 'plaza',
    name: 'City Plaza',
    shortLabel: 'Plaza',
    description: 'Toss a wish at the fountain for coins & gems, or place a plaza kiosk.',
    position: [13.5, 0, 8.2],
    lookYaw: -0.35,
    kioskCostCents: 700,
    kioskIncomeCents: 135,
    accentHex: '#4ade80',
  },
  {
    id: 'market',
    name: 'Wholesale Market',
    shortLabel: 'Market',
    description: 'Buy bulk pallets at wholesale price ($1.10 full refill).',
    position: [-12.5, 0, 13.5],
    lookYaw: 3.1,
    kioskCostCents: 950,
    kioskIncomeCents: 190,
    accentHex: '#fbbf24',
  },
  {
    id: 'arcade',
    name: 'Neon Arcade',
    shortLabel: 'Arcade',
    description: 'Spin the Lucky Capsule for cash jackpots, gems & rare XP.',
    position: [0.8, 0, 13.8],
    lookYaw: 3.14,
    kioskCostCents: 1200,
    kioskIncomeCents: 260,
    accentHex: '#c084fc',
  },
  {
    id: 'cafe',
    name: 'Corner Cafe',
    shortLabel: 'Cafe',
    description: 'Run city flyer promos to draw VIP guests & rush crowds.',
    position: [13.5, 0, 13.6],
    lookYaw: 3.05,
    kioskCostCents: 1450,
    kioskIncomeCents: 330,
    accentHex: '#fb7185',
  },
];

export const SHOP_ITEMS: VendingItemConfig[] = [
  {
    code: 'A1',
    name: 'Soda',
    priceCents: 150,
    singleRestockCents: 55,
    wholesaleRestockCents: 30,
    initialStock: 4,
    maxStock: 5,
    colorHex: 0xdc2626,
    accentHex: '#ef4444',
    kind: 'can',
  },
  {
    code: 'B2',
    name: 'Chips',
    priceCents: 125,
    singleRestockCents: 45,
    wholesaleRestockCents: 25,
    initialStock: 4,
    maxStock: 5,
    colorHex: 0xd97706,
    accentHex: '#f59e0b',
    kind: 'bag',
  },
  {
    code: 'C3',
    name: 'Choco',
    priceCents: 200,
    singleRestockCents: 70,
    wholesaleRestockCents: 40,
    initialStock: 3,
    maxStock: 5,
    colorHex: 0x5c2d16,
    accentHex: '#b45309',
    kind: 'bar',
  },
  {
    code: 'D4',
    name: 'Water',
    priceCents: 100,
    singleRestockCents: 35,
    wholesaleRestockCents: 20,
    initialStock: 5,
    maxStock: 5,
    colorHex: 0x0284c7,
    accentHex: '#38bdf8',
    kind: 'bottle',
  },
];

export const INITIAL_STOCK_BY_CODE: Record<SlotCode, number> = {
  A1: 4,
  B2: 4,
  C3: 3,
  D4: 5,
};

export const INITIAL_PRICE_BY_CODE: Record<SlotCode, number> = {
  A1: 150,
  B2: 125,
  C3: 200,
  D4: 100,
};

export const INITIAL_SOLD_BY_CODE: Record<SlotCode, number> = {
  A1: 0,
  B2: 0,
  C3: 0,
  D4: 0,
};

export const INITIAL_STAFF_LEVELS: Record<StaffId, number> = {
  clerk: 0,
  cleaner: 0,
  runner: 0,
  host: 0,
};

export const INITIAL_STAFF_ENABLED: Record<StaffId, boolean> = {
  clerk: true,
  cleaner: true,
  runner: true,
  host: true,
};

export const CABINET_FINISHES: CabinetFinishConfig[] = [
  {
    id: 'cobalt',
    name: 'Cobalt',
    priceCents: 0,
    swatchHex: '#1d4ed8',
    colorHex: 0x1d4ed8,
    metalness: 0.62,
    roughness: 0.28,
  },
  {
    id: 'crimson',
    name: 'Crimson',
    priceCents: 400,
    swatchHex: '#b91c1c',
    colorHex: 0xb91c1c,
    metalness: 0.58,
    roughness: 0.26,
  },
  {
    id: 'graphite',
    name: 'Graphite',
    priceCents: 500,
    swatchHex: '#334155',
    colorHex: 0x334155,
    metalness: 0.78,
    roughness: 0.24,
  },
  {
    id: 'mint',
    name: 'Mint',
    priceCents: 600,
    swatchHex: '#059669',
    colorHex: 0x059669,
    metalness: 0.5,
    roughness: 0.28,
  },
  {
    id: 'rose',
    name: 'Sunset',
    priceCents: 700,
    swatchHex: '#be185d',
    colorHex: 0xbe185d,
    metalness: 0.56,
    roughness: 0.25,
  },
  {
    id: 'gold',
    name: 'Gold',
    priceCents: 950,
    gemPrice: 8,
    swatchHex: '#d97706',
    colorHex: 0xd97706,
    metalness: 0.88,
    roughness: 0.2,
  },
];

export const SHOP_UPGRADES: UpgradeConfig[] = [
  {
    id: 'chiller',
    name: 'Turbo chiller',
    description: 'Brighter LED strip keeps drinks frosty cold',
    effectLabel: '+25% tips',
    priceCents: 450,
  },
  {
    id: 'patienceBox',
    name: 'Lounge speakers',
    description: 'Warm music keeps queued shoppers calm',
    effectLabel: '-35% drain',
    priceCents: 550,
  },
  {
    id: 'expressCoils',
    name: 'Express coils',
    description: 'Cheaper crate restocks up to 5 per slot',
    effectLabel: '$1.25 restock',
    priceCents: 600,
  },
  {
    id: 'vipSign',
    name: 'VIP neon marquee',
    description: 'Golden sign attracts more VIP guests & tips',
    effectLabel: '+$0.40 tip',
    priceCents: 700,
  },
  {
    id: 'tipBoost',
    name: 'Glass tip jar',
    description: 'Customers drop 40% more into the counter jar',
    effectLabel: '+40% jar',
    priceCents: 500,
  },
  {
    id: 'espressoBar',
    name: 'Aroma diffuser',
    description: 'Sweet scent keeps shoppers patient & happy',
    effectLabel: '+15% XP',
    priceCents: 800,
  },
];

export const SHOP_STAFF: StaffConfig[] = [
  {
    id: 'clerk',
    name: 'Sam',
    role: 'Sales clerk',
    description: 'Walks from counter to machine, serves customers & earns you cash!',
    hireCostCents: 550,
    upgradeCostBaseCents: 500,
    maxLevel: 3,
    accentHex: '#38bdf8',
  },
  {
    id: 'cleaner',
    name: 'Maya',
    role: 'Custodian',
    description: 'Patrols the floor, picks up cups & tosses them in the bin for tips!',
    hireCostCents: 400,
    upgradeCostBaseCents: 380,
    maxLevel: 3,
    accentHex: '#4ade80',
  },
  {
    id: 'runner',
    name: 'Leo',
    role: 'Stock runner',
    description: 'Carries stock crates to the vending machine & brings wholesale cash!',
    hireCostCents: 650,
    upgradeCostBaseCents: 550,
    maxLevel: 3,
    accentHex: '#fbbf24',
  },
  {
    id: 'host',
    name: 'Zoe',
    role: 'Street promoter',
    description: 'Greets pedestrians outside the doorway, invites VIPs & earns promo pay!',
    hireCostCents: 800,
    upgradeCostBaseCents: 650,
    maxLevel: 3,
    accentHex: '#c084fc',
  },
];

export const QUICK_JOBS: QuickJobConfig[] = [
  {
    id: 'coin-return',
    title: 'Check coin return',
    description: 'Collect stray coins from the tray',
    rewardCents: 50,
    cooldownSec: 12,
  },
  {
    id: 'wipe-glass',
    title: 'Wipe cabinet glass',
    description: 'Polish the front showcase window',
    rewardCents: 100,
    cooldownSec: 20,
  },
  {
    id: 'sort-crates',
    title: 'Sort crate labels',
    description: 'Organize stock behind the counter',
    rewardCents: 150,
    cooldownSec: 30,
  },
  {
    id: 'tune-coils',
    title: 'Calibrate spiral coils',
    description: 'Prevent jams for bonus tip pay',
    rewardCents: 225,
    cooldownSec: 45,
  },
];

export const SHOP_GOALS: GoalConfig[] = [
  {
    id: 'first-sale',
    title: 'First sale',
    description: 'Serve 1 customer in line',
    target: 1,
    rewardCents: 150,
    rewardGems: 2,
    metric: 'served',
  },
  {
    id: 'side-hustle',
    title: 'Quick starter',
    description: 'Complete 2 shift jobs',
    target: 2,
    rewardCents: 125,
    rewardGems: 1,
    metric: 'jobsDone',
  },
  {
    id: 'streak-3',
    title: 'Hot streak',
    description: 'Serve 3 customers in a row',
    target: 3,
    rewardCents: 250,
    rewardGems: 3,
    metric: 'bestStreak',
  },
  {
    id: 'restock-pro',
    title: 'Restock pro',
    description: 'Restock at the crate once',
    target: 1,
    rewardCents: 200,
    rewardGems: 2,
    metric: 'restocks',
  },
  {
    id: 'tidy-shop',
    title: 'Spotless floor',
    description: 'Clean up 3 littered cups',
    target: 3,
    rewardCents: 225,
    rewardGems: 2,
    metric: 'litterCleaned',
  },
  {
    id: 'vip-host',
    title: 'VIP favorite',
    description: 'Serve 2 VIP guests',
    target: 2,
    rewardCents: 350,
    rewardGems: 4,
    metric: 'vipsServed',
  },
  {
    id: 'earner-15',
    title: 'Shop keeper',
    description: 'Earn $15.00 lifetime',
    target: 1500,
    rewardCents: 400,
    rewardGems: 5,
    metric: 'lifetimeEarnedCents',
  },
];

const DAILY_QUEST_POOL: Omit<DailyQuestItem, 'id' | 'progress' | 'claimed'>[] = [
  {
    title: 'Rush Server',
    description: 'Serve 4 customers today',
    metric: 'served',
    target: 4,
    rewardCashCents: 300,
    rewardGems: 3,
  },
  {
    title: 'Cash Register',
    description: 'Earn $8.00 in total today',
    metric: 'earnedCents',
    target: 800,
    rewardCashCents: 250,
    rewardGems: 4,
  },
  {
    title: 'Sparkling Floor',
    description: 'Clean up 2 littered cups',
    metric: 'litterCleaned',
    target: 2,
    rewardCashCents: 180,
    rewardGems: 2,
  },
  {
    title: 'Star Treatment',
    description: 'Serve 1 VIP customer',
    metric: 'vipsServed',
    target: 1,
    rewardCashCents: 350,
    rewardGems: 4,
  },
  {
    title: 'Tip Collector',
    description: 'Empty the glass tip jar 2 times',
    metric: 'tipCollects',
    target: 2,
    rewardCashCents: 220,
    rewardGems: 3,
  },
  {
    title: 'City Buyer',
    description: 'Buy wholesale stock at the Market',
    metric: 'marketRuns',
    target: 1,
    rewardCashCents: 275,
    rewardGems: 3,
  },
  {
    title: 'Stock Manager',
    description: 'Restock shelves 2 times',
    metric: 'restocks',
    target: 2,
    rewardCashCents: 200,
    rewardGems: 2,
  },
  {
    title: 'Side Hustler',
    description: 'Complete 2 shift jobs',
    metric: 'jobsDone',
    target: 2,
    rewardCashCents: 200,
    rewardGems: 3,
  },
];

export function getTodayDateKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function generateDailyQuests(seedKey: string, extraSalt = 0): DailyQuestItem[] {
  const seed = hashSeed(`${seedKey}-${extraSalt}`);
  const picked: DailyQuestItem[] = [];
  const usedIndices = new Set<number>();
  let idx = seed % DAILY_QUEST_POOL.length;
  for (let i = 0; i < 3; i++) {
    while (usedIndices.has(idx)) {
      idx = (idx + 3) % DAILY_QUEST_POOL.length;
    }
    usedIndices.add(idx);
    const tpl = DAILY_QUEST_POOL[idx];
    picked.push({
      ...tpl,
      id: `dq-${seedKey}-${extraSalt}-${i}`,
      progress: 0,
      claimed: false,
    });
    idx = (idx + 2 + ((seed >> i) % 3)) % DAILY_QUEST_POOL.length;
  }
  return picked;
}

export function createNextContract(seedIndex = 0): ActiveContract {
  const code =
    SLOT_CODES[(seedIndex + Math.floor(Math.random() * SLOT_CODES.length)) % SLOT_CODES.length];
  const target = 2 + (seedIndex % 3);
  const item = getItemByCode(code);
  return {
    id: `contract-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    code,
    target,
    progress: 0,
    rewardCents: target * 90 + Math.round(item.priceCents * 0.4),
    xpReward: 40 + target * 15,
  };
}

export function getFinishConfig(id: CabinetFinishId): CabinetFinishConfig {
  return CABINET_FINISHES.find((f) => f.id === id) ?? CABINET_FINISHES[0];
}

export function getItemByCode(code: SlotCode): VendingItemConfig {
  return SHOP_ITEMS.find((item) => item.code === code) ?? SHOP_ITEMS[0];
}

export function getCityPlace(id: CityPlaceConfig['id']): CityPlaceConfig {
  return CITY_PLACES.find((p) => p.id === id) ?? CITY_PLACES[0];
}

export function getStaffUpgradeCost(staff: StaffConfig, currentLevel: number): number {
  if (currentLevel <= 0) return staff.hireCostCents;
  return staff.upgradeCostBaseCents * currentLevel;
}

export function getXpThresholdForLevel(level: number): number {
  return 100 + (Math.max(1, level) - 1) * 75;
}

export function computeLevelState(totalXp: number): {
  level: number;
  xpIntoLevel: number;
  xpForNext: number;
} {
  let level = 1;
  let remaining = Math.max(0, Math.floor(totalXp));
  while (remaining >= getXpThresholdForLevel(level)) {
    remaining -= getXpThresholdForLevel(level);
    level += 1;
  }
  return {
    level,
    xpIntoLevel: remaining,
    xpForNext: getXpThresholdForLevel(level),
  };
}

export function formatCurrency(cents: number): string {
  return `$${(cents / 100).toFixed(2)}`;
}

export function formatSignedCurrency(cents: number): string {
  if (cents > 0) return `+${formatCurrency(cents)}`;
  if (cents < 0) return `-${formatCurrency(Math.abs(cents))}`;
  return '—';
}
