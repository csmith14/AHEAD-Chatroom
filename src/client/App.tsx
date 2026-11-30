import { useEffect } from 'react';
import { Lobby } from './components/Lobby';
import { Room } from './components/Room';
import { useSession } from './hooks/useSession';
import { useUsers } from './hooks/useUsers';
import type { ChatClientSocket } from './realtime/socket';

export function App({ socket }: { socket: ChatClientSocket }) {
  const { users, loaded } = useUsers(socket);
  const session = useSession(socket);

  // Connect only after the hooks above have subscribed (effects run in order), so the snapshot the
  // server sends on connect isn't missed.
  useEffect(() => {
    socket.connect();
    return () => {
      socket.disconnect();
    };
  }, [socket]);

  return (
    <main className="mx-auto max-w-2xl space-y-6 p-6">
      <h1 className="text-2xl font-semibold">AHEAD Chatroom</h1>
      {session.status === 'joined' && session.user ? (
        <Room socket={socket} user={session.user} users={users} loaded={loaded} onLogout={session.logout} />
      ) : session.status === 'joining' ? (
        <p className="text-gray-500">Rejoining…</p>
      ) : (
        <Lobby users={users} loaded={loaded} error={session.error} onJoin={session.join} />
      )}
    </main>
  );
}
