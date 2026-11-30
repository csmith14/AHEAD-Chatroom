import { useEffect, useState } from 'react';
import type { ChatClientSocket } from '../realtime/socket';

/** Whether the socket is currently connected to the server. */
export function useConnection(socket: ChatClientSocket): boolean {
  const [connected, setConnected] = useState(socket.connected);

  useEffect(() => {
    const onConnect = () => setConnected(true);
    const onDisconnect = () => setConnected(false);
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
    };
  }, [socket]);

  return connected;
}
