import { useState } from 'react';
import { Crosshair, FolderTree, Search } from 'lucide-react';
import { getBuildingDef } from '../data/citySimulation';
import { VendingShopScene } from '../three/VendingShopScene';
import { CitySimSnapshot, PlacedWorldObject } from '../types/vending';

interface AdminSceneHierarchyProps {
  scene: VendingShopScene | null;
  citySim?: CitySimSnapshot;
  onRefresh: () => void;
  onNotify: (msg: string) => void;
}

export function AdminSceneHierarchy({ scene, citySim, onRefresh, onNotify }: AdminSceneHierarchyProps) {
  const [search, setSearch] = useState('');
  const [layerFilter, setLayerFilter] = useState<'all' | 'buildings' | 'objects' | 'vehicles' | 'citizens'>('all');

  const sim = scene?.getCitySim();
  const ed = sim?.worldEditor;
  const buildings = ed?.buildingOverrides ? Object.keys(ed.buildingOverrides) : [];
  const placedObjects: PlacedWorldObject[] = ed?.placedObjects ?? [];
  const vehicles = scene?.getVehicleSpecs() ?? [];
  const citizens = citySim?.citizens ?? [];

  const q = search.trim().toLowerCase();

  const filteredBuildings = buildings.filter((bId) => {
    if (layerFilter !== 'all' && layerFilter !== 'buildings') return false;
    const def = getBuildingDef(bId as any);
    if (!q) return true;
    return def.name.toLowerCase().includes(q) || bId.toLowerCase().includes(q) || def.districtId.toLowerCase().includes(q);
  });

  const filteredObjects = placedObjects.filter((obj: PlacedWorldObject) => {
    if (layerFilter !== 'all' && layerFilter !== 'objects') return false;
    if (!q) return true;
    return obj.name.toLowerCase().includes(q) || obj.category.toLowerCase().includes(q);
  });

  const filteredVehicles = vehicles.filter((v) => {
    if (layerFilter !== 'all' && layerFilter !== 'vehicles') return false;
    if (!q) return true;
    return v.id.toLowerCase().includes(q) || v.kind.toLowerCase().includes(q);
  });

  const filteredCitizens = citizens.filter((c) => {
    if (layerFilter !== 'all' && layerFilter !== 'citizens') return false;
    if (!q) return true;
    return c.name.toLowerCase().includes(q) || c.occupation.toLowerCase().includes(q);
  });

  return (
    <div className="flex flex-col gap-3 text-[11px] text-slate-100">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative flex-1 min-w-[180px]">
          <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search hierarchy (buildings, objects, vehicles, citizens)..."
            className="w-full h-8 pl-8 pr-2 rounded-lg bg-[#0d1320] border border-white/[0.1] text-[11px] text-slate-100"
          />
        </div>
        <div className="flex items-center gap-1 overflow-x-auto">
          {(['all', 'buildings', 'objects', 'vehicles', 'citizens'] as const).map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => setLayerFilter(l)}
              className={`h-7 px-2.5 rounded-md font-semibold capitalize whitespace-nowrap ${
                layerFilter === l ? 'bg-sky-400 text-slate-950' : 'bg-white/[0.05] text-slate-300 hover:bg-white/[0.1]'
              }`}
            >
              {l}
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-lg border border-white/[0.08] bg-[#0f1624] p-3 max-h-[460px] overflow-y-auto flex flex-col gap-2">
        <div className="flex items-center gap-1.5 text-[10.5px] font-bold text-slate-400 border-b border-white/[0.06] pb-1.5">
          <FolderTree className="h-3.5 w-3.5 text-sky-400" />
          <span>City Scene Hierarchy Tree ({filteredBuildings.length + filteredObjects.length + filteredVehicles.length + filteredCitizens.length} items)</span>
        </div>

        {/* Buildings Category */}
        {filteredBuildings.length > 0 && (
          <div className="flex flex-col gap-1">
            <div className="text-[10px] font-mono font-bold text-sky-300 uppercase tracking-wide px-1">
              Buildings ({filteredBuildings.length})
            </div>
            {filteredBuildings.map((bId) => {
              const def = getBuildingDef(bId as any);
              return (
                <div
                  key={bId}
                  className="flex items-center justify-between gap-2 px-2 py-1.5 rounded bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.04]"
                >
                  <div className="flex items-center gap-2 truncate">
                    <span className="font-semibold text-white">{def.name}</span>
                    <span className="font-mono text-[10px] text-slate-400">({def.districtId} · {def.kind})</span>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        scene?.teleportToBuilding(bId as any);
                        onNotify(`Focused on ${def.name}`);
                      }}
                      className="h-6 px-2 rounded bg-sky-500/20 hover:bg-sky-500/35 text-sky-200 text-[10px] inline-flex items-center gap-1"
                      title="Focus / Teleport"
                    >
                      <Crosshair className="h-3 w-3" />
                      Focus
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Placed Objects Category */}
        {filteredObjects.length > 0 && (
          <div className="flex flex-col gap-1 pt-1">
            <div className="text-[10px] font-mono font-bold text-emerald-300 uppercase tracking-wide px-1">
              Placed Objects ({filteredObjects.length})
            </div>
            {filteredObjects.map((obj: PlacedWorldObject) => (
              <div
                key={obj.id}
                className="flex items-center justify-between gap-2 px-2 py-1.5 rounded bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.04]"
              >
                <div className="flex items-center gap-2 truncate">
                  <span className="font-semibold text-white">{obj.name}</span>
                  <span className="font-mono text-[10px] text-slate-400">({obj.category} · X:{obj.x} Z:{obj.z})</span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      scene?.selectEditorItem({ kind: 'object', id: obj.id }, false, true);
                      onNotify(`Selected ${obj.name}`);
                    }}
                    className="h-6 px-2 rounded bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-200 text-[10px] inline-flex items-center gap-1"
                  >
                    Select
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Vehicles Category */}
        {filteredVehicles.length > 0 && (
          <div className="flex flex-col gap-1 pt-1">
            <div className="text-[10px] font-mono font-bold text-amber-300 uppercase tracking-wide px-1">
              Vehicles ({filteredVehicles.length})
            </div>
            {filteredVehicles.map((v) => (
              <div
                key={v.id}
                className="flex items-center justify-between gap-2 px-2 py-1.5 rounded bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.04]"
              >
                <div className="flex items-center gap-2 truncate">
                  <span className="font-semibold text-white uppercase">{v.kind}</span>
                  <span className="font-mono text-[10px] text-slate-400">({v.isParked ? 'Parked' : 'Driving'} · {v.speed.toFixed(1)}m/s)</span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      scene?.selectEditorItem({ kind: 'vehicle', id: v.id }, false, true);
                      onNotify(`Selected vehicle ${v.id}`);
                    }}
                    className="h-6 px-2 rounded bg-amber-500/20 hover:bg-amber-500/35 text-amber-200 text-[10px] inline-flex items-center gap-1"
                  >
                    Select
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Citizens Category */}
        {filteredCitizens.length > 0 && (
          <div className="flex flex-col gap-1 pt-1">
            <div className="text-[10px] font-mono font-bold text-fuchsia-300 uppercase tracking-wide px-1">
              Citizens ({filteredCitizens.length})
            </div>
            {filteredCitizens.slice(0, 35).map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between gap-2 px-2 py-1.5 rounded bg-white/[0.03] hover:bg-white/[0.08] border border-white/[0.04]"
              >
                <div className="flex items-center gap-2 truncate">
                  <span className="font-semibold text-white">{c.name}</span>
                  <span className="font-mono text-[10px] text-slate-400">({c.occupation} · ${((c.balanceCents ?? 0) / 100).toFixed(0)})</span>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      scene?.selectCitizen(c.id);
                      onNotify(`Selected citizen ${c.name}`);
                    }}
                    className="h-6 px-2 rounded bg-fuchsia-500/20 hover:bg-fuchsia-500/35 text-fuchsia-200 text-[10px] inline-flex items-center gap-1"
                  >
                    Inspect
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
