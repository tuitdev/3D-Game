import { useState } from 'react';
import {
  Briefcase,
  Building2,
  Clock,
  Coins,
  Home,
  MapPin,
  Package,
  Sparkles,
  Store,
  Users,
} from 'lucide-react';
import {
  CITY_BUILDINGS,
  CITY_OCCUPATIONS,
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
import { BuildingId, CityPlaceId, CitySimSnapshot, PersistedShopState, SimSpeed } from '../types/vending';

interface DockCityProps {
  state: PersistedShopState;
  currentPlace: CityPlaceId;
  nowMs: number;
  citySim?: CitySimSnapshot;
  onVisitPlace: (placeId: CityPlaceId) => void;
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
}

type CitySubTab = 'places' | 'homes' | 'schedules' | 'citizens';

export function DockCity({
  state,
  currentPlace,
  nowMs,
  citySim,
  onVisitPlace,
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
}: DockCityProps) {
  const [subTab, setSubTab] = useState<CitySubTab>('places');
  const [citizenFilter, setCitizenFilter] = useState<'all' | 'working' | 'home' | 'transit'>('all');

  const fountainSec = Math.ceil(Math.max(0, state.fountainReadyAt - nowMs) / 1000);
  const cafeSec = Math.ceil(Math.max(0, state.cafeAdReadyAt - nowMs) / 1000);
  const capsuleSec = Math.ceil(Math.max(0, state.capsuleReadyAt - nowMs) / 1000);
  const ownedCount = state.ownedKiosks.length;

  const pop = citySim?.population;
  const shopBuildings = CITY_BUILDINGS.filter((b) => b.kind === 'shop' || b.kind === 'workplace' || b.kind === 'service' || b.kind === 'transit');
  const openShopsCount = citySim
    ? shopBuildings.filter((b) => citySim.buildings.find((live) => live.id === b.id)?.isOpen).length
    : 0;

  const filteredCitizens = (citySim?.citizens ?? []).filter((c) => {
    if (citizenFilter === 'working') return c.state === 'working' || c.state === 'patrolling' || c.state === 'commuting_to_work';
    if (citizenFilter === 'home') return c.state === 'at_home' || c.state === 'returning_home';
    if (citizenFilter === 'transit') return c.state === 'arriving_city' || c.state === 'leaving_city' || c.isAlien;
    return true;
  });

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
            CoinDrop City
          </h3>
          {citySim && (
            <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/[0.06] border border-white/[0.1] px-2 py-0.5 text-[11px] font-mono tabular-nums text-sky-200">
              <Clock className="h-3 w-3 text-sky-400" aria-hidden="true" />
              Day {citySim.day} · {citySim.timeLabel}
            </span>
          )}
          {citySim && (
            <div className="flex items-center gap-0.5 rounded-lg bg-white/[0.05] border border-white/[0.08] p-0.5">
              {([0, 1, 2, 4] as SimSpeed[]).map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => onSetSimSpeed(spd)}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold ${
                    citySim.speed === spd
                      ? 'bg-sky-400 text-slate-950'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {spd === 0 ? 'Pause' : `${spd}×`}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5">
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
            <div className="text-sm font-mono font-bold text-slate-100 tabular-nums">{pop.currentPopulation}</div>
          </div>
          <div className="rounded-lg bg-white/[0.04] border border-white/[0.07] px-2 py-1.5 text-center">
            <div className="text-[9.5px] uppercase tracking-wider text-slate-400">Out in City</div>
            <div className="text-sm font-mono font-bold text-sky-300 tabular-nums">{pop.insideCityCount}</div>
          </div>
          <div className="rounded-lg bg-white/[0.04] border border-white/[0.07] px-2 py-1.5 text-center">
            <div className="text-[9.5px] uppercase tracking-wider text-slate-400">At Home</div>
            <div className="text-sm font-mono font-bold text-amber-300 tabular-nums">{pop.atHomeCount}</div>
          </div>
          <div className="rounded-lg bg-white/[0.04] border border-white/[0.07] px-2 py-1.5 text-center">
            <div className="text-[9.5px] uppercase tracking-wider text-slate-400">Arrived</div>
            <div className="text-sm font-mono font-bold text-emerald-400 tabular-nums">+{pop.arrivedTotal}</div>
          </div>
          <div className="rounded-lg bg-white/[0.04] border border-white/[0.07] px-2 py-1.5 text-center">
            <div className="text-[9.5px] uppercase tracking-wider text-slate-400">Left City</div>
            <div className="text-sm font-mono font-bold text-rose-400 tabular-nums">-{pop.departedTotal}</div>
          </div>
          <div className="rounded-lg bg-white/[0.04] border border-white/[0.07] px-2 py-1.5 text-center">
            <div className="text-[9.5px] uppercase tracking-wider text-slate-400">Open Sites</div>
            <div className="text-sm font-mono font-bold text-fuchsia-300 tabular-nums">
              {openShopsCount}/{shopBuildings.length}
            </div>
          </div>
        </div>
      )}

      {/* Sub-tabs: Places / Schedules / Citizens & Jobs */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1 rounded-lg bg-white/[0.04] p-0.5 border border-white/[0.07]">
          {(
            [
              { id: 'places', label: `Places (${ownedCount}/4)`, icon: MapPin },
              { id: 'homes', label: 'Homes (6)', icon: Home },
              { id: 'schedules', label: 'Hours & Shops', icon: Clock },
              { id: 'citizens', label: `Citizens & Jobs (${pop?.currentPopulation ?? 0})`, icon: Users },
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

      {/* 1. Interactive City Places & Kiosks */}
      {subTab === 'places' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
          {CITY_PLACES.map((place) => {
            const isHere = currentPlace === place.id;
            const hasKiosk = state.ownedKiosks.includes(place.id);
            const canBuyKiosk =
              place.kioskCostCents !== undefined && !hasKiosk && state.cashCents >= place.kioskCostCents;
            const bLive = citySim?.buildings.find((b) => b.id === place.id);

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

      {/* 2. Shop Opening & Closing Schedules */}
      {subTab === 'schedules' && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 max-h-[210px] overflow-y-auto pr-1">
          {shopBuildings.map((b) => {
            const live = citySim?.buildings.find((it) => it.id === b.id);
            const isOpen = live?.isOpen ?? true;
            const sched = b.id === 'shop' && citySim?.playerShopAlwaysOpen ? '24/7' : formatScheduleLabel(b);
            return (
              <div
                key={b.id}
                className={`rounded-xl border px-2.5 py-2 flex flex-col gap-1 ${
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
              </div>
            );
          })}
        </div>
      )}

      {/* 3. Persistent Citizens, Homes & 17 Occupations Roster */}
      {subTab === 'citizens' && (
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-1">
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'working', label: 'Working / Commute' },
                { id: 'home', label: 'Home / Returning' },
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

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5 max-h-[195px] overflow-y-auto pr-1">
            {filteredCitizens.map((c) => {
              const occ = CITY_OCCUPATIONS[c.occupation];
              const homeName = c.homeId ? getBuildingDef(c.homeId).shortLabel : 'UFO Portal';
              const workName = c.workplaceId ? getBuildingDef(c.workplaceId).shortLabel : 'None';
              return (
                <div
                  key={c.id}
                  className={`rounded-lg border px-2.5 py-1.5 flex flex-col gap-0.5 ${
                    c.isAlien ? 'bg-lime-950/25 border-lime-400/35' : 'bg-white/[0.035] border-white/[0.08]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-100 truncate">{c.name}</span>
                    <span
                      className="text-[9.5px] font-mono shrink-0"
                      style={{ color: c.isAlien ? '#a3e635' : occ.accentHex }}
                    >
                      {c.isAlien ? 'Alien Guest' : occ.shortTitle}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-1 text-[9.5px] text-slate-400 font-mono">
                    <span className="inline-flex items-center gap-1 truncate">
                      <Home className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                      {homeName}
                    </span>
                    <span className="inline-flex items-center gap-1 truncate">
                      <Briefcase className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                      {workName}
                    </span>
                  </div>
                  <div className="text-[10px] text-sky-200/85 truncate">{c.activityLabel}</div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 4. Accessible Furnished Homes Browser */}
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
                    <span className="text-[10px] font-mono text-amber-300">
                      {'★'.repeat(home.qualityStars)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[10px] font-mono">
                    <span style={{ color: home.accentHex }}>{home.tierLabel}</span>
                    <span className="text-slate-400">
                      {insideNow}/{residents.length} home
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-400 leading-snug">{home.description}</p>
                  <div className="text-[9.5px] text-slate-500 truncate">{home.decorNote}</div>
                  {residents.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {residents.slice(0, 4).map((r) => (
                        <span
                          key={r.id}
                          className={`px-1.5 py-0.5 rounded text-[9.5px] font-mono ${
                            r.state === 'sleeping'
                              ? 'bg-indigo-500/20 text-indigo-200'
                              : r.state === 'at_home'
                              ? 'bg-emerald-500/20 text-emerald-200'
                              : 'bg-white/[0.06] text-slate-400'
                          }`}
                        >
                          {r.name.split(' ')[0]} · {r.state === 'sleeping' ? 'Zzz' : r.state === 'at_home' ? 'Home' : 'Out'}
                        </span>
                      ))}
                    </div>
                  )}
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
        </div>
      )}
    </div>
  );
}
