import { io, Socket } from 'socket.io-client';

let socket: Socket | null = null;

export function getSocket(serverUrl: string) {
  if (!socket) {
    socket = io(serverUrl, { autoConnect: false });
  }
  return socket!;
}
