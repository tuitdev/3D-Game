export type InputMode = 'auto' | 'desktop' | 'mobile' | 'tablet' | 'gamepad';

export type DetectedDevice = 'desktop' | 'mobile-portrait' | 'mobile-landscape' | 'tablet' | 'gamepad';

export type BindableAction =
  | 'moveUp'
  | 'moveDown'
  | 'moveLeft'
  | 'moveRight'
  | 'sprint'
  | 'interact'
  | 'flyToggle'
  | 'flyUp'
  | 'flyDown'
  | 'cameraCycle'
  | 'emote'
  | 'turnLeft'
  | 'turnRight';

export type KeyBindings = Record<BindableAction, string>;

export interface ControlSettings {
  layoutMode: InputMode;
  joystickSize: number;     // 0.75 .. 1.35
  buttonSize: number;       // 0.8 .. 1.3
  controlOpacity: number;   // 0.45 .. 1.0
  mouseSensitivity: number; // 0.4 .. 2.2
  touchSensitivity: number; // 0.4 .. 2.2
  gamepadSensitivity: number; // 0.4 .. 2.2
  invertY: boolean;
  showBalanceLabels: boolean;
  showControlGuide: boolean;
  keyBindings: KeyBindings;
}

export const DEFAULT_KEY_BINDINGS: KeyBindings = {
  moveUp: 'KeyW',
  moveDown: 'KeyS',
  moveLeft: 'KeyA',
  moveRight: 'KeyD',
  sprint: 'ShiftLeft',
  interact: 'KeyE',
  flyToggle: 'KeyG',
  flyUp: 'Space',
  flyDown: 'KeyC',
  cameraCycle: 'KeyV',
  emote: 'KeyF',
  turnLeft: 'KeyQ',
  turnRight: 'KeyR',
};

export const ACTION_LABELS: Record<BindableAction, string> = {
  moveUp: 'Move Forward',
  moveDown: 'Move Backward',
  moveLeft: 'Move Left',
  moveRight: 'Move Right',
  sprint: 'Sprint / Boost',
  interact: 'Interact / Inspect',
  flyToggle: 'Toggle Fly Mode',
  flyUp: 'Fly Up',
  flyDown: 'Fly Down',
  cameraCycle: 'Cycle Camera',
  emote: 'Wave / Emote',
  turnLeft: 'Turn Left',
  turnRight: 'Turn Right',
};

export const DEFAULT_CONTROL_SETTINGS: ControlSettings = {
  layoutMode: 'auto',
  joystickSize: 1.0,
  buttonSize: 1.0,
  controlOpacity: 0.9,
  mouseSensitivity: 1.0,
  touchSensitivity: 1.0,
  gamepadSensitivity: 1.0,
  invertY: false,
  showBalanceLabels: true,
  showControlGuide: true,
  keyBindings: { ...DEFAULT_KEY_BINDINGS },
};

const STORAGE_KEY = 'vending_shop_controls_v1';

export function formatKeyCode(code: string): string {
  if (!code) return '—';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code === 'ShiftLeft' || code === 'ShiftRight') return 'Shift';
  if (code === 'ControlLeft' || code === 'ControlRight') return 'Ctrl';
  if (code === 'Space') return 'Space';
  if (code === 'ArrowUp') return '↑';
  if (code === 'ArrowDown') return '↓';
  if (code === 'ArrowLeft') return '←';
  if (code === 'ArrowRight') return '→';
  return code;
}

export function loadControlSettings(): ControlSettings {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CONTROL_SETTINGS, keyBindings: { ...DEFAULT_KEY_BINDINGS } };
    const parsed = JSON.parse(raw) as Partial<ControlSettings>;
    return {
      ...DEFAULT_CONTROL_SETTINGS,
      ...parsed,
      keyBindings: {
        ...DEFAULT_KEY_BINDINGS,
        ...(parsed.keyBindings ?? {}),
      },
    };
  } catch {
    return { ...DEFAULT_CONTROL_SETTINGS, keyBindings: { ...DEFAULT_KEY_BINDINGS } };
  }
}

export function saveControlSettings(settings: ControlSettings): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage quota errors
  }
}
