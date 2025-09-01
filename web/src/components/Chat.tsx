import React, { useEffect, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';

type Props = { socket: Socket; name: string };

export default function Chat({ socket, name }: Props) {
  const [msgs, setMsgs] = useState<{id:string; from:string; text:string; at:number}[]>([]);
  const [text, setText] = useState('');
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onChat = (m: any) => setMsgs((prev) => [...prev, m]);
    socket.on('chat', onChat);
    return () => { socket.off('chat', onChat); };
  }, [socket]);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' });
  }, [msgs.length]);

  function send() {
    if (!text.trim()) return;
    socket.emit('chat', { text, name });
    setText('');
  }

  return (
    <div>
      <h3>Text chat</h3>
      <div ref={listRef} style={{maxHeight: 260, overflowY: 'auto', padding: 8, border: '1px solid #2a3246', borderRadius: 8}}>
        {msgs.map((m) => (
          <div key={m.id} style={{marginBottom: 6}}>
            <strong>{m.from}:</strong> <span>{m.text}</span>
          </div>
        ))}
      </div>
      <div className="row" style={{marginTop: 8}}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Type a message" onKeyDown={(e) => e.key==='Enter' && send()} />
        <button onClick={send}>Send</button>
      </div>
    </div>
  );
}
