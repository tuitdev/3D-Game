import { useMemo, useState } from 'react';
import {
  Briefcase,
  Building2,
  Clock,
  Coins,
  Compass,
  DoorOpen,
  Home,
  MapPin,
  Package,
  Search,
  ShieldCheck,
  Sparkles,
  Store,
  Users,
} from 'lucide-react';
import {
  CITY_BUILDINGS,
  CITY_OCCUPATIONS,
  DISTRICTS,
  formatScheduleLabel,
  getBuildingDef,
} from '../data/citySimulation';
import { HOME_INTERIOR_LIST } from '../data/homeInteriors';
import {
  CAPSULE_CASH_COST_CENTS,
  CAPSULE_GEM_COST,
  CITY_PLACES,
  WHOLESALE_FULL_COST_CENTS,
  formatCurrency,
} from '../data/inventory';
import { formatWholeDollars } from '../data/economyConfig';
import {
  BuildingId,
  CityPlaceId,
  CitySimSnapshot,
  DistrictId,
  PersistedShopState,
  SimSpeed,
} from '../types/vending';

interface DockCityProps {
  state: PersistedShopState;
  currentPlace: CityPlaceId;
  currentDistrictId?: DistrictId;
  nowMs: number;
  citySim?: CitySimSnapshot;
  onVisitPlace: (placeId: CityPlaceId) => void;
  onTeleportDistrict: (districtId: DistrictId) => void;
  onTeleportBuilding: (buildingId: BuildingId) => void;
  onEnterBuilding: (buildingId: BuildingId) => void;
  onBuyKiosk: (placeId: CityPlaceId) => void;
  onCollectCityIncome: () => void;
  onWholesaleRestock: () => void;
  onFountainWish: () => void;
  onCafePromo: () => void;
  onSpinCapsule: (useGems: boolean) => void;
  onSetSimSpeed: (speed: SimSpeed) => void;
  onTogglePlayerShop24h: (alwaysOpen: boolean) => void;
  onEnterHome: (homeId: BuildingId) => void;
  currentHomeId?: BuildingId | null;
  onSelectCitizen?: (citizenId: string) => void;
  onOpenAdmin?: () => void;
}

type CitySubTab = 'places' | 'districts' | 'homes' | 'schedules' | 'citizens';

export function DockCity({
  state,
  currentPlace,
  currentDistrictId = 'commercial',
  nowMs,
  citySim,
  onVisitPlace,
  onTeleportDistrict,
  onTeleportBuilding,
  onEnterBuilding,
  onBuyKiosk,
  onCollectCityIncome,
  onWholesaleRestock,
  onFountainWish,
  onCafePromo,
  onSpinCapsule,
  onSetSimSpeed,
  onTogglePlayerShop24h,
  onEnterHome,
  currentHomeId,
  onSelectCitizen,
  onOpenAdmin,
}: DockCityProps) {
  const [subTab, setSubTab] = useState<CitySubTab>('places');
  const [selectedDistrict, setSelectedDistrict] = useState<DistrictId>(currentDistrictId);
  const [buildingSearch, setBuildingSearch] = useState('');
  const [citizenFilter, setCitizenFilter] = useState<'all' | 'working' | 'home' | 'visitors' | 'transit'>('all');
  const [citizenSearch, setCitizenSearch] = useState('');

  const fountainSec = Math.ceil(Math.max(0, state.fountainReadyAt - nowMs) / 1000);
  const cafeSec = Math.ceil(Math.max(0, state.cafeAdReadyAt - nowMs) / 1000);
  const capsuleSec = Math.ceil(Math.max(0, state.capsuleReadyAt - nowMs) / 1000);
  const ownedCount = state.ownedKiosks.length;

  const pop = citySim?.population;

  const liveOpenMap = useMemo(() => {
    const m = new Map<string, { isOpen: boolean; assignedStaffCount: number; workingStaffCount: number }>();
    citySim?.buildings.forEach((b) => m.set(b.id, b));
    return m;
  }, [citySim]);

  const nonHomeBuildings = useMemo(() => CITY_BUILDINGS.filter((b) => b.kind !== 'home'), []);
  const residentialBuildings = useMemo(() => CITY_BUILDINGS.filter((b) => b.kind === 'home'), []);

  const openShopsCount = useMemo(
    () => nonHomeBuildings.filter((b) => b.is24h || liveOpenMap.get(b.id)?.isOpen).length,
    [nonHomeBuildings, liveOpenMap]
  );

  const districtBuildings = useMemo(() => {
    const q = buildingSearch.trim().toLowerCase();
    return CITY_BUILDINGS.filter((b) => {
      if (b.districtId !== selectedDistrict) return false;
      if (!q) return true;
      return b.name.toLowerCase().includes(q) || b.shortLabel.toLowerCase().includes(q) || b.style.toLowerCase().includes(q);
    });
  }, [selectedDistrict, buildingSearch]);

  const filteredCitizens = useMemo(() => {
    const q = citizenSearch.trim().toLowerCase();
    return (citySim?.citizens ?? []).filter((c) => {
      if (citizenFilter === 'working' && !(c.state === 'working' || c.state === 'patrolling' || c.state === 'commuting_to_work')) {
        return false;
      }
      if (citizenFilter === 'home' && !(c.state === 'at_home' || c.state === 'sleeping' || c.state === 'returning_home')) {
        return false;
      }
      if (citizenFilter === 'visitors' && !c.isVisitor) return false;
      if (citizenFilter === 'transit' && !(c.state === 'arriving_city' || c.state === 'leaving_city' || c.isAlien)) {
        return false;
      }
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.activityLabel.toLowerCase().includes(q) ||
        CITY_OCCUPATIONS[c.occupation].title.toLowerCase().includes(q)
      );
    });
  }, [citySim, citizenFilter, citizenSearch]);

  return (
    <div className="flex flex-col gap-3">
      {/* Live Simulation Clock, Speed Controls & Population Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/[0.07]">
        <div className="flex flex-wrap items-center gap-2">
          <h3
            className="text-sm font-semibold text-slate-100 inline-flex items-center gap-1.5"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            <Building2 className="h-4 w-4 text-sky-400" aria-hidden="true" />
            CoinDrop Metropolis
          </h3>
          {citySim && (
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/[0.06] border border-white/[0.1] px-2 py-0.5 text-[11px] font-mono tabular-nums text-sky-200">
              <Clock className="h-3 w-3 text-sky-400" aria-hidden="true" />
              Day {citySim.day} · {citySim.timeLabel}
            </span>
          )}
          {citySim && (
            <div className="flex items-center gap-0.5 rounded-lg bg-white/[0.05] border border-white/[0.08] p-0.5">
              {([0, 1, 2, 4, 5, 10, 50] as SimSpeed[]).map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => onSetSimSpeed(spd)}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold ${
                    citySim.speed === spd ? 'bg-sky-400 text-slate-950' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {spd === 0 ? 'Pause' : `${spd}×`}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {onOpenAdmin && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="min-h-[32px] inline-flex items-center gap-1 px-2.5 rounded-lg text-[10.5px] font-mono font-semibold border border-fuchsia-400/45 bg-fuchsia-500/15 hover:bg-fuchsia-500/25 text-fuchsia-200 whitespace-nowrap"
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Admin
            </button>
          )}
          {citySim && (
            <button
              type="button"
              onClick={() => onTogglePlayerShop24h(!citySim.playerShopAlwaysOpen)}
              className={`min-h-[32px] px-2.5 rounded-lg text-[10.5px] font-mono font-semibold border whitespace-nowrap ${
                citySim.playerShopAlwaysOpen
                  ? 'bg-emerald-400/20 border-emerald-400/50 text-emerald-200'
                  : 'bg-white/[0.06] border-white/[0.12] text-slate-200 hover:bg-white/[0.1]'
              }`}
            >
              Shop: {citySim.playerShopAlwaysOpen ? '24/7 ON' : 'Auto 07–23'}
            </button>
          )}
          <button
            type="button"
            disabled={state.cityIncomeBankCents <= 0}
            onClick={onCollectCityIncome}
            className={`min-h-[32px] inline-flex items-center gap-1.5 px-2.5 rounded-lg text-xs font-semibold font-mono tabular-nums whitespace-nowrap ${
              state.cityIncomeBankCents > 0
                ? 'bg-emerald-400 hover:bg-emerald-300 text-slate-950'
                : 'bg-white/[0.06] text-slate-500 cursor-not-allowed'
            }`}
          >
            <Coins className="h-3.5 w-3.5" aria-hidden="true" />
            {formatCurrency(state.cityIncomeBankCents)}
          </button>
        </div>
      </div>

      {/* Live Dynamic Population Stats Strip */}
      {pop && (
        <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
          <div className="rounded-lg bg-white/[0.04] border border-white/[0.07] px-2 py-1.5 text-center">
            <div className="text-[9.5px] uppercase tracking-wider text-slate-400">Population</div>
            <div className="text-sm font-mono font-bold text-slate-100 tabular-nums">
              {pop.currentPopulation}
            </div>
            <div className="text-[9px] font-mono text-slate-400">
              {pop.permanentResidents} res · {pop.visitorsCount} vis
            </div>
          </div>
          <div className="rounded-lg bg-white/[0.04] border border-white/[0.07] px-2 py-1.5 text-center">
            <div className="text-[9.5px] uppercase tracking-wider text-slate-400">Out in City</div>
            <div className="text-sm font-mono font-bold text-sky-300 tabular-nums">{pop.insideCityCount}</div>
            <div className="text-[9px] font-mono text-slate-400">{pop.atWorkCount} working</div>
          </div>
          <div className="rounded-lg bg-white/[0.04] border border-white/[0.07] px-2 py-1.5 text-center">
            <div className="text-[9.5px] uppercase tracking-wider text-slate-400">At Home</div>
            <div className="text-sm font-mono font-bold text-amber-300 tabular-nums">{pop.atHomeCount}</div>
            <div className="text-[9px] font-mono text-slate-400">{pop.shoppingCount} shopping</div>
          </div>
          <div className="rounded-lg bg-white/[0.04] border border-white/[0.07] px-2 py-1.5 text-center">
            <div className="text-[9.5px] uppercase tracking-wider text-slate-400">Arrived</div>
            <div className="text-sm font-mono font-bold text-emerald-400 tabular-nums">+{pop.arrivedTotal}</div>
            <div className="text-[9px] font-mono text-slate-400">{pop.aliensActive} aliens</div>
          </div>
          <div className="rounded-lg bg-white/[0.04] border border-white/[0.07] px-2 py-1.5 text-center">
            <div className="text-[9.5px] uppercase tracking-wider text-slate-400">Left City</div>
            <div className="text-sm font-mono font-bold text-rose-400 tabular-nums">-{pop.departedTotal}</div>
            <div className="text-[9px] font-mono text-slate-400">{pop.travelingCount} transit</div>
          </div>
          <div className="rounded-lg bg-white/[0.04] border border-white/[0.07] px-2 py-1.5 text-center">
            <div className="text-[9.5px] uppercase tracking-wider text-slate-400">Open Sites</div>
            <div className="text-sm font-mono font-bold text-fuchsia-300 tabular-nums">
              {openShopsCount}/{nonHomeBuildings.length}
            </div>
            <div className="text-[9px] font-mono text-slate-400">{CITY_BUILDINGS.length} total</div>
          </div>
        </div>
      )}

      {/* Sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-white/[0.04] p-0.5 border border-white/[0.07]">
          {(
            [
              { id: 'places', label: `Places (${ownedCount}/4)`, icon: MapPin },
              { id: 'districts', label: `Districts (${DISTRICTS.length} · ${CITY_BUILDINGS.length})`, icon: Compass },
              { id: 'homes', label: `Homes (${residentialBuildings.length})`, icon: Home },
              { id: 'schedules', label: 'Hours & Shops', icon: Clock },
              { id: 'citizens', label: `Citizens (${pop?.currentPopulation ?? 0})`, icon: Users },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold ${
                  subTab === t.id ? 'bg-fuchsia-400 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                <Icon className="h-3 w-3" aria-hidden="true" />
                {t.label}
              </button>
            );
          })}
        </div>

        {citySim && citySim.recentEvents.length > 0 && (
          <span className="text-[10.5px] font-mono text-slate-400 truncate max-w-[340px]">
            {citySim.recentEvents[0].timeLabel} · {citySim.recentEvents[0].text}
          </span>
        )}
      </div>

      {/* 1. Core Places & Kiosks */}
      {subTab === 'places' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
          {CITY_PLACES.map((place) => {
            const isHere = currentPlace === place.id;
            const hasKiosk = state.ownedKiosks.includes(place.id);
            const canBuyKiosk =
              place.kioskCostCents !== undefined && !hasKiosk && state.cashCents >= place.kioskCostCents;
            const bLive = liveOpenMap.get(place.id);

            return (
              <div
                key={place.id}
                className={`rounded-xl border p-2.5 flex flex-col justify-between gap-2 ${
                  isHere ? 'bg-sky-400/12 border-sky-400/60' : 'bg-white/[0.04] border-white/[0.08]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-semibold text-slate-100 inline-flex items-center gap-1.5 truncate">
                      <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: place.accentHex }} />
                      {place.shortLabel}
                    </span>
                    {bLive ? (
                      <span
                        className={`text-[9.5px] font-mono font-bold ${
                          bLive.isOpen ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {bLive.isOpen ? 'OPEN' : 'CLOSED'}
                      </span>
                    ) : isHere ? (
                      <span className="text-[10px] font-mono text-sky-300">Here</span>
                    ) : null}
                  </div>
                  <p className="text-[10.5px] text-slate-400 mt-0.5 leading-snug">{place.description}</p>
                </div>

                <div className="flex flex-col gap-1">
                  <button
                    type="button"
                    onClick={() => onVisitPlace(place.id)}
                    className="min-h-[28px] inline-flex items-center justify-center gap-1 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-[11px] font-semibold text-slate-100"
                  >
                    <MapPin className="h-3 w-3" aria-hidden="true" />
                    {isHere ? 'Recenter' : 'Visit'}
                  </button>

                  {place.id === 'plaza' && (
                    <button
                      type="button"
                      disabled={fountainSec > 0}
                      onClick={onFountainWish}
                      className="min-h-[28px] inline-flex items-center justify-center gap-1 rounded-lg bg-emerald-400/20 hover:bg-emerald-400/30 disabled:opacity-40 text-[11px] font-semibold text-emerald-200 font-mono"
                    >
                      <Sparkles className="h-3 w-3" aria-hidden="true" />
                      {fountainSec > 0 ? `Wish ${fountainSec}s` : 'Wish +$1/◆'}
                    </button>
                  )}

                  {place.id === 'market' && (
                    <button
                      type="button"
                      disabled={state.cashCents < WHOLESALE_FULL_COST_CENTS}
                      onClick={onWholesaleRestock}
                      className="min-h-[28px] inline-flex items-center justify-center gap-1 rounded-lg bg-amber-400/20 hover:bg-amber-400/30 disabled:opacity-40 text-[11px] font-semibold text-amber-200 font-mono"
                    >
                      <Package className="h-3 w-3" aria-hidden="true" />
                      Bulk {formatCurrency(WHOLESALE_FULL_COST_CENTS)}
                    </button>
                  )}

                  {place.id === 'arcade' &&
                    (capsuleSec > 0 ? (
                      <button
                        type="button"
                        disabled
                        className="min-h-[28px] rounded-lg bg-violet-400/15 opacity-60 text-[11px] font-semibold text-violet-200 font-mono cursor-not-allowed"
                      >
                        Capsule {capsuleSec}s
                      </button>
                    ) : (
                      <div className="grid grid-cols-2 gap-1">
                        <button
                          type="button"
                          disabled={state.cashCents < CAPSULE_CASH_COST_CENTS}
                          onClick={() => onSpinCapsule(false)}
                          className="min-h-[28px] rounded-lg bg-violet-400/25 hover:bg-violet-400/35 disabled:opacity-35 text-[10.5px] font-semibold text-violet-200 font-mono"
                        >
                          {formatCurrency(CAPSULE_CASH_COST_CENTS)}
                        </button>
                        <button
                          type="button"
                          disabled={state.gems < CAPSULE_GEM_COST}
                          onClick={() => onSpinCapsule(true)}
                          className="min-h-[28px] rounded-lg bg-fuchsia-400/25 hover:bg-fuchsia-400/35 disabled:opacity-35 text-[10.5px] font-semibold text-fuchsia-200 font-mono"
                        >
                          {CAPSULE_GEM_COST}◆
                        </button>
                      </div>
                    ))}

                  {place.id === 'cafe' && (
                    <button
                      type="button"
                      disabled={cafeSec > 0 || state.cashCents < 150}
                      onClick={onCafePromo}
                      className="min-h-[28px] rounded-lg bg-rose-400/25 hover:bg-rose-400/35 disabled:opacity-40 text-[11px] font-semibold text-rose-200 font-mono"
                    >
                      {cafeSec > 0 ? `Flyers ${cafeSec}s` : 'VIP Ads $1.50'}
                    </button>
                  )}

                  {place.kioskCostCents !== undefined &&
                    (hasKiosk ? (
                      <span className="min-h-[24px] inline-flex items-center justify-center gap-1 text-[10px] font-mono text-emerald-400">
                        <Store className="h-3 w-3" aria-hidden="true" />
                        +{formatCurrency(place.kioskIncomeCents ?? 0)}/tick
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={!canBuyKiosk}
                        onClick={() => onBuyKiosk(place.id)}
                        className="min-h-[26px] rounded-lg bg-sky-400/18 hover:bg-sky-400/28 border border-sky-400/35 disabled:opacity-35 text-[10.5px] font-mono font-semibold text-sky-200"
                      >
                        Kiosk {formatCurrency(place.kioskCostCents)}
                      </button>
                    ))}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 2. 10 Districts & 275 Buildings Explorer */}
      {subTab === 'districts' && (
        <div className="flex flex-col gap-2.5">
          <div className="flex flex-wrap gap-1.5">
            {DISTRICTS.map((d) => {
              const active = selectedDistrict === d.id;
              const isHere = currentDistrictId === d.id;
              return (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => setSelectedDistrict(d.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1.5 border ${
                    active
                      ? 'bg-sky-400/20 border-sky-400/70 text-white'
                      : 'bg-white/[0.04] border-white/[0.08] text-slate-300 hover:bg-white/[0.08]'
                  }`}
                >
                  <span className="h-2 w-2 rounded-full" style={{ backgroundColor: d.accentHex }} />
                  {d.shortName}
                  <span className="text-[10px] font-mono text-slate-400">({d.targetBuildings})</span>
                  {isHere && <span className="text-[9px] font-mono text-emerald-300">HERE</span>}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onTeleportDistrict(selectedDistrict)}
                className="min-h-[30px] inline-flex items-center gap-1.5 px-3 rounded-lg bg-sky-400 hover:bg-sky-300 text-slate-950 text-xs font-bold"
              >
                <Compass className="h-3.5 w-3.5" aria-hidden="true" />
                Visit {DISTRICTS.find((d) => d.id === selectedDistrict)?.name}
              </button>
              <span className="text-[11px] text-slate-400">
                {districtBuildings.length} structures
              </span>
            </div>

            <div className="relative min-w-[180px] flex-1 max-w-[260px]">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="text"
                value={buildingSearch}
                onChange={(e) => setBuildingSearch(e.target.value)}
                placeholder="Filter buildings in district..."
                className="w-full min-h-[30px] pl-8 pr-2.5 rounded-lg bg-white/[0.06] border border-white/[0.1] text-[11px] text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-sky-400"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 max-h-[195px] overflow-y-auto pr-1">
            {districtBuildings.slice(0, 60).map((b) => {
              const live = liveOpenMap.get(b.id);
              const isOpen = b.is24h || b.kind === 'home' ? true : live?.isOpen ?? true;
              return (
                <div
                  key={b.id}
                  className="rounded-xl bg-white/[0.04] border border-white/[0.08] p-2 flex flex-col justify-between gap-1.5"
                >
                  <div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11.5px] font-semibold text-slate-100 truncate">{b.shortLabel}</span>
                      <span
                        className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded ${
                          b.kind === 'home'
                            ? 'bg-amber-400/20 text-amber-200'
                            : isOpen
                              ? 'bg-emerald-400/20 text-emerald-300'
                              : 'bg-rose-400/20 text-rose-300'
                        }`}
                      >
                        {b.kind === 'home' ? b.homeTier?.toUpperCase() ?? 'HOME' : isOpen ? 'OPEN' : 'CLOSED'}
                      </span>
                    </div>
                    <div className="text-[9.5px] font-mono text-slate-400 truncate mt-0.5">
                      {b.floors}F · {b.interiorCategory} · {formatScheduleLabel(b)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onTeleportBuilding(b.id)}
                      className="flex-1 min-h-[26px] rounded-md bg-white/[0.08] hover:bg-white/[0.15] text-[10.5px] font-semibold text-slate-100"
                    >
                      Go
                    </button>
                    {b.enterable && (
                      <button
                        type="button"
                        onClick={() => onEnterBuilding(b.id)}
                        className="flex-1 min-h-[26px] inline-flex items-center justify-center gap-1 rounded-md bg-sky-400/20 hover:bg-sky-400/30 text-[10.5px] font-semibold text-sky-200"
                      >
                        <DoorOpen className="h-3 w-3" aria-hidden="true" />
                        Enter
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. Shop Opening & Closing Schedules */}
      {subTab === 'schedules' && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 max-h-[225px] overflow-y-auto pr-1">
          {nonHomeBuildings.slice(0, 64).map((b) => {
            const live = liveOpenMap.get(b.id);
            const isOpen = b.is24h ? true : live?.isOpen ?? true;
            const sched = b.id === 'shop' && citySim?.playerShopAlwaysOpen ? '24/7' : formatScheduleLabel(b);
            return (
              <div
                key={b.id}
                className={`rounded-xl border px-2.5 py-2 flex flex-col gap-1.5 ${
                  isOpen ? 'bg-white/[0.04] border-white/[0.09]' : 'bg-rose-950/20 border-rose-500/25'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11.5px] font-semibold text-slate-100 truncate">{b.shortLabel}</span>
                  <span
                    className={`text-[9.5px] font-mono font-bold px-1.5 py-0.5 rounded ${
                      isOpen ? 'bg-emerald-400/20 text-emerald-300' : 'bg-rose-400/20 text-rose-300'
                    }`}
                  >
                    {isOpen ? 'OPEN' : 'CLOSED'}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                  <span>{sched}</span>
                  <span>
                    Staff {live?.workingStaffCount ?? 0}/{live?.assignedStaffCount ?? 0}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onTeleportBuilding(b.id)}
                    className="flex-1 min-h-[24px] rounded bg-white/[0.08] hover:bg-white/[0.14] text-[10px] font-semibold text-slate-200"
                  >
                    Go
                  </button>
                  {b.enterable && (
                    <button
                      type="button"
                      onClick={() => onEnterBuilding(b.id)}
                      className="flex-1 min-h-[24px] rounded bg-emerald-400/20 hover:bg-emerald-400/30 text-[10px] font-semibold text-emerald-200"
                    >
                      Enter
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 4. Citizens & 32 Occupations Roster */}
      {subTab === 'citizens' && (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'working', label: 'Working / Commute' },
                  { id: 'home', label: 'Home / Sleeping' },
                  { id: 'visitors', label: 'Visitors' },
                  { id: 'transit', label: 'Transit & Aliens' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setCitizenFilter(f.id)}
                  className={`px-2 py-0.5 rounded text-[10.5px] font-semibold ${
                    citizenFilter === f.id ? 'bg-sky-400 text-slate-950' : 'bg-white/[0.06] text-slate-300'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>

            <div className="relative min-w-[160px]">
              <Search className="h-3 w-3 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="text"
                value={citizenSearch}
                onChange={(e) => setCitizenSearch(e.target.value)}
                placeholder="Search citizen / job..."
                className="min-h-[26px] pl-7 pr-2 rounded bg-white/[0.06] border border-white/[0.1] text-[10.5px] text-slate-100 placeholder:text-slate-500"
              />
            </div>
          </div>

          {citySim?.economySummary && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 text-[10px] font-mono">
              <div className="rounded-lg border border-emerald-400/20 bg-emerald-500/[0.06] px-2 py-1">
                <div className="text-slate-400 text-[9px] uppercase">Citizen Wealth</div>
                <div className="text-emerald-300 font-bold tabular-nums">
                  {formatWholeDollars(citySim.economySummary.totalCitizenWealthCents)}
                </div>
              </div>
              <div className="rounded-lg border border-sky-400/20 bg-sky-500/[0.06] px-2 py-1">
                <div className="text-slate-400 text-[9px] uppercase">Avg Balance</div>
                <div className="text-sky-300 font-bold tabular-nums">
                  {formatWholeDollars(citySim.economySummary.averageBalanceCents)}
                </div>
              </div>
              <div className="rounded-lg border border-amber-400/20 bg-amber-500/[0.06] px-2 py-1">
                <div className="text-slate-400 text-[9px] uppercase">Business Cash</div>
                <div className="text-amber-300 font-bold tabular-nums">
                  {formatWholeDollars(citySim.economySummary.totalBusinessTreasuryCents)}
                </div>
              </div>
              <div className="rounded-lg border border-white/[0.1] bg-white/[0.04] px-2 py-1">
                <div className="text-slate-400 text-[9px] uppercase">Today Wages / Spend</div>
                <div className="text-slate-200 font-bold tabular-nums truncate">
                  {formatWholeDollars(citySim.economySummary.dailyWagesPaidCents)} /{' '}
                  {formatWholeDollars(citySim.economySummary.dailySpendingCents)}
                </div>
              </div>
            </div>
          )}

          <div className="text-[10px] font-mono text-slate-400">
            Showing {Math.min(60, filteredCitizens.length)} of {filteredCitizens.length} matching citizens · tap a card to inspect
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 max-h-[195px] overflow-y-auto pr-1">
            {filteredCitizens.slice(0, 60).map((c) => {
              const occ = CITY_OCCUPATIONS[c.occupation];
              const homeName = c.homeId ? getBuildingDef(c.homeId).shortLabel : 'UFO / Hotel';
              const workName = c.workplaceId ? getBuildingDef(c.workplaceId).shortLabel : 'Visitor';
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => onSelectCitizen?.(c.id)}
                  className={`text-left rounded-lg border px-2.5 py-1.5 flex flex-col gap-0.5 transition-colors hover:border-sky-400/60 ${
                    c.isAlien
                      ? 'bg-lime-950/25 border-lime-400/35'
                      : c.isVisitor
                        ? 'bg-amber-950/20 border-amber-400/25'
                        : 'bg-white/[0.035] border-white/[0.08]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 w-full">
                    <span className="text-[11px] font-semibold text-slate-100 truncate">
                      {c.name} {c.isVisitor ? '(Visitor)' : ''}
                    </span>
                    <span className="text-[10px] font-mono font-bold tabular-nums text-emerald-300 shrink-0">
                      {c.isAlien ? 'Cosmic' : formatWholeDollars(c.balanceCents ?? 0)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-1 text-[9.5px] text-slate-400 font-mono w-full">
                    <span className="truncate" style={{ color: c.isAlien ? '#a3e635' : occ.accentHex }}>
                      {c.isAlien ? 'Alien Guest' : occ.shortTitle}
                    </span>
                    <span className="inline-flex items-center gap-1 truncate">
                      <Home className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                      {homeName} · <Briefcase className="h-2.5 w-2.5 shrink-0" aria-hidden="true" /> {workName}
                    </span>
                  </div>
                  <div className="text-[10px] text-sky-200/85 truncate w-full">{c.activityLabel}</div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 5. Accessible Furnished Homes Browser (6 Showcase + All Residential Homes) */}
      {subTab === 'homes' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-[245px] overflow-y-auto pr-1">
          {HOME_INTERIOR_LIST.map((home) => {
            const residents = (citySim?.citizens ?? []).filter((c) => !c.isAlien && c.homeId === home.id);
            const insideNow = residents.filter((c) => c.state === 'at_home' || c.state === 'sleeping').length;
            const isHere = currentHomeId === home.id;
            return (
              <div
                key={home.id}
                className={`rounded-xl border p-2.5 flex flex-col justify-between gap-2 ${
                  isHere ? 'bg-amber-500/12 border-amber-400/70' : 'bg-white/[0.04] border-white/[0.08]'
                }`}
              >
                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-semibold text-slate-100 inline-flex items-center gap-1.5">
                      <Home className="h-3.5 w-3.5" style={{ color: home.accentHex }} aria-hidden="true" />
                      {home.name}
                    </span>
                    <span className="text-[10px] font-mono text-amber-300">{'★'.repeat(home.qualityStars)}</span>
                  </div>
                  <div className="flex items-center justify-between text-[10px] font-mono">
                    <span style={{ color: home.accentHex }}>{home.tierLabel}</span>
                    <span className="text-slate-400">
                      {insideNow}/{residents.length} home
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-400 leading-snug">{home.description}</p>
                </div>

                <button
                  type="button"
                  onClick={() => onEnterHome(home.id)}
                  className={`min-h-[30px] w-full rounded-lg text-[11px] font-bold transition-colors ${
                    isHere
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-white/[0.08] hover:bg-amber-400/25 text-amber-100 border border-amber-400/30'
                  }`}
                >
                  {isHere ? 'Currently Inside' : 'Enter Home Interior'}
                </button>
              </div>
            );
          })}

          {residentialBuildings
            .filter((b) => !HOME_INTERIOR_LIST.some((h) => h.id === b.id))
            .slice(0, 36)
            .map((b) => {
              const residents = (citySim?.citizens ?? []).filter((c) => !c.isAlien && c.homeId === b.id);
              const insideNow = residents.filter((c) => c.state === 'at_home' || c.state === 'sleeping').length;
              return (
                <div
                  key={b.id}
                  className="rounded-xl border border-white/[0.08] bg-white/[0.04] p-2.5 flex flex-col justify-between gap-2"
                >
                  <div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-semibold text-slate-100 inline-flex items-center gap-1.5 truncate">
                        <Home className="h-3.5 w-3.5 text-sky-300 shrink-0" aria-hidden="true" />
                        {b.name}
                      </span>
                      <span className="text-[9.5px] font-mono text-amber-300 uppercase">
                        {b.homeTier ?? 'standard'}
                      </span>
                    </div>
                    <div className="text-[10px] font-mono text-slate-400 mt-1 flex items-center justify-between">
                      <span>{b.floors}F · {b.districtId}</span>
                      <span>
                        {insideNow}/{residents.length} home
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onTeleportBuilding(b.id)}
                      className="flex-1 min-h-[28px] rounded-lg bg-white/[0.08] hover:bg-white/[0.15] text-[10.5px] font-semibold text-slate-100"
                    >
                      Visit Street
                    </button>
                    <button
                      type="button"
                      onClick={() => onEnterBuilding(b.id)}
                      className="flex-1 min-h-[28px] rounded-lg bg-amber-400/20 hover:bg-amber-400/30 text-[10.5px] font-semibold text-amber-100 border border-amber-400/30"
                    >
                      Enter
                    </button>
                  </div>
                </div>
              );
            })}
        </div>
      )}
    </div>
  );
}
