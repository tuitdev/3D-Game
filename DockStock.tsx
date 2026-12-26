import { Minus, PackagePlus, Plus, RefreshCw } from 'lucide-react';
import {
  MAX_ITEM_PRICE_CENTS,
  MIN_ITEM_PRICE_CENTS,
  PRICE_STEP_CENTS,
  SHOP_ITEMS,
  formatCurrency,
} from '../data/inventory';
import { PersistedShopState, SlotCode } from '../types/vending';

interface DockStockProps {
  state: PersistedShopState;
  restockCostCents: number;
  restockTarget: number;
  onRestockAll: () => void;
  onRestockOne: (code: SlotCode) => void;
  onAdjustPrice: (code: SlotCode, deltaCents: number) => void;
}

export function DockStock({
  state,
  restockCostCents,
  restockTarget,
  onRestockAll,
  onRestockOne,
  onAdjustPrice,
}: DockStockProps) {
  const canRestockAll = state.cashCents >= restockCostCents;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-white/[0.07]">
        <div>
          <h3
            className="text-sm font-semibold text-slate-100"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Shelf stock & pricing
          </h3>
          <p className="text-[11px] text-slate-400">
            Higher prices earn more per sale; fair prices boost tips.
          </p>
        </div>

        <button
          type="button"
          disabled={!canRestockAll}
          onClick={onRestockAll}
          className={`min-h-[38px] inline-flex items-center gap-1.5 px-3.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 ${
            canRestockAll
              ? 'bg-emerald-400 hover:bg-emerald-300 active:scale-[0.97] text-slate-950'
              : 'bg-white/[0.06] text-slate-500 cursor-not-allowed'
          }`}
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Restock all to {restockTarget} ({formatCurrency(restockCostCents)})
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        {SHOP_ITEMS.map((item) => {
          const stock = state.stockByCode[item.code] ?? 0;
          const price = state.priceByCode[item.code] ?? item.priceCents;
          const sold = state.soldByCode[item.code] ?? 0;
          const pct = Math.min(100, Math.round((stock / item.maxStock) * 100));
          const canBuyOne = stock < item.maxStock && state.cashCents >= item.singleRestockCents;
          const priceDiff = price - item.priceCents;
          const marginLabel =
            priceDiff <= 0 ? 'Great value' : priceDiff <= 50 ? 'Balanced' : 'High margin';

          return (
            <div
              key={item.code}
              className="rounded-xl bg-white/[0.04] border border-white/[0.08] p-3 flex flex-col gap-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: item.accentHex }}
                      aria-hidden="true"
                    />
                    <span className="text-xs font-mono text-slate-400">{item.code}</span>
                    <span className="text-sm font-semibold text-slate-100 truncate">
                      {item.name}
                    </span>
                  </div>
                  <div className="text-[11px] text-slate-400 mt-0.5 font-mono tabular-nums">
                    Sold {sold} · {marginLabel}
                  </div>
                </div>
                <span
                  className={`font-mono text-xs font-bold tabular-nums shrink-0 ${
                    stock === 0 ? 'text-rose-400' : stock <= 1 ? 'text-amber-300' : 'text-emerald-400'
                  }`}
                >
                  {stock}/{item.maxStock}
                </span>
              </div>

              <div className="h-1.5 w-full rounded-full bg-white/[0.08] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    stock === 0 ? 'bg-rose-500' : stock <= 1 ? 'bg-amber-400' : 'bg-emerald-400'
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>

              {/* Price Stepper */}
              <div className="flex items-center justify-between gap-1.5 bg-black/25 rounded-lg p-1 border border-white/[0.06]">
                <button
                  type="button"
                  aria-label={`Lower ${item.name} price`}
                  disabled={price <= MIN_ITEM_PRICE_CENTS}
                  onClick={() => onAdjustPrice(item.code, -PRICE_STEP_CENTS)}
                  className="h-7 w-7 inline-flex items-center justify-center rounded-md bg-white/[0.07] hover:bg-white/[0.15] disabled:opacity-30 text-slate-200 transition-colors"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="font-mono text-xs font-semibold text-amber-200 tabular-nums">
                  {formatCurrency(price)}
                </span>
                <button
                  type="button"
                  aria-label={`Raise ${item.name} price`}
                  disabled={price >= MAX_ITEM_PRICE_CENTS}
                  onClick={() => onAdjustPrice(item.code, PRICE_STEP_CENTS)}
                  className="h-7 w-7 inline-flex items-center justify-center rounded-md bg-white/[0.07] hover:bg-white/[0.15] disabled:opacity-30 text-slate-200 transition-colors"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>

              <button
                type="button"
                disabled={!canBuyOne}
                onClick={() => onRestockOne(item.code)}
                className={`min-h-[34px] inline-flex items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-all font-mono tabular-nums ${
                  stock >= item.maxStock
                    ? 'bg-white/[0.04] text-slate-500 cursor-not-allowed'
                    : canBuyOne
                      ? 'bg-sky-400/20 hover:bg-sky-400/30 border border-sky-400/40 text-sky-200'
                      : 'bg-white/[0.04] text-slate-500 cursor-not-allowed'
                }`}
              >
                <PackagePlus className="h-3.5 w-3.5" aria-hidden="true" />
                {stock >= item.maxStock
                  ? 'Full'
                  : `+1 unit (${formatCurrency(item.singleRestockCents)})`}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
