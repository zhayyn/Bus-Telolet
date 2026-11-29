import {
  BUS_FLEET_PRESETS,
  BUS_PRESET_PALETTES,
  type BumperStyle,
  type BusConfig,
  type LiveryPattern,
  type RoofAccessory,
  type WheelStyle,
} from '../game/types';

interface GarageModalProps {
  config: BusConfig;
  coins: number;
  onChange: (next: BusConfig) => void;
  onClose: () => void;
}

const PATTERNS: Array<{ id: LiveryPattern; label: string }> = [
  { id: 'wave', label: 'Ombak Jawa' },
  { id: 'racing', label: 'Garis Balap' },
  { id: 'lightning', label: 'Kilat Petir' },
  { id: 'classic', label: 'Klasik PO' },
];

const ROOF_OPTIONS: Array<{ id: RoofAccessory; label: string }> = [
  { id: 'horns6', label: '6 Corong Basuri' },
  { id: 'stroboBar', label: 'Strobo Pelangi' },
  { id: 'luggage', label: 'Rak Bagasi' },
  { id: 'spoiler', label: 'Spoiler Sport' },
];

const BUMPER_OPTIONS: Array<{ id: BumperStyle; label: string }> = [
  { id: 'chrome', label: 'Bumper Krom' },
  { id: 'offroad', label: 'Bullbar Gagah' },
  { id: 'sport', label: 'Winglet Sport' },
];

const WHEEL_OPTIONS: Array<{ id: WheelStyle; label: string }> = [
  { id: 'gold', label: 'Velg Emas' },
  { id: 'chrome', label: 'Velg Krom' },
  { id: 'racing', label: 'Velg Merah' },
];

export function GarageModal({ config, coins, onChange, onClose }: GarageModalProps) {
  const update = (patch: Partial<BusConfig>) => onChange({ ...config, ...patch });

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-40 flex justify-center p-3 sm:p-5 pointer-events-none"
      role="dialog"
      aria-modal="false"
      aria-label="Garasi Kustomisasi Bus"
    >
      {/* Compact bottom drawer so user watches their live 3D mini bus rotate right above! */}
      <div
        className="pointer-events-auto w-full max-w-4xl max-h-[56vh] overflow-y-auto rounded-2xl border-2 border-amber-400/80 p-4 sm:p-5 shadow-[0_-10px_35px_rgba(0,0,0,0.65)] text-white"
        style={{ backgroundColor: 'rgba(13, 38, 49, 0.96)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/15 pb-3">
          <div>
            <h2 className="font-display text-lg sm:text-xl font-bold text-amber-300">
              Garasi Kustomisasi Mini Bus
            </h2>
            <p className="text-xs text-sky-100/80">
              Pilih armada PO favorit atau ubah warna, nama bus, corong telolet, dan aksesori secara langsung!
            </p>
          </div>
          <div className="flex items-center gap-3">
            <span className="rounded-lg bg-amber-400/20 border border-amber-300/40 px-2.5 py-1 text-xs font-extrabold tabular-nums text-amber-300">
              Koin: {coins}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm px-4 py-2"
            >
              Selesai &amp; Pakai
            </button>
          </div>
        </div>

        {/* Fleet PO Selector (including ARVIND BANYUMAS) */}
        <div className="mt-3">
          <div className="text-xs font-extrabold uppercase tracking-wider text-amber-200 mb-1.5">
            Pilih Armada Bus (PO Jateng)
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {BUS_FLEET_PRESETS.map((fleet) => {
              const active = config.busName.trim().toUpperCase() === fleet.config.busName;
              return (
                <button
                  key={fleet.id}
                  type="button"
                  onClick={() => onChange({ ...fleet.config })}
                  className={`cursor-pointer rounded-xl border p-2 text-left transition-colors ${
                    active
                      ? 'border-amber-300 bg-[#1a4d61] shadow-md'
                      : 'border-white/15 bg-[#0e2d3b] hover:border-white/40'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <span
                      className="h-3.5 w-3.5 shrink-0 rounded-full border border-white/80"
                      style={{ backgroundColor: fleet.config.bodyColor }}
                    />
                    <span className="truncate text-xs font-extrabold text-white">
                      {fleet.config.busName}
                    </span>
                  </div>
                  <div className="mt-0.5 truncate text-[10px] font-semibold text-sky-200/80">
                    {fleet.tagline}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="mt-3.5 grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Left column: Bus Name & Colors */}
          <div className="space-y-3.5">
            <div>
              <label htmlFor="bus-name-input" className="block text-xs font-extrabold uppercase tracking-wider text-amber-200 mb-1">
                Nama Bus / PO (Tampil di Bodi &amp; Kaca Depan)
              </label>
              <input
                id="bus-name-input"
                type="text"
                maxLength={20}
                value={config.busName}
                onChange={(e) => update({ busName: e.target.value })}
                placeholder="ARVIND BANYUMAS"
                className="w-full rounded-xl border border-sky-300/40 bg-[#091e28] px-3 py-2 text-sm font-bold text-white uppercase tracking-wide focus:outline-none focus:border-amber-400"
              />
            </div>

            <div>
              <div className="text-xs font-extrabold uppercase tracking-wider text-amber-200 mb-1.5">
                Warna Bodi Bus
              </div>
              <div className="grid grid-cols-4 gap-2">
                {BUS_PRESET_PALETTES.map((pal) => {
                  const selected = config.bodyColor === pal.bodyColor;
                  return (
                    <button
                      key={pal.id}
                      type="button"
                      onClick={() =>
                        update({
                          bodyColor: pal.bodyColor,
                          accentColor: pal.accentColor,
                          stripeColor: pal.stripeColor,
                          underglowColor: pal.underglowColor,
                        })
                      }
                      className={`cursor-pointer flex flex-col items-center gap-1 rounded-xl p-2 border text-[11px] font-bold transition-transform ${
                        selected
                          ? 'border-amber-300 bg-[#1a4d61] scale-[1.03]'
                          : 'border-white/15 bg-[#10303f] hover:border-white/40'
                      }`}
                    >
                      <span className="flex items-center gap-1">
                        <span
                          className="w-5 h-5 rounded-full border border-white/80"
                          style={{ backgroundColor: pal.bodyColor }}
                        />
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-white/70"
                          style={{ backgroundColor: pal.accentColor }}
                        />
                      </span>
                      <span className="w-full text-center text-white leading-tight">
                        {pal.name.split(' ').slice(-1)[0]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right column: Livery, Roof, Bumper, Wheels & Underglow */}
          <div className="space-y-3">
            <div>
              <div className="text-xs font-extrabold uppercase tracking-wider text-amber-200 mb-1.5">
                Motif Livery
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {PATTERNS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => update({ pattern: p.id })}
                    className={`cursor-pointer rounded-lg px-2 py-2 text-xs font-bold border ${
                      config.pattern === p.id
                        ? 'bg-amber-400 text-slate-950 border-amber-200'
                        : 'bg-[#10303f] text-sky-100 border-white/15 hover:border-white/35'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="text-xs font-extrabold uppercase tracking-wider text-amber-200 mb-1.5">
                Aksesori Atap
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                {ROOF_OPTIONS.map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    onClick={() => update({ roofAccessory: r.id })}
                    className={`cursor-pointer rounded-lg px-2 py-2 text-xs font-bold border ${
                      config.roofAccessory === r.id
                        ? 'bg-amber-400 text-slate-950 border-amber-200'
                        : 'bg-[#10303f] text-sky-100 border-white/15 hover:border-white/35'
                    }`}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="text-xs font-extrabold uppercase tracking-wider text-amber-200 mb-1.5">
                  Bumper Depan
                </div>
                <div className="flex flex-col gap-1.5">
                  {BUMPER_OPTIONS.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => update({ bumperStyle: b.id })}
                      className={`cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-bold border text-left ${
                        config.bumperStyle === b.id
                          ? 'bg-amber-400 text-slate-950 border-amber-200'
                          : 'bg-[#10303f] text-sky-100 border-white/15'
                      }`}
                    >
                      {b.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-extrabold uppercase tracking-wider text-amber-200 mb-1.5">
                  Velg &amp; Lampu Kolong
                </div>
                <div className="flex flex-col gap-1.5">
                  <div className="grid grid-cols-3 gap-1">
                    {WHEEL_OPTIONS.map((w) => (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => update({ wheelStyle: w.id })}
                        className={`cursor-pointer rounded-lg px-1.5 py-1.5 text-[11px] font-bold border ${
                          config.wheelStyle === w.id
                            ? 'bg-amber-400 text-slate-950 border-amber-200'
                            : 'bg-[#10303f] text-sky-100 border-white/15'
                        }`}
                      >
                        {w.label.replace('Velg ', '')}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => update({ underglowEnabled: !config.underglowEnabled })}
                    className={`cursor-pointer rounded-lg px-3 py-2 text-xs font-bold border ${
                      config.underglowEnabled
                        ? 'bg-emerald-500 text-slate-950 border-emerald-200'
                        : 'bg-[#10303f] text-sky-200 border-white/20'
                    }`}
                  >
                    Lampu Kolong: {config.underglowEnabled ? 'NYALA' : 'MATI'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
