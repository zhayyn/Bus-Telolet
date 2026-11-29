import type { RoomSummary } from '../game/types';

interface TitleScreenProps {
  roomName: string;
  playerCount: number;
  onStart: () => void;
  onOpenGarage: () => void;
  onOpenConvoy: () => void;
  availableRooms?: RoomSummary[];
}

export function TitleScreen({
  roomName,
  playerCount,
  onStart,
  onOpenGarage,
  onOpenConvoy,
}: TitleScreenProps) {
  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-5 sm:p-8 lg:p-10">
      {/* Subtle left-edge readability scrim over open sky/road negative space */}
      <div
        className="pointer-events-none fixed inset-y-0 left-0 w-full sm:w-[52%] lg:w-[44%]"
        style={{
          background:
            'linear-gradient(90deg, rgba(11, 32, 42, 0.84) 0%, rgba(11, 32, 42, 0.52) 68%, rgba(11, 32, 42, 0) 100%)',
        }}
      />

      {/* Top corner room indicator (static, clean) */}
      <div className="relative z-10 flex items-center justify-between">
        <div
          className="inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-xs font-bold tracking-wide text-amber-200 border border-amber-400/35"
          style={{ backgroundColor: 'rgba(13, 38, 48, 0.86)' }}
        >
          <span>KONVOI ROOM: {roomName}</span>
          <span className="text-sky-200">· {playerCount} BUS</span>
        </div>
      </div>

      {/* Main asymmetric left title lockup & Start CTA */}
      <div className="relative z-10 my-auto max-w-md pointer-events-auto">
        {/* Bespoke inline SVG Indonesian Telolet Bus Emblem Lockup */}
        <svg
          viewBox="0 0 460 150"
          className="w-full max-w-[400px] h-auto drop-shadow-[0_6px_14px_rgba(8,20,28,0.65)]"
          role="img"
          aria-label="Telolet Jateng Konvoi Banyumas"
        >
          {/* Decorative Javanese brass plaque backing */}
          <path
            d="M14 22 L436 12 L448 86 L22 98 Z"
            fill="#113240"
            stroke="#f5b82e"
            strokeWidth="4"
          />
          <path
            d="M22 29 L428 20 L438 79 L30 90 Z"
            fill="none"
            stroke="#ef4444"
            strokeWidth="2.5"
            strokeDasharray="10 6"
          />

          {/* Stylized Mini Bus + 6 Roof Horns Silhouette */}
          <g transform="translate(30, 32)">
            <rect x="4" y="14" width="54" height="28" rx="6" fill="#ef4444" stroke="#fde047" strokeWidth="2.5" />
            <rect x="10" y="19" width="24" height="12" rx="2" fill="#38bdf8" />
            <rect x="38" y="19" width="16" height="12" rx="2" fill="#7dd3fc" />
            {/* Roof Basuri Horns */}
            <rect x="16" y="7" width="18" height="4" rx="2" fill="#fde047" />
            <rect x="22" y="11" width="14" height="3" rx="1.5" fill="#ffffff" />
            {/* Wheels */}
            <circle cx="17" cy="43" r="6" fill="#1e293b" stroke="#fde047" strokeWidth="2" />
            <circle cx="46" cy="43" r="6" fill="#1e293b" stroke="#fde047" strokeWidth="2" />
            {/* Sound waves */}
            <path d="M40 6 Q48 2 52 9" fill="none" stroke="#fde047" strokeWidth="2.2" strokeLinecap="round" />
            <path d="M45 2 Q56 -2 61 8" fill="none" stroke="#38bdf8" strokeWidth="2" strokeLinecap="round" />
          </g>

          {/* Main Display Wordmark */}
          <text
            x="104"
            y="66"
            fill="#ffffff"
            stroke="#0b1f29"
            strokeWidth="6"
            paintOrder="stroke fill"
            fontFamily="Fredoka, Plus Jakarta Sans, sans-serif"
            fontSize="36"
            fontWeight="700"
            letterSpacing="0.8"
          >
            TELOLET JATENG
          </text>

          {/* Sub-banner ribbon */}
          <path
            d="M46 96 L414 88 L406 126 L54 134 Z"
            fill="#dc2626"
            stroke="#fef08a"
            strokeWidth="3"
          />
          <text
            x="230"
            y="117"
            textAnchor="middle"
            fill="#fef08a"
            fontFamily="Plus Jakarta Sans, sans-serif"
            fontSize="16"
            fontWeight="800"
            letterSpacing="2.4"
          >
            KONVOI BANYUMAS · JAWA TENGAH
          </text>
        </svg>

        <p className="mt-3 text-sm sm:text-base font-medium text-sky-50/95 hud-text-shadow max-w-sm">
          Jelajahi Banyumas, Purwokerto, Baturraden, Kebumen &amp; Cilacap. Bunyikan Basuri, jalan-jalan turun bus, dan konvoi bareng teman!
        </p>

        {/* Primary & Secondary Actions (<= 3 actions total) */}
        <div className="mt-6 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <button
            type="button"
            data-start="true"
            onClick={onStart}
            className="font-display cursor-pointer rounded-xl bg-amber-400 hover:bg-amber-300 active:translate-y-0.5 text-slate-950 font-bold text-lg px-7 py-3.5 shadow-[0_6px_0_#b45309,0_12px_24px_rgba(0,0,0,0.4)] transition-transform"
          >
            Mulai Perjalanan
          </button>

          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={onOpenGarage}
              className="cursor-pointer rounded-xl border-2 border-amber-300/60 px-4 py-3 text-sm font-bold text-amber-100 hover:bg-teal-900/90 transition-colors"
              style={{ backgroundColor: 'rgba(13, 42, 54, 0.9)' }}
            >
              Garasi Bus
            </button>
            <button
              type="button"
              onClick={onOpenConvoy}
              className="cursor-pointer rounded-xl border-2 border-sky-300/60 px-4 py-3 text-sm font-bold text-sky-100 hover:bg-teal-900/90 transition-colors"
              style={{ backgroundColor: 'rgba(13, 42, 54, 0.9)' }}
            >
              Konvoi
            </button>
          </div>
        </div>
      </div>

      {/* Single flat borderless control-hint line in bottom safe margin */}
      <div className="relative z-10 text-xs sm:text-sm font-semibold text-amber-100/90 hud-text-shadow tracking-wide">
        WASD / Setir Mengemudi · H / 1-6 Telolet Basuri · E Turun Jalan Kaki · M Peta Jateng · Esc Jeda
      </div>
    </div>
  );
}
