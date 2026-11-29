import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocketServer, WebSocket } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface ServerBusConfig {
  busName: string;
  bodyColor: string;
  accentColor: string;
  stripeColor: string;
  pattern: string;
  roofAccessory: string;
  bumperStyle: string;
  wheelStyle: string;
  underglowColor: string;
  underglowEnabled: boolean;
}

interface PlayerRecord {
  id: string;
  name: string;
  room: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  steeringAngle: number;
  mode: 'driving' | 'walking';
  charX: number;
  charZ: number;
  charYaw: number;
  config: ServerBusConfig;
  lightsOn: boolean;
  stroboOn: boolean;
  doorOpen: boolean;
  talking: boolean;
  lastHornId: string | null;
  lastHornTime: number;
  ws: WebSocket;
}

const DEFAULT_CONFIG: ServerBusConfig = {
  busName: 'SATRIA BANYUMAS',
  bodyColor: '#e63946',
  accentColor: '#ffb703',
  stripeColor: '#ffffff',
  pattern: 'wave',
  roofAccessory: 'horns6',
  bumperStyle: 'chrome',
  wheelStyle: 'gold',
  underglowColor: '#00f5d4',
  underglowEnabled: true,
};

function sanitizeString(input: unknown, maxLen: number, fallback: string): string {
  if (typeof input !== 'string') return fallback;
  const trimmed = input.trim().slice(0, maxLen);
  return trimmed.length > 0 ? trimmed : fallback;
}

function sanitizeRoom(input: unknown): string {
  const raw = typeof input === 'string' ? input.toUpperCase().replace(/[^A-Z0-9_-]/g, '') : '';
  return raw.slice(0, 16) || 'BANYUMAS1';
}

function clampNum(v: unknown, min: number, max: number, fallback = 0): number {
  const n = typeof v === 'number' && Number.isFinite(v) ? v : fallback;
  return Math.max(min, Math.min(max, n));
}

function sanitizeConfig(raw: unknown): ServerBusConfig {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_CONFIG };
  const obj = raw as Record<string, unknown>;
  return {
    busName: sanitizeString(obj.busName, 22, DEFAULT_CONFIG.busName),
    bodyColor: sanitizeString(obj.bodyColor, 16, DEFAULT_CONFIG.bodyColor),
    accentColor: sanitizeString(obj.accentColor, 16, DEFAULT_CONFIG.accentColor),
    stripeColor: sanitizeString(obj.stripeColor, 16, DEFAULT_CONFIG.stripeColor),
    pattern: sanitizeString(obj.pattern, 16, DEFAULT_CONFIG.pattern),
    roofAccessory: sanitizeString(obj.roofAccessory, 16, DEFAULT_CONFIG.roofAccessory),
    bumperStyle: sanitizeString(obj.bumperStyle, 16, DEFAULT_CONFIG.bumperStyle),
    wheelStyle: sanitizeString(obj.wheelStyle, 16, DEFAULT_CONFIG.wheelStyle),
    underglowColor: sanitizeString(obj.underglowColor, 16, DEFAULT_CONFIG.underglowColor),
    underglowEnabled: Boolean(obj.underglowEnabled),
  };
}

function toPublicPlayer(p: PlayerRecord) {
  return {
    id: p.id,
    name: p.name,
    room: p.room,
    x: p.x,
    y: p.y,
    z: p.z,
    yaw: p.yaw,
    speed: p.speed,
    steeringAngle: p.steeringAngle,
    mode: p.mode,
    charX: p.charX,
    charZ: p.charZ,
    charYaw: p.charYaw,
    config: p.config,
    lightsOn: p.lightsOn,
    stroboOn: p.stroboOn,
    doorOpen: p.doorOpen,
    talking: p.talking,
    lastHornId: p.lastHornId,
    lastHornTime: p.lastHornTime,
  };
}

async function startServer() {
  const app = express();
  app.use(express.json());

  const rooms = new Map<string, Map<string, PlayerRecord>>();
  let nextPlayerSeq = 1;

  function broadcastToRoom(roomName: string, payload: unknown, excludeId?: string) {
    const room = rooms.get(roomName);
    if (!room) return;
    const raw = JSON.stringify(payload);
    for (const [pid, player] of room.entries()) {
      if (excludeId && pid === excludeId) continue;
      if (player.ws.readyState === WebSocket.OPEN) {
        player.ws.send(raw);
      }
    }
  }

  function removePlayerFromRoom(player: PlayerRecord | null) {
    if (!player) return;
    const room = rooms.get(player.room);
    if (!room) return;
    if (room.delete(player.id)) {
      broadcastToRoom(player.room, {
        type: 'player:left',
        playerId: player.id,
      });
      if (room.size === 0) {
        rooms.delete(player.room);
      }
    }
  }

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
  });

  app.get('/api/rooms', (_req, res) => {
    const list: Array<{ room: string; players: number }> = [];
    for (const [room, members] of rooms.entries()) {
      list.push({ room, players: members.size });
    }
    if (!list.some((r) => r.room === 'BANYUMAS1')) {
      list.unshift({ room: 'BANYUMAS1', players: 0 });
    }
    res.json({ rooms: list });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    let currentPlayer: PlayerRecord | null = null;

    ws.on('message', (data) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(data));
      } catch {
        return;
      }

      const type = msg.type;
      if (type === 'join') {
        const roomName = sanitizeRoom(msg.room);
        const playerName = sanitizeString(msg.name, 18, `Sopir ${nextPlayerSeq}`);
        const config = sanitizeConfig(msg.config);

        if (currentPlayer) {
          removePlayerFromRoom(currentPlayer);
        }

        const id = currentPlayer?.id ?? `bus-${Date.now().toString(36)}-${nextPlayerSeq++}`;
        const record: PlayerRecord = {
          id,
          name: playerName,
          room: roomName,
          x: clampNum(msg.x, -300, 300, 0),
          y: clampNum(msg.y, -20, 40, 0),
          z: clampNum(msg.z, -300, 300, 95),
          yaw: clampNum(msg.yaw, -Math.PI * 4, Math.PI * 4, Math.PI / 2),
          speed: 0,
          steeringAngle: 0,
          mode: 'driving',
          charX: clampNum(msg.x, -300, 300, 0),
          charZ: clampNum(msg.z, -300, 300, 95),
          charYaw: 0,
          config,
          lightsOn: true,
          stroboOn: true,
          doorOpen: false,
          talking: false,
          lastHornId: null,
          lastHornTime: 0,
          ws,
        };

        let room = rooms.get(roomName);
        if (!room) {
          room = new Map();
          rooms.set(roomName, room);
        }
        room.set(id, record);
        currentPlayer = record;

        const existingPeers = Array.from(room.values())
          .filter((p) => p.id !== id)
          .map(toPublicPlayer);

        ws.send(
          JSON.stringify({
            type: 'welcome',
            playerId: id,
            room: roomName,
            players: existingPeers,
          }),
        );

        broadcastToRoom(
          roomName,
          {
            type: 'player:joined',
            player: toPublicPlayer(record),
          },
          id,
        );
        return;
      }

      if (!currentPlayer) return;

      if (type === 'state') {
        currentPlayer.x = clampNum(msg.x, -300, 300, currentPlayer.x);
        currentPlayer.y = clampNum(msg.y, -20, 40, currentPlayer.y);
        currentPlayer.z = clampNum(msg.z, -300, 300, currentPlayer.z);
        currentPlayer.yaw = clampNum(msg.yaw, -100, 100, currentPlayer.yaw);
        currentPlayer.speed = clampNum(msg.speed, -30, 60, currentPlayer.speed);
        currentPlayer.steeringAngle = clampNum(msg.steeringAngle, -1, 1, 0);
        currentPlayer.mode = msg.mode === 'walking' ? 'walking' : 'driving';
        currentPlayer.charX = clampNum(msg.charX, -300, 300, currentPlayer.x);
        currentPlayer.charZ = clampNum(msg.charZ, -300, 300, currentPlayer.z);
        currentPlayer.charYaw = clampNum(msg.charYaw, -100, 100, 0);
        currentPlayer.lightsOn = Boolean(msg.lightsOn);
        currentPlayer.stroboOn = Boolean(msg.stroboOn);
        currentPlayer.doorOpen = Boolean(msg.doorOpen);

        broadcastToRoom(
          currentPlayer.room,
          {
            type: 'player:state',
            id: currentPlayer.id,
            x: currentPlayer.x,
            y: currentPlayer.y,
            z: currentPlayer.z,
            yaw: currentPlayer.yaw,
            speed: currentPlayer.speed,
            steeringAngle: currentPlayer.steeringAngle,
            mode: currentPlayer.mode,
            charX: currentPlayer.charX,
            charZ: currentPlayer.charZ,
            charYaw: currentPlayer.charYaw,
            lightsOn: currentPlayer.lightsOn,
            stroboOn: currentPlayer.stroboOn,
            doorOpen: currentPlayer.doorOpen,
          },
          currentPlayer.id,
        );
        return;
      }

      if (type === 'customize') {
        currentPlayer.config = sanitizeConfig(msg.config);
        if (typeof msg.name === 'string') {
          currentPlayer.name = sanitizeString(msg.name, 18, currentPlayer.name);
        }
        broadcastToRoom(
          currentPlayer.room,
          {
            type: 'player:customize',
            id: currentPlayer.id,
            name: currentPlayer.name,
            config: currentPlayer.config,
          },
          currentPlayer.id,
        );
        return;
      }

      if (type === 'telolet') {
        const hornId = sanitizeString(msg.hornId, 24, 'basuri');
        currentPlayer.lastHornId = hornId;
        currentPlayer.lastHornTime = Date.now();
        broadcastToRoom(
          currentPlayer.room,
          {
            type: 'player:telolet',
            id: currentPlayer.id,
            name: currentPlayer.name,
            hornId,
          },
          currentPlayer.id,
        );
        return;
      }

      if (type === 'radio') {
        const text = sanitizeString(msg.text, 120, 'Om Telolet Om!');
        broadcastToRoom(currentPlayer.room, {
          type: 'convoy:radio',
          id: `rad-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          senderId: currentPlayer.id,
          senderName: currentPlayer.name,
          text,
          timestamp: Date.now(),
        });
        return;
      }

      if (type === 'voice:state') {
        currentPlayer.talking = Boolean(msg.talking);
        broadcastToRoom(
          currentPlayer.room,
          {
            type: 'player:voice',
            id: currentPlayer.id,
            talking: currentPlayer.talking,
          },
          currentPlayer.id,
        );
        return;
      }

      if (type === 'rtc:signal') {
        const targetId = typeof msg.targetId === 'string' ? msg.targetId : '';
        const room = rooms.get(currentPlayer.room);
        const target = room?.get(targetId);
        if (target && target.ws.readyState === WebSocket.OPEN) {
          target.ws.send(
            JSON.stringify({
              type: 'rtc:signal',
              fromId: currentPlayer.id,
              signal: msg.signal,
            }),
          );
        }
      }
    });

    ws.on('close', () => {
      removePlayerFromRoom(currentPlayer);
      currentPlayer = null;
    });

    ws.on('error', () => {
      removePlayerFromRoom(currentPlayer);
      currentPlayer = null;
    });
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  server.listen(port, '0.0.0.0', () => {
    console.log(`Telolet Jateng server running on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
