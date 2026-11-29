import { useMemo } from 'react';
import { CENTRAL_JAVA_CITIES, getCachedRoadSamples, getDistanceToCity } from '../game/worldData';
import type { HudSnapshot, RemotePlayerState } from '../game/types';

interface MiniMapProps {
  hud: HudSnapshot;
  peers: RemotePlayerState[];
  onExpand: () => void;
}

function worldToSvg(x: number, z: number, size: number, pad = 18): [number, number] {
  // World spans approximately [-135, 135] on X and [-135, 135] on Z
  const span = 275;
  const usable = size - pad * 2;
  const sx = pad + ((x + span * 0.5) / span) * usable;
  const sy = pad + ((z + span * 0.5) / span) * usable;
  return [sx, sy];
}

export function CornerMiniMap({ hud, peers, onExpand }: MiniMapProps) {
  const size = 126;
  const roadPath = useMemo(() => {
    const samples = getCachedRoadSamples();
    return (
      samples
        .map((s, idx) => {
          const [sx, sy] = worldToSvg(s.x, s.z, size, 16);
          return `${idx === 0 ? 'M' : 'L'}${sx.toFixed(1)},${sy.toFixed(1)}`;
        })
        .join(' ') + ' Z'
    );
  }, []);

  const [px, py] = worldToSvg(hud.busX, hud.busZ, size, 16);
  // Convert Three.js yaw (0 = +Z down on map, PI/2 = +X right on map) to SVG rotation deg
  const arrowDeg = 180 - (hud.busYaw * 180) / Math.PI;

  return (
    <button
      type="button"
      tabIndex={-1}
      onClick={(e) => {
        e.currentTarget.blur();
        onExpand();
      }}
      aria-label="Buka Peta Interaktif Jawa Tengah"
      className="pointer-events-auto cursor-pointer group relative rounded-2xl border-2 border-amber-400/70 p-1.5 shadow-[0_6px_20px_rgba(6,20,26,0.55)] transition-transform hover:scale-105"
      style={{ backgroundColor: 'rgba(11, 35, 45, 0.9)' }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="block rounded-xl">
        {/* Terrain & Coast tint */}
        <rect width={size} height={size} rx="10" fill="#17444f" />
        <path d={`M0,${size * 0.55} Q${size * 0.24},${size * 0.62} ${size * 0.22},${size} L0,${size} Z`} fill="#0e7490" />
        {/* Mount Slamet north triangle */}
        <polygon points={`${size * 0.6},6 ${size * 0.48},24 ${size * 0.72},24`} fill="#2d6a4f" opacity="0.85" />

        {/* Central Java Road Loop */}
        <path d={roadPath} fill="none" stroke="#1e293b" strokeWidth="7" strokeLinejoin="round" />
        <path d={roadPath} fill="none" stroke="#fbbf24" strokeWidth="1.6" strokeDasharray="4 4" />

        {/* 5 City Nodes */}
        {CENTRAL_JAVA_CITIES.map((city) => {
          const [cx, cy] = worldToSvg(city.x, city.z, size, 16);
          const isTarget = city.id === hud.targetCityId;
          return (
            <g key={city.id}>
              {isTarget && (
                <circle cx={cx} cy={cy} r="7.5" fill="none" stroke="#fde047" strokeWidth="2" />
              )}
              <circle cx={cx} cy={cy} r="3.8" fill={city.color} stroke="#ffffff" strokeWidth="1.2" />
            </g>
          );
        })}

        {/* Remote Convoy Friends */}
        {peers.map((peer) => {
          const [rx, ry] = worldToSvg(peer.x, peer.z, size, 16);
          return (
            <circle
              key={peer.id}
              cx={rx}
              cy={ry}
              r="4"
              fill="#38bdf8"
              stroke="#ffffff"
              strokeWidth="1.4"
            />
          );
        })}

        {/* Player Bus Chevron */}
        <g transform={`translate(${px.toFixed(1)}, ${py.toFixed(1)}) rotate(${arrowDeg.toFixed(1)})`}>
          <polygon points="0,-6.5 4.8,5 0,2.5 -4.8,5" fill="#fde047" stroke="#111827" strokeWidth="1.3" />
        </g>
      </svg>

      <div className="mt-1 flex items-center justify-between px-1 text-[10px] font-extrabold tracking-wider text-amber-200 uppercase">
        <span>PETA [M]</span>
        <span className="tabular-nums text-sky-200">{hud.distanceToTargetM}m</span>
      </div>
    </button>
  );
}

interface InteractiveMapModalProps {
  hud: HudSnapshot;
  peers: RemotePlayerState[];
  onSelectTarget: (cityId: string) => void;
  onTeleport: (cityId: string) => void;
  onClose: () => void;
}

export function InteractiveMapModal({
  hud,
  peers,
  onSelectTarget,
  onTeleport,
  onClose,
}: InteractiveMapModalProps) {
  const size = 440;
  const roadPath = useMemo(() => {
    const samples = getCachedRoadSamples();
    return (
      samples
        .map((s, idx) => {
          const [sx, sy] = worldToSvg(s.x, s.z, size, 48);
          return `${idx === 0 ? 'M' : 'L'}${sx.toFixed(1)},${sy.toFixed(1)}`;
        })
        .join(' ') + ' Z'
    );
  }, []);

  const [px, py] = worldToSvg(hud.busX, hud.busZ, size, 48);
  const arrowDeg = 180 - (hud.busYaw * 180) / Math.PI;
  const selectedCity =
    CENTRAL_JAVA_CITIES.find((c) => c.id === hud.targetCityId) ?? CENTRAL_JAVA_CITIES[0];

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(7, 20, 28, 0.78)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Peta Interaktif Jawa Tengah"
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl border-2 border-amber-400/70 p-5 shadow-2xl text-white"
        style={{ backgroundColor: '#0e2d3b' }}
      >
        <div className="flex items-center justify-between border-b border-white/15 pb-3">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-amber-300">
              Peta Rute Interaktif Jawa Tengah
            </h2>
            <p className="text-xs sm:text-sm text-sky-100/80">
              Pilih kota tujuan GPS atau langsung Teleport ke terminal untuk kumpul konvoi!
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Peta"
            className="cursor-pointer rounded-xl bg-red-600 hover:bg-red-500 px-3.5 py-2 text-sm font-bold text-white"
          >
            Tutup
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 md:grid-cols-[1.15fr_1fr] gap-5 items-start">
          {/* Interactive SVG Map Canvas */}
          <div className="rounded-xl border border-amber-400/40 overflow-hidden bg-[#153f4b]">
            <svg viewBox={`0 0 ${size} ${size}`} className="w-full h-auto block">
              <rect width={size} height={size} fill="#16424d" />
              {/* Cilacap Sea */}
              <path
                d={`M0,${size * 0.54} Q${size * 0.27},${size * 0.6} ${size * 0.24},${size} L0,${size} Z`}
                fill="#0284c7"
                opacity="0.7"
              />
              <text x="26" y={size - 24} fill="#bae6fd" fontSize="12" fontWeight="700">
                PANTAI TELUK PENYU
              </text>

              {/* Mount Slamet landmark icon */}
              <g transform={`translate(${size * 0.58}, 22)`}>
                <polygon points="0,-12 -28,24 28,24" fill="#2d6a4f" stroke="#86efac" strokeWidth="2" />
                <polygon points="0,-12 -9,0 9,0" fill="#e2e8f0" />
                <text x="0" y="38" textAnchor="middle" fill="#bbf7d0" fontSize="11" fontWeight="800">
                  GUNUNG SLAMET
                </text>
              </g>

              {/* Highway loop */}
              <path d={roadPath} fill="none" stroke="#1e293b" strokeWidth="18" strokeLinejoin="round" />
              <path d={roadPath} fill="none" stroke="#fbbf24" strokeWidth="2.5" strokeDasharray="8 8" />

              {/* Clickable City Nodes */}
              {CENTRAL_JAVA_CITIES.map((city) => {
                const [cx, cy] = worldToSvg(city.x, city.z, size, 48);
                const isTarget = city.id === hud.targetCityId;
                return (
                  <g
                    key={city.id}
                    className="cursor-pointer"
                    onClick={() => onSelectTarget(city.id)}
                  >
                    {isTarget && (
                      <circle cx={cx} cy={cy} r="20" fill="none" stroke="#fde047" strokeWidth="3.5" />
                    )}
                    <circle cx={cx} cy={cy} r="12" fill={city.color} stroke="#ffffff" strokeWidth="2.5" />
                    <text
                      x={cx}
                      y={cy + 27}
                      textAnchor="middle"
                      fill="#ffffff"
                      stroke="#0a1f29"
                      strokeWidth="4"
                      paintOrder="stroke fill"
                      fontSize="13"
                      fontWeight="800"
                    >
                      {city.name}
                    </text>
                  </g>
                );
              })}

              {/* Remote Convoy Friends */}
              {peers.map((peer) => {
                const [rx, ry] = worldToSvg(peer.x, peer.z, size, 48);
                return (
                  <g key={peer.id}>
                    <circle cx={rx} cy={ry} r="8" fill="#38bdf8" stroke="#ffffff" strokeWidth="2" />
                    <text
                      x={rx}
                      y={ry - 12}
                      textAnchor="middle"
                      fill="#bae6fd"
                      fontSize="11"
                      fontWeight="700"
                    >
                      {peer.name}
                    </text>
                  </g>
                );
              })}

              {/* Player Bus Arrow */}
              <g transform={`translate(${px.toFixed(1)}, ${py.toFixed(1)}) rotate(${arrowDeg.toFixed(1)})`}>
                <polygon
                  points="0,-14 10,10 0,5 -10,10"
                  fill="#fde047"
                  stroke="#0f172a"
                  strokeWidth="2.2"
                />
              </g>
            </svg>
          </div>

          {/* City Selector & Route Actions */}
          <div className="flex flex-col gap-2.5">
            <div className="text-xs font-extrabold uppercase tracking-wider text-amber-300">
              Daftar Kota &amp; Terminal Jawa Tengah
            </div>
            {CENTRAL_JAVA_CITIES.map((city) => {
              const dist = Math.round(getDistanceToCity(hud.busX, hud.busZ, city.id));
              const active = city.id === hud.targetCityId;
              return (
                <div
                  key={city.id}
                  className={`rounded-xl border p-3 transition-colors ${
                    active
                      ? 'border-amber-400 bg-[#174657]'
                      : 'border-white/15 bg-[#123747] hover:border-sky-300/50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span
                        className="inline-block w-3.5 h-3.5 rounded-full border border-white"
                        style={{ backgroundColor: city.color }}
                      />
                      <div>
                        <div className="font-bold text-sm text-white">
                          {city.name}{' '}
                          <span className="text-xs font-medium text-amber-200">
                            · {city.landmarkName}
                          </span>
                        </div>
                        <div className="text-xs text-sky-100/75">{city.description}</div>
                      </div>
                    </div>
                    <div className="text-xs font-extrabold tabular-nums text-amber-300 shrink-0">
                      {dist}m
                    </div>
                  </div>
                  <div className="mt-2.5 flex gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectTarget(city.id)}
                      className={`cursor-pointer flex-1 rounded-lg px-2.5 py-1.5 text-xs font-bold ${
                        active
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-sky-700 hover:bg-sky-600 text-white'
                      }`}
                    >
                      {active ? 'Tujuan GPS Aktif' : `Arahkan GPS ke ${city.name}`}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onTeleport(city.id);
                        onClose();
                      }}
                      className="cursor-pointer rounded-lg bg-emerald-600 hover:bg-emerald-500 px-3 py-1.5 text-xs font-bold text-white"
                    >
                      Teleport
                    </button>
                  </div>
                </div>
              );
            })}

            <div className="rounded-xl bg-[#0a232e] border border-amber-400/30 p-3 text-xs text-sky-100">
              Tujuan aktif: <strong className="text-amber-300">{selectedCity.name}</strong> ({selectedCity.subtitle}) · Konvoi online: <strong className="text-sky-300">{peers.length + 1} bus</strong>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
