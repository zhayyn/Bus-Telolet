import type { AssistMode, HudSnapshot, SteeringMode } from '../game/types';

interface PauseModalProps {
  hud: HudSnapshot;
  steeringMode: SteeringMode;
  assistMode: AssistMode;
  onToggleSteeringMode: () => void;
  onToggleAssistMode: () => void;
  onResume: () => void;
  onRestart: () => void;
  onBackToTitle: () => void;
}

export function PauseModal({
  hud,
  steeringMode,
  assistMode,
  onToggleSteeringMode,
  onToggleAssistMode,
  onResume,
  onRestart,
  onBackToTitle,
}: PauseModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(7, 20, 28, 0.8)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Permainan Dijeda"
    >
      <div
        className="w-full max-w-md rounded-2xl border-2 border-amber-400/80 p-6 shadow-2xl text-white"
        style={{ backgroundColor: '#0e2d3b' }}
      >
        <h2 className="font-display text-2xl font-bold text-amber-300 text-center">
          Perjalanan Dijeda
        </h2>
        <p className="mt-1 text-xs text-sky-100/80 text-center">
          Atur mode setir atau lanjutkan konvoi keliling Jawa Tengah.
        </p>

        {/* Tabular Trip Stats */}
        <div className="mt-4 grid grid-cols-3 gap-2.5 text-center">
          <div className="rounded-xl bg-[#091f29] border border-white/15 p-2.5">
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-sky-200/75">
              Koin
            </div>
            <div className="mt-0.5 text-xl font-black tabular-nums text-amber-300">
              {hud.coins}
            </div>
          </div>
          <div className="rounded-xl bg-[#091f29] border border-white/15 p-2.5">
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-sky-200/75">
              Sorak Telolet
            </div>
            <div className="mt-0.5 text-xl font-black tabular-nums text-emerald-300">
              {hud.teloletCheers}
            </div>
          </div>
          <div className="rounded-xl bg-[#091f29] border border-white/15 p-2.5">
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-sky-200/75">
              Trip Kota
            </div>
            <div className="mt-0.5 text-xl font-black tabular-nums text-sky-300">
              {hud.mission.completedTrips}
            </div>
          </div>
        </div>

        {/* Kid-friendly Control Settings */}
        <div className="mt-4 space-y-2 rounded-xl bg-[#0a232e] border border-white/15 p-3">
          <div className="flex items-center justify-between text-xs font-bold">
            <span className="text-sky-100">Gaya Kemudi</span>
            <button
              type="button"
              onClick={onToggleSteeringMode}
              className="cursor-pointer rounded-lg bg-sky-700 hover:bg-sky-600 px-3 py-1.5 text-xs font-bold text-white"
            >
              {steeringMode === 'wheel' ? 'Mode Setir Putar' : 'Mode Tombol Panah'}
            </button>
          </div>
          <div className="flex items-center justify-between text-xs font-bold">
            <span className="text-sky-100">Bantuan Setir</span>
            <button
              type="button"
              onClick={onToggleAssistMode}
              className="cursor-pointer rounded-lg bg-emerald-700 hover:bg-emerald-600 px-3 py-1.5 text-xs font-bold text-white"
            >
              {assistMode === 'kid' ? 'Santai Anak (<10 th)' : 'Mode Pro (Cepat)'}
            </button>
          </div>
        </div>

        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="font-display cursor-pointer rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-base py-3"
          >
            Lanjutkan Perjalanan
          </button>
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={onRestart}
              className="cursor-pointer rounded-xl border border-sky-300/45 bg-[#123747] hover:bg-[#194b60] py-2.5 text-xs font-bold text-sky-100"
            >
              Ulang dari Banyumas
            </button>
            <button
              type="button"
              onClick={onBackToTitle}
              className="cursor-pointer rounded-xl border border-rose-300/45 bg-[#361c26] hover:bg-[#4b2433] py-2.5 text-xs font-bold text-rose-100"
            >
              Layar Utama
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
