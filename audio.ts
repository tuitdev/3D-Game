let sharedAudioContext: AudioContext | null = null;
let bgMusicTimer: number | null = null;
let bgMusicStep = 0;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  if (!sharedAudioContext) {
    sharedAudioContext = new AudioCtx();
  }
  if (sharedAudioContext.state === 'suspended') {
    sharedAudioContext.resume().catch(() => {});
  }
  return sharedAudioContext;
}

function playTone(
  ctx: AudioContext,
  frequency: number,
  duration: number,
  type: OscillatorType,
  gainPeak: number,
  startOffset = 0,
  endFrequency?: number
): void {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(frequency, now);
  if (endFrequency !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFrequency), now + duration);
  }

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.linearRampToValueAtTime(gainPeak, now + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + duration + 0.02);
}

// Soft procedural lo-fi chord loop for shop jukebox
const LOFI_CHORDS: number[][] = [
  [261.63, 329.63, 392.0, 493.88], // Cmaj7
  [220.0, 261.63, 329.63, 392.0], // Am7
  [174.61, 220.0, 261.63, 329.63], // Fmaj7
  [196.0, 246.94, 293.66, 392.0], // G6
];

export function setShopMusicPlaying(active: boolean): void {
  if (typeof window === 'undefined') return;
  if (!active) {
    if (bgMusicTimer !== null) {
      window.clearInterval(bgMusicTimer);
      bgMusicTimer = null;
    }
    return;
  }
  if (bgMusicTimer !== null) return;

  const playStep = () => {
    const ctx = getAudioContext();
    if (!ctx) return;
    const chord = LOFI_CHORDS[Math.floor(bgMusicStep / 2) % LOFI_CHORDS.length];
    const isDownbeat = bgMusicStep % 2 === 0;
    if (isDownbeat) {
      chord.forEach((freq, idx) => {
        playTone(ctx, freq, 1.4, 'sine', idx === 0 ? 0.018 : 0.012, idx * 0.03);
      });
    } else {
      const melodyFreq = chord[(bgMusicStep + 1) % chord.length] * 2;
      playTone(ctx, melodyFreq, 0.55, 'triangle', 0.014, 0.08);
    }
    bgMusicStep = (bgMusicStep + 1) % 8;
  };

  playStep();
  bgMusicTimer = window.setInterval(playStep, 1150);
}

export function playSelectSound(enabled: boolean): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  playTone(ctx, 640, 0.05, 'triangle', 0.055, 0, 720);
}

export function playCoinSound(enabled: boolean, denominationCents: number): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  const pitchScale = denominationCents === 50 ? 1.12 : denominationCents === 100 ? 0.96 : 0.86;
  playTone(ctx, 1340 * pitchScale, 0.085, 'sine', 0.07);
  playTone(ctx, 2060 * pitchScale, 0.14, 'sine', 0.038, 0.02);
}

export function playDispenseSound(enabled: boolean, servedHappy: boolean, isVip = false): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  playTone(ctx, 175, 0.18, 'sawtooth', 0.02, 0, 210);
  playTone(ctx, 128, 0.16, 'triangle', 0.14, 0.18, 52);

  if (servedHappy) {
    playTone(ctx, 587, 0.08, 'sine', 0.06, 0.28);
    playTone(ctx, 784, 0.09, 'sine', 0.06, 0.36);
    playTone(ctx, isVip ? 1175 : 1046, 0.18, 'sine', 0.07, 0.44);
    if (isVip) {
      playTone(ctx, 1568, 0.24, 'triangle', 0.045, 0.54);
    }
  }
}

export function playCleanSound(enabled: boolean): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  playTone(ctx, 520, 0.07, 'sine', 0.05, 0, 880);
  playTone(ctx, 880, 0.11, 'triangle', 0.045, 0.06, 1240);
}

export function playTipCollectSound(enabled: boolean): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  [1046, 1318, 1568, 2093].forEach((freq, i) => {
    playTone(ctx, freq, 0.12, 'sine', 0.05, i * 0.045);
  });
}

export function playCustomerLeftSound(enabled: boolean): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  playTone(ctx, 280, 0.12, 'triangle', 0.06, 0, 220);
  playTone(ctx, 205, 0.18, 'triangle', 0.055, 0.12, 150);
}

export function playRefundSound(enabled: boolean): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  playTone(ctx, 1220, 0.065, 'sine', 0.05, 0);
  playTone(ctx, 940, 0.08, 'sine', 0.045, 0.07);
}

export function playErrorSound(enabled: boolean): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  playTone(ctx, 200, 0.075, 'square', 0.025, 0);
  playTone(ctx, 160, 0.1, 'square', 0.025, 0.09);
}

export function playRestockSound(enabled: boolean): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;
  playTone(ctx, 440, 0.065, 'triangle', 0.055, 0);
  playTone(ctx, 554, 0.065, 'triangle', 0.055, 0.06);
  playTone(ctx, 659, 0.12, 'triangle', 0.055, 0.12);
}
