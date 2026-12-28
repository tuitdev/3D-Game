import { useEffect, useMemo, useState } from 'react';
import { FolderTree, Plus, Search, Sparkles, Trash2 } from 'lucide-react';
import {
  ALL_ASSET_CATEGORIES,
  ASSET_CATEGORY_META,
  worldAssetRegistry,
} from '../data/worldAssetLibrary';
import { formatWholeDollars } from '../data/economyConfig';
import {
  MaterialPresetId,
  PlacedColliderKind,
  WorldAssetCategory,
  WorldAssetDefinition,
} from '../types/vending';
import { AssetPreviewThumb } from './AssetPreviewThumb';

interface AdminAssetLibraryProps {
  armedAssetId: string | null;
  onArmAsset: (assetId: string) => void;
  onSpawnNear: (assetId: string) => void;
  onRegisterCustomAsset?: (asset: WorldAssetDefinition) => void;
  onDeleteCustomAsset?: (assetId: string) => void;
  compact?: boolean;
}

const MATERIAL_OPTIONS: MaterialPresetId[] = [
  'concrete',
  'brick',
  'marble',
  'limestone',
  'stucco',
  'wood',
  'metal',
  'glass',
];

const COLLIDER_OPTIONS: PlacedColliderKind[] = [
  'furniture',
  'building',
  'wall',
  'fence',
  'tree',
  'lamp',
  'fountain',
  'vehicle_parked',
  'none',
];

export function AdminAssetLibrary({
  armedAssetId,
  onArmAsset,
  onSpawnNear,
  onRegisterCustomAsset,
  onDeleteCustomAsset,
  compact = false,
}: AdminAssetLibraryProps) {
  const [assets, setAssets] = useState<WorldAssetDefinition[]>(() => worldAssetRegistry.getAll());
  const [category, setCategory] = useState<WorldAssetCategory | 'all' | 'custom'>('all');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'name' | 'cost' | 'size'>('name');
  const [showCreator, setShowCreator] = useState(false);

  // Custom Asset Creator Form state
  const [cName, setCName] = useState('Custom Plaza Block');
  const [cCat, setCCat] = useState<WorldAssetCategory>('decorations');
  const [cWidth, setCWidth] = useState('2.5');
  const [cHeight, setCHeight] = useState('2.0');
  const [cDepth, setCDepth] = useState('2.5');
  const [cColor, setCColor] = useState('#38bdf8');
  const [cAccent, setCAccent] = useState('#f59e0b');
  const [cMaterial, setCMaterial] = useState<MaterialPresetId>('concrete');
  const [cCollider, setCCollider] = useState<PlacedColliderKind>('furniture');

  useEffect(() => worldAssetRegistry.subscribe(setAssets), []);

  const counts = useMemo(() => {
    const map: Record<string, number> = { all: assets.length, custom: 0 };
    for (const c of ALL_ASSET_CATEGORIES) map[c] = 0;
    for (const a of assets) {
      map[a.category] = (map[a.category] ?? 0) + 1;
      if (a.custom) map.custom += 1;
    }
    return map;
  }, [assets]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = assets.filter((a) => {
      if (category === 'custom' && !a.custom) return false;
      if (category !== 'all' && category !== 'custom' && a.category !== category) return false;
      if (!q) return true;
      return (
        a.name.toLowerCase().includes(q) ||
        a.subcategory.toLowerCase().includes(q) ||
        a.description.toLowerCase().includes(q) ||
        a.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'cost') return b.costCents - a.costCents;
      if (sortBy === 'size') {
        const va = a.defaultSize[0] * a.defaultSize[1] * a.defaultSize[2];
        const vb = b.defaultSize[0] * b.defaultSize[1] * b.defaultSize[2];
        return vb - va;
      }
      return a.name.localeCompare(b.name);
    });
  }, [assets, category, search, sortBy]);

  const handleCreateCustom = () => {
    if (!onRegisterCustomAsset) return;
    const w = Math.max(0.4, Math.min(40, parseFloat(cWidth) || 2));
    const h = Math.max(0.2, Math.min(40, parseFloat(cHeight) || 2));
    const d = Math.max(0.4, Math.min(40, parseFloat(cDepth) || 2));
    const def: WorldAssetDefinition = {
      id: `custom_asset_${Date.now().toString(36)}`,
      name: cName.trim() || 'Custom Asset',
      category: cCat,
      subcategory: 'Custom Preset',
      description: `Administrator preset (${w.toFixed(1)}×${h.toFixed(1)}×${d.toFixed(1)}m · ${cMaterial}).`,
      defaultSize: [w, h, d],
      defaultColor: parseInt(cColor.replace('#', ''), 16) || 0x38bdf8,
      accentColor: parseInt(cAccent.replace('#', ''), 16) || 0xf59e0b,
      materialPreset: cMaterial,
      colliderKind: cCollider,
      costCents: 25000,
      buildingKind: cCat === 'buildings' ? 'shop' : undefined,
      roofStyle: cCat === 'buildings' ? 'flat' : undefined,
      floors: cCat === 'buildings' ? Math.max(1, Math.round(h / 3.4)) : undefined,
      vehicleKind: cCat === 'vehicles' ? 'car' : undefined,
      tags: ['custom', cCat, cMaterial],
      custom: true,
    };
    onRegisterCustomAsset(def);
    setShowCreator(false);
    setCategory(cCat);
  };

  return (
    <div className="flex flex-col gap-2.5 text-slate-100">
      {/* Top Filter / Search Bar */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[170px]">
          <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search buildings, trees, roads, furniture, vehicles..."
            className="w-full h-8 pl-8 pr-2 rounded-lg bg-[#0d1320] border border-white/[0.1] text-[11px] text-slate-100"
          />
        </div>
        {!compact && (
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
            className="h-8 px-2.5 rounded-lg bg-[#0d1320] border border-white/[0.1] text-[11px] text-slate-200"
          >
            <option value="name">Sort: Name</option>
            <option value="size">Sort: Volume</option>
            <option value="cost">Sort: Cost</option>
          </select>
        )}
        {onRegisterCustomAsset && !compact && (
          <button
            type="button"
            onClick={() => setShowCreator((v) => !v)}
            className="h-8 px-3 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Custom Asset
          </button>
        )}
      </div>

      {/* Optional Custom Asset Creator */}
      {showCreator && onRegisterCustomAsset && (
        <div className="rounded-lg border border-cyan-400/35 bg-[#101828] p-3 flex flex-col gap-2.5 text-[11px]">
          <div className="flex items-center justify-between gap-2">
            <span className="font-bold text-cyan-200 inline-flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Save Custom Kitbash Asset Preset
            </span>
            <button
              type="button"
              onClick={() => setShowCreator(false)}
              className="text-slate-400 hover:text-white text-[10.5px]"
            >
              Close
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <label className="col-span-2 flex flex-col gap-1">
              <span className="text-[10px] text-slate-400">Preset Name</span>
              <input
                type="text"
                value={cName}
                onChange={(e) => setCName(e.target.value)}
                className="h-7 px-2 rounded bg-[#090d16] border border-white/[0.12] text-[11px]"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[10px] text-slate-400">Category</span>
              <select
                value={cCat}
                onChange={(e) => setCCat(e.target.value as WorldAssetCategory)}
                className="h-7 px-2 rounded bg-[#090d16] border border-white/[0.12] text-[11px]"
              >
                {ALL_ASSET_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {ASSET_CATEGORY_META[c].shortLabel}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[10px] text-slate-400">Collider</span>
              <select
                value={cCollider}
                onChange={(e) => setCCollider(e.target.value as PlacedColliderKind)}
                className="h-7 px-2 rounded bg-[#090d16] border border-white/[0.12] text-[11px]"
              >
                {COLLIDER_OPTIONS.map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[10px] text-slate-400">Width (m)</span>
              <input
                type="number"
                step="0.2"
                value={cWidth}
                onChange={(e) => setCWidth(e.target.value)}
                className="h-7 px-2 rounded bg-[#090d16] border border-white/[0.12] font-mono tabular-nums"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[10px] text-slate-400">Height (m)</span>
              <input
                type="number"
                step="0.2"
                value={cHeight}
                onChange={(e) => setCHeight(e.target.value)}
                className="h-7 px-2 rounded bg-[#090d16] border border-white/[0.12] font-mono tabular-nums"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[10px] text-slate-400">Depth (m)</span>
              <input
                type="number"
                step="0.2"
                value={cDepth}
                onChange={(e) => setCDepth(e.target.value)}
                className="h-7 px-2 rounded bg-[#090d16] border border-white/[0.12] font-mono tabular-nums"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[10px] text-slate-400">Material</span>
              <select
                value={cMaterial}
                onChange={(e) => setCMaterial(e.target.value as MaterialPresetId)}
                className="h-7 px-2 rounded bg-[#090d16] border border-white/[0.12]"
              >
                {MATERIAL_OPTIONS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-3">
              <label className="inline-flex items-center gap-1.5 text-[10.5px] text-slate-300">
                <span>Body</span>
                <input
                  type="color"
                  value={cColor}
                  onChange={(e) => setCColor(e.target.value)}
                  className="h-6 w-8 rounded border border-white/20 bg-transparent"
                />
              </label>
              <label className="inline-flex items-center gap-1.5 text-[10.5px] text-slate-300">
                <span>Trim</span>
                <input
                  type="color"
                  value={cAccent}
                  onChange={(e) => setCAccent(e.target.value)}
                  className="h-6 w-8 rounded border border-white/20 bg-transparent"
                />
              </label>
            </div>
            <button
              type="button"
              onClick={handleCreateCustom}
              className="h-7 px-3 rounded bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold text-[10.5px] whitespace-nowrap"
            >
              Save to Library
            </button>
          </div>
        </div>
      )}

      {/* Blender-Inspired Kitbash Split Layout: Left Category Tree + Right Isometric Asset Grid */}
      <div className={`flex ${compact ? 'flex-col' : 'flex-col md:flex-row'} gap-2.5`}>
        {/* Category Tree */}
        <div
          className={
            compact
              ? 'flex items-center gap-1 overflow-x-auto pb-1 border-b border-white/[0.08]'
              : 'flex md:flex-col gap-1 overflow-x-auto md:w-[172px] shrink-0 md:border-r md:border-white/[0.08] md:pr-2'
          }
        >
          {!compact && (
            <div className="flex items-center gap-1.5 px-2 py-1 text-[10.5px] font-semibold text-slate-400">
              <FolderTree className="h-3.5 w-3.5" aria-hidden="true" />
              <span>City Kitbash</span>
            </div>
          )}
          {(
            [
              { id: 'all', label: 'All Assets', count: counts.all },
              ...ALL_ASSET_CATEGORIES.map((c) => ({
                id: c,
                label: ASSET_CATEGORY_META[c].shortLabel,
                count: counts[c] ?? 0,
              })),
              { id: 'custom', label: 'Custom', count: counts.custom },
            ] as Array<{ id: WorldAssetCategory | 'all' | 'custom'; label: string; count: number }>
          ).map((row) => {
            const active = category === row.id;
            return (
              <button
                key={row.id}
                type="button"
                onClick={() => setCategory(row.id)}
                className={`px-2.5 py-1.5 rounded-md text-[11px] flex items-center justify-between gap-2 transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-sky-500/20 border border-sky-400/50 text-white font-semibold'
                    : 'text-slate-300 hover:bg-white/[0.05] border border-transparent'
                }`}
              >
                <span>{row.label}</span>
                <span className="font-mono tabular-nums text-[10px] text-slate-400">{row.count}</span>
              </button>
            );
          })}
        </div>

        {/* Asset Grid */}
        <div className="flex-1 min-w-0">
          {filtered.length === 0 ? (
            <div className="rounded-lg border border-white/[0.08] bg-[#0d1320] p-6 text-center text-xs text-slate-400">
              No assets matched &ldquo;{search}&rdquo;. Clear the search filter or save a custom preset.
            </div>
          ) : compact ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5 max-h-[190px] overflow-y-auto pr-1">
              {filtered.map((asset) => {
                const armed = armedAssetId === asset.id;
                return (
                  <button
                    key={asset.id}
                    type="button"
                    onClick={() => onArmAsset(asset.id)}
                    className={`rounded-lg border p-1.5 flex items-center gap-2 text-left transition-colors ${
                      armed
                        ? 'bg-sky-500/20 border-sky-400 text-white'
                        : 'bg-[#0f1624] hover:bg-[#162033] border-white/[0.08] text-slate-200'
                    }`}
                  >
                    <AssetPreviewThumb asset={asset} compact />
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] font-semibold truncate">{asset.name}</div>
                      <div className="text-[9.5px] font-mono tabular-nums text-slate-400 truncate">
                        {asset.defaultSize[0]}×{asset.defaultSize[2]}m · {ASSET_CATEGORY_META[asset.category].shortLabel}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
              {filtered.map((asset) => {
                const armed = armedAssetId === asset.id;
                return (
                  <div
                    key={asset.id}
                    className={`rounded-lg border p-2 flex flex-col gap-1.5 transition-colors ${
                      armed
                        ? 'bg-sky-500/15 border-sky-400/70'
                        : 'bg-[#0f1624] border-white/[0.08] hover:border-white/[0.18]'
                    }`}
                  >
                    <AssetPreviewThumb asset={asset} />
                    <div className="min-w-0">
                      <div className="text-[11.5px] font-semibold text-slate-100 truncate">
                        {asset.name}
                      </div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {asset.subcategory} · {asset.defaultSize[0]}×{asset.defaultSize[1]}×{asset.defaultSize[2]}m ·{' '}
                        <span className="font-mono tabular-nums text-emerald-300">
                          {formatWholeDollars(asset.costCents)}
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 pt-0.5">
                      <button
                        type="button"
                        onClick={() => onArmAsset(asset.id)}
                        className={`flex-1 py-1 px-2 rounded text-[10.5px] font-semibold whitespace-nowrap ${
                          armed
                            ? 'bg-amber-400 text-slate-950'
                            : 'bg-sky-500/20 hover:bg-sky-500/35 text-sky-200 border border-sky-400/30'
                        }`}
                      >
                        {armed ? 'Click Ground' : 'Place in 3D'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onSpawnNear(asset.id)}
                        className="py-1 px-2 rounded bg-white/[0.07] hover:bg-white/[0.14] text-slate-200 text-[10.5px] font-semibold whitespace-nowrap"
                        title="Spawn immediately near current camera"
                      >
                        Spawn
                      </button>
                      {asset.custom && onDeleteCustomAsset && (
                        <button
                          type="button"
                          onClick={() => onDeleteCustomAsset(asset.id)}
                          className="p-1 rounded bg-rose-500/15 hover:bg-rose-500/30 text-rose-300"
                          aria-label={`Delete custom asset ${asset.name}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
