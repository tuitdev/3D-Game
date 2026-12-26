import { Power, Users } from 'lucide-react';
import { SHOP_STAFF, formatCurrency, getStaffUpgradeCost } from '../data/inventory';
import { PersistedShopState, StaffConfig, StaffId } from '../types/vending';

interface DockCrewProps {
  state: PersistedShopState;
  workerStatus: Record<StaffId, string>;
  onHireOrUpgradeStaff: (staff: StaffConfig) => void;
  onToggleStaff: (id: StaffId) => void;
}

export function DockCrew({ state, workerStatus, onHireOrUpgradeStaff, onToggleStaff }: DockCrewProps) {
  const hiredCount = SHOP_STAFF.filter((s) => (state.staffLevels[s.id] ?? 0) > 0).length;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between pb-2 border-b border-white/[0.07]">
        <h3
          className="text-sm font-semibold text-slate-100 inline-flex items-center gap-1.5"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          <Users className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
          Active shop crew
        </h3>
        <span className="text-[11px] font-mono text-slate-400 tabular-nums">
          {hiredCount} / {SHOP_STAFF.length} hired
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        {SHOP_STAFF.map((staff) => {
          const level = state.staffLevels[staff.id] ?? 0;
          const enabled = state.staffEnabled[staff.id] ?? true;
          const maxed = level >= staff.maxLevel;
          const cost = getStaffUpgradeCost(staff, level);
          const affordable = state.cashCents >= cost;
          const liveText = level > 0 ? workerStatus[staff.id] || 'Working' : 'Not hired';

          return (
            <div
              key={staff.id}
              className={`rounded-xl border p-3 flex flex-col gap-2 transition-colors ${
                level > 0
                  ? 'bg-white/[0.05] border-white/[0.12]'
                  : 'bg-white/[0.025] border-white/[0.07]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: staff.accentHex }}
                      aria-hidden="true"
                    />
                    <span className="text-sm font-semibold text-slate-100">{staff.name}</span>
                    <span className="text-[11px] font-mono text-slate-400">{staff.role}</span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5">{staff.description}</p>
                  {level > 0 && (
                    <div className="text-[11px] font-mono text-emerald-300 mt-1">
                      Now: {liveText}
                    </div>
                  )}
                </div>

                {level > 0 && (
                  <button
                    type="button"
                    aria-label={`${enabled ? 'Pause' : 'Resume'} ${staff.name}`}
                    onClick={() => onToggleStaff(staff.id)}
                    className={`min-h-[30px] inline-flex items-center gap-1 px-2 rounded-lg text-[11px] font-semibold transition-colors shrink-0 ${
                      enabled
                        ? 'bg-emerald-400/20 text-emerald-300 border border-emerald-400/40'
                        : 'bg-white/[0.06] text-slate-400 border border-white/[0.08]'
                    }`}
                  >
                    <Power className="h-3 w-3" aria-hidden="true" />
                    {enabled ? 'On' : 'Off'}
                  </button>
                )}
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                <div className="flex items-center gap-1">
                  {Array.from({ length: staff.maxLevel }).map((_, i) => (
                    <span
                      key={i}
                      className={`h-1.5 w-6 rounded-full ${
                        i < level ? 'bg-sky-400' : 'bg-white/[0.1]'
                      }`}
                    />
                  ))}
                  <span className="ml-1.5 text-[11px] font-mono text-slate-400 tabular-nums">
                    {level === 0 ? 'Idle' : `Lv ${level}/${staff.maxLevel}`}
                  </span>
                </div>

                <button
                  type="button"
                  disabled={maxed || !affordable}
                  onClick={() => onHireOrUpgradeStaff(staff)}
                  className={`min-h-[34px] px-3 rounded-lg font-mono text-xs font-semibold tabular-nums whitespace-nowrap shrink-0 transition-all ${
                    maxed
                      ? 'bg-white/[0.05] text-slate-500 cursor-not-allowed'
                      : affordable
                        ? 'bg-amber-400 hover:bg-amber-300 active:scale-[0.97] text-slate-950'
                        : 'bg-white/[0.05] text-slate-500 cursor-not-allowed'
                  }`}
                >
                  {maxed
                    ? 'Maxed'
                    : level === 0
                      ? `Hire ${formatCurrency(cost)}`
                      : `Up Lv ${level + 1} · ${formatCurrency(cost)}`}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
