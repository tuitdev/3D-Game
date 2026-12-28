import { useEffect, useState } from 'react';
import { Copy, DoorOpen, Lock, MapPin, RotateCcw, Trash2, Unlock } from 'lucide-react';
import { DISTRICTS } from '../data/citySimulation';
import { formatWholeDollars } from '../data/economyConfig';
import { styleToMaterialPreset } from '../simulation/worldEditorEngine';
import {
  BuildingDef,
  BuildingFinanceState,
  BuildingKind,
  BuildingOverridePatch,
  DistrictId,
  InteriorCategory,
  MaterialPresetId,
  RoofStyle,
} from '../types/vending';

interface AdminBuildingInspectorProps {
  building: BuildingDef;
  finance?: BuildingFinanceState;
  locked: boolean;
  isBaseBuilding: boolean;
  onUpdateConfig: (patch: Omit<BuildingOverridePatch, 'id'>) => void;
  onUpdateFinance?: (patch: Partial<BuildingFinanceState>) => void;
  onDuplicate: () => void;
  onRestoreDefault?: () => void;
  onDelete: () => void;
  onTeleport?: () => void;
  onEnter?: () => void;
}

function intToHex(n: number): string {
  return `#${(n >>> 0).toString(16).padStart(6, '0').slice(-6)}`;
}

function hexToInt(hex: string): number {
  const clean = hex.replace('#', '');
  const val = parseInt(clean, 16);
  return Number.isFinite(val) ? val : 0x94a3b8;
}

const KINDS: BuildingKind[] = ['home', 'shop', 'workplace', 'service', 'recreation', 'transit', 'landmark', 'religious'];
const MATERIALS: MaterialPresetId[] = ['concrete', 'brick', 'marble', 'limestone', 'stucco', 'wood', 'metal', 'glass'];
const ROOFS: RoofStyle[] = ['flat', 'pitched', 'mansard', 'dome', 'sawtooth', 'terrace'];
const INTERIORS: InteriorCategory[] = [
  'none',
  'home',
  'retail',
  'restaurant',
  'office',
  'hotel',
  'public',
  'industrial',
  'museum',
  'vatican_chapel',
  'vatican_basilica',
];

export function AdminBuildingInspector({
  building,
  finance,
  locked,
  isBaseBuilding,
  onUpdateConfig,
  onUpdateFinance,
  onDuplicate,
  onRestoreDefault,
  onDelete,
  onTeleport,
  onEnter,
}: AdminBuildingInspectorProps) {
  const [name, setName] = useState(building.name);
  const [ownerName, setOwnerName] = useState(building.ownerName ?? 'Municipal / Private');
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setName(building.name);
    setOwnerName(building.ownerName ?? 'Municipal / Private');
    setConfirmDelete(false);
  }, [building.id, building.name, building.ownerName]);

  const yawDeg = Math.round(((building.facingYaw * 180) / Math.PI) % 360);
  const matPreset = styleToMaterialPreset(building.style);

  return (
    <div className="flex flex-col gap-2.5 text-[11px] text-slate-100">
      {/* Header & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/[0.08]">
        <div className="min-w-0">
          <div className="text-xs font-bold text-white truncate">{building.name}</div>
          <div className="text-[10px] font-mono text-slate-400 truncate">
            {building.id} · {building.districtId} · {building.kind} · Cond {building.maintenanceCondition ?? 100}%
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => onUpdateConfig({ locked: !locked })}
            className={`px-2 py-1 rounded text-[10px] font-semibold inline-flex items-center gap-1 whitespace-nowrap ${
              locked
                ? 'bg-amber-400 text-slate-950'
                : 'bg-white/[0.08] hover:bg-white/[0.15] text-slate-200'
            }`}
          >
            {locked ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
            {locked ? 'Locked' : 'Lock'}
          </button>
          {onTeleport && (
            <button
              type="button"
              onClick={onTeleport}
              className="px-2 py-1 rounded bg-white/[0.08] hover:bg-white/[0.15] text-slate-200 text-[10px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
            >
              <MapPin className="h-3 w-3" />
              Go
            </button>
          )}
          {onEnter && building.enterable && (
            <button
              type="button"
              onClick={onEnter}
              className="px-2 py-1 rounded bg-sky-500/20 hover:bg-sky-500/35 text-sky-200 text-[10px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
            >
              <DoorOpen className="h-3 w-3" />
              Enter
            </button>
          )}
          <button
            type="button"
            onClick={onDuplicate}
            className="px-2 py-1 rounded bg-cyan-500/20 hover:bg-cyan-500/35 text-cyan-200 text-[10px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
          >
            <Copy className="h-3 w-3" />
            Dup
          </button>
          {isBaseBuilding && onRestoreDefault && (
            <button
              type="button"
              onClick={onRestoreDefault}
              className="px-2 py-1 rounded bg-white/[0.08] hover:bg-white/[0.15] text-slate-300 text-[10px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
              title="Revert geometry and metadata to original city definition"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          )}
          {building.id !== 'shop' && (
            !confirmDelete ? (
              <button
                type="button"
                disabled={locked}
                onClick={() => setConfirmDelete(true)}
                className="px-2 py-1 rounded bg-rose-500/20 hover:bg-rose-500/35 disabled:opacity-35 text-rose-200 text-[10px] font-semibold inline-flex items-center gap-1 whitespace-nowrap"
              >
                <Trash2 className="h-3 w-3" />
                Delete
              </button>
            ) : (
              <button
                type="button"
                onClick={onDelete}
                className="px-2 py-1 rounded bg-rose-500 hover:bg-rose-400 text-white text-[10px] font-bold whitespace-nowrap"
              >
                Confirm Delete
              </button>
            )
          )}
        </div>
      </div>

      {/* Identity, Classification & Ownership */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <label className="col-span-2 flex flex-col gap-1">
          <span className="text-[10px] text-slate-400">Building Name</span>
          <div className="flex gap-1">
            <input
              type="text"
              disabled={locked}
              value={name}
              onChange={(e) => setName(e.target.value)}
              onBlur={() => {
                if (name.trim() && name !== building.name) onUpdateConfig({ name: name.trim() });
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && name.trim()) onUpdateConfig({ name: name.trim() });
              }}
              className="flex-1 h-7 px-2 rounded bg-[#090d16] border border-white/[0.12] text-[11px]"
            />
          </div>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[10px] text-slate-400">Type / Kind</span>
          <select
            disabled={locked}
            value={building.kind}
            onChange={(e) => onUpdateConfig({ kind: e.target.value as BuildingKind })}
            className="h-7 px-2 rounded bg-[#090d16] border border-white/[0.12] capitalize"
          >
            {KINDS.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[10px] text-slate-400">District</span>
          <select
            disabled={locked}
            value={building.districtId}
            onChange={(e) => onUpdateConfig({ districtId: e.target.value as DistrictId })}
            className="h-7 px-2 rounded bg-[#090d16] border border-white/[0.12]"
          >
            {DISTRICTS.map((d) => (
              <option key={d.id} value={d.id}>
                {d.shortName}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Spatial Position, Rotation, Dimensions & Floors */}
      <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 font-mono tabular-nums">
        <label className="flex flex-col gap-1">
          <span className="text-[10px] font-sans text-slate-400">Pos X</span>
          <input
            type="number"
            disabled={locked}
            step="0.5"
            value={Number(building.bodyPos[0].toFixed(1))}
            onChange={(e) => {
              const x = parseFloat(e.target.value);
              if (Number.isFinite(x)) onUpdateConfig({ x });
            }}
            className="h-7 px-2 rounded bg-[#090d16] border border-white/[0.12]"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[10px] font-sans text-slate-400">Pos Z</span>
          <input
            type="number"
            disabled={locked}
            step="0.5"
            value={Number(building.bodyPos[1].toFixed(1))}
            onChange={(e) => {
              const z = parseFloat(e.target.value);
              if (Number.isFinite(z)) onUpdateConfig({ z });
            }}
            className="h-7 px-2 rounded bg-[#090d16] border border-white/[0.12]"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[10px] font-sans text-slate-400">Rot°</span>
          <input
            type="number"
            disabled={locked}
            step="15"
            value={yawDeg}
            onChange={(e) => {
              const deg = parseFloat(e.target.value);
              if (Number.isFinite(deg)) onUpdateConfig({ rotY: (deg * Math.PI) / 180 });
            }}
            className="h-7 px-2 rounded bg-[#090d16] border border-white/[0.12]"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[10px] font-sans text-slate-400">Width</span>
          <input
            type="number"
            disabled={locked}
            min={3}
            max={60}
            step="0.5"
            value={Number(building.size[0].toFixed(1))}
            onChange={(e) => {
              const w = Math.max(3, parseFloat(e.target.value) || building.size[0]);
              onUpdateConfig({ size: [w, building.size[1], building.size[2]] });
            }}
            className="h-7 px-2 rounded bg-[#090d16] border border-white/[0.12]"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[10px] font-sans text-slate-400">Height</span>
          <input
            type="number"
            disabled={locked}
            min={3}
            max={80}
            step="0.5"
            value={Number(building.size[1].toFixed(1))}
            onChange={(e) => {
              const h = Math.max(3, parseFloat(e.target.value) || building.size[1]);
              onUpdateConfig({ size: [building.size[0], h, building.size[2]] });
            }}
            className="h-7 px-2 rounded bg-[#090d16] border border-white/[0.12]"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[10px] font-sans text-slate-400">Depth</span>
          <input
            type="number"
            disabled={locked}
            min={3}
            max={60}
            step="0.5"
            value={Number(building.size[2].toFixed(1))}
            onChange={(e) => {
              const d = Math.max(3, parseFloat(e.target.value) || building.size[2]);
              onUpdateConfig({ size: [building.size[0], building.size[1], d] });
            }}
            className="h-7 px-2 rounded bg-[#090d16] border border-white/[0.12]"
          />
        </label>
      </div>

      {/* Materials, Colors, Roof & Floors */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        <label className="flex flex-col gap-1">
          <span className="text-[10px] text-slate-400">Floors</span>
          <input
            type="number"
            disabled={locked}
            min={1}
            max={18}
            value={building.floors}
            onChange={(e) => {
              const fl = Math.max(1, Math.min(18, parseInt(e.target.value, 10) || 1));
              onUpdateConfig({ floors: fl, size: [building.size[0], Math.max(3.6, fl * 3.4), building.size[2]] });
            }}
            className="h-7 px-2 rounded bg-[#090d16] border border-white/[0.12] font-mono tabular-nums"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[10px] text-slate-400">Material</span>
          <select
            disabled={locked}
            value={matPreset}
            onChange={(e) => onUpdateConfig({ materialPreset: e.target.value as MaterialPresetId })}
            className="h-7 px-2 rounded bg-[#090d16] border border-white/[0.12] capitalize"
          >
            {MATERIALS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[10px] text-slate-400">Roof Style</span>
          <select
            disabled={locked}
            value={building.roofStyle}
            onChange={(e) => onUpdateConfig({ roofStyle: e.target.value as RoofStyle })}
            className="h-7 px-2 rounded bg-[#090d16] border border-white/[0.12] capitalize"
          >
            {ROOFS.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[10px] text-slate-400">Facade Color</span>
          <input
            type="color"
            disabled={locked}
            value={intToHex(building.bodyColor)}
            onChange={(e) => onUpdateConfig({ bodyColor: hexToInt(e.target.value) })}
            className="h-7 w-full rounded border border-white/[0.12] bg-[#090d16]"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[10px] text-slate-400">Accent / Trim</span>
          <input
            type="color"
            disabled={locked}
            value={intToHex(building.accentColor)}
            onChange={(e) => onUpdateConfig({ accentColor: hexToInt(e.target.value) })}
            className="h-7 w-full rounded border border-white/[0.12] bg-[#090d16]"
          />
        </label>
      </div>

      {/* Operations, Hours, Capacity & Interior */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        <label className="flex flex-col gap-1">
          <span className="text-[10px] text-slate-400">Interior</span>
          <select
            disabled={locked}
            value={building.interiorCategory}
            onChange={(e) => {
              const cat = e.target.value as InteriorCategory;
              onUpdateConfig({ interiorCategory: cat, enterable: cat !== 'none' });
            }}
            className="h-7 px-2 rounded bg-[#090d16] border border-white/[0.12] capitalize"
          >
            {INTERIORS.map((ic) => (
              <option key={ic} value={ic}>
                {ic}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[10px] text-slate-400">Open Hr</span>
          <input
            type="number"
            disabled={locked || building.is24h}
            min={0}
            max={23}
            value={building.openHour}
            onChange={(e) => onUpdateConfig({ openHour: Math.max(0, Math.min(23, parseInt(e.target.value, 10) || 0)) })}
            className="h-7 px-2 rounded bg-[#090d16] border border-white/[0.12] font-mono tabular-nums"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[10px] text-slate-400">Close Hr</span>
          <input
            type="number"
            disabled={locked || building.is24h}
            min={1}
            max={24}
            value={building.closeHour}
            onChange={(e) => onUpdateConfig({ closeHour: Math.max(1, Math.min(24, parseInt(e.target.value, 10) || 20)) })}
            className="h-7 px-2 rounded bg-[#090d16] border border-white/[0.12] font-mono tabular-nums"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[10px] text-slate-400">Staff Slots</span>
          <input
            type="number"
            disabled={locked}
            min={0}
            max={40}
            value={building.desiredStaff}
            onChange={(e) => onUpdateConfig({ desiredStaff: Math.max(0, parseInt(e.target.value, 10) || 0) })}
            className="h-7 px-2 rounded bg-[#090d16] border border-white/[0.12] font-mono tabular-nums"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[10px] text-slate-400">Res. Units</span>
          <input
            type="number"
            disabled={locked}
            min={0}
            max={60}
            value={building.residentialCapacity ?? 0}
            onChange={(e) => onUpdateConfig({ residentialCapacity: Math.max(0, parseInt(e.target.value, 10) || 0) })}
            className="h-7 px-2 rounded bg-[#090d16] border border-white/[0.12] font-mono tabular-nums"
          />
        </label>
      </div>

      {/* Ownership, Maintenance Condition & 24h toggle */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
        <label className="flex flex-col gap-1">
          <span className="text-[10px] text-slate-400">Owner / Operator</span>
          <input
            type="text"
            disabled={locked}
            value={ownerName}
            onChange={(e) => setOwnerName(e.target.value)}
            onBlur={() => onUpdateConfig({ ownerName: ownerName.trim() || 'Municipal / Private' })}
            className="h-7 px-2 rounded bg-[#090d16] border border-white/[0.12]"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="flex justify-between text-[10px] text-slate-400">
            <span>Condition</span>
            <strong className="font-mono tabular-nums text-sky-300">
              {building.maintenanceCondition ?? 100}%
            </strong>
          </span>
          <input
            type="range"
            disabled={locked}
            min={10}
            max={100}
            step={5}
            value={building.maintenanceCondition ?? 100}
            onChange={(e) => onUpdateConfig({ maintenanceCondition: parseInt(e.target.value, 10) })}
            className="accent-sky-400"
          />
        </label>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={locked}
            onClick={() => onUpdateConfig({ is24h: !building.is24h })}
            className={`flex-1 h-7 rounded font-mono text-[10.5px] font-semibold ${
              building.is24h
                ? 'bg-emerald-500/20 border border-emerald-400/50 text-emerald-200'
                : 'bg-white/[0.06] border border-white/[0.1] text-slate-300'
            }`}
          >
            {building.is24h ? '24/7 Open' : 'Scheduled'}
          </button>
          <button
            type="button"
            disabled={locked}
            onClick={() => onUpdateConfig({ enterable: !building.enterable })}
            className={`flex-1 h-7 rounded font-mono text-[10.5px] font-semibold ${
              building.enterable
                ? 'bg-sky-500/20 border border-sky-400/50 text-sky-200'
                : 'bg-white/[0.06] border border-white/[0.1] text-slate-400'
            }`}
          >
            {building.enterable ? 'Enterable' : 'Exterior'}
          </button>
        </div>
      </div>

      {/* Finance & Operating Status Bar (for non-home buildings) */}
      {building.kind !== 'home' && finance && onUpdateFinance && (
        <div className="rounded-lg border border-white/[0.08] bg-[#090d16] px-2.5 py-2 flex flex-wrap items-center justify-between gap-2 text-[10.5px] font-mono tabular-nums">
          <div className="flex items-center gap-3 text-slate-300">
            <span>
              Cash <strong className="text-emerald-300">{formatWholeDollars(finance.treasuryCents)}</strong>
            </span>
            <span>
              Stock <strong className="text-amber-300">{finance.inventory ?? 0}/{finance.maxInventory ?? 100}</strong>
            </span>
            <span>
              Price <strong className="text-sky-300">{(finance.priceMultiplier ?? 1).toFixed(2)}×</strong>
            </span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onUpdateFinance({ closedForBusiness: !finance.closedForBusiness })}
              className={`px-2 py-1 rounded text-[10px] font-bold whitespace-nowrap ${
                finance.closedForBusiness
                  ? 'bg-rose-500/25 text-rose-200 border border-rose-400/40'
                  : 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
              }`}
            >
              {finance.closedForBusiness ? 'Closed (Reopen)' : 'Operating (Close)'}
            </button>
            <button
              type="button"
              onClick={() => onUpdateFinance({ inventory: finance.maxInventory ?? 120 })}
              className="px-2 py-1 rounded bg-amber-500/20 text-amber-200 text-[10px] whitespace-nowrap"
            >
              Fill Stock
            </button>
            <button
              type="button"
              onClick={() => onUpdateFinance({ treasuryCents: finance.treasuryCents + 200000 })}
              className="px-2 py-1 rounded bg-emerald-500/20 text-emerald-200 text-[10px] whitespace-nowrap"
            >
              +$2k
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
