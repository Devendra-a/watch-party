import React, { useEffect, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';

declare global {
  interface Window {
    YT: any;
    onYouTubeIframeAPIReady: () => void;
  }
}

type Props = {
  serverUrl: string;
  socket: Socket;
  isHost: boolean;
  joined: boolean;
};

export default function YouTubeSync({ socket, isHost, joined }: Props) {
  const playerRef = useRef<any>(null);
  const [ready, setReady] = useState(false);

  // load IFrame API
  useEffect(() => {
    const existing = document.querySelector('script[src="https://www.youtube.com/iframe_api"]');
    if (!existing) {
      const tag = document.createElement('script');
      tag.src = 'https://www.youtube.com/iframe_api';
      document.body.appendChild(tag);
    }
    window.onYouTubeIframeAPIReady = () => {
      playerRef.current = new window.YT.Player('yt-player', {
        height: '390',
        width: '640',
        videoId: 'M7lc1UVf-VE',
        playerVars: { controls: 1, modestbranding: 1 },
        events: {
          onReady: () => setReady(true),
          onStateChange: onStateChange
        }
      });
    };

    function onStateChange(e: any) {
      if (!isHost) return;
      const pos = playerRef.current?.getCurrentTime?.() || 0;
      const t0 = performance.now();
      if (e.data === window.YT.PlayerState.PLAYING) socket.emit('sync', { type: 'PLAY', t0, position: pos });
      if (e.data === window.YT.PlayerState.PAUSED)  socket.emit('sync', { type: 'PAUSE', t0, position: pos });
    }

    return () => {};
  }, [socket, isHost]);

  useEffect(() => {
    if (!joined) return;

    const onSync = (evt: any) => {
      if (!playerRef.current) return;
      if (evt.type === 'LOAD' && evt.videoId) {
        playerRef.current.loadVideoById(evt.videoId);
        return;
      }
      const expectedPos = evt.position + (performance.now() - evt.t0) / 1000;
      const actual = playerRef.current.getCurrentTime();
      const drift = expectedPos - actual;

      if (evt.type === 'PLAY') {
        if (Math.abs(drift) > 0.6) playerRef.current.seekTo(expectedPos, true);
        if (playerRef.current.getPlayerState() !== window.YT.PlayerState.PLAYING)
          playerRef.current.playVideo();
      }
      if (evt.type === 'PAUSE') {
        if (playerRef.current.getPlayerState() !== window.YT.PlayerState.PAUSED)
          playerRef.current.pauseVideo();
        if (Math.abs(drift) > 0.6) playerRef.current.seekTo(expectedPos, true);
      }
      if (evt.type === 'SEEK') {
        playerRef.current.seekTo(expectedPos, true);
      }
    };

    const onState = (evt: any) => onSync(evt);

    socket.on('sync', onSync);
    socket.on('state', onState);
    return () => {
      socket.off('sync', onSync);
      socket.off('state', onState);
    };
  }, [socket, joined]);

  return (
    <div>
      <div className="row">
        <button
          onClick={() => isHost && ready && playerRef.current?.playVideo()}
          disabled={!isHost || !ready}
        >Play</button>
        <button
          onClick={() => isHost && ready && playerRef.current?.pauseVideo()}
          disabled={!isHost || !ready}
        >Pause</button>
        <button
          onClick={() => {
            if (!isHost || !ready) return;
            const pos = (playerRef.current?.getCurrentTime?.() || 0) + 10;
            playerRef.current.seekTo(pos, true);
            socket.emit('sync', { type: 'SEEK', t0: performance.now(), position: pos });
          }}
          disabled={!isHost || !ready}
        >+10s</button>
      </div>
      <div id="yt-player"></div>
    </div>
  );
}
