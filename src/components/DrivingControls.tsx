import { useRef, useState, type PointerEvent } from 'react';
import { TELOLET_PRESETS } from '../game/teloletAudio';
import type { VirtualTouchControls } from '../game/GameEngine';
import type { AssistMode, CameraMode, HudSnapshot, SteeringMode } from '../game/types';

interface DrivingControlsProps {
  hud: HudSnapshot;
  steeringMode: SteeringMode;
  assistMode: AssistMode;
  cameraMode: CameraMode;
  onVirtualInput: (partial: Partial<VirtualTouchControls>) => void;
  onTriggerTelolet: (presetId: string) => void;
  onToggleWalkMode: () => void;
  onJump: () => void;
  onWave: () => void;
  onToggleLights: () => void;
  onToggleStrobo: () => void;
  onToggleDoor: () => void;
  onToggleWipers: () => void;
  onToggleHazard: () => void;
  onCycleCamera: () => void;
  onToggleSteeringMode: () => void;
  onToggleAssistMode: () => void;
}

export function DrivingControls({
  hud,
  steeringMode,
  assistMode,
  cameraMode,
  onVirtualInput,
  onTriggerTelolet,
  onToggleWalkMode,
  onJump,
  onWave,
  onToggleLights,
  onToggleStrobo,
  onToggleDoor,
  onToggleWipers,
  onToggleHazard,
  onCycleCamera,
  onToggleSteeringMode,
  onToggleAssistMode,
}: DrivingControlsProps) {
  const [dockExpanded, setDockExpanded] = useState(true);
  const [sprintLocked, setSprintLocked] = useState(false);

  // Interactive Steering Wheel state
  const wheelRef = useRef<HTMLDivElement | null>(null);
  const wheelPointerId = useRef<number | null>(null);
  const [wheelSteerVisual, setWheelSteerVisual] = useState(0);

  // GTA-style 360° Virtual Analog Joystick state
  const stickRef = useRef<HTMLDivElement | null>(null);
  const stickPointerId = useRef<number | null>(null);
  const [stickKnob, setStickKnob] = useState<{ x: number; y: number }>({ x: 0, y: 0 });

  const handleWheelPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const el = wheelRef.current;
    if (el) {
      const rect = el.getBoundingClientRect();
      const distFromCenter = Math.hypot(
        e.clientX - (rect.left + rect.width / 2),
        e.clientY - (rect.top + rect.height / 2),
      );
      // Tapping center horn cap blasts quick Telolet!
      if (distFromCenter < rect.width * 0.16) {
        onTriggerTelolet('klakson_bus');
        return;
      }
    }
    wheelPointerId.current = e.pointerId;
    updateWheelFromPointer(e.clientX, e.clientY);
  };

  const handleWheelPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (wheelPointerId.current !== e.pointerId) return;
    updateWheelFromPointer(e.clientX, e.clientY);
  };

  const handleWheelPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (wheelPointerId.current !== e.pointerId) return;
    wheelPointerId.current = null;
    setWheelSteerVisual(0);
    onVirtualInput({ steer: 0 });
  };

  const updateWheelFromPointer = (clientX: number, clientY: number) => {
    const el = wheelRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = clientX - cx;
    const dy = clientY - cy;
    const raw = Math.max(-1, Math.min(1, dx / (rect.width * 0.42)));
    const steerVal = Math.abs(dx) < 5 && Math.abs(dy) < 5 ? 0 : raw;
    setWheelSteerVisual(steerVal);
    onVirtualInput({ steer: steerVal });
  };

  // 360-degree Analog Thumbstick handlers for GTA-style walking
  const updateStickFromPointer = (clientX: number, clientY: number) => {
    const el = stickRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const maxR = rect.width * 0.36;
    const dx = clientX - (rect.left + rect.width / 2);
    const dy = clientY - (rect.top + rect.height / 2);
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxR);
    const angle = Math.atan2(dy, dx);
    const kx = dist > 2 ? Math.cos(angle) * clamped : 0;
    const ky = dist > 2 ? Math.sin(angle) * clamped : 0;
    setStickKnob({ x: kx, y: ky });
    onVirtualInput({
      walkStrafe: kx / maxR,
      walkForward: -ky / maxR,
    });
  };

  const handleStickDown = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    stickPointerId.current = e.pointerId;
    updateStickFromPointer(e.clientX, e.clientY);
  };

  const handleStickMove = (e: PointerEvent<HTMLDivElement>) => {
    if (stickPointerId.current !== e.pointerId) return;
    updateStickFromPointer(e.clientX, e.clientY);
  };

  const handleStickUp = (e: PointerEvent<HTMLDivElement>) => {
    if (stickPointerId.current !== e.pointerId) return;
    stickPointerId.current = null;
    setStickKnob({ x: 0, y: 0 });
    onVirtualInput({ walkForward: 0, walkStrafe: 0 });
  };

  const activeSteer = wheelPointerId.current !== null ? wheelSteerVisual : hud.steeringAngle;
  const effectiveWheelAngle = activeSteer * 125;
  const steerLeftActive = activeSteer < -0.15;
  const steerRightActive = activeSteer > 0.15;

  return (
    <>
      {/* GTA-style Proximity Prompt when standing near the bus door on foot */}
      {hud.mode === 'walking' && (
        <div className="pointer-events-none fixed bottom-[285px] md:bottom-[128px] left-1/2 -translate-x-1/2 z-20 flex items-center gap-2">
          {hud.canBoardBus && (
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleWalkMode();
              }}
              className="pointer-events-auto cursor-pointer rounded-xl border-2 border-emerald-300 bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs px-3.5 py-2 shadow-lg"
            >
              Masuk Pintu Bus [E]
            </button>
          )}
          {hud.nearbyGreetLabel && (
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onWave();
              }}
              className="pointer-events-auto cursor-pointer rounded-xl border-2 border-amber-300 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs px-3.5 py-2 shadow-lg"
            >
              Sapa {hud.nearbyGreetLabel} [G]
            </button>
          )}
        </div>
      )}

      {/* Bottom-Left Steering Wheel / Arrow Pads OR GTA 360° Analog Joystick */}
      <div className="pointer-events-auto fixed bottom-4 left-3 sm:left-5 z-20 flex flex-col items-start gap-2">
        {hud.mode === 'driving' ? (
          <>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleSteeringMode();
                }}
                aria-label="Ganti Mode Setir atau Panah"
                className="cursor-pointer rounded-lg border border-amber-300/60 px-2.5 py-1 text-[11px] font-extrabold text-amber-200"
                style={{ backgroundColor: 'rgba(11, 35, 46, 0.9)' }}
              >
                {steeringMode === 'wheel' ? 'Mode: Setir' : 'Mode: Panah'}
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleAssistMode();
                }}
                aria-label="Ganti Mode Anak atau Pro"
                className="cursor-pointer rounded-lg border border-emerald-300/60 px-2.5 py-1 text-[11px] font-extrabold text-emerald-200"
                style={{ backgroundColor: 'rgba(11, 35, 46, 0.9)' }}
              >
                {assistMode === 'kid' ? 'Anak (<10th)' : 'Mode Pro'}
              </button>
            </div>

            {steeringMode === 'wheel' ? (
              <div
                ref={wheelRef}
                role="slider"
                aria-label="Setir Bus"
                aria-valuemin={-100}
                aria-valuemax={100}
                aria-valuenow={Math.round(activeSteer * 100)}
                onPointerDown={handleWheelPointerDown}
                onPointerMove={handleWheelPointerMove}
                onPointerUp={handleWheelPointerUp}
                onPointerCancel={handleWheelPointerUp}
                className="cursor-grab active:cursor-grabbing touch-none w-[116px] h-[116px] sm:w-[134px] sm:h-[134px] flex items-center justify-center rounded-full border border-amber-400/35"
                style={{ backgroundColor: 'rgba(10, 28, 36, 0.65)' }}
              >
                <svg
                  viewBox="0 0 120 120"
                  className="w-full h-full drop-shadow-[0_6px_12px_rgba(0,0,0,0.6)]"
                  style={{ transform: `rotate(${effectiveWheelAngle.toFixed(1)}deg)` }}
                >
                  <circle cx="60" cy="60" r="50" fill="none" stroke="#1e293b" strokeWidth="14" />
                  <circle
                    cx="60"
                    cy="60"
                    r="50"
                    fill="none"
                    stroke={Math.abs(activeSteer) > 0.1 ? '#fde047' : '#f59e0b'}
                    strokeWidth="3.5"
                    strokeDasharray="16 8"
                  />
                  {/* Top center red grip stripe */}
                  <rect x="55" y="4" width="10" height="14" rx="3" fill="#ef4444" />
                  {/* Spokes */}
                  <line x1="18" y1="62" x2="102" y2="62" stroke="#334155" strokeWidth="10" strokeLinecap="round" />
                  <line x1="60" y1="62" x2="60" y2="106" stroke="#334155" strokeWidth="10" strokeLinecap="round" />
                  {/* Center Horn Cap (tappable!) */}
                  <circle cx="60" cy="60" r="18" fill="#0f2f3d" stroke="#fde047" strokeWidth="3" />
                  <text x="60" y="64" textAnchor="middle" fill="#fde047" fontSize="10" fontWeight="800">
                    KLAKSON
                  </text>
                </svg>
              </div>
            ) : (
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label="Belok Kiri"
                  onPointerDown={() => onVirtualInput({ steer: -1 })}
                  onPointerUp={() => onVirtualInput({ steer: 0 })}
                  onPointerLeave={() => onVirtualInput({ steer: 0 })}
                  onPointerCancel={() => onVirtualInput({ steer: 0 })}
                  className={`cursor-pointer touch-none w-16 h-16 sm:w-18 sm:h-18 rounded-2xl border-2 font-black text-2xl shadow-lg active:scale-95 ${
                    steerLeftActive
                      ? 'border-white bg-amber-400 text-slate-950 scale-95'
                      : 'border-amber-300/80 text-amber-200'
                  }`}
                  style={steerLeftActive ? undefined : { backgroundColor: 'rgba(13, 42, 54, 0.92)' }}
                >
                  ◀
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label="Belok Kanan"
                  onPointerDown={() => onVirtualInput({ steer: 1 })}
                  onPointerUp={() => onVirtualInput({ steer: 0 })}
                  onPointerLeave={() => onVirtualInput({ steer: 0 })}
                  onPointerCancel={() => onVirtualInput({ steer: 0 })}
                  className={`cursor-pointer touch-none w-16 h-16 sm:w-18 sm:h-18 rounded-2xl border-2 font-black text-2xl shadow-lg active:scale-95 ${
                    steerRightActive
                      ? 'border-white bg-amber-400 text-slate-950 scale-95'
                      : 'border-amber-300/80 text-amber-200'
                  }`}
                  style={steerRightActive ? undefined : { backgroundColor: 'rgba(13, 42, 54, 0.92)' }}
                >
                  ▶
                </button>
              </div>
            )}
          </>
        ) : (
          /* GTA-style 360-degree Analog Thumbstick */
          <div className="flex flex-col items-start gap-1.5">
            <div className="text-[10px] font-extrabold tracking-wide text-amber-200 hud-text-shadow">
              JOYSTICK 360° · GESER LAYAR PUTAR KAMERA
            </div>
            <div
              ref={stickRef}
              role="application"
              aria-label="Joystick Jalan 360 Derajat"
              onPointerDown={handleStickDown}
              onPointerMove={handleStickMove}
              onPointerUp={handleStickUp}
              onPointerCancel={handleStickUp}
              className="relative touch-none cursor-grab active:cursor-grabbing w-[114px] h-[114px] sm:w-[126px] sm:h-[126px] rounded-full border-2 border-emerald-300/75 flex items-center justify-center shadow-lg"
              style={{ backgroundColor: 'rgba(11, 38, 48, 0.78)' }}
            >
              {/* Cardinal markers */}
              <span className="pointer-events-none absolute top-1.5 text-[10px] font-bold text-emerald-200/70">▲</span>
              <span className="pointer-events-none absolute bottom-1.5 text-[10px] font-bold text-emerald-200/70">▼</span>
              <span className="pointer-events-none absolute left-2 text-[10px] font-bold text-emerald-200/70">◀</span>
              <span className="pointer-events-none absolute right-2 text-[10px] font-bold text-emerald-200/70">▶</span>

              {/* Movable Thumbstick Knob */}
              <div
                className="pointer-events-none w-12 h-12 rounded-full border-2 border-white bg-emerald-400 shadow-md flex items-center justify-center text-[10px] font-black text-slate-950"
                style={{
                  transform: `translate(${stickKnob.x.toFixed(1)}px, ${stickKnob.y.toFixed(1)}px)`,
                }}
              >
                {hud.isSprinting ? 'LARI' : 'JALAN'}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom-Right Gas / Brake Pedals OR GTA Sprint / Jump / Wave */}
      <div className="pointer-events-auto fixed bottom-4 right-3 sm:right-5 z-20 flex items-end gap-2.5">
        {hud.mode === 'driving' ? (
          <>
            <button
              type="button"
              tabIndex={-1}
              aria-label="Rem atau Mundur"
              onPointerDown={() => onVirtualInput({ brake: 1 })}
              onPointerUp={() => onVirtualInput({ brake: 0 })}
              onPointerLeave={() => onVirtualInput({ brake: 0 })}
              onPointerCancel={() => onVirtualInput({ brake: 0 })}
              className={`cursor-pointer touch-none w-14 h-20 sm:w-16 sm:h-24 rounded-2xl border-2 active:scale-95 flex flex-col items-center justify-center shadow-lg ${
                hud.isBraking ? 'border-white bg-rose-500' : 'border-rose-300 bg-rose-700/90'
              }`}
            >
              <span className="text-xs font-black tracking-wider text-white">REM</span>
              <span className="text-[10px] font-bold text-rose-100">MUNDUR</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="Injak Gas Maju"
              onPointerDown={() => onVirtualInput({ throttle: 1 })}
              onPointerUp={() => onVirtualInput({ throttle: 0 })}
              onPointerLeave={() => onVirtualInput({ throttle: 0 })}
              onPointerCancel={() => onVirtualInput({ throttle: 0 })}
              className="cursor-pointer touch-none w-16 h-24 sm:w-18 sm:h-28 rounded-2xl border-2 border-emerald-300 bg-emerald-600/95 active:scale-95 flex flex-col items-center justify-center shadow-lg"
            >
              <span className="text-sm font-black tracking-wider text-white">GAS</span>
              <span className="text-[10px] font-bold text-emerald-100">MAJU</span>
            </button>
          </>
        ) : (
          <div className="flex flex-col gap-2">
            <div className="flex gap-2">
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  const next = !sprintLocked;
                  setSprintLocked(next);
                  onVirtualInput({ sprint: next });
                }}
                className={`cursor-pointer rounded-xl border-2 font-black text-xs px-3 py-2.5 shadow-lg ${
                  sprintLocked || hud.isSprinting
                    ? 'border-white bg-emerald-400 text-slate-950'
                    : 'border-emerald-300/75 bg-[#0e3442] text-emerald-200'
                }`}
              >
                {sprintLocked ? 'Lari: ON' : 'Lari [Shift]'}
              </button>
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onWave();
                }}
                className="cursor-pointer rounded-xl border-2 border-amber-300 bg-amber-500 text-slate-950 font-black text-xs px-3 py-2.5 shadow-lg"
              >
                Sapa [G]
              </button>
            </div>
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onJump();
              }}
              className="cursor-pointer rounded-xl border-2 border-sky-300 bg-sky-600 text-white font-black text-sm px-4 py-3 shadow-lg"
            >
              LOMPAT [Space]
            </button>
          </div>
        )}
      </div>

      {/* Bottom-Center Collapsible Telolet Basuri & Bus Feature Dock (sits above pedals on mobile < md, centered at bottom on desktop >= md) */}
      <div className="pointer-events-none fixed bottom-[168px] md:bottom-3 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center w-[calc(100vw-24px)] max-w-[420px] md:w-auto md:max-w-[600px]">
        <button
          type="button"
          tabIndex={-1}
          onClick={(e) => {
            e.currentTarget.blur();
            setDockExpanded((v) => !v);
          }}
          className="pointer-events-auto cursor-pointer mb-1 rounded-t-xl border border-b-0 border-amber-400/60 px-3.5 py-1 text-[11px] font-extrabold tracking-wide text-amber-200 whitespace-nowrap"
          style={{ backgroundColor: 'rgba(11, 35, 46, 0.94)' }}
        >
          {dockExpanded ? '▾ Sembunyikan Panel Bus' : '▴ Telolet & Fitur Bus'}
        </button>

        {dockExpanded && (
          <div
            className="pointer-events-auto w-full rounded-2xl border-2 border-amber-400/70 px-2.5 sm:px-3 py-2 shadow-[0_10px_28px_rgba(0,0,0,0.55)] space-y-1.5"
            style={{ backgroundColor: 'rgba(11, 35, 46, 0.94)' }}
          >
            {/* Row 1: 6 Basuri Telolet Melodies */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {TELOLET_PRESETS.map((preset, idx) => {
                const isPlaying = hud.activeHornId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    tabIndex={-1}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      onTriggerTelolet(preset.id);
                    }}
                    className={`cursor-pointer shrink-0 rounded-xl px-2.5 py-1.5 text-[11px] font-extrabold text-white border transition-transform active:scale-95 ${
                      isPlaying ? 'border-white scale-105' : 'border-white/25'
                    }`}
                    style={{ backgroundColor: preset.color }}
                  >
                    [{idx + 1}] {preset.shortLabel}
                  </button>
                );
              })}
            </div>

            {/* Row 2: Bus Features */}
            <div className="flex items-center md:justify-center gap-1.5 overflow-x-auto md:flex-wrap pb-0.5">
              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleWalkMode();
                }}
                className={`cursor-pointer shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-extrabold border ${
                  hud.mode === 'walking'
                    ? 'bg-emerald-400 text-slate-950 border-emerald-200'
                    : 'bg-amber-400 text-slate-950 border-amber-200'
                }`}
              >
                {hud.mode === 'walking' ? 'Naik Bus [E]' : 'Turun Jalan [E]'}
              </button>

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleLights();
                }}
                className={`cursor-pointer shrink-0 rounded-lg px-2 py-1 text-[11px] font-bold border ${
                  hud.lightsOn
                    ? 'bg-amber-500/30 text-amber-200 border-amber-300'
                    : 'bg-[#0b232e] text-slate-300 border-white/20'
                }`}
              >
                Lampu
              </button>

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleStrobo();
                }}
                className={`cursor-pointer shrink-0 rounded-lg px-2 py-1 text-[11px] font-bold border ${
                  hud.stroboOn
                    ? 'bg-sky-500/35 text-sky-200 border-sky-300'
                    : 'bg-[#0b232e] text-slate-300 border-white/20'
                }`}
              >
                Strobo
              </button>

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleDoor();
                }}
                className={`cursor-pointer shrink-0 rounded-lg px-2 py-1 text-[11px] font-bold border ${
                  hud.doorOpen
                    ? 'bg-emerald-500/35 text-emerald-200 border-emerald-300'
                    : 'bg-[#0b232e] text-slate-300 border-white/20'
                }`}
              >
                Pintu
              </button>

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleWipers();
                }}
                className={`cursor-pointer shrink-0 rounded-lg px-2 py-1 text-[11px] font-bold border ${
                  hud.wipersOn
                    ? 'bg-cyan-500/35 text-cyan-200 border-cyan-300'
                    : 'bg-[#0b232e] text-slate-300 border-white/20'
                }`}
              >
                Wiper
              </button>

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onToggleHazard();
                }}
                className={`cursor-pointer shrink-0 rounded-lg px-2 py-1 text-[11px] font-bold border ${
                  hud.hazardOn
                    ? 'bg-rose-500/40 text-rose-200 border-rose-300'
                    : 'bg-[#0b232e] text-slate-300 border-white/20'
                }`}
              >
                Hazard
              </button>

              <button
                type="button"
                tabIndex={-1}
                onClick={(e) => {
                  e.currentTarget.blur();
                  onCycleCamera();
                }}
                className="cursor-pointer shrink-0 rounded-lg px-2 py-1 text-[11px] font-bold border border-white/25 bg-[#12384a] text-sky-100"
              >
                Kamera: {cameraMode === 'chase' ? 'Belakang' : cameraMode === 'cockpit' ? 'Kokpit' : 'Drone'}
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
