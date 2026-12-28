import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Boxes,
  Briefcase,
  Bug,
  Building2,
  Bus,
  Car,
  CheckCircle2,
  Clock,
  Crown,
  Database,
  DollarSign,
  Download,
  ExternalLink,
  FolderTree,
  Globe,
  Heart,
  HeartPulse,
  LayoutDashboard,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings,
  ShieldCheck,
  Store,
  Trash2,
  Users,
  Wrench,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import {
  ALL_OCCUPATION_IDS,
  CITY_BUILDINGS,
  CITY_OCCUPATIONS,
  DISTRICTS,
  HOME_IDS,
  WORKPLACE_IDS,
  getBuildingDef,
  getMasterBuildingDef,
} from '../data/citySimulation';
import { formatWholeDollars } from '../data/economyConfig';
import { CHARACTER_ROSTER } from '../data/inventory';
import { worldAssetRegistry } from '../data/worldAssetLibrary';
import {
  AdminModuleCategory,
  AdminModuleDescriptor,
  adminRegistry,
} from '../simulation/adminRegistry';
import { CITY_DYNAMIC_EVENTS } from '../simulation/autonomousSociety';
import {
  CollisionTestSuiteReport,
  runAutomatedCollisionSuite,
} from '../simulation/collisionTestSuite';
import { PLAYER_ROLES } from '../simulation/hybridSandbox';
import {
  HybridTestSuiteReport,
  runHybridSandboxTestSuite,
} from '../simulation/hybridSandboxTestSuite';
import {
  SocietyTestReport,
  runSocietyTestSuite,
} from '../simulation/societyTestSuite';
import {
  WorldEditorTestSuiteReport,
  runWorldEditorTestSuite,
} from '../simulation/worldEditorTestSuite';
import { VendingShopScene } from '../three/VendingShopScene';
import {
  BuildingId,
  CharacterArchetype,
  CityHistoryPoint,
  CitySimSnapshot,
  CityVehicleSpec,
  OccupationId,
  PersistedShopState,
  PlayerRole,
  RealismPreset,
  SimSpeed,
  WorldEditorUiSnapshot,
  WorldPerfMetrics,
} from '../types/vending';
import { AdminAssetLibrary } from './AdminAssetLibrary';
import { AdminBuildingInspector } from './AdminBuildingInspector';
import { AdminWorldEditorPanel } from './AdminWorldEditorPanel';
import { AdminSceneHierarchy } from './AdminSceneHierarchy';
import { AdminBuildingStudio } from './AdminBuildingStudio';
import { AdminSimulationDebugger } from './AdminSimulationDebugger';
import { AdminSocialInspector } from './AdminSocialInspector';
import { RelationshipEngine } from '../simulation/relationshipEngine';

interface AdminBackupEntry {
  id: string;
  label: string;
  createdAt: string;
  day: number;
  population: number;
  payload: string;
}

const ADMIN_BACKUPS_KEY = 'coindrop_admin_backups_v1';

interface AdminPanelProps {
  scene: VendingShopScene | null;
  citySim?: CitySimSnapshot;
  shopState: PersistedShopState;
  perf?: WorldPerfMetrics;
  worldEditor?: WorldEditorUiSnapshot;
  onLaunch3DEditor?: () => void;
  onSetSimSpeed: (speed: SimSpeed) => void;
  onTeleportBuilding: (buildingId: BuildingId) => void;
  onEnterBuilding: (buildingId: BuildingId) => void;
  onSaveNow: () => void;
  onRestoreBackup: (json: string) => boolean;
  onExportJson: () => void;
  onResetWorld: () => void;
  onForceRefresh: () => void;
  onClose?: () => void;
}

const NAV_ITEMS: Array<{
  id: AdminModuleCategory;
  label: string;
  icon: typeof LayoutDashboard;
}> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'world_editor', label: 'World Editor', icon: Globe },
  { id: 'hierarchy', label: 'Hierarchy', icon: FolderTree },
  { id: 'studio', label: 'Building Studio', icon: Building2 },
  { id: 'assets', label: 'Asset Library', icon: Boxes },
  { id: 'buildings', label: 'Buildings', icon: Building2 },
  { id: 'vehicles', label: 'Vehicles', icon: Car },
  { id: 'hybrid', label: 'Hybrid & Sandbox', icon: Crown },
  { id: 'citizens', label: 'Citizens', icon: Users },
  { id: 'social', label: 'Social Network', icon: Heart },
  { id: 'businesses', label: 'Businesses', icon: Store },
  { id: 'economy', label: 'Economy', icon: DollarSign },
  { id: 'employment', label: 'Employment', icon: Briefcase },
  { id: 'transportation', label: 'Transit', icon: Bus },
  { id: 'services', label: 'Services', icon: HeartPulse },
  { id: 'world', label: 'World', icon: Clock },
  { id: 'collision', label: 'Collision QA', icon: ShieldCheck },
  { id: 'debugger', label: 'Sim Debugger', icon: Bug },
  { id: 'monitoring', label: 'Monitoring', icon: Activity },
  { id: 'backup', label: 'Backups', icon: Database },
  { id: 'settings', label: 'Settings', icon: Settings },
];

function MiniLineChart({
  title,
  history,
  getValue,
  format,
  color,
  secondaryGetValue,
  secondaryColor,
  legend,
}: {
  title: string;
  history: CityHistoryPoint[];
  getValue: (p: CityHistoryPoint) => number;
  format: (v: number) => string;
  color: string;
  secondaryGetValue?: (p: CityHistoryPoint) => number;
  secondaryColor?: string;
  legend?: string;
}) {
  const W = 320;
  const H = 92;
  const pad = 10;

  if (history.length < 2) {
    return (
      <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
        <div className="flex items-center justify-between text-[11px] font-semibold text-slate-200 mb-1">
          <span>{title}</span>
          <span className="text-[10px] font-mono text-slate-400">
            {history.length === 1 ? format(getValue(history[0])) : 'Collecting…'}
          </span>
        </div>
        <div className="h-[72px] flex items-center justify-center text-[10px] font-mono text-slate-500">
          Advance city clock (5×–50×) to record multi-day trend lines
        </div>
      </div>
    );
  }

  const valsA = history.map(getValue);
  const valsB = secondaryGetValue ? history.map(secondaryGetValue) : [];
  const allVals = [...valsA, ...valsB];
  const minV = Math.min(...allVals);
  const maxV = Math.max(...allVals);
  const span = Math.max(1e-6, maxV - minV);

  const toPath = (arr: number[]) =>
    arr
      .map((v, i) => {
        const x = pad + (i / Math.max(1, arr.length - 1)) * (W - pad * 2);
        const y = H - pad - ((v - minV) / span) * (H - pad * 2);
        return `${i === 0 ? 'M' : 'L'}${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');

  const latest = valsA[valsA.length - 1];

  return (
    <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3">
      <div className="flex items-center justify-between text-[11px] font-semibold text-slate-200 mb-1">
        <span>{title}</span>
        <span className="text-[10.5px] font-mono tabular-nums" style={{ color }}>
          {format(latest)}
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-[84px] overflow-visible">
        <line x1={pad} y1={H - pad} x2={W - pad} y2={H - pad} stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
        <line x1={pad} y1={H / 2} x2={W - pad} y2={H / 2} stroke="rgba(255,255,255,0.05)" strokeWidth="1" strokeDasharray="3 3" />
        <path d={toPath(valsA)} fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        {secondaryGetValue && secondaryColor && (
          <path d={toPath(valsB)} fill="none" stroke={secondaryColor} strokeWidth="1.8" strokeDasharray="4 3" strokeLinecap="round" />
        )}
      </svg>
      <div className="flex items-center justify-between text-[9.5px] font-mono text-slate-400">
        <span>D{history[0].day}</span>
        {legend && <span className="truncate mx-2">{legend}</span>}
        <span>D{history[history.length - 1].day}</span>
      </div>
    </div>
  );
}

function readBackups(): AdminBackupEntry[] {
  try {
    const raw = localStorage.getItem(ADMIN_BACKUPS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function AdminPanel({
  scene,
  citySim,
  shopState,
  perf,
  worldEditor,
  onLaunch3DEditor,
  onSetSimSpeed,
  onTeleportBuilding,
  onEnterBuilding,
  onSaveNow,
  onRestoreBackup,
  onExportJson,
  onResetWorld,
  onForceRefresh,
  onClose,
}: AdminPanelProps) {
  const [section, setSection] = useState<AdminModuleCategory>('overview');
  const [toast, setToast] = useState<string | null>(null);
  const [adminMode, setAdminMode] = useState(true);
  const [confirmAction, setConfirmAction] = useState<{ title: string; detail: string; run: () => void } | null>(null);

  // Registry modules
  const [modules, setModules] = useState<AdminModuleDescriptor[]>(() => adminRegistry.getAll());
  useEffect(() => adminRegistry.subscribe(setModules), []);

  // Citizens state
  const [citSearch, setCitSearch] = useState('');
  const [citGender, setCitGender] = useState<'all' | 'male' | 'female' | 'neutral'>('all');
  const [citAge, setCitAge] = useState<'all' | 'child' | 'student' | 'adult' | 'senior'>('all');
  const [citEmp, setCitEmp] = useState<'all' | 'employed' | 'unemployed'>('all');
  const [selectedCitId, setSelectedCitId] = useState<string | null>(null);
  const [editCitName, setEditCitName] = useState('');
  const [editCitBalDollars, setEditCitBalDollars] = useState('');
  const [editCitSalaryDollars, setEditCitSalaryDollars] = useState('');

  // Businesses state
  const [bizSearch, setBizSearch] = useState('');
  const [bizFilter, setBizFilter] = useState<'all' | 'open' | 'closed' | 'low'>('all');

  // Buildings state
  const [bldgSearch, setBldgSearch] = useState('');
  const [bldgDistrict, setBldgDistrict] = useState<string>('all');
  const [configuringBuildingId, setConfiguringBuildingId] = useState<string | null>(null);

  // Collision, Society, Hybrid & World Editor QA Test reports
  const [collisionReport, setCollisionReport] = useState<CollisionTestSuiteReport | null>(null);
  const [societyReport, setSocietyReport] = useState<SocietyTestReport | null>(null);
  const [hybridReport, setHybridReport] = useState<HybridTestSuiteReport | null>(null);
  const [worldEditorReport, setWorldEditorReport] = useState<WorldEditorTestSuiteReport | null>(null);
  const [runningTests, setRunningTests] = useState(false);

  // Backups
  const [backups, setBackups] = useState<AdminBackupEntry[]>(() => readBackups());
  const [backupLabel, setBackupLabel] = useState('');

  // Vehicles manager state & refresh key
  const [vehRev, setVehRev] = useState(0);
  const [newVehKind, setNewVehKind] = useState<CityVehicleSpec['kind']>('car');
  const [newVehColor, setNewVehColor] = useState('#3b82f6');
  const [newVehParked, setNewVehParked] = useState(false);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2800);
  };

  const sim = scene?.getCitySim() ?? null;
  const soc = citySim?.society;
  const bizFinMap = sim?.getBusinessFinances() ?? {};
  const auditLog = sim?.society.auditLog ?? [];
  const tuning = sim?.society.tuning;

  const vehicles = useMemo(() => {
    void vehRev;
    return scene?.getVehiclesSnapshot() ?? [];
  }, [scene, vehRev]);

  const filteredCitizens = useMemo(() => {
    const q = citSearch.trim().toLowerCase();
    return (citySim?.citizens ?? []).filter((c) => {
      if (citGender !== 'all' && (c.genderPresentation ?? 'neutral') !== citGender) return false;
      if (citAge !== 'all' && (c.ageCategory ?? 'adult') !== citAge) return false;
      if (citEmp === 'employed' && c.occupation === 'unemployed') return false;
      if (citEmp === 'unemployed' && c.occupation !== 'unemployed') return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q) ||
        CITY_OCCUPATIONS[c.occupation].title.toLowerCase().includes(q)
      );
    });
  }, [citySim, citSearch, citGender, citAge, citEmp]);

  const selectedCitizen = useMemo(
    () => (citySim?.citizens ?? []).find((c) => c.id === selectedCitId) ?? null,
    [citySim, selectedCitId]
  );

  useEffect(() => {
    if (!selectedCitizen) return;
    setEditCitName(selectedCitizen.name);
    setEditCitBalDollars(String(Math.round((selectedCitizen.balanceCents ?? 0) / 100)));
    setEditCitSalaryDollars(String(Math.round((selectedCitizen.dailySalaryCents ?? 0) / 100)));
  }, [selectedCitizen?.id]);

  const vehicleSpecs = useMemo(() => {
    void vehRev;
    void worldEditor;
    return scene?.getVehicleSpecs() ?? [];
  }, [scene, vehRev, worldEditor]);

  const nonHomeBuildings = useMemo(() => CITY_BUILDINGS.filter((b) => b.kind !== 'home'), []);

  const filteredBusinesses = useMemo(() => {
    const q = bizSearch.trim().toLowerCase();
    return nonHomeBuildings.filter((b) => {
      const f = bizFinMap[b.id];
      const closed = Boolean(f?.closedForBusiness);
      const low = f ? (f.inventory ?? 100) / Math.max(1, f.maxInventory ?? 100) < 0.35 : false;
      if (bizFilter === 'open' && closed) return false;
      if (bizFilter === 'closed' && !closed) return false;
      if (bizFilter === 'low' && !low) return false;
      if (!q) return true;
      return b.name.toLowerCase().includes(q) || b.id.toLowerCase().includes(q);
    });
  }, [nonHomeBuildings, bizFinMap, bizSearch, bizFilter]);

  const filteredBuildings = useMemo(() => {
    const q = bldgSearch.trim().toLowerCase();
    return CITY_BUILDINGS.filter((b) => {
      if (bldgDistrict !== 'all' && b.districtId !== bldgDistrict) return false;
      if (!q) return true;
      return (
        b.name.toLowerCase().includes(q) ||
        b.id.toLowerCase().includes(q) ||
        b.style.toLowerCase().includes(q)
      );
    });
  }, [bldgSearch, bldgDistrict]);

  const occupationStats = useMemo(() => {
    const map = new Map<OccupationId, { count: number; totalBal: number; totalSal: number }>();
    for (const occ of ALL_OCCUPATION_IDS) map.set(occ, { count: 0, totalBal: 0, totalSal: 0 });
    for (const c of citySim?.citizens ?? []) {
      if (c.isAlien) continue;
      const row = map.get(c.occupation);
      if (!row) continue;
      row.count += 1;
      row.totalBal += c.balanceCents ?? 0;
      row.totalSal += c.dailySalaryCents ?? 0;
    }
    return ALL_OCCUPATION_IDS.map((occ) => {
      const r = map.get(occ)!;
      return {
        occ,
        title: CITY_OCCUPATIONS[occ].shortTitle,
        count: r.count,
        avgBal: r.count > 0 ? Math.round(r.totalBal / r.count) : 0,
        avgSal: r.count > 0 ? Math.round(r.totalSal / r.count) : 0,
      };
    }).sort((a, b) => b.count - a.count);
  }, [citySim]);

  const refresh = () => {
    scene?.emitCityRefresh();
    onForceRefresh();
  };

  const handleCreateBackup = () => {
    const payload = JSON.stringify({
      ...shopState,
      citySim: sim ? sim.serialize() : shopState.citySim,
    });
    const entry: AdminBackupEntry = {
      id: `bk-${Date.now()}`,
      label: backupLabel.trim() || `Day ${citySim?.day ?? 1} Snapshot`,
      createdAt: new Date().toLocaleString(),
      day: citySim?.day ?? 1,
      population: citySim?.population.currentPopulation ?? 0,
      payload,
    };
    const next = [entry, ...backups].slice(0, 8);
    setBackups(next);
    setBackupLabel('');
    try {
      localStorage.setItem(ADMIN_BACKUPS_KEY, JSON.stringify(next));
      notify(`Saved backup "${entry.label}"`);
    } catch {
      notify('Backup storage full — delete an older backup first');
    }
  };

  const handleRunCollisionSuite = () => {
    setRunningTests(true);
    setTimeout(() => {
      const rep = runAutomatedCollisionSuite();
      setCollisionReport(rep);
      setRunningTests(false);
      sim?.society.logAudit('admin', 'collision', 'Run Suite', `${rep.passedTests}/${rep.totalTests} passed`);
      notify(`Collision Suite: ${rep.passedTests}/${rep.totalTests} passed`);
    }, 20);
  };

  const handleRunSocietySuite = () => {
    setRunningTests(true);
    setTimeout(() => {
      const rep = runSocietyTestSuite();
      setSocietyReport(rep);
      setRunningTests(false);
      sim?.society.logAudit('admin', 'monitoring', 'Run Society Suite', `${rep.passed}/${rep.total} passed`);
      notify(`Society Suite: ${rep.passed}/${rep.total} passed`);
    }, 20);
  };

  const handleRunHybridSuite = () => {
    setRunningTests(true);
    setTimeout(() => {
      const rep = runHybridSandboxTestSuite();
      setHybridReport(rep);
      setRunningTests(false);
      sim?.society.logAudit('admin', 'hybrid', 'Run Hybrid Suite', `${rep.passed}/${rep.total} passed`);
      notify(`Hybrid Suite: ${rep.passed}/${rep.total} passed`);
    }, 20);
  };

  const handleRunWorldEditorSuite = () => {
    setRunningTests(true);
    setTimeout(() => {
      const rep = runWorldEditorTestSuite();
      setWorldEditorReport(rep);
      setRunningTests(false);
      sim?.society.logAudit('admin', 'world_editor', 'Run World Editor Suite', `${rep.passed}/${rep.total} passed`);
      notify(`World Editor QA: ${rep.passed}/${rep.total} passed`);
    }, 20);
  };

  const currentHour = Math.floor((citySim?.minuteOfDay ?? 450) / 60);

  return (
    <div className="relative flex flex-col gap-2.5 text-slate-100">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/[0.08]">
        <div className="flex items-center gap-2 min-w-0">
          <div className="h-8 w-8 rounded-lg bg-fuchsia-500/20 border border-fuchsia-400/40 flex items-center justify-center shrink-0">
            <ShieldCheck className="h-4 w-4 text-fuchsia-300" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h2 className="text-sm font-bold text-slate-100 leading-tight truncate" style={{ fontFamily: 'var(--font-display)' }}>
              City Admin Command Center
            </h2>
            <p className="text-[10px] font-mono text-slate-400 truncate">
              Y{soc?.calendarYear ?? 1} {soc?.season ?? 'Spring'} D{soc?.dayOfYear ?? citySim?.day ?? 1} · {citySim?.timeLabel ?? '07:30'} · {citySim?.population.currentPopulation ?? 0} citizens · {modules.length} modules
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {toast && (
            <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-[10.5px] font-mono text-emerald-200 max-w-[260px] truncate">
              {toast}
            </span>
          )}
          <span className={`px-2 py-1 rounded-lg text-[10px] font-mono font-bold border ${adminMode ? 'bg-amber-400/15 border-amber-400/40 text-amber-200' : 'bg-white/[0.05] border-white/[0.1] text-slate-400'}`}>
            {adminMode ? 'ADMIN MODE' : 'PLAYER VIEW'}
          </span>
          {onLaunch3DEditor && (
            <button
              type="button"
              onClick={onLaunch3DEditor}
              className="h-7 px-2.5 rounded-lg bg-sky-400 hover:bg-sky-300 text-slate-950 text-[10.5px] font-bold inline-flex items-center gap-1 whitespace-nowrap"
            >
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
              3D Editor
            </button>
          )}
          <button
            type="button"
            onClick={refresh}
            className="h-7 px-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-[10.5px] font-semibold inline-flex items-center gap-1"
          >
            <RefreshCw className="h-3 w-3" aria-hidden="true" />
            Sync
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              className="h-7 w-7 rounded-lg bg-white/[0.06] hover:bg-white/[0.14] inline-flex items-center justify-center"
              aria-label="Close Admin Panel"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Main Responsive Layout */}
      <div className="flex flex-col md:flex-row gap-3 min-h-[360px] max-h-[62vh]">
        {/* Sidebar Navigation */}
        <nav
          aria-label="Admin sections"
          className="flex md:flex-col gap-1 overflow-x-auto md:overflow-y-auto md:w-[152px] shrink-0 pb-1 md:pb-0 md:pr-1 border-b md:border-b-0 md:border-r border-white/[0.08]"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`shrink-0 flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-left transition-colors ${
                  active
                    ? 'bg-fuchsia-500/25 border border-fuchsia-400/50 text-white'
                    : 'text-slate-300 hover:bg-white/[0.06] border border-transparent'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Active Section Body */}
        <div className="flex-1 min-w-0 overflow-y-auto pr-1 flex flex-col gap-3">
          {/* 1. OVERVIEW */}
          {section === 'overview' && (
            <>
              {soc?.activeCityEvent && (
                <div className="rounded-xl border border-amber-400/35 bg-amber-500/10 px-3 py-2 flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-semibold text-amber-200">Active City Event: {soc.activeCityEvent}</span>
                  <button
                    type="button"
                    onClick={() => {
                      sim?.adminForceCityEvent();
                      refresh();
                      notify('Triggered new city event');
                    }}
                    className="px-2 py-0.5 rounded bg-amber-400/25 hover:bg-amber-400/35 text-[10px] font-mono text-amber-100"
                  >
                    Cycle Event
                  </button>
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 text-[11px]">
                {[
                  { label: 'Population', value: `${citySim?.population.currentPopulation ?? 0}`, sub: `${soc?.householdCount ?? 0} households`, color: 'text-sky-300' },
                  { label: 'Employed / Unemp', value: `${soc?.employedCount ?? 0} / ${soc?.unemployedCount ?? 0}`, sub: `${soc?.unemploymentRate ?? 0}% rate`, color: 'text-emerald-300' },
                  { label: 'Businesses', value: `${soc?.activeBusinesses ?? 0} open`, sub: `${soc?.closedBusinesses ?? 0} closed · ${soc?.openJobSlots ?? 0} jobs`, color: 'text-amber-300' },
                  { label: 'Money Supply', value: formatWholeDollars(soc?.totalMoneyCirculationCents ?? 0), sub: `Avg ${formatWholeDollars(citySim?.economySummary?.averageBalanceCents ?? 0)}`, color: 'text-emerald-300' },
                  { label: 'Gov Treasury', value: formatWholeDollars(soc?.government.treasuryCents ?? 0), sub: `Tax today ${formatWholeDollars(soc?.government.dailyTaxRevenueCents ?? 0)}`, color: 'text-fuchsia-300' },
                  { label: 'Business Revenue', value: formatWholeDollars(soc?.dailyBusinessRevenueCents ?? 0), sub: `Inflation ${soc?.inflationPct ?? 0}%`, color: 'text-sky-300' },
                  { label: 'City Happiness', value: `${soc?.avgHappiness ?? 0}%`, sub: `Hunger ${soc?.avgHunger ?? 0}% · Health ${soc?.avgHealth ?? 0}%`, color: 'text-pink-300' },
                  { label: 'Traffic & Transit', value: `${soc?.transit.congestionIndex ?? 0}% load`, sub: `${vehicles.length} rigs · ${soc?.transit.busPassengersToday ?? 0} bus`, color: 'text-amber-300' },
                  { label: 'Economic Cycle', value: `${(soc?.economicPhase ?? 'expansion').toUpperCase()}`, sub: `Year ${soc?.calendarYear ?? 1} · ${soc?.season ?? 'Spring'} (D${soc?.dayOfYear ?? 1})`, color: 'text-cyan-300' },
                  { label: 'Ledger Integrity', value: `${(soc?.conservationPct ?? 100).toFixed(2)}%`, sub: `Drift: ${formatWholeDollars(soc?.moneyDriftCents ?? 0)}`, color: Math.abs(soc?.moneyDriftCents ?? 0) === 0 ? 'text-emerald-300' : 'text-amber-300' },
                ].map((k) => (
                  <div key={k.label} className="rounded-xl border border-white/[0.08] bg-white/[0.035] px-2.5 py-2">
                    <div className="text-[9.5px] uppercase tracking-wider text-slate-400">{k.label}</div>
                    <div className={`text-sm font-mono font-bold tabular-nums mt-0.5 ${k.color}`}>{k.value}</div>
                    <div className="text-[9.5px] font-mono text-slate-400 truncate">{k.sub}</div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                <MiniLineChart
                  title="Population & Avg Happiness"
                  history={soc?.history ?? []}
                  getValue={(p) => p.population}
                  secondaryGetValue={(p) => p.avgHappiness}
                  color="#38bdf8"
                  secondaryColor="#f472b6"
                  format={(v) => `${Math.round(v)}`}
                  legend="Cyan: Pop · Pink: Happy%"
                />
                <MiniLineChart
                  title="Money Supply & Gov Treasury"
                  history={soc?.history ?? []}
                  getValue={(p) => p.totalMoneyCents / 100}
                  secondaryGetValue={(p) => p.govTreasuryCents / 100}
                  color="#34d399"
                  secondaryColor="#c084fc"
                  format={(v) => `$${Math.round(v).toLocaleString()}`}
                  legend="Green: Total · Purple: Gov"
                />
                <MiniLineChart
                  title="Business Revenue vs Household Spend"
                  history={soc?.history ?? []}
                  getValue={(p) => p.businessRevenueCents / 100}
                  secondaryGetValue={(p) => p.householdSpendingCents / 100}
                  color="#fbbf24"
                  secondaryColor="#fb7185"
                  format={(v) => `$${Math.round(v).toLocaleString()}`}
                  legend="Amber: Rev · Rose: Spend"
                />
                <MiniLineChart
                  title="Unemployment % & Congestion %"
                  history={soc?.history ?? []}
                  getValue={(p) => p.unemploymentRate}
                  secondaryGetValue={(p) => p.trafficCongestion}
                  color="#f87171"
                  secondaryColor="#60a5fa"
                  format={(v) => `${v.toFixed(1)}%`}
                  legend="Red: Unemp · Blue: Traffic"
                />
              </div>
            </>
          )}

          {/* 1A. WORLD EDITOR WORKBENCH */}
          {section === 'world_editor' && (
            <AdminWorldEditorPanel
              scene={scene}
              sim={sim}
              worldEditor={worldEditor}
              onRefresh={refresh}
              onNotify={notify}
              onLaunch3DEditor={() => onLaunch3DEditor?.()}
              onTeleportBuilding={onTeleportBuilding}
              onEnterBuilding={onEnterBuilding}
              onPersistNow={onSaveNow}
            />
          )}

          {section === 'hierarchy' && (
            <AdminSceneHierarchy
              scene={scene}
              citySim={citySim}
              onRefresh={refresh}
              onNotify={notify}
            />
          )}

          {section === 'studio' && (
            <AdminBuildingStudio
              scene={scene}
              finances={sim?.getBusinessFinances() ?? {}}
              onRefresh={refresh}
              onNotify={notify}
            />
          )}

          {section === 'debugger' && (
            <AdminSimulationDebugger
              scene={scene}
              citySim={citySim}
              finances={sim?.getBusinessFinances() ?? {}}
              onRefresh={refresh}
              onNotify={notify}
            />
          )}

          {section === 'social' && (
            <AdminSocialInspector
              scene={scene}
              citySim={citySim}
              relationshipEngine={sim?.social}
              onRefresh={refresh}
              onNotify={notify}
            />
          )}

          {/* 1B. SEARCHABLE ASSET LIBRARY */}
          {section === 'assets' && (
            <AdminAssetLibrary
              armedAssetId={worldEditor?.armedAssetId ?? null}
              onArmAsset={(assetId) => {
                scene?.armAssetPlacement(assetId);
                onLaunch3DEditor?.();
                notify('Click anywhere on 3D city ground to place asset');
              }}
              onSpawnNear={(assetId) => {
                const res = scene?.spawnAssetNearCamera(assetId);
                onSaveNow();
                refresh();
                if (res) notify(res.message);
              }}
              onRegisterCustomAsset={(asset) => {
                sim?.worldEditor.registerCustomAsset(asset);
                onSaveNow();
                notify(`Saved custom asset "${asset.name}"`);
              }}
              onDeleteCustomAsset={(assetId) => {
                if (sim) {
                  sim.worldEditor.customAssets = sim.worldEditor.customAssets.filter((a) => a.id !== assetId);
                }
                worldAssetRegistry.unregister(assetId);
                onSaveNow();
                notify('Deleted custom asset');
              }}
            />
          )}

          {/* 1B. HYBRID & SANDBOX */}
          {section === 'hybrid' && (
            <div className="flex flex-col gap-3 text-[11px]">
              {/* Live Hybrid Economy KPI Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {[
                  { label: 'Player Wallet', value: formatWholeDollars(citySim?.hybrid?.playerBalanceCents ?? 0), sub: `Role: ${citySim?.hybrid?.role.replace(/_/g, ' ') ?? 'citizen'}`, color: 'text-emerald-300' },
                  { label: 'Bank Savings', value: formatWholeDollars(citySim?.hybrid?.savingsCents ?? 0), sub: `Reserve ${formatWholeDollars(citySim?.hybrid?.bankReserveCents ?? 0)}`, color: 'text-sky-300' },
                  { label: 'Net Worth', value: formatWholeDollars(citySim?.hybrid?.netWorthCents ?? 0), sub: `${citySim?.hybrid?.ownedPropertyIds.length ?? 0} deeds · ${citySim?.hybrid?.ownedBusinesses.length ?? 0} businesses`, color: 'text-amber-300' },
                  { label: 'Custom Builds', value: `${citySim?.hybrid?.completedCustomCount ?? 0} active`, sub: `${citySim?.hybrid?.activeConstructionCount ?? 0} building · ${citySim?.hybrid?.customRoads.length ?? 0} roads`, color: 'text-fuchsia-300' },
                ].map((kpi) => (
                  <div key={kpi.label} className="rounded-xl border border-white/[0.08] bg-white/[0.035] px-2.5 py-2">
                    <div className="text-[9.5px] uppercase tracking-wider text-slate-400">{kpi.label}</div>
                    <div className={`text-sm font-mono font-bold tabular-nums mt-0.5 ${kpi.color}`}>{kpi.value}</div>
                    <div className="text-[9.5px] font-mono text-slate-400 truncate">{kpi.sub}</div>
                  </div>
                ))}
              </div>

              {/* Active Role & Realism Preset */}
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3 flex flex-col gap-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-bold text-slate-100">Active Role (Persistent City Continuity)</h3>
                  <div className="flex items-center gap-1">
                    {(['realistic', 'relaxed', 'sandbox'] as RealismPreset[]).map((preset) => {
                      const active = citySim?.hybrid?.sandboxConfig.realismPreset === preset;
                      return (
                        <button
                          key={preset}
                          type="button"
                          disabled={!adminMode || !sim}
                          onClick={() => {
                            sim?.updateSandboxConfig({ realismPreset: preset });
                            refresh();
                            notify(`Realism preset: ${preset}`);
                          }}
                          className={`px-2 py-1 rounded text-[10px] font-mono capitalize whitespace-nowrap shrink-0 ${active ? 'bg-cyan-400 text-slate-950 font-bold' : 'bg-white/[0.06] text-slate-300 hover:bg-white/[0.12]'}`}
                        >
                          {preset}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-1.5">
                  {PLAYER_ROLES.map((r) => {
                    const active = citySim?.hybrid?.role === r.id;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        disabled={!adminMode || !sim}
                        onClick={() => {
                          sim?.setPlayerRole(r.id as PlayerRole);
                          refresh();
                          notify(`Switched to ${r.label}`);
                        }}
                        className={`px-2 py-1.5 rounded-lg border text-left transition-colors ${
                          active
                            ? 'bg-cyan-500/25 border-cyan-400/60 text-white'
                            : 'bg-white/[0.04] border-white/[0.08] text-slate-300 hover:bg-white/[0.08]'
                        }`}
                      >
                        <div className="text-[10.5px] font-bold truncate">{r.shortLabel}</div>
                        <div className="text-[9px] font-mono text-slate-400 truncate uppercase">{r.privilegeLevel}</div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Sandbox Overrides & Cheats */}
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3 flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold text-slate-100">Sandbox & Autonomous Growth Controls</h3>
                    <p className="text-[10px] text-slate-400">
                      Sandbox cheats apply only in Developer role or Sandbox preset. Authentic modes enforce strict 0¢ conservation.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={!adminMode || !sim || (citySim?.hybrid?.role !== 'developer' && citySim?.hybrid?.sandboxConfig.realismPreset !== 'sandbox')}
                    onClick={() => {
                      const res = sim?.grantDeveloperCash(10000000);
                      refresh();
                      if (res) notify(res.message);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-slate-950 font-mono font-bold text-[10.5px] whitespace-nowrap shrink-0"
                  >
                    Grant +$100K (Dev)
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {[
                    {
                      key: 'unlimitedFunds' as const,
                      label: 'Unlimited Funds',
                      val: Boolean(citySim?.hybrid?.sandboxConfig.unlimitedFunds),
                      locked: citySim?.hybrid?.role !== 'developer' && citySim?.hybrid?.sandboxConfig.realismPreset !== 'sandbox',
                    },
                    {
                      key: 'instantConstruction' as const,
                      label: 'Instant Construction',
                      val: Boolean(citySim?.hybrid?.sandboxConfig.instantConstruction),
                      locked: citySim?.hybrid?.role !== 'developer' && citySim?.hybrid?.sandboxConfig.realismPreset !== 'sandbox',
                    },
                    {
                      key: 'autonomousDevelopmentEnabled' as const,
                      label: 'Autonomous AI Expansion',
                      val: Boolean(citySim?.hybrid?.sandboxConfig.autonomousDevelopmentEnabled),
                      locked: false,
                    },
                  ].map((item) => (
                    <button
                      key={item.key}
                      type="button"
                      disabled={!adminMode || !sim || item.locked}
                      onClick={() => {
                        sim?.updateSandboxConfig({ [item.key]: !item.val });
                        refresh();
                        notify(`${item.label}: ${!item.val ? 'ON' : 'OFF'}`);
                      }}
                      className={`px-3 py-2 rounded-lg border flex items-center justify-between gap-2 text-[10.5px] font-semibold disabled:opacity-40 ${
                        item.val
                          ? 'bg-emerald-500/20 border-emerald-400/45 text-emerald-100'
                          : 'bg-white/[0.04] border-white/[0.08] text-slate-300'
                      }`}
                    >
                      <span className="truncate">{item.label}</span>
                      <span className="font-mono text-[10px] shrink-0">{item.val ? 'ON' : 'OFF'}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Active Custom Buildings & Roads */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-2.5 flex flex-col gap-1.5">
                  <h3 className="text-xs font-bold text-slate-100">
                    Custom Buildings ({citySim?.hybrid?.customBuildings.length ?? 0})
                  </h3>
                  {(citySim?.hybrid?.customBuildings.length ?? 0) === 0 ? (
                    <div className="text-[10.5px] font-mono text-slate-500 py-2">No player/AI custom buildings placed yet. Use Hybrid Hub → Build & Roads.</div>
                  ) : (
                    <div className="max-h-[170px] overflow-y-auto flex flex-col gap-1.5">
                      {citySim?.hybrid?.customBuildings.map((cb) => (
                        <div key={cb.id} className="rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5 flex items-center justify-between gap-2 text-[10px] font-mono">
                          <div className="min-w-0">
                            <div className="font-bold text-slate-100 truncate">{cb.name}</div>
                            <div className="text-slate-400 truncate">
                              {cb.status === 'active' ? `Active · ${cb.floors}F` : `Building ${Math.round(cb.buildProgress * 100)}%`} · {cb.districtId}
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {cb.status !== 'active' && (
                              <button
                                type="button"
                                disabled={!adminMode || !sim}
                                onClick={() => {
                                  sim?.completeConstructionNow(cb.id);
                                  refresh();
                                  notify(`Completed ${cb.name}`);
                                }}
                                className="px-2 py-1 rounded bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30 whitespace-nowrap"
                              >
                                Finish Now
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onTeleportBuilding(cb.id)}
                              className="px-2 py-1 rounded bg-sky-500/20 text-sky-200 hover:bg-sky-500/30 whitespace-nowrap"
                            >
                              Go
                            </button>
                            <button
                              type="button"
                              disabled={!adminMode || !sim}
                              onClick={() => {
                                const res = sim?.demolishCustomBuilding(cb.id);
                                refresh();
                                if (res) notify(res.message);
                              }}
                              className="px-2 py-1 rounded bg-rose-500/20 text-rose-200 hover:bg-rose-500/30 whitespace-nowrap"
                            >
                              Demolish
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-2.5 flex flex-col gap-1.5">
                  <h3 className="text-xs font-bold text-slate-100">
                    Custom Roads & Shortcuts ({citySim?.hybrid?.customRoads.length ?? 0})
                  </h3>
                  {(citySim?.hybrid?.customRoads.length ?? 0) === 0 ? (
                    <div className="text-[10.5px] font-mono text-slate-500 py-2">No custom roads placed yet.</div>
                  ) : (
                    <div className="max-h-[170px] overflow-y-auto flex flex-col gap-1.5">
                      {citySim?.hybrid?.customRoads.map((rd) => (
                        <div key={rd.id} className="rounded-lg border border-white/[0.08] bg-white/[0.03] px-2.5 py-1.5 flex items-center justify-between gap-2 text-[10px] font-mono">
                          <div className="min-w-0">
                            <div className="font-bold text-slate-100 truncate">{rd.name}</div>
                            <div className="text-slate-400 truncate capitalize">
                              {rd.kind} · ({Math.round(rd.x1)},{Math.round(rd.z1)}) → ({Math.round(rd.x2)},{Math.round(rd.z2)})
                            </div>
                          </div>
                          <button
                            type="button"
                            disabled={!adminMode || !sim}
                            onClick={() => {
                              sim?.removeCustomRoad(rd.id);
                              refresh();
                              notify(`Removed ${rd.name}`);
                            }}
                            className="px-2 py-1 rounded bg-rose-500/20 text-rose-200 hover:bg-rose-500/30 shrink-0 whitespace-nowrap"
                          >
                            Remove
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Automated Cross-System Verification */}
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-3 flex flex-col gap-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold text-slate-100">Hybrid Cross-System Verification</h3>
                    <p className="text-[10px] text-slate-400">
                      Verifies business ownership, AI hiring, real-estate rent, colliders, upgrade/demolish, taxes, custom roads, interactions, banking & saves.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={runningTests}
                    onClick={handleRunHybridSuite}
                    className="px-3 py-1.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-[10.5px] font-bold disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    {runningTests ? 'Running…' : 'Run 12 Hybrid Cross-System Tests'}
                  </button>
                </div>
                {hybridReport && (
                  <div className="rounded-lg border border-white/[0.1] bg-black/25 p-2.5 flex flex-col gap-1.5 text-[10px] font-mono">
                    <div className={hybridReport.failed === 0 ? 'text-emerald-300 font-bold' : 'text-rose-300 font-bold'}>
                      {hybridReport.passed}/{hybridReport.total} PASSED ({hybridReport.failed} failed)
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 max-h-[150px] overflow-y-auto">
                      {hybridReport.results.map((r) => (
                        <div key={r.id} className="flex items-start gap-1.5 text-slate-300">
                          {r.passed ? (
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0 mt-0.5" />
                          ) : (
                            <XCircle className="h-3.5 w-3.5 text-rose-400 shrink-0 mt-0.5" />
                          )}
                          <span className="truncate" title={r.detail}>{r.label}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 2. CITIZENS */}
          {section === 'citizens' && (
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="relative flex-1 min-w-[160px]">
                  <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                  <input
                    type="text"
                    value={citSearch}
                    onChange={(e) => setCitSearch(e.target.value)}
                    placeholder="Search citizen name, ID, or job..."
                    className="w-full h-8 pl-8 pr-2 rounded-lg bg-white/[0.06] border border-white/[0.1] text-[11px]"
                  />
                </div>
                <select value={citGender} onChange={(e) => setCitGender(e.target.value as typeof citGender)} className="h-8 px-2 rounded-lg bg-slate-900 border border-white/[0.12] text-[11px]">
                  <option value="all">All Genders</option>
                  <option value="female">Female</option>
                  <option value="male">Male</option>
                  <option value="neutral">Neutral</option>
                </select>
                <select value={citAge} onChange={(e) => setCitAge(e.target.value as typeof citAge)} className="h-8 px-2 rounded-lg bg-slate-900 border border-white/[0.12] text-[11px]">
                  <option value="all">All Ages</option>
                  <option value="child">Child</option>
                  <option value="student">Student</option>
                  <option value="adult">Adult</option>
                  <option value="senior">Senior</option>
                </select>
                <select value={citEmp} onChange={(e) => setCitEmp(e.target.value as typeof citEmp)} className="h-8 px-2 rounded-lg bg-slate-900 border border-white/[0.12] text-[11px]">
                  <option value="all">All Status</option>
                  <option value="employed">Employed</option>
                  <option value="unemployed">Unemployed</option>
                </select>
                {[1, 10, 50].map((n) => (
                  <button
                    key={n}
                    type="button"
                    disabled={!adminMode || !sim}
                    onClick={() => {
                      sim?.adminSpawnCitizenBatch(n);
                      refresh();
                      notify(`Spawned +${n} citizen${n > 1 ? 's' : ''}`);
                    }}
                    className="h-8 px-2.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 disabled:opacity-40 border border-emerald-400/40 text-[10.5px] font-mono font-bold text-emerald-200 inline-flex items-center gap-1"
                  >
                    <Plus className="h-3 w-3" aria-hidden="true" />
                    {n}
                  </button>
                ))}
              </div>

              {selectedCitizen && (
                <div className="rounded-xl border border-sky-400/40 bg-sky-950/35 p-3 flex flex-col gap-2 text-[11px]">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span className="font-bold text-white">{selectedCitizen.name}</span>{' '}
                      <span className="font-mono text-[10px] text-slate-400">({selectedCitizen.id} · {selectedCitizen.ageCategory} · {selectedCitizen.genderPresentation} · Model: {selectedCitizen.archetype})</span>
                    </div>
                    <button type="button" onClick={() => setSelectedCitId(null)} className="text-slate-400 hover:text-white"><X className="h-3.5 w-3.5" /></button>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono text-[10.5px] tabular-nums">
                    <div>Balance: <strong className="text-emerald-300">{formatWholeDollars(selectedCitizen.balanceCents ?? 0)}</strong></div>
                    <div>Salary: <strong className="text-sky-300">{formatWholeDollars(selectedCitizen.dailySalaryCents ?? 0)}</strong></div>
                    <div>Rent: <strong className="text-amber-300">{formatWholeDollars(selectedCitizen.dailyRentCents ?? 0)}</strong></div>
                    <div>Happy: <strong className="text-pink-300">{Math.round(selectedCitizen.needs?.happiness ?? 70)}%</strong></div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[10.5px]">
                    <label className="flex flex-col gap-0.5">
                      <span className="text-[9.5px] text-slate-400">Full Name</span>
                      <input
                        type="text"
                        disabled={!adminMode}
                        value={editCitName}
                        onChange={(e) => setEditCitName(e.target.value)}
                        onBlur={() => {
                          if (editCitName.trim() && editCitName !== selectedCitizen.name) {
                            sim?.adminUpdateCitizenDetails(selectedCitizen.id, { name: editCitName.trim() });
                            refresh();
                            notify(`Renamed citizen to ${editCitName.trim()}`);
                          }
                        }}
                        className="h-7 px-2 rounded bg-slate-900 border border-white/[0.14]"
                      />
                    </label>
                    <label className="flex flex-col gap-0.5">
                      <span className="text-[9.5px] text-slate-400">3D Model / Appearance</span>
                      <select
                        disabled={!adminMode}
                        value={selectedCitizen.archetype}
                        onChange={(e) => {
                          sim?.adminUpdateCitizenDetails(selectedCitizen.id, { archetype: e.target.value as CharacterArchetype });
                          refresh();
                          notify(`Updated 3D model for ${selectedCitizen.name}`);
                        }}
                        className="h-7 px-2 rounded bg-slate-900 border border-white/[0.14]"
                      >
                        {CHARACTER_ROSTER.map((ch) => (
                          <option key={ch.id} value={ch.id}>{ch.name} ({ch.group})</option>
                        ))}
                      </select>
                    </label>
                    <label className="flex flex-col gap-0.5">
                      <span className="text-[9.5px] text-slate-400">Set Balance ($)</span>
                      <div className="flex gap-1">
                        <input
                          type="number"
                          disabled={!adminMode}
                          value={editCitBalDollars}
                          onChange={(e) => setEditCitBalDollars(e.target.value)}
                          className="w-full h-7 px-2 rounded bg-slate-900 border border-white/[0.14] font-mono tabular-nums"
                        />
                        <button
                          type="button"
                          disabled={!adminMode}
                          onClick={() => {
                            const cents = Math.max(0, Math.round((parseFloat(editCitBalDollars) || 0) * 100));
                            sim?.adminUpdateCitizenDetails(selectedCitizen.id, { balanceCents: cents });
                            refresh();
                            notify(`Set balance to ${formatWholeDollars(cents)}`);
                          }}
                          className="h-7 px-2 rounded bg-emerald-500/25 text-emerald-200 font-mono text-[10px]"
                        >
                          Apply
                        </button>
                      </div>
                    </label>
                    <label className="flex flex-col gap-0.5">
                      <span className="text-[9.5px] text-slate-400">Daily Salary ($)</span>
                      <div className="flex gap-1">
                        <input
                          type="number"
                          disabled={!adminMode}
                          value={editCitSalaryDollars}
                          onChange={(e) => setEditCitSalaryDollars(e.target.value)}
                          className="w-full h-7 px-2 rounded bg-slate-900 border border-white/[0.14] font-mono tabular-nums"
                        />
                        <button
                          type="button"
                          disabled={!adminMode}
                          onClick={() => {
                            const cents = Math.max(0, Math.round((parseFloat(editCitSalaryDollars) || 0) * 100));
                            sim?.adminUpdateCitizenDetails(selectedCitizen.id, { dailySalaryCents: cents });
                            refresh();
                            notify(`Set salary to ${formatWholeDollars(cents)}/day`);
                          }}
                          className="h-7 px-2 rounded bg-sky-500/25 text-sky-200 font-mono text-[10px]"
                        >
                          Set
                        </button>
                      </div>
                    </label>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <select
                      disabled={!adminMode}
                      value={selectedCitizen.occupation}
                      onChange={(e) => {
                        sim?.adminSetCitizenOccupation(selectedCitizen.id, e.target.value as OccupationId);
                        refresh();
                        notify(`Updated occupation for ${selectedCitizen.name}`);
                      }}
                      className="h-7 px-2 rounded bg-slate-900 border border-white/[0.14] text-[10.5px]"
                    >
                      {ALL_OCCUPATION_IDS.map((o) => (
                        <option key={o} value={o}>{CITY_OCCUPATIONS[o].shortTitle}</option>
                      ))}
                    </select>
                    <select
                      disabled={!adminMode}
                      value={selectedCitizen.workplaceId ?? ''}
                      onChange={(e) => {
                        sim?.adminUpdateCitizenDetails(selectedCitizen.id, { workplaceId: e.target.value || null });
                        refresh();
                        notify(`Assigned workplace for ${selectedCitizen.name}`);
                      }}
                      className="h-7 px-2 rounded bg-slate-900 border border-white/[0.14] text-[10.5px]"
                    >
                      <option value="">No Workplace</option>
                      {WORKPLACE_IDS.slice(0, 40).map((wid) => (
                        <option key={wid} value={wid}>Work: {getBuildingDef(wid).shortLabel}</option>
                      ))}
                    </select>
                    <select
                      disabled={!adminMode}
                      value={selectedCitizen.homeId ?? HOME_IDS[0]}
                      onChange={(e) => {
                        sim?.adminSetCitizenHome(selectedCitizen.id, e.target.value);
                        refresh();
                        notify(`Moved ${selectedCitizen.name}`);
                      }}
                      className="h-7 px-2 rounded bg-slate-900 border border-white/[0.14] text-[10.5px]"
                    >
                      {HOME_IDS.slice(0, 24).map((hid) => (
                        <option key={hid} value={hid}>Home: {getBuildingDef(hid).shortLabel}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      disabled={!adminMode}
                      onClick={() => {
                        sim?.adminSetCitizenBalance(selectedCitizen.id, (selectedCitizen.balanceCents ?? 0) + 50000);
                        refresh();
                      }}
                      className="h-7 px-2 rounded bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 font-mono text-[10px]"
                    >
                      +$500
                    </button>
                    <button
                      type="button"
                      disabled={!adminMode}
                      onClick={() => {
                        sim?.adminSetCitizenBalance(selectedCitizen.id, Math.max(0, (selectedCitizen.balanceCents ?? 0) - 50000));
                        refresh();
                      }}
                      className="h-7 px-2 rounded bg-rose-500/20 border border-rose-400/40 text-rose-200 font-mono text-[10px]"
                    >
                      -$500
                    </button>
                    <button
                      type="button"
                      disabled={!adminMode}
                      onClick={() => {
                        sim?.adminTeleportCitizen(selectedCitizen.id, 0.2, 11.4);
                        refresh();
                        notify(`Teleported ${selectedCitizen.name} to Main Avenue`);
                      }}
                      className="h-7 px-2 rounded bg-sky-500/20 border border-sky-400/40 text-sky-200 font-mono text-[10px]"
                    >
                      TP Plaza
                    </button>
                    <button
                      type="button"
                      disabled={!adminMode}
                      onClick={() => {
                        const paused = sim?.adminToggleCitizenAi(selectedCitizen.id);
                        refresh();
                        notify(`${selectedCitizen.name} AI ${paused ? 'paused' : 'resumed'}`);
                      }}
                      className="h-7 px-2 rounded bg-white/[0.08] border border-white/[0.15] text-[10px] font-mono inline-flex items-center gap-1"
                    >
                      {sim?.society.pausedCitizenIds.has(selectedCitizen.id) ? <Play className="h-3 w-3" /> : <Pause className="h-3 w-3" />}
                      {sim?.society.pausedCitizenIds.has(selectedCitizen.id) ? 'Resume' : 'Pause AI'}
                    </button>
                    <button
                      type="button"
                      disabled={!adminMode}
                      onClick={() => {
                        sim?.adminResetCitizenRoutine(selectedCitizen.id);
                        refresh();
                      }}
                      className="h-7 px-2 rounded bg-white/[0.08] border border-white/[0.15] text-[10px] font-mono"
                    >
                      Reset
                    </button>
                    <button
                      type="button"
                      disabled={!adminMode}
                      onClick={() =>
                        setConfirmAction({
                          title: `Remove ${selectedCitizen.name}?`,
                          detail: 'This permanently deletes the citizen from the current city simulation.',
                          run: () => {
                            sim?.adminRemoveCitizen(selectedCitizen.id);
                            setSelectedCitId(null);
                            refresh();
                            notify(`Removed ${selectedCitizen.name}`);
                          },
                        })
                      }
                      className="h-7 px-2 rounded bg-rose-600/25 border border-rose-400/50 text-rose-200 text-[10px] font-mono inline-flex items-center gap-1"
                    >
                      <Trash2 className="h-3 w-3" />
                      Remove
                    </button>
                  </div>
                </div>
              )}

              <div className="text-[10px] font-mono text-slate-400">Showing {Math.min(80, filteredCitizens.length)} of {filteredCitizens.length} citizens</div>
              <div className="overflow-x-auto rounded-xl border border-white/[0.08]">
                <table className="w-full text-left text-[10.5px] font-mono">
                  <thead className="bg-white/[0.05] text-slate-400 text-[9.5px] uppercase">
                    <tr>
                      <th className="px-2 py-1.5">Name / ID</th>
                      <th className="px-2 py-1.5">Occupation</th>
                      <th className="px-2 py-1.5">Balance</th>
                      <th className="px-2 py-1.5">Happy</th>
                      <th className="px-2 py-1.5">State</th>
                      <th className="px-2 py-1.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredCitizens.slice(0, 80).map((c) => (
                      <tr key={c.id} className="border-t border-white/[0.05] hover:bg-white/[0.04]">
                        <td className="px-2 py-1.5 text-slate-100 font-semibold">{c.name} <span className="text-slate-500 font-normal">{c.id}</span></td>
                        <td className="px-2 py-1.5 text-slate-300">{c.isAlien ? 'Alien' : CITY_OCCUPATIONS[c.occupation].shortTitle}</td>
                        <td className="px-2 py-1.5 text-emerald-300 tabular-nums">{c.isAlien ? '∞' : formatWholeDollars(c.balanceCents ?? 0)}</td>
                        <td className="px-2 py-1.5 text-pink-300 tabular-nums">{c.isAlien ? '—' : `${Math.round(c.needs?.happiness ?? 70)}%`}</td>
                        <td className="px-2 py-1.5 text-slate-400 truncate max-w-[140px]">{c.state}</td>
                        <td className="px-2 py-1.5 text-right">
                          <button type="button" onClick={() => setSelectedCitId(c.id)} className="px-2 py-0.5 rounded bg-sky-500/20 hover:bg-sky-500/35 text-sky-200 text-[10px]">
                            Inspect
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 3. BUSINESSES */}
          {section === 'businesses' && (
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="relative flex-1 min-w-[160px]">
                  <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                  <input
                    type="text"
                    value={bizSearch}
                    onChange={(e) => setBizSearch(e.target.value)}
                    placeholder="Filter businesses..."
                    className="w-full h-8 pl-8 pr-2 rounded-lg bg-white/[0.06] border border-white/[0.1] text-[11px]"
                  />
                </div>
                {(['all', 'open', 'closed', 'low'] as const).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setBizFilter(f)}
                    className={`h-8 px-2.5 rounded-lg text-[10.5px] font-semibold capitalize ${bizFilter === f ? 'bg-amber-400 text-slate-950' : 'bg-white/[0.06] text-slate-300'}`}
                  >
                    {f === 'low' ? 'Low Stock' : f}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                {filteredBusinesses.slice(0, 60).map((b) => {
                  const bf = bizFinMap[b.id];
                  const closed = Boolean(bf?.closedForBusiness);
                  const inv = bf?.inventory ?? 0;
                  const maxInv = bf?.maxInventory ?? 100;
                  return (
                    <div key={b.id} className={`rounded-xl border p-2.5 flex flex-col gap-1.5 text-[10.5px] ${closed ? 'bg-rose-950/20 border-rose-500/35' : 'bg-white/[0.035] border-white/[0.08]'}`}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-slate-100 truncate">{b.name}</span>
                        <span className={`px-1.5 py-0.5 rounded font-mono text-[9.5px] font-bold ${closed ? 'bg-rose-500/25 text-rose-300' : 'bg-emerald-500/20 text-emerald-300'}`}>
                          {closed ? (bf?.closedReason ?? 'CLOSED') : 'OPEN'}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-1 font-mono text-[9.5px] text-slate-300">
                        <span>Cash: <strong className="text-emerald-300">{formatWholeDollars(bf?.treasuryCents ?? 0)}</strong></span>
                        <span>Inv: <strong className="text-amber-300">{inv}/{maxInv}</strong></span>
                        <span>Price: <strong className="text-sky-300">{(bf?.priceMultiplier ?? 1).toFixed(2)}×</strong></span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1">
                        <button
                          type="button"
                          disabled={!adminMode}
                          onClick={() => {
                            sim?.adminUpdateBusiness(b.id, { closedForBusiness: !closed });
                            refresh();
                          }}
                          className="px-2 py-0.5 rounded bg-white/[0.08] hover:bg-white/[0.15] text-[10px] font-mono"
                        >
                          {closed ? 'Reopen' : 'Close'}
                        </button>
                        <button
                          type="button"
                          disabled={!adminMode}
                          onClick={() => {
                            sim?.adminUpdateBusiness(b.id, { treasuryCents: (bf?.treasuryCents ?? 0) + 100000 });
                            refresh();
                          }}
                          className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-200 text-[10px] font-mono"
                        >
                          +$1k
                        </button>
                        <button
                          type="button"
                          disabled={!adminMode}
                          onClick={() => {
                            sim?.adminUpdateBusiness(b.id, { inventory: maxInv });
                            refresh();
                          }}
                          className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-200 text-[10px] font-mono"
                        >
                          Restock
                        </button>
                        <button
                          type="button"
                          disabled={!adminMode}
                          onClick={() => {
                            sim?.adminUpdateBusiness(b.id, { priceMultiplier: Math.max(0.8, (bf?.priceMultiplier ?? 1) - 0.1) });
                            refresh();
                          }}
                          className="px-1.5 py-0.5 rounded bg-white/[0.06] text-[10px] font-mono"
                        >
                          -$
                        </button>
                        <button
                          type="button"
                          disabled={!adminMode}
                          onClick={() => {
                            sim?.adminUpdateBusiness(b.id, { priceMultiplier: Math.min(1.6, (bf?.priceMultiplier ?? 1) + 0.1) });
                            refresh();
                          }}
                          className="px-1.5 py-0.5 rounded bg-white/[0.06] text-[10px] font-mono"
                        >
                          +$
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 4. ECONOMY */}
          {section === 'economy' && soc && (
            <div className="flex flex-col gap-3">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.035] p-3 flex flex-col gap-2">
                  <h3 className="text-xs font-bold text-slate-100">Tax Rates</h3>
                  {(
                    [
                      { key: 'incomeTaxRate', label: 'Income Tax', max: 0.4, val: soc.government.incomeTaxRate },
                      { key: 'businessTaxRate', label: 'Corporate Tax', max: 0.4, val: soc.government.businessTaxRate },
                      { key: 'salesTaxRate', label: 'Sales Tax', max: 0.25, val: soc.government.salesTaxRate },
                      { key: 'propertyTaxRate', label: 'Property Tax', max: 0.12, val: soc.government.propertyTaxRate },
                    ] as const
                  ).map((t) => (
                    <label key={t.key} className="flex flex-col gap-1 text-[10.5px] font-mono">
                      <span className="flex justify-between text-slate-300">
                        <span>{t.label}</span>
                        <strong className="text-fuchsia-300">{(t.val * 100).toFixed(1)}%</strong>
                      </span>
                      <input
                        type="range"
                        disabled={!adminMode}
                        min={0}
                        max={t.max}
                        step={0.005}
                        value={t.val}
                        onChange={(e) => {
                          sim?.adminUpdateTaxRates({ [t.key]: parseFloat(e.target.value) });
                          refresh();
                        }}
                        className="accent-fuchsia-400"
                      />
                    </label>
                  ))}
                </div>

                {tuning && (
                  <div className="rounded-xl border border-white/[0.08] bg-white/[0.035] p-3 flex flex-col gap-2">
                    <h3 className="text-xs font-bold text-slate-100">Macro Multipliers</h3>
                    {(
                      [
                        { key: 'salaryMultiplier', label: 'Salary Multiplier', val: tuning.salaryMultiplier },
                        { key: 'priceMultiplier', label: 'Price Multiplier', val: tuning.priceMultiplier },
                        { key: 'rentMultiplier', label: 'Rent Multiplier', val: tuning.rentMultiplier },
                        { key: 'operatingCostMultiplier', label: 'Operating Costs', val: tuning.operatingCostMultiplier },
                      ] as const
                    ).map((m) => (
                      <label key={m.key} className="flex flex-col gap-1 text-[10.5px] font-mono">
                        <span className="flex justify-between text-slate-300">
                          <span>{m.label}</span>
                          <strong className="text-sky-300">{m.val.toFixed(2)}×</strong>
                        </span>
                        <input
                          type="range"
                          disabled={!adminMode}
                          min={0.5}
                          max={2.0}
                          step={0.05}
                          value={m.val}
                          onChange={(e) => {
                            sim?.adminUpdateTuning({ [m.key]: parseFloat(e.target.value) });
                            refresh();
                          }}
                          className="accent-sky-400"
                        />
                      </label>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!adminMode}
                  onClick={() => {
                    sim?.adminInjectEconomyCash('government', 2500000);
                    refresh();
                    notify('Injected +$25,000 into Government Treasury');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-fuchsia-500/20 border border-fuchsia-400/40 text-fuchsia-200 text-[11px] font-mono font-semibold"
                >
                  Gov +$25,000
                </button>
                <button
                  type="button"
                  disabled={!adminMode}
                  onClick={() => {
                    sim?.adminInjectEconomyCash('citizens', 25000);
                    refresh();
                    notify('Stimulus: +$250 to every citizen');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-emerald-500/20 border border-emerald-400/40 text-emerald-200 text-[11px] font-mono font-semibold"
                >
                  Stimulus +$250/Citizen
                </button>
                <button
                  type="button"
                  disabled={!adminMode}
                  onClick={() => {
                    sim?.adminInjectEconomyCash('businesses', 200000);
                    refresh();
                    notify('Grant: +$2,000 to every business');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-amber-500/20 border border-amber-400/40 text-amber-200 text-[11px] font-mono font-semibold"
                >
                  Grant +$2k/Business
                </button>
              </div>
            </div>
          )}

          {/* 5. EMPLOYMENT */}
          {section === 'employment' && (
            <div className="overflow-x-auto rounded-xl border border-white/[0.08]">
              <table className="w-full text-left text-[10.5px] font-mono">
                <thead className="bg-white/[0.05] text-slate-400 text-[9.5px] uppercase">
                  <tr>
                    <th className="px-2.5 py-2">Occupation</th>
                    <th className="px-2.5 py-2">Workers</th>
                    <th className="px-2.5 py-2">Avg Daily Salary</th>
                    <th className="px-2.5 py-2">Avg Balance</th>
                  </tr>
                </thead>
                <tbody>
                  {occupationStats.map((row) => (
                    <tr key={row.occ} className="border-t border-white/[0.05] hover:bg-white/[0.04]">
                      <td className="px-2.5 py-1.5 text-slate-100 font-semibold">{row.title}</td>
                      <td className="px-2.5 py-1.5 text-sky-300 tabular-nums">{row.count}</td>
                      <td className="px-2.5 py-1.5 text-amber-300 tabular-nums">{formatWholeDollars(row.avgSal)}</td>
                      <td className="px-2.5 py-1.5 text-emerald-300 tabular-nums">{formatWholeDollars(row.avgBal)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* 6. BUILDINGS & DEEP CONFIGURATOR */}
          {section === 'buildings' && (
            <div className="flex flex-col gap-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <div className="relative flex-1 min-w-[160px]">
                  <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
                  <input
                    type="text"
                    value={bldgSearch}
                    onChange={(e) => setBldgSearch(e.target.value)}
                    placeholder={`Search ${CITY_BUILDINGS.length} buildings...`}
                    className="w-full h-8 pl-8 pr-2 rounded-lg bg-white/[0.06] border border-white/[0.1] text-[11px]"
                  />
                </div>
                <select value={bldgDistrict} onChange={(e) => setBldgDistrict(e.target.value)} className="h-8 px-2 rounded-lg bg-slate-900 border border-white/[0.12] text-[11px]">
                  <option value="all">All 10 Districts</option>
                  {DISTRICTS.map((d) => (
                    <option key={d.id} value={d.id}>{d.shortName}</option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!adminMode}
                  onClick={() => setSection('assets')}
                  className="h-8 px-3 rounded-lg bg-cyan-400 hover:bg-cyan-300 disabled:opacity-40 text-slate-950 text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Create Building
                </button>
              </div>

              {configuringBuildingId && sim && (() => {
                const target = CITY_BUILDINGS.find((b) => b.id === configuringBuildingId);
                if (!target) return null;
                return (
                  <div className="rounded-xl border border-sky-400/50 bg-[#0d1526] p-3">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[10.5px] font-mono text-sky-300 font-semibold">BUILDING CONFIGURATOR</span>
                      <button
                        type="button"
                        onClick={() => setConfiguringBuildingId(null)}
                        className="text-slate-400 hover:text-white inline-flex items-center gap-1 text-[10.5px]"
                      >
                        <X className="h-3.5 w-3.5" /> Close
                      </button>
                    </div>
                    <AdminBuildingInspector
                      building={target}
                      finance={bizFinMap[target.id]}
                      locked={sim.worldEditor.isBuildingLocked(target.id)}
                      isBaseBuilding={Boolean(getMasterBuildingDef(target.id))}
                      onUpdateConfig={(patch) => {
                        scene?.configureBuildingFromEditor(target.id, patch);
                        onSaveNow();
                        refresh();
                      }}
                      onUpdateFinance={(fPatch) => {
                        sim.adminUpdateBusiness(target.id, fPatch);
                        refresh();
                      }}
                      onDuplicate={() => {
                        const res = scene?.duplicateBuildingFromEditor(target.id);
                        if (res?.newId) setConfiguringBuildingId(res.newId);
                        onSaveNow();
                        refresh();
                        if (res) notify(res.message);
                      }}
                      onRestoreDefault={() => {
                        const res = scene?.restoreBuildingFromEditor(target.id);
                        onSaveNow();
                        refresh();
                        if (res) notify(res.message);
                      }}
                      onDelete={() => {
                        const res = scene?.deleteBuildingFromEditor(target.id);
                        if (res?.ok) setConfiguringBuildingId(null);
                        onSaveNow();
                        refresh();
                        if (res) notify(res.message);
                      }}
                      onTeleport={() => onTeleportBuilding(target.id)}
                      onEnter={() => onEnterBuilding(target.id)}
                    />
                  </div>
                );
              })()}

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {filteredBuildings.slice(0, 90).map((b) => {
                  const isEditing = configuringBuildingId === b.id;
                  return (
                    <div
                      key={b.id}
                      className={`rounded-xl border p-2 flex flex-col gap-1.5 text-[10.5px] ${
                        isEditing ? 'border-sky-400 bg-sky-500/10' : 'border-white/[0.08] bg-white/[0.035]'
                      }`}
                    >
                      <div className="font-semibold text-slate-100 truncate">{b.name}</div>
                      <div className="text-[9.5px] font-mono text-slate-400">{b.districtId} · {b.floors}F · {b.size[0]}×{b.size[2]}m · {b.kind}</div>
                      <div className="flex gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setConfiguringBuildingId(isEditing ? null : b.id);
                            scene?.selectEditorItem({ kind: 'building', id: b.id });
                          }}
                          className={`flex-1 py-1 rounded text-[10px] font-semibold inline-flex items-center justify-center gap-1 ${
                            isEditing ? 'bg-sky-400 text-slate-950' : 'bg-cyan-500/20 hover:bg-cyan-500/35 text-cyan-200'
                          }`}
                        >
                          <Wrench className="h-3 w-3" />
                          Configure
                        </button>
                        <button type="button" onClick={() => onTeleportBuilding(b.id)} className="px-2.5 py-1 rounded bg-white/[0.08] hover:bg-white/[0.16] text-[10px] font-semibold">Go</button>
                        {b.enterable && (
                          <button type="button" onClick={() => onEnterBuilding(b.id)} className="px-2.5 py-1 rounded bg-sky-500/20 hover:bg-sky-500/30 text-sky-200 text-[10px] font-semibold">Enter</button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 6B. FLEET & VEHICLE MANAGER */}
          {section === 'vehicles' && (
            <div className="flex flex-col gap-2.5 text-[11px]">
              <div className="rounded-xl border border-white/[0.08] bg-[#0f1624] p-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="font-semibold text-slate-100">
                  Spawn City Vehicle ({vehicleSpecs.length} active)
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <select
                    value={newVehKind}
                    onChange={(e) => setNewVehKind(e.target.value as CityVehicleSpec['kind'])}
                    className="h-7 px-2 rounded bg-[#090d16] border border-white/[0.12] uppercase text-[10.5px]"
                  >
                    <option value="car">Car</option>
                    <option value="taxi">Taxi</option>
                    <option value="van">Delivery Van</option>
                    <option value="bus">City Bus</option>
                    <option value="police">Police Cruiser</option>
                  </select>
                  <input
                    type="color"
                    value={newVehColor}
                    onChange={(e) => setNewVehColor(e.target.value)}
                    className="h-7 w-9 rounded border border-white/[0.12] bg-[#090d16]"
                    title="Vehicle Paint Color"
                  />
                  <button
                    type="button"
                    onClick={() => setNewVehParked((v) => !v)}
                    className={`h-7 px-2 rounded font-mono text-[10px] ${
                      newVehParked ? 'bg-amber-500/20 text-amber-200 border border-amber-400/40' : 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                    }`}
                  >
                    {newVehParked ? 'Parked' : 'Moving'}
                  </button>
                  <button
                    type="button"
                    disabled={!adminMode || !scene}
                    onClick={() => {
                      const colInt = parseInt(newVehColor.replace('#', ''), 16) || 0x3b82f6;
                      const created = scene?.createVehicleFromEditor({
                        kind: newVehKind,
                        colorHex: colInt,
                        isParked: newVehParked,
                        x: 0,
                        z: 14.4,
                      });
                      setVehRev((r) => r + 1);
                      onSaveNow();
                      refresh();
                      if (created) notify(`Spawned ${created.kind.toUpperCase()} (${created.id})`);
                    }}
                    className="h-7 px-3 rounded bg-sky-400 hover:bg-sky-300 disabled:opacity-40 text-slate-950 font-bold text-[10.5px] inline-flex items-center gap-1"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Spawn Vehicle
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
                {vehicleSpecs.map((v) => {
                  const hexColor = `#${(v.colorHex >>> 0).toString(16).padStart(6, '0').slice(-6)}`;
                  return (
                    <div
                      key={v.id}
                      className="rounded-xl border border-white/[0.08] bg-white/[0.035] p-2.5 flex flex-col gap-2 font-mono text-[10.5px]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <span className="font-bold text-white uppercase">{v.kind}</span>{' '}
                          <span className="text-slate-500">{v.id}</span>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              scene?.selectEditorItem({ kind: 'vehicle', id: v.id }, false, true);
                              onLaunch3DEditor?.();
                            }}
                            className="px-2 py-0.5 rounded bg-sky-500/20 text-sky-200 text-[10px]"
                          >
                            Focus 3D
                          </button>
                          <button
                            type="button"
                            disabled={!adminMode}
                            onClick={() => {
                              scene?.updateVehicleFromEditor(v.id, { isParked: !v.isParked });
                              setVehRev((r) => r + 1);
                              onSaveNow();
                            }}
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              v.isParked ? 'bg-amber-500/20 text-amber-200' : 'bg-emerald-500/20 text-emerald-200'
                            }`}
                          >
                            {v.isParked ? 'PARKED' : 'MOVING'}
                          </button>
                          <button
                            type="button"
                            disabled={!adminMode}
                            onClick={() =>
                              setConfirmAction({
                                title: `Remove vehicle ${v.id}?`,
                                detail: `Deletes ${v.kind.toUpperCase()} from the live traffic fleet.`,
                                run: () => {
                                  scene?.deleteVehicleFromEditor(v.id);
                                  setVehRev((r) => r + 1);
                                  onSaveNow();
                                  notify(`Removed ${v.id}`);
                                },
                              })
                            }
                            className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-200 text-[10px]"
                          >
                            Del
                          </button>
                        </div>
                      </div>
                      <div className="grid grid-cols-4 gap-1.5 items-center text-[10px] tabular-nums">
                        <label className="flex flex-col gap-0.5">
                          <span className="text-slate-400">Speed</span>
                          <input
                            type="number"
                            disabled={!adminMode}
                            min={1}
                            max={22}
                            step="0.5"
                            value={v.speed}
                            onChange={(e) => {
                              scene?.updateVehicleFromEditor(v.id, { speed: parseFloat(e.target.value) || 5 });
                              setVehRev((r) => r + 1);
                            }}
                            className="h-6 px-1.5 rounded bg-[#090d16] border border-white/[0.12]"
                          />
                        </label>
                        <label className="flex flex-col gap-0.5">
                          <span className="text-slate-400">Cond %</span>
                          <input
                            type="number"
                            disabled={!adminMode}
                            min={10}
                            max={100}
                            step="5"
                            value={v.conditionPct}
                            onChange={(e) => {
                              scene?.updateVehicleFromEditor(v.id, { conditionPct: parseInt(e.target.value, 10) || 100 });
                              setVehRev((r) => r + 1);
                            }}
                            className="h-6 px-1.5 rounded bg-[#090d16] border border-white/[0.12]"
                          />
                        </label>
                        <label className="flex flex-col gap-0.5">
                          <span className="text-slate-400">Paint</span>
                          <input
                            type="color"
                            disabled={!adminMode}
                            value={hexColor}
                            onChange={(e) => {
                              const nextCol = parseInt(e.target.value.replace('#', ''), 16) || 0x3b82f6;
                              scene?.updateVehicleFromEditor(v.id, { colorHex: nextCol });
                              setVehRev((r) => r + 1);
                            }}
                            className="h-6 w-full rounded border border-white/[0.12] bg-[#090d16]"
                          />
                        </label>
                        <div className="text-slate-400 truncate">
                          ({Math.round(v.x)}, {Math.round(v.z)})
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 7. TRANSPORTATION */}
          {section === 'transportation' && soc && (
            <div className="flex flex-col gap-2.5">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10.5px] font-mono">
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.035] p-2.5"><div className="text-slate-400 text-[9px] uppercase">Bus Riders Today</div><div className="text-sky-300 font-bold text-sm">{soc.transit.busPassengersToday}</div></div>
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.035] p-2.5"><div className="text-slate-400 text-[9px] uppercase">Taxi Rides Today</div><div className="text-amber-300 font-bold text-sm">{soc.transit.taxiRidesToday}</div></div>
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.035] p-2.5"><div className="text-slate-400 text-[9px] uppercase">Transit Revenue</div><div className="text-emerald-300 font-bold text-sm">{formatWholeDollars(soc.transit.transitRevenueCents)}</div></div>
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.035] p-2.5"><div className="text-slate-400 text-[9px] uppercase">Congestion</div><div className="text-rose-300 font-bold text-sm">{soc.transit.congestionIndex}%</div></div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {vehicles.map((v) => (
                  <div key={v.id} className="rounded-xl border border-white/[0.08] bg-white/[0.035] px-2.5 py-2 flex items-center justify-between gap-2 text-[10.5px] font-mono">
                    <div>
                      <div className="font-bold text-slate-100 uppercase">{v.kind} <span className="text-slate-500">{v.id}</span></div>
                      <div className="text-[9.5px] text-slate-400">({v.x}, {v.z}) · {v.speed} m/s</div>
                    </div>
                    <button
                      type="button"
                      disabled={!adminMode}
                      onClick={() => {
                        scene?.toggleVehicleParked(v.index);
                        setVehRev((r) => r + 1);
                      }}
                      className={`px-2 py-1 rounded text-[10px] font-bold ${v.isParked ? 'bg-amber-500/20 text-amber-200 border border-amber-400/40' : 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'}`}
                    >
                      {v.isParked ? 'PARKED' : 'MOVING'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 8. PUBLIC SERVICES */}
          {section === 'services' && soc && tuning && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(
                [
                  { key: 'healthcare', label: 'Healthcare & Hospitals', pct: soc.serviceMetrics.hospitalCapacityPct },
                  { key: 'education', label: 'Schools & Education', pct: soc.serviceMetrics.schoolCapacityPct },
                  { key: 'police', label: 'Police Coverage', pct: soc.serviceMetrics.policeCoveragePct },
                  { key: 'fire', label: 'Fire Readiness', pct: soc.serviceMetrics.fireReadinessPct },
                  { key: 'sanitation', label: 'Sanitation & Waste', pct: soc.serviceMetrics.sanitationPct },
                  { key: 'transit', label: 'Public Transit Network', pct: tuning.enabledServices.transit ? 88 : 0 },
                ] as const
              ).map((svc) => {
                const enabled = tuning.enabledServices[svc.key];
                return (
                  <div key={svc.key} className="rounded-xl border border-white/[0.08] bg-white/[0.035] p-3 flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-100">{svc.label}</span>
                      <button
                        type="button"
                        disabled={!adminMode}
                        onClick={() => {
                          sim?.adminUpdateTuning({
                            enabledServices: { ...tuning.enabledServices, [svc.key]: !enabled },
                          });
                          refresh();
                        }}
                        className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold ${enabled ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/40' : 'bg-rose-500/20 text-rose-300 border border-rose-400/40'}`}
                      >
                        {enabled ? 'ACTIVE' : 'OFF'}
                      </button>
                    </div>
                    <div className="h-2 rounded-full bg-white/[0.08] overflow-hidden">
                      <div className={`h-full rounded-full ${enabled ? 'bg-sky-400' : 'bg-slate-600'}`} style={{ width: `${svc.pct}%` }} />
                    </div>
                    <div className="text-[10px] font-mono text-slate-400 flex justify-between">
                      <span>Effectiveness / Capacity</span>
                      <strong className="text-slate-200">{svc.pct}%</strong>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* 9. WORLD CONTROLS */}
          {section === 'world' && (
            <div className="flex flex-col gap-3">
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.035] p-3 flex flex-col gap-2">
                <h3 className="text-xs font-bold text-slate-100">Simulation Clock Speed</h3>
                <div className="flex flex-wrap gap-1.5">
                  {([0, 1, 2, 4, 5, 10, 50] as SimSpeed[]).map((spd) => (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => onSetSimSpeed(spd)}
                      className={`px-3 py-1.5 rounded-lg text-[11px] font-mono font-bold ${citySim?.speed === spd ? 'bg-sky-400 text-slate-950' : 'bg-white/[0.06] text-slate-300 hover:bg-white/[0.12]'}`}
                    >
                      {spd === 0 ? 'Pause' : `${spd}×`}
                    </button>
                  ))}
                </div>
                <label className="flex flex-col gap-1 text-[10.5px] font-mono mt-1">
                  <span className="flex justify-between text-slate-300">
                    <span>Time of Day</span>
                    <strong className="text-amber-300">{citySim?.timeLabel ?? '07:30'}</strong>
                  </span>
                  <input
                    type="range"
                    disabled={!adminMode}
                    min={0}
                    max={23}
                    step={1}
                    value={currentHour}
                    onChange={(e) => scene?.setCityTimeOfDay(parseInt(e.target.value, 10), 0)}
                    className="accent-amber-400"
                  />
                </label>
              </div>

              <div className="rounded-xl border border-white/[0.08] bg-white/[0.035] p-3 flex flex-col gap-2">
                <h3 className="text-xs font-bold text-slate-100">Population Scaling (Background Economy Sim)</h3>
                <div className="flex flex-wrap gap-1.5">
                  {[100, 250, 500, 1000].map((target) => (
                    <button
                      key={target}
                      type="button"
                      disabled={!adminMode}
                      onClick={() => {
                        const actual = scene?.setPopulationTarget(target) ?? target;
                        notify(`Population scaled to ${actual} citizens`);
                      }}
                      className="px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/35 text-emerald-200 text-[11px] font-mono font-bold"
                    >
                      {target} citizens
                    </button>
                  ))}
                </div>
              </div>

              {tuning && (
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.035] p-3 flex flex-col gap-2">
                  <h3 className="text-xs font-bold text-slate-100">Weather & Dynamic City Events</h3>
                  <div className="flex flex-wrap gap-1.5">
                    {(['clear', 'rain', 'fog', 'storm'] as const).map((w) => (
                      <button
                        key={w}
                        type="button"
                        disabled={!adminMode}
                        onClick={() => {
                          sim?.adminUpdateTuning({ weather: w });
                          refresh();
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[10.5px] font-mono capitalize ${tuning.weather === w ? 'bg-sky-400 text-slate-950 font-bold' : 'bg-white/[0.06] text-slate-300'}`}
                      >
                        {w}
                      </button>
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {CITY_DYNAMIC_EVENTS.map((ev, idx) => (
                      <button
                        key={ev.title}
                        type="button"
                        disabled={!adminMode}
                        onClick={() => {
                          sim?.adminForceCityEvent(idx);
                          refresh();
                          notify(`Triggered: ${ev.title}`);
                        }}
                        className="px-2 py-1 rounded bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/30 text-[10px] text-amber-200 inline-flex items-center gap-1"
                      >
                        <Zap className="h-3 w-3" aria-hidden="true" />
                        {ev.title}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 10. COLLISION QA */}
          {section === 'collision' && (
            <div className="flex flex-col gap-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-[11px] font-mono text-slate-300">
                  Live Colliders: <strong className="text-sky-300">{perf?.collision?.colliderCount ?? 0}</strong> · Step: <strong className="text-emerald-300">{(perf?.collision?.avgStepMs ?? 0).toFixed(2)}ms</strong> · Separations: <strong>{perf?.collision?.charSeparations ?? 0}</strong>
                </div>
                <button
                  type="button"
                  disabled={runningTests}
                  onClick={handleRunCollisionSuite}
                  className="px-3 py-1.5 rounded-lg bg-sky-400 hover:bg-sky-300 text-slate-950 text-[11px] font-bold disabled:opacity-50"
                >
                  {runningTests ? 'Running…' : 'Run 1,545+ Collision & Roof Tests'}
                </button>
              </div>
              {collisionReport && (
                <div className="rounded-xl border border-white/[0.1] bg-white/[0.035] p-3 flex flex-col gap-2 text-[11px] font-mono">
                  <div className="flex items-center justify-between flex-wrap gap-1">
                    <span className={collisionReport.failedTests === 0 ? 'text-emerald-300 font-bold' : 'text-rose-300 font-bold'}>
                      {collisionReport.failedTests === 0 ? <CheckCircle2 className="inline h-4 w-4 mr-1" /> : <XCircle className="inline h-4 w-4 mr-1" />}
                      {collisionReport.passedTests}/{collisionReport.totalTests} PASSED ({collisionReport.failedTests} failed)
                    </span>
                    <span className="text-slate-400">WallPen: {collisionReport.wallPenetrations} · Overlaps: {collisionReport.objectsIncorrectlyOverlapping}</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[10px]">
                    {collisionReport.categories.map((cat) => (
                      <div key={cat.category} className="rounded bg-white/[0.04] border border-white/[0.07] px-2 py-1">
                        <div className="text-slate-400 truncate">{cat.label}</div>
                        <div className={cat.failed === 0 ? 'text-emerald-300 font-bold' : 'text-rose-300 font-bold'}>{cat.passed}/{cat.total}</div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 11. SYSTEM MONITORING & DYNAMIC REGISTRY */}
          {section === 'monitoring' && (
            <div className="flex flex-col gap-2.5">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10.5px] font-mono">
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.035] p-2"><div className="text-slate-400 text-[9px]">FPS / Frame</div><div className="text-emerald-300 font-bold">{perf?.fps ?? 0} fps · {(perf?.frameMs ?? 0).toFixed(1)}ms</div></div>
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.035] p-2"><div className="text-slate-400 text-[9px]">Draw Calls</div><div className="text-sky-300 font-bold">{perf?.drawCalls ?? 0}</div></div>
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.035] p-2"><div className="text-slate-400 text-[9px]">Active 3D Rigs</div><div className="text-amber-300 font-bold">{perf?.activeRigs ?? 0} / {perf?.totalCitizens ?? 0}</div></div>
                <div className="rounded-xl border border-white/[0.08] bg-white/[0.035] p-2"><div className="text-slate-400 text-[9px]">Buildings Drawn</div><div className="text-fuchsia-300 font-bold">{perf?.visibleBuildings ?? 0} / {perf?.totalBuildings ?? CITY_BUILDINGS.length}</div></div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-bold text-slate-100">Autonomous Society & World Editor Verification</h3>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={runningTests}
                    onClick={handleRunWorldEditorSuite}
                    className="px-3 py-1 rounded-lg bg-sky-400 hover:bg-sky-300 text-slate-950 text-[10.5px] font-bold disabled:opacity-50"
                  >
                    {runningTests ? 'Running…' : 'Run 10 World Editor QA Tests'}
                  </button>
                  <button
                    type="button"
                    disabled={runningTests}
                    onClick={handleRunSocietySuite}
                    className="px-3 py-1 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-[10.5px] font-bold disabled:opacity-50"
                  >
                    {runningTests ? 'Running…' : 'Run 22 Society & 1-Year Tests'}
                  </button>
                </div>
              </div>
              {worldEditorReport && (
                <div className="rounded-xl border border-sky-400/35 bg-sky-500/[0.06] p-2.5 text-[10px] font-mono flex flex-col gap-1">
                  <div className={worldEditorReport.failed === 0 ? 'font-bold text-emerald-300' : 'font-bold text-rose-300'}>
                    World Editor QA: {worldEditorReport.passed}/{worldEditorReport.total} PASSED ({worldEditorReport.failed} failed)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1">
                    {worldEditorReport.results.map((r) => (
                      <div key={r.id} className="flex items-start gap-1 text-slate-300">
                        {r.passed ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0 mt-0.5" />
                        ) : (
                          <XCircle className="h-3.5 w-3.5 text-rose-400 shrink-0 mt-0.5" />
                        )}
                        <span className="truncate" title={r.detail}>{r.label}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {societyReport && (
                <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/[0.06] p-2.5 text-[10.5px] font-mono">
                  <div className="font-bold text-emerald-300">{societyReport.passed}/{societyReport.total} PASSED · 30-Day D{societyReport.thirtyDaySummary.startDay}→D{societyReport.thirtyDaySummary.endDay} · NaN={societyReport.thirtyDaySummary.nanCount}</div>
                  <div className="text-slate-300 mt-1">Scaling: {societyReport.benchmarks.map((b) => `${b.targetPopulation}=${b.avgTickMs}ms`).join(' · ')}</div>
                </div>
              )}

              <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-2.5">
                <h3 className="text-xs font-bold text-slate-100 mb-1.5">Auto-Registered Admin Modules ({modules.length})</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[10px]">
                  {modules.map((m) => (
                    <div key={m.id} className="rounded-lg border border-white/[0.07] bg-white/[0.03] px-2.5 py-1.5">
                      <div className="flex items-center justify-between gap-1 font-semibold text-slate-100">
                        <span className="truncate">{m.name}</span>
                        <span className="font-mono text-[9px] text-emerald-300 uppercase">v{m.version}</span>
                      </div>
                      <div className="text-slate-400 truncate">{m.summaryLine ?? m.description}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-2.5">
                <h3 className="text-xs font-bold text-slate-100 mb-1.5">Live Admin & System Audit Log ({auditLog.length})</h3>
                <div className="max-h-[150px] overflow-y-auto flex flex-col gap-1 text-[10px] font-mono">
                  {auditLog.slice(0, 30).map((e) => (
                    <div key={e.id} className="flex items-center justify-between gap-2 text-slate-300 border-b border-white/[0.04] pb-0.5">
                      <span className="truncate"><strong className={e.actor === 'admin' ? 'text-fuchsia-300' : 'text-sky-300'}>[{e.category}]</strong> {e.action}: {e.detail}</span>
                      <span className="text-slate-500 shrink-0">{e.timestamp}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 12. SAVE & BACKUP */}
          {section === 'backup' && (
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => { onSaveNow(); notify('Game saved to browser storage'); }} className="px-3 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-[11px] font-bold inline-flex items-center gap-1.5">
                  <Save className="h-3.5 w-3.5" />
                  Save Now
                </button>
                <button type="button" onClick={onExportJson} className="px-3 py-1.5 rounded-lg bg-sky-500/20 border border-sky-400/40 text-sky-200 text-[11px] font-semibold inline-flex items-center gap-1.5">
                  <Download className="h-3.5 w-3.5" />
                  Export JSON
                </button>
                <button
                  type="button"
                  disabled={!adminMode}
                  onClick={() =>
                    setConfirmAction({
                      title: 'Reset Entire City?',
                      detail: 'This wipes all citizens, business history, and saved progress back to Day 1.',
                      run: () => {
                        onResetWorld();
                        notify('City reset to Day 1');
                      },
                    })
                  }
                  className="px-3 py-1.5 rounded-lg bg-rose-500/20 border border-rose-400/40 text-rose-200 text-[11px] font-semibold inline-flex items-center gap-1.5"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset City
                </button>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={backupLabel}
                  onChange={(e) => setBackupLabel(e.target.value)}
                  placeholder="Optional backup label..."
                  className="flex-1 h-8 px-2.5 rounded-lg bg-white/[0.06] border border-white/[0.1] text-[11px]"
                />
                <button type="button" onClick={handleCreateBackup} className="h-8 px-3 rounded-lg bg-fuchsia-500/25 border border-fuchsia-400/40 text-fuchsia-100 text-[11px] font-semibold">
                  Create Backup
                </button>
              </div>

              <div className="flex flex-col gap-1.5">
                {backups.length === 0 ? (
                  <div className="text-[11px] font-mono text-slate-500">No saved backups yet.</div>
                ) : (
                  backups.map((bk) => (
                    <div key={bk.id} className="rounded-xl border border-white/[0.08] bg-white/[0.035] px-3 py-2 flex items-center justify-between gap-2 text-[10.5px] font-mono">
                      <div className="min-w-0">
                        <div className="font-bold text-slate-100 truncate">{bk.label}</div>
                        <div className="text-slate-400 text-[9.5px]">{bk.createdAt} · D{bk.day} · {bk.population} citizens</div>
                      </div>
                      <div className="flex gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            const ok = onRestoreBackup(bk.payload);
                            notify(ok ? `Restored "${bk.label}"` : 'Backup restore failed');
                          }}
                          className="px-2 py-1 rounded bg-sky-500/20 text-sky-200 text-[10px]"
                        >
                          Restore
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const next = backups.filter((x) => x.id !== bk.id);
                            setBackups(next);
                            localStorage.setItem(ADMIN_BACKUPS_KEY, JSON.stringify(next));
                          }}
                          className="px-2 py-1 rounded bg-rose-500/20 text-rose-200 text-[10px]"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* 13. SETTINGS */}
          {section === 'settings' && (
            <div className="flex flex-col gap-2.5 text-[11px]">
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.035] p-3 flex items-center justify-between gap-3">
                <div>
                  <div className="font-bold text-slate-100">Admin Write Permissions</div>
                  <div className="text-slate-400 text-[10px]">Toggle between full read/write Admin Mode and read-only Player View.</div>
                </div>
                <button
                  type="button"
                  onClick={() => setAdminMode((v) => !v)}
                  className={`px-3 py-1.5 rounded-lg font-mono font-bold text-[10.5px] ${adminMode ? 'bg-amber-400 text-slate-950' : 'bg-white/[0.1] text-slate-200'}`}
                >
                  {adminMode ? 'Admin ON' : 'Read Only'}
                </button>
              </div>
              <div className="rounded-xl border border-white/[0.08] bg-white/[0.035] p-3 flex items-center justify-between gap-3">
                <div>
                  <div className="font-bold text-slate-100">Clear Audit Log</div>
                  <div className="text-slate-400 text-[10px]">Removes local admin action entries from this session.</div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (sim) sim.society.auditLog.length = 0;
                    refresh();
                    notify('Audit log cleared');
                  }}
                  className="px-3 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-[10.5px] font-semibold"
                >
                  Clear Log
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Confirmation Modal for Destructive Actions */}
      {confirmAction && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4">
          <div className="w-full max-w-[360px] rounded-2xl border border-rose-400/40 bg-slate-950 p-4 flex flex-col gap-3 shadow-2xl">
            <h4 className="text-sm font-bold text-white">{confirmAction.title}</h4>
            <p className="text-xs text-slate-300 leading-relaxed">{confirmAction.detail}</p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="px-3 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-xs font-semibold text-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const fn = confirmAction.run;
                  setConfirmAction(null);
                  fn();
                }}
                className="px-3 py-1.5 rounded-lg bg-rose-500 hover:bg-rose-400 text-xs font-bold text-white"
              >
                Confirm
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
