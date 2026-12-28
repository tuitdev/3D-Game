import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Briefcase,
  Building2,
  Car,
  CheckCircle2,
  Compass,
  Crown,
  DollarSign,
  Hammer,
  HeartPulse,
  Home,
  Landmark,
  Layers,
  MapPin,
  Plus,
  Route,
  Sliders,
  Sparkles,
  Store,
  Trash2,
  TrendingUp,
  UserCheck,
  Users,
  Wallet,
  Wrench,
} from 'lucide-react';
import {
  ALL_OCCUPATION_IDS,
  CITY_BUILDINGS,
  CITY_OCCUPATIONS,
  DISTRICTS,
  DISTRICT_MAP,
  WORKPLACE_IDS,
  getBuildingDef,
} from '../data/citySimulation';
import { OCCUPATION_ECONOMY, formatSignedDollars, formatWholeDollars } from '../data/economyConfig';
import {
  BLUEPRINT_CATALOG,
  PLAYER_ROLES,
  VEHICLE_CATALOG,
  getPropertyMarketPriceCents,
} from '../simulation/hybridSandbox';
import { VendingShopScene } from '../three/VendingShopScene';
import {
  BuildingId,
  CitySimSnapshot,
  CustomRoadRecord,
  DistrictId,
  OccupationId,
  PlayerRole,
  PlayerVehicleRecord,
  RealismPreset,
  SimSpeed,
} from '../types/vending';

type HubSection = 'roles' | 'citizen' | 'business' | 'build' | 'finance' | 'mayor';

interface HybridHubProps {
  scene: VendingShopScene | null;
  citySim?: CitySimSnapshot;
  placementBlueprintId?: string | null;
  followCitizenId?: string | null;
  controlledCitizenId?: string | null;
  onStatusToast: (msg: string) => void;
  onPersistNow: () => void;
  onSelectCitizen: (id: string) => void;
  onTeleportBuilding: (id: BuildingId) => void;
  onSetSimSpeed: (speed: SimSpeed) => void;
  onOpenAdmin: () => void;
}

export function HybridHub({
  scene,
  citySim,
  placementBlueprintId,
  followCitizenId,
  controlledCitizenId,
  onStatusToast,
  onPersistNow,
  onSelectCitizen,
  onTeleportBuilding,
  onSetSimSpeed,
  onOpenAdmin,
}: HybridHubProps) {
  const [section, setSection] = useState<HubSection>('roles');
  const [selectedJobOcc, setSelectedJobOcc] = useState<OccupationId>('sales_assistant');
  const [selectedJobBuilding, setSelectedJobBuilding] = useState<BuildingId>('shop');
  const [acquireBuildingId, setAcquireBuildingId] = useState<BuildingId>('cafe');
  const [acquireName, setAcquireName] = useState('');
  const [hireCitizenId, setHireCitizenId] = useState<string>('');
  const [customBuildDistrict, setCustomBuildDistrict] = useState<DistrictId>('commercial');
  const [customBuildName, setCustomBuildName] = useState('');
  const [roadName, setRoadName] = useState('Player Boulevard');
  const [roadKind, setRoadKind] = useState<CustomRoadRecord['kind']>('street');
  const [roadDir, setRoadDir] = useState<'east' | 'west' | 'north' | 'south'>('east');
  const [roadLength, setRoadLength] = useState(28);
  const [investBuildingId, setInvestBuildingId] = useState<BuildingId>('mall');
  const [buyPropertyId, setBuyPropertyId] = useState<BuildingId>('home_maple');
  const [citizenSearch, setCitizenSearch] = useState('');

  const sim = scene?.getCitySim() ?? null;
  const hybrid = citySim?.hybrid;
  const society = citySim?.society;
  const currentRole: PlayerRole = hybrid?.role ?? 'citizen';
  const roleMeta = PLAYER_ROLES.find((r) => r.id === currentRole) ?? PLAYER_ROLES[0];
  const sandbox = hybrid?.sandboxConfig;
  const isDevCheatsUnlocked =
    currentRole === 'developer' || sandbox?.realismPreset === 'sandbox';
  const isMayorOrAdmin =
    currentRole === 'mayor' || currentRole === 'city_admin' || currentRole === 'developer';

  const emitAction = (res: { ok?: boolean; message: string }) => {
    onStatusToast(res.message);
    scene?.emitCityRefresh();
    onPersistNow();
  };

  const workplaces = useMemo(
    () =>
      WORKPLACE_IDS.map((id) => getBuildingDef(id)).sort((a, b) =>
        a.name.localeCompare(b.name)
      ),
    [citySim?.buildings.length]
  );

  const purchasableProperties = useMemo(
    () =>
      CITY_BUILDINGS.filter(
        (b) =>
          b.id !== 'vat_basilica' &&
          b.id !== 'vat_obelisk' &&
          !(hybrid?.ownedPropertyIds.includes(b.id))
      ).slice(0, 60),
    [hybrid?.ownedPropertyIds, citySim?.buildings.length]
  );

  const filteredCitizens = useMemo(() => {
    const list = (citySim?.citizens ?? []).filter((c) => !c.isAlien && c.activeInCity);
    const q = citizenSearch.trim().toLowerCase();
    const matched = q
      ? list.filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            CITY_OCCUPATIONS[c.occupation].title.toLowerCase().includes(q)
        )
      : list;
    return matched.slice(0, 18);
  }, [citySim?.citizens, citizenSearch]);

  const hireCandidates = useMemo(
    () =>
      (citySim?.citizens ?? [])
        .filter((c) => !c.isAlien && c.activeInCity)
        .sort((a, b) => {
          const ua = a.occupation === 'unemployed' ? 0 : 1;
          const ub = b.occupation === 'unemployed' ? 0 : 1;
          return ua - ub || a.name.localeCompare(b.name);
        })
        .slice(0, 40),
    [citySim?.citizens]
  );

  const subTabs: Array<{ id: HubSection; label: string; icon: typeof Crown }> = [
    { id: 'roles', label: 'Roles (7)', icon: Crown },
    { id: 'citizen', label: 'Citizen Life', icon: Users },
    { id: 'business', label: `Businesses (${hybrid?.ownedBusinesses.length ?? 0})`, icon: Store },
    { id: 'build', label: `Build & Roads (${hybrid?.customBuildings.length ?? 0})`, icon: Hammer },
    { id: 'finance', label: 'Estate & Bank', icon: Landmark },
    { id: 'mayor', label: 'Mayor & Sandbox', icon: Sliders },
  ];

  return (
    <div className="flex flex-col gap-3">
      {/* Persistent Top Status Summary Strip */}
      <div className="rounded-xl border border-cyan-400/25 bg-[#0b162a] p-3 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-col gap-0.5 min-w-0">
          <div className="flex items-center gap-2 text-xs font-mono uppercase tracking-wider text-cyan-300">
            <span>{roleMeta.shortLabel}</span>
            <span className="text-slate-600">·</span>
            <span className={roleMeta.privilegeLevel === 'developer' ? 'text-amber-300' : roleMeta.privilegeLevel === 'civic' ? 'text-fuchsia-300' : 'text-emerald-300'}>
              {roleMeta.privilegeLevel === 'developer' ? 'Sandbox / Dev' : roleMeta.privilegeLevel === 'civic' ? 'Civic Authority' : 'Authentic Progression'}
            </span>
          </div>
          <p className="text-xs text-slate-300 truncate">{roleMeta.tagline}</p>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs font-mono tabular-nums">
          <div>
            <div className="text-[10px] text-slate-400 uppercase">Wallet</div>
            <div className="font-bold text-emerald-300">
              {formatWholeDollars(hybrid?.playerBalanceCents ?? 0)}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-slate-400 uppercase">Savings</div>
            <div className="font-bold text-sky-300">
              {formatWholeDollars(hybrid?.savingsCents ?? 0)}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-slate-400 uppercase">Net Worth</div>
            <div className="font-bold text-amber-300">
              {formatWholeDollars(hybrid?.netWorthCents ?? 0)}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-slate-400 uppercase">City Treasury</div>
            <div className="font-bold text-fuchsia-300">
              {formatWholeDollars(society?.government.treasuryCents ?? 0)}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-slate-400 uppercase">Drift</div>
            <div className={`font-bold ${(society?.moneyDriftCents ?? 0) === 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
              {formatSignedDollars(society?.moneyDriftCents ?? 0)}
            </div>
          </div>
        </div>
      </div>

      {/* Sub-navigation Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
        {subTabs.map((t) => {
          const Icon = t.icon;
          const active = section === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setSection(t.id)}
              className={`min-h-[34px] px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 border transition-colors ${
                active
                  ? 'bg-cyan-400 text-slate-950 border-cyan-300'
                  : 'bg-white/[0.04] hover:bg-white/[0.09] text-slate-200 border-white/[0.08]'
              }`}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* 1. ROLES SWITCHER */}
      {section === 'roles' && (
        <div className="flex flex-col gap-2.5">
          <div className="text-xs text-slate-300">
            Switch perspective anytime without resetting your shared 3D city, businesses, buildings, or citizen relationships.
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {PLAYER_ROLES.map((r) => {
              const active = r.id === currentRole;
              return (
                <div
                  key={r.id}
                  className={`rounded-xl border p-3 flex flex-col justify-between gap-2.5 ${
                    active
                      ? 'border-cyan-400/70 bg-cyan-500/[0.1]'
                      : 'border-white/[0.08] bg-[#0b1527] hover:border-white/[0.16]'
                  }`}
                >
                  <div className="flex flex-col gap-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white">{r.label}</span>
                      <span
                        className={`text-[9.5px] font-mono uppercase ${
                          r.privilegeLevel === 'developer'
                            ? 'text-amber-300'
                            : r.privilegeLevel === 'civic'
                              ? 'text-fuchsia-300'
                              : 'text-emerald-300'
                        }`}
                      >
                        {r.privilegeLevel}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300 leading-snug">{r.tagline}</p>
                    <ul className="mt-1 flex flex-col gap-0.5 text-[10.5px] text-slate-400">
                      {r.perks.map((p) => (
                        <li key={p} className="truncate">
                          <span className="text-cyan-300 mr-1">·</span>
                          {p}
                        </li>
                      ))}
                    </ul>
                  </div>
                  <button
                    type="button"
                    disabled={active || !sim}
                    onClick={() => {
                      if (!sim) return;
                      sim.setPlayerRole(r.id);
                      scene?.emitCityRefresh();
                      onPersistNow();
                      onStatusToast(`Switched active role to ${r.label}.`);
                    }}
                    className={`min-h-[32px] rounded-lg px-3 text-xs font-semibold whitespace-nowrap ${
                      active
                        ? 'bg-cyan-400 text-slate-950 cursor-default'
                        : 'bg-white/[0.08] hover:bg-cyan-400 hover:text-slate-950 text-slate-100'
                    }`}
                  >
                    {active ? 'Active Perspective' : `Enter ${r.shortLabel}`}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 2. CITIZEN LIFE, JOBS, VEHICLES & SOCIAL */}
      {section === 'citizen' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {/* Player Citizen Profile & Employment */}
          <div className="rounded-xl border border-white/[0.09] bg-[#0b1527] p-3 flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-white inline-flex items-center gap-1.5">
                <HeartPulse className="h-4 w-4 text-emerald-400" />
                Personal Vitals & Career
              </h3>
              <span className="text-[10.5px] font-mono text-slate-400">
                {hybrid?.playerJobOccupation && hybrid.playerJobBuildingId
                  ? `${CITY_OCCUPATIONS[hybrid.playerJobOccupation].shortTitle} @ ${getBuildingDef(hybrid.playerJobBuildingId).shortLabel}`
                  : 'Self-Employed / Unassigned'}
              </span>
            </div>

            <div className="grid grid-cols-4 gap-2 text-[10.5px] font-mono">
              {[
                { label: 'Health', v: hybrid?.playerHealth ?? 95, col: 'text-emerald-300' },
                { label: 'Energy', v: hybrid?.playerEnergy ?? 88, col: 'text-sky-300' },
                { label: 'Hunger', v: hybrid?.playerHunger ?? 82, col: 'text-amber-300' },
                { label: 'Happy', v: hybrid?.playerHappiness ?? 85, col: 'text-fuchsia-300' },
              ].map((stat) => (
                <div key={stat.label} className="rounded-lg bg-white/[0.04] border border-white/[0.07] p-2">
                  <div className="text-[9.5px] text-slate-400">{stat.label}</div>
                  <div className={`text-sm font-bold tabular-nums ${stat.col}`}>{stat.v}%</div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => sim && emitAction(sim.performCitizenAction('work_shift'))}
                className="min-h-[34px] rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/35 text-emerald-200 text-xs font-semibold whitespace-nowrap px-2"
              >
                Work Shift
              </button>
              <button
                type="button"
                onClick={() => sim && emitAction(sim.performCitizenAction('eat_meal'))}
                className="min-h-[34px] rounded-lg bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/35 text-amber-200 text-xs font-semibold whitespace-nowrap px-2"
              >
                Eat Meal (-$18)
              </button>
              <button
                type="button"
                onClick={() => sim && emitAction(sim.performCitizenAction('rest_home'))}
                className="min-h-[34px] rounded-lg bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/35 text-sky-200 text-xs font-semibold whitespace-nowrap px-2"
              >
                Rest Home
              </button>
            </div>

            {/* Take a City Job */}
            <div className="border-t border-white/[0.08] pt-2.5 flex flex-col gap-1.5">
              <div className="text-[11px] font-semibold text-slate-200">Apply for City Employment</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                <select
                  value={selectedJobOcc}
                  onChange={(e) => setSelectedJobOcc(e.target.value as OccupationId)}
                  className="h-8 rounded-lg bg-slate-900 border border-white/[0.12] px-2 text-xs text-slate-100"
                >
                  {ALL_OCCUPATION_IDS.filter((o) => o !== 'unemployed').map((occ) => (
                    <option key={occ} value={occ}>
                      {CITY_OCCUPATIONS[occ].title} ({formatWholeDollars(OCCUPATION_ECONOMY[occ]?.dailyWageCents ?? 14000)}/d)
                    </option>
                  ))}
                </select>
                <select
                  value={selectedJobBuilding}
                  onChange={(e) => setSelectedJobBuilding(e.target.value as BuildingId)}
                  className="h-8 rounded-lg bg-slate-900 border border-white/[0.12] px-2 text-xs text-slate-100"
                >
                  {workplaces.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={() => sim && emitAction(sim.takePlayerJob(selectedJobOcc, selectedJobBuilding))}
                className="min-h-[32px] rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-xs font-bold whitespace-nowrap"
              >
                Accept Job & Start Working
              </button>
            </div>

            {/* Vehicle Dealership */}
            <div className="border-t border-white/[0.08] pt-2.5 flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-200">
                <span className="inline-flex items-center gap-1.5">
                  <Car className="h-3.5 w-3.5 text-amber-300" />
                  Personal Vehicles & Fleet ({hybrid?.vehicles.length ?? 0})
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {VEHICLE_CATALOG.map((v) => {
                  const owned = hybrid?.vehicles.some((pv) => pv.kind === v.kind);
                  return (
                    <button
                      key={v.kind}
                      type="button"
                      disabled={owned}
                      onClick={() => sim && emitAction(sim.buyPlayerVehicle(v.kind))}
                      className={`rounded-lg border px-2 py-1.5 text-left text-[10.5px] font-mono ${
                        owned
                          ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                          : 'bg-white/[0.04] hover:bg-white/[0.09] border-white/[0.09] text-slate-200'
                      }`}
                    >
                      <div className="font-sans font-semibold truncate">{v.name}</div>
                      <div className="text-[9.5px] text-slate-400 tabular-nums">
                        {owned ? 'Owned · Earning daily' : `${formatWholeDollars(v.priceCents)} · +${formatWholeDollars(v.dailyIncomeCents - v.dailyUpkeepCents)}/d`}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Interactive Citizen Directory (Talk, Hire, Follow, Control) */}
          <div className="rounded-xl border border-white/[0.09] bg-[#0b1527] p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold text-white inline-flex items-center gap-1.5">
                <UserCheck className="h-4 w-4 text-sky-400" />
                Live Citizen Directory & Direct Control
              </h3>
              <input
                type="text"
                value={citizenSearch}
                onChange={(e) => setCitizenSearch(e.target.value)}
                placeholder="Filter name or job..."
                className="h-7 w-36 rounded-lg bg-slate-900 border border-white/[0.12] px-2 text-[11px] text-slate-100"
              />
            </div>
            <div className="max-h-[340px] overflow-y-auto flex flex-col gap-1.5 pr-1">
              {filteredCitizens.map((c) => {
                const rel = hybrid?.relations[c.id];
                const isFollow = followCitizenId === c.id;
                const isCtrl = controlledCitizenId === c.id;
                return (
                  <div
                    key={c.id}
                    className="rounded-lg border border-white/[0.07] bg-white/[0.03] px-2.5 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                  >
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onSelectCitizen(c.id)}
                        className="font-semibold text-white hover:text-cyan-300 text-left truncate block"
                      >
                        {c.name}
                      </button>
                      <div className="text-[10px] font-mono text-slate-400 truncate tabular-nums">
                        {CITY_OCCUPATIONS[c.occupation].shortTitle} · {formatWholeDollars(c.balanceCents ?? 0)}
                        {rel ? ` · Aff ${rel.affinity > 0 ? `+${rel.affinity}` : rel.affinity}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0 text-[10px]">
                      <button
                        type="button"
                        onClick={() => sim && emitAction(sim.interactWithCitizen(c.id, 'talk'))}
                        className="px-2 py-1 rounded bg-white/[0.07] hover:bg-sky-400/20 text-sky-200 whitespace-nowrap"
                      >
                        Talk
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          sim &&
                          emitAction(
                            sim.interactWithCitizen(
                              c.id,
                              'offer_job',
                              hybrid?.ownedBusinesses[0]?.buildingId ?? 'shop'
                            )
                          )
                        }
                        className="px-2 py-1 rounded bg-white/[0.07] hover:bg-emerald-400/20 text-emerald-200 whitespace-nowrap"
                      >
                        Hire
                      </button>
                      <button
                        type="button"
                        onClick={() => scene?.setFollowCitizen(isFollow ? null : c.id)}
                        className={`px-2 py-1 rounded whitespace-nowrap ${
                          isFollow ? 'bg-sky-400 text-slate-950 font-bold' : 'bg-white/[0.07] text-slate-200'
                        }`}
                      >
                        {isFollow ? 'Unfollow' : 'Follow'}
                      </button>
                      <button
                        type="button"
                        onClick={() => scene?.setControlledCitizen(isCtrl ? null : c.id)}
                        className={`px-2 py-1 rounded whitespace-nowrap ${
                          isCtrl ? 'bg-cyan-400 text-slate-950 font-bold' : 'bg-white/[0.07] text-cyan-200'
                        }`}
                      >
                        {isCtrl ? 'Exit' : 'Control'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 3. BUSINESS OWNERSHIP & OPERATIONS */}
      {section === 'business' && (
        <div className="flex flex-col gap-3">
          {/* Found / Acquire Commercial Venue */}
          <div className="rounded-xl border border-white/[0.09] bg-[#0b1527] p-3 flex flex-wrap items-end gap-2">
            <div className="flex-1 min-w-[170px]">
              <label className="block text-[10px] font-mono text-slate-400 uppercase mb-1">
                Target City Venue to Acquire
              </label>
              <select
                value={acquireBuildingId}
                onChange={(e) => setAcquireBuildingId(e.target.value as BuildingId)}
                className="w-full h-8 rounded-lg bg-slate-900 border border-white/[0.12] px-2 text-xs text-slate-100"
              >
                {workplaces
                  .filter((w) => !hybrid?.ownedBusinesses.some((ob) => ob.buildingId === w.id))
                  .map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} ({DISTRICT_MAP[w.districtId].shortName})
                    </option>
                  ))}
              </select>
            </div>
            <div className="flex-1 min-w-[150px]">
              <label className="block text-[10px] font-mono text-slate-400 uppercase mb-1">
                Custom Brand Name (Optional)
              </label>
              <input
                type="text"
                value={acquireName}
                onChange={(e) => setAcquireName(e.target.value)}
                placeholder="e.g. Bella Espresso..."
                className="w-full h-8 rounded-lg bg-slate-900 border border-white/[0.12] px-2 text-xs text-slate-100"
              />
            </div>
            <button
              type="button"
              onClick={() => {
                if (!sim) return;
                const res = sim.establishPlayerBusiness(acquireBuildingId, acquireName, 1200000);
                setAcquireName('');
                emitAction(res);
              }}
              className="min-h-[32px] px-3.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-bold whitespace-nowrap"
            >
              Acquire Venue ($12,000 float)
            </button>
          </div>

          {/* Owned Businesses List */}
          {(hybrid?.ownedBusinesses.length ?? 0) === 0 ? (
            <div className="rounded-xl border border-dashed border-white/[0.14] p-6 text-center text-xs text-slate-400">
              You do not own a commercial enterprise yet. Acquire a city venue above or construct a brand-new commercial building in Build & Roads.
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              {hybrid?.ownedBusinesses.map((biz) => {
                const live = citySim?.buildings.find((b) => b.id === biz.buildingId);
                const bizFin = sim?.getBusinessFinances()[biz.buildingId];
                const staffList = (citySim?.citizens ?? []).filter(
                  (c) => c.workplaceId === biz.buildingId
                );
                const candId = hireCitizenId || hireCandidates[0]?.id || '';
                const curMult = bizFin?.priceMultiplier ?? 1.0;
                const wageCents = biz.customWageCents ?? 15000;

                return (
                  <div
                    key={biz.buildingId}
                    className="rounded-xl border border-emerald-400/25 bg-[#0b1527] p-3 flex flex-col gap-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <button
                          type="button"
                          onClick={() => onTeleportBuilding(biz.buildingId)}
                          className="text-sm font-bold text-white hover:text-cyan-300 inline-flex items-center gap-1"
                        >
                          {biz.name}
                          <ArrowUpRight className="h-3.5 w-3.5 text-cyan-300" />
                        </button>
                        <div className="text-[10.5px] font-mono text-slate-400">
                          {biz.category} · {staffList.length}/{bizFin?.requiredStaff ?? 2} staff · Stock {bizFin?.inventory ?? 0}/{bizFin?.maxInventory ?? 120}
                        </div>
                      </div>
                      <div className="text-right font-mono tabular-nums">
                        <div className="text-xs font-bold text-emerald-300">
                          Treasury {formatWholeDollars(bizFin?.treasuryCents ?? live?.businessTreasuryCents ?? 0)}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          Rev {formatWholeDollars(bizFin?.dailyRevenueCents ?? live?.dailyRevenueCents ?? 0)} · Visits {bizFin?.customersServedToday ?? live?.customersServedToday ?? 0}
                        </div>
                      </div>
                    </div>

                    {/* Price & Wage Sliders */}
                    <div className="grid grid-cols-2 gap-2 text-[10.5px] font-mono">
                      <div className="rounded-lg bg-white/[0.04] p-2">
                        <div className="flex justify-between text-slate-300">
                          <span>Price</span>
                          <strong>{curMult.toFixed(2)}×</strong>
                        </div>
                        <input
                          type="range"
                          min={0.7}
                          max={2.0}
                          step={0.05}
                          value={curMult}
                          onChange={(e) => {
                            if (!sim) return;
                            sim.setBusinessPolicy(
                              biz.buildingId,
                              parseFloat(e.target.value),
                              wageCents
                            );
                            scene?.emitCityRefresh();
                          }}
                          className="w-full accent-cyan-400 mt-1"
                        />
                      </div>
                      <div className="rounded-lg bg-white/[0.04] p-2">
                        <div className="flex justify-between text-slate-300">
                          <span>Daily Wage</span>
                          <strong>{formatWholeDollars(wageCents)}</strong>
                        </div>
                        <input
                          type="range"
                          min={9000}
                          max={35000}
                          step={500}
                          value={wageCents}
                          onChange={(e) => {
                            if (!sim) return;
                            sim.setBusinessPolicy(
                              biz.buildingId,
                              curMult,
                              parseInt(e.target.value, 10)
                            );
                            scene?.emitCityRefresh();
                          }}
                          className="w-full accent-emerald-400 mt-1"
                        />
                      </div>
                    </div>

                    {/* Hire Staff Row */}
                    <div className="flex items-center gap-1.5">
                      <select
                        value={candId}
                        onChange={(e) => setHireCitizenId(e.target.value)}
                        className="flex-1 h-8 rounded-lg bg-slate-900 border border-white/[0.12] px-2 text-xs text-slate-100"
                      >
                        {hireCandidates.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name} ({c.occupation === 'unemployed' ? 'Unemployed' : CITY_OCCUPATIONS[c.occupation].shortTitle})
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={!candId}
                        onClick={() =>
                          sim &&
                          candId &&
                          emitAction(sim.hireCitizenToBusiness(candId, biz.buildingId, biz.customWageCents))
                        }
                        className="h-8 px-3 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-xs font-bold whitespace-nowrap"
                      >
                        Hire AI Citizen
                      </button>
                    </div>

                    {/* Active Roster Chips */}
                    {staffList.length > 0 && (
                      <div className="flex flex-wrap gap-1 text-[10px] font-mono">
                        {staffList.slice(0, 8).map((s) => (
                          <span
                            key={s.id}
                            className="inline-flex items-center gap-1 rounded bg-white/[0.06] border border-white/[0.08] px-2 py-0.5 text-slate-200"
                          >
                            {s.name}
                            <button
                              type="button"
                              onClick={() => sim && emitAction(sim.fireCitizenFromBusiness(s.id))}
                              className="text-rose-300 hover:text-rose-200 ml-0.5"
                              title={`Release ${s.name}`}
                            >
                              ×
                            </button>
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Operations Buttons */}
                    <div className="grid grid-cols-3 gap-1.5 text-[11px]">
                      <button
                        type="button"
                        onClick={() => sim && emitAction(sim.restockPlayerBusiness(biz.buildingId, 50))}
                        className="min-h-[30px] rounded-lg bg-white/[0.07] hover:bg-sky-400/20 text-sky-200 font-semibold whitespace-nowrap px-2"
                      >
                        Restock +50 ($43)
                      </button>
                      <button
                        type="button"
                        onClick={() => sim && emitAction(sim.expandPlayerBusiness(biz.buildingId))}
                        className="min-h-[30px] rounded-lg bg-white/[0.07] hover:bg-amber-400/20 text-amber-200 font-semibold whitespace-nowrap px-2"
                      >
                        Expand ($18k)
                      </button>
                      <button
                        type="button"
                        onClick={() => sim && emitAction(sim.withdrawBusinessDividends(biz.buildingId, 200000))}
                        className="min-h-[30px] rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-200 font-semibold whitespace-nowrap px-2"
                      >
                        Draw Dividend
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 4. CONSTRUCTION & ROADS */}
      {section === 'build' && (
        <div className="flex flex-col gap-3">
          <div className="rounded-xl border border-white/[0.09] bg-[#0b1527] p-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <label className="text-[11px] font-mono text-slate-300">Target District:</label>
              <select
                value={customBuildDistrict}
                onChange={(e) => setCustomBuildDistrict(e.target.value as DistrictId)}
                className="h-8 rounded-lg bg-slate-900 border border-white/[0.12] px-2 text-xs text-slate-100"
              >
                {DISTRICTS.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.shortName}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={customBuildName}
                onChange={(e) => setCustomBuildName(e.target.value)}
                placeholder="Optional building name..."
                className="h-8 w-44 rounded-lg bg-slate-900 border border-white/[0.12] px-2 text-xs text-slate-100"
              />
            </div>
            {placementBlueprintId && (
              <button
                type="button"
                onClick={() => scene?.setPlacementMode(null)}
                className="min-h-[30px] px-3 rounded-lg bg-amber-400 text-slate-950 text-xs font-bold whitespace-nowrap"
              >
                Cancel Map Placement
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {BLUEPRINT_CATALOG.map((bp) => (
              <div
                key={bp.id}
                className="rounded-xl border border-white/[0.08] bg-[#0b1527] p-2.5 flex flex-col justify-between gap-2"
              >
                <div>
                  <div className="flex items-center justify-between text-[10px] font-mono text-cyan-300 uppercase">
                    <span>{bp.category}</span>
                    <span>{bp.floors}F · {bp.buildDurationSec}s</span>
                  </div>
                  <div className="text-xs font-bold text-white mt-0.5">{bp.name}</div>
                  <div className="text-[10.5px] text-slate-400 leading-snug mt-0.5">{bp.description}</div>
                </div>
                <div className="flex flex-col gap-1 pt-1 border-t border-white/[0.06]">
                  <div className="flex items-center justify-between text-[10.5px] font-mono tabular-nums">
                    <span className="text-emerald-300 font-bold">{formatWholeDollars(bp.costCents)}</span>
                    <span className="text-slate-400">Upkeep {formatWholeDollars(bp.upkeepDailyCents)}/d</span>
                  </div>
                  <div className="grid grid-cols-2 gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        if (!sim) return;
                        const coords = scene?.getPlayerWorldCoords();
                        const res = sim.startConstruction(
                          bp.id,
                          coords?.districtId ?? customBuildDistrict,
                          coords?.x,
                          coords?.z,
                          customBuildName || undefined
                        );
                        setCustomBuildName('');
                        emitAction(res);
                      }}
                      className="min-h-[28px] rounded bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-[10.5px] font-bold whitespace-nowrap px-1.5"
                    >
                      Build Near Me
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        scene?.setPlacementMode(bp.id, customBuildDistrict);
                        onStatusToast(`Click directly on the 3D ground to place ${bp.name}!`);
                      }}
                      className="min-h-[28px] rounded bg-cyan-500/20 hover:bg-cyan-400/35 border border-cyan-400/35 text-cyan-200 text-[10.5px] font-semibold whitespace-nowrap px-1.5"
                    >
                      Click 3D Plot
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Road Network Builder */}
          <div className="rounded-xl border border-white/[0.09] bg-[#0b1527] p-3 flex flex-col gap-2">
            <div className="text-xs font-bold text-white inline-flex items-center gap-1.5">
              <Route className="h-4 w-4 text-amber-300" />
              Road & Pathway Construction (Extends AI Citizen Pathfinding)
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              <input
                type="text"
                value={roadName}
                onChange={(e) => setRoadName(e.target.value)}
                placeholder="Street name..."
                className="h-8 rounded-lg bg-slate-900 border border-white/[0.12] px-2 text-xs text-slate-100"
              />
              <select
                value={roadKind}
                onChange={(e) => setRoadKind(e.target.value as CustomRoadRecord['kind'])}
                className="h-8 rounded-lg bg-slate-900 border border-white/[0.12] px-2 text-xs text-slate-100"
              >
                <option value="street">2-Lane Street</option>
                <option value="avenue">Wide Avenue</option>
                <option value="pedestrian_path">Cobble Walkway</option>
              </select>
              <select
                value={roadDir}
                onChange={(e) => setRoadDir(e.target.value as 'east' | 'west' | 'north' | 'south')}
                className="h-8 rounded-lg bg-slate-900 border border-white/[0.12] px-2 text-xs text-slate-100"
              >
                <option value="east">Head East (+X)</option>
                <option value="west">Head West (-X)</option>
                <option value="north">Head North (+Z)</option>
                <option value="south">Head South (-Z)</option>
              </select>
              <input
                type="number"
                min={8}
                max={90}
                value={roadLength}
                onChange={(e) => setRoadLength(Math.max(8, Math.min(90, Number(e.target.value) || 20)))}
                className="h-8 rounded-lg bg-slate-900 border border-white/[0.12] px-2 text-xs font-mono text-slate-100"
              />
              <button
                type="button"
                onClick={() => {
                  if (!sim) return;
                  const c = scene?.getPlayerWorldCoords() ?? { x: 0, z: 24 };
                  const dx = roadDir === 'east' ? roadLength : roadDir === 'west' ? -roadLength : 0;
                  const dz = roadDir === 'north' ? roadLength : roadDir === 'south' ? -roadLength : 0;
                  emitAction(sim.placeCustomRoad(roadName, c.x, c.z, c.x + dx, c.z + dz, roadKind));
                }}
                className="h-8 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold whitespace-nowrap px-3"
              >
                Build Road Here
              </button>
            </div>
          </div>

          {/* Active & Completed Custom Structures */}
          {((hybrid?.customBuildings.length ?? 0) > 0 || (hybrid?.customRoads.length ?? 0) > 0) && (
            <div className="rounded-xl border border-white/[0.09] bg-[#0b1527] p-3 flex flex-col gap-2">
              <div className="text-xs font-bold text-white">
                Constructed Projects ({hybrid?.customBuildings.length ?? 0} buildings · {hybrid?.customRoads.length ?? 0} roads)
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5 text-[11px]">
                {hybrid?.customBuildings.map((cb) => (
                  <div
                    key={cb.id}
                    className="rounded-lg bg-white/[0.04] border border-white/[0.08] px-2.5 py-2 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onTeleportBuilding(cb.id)}
                        className="font-semibold text-white hover:text-cyan-300 truncate block"
                      >
                        {cb.name} (Lv {cb.upgradedLevel} · {cb.floors}F)
                      </button>
                      <div className="text-[10px] font-mono text-slate-400 tabular-nums">
                        {cb.status === 'under_construction'
                          ? `Building ${Math.round(cb.buildProgress * 100)}%`
                          : `${DISTRICT_MAP[cb.districtId].shortName} · (${cb.x.toFixed(0)}, ${cb.z.toFixed(0)})`}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0 text-[10px]">
                      {cb.status === 'under_construction' && isDevCheatsUnlocked && (
                        <button
                          type="button"
                          onClick={() => {
                            if (!sim) return;
                            sim.completeConstructionNow(cb.id);
                            scene?.emitCityRefresh();
                            onPersistNow();
                          }}
                          className="px-2 py-1 rounded bg-emerald-400 text-slate-950 font-bold whitespace-nowrap"
                        >
                          Finish
                        </button>
                      )}
                      {cb.status === 'active' && cb.upgradedLevel < 5 && (
                        <button
                          type="button"
                          onClick={() => sim && emitAction(sim.upgradeCustomBuilding(cb.id))}
                          className="px-2 py-1 rounded bg-sky-500/20 hover:bg-sky-500/35 text-sky-200 whitespace-nowrap"
                        >
                          Upgrade
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => sim && emitAction(sim.demolishCustomBuilding(cb.id))}
                        className="px-2 py-1 rounded bg-rose-500/20 hover:bg-rose-500/35 text-rose-200 whitespace-nowrap"
                      >
                        Demolish
                      </button>
                    </div>
                  </div>
                ))}
                {hybrid?.customRoads.map((rd) => (
                  <div
                    key={rd.id}
                    className="rounded-lg bg-white/[0.04] border border-white/[0.08] px-2.5 py-2 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="font-semibold text-amber-200 truncate">{rd.name}</div>
                      <div className="text-[10px] font-mono text-slate-400">
                        {rd.kind} · ({rd.x1.toFixed(0)},{rd.z1.toFixed(0)}) → ({rd.x2.toFixed(0)},{rd.z2.toFixed(0)})
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (!sim) return;
                        sim.removeCustomRoad(rd.id);
                        scene?.emitCityRefresh();
                        onPersistNow();
                      }}
                      className="px-2 py-1 rounded bg-rose-500/20 text-rose-200 text-[10px] shrink-0"
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 5. REAL ESTATE, INVESTMENTS & BANKING */}
      {section === 'finance' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {/* Property Deeds & Equity Investments */}
          <div className="rounded-xl border border-white/[0.09] bg-[#0b1527] p-3 flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-white inline-flex items-center gap-1.5">
                  <Home className="h-4 w-4 text-amber-300" />
                  Real Estate Portfolio ({hybrid?.ownedPropertyIds.length ?? 0} Deeds)
                </h3>
                <span className="text-[10.5px] font-mono text-emerald-300 tabular-nums">
                  Rent today: +{formatWholeDollars(hybrid?.totalDailyRentIncomeCents ?? 0)}
                </span>
              </div>
              <div className="flex gap-1.5">
                <select
                  value={buyPropertyId}
                  onChange={(e) => setBuyPropertyId(e.target.value as BuildingId)}
                  className="flex-1 h-8 rounded-lg bg-slate-900 border border-white/[0.12] px-2 text-xs text-slate-100"
                >
                  {purchasableProperties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} — {formatWholeDollars(getPropertyMarketPriceCents(p))}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => sim && emitAction(sim.buyProperty(buyPropertyId))}
                  className="h-8 px-3 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-bold whitespace-nowrap"
                >
                  Buy Deed
                </button>
              </div>
              {(hybrid?.ownedPropertyIds.length ?? 0) > 0 && (
                <div className="flex flex-wrap gap-1 text-[10px] font-mono">
                  {hybrid?.ownedPropertyIds.map((pid) => {
                    const def = getBuildingDef(pid);
                    return (
                      <span
                        key={pid}
                        className="inline-flex items-center gap-1 rounded bg-white/[0.06] border border-white/[0.09] px-2 py-0.5 text-slate-200"
                      >
                        {def.shortLabel}
                        <button
                          type="button"
                          onClick={() => sim && emitAction(sim.sellProperty(pid))}
                          className="text-amber-300 hover:text-amber-200 ml-1"
                          title="Sell deed (95%)"
                        >
                          Sell
                        </button>
                      </span>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="border-t border-white/[0.08] pt-2.5 flex flex-col gap-1.5">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-white inline-flex items-center gap-1.5">
                  <TrendingUp className="h-4 w-4 text-cyan-300" />
                  Business Equity Investments ({hybrid?.investments.length ?? 0})
                </h3>
              </div>
              <div className="flex gap-1.5">
                <select
                  value={investBuildingId}
                  onChange={(e) => setInvestBuildingId(e.target.value as BuildingId)}
                  className="flex-1 h-8 rounded-lg bg-slate-900 border border-white/[0.12] px-2 text-xs text-slate-100"
                >
                  {workplaces.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => sim && emitAction(sim.investInBusiness(investBuildingId, 500000))}
                  className="h-8 px-3 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-xs font-bold whitespace-nowrap"
                >
                  Invest $5,000
                </button>
              </div>
              {hybrid?.investments.map((inv) => (
                <div
                  key={inv.buildingId}
                  className="rounded-lg bg-white/[0.04] px-2.5 py-1.5 flex items-center justify-between text-[10.5px] font-mono"
                >
                  <span>
                    <strong className="text-white font-sans">{inv.buildingName}</strong> · {(inv.equityShare * 100).toFixed(1)}% · Div +{formatWholeDollars(inv.dividendsEarnedCents)}
                  </span>
                  <button
                    type="button"
                    onClick={() => sim && emitAction(sim.liquidateInvestment(inv.buildingId))}
                    className="text-rose-300 hover:text-rose-200 font-semibold"
                  >
                    Liquidate
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Bank Savings, Loans & Personal Ledger */}
          <div className="rounded-xl border border-white/[0.09] bg-[#0b1527] p-3 flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-white inline-flex items-center gap-1.5">
                <Landmark className="h-4 w-4 text-sky-400" />
                City Bank & Credit (0.4%/day Savings)
              </h3>
              <span className="text-[10px] font-mono text-slate-400 tabular-nums">
                Bank Vault: {formatWholeDollars(hybrid?.bankReserveCents ?? 0)}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1.5 text-[10.5px]">
              <button
                type="button"
                onClick={() => sim && emitAction(sim.depositSavings(250000))}
                className="min-h-[30px] rounded bg-sky-500/20 hover:bg-sky-500/35 text-sky-200 font-semibold whitespace-nowrap px-1.5"
              >
                Save $2.5k
              </button>
              <button
                type="button"
                onClick={() => sim && emitAction(sim.withdrawSavings(250000))}
                className="min-h-[30px] rounded bg-white/[0.07] hover:bg-white/[0.14] text-slate-200 font-semibold whitespace-nowrap px-1.5"
              >
                Withdraw $2.5k
              </button>
              <button
                type="button"
                onClick={() => sim && emitAction(sim.takeBankLoan(1000000))}
                className="min-h-[30px] rounded bg-amber-500/20 hover:bg-amber-500/35 text-amber-200 font-semibold whitespace-nowrap px-1.5"
              >
                Borrow $10k
              </button>
              <button
                type="button"
                onClick={() => sim && emitAction(sim.takeBankLoan(5000000))}
                className="min-h-[30px] rounded bg-amber-500/20 hover:bg-amber-500/35 text-amber-200 font-semibold whitespace-nowrap px-1.5"
              >
                Borrow $50k
              </button>
            </div>

            {hybrid?.loans.map((l) => (
              <div
                key={l.id}
                className="rounded-lg bg-rose-500/[0.07] border border-rose-400/25 px-2.5 py-1.5 flex items-center justify-between text-[10.5px] font-mono tabular-nums"
              >
                <span>
                  Loan owed: <strong className="text-rose-300">{formatWholeDollars(l.remainingCents)}</strong> ({formatWholeDollars(l.dailyPaymentCents)}/d)
                </span>
                <button
                  type="button"
                  onClick={() => sim && emitAction(sim.repayBankLoan(l.id, l.remainingCents))}
                  className="px-2 py-0.5 rounded bg-emerald-400 text-slate-950 font-bold text-[10px]"
                >
                  Pay Off
                </button>
              </div>
            ))}

            <div className="border-t border-white/[0.08] pt-2">
              <div className="text-[10.5px] font-mono text-slate-400 uppercase mb-1">
                Recent Player Transactions
              </div>
              <div className="max-h-[175px] overflow-y-auto flex flex-col gap-1 text-[10.5px] font-mono">
                {(hybrid?.financeHistory.length ?? 0) === 0 ? (
                  <div className="text-slate-500">No hybrid transactions recorded yet.</div>
                ) : (
                  hybrid?.financeHistory.slice(0, 14).map((e) => (
                    <div
                      key={e.id}
                      className="flex items-center justify-between gap-2 border-b border-white/[0.05] pb-0.5"
                    >
                      <span className="truncate text-slate-200">
                        D{e.day} · {e.description}
                      </span>
                      <span
                        className={`tabular-nums shrink-0 font-bold ${
                          e.amountCents >= 0 ? 'text-emerald-300' : 'text-rose-300'
                        }`}
                      >
                        {formatSignedDollars(e.amountCents)}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 6. MAYOR POLICY & SANDBOX CONTROLS */}
      {section === 'mayor' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {/* Sandbox & Simulation Tuning */}
          <div className="rounded-xl border border-white/[0.09] bg-[#0b1527] p-3 flex flex-col gap-2.5">
            <h3 className="text-xs font-bold text-white inline-flex items-center gap-1.5">
              <Sliders className="h-4 w-4 text-cyan-400" />
              Realism & Hybrid Simulation Settings
            </h3>

            <div className="grid grid-cols-3 gap-1.5">
              {(['realistic', 'relaxed', 'sandbox'] as RealismPreset[]).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    if (!sim) return;
                    sim.updateSandboxConfig({ realismPreset: preset });
                    scene?.emitCityRefresh();
                    onPersistNow();
                    onStatusToast(`Realism preset set to ${preset}.`);
                  }}
                  className={`min-h-[30px] rounded-lg text-xs font-semibold capitalize border ${
                    sandbox?.realismPreset === preset
                      ? 'bg-cyan-400 text-slate-950 border-cyan-300'
                      : 'bg-white/[0.05] text-slate-200 border-white/[0.09]'
                  }`}
                >
                  {preset}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-slate-300">Simulation Speed</span>
              <div className="flex gap-1">
                {([0, 1, 5, 20, 50] as SimSpeed[]).map((spd) => (
                  <button
                    key={spd}
                    type="button"
                    onClick={() => onSetSimSpeed(spd)}
                    className={`px-2 py-1 rounded text-[11px] font-mono font-bold ${
                      citySim?.speed === spd
                        ? 'bg-sky-400 text-slate-950'
                        : 'bg-white/[0.07] text-slate-200'
                    }`}
                  >
                    {spd === 0 ? 'Pause' : `${spd}×`}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center justify-between text-xs text-slate-200 cursor-pointer">
              <span>Autonomous AI City Development</span>
              <input
                type="checkbox"
                checked={Boolean(sandbox?.autonomousDevelopmentEnabled)}
                onChange={(e) => {
                  sim?.updateSandboxConfig({ autonomousDevelopmentEnabled: e.target.checked });
                  scene?.emitCityRefresh();
                  onPersistNow();
                }}
                className="accent-cyan-400 h-4 w-4"
              />
            </label>

            <label className="flex flex-col gap-1 text-[11px] font-mono text-slate-300">
              <span className="flex justify-between">
                <span>Population Growth Multiplier</span>
                <strong className="text-cyan-300">{(sandbox?.populationGrowthRate ?? 1).toFixed(1)}×</strong>
              </span>
              <input
                type="range"
                min={0.5}
                max={3.0}
                step={0.5}
                value={sandbox?.populationGrowthRate ?? 1}
                onChange={(e) => {
                  sim?.updateSandboxConfig({ populationGrowthRate: parseFloat(e.target.value) });
                  scene?.emitCityRefresh();
                }}
                className="accent-cyan-400"
              />
            </label>

            {/* Explicitly Gated Developer / Sandbox Cheats */}
            <div className="border-t border-white/[0.08] pt-2.5 flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-amber-300 uppercase font-mono">
                  Sandbox / Developer Cheats {isDevCheatsUnlocked ? '· Unlocked' : '· Locked in Authentic Mode'}
                </span>
              </div>
              {!isDevCheatsUnlocked ? (
                <p className="text-[11px] text-slate-400">
                  Switch to <strong className="text-white">Developer / Sandbox Mode</strong> or select <strong className="text-white">Sandbox</strong> preset above to enable cheat overrides.
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      sim?.updateSandboxConfig({ unlimitedFunds: !sandbox?.unlimitedFunds })
                    }
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border ${
                      sandbox?.unlimitedFunds
                        ? 'bg-amber-400 text-slate-950 border-amber-300'
                        : 'bg-white/[0.06] text-slate-200 border-white/[0.1]'
                    }`}
                  >
                    Unlimited Funds: {sandbox?.unlimitedFunds ? 'ON' : 'OFF'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      sim?.updateSandboxConfig({ instantConstruction: !sandbox?.instantConstruction })
                    }
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border ${
                      sandbox?.instantConstruction
                        ? 'bg-amber-400 text-slate-950 border-amber-300'
                        : 'bg-white/[0.06] text-slate-200 border-white/[0.1]'
                    }`}
                  >
                    Instant Build: {sandbox?.instantConstruction ? 'ON' : 'OFF'}
                  </button>
                  <button
                    type="button"
                    onClick={() => sim && emitAction(sim.grantDeveloperCash(10000000))}
                    className="px-2.5 py-1.5 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-xs font-bold"
                  >
                    + $100,000 Dev Grant
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Mayor Policy Panel */}
          <div className="rounded-xl border border-white/[0.09] bg-[#0b1527] p-3 flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-white inline-flex items-center gap-1.5">
                <Crown className="h-4 w-4 text-fuchsia-400" />
                Municipal Policy & Mayor Controls
              </h3>
              <button
                type="button"
                onClick={onOpenAdmin}
                className="text-[11px] font-semibold text-fuchsia-300 hover:text-fuchsia-200 underline"
              >
                Open Full Admin Panel
              </button>
            </div>

            {!isMayorOrAdmin ? (
              <div className="rounded-lg bg-white/[0.04] border border-white/[0.08] p-3 text-xs text-slate-300">
                Switch to <strong className="text-white">Mayor Mode</strong> or <strong className="text-white">City Administrator</strong> under the Roles tab to enact live tax rates and civic festivals directly here.
              </div>
            ) : (
              society && (
                <div className="flex flex-col gap-2 text-[11px] font-mono">
                  <label className="flex flex-col gap-0.5">
                    <span className="flex justify-between text-slate-300">
                      <span>Income Tax Rate</span>
                      <strong>{Math.round(society.government.incomeTaxRate * 100)}%</strong>
                    </span>
                    <input
                      type="range"
                      min={0.04}
                      max={0.28}
                      step={0.01}
                      value={society.government.incomeTaxRate}
                      onChange={(e) => {
                        sim?.adminUpdateTaxRates({ incomeTaxRate: parseFloat(e.target.value) });
                        scene?.emitCityRefresh();
                      }}
                      className="accent-fuchsia-400"
                    />
                  </label>
                  <label className="flex flex-col gap-0.5">
                    <span className="flex justify-between text-slate-300">
                      <span>Sales Tax Rate</span>
                      <strong>{Math.round(society.government.salesTaxRate * 100)}%</strong>
                    </span>
                    <input
                      type="range"
                      min={0.02}
                      max={0.18}
                      step={0.01}
                      value={society.government.salesTaxRate}
                      onChange={(e) => {
                        sim?.adminUpdateTaxRates({ salesTaxRate: parseFloat(e.target.value) });
                        scene?.emitCityRefresh();
                      }}
                      className="accent-fuchsia-400"
                    />
                  </label>
                  <label className="flex flex-col gap-0.5">
                    <span className="flex justify-between text-slate-300">
                      <span>Corporate Tax Rate</span>
                      <strong>{Math.round(society.government.businessTaxRate * 100)}%</strong>
                    </span>
                    <input
                      type="range"
                      min={0.05}
                      max={0.32}
                      step={0.01}
                      value={society.government.businessTaxRate}
                      onChange={(e) => {
                        sim?.adminUpdateTaxRates({ businessTaxRate: parseFloat(e.target.value) });
                        scene?.emitCityRefresh();
                      }}
                      className="accent-fuchsia-400"
                    />
                  </label>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        sim?.adminForceCityEvent(0);
                        scene?.emitCityRefresh();
                        onStatusToast('Mayor triggered Economic Boom City Festival!');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-fuchsia-500/25 hover:bg-fuchsia-500/40 border border-fuchsia-400/35 text-fuchsia-100 text-xs font-semibold font-sans"
                    >
                      Trigger City Festival
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        sim?.adminForceCityEvent(2);
                        scene?.emitCityRefresh();
                        onStatusToast('Mayor enacted Small Business Relief Initiative!');
                      }}
                      className="px-3 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/35 text-emerald-100 text-xs font-semibold font-sans"
                    >
                      Sponsor Jobs Boom
                    </button>
                  </div>
                </div>
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
}
