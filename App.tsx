import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Crosshair,
  Gem,
  Music,
  RotateCcw,
  Save,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  ALIEN_SUMMON_GEM_COST,
  BOOST_GEM_COST,
  CAFE_AD_COOLDOWN_SEC,
  CAPSULE_CASH_COST_CENTS,
  CAPSULE_COOLDOWN_SEC,
  CAPSULE_GEM_COST,
  CITY_PLACES,
  COIN_DENOMINATIONS_CENTS,
  FOUNTAIN_COOLDOWN_SEC,
  INITIAL_CASH_CENTS,
  INITIAL_GEMS,
  INITIAL_PRICE_BY_CODE,
  INITIAL_SOLD_BY_CODE,
  INITIAL_STAFF_ENABLED,
  INITIAL_STAFF_LEVELS,
  INITIAL_STOCK_BY_CODE,
  LITTER_CLEAN_REWARD_CENTS,
  MAX_ITEM_PRICE_CENTS,
  MIN_ITEM_PRICE_CENTS,
  QUEST_REROLL_GEM_COST,
  RESTOCK_COST_CENTS,
  RESTOCK_DISCOUNT_COST_CENTS,
  RESTOCK_TARGET_STOCK,
  RESTOCK_UPGRADED_STOCK,
  RUSH_COOLDOWN_SEC,
  SHOP_GOALS,
  SHOP_ITEMS,
  SLOT_CODES,
  WHOLESALE_FULL_COST_CENTS,
  computeLevelState,
  createNextContract,
  formatCurrency,
  generateDailyQuests,
  getCharacterMeta,
  getCityPlace,
  getFinishConfig,
  getItemByCode,
  getStaffUpgradeCost,
  getTodayDateKey,
  rollArcadeCapsule,
} from './data/inventory';
import { DEFAULT_PLAYER_SHOP_SETTINGS, getHomeInterior } from './data/homeInteriors';
import { DockCharacters } from './components/DockCharacters';
import { DockCity } from './components/DockCity';
import { DockCrew } from './components/DockCrew';
import { DockHistory } from './components/DockHistory';
import { DockMyShop } from './components/DockMyShop';
import { DockQuests } from './components/DockQuests';
import { DockStock } from './components/DockStock';
import { DockUpgrades } from './components/DockUpgrades';
import { DEFAULT_MY_CHARACTER } from './three/customAvatar';
import { InteractMeta, VendingShopScene } from './three/VendingShopScene';
import { VoxelArchetype } from './three/voxelCharacters';
import {
  BuildingId,
  CabinetFinishConfig,
  CameraMode,
  CharacterArchetype,
  CityPlaceId,
  DailyQuestItem,
  DailyQuestMetric,
  DockTab,
  GoalConfig,
  HistoryEntry,
  HistoryKind,
  InteractiveTarget,
  LightingPreset,
  PersistedShopState,
  PlayerAvatarConfig,
  PlayerShopSettings,
  QuickJobConfig,
  ShopSnapshot,
  SimSpeed,
  SlotCode,
  StaffConfig,
  StaffId,
  UpgradeConfig,
} from './types/vending';
import {
  playCleanSound,
  playCoinSound,
  playCustomerLeftSound,
  playDispenseSound,
  playErrorSound,
  playRefundSound,
  playRestockSound,
  playSelectSound,
  playTipCollectSound,
  setShopMusicPlaying,
} from './utils/audio';
import {
  initTelegramWebApp,
  syncCloudSave,
  triggerHaptic,
  triggerHapticNotification,
} from './utils/telegram';

const STORAGE_KEY = 'vending_shop_3d_save_v5';
const FALLBACK_KEYS = ['vending_shop_3d_save_v4', 'vending_shop_3d_save_v3', 'vending_shop_3d_save_v2'];
const MAX_HISTORY_ENTRIES = 65;

function makeHistoryEntry(
  kind: HistoryKind,
  title: string,
  detail: string,
  amountCents: number
): HistoryEntry {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    kind,
    title,
    detail,
    amountCents,
    timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
  };
}

function advanceDailyQuests(
  quests: DailyQuestItem[],
  metric: DailyQuestMetric,
  amount: number
): DailyQuestItem[] {
  if (amount <= 0) return quests;
  return quests.map((q) => {
    if (q.claimed || q.metric !== metric) return q;
    return { ...q, progress: Math.min(q.target, q.progress + amount) };
  });
}

function getGoalMetricValue(state: PersistedShopState, goal: GoalConfig): number {
  switch (goal.metric) {
    case 'served':
      return state.served;
    case 'restocks':
      return state.restocks;
    case 'lifetimeEarnedCents':
      return state.lifetimeEarnedCents;
    case 'bestStreak':
      return state.bestStreak;
    case 'vipsServed':
      return state.vipsServed;
    case 'litterCleaned':
      return state.litterCleaned;
    case 'jobsDone':
      return state.jobsDone;
  }
}

function createFreshState(soundEnabled = true): PersistedShopState {
  const today = getTodayDateKey();
  return {
    cashCents: INITIAL_CASH_CENTS,
    gems: INITIAL_GEMS,
    lifetimeEarnedCents: 0,
    totalSpentCents: 0,
    tipJarCents: 0,
    cityIncomeBankCents: 0,
    served: 0,
    vipsServed: 0,
    litterCleaned: 0,
    marketRuns: 0,
    leftCount: 0,
    bag: 0,
    restocks: 0,
    jobsDone: 0,
    contractsDone: 0,
    streak: 0,
    bestStreak: 0,
    xp: 0,
    level: 1,
    cleanliness: 100,
    boostEndsAt: 0,
    ownedUpgrades: [],
    ownedFinishes: ['cobalt'],
    ownedKiosks: [],
    activeFinish: 'cobalt',
    playerArchetype: 'shopkeeper',
    lightingPreset: 'night',
    musicEnabled: false,
    rushReadyAt: 0,
    fountainReadyAt: 0,
    cafeAdReadyAt: 0,
    capsuleReadyAt: 0,
    dailyDateKey: today,
    dailyStreak: 1,
    dailyLoginClaimed: false,
    dailyQuests: generateDailyQuests(today, 0),
    claimedGoalIds: [],
    jobReadyAt: {},
    history: [],
    stockByCode: { ...INITIAL_STOCK_BY_CODE },
    priceByCode: { ...INITIAL_PRICE_BY_CODE },
    soldByCode: { ...INITIAL_SOLD_BY_CODE },
    staffLevels: { ...INITIAL_STAFF_LEVELS },
    staffEnabled: { ...INITIAL_STAFF_ENABLED },
    contract: createNextContract(0),
    soundEnabled,
    shopSettings: {
      ...DEFAULT_PLAYER_SHOP_SETTINGS,
      decorLayout: { ...DEFAULT_PLAYER_SHOP_SETTINGS.decorLayout },
    },
    customAvatar: { ...DEFAULT_MY_CHARACTER },
  };
}

function loadSavedState(): PersistedShopState {
  const fallback = createFreshState(true);
  if (typeof window === 'undefined') return fallback;

  try {
    let raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      for (const key of FALLBACK_KEYS) {
        const legacy = window.localStorage.getItem(key);
        if (legacy) {
          raw = legacy;
          break;
        }
      }
    }
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<PersistedShopState>;
    const today = getTodayDateKey();
    const isNewDay = parsed.dailyDateKey !== today;

    const stockByCode: Record<SlotCode, number> = { ...INITIAL_STOCK_BY_CODE };
    const priceByCode: Record<SlotCode, number> = { ...INITIAL_PRICE_BY_CODE };
    const soldByCode: Record<SlotCode, number> = { ...INITIAL_SOLD_BY_CODE };
    for (const code of SLOT_CODES) {
      const sv = parsed.stockByCode?.[code];
      if (typeof sv === 'number' && Number.isFinite(sv)) {
        stockByCode[code] = Math.max(0, Math.min(getItemByCode(code).maxStock, Math.floor(sv)));
      }
      const pv = parsed.priceByCode?.[code];
      if (typeof pv === 'number' && Number.isFinite(pv)) {
        priceByCode[code] = Math.max(MIN_ITEM_PRICE_CENTS, Math.min(MAX_ITEM_PRICE_CENTS, Math.round(pv)));
      }
      const sl = parsed.soldByCode?.[code];
      if (typeof sl === 'number' && Number.isFinite(sl)) {
        soldByCode[code] = Math.max(0, Math.floor(sl));
      }
    }

    const staffLevels: Record<StaffId, number> = { ...INITIAL_STAFF_LEVELS };
    const staffEnabled: Record<StaffId, boolean> = { ...INITIAL_STAFF_ENABLED };
    (['clerk', 'cleaner', 'runner', 'host'] as StaffId[]).forEach((id) => {
      const lv = parsed.staffLevels?.[id];
      if (typeof lv === 'number' && Number.isFinite(lv)) {
        staffLevels[id] = Math.max(0, Math.min(3, Math.floor(lv)));
      }
      if (typeof parsed.staffEnabled?.[id] === 'boolean') {
        staffEnabled[id] = parsed.staffEnabled[id];
      }
    });

    const xp = typeof parsed.xp === 'number' && Number.isFinite(parsed.xp) ? Math.max(0, Math.floor(parsed.xp)) : 0;
    const ownedFinishes =
      Array.isArray(parsed.ownedFinishes) && parsed.ownedFinishes.length > 0
        ? parsed.ownedFinishes
        : (['cobalt'] as PersistedShopState['ownedFinishes']);

    return {
      ...fallback,
      cashCents: typeof parsed.cashCents === 'number' ? Math.max(0, Math.round(parsed.cashCents)) : 0,
      gems: typeof parsed.gems === 'number' ? Math.max(0, Math.floor(parsed.gems)) : INITIAL_GEMS,
      lifetimeEarnedCents:
        typeof parsed.lifetimeEarnedCents === 'number' ? Math.max(0, Math.round(parsed.lifetimeEarnedCents)) : 0,
      totalSpentCents:
        typeof parsed.totalSpentCents === 'number' ? Math.max(0, Math.round(parsed.totalSpentCents)) : 0,
      tipJarCents: typeof parsed.tipJarCents === 'number' ? Math.max(0, Math.round(parsed.tipJarCents)) : 0,
      cityIncomeBankCents:
        typeof parsed.cityIncomeBankCents === 'number' ? Math.max(0, Math.round(parsed.cityIncomeBankCents)) : 0,
      served: typeof parsed.served === 'number' ? Math.max(0, Math.floor(parsed.served)) : 0,
      vipsServed: typeof parsed.vipsServed === 'number' ? Math.max(0, Math.floor(parsed.vipsServed)) : 0,
      litterCleaned: typeof parsed.litterCleaned === 'number' ? Math.max(0, Math.floor(parsed.litterCleaned)) : 0,
      marketRuns: typeof parsed.marketRuns === 'number' ? Math.max(0, Math.floor(parsed.marketRuns)) : 0,
      leftCount: typeof parsed.leftCount === 'number' ? Math.max(0, Math.floor(parsed.leftCount)) : 0,
      bag: typeof parsed.bag === 'number' ? Math.max(0, Math.floor(parsed.bag)) : 0,
      restocks: typeof parsed.restocks === 'number' ? Math.max(0, Math.floor(parsed.restocks)) : 0,
      jobsDone: typeof parsed.jobsDone === 'number' ? Math.max(0, Math.floor(parsed.jobsDone)) : 0,
      contractsDone: typeof parsed.contractsDone === 'number' ? Math.max(0, Math.floor(parsed.contractsDone)) : 0,
      streak: typeof parsed.streak === 'number' ? Math.max(0, Math.floor(parsed.streak)) : 0,
      bestStreak: typeof parsed.bestStreak === 'number' ? Math.max(0, Math.floor(parsed.bestStreak)) : 0,
      xp,
      level: computeLevelState(xp).level,
      cleanliness: typeof parsed.cleanliness === 'number' ? Math.max(20, Math.min(100, parsed.cleanliness)) : 100,
      boostEndsAt: typeof parsed.boostEndsAt === 'number' ? parsed.boostEndsAt : 0,
      ownedUpgrades: Array.isArray(parsed.ownedUpgrades) ? parsed.ownedUpgrades : [],
      ownedFinishes,
      ownedKiosks: Array.isArray(parsed.ownedKiosks) ? parsed.ownedKiosks : [],
      activeFinish:
        parsed.activeFinish && ownedFinishes.includes(parsed.activeFinish) ? parsed.activeFinish : 'cobalt',
      playerArchetype:
        typeof parsed.playerArchetype === 'string'
          ? (parsed.playerArchetype as CharacterArchetype)
          : 'shopkeeper',
      lightingPreset:
        parsed.lightingPreset === 'day' || parsed.lightingPreset === 'sunset' || parsed.lightingPreset === 'night'
          ? parsed.lightingPreset
          : 'night',
      musicEnabled: typeof parsed.musicEnabled === 'boolean' ? parsed.musicEnabled : false,
      rushReadyAt: typeof parsed.rushReadyAt === 'number' ? parsed.rushReadyAt : 0,
      fountainReadyAt: typeof parsed.fountainReadyAt === 'number' ? parsed.fountainReadyAt : 0,
      cafeAdReadyAt: typeof parsed.cafeAdReadyAt === 'number' ? parsed.cafeAdReadyAt : 0,
      capsuleReadyAt: typeof parsed.capsuleReadyAt === 'number' ? parsed.capsuleReadyAt : 0,
      dailyDateKey: today,
      dailyStreak: isNewDay ? Math.min(7, (parsed.dailyStreak ?? 0) + 1) : parsed.dailyStreak ?? 1,
      dailyLoginClaimed: isNewDay ? false : Boolean(parsed.dailyLoginClaimed),
      dailyQuests:
        !isNewDay && Array.isArray(parsed.dailyQuests) && parsed.dailyQuests.length === 3
          ? parsed.dailyQuests
          : generateDailyQuests(today, 0),
      claimedGoalIds: Array.isArray(parsed.claimedGoalIds) ? parsed.claimedGoalIds : [],
      jobReadyAt: parsed.jobReadyAt && typeof parsed.jobReadyAt === 'object' ? parsed.jobReadyAt : {},
      history: Array.isArray(parsed.history) ? parsed.history.slice(0, MAX_HISTORY_ENTRIES) : [],
      stockByCode,
      priceByCode,
      soldByCode,
      staffLevels,
      staffEnabled,
      contract:
        parsed.contract && SLOT_CODES.includes(parsed.contract.code)
          ? parsed.contract
          : createNextContract(0),
      soundEnabled: typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true,
      citySim:
        parsed.citySim &&
        typeof parsed.citySim === 'object' &&
        Array.isArray(parsed.citySim.citizens)
          ? parsed.citySim
          : undefined,
      shopSettings:
        parsed.shopSettings && typeof parsed.shopSettings === 'object' && parsed.shopSettings.decorLayout
          ? {
              ...DEFAULT_PLAYER_SHOP_SETTINGS,
              ...parsed.shopSettings,
              decorLayout: {
                ...DEFAULT_PLAYER_SHOP_SETTINGS.decorLayout,
                ...parsed.shopSettings.decorLayout,
              },
            }
          : DEFAULT_PLAYER_SHOP_SETTINGS,
      customAvatar:
        parsed.customAvatar && typeof parsed.customAvatar === 'object'
          ? { ...DEFAULT_MY_CHARACTER, ...parsed.customAvatar }
          : { ...DEFAULT_MY_CHARACTER },
    };
  } catch {
    return fallback;
  }
}

function applyXpGain(prev: PersistedShopState, rawGainXp: number): PersistedShopState {
  const mult = prev.ownedUpgrades.includes('espressoBar') ? 1.15 : 1.0;
  const gainXp = Math.round(rawGainXp * mult);
  const nextXp = prev.xp + gainXp;
  const prevLevel = computeLevelState(prev.xp).level;
  const nextLevel = computeLevelState(nextXp).level;
  if (nextLevel <= prevLevel) {
    return { ...prev, xp: nextXp, level: nextLevel };
  }

  const bonusCents = nextLevel * 200;
  const bonusGems = 2;
  const entry = makeHistoryEntry(
    'earned',
    `Reached level ${nextLevel}`,
    `Level-up bonus (+${bonusGems}◆)`,
    bonusCents
  );
  return {
    ...prev,
    xp: nextXp,
    level: nextLevel,
    gems: prev.gems + bonusGems,
    cashCents: prev.cashCents + bonusCents,
    lifetimeEarnedCents: prev.lifetimeEarnedCents + bonusCents,
    history: [entry, ...prev.history].slice(0, MAX_HISTORY_ENTRIES),
  };
}

export default function App() {
  const [state, setState] = useState<PersistedShopState>(() => loadSavedState());
  const [paidCents, setPaidCents] = useState(0);
  const [selectedCode, setSelectedCode] = useState<SlotCode>('A1');
  const [camMode, setCamMode] = useState<CameraMode>('first');
  const [dockOpen, setDockOpen] = useState(true);
  const [dockTab, setDockTab] = useState<DockTab>('play');
  const [playerName, setPlayerName] = useState('Guest');
  const [contextLost, setContextLost] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [status, setStatus] = useState(
    'Walk out the glass doorway into the city, serve shoppers & complete Daily Quests!'
  );
  const [snapshot, setSnapshot] = useState<ShopSnapshot>({
    queueCount: 2,
    frontWantCode: null,
    frontIsVip: false,
    frontIsAlien: false,
    frontArchetype: null,
    frontPatience: 0,
    proximity: null,
    aimTarget: null,
    aimPlaceId: 'shop',
    litterCount: 0,
    currentPlace: 'shop',
    workerStatus: { clerk: 'Idle', cleaner: 'Idle', runner: 'Idle', host: 'Idle' },
  });

  const mountRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<VendingShopScene | null>(null);
  const stateRef = useRef(state);
  const paidRef = useRef(paidCents);
  const selectedRef = useRef(selectedCode);
  const interact3DRef = useRef<(target: InteractiveTarget, meta?: InteractMeta) => void>(() => {});
  const serveRef = useRef<(code: SlotCode, fromStaff?: boolean) => boolean>(() => false);
  const cleanRef = useRef<(litterId?: string, fromStaff?: boolean) => void>(() => {});
  const workerRestockRef = useRef<() => SlotCode | null>(() => null);
  const workerPromoRef = useRef<() => void>(() => {});

  stateRef.current = state;
  paidRef.current = paidCents;
  selectedRef.current = selectedCode;

  useEffect(() => {
    const { firstName } = initTelegramWebApp();
    if (firstName) setPlayerName(firstName);
  }, []);

  useEffect(() => {
    return () => setShopMusicPlaying(false);
  }, []);

  useEffect(() => {
    setShopMusicPlaying(state.musicEnabled && state.soundEnabled);
    sceneRef.current?.setJukeboxPlaying(state.musicEnabled && state.soundEnabled);
  }, [state.musicEnabled, state.soundEnabled]);

  // Live ticker for cooldowns & 2x boost timer
  const hasTimer = useMemo(() => {
    const now = Date.now();
    return (
      state.rushReadyAt > now ||
      state.fountainReadyAt > now ||
      state.cafeAdReadyAt > now ||
      state.capsuleReadyAt > now ||
      state.boostEndsAt > now ||
      Object.values(state.jobReadyAt).some((ts) => ts > now)
    );
  }, [
    state.rushReadyAt,
    state.fountainReadyAt,
    state.cafeAdReadyAt,
    state.capsuleReadyAt,
    state.boostEndsAt,
    state.jobReadyAt,
  ]);

  useEffect(() => {
    if (!hasTimer) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [hasTimer]);

  const claimableQuestsCount = useMemo(() => {
    const qReady = state.dailyQuests.filter((q) => !q.claimed && q.progress >= q.target).length;
    const loginReady = state.dailyLoginClaimed ? 0 : 1;
    const gReady = SHOP_GOALS.filter((goal) => {
      if (state.claimedGoalIds.includes(goal.id)) return false;
      return getGoalMetricValue(state, goal) >= goal.target;
    }).length;
    return qReady + loginReady + gReady;
  }, [state]);

  const persistState = useCallback(
    (next: PersistedShopState, showToast = false, includeLiveCitySim = true) => {
      const liveCitySim = includeLiveCitySim ? sceneRef.current?.getSerializedCitySim() : undefined;
      const toSave: PersistedShopState =
        includeLiveCitySim && liveCitySim ? { ...next, citySim: liveCitySim } : next;
      const payload = JSON.stringify(toSave);
      try {
        window.localStorage.setItem(STORAGE_KEY, payload);
      } catch {
        // Ignore quota
      }
      syncCloudSave(STORAGE_KEY, payload);
      if (showToast) {
        setStatus('Progress saved.');
        playSelectSound(next.soundEnabled);
      }
    },
    []
  );

  // Autosave city simulation state periodically and on page hide without forcing React re-renders
  useEffect(() => {
    const saveCitySnapshot = () => {
      if (!sceneRef.current) return;
      persistState(stateRef.current, false, true);
    };
    const id = window.setInterval(saveCitySnapshot, 15000);
    window.addEventListener('pagehide', saveCitySnapshot);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('pagehide', saveCitySnapshot);
      saveCitySnapshot();
    };
  }, [persistState]);

  // Passive City Kiosk Income Tick (every 10 seconds!)
  useEffect(() => {
    if (state.ownedKiosks.length === 0) return;
    const id = window.setInterval(() => {
      const income = stateRef.current.ownedKiosks.reduce((sum, kid) => {
        const cfg = getCityPlace(kid);
        return sum + (cfg.kioskIncomeCents ?? 0);
      }, 0);
      if (income > 0) {
        setState((prev) => {
          const next = { ...prev, cityIncomeBankCents: prev.cityIncomeBankCents + income };
          persistState(next);
          return next;
        });
      }
    }, 10000);
    return () => window.clearInterval(id);
  }, [state.ownedKiosks.length, persistState]);

  // Mount Three.js scene once
  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const shopScene = new VendingShopScene(
      el,
      {
        onSnapshot: (next) => setSnapshot(next),
        onCustomerLeft: () => {
          setState((prev) => {
            const entry = makeHistoryEntry(
              'event',
              'Customer left',
              prev.streak > 0 ? `Streak of ${prev.streak} reset` : 'Waited too long',
              0
            );
            const next: PersistedShopState = {
              ...prev,
              leftCount: prev.leftCount + 1,
              streak: 0,
              history: [entry, ...prev.history].slice(0, MAX_HISTORY_ENTRIES),
            };
            persistState(next);
            return next;
          });
          setStatus('A customer got impatient and walked out.');
          playCustomerLeftSound(stateRef.current.soundEnabled);
          triggerHapticNotification('warning');
        },
        onInteract3D: (target, meta) => interact3DRef.current(target, meta),
        onWorkerServe: (code) => serveRef.current(code, true),
        onWorkerClean: (litterId) => cleanRef.current(litterId, true),
        onWorkerRestock: () => workerRestockRef.current(),
        onWorkerPromo: () => workerPromoRef.current(),
        onContextLost: (lost) => setContextLost(lost),
      },
      stateRef.current.stockByCode,
      stateRef.current.citySim
    );
    sceneRef.current = shopScene;

    return () => {
      shopScene.dispose();
      sceneRef.current = null;
    };
  }, [persistState]);

  // Sync React -> Three.js
  useEffect(() => {
    sceneRef.current?.updateStock(state.stockByCode);
  }, [state.stockByCode]);

  useEffect(() => {
    sceneRef.current?.setCameraMode(camMode);
  }, [camMode]);

  useEffect(() => {
    sceneRef.current?.setLightingPreset(state.lightingPreset);
  }, [state.lightingPreset]);

  useEffect(() => {
    const finish = getFinishConfig(state.activeFinish);
    sceneRef.current?.setCabinetFinish(finish.colorHex, finish.metalness, finish.roughness);
  }, [state.activeFinish]);

  useEffect(() => {
    sceneRef.current?.setCustomAvatar(state.customAvatar ?? DEFAULT_MY_CHARACTER);
  }, [state.customAvatar]);

  useEffect(() => {
    sceneRef.current?.setPlayerArchetype(state.playerArchetype);
  }, [state.playerArchetype]);

  useEffect(() => {
    sceneRef.current?.setOwnedKiosks(state.ownedKiosks);
  }, [state.ownedKiosks]);

  useEffect(() => {
    const shopCfg = state.shopSettings ?? DEFAULT_PLAYER_SHOP_SETTINGS;
    sceneRef.current?.applyShopSettings(shopCfg);
  }, [state.shopSettings]);

  useEffect(() => {
    sceneRef.current?.setUpgrades({
      chiller: state.ownedUpgrades.includes('chiller'),
      patienceBox: state.ownedUpgrades.includes('patienceBox'),
      vipSign: state.ownedUpgrades.includes('vipSign'),
      tipBoost: state.ownedUpgrades.includes('tipBoost'),
      espressoBar: state.ownedUpgrades.includes('espressoBar'),
    });
  }, [state.ownedUpgrades]);

  useEffect(() => {
    sceneRef.current?.setTipJarCents(state.tipJarCents);
  }, [state.tipJarCents]);

  useEffect(() => {
    sceneRef.current?.setCleanliness(state.cleanliness);
  }, [state.cleanliness]);

  useEffect(() => {
    sceneRef.current?.setStaffState(state.staffLevels, state.staffEnabled);
  }, [state.staffLevels, state.staffEnabled]);

  useEffect(() => {
    if (snapshot.litterCount === 0) return;
    const id = window.setInterval(() => {
      setState((prev) => ({
        ...prev,
        cleanliness: Math.max(25, prev.cleanliness - snapshot.litterCount * 1.4),
      }));
    }, 4500);
    return () => window.clearInterval(id);
  }, [snapshot.litterCount]);

  const restockCostCents = state.ownedUpgrades.includes('expressCoils')
    ? RESTOCK_DISCOUNT_COST_CENTS
    : RESTOCK_COST_CENTS;
  const restockTarget = state.ownedUpgrades.includes('expressCoils')
    ? RESTOCK_UPGRADED_STOCK
    : RESTOCK_TARGET_STOCK;

  const restockShelves = useCallback(
    (wholesale = false) => {
      const currentState = stateRef.current;
      const cost = wholesale
        ? WHOLESALE_FULL_COST_CENTS
        : currentState.ownedUpgrades.includes('expressCoils')
          ? RESTOCK_DISCOUNT_COST_CENTS
          : RESTOCK_COST_CENTS;
      const target = wholesale
        ? 5
        : currentState.ownedUpgrades.includes('expressCoils')
          ? RESTOCK_UPGRADED_STOCK
          : RESTOCK_TARGET_STOCK;

      const needsRestock = SLOT_CODES.some((c) => (currentState.stockByCode[c] ?? 0) < target);
      if (!needsRestock) {
        setStatus(`All shelves are already stocked to ${target}+!`);
        playSelectSound(currentState.soundEnabled);
        return;
      }

      if (currentState.cashCents < cost) {
        setStatus(`Need ${formatCurrency(cost)} to restock.`);
        playErrorSound(currentState.soundEnabled);
        return;
      }

      stateRef.current = { ...currentState, cashCents: currentState.cashCents - cost };
      setState((prev) => {
        if (prev.cashCents < cost) return prev;
        if (!SLOT_CODES.some((c) => (prev.stockByCode[c] ?? 0) < target)) return prev;
        const entry = makeHistoryEntry(
          'spent',
          wholesale ? 'Wholesale Market pallet' : 'Restocked all shelves',
          `All slots refilled to at least ${target}`,
          -cost
        );
        let quests = advanceDailyQuests(prev.dailyQuests, 'restocks', 1);
        if (wholesale) quests = advanceDailyQuests(quests, 'marketRuns', 1);
        const base: PersistedShopState = {
          ...prev,
          cashCents: prev.cashCents - cost,
          totalSpentCents: prev.totalSpentCents + cost,
          restocks: prev.restocks + 1,
          marketRuns: prev.marketRuns + (wholesale ? 1 : 0),
          dailyQuests: quests,
          stockByCode: {
            A1: Math.max(prev.stockByCode.A1, target),
            B2: Math.max(prev.stockByCode.B2, target),
            C3: Math.max(prev.stockByCode.C3, target),
            D4: Math.max(prev.stockByCode.D4, target),
          },
          history: [entry, ...prev.history].slice(0, MAX_HISTORY_ENTRIES),
        };
        const next = applyXpGain(base, wholesale ? 35 : 25);
        sceneRef.current?.spawnFloatingText(
          wholesale ? 'WHOLESALE FULL!' : `-${formatCurrency(cost)}`,
          wholesale ? 'market' : 'crate',
          wholesale ? '#4ade80' : '#f87171'
        );
        persistState(next);
        return next;
      });
      setStatus(
        wholesale
          ? `Wholesale Market pallet delivered! All shelves full (-${formatCurrency(cost)}).`
          : `Restocked all shelves to ${target} (-${formatCurrency(cost)}).`
      );
      playRestockSound(currentState.soundEnabled);
      triggerHapticNotification('success');
    },
    [persistState]
  );

  const restockOne = useCallback(
    (code: SlotCode) => {
      const item = getItemByCode(code);
      const current = stateRef.current;
      if ((current.stockByCode[code] ?? 0) >= item.maxStock) return;
      if (current.cashCents < item.singleRestockCents) {
        setStatus(`Need ${formatCurrency(item.singleRestockCents)} to restock ${item.name}.`);
        playErrorSound(current.soundEnabled);
        return;
      }

      stateRef.current = {
        ...current,
        cashCents: current.cashCents - item.singleRestockCents,
        stockByCode: {
          ...current.stockByCode,
          [code]: Math.min(item.maxStock, (current.stockByCode[code] ?? 0) + 1),
        },
      };
      setState((prev) => {
        if ((prev.stockByCode[code] ?? 0) >= item.maxStock) return prev;
        if (prev.cashCents < item.singleRestockCents) return prev;
        const entry = makeHistoryEntry('spent', `Restocked +1 ${item.name}`, `Slot ${code}`, -item.singleRestockCents);
        const next: PersistedShopState = {
          ...prev,
          cashCents: prev.cashCents - item.singleRestockCents,
          totalSpentCents: prev.totalSpentCents + item.singleRestockCents,
          restocks: prev.restocks + 1,
          dailyQuests: advanceDailyQuests(prev.dailyQuests, 'restocks', 1),
          stockByCode: {
            ...prev.stockByCode,
            [code]: Math.min(item.maxStock, (prev.stockByCode[code] ?? 0) + 1),
          },
          history: [entry, ...prev.history].slice(0, MAX_HISTORY_ENTRIES),
        };
        persistState(next);
        return next;
      });
      sceneRef.current?.spawnFloatingText(`+1 ${code}`, 'crate', '#38bdf8');
      setStatus(`Added +1 ${item.name} (${code}) for ${formatCurrency(item.singleRestockCents)}.`);
      playRestockSound(current.soundEnabled);
    },
    [persistState]
  );

  // REAL 3D Worker Callback: Leo physically carries a box from crate to machine!
  workerRestockRef.current = () => {
    const st = stateRef.current;
    const lowCode = SLOT_CODES.find((c) => (st.stockByCode[c] ?? 0) < getItemByCode(c).maxStock);
    if (lowCode) {
      const item = getItemByCode(lowCode);
      const wholesaleCost = item.wholesaleRestockCents;
      if (st.cashCents >= wholesaleCost) {
        stateRef.current = {
          ...st,
          cashCents: st.cashCents - wholesaleCost,
          stockByCode: {
            ...st.stockByCode,
            [lowCode]: Math.min(item.maxStock, (st.stockByCode[lowCode] ?? 0) + 1),
          },
        };
        setState((prev) => {
          if ((prev.stockByCode[lowCode] ?? 0) >= item.maxStock) return prev;
          if (prev.cashCents < wholesaleCost) return prev;
          const entry = makeHistoryEntry('spent', `Leo stocked +1 ${item.name}`, 'Wholesale discount', -wholesaleCost);
          const next: PersistedShopState = {
            ...prev,
            cashCents: prev.cashCents - wholesaleCost,
            totalSpentCents: prev.totalSpentCents + wholesaleCost,
            restocks: prev.restocks + 1,
            dailyQuests: advanceDailyQuests(prev.dailyQuests, 'restocks', 1),
            stockByCode: {
              ...prev.stockByCode,
              [lowCode]: Math.min(item.maxStock, (prev.stockByCode[lowCode] ?? 0) + 1),
            },
            history: [entry, ...prev.history].slice(0, MAX_HISTORY_ENTRIES),
          };
          persistState(next);
          return next;
        });
        sceneRef.current?.spawnFloatingText(`LEO +1 ${lowCode}`, 'machine', '#fbbf24');
        return lowCode;
      }
    }
    // Even if shelves are full, Leo brings back a wholesale rebate cash bonus!
    const rebate = 65 + (st.staffLevels.runner - 1) * 30;
    setState((prev) => {
      const entry = makeHistoryEntry('earned', 'Leo wholesale rebate', 'Stock run bonus', rebate);
      const next: PersistedShopState = {
        ...prev,
        cashCents: prev.cashCents + rebate,
        lifetimeEarnedCents: prev.lifetimeEarnedCents + rebate,
        dailyQuests: advanceDailyQuests(prev.dailyQuests, 'earnedCents', rebate),
        history: [entry, ...prev.history].slice(0, MAX_HISTORY_ENTRIES),
      };
      persistState(next);
      return next;
    });
    sceneRef.current?.spawnFloatingText(`LEO +${formatCurrency(rebate)}`, 'crate', '#fbbf24');
    return null;
  };

  // REAL 3D Worker Callback: Zoe waves flyers outside the doorway & brings paying shoppers!
  workerPromoRef.current = () => {
    const bonus = 75 + (stateRef.current.staffLevels.host - 1) * 35;
    sceneRef.current?.triggerRushWave();
    setState((prev) => {
      const entry = makeHistoryEntry('earned', 'Zoe street promo', 'Invited shoppers at doorway', bonus);
      const next: PersistedShopState = {
        ...prev,
        cashCents: prev.cashCents + bonus,
        lifetimeEarnedCents: prev.lifetimeEarnedCents + bonus,
        dailyQuests: advanceDailyQuests(prev.dailyQuests, 'earnedCents', bonus),
        history: [entry, ...prev.history].slice(0, MAX_HISTORY_ENTRIES),
      };
      persistState(next);
      return next;
    });
    sceneRef.current?.spawnFloatingText(`ZOE +${formatCurrency(bonus)}`, 'door', '#c084fc');
  };

  const adjustPrice = useCallback(
    (code: SlotCode, deltaCents: number) => {
      const item = getItemByCode(code);
      setState((prev) => {
        const cur = prev.priceByCode[code] ?? item.priceCents;
        const clamped = Math.max(MIN_ITEM_PRICE_CENTS, Math.min(MAX_ITEM_PRICE_CENTS, cur + deltaCents));
        if (clamped === cur) return prev;
        const next = { ...prev, priceByCode: { ...prev.priceByCode, [code]: clamped } };
        persistState(next);
        return next;
      });
      playSelectSound(stateRef.current.soundEnabled);
    },
    [persistState]
  );

  const collectTipJar = useCallback(() => {
    const amount = stateRef.current.tipJarCents;
    if (amount <= 0) return;
    stateRef.current = {
      ...stateRef.current,
      cashCents: stateRef.current.cashCents + amount,
      tipJarCents: 0,
    };
    setState((prev) => {
      if (prev.tipJarCents <= 0) return prev;
      const entry = makeHistoryEntry('earned', 'Collected tip jar', 'Counter glass jar', prev.tipJarCents);
      const quests = advanceDailyQuests(
        advanceDailyQuests(prev.dailyQuests, 'tipCollects', 1),
        'earnedCents',
        prev.tipJarCents
      );
      const base: PersistedShopState = {
        ...prev,
        cashCents: prev.cashCents + prev.tipJarCents,
        lifetimeEarnedCents: prev.lifetimeEarnedCents + prev.tipJarCents,
        tipJarCents: 0,
        dailyQuests: quests,
        history: [entry, ...prev.history].slice(0, MAX_HISTORY_ENTRIES),
      };
      const next = applyXpGain(base, 15);
      persistState(next);
      return next;
    });
    sceneRef.current?.spawnFloatingText(`+${formatCurrency(amount)} TIPS`, 'tipjar', '#fbbf24');
    setStatus(`Collected ${formatCurrency(amount)} from the tip jar!`);
    playTipCollectSound(stateRef.current.soundEnabled);
  }, [persistState]);

  const cleanShopLitter = useCallback(
    (litterId?: string, fromStaff = false) => {
      const removed = litterId ? sceneRef.current?.removeLitter(litterId) : sceneRef.current?.removeLitter();
      const hadLowClean = stateRef.current.cleanliness < 100;
      if (!removed && !hadLowClean && !fromStaff) return;

      const reward = removed || fromStaff ? LITTER_CLEAN_REWARD_CENTS : 25;
      stateRef.current = {
        ...stateRef.current,
        cleanliness: Math.min(100, stateRef.current.cleanliness + 25),
      };
      setState((prev) => {
        if (!removed && !fromStaff && prev.cleanliness >= 100) return prev;
        const entry = makeHistoryEntry(
          'earned',
          fromStaff ? 'Maya swept up cup' : 'Cleaned shop floor',
          'Shop cleanliness restored',
          reward
        );
        const quests = advanceDailyQuests(
          advanceDailyQuests(prev.dailyQuests, 'litterCleaned', removed || fromStaff ? 1 : 0),
          'earnedCents',
          reward
        );
        const base: PersistedShopState = {
          ...prev,
          cashCents: prev.cashCents + reward,
          lifetimeEarnedCents: prev.lifetimeEarnedCents + reward,
          litterCleaned: prev.litterCleaned + (removed || fromStaff ? 1 : 0),
          cleanliness: Math.min(100, prev.cleanliness + 25),
          dailyQuests: quests,
          history: [entry, ...prev.history].slice(0, MAX_HISTORY_ENTRIES),
        };
        const next = applyXpGain(base, 14);
        persistState(next);
        return next;
      });
      sceneRef.current?.spawnFloatingText(
        fromStaff ? `MAYA +${formatCurrency(reward)}` : `CLEAN +${formatCurrency(reward)}`,
        'center',
        '#4ade80'
      );
      if (!fromStaff) {
        setStatus(`Tidied up the shop (+${formatCurrency(reward)})!`);
        playCleanSound(stateRef.current.soundEnabled);
      }
    },
    [persistState]
  );
  cleanRef.current = cleanShopLitter;

  const toggleMusic = useCallback(() => {
    setState((prev) => {
      const next = { ...prev, musicEnabled: !prev.musicEnabled };
      persistState(next);
      return next;
    });
    sceneRef.current?.spawnFloatingText(
      !stateRef.current.musicEnabled ? 'LO-FI ON' : 'LO-FI OFF',
      'jukebox',
      '#f472b6'
    );
    playSelectSound(stateRef.current.soundEnabled);
  }, [persistState]);

  const addCoin = useCallback(
    (cents: number) => {
      if (cents <= 0 || stateRef.current.cashCents < cents) {
        setStatus(`Need ${formatCurrency(cents)} in Cash.`);
        playErrorSound(stateRef.current.soundEnabled);
        return;
      }
      // Atomic synchronous deduction prevents double-click phantom money in coin slot
      stateRef.current = { ...stateRef.current, cashCents: stateRef.current.cashCents - cents };
      paidRef.current += cents;
      setPaidCents(paidRef.current);
      setState((prev) => {
        if (prev.cashCents < cents) return prev;
        const next = { ...prev, cashCents: prev.cashCents - cents };
        persistState(next);
        return next;
      });
      playCoinSound(stateRef.current.soundEnabled, cents);
      triggerHaptic('light');
    },
    [persistState]
  );

  const refund = useCallback(() => {
    const amt = paidRef.current;
    if (amt <= 0) return;
    // Zero slot ref synchronously so rapid double-clicks can never refund twice
    paidRef.current = 0;
    stateRef.current = { ...stateRef.current, cashCents: stateRef.current.cashCents + amt };
    setPaidCents(0);
    setState((prev) => {
      const next = { ...prev, cashCents: prev.cashCents + amt };
      persistState(next);
      return next;
    });
    setStatus(`Refunded ${formatCurrency(amt)}.`);
    playRefundSound(stateRef.current.soundEnabled);
  }, [persistState]);

  const serveCustomer = useCallback(
    (code: SlotCode, fromStaff = false) => {
      const item = getItemByCode(code);
      const currentState = stateRef.current;
      const stock = currentState.stockByCode[code] ?? 0;

      if (stock <= 0) {
        if (!fromStaff) {
          setStatus(`${item.name} is sold out! Restock at crate or Wholesale Market.`);
          playErrorSound(currentState.soundEnabled);
        }
        return false;
      }

      const serveResult = sceneRef.current?.tryServeFrontCustomer(code);
      if (!serveResult || !serveResult.servedCustomer) return false;

      // Sync stock decrement immediately so rapid clicks can't double-sell a single unit
      stateRef.current = {
        ...currentState,
        stockByCode: { ...currentState.stockByCode, [code]: Math.max(0, stock - 1) },
      };

      sceneRef.current?.spawnDrop(item.colorHex, code);

      setState((prev) => {
        const customPrice = prev.priceByCode[code] ?? item.priceCents;
        const overcharge = Math.max(0, customPrice - item.priceCents);
        const priceTipMult = Math.max(0.45, 1 - overcharge / 260);
        const adjustedTip = Math.round(serveResult.tipCents * priceTipMult);
        const boostMult = Date.now() < prev.boostEndsAt ? 2 : 1;

        const nextStreak = prev.streak + 1;
        const streakBonusCents = Math.min(100, Math.max(0, (nextStreak - 1) * 25));
        const earnedCents = (customPrice + adjustedTip + streakBonusCents) * boostMult;

        const jarBase = serveResult.isVip ? 55 : 25;
        const jarCut = Math.round(jarBase * (prev.ownedUpgrades.includes('tipBoost') ? 1.4 : 1.0));

        const alienGemBonus = serveResult.isAlien ? 1 : 0;
        const guestLabel = serveResult.isAlien
          ? 'ALIEN '
          : serveResult.isVip
            ? 'VIP '
            : '';

        const entry = makeHistoryEntry(
          'earned',
          `${guestLabel}Served ${item.name} (${code})`,
          `${fromStaff ? 'By Sam · ' : ''}${boostMult > 1 ? '2× BOOST · ' : ''}${alienGemBonus > 0 ? '+1◆ · ' : ''}Tip ${formatCurrency(adjustedTip)}`,
          earnedCents
        );

        let quests = advanceDailyQuests(prev.dailyQuests, 'served', 1);
        quests = advanceDailyQuests(quests, 'earnedCents', earnedCents);
        if (serveResult.isVip || serveResult.isAlien) quests = advanceDailyQuests(quests, 'vipsServed', 1);

        let nextContract = prev.contract;
        let contractBonusCents = 0;
        let contractBonusXp = 0;
        let nextContractsDone = prev.contractsDone;
        const extraHistory: HistoryEntry[] = [entry];

        if (prev.contract.code === code) {
          const nextProg = prev.contract.progress + 1;
          if (nextProg >= prev.contract.target) {
            contractBonusCents = prev.contract.rewardCents;
            contractBonusXp = prev.contract.xpReward;
            nextContractsDone += 1;
            extraHistory.unshift(
              makeHistoryEntry('earned', 'Contract complete!', `${prev.contract.target} ${item.name}`, contractBonusCents)
            );
            nextContract = createNextContract(nextContractsDone);
          } else {
            nextContract = { ...prev.contract, progress: nextProg };
          }
        }

        const base: PersistedShopState = {
          ...prev,
          cashCents: prev.cashCents + earnedCents + contractBonusCents,
          gems: prev.gems + alienGemBonus,
          lifetimeEarnedCents: prev.lifetimeEarnedCents + earnedCents + contractBonusCents,
          tipJarCents: prev.tipJarCents + jarCut,
          served: prev.served + 1,
          vipsServed: prev.vipsServed + (serveResult.isVip || serveResult.isAlien ? 1 : 0),
          contractsDone: nextContractsDone,
          contract: nextContract,
          dailyQuests: quests,
          streak: nextStreak,
          bestStreak: Math.max(prev.bestStreak, nextStreak),
          stockByCode: { ...prev.stockByCode, [code]: Math.max(0, (prev.stockByCode[code] ?? 0) - 1) },
          soldByCode: { ...prev.soldByCode, [code]: (prev.soldByCode[code] ?? 0) + 1 },
          history: [...extraHistory, ...prev.history].slice(0, MAX_HISTORY_ENTRIES),
        };
        const next = applyXpGain(base, (serveResult.isAlien ? 95 : serveResult.isVip ? 70 : 40) + contractBonusXp);
        sceneRef.current?.spawnFloatingText(
          serveResult.isAlien
            ? `UFO +${formatCurrency(earnedCents)} +1◆`
            : fromStaff
              ? `SAM +${formatCurrency(earnedCents)}`
              : serveResult.isVip
                ? `VIP +${formatCurrency(earnedCents)}`
                : `+${formatCurrency(earnedCents)}`,
          'machine',
          serveResult.isAlien ? '#7ed957' : serveResult.isVip || boostMult > 1 ? '#fbbf24' : '#4ade80'
        );
        persistState(next);
        return next;
      });

      if (!fromStaff) {
        playDispenseSound(currentState.soundEnabled, true, serveResult.isVip);
        triggerHapticNotification('success');
      }
      return true;
    },
    [persistState]
  );
  serveRef.current = serveCustomer;

  const vendSelected = useCallback(
    (code: SlotCode) => {
      const item = getItemByCode(code);
      const currentState = stateRef.current;
      const frontWant = sceneRef.current?.getFrontCustomerWant() ?? null;
      if (frontWant && frontWant === code) {
        serveCustomer(code);
        return;
      }
      const stock = currentState.stockByCode[code] ?? 0;
      if (stock <= 0) {
        setStatus(`${item.name} is sold out!`);
        playErrorSound(currentState.soundEnabled);
        return;
      }
      const unitPrice = currentState.priceByCode[code] ?? item.priceCents;
      if (paidRef.current < unitPrice) {
        setStatus(`Need ${formatCurrency(unitPrice - paidRef.current)} more in slot.`);
        playErrorSound(currentState.soundEnabled);
        return;
      }
      const changeCents = paidRef.current - unitPrice;
      // Atomic slot & stock update prevents duplicate change/items on spam clicks
      paidRef.current = 0;
      stateRef.current = {
        ...currentState,
        cashCents: currentState.cashCents + changeCents,
        stockByCode: { ...currentState.stockByCode, [code]: Math.max(0, stock - 1) },
      };
      setPaidCents(0);
      sceneRef.current?.spawnDrop(item.colorHex, code);
      setState((prev) => {
        const curStock = prev.stockByCode[code] ?? 0;
        if (curStock <= 0) return prev;
        const entry = makeHistoryEntry('spent', `Bought ${item.name} (${code})`, 'Added to bag', -unitPrice);
        const next = applyXpGain(
          {
            ...prev,
            cashCents: prev.cashCents + changeCents,
            totalSpentCents: prev.totalSpentCents + unitPrice,
            bag: prev.bag + 1,
            stockByCode: { ...prev.stockByCode, [code]: Math.max(0, curStock - 1) },
            soldByCode: { ...prev.soldByCode, [code]: (prev.soldByCode[code] ?? 0) + 1 },
            history: [entry, ...prev.history].slice(0, MAX_HISTORY_ENTRIES),
          },
          15
        );
        persistState(next);
        return next;
      });
      playDispenseSound(currentState.soundEnabled, false);
    },
    [persistState, serveCustomer]
  );

  // Daily Quest & Gem Handlers
  const handleClaimDailyLogin = useCallback(() => {
    const st = stateRef.current;
    if (st.dailyLoginClaimed) return;
    const cashBonus = 150 + st.dailyStreak * 50;
    const gemBonus = 1 + Math.min(4, Math.floor(st.dailyStreak / 2));
    stateRef.current = { ...st, dailyLoginClaimed: true, cashCents: st.cashCents + cashBonus, gems: st.gems + gemBonus };
    setState((prev) => {
      if (prev.dailyLoginClaimed) return prev;
      const pCashBonus = 150 + prev.dailyStreak * 50;
      const pGemBonus = 1 + Math.min(4, Math.floor(prev.dailyStreak / 2));
      const entry = makeHistoryEntry(
        'earned',
        `Day ${prev.dailyStreak} login bonus`,
        `+${pGemBonus}◆ gems`,
        pCashBonus
      );
      const next = applyXpGain(
        {
          ...prev,
          cashCents: prev.cashCents + pCashBonus,
          lifetimeEarnedCents: prev.lifetimeEarnedCents + pCashBonus,
          gems: prev.gems + pGemBonus,
          dailyLoginClaimed: true,
          history: [entry, ...prev.history].slice(0, MAX_HISTORY_ENTRIES),
        },
        35
      );
      persistState(next);
      return next;
    });
    setStatus(`Claimed Day ${st.dailyStreak} bonus: +${formatCurrency(cashBonus)} and +${gemBonus}◆!`);
    playTipCollectSound(st.soundEnabled);
    triggerHapticNotification('success');
  }, [persistState]);

  const handleClaimDailyQuest = useCallback(
    (quest: DailyQuestItem) => {
      const targetRef = stateRef.current.dailyQuests.find((q) => q.id === quest.id);
      if (!targetRef || targetRef.claimed || targetRef.progress < targetRef.target) return;
      stateRef.current = {
        ...stateRef.current,
        dailyQuests: stateRef.current.dailyQuests.map((q) => (q.id === quest.id ? { ...q, claimed: true } : q)),
      };
      setState((prev) => {
        const target = prev.dailyQuests.find((q) => q.id === quest.id);
        if (!target || target.claimed || target.progress < target.target) return prev;
        const entry = makeHistoryEntry(
          'earned',
          `Quest: ${target.title}`,
          `+${target.rewardGems}◆ gems`,
          target.rewardCashCents
        );
        const next = applyXpGain(
          {
            ...prev,
            cashCents: prev.cashCents + target.rewardCashCents,
            lifetimeEarnedCents: prev.lifetimeEarnedCents + target.rewardCashCents,
            gems: prev.gems + target.rewardGems,
            dailyQuests: prev.dailyQuests.map((q) => (q.id === quest.id ? { ...q, claimed: true } : q)),
            history: [entry, ...prev.history].slice(0, MAX_HISTORY_ENTRIES),
          },
          55
        );
        persistState(next);
        return next;
      });
      setStatus(`Quest complete! +${formatCurrency(targetRef.rewardCashCents)} & +${targetRef.rewardGems}◆.`);
      playRestockSound(stateRef.current.soundEnabled);
      triggerHapticNotification('success');
    },
    [persistState]
  );

  const handleRerollQuests = useCallback(() => {
    if (stateRef.current.gems < QUEST_REROLL_GEM_COST) return;
    stateRef.current = { ...stateRef.current, gems: stateRef.current.gems - QUEST_REROLL_GEM_COST };
    setState((prev) => {
      if (prev.gems < QUEST_REROLL_GEM_COST) return prev;
      const next: PersistedShopState = {
        ...prev,
        gems: prev.gems - QUEST_REROLL_GEM_COST,
        dailyQuests: generateDailyQuests(prev.dailyDateKey, Date.now() % 9999),
      };
      persistState(next);
      return next;
    });
    setStatus('Rotated 3 fresh Daily Quests!');
    playSelectSound(stateRef.current.soundEnabled);
  }, [persistState]);

  const handleActivateBoost = useCallback(() => {
    if (stateRef.current.gems < BOOST_GEM_COST) return;
    const until = Date.now() + 60_000;
    stateRef.current = { ...stateRef.current, gems: stateRef.current.gems - BOOST_GEM_COST, boostEndsAt: until };
    setNowMs(Date.now());
    setState((prev) => {
      if (prev.gems < BOOST_GEM_COST) return prev;
      const entry = makeHistoryEntry('event', '2× Cash Boost activated', '60 seconds double sales', 0);
      const next: PersistedShopState = {
        ...prev,
        gems: prev.gems - BOOST_GEM_COST,
        boostEndsAt: until,
        history: [entry, ...prev.history].slice(0, MAX_HISTORY_ENTRIES),
      };
      persistState(next);
      return next;
    });
    sceneRef.current?.spawnFloatingText('2× CASH 60s!', 'center', '#e879f9');
    setStatus('2× Cash Boost active for 60 seconds!');
    playTipCollectSound(stateRef.current.soundEnabled);
  }, [persistState]);

  const handleSpinCapsule = useCallback(
    (useGems: boolean) => {
      const now = Date.now();
      const st = stateRef.current;
      if (st.capsuleReadyAt > now) {
        const wait = Math.ceil((st.capsuleReadyAt - now) / 1000);
        setStatus(`Arcade capsule cooling down (${wait}s left).`);
        playErrorSound(st.soundEnabled);
        return;
      }
      if (useGems && st.gems < CAPSULE_GEM_COST) {
        setStatus(`Need ${CAPSULE_GEM_COST}◆ to spin with gems (or spin for ${formatCurrency(CAPSULE_CASH_COST_CENTS)}).`);
        playErrorSound(st.soundEnabled);
        return;
      }
      if (!useGems && st.cashCents < CAPSULE_CASH_COST_CENTS) {
        setStatus(`Need ${formatCurrency(CAPSULE_CASH_COST_CENTS)} to play the Arcade capsule!`);
        playErrorSound(st.soundEnabled);
        return;
      }

      const { winCash, winGems, tier } = rollArcadeCapsule();
      const nextReadyAt = now + CAPSULE_COOLDOWN_SEC * 1000;
      const cashCost = useGems ? 0 : CAPSULE_CASH_COST_CENTS;
      const gemCost = useGems ? CAPSULE_GEM_COST : 0;

      // Update ref synchronously to block rapid double-click / infinite spin exploits
      stateRef.current = {
        ...st,
        cashCents: st.cashCents - cashCost + winCash,
        gems: st.gems - gemCost + winGems,
        capsuleReadyAt: nextReadyAt,
      };
      setNowMs(now);

      setState((prev) => {
        if (prev.capsuleReadyAt > now) return prev;
        if (useGems && prev.gems < CAPSULE_GEM_COST) return prev;
        if (!useGems && prev.cashCents < CAPSULE_CASH_COST_CENTS) return prev;

        const netDelta = winCash - cashCost;
        const entry = makeHistoryEntry(
          netDelta >= 0 ? 'earned' : 'spent',
          `Arcade Capsule (${tier})`,
          winGems > 0
            ? `Paid ${useGems ? `${gemCost}◆` : formatCurrency(cashCost)} · Won ${formatCurrency(winCash)} + ${winGems}◆`
            : `Paid ${useGems ? `${gemCost}◆` : formatCurrency(cashCost)} · Won ${formatCurrency(winCash)}`,
          netDelta
        );
        const next = applyXpGain(
          {
            ...prev,
            gems: prev.gems - gemCost + winGems,
            cashCents: prev.cashCents - cashCost + winCash,
            totalSpentCents: prev.totalSpentCents + cashCost,
            lifetimeEarnedCents: prev.lifetimeEarnedCents + winCash,
            capsuleReadyAt: nextReadyAt,
            history: [entry, ...prev.history].slice(0, MAX_HISTORY_ENTRIES),
          },
          30
        );
        persistState(next);
        return next;
      });
      sceneRef.current?.spawnFloatingText(
        winGems > 0 ? `${tier}: +${formatCurrency(winCash)} +${winGems}◆` : `${tier}: +${formatCurrency(winCash)}`,
        'arcade',
        tier === 'JACKPOT' ? '#fbbf24' : '#e879f9'
      );
      setStatus(
        `${tier} capsule! Won ${formatCurrency(winCash)}${winGems > 0 ? ` + ${winGems}◆` : ''} (spent ${
          useGems ? `${gemCost}◆` : formatCurrency(cashCost)
        }).`
      );
      playTipCollectSound(st.soundEnabled);
    },
    [persistState]
  );

  // City Actions
  const handleSelectAvatar = useCallback(
    (archetype: CharacterArchetype) => {
      setState((prev) => {
        const next = { ...prev, playerArchetype: archetype };
        persistState(next);
        return next;
      });
      const meta = getCharacterMeta(archetype);
      setStatus(`Playing as ${meta.name}! Switch to Shop or Follow view to see yourself.`);
      playSelectSound(stateRef.current.soundEnabled);
    },
    [persistState]
  );

  const handleSummonAlien = useCallback(() => {
    if (stateRef.current.gems < ALIEN_SUMMON_GEM_COST) return;
    stateRef.current = { ...stateRef.current, gems: stateRef.current.gems - ALIEN_SUMMON_GEM_COST };
    setState((prev) => {
      if (prev.gems < ALIEN_SUMMON_GEM_COST) return prev;
      const entry = makeHistoryEntry('event', 'Summoned Alien visitor', '3× tip + 1◆ bonus when served', 0);
      const next: PersistedShopState = {
        ...prev,
        gems: prev.gems - ALIEN_SUMMON_GEM_COST,
        history: [entry, ...prev.history].slice(0, MAX_HISTORY_ENTRIES),
      };
      persistState(next);
      return next;
    });
    sceneRef.current?.summonAlienVisitor();
    sceneRef.current?.spawnFloatingText('ALIEN ARRIVING!', 'door', '#7ed957');
    setStatus('An Alien is walking through the entrance! Serve it for 3× tips + 1◆.');
    playTipCollectSound(stateRef.current.soundEnabled);
  }, [persistState]);

  const handleVisitPlace = useCallback((placeId: CityPlaceId) => {
    sceneRef.current?.teleportToPlace(placeId);
    setCamMode('first');
    const place = getCityPlace(placeId);
    setStatus(`Visited ${place.name}! Drag to look around.`);
    playSelectSound(stateRef.current.soundEnabled);
  }, []);

  const handleBuyKiosk = useCallback(
    (placeId: CityPlaceId) => {
      const place = getCityPlace(placeId);
      const cost = place.kioskCostCents;
      if (!cost || stateRef.current.ownedKiosks.includes(placeId) || stateRef.current.cashCents < cost) return;
      stateRef.current = {
        ...stateRef.current,
        cashCents: stateRef.current.cashCents - cost,
        ownedKiosks: [...stateRef.current.ownedKiosks, placeId],
      };
      setState((prev) => {
        if (prev.ownedKiosks.includes(placeId) || prev.cashCents < cost) return prev;
        const entry = makeHistoryEntry(
          'spent',
          `Opened ${place.shortLabel} Kiosk`,
          `Passive +${formatCurrency(place.kioskIncomeCents ?? 0)} every 10s`,
          -cost
        );
        const next = applyXpGain(
          {
            ...prev,
            cashCents: prev.cashCents - cost,
            totalSpentCents: prev.totalSpentCents + cost,
            ownedKiosks: [...prev.ownedKiosks, placeId],
            history: [entry, ...prev.history].slice(0, MAX_HISTORY_ENTRIES),
          },
          80
        );
        persistState(next);
        return next;
      });
      setStatus(`Opened a new 3D vending kiosk at ${place.name}!`);
      playRestockSound(stateRef.current.soundEnabled);
      triggerHapticNotification('success');
    },
    [persistState]
  );

  const handleCollectCityIncome = useCallback(() => {
    const bank = stateRef.current.cityIncomeBankCents;
    if (bank <= 0) return;
    stateRef.current = { ...stateRef.current, cityIncomeBankCents: 0, cashCents: stateRef.current.cashCents + bank };
    setState((prev) => {
      if (prev.cityIncomeBankCents <= 0) return prev;
      const entry = makeHistoryEntry('earned', 'City kiosk income', `${prev.ownedKiosks.length} kiosks`, prev.cityIncomeBankCents);
      const next = applyXpGain(
        {
          ...prev,
          cashCents: prev.cashCents + prev.cityIncomeBankCents,
          lifetimeEarnedCents: prev.lifetimeEarnedCents + prev.cityIncomeBankCents,
          cityIncomeBankCents: 0,
          dailyQuests: advanceDailyQuests(prev.dailyQuests, 'earnedCents', prev.cityIncomeBankCents),
          history: [entry, ...prev.history].slice(0, MAX_HISTORY_ENTRIES),
        },
        25
      );
      persistState(next);
      return next;
    });
    setStatus(`Collected ${formatCurrency(bank)} from your city kiosks!`);
    playTipCollectSound(stateRef.current.soundEnabled);
  }, [persistState]);

  const handleFountainWish = useCallback(() => {
    const now = Date.now();
    if (stateRef.current.fountainReadyAt > now) {
      const wait = Math.ceil((stateRef.current.fountainReadyAt - now) / 1000);
      setStatus(`Fountain wish recharging (${wait}s left).`);
      playErrorSound(stateRef.current.soundEnabled);
      return;
    }
    const nextReadyAt = now + FOUNTAIN_COOLDOWN_SEC * 1000;
    stateRef.current = { ...stateRef.current, fountainReadyAt: nextReadyAt };
    setNowMs(now);
    const wonGem = Math.random() < 0.72 ? 1 : 2;
    const cash = 125;
    setState((prev) => {
      if (prev.fountainReadyAt > now) return prev;
      const entry = makeHistoryEntry('earned', 'Plaza fountain wish', `+${wonGem}◆ found`, cash);
      const next = applyXpGain(
        {
          ...prev,
          cashCents: prev.cashCents + cash,
          lifetimeEarnedCents: prev.lifetimeEarnedCents + cash,
          gems: prev.gems + wonGem,
          fountainReadyAt: nextReadyAt,
          dailyQuests: advanceDailyQuests(prev.dailyQuests, 'earnedCents', cash),
          history: [entry, ...prev.history].slice(0, MAX_HISTORY_ENTRIES),
        },
        20
      );
      persistState(next);
      return next;
    });
    sceneRef.current?.spawnFloatingText(`+$1.25 +${wonGem}◆`, 'fountain', '#38bdf8');
    setStatus(`Fountain wish granted +$1.25 and +${wonGem}◆!`);
    playTipCollectSound(stateRef.current.soundEnabled);
  }, [persistState]);

  const handleCafePromo = useCallback(() => {
    const now = Date.now();
    const st = stateRef.current;
    if (st.cafeAdReadyAt > now) {
      const wait = Math.ceil((st.cafeAdReadyAt - now) / 1000);
      setStatus(`Cafe promo cooling down (${wait}s left).`);
      playErrorSound(st.soundEnabled);
      return;
    }
    if (st.cashCents < 150) {
      setStatus('Need $1.50 to run the Corner Cafe VIP promo.');
      playErrorSound(st.soundEnabled);
      return;
    }
    const nextReadyAt = now + CAFE_AD_COOLDOWN_SEC * 1000;
    stateRef.current = {
      ...st,
      cashCents: st.cashCents - 150,
      cafeAdReadyAt: nextReadyAt,
    };
    setNowMs(now);
    sceneRef.current?.triggerRushWave();
    setState((prev) => {
      if (prev.cafeAdReadyAt > now || prev.cashCents < 150) return prev;
      const entry = makeHistoryEntry('spent', 'Cafe VIP flyer promo', 'Spawned busy crowd', -150);
      const next = applyXpGain(
        {
          ...prev,
          cashCents: prev.cashCents - 150,
          totalSpentCents: prev.totalSpentCents + 150,
          cafeAdReadyAt: nextReadyAt,
          history: [entry, ...prev.history].slice(0, MAX_HISTORY_ENTRIES),
        },
        30
      );
      persistState(next);
      return next;
    });
    sceneRef.current?.spawnFloatingText('VIP CROWD!', 'cafe', '#fb7185');
    setStatus('Corner Cafe flyers sent a rush crowd to your vending shop!');
    playRestockSound(stateRef.current.soundEnabled);
  }, [persistState]);

  // Unified 3D Click Handler (interior + city + accessible homes!)
  interact3DRef.current = (target: InteractiveTarget, meta?: InteractMeta) => {
    if (target === 'home') {
      if (meta?.homeExitId) {
        sceneRef.current?.exitHome();
        setStatus('Stepped back outside onto the residential street.');
        playSelectSound(stateRef.current.soundEnabled);
        return;
      }
      if (meta?.homeId) {
        const homeInfo = getHomeInterior(meta.homeId);
        sceneRef.current?.enterHome(meta.homeId);
        setStatus(
          homeInfo ? `Entered ${homeInfo.name} (${homeInfo.tierLabel}).` : 'Entered residential home.'
        );
        playSelectSound(stateRef.current.soundEnabled);
        return;
      }
    }
    if (target === 'door') {
      if (snapshot.currentPlace === 'shop') handleVisitPlace('plaza');
      else handleVisitPlace('shop');
      return;
    }
    if (target === 'fountain') return handleFountainWish();
    if (target === 'market') return restockShelves(true);
    if (target === 'arcade') {
      const st = stateRef.current;
      if (st.cashCents >= CAPSULE_CASH_COST_CENTS) return handleSpinCapsule(false);
      if (st.gems >= CAPSULE_GEM_COST) return handleSpinCapsule(true);
      setStatus(`Need ${formatCurrency(CAPSULE_CASH_COST_CENTS)} or ${CAPSULE_GEM_COST}◆ to spin the Arcade capsule!`);
      playErrorSound(st.soundEnabled);
      return;
    }
    if (target === 'cafe') {
      const st = stateRef.current;
      if (st.cafeAdReadyAt > Date.now()) {
        setStatus(`Cafe flyer promo cooling down (${Math.ceil((st.cafeAdReadyAt - Date.now()) / 1000)}s).`);
        playErrorSound(st.soundEnabled);
        return;
      }
      if (st.cashCents < 150) {
        setStatus('Need $1.50 to run Corner Cafe VIP flyers.');
        playErrorSound(st.soundEnabled);
        return;
      }
      return handleCafePromo();
    }
    if (target === 'crate') return restockShelves(false);
    if (target === 'tipjar') {
      if (stateRef.current.tipJarCents > 0) collectTipJar();
      else setStatus('Tip jar is empty — serve customers to collect tips!');
      return;
    }
    if (target === 'jukebox') return toggleMusic();
    if (target === 'litter') return cleanShopLitter(meta?.litterId);
    if (target === 'mystery_crate') {
      const reward = sceneRef.current?.claimMysteryCrate();
      if (!reward) return;
      const now = Date.now();
      setState((prev) => {
        const nextCash = prev.cashCents + reward.cashCents;
        const nextGems = prev.gems + reward.gems;
        const nextBoostEnds =
          reward.boostSec > 0 ? Math.max(prev.boostEndsAt, now) + reward.boostSec * 1000 : prev.boostEndsAt;
        const parts: string[] = [];
        if (reward.cashCents > 0) parts.push(`+${formatCurrency(reward.cashCents)}`);
        if (reward.gems > 0) parts.push(`+${reward.gems}◆`);
        if (reward.boostSec > 0) parts.push(`${reward.boostSec}s 2× Rush`);
        const next: PersistedShopState = {
          ...prev,
          cashCents: nextCash,
          lifetimeEarnedCents: prev.lifetimeEarnedCents + reward.cashCents,
          gems: nextGems,
          boostEndsAt: nextBoostEnds,
          history: [
            {
              ...makeHistoryEntry('earned', 'Mystery Crate Drop', parts.join(' · '), reward.cashCents),
              ...(reward.gems ? { gemDelta: reward.gems } : {}),
            },
            ...prev.history,
          ].slice(0, MAX_HISTORY_ENTRIES),
        };
        persistState(next);
        return next;
      });
      setStatus(
        `Opened Mystery Crate: ${
          reward.boostSec > 0
            ? `+$2.00 & ${reward.boostSec}s 2× Rush!`
            : reward.gems > 0
            ? `+${reward.gems}◆ bonus gems!`
            : `+${formatCurrency(reward.cashCents)} cash!`
        }`
      );
      playCoinSound(stateRef.current.soundEnabled, 100);
      triggerHaptic('medium');
      return;
    }
    const wantCode = sceneRef.current?.getFrontCustomerWant();
    if (wantCode) {
      setSelectedCode(wantCode);
      serveCustomer(wantCode);
      return;
    }
    vendSelected(selectedRef.current);
  };

  const handleRunJob = useCallback(
    (job: QuickJobConfig) => {
      const now = Date.now();
      if ((stateRef.current.jobReadyAt[job.id] ?? 0) > now) return;
      const nextReady = now + job.cooldownSec * 1000;
      stateRef.current = {
        ...stateRef.current,
        jobReadyAt: { ...stateRef.current.jobReadyAt, [job.id]: nextReady },
      };
      setNowMs(now);
      setState((prev) => {
        if ((prev.jobReadyAt[job.id] ?? 0) > now) return prev;
        const entry = makeHistoryEntry('earned', `Job: ${job.title}`, job.description, job.rewardCents);
        const quests = advanceDailyQuests(
          advanceDailyQuests(prev.dailyQuests, 'jobsDone', 1),
          'earnedCents',
          job.rewardCents
        );
        const next = applyXpGain(
          {
            ...prev,
            cashCents: prev.cashCents + job.rewardCents,
            lifetimeEarnedCents: prev.lifetimeEarnedCents + job.rewardCents,
            jobsDone: prev.jobsDone + 1,
            dailyQuests: quests,
            jobReadyAt: { ...prev.jobReadyAt, [job.id]: nextReady },
            history: [entry, ...prev.history].slice(0, MAX_HISTORY_ENTRIES),
          },
          20
        );
        persistState(next);
        return next;
      });
      sceneRef.current?.spawnFloatingText(`+${formatCurrency(job.rewardCents)}`, 'machine', '#fbbf24');
      playCoinSound(stateRef.current.soundEnabled, 100);
    },
    [persistState]
  );

  const handleClaimGoal = useCallback(
    (goal: GoalConfig) => {
      let claimed = false;
      setState((prev) => {
        if (prev.claimedGoalIds.includes(goal.id)) return prev;
        if (getGoalMetricValue(prev, goal) < goal.target) return prev;
        claimed = true;
        const entry = makeHistoryEntry(
          'earned',
          `Milestone: ${goal.title}`,
          `+${goal.rewardGems}◆ gems`,
          goal.rewardCents
        );
        const next = applyXpGain(
          {
            ...prev,
            cashCents: prev.cashCents + goal.rewardCents,
            lifetimeEarnedCents: prev.lifetimeEarnedCents + goal.rewardCents,
            gems: prev.gems + goal.rewardGems,
            claimedGoalIds: [...prev.claimedGoalIds, goal.id],
            history: [entry, ...prev.history].slice(0, MAX_HISTORY_ENTRIES),
          },
          50
        );
        persistState(next);
        return next;
      });
      if (claimed) {
        playRestockSound(stateRef.current.soundEnabled);
        triggerHapticNotification('success');
      }
    },
    [persistState]
  );

  const handleCallRushHour = useCallback(() => {
    const now = Date.now();
    if (stateRef.current.rushReadyAt > now) return;
    const nextReadyAt = now + RUSH_COOLDOWN_SEC * 1000;
    stateRef.current = { ...stateRef.current, rushReadyAt: nextReadyAt };
    sceneRef.current?.triggerRushWave();
    setNowMs(now);
    setState((prev) => {
      if (prev.rushReadyAt > now) return prev;
      const next = { ...prev, rushReadyAt: nextReadyAt };
      persistState(next);
      return next;
    });
    setStatus('Rush hour! Customers are walking in through the glass doorway.');
    playRestockSound(stateRef.current.soundEnabled);
  }, [persistState]);

  const handleBuyOrEquipFinish = useCallback(
    (finish: CabinetFinishConfig) => {
      const current = stateRef.current;
      if (current.ownedFinishes.includes(finish.id)) {
        stateRef.current = { ...current, activeFinish: finish.id };
        setState((prev) => {
          if (!prev.ownedFinishes.includes(finish.id)) return prev;
          const next = { ...prev, activeFinish: finish.id };
          persistState(next);
          return next;
        });
        playSelectSound(current.soundEnabled);
        return;
      }
      if (current.cashCents < finish.priceCents) {
        setStatus(`Need ${formatCurrency(finish.priceCents)} for ${finish.name} finish.`);
        playErrorSound(current.soundEnabled);
        return;
      }
      stateRef.current = {
        ...current,
        cashCents: current.cashCents - finish.priceCents,
        ownedFinishes: [...current.ownedFinishes, finish.id],
        activeFinish: finish.id,
      };
      setState((prev) => {
        if (prev.ownedFinishes.includes(finish.id) || prev.cashCents < finish.priceCents) return prev;
        const entry = makeHistoryEntry('spent', `Finish: ${finish.name}`, '3D cabinet finish', -finish.priceCents);
        const next = applyXpGain(
          {
            ...prev,
            cashCents: prev.cashCents - finish.priceCents,
            totalSpentCents: prev.totalSpentCents + finish.priceCents,
            ownedFinishes: [...prev.ownedFinishes, finish.id],
            activeFinish: finish.id,
            history: [entry, ...prev.history].slice(0, MAX_HISTORY_ENTRIES),
          },
          45
        );
        persistState(next);
        return next;
      });
      sceneRef.current?.spawnFloatingText(finish.name.toUpperCase(), 'machine', finish.swatchHex);
      playRestockSound(current.soundEnabled);
    },
    [persistState]
  );

  const handleBuyUpgrade = useCallback(
    (upgrade: UpgradeConfig) => {
      const current = stateRef.current;
      if (current.ownedUpgrades.includes(upgrade.id) || current.cashCents < upgrade.priceCents) {
        playErrorSound(current.soundEnabled);
        return;
      }
      stateRef.current = {
        ...current,
        cashCents: current.cashCents - upgrade.priceCents,
        ownedUpgrades: [...current.ownedUpgrades, upgrade.id],
      };
      setState((prev) => {
        if (prev.ownedUpgrades.includes(upgrade.id) || prev.cashCents < upgrade.priceCents) return prev;
        const entry = makeHistoryEntry('spent', `Upgrade: ${upgrade.name}`, upgrade.effectLabel, -upgrade.priceCents);
        const next = applyXpGain(
          {
            ...prev,
            cashCents: prev.cashCents - upgrade.priceCents,
            totalSpentCents: prev.totalSpentCents + upgrade.priceCents,
            ownedUpgrades: [...prev.ownedUpgrades, upgrade.id],
            history: [entry, ...prev.history].slice(0, MAX_HISTORY_ENTRIES),
          },
          65
        );
        persistState(next);
        return next;
      });
      sceneRef.current?.spawnFloatingText('UPGRADED!', 'machine', '#fbbf24');
      playRestockSound(current.soundEnabled);
    },
    [persistState]
  );

  const handleHireOrUpgradeStaff = useCallback(
    (staff: StaffConfig) => {
      const current = stateRef.current;
      const level = current.staffLevels[staff.id] ?? 0;
      if (level >= staff.maxLevel) return;
      const cost = getStaffUpgradeCost(staff, level);
      if (current.cashCents < cost) {
        setStatus(`Need ${formatCurrency(cost)} to hire/upgrade ${staff.name}.`);
        playErrorSound(current.soundEnabled);
        return;
      }
      stateRef.current = {
        ...current,
        cashCents: current.cashCents - cost,
        staffLevels: { ...current.staffLevels, [staff.id]: level + 1 },
        staffEnabled: { ...current.staffEnabled, [staff.id]: true },
      };
      setState((prev) => {
        const curLv = prev.staffLevels[staff.id] ?? 0;
        if (curLv >= staff.maxLevel) return prev;
        const curCost = getStaffUpgradeCost(staff, curLv);
        if (prev.cashCents < curCost) return prev;
        const nextLv = curLv + 1;
        const entry = makeHistoryEntry(
          'spent',
          nextLv === 1 ? `Hired ${staff.name}` : `Upgraded ${staff.name} Lv ${nextLv}`,
          staff.role,
          -curCost
        );
        const next = applyXpGain(
          {
            ...prev,
            cashCents: prev.cashCents - curCost,
            totalSpentCents: prev.totalSpentCents + curCost,
            staffLevels: { ...prev.staffLevels, [staff.id]: nextLv },
            staffEnabled: { ...prev.staffEnabled, [staff.id]: true },
            history: [entry, ...prev.history].slice(0, MAX_HISTORY_ENTRIES),
          },
          60
        );
        persistState(next);
        return next;
      });
      setStatus(`${staff.name} is now actively working in your shop!`);
      playRestockSound(current.soundEnabled);
      triggerHapticNotification('success');
    },
    [persistState]
  );

  const handleToggleStaff = useCallback(
    (id: StaffId) => {
      setState((prev) => {
        const next = { ...prev, staffEnabled: { ...prev.staffEnabled, [id]: !prev.staffEnabled[id] } };
        persistState(next);
        return next;
      });
      playSelectSound(stateRef.current.soundEnabled);
    },
    [persistState]
  );

  const setLightingPreset = useCallback(
    (preset: LightingPreset) => {
      setState((prev) => {
        const next = { ...prev, lightingPreset: preset };
        persistState(next);
        return next;
      });
      playSelectSound(stateRef.current.soundEnabled);
    },
    [persistState]
  );

  const interact = useCallback(() => {
    const shopScene = sceneRef.current;
    if (!shopScene) return;
    const aim = shopScene.getAimTarget();
    if (aim) return interact3DRef.current(aim);

    const zone = shopScene.getProximity();
    if (zone === 'mystery_crate') return interact3DRef.current('mystery_crate');
    if (zone === 'crate') return restockShelves(false);
    if (zone === 'tipjar') return collectTipJar();
    if (zone === 'jukebox') return toggleMusic();
    if (zone === 'fountain') return handleFountainWish();
    if (zone === 'market') return restockShelves(true);
    if (zone === 'arcade') {
      const st = stateRef.current;
      if (st.cashCents >= CAPSULE_CASH_COST_CENTS) return handleSpinCapsule(false);
      if (st.gems >= CAPSULE_GEM_COST) return handleSpinCapsule(true);
      setStatus(`Need ${formatCurrency(CAPSULE_CASH_COST_CENTS)} or ${CAPSULE_GEM_COST}◆ to spin the Arcade capsule!`);
      playErrorSound(st.soundEnabled);
      return;
    }
    if (zone === 'cafe') return handleCafePromo();
    if (zone === 'door') {
      return handleVisitPlace(snapshot.currentPlace === 'shop' ? 'plaza' : 'shop');
    }
    if (zone === 'home_exit') {
      sceneRef.current?.exitHome();
      setStatus('Stepped back outside onto the residential street.');
      playSelectSound(stateRef.current.soundEnabled);
      return;
    }
    const wantCode = shopScene.getFrontCustomerWant();
    if (wantCode) {
      setSelectedCode(wantCode);
      serveCustomer(wantCode);
      return;
    }
    setStatus('Aim at the machine, crate, doorway, fountain, or city buildings and press E.');
    playErrorSound(stateRef.current.soundEnabled);
  }, [
    collectTipJar,
    handleCafePromo,
    handleFountainWish,
    handleSpinCapsule,
    handleVisitPlace,
    restockShelves,
    serveCustomer,
    snapshot.currentPlace,
    toggleMusic,
  ]);

  const handleResetShop = useCallback(() => {
    paidRef.current = 0;
    setPaidCents(0);
    setSelectedCode('A1');
    setState((prev) => {
      const fresh = createFreshState(prev.soundEnabled);
      stateRef.current = fresh;
      persistState(fresh, false, false);
      return fresh;
    });
    sceneRef.current?.resetCitySim();
    setStatus('Shop and city reset. Balance is back to $0.00 + 3◆ starter gems.');
    playRefundSound(stateRef.current.soundEnabled);
  }, [persistState]);

  const handleSetSimSpeed = useCallback((speed: SimSpeed) => {
    sceneRef.current?.setSimSpeed(speed);
    const label = speed === 0 ? 'paused' : `${speed}×`;
    setStatus(`City simulation speed set to ${label}.`);
    playSelectSound(stateRef.current.soundEnabled);
  }, []);

  const handleTogglePlayerShop24h = useCallback(
    (alwaysOpen: boolean) => {
      setState((prev) => {
        const base = prev.shopSettings ?? DEFAULT_PLAYER_SHOP_SETTINGS;
        const nextSettings: PlayerShopSettings = {
          ...base,
          scheduleMode: alwaysOpen ? 'manual_open' : 'auto',
        };
        const next = { ...prev, shopSettings: nextSettings };
        persistState(next);
        return next;
      });
      sceneRef.current?.setPlayerShopAlwaysOpen(alwaysOpen);
      setStatus(alwaysOpen ? 'CoinDrop Shop set to Manual Open (24/7).' : 'CoinDrop Shop returned to Auto schedule.');
      playSelectSound(stateRef.current.soundEnabled);
    },
    [persistState]
  );

  const handleUpdateShopSettings = useCallback(
    (nextSettings: PlayerShopSettings) => {
      setState((prev) => {
        const next = { ...prev, shopSettings: nextSettings };
        persistState(next);
        return next;
      });
      sceneRef.current?.applyShopSettings(nextSettings);
      playSelectSound(stateRef.current.soundEnabled);
    },
    [persistState]
  );

  const handleEnterHome = useCallback((homeId: BuildingId) => {
    const homeInfo = getHomeInterior(homeId);
    sceneRef.current?.enterHome(homeId);
    setStatus(homeInfo ? `Entered ${homeInfo.name} (${homeInfo.tierLabel}).` : 'Entered home interior.');
    playSelectSound(stateRef.current.soundEnabled);
  }, []);

  const handleExitHome = useCallback(() => {
    sceneRef.current?.exitHome();
    setStatus('Returned to the city street.');
    playSelectSound(stateRef.current.soundEnabled);
  }, []);

  const handleInviteVoxel = useCallback((archetype: VoxelArchetype) => {
    sceneRef.current?.inviteVoxelCharacter(archetype);
    const meta = getCharacterMeta(archetype);
    setStatus(`${meta.name} (HD Voxel) arrived at the Transit Hub and is heading into town!`);
    playSelectSound(stateRef.current.soundEnabled);
  }, []);

  const handleUpdateCustomAvatar = useCallback(
    (config: PlayerAvatarConfig) => {
      setState((prev) => {
        const next: PersistedShopState = {
          ...prev,
          customAvatar: config,
          playerArchetype: 'my_character',
        };
        persistState(next);
        return next;
      });
      sceneRef.current?.setCustomAvatar(config);
      sceneRef.current?.setPlayerArchetype('my_character');
    },
    [persistState]
  );

  const handleEmote = useCallback(() => {
    const boosted = sceneRef.current?.triggerEmote() ?? 0;
    setStatus(boosted > 0 ? `Waved at ${boosted} customer${boosted > 1 ? 's' : ''} (+15% patience)!` : 'Did a victory wave!');
    playSelectSound(stateRef.current.soundEnabled);
  }, []);

  const handleDropMysteryCrate = useCallback(() => {
    const spawned = sceneRef.current?.spawnMysteryCrate();
    if (spawned) {
      setStatus('Golden Mystery Crate dropped in the Plaza! Follow the gold sky beam.');
      playCoinSound(stateRef.current.soundEnabled, 100);
    } else {
      setStatus('A Mystery Crate is already waiting outside in the Plaza!');
      playSelectSound(stateRef.current.soundEnabled);
    }
  }, []);

  const handleVipTourBus = useCallback(() => {
    sceneRef.current?.triggerVipTourBus();
    setStatus('VIP Tour Bus arrived! 2 HD Voxel stars are heading into town.');
    playCoinSound(stateRef.current.soundEnabled, 200);
  }, []);

  const toggleSound = useCallback(() => {
    setState((prev) => {
      const next = { ...prev, soundEnabled: !prev.soundEnabled };
      if (next.soundEnabled) playSelectSound(true);
      persistState(next);
      return next;
    });
  }, [persistState]);

  useEffect(() => {
    const isTypingTarget = (el: EventTarget | null) => {
      if (!(el instanceof HTMLElement)) return false;
      return el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable;
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) return;
      const k = e.key.toLowerCase();
      if (e.key === 'Shift') sceneRef.current?.setInput('sprint', true);
      else if (k === 'arrowleft' || k === 'a') sceneRef.current?.setInput('left', true);
      else if (k === 'arrowright' || k === 'd') sceneRef.current?.setInput('right', true);
      else if (k === 'arrowup' || k === 'w') sceneRef.current?.setInput('up', true);
      else if (k === 'arrowdown' || k === 's') sceneRef.current?.setInput('down', true);
      else if (k === 'q') sceneRef.current?.setInput('turnLeft', true);
      else if (k === 'r') sceneRef.current?.setInput('turnRight', true);
      else if (k === 'f') handleEmote();
      else if (k === 'e' || e.key === ' ') {
        e.preventDefault();
        interact();
      } else if (k === 'h') setDockOpen((open) => !open);
      else if (k === 'v') setCamMode((m) => (m === 'first' ? 'shop' : m === 'shop' ? 'follow' : 'first'));
      else if (k === '1') setSelectedCode('A1');
      else if (k === '2') setSelectedCode('B2');
      else if (k === '3') setSelectedCode('C3');
      else if (k === '4') setSelectedCode('D4');
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (e.key === 'Shift') sceneRef.current?.setInput('sprint', false);
      else if (k === 'arrowleft' || k === 'a') sceneRef.current?.setInput('left', false);
      else if (k === 'arrowright' || k === 'd') sceneRef.current?.setInput('right', false);
      else if (k === 'arrowup' || k === 'w') sceneRef.current?.setInput('up', false);
      else if (k === 'arrowdown' || k === 's') sceneRef.current?.setInput('down', false);
      else if (k === 'q') sceneRef.current?.setInput('turnLeft', false);
      else if (k === 'r') sceneRef.current?.setInput('turnRight', false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [interact, handleEmote]);

  const bindHold = (dir: 'left' | 'right' | 'up' | 'down') => ({
    onPointerDown: () => sceneRef.current?.setInput(dir, true),
    onPointerUp: () => sceneRef.current?.setInput(dir, false),
    onPointerLeave: () => sceneRef.current?.setInput(dir, false),
    onPointerCancel: () => sceneRef.current?.setInput(dir, false),
  });

  const selectedItem = getItemByCode(selectedCode);
  const selectedPrice = state.priceByCode[selectedCode] ?? selectedItem.priceCents;
  const selectedStock = state.stockByCode[selectedCode] ?? 0;
  const frontItem = snapshot.frontWantCode ? getItemByCode(snapshot.frontWantCode) : null;
  const matchesFront = Boolean(frontItem && frontItem.code === selectedCode && selectedStock > 0);
  const canAction = matchesFront || (selectedStock > 0 && paidCents >= selectedPrice);
  const placeName = getCityPlace(snapshot.currentPlace).name;

  const aimLabel = useMemo(() => {
    const t = snapshot.aimTarget;
    if (!t) return null;
    if (t === 'door') return snapshot.currentPlace === 'shop' ? 'Step out to City' : 'Enter Vending Shop';
    if (t === 'fountain') return 'Fountain wish (+$1.25 / ◆)';
    if (t === 'market') return `Wholesale refill (${formatCurrency(WHOLESALE_FULL_COST_CENTS)})`;
    if (t === 'arcade') return `Arcade Capsule (${formatCurrency(CAPSULE_CASH_COST_CENTS)} or ${CAPSULE_GEM_COST}◆)`;
    if (t === 'cafe') return 'Run VIP Flyers ($1.50)';
    if (t === 'crate') return `Restock crate (${formatCurrency(restockCostCents)})`;
    if (t === 'tipjar') return state.tipJarCents > 0 ? `Collect tips (${formatCurrency(state.tipJarCents)})` : 'Tip jar';
    if (t === 'jukebox') return state.musicEnabled ? 'Mute Lo-Fi Radio' : 'Play Lo-Fi Radio';
    if (t === 'litter') return `Clean cup (+${formatCurrency(LITTER_CLEAN_REWARD_CENTS)})`;
    if (t === 'mystery_crate') return 'Open Golden Mystery Crate!';
    if (frontItem) return `${snapshot.frontIsVip ? 'VIP · ' : ''}Serve ${frontItem.name} (${frontItem.code})`;
    return 'Vending machine';
  }, [snapshot.aimTarget, snapshot.currentPlace, snapshot.frontIsVip, frontItem, restockCostCents, state.tipJarCents, state.musicEnabled]);

  const tabs: { id: DockTab; label: string; activeClass: string }[] = [
    { id: 'play', label: 'Play', activeClass: 'bg-sky-400 text-slate-950' },
    { id: 'myshop', label: 'My Shop', activeClass: 'bg-emerald-400 text-slate-950' },
    { id: 'stock', label: 'Stock', activeClass: 'bg-teal-400 text-slate-950' },
    {
      id: 'quests',
      label: claimableQuestsCount > 0 ? `Quests (${claimableQuestsCount})` : 'Quests',
      activeClass: 'bg-amber-400 text-slate-950',
    },
    { id: 'city', label: 'City', activeClass: 'bg-fuchsia-400 text-slate-950' },
    { id: 'crew', label: 'Crew', activeClass: 'bg-violet-400 text-slate-950' },
    { id: 'chars', label: 'Chars (29)', activeClass: 'bg-lime-400 text-slate-950' },
    { id: 'upgrades', label: 'Upgrades', activeClass: 'bg-cyan-400 text-slate-950' },
    { id: 'history', label: 'Stats', activeClass: 'bg-white text-slate-950' },
  ];

  return (
    <div className="min-h-screen w-full flex flex-col bg-[#090d16] text-slate-100 safe-top safe-bottom">
      {/* Compact Top Bar with Cash + Gems */}
      <header className="w-full max-w-6xl mx-auto px-3 sm:px-6 h-13 flex items-center justify-between gap-2.5 border-b border-white/[0.08] shrink-0">
        <span
          className="text-sm sm:text-lg font-bold tracking-tight text-slate-100 whitespace-nowrap shrink-0"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Vending Shop 3D
        </span>

        <div className="flex items-center gap-2 sm:gap-3 text-xs sm:text-sm font-mono tabular-nums overflow-x-auto">
          <span className="whitespace-nowrap shrink-0">
            <strong className={state.cashCents > 0 ? 'text-emerald-400' : 'text-amber-300'}>
              {formatCurrency(state.cashCents)}
            </strong>
          </span>
          <span className="text-slate-700" aria-hidden="true">·</span>
          <span className="whitespace-nowrap shrink-0 inline-flex items-center gap-1 text-fuchsia-300 font-bold">
            <Gem className="h-3.5 w-3.5" aria-hidden="true" />
            {state.gems}
          </span>
          <span className="text-slate-700" aria-hidden="true">·</span>
          <span className="whitespace-nowrap shrink-0">
            <span className="text-slate-400 mr-1">Lv</span>
            <strong className="text-sky-300">{state.level}</strong>
          </span>
          <span className="hidden md:inline text-slate-700" aria-hidden="true">·</span>
          <span className="hidden md:inline whitespace-nowrap shrink-0 text-slate-300 text-xs">
            {placeName}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <span className="hidden lg:inline text-xs text-slate-400 mr-1 truncate max-w-[80px]">
            {playerName}
          </span>
          <button
            type="button"
            onClick={toggleMusic}
            aria-label={state.musicEnabled ? 'Stop Lo-Fi radio' : 'Play Lo-Fi radio'}
            className={`min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg ${
              state.musicEnabled
                ? 'text-pink-300 bg-pink-500/15'
                : 'text-slate-400 hover:text-white hover:bg-white/[0.08]'
            }`}
          >
            <Music className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={toggleSound}
            aria-label={state.soundEnabled ? 'Mute sound' : 'Unmute sound'}
            className="min-h-[34px] min-w-[34px] inline-flex items-center justify-center rounded-lg text-slate-300 hover:text-white hover:bg-white/[0.08]"
          >
            {state.soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4 text-slate-500" />}
          </button>
          <button
            type="button"
            onClick={() => persistState(state, true)}
            className="min-h-[34px] inline-flex items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-slate-200 hover:bg-white/[0.08] border border-white/[0.1]"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Save</span>
          </button>
        </div>
      </header>

      {/* Main 3D Stage & Dock */}
      <main className="w-full max-w-6xl mx-auto px-3 sm:px-6 py-2.5 sm:py-3.5 flex-1 flex flex-col gap-2.5">
        <div className="relative w-full overflow-hidden rounded-2xl border border-white/[0.12] bg-[#090d16] aspect-[16/10] max-h-[530px] min-h-[260px]">
          <div ref={mountRef} className="absolute inset-0 w-full h-full" />

          {camMode === 'first' && !contextLost && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <Crosshair
                className={`h-5 w-5 transition-all duration-150 ${
                  snapshot.aimTarget
                    ? 'text-amber-300 scale-125 drop-shadow-[0_0_8px_rgba(251,191,36,0.75)]'
                    : 'text-white/45'
                }`}
                aria-hidden="true"
              />
            </div>
          )}

          {/* Top-left place, clock, population, open/closed & queue indicator */}
          <div className="hud-surface pointer-events-none absolute top-3 left-3 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded-lg px-2.5 py-1.5 text-xs font-mono tabular-nums text-sky-100">
            <span className="text-slate-300">{placeName}</span>
            {snapshot.citySim && (
              <>
                <span className="text-slate-600">·</span>
                <span className="text-sky-200">
                  D{snapshot.citySim.day} {snapshot.citySim.timeLabel}
                </span>
                <span className="text-slate-600">·</span>
                <span className="text-slate-200">
                  Pop {snapshot.citySim.population.currentPopulation}
                </span>
                <span className="text-slate-600">·</span>
                <span
                  className={`font-bold ${
                    snapshot.citySim.playerShopOpen ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {snapshot.citySim.playerShopOpen ? 'OPEN' : 'CLOSED'}
                </span>
              </>
            )}
            <span className="text-slate-600">·</span>
            <span>Queue {snapshot.queueCount}</span>
            {frontItem && (
              <>
                <span className="text-slate-600">·</span>
                {snapshot.frontIsAlien ? (
                  <span className="text-lime-400 font-bold mr-1">ALIEN</span>
                ) : snapshot.frontIsVip ? (
                  <span className="text-amber-300 mr-1">VIP</span>
                ) : snapshot.frontArchetype ? (
                  <span className="text-slate-400 mr-1">{getCharacterMeta(snapshot.frontArchetype).name}</span>
                ) : null}
                <span style={{ color: frontItem.accentHex }}>{frontItem.name}</span>
              </>
            )}
          </div>

          {/* Floating Exit Home chip whenever player is inside a furnished residential home */}
          {snapshot.currentHomeId && (
            <button
              type="button"
              onClick={handleExitHome}
              className="absolute top-12 left-3 min-h-[30px] px-3 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold shadow-lg"
            >
              Exit {getHomeInterior(snapshot.currentHomeId)?.name ?? 'Home'} → Street
            </button>
          )}

          {/* Top-right Lighting & Camera controls */}
          <div className="absolute top-3 right-3 flex items-center gap-1.5">
            <div className="hud-surface hidden md:flex items-center gap-0.5 rounded-lg p-1">
              {(['day', 'sunset', 'night'] as LightingPreset[]).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setLightingPreset(preset)}
                  className={`min-h-[26px] px-2 rounded-md text-[11px] font-semibold capitalize ${
                    state.lightingPreset === preset ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>
            <div className="hud-surface flex items-center gap-0.5 rounded-lg p-1">
              {(
                [
                  { id: 'first', label: '1st View' },
                  { id: 'shop', label: 'Shop' },
                  { id: 'follow', label: 'Follow' },
                ] as { id: CameraMode; label: string }[]
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setCamMode(m.id)}
                  className={`min-h-[26px] px-2 rounded-md text-[11px] font-semibold ${
                    camMode === m.id ? 'bg-sky-400 text-slate-950' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {!contextLost && (aimLabel || snapshot.proximity) && (
            <div className="hud-surface pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 rounded-lg px-3.5 py-1.5 text-xs font-medium text-amber-200 whitespace-nowrap">
              {aimLabel
                ? `Click / E · ${aimLabel}`
                : snapshot.proximity === 'mystery_crate'
                  ? 'Golden Mystery Crate · Press E to claim!'
                  : snapshot.proximity === 'door'
                    ? 'Glass entrance · Press E to step outside'
                    : snapshot.proximity === 'fountain'
                      ? 'Plaza fountain · Press E for wish'
                      : snapshot.proximity === 'market'
                        ? `Wholesale Market · Press E (${formatCurrency(WHOLESALE_FULL_COST_CENTS)})`
                        : snapshot.proximity === 'arcade'
                          ? `Arcade · Press E to spin capsule`
                          : snapshot.proximity === 'cafe'
                            ? 'Corner Cafe · Press E for VIP flyers'
                            : snapshot.proximity === 'crate'
                              ? `Crate · Press E to restock`
                              : 'Press E to interact'}
            </div>
          )}

          {camMode === 'first' && !contextLost && !aimLabel && !snapshot.proximity && (
            <div className="hud-surface pointer-events-none hidden sm:block absolute bottom-3 left-3 rounded-lg px-2.5 py-1 text-[11px] text-slate-300">
              Drag to look · WASD walk · Shift sprint · F wave
            </div>
          )}

          {contextLost && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#090d16]/95 p-6 text-center">
              <p className="text-sm font-semibold text-slate-200">3D view paused</p>
              <p className="text-xs text-slate-400 mt-1">WebGL context was lost. Refresh to restore.</p>
            </div>
          )}
        </div>

        {/* 7-Tab Dock Bar */}
        <div className="flex items-center justify-between gap-2">
          <div
            role="tablist"
            aria-label="Shop panels"
            className="flex items-center gap-1 p-1 rounded-xl bg-white/[0.04] border border-white/[0.07] overflow-x-auto"
          >
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={dockTab === tab.id}
                onClick={() => {
                  setDockTab(tab.id);
                  setDockOpen(true);
                }}
                className={`min-h-[32px] px-2.5 sm:px-3 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  dockTab === tab.id && dockOpen ? tab.activeClass : 'text-slate-300 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setDockOpen((open) => !open)}
            className="min-h-[34px] inline-flex items-center gap-1 rounded-lg px-2.5 text-xs font-medium text-slate-400 hover:text-slate-100 hover:bg-white/[0.06] whitespace-nowrap shrink-0"
          >
            {dockOpen ? (
              <>
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                Hide
              </>
            ) : (
              <>
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                Show
              </>
            )}
          </button>
        </div>

        {dockOpen && (
          <section className="dock-panel rounded-2xl p-3.5 sm:p-4 flex flex-col gap-3">
            {dockTab === 'play' && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2.5 pb-2.5 border-b border-white/[0.07]">
                  <div className="flex items-center gap-1.5">
                    <button type="button" aria-label="Move left" {...bindHold('left')} className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl bg-white/[0.07] hover:bg-white/[0.13] text-slate-100">
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button type="button" aria-label="Move right" {...bindHold('right')} className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl bg-white/[0.07] hover:bg-white/[0.13] text-slate-100">
                      <ChevronRight className="h-4 w-4" />
                    </button>
                    <button type="button" aria-label="Move forward" {...bindHold('up')} className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl bg-white/[0.07] hover:bg-white/[0.13] text-slate-100">
                      <ChevronUp className="h-4 w-4" />
                    </button>
                    <button type="button" aria-label="Move back" {...bindHold('down')} className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl bg-white/[0.07] hover:bg-white/[0.13] text-slate-100">
                      <ChevronDown className="h-4 w-4" />
                    </button>
                  </div>

                  <p className="order-3 sm:order-2 w-full sm:w-auto sm:flex-1 text-xs text-amber-200/90 sm:text-center truncate">
                    {status}
                  </p>

                  <div className="order-2 sm:order-3 flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleEmote}
                      className="min-h-[40px] px-2.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/35 text-sky-100 font-semibold text-xs whitespace-nowrap"
                    >
                      Wave (F)
                    </button>
                    <button
                      type="button"
                      onClick={handleDropMysteryCrate}
                      className="min-h-[40px] px-2.5 rounded-xl bg-amber-500/25 hover:bg-amber-500/40 border border-amber-400/45 text-amber-100 font-semibold text-xs whitespace-nowrap"
                    >
                      {snapshot.mysteryCrateActive ? 'Crate Ready' : 'Drop Crate'}
                    </button>
                    <button
                      type="button"
                      onClick={handleVipTourBus}
                      className="min-h-[40px] px-2.5 rounded-xl bg-violet-500/25 hover:bg-violet-500/40 border border-violet-400/45 text-violet-100 font-semibold text-xs whitespace-nowrap"
                    >
                      VIP Bus
                    </button>
                    <button
                      type="button"
                      onClick={() => handleVisitPlace(snapshot.currentPlace === 'shop' ? 'plaza' : 'shop')}
                      className="min-h-[40px] px-3 rounded-xl bg-fuchsia-500/25 hover:bg-fuchsia-500/35 border border-fuchsia-400/40 text-fuchsia-100 font-semibold text-xs whitespace-nowrap"
                    >
                      {snapshot.currentPlace === 'shop' ? 'Go Outside' : 'Back to Shop'}
                    </button>
                    <button
                      type="button"
                      onClick={interact}
                      className="min-h-[40px] px-4 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 font-semibold text-xs sm:text-sm whitespace-nowrap"
                    >
                      Interact (E)
                    </button>
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-200">
                      {frontItem ? (
                        <>
                          {snapshot.frontIsVip && <span className="text-amber-300 font-bold mr-1">VIP</span>}
                          Front craving:{' '}
                          <span style={{ color: frontItem.accentHex }} className="font-semibold">
                            {frontItem.name}
                          </span>{' '}
                          <span className="text-slate-400 font-mono">
                            ({frontItem.code} · {snapshot.frontPatience}%)
                          </span>
                        </>
                      ) : (
                        <span className="text-slate-400">Front craving: —</span>
                      )}
                    </span>
                    <span className="font-mono text-slate-300 tabular-nums">
                      Slot <strong className="text-emerald-400">{formatCurrency(paidCents)}</strong>
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {SHOP_ITEMS.map((item) => {
                      const stock = state.stockByCode[item.code] ?? 0;
                      const price = state.priceByCode[item.code] ?? item.priceCents;
                      const isSel = selectedCode === item.code;
                      const isWanted = frontItem?.code === item.code;
                      return (
                        <button
                          key={item.code}
                          type="button"
                          onClick={() => {
                            setSelectedCode(item.code);
                            playSelectSound(state.soundEnabled);
                          }}
                          className={`min-h-[46px] flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-left border ${
                            isSel
                              ? 'bg-sky-400/15 border-sky-400/80 text-white'
                              : isWanted
                                ? 'bg-amber-400/[0.08] border-amber-400/45 text-slate-100'
                                : 'bg-white/[0.04] hover:bg-white/[0.08] border-white/[0.07] text-slate-200'
                          }`}
                        >
                          <div className="flex items-center gap-1.5 text-xs font-mono min-w-0">
                            <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: item.accentHex }} />
                            <span className="text-slate-400">{item.code}</span>
                            <span className="font-sans font-semibold text-slate-100 truncate">{item.name}</span>
                          </div>
                          <div className="text-right font-mono text-[11px] tabular-nums shrink-0">
                            <div className="text-slate-200">{formatCurrency(price)}</div>
                            <div className={stock <= 0 ? 'text-rose-400' : 'text-slate-400'}>
                              {stock <= 0 ? 'Out' : `x${stock}`}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="grid grid-cols-3 sm:grid-cols-[1fr_1fr_1fr_1fr_1.45fr] gap-2">
                    {COIN_DENOMINATIONS_CENTS.map((cents) => (
                      <button
                        key={cents}
                        type="button"
                        disabled={state.cashCents < cents}
                        onClick={() => addCoin(cents)}
                        className="min-h-[42px] rounded-xl bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-35 border border-white/[0.09] font-mono text-xs sm:text-sm font-semibold text-slate-100 tabular-nums"
                      >
                        +{formatCurrency(cents)}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={refund}
                      disabled={paidCents <= 0}
                      className="min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] disabled:opacity-35 border border-white/[0.08] text-xs sm:text-sm font-medium text-slate-200"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      Refund
                    </button>
                    <button
                      type="button"
                      onClick={() => vendSelected(selectedCode)}
                      disabled={!canAction}
                      className={`col-span-2 sm:col-span-1 min-h-[42px] rounded-xl disabled:bg-white/[0.08] disabled:text-slate-500 text-slate-950 font-semibold text-xs sm:text-sm ${
                        matchesFront ? 'bg-amber-400 hover:bg-amber-300' : 'bg-emerald-400 hover:bg-emerald-300'
                      }`}
                    >
                      {matchesFront ? `Serve ${selectedCode}` : `Buy ${selectedCode}`}
                    </button>
                  </div>
                </div>
              </>
            )}

            {dockTab === 'stock' && (
              <DockStock
                state={state}
                restockCostCents={restockCostCents}
                restockTarget={restockTarget}
                onRestockAll={() => restockShelves(false)}
                onRestockOne={restockOne}
                onAdjustPrice={adjustPrice}
              />
            )}

            {dockTab === 'quests' && (
              <DockQuests
                state={state}
                litterCount={snapshot.litterCount}
                nowMs={nowMs}
                onClaimDailyLogin={handleClaimDailyLogin}
                onClaimDailyQuest={handleClaimDailyQuest}
                onRerollQuests={handleRerollQuests}
                onActivateBoost={handleActivateBoost}
                onSpinCapsule={handleSpinCapsule}
                onRunJob={handleRunJob}
                onClaimGoal={handleClaimGoal}
                onCallRushHour={handleCallRushHour}
                onCollectTipJar={collectTipJar}
                onCleanLitter={() => cleanShopLitter()}
              />
            )}

            {dockTab === 'myshop' && (
              <DockMyShop
                settings={state.shopSettings ?? DEFAULT_PLAYER_SHOP_SETTINGS}
                shopIsOpen={snapshot.citySim?.playerShopOpen ?? true}
                gameTimeLabel={snapshot.citySim ? `D${snapshot.citySim.day} ${snapshot.citySim.timeLabel}` : 'D1 07:30'}
                state={state}
                workerStatus={snapshot.workerStatus}
                onUpdateSettings={handleUpdateShopSettings}
                onToggleStaff={handleToggleStaff}
              />
            )}

            {dockTab === 'city' && (
              <DockCity
                state={state}
                currentPlace={snapshot.currentPlace}
                nowMs={nowMs}
                citySim={snapshot.citySim}
                onVisitPlace={handleVisitPlace}
                onBuyKiosk={handleBuyKiosk}
                onCollectCityIncome={handleCollectCityIncome}
                onWholesaleRestock={() => restockShelves(true)}
                onFountainWish={handleFountainWish}
                onCafePromo={handleCafePromo}
                onSpinCapsule={handleSpinCapsule}
                onSetSimSpeed={handleSetSimSpeed}
                onTogglePlayerShop24h={handleTogglePlayerShop24h}
                onEnterHome={handleEnterHome}
                currentHomeId={snapshot.currentHomeId}
              />
            )}

            {dockTab === 'crew' && (
              <DockCrew
                state={state}
                workerStatus={snapshot.workerStatus}
                onHireOrUpgradeStaff={handleHireOrUpgradeStaff}
                onToggleStaff={handleToggleStaff}
              />
            )}

            {dockTab === 'chars' && (
              <DockCharacters
                state={state}
                customAvatar={state.customAvatar ?? DEFAULT_MY_CHARACTER}
                onUpdateCustomAvatar={handleUpdateCustomAvatar}
                onSelectAvatar={handleSelectAvatar}
                onSummonAlien={handleSummonAlien}
                onInviteVoxel={handleInviteVoxel}
              />
            )}

            {dockTab === 'upgrades' && (
              <DockUpgrades
                state={state}
                onBuyOrEquipFinish={handleBuyOrEquipFinish}
                onBuyUpgrade={handleBuyUpgrade}
                onSetLighting={setLightingPreset}
                onToggleMusic={toggleMusic}
              />
            )}

            {dockTab === 'history' && <DockHistory state={state} onResetShop={handleResetShop} />}
          </section>
        )}
      </main>
    </div>
  );
}
