import { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Camera,
  Feather,
  Gamepad2,
  Hand,
  Zap,
} from 'lucide-react';
import { ControlSettings } from '../types/controls';

interface VirtualControlsProps {
  settings: ControlSettings;
  showTouch: boolean;
  showGamepad: boolean;
  gamepadName: string | null;
  flyMode: boolean;
  onAnalogMove: (x: number, y: number) => void;
  onSprint: (active: boolean) => void;
  onFlyUp: (active: boolean) => void;
  onFlyDown: (active: boolean) => void;
  onInteract: () => void;
  onFlyToggle: () => void;
  onCameraCycle: () => void;
  onEmote: () => void;
}

export function VirtualControls({
  settings,
  showTouch,
  showGamepad,
  gamepadName,
  flyMode,
  onAnalogMove,
  onSprint,
  onFlyUp,
  onFlyDown,
  onInteract,
  onFlyToggle,
  onCameraCycle,
  onEmote,
}: VirtualControlsProps) {
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [sprintLocked, setSprintLocked] = useState(false);
  const [activeBtn, setActiveBtn] = useState<string | null>(null);
  const stickRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);

  const stickDiameter = Math.round(118 * settings.joystickSize);
  const maxRadius = stickDiameter * 0.36;
  const btnPx = Math.max(44, Math.round(48 * settings.buttonSize));

  const updateStick = (clientX: number, clientY: number) => {
    const el = stickRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxRadius) {
      dx = (dx / dist) * maxRadius;
      dy = (dy / dist) * maxRadius;
    }
    setKnobOffset({ x: dx, y: dy });
    const nx = dx / maxRadius;
    const ny = -dy / maxRadius;
    onAnalogMove(nx, ny);
  };

  const resetStick = () => {
    pointerIdRef.current = null;
    setKnobOffset({ x: 0, y: 0 });
    onAnalogMove(0, 0);
  };

  const bindHoldBtn = (id: string, cb: (active: boolean) => void) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setActiveBtn(id);
      cb(true);
    },
    onPointerUp: (e: React.PointerEvent) => {
      e.stopPropagation();
      setActiveBtn((prev) => (prev === id ? null : prev));
      cb(false);
    },
    onPointerCancel: () => {
      setActiveBtn((prev) => (prev === id ? null : prev));
      cb(false);
    },
    onPointerLeave: () => {
      setActiveBtn((prev) => (prev === id ? null : prev));
      cb(false);
    },
  });

  return (
    <>
      {/* Dynamic Gamepad Prompt Strip */}
      {showGamepad && settings.showControlGuide && (
        <div
          className="fixed bottom-3 left-1/2 -translate-x-1/2 z-20 pointer-events-none flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 rounded-xl border border-white/[0.14] bg-slate-950/88 px-3 py-1.5 text-[10.5px] font-mono text-slate-200 max-w-[94vw]"
        >
          <span className="inline-flex items-center gap-1 text-violet-300 font-semibold">
            <Gamepad2 className="h-3.5 w-3.5" aria-hidden="true" />
            {gamepadName ?? 'Gamepad'}
          </span>
          <span><strong className="text-sky-300">LS</strong> Move</span>
          <span><strong className="text-sky-300">RS</strong> Look</span>
          <span><strong className="text-emerald-300">A</strong> Act</span>
          <span><strong className="text-amber-300">Y</strong> Fly</span>
          <span><strong className="text-fuchsia-300">X</strong> Cam</span>
          <span><strong className="text-rose-300">B</strong> Wave</span>
          <span><strong className="text-cyan-300">RT/LT</strong> Alt</span>
        </div>
      )}

      {/* Touch Analog Joystick + Ergonomic Action Pad */}
      {showTouch && (
        <div
          className="fixed inset-x-0 bottom-0 z-20 pointer-events-none flex items-end justify-between px-3 sm:px-5 pb-3 sm:pb-5 safe-bottom"
          style={{ opacity: settings.controlOpacity }}
        >
          {/* Left Thumb: Virtual Analog Joystick */}
          <div
            ref={stickRef}
            onPointerDown={(e) => {
              if (pointerIdRef.current !== null) return;
              e.preventDefault();
              e.stopPropagation();
              pointerIdRef.current = e.pointerId;
              try {
                (e.currentTarget as HTMLDivElement).setPointerCapture(e.pointerId);
              } catch {
                // Ignore
              }
              updateStick(e.clientX, e.clientY);
            }}
            onPointerMove={(e) => {
              if (pointerIdRef.current !== e.pointerId) return;
              e.preventDefault();
              e.stopPropagation();
              updateStick(e.clientX, e.clientY);
            }}
            onPointerUp={(e) => {
              if (pointerIdRef.current !== e.pointerId) return;
              e.stopPropagation();
              resetStick();
            }}
            onPointerCancel={resetStick}
            style={{ width: stickDiameter, height: stickDiameter, touchAction: 'none' }}
            className="pointer-events-auto relative rounded-full border-2 border-white/25 bg-slate-950/65 flex items-center justify-center shadow-lg select-none"
            aria-label="Movement Joystick"
          >
            <div className="absolute inset-3 rounded-full border border-white/10 pointer-events-none" />
            <div
              className="rounded-full bg-sky-400/90 border-2 border-white/80 shadow-md pointer-events-none"
              style={{
                width: Math.round(stickDiameter * 0.42),
                height: Math.round(stickDiameter * 0.42),
                transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)`,
              }}
            />
          </div>

          {/* Right Thumb: Responsive ≥44px Action Buttons */}
          <div className="pointer-events-auto flex flex-col items-end gap-2 select-none" style={{ touchAction: 'none' }}>
            {flyMode && (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  {...bindHoldBtn('flyUp', onFlyUp)}
                  style={{ width: btnPx, height: btnPx, touchAction: 'none' }}
                  className={`rounded-2xl border flex items-center justify-center shadow-md ${
                    activeBtn === 'flyUp'
                      ? 'bg-sky-300 text-slate-950 border-white scale-95'
                      : 'bg-sky-500/80 text-white border-sky-200/60'
                  }`}
                  aria-label="Fly Up"
                >
                  <ArrowUp className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  {...bindHoldBtn('flyDown', onFlyDown)}
                  style={{ width: btnPx, height: btnPx, touchAction: 'none' }}
                  className={`rounded-2xl border flex items-center justify-center shadow-md ${
                    activeBtn === 'flyDown'
                      ? 'bg-sky-300 text-slate-950 border-white scale-95'
                      : 'bg-slate-900/80 text-sky-200 border-sky-300/40'
                  }`}
                  aria-label="Fly Down"
                >
                  <ArrowDown className="h-5 w-5" />
                </button>
              </div>
            )}

            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onEmote();
                }}
                style={{ width: btnPx, height: btnPx, touchAction: 'none' }}
                className="rounded-2xl border border-white/20 bg-slate-950/75 active:bg-amber-400 active:text-slate-950 text-amber-200 flex items-center justify-center shadow-md"
                aria-label="Wave"
              >
                <Hand className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onCameraCycle();
                }}
                style={{ width: btnPx, height: btnPx, touchAction: 'none' }}
                className="rounded-2xl border border-white/20 bg-slate-950/75 active:bg-sky-400 active:text-slate-950 text-sky-200 flex items-center justify-center shadow-md"
                aria-label="Cycle Camera"
              >
                <Camera className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onFlyToggle();
                }}
                style={{ width: btnPx, height: btnPx, touchAction: 'none' }}
                className={`rounded-2xl border flex items-center justify-center shadow-md ${
                  flyMode
                    ? 'bg-sky-400 text-slate-950 border-white'
                    : 'bg-slate-950/75 text-sky-200 border-sky-400/35'
                }`}
                aria-label="Toggle Fly Mode"
              >
                <Feather className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  const next = !sprintLocked;
                  setSprintLocked(next);
                  onSprint(next);
                }}
                style={{ width: btnPx, height: btnPx, touchAction: 'none' }}
                className={`rounded-2xl border flex items-center justify-center shadow-md ${
                  sprintLocked
                    ? 'bg-amber-400 text-slate-950 border-white'
                    : 'bg-slate-950/75 text-amber-200 border-amber-400/35'
                }`}
                aria-label="Toggle Sprint"
              >
                <Zap className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onInteract();
                }}
                style={{ width: btnPx * 2 + 8, height: btnPx, touchAction: 'none' }}
                className="col-span-2 rounded-2xl border-2 border-emerald-300/70 bg-emerald-500/85 active:bg-emerald-300 active:text-slate-950 text-white font-bold text-xs uppercase tracking-wide flex items-center justify-center shadow-lg"
                aria-label="Interact"
              >
                Interact
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
