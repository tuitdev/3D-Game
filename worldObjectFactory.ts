import * as THREE from 'three';
import { WorldMaterialLibrary } from '../data/worldMaterials';
import {
  BuildingDef,
  BuildingOverridePatch,
  CityVehicleSpec,
  MaterialPresetId,
  PlacedWorldObject,
} from '../types/vending';
import { makeSignTexture } from './textures';

export interface DoorBuildHook {
  doorLeaf: THREE.Object3D;
  doorHitbox: THREE.Object3D;
  shutter: THREE.Mesh | null;
}

export function pickMaterialForPreset(
  preset: MaterialPresetId | undefined,
  style: BuildingDef['style'],
  mats: WorldMaterialLibrary
): THREE.MeshStandardMaterial {
  switch (preset) {
    case 'brick':
      return mats.brick;
    case 'marble':
      return mats.marble;
    case 'limestone':
      return mats.limestone;
    case 'stucco':
      return mats.stucco;
    case 'wood':
      return mats.wood;
    case 'metal':
      return mats.metal;
    case 'glass':
      return mats.glass;
    case 'concrete':
      return mats.concrete;
    default:
      if (style === 'vatican_monumental' || style === 'luxury_residential') return mats.marble;
      if (style === 'historic_european' || style === 'industrial') return mats.brick;
      if (style === 'renaissance' || style === 'baroque') return mats.limestone;
      if (style === 'mediterranean') return mats.stucco;
      return mats.concrete;
  }
}

export function tagEditorTarget(
  root: THREE.Object3D,
  editorKind: 'building' | 'object' | 'vehicle',
  editorId: string
): void {
  root.userData.editorKind = editorKind;
  root.userData.editorId = editorId;
  root.traverse((obj) => {
    obj.userData.editorKind = editorKind;
    obj.userData.editorId = editorId;
  });
}

export function buildStandaloneBuildingGroup(
  def: BuildingDef,
  patch: BuildingOverridePatch | undefined,
  mats: WorldMaterialLibrary,
  anisotropy: number,
  doorGeos: {
    doorLeafGeo: THREE.BufferGeometry;
    doorFrameGeo: THREE.BufferGeometry;
    doorHitGeo: THREE.BufferGeometry;
    shutterGeo: THREE.BufferGeometry;
    hitMatInvisible: THREE.Material;
    doorFrameMat: THREE.Material;
    shutterMat: THREE.Material;
  }
): { group: THREE.Group; doorHook?: DoorBuildHook } {
  const [bx, bz] = def.bodyPos;
  const [w, h, d] = def.size;

  const grp = new THREE.Group();
  grp.name = `EditableBuilding_${def.id}`;
  grp.position.set(bx, 0, bz);
  grp.rotation.y = def.facingYaw;

  // Plinth
  const plinth = new THREE.Mesh(
    new THREE.BoxGeometry(w + 0.36, 0.48, d + 0.36),
    mats.decorativeStone
  );
  plinth.position.y = 0.24;
  plinth.receiveShadow = true;
  grp.add(plinth);

  // Main hull tinted with building color
  const baseMat = pickMaterialForPreset(patch?.materialPreset, def.style, mats);
  const bodyMat = baseMat.clone();
  bodyMat.color.setHex(def.bodyColor);
  if (patch?.materialPreset === 'glass') {
    bodyMat.metalness = 0.55;
    bodyMat.roughness = 0.16;
  }
  const hull = new THREE.Mesh(new THREE.BoxGeometry(w, Math.max(1.2, h - 0.42), d), bodyMat);
  hull.position.y = 0.42 + Math.max(1.2, h - 0.42) * 0.5;
  hull.castShadow = true;
  hull.receiveShadow = true;
  grp.add(hull);

  // Accent cornice & floor bands
  const corniceMat = new THREE.MeshStandardMaterial({
    color: def.accentColor,
    roughness: 0.48,
    metalness: 0.2,
  });
  const topCornice = new THREE.Mesh(new THREE.BoxGeometry(w + 0.44, 0.34, d + 0.44), corniceMat);
  topCornice.position.y = h + 0.16;
  grp.add(topCornice);

  const floors = Math.max(1, Math.min(12, def.floors));
  for (let fl = 1; fl < floors; fl++) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(w + 0.18, 0.14, d + 0.18), corniceMat);
    band.position.y = (h / floors) * fl;
    grp.add(band);
  }

  // Roof geometry
  if (def.roofStyle === 'pitched' || def.roofStyle === 'mansard') {
    const roofMesh = new THREE.Mesh(
      new THREE.ConeGeometry(1, 1, 4),
      new THREE.MeshStandardMaterial({
        color: def.roofStyle === 'mansard' ? 0x334155 : def.accentColor,
        roughness: 0.64,
      })
    );
    roofMesh.rotation.y = Math.PI / 4;
    roofMesh.scale.set(w * 0.75, 2.0, d * 0.75);
    roofMesh.position.y = h + 1.05;
    grp.add(roofMesh);
  } else if (def.roofStyle === 'dome') {
    const r = Math.min(w, d) * 0.34;
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(r, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5),
      corniceMat
    );
    dome.position.y = h + 0.1;
    grp.add(dome);
  } else if (def.roofStyle === 'sawtooth') {
    const ridgeMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.55 });
    for (let rx = -w * 0.3; rx <= w * 0.32; rx += Math.max(1.2, w * 0.3)) {
      const ridge = new THREE.Mesh(new THREE.BoxGeometry(w * 0.25, 1.1, d * 0.9), ridgeMat);
      ridge.position.set(rx, h + 0.65, 0);
      grp.add(ridge);
    }
  }

  // Windows on local +Z (front) and -Z (rear)
  const winFrameMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45 });
  const winGlassMat = new THREE.MeshStandardMaterial({
    color: 0xbae6fd,
    roughness: 0.16,
    metalness: 0.5,
  });
  const winCols = Math.max(2, Math.min(6, Math.floor(w / 2.5)));
  const winSpacing = w / (winCols + 0.6);
  const visFloors = Math.min(floors, 6);

  for (let fl = 0; fl < visFloors; fl++) {
    const wy = 2.0 + fl * ((h - 1.2) / Math.max(1, visFloors));
    for (let ci = 0; ci < winCols; ci++) {
      const wxOff = (ci - (winCols - 1) / 2) * winSpacing;
      // Front face (+Z)
      if (!(fl === 0 && def.enterable && Math.abs(wxOff) < 1.35)) {
        const wf = new THREE.Mesh(new THREE.BoxGeometry(1.16, 1.4, 0.12), winFrameMat);
        wf.position.set(wxOff, wy, d * 0.5 + 0.04);
        const wg = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.16, 0.08), winGlassMat);
        wg.position.set(wxOff, wy, d * 0.5 + 0.08);
        grp.add(wf, wg);
      }
      // Rear face (-Z)
      const wfR = new THREE.Mesh(new THREE.BoxGeometry(1.16, 1.4, 0.12), winFrameMat);
      wfR.position.set(wxOff, wy, -d * 0.5 - 0.04);
      const wgR = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.16, 0.08), winGlassMat);
      wgR.position.set(wxOff, wy, -d * 0.5 - 0.08);
      grp.add(wfR, wgR);
    }
  }

  // Front sign (+Z)
  const signMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(Math.min(w - 0.6, 5.6), 0.92),
    new THREE.MeshBasicMaterial({
      map: makeSignTexture(def.signText || def.name.toUpperCase(), '#090d16', '#38bdf8', anisotropy),
    })
  );
  signMesh.position.set(0, Math.min(Math.max(2.9, h - 0.65), 4.35), d * 0.5 + 0.14);
  grp.add(signMesh);

  let doorHook: DoorBuildHook | undefined;
  if (def.enterable) {
    const portalGroup = new THREE.Group();
    portalGroup.position.set(0, 0, d * 0.5 + 0.08);

    const frame = new THREE.Mesh(doorGeos.doorFrameGeo, doorGeos.doorFrameMat);
    frame.position.set(0, 1.45, 0);
    portalGroup.add(frame);

    const pivot = new THREE.Group();
    pivot.position.set(-0.7, 0, 0.04);
    const leaf = new THREE.Mesh(
      doorGeos.doorLeafGeo,
      new THREE.MeshStandardMaterial({
        color: def.kind === 'home' ? 0x92400e : def.accentColor,
        roughness: 0.45,
        metalness: 0.25,
      })
    );
    leaf.position.set(0.7, 1.32, 0);
    const knob = new THREE.Mesh(
      new THREE.SphereGeometry(0.08, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.9, roughness: 0.2 })
    );
    knob.position.set(1.24, 1.25, 0.1);
    pivot.add(leaf, knob);
    portalGroup.add(pivot);

    let shutter: THREE.Mesh | null = null;
    if (def.kind !== 'home' && !def.is24h) {
      shutter = new THREE.Mesh(doorGeos.shutterGeo, doorGeos.shutterMat);
      shutter.position.set(0, 1.35, 0.12);
      shutter.visible = false;
      portalGroup.add(shutter);
    }

    const hitbox = new THREE.Mesh(doorGeos.doorHitGeo, doorGeos.hitMatInvisible);
    hitbox.position.set(0, 1.5, 0.45);
    hitbox.userData.interactive = 'building_door';
    hitbox.userData.buildingId = def.id;
    if (def.kind === 'home') hitbox.userData.homeId = def.id;
    portalGroup.add(hitbox);
    grp.add(portalGroup);

    doorHook = { doorLeaf: pivot, doorHitbox: hitbox, shutter };
  }

  tagEditorTarget(grp, 'building', def.id);
  return { group: grp, doorHook };
}

export function buildVehicleVisualMesh(
  kind: CityVehicleSpec['kind'],
  colorHex: number,
  cabColorHex: number,
  brakeLightMat: THREE.MeshBasicMaterial,
  vehicleId: string
): THREE.Group {
  const len = kind === 'bus' ? 5.8 : kind === 'van' ? 3.9 : kind === 'police' ? 3.4 : kind === 'taxi' ? 3.2 : 3.0;
  const h = kind === 'bus' ? 1.85 : kind === 'van' ? 1.35 : kind === 'taxi' ? 0.72 : 0.7;
  const w = kind === 'bus' ? 1.85 : 1.55;

  const cg = new THREE.Group();
  const chassis = new THREE.Mesh(
    new THREE.BoxGeometry(len, h, w),
    new THREE.MeshStandardMaterial({ color: colorHex, metalness: 0.45, roughness: 0.34 })
  );
  chassis.position.y = 0.28 + h * 0.5;
  chassis.castShadow = true;
  cg.add(chassis);

  if (kind === 'bus') {
    const strip = new THREE.Mesh(
      new THREE.BoxGeometry(len - 0.3, 0.55, w + 0.05),
      new THREE.MeshBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.72 })
    );
    strip.position.set(0, 1.58, 0);
    cg.add(strip);
  } else {
    const cabin = new THREE.Mesh(
      new THREE.BoxGeometry(kind === 'van' ? 1.2 : 1.65, kind === 'van' ? 0.9 : 0.6, w - 0.16),
      new THREE.MeshStandardMaterial({ color: cabColorHex, metalness: 0.3, roughness: 0.25 })
    );
    cabin.position.set(kind === 'van' ? 1.0 : -0.15, 1.1, 0);
    cg.add(cabin);
  }

  if (kind === 'taxi') {
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.2, 0.62),
      new THREE.MeshBasicMaterial({ color: 0xfef08a })
    );
    sign.position.set(0, 1.48, 0);
    cg.add(sign);
  } else if (kind === 'police') {
    const barB = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.16, 0.55),
      new THREE.MeshBasicMaterial({ color: 0x3b82f6 })
    );
    barB.position.set(0, 1.46, -0.28);
    const barR = new THREE.Mesh(
      new THREE.BoxGeometry(0.26, 0.16, 0.55),
      new THREE.MeshBasicMaterial({ color: 0xef4444 })
    );
    barR.position.set(0, 1.46, 0.28);
    cg.add(barB, barR);
  }

  const wheelGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.22, 9);
  const wheelMat = new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.9 });
  const headLightMat = new THREE.MeshBasicMaterial({ color: 0xfef9c3 });
  const wxOff = len * 0.32;
  const wzOff = kind === 'bus' ? 0.9 : 0.78;
  [
    [-wxOff, wzOff],
    [wxOff, wzOff],
    [-wxOff, -wzOff],
    [wxOff, -wzOff],
  ].forEach(([wx, wz]) => {
    const wh = new THREE.Mesh(wheelGeo, wheelMat);
    wh.rotation.x = Math.PI / 2;
    wh.position.set(wx, 0.28, wz);
    cg.add(wh);
  });
  [-0.5, 0.5].forEach((hz) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 0.3), headLightMat);
    hl.position.set(len * 0.5 + 0.02, 0.58, hz);
    cg.add(hl);
    const bl = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.16, 0.28), brakeLightMat);
    bl.position.set(-len * 0.5 - 0.02, 0.58, hz);
    cg.add(bl);
  });

  tagEditorTarget(cg, 'vehicle', vehicleId);
  return cg;
}

export function buildPlacedObjectGroup(
  obj: PlacedWorldObject,
  mats: WorldMaterialLibrary,
  anisotropy: number
): THREE.Group {
  const grp = new THREE.Group();
  grp.name = `PlacedObj_${obj.id}`;

  const [w, h, d] = obj.size;
  const primaryMatBase = pickMaterialForPreset(obj.materialPreset, 'modern_european', mats);
  const primaryMat = primaryMatBase.clone();
  primaryMat.color.setHex(obj.colorHex);
  const accentMat = new THREE.MeshStandardMaterial({
    color: obj.accentHex,
    roughness: 0.45,
    metalness: obj.materialPreset === 'metal' ? 0.65 : 0.15,
  });

  const id = obj.assetId;

  if (id === 'veg_oak_tree') {
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.28, h * 0.48, 8),
      new THREE.MeshStandardMaterial({ color: obj.accentHex, roughness: 0.9 })
    );
    trunk.position.y = h * 0.24;
    const crown = new THREE.Mesh(
      new THREE.DodecahedronGeometry(Math.max(0.8, w * 0.48), 1),
      new THREE.MeshStandardMaterial({ color: obj.colorHex, roughness: 0.85 })
    );
    crown.position.y = h * 0.66;
    crown.castShadow = true;
    const crown2 = new THREE.Mesh(
      new THREE.DodecahedronGeometry(Math.max(0.55, w * 0.34), 0),
      new THREE.MeshStandardMaterial({ color: obj.colorHex, roughness: 0.85 })
    );
    crown2.position.set(w * 0.18, h * 0.78, -d * 0.12);
    grp.add(trunk, crown, crown2);
  } else if (id === 'veg_cypress_pine') {
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.22, h * 0.3, 8),
      new THREE.MeshStandardMaterial({ color: obj.accentHex, roughness: 0.9 })
    );
    trunk.position.y = h * 0.15;
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(w * 0.42, h * 0.78, 10),
      new THREE.MeshStandardMaterial({ color: obj.colorHex, roughness: 0.82 })
    );
    cone.position.y = h * 0.61;
    cone.castShadow = true;
    grp.add(trunk, cone);
  } else if (id === 'veg_hedge_row') {
    const hedge = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      new THREE.MeshStandardMaterial({ color: obj.colorHex, roughness: 0.9 })
    );
    hedge.position.y = h * 0.5;
    hedge.castShadow = true;
    const base = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, 0.18, d + 0.08), accentMat);
    base.position.y = 0.09;
    grp.add(base, hedge);
  } else if (id === 'veg_flower_planter') {
    const box = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.6, d), accentMat);
    box.position.y = h * 0.3;
    const soil = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.88, 0.12, d * 0.82),
      new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.95 })
    );
    soil.position.y = h * 0.58;
    grp.add(box, soil);
    for (let i = -2; i <= 2; i++) {
      const fl = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.18, 0),
        new THREE.MeshStandardMaterial({ color: i % 2 === 0 ? obj.colorHex : 0xfacc15, roughness: 0.65 })
      );
      fl.position.set(i * (w * 0.18), h * 0.76, (i % 2) * 0.14);
      grp.add(fl);
    }
  } else if (id === 'veg_grass_pad' || id === 'inf_sidewalk_tile') {
    const tile = new THREE.Mesh(
      new THREE.BoxGeometry(w, h, d),
      id === 'veg_grass_pad'
        ? new THREE.MeshStandardMaterial({ color: obj.colorHex, roughness: 0.94 })
        : mats.limestone.clone()
    );
    if (id === 'inf_sidewalk_tile') (tile.material as THREE.MeshStandardMaterial).color.setHex(obj.colorHex);
    tile.position.y = h * 0.5;
    tile.receiveShadow = true;
    grp.add(tile);
  } else if (id === 'inf_road_segment') {
    const road = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats.asphalt);
    road.position.y = h * 0.5;
    road.receiveShadow = true;
    const curbA = new THREE.Mesh(new THREE.BoxGeometry(w, h + 0.08, 0.25), mats.concrete);
    curbA.position.set(0, (h + 0.08) * 0.5, d * 0.5 - 0.12);
    const curbB = curbA.clone();
    curbB.position.z = -d * 0.5 + 0.12;
    const dashMat = new THREE.MeshBasicMaterial({ color: obj.accentHex });
    for (let dx = -w * 0.35; dx <= w * 0.35; dx += 2.6) {
      const dash = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.18), dashMat);
      dash.rotation.x = -Math.PI / 2;
      dash.position.set(dx, h + 0.02, 0);
      grp.add(dash);
    }
    grp.add(road, curbA, curbB);
  } else if (id === 'inf_crosswalk_tile') {
    const road = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats.asphalt);
    road.position.y = h * 0.5;
    road.receiveShadow = true;
    grp.add(road);
    const stripeMat = new THREE.MeshBasicMaterial({ color: obj.accentHex });
    for (let sx = -w * 0.38; sx <= w * 0.38; sx += 0.72) {
      const st = new THREE.Mesh(new THREE.PlaneGeometry(0.38, d * 0.78), stripeMat);
      st.rotation.x = -Math.PI / 2;
      st.position.set(sx, h + 0.02, 0);
      grp.add(st);
    }
  } else if (id === 'inf_wooden_fence') {
    const postMat = new THREE.MeshStandardMaterial({ color: obj.accentHex, roughness: 0.85 });
    for (const px of [-w * 0.45, 0, w * 0.45]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, h, 0.18), postMat);
      post.position.set(px, h * 0.5, 0);
      grp.add(post);
    }
    for (const ry of [h * 0.35, h * 0.72]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, 0.08), primaryMat);
      rail.position.set(0, ry, 0);
      grp.add(rail);
    }
  } else if (id === 'inf_concrete_barrier') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.45, d), primaryMat);
    base.position.y = h * 0.225;
    const upper = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.55, d * 0.55), primaryMat);
    upper.position.y = h * 0.725;
    const stripe = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.8, 0.14, d * 0.58),
      new THREE.MeshBasicMaterial({ color: obj.accentHex })
    );
    stripe.position.y = h * 0.78;
    grp.add(base, upper, stripe);
  } else if (id === 'inf_street_lamp') {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, h * 0.88, 8), primaryMat);
    pole.position.y = h * 0.44;
    const cross = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, 0.12), primaryMat);
    cross.position.y = h * 0.88;
    const bulbMat = new THREE.MeshBasicMaterial({ color: obj.accentHex });
    for (const bx of [-w * 0.42, w * 0.42]) {
      const globe = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 8), bulbMat);
      globe.position.set(bx, h * 0.94, 0);
      grp.add(globe);
    }
    grp.add(pole, cross);
  } else if (id === 'inf_traffic_signal') {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, h * 0.9, 8), primaryMat);
    pole.position.y = h * 0.45;
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.45, 0.5), primaryMat);
    head.position.set(0, h * 0.82, 0);
    const colors = [0xef4444, 0xfacc15, obj.accentHex];
    colors.forEach((cHex, i) => {
      const orb = new THREE.Mesh(
        new THREE.SphereGeometry(0.14, 8, 8),
        new THREE.MeshBasicMaterial({ color: cHex })
      );
      orb.position.set(0, h * 0.82 + (1 - i) * 0.42, 0.27);
      grp.add(orb);
    });
    grp.add(pole, head);
  } else if (id === 'dec_stone_fountain') {
    const basin = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.48, w * 0.5, 0.62, 18), primaryMat);
    basin.position.y = 0.31;
    const water = new THREE.Mesh(
      new THREE.CylinderGeometry(w * 0.42, w * 0.42, 0.52, 18),
      new THREE.MeshStandardMaterial({ color: obj.accentHex, roughness: 0.15, metalness: 0.35 })
    );
    water.position.y = 0.38;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.45, h * 0.6, 12), primaryMat);
    stem.position.y = h * 0.42;
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.35, 0.3, 14), primaryMat);
    bowl.position.y = h * 0.72;
    const jet = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0xbae6fd })
    );
    jet.position.y = h * 0.9;
    grp.add(basin, water, stem, bowl, jet);
  } else if (id === 'dec_park_bench') {
    const seat = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, d * 0.75), primaryMat);
    seat.position.y = 0.46;
    const back = new THREE.Mesh(new THREE.BoxGeometry(w, 0.42, 0.1), primaryMat);
    back.position.set(0, 0.74, -d * 0.34);
    for (const lx of [-w * 0.42, w * 0.42]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.46, d * 0.7), accentMat);
      leg.position.set(lx, 0.23, 0);
      grp.add(leg);
    }
    grp.add(seat, back);
  } else if (id === 'dec_trash_bin') {
    const can = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.46, w * 0.42, h * 0.85, 12), primaryMat);
    can.position.y = h * 0.425;
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.48, w * 0.48, h * 0.14, 12), accentMat);
    rim.position.y = h * 0.9;
    grp.add(can, rim);
  } else if (id === 'dec_wayfinding_sign') {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, h, 0.24), primaryMat);
    post.position.y = h * 0.5;
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(w, h * 0.36, 0.14),
      new THREE.MeshBasicMaterial({ map: makeSignTexture(obj.name.toUpperCase(), '#090d16', '#38bdf8', anisotropy) })
    );
    board.position.y = h * 0.76;
    grp.add(post, board);
  } else if (id === 'dec_playground_slide') {
    const frameL = new THREE.Mesh(new THREE.BoxGeometry(0.18, h, 0.18), primaryMat);
    frameL.position.set(-w * 0.35, h * 0.5, 0);
    const frameR = frameL.clone();
    frameR.position.x = w * 0.35;
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(w * 0.85, 0.18, 0.2), accentMat);
    topBar.position.y = h * 0.94;
    const chute = new THREE.Mesh(new THREE.BoxGeometry(w * 0.35, 0.14, d * 0.85), primaryMat);
    chute.position.set(0, h * 0.48, d * 0.12);
    chute.rotation.x = 0.42;
    grp.add(frameL, frameR, topBar, chute);
  } else if (id === 'dec_billboard_kiosk') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(w, h, d * 0.6), primaryMat);
    base.position.y = h * 0.5;
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(w * 0.88, h * 0.68),
      new THREE.MeshBasicMaterial({ map: makeSignTexture(obj.name.toUpperCase(), '#0f172a', '#c084fc', anisotropy) })
    );
    screen.position.set(0, h * 0.55, d * 0.32);
    grp.add(base, screen);
  } else if (id === 'dec_bollard') {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.36, w * 0.42, h, 10), primaryMat);
    post.position.y = h * 0.5;
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(w * 0.39, w * 0.39, 0.14, 10),
      new THREE.MeshBasicMaterial({ color: obj.accentHex })
    );
    band.position.y = h * 0.78;
    grp.add(post, band);
  } else if (id === 'furn_bistro_set') {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.22, 0.76, 8), accentMat);
    leg.position.y = 0.38;
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.08, 14), primaryMat);
    top.position.y = 0.78;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, h - 0.7, 6), accentMat);
    pole.position.y = h * 0.5 + 0.32;
    const umbrella = new THREE.Mesh(new THREE.ConeGeometry(w * 0.48, 0.46, 10), accentMat);
    umbrella.position.y = h - 0.18;
    for (const cx of [-0.72, 0.72]) {
      const chair = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.45, 0.42), accentMat);
      chair.position.set(cx, 0.225, 0);
      grp.add(chair);
    }
    grp.add(leg, top, pole, umbrella);
  } else if (id === 'furn_vending_kiosk') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), primaryMat);
    body.position.y = h * 0.5;
    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(w * 0.72, h * 0.5),
      new THREE.MeshBasicMaterial({ color: obj.accentHex })
    );
    screen.position.set(0, h * 0.56, d * 0.52);
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(w * 0.85, 0.34),
      new THREE.MeshBasicMaterial({ map: makeSignTexture('COINDROP', '#020617', '#fbbf24', anisotropy) })
    );
    sign.position.set(0, h * 0.9, d * 0.52);
    grp.add(body, screen, sign);
  } else if (id === 'furn_shop_counter') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(w, h * 0.82, d), primaryMat);
    base.position.y = h * 0.41;
    const top = new THREE.Mesh(
      new THREE.BoxGeometry(w + 0.08, 0.12, d + 0.08),
      new THREE.MeshStandardMaterial({ color: obj.accentHex, roughness: 0.22, metalness: 0.35 })
    );
    top.position.y = h * 0.88;
    grp.add(base, top);
  } else if (id === 'furn_pergola') {
    const colPositions = [
      [-w * 0.45, -d * 0.45],
      [w * 0.45, -d * 0.45],
      [-w * 0.45, d * 0.45],
      [w * 0.45, d * 0.45],
    ];
    for (const [px, pz] of colPositions) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.22, h, 0.22), primaryMat);
      col.position.set(px, h * 0.5, pz);
      grp.add(col);
    }
    for (let sx = -w * 0.45; sx <= w * 0.45; sx += 0.52) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, d), accentMat);
      slat.position.set(sx, h - 0.07, 0);
      grp.add(slat);
    }
  } else if (id === 'furn_crate_stack') {
    const c1 = new THREE.Mesh(new THREE.BoxGeometry(w * 0.52, h * 0.54, d * 0.52), primaryMat);
    c1.position.set(-w * 0.2, h * 0.27, -d * 0.16);
    const c2 = new THREE.Mesh(new THREE.BoxGeometry(w * 0.48, h * 0.52, d * 0.48), primaryMat);
    c2.position.set(w * 0.22, h * 0.26, d * 0.16);
    const c3 = new THREE.Mesh(new THREE.BoxGeometry(w * 0.44, h * 0.46, d * 0.44), accentMat);
    c3.position.set(-0.05, h * 0.75, 0);
    c3.rotation.y = 0.25;
    grp.add(c1, c2, c3);
  } else if (obj.category === 'vehicles') {
    const brakeMat = new THREE.MeshBasicMaterial({ color: 0x5c1111 });
    const vKind: CityVehicleSpec['kind'] = id.includes('bus')
      ? 'bus'
      : id.includes('taxi')
        ? 'taxi'
        : id.includes('van')
          ? 'van'
          : id.includes('police')
            ? 'police'
            : 'car';
    const vMesh = buildVehicleVisualMesh(vKind, obj.colorHex, obj.accentHex, brakeMat, obj.id);
    grp.add(vMesh);
  } else {
    // Generic custom prop
    const block = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), primaryMat);
    block.position.y = h * 0.5;
    block.castShadow = true;
    block.receiveShadow = true;
    const cap = new THREE.Mesh(new THREE.BoxGeometry(w + 0.08, Math.min(0.24, h * 0.2), d + 0.08), accentMat);
    cap.position.y = Math.max(0.12, h - 0.1);
    grp.add(block, cap);
  }

  grp.position.set(obj.x, obj.y, obj.z);
  grp.rotation.y = obj.rotY;
  grp.scale.set(obj.scale[0], obj.scale[1], obj.scale[2]);
  tagEditorTarget(grp, 'object', obj.id);
  return grp;
}
