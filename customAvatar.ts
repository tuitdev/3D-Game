import * as THREE from 'three';
import { PlayerAvatarConfig } from '../types/vending';
import type { ChibiRig } from './characters';

export const DEFAULT_MY_CHARACTER: PlayerAvatarConfig = {
  displayName: 'Boss',
  bodyStyle: 'voxel',
  skinHex: '#f2b48b',
  hairStyle: 'spiky',
  hairHex: '#1f2937',
  shirtHex: '#7c3aed',
  pantsHex: '#1e293b',
  shoesHex: '#f5b700',
  hat: 'crown',
  face: 'sunglasses',
  held: 'mic',
};

function hexToNum(hex: string, fallback: number): number {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  return Number.isFinite(n) ? n : fallback;
}

function makeMat(hex: string, opts?: { roughness?: number; metalness?: number; emissive?: number }): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: hexToNum(hex, 0x7c3aed),
    roughness: opts?.roughness ?? 0.5,
    metalness: opts?.metalness ?? 0.08,
    emissive: opts?.emissive ?? 0x000000,
    emissiveIntensity: opts?.emissive ? 0.7 : 0,
  });
}

function addPartBox(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = true;
  parent.add(m);
  return m;
}

function makeNameplateSprite(name: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = 'rgba(9, 13, 22, 0.82)';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(12, 8, 232, 48, 24);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 26px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText((name.trim() || 'OWNER').slice(0, 14), 128, 33);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true }));
  sp.scale.set(1.55, 0.39, 1);
  sp.position.set(0, 2.38, 0);
  return sp;
}

export function buildCustomAvatarRig(
  cfg: PlayerAvatarConfig,
  shadowTex: THREE.CanvasTexture,
  options?: { scale?: number }
): ChibiRig {
  const root = new THREE.Group();
  const isVoxel = cfg.bodyStyle === 'voxel';

  const contactShadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.22, 1.22),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0.54 })
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.y = 0.016;
  root.add(contactShadow);

  const skinMat = makeMat(cfg.skinHex, { roughness: 0.52 });
  const hairMat = makeMat(cfg.hairHex, { roughness: 0.62 });
  const shirtMat = makeMat(cfg.shirtHex, { roughness: 0.48 });
  const pantsMat = makeMat(cfg.pantsHex, { roughness: 0.56 });
  const shoeMat = makeMat(cfg.shoesHex, { roughness: 0.44 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xf5b700, metalness: 0.78, roughness: 0.22 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.28, metalness: 0.25 });

  // Legs
  const makeLeg = (x: number) => {
    const hip = new THREE.Group();
    hip.position.set(x, 0.6, 0);
    addPartBox(hip, isVoxel ? 0.24 : 0.2, 0.54, isVoxel ? 0.24 : 0.22, pantsMat, 0, -0.27, 0);
    addPartBox(hip, isVoxel ? 0.26 : 0.23, 0.14, 0.32, shoeMat, 0, -0.53, 0.04);
    return hip;
  };
  const legL = makeLeg(-0.14);
  const legR = makeLeg(0.14);
  root.add(legL, legR);

  // Torso
  const torsoGroup = new THREE.Group();
  root.add(torsoGroup);
  addPartBox(torsoGroup, isVoxel ? 0.54 : 0.5, 0.58, isVoxel ? 0.32 : 0.3, shirtMat, 0, 0.91, 0);
  // Crisp waist belt
  addPartBox(torsoGroup, isVoxel ? 0.56 : 0.52, 0.08, isVoxel ? 0.34 : 0.32, darkMat, 0, 0.64, 0);

  // Arms
  const makeArm = (side: -1 | 1) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * (isVoxel ? 0.38 : 0.35), 1.15, 0);
    addPartBox(shoulder, isVoxel ? 0.18 : 0.16, 0.48, isVoxel ? 0.18 : 0.16, shirtMat, 0, -0.22, 0);
    if (isVoxel) {
      addPartBox(shoulder, 0.17, 0.17, 0.17, skinMat, 0, -0.52, 0);
    } else {
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.09, 14, 10), skinMat);
      hand.position.set(0, -0.52, 0);
      shoulder.add(hand);
    }
    return shoulder;
  };
  const armL = makeArm(-1);
  const armR = makeArm(1);
  torsoGroup.add(armL, armR);

  // Head
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.48, 0);
  torsoGroup.add(headGroup);

  if (isVoxel) {
    addPartBox(headGroup, 0.72, 0.7, 0.58, skinMat, 0, 0.06, 0);
    // Crisp voxel eyes
    const whiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const pupilMat = new THREE.MeshBasicMaterial({ color: 0x111827 });
    addPartBox(headGroup, 0.16, 0.16, 0.05, whiteMat, -0.16, 0.06, 0.29);
    addPartBox(headGroup, 0.16, 0.16, 0.05, whiteMat, 0.16, 0.06, 0.29);
    addPartBox(headGroup, 0.08, 0.09, 0.06, pupilMat, -0.14, 0.04, 0.3);
    addPartBox(headGroup, 0.08, 0.09, 0.06, pupilMat, 0.14, 0.04, 0.3);
  } else {
    const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.37, 22, 16), skinMat);
    headMesh.castShadow = true;
    headGroup.add(headMesh);
    const eyeMat = new THREE.MeshBasicMaterial({ color: 0x111827 });
    const eyeL = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), eyeMat);
    const eyeR = eyeL.clone();
    eyeL.position.set(-0.13, 0.03, 0.34);
    eyeR.position.set(0.13, 0.03, 0.34);
    headGroup.add(eyeL, eyeR);
  }

  // Hair styles
  if (cfg.hairStyle === 'buzz') {
    addPartBox(headGroup, 0.74, 0.14, 0.6, hairMat, 0, 0.38, -0.02);
  } else if (cfg.hairStyle === 'slick') {
    addPartBox(headGroup, 0.76, 0.2, 0.64, hairMat, 0, 0.39, -0.04);
  } else if (cfg.hairStyle === 'spiky') {
    addPartBox(headGroup, 0.76, 0.18, 0.62, hairMat, 0, 0.38, -0.02);
    [-0.22, 0, 0.22].forEach((sx, i) => {
      addPartBox(headGroup, 0.18, 0.22 + (i === 1 ? 0.08 : 0), 0.2, hairMat, sx, 0.52, -0.02);
    });
  } else if (cfg.hairStyle === 'bun') {
    addPartBox(headGroup, 0.76, 0.2, 0.62, hairMat, 0, 0.38, -0.02);
    addPartBox(headGroup, 0.26, 0.24, 0.24, hairMat, 0, 0.54, -0.14);
  } else if (cfg.hairStyle === 'long') {
    addPartBox(headGroup, 0.76, 0.22, 0.64, hairMat, 0, 0.38, -0.04);
    addPartBox(headGroup, 0.74, 0.88, 0.16, hairMat, 0, -0.04, -0.34);
  } else {
    // short
    addPartBox(headGroup, 0.76, 0.22, 0.62, hairMat, 0, 0.36, -0.02);
    addPartBox(headGroup, 0.76, 0.32, 0.14, hairMat, 0, 0.16, -0.28);
  }

  // Face accessories
  if (cfg.face === 'sunglasses') {
    addPartBox(headGroup, 0.58, 0.16, 0.08, darkMat, 0, 0.06, 0.34);
  } else if (cfg.face === 'glasses') {
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.4 });
    [-0.17, 0.17].forEach((gx) => {
      const r = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.02, 8, 18), rimMat);
      r.position.set(gx, 0.06, 0.34);
      headGroup.add(r);
    });
    addPartBox(headGroup, 0.12, 0.025, 0.03, rimMat, 0, 0.06, 0.35);
  } else if (cfg.face === 'blush') {
    const blushMat = new THREE.MeshBasicMaterial({ color: 0xf472b6 });
    addPartBox(headGroup, 0.12, 0.07, 0.04, blushMat, -0.25, -0.08, 0.31);
    addPartBox(headGroup, 0.12, 0.07, 0.04, blushMat, 0.25, -0.08, 0.31);
  }

  // Head accessories
  if (cfg.hat === 'crown') {
    addPartBox(headGroup, 0.54, 0.18, 0.48, goldMat, 0, 0.56, 0);
    [-0.2, 0, 0.2].forEach((cx) => {
      addPartBox(headGroup, 0.1, 0.16, 0.1, goldMat, cx, 0.7, 0.18);
    });
  } else if (cfg.hat === 'cap') {
    const capMat = makeMat(cfg.shirtHex, { roughness: 0.55 });
    addPartBox(headGroup, 0.76, 0.2, 0.64, capMat, 0, 0.46, 0);
    addPartBox(headGroup, 0.68, 0.06, 0.34, capMat, 0, 0.39, 0.4);
  } else if (cfg.hat === 'top_hat') {
    addPartBox(headGroup, 0.88, 0.08, 0.82, darkMat, 0, 0.44, 0);
    addPartBox(headGroup, 0.58, 0.48, 0.56, darkMat, 0, 0.68, 0);
    addPartBox(headGroup, 0.6, 0.1, 0.58, goldMat, 0, 0.52, 0);
  } else if (cfg.hat === 'headphones') {
    const hpMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 });
    addPartBox(headGroup, 0.14, 0.28, 0.22, hpMat, -0.44, 0.06, 0);
    addPartBox(headGroup, 0.14, 0.28, 0.22, hpMat, 0.44, 0.06, 0);
    addPartBox(headGroup, 0.92, 0.08, 0.1, hpMat, 0, 0.44, 0);
  } else if (cfg.hat === 'hard_hat') {
    const hhMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3 });
    addPartBox(headGroup, 0.8, 0.24, 0.68, hhMat, 0, 0.46, 0);
    addPartBox(headGroup, 0.86, 0.06, 0.82, hhMat, 0, 0.38, 0.06);
  } else if (cfg.hat === 'antennae') {
    const greenMat = new THREE.MeshStandardMaterial({ color: 0x7ed957, emissive: 0x4ade80, emissiveIntensity: 0.7 });
    addPartBox(headGroup, 0.06, 0.34, 0.06, greenMat, -0.18, 0.6, 0);
    addPartBox(headGroup, 0.06, 0.34, 0.06, greenMat, 0.18, 0.6, 0);
    addPartBox(headGroup, 0.13, 0.13, 0.13, greenMat, -0.18, 0.8, 0);
    addPartBox(headGroup, 0.13, 0.13, 0.13, greenMat, 0.18, 0.8, 0);
  }

  // Held item in right hand
  if (cfg.held === 'mic') {
    addPartBox(armR, 0.08, 0.26, 0.08, darkMat, 0, -0.46, 0.18);
    addPartBox(armR, 0.14, 0.14, 0.14, new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.8 }), 0, -0.32, 0.18);
  } else if (cfg.held === 'trophy') {
    addPartBox(armR, 0.22, 0.1, 0.22, goldMat, 0, -0.5, 0.2);
    addPartBox(armR, 0.28, 0.28, 0.2, goldMat, 0, -0.34, 0.2);
  } else if (cfg.held === 'guitar') {
    addPartBox(armR, 0.24, 0.36, 0.1, new THREE.MeshStandardMaterial({ color: 0xd7262b, roughness: 0.35 }), 0.08, -0.42, 0.2);
    addPartBox(armR, 0.08, 0.44, 0.06, new THREE.MeshStandardMaterial({ color: 0x6b4a2b }), 0.12, -0.05, 0.2);
  } else if (cfg.held === 'wand') {
    addPartBox(armR, 0.06, 0.44, 0.06, new THREE.MeshStandardMaterial({ color: 0xf8fafc }), 0, -0.36, 0.2);
    addPartBox(armR, 0.11, 0.11, 0.11, new THREE.MeshStandardMaterial({ color: 0x33e6ff, emissive: 0x33e6ff, emissiveIntensity: 1.0 }), 0, -0.1, 0.2);
  } else if (cfg.held === 'coffee') {
    addPartBox(armR, 0.16, 0.22, 0.16, new THREE.MeshStandardMaterial({ color: 0xf8fafc }), 0, -0.46, 0.18);
    addPartBox(armR, 0.18, 0.06, 0.18, new THREE.MeshStandardMaterial({ color: 0x7c5333 }), 0, -0.35, 0.18);
  }

  // Floating nameplate above avatar head (visible in Shop & Follow view!)
  const nameplate = makeNameplateSprite(cfg.displayName);
  root.add(nameplate);

  root.scale.setScalar(options?.scale ?? 1.24);

  return {
    root,
    torsoGroup,
    headGroup,
    legL,
    legR,
    armL,
    armR,
    carryBox: null,
    broom: null,
    flyer: null,
    archetype: 'my_character',
    isVip: true,
    isAlien: false,
    currentMood: 'happy',
    blinkTimer: 2,
    bobPhase: Math.random() * Math.PI * 2,
  };
}
