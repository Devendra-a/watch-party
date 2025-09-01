import express from 'express';
import cors from 'cors';
import http from 'http';
import { Server as IOServer } from 'socket.io';
import { ENV } from './env.js';
import { AccessToken, VideoGrant } from 'livekit-server-sdk';

type SyncType = 'PLAY' | 'PAUSE' | 'SEEK' | 'LOAD';
type SyncEvent = {
  type: SyncType;
  t0: number;           // client perf.now from host
  position: number;     // seconds
  videoId?: string;     // YouTube videoId for LOAD
  serverNow?: number;   // server stamp
};

type RoomState = {
  lastEvent?: SyncEvent;
  participants: Set<string>;
  hostId?: string | null;
};

const app = express();
app.use(cors({ origin: ENV.CORS_ORIGIN, credentials: true }));
app.use(express.json());

const server = http.createServer(app);
const io = new IOServer(server, {
  cors: { origin: ENV.CORS_ORIGIN, methods: ['GET', 'POST'] }
});

// in-memory room state
const rooms = new Map<string, RoomState>();

app.get('/health', (_, res) => res.json({ ok: true }));

app.get('/token', async (req, res) => {
  const { room, identity } = req.query as { room?: string; identity?: string };
  if (!room || !identity) return res.status(400).json({ error: 'room and identity required' });
  try {
    const at = new AccessToken(ENV.LIVEKIT_API_KEY, ENV.LIVEKIT_API_SECRET, {
      identity,
      ttl: '10m'
    });
    at.addGrant(
      new VideoGrant({
        room,
        roomJoin: true,
        canPublish: true,
        canSubscribe: true,
        canPublishData: true
      })
    );
    const token = await at.toJwt();
    res.json({ token });
  } catch (e: any) {
    res.status(500).json({ error: e?.message || 'token error' });
  }
});

io.on('connection', (socket) => {
  let roomId: string | null = null;

  socket.on('join', ({ room, makeHost }: { room: string; makeHost?: boolean }) => {
    roomId = room;
    socket.join(roomId);

    if (!rooms.has(roomId)) rooms.set(roomId, { participants: new Set(), hostId: null });
    const state = rooms.get(roomId)!;
    state.participants.add(socket.id);
    if (makeHost || !state.hostId) state.hostId = socket.id;

    // send current state to the new client
    if (state.lastEvent) socket.emit('state', state.lastEvent);
    io.to(roomId).emit('presence', {
      join: true,
      userId: socket.id,
      count: state.participants.size,
      hostId: state.hostId
    });
  });

  socket.on('host:claim', () => {
    if (!roomId) return;
    const state = rooms.get(roomId);
    if (!state) return;
    state.hostId = socket.id;
    io.to(roomId).emit('presence', {
      hostId: state.hostId
    });
  });

  socket.on('sync', (evt: SyncEvent) => {
    if (!roomId) return;
    const state = rooms.get(roomId);
    if (!state) return;
    // only host is authoritative
    if (state.hostId !== socket.id) return;
    const stamped: SyncEvent = { ...evt, serverNow: Date.now() };
    state.lastEvent = stamped;
    socket.to(roomId).emit('sync', stamped);
  });

  socket.on('chat', (msg: { text: string; name?: string }) => {
    if (!roomId) return;
    io.to(roomId).emit('chat', {
      id: crypto.randomUUID(),
      from: msg.name || socket.id.slice(0, 6),
      text: msg.text,
      at: Date.now()
    });
  });

  socket.on('disconnect', () => {
    if (!roomId) return;
    const state = rooms.get(roomId);
    if (!state) return;
    state.participants.delete(socket.id);
    if (state.hostId === socket.id) {
      // host left, pick a new one
      const [nextHost] = state.participants;
      state.hostId = nextHost || null;
      io.to(roomId).emit('presence', { hostId: state.hostId });
    }
    io.to(roomId).emit('presence', {
      join: false,
      userId: socket.id,
      count: state.participants.size
    });
    if (state.participants.size === 0) rooms.delete(roomId);
  });
});

server.listen(ENV.PORT, () => {
  console.log(`server listening on ${ENV.PORT}`);
});
