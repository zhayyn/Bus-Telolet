import { useCallback, useEffect, useRef, useState } from 'react';
import { GameEngine, type VirtualTouchControls } from './game/GameEngine';
import { ConvoyMultiplayerClient } from './game/multiplayerClient';
import {
  DEFAULT_BUS_CONFIG,
  type AssistMode,
  type BusConfig,
  type CameraMode,
  type GamePhase,
  type HudSnapshot,
  type RadioMessage,
  type RemotePlayerState,
  type RoomSummary,
  type SteeringMode,
} from './game/types';
import { TitleScreen } from './components/TitleScreen';
import { CornerMiniMap, InteractiveMapModal } from './components/InteractiveMapModal';
import { GarageModal } from './components/GarageModal';
import { ConvoyModal } from './components/ConvoyModal';
import { DrivingControls } from './components/DrivingControls';
import { PauseModal } from './components/PauseModal';

const INITIAL_HUD: HudSnapshot = {
  speedKmh: 0,
  gear: 'P',
  mode: 'driving',
  nearestCityId: 'banyumas',
  nearestCityName: 'Banyumas',
  targetCityId: 'purwokerto',
  targetCityName: 'Purwokerto',
  distanceToTargetM: 120,
  headingDeg: 90,
  busX: 0,
  busZ: 96,
  busYaw: Math.PI / 2,
  charX: 0,
  charZ: 96,
  lightsOn: true,
  stroboOn: true,
  doorOpen: false,
  wipersOn: false,
  hazardOn: false,
  turnSignal: 0,
  activeHornId: null,
  coins: 150,
  teloletCheers: 0,
  nearTerminalCityId: 'banyumas',
  mission: {
    active: true,
    fromCityId: 'banyumas',
    toCityId: 'purwokerto',
    passengers: 12,
    rewardCoins: 120,
    completedTrips: 0,
  },
  steeringAngle: 0,
  nearbyHunterCount: 0,
  distToBusM: 0,
  canBoardBus: false,
  isBraking: false,
  isSprinting: false,
  nearbyGreetLabel: null,
};

function getInitialQueryParams(): { room: string; autostart: boolean } {
  if (typeof window === 'undefined') return { room: 'BANYUMAS1', autostart: false };
  const params = new URLSearchParams(window.location.search);
  const room = (params.get('room') || 'BANYUMAS1')
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 16) || 'BANYUMAS1';
  const autostart = params.get('autostart') === '1';
  return { room, autostart };
}

export default function App() {
  const initialParams = useRef(getInitialQueryParams());

  const [phase, setPhase] = useState<GamePhase>(
    initialParams.current.autostart ? 'playing' : 'title',
  );
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [busConfig, setBusConfig] = useState<BusConfig>(DEFAULT_BUS_CONFIG);
  const [steeringMode, setSteeringMode] = useState<SteeringMode>('wheel');
  const [assistMode, setAssistMode] = useState<AssistMode>('kid');
  const [cameraMode, setCameraMode] = useState<CameraMode>('chase');
  const [muted, setMuted] = useState(false);

  const [showMap, setShowMap] = useState(false);
  const [showGarage, setShowGarage] = useState(false);
  const [showConvoy, setShowConvoy] = useState(false);
  const [notification, setNotification] = useState<string | null>(null);

  // Multiplayer & Voice Chat state
  const [roomName, setRoomName] = useState(initialParams.current.room);
  const [playerName, setPlayerName] = useState('Sopir Banyumas');
  const [connectionStatus, setConnectionStatus] = useState<
    'connecting' | 'connected' | 'disconnected'
  >('connecting');
  const [peers, setPeers] = useState<RemotePlayerState[]>([]);
  const [availableRooms, setAvailableRooms] = useState<RoomSummary[]>([]);
  const [radioMessages, setRadioMessages] = useState<RadioMessage[]>([]);
  const [latestRadioBanner, setLatestRadioBanner] = useState<RadioMessage | null>(null);
  const [micActive, setMicActive] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const mpRef = useRef<ConvoyMultiplayerClient | null>(null);
  const phaseRef = useRef<GamePhase>(phase);
  const radioBannerTimeoutRef = useRef<number | null>(null);

  // Sync document.body.dataset.state immediately on phase change
  useEffect(() => {
    phaseRef.current = phase;
    document.body.dataset.state = phase;
    engineRef.current?.setPhase(phase);
  }, [phase]);

  // Fetch active convoy rooms when opening convoy modal
  const refreshRooms = useCallback(() => {
    fetch('/api/rooms')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.rooms)) {
          setAvailableRooms(data.rooms);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (showConvoy) {
      refreshRooms();
    }
  }, [showConvoy, refreshRooms]);

  // Mount Three.js GameEngine & WebSocket Multiplayer Client ONCE
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const mp = new ConvoyMultiplayerClient(
      initialParams.current.room,
      'Sopir Banyumas',
      DEFAULT_BUS_CONFIG,
      {
        onStatusChange: (status, room) => {
          setConnectionStatus(status);
          setRoomName(room);
        },
        onPeersChange: (list) => {
          setPeers(list);
        },
        onRemoteTelolet: (pid, name, hornId) => {
          engineRef.current?.playRemoteTelolet(pid, hornId);
          setNotification(`${name} membunyikan Telolet!`);
        },
        onRadioMessage: (msg) => {
          setRadioMessages((prev) => [...prev.slice(-24), msg]);
          setLatestRadioBanner(msg);
          engineRef.current?.playRadioBeep();
          if (radioBannerTimeoutRef.current) {
            window.clearTimeout(radioBannerTimeoutRef.current);
          }
          radioBannerTimeoutRef.current = window.setTimeout(() => {
            setLatestRadioBanner(null);
          }, 4200);
        },
        onVoiceStatus: (active, err) => {
          setMicActive(active);
          setVoiceError(err);
        },
      },
    );
    mpRef.current = mp;

    const engine = new GameEngine(mount, DEFAULT_BUS_CONFIG, {
      onHudUpdate: (snapshot) => {
        setHud(snapshot);
      },
      onNotification: (text) => {
        setNotification(text);
      },
      onLocalTelolet: (hornId) => {
        mp.sendTelolet(hornId);
      },
      onSendNetState: (st) => {
        mp.sendState(st);
      },
      onTogglePauseShortcut: () => {
        setShowMap(false);
        setShowGarage(false);
        setShowConvoy(false);
        setPhase((prev) => (prev === 'playing' ? 'paused' : prev === 'paused' ? 'playing' : prev));
      },
      onToggleMapShortcut: () => {
        setShowGarage(false);
        setShowConvoy(false);
        setShowMap((v) => !v);
      },
      onStartFromTitleShortcut: () => {
        document.body.dataset.state = 'playing';
        setPhase('playing');
      },
    });

    engine.setRemotePeersSource(mp.getPeersMap());
    engine.setPhase(phaseRef.current);
    engineRef.current = engine;

    mp.connect();
    refreshRooms();

    return () => {
      if (radioBannerTimeoutRef.current) {
        window.clearTimeout(radioBannerTimeoutRef.current);
      }
      engine.dispose();
      engineRef.current = null;
      mp.dispose();
      mpRef.current = null;
    };
  }, [refreshRooms]);

  // Keep engine garage showcase camera synced
  useEffect(() => {
    engineRef.current?.setGarageShowcase(showGarage);
  }, [showGarage]);

  useEffect(() => {
    engineRef.current?.setAssistMode(assistMode);
  }, [assistMode]);

  useEffect(() => {
    engineRef.current?.setMuted(muted);
  }, [muted]);

  const handleStartGame = useCallback(() => {
    document.body.dataset.state = 'playing';
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setShowGarage(false);
    setShowConvoy(false);
    setShowMap(false);
    setPhase('playing');
  }, []);

  const handleBusConfigChange = useCallback(
    (next: BusConfig) => {
      setBusConfig(next);
      engineRef.current?.updateBusConfig(next);
      mpRef.current?.sendCustomize(next, playerName);
    },
    [playerName],
  );

  const handleVirtualInput = useCallback((partial: Partial<VirtualTouchControls>) => {
    engineRef.current?.setVirtualInput(partial);
  }, []);

  const handleJoinRoom = useCallback((nextRoom: string, nextName: string) => {
    setRoomName(nextRoom);
    setPlayerName(nextName);
    mpRef.current?.connect(nextRoom, nextName);
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('room', nextRoom);
      window.history.replaceState({}, '', url.toString());
    }
  }, []);

  const handleToggleMic = useCallback(() => {
    mpRef.current?.toggleVoiceMic();
  }, []);

  const handleSendRadio = useCallback((text: string) => {
    mpRef.current?.sendRadioMessage(text);
  }, []);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#10303f]">
      {/* Isolated WebGL Canvas Mount Container — Never re-created by React HUD updates */}
      <div
        ref={canvasMountRef}
        data-testid="game-canvas-container"
        className="fixed inset-0 w-full h-full"
      />

      {/* TITLE SCREEN OVERLAY */}
      {phase === 'title' && !showGarage && !showConvoy && (
        <TitleScreen
          roomName={roomName}
          playerCount={peers.length + 1}
          onStart={handleStartGame}
          onOpenGarage={() => setShowGarage(true)}
          onOpenConvoy={() => setShowConvoy(true)}
          availableRooms={availableRooms}
        />
      )}

      {/* ACTIVE PLAYING HUD (Perimeter clusters, >=85% center unobstructed, zero backdrop-blur) */}
      {phase === 'playing' && (
        <div className="pointer-events-none fixed inset-0 z-10">
          {/* Top Perimeter Bar: Zero-overlap responsive layout for both mobile (390px) and desktop (1440px) */}
          <div className="fixed top-2.5 inset-x-2.5 sm:top-4 sm:inset-x-4 flex items-start justify-between gap-2">
            {/* Top-Left Cluster: Full Corner Minimap on sm+, Compact GPS Card on all viewports */}
            <div className="flex items-start gap-2.5 min-w-0">
              <div className="hidden sm:block shrink-0">
                <CornerMiniMap
                  hud={hud}
                  peers={peers}
                  onExpand={() => {
                    setShowGarage(false);
                    setShowConvoy(false);
                    setShowMap(true);
                  }}
                />
              </div>

              <div
                className="pointer-events-auto rounded-2xl border-2 border-amber-400/65 px-2.5 sm:px-3 py-1.5 sm:py-2 shadow-lg max-w-[168px] sm:max-w-[235px]"
                style={{ backgroundColor: 'rgba(11, 35, 46, 0.92)' }}
              >
                <div className="text-[9px] sm:text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
                  TUJUAN GPS
                </div>
                <div className="font-display text-sm sm:text-base font-bold text-white leading-tight truncate">
                  {hud.targetCityName}
                </div>
                <div className="mt-0.5 flex items-center gap-1.5 text-[10px] sm:text-[11px] font-bold text-sky-200 tabular-nums">
                  <span>{hud.distanceToTargetM}m</span>
                  <span>·</span>
                  <span className="text-amber-300">Koin {hud.coins}</span>
                </div>
                <div className="hidden sm:block mt-1 text-[10px] font-semibold text-emerald-300 truncate">
                  Lokasi: {hud.nearestCityName} · {hud.mission.passengers} Penumpang
                </div>
              </div>
            </div>

            {/* Top-Right Cluster: Utility Buttons + Speedometer */}
            <div className="flex flex-col items-end gap-1.5 sm:gap-2 shrink-0">
              <div className="pointer-events-auto flex flex-wrap justify-end items-center gap-1 sm:gap-1.5">
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setShowGarage(false);
                    setShowConvoy(false);
                    setShowMap(true);
                  }}
                  aria-label="Buka Peta Interaktif Jawa Tengah"
                  className="sm:hidden cursor-pointer rounded-xl border border-amber-300/70 px-2 py-1.5 text-[11px] font-extrabold text-amber-200"
                  style={{ backgroundColor: 'rgba(11, 35, 46, 0.92)' }}
                >
                  Peta
                </button>

                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setShowMap(false);
                    setShowConvoy(false);
                    setShowGarage((v) => !v);
                  }}
                  className="cursor-pointer rounded-xl border border-amber-300/70 px-2 sm:px-3 py-1.5 sm:py-2 text-[11px] sm:text-xs font-extrabold text-amber-200 hover:bg-[#17485c]"
                  style={{ backgroundColor: 'rgba(11, 35, 46, 0.92)' }}
                >
                  Garasi
                </button>

                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setShowMap(false);
                    setShowGarage(false);
                    setShowConvoy((v) => !v);
                  }}
                  className="cursor-pointer rounded-xl border border-sky-300/70 px-2 sm:px-3 py-1.5 sm:py-2 text-[11px] sm:text-xs font-extrabold text-sky-100 hover:bg-[#17485c]"
                  style={{ backgroundColor: 'rgba(11, 35, 46, 0.92)' }}
                >
                  Konvoi ({peers.length + 1})
                </button>

                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    handleToggleMic();
                  }}
                  aria-label={micActive ? 'Matikan Mikrofon Suara' : 'Aktifkan Mikrofon Suara'}
                  className={`hidden sm:inline-flex cursor-pointer rounded-xl border px-2.5 py-2 text-xs font-extrabold ${
                    micActive
                      ? 'border-emerald-200 bg-emerald-500 text-slate-950'
                      : 'border-white/30 text-white'
                  }`}
                  style={micActive ? undefined : { backgroundColor: 'rgba(11, 35, 46, 0.92)' }}
                >
                  {micActive ? 'HT ON' : 'HT'}
                </button>

                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setMuted((m) => !m);
                  }}
                  aria-label={muted ? 'Nyalakan Suara' : 'Bisukan Suara'}
                  className="hidden sm:inline-flex cursor-pointer rounded-xl border border-white/30 px-2.5 py-2 text-xs font-extrabold text-white"
                  style={{ backgroundColor: 'rgba(11, 35, 46, 0.92)' }}
                >
                  {muted ? 'Bisukan' : 'Audio'}
                </button>

                <button
                  type="button"
                  tabIndex={-1}
                  onClick={(e) => {
                    e.currentTarget.blur();
                    setPhase('paused');
                  }}
                  aria-label="Jeda Permainan"
                  className="cursor-pointer rounded-xl border border-amber-300/70 px-2 sm:px-3 py-1.5 sm:py-2 text-[11px] sm:text-xs font-extrabold text-amber-200"
                  style={{ backgroundColor: 'rgba(11, 35, 46, 0.92)' }}
                >
                  Jeda
                </button>
              </div>

              {/* Compact World-Matched Speedometer Readout */}
              <div
                className="rounded-2xl border-2 border-amber-400/65 px-2.5 sm:px-3.5 py-1 sm:py-1.5 flex items-baseline gap-1.5 sm:gap-2 shadow-lg"
                style={{ backgroundColor: 'rgba(11, 35, 46, 0.92)' }}
              >
                <span className="font-display text-xl sm:text-3xl font-bold tabular-nums text-amber-300 leading-none">
                  {hud.speedKmh}
                </span>
                <span className="text-[9px] sm:text-[10px] font-extrabold uppercase tracking-wider text-sky-200">
                  KM/J
                </span>
                <span className="ml-0.5 rounded-md bg-amber-400 px-1.5 py-0.5 text-[10px] sm:text-[11px] font-black text-slate-950">
                  {hud.gear}
                </span>
              </div>
            </div>
          </div>

          {/* Top-Center Contextual Toast (placed cleanly below top bar on mobile) */}
          <div className="fixed top-[88px] sm:top-4 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 pointer-events-none w-[calc(100vw-32px)] max-w-[340px]">
            {hud.nearbyHunterCount > 0 && hud.mode === 'driving' && (
              <div className="rounded-xl border-2 border-amber-300 bg-red-600 px-3 py-1 text-[11px] sm:text-xs font-black tracking-wide text-amber-100 text-center shadow-lg">
                ANAK PINGGIR JALAN! BUNYIKAN TELOLET [H / 1-6]!
              </div>
            )}

            {notification && (
              <div
                className="rounded-xl border border-amber-300/70 px-3 py-1.5 text-[11px] sm:text-xs font-bold text-amber-100 text-center shadow-lg"
                style={{ backgroundColor: 'rgba(11, 35, 46, 0.92)' }}
              >
                {notification}
              </div>
            )}

            {latestRadioBanner && (
              <div
                className="rounded-xl border border-sky-300/75 px-3 py-1.5 text-[11px] sm:text-xs font-bold text-sky-50 text-center shadow-lg"
                style={{ backgroundColor: 'rgba(12, 49, 68, 0.94)' }}
              >
                HT {latestRadioBanner.senderName}: &ldquo;{latestRadioBanner.text}&rdquo;
              </div>
            )}
          </div>

          {/* Tactile Driving / Walking Controls + Collapsible Basuri Dock */}
          {!showGarage && !showMap && !showConvoy && (
            <DrivingControls
              hud={hud}
              steeringMode={steeringMode}
              assistMode={assistMode}
              cameraMode={cameraMode}
              onVirtualInput={handleVirtualInput}
              onTriggerTelolet={(id) => engineRef.current?.triggerTelolet(id)}
              onToggleWalkMode={() => engineRef.current?.toggleWalkMode()}
              onJump={() => engineRef.current?.queueCharacterJump()}
              onWave={() => engineRef.current?.triggerCharacterWave()}
              onToggleLights={() => engineRef.current?.toggleLights()}
              onToggleStrobo={() => engineRef.current?.toggleStrobo()}
              onToggleDoor={() => engineRef.current?.toggleDoor()}
              onToggleWipers={() => engineRef.current?.toggleWipers()}
              onToggleHazard={() => engineRef.current?.toggleHazard()}
              onCycleCamera={() => {
                if (engineRef.current) {
                  setCameraMode(engineRef.current.cycleCameraMode());
                }
              }}
              onToggleSteeringMode={() =>
                setSteeringMode((m) => (m === 'wheel' ? 'arrows' : 'wheel'))
              }
              onToggleAssistMode={() => setAssistMode((m) => (m === 'kid' ? 'pro' : 'kid'))}
            />
          )}
        </div>
      )}

      {/* INTERACTIVE MAP MODAL */}
      {showMap && (
        <InteractiveMapModal
          hud={hud}
          peers={peers}
          onSelectTarget={(cityId) => engineRef.current?.setTargetCity(cityId)}
          onTeleport={(cityId) => engineRef.current?.teleportToCityId(cityId)}
          onClose={() => setShowMap(false)}
        />
      )}

      {/* BUS CUSTOMIZATION GARAGE DRAWER */}
      {showGarage && (
        <GarageModal
          config={busConfig}
          coins={hud.coins}
          onChange={handleBusConfigChange}
          onClose={() => setShowGarage(false)}
        />
      )}

      {/* MULTIPLAYER CONVOY & VOICE CHAT MODAL */}
      {showConvoy && (
        <ConvoyModal
          connectionStatus={connectionStatus}
          roomName={roomName}
          playerName={playerName}
          peers={peers}
          availableRooms={availableRooms}
          radioMessages={radioMessages}
          micActive={micActive}
          voiceError={voiceError}
          onJoinRoom={handleJoinRoom}
          onToggleMic={handleToggleMic}
          onSendRadio={handleSendRadio}
          onClose={() => setShowConvoy(false)}
        />
      )}

      {/* PAUSE MODAL */}
      {phase === 'paused' && (
        <PauseModal
          hud={hud}
          steeringMode={steeringMode}
          assistMode={assistMode}
          onToggleSteeringMode={() =>
            setSteeringMode((m) => (m === 'wheel' ? 'arrows' : 'wheel'))
          }
          onToggleAssistMode={() => setAssistMode((m) => (m === 'kid' ? 'pro' : 'kid'))}
          onResume={() => setPhase('playing')}
          onRestart={() => {
            engineRef.current?.resetRun();
            setPhase('playing');
          }}
          onBackToTitle={() => {
            engineRef.current?.resetRun();
            setPhase('title');
          }}
        />
      )}
    </div>
  );
}
