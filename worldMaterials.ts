import * as THREE from 'three';

export interface WorldMaterialLibrary {
  brick: THREE.MeshStandardMaterial;
  limestone: THREE.MeshStandardMaterial;
  marble: THREE.MeshStandardMaterial;
  concrete: THREE.MeshStandardMaterial;
  stucco: THREE.MeshStandardMaterial;
  plaster: THREE.MeshStandardMaterial;
  wood: THREE.MeshStandardMaterial;
  metal: THREE.MeshStandardMaterial;
  terracottaRoof: THREE.MeshStandardMaterial;
  slateRoof: THREE.MeshStandardMaterial;
  glass: THREE.MeshStandardMaterial;
  glassLit: THREE.MeshStandardMaterial;
  asphalt: THREE.MeshStandardMaterial;
  cobblestone: THREE.MeshStandardMaterial;
  travertine: THREE.MeshStandardMaterial;
  decorativeStone: THREE.MeshStandardMaterial;
  grass: THREE.MeshStandardMaterial;
  sidewalk: THREE.MeshStandardMaterial;
  sistineFrescoTex: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvasTex(
  size: number,
  draw: (ctx: CanvasRenderingContext2D, s: number) => void,
  anisotropy: number,
  repeatX = 2,
  repeatY = 2,
  isColor = true
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (ctx) draw(ctx, size);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = Math.max(1, anisotropy);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  return tex;
}

function seededRand(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s * 1664525 + 1013904223) | 0;
    return ((s >>> 0) % 10000) / 10000;
  };
}

export function createWorldMaterialLibrary(anisotropy: number): WorldMaterialLibrary {
  const textures: THREE.Texture[] = [];
  const materials: THREE.Material[] = [];

  const trackTex = (t: THREE.CanvasTexture) => {
    textures.push(t);
    return t;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  // 1. Brick Texture
  const brickTex = trackTex(
    makeCanvasTex(256, (ctx, s) => {
      const rand = seededRand(101);
      ctx.fillStyle = '#c8c2b8'; // mortar
      ctx.fillRect(0, 0, s, s);
      const rows = 16;
      const cols = 8;
      const bh = s / rows;
      const bw = s / cols;
      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * (bw * 0.5);
        for (let c = -1; c <= cols; c++) {
          const shade = Math.floor(155 + rand() * 40);
          ctx.fillStyle = `rgb(${shade}, ${Math.floor(shade * 0.52)}, ${Math.floor(shade * 0.4)})`;
          ctx.fillRect(c * bw + off + 1.5, r * bh + 1.5, bw - 3, bh - 3);
        }
      }
    }, anisotropy, 2, 2)
  );

  // 2. Limestone / Classical Ashlar Stone
  const limestoneTex = trackTex(
    makeCanvasTex(256, (ctx, s) => {
      const rand = seededRand(202);
      ctx.fillStyle = '#b4aa99';
      ctx.fillRect(0, 0, s, s);
      const rows = 8;
      const cols = 4;
      const bh = s / rows;
      const bw = s / cols;
      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * (bw * 0.5);
        for (let c = -1; c <= cols; c++) {
          const v = Math.floor(210 + rand() * 24);
          ctx.fillStyle = `rgb(${v}, ${v - 7}, ${v - 18})`;
          ctx.fillRect(c * bw + off + 1, r * bh + 1, bw - 2, bh - 2);
        }
      }
    }, anisotropy, 2, 2)
  );

  // 3. Veined Marble (Vatican Basilica / Luxury Villas)
  const marbleTex = trackTex(
    makeCanvasTex(256, (ctx, s) => {
      const rand = seededRand(303);
      ctx.fillStyle = '#f2efe9';
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = 'rgba(148, 138, 125, 0.28)';
      for (let i = 0; i < 24; i++) {
        ctx.lineWidth = 0.8 + rand() * 2.2;
        ctx.beginPath();
        let x = rand() * s;
        let y = 0;
        ctx.moveTo(x, y);
        while (y < s) {
          y += 18;
          x += (rand() - 0.5) * 28;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }, anisotropy, 2, 2)
  );

  // 4. Stucco / Plaster Speckles
  const stuccoTex = trackTex(
    makeCanvasTex(128, (ctx, s) => {
      const rand = seededRand(404);
      ctx.fillStyle = '#ece6dc';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 900; i++) {
        const v = Math.floor(215 + rand() * 34);
        ctx.fillStyle = `rgb(${v},${v - 3},${v - 8})`;
        ctx.fillRect(rand() * s, rand() * s, 2, 2);
      }
    }, anisotropy, 2, 2)
  );

  // 5. Terracotta Roof Tiles
  const roofTex = trackTex(
    makeCanvasTex(256, (ctx, s) => {
      const rand = seededRand(505);
      ctx.fillStyle = '#8b3a24';
      ctx.fillRect(0, 0, s, s);
      const cols = 12;
      const rows = 10;
      const cw = s / cols;
      const rh = s / rows;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const g = Math.floor(62 + rand() * 34);
          ctx.fillStyle = `rgb(${g + 95}, ${g + 12}, ${Math.floor(g * 0.65)})`;
          ctx.fillRect(c * cw + 1, r * rh + 1, cw - 2, rh - 2);
        }
      }
    }, anisotropy, 3, 2)
  );

  // 6. European Cobblestone (Historic District & Piazza approaches)
  const cobbleTex = trackTex(
    makeCanvasTex(256, (ctx, s) => {
      const rand = seededRand(606);
      ctx.fillStyle = '#2d3138';
      ctx.fillRect(0, 0, s, s);
      const rows = 16;
      const cols = 12;
      const rh = s / rows;
      const cw = s / cols;
      for (let r = 0; r < rows; r++) {
        const off = (r % 2) * (cw * 0.45);
        for (let c = -1; c <= cols; c++) {
          const v = Math.floor(88 + rand() * 38);
          ctx.fillStyle = `rgb(${v}, ${v - 2}, ${v - 5})`;
          ctx.beginPath();
          ctx.roundRect(c * cw + off + 1.5, r * rh + 1.5, cw - 3, rh - 3, 3);
          ctx.fill();
        }
      }
    }, anisotropy, 10, 10)
  );

  // 7. Asphalt
  const asphaltTex = trackTex(
    makeCanvasTex(128, (ctx, s) => {
      const rand = seededRand(707);
      ctx.fillStyle = '#18202c';
      ctx.fillRect(0, 0, s, s);
      for (let i = 0; i < 1200; i++) {
        const v = Math.floor(20 + rand() * 24);
        ctx.fillStyle = `rgb(${v}, ${v + 4}, ${v + 10})`;
        ctx.fillRect(rand() * s, rand() * s, 2, 2);
      }
    }, anisotropy, 12, 12)
  );

  // 8. Travertine Radial Stone (St. Peter's Square)
  const travertineTex = trackTex(
    makeCanvasTex(256, (ctx, s) => {
      const rand = seededRand(808);
      ctx.fillStyle = '#b9ad99';
      ctx.fillRect(0, 0, s, s);
      for (let y = 0; y < 8; y++) {
        for (let x = 0; x < 8; x++) {
          const v = Math.floor(194 + rand() * 28);
          ctx.fillStyle = `rgb(${v}, ${v - 8}, ${v - 22})`;
          ctx.fillRect(x * 32 + 1, y * 32 + 1, 30, 30);
        }
      }
    }, anisotropy, 8, 8)
  );

  // 9. Sistine Chapel Vault Fresco Texture
  const sistineFrescoTex = trackTex(
    makeCanvasTex(512, (ctx, s) => {
      ctx.fillStyle = '#1d3557';
      ctx.fillRect(0, 0, s, s);
      // Vault ribs
      ctx.fillStyle = '#dfd3be';
      for (let i = 0; i <= 4; i++) {
        ctx.fillRect(i * (s / 4) - 6, 0, 12, s);
      }
      ctx.fillRect(0, s * 0.14, s, 10);
      ctx.fillRect(0, s * 0.86, s, 10);
      // Painted fresco panels (Creation & Biblical narrative color panels)
      const panelCols = ['#e6ccb2', '#d4a373', '#98c1d9', '#f2cc8f'];
      for (let p = 0; p < 4; p++) {
        ctx.fillStyle = panelCols[p];
        ctx.fillRect(p * (s / 4) + 12, s * 0.2, s / 4 - 24, s * 0.6);
        ctx.fillStyle = '#6d597a';
        ctx.beginPath();
        ctx.arc(p * (s / 4) + s / 8 - 14, s * 0.48, 18, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#b56576';
        ctx.beginPath();
        ctx.arc(p * (s / 4) + s / 8 + 14, s * 0.52, 16, 0, Math.PI * 2);
        ctx.fill();
      }
      // Gold leaf borders
      ctx.strokeStyle = '#d4af37';
      ctx.lineWidth = 4;
      for (let p = 0; p < 4; p++) {
        ctx.strokeRect(p * (s / 4) + 10, s * 0.19, s / 4 - 20, s * 0.62);
      }
    }, anisotropy, 1, 1)
  );

  const brick = trackMat(new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.84, metalness: 0.04 }));
  const limestone = trackMat(new THREE.MeshStandardMaterial({ map: limestoneTex, roughness: 0.78, metalness: 0.05 }));
  const marble = trackMat(new THREE.MeshStandardMaterial({ map: marbleTex, roughness: 0.36, metalness: 0.08 }));
  const concrete = trackMat(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.86, metalness: 0.06 }));
  const stucco = trackMat(new THREE.MeshStandardMaterial({ map: stuccoTex, roughness: 0.82, metalness: 0.02 }));
  const plaster = trackMat(new THREE.MeshStandardMaterial({ map: stuccoTex, roughness: 0.76, metalness: 0.02 }));
  const wood = trackMat(new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.74, metalness: 0.04 }));
  const metal = trackMat(new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.34, metalness: 0.78 }));
  const terracottaRoof = trackMat(new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.76, metalness: 0.04 }));
  const slateRoof = trackMat(new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.68, metalness: 0.14 }));
  const glass = trackMat(new THREE.MeshStandardMaterial({ color: 0x7dd3fc, roughness: 0.18, metalness: 0.65 }));
  const glassLit = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xfbbf24,
      emissiveIntensity: 0.42,
      roughness: 0.28,
      metalness: 0.2,
    })
  );
  const asphalt = trackMat(new THREE.MeshStandardMaterial({ map: asphaltTex, roughness: 0.92, metalness: 0.03 }));
  const cobblestone = trackMat(new THREE.MeshStandardMaterial({ map: cobbleTex, roughness: 0.88, metalness: 0.04 }));
  const travertine = trackMat(new THREE.MeshStandardMaterial({ map: travertineTex, roughness: 0.72, metalness: 0.05 }));
  const decorativeStone = trackMat(new THREE.MeshStandardMaterial({ map: limestoneTex, color: 0xd6cfc2, roughness: 0.65, metalness: 0.08 }));
  const grass = trackMat(new THREE.MeshStandardMaterial({ color: 0x265336, roughness: 0.94, metalness: 0.0 }));
  const sidewalk = trackMat(new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.86, metalness: 0.04 }));

  return {
    brick,
    limestone,
    marble,
    concrete,
    stucco,
    plaster,
    wood,
    metal,
    terracottaRoof,
    slateRoof,
    glass,
    glassLit,
    asphalt,
    cobblestone,
    travertine,
    decorativeStone,
    grass,
    sidewalk,
    sistineFrescoTex,
    dispose: () => {
      textures.forEach((t) => t.dispose());
      materials.forEach((m) => m.dispose());
    },
  };
}
