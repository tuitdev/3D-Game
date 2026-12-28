import { useEffect, useState } from 'react';
import { Gamepad2, Keyboard, RotateCcw, Sliders, Smartphone, X } from 'lucide-react';
import {
  ACTION_LABELS,
  BindableAction,
  ControlSettings,
  DEFAULT_CONTROL_SETTINGS,
  DEFAULT_KEY_BINDINGS,
  DetectedDevice,
  InputMode,
  formatKeyCode,
} from '../types/controls';

interface ControlSettingsModalProps {
  open: boolean;
  settings: ControlSettings;
  detectedDevice: DetectedDevice;
  gamepadName: string | null;
  onChange: (next: ControlSettings) => void;
  onClose: () => void;
}

const BINDABLE_LIST: BindableAction[] = [
  'moveUp',
  'moveDown',
  'moveLeft',
  'moveRight',
  'sprint',
  'interact',
  'flyToggle',
  'flyUp',
  'flyDown',
  'cameraCycle',
  'emote',
];

export function ControlSettingsModal({
  open,
  settings,
  detectedDevice,
  gamepadName,
  onChange,
  onClose,
}: ControlSettingsModalProps) {
  const [rebinding, setRebinding] = useState<BindableAction | null>(null);

  useEffect(() => {
    if (!open || !rebinding) return;
    const onKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();
      if (e.code === 'Escape') {
        setRebinding(null);
        return;
      }
      onChange({
        ...settings,
        keyBindings: {
          ...settings.keyBindings,
          [rebinding]: e.code,
        },
      });
      setRebinding(null);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [open, rebinding, settings, onChange]);

  if (!open) return null;

  const patch = (partial: Partial<ControlSettings>) => onChange({ ...settings, ...partial });

  const deviceLabel =
    detectedDevice === 'gamepad'
      ? `Gamepad (${gamepadName ?? 'Connected'})`
      : detectedDevice === 'mobile-portrait'
      ? 'Phone Portrait'
      : detectedDevice === 'mobile-landscape'
      ? 'Phone Landscape'
      : detectedDevice === 'tablet'
      ? 'Tablet Touch'
      : 'Desktop Keyboard & Mouse';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Control Settings"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[540px] max-h-[88vh] overflow-y-auto rounded-2xl border border-white/[0.14] bg-slate-950 text-slate-100 shadow-2xl p-4 flex flex-col gap-3.5"
      >
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/[0.08]">
          <div>
            <h2 className="text-base font-bold inline-flex items-center gap-2" style={{ fontFamily: 'var(--font-display)' }}>
              <Sliders className="h-4 w-4 text-sky-400" aria-hidden="true" />
              Controls &amp; Device Settings
            </h2>
            <p className="text-[11px] font-mono text-slate-400 mt-0.5">
              Active device: <span className="text-sky-300">{deviceLabel}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="h-9 w-9 rounded-xl bg-white/[0.06] hover:bg-white/[0.14] inline-flex items-center justify-center"
            aria-label="Close settings"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Layout Mode Selector */}
        <div className="flex flex-col gap-1.5">
          <div className="text-[11px] font-semibold text-slate-300 inline-flex items-center gap-1.5">
            <Smartphone className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
            Control Layout Mode
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5 text-[11px] font-semibold">
            {(
              [
                ['auto', 'Auto'],
                ['desktop', 'Desktop'],
                ['mobile', 'Mobile'],
                ['tablet', 'Tablet'],
                ['gamepad', 'Gamepad'],
              ] as [InputMode, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => patch({ layoutMode: id })}
                className={`min-h-[36px] rounded-xl border whitespace-nowrap ${
                  settings.layoutMode === id
                    ? 'bg-sky-400 text-slate-950 border-sky-300 font-bold'
                    : 'bg-white/[0.05] text-slate-300 border-white/[0.09] hover:bg-white/[0.1]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Sliders */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-[11px]">
          <label className="flex flex-col gap-1">
            <span className="flex justify-between text-slate-300">
              <span>Mouse Look Sensitivity</span>
              <span className="font-mono text-sky-300 tabular-nums">{settings.mouseSensitivity.toFixed(1)}×</span>
            </span>
            <input
              type="range"
              min={0.4}
              max={2.2}
              step={0.1}
              value={settings.mouseSensitivity}
              onChange={(e) => patch({ mouseSensitivity: parseFloat(e.target.value) })}
              className="accent-sky-400"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="flex justify-between text-slate-300">
              <span>Touch Look Sensitivity</span>
              <span className="font-mono text-sky-300 tabular-nums">{settings.touchSensitivity.toFixed(1)}×</span>
            </span>
            <input
              type="range"
              min={0.4}
              max={2.2}
              step={0.1}
              value={settings.touchSensitivity}
              onChange={(e) => patch({ touchSensitivity: parseFloat(e.target.value) })}
              className="accent-sky-400"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="flex justify-between text-slate-300">
              <span>Gamepad Look Sensitivity</span>
              <span className="font-mono text-sky-300 tabular-nums">{settings.gamepadSensitivity.toFixed(1)}×</span>
            </span>
            <input
              type="range"
              min={0.4}
              max={2.2}
              step={0.1}
              value={settings.gamepadSensitivity}
              onChange={(e) => patch({ gamepadSensitivity: parseFloat(e.target.value) })}
              className="accent-sky-400"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="flex justify-between text-slate-300">
              <span>Touch Opacity</span>
              <span className="font-mono text-sky-300 tabular-nums">{Math.round(settings.controlOpacity * 100)}%</span>
            </span>
            <input
              type="range"
              min={0.45}
              max={1}
              step={0.05}
              value={settings.controlOpacity}
              onChange={(e) => patch({ controlOpacity: parseFloat(e.target.value) })}
              className="accent-sky-400"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="flex justify-between text-slate-300">
              <span>Joystick Size</span>
              <span className="font-mono text-sky-300 tabular-nums">{Math.round(settings.joystickSize * 100)}%</span>
            </span>
            <input
              type="range"
              min={0.75}
              max={1.35}
              step={0.05}
              value={settings.joystickSize}
              onChange={(e) => patch({ joystickSize: parseFloat(e.target.value) })}
              className="accent-sky-400"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="flex justify-between text-slate-300">
              <span>Button Size</span>
              <span className="font-mono text-sky-300 tabular-nums">{Math.round(settings.buttonSize * 100)}%</span>
            </span>
            <input
              type="range"
              min={0.8}
              max={1.3}
              step={0.05}
              value={settings.buttonSize}
              onChange={(e) => patch({ buttonSize: parseFloat(e.target.value) })}
              className="accent-sky-400"
            />
          </label>
        </div>

        {/* Toggles */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px] font-semibold">
          <button
            type="button"
            onClick={() => patch({ showBalanceLabels: !settings.showBalanceLabels })}
            className={`min-h-[38px] rounded-xl border px-2.5 ${
              settings.showBalanceLabels
                ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                : 'bg-white/[0.04] border-white/[0.1] text-slate-400'
            }`}
          >
            Balances: {settings.showBalanceLabels ? 'ON' : 'OFF'}
          </button>
          <button
            type="button"
            onClick={() => patch({ showControlGuide: !settings.showControlGuide })}
            className={`min-h-[38px] rounded-xl border px-2.5 ${
              settings.showControlGuide
                ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                : 'bg-white/[0.04] border-white/[0.1] text-slate-400'
            }`}
          >
            Hints: {settings.showControlGuide ? 'ON' : 'OFF'}
          </button>
          <button
            type="button"
            onClick={() => patch({ invertY: !settings.invertY })}
            className={`min-h-[38px] rounded-xl border px-2.5 ${
              settings.invertY
                ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                : 'bg-white/[0.04] border-white/[0.1] text-slate-400'
            }`}
          >
            Invert Y: {settings.invertY ? 'ON' : 'OFF'}
          </button>
        </div>

        {/* Gamepad Quick Guide */}
        <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] px-3 py-2 text-[10.5px] text-slate-300 flex flex-col gap-1">
          <div className="font-semibold text-slate-100 inline-flex items-center gap-1.5">
            <Gamepad2 className="h-3.5 w-3.5 text-violet-400" aria-hidden="true" />
            Gamepad Mapping (Auto Hot-Plug)
          </div>
          <div className="font-mono text-[10px] text-slate-400 flex flex-wrap gap-x-3 gap-y-0.5">
            <span>LS: Move</span>
            <span>RS: Look</span>
            <span>A: Interact</span>
            <span>Y: Fly</span>
            <span>X: Camera</span>
            <span>B: Wave</span>
            <span>L3/LB: Sprint</span>
            <span>RT/LT: Ascend/Descend</span>
          </div>
        </div>

        {/* Keyboard Keybinding Remapper */}
        <div className="flex flex-col gap-1.5">
          <div className="text-[11px] font-semibold text-slate-300 inline-flex items-center gap-1.5">
            <Keyboard className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
            Keyboard Bindings (click to remap, Esc to cancel)
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
            {BINDABLE_LIST.map((action) => {
              const listening = rebinding === action;
              return (
                <button
                  key={action}
                  type="button"
                  onClick={() => setRebinding(listening ? null : action)}
                  className={`min-h-[34px] rounded-lg border px-2 flex items-center justify-between gap-2 text-[10.5px] ${
                    listening
                      ? 'bg-sky-400 text-slate-950 border-sky-300 font-bold'
                      : 'bg-white/[0.04] hover:bg-white/[0.09] border-white/[0.09] text-slate-200'
                  }`}
                >
                  <span className="truncate">{ACTION_LABELS[action]}</span>
                  <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-black/25 shrink-0">
                    {listening ? 'Press…' : formatKeyCode(settings.keyBindings[action])}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.08]">
          <button
            type="button"
            onClick={() => {
              setRebinding(null);
              onChange({
                ...DEFAULT_CONTROL_SETTINGS,
                keyBindings: { ...DEFAULT_KEY_BINDINGS },
              });
            }}
            className="min-h-[38px] px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-slate-200 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset to Defaults
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] px-4 rounded-xl bg-sky-400 hover:bg-sky-300 text-slate-950 text-xs font-bold"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
