import React, { useEffect, useRef, useState } from 'react';
import { Room, RoomEvent, createLocalTracks, CreateLocalTracksOptions, connect } from 'livekit-client';

type Props = { serverUrl: string; room: string; name: string };

export default function AVPanel({ serverUrl, room, name }: Props) {
  const [lkRoom, setLkRoom] = useState<Room | null>(null);
  const [joining, setJoining] = useState(false);
  const videosRef = useRef<HTMLDivElement>(null);

  async function join() {
    if (lkRoom) return;
    setJoining(true);
    try {
      const tokenRes = await fetch(`${serverUrl}/token?room=${encodeURIComponent(room)}&identity=${encodeURIComponent(name)}`);
      const { token } = await tokenRes.json();

      const r = await connect(import.meta.env.VITE_LIVEKIT_WS_URL || '', token, {
        adaptiveStream: true,
        dynacast: true
      });
      setLkRoom(r);

      const tracks = await createLocalTracks({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } as CreateLocalTracksOptions['audio'],
        video: true
      });
      for (const t of tracks) await r.localParticipant.publishTrack(t);

      r.on(RoomEvent.TrackSubscribed, (track, pub, participant) => {
        const el = track.attach();
        el.setAttribute('data-participant', participant.identity);
        videosRef.current?.appendChild(el);
      });

      r.on(RoomEvent.TrackUnsubscribed, (track) => {
        track.detach().forEach((el) => el.remove());
      });

      r.participants.forEach((p) => {
        p.trackPublications.forEach((pub) => {
          if (pub.isSubscribed && pub.track) {
            const el = pub.track.attach();
            el.setAttribute('data-participant', p.identity);
            videosRef.current?.appendChild(el);
          }
        });
      });
    } catch (e) {
      console.error(e);
      alert('Join failed: check LIVEKIT settings and VITE_LIVEKIT_WS_URL');
    } finally {
      setJoining(false);
    }
  }

  async function leave() {
    if (!lkRoom) return;
    lkRoom.disconnect();
    setLkRoom(null);
    if (videosRef.current) videosRef.current.innerHTML = '';
  }

  async function shareScreen() {
    if (!lkRoom) return;
    const tracks = await createLocalTracks({ screen: true });
    for (const t of tracks) await lkRoom.localParticipant.publishTrack(t);
  }

  return (
    <div>
      <h3>Group audio/video</h3>
      <div className="row" style={{marginBottom: 8}}>
        {!lkRoom ? (
          <button onClick={join} disabled={joining}>Join A/V</button>
        ) : (
          <>
            <button onClick={leave}>Leave</button>
            <button onClick={shareScreen}>Share screen</button>
          </>
        )}
      </div>
      <div id="videos" ref={videosRef} className="row" style={{flexWrap: 'wrap', gap: 8}} />
    </div>
  );
}
