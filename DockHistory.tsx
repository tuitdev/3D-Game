import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { SHOP_ITEMS, formatCurrency, formatSignedCurrency } from './inventory';
import { HistoryKind, PersistedShopState } from './vending';

type HistoryFilter = 'all' | HistoryKind;

interface DockHistoryProps {
  state: PersistedShopState;
  onResetShop: () => void;
}

const FILTERS: { key: HistoryFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'earned', label: 'Earned' },
  { key: 'spent', label: 'Spent' },
  { key: 'event', label: 'Events' },
];

export function DockHistory({ state, onResetShop }: DockHistoryProps) {
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [confirmReset, setConfirmReset] = useState(false);

  const visible =
    filter === 'all' ? state.history : state.history.filter((entry) => entry.kind === filter);
  const netCents = state.lifetimeEarnedCents - state.totalSpentCents;
  const maxSold = Math.max(1, ...SHOP_ITEMS.map((i) => state.soldByCode[i.code] ?? 0));

  return (
    <div className="flex flex-col gap-3">
      {/* Lifetime summary strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-2.5 border-b border-white/[0.07]">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-mono tabular-nums">
          <span>
            <span className="text-slate-400 mr-1">Earned</span>
            <strong className="text-emerald-400">{formatCurrency(state.lifetimeEarnedCents)}</strong>
          </span>
          <span className="text-slate-700" aria-hidden="true">
            ·
          </span>
          <span>
            <span className="text-slate-400 mr-1">Spent</span>
            <strong className="text-rose-400">{formatCurrency(state.totalSpentCents)}</strong>
          </span>
          <span className="text-slate-700" aria-hidden="true">
            ·
          </span>
          <span>
            <span className="text-slate-400 mr-1">Net</span>
            <strong className={netCents >= 0 ? 'text-slate-100' : 'text-rose-300'}>
              {formatSignedCurrency(netCents)}
            </strong>
          </span>
          <span className="text-slate-700 hidden sm:inline" aria-hidden="true">
            ·
          </span>
          <span className="hidden sm:inline">
            <span className="text-slate-400 mr-1">VIPs</span>
            <strong className="text-amber-300">{state.vipsServed}</strong>
          </span>
          <span className="text-slate-700 hidden md:inline" aria-hidden="true">
            ·
          </span>
          <span className="hidden md:inline">
            <span className="text-slate-400 mr-1">Cleaned</span>
            <strong className="text-sky-300">{state.litterCleaned}</strong>
          </span>
          <span className="text-slate-700 hidden lg:inline" aria-hidden="true">
            ·
          </span>
          <span className="hidden lg:inline">
            <span className="text-slate-400 mr-1">Best streak</span>
            <strong className="text-slate-100">{state.bestStreak}</strong>
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {confirmReset ? (
            <>
              <button
                type="button"
                onClick={() => {
                  onResetShop();
                  setConfirmReset(false);
                }}
                className="min-h-[30px] px-2.5 rounded-lg bg-rose-500 hover:bg-rose-400 text-white text-xs font-semibold transition-colors whitespace-nowrap"
              >
                Confirm reset
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="min-h-[30px] px-2.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-slate-200 text-xs font-medium transition-colors whitespace-nowrap"
              >
                Cancel
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="min-h-[30px] inline-flex items-center gap-1.5 px-2.5 rounded-lg text-xs font-medium text-slate-400 hover:text-rose-300 hover:bg-white/[0.06] transition-colors whitespace-nowrap"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              Reset shop
            </button>
          )}
        </div>
      </div>

      {/* Item Sales Breakdown Mini-Bars */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pb-2 border-b border-white/[0.06]">
        {SHOP_ITEMS.map((item) => {
          const sold = state.soldByCode[item.code] ?? 0;
          const pct = Math.round((sold / maxSold) * 100);
          return (
            <div key={item.code} className="flex flex-col gap-1">
              <div className="flex items-baseline justify-between text-[11px]">
                <span className="text-slate-300 font-medium">{item.name}</span>
                <span className="font-mono text-slate-400 tabular-nums">{sold} sold</span>
              </div>
              <div className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{ width: `${pct}%`, backgroundColor: item.accentHex }}
                />
              </div>
            </div>
          );
        })}
      </div>

      {/* Filters */}
      <div className="flex items-center gap-1.5">
        {FILTERS.map((f) => {
          const active = filter === f.key;
          return (
            <button
              key={f.key}
              type="button"
              onClick={() => setFilter(f.key)}
              className={`min-h-[28px] px-2.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                active
                  ? 'bg-white/[0.14] text-white'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-white/[0.05]'
              }`}
            >
              {f.label}
            </button>
          );
        })}
        <span className="ml-auto text-[11px] font-mono text-slate-500 tabular-nums">
          {visible.length} {visible.length === 1 ? 'entry' : 'entries'}
        </span>
      </div>

      {/* Hairline-Divided Ledger */}
      {visible.length === 0 ? (
        <div className="py-6 text-center text-xs text-slate-400">
          {filter === 'all'
            ? 'No activity yet. Serve a customer or run a shift job to build your balance.'
            : `No ${filter} entries recorded yet.`}
        </div>
      ) : (
        <ul className="divide-y divide-white/[0.06] max-h-[150px] overflow-y-auto pr-1">
          {visible.map((entry) => (
            <li key={entry.id} className="py-1.5 flex items-center justify-between gap-3 text-xs">
              <div className="min-w-0">
                <div className="flex items-baseline gap-2">
                  <span className="font-medium text-slate-100 truncate">{entry.title}</span>
                  <span className="text-[11px] text-slate-500 font-mono shrink-0">
                    {entry.timestamp}
                  </span>
                </div>
                <div className="text-[11px] text-slate-400 truncate">{entry.detail}</div>
              </div>
              <span
                className={`font-mono font-semibold tabular-nums shrink-0 ${
                  entry.amountCents > 0
                    ? 'text-emerald-400'
                    : entry.amountCents < 0
                      ? 'text-rose-400'
                      : 'text-slate-500'
                }`}
              >
                {formatSignedCurrency(entry.amountCents)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
