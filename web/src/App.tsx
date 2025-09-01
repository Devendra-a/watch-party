import React, { useEffect, useMemo, useRef, useState } from 'react';
import { getSocket } from './lib/socket';
import YouTubeSync from './components/YouTubeSync';
import Chat from './components/Chat';
import AVPanel from './components/AVPanel';

const SERVER_URL = import.meta.env.VITE_SERVER_URL || 'http://localhost:3001';

export default function App() {
  const [room, setRoom] = useState('demo-room');
  const [name, setName] = useState(`user-${Math.random().toString(36).slice(2, 6)}`);
  const [joined, setJoined] = useState(false);
  const [isHost, setIsHost] = useState(false);
  const [presence, setPresence] = useState<{count?: number; hostId?: string}>({});
  const [videoId, setVideoId] = useState('M7lc1UVf-VE');

  const socket = useMemo(() => getSocket(SERVER_URL), []);

  useEffect(() => {
    if (!socket) return;

    const onPresence = (p: any) => setPresence((prev) => ({ ...prev, ...p }));
    socket.on('presence', onPresence);

    const onConnect = () => console.log('socket connected');
    socket.on('connect', onConnect);
    return () => {
      socket.off('presence', onPresence);
      socket.off('connect', onConnect);
    };
  }, [socket]);

  function joinRoom() {
    if (joined) return;
    socket.connect();
    socket.emit('join', { room, makeHost: isHost });
    setJoined(true);
  }

  return (
    <div className="app">
      <div className="header card">
        <div className="row">
          <strong>Room</strong>
          <input value={room} onChange={(e) => setRoom(e.target.value)} placeholder="room-id" />
          <strong>Name</strong>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="your name" />
          <label className="row">
            <input type="checkbox" checked={isHost} onChange={(e) => setIsHost(e.target.checked)} />
            I am host
          </label>
          <button onClick={joinRoom} disabled={joined}>Join</button>
          <span className="badge">In room: {presence.count ?? 0}</span>
        </div>
        <div className="row">
          <strong>YouTube videoId</strong>
          <input value={videoId} onChange={(e) => setVideoId(e.target.value)} placeholder="YouTube videoId" />
          {isHost && joined && (
            <button onClick={() => socket.emit('sync', { type: 'LOAD', t0: performance.now(), position: 0, videoId })}>
              Load video
            </button>
          )}
        </div>
      </div>

      <div className="card">
        <YouTubeSync serverUrl={SERVER_URL} socket={socket} isHost={isHost} joined={joined} />
      </div>

      <div className="grid">
        <div className="card">
          <AVPanel serverUrl={SERVER_URL} room={room} name={name} />
        </div>
        <div className="card">
          <Chat socket={socket} name={name} />
        </div>
      </div>
    </div>
  );
}
