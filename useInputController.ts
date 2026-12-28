import { useEffect, useRef, useState } from 'react';
import { ControlSettings, DetectedDevice } from '../types/controls';

interface InputControllerActions {
  onAnalogMove: (x: number, y: number) => void;
  onAnalogLook: (x: number, y: number) => void;
  onSprint: (active: boolean) => void;
  onFlyUp: (active: boolean) => void;
  onFlyDown: (active: boolean) => void;
  onKeyMove: (dir: 'left' | 'right' | 'up' | 'down' | 'turnLeft' | 'turnRight', active: boolean) => void;
  onInteract: () => void;
  onFlyToggle: () => void;
  onCameraCycle: () => void;
  onEmote: () => void;
  onClearAll: () => void;
}

export interface InputControllerState {
  detectedDevice: DetectedDevice;
  showTouchControls: boolean;
  showGamepadPrompts: boolean;
  gamepadName: string | null;
}

function detectViewportDevice(hasGamepad: boolean): DetectedDevice {
  if (hasGamepad) return 'gamepad';
  const w = window.innerWidth;
  const h = window.innerHeight;
  const hasTouch =
    (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) ||
    navigator.maxTouchPoints > 0;
  if (!hasTouch) return 'desktop';
  const minDim = Math.min(w, h);
  if (minDim >= 650) return 'tablet';
  return w >= h ? 'mobile-landscape' : 'mobile-portrait';
}

function applyDeadzone(v: number, dz = 0.16): number {
  const abs = Math.abs(v);
  if (abs <= dz) return 0;
  const scaled = (abs - dz) / (1 - dz);
  return Math.sign(v) * Math.min(1, scaled);
}

export function useInputController(
  settings: ControlSettings,
  actions: InputControllerActions,
  blocked: boolean
): InputControllerState {
  const [gamepadName, setGamepadName] = useState<string | null>(null);
  const [viewportDevice, setViewportDevice] = useState<DetectedDevice>(() => detectViewportDevice(false));
  const actionsRef = useRef(actions);
  const settingsRef = useRef(settings);
  const blockedRef = useRef(blocked);
  actionsRef.current = actions;
  settingsRef.current = settings;
  blockedRef.current = blocked;

  useEffect(() => {
    const updateDevice = () => {
      const pads = typeof navigator.getGamepads === 'function' ? Array.from(navigator.getGamepads()).filter(Boolean) : [];
      const activePad = pads[0] ?? null;
      setGamepadName(activePad ? activePad.id.replace(/\s*\(.*?\)\s*/g, '').trim() || 'Controller' : null);
      setViewportDevice(detectViewportDevice(Boolean(activePad)));
    };

    const onConnect = () => updateDevice();
    const onDisconnect = () => {
      actionsRef.current.onAnalogMove(0, 0);
      actionsRef.current.onAnalogLook(0, 0);
      actionsRef.current.onSprint(false);
      actionsRef.current.onFlyUp(false);
      actionsRef.current.onFlyDown(false);
      updateDevice();
    };

    updateDevice();
    window.addEventListener('resize', updateDevice);
    window.addEventListener('orientationchange', updateDevice);
    window.addEventListener('gamepadconnected', onConnect);
    window.addEventListener('gamepaddisconnected', onDisconnect);
    return () => {
      window.removeEventListener('resize', updateDevice);
      window.removeEventListener('orientationchange', updateDevice);
      window.removeEventListener('gamepadconnected', onConnect);
      window.removeEventListener('gamepaddisconnected', onDisconnect);
    };
  }, []);

  // Customizable Keyboard bindings
  useEffect(() => {
    const isTypingTarget = (target: EventTarget | null) => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (blockedRef.current || isTypingTarget(e.target)) return;
      const kb = settingsRef.current.keyBindings;
      const code = e.code;

      if (code === kb.moveLeft || code === 'ArrowLeft') { e.preventDefault(); actionsRef.current.onKeyMove('left', true); }
      else if (code === kb.moveRight || code === 'ArrowRight') { e.preventDefault(); actionsRef.current.onKeyMove('right', true); }
      else if (code === kb.moveUp || code === 'ArrowUp') { e.preventDefault(); actionsRef.current.onKeyMove('up', true); }
      else if (code === kb.moveDown || code === 'ArrowDown') { e.preventDefault(); actionsRef.current.onKeyMove('down', true); }
      else if (code === kb.turnLeft) { actionsRef.current.onKeyMove('turnLeft', true); }
      else if (code === kb.turnRight) { actionsRef.current.onKeyMove('turnRight', true); }
      else if (code === kb.sprint || code === 'ShiftRight') { actionsRef.current.onSprint(true); }
      else if (code === kb.flyUp) { e.preventDefault(); actionsRef.current.onFlyUp(true); }
      else if (code === kb.flyDown) { actionsRef.current.onFlyDown(true); }
      else if (code === kb.flyToggle && !e.repeat) { actionsRef.current.onFlyToggle(); }
      else if (code === kb.interact && !e.repeat) { actionsRef.current.onInteract(); }
      else if (code === kb.cameraCycle && !e.repeat) { actionsRef.current.onCameraCycle(); }
      else if (code === kb.emote && !e.repeat) { actionsRef.current.onEmote(); }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const kb = settingsRef.current.keyBindings;
      const code = e.code;
      if (code === kb.moveLeft || code === 'ArrowLeft') actionsRef.current.onKeyMove('left', false);
      else if (code === kb.moveRight || code === 'ArrowRight') actionsRef.current.onKeyMove('right', false);
      else if (code === kb.moveUp || code === 'ArrowUp') actionsRef.current.onKeyMove('up', false);
      else if (code === kb.moveDown || code === 'ArrowDown') actionsRef.current.onKeyMove('down', false);
      else if (code === kb.turnLeft) actionsRef.current.onKeyMove('turnLeft', false);
      else if (code === kb.turnRight) actionsRef.current.onKeyMove('turnRight', false);
      else if (code === kb.sprint || code === 'ShiftRight') actionsRef.current.onSprint(false);
      else if (code === kb.flyUp) actionsRef.current.onFlyUp(false);
      else if (code === kb.flyDown) actionsRef.current.onFlyDown(false);
    };

    const handleBlur = () => actionsRef.current.onClearAll();

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
      window.removeEventListener('blur', handleBlur);
    };
  }, []);

  // Gamepad polling loop (auto hot-plug + deadzone + edge triggers)
  useEffect(() => {
    let rafId = 0;
    let prevA = false;
    let prevB = false;
    let prevX = false;
    let prevY = false;
    let wasDrivingPad = false;

    const poll = () => {
      rafId = window.requestAnimationFrame(poll);
      if (typeof navigator.getGamepads !== 'function') return;
      const pads = navigator.getGamepads();
      let pad: Gamepad | null = null;
      for (let i = 0; i < pads.length; i++) {
        if (pads[i] && pads[i]!.connected) {
          pad = pads[i];
          break;
        }
      }
      if (!pad) {
        if (wasDrivingPad) {
          wasDrivingPad = false;
          actionsRef.current.onAnalogMove(0, 0);
          actionsRef.current.onAnalogLook(0, 0);
          actionsRef.current.onSprint(false);
          actionsRef.current.onFlyUp(false);
          actionsRef.current.onFlyDown(false);
        }
        return;
      }

      if (blockedRef.current) return;

      const lx = applyDeadzone(pad.axes[0] ?? 0);
      const ly = applyDeadzone(pad.axes[1] ?? 0);
      const rx = applyDeadzone(pad.axes[2] ?? 0);
      const ry = applyDeadzone(pad.axes[3] ?? 0);
      const sens = settingsRef.current.gamepadSensitivity;
      const inv = settingsRef.current.invertY ? -1 : 1;

      const isMovingOrLooking = Math.abs(lx) > 0 || Math.abs(ly) > 0 || Math.abs(rx) > 0 || Math.abs(ry) > 0;
      if (isMovingOrLooking || wasDrivingPad) {
        wasDrivingPad = isMovingOrLooking;
        actionsRef.current.onAnalogMove(lx, -ly);
        actionsRef.current.onAnalogLook(rx * sens, ry * sens * inv);
      }

      const btnA = Boolean(pad.buttons[0]?.pressed);
      const btnB = Boolean(pad.buttons[1]?.pressed);
      const btnX = Boolean(pad.buttons[2]?.pressed);
      const btnY = Boolean(pad.buttons[3]?.pressed);
      const lb = Boolean(pad.buttons[4]?.pressed);
      const l3 = Boolean(pad.buttons[10]?.pressed);
      const lt = (pad.buttons[6]?.value ?? 0) > 0.35;
      const rt = (pad.buttons[7]?.value ?? 0) > 0.35;

      if (btnA && !prevA) actionsRef.current.onInteract();
      if (btnB && !prevB) actionsRef.current.onEmote();
      if (btnX && !prevX) actionsRef.current.onCameraCycle();
      if (btnY && !prevY) actionsRef.current.onFlyToggle();

      if (lb || l3) {
        wasDrivingPad = true;
        actionsRef.current.onSprint(true);
      } else if (wasDrivingPad) {
        actionsRef.current.onSprint(false);
      }

      if (rt) {
        wasDrivingPad = true;
        actionsRef.current.onFlyUp(true);
      } else if (wasDrivingPad) {
        actionsRef.current.onFlyUp(false);
      }

      if (lt) {
        wasDrivingPad = true;
        actionsRef.current.onFlyDown(true);
      } else if (wasDrivingPad) {
        actionsRef.current.onFlyDown(false);
      }

      prevA = btnA;
      prevB = btnB;
      prevX = btnX;
      prevY = btnY;
    };

    rafId = window.requestAnimationFrame(poll);
    return () => window.cancelAnimationFrame(rafId);
  }, []);

  const effectiveMode = settings.layoutMode;
  const showTouchControls =
    effectiveMode === 'mobile' ||
    effectiveMode === 'tablet' ||
    (effectiveMode === 'auto' &&
      (viewportDevice === 'mobile-portrait' || viewportDevice === 'mobile-landscape' || viewportDevice === 'tablet'));

  const showGamepadPrompts =
    effectiveMode === 'gamepad' || (effectiveMode === 'auto' && viewportDevice === 'gamepad');

  return {
    detectedDevice:
      effectiveMode === 'gamepad'
        ? 'gamepad'
        : effectiveMode === 'mobile'
        ? 'mobile-portrait'
        : effectiveMode === 'tablet'
        ? 'tablet'
        : effectiveMode === 'desktop'
        ? 'desktop'
        : viewportDevice,
    showTouchControls,
    showGamepadPrompts,
    gamepadName,
  };
}
