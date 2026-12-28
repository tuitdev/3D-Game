import {
  Briefcase,
  Camera,
  Coffee,
  Gamepad2,
  Gift,
  Heart,
  Home,
  MapPin,
  MessageCircle,
  ShoppingBag,
  TrendingDown,
  TrendingUp,
  Wallet,
  X,
} from 'lucide-react';
import { CITY_OCCUPATIONS, getBuildingDef } from '../data/citySimulation';
import { formatSignedDollars, formatWholeDollars } from '../data/economyConfig';
import { getCharacterMeta } from '../data/inventory';
import {
  BuildingId,
  CitizenRecord,
  CitizenRelationRecord,
  PlayerOwnedBusiness,
} from '../types/vending';

interface CitizenInfoCardProps {
  citizen: CitizenRecord | null;
  relation?: CitizenRelationRecord | null;
  ownedBusinesses?: PlayerOwnedBusiness[];
  isFollowing?: boolean;
  isControlled?: boolean;
  lastActionFeedback?: string | null;
  onClose: () => void;
  onVisitBuilding: (buildingId: BuildingId) => void;
  onEnterHome: (homeId: BuildingId) => void;
  onInteract?: (
    citizenId: string,
    action: 'talk' | 'befriend' | 'gift' | 'buy_service' | 'offer_job',
    buildingId?: BuildingId
  ) => void;
  onToggleFollow?: (citizenId: string) => void;
  onToggleControl?: (citizenId: string) => void;
}

export function CitizenInfoCard({
  citizen,
  relation,
  ownedBusinesses = [],
  isFollowing = false,
  isControlled = false,
  lastActionFeedback,
  onClose,
  onVisitBuilding,
  onEnterHome,
  onInteract,
  onToggleFollow,
  onToggleControl,
}: CitizenInfoCardProps) {
  if (!citizen) return null;

  const occ = CITY_OCCUPATIONS[citizen.occupation];
  const charMeta = getCharacterMeta(citizen.archetype);
  const home = citizen.homeId ? getBuildingDef(citizen.homeId) : null;
  const work = citizen.workplaceId ? getBuildingDef(citizen.workplaceId) : null;
  const balCents = citizen.balanceCents ?? 0;
  const dailyIn = citizen.dailyIncomeCents ?? 0;
  const dailyOut = citizen.dailyExpenseCents ?? 0;
  const lifeIn = citizen.lifetimeEarnedCents ?? balCents;
  const lifeOut = citizen.lifetimeSpentCents ?? 0;
  const netToday = dailyIn - dailyOut;
  const isEmployed = !citizen.isAlien && !citizen.isVisitor && citizen.occupation !== 'unemployed';
  const affinity = relation?.affinity ?? 0;
  const hireTargetId = ownedBusinesses[0]?.buildingId ?? 'shop';

  return (
    <aside
      aria-label="Citizen Information"
      className="pointer-events-auto w-[min(334px,calc(100vw-24px))] max-h-[440px] overflow-y-auto rounded-2xl border border-white/[0.14] bg-slate-950/94 text-slate-100 shadow-2xl p-3 flex flex-col gap-2"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span
              className="h-2.5 w-2.5 rounded-full shrink-0"
              style={{ backgroundColor: charMeta.accentHex }}
            />
            <h3 className="text-sm font-bold truncate" style={{ fontFamily: 'var(--font-display)' }}>
              {citizen.name}
            </h3>
          </div>
          <div className="text-[11px] font-mono text-slate-400 truncate mt-0.5">
            {citizen.isAlien ? 'Alien Visitor' : occ.title} · {charMeta.name}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="h-7 w-7 rounded-lg bg-white/[0.06] hover:bg-white/[0.14] inline-flex items-center justify-center text-slate-300 shrink-0"
          aria-label="Close citizen info"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Camera / Direct Control Strip */}
      {!citizen.isAlien && (onToggleFollow || onToggleControl) && (
        <div className="grid grid-cols-2 gap-1.5">
          {onToggleFollow && (
            <button
              type="button"
              onClick={() => onToggleFollow(citizen.id)}
              className={`min-h-[30px] rounded-lg px-2 text-[10.5px] font-semibold inline-flex items-center justify-center gap-1 border whitespace-nowrap ${
                isFollowing
                  ? 'bg-sky-400 text-slate-950 border-sky-300'
                  : 'bg-white/[0.05] hover:bg-sky-400/20 text-sky-200 border-white/[0.1]'
              }`}
            >
              <Camera className="h-3.5 w-3.5 shrink-0" />
              {isFollowing ? 'Following' : 'Follow'}
            </button>
          )}
          {onToggleControl && (
            <button
              type="button"
              onClick={() => onToggleControl(citizen.id)}
              className={`min-h-[30px] rounded-lg px-2 text-[10.5px] font-semibold inline-flex items-center justify-center gap-1 border whitespace-nowrap ${
                isControlled
                  ? 'bg-cyan-400 text-slate-950 border-cyan-300'
                  : 'bg-white/[0.05] hover:bg-cyan-400/20 text-cyan-200 border-white/[0.1]'
              }`}
            >
              <Gamepad2 className="h-3.5 w-3.5 shrink-0" />
              {isControlled ? 'Release Control' : 'Take Control'}
            </button>
          )}
        </div>
      )}

      {/* Balance Highlight */}
      <div className="rounded-xl border border-emerald-400/25 bg-emerald-500/[0.08] px-3 py-1.5 flex items-center justify-between gap-2">
        <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-200">
          <Wallet className="h-4 w-4 text-emerald-400" aria-hidden="true" />
          Balance
        </div>
        <div className="text-base font-mono font-bold text-emerald-300 tabular-nums">
          {citizen.isAlien ? '∞ Cosmic' : formatWholeDollars(balCents)}
        </div>
      </div>

      {/* Income / Expense Grid */}
      <div className="grid grid-cols-2 gap-1.5 text-[10.5px] font-mono">
        <div className="rounded-lg bg-white/[0.04] border border-white/[0.07] px-2.5 py-1.5">
          <div className="text-[9.5px] text-slate-400 inline-flex items-center gap-1">
            <TrendingUp className="h-3 w-3 text-emerald-400" aria-hidden="true" />
            Today Income
          </div>
          <div className="text-emerald-300 font-bold tabular-nums mt-0.5">
            {formatSignedDollars(dailyIn)}
          </div>
        </div>
        <div className="rounded-lg bg-white/[0.04] border border-white/[0.07] px-2.5 py-1.5">
          <div className="text-[9.5px] text-slate-400 inline-flex items-center gap-1">
            <TrendingDown className="h-3 w-3 text-rose-400" aria-hidden="true" />
            Today Expense
          </div>
          <div className="text-rose-300 font-bold tabular-nums mt-0.5">
            {dailyOut > 0 ? `-${formatWholeDollars(dailyOut)}` : '$0'}
          </div>
        </div>
        <div className="rounded-lg bg-white/[0.03] border border-white/[0.06] px-2.5 py-1">
          <div className="text-[9px] text-slate-400 uppercase">Lifetime Earned</div>
          <div className="text-slate-200 font-semibold tabular-nums">{formatWholeDollars(lifeIn)}</div>
        </div>
        <div className="rounded-lg bg-white/[0.03] border border-white/[0.06] px-2.5 py-1">
          <div className="text-[9px] text-slate-400 uppercase">Lifetime Spent</div>
          <div className="text-slate-200 font-semibold tabular-nums">{formatWholeDollars(lifeOut)}</div>
        </div>
      </div>

      {/* Citizen Interactions & Affinity */}
      {!citizen.isAlien && onInteract && (
        <div className="rounded-xl border border-cyan-400/20 bg-cyan-500/[0.05] p-2 flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-[10px] font-mono">
            <span className="inline-flex items-center gap-1 text-cyan-200 font-semibold">
              <Heart className="h-3 w-3 text-rose-400" aria-hidden="true" />
              Relationship ({relation?.isFriend ? 'Friend' : affinity >= 15 ? 'Friendly' : affinity <= -15 ? 'Tense' : 'Acquaintance'})
            </span>
            <span className="tabular-nums text-cyan-300 font-bold">{affinity > 0 ? `+${affinity}` : affinity}</span>
          </div>
          {relation?.lastTalkText && (
            <div className="text-[10px] text-slate-200 italic leading-snug bg-black/25 rounded-lg px-2 py-1">
              "{relation.lastTalkText}"
            </div>
          )}
          {lastActionFeedback && (
            <div className="text-[10px] font-mono text-emerald-300 leading-snug">
              {lastActionFeedback}
            </div>
          )}
          <div className="grid grid-cols-3 gap-1 text-[10px]">
            <button
              type="button"
              onClick={() => onInteract(citizen.id, 'talk')}
              className="min-h-[28px] rounded-lg bg-white/[0.07] hover:bg-sky-400/20 border border-white/[0.1] px-1.5 inline-flex items-center justify-center gap-1 font-semibold whitespace-nowrap"
            >
              <MessageCircle className="h-3 w-3 text-sky-300" />
              Talk
            </button>
            <button
              type="button"
              onClick={() => onInteract(citizen.id, 'befriend')}
              className="min-h-[28px] rounded-lg bg-white/[0.07] hover:bg-amber-400/20 border border-white/[0.1] px-1.5 inline-flex items-center justify-center gap-1 font-semibold whitespace-nowrap"
            >
              <Coffee className="h-3 w-3 text-amber-300" />
              Hang ($5)
            </button>
            <button
              type="button"
              onClick={() => onInteract(citizen.id, 'gift')}
              className="min-h-[28px] rounded-lg bg-white/[0.07] hover:bg-rose-400/20 border border-white/[0.1] px-1.5 inline-flex items-center justify-center gap-1 font-semibold whitespace-nowrap"
            >
              <Gift className="h-3 w-3 text-rose-300" />
              Gift ($50)
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1 text-[10px]">
            <button
              type="button"
              onClick={() => onInteract(citizen.id, 'buy_service')}
              className="min-h-[28px] rounded-lg bg-white/[0.07] hover:bg-emerald-400/20 border border-white/[0.1] px-1.5 inline-flex items-center justify-center gap-1 font-semibold whitespace-nowrap"
            >
              <ShoppingBag className="h-3 w-3 text-emerald-300" />
              Buy Service ($20)
            </button>
            <button
              type="button"
              onClick={() => onInteract(citizen.id, 'offer_job', hireTargetId)}
              className="min-h-[28px] rounded-lg bg-cyan-500/20 hover:bg-cyan-400/30 border border-cyan-400/35 text-cyan-100 px-1.5 inline-flex items-center justify-center gap-1 font-semibold whitespace-nowrap truncate"
              title={`Offer job at ${getBuildingDef(hireTargetId).shortLabel}`}
            >
              <Briefcase className="h-3 w-3 text-cyan-300 shrink-0" />
              <span className="truncate">Hire ({getBuildingDef(hireTargetId).shortLabel})</span>
            </button>
          </div>
        </div>
      )}

      {/* Status & Activity */}
      <div className="rounded-xl bg-white/[0.04] border border-white/[0.07] px-2.5 py-2 flex flex-col gap-1 text-[11px]">
        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-400">Status</span>
          <span className={`font-mono font-semibold text-[10px] ${isEmployed ? 'text-sky-300' : 'text-amber-300'}`}>
            {citizen.isAlien ? 'Cosmic Guest' : citizen.isVisitor ? 'Visitor / Tourist' : isEmployed ? 'Employed' : 'Independent'}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-400">Today Net</span>
          <span className={`font-mono font-semibold text-[10px] tabular-nums ${netToday >= 0 ? 'text-emerald-300' : 'text-rose-300'}`}>
            {formatSignedDollars(netToday)}
          </span>
        </div>
        {!citizen.isAlien && (
          <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[9.5px] font-mono text-slate-400 pt-1 border-t border-white/[0.06]">
            <span>Salary: <strong className="text-slate-200">{formatWholeDollars(citizen.dailySalaryCents ?? 0)}</strong></span>
            <span>Rent: <strong className="text-slate-200">{formatWholeDollars(citizen.dailyRentCents ?? 0)}</strong></span>
            <span className="truncate">Mode: <strong className="text-sky-200 uppercase">{citizen.transportMode ?? 'walk'}</strong></span>
            <span className="truncate">Trait: <strong className="text-amber-200 capitalize">{citizen.personality ?? 'balanced'}</strong></span>
            <span className="col-span-2 truncate">Household: <strong className="text-slate-300">{citizen.householdId ?? '—'}</strong> · {citizen.ageCategory ?? 'adult'}</span>
          </div>
        )}
        <div className="text-sky-200 text-[10.5px] leading-snug pt-0.5 border-t border-white/[0.06]">
          {citizen.activityLabel}
        </div>
      </div>

      {/* Personal Needs Bars */}
      {!citizen.isAlien && citizen.needs && (
        <div className="rounded-xl bg-white/[0.03] border border-white/[0.07] px-2.5 py-2 grid grid-cols-2 gap-x-2.5 gap-y-1.5">
          {(
            [
              { label: 'Hunger', val: citizen.needs.hunger, color: 'bg-amber-400' },
              { label: 'Energy', val: citizen.needs.energy, color: 'bg-sky-400' },
              { label: 'Health', val: citizen.needs.health, color: 'bg-emerald-400' },
              { label: 'Happy', val: citizen.needs.happiness, color: 'bg-fuchsia-400' },
              { label: 'Social', val: citizen.needs.social, color: 'bg-indigo-400' },
              { label: 'Security', val: citizen.needs.financialSecurity, color: 'bg-teal-400' },
            ] as const
          ).map((bar) => {
            const pct = Math.max(0, Math.min(100, Math.round(bar.val)));
            return (
              <div key={bar.label} className="flex flex-col gap-0.5">
                <div className="flex items-center justify-between text-[9px] font-mono text-slate-400">
                  <span>{bar.label}</span>
                  <span className="tabular-nums text-slate-200">{pct}%</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
                  <div className={`h-full rounded-full ${bar.color}`} style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Home & Workplace Actions */}
      <div className="grid grid-cols-2 gap-1.5 text-[10.5px]">
        {home ? (
          <button
            type="button"
            onClick={() => onEnterHome(home.id)}
            className="min-h-[32px] rounded-xl bg-white/[0.06] hover:bg-amber-400/20 border border-white/[0.1] hover:border-amber-400/40 px-2 inline-flex items-center justify-center gap-1 text-slate-100 font-semibold truncate"
            title={`Visit ${home.name}`}
          >
            <Home className="h-3.5 w-3.5 text-amber-300 shrink-0" aria-hidden="true" />
            <span className="truncate">{home.shortLabel}</span>
          </button>
        ) : (
          <div className="min-h-[32px] rounded-xl bg-white/[0.03] border border-white/[0.06] px-2 inline-flex items-center justify-center gap-1 text-slate-500">
            <Home className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            No Home
          </div>
        )}
        {work ? (
          <button
            type="button"
            onClick={() => onVisitBuilding(work.id)}
            className="min-h-[32px] rounded-xl bg-white/[0.06] hover:bg-sky-400/20 border border-white/[0.1] hover:border-sky-400/40 px-2 inline-flex items-center justify-center gap-1 text-slate-100 font-semibold truncate"
            title={`Visit ${work.name}`}
          >
            <Briefcase className="h-3.5 w-3.5 text-sky-300 shrink-0" aria-hidden="true" />
            <span className="truncate">{work.shortLabel}</span>
          </button>
        ) : (
          <div className="min-h-[32px] rounded-xl bg-white/[0.03] border border-white/[0.06] px-2 inline-flex items-center justify-center gap-1 text-slate-500">
            <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            Roaming
          </div>
        )}
      </div>
    </aside>
  );
}
