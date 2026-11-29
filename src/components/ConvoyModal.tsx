import { useState, type FormEvent } from 'react';
import type { RadioMessage, RemotePlayerState, RoomSummary } from '../game/types';

interface ConvoyModalProps {
  connectionStatus: 'connecting' | 'connected' | 'disconnected';
  roomName: string;
  playerName: string;
  peers: RemotePlayerState[];
  availableRooms: RoomSummary[];
  radioMessages: RadioMessage[];
  micActive: boolean;
  voiceError: string | null;
  onJoinRoom: (room: string, playerName: string) => void;
  onToggleMic: () => void;
  onSendRadio: (text: string) => void;
  onClose: () => void;
}

const QUICK_HT_CALLOUTS = [
  'Gaspol konvoi!',
  'Telolet bareng yuk!',
  'Kumpul di Purwokerto!',
  'Tunggu di Baturraden!',
  'Awas tikungan tajam!',
  'Mampir Pantai Cilacap!',
];

export function ConvoyModal({
  connectionStatus,
  roomName,
  playerName,
  peers,
  availableRooms,
  radioMessages,
  micActive,
  voiceError,
  onJoinRoom,
  onToggleMic,
  onSendRadio,
  onClose,
}: ConvoyModalProps) {
  const [draftRoom, setDraftRoom] = useState(roomName);
  const [draftName, setDraftName] = useState(playerName);
  const [draftChat, setDraftChat] = useState('');
  const [copied, setCopied] = useState(false);
  const [embedCopied, setEmbedCopied] = useState(false);

  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(roomName)}`
      : `?room=${roomName}`;

  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(
    `Ayo konvoi Mini Bus Telolet Jawa Tengah bareng aku di Room ${roomName}! Klik langsung main di browser: ${shareUrl}`,
  )}`;

  const handleCopyInvite = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    }
  };

  const handleCopyEmbed = async () => {
    const snippet = `<iframe src="${shareUrl}" width="100%" height="680" style="border:0;border-radius:16px;" allow="microphone; fullscreen" allowfullscreen></iframe>`;
    try {
      await navigator.clipboard.writeText(snippet);
    } catch {
      // ignore clipboard restrictions
    }
    setEmbedCopied(true);
    window.setTimeout(() => setEmbedCopied(false), 2400);
  };

  const handleRoomSubmit = (e: FormEvent) => {
    e.preventDefault();
    const cleanRoom = draftRoom.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 16) || 'BANYUMAS1';
    const cleanName = draftName.trim().slice(0, 18) || 'Sopir Jateng';
    setDraftRoom(cleanRoom);
    setDraftName(cleanName);
    onJoinRoom(cleanRoom, cleanName);
  };

  const handleChatSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!draftChat.trim()) return;
    onSendRadio(draftChat.trim());
    setDraftChat('');
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4"
      style={{ backgroundColor: 'rgba(7, 20, 28, 0.78)' }}
      role="dialog"
      aria-modal="true"
      aria-label="Konvoi Multiplayer dan Chat Suara"
    >
      <div
        className="w-full max-w-3xl max-h-[88vh] overflow-y-auto rounded-2xl border-2 border-sky-400/75 p-5 shadow-2xl text-white"
        style={{ backgroundColor: '#0e2d3b' }}
      >
        <div className="flex items-center justify-between border-b border-white/15 pb-3">
          <div>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-amber-300">
              Konvoi Multiplayer &amp; HT Suara
            </h2>
            <p className="text-xs sm:text-sm text-sky-100/80">
              Sinkronisasi posisi bus real-time via WebSocket + koordinasi chat suara WebRTC.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Menu Konvoi"
            className="cursor-pointer rounded-xl bg-red-600 hover:bg-red-500 px-3.5 py-2 text-sm font-bold text-white"
          >
            Tutup
          </button>
        </div>

        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* Left: Room & WhatsApp Invite + Peer List */}
          <div className="space-y-3.5">
            <form onSubmit={handleRoomSubmit} className="rounded-xl bg-[#0a232e] border border-white/15 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-extrabold uppercase tracking-wider">
                <span className="text-amber-200">Pengaturan Room Konvoi</span>
                <span
                  className={
                    connectionStatus === 'connected'
                      ? 'text-emerald-300'
                      : connectionStatus === 'connecting'
                        ? 'text-amber-300'
                        : 'text-rose-300'
                  }
                >
                  {connectionStatus === 'connected'
                    ? 'TERHUBUNG LIVE'
                    : connectionStatus === 'connecting'
                      ? 'MENGHUBUNGKAN...'
                      : 'TERPUTUS'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="driver-name-input" className="block text-[11px] font-bold text-sky-200 mb-1">
                    Nama Sopir
                  </label>
                  <input
                    id="driver-name-input"
                    type="text"
                    maxLength={18}
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    className="w-full rounded-lg border border-sky-300/35 bg-[#123747] px-2.5 py-1.5 text-sm font-semibold text-white focus:outline-none focus:border-amber-400"
                  />
                </div>
                <div>
                  <label htmlFor="room-code-input" className="block text-[11px] font-bold text-sky-200 mb-1">
                    Kode Room
                  </label>
                  <input
                    id="room-code-input"
                    type="text"
                    maxLength={16}
                    value={draftRoom}
                    onChange={(e) => setDraftRoom(e.target.value.toUpperCase())}
                    className="w-full rounded-lg border border-sky-300/35 bg-[#123747] px-2.5 py-1.5 text-sm font-bold uppercase text-amber-200 focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="cursor-pointer w-full rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm py-2"
              >
                Gabung / Pindah Room Konvoi
              </button>

              {availableRooms.length > 0 && (
                <div className="pt-1">
                  <div className="text-[11px] font-bold text-sky-200/80 mb-1">Room Aktif:</div>
                  <div className="flex flex-wrap gap-1.5">
                    {availableRooms.map((r) => (
                      <button
                        key={r.room}
                        type="button"
                        onClick={() => {
                          setDraftRoom(r.room);
                          onJoinRoom(r.room, draftName);
                        }}
                        className="cursor-pointer rounded-md border border-sky-400/40 bg-[#143d4f] hover:bg-[#1b5066] px-2 py-1 text-[11px] font-bold text-sky-100"
                      >
                        {r.room} ({r.players})
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </form>

            {/* WhatsApp Share & Website Embed Box (juru.ai.id) */}
            <div className="rounded-xl bg-[#0d332c] border border-emerald-400/45 p-3.5 space-y-2">
              <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                Undang via WhatsApp / Pasang di juru.ai.id
              </div>
              <p className="text-xs text-emerald-50/85">
                Bagikan ke grup WhatsApp agar teman langsung gabung Room <strong>{roomName}</strong>, atau salin kode embed iframe untuk dipasang di website kamu.
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={handleCopyInvite}
                  className="cursor-pointer rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs py-2 px-3 whitespace-nowrap"
                >
                  {copied ? 'Link Disalin!' : 'Salin Link Room'}
                </button>
                <a
                  href={whatsappHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-lg bg-[#25d366] hover:bg-[#2ee573] text-slate-950 font-bold text-xs py-2 px-3 text-center whitespace-nowrap"
                >
                  Kirim ke WA
                </a>
              </div>
              <button
                type="button"
                onClick={handleCopyEmbed}
                className="cursor-pointer w-full rounded-lg border border-emerald-300/60 bg-[#0b2722] hover:bg-[#123d35] text-emerald-200 font-bold text-xs py-2 px-3"
              >
                {embedCopied ? 'Kode Embed Website Disalin!' : 'Salin Embed Website (iframe)'}
              </button>
            </div>

            {/* Online Bus List */}
            <div className="rounded-xl bg-[#0a232e] border border-white/15 p-3.5">
              <div className="text-xs font-extrabold uppercase tracking-wider text-amber-200 mb-2">
                Bus di Room {roomName} ({peers.length + 1})
              </div>
              <ul className="space-y-1.5 text-xs">
                <li className="flex items-center justify-between rounded-lg bg-[#143d4f] px-2.5 py-2">
                  <span className="font-bold text-amber-300">{playerName} (Kamu)</span>
                  <span className="text-emerald-300 font-semibold">
                    {micActive ? 'Mic Aktif' : 'Siap Konvoi'}
                  </span>
                </li>
                {peers.map((p) => (
                  <li
                    key={p.id}
                    className="flex items-center justify-between rounded-lg bg-[#113140] px-2.5 py-2"
                  >
                    <div>
                      <div className="font-bold text-white">{p.name}</div>
                      <div className="text-[11px] text-sky-200/80">
                        PO {p.config.busName} · {p.mode === 'walking' ? 'Jalan Kaki' : 'Menyetir'}
                      </div>
                    </div>
                    <span className="text-[11px] font-bold text-sky-300">
                      {p.talking ? 'Berbicara' : 'Online'}
                    </span>
                  </li>
                ))}
                {peers.length === 0 && (
                  <li className="text-sky-200/75 py-1">
                    Belum ada teman lain di room ini. Buka tab browser baru atau bagikan link ke WhatsApp untuk konvoi bareng!
                  </li>
                )}
              </ul>
            </div>
          </div>

          {/* Right: Voice Chat HT + Radio Feed */}
          <div className="flex flex-col rounded-xl bg-[#0a232e] border border-white/15 p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-extrabold uppercase tracking-wider text-amber-200">
                  Chat Suara (HT Konvoi)
                </div>
                <div className="text-[11px] text-sky-200/80">
                  Aktifkan mic untuk bicara langsung dengan sesama sopir di room ini.
                </div>
              </div>
              <button
                type="button"
                onClick={onToggleMic}
                className={`cursor-pointer shrink-0 rounded-xl px-3.5 py-2 text-xs font-extrabold ${
                  micActive
                    ? 'bg-emerald-400 text-slate-950'
                    : 'bg-sky-600 hover:bg-sky-500 text-white'
                }`}
              >
                {micActive ? 'Mic: NYALA' : 'Aktifkan Mic'}
              </button>
            </div>

            {voiceError && (
              <div className="rounded-lg border border-amber-400/50 bg-amber-950/60 px-3 py-2 text-xs text-amber-200">
                {voiceError}
              </div>
            )}

            {/* Quick Radio HT Buttons */}
            <div>
              <div className="text-[11px] font-bold text-sky-200 mb-1.5">
                Panggilan Cepat HT Konvoi:
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {QUICK_HT_CALLOUTS.map((callout) => (
                  <button
                    key={callout}
                    type="button"
                    onClick={() => onSendRadio(callout)}
                    className="cursor-pointer rounded-lg border border-sky-400/30 bg-[#133b4d] hover:bg-[#1a4e64] px-2.5 py-1.5 text-left text-xs font-semibold text-sky-50"
                  >
                    &ldquo;{callout}&rdquo;
                  </button>
                ))}
              </div>
            </div>

            {/* Live Convoy Radio Log */}
            <div className="flex-1 min-h-[140px] max-h-[200px] overflow-y-auto rounded-lg bg-[#071820] border border-white/10 p-2.5 space-y-1.5">
              {radioMessages.length === 0 ? (
                <div className="text-xs text-sky-200/60">
                  Belum ada pesan radio konvoi. Klik salah satu panggilan cepat di atas!
                </div>
              ) : (
                radioMessages.map((m) => (
                  <div key={m.id} className="text-xs leading-snug">
                    <span className="font-extrabold text-amber-300">{m.senderName}: </span>
                    <span className="text-sky-50">{m.text}</span>
                  </div>
                ))
              )}
            </div>

            <form onSubmit={handleChatSubmit} className="flex gap-2">
              <input
                type="text"
                maxLength={100}
                value={draftChat}
                onChange={(e) => setDraftChat(e.target.value)}
                placeholder="Ketik pesan radio konvoi..."
                aria-label="Ketik pesan radio konvoi"
                className="flex-1 rounded-lg border border-sky-300/35 bg-[#123747] px-3 py-2 text-xs text-white focus:outline-none focus:border-amber-400"
              />
              <button
                type="submit"
                className="cursor-pointer rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs px-3.5 py-2"
              >
                Kirim
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
