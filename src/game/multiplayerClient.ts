import type { BusConfig, PlayerMode, RadioMessage, RemotePlayerState } from './types';

export interface MultiplayerCallbacks {
  onStatusChange: (status: 'connecting' | 'connected' | 'disconnected', room: string, playerId: string | null) => void;
  onPeersChange: (peers: RemotePlayerState[]) => void;
  onRemoteTelolet: (playerId: string, playerName: string, hornId: string) => void;
  onRadioMessage: (msg: RadioMessage) => void;
  onVoiceStatus: (micActive: boolean, error: string | null) => void;
}

export class ConvoyMultiplayerClient {
  private ws: WebSocket | null = null;
  private reconnectTimer: number | null = null;
  private disposed = false;
  private playerId: string | null = null;
  private room = 'BANYUMAS1';
  private playerName = 'Sopir Jateng';
  private config: BusConfig;
  private peers = new Map<string, RemotePlayerState>();
  private callbacks: MultiplayerCallbacks;

  // WebRTC Voice Chat state
  private localStream: MediaStream | null = null;
  private micEnabled = false;
  private peerConnections = new Map<string, RTCPeerConnection>();
  private remoteAudioEls = new Map<string, HTMLAudioElement>();

  constructor(initialRoom: string, initialName: string, initialConfig: BusConfig, callbacks: MultiplayerCallbacks) {
    this.room = initialRoom;
    this.playerName = initialName;
    this.config = initialConfig;
    this.callbacks = callbacks;
  }

  public connect(room?: string, playerName?: string): void {
    if (room) this.room = room.toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 16) || 'BANYUMAS1';
    if (playerName) this.playerName = playerName.trim().slice(0, 18) || 'Sopir Jateng';

    this.closeSocketOnly();
    this.peers.clear();
    this.callbacks.onPeersChange([]);
    this.callbacks.onStatusChange('connecting', this.room, null);

    if (typeof window === 'undefined') return;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;

    try {
      const ws = new WebSocket(wsUrl);
      this.ws = ws;

      ws.onopen = () => {
        ws.send(
          JSON.stringify({
            type: 'join',
            room: this.room,
            name: this.playerName,
            config: this.config,
          }),
        );
      };

      ws.onmessage = (event) => {
        this.handleMessage(String(event.data));
      };

      ws.onclose = () => {
        this.callbacks.onStatusChange('disconnected', this.room, null);
        this.closeAllPeerConnections();
        if (!this.disposed) {
          this.reconnectTimer = window.setTimeout(() => this.connect(), 3000);
        }
      };

      ws.onerror = () => {
        // Close handler manages reconnect cleanly
      };
    } catch {
      this.callbacks.onStatusChange('disconnected', this.room, null);
    }
  }

  private handleMessage(raw: string): void {
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }

    const type = msg.type;
    if (type === 'welcome') {
      this.playerId = String(msg.playerId ?? '');
      this.room = String(msg.room ?? this.room);
      this.peers.clear();
      const list = Array.isArray(msg.players) ? (msg.players as RemotePlayerState[]) : [];
      for (const p of list) {
        this.peers.set(p.id, p);
        if (this.micEnabled && this.localStream) {
          this.initiateVoiceCall(p.id);
        }
      }
      this.callbacks.onStatusChange('connected', this.room, this.playerId);
      this.callbacks.onPeersChange(Array.from(this.peers.values()));
      return;
    }

    if (type === 'player:joined') {
      const p = msg.player as RemotePlayerState;
      if (!p || !p.id || p.id === this.playerId) return;
      this.peers.set(p.id, p);
      this.callbacks.onPeersChange(Array.from(this.peers.values()));
      if (this.micEnabled && this.localStream) {
        this.initiateVoiceCall(p.id);
      }
      return;
    }

    if (type === 'player:left') {
      const pid = String(msg.playerId ?? '');
      if (this.peers.delete(pid)) {
        this.cleanupPeerConnection(pid);
        this.callbacks.onPeersChange(Array.from(this.peers.values()));
      }
      return;
    }

    if (type === 'player:state') {
      const pid = String(msg.id ?? '');
      const existing = this.peers.get(pid);
      if (!existing) return;
      existing.x = Number(msg.x ?? existing.x);
      existing.y = Number(msg.y ?? existing.y);
      existing.z = Number(msg.z ?? existing.z);
      existing.yaw = Number(msg.yaw ?? existing.yaw);
      existing.speed = Number(msg.speed ?? existing.speed);
      existing.steeringAngle = Number(msg.steeringAngle ?? 0);
      existing.mode = msg.mode === 'walking' ? 'walking' : 'driving';
      existing.charX = Number(msg.charX ?? existing.x);
      existing.charZ = Number(msg.charZ ?? existing.z);
      existing.charYaw = Number(msg.charYaw ?? 0);
      existing.lightsOn = Boolean(msg.lightsOn);
      existing.stroboOn = Boolean(msg.stroboOn);
      existing.doorOpen = Boolean(msg.doorOpen);
      return;
    }

    if (type === 'player:customize') {
      const pid = String(msg.id ?? '');
      const existing = this.peers.get(pid);
      if (!existing) return;
      existing.config = msg.config as BusConfig;
      if (typeof msg.name === 'string') existing.name = msg.name;
      this.callbacks.onPeersChange(Array.from(this.peers.values()));
      return;
    }

    if (type === 'player:telolet') {
      const pid = String(msg.id ?? '');
      const name = String(msg.name ?? 'Teman Konvoi');
      const hornId = String(msg.hornId ?? 'basuri_v3');
      const existing = this.peers.get(pid);
      if (existing) {
        existing.lastHornId = hornId;
        existing.lastHornTime = Date.now();
      }
      this.callbacks.onRemoteTelolet(pid, name, hornId);
      return;
    }

    if (type === 'convoy:radio') {
      this.callbacks.onRadioMessage({
        id: String(msg.id ?? Date.now()),
        senderId: String(msg.senderId ?? ''),
        senderName: String(msg.senderName ?? 'Sopir'),
        text: String(msg.text ?? ''),
        timestamp: Number(msg.timestamp ?? Date.now()),
      });
      return;
    }

    if (type === 'player:voice') {
      const pid = String(msg.id ?? '');
      const existing = this.peers.get(pid);
      if (existing) {
        existing.talking = Boolean(msg.talking);
        this.callbacks.onPeersChange(Array.from(this.peers.values()));
      }
      return;
    }

    if (type === 'rtc:signal') {
      const fromId = String(msg.fromId ?? '');
      const signal = msg.signal as { sdp?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit };
      if (fromId && signal) {
        this.handleRtcSignal(fromId, signal).catch(() => {});
      }
    }
  }

  public getPeersMap(): Map<string, RemotePlayerState> {
    return this.peers;
  }

  public sendState(payload: {
    x: number;
    y: number;
    z: number;
    yaw: number;
    speed: number;
    steeringAngle: number;
    mode: PlayerMode;
    charX: number;
    charZ: number;
    charYaw: number;
    lightsOn: boolean;
    stroboOn: boolean;
    doorOpen: boolean;
  }): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: 'state', ...payload }));
  }

  public sendCustomize(config: BusConfig, name?: string): void {
    this.config = config;
    if (name) this.playerName = name;
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: 'customize', config, name: this.playerName }));
  }

  public sendTelolet(hornId: string): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: 'telolet', hornId }));
  }

  public sendRadioMessage(text: string): void {
    const clean = text.trim().slice(0, 120);
    if (!clean) return;
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'radio', text: clean }));
    } else {
      // Offline local echo so UI remains responsive
      this.callbacks.onRadioMessage({
        id: `local-${Date.now()}`,
        senderId: this.playerId ?? 'local',
        senderName: this.playerName,
        text: clean,
        timestamp: Date.now(),
      });
    }
  }

  public async toggleVoiceMic(): Promise<boolean> {
    if (this.micEnabled) {
      this.disableMic();
      return false;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this.callbacks.onVoiceStatus(false, 'Browser tidak mendukung mikrofon. Gunakan pesan cepat HT di bawah.');
      return false;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      this.localStream = stream;
      this.micEnabled = true;
      this.callbacks.onVoiceStatus(true, null);
      this.sendVoiceState(true);

      // Connect audio tracks to all existing peers in room
      for (const peerId of this.peers.keys()) {
        this.initiateVoiceCall(peerId).catch(() => {});
      }
      return true;
    } catch {
      this.callbacks.onVoiceStatus(
        false,
        'Izin mikrofon ditolak atau tidak tersedia. Kamu tetap bisa kirim pesan cepat HT!',
      );
      return false;
    }
  }

  private disableMic(): void {
    this.micEnabled = false;
    if (this.localStream) {
      this.localStream.getTracks().forEach((t) => t.stop());
      this.localStream = null;
    }
    this.closeAllPeerConnections();
    this.sendVoiceState(false);
    this.callbacks.onVoiceStatus(false, null);
  }

  private sendVoiceState(talking: boolean): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify({ type: 'voice:state', talking }));
  }

  private createPeerConnection(peerId: string): RTCPeerConnection {
    const existing = this.peerConnections.get(peerId);
    if (existing) return existing;

    const pc = new RTCPeerConnection({
      iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
    });

    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => {
        pc.addTrack(track, this.localStream!);
      });
    }

    pc.onicecandidate = (e) => {
      if (e.candidate && this.ws && this.ws.readyState === WebSocket.OPEN) {
        this.ws.send(
          JSON.stringify({
            type: 'rtc:signal',
            targetId: peerId,
            signal: { candidate: e.candidate },
          }),
        );
      }
    };

    pc.ontrack = (e) => {
      let audio = this.remoteAudioEls.get(peerId);
      if (!audio) {
        audio = document.createElement('audio');
        audio.autoplay = true;
        this.remoteAudioEls.set(peerId, audio);
      }
      audio.srcObject = e.streams[0];
      audio.play().catch(() => {});
    };

    this.peerConnections.set(peerId, pc);
    return pc;
  }

  private async initiateVoiceCall(peerId: string): Promise<void> {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const pc = this.createPeerConnection(peerId);
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    this.ws.send(
      JSON.stringify({
        type: 'rtc:signal',
        targetId: peerId,
        signal: { sdp: pc.localDescription },
      }),
    );
  }

  private async handleRtcSignal(
    fromId: string,
    signal: { sdp?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit },
  ): Promise<void> {
    const pc = this.createPeerConnection(fromId);
    if (signal.sdp) {
      await pc.setRemoteDescription(new RTCSessionDescription(signal.sdp));
      if (signal.sdp.type === 'offer') {
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(
            JSON.stringify({
              type: 'rtc:signal',
              targetId: fromId,
              signal: { sdp: pc.localDescription },
            }),
          );
        }
      }
    } else if (signal.candidate) {
      await pc.addIceCandidate(new RTCIceCandidate(signal.candidate));
    }
  }

  private cleanupPeerConnection(peerId: string): void {
    const pc = this.peerConnections.get(peerId);
    if (pc) {
      pc.close();
      this.peerConnections.delete(peerId);
    }
    const audio = this.remoteAudioEls.get(peerId);
    if (audio) {
      audio.pause();
      audio.srcObject = null;
      this.remoteAudioEls.delete(peerId);
    }
  }

  private closeAllPeerConnections(): void {
    for (const pid of Array.from(this.peerConnections.keys())) {
      this.cleanupPeerConnection(pid);
    }
  }

  private closeSocketOnly(): void {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.onclose = null;
      this.ws.close();
      this.ws = null;
    }
  }

  public dispose(): void {
    this.disposed = true;
    this.disableMic();
    this.closeSocketOnly();
  }
}
