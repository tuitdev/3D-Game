import { useState } from 'react';
import { Box, Building2, Layers, Plus, Save, Sparkles } from 'lucide-react';
import { DISTRICTS, getBuildingDef } from '../data/citySimulation';
import { worldAssetRegistry } from '../data/worldAssetLibrary';
import { VendingShopScene } from '../three/VendingShopScene';
import {
  BuildingDef,
  BuildingFinanceState,
  BuildingId,
  BuildingKind,
  DistrictId,
  InteriorCategory,
  MaterialPresetId,
  RoofStyle,
} from '../types/vending';

interface AdminBuildingStudioProps {
  scene: VendingShopScene | null;
  finances: Record<string, BuildingFinanceState>;
  onRefresh: () => void;
  onNotify: (msg: string) => void;
}

const MATERIALS: MaterialPresetId[] = ['concrete', 'brick', 'marble', 'limestone', 'stucco', 'wood', 'metal', 'glass'];
const ROOFS: RoofStyle[] = ['flat', 'pitched', 'mansard', 'dome', 'sawtooth', 'terrace'];
const KINDS: BuildingKind[] = ['shop', 'workplace', 'service', 'home', 'recreation', 'transit', 'landmark', 'religious'];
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

export function AdminBuildingStudio({ scene, finances, onRefresh, onNotify }: AdminBuildingStudioProps) {
  const [bName, setBName] = useState('Modular Apex Tower');
  const [districtId, setDistrictId] = useState<DistrictId>('business');
  const [kind, setKind] = useState<BuildingKind>('shop');
  const [floors, setFloors] = useState('5');
  const [width, setWidth] = useState('12');
  const [depth, setDepth] = useState('12');
  const [material, setMaterial] = useState<MaterialPresetId>('marble');
  const [roof, setRoof] = useState<RoofStyle>('mansard');
  const [interior, setInterior] = useState<InteriorCategory>('retail');
  const [bodyHex, setBodyHex] = useState('#f8fafc');
  const [accentHex, setAccentHex] = useState('#2563eb');
  const [staff, setStaff] = useState('6');
  const [residential, setResidential] = useState('0');

  const handleConstructBuilding = () => {
    if (!scene) return;
    const sim = scene.getCitySim();
    if (!sim) return;

    const w = Math.max(4, Math.min(40, parseFloat(width) || 10));
    const d = Math.max(4, Math.min(40, parseFloat(depth) || 10));
    const fl = Math.max(1, Math.min(20, parseInt(floors, 10) || 3));
    const st = Math.max(0, parseInt(staff, 10) || 2);
    const resCap = Math.max(0, parseInt(residential, 10) || (kind === 'home' ? 8 : 0));

    // Place near camera or center of district
    const res = sim.worldEditor.createBuildingFromAsset(
      'bldg_corner_bistro',
      0,
      120,
      sim.day,
      sim.hybrid,
      finances,
      sim.society,
      bName.trim() || 'Custom Studio Building'
    );

    if (res.ok && res.building) {
      // Configure newly created building with studio parameters
      scene.configureBuildingFromEditor(res.building.id, {
        name: bName.trim(),
        districtId,
        kind,
        floors: fl,
        size: [w, fl * 3.4, d],
        materialPreset: material,
        roofStyle: roof,
        interiorCategory: interior,
        bodyColor: parseInt(bodyHex.replace('#', ''), 16) || 0xf8fafc,
        accentColor: parseInt(accentHex.replace('#', ''), 16) || 0x2563eb,
        desiredStaff: st,
        residentialCapacity: resCap,
      });

      onRefresh();
      onNotify(`Constructed custom building "${bName}" successfully!`);
    } else {
      onNotify(res.message || 'Failed to construct building.');
    }
  };

  return (
    <div className="flex flex-col gap-3 text-[11px] text-slate-100">
      <div className="rounded-lg border border-cyan-400/35 bg-[#0f1624] p-3.5 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] pb-2">
          <span className="font-bold text-cyan-200 inline-flex items-center gap-1.5 text-xs">
            <Building2 className="h-4 w-4 text-cyan-400" />
            Advanced Building Creation Studio (Modular Components)
          </span>
          <span className="font-mono text-[10px] text-slate-400">Kitbash & Parametric Synthesis</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <label className="col-span-2 flex flex-col gap-1">
            <span className="text-[10px] text-slate-400">Building Name</span>
            <input
              type="text"
              value={bName}
              onChange={(e) => setBName(e.target.value)}
              className="h-8 px-2.5 rounded bg-[#090d16] border border-white/[0.12] text-xs font-semibold"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[10px] text-slate-400">District</span>
            <select
              value={districtId}
              onChange={(e) => setDistrictId(e.target.value as DistrictId)}
              className="h-8 px-2 rounded bg-[#090d16] border border-white/[0.12]"
            >
              {Object.entries(DISTRICTS).map(([k, d]) => (
                <option key={k} value={k}>
                  {d.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <label className="flex flex-col gap-1">
            <span className="text-[10px] text-slate-400">Building Kind</span>
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as BuildingKind)}
              className="h-7 px-2 rounded bg-[#090d16] border border-white/[0.12]"
            >
              {KINDS.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[10px] text-slate-400">Floors</span>
            <input
              type="number"
              min="1"
              max="25"
              value={floors}
              onChange={(e) => setFloors(e.target.value)}
              className="h-7 px-2 rounded bg-[#090d16] border border-white/[0.12] font-mono tabular-nums"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[10px] text-slate-400">Width (m)</span>
            <input
              type="number"
              min="4"
              max="40"
              value={width}
              onChange={(e) => setWidth(e.target.value)}
              className="h-7 px-2 rounded bg-[#090d16] border border-white/[0.12] font-mono tabular-nums"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[10px] text-slate-400">Depth (m)</span>
            <input
              type="number"
              min="4"
              max="40"
              value={depth}
              onChange={(e) => setDepth(e.target.value)}
              className="h-7 px-2 rounded bg-[#090d16] border border-white/[0.12] font-mono tabular-nums"
            />
          </label>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          <label className="flex flex-col gap-1">
            <span className="text-[10px] text-slate-400">Material Preset</span>
            <select
              value={material}
              onChange={(e) => setMaterial(e.target.value as MaterialPresetId)}
              className="h-7 px-2 rounded bg-[#090d16] border border-white/[0.12]"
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
              value={roof}
              onChange={(e) => setRoof(e.target.value as RoofStyle)}
              className="h-7 px-2 rounded bg-[#090d16] border border-white/[0.12]"
            >
              {ROOFS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[10px] text-slate-400">Interior Layout</span>
            <select
              value={interior}
              onChange={(e) => setInterior(e.target.value as InteriorCategory)}
              className="h-7 px-2 rounded bg-[#090d16] border border-white/[0.12]"
            >
              {INTERIORS.map((it) => (
                <option key={it} value={it}>
                  {it}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-white/[0.08]">
          <div className="flex items-center gap-3">
            <label className="inline-flex items-center gap-1.5 text-[10.5px] text-slate-300">
              <span>Facade</span>
              <input
                type="color"
                value={bodyHex}
                onChange={(e) => setBodyHex(e.target.value)}
                className="h-6 w-8 rounded border border-white/20 bg-transparent"
              />
            </label>
            <label className="inline-flex items-center gap-1.5 text-[10.5px] text-slate-300">
              <span>Accent</span>
              <input
                type="color"
                value={accentHex}
                onChange={(e) => setAccentHex(e.target.value)}
                className="h-6 w-8 rounded border border-white/20 bg-transparent"
              />
            </label>
          </div>
          <button
            type="button"
            onClick={handleConstructBuilding}
            className="h-8 px-4 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 shadow-lg whitespace-nowrap"
          >
            <Plus className="h-4 w-4" />
            Construct & Place Building
          </button>
        </div>
      </div>
    </div>
  );
}
