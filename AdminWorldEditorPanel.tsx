import { useRef, useState } from 'react';
import {
  AlertTriangle,
  Clipboard,
  Copy,
  Crosshair,
  Download,
  ExternalLink,
  FolderOpen,
  Grid,
  Lock,
  Magnet,
  MousePointer,
  Move,
  Redo2,
  RotateCw,
  Save,
  Maximize2,
  Trash2,
  Undo2,
  Upload,
} from 'lucide-react';
import { getBuildingDef, getMasterBuildingDef } from '../data/citySimulation';
import { CitySimulation } from '../simulation/citySim';
import { VendingShopScene } from '../three/VendingShopScene';
import {
  CityVehicleSpec,
  MaterialPresetId,
  PlacedColliderKind,
  WorldEditorTool,
  WorldEditorUiSnapshot,
} from '../types/vending';
import { AdminAssetLibrary } from './AdminAssetLibrary';
import { AdminBuildingInspector } from './AdminBuildingInspector';

interface AdminWorldEditorPanelProps {
  scene: VendingShopScene | null;
  sim: CitySimulation | null;
  worldEditor?: WorldEditorUiSnapshot;
  onRefresh: () => void;
  onNotify: (msg: string) => void;
  onLaunch3DEditor: () => void;
  onTeleportBuilding: (buildingId: string) => void;
  onEnterBuilding: (buildingId: string) => void;
  onPersistNow: () => void;
}

function intToHex(n: number): string {
  return `#${(n >>> 0).toString(16).padStart(6, '0').slice(-6)}`;
}

function hexToInt(hex: string): number {
  const val = parseInt(hex.replace('#', ''), 16);
  return Number.isFinite(val) ? val : 0x3b82f6;
}

const MATERIALS: MaterialPresetId[] = ['concrete', 'brick', 'marble', 'limestone', 'stucco', 'wood', 'metal', 'glass'];
const COLLIDERS: PlacedColliderKind[] = ['furniture', 'building', 'wall', 'fence', 'tree', 'lamp', 'fountain', 'vehicle_parked', 'none'];

export function AdminWorldEditorPanel({
  scene,
  sim,
  worldEditor,
  onRefresh,
  onNotify,
  onLaunch3DEditor,
  onTeleportBuilding,
  onEnterBuilding,
  onPersistNow,
}: AdminWorldEditorPanelProps) {
  const [subTab, setSubTab] = useState<'inspector' | 'outliner' | 'layouts'>('inspector');
  const [layoutName, setLayoutName] = useState('');
  const importRef = useRef<HTMLInputElement | null>(null);

  const ed = sim?.worldEditor;
  const snap = worldEditor ?? scene?.buildWorldEditorSnapshot();
  const selection = snap?.selection ?? [];
  const primary = selection[0] ?? null;

  const selectedObject =
    primary?.kind === 'object' ? ed?.placedObjects.find((o) => o.id === primary.id) ?? null : null;
  const selectedBuilding =
    primary?.kind === 'building' ? getBuildingDef(primary.id) : null;
  const vehicleSpecs = scene?.getVehicleSpecs() ?? [];
  const selectedVehicle =
    primary?.kind === 'vehicle' ? vehicleSpecs.find((v) => v.id === primary.id) ?? null : null;

  const handleExportLayoutJson = () => {
    if (!ed || !sim) return;
    const data = ed.saveLayout(layoutName.trim() || `City_Layout_D${sim.day}`, sim.day, sim.hybrid);
    try {
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${data.name.replace(/[^a-z0-9_-]+/gi, '_')}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      onNotify(`Saved & exported "${data.name}"`);
    } catch {
      onNotify(`Saved layout "${data.name}"`);
    }
    onPersistNow();
    onRefresh();
  };

  const handleImportLayoutJson = async (file: File | undefined) => {
    if (!file || !ed || !sim || !scene) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!parsed || !Array.isArray(parsed.placedObjects)) {
        onNotify('Invalid world layout JSON file');
        return;
      }
      ed.savedLayouts = [
        {
          id: `layout_${Date.now().toString(36)}`,
          name: parsed.name || file.name.replace(/\.json$/i, ''),
          savedAt: new Date().toLocaleString(),
          day: parsed.day ?? sim.day,
          placedObjects: parsed.placedObjects,
          buildingOverrides: parsed.buildingOverrides ?? {},
          vehicleOverrides: parsed.vehicleOverrides ?? {},
          customVehicles: parsed.customVehicles ?? [],
          customBuildings: parsed.customBuildings ?? [],
          customRoads: parsed.customRoads ?? [],
        },
        ...ed.savedLayouts,
      ].slice(0, 12);
      const importedId = ed.savedLayouts[0].id;
      scene.loadWorldLayout(importedId);
      onPersistNow();
      onRefresh();
      onNotify(`Imported & applied "${ed.savedLayouts[0].name}"`);
    } catch {
      onNotify('Could not read layout JSON file');
    }
  };

  return (
    <div className="flex flex-col gap-3 text-[11px] text-slate-100">
      {/* Command Toolbar */}
      <div className="rounded-lg border border-white/[0.08] bg-[#0f1624] p-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={onLaunch3DEditor}
            className="h-8 px-3 rounded-md bg-sky-400 hover:bg-sky-300 text-slate-950 font-bold text-[11px] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            {snap?.editorActive ? 'In 3D Viewport Editor' : 'Open 3D Viewport Editor'}
          </button>

          {(
            [
              { id: 'select', label: 'Select', icon: MousePointer },
              { id: 'move', label: 'Move', icon: Move },
              { id: 'rotate', label: 'Rotate', icon: RotateCw },
              { id: 'scale', label: 'Scale', icon: Maximize2 },
            ] as Array<{ id: WorldEditorTool; label: string; icon: typeof Move }>
          ).map((t) => {
            const Icon = t.icon;
            const active = snap?.activeTool === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => scene?.setWorldEditorTool(t.id)}
                className={`h-8 px-2.5 rounded-md text-[10.5px] font-semibold inline-flex items-center gap-1 whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-cyan-400/25 border border-cyan-400/70 text-white'
                    : 'bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-slate-300'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            onClick={() => scene?.updateGridSnapSettings({ gridEnabled: !snap?.gridEnabled })}
            className={`h-8 px-2 rounded-md text-[10.5px] font-mono inline-flex items-center gap-1 whitespace-nowrap ${
              snap?.gridEnabled ? 'bg-sky-500/20 text-sky-200 border border-sky-400/40' : 'bg-white/[0.05] text-slate-400 border border-white/[0.08]'
            }`}
          >
            <Grid className="h-3 w-3" />
            Grid
          </button>
          <button
            type="button"
            onClick={() => scene?.updateGridSnapSettings({ snapEnabled: !snap?.snapEnabled })}
            className={`h-8 px-2 rounded-md text-[10.5px] font-mono inline-flex items-center gap-1 whitespace-nowrap ${
              snap?.snapEnabled ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40' : 'bg-white/[0.05] text-slate-400 border border-white/[0.08]'
            }`}
          >
            <Magnet className="h-3 w-3" />
            Snap {snap?.gridSize ?? 1}m
          </button>
          <select
            value={snap?.gridSize ?? 1}
            onChange={(e) => scene?.updateGridSnapSettings({ gridSize: parseFloat(e.target.value) })}
            className="h-8 px-1.5 rounded-md bg-[#090d16] border border-white/[0.1] font-mono text-[10.5px]"
            aria-label="Snap grid increment"
          >
            <option value={0.5}>0.5m</option>
            <option value={1}>1m</option>
            <option value={2}>2m</option>
            <option value={4}>4m</option>
          </select>
          <select
            value={snap?.angleSnapDeg ?? 15}
            onChange={(e) => scene?.updateGridSnapSettings({ angleSnapDeg: parseInt(e.target.value, 10) })}
            className="h-8 px-1.5 rounded-md bg-[#090d16] border border-white/[0.1] font-mono text-[10.5px]"
            aria-label="Rotation snap angle"
          >
            <option value={15}>15°</option>
            <option value={45}>45°</option>
            <option value={90}>90°</option>
          </select>
        </div>
      </div>

      {/* Undo/Redo + Multi-Select Clipboard Row */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
        <div className="flex flex-wrap items-center gap-1">
          <button
            type="button"
            disabled={!snap?.canUndo}
            onClick={() => {
              const lbl = scene?.undoWorldEdit();
              onRefresh();
              if (lbl) onNotify(`Undid: ${lbl}`);
            }}
            className="h-7 px-2.5 rounded bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-35 inline-flex items-center gap-1 whitespace-nowrap"
          >
            <Undo2 className="h-3.5 w-3.5" />
            Undo
          </button>
          <button
            type="button"
            disabled={!snap?.canRedo}
            onClick={() => {
              const lbl = scene?.redoWorldEdit();
              onRefresh();
              if (lbl) onNotify(`Redid: ${lbl}`);
            }}
            className="h-7 px-2.5 rounded bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-35 inline-flex items-center gap-1 whitespace-nowrap"
          >
            <Redo2 className="h-3.5 w-3.5" />
            Redo
          </button>
          <button
            type="button"
            disabled={selection.length === 0}
            onClick={() => {
              const cnt = scene?.copyEditorSelection() ?? 0;
              onNotify(`Copied ${cnt} item(s)`);
            }}
            className="h-7 px-2.5 rounded bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-35 inline-flex items-center gap-1 whitespace-nowrap"
          >
            <Clipboard className="h-3.5 w-3.5" />
            Copy
          </button>
          <button
            type="button"
            disabled={(snap?.clipboardCount ?? 0) === 0}
            onClick={() => {
              scene?.pasteEditorSelection();
              onPersistNow();
              onRefresh();
              onNotify('Pasted from clipboard');
            }}
            className="h-7 px-2.5 rounded bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-35 whitespace-nowrap"
          >
            Paste ({snap?.clipboardCount ?? 0})
          </button>
          <button
            type="button"
            disabled={selection.length === 0}
            onClick={() => {
              scene?.duplicateEditorSelection();
              onPersistNow();
              onRefresh();
            }}
            className="h-7 px-2.5 rounded bg-cyan-500/20 hover:bg-cyan-500/35 disabled:opacity-35 text-cyan-200 inline-flex items-center gap-1 whitespace-nowrap"
          >
            <Copy className="h-3.5 w-3.5" />
            Dup
          </button>
          <button
            type="button"
            disabled={selection.length === 0}
            onClick={() => {
              scene?.toggleLockEditorSelection();
              onRefresh();
            }}
            className="h-7 px-2.5 rounded bg-white/[0.06] hover:bg-white/[0.12] disabled:opacity-35 inline-flex items-center gap-1 whitespace-nowrap"
          >
            <Lock className="h-3.5 w-3.5" />
            Lock/Unlock
          </button>
          <button
            type="button"
            disabled={selection.length === 0}
            onClick={() => {
              scene?.deleteEditorSelection();
              onPersistNow();
              onRefresh();
            }}
            className="h-7 px-2.5 rounded bg-rose-500/20 hover:bg-rose-500/35 disabled:opacity-35 text-rose-200 inline-flex items-center gap-1 whitespace-nowrap"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Delete ({selection.length})
          </button>
        </div>

        <div className="font-mono tabular-nums text-slate-400">
          {snap?.placedObjectCount ?? 0} objects · {snap?.editedBuildingCount ?? 0} edited · {vehicleSpecs.length} vehicles
        </div>
      </div>

      {/* Overlap / Road Encroachment Warning */}
      {(snap?.primaryWarnings.length ?? 0) > 0 && (
        <div className="rounded-lg border border-amber-400/50 bg-amber-500/15 px-3 py-2 flex items-center gap-2 text-amber-200">
          <AlertTriangle className="h-4 w-4 text-amber-300 shrink-0" aria-hidden="true" />
          <span className="font-medium">
            Placement Warning: {snap?.primaryWarnings.join(' · ')}
          </span>
        </div>
      )}

      {/* Sub-view Switcher: Inspector / Outliner / Layouts */}
      <div className="flex items-center gap-1 border-b border-white/[0.08] pb-2">
        {(
          [
            { id: 'inspector', label: selection.length > 0 ? `Inspector (${selection.length})` : 'Quick Place & Inspector' },
            { id: 'outliner', label: `Scene Outliner (${(ed?.placedObjects.length ?? 0) + Object.keys(ed?.buildingOverrides ?? {}).length})` },
            { id: 'layouts', label: `Saved Layouts (${snap?.savedLayouts.length ?? 0})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setSubTab(tab.id)}
            className={`px-3 py-1 rounded-md text-[10.5px] font-semibold whitespace-nowrap ${
              subTab === tab.id ? 'bg-sky-400 text-slate-950' : 'bg-white/[0.05] text-slate-300 hover:bg-white/[0.1]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* SUBTAB 1: SELECTION INSPECTOR & QUICK PALETTE */}
      {subTab === 'inspector' && (
        <div className="flex flex-col gap-3">
          {primary ? (
            <div className="rounded-lg border border-white/[0.08] bg-[#0f1624] p-3">
              {selectedBuilding && sim && (
                <AdminBuildingInspector
                  building={selectedBuilding}
                  finance={sim.getBusinessFinances()[selectedBuilding.id]}
                  locked={Boolean(ed?.isBuildingLocked(selectedBuilding.id))}
                  isBaseBuilding={Boolean(getMasterBuildingDef(selectedBuilding.id))}
                  onUpdateConfig={(patch) => {
                    scene?.configureBuildingFromEditor(selectedBuilding.id, patch);
                    onPersistNow();
                    onRefresh();
                  }}
                  onUpdateFinance={(fPatch) => {
                    sim.adminUpdateBusiness(selectedBuilding.id, fPatch);
                    onRefresh();
                  }}
                  onDuplicate={() => {
                    const res = scene?.duplicateBuildingFromEditor(selectedBuilding.id);
                    onPersistNow();
                    onRefresh();
                    if (res) onNotify(res.message);
                  }}
                  onRestoreDefault={() => {
                    const res = scene?.restoreBuildingFromEditor(selectedBuilding.id);
                    onPersistNow();
                    onRefresh();
                    if (res) onNotify(res.message);
                  }}
                  onDelete={() => {
                    const res = scene?.deleteBuildingFromEditor(selectedBuilding.id);
                    onPersistNow();
                    onRefresh();
                    if (res) onNotify(res.message);
                  }}
                  onTeleport={() => onTeleportBuilding(selectedBuilding.id)}
                  onEnter={() => onEnterBuilding(selectedBuilding.id)}
                />
              )}

              {selectedObject && (
                <div className="flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/[0.08]">
                    <div>
                      <div className="text-xs font-bold text-white">{selectedObject.name}</div>
                      <div className="text-[10px] font-mono text-slate-400">
                        {selectedObject.id} · {selectedObject.category} · collider: {selectedObject.colliderKind}
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => scene?.focusCameraOnSelection()}
                        className="px-2 py-1 rounded bg-white/[0.08] hover:bg-white/[0.15] text-[10px] inline-flex items-center gap-1"
                      >
                        <Crosshair className="h-3 w-3" />
                        Focus
                      </button>
                      <button
                        type="button"
                        onClick={() => scene?.updateSelectedObjectProps(selectedObject.id, { locked: !selectedObject.locked })}
                        className={`px-2 py-1 rounded text-[10px] font-semibold ${
                          selectedObject.locked ? 'bg-amber-400 text-slate-950' : 'bg-white/[0.08] text-slate-200'
                        }`}
                      >
                        {selectedObject.locked ? 'Locked' : 'Lock'}
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 font-mono tabular-nums">
                    <label className="flex flex-col gap-1">
                      <span className="text-[10px] font-sans text-slate-400">X</span>
                      <input
                        type="number"
                        step="0.5"
                        disabled={selectedObject.locked}
                        value={selectedObject.x}
                        onChange={(e) => scene?.updateSelectedObjectProps(selectedObject.id, { x: parseFloat(e.target.value) || 0 })}
                        className="h-7 px-2 rounded bg-[#090d16] border border-white/[0.12]"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-[10px] font-sans text-slate-400">Y (Elev)</span>
                      <input
                        type="number"
                        step="0.2"
                        min={0}
                        disabled={selectedObject.locked}
                        value={selectedObject.y}
                        onChange={(e) => scene?.updateSelectedObjectProps(selectedObject.id, { y: Math.max(0, parseFloat(e.target.value) || 0) })}
                        className="h-7 px-2 rounded bg-[#090d16] border border-white/[0.12]"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-[10px] font-sans text-slate-400">Z</span>
                      <input
                        type="number"
                        step="0.5"
                        disabled={selectedObject.locked}
                        value={selectedObject.z}
                        onChange={(e) => scene?.updateSelectedObjectProps(selectedObject.id, { z: parseFloat(e.target.value) || 0 })}
                        className="h-7 px-2 rounded bg-[#090d16] border border-white/[0.12]"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-[10px] font-sans text-slate-400">Rot°</span>
                      <input
                        type="number"
                        step="15"
                        disabled={selectedObject.locked}
                        value={Math.round((selectedObject.rotY * 180) / Math.PI)}
                        onChange={(e) =>
                          scene?.updateSelectedObjectProps(selectedObject.id, {
                            rotY: ((parseFloat(e.target.value) || 0) * Math.PI) / 180,
                          })
                        }
                        className="h-7 px-2 rounded bg-[#090d16] border border-white/[0.12]"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-[10px] font-sans text-slate-400">Scale X</span>
                      <input
                        type="number"
                        step="0.1"
                        min={0.25}
                        max={6}
                        disabled={selectedObject.locked}
                        value={selectedObject.scale[0]}
                        onChange={(e) =>
                          scene?.updateSelectedObjectProps(selectedObject.id, {
                            scale: [Math.max(0.25, parseFloat(e.target.value) || 1), selectedObject.scale[1], selectedObject.scale[2]],
                          })
                        }
                        className="h-7 px-2 rounded bg-[#090d16] border border-white/[0.12]"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-[10px] font-sans text-slate-400">Scale Y</span>
                      <input
                        type="number"
                        step="0.1"
                        min={0.25}
                        max={6}
                        disabled={selectedObject.locked}
                        value={selectedObject.scale[1]}
                        onChange={(e) =>
                          scene?.updateSelectedObjectProps(selectedObject.id, {
                            scale: [selectedObject.scale[0], Math.max(0.25, parseFloat(e.target.value) || 1), selectedObject.scale[2]],
                          })
                        }
                        className="h-7 px-2 rounded bg-[#090d16] border border-white/[0.12]"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-[10px] font-sans text-slate-400">Scale Z</span>
                      <input
                        type="number"
                        step="0.1"
                        min={0.25}
                        max={6}
                        disabled={selectedObject.locked}
                        value={selectedObject.scale[2]}
                        onChange={(e) =>
                          scene?.updateSelectedObjectProps(selectedObject.id, {
                            scale: [selectedObject.scale[0], selectedObject.scale[1], Math.max(0.25, parseFloat(e.target.value) || 1)],
                          })
                        }
                        className="h-7 px-2 rounded bg-[#090d16] border border-white/[0.12]"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-[10px] font-sans text-slate-400">Collider</span>
                      <select
                        disabled={selectedObject.locked}
                        value={selectedObject.colliderKind}
                        onChange={(e) =>
                          scene?.updateSelectedObjectProps(selectedObject.id, {
                            colliderKind: e.target.value as PlacedColliderKind,
                          })
                        }
                        className="h-7 px-2 rounded bg-[#090d16] border border-white/[0.12] font-sans"
                      >
                        {COLLIDERS.map((c) => (
                          <option key={c} value={c}>
                            {c}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>

                  <div className="grid grid-cols-3 gap-2 items-end">
                    <label className="flex flex-col gap-1">
                      <span className="text-[10px] text-slate-400">Material</span>
                      <select
                        disabled={selectedObject.locked}
                        value={selectedObject.materialPreset}
                        onChange={(e) =>
                          scene?.updateSelectedObjectProps(selectedObject.id, {
                            materialPreset: e.target.value as MaterialPresetId,
                          })
                        }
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
                      <span className="text-[10px] text-slate-400">Primary Color</span>
                      <input
                        type="color"
                        disabled={selectedObject.locked}
                        value={intToHex(selectedObject.colorHex)}
                        onChange={(e) => scene?.updateSelectedObjectProps(selectedObject.id, { colorHex: hexToInt(e.target.value) })}
                        className="h-7 w-full rounded border border-white/[0.12] bg-[#090d16]"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-[10px] text-slate-400">Accent Color</span>
                      <input
                        type="color"
                        disabled={selectedObject.locked}
                        value={intToHex(selectedObject.accentHex)}
                        onChange={(e) => scene?.updateSelectedObjectProps(selectedObject.id, { accentHex: hexToInt(e.target.value) })}
                        className="h-7 w-full rounded border border-white/[0.12] bg-[#090d16]"
                      />
                    </label>
                  </div>
                </div>
              )}

              {selectedVehicle && (
                <div className="flex flex-col gap-2.5">
                  <div className="flex items-center justify-between pb-2 border-b border-white/[0.08]">
                    <div>
                      <div className="text-xs font-bold text-white uppercase">
                        {selectedVehicle.kind} ({selectedVehicle.id})
                      </div>
                      <div className="text-[10px] font-mono text-slate-400">
                        Speed {selectedVehicle.speed} m/s · Condition {selectedVehicle.conditionPct}%
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => scene?.updateVehicleFromEditor(selectedVehicle.id, { isParked: !selectedVehicle.isParked })}
                        className={`px-2 py-1 rounded text-[10px] font-bold ${
                          selectedVehicle.isParked ? 'bg-amber-500/20 text-amber-200' : 'bg-emerald-500/20 text-emerald-200'
                        }`}
                      >
                        {selectedVehicle.isParked ? 'Parked' : 'Moving'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          scene?.deleteVehicleFromEditor(selectedVehicle.id);
                          onRefresh();
                        }}
                        className="px-2 py-1 rounded bg-rose-500/20 text-rose-200 text-[10px]"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 font-mono tabular-nums">
                    <label className="flex flex-col gap-1">
                      <span className="text-[10px] font-sans text-slate-400">Type</span>
                      <select
                        value={selectedVehicle.kind}
                        onChange={(e) => scene?.updateVehicleFromEditor(selectedVehicle.id, { kind: e.target.value as CityVehicleSpec['kind'] })}
                        className="h-7 px-2 rounded bg-[#090d16] border border-white/[0.12] font-sans uppercase"
                      >
                        <option value="car">Car</option>
                        <option value="taxi">Taxi</option>
                        <option value="van">Van</option>
                        <option value="bus">Bus</option>
                        <option value="police">Police</option>
                      </select>
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-[10px] font-sans text-slate-400">Speed</span>
                      <input
                        type="number"
                        min={1}
                        max={22}
                        step="0.5"
                        value={selectedVehicle.speed}
                        onChange={(e) => scene?.updateVehicleFromEditor(selectedVehicle.id, { speed: parseFloat(e.target.value) || 5 })}
                        className="h-7 px-2 rounded bg-[#090d16] border border-white/[0.12]"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-[10px] font-sans text-slate-400">Cond %</span>
                      <input
                        type="number"
                        min={10}
                        max={100}
                        step="5"
                        value={selectedVehicle.conditionPct}
                        onChange={(e) => scene?.updateVehicleFromEditor(selectedVehicle.id, { conditionPct: parseInt(e.target.value, 10) || 100 })}
                        className="h-7 px-2 rounded bg-[#090d16] border border-white/[0.12]"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-[10px] font-sans text-slate-400">Body</span>
                      <input
                        type="color"
                        value={intToHex(selectedVehicle.colorHex)}
                        onChange={(e) => scene?.updateVehicleFromEditor(selectedVehicle.id, { colorHex: hexToInt(e.target.value) })}
                        className="h-7 w-full rounded border border-white/[0.12] bg-[#090d16]"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-[10px] font-sans text-slate-400">Cab</span>
                      <input
                        type="color"
                        value={intToHex(selectedVehicle.cabColorHex)}
                        onChange={(e) => scene?.updateVehicleFromEditor(selectedVehicle.id, { cabColorHex: hexToInt(e.target.value) })}
                        className="h-7 w-full rounded border border-white/[0.12] bg-[#090d16]"
                      />
                    </label>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-lg border border-white/[0.08] bg-[#0f1624] px-3 py-2.5 text-slate-300 flex flex-wrap items-center justify-between gap-2">
              <span>Click any asset below to spawn it or launch the 3D Viewport Editor and click any building, prop, or vehicle in the city.</span>
            </div>
          )}

          <div className="rounded-lg border border-white/[0.08] bg-[#0f1624] p-2.5">
            <div className="text-[11px] font-semibold text-slate-200 mb-2">
              Quick Place Asset Palette
            </div>
            <AdminAssetLibrary
              compact
              armedAssetId={snap?.armedAssetId ?? null}
              onArmAsset={(id) => {
                scene?.armAssetPlacement(id);
                onLaunch3DEditor();
              }}
              onSpawnNear={(id) => {
                const res = scene?.spawnAssetNearCamera(id);
                onPersistNow();
                onRefresh();
                if (res) onNotify(res.message);
              }}
            />
          </div>
        </div>
      )}

      {/* SUBTAB 2: SCENE OUTLINER */}
      {subTab === 'outliner' && ed && (
        <div className="rounded-lg border border-white/[0.08] bg-[#0f1624] p-2.5 flex flex-col gap-2">
          <div className="text-[10.5px] text-slate-400">
            Placed world objects ({ed.placedObjects.length}) and customized buildings ({Object.keys(ed.buildingOverrides).length}). Click to select · Shift-click to multi-select.
          </div>
          {ed.placedObjects.length === 0 && Object.keys(ed.buildingOverrides).length === 0 ? (
            <div className="py-5 text-center text-slate-500">
              No custom world objects placed yet. Spawn an asset from Quick Place or the Asset Library.
            </div>
          ) : (
            <div className="max-h-[260px] overflow-y-auto flex flex-col gap-1">
              {ed.placedObjects.map((o) => {
                const isSel = selection.some((s) => s.kind === 'object' && s.id === o.id);
                return (
                  <button
                    key={o.id}
                    type="button"
                    onClick={(e) => {
                      scene?.selectEditorItem({ kind: 'object', id: o.id }, e.shiftKey, !e.shiftKey);
                      setSubTab('inspector');
                    }}
                    className={`w-full px-2.5 py-1.5 rounded flex items-center justify-between gap-2 text-left ${
                      isSel ? 'bg-sky-500/20 border border-sky-400/50 text-white' : 'bg-[#090d16] hover:bg-white/[0.05] text-slate-200 border border-white/[0.05]'
                    }`}
                  >
                    <span className="truncate font-medium">
                      {o.name} <span className="text-slate-500 font-mono text-[10px]">({o.category})</span>
                    </span>
                    <span className="font-mono text-[10px] tabular-nums text-slate-400 shrink-0">
                      ({o.x}, {o.z}){o.locked ? ' · LOCKED' : ''}
                    </span>
                  </button>
                );
              })}
              {Object.entries(ed.buildingOverrides).map(([bid, patch]) => {
                if (patch.deleted) return null;
                const b = getBuildingDef(bid);
                const isSel = selection.some((s) => s.kind === 'building' && s.id === bid);
                return (
                  <button
                    key={bid}
                    type="button"
                    onClick={(e) => {
                      scene?.selectEditorItem({ kind: 'building', id: bid }, e.shiftKey, !e.shiftKey);
                      setSubTab('inspector');
                    }}
                    className={`w-full px-2.5 py-1.5 rounded flex items-center justify-between gap-2 text-left ${
                      isSel ? 'bg-sky-500/20 border border-sky-400/50 text-white' : 'bg-[#090d16] hover:bg-white/[0.05] text-slate-200 border border-white/[0.05]'
                    }`}
                  >
                    <span className="truncate font-medium">
                      {b.name} <span className="text-sky-400 font-mono text-[10px]">(edited building)</span>
                    </span>
                    <span className="font-mono text-[10px] tabular-nums text-slate-400 shrink-0">
                      ({b.bodyPos[0].toFixed(0)}, {b.bodyPos[1].toFixed(0)})
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SUBTAB 3: SAVED LAYOUTS & JSON EXPORT/IMPORT */}
      {subTab === 'layouts' && (
        <div className="flex flex-col gap-2.5">
          <div className="rounded-lg border border-white/[0.08] bg-[#0f1624] p-2.5 flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={layoutName}
              onChange={(e) => setLayoutName(e.target.value)}
              placeholder="New layout snapshot name..."
              className="flex-1 min-w-[160px] h-8 px-2.5 rounded bg-[#090d16] border border-white/[0.12]"
            />
            <button
              type="button"
              onClick={() => {
                if (!scene) return;
                const saved = scene.saveWorldLayout(layoutName);
                setLayoutName('');
                onPersistNow();
                onRefresh();
                onNotify(`Saved layout "${saved.name}"`);
              }}
              className="h-8 px-3 rounded bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-bold inline-flex items-center gap-1 whitespace-nowrap"
            >
              <Save className="h-3.5 w-3.5" />
              Save Layout
            </button>
            <button
              type="button"
              onClick={handleExportLayoutJson}
              className="h-8 px-3 rounded bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/40 text-sky-200 font-semibold inline-flex items-center gap-1 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              Export JSON
            </button>
            <input
              ref={importRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                handleImportLayoutJson(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => importRef.current?.click()}
              className="h-8 px-3 rounded bg-white/[0.08] hover:bg-white/[0.15] text-slate-200 font-semibold inline-flex items-center gap-1 whitespace-nowrap"
            >
              <Upload className="h-3.5 w-3.5" />
              Import JSON
            </button>
          </div>

          {(snap?.savedLayouts.length ?? 0) === 0 ? (
            <div className="rounded-lg border border-white/[0.08] bg-[#0f1624] p-5 text-center text-slate-400">
              No saved world layouts yet. Save your current city modifications as a named layout above.
            </div>
          ) : (
            <div className="flex flex-col gap-1.5">
              {snap?.savedLayouts.map((ly) => (
                <div
                  key={ly.id}
                  className="rounded-lg border border-white/[0.08] bg-[#0f1624] px-3 py-2 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-white truncate">{ly.name}</div>
                    <div className="text-[10px] font-mono text-slate-400">
                      {ly.savedAt} · Day {ly.day}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        scene?.loadWorldLayout(ly.id);
                        onPersistNow();
                        onRefresh();
                        onNotify(`Loaded layout "${ly.name}"`);
                      }}
                      className="px-2.5 py-1 rounded bg-sky-500/20 hover:bg-sky-500/35 text-sky-200 font-semibold inline-flex items-center gap-1"
                    >
                      <FolderOpen className="h-3 w-3" />
                      Load
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        scene?.deleteWorldLayout(ly.id);
                        onPersistNow();
                        onRefresh();
                      }}
                      className="px-2 py-1 rounded bg-rose-500/20 hover:bg-rose-500/35 text-rose-200"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
