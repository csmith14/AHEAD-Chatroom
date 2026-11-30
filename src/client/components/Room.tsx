import { useMemo } from 'react';
import type { User, UserWithStatus } from '../../shared/events';
import { useConnection } from '../hooks/useConnection';
import { useMessages } from '../hooks/useMessages';
import type { ChatClientSocket } from '../realtime/socket';
import { Composer } from './Composer';
import { MessageList } from './MessageList';
import { UserList } from './UserList';

interface RoomProps {
  socket: ChatClientSocket;
  user: User;
  users: UserWithStatus[];
  loaded: boolean;
  onLogout: () => void;
}

/** The single shared chat room. Mounted only while joined, so its messages load fresh on each join. */
export function Room({ socket, user, users, loaded, onLogout }: RoomProps) {
  const connected = useConnection(socket);
  const { messages, loading, error, send } = useMessages(socket);
  const deliveredClientIds = useMemo(() => new Set(messages.map((m) => m.clientId)), [messages]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <p>
          Signed in as <strong>{user.name}</strong>
        </p>
        <button type="button" onClick={onLogout} className="rounded border border-gray-300 px-3 py-1">
          Log out
        </button>
      </div>
      <section aria-labelledby="messages-heading" className="space-y-2">
        <h2 id="messages-heading" className="text-lg font-semibold">
          Messages
        </h2>
        <MessageList messages={messages} loading={loading} error={error} />
        <Composer onSend={send} connected={connected} deliveredClientIds={deliveredClientIds} />
      </section>
      <section aria-labelledby="users-heading" className="space-y-2">
        <h2 id="users-heading" className="text-lg font-semibold">
          Users
        </h2>
        <UserList users={users} loaded={loaded} currentUserId={user.id} />
      </section>
    </div>
  );
}
