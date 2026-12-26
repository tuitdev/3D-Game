import * as THREE from 'three';

export type FaceMood = 'neutral' | 'happy' | 'angry' | 'blink' | 'vip';

export interface FaceStyleOptions {
  skinHex: string;
  irisHex: string;
  browHex: string;
  freckles?: boolean;
  stubble?: boolean;
  blush?: number;
}

function configureColorTexture(tex: THREE.CanvasTexture, anisotropy: number): THREE.CanvasTexture {
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, anisotropy);
  tex.needsUpdate = true;
  return tex;
}

export function makeTileTexture(anisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;

  g.fillStyle = '#202b3c';
  g.fillRect(0, 0, 512, 512);

  const cells = 4;
  const step = 512 / cells;
  for (let y = 0; y < cells; y++) {
    for (let x = 0; x < cells; x++) {
      const shade = ((x * 7 + y * 13) % 5) * 4 - 8;
      const r = 36 + shade;
      const gr = 47 + shade;
      const b = 64 + shade;
      g.fillStyle = `rgb(${r},${gr},${b})`;
      g.fillRect(x * step + 3, y * step + 3, step - 6, step - 6);

      // Subtle checkerboard accent for storefront depth
      if ((x + y) % 2 === 0) {
        g.fillStyle = 'rgba(148, 163, 184, 0.04)';
        g.fillRect(x * step + 3, y * step + 3, step - 6, step - 6);
      }

      const grad = g.createLinearGradient(x * step, y * step, (x + 1) * step, (y + 1) * step);
      grad.addColorStop(0, 'rgba(255,255,255,0.045)');
      grad.addColorStop(1, 'rgba(0,0,0,0.06)');
      g.fillStyle = grad;
      g.fillRect(x * step + 3, y * step + 3, step - 6, step - 6);
    }
  }

  g.strokeStyle = '#111824';
  g.lineWidth = 5;
  for (let i = 0; i <= 512; i += step) {
    g.beginPath();
    g.moveTo(i, 0);
    g.lineTo(i, 512);
    g.stroke();
    g.beginPath();
    g.moveTo(0, i);
    g.lineTo(512, i);
    g.stroke();
  }

  const tex = configureColorTexture(new THREE.CanvasTexture(c), anisotropy);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 3.2);
  return tex;
}

export function makeWallTexture(anisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext('2d')!;

  const grad = g.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, '#101827');
  grad.addColorStop(0.62, '#172133');
  grad.addColorStop(0.64, '#0f1624');
  grad.addColorStop(1, '#0d1320');
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 512);

  // Subtle wainscoting slats below dado
  g.strokeStyle = 'rgba(255, 255, 255, 0.035)';
  g.lineWidth = 3;
  for (let x = 0; x <= 512; x += 32) {
    g.beginPath();
    g.moveTo(x, 332);
    g.lineTo(x, 512);
    g.stroke();
  }

  // Subtle upper architectural panel seams
  g.strokeStyle = 'rgba(148, 163, 184, 0.06)';
  g.lineWidth = 2;
  for (let x = 0; x <= 512; x += 64) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, 326);
    g.stroke();
  }

  // Warm accent trim rail
  g.fillStyle = 'rgba(56, 189, 248, 0.14)';
  g.fillRect(0, 326, 512, 5);
  g.fillStyle = 'rgba(15, 23, 42, 0.9)';
  g.fillRect(0, 331, 512, 6);

  const tex = configureColorTexture(new THREE.CanvasTexture(c), anisotropy);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(3, 1);
  return tex;
}

export function makeWindowSkyTexture(anisotropy: number, mode: 'day' | 'sunset' | 'night'): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d')!;

  const grad = g.createLinearGradient(0, 0, 0, 256);
  if (mode === 'day') {
    grad.addColorStop(0, '#38bdf8');
    grad.addColorStop(0.65, '#bae6fd');
    grad.addColorStop(1, '#e0f2fe');
  } else if (mode === 'sunset') {
    grad.addColorStop(0, '#312e81');
    grad.addColorStop(0.45, '#be185d');
    grad.addColorStop(0.8, '#fb923c');
    grad.addColorStop(1, '#fde68a');
  } else {
    grad.addColorStop(0, '#020617');
    grad.addColorStop(0.55, '#0f172a');
    grad.addColorStop(1, '#1e293b');
  }
  g.fillStyle = grad;
  g.fillRect(0, 0, 512, 256);

  // Stars or clouds
  if (mode === 'night') {
    g.fillStyle = 'rgba(248, 250, 252, 0.8)';
    for (let i = 0; i < 36; i++) {
      const sx = (i * 73 + 21) % 500;
      const sy = (i * 41 + 12) % 130;
      g.beginPath();
      g.arc(sx, sy, (i % 3) * 0.7 + 0.9, 0, Math.PI * 2);
      g.fill();
    }
    // Crescent moon
    g.fillStyle = '#fef9c3';
    g.beginPath();
    g.arc(410, 52, 22, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#060c1d';
    g.beginPath();
    g.arc(418, 47, 19, 0, Math.PI * 2);
    g.fill();
  } else {
    // Sun / soft clouds
    g.fillStyle = mode === 'sunset' ? '#fef08a' : '#fffbeb';
    g.beginPath();
    g.arc(mode === 'sunset' ? 256 : 390, mode === 'sunset' ? 168 : 58, 30, 0, Math.PI * 2);
    g.fill();
  }

  // City skyline silhouettes
  const buildings = [
    [0, 148, 56, 108],
    [48, 122, 48, 134],
    [92, 160, 62, 96],
    [146, 112, 54, 144],
    [194, 142, 68, 114],
    [256, 104, 58, 152],
    [308, 138, 62, 118],
    [364, 126, 52, 130],
    [412, 154, 54, 102],
    [458, 118, 64, 138],
  ];
  buildings.forEach(([bx, by, bw, bh]) => {
    g.fillStyle = mode === 'day' ? '#64748b' : mode === 'sunset' ? '#1e1b4b' : '#090e1c';
    g.fillRect(bx, by, bw, bh);

    // Lit building windows
    if (mode !== 'day') {
      g.fillStyle = mode === 'sunset' ? 'rgba(253, 224, 71, 0.7)' : 'rgba(254, 240, 138, 0.72)';
      for (let wy = by + 12; wy < 240; wy += 16) {
        for (let wx = bx + 9; wx < bx + bw - 10; wx += 14) {
          if ((wx * 7 + wy * 3) % 5 !== 0) {
            g.fillRect(wx, wy, 7, 8);
          }
        }
      }
    }
  });

  // Window mullions
  g.fillStyle = '#0f172a';
  g.fillRect(250, 0, 12, 256);
  g.fillRect(0, 132, 512, 10);

  return configureColorTexture(new THREE.CanvasTexture(c), anisotropy);
}

export function makeWoodTexture(anisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;

  g.fillStyle = '#824b1d';
  g.fillRect(0, 0, 512, 512);

  const planks = 6;
  const ph = 512 / planks;
  for (let i = 0; i < planks; i++) {
    const y = i * ph;
    g.fillStyle = i % 2 === 0 ? 'rgba(255,220,175,0.06)' : 'rgba(0,0,0,0.07)';
    g.fillRect(0, y, 512, ph);

    g.fillStyle = 'rgba(35,16,4,0.22)';
    for (let s = 8; s < ph - 4; s += 11) {
      g.fillRect(0, y + s, 512, 2);
    }

    g.fillStyle = '#3b1e07';
    g.fillRect(0, y, 512, 4);
  }

  g.strokeStyle = '#5c3210';
  g.lineWidth = 34;
  g.strokeRect(17, 17, 478, 478);

  g.fillStyle = 'rgba(254, 243, 199, 0.72)';
  g.font = '700 44px ui-monospace, SFMono-Regular, monospace';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('RESTOCK', 256, 256);

  return configureColorTexture(new THREE.CanvasTexture(c), anisotropy);
}

export function makeCounterTopTexture(anisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#334155';
  g.fillRect(0, 0, 512, 256);
  for (let i = 0; i < 64; i++) {
    const x = (i * 53) % 512;
    const y = (i * 37) % 256;
    g.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.04)' : 'rgba(0,0,0,0.08)';
    g.fillRect(x, y, 36, 4);
  }
  return configureColorTexture(new THREE.CanvasTexture(c), anisotropy);
}

export function makeJukeboxTexture(anisotropy: number, playing: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d')!;

  g.fillStyle = '#0f172a';
  g.fillRect(0, 0, 256, 256);

  // Outer glowing neon ring
  g.strokeStyle = playing ? '#ec4899' : '#475569';
  g.lineWidth = 10;
  g.beginPath();
  g.roundRect(14, 14, 228, 228, 28);
  g.stroke();

  // Equalizer bars
  const barColors = ['#38bdf8', '#a855f7', '#ec4899', '#fbbf24', '#4ade80'];
  const barHeights = playing ? [92, 130, 74, 145, 108] : [26, 26, 26, 26, 26];
  barHeights.forEach((h, i) => {
    g.fillStyle = playing ? barColors[i] : '#334155';
    g.beginPath();
    g.roundRect(38 + i * 38, 174 - h, 26, h, 6);
    g.fill();
  });

  g.fillStyle = playing ? '#f8fafc' : '#94a3b8';
  g.font = '800 28px "JetBrains Mono", monospace';
  g.textAlign = 'center';
  g.fillText(playing ? 'LO-FI ON' : 'LO-FI OFF', 128, 214);

  return configureColorTexture(new THREE.CanvasTexture(c), anisotropy);
}

export function makeSignTexture(
  text: string,
  bg: string,
  fg: string,
  anisotropy: number,
  subtext?: string
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = subtext ? 256 : 128;
  const g = c.getContext('2d')!;

  g.fillStyle = bg;
  g.fillRect(0, 0, c.width, c.height);

  g.strokeStyle = fg;
  g.lineWidth = 8;
  g.strokeRect(12, 12, c.width - 24, c.height - 24);

  g.fillStyle = fg;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  if (subtext) {
    g.font = '800 54px "Bricolage Grotesque", sans-serif';
    g.fillText(text, 256, 100);
    g.fillStyle = 'rgba(226, 232, 240, 0.8)';
    g.font = '600 26px "JetBrains Mono", monospace';
    g.fillText(subtext, 256, 168);
  } else {
    g.font = '800 56px "Bricolage Grotesque", sans-serif';
    g.fillText(text, 256, 66);
  }

  return configureColorTexture(new THREE.CanvasTexture(c), anisotropy);
}

export function makeKeypadTexture(anisotropy: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const g = c.getContext('2d')!;

  g.fillStyle = '#0b1120';
  g.fillRect(0, 0, 256, 512);

  const labels = ['A', 'B', 'C', 'D', '1', '2', '3', '4'];
  for (let i = 0; i < labels.length; i++) {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const x = 42 + col * 92;
    const y = 36 + row * 64;
    g.fillStyle = '#1e293b';
    g.strokeStyle = 'rgba(148, 163, 184, 0.45)';
    g.lineWidth = 3;
    g.beginPath();
    g.roundRect(x, y, 76, 48, 8);
    g.fill();
    g.stroke();

    g.fillStyle = '#e2e8f0';
    g.font = '700 26px ui-monospace, monospace';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(labels[i], x + 38, y + 25);
  }

  g.fillStyle = '#020617';
  g.strokeStyle = '#38bdf8';
  g.lineWidth = 3;
  g.fillRect(42, 326, 172, 26);
  g.strokeRect(42, 326, 172, 26);

  g.fillStyle = '#334155';
  g.fillRect(102, 388, 52, 74);
  g.fillStyle = '#020617';
  g.fillRect(123, 404, 10, 42);

  return configureColorTexture(new THREE.CanvasTexture(c), anisotropy);
}

export function makeFaceTexture(
  style: FaceStyleOptions,
  mood: FaceMood,
  anisotropy: number
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const g = c.getContext('2d')!;

  // Rich skin base + soft warm radial shading around edges
  g.fillStyle = style.skinHex;
  g.fillRect(0, 0, 512, 512);

  const shade = g.createRadialGradient(256, 232, 60, 256, 260, 290);
  shade.addColorStop(0, 'rgba(255, 255, 255, 0.12)');
  shade.addColorStop(0.65, 'rgba(255, 255, 255, 0)');
  shade.addColorStop(1, 'rgba(67, 20, 7, 0.22)');
  g.fillStyle = shade;
  g.fillRect(0, 0, 512, 512);

  // Subtle forehead & chin light
  g.fillStyle = 'rgba(255, 245, 235, 0.12)';
  g.beginPath();
  g.ellipse(256, 148, 86, 40, 0, 0, Math.PI * 2);
  g.fill();

  // Optional stubble shading on lower jaw
  if (style.stubble) {
    g.fillStyle = 'rgba(30, 25, 20, 0.12)';
    g.beginPath();
    g.ellipse(256, 368, 128, 76, 0, 0, Math.PI);
    g.fill();
  }

  // Cheeks blush (soft radial)
  const blushAlpha = mood === 'happy' ? 0.42 : mood === 'angry' ? 0.34 : style.blush ?? 0.22;
  const blushColor = mood === 'angry' ? '239,68,68' : '244,114,182';
  [124, 388].forEach((cx) => {
    const cg = g.createRadialGradient(cx, 296, 8, cx, 296, 48);
    cg.addColorStop(0, `rgba(${blushColor}, ${blushAlpha})`);
    cg.addColorStop(1, `rgba(${blushColor}, 0)`);
    g.fillStyle = cg;
    g.beginPath();
    g.arc(cx, 296, 48, 0, Math.PI * 2);
    g.fill();
  });

  // Optional freckles
  if (style.freckles) {
    g.fillStyle = 'rgba(120, 53, 15, 0.38)';
    const pts = [
      [142, 286],
      [158, 292],
      [150, 304],
      [352, 286],
      [368, 292],
      [360, 304],
    ];
    pts.forEach(([fx, fy]) => {
      g.beginPath();
      g.arc(fx, fy, 4, 0, Math.PI * 2);
      g.fill();
    });
  }

  // Eyes (left: 174, right: 338)
  const eyeXs = [174, 338];
  const eyeY = 232;

  if (mood === 'blink') {
    g.strokeStyle = '#1e293b';
    g.lineWidth = 11;
    g.lineCap = 'round';
    eyeXs.forEach((ex) => {
      g.beginPath();
      g.arc(ex, eyeY - 4, 30, 0.16 * Math.PI, 0.84 * Math.PI);
      g.stroke();
    });
  } else if (mood === 'happy') {
    // Cheerful curved smiling eyes
    g.strokeStyle = '#1e293b';
    g.lineWidth = 13;
    g.lineCap = 'round';
    eyeXs.forEach((ex) => {
      g.beginPath();
      g.arc(ex, eyeY + 12, 30, 1.15 * Math.PI, 1.85 * Math.PI);
      g.stroke();
    });
  } else {
    eyeXs.forEach((ex) => {
      // Sclera
      g.fillStyle = '#f8fafc';
      g.beginPath();
      g.ellipse(ex, eyeY, 34, 30, 0, 0, Math.PI * 2);
      g.fill();

      // Subtle upper eyelid rim shadow
      g.strokeStyle = 'rgba(15, 23, 42, 0.4)';
      g.lineWidth = 5;
      g.beginPath();
      g.ellipse(ex, eyeY, 34, 30, 0, 1.05 * Math.PI, 1.95 * Math.PI);
      g.stroke();

      // Iris
      g.fillStyle = style.irisHex;
      g.beginPath();
      g.arc(ex, eyeY + 2, 19, 0, Math.PI * 2);
      g.fill();

      // Pupil
      g.fillStyle = '#0f172a';
      g.beginPath();
      g.arc(ex, eyeY + 2, 10, 0, Math.PI * 2);
      g.fill();

      // Double catchlights for lifelike sparkle
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.arc(ex + 7, eyeY - 6, 6.5, 0, Math.PI * 2);
      g.fill();
      g.beginPath();
      g.arc(ex - 7, eyeY + 8, 3.2, 0, Math.PI * 2);
      g.fill();

      // Crisp upper lash line
      g.strokeStyle = '#0f172a';
      g.lineWidth = 9;
      g.lineCap = 'round';
      g.beginPath();
      g.arc(ex, eyeY + 2, 34, 1.15 * Math.PI, 1.85 * Math.PI);
      g.stroke();
    });
  }

  // Sculpted eyebrows
  g.strokeStyle = style.browHex;
  g.lineWidth = 14;
  g.lineCap = 'round';
  if (mood === 'angry') {
    g.beginPath();
    g.moveTo(132, 162);
    g.lineTo(212, 192);
    g.stroke();
    g.beginPath();
    g.moveTo(380, 162);
    g.lineTo(300, 192);
    g.stroke();
  } else if (mood === 'happy' || mood === 'vip') {
    g.beginPath();
    g.moveTo(136, 174);
    g.quadraticCurveTo(174, 146, 212, 168);
    g.stroke();
    g.beginPath();
    g.moveTo(300, 168);
    g.quadraticCurveTo(338, 146, 376, 174);
    g.stroke();
  } else {
    g.beginPath();
    g.moveTo(136, 178);
    g.quadraticCurveTo(174, 166, 212, 176);
    g.stroke();
    g.beginPath();
    g.moveTo(300, 176);
    g.quadraticCurveTo(338, 166, 376, 178);
    g.stroke();
  }

  // Subtle nose bridge highlight & nostrils shadow
  g.fillStyle = 'rgba(255, 255, 255, 0.14)';
  g.beginPath();
  g.ellipse(256, 274, 10, 24, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(67, 20, 7, 0.25)';
  g.beginPath();
  g.arc(245, 294, 4, 0, Math.PI * 2);
  g.arc(267, 294, 4, 0, Math.PI * 2);
  g.fill();

  // Expressive mouth
  if (mood === 'happy') {
    g.fillStyle = '#7f1d1d';
    g.beginPath();
    g.arc(256, 326, 56, 0.08 * Math.PI, 0.92 * Math.PI);
    g.closePath();
    g.fill();

    // Teeth highlight
    g.fillStyle = '#f8fafc';
    g.beginPath();
    g.roundRect(214, 336, 84, 18, 6);
    g.fill();

    // Tongue
    g.fillStyle = '#fb7185';
    g.beginPath();
    g.ellipse(256, 368, 28, 14, 0, 0, Math.PI * 2);
    g.fill();
  } else if (mood === 'angry') {
    g.strokeStyle = '#450a0a';
    g.lineWidth = 13;
    g.lineCap = 'round';
    g.beginPath();
    g.arc(256, 396, 48, 1.18 * Math.PI, 1.82 * Math.PI);
    g.stroke();
  } else if (mood === 'vip') {
    // Confident smirk
    g.strokeStyle = '#451a03';
    g.lineWidth = 11;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(212, 344);
    g.quadraticCurveTo(268, 356, 304, 326);
    g.stroke();
  } else {
    g.strokeStyle = '#451a03';
    g.lineWidth = 11;
    g.lineCap = 'round';
    g.beginPath();
    g.arc(256, 316, 46, 0.22 * Math.PI, 0.78 * Math.PI);
    g.stroke();
  }

  return configureColorTexture(new THREE.CanvasTexture(c), anisotropy);
}

export function drawBubbleCanvas(
  canvas: HTMLCanvasElement,
  label: string,
  accentHex: string,
  patience: number,
  happy: boolean,
  isVip = false
): void {
  const g = canvas.getContext('2d')!;
  g.clearRect(0, 0, canvas.width, canvas.height);

  g.fillStyle = isVip ? 'rgba(28, 18, 4, 0.96)' : 'rgba(10, 15, 28, 0.94)';
  g.strokeStyle = happy
    ? '#4ade80'
    : isVip
      ? '#fbbf24'
      : patience < 35
        ? '#ef4444'
        : '#38bdf8';
  g.lineWidth = 8;
  g.beginPath();
  g.roundRect(14, 12, 228, 86, 22);
  g.fill();
  g.stroke();

  if (happy) {
    g.fillStyle = '#4ade80';
    g.font = '800 34px "Bricolage Grotesque", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(isVip ? 'VIP THANKS!' : 'THANKS!', 128, 56);
  } else {
    g.fillStyle = accentHex;
    g.beginPath();
    g.arc(54, 55, 16, 0, Math.PI * 2);
    g.fill();

    g.fillStyle = isVip ? '#fef08a' : '#f8fafc';
    g.font = '800 33px "Bricolage Grotesque", sans-serif';
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillText(isVip ? `VIP ${label}` : label, 82, 56);
  }

  // Patience bar
  g.fillStyle = 'rgba(255,255,255,0.16)';
  g.fillRect(34, 108, 188, 11);
  g.fillStyle = happy ? '#4ade80' : patience < 35 ? '#ef4444' : isVip ? '#fbbf24' : '#22c55e';
  g.fillRect(34, 108, 188 * Math.max(0, Math.min(1, patience / 100)), 11);
}

export function makeContactShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.64)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.25)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}
