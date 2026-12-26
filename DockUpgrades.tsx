import { Check, Music, Palette, Sun, Zap } from 'lucide-react';
import { CABINET_FINISHES, SHOP_UPGRADES, formatCurrency } from '../data/inventory';
import {
  CabinetFinishConfig,
  LightingPreset,
  PersistedShopState,
  UpgradeConfig,
} from '../types/vending';

interface DockUpgradesProps {
  state: PersistedShopState;
  onBuyOrEquipFinish: (finish: CabinetFinishConfig) => void;
  onBuyUpgrade: (upgrade: UpgradeConfig) => void;
  onSetLighting: (preset: LightingPreset) => void;
  onToggleMusic: () => void;
}

export function DockUpgrades({
  state,
  onBuyOrEquipFinish,
  onBuyUpgrade,
  onSetLighting,
  onToggleMusic,
}: DockUpgradesProps) {
  return (
    <div className="flex flex-col gap-3.5">
      {/* Lighting & Lo-Fi Jukebox quick row (accessible on mobile too!) */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-white/[0.07]">
        <div className="flex items-center gap-2">
          <Sun className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
          <span className="text-xs font-medium text-slate-300">Atmosphere</span>
          <div className="flex items-center gap-0.5 rounded-lg bg-white/[0.05] p-0.5 border border-white/[0.08]">
            {(['day', 'sunset', 'night'] as LightingPreset[]).map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => onSetLighting(preset)}
                className={`min-h-[28px] px-2.5 rounded-md text-[11px] font-semibold capitalize transition-colors ${
                  state.lightingPreset === preset
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {preset}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleMusic}
          className={`min-h-[32px] inline-flex items-center gap-1.5 px-3 rounded-lg text-xs font-semibold border transition-colors ${
            state.musicEnabled
              ? 'bg-pink-500/20 border-pink-400/50 text-pink-200'
              : 'bg-white/[0.05] border-white/[0.08] text-slate-300 hover:text-white'
          }`}
        >
          <Music className="h-3.5 w-3.5" aria-hidden="true" />
          {state.musicEnabled ? 'Lo-Fi Radio: On' : 'Lo-Fi Radio: Off'}
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Cabinet Finish Customizer */}
        <div className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between pb-1.5 border-b border-white/[0.07]">
            <h3
              className="text-sm font-semibold text-slate-100 inline-flex items-center gap-1.5"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              <Palette className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
              Cabinet finish
            </h3>
            <span className="text-[11px] font-mono text-slate-400 tabular-nums">
              {state.ownedFinishes.length} / {CABINET_FINISHES.length} owned
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-2 gap-2">
            {CABINET_FINISHES.map((finish) => {
              const owned = state.ownedFinishes.includes(finish.id);
              const active = state.activeFinish === finish.id;
              const affordable = state.cashCents >= finish.priceCents;

              return (
                <button
                  key={finish.id}
                  type="button"
                  disabled={!owned && !affordable}
                  onClick={() => onBuyOrEquipFinish(finish)}
                  className={`min-h-[48px] flex items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left border transition-all ${
                    active
                      ? 'bg-sky-400/15 border-sky-400/80 text-white'
                      : owned
                        ? 'bg-white/[0.05] hover:bg-white/[0.1] border-white/[0.09] text-slate-200'
                        : affordable
                          ? 'bg-white/[0.04] hover:bg-amber-400/10 border-white/[0.08] hover:border-amber-400/50 text-slate-100'
                          : 'bg-white/[0.02] border-white/[0.05] text-slate-500 cursor-not-allowed'
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-4 w-4 rounded-md border border-white/25 shrink-0"
                      style={{ backgroundColor: finish.swatchHex }}
                      aria-hidden="true"
                    />
                    <span className="text-xs font-semibold truncate">{finish.name}</span>
                  </div>
                  <span className="font-mono text-[11px] tabular-nums shrink-0">
                    {active ? (
                      <span className="text-sky-300">Active</span>
                    ) : owned ? (
                      <span className="text-slate-300">Use</span>
                    ) : (
                      <span className={affordable ? 'text-amber-300' : 'text-slate-500'}>
                        {formatCurrency(finish.priceCents)}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Equipment Upgrades */}
        <div className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between pb-1.5 border-b border-white/[0.07]">
            <h3
              className="text-sm font-semibold text-slate-100 inline-flex items-center gap-1.5"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              <Zap className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
              Shop upgrades
            </h3>
            <span className="text-[11px] font-mono text-slate-400 tabular-nums">
              {state.ownedUpgrades.length} / {SHOP_UPGRADES.length} owned
            </span>
          </div>

          <div className="divide-y divide-white/[0.06] max-h-[172px] overflow-y-auto pr-1">
            {SHOP_UPGRADES.map((upgrade) => {
              const owned = state.ownedUpgrades.includes(upgrade.id);
              const affordable = state.cashCents >= upgrade.priceCents;

              return (
                <div key={upgrade.id} className="py-2 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-2">
                      <span className="text-xs font-semibold text-slate-100 truncate">
                        {upgrade.name}
                      </span>
                      <span className="text-[11px] font-mono text-emerald-400 shrink-0">
                        {upgrade.effectLabel}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-400 truncate">{upgrade.description}</div>
                  </div>

                  {owned ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-400 shrink-0 min-w-[66px] justify-end">
                      <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                      Owned
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={!affordable}
                      onClick={() => onBuyUpgrade(upgrade)}
                      className={`min-h-[32px] px-2.5 rounded-lg font-mono text-xs font-semibold tabular-nums whitespace-nowrap shrink-0 min-w-[66px] transition-all ${
                        affordable
                          ? 'bg-amber-400 hover:bg-amber-300 active:scale-[0.97] text-slate-950'
                          : 'bg-white/[0.05] text-slate-500 cursor-not-allowed'
                      }`}
                    >
                      {formatCurrency(upgrade.priceCents)}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
