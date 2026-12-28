import {
  ArrowLeft,
  ArrowRight,
  Clock,
  DoorClosed,
  DoorOpen,
  Palette,
  RotateCw,
  Sofa,
  Store,
  Users,
} from 'lucide-react';
import { formatHour } from '../data/citySimulation';
import { SHOP_DECOR_CATALOG, SHOP_THEMES } from '../data/homeInteriors';
import { SHOP_STAFF } from '../data/inventory';
import {
  PersistedShopState,
  PlayerShopSettings,
  ShopDecorId,
  ShopScheduleMode,
  ShopThemeId,
  StaffId,
} from '../types/vending';

interface DockMyShopProps {
  settings: PlayerShopSettings;
  shopIsOpen: boolean;
  gameTimeLabel: string;
  state: PersistedShopState;
  workerStatus: Record<StaffId, string>;
  onUpdateSettings: (next: PlayerShopSettings) => void;
  onToggleStaff: (id: StaffId) => void;
}

export function DockMyShop({
  settings,
  shopIsOpen,
  gameTimeLabel,
  state,
  workerStatus,
  onUpdateSettings,
  onToggleStaff,
}: DockMyShopProps) {
  const setMode = (mode: ShopScheduleMode) => {
    onUpdateSettings({ ...settings, scheduleMode: mode });
  };

  const setHours = (openHour: number, closeHour: number) => {
    onUpdateSettings({
      ...settings,
      openHour: Math.max(0, Math.min(23, openHour)),
      closeHour: Math.max(1, Math.min(24, closeHour)),
    });
  };

  const setTheme = (themeId: ShopThemeId) => {
    onUpdateSettings({ ...settings, themeId });
  };

  const toggleDecor = (id: ShopDecorId) => {
    const cur = settings.decorLayout[id];
    onUpdateSettings({
      ...settings,
      decorLayout: {
        ...settings.decorLayout,
        [id]: { ...cur, enabled: !cur.enabled },
      },
    });
  };

  const nudgeDecor = (id: ShopDecorId, delta: number) => {
    const cur = settings.decorLayout[id];
    const nextX = Math.max(-2.4, Math.min(2.4, Math.round((cur.offsetX + delta) * 10) / 10));
    onUpdateSettings({
      ...settings,
      decorLayout: {
        ...settings.decorLayout,
        [id]: { ...cur, offsetX: nextX },
      },
    });
  };

  const rotateDecor = (id: ShopDecorId) => {
    const cur = settings.decorLayout[id];
    onUpdateSettings({
      ...settings,
      decorLayout: {
        ...settings.decorLayout,
        [id]: { ...cur, rotY: (cur.rotY + Math.PI / 2) % (Math.PI * 2) },
      },
    });
  };

  return (
    <div className="flex flex-col gap-3">
      {/* Top Business Status + Manual Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/[0.08]">
        <div>
          <h3
            className="text-sm font-semibold text-slate-100 inline-flex items-center gap-1.5"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            <Store className="h-4 w-4 text-sky-400" aria-hidden="true" />
            My Shop · CoinDrop Management
          </h3>
          <p className="text-[11px] text-slate-400 font-mono">
            City time {gameTimeLabel} ·{' '}
            <span className={shopIsOpen ? 'text-emerald-400 font-bold' : 'text-rose-400 font-bold'}>
              {shopIsOpen ? 'OPEN FOR BUSINESS' : 'CLOSED'}
            </span>
            {settings.scheduleMode !== 'auto' ? ' (Manual Override)' : ' (Auto Schedule)'}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setMode('manual_open')}
            className={`min-h-[34px] inline-flex items-center gap-1.5 px-3 rounded-xl text-xs font-bold border ${
              settings.scheduleMode === 'manual_open'
                ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                : 'bg-white/[0.05] hover:bg-emerald-500/20 text-emerald-200 border-emerald-400/35'
            }`}
          >
            <DoorOpen className="h-3.5 w-3.5" aria-hidden="true" />
            Open Shop
          </button>
          <button
            type="button"
            onClick={() => setMode('manual_close')}
            className={`min-h-[34px] inline-flex items-center gap-1.5 px-3 rounded-xl text-xs font-bold border ${
              settings.scheduleMode === 'manual_close'
                ? 'bg-rose-500 text-white border-rose-400'
                : 'bg-white/[0.05] hover:bg-rose-500/20 text-rose-200 border-rose-400/35'
            }`}
          >
            <DoorClosed className="h-3.5 w-3.5" aria-hidden="true" />
            Close Shop
          </button>
          <button
            type="button"
            onClick={() => setMode('auto')}
            className={`min-h-[34px] inline-flex items-center gap-1.5 px-2.5 rounded-xl text-xs font-semibold border ${
              settings.scheduleMode === 'auto'
                ? 'bg-sky-400 text-slate-950 border-sky-300'
                : 'bg-white/[0.05] hover:bg-white/[0.1] text-slate-300 border-white/[0.1]'
            }`}
          >
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            Auto
          </button>
        </div>
      </div>

      {/* Opening Hours + Crew Controls Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
        <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-2.5 flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-200">
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
              Opening Hours (Auto Mode)
            </span>
            <span className="font-mono text-sky-300">
              {formatHour(settings.openHour)} – {formatHour(settings.closeHour)}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 text-[11px] font-mono">
            <label className="flex flex-col gap-1 text-slate-400">
              Opens at
              <input
                type="range"
                min={0}
                max={23}
                value={settings.openHour}
                onChange={(e) => setHours(Number(e.target.value), settings.closeHour)}
                className="accent-emerald-400"
              />
            </label>
            <label className="flex flex-col gap-1 text-slate-400">
              Closes at
              <input
                type="range"
                min={1}
                max={24}
                value={settings.closeHour}
                onChange={(e) => setHours(settings.openHour, Number(e.target.value))}
                className="accent-rose-400"
              />
            </label>
          </div>
          <p className="text-[10.5px] text-slate-400">
            Closing stops new customers, sends crew to finish tasks, and keeps inventory, decor &amp; layout intact.
          </p>
        </div>

        <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-2.5 flex flex-col gap-1.5">
          <span className="text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5">
            <Users className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
            Shop Crew
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            {SHOP_STAFF.map((member) => {
              const lv = state.staffLevels[member.id];
              const active = state.staffEnabled[member.id];
              return (
                <button
                  key={member.id}
                  type="button"
                  disabled={lv === 0}
                  onClick={() => onToggleStaff(member.id)}
                  className={`rounded-lg border px-2 py-1.5 text-left text-[10.5px] transition-colors ${
                    lv === 0
                      ? 'bg-white/[0.02] border-white/[0.05] text-slate-500'
                      : active
                      ? 'bg-emerald-500/12 border-emerald-400/35 text-slate-100'
                      : 'bg-amber-500/10 border-amber-400/30 text-amber-200'
                  }`}
                >
                  <div className="flex items-center justify-between font-semibold">
                    <span>{member.name}</span>
                    <span className="font-mono text-[9.5px]">
                      {lv === 0 ? 'Unhired' : active ? `Lv${lv} ON` : 'Paused'}
                    </span>
                  </div>
                  <div className="truncate text-[9.5px] text-slate-400">
                    {lv === 0 ? member.role : workerStatus[member.id]}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Interior Design Themes */}
      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5">
          <Palette className="h-3.5 w-3.5 text-violet-300" aria-hidden="true" />
          Interior Theme
        </span>
        <div className="flex flex-wrap gap-1.5">
          {SHOP_THEMES.map((theme) => {
            const active = settings.themeId === theme.id;
            return (
              <button
                key={theme.id}
                type="button"
                onClick={() => setTheme(theme.id)}
                className={`min-h-[30px] inline-flex items-center gap-1.5 px-2.5 rounded-lg border text-xs font-semibold ${
                  active
                    ? 'bg-white/[0.15] border-sky-400 text-white'
                    : 'bg-white/[0.04] border-white/[0.08] text-slate-300 hover:bg-white/[0.09]'
                }`}
              >
                <span
                  className="h-3 w-3 rounded-full border border-white/25"
                  style={{ backgroundColor: theme.swatchHex }}
                />
                {theme.name}
              </button>
            );
          })}
        </div>
      </div>

      {/* Furniture & Decor Customization Grid */}
      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-semibold text-slate-200 inline-flex items-center gap-1.5">
          <Sofa className="h-3.5 w-3.5 text-pink-300" aria-hidden="true" />
          Customize Furniture, Shelves, Lighting &amp; Decor
        </span>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-1.5">
          {SHOP_DECOR_CATALOG.map((item) => {
            const cfg = settings.decorLayout[item.id];
            return (
              <div
                key={item.id}
                className={`rounded-xl border p-2 flex flex-col gap-1.5 ${
                  cfg.enabled
                    ? 'bg-white/[0.05] border-white/[0.14]'
                    : 'bg-white/[0.02] border-white/[0.06] opacity-75'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[11.5px] font-semibold text-slate-100 truncate">{item.name}</div>
                    <div className="text-[9.5px] text-slate-400 truncate">{item.description}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleDecor(item.id)}
                    className={`shrink-0 px-2 py-1 rounded-md text-[10px] font-bold font-mono ${
                      cfg.enabled
                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/35'
                        : 'bg-white/[0.08] text-slate-400 border border-white/[0.08]'
                    }`}
                  >
                    {cfg.enabled ? 'PLACED' : 'HIDDEN'}
                  </button>
                </div>

                {cfg.enabled && (
                  <div className="flex items-center justify-between gap-1 pt-1 border-t border-white/[0.06]">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => nudgeDecor(item.id, -0.6)}
                        className="p-1 rounded bg-white/[0.06] hover:bg-white/[0.12] text-slate-200"
                        title="Move left"
                      >
                        <ArrowLeft className="h-3 w-3" />
                      </button>
                      <span className="font-mono text-[9.5px] text-slate-400 w-9 text-center">
                        {cfg.offsetX >= 0 ? `+${cfg.offsetX.toFixed(1)}` : cfg.offsetX.toFixed(1)}m
                      </span>
                      <button
                        type="button"
                        onClick={() => nudgeDecor(item.id, 0.6)}
                        className="p-1 rounded bg-white/[0.06] hover:bg-white/[0.12] text-slate-200"
                        title="Move right"
                      >
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => rotateDecor(item.id)}
                      className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-white/[0.06] hover:bg-white/[0.12] text-slate-200 text-[9.5px] font-mono"
                    >
                      <RotateCw className="h-3 w-3" />
                      {Math.round((cfg.rotY * 180) / Math.PI)}°
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
